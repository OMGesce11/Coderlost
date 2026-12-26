import { Braces, Download, FileJson, Gauge, Radio, ShieldAlert } from 'lucide-react';
import { motion } from 'framer-motion';
import { SHORTCUTS } from '../data';
import type { ConnectionState, Conversation, GroqModel } from '../types';
import { estimateTokens, sumUsage } from '../lib/utils';
import { PROVIDER_MAP } from '../providers';

type Props = {
  conversation: Conversation;
  model?: GroqModel;
  connection: ConnectionState;
  generating: boolean;
  onExportMarkdown: () => void;
  onExportJson: () => void;
};

export default function Inspector({ conversation, model, connection, generating, onExportMarkdown, onExportJson }: Props) {
  const usage = sumUsage(conversation.messages);
  const estimated = estimateTokens(conversation);
  const contextWindow = model?.contextWindow || 131072;
  const percent = Math.min(100, (estimated / contextWindow) * 100);

  return (
    <aside className="panel chat-scroll hidden h-full w-[260px] flex-none overflow-y-auto border-l xl:block 2xl:w-[280px]">
      <div className="border-b hairline p-4">
        <div className="flex items-center gap-2 text-[9px] uppercase tracking-[.14em] muted-text"><Radio size={12} className="accent-text" />Canlı bağlam<span className={`status-dot ml-auto ${generating ? 'connecting' : connection}`} /></div>
        <p className="mt-4 break-words text-[11px] leading-relaxed text-[var(--text)]">{conversation.model}</p>
        <p className="mt-1 text-[9px] text-[var(--dim)]">{model?.ownedBy || (conversation.providerId ? PROVIDER_MAP[conversation.providerId].name : 'Model sağlayıcısı')} · {generating ? 'çalışma sürüyor' : conversation.mode === 'agent' ? 'ajan kipi' : conversation.mode === 'council' ? 'konsey kipi' : 'sohbet kipi'}</p>
        <div className="mt-5">
          <div className="mb-2 flex justify-between text-[8px] uppercase tracking-[.1em] text-[var(--dim)]"><span>Tahmini bağlam</span><span>~{estimated.toLocaleString('tr-TR')} / {(contextWindow / 1000).toFixed(0)}K</span></div>
          <div className="h-1 bg-[var(--line)]"><motion.div className="h-full bg-[var(--accent)]" animate={{ width: `${Math.max(percent, estimated ? 1 : 0)}%` }} transition={{ duration: .35 }} /></div>
          <p className="mt-2 text-[8px] leading-relaxed text-[var(--dim)]">Tahmin karakter sayısından yapılır; kesin faturalama değeri API kullanım alanıdır.</p>
        </div>
      </div>

      <div className="grid grid-cols-2 border-b hairline">
        <div className="border-r hairline p-4"><Gauge size={13} className="mb-3 muted-text" /><p className="font-display text-xl">{usage.totalTokens.toLocaleString('tr-TR')}</p><p className="mt-1 text-[8px] uppercase tracking-[.1em] text-[var(--dim)]">API toplam token</p></div>
        <div className="p-4"><Braces size={13} className="mb-3 muted-text" /><p className="font-display text-xl">{conversation.messages.length.toString().padStart(2, '0')}</p><p className="mt-1 text-[8px] uppercase tracking-[.1em] text-[var(--dim)]">Mesaj sayısı</p></div>
      </div>

      <div className="border-b hairline p-4">
        <p className="text-[9px] uppercase tracking-[.14em] muted-text">İstek parametreleri</p>
        <dl className="mt-4 space-y-3 text-[9px]">
          <div className="flex justify-between gap-3"><dt className="text-[var(--dim)]">temperature</dt><dd className="accent-text">{conversation.temperature.toFixed(2)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-[var(--dim)]">max_output</dt><dd>{conversation.maxTokens}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-[var(--dim)]">prompt_tokens</dt><dd>{usage.promptTokens.toLocaleString('tr-TR')}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-[var(--dim)]">output_tokens</dt><dd>{usage.completionTokens.toLocaleString('tr-TR')}</dd></div>
        </dl>
      </div>

      <div className="border-b hairline p-4">
        <p className="text-[9px] uppercase tracking-[.14em] muted-text">Oturumu dışa aktar</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" onClick={onExportMarkdown} disabled={!conversation.messages.length} className="button-ghost !px-2 disabled:opacity-30"><Download size={12} />Markdown</button>
          <button type="button" onClick={onExportJson} disabled={!conversation.messages.length} className="button-ghost !px-2 disabled:opacity-30"><FileJson size={12} />JSON</button>
        </div>
      </div>

      <div className="border-b hairline p-4">
        <p className="text-[9px] uppercase tracking-[.14em] muted-text">Klavye</p>
        <div className="mt-3 space-y-2.5">
          {SHORTCUTS.slice(0, 4).map((shortcut) => <div key={shortcut.label} className="flex items-center justify-between gap-2"><span className="text-[8px] text-[var(--dim)]">{shortcut.label}</span><span className="flex gap-1">{shortcut.keys.map((key) => <kbd className="kbd !h-[18px] !min-w-[18px] !px-1 !text-[8px]" key={key}>{key}</kbd>)}</span></div>)}
        </div>
      </div>

      <div className="p-4">
        <ShieldAlert size={14} className="warning-text" />
        <p className="mt-2 text-[9px] leading-relaxed text-[var(--dim)]">Üretilen <code>rm</code>, <code>dd</code>, <code>mkfs</code> ve yetki komutlarını çalıştırmadan önce hedef yolu ve yedeklerinizi doğrulayın.</p>
      </div>
    </aside>
  );
}
