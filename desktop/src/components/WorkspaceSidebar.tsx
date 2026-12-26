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
  return <aside className="workspace-sidebar">
    <div className="workspace-brand"><span><TerminalSquare size={16} /></span><strong>Coderlost</strong></div>
    <div className="workspace-scroll scroll">
      <section className="workspace-section">
        <header><FolderGit2 size={12} /><span>Proje</span><span className="count">{tree.length}</span></header>
        <div className="workspace-tree">{tree.slice(0, 42).map((entry) => <div key={entry.path} className="tree-entry" style={{ paddingLeft: `${10 + entry.depth * 12}px` }}>{entry.type === 'dir' ? <Folder size={12} /> : <File size={12} />}<span>{entry.name}</span>{entry.type === 'dir' && <ChevronRight size={9} className="tree-chevron" />}</div>)}</div>
      </section>
      <section className="workspace-section sessions-section">
        <header><MessageSquare size={12} /><span>Session</span><span className="count">{snapshot.sessions.length}</span></header>
        {snapshot.sessions.map((session) => <button type="button" key={session.id} className={`session-row ${activeSession === session.id ? 'active' : ''}`} onClick={() => onSession(session.id)}><span className={`session-status ${session.status}`} /><span className="session-name">{session.task}</span><time>{new Date(session.updated_at * 1000).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</time></button>)}
      </section>
    </div>
    <footer className="workspace-footer"><div className="workspace-path"><span className={`status-dot ${snapshot.running ? 'running' : 'ready'}`} /><span>{snapshot.workspace.split(/[\\/]/).filter(Boolean).at(-1)}</span><span className="agent-count"><Bot size={11} />{snapshot.agents.length}</span></div><button type="button" onClick={onSettings}><Settings size={14} /><span>Ayarlar</span></button></footer>
  </aside>;
}
