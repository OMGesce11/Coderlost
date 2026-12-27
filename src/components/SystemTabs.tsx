import { useState } from 'react';
import {
  ArrowRight, Check, CheckCircle2, GitBranch, Layers, RotateCcw, ShieldCheck, X,
} from 'lucide-react';
import { Reveal } from './Reveal';

type SystemTabId = 'fixture' | 'approval' | 'checkpoint';

const SYSTEM_TABS: { id: SystemTabId; icon: typeof Layers; title: string; heading: string; text: string }[] = [
  {
    id: 'fixture', icon: Layers,
    title: 'Durum fişi', heading: 'Sohbet yok, sadece kanıt var.',
    text: 'Her ajan çıktısı status / files / error / next alanlı kısa bir JSON fişine zorlanır. Tester, güncel exit=0 kanıtı olmadan “geçti” diyemez; Debugger kök nedeni açıklamadan yama isteyemez.',
  },
  {
    id: 'approval', icon: ShieldCheck,
    title: 'Onay kontrolü', heading: 'Komut kendi kendine koşmaz.',
    text: 'Shell, dosya yazma ve workspace dışı okuma onay ister. Patch hedef metni tam bir kez bulmak zorundadır; belirsiz patch uygulanmaz.',
  },
  {
    id: 'checkpoint', icon: GitBranch,
    title: 'Checkpoint', heading: 'Yarıda kes, kaldığın yerden sür.',
    text: 'HANDOFF.md ve state.json her adımda atomik güncellenir. Ctrl+C bile stopped durumunu ve son bağlamı kaydeder; resume bitenleri ve açık hataları korur.',
  },
];

export default function SystemTabs() {
  const [tab, setTab] = useState<SystemTabId>('fixture');
  const [approvalState, setApprovalState] = useState<'pending' | 'approved' | 'rejected'>('pending');
  const active = SYSTEM_TABS.find((t) => t.id === tab) ?? SYSTEM_TABS[0];

  return (
    <div className="system-layout">
      <Reveal>
        <div className="system-tabs" role="group" aria-label="Sistem mekanizmaları">
          {SYSTEM_TABS.map((t) => (
            <button
              key={t.id} type="button" aria-pressed={tab === t.id}
              className={`system-tab ${tab === t.id ? 'active' : ''}`}
              onClick={() => { setTab(t.id); if (t.id === 'approval') setApprovalState('pending'); }}
            >
              <t.icon size={18} />
              <span><strong>{t.title}</strong><small>{t.heading}</small></span>
              <ArrowRight size={15} className="system-tab-arrow" />
            </button>
          ))}
        </div>
      </Reveal>

      <Reveal delay={0.08}>
        <div className="system-panel" aria-label={active.heading}>
          <h3>{active.heading}</h3>
          <p>{active.text}</p>
          {tab === 'fixture' && (
            <div className="fixture-rows">
              <div><span>status</span><strong>working</strong></div>
              <div><span>files</span><code>src/auth/token.ts:42-48</code></div>
              <div><span>error</span><code>TokenExpired</code></div>
              <div><span>next</span><code>pytest tests/auth.test.ts</code></div>
            </div>
          )}
          {tab === 'approval' && (
            <div className="approval-card">
              <header>
                <ShieldCheck size={17} />
                <code>npm test</code>
                <span className="badge">workspace içi</span>
                <span className="badge badge-warn">komut onayı</span>
              </header>
              <p>Komut, test paketinizi çalıştıracak. Sonuç ve exit kodu durum fişine kanıt olarak yazılacak.</p>
              {approvalState === 'pending' ? (
                <div className="approval-actions">
                  <button type="button" className="btn-primary btn-sm" onClick={() => setApprovalState('approved')}>
                    <Check size={15} /> Onayla ve çalıştır
                  </button>
                  <button type="button" className="btn-secondary btn-sm" onClick={() => setApprovalState('rejected')}>
                    <X size={15} /> Reddet
                  </button>
                </div>
              ) : (
                <div className={`approval-result ${approvalState}`}>
                  {approvalState === 'approved'
                    ? <><CheckCircle2 size={16} /> Onaylandı — komut koşar, sonuç fişe yazılır.</>
                    : <><RotateCcw size={16} /> Reddedildi — hiçbir şey değişmez, ajan bilgilendirilir.</>}
                  <button type="button" className="btn-ghost btn-sm" onClick={() => setApprovalState('pending')}>Sıfırla</button>
                </div>
              )}
            </div>
          )}
          {tab === 'checkpoint' && (
            <ul className="checkpoint-list">
              <li><code>state.json</code><span>atomik durum kaydı</span></li>
              <li><code>HANDOFF.md</code><span>hedef · bitenler · açık hatalar · sıradaki adım</span></li>
              <li><code>git.diff</code><span>rollback öncesi doğrulanır</span></li>
              <li><code>git-status.txt</code><span>çalışma ağacı özeti</span></li>
            </ul>
          )}
        </div>
      </Reveal>
    </div>
  );
}
