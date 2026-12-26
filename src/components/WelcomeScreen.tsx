import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Check, KeyRound, Terminal } from 'lucide-react';
import { STARTER_PROMPTS } from '../data';

type Props = {
  connected: boolean;
  model: string;
  onConnect: () => void;
  onPrompt: (prompt: string) => void;
};

const reveal = {
  hidden: { opacity: 0, y: '105%' },
  visible: (index: number) => ({ opacity: 1, y: '0%', transition: { delay: .12 + index * .085, duration: .72, ease: [0.22, 1, 0.36, 1] as const } }),
};

function Pipeline({ connected }: { connected: boolean }) {
  const nodes = [
    { id: 'local', index: '01', label: 'SİZ', detail: 'yerel istem' },
    { id: 'shell', index: '02', label: 'KABUK', detail: 'plan + kanıt' },
    { id: 'groq', index: '03', label: 'MODELLER', detail: '8 sağlayıcı' },
  ];
  return (
    <motion.div layout className={`mt-7 border-y hairline py-3 ${connected ? 'grid grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-2' : 'grid max-w-[250px] gap-1'}`}>
      {nodes.map((node, index) => (
        <motion.div layout key={node.id} className="contents">
          <motion.div layout className={`flex items-center gap-3 ${connected ? 'justify-center' : 'justify-start'}`}>
            <span className={`grid h-5 w-5 flex-none place-items-center border text-[8px] ${connected ? 'border-[var(--accent)] accent-text' : 'hairline text-[var(--dim)]'}`}>{connected ? <Check size={10} /> : node.index}</span>
            <div className={connected ? 'hidden sm:block' : ''}><p className={`text-[9px] tracking-[.1em] ${connected ? 'text-[var(--text)]' : 'muted-text'}`}>{node.label}</p><p className="mt-0.5 text-[8px] text-[var(--dim)]">{node.detail}</p></div>
            {connected && <span className="text-[8px] sm:hidden">{node.label}</span>}
          </motion.div>
          {connected && index < nodes.length - 1 && <motion.span layout initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} className="h-px w-4 bg-[var(--accent)] opacity-50 sm:w-8" />}
        </motion.div>
      ))}
    </motion.div>
  );
}

export default function WelcomeScreen({ connected, model, onConnect, onPrompt }: Props) {
  const reduceMotion = useReducedMotion();
  return (
    <div className="relative z-10 mx-auto w-full max-w-[850px] px-5 pb-16 pt-10 sm:px-8 sm:pt-14 lg:px-10 lg:pt-[7vh]">
      <motion.div initial={reduceMotion ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .5 }} className="flex items-center gap-3 text-[9px] uppercase tracking-[.18em] muted-text">
        <span className="accent-text">001</span><span className="h-px w-8 bg-[var(--line-bright)]" /><span>8 servis × GNU/Linux</span><span className="ml-auto hidden text-[var(--dim)] sm:inline">uçbirim / çevrimiçi zekâ</span>
      </motion.div>

      <h1 className="mt-7 font-display text-[clamp(3.2rem,7.2vw,6.8rem)] font-semibold leading-[.82] tracking-[-.075em]">
        {['KOMUT', 'SATIRI ARTIK', 'KONUŞUYOR.'].map((line, index) => (
          <span key={line} className="block overflow-hidden pb-[.08em]">
            <motion.span custom={index} variants={reveal} initial={reduceMotion ? false : 'hidden'} animate="visible" className={`block ${index === 2 ? 'accent-text' : ''}`}>{line}</motion.span>
          </span>
        ))}
      </h1>

      <div className="mt-7 grid gap-6 md:grid-cols-[1fr_290px] md:items-start">
        <motion.div initial={reduceMotion ? false : { opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: .48, duration: .55 }}>
          <p className="max-w-xl text-[12px] leading-[1.85] muted-text">Sekiz sağlayıcı arasında devir notlarıyla ilerleyen; görevleri parçalayan, gerçek web kaynaklarına bakan, onayınızla komut ve test çalıştıran ajan terminali. İsterseniz beş model aynı problemi bağımsız çözüp birbirini sorgulasın.</p>
          {!connected ? (
            <button type="button" onClick={onConnect} className="button-accent mt-5"><KeyRound size={14} /> Sağlayıcıları ve ajanı bağla <ArrowRight size={14} className="ml-3" /></button>
          ) : (
            <div className="mt-5 flex items-center gap-2 text-[10px] accent-text"><span className="status-dot connected" />{model} hazır</div>
          )}
        </motion.div>
        <motion.div initial={reduceMotion ? false : { opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: .56, duration: .55 }}>
          <div className="flex items-center gap-2 text-[9px] text-[var(--dim)]"><Terminal size={12} /><span>~/kabuk — bash</span><span className="ml-auto">80×24</span></div>
          <Pipeline connected={connected} />
          <p className="mt-2 text-right text-[8px] uppercase tracking-[.12em] text-[var(--dim)]">{connected ? 'uçtan uca hat etkin' : 'bağlantı bekleniyor'}</p>
        </motion.div>
      </div>

      <motion.div initial={reduceMotion ? false : { opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .66, duration: .6 }} className="mt-12">
        <div className="mb-3 flex items-center gap-3"><span className="text-[9px] uppercase tracking-[.16em] muted-text">Bir görev seçin veya aşağıya yazın</span><span className="h-px flex-1 bg-[var(--line)]" /><span className="text-[9px] text-[var(--dim)]">06</span></div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {STARTER_PROMPTS.map((item, index) => (
            <motion.button
              type="button" key={item.label} onClick={() => onPrompt(item.prompt)}
              initial={reduceMotion ? false : { opacity: 0, y: 18, clipPath: 'inset(0 0 25% 0)' }}
              animate={{ opacity: 1, y: 0, clipPath: 'inset(0 0 0% 0)' }}
              transition={{ delay: .72 + index * .055, duration: .42 }}
              className="prompt-card min-h-[96px] p-3.5"
            >
              <span className="text-[8px] tracking-[.15em] accent-text">{item.tag}</span>
              <span className="mt-2 flex items-end justify-between gap-2 text-[11px] leading-snug text-[var(--text)]">{item.label}<ArrowRight size={13} className="mb-0.5 flex-none text-[var(--dim)]" /></span>
            </motion.button>
          ))}
        </div>
      </motion.div>
    </div>
  );
}
