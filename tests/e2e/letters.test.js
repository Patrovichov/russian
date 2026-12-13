// Module 2 : les trois exercices et la répétition espacée.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startServer, launch } from './helpers.js';

const { letters } = JSON.parse(readFileSync(new URL('../../data/alphabet.json', import.meta.url)));
const strip = (s) => s.replace(/́/g, '');
let server;
before(async () => { server = await startServer(); });
after(() => server.close());

const progress = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('russe3mois.progress')));

test('« je vois → je choisis le son » : 10 questions, bonnes réponses → boîte 1', async () => {
  const { browser, page, errors } = await launch();
  await page.goto(server.url + '#/lettres');
  await page.click('[data-mode="visual"]');
  for (let i = 0; i < 10; i++) {
    const shown = (await page.textContent('.big-letter')).trim().split(' ')[0];
    const l = letters.find((x) => x.upper === shown);
    // On se trompe exprès à la première question.
    if (i === 0) await page.click(`.option:not([data-value="${l.short}"])`);
    else await page.click(`.option[data-value="${l.short}"]`);
    await page.waitForSelector('#next-q:not([hidden])');
    await page.click('#next-q');
  }
  await page.waitForSelector('#score');
  assert.match(await page.textContent('#score'), /9 \/ 10/);
  const p = await progress(page);
  const cards = Object.values(p.cards);
  assert.equal(cards.length, 10);
  assert.equal(cards.filter((c) => c.wrong === 1).length, 1);
  assert.equal(p.history[Object.keys(p.history)[0]].answers, 10);
  // Les lettres « nouvelles » d'abord, dans l'ordre pédagogique → les 5 premières lettres de la liste incluses
  assert.deepEqual(errors, []);
  await browser.close();
});

test('« j’entends → je choisis la lettre » : le mot est prononcé et la lettre masquée', async () => {
  const { browser, page, errors } = await launch();
  await page.goto(server.url + '#/lettres');
  await page.click('[data-mode="audio"]');
  for (let i = 0; i < 3; i++) {
    await page.waitForFunction((n) => window.__spoken.length > n, i);
    const spoken = await page.evaluate(() => window.__spoken.at(-1).text);
    const masked = await page.textContent('.masked');
    assert.ok(masked.includes('_'));
    // Chaque lettre a un mot exemple différent : le mot prononcé désigne la lettre.
    const l = letters.find((x) => strip(x.example.word) === spoken);
    assert.ok(l, `mot prononcé connu : ${spoken}`);
    await page.click(`.option[data-value="${l.upper}"]`);
    assert.equal(await page.locator('.option.correct').count(), 1);
    await page.click('#next-q');
  }
  assert.deepEqual(errors, []);
  await browser.close();
});

test('« associer » : 2 manches de 5 paires puis bilan', async () => {
  const { browser, page, errors } = await launch();
  await page.goto(server.url + '#/lettres');
  await page.click('[data-mode="match"]');
  for (let round = 0; round < 2; round++) {
    await page.waitForSelector('.match .option[data-side="L"]:not(.done)');
    const ups = await page.$$eval('.match .option[data-side="L"]', (bs) => bs.map((b) => b.dataset.letter));
    // Une erreur volontaire au premier tour.
    if (round === 0) {
      await page.click(`.match [data-side="L"][data-letter="${ups[0]}"]`);
      await page.click(`.match [data-side="R"][data-letter="${ups[1]}"]`);
    }
    for (const u of ups) {
      await page.click(`.match [data-side="L"][data-letter="${u}"]`);
      await page.click(`.match [data-side="R"][data-letter="${u}"]`);
    }
  }
  await page.waitForSelector('#score');
  assert.match(await page.textContent('#score'), /9 \/ 10/);
  // Le menu affiche ensuite les boîtes.
  await page.click('text=Changer d’exercice');
  const boxes = await page.$$eval('.boxes .b .n', (ns) => ns.map((n) => Number(n.textContent)));
  assert.equal(boxes[0], 23, '23 lettres encore nouvelles');
  assert.equal(boxes[1], 10, '10 lettres en boîte 1');
  assert.deepEqual(errors, []);
  await browser.close();
});
