// Module 10 : page « Progrès » (séries, graphiques, modules, listes de mots).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, launch } from './helpers.js';

let server;
before(async () => { server = await startServer(); });
after(() => server.close());

const iso = (offset) => {
  const d = new Date(); d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

test('progrès : page vide, puis progression réelle après des exercices', async () => {
  const { browser, page, errors } = await launch();
  await page.goto(server.url + '#/progres');
  await page.waitForSelector('#chart-learned svg');
  assert.match(await page.textContent('#stat-streak'), /0/);
  assert.match(await page.textContent('#list-review'), /Aucun/);
  // Faire une séance de grammaire : 1 réponse juste.
  await page.goto(server.url + '#/grammaire/genres');
  await page.click('#start-exercises');
  await page.click('.option >> nth=0');
  await page.goto(server.url + '#/progres');
  await page.waitForSelector('#chart-activity svg');
  assert.match(await page.textContent('#stat-answers'), /^1$/);
  assert.match(await page.textContent('#stat-streak'), /1/);
  assert.equal(await page.locator('#chart-activity .bar').count(), 28);
  assert.deepEqual(errors, []);
  await browser.close();
});

test('progrès : historique, courbe interactive, record de série, mots', async () => {
  const { browser, page, errors } = await launch({ viewport: { width: 390, height: 800 } });
  const history = {};
  // 6 jours d'affilée il y a 10 à 5 jours, puis aujourd'hui et hier.
  for (let i = -10; i <= -5; i++) history[iso(i)] = { answers: 10, correct: 8, learned: 11 + i };
  history[iso(-1)] = { answers: 5, correct: 5, learned: 9 };
  history[iso(0)] = { answers: 5, correct: 3, learned: 12 };
  const state = {
    app: 'russe-3-mois', version: 1, startDate: iso(-12), history,
    cards: {
      'V:Приве́т': { box: 5, due: iso(10), right: 5, wrong: 0 },
      'V:Спаси́бо': { box: 1, due: iso(0), right: 0, wrong: 2 },
    },
    seen: { 'G:etre': 100 },
  };
  await page.addInitScript((s) => { if (!localStorage.getItem('russe3mois.progress')) localStorage.setItem('russe3mois.progress', s); }, JSON.stringify(state));
  await page.goto(server.url + '#/progres');
  await page.waitForSelector('#chart-learned svg path.line');
  assert.match(await page.textContent('#stat-streak'), /2/);
  assert.match(await page.textContent('#stat-best'), /6/);
  assert.match(await page.textContent('#stat-days'), /^8$/);
  assert.match(await page.textContent('#stat-rate'), /80 %/);
  assert.match(await page.textContent('#chart-learned .end-label'), /^12$/);
  // Survol : réticule + infobulle sur le jour le plus proche.
  await page.locator('#chart-learned svg').scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 150));
  const box = await page.locator('#chart-learned svg').boundingBox();
  await page.mouse.move(box.x + box.width - 45, box.y + 100);
  await page.waitForSelector('#chart-learned .chart-tip:not([hidden])');
  assert.match(await page.textContent('#chart-learned .chart-tip'), /élément/);
  // Clavier
  await page.focus('#chart-activity svg');
  await page.keyboard.press('ArrowLeft');
  assert.match(await page.textContent('#chart-activity .chart-tip'), /5 réponses, 5 justes/);
  // Listes
  assert.match(await page.textContent('#list-acquired'), /Приве́т/);
  assert.match(await page.textContent('#list-review'), /Спаси́бо/);
  assert.ok(await page.locator('.mod-row').count() >= 10);
  // Tableau des valeurs
  await page.click('#chart-learned + details summary');
  assert.ok(await page.locator('details.table-view[open] tbody tr').count() >= 8);
  assert.deepEqual(errors, []);
  await browser.close();
});
