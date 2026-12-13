// Priorité aux MP3 pré-générés, repli sur la synthèse vocale.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, launch } from './helpers.js';

let server;
before(async () => { server = await startServer(); });
after(() => server.close());

test('MP3 utilisé en priorité, même sans voix russe installée', async () => {
  const { browser, context, page, errors } = await launch({ withVoice: false });
  // Faux lecteur audio : enregistre les fichiers joués.
  await context.addInitScript(() => {
    window.__played = [];
    window.Audio = class {
      constructor(src) { this.src = src; }
      play() {
        window.__played.push({ src: this.src, rate: this.playbackRate });
        if (this.src.includes('casse')) { setTimeout(() => this.onerror && this.onerror(), 5); return Promise.resolve(); }
        setTimeout(() => this.onended && this.onended(), 5);
        return Promise.resolve();
      }
      pause() {}
    };
  });
  await page.route('**/audio/manifest.json', (r) => r.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ files: { 'журнал': 'abc.mp3', 'зонтик': 'casse.mp3' } }),
  }));
  await page.goto(server.url + '#/alphabet');
  await page.waitForSelector('.letter-card');
  // Il y a des MP3 mais pas de voix : le bandeau le dit.
  await page.waitForSelector('#audio-banner:not([hidden])');
  assert.match(await page.textContent('#audio-banner'), /2 enregistrements MP3/);
  await page.click('.letter-card[data-letter="Ж"]');
  await page.click('dialog.modal .listen button:last-child'); // lent
  await page.waitForFunction(() => window.__played.length === 1);
  const played = await page.evaluate(() => window.__played[0]);
  assert.equal(played.src, 'audio/abc.mp3');
  assert.equal(played.rate, 0.7);
  assert.equal((await page.evaluate(() => window.__spoken)).length, 0, 'pas de synthèse quand le MP3 existe');
  assert.deepEqual(errors, []);
  await browser.close();
});
