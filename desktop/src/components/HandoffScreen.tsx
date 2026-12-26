import { useEffect, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { AlertTriangle, Check, FileClock, FileText, GitBranch, GitCompare, History, Play, RotateCcw, Save } from 'lucide-react';
import { api } from '../api';
import type { Snapshot } from '../types';
import { Modal, Spinner } from './ui';

export default function HandoffScreen({ snapshot, onChanged, onResume, notify }: { snapshot: Snapshot; onChanged: () => void; onResume: (id: string) => void; notify: (message: string, tone?: 'error' | 'success') => void }) {
  const [tab, setTab] = useState<'preview' | 'edit'>('preview');
  const [content, setContent] = useState(snapshot.handoff);
  const [dirty, setDirty] = useState(false);
  const [selected, setSelected] = useState(snapshot.checkpoints[0]?.id || '');
  const [creating, setCreating] = useState(false);
  const [rollbackOpen, setRollbackOpen] = useState(false);
  const [diff, setDiff] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (!dirty) setContent(snapshot.handoff); }, [snapshot.handoff, dirty]);
  useEffect(() => {
    if (!selected && snapshot.checkpoints[0]) setSelected(snapshot.checkpoints[0].id);
    if (selected && !snapshot.checkpoints.some((item) => item.id === selected)) setSelected(snapshot.checkpoints[0]?.id || '');
  }, [snapshot.checkpoints, selected]);

  const save = async () => {
    setBusy(true);
    try { await api.saveHandoff(content); setDirty(false); onChanged(); notify('HANDOFF.md güncellendi.', 'success'); }
    catch (error) { notify(error instanceof Error ? error.message : 'HANDOFF kaydedilemedi.', 'error'); }
    finally { setBusy(false); }
  };
  const checkpoint = async () => {
    setCreating(true);
    try { const result = await api.createCheckpoint(); onChanged(); setSelected(result.id); notify(`Checkpoint alındı: ${result.id}`, 'success'); }
    catch (error) { notify(error instanceof Error ? error.message : 'Checkpoint alınamadı.', 'error'); }
    finally { setCreating(false); }
  };
  const rollback = async () => {
    if (!selected) return;
    setBusy(true);
    try { const result = await api.rollback(selected); setRollbackOpen(false); onChanged(); notify(result.message, 'success'); }
    catch (error) { notify(error instanceof Error ? error.message : 'Rollback başarısız.', 'error'); }
    finally { setBusy(false); }
  };

  return <div className="flex h-full min-h-0 flex-col p-6">
    <div className="mx-auto flex w-full max-w-[1380px] flex-1 min-h-0 flex-col">
      <header className="mb-5 flex flex-none items-end"><div><p className="accent mb-2 text-[10px] font-semibold uppercase tracking-[.13em]">Persistent execution state</p><h1 className="text-[25px] font-semibold tracking-[-.04em]">Handoff & Checkpoint</h1><p className="muted mt-2 text-[12px]">Hedef, değişen dosyalar, açık hatalar ve sıradaki adım; canlı ve düzenlenebilir.</p></div><div className="ml-auto flex gap-2"><button type="button" className="btn" onClick={() => { void api.diff().then((result) => setDiff(result.diff)).catch((error) => notify(error.message, 'error')); }}><GitCompare size={14} />Git diff</button><button type="button" className="btn btn-primary" disabled={creating} onClick={() => void checkpoint()}>{creating ? <Spinner /> : <FileClock size={14} />}Checkpoint al</button></div></header>
      <div className="mb-4 grid flex-none gap-3 md:grid-cols-4">{[
        ['Durum', snapshot.state.status || 'idle'], ['Aktif ajan', snapshot.state.current_agent || '—'], ['Değişen dosya', snapshot.state.changed_files?.length || 0], ['Açık hata', snapshot.state.open_errors?.length || 0],
      ].map(([label, value]) => <div key={label} className="surface px-3.5 py-3"><p className="dim text-[9px] uppercase tracking-[.1em]">{label}</p><p className="mt-2 truncate text-[12px] font-medium">{value}</p></div>)}</div>
      <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="surface flex min-h-0 flex-col overflow-hidden">
          <header className="flex flex-none items-center border-b border-[var(--line-soft)] px-3 py-2.5"><FileText size={14} className="accent" /><span className="ml-2 text-[11px] font-medium">HANDOFF.md</span>{dirty && <span className="badge badge-warning ml-2">Kaydedilmedi</span>}<div className="segmented ml-auto"><button type="button" className={`px-3 py-1 text-[10px] ${tab === 'preview' ? 'active' : ''}`} onClick={() => setTab('preview')}>Önizleme</button><button type="button" className={`px-3 py-1 text-[10px] ${tab === 'edit' ? 'active' : ''}`} onClick={() => setTab('edit')}>Düzenle</button></div></header>
          {tab === 'preview' ? <div className="scroll markdown-preview min-h-0 flex-1 overflow-y-auto p-6"><ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown></div> : <textarea className="scroll code min-h-0 flex-1 resize-none border-0 bg-[#0e1114] p-5 text-[var(--text)] outline-none" spellCheck={false} value={content} onChange={(event) => { setContent(event.target.value); setDirty(true); }} />}
          <footer className="flex flex-none items-center border-t border-[var(--line-soft)] px-4 py-3"><p className="dim text-[9px]">Core yeni olaylarda canlı bölümleri yeniden üretebilir. Düzenlerken metniniz ezilmez.</p>{dirty && <button type="button" className="btn btn-ghost ml-auto" onClick={() => { setContent(snapshot.handoff); setDirty(false); }}>Geri al</button>}<button type="button" className="btn btn-primary ml-2" disabled={!dirty || busy} onClick={() => void save()}>{busy ? <Spinner /> : <Save size={13} />}Kaydet</button></footer>
        </section>
        <aside className="flex min-h-0 flex-col gap-3">
          <section className="surface p-4"><div className="flex items-center gap-2"><GitBranch size={14} className="accent" /><h2 className="text-[11px] font-semibold">Seçili checkpoint</h2></div><select className="field mt-3" value={selected} onChange={(event) => setSelected(event.target.value)}><option value="">Checkpoint seçin…</option>{snapshot.checkpoints.map((item) => <option key={item.id} value={item.id}>{item.id} · {item.label}</option>)}</select><div className="mt-3 grid gap-2"><button type="button" className="btn btn-primary" disabled={!selected || snapshot.running} onClick={() => selected && onResume(selected)}><Play size={13} />Kaldığı yerden devam et</button><button type="button" className="btn btn-danger" disabled={!selected || snapshot.running} onClick={() => setRollbackOpen(true)}><RotateCcw size={13} />Geri al (rollback)</button></div><p className="dim mt-3 text-[9px] leading-relaxed">Resume state’i korur. Rollback önce `git apply --reverse --check` çalıştırır; patch temiz değilse dosyalar değişmez.</p></section>
          <section className="surface flex min-h-0 flex-1 flex-col overflow-hidden"><header className="flex items-center border-b border-[var(--line-soft)] px-4 py-3"><History size={14} className="muted" /><h2 className="ml-2 text-[11px] font-semibold">Checkpoint geçmişi</h2><span className="badge ml-auto">{snapshot.checkpoints.length}</span></header><div className="scroll min-h-0 flex-1 overflow-y-auto p-2">{snapshot.checkpoints.length ? snapshot.checkpoints.map((item) => <button type="button" key={item.id} onClick={() => setSelected(item.id)} className={`mb-1 w-full rounded-[8px] border p-3 text-left ${selected === item.id ? 'border-[rgba(183,237,115,.3)] bg-[rgba(183,237,115,.04)]' : 'border-transparent hover:bg-[var(--panel-hover)]'}`}><div className="flex items-center gap-2"><FileClock size={12} className={selected === item.id ? 'accent' : 'dim'} /><p className="code truncate text-[9px]">{item.id}</p></div><p className="muted mt-2 text-[9px]">{item.label} · {new Date(item.created_at * 1000).toLocaleString('tr-TR')}</p></button>) : <p className="dim p-5 text-center text-[10px]">Henüz checkpoint yok.</p>}</div></section>
        </aside>
      </div>
    </div>
    <AnimatePresence>{rollbackOpen && <Modal title="Checkpoint geri alınsın mı?" subtitle={selected} onClose={() => setRollbackOpen(false)}><div className="p-5"><div className="flex gap-3"><AlertTriangle size={20} className="warning flex-none" /><p className="muted text-[11px] leading-relaxed">Bu işlem checkpointteki binary git patch’ini ters uygular. Ön kontrol başarısızsa core hiçbir dosyayı değiştirmez. Untracked dosyalar için tam snapshot iddiası yoktur.</p></div><div className="mt-5 flex justify-end gap-2"><button type="button" className="btn" onClick={() => setRollbackOpen(false)}>Vazgeç</button><button type="button" className="btn btn-danger" disabled={busy} onClick={() => void rollback()}>{busy ? <Spinner /> : <RotateCcw size={13} />}Patch’i geri al</button></div></div></Modal>}</AnimatePresence>
    <AnimatePresence>{diff && <Modal title="Git diff özeti" subtitle="Mevcut core HandoffManager çıktısı" onClose={() => setDiff('')} wide><pre className="scroll code max-h-[65vh] overflow-auto p-5 muted">{diff}</pre><footer className="flex justify-end border-t border-[var(--line-soft)] p-4"><button type="button" className="btn" onClick={() => setDiff('')}><Check size={13} />Kapat</button></footer></Modal>}</AnimatePresence>
  </div>;
}
