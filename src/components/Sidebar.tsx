import { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Download, MessageSquare, Pencil, Plus, Search, Terminal, Trash2, X } from 'lucide-react';
import type { Conversation } from '../types';
import { formatDate } from '../lib/utils';

type Props = {
  conversations: Conversation[];
  activeId: string;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onGuide: () => void;
  onClose?: () => void;
};

export default function Sidebar({ conversations, activeId, onSelect, onNew, onDelete, onRename, onGuide, onClose }: Props) {
  const [query, setQuery] = useState('');
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const reduceMotion = useReducedMotion();

  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('tr-TR');
    if (!normalized) return conversations;
    return conversations.filter((conversation) =>
      conversation.title.toLocaleLowerCase('tr-TR').includes(normalized) ||
      conversation.messages.some((message) => message.content.toLocaleLowerCase('tr-TR').includes(normalized)),
    );
  }, [conversations, query]);

  const groups = useMemo(() => {
    const map = new Map<string, Conversation[]>();
    filtered.forEach((conversation) => {
      const key = formatDate(conversation.updatedAt);
      map.set(key, [...(map.get(key) || []), conversation]);
    });
    return Array.from(map.entries());
  }, [filtered]);

  const commitRename = (id: string) => {
    if (renameDraft.trim()) onRename(id, renameDraft.trim());
    setRenaming(null);
  };

  return (
    <aside className="panel flex h-full w-full flex-col border-r">
      <div className="flex h-[65px] items-center justify-between border-b hairline px-4 md:hidden">
        <span className="text-[11px] uppercase tracking-[.16em] muted-text">Oturum arşivi</span>
        {onClose && <button type="button" className="icon-button" onClick={onClose} aria-label="Oturumları kapat"><X size={17} /></button>}
      </div>
      <div className="p-3">
        <button type="button" className="button-accent w-full" onClick={onNew}>
          <Plus size={15} /> Yeni oturum
          <span className="ml-auto hidden text-[9px] opacity-60 lg:inline">CTRL ⇧ O</span>
        </button>
        <label className="mt-3 flex h-9 items-center gap-2 border hairline px-3 text-[11px] muted-text focus-within:border-[var(--line-bright)]">
          <Search size={13} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Oturumlarda ara…"
            className="min-w-0 flex-1 bg-transparent text-[var(--text)] outline-none placeholder:text-[var(--dim)]"
          />
          {query && <button type="button" onClick={() => setQuery('')} aria-label="Aramayı temizle"><X size={12} /></button>}
        </label>
      </div>

      <div className="chat-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {groups.length === 0 ? (
          <div className="px-3 py-10 text-center">
            <MessageSquare size={20} className="mx-auto mb-3 text-[var(--dim)]" />
            <p className="text-xs muted-text">Eşleşen oturum yok.</p>
            <p className="mt-1 text-[10px] leading-relaxed text-[var(--dim)]">Başlık ve mesaj içeriğinde arama yapılır.</p>
          </div>
        ) : groups.map(([date, items]) => (
          <section key={date} className="mb-4">
            <div className="flex items-center gap-2 px-3 py-2 text-[9px] uppercase tracking-[.16em] text-[var(--dim)]">
              <span>{date}</span><span className="h-px flex-1 bg-[var(--line)]" /><span>{String(items.length).padStart(2, '0')}</span>
            </div>
            <AnimatePresence initial={false}>
              {items.map((conversation) => (
                <motion.div
                  layout={reduceMotion ? false : true}
                  initial={reduceMotion ? false : { opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, x: -12, height: 0 }}
                  key={conversation.id}
                  className={`session-item group mb-0.5 ${conversation.id === activeId ? 'active' : ''}`}
                >
                  {renaming === conversation.id ? (
                    <input
                      autoFocus
                      value={renameDraft}
                      onChange={(event) => setRenameDraft(event.target.value)}
                      onBlur={() => commitRename(conversation.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') commitRename(conversation.id);
                        if (event.key === 'Escape') setRenaming(null);
                      }}
                      className="mx-2 my-1 w-[calc(100%-16px)] border border-[var(--accent)] bg-[var(--bg)] px-2 py-2 text-xs outline-none"
                    />
                  ) : (
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelect(conversation.id)}
                      onKeyDown={(event) => { if (event.key === 'Enter') onSelect(conversation.id); }}
                      onDoubleClick={() => { setRenaming(conversation.id); setRenameDraft(conversation.title); }}
                      className="w-full px-3 py-2.5"
                    >
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[11px] leading-5">{conversation.title}</span>
                        <div className="ml-auto hidden flex-none group-hover:flex">
                          <button
                            type="button"
                            title="Yeniden adlandır"
                            aria-label="Oturumu yeniden adlandır"
                            onClick={(event) => { event.stopPropagation(); setRenaming(conversation.id); setRenameDraft(conversation.title); }}
                            className="p-1 hover:text-[var(--accent)]"
                          ><Pencil size={11} /></button>
                          <button
                            type="button"
                            title="Oturumu sil"
                            aria-label="Oturumu sil"
                            onClick={(event) => { event.stopPropagation(); onDelete(conversation.id); }}
                            className="p-1 hover:text-[var(--danger)]"
                          ><Trash2 size={11} /></button>
                        </div>
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[9px] text-[var(--dim)]">
                        <span>{conversation.messages.length} mesaj</span>
                        <span>·</span>
                        <span className="truncate">{conversation.model.split('/').pop()}</span>
                      </div>
                    </div>
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
          </section>
        ))}
      </div>

      <div className="border-t hairline p-3">
        <button type="button" onClick={onGuide} className="group w-full border hairline p-3 text-left transition-colors hover:border-[var(--line-bright)] hover:bg-[var(--panel-raised)]">
          <div className="flex items-center gap-2 text-[10px] accent-text">
            <Terminal size={14} /><span className="uppercase tracking-[.12em]">Gerçek Linux CLI</span>
            <Download size={13} className="ml-auto muted-text transition-transform group-hover:translate-y-0.5" />
          </div>
          <p className="mt-2 text-[10px] leading-relaxed muted-text">Bağımlılıksız Python istemcisini indirin ve kabuğunuzda çalıştırın.</p>
        </button>
        <div className="mt-3 flex items-center justify-between px-1 text-[9px] text-[var(--dim)]">
          <span>VERİ: BU CİHAZ</span><span>v1.0.0</span>
        </div>
      </div>
    </aside>
  );
}
