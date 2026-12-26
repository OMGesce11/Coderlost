import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeftRight, Check, Copy, Pencil, RotateCcw, Trash2, X } from 'lucide-react';
import type { ChatMessage } from '../types';
import { copyText, formatTime } from '../lib/utils';
import Markdown from './Markdown';
import { PROVIDER_MAP } from '../providers';

type Props = {
  message: ChatMessage;
  isStreaming: boolean;
  isLastAssistant: boolean;
  onRegenerate: () => void;
  onEdit: (id: string, content: string) => void;
  onDelete: (id: string) => void;
  onToast: (title: string) => void;
};

export default function ChatMessageView({
  message,
  isStreaming,
  isLastAssistant,
  onRegenerate,
  onEdit,
  onDelete,
  onToast,
}: Props) {
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (editing) {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(draft.length, draft.length);
    }
  }, [editing, draft.length]);

  const copy = async () => {
    await copyText(message.content);
    setCopied(true);
    onToast('Mesaj panoya kopyalandı.');
    window.setTimeout(() => setCopied(false), 1500);
  };

  const saveEdit = () => {
    if (!draft.trim() || draft.trim() === message.content) {
      setEditing(false);
      setDraft(message.content);
      return;
    }
    onEdit(message.id, draft.trim());
    setEditing(false);
  };

  const label = message.role === 'user' ? 'you@localhost' : `${message.providerId && PROVIDER_MAP[message.providerId] ? PROVIDER_MAP[message.providerId].shortName.toLocaleLowerCase('tr-TR') : 'model'}/${message.model || 'assistant'}`;

  return (
    <motion.article
      layout={reduceMotion ? false : 'position'}
      initial={reduceMotion ? false : { opacity: 0, y: 18, clipPath: 'inset(0 0 18% 0)' }}
      animate={{ opacity: 1, y: 0, clipPath: 'inset(0 0 0% 0)' }}
      transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
      className={`chat-message group ${message.role === 'user' ? 'chat-message-user' : ''}`}
    >
      <div className="message-gutter" aria-hidden="true">
        <span>{message.role === 'user' ? '>' : '◈'}</span>
      </div>
      <div className="message-body">
        <header className="message-header">
          <div className="message-author">
            <span className={message.role === 'assistant' ? 'accent-text' : ''}>{label}</span>
            <span className="message-divider">/</span>
            <time>{formatTime(message.createdAt)}</time>
          </div>
          {!isStreaming && (
            <div className="message-actions">
              <button type="button" onClick={copy} title="Mesajı kopyala" aria-label="Mesajı kopyala">
                {copied ? <Check size={14} /> : <Copy size={14} />}
              </button>
              {message.role === 'user' && (
                <button type="button" onClick={() => setEditing(true)} title="Düzenle ve yeniden çalıştır" aria-label="Mesajı düzenle">
                  <Pencil size={14} />
                </button>
              )}
              {message.role === 'assistant' && isLastAssistant && (
                <button type="button" onClick={onRegenerate} title="Yanıtı yeniden üret" aria-label="Yanıtı yeniden üret">
                  <RotateCcw size={14} />
                </button>
              )}
              <button type="button" onClick={() => onDelete(message.id)} title="Mesajı sil" aria-label="Mesajı sil">
                <Trash2 size={14} />
              </button>
            </div>
          )}
        </header>

        {editing ? (
          <div className="edit-message">
            <textarea
              ref={textareaRef}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) saveEdit();
                if (event.key === 'Escape') setEditing(false);
              }}
              rows={Math.min(12, Math.max(3, draft.split('\n').length))}
            />
            <div className="edit-message-actions">
              <span>Ctrl + Enter ile yeniden çalıştır</span>
              <button type="button" className="button-ghost" onClick={() => setEditing(false)}><X size={14} /> Vazgeç</button>
              <button type="button" className="button-accent" onClick={saveEdit}><RotateCcw size={14} /> Kaydet ve çalıştır</button>
            </div>
          </div>
        ) : (
          <div className={message.role === 'user' ? 'user-message-text' : ''}>
            {message.role === 'assistant' ? (
              <>
                {message.content ? <Markdown content={message.content} /> : null}
                {isStreaming && <span className="stream-caret" aria-label="Yanıt yazılıyor" />}
              </>
            ) : (
              <p className="whitespace-pre-wrap">{message.content}</p>
            )}
          </div>
        )}

        {message.error && (
          <div className="message-error">
            <span>{message.error}</span>
            <button type="button" onClick={onRegenerate}><RotateCcw size={13} /> Yeniden dene</button>
          </div>
        )}

        {message.handoffs && message.handoffs.length > 0 && (
          <div className="mt-4 space-y-2">
            {message.handoffs.map((handoff) => (
              <details key={handoff.id} className="group border border-[var(--line-bright)] bg-[rgba(239,198,107,.025)]">
                <summary className="flex cursor-pointer list-none items-center gap-2 p-3 text-[9px] warning-text"><ArrowLeftRight size={12} />{PROVIDER_MAP[handoff.from]?.name || handoff.from} → {PROVIDER_MAP[handoff.to]?.name || handoff.to}<span className="ml-auto text-[7px] text-[var(--dim)]">DEVİR NOTUNU AÇ</span></summary>
                <div className="border-t hairline p-3"><p className="text-[8px] leading-relaxed muted-text">{handoff.reason}</p><pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap break-words bg-[var(--bg)] p-3 text-[8px] leading-relaxed text-[var(--dim)]">{handoff.note}</pre></div>
              </details>
            ))}
          </div>
        )}

        {message.role === 'assistant' && !isStreaming && !message.error && (message.usage || message.durationMs) && (
          <footer className="message-metrics">
            {message.usage ? <span>{message.usage.totalTokens.toLocaleString('tr-TR')} token</span> : null}
            {message.durationMs ? <span>{(message.durationMs / 1000).toFixed(1)} sn</span> : null}
            {message.usage && message.durationMs && message.usage.completionTokens > 0 ? (
              <span>{(message.usage.completionTokens / (message.durationMs / 1000)).toFixed(1)} token/sn</span>
            ) : null}
            {message.finishReason === 'length' ? <span className="warning-text">token sınırında kesildi</span> : null}
          </footer>
        )}
      </div>
    </motion.article>
  );
}
