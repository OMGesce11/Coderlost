import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Cloud, Eye, EyeOff, KeyRound, Network, Plus, RefreshCw, Server, ShieldCheck, Trash2, WifiOff, X } from 'lucide-react';
import { api } from '../api';
import type { Credential, Provider, Snapshot } from '../types';
import { EmptyState, Modal, Spinner } from './ui';

function CredentialForm({ snapshot, onClose, onSaved, onError }: { snapshot: Snapshot; onClose: () => void; onSaved: () => void; onError: (message: string) => void }) {
  const [providerId, setProviderId] = useState(snapshot.providers[0]?.id || '');
  const [apiKey, setApiKey] = useState('');
  const [models, setModels] = useState<string[]>([]);
  const [model, setModel] = useState('');
  const [autoSelected, setAutoSelected] = useState(false);
  const [modelError, setModelError] = useState('');
  const [loadingModels, setLoadingModels] = useState(false);
  const [reload, setReload] = useState(0);
  const [visible, setVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const provider = snapshot.providers.find((item) => item.id === providerId);

  useEffect(() => {
    const controller = new AbortController();
    const shouldDiscover = Boolean(provider?.offline || apiKey.trim().length >= 8);
    setModels([]); setModel(''); setAutoSelected(false); setModelError('');
    if (!shouldDiscover) { setLoadingModels(false); return () => controller.abort(); }
    setLoadingModels(true);
    const timer = window.setTimeout(async () => {
      try {
        const result = await api.discoverModels(providerId, apiKey.trim(), controller.signal);
        if (controller.signal.aborted) return;
        setModels(result.models);
        setModel(result.selected_model);
        setAutoSelected(true);
      } catch (error) {
        if (!controller.signal.aborted) setModelError(error instanceof Error ? error.message : 'Model listesi alınamadı.');
      } finally {
        if (!controller.signal.aborted) setLoadingModels(false);
      }
    }, 550);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [providerId, apiKey, reload, provider?.offline]);

  const save = async () => {
    if (!model) { onError('Modellerin yüklenmesini bekleyin veya listeyi yenileyin.'); return; }
    setSaving(true);
    try { await api.addCredential(providerId, { api_key: apiKey.trim(), model }); onSaved(); }
    catch (error) { onError(error instanceof Error ? error.message : 'Credential eklenemedi.'); }
    finally { setSaving(false); }
  };
  return <Modal title="API anahtarıyla havuza bağlan" subtitle="Yalnızca anahtarı girin. Modeller gerçek API’den yüklenir ve uygun olanı otomatik seçilir." onClose={onClose}><div className="space-y-4 p-5">
    <label><span className="field-label">Sağlayıcı</span><select className="field" value={providerId} onChange={(event) => setProviderId(event.target.value)}>{snapshot.providers.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.id}{item.offline ? ' · offline' : ''}</option>)}</select></label>
    <label><span className="field-label">API anahtarı {provider?.offline && '(yerel için gerekmez)'}</span><div className="relative"><input autoFocus type={visible ? 'text' : 'password'} className="field pr-10" value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder={provider?.offline ? 'Boş bırakın; yerel modeller taranır' : 'Anahtarı girin, model ID yazmayın'} autoComplete="off" /><button type="button" className="btn btn-ghost icon-btn absolute right-1 top-1" onClick={() => setVisible(!visible)} aria-label="Anahtarı göster/gizle">{visible ? <EyeOff size={14} /> : <Eye size={14} />}</button></div></label>
    <div><div className="flex items-center justify-between"><span className="field-label">Model {autoSelected && <span className="accent">· otomatik seçildi</span>}</span><button type="button" className="btn btn-ghost icon-btn !h-6 !w-6" onClick={() => setReload((value) => value + 1)} title="Model listesini yenile"><RefreshCw size={11} /></button></div><div className="relative"><select className="field pr-10" value={model} disabled={loadingModels || !models.length} onChange={(event) => { setModel(event.target.value); setAutoSelected(false); }}><option value="">{loadingModels ? 'Gerçek modeller yükleniyor…' : models.length ? 'Model seçin' : 'Önce API anahtarını girin'}</option>{models.map((item) => <option key={item} value={item}>{item}</option>)}</select>{loadingModels && <span className="absolute right-3 top-3"><Spinner size={13} /></span>}</div>{modelError ? <p className="danger mt-2 text-[9px] leading-relaxed">{modelError}</p> : <p className="dim mt-2 text-[9px] leading-relaxed">{model ? `${models.length} sohbet modeli bulundu. Seçimi değiştirebilirsiniz; ID yazmanız gerekmez.` : provider?.offline ? 'Yerel servis çalışıyorsa modeller anahtarsız listelenir.' : 'API anahtarını girdiğinizde model listesi kendiliğinden gelir.'}</p>}</div>
    <div className="rounded-[9px] border border-[var(--line)] bg-[#0e1114] p-3"><p className="muted text-[10px] leading-relaxed">Anahtar yalnızca core keys.json dosyasına yazılır. Model keşfi için anahtar ilgili sağlayıcıya gönderilir; başka servise aktarılmaz.</p></div>
  </div><footer className="flex justify-end gap-2 border-t border-[var(--line-soft)] px-5 py-4"><button type="button" className="btn btn-ghost" onClick={onClose}>Vazgeç</button><button type="button" className="btn btn-primary" disabled={saving || loadingModels || !model} onClick={() => void save()}>{saving ? <Spinner /> : <KeyRound size={14} />}Otomatik modelle havuza ekle</button></footer></Modal>;
}

function ProviderForm({ onClose, onSaved, onError }: { onClose: () => void; onSaved: () => void; onError: (message: string) => void }) {
  const [form, setForm] = useState({ id: 'arena', name: 'Arena AI', base_url: '', kind: 'openai' });
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!form.id.trim() || !form.base_url.trim()) { onError('Sağlayıcı ID ve base_url gerekli.'); return; }
    setSaving(true);
    try { await api.addProvider({ ...form, id: form.id.trim(), name: form.name.trim() || form.id.trim(), base_url: form.base_url.trim().replace(/\/$/, '') }); onSaved(); }
    catch (error) { onError(error instanceof Error ? error.message : 'Sağlayıcı eklenemedi.'); }
    finally { setSaving(false); }
  };
  return <Modal title="Özel sağlayıcı ekle" subtitle="Arena AI veya herhangi bir OpenAI-uyumlu servis için gerçek base_url kullanın." onClose={onClose}><div className="space-y-4 p-5">
    <div className="flex gap-2"><button type="button" className="badge badge-active" onClick={() => setForm({ id: 'arena', name: 'Arena AI', base_url: '', kind: 'openai' })}>Arena AI</button><button type="button" className="badge" onClick={() => setForm({ id: 'custom', name: 'Özel LLM', base_url: 'https://', kind: 'openai' })}>OpenAI-uyumlu</button><button type="button" className="badge" onClick={() => setForm({ id: 'custom-anthropic', name: 'Anthropic-uyumlu', base_url: 'https://', kind: 'anthropic' })}>Anthropic formatı</button></div>
    <div className="grid grid-cols-2 gap-3"><label><span className="field-label">Benzersiz ID</span><input className="field" value={form.id} onChange={(event) => setForm({ ...form, id: event.target.value.replace(/[^a-zA-Z0-9_-]/g, '') })} /></label><label><span className="field-label">Görünen ad</span><input className="field" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label></div>
    <label><span className="field-label">base_url</span><input autoFocus className="field" value={form.base_url} onChange={(event) => setForm({ ...form, base_url: event.target.value })} placeholder="https://llm.example.com/v1" /><span className="dim mt-2 block text-[9px]">Alanın sonundaki /chat/completions eklenmez; core bu yolu adapter üzerinden tamamlar.</span></label>
    <label><span className="field-label">API formatı</span><select className="field" value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value })}><option value="openai">OpenAI Chat Completions</option><option value="anthropic">Native Anthropic Messages</option></select></label>
  </div><footer className="flex justify-end gap-2 border-t border-[var(--line-soft)] px-5 py-4"><button type="button" className="btn btn-ghost" onClick={onClose}>Vazgeç</button><button type="button" className="btn btn-primary" disabled={saving} onClick={() => void save()}>{saving ? <Spinner /> : <Plus size={14} />}Sağlayıcıyı ekle</button></footer></Modal>;
}

export default function ProvidersScreen({ snapshot, onChanged, notify }: { snapshot: Snapshot; onChanged: () => void; notify: (message: string, tone?: 'error' | 'success') => void }) {
  const [credentialForm, setCredentialForm] = useState(false);
  const [providerForm, setProviderForm] = useState(false);
  const [testing, setTesting] = useState('');
  const [testResult, setTestResult] = useState<{ name: string; models: string[] } | null>(null);
  const [deleting, setDeleting] = useState<{ provider: Provider; credential: Credential } | null>(null);
  const rows = snapshot.providers.flatMap((provider) => provider.credentials.map((credential) => ({ provider, credential })));
  const cooldowns = rows.filter((row) => row.credential.waiting > 0).length;
  const offline = rows.filter((row) => row.provider.offline).length;
  const test = async (provider: Provider) => {
    setTesting(provider.id); setTestResult(null);
    try { const result = await api.testProvider(provider.id); setTestResult({ name: provider.name, models: result.models }); notify(`${provider.name}: ${result.models.length} model doğrulandı.`, 'success'); }
    catch (error) { notify(error instanceof Error ? error.message : 'Model testi başarısız.', 'error'); }
    finally { setTesting(''); }
  };
  const remove = async () => {
    if (!deleting) return;
    try { await api.deleteCredential(deleting.provider.id, deleting.credential.id); setDeleting(null); onChanged(); notify('Credential havuzdan kaldırıldı.', 'success'); }
    catch (error) { notify(error instanceof Error ? error.message : 'Credential silinemedi.', 'error'); }
  };
  return <div className="scroll h-full overflow-y-auto p-6"><div className="mx-auto max-w-[1320px]">
    <header className="mb-5 flex items-end"><div><p className="accent mb-2 text-[10px] font-semibold uppercase tracking-[.13em]">Unlimited provider pool</p><h1 className="text-[25px] font-semibold tracking-[-.04em]">Providers & Pool</h1><p className="muted mt-2 text-[12px]">Anahtarları değil; gerçek model, cooldown ve yönlendirme durumunu görün.</p></div><div className="ml-auto flex gap-2"><button type="button" className="btn" onClick={() => setProviderForm(true)} disabled={snapshot.running}><Network size={14} />Özel sağlayıcı</button><button type="button" className="btn btn-primary" onClick={() => setCredentialForm(true)} disabled={snapshot.running || !snapshot.providers.length}><Plus size={14} />Credential ekle</button></div></header>
    <div className="mb-4 grid gap-3 md:grid-cols-4">{[
      { label: 'Credential', value: rows.length, icon: KeyRound },
      { label: 'Aktif anahtar', value: snapshot.active_credential || 'Beklemede', icon: ShieldCheck, active: true },
      { label: 'Cooldown', value: cooldowns, icon: RefreshCw, warning: cooldowns > 0 },
      { label: 'Offline fallback', value: offline, icon: WifiOff },
    ].map((metric) => <div key={metric.label} className="surface p-3.5"><metric.icon size={15} className={metric.active ? 'accent' : metric.warning ? 'warning' : 'muted'} /><p className="mt-3 truncate text-[18px] font-semibold tracking-[-.03em]">{metric.value}</p><p className="dim mt-1 text-[9px] uppercase tracking-[.1em]">{metric.label}</p></div>)}</div>
    {testResult && <motion.section initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="surface mb-4 overflow-hidden"><header className="flex items-center px-4 py-3"><ShieldCheck size={14} className="accent" /><p className="ml-2 text-[11px] font-medium">{testResult.name} · {testResult.models.length} gerçek model</p><button type="button" className="btn btn-ghost icon-btn ml-auto" onClick={() => setTestResult(null)}><X size={13} /></button></header><div className="scroll code max-h-36 overflow-y-auto border-t border-[var(--line-soft)] p-4 muted">{testResult.models.length ? testResult.models.map((model) => <div key={model}>{model}</div>) : 'Model bulunamadı.'}</div></motion.section>}
    <section className="surface overflow-hidden"><header className="flex items-center border-b border-[var(--line-soft)] px-4 py-3"><div><h2 className="text-[12px] font-semibold">Canlı havuz tablosu</h2><p className="dim mt-1 text-[9px]">Sayaç her saniye core pool-state verisinden yenilenir.</p></div><button type="button" className="btn btn-ghost ml-auto" onClick={() => { void api.resetPool().then(() => { onChanged(); notify('Cooldown kayıtları sıfırlandı.', 'success'); }).catch((error) => notify(error.message, 'error')); }}><RefreshCw size={12} />Cooldown sıfırla</button></header>
      {rows.length ? <div className="scroll overflow-x-auto"><table className="w-full min-w-[980px] border-collapse text-left"><thead><tr className="dim border-b border-[var(--line-soft)] text-[9px] uppercase tracking-[.08em]">{['Sağlayıcı', 'Credential / model', 'Durum', 'Cooldown', 'İstek', 'Son hata', ''].map((heading) => <th key={heading} className="px-4 py-3 font-medium">{heading}</th>)}</tr></thead><tbody>{rows.map(({ provider, credential }) => {
        const active = snapshot.active_credential === credential.id && snapshot.running;
        const cooling = credential.waiting > 0;
        return <tr key={credential.id} className={`border-b border-[var(--line-soft)] last:border-0 ${active ? 'bg-[rgba(183,237,115,.035)]' : 'hover:bg-[rgba(255,255,255,.012)]'}`}><td className="px-4 py-3"><div className="flex items-center gap-2"><span className={`dot ${active ? 'active' : cooling ? 'running' : provider.offline ? '' : 'active'}`} /><div><p className="text-[11px] font-medium">{provider.name}</p><p className="dim mt-1 text-[9px]">{provider.id}{provider.offline ? ' · offline' : ''}</p></div></div></td><td className="px-4 py-3"><p className="code text-[10px]">{credential.id}</p><p className="muted mt-1 max-w-[240px] truncate text-[10px]">{credential.model}</p></td><td className="px-4 py-3"><span className={`badge ${active ? 'badge-active' : cooling ? 'badge-warning' : provider.offline ? '' : 'badge-active'}`}>{active ? 'Aktif çalışıyor' : cooling ? 'Cooldown' : provider.offline ? 'Offline yedek' : 'Kullanılabilir'}</span></td><td className="px-4 py-3"><span className={cooling ? 'warning code' : 'dim code'}>{cooling ? `${credential.waiting}s` : '0s'}</span></td><td className="px-4 py-3 code muted">{credential.requests}</td><td className="max-w-[280px] px-4 py-3"><p className="muted truncate text-[9px]" title={credential.last_error}>{credential.last_error || '—'}</p></td><td className="px-4 py-3"><div className="flex justify-end gap-1"><button type="button" className="btn btn-ghost icon-btn" title="Gerçek /models testi" disabled={testing === provider.id} onClick={() => void test(provider)}>{testing === provider.id ? <Spinner size={12} /> : <Server size={13} />}</button><button type="button" className="btn btn-ghost icon-btn danger" disabled={snapshot.running} title="Credential sil" onClick={() => setDeleting({ provider, credential })}><Trash2 size={13} /></button></div></td></tr>;
      })}</tbody></table></div> : <div className="p-4"><EmptyState icon={<Cloud size={26} />} title="Havuzda credential yok" detail="Bulut veya offline sağlayıcı seçin, model ve anahtar ekleyin. Havuz kesintiyi azaltır; sınırsız kullanım iddiası yoktur." /></div>}
    </section>
    <p className="dim mt-4 text-[10px] leading-relaxed">Core endpoint’i yalnızca localhost’tadır ve Electron oturum tokenı ister. Secret alanlar API snapshot’ına dahil edilmez.</p>
  </div>
  <AnimatePresence>{credentialForm && <CredentialForm snapshot={snapshot} onClose={() => setCredentialForm(false)} onSaved={() => { setCredentialForm(false); onChanged(); notify('Credential havuza eklendi.', 'success'); }} onError={(message) => notify(message, 'error')} />}</AnimatePresence>
  <AnimatePresence>{providerForm && <ProviderForm onClose={() => setProviderForm(false)} onSaved={() => { setProviderForm(false); onChanged(); notify('Özel sağlayıcı eklendi. Şimdi credential ekleyin.', 'success'); }} onError={(message) => notify(message, 'error')} />}</AnimatePresence>
  <AnimatePresence>{deleting && <Modal title="Credential kaldırılsın mı?" subtitle={`${deleting.provider.name} · ${deleting.credential.id}`} onClose={() => setDeleting(null)}><div className="p-5"><p className="muted text-[11px]">Model: {deleting.credential.model}</p><p className="muted mt-2 text-[10px] leading-relaxed">Secret ve public credential kaydı silinir. Diğer anahtarlar ve mevcut handoff etkilenmez.</p><div className="mt-5 flex justify-end gap-2"><button type="button" className="btn" onClick={() => setDeleting(null)}>Vazgeç</button><button type="button" className="btn btn-danger" onClick={() => void remove()}><Trash2 size={13} />Credential sil</button></div></div></Modal>}</AnimatePresence>
  </div>;
}
