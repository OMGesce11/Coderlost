import type { Conversation, TokenUsage } from '../types';

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export function formatTime(timestamp: number) {
  return new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' }).format(timestamp);
}

export function formatDate(timestamp: number) {
  const date = new Date(timestamp);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Bugün';
  if (date.toDateString() === yesterday.toDateString()) return 'Dün';
  return new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short' }).format(date);
}

export function makeTitle(text: string) {
  const clean = text.replace(/\s+/g, ' ').replace(/^\/\w+\s*/, '').trim();
  if (!clean) return 'Adsız oturum';
  return clean.length > 42 ? `${clean.slice(0, 42).trim()}…` : clean;
}

export function sumUsage(messages: Array<{ usage?: TokenUsage }>) {
  return messages.reduce(
    (total, message) => ({
      promptTokens: total.promptTokens + (message.usage?.promptTokens || 0),
      completionTokens: total.completionTokens + (message.usage?.completionTokens || 0),
      totalTokens: total.totalTokens + (message.usage?.totalTokens || 0),
    }),
    { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
  );
}

export function downloadBlob(content: string, filename: string, type = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportMarkdown(conversation: Conversation) {
  const lines = [
    `# ${conversation.title}`,
    '',
    `- Model: \`${conversation.model}\``,
    `- Tarih: ${new Date(conversation.createdAt).toLocaleString('tr-TR')}`,
    `- Sıcaklık: ${conversation.temperature}`,
    '',
  ];
  if (conversation.systemPrompt.trim()) {
    lines.push('## Sistem rolü', '', conversation.systemPrompt.trim(), '');
  }
  conversation.messages.forEach((message) => {
    lines.push(
      `## ${message.role === 'user' ? 'Kullanıcı' : 'KABUK'} · ${new Date(message.createdAt).toLocaleTimeString('tr-TR')}`,
      '',
      message.content,
      '',
    );
  });
  return lines.join('\n');
}

export function copyText(text: string) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand('copy');
  textarea.remove();
  return Promise.resolve();
}

export function estimateTokens(conversation: Conversation) {
  const chars = conversation.systemPrompt.length + conversation.messages.reduce((sum, message) => sum + message.content.length, 0);
  return Math.ceil(chars / 3.7);
}
