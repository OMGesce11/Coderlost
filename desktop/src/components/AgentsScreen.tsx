import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bot, FileCode2, FlaskConical, Pencil, Plus, Search, Terminal, Trash2 } from 'lucide-react';
import { api, providerModels } from '../api';
import type { Agent, AgentPayload, Snapshot } from '../types';
import { EmptyState, Modal, Spinner, Toggle } from './ui';

const permissionMeta = [
  { id: 'file' as const, label: 'Dosya', detail: 'read / patch / write', icon: FileCode2 },
  { id: 'terminal' as const, label: 'Terminal', detail: 'onaylı shell', icon: Terminal },
  { id: 'test' as const, label: 'Test', detail: 'test / build / lint', icon: FlaskConical },
  { id: 'search' as const, label: 'Arama', detail: 'gerçek Tavily', icon: Search },
];

function blankAgent(): AgentPayload {
  return { name: '', role: 'custom', provider_id: 'arena-auto', model: '', system_prompt: 'Kısa durum fişleriyle çalış. Yalnızca gerçek araç kanıtına dayan ve tamamlanmamış işi başarılı raporlama.', permissions: ['file', 'terminal'], enabled: true, condition: 'always', max_retries: 3 };
}

function AgentEditor({ agent, snapshot, onClose, onSaved, onError }: { agent?: Agent; snapshot: Snapshot; onClose: () => void; onSaved: () => void; onError: (message: string) => void }) {
  const [form, setForm] = useState<AgentPayload>(() => agent ? { name: agent.name, role: agent.role, provider_id: agent.provider_id, model: agent.model, system_prompt: agent.system_prompt, permissions: [...agent.permissions], enabled: agent.enabled, condition: agent.condition, max_retries: agent.max_retries } : blankAgent());
  const [saving, setSaving] = useState(false);
  const models = useMemo(() => providerModels(snapshot.providers), [snapshot.providers]);
  const patch = (value: Partial<AgentPayload>) => setForm((current) => ({ ...current, ...value }));
  const save = async () => {
    if (!form.name.trim()) { onError('Ajan adı gerekli.'); return; }
    setSaving(true);
    try {
      if (agent) await api.updateAgent(agent.id, { ...form, name: form.name.trim() });
      else await api.createAgent({ ...form, name: form.name.trim() });
      onSaved();
    } catch (error) { onError(error instanceof Error ? error.message : 'Ajan kaydedilemedi.'); }
    finally { setSaving(false); }
  };
  return (
    <Modal title={agent ? `${agent.name} ajanını düzenle` : 'Yeni özel ajan'} subtitle="Ajan sayısında sınır yok. Değişiklikler core config’e atomik kaydedilir." onClose={onClose} wide>
      <div className="scroll grid max-h-[70vh] gap-4 overflow-y-auto p-5 md:grid-cols-2">
        <label><span className="field-label">Ajan adı</span><input autoFocus className="field" value={form.name} onChange={(event) => patch({ name: event.target.value })} placeholder="Security Reviewer" /></label>
        <label><span className="field-label">Rol</span><select className="field" value={form.role} onChange={(event) => patch({ role: event.target.value })}>{['custom', 'coder', 'tester', 'debugger', 'helper'].map((role) => <option key={role}>{role}</option>)}</select></label>
        <label><span className="field-label">Sağlayıcı</span><select className="field" value={form.provider_id} onChange={(event) => patch({ provider_id: event.target.value, ...(event.target.value === 'arena-auto' ? { model: '' } : {}) })}><option value="arena-auto">arena-auto — hazır havuzu döndür</option>{snapshot.providers.map((provider) => <option key={provider.id} value={provider.id}>{provider.name}{provider.offline ? ' · offline' : ''}</option>)}</select></label>
        <label><span className="field-label">Model {form.provider_id === 'arena-auto' && '· credential otomatik'}</span><input className="field" list="agent-models" value={form.model} disabled={form.provider_id === 'arena-auto'} onChange={(event) => patch({ model: event.target.value })} placeholder="Boş = credential modeli" /><datalist id="agent-models"><option value="arena-auto" />{models.map((model) => <option key={model} value={model} />)}</datalist></label>
        <label><span className="field-label">Pipeline koşulu</span><select className="field" value={form.condition} onChange={(event) => patch({ condition: event.target.value as AgentPayload['condition'] })}><option value="always">always — her tur</option><option value="on_error">on_error — hata olunca</option><option value="on_success">on_success — hatasızken</option></select></label>
        <label><span className="field-label">max_retries</span><input className="field" type="number" min={1} max={20} value={form.max_retries} onChange={(event) => patch({ max_retries: Math.max(1, Math.min(20, Number(event.target.value))) })} /></label>
        <div className="md:col-span-2"><span className="field-label">Araç yetkileri</span><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{permissionMeta.map((permission) => { const checked = form.permissions.includes(permission.id); return <button key={permission.id} type="button" onClick={() => patch({ permissions: checked ? form.permissions.filter((item) => item !== permission.id) : [...form.permissions, permission.id] })} className={`rounded-[9px] border p-3 text-left transition-colors ${checked ? 'border-[rgba(183,237,115,.35)] bg-[rgba(183,237,115,.05)]' : 'border-[var(--line)] bg-[#0e1114]'}`}><permission.icon size={15} className={checked ? 'accent' : 'muted'} /><p className="mt-2 text-[11px] font-medium">{permission.label}</p><p className="dim mt-1 text-[9px]">{permission.detail}</p></button>; })}</div></div>
        <label className="md:col-span-2"><span className="field-label">Sistem prompt’u</span><textarea className="field min-h-[170px] resize-y leading-relaxed" value={form.system_prompt} onChange={(event) => patch({ system_prompt: event.target.value })} /></label>
        <div className="flex items-center gap-3 md:col-span-2"><Toggle value={form.enabled} onChange={() => patch({ enabled: !form.enabled })} label="Ajanı etkinleştir" /><div><p className="text-[11px]">Pipeline’da etkin</p><p className="dim mt-1 text-[9px]">Devre dışı ajanlar config’de kalır ancak çalıştırılmaz.</p></div></div>
      </div>
      <footer className="flex items-center border-t border-[var(--line-soft)] px-5 py-4"><p className="dim text-[10px]">StatusNote protokolü core tarafından eklenir.</p><div className="ml-auto flex gap-2"><button type="button" className="btn btn-ghost" onClick={onClose}>Vazgeç</button><button type="button" className="btn btn-primary" disabled={saving} onClick={() => void save()}>{saving ? <Spinner /> : <Bot size={14} />}{agent ? 'Değişiklikleri kaydet' : 'Ajanı oluştur'}</button></div></footer>
    </Modal>
  );
}

export default function AgentsScreen({ snapshot, onChanged, notify }: { snapshot: Snapshot; onChanged: () => void; notify: (message: string, tone?: 'error' | 'success') => void }) {
  const [query, setQuery] = useState('');
  const [editor, setEditor] = useState<Agent | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Agent | null>(null);
  const filtered = snapshot.agents.filter((agent) => `${agent.name} ${agent.role} ${agent.provider_id} ${agent.model}`.toLocaleLowerCase('tr-TR').includes(query.toLocaleLowerCase('tr-TR')));
  const remove = async () => {
    if (!deleting) return;
    try { await api.deleteAgent(deleting.id); setDeleting(null); onChanged(); notify('Ajan kaldırıldı.', 'success'); }
    catch (error) { notify(error instanceof Error ? error.message : 'Ajan silinemedi.', 'error'); }
  };
  return (
    <div className="scroll h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-[1240px]">
        <header className="mb-5 flex items-end"><div><p className="accent mb-2 text-[10px] font-semibold uppercase tracking-[.13em]">Dynamic agents</p><h1 className="text-[25px] font-semibold tracking-[-.04em]">Ajan Yöneticisi</h1><p className="muted mt-2 text-[12px]">Rolleri, modelleri ve araç sınırlarını ayrı ayrı yönetin. Sayı sınırı yok.</p></div><button type="button" className="btn btn-primary ml-auto" disabled={snapshot.running} onClick={() => setEditor('new')}><Plus size={14} />Yeni ajan</button></header>
        {snapshot.running && <div className="badge badge-warning mb-4">Çalışma sırasında config kilitli; önce görevi durdurun.</div>}
        <div className="mb-4 flex items-center gap-3"><div className="relative w-full max-w-sm"><Search size={14} className="dim absolute left-3 top-3" /><input className="field pl-9" placeholder="Ajan, rol, model ara…" value={query} onChange={(event) => setQuery(event.target.value)} /></div><span className="dim text-[10px]">{filtered.length} / {snapshot.agents.length} ajan</span></div>
        {filtered.length ? <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">{filtered.map((agent, index) => <motion.article key={agent.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * .025 }} className="surface surface-hover flex flex-col p-4">
          <div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-[8px] bg-[#1b2227] muted"><Bot size={16} /></span><div className="min-w-0"><h2 className="truncate text-[12px] font-semibold">{agent.name}</h2><p className="dim mt-0.5 truncate text-[9px]">{agent.id}</p></div><span className={`badge ml-auto ${agent.enabled ? 'badge-active' : ''}`}>{agent.enabled ? 'Etkin' : 'Kapalı'}</span></div>
          <div className="mt-3 flex gap-2"><span className="badge">{agent.role}</span><span className={`badge ${agent.provider_id === 'arena-auto' ? 'badge-active' : ''}`}>{agent.provider_id}</span><span className="badge">{agent.condition}</span></div>
          <p className="muted mt-3 truncate text-[10px]">{agent.model || 'credential model'}</p>
          <p className="muted mt-3 line-clamp-3 min-h-[51px] text-[10px] leading-relaxed">{agent.system_prompt || 'Sistem prompt’u tanımlanmamış.'}</p>
          <div className="mt-3 flex flex-wrap gap-1.5">{agent.permissions.map((permission) => <span key={permission} className="badge">{permission}</span>)}</div>
          <footer className="mt-4 flex items-center border-t border-[var(--line-soft)] pt-3"><span className="dim text-[9px]">max_retries {agent.max_retries}</span><div className="ml-auto flex gap-1"><button type="button" className="btn btn-ghost icon-btn" disabled={snapshot.running} onClick={() => setEditor(agent)} title="Düzenle"><Pencil size={14} /></button><button type="button" className="btn btn-ghost icon-btn danger" disabled={snapshot.running} onClick={() => setDeleting(agent)} title="Sil"><Trash2 size={14} /></button></div></footer>
        </motion.article>)}</div> : <EmptyState icon={<Bot size={26} />} title={query ? 'Eşleşen ajan yok' : 'Ajan havuzu boş'} detail={query ? 'Arama ifadenizi değiştirin.' : 'İlk özel ajanı oluşturun veya core config’deki şablonları kontrol edin.'} />}
      </div>
      <AnimatePresence>{editor && <AgentEditor agent={editor === 'new' ? undefined : editor} snapshot={snapshot} onClose={() => setEditor(null)} onSaved={() => { setEditor(null); onChanged(); notify(editor === 'new' ? 'Ajan oluşturuldu.' : 'Ajan güncellendi.', 'success'); }} onError={(message) => notify(message, 'error')} />}</AnimatePresence>
      <AnimatePresence>{deleting && <Modal title="Ajan kaldırılsın mı?" subtitle={`${deleting.name} config’den silinecek. Bu işlem çalışma geçmişini silmez.`} onClose={() => setDeleting(null)}><div className="p-5"><p className="muted text-[11px] leading-relaxed">Ajanı daha sonra aynı veya farklı ayarlarla yeniden ekleyebilirsiniz.</p><div className="mt-5 flex justify-end gap-2"><button type="button" className="btn" onClick={() => setDeleting(null)}>Vazgeç</button><button type="button" className="btn btn-danger" onClick={() => void remove()}><Trash2 size={13} />Ajanı sil</button></div></div></Modal>}</AnimatePresence>
    </div>
  );
}
