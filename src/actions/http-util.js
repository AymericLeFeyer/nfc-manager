// Appel HTTP avec délai maximal et message d'erreur lisible.

export class ActionError extends Error {}

export async function request(url, { method = 'GET', headers = {}, body, timeout = 10_000 } = {}) {
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: { accept: 'application/json', ...(body !== undefined && typeof body !== 'string' ? { 'content-type': 'application/json' } : {}), ...headers },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(timeout),
    });
  } catch (e) {
    const why = e.name === 'TimeoutError' ? `pas de réponse en ${timeout / 1000} s` : (e.cause?.code || e.message);
    throw new ActionError(`${method} ${url} : ${why}`);
  }
  const text = await res.text();
  let data = text;
  try { data = text ? JSON.parse(text) : null; } catch { /* texte brut */ }
  if (!res.ok) {
    const detail = typeof data === 'object' && data ? (data.error || data.message || data.detail || JSON.stringify(data)) : String(text).slice(0, 200);
    throw new ActionError(`${method} ${url} → HTTP ${res.status}${detail ? ` : ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`);
  }
  return data;
}

export function need(value, message) {
  if (!value) throw new ActionError(message);
  return value;
}

/** JSON saisi dans un champ texte (objet vide si vide). */
export function parseJson(text, label) {
  if (text === undefined || text === null || text === '') return {};
  if (typeof text === 'object') return text;
  try { return JSON.parse(text); } catch { throw new ActionError(`${label} : JSON invalide`); }
}
