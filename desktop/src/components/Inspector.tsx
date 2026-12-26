import { useState } from 'react';
import { Check, CheckCircle2, FileClock, Loader2, RotateCcw, Terminal, Users } from 'lucide-react';
import type { LogItem, Snapshot, StatusNote } from '../types';

type Props = {
  snapshot: Snapshot;
  notes: Record<string, StatusNote>;
  logs: LogItem[];
  onCheckpoint: () => void;
  onRollback: () => void;
};

export default function Inspector({ snapshot, notes, logs, onCheckpoint, onRollback }: Props) {
  const [tab, setTab] = useState<'terminal' | 'agents' | 'handoff'>('terminal');
  return <aside className="inspector">
    <div className="inspector-tabs"><button className={tab === 'terminal' ? 'active' : ''} onClick={() => setTab('terminal')}><Terminal size={12} />Terminal</button><button className={tab === 'agents' ? 'active' : ''} onClick={() => setTab('agents')}><Users size={12} />Ajanlar</button><button className={tab === 'handoff' ? 'active' : ''} onClick={() => setTab('handoff')}><FileClock size={12} />Handoff</button></div>
    <div className="inspector-content scroll">
      {tab === 'terminal' && <div className="terminal-lines">{logs.slice(-160).map((log) => <div key={log.id} className={`terminal-line ${log.kind}`}><span>{new Date(log.at * 1000).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span><code>{log.text}</code></div>)}</div>}
      {tab === 'agents' && <div className="agent-inspector-list">{snapshot.agents.map((agent) => {
        const note = notes[agent.id];
        const active = snapshot.running && snapshot.state.current_agent === agent.name;
        const done = note?.durum === 'done';
        const error = note?.durum === 'error' || note?.durum === 'blocked';
        return <div key={agent.id} className={`agent-inspector-row ${active ? 'active' : ''} ${done ? 'done' : ''}`}><span className="agent-state-icon">{active ? <Loader2 size={13} className="spin" /> : done ? <CheckCircle2 size={13} /> : error ? <span className="error-mark">×</span> : <span className="idle-mark" />}</span><div><strong>{agent.name}</strong><small>{note?.model || agent.model || agent.provider_id}</small></div><span className="agent-status-text">{active ? 'çalışıyor' : done ? 'bitti' : error ? 'hata' : 'bekliyor'}</span>{active && <span className="agent-wave"><i /><i /><i /></span>}</div>;
      })}</div>}
      {tab === 'handoff' && <div className="handoff-inspector"><div className="inspector-actions"><button type="button" onClick={onCheckpoint}><FileClock size={12} />Checkpoint</button><button type="button" onClick={onRollback}><RotateCcw size={12} />Geri al</button></div><pre>{snapshot.handoff}</pre></div>}
    </div>
    <footer className="inspector-footer"><Check size={11} /><span>{snapshot.state.next_step || snapshot.state.status || 'hazır'}</span></footer>
  </aside>;
}
