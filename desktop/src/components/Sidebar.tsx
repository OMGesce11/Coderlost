import { Bot, CheckCircle2, GitBranch, LayoutDashboard, Network, TerminalSquare } from 'lucide-react';
import type { Snapshot } from '../types';

export type Screen = 'run' | 'agents' | 'providers' | 'handoff';

const items = [
  { id: 'run' as const, label: 'Çalıştır', icon: LayoutDashboard },
  { id: 'agents' as const, label: 'Ajanlar', icon: Bot },
  { id: 'providers' as const, label: 'Havuz / API', icon: Network },
  { id: 'handoff' as const, label: 'Handoff', icon: GitBranch },
];

export default function Sidebar({ screen, onNavigate, snapshot, connected }: { screen: Screen; onNavigate: (screen: Screen) => void; snapshot: Snapshot | null; connected: boolean }) {
  return (
    <aside className="flex h-full w-[226px] flex-none flex-col border-r border-[var(--line-soft)] bg-[var(--sidebar)] px-3 py-4">
      <div className="mb-7 flex items-center gap-2.5 px-2">
        <span className="grid h-8 w-8 place-items-center rounded-[9px] border border-[#344024] bg-[#192112] text-[var(--accent)]"><TerminalSquare size={17} /></span>
        <div><p className="text-[14px] font-semibold tracking-[-.03em]">Coderlost</p><p className="dim mt-0.5 text-[9px] uppercase tracking-[.14em]">agent workspace</p></div>
      </div>
      <nav className="space-y-1">
        {items.map((item) => <button key={item.id} type="button" onClick={() => onNavigate(item.id)} className={`nav-item ${screen === item.id ? 'active' : ''}`}><item.icon size={16} strokeWidth={1.7} /><span>{item.label}</span>{item.id === 'agents' && snapshot && <span className="dim ml-auto text-[10px]">{snapshot.agents.length}</span>}{item.id === 'handoff' && snapshot?.approvals.length ? <span className="ml-auto h-2 w-2 rounded-full bg-[var(--warning)]" /> : null}</button>)}
      </nav>
      <div className="mt-7 px-2">
        <p className="dim mb-2 text-[9px] font-semibold uppercase tracking-[.13em]">Çalışma alanı</p>
        <div className="surface p-3">
          <div className="flex items-center gap-2"><span className={`dot ${snapshot?.running ? 'running' : connected ? 'active' : 'error'}`} /><p className="text-[11px] font-medium">{snapshot?.running ? 'Görev çalışıyor' : connected ? 'Core bağlı' : 'Köprü bekleniyor'}</p></div>
          <p className="muted mt-2 break-words text-[9px] leading-relaxed">{snapshot?.workspace || 'Python API başlatılıyor…'}</p>
          {snapshot?.state.current_agent && <p className="accent mt-2 truncate text-[9px]">{snapshot.state.current_agent}</p>}
        </div>
      </div>
      <div className="mt-auto px-2">
        <div className="mb-3 flex items-center gap-2 text-[10px] muted"><CheckCircle2 size={12} className="accent" /><span>Düşük token core</span></div>
        <p className="dim text-[9px] leading-relaxed">FastAPI + WebSocket<br />Electron güvenli IPC</p>
      </div>
    </aside>
  );
}
