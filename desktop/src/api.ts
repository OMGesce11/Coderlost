import type { AgentPayload, BridgeEvent, Provider, RunMode, SessionRecord, Snapshot, UISettings, WorkspaceEntry } from './types';

type Bootstrap = { apiUrl: string; token: string; platform: string };

declare global {
  interface Window {
    kabukDesktop?: {
      bootstrap: () => Promise<Bootstrap>;
      openExternal: (url: string) => Promise<void>;
      restart: () => Promise<void>;
      close: () => Promise<void>;
      notify: (payload: { title: string; body: string }) => Promise<void>;
    };
  }
}

let bootstrap: Bootstrap | null = null;

export async function initializeApi() {
  if (bootstrap) return bootstrap;
  if (!window.kabukDesktop) throw new Error('Electron köprüsü bulunamadı. Arayüzü start scriptiyle açın.');
  bootstrap = await window.kabukDesktop.bootstrap();
  return bootstrap;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!bootstrap) await initializeApi();
  const response = await fetch(`${bootstrap!.apiUrl}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-KABUK-TOKEN': bootstrap!.token,
      ...(init.headers || {}),
    },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.detail || `Köprü isteği başarısız (HTTP ${response.status}).`);
  }
  return response.json() as Promise<T>;
}

export const api = {
  state: () => request<Snapshot>('/api/state'),
  run: (task: string, mode: RunMode, resumeId: string, agentMode: 'single' | 'multi', agentIds: string[], selection?: { providerId: string; model: string }) => request<{ ok: boolean }>('/api/run', { method: 'POST', body: JSON.stringify({ task, mode, resume_id: resumeId, agent_mode: agentMode, agent_ids: agentIds, provider_id: selection?.providerId ?? '', model: selection?.model ?? '' }) }),
  session: (id: string) => request<SessionRecord>(`/api/sessions/${id}`),
  workspaceTree: () => request<{ root: string; entries: WorkspaceEntry[] }>('/api/workspace/tree'),
  getSettings: () => request<UISettings>('/api/ui-settings'),
  saveSettings: (settings: UISettings) => request<UISettings>('/api/ui-settings', { method: 'PUT', body: JSON.stringify(settings) }),
  resetSettings: () => request<UISettings>('/api/ui-settings/reset', { method: 'POST' }),
  systemLog: () => request<{ path: string; content: string }>('/api/system/log'),
  stop: () => request<{ ok: boolean }>('/api/stop', { method: 'POST' }),
  createAgent: (payload: AgentPayload) => request('/api/agents', { method: 'POST', body: JSON.stringify(payload) }),
  updateAgent: (id: string, payload: AgentPayload) => request(`/api/agents/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteAgent: (id: string) => request(`/api/agents/${id}`, { method: 'DELETE' }),
  enableAuto: () => request<{ ok: boolean; count: number }>('/api/agents/arena-auto', { method: 'POST' }),
  addProvider: (payload: { id: string; name: string; base_url: string; kind: string }) => request('/api/providers/custom', { method: 'POST', body: JSON.stringify(payload) }),
  discoverModels: (providerId: string, apiKey: string, signal?: AbortSignal) => request<{ models: string[]; selected_model: string }>(`/api/providers/${providerId}/discover`, { method: 'POST', body: JSON.stringify({ api_key: apiKey }), signal }),
  addCredential: (providerId: string, payload: { api_key: string; model: string }) => request(`/api/providers/${providerId}/credentials`, { method: 'POST', body: JSON.stringify(payload) }),
  deleteCredential: (providerId: string, credentialId: string) => request(`/api/providers/${providerId}/credentials/${credentialId}`, { method: 'DELETE' }),
  testProvider: (providerId: string) => request<{ ok: boolean; models: string[] }>(`/api/providers/${providerId}/test`, { method: 'POST' }),
  resetPool: () => request('/api/pool/reset', { method: 'POST' }),
  saveHandoff: (content: string) => request('/api/handoff', { method: 'PUT', body: JSON.stringify({ content }) }),
  createCheckpoint: () => request<{ id: string }>('/api/checkpoints', { method: 'POST' }),
  loadCheckpoint: (id: string) => request<{ state: Snapshot['state'] }>(`/api/checkpoints/${id}/load`, { method: 'POST' }),
  rollback: (id: string) => request<{ message: string }>(`/api/checkpoints/${id}/rollback`, { method: 'POST' }),
  approval: (id: string, approved: boolean) => request(`/api/approvals/${id}`, { method: 'POST', body: JSON.stringify({ approved }) }),
  diff: () => request<{ diff: string }>('/api/diff'),
};

export function openEventStream(onEvent: (event: BridgeEvent) => void, onStatus: (connected: boolean) => void) {
  let socket: WebSocket | null = null;
  let disposed = false;
  let reconnectTimer = 0;

  const connect = async () => {
    const config = await initializeApi();
    if (disposed) return;
    const wsUrl = config.apiUrl.replace(/^http/, 'ws');
    socket = new WebSocket(`${wsUrl}/ws?token=${encodeURIComponent(config.token)}`);
    socket.onopen = () => onStatus(true);
    socket.onmessage = (message) => {
      try { onEvent(JSON.parse(message.data) as BridgeEvent); } catch { /* malformed event is ignored */ }
    };
    socket.onerror = () => onStatus(false);
    socket.onclose = () => {
      onStatus(false);
      if (!disposed) reconnectTimer = window.setTimeout(connect, 1500);
    };
  };
  void connect();
  return () => {
    disposed = true;
    window.clearTimeout(reconnectTimer);
    socket?.close();
  };
}

export function providerModels(providers: Provider[]) {
  return Array.from(new Set(providers.flatMap((provider) => provider.credentials.map((credential) => credential.model).filter(Boolean)))).sort();
}
