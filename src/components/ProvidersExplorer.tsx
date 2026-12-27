import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, Clipboard, Cpu, KeyRound, Search } from 'lucide-react';
import { Reveal } from './Reveal';
import { copyText } from '../download/download';

export type ProviderInfo = {
  id: string;
  name: string;
  kind: 'cloud' | 'local';
  endpoint: string;
  exampleModel: string;
};

/** ID'ler core/config.py'daki yerleşik katalogla aynıdır. */
export const PROVIDERS: ProviderInfo[] = [
  { id: 'groq', name: 'Groq', kind: 'cloud', endpoint: '/openai/v1', exampleModel: 'llama-3.3-70b-versatile' },
  { id: 'openrouter', name: 'OpenRouter', kind: 'cloud', endpoint: '/api/v1', exampleModel: 'openai/gpt-4o-mini' },
  { id: 'gemini', name: 'Google Gemini', kind: 'cloud', endpoint: 'OpenAI uyumlu', exampleModel: 'gemini-1.5-flash' },
  { id: 'openai', name: 'OpenAI', kind: 'cloud', endpoint: '/v1', exampleModel: 'gpt-4o-mini' },
  { id: 'anthropic', name: 'Anthropic', kind: 'cloud', endpoint: 'Native /v1/messages', exampleModel: 'claude-sonnet-4' },
  { id: 'deepseek', name: 'DeepSeek', kind: 'cloud', endpoint: '/v1', exampleModel: 'deepseek-chat' },
  { id: 'mistral', name: 'Mistral', kind: 'cloud', endpoint: '/v1', exampleModel: 'mistral-large-latest' },
  { id: 'cohere', name: 'Cohere', kind: 'cloud', endpoint: '/compatibility/v1', exampleModel: 'command-r-plus' },
  { id: 'together', name: 'Together AI', kind: 'cloud', endpoint: '/v1', exampleModel: 'meta-llama/Llama-3.3-70B-Instruct-Turbo' },
  { id: 'fireworks', name: 'Fireworks AI', kind: 'cloud', endpoint: '/inference/v1', exampleModel: 'accounts/fireworks/models/llama-v3p3-70b-instruct' },
  { id: 'huggingface', name: 'Hugging Face', kind: 'cloud', endpoint: 'Router /v1', exampleModel: 'meta-llama/Llama-3.3-70B-Instruct' },
  { id: 'nvidia', name: 'NVIDIA NIM', kind: 'cloud', endpoint: '/v1', exampleModel: 'meta/llama-3.3-70b-instruct' },
  { id: 'ollama', name: 'Ollama', kind: 'local', endpoint: '127.0.0.1:11434/v1', exampleModel: 'llama3.1:8b' },
  { id: 'lmstudio', name: 'LM Studio', kind: 'local', endpoint: '127.0.0.1:1234/v1', exampleModel: 'local-model' },
];

/** Tek tıkla kopyalanacak örnek CLI satırı (add-key'de --model zorunludur). */
export function providerConfigLine(provider: ProviderInfo): string {
  const keyArg = provider.kind === 'local' ? "''" : '-';
  return `python3 kabuk.py providers add-key ${provider.id} ${keyArg} --model ${provider.exampleModel}`;
}

export default function ProvidersExplorer() {
  const reduceMotion = useReducedMotion();
  const [filter, setFilter] = useState<'all' | 'cloud' | 'local'>('all');
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(copyTimer.current), []);

  const visible = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    return PROVIDERS.filter((p) => (filter === 'all' || p.kind === filter)
      && (!q || `${p.name} ${p.endpoint} ${p.id}`.toLocaleLowerCase('tr-TR').includes(q)));
  }, [filter, query]);

  const cloudCount = PROVIDERS.filter((p) => p.kind === 'cloud').length;
  const localCount = PROVIDERS.length - cloudCount;

  const copyConfig = async (provider: ProviderInfo) => {
    try {
      await copyText(providerConfigLine(provider));
      setCopiedId(provider.id);
      window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <Reveal>
      <div className="pool-bar">
        <div className="pool-track">
          <motion.div
            className="pool-seg pool-cloud"
            initial={reduceMotion ? false : { width: 0 }}
            whileInView={{ width: `${(cloudCount / PROVIDERS.length) * 100}%` }}
            viewport={{ once: true }}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          />
          <motion.div
            className="pool-seg pool-local"
            initial={reduceMotion ? false : { width: 0 }}
            whileInView={{ width: `${(localCount / PROVIDERS.length) * 100}%` }}
            viewport={{ once: true }}
            transition={{ duration: 0.9, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
          />
        </div>
        <div className="pool-labels">
          <span>{cloudCount} bulut — rotasyon + cooldown</span>
          <span>{localCount} yerel — offline yedek</span>
        </div>
      </div>

      <div className="providers-tools">
        <div className="filter-row" role="group" aria-label="Sağlayıcı filtresi">
          {([
            { id: 'all', label: 'Tümü' },
            { id: 'cloud', label: 'Bulut' },
            { id: 'local', label: 'Yerel / offline' },
          ] as const).map((f) => (
            <button
              key={f.id} type="button"
              className={`chip ${filter === f.id ? 'active' : ''}`}
              onClick={() => setFilter(f.id)} aria-pressed={filter === f.id}
            >{f.label}</button>
          ))}
        </div>
        <label className="provider-search">
          <Search size={16} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Sağlayıcı veya uç nokta ara…"
            aria-label="Sağlayıcı ara"
          />
          <span>{visible.length}</span>
        </label>
      </div>

      <div className="providers-grid">
        <AnimatePresence mode="popLayout">
          {visible.map((p) => {
            const copied = copiedId === p.id;
            return (
              <motion.article
                layout
                key={p.name}
                className="provider-card"
                initial={reduceMotion ? false : { opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={reduceMotion ? undefined : { opacity: 0, scale: 0.94 }}
                transition={{ duration: 0.25, ease: 'easeOut' }}
              >
                <header>
                  <span className="provider-icon">{p.kind === 'local' ? <Cpu size={17} /> : <KeyRound size={17} />}</span>
                  <strong>{p.name}</strong>
                  <span className={`provider-kind ${p.kind === 'local' ? 'kind-local' : ''}`}>
                    {p.kind === 'local' ? 'yerel' : 'bulut'}
                  </span>
                </header>
                <div className="provider-foot">
                  <code>{p.endpoint}</code>
                  <button
                    type="button"
                    className={`provider-copy ${copied ? 'copied' : ''}`}
                    onClick={() => void copyConfig(p)}
                    aria-label={`${p.name} için örnek config satırını kopyala`}
                  >
                    {copied ? <><Check size={13} /> Kopyalandı</> : <><Clipboard size={13} /> Config kopyala</>}
                  </button>
                </div>
              </motion.article>
            );
          })}
        </AnimatePresence>
        {visible.length === 0 && <p className="providers-empty">Sonuç yok — filtreyi temizleyip tekrar dene.</p>}
      </div>
    </Reveal>
  );
}
