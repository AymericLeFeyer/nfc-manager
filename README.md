<div align="center">

<img src="web/public/icon.svg" alt="" width="72" />

# NFC Manager

**Des puces NFC chez soi qui font des choses quand on les touche avec le téléphone.**<br/>
Chaque tag a une URL locale ; on l’écrit sur la puce et, au scan, NFC Manager exécute ses actions : Move, Home Assistant, Bonap (Mealie) ou n’importe quelle requête HTTP.

[![Image Docker](https://github.com/aymericlefeyer/nfc-manager/actions/workflows/release.yml/badge.svg?branch=main)](https://github.com/aymericlefeyer/nfc-manager/actions/workflows/release.yml)
![Node ≥ 22](https://img.shields.io/badge/node-%E2%89%A5%2022-417e38?logo=nodedotjs&logoColor=white)
![Serveur sans dépendance](https://img.shields.io/badge/serveur-z%C3%A9ro%20d%C3%A9pendance-6b7280)
![Auto-hébergé](https://img.shields.io/badge/auto--h%C3%A9berg%C3%A9-JSON%20%2B%20Docker-2f7a4d?logo=docker&logoColor=white)
[![Vibe Design](https://img.shields.io/badge/Vibe%20Design-1.6.0-0ea5e9)](https://github.com/AymericLeFeyer/vibe-design)

<br/>

<img src=".github/assets/controle.png" alt="Centre de contrôle : le scan NFC avec les tags autour de l’antenne, « En bref », les indices fiabilité, vitalité et services, les tendances sur 14 jours" width="900" />

</div>

## Ce que ça fait

<table>
<tr>
<td width="50%" valign="top">

### 🍟 Move
Enregistrer un encas ou une boisson : le tag du tiroir à chips note un « encas salé », celui du frigo un « cola zéro ».

</td>
<td width="50%" valign="top">

### 🏠 Home Assistant
Appeler n’importe quel service : `light.toggle`, `script.turn_on`, `scene.turn_on`, `notify.*`… La table de chevet lance « bonne nuit » et éteint le salon.

</td>
</tr>
<tr>
<td valign="top">

### 🛒 Bonap (Mealie)
Ajouter un article à la liste de courses, sans doublon s’il y est déjà : le dernier paquet de café vide, on touche le placard.

</td>
<td valign="top">

### 🌐 Requête HTTP
N’importe quelle API (Todo, AWTRIX Manager, ntfy…), avec des variables (`{{time}}`, `{{tag.name}}`…) dans le corps.

</td>
</tr>
</table>

```
puce NFC ──(URL http://…:3240/t/<id>)──► téléphone ──► NFC Manager ──► Move / Home Assistant / Mealie / HTTP
```

Réseau local uniquement, sans authentification : `http://192.168.68.87:3240`.

## En images

<table>
<tr>
<td width="50%"><img src=".github/assets/hud.png" alt="Scan NFC : la fenêtre de l’étiquette Home Assistant ouverte, avec ses tags, ses appels sur 30 jours et son taux de réussite" /></td>
<td width="50%"><img src=".github/assets/indice.png" alt="Carte de l’indice de vitalité : sa définition et son calcul sur les données du moment" /></td>
</tr>
<tr>
<td><img src=".github/assets/tags.png" alt="Tags : une carte par puce avec son emplacement, ses actions, son nombre de scans et son dernier scan" /></td>
<td><img src=".github/assets/tag.png" alt="Édition d’un tag : URL à écrire sur la puce, actions dans l’ordre, derniers déclenchements" /></td>
</tr>
<tr>
<td><img src=".github/assets/historique.png" alt="Historique : chaque déclenchement avec son origine, son résultat et la durée de chaque action" /></td>
<td><img src=".github/assets/reglages.png" alt="Réglages : adresses des services, jetons masqués, test de chaque intégration, thème" /></td>
</tr>
<tr>
<td><img src=".github/assets/controle-clair.png" alt="Centre de contrôle en thème clair" /></td>
<td><img src=".github/assets/aide.png" alt="Mode d’emploi : écrire une puce, scanner, zéro tap, API" /></td>
</tr>
</table>

<table>
<tr>
<td width="50%" align="center"><img src=".github/assets/mobile-controle.png" alt="Centre de contrôle sur téléphone" width="300" /></td>
<td width="50%" align="center"><img src=".github/assets/mobile-scan.png" alt="Page ouverte par une puce sur téléphone : le tag Table de chevet et ses deux actions Home Assistant réussies" width="300" /></td>
</tr>
<tr>
<td align="center">Le centre de contrôle sur téléphone</td>
<td align="center">Ce qu’affiche le téléphone quand on touche une puce (<code>/t/&lt;id&gt;</code>)</td>
</tr>
</table>

Interface en [Vibe Design](https://github.com/AymericLeFeyer/vibe-design) (thème « salle de contrôle », sombre, clair ou celui du système) ; sur téléphone, la navigation passe en bas de l’écran.

## Le centre de contrôle

### Le scan NFC

Une antenne au centre, les tags tout autour, un quadrant par intégration (Move, Home Assistant, Bonap, HTTP ; un tag
prend la couleur de sa première action active). Plus un tag est près de l’antenne, plus son dernier scan est récent :
anneaux à 1 h, 24 h, 7 j et 30 j. Les tags jamais scannés restent en pointillés au bord, ceux déclenchés dans les
dernières 24 h pulsent. L’antenne affiche le nombre de déclenchements sur 24 h.

Autour, des étiquettes ; un clic en ouvre la fenêtre :

- **une par intégration** : nombre de tags, appels et taux de réussite sur 30 jours, dernier succès ou dernière erreur, tags concernés ;
- **Dernier signal** : le dernier déclenchement (heure, origine scan ou raccourci, durée, résultat de chaque action) ;
- **Tags dormants** : actifs mais jamais scannés ou sans scan depuis 30 jours.

Un clic sur un tag ouvre sa fiche : scans, dernier scan, anti-rebond, actions.

### « En bref »

Une pastille par sujet, verte, jaune ou rouge ; un clic met en valeur la zone correspondante sur le scan.

- **Activité** : déclenchements sur 7 jours, part d’actions réussies, dernier tag touché.
- **Échecs** : déclenchements en échec (ou en partie) sur 7 jours, avec le dernier message d’erreur.
- **Tags dormants** : tags jamais scannés, ou sans scan depuis 30 jours.
- **Intégrations** : santé de chaque intégration utilisée (dernier appel réussi, en erreur, non configurée).
- **Configuration** : tags actifs sans action, actions qui visent un service sans adresse ou sans jeton, tags désactivés.

### Les indices (0 à 100)

Un clic sur un indice ouvre une carte qui rappelle son calcul avec les chiffres du moment.

| Indice | Ce qu’il mesure | Calcul |
| --- | --- | --- |
| **Fiabilité** | Les actions qui réussissent | actions réussies ÷ actions exécutées × 100, sur 30 jours (scans et raccourcis ; ni les tests, ni l’anti-rebond, ni les tags désactivés) |
| **Vitalité** | Les puces qui servent vraiment | tags actifs scannés depuis moins de 30 jours ÷ tags actifs × 100 |
| **Services** | La santé des intégrations utilisées par au moins un tag actif | 1 point si leur dernier appel (scan ou test des réglages) a réussi, ½ si configurées mais jamais appelées, 0 si le dernier appel a échoué ou s’il manque l’adresse ou le jeton ; points ÷ intégrations utilisées × 100 |

### Tendances et derniers déclenchements

Quatre courbes sur 14 jours : scans par jour, taux de réussite, durée médiane d’un scan (somme de ses actions), nombre
de tags différents utilisés. En dessous, les 8 derniers déclenchements. La barre latérale montre l’état des
intégrations (dernier appel réussi ou en erreur, sans aucun secret).

## Les autres pages

- **Tags** : une carte par puce, avec recherche ; la fiche d’un tag donne l’URL à écrire (et celle du « zéro tap »), les
  actions dans l’ordre (activables, déplaçables), le bouton « Tester » et l’historique du tag.
- **Historique** : tous les déclenchements, filtrables (tout, scans, échecs, tests), avec le message et la durée de chaque action.
- **Mode d’emploi** : écrire une puce, scanner, zéro tap, API.
- **Réglages** : adresses et jetons (masqués, verrouillés s’ils viennent de l’environnement), test de chaque service, thème.

Les pages ouvertes au scan (`/t/<id>`) restent du HTML autonome (`src/scan-page.js`), sans police ni script à charger,
habillées aux mêmes couleurs. Icône : `/icon.svg` (et `/apple-touch-icon.png`), servie sans authentification. Les
anciennes adresses de l’interface (`/#/tags/<id>`…) redirigent vers les nouvelles.

## Écrire et scanner une puce

1. Créer le tag dans l’interface (ou par l’API), copier son URL `http://192.168.68.87:3240/t/<id>`.
2. App **NFC Tools** → Écrire → Ajouter un enregistrement → URL → coller → Écrire → approcher la puce.
3. iPhone déverrouillé : approcher la puce → notification → la toucher → Safari affiche le résultat. Android : la page s’ouvre.

Anti-rebond par tag (10 s par défaut) ; la page remplace son URL par `?done=<scan>` : un rechargement de l’onglet
affiche le résultat sans redéclencher.

**Zéro tap (iPhone)** : automatisation Raccourcis « NFC » → « Exécuter immédiatement » → « Obtenir le contenu de l’URL »
sur `http://192.168.68.87:3240/api/tags/<id>/fire`.

## API

| Route | Effet |
| --- | --- |
| `GET /api/tags` · `GET /api/tags/:id` | Tags (avec `url`, `fireUrl`, historique récent) |
| `POST /api/tags` · `PUT /api/tags/:id` · `DELETE /api/tags/:id` | Créer / modifier (l’`id` ne change jamais) / supprimer |
| `POST /api/tags/:id/fire` · `GET /api/tags/:id/fire` | Déclencher (`{"source":"test"}` ignore l’anti-rebond et ne compte pas) |
| `GET /api/catalog` | Types d’actions et leurs champs |
| `GET /api/history?tag=&limit=` | Déclenchements (les 500 derniers sont gardés) |
| `GET /api/status` | État des intégrations : configurée ou non, dernier succès, dernière erreur, dernier test (sans secret) |
| `GET/PUT /api/settings` · `POST /api/settings/test/:move\|ha\|mealie` | Réglages (secrets masqués) |

Exemple :

```json
{ "id": "tiroir-chips", "name": "Tiroir à chips", "emoji": "🍟", "location": "Cuisine", "cooldown": 10,
  "actions": [{ "type": "move.intake", "params": { "kind": "salty", "size": "normal" } }] }
```

Variables dans les textes des actions : `{{date}}`, `{{time}}`, `{{datetime}}`, `{{weekday}}`, `{{tag.id}}`, `{{tag.name}}`.

## Sécurité

- Pas d’authentification : l’outil n’est joignable que sur le réseau local.
- Une requête de navigateur venue d’un autre site (en-tête `Origin` différent) ne peut ni déclencher ni modifier quoi que ce soit ; Raccourcis n’envoie pas d’`Origin`.
- Les jetons ne sortent jamais de l’API : masqués dans les réglages, absents de `/api/status` et de l’historique.
- En-têtes `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `X-Frame-Options: DENY`.

## Développement

```bash
npm install
npm run dev      # serveur et API sur http://localhost:3240 (données dans ./data), sert l’interface construite (dist/)
npm run dev:web  # interface en direct sur http://localhost:5173 (Vite, /api et /t/ renvoyés vers :3240)
npm run build    # construit l’interface dans dist/
npm test
npm run check    # syntaxe du serveur + typecheck de l’interface
```

Serveur (`src/`) en Node sans dépendance npm ; interface (`web/`) en React 19 + Vite + Tailwind 4 + Vibe Design,
construite dans `dist/` (image Docker en deux étapes). Une action = un module dans `src/actions/` + une ligne dans
`src/actions/index.js`. `DATA_DIR` change le dossier des données, `PORT` le port.

Les captures de ce README sont faites sur des tags et un historique inventés (dossier de données temporaire via
`DATA_DIR`), sans aucun appel à Move, Home Assistant ou Mealie : le navigateur ne joint que le serveur local.

## Déploiement

Stack Dockhand `nfc-manager` (`docker-compose.yml`), image `ghcr.io/aymericlefeyer/nfc-manager` publiée par
`.github/workflows/release.yml` à chaque push sur `main` (après `npm run check` et `npm test`).

Réglages par variables d’environnement (prioritaires) ou dans l’interface :

| Variable | Rôle |
| --- | --- |
| `PUBLIC_URL` | Adresse de NFC Manager, écrite sur les puces (doit rester stable) |
| `HA_URL` · `HA_TOKEN` | Home Assistant : adresse et jeton longue durée |
| `MOVE_URL` | Move : adresse |
| `MEALIE_URL` · `MEALIE_TOKEN` | Bonap (Mealie) : adresse et jeton API |

Données dans le volume `nfc-manager-data` (`config.json`, `history.json`).
