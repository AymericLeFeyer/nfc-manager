// Un tag : URL à écrire sur la puce, réglages, actions (dans l'ordre), test, derniers déclenchements, suppression.
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, Copy, Play, Plus, Trash2, X } from 'lucide-react';
import { Empty, Notice, PageHeader, Panel, cx } from 'vibe-design';
import { api, copy, fireTest, useCatalog, useInfo, useTag, type Action, type ActionDef, type Field, type Tag } from '@/lib/api';
import { GROUP, STATUS_LABEL, integrationOf } from '@/lib/model';
import { HistoryList } from '@/components/HistoryList';

type Form = Pick<Tag, 'id' | 'name' | 'emoji' | 'location' | 'description' | 'enabled'> & { cooldown: number | string; actions: Action[] };

const blank = (id: string): Form => ({ id, name: '', emoji: '🏷️', location: '', description: '', cooldown: 10, enabled: true, actions: [] });
const fromTag = (t: Tag): Form => ({
  id: t.id, name: t.name, emoji: t.emoji, location: t.location, description: t.description, cooldown: t.cooldown, enabled: t.enabled,
  actions: t.actions.map(({ id, type, enabled, params }) => ({ id, type, enabled, params: { ...params } })),
});

function Label({ text, required, wide, children }: { text: string; required?: boolean; wide?: boolean; children: React.ReactNode }) {
  return (
    <label className={cx('block min-w-0 space-y-1', wide && 'sm:col-span-2')}>
      <span className="label block">{text}{required && <span className="text-hud"> *</span>}</span>
      {children}
    </label>
  );
}

function FieldInput({ f, value, onChange }: { f: Field; value: unknown; onChange: (v: unknown) => void }) {
  const v = value ?? f.default ?? '';
  if (f.type === 'select') {
    return <select value={String(v)} onChange={(e) => onChange(e.target.value)} required={f.required} className="w-full">
      {f.options?.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
    </select>;
  }
  if (f.type === 'checkbox') {
    return <input type="checkbox" checked={v === true || v === 'true'} onChange={(e) => onChange(e.target.checked)} className="!p-0 h-4 w-4 accent-[var(--hud)]" />;
  }
  if (f.type === 'textarea' || f.type === 'json') {
    return <textarea value={typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v)} onChange={(e) => onChange(e.target.value)} placeholder={f.placeholder}
      required={f.required} rows={3} className="w-full font-mono text-[12.5px]" />;
  }
  return <input type={f.type === 'number' ? 'number' : 'text'} value={String(v)} onChange={(e) => onChange(e.target.value)} placeholder={f.placeholder}
    required={f.required} className={cx('w-full', f.type === 'number' && 'num')} />;
}

function ActionCard({ a, def, i, n, set, move, remove }: {
  a: Action; def?: ActionDef; i: number; n: number; set: (a: Action) => void; move: (d: -1 | 1) => void; remove: () => void;
}) {
  const g = GROUP[integrationOf(a.type)];
  return (
    <div className={cx('panel p-3.5', a.enabled === false && 'opacity-60')} style={{ borderLeft: `2px solid ${g.color}` }}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="num text-[11px] text-faint">{String(i + 1).padStart(2, '0')}</span>
        <span className="text-lg leading-none">{def?.icon ?? '❔'}</span>
        <span className="min-w-0 truncate font-semibold">{def?.label ?? a.type}</span>
        <label className="ml-auto flex items-center gap-1.5 text-xs text-muted">
          <input type="checkbox" checked={a.enabled !== false} onChange={(e) => set({ ...a, enabled: e.target.checked })} className="!p-0 h-3.5 w-3.5 accent-[var(--hud)]" />active
        </label>
        <div className="flex items-center gap-1">
          <button type="button" className="btn !px-1.5 !py-1" onClick={() => move(-1)} disabled={i === 0} title="Monter" aria-label="Monter"><ArrowUp size={14} /></button>
          <button type="button" className="btn !px-1.5 !py-1" onClick={() => move(1)} disabled={i === n - 1} title="Descendre" aria-label="Descendre"><ArrowDown size={14} /></button>
          <button type="button" className="btn !px-1.5 !py-1 hover:!text-bad" onClick={remove} title="Supprimer l’action" aria-label="Supprimer l’action"><X size={14} /></button>
        </div>
      </div>
      {def ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {def.fields.map((f) => (
            <Label key={f.key} text={f.label} required={f.required} wide={f.type === 'textarea' || f.type === 'json'}>
              <FieldInput f={f} value={a.params[f.key]} onChange={(v) => set({ ...a, params: { ...a.params, [f.key]: v } })} />
            </Label>
          ))}
        </div>
      ) : <p className="text-sm text-bad">Type d’action inconnu : {a.type}</p>}
    </div>
  );
}

function UrlBox({ url }: { url: string }) {
  return (
    <div className="flex items-start gap-2">
      <code className="min-w-0 flex-1 break-all rounded-md border border-line bg-panel-2 px-3 py-2 font-mono text-[12.5px] text-hud">{url}</code>
      <button type="button" className="btn" onClick={() => copy(url, () => toast.success('Copié'))}><Copy size={14} />Copier</button>
    </div>
  );
}

export function TagPage() {
  const { id: raw = 'new' } = useParams();
  const [qs] = useSearchParams();
  const isNew = raw === 'new';
  const nav = useNavigate();
  const qc = useQueryClient();
  const { data: catalog } = useCatalog();
  const { data: info } = useInfo();
  const { data: tag, error } = useTag(isNew ? undefined : raw);
  const [form, setForm] = useState<Form | null>(isNew ? blank(qs.get('id') ?? '') : null);
  const [newType, setNewType] = useState('');
  const [busy, setBusy] = useState<'save' | 'test' | null>(null);

  // le formulaire part du tag enregistré (à l'ouverture et après chaque enregistrement), pas à chaque rafraîchissement
  const loaded = useRef<string | null>(null);
  useEffect(() => { if (isNew) { loaded.current = null; setForm(blank(qs.get('id') ?? '')); } }, [isNew, qs]);
  useEffect(() => { if (tag && loaded.current !== tag.id) { loaded.current = tag.id; setForm(fromTag(tag)); } }, [tag]);
  useEffect(() => { if (catalog && !newType) setNewType(catalog.actions[0]?.type ?? ''); }, [catalog, newType]);

  if (error) return <Notice tone="warn" action={<Link to="/tags" className="btn">Retour</Link>}>{(error as Error).message}</Notice>;
  if (!form || !catalog) return <PageHeader kicker="Tag" title="Chargement…" />;

  const set = (patch: Partial<Form>) => setForm({ ...form, ...patch });
  const setAction = (i: number, a: Action) => set({ actions: form.actions.map((x, j) => (j === i ? a : x)) });
  const moveAction = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= form.actions.length) return;
    const list = [...form.actions];
    [list[i], list[j]] = [list[j], list[i]];
    set({ actions: list });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('save');
    try {
      const body = { ...form, id: form.id.trim(), cooldown: Number(form.cooldown) };
      const saved = isNew ? await api<Tag>('/tags', 'POST', body) : await api<Tag>(`/tags/${encodeURIComponent(form.id)}`, 'PUT', body);
      toast.success('Enregistré');
      await qc.invalidateQueries();
      if (isNew) nav(`/tags/${encodeURIComponent(saved.id)}`, { replace: true });
      else setForm(fromTag(saved));
    } catch (err) { toast.error((err as Error).message); }
    setBusy(null);
  };
  const test = async () => {
    setBusy('test');
    try {
      const r = await fireTest(form.id);
      const text = `${STATUS_LABEL[r.status] ?? r.status} : ${r.results.map((x) => x.message).join(' · ') || r.message || ''}`;
      (r.status === 'ok' ? toast.success : r.status === 'error' ? toast.error : toast.warning)(text);
      await qc.invalidateQueries();
    } catch (err) { toast.error((err as Error).message); }
    setBusy(null);
  };
  const remove = async () => {
    if (!tag || !confirm(`Supprimer le tag « ${tag.name} » ? La puce ne fera plus rien.`)) return;
    try {
      await api(`/tags/${encodeURIComponent(tag.id)}`, 'DELETE');
      await qc.invalidateQueries();
      toast.success('Tag supprimé');
      nav('/tags');
    } catch (err) { toast.error((err as Error).message); }
  };

  const url = tag?.url ?? `${info?.baseUrl ?? ''}/t/${form.id || '<identifiant>'}`;
  return (
    <form className="space-y-4" onSubmit={save} autoComplete="off">
      <PageHeader kicker={isNew ? 'Nouveau tag' : <Link to="/tags" className="hover:underline">Tags</Link>}
        title={<h1 className="flex min-w-0 items-center gap-2 text-2xl font-semibold md:text-3xl"><span>{form.emoji}</span><span className="truncate">{isNew ? (form.name || 'Nouveau tag') : tag?.name}</span></h1>}
        right={<>
          {!isNew && <button type="button" className="btn" onClick={test} disabled={busy !== null} title="Exécute les actions enregistrées (sans anti-rebond, sans compter de scan)"><Play size={14} />{busy === 'test' ? 'Test…' : 'Tester'}</button>}
          <button type="submit" className="btn btn-primary" disabled={busy !== null}>Enregistrer</button>
        </>} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="space-y-4">
          {!isNew && tag && (
            <Panel title="Puce NFC" accent="var(--hud)">
              <div className="space-y-3">
                <p className="text-xs text-muted">URL à écrire sur la puce NFC (enregistrement de type « URL »)</p>
                <UrlBox url={url} />
                <details className="group text-sm">
                  <summary className="cursor-pointer text-muted hover:text-text">Déclencher sans ouvrir Safari (automatisation Raccourcis)</summary>
                  <div className="mt-2 space-y-2">
                    <p className="text-xs text-muted">Raccourcis → Automatisation → NFC → scanne cette puce → « Exécuter immédiatement » → action « Obtenir le contenu de l’URL » avec :</p>
                    <UrlBox url={tag.fireUrl} />
                  </div>
                </details>
              </div>
            </Panel>
          )}

          <Panel title="Tag">
            <div className="grid gap-3 sm:grid-cols-2">
              {isNew && (
                <Label text="Identifiant (dans l’URL, définitif)" required wide>
                  <input value={form.id} onChange={(e) => set({ id: e.target.value })} placeholder="tiroir-chips" pattern="[a-z0-9][a-z0-9\-]{0,39}" required className="w-full font-mono" />
                  <span className="block text-xs text-faint">Minuscules, chiffres et tirets. URL : <span className="font-mono">{url}</span></span>
                </Label>
              )}
              <Label text="Nom" required><input value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="Tiroir à chips" required className="w-full" /></Label>
              <Label text="Emoji"><input value={form.emoji} onChange={(e) => set({ emoji: e.target.value })} className="w-full" /></Label>
              <Label text="Emplacement"><input value={form.location} onChange={(e) => set({ location: e.target.value })} placeholder="Cuisine" className="w-full" /></Label>
              <Label text="Anti-rebond (secondes)"><input type="number" min={0} max={3600} value={form.cooldown} onChange={(e) => set({ cooldown: e.target.value })} className="num w-full" /></Label>
              <Label text="Description" wide><input value={form.description} onChange={(e) => set({ description: e.target.value })} placeholder="À quoi sert ce tag" className="w-full" /></Label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.enabled} onChange={(e) => set({ enabled: e.target.checked })} className="!p-0 h-4 w-4 accent-[var(--hud)]" />Tag actif
              </label>
            </div>
          </Panel>
        </div>

        <Panel title="Actions" right={<span className="text-[11px] text-muted">exécutées dans l’ordre à chaque scan</span>}>
          <div className="space-y-3">
            {form.actions.map((a, i) => (
              <ActionCard key={a.id ?? `n${i}`} a={a} def={catalog.actions.find((d) => d.type === a.type)} i={i} n={form.actions.length}
                set={(x) => setAction(i, x)} move={(d) => moveAction(i, d)} remove={() => set({ actions: form.actions.filter((_, j) => j !== i) })} />
            ))}
            {!form.actions.length && <Empty>Aucune action.</Empty>}
            <div className="flex gap-2">
              <select value={newType} onChange={(e) => setNewType(e.target.value)} className="min-w-0 flex-1" aria-label="Type d’action à ajouter">
                {catalog.actions.map((d) => <option key={d.type} value={d.type}>{d.icon} {d.label}</option>)}
              </select>
              <button type="button" className="btn" onClick={() => newType && set({ actions: [...form.actions, { type: newType, enabled: true, params: {} }] })}><Plus size={14} />Ajouter l’action</button>
            </div>
            <p className="text-xs text-muted">Variables possibles dans les textes : {['date', 'time', 'datetime', 'weekday', 'tag.name', 'tag.id'].map((v) => <code key={v} className="mr-1 rounded bg-panel-2 px-1 font-mono text-[11.5px]">{`{{${v}}}`}</code>)}</p>
          </div>
        </Panel>
      </div>

      {!isNew && tag && (
        <>
          <Panel title="Derniers déclenchements" accent="var(--hud)">
            <HistoryList rows={tag.history} withTag={false} />
          </Panel>
          <div><button type="button" className="btn hover:!border-bad/60 hover:!text-bad" onClick={remove}><Trash2 size={14} />Supprimer ce tag</button></div>
        </>
      )}
    </form>
  );
}
