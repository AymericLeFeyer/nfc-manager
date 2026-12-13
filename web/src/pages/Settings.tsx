// Réglages : adresses et jetons des services appelés par les actions (secrets masqués), test de chaque service, thème.
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Lock, PlugZap } from 'lucide-react';
import { Notice, PageHeader, Panel, ThemePicker, ago, cx } from 'vibe-design';
import { api, useInfo, useSettings, useStatus, type Setting } from '@/lib/api';
import { GROUP, health, type GroupKey } from '@/lib/model';

/** Le réglage qui porte le bouton « Tester » de chaque service. */
const TESTABLE: Record<string, 'move' | 'ha' | 'mealie'> = { move_url: 'move', ha_url: 'ha', mealie_url: 'mealie' };
const SECTIONS: { title: string; group?: GroupKey; keys: string[] }[] = [
  { title: 'NFC Manager', keys: ['public_url'] },
  { title: 'Move', group: 'move', keys: ['move_url'] },
  { title: 'Home Assistant', group: 'ha', keys: ['ha_url', 'ha_token'] },
  { title: 'Bonap (Mealie)', group: 'mealie', keys: ['mealie_url', 'mealie_token'] },
];

export function SettingsPage() {
  const { data: list, error } = useSettings();
  const { data: status } = useStatus();
  const { data: info } = useInfo();
  const qc = useQueryClient();
  const [form, setForm] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);
  useEffect(() => { if (list) setForm(Object.fromEntries(list.map((s) => [s.key, s.value]))); }, [list]);

  const save = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!list) return;
    setBusy(true);
    try {
      // un réglage fixé par l'environnement n'est pas envoyé ; un secret masqué est ignoré par le serveur
      const body = Object.fromEntries(list.filter((s) => !s.locked).map((s) => [s.key, form[s.key] ?? '']));
      await api('/settings', 'PUT', body);
      await qc.invalidateQueries();
      toast.success('Réglages enregistrés');
    } catch (err) { toast.error((err as Error).message); }
    setBusy(false);
  };
  const test = async (key: 'move' | 'ha' | 'mealie') => {
    setTesting(key);
    const r = await api<{ ok: boolean; message: string }>(`/settings/test/${key}`, 'POST').catch((err) => ({ ok: false, message: (err as Error).message }));
    (r.ok ? toast.success : toast.error)(`${GROUP[key].label} : ${r.message}`);
    await qc.invalidateQueries({ queryKey: ['status'] });
    setTesting(null);
  };

  const byKey = (k: string) => list?.find((s) => s.key === k);
  const other = list?.filter((s) => !SECTIONS.some((x) => x.keys.includes(s.key))) ?? [];

  return (
    <form className="space-y-4" onSubmit={save} autoComplete="off">
      <PageHeader kicker="Configuration" title="Réglages" right={<button type="submit" className="btn btn-primary" disabled={busy || !list}>Enregistrer</button>} />
      <p className="max-w-3xl text-sm text-muted">Adresses et jetons des services que les actions appellent. Une valeur fixée dans les variables d’environnement de la stack est verrouillée ici. Les jetons enregistrés ne sont jamais renvoyés : ils restent masqués.</p>
      {error && <Notice tone="warn">{(error as Error).message}</Notice>}
      <div className="grid gap-4 lg:grid-cols-2">
        {[...SECTIONS, ...(other.length ? [{ title: 'Autres', keys: other.map((s) => s.key) }] : [])].map((sec) => {
          const g = 'group' in sec && sec.group ? sec.group : undefined;
          const integ = g && g !== 'none' ? status?.integrations[g as 'move' | 'ha' | 'mealie'] : undefined;
          const h = health(integ);
          const testKey = sec.keys.map((k) => TESTABLE[k]).find(Boolean);
          return (
            <Panel key={sec.title} title={sec.title} accent={g ? GROUP[g].color : 'var(--hud)'}
              right={integ && <span className={cx('label !text-[9.5px]', h.tone === 'bad' ? '!text-bad' : h.tone === 'good' ? '!text-good' : '')} title={h.error ?? undefined}>{h.word}{h.at && !h.error ? ` · ${ago(h.at)}` : ''}</span>}>
              <div className="space-y-3">
                {sec.keys.map((k) => byKey(k)).filter((s): s is Setting => !!s).map((s) => (
                  <label key={s.key} className="block space-y-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="label">{s.label}</span>
                      {s.locked && <span className="chip border-hud/40 text-hud" title="Fixé par une variable d’environnement de la stack"><Lock size={10} />env {s.env}</span>}
                    </span>
                    <input name={s.key} type={s.secret ? 'password' : 'text'} value={form[s.key] ?? ''} disabled={s.locked}
                      onChange={(e) => setForm({ ...form, [s.key]: e.target.value })} className="w-full disabled:opacity-60" />
                  </label>
                ))}
                {testKey && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button type="button" className="btn" onClick={() => test(testKey)} disabled={testing !== null}><PlugZap size={14} />{testing === testKey ? 'Test…' : 'Tester'}</button>
                    {h.error && <span className="min-w-0 text-xs text-bad">{h.error}</span>}
                    {!h.error && integ?.lastTest && <span className="min-w-0 text-xs text-muted">Dernier test {ago(integ.lastTest.at)} : {integ.lastTest.message}</span>}
                  </div>
                )}
                {sec.title === 'NFC Manager' && <p className="text-xs text-faint">C’est l’adresse écrite sur les puces : elle doit rester stable.</p>}
              </div>
            </Panel>
          );
        })}
        <Panel title="Affichage">
          <div className="space-y-3">
            <div><span className="label mb-1 block">Thème</span><ThemePicker /></div>
            {info && <p className="text-xs text-faint">NFC Manager <span className="num">{info.version}</span> · {info.baseUrl}</p>}
          </div>
        </Panel>
      </div>
    </form>
  );
}
