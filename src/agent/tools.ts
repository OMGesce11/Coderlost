import type { SourceRecord } from './types';

export class ToolError extends Error {
  status: number;
  constructor(message: string, status = 0) { super(message); this.name = 'ToolError'; this.status = status; }
}

export async function searchTavily(apiKey: string, query: string, signal: AbortSignal, maxResults = 5) {
  if (!apiKey.trim()) throw new ToolError('Web araştırması yapılandırılmadı. Tavily API anahtarı eklenene kadar internete erişildiği iddia edilemez.');
  let response: Response;
  try {
    response = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey.trim()}` },
      body: JSON.stringify({ query: query.slice(0, 400), search_depth: 'advanced', max_results: Math.min(8, Math.max(2, maxResults)), include_answer: true, include_raw_content: false }),
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ToolError('Tavily arama servisine ulaşılamadı. Ağ veya CORS politikasını kontrol edin.');
  }
  const raw = await response.text();
  let data: any = {};
  try { data = JSON.parse(raw); } catch { data = { detail: raw }; }
  if (!response.ok) throw new ToolError(`Tavily araması başarısız (HTTP ${response.status}): ${data?.detail || data?.error || 'Bilinmeyen hata'}`, response.status);
  const sources: SourceRecord[] = (data.results || []).map((item: any) => ({
    title: String(item.title || item.url), url: String(item.url), content: String(item.content || '').slice(0, 5000),
    score: Number(item.score || 0), publishedDate: item.published_date || undefined,
  }));
  return { answer: String(data.answer || ''), sources, query: String(data.query || query) };
}

export type BridgeHealth = {
  ok: boolean;
  version: string;
  workspace: string;
  platform: string;
  python: string;
};

export type BridgeResult = {
  command: string;
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
  timedOut: boolean;
  workspace: string;
};

function bridgeRoot(url: string) { return url.trim().replace(/\/+$/, ''); }
function bridgeHeaders(token: string, json = false): Record<string, string> {
  return { 'X-KABUK-TOKEN': token, ...(json ? { 'Content-Type': 'application/json' } : {}) };
}

export async function checkBridge(url: string, token: string, signal?: AbortSignal): Promise<BridgeHealth> {
  if (!token.trim()) throw new ToolError('Yerel yürütücü tokenı gerekli. köprüyü başlatan terminaldeki tokenı girin.');
  let response: Response;
  try { response = await fetch(`${bridgeRoot(url)}/health`, { headers: bridgeHeaders(token), signal }); }
  catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ToolError('Yerel yürütücüye ulaşılamadı. köprünün çalıştığını, adresi ve tarayıcı mixed-content politikasını kontrol edin.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.ok) throw new ToolError(data.error || `Yürütücü doğrulanamadı (HTTP ${response.status}).`, response.status);
  return data as BridgeHealth;
}

export async function executeBridge(url: string, token: string, command: string, signal: AbortSignal, timeout = 120): Promise<BridgeResult> {
  if (!command.trim()) throw new ToolError('Çalıştırılacak komut boş.');
  let response: Response;
  try {
    response = await fetch(`${bridgeRoot(url)}/execute`, {
      method: 'POST', headers: bridgeHeaders(token, true), body: JSON.stringify({ command, timeout }), signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ToolError('Komut yerel yürütücüye gönderilemedi. Bağlantı kesilmiş olabilir; komutun çalışıp çalışmadığını terminalden doğrulayın.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ToolError(data.error || `Komut çalıştırılamadı (HTTP ${response.status}).`, response.status);
  return {
    command: String(data.command || command), exitCode: Number(data.exitCode),
    stdout: String(data.stdout || ''), stderr: String(data.stderr || ''),
    durationMs: Number(data.durationMs || 0), timedOut: Boolean(data.timedOut), workspace: String(data.workspace || ''),
  };
}

export function isTestCommand(command: string) {
  return /(^|\s)(npm|pnpm|yarn|bun)\s+(run\s+)?(test|build|lint|typecheck)|\b(pytest|unittest|vitest|jest|cargo\s+test|go\s+test|mvn\s+test|gradle\s+test|ruff|mypy|tsc\b|python\s+-m\s+py_compile|bash\s+-n)\b/i.test(command);
}
