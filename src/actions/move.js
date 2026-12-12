// Move : enregistre un encas ou une boisson (POST /api/intakes). Les kcal/caféine sont estimées par Move.
import { request, need } from './http-util.js';

// Même liste que Move (shared/food.ts) ; Move refuse un type qu'il ne connaît pas.
export const INTAKE_KINDS = [
  ['salty', 'Encas salé'],
  ['sweet', 'Encas sucré'],
  ['holy_energy', 'Holy Energy'],
  ['holy_hydration', 'Holy Hydration'],
  ['cola', 'Cola'],
  ['cola_zero', 'Cola zéro'],
  ['soda', 'Soda sucré'],
];
const SIZES = [['small', 'Petit'], ['normal', 'Normal'], ['large', 'Grand']];
const label = (list, k) => list.find(([key]) => key === k)?.[1] ?? k;

export default {
  type: 'move.intake',
  label: 'Move : encas / boisson',
  icon: '🍟',
  integration: 'move',
  fields: [
    { key: 'kind', label: 'Type', type: 'select', options: INTAKE_KINDS, default: 'salty' },
    { key: 'size', label: 'Taille', type: 'select', options: SIZES, default: 'normal' },
    { key: 'note', label: 'Note', type: 'text', placeholder: 'ex. chips du tiroir' },
  ],
  summary: (p) => `${label(INTAKE_KINDS, p.kind)} (${label(SIZES, p.size || 'normal').toLowerCase()})${p.note ? ` · ${p.note}` : ''}`,
  async run(p, { settings, ctx }) {
    const base = need(settings.move_url, 'Adresse de Move non configurée');
    const r = await request(`${base}/api/intakes`, {
      method: 'POST',
      body: { date: ctx.date, time: ctx.time, kind: p.kind || 'salty', size: p.size || 'normal', note: p.note || '' },
    });
    return `${label(INTAKE_KINDS, r?.kind ?? p.kind)} enregistré dans Move à ${r?.time ?? ctx.time}${r?.kcal != null ? ` (~${r.kcal} kcal)` : ''}`;
  },
  async test(settings) {
    const base = need(settings.move_url, 'Adresse de Move non configurée');
    await request(`${base}/api/status`);
    return 'Move répond';
  },
};
