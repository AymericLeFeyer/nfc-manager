// Liste des déclenchements : quand, tag, origine, résultat et message de chaque action.
import { Link } from 'react-router';
import { Empty, STATUS, StatusDot, cx } from 'vibe-design';
import type { HistoryEntry } from '@/lib/api';
import { SOURCE_LABEL, STATUS_LABEL, STATUS_TONE } from '@/lib/model';

const when = (ms: number) => new Date(ms).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function StatusChip({ status }: { status: HistoryEntry['status'] }) {
  const tone = STATUS_TONE[status] ?? 'bad';
  return (
    <span className="chip shrink-0 whitespace-nowrap" style={{ color: STATUS[tone], borderColor: `color-mix(in srgb, ${STATUS[tone]} 40%, transparent)` }}>
      <StatusDot tone={tone} size={6} />{STATUS_LABEL[status] ?? status}
    </span>
  );
}

export function HistoryList({ rows, withTag = true, compact }: { rows: HistoryEntry[] | undefined; withTag?: boolean; compact?: boolean }) {
  if (!rows) return <Empty>Chargement…</Empty>;
  if (!rows.length) return <Empty>Aucun déclenchement pour l’instant.</Empty>;
  return (
    <ul className="divide-y divide-line-soft">
      {rows.map((h) => (
        <li key={h.id} className={cx('grid gap-x-3 gap-y-1 py-2.5 first:pt-0 last:pb-0', withTag ? 'grid-cols-[auto_1fr_auto] sm:grid-cols-[8.5rem_minmax(0,14rem)_5rem_1fr]' : 'grid-cols-[auto_1fr] sm:grid-cols-[8.5rem_5rem_1fr]')}>
          <span className="num pt-0.5 text-[12px] text-muted">{when(h.at)}</span>
          {withTag && (
            <Link to={`/tags/${encodeURIComponent(h.tagId)}`} className="min-w-0 truncate text-sm font-medium hover:text-hud">
              <span className="mr-1.5">{h.emoji}</span>{h.tagName}
            </Link>
          )}
          <span className={cx('label pt-1 !text-[9.5px]', withTag ? 'justify-self-end sm:justify-self-start' : 'hidden sm:block')}>{SOURCE_LABEL[h.source] ?? h.source}</span>
          <div className={cx('min-w-0', withTag ? 'col-span-3 sm:col-span-1' : 'col-span-2 sm:col-span-1')}>
            <div className="flex flex-wrap items-center gap-2">
              <StatusChip status={h.status} />
              {h.message && <span className="text-[12.5px] text-muted">{h.message}</span>}
            </div>
            {!compact && h.results.length > 0 && (
              <ul className="mt-1.5 space-y-0.5 text-[12.5px]">
                {h.results.map((r, i) => (
                  <li key={i} className="flex min-w-0 gap-2">
                    <span className={cx('num shrink-0', r.ok ? 'text-good' : 'text-bad')}>{r.ok ? '✓' : '✗'}</span>
                    <span className="min-w-0 break-words text-text/80">{r.message}</span>
                    {r.ms != null && <span className="num ml-auto shrink-0 text-faint">{r.ms} ms</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
