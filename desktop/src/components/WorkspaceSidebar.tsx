import { Bot, ChevronRight, File, Folder, FolderGit2, MessageSquare, Settings, TerminalSquare } from 'lucide-react';
import type { Snapshot, WorkspaceEntry } from '../types';

type Props = {
  snapshot: Snapshot;
  tree: WorkspaceEntry[];
  activeSession: string;
  onSession: (id: string) => void;
  onSettings: () => void;
};

export default function WorkspaceSidebar({ snapshot, tree, activeSession, onSession, onSettings }: Props) {
  const workspaceName = snapshot.workspace.split(/[\\/]/).filter(Boolean).at(-1) || snapshot.workspace;
  return (
    <aside className="rail">
      <div className="rail-brand">
        <span className="rail-brand-mark"><TerminalSquare size={15} /></span>
        <span className="rail-word">coderlost</span>
        <span className="rail-tag">v1.0</span>
      </div>
      <div className="rail-scroll scroll">
        <section className="rail-sec">
          <header className="rail-sec-head">
            <MessageSquare size={11} /><span>Sessionlar</span><span className="count">{snapshot.sessions.length}</span>
          </header>
          {snapshot.sessions.map((session) => (
            <button
              type="button"
              key={session.id}
              className={`sess-row ${activeSession === session.id ? 'active' : ''}`}
              onClick={() => onSession(session.id)}
            >
              <span className={`sess-dot ${session.status}`} />
              <span className="sess-name">{session.task}</span>
              <time>{new Date(session.updated_at * 1000).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</time>
            </button>
          ))}
        </section>
        <section className="rail-sec">
          <header className="rail-sec-head">
            <FolderGit2 size={11} /><span>Çalışma alanı</span><span className="count">{tree.length}</span>
          </header>
          {tree.slice(0, 42).map((entry) => (
            <div key={entry.path} className="tree-row" style={{ paddingLeft: `${8 + entry.depth * 13}px` }}>
              {entry.type === 'dir' ? <Folder size={12} /> : <File size={12} />}
              <span className="tree-name">{entry.name}</span>
              {entry.type === 'dir' && <ChevronRight size={9} className="tree-chev" />}
            </div>
          ))}
        </section>
      </div>
      <footer className="rail-foot">
        <div className="rail-path">
          <span className={`status-dot ${snapshot.running ? 'running' : 'ready'}`} />
          <span className="rail-path-name">{workspaceName}</span>
          <span className="rail-agents"><Bot size={11} />{snapshot.agents.length}</span>
        </div>
        <button type="button" className="rail-settings-btn" onClick={onSettings}>
          <Settings size={14} /><span>Ayarlar</span>
        </button>
      </footer>
    </aside>
  );
}
