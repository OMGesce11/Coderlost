import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Bot, FileText, GitBranch, KeyRound, Play } from 'lucide-react';
import { Reveal } from './Reveal';

type TermLine = { id: number; text: string; kind: 'cmd' | 'out' | 'ok' | 'err' | 'dim' };

const TERM_EXAMPLES = [
  'help',
  'run "auth hatasını düzelt" --mode pipeline',
  'run "yavaş sayfayı hızlandır" --mode fast',
  'agents list',
  'pool list',
  'handoff',
  'checkpoint list',
];

const DEFAULT_TASK = 'auth hatasını düzelt';

/** `run` komutundan görev metnini (--mode bayrağı hariç) çıkarır. */
function parseRunTask(command: string): string {
  const withoutMode = command.replace(/^\s*run(?:\s+|$)/i, '').replace(/(?:^|\s+)--mode\s+\S+/i, ' ').trim();
  const unquoted = withoutMode.replace(/^["']/, '').replace(/["']$/, '').trim().replace(/\s+/g, ' ');
  return unquoted || DEFAULT_TASK;
}

function shortTask(task: string): string {
  return task.length > 64 ? `${task.slice(0, 64)}…` : task;
}

export default function TerminalSim() {
  const reduceMotion = useReducedMotion();
  const bodyRef = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);
  const idRef = useRef(2);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState('');
  const [lastTask, setLastTask] = useState(DEFAULT_TASK);
  const [lines, setLines] = useState<TermLine[]>([
    { id: 0, text: 'Coderlost terminali — tarayıcı simülasyonu (gerçek core bilgisayarında çalışır).', kind: 'dim' },
    { id: 1, text: "Başlamak için 'help' yaz ya da aşağıdaki örneklerden birine tıkla.", kind: 'dim' },
  ]);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((t) => window.clearTimeout(t));
  }, []);

  useEffect(() => {
    const el = bodyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines]);

  const push = (items: { text: string; kind: TermLine['kind'] }[]) => {
    setLines((prev) => [...prev.slice(-220), ...items.map((it) => ({ ...it, id: idRef.current++ }))]);
  };

  const schedule = (steps: { delay: number; text: string; kind: TermLine['kind'] }[]) => {
    setBusy(true);
    steps.forEach((s, i) => {
      const timer = window.setTimeout(() => {
        push([{ text: s.text, kind: s.kind }]);
        if (i === steps.length - 1) setBusy(false);
      }, reduceMotion ? 70 * (i + 1) : s.delay);
      timers.current.push(timer);
    });
  };

  const execute = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    const lower = trimmed.toLowerCase();
    if (lower === 'clear') {
      timers.current.forEach((t) => window.clearTimeout(t));
      timers.current = [];
      setLines([]);
      setBusy(false);
      return;
    }
    if (busy) return;
    push([{ text: `› ${trimmed}`, kind: 'cmd' }]);

    if (lower === 'help' || lower === '--help' || lower === '-h') {
      push([
        { text: 'Komutlar:', kind: 'dim' },
        { text: '  run "<görev>" [--mode fast|pipeline|handoff]   Görevi ajanlarla çalıştır', kind: 'out' },
        { text: '  agents list                                  Roller ve yetkiler', kind: 'out' },
        { text: '  providers list                               Sağlayıcı kataloğu (14)', kind: 'out' },
        { text: '  pool list | pool reset                       Havuz durumu / cooldown sıfırla', kind: 'out' },
        { text: '  handoff                                      HANDOFF.md özeti (son görev)', kind: 'out' },
        { text: '  checkpoint list | checkpoint create          Checkpoint işlemleri', kind: 'out' },
        { text: '  clear                                        Ekranı temizle', kind: 'out' },
      ]);
    } else if (/^run(\s|$)/.test(lower)) {
      const mode = /--mode\s+(\w+)/.exec(lower)?.[1] ?? 'pipeline';
      const task = parseRunTask(trimmed);
      const shown = shortTask(task);
      setLastTask(task);
      schedule([
        { delay: 350, text: `[runner] mode=${mode} · görev: "${shown}"`, kind: 'dim' },
        { delay: 1000, text: `Coder   status: working → "${shown}" · files: [patch] src/auth/token.ts:42-48`, kind: 'out' },
        { delay: 1700, text: 'Onay    npm test çalıştırılsın mı? → onaylandı (workspace içi)', kind: 'out' },
        { delay: 2350, text: 'Tester  status: done · exit=0 · 12 passed', kind: 'ok' },
        { delay: 2850, text: `✓ Hepsi bitti. checkpoint kaydedildi · HANDOFF güncellendi ("${shown}")`, kind: 'ok' },
      ]);
    } else if (lower.startsWith('agents')) {
      push([
        { text: '4 rol kayıtlı — sınırsız ajan eklenebilir (agents add):', kind: 'dim' },
        { text: '● Coder     file · terminal · search          her zaman', kind: 'out' },
        { text: '● Tester    terminal · test · search         her zaman', kind: 'out' },
        { text: '● Debugger  file · terminal · test · search  hata olunca', kind: 'out' },
        { text: '● Helper    search                           hata olunca', kind: 'out' },
      ]);
    } else if (lower.startsWith('providers')) {
      push([
        { text: 'Katalog: 12 bulut + 2 yerel (toplam 14)', kind: 'dim' },
        { text: 'Bulut: Groq · OpenRouter · Gemini · OpenAI · Anthropic · DeepSeek · Mistral · Cohere · Together · Fireworks · Hugging Face · NVIDIA NIM', kind: 'out' },
        { text: 'Yerel: Ollama (127.0.0.1:11434) · LM Studio (127.0.0.1:1234)', kind: 'out' },
        { text: 'Özel OpenAI-uyumlu uç nokta: providers add-custom', kind: 'dim' },
      ]);
    } else if (lower.startsWith('pool reset')) {
      push([{ text: 'Tüm cooldown’lar sıfırlandı. Havuz taze anahtarlarla devam ediyor.', kind: 'ok' }]);
    } else if (lower.startsWith('pool')) {
      push([
        { text: 'groq        anahtar #1 hazır · #2 cooldown (Retry-After 42s)', kind: 'out' },
        { text: 'openrouter  anahtar #1 hazır', kind: 'out' },
        { text: 'ollama      yerel · yedek hazır (llama3.1:8b)', kind: 'ok' },
      ]);
    } else if (lower.startsWith('handoff')) {
      push([
        { text: '## HANDOFF', kind: 'dim' },
        { text: `Hedef: ${shortTask(lastTask)}`, kind: 'out' },
        { text: 'Bitenler: son çalıştırılan görev işlendi', kind: 'out' },
        { text: 'Açık Hatalar: —', kind: 'out' },
        { text: 'Sıradaki Adım: yeni görev için run yaz', kind: 'out' },
      ]);
    } else if (lower.startsWith('checkpoint create')) {
      schedule([
        { delay: 350, text: '[handoff] state.json + HANDOFF.md yazılıyor…', kind: 'dim' },
        { delay: 950, text: '✓ git.diff ve git-status.txt snapshot’a eklendi', kind: 'out' },
        { delay: 1400, text: `✓ checkpoint oluşturuldu: .kabuk/checkpoints/cp-sim/ · görev: "${shortTask(lastTask)}"`, kind: 'ok' },
      ]);
    } else if (lower.startsWith('checkpoint')) {
      push([
        { text: 'cp-sim/   az önce · simülasyon kaydı', kind: 'out' },
        { text: 'cp-auth/  2 saat önce · token düzeltmesi sonrası', kind: 'out' },
        { text: 'Rollback: checkpoint rollback <id> (önce ters yama denetlenir)', kind: 'dim' },
      ]);
    } else if (lower === 'version' || lower === '--version') {
      push([{ text: 'Coderlost core v2 · kabuk.py (simülasyon)', kind: 'out' }]);
    } else {
      push([{ text: `Bilinmeyen komut: ${trimmed.split(' ')[0]} — denemek için 'help' yaz.`, kind: 'err' }]);
    }
  };

  return (
    <Reveal>
      <div className="terminal-layout">
        <div className="terminal-main">
          <div className="terminal-window">
            <div className="term-head">
              <span className="term-dots" aria-hidden="true"><i /><i /><i /></span>
              <span className="term-title">coderlost — kabuk.py (simülasyon)</span>
              <span className="term-badge">tarayıcıda çalışır</span>
            </div>
            <div className="term-body" ref={bodyRef} aria-live="polite">
              {lines.map((line) => (
                <div key={line.id} className={`term-line t-${line.kind}`}>{line.text}</div>
              ))}
              {busy && <div className="term-line t-dim">çalışıyor<span className="term-blink">…</span></div>}
            </div>
            <form
              className="term-form"
              onSubmit={(e) => { e.preventDefault(); execute(input); setInput(''); }}
            >
              <span className="term-prompt" aria-hidden="true">›</span>
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={busy ? 'Çalışıyor…' : 'help yazmayı dene'}
                aria-label="Terminal komutu"
                disabled={busy}
                autoComplete="off"
                spellCheck={false}
              />
              <button type="submit" className="btn-primary btn-sm" disabled={busy || !input.trim()}>Çalıştır</button>
            </form>
          </div>

          <div className="term-chips">
            {TERM_EXAMPLES.map((example) => (
              <button key={example} type="button" className="chip" disabled={busy} onClick={() => execute(example)}>
                {example}
              </button>
            ))}
          </div>

          <p className="term-note">
            Bu yalnızca bir simülasyon; gerçek anahtarlar, dosya değişiklikleri ve checkpoint’ler
            bilgisayarındaki <code>kabuk.py</code> ile olur.
          </p>
        </div>

        <aside className="term-side" aria-label="Komut ipuçları ve HANDOFF önizlemesi">
          <div className="term-handoff">
            <header>
              <FileText size={15} />
              <strong>HANDOFF.md</strong>
              <span>canlı önizleme</span>
            </header>
            <p><span>Hedef:</span> {shortTask(lastTask)}</p>
            <p><span>Bitenler:</span> {busy ? 'görev sürüyor…' : 'son görev işlendi'}</p>
            <p><span>Açık Hatalar:</span> —</p>
            <p><span>Sıradaki Adım:</span> {busy ? 'çıktıyı bekle' : 'yeni görev için run yaz'}</p>
          </div>

          <div className="term-tip">
            <span className="term-tip-icon"><Play size={16} /></span>
            <div>
              <strong>run "görev" --mode pipeline</strong>
              <p>Ajanları sırayla çalıştırır: Coder yamayı yazar, Tester kanıtı koşar.</p>
            </div>
          </div>
          <div className="term-tip">
            <span className="term-tip-icon"><Bot size={16} /></span>
            <div>
              <strong>agents list</strong>
              <p>Rolleri, yetkilerini ve hangi koşulda devreye gireceklerini gösterir.</p>
            </div>
          </div>
          <div className="term-tip">
            <span className="term-tip-icon"><KeyRound size={16} /></span>
            <div>
              <strong>pool list</strong>
              <p>Anahtar rotasyonunu ve cooldown durumunu raporlar.</p>
            </div>
          </div>
          <div className="term-tip">
            <span className="term-tip-icon"><GitBranch size={16} /></span>
            <div>
              <strong>checkpoint create</strong>
              <p>HANDOFF.md + git diff snapshot’ını kaydeder; rollback önce ters yamayı denetler.</p>
            </div>
          </div>
        </aside>
      </div>
    </Reveal>
  );
}
