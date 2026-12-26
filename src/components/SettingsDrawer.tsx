import { useState } from 'react';
import { Check, KeyRound, RefreshCw, RotateCcw, Settings2, Terminal, Trash2, X } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { DEFAULT_SYSTEM_PROMPT, SYSTEM_PRESETS } from '../data';
import type { ConnectionState, GroqModel, Settings } from '../types';

type Props = {
  settings: Settings;
  models: GroqModel[];
  connection: ConnectionState;
  onChange: (patch: Partial<Settings>) => void;
  onClose: () => void;
  onApiKey: () => void;
  onRefreshModels: () => void;
  onGuide: () => void;
  onDisconnect: () => void;
};

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={onChange} className={`toggle-track ${checked ? 'on' : ''}`} />;
}

export default function SettingsDrawer({ settings, models, connection, onChange, onClose, onApiKey, onRefreshModels, onGuide, onDisconnect }: Props) {
  const [tab, setTab] = useState<'model' | 'interface'>('model');
  const reduceMotion = useReducedMotion();
  const selectedModel = models.find((model) => model.id === settings.model);

  return (
    <>
      <motion.button
        type="button"
        aria-label="Ayarları kapat"
        className="modal-backdrop fixed inset-0 z-40 cursor-default"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose}
      />
      <motion.aside
        initial={reduceMotion ? { opacity: 0 } : { x: '100%' }}
        animate={reduceMotion ? { opacity: 1 } : { x: 0 }}
        exit={reduceMotion ? { opacity: 0 } : { x: '100%' }}
        transition={{ duration: .36, ease: [0.22, 1, 0.36, 1] }}
        className="panel fixed inset-y-0 right-0 z-50 flex w-full max-w-[430px] flex-col border-l"
        aria-label="Sohbet ayarları"
      >
        <header className="flex h-[65px] flex-none items-center gap-3 border-b hairline px-5">
          <Settings2 size={17} className="accent-text" />
          <div><h2 className="font-display text-sm font-semibold">Çalışma alanı</h2><p className="mt-0.5 text-[9px] uppercase tracking-[.12em] muted-text">Ayarlar bu oturuma uygulanır</p></div>
          <button type="button" className="icon-button ml-auto" onClick={onClose} aria-label="Ayarları kapat"><X size={17} /></button>
        </header>
        <div className="grid flex-none grid-cols-2 border-b hairline">
          {(['model', 'interface'] as const).map((item) => (
            <button key={item} type="button" onClick={() => setTab(item)} className={`relative h-11 text-[10px] uppercase tracking-[.12em] ${tab === item ? 'accent-text' : 'muted-text'}`}>
              {item === 'model' ? 'Model & davranış' : 'Terminal & arayüz'}
              {tab === item && <motion.span layoutId="settings-tab" className="absolute inset-x-5 bottom-0 h-px bg-[var(--accent)]" />}
            </button>
          ))}
        </div>

        <div className="chat-scroll min-h-0 flex-1 overflow-y-auto p-5">
          {tab === 'model' ? (
            <motion.div initial={reduceMotion ? false : { opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} className="space-y-7">
              <section>
                <div className="mb-3 flex items-center justify-between">
                  <span className="terminal-label mb-0">01 / Bağlantı</span>
                  <span className={`status-dot ${connection}`} />
                </div>
                <button type="button" onClick={onApiKey} className="flex w-full items-center gap-3 border hairline p-3 text-left hover:border-[var(--line-bright)]">
                  <KeyRound size={16} className="accent-text" />
                  <div className="min-w-0"><p className="text-[11px]">Çok sağlayıcılı bağlantı merkezi</p><p className="mt-1 truncate text-[9px] muted-text">Groq, OpenRouter, Gemini, Mistral, Cerebras, Together, OpenAI ve Ollama</p></div>
                  <span className="ml-auto text-[9px] accent-text">YÖNET</span>
                </button>
                {settings.apiKey && <button type="button" onClick={onDisconnect} className="mt-2 flex items-center gap-1.5 text-[9px] text-[var(--dim)] hover:text-[var(--danger)]"><Trash2 size={11} /> Groq anahtarını bu cihazdan kaldır</button>}
              </section>

              <section>
                <div className="mb-2 flex items-center justify-between">
                  <label htmlFor="model-select" className="terminal-label mb-0">02 / Model</label>
                  <button type="button" onClick={onRefreshModels} disabled={connection === 'connecting'} className="flex items-center gap-1.5 text-[9px] muted-text hover:text-[var(--accent)] disabled:opacity-40"><RefreshCw size={11} className={connection === 'connecting' ? 'animate-spin' : ''} /> LİSTEYİ YENİLE</button>
                </div>
                <select id="model-select" value={settings.model} onChange={(event) => onChange({ model: event.target.value })} className="terminal-input cursor-pointer appearance-none text-xs">
                  {!models.some((model) => model.id === settings.model) && <option value={settings.model}>{settings.model}</option>}
                  {models.map((model) => <option key={model.id} value={model.id}>{model.id}</option>)}
                </select>
                <div className="mt-2 flex items-center justify-between text-[9px] text-[var(--dim)]">
                  <span>{selectedModel?.ownedBy || 'Sağlayıcı bilgisi bağlantıda alınır'}</span>
                  <span>{selectedModel ? `${Math.round(selectedModel.contextWindow / 1024)}K bağlam` : 'Bağlam: —'}</span>
                </div>
              </section>

              <section>
                <div className="mb-3 flex items-center justify-between"><label htmlFor="temperature" className="terminal-label mb-0">03 / Sıcaklık</label><output className="text-xs accent-text">{settings.temperature.toFixed(2)}</output></div>
                <input id="temperature" type="range" min="0" max="2" step="0.05" value={settings.temperature} onChange={(event) => onChange({ temperature: Number(event.target.value) })} />
                <div className="mt-2 flex justify-between text-[9px] text-[var(--dim)]"><span>Kararlı / 0</span><span>Yaratıcı / 2</span></div>
              </section>

              <section>
                <div className="mb-2 flex items-center justify-between"><label htmlFor="max-tokens" className="terminal-label mb-0">04 / Azami çıktı</label><span className="text-[9px] muted-text">token</span></div>
                <input id="max-tokens" type="number" min={128} max={32768} step={128} value={settings.maxTokens} onChange={(event) => onChange({ maxTokens: Math.min(32768, Math.max(128, Number(event.target.value) || 128)) })} className="terminal-input text-xs" />
                <p className="mt-2 text-[9px] leading-relaxed text-[var(--dim)]">Modelin izin verdiği sınırı aşan değerler ilgili API sağlayıcısı tarafından reddedilebilir.</p>
              </section>

              <section>
                <div className="mb-3 flex items-center justify-between"><label htmlFor="system-prompt" className="terminal-label mb-0">05 / Sistem rolü</label><button type="button" onClick={() => onChange({ systemPrompt: DEFAULT_SYSTEM_PROMPT })} className="text-[9px] muted-text hover:text-[var(--accent)]"><RotateCcw size={11} className="mr-1 inline" />SIFIRLA</button></div>
                <div className="mb-3 grid grid-cols-2 gap-1.5">
                  {SYSTEM_PRESETS.map((preset) => (
                    <button key={preset.id} type="button" title={preset.short} onClick={() => onChange({ systemPrompt: preset.prompt })} className={`border p-2 text-left text-[10px] transition-colors ${settings.systemPrompt === preset.prompt ? 'border-[var(--accent)] accent-text' : 'hairline muted-text hover:text-[var(--text)]'}`}>
                      <span className="flex items-center justify-between">{preset.name}{settings.systemPrompt === preset.prompt && <Check size={11} />}</span>
                    </button>
                  ))}
                </div>
                <textarea id="system-prompt" value={settings.systemPrompt} onChange={(event) => onChange({ systemPrompt: event.target.value })} rows={7} className="terminal-input resize-y text-[11px] leading-relaxed" />
              </section>
            </motion.div>
          ) : (
            <motion.div initial={reduceMotion ? false : { opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} className="space-y-7">
              <section className="space-y-1">
                <span className="terminal-label">01 / Yanıt davranışı</span>
                {[
                  { title: 'Akışlı yanıt', detail: 'Tokenları üretilirken gerçek zamanlı gösterir.', value: settings.stream, key: 'stream' as const },
                  { title: 'Enter ile gönder', detail: 'Kapalıyken Ctrl + Enter ile gönderilir.', value: settings.enterToSend, key: 'enterToSend' as const },
                  { title: 'Anahtarı bu cihazda sakla', detail: 'Kapalıyken anahtar yalnızca bu sekmede kalır.', value: settings.rememberKey, key: 'rememberKey' as const },
                ].map((item) => (
                  <div key={item.key} className="flex items-center gap-4 border-b hairline py-4">
                    <div><p className="text-[11px]">{item.title}</p><p className="mt-1 text-[9px] leading-relaxed muted-text">{item.detail}</p></div>
                    <div className="ml-auto"><Toggle checked={item.value} label={item.title} onChange={() => onChange({ [item.key]: !item.value })} /></div>
                  </div>
                ))}
              </section>

              <section>
                <div className="mb-3 flex items-center justify-between"><label htmlFor="font-size" className="terminal-label mb-0">02 / Yazı boyutu</label><output className="text-xs accent-text">{settings.fontSize}px</output></div>
                <input id="font-size" type="range" min="13" max="19" step="1" value={settings.fontSize} onChange={(event) => onChange({ fontSize: Number(event.target.value) })} />
              </section>

              <section>
                <span className="terminal-label">03 / Fosfor rengi</span>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    ['phosphor', 'Fosfor', '#b9f56a'],
                    ['ice', 'Buz', '#8ee8ee'],
                    ['amber', 'Amber', '#f2c66d'],
                  ] as const).map(([value, label, color]) => (
                    <button key={value} type="button" onClick={() => onChange({ accent: value })} className={`border p-3 text-left text-[10px] ${settings.accent === value ? 'border-[var(--accent)]' : 'hairline'}`}>
                      <span className="mb-3 block h-2 w-2" style={{ backgroundColor: color, boxShadow: `0 0 8px ${color}55` }} />
                      <span className={settings.accent === value ? 'accent-text' : 'muted-text'}>{label}</span>
                    </button>
                  ))}
                </div>
              </section>

              <section className="border hairline p-4">
                <Terminal size={17} className="accent-text" />
                <h3 className="mt-3 font-display text-sm">Aynı deneyim, gerçek kabuğunuzda.</h3>
                <p className="mt-2 text-[10px] leading-relaxed muted-text">Web arayüzü bağımsızdır. Linux terminalinizde çalışan Python istemcisi; akış, oturum kaydı ve komut desteğiyle birlikte gelir.</p>
                <button type="button" onClick={onGuide} className="button-ghost mt-4 w-full">CLI kurulum rehberini aç</button>
              </section>

              <section className="text-[9px] leading-relaxed text-[var(--dim)]">
                <p className="mb-2 uppercase tracking-[.12em] muted-text">Gizlilik notu</p>
                Tarayıcı istemcisi yalnızca yapılandırdığınız model sağlayıcılarına, isteğe bağlı Tavily aramasına ve açıkça bağladığınız localhost yürütücüsüne istek gönderir. Sohbetler ve ayarlar bu cihazın localStorage alanında tutulur. “Anahtarı sakla” kapalıysa ilgili API anahtarı kalıcı depoya yazılmaz.
              </section>
            </motion.div>
          )}
        </div>
      </motion.aside>
    </>
  );
}
