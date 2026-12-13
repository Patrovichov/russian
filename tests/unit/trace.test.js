import { test } from 'node:test';
import assert from 'node:assert/strict';
import { traceScore } from '../../js/core/trace.js';

test('tracé : score selon couverture et précision', () => {
  const m = (s) => Uint8Array.from(s, Number);
  const model = m('0011110000');
  const zone = m('0111111000');
  // Tracé parfait
  assert.equal(traceScore({ model, modelZone: zone, ink: model, inkFat: zone }).stars, 3);
  // Tracé à côté
  const off = m('0000000011');
  const r = traceScore({ model, modelZone: zone, ink: off, inkFat: off });
  assert.equal(r.precision, 0);
  assert.equal(r.stars, 0);
  // Rien tracé
  assert.equal(traceScore({ model, modelZone: zone, ink: m('0000000000'), inkFat: m('0000000000') }).score, 0);
});
