import type { ProviderId, WorkMode } from '../providers';
import type { TokenUsage } from '../types';

export type RunStatus = 'queued' | 'planning' | 'running' | 'reviewing' | 'waiting_approval' | 'synthesizing' | 'completed' | 'failed' | 'stopped';
export type StepStatus = 'pending' | 'running' | 'done' | 'failed' | 'skipped';

export type HandoffRecord = {
  id: string;
  from: ProviderId;
  fromModel: string;
  to: ProviderId;
  toModel: string;
  reason: string;
  note: string;
  partialOutput?: string;
  createdAt: number;
};

export type AttemptRecord = {
  providerId: ProviderId;
  model: string;
  status: 'started' | 'success' | 'failed';
  detail?: string;
  at: number;
};

export type SourceRecord = {
  title: string;
  url: string;
  content: string;
  score?: number;
  publishedDate?: string;
};

export type ToolLog = {
  id: string;
  type: 'research' | 'command';
  label: string;
  status: 'running' | 'done' | 'error' | 'skipped';
  detail?: string;
  output?: string;
  command?: string;
  exitCode?: number;
  durationMs?: number;
  sources?: SourceRecord[];
  isTest?: boolean;
  createdAt: number;
};

export type PlanStep = {
  id: string;
  title: string;
  description: string;
  status: StepStatus;
  output?: string;
  providerId?: ProviderId;
  model?: string;
};

export type RunEvent = {
  id: string;
  type: 'info' | 'model' | 'tool' | 'review' | 'handoff' | 'error' | 'success';
  label: string;
  detail?: string;
  createdAt: number;
};

export type ReviewRecord = {
  id: string;
  round: number;
  providerId: ProviderId;
  model: string;
  score?: number;
  approved: boolean;
  issues: string[];
  raw: string;
  createdAt: number;
};

export type PendingCommand = {
  id: string;
  command: string;
  reason: string;
};

export type CouncilCandidate = {
  id: string;
  providerId: ProviderId;
  model: string;
  content: string;
  status: 'running' | 'done' | 'error';
  error?: string;
  usage?: TokenUsage;
};

export type CouncilMessage = {
  id: string;
  round: number;
  from: ProviderId;
  fromModel: string;
  to: ProviderId | 'all';
  content: string;
};

export type CouncilResult = {
  candidates: CouncilCandidate[];
  messages: CouncilMessage[];
  rounds: number;
  synthesizer?: ProviderId;
  synthesizerModel?: string;
};

export type AgentRun = {
  id: string;
  conversationId: string;
  assistantId: string;
  mode: WorkMode;
  task: string;
  status: RunStatus;
  createdAt: number;
  updatedAt: number;
  plan: PlanStep[];
  events: RunEvent[];
  handoffs: HandoffRecord[];
  attempts: AttemptRecord[];
  tools: ToolLog[];
  reviews: ReviewRecord[];
  pendingCommand?: PendingCommand;
  council?: CouncilResult;
  error?: string;
  finalProvider?: ProviderId;
  finalModel?: string;
};

export type RunChange = (run: AgentRun) => void;

export type ResilientResult = {
  content: string;
  providerId: ProviderId;
  model: string;
  usage?: TokenUsage;
  finishReason?: string;
  handoffs: HandoffRecord[];
  attempts: AttemptRecord[];
};
