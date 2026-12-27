import { useState } from 'react';
import { MotionConfig } from 'framer-motion';
import {
  ArrowLeft, Check, CheckCircle2, Clipboard, Download,
  ExternalLink, Monitor, Package, Terminal,
} from 'lucide-react';
import {
  APPIMAGE_URL, DOCS_URL, REPO_URL, RELEASE_PAGE_URL, SETUP_EXE_URL, storedAccent,
} from '../links';
import { copyText, createSourcePackage, saveBlob, sha256 } from '../download/download';
import {
  INSTALL_GUIDES, formatBytes, packageBytes, packageFiles,
  type OSKey, type PackageKind,
} from '../download/files';

function CodeRow({
  label, command, copied, onCopy,
}: {
  label: string;
  command: string;
  copied: boolean;
  onCopy: (label: string, command: string) => void;
}) {
  return (
    <div className="code-row">
      <span className="code-row-label">{label}</span>
      <code>{command}</code>
      <button
        type="button"
        className="code-copy"
        onClick={() => onCopy(label, command)}
        aria-label={`${label} komutunu kopyala`}
      >
        {copied ? <Check size={15} /> : <Clipboard size={15} />}
      </button>
    </div>
  );
}

export default function DownloadPage() {
  const [accent] = useState(storedAccent);
  const [os, setOs] = useState<OSKey>('linux');
  const [busy, setBusy] = useState<PackageKind | null>(null);
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState<{ filename: string; hash: string } | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState<string | null>(null);

  const guide = INSTALL_GUIDES[os];
  const buildCommand = os === 'linux' ? 'bash build.sh' : 'powershell -ExecutionPolicy Bypass -File .\\build.ps1';

  const copy = (label: string, command: string) => {
    void copyText(command)
      .then(() => {
        setCopied(label);
        window.setTimeout(() => setCopied((c) => (c === label ? null : c)), 1800);
      })
      .catch(() => undefined);
  };

  const runDownload = async (kind: PackageKind) => {
    if (busy) return;
    setBusy(kind);
    setProgress(0);
    setDone(null);
    setError('');
    try {
      const blob = await createSourcePackage(kind, setProgress);
      const filename = kind === 'desktop' ? 'Coderlost-Desktop-v1.0.0.zip' : 'Coderlost-CLI-v2.0.0.zip';
      saveBlob(blob, filename);
      let hash = '';
      try { hash = await sha256(blob); } catch { hash = ''; }
      setDone({ filename, hash });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ZIP hazırlanırken hata oluştu.');
    } finally {
      setBusy(null);
      setProgress(100);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="site-shell page-shell" data-accent={accent}>
        <header className="page-top">
          <div className="page-top-inner">
            <a className="site-brand" href="/" aria-label="Coderlost ana sayfa">
              <span className="brand-mark">&gt;_</span>
              <span>Coderlost</span>
            </a>
            <nav className="page-top-links" aria-label="Sayfa bağlantıları">
              <a href="/"><ArrowLeft size={15} /> Ana sayfa</a>
              <a href={DOCS_URL}>Docs</a>
              <a href={REPO_URL} target="_blank" rel="noreferrer"><ExternalLink size={15} /> GitHub</a>
            </nav>
          </div>
        </header>

        <main className="page-wrap">
          <p className="page-eyebrow">İNDİR</p>
          <h1 className="page-title">
            Coderlost'u indir,<br />
            <span className="accent-line">hemen çalıştır.</span>
          </h1>
          <p className="page-sub">
            Hazır paketler Python/FastAPI backend'iyle birlikte gelir — kurulumla uğraşmadan
            doğrudan kullan. Kaynaktan derlemek istersen kaynak ZIP'leri de aşağıda.
          </p>

          <div className="dl-grid">
            <article className="artifact-card dl-card">
              <header className="artifact-head">
                <span className="artifact-icon"><Terminal size={22} /></span>
                <div>
                  <strong>Coderlost Desktop — Linux</strong>
                  <code>AppImage · x86_64</code>
                </div>
              </header>
              <p className="artifact-text">
                Tek dosya, kurulum yok. İndirin, çalıştırılabilir yapın ve başlatın;
                Electron arayüzü ile Python köprüsü paketle birlikte gelir.
              </p>
              <div className="dl-steps" aria-label="Çalıştırma adımları">
                <span>1 · İndir</span>
                <span>2 · chmod +x</span>
                <span>3 · Çalıştır</span>
              </div>
              <div className="artifact-actions">
                <a className="btn-primary" href={APPIMAGE_URL} download>
                  <Download size={16} /> AppImage indir · 146 MB
                </a>
              </div>
              <div className="artifact-meta">
                <span>tek dosya paket</span>
                <span>Python gerekmez</span>
                <span>x86_64</span>
              </div>
            </article>

            <article className="artifact-card dl-card">
              <header className="artifact-head">
                <span className="artifact-icon"><Monitor size={22} /></span>
                <div>
                  <strong>Coderlost Desktop — Windows</strong>
                  <code>Setup .exe · NSIS · x86_64</code>
                </div>
              </header>
              <p className="artifact-text">
                Kullanıcı bazlı kurulum (yönetici gerekmez), masaüstü ve Başlat menüsü
                kısayollarıyla gelir. Kurulum dizini değiştirilebilir.
              </p>
              <div className="dl-steps" aria-label="Kurulum adımları">
                <span>1 · İndir</span>
                <span>2 · Kur</span>
                <span>3 · Başlat</span>
              </div>
              <div className="artifact-actions">
                <a className="btn-primary" href={SETUP_EXE_URL} download>
                  <Download size={16} /> Windows .exe indir · 104 MB
                </a>
              </div>
              <div className="artifact-meta">
                <span>NSIS kurulumu</span>
                <span>Python gerekmez</span>
                <span>x86_64</span>
              </div>
            </article>
          </div>

          <section className="artifact-card dl-source" aria-labelledby="kaynak-baslik">
            <header className="artifact-head">
              <span className="artifact-icon"><Package size={22} /></span>
              <div>
                <strong id="kaynak-baslik">Kaynak paketleri (ZIP)</strong>
                <code>tarayıcıda anlık üretilir · secret içermez</code>
              </div>
            </header>
            <p className="artifact-text">
              Kaynaktan derlemek veya sadece CLI ile çalışmak isteyenler için.
              Masaüstü paketi <code>core/</code> motorunu, FastAPI köprüsünü, Electron
              arayüzünü ve işletim sistemine özel başlatıcıları içerir.
            </p>
            <div className="artifact-actions">
              <button type="button" className="btn-primary" disabled={Boolean(busy)} onClick={() => void runDownload('desktop')}>
                <Download size={16} /> {busy === 'desktop' ? `ZIP hazırlanıyor %${progress}` : `Desktop kaynak ZIP · ${formatBytes(packageBytes('desktop'))}`}
              </button>
              <button type="button" className="btn-secondary" disabled={Boolean(busy)} onClick={() => void runDownload('cli')}>
                <Terminal size={16} /> {busy === 'cli' ? `ZIP hazırlanıyor %${progress}` : `CLI ZIP · ${formatBytes(packageBytes('cli'))}`}
              </button>
            </div>
            <div className="artifact-meta">
              <span>{packageFiles('desktop').length} dosya</span>
              <span>keys.json dâhil değil</span>
              <span>secret içermez</span>
            </div>
            {done && (
              <div className="download-proof" role="status">
                <CheckCircle2 size={18} />
                <div>
                  <strong>{done.filename}</strong>
                  <code>{done.hash ? `SHA-256 ${done.hash}` : 'SHA-256 bu tarayıcıda hesaplanamadı'}</code>
                </div>
              </div>
            )}
            {error && <p className="dl-error" role="alert">{error}</p>}
          </section>

          <section className="dl-guide" aria-labelledby="guide-baslik">
            <h2 id="guide-baslik" className="page-h2">Kaynaktan çalıştırma</h2>
            <div className="os-tabs" role="group" aria-label="İşletim sistemi seçimi">
              {(Object.keys(INSTALL_GUIDES) as OSKey[]).map((key) => (
                <button type="button" key={key} className={os === key ? 'active' : ''} onClick={() => setOs(key)} aria-pressed={os === key}>
                  {key === 'linux' ? <Terminal size={15} /> : <Monitor size={15} />}
                  {INSTALL_GUIDES[key].short}
                </button>
              ))}
            </div>
            <p className="page-note">{guide.requirement}</p>
            <ol className="step-list">
              {guide.steps.map((step, i) => (
                <li key={step}><span>{i + 1}</span><p>{step}</p></li>
              ))}
            </ol>
            <CodeRow label="BAŞLAT" command={guide.command} copied={copied === 'BAŞLAT'} onCopy={copy} />
            <CodeRow label="CLI KURULUM" command={guide.cliCommand} copied={copied === 'CLI KURULUM'} onCopy={copy} />
            <CodeRow label="MASAÜSTÜ BUILD" command={buildCommand} copied={copied === 'MASAÜSTÜ BUILD'} onCopy={copy} />
          </section>

          <p className="page-note">
            Hazır paketler GitHub Release'ten dağıtılır: <a href={RELEASE_PAGE_URL} target="_blank" rel="noreferrer">release sayfası</a>.
            Ayrıntılı kurulum, CLI ve mimari belgeleri: <a href={DOCS_URL}>docs.coderlost.vercel.app</a>.
          </p>
        </main>

        <footer className="site-footer">
          <div className="footer-brand">
            <a className="site-brand" href="/"><span className="brand-mark">&gt;_</span><span>Coderlost</span></a>
            <p>Dinamik çoklu ajan · API havuzu · checkpoint</p>
          </div>
          <nav className="footer-links" aria-label="Alt bilgi">
            <a href="/">Ana sayfa</a>
            <a href={DOCS_URL}>Docs</a>
            <a href={RELEASE_PAGE_URL} target="_blank" rel="noreferrer">Release</a>
            <a href={REPO_URL} target="_blank" rel="noreferrer">GitHub</a>
          </nav>
        </footer>

        {busy && (
          <div className="build-progress" role="status" aria-label={`ZIP hazırlanıyor, yüzde ${progress}`}>
            <div style={{ width: `${progress}%` }} />
            <span>ZIP paketleniyor</span><span>%{progress}</span>
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
