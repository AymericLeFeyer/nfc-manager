// Scan NFC : l'antenne (bobine en spirale) au centre émet ses ondes ; les tags gravitent autour, un quadrant par
// intégration (Move, Home Assistant, Bonap, HTTP). Plus un tag a été scanné récemment, plus il est près de l'antenne
// (anneaux 1 h, 24 h, 7 j, 30 j) ; un tag jamais scanné reste en pointillés sur le bord du champ.
// Les déclenchements des dernières 24 h pulsent (couleur de leur résultat), ceux de la dernière heure tirent un signal
// depuis l'antenne. Étiquettes HUD reliées au champ : survol = la zone s'allume, clic = une fenêtre HUD avec le détail.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { MoonStar, Radio, type LucideIcon } from 'lucide-react';
import { HudPop, HudStat, STATUS, StatusDot, ago, cx, pct, type HudTone } from 'vibe-design';
import type { Catalog, IntegrationKey, Status, Tag } from '@/lib/api';
import { DAY, GROUP, SOURCE_LABEL, STATUS_LABEL, STATUS_TONE, groupOf, integrationOf, plural, type GroupKey } from '@/lib/model';
import type { Insights } from '@/lib/insights';

type Zone = IntegrationKey | 'last' | 'dormant';
type Label = { key: Zone; side: 'left' | 'right'; slot: 'top' | 'under' | 'bottom'; label: string; icon: LucideIcon; color: string; tone: HudTone; value: string; sub?: string; body: ReactNode };
type Node = { tag: Tag; group: GroupKey; x: number; y: number; r: number; fired?: { tone: HudTone; at: number } };

const deg = (d: number) => (d * Math.PI) / 180;
// quadrants (angle SVG : 0 = droite, 90 = bas) : Move en haut à gauche, Home Assistant en bas à gauche, Bonap en haut à droite, HTTP en bas à droite
const SECTOR: Record<IntegrationKey, [number, number]> = { move: [180, 270], ha: [90, 180], mealie: [270, 360], http: [0, 90] };
const RINGS: [number, string][] = [[3600_000, '1 h'], [DAY, '24 h'], [7 * DAY, '7 j'], [30 * DAY, '30 j']];
const LABEL_W = 148, LABEL_H = 68, SLOT_TOP = 40, SLOT_UNDER = 118, SLOT_BOTTOM = 16;
const recency = (age: number) => Math.min(1, Math.log1p(age / 3600_000) / Math.log1p(720));

export function NfcScan({ tags, ins, status, catalog, pin, onPin, focus }: {
  tags: Tag[]; ins: Insights; status?: Status; catalog?: Catalog;
  pin?: { key: string; n: number } | null; onPin?: (k: string | null) => void; focus?: string | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const mobile = size.w > 0 && size.w < 560;
  const now = Date.now();

  // géométrie : le champ de l'antenne au centre, au moins 30 px d'air avec les étiquettes (148 px)
  const W = size.w, H = mobile ? Math.min(size.w * 0.95, 380) : size.h;
  const cxp = W / 2, cyp = H * 0.5;
  // étiquettes dans les coins (deux en haut, une en bas de chaque côté) : le champ prend toute la place entre elles
  const R = Math.max(90, mobile ? Math.min(W / 2 - 22, H / 2 - 22) : (() => {
    const near = (x0: number, y0: number, x1: number, y1: number) => Math.hypot(Math.max(x0 - cxp, 0, cxp - x1), Math.max(y0 - cyp, 0, cyp - y1));
    const rects: [number, number, number, number][] = [[12, SLOT_TOP, 12 + LABEL_W, SLOT_UNDER + LABEL_H], [12, H - SLOT_BOTTOM - LABEL_H, 12 + LABEL_W, H - SLOT_BOTTOM]];
    return Math.min(H / 2 - 22, W / 2 - 24, ...rects.map(([x0, y0, x1, y1]) => near(x0, y0, x1, y1) - 26));
  })());
  const rA = R * 0.24;
  const nodeR = mobile ? 10 : 11.5;
  const rOf = (age: number | null) => (age === null ? R : rA + 16 + recency(age) * (R - rA - 16));
  const pt = (a: number, r: number): [number, number] => [cxp + r * Math.cos(a), cyp + r * Math.sin(a)];

  // les tags : un quadrant par famille, triés par nom, distance = ancienneté du dernier scan
  const nodes: Node[] = useMemo(() => {
    if (!W) return [];
    const groups = new Map<GroupKey, Tag[]>();
    for (const t of [...tags].sort((a, b) => a.name.localeCompare(b.name, 'fr'))) {
      const g = groupOf(t, catalog);
      groups.set(g, [...(groups.get(g) ?? []), t]);
    }
    const out: Node[] = [];
    for (const [g, list] of groups) {
      const [a0, a1] = g === 'none' ? [80, 100] : SECTOR[g];
      const pad = g === 'none' ? 0 : 12;
      list.forEach((t, i) => {
        const a = deg(list.length === 1 ? (a0 + a1) / 2 : a0 + pad + (i * (a1 - a0 - 2 * pad)) / (list.length - 1));
        const r = rOf(t.lastScanAt ? now - t.lastScanAt : null);
        const last = ins.lastByTag.get(t.id);
        const [x, y] = pt(a, r);
        out.push({ tag: t, group: g, x, y, r, fired: last && now - last.at < DAY ? { tone: STATUS_TONE[last.status], at: last.at } : undefined });
      });
    }
    // deux tags qui se chevauchent : le second s'écarte vers l'extérieur
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
        const a = out[i], b = out[j];
        const d = Math.hypot(a.x - b.x, a.y - b.y), min = nodeR * 2 + 3;
        if (d >= min) continue;
        const ang = Math.atan2(b.y - cyp, b.x - cxp);
        b.r += min - d + 1;
        [b.x, b.y] = pt(ang, b.r);
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tags, ins, catalog, W, H]);
  const nodeOf = (id: string | undefined) => nodes.find((n) => n.tag.id === id);
  const usesZone = (t: Tag, z: string) => (z === 'dormant' ? ins.dormant.includes(t)
    : z === 'last' ? ins.lastFire?.tagId === t.id
    : z.startsWith('tag:') ? z === `tag:${t.id}`
    : t.actions.some((a) => a.enabled !== false && integrationOf(a.type, catalog) === z));

  // étiquettes HUD : intégrations aux quatre coins, dernier signal à gauche, tags dormants à droite
  const labels: Label[] = useMemo(() => {
    const integ = (k: IntegrationKey, side: Label['side'], slot: Label['slot']): Label => {
      const i = status?.integrations[k];
      const h = ins.healths[k];
      const used = tags.filter((t) => t.actions.some((a) => a.enabled !== false && integrationOf(a.type, catalog) === k));
      const rate = i && i.calls30 ? pct(i.ok30, i.calls30) : null;
      return {
        key: k, side, slot, label: GROUP[k].short, icon: GROUP[k].icon, color: GROUP[k].color, tone: h.tone,
        value: plural(used.length, 'tag'),
        sub: !i ? '…' : !i.configured && k !== 'http' ? 'non configuré' : h.error ? 'erreur au dernier appel' : h.at ? `OK ${ago(h.at)}` : 'jamais appelé',
        body: <>
          <div className="grid grid-cols-3 gap-2">
            <HudStat label="Tags" value={used.length} color={GROUP[k].color} />
            <HudStat label="Appels 30 j" value={i?.calls30 ?? '—'} />
            <HudStat label="Réussite" value={rate === null ? '—' : `${rate} %`} />
          </div>
          <div className="mt-2 space-y-1 text-[12px] text-muted">
            {i && !i.configured && k !== 'http' && <p className="text-bad">Adresse ou jeton manquant dans les réglages{used.length ? ` : ${plural(used.length, 'tag')} ne peu${used.length > 1 ? 'vent' : 't'} pas l’appeler` : ''}.</p>}
            {i?.lastOk && <p>Dernier succès <span className="num text-text">{ago(i.lastOk)}</span>.</p>}
            {i?.lastError && <p>Dernière erreur <span className="num text-text">{ago(i.lastError.at)}</span> ({i.lastError.tag}) : <span className="text-bad">{i.lastError.message}</span></p>}
            {i?.lastTest && <p>Dernier test des réglages <span className="num text-text">{ago(i.lastTest.at)}</span> : {i.lastTest.ok ? 'OK' : <span className="text-bad">{i.lastTest.message}</span>}</p>}
            {i && !i.lastOk && !i.lastError && !i.lastTest && i.configured && <p>Pas encore appelée (aucun scan ni test gardé).</p>}
          </div>
          {used.length > 0 && <p className="mt-2 border-t border-line-soft pt-2 text-[11.5px] text-faint">{used.slice(0, 8).map((t) => `${t.emoji} ${t.name}`).join(' · ')}{used.length > 8 ? ' …' : ''}</p>}
        </>,
      };
    };
    const lf = ins.lastFire;
    const lastTone: HudTone = lf ? STATUS_TONE[lf.status] : 'none';
    const old = ins.dormant;
    return [
      integ('move', 'left', 'top'), integ('ha', 'left', 'bottom'), integ('mealie', 'right', 'top'), integ('http', 'right', 'bottom'),
      {
        key: 'last', side: 'left', slot: 'under', label: 'Dernier signal', icon: Radio, color: 'var(--hud)', tone: lastTone,
        value: lf ? `${lf.emoji ?? ''} ${lf.tagName}`.trim() : 'aucun', sub: lf ? `${ago(lf.at)} · ${STATUS_LABEL[lf.status]}` : 'aucun scan gardé',
        body: lf ? <>
          <div className="grid grid-cols-3 gap-2">
            <HudStat label="Quand" value={new Date(lf.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} color="var(--hud)" />
            <HudStat label="Origine" value={SOURCE_LABEL[lf.source] ?? lf.source} />
            <HudStat label="Durée" value={`${lf.results.reduce((n, r) => n + (r.ms ?? 0), 0)} ms`} />
          </div>
          {lf.message && <p className="mt-2 text-[12px] text-muted">{lf.message}</p>}
          <ul className="mt-2 space-y-0.5 text-[12px]">
            {lf.results.map((r, i) => <li key={i} className="flex gap-2"><span className={r.ok ? 'text-good' : 'text-bad'}>{r.ok ? '✓' : '✗'}</span><span className="min-w-0 break-words text-text/85">{r.message}</span></li>)}
          </ul>
          <p className="mt-2 text-[11px] text-faint">{plural(ins.day.length, 'déclenchement')} ces dernières 24 h.</p>
        </> : <p className="text-[12px] text-muted">Aucun scan dans l’historique : écris l’URL d’un tag sur une puce et approche le téléphone.</p>,
      },
      {
        key: 'dormant', side: 'right', slot: 'under', label: 'Tags dormants', icon: MoonStar, color: 'var(--c-none)', tone: !ins.active.length ? 'none' : ins.never.length ? 'warn' : old.length ? 'ok' : 'good',
        value: `${old.length} / ${ins.active.length}`, sub: ins.never.length ? `${ins.never.length} jamais scanné${ins.never.length > 1 ? 's' : ''}` : 'tous scannés',
        body: <>
          <p className="text-[12px] text-muted">Tags actifs sans scan depuis 30 jours (en pointillés sur le bord du champ s’ils n’ont jamais été scannés).</p>
          {old.length ? (
            <ol className="mt-2 space-y-0.5 border-t border-line-soft pt-2 text-[12px]">
              {old.slice(0, 8).map((t) => <li key={t.id} className="flex gap-2"><span className="min-w-0 truncate text-text/85">{t.emoji} {t.name}</span><span className="num ml-auto shrink-0 text-muted">{t.lastScanAt ? ago(t.lastScanAt) : 'jamais'}</span></li>)}
              {old.length > 8 && <li className="text-faint">et {old.length - 8} autre{old.length > 9 ? 's' : ''}</li>}
            </ol>
          ) : <p className="mt-2 text-[12px] text-good">Tous les tags actifs ont servi ce mois-ci.</p>}
        </>,
      },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tags, ins, status, catalog]);

  // survol, sélection au clic, et ouverture depuis l'extérieur (« En bref »)
  const [hover, setHover] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (pinned === null) return;
    const down = (e: MouseEvent) => { if (frame.current && e.target instanceof Node && e.target.isConnected && !frame.current.contains(e.target)) setPinned(null); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setPinned(null); };
    document.addEventListener('click', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('click', down); document.removeEventListener('keydown', key); };
  }, [pinned]);
  useEffect(() => { setPinned(pin ? pin.key : null); }, [pin]);
  useEffect(() => { onPin?.(pinned); }, [pinned, onPin]);
  const activeKey = pinned ?? focus ?? null;
  const litKey = activeKey ?? hover;
  const activeLabel = labels.find((l) => l.key === activeKey) ?? null;
  const activeNode = activeKey?.startsWith('tag:') ? nodeOf(activeKey.slice(4)) : undefined;

  // traits : de l'étiquette vers son ancrage (coin de son quadrant, tag du dernier signal, bord du champ)
  const labelEls = useRef<Record<string, HTMLButtonElement | null>>({});
  const [lines, setLines] = useState<Record<string, { points: string; dot: [number, number] }>>({});
  useLayoutEffect(() => {
    if (mobile || !W) { setLines({}); return; }
    const out: Record<string, { points: string; dot: [number, number] }> = {};
    for (const l of labels) {
      const el = labelEls.current[l.key];
      if (!el) continue;
      const x0 = l.side === 'left' ? el.offsetLeft + el.offsetWidth : el.offsetLeft, y0 = el.offsetTop + el.offsetHeight / 2;
      const ex = x0 + (l.side === 'left' ? 18 : -18);
      let dot: [number, number];
      if (l.key === 'last') { const n = nodeOf(ins.lastFire?.tagId); dot = n ? [n.x + (n.x > cxp ? nodeR : -nodeR), n.y] : [cxp - rA, cyp]; }
      else if (l.key === 'dormant') dot = pt(0, R + 6);
      else { const [a0, a1] = SECTOR[l.key]; dot = pt(deg((a0 + a1) / 2), R + 6); }
      out[l.key] = { points: `${x0},${y0} ${ex},${y0} ${dot[0]},${dot[1]}`, dot };
    }
    setLines(out);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labels, nodes, mobile, W, H]);

  const sector = (a0: number, a1: number, r0: number, r1: number) => {
    const [x0, y0] = pt(deg(a0), r1), [x1, y1] = pt(deg(a1), r1), [x2, y2] = pt(deg(a1), r0), [x3, y3] = pt(deg(a0), r0);
    return `M${x0},${y0} A${r1},${r1} 0 0 1 ${x1},${y1} L${x2},${y2} A${r0},${r0} 0 0 0 ${x3},${y3} Z`;
  };
  // bobine NFC : spirale rectangulaire de trois tours
  const coil = useMemo(() => {
    const s = rA * 0.78, d = rA * 0.17;
    const h = [s, s - d, s - 2 * d];
    const p: [number, number][] = [[-h[0], h[0] + d * 0.9]];
    for (let k = 0; k < 3; k++) {
      p.push([-h[k], -h[k]], [h[k], -h[k]], [h[k], h[k]]);
      if (k < 2) p.push([-h[k + 1], h[k]]);
    }
    return { d: p.map(([x, y], i) => `${i ? 'L' : 'M'}${cxp + x},${cyp + y}`).join(' '), inner: h[2] };
  }, [rA, cxp, cyp]);

  const POP_W = 300;
  const popStyle = (): React.CSSProperties => {
    if (activeNode) {
      const left = activeNode.x > cxp ? activeNode.x - POP_W - nodeR - 10 : activeNode.x + nodeR + 10;
      return { left: Math.max(8, Math.min(W - POP_W - 8, left)), width: POP_W, top: Math.max(8, Math.min(H - 280, activeNode.y - 40)) };
    }
    const el = activeLabel && labelEls.current[activeLabel.key];
    if (!activeLabel || !el) return {};
    const below = el.offsetTop > H / 2;
    return { ...(activeLabel.side === 'left' ? { left: 12 } : { right: 12 }), width: POP_W,
      ...(below ? { bottom: Math.max(8, H - el.offsetTop - el.offsetHeight) } : { top: Math.max(8, el.offsetTop) }) };
  };

  const labelButton = (l: Label) => {
    const on = litKey === l.key;
    return (
      <button key={l.key} ref={(el) => { labelEls.current[l.key] = el; }} type="button" aria-expanded={activeKey === l.key}
        onMouseEnter={() => setHover(l.key)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(l.key)} onBlur={() => setHover(null)}
        onClick={() => setPinned((k) => (k === l.key ? null : l.key))}
        className={cx('hud-tag rounded-md px-2.5 py-1.5 transition-opacity duration-300', activeKey && activeKey !== l.key && 'opacity-25',
          mobile ? 'w-full min-w-0 text-left' : cx('absolute z-10 w-[148px] min-h-[68px]', l.side === 'left' ? 'left-3 text-left' : 'right-3 text-right'))}
        style={{ ...(mobile ? {} : l.slot === 'bottom' ? { bottom: SLOT_BOTTOM } : { top: l.slot === 'top' ? SLOT_TOP : SLOT_UNDER }), ['--c' as string]: l.color }} data-on={on}>
        <div className={cx('flex items-center gap-1.5', !mobile && l.side === 'right' && 'flex-row-reverse')}>
          <l.icon size={12} style={{ color: l.color }} className="shrink-0" />
          <span className="label truncate !text-[9px] !tracking-[0.12em]" style={{ color: l.color }}>{l.label}</span>
          <span className={!mobile && l.side === 'right' ? 'mr-auto' : 'ml-auto'}><StatusDot tone={l.tone} size={6} /></span>
        </div>
        <div className={cx('truncate font-semibold leading-tight', l.key === 'last' ? 'text-[14px]' : 'num text-[17px]')}>{l.value}</div>
        {l.sub && <div className="truncate text-[10.5px] text-muted">{l.sub}</div>}
      </button>
    );
  };

  const tagBody = (n: Node) => {
    const t = n.tag, last = ins.lastByTag.get(t.id);
    return <>
      <div className="grid grid-cols-3 gap-2">
        <HudStat label="Scans" value={t.scanCount ?? 0} color={GROUP[n.group].color} />
        <HudStat label="Dernier" value={t.lastScanAt ? ago(t.lastScanAt).replace('il y a ', '') : 'jamais'} />
        <HudStat label="Anti-rebond" value={`${t.cooldown} s`} />
      </div>
      {t.description && <p className="mt-2 text-[12px] text-muted">{t.description}</p>}
      <ul className="mt-2 space-y-0.5 border-t border-line-soft pt-2 text-[12px]">
        {t.actions.map((a, i) => { const c = GROUP[integrationOf(a.type, catalog)].color; return (
          <li key={a.id ?? i} className={cx('flex items-center gap-2', a.enabled === false && 'text-faint line-through')}><span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: c }} /><span className="min-w-0 truncate">{a.summary}</span></li>
        ); })}
        {!t.actions.length && <li className="text-faint">Aucune action</li>}
      </ul>
      {last && <p className="mt-2 text-[11.5px] text-muted">Dernier déclenchement {ago(last.at)} : <span style={{ color: STATUS[STATUS_TONE[last.status]] }}>{STATUS_LABEL[last.status]}</span>{last.status === 'error' || last.status === 'partial' ? ` · ${last.results.filter((r) => !r.ok).map((r) => r.message).join(' · ')}` : ''}</p>}
      {!t.enabled && <p className="mt-1 text-[11.5px] text-warn">Tag désactivé : un scan ne fait rien.</p>}
    </>;
  };
  const popLink = (k: string) => (k.startsWith('tag:') ? { to: `/tags/${encodeURIComponent(k.slice(4))}`, text: 'modifier le tag →' }
    : k === 'last' ? { to: '/historique', text: 'historique →' } : k === 'dormant' ? { to: '/tags', text: 'tous les tags →' } : { to: '/reglages', text: 'réglages →' });

  const pop = (className: string, style?: React.CSSProperties) => {
    if (activeNode) {
      const g = GROUP[activeNode.group], l = popLink(`tag:${activeNode.tag.id}`);
      return (
        <HudPop key={`tag:${activeNode.tag.id}`} title={`${activeNode.tag.emoji} ${activeNode.tag.name}`} color={g.color} icon={g.icon}
          tone={activeNode.fired?.tone} word={activeNode.fired ? `${ago(activeNode.fired.at).replace('il y a ', '')}` : undefined}
          onClose={() => setPinned(null)} className={className} style={style}>
          {tagBody(activeNode)}
          <Link to={l.to} className="label mt-3 inline-block hover:text-hud" style={{ color: g.color }}>{l.text}</Link>
        </HudPop>
      );
    }
    if (!activeLabel) return null;
    const l = popLink(activeLabel.key);
    return (
      <HudPop key={activeLabel.key} title={activeLabel.key in SECTOR ? GROUP[activeLabel.key as IntegrationKey].label : activeLabel.label} color={activeLabel.color} tone={activeLabel.tone}
        word={activeLabel.key in SECTOR ? ins.healths[activeLabel.key as IntegrationKey].word : undefined} icon={activeLabel.icon}
        onClose={pinned ? () => setPinned(null) : undefined} className={className} style={style}>
        {activeLabel.body}
        <Link to={l.to} className="label mt-3 inline-block hover:text-hud" style={{ color: activeLabel.color }}>{l.text}</Link>
      </HudPop>
    );
  };

  const leftLabels = labels.filter((l) => l.side === 'left'), rightLabels = labels.filter((l) => l.side === 'right');
  const lit = (t: Tag) => !litKey || usesZone(t, litKey);

  return (
    <div ref={frame} className="relative h-full">
      <div ref={box} className={cx('relative select-none', mobile ? 'h-auto' : 'h-[600px] lg:h-full lg:min-h-[640px]')} style={mobile ? { height: H } : undefined}>
        <div className="pointer-events-none absolute inset-0 opacity-60 [background-image:linear-gradient(var(--line-soft)_1px,transparent_1px),linear-gradient(90deg,var(--line-soft)_1px,transparent_1px)] [background-size:32px_32px] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-full overflow-hidden"><div className="scanline h-24 w-full" /></div>
        <div className="label absolute left-4 top-3 z-10 !text-hud/80">Scan NFC</div>

        {W > 0 && (
          <svg className="absolute inset-0 h-full w-full overflow-visible" role="img" aria-label={`${plural(tags.length, 'tag')}, ${plural(ins.day.length, 'déclenchement')} en 24 h`}>
            <defs>
              <radialGradient id="nfc-field"><stop offset="0%" stopColor="var(--hud)" stopOpacity={0.14} /><stop offset="100%" stopColor="var(--hud)" stopOpacity={0} /></radialGradient>
            </defs>
            <circle cx={cxp} cy={cyp} r={R * 1.1} fill="url(#nfc-field)" />

            {/* quadrants des intégrations */}
            {(Object.keys(SECTOR) as IntegrationKey[]).map((k) => {
              const [a0, a1] = SECTOR[k], on = litKey === k;
              return <path key={k} d={sector(a0, a1, rA + 8, R + 6)} fill={GROUP[k].color} opacity={on ? 0.13 : litKey ? 0.015 : 0.04} style={{ transition: 'opacity .3s' }} />;
            })}
            {[0, 90, 180, 270].map((a) => { const [x0, y0] = pt(deg(a), rA + 8), [x1, y1] = pt(deg(a), R + 10); return <line key={a} x1={x0} y1={y0} x2={x1} y2={y1} stroke="var(--line)" strokeDasharray="2 4" />; })}

            {/* anneaux du temps : plus un tag est près de l'antenne, plus son dernier scan est récent */}
            {RINGS.map(([age, txt]) => {
              const r = rOf(age), [tx, ty] = pt(deg(-84), r);
              return <g key={txt}>
                <circle cx={cxp} cy={cyp} r={r} fill="none" stroke={age === 30 * DAY ? 'var(--hud)' : 'var(--line)'} strokeWidth={age === 30 * DAY ? 1 : 0.8}
                  strokeDasharray={age === 30 * DAY ? undefined : '1 4'} opacity={age === 30 * DAY ? (litKey === 'dormant' ? 0.9 : 0.4) : 0.9} />
                <text x={tx + 3} y={ty - 3} className="num" fill="var(--faint)" fontSize={9}>{txt}</text>
              </g>;
            })}

            {/* ondes émises par l'antenne */}
            {[0, 1.2, 2.4].map((d) => <circle key={d} cx={cxp} cy={cyp} r={rA} fill="none" stroke="var(--hud)" strokeWidth={1.2} vectorEffect="non-scaling-stroke"
              className="nfc-wave" style={{ animationDelay: `${d}s`, ['--to' as string]: String(R / rA) }} />)}

            {/* traits vers les étiquettes */}
            {!mobile && labels.map((l) => {
              const on = litKey === l.key, ln = lines[l.key];
              if (!ln) return null;
              return <polyline key={l.key} points={ln.points} fill="none" stroke={l.color} strokeWidth={on ? 1.4 : 1} strokeDasharray={on ? '4 4' : undefined}
                className={cx('pointer-events-none', on && 'dash')} opacity={on ? 1 : litKey ? 0.15 : 0.5} />;
            })}

            {/* signaux de la dernière heure : de l'antenne vers le tag */}
            {nodes.filter((n) => n.fired && now - n.fired.at < 3600_000).map((n) => {
              const a = Math.atan2(n.y - cyp, n.x - cxp), [x0, y0] = pt(a, rA + 4);
              return <line key={n.tag.id} x1={x0} y1={y0} x2={n.x - Math.cos(a) * nodeR} y2={n.y - Math.sin(a) * nodeR} stroke={STATUS[n.fired!.tone]} strokeWidth={1.3}
                strokeDasharray="3 4" className="dash" opacity={lit(n.tag) ? 0.9 : 0.15} />;
            })}

            {/* l'antenne : bobine en spirale, et le nombre de déclenchements des dernières 24 h au centre */}
            <rect x={cxp - rA} y={cyp - rA} width={rA * 2} height={rA * 2} rx={rA * 0.3} fill="var(--panel)" stroke="var(--hud)" strokeWidth={1.2} opacity={0.95}
              style={{ filter: 'drop-shadow(0 0 10px color-mix(in srgb, var(--hud) 45%, transparent))' }} />
            <path d={coil.d} fill="none" stroke="var(--hud)" strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" opacity={0.8} />
            <text x={cxp} y={cyp - 1} textAnchor="middle" dominantBaseline="middle" className="num glow" fill="var(--text)" fontSize={Math.max(13, coil.inner * 0.9)} fontWeight={600}>{ins.day.length}</text>
            <text x={cxp} y={cyp + coil.inner * 0.72} textAnchor="middle" className="label" fill="var(--muted)" style={{ fontSize: 7.5 }}>24 h</text>

            {/* les tags */}
            {nodes.map((n) => {
              const g = GROUP[n.group], on = litKey === `tag:${n.tag.id}` || (litKey && !litKey.startsWith('tag:') && lit(n.tag));
              const never = !n.tag.lastScanAt;
              return (
                <g key={n.tag.id} className="cursor-pointer" opacity={!lit(n.tag) ? 0.18 : n.tag.enabled ? 1 : 0.4} style={{ transition: 'opacity .3s' }}
                  onMouseEnter={() => setHover(`tag:${n.tag.id}`)} onMouseLeave={() => setHover(null)}
                  onClick={(e) => { e.stopPropagation(); setPinned((k) => (k === `tag:${n.tag.id}` ? null : `tag:${n.tag.id}`)); }}>
                  <title>{`${n.tag.name} · ${n.tag.lastScanAt ? `dernier scan ${ago(n.tag.lastScanAt)}` : 'jamais scanné'}`}</title>
                  {n.fired && <circle cx={n.x} cy={n.y} r={nodeR} fill={STATUS[n.fired.tone]} className="ping" opacity={0.5} />}
                  <circle cx={n.x} cy={n.y} r={nodeR} fill="var(--panel)" stroke={n.fired ? STATUS[n.fired.tone] : g.color} strokeWidth={on ? 2.2 : 1.4}
                    strokeDasharray={never ? '2 3' : undefined} style={{ filter: on ? `drop-shadow(0 0 6px ${g.color})` : undefined }} />
                  <text x={n.x} y={n.y + 0.5} textAnchor="middle" dominantBaseline="central" fontSize={nodeR * 1.05}>{n.tag.emoji}</text>
                </g>
              );
            })}

            {/* points d'entrée des traits */}
            {!mobile && labels.map((l) => {
              const on = litKey === l.key, ln = lines[l.key];
              if (!ln || l.key === 'last') return null;
              return (
                <g key={l.key} style={{ color: l.color }} opacity={on ? 1 : litKey ? 0.15 : 0.6} className="pointer-events-none">
                  <circle cx={ln.dot[0]} cy={ln.dot[1]} r={on ? 7 : 5} fill="currentColor" className="ping" opacity={0.45} />
                  <circle cx={ln.dot[0]} cy={ln.dot[1]} r={on ? 3.5 : 2.5} fill="currentColor" />
                </g>
              );
            })}
          </svg>
        )}

        {W > 0 && !tags.length && (
          <div className="absolute inset-x-0 bottom-6 z-10 text-center text-sm text-muted">Aucun tag : <Link to="/tags/new" className="text-hud">crée le premier →</Link></div>
        )}
        {!mobile && <>{leftLabels.map(labelButton)}{rightLabels.map(labelButton)}</>}
        {!mobile && (activeLabel || activeNode) && pop('absolute', popStyle())}
      </div>

      {mobile && (
        <div className="space-y-2 p-3 pt-0">
          <div className="grid grid-cols-2 gap-2">{[labels[0], labels[2], labels[4], labels[5], labels[1], labels[3]].map(labelButton)}</div>
          {(activeLabel || activeNode) && pop('relative w-full max-w-none')}
        </div>
      )}
    </div>
  );
}
