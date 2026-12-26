import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { CheckCircle2, ChevronDown, CircleX, Loader2, Play, Settings2, Terminal, Trash2, X } from 'lucide-react';
import type { ToolLog } from '../agent/types';
import type { BridgeHealth } from '../agent/tools';

const QUICK_COMMANDS = [
  { label: 'Depo durumu', command: 'pwd && git status --short && git branch --show-current' },
  { label: 'Node test + build', command: 'node --version && npm --version && npm test && npm run build' },
  { label: 'Python doğrulama', command: 'python3 --version && python3 -m pytest -q' },
  { label: 'Sistem kaynakları', command: 'df -h . && free -h && uname -a' },
];

function loadHistory(): ToolLog[] {
  try { return JSON.parse(localStorage.getItem('kabuk.manual-terminal.v1') || '[]').slice(0, 30); }
  catch { return []; }
}

export default function TerminalDrawer({ bridgeHealth, initialCommand = '', onExecute, onConfigure, onClose }: {
  bridgeHealth?: BridgeHealth;
  initialCommand?: string;
  onExecute: (command: string) => Promise<ToolLog>;
  onConfigure: () => void;
  onClose: () => void;
}) {
  const [command, setCommand] = useState(initialCommand);
  const [history, setHistory] = useState<ToolLog[]>(loadHistory);
  const [running, setRunning] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    try { localStorage.setItem('kabuk.manual-terminal.v1', JSON.stringify(history.slice(0, 30))); } catch { /* best effort */ }
  }, [history]);

  const execute = async () => {
    if (!command.trim() || running) return;
    setRunning(true);
    const executed = command.trim();
    try {
      const result = await onExecute(executed);
      setHistory((items) => [result, ...items].slice(0, 30));
      setCommand('');
    } finally { setRunning(false); }
  };

  return (
    <>
      <motion.button type="button" aria-label="Manuel terminali kapat" className="modal-backdrop fixed inset-0 z-[70]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <motion.aside role="dialog" aria-modal="true" aria-labelledby="terminal-title" initial={reduceMotion ? { opacity: 0 } : { x: '100%' }} animate={reduceMotion ? { opacity: 1 } : { x: 0 }} exit={reduceMotion ? { opacity: 0 } : { x: '100%' }} transition={{ duration: .34, ease: [0.22, 1, 0.36, 1] }} className="panel fixed inset-y-0 right-0 z-[75] flex w-full max-w-[660px] flex-col border-l">
        <header className="flex h-[65px] flex-none items-center gap-3 border-b hairline px-5"><Terminal size={18} className="accent-text" /><div><p className="text-[8px] uppercase tracking-[.14em] accent-text">localhost / onaylı süreç</p><h2 id="terminal-title" className="mt-1 font-display text-sm font-semibold">Manuel Linux terminali</h2></div><span className={`status-dot ml-auto ${bridgeHealth ? 'connected' : 'error'}`} /><button type="button" className="icon-button" onClick={onClose} aria-label="Terminali kapat"><X size={17} /></button></header>
        <div className="flex-none border-b hairline p-4 sm:p-5">
          {bridgeHealth ? <div className="mb-3 flex items-center gap-2 text-[8px] muted-text"><CheckCircle2 size={12} className="accent-text" /><span className="truncate">{bridgeHealth.workspace}</span><span className="ml-auto flex-none">Python {bridgeHealth.python}</span></div> : <div className="mb-3 flex items-center gap-3 border-l-2 border-[var(--warning)] pl-3"><p className="text-[8px] leading-relaxed muted-text">Köprü doğrulanmadı. Komut göndermek gerçek hatayı döndürür; sahte çıktı üretilmez.</p><button type="button" onClick={onConfigure} className="button-ghost ml-auto flex-none"><Settings2 size={11} />Kur</button></div>}
          <div className="input-shell p-3">
            <div className="flex items-start gap-2"><span className="pt-1 text-xs accent-text">$</span><textarea ref={inputRef} value={command} onChange={(event) => setCommand(event.target.value)} rows={3} placeholder="Çalıştırılacak bash komutunu yazın…" className="!min-h-[72px] text-[11px]" onKeyDown={(event) => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); void execute(); } }} /></div>
            <div className="mt-2 flex items-center gap-2 border-t hairline pt-2"><span className="text-[8px] text-[var(--dim)]">CTRL+ENTER · /bin/bash -lc · 120 sn üst sınır</span><button type="button" onClick={() => void execute()} disabled={running || !command.trim()} className="button-accent ml-auto">{running ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}{running ? 'Çalışıyor' : 'Bir kez çalıştır'}</button></div>
          </div>
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1">{QUICK_COMMANDS.map((item) => <button key={item.label} type="button" onClick={() => { setCommand(item.command); inputRef.current?.focus(); }} className="flex-none border hairline px-2.5 py-1.5 text-[8px] muted-text hover:border-[var(--accent)] hover:text-[var(--accent)]">{item.label}</button>)}</div>
        </div>
        <div className="chat-scroll min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          <div className="mb-3 flex items-center gap-2"><p className="text-[8px] uppercase tracking-[.13em] muted-text">Gerçek süreç geçmişi</p><span className="h-px flex-1 bg-[var(--line)]" />{history.length > 0 && <button type="button" onClick={() => setHistory([])} className="flex items-center gap-1 text-[8px] text-[var(--dim)] hover:text-[var(--danger)]"><Trash2 size={10} />Temizle</button>}</div>
          <AnimatePresence initial={false}>
            {history.map((log) => <motion.details layout key={log.id} initial={reduceMotion ? false : { opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className="group mb-2 border hairline bg-[var(--bg)]"><summary className="flex cursor-pointer list-none items-center gap-2 p-3"><span className={log.status === 'done' ? 'accent-text' : 'danger-text'}>{log.status === 'done' ? <CheckCircle2 size={13} /> : <CircleX size={13} />}</span><div className="min-w-0"><p className="truncate text-[9px]">{log.command}</p><p className="mt-1 text-[7px] text-[var(--dim)]">exit={log.exitCode ?? '—'} · {((log.durationMs || 0) / 1000).toFixed(2)} sn{log.isTest ? ' · test/build' : ''}</p></div><ChevronDown size={12} className="ml-auto group-open:rotate-180" /></summary><pre className="max-h-[420px] overflow-auto whitespace-pre-wrap break-words border-t hairline p-3 text-[9px] leading-relaxed muted-text">{log.output || log.detail}</pre></motion.details>)}
          </AnimatePresence>
          {history.length === 0 && running === false ? (
            <div className="grid place-items-center border border-dashed hairline px-5 py-16 text-center">
              <Terminal size={24} className="mb-4 text-[var(--dim)]" />
              <p className="text-[10px] muted-text">Henüz süreç çalıştırılmadı.</p>
              <p className="mt-2 max-w-sm text-[8px] leading-relaxed text-[var(--dim)]">Komutlar kullanıcı yetkilerinizle çalışır. Silme, disk biçimlendirme ve yetki değiştirme komutlarının hedefini önce doğrulayın.</p>
            </div>
          ) : null}
        </div>
        <footer className="flex-none border-t hairline px-5 py-3 text-[7px] uppercase tracking-[.1em] text-[var(--dim)]">Sandbox yok · Her gönderim açık kullanıcı eylemi gerektirir · Son 30 kayıt yereldir</footer>
      </motion.aside>
    </>
  );
}
