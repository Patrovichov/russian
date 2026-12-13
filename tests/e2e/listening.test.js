// Module 8 : mode écoute (lecture continue, vitesse, questions).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startServer, launch } from './helpers.js';

const { texts } = JSON.parse(readFileSync(new URL('../../data/listening.json', import.meta.url)));
let server;
before(async () => { server = await startServer(); });
after(() => server.close());

test('index et lecture continue à vitesse réglable', async () => {
  const { browser, page, errors } = await launch();
  await page.goto(server.url + '#/ecoute');
  await page.waitForSelector('[data-text]');
  assert.equal(await page.locator('[data-text]').count(), texts.length);
  await page.click(`[data-text="${texts[0].id}"]`);
  await page.waitForSelector('#play-all');
  // Texte caché au départ
  assert.ok(await page.locator('.sentences.hide-ru.hide-fr').count());
  // Vitesse 0,6×
  await page.fill('#rate', '0.6');
  await page.dispatchEvent('#rate', 'input');
  assert.match(await page.textContent('#rate-value'), /0,6×/);
  await page.click('#play-all');
  await page.waitForFunction((n) => window.__spoken.length >= n, texts[0].sentences.length, { timeout: 15000 });
  await page.waitForSelector('#play-all:not([hidden])');
  const spoken = await page.evaluate(() => window.__spoken);
  assert.deepEqual(spoken.map((s) => s.text), texts[0].sentences.map((s) => s.ru.replace(/́/g, '')));
  assert.ok(spoken.every((s) => Math.abs(s.rate - 0.95 * 0.6) < 0.01), 'vitesse appliquée');
  // Une phrase seule
  await page.click('.sentence[data-index="2"] .play-one');
  await page.waitForFunction((n) => window.__spoken.length > n, spoken.length);
  // Le réglage de vitesse est mémorisé
  const p = await page.evaluate(() => JSON.parse(localStorage.getItem('russe3mois.progress')));
  assert.equal(p.settings.listenRate, 0.6);
  // Afficher le texte
  await page.click('#toggle-text');
  assert.equal(await page.locator('.sentences.hide-ru').count(), 0);
  assert.deepEqual(errors, []);
  await browser.close();
});

test('questions : score enregistré, révélation du texte', async () => {
  const { browser, page, errors } = await launch({ viewport: { width: 390, height: 800 } });
  const t = texts[0];
  await page.goto(server.url + `#/ecoute/${t.id}`);
  await page.waitForSelector('.question');
  for (const [n, q] of t.questions.entries()) {
    const value = n === 0 ? q.options.find((o) => o !== q.answer) : q.answer;
    await page.click(`.question[data-q="${n}"] .option[data-value="${value}"]`);
  }
  await page.waitForSelector('#listening-result.ok');
  const pct = Math.round((100 * (t.questions.length - 1)) / t.questions.length);
  assert.match(await page.textContent('#listening-result'), new RegExp(`${pct} %`));
  const p = await page.evaluate(() => JSON.parse(localStorage.getItem('russe3mois.progress')));
  assert.equal(p.seen[`E:${t.id}`], pct);
  assert.equal(Object.keys(p.cards).filter((k) => k.startsWith(`E:${t.id}#`)).length, t.questions.length);
  await page.click('text=Voir le texte et la traduction');
  assert.equal(await page.locator('.sentences.hide-ru, .sentences.hide-fr').count(), 0);
  await page.click('text=Texte suivant');
  await page.waitForSelector(`h1:has-text("${texts[1].title}")`);
  assert.deepEqual(errors, []);
  await browser.close();
});
