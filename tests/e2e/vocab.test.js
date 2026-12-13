// Module 5 : vocabulaire par thèmes.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, launch } from './helpers.js';

let server;
before(async () => { server = await startServer(); });
after(() => server.close());

test('thèmes, liste, cartes mémoire et révision du jour', async () => {
  const { browser, page, errors } = await launch();
  await page.goto(server.url + '#/vocabulaire');
  await page.waitForSelector('[data-theme]');
  assert.equal(await page.locator('[data-theme]').count(), 8);
  await page.click('[data-theme="verbes"]');
  await page.waitForSelector('#start-cards');
  // Liste : accent tonique, formes verbales avec audio
  const txt = await page.textContent('.vocab-table');
  assert.match(txt, /говори́ть/);
  assert.match(txt, /говорю́/);
  await page.click('.vocab-table tr:first-child .forms-line .listen button:first-child');
  assert.equal(await page.evaluate(() => window.__spoken.at(-1).text), 'я говорю');
  // Cartes : une série de 10 cartes ; 8 « je savais », 2 « à revoir »
  await page.click('#start-cards');
  for (let i = 0; i < 10; i++) {
    await page.waitForSelector('#flip');
    await page.keyboard.press(' ');
    await page.waitForSelector('#grade-ok');
    await page.click(i < 8 ? '#grade-ok' : '#grade-again');
  }
  await page.waitForSelector('#score');
  assert.match(await page.textContent('#score'), /8 \/ 10/);
  // Retour aux thèmes : 10 mots dus aujourd'hui (boîte 1 = à revoir le jour même)
  await page.click('text=Thèmes');
  await page.waitForSelector('#review-due');
  assert.match(await page.textContent('main'), /10 mot\(s\) à revoir/);
  // Sens français → russe : la réponse est prononcée au retournement
  await page.goto(server.url + '#/vocabulaire/salutations');
  await page.waitForSelector('#start-cards');
  await page.click('text=Français → russe');
  const before = await page.evaluate(() => window.__spoken.length);
  await page.click('#start-cards');
  assert.ok(!/[а-я]/i.test(await page.textContent('#card-front')), 'face avant en français');
  await page.click('#flip');
  await page.waitForFunction((n) => window.__spoken.length > n, before);
  assert.deepEqual(errors, []);
  await browser.close();
});

test('nombres à l’oreille : 10 nombres dont des composés', async () => {
  const { browser, page, errors } = await launch();
  await page.goto(server.url + '#/vocabulaire/nombres');
  await page.click('#start-numbers');
  const ru2n = await page.evaluate(async () => {
    const d = await (await fetch('data/vocab/nombres.json')).json();
    return Object.fromEntries(d.words.map((w) => [w.ru.replace(/́/g, ''), w.n]));
  });
  let composed = 0;
  for (let i = 0; i < 10; i++) {
    await page.waitForFunction((n) => window.__spoken.length > n, i);
    const said = await page.evaluate(() => window.__spoken.at(-1).text);
    const n = said.split(' ').reduce((s, w) => s + ru2n[w], 0);
    if (said.includes(' ')) composed++;
    await page.fill('#number-input', String(n));
    await page.keyboard.press('Enter');
    await page.waitForSelector('.feedback.ok');
    await page.click('#next-q');
  }
  assert.match(await page.textContent('#score'), /10 \/ 10/);
  assert.ok(composed >= 1, 'au moins un nombre composé (21-99)');
  assert.deepEqual(errors, []);
  await browser.close();
});
