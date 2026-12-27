import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Bot, Keyboard, Palette, RotateCcw, Save, Settings2, ShieldCheck, X } from 'lucide-react';
import { api } from '../api';
import type { Snapshot, UISettings } from '../types';
import { Spinner, Toggle } from './ui';

type Category = 'appearance' | 'agents' | 'approval' | 'shortcuts';

type Props = {
  snapshot: Snapshot;
  onClose: () => void;
  onSaved: (settings: UISettings) => void;
  onError: (message: string) => void;
};

const APPROVAL_ROWS = [
  { label: 'Komut', value: 'onay istenir' },
  { label: 'Dosya değişikliği', value: 'onay istenir' },
  { label: 'Workspace dışı', value: 'onay istenir' },
  { label: 'git diff', value: 'aktif' },
];

const SHORTCUTS: Array<{ keys: string; action: string }> = [
  { keys: 'Enter', action: 'çalıştır' },
  { keys: 'Shift+Enter', action: 'yeni satır' },
  { keys: 'Esc', action: 'kapat' },
];

export default function SettingsPanel({ snapshot, onClose, onSaved, onError }: Props) {
  const [category, setCategory] = useState<Category>('appearance');
  const [form, setForm] = useState<UISettings>(snapshot.ui_settings);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (!dirty) setForm(snapshot.ui_settings); }, [snapshot.ui_settings, dirty]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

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
    { id: 'appearance' as const, label: 'Görünüm', icon: Palette },
    { id: 'agents' as const, label: 'Ajanlar', icon: Bot },
    { id: 'approval' as const, label: 'Onay', icon: ShieldCheck },
    { id: 'shortcuts' as const, label: 'Kısayollar', icon: Keyboard },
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
            {category === 'appearance' && (
              <section>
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
                  <span>arena-auto</span>
                  <Toggle value={form.arena_auto_default} onChange={() => patch({ arena_auto_default: !form.arena_auto_default })} label="arena-auto" />
                </div>
              </section>
            )}

            {category === 'approval' && (
              <section>
                {APPROVAL_ROWS.map((row) => (
                  <div key={row.label} className="set-row">
                    <span>{row.label}</span>
                    <code>{row.value}</code>
                  </div>
                ))}
              </section>
            )}

            {category === 'shortcuts' && (
              <section>
                {SHORTCUTS.map((row) => (
                  <div key={row.keys} className="set-row">
                    <kbd>{row.keys}</kbd>
                    <span>{row.action}</span>
                  </div>
                ))}
              </section>
            )}
          </main>
        </div>

        <footer className="settings-foot">
          <button type="button" className="btn" style={{ marginRight: 'auto' }} disabled={saving} onClick={() => void reset()}>
            <RotateCcw size={13} />Varsayılanlar
          </button>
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
