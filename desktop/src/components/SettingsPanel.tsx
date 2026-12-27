import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Bot, ChevronDown, FileClock, FolderCog, RotateCcw, Save, Settings2, SlidersHorizontal, X } from 'lucide-react';
import { api } from '../api';
import type { Snapshot, UISettings } from '../types';
import { Spinner, Toggle } from './ui';

type Category = 'general' | 'models' | 'agents' | 'system';

type Props = {
  snapshot: Snapshot;
  onClose: () => void;
  onSaved: (settings: UISettings) => void;
  onError: (message: string) => void;
};

export default function SettingsPanel({ snapshot, onClose, onSaved, onError }: Props) {
  const [category, setCategory] = useState<Category>('general');
  const [form, setForm] = useState<UISettings>(snapshot.ui_settings);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [log, setLog] = useState('');

  useEffect(() => { if (!dirty) setForm(snapshot.ui_settings); }, [snapshot.ui_settings, dirty]);

  const patch = (value: Partial<UISettings>) => {
    setForm((current) => ({ ...current, ...value }));
    setDirty(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      const saved = await api.saveSettings(form);
      setDirty(false);
      onSaved(saved);
    } catch (error) {
      onError(error instanceof Error ? error.message : 'Kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  };

  const reset = async () => {
    setSaving(true);
    try {
      const saved = await api.resetSettings();
      setForm(saved);
      setDirty(false);
      onSaved(saved);
    } catch (error) {
      onError(error instanceof Error ? error.message : 'Sıfırlanamadı.');
    } finally {
      setSaving(false);
    }
  };

  const categories = [
    { id: 'general' as const, label: 'Genel', icon: FolderCog },
    { id: 'models' as const, label: 'Modeller & Havuz', icon: SlidersHorizontal },
    { id: 'agents' as const, label: 'Ajanlar & Token', icon: Bot },
    { id: 'system' as const, label: 'Handoff & Sistem', icon: FileClock },
  ];

  return (
    <motion.div
      className="settings-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <motion.section
        className="settings-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Ayarlar"
        initial={{ opacity: 0, x: 24 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 18 }}
      >
        <header className="settings-head">
          <Settings2 size={15} />
          <h2>Ayarlar</h2>
          {dirty && <span className="dirty-dot" title="Kaydedilmemiş değişiklik" />}
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Kapat"><X size={16} /></button>
        </header>

        <div className="settings-layout">
          <nav className="settings-nav" aria-label="Ayar kategorileri">
            {categories.map((item) => (
              <button
                key={item.id}
                type="button"
                className={category === item.id ? 'active' : ''}
                onClick={() => setCategory(item.id)}
              >
                <item.icon size={14} />{item.label}
              </button>
            ))}
          </nav>

          <main className="settings-main scroll">
            {category === 'general' && (
              <section>
                <label>Çalışma klasörü
                  <input className="field" value={form.workspace} onChange={(event) => patch({ workspace: event.target.value })} />
                </label>
                <label>Tema
                  <select className="field" value={form.theme} onChange={(event) => patch({ theme: event.target.value as UISettings['theme'] })}>
                    <option value="graphite">Graphite</option>
                    <option value="midnight">Midnight</option>
                  </select>
                </label>
                <label>Açılış modu
                  <select className="field" value={form.startup_mode} onChange={(event) => patch({ startup_mode: event.target.value as UISettings['startup_mode'] })}>
                    <option value="single">Single</option>
                    <option value="multi">Multi</option>
                  </select>
                </label>
                <div className="set-inline">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => void api.systemLog().then((result) => setLog(result.content || result.path))}
                  >
                    coderlost.log
                  </button>
                  <button type="button" className="btn" onClick={() => void navigator.clipboard.writeText('bash build.sh')}>
                    build.sh
                  </button>
                </div>
                {log && <pre className="set-log">{log}</pre>}
              </section>
            )}

            {category === 'models' && (
              <section>
                <div className="set-row">
                  <span>arena-auto</span>
                  <Toggle value={form.arena_auto_default} onChange={() => patch({ arena_auto_default: !form.arena_auto_default })} label="arena-auto" />
                </div>
                <label>Yedek model
                  <select className="field" value={form.fallback_provider} onChange={(event) => patch({ fallback_provider: event.target.value })}>
                    {snapshot.providers.filter((provider) => provider.offline).map((provider) => (
                      <option key={provider.id} value={provider.id}>{provider.name}</option>
                    ))}
                  </select>
                </label>
                <div className="cred-list">
                  {snapshot.providers.flatMap((provider) =>
                    provider.credentials.map((credential) => (
                      <div key={credential.id}>
                        <span className={`status-dot ${credential.waiting ? 'running' : 'ready'}`} />
                        <code>{credential.id.slice(0, 6)}••••{credential.id.slice(-3)}</code>
                        <span>{credential.model}</span>
                      </div>
                    )),
                  ).slice(0, 8)}
                </div>
              </section>
            )}

            {category === 'agents' && (
              <section>
                <label>Tek ajan
                  <select className="field" value={form.default_agent_id} onChange={(event) => patch({ default_agent_id: event.target.value })}>
                    {snapshot.agents.filter((agent) => agent.enabled).map((agent) => (
                      <option key={agent.id} value={agent.id}>{agent.name}</option>
                    ))}
                  </select>
                </label>
                <label>max_retry
                  <input className="field" type="number" min={1} max={20} value={form.max_retries} onChange={(event) => patch({ max_retries: Number(event.target.value) })} />
                </label>
                <label>Fiş limiti
                  <select className="field" value={form.note_limit} onChange={(event) => patch({ note_limit: Number(event.target.value) })}>
                    {[1, 2, 3, 4].map((value) => <option key={value} value={value}>{value}</option>)}
                  </select>
                </label>
                <label>Bağlam bütçesi
                  <input className="field" type="number" min={2000} max={6000} step={500} value={form.context_budget} onChange={(event) => patch({ context_budget: Number(event.target.value) })} />
                </label>
                <div className="set-row">
                  <span>git diff</span>
                  <Toggle value onChange={() => undefined} label="git diff zorunlu" />
                </div>
              </section>
            )}

            {category === 'system' && (
              <section>
                <label>HANDOFF.md
                  <input className="field" value={form.handoff_path} readOnly />
                </label>
                <div className="set-row">
                  <span>Otomatik port</span>
                  <code>aktif</code>
                </div>
                <details className="adv-box">
                  <summary>Gelişmiş<ChevronDown size={13} /></summary>
                  <label>max_rounds
                    <input className="field" type="number" min={1} max={10} value={form.max_rounds} onChange={(event) => patch({ max_rounds: Number(event.target.value) })} />
                  </label>
                  <label>max_wait
                    <input className="field" type="number" min={0} max={300} value={form.max_wait} onChange={(event) => patch({ max_wait: Number(event.target.value) })} />
                  </label>
                </details>
                <button type="button" className="btn" onClick={() => void reset()}>
                  <RotateCcw size={13} />Varsayılanlar
                </button>
              </section>
            )}
          </main>
        </div>

        <footer className="settings-foot">
          <button
            type="button"
            className="btn"
            disabled={!dirty}
            onClick={() => { setForm(snapshot.ui_settings); setDirty(false); }}
          >
            Geri Al
          </button>
          <button type="button" className="btn btn-primary" disabled={!dirty || saving} onClick={() => void save()}>
            {saving ? <Spinner /> : <Save size={13} />}Kaydet
          </button>
        </footer>
      </motion.section>
    </motion.div>
  );
}
