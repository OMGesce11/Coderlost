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
