import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeftRight, Check, CheckCircle2, ChevronDown, Circle, Clock3, ExternalLink,
  FileSearch, GitBranch, Loader2, MessageSquareMore, Play, ShieldAlert, Square, Terminal, X,
} from 'lucide-react';
import { PROVIDER_MAP, providerLabel } from '../providers';
import type { AgentRun } from '../agent/types';

const statusLabels = {
  queued: 'Sırada', planning: 'Planlanıyor', running: 'Çalışıyor', reviewing: 'Denetleniyor',
  waiting_approval: 'Onay bekliyor', synthesizing: 'Sentezleniyor', completed: 'Tamamlandı', failed: 'Hata', stopped: 'Durduruldu',
};

export default function AgentRunView({ run, onCommand }: { run: AgentRun; onCommand: (runId: string, approved: boolean) => void }) {
  const [tab, setTab] = useState<'flow' | 'evidence' | 'council'>(run.mode === 'council' ? 'council' : 'flow');
  const reduceMotion = useReducedMotion();
  const active = !['completed', 'failed', 'stopped'].includes(run.status);

  return (
    <motion.section layout={reduceMotion ? false : 'position'} initial={reduceMotion ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="my-3 ml-[35px] border border-[var(--line-bright)] bg-[rgba(8,10,8,.92)]">
      <header className="flex items-center gap-3 border-b hairline px-3 py-3">
        <span className={`grid h-7 w-7 place-items-center border ${active ? 'border-[var(--accent)] accent-text' : run.status === 'failed' ? 'border-[var(--danger)] danger-text' : 'hairline muted-text'}`}>
          {active ? <Loader2 size={14} className={run.status !== 'waiting_approval' ? 'animate-spin' : ''} /> : run.status === 'completed' ? <Check size={14} /> : run.status === 'failed' ? <X size={14} /> : <Square size={12} />}
        </span>
        <div className="min-w-0"><p className="text-[10px] uppercase tracking-[.1em]">{run.mode === 'council' ? 'Model konseyi' : 'Otonom çalışma'} / {statusLabels[run.status]}</p><p className="mt-1 truncate text-[8px] muted-text">{run.plan.filter((step) => step.status === 'done').length}/{run.plan.length} adım · {run.tools.length} araç · {run.reviews.length} denetim · {run.handoffs.length} devir</p></div>
        {run.finalProvider && <span className="ml-auto hidden max-w-[180px] truncate text-[8px] accent-text sm:block">{PROVIDER_MAP[run.finalProvider]?.shortName || run.finalProvider} / {run.finalModel}</span>}
      </header>

      <div className="flex border-b hairline px-2">
        {([
          ['flow', 'Çalışma akışı', GitBranch],
          ['evidence', `Kanıtlar ${run.tools.length + run.handoffs.length}`, FileSearch],
          ...(run.council ? [['council', `Konsey ${run.council.candidates.length}`, MessageSquareMore] as const] : []),
        ] as const).map(([value, label, Icon]) => <button key={value} type="button" onClick={() => setTab(value)} className={`relative flex h-10 items-center gap-2 px-3 text-[8px] uppercase tracking-[.08em] ${tab === value ? 'accent-text' : 'muted-text'}`}><Icon size={11} />{label}{tab === value && <motion.span layoutId={`run-tab-${run.id}`} className="absolute inset-x-2 bottom-0 h-px bg-[var(--accent)]" />}</button>)}
      </div>

      <AnimatePresence>
        {run.pendingCommand && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden border-b border-[var(--warning)] bg-[rgba(239,198,107,.045)]">
            <div className="p-4">
              <div className="flex items-start gap-3"><ShieldAlert size={17} className="mt-0.5 flex-none warning-text" /><div><p className="text-[11px] text-[var(--warning)]">Yerel komut onayı gerekiyor</p><p className="mt-1 text-[9px] leading-relaxed muted-text">{run.pendingCommand.reason}</p></div></div>
              <pre className="mt-3 overflow-x-auto border hairline bg-[var(--bg)] p-3 text-[10px] leading-relaxed text-[var(--text)]">{run.pendingCommand.command}</pre>
              <p className="mt-2 text-[8px] leading-relaxed text-[var(--dim)]">Komut, köprünün çalışma dizininde /bin/bash -lc ile çalışır. Köprü sandbox değildir; dosya ve sistem etkisini inceleyin.</p>
              <div className="mt-3 flex justify-end gap-2"><button type="button" className="button-ghost" onClick={() => onCommand(run.id, false)}><X size={13} />Reddet ve açıkla</button><button type="button" className="button-accent" onClick={() => onCommand(run.id, true)}><Play size={13} />Bir kez çalıştır</button></div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="max-h-[520px] overflow-y-auto chat-scroll">
        {tab === 'flow' && (
          <motion.div initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} className="grid lg:grid-cols-[minmax(180px,.8fr)_1.2fr]">
            <div className="border-b hairline p-3 lg:border-b-0 lg:border-r">
              <p className="mb-3 text-[8px] uppercase tracking-[.13em] text-[var(--dim)]">Görev parçaları</p>
              {run.plan.length ? <div className="space-y-1">{run.plan.map((step, index) => (
                <div key={step.id} className={`flex gap-2.5 border-l py-2 pl-2.5 ${step.status === 'running' ? 'border-[var(--accent)]' : step.status === 'done' ? 'border-[var(--line-bright)]' : 'border-[var(--line)]'}`}>
                  {step.status === 'done' ? <CheckCircle2 size={12} className="mt-0.5 flex-none accent-text" /> : step.status === 'running' ? <Loader2 size={12} className="mt-0.5 flex-none animate-spin accent-text" /> : step.status === 'failed' ? <X size={12} className="mt-0.5 flex-none danger-text" /> : <Circle size={11} className="mt-0.5 flex-none text-[var(--dim)]" />}
                  <div className="min-w-0"><p className={`text-[9px] leading-relaxed ${step.status === 'pending' ? 'muted-text' : 'text-[var(--text)]'}`}><span className="mr-1 text-[var(--dim)]">{String(index + 1).padStart(2, '0')}</span>{step.title}</p>{step.providerId && <p className="mt-1 truncate text-[7px] text-[var(--dim)]">{PROVIDER_MAP[step.providerId].shortName} / {step.model}</p>}</div>
                </div>
              ))}</div> : <p className="text-[9px] muted-text">Model planı bekleniyor…</p>}
            </div>
            <div className="p-3">
              <p className="mb-3 text-[8px] uppercase tracking-[.13em] text-[var(--dim)]">Canlı olay günlüğü</p>
              <div className="space-y-1">
                {run.events.slice(-12).reverse().map((event) => <motion.div initial={reduceMotion ? false : { opacity: 0, x: 5 }} animate={{ opacity: 1, x: 0 }} key={event.id} className="border-b hairline py-2 last:border-0"><div className="flex items-start gap-2"><span className={`mt-1 h-1.5 w-1.5 flex-none ${event.type === 'error' ? 'bg-[var(--danger)]' : event.type === 'success' ? 'bg-[var(--accent)]' : event.type === 'handoff' ? 'bg-[var(--warning)]' : 'bg-[var(--dim)]'}`} /><div className="min-w-0"><p className="text-[9px] leading-relaxed">{event.label}</p>{event.detail && <p className="mt-1 whitespace-pre-wrap break-words text-[8px] leading-relaxed muted-text">{event.detail.slice(0, 550)}</p>}</div><time className="ml-auto flex-none text-[7px] text-[var(--dim)]">{new Date(event.createdAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</time></div></motion.div>)}
              </div>
            </div>
          </motion.div>
        )}

        {tab === 'evidence' && (
          <div className="space-y-4 p-3">
            {run.attempts.length > 0 && <section><p className="mb-2 text-[8px] uppercase tracking-[.13em] muted-text">Gerçek model denemeleri</p><div className="border-t hairline">{run.attempts.slice(-14).map((attempt, index) => <div key={`${attempt.at}-${index}`} className="grid grid-cols-[95px_70px_1fr] gap-2 border-b hairline py-2 text-[8px]"><span className="truncate">{PROVIDER_MAP[attempt.providerId].shortName}</span><span className={attempt.status === 'success' ? 'accent-text' : attempt.status === 'failed' ? 'danger-text' : 'warning-text'}>{attempt.status}</span><span className="truncate text-[var(--dim)]" title={attempt.detail || attempt.model}>{attempt.detail || attempt.model}</span></div>)}</div></section>}
            {run.handoffs.length > 0 && <section><p className="mb-2 flex items-center gap-2 text-[8px] uppercase tracking-[.13em] warning-text"><ArrowLeftRight size={11} />El devirme paketleri</p>{run.handoffs.map((handoff) => <details key={handoff.id} className="group mb-2 border border-[var(--line-bright)]"><summary className="flex cursor-pointer list-none items-center gap-2 p-3 text-[9px]"><span>{providerLabel(handoff.from)}</span><ArrowLeftRight size={11} className="warning-text" /><span>{providerLabel(handoff.to)}</span><ChevronDown size={12} className="ml-auto transition-transform group-open:rotate-180" /></summary><div className="border-t hairline p-3"><p className="text-[8px] leading-relaxed danger-text">{handoff.reason}</p><pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap break-words bg-[var(--bg)] p-3 font-mono text-[8px] leading-relaxed muted-text">{handoff.note}</pre></div></details>)}</section>}
            {run.reviews.length > 0 && <section><p className="mb-2 text-[8px] uppercase tracking-[.13em] muted-text">Denetim kararları</p><div className="grid gap-2 sm:grid-cols-2">{run.reviews.map((review) => <div key={review.id} className="border hairline p-3"><div className="flex items-center justify-between"><span className="text-[9px]">Tur {review.round}</span><span className={`font-display text-xl ${review.approved ? 'accent-text' : 'warning-text'}`}>{review.score ?? '—'}</span></div><p className="mt-1 truncate text-[7px] text-[var(--dim)]">{PROVIDER_MAP[review.providerId].shortName} / {review.model}</p><ul className="mt-3 space-y-1">{review.issues.slice(0, 4).map((issue, index) => <li key={index} className="text-[8px] leading-relaxed muted-text">› {issue}</li>)}</ul></div>)}</div></section>}
            <section><p className="mb-2 text-[8px] uppercase tracking-[.13em] muted-text">Web ve terminal kanıtları</p>{run.tools.length ? run.tools.map((tool) => <details key={tool.id} className="group mb-2 border hairline"><summary className="flex cursor-pointer list-none items-center gap-2 p-3"><span className="muted-text">{tool.type === 'research' ? <FileSearch size={12} /> : <Terminal size={12} />}</span><div className="min-w-0"><p className="truncate text-[9px]">{tool.label}</p><p className="mt-1 text-[7px] text-[var(--dim)]">{tool.status}{tool.isTest ? ' · TEST/BUILD' : ''}{tool.exitCode !== undefined ? ` · exit=${tool.exitCode}` : ''}{tool.sources ? ` · ${tool.sources.length} kaynak` : ''}</p></div><ChevronDown size={12} className="ml-auto flex-none transition-transform group-open:rotate-180" /></summary><div className="border-t hairline p-3">{tool.sources?.map((source) => <a key={source.url} href={source.url} target="_blank" rel="noreferrer" className="mb-2 block border-l border-[var(--line-bright)] pl-2 hover:border-[var(--accent)]"><span className="flex items-center gap-1 text-[8px] accent-text">{source.title}<ExternalLink size={9} /></span><span className="mt-1 block break-all text-[7px] text-[var(--dim)]">{source.url}</span></a>)}{tool.output && <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words bg-[var(--bg)] p-3 text-[8px] leading-relaxed muted-text">{tool.output}</pre>}</div></details>) : <div className="border border-dashed hairline p-6 text-center text-[9px] muted-text">Henüz araç kanıtı yok. Araştırma veya komut çalıştırıldığında gerçek sonuç burada görünür.</div>}</section>
          </div>
        )}

        {tab === 'council' && run.council && (
          <div className="p-3">
            <div className="grid gap-2 md:grid-cols-2">
              {run.council.candidates.map((candidate) => <details key={candidate.id} className="group border hairline"><summary className="flex cursor-pointer list-none items-center gap-2 p-3"><span className={`status-dot ${candidate.status === 'running' ? 'connecting' : candidate.status === 'done' ? 'connected' : 'error'}`} /><div className="min-w-0"><p className="text-[9px]">{providerLabel(candidate.providerId)}</p><p className="mt-1 truncate text-[7px] text-[var(--dim)]">{candidate.model}</p></div><ChevronDown size={12} className="ml-auto group-open:rotate-180" /></summary><div className="max-h-72 overflow-y-auto border-t hairline p-3"><p className="whitespace-pre-wrap text-[9px] leading-relaxed muted-text">{candidate.error || candidate.content || 'Yanıt bekleniyor…'}</p></div></details>)}
            </div>
            <div className="mt-5"><p className="mb-3 flex items-center gap-2 text-[8px] uppercase tracking-[.13em] muted-text"><MessageSquareMore size={11} />Modeller arası sorgular</p>{run.council.messages.length ? <div className="space-y-2">{run.council.messages.map((message) => <div key={message.id} className="grid grid-cols-[70px_1fr] gap-3 border-l hairline pl-3"><span className="text-[7px] uppercase text-[var(--dim)]">T{message.round} · {PROVIDER_MAP[message.from]?.shortName || message.from} → {message.to === 'all' ? 'HEPSİ' : PROVIDER_MAP[message.to]?.shortName || message.to}</span><p className="text-[8px] leading-relaxed muted-text">{message.content}</p></div>)}</div> : <p className="text-[9px] text-[var(--dim)]">Bağımsız yanıtlar tamamlanınca çapraz sorgular burada oluşacak.</p>}</div>
          </div>
        )}
      </div>
      {run.error && <div className="border-t border-[var(--danger)] p-3 text-[9px] leading-relaxed danger-text">{run.error}</div>}
      <footer className="flex items-center gap-3 border-t hairline px-3 py-2 text-[7px] uppercase tracking-[.09em] text-[var(--dim)]"><Clock3 size={10} />{new Date(run.createdAt).toLocaleTimeString('tr-TR')}<span className="ml-auto">Olaylar ve kanıtlar yerel oturuma kaydedilir</span></footer>
    </motion.section>
  );
}
