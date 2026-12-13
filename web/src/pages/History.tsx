// Historique : les 200 derniers déclenchements, tous tags confondus.
import { Notice, PageHeader, Panel, Segmented } from 'vibe-design';
import { useState } from 'react';
import { useHistory } from '@/lib/api';
import { HistoryList } from '@/components/HistoryList';

type Filter = 'all' | 'fail' | 'nfc' | 'test';

export function HistoryPage() {
  const { data, error } = useHistory(500);
  const [f, setF] = useState<Filter>('all');
  const rows = data?.filter((h) => f === 'all' || (f === 'fail' ? h.status === 'error' || h.status === 'partial' : f === 'test' ? h.source === 'test' : h.source !== 'test')).slice(0, 200);
  return (
    <div className="space-y-4">
      <PageHeader kicker="Déclenchements" title="Historique" right={
        <Segmented<Filter> label="Filtre" value={f} onChange={setF} options={[
          { value: 'all', label: 'Tout' }, { value: 'nfc', label: 'Scans' }, { value: 'fail', label: 'Échecs' }, { value: 'test', label: 'Tests' },
        ]} />
      } />
      {error && <Notice tone="warn">{(error as Error).message}</Notice>}
      <Panel title={rows ? `${rows.length} déclenchement${rows.length > 1 ? 's' : ''}` : 'Déclenchements'} accent="var(--hud)">
        <HistoryList rows={rows} />
      </Panel>
      <p className="text-xs text-faint">Le serveur garde les 500 derniers déclenchements ; la page montre les 200 plus récents du filtre choisi.</p>
    </div>
  );
}
