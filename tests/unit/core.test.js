// Tests unitaires des modules « purs » (aucun navigateur nécessaire).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, daysBetween } from '../../js/core/dates.js';
import { stripStress, normalizeAnswer, hasRequiredStress, transliterate, normalizeFrench } from '../../js/core/text.js';
import { review, isDue, pickSession, boxStats, newCard } from '../../js/core/srs.js';
import {
  defaultState, migrate, loadState, saveState, exportJSON, importJSON,
  recordAnswer, computeStreak, createStore, STORAGE_KEY,
} from '../../js/core/storage.js';

/** Faux localStorage en mémoire. */
function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}

test('dates : ajout de jours et passage de mois / année', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(daysBetween('2026-12-13', '2027-03-13'), 90);
});

test('texte : accent tonique et normalisation', () => {
  assert.equal(stripStress('рестора́н'), 'ресторан');
  assert.equal(normalizeAnswer('  Ёлка! '), 'елка');
  assert.equal(normalizeAnswer('Рестора́н'), 'ресторан');
  assert.equal(normalizeFrench('Café  crème'), 'cafe creme');
  assert.ok(hasRequiredStress('рестора́н'));
  assert.ok(hasRequiredStress('банк')); // monosyllabe
  assert.ok(hasRequiredStress('ёлка')); // ё = toujours accentué
  assert.ok(!hasRequiredStress('ресторан'));
  assert.ok(hasRequiredStress('Санкт-Петербу́рг'));
  assert.ok(!hasRequiredStress('Приятно познако́миться'));
});

test('texte : transcription latine', () => {
  assert.equal(transliterate('рестора́н'), 'réstorAn');
  assert.equal(transliterate('борщ'), 'bOrchtch');
  assert.equal(transliterate('ёлка'), 'IOlka');
  assert.equal(transliterate('чай'), 'tchAï');
  assert.equal(transliterate('Москва́'), 'MoskvA');
  assert.equal(transliterate('е́сли'), 'IÉsli');
  assert.equal(transliterate('день'), "dÉn'");
});

test('SRS : montée et retour en boîte 1', () => {
  let c = review(undefined, true, '2026-12-13');
  assert.equal(c.box, 1);
  assert.equal(c.due, '2026-12-13');
  c = review(c, true, '2026-12-13');
  assert.equal(c.box, 2);
  assert.equal(c.due, '2026-12-14');
  c = review(c, true, '2026-12-14');
  assert.equal(c.box, 3);
  assert.equal(c.due, '2026-12-17');
  c = review(review(c, true, '2026-12-17'), true, '2026-12-24');
  assert.equal(c.box, 5);
  c = review(c, true, '2027-01-07');
  assert.equal(c.box, 5, 'on ne dépasse pas la boîte 5');
  c = review(c, false, '2027-01-21');
  assert.equal(c.box, 1);
  assert.equal(c.wrong, 1);
  assert.ok(isDue(c, '2027-01-21'));
  assert.ok(!isDue(newCard(), '2027-01-21'));
});

test('SRS : la séance prend d’abord les éléments dus, puis des nouveaux', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
  const cards = {
    a: { box: 3, due: '2026-12-20' }, // pas dû
    b: { box: 1, due: '2026-12-10' }, // dû
    c: { box: 4, due: '2026-12-12' }, // dû
  };
  const s = pickSession(ids, cards, { size: 4, maxNew: 2, today: '2026-12-13', random: () => 0 });
  assert.deepEqual(s.slice(0, 2), ['b', 'c']);
  assert.deepEqual(s.slice(2), ['d', 'e']);
  const all = pickSession(ids, cards, { size: 10, today: '2026-12-13' });
  assert.equal(new Set(all).size, 6, 'pas de doublon, tout est pris');
  // Beaucoup de révisions : on garde quand même des places pour du nouveau.
  const many = Object.fromEntries(ids.slice(0, 4).map((id) => [id, { box: 1, due: '2026-12-01' }]));
  const s2 = pickSession(ids, many, { size: 4, maxNew: 5, reserveNew: 2, today: '2026-12-13' });
  assert.deepEqual(s2, ['a', 'b', 'e', 'f']);
  const st = boxStats(ids, cards);
  assert.equal(st.new, 3);
  assert.equal(st.learned, 1);
});

test('stockage : sauvegarde, rechargement, export / import', () => {
  const mem = memoryStorage();
  let s = defaultState('2026-12-13');
  s = recordAnswer(s, 'L:Ж', true, '2026-12-13');
  saveState(s, mem);
  const back = loadState(mem);
  assert.equal(back.cards['L:Ж'].box, 1);
  assert.equal(back.history['2026-12-13'].answers, 1);
  const again = importJSON(exportJSON(back));
  assert.deepEqual(again, back);
  assert.throws(() => importJSON('pas du json'), /JSON valide/);
  assert.throws(() => importJSON('{"app":"autre"}'), /ne vient pas/);
  assert.throws(() => importJSON('[1,2]'), /invalide/);
  // Complète un vieux fichier incomplet.
  const m = migrate({ cards: { x: { box: 2 } } });
  assert.equal(m.settings.theme, 'auto');
  assert.equal(m.cards.x.box, 2);
});

test('stockage : données corrompues → état neuf', () => {
  const mem = memoryStorage();
  mem.setItem(STORAGE_KEY, '{oups');
  assert.deepEqual(Object.keys(loadState(mem).cards), []);
});

test('série de jours (streak)', () => {
  const h = {
    '2026-12-10': { answers: 3 },
    '2026-12-11': { answers: 1 },
    '2026-12-12': { answers: 5 },
  };
  assert.equal(computeStreak(h, '2026-12-12'), 3);
  assert.equal(computeStreak(h, '2026-12-13'), 3, 'pas encore travaillé aujourd’hui : la série tient');
  assert.equal(computeStreak(h, '2026-12-14'), 0, 'un jour manqué : série cassée');
});

test('store : sauvegarde automatique et abonnés', () => {
  const mem = memoryStorage();
  const store = createStore(mem);
  let calls = 0;
  store.subscribe(() => calls++);
  store.update((s) => ({ ...s, settings: { ...s.settings, theme: 'dark' } }));
  assert.equal(calls, 1);
  assert.equal(JSON.parse(mem.getItem(STORAGE_KEY)).settings.theme, 'dark');
});
