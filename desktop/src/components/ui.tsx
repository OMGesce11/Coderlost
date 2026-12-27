import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Loader2, X } from 'lucide-react';

export function Toggle({ value, onChange, label }: { value: boolean; onChange: () => void; label: string }) {
  return <button type="button" role="switch" aria-checked={value} aria-label={label} onClick={onChange} className={`toggle ${value ? 'on' : ''}`} />;
}

export function Modal({
  title, subtitle, children, onClose, wide = false,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  return (
    <motion.div
      className="modal-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <motion.section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        initial={{ opacity: 0, y: 14, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.99 }}
        transition={{ duration: 0.2 }}
        className={`modal-card ${wide ? 'wide' : ''}`}
      >
        <header className="modal-head">
          <div>
            <h2 className="modal-title">{title}</h2>
            {subtitle && <p className="modal-sub">{subtitle}</p>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Kapat"><X size={16} /></button>
        </header>
        {children}
      </motion.section>
    </motion.div>
  );
}

export function Spinner({ size = 14 }: { size?: number }) {
  return <Loader2 size={size} className="spin" />;
}

export function EmptyState({ icon, title, detail }: { icon: ReactNode; title: string; detail: string }) {
  return (
    <div className="empty-box">
      <div>
        <div className="empty-ico">{icon}</div>
        <p className="empty-title">{title}</p>
        <p className="empty-detail">{detail}</p>
      </div>
    </div>
  );
}

export function formatTime(timestamp?: number) {
  if (!timestamp) return '—';
  return new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(timestamp * 1000);
}
