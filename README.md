# NFC Manager

[![Vibe Design](https://img.shields.io/badge/Vibe%20Design-1.5.2-0ea5e9)](https://github.com/AymericLeFeyer/vibe-design)

Des puces NFC chez soi qui font des choses quand on les touche avec le téléphone. Chaque tag a une URL locale ;
on l'écrit sur la puce, et au scan NFC Manager exécute les actions du tag :

- **Move** : enregistrer un encas ou une boisson (le tag dans le tiroir à chips → « encas salé »).
- **Home Assistant** : appeler n'importe quel service (`light.toggle`, `script.turn_on`, `scene.turn_on`, `notify.*`…).
- **Bonap / Mealie** : ajouter un article à la liste de courses (sans doublon).
- **Requête HTTP** : n'importe quelle API (Todo, AWTRIX Manager, ntfy…).

Réseau local uniquement, sans authentification : `http://192.168.68.87:3240`.

```
puce NFC ──(URL http://…:3240/t/<id>)──► téléphone ──► NFC Manager ──► Move / Home Assistant / Mealie / HTTP
```

## Interface

En [Vibe Design](https://github.com/AymericLeFeyer/vibe-design) (thème « salle de contrôle », sombre et clair) :

- **Contrôle** (accueil) : le *scan NFC*, une antenne au centre et les tags tout autour, un quadrant par intégration
  (Move, Home Assistant, Bonap, HTTP) ; plus un tag est près de l'antenne, plus son dernier scan est récent (anneaux
  1 h, 24 h, 7 j, 30 j), les tags jamais scannés restent en pointillés au bord, les déclenchements des dernières 24 h
  pulsent. Étiquettes des intégrations, du dernier signal et des tags dormants ; « En bref » (activité, échecs, tags
  dormants, intégrations, configuration) ; indices *Fiabilité* (actions réussies sur 30 j), *Vitalité* (tags actifs
  scannés depuis moins de 30 j) et *Services* (santé des intégrations utilisées) ; tendances sur 14 jours.
- **Tags** (liste et édition : URL à écrire, actions dans l'ordre, test, historique du tag), **Historique**,
  **Mode d'emploi**, **Réglages** (adresses et jetons masqués, test de chaque service, thème).
- Barre latérale : état des intégrations (dernier appel réussi ou en erreur, sans aucun secret).
- Les pages ouvertes au scan (`/t/<id>`) restent du HTML autonome, sans police ni script à charger, habillées aux
  mêmes couleurs.

Icône : `/icon.svg` (et `/apple-touch-icon.png`), servie sans authentification.

## Écrire et scanner une puce

1. Créer le tag dans l'interface (ou par l'API), copier son URL `http://192.168.68.87:3240/t/<id>`.
2. App **NFC Tools** → Écrire → Ajouter un enregistrement → URL → coller → Écrire → approcher la puce.
3. iPhone déverrouillé : approcher la puce → notification → la toucher → Safari affiche le résultat. Android : la page s'ouvre.

Anti-rebond par tag (10 s par défaut) ; la page remplace son URL par `?done=<scan>` : un rechargement de l'onglet
affiche le résultat sans redéclencher.

**Zéro tap (iPhone)** : automatisation Raccourcis « NFC » → « Exécuter immédiatement » → « Obtenir le contenu de l'URL »
sur `http://192.168.68.87:3240/api/tags/<id>/fire`.

## API

| Route | Effet |
| --- | --- |
| `GET /api/tags` · `GET /api/tags/:id` | Tags (avec `url`, `fireUrl`, historique récent) |
| `POST /api/tags` · `PUT /api/tags/:id` · `DELETE /api/tags/:id` | Créer / modifier (l'`id` ne change jamais) / supprimer |
| `POST /api/tags/:id/fire` | Déclencher (`{"source":"test"}` ignore l'anti-rebond et ne compte pas) |
| `GET /api/catalog` | Types d'actions et leurs champs |
| `GET /api/history?tag=&limit=` | Déclenchements (les 500 derniers sont gardés) |
| `GET /api/status` | État des intégrations : configurée ou non, dernier succès, dernière erreur, dernier test (sans secret) |
| `GET/PUT /api/settings` · `POST /api/settings/test/:move\|ha\|mealie` | Réglages (secrets masqués) |

Exemple :

```json
{ "id": "tiroir-chips", "name": "Tiroir à chips", "emoji": "🍟", "location": "Cuisine", "cooldown": 10,
  "actions": [{ "type": "move.intake", "params": { "kind": "salty", "size": "normal" } }] }
```

Variables dans les textes des actions : `{{date}}`, `{{time}}`, `{{datetime}}`, `{{weekday}}`, `{{tag.id}}`, `{{tag.name}}`.

## Développement

```bash
npm install
npm run dev      # serveur et API sur http://localhost:3240 (données dans ./data), sert l'interface construite (dist/)
npm run dev:web  # interface en direct sur http://localhost:5173 (Vite, /api et /t/ renvoyés vers :3240)
npm run build    # construit l'interface dans dist/
npm test
npm run check    # syntaxe du serveur + typecheck de l'interface
```

Serveur (`src/`) en Node sans dépendance npm ; interface (`web/`) en React 19 + Vite + Tailwind 4 + Vibe Design,
construite dans `dist/` (image Docker en deux étapes). Une action = un module dans `src/actions/` + une ligne dans
`src/actions/index.js`. Les anciennes adresses de l'interface (`/#/tags/<id>`…) redirigent vers les nouvelles.

## Déploiement

Stack Dockhand `nfc-manager` (`docker-compose.yml`), image `ghcr.io/aymericlefeyer/nfc-manager` publiée par
`.github/workflows/release.yml` à chaque push sur `main`. Réglages par variables d'environnement (prioritaires) ou
dans l'interface : `PUBLIC_URL`, `HA_URL`, `HA_TOKEN`, `MOVE_URL`, `MEALIE_URL`, `MEALIE_TOKEN`. Données dans le volume
`nfc-manager-data` (`config.json`, `history.json`).
