// Bonap / Mealie : ajoute un article à une liste de courses (celle que Bonap affiche).
import { request, need, ActionError } from './http-util.js';

function client(settings) {
  const base = need(settings.mealie_url, 'Adresse de Mealie non configurée');
  const token = need(settings.mealie_token, 'Jeton Mealie non configuré');
  return (path, opts = {}) => request(`${base}${path}`, { ...opts, headers: { authorization: `Bearer ${token}` } });
}

async function lists(api) {
  const r = await api('/api/households/shopping/lists?page=1&perPage=-1');
  return r?.items ?? [];
}

export default {
  type: 'mealie.shopping',
  label: 'Bonap : liste de courses',
  icon: '🛒',
  integration: 'mealie',
  fields: [
    { key: 'item', label: 'Article', type: 'text', placeholder: 'Lait', required: true },
    { key: 'quantity', label: 'Quantité', type: 'number', default: 1 },
    { key: 'list', label: 'Liste (nom, vide = la première)', type: 'text', placeholder: '' },
    { key: 'skipIfPresent', label: 'Ne pas ajouter s\'il est déjà dans la liste', type: 'checkbox', default: true },
  ],
  summary: (p) => `+ ${p.quantity && Number(p.quantity) !== 1 ? `${p.quantity} × ` : ''}${p.item || '?'}${p.list ? ` (${p.list})` : ''}`,
  async run(p, { settings }) {
    const item = need((p.item || '').trim(), 'Article manquant');
    const api = client(settings);
    const all = await lists(api);
    const list = p.list ? all.find((l) => l.name?.toLowerCase() === p.list.trim().toLowerCase()) : all[0];
    if (!list) throw new ActionError(p.list ? `Liste « ${p.list} » introuvable` : 'Aucune liste de courses dans Mealie');
    if (p.skipIfPresent !== false) {
      const full = await api(`/api/households/shopping/lists/${list.id}`);
      const norm = (s) => (s || '').trim().toLowerCase();
      const dup = (full?.listItems ?? []).find((i) => !i.checked && [i.note, i.display, i.food?.name].some((x) => norm(x) === norm(item)));
      if (dup) return `« ${item} » est déjà dans « ${list.name} »`;
    }
    const quantity = Number(p.quantity) > 0 ? Number(p.quantity) : 1;
    await api('/api/households/shopping/items', { method: 'POST', body: { shoppingListId: list.id, note: item, quantity, isFood: false } });
    return `« ${item} » ajouté à « ${list.name} »`;
  },
  async test(settings) {
    const all = await lists(client(settings));
    return `${all.length} liste(s) : ${all.map((l) => l.name).join(', ') || '—'}`;
  },
};
