import { useState } from 'react';
import { motion } from 'framer-motion';
import { FileDiff, ShieldAlert, Terminal, X } from 'lucide-react';
import type { Approval } from '../types';
import { Spinner } from './ui';

export default function ApprovalCenter({ approval, onDecision }: { approval: Approval; onDecision: (id: string, approved: boolean) => Promise<void> }) {
  const [tab, setTab] = useState<'diff' | 'current' | 'proposed'>('diff');
  const [busy, setBusy] = useState<'approve' | 'reject' | ''>('');
  const [error, setError] = useState('');
  const dangerous = Boolean(approval.data.dangerous || approval.data.outside_workspace);
  const decide = async (approved: boolean) => {
    setBusy(approved ? 'approve' : 'reject'); setError('');
    try { await onDecision(approval.id, approved); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Karar core’a iletilemedi.'); setBusy(''); }
  };
  return <motion.div className="modal-backdrop fixed inset-0 z-[70] grid place-items-center p-5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
    <motion.section role="alertdialog" aria-modal="true" aria-labelledby="approval-title" initial={{ opacity: 0, y: 18, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10 }} className={`surface flex max-h-[92vh] w-full max-w-[820px] flex-col overflow-hidden shadow-2xl ${dangerous ? 'border-[rgba(255,139,124,.4)]' : 'border-[rgba(231,189,106,.3)]'}`}>
      <header className="flex items-start border-b border-[var(--line-soft)] px-5 py-4"><span className={`grid h-9 w-9 place-items-center rounded-[10px] ${dangerous ? 'bg-[rgba(255,139,124,.08)] danger' : 'bg-[rgba(231,189,106,.08)] warning'}`}>{approval.kind === 'command' ? <Terminal size={18} /> : <FileDiff size={18} />}</span><div className="ml-3"><p className={`text-[9px] font-semibold uppercase tracking-[.12em] ${dangerous ? 'danger' : 'warning'}`}>Güvenlik onayı gerekli</p><h2 id="approval-title" className="mt-1 text-[15px] font-semibold">{approval.kind === 'command' ? 'Terminal komutu çalıştırılsın mı?' : 'Dosya değişikliği uygulansın mı?'}</h2><p className="muted mt-1 text-[10px]">{approval.data.agent || 'Ajan'} · yalnızca bu istek için</p></div><div className="ml-auto flex flex-wrap justify-end gap-2">{approval.data.test && <span className="badge">test/build</span>}{approval.data.outside_workspace && <span className="badge badge-danger">workspace dışı</span>}{approval.data.dangerous && <span className="badge badge-danger">tehlikeli</span>}</div></header>
      <div className="scroll min-h-0 flex-1 overflow-y-auto p-5">
        <div className="mb-3 rounded-[9px] border border-[var(--line)] bg-[#0e1114] p-3"><p className="dim text-[9px] uppercase tracking-[.1em]">Çalışma alanı</p><p className="code muted mt-1 break-all text-[10px]">{approval.data.workspace || approval.data.path}</p></div>
        {approval.kind === 'command' ? <><p className="field-label">Çalıştırılacak komut</p><pre className="scroll code max-h-[380px] overflow-auto rounded-[10px] border border-[var(--line)] bg-[#090c0e] p-4 text-[var(--text)]">{approval.data.command}</pre></> : <>
          <div className="mb-3 flex items-center"><div><p className="text-[11px] font-medium">{approval.data.action}</p><p className="code muted mt-1 break-all text-[10px]">{approval.data.path}</p></div><div className="segmented ml-auto">{(['diff', 'current', 'proposed'] as const).map((item) => <button key={item} type="button" className={`px-3 py-1 text-[9px] ${tab === item ? 'active' : ''}`} onClick={() => setTab(item)}>{item === 'diff' ? 'Diff' : item === 'current' ? 'Mevcut' : 'Önerilen'}</button>)}</div></div>
          <pre className="scroll code max-h-[420px] min-h-[220px] overflow-auto whitespace-pre-wrap rounded-[10px] border border-[var(--line)] bg-[#090c0e] p-4 text-[#c5d0d7]">{tab === 'diff' ? approval.data.diff || 'Bu işlem için metinsel diff yok.' : tab === 'current' ? approval.data.current_content || '(Dosya yok veya boş)' : approval.data.content_preview || '(İçerik yok)'}</pre>
        </>}
        <div className="mt-4 flex gap-2"><ShieldAlert size={14} className="warning mt-0.5 flex-none" /><p className="muted text-[10px] leading-relaxed">Komutlar sandbox içinde değildir. Dosya değişiklikleri core ToolManager tarafından uygulanır. Reddetmek görevi sonlandırmaz; ajana gerçek “reddedildi” sonucu gönderilir.</p></div>
        {error && <p role="alert" className="danger mt-3 text-[10px]">{error}</p>}
      </div>
      <footer className="flex items-center border-t border-[var(--line-soft)] px-5 py-4"><p className="dim text-[9px]">İstek: {approval.id}</p><div className="ml-auto flex gap-2"><button autoFocus type="button" className="btn" disabled={Boolean(busy)} onClick={() => void decide(false)}>{busy === 'reject' ? <Spinner /> : <X size={14} />}Reddet</button><button type="button" className={`btn ${dangerous ? 'btn-danger' : 'btn-primary'}`} disabled={Boolean(busy)} onClick={() => void decide(true)}>{busy === 'approve' ? <Spinner /> : <ShieldAlert size={14} />}{dangerous ? 'Riski kabul edip bir kez çalıştır' : 'Bir kez onayla'}</button></div></footer>
    </motion.section>
  </motion.div>;
}
