export type Permission = 'file' | 'terminal' | 'search' | 'test';
export type RunMode = 'fast' | 'pipeline' | 'handoff';

export type Agent = {
  id: string;
  name: string;
  role: string;
  provider_id: string;
  model: string;
  system_prompt: string;
  permissions: Permission[];
  enabled: boolean;
  condition: 'always' | 'on_error' | 'on_success';
  max_retries: number;
};

export type Credential = {
  id: string;
  model: string;
  enabled: boolean;
  cooldown_until: number;
  waiting: number;
  last_error: string;
  requests: number;
  api_key_configured: boolean;
};

export type Provider = {
  id: string;
  name: string;
  kind: 'openai' | 'anthropic';
  base_url: string;
  enabled: boolean;
  offline: boolean;
  credentials: Credential[];
};

export type StatusNote = {
  agent_id: string;
  agent_name: string;
  durum: string;
  komut: string;
  hata: string;
  dosya: Array<{ action?: string; path?: string }>;
  sonraki_adim: string;
  mesaj: string;
  arama: string;
  attempt: number;
  provider_id: string;
  model: string;
  created_at: number;
};

export type Checkpoint = {
  id: string;
  label: string;
  created_at: number;
  git?: boolean;
};

export type Approval = {
  id: string;
  kind: 'command' | 'file';
  created_at: number;
  data: {
    agent?: string;
    command?: string;
    action?: string;
    path?: string;
    workspace?: string;
    dangerous?: boolean;
    outside_workspace?: boolean;
    test?: boolean;
    content_preview?: string;
    current_content?: string;
    diff?: string;
  };
};

export type RunResult = {
  ok: boolean;
  report: string;
  handoff_path: string;
  at: number;
};

export type SessionSummary = {
  id: string;
  task: string;
  status: string;
  updated_at: number;
  config: { agent_mode: 'single' | 'multi'; agent_ids: string[]; mode: RunMode; provider_id?: string; model?: string };
  result: RunResult | null;
};

export type SessionRecord = SessionSummary & {
  created_at: number;
  logs: Array<{ kind: string; text: string; at: number }>;
  notes: StatusNote[];
};

export type WorkspaceEntry = { name: string; path: string; type: 'dir' | 'file'; depth: number };

export type UISettings = {
  workspace: string;
  theme: 'graphite' | 'midnight';
  startup_mode: 'single' | 'multi';
  arena_auto_default: boolean;
  default_agent_id: string;
  fallback_provider: string;
  max_retries: number;
  note_limit: number;
  context_budget: number;
  handoff_path: string;
  auto_port: boolean;
  max_rounds: number;
  max_wait: number;
  git_diff_priority: boolean;
};

export type Snapshot = {
  running: boolean;
  active_credential: string;
  last_result: RunResult | null;
  agents: Agent[];
  providers: Provider[];
  handoff: string;
  state: {
    task?: string;
    status?: string;
    mode?: RunMode;
    current_agent?: string;
    active_model?: string;
    next_step?: string;
    open_errors?: Array<{ text: string; at: number }>;
    changed_files?: string[];
    token_usage?: {
      prompt: number;
      completion: number;
      total: number;
      cost_usd: number;
      cost_reported: boolean;
    };
  };
  checkpoints: Checkpoint[];
  approvals: Approval[];
  config_path: string;
  workspace: string;
  sessions: SessionSummary[];
  current_session_id: string;
  run_config: { agent_mode: 'single' | 'multi'; agent_ids: string[]; mode: RunMode; provider_id?: string; model?: string };
  ui_settings: UISettings;
};

export type LogItem = {
  id: number;
  kind: string;
  text: string;
  at: number;
};

export type BridgeEvent =
  | { type: 'snapshot'; snapshot: Snapshot }
  | { type: 'log'; kind: string; text: string; at?: number }
  | { type: 'token'; text: string }
  | { type: 'note'; note: StatusNote }
  | { type: 'approval'; approval: Approval }
  | { type: 'approval_closed'; id: string; approved: boolean }
  | { type: 'active'; credential: string; model: string }
  | { type: 'run_started'; mode: RunMode }
  | { type: 'done'; result: RunResult; run_config?: Snapshot['run_config'] };

export type AgentPayload = Omit<Agent, 'id'>;
