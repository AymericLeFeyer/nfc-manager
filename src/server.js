// Serveur HTTP sans dépendance. Pas d'authentification : l'outil n'est joignable que sur le réseau local.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as store from './store.js';
import { fire, normalizeTag, summarize } from './engine.js';
import { catalog, INTEGRATIONS } from './actions/index.js';
import { scanPage, unknownTagPage } from './scan-page.js';
import { status, noteTest } from './status.js';

const PORT = Number(process.env.PORT || 3240);
// interface construite par Vite (npm run build) ; STATIC_DIR permet aux tests d'en fournir une autre
const PUBLIC_DIR = path.resolve(process.env.STATIC_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist'));
const VERSION = process.env.APP_VERSION || 'dev';

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// ── Routage ────────────────────────────────────────────
const routes = [];
function route(method, pattern, handler) {
  const keys = [];
  const re = new RegExp(`^${pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; })}$`);
  routes.push({ method, re, keys, handler });
}

function baseUrl(req) {
  return store.settings().public_url || `http://${req.headers.host}`;
}

function tagView(tag, req) {
  return {
    ...tag,
    url: `${baseUrl(req)}/t/${tag.id}`,
    fireUrl: `${baseUrl(req)}/api/tags/${tag.id}/fire`,
    actions: tag.actions.map((a) => ({ ...a, summary: summarize(a) })),
  };
}

function findTag(id) {
  const tag = store.get().tags.find((t) => t.id === id);
  if (!tag) throw new HttpError(404, `Tag « ${id} » introuvable`);
  return tag;
}

route('GET', '/api/health', () => ({ ok: true }));
route('GET', '/api/info', ({ req }) => ({ name: 'NFC Manager', version: VERSION, baseUrl: baseUrl(req) }));
route('GET', '/api/catalog', () => ({ actions: catalog(), integrations: Object.fromEntries(Object.entries(INTEGRATIONS).map(([k, v]) => [k, v.label])) }));

route('GET', '/api/tags', ({ req }) => store.get().tags.map((t) => tagView(t, req)));
route('GET', '/api/tags/:id', ({ req, params }) => ({ ...tagView(findTag(params.id), req), history: store.getHistory(params.id, 30) }));

route('POST', '/api/tags', ({ req, body }) => {
  const { tag, errors } = normalizeTag(body);
  if (store.get().tags.some((t) => t.id === tag.id)) errors.push(`Un tag « ${tag.id} » existe déjà`);
  if (errors.length) throw new HttpError(400, errors.join(' · '));
  store.get().tags.push(tag);
  store.save();
  return tagView(tag, req);
});

route('PUT', '/api/tags/:id', ({ req, params, body }) => {
  const cur = findTag(params.id);
  // l'identifiant est écrit sur le tag physique : il ne change pas
  const { tag, errors } = normalizeTag({ ...body, id: cur.id, createdAt: cur.createdAt, scanCount: cur.scanCount, lastScanAt: cur.lastScanAt }, cur);
  if (errors.length) throw new HttpError(400, errors.join(' · '));
  const list = store.get().tags;
  list[list.indexOf(cur)] = tag;
  store.save();
  return tagView(tag, req);
});

route('DELETE', '/api/tags/:id', ({ params }) => {
  const cur = findTag(params.id);
  store.get().tags = store.get().tags.filter((t) => t !== cur);
  store.save();
  return { ok: true };
});

route('POST', '/api/tags/:id/fire', ({ params, body }) => {
  const source = ['nfc', 'shortcut', 'test'].includes(body?.source) ? body.source : 'shortcut';
  return fire(findTag(params.id), { source });
});
// Raccourcis iOS « Obtenir le contenu de l'URL » sait aussi faire un GET : même effet, avec anti-rebond.
route('GET', '/api/tags/:id/fire', ({ params }) => fire(findTag(params.id), { source: 'shortcut' }));

// état des intégrations pour le centre de contrôle et la barre latérale (lecture seule, sans secret)
route('GET', '/api/status', () => status());

route('GET', '/api/history', ({ query }) => store.getHistory(query.get('tag') || undefined, Math.min(500, Number(query.get('limit')) || 100)));

route('GET', '/api/settings', () => store.publicSettings());
route('PUT', '/api/settings', ({ body }) => { store.saveSettings(body); return store.publicSettings(); });
route('POST', '/api/settings/test/:integration', async ({ params }) => {
  const integ = INTEGRATIONS[params.integration];
  if (!integ) throw new HttpError(404, 'Intégration inconnue');
  let r;
  try {
    r = { ok: true, message: await integ.action.test(store.settings()) };
  } catch (e) {
    r = { ok: false, message: e.message };
  }
  noteTest(params.integration, r.ok, r.message);
  return r;
});

// ── Fichiers statiques ─────────────────────────────────
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ico': 'image/x-icon' };

function serveStatic(res, pathname) {
  const rel = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
  const file = path.resolve(PUBLIC_DIR, rel);
  if (!file.startsWith(PUBLIC_DIR + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return false;
  // les fichiers de dist/assets portent leur empreinte dans leur nom : ils peuvent rester en cache
  const immutable = rel.startsWith('assets/');
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache' });
  fs.createReadStream(file).pipe(res);
  return true;
}

// ── Requêtes ───────────────────────────────────────────
const SECURITY = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin', 'x-frame-options': 'DENY' };

/** Une requête de navigateur venue d'un autre site ne peut pas déclencher d'action (Raccourcis n'envoie pas d'Origin). */
function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > 1_000_000) throw new HttpError(413, 'Requête trop volumineuse');
    chunks.push(c);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  if (!text) return {};
  try { return JSON.parse(text); } catch { throw new HttpError(400, 'JSON invalide'); }
}

function send(res, status, data) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(data));
}

function sendHtml(res, status, html) {
  res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  res.end(html);
}

export function createServer() {
  return http.createServer(async (req, res) => {
    for (const [k, v] of Object.entries(SECURITY)) res.setHeader(k, v);
    const url = new URL(req.url, 'http://x');
    try {
      // page de scan
      const scan = /^\/t\/([^/]+)\/?$/.exec(url.pathname);
      if (scan && req.method === 'GET') {
        const id = decodeURIComponent(scan[1]).toLowerCase();
        const tag = store.get().tags.find((t) => t.id === id);
        if (!tag) return sendHtml(res, 404, unknownTagPage(id));
        const doneId = url.searchParams.get('done');
        const done = doneId ? store.getHistory(tag.id, 500).find((h) => h.id === doneId) : null;
        return sendHtml(res, 200, scanPage(tag, done));
      }

      if (url.pathname.startsWith('/api/')) {
        if (!['GET', 'HEAD'].includes(req.method) && !sameOrigin(req)) throw new HttpError(403, 'Origine refusée');
        for (const r of routes) {
          if (r.method !== req.method) continue;
          const m = r.re.exec(url.pathname);
          if (!m) continue;
          const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
          const body = ['POST', 'PUT', 'PATCH'].includes(req.method) ? await readBody(req) : {};
          return send(res, 200, await r.handler({ req, params, query: url.searchParams, body }));
        }
        throw new HttpError(404, 'Route inconnue');
      }

      if (req.method === 'GET' && serveStatic(res, url.pathname)) return;
      // routes de l'interface (/tags/…, /historique…) : c'est l'application React qui les affiche
      if (req.method === 'GET') return serveStatic(res, '/') || send(res, 404, { error: 'Interface non construite (npm run build)' });
      throw new HttpError(405, 'Méthode non autorisée');
    } catch (e) {
      const status = e.status || 500;
      if (status === 500) console.error(e);
      if (!res.headersSent) send(res, status, { error: e.message });
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  store.load();
  createServer().listen(PORT, () => console.log(`NFC Manager sur :${PORT} (${store.get().tags.length} tag(s))`));
}
