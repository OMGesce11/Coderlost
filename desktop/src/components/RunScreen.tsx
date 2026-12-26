import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Bot, FileCode2, FlaskConical, GitBranch, Play, Search, Square, Terminal, Zap } from 'lucide-react';
import type { LogItem, RunMode, Snapshot, StatusNote } from '../types';
import { EmptyState, formatTime } from './ui';

const modeDetails = [
  { id: 'fast' as const, title: 'Fast', detail: 'Tek model · düşük gecikme', icon: Zap },
  { id: 'pipeline' as const, title: 'Pipeline', detail: 'Dinamik ajanlar · gerçek araçlar', icon: GitBranch },
  { id: 'handoff' as const, title: 'Handoff', detail: 'Havuz · checkpoint devri', icon: Bot },
];

const permissionIcons = { file: FileCode2, terminal: Terminal, test: FlaskConical, search: Search };

type Props = {
  snapshot: Snapshot;
  notes: Record<string, StatusNote>;
  logs: LogItem[];
  task: string;
  mode: RunMode;
  resumeId: string;
  onTask: (task: string) => void;
  onMode: (mode: RunMode) => void;
  onStart: () => void;
  onStop: () => void;
  onClearResume: () => void;
  onAuto: () => void;
};

export default function RunScreen({ snapshot, notes, logs, task, mode, resumeId, onTask, onMode, onStart, onStop, onClearResume, onAuto }: Props) {
  const [filter, setFilter] = useState('all');
  const logRef = useRef<HTMLDivElement>(null);
  const filteredLogs = useMemo(() => filter === 'all' ? logs : logs.filter((log) => log.kind === filter || (filter === 'agent' && ['note', 'round'].includes(log.kind)) || (filter === 'pool' && ['model', 'offline', 'error', 'pool'].includes(log.kind))), [filter, logs]);
  const lastLogSize = filteredLogs.at(-1)?.text.length || 0;
  useEffect(() => { logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: 'smooth' }); }, [filteredLogs.length, lastLogSize]);

  return (
    <div className="scroll h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-[1320px]">
        <div className="mb-5 flex items-end justify-between">
          <div><p className="accent mb-2 text-[10px] font-semibold uppercase tracking-[.13em]">Run workspace</p><h1 className="text-[25px] font-semibold tracking-[-.04em]">Ne üzerinde çalışalım?</h1><p className="muted mt-2 text-[12px]">Görevi yazın. Core mevcut ajanları, araç onaylarını ve checkpoint’i yönetir.</p></div>
          <div className="flex items-center gap-3"><div className="usage-meter"><span>{(snapshot.state.token_usage?.total || 0).toLocaleString('tr-TR')} token</span><small>{snapshot.state.token_usage?.cost_reported ? `$${snapshot.state.token_usage.cost_usd.toFixed(6)} · API maliyeti` : 'Maliyet API raporu yok'}</small></div><button type="button" className="btn" disabled={snapshot.running} onClick={onAuto}><Zap size={13} />arena-auto</button><div className="text-right"><p className="dim text-[10px]">Aktif model</p><p className="mt-1 max-w-[240px] truncate text-[11px] font-medium">{snapshot.state.active_model || 'havuz / hızlı seçim'}</p></div></div>
        </div>

        <section className="surface p-4">
          <textarea value={task} onChange={(event) => onTask(event.target.value)} placeholder="Örn. Projeyi incele, başarısız testin kök nedenini bul, yamayı uygula ve aynı testi tekrar çalıştır…" className="field terminal min-h-[108px] resize-y border-0 bg-transparent p-1 text-[12px] shadow-none focus:shadow-none" />
          <div className="mt-3 flex items-center gap-3 border-t border-[var(--line-soft)] pt-3">
            <div className="segmented">
              {modeDetails.map((item) => <button key={item.id} type="button" title={item.detail} onClick={() => onMode(item.id)} className={`flex h-8 items-center gap-2 px-3 text-[11px] ${mode === item.id ? 'active' : ''}`}><item.icon size={13} />{item.title}</button>)}
            </div>
            <span className="dim hidden text-[10px] lg:inline">{modeDetails.find((item) => item.id === mode)?.detail}</span>
            {resumeId && <button type="button" onClick={onClearResume} className="badge badge-warning" title="Resume bilgisini temizle">Resume: {resumeId.slice(0, 20)}… ×</button>}
            <div className="ml-auto flex gap-2">
              {snapshot.running ? <button type="button" className="btn btn-danger" onClick={onStop}><Square size={13} fill="currentColor" />Güvenli durdur</button> : <button type="button" className="btn btn-primary" disabled={!task.trim()} onClick={onStart}><Play size={14} fill="currentColor" />Görevi başlat</button>}
            </div>
          </div>
        </section>

        {snapshot.last_result && <motion.section initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={`mt-3 rounded-[10px] border px-4 py-3 ${snapshot.last_result.ok ? 'border-[rgba(183,237,115,.22)] bg-[rgba(183,237,115,.035)]' : 'border-[rgba(255,139,124,.22)] bg-[rgba(255,139,124,.035)]'}`}><p className={`text-[11px] font-medium ${snapshot.last_result.ok ? 'accent' : 'danger'}`}>{snapshot.last_result.ok ? 'Çalışma tamamlandı' : 'Çalışma HANDOFF ile durdu'}</p><p className="muted mt-1 whitespace-pre-wrap break-words text-[10px] leading-relaxed">{snapshot.last_result.report.slice(0, 1200)}</p></motion.section>}

        <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_390px]">
          <section>
            <div className="mb-3 flex items-center"><h2 className="text-[12px] font-semibold">Ajanlar</h2><span className="badge ml-2">{snapshot.agents.length}</span><span className="dim ml-auto text-[10px]">Gerçek StatusNote akışı</span></div>
            {snapshot.agents.length ? <div className="grid gap-2.5 md:grid-cols-2">
              {snapshot.agents.map((agent, index) => {
                const note = notes[agent.id];
                const active = snapshot.running && (snapshot.state.current_agent === agent.name || note?.durum === 'running' || note?.durum === 'working');
                const status = active ? 'Çalışıyor' : note?.durum === 'done' ? 'Tamamlandı' : note?.durum === 'error' || note?.durum === 'blocked' ? 'Hata / HANDOFF' : agent.enabled ? 'Bekliyor' : 'Devre dışı';
                return <motion.article layout key={agent.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * .025 }} className={`surface surface-hover p-3.5 ${active ? 'border-[rgba(183,237,115,.3)]' : ''}`}>
                  <div className="flex items-center gap-2"><span className={`dot ${active ? 'running' : note?.durum === 'done' ? 'active' : note?.durum === 'error' ? 'error' : ''}`} /><h3 className="text-[12px] font-semibold">{agent.name}</h3><span className="dim text-[9px] uppercase">{agent.role}</span><span className={`badge ml-auto ${active ? 'badge-active' : note?.durum === 'error' ? 'badge-danger' : ''}`}>{status}</span></div>
                  <p className="muted mt-2 truncate text-[10px]">{agent.provider_id} / {note?.model || agent.model || 'credential model'}</p>
                  <p className="muted mt-2 min-h-8 line-clamp-2 text-[10px] leading-relaxed">{note?.mesaj || note?.sonraki_adim || note?.hata || agent.system_prompt || 'Durum fişi bekleniyor.'}</p>
                  <div className="mt-3 flex items-center gap-1.5">{agent.permissions.map((permission) => { const Icon = permissionIcons[permission]; return <span key={permission} className="badge" title={permission}><Icon size={10} />{permission}</span>; })}<span className="dim ml-auto text-[9px]">retry {note?.attempt || 0}/{agent.max_retries}</span></div>
                </motion.article>;
              })}
            </div> : <EmptyState icon={<Bot size={25} />} title="Henüz ajan yok" detail="Ajanlar ekranından sınırsız özel ajan ekleyebilirsiniz." />}
          </section>

          <section className="surface flex h-[480px] flex-col overflow-hidden xl:h-[calc(100vh-350px)] xl:min-h-[430px]">
            <header className="flex items-center gap-2 border-b border-[var(--line-soft)] px-3 py-3"><Terminal size={14} className="accent" /><h2 className="text-[11px] font-semibold">Canlı akış</h2><span className={`dot ml-auto ${snapshot.running ? 'running' : 'active'}`} /></header>
            <div className="flex gap-1 border-b border-[var(--line-soft)] px-2 py-2">{['all', 'agent', 'tool', 'pool', 'stream'].map((item) => <button key={item} type="button" onClick={() => setFilter(item)} className={`rounded-md px-2 py-1 text-[9px] ${filter === item ? 'bg-[#242b31] text-[var(--text)]' : 'muted'}`}>{item === 'all' ? 'Tümü' : item}</button>)}</div>
            <div ref={logRef} className="scroll terminal min-h-0 flex-1 overflow-y-auto p-3">
              {filteredLogs.length ? filteredLogs.map((log) => <div key={log.id} className="mb-1.5 grid grid-cols-[45px_1fr] gap-2"><span className="dim text-[8px]">{formatTime(log.at)}</span><span className={`whitespace-pre-wrap break-words ${log.kind === 'error' ? 'danger' : log.kind === 'tool' ? 'text-[#b8c4cd]' : log.kind === 'stream' ? 'text-[var(--text)]' : 'muted'}`}>{log.kind !== 'stream' && <span className="dim">[{log.kind}] </span>}{log.text}</span></div>) : <div className="dim grid h-full place-items-center text-center text-[10px]">Görev başladığında model, araç ve token akışı burada görünür.</div>}
            </div>
            <footer className="flex items-center border-t border-[var(--line-soft)] px-3 py-2 text-[9px] dim"><span>{filteredLogs.length} olay</span><span className="ml-auto">{snapshot.state.next_step || 'Hazır'}</span></footer>
          </section>
        </div>
      </div>
    </div>
  );
}
