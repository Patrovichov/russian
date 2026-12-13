import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildOptions, maskLetter } from '../../js/core/quiz.js';

test('quiz : choix avec bonne réponse, confusions prioritaires, sans doublon', () => {
  const pool = ['А', 'Б', 'В', 'Г', 'Д', 'Е', 'Ж'];
  for (let i = 0; i < 50; i++) {
    const o = buildOptions('В', pool, ['Б'], 4);
    assert.equal(o.length, 4);
    assert.equal(new Set(o).size, 4);
    assert.ok(o.includes('В') && o.includes('Б'));
  }
  assert.equal(buildOptions('А', ['А', 'Б'], [], 4).length, 2, 'pool trop petit : pas de plantage');
});

test('quiz : masque une lettre (et son accent)', () => {
  assert.deepEqual(maskLetter('окно́', 'о'), { before: '', after: 'кно́' });
  assert.deepEqual(maskLetter('окно́', 'н'), { before: 'ок', after: 'о́' });
  assert.deepEqual(maskLetter('вода́', 'а'), { before: 'вод', after: '' });
  assert.equal(maskLetter('кот', 'ж'), null);
});

import { matchAnswer, levenshtein } from '../../js/core/quiz.js';
import { normalizeFrench, normalizeAnswer } from '../../js/core/text.js';

test('réponse libre : tolérance aux fautes et parenthèses facultatives', () => {
  assert.equal(levenshtein('chat', 'chats'), 1);
  assert.equal(matchAnswer('Restaurant', ['restaurant'], normalizeFrench), 'exact');
  assert.equal(matchAnswer('restorant', ['restaurant'], normalizeFrench), 'close');
  assert.equal(matchAnswer('carte', ['carte (géographique)'], normalizeFrench), 'exact');
  assert.equal(matchAnswer('telephone', ['téléphone'], normalizeFrench), 'exact');
  assert.equal(matchAnswer('bus', ['autobus', 'bus'], normalizeFrench), 'exact');
  assert.equal(matchAnswer('rat', ['parc'], normalizeFrench), false, 'mots courts : pas de tolérance');
  assert.equal(matchAnswer('', ['parc'], normalizeFrench), false);
  // Dictée en cyrillique : ё = е, accents ignorés
  assert.equal(matchAnswer('елка', ['ёлка'], normalizeAnswer), 'exact');
});
