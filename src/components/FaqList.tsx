import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { Reveal } from './Reveal';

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
  {
    q: 'Çalıştırmada model seçebilir miyim?',
    a: 'Evet. Sohbet kutusunun altındaki model seçiciden havuzdaki herhangi bir sağlayıcı/model çiftini seçebilirsin; seçim hatırlanır ve o koşuda seçtiğin model kullanılır. Seçim yapmazsan havuz rotasyonu uygun modeli otomatik seçer.',
  },
  {
    q: 'AppImage ile .exe arasındaki fark ne?',
    a: 'İkisi de aynı Electron arayüzü ve gömülü Python köprüsünü içerir; fark yalnızca paket biçiminde. AppImage tek dosyadır: indir, chmod +x yap, çalıştır. Setup .exe bir NSIS kurulumudur: kullanıcı bazlı kurulur ve kısayollar oluşturur. İkisinde de Python kurmana gerek yok.',
  },
  {
    q: 'Windows SmartScreen “bilinmeyen yayıncı” diyor, sorun olur mu?',
    a: 'Paketler henüz kod imzalama sertifikasıyla imzalanmıyor; bu yüzden ilk açılışta SmartScreen uyarısı çıkabilir. Dosyayı indirme sayfasındaki GitHub Release adresinden aldığından emin ol, “Yine de çalıştır” ile devam et.',
  },
  {
    q: 'Yeni sağlayıcı veya model nasıl eklerim?',
    a: 'Sağlayıcılar ekranında anahtarı girmen yeterli: modeller gerçek API’den listelenir ve uygun olan otomatik seçilir (istersen değiştirirsin), model ID yazman gerekmez. CLI karşılığı: python3 kabuk.py providers add-key <sağlayıcı> <anahtar> --model <model>.',
  },
  {
    q: 'Projeme uygun hazır rol yoksa kendi ajanımı oluşturabilir miyim?',
    a: 'Evet. Ajan Yöneticisi ekranından sınırsız sayıda özel ajan ekleyebilirsin: rol, sağlayıcı, model, sistem istemi, araç yetkileri ve koşul (her zaman / yalnızca hata / yalnızca başarı) ayrı ayrı tanımlanır. Hazır Coder, Tester, Debugger ve Helper da config’den düzenlenebilir.',
  },
  {
    q: 'Görev yarıda kalırsa kaldığım yerden devam edebilir miyim?',
    a: 'Evet. Her kritik adımda HANDOFF.md güncellenir ve checkpoint alınır. Yeni bir koşuda devam talimatı verebilir, checkpoint yükleyebilir veya geri alabilirsin; yarım kalan iş “bitti” sayılmaz, durum fişine hata olarak işlenir.',
  },
];

export default function FaqList() {
  const reduceMotion = useReducedMotion();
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
                    initial={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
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
