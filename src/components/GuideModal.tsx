import { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Check, Clipboard, Download, FileJson, FolderClock, ShieldCheck, Terminal, X, Zap } from 'lucide-react';
import { CLI_FILENAME, CLI_SCRIPT } from '../cliScript';
import { copyText, downloadBlob } from '../lib/utils';

type Props = { onClose: () => void; onToast: (title: string) => void };

const installCode = `chmod +x ./kabuk.py
export GROQ_API_KEY='gsk_anahtariniz'
./kabuk.py`;
const oneShotCode = `./kabuk.py "EXT4 dolu diskinde hangi dizinleri kontrol etmeliyim?"
./kabuk.py -m llama-3.1-8b-instant -t 0.2 "Bu bash betiğini sadeleştir"`;
const resumeCode = `# Son oturum her turdan sonra otomatik kaydedilir.
# Kaydedilen CLI veya web oturumunu yeniden yüklemek için:
./kabuk.py --load ~/.local/share/kabuk/session.json
./kabuk.py --load ~/Downloads/kabuk-oturumu.json`;

function Snippet({ children, onToast }: { children: string; onToast: (title: string) => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await copyText(children);
    setCopied(true);
    onToast('Komutlar panoya kopyalandı.');
    window.setTimeout(() => setCopied(false), 1500);
  };
  return <div className="code-shell"><div className="code-toolbar"><span>bash</span><button type="button" onClick={copy}>{copied ? <Check size={13} /> : <Clipboard size={13} />}{copied ? 'Kopyalandı' : 'Kopyala'}</button></div><pre>{children}</pre></div>;
}

export default function GuideModal({ onClose, onToast }: Props) {
  const [tab, setTab] = useState<'install' | 'commands' | 'architecture'>('install');
  const reduceMotion = useReducedMotion();
  const download = () => {
    downloadBlob(CLI_SCRIPT, CLI_FILENAME, 'text/x-python;charset=utf-8');
    onToast('kabuk.py indirildi. Kurulum adımlarını izleyin.');
  };

  return (
    <motion.div className="modal-backdrop fixed inset-0 z-[65] overflow-y-auto p-3 sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <motion.section
        role="dialog" aria-modal="true" aria-labelledby="guide-title"
        initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 30, clipPath: 'inset(0 0 12% 0)' }}
        animate={{ opacity: 1, y: 0, clipPath: 'inset(0 0 0% 0)' }}
        exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 18 }}
        transition={{ duration: .4, ease: [0.22, 1, 0.36, 1] }}
        className="modal-panel mx-auto my-auto flex min-h-[min(720px,calc(100vh-48px))] w-full max-w-[920px] flex-col"
      >
        <header className="flex items-center gap-3 border-b hairline px-5 py-4 sm:px-7">
          <Terminal size={19} className="accent-text" />
          <div><p className="text-[9px] uppercase tracking-[.15em] accent-text">kabuk.py / linux</p><h2 id="guide-title" className="mt-1 font-display text-sm font-semibold">Gerçek terminal istemcisi</h2></div>
          <button type="button" className="icon-button ml-auto" onClick={onClose} aria-label="Rehberi kapat"><X size={18} /></button>
        </header>

        <div className="grid flex-none grid-cols-3 border-b hairline px-2 sm:px-5">
          {([['install', '01 · Kurulum'], ['commands', '02 · Kullanım'], ['architecture', '03 · Mimari']] as const).map(([value, label]) => (
            <button key={value} type="button" onClick={() => setTab(value)} className={`relative h-12 text-[9px] uppercase tracking-[.08em] sm:text-[10px] sm:tracking-[.12em] ${tab === value ? 'accent-text' : 'muted-text'}`}>{label}{tab === value && <motion.span layoutId="guide-tab" className="absolute inset-x-3 bottom-0 h-px bg-[var(--accent)]" />}</button>
          ))}
        </div>

        <div className="chat-scroll min-h-0 flex-1 overflow-y-auto p-5 sm:p-7">
          {tab === 'install' && (
            <motion.div initial={reduceMotion ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              <div className="grid gap-7 md:grid-cols-[1fr_250px]">
                <div>
                  <p className="text-[9px] uppercase tracking-[.15em] accent-text">Python 3.9+ · sıfır bağımlılık</p>
                  <h3 className="mt-3 max-w-lg font-display text-3xl font-semibold leading-[1.08] tracking-[-.04em] sm:text-4xl">Bir dosya indirin.<br />Kabuğunuzda konuşun.</h3>
                  <p className="mt-4 max-w-xl text-[11px] leading-relaxed muted-text">İstemci yalnızca Python standart kütüphanesini kullanır. pip, Node.js veya derleme gerekmez. API yanıtları SSE üzerinden kelime kelime terminale yazılır; her turun ardından oturum atomik olarak diske kaydedilir.</p>
                </div>
                <div className="border-l hairline pl-5">
                  <button type="button" onClick={download} className="button-accent w-full"><Download size={15} /> kabuk.py indir</button>
                  <div className="mt-4 space-y-3 text-[9px] leading-relaxed muted-text">
                    <p className="flex gap-2"><Zap size={12} className="mt-0.5 flex-none accent-text" />Akışlı ve tam yanıt kipi</p>
                    <p className="flex gap-2"><FolderClock size={12} className="mt-0.5 flex-none accent-text" />Otomatik JSON oturum kaydı</p>
                    <p className="flex gap-2"><ShieldCheck size={12} className="mt-0.5 flex-none accent-text" />Anahtar dosyaya yazılmaz</p>
                  </div>
                </div>
              </div>

              <div className="mt-8 grid gap-6 lg:grid-cols-2">
                <div><div className="mb-3 flex items-center gap-2"><span className="grid h-5 w-5 place-items-center border border-[var(--accent)] text-[9px] accent-text">1</span><h4 className="text-[11px]">Dosyayı indirin ve anahtarı tanımlayın</h4></div><Snippet onToast={onToast}>{installCode}</Snippet><p className="text-[9px] leading-relaxed text-[var(--dim)]">Anahtarı komut geçmişinde bırakmak istemiyorsanız <code>read -s GROQ_API_KEY; export GROQ_API_KEY</code> kullanabilirsiniz.</p></div>
                <div><div className="mb-3 flex items-center gap-2"><span className="grid h-5 w-5 place-items-center border border-[var(--accent)] text-[9px] accent-text">2</span><h4 className="text-[11px]">Etkileşimli veya tek seferlik çalıştırın</h4></div><Snippet onToast={onToast}>{oneShotCode}</Snippet><p className="text-[9px] leading-relaxed text-[var(--dim)]">Argüman verilmezse REPL açılır. Model ve sıcaklık bayrakları her çalıştırmada değiştirilebilir.</p></div>
              </div>
            </motion.div>
          )}

          {tab === 'commands' && (
            <motion.div initial={reduceMotion ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="grid gap-8 md:grid-cols-2">
              <div>
                <h3 className="font-display text-xl font-semibold">REPL komutları</h3>
                <p className="mt-2 text-[10px] leading-relaxed muted-text">Etkileşimli oturumdayken bağlamı ve modeli uygulamayı kapatmadan yönetin.</p>
                <div className="mt-5 border-t hairline">
                  {[
                    ['/help', 'Komutları gösterir'], ['/model', 'Erişilebilir modelleri listeler'], ['/model AD', 'Aktif modeli değiştirir'], ['/temp 0.4', 'Sıcaklığı 0–2 arasında ayarlar'], ['/system METİN', 'Sistem rolünü değiştirir'], ['/clear', 'Sohbet bağlamını temizler'], ['/save yol.json', 'Oturumu belirtilen dosyaya kaydeder'], ['/usage', 'Gerçek API token toplamlarını gösterir'], ['/quit', 'Kaydedip güvenli çıkar'],
                  ].map(([command, detail]) => <div key={command} className="grid grid-cols-[120px_1fr] gap-3 border-b hairline py-3 text-[10px]"><code className="accent-text">{command}</code><span className="muted-text">{detail}</span></div>)}
                </div>
              </div>
              <div>
                <h3 className="font-display text-xl font-semibold">Oturum ve hata kontrolü</h3>
                <p className="mt-2 text-[10px] leading-relaxed muted-text">Son oturum varsayılan olarak kullanıcı veri dizinine kaydedilir.</p>
                <Snippet onToast={onToast}>{resumeCode}</Snippet>
                <div className="space-y-4 border-t hairline pt-5 text-[10px] leading-relaxed muted-text">
                  <p><strong className="block mb-1 font-medium text-[var(--text)]">Ctrl+C davranışı</strong>Yanıt üretilirken akışı keser. Tamamlanmamış metin sonraki API bağlamına eklenmez; kullanıcı istemi korunur.</p>
                  <p><strong className="block mb-1 font-medium text-[var(--text)]">Ağ hatası davranışı</strong>HTTP 401, 413 ve 429 için anlaşılır mesaj verir. Başarısız istem bağlamdan çıkarılır, böylece boş yanıtlar birikmez.</p>
                  <p><strong className="block mb-1 font-medium text-[var(--text)]">NO_COLOR desteği</strong>Renksiz çıktı için <code>NO_COLOR=1 ./kabuk.py</code> kullanın. PIPE çıktılarında ANSI kodları otomatik kapanır.</p>
                </div>
              </div>
            </motion.div>
          )}

          {tab === 'architecture' && (
            <motion.div initial={reduceMotion ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              <h3 className="font-display text-2xl font-semibold tracking-[-.03em]">Aracı yok. Gizli aktarım yok.</h3>
              <p className="mt-3 max-w-2xl text-[11px] leading-relaxed muted-text">Bu sekmedeki sade Linux CLI, OpenAI uyumlu Groq uç noktasını kullanır. Web ajanı bundan bağımsız olarak sekiz sağlayıcı, devir rotası ve konsey destekler. Oturum dosyaları ve tarayıcı deposu yalnızca sizin cihazınızdadır.</p>
              <div className="my-8 grid grid-cols-[1fr_auto_1fr] items-center gap-4 border-y hairline py-8 text-center md:grid-cols-[1fr_auto_1fr_auto_1fr]">
                <div><Terminal className="mx-auto mb-3 accent-text" size={24} /><p className="text-[10px]">Web / Linux CLI</p><p className="mt-1 text-[8px] muted-text">Sizin cihazınız</p></div>
                <span className="accent-text">── TLS ──›</span>
                <div><Zap className="mx-auto mb-3 accent-text" size={24} /><p className="text-[10px]">api.groq.com</p><p className="mt-1 text-[8px] muted-text">/openai/v1</p></div>
                <span className="hidden text-[var(--dim)] md:inline">···</span>
                <div className="col-span-3 mt-6 md:col-span-1 md:mt-0"><FileJson className="mx-auto mb-3 muted-text" size={24} /><p className="text-[10px]">Yerel oturum</p><p className="mt-1 text-[8px] muted-text">localStorage / JSON</p></div>
              </div>
              <div className="grid gap-6 md:grid-cols-3">
                {[
                  ['API anahtarı', 'Web’de “hatırla” kapalıysa yalnızca sayfa belleğindedir. CLI anahtarı ortam değişkeninden okur ve oturum JSON’una dahil etmez.'],
                  ['Sohbet verisi', 'Tarayıcı sohbetleri localStorage’da, CLI sohbetleri ~/.local/share/kabuk/session.json yolunda saklanır. Dilediğinizde dışa aktarıp silebilirsiniz.'],
                  ['Tarayıcı kısıtı', 'Bazı ağ veya tarayıcı politikaları doğrudan API çağrısını engelleyebilir. Bu durumda sahte yanıt üretilmez; hata açıkça gösterilir ve CLI alternatifi önerilir.'],
                ].map(([title, detail], index) => <div key={title} className="border-t border-[var(--line-bright)] pt-4"><span className="text-[9px] accent-text">0{index + 1}</span><h4 className="mt-3 font-display text-sm">{title}</h4><p className="mt-2 text-[10px] leading-relaxed muted-text">{detail}</p></div>)}
              </div>
            </motion.div>
          )}
        </div>
        <footer className="flex items-center justify-between gap-3 border-t hairline px-5 py-3 text-[8px] uppercase tracking-[.12em] text-[var(--dim)] sm:px-7"><span>GNU/LINUX · MACOS · PYTHON 3.9+</span><button type="button" onClick={download} className="flex items-center gap-2 accent-text"><Download size={12} /> İstemciyi indir</button></footer>
      </motion.section>
    </motion.div>
  );
}
