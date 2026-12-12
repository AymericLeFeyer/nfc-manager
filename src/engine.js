// Exécution d'un tag : ses actions, l'une après l'autre ; une action en échec n'empêche pas les suivantes.
import * as store from './store.js';
import { ACTION } from './actions/index.js';
import { context, renderDeep } from './template.js';

const DEFAULT_COOLDOWN = 10; // s : un deuxième scan rapproché (ou un rechargement de page) ne refait rien
const lastFire = new Map();

export const SLUG = /^[a-z0-9][a-z0-9-]{0,39}$/;

/** Valide et normalise un tag reçu de l'API. */
export function normalizeTag(input, existing) {
  const errors = [];
  const t = { ...(existing || {}), ...input };
  t.id = String(t.id || '').trim().toLowerCase();
  if (!SLUG.test(t.id)) errors.push('Identifiant invalide : minuscules, chiffres et tirets, 40 caractères max');
  t.name = String(t.name || '').trim();
  if (!t.name) errors.push('Nom requis');
  t.emoji = String(t.emoji || '🏷️').trim().slice(0, 8);
  t.description = String(t.description || '').trim().slice(0, 500);
  t.location = String(t.location || '').trim().slice(0, 100);
  t.enabled = t.enabled !== false;
  t.cooldown = Number.isFinite(Number(t.cooldown)) ? Math.max(0, Math.min(3600, Number(t.cooldown))) : DEFAULT_COOLDOWN;
  t.actions = (Array.isArray(t.actions) ? t.actions : []).map((a, i) => {
    const def = ACTION[a?.type];
    if (!def) { errors.push(`Action ${i + 1} : type inconnu « ${a?.type} »`); return a; }
    const params = {};
    for (const f of def.fields) {
      let v = a.params?.[f.key];
      if (v === undefined || v === '') v = f.default ?? '';
      if (f.required && (v === '' || v === undefined)) errors.push(`Action ${i + 1} (${def.label}) : « ${f.label} » requis`);
      if (f.type === 'json' && typeof v === 'string' && v.trim()) {
        try { JSON.parse(v); } catch { errors.push(`Action ${i + 1} (${def.label}) : « ${f.label} » n'est pas du JSON valide`); }
      }
      if (f.type === 'select' && v && !f.options.some(([k]) => k === v)) errors.push(`Action ${i + 1} (${def.label}) : « ${f.label} » invalide`);
      if (f.type === 'checkbox') v = v === true || v === 'true';
      params[f.key] = v;
    }
    return { id: a.id || store.newId(), type: a.type, enabled: a.enabled !== false, params };
  });
  t.createdAt = t.createdAt || Date.now();
  t.updatedAt = Date.now();
  t.scanCount = t.scanCount || 0;
  return { tag: t, errors };
}

export function summarize(action) {
  const def = ACTION[action.type];
  return def ? def.summary(action.params || {}) : action.type;
}

/**
 * Déclenche un tag. source : 'nfc' (page /t/:id), 'shortcut' (appel API direct), 'test' (bouton de l'interface).
 * Le délai anti-rebond ne s'applique pas aux tests.
 */
export async function fire(tag, { source = 'nfc', now = Date.now() } = {}) {
  const entry = { id: store.newId(), tagId: tag.id, tagName: tag.name, emoji: tag.emoji, source, at: now, results: [] };

  if (!tag.enabled) {
    entry.status = 'disabled';
    entry.message = 'Tag désactivé';
  } else if (source !== 'test' && now - (lastFire.get(tag.id) || 0) < tag.cooldown * 1000) {
    entry.status = 'skipped';
    entry.message = `Déjà déclenché il y a moins de ${tag.cooldown} s`;
  } else {
    lastFire.set(tag.id, now);
    const settings = store.settings();
    const ctx = context(tag, now);
    for (const a of tag.actions.filter((x) => x.enabled !== false)) {
      const def = ACTION[a.type];
      const started = Date.now();
      const r = { actionId: a.id, type: a.type, icon: def?.icon, summary: summarize(a) };
      try {
        if (!def) throw new Error(`Type d'action inconnu : ${a.type}`);
        r.message = await def.run(renderDeep(a.params || {}, ctx), { settings, ctx, tag });
        r.ok = true;
      } catch (e) {
        r.ok = false;
        r.message = e.message;
      }
      r.ms = Date.now() - started;
      entry.results.push(r);
    }
    const ok = entry.results.filter((r) => r.ok).length;
    entry.status = !entry.results.length ? 'empty' : ok === entry.results.length ? 'ok' : ok ? 'partial' : 'error';
    if (!entry.results.length) entry.message = 'Aucune action configurée';
    // le compteur ne bouge pas pour un test
    const stored = store.get().tags.find((t) => t.id === tag.id);
    if (stored && source !== 'test') {
      stored.scanCount = (stored.scanCount || 0) + 1;
      stored.lastScanAt = now;
      store.save();
    }
  }
  store.addHistory(entry);
  return entry;
}

/** Pour les tests. */
export const resetCooldowns = () => lastFire.clear();
