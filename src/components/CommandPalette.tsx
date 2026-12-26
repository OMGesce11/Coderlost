import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowDown, ArrowUp, CornerDownLeft, Search, Terminal, X } from 'lucide-react';

export type PaletteAction = {
  id: string;
  title: string;
  detail: string;
  keywords?: string;
  run: () => void;
};

type Props = { actions: PaletteAction[]; onClose: () => void };

export default function CommandPalette({ actions, onClose }: Props) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('tr-TR');
    if (!term) return actions;
    return actions.filter((action) => `${action.title} ${action.detail} ${action.keywords || ''}`.toLocaleLowerCase('tr-TR').includes(term));
  }, [actions, query]);

  useEffect(() => setSelected(0), [query]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${selected}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  const execute = (index: number) => {
    const action = filtered[index];
    if (!action) return;
    onClose();
    window.setTimeout(action.run, 30);
  };

  return (
    <motion.div className="modal-backdrop fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto p-4 pt-[12vh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <motion.section
        role="dialog" aria-modal="true" aria-label="Komut paleti"
        initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -16, scale: .98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: .99 }}
        transition={{ duration: .24, ease: [0.22, 1, 0.36, 1] }}
        className="modal-panel w-full max-w-[590px] overflow-hidden"
      >
        <div className="flex items-center gap-3 border-b hairline px-4">
          <Search size={17} className="accent-text" />
          <input
            autoFocus value={query} onChange={(event) => setQuery(event.target.value)}
            placeholder="Bir komut yazın veya arayın…"
            className="h-14 min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-[var(--dim)]"
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') { event.preventDefault(); setSelected((value) => Math.min(filtered.length - 1, value + 1)); }
              if (event.key === 'ArrowUp') { event.preventDefault(); setSelected((value) => Math.max(0, value - 1)); }
              if (event.key === 'Enter') { event.preventDefault(); execute(selected); }
              if (event.key === 'Escape') onClose();
            }}
          />
          <button type="button" onClick={onClose} className="muted-text hover:text-[var(--accent)]" aria-label="Komut paletini kapat"><X size={16} /></button>
        </div>
        <div ref={listRef} className="chat-scroll max-h-[380px] overflow-y-auto p-2">
          <p className="px-3 py-2 text-[8px] uppercase tracking-[.16em] text-[var(--dim)]">{query ? `${filtered.length} sonuç` : 'KABUK komutları'}</p>
          {filtered.length ? filtered.map((action, index) => (
            <button
              type="button" data-index={index} key={action.id}
              onMouseEnter={() => setSelected(index)} onClick={() => execute(index)}
              className={`flex w-full items-center gap-3 border-l px-3 py-3 text-left transition-colors ${selected === index ? 'border-[var(--accent)] bg-[rgba(var(--accent-rgb),.055)]' : 'border-transparent'}`}
            >
              <Terminal size={14} className={selected === index ? 'accent-text' : 'text-[var(--dim)]'} />
              <div className="min-w-0"><p className={`text-[11px] ${selected === index ? 'text-[var(--text)]' : 'muted-text'}`}>{action.title}</p><p className="mt-1 truncate text-[9px] text-[var(--dim)]">{action.detail}</p></div>
              {selected === index && <CornerDownLeft size={13} className="ml-auto flex-none accent-text" />}
            </button>
          )) : <div className="px-3 py-10 text-center text-[10px] muted-text">Bu aramayla eşleşen komut yok.</div>}
        </div>
        <footer className="flex items-center gap-4 border-t hairline px-4 py-2.5 text-[8px] uppercase tracking-[.1em] text-[var(--dim)]">
          <span className="flex items-center gap-1"><ArrowUp size={10} /><ArrowDown size={10} /> Gezin</span>
          <span className="flex items-center gap-1"><CornerDownLeft size={10} /> Çalıştır</span>
          <span className="ml-auto">ESC · Kapat</span>
        </footer>
      </motion.section>
    </motion.div>
  );
}
