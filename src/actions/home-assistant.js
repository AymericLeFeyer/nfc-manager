// Home Assistant : appelle un service (light.toggle, script.turn_on, notify.mobile_app_x, scene.turn_on…).
import { request, need, parseJson, ActionError } from './http-util.js';

function client(settings) {
  const base = need(settings.ha_url, 'Adresse de Home Assistant non configurée');
  const token = need(settings.ha_token, 'Jeton Home Assistant non configuré');
  return (path, opts = {}) => request(`${base}${path}`, { ...opts, headers: { authorization: `Bearer ${token}` } });
}

export default {
  type: 'ha.service',
  label: 'Home Assistant : service',
  icon: '🏠',
  integration: 'ha',
  fields: [
    { key: 'service', label: 'Service', type: 'text', placeholder: 'light.toggle', required: true },
    { key: 'entity_id', label: 'Entité(s)', type: 'text', placeholder: 'light.salon (séparées par des virgules)' },
    { key: 'data', label: 'Données (JSON)', type: 'json', placeholder: '{"brightness_pct": 40}' },
  ],
  summary: (p) => `${p.service || '?'}${p.entity_id ? ` → ${p.entity_id}` : ''}`,
  async run(p, { settings }) {
    const m = /^([a-z0-9_]+)\.([a-z0-9_]+)$/.exec((p.service || '').trim());
    if (!m) throw new ActionError('Service invalide (attendu domaine.service, ex. light.toggle)');
    const data = parseJson(p.data, 'Données');
    if (p.entity_id) {
      const ids = String(p.entity_id).split(',').map((s) => s.trim()).filter(Boolean);
      data.entity_id = ids.length === 1 ? ids[0] : ids;
    }
    await client(settings)(`/api/services/${m[1]}/${m[2]}`, { method: 'POST', body: data });
    return `${m[1]}.${m[2]} appelé${data.entity_id ? ` sur ${[].concat(data.entity_id).join(', ')}` : ''}`;
  },
  async test(settings) {
    const r = await client(settings)('/api/');
    return r?.message || 'Home Assistant répond';
  },
};
