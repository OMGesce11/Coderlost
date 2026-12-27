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

type AgentVisualState = 'idle' | 'active' | 'done' | 'error';

export default function Inspector({ snapshot, notes, logs, onCheckpoint, onRollback }: Props) {
  const [tab, setTab] = useState<'terminal' | 'agents' | 'handoff'>('terminal');

  return (
    <aside className="side-panel">
      <div className="side-tabs" role="tablist" aria-label="Denetim sekmeleri">
        <button type="button" role="tab" aria-selected={tab === 'terminal'} className={tab === 'terminal' ? 'active' : ''} onClick={() => setTab('terminal')}>
          <Terminal size={12} />Terminal
        </button>
        <button type="button" role="tab" aria-selected={tab === 'agents'} className={tab === 'agents' ? 'active' : ''} onClick={() => setTab('agents')}>
          <Users size={12} />Ajanlar
        </button>
        <button type="button" role="tab" aria-selected={tab === 'handoff'} className={tab === 'handoff' ? 'active' : ''} onClick={() => setTab('handoff')}>
          <FileClock size={12} />Handoff
        </button>
      </div>

      <div className="side-body scroll">
        {tab === 'terminal' && (
          <div className="term-lines">
            {logs.slice(-160).map((log) => (
              <div key={log.id} className={`term-line ${log.kind}`}>
                <span>{new Date(log.at * 1000).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                <code>{log.text}</code>
              </div>
            ))}
          </div>
        )}

        {tab === 'agents' && (
          <div className="agent-list">
            {snapshot.agents.map((agent) => {
              const note = notes[agent.id];
              const isActive = snapshot.running && snapshot.state.current_agent === agent.name;
              const isDone = note?.durum === 'done';
              const isError = note?.durum === 'error' || note?.durum === 'blocked';
              const visual: AgentVisualState = isActive ? 'active' : isError ? 'error' : isDone ? 'done' : 'idle';
              return (
                <div key={agent.id} className={`agent-row ${visual}`}>
                  <span className="agent-ico">
                    {visual === 'active' ? <Loader2 size={13} className="spin" /> : visual === 'done' ? <CheckCircle2 size={13} /> : visual === 'error' ? <span>×</span> : <span className="status-dot" />}
                  </span>
                  <div>
                    <strong>{agent.name}</strong>
                    <small>{note?.model || agent.model || agent.provider_id}</small>
                  </div>
                  <span className="agent-state">{visual}</span>
                  {visual === 'active' && <span className="agent-wave"><i /><i /><i /></span>}
                </div>
              );
            })}
          </div>
        )}

        {tab === 'handoff' && (
          <div className="handoff-box">
            <div className="side-actions">
              <button type="button" onClick={onCheckpoint}><FileClock size={12} />Checkpoint</button>
              <button type="button" onClick={onRollback}><RotateCcw size={12} />Geri al</button>
            </div>
            <pre>{snapshot.handoff}</pre>
          </div>
        )}
      </div>

      <footer className="side-foot">
        <Check size={11} />
        <span>{snapshot.state.next_step || snapshot.state.status || 'hazır'}</span>
      </footer>
    </aside>
  );
}
