import { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Download, FileCode2, Search, X } from 'lucide-react';
import { checkSourceManifest, formatBytes, packageBytes, packageFiles, sourceBytes, type PackageKind } from '../download/files';

export default function PackageModal({ kind, onClose, onDownload, busy }: { kind: PackageKind | null; onClose: () => void; onDownload: (kind: PackageKind) => void; busy: boolean }) {
  const [query, setQuery] = useState('');
  const reduceMotion = useReducedMotion();
  const files = useMemo(() => kind ? packageFiles(kind) : [], [kind]);
  const filtered = files.filter((item) => item.path.toLocaleLowerCase('tr-TR').includes(query.toLocaleLowerCase('tr-TR')));
  const missing = kind ? checkSourceManifest(kind).missing : [];
  return <AnimatePresence>{kind && <motion.div className="package-modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <motion.section role="dialog" aria-modal="true" aria-label="Paket içeriği" className="package-modal" initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 24, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12 }}>
      <header className="package-modal-header"><div><p className="eyebrow">GERÇEK ZIP MANİFESTİ</p><h2>{kind === 'desktop' ? 'Coderlost Desktop' : 'Coderlost CLI'}</h2><p>{files.length} kaynak dosya · {formatBytes(packageBytes(kind))} sıkıştırılmamış içerik</p></div><button type="button" className="round-icon" onClick={onClose} aria-label="Kapat"><X size={18} /></button></header>
      <div className="package-search"><Search size={15} /><input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Dosya yolunda ara…" aria-label="Paket dosyalarında ara" /><span>{filtered.length}</span></div>
      <div className="package-file-list">{filtered.map((item) => <div className="package-file" key={item.path}><FileCode2 size={14} /><code>{item.path}</code><span>{formatBytes(sourceBytes(item))}</span></div>)}</div>
      <footer className="package-modal-footer"><p>{missing.length > 0 ? `Uyarı: ${missing.length} dosya kaynakta bulunamadı ve boş bırakıldı (${missing.slice(0, 3).join(', ')}${missing.length > 3 ? '…' : ''}).` : 'Secret, node_modules, .venv ve build çıktıları yok.'}</p><button type="button" className="download-button compact" disabled={busy} onClick={() => onDownload(kind)}><Download size={15} />{busy ? 'ZIP hazırlanıyor' : 'Bu paketi indir'}</button></footer>
    </motion.section>
  </motion.div>}</AnimatePresence>;
}
