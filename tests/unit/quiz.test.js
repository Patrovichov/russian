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

import { diffChars, similarity, numberToRussian } from '../../js/core/quiz.js';

test('diffChars : lettres justes, fausses, oubliées, en trop', () => {
  const st = (e, g) => diffChars(e, g).map((d) => d.status[0]).join('');
  assert.equal(st('кот', 'кот'), 'ooo');
  assert.equal(st('кот', 'кит'), 'owo');
  assert.equal(st('метро', 'мтро'), 'omooo');
  assert.equal([...st('сок', 'сокк')].sort().join(''), 'eooo', 'un к en trop (peu importe lequel)');
  assert.equal(st('сок', ''), 'mmm');
  assert.equal(similarity('привет', 'привет'), 1);
  assert.ok(similarity('меня зовут пьер', 'меня зовут пьеро') > 0.9);
});

test('nombres : composition de 0 à 100', () => {
  const base = [{ n: 1, ru: 'оди́н' }, { n: 2, ru: 'два' }, { n: 20, ru: 'два́дцать' }, { n: 40, ru: 'со́рок' }, { n: 100, ru: 'сто' }];
  assert.equal(numberToRussian(2, base), 'два');
  assert.equal(numberToRussian(21, base), 'два́дцать оди́н');
  assert.equal(numberToRussian(42, base), 'со́рок два');
  assert.equal(numberToRussian(100, base), 'сто');
  assert.throws(() => numberToRussian(33, base));
});
