import type { OrchestrationSettings, ProviderId } from '../providers';
import { PROVIDER_MAP, providerReady } from '../providers';
import type { ApiMessage } from '../lib/providerApi';
import { uid } from '../lib/utils';
import type { TokenUsage } from '../types';
import { resilientComplete } from './router';
import { executeBridge, isTestCommand, searchTavily } from './tools';
import type {
  AgentRun, CouncilCandidate, CouncilMessage, HandoffRecord, PlanStep,
  ResilientResult, ReviewRecord, RunEvent, ToolLog,
} from './types';

export type EngineOptions = {
  run: AgentRun;
  settings: OrchestrationSettings;
  startProvider: ProviderId;
  history: ApiMessage[];
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
  signal: AbortSignal;
  cooldowns: Partial<Record<ProviderId, number>>;
  onCooldown: (providerId: ProviderId, until: number) => void;
  onRun: (run: AgentRun) => void;
  onToken?: (text: string) => void;
  onReset?: () => void;
  requestCommand: (run: AgentRun, command: string, reason: string) => Promise<ToolLog>;
};

function clone<T>(value: T): T { return structuredClone(value); }
function short(value: string, length = 12000) { return value.length > length ? `${value.slice(0, length)}\n…[kısaltıldı]` : value; }

function extractJson(text: string): any {
  const clean = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try { return JSON.parse(clean); } catch { /* try object boundaries */ }
  const start = clean.indexOf('{');
  const end = clean.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try { return JSON.parse(clean.slice(start, end + 1)); } catch { /* handled by caller */ }
  }
  return null;
}

function toolRequest(text: string) {
  const matches = [...text.matchAll(/<kabuk_tool>\s*([\s\S]*?)\s*<\/kabuk_tool>/gi)];
  if (!matches.length) return null;
  const match = matches.at(-1)!;
  const data = extractJson(match[1]);
  if (!data || !['research', 'command'].includes(data.type)) return null;
  return { data, clean: text.replace(match[0], '').trim() };
}

function evidence(tools: ToolLog[]) {
  if (!tools.length) return 'Henüz araç kanıtı yok.';
  return tools.slice(-8).map((tool) => {
    const sources = tool.sources?.map((source) => `${source.title} — ${source.url}\n${source.content}`).join('\n');
    return `ARAÇ: ${tool.type} / ${tool.label}\nDURUM: ${tool.status}${tool.exitCode !== undefined ? ` / exit=${tool.exitCode}` : ''}\n${short(tool.output || sources || tool.detail || '', 6500)}`;
  }).join('\n\n');
}

function createBaseEngine(options: EngineOptions) {
  const run = options.run;
  const totalUsage: TokenUsage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
  const emit = () => { run.updatedAt = Date.now(); options.onRun(clone(run)); };
  const event = (type: RunEvent['type'], label: string, detail?: string) => {
    run.events.push({ id: uid(), type, label, detail, createdAt: Date.now() });
    emit();
  };
  const call = async (
    startProvider: ProviderId,
    messages: ApiMessage[],
    purpose: string,
    stream = false,
    allowedProviders?: ProviderId[],
  ): Promise<ResilientResult> => {
    event('model', purpose, `Başlangıç: ${PROVIDER_MAP[startProvider].name} / ${options.settings.providers[startProvider]?.model || 'model seçilmedi'}`);
    const workLog = run.plan.filter((step) => step.status === 'done').map((step) => `${step.title}: ${(step.output || '').slice(-1000)}`);
    const result = await resilientComplete({
      settings: options.settings, startProvider, allowedProviders, messages,
      temperature: options.temperature, maxTokens: options.maxTokens, stream,
      signal: options.signal, cooldowns: options.cooldowns, onCooldown: options.onCooldown,
      handoffContext: { task: run.task, workLog, latestOutput: '', plan: run.plan, tools: run.tools },
      onToken: stream ? options.onToken : undefined,
      onReset: stream ? options.onReset : undefined,
      onHandoff: (handoff: HandoffRecord) => {
        run.handoffs.push(handoff);
        event('handoff', `${PROVIDER_MAP[handoff.from].name} → ${PROVIDER_MAP[handoff.to].name}`, handoff.reason);
      },
      onAttempt: (attempt) => { run.attempts.push(attempt); emit(); },
    });
    if (result.usage) {
      totalUsage.promptTokens += result.usage.promptTokens;
      totalUsage.completionTokens += result.usage.completionTokens;
      totalUsage.totalTokens += result.usage.totalTokens;
    }
    event('success', `${purpose} tamamlandı`, `${PROVIDER_MAP[result.providerId].name} / ${result.model}`);
    return { ...result, usage: clone(totalUsage) };
  };
  return { run, emit, event, call, totalUsage };
}

export function createRun(conversationId: string, assistantId: string, mode: AgentRun['mode'], task: string): AgentRun {
  const now = Date.now();
  return {
    id: uid(), conversationId, assistantId, mode, task, status: 'queued', createdAt: now, updatedAt: now,
    plan: [], events: [{ id: uid(), type: 'info', label: mode === 'council' ? 'Model konseyi oluşturuldu.' : 'Ajan görevi ve bütçeleri alındı.', createdAt: now }],
    handoffs: [], attempts: [], tools: [], reviews: [],
  };
}

export async function executeAgentRun(options: EngineOptions): Promise<ResilientResult> {
  const engine = createBaseEngine(options);
  const { run, emit, event, call } = engine;
  const settings = options.settings;
  run.status = 'planning';
  emit();

  const research = async (query: string) => {
    const log: ToolLog = { id: uid(), type: 'research', label: query, status: 'running', createdAt: Date.now() };
    run.tools.push(log); event('tool', 'Web araştırması başladı', query);
    try {
      const result = await searchTavily(settings.tavilyKey, query, options.signal, 5);
      log.status = 'done'; log.sources = result.sources;
      log.output = `${result.answer ? `Arama özeti: ${result.answer}\n\n` : ''}${result.sources.map((source) => `${source.title}\n${source.url}\n${source.content}`).join('\n\n')}`;
      log.detail = `${result.sources.length} gerçek kaynak alındı.`;
      event('success', 'Web araştırması tamamlandı', log.detail);
    } catch (error) {
      if (options.signal.aborted) throw error;
      log.status = 'error'; log.output = error instanceof Error ? error.message : 'Arama hatası';
      log.detail = log.output; event('error', 'Web araştırması yapılamadı', log.output);
    }
    emit(); return log;
  };

  const completeWithTools = async (working: ApiMessage[], purpose: string) => {
    let finalText = '';
    let providerId: ProviderId | undefined;
    let model: string | undefined;
    for (let toolRound = 0; toolRound <= settings.maxToolCalls; toolRound += 1) {
      const result = await call(options.startProvider, working, purpose);
      finalText = result.content.trim(); providerId = result.providerId; model = result.model;
      const request = toolRequest(finalText);
      if (!request) return { text: finalText, incomplete: !finalText, providerId, model };
      if (toolRound === settings.maxToolCalls) break;
      working.push({ role: 'assistant', content: request.clean || 'Araç çağrısı.' });
      if (request.data.type === 'research') {
        const query = String(request.data.query || run.task).slice(0, 500);
        const log = await research(query);
        working.push({ role: 'user', content: `GERÇEK WEB ARACI SONUCU:\n${short(log.output || log.detail || '', 12000)}\nBu kanıtla çalışmayı sürdür. Kaynaklara URL ile atıf yap.` });
      } else {
        const command = String(request.data.command || '').slice(0, 8000);
        const reason = String(request.data.reason || purpose).slice(0, 800);
        if (!command.trim()) {
          working.push({ role: 'user', content: 'Komut boş olduğu için çalıştırılmadı. Geçerli bir komut öner veya araçsız devam et.' });
          continue;
        }
        run.pendingCommand = { id: uid(), command, reason }; run.status = 'waiting_approval'; emit();
        const log = await options.requestCommand(run, command, reason);
        run.pendingCommand = undefined; run.status = 'running';
        if (!run.tools.some((item) => item.id === log.id)) run.tools.push(log);
        event(log.status === 'error' ? 'error' : 'tool', log.status === 'skipped' ? 'Komut kullanıcı tarafından atlandı' : 'Yerel komut tamamlandı', `${command}\n${log.detail || ''}`);
        working.push({ role: 'user', content: `GERÇEK TERMİNAL SONUCU:\nKomut: ${command}\nDurum: ${log.status}\nÇıkış kodu: ${log.exitCode ?? 'yok'}\n${short(log.output || log.detail || '', 12000)}\nBu sonucu analiz et. Hata varsa düzelt ve testi yeniden çalıştır; başarıyı yalnızca güncel çıkış kodu ve çıktı kanıtlıyorsa belirt.` });
        emit();
      }
    }
    return { text: 'Bu aşama araç bütçesi içinde metinsel bir nihai çıktı üretemedi; mevcut araç kanıtları sonraki denetimde kullanılmalı.', incomplete: true, providerId, model };
  };

  if (settings.autoResearch) {
    if (settings.tavilyKey) await research(`${run.task} güncel dokümantasyon örnekler hatalar`);
    else event('info', 'Otomatik web araştırması kullanılamıyor', 'Tavily anahtarı yok; hiçbir web kaynağı getirilmedi veya getirilmiş gibi gösterilmedi.');
  }

  let planned: PlanStep[] = [];
  try {
    const planResult = await call(options.startProvider, [
      { role: 'system', content: `${options.systemPrompt}\nGörevleri uygulanabilir parçalara bölen bir plansın. Yalnızca geçerli JSON üret.` },
      ...options.history.slice(-4),
      { role: 'user', content: `GÖREV:\n${run.task}\n\nMEVCUT ARAŞTIRMA KANITLARI:\n${evidence(run.tools)}\n\nEn fazla ${settings.agentSteps} adımlı plan çıkar. Kod görevlerinde kod tabanını keşfetme, uygulama ve gerçek test/doğrulama adımları zorunlu. Şema: {"steps":[{"title":"kısa başlık","description":"ölçülebilir iş ve beklenen kanıt"}]}` },
    ], 'Görev planlanıyor');
    const parsed = extractJson(planResult.content);
    if (Array.isArray(parsed?.steps)) {
      planned = parsed.steps.slice(0, settings.agentSteps).filter((step: any) => step?.title).map((step: any) => ({
        id: uid(), title: String(step.title).slice(0, 180), description: String(step.description || '').slice(0, 1200), status: 'pending' as const,
        providerId: planResult.providerId, model: planResult.model,
      }));
    }
  } catch (error) {
    if (options.signal.aborted) throw error;
    event('error', 'Model planlama çağrısı başarısız oldu', error instanceof Error ? error.message : undefined);
    throw error;
  }
  if (!planned.length) {
    planned = [
      { id: uid(), title: 'Gereksinimleri ve kanıtları doğrula', description: 'Görevin teknik kapsamını ve mevcut kanıtları netleştir.', status: 'pending' },
      { id: uid(), title: 'Çözümü üret ve doğrulama araçlarını kullan', description: 'Uygulanabilir sonucu hazırla; uygunsa gerçek test veya komut çalıştır.', status: 'pending' },
      { id: uid(), title: 'Denetim bulgularını kapat', description: 'Hataları, eksikleri ve doğrulanmamış iddiaları gider.', status: 'pending' },
    ];
    event('info', 'Plan JSON’u ayrıştırılamadı', 'Şeffaf üç aşamalı güvenli plan kullanıldı; modelin geçersiz planı başarılı sayılmadı.');
  }
  run.plan = planned; emit();

  for (const step of run.plan) {
    if (options.signal.aborted) throw new DOMException('Aborted', 'AbortError');
    step.status = 'running'; run.status = 'running'; emit();
    const working: ApiMessage[] = [
      { role: 'system', content: `${options.systemPrompt}\nSen KABUK ajanının yürütme modelisin. Araştırma gerektiğinde son satıra <kabuk_tool>{"type":"research","query":"..."}</kabuk_tool> ekle. Gerçek komut/test gerektiğinde <kabuk_tool>{"type":"command","command":"...","reason":"..."}</kabuk_tool> kullan. Araç sonucu gelmeden araştırma/test yapılmış gibi konuşma. Kod tabanı görevlerinde önce pwd, ls ve ilgili dosyaları okuyan küçük komutlarla gerçek yapıyı incele; dosya değişikliği gerekiyorsa apply_patch veya güvenli bir Python scripti kullan, ardından uygun test/build/lint komutunu çalıştır. Okumadığın dosyayı veya değiştirmediğin kodu değiştirdiğini iddia etme. Yanıtın hazırsa araç etiketi kullanma.` },
      { role: 'user', content: `ÖZGİN GÖREV:\n${run.task}\n\nPLAN:\n${run.plan.map((item, index) => `${index + 1}. [${item.status}] ${item.title}: ${item.description}`).join('\n')}\n\nÖNCEKİ ADIM ÇIKTILARI:\n${run.plan.filter((item) => item.output).map((item) => `${item.title}:\n${short(item.output || '', 6000)}`).join('\n\n') || 'Yok'}\n\nARAÇ KANITLARI:\n${evidence(run.tools)}\n\nŞİMDİ YALNIZCA BU ADIMI TAMAMLA:\n${step.title}\n${step.description}\n\nKod yazıyorsan çalıştırılabilir testleri tasarla. Köprü yoksa test iddiasında bulunma.` },
    ];
    const outcome = await completeWithTools(working, `Adım: ${step.title}`);
    step.output = outcome.text; step.status = outcome.incomplete ? 'failed' : 'done';
    step.providerId = outcome.providerId; step.model = outcome.model;
    event(outcome.incomplete ? 'error' : 'success', outcome.incomplete ? `Adım nihai çıktı üretemedi: ${step.title}` : `Adım tamamlandı: ${step.title}`); emit();
  }

  let artifact = run.plan.map((step) => `## ${step.title} [${step.status}]\n${step.output}`).join('\n\n');
  for (let round = 1; round <= settings.reviewRounds; round += 1) {
    run.status = 'reviewing'; emit();
    const reviewer = settings.route.find((id) => providerReady(settings.providers[id]) && id !== options.startProvider) || options.startProvider;
    const reviewResult = await call(reviewer, [
      { role: 'system', content: 'Sen acımasız ama adil bir kıdemli kod ve teknik çözüm denetçisisin. Çalıştırılmamış testi veya uygulanmamış dosya değişikliğini başarılı sayma. Kaynaksız güncel bilgi iddiasını ve güvenlik risklerini yakala. Yalnızca JSON döndür.' },
      { role: 'user', content: `GÖREV:\n${run.task}\n\nADAY ÇÖZÜM:\n${short(artifact, 24000)}\n\nGERÇEK ARAÇ KANITLARI:\n${evidence(run.tools)}\n\nŞema: {"score":0,"approved":false,"issues":["somut ve düzeltilebilir sorun"]}. 85 altı veya önemli sorun varsa approved=false. Test kanıtı yoksa bunu issues içinde belirt.` },
    ], `Denetim turu ${round}`);
    const parsed = extractJson(reviewResult.content);
    const review: ReviewRecord = {
      id: uid(), round, providerId: reviewResult.providerId, model: reviewResult.model,
      score: Number.isFinite(Number(parsed?.score)) ? Math.max(0, Math.min(100, Number(parsed.score))) : undefined,
      approved: parsed?.approved === true || parsed?.approved === 'true', issues: Array.isArray(parsed?.issues) ? parsed.issues.map(String).slice(0, 12) : ['Denetçi yapılandırılmış karar üretmedi; ham denetim metni düzeltme bağlamına eklendi.'],
      raw: reviewResult.content, createdAt: Date.now(),
    };
    const codingTask = /kod|script|uygulama|fonksiyon|react|api|python|bash|test|derle|bug|debug|program|yazılım/i.test(run.task);
    const latestTests = Array.from(run.tools.filter((tool) => tool.isTest).reduce((map, tool) => map.set(tool.command || tool.id, tool), new Map<string, ToolLog>()).values());
    const successfulTest = latestTests.some((tool) => tool.status === 'done' && tool.exitCode === 0);
    const failedTest = latestTests.some((tool) => tool.status === 'error');
    if (codingTask && (!successfulTest || failedTest)) {
      review.approved = false;
      const gate = failedTest ? 'Deterministik kapı: En az bir test/doğrulama komutu başarısız; çözüm onaylanamaz.' : 'Deterministik kapı: Başarılı test/build kanıtı yok; çözüm onaylanamaz.';
      if (!review.issues.includes(gate)) review.issues.unshift(gate);
    }
    run.reviews.push(review); event('review', `Denetim ${round}: ${review.score ?? 'puan yok'}${review.score !== undefined ? '/100' : ''}`, review.issues.join('\n')); emit();
    if (review.approved || round === settings.reviewRounds) break;
    const revision = await completeWithTools([
      { role: 'system', content: `${options.systemPrompt}\nDenetim bulgularını eksiksiz kapatan bir düzeltme uzmanısın. Yapılmayan testi yapılmış gibi yazma. Web için <kabuk_tool>{"type":"research","query":"..."}</kabuk_tool>, dosya değişikliği veya test için <kabuk_tool>{"type":"command","command":"...","reason":"..."}</kabuk_tool> kullan. Başarısız testi düzeltip aynı komutu yeniden çalıştır; araç sonucu olmadan başarı iddia etme.` },
      { role: 'user', content: `GÖREV:\n${run.task}\n\nÖNCEKİ ÇÖZÜM:\n${short(artifact, 22000)}\n\nDENETİM:\n${review.raw}\n\nGERÇEK KANITLAR:\n${evidence(run.tools)}\n\nSorunları gerçek dosya/test araçlarıyla düzelt ve bağımsız çözümü üret.` },
    ], `Düzeltme ve yeniden test turu ${round}`);
    artifact = revision.text;
    run.plan.push({ id: uid(), title: `Denetim düzeltmesi ${round}`, description: review.issues.join('; '), status: revision.incomplete ? 'failed' : 'done', output: artifact, providerId: revision.providerId, model: revision.model });
    emit();
  }

  run.status = 'synthesizing'; emit();
  const tests = run.tools.filter((tool) => tool.isTest);
  const final = await call(options.startProvider, [
    { role: 'system', content: `${options.systemPrompt}\nNihai teknik editörsün. En iyi çözümü üret; çalışma notlarını kullanıcıya dökme. Gerçek kaynakları URL ile belirt. Test çalışmadıysa açıkça 'Otomatik test çalıştırılmadı' de; başarısız testi gizleme.` },
    { role: 'user', content: `GÖREV:\n${run.task}\n\nDENETİMLERDEN GEÇEN ÇALIŞMA:\n${short(artifact, 26000)}\n\nDENETİM KAYITLARI:\n${run.reviews.map((review) => `Tur ${review.round}: ${review.score ?? '?'} / onay=${review.approved}\n${review.issues.join('\n')}`).join('\n\n')}\n\nGERÇEK ARAÇ VE TEST KANITLARI:\n${evidence(run.tools)}\n\nTEST DURUMU: ${tests.length ? tests.map((test) => `${test.command}: exit=${test.exitCode}`).join('\n') : 'Otomatik test çalıştırılmadı.'}\n\nKullanıcıya eksiksiz, uygulanabilir ve kanıt durumu dürüst nihai yanıtı ver.` },
  ], 'Nihai yanıt sentezleniyor', true);
  if (!final.content.trim()) throw new Error('Nihai sentez boş döndü; çalışma tamamlanmış sayılmadı.');
  const codingTask = /kod|script|uygulama|fonksiyon|react|api|python|bash|test|derle|bug|debug|program|yazılım/i.test(run.task);
  const latestTests = Array.from(run.tools.filter((tool) => tool.isTest).reduce((map, tool) => map.set(tool.command || tool.id, tool), new Map<string, ToolLog>()).values());
  if (codingTask && !/KABUK doğrulama kaydı/i.test(final.content)) {
    const failed = latestTests.filter((tool) => tool.status === 'error');
    const verification = !latestTests.length ? 'Otomatik test çalıştırılmadı.' : failed.length ? `Bazı doğrulama komutları başarısız: ${failed.map((tool) => `${tool.command} (exit=${tool.exitCode ?? '—'})`).join(', ')}` : `${latestTests.length} test/doğrulama komutu exit=0 ile tamamlandı.`;
    final.content = `${final.content}\n\n---\n**KABUK doğrulama kaydı:** ${verification}`;
  }
  const unresolved = codingTask && run.reviews.at(-1)?.approved === false;
  run.finalProvider = final.providerId; run.finalModel = final.model; run.status = 'completed';
  event(unresolved ? 'info' : 'success', unresolved ? 'Ajan akışı doğrulama uyarılarıyla tamamlandı' : 'Ajan görevi tamamlandı', `${run.tools.length} araç kaydı · ${run.reviews.length} denetim · ${run.handoffs.length} devir`); emit();
  return final;
}

export async function executeCouncilRun(options: EngineOptions): Promise<ResilientResult> {
  const engine = createBaseEngine(options);
  const { run, emit, event, call } = engine;
  const members = options.settings.councilMembers.filter((id, index, list) => providerReady(options.settings.providers[id]) && list.indexOf(id) === index).slice(0, 5);
  if (members.length < 2) throw new Error('Konsey için anahtarı tanımlı ve etkin en az iki sağlayıcı seçin.');
  run.status = 'running';
  run.plan = [
    { id: uid(), title: 'Bağımsız uzman yanıtları', description: `${members.length} model aynı görevi birbirini görmeden çözer.`, status: 'running' },
    { id: uid(), title: 'Çapraz sorgulama ve geliştirme', description: `${options.settings.debateRounds} tur; modeller diğer yanıtlardaki hataları sorgular.`, status: 'pending' },
    { id: uid(), title: 'Kanıta dayalı sentez', description: 'Sentezci güçlü parçaları birleştirir ve çelişkileri giderir.', status: 'pending' },
  ];
  const candidates: CouncilCandidate[] = members.map((providerId) => ({ id: uid(), providerId, model: options.settings.providers[providerId].model, content: '', status: 'running' }));
  const messages: CouncilMessage[] = [];
  run.council = { candidates, messages, rounds: options.settings.debateRounds }; emit();

  let researchEvidence = 'Konsey için web araması yapılmadı.';
  if (options.settings.autoResearch && options.settings.tavilyKey) {
    const log: ToolLog = { id: uid(), type: 'research', label: run.task, status: 'running', createdAt: Date.now() };
    run.tools.push(log); emit();
    try {
      const result = await searchTavily(options.settings.tavilyKey, run.task, options.signal, 5);
      log.status = 'done'; log.sources = result.sources; log.output = result.sources.map((source) => `${source.title}\n${source.url}\n${source.content}`).join('\n\n');
      researchEvidence = log.output; event('success', 'Konsey araştırması tamamlandı', `${result.sources.length} kaynak`);
    } catch (error) {
      log.status = 'error'; log.output = error instanceof Error ? error.message : 'Arama hatası'; researchEvidence = log.output;
      event('error', 'Konsey araştırması başarısız', log.output);
    }
    emit();
  }

  await Promise.all(candidates.map(async (candidate) => {
    try {
      const result = await call(candidate.providerId, [
        { role: 'system', content: `${options.systemPrompt}\nBağımsız konsey uzmanısın. Diğer modellerin yanıtını görmüyorsun. En doğru ve uygulanabilir çözümü üret; bilmediğin noktayı uydurma.` },
        ...options.history.slice(-4),
        { role: 'user', content: `GÖREV:\n${run.task}\n\nGERÇEK WEB KANITLARI:\n${short(researchEvidence, 10000)}` },
      ], `Uzman: ${PROVIDER_MAP[candidate.providerId].name}`);
      candidate.content = result.content; candidate.providerId = result.providerId; candidate.model = result.model; candidate.usage = result.usage;
      candidate.status = result.content.trim() ? 'done' : 'error';
      if (!result.content.trim()) candidate.error = 'Model boş yanıt döndürdü; bağımsız uzman başarılı sayılmadı.';
    } catch (error) {
      if (options.signal.aborted) throw error;
      candidate.status = 'error'; candidate.error = error instanceof Error ? error.message : 'Uzman yanıt üretemedi.';
      event('error', `${PROVIDER_MAP[candidate.providerId].name} konseye katılamadı`, candidate.error);
    }
    emit();
  }));
  const successful = candidates.filter((candidate) => candidate.status === 'done' && candidate.content.trim());
  if (!successful.length) throw new Error('Konseydeki hiçbir model geçerli yanıt üretemedi.');
  run.plan[0].status = 'done'; run.plan[1].status = 'running'; emit();

  for (let round = 1; round <= options.settings.debateRounds; round += 1) {
    const snapshot = clone(candidates.filter((candidate) => candidate.status === 'done'));
    await Promise.all(snapshot.map(async (speaker) => {
      const others = snapshot.filter((candidate) => candidate.id !== speaker.id);
      const result = await call(speaker.providerId, [
        { role: 'system', content: 'Konseyde diğer modelleri sorgulayan uzmansın. Somut hata, eksik ve güçlü fikirleri belirt. Yalnızca geçerli JSON üret.' },
        { role: 'user', content: `ÖZGİN GÖREV:\n${run.task}\n\nSENİN ÖNCEKİ YANITIN:\n${short(speaker.content, 10000)}\n\nDİĞER MODELLER:\n${others.map((other) => `KİMLİK ${other.providerId} / ${other.model}:\n${short(other.content, 9000)}`).join('\n\n')}\n\nWEB KANITLARI:\n${short(researchEvidence, 7000)}\n\nŞema: {"critiques":[{"target":"provider-id veya all","point":"somut sorgu/düzeltme"}],"improvedAnswer":"güncellenmiş eksiksiz yanıtın"}` },
      ], `Çapraz sorgu ${round}: ${PROVIDER_MAP[speaker.providerId].name}`);
      const parsed = extractJson(result.content);
      const live = candidates.find((candidate) => candidate.id === speaker.id)!;
      live.providerId = result.providerId; live.model = result.model;
      if (parsed?.improvedAnswer && String(parsed.improvedAnswer).trim()) live.content = String(parsed.improvedAnswer);
      else if (result.content.trim()) live.content = result.content;
      else event('error', `${PROVIDER_MAP[speaker.providerId].name} çapraz sorguda boş yanıt verdi`, 'Önceki uzman yanıtı korundu.');
      if (Array.isArray(parsed?.critiques)) {
        parsed.critiques.slice(0, 8).forEach((critique: any) => messages.push({ id: uid(), round, from: result.providerId, fromModel: result.model, to: String(critique.target || 'all') as ProviderId | 'all', content: String(critique.point || '') }));
      } else {
        messages.push({ id: uid(), round, from: result.providerId, fromModel: result.model, to: 'all', content: 'Yapılandırılmış sorgu ayrıştırılamadı; geliştirilmiş yanıt ham metinden alındı.' });
      }
      emit();
    }));
    event('review', `Konsey çapraz sorgu turu ${round} tamamlandı`, `${messages.filter((message) => message.round === round).length} model-to-model notu`);
  }
  run.plan[1].status = 'done'; run.plan[2].status = 'running'; run.status = 'synthesizing'; emit();
  const synthesizer = providerReady(options.settings.providers[options.startProvider]) ? options.startProvider : successful[0].providerId;
  const final = await call(synthesizer, [
    { role: 'system', content: `${options.systemPrompt}\nModel konseyinin sentezcisisin. Oy çokluğunu doğruluk sanma; kanıt, teknik tutarlılık ve test edilebilirlikle karar ver. Model tartışmasını kullanıcıya dökme; en iyi tek cevabı üret.` },
    { role: 'user', content: `GÖREV:\n${run.task}\n\nUZMANLARIN GELİŞTİRİLMİŞ YANITLARI:\n${candidates.filter((candidate) => candidate.status === 'done').map((candidate) => `${candidate.providerId}/${candidate.model}:\n${short(candidate.content, 10000)}`).join('\n\n')}\n\nÇAPRAZ SORGULAR:\n${messages.map((message) => `Tur ${message.round} ${message.from} → ${message.to}: ${message.content}`).join('\n')}\n\nGERÇEK WEB KANITLARI:\n${short(researchEvidence, 8000)}\n\nÇelişkileri çöz, güçlü parçaları birleştir ve doğrulanmamış iddiaları ayıkla.` },
  ], 'Konsey nihai sentezi', true);
  if (!final.content.trim()) throw new Error('Konsey sentezi boş döndü; çalışma tamamlanmış sayılmadı.');
  run.plan[2].status = 'done'; run.finalProvider = final.providerId; run.finalModel = final.model;
  run.council!.synthesizer = final.providerId; run.council!.synthesizerModel = final.model;
  run.status = 'completed'; event('success', 'Konsey sentezi tamamlandı', `${candidates.filter((candidate) => candidate.status === 'done').length} uzman · ${messages.length} çapraz sorgu · ${run.handoffs.length} devir`); emit();
  return final;
}

export function makeCommandLog(command: string, reason: string): ToolLog {
  return { id: uid(), type: 'command', label: reason, command, status: 'running', isTest: isTestCommand(command), createdAt: Date.now() };
}

export async function runApprovedCommand(url: string, token: string, log: ToolLog, signal: AbortSignal) {
  const started = Date.now();
  try {
    const result = await executeBridge(url, token, log.command || '', signal);
    log.exitCode = result.exitCode; log.durationMs = result.durationMs; log.status = result.exitCode === 0 && !result.timedOut ? 'done' : 'error';
    log.output = `$ ${result.command}\nçalışma dizini: ${result.workspace}\nexit=${result.exitCode} · ${(result.durationMs / 1000).toFixed(2)} sn${result.timedOut ? ' · ZAMAN AŞIMI' : ''}\n\n[stdout]\n${result.stdout || '(boş)'}\n\n[stderr]\n${result.stderr || '(boş)'}`;
    log.detail = `exit=${result.exitCode} · ${(result.durationMs / 1000).toFixed(1)} sn${log.isTest ? ' · test/doğrulama' : ''}`;
  } catch (error) {
    log.status = 'error'; log.durationMs = Date.now() - started; log.output = error instanceof Error ? error.message : 'Yürütücü hatası'; log.detail = log.output;
  }
  return log;
}
