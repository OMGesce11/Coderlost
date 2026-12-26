import { PROVIDER_MAP, type ProviderConfig, type ProviderId } from '../providers';
import type { GroqModel, StreamCallbacks, TokenUsage } from '../types';

export class ProviderError extends Error {
  providerId: ProviderId;
  model: string;
  status: number;
  retryAfter?: number;

  constructor(message: string, providerId: ProviderId, model: string, status = 0, retryAfter?: number) {
    super(message);
    this.name = 'ProviderError';
    this.providerId = providerId;
    this.model = model;
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

export type ApiMessage = { role: 'system' | 'user' | 'assistant'; content: string };

function headersFor(config: ProviderConfig, json = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (config.apiKey.trim()) headers.Authorization = `Bearer ${config.apiKey.trim()}`;
  if (json) headers['Content-Type'] = 'application/json';
  if (config.id === 'openrouter') {
    headers['X-Title'] = 'KABUK Agent Terminal';
    if (typeof location !== 'undefined') headers['HTTP-Referer'] = location.origin;
  }
  return headers;
}

function root(config: ProviderConfig) {
  return (config.baseUrl || PROVIDER_MAP[config.id].baseUrl).replace(/\/+$/, '');
}

async function errorFromResponse(response: Response, config: ProviderConfig, model = ''): Promise<never> {
  let detail = '';
  try {
    const raw = await response.text();
    try {
      const data = JSON.parse(raw);
      detail = data?.error?.message || data?.message || data?.detail || raw;
      if (typeof detail !== 'string') detail = JSON.stringify(detail);
    } catch { detail = raw; }
  } catch { detail = ''; }
  const retryHeader = response.headers.get('retry-after');
  const retryAfter = retryHeader ? Number(retryHeader) : undefined;
  const hints: Record<number, string> = {
    400: 'İstek veya model parametreleri kabul edilmedi.',
    401: 'API anahtarı geçersiz ya da yetkisiz.',
    402: 'Hesap bakiyesi veya ödeme sınırı yetersiz.',
    403: 'Bu anahtarın modele erişim izni yok.',
    404: 'Model veya API uç noktası bulunamadı.',
    413: 'İstek bağlamı modelin sınırını aşıyor.',
    422: 'Model bu istek biçimini desteklemiyor.',
    429: 'Kota veya hız sınırına ulaşıldı.',
    500: 'Sağlayıcıda geçici bir sunucu hatası var.',
    502: 'Sağlayıcı ağ geçidi hatası verdi.',
    503: 'Servis geçici olarak kullanılamıyor.',
  };
  throw new ProviderError(
    `${PROVIDER_MAP[config.id].name}: ${hints[response.status] || `HTTP ${response.status}`}${detail ? ` ${detail.slice(0, 900)}` : ''}`,
    config.id, model, response.status, Number.isFinite(retryAfter) ? retryAfter : undefined,
  );
}

async function request(url: string, init: RequestInit, config: ProviderConfig, model = '') {
  try {
    return await fetch(url, init);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    const localHint = PROVIDER_MAP[config.id].local ? ' Yerel servisin çalıştığını ve CORS izinlerini kontrol edin.' : ' Ağ, DNS veya tarayıcı CORS politikasını kontrol edin.';
    throw new ProviderError(`${PROVIDER_MAP[config.id].name} servisine ulaşılamadı.${localHint}`, config.id, model);
  }
}

export async function listProviderModels(config: ProviderConfig, signal?: AbortSignal): Promise<GroqModel[]> {
  const response = await request(`${root(config)}/models`, { headers: headersFor(config), signal }, config);
  if (!response.ok) await errorFromResponse(response, config);
  const data = await response.json();
  const list = Array.isArray(data) ? data : (data.data || data.models || []);
  if (!Array.isArray(list)) throw new ProviderError('Model listesi beklenmeyen biçimde döndü.', config.id, '');
  return list.filter((item) => item && typeof item.id === 'string')
    .filter((item) => item.active !== false && item.capabilities?.completion_chat !== false)
    .filter((item) => !item.type || ['chat', 'completion', 'language'].includes(item.type))
    .filter((item) => !/whisper|tts|speech|embedding|embed-|moderation|dall-e|rerank|transcribe/i.test(item.id))
    .map((item) => ({
      id: item.id,
      ownedBy: String(item.owned_by || item.ownedBy || item.organization || PROVIDER_MAP[config.id].name),
      contextWindow: Number(item.context_window || item.context_length || item.max_context_length || 32768),
      active: item.active !== false,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

function normalizeUsage(usage: Record<string, unknown> | undefined): TokenUsage | undefined {
  if (!usage) return undefined;
  return {
    promptTokens: Number(usage.prompt_tokens || 0),
    completionTokens: Number(usage.completion_tokens || 0),
    totalTokens: Number(usage.total_tokens || 0),
  };
}

function textContent(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map((part) => {
    if (typeof part === 'string') return part;
    if (part && typeof part === 'object' && 'text' in part) return String((part as { text: unknown }).text || '');
    return '';
  }).join('');
  return '';
}

export type ProviderCompletionOptions = {
  config: ProviderConfig;
  messages: ApiMessage[];
  temperature: number;
  maxTokens: number;
  stream: boolean;
};

export type ProviderCompletionResult = {
  content: string;
  usage?: TokenUsage;
  finishReason?: string;
  model: string;
};

export async function completeWithProvider(options: ProviderCompletionOptions, callbacks: StreamCallbacks): Promise<ProviderCompletionResult> {
  const { config } = options;
  const definition = PROVIDER_MAP[config.id];
  const supportsUsageOption = ['groq', 'openrouter', 'cerebras', 'openai'].includes(config.id);
  const payload: Record<string, unknown> = {
    model: config.model,
    messages: options.messages,
    temperature: options.temperature,
    [definition.tokenField]: options.maxTokens,
    stream: options.stream,
  };
  if (options.stream && supportsUsageOption) payload.stream_options = { include_usage: true };
  const response = await request(`${root(config)}/chat/completions`, {
    method: 'POST', headers: headersFor(config, true), body: JSON.stringify(payload), signal: callbacks.signal,
  }, config, config.model);
  if (!response.ok) await errorFromResponse(response, config, config.model);

  if (!options.stream) {
    const data = await response.json();
    if (data.error) throw new ProviderError(data.error.message || 'Sağlayıcı yanıt hatası.', config.id, config.model);
    const content = textContent(data.choices?.[0]?.message?.content);
    if (content) callbacks.onToken(content);
    return {
      content, usage: normalizeUsage(data.usage), finishReason: data.choices?.[0]?.finish_reason,
      model: String(data.model || config.model),
    };
  }

  if (!response.body) throw new ProviderError('Tarayıcı akışlı yanıt gövdesini açamadı.', config.id, config.model);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let content = '';
  let usage: TokenUsage | undefined;
  let finishReason: string | undefined;
  let actualModel = config.model;
  let done = false;

  const consume = (raw: string) => {
    const payloadText = raw.split('\n').filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim()).join('\n').trim();
    if (!payloadText) return;
    if (payloadText === '[DONE]') { done = true; return; }
    let chunk: any;
    try { chunk = JSON.parse(payloadText); } catch { return; }
    if (chunk.error) {
      const message = chunk.error.message || chunk.error.metadata?.raw || 'Akış sırasında sağlayıcı hatası.';
      throw new ProviderError(`${PROVIDER_MAP[config.id].name}: ${message}`, config.id, config.model, Number(chunk.error.code) || 0);
    }
    actualModel = String(chunk.model || actualModel);
    const choice = chunk.choices?.[0];
    const text = textContent(choice?.delta?.content);
    if (text) { content += text; callbacks.onToken(text); }
    if (choice?.delta?.reasoning) callbacks.onReasoning?.(textContent(choice.delta.reasoning));
    finishReason = choice?.finish_reason || finishReason;
    usage = normalizeUsage(chunk.usage) || usage;
  };

  try {
    while (!done) {
      const { value, done: readerDone } = await reader.read();
      if (readerDone) break;
      buffer += decoder.decode(value, { stream: true });
      buffer = buffer.replace(/\r\n/g, '\n');
      let boundary = buffer.indexOf('\n\n');
      while (boundary !== -1) {
        const event = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        consume(event);
        if (done) break;
        boundary = buffer.indexOf('\n\n');
      }
    }
    buffer += decoder.decode();
    if (!done && buffer.trim()) consume(buffer);
  } finally { reader.releaseLock(); }
  return { content, usage, finishReason, model: actualModel };
}
