import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowUp, Check, CheckCircle2, FileDiff, Pause, Play, RotateCcw, Terminal, X, Zap,
} from 'lucide-react';

/* ------------------------------------------------------------------ */
/*  Demo verileri                                                      */
/* ------------------------------------------------------------------ */

type AgentId = 'coder' | 'tester' | 'debugger' | 'helper';
type AgentState = 'active' | 'done' | 'idle';
type DemoMode = 'single' | 'multi';
export type DiffApproval = 'pending' | 'approved' | 'rejected';

const AGENTS: { id: AgentId; name: string; file: string }[] = [
  { id: 'coder', name: 'Coder', file: 'src/auth/token.ts' },
  { id: 'tester', name: 'Tester', file: 'tests/auth.test.ts' },
  { id: 'debugger', name: 'Debugger', file: 'src/auth/session.ts' },
  { id: 'helper', name: 'Helper', file: 'docs/auth.md' },
];

type DemoBlock =
  | { kind: 'user'; body: string }
  | { kind: 'note'; agent: string; status: string; body: string }
  | { kind: 'diff' }
  | { kind: 'terminal'; command: string; result: string }
  | { kind: 'done'; body: string };

type DemoStep = { states: Record<AgentId, AgentState>; blocks: DemoBlock[] };

const USER_ASK = 'auth akışındaki hatayı düzelt ve testi yeşil yap';

/** NOT: `done` bloklarının metni bilinçli olarak "Hepsi bitti." ile başlar. */
const DEMOS: Record<DemoMode, DemoStep[]> = {
  single: [
    {
      states: { coder: 'active', tester: 'idle', debugger: 'idle', helper: 'idle' },
      blocks: [
        { kind: 'user', body: USER_ASK },
        { kind: 'note', agent: 'Coder', status: 'working', body: 'next: src/auth/token.ts · token süresini inceliyorum' },
      ],
    },
    {
      states: { coder: 'active', tester: 'idle', debugger: 'idle', helper: 'idle' },
      blocks: [
        { kind: 'user', body: USER_ASK },
        { kind: 'note', agent: 'Coder', status: 'need_tool', body: 'files: [patch] src/auth/token.ts:42-48' },
        { kind: 'diff' },
      ],
    },
    {
      states: { coder: 'done', tester: 'idle', debugger: 'idle', helper: 'idle' },
      blocks: [
        { kind: 'user', body: USER_ASK },
        { kind: 'note', agent: 'Coder', status: 'done', body: 'next: pytest tests/auth.test.ts' },
        { kind: 'diff' },
        { kind: 'terminal', command: 'pytest tests/auth.test.ts', result: 'exit=0 · 12 passed' },
      ],
    },
    {
      states: { coder: 'done', tester: 'done', debugger: 'idle', helper: 'idle' },
      blocks: [
        { kind: 'user', body: USER_ASK },
        { kind: 'note', agent: 'Coder', status: 'done', body: 'next: pytest tests/auth.test.ts' },
        { kind: 'diff' },
        { kind: 'terminal', command: 'pytest tests/auth.test.ts', result: 'exit=0 · 12 passed' },
        { kind: 'done', body: 'Hepsi bitti. Checkpoint kaydedildi · HANDOFF.md güncellendi' },
      ],
    },
  ],
  multi: [
    {
      states: { coder: 'active', tester: 'idle', debugger: 'idle', helper: 'idle' },
      blocks: [
        { kind: 'user', body: USER_ASK },
        { kind: 'note', agent: 'Coder', status: 'working', body: 'next: src/auth/token.ts · kök nedeni buldum' },
      ],
    },
    {
      states: { coder: 'done', tester: 'active', debugger: 'idle', helper: 'idle' },
      blocks: [
        { kind: 'user', body: USER_ASK },
        { kind: 'note', agent: 'Coder', status: 'done', body: 'files: [patch] src/auth/token.ts:42-48' },
        { kind: 'diff' },
        { kind: 'note', agent: 'Tester', status: 'testing', body: 'next: pytest tests/auth.test.ts' },
      ],
    },
    {
      states: { coder: 'done', tester: 'active', debugger: 'idle', helper: 'idle' },
      blocks: [
        { kind: 'user', body: USER_ASK },
        { kind: 'note', agent: 'Coder', status: 'done', body: 'files: [patch] src/auth/token.ts:42-48' },
        { kind: 'diff' },
        { kind: 'note', agent: 'Tester', status: 'testing', body: 'next: pytest tests/auth.test.ts' },
        { kind: 'terminal', command: 'pytest tests/auth.test.ts -q', result: 'exit=0 · 12 passed' },
      ],
    },
    {
      states: { coder: 'done', tester: 'done', debugger: 'idle', helper: 'idle' },
      blocks: [
        { kind: 'user', body: USER_ASK },
        { kind: 'note', agent: 'Coder', status: 'done', body: 'files: [patch] src/auth/token.ts:42-48' },
        { kind: 'diff' },
        { kind: 'terminal', command: 'pytest tests/auth.test.ts -q', result: 'exit=0 · 12 passed' },
        { kind: 'done', body: 'Hepsi bitti. Pipeline tamam · checkpoint + state.json atomik yazıldı' },
      ],
    },
  ],
};

/** Kullanıcının görevini, seçili modun adımlarındaki kullanıcı bloğuna işler. */
function buildSteps(mode: DemoMode, task: string): DemoStep[] {
  return DEMOS[mode].map((step) => ({
    states: { ...step.states },
    blocks: step.blocks.map((block) => (block.kind === 'user' ? { ...block, body: task } : block)),
  }));
}

/* ------------------------------------------------------------------ */
/*  Demo penceresi                                                     */
/* ------------------------------------------------------------------ */

export default function DemoWindow() {
  const reduceMotion = useReducedMotion();
  const [mode, setMode] = useState<DemoMode>('multi');
  const [customTask, setCustomTask] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(!reduceMotion);
  const [approval, setApproval] = useState<DiffApproval>('pending');
  const [rolledBack, setRolledBack] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const steps = useMemo(() => buildSteps(mode, customTask ?? USER_ASK), [mode, customTask]);
  const currentIndex = Math.min(step, steps.length - 1);
  const current = steps[currentIndex];
  const atEnd = currentIndex >= steps.length - 1;
  const finished = Boolean(customTask && atEnd && !playing);

  useEffect(() => { setPlaying(!reduceMotion); }, [reduceMotion]);

  /* Otomatik oynatma: önceden yazılmış demo döngü kurar;
     kullanıcının kendi görevi son adımda durur ve "Hepsi bitti." kartı kalır. */
  useEffect(() => {
    if (!playing) return;
    if (customTask && atEnd) { setPlaying(false); return; }
    const timer = window.setInterval(() => {
      setStep(currentIndex >= steps.length - 1 ? 0 : currentIndex + 1);
    }, 2600);
    return () => window.clearInterval(timer);
  }, [playing, customTask, currentIndex, atEnd, steps.length]);

  const resetFlow = () => { setStep(0); setApproval('pending'); setRolledBack(false); };

  const selectMode = (next: DemoMode) => {
    setMode(next);
    resetFlow();
  };

  const submitTask = (event: React.FormEvent) => {
    event.preventDefault();
    const task = input.trim().replace(/\s+/g, ' ').slice(0, 120);
    if (!task) return;
    setCustomTask(task);
    setInput('');
    resetFlow();
    setPlaying(true);
  };

  const resetDemo = () => {
    setCustomTask(null);
    setInput('');
    resetFlow();
    setPlaying(!reduceMotion);
  };

  const togglePlay = () => {
    if (!playing && customTask && atEnd) { setStep(0); setPlaying(true); return; }
    setPlaying((v) => !v);
  };

  const onTilt = (event: React.MouseEvent<HTMLDivElement>) => {
    if (reduceMotion) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width - 0.5;
    const py = (event.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: -py * 5, y: px * 7 });
  };

  /* Onay/geri-al kararını sonraki bloklara tutarlı yansıt:
     patch reddedildiyse test "geçti" sayılmaz, bitiş kartı da "Hepsi bitti." olmaz. */
  const effectiveBlocks: DemoBlock[] = current.blocks.map((block) => {
    if (approval === 'rejected' && block.kind === 'terminal') {
      return { ...block, result: 'atlandı · patch onaylanmadı' };
    }
    if (approval === 'rejected' && block.kind === 'done') {
      return { kind: 'note', agent: 'Sistem', status: 'blocked', body: 'Hepsi bitmedi: patch reddedildi, değişiklik uygulanmadı.' };
    }
    if (rolledBack && block.kind === 'terminal') {
      return { ...block, result: 'exit=0 · patch sonra geri alındı' };
    }
    if (rolledBack && block.kind === 'done') {
      return { ...block, body: 'Hepsi bitti. Patch geri alındı; checkpoint önceki durumunda.' };
    }
    return block;
  });

  return (
    <div
      className="demo-window" id="demo"
      onMouseMove={onTilt}
      onMouseLeave={() => setTilt({ x: 0, y: 0 })}
      style={{
        transform: `perspective(1200px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
        transition: 'transform 0.18s ease-out',
      }}
    >
      <div className="demo-topbar">
        <span className="demo-brand">&gt;_ Coderlost</span>
        <span className="demo-model"><Zap size={13} /> arena-auto</span>
        <span className="live-dot" />
      </div>

      <div className="demo-body">
        <aside className="demo-agents" aria-label="Ajan durumu">
          <header>Ajanlar</header>
          {AGENTS.map((agent) => {
            const state = current.states[agent.id];
            return (
              <div className={`agent-row state-${state}`} key={agent.id}>
                <span className="agent-state">
                  {state === 'done' ? <Check size={12} /> : state === 'active' ? <span className="spinner" /> : <span className="idle-dot" />}
                </span>
                <span className="agent-meta">
                  <strong>{agent.name}</strong>
                  <code>{agent.file}</code>
                </span>
                {state === 'active' && <span className="agent-wave" aria-hidden="true"><i /><i /><i /></span>}
              </div>
            );
          })}
        </aside>

        <div className="demo-main">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${mode}|${customTask ?? 'demo'}|${currentIndex}`}
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.3 }}
            >
              {effectiveBlocks.map((block, i) => (
                <DemoBlockView
                  key={i}
                  block={block}
                  approval={approval}
                  rolledBack={rolledBack}
                  onApprove={() => { setApproval('approved'); setRolledBack(false); }}
                  onReject={() => { setApproval('rejected'); setRolledBack(false); }}
                  onToggleRollback={() => setRolledBack((v) => !v)}
                  onResetApproval={() => { setApproval('pending'); setRolledBack(false); }}
                />
              ))}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <div className="demo-progress" aria-hidden="true">
        {steps.map((_, i) => (
          <span
            key={i}
            className={`seg ${i < currentIndex || (finished && i === currentIndex) ? 'done' : ''} ${i === currentIndex && !finished ? 'active' : ''}`}
          >
            <i style={i === currentIndex ? { animationPlayState: playing ? 'running' : 'paused' } : undefined} />
          </span>
        ))}
      </div>

      <div className="demo-foot">
        <form className="demo-prompt" onSubmit={submitTask}>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={120}
            placeholder="Bir görev yaz, çalıştır…"
            aria-label="Demo görevi"
          />
          <button
            type="submit"
            className="demo-send-btn"
            disabled={!input.trim()}
            aria-label="Görevi çalıştır"
          >
            <ArrowUp size={16} />
          </button>
        </form>

        <div className="demo-controls">
          <div className="mode-switch" role="group" aria-label="Demo kipi">
            <button type="button" className={mode === 'single' ? 'active' : ''} onClick={() => selectMode('single')} aria-pressed={mode === 'single'}>Single</button>
            <button type="button" className={mode === 'multi' ? 'active' : ''} onClick={() => selectMode('multi')} aria-pressed={mode === 'multi'}>Multi</button>
          </div>

          <div className="demo-dots" role="group" aria-label="Demo adımı">
            {steps.map((_, i) => (
              <button
                type="button" key={i}
                className={`demo-dot ${i === currentIndex ? 'active' : ''}`}
                onClick={() => setStep(i)}
                aria-label={`${i + 1}. adım`}
              />
            ))}
          </div>

          <button
            type="button" className="play-btn"
            onClick={togglePlay}
            aria-label={playing ? 'Demoyu duraklat' : 'Demoyu oynat'}
          >
            {playing ? <Pause size={14} /> : <Play size={14} />}
          </button>

          <span className="demo-foot-label">
            {customTask ? 'Senin görevin' : mode === 'single' ? 'Coder' : 'Pipeline · 4 ajan'}
          </span>

          {customTask && (
            <button type="button" className="demo-reset" onClick={resetDemo}>
              <RotateCcw size={13} /> Demo senaryosu
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function DemoBlockView({
  block, approval, rolledBack, onApprove, onReject, onToggleRollback, onResetApproval,
}: {
  block: DemoBlock;
  approval: DiffApproval;
  rolledBack: boolean;
  onApprove: () => void;
  onReject: () => void;
  onToggleRollback: () => void;
  onResetApproval: () => void;
}) {
  if (block.kind === 'user') {
    return (
      <div className="demo-block block-user">
        <span>sen</span>
        <p>{block.body}</p>
      </div>
    );
  }
  if (block.kind === 'note') {
    return (
      <div className="demo-block block-note">
        <span>{block.agent}</span>
        <code>status: {block.status}</code>
        <p>{block.body}</p>
      </div>
    );
  }
  if (block.kind === 'diff') {
    const badgeText = rolledBack ? 'geri alındı' : approval === 'approved' ? 'onaylandı · uygulandı' : approval === 'rejected' ? 'reddedildi' : 'onay bekliyor';
    const badgeClass = rolledBack ? 'db-rolled' : `db-${approval}`;
    return (
      <div className={`demo-block block-diff ${approval === 'rejected' ? 'is-rejected' : ''} ${rolledBack ? 'is-rolled' : ''}`}>
        <header>
          <FileDiff size={13} /> src/auth/token.ts
          <span className={`diff-badge ${badgeClass}`}>{badgeText}</span>
        </header>
        <pre>
          <span className="diff-ctx">@@ -42,7 +42,7 @@</span>{'\n'}
          <span className="diff-del">- const ttl = 60</span>{'\n'}
          <span className="diff-add">+ const ttl = 60 * 60</span>{'\n'}
          <span className="diff-ctx">  return sign(payload, ttl)</span>
        </pre>
        <div className="diff-actions">
          {approval === 'pending' && (
            <>
              <button type="button" className="diff-btn diff-approve" onClick={onApprove}><Check size={13} /> Onayla</button>
              <button type="button" className="diff-btn diff-reject" onClick={onReject}><X size={13} /> Reddet</button>
            </>
          )}
          {approval === 'approved' && !rolledBack && (
            <>
              <span className="diff-note">Patch uygulandı.</span>
              <button type="button" className="diff-btn diff-rollback" onClick={onToggleRollback}><RotateCcw size={13} /> Geri al</button>
            </>
          )}
          {approval === 'approved' && rolledBack && (
            <>
              <span className="diff-note">Patch geri alındı.</span>
              <button type="button" className="diff-btn diff-approve" onClick={onToggleRollback}><Check size={13} /> Yeniden uygula</button>
            </>
          )}
          {approval === 'rejected' && (
            <>
              <span className="diff-note">Patch uygulanmadı.</span>
              <button type="button" className="diff-btn diff-rollback" onClick={onResetApproval}><RotateCcw size={13} /> Kararı sıfırla</button>
            </>
          )}
        </div>
      </div>
    );
  }
  if (block.kind === 'terminal') {
    return (
      <div className="demo-block block-terminal">
        <code><Terminal size={13} /> {block.command}</code>
        <strong>{block.result}</strong>
      </div>
    );
  }
  return (
    <div className="demo-block block-done" role="status">
      <CheckCircle2 size={16} />
      <p>{block.body}</p>
    </div>
  );
}
