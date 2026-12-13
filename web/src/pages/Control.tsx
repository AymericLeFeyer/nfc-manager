// Centre de contrôle : le scan NFC (antenne, tags, intégrations), « En bref », les indices, les tendances et
// les derniers déclenchements. Tout vient des vraies données : tags, historique (500 derniers) et état des intégrations.
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { Activity, MoonStar, PlugZap, Settings2, TriangleAlert, type LucideIcon } from 'lucide-react';
import { BriefTag, HudPop, Indices, Notice, PageHeader, Panel, ago, cx, pct, useDismiss, useMedia, type HudTone } from 'vibe-design';
import { useCatalog, useHistory, useStatus, useTags } from '@/lib/api';
import { analyse, type Insights } from '@/lib/insights';
import { GROUP, STATUS_LABEL, integrationOf, plural } from '@/lib/model';
import { NfcScan } from '@/components/NfcScan';
import { HistoryList } from '@/components/HistoryList';
import { Sparkline } from '@/components/Sparkline';

/** Le cœur d'un message d'erreur d'action : « HTTP 401 : Unauthorized », « pas de réponse en 10 s »… */
function shortErr(msg: string) {
  const http = /HTTP \d{3}.*$/.exec(msg)?.[0];
  const s = http ?? msg.split(' : ').at(-1) ?? msg;
  return s.length > 60 ? `${s.slice(0, 57)}…` : s;
}

export function ControlPage() {
  const { data: tags, error } = useTags();
  const { data: history } = useHistory(500);
  const { data: status } = useStatus();
  const { data: catalog } = useCatalog();
  const ins = useMemo(() => analyse(tags ?? [], history ?? [], status, catalog), [tags, history, status, catalog]);

  // « En bref » → zone ouverte sur le scan
  const [focus, setFocus] = useState<string | null>(null);
  const [pin, setPin] = useState<{ key: string; n: number } | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const scanRef = useRef<HTMLDivElement>(null);
  const pick = (zone: string | null) => {
    setPin(zone ? { key: zone, n: Date.now() } : null);
    const r = scanRef.current?.getBoundingClientRect();
    if (zone && r && (r.bottom < 120 || r.top > window.innerHeight - 120)) scanRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const fmtMs = (v: number) => (v >= 1000 ? `${(v / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} s` : `${Math.round(v)} ms`);
  const t = ins.trend;
  const healthy = ins.used.filter((k) => ins.healths[k].tone === 'good');

  return (
    <div className="space-y-5 lg:space-y-4">
      <PageHeader kicker="Centre de contrôle" title="Tags et déclenchements" right={<Link to="/historique" className="label hover:text-hud">historique →</Link>} />
      {error && <Notice tone="warn">{(error as Error).message}</Notice>}
      {tags && !tags.length && (
        <Notice action={<Link to="/tags/new" className="btn btn-primary">Créer un tag</Link>}>
          Aucun tag pour l’instant : crée-en un, écris son URL sur une puce NFC, et scanne.
        </Notice>
      )}

      <div className="grid gap-5 lg:grid-cols-[1.45fr_1fr] lg:gap-4 [&>*]:min-w-0">
        <div ref={scanRef} className="scroll-mt-20">
          <Panel className="h-full overflow-hidden !p-0">
            <NfcScan tags={tags ?? []} ins={ins} status={status} catalog={catalog} focus={focus} pin={pin} onPin={setPinned} />
          </Panel>
        </div>

        <div className="flex flex-col gap-5 lg:gap-4">
          <Panel title="En bref" accent="var(--hud)" className="flex-1">
            <Brief ins={ins} ready={!!tags && !!history && !!status} active={pinned} onFocus={setFocus} onPick={pick} />
          </Panel>
          <Panel title="Indices" accent="var(--hud)">
            <Indices items={[
              { key: 'fiabilite', label: 'Fiabilité', value: ins.reliability, color: 'var(--good)', title: 'Indice de fiabilité',
                explain: <><p>La part des actions qui ont réussi parmi celles exécutées par un scan ou un raccourci ces 30 derniers jours (les tests, les scans ignorés par l’anti-rebond et les tags désactivés ne comptent pas). <b>100</b> = aucune action en échec.</p>
                  <p>Calcul : actions réussies ÷ actions exécutées × 100. En ce moment <b>{ins.ok30}</b> sur <b>{ins.actions30}</b>, en <b>{plural(ins.last30.length, 'déclenchement')}</b>{ins.actions30 ? '' : ' : pas encore de quoi calculer'}.</p></> },
              { key: 'vitalite', label: 'Vitalité', value: ins.active.length ? (ins.alive / ins.active.length) * 100 : null, color: 'var(--hud)', title: 'Indice de vitalité',
                explain: <><p>La part des tags actifs qui ont servi ces 30 derniers jours : une puce jamais scannée, ou oubliée depuis un mois, fait baisser l’indice. <b>100</b> = tous les tags actifs servent.</p>
                  <p>Calcul : tags actifs scannés depuis moins de 30 jours ÷ tags actifs × 100. En ce moment <b>{ins.alive}</b> sur <b>{ins.active.length}</b> ({plural(ins.never.length, 'jamais scanné', 'jamais scannés')}, {ins.dormant.length - ins.never.length} sans scan depuis 30 jours).</p></> },
              { key: 'integrations', label: 'Services', value: ins.integrationScore, color: 'var(--c-ha)', title: 'Santé des intégrations',
                explain: <><p>Les intégrations dont se servent les tags actifs : <b>1 point</b> si leur dernier appel (scan ou test des réglages) a réussi, <b>½ point</b> si elles sont configurées mais pas encore appelées, <b>0</b> si le dernier appel a échoué ou si l’adresse ou le jeton manque.</p>
                  <p>Calcul : points ÷ intégrations utilisées × 100. {ins.used.length ? <>Utilisées : {ins.used.map((k, i) => <span key={k}>{i ? ', ' : ''}<b>{GROUP[k].short}</b> ({ins.healths[k].word.toLowerCase()})</span>)} ; {healthy.length} sur {ins.used.length} opérationnelle{healthy.length > 1 ? 's' : ''}.</> : 'Aucun tag actif n’utilise encore d’intégration.'}</p></> },
            ]} />
          </Panel>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Trend label="Scans · 14 j" values={t.map((d) => d.scans)} bars color="var(--hud)" f={(v) => String(Math.round(v))} unit="aujourd’hui" />
        <Trend label="Réussite · 14 j" values={t.map((d) => d.success)} color="var(--good)" f={(v) => `${Math.round(v)} %`} />
        <Trend label="Exécution · 14 j" values={t.map((d) => d.ms)} color="var(--c-move)" f={fmtMs} hint="durée médiane d’un scan" />
        <Trend label="Tags utilisés · 14 j" values={t.map((d) => d.tags)} bars color="var(--c-mealie)" f={(v) => String(Math.round(v))} unit="aujourd’hui" />
      </div>

      <Panel title="Derniers déclenchements" accent="var(--hud)" right={<Link to="/historique" className="label hover:text-hud">tout →</Link>}>
        <HistoryList rows={history?.slice(0, 8)} compact />
      </Panel>
    </div>
  );
}

function Trend({ label, values, color, f, bars, unit, hint }: { label: string; values: (number | null)[]; color: string; f: (v: number) => string; bars?: boolean; unit?: string; hint?: string }) {
  const known = values.filter((v): v is number => v !== null);
  const last = bars ? values.at(-1) ?? null : [...values].reverse().find((v) => v !== null) ?? null;
  const narrow = !useMedia('(min-width: 640px)');
  const avg = known.length ? known.reduce((a, b) => a + b, 0) / known.length : null;
  return (
    <div className="panel p-3.5" title={hint}>
      <div className="label truncate !text-[9.5px]">{label}</div>
      <div className="mt-1 flex items-end justify-between gap-2">
        <div className="num min-w-0 whitespace-nowrap text-xl font-semibold">{last === null ? '—' : f(last)}</div>
        <Sparkline values={bars ? values.map((v) => v ?? 0) : values} color={color} width={narrow ? 64 : 96} height={32} bars={bars} />
      </div>
      <div className="num mt-0.5 truncate text-[11px] text-muted">{unit ? `${unit} · ` : ''}moy. {avg === null ? '—' : f(avg)}</div>
    </div>
  );
}

/** « En bref » : une pastille par sujet, rouge / jaune / vert ; un clic ouvre la zone sur le scan. */
function Brief({ ins, ready, active, onFocus, onPick }: {
  ins: Insights; ready: boolean; active: string | null; onFocus: (k: string | null) => void; onPick: (k: string | null) => void;
}) {
  const desktop = useMedia('(min-width: 1024px)');
  const nav = useNavigate();
  const [open, setOpen] = useState<string | null>(null);
  const box = useDismiss<HTMLDivElement>(open !== null, () => setOpen(null));

  const lf = ins.lastFire;
  const fail = ins.failsWeek[0];
  const failZone = fail ? integrationOf(fail.results.find((r) => !r.ok)?.type ?? 'http') : null;
  const bad = ins.used.filter((k) => ins.healths[k].tone === 'bad');
  const warn = ins.used.filter((k) => ins.healths[k].tone === 'warn');
  const weekRate = (() => { const res = ins.week.flatMap((h) => h.results); return res.length ? pct(res.filter((r) => r.ok).length, res.length) : null; })();

  const items: { key: string; zone: string | null; label: string; icon: LucideIcon; color: string; tone: HudTone; word?: string; text: ReactNode; wide?: boolean }[] = [
    { key: 'activity', zone: 'last', label: 'Activité', icon: Activity, color: 'var(--hud)', wide: true,
      tone: !ready ? 'none' : !ins.fires.length ? 'none' : ins.week.length ? (weekRate !== null && weekRate < 80 ? 'warn' : 'good') : 'ok',
      word: ready && ins.fires.length && !ins.week.length ? 'Calme' : undefined,
      text: !ready ? 'Chargement…' : lf
        ? `${plural(ins.week.length, 'déclenchement')} en 7 jours${weekRate !== null ? `, ${weekRate} % d’actions réussies` : ''}. Dernier : ${lf.emoji ?? ''} ${lf.tagName}, ${ago(lf.at)}.`
        : 'Aucun scan pour l’instant.' },
    { key: 'fails', zone: failZone, label: 'Échecs', icon: TriangleAlert, color: 'var(--bad)',
      tone: !ready || !ins.fires.length ? 'none' : ins.failsDay.length ? 'bad' : ins.failsWeek.length ? 'warn' : 'good',
      word: ready && ins.fires.length && !ins.failsWeek.length ? 'Aucun' : undefined,
      text: !ready ? '' : fail
        ? `${plural(ins.failsWeek.length, 'échec')} en 7 jours, dernier ${ago(fail.at)} : ${fail.tagName} (${shortErr(fail.results.find((r) => !r.ok)?.message ?? fail.message ?? STATUS_LABEL[fail.status])}).`
        : ins.fires.length ? 'Aucune action en échec ces 7 derniers jours.' : 'Pas encore de déclenchement.' },
    { key: 'dormant', zone: 'dormant', label: 'Tags dormants', icon: MoonStar, color: 'var(--c-none)',
      tone: !ready || !ins.active.length ? 'none' : ins.never.length ? 'warn' : ins.dormant.length ? 'ok' : 'good',
      text: !ready ? '' : !ins.active.length ? 'Aucun tag actif.' : ins.dormant.length
        ? `${ins.never.length ? `${plural(ins.never.length, 'tag')} jamais scanné${ins.never.length > 1 ? 's' : ''}` : ''}${ins.never.length && ins.dormant.length > ins.never.length ? ', ' : ''}${ins.dormant.length > ins.never.length ? `${ins.dormant.length - ins.never.length} sans scan depuis 30 jours` : ''} : ${ins.dormant.slice(0, 3).map((t) => t.name).join(', ')}${ins.dormant.length > 3 ? '…' : '.'}`
        : `Les ${plural(ins.active.length, 'tag actif', 'tags actifs')} ont tous servi ce mois-ci.` },
    { key: 'integrations', zone: bad[0] ?? warn[0] ?? ins.used[0] ?? null, label: 'Intégrations', icon: PlugZap, color: 'var(--c-ha)',
      tone: !ready || !ins.used.length ? 'none' : bad.length ? 'bad' : warn.length ? 'warn' : 'good',
      text: !ready ? '' : !ins.used.length ? 'Aucun tag n’appelle encore de service.'
        : bad.length ? `${bad.map((k) => `${GROUP[k].short} : ${ins.healths[k].error ? shortErr(ins.healths[k].error!) : ins.healths[k].word.toLowerCase()}`).join(' · ')}.`
        : warn.length ? `${warn.map((k) => GROUP[k].short).join(', ')} : jamais appelé${warn.length > 1 ? 's' : ''} pour l’instant. Les autres répondent.`
        : `${ins.used.map((k) => GROUP[k].short).join(', ')} : dernier appel réussi.` },
    { key: 'config', zone: null, label: 'Configuration', icon: Settings2, color: 'var(--muted)',
      tone: !ready || !ins.active.length && !ins.disabled.length ? 'none' : ins.orphan.length ? 'bad' : ins.empty.length ? 'warn' : 'good',
      text: !ready ? '' : ins.orphan.length
        ? `${plural(ins.orphan.length, 'tag')} appelle${ins.orphan.length > 1 ? 'nt' : ''} un service non configuré : ${ins.orphan.slice(0, 3).map((t) => t.name).join(', ')}.`
        : ins.empty.length ? `${plural(ins.empty.length, 'tag actif', 'tags actifs')} sans action : ${ins.empty.slice(0, 3).map((t) => t.name).join(', ')}.`
        : `${plural(ins.active.length, 'tag actif', 'tags actifs')}${ins.disabled.length ? `, ${plural(ins.disabled.length, 'désactivé')}` : ''}, chacun avec ses actions.` },
  ];

  return (
    <div ref={box} className="grid gap-2.5 sm:grid-cols-2">
      {items.map((it) => {
        const on = desktop ? !!it.zone && active === it.zone : open === it.key;
        if (!desktop && on) {
          return (
            <HudPop key={it.key} title={it.label} color={it.color} tone={it.tone} word={it.word} icon={it.icon} onClose={() => setOpen(null)} className={cx('w-full max-w-none', it.wide && 'sm:col-span-2')}>
              <p className="text-sm">{it.text}</p>
              <p className="mt-1 text-[11px] text-faint">{it.zone ? 'Le détail est dans le scan, au-dessus.' : <Link to="/tags" className="hover:text-hud">Voir les tags →</Link>}</p>
            </HudPop>
          );
        }
        return (
          <BriefTag key={it.key} icon={it.icon} label={it.label} tone={it.tone} word={it.word} text={it.text} color={it.color} on={on} wide={it.wide}
            onPointerDown={(e) => desktop && e.nativeEvent.stopImmediatePropagation()}
            onClick={() => (desktop ? (it.zone ? onPick(on ? null : it.zone) : nav('/tags')) : setOpen(it.key))}
            onMouseEnter={() => desktop && onFocus(it.zone)} onMouseLeave={() => desktop && onFocus(null)} />
        );
      })}
    </div>
  );
}
