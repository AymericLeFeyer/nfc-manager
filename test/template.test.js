import { test } from 'node:test';
import assert from 'node:assert/strict';
import { context, render, renderDeep, localParts } from '../src/template.js';

test('heure locale dans le fuseau demandé', () => {
  const ms = Date.UTC(2026, 11, 12, 22, 30); // 23:30 à Paris
  assert.deepEqual({ ...localParts(ms, 'Europe/Paris'), weekday: undefined }, { date: '2026-12-12', time: '23:30', seconds: '00', weekday: undefined });
});

test('variables remplacées, inconnues laissées', () => {
  const ctx = context({ id: 'chips', name: 'Tiroir' }, Date.UTC(2026, 0, 2, 8, 5));
  assert.equal(render('{{tag.name}} {{ time }} {{nope}}', ctx), 'Tiroir 09:05 {{nope}}');
  assert.deepEqual(renderDeep({ a: ['{{tag.id}}'], n: 3 }, ctx), { a: ['chips'], n: 3 });
});
