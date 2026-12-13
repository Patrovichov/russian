// Module 4 : copie guidée (canvas) et dictée (clavier cyrillique).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, launch } from './helpers.js';

let server;
before(async () => { server = await startServer(); });
after(() => server.close());

/** Points (coordonnées page) où le modèle de la lettre est encré, comme le fait le module. */
async function modelPoints(page, step = 7) {
  return page.evaluate((step) => {
    const cv = document.querySelector('.trace-wrap canvas.ink');
    const r = cv.getBoundingClientRect();
    const c = document.createElement('canvas');
    c.width = r.width; c.height = r.height;
    const ctx = c.getContext('2d');
    ctx.font = `${Math.round(r.height * 0.72)}px "Marck Script", cursive`;
    ctx.textAlign = 'center';
    ctx.fillText('Ж', r.width / 2, r.height * 0.78);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    const pts = [];
    for (let y = 0; y < c.height; y += step) for (let x = 0; x < c.width; x += step) {
      if (d[(y * c.width + x) * 4 + 3] > 40) pts.push([r.left + x, r.top + y]);
    }
    return pts;
  }, step);
}

test('copie guidée : bon tracé = 3 étoiles, gribouillis = peu d’étoiles', async () => {
  const { browser, page, errors } = await launch({ viewport: { width: 420, height: 900 } });
  await page.goto(server.url + '#/ecriture');
  await page.waitForSelector('.letter-picker button');
  assert.equal(await page.locator('.letter-picker button').count(), 33);
  await page.click('.letter-picker button:has-text("Ж")');
  // Vérifier sans tracé : message, pas de plantage
  await page.click('#trace-check');
  assert.match(await page.textContent('#toast'), /Tracez/);
  // On « dessine » la forme exacte du modèle, point par point.
  const pts = await modelPoints(page);
  assert.ok(pts.length > 30, 'le modèle est bien dessiné');
  for (const [x, y] of pts) { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); }
  await page.click('#trace-check');
  assert.equal(await page.textContent('#trace-stars'), '★★★');
  // Gribouillis : une diagonale.
  await page.click('text=🧽 Effacer');
  const box = await page.locator('.trace-wrap canvas.ink').boundingBox();
  await page.mouse.move(box.x + 10, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 10, box.y + 25, { steps: 15 });
  await page.mouse.up();
  await page.click('#trace-check');
  const stars = (await page.textContent('#trace-stars')).split('★').length - 1;
  assert.ok(stars <= 1, `gribouillis : ${stars} étoile(s)`);
  // La lettre réussie est marquée dans le sélecteur.
  assert.equal(await page.locator('.letter-picker button.done').count(), 1);
  assert.deepEqual(errors, []);
  await browser.close();
});

test('dictée : clavier cyrillique, bonne réponse, correction lettre par lettre', async () => {
  const { browser, page, errors } = await launch({ viewport: { width: 400, height: 900 } });
  await page.goto(server.url + '#/ecriture?vue=dictee');
  await page.click('[data-source="courts"]');
  // 1er mot : tapé au clavier virtuel
  await page.waitForFunction(() => window.__spoken.length === 1);
  let word = await page.evaluate(() => window.__spoken[0].text.toLowerCase());
  for (const c of word) {
    await page.click(`.ru-keyboard .key[aria-label="${c === ' ' ? 'Espace' : c}"]`);
  }
  assert.equal(await page.inputValue('#dictee-input'), word);
  await page.click('#dictee-check');
  await page.waitForSelector('.feedback.ok');
  await page.click('#next-q');
  // 2e mot : faute volontaire (une lettre changée) → correction
  await page.waitForFunction(() => window.__spoken.length >= 2);
  word = await page.evaluate(() => window.__spoken.at(-1).text.toLowerCase());
  const wrong = (word[0] === 'а' ? 'о' : 'а') + word.slice(1);
  await page.fill('#dictee-input', wrong);
  await page.keyboard.press('Enter');
  await page.waitForSelector('.feedback.ko');
  assert.equal(await page.locator('#diff .wrong').count(), 1);
  // Lettres latines : avertissement
  await page.click('#next-q');
  await page.fill('#dictee-input', 'privet');
  await page.dispatchEvent('#dictee-input', 'input');
  assert.match(await page.textContent('.card'), /lettres latines/);
  const p = await page.evaluate(() => JSON.parse(localStorage.getItem('russe3mois.progress')));
  assert.equal(Object.keys(p.cards).filter((k) => k.startsWith('D:')).length, 2);
  assert.deepEqual(errors, []);
  await browser.close();
});
