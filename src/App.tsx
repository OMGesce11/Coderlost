import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion, useReducedMotion, useScroll, useSpring } from 'framer-motion';
import {
  ArrowDown, ArrowRight, Bot, Check, CheckCircle2, ChevronUp, Clipboard,
  Download, GitBranch, Infinity as InfinityIcon, KeyRound, Layers, Menu,
  Monitor, Package, Play, ShieldCheck, Terminal, X,
} from 'lucide-react';
import PackageModal from './components/PackageModal';
import DemoWindow from './components/DemoWindow';
import FaqList from './components/FaqList';
import ProvidersExplorer, { PROVIDERS } from './components/ProvidersExplorer';
import { CountUp, Reveal, SectionHead } from './components/Reveal';
import SystemTabs from './components/SystemTabs';
import TerminalSim from './components/TerminalSim';
import DownloadPage from './components/DownloadPage';
import DocsPage from './components/DocsPage';
import { APPIMAGE_URL, DOCS_URL, SETUP_EXE_URL } from './links';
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

const ROLES = [
  { name: 'Coder', duty: 'Önce okur, sonra küçük ve geri alınabilir yamalar ister.', perms: ['file', 'terminal', 'search'], when: 'her zaman' },
  { name: 'Tester', duty: 'Uygulamayı ayağa kaldırır, test koşar; kanıtsız başarı iddiasını kabul etmez.', perms: ['terminal', 'test', 'search'], when: 'her zaman' },
  { name: 'Debugger', duty: 'Tamirci değil, dedektif: kök neden → minimal yama → yeniden test.', perms: ['file', 'terminal', 'test'], when: 'hata olunca' },
  { name: 'Helper', duty: 'Doküman ve araştırma desteği verir; yapılmış gibi rapor vermez.', perms: ['search'], when: 'hata olunca' },
];

/* ------------------------------------------------------------------ */
/*  Küçük yardımcılar                                                  */
/*  Ana uygulama                                                       */
/* ------------------------------------------------------------------ */

/* Yol/host tabanlı görünüm: /download sayfası, docs alt alan adı veya /docs yolu. */
function currentRoute(): 'home' | 'download' | 'docs' {
  if (typeof window === 'undefined') return 'home';
  const firstLabel = window.location.hostname.split('.')[0] ?? '';
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (firstLabel.startsWith('docs') || firstLabel.includes('-docs') || path === '/docs' || path.startsWith('/docs/')) {
    return 'docs';
  }
  return path === '/download' ? 'download' : 'home';
}

export default function App() {
  const route = currentRoute();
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

  if (route === 'download') return <DownloadPage />;
  if (route === 'docs') return <DocsPage />;

  return (
    <MotionConfig reducedMotion="user">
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
            <a href={DOCS_URL}>Docs</a>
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
            <a className="btn-primary btn-sm" href="/download">
              <Download size={15} /> İndir
            </a>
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
            <a href={DOCS_URL}>Docs</a>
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
              <a className="btn-primary" href={APPIMAGE_URL} download>
                <Download size={17} /> AppImage indir
              </a>
              <a className="btn-secondary" href={SETUP_EXE_URL} download>
                <Monitor size={16} /> Windows .exe
              </a>
              <a className="btn-ghost" href="#terminal">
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
                <a
                  className="btn-primary"
                  href={os === 'linux' ? APPIMAGE_URL : SETUP_EXE_URL}
                  download
                >
                  <Download size={16} /> {os === 'linux' ? 'AppImage indir · 146 MB' : 'Windows .exe indir · 104 MB'}
                </a>
                <button type="button" className="btn-secondary" disabled={Boolean(busy)} onClick={() => void download('desktop')}>
                  <Download size={16} /> {busy === 'desktop' ? `ZIP hazırlanıyor %${progress}` : 'Desktop kaynak ZIP indir'}
                </button>
                <button type="button" className="btn-ghost" onClick={() => setInspect('desktop')}>
                  <Package size={16} /> Paket içeriğine bak
                </button>
              </div>
              <p className="artifact-text">
                {os === 'linux'
                  ? 'Hazır AppImage: indir, chmod +x yap ve çalıştır. Python kurulumu gerekmez.'
                  : 'Hazır kurulum: Setup .exe kullanıcı bazlı kurulur. Python kurulumu gerekmez.'}
              </p>
              <div className="artifact-meta">
                <span>{os === 'linux' ? 'Hazır AppImage · 146 MB' : 'Hazır Setup .exe · 104 MB'}</span>
                <span>GitHub Release</span>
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
          <a href="/download">İndirme sayfası</a>
          <a href={DOCS_URL}>Docs</a>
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
    </MotionConfig>
  );
}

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
