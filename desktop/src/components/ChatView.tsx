import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Bot, Check, CheckCircle2, FileDiff, ShieldAlert, User, X } from 'lucide-react';
import type { Approval, RunResult } from '../types';

export type ChatItem = {
  id: string;
  kind: 'user' | 'agent' | 'stream' | 'result' | 'done';
  title: string;
  text: string;
  status?: string;
  at: number;
};

export default function ChatView({ items, approval, onApproval, result, onRollback }: { items: ChatItem[]; approval?: Approval; onApproval: (id: string, approved: boolean) => void; result?: RunResult | null; onRollback: () => void }) {
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => { scroll.current?.scrollTo({ top: scroll.current.scrollHeight, behavior: 'smooth' }); }, [items]);
  return <div ref={scroll} className="chat-scroll scroll">
    <div className="chat-list"><AnimatePresence initial={false}>{items.map((item) => <motion.article layout="position" key={item.id} className={`chat-item ${item.kind}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}><header><span className="chat-role">{item.kind === 'user' ? <User size={12} /> : item.kind === 'done' ? <CheckCircle2 size={12} /> : <Bot size={12} />}{item.title}</span><time>{new Date(item.at * 1000).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</time></header><div className="chat-text">{item.text}</div>{item.status && <span className={`chat-status ${item.status}`}>{item.status}</span>}</motion.article>)}</AnimatePresence>
    {!items.length && <div className="chat-empty"><div className="chat-empty-word">coderlost<span>.</span></div><span>Bir görev yazın — Enter çalıştırır, Shift+Enter yeni satır ekler.</span></div>}
    {approval && <motion.div className="inline-approval" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}><header><ShieldAlert size={14} /><strong>{approval.kind === 'command' ? approval.data.command : approval.data.action}</strong><span>{approval.data.agent}</span></header>{approval.data.command && <code className="approval-command">{approval.data.command}</code>}{approval.kind === 'file' && <pre className="inline-diff">{approval.data.diff || approval.data.content_preview}</pre>}<footer><span>{approval.data.outside_workspace ? 'workspace dışı' : approval.kind}</span><div><button type="button" onClick={() => onApproval(approval.id, false)}><X size={12} />Reddet</button><button type="button" className="approve" onClick={() => onApproval(approval.id, true)}><Check size={12} />Onayla</button></div></footer></motion.div>}
    {result && <div className="result-actions"><span className={result.ok ? 'ok' : 'error'}>{result.ok ? 'tamam' : 'hata'}</span><button type="button" onClick={onRollback}><FileDiff size={12} />Geri al</button></div>}
    {!items.length && !approval && <AlertTriangle size={0} className="hidden" />}</div>
  </div>;
}
