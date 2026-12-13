// Mode d'emploi : écrire une puce, scanner, zéro tap avec Raccourcis, API.
import { PageHeader, Panel } from 'vibe-design';
import { useInfo } from '@/lib/api';

export function HelpPage() {
  const { data: info } = useInfo();
  const base = info?.baseUrl ?? '';
  return (
    <div className="space-y-4">
      <PageHeader kicker="Puces NFC" title="Mode d’emploi" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Comment ça marche" accent="var(--hud)">
          <div className="prose-hud">
            <p>Chaque tag a une adresse <code>{base}/t/&lt;identifiant&gt;</code>. On écrit cette adresse sur une puce NFC.
              Quand le téléphone touche la puce, il ouvre l’adresse : NFC Manager exécute les actions du tag et affiche le résultat.</p>
          </div>
        </Panel>
        <Panel title="Écrire une puce (iPhone ou Android)" accent="var(--hud)">
          <div className="prose-hud">
            <ol>
              <li>Installer l’app gratuite <strong>NFC Tools</strong>.</li>
              <li>Écrire → Ajouter un enregistrement → <strong>URL / URI</strong> → coller l’adresse du tag (bouton « Copier » sur la page du tag).</li>
              <li>Écrire → approcher la puce. Optionnel : « Autres → Verrouiller » pour la protéger (définitif).</li>
            </ol>
          </div>
        </Panel>
        <Panel title="Scanner" accent="var(--hud)">
          <div className="prose-hud">
            <p><strong>iPhone</strong> : téléphone déverrouillé, on approche le haut de l’iPhone de la puce → notification → on la touche → Safari affiche le résultat.</p>
            <p><strong>Android</strong> : NFC activé, écran déverrouillé → la page s’ouvre directement.</p>
            <p>Un deuxième scan dans les secondes qui suivent (anti-rebond, réglable par tag) ne refait rien, et si Safari recharge l’onglet plus tard il affiche l’ancien résultat sans rien redéclencher.</p>
          </div>
        </Panel>
        <Panel title="Zéro tap (iPhone, optionnel)" accent="var(--hud)">
          <div className="prose-hud">
            <p>Pour ne même pas ouvrir Safari : Raccourcis → Automatisation → <strong>NFC</strong> → scanner la puce → « Exécuter immédiatement » → action
              « Obtenir le contenu de l’URL » avec l’adresse <code>{base}/api/tags/&lt;identifiant&gt;/fire</code>. Une seule action, identique pour tous les tags.</p>
          </div>
        </Panel>
        <Panel title="API" className="lg:col-span-2">
          <div className="prose-hud">
            <p>Tout se pilote aussi par l’API JSON : <code>GET/POST /api/tags</code>, <code>PUT/DELETE /api/tags/:id</code>,
              <code>POST /api/tags/:id/fire</code>, <code>GET /api/catalog</code> (types d’actions et leurs champs), <code>GET /api/history</code>,
              <code>GET /api/status</code> (état des intégrations), <code>GET/PUT /api/settings</code>.</p>
            <p>Variables possibles dans les textes des actions : <code>{'{{date}}'}</code> <code>{'{{time}}'}</code> <code>{'{{datetime}}'}</code> <code>{'{{weekday}}'}</code> <code>{'{{tag.name}}'}</code> <code>{'{{tag.id}}'}</code>.</p>
          </div>
        </Panel>
      </div>
    </div>
  );
}
