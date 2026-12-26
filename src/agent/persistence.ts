import { createDefaultOrchestration, PROVIDERS, providerReady, type OrchestrationSettings, type ProviderId } from '../providers';
import type { Settings } from '../types';
import type { AgentRun } from './types';

const ORCHESTRATION_KEY = 'kabuk.orchestration.v2';
const CREDENTIALS_KEY = 'kabuk.credentials.v2';
const RUNS_KEY = 'kabuk.agent-runs.v1';

export function loadOrchestration(settings: Settings): OrchestrationSettings {
  const defaults = createDefaultOrchestration(settings.apiKey, settings.model, settings.rememberKey);
  try {
    const raw = localStorage.getItem(ORCHESTRATION_KEY);
    const saved = raw ? JSON.parse(raw) : {};
    const merged: OrchestrationSettings = {
      ...defaults, ...saved,
      providers: Object.fromEntries(PROVIDERS.map((definition) => {
        const previous = saved.providers?.[definition.id] || {};
        return [definition.id, { ...defaults.providers[definition.id], ...previous, apiKey: '' }];
      })) as OrchestrationSettings['providers'],
    };
    const credentials = JSON.parse(localStorage.getItem(CREDENTIALS_KEY) || '{}');
    PROVIDERS.forEach((definition) => {
      const config = merged.providers[definition.id];
      if (config.rememberKey) config.apiKey = credentials.providers?.[definition.id] || '';
    });
    if (merged.rememberTavily) merged.tavilyKey = credentials.tavily || '';
    else merged.tavilyKey = '';
    if (merged.rememberBridgeToken) merged.bridgeToken = credentials.bridge || '';
    else merged.bridgeToken = '';
    if (!saved.providers && settings.apiKey) {
      merged.providers.groq.apiKey = settings.apiKey;
      merged.providers.groq.enabled = true;
      merged.providers.groq.rememberKey = settings.rememberKey;
    }
    merged.route = [...(merged.route || []).filter((id) => PROVIDERS.some((provider) => provider.id === id)), ...PROVIDERS.map((provider) => provider.id).filter((id) => !(merged.route || []).includes(id))];
    merged.councilMembers = (merged.councilMembers || []).filter((id) => PROVIDERS.some((provider) => provider.id === id)).slice(0, 5);
    merged.agentSteps = Math.min(6, Math.max(2, Number(merged.agentSteps) || 4));
    merged.reviewRounds = Math.min(3, Math.max(1, Number(merged.reviewRounds) || 2));
    merged.maxToolCalls = Math.min(8, Math.max(1, Number(merged.maxToolCalls) || 5));
    merged.debateRounds = Math.min(3, Math.max(1, Number(merged.debateRounds) || 1));
    if (!providerReady(merged.providers[merged.activeProvider])) {
      merged.activeProvider = PROVIDERS.find((provider) => providerReady(merged.providers[provider.id]))?.id || 'groq';
    }
    return merged;
  } catch { return defaults; }
}

export function persistOrchestration(settings: OrchestrationSettings) {
  const credentials: { providers: Partial<Record<ProviderId, string>>; tavily?: string; bridge?: string } = { providers: {} };
  const providers = Object.fromEntries(PROVIDERS.map((definition) => {
    const config = settings.providers[definition.id];
    if (config.rememberKey && config.apiKey) credentials.providers[definition.id] = config.apiKey;
    return [definition.id, { ...config, apiKey: '' }];
  })) as OrchestrationSettings['providers'];
  if (settings.rememberTavily && settings.tavilyKey) credentials.tavily = settings.tavilyKey;
  if (settings.rememberBridgeToken && settings.bridgeToken) credentials.bridge = settings.bridgeToken;
  localStorage.setItem(ORCHESTRATION_KEY, JSON.stringify({ ...settings, providers, tavilyKey: '', bridgeToken: '' }));
  localStorage.setItem(CREDENTIALS_KEY, JSON.stringify(credentials));
}

export function loadRuns(): Record<string, AgentRun> {
  try {
    const runs = JSON.parse(localStorage.getItem(RUNS_KEY) || '{}');
    Object.values(runs as Record<string, AgentRun>).forEach((run) => {
      if (!['completed', 'failed', 'stopped'].includes(run.status)) {
        run.status = 'stopped'; run.pendingCommand = undefined;
        run.error = 'Sayfa yenilendiği için canlı yürütme durduruldu. Önceki plan ve kanıtlar korundu.';
      }
    });
    return runs;
  } catch { return {}; }
}

export function persistRuns(runs: Record<string, AgentRun>) {
  const entries = Object.entries(runs).sort((a, b) => b[1].updatedAt - a[1].updatedAt).slice(0, 40);
  while (entries.length) {
    try {
      localStorage.setItem(RUNS_KEY, JSON.stringify(Object.fromEntries(entries)));
      return;
    } catch {
      entries.pop();
    }
  }
  localStorage.removeItem(RUNS_KEY);
}
