// État des intégrations (lecture seule), calculé à partir de l'historique des déclenchements et des derniers tests
// faits dans les réglages. Aucun secret n'en sort : seulement « configuré ou non », des dates et des messages.
import * as store from './store.js';
import { ACTION } from './actions/index.js';

const DAY = 86_400_000;

/** Intégrations affichées : les trois services configurables, plus les requêtes HTTP libres. */
export const KINDS = {
  move: { label: 'Move', configured: (s) => Boolean(s.move_url) },
  ha: { label: 'Home Assistant', configured: (s) => Boolean(s.ha_url && s.ha_token) },
  mealie: { label: 'Bonap (Mealie)', configured: (s) => Boolean(s.mealie_url && s.mealie_token) },
  http: { label: 'Requêtes HTTP', configured: () => true },
};

/** Intégration d'un type d'action (« http » pour une requête libre). */
export const integrationOf = (type) => ACTION[type]?.integration ?? 'http';

// derniers tests des réglages, en mémoire (perdus au redémarrage, l'historique prend le relais)
const tests = {};
export function noteTest(key, ok, message, at = Date.now()) {
  tests[key] = { at, ok, message };
}

export function status(now = Date.now()) {
  const settings = store.settings();
  const history = store.getHistory(undefined, 500);
  const tags = store.get().tags;
  const out = {};
  for (const [key, def] of Object.entries(KINDS)) {
    const tagIds = tags.filter((t) => t.actions.some((a) => a.enabled !== false && integrationOf(a.type) === key)).map((t) => t.id);
    let lastOk = null, lastError = null, calls30 = 0, ok30 = 0;
    for (const h of history) {
      for (const r of h.results || []) {
        if (integrationOf(r.type) !== key) continue;
        if (r.ok && !lastOk) lastOk = h.at;
        if (!r.ok && !lastError) lastError = { at: h.at, message: r.message, tag: h.tagName };
        if (now - h.at < 30 * DAY) { calls30++; if (r.ok) ok30++; }
      }
    }
    const lastTest = tests[key] || null;
    out[key] = { key, label: def.label, configured: def.configured(settings), tags: tagIds, lastOk, lastError, lastTest, calls30, ok30 };
  }
  return { now, integrations: out, historySize: history.length };
}
