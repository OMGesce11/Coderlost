import { useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { ArrowRight, Download, ExternalLink, Monitor, Terminal } from 'lucide-react';
import { APPIMAGE_URL, DOCS_URL, REPO_URL, SETUP_EXE_URL, storedAccent } from '../links';
import { PROVIDERS, providerConfigLine } from './ProvidersExplorer';

const SIDE_LINKS: Array<[string, string]> = [
  ['#baslangic', 'Hızlı başlangıç'],
  ['#cli', 'CLI'],
  ['#yapilandirma', 'Yapılandırma'],
  ['#saglayicilar', 'Sağlayıcılar ve havuz'],
  ['#mimari', 'Mimari'],
  ['#desktop-build', 'Masaüstü build'],
  ['#guvenlik', 'Güvenlik sınırları'],
  ['#sorun-giderme', 'Sorun giderme'],
];

const CLI_COMMANDS: Array<[string, string]> = [
  ['init', 'config.json, keys.json ve .gitignore oluştur'],
  ['run', 'Görevi çalıştır'],
  ['handoff', 'Canlı HANDOFF.md içeriğini göster'],
  ['diff', 'Git diff özetini göster'],
  ['agents', 'Dinamik ajanları yönet'],
  ['providers', 'Sağlayıcı ve sınırsız anahtar havuzunu yönet'],
  ['pool', 'Cooldown tablosu ve model testi'],
  ['checkpoint', 'Checkpoint oluştur / yükle / geri al'],
  ['desktop', 'Masaüstü arayüzünü aç'],
];

export default function DocsPage() {
  const [accent] = useState(storedAccent);
  const addKeyExamples = PROVIDERS.slice(0, 2).map((p) => providerConfigLine(p)).join('\n');

  return (
    <MotionConfig reducedMotion="user">
      <div className="site-shell page-shell" data-accent={accent}>
        <header className="page-top">
          <div className="page-top-inner">
            <a className="site-brand" href="/" aria-label="Coderlost ana sayfa">
              <span className="brand-mark">&gt;_</span>
              <span>Coderlost Docs</span>
            </a>
            <nav className="page-top-links" aria-label="Sayfa bağlantıları">
              <a href="/">Ana sayfa</a>
              <a href="/download">İndir</a>
              <a href={REPO_URL} target="_blank" rel="noreferrer"><ExternalLink size={15} /> GitHub</a>
            </nav>
          </div>
        </header>

        <main className="page-wrap">
          <p className="page-eyebrow">DOKÜMANTASYON</p>
          <h1 className="page-title">
            Coderlost Docs
          </h1>
          <p className="page-sub">
            Kurulumdan CLI'a, yapılandırmadan mimariye: Coderlost'u kendi makinenizde
            çalıştırmanız için gereken her şey tek sayfada.
          </p>
          <div className="artifact-actions docs-hero-actions">
            <a className="btn-primary" href="/download"><Download size={16} /> İndirme sayfası</a>
            <a className="btn-secondary" href={REPO_URL} target="_blank" rel="noreferrer"><ExternalLink size={16} /> GitHub deposu</a>
          </div>

          <div className="docs-layout">
            <aside className="docs-side" aria-label="Bölümler">
              {SIDE_LINKS.map(([href, label]) => (
                <a key={href} href={href}>{label}</a>
              ))}
            </aside>

            <div className="docs-body">
              <section className="docs-section" id="baslangic">
                <h2>Hızlı başlangıç</h2>
                <p>Üç yol var; üçü de aynı motoru çalıştırır. Hazır paketler Python kurulumu gerektirmez:</p>
                <div className="dl-grid docs-quick">
                  <article className="artifact-card dl-card">
                    <header className="artifact-head">
                      <span className="artifact-icon"><Terminal size={22} /></span>
                      <div><strong>Linux — AppImage</strong><code>tek dosya</code></div>
                    </header>
                    <p className="artifact-text">İndirin, <code>chmod +x</code> yapın ve çalıştırın.</p>
                    <div className="artifact-actions">
                      <a className="btn-primary btn-sm" href={APPIMAGE_URL} download><Download size={15} /> AppImage indir</a>
                    </div>
                  </article>
                  <article className="artifact-card dl-card">
                    <header className="artifact-head">
                      <span className="artifact-icon"><Monitor size={22} /></span>
                      <div><strong>Windows — Setup .exe</strong><code>NSIS kurulumu</code></div>
                    </header>
                    <p className="artifact-text">Kullanıcı bazlı kurulum; yönetici yetkisi gerekmez.</p>
                    <div className="artifact-actions">
                      <a className="btn-primary btn-sm" href={SETUP_EXE_URL} download><Download size={15} /> .exe indir</a>
                    </div>
                  </article>
                </div>
                <p>
                  Yalnızca CLI isterseniz Python 3.10+ yeterli:{' '}
                  <code>python3 kabuk.py init</code> ile config ve anahtar dosyaları oluşur,{' '}
                  <code>python3 kabuk.py run "&lt;görev&gt;"</code> ile ilk iş başlar.
                  Tüm seçenekler <a href="/download">indirme sayfasında</a>.
                </p>
              </section>

              <section className="docs-section" id="cli">
                <h2>CLI</h2>
                <p>
                  <code>kabuk.py</code> tüm arayüzlerin arkasındaki motoru sürer. Genel seçenekler:
                  {' '}<code>--config</code>, <code>--keys</code>, <code>--yes</code> (onayları kabul et) ve{' '}
                  <code>--allow-dangerous</code> (riskli / workspace dışı işlemleri de onayla).
                </p>
                <div className="docs-tablewrap">
                  <table className="docs-table">
                    <thead>
                      <tr><th>Komut</th><th>Açıklama</th></tr>
                    </thead>
                    <tbody>
                      {CLI_COMMANDS.map(([cmd, desc]) => (
                        <tr key={cmd}><td>{cmd}</td><td>{desc}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p>Tipik akış:</p>
                <pre className="docs-code">{`python3 kabuk.py init
python3 kabuk.py run "auth akışındaki hatayı düzelt ve testi yeşil yap"
python3 kabuk.py handoff
python3 kabuk.py diff`}</pre>
                <p>
                  Her ajan çıktısı kısa bir JSON durum fişine zorlanır
                  (<code>status / files / error / next</code>); sohbet balonu yerine kanıt döner.
                  Komutların güncel listesi her zaman <code>python3 kabuk.py --help</code> çıktısındadır.
                </p>
              </section>

              <section className="docs-section" id="yapilandirma">
                <h2>Yapılandırma</h2>
                <ul>
                  <li><code>python3 kabuk.py init</code> — <code>config.json</code>, <code>keys.json</code> ve uygun <code>.gitignore</code> oluşturur.</li>
                  <li>Repoda hazır şablonlar: <code>config.example.json</code> ve <code>keys.example.json</code> — kopyalayıp doldurun.</li>
                  <li>Alternatif dosya yolları <code>--config</code> ve <code>--keys</code> bayraklarıyla verilebilir.</li>
                  <li>Gerçek anahtarlar yalnızca <code>keys.json</code> içinde yaşar; bu dosya repoya girmez (<code>.gitignore</code> korur) ve paketlere dâhil edilmez.</li>
                  <li>Ajan rolleri ve tanımlar <code>config.json</code> üzerinden düzenlenebilir.</li>
                </ul>
              </section>

              <section className="docs-section" id="saglayicilar">
                <h2>Sağlayıcılar ve API havuzu</h2>
                <p>
                  Aynı sağlayıcıya sınırsız anahtar ekleyebilirsiniz; kota, ajan veya anahtar sınırı yoktur.
                  Havuz anahtar/model rotasyonu yapar, 429'da <code>Retry-After</code> cooldown'ına girer ve
                  tüm bulutlar dolunca yerel modele düşer.
                </p>
                <div className="docs-tablewrap">
                  <table className="docs-table">
                    <thead>
                      <tr><th>ID</th><th>Sağlayıcı</th><th>Uç nokta</th><th>Örnek model</th></tr>
                    </thead>
                    <tbody>
                      {PROVIDERS.map((p) => (
                        <tr key={p.id}>
                          <td>{p.id}</td>
                          <td>{p.name}</td>
                          <td>{p.endpoint}</td>
                          <td>{p.exampleModel}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p>Anahtar ekleme örneği (<code>--model</code> zorunludur):</p>
                <pre className="docs-code">{addKeyExamples}</pre>
                <p>
                  Özel OpenAI-uyumlu uç noktalar da aynı havuza eklenebilir.
                  Havuzun anlık durumu için <code>python3 kabuk.py pool</code>.
                </p>
              </section>

              <section className="docs-section" id="mimari">
                <h2>Mimari</h2>
                <ul>
                  <li><strong>core/</strong> — ajan orkestrasyonu, sağlayıcı havuzu, koşucu, HANDOFF üretimi, araçlar ve yapılandırma motorun kalbidir.</li>
                  <li><strong>server.py</strong> — FastAPI köprüsü; yalnızca <code>127.0.0.1:8767</code> üzerinde, oturum tokenıyla dinler. REST ve WebSocket arayüzleri buradan geçer.</li>
                  <li><strong>Electron masaüstü</strong> — <code>desktop/electron/main.cjs</code> yaşam döngüsünü ve köprüyü yönetir; renderer yalıtılmış preload IPC ile konuşur, Node entegrasyonu yoktur.</li>
                  <li><strong>Durum fişi protokolü</strong> — her ajan <code>status / files / error / next</code> alanlı kısa JSON üretir; geçersiz JSON başarı sayılmaz.</li>
                  <li><strong>Checkpoint</strong> — her kritik adımda <code>HANDOFF.md</code>, <code>state.json</code> ve git diff snapshot'ı kaydedilir; temiz uygulanmayan rollback dosyayı değiştirmez.</li>
                </ul>
              </section>

              <section className="docs-section" id="desktop-build">
                <h2>Masaüstü build</h2>
                <p>Kökteki scriptler platformunuza uygun paketi uçtan uca derler:</p>
                <pre className="docs-code">{`bash build.sh        # Linux: AppImage
powershell -ExecutionPolicy Bypass -File .\\build.ps1   # Windows: Setup.exe`}</pre>
                <p>Doğrudan Electron tarafı:</p>
                <pre className="docs-code">{`cd desktop
npm run dist:linux   # dist/Coderlost-x86_64.AppImage
npm run dist:win     # dist/Coderlost-Setup-x64.exe`}</pre>
                <p>
                  PyInstaller backend'i (<code>coderlost-core</code>) her pakete gömülür; kullanıcının
                  ayrıca Python veya FastAPI kurması gerekmez. GitHub Actions'taki{' '}
                  <code>release.yml</code> workflow'u bu derlemeyi otomatik yapıp paketleri GitHub
                  Release'e yükler. Çıktılar kökteki <code>dist/</code> klasöründedir.
                </p>
              </section>

              <section className="docs-section" id="guvenlik">
                <h2>Güvenlik sınırları</h2>
                <ul>
                  <li>Shell ve dosya işlemleri onaysız koşmaz; tehlikeli ve workspace dışı işler ayrıca işaretlenir.</li>
                  <li><code>--yes</code> yalnızca workspace dışı olmayan onayları kabul eder; <code>--allow-dangerous</code> ikisini de açar.</li>
                  <li>Köprü yalnızca <code>127.0.0.1</code>'de dinler ve her istekte oturum tokenı ister.</li>
                  <li>Secret'lar arayüz snapshot'larına ve indirilen paketlere eklenmez; <code>keys.json</code> repo dışında kalır.</li>
                </ul>
              </section>

              <section className="docs-section" id="sorun-giderme">
                <h2>Sorun giderme</h2>
                <ul>
                  <li><strong>AppImage açılmıyor</strong> — dosyayı çalıştırılabilir yapın: <code>chmod +x Coderlost-x86_64.AppImage</code>. Bazı sistemlerde FUSE gerekir; AppImage kendini çıkarıp çalıştıracak şekilde paketlenir.</li>
                  <li><strong>Windows SmartScreen uyarısı</strong> — paketler henüz kod imzalı değildir; "Yine de çalıştır" ile devam edebilirsiniz.</li>
                  <li><strong>Port dolu (8767)</strong> — AppImage başlangıcı 8767–8866 aralığında boş port arar; başka bir Coderlost kopyası çalışıyorsa sorun değil, yeni kopya boş porta yerleşir.</li>
                  <li><strong>Python bulunamıyor</strong> — hazır paketlerde gerekmez. Kaynak build için Python 3.10+ ve Node.js 20+ gerekir.</li>
                  <li><strong>Komut listesi değişmiş olabilir</strong> — <code>python3 kabuk.py --help</code> her zaman güncel listeyi gösterir.</li>
                </ul>
                <p>
                  Hâlâ takıldığınız bir nokta varsa <a href={REPO_URL} target="_blank" rel="noreferrer">GitHub deposunda</a> issue açın.
                </p>
              </section>
            </div>
          </div>
        </main>

        <footer className="site-footer">
          <div className="footer-brand">
            <a className="site-brand" href={DOCS_URL}><span className="brand-mark">&gt;_</span><span>Coderlost Docs</span></a>
            <p>Kurulum · CLI · mimari · sorun giderme</p>
          </div>
          <nav className="footer-links" aria-label="Alt bilgi">
            <a href="/">Ana sayfa</a>
            <a href="/download">İndir <ArrowRight size={13} /></a>
            <a href={REPO_URL} target="_blank" rel="noreferrer">GitHub</a>
          </nav>
        </footer>
      </div>
    </MotionConfig>
  );
}
