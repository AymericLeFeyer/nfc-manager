// Les tags : une carte par puce, avec ses actions, son nombre de scans et le dernier.
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Plus, Search } from 'lucide-react';
import { Empty, Notice, PageHeader, ago, cx } from 'vibe-design';
import { useCatalog, useTags } from '@/lib/api';
import { GROUP, groupOf, integrationOf } from '@/lib/model';

export function TagsPage() {
  const { data: tags, error } = useTags();
  const { data: catalog } = useCatalog();
  const [q, setQ] = useState('');
  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return (tags ?? []).filter((t) => !n || [t.name, t.id, t.location, t.description].some((x) => x?.toLowerCase().includes(n)));
  }, [tags, q]);

  return (
    <div className="space-y-4">
      <PageHeader kicker="Puces NFC" title="Tags" right={<>
        {(tags?.length ?? 0) > 6 && (
          <label className="relative">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher" aria-label="Chercher un tag" className="!py-1.5 !pl-8 w-44" />
          </label>
        )}
        <Link to="/tags/new" className="btn btn-primary"><Plus size={15} />Nouveau tag</Link>
      </>} />
      {error && <Notice tone="warn">{(error as Error).message}</Notice>}
      {tags && !tags.length && <Empty>Aucun tag pour l’instant. Crée-en un, écris son URL sur une puce NFC, et scanne.</Empty>}
      {tags && tags.length > 0 && !shown.length && <Empty>Aucun tag ne correspond à « {q} ».</Empty>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((t) => {
          const g = GROUP[groupOf(t, catalog)];
          return (
            <Link key={t.id} to={`/tags/${encodeURIComponent(t.id)}`} className={cx('panel flex min-w-0 flex-col gap-3 p-4 transition hover:border-hud/50', !t.enabled && 'opacity-55')}>
              <div className="flex items-start gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border text-2xl" style={{ borderColor: `color-mix(in srgb, ${g.color} 50%, transparent)`, background: `color-mix(in srgb, ${g.color} 8%, transparent)` }}>{t.emoji}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-display text-base font-semibold">{t.name}</div>
                  <div className="truncate text-xs text-muted">{t.location || <span className="font-mono">{t.id}</span>}</div>
                </div>
                <span className="chip border-line text-muted">{t.scanCount || 0} scan{(t.scanCount ?? 0) > 1 ? 's' : ''}</span>
              </div>
              <ul className="space-y-1 text-[12.5px]">
                {t.actions.map((a, i) => {
                  const c = GROUP[integrationOf(a.type, catalog)].color;
                  return (
                    <li key={a.id ?? i} className={cx('flex min-w-0 items-center gap-2', a.enabled === false && 'text-faint line-through')}>
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: c, boxShadow: `0 0 6px ${c}` }} />
                      <span className="truncate">{a.summary}</span>
                    </li>
                  );
                })}
                {!t.actions.length && <li className="text-faint">Aucune action</li>}
              </ul>
              <div className="mt-auto flex items-center gap-2 border-t border-line-soft pt-2 text-[11px] text-muted">
                <span className="label !text-[9.5px]">Dernier scan</span>
                <span className="num ml-auto">{t.lastScanAt ? ago(t.lastScanAt) : 'jamais'}</span>
                {!t.enabled && <span className="chip border-warn/40 text-warn">désactivé</span>}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
