# NFC Manager

Les automatisations (tags et leurs actions) sont créées par Claude, pas par l'utilisateur : passer par l'API de
l'instance déployée (`http://192.168.68.87:3240/api/...`, voir README), jamais en éditant le volume.

- Depuis le Mac, le port 3240 n'est pas joignable (route VPN `utun8`) : appeler l'API depuis le conteneur via
  Dockhand, `~/.claude/bin/dockhand api POST /api/containers/nfc-manager/exec/run '{"cmd":["node","-e","…"]}'`
  (le paramètre d'environnement est `envId=1` pour cette route), en utilisant `fetch('http://127.0.0.1:3240/api/...')`.
- L'`id` d'un tag est écrit sur la puce physique : ne jamais le changer ni le réutiliser.
- Types d'action : `GET /api/catalog`. Les types d'encas Move sont ceux de `move/shared/food.ts`.
- Interface : `web/` (React + Vite + Vibe Design, construite dans `dist/`) ; serveur : `src/` (sans dépendance).
  Les pages de scan `/t/<id>` sont du HTML autonome (`src/scan-page.js`) : garder leurs URL.
- Vérifier : `npm run check && npm test && npm run build`. Déployer : commit sur `main` puis `~/.claude/bin/ship .`.
