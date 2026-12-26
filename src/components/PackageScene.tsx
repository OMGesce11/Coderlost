import { useRef, useState } from 'react';
import { motion, useMotionValueEvent, useReducedMotion, useScroll } from 'framer-motion';
import { Braces, Monitor, Server, Workflow } from 'lucide-react';

const cards = {
  core: { title: 'core/', subtitle: '9 modül · agents / pool / runner', icon: Braces },
  server: { title: 'server.py', subtitle: 'FastAPI · tokenlı WebSocket', icon: Server },
  desktop: { title: 'desktop/', subtitle: 'Electron · React · Tailwind', icon: Monitor },
};

function SourceCard({ id, compact = false }: { id: keyof typeof cards; compact?: boolean }) {
  const item = cards[id];
  return <motion.div layoutId={`source-${id}`} transition={{ duration: .7, ease: [0.22, 1, 0.36, 1] }} className={`source-card ${compact ? 'source-card-compact' : ''}`}><div className="source-card-icon"><item.icon size={compact ? 15 : 22} strokeWidth={1.4} /></div><div><p className="source-card-title">{item.title}</p><p className="source-card-subtitle">{item.subtitle}</p></div></motion.div>;
}

export default function PackageScene() {
  const ref = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion();
  const [assembled, setAssembled] = useState(false);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  useMotionValueEvent(scrollYProgress, 'change', (value) => {
    if (reduceMotion) return;
    setAssembled(value > .43 && value < .82);
  });
  const complete = reduceMotion ? true : assembled;
  return (
    <section ref={ref} className="package-scene" aria-label="Paket mimarisi">
      <div className="section-heading scene-heading"><div><p className="eyebrow">04 / TEK ÇEKİRDEK</p><h2>Parçalar değil.<br />Çalışan bir bütün.</h2></div><p>ZIP’in içindeki her katman, aynı görev ve aynı canlı durum etrafında birleşir. Ayrı ayrı da inceleyebilirsiniz.</p></div>
      <div className={`scene-stage ${complete ? 'is-assembled' : ''}`}>
        {!complete ? (
          <motion.div layout className="scene-separated">
            {(Object.keys(cards) as Array<keyof typeof cards>).map((id) => <SourceCard key={id} id={id} />)}
          </motion.div>
        ) : (
          <motion.div layout className="assembled-window">
            <div className="assembled-topbar"><span /><span /><span /><p>coderlost — local workspace</p><Workflow size={14} /></div>
            <div className="assembled-body">
              <aside><SourceCard id="core" compact /><SourceCard id="server" compact /><div className="assembled-state"><span className="live-dot" />CORE BAĞLI</div></aside>
              <main><SourceCard id="desktop" compact /><div className="assembled-lines"><span /><span /><span /><span /></div><div className="assembled-run"><span>PIPELINE</span><strong>Görevi başlat</strong></div></main>
            </div>
          </motion.div>
        )}
      </div>
      <div className="scene-caption"><span>core → API → UI</span><span>Tek görev · Tek state · Tek onay akışı</span></div>
    </section>
  );
}
