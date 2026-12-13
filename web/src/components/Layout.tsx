// Cadre de l'app : celui de Vibe Design, avec la navigation et l'état des intégrations de NFC Manager.
import { BookOpen, Gauge, History, Nfc, Settings } from 'lucide-react';
import { AppShell, SidebarSection, SourceRow, StatusRow, ago, type NavItem } from 'vibe-design';
import { useHistory, useStatus } from '@/lib/api';
import { GROUP, INTEGRATIONS, health } from '@/lib/model';

export const NAV: NavItem[] = [
  { to: '/', label: 'Contrôle', icon: Gauge, end: true },
  { to: '/tags', label: 'Tags', icon: Nfc },
  { to: '/historique', label: 'Historique', icon: History },
  { to: '/aide', label: 'Mode d’emploi', short: 'Aide', icon: BookOpen },
  { to: '/reglages', label: 'Réglages', icon: Settings, mobile: 'header', bottom: true },
];

export function Layout() {
  const { data: status } = useStatus();
  const { data: history } = useHistory();
  const last = history?.find((h) => h.source !== 'test');
  return (
    <AppShell
      brand={{ name: 'NFC Manager', tagline: 'tags → actions', icon: '/icon.svg' }}
      nav={NAV}
      sidebar={
        <SidebarSection title="Intégrations">
          {INTEGRATIONS.map((k) => {
            const i = status?.integrations[k];
            const h = health(i);
            // les requêtes HTTP n'ont rien à configurer : la ligne n'apparaît que si un tag s'en sert
            if (k === 'http' && !h.used) return null;
            // une intégration n'est appelée qu'au scan : pas de « retard », seulement le dernier appel (30 j)
            return <SourceRow key={k} label={GROUP[k].short} at={h.at} error={h.error} configured={!!i?.configured} stale={30 * 86_400_000} />;
          })}
          <StatusRow label="Dernier scan" value={last ? ago(last.at).replace('il y a ', '') : '—'} tone={last ? 'info' : 'off'}
            title={last ? `${last.tagName} · ${new Date(last.at).toLocaleString('fr-FR')}` : 'Aucun scan pour l’instant'} />
        </SidebarSection>
      }
    />
  );
}
