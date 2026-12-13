// Ce que l'interface déduit des données : intégration d'un tag, santé d'une intégration, libellés.
import { Cookie, Globe, House, ShoppingCart, Tag as TagIcon, type LucideIcon } from 'lucide-react';
import type { HudTone } from 'vibe-design';
import type { Catalog, FireStatus, HistoryEntry, Integration, IntegrationKey, Tag } from './api';

export type GroupKey = IntegrationKey | 'none';
export const GROUP: Record<GroupKey, { label: string; short: string; color: string; icon: LucideIcon }> = {
  move: { label: 'Move', short: 'Move', color: 'var(--c-move)', icon: Cookie },
  ha: { label: 'Home Assistant', short: 'Home Assistant', color: 'var(--c-ha)', icon: House },
  mealie: { label: 'Bonap (Mealie)', short: 'Bonap', color: 'var(--c-mealie)', icon: ShoppingCart },
  http: { label: 'Requêtes HTTP', short: 'HTTP', color: 'var(--c-http)', icon: Globe },
  none: { label: 'Sans action', short: 'Sans action', color: 'var(--c-none)', icon: TagIcon },
};
export const INTEGRATIONS: IntegrationKey[] = ['move', 'ha', 'mealie', 'http'];

/** Intégration d'un type d'action (une requête libre n'a pas d'intégration : « http »). */
export function integrationOf(type: string, catalog?: Catalog): IntegrationKey {
  const known = catalog?.actions.find((a) => a.type === type)?.integration;
  if (known === 'move' || known === 'ha' || known === 'mealie') return known;
  if (catalog) return 'http';
  const prefix = type.split('.')[0];
  return prefix === 'move' || prefix === 'ha' || prefix === 'mealie' ? prefix : 'http';
}

/** Famille d'un tag : celle de sa première action active (« none » sans action active). */
export function groupOf(tag: Tag, catalog?: Catalog): GroupKey {
  const a = tag.actions.find((x) => x.enabled !== false);
  return a ? integrationOf(a.type, catalog) : 'none';
}

export const STATUS_LABEL: Record<FireStatus, string> = {
  ok: 'OK', partial: 'En partie', error: 'Échec', skipped: 'Ignoré (anti-rebond)', disabled: 'Désactivé', empty: 'Vide',
};
export const STATUS_TONE: Record<FireStatus, HudTone> = { ok: 'good', partial: 'warn', error: 'bad', skipped: 'none', disabled: 'none', empty: 'warn' };
export const SOURCE_LABEL: Record<string, string> = { nfc: 'Scan', shortcut: 'Raccourci', test: 'Test' };

/** Un déclenchement qui a vraiment exécuté des actions (ni anti-rebond, ni tag désactivé, ni vide). */
export const ran = (h: HistoryEntry) => h.status === 'ok' || h.status === 'partial' || h.status === 'error';

/**
 * Santé d'une intégration : dernier appel réussi (scan ou test des réglages), erreur si le dernier appel a échoué.
 * `used` : au moins un tag actif s'en sert.
 */
export function health(i: Integration | undefined) {
  if (!i) return { tone: 'none' as HudTone, at: null, error: null, used: false, word: '…' };
  const used = i.tags.length > 0;
  const okAt = Math.max(i.lastOk ?? 0, i.lastTest?.ok ? i.lastTest.at : 0) || null;
  const errAt = Math.max(i.lastError?.at ?? 0, i.lastTest && !i.lastTest.ok ? i.lastTest.at : 0) || null;
  const errMsg = errAt && i.lastTest && !i.lastTest.ok && i.lastTest.at === errAt ? i.lastTest.message : i.lastError?.message ?? null;
  const error = errAt && errAt > (okAt ?? 0) ? errMsg : null;
  let tone: HudTone, word: string;
  if (!i.configured) { tone = used ? 'bad' : 'none'; word = 'Non configuré'; }
  else if (error) { tone = 'bad'; word = 'Erreur'; }
  else if (okAt) { tone = 'good'; word = 'Opérationnel'; }
  else { tone = used ? 'warn' : 'none'; word = 'Jamais appelé'; }
  return { tone, at: okAt, error, used, word };
}

export const DAY = 86_400_000;
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
