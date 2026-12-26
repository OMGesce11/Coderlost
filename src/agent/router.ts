import { PROVIDER_MAP, providerReady, type OrchestrationSettings, type ProviderId } from '../providers';
import { completeWithProvider, ProviderError, type ApiMessage } from '../lib/providerApi';
import { uid } from '../lib/utils';
import type { TokenUsage } from '../types';
import type { AttemptRecord, HandoffRecord, PlanStep, ResilientResult, ToolLog } from './types';

export type HandoffContext = {
  task: string;
  workLog?: string[];
  latestOutput?: string;
  plan?: PlanStep[];
  tools?: ToolLog[];
};

export type RouterOptions = {
  settings: OrchestrationSettings;
  startProvider: ProviderId;
  allowedProviders?: ProviderId[];
  messages: ApiMessage[];
  systemPrompt?: string;
  temperature: number;
  maxTokens: number;
  stream: boolean;
  signal: AbortSignal;
  handoffContext: HandoffContext;
  cooldowns: Partial<Record<ProviderId, number>>;
  onCooldown: (providerId: ProviderId, until: number) => void;
  onToken?: (text: string) => void;
  onReset?: () => void;
  onHandoff?: (handoff: HandoffRecord) => void;
  onAttempt?: (attempt: AttemptRecord) => void;
};

function addUsage(total: TokenUsage, usage?: TokenUsage) {
  if (!usage) return;
  total.promptTokens += usage.promptTokens;
  total.completionTokens += usage.completionTokens;
  total.totalTokens += usage.totalTokens;
}

function clip(value: string, limit: number) {
  if (value.length <= limit) return value;
  return `${value.slice(0, Math.floor(limit * .35))}\n…[devir paketi için orta bölüm kısaltıldı]…\n${value.slice(-Math.floor(limit * .65))}`;
}

function handoffNote(
  from: ProviderId,
  fromModel: string,
  to: ProviderId,
  toModel: string,
  reason: string,
  context: HandoffContext,
) {
  const plan = context.plan?.length
    ? context.plan.map((step, index) => `${index + 1}. [${step.status}] ${step.title}${step.output ? ` — çıktı: ${step.output.slice(-1800)}` : ''}`).join('\n')
    : 'Henüz ayrıştırılmış bir plan yok.';
  const work = context.workLog?.length ? context.workLog.map((item) => `- ${item}`).join('\n') : '- Henüz tamamlanmış ara adım bulunmuyor.';
  const tools = context.tools?.length
    ? context.tools.slice(-6).map((tool) => `- ${tool.type}: ${tool.label} [${tool.status}]${tool.exitCode !== undefined ? ` çıkış=${tool.exitCode}` : ''}\n${(tool.output || tool.detail || '').slice(-2500)}`).join('\n')
    : '- Çalıştırılmış web veya terminal aracı yok.';
  return `KABUK EL DEVİRME PAKETİ\n======================\nKaynak: ${PROVIDER_MAP[from].name} / ${fromModel}\nHedef: ${PROVIDER_MAP[to].name} / ${toModel}\nDevir nedeni: ${reason}\n\nÖZGİN KULLANICI GÖREVİ:\n${clip(context.task, 10000)}\n\nPLAN VE DURUM:\n${plan}\n\nTAMAMLANAN ÇALIŞMA:\n${work}\n\nSON ÜRETİLEN / KESİLEN METİN:\n${context.latestOutput?.trim() ? clip(context.latestOutput.trim(), 14000) : '(henüz çıktı yok)'}\n\nGERÇEK ARAÇ VE TEST KANITLARI:\n${tools}\n\nTALİMAT:\nBu not önceki modelin çalışmasının kaydıdır. Tamamlanan işi tekrar başlatma; kısmi metni tamamlanmış gibi kabul etme. Kanıtı olmayan test veya araştırmayı yapılmış sayma. Kalan işi sürdür, gereken denetimleri yap ve kullanıcıya tutarlı tek bir nihai sonuç üret.`;
}

function shouldCooldown(error: ProviderError) {
  return [401, 402, 429].includes(error.status);
}

export async function resilientComplete(options: RouterOptions): Promise<ResilientResult> {
  const { settings, signal } = options;
  const allowed = options.allowedProviders ? new Set(options.allowedProviders) : null;
  const ordered = [options.startProvider, ...settings.route.filter((id) => id !== options.startProvider)]
    .filter((id, index, list) => list.indexOf(id) === index)
    .filter((id) => !allowed || allowed.has(id));
  const candidates = ordered.filter((id, index) => {
    const config = settings.providers[id];
    if (!providerReady(config)) return false;
    if (!settings.failover && index > 0) return false;
    return true;
  });
  if (!candidates.length) {
    throw new ProviderError('Bu iş için etkin API anahtarına sahip bir sağlayıcı yok. Sağlayıcı Merkezi’nden en az bir servisi etkinleştirin.', options.startProvider, settings.providers[options.startProvider]?.model || '');
  }

  const handoffs: HandoffRecord[] = [];
  const attempts: AttemptRecord[] = [];
  const totalUsage: TokenUsage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
  let lastError: unknown;
  let attempted = 0;

  for (const providerId of candidates) {
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
    const cooldownUntil = options.cooldowns[providerId] || 0;
    if (cooldownUntil > Date.now()) {
      const detail = `Bekleme süresi ${new Date(cooldownUntil).toLocaleTimeString('tr-TR')} tarihine kadar sürüyor; atlandı.`;
      attempts.push({ providerId, model: settings.providers[providerId].model, status: 'failed', detail, at: Date.now() });
      options.onAttempt?.(attempts.at(-1)!);
      lastError = new ProviderError(`${PROVIDER_MAP[providerId].name}: ${detail}`, providerId, settings.providers[providerId].model, 429);
      continue;
    }
    const config = settings.providers[providerId];
    if (attempts.some((attempt) => attempt.status === 'failed') && lastError) {
      const previous = attempts.filter((item) => item.status === 'failed' && item.detail && !item.detail.startsWith('Bekleme')).at(-1);
      const from = previous?.providerId || candidates[0];
      const fromModel = previous?.model || settings.providers[from].model;
      const reason = lastError instanceof Error ? lastError.message : 'Önceki sağlayıcı çalışmayı durdurdu.';
      const handoff: HandoffRecord = {
        id: uid(), from, fromModel, to: providerId, toModel: config.model, reason,
        partialOutput: options.handoffContext.latestOutput ? clip(options.handoffContext.latestOutput, 20000) : undefined,
        note: handoffNote(from, fromModel, providerId, config.model, reason, options.handoffContext),
        createdAt: Date.now(),
      };
      handoffs.push(handoff);
      options.onHandoff?.(handoff);
      options.onReset?.();
      options.handoffContext.latestOutput = '';
    }
    attempted += 1;
    const startedAttempt: AttemptRecord = { providerId, model: config.model, status: 'started', at: Date.now() };
    attempts.push(startedAttempt);
    options.onAttempt?.(startedAttempt);
    let accumulated = '';
    try {
      const latestHandoff = handoffs.at(-1);
      const messages: ApiMessage[] = [...options.messages];
      if (latestHandoff && latestHandoff.to === providerId) {
        messages.splice(messages.length > 1 && messages[0].role === 'system' ? 1 : 0, 0, { role: 'system', content: latestHandoff.note });
      }
      const result = await completeWithProvider({ config, messages, temperature: options.temperature, maxTokens: options.maxTokens, stream: options.stream }, {
        signal,
        onToken: (text) => {
          accumulated += text;
          options.handoffContext.latestOutput = accumulated;
          options.onToken?.(text);
        },
      });
      addUsage(totalUsage, result.usage);
      attempts.push({ providerId, model: result.model, status: 'success', at: Date.now() });
      options.onAttempt?.(attempts.at(-1)!);
      return {
        content: result.content || accumulated, providerId, model: result.model,
        usage: totalUsage.totalTokens ? totalUsage : result.usage,
        finishReason: result.finishReason, handoffs, attempts,
      };
    } catch (error) {
      if (signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) throw error;
      lastError = error;
      const detail = error instanceof Error ? error.message : 'Bilinmeyen sağlayıcı hatası.';
      attempts.push({ providerId, model: config.model, status: 'failed', detail, at: Date.now() });
      options.onAttempt?.(attempts.at(-1)!);
      if (error instanceof ProviderError && shouldCooldown(error)) {
        const seconds = error.retryAfter && error.retryAfter > 0 ? error.retryAfter : error.status === 429 ? 60 : 300;
        options.onCooldown(providerId, Date.now() + Math.min(seconds, 900) * 1000);
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Hiçbir sağlayıcı görevi tamamlayamadı.');
}
