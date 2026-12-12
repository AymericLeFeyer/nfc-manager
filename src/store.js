// Persistance : un fichier JSON pour la configuration (réglages + tags), un autre pour l'historique des scans.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DATA_DIR = process.env.DATA_DIR || path.resolve('data');
const CONFIG = () => path.join(DATA_DIR, 'config.json');
const HISTORY = () => path.join(DATA_DIR, 'history.json');
const HISTORY_MAX = 500;

/** Réglages connus. `env` : variable d'environnement qui l'emporte si elle est définie. */
export const SETTINGS = {
  public_url: { env: 'PUBLIC_URL', label: 'Adresse de NFC Manager (écrite sur les tags)', secret: false },
  ha_url: { env: 'HA_URL', label: 'Home Assistant : adresse', secret: false },
  ha_token: { env: 'HA_TOKEN', label: 'Home Assistant : jeton longue durée', secret: true },
  move_url: { env: 'MOVE_URL', label: 'Move : adresse', secret: false },
  mealie_url: { env: 'MEALIE_URL', label: 'Mealie (Bonap) : adresse', secret: false },
  mealie_token: { env: 'MEALIE_TOKEN', label: 'Mealie (Bonap) : jeton API', secret: true },
};

const empty = () => ({ settings: {}, tags: [] });

let db = empty();
let history = [];

function writeAtomic(file, data) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, file);
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return fallback;
    throw e;
  }
}

export function load() {
  db = { ...empty(), ...readJson(CONFIG(), {}) };
  history = readJson(HISTORY(), []);
  return db;
}

export const save = () => writeAtomic(CONFIG(), db);
export const get = () => db;
export const newId = () => crypto.randomUUID().slice(0, 8);

// ── Réglages ───────────────────────────────────────────
/** Valeurs effectives (env > fichier), adresses sans « / » final. */
export function settings() {
  const out = {};
  for (const [k, def] of Object.entries(SETTINGS)) {
    let v = process.env[def.env] || db.settings[k] || '';
    if (k.endsWith('_url')) v = v.trim().replace(/\/+$/, '');
    out[k] = v;
  }
  return out;
}

const MASK = '••••••••';
export const isMasked = (v) => typeof v === 'string' && v.startsWith('••');

/** Réglages tels que l'interface les voit : secrets masqués, verrou si fixé par l'environnement. */
export function publicSettings() {
  const s = settings();
  return Object.entries(SETTINGS).map(([key, def]) => ({
    key,
    label: def.label,
    secret: def.secret,
    locked: Boolean(process.env[def.env]),
    env: def.env,
    value: def.secret ? (s[key] ? MASK : '') : s[key],
  }));
}

export function saveSettings(patch) {
  for (const [k, v] of Object.entries(patch || {})) {
    if (!(k in SETTINGS) || typeof v !== 'string' || isMasked(v)) continue;
    db.settings[k] = v.trim();
  }
  save();
}

// ── Historique ─────────────────────────────────────────
export function addHistory(entry) {
  history.unshift(entry);
  if (history.length > HISTORY_MAX) history.length = HISTORY_MAX;
  writeAtomic(HISTORY(), history);
}
export const getHistory = (tagId, limit = 100) =>
  (tagId ? history.filter((h) => h.tagId === tagId) : history).slice(0, limit);
