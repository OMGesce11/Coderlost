import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView, useReducedMotion, useScroll, useSpring } from 'framer-motion';
import {
  ArrowDown, ArrowRight, ArrowUp, Bot, Check, CheckCircle2, ChevronDown, ChevronUp, Clipboard,
  Cpu, Download, FileDiff, GitBranch, Infinity as InfinityIcon, KeyRound,
  Layers, Menu, Monitor, Package, Pause, Play, RotateCcw, Search, ShieldCheck,
  Terminal, X, Zap,
} from 'lucide-react';
import PackageModal from './components/PackageModal';
import { copyText, createSourcePackage, saveBlob, sha256 } from './download/download';
import {
  INSTALL_GUIDES, formatBytes, packageBytes, packageFiles,
  type OSKey, type PackageKind,
} from './download/files';

/* ------------------------------------------------------------------ */
/*  Veriler                                                            */
/* ------------------------------------------------------------------ */

const ACCENTS = [
  { id: 'phosphor', label: 'Fosfor yeşili', hex: '#b7ed73' },
  { id: 'ice', label: 'Buz mavisi', hex: '#6ee7ff' },
  { id: 'amber', label: 'Amber', hex: '#fbbf24' },
  { id: 'violet', label: 'Menekşe', hex: '#c4b5fd' },
] as const;
type AccentId = (typeof ACCENTS)[number]['id'];

type AgentId = 'coder' | 'tester' | 'debugger' | 'helper';
type AgentState = 'active' | 'done' | 'idle';

const AGENTS: { id: AgentId; name: string; file: string }[] = [
  { id: 'coder', name: 'Coder', file: 'src/auth/token.ts' },
  { id: 'tester', name: 'Tester', file: 'tests/auth.test.ts' },
  { id: 'debugger', name: 'Debugger', file: 'src/auth/session.ts' },
  { id: 'helper', name: 'Helper', file: 'docs/auth.md' },
];

type DemoBlock =
  | { kind: 'user'; body: string }
  | { kind: 'note'; agent: string; status: string; body: string }
  | { kind: 'diff' }
  | { kind: 'terminal'; command: string; result: string }
  | { kind: 'done'; body: string };

type DemoStep = { states: Record<AgentId, AgentState>; blocks: DemoBlock[] };

const USER_ASK = 'auth akışındaki hatayı düzelt ve testi yeşil yap';

const DEMOS: Record<'single' | 'multi', DemoStep[]> = {
  single: [
    {
      states: { coder: 'active', tester: 'idle', debugger: 'idle', helper: 'idle' },
      blocks: [
        { kind: 'user', body: USER_ASK },
        { kind: 'note', agent: 'Coder', status: 'working', body: 'next: src/auth/token.ts · token süresini inceliyorum' },
      ],
    },
    {
      states: { coder: 'active', tester: 'idle', debugger: 'idle', helper: 'idle' },
      blocks: [
        { kind: 'user', body: USER_ASK },
        { kind: 'note', agent: 'Coder', status: 'need_tool', body: 'files: [patch] src/auth/token.ts:42-48' },
        { kind: 'diff' },
      ],
    },
    {
      states: { coder: 'done', tester: 'idle', debugger: 'idle', helper: 'idle' },
      blocks: [
        { kind: 'user', body: USER_ASK },
        { kind: 'note', agent: 'Coder', status: 'done', body: 'next: pytest tests/auth.test.ts' },
        { kind: 'diff' },
        { kind: 'terminal', command: 'pytest tests/auth.test.ts', result: 'exit=0 · 12 passed' },
      ],
    },
    {
      states: { coder: 'done', tester: 'done', debugger: 'idle', helper: 'idle' },
      blocks: [
        { kind: 'user', body: USER_ASK },
        { kind: 'note', agent: 'Coder', status: 'done', body: 'next: pytest tests/auth.test.ts' },
        { kind: 'diff' },
        { kind: 'terminal', command: 'pytest tests/auth.test.ts', result: 'exit=0 · 12 passed' },
        { kind: 'done', body: 'Checkpoint kaydedildi · HANDOFF.md güncellendi' },
      ],
    },
  ],
  multi: [
    {
      states: { coder: 'active', tester: 'idle', debugger: 'idle', helper: 'idle' },
      blocks: [
        { kind: 'user', body: USER_ASK },
        { kind: 'note', agent: 'Coder', status: 'working', body: 'next: src/auth/token.ts · kök nedeni buldum' },
      ],
    },
    {
      states: { coder: 'done', tester: 'active', debugger: 'idle', helper: 'idle' },
      blocks: [
        { kind: 'user', body: USER_ASK },
        { kind: 'note', agent: 'Coder', status: 'done', body: 'files: [patch] src/auth/token.ts:42-48' },
        { kind: 'diff' },
        { kind: 'note', agent: 'Tester', status: 'testing', body: 'next: pytest tests/auth.test.ts' },
      ],
    },
    {
      states: { coder: 'done', tester: 'active', debugger: 'idle', helper: 'idle' },
      blocks: [
        { kind: 'user', body: USER_ASK },
        { kind: 'note', agent: 'Coder', status: 'done', body: 'files: [patch] src/auth/token.ts:42-48' },
        { kind: 'diff' },
        { kind: 'note', agent: 'Tester', status: 'testing', body: 'next: pytest tests/auth.test.ts' },
        { kind: 'terminal', command: 'pytest tests/auth.test.ts -q', result: 'exit=0 · 12 passed' },
      ],
    },
    {
      states: { coder: 'done', tester: 'done', debugger: 'idle', helper: 'idle' },
      blocks: [
        { kind: 'user', body: USER_ASK },
        { kind: 'note', agent: 'Coder', status: 'done', body: 'files: [patch] src/auth/token.ts:42-48' },
        { kind: 'diff' },
        { kind: 'terminal', command: 'pytest tests/auth.test.ts -q', result: 'exit=0 · 12 passed' },
        { kind: 'done', body: 'Pipeline tamam · checkpoint + state.json atomik yazıldı' },
      ],
    },
  ],
};

const FEATURES = [
  {
    icon: InfinityIcon,
    title: 'Sınır tokadı yok',
    text: '4 ajan, 20 anahtar sınırı yok. İstediğin kadar ajan ve credential ekle; core hepsini config’den okur.',
  },
  {
    icon: KeyRound,
    title: 'Akıllı API havuzu',
    text: 'Anahtar ve model rotasyonu, 429’da Retry-After cooldown’ı, tüm bulutlar dolunca yerel modele düşüş.',
  },
  {
    icon: ShieldCheck,
    title: 'Onaylı araçlar',
    text: 'Shell ve dosya işlemleri onaysız koşmaz. Tehlikeli ve workspace dışı işler ayrıca işaretlenir.',
  },
  {
    icon: GitBranch,
    title: 'Checkpoint & rollback',
    text: 'Her kritik adımda HANDOFF.md, state.json ve git diff snapshot’ı. Temiz uygulanmayan rollback dosyayı değiştirmez.',
  },
  {
    icon: Layers,
    title: 'Düşük token disiplini',
    text: 'Ajanlar sohbet etmez; kısa durum fişi üretir. Geçersiz JSON başarı sayılmaz, retry bağlamına girer.',
  },
  {
    icon: Terminal,
    title: 'Sıfır kurulum CLI',
    text: 'CLI yalnızca Python standart kütüphanesi kullanır. Python 3.10+ varsa `python3 kabuk.py run` yeterli.',
  },
];

type SystemTabId = 'fixture' | 'approval' | 'checkpoint';

const SYSTEM_TABS: { id: SystemTabId; icon: typeof Layers; title: string; heading: string; text: string }[] = [
  {
    id: 'fixture', icon: Layers,
    title: 'Durum fişi', heading: 'Sohbet yok, sadece kanıt var.',
    text: 'Her ajan çıktısı status / files / error / next alanlı kısa bir JSON fişine zorlanır. Tester, güncel exit=0 kanıtı olmadan “geçti” diyemez; Debugger kök nedeni açıklamadan yama isteyemez.',
  },
  {
    id: 'approval', icon: ShieldCheck,
    title: 'Onay kontrolü', heading: 'Komut kendi kendine koşmaz.',
    text: 'Shell, dosya yazma ve workspace dışı okuma onay ister. Patch hedef metni tam bir kez bulmak zorundadır; belirsiz patch uygulanmaz.',
  },
  {
    id: 'checkpoint', icon: GitBranch,
    title: 'Checkpoint', heading: 'Yarıda kes, kaldığın yerden sür.',
    text: 'HANDOFF.md ve state.json her adımda atomik güncellenir. Ctrl+C bile stopped durumunu ve son bağlamı kaydeder; resume bitenleri ve açık hataları korur.',
  },
];

const PROVIDERS: { name: string; kind: 'cloud' | 'local'; endpoint: string }[] = [
  { name: 'Groq', kind: 'cloud', endpoint: '/openai/v1' },
  { name: 'OpenRouter', kind: 'cloud', endpoint: '/api/v1' },
  { name: 'Google Gemini', kind: 'cloud', endpoint: 'OpenAI uyumlu' },
  { name: 'OpenAI', kind: 'cloud', endpoint: '/v1' },
  { name: 'Anthropic', kind: 'cloud', endpoint: 'Native /v1/messages' },
  { name: 'DeepSeek', kind: 'cloud', endpoint: '/v1' },
  { name: 'Mistral', kind: 'cloud', endpoint: '/v1' },
  { name: 'Cohere', kind: 'cloud', endpoint: '/compatibility/v1' },
  { name: 'Together AI', kind: 'cloud', endpoint: '/v1' },
  { name: 'Fireworks AI', kind: 'cloud', endpoint: '/inference/v1' },
  { name: 'Hugging Face', kind: 'cloud', endpoint: 'Router /v1' },
  { name: 'NVIDIA NIM', kind: 'cloud', endpoint: '/v1' },
  { name: 'Ollama', kind: 'local', endpoint: '127.0.0.1:11434/v1' },
  { name: 'LM Studio', kind: 'local', endpoint: '127.0.0.1:1234/v1' },
];

const ROLES = [
  { name: 'Coder', duty: 'Önce okur, sonra küçük ve geri alınabilir yamalar ister.', perms: ['file', 'terminal', 'search'], when: 'her zaman' },
  { name: 'Tester', duty: 'Uygulamayı ayağa kaldırır, test koşar; kanıtsız başarı iddiasını kabul etmez.', perms: ['terminal', 'test', 'search'], when: 'her zaman' },
  { name: 'Debugger', duty: 'Tamirci değil, dedektif: kök neden → minimal yama → yeniden test.', perms: ['file', 'terminal', 'test'], when: 'hata olunca' },
  { name: 'Helper', duty: 'Doküman ve araştırma desteği verir; yapılmış gibi rapor vermez.', perms: ['search'], when: 'hata olunca' },
];

const FAQS = [
  {
    q: '“Sınırsız” gerçekten sınırsız kullanım mı sağlıyor?',
    a: 'Hayır ve bunu saklamıyoruz. Sınırsız olan şey senin ekleyebileceğin ajan ve anahtar sayısı. Rotasyon ve cooldown, kota dolması ya da ağ kesintisinin etkisini azaltır; sağlayıcı kotasını büyütmez.',
  },
  {
    q: 'API anahtarım nereye yazılıyor?',
    a: 'config.json yalnızca kimlik, model ve enabled bilgisi tutar. Gerçek secret’lar keys.json’a yazılır; bu dosya .gitignore ile repo dışında kalır ve loglara basılmaz.',
  },
  {
    q: 'İnternet kesilirse tamamen mi durur?',
    a: 'Hayır. Bulut anahtarlarının hepsi beklemedeyse (cooldown) runner, max_wait kadar bekleyip yapılandırdıysan kendi model adıyla Ollama veya LM Studio’ya düşer. Bağlantı dönünce bulut yeniden öncelikli olur.',
  },
  {
    q: 'Bir şey ters giderse yapılan değişiklikler geri alınabilir mi?',
    a: 'Evet. Checkpoint; state.json, HANDOFF.md ve git diff’i saklar. Rollback önce ters yamayı denetler (git apply --reverse --check); temiz uygulanmazsa dosyalar yerinde kalır.',
  },
  {
    q: 'Ajan kendi kendine komut çalıştırabilir mi?',
    a: 'Varsayılan olarak hayır. Shell ve dosya işlemleri onay kuyruğuna girer; tehlikeli ve workspace dışı işlemler ayrıca işaretlenir. --yes bile bu iki kategoriyi atlamaz.',
  },
];

/* ------------------------------------------------------------------ */
/*  Küçük yardımcılar                                                  */
/* ------------------------------------------------------------------ */

function CountUp({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: '-40px' });
  const reduce = useReducedMotion();
  const [n, setN] = useState(reduce ? value : 0);
  useEffect(() => {
    if (!inView || reduce) { setN(value); return; }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - t0) / 1100);
      setN(Math.round(value * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, value, reduce]);
  return <span ref={ref}>{n}</span>;
}

function Reveal({ children, delay = 0, className }: { children: React.ReactNode; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 28, filter: 'blur(6px)' }}
      whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

function SectionHead({ eyebrow, title, sub }: { eyebrow: string; title: React.ReactNode; sub?: string }) {
  const reduce = useReducedMotion();
  return (
    <Reveal className="section-head">
      <p className="eyebrow">{eyebrow}</p>
      <h2>{title}</h2>
      <motion.span
        className="head-rule"
        initial={reduce ? false : { scaleX: 0 }}
        whileInView={{ scaleX: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.8, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
      />
      {sub && <p className="section-sub">{sub}</p>}
    </Reveal>
  );
}

/* ------------------------------------------------------------------ */
/*  Ana uygulama                                                       */
/* ------------------------------------------------------------------ */

export default function App() {
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scrollProgress = useSpring(scrollYProgress, { stiffness: 120, damping: 24, mass: 0.4 });

  const [menuOpen, setMenuOpen] = useState(false);
  const [os, setOs] = useState<OSKey>(() =>
    typeof localStorage !== 'undefined' && localStorage.getItem('coderlost.download.os') === 'windows' ? 'windows' : 'linux',
  );
  const [inspect, setInspect] = useState<PackageKind | null>(null);
  const [busy, setBusy] = useState<PackageKind | null>(null);
  const [progress, setProgress] = useState(0);
  const [downloaded, setDownloaded] = useState<{ filename: string; hash: string } | null>(null);
  const [toast, setToast] = useState('');
  const [accent, setAccent] = useState<AccentId>(() => {
    const saved = localStorage.getItem('coderlost.site.accent');
    return ACCENTS.some((a) => a.id === saved) ? (saved as AccentId) : 'phosphor';
  });

  useEffect(() => { localStorage.setItem('coderlost.download.os', os); }, [os]);
  useEffect(() => { localStorage.setItem('coderlost.site.accent', accent); }, [accent]);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 3600);
    return () => window.clearTimeout(t);
  }, [toast]);

  const notify = (text: string) => setToast(text);
  const copy = async (value: string, label: string) => {
    try { await copyText(value); notify(`${label} kopyalandı`); }
    catch { notify('Kopyalama izni yok'); }
  };

  const download = async (kind: PackageKind) => {
    if (busy) return;
    setBusy(kind);
    setProgress(0);
    try {
      const blob = await createSourcePackage(kind, setProgress);
      const filename = kind === 'desktop' ? 'Coderlost-Desktop-v1.0.0.zip' : 'Coderlost-CLI-v2.0.0.zip';
      saveBlob(blob, filename);
      let hash = '';
      try { hash = await sha256(blob); } catch { hash = ''; }
      setDownloaded({ filename, hash });
      notify(`${filename} indirildi`);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'ZIP hazırlanırken hata oluştu');
    } finally {
      setBusy(null);
      setProgress(100);
    }
  };

  const guide = INSTALL_GUIDES[os];
  const buildCommand = os === 'linux' ? 'bash build.sh' : 'powershell -ExecutionPolicy Bypass -File .\\build.ps1';

  return (
    <div className="site-shell" data-accent={accent}>
      <motion.div className="scroll-progress" style={{ scaleX: scrollProgress }} />
      <a className="skip-link" href="#features">İçeriğe atla</a>

      {/* ---------- Navigasyon ---------- */}
      <header className={scrolled ? "site-nav nav-scrolled" : "site-nav"}>
        <div className="nav-inner">
          <a className="site-brand" href="#top" aria-label="Coderlost ana sayfa">
            <span className="brand-mark">&gt;_</span>
            <span>Coderlost</span>
          </a>
          <nav className="site-links" aria-label="Bölümler">
            <a href="#demo">Canlı demo</a>
            <a href="#features">Özellikler</a>
            <a href="#system">Sistem</a><a href="#terminal">Terminal</a>
            <a href="#providers">Sağlayıcılar</a>
            <a href="#download">İndir</a>
          </nav>
          <div className="nav-actions">
            <div className="theme-switcher" role="group" aria-label="Tema rengi">
              {ACCENTS.map((a) => (
                <button
                  key={a.id} type="button"
                  className={`theme-dot ${accent === a.id ? 'active' : ''}`}
                  style={{ background: a.hex }}
                  onClick={() => setAccent(a.id)}
                  aria-label={`${a.label} tema rengi`}
                  aria-pressed={accent === a.id}
                  title={a.label}
                />
              ))}
            </div>
            <button type="button" className="btn-primary btn-sm" disabled={Boolean(busy)} onClick={() => void download('desktop')}>
              <Download size={15} /> Kaynak ZIP
            </button>
            <button
              type="button" className="menu-btn" aria-label={menuOpen ? 'Menüyü kapat' : 'Menüyü aç'} aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <nav className="mobile-menu" aria-label="Mobil menü" onClick={() => setMenuOpen(false)}>
            <a href="#demo">Canlı demo</a>
            <a href="#features">Özellikler</a>
            <a href="#system">Sistem</a><a href="#terminal">Terminal</a>
            <a href="#providers">Sağlayıcılar</a>
            <a href="#download">İndir</a>
          </nav>
        )}
      </header>

      {/* ---------- Hero + canlı demo ---------- */}
      <section className="hero" id="top">
        <div className="hero-glow" aria-hidden="true" />
        <div className="hero-grid">
          <div className="hero-copy">
            <motion.p
              className="hero-badge"
              initial={reduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
            >
              <span className="live-dot" /> Desktop · CLI · WebSocket köprüsü
            </motion.p>
            <motion.h1
              initial={reduceMotion ? false : { opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            >
              Ajanlar çalışsın,
              <span className="accent-line">siz odakta kalın.</span>
            </motion.h1>
            <motion.p
              className="hero-sub"
              initial={reduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.3 }}
            >
              Coderlost; sınırsız ajan ve API anahtarı havuzuyla çalışan, her adımı
              checkpoint’le kaydeden yerel bir yapay zekâ çalışma alanı. Single modda hız,
              Multi modda kontrollü güç — sohbet balonları değil, durum fişleri ve kanıt.
            </motion.p>
            <motion.div
              className="hero-actions"
              initial={reduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.42 }}
            >
              <button type="button" className="btn-primary" disabled={Boolean(busy)} onClick={() => void download('desktop')}>
                <Download size={17} /> Desktop kaynağını indir
              </button>
              <a className="btn-secondary" href="#terminal">
                <Play size={16} /> Terminali dene
              </a>
            </motion.div>
            <dl className="hero-stats">
              <div><dt><CountUp value={14} /></dt><dd>sağlayıcı kataloğu</dd></div>
              <div><dt><CountUp value={4} /></dt><dd>hazır ajan rolü</dd></div>
              <div><dt>0</dt><dd>CLI için pip paketi</dd></div>
              <div><dt>1</dt><dd>komutla desktop build</dd></div>
            </dl>
          </div>

          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="demo-float-wrap">
              <DemoWindow />
              <div className="float-chip chip-exit" aria-hidden="true"><Check size={13} /> exit=0 · 12 passed</div>
              <div className="float-chip chip-cp" aria-hidden="true"><GitBranch size={13} /> checkpoint kaydedildi</div>
            </div>
          </motion.div>
        </div>
        <a className="hero-scroll" href="#features"><span>Keşfet</span><ArrowDown size={15} /></a>
      </section>

      {/* ---------- Sağlayıcı şeridi ---------- */}
      <div className="marquee" aria-hidden="true">
        <div className="marquee-track">
          {[0, 1].map((copyIndex) => (
            <span className="marquee-group" key={copyIndex}>
              {PROVIDERS.map((p) => <span className="marquee-item" key={`${copyIndex}-${p.name}`}>{p.name}</span>)}
            </span>
          ))}
        </div>
      </div>

      {/* ---------- Özellikler ---------- */}
      <section className="section" id="features">
        <SectionHead
          eyebrow="01 / Neden Coderlost"
          title={<>Az geçmiş.<br />Çok kanıt.</>}
          sub="Başkası “yaptım” der; Coderlost kanıt ister. Test çıkışı, git diff’i ve checkpoint’i olmadan iş bitmiş sayılmaz."
        />
        <div className="features-grid">
          {FEATURES.map((f, i) => (
            <Reveal key={f.title} delay={(i % 3) * 0.08}>
              <article
                className="feature-card"
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
                  e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
                }}
              >
                <span className="feature-icon"><f.icon size={20} /></span>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ---------- Sistem (interaktif sekmeler) ---------- */}
      <section className="section section-alt" id="system">
        <SectionHead
          eyebrow="02 / Sistem"
          title="Sohbet yok. Sadece durum."
          sub="Üç mekanizma, tek disiplin: her şey kayda geçsin, hiçbir şey sessizce kaybolmasın."
        />
        <SystemTabs />
      </section>

      {/* ---------- Canlı terminal ---------- */}
      <section className="section" id="terminal">
        <SectionHead
          eyebrow="03 / Canlı terminal"
          title="Komutları burada dene."
          sub="Bu küçük terminal, gerçek CLI davranışını tarayıcıda simüle eder — aynı komutlar, aynı rapor dili. Gerçek iş bilgisayarındaki kabuk.py ile olur."
        />
        <TerminalSim />
      </section>

      {/* ---------- Sağlayıcılar ---------- */}
      <section className="section" id="providers">
        <SectionHead
          eyebrow="04 / Sağlayıcı havuzu"
          title="14 servis, tek havuz."
          sub="Aynı sağlayıcıya sınırsız anahtar ekle; havuz rotasyon, cooldown ve offline düşüşü otomatik yönetir. Özel OpenAI-uyumlu uç nokta da ekleyebilirsin."
        />
        <ProvidersExplorer />
      </section>

      {/* ---------- Roller ---------- */}
      <section className="section section-alt" id="roles">
        <SectionHead
          eyebrow="05 / Hazır roller"
          title="Dört uzman, tek pipeline."
          sub="Roller config’den düzenlenebilir; koşula bağlı olarak devreye girerler — Debugger ve Helper yalnızca hata olunca sahnede."
        />
        <div className="roles-grid">
          {ROLES.map((role, i) => (
            <Reveal key={role.name} delay={i * 0.07}>
              <article className="role-card">
                <header>
                  <span className="role-avatar"><Bot size={17} /></span>
                  <div>
                    <h3>{role.name}</h3>
                    <span className="role-when">{role.when}</span>
                  </div>
                </header>
                <p>{role.duty}</p>
                <div className="perm-chips">
                  {role.perms.map((perm) => <span className="perm-chip" key={perm}>{perm}</span>)}
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ---------- İndir ---------- */}
      <section className="section" id="download">
        <div className="download-head">
          <SectionHead eyebrow="06 / İndir" title="Kendi makinenizde çalıştırın." />
          <div className="os-tabs" role="group" aria-label="İşletim sistemi seçimi">
            {(Object.keys(INSTALL_GUIDES) as OSKey[]).map((key) => (
              <button type="button" key={key} className={os === key ? 'active' : ''} onClick={() => setOs(key)} aria-pressed={os === key}>
                {key === 'linux' ? <Terminal size={15} /> : <Monitor size={15} />}
                {INSTALL_GUIDES[key].short}
              </button>
            ))}
          </div>
        </div>

        <div className="download-grid">
          <Reveal>
            <article className="artifact-card">
              <header className="artifact-head">
                <span className="artifact-icon">{os === 'linux' ? <Terminal size={22} /> : <Monitor size={22} />}</span>
                <div>
                  <strong>{os === 'linux' ? 'Coderlost Desktop — Linux' : 'Coderlost Desktop — Windows'}</strong>
                  <code>{guide.requirement}</code>
                </div>
              </header>
              <p className="artifact-text">
                Platforma uygun pakete tek tıkla derleyip çalıştırmak için gereken her şey:
                `core/` motoru, FastAPI köprüsü, Electron arayüzü ve işletim sistemine özel başlatıcı.
              </p>
              <div className="artifact-actions">
                <button type="button" className="btn-primary" disabled={Boolean(busy)} onClick={() => void download('desktop')}>
                  <Download size={16} /> {busy === 'desktop' ? `ZIP hazırlanıyor %${progress}` : 'Desktop kaynak ZIP indir'}
                </button>
                <button type="button" className="btn-secondary" onClick={() => setInspect('desktop')}>
                  <Package size={16} /> Paket içeriğine bak
                </button>
              </div>
              <div className="artifact-meta">
                <span>{formatBytes(packageBytes('desktop'))}</span>
                <span>{packageFiles('desktop').length} dosya</span>
                <span>secret içermez</span>
                <span>keys.json dâhil değil</span>
              </div>
              <button type="button" className="btn-ghost" disabled={Boolean(busy)} onClick={() => void download('cli')}>
                <Terminal size={15} /> Yalnızca CLI istersen: Coderlost-CLI-v2.0.0.zip <ArrowRight size={14} />
              </button>
            </article>
          </Reveal>

          <Reveal delay={0.1}>
            <div className="guide-panel">
              <ol className="step-list">
                {guide.steps.map((step, i) => (
                  <li key={step}><span>{i + 1}</span><p>{step}</p></li>
                ))}
              </ol>
              <CommandBlock label="BAŞLAT" command={guide.command} onCopy={copy} />
              <CommandBlock label="CLI KURULUM" command={guide.cliCommand} onCopy={copy} />
              <CommandBlock label="MASAÜSTÜ BUILD" command={buildCommand} onCopy={copy} />
            </div>
          </Reveal>
        </div>

        <AnimatePresence>
          {downloaded && (
            <motion.div
              className="download-proof"
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }}
            >
              <CheckCircle2 size={18} />
              <div>
                <strong>{downloaded.filename}</strong>
                <code>{downloaded.hash ? `SHA-256 ${downloaded.hash}` : 'SHA-256 bu tarayıcıda hesaplanamadı'}</code>
              </div>
              <button type="button" onClick={() => setDownloaded(null)} aria-label="Kapat"><X size={16} /></button>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* ---------- SSS ---------- */}
      <section className="section section-alt" id="faq">
        <SectionHead eyebrow="07 / SSS" title="Aklına takılanlar" />
        <FaqList />
      </section>

      {/* ---------- Footer ---------- */}
      <footer className="site-footer">
        <div className="footer-brand">
          <a className="site-brand" href="#top"><span className="brand-mark">&gt;_</span><span>Coderlost</span></a>
          <p>Dinamik çoklu ajan · API havuzu · checkpoint</p>
        </div>
        <nav className="footer-links" aria-label="Alt bilgi">
          <a href="#demo">Demo</a>
          <a href="#features">Özellikler</a>
          <a href="#providers">Sağlayıcılar</a>
          <a href="#download">İndir</a>
        </nav>
        <button type="button" className="btn-ghost" disabled={Boolean(busy)} onClick={() => void download('cli')}>
          <Terminal size={15} /> CLI ZIP <ArrowRight size={14} />
        </button>
      </footer>

      <BackToTop />
      {busy && (
        <div className="build-progress" role="status" aria-label={`ZIP hazırlanıyor, yüzde ${progress}`}>
          <div style={{ width: `${progress}%` }} />
          <span>ZIP paketleniyor</span><span>%{progress}</span>
        </div>
      )}
      <PackageModal
        kind={inspect}
        onClose={() => setInspect(null)}
        onDownload={(kind) => { setInspect(null); void download(kind); }}
        busy={Boolean(busy)}
      />
      <AnimatePresence>
        {toast && (
          <motion.div className="site-toast" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }}>
            <CheckCircle2 size={16} /> {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Canlı demo penceresi                                               */
/* ------------------------------------------------------------------ */

function DemoWindow() {
  const reduceMotion = useReducedMotion();
  const [mode, setMode] = useState<'single' | 'multi'>('multi');
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(!reduceMotion);
  const steps = DEMOS[mode];
  const current = steps[Math.min(step, steps.length - 1)];
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const onTilt = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reduceMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: -py * 5, y: px * 7 });
  };

  useEffect(() => { setPlaying(!reduceMotion); }, [reduceMotion]);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setStep((s) => (s + 1) % steps.length), 2600);
    return () => window.clearInterval(timer);
  }, [playing, steps.length]);

  const selectMode = (next: 'single' | 'multi') => { setMode(next); setStep(0); };

  return (
    <div
      className="demo-window" id="demo"
      onMouseMove={onTilt}
      onMouseLeave={() => setTilt({ x: 0, y: 0 })}
      style={{
        transform: `perspective(1200px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
        transition: 'transform 0.18s ease-out',
      }}
    >
      <div className="demo-topbar">
        <span className="demo-brand">&gt;_ Coderlost</span>
        <span className="demo-model"><Zap size={13} /> arena-auto</span>
        <span className="live-dot" />
      </div>
      <div className="demo-body">
        <aside className="demo-agents" aria-label="Ajan durumu">
          <header>Ajanlar</header>
          {AGENTS.map((agent) => {
            const state = current.states[agent.id];
            return (
              <div className={`agent-row state-${state}`} key={agent.id}>
                <span className="agent-state">
                  {state === 'done' ? <Check size={12} /> : state === 'active' ? <span className="spinner" /> : <span className="idle-dot" />}
                </span>
                <span className="agent-meta">
                  <strong>{agent.name}</strong>
                  <code>{agent.file}</code>
                </span>
                {state === 'active' && <span className="agent-wave" aria-hidden="true"><i /><i /><i /></span>}
              </div>
            );
          })}
        </aside>

        <div className="demo-main">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${mode}-${step}`}
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.3 }}
            >
              {current.blocks.map((block, i) => <DemoBlockView key={i} block={block} />)}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <div className="demo-progress" aria-hidden="true">
        {steps.map((_, i) => (
          <span key={i} className={`seg ${i < step ? 'done' : ''} ${i === step ? 'active' : ''}`}>
            <i style={i === step ? { animationPlayState: playing ? 'running' : 'paused' } : undefined} />
          </span>
        ))}
      </div>
      <div className="demo-foot">
        <div className="mode-switch" role="group" aria-label="Demo kipi">
          <button type="button" className={mode === 'single' ? 'active' : ''} onClick={() => selectMode('single')} aria-pressed={mode === 'single'}>Single</button>
          <button type="button" className={mode === 'multi' ? 'active' : ''} onClick={() => selectMode('multi')} aria-pressed={mode === 'multi'}>Multi</button>
        </div>
        <div className="demo-dots" role="group" aria-label="Demo adımı">
          {steps.map((_, i) => (
            <button
              type="button" key={i}
              className={`demo-dot ${i === step ? 'active' : ''}`}
              onClick={() => setStep(i)}
              aria-label={`${i + 1}. adım`}
            />
          ))}
        </div>
        <button
          type="button" className="play-btn"
          onClick={() => setPlaying((v) => !v)}
          aria-label={playing ? 'Demoyu duraklat' : 'Demoyu oynat'}
        >
          {playing ? <Pause size={14} /> : <Play size={14} />}
        </button>
        <span className="demo-foot-label">{mode === 'single' ? 'Coder' : 'Pipeline · 4 ajan'}</span>
        <span className="demo-send" aria-hidden="true"><ArrowUp size={15} /></span>
      </div>
    </div>
  );
}

function DemoBlockView({ block }: { block: DemoBlock }) {
  if (block.kind === 'user') {
    return (
      <div className="demo-block block-user">
        <span>sen</span>
        <p>{block.body}</p>
      </div>
    );
  }
  if (block.kind === 'note') {
    return (
      <div className="demo-block block-note">
        <span>{block.agent}</span>
        <code>status: {block.status}</code>
        <p>{block.body}</p>
      </div>
    );
  }
  if (block.kind === 'diff') {
    return (
      <div className="demo-block block-diff">
        <header><FileDiff size={13} /> src/auth/token.ts</header>
        <pre>
          <span className="diff-ctx">@@ -42,7 +42,7 @@</span>{'\n'}
          <span className="diff-del">- const ttl = 60</span>{'\n'}
          <span className="diff-add">+ const ttl = 60 * 60</span>{'\n'}
          <span className="diff-ctx">  return sign(payload, ttl)</span>
        </pre>
      </div>
    );
  }
  if (block.kind === 'terminal') {
    return (
      <div className="demo-block block-terminal">
        <code><Terminal size={13} /> {block.command}</code>
        <strong>{block.result}</strong>
      </div>
    );
  }
  return (
    <div className="demo-block block-done">
      <CheckCircle2 size={16} />
      <p>{block.body}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Sistem sekmeleri                                                   */
/* ------------------------------------------------------------------ */

function SystemTabs() {
  const [tab, setTab] = useState<SystemTabId>('fixture');
  const [approvalState, setApprovalState] = useState<'pending' | 'approved' | 'rejected'>('pending');
  const active = SYSTEM_TABS.find((t) => t.id === tab) ?? SYSTEM_TABS[0];

  return (
    <div className="system-layout">
      <Reveal>
        <div className="system-tabs" role="tablist" aria-label="Sistem mekanizmaları">
          {SYSTEM_TABS.map((t) => (
            <button
              key={t.id} type="button" role="tab" aria-selected={tab === t.id}
              className={`system-tab ${tab === t.id ? 'active' : ''}`}
              onClick={() => { setTab(t.id); if (t.id === 'approval') setApprovalState('pending'); }}
            >
              <t.icon size={18} />
              <span><strong>{t.title}</strong><small>{t.heading}</small></span>
              <ArrowRight size={15} className="system-tab-arrow" />
            </button>
          ))}
        </div>
      </Reveal>

      <Reveal delay={0.08}>
        <div className="system-panel" role="tabpanel">
          <h3>{active.heading}</h3>
          <p>{active.text}</p>
          {tab === 'fixture' && (
            <div className="fixture-rows">
              <div><span>status</span><strong>working</strong></div>
              <div><span>files</span><code>src/auth/token.ts:42-48</code></div>
              <div><span>error</span><code>TokenExpired</code></div>
              <div><span>next</span><code>pytest tests/auth.test.ts</code></div>
            </div>
          )}
          {tab === 'approval' && (
            <div className="approval-card">
              <header>
                <ShieldCheck size={17} />
                <code>npm test</code>
                <span className="badge">workspace içi</span>
                <span className="badge badge-warn">komut onayı</span>
              </header>
              <p>Komut, test paketinizi çalıştıracak. Sonuç ve exit kodu durum fişine kanıt olarak yazılacak.</p>
              {approvalState === 'pending' ? (
                <div className="approval-actions">
                  <button type="button" className="btn-primary btn-sm" onClick={() => setApprovalState('approved')}>
                    <Check size={15} /> Onayla ve çalıştır
                  </button>
                  <button type="button" className="btn-secondary btn-sm" onClick={() => setApprovalState('rejected')}>
                    <X size={15} /> Reddet
                  </button>
                </div>
              ) : (
                <div className={`approval-result ${approvalState}`}>
                  {approvalState === 'approved'
                    ? <><CheckCircle2 size={16} /> Onaylandı — komut koşar, sonuç fişe yazılır.</>
                    : <><RotateCcw size={16} /> Reddedildi — hiçbir şey değişmez, ajan bilgilendirilir.</>}
                  <button type="button" className="btn-ghost btn-sm" onClick={() => setApprovalState('pending')}>Sıfırla</button>
                </div>
              )}
            </div>
          )}
          {tab === 'checkpoint' && (
            <ul className="checkpoint-list">
              <li><code>state.json</code><span>atomik durum kaydı</span></li>
              <li><code>HANDOFF.md</code><span>hedef · bitenler · açık hatalar · sıradaki adım</span></li>
              <li><code>git.diff</code><span>rollback öncesi doğrulanır</span></li>
              <li><code>git-status.txt</code><span>çalışma ağacı özeti</span></li>
            </ul>
          )}
        </div>
      </Reveal>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Sağlayıcı keşfi                                                    */
/* ------------------------------------------------------------------ */

function ProvidersExplorer() {
  const [filter, setFilter] = useState<'all' | 'cloud' | 'local'>('all');
  const [query, setQuery] = useState('');

  const visible = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    return PROVIDERS.filter((p) => (filter === 'all' || p.kind === filter)
      && (!q || `${p.name} ${p.endpoint}`.toLocaleLowerCase('tr-TR').includes(q)));
  }, [filter, query]);

  return (
    <Reveal>
      <div className="pool-bar">
        <div className="pool-track">
          <motion.div
            className="pool-seg pool-cloud"
            initial={{ width: 0 }}
            whileInView={{ width: `${(PROVIDERS.filter((p) => p.kind === 'cloud').length / PROVIDERS.length) * 100}%` }}
            viewport={{ once: true }}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          />
          <motion.div
            className="pool-seg pool-local"
            initial={{ width: 0 }}
            whileInView={{ width: `${(PROVIDERS.filter((p) => p.kind === 'local').length / PROVIDERS.length) * 100}%` }}
            viewport={{ once: true }}
            transition={{ duration: 0.9, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
          />
        </div>
        <div className="pool-labels">
          <span>{PROVIDERS.filter((p) => p.kind === 'cloud').length} bulut — rotasyon + cooldown</span>
          <span>{PROVIDERS.filter((p) => p.kind === 'local').length} yerel — offline yedek</span>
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
        {visible.map((p) => (
          <motion.article
            layout
            key={p.name}
            className="provider-card"
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
          >
            <header>
              <span className="provider-icon">{p.kind === 'local' ? <Cpu size={17} /> : <KeyRound size={17} />}</span>
              <strong>{p.name}</strong>
              <span className={`provider-kind ${p.kind === 'local' ? 'kind-local' : ''}`}>
                {p.kind === 'local' ? 'yerel' : 'bulut'}
              </span>
            </header>
            <code>{p.endpoint}</code>
          </motion.article>
        ))}
        </AnimatePresence>
        {visible.length === 0 && <p className="providers-empty">Sonuç yok — filtreyi temizleyip tekrar dene.</p>}
      </div>
    </Reveal>
  );
}

/* ------------------------------------------------------------------ */
/*  SSS                                                                */
/* ------------------------------------------------------------------ */

function FaqList() {
  const [open, setOpen] = useState(0);
  return (
    <Reveal>
      <div className="faq-list">
        {FAQS.map((item, i) => {
          const isOpen = open === i;
          return (
            <div className={`faq-item ${isOpen ? 'open' : ''}`} key={item.q}>
              <button
                type="button" className="faq-q"
                onClick={() => setOpen(isOpen ? -1 : i)}
                aria-expanded={isOpen}
              >
                <span>{item.q}</span>
                <ChevronDown size={18} className="faq-chevron" />
              </button>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    className="faq-a"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.28, ease: 'easeOut' }}
                  >
                    <p>{item.a}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </Reveal>
  );
}

/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/*  Başa dön butonu                                                    */
/* ------------------------------------------------------------------ */

function BackToTop() {
  const reduce = useReducedMotion();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > 750);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <AnimatePresence>
      {show && (
        <motion.button
          type="button" className="back-top" aria-label="Başa dön"
          initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 14 }}
          onClick={() => window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })}
        >
          <ChevronUp size={20} />
        </motion.button>
      )}
    </AnimatePresence>
  );
}

/* ------------------------------------------------------------------ */
/*  Canlı terminal simülasyonu (tarayıcıda, gerçek core olmadan)       */
/* ------------------------------------------------------------------ */

type TermLine = { id: number; text: string; kind: 'cmd' | 'out' | 'ok' | 'err' | 'dim' };

const TERM_EXAMPLES = [
  'help',
  'run "auth hatasını düzelt" --mode pipeline',
  'agents list',
  'pool list',
  'handoff',
  'checkpoint list',
];

function TerminalSim() {
  const reduceMotion = useReducedMotion();
  const bodyRef = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);
  const idRef = useRef(2);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState('');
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
        { text: '  handoff                                      HANDOFF.md özeti', kind: 'out' },
        { text: '  checkpoint list | checkpoint create          Checkpoint işlemleri', kind: 'out' },
        { text: '  clear                                        Ekranı temizle', kind: 'out' },
      ]);
    } else if (lower.startsWith('run')) {
      const mode = /--mode\s+(\w+)/.exec(lower)?.[1] ?? 'pipeline';
      schedule([
        { delay: 350, text: `[runner] mode=${mode} · workspace=. · model: arena-auto`, kind: 'dim' },
        { delay: 1000, text: 'Coder   status: working → files: [patch] src/auth/token.ts:42-48', kind: 'out' },
        { delay: 1700, text: 'Onay    npm test çalıştırılsın mı? → onaylandı (workspace içi)', kind: 'out' },
        { delay: 2350, text: 'Tester  status: done · exit=0 · 12 passed', kind: 'ok' },
        { delay: 2850, text: '✓ checkpoint kaydedildi · HANDOFF.md ve state.json güncellendi', kind: 'ok' },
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
        { text: 'Hedef: auth akışındaki hatayı düzelt', kind: 'out' },
        { text: 'Bitenler: token.ts yaması uygulandı', kind: 'out' },
        { text: 'Açık Hatalar: —', kind: 'out' },
        { text: 'Sıradaki Adım: pytest tests/auth.test.ts', kind: 'out' },
      ]);
    } else if (lower.startsWith('checkpoint create')) {
      schedule([
        { delay: 350, text: '[handoff] state.json + HANDOFF.md yazılıyor…', kind: 'dim' },
        { delay: 950, text: '✓ git.diff ve git-status.txt snapshot’a eklendi', kind: 'out' },
        { delay: 1400, text: '✓ checkpoint oluşturuldu: .kabuk/checkpoints/cp-sim/', kind: 'ok' },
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
        <aside className="term-side" aria-label="Komut ipuçları">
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

function CommandBlock({ label, command, onCopy }: { label: string; command: string; onCopy: (v: string, l: string) => Promise<void> }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const handle = async () => {
    await onCopy(command, label);
    setCopied(true);
    timer.current = window.setTimeout(() => setCopied(false), 1600);
  };
  return (
    <div className="command-block">
      <header>
        <span>{label}</span>
        <button
          type="button"
          className={copied ? 'copied' : undefined}
          onClick={() => void handle()}
        >
          {copied ? <><Check size={13} /> Kopyalandı</> : <><Clipboard size={13} /> Kopyala</>}
        </button>
      </header>
      <code>{command}</code>
    </div>
  );
}
