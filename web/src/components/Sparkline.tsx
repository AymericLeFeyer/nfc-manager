// Petite courbe d'une tendance (valeurs nulles = pas de donnée ce jour-là).
export function Sparkline({ values, color, width = 110, height = 36, bars }: { values: (number | null)[]; color: string; width?: number; height?: number; bars?: boolean }) {
  const known = values.filter((v): v is number => v !== null);
  if (!known.length) return <svg width={width} height={height} aria-hidden />;
  const max = Math.max(...known, 1e-9), min = bars ? 0 : Math.min(...known);
  const span = max - min || 1;
  const x = (i: number) => (values.length < 2 ? width / 2 : (i / (values.length - 1)) * (width - 4) + 2);
  const y = (v: number) => height - 3 - ((v - min) / span) * (height - 8);
  if (bars) {
    const bw = Math.max(2, (width - 4) / values.length - 2);
    return (
      <svg width={width} height={height} aria-hidden>
        {values.map((v, i) => <rect key={i} x={2 + i * ((width - 4) / values.length)} y={v ? y(v) : height - 3} width={bw} height={v ? height - 3 - y(v) : 1}
          rx={1} fill={v ? color : 'var(--line)'} opacity={v ? 0.85 : 1} />)}
      </svg>
    );
  }
  const pts = values.map((v, i) => (v === null ? null : `${x(i)},${y(v)}`)).filter(Boolean).join(' ');
  return (
    <svg width={width} height={height} aria-hidden className="overflow-visible">
      <polyline points={pts} fill="none" stroke={color} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" style={{ filter: `drop-shadow(0 0 4px ${color})` }} />
      {(() => { const i = values.length - 1 - [...values].reverse().findIndex((v) => v !== null); const v = values[i]; return v !== null && v !== undefined ? <circle cx={x(i)} cy={y(v)} r={2.5} fill={color} /> : null; })()}
    </svg>
  );
}
