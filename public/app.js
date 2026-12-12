// Interface de NFC Manager (sans framework). Routes : #/  #/tags/:id  #/tags/new  #/history  #/settings  #/help
const $app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

async function api(path, opts = {}) {
  const res = await fetch(`/api${path}`, {
    ...opts,
    headers: { 'content-type': 'application/json', ...(opts.headers || {}) },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 2600);
}

async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('Copié'); } catch { prompt('Copier :', text); }
}

const ago = (ms) => {
  if (!ms) return 'jamais';
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return 'à l\'instant';
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.round(s / 3600)} h`;
  return new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
};
const STATUS = { ok: 'OK', partial: 'En partie', error: 'Échec', skipped: 'Ignoré (anti-rebond)', disabled: 'Désactivé', empty: 'Vide' };
const SOURCE = { nfc: 'Scan', shortcut: 'Raccourci', test: 'Test' };

let catalog = null;
const getCatalog = async () => (catalog ??= await api('/catalog'));

// ── Liste des tags ─────────────────────────────────────
async function viewTags() {
  const tags = await api('/tags');
  $app.innerHTML = `
    <div class="row spread"><h1>Tags</h1><a class="btn primary" href="#/tags/new">+ Nouveau tag</a></div>
    ${tags.length ? '' : `<div class="card empty" style="margin-top:16px">Aucun tag pour l'instant.<br>Crée-en un, écris son URL sur une puce NFC, et scanne.</div>`}
    <div class="grid">${tags.map((t) => `
      <a class="card tag-card ${t.enabled ? '' : 'off'}" href="#/tags/${encodeURIComponent(t.id)}">
        <div class="row spread"><span class="emoji">${esc(t.emoji)}</span><span class="pill">${t.scanCount || 0} scan${t.scanCount > 1 ? 's' : ''}</span></div>
        <div><div class="name">${esc(t.name)}</div><div class="muted small">${esc(t.location || t.id)}</div></div>
        <ul>${t.actions.map((a) => `<li>${a.enabled ? '' : '<s>'}${esc(a.summary)}${a.enabled ? '' : '</s>'}</li>`).join('') || '<li>Aucune action</li>'}</ul>
        <div class="muted small">Dernier scan : ${ago(t.lastScanAt)}</div>
      </a>`).join('')}
    </div>`;
}

// ── Édition d'un tag ───────────────────────────────────
function fieldInput(f, value, name) {
  const v = value ?? f.default ?? '';
  const attrs = `name="${name}" data-key="${esc(f.key)}" ${f.required ? 'required' : ''}`;
  if (f.type === 'select') {
    return `<select ${attrs}>${f.options.map(([k, l]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  }
  if (f.type === 'checkbox') return `<input type="checkbox" ${attrs} ${v ? 'checked' : ''}>`;
  if (f.type === 'textarea' || f.type === 'json') return `<textarea ${attrs} placeholder="${esc(f.placeholder || '')}">${esc(typeof v === 'object' ? JSON.stringify(v, null, 2) : v)}</textarea>`;
  return `<input type="${f.type === 'number' ? 'number' : 'text'}" ${attrs} value="${esc(v)}" placeholder="${esc(f.placeholder || '')}">`;
}

function actionCard(a, i, cat) {
  const def = cat.actions.find((d) => d.type === a.type);
  return `
    <div class="card action ${a.enabled === false ? 'disabled' : ''}" data-index="${i}" data-type="${esc(a.type)}" data-id="${esc(a.id || '')}">
      <div class="action-head">
        <span>${def?.icon || '❔'}</span><span class="title">${esc(def?.label || a.type)}</span>
        <label class="row small muted"><input type="checkbox" data-role="enabled" ${a.enabled === false ? '' : 'checked'}> active</label>
        <button type="button" class="ghost" data-move="-1" title="Monter">↑</button>
        <button type="button" class="ghost" data-move="1" title="Descendre">↓</button>
        <button type="button" class="ghost" data-remove title="Supprimer">✕</button>
      </div>
      <div class="fields">${(def?.fields || []).map((f) => `
        <label class="field ${f.type === 'textarea' || f.type === 'json' ? 'wide' : ''}">
          <span>${esc(f.label)}${f.required ? ' *' : ''}</span>${fieldInput(f, a.params?.[f.key], `a${i}-${f.key}`)}
        </label>`).join('')}
      </div>
    </div>`;
}

async function viewTag(id, query) {
  const cat = await getCatalog();
  const isNew = id === 'new';
  const info = await api('/info');
  let tag = isNew
    ? { id: query.get('id') || '', name: '', emoji: '🏷️', location: '', description: '', cooldown: 10, enabled: true, actions: [], history: [] }
    : await api(`/tags/${encodeURIComponent(id)}`);
  let actions = structuredClone(tag.actions);

  const readForm = () => {
    const form = $app.querySelector('form');
    const fd = new FormData(form);
    actions = [...form.querySelectorAll('.action')].map((el) => {
      const params = {};
      el.querySelectorAll('[data-key]').forEach((inp) => { params[inp.dataset.key] = inp.type === 'checkbox' ? inp.checked : inp.value; });
      return { id: el.dataset.id || undefined, type: el.dataset.type, enabled: el.querySelector('[data-role=enabled]').checked, params };
    });
    return {
      id: (fd.get('id') || tag.id || '').trim(), name: fd.get('name'), emoji: fd.get('emoji'), location: fd.get('location'),
      description: fd.get('description'), cooldown: Number(fd.get('cooldown')), enabled: form.querySelector('[name=enabled]').checked, actions,
    };
  };

  const render = () => {
    const url = tag.url || `${info.baseUrl}/t/${tag.id || '<identifiant>'}`;
    $app.innerHTML = `
    <form class="stack" autocomplete="off">
      <div class="row spread">
        <h1>${isNew ? 'Nouveau tag' : `${esc(tag.emoji)} ${esc(tag.name)}`}</h1>
        <div class="row">
          ${isNew ? '' : '<button type="button" id="test">▶ Tester</button>'}
          <button class="primary" type="submit">Enregistrer</button>
        </div>
      </div>
      ${isNew ? '' : `
      <div class="card stack">
        <div class="muted small">URL à écrire sur la puce NFC (enregistrement de type « URL »)</div>
        <div class="urlbox"><code>${esc(url)}</code><button type="button" data-copy="${esc(url)}">Copier</button></div>
        <details class="small"><summary class="muted">Déclencher sans ouvrir Safari (automatisation Raccourcis)</summary>
          <p>Raccourcis → Automatisation → NFC → scanne cette puce → « Exécuter immédiatement » → action « Obtenir le contenu de l'URL » avec :</p>
          <div class="urlbox"><code>${esc(tag.fireUrl)}</code><button type="button" data-copy="${esc(tag.fireUrl)}">Copier</button></div>
        </details>
      </div>`}
      <div class="card fields">
        ${isNew ? `<label class="field"><span>Identifiant (dans l'URL, définitif) *</span><input name="id" value="${esc(tag.id)}" placeholder="tiroir-chips" pattern="[a-z0-9][a-z0-9-]{0,39}" required></label>` : ''}
        <label class="field"><span>Nom *</span><input name="name" value="${esc(tag.name)}" placeholder="Tiroir à chips" required></label>
        <label class="field"><span>Emoji</span><input name="emoji" value="${esc(tag.emoji)}"></label>
        <label class="field"><span>Emplacement</span><input name="location" value="${esc(tag.location)}" placeholder="Cuisine"></label>
        <label class="field"><span>Anti-rebond (secondes)</span><input name="cooldown" type="number" min="0" max="3600" value="${esc(tag.cooldown)}"></label>
        <label class="field wide"><span>Description</span><input name="description" value="${esc(tag.description)}" placeholder="À quoi sert ce tag"></label>
        <label class="row small"><input type="checkbox" name="enabled" ${tag.enabled ? 'checked' : ''}> Tag actif</label>
      </div>

      <h2>Actions <span class="muted small">exécutées dans l'ordre à chaque scan</span></h2>
      <div class="stack" id="actions">${actions.map((a, i) => actionCard(a, i, cat)).join('') || '<div class="muted">Aucune action.</div>'}</div>
      <div class="row">
        <select id="newType" style="width:auto;flex:1;min-width:0">${cat.actions.map((d) => `<option value="${esc(d.type)}">${d.icon} ${esc(d.label)}</option>`).join('')}</select>
        <button type="button" id="addAction">+ Ajouter l'action</button>
      </div>
      <p class="muted small">Variables possibles dans les textes : <code>{{date}}</code> <code>{{time}}</code> <code>{{datetime}}</code> <code>{{weekday}}</code> <code>{{tag.name}}</code> <code>{{tag.id}}</code></p>

      ${isNew ? '' : `
      <h2>Derniers déclenchements</h2>
      <div class="card">${historyTable(tag.history, false)}</div>
      <p><button type="button" class="danger" id="delete">Supprimer ce tag</button></p>`}
    </form>`;
  };
  render();

  $app.onclick = async (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.copy) return copy(t.dataset.copy);
    const card = t.closest('.action');
    if (t.id === 'addAction') {
      const base = readForm();
      tag = { ...tag, ...base, id: base.id || tag.id };
      actions.push({ type: $app.querySelector('#newType').value, enabled: true, params: {} });
      tag.actions = actions;
      return render();
    }
    if (card && (t.dataset.move || t.hasAttribute('data-remove'))) {
      const base = readForm();
      tag = { ...tag, ...base, id: base.id || tag.id };
      const i = Number(card.dataset.index);
      if (t.hasAttribute('data-remove')) actions.splice(i, 1);
      else {
        const j = i + Number(t.dataset.move);
        if (j >= 0 && j < actions.length) [actions[i], actions[j]] = [actions[j], actions[i]];
      }
      tag.actions = actions;
      return render();
    }
    if (t.id === 'test') {
      t.disabled = true;
      try {
        const r = await api(`/tags/${encodeURIComponent(tag.id)}/fire`, { method: 'POST', body: { source: 'test' } });
        toast(`${STATUS[r.status] || r.status} : ${r.results.map((x) => x.message).join(' · ') || r.message || ''}`);
        tag = await api(`/tags/${encodeURIComponent(tag.id)}`);
        actions = structuredClone(tag.actions);
        render();
      } catch (err) { toast(err.message); } finally { t.disabled = false; }
    }
    if (t.id === 'delete' && confirm(`Supprimer le tag « ${tag.name} » ? La puce ne fera plus rien.`)) {
      await api(`/tags/${encodeURIComponent(tag.id)}`, { method: 'DELETE' });
      location.hash = '#/';
    }
  };

  $app.onsubmit = async (e) => {
    e.preventDefault();
    const body = readForm();
    try {
      const saved = isNew ? await api('/tags', { method: 'POST', body }) : await api(`/tags/${encodeURIComponent(tag.id)}`, { method: 'PUT', body });
      toast('Enregistré');
      if (isNew) location.hash = `#/tags/${encodeURIComponent(saved.id)}`;
      else { tag = await api(`/tags/${encodeURIComponent(tag.id)}`); actions = structuredClone(tag.actions); render(); }
    } catch (err) { toast(err.message); }
  };
}

// ── Historique ─────────────────────────────────────────
function historyTable(rows, withTag = true) {
  if (!rows?.length) return '<div class="muted">Aucun déclenchement pour l\'instant.</div>';
  return `<table><thead><tr><th>Quand</th>${withTag ? '<th>Tag</th>' : ''}<th class="hide-sm">Origine</th><th>Résultat</th></tr></thead><tbody>
    ${rows.map((h) => `<tr>
      <td class="small">${new Date(h.at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
      ${withTag ? `<td><a href="#/tags/${encodeURIComponent(h.tagId)}">${esc(h.emoji || '')} ${esc(h.tagName)}</a></td>` : ''}
      <td class="hide-sm small">${SOURCE[h.source] || esc(h.source)}</td>
      <td><span class="pill ${esc(h.status)}">${STATUS[h.status] || esc(h.status)}</span>
        <ul class="results">${h.message ? `<li>${esc(h.message)}</li>` : ''}${h.results.map((r) => `<li>${r.ok ? '✓' : '✗'} ${esc(r.message)}</li>`).join('')}</ul></td>
    </tr>`).join('')}</tbody></table>`;
}

async function viewHistory() {
  const rows = await api('/history?limit=200');
  $app.innerHTML = `<h1>Historique</h1><div class="card" style="margin-top:16px">${historyTable(rows)}</div>`;
}

// ── Réglages ───────────────────────────────────────────
const TESTABLE = { move_url: 'move', ha_url: 'ha', mealie_url: 'mealie' };

async function viewSettings() {
  const list = await api('/settings');
  $app.innerHTML = `
    <h1>Réglages</h1>
    <p class="muted">Adresses et jetons des services que les actions appellent. Une valeur fixée dans les variables d'environnement de la stack est verrouillée ici.</p>
    <form class="card stack" autocomplete="off">
      ${list.map((s) => `
        <label class="field"><span>${esc(s.label)} ${s.locked ? `<span class="pill">env ${esc(s.env)}</span>` : ''}</span>
          <div class="row" style="flex-wrap:nowrap">
            <input name="${esc(s.key)}" type="${s.secret ? 'password' : 'text'}" value="${esc(s.value)}" ${s.locked ? 'disabled' : ''}>
            ${TESTABLE[s.key] ? `<button type="button" data-test="${TESTABLE[s.key]}">Tester</button>` : ''}
          </div>
        </label>`).join('')}
      <div><button class="primary" type="submit">Enregistrer</button></div>
    </form>`;
  $app.onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries([...new FormData(e.target)].filter(([, v]) => v !== undefined));
    try { await api('/settings', { method: 'PUT', body }); toast('Réglages enregistrés'); } catch (err) { toast(err.message); }
  };
  $app.onclick = async (e) => {
    const b = e.target.closest('[data-test]');
    if (!b) return;
    b.disabled = true;
    const r = await api(`/settings/test/${b.dataset.test}`, { method: 'POST' }).catch((err) => ({ ok: false, message: err.message }));
    toast(`${r.ok ? '✓' : '✗'} ${r.message}`);
    b.disabled = false;
  };
}

// ── Mode d'emploi ──────────────────────────────────────
async function viewHelp() {
  const info = await api('/info');
  $app.innerHTML = `
  <h1>Mode d'emploi</h1>
  <div class="card stack" style="margin-top:16px">
    <h2 style="margin-top:0">Comment ça marche</h2>
    <p>Chaque tag a une adresse <code>${esc(info.baseUrl)}/t/&lt;identifiant&gt;</code>. On écrit cette adresse sur une puce NFC.
    Quand le téléphone touche la puce, il ouvre l'adresse : NFC Manager exécute les actions du tag et affiche le résultat.</p>
    <h2>Écrire une puce (iPhone ou Android)</h2>
    <ol class="steps">
      <li>Installer l'app gratuite <b>NFC Tools</b>.</li>
      <li>Écrire → Ajouter un enregistrement → <b>URL / URI</b> → coller l'adresse du tag (bouton « Copier » sur la page du tag).</li>
      <li>Écrire → approcher la puce. Optionnel : « Autres → Verrouiller » pour la protéger (définitif).</li>
    </ol>
    <h2>Scanner</h2>
    <p><b>iPhone</b> : téléphone déverrouillé, on approche le haut de l'iPhone de la puce → notification → on la touche → Safari affiche le résultat.
    <br><b>Android</b> : NFC activé, écran déverrouillé → la page s'ouvre directement.</p>
    <p>Un deuxième scan dans les secondes qui suivent (anti-rebond, réglable par tag) ne refait rien, et si Safari recharge l'onglet plus tard il affiche l'ancien résultat sans rien redéclencher.</p>
    <h2>Zéro tap (iPhone, optionnel)</h2>
    <p>Pour ne même pas ouvrir Safari : Raccourcis → Automatisation → <b>NFC</b> → scanner la puce → « Exécuter immédiatement » → action
    « Obtenir le contenu de l'URL » avec l'adresse <code>${esc(info.baseUrl)}/api/tags/&lt;identifiant&gt;/fire</code>. Une seule action, identique pour tous les tags.</p>
    <h2>API</h2>
    <p class="small">Tout se pilote aussi par l'API JSON : <code>GET/POST /api/tags</code>, <code>PUT/DELETE /api/tags/:id</code>,
    <code>POST /api/tags/:id/fire</code>, <code>GET /api/catalog</code> (types d'actions et leurs champs), <code>GET /api/history</code>, <code>GET/PUT /api/settings</code>.</p>
  </div>`;
}

// ── Routeur ────────────────────────────────────────────
async function router() {
  const [pathPart, qs = ''] = location.hash.replace(/^#/, '').split('?');
  const parts = pathPart.split('/').filter(Boolean);
  const query = new URLSearchParams(qs);
  const section = parts[0] || 'tags';
  document.querySelectorAll('nav a').forEach((a) => a.classList.toggle('active', a.dataset.nav === section));
  $app.onclick = null;
  $app.onsubmit = null;
  try {
    if (section === 'tags' && parts[1]) await viewTag(decodeURIComponent(parts[1]), query);
    else if (section === 'history') await viewHistory();
    else if (section === 'settings') await viewSettings();
    else if (section === 'help') await viewHelp();
    else await viewTags();
  } catch (e) {
    $app.innerHTML = `<div class="card empty">${esc(e.message)}<br><a href="#/">Retour</a></div>`;
  }
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', router);
router();
