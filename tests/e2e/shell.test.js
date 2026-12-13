// Étapes 1 à 3 : coquille, thème, audio, réglages, alphabet.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, launch } from './helpers.js';

let server;
before(async () => { server = await startServer(); });
after(() => server.close());

test('accueil, navigation et thème', async () => {
  const { browser, page, errors } = await launch();
  await page.goto(server.url);
  await page.waitForSelector('#next-step');
  assert.match(await page.textContent('h1'), /Приве́т/);
  assert.match(await page.textContent('#streak'), /0/);
  // Bascule de thème, persistée après rechargement.
  const before = await page.evaluate(() => document.documentElement.dataset.theme || 'auto');
  await page.click('#theme-toggle');
  const afterTheme = await page.evaluate(() => document.documentElement.dataset.theme);
  assert.ok(['light', 'dark'].includes(afterTheme) && afterTheme !== before);
  await page.reload();
  await page.waitForSelector('#next-step');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), afterTheme);
  assert.equal(await page.isHidden('#audio-banner'), true, 'pas de bandeau quand une voix russe existe');
  assert.deepEqual(errors, []);
  await browser.close();
});

test('alphabet : 33 lettres, fiche, audio du mot exemple (jamais la lettre seule)', async () => {
  const { browser, page, errors } = await launch();
  await page.goto(server.url + '#/alphabet');
  await page.waitForSelector('.letter-card');
  assert.equal(await page.locator('.letter-card').count(), 33);
  await page.click('.letter-card[data-letter="Ж"]');
  await page.waitForSelector('dialog.modal[open]');
  const txt = await page.textContent('dialog.modal');
  assert.match(txt, /журна́л/);
  assert.match(txt, /Manuscrit/);
  await page.click('dialog.modal .listen button:first-child');
  await page.click('dialog.modal .listen button:last-child');
  const spoken = await page.evaluate(() => window.__spoken);
  assert.equal(spoken[0].text, 'журнал', 'accent tonique retiré, mot exemple prononcé');
  assert.equal(spoken[0].voice, 'Google русский');
  assert.equal(spoken[0].rate, 0.95);
  assert.equal(spoken[1].rate, 0.6, 'mode lent');
  // Navigation suivante
  await page.click('dialog.modal .modal-foot .btn.primary');
  assert.match(await page.textContent('dialog.modal h2'), /З/);
  await page.keyboard.press('Escape');
  // Fiche consultée mémorisée
  const seen = await page.evaluate(() => JSON.parse(localStorage.getItem('russe3mois.progress')).seen);
  assert.ok(seen['L:Ж'] && seen['L:З']);
  // Sons difficiles
  await page.click('text=Sons difficiles');
  await page.waitForSelector('#son-y');
  assert.ok((await page.locator('.pair').count()) > 15);
  // La police manuscrite est bien chargée.
  assert.ok(await page.evaluate(() => document.fonts.check('40px "Marck Script"', 'Ж')));
  assert.deepEqual(errors, []);
  await browser.close();
});

test('sans voix russe : bandeau d’aide clair', async () => {
  const { browser, page } = await launch({ withVoice: false });
  await page.goto(server.url + '#/reglages');
  await page.waitForSelector('#audio-banner:not([hidden])');
  const b = await page.textContent('#audio-banner');
  assert.match(b, /Aucune voix russe/);
  assert.match(await page.textContent('#audio-status'), /Aucune voix russe/);
  await browser.close();
});

test('réglages : export puis import de la progression', async () => {
  const { browser, page, errors } = await launch();
  await page.goto(server.url + '#/reglages');
  await page.waitForSelector('#export-btn');
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('russe3mois.progress') || 'null');
  });
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#export-btn')]);
  const content = await (await import('node:fs/promises')).readFile(await download.path(), 'utf8');
  const exported = JSON.parse(content);
  assert.equal(exported.app, 'russe-3-mois');
  // Import d'un fichier modifié
  exported.cards = { 'L:Ы': { box: 3, due: '2030-01-01', seen: 4, correct: 3, wrong: 1, last: '2026-12-13' } };
  page.on('dialog', (d) => d.accept());
  await page.setInputFiles('#import-file', { name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(exported)) });
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('russe3mois.progress')).cards['L:Ы']);
  assert.deepEqual(errors, []);
  await browser.close();
});
