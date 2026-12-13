// Module 7 : grammaire minimale (fiches + exercices).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startServer, launch } from './helpers.js';

const { lessons } = JSON.parse(readFileSync(new URL('../../data/grammar.json', import.meta.url)));
let server;
before(async () => { server = await startServer(); });
after(() => server.close());

test('index, fiche, exercices parfaits puis score enregistré', async () => {
  const { browser, page, errors } = await launch();
  await page.goto(server.url + '#/grammaire');
  await page.waitForSelector('[data-lesson]');
  assert.equal(await page.locator('[data-lesson]').count(), lessons.length);
  assert.match(await page.textContent(`[data-lesson="${lessons[0].id}"]`), /recommandé/);

  const l = lessons.find((x) => x.id === 'genres');
  await page.click('[data-lesson="genres"]');
  await page.waitForSelector('#start-exercises');
  assert.ok(await page.locator('table.simple').count(), 'tableau affiché');
  await page.click('.pair .listen button >> nth=0');
  await page.click('#start-exercises');
  for (let i = 0; i < l.exercises.length; i++) {
    const sentence = (await page.textContent('.gram-sentence')).trim();
    const ex = l.exercises.find((x) => x.ru.replace('___', '').trim() === sentence.replace('___', '').trim());
    assert.ok(ex, `exercice reconnu : ${sentence}`);
    await page.click(`.option[data-value="${ex.answer}"]`);
    await page.waitForSelector('.feedback.ok');
    assert.equal((await page.textContent('.gram-sentence .gap')).trim(), ex.answer);
    await page.keyboard.press('Enter');
  }
  await page.waitForSelector('#grammar-score');
  assert.match(await page.textContent('#grammar-score'), /100 %/);
  const p = await page.evaluate(() => JSON.parse(localStorage.getItem('russe3mois.progress')));
  assert.equal(p.seen['G:genres'], 100);
  assert.equal(Object.keys(p.cards).filter((k) => k.startsWith('G:genres#')).length, l.exercises.length);
  const spoken = await page.evaluate(() => window.__spoken.map((s) => s.text));
  assert.ok(spoken.includes('мой брат'), 'la phrase complétée est lue');
  await page.click('text=Fiche suivante');
  await page.waitForSelector('h1:has-text("Dire son âge")');
  assert.deepEqual(errors, []);
  await browser.close();
});

test('erreur : correction, raccourcis clavier, score partiel', async () => {
  const { browser, page, errors } = await launch({ viewport: { width: 390, height: 800 } });
  const l = lessons.find((x) => x.id === 'etre');
  await page.goto(server.url + '#/grammaire/etre');
  await page.click('#start-exercises');
  // 1re question : mauvaise réponse
  const fr = (await page.textContent('.gram-fr')).replace(/[«»\s]/g, '');
  const ex = l.exercises.find((x) => x.fr.replace(/\s/g, '') === fr);
  const wrong = ex.options.find((o) => o !== ex.answer);
  await page.click(`.option[data-value="${wrong}"]`);
  await page.waitForSelector('.feedback.ko');
  assert.equal(await page.locator('.option.correct').getAttribute('data-value'), ex.answer);
  await page.click('#next-q');
  // Les autres : touche 1-3 au hasard (on se contente de répondre)
  for (let i = 1; i < l.exercises.length; i++) {
    await page.keyboard.press('1');
    await page.waitForSelector('.feedback.ok, .feedback.ko');
    await page.click('#next-q');
  }
  await page.waitForSelector('#grammar-score');
  const p = await page.evaluate(() => JSON.parse(localStorage.getItem('russe3mois.progress')));
  assert.ok(p.seen['G:etre'] < 100);
  assert.ok(await page.locator('text=À retenir').count());
  assert.deepEqual(errors, []);
  await browser.close();
});
