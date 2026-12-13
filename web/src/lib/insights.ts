// Ce que le centre de contrôle tire des vraies données : tags dormants, déclenchements récents, taux de réussite,
// santé des intégrations, tendances par jour. Le serveur garde les 500 derniers déclenchements (history.json).
import type { Catalog, HistoryEntry, Status, Tag } from './api';
import { DAY, INTEGRATIONS, health, integrationOf, ran } from './model';

const dayKey = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export function analyse(tags: Tag[], history: HistoryEntry[], status: Status | undefined, catalog: Catalog | undefined, now = Date.now()) {
  // les tests (bouton « Tester ») ne comptent pas comme des scans
  const fires = history.filter((h) => h.source !== 'test');
  const lastByTag = new Map<string, HistoryEntry>();
  for (const h of fires) if (!lastByTag.has(h.tagId)) lastByTag.set(h.tagId, h);
  const lastFire = fires[0] ?? null;

  const active = tags.filter((t) => t.enabled);
  const never = active.filter((t) => !t.lastScanAt);
  const dormant = active.filter((t) => !t.lastScanAt || now - t.lastScanAt > 30 * DAY);
  const alive = active.length - dormant.length;

  // réussite des actions exécutées sur 30 jours
  const last30 = fires.filter((h) => now - h.at < 30 * DAY && ran(h));
  const actions30 = last30.flatMap((h) => h.results);
  const ok30 = actions30.filter((r) => r.ok).length;
  const reliability = actions30.length ? (ok30 / actions30.length) * 100 : null;

  const week = fires.filter((h) => now - h.at < 7 * DAY);
  const failsWeek = week.filter((h) => h.status === 'error' || h.status === 'partial');
  const failsDay = failsWeek.filter((h) => now - h.at < DAY);
  const skippedWeek = week.filter((h) => h.status === 'skipped').length;
  const day = fires.filter((h) => now - h.at < DAY);

  // intégrations utilisées par au moins un tag actif : 1 point si le dernier appel a réussi, ½ si jamais appelée, 0 sinon
  const used = INTEGRATIONS.filter((k) => active.some((t) => t.actions.some((a) => a.enabled !== false && integrationOf(a.type, catalog) === k)));
  const healths = Object.fromEntries(INTEGRATIONS.map((k) => [k, health(status?.integrations[k])])) as Record<(typeof INTEGRATIONS)[number], ReturnType<typeof health>>;
  const pts: number[] = used.map((k) => (healths[k].tone === 'good' ? 1 : healths[k].tone === 'warn' ? 0.5 : 0));
  const integrationScore = status && used.length ? (pts.reduce((a, b) => a + b, 0) / used.length) * 100 : null;

  // tendances : 14 derniers jours, du plus ancien à aujourd'hui
  const days = Array.from({ length: 14 }, (_, i) => dayKey(now - (13 - i) * DAY));
  const per = new Map(days.map((d) => [d, [] as HistoryEntry[]]));
  for (const h of fires) per.get(dayKey(h.at))?.push(h);
  const trend = days.map((d) => {
    const xs = per.get(d)!;
    const done = xs.filter(ran);
    const res = done.flatMap((h) => h.results);
    return {
      scans: xs.length,
      success: res.length ? (res.filter((r) => r.ok).length / res.length) * 100 : null,
      ms: median(done.map((h) => h.results.reduce((n, r) => n + (r.ms ?? 0), 0))),
      tags: new Set(xs.map((h) => h.tagId)).size,
    };
  });

  // configuration : tags actifs sans action active, actions qui visent une intégration non configurée
  const empty = active.filter((t) => !t.actions.some((a) => a.enabled !== false));
  const orphan = active.filter((t) => t.actions.some((a) => {
    if (a.enabled === false) return false;
    const k = integrationOf(a.type, catalog);
    return k !== 'http' && status && !status.integrations[k].configured;
  }));

  return {
    fires, lastByTag, lastFire, active, never, dormant, alive, last30, actions30: actions30.length, ok30, reliability,
    week, failsWeek, failsDay, skippedWeek, day, used, healths, integrationScore, trend, empty, orphan,
    disabled: tags.filter((t) => !t.enabled),
  };
}
export type Insights = ReturnType<typeof analyse>;
