import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, RefreshCw, Settings, X } from 'lucide-react';
import { api, initializeApi, openEventStream } from './api';
import type { BridgeEvent, LogItem, RunMode, SessionRecord, Snapshot, StatusNote, UISettings, WorkspaceEntry } from './types';
import WorkspaceSidebar from './components/WorkspaceSidebar';
import PromptBar from './components/PromptBar';
import Inspector from './components/Inspector';
import ChatView, { type ChatItem } from './components/ChatView';
import SettingsPanel from './components/SettingsPanel';
import { Spinner } from './components/ui';

type Toast = { id: number; text: string; error?: boolean };

export default function App() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [fatal, setFatal] = useState('');
  const [tree, setTree] = useState<WorkspaceEntry[]>([]);
  const [notes, setNotes] = useState<Record<string, StatusNote>>({});
  const [logs, setLogs] = useState<LogItem[]>([]);
  const [items, setItems] = useState<ChatItem[]>([]);
  const [task, setTask] = useState('');
  const [agentMode, setAgentMode] = useState<'single' | 'multi'>('single');
  const [selectedAgent, setSelectedAgent] = useState('coder');
  const [selectedAgents, setSelectedAgents] = useState<string[]>(['coder']);
  const [mode, setMode] = useState<RunMode>('fast');
  const [selectedModel, setSelectedModel] = useState(() => { try { return localStorage.getItem('coderlost.selectedModel') || ''; } catch { return ''; } });
  const [activeSession, setActiveSession] = useState('live');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const logId = useRef(0);
  const chatId = useRef(0);
  const toastId = useRef(0);
  const historyRef = useRef(false);
  const configured = useRef(false);
  const activeModel = useRef('model');

  const notify = useCallback((text: string, error = false) => {
    const id = ++toastId.current;
    setToasts((current) => [...current.slice(-2), { id, text, error }]);
    window.setTimeout(() => setToasts((current) => current.filter((item) => item.id !== id)), 3800);
  }, []);
  const addLog = useCallback((kind: string, text: string, at = Date.now() / 1000) => {
    setLogs((current) => [...current.slice(-399), { id: ++logId.current, kind, text, at }]);
  }, []);
  const addChat = useCallback((kind: ChatItem['kind'], title: string, text: string, status?: string) => {
    if (historyRef.current) return;
    setItems((current) => [...current, { id: `chat-${++chatId.current}`, kind, title, text, status, at: Date.now() / 1000 }]);
  }, []);
  const refresh = useCallback(async () => {
    try {
      const next = await api.state();
      setSnapshot(next); setConnected(true); setFatal('');
      return next;
    } catch (error) {
      setConnected(false); setFatal(error instanceof Error ? error.message : 'Core bağlantısı yok.');
      throw error;
    }
  }, []);
  const refreshTree = useCallback(async () => {
    try { const result = await api.workspaceTree(); setTree(result.entries); } catch { setTree([]); }
  }, []);

  const handleEvent = useCallback((event: BridgeEvent) => {
    if (event.type === 'snapshot') setSnapshot(event.snapshot);
    if (event.type === 'log') addLog(event.kind, event.text, event.at);
    if (event.type === 'active') {
      activeModel.current = event.model;
      setSnapshot((current) => current ? { ...current, active_credential: event.credential, state: { ...current.state, active_model: event.model } } : current);
    }
    if (event.type === 'token') {
      if (historyRef.current) return;
      setItems((current) => {
        const last = current.at(-1);
        if (last?.kind === 'stream') return [...current.slice(0, -1), { ...last, text: last.text + event.text }];
        return [...current, { id: `chat-${++chatId.current}`, kind: 'stream', title: activeModel.current, text: event.text, at: Date.now() / 1000 }];
      });
    }
    if (event.type === 'note') {
      const note = event.note;
      activeModel.current = note.model || activeModel.current;
      setNotes((current) => ({ ...current, [note.agent_id]: note }));
      setSnapshot((current) => current ? { ...current, state: { ...current.state, current_agent: note.agent_name, active_model: note.model, next_step: note.sonraki_adim } } : current);
      addChat('agent', note.agent_name, note.mesaj || note.hata || note.sonraki_adim, note.durum);
    }
    if (event.type === 'approval') setSnapshot((current) => current ? { ...current, approvals: [...current.approvals.filter((item) => item.id !== event.approval.id), event.approval] } : current);
    if (event.type === 'approval_closed') setSnapshot((current) => current ? { ...current, approvals: current.approvals.filter((item) => item.id !== event.id) } : current);
    if (event.type === 'run_started') setSnapshot((current) => current ? { ...current, running: true, last_result: null } : current);
    if (event.type === 'done') {
      const result = event.result;
      setSnapshot((current) => current ? { ...current, running: false, active_credential: '', last_result: result } : current);
      addLog(result.ok ? 'success' : 'error', result.report);
      if (event.run_config?.agent_mode === 'multi') {
        addChat('done', result.ok ? 'Hepsi bitti.' : 'Hata', result.ok ? 'Hepsi bitti.' : result.report, result.ok ? 'done' : 'error');
        void window.kabukDesktop?.notify({ title: result.ok ? 'Hepsi bitti.' : 'Ajan hatası', body: result.ok ? 'Hepsi bitti.' : result.report.slice(0, 180) });
      } else addChat('result', result.ok ? 'tamam' : 'hata', result.report, result.ok ? 'done' : 'error');
      void refresh().catch(() => undefined);
    }
  }, [addChat, addLog, refresh]);

  useEffect(() => {
    let mounted = true;
    let cleanup: () => void = () => undefined;
    initializeApi().then(() => {
      if (!mounted) return;
      cleanup = openEventStream(handleEvent, setConnected);
      void refresh(); void refreshTree();
    }).catch((error) => { if (mounted) setFatal(error instanceof Error ? error.message : 'Electron köprüsü yok.'); });
    const timer = window.setInterval(() => { if (mounted) void refresh().catch(() => undefined); }, 1000);
    return () => { mounted = false; cleanup(); window.clearInterval(timer); };
  }, [handleEvent, refresh, refreshTree]);

  useEffect(() => {
    if (!snapshot || configured.current) return;
    configured.current = true;
    const settings = snapshot.ui_settings;
    setAgentMode(settings.startup_mode);
    const defaultAgent = snapshot.agents.some((agent) => agent.id === settings.default_agent_id && agent.enabled) ? settings.default_agent_id : snapshot.agents.find((agent) => agent.enabled)?.id || 'coder';
    setSelectedAgent(defaultAgent); setSelectedAgents([defaultAgent]); setMode('fast');
  }, [snapshot]);
  useEffect(() => { document.documentElement.dataset.theme = snapshot?.ui_settings.theme || 'graphite'; }, [snapshot?.ui_settings.theme]);
  useEffect(() => { try { localStorage.setItem('coderlost.selectedModel', selectedModel); } catch { /* yok say */ } }, [selectedModel]);
  useEffect(() => {
    if (!selectedModel || !snapshot) return;
    const cut = selectedModel.indexOf('::');
    if (cut < 0) { setSelectedModel(''); return; }
    const providerId = selectedModel.slice(0, cut);
    const model = selectedModel.slice(cut + 2);
    const exists = snapshot.providers.some((provider) => provider.id === providerId && provider.credentials.some((credential) => credential.enabled && credential.model === model));
    if (!exists) setSelectedModel('');
  }, [selectedModel, snapshot]);

  const loadSession = async (id: string) => {
    try {
      const record: SessionRecord = await api.session(id);
      historyRef.current = true; setActiveSession(id);
      const nextItems: ChatItem[] = [{ id: `chat-${++chatId.current}`, kind: 'user', title: 'sen', text: record.task, at: record.created_at }];
      record.notes.forEach((note) => nextItems.push({ id: `chat-${++chatId.current}`, kind: 'agent', title: note.agent_name, text: note.mesaj || note.hata || note.sonraki_adim, status: note.durum, at: note.created_at || record.updated_at }));
      if (record.result) nextItems.push({ id: `chat-${++chatId.current}`, kind: record.config.agent_mode === 'multi' && record.result.ok ? 'done' : 'result', title: record.config.agent_mode === 'multi' && record.result.ok ? 'Hepsi bitti.' : record.result.ok ? 'tamam' : 'hata', text: record.config.agent_mode === 'multi' && record.result.ok ? 'Hepsi bitti.' : record.result.report, status: record.result.ok ? 'done' : 'error', at: record.result.at });
      setItems(nextItems);
      setSnapshot((current) => current ? { ...current, last_result: record.result } : current);
      setNotes(Object.fromEntries(record.notes.map((note) => [note.agent_id, note])));
      setLogs(record.logs.map((log) => ({ id: ++logId.current, kind: log.kind, text: log.text, at: log.at })));
    } catch (error) { notify(error instanceof Error ? error.message : 'Session açılamadı.', true); }
  };

  const start = async () => {
    if (!task.trim() || !snapshot) return;
    const agentIds = agentMode === 'single' ? [selectedAgent] : selectedAgents;
    if (!agentIds.length) return;
    historyRef.current = false;
    setItems([{ id: `chat-${++chatId.current}`, kind: 'user', title: 'sen', text: task.trim(), at: Date.now() / 1000 }]);
    setLogs([]); setNotes({}); setActiveSession('live');
    try {
      const cut = selectedModel.indexOf('::');
      const selection = cut > 0 ? { providerId: selectedModel.slice(0, cut), model: selectedModel.slice(cut + 2) } : undefined;
      await api.run(task.trim(), agentMode === 'single' ? 'fast' : mode, '', agentMode, agentIds, selection);
      const next = await refresh();
      if (next) setActiveSession(next.current_session_id);
      setTask('');
    } catch (error) { notify(error instanceof Error ? error.message : 'Başlatılamadı.', true); }
  };
  const stop = async () => { try { await api.stop(); } catch (error) { notify(error instanceof Error ? error.message : 'Durdurulamadı.', true); } };
  const enableAuto = async () => {
    try { const result = await api.enableAuto(); await refresh(); notify(`arena-auto · ${result.count}`); }
    catch (error) { notify(error instanceof Error ? error.message : 'arena-auto hatası', true); }
  };
  const approval = async (id: string, approved: boolean) => {
    try { await api.approval(id, approved); setSnapshot((current) => current ? { ...current, approvals: current.approvals.filter((item) => item.id !== id) } : current); }
    catch (error) { notify(error instanceof Error ? error.message : 'Onay hatası', true); }
  };
  const checkpoint = async () => { try { const result = await api.createCheckpoint(); await refresh(); notify(result.id); } catch (error) { notify(error instanceof Error ? error.message : 'Checkpoint hatası', true); } };
  const rollback = async () => {
    const id = snapshot?.checkpoints[0]?.id;
    if (!id) return;
    try { await api.rollback(id); await refresh(); notify('Geri alındı'); } catch (error) { notify(error instanceof Error ? error.message : 'Rollback hatası', true); }
  };
  const settingsSaved = (settings: UISettings) => {
    setSnapshot((current) => current ? { ...current, ui_settings: settings, workspace: settings.workspace } : current);
    setAgentMode(settings.startup_mode);
    setSelectedAgent(settings.default_agent_id);
    setSelectedAgents((current) => current.length ? current : [settings.default_agent_id]);
    void refreshTree(); notify('Kaydedildi');
  };
  const selectAgent = (id: string) => { setSelectedAgent(id); setSelectedAgents([id]); };
  const changeAgentMode = (value: 'single' | 'multi') => {
    setAgentMode(value);
    if (value === 'single') setSelectedAgents([selectedAgent]);
    else if (selectedAgents.length <= 1) setSelectedAgents(snapshot?.agents.filter((agent) => agent.enabled).slice(0, 4).map((agent) => agent.id) || [selectedAgent]);
  };

  const selectedModelName = selectedModel.includes('::') ? selectedModel.slice(selectedModel.indexOf('::') + 2) : '';
  if (fatal && !snapshot) return (
    <div className="fatal-screen">
      <div className="fatal-mark"><AlertCircle size={22} /></div>
      <h1>Core bağlantısı yok</h1>
      <p>Electron köprüsü bulunamadı. Uygulamayı start scriptiyle açın.</p>
      <code>{fatal}</code>
      <button type="button" className="btn" onClick={() => void refresh().catch((error) => setFatal(error.message))}>
        <RefreshCw size={13} />Yeniden dene
      </button>
    </div>
  );

  return (
    <div className="shell">
      {snapshot ? (
        <>
          <WorkspaceSidebar
            snapshot={snapshot}
            tree={tree}
            activeSession={activeSession}
            onSession={(id: string) => void loadSession(id)}
            onSettings={() => setSettingsOpen(true)}
          />
          <section className="stage">
            <header className="stagebar">
              <span className={`status-dot ${snapshot.running ? 'running' : 'ready'}`} />
              <span className="stage-title">{snapshot.state.current_agent || 'Coderlost'}</span>
              <span className="stage-model">{snapshot.state.active_model || selectedModelName || 'arena-auto'}</span>
              <span className="stage-right">
                <span className={`conn ${connected ? 'online' : 'offline'}`}>
                  <span className="conn-dot" />{connected ? 'bağlı' : 'bağlantı yok'}
                </span>
                <button type="button" className="icon-btn" onClick={() => setSettingsOpen(true)} aria-label="Ayarlar">
                  <Settings size={15} />
                </button>
              </span>
            </header>
            <ChatView
              items={items}
              approval={snapshot.approvals[0]}
              onApproval={(id: string, approved: boolean) => void approval(id, approved)}
              result={snapshot.last_result}
              onRollback={() => void rollback()}
              onSuggest={setTask}
            />
            <PromptBar
              snapshot={snapshot}
              task={task}
              agentMode={agentMode}
              selectedAgent={selectedAgent}
              selectedAgents={selectedAgents}
              mode={mode}
              selectedModel={selectedModel}
              onTask={setTask}
              onAgentMode={changeAgentMode}
              onAgent={selectAgent}
              onAgents={setSelectedAgents}
              onMode={setMode}
              onModel={setSelectedModel}
              onStart={() => void start()}
              onStop={() => void stop()}
              onAuto={() => void enableAuto()}
            />
          </section>
          <Inspector
            snapshot={snapshot}
            notes={notes}
            logs={logs}
            onCheckpoint={() => void checkpoint()}
            onRollback={() => void rollback()}
          />
        </>
      ) : (
        <div className="loading-screen"><Spinner size={22} /></div>
      )}

      <AnimatePresence>
        {settingsOpen && snapshot && (
          <SettingsPanel
            snapshot={snapshot}
            onClose={() => setSettingsOpen(false)}
            onSaved={settingsSaved}
            onError={(message: string) => notify(message, true)}
          />
        )}
      </AnimatePresence>

      <div className="toast-stack">
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.button
              type="button"
              key={toast.id}
              className={toast.error ? 'toast error' : 'toast'}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              onClick={() => setToasts((current) => current.filter((item) => item.id !== toast.id))}
            >
              {toast.error ? <AlertCircle size={12} /> : <CheckCircle2 size={12} />}
              {toast.text}
              <X size={10} />
            </motion.button>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
