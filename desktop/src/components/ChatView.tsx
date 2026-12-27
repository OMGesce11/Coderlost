import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bot, Check, CheckCircle2, FileDiff, ShieldAlert, User, X } from 'lucide-react';
import type { Approval, RunResult } from '../types';

export type ChatItem = {
  id: string;
  kind: 'user' | 'agent' | 'stream' | 'result' | 'done';
  title: string;
  text: string;
  status?: string;
  at: number;
};

const SUGGESTIONS = [
  'auth akışındaki hatayı düzelt ve testi yeşil yap',
  'README’ye kurulum ve kullanım bölümü ekle',
  'testleri koş, başarısız olanları düzelt',
];

type Props = {
  items: ChatItem[];
  approval?: Approval;
  onApproval: (id: string, approved: boolean) => void;
  result?: RunResult | null;
  onRollback: () => void;
  onSuggest?: (text: string) => void;
};

export default function ChatView({ items, approval, onApproval, result, onRollback, onSuggest }: Props) {
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scroll.current?.scrollTo({ top: scroll.current.scrollHeight, behavior: 'smooth' });
  }, [items]);

  return (
    <div ref={scroll} className="chat-scroll scroll">
      <div className="chat-list">
        <AnimatePresence initial={false}>
          {items.map((item) => (
            <motion.article
              layout="position"
              key={item.id}
              className={`msg ${item.kind}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              <header>
                <span className="msg-role">
                  {item.kind === 'user' ? <User size={12} /> : item.kind === 'done' ? <CheckCircle2 size={12} /> : <Bot size={12} />}
                  {item.title}
                </span>
                <time>{new Date(item.at * 1000).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</time>
              </header>
              <div className="msg-text">{item.text}</div>
              {item.status && <span className={`msg-status ${item.status}`}>{item.status}</span>}
            </motion.article>
          ))}
        </AnimatePresence>

        {!items.length && (
          <div className="empty-state">
            <div className="empty-word">coderlost<span>.</span></div>
            <p className="empty-sub">
              Bir görev yazın; ajanlar durumu fişlerle raporlasın, her adım checkpoint'e kaydedilsin.
            </p>
            {onSuggest && (
              <div className="suggest-row">
                {SUGGESTIONS.map((suggestion) => (
                  <button key={suggestion} type="button" className="suggest-chip" onClick={() => onSuggest(suggestion)}>
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {approval && (
          <motion.div
            className="approval-card"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <header>
              <ShieldAlert size={14} />
              <strong>{approval.kind === 'command' ? approval.data.command : approval.data.action}</strong>
              <span>{approval.data.agent}</span>
            </header>
            {approval.data.command && <code className="approval-cmd">{approval.data.command}</code>}
            {approval.kind === 'file' && <pre className="approval-diff">{approval.data.diff || approval.data.content_preview}</pre>}
            <footer>
              <span>{approval.data.outside_workspace ? 'workspace dışı' : approval.kind}</span>
              <div>
                <button type="button" className="approval-btn" onClick={() => onApproval(approval.id, false)}>
                  <X size={12} />Reddet
                </button>
                <button type="button" className="approval-btn approve" onClick={() => onApproval(approval.id, true)}>
                  <Check size={12} />Onayla
                </button>
              </div>
            </footer>
          </motion.div>
        )}

        {result && (
          <div className="result-bar">
            <span className={result.ok ? 'ok' : 'err'}>{result.ok ? 'tamam' : 'hata'}</span>
            <button type="button" onClick={onRollback}><FileDiff size={12} />Geri al</button>
          </div>
        )}
      </div>
    </div>
  );
}
