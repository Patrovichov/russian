// Module 3 : lecture de mots internationaux.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startServer, launch } from './helpers.js';

const { words } = JSON.parse(readFileSync(new URL('../../data/words-international.json', import.meta.url)));
let server;
before(async () => { server = await startServer(); });
after(() => server.close());

test('niveau 1 (QCM) : 8 mots, audio, SRS', async () => {
  const { browser, page, errors } = await launch();
  await page.goto(server.url + '#/lecture');
  await page.waitForSelector('[data-level="1"]');
  assert.match(await page.textContent('[data-level="1"]'), /recommandé/);
  await page.click('[data-level="1"] .btn.primary');
  for (let i = 0; i < 8; i++) {
    const ru = (await page.textContent('#reading-word')).trim();
    const w = words.find((x) => x.ru === ru);
    assert.ok(w && w.level === 1, `mot de niveau 1 : ${ru}`);
    await page.click(`.option[data-value="${w.fr}"]`);
    await page.waitForSelector('.feedback.ok');
    await page.click('#next-q');
  }
  await page.waitForSelector('#score');
  assert.match(await page.textContent('#score'), /8 \/ 8/);
  const spoken = await page.evaluate(() => window.__spoken.map((s) => s.text));
  assert.equal(spoken.length, 8, 'chaque mot est prononcé après la réponse');
  assert.ok(!spoken.some((t) => t.includes('́')));
  assert.deepEqual(errors, []);
  await browser.close();
});

test('niveau 3 (réponse libre) : tolérance et « je ne sais pas »', async () => {
  const { browser, page, errors } = await launch();
  await page.goto(server.url + '#/lecture');
  await page.click('[data-level="3"] .btn.primary');
  // 1er mot : réponse juste avec une faute de frappe si le mot est assez long
  let ru = (await page.textContent('#reading-word')).trim();
  let w = words.find((x) => x.ru === ru);
  const typo = w.fr.length >= 5 ? w.fr.slice(0, -1) : w.fr;
  await page.fill('#answer', typo);
  await page.press('#answer', 'Enter');
  await page.waitForSelector('.feedback.ok');
  await page.click('#next-q');
  // 2e mot : « je ne sais pas »
  await page.click('text=Je ne sais pas');
  await page.waitForSelector('.feedback.ko');
  await page.click('#next-q');
  // 3e mot : réponse fausse
  await page.fill('#answer', 'xyzxyz');
  await page.click('button[type=submit]');
  await page.waitForSelector('.feedback.ko');
  const p = await page.evaluate(() => JSON.parse(localStorage.getItem('russe3mois.progress')));
  const cards = Object.entries(p.cards);
  assert.equal(cards.length, 3);
  assert.equal(cards.filter(([, c]) => c.wrong).length, 2);
  // Transcription masquable
  await page.click('text=✕ Quitter');
  await page.click('[data-level="2"] >> text=Voir la liste');
  const visible = await page.locator('.translit-wrap:not([hidden])').count();
  await page.click('#toggle-translit');
  assert.equal(await page.locator('.translit-wrap:not([hidden])').count(), visible ? 0 : await page.locator('.translit-wrap').count());
  assert.deepEqual(errors, []);
  await browser.close();
});
