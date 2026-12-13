// Module 6 : phrases, « répète après moi » et dialogues.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, launch } from './helpers.js';

let server;
before(async () => { server = await startServer(); });
after(() => server.close());

/** Fausse reconnaissance vocale : renvoie window.__heard (ou une erreur « no-speech »). */
const fakeRecognition = () => {
  window.__heard = null;
  window.SpeechRecognition = window.webkitSpeechRecognition = class {
    start() {
      setTimeout(() => {
        if (window.__heard === null) { this.onerror?.({ error: 'no-speech' }); return; }
        const alt = { transcript: window.__heard };
        this.onresult?.({ results: [[alt]] });
      }, 20);
    }
    stop() {}
  };
};

test('présentation : écoute, traduction masquable, « répète après moi »', async () => {
  const { browser, context, page, errors } = await launch();
  await context.addInitScript(fakeRecognition);
  await page.goto(server.url + '#/phrases');
  await page.waitForSelector('[data-section="presentation"]');
  assert.equal(await page.locator('[data-dialogue]').count(), 4);
  await page.click('[data-section="presentation"]');
  await page.waitForSelector('.phrase');
  const first = page.locator('.phrase').nth(1); // « Меня́ зову́т Пьер. »
  assert.match(await first.textContent(), /Меня́ зову́т Пьер/);
  // Traduction masquable
  assert.ok(await first.locator('.fr').isVisible());
  await page.click('#toggle-fr');
  assert.ok(!(await first.locator('.fr').isVisible()));
  // Bonne prononciation
  await page.evaluate(() => { window.__heard = 'меня зовут Пьер'; });
  await first.locator('text=🎤 Répéter').click();
  await first.locator('.rec-result.good').waitFor();
  // Prononciation approximative puis silence
  await page.evaluate(() => { window.__heard = 'миня завут пир'; });
  await first.locator('text=🎤 Répéter').click();
  await first.locator('.rec-result.mid, .rec-result.bad').waitFor();
  await page.evaluate(() => { window.__heard = null; });
  await first.locator('text=🎤 Répéter').click();
  await page.waitForFunction(() => /rien entendu/.test(document.querySelectorAll('.phrase')[1].textContent));
  // Le modèle est bien lu avant d'écouter, sans accent tonique
  assert.ok((await page.evaluate(() => window.__spoken.map((s) => s.text))).includes('Меня зовут Пьер.'));
  assert.deepEqual(errors, []);
  await browser.close();
});

test('entraînement français → russe', async () => {
  const { browser, page, errors } = await launch();
  await page.goto(server.url + '#/phrases/survie');
  await page.click('#start-practice');
  for (let i = 0; i < 8; i++) {
    await page.waitForSelector('#flip');
    assert.ok(!/[а-я]/i.test(await page.textContent('#card-front')));
    await page.click('#flip');
    await page.click(i % 2 ? '#grade-ok' : '#grade-again');
  }
  assert.match(await page.textContent('#score'), /4 \/ 8/);
  assert.deepEqual(errors, []);
  await browser.close();
});

test('dialogue : lecture complète avec 2 voix, puis jeu de rôle', async () => {
  const { browser, context, page, errors } = await launch();
  await context.addInitScript(fakeRecognition);
  await page.goto(server.url + '#/phrases/dialogue/connaissance');
  await page.waitForSelector('.line');
  assert.equal(await page.locator('.line').count(), 11);
  await page.click('#play-all');
  await page.waitForFunction(() => /Fin du dialogue/.test(document.querySelector('#dialogue-status').textContent), null, { timeout: 20000 });
  const spoken = await page.evaluate(() => window.__spoken);
  assert.equal(spoken.length, 11);
  // Une seule voix russe (Google) : les personnages se distinguent par la hauteur.
  assert.equal(spoken[0].pitch, 1.2, 'Anna : voix plus aiguë');
  assert.equal(spoken[1].pitch, 0.75, 'Pierre : voix plus grave');
  // Jeu de rôle : je joue Pierre (B)
  await page.click('text=🎭 Jouer Pierre');
  assert.equal(await page.locator('.line.hidden-ru').count(), 5);
  await page.evaluate(() => { window.__spoken.length = 0; });
  await page.click('#play-all');
  for (let k = 0; k < 5; k++) {
    await page.waitForSelector('#your-turn');
    const expected = await page.evaluate(() => document.querySelector('.line.current .ru').textContent.replace(/́/g, ''));
    if (k === 0) {
      await page.evaluate((t) => { window.__heard = t; }, expected);
      await page.click('#turn-mic');
    } else {
      await page.click('#turn-done');
    }
    await page.waitForSelector('#your-turn', { state: 'detached' });
  }
  await page.waitForFunction(() => /Bravo/.test(document.querySelector('#dialogue-status').textContent), null, { timeout: 20000 });
  assert.equal(await page.locator('.line.hidden-ru').count(), 0, 'toutes les répliques sont révélées');
  const p = await page.evaluate(() => JSON.parse(localStorage.getItem('russe3mois.progress')));
  assert.ok(p.seen['DLG:connaissance']);
  assert.deepEqual(errors, []);
  await browser.close();
});
