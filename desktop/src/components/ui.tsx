import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Loader2, X } from 'lucide-react';

export function Toggle({ value, onChange, label }: { value: boolean; onChange: () => void; label: string }) {
  return <button type="button" role="switch" aria-checked={value} aria-label={label} onClick={onChange} className={`toggle ${value ? 'on' : ''}`} />;
}

export function Modal({ title, subtitle, children, onClose, wide = false }: { title: string; subtitle?: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  return (
    <motion.div className="modal-backdrop fixed inset-0 z-50 grid place-items-center p-5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <motion.section role="dialog" aria-modal="true" aria-label={title} initial={{ opacity: 0, y: 14, scale: .985 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: .99 }} transition={{ duration: .2 }} className={`surface flex max-h-[92vh] w-full flex-col overflow-hidden shadow-2xl ${wide ? 'max-w-4xl' : 'max-w-xl'}`}>
        <header className="flex items-start border-b border-[var(--line-soft)] px-5 py-4">
          <div><h2 className="text-[15px] font-semibold tracking-[-.01em]">{title}</h2>{subtitle && <p className="muted mt-1 text-[11px] leading-relaxed">{subtitle}</p>}</div>
          <button type="button" className="btn btn-ghost icon-btn ml-auto" onClick={onClose} aria-label="Kapat"><X size={16} /></button>
        </header>
        {children}
      </motion.section>
    </motion.div>
  );
}

export function Spinner({ size = 14 }: { size?: number }) {
  return <Loader2 size={size} className="animate-spin" />;
}

export function EmptyState({ icon, title, detail }: { icon: ReactNode; title: string; detail: string }) {
  return <div className="grid min-h-48 place-items-center rounded-xl border border-dashed border-[var(--line)] p-8 text-center"><div><div className="dim mx-auto mb-3 w-fit">{icon}</div><p className="text-[12px] font-medium">{title}</p><p className="muted mx-auto mt-2 max-w-sm text-[11px] leading-relaxed">{detail}</p></div></div>;
}

export function formatTime(timestamp?: number) {
  if (!timestamp) return '—';
  return new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(timestamp * 1000);
}
