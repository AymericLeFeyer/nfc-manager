// Requête HTTP libre : pour tout service qui a une API (Todo, AWTRIX Manager, ntfy…).
import { request, parseJson, ActionError } from './http-util.js';

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => [m, m]);

export default {
  type: 'http.request',
  label: 'Requête HTTP',
  icon: '🌐',
  integration: null,
  fields: [
    { key: 'method', label: 'Méthode', type: 'select', options: METHODS, default: 'POST' },
    { key: 'url', label: 'URL', type: 'text', placeholder: 'http://192.168.68.87:3333/api/tasks', required: true },
    { key: 'headers', label: 'En-têtes (JSON)', type: 'json', placeholder: '{"x-api-key": "…"}' },
    { key: 'body', label: 'Corps (JSON ou texte)', type: 'textarea', placeholder: '{"title": "Scan {{tag.name}} à {{time}}"}' },
  ],
  summary: (p) => `${p.method || 'POST'} ${p.url || '?'}`,
  async run(p) {
    if (!/^https?:\/\//.test(p.url || '')) throw new ActionError('URL invalide');
    const headers = parseJson(p.headers, 'En-têtes');
    let body;
    if (p.body && !['GET', 'DELETE'].includes(p.method)) {
      try { body = JSON.parse(p.body); } catch { body = p.body; }
    }
    const r = await request(p.url, { method: p.method || 'POST', headers, body });
    const preview = typeof r === 'string' ? r : JSON.stringify(r);
    return `${p.method || 'POST'} OK${preview ? ` : ${preview.slice(0, 120)}` : ''}`;
  },
};
