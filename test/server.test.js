// Bout en bout : NFC Manager + un faux serveur qui joue Move, Home Assistant et Mealie.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'nfc-'));
// une interface construite factice : les tests ne dépendent pas de npm run build
process.env.STATIC_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'nfc-web-'));
fs.writeFileSync(path.join(process.env.STATIC_DIR, 'index.html'), '<!doctype html><div id="root"></div>');
fs.writeFileSync(path.join(process.env.STATIC_DIR, 'icon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
const store = await import('../src/store.js');
const { createServer } = await import('../src/server.js');

const calls = [];
const upstream = http.createServer(async (req, res) => {
  let body = '';
  for await (const c of req) body += c;
  calls.push({ method: req.method, url: req.url, auth: req.headers.authorization, body: body ? JSON.parse(body) : null });
  const json = (d, s = 200) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(d)); };
  if (req.url === '/api/intakes') return json({ id: 1, kind: 'salty', time: JSON.parse(body).time, kcal: 230 });
  if (req.url.startsWith('/api/services/')) return json([]);
  if (req.url.startsWith('/api/households/shopping/lists?')) return json({ items: [{ id: 'L1', name: 'Courses' }] });
  if (req.url === '/api/households/shopping/lists/L1') return json({ id: 'L1', listItems: [{ note: 'Lait', checked: false }] });
  if (req.url === '/api/households/shopping/items') return json({ ok: true }, 201);
  if (req.url === '/api/status') return json({ ok: true });
  json({ detail: 'nope' }, 500);
});

let base, up, srv;
before(async () => {
  await new Promise((r) => upstream.listen(0, r));
  up = `http://127.0.0.1:${upstream.address().port}`;
  store.load();
  store.saveSettings({ move_url: up, ha_url: up, ha_token: 'secret-ha', mealie_url: up + '/', mealie_token: 'secret-m' });
  srv = createServer();
  await new Promise((r) => srv.listen(0, r));
  base = `http://127.0.0.1:${srv.address().port}`;
});
after(() => { srv.close(); upstream.close(); });

const api = async (p, opts = {}) => {
  const r = await fetch(base + p, { ...opts, headers: { 'content-type': 'application/json', ...(opts.headers || {}) }, body: opts.body && JSON.stringify(opts.body) });
  return { status: r.status, data: await r.json() };
};

test('création, scan, anti-rebond', async () => {
  const created = await api('/api/tags', { method: 'POST', body: {
    id: 'tiroir-chips', name: 'Tiroir à chips', emoji: '🍟',
    actions: [
      { type: 'move.intake', params: { kind: 'salty', note: 'via {{tag.name}}' } },
      { type: 'ha.service', params: { service: 'light.toggle', entity_id: 'light.cuisine' } },
      { type: 'mealie.shopping', params: { item: 'Chips' } },
      { type: 'mealie.shopping', params: { item: 'lait' } },
    ],
  } });
  assert.equal(created.status, 200);
  assert.equal(created.data.url, `${base}/t/tiroir-chips`);

  const page = await fetch(`${base}/t/tiroir-chips`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Tiroir à chips/);

  const fired = await api('/api/tags/tiroir-chips/fire', { method: 'POST', body: { source: 'nfc' } });
  assert.equal(fired.data.status, 'ok', JSON.stringify(fired.data));
  const intake = calls.find((c) => c.url === '/api/intakes');
  assert.equal(intake.body.kind, 'salty');
  assert.equal(intake.body.note, 'via Tiroir à chips');
  assert.match(intake.body.time, /^\d\d:\d\d$/);
  const ha = calls.find((c) => c.url === '/api/services/light/toggle');
  assert.deepEqual(ha.body, { entity_id: 'light.cuisine' });
  assert.equal(ha.auth, 'Bearer secret-ha');
  const added = calls.filter((c) => c.url === '/api/households/shopping/items');
  assert.equal(added.length, 1, 'le lait déjà présent n\'est pas rajouté');
  assert.equal(added[0].body.note, 'Chips');
  assert.match(fired.data.results[3].message, /déjà/);

  const again = await api('/api/tags/tiroir-chips/fire', { method: 'POST', body: { source: 'nfc' } });
  assert.equal(again.data.status, 'skipped');

  const tag = await api('/api/tags/tiroir-chips');
  assert.equal(tag.data.scanCount, 1);
  assert.equal(tag.data.history.length, 2);

  const done = await fetch(`${base}/t/tiroir-chips?done=${fired.data.id}`).then((r) => r.text());
  assert.match(done, new RegExp(fired.data.id));
  assert.match(done, /href="\/tags\/tiroir-chips"/, 'lien vers la page du tag dans l\'interface');
});

test('état des intégrations (lecture seule, sans secret)', async () => {
  const { data } = await api('/api/status');
  assert.deepEqual(Object.keys(data.integrations), ['move', 'ha', 'mealie', 'http']);
  assert.equal(data.integrations.ha.configured, true);
  assert.ok(data.integrations.ha.lastOk > 0, 'dernier appel réussi tiré de l\'historique');
  assert.equal(data.integrations.ha.calls30, 1);
  assert.deepEqual(data.integrations.move.tags, ['tiroir-chips']);
  assert.ok(!JSON.stringify(data).includes('secret-'), 'aucun jeton');
  const t = await api('/api/settings/test/move', { method: 'POST' });
  assert.equal(t.data.ok, true);
  assert.equal((await api('/api/status')).data.integrations.move.lastTest.ok, true);
});

test('interface : routes de l\'application, icône publique', async () => {
  for (const p of ['/', '/tags/tiroir-chips', '/historique', '/reglages']) {
    const r = await fetch(base + p);
    assert.equal(r.status, 200, p);
    assert.match(await r.text(), /id="root"/, p);
  }
  const icon = await fetch(`${base}/icon.svg`);
  assert.equal(icon.status, 200);
  assert.equal(icon.headers.get('content-type'), 'image/svg+xml');
  const unknown = await fetch(`${base}/t/pas-encore`).then((r) => r.text());
  assert.match(unknown, /href="\/tags\/new\?id=pas-encore"/);
});

test('erreur d\'une action : les suivantes tournent quand même', async () => {
  await api('/api/tags', { method: 'POST', body: { id: 'mixte', name: 'Mixte', actions: [
    { type: 'http.request', params: { method: 'GET', url: `${up}/boom` } },
    { type: 'ha.service', params: { service: 'script.turn_on', entity_id: 'script.a', data: '{"variables":{"t":"{{tag.id}}"}}' } },
  ] } });
  const r = await api('/api/tags/mixte/fire', { method: 'POST', body: { source: 'test' } });
  assert.equal(r.data.status, 'partial');
  assert.match(r.data.results[0].message, /HTTP 500/);
  assert.deepEqual(calls.at(-1).body, { variables: { t: 'mixte' }, entity_id: 'script.a' });
});

test('validation et sécurité', async () => {
  assert.equal((await api('/api/tags', { method: 'POST', body: { id: 'Bad ID', name: '' } })).status, 400);
  assert.equal((await api('/api/tags', { method: 'POST', body: { id: 'x', name: 'X', actions: [{ type: 'ha.service', params: {} }] } })).status, 400);
  assert.equal((await api('/api/tags', { method: 'POST', body: { id: 'tiroir-chips', name: 'Doublon' } })).status, 400);
  const cross = await api('/api/tags/tiroir-chips/fire', { method: 'POST', headers: { origin: 'http://evil.example' }, body: {} });
  assert.equal(cross.status, 403);
  const settings = await api('/api/settings');
  assert.ok(!JSON.stringify(settings.data).includes('secret-ha'), 'jetons masqués');
  assert.equal((await fetch(`${base}/t/inconnu`)).status, 404);
  assert.equal((await fetch(`${base}/../package.json`)).status, 200); // retombe sur index.html, pas le fichier
  assert.doesNotMatch(await fetch(`${base}/%2e%2e/package.json`).then((r) => r.text()), /"scripts"/);
});

test('modification : l\'identifiant ne change pas, les masques ne remplacent pas les secrets', async () => {
  const r = await api('/api/tags/mixte', { method: 'PUT', body: { id: 'autre', name: 'Renommé', actions: [] } });
  assert.equal(r.data.id, 'mixte');
  assert.equal(r.data.name, 'Renommé');
  await api('/api/settings', { method: 'PUT', body: { ha_token: '••••••••' } });
  assert.equal(store.settings().ha_token, 'secret-ha');
  assert.equal(store.settings().mealie_url, up, 'slash final retiré');
});
