import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import {
  ArrowDown, ArrowRight, Check, CheckCircle2, ChevronRight, Clipboard, Code2,
  Download, FileCode2, FileDiff, GitBranch, Monitor, Package, ShieldCheck, Terminal, X, Zap,
} from 'lucide-react';
import PackageModal from './components/PackageModal';
import { copyText, createSourcePackage, saveBlob, sha256 } from './download/download';
import { INSTALL_GUIDES, formatBytes, packageBytes, type OSKey, type PackageKind } from './download/files';

type DownloadResult = { filename: string; hash: string } | null;

const agentPreview = [
  { id: 'coder', name: 'Coder', file: 'src/auth/token.ts' },
  { id: 'tester', name: 'Tester', file: 'tests/auth.test.ts' },
  { id: 'debugger', name: 'Debugger', file: 'src/auth/session.ts' },
  { id: 'helper', name: 'Helper', file: 'docs/auth.md' },
];

const architecture = [
  { icon: FileCode2, index: '01', title: 'Düşük token', text: 'status / files / error / next · git diff · satır aralığı' },
  { icon: Zap, index: '02', title: 'arena-auto', text: 'API anahtarı → gerçek model keşfi → otomatik seçim' },
  { icon: GitBranch, index: '03', title: 'Yerel köprü', text: 'FastAPI · WebSocket · 127.0.0.1 · otomatik boş port' },
  { icon: ShieldCheck, index: '04', title: 'Handoff', text: '6K bağlam · budanan loglar · state.json · checkpoint' },
];

export default function App() {
  const [os, setOS] = useState<OSKey>(() => (localStorage.getItem('coderlost.download.os') === 'windows' ? 'windows' : 'linux'));
  const [previewMode, setPreviewMode] = useState<'single' | 'multi'>('single');
  const [inspect, setInspect] = useState<PackageKind | null>(null);
  const [busy, setBusy] = useState<PackageKind | null>(null);
  const [progress, setProgress] = useState(0);
  const [downloaded, setDownloaded] = useState<DownloadResult>(null);
  const [toast, setToast] = useState('');
  const heroRef = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ['start start', 'end start'] });
  const previewScale = useTransform(scrollYProgress, [0, 1], [1, .88]);
  const previewY = useTransform(scrollYProgress, [0, 1], [0, 100]);
  const heroOpacity = useTransform(scrollYProgress, [0, 1], [1, .2]);
  const guide = INSTALL_GUIDES[os];
  const buildCommand = os === 'linux' ? 'bash build.sh' : 'powershell -ExecutionPolicy Bypass -File .\\build.ps1';
  const hashCommand = os === 'linux' ? 'sha256sum Coderlost-x86_64.AppImage' : 'Get-FileHash .\\Coderlost-Setup-x64.exe -Algorithm SHA256';
  const logCommand = os === 'linux' ? 'tail -f "${XDG_STATE_HOME:-$HOME/.local/state}/coderlost/logs/coderlost.log"' : 'Get-Content "$env:APPDATA\\Coderlost\\logs\\coderlost.log" -Wait';

  useEffect(() => { localStorage.setItem('coderlost.download.os', os); }, [os]);
  useEffect(() => { if (!toast) return; const timer = window.setTimeout(() => setToast(''), 3600); return () => window.clearTimeout(timer); }, [toast]);
  const notify = (text: string) => { setToast(text); };
  const copy = async (value: string, label: string) => {
    try { await copyText(value); notify(`${label} kopyalandı`); } catch { notify('Kopyalama izni yok'); }
  };
  const download = async (kind: PackageKind) => {
    if (busy) return;
    setBusy(kind); setProgress(0);
    try {
      const blob = await createSourcePackage(kind, setProgress);
      const filename = kind === 'desktop' ? 'Coderlost-Desktop-v1.0.0.zip' : 'Coderlost-CLI-v2.0.0.zip';
      saveBlob(blob, filename);
      let hash = '';
      try { hash = await sha256(blob); } catch { hash = ''; }
      setDownloaded({ filename, hash }); notify(filename);
    } catch (error) { notify(error instanceof Error ? error.message : 'ZIP hatası'); }
    finally { setBusy(null); setProgress(100); }
  };

  return <div className="site-shell">
    <nav className="site-nav"><a className="site-brand" href="#top"><span>&gt;_</span>Coderlost</a><div className="site-links"><a href="#preview">Önizleme</a><a href="#architecture">Mimari</a><a href="#download">İndir</a></div><button type="button" className="nav-source" onClick={() => void download('desktop')}><Package size={13} />Kaynak</button></nav>

    <motion.section id="top" ref={heroRef} className="modern-hero" style={reduceMotion ? undefined : { opacity: heroOpacity }}>
      <div className="hero-backdrop" aria-hidden="true"><span /><span /><span /></div>
      <div className="modern-hero-grid">
        <motion.div className="modern-hero-copy" initial={reduceMotion ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .65, ease: [0.22, 1, 0.36, 1] }}>
          <div className="hero-kicker"><span className="live-dot" />DESKTOP · FASTAPI · WEBSOCKET</div>
          <h1>{['Ajanlar çalışsın.', 'Siz odakta kalın.'].map((line, index) => <span className="headline-mask" key={line}><motion.span initial={reduceMotion ? false : { y: '110%' }} animate={{ y: 0 }} transition={{ delay: .1 + index * .1, duration: .7, ease: [0.22, 1, 0.36, 1] }}>{line}</motion.span></span>)}</h1>
          <motion.p initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: .45 }}>Single odaklı hız, Multi kontrollü güç. Düşük tokenlı yerel ajan çalışma alanı.</motion.p>
          <motion.div className="hero-actions" initial={reduceMotion ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .55 }}><a className="primary-cta" href="Coderlost-x86_64.AppImage" download><Download size={15} />Linux · AppImage</a><a className="secondary-cta" href="#windows-build"><Monitor size={15} />Windows · .exe</a><button type="button" className="text-cta" onClick={() => void download('desktop')}><Code2 size={15} />Kaynak<ArrowRight size={13} /></button></motion.div>
          <div className="hero-meta"><span><Check size={12} />Yerel core</span><span><Check size={12} />Otomatik model</span><span><Check size={12} />Düşük token</span></div>
        </motion.div>

        <motion.div className="product-frame" id="preview" style={reduceMotion ? undefined : { scale: previewScale, y: previewY }} initial={reduceMotion ? false : { opacity: 0, x: 28 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: .2, duration: .8, ease: [0.22, 1, 0.36, 1] }}>
          <div className="frame-topbar"><span className="frame-brand">&gt;_ Coderlost</span><span className="frame-model"><Zap size={10} />arena-auto</span><span className="live-dot" /></div>
          <div className="frame-body">
            <aside className="preview-agents"><header>AJANLAR</header>{agentPreview.map((agent, index) => {
              const active = previewMode === 'single' ? index === 0 : index === 1;
              const done = previewMode === 'single' ? false : index === 0;
              return <motion.div layout key={agent.id} className={`preview-agent ${active ? 'active' : ''} ${done ? 'done' : ''}`}><span className="agent-state">{done ? <Check size={10} /> : active ? <span className="spinner" /> : <span className="idle-dot" />}</span><div><strong>{agent.name}</strong><code>{agent.file}</code></div>{active && <span className="agent-wave"><i /><i /><i /></span>}</motion.div>;
            })}</aside>
            <main className="preview-chat"><div className="preview-user"><span>sen</span><p>auth akışındaki hatayı düzelt</p></div><div className="preview-note"><span>{previewMode === 'single' ? 'Coder' : 'Tester'}</span><code>{previewMode === 'single' ? 'status: working' : 'status: testing'}</code><p>{previewMode === 'single' ? 'next: token.ts' : 'next: auth.test.ts'}</p></div><div className="preview-diff"><header><FileDiff size={11} />src/auth/token.ts</header><pre>{'@@ -42,7 +42,7 @@\n- const ttl = 60\n+ const ttl = 60 * 60\n  return sign(payload, ttl)'}</pre></div><div className="preview-terminal"><span>git diff --check</span><code>exit=0</code></div></main>
          </div>
          <div className="frame-prompt"><div className="preview-mode"><button className={previewMode === 'single' ? 'active' : ''} onClick={() => setPreviewMode('single')}>Single</button><button className={previewMode === 'multi' ? 'active' : ''} onClick={() => setPreviewMode('multi')}>Multi</button></div><span>{previewMode === 'single' ? 'Coder' : 'Pipeline · 4'}</span><ArrowUpIcon /></div>
        </motion.div>
      </div>
      <a href="#architecture" className="hero-scroll"><span>MİMARİ</span><ArrowDown size={13} /></a>
    </motion.section>

    <section className="architecture-section" id="architecture"><div className="architecture-heading"><p>01 / MİMARİ</p><h2>Az geçmiş.<br />Çok kanıt.</h2></div><div className="architecture-list">{architecture.map((item) => <article key={item.index}><span>{item.index}</span><item.icon size={18} /><h3>{item.title}</h3><p>{item.text}</p></article>)}</div></section>

    <section className="token-section"><div className="token-copy"><p>02 / DURUM FİŞİ</p><h2>Sohbet yok.<br />Sadece durum.</h2></div><div className="status-document"><div><span>status</span><strong>working</strong></div><div><span>files</span><code>src/auth/token.ts:42-48</code></div><div><span>error</span><code>TokenExpired</code></div><div><span>next</span><code>pytest tests/auth.test.ts</code></div></div></section>

    <section className="download-section" id="download"><div className="download-heading"><p>03 / İNDİR</p><h2>Kendi makineniz.</h2><div className="os-tabs" role="group" aria-label="İşletim sistemi">{(Object.keys(INSTALL_GUIDES) as OSKey[]).map((key) => <button type="button" key={key} className={os === key ? 'active' : ''} onClick={() => setOS(key)}>{key === 'linux' ? <Terminal size={13} /> : <Monitor size={13} />}{INSTALL_GUIDES[key].short}</button>)}</div></div><div className="download-workbench">
      <div className="artifact-panel"><header><span>{os === 'linux' ? <Terminal size={20} /> : <Monitor size={20} />}</span><div><strong>{os === 'linux' ? 'Coderlost-x86_64.AppImage' : 'Coderlost-Setup-x64.exe'}</strong><code>v1.0.0 · backend dahil</code></div></header>{os === 'linux' ? <a className="primary-cta" href="Coderlost-x86_64.AppImage" download><Download size={15} />AppImage indir</a> : <button type="button" className="primary-cta" onClick={() => void download('desktop')}><Download size={15} />Desktop kaynak ZIP</button>}<button type="button" className="text-cta" onClick={() => setInspect('desktop')}><Package size={14} />Paket içeriği<ChevronRight size={12} /></button><div className="artifact-meta"><span>{formatBytes(packageBytes('desktop'))}</span><span>secret yok</span><span>Python gerekmez</span></div></div>
      <div className="command-panel"><CommandBlock label="DERLE" command={buildCommand} onCopy={copy} /><CommandBlock label="SHA256" command={hashCommand} onCopy={copy} /><CommandBlock label="LOG" command={logCommand} onCopy={copy} /></div>
    </div><div id="windows-build" className="build-note"><span>{os === 'linux' ? 'build.sh' : 'build.ps1'}</span><code>{guide.command}</code><button type="button" onClick={() => void download('desktop')}><Download size={13} />Kaynak</button></div>
    <AnimatePresence>{downloaded && <motion.div className="download-proof" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}><CheckCircle2 size={15} /><div><strong>{downloaded.filename}</strong><code>{downloaded.hash ? `SHA256 ${downloaded.hash}` : 'SHA256 hesaplanamadı'}</code></div><button type="button" onClick={() => setDownloaded(null)}><X size={13} /></button></motion.div>}</AnimatePresence>
    </section>

    <footer className="site-footer"><a className="site-brand" href="#top"><span>&gt;_</span>Coderlost</a><div><a href="#preview">Önizleme</a><a href="#architecture">Mimari</a><a href="#download">İndir</a></div><button type="button" className="text-cta" onClick={() => void download('cli')}><Terminal size={13} />CLI ZIP<ArrowRight size={12} /></button></footer>
    {busy && <div className="build-progress"><div style={{ width: `${progress}%` }} /><span>ZIP</span><span>%{progress}</span></div>}
    <PackageModal kind={inspect} onClose={() => setInspect(null)} onDownload={(kind) => { setInspect(null); void download(kind); }} busy={Boolean(busy)} />
    <AnimatePresence>{toast && <motion.div className="site-toast" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}><CheckCircle2 size={14} />{toast}</motion.div>}</AnimatePresence>
  </div>;
}

function CommandBlock({ label, command, onCopy }: { label: string; command: string; onCopy: (value: string, label: string) => void }) {
  return <div className="command-block"><header><span>{label}</span><button type="button" onClick={() => void onCopy(command, label)}><Clipboard size={12} />Kopyala</button></header><code>{command}</code></div>;
}

function ArrowUpIcon() {
  return <span className="arrow-up-icon">↑</span>;
}
