import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUp, Check, ChevronDown, Cpu, Play, Square, Users, Zap } from 'lucide-react';
import type { RunMode, Snapshot } from '../types';

type Props = {
  snapshot: Snapshot;
  task: string;
  agentMode: 'single' | 'multi';
  selectedAgent: string;
  selectedAgents: string[];
  mode: RunMode;
  selectedModel: string;
  onTask: (value: string) => void;
  onModel: (key: string) => void;
  onAgentMode: (value: 'single' | 'multi') => void;
  onAgent: (id: string) => void;
  onAgents: (ids: string[]) => void;
  onMode: (mode: RunMode) => void;
  onStart: () => void;
  onStop: () => void;
  onAuto: () => void;
};

export default function PromptBar(props: Props) {
  const { snapshot, task, agentMode, selectedAgent, selectedAgents, mode } = props;
  const [agentsOpen, setAgentsOpen] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const usage = snapshot.state.token_usage;
  const enabledAgents = snapshot.agents.filter((agent) => agent.enabled);
  useEffect(() => {
    if (!textarea.current) return;
    textarea.current.style.height = '0px';
    textarea.current.style.height = `${Math.min(180, Math.max(54, textarea.current.scrollHeight))}px`;
  }, [task]);
  const toggleAgent = (id: string) => {
    props.onAgents(selectedAgents.includes(id) ? selectedAgents.filter((item) => item !== id) : [...selectedAgents, id]);
  };
  return <div className="prompt-area">
    <AnimatePresence>{agentsOpen && agentMode === 'multi' && <motion.div className="agent-popover" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }}>{enabledAgents.map((agent) => <button type="button" key={agent.id} onClick={() => toggleAgent(agent.id)}><span className={`check-box ${selectedAgents.includes(agent.id) ? 'checked' : ''}`}>{selectedAgents.includes(agent.id) && <Check size={10} />}</span><span>{agent.name}</span><small>{agent.role}</small></button>)}</motion.div>}</AnimatePresence>
    <div className="prompt-box">
      <textarea ref={textarea} value={task} onChange={(event) => props.onTask(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); if (task.trim()) props.onStart(); } }} placeholder="Bir görev yazın — Enter çalıştırır" rows={1} />
      <div className="prompt-toolbar">
        <div className="agent-mode-toggle"><button type="button" className={agentMode === 'single' ? 'active' : ''} onClick={() => props.onAgentMode('single')}>Single</button><button type="button" className={agentMode === 'multi' ? 'active' : ''} onClick={() => props.onAgentMode('multi')}>Multi</button></div>
        {agentMode === 'single' ? <label className="prompt-select"><select value={selectedAgent} onChange={(event) => props.onAgent(event.target.value)}>{enabledAgents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}</select><ChevronDown size={11} /></label> : <><button type="button" className="prompt-tool" onClick={() => setAgentsOpen(!agentsOpen)}><Users size={12} />{selectedAgents.length}<ChevronDown size={10} /></button><label className="prompt-select"><select value={mode} onChange={(event) => props.onMode(event.target.value as RunMode)}><option value="fast">Fast</option><option value="pipeline">Pipeline</option><option value="handoff">Handoff</option></select><ChevronDown size={11} /></label></>}
        <label className="prompt-select model-select" title="Çalıştırma modeli — boş bırakırsanız havuz otomatik döndürür">
          <Cpu size={11} />
          <select aria-label="Çalıştırma modeli" value={props.selectedModel} disabled={snapshot.running} onChange={(event) => props.onModel(event.target.value)}>
            <option value="">model: otomatik</option>
            {snapshot.providers.map((provider) => {
              const models = Array.from(new Set(provider.credentials.filter((credential) => credential.enabled && credential.model).map((credential) => credential.model)));
              return models.length ? <optgroup key={provider.id} label={provider.name}>{models.map((model) => <option key={`${provider.id}::${model}`} value={`${provider.id}::${model}`}>{model}</option>)}</optgroup> : null;
            })}
          </select>
          <ChevronDown size={11} />
        </label>
        <button type="button" className="prompt-tool auto" onClick={props.onAuto} disabled={snapshot.running}><Zap size={12} />arena-auto</button>
        <span className="prompt-usage">{(usage?.total || 0).toLocaleString('tr-TR')}t{usage?.cost_reported && <span> · ${usage.cost_usd.toFixed(4)}</span>}</span>
        {snapshot.running ? <button type="button" className="prompt-send stop" onClick={props.onStop} title="Durdur"><Square size={13} fill="currentColor" /></button> : <button type="button" className="prompt-send" disabled={!task.trim() || !selectedAgents.length} onClick={props.onStart} title="Çalıştır">{agentMode === 'multi' ? <Play size={14} /> : <ArrowUp size={16} />}</button>}
      </div>
      <div className="prompt-hints"><span><kbd>Enter</kbd> çalıştır</span><span><kbd>Shift+↵</kbd> yeni satır</span><span><kbd>model</kbd> havuzdan seç</span><span className="prompt-hints-right">coderlost</span></div>
    </div>
  </div>;
}
