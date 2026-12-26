import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowDown, ArrowLeftRight, ArrowUp, Bot, Check, ChevronRight, Cloud, Download, Eye, EyeOff,
  FileSearch, KeyRound, Loader2, Network, Play, RefreshCw, Server, ShieldCheck, Terminal, X,
} from 'lucide-react';
import { PROVIDERS, PROVIDER_MAP, providerReady, type OrchestrationSettings, type ProviderHealth, type ProviderId } from '../providers';
import type { GroqModel } from '../types';
import type { BridgeHealth } from '../agent/tools';

type Props = {
  settings: OrchestrationSettings;
  health: Partial<Record<ProviderId, ProviderHealth>>;
  models: Partial<Record<ProviderId, GroqModel[]>>;
  bridgeHealth?: BridgeHealth;
  bridgeChecking: boolean;
  onChange: (patch: Partial<OrchestrationSettings>) => void;
  onTest: (id: ProviderId) => Promise<void>;
  onTestResearch: () => Promise<void>;
  onCheckBridge: () => Promise<void>;
  onDownloadBridge: () => void;
  onClose: () => void;
};

function Toggle({ value, onClick, label }: { value: boolean; onClick: () => void; label: string }) {
  return <button type="button" role="switch" aria-checked={value} aria-label={label} onClick={onClick} className={`toggle-track ${value ? 'on' : ''}`} />;
}

export default function ProviderCenter(props: Props) {
  const { settings, health, models, onChange, onClose } = props;
  const [tab, setTab] = useState<'providers' | 'route' | 'agent' | 'tools'>('providers');
  const [selected, setSelected] = useState<ProviderId>(settings.activeProvider);
  const [visibleKey, setVisibleKey] = useState(false);
  const [researchStatus, setResearchStatus] = useState('');
  const [researchTesting, setResearchTesting] = useState(false);
  const reduceMotion = useReducedMotion();
  const definition = PROVIDER_MAP[selected];
  const config = settings.providers[selected];
  const selectedHealth = health[selected];

  const patchProvider = (id: ProviderId, patch: Partial<OrchestrationSettings['providers'][ProviderId]>) => {
    onChange({ providers: { ...settings.providers, [id]: { ...settings.providers[id], ...patch } } });
  };
  const moveRoute = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= settings.route.length) return;
    const route = [...settings.route];
    [route[index], route[target]] = [route[target], route[index]];
    onChange({ route });
  };
  const toggleCouncil = (id: ProviderId) => {
    const exists = settings.councilMembers.includes(id);
    if (!exists && settings.councilMembers.length >= 5) return;
    onChange({ councilMembers: exists ? settings.councilMembers.filter((item) => item !== id) : [...settings.councilMembers, id] });
  };
  const testResearch = async () => {
    setResearchTesting(true); setResearchStatus('');
    try { await props.onTestResearch(); setResearchStatus('Arama doğrulandı; gerçek sonuçlar alındı.'); }
    catch (error) { setResearchStatus(error instanceof Error ? error.message : 'Arama testi başarısız.'); }
    finally { setResearchTesting(false); }
  };

  return (
    <motion.div className="modal-backdrop fixed inset-0 z-[85] overflow-y-auto p-2 sm:p-5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <motion.section role="dialog" aria-modal="true" aria-labelledby="provider-title" initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 22, clipPath: 'inset(5% 0 5% 0)' }} animate={{ opacity: 1, y: 0, clipPath: 'inset(0% 0 0% 0)' }} exit={{ opacity: 0, y: 12 }} transition={{ duration: .35, ease: [0.22, 1, 0.36, 1] }} className="modal-panel mx-auto flex h-[min(850px,calc(100dvh-40px))] min-h-[560px] w-full max-w-[1060px] flex-col">
        <header className="flex h-[65px] flex-none items-center gap-3 border-b hairline px-4 sm:px-6">
          <Network size={19} className="accent-text" /><div><p className="text-[8px] uppercase tracking-[.15em] accent-text">KABUK / ORCHESTRATION</p><h2 id="provider-title" className="mt-1 font-display text-sm font-semibold">Sağlayıcı ve Ajan Merkezi</h2></div>
          <div className="ml-auto hidden items-center gap-2 text-[8px] muted-text md:flex"><span className="status-dot connected" />{PROVIDERS.filter((provider) => providerReady(settings.providers[provider.id])).length} tanımlı servis</div>
          <button type="button" className="icon-button ml-auto md:ml-3" onClick={onClose} aria-label="Merkezi kapat"><X size={17} /></button>
        </header>
        <nav className="grid flex-none grid-cols-4 border-b hairline px-1 sm:px-4">
          {([['providers', 'Sağlayıcılar', Cloud], ['route', 'Devir & konsey', ArrowLeftRight], ['agent', 'Ajan bütçesi', Bot], ['tools', 'Web & yürütücü', Terminal]] as const).map(([value, label, Icon]) => <button key={value} type="button" onClick={() => setTab(value)} className={`relative flex h-12 items-center justify-center gap-2 text-[8px] uppercase tracking-[.05em] sm:text-[9px] sm:tracking-[.1em] ${tab === value ? 'accent-text' : 'muted-text'}`}><Icon size={12} className="hidden sm:block" />{label}{tab === value && <motion.span layoutId="provider-tab" className="absolute inset-x-2 bottom-0 h-px bg-[var(--accent)]" />}</button>)}
        </nav>

        <div className="chat-scroll min-h-0 flex-1 overflow-y-auto">
          {tab === 'providers' && (
            <div className="grid min-h-full md:grid-cols-[240px_1fr]">
              <div className="border-b hairline p-2 md:border-b-0 md:border-r">
                {PROVIDERS.map((provider) => {
                  const item = settings.providers[provider.id];
                  const state = health[provider.id]?.status || 'idle';
                  return <button key={provider.id} type="button" onClick={() => { setSelected(provider.id); setVisibleKey(false); }} className={`flex w-full items-center gap-2 border-l px-3 py-3 text-left ${selected === provider.id ? 'border-[var(--accent)] bg-[rgba(var(--accent-rgb),.05)]' : 'border-transparent hover:bg-[var(--panel-raised)]'}`}><span className={`status-dot ${state === 'ready' ? 'connected' : state === 'checking' ? 'connecting' : state === 'error' || state === 'cooldown' ? 'error' : providerReady(item) ? 'connecting' : ''}`} /><div className="min-w-0"><p className={`text-[10px] ${selected === provider.id ? 'text-[var(--text)]' : 'muted-text'}`}>{provider.name}</p><p className="mt-1 truncate text-[7px] text-[var(--dim)]">{item.model}</p></div>{settings.activeProvider === provider.id && <span className="ml-auto text-[7px] accent-text">ANA</span>}</button>;
                })}
              </div>
              <AnimatePresence mode="wait">
                <motion.div key={selected} initial={reduceMotion ? false : { opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -5 }} className="p-5 sm:p-7">
                  <div className="flex items-start gap-4"><div><p className="text-[8px] uppercase tracking-[.14em] accent-text">{definition.shortName} / {definition.local ? 'LOCAL' : 'CLOUD'}</p><h3 className="mt-2 font-display text-2xl font-semibold tracking-[-.03em]">{definition.name}</h3><p className="mt-2 max-w-lg text-[10px] leading-relaxed muted-text">{definition.description}</p></div><div className="ml-auto flex items-center gap-3"><span className="text-[8px] muted-text">{config.enabled ? 'ETKİN' : 'KAPALI'}</span><Toggle value={config.enabled} onClick={() => patchProvider(selected, { enabled: !config.enabled })} label={`${definition.name} servisini etkinleştir`} /></div></div>

                  <div className="mt-7 grid gap-5 lg:grid-cols-2">
                    <section className="space-y-4">
                      <div><label className="terminal-label" htmlFor="provider-key">API anahtarı {definition.local && <span className="normal-case">(yerelde isteğe bağlı)</span>}</label><div className="relative"><input id="provider-key" type={visibleKey ? 'text' : 'password'} value={config.apiKey} onChange={(event) => patchProvider(selected, { apiKey: event.target.value })} placeholder={definition.keyPlaceholder} autoComplete="off" spellCheck={false} className="terminal-input pr-11 text-[10px]" /><button type="button" onClick={() => setVisibleKey(!visibleKey)} className="absolute inset-y-0 right-0 grid w-10 place-items-center muted-text" aria-label="Anahtar görünürlüğü">{visibleKey ? <EyeOff size={14} /> : <Eye size={14} />}</button></div><div className="mt-2 flex items-center justify-between gap-2"><button type="button" onClick={() => patchProvider(selected, { rememberKey: !config.rememberKey })} className="flex items-center gap-2 text-[8px] muted-text"><span className={`grid h-3.5 w-3.5 place-items-center border ${config.rememberKey ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]' : 'hairline'}`}>{config.rememberKey && <Check size={9} />}</span>Bu cihazda sakla</button><a href={definition.keyUrl} target="_blank" rel="noreferrer" className="text-[8px] accent-text underline underline-offset-4">{definition.local ? 'Ollama’yı kur' : 'Anahtar al'} ↗</a></div></div>
                      <div><label className="terminal-label" htmlFor="provider-url">OpenAI uyumlu temel adres</label><input id="provider-url" value={config.baseUrl} onChange={(event) => patchProvider(selected, { baseUrl: event.target.value })} spellCheck={false} className="terminal-input text-[9px]" /></div>
                      <div><div className="flex items-center justify-between"><label className="terminal-label" htmlFor="provider-model">Model kimliği</label><span className="text-[7px] text-[var(--dim)]">Elle de yazılabilir</span></div><input id="provider-model" list={`models-${selected}`} value={config.model} onChange={(event) => patchProvider(selected, { model: event.target.value })} spellCheck={false} className="terminal-input text-[10px]" /><datalist id={`models-${selected}`}>{(models[selected] || definition.defaults).map((model) => <option key={model.id} value={model.id}>{model.ownedBy} · {Math.round(model.contextWindow / 1000)}K</option>)}</datalist><p className="mt-2 text-[8px] text-[var(--dim)]">{(models[selected] || definition.defaults).find((model) => model.id === config.model)?.contextWindow.toLocaleString('tr-TR') || '—'} token bağlam metadata’sı</p></div>
                    </section>
                    <section className="border hairline p-4">
                      <div className="flex items-center gap-2 text-[9px] uppercase tracking-[.12em] muted-text"><Server size={13} />Bağlantı doğrulama</div>
                      <div className="mt-5 flex items-center gap-3"><span className={`status-dot ${selectedHealth?.status === 'ready' ? 'connected' : selectedHealth?.status === 'checking' ? 'connecting' : selectedHealth?.status === 'error' || selectedHealth?.status === 'cooldown' ? 'error' : ''}`} /><div><p className="text-[10px]">{selectedHealth?.status === 'ready' ? 'Model listesi doğrulandı' : selectedHealth?.status === 'checking' ? 'Sağlayıcı sorgulanıyor' : selectedHealth?.status === 'cooldown' ? 'Kota beklemesinde' : selectedHealth?.status === 'error' ? 'Son test başarısız' : 'Henüz test edilmedi'}</p>{selectedHealth?.checkedAt && <p className="mt-1 text-[7px] text-[var(--dim)]">{new Date(selectedHealth.checkedAt).toLocaleString('tr-TR')}</p>}</div></div>
                      {selectedHealth?.detail && <p className="mt-4 max-h-28 overflow-y-auto border-l border-[var(--line-bright)] pl-3 text-[8px] leading-relaxed muted-text">{selectedHealth.detail}</p>}
                      <button type="button" onClick={() => void props.onTest(selected)} disabled={selectedHealth?.status === 'checking'} className="button-accent mt-5 w-full">{selectedHealth?.status === 'checking' ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} Gerçek /models isteği yap</button>
                      <button type="button" onClick={() => onChange({ activeProvider: selected, mode: settings.mode })} className="button-ghost mt-2 w-full">Ana sağlayıcı olarak kullan<ChevronRight size={12} className="ml-auto" /></button>
                      <p className="mt-4 text-[8px] leading-relaxed text-[var(--dim)]">Test yalnızca model listesini doğrular. Seçilen modelin akış, JSON veya araç yönergesi davranışı çalışma sırasında ayrıca gözlemlenir.</p>
                    </section>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          )}

          {tab === 'route' && (
            <motion.div initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="grid gap-7 p-5 sm:p-7 lg:grid-cols-2">
              <section><div className="flex items-start gap-4"><div><p className="text-[8px] uppercase tracking-[.14em] accent-text">Otomatik el devirme</p><h3 className="mt-2 font-display text-xl font-semibold">Kota biterse iş yarıda kalmasın.</h3></div><div className="ml-auto"><Toggle value={settings.failover} onClick={() => onChange({ failover: !settings.failover })} label="Otomatik failover" /></div></div><p className="mt-3 text-[9px] leading-relaxed muted-text">401, 402, 429, model/ağ hatası veya akış kesilmesinde sıradaki hazır servis denenir. Devirden önce plan, son kısmi metin ve gerçek araç çıktıları paketlenir.</p><div className="mt-5 border-t hairline">{settings.route.map((id, index) => <div key={id} className="flex items-center gap-3 border-b hairline py-2.5"><span className="w-5 text-[8px] text-[var(--dim)]">{String(index + 1).padStart(2, '0')}</span><span className={`status-dot ${providerReady(settings.providers[id]) ? 'connected' : ''}`} /><div className="min-w-0"><p className="text-[9px]">{PROVIDER_MAP[id].name}</p><p className="mt-0.5 truncate text-[7px] text-[var(--dim)]">{settings.providers[id].model}</p></div><div className="ml-auto flex"><button type="button" disabled={index === 0} onClick={() => moveRoute(index, -1)} className="icon-button !h-7 !w-7 border-0 disabled:opacity-20" aria-label="Yukarı taşı"><ArrowUp size={12} /></button><button type="button" disabled={index === settings.route.length - 1} onClick={() => moveRoute(index, 1)} className="icon-button !h-7 !w-7 border-0 disabled:opacity-20" aria-label="Aşağı taşı"><ArrowDown size={12} /></button></div></div>)}</div></section>
              <section><p className="text-[8px] uppercase tracking-[.14em] accent-text">Model konseyi</p><h3 className="mt-2 font-display text-xl font-semibold">En fazla beş bağımsız uzman.</h3><p className="mt-3 text-[9px] leading-relaxed muted-text">Her üye önce bağımsız yanıt üretir. Sonraki turlarda diğerlerinin yanıtlarını görür, somut itirazlar yollar ve kendi çözümünü geliştirir. Sentezci son cevabı yazar.</p><div className="mt-5 grid gap-2 sm:grid-cols-2">{PROVIDERS.map((provider) => { const checked = settings.councilMembers.includes(provider.id); const ready = providerReady(settings.providers[provider.id]); return <button key={provider.id} type="button" disabled={!ready || (!checked && settings.councilMembers.length >= 5)} onClick={() => toggleCouncil(provider.id)} className={`flex items-center gap-2 border p-3 text-left disabled:cursor-not-allowed disabled:opacity-30 ${checked ? 'border-[var(--accent)]' : 'hairline'}`}><span className={`grid h-4 w-4 place-items-center border ${checked ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]' : 'hairline'}`}>{checked && <Check size={10} />}</span><div><p className="text-[9px]">{provider.shortName}</p><p className="mt-1 text-[7px] text-[var(--dim)]">{ready ? settings.providers[provider.id].model : 'Anahtar ve etkinleştirme gerekli'}</p></div></button>; })}</div><div className="mt-6"><div className="mb-3 flex justify-between"><label className="terminal-label mb-0" htmlFor="debate-rounds">Çapraz sorgu turu</label><output className="text-[10px] accent-text">{settings.debateRounds}</output></div><input id="debate-rounds" type="range" min="1" max="3" step="1" value={settings.debateRounds} onChange={(event) => onChange({ debateRounds: Number(event.target.value) })} /><p className="mt-2 text-[8px] text-[var(--dim)]">{settings.councilMembers.length} üye × (1 bağımsız + {settings.debateRounds} sorgu) + 1 sentez çağrısı. API maliyetlerini kontrol edin.</p></div></section>
            </motion.div>
          )}

          {tab === 'agent' && (
            <motion.div initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="p-5 sm:p-7">
              <p className="text-[8px] uppercase tracking-[.14em] accent-text">Otonom çalışma bütçeleri</p><h3 className="mt-2 max-w-xl font-display text-2xl font-semibold tracking-[-.03em]">Daha iyi sonuç için planla, kullan, denetle, düzelt.</h3><p className="mt-3 max-w-2xl text-[10px] leading-relaxed muted-text">Ajan her adımda web veya terminal aracı isteyebilir. Denetim modeli kanıt eksiklerini raporlar; onay yoksa düzeltme turu açılır. Bütçeler gerçek API çağrısı ve üretim sınırlarıdır.</p>
              <div className="mt-8 grid gap-7 md:grid-cols-3">{[
                { id: 'agent-steps', label: 'Azami plan adımı', value: settings.agentSteps, min: 2, max: 6, key: 'agentSteps' as const, detail: 'Modelin parçalayabileceği görev sayısı.' },
                { id: 'review-rounds', label: 'Denetim / düzeltme turu', value: settings.reviewRounds, min: 1, max: 3, key: 'reviewRounds' as const, detail: 'Erken teknik onay gelirse tur durur.' },
                { id: 'tool-calls', label: 'Adım başına araç bütçesi', value: settings.maxToolCalls, min: 1, max: 8, key: 'maxToolCalls' as const, detail: 'Tekrarlanan araştırma ve komut sınırı.' },
              ].map((item) => <section key={item.key} className="border-t border-[var(--line-bright)] pt-4"><div className="flex items-center justify-between"><label htmlFor={item.id} className="terminal-label mb-0">{item.label}</label><output className="font-display text-2xl accent-text">{item.value}</output></div><input id={item.id} className="mt-5" type="range" min={item.min} max={item.max} value={item.value} onChange={(event) => onChange({ [item.key]: Number(event.target.value) })} /><p className="mt-3 text-[8px] leading-relaxed text-[var(--dim)]">{item.detail}</p></section>)}</div>
              <div className="mt-8 flex items-center gap-4 border-y hairline py-4"><div><p className="text-[10px]">Planlamadan önce otomatik web araştırması</p><p className="mt-1 text-[8px] leading-relaxed muted-text">Tavily yapılandırılmışsa özgün görev için gerçek kaynaklar getirir; anahtar yoksa açıkça atlandığını kaydeder.</p></div><div className="ml-auto"><Toggle value={settings.autoResearch} onClick={() => onChange({ autoResearch: !settings.autoResearch })} label="Otomatik araştırma" /></div></div>
              <div className="mt-6 grid gap-4 md:grid-cols-3">{[
                ['01', 'Plan kanıtı', 'Geçersiz model JSON’u başarılı plan gibi gösterilmez; güvenli plan kullanıldığı açıkça kaydedilir.'],
                ['02', 'Yürütme kanıtı', 'stdout, stderr, exit kodu, süre ve web URL’leri nihai modele geri beslenir.'],
                ['03', 'Dürüst teslim', 'Test çalışmadıysa başarı iddiası engellenir; başarısız çıktı ve kota devirleri saklanır.'],
              ].map(([index, title, detail]) => <div key={index} className="border hairline p-4"><span className="text-[8px] accent-text">{index}</span><p className="mt-3 text-[10px]">{title}</p><p className="mt-2 text-[8px] leading-relaxed muted-text">{detail}</p></div>)}</div>
            </motion.div>
          )}

          {tab === 'tools' && (
            <motion.div initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="grid gap-7 p-5 sm:p-7 lg:grid-cols-2">
              <section><div className="flex items-center gap-2"><FileSearch size={17} className="accent-text" /><h3 className="font-display text-lg font-semibold">Gerçek internet araştırması</h3></div><p className="mt-3 text-[9px] leading-relaxed muted-text">Tavily Search API; güncel sonuçları, içerik parçalarını ve kaynak URL’lerini döndürür. Ajan bu sonuçları görmeden araştırma yaptığını iddia edemez.</p><label className="terminal-label mt-5" htmlFor="tavily-key">Tavily API anahtarı</label><input id="tavily-key" type="password" value={settings.tavilyKey} onChange={(event) => onChange({ tavilyKey: event.target.value })} placeholder="tvly-…" className="terminal-input text-[10px]" autoComplete="off" /><div className="mt-2 flex items-center justify-between"><button type="button" onClick={() => onChange({ rememberTavily: !settings.rememberTavily })} className="flex items-center gap-2 text-[8px] muted-text"><span className={`grid h-3.5 w-3.5 place-items-center border ${settings.rememberTavily ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]' : 'hairline'}`}>{settings.rememberTavily && <Check size={9} />}</span>Cihazda sakla</button><a href="https://app.tavily.com/" target="_blank" rel="noreferrer" className="text-[8px] accent-text">Tavily’yi aç ↗</a></div><button type="button" onClick={() => void testResearch()} disabled={researchTesting || !settings.tavilyKey} className="button-ghost mt-5 w-full">{researchTesting ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />} Gerçek aramayı test et</button>{researchStatus && <p className="mt-3 text-[8px] leading-relaxed muted-text">{researchStatus}</p>}</section>
              <section><div className="flex items-center gap-2"><Terminal size={17} className="accent-text" /><h3 className="font-display text-lg font-semibold">Yerel komut ve test köprüsü</h3></div><p className="mt-3 text-[9px] leading-relaxed muted-text">Tarayıcı komut çalıştıramaz. Bu Python köprüsü Linux’ta gerçek süreç başlatır; ajanın her komutu web arayüzünde ayrıca onaylanır.</p><div className="mt-4 grid gap-3"><div><label className="terminal-label" htmlFor="bridge-url">Köprü adresi</label><input id="bridge-url" value={settings.bridgeUrl} onChange={(event) => onChange({ bridgeUrl: event.target.value })} className="terminal-input text-[9px]" /></div><div><label className="terminal-label" htmlFor="bridge-token">Oturum tokenı</label><input id="bridge-token" type="password" value={settings.bridgeToken} onChange={(event) => onChange({ bridgeToken: event.target.value })} className="terminal-input text-[9px]" placeholder="Terminalde gösterilen token" /></div></div><button type="button" onClick={() => onChange({ rememberBridgeToken: !settings.rememberBridgeToken })} className="mt-2 flex items-center gap-2 text-[8px] muted-text"><span className={`grid h-3.5 w-3.5 place-items-center border ${settings.rememberBridgeToken ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]' : 'hairline'}`}>{settings.rememberBridgeToken && <Check size={9} />}</span>Tokenı cihazda sakla</button><div className="mt-4 flex gap-2"><button type="button" onClick={props.onDownloadBridge} className="button-ghost flex-1"><Download size={12} />köprüyü indir</button><button type="button" onClick={() => void props.onCheckBridge()} disabled={props.bridgeChecking} className="button-accent flex-1">{props.bridgeChecking ? <Loader2 size={12} className="animate-spin" /> : <ShieldCheck size={12} />}Bağlantıyı test et</button></div>{props.bridgeHealth ? <div className="mt-3 border-l border-[var(--accent)] pl-3 text-[8px] leading-relaxed muted-text"><p className="accent-text">Yürütücü hazır · Python {props.bridgeHealth.python}</p><p className="mt-1 break-all">{props.bridgeHealth.workspace}</p><p className="mt-1">{props.bridgeHealth.platform}</p></div> : <p className="mt-3 text-[8px] leading-relaxed text-[var(--dim)]">Terminalde <code>python3 kabuk-bridge.py</code> çalıştırın, gösterilen tokenı buraya yapıştırın.</p>}<div className="mt-5 border-t hairline pt-4 text-[8px] leading-relaxed text-[var(--dim)]"><ShieldCheck size={12} className="mb-2 warning-text" />Köprü yalnızca loopback adresinde dinler ve token ister; buna rağmen sandbox değildir. Onaylanan komut kullanıcı yetkilerinizle çalışır.</div></section>
            </motion.div>
          )}
        </div>
        <footer className="flex flex-none items-center gap-2 border-t hairline px-4 py-3 text-[7px] uppercase tracking-[.1em] text-[var(--dim)] sm:px-6"><KeyRound size={10} />Anahtarlar seçiminize göre yalnızca bu cihazda saklanır<span className="ml-auto hidden sm:inline">Her API çağrısı kendi sağlayıcınızın kotasını kullanır</span></footer>
      </motion.section>
    </motion.div>
  );
}
