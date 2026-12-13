// Module 9 : plan de 12 semaines et page « Aujourd'hui ».
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startServer, launch } from './helpers.js';

const plan = JSON.parse(readFileSync(new URL('../../data/plan.json', import.meta.url)));
let server;
before(async () => { server = await startServer(); });
after(() => server.close());

test('aujourd’hui : cocher les tâches du jour 1, passer au jour 2', async () => {
  const { browser, page, errors } = await launch();
  await page.goto(server.url);
  await page.waitForSelector('.day-card[data-week="1"][data-day="1"]');
  const day1 = plan.weeks[0].days[0];
  assert.equal(await page.locator('.day-card .task').count(), day1.tasks.length);
  assert.ok(await page.isHidden('#go-ahead'));
  // Le lien « Y aller » mène au bon exercice (avec ses paramètres).
  await page.click('.day-card .task >> nth=1 >> text=Y aller');
  await page.waitForSelector('.quiz-head');
  assert.match(page.url(), /lettres\?groupe=amies&mode=visual/);
  await page.goBack();
  await page.waitForSelector('.day-card');
  for (let i = 0; i < day1.tasks.length; i++) await page.check(`#task-1-1-${i}`);
  await page.waitForSelector('.day-done.ok');
  assert.ok(await page.isVisible('#go-ahead'));
  assert.match(await page.textContent('#streak'), /1/, 'cocher une tâche compte pour la série');
  // Au rechargement, la séance du jour devient le jour 2, avec 1 jour d'avance.
  await page.reload();
  await page.waitForSelector('.day-card[data-week="1"][data-day="2"]');
  assert.match(await page.textContent('.goal-card'), /1 jour d’avance/);
  // Décocher une tâche du jour 1 depuis le plan → le jour 1 redevient le jour à faire.
  await page.goto(server.url + '#/plan/1/1');
  await page.waitForSelector('.day-card');
  await page.uncheck('#task-1-1-0');
  await page.goto(server.url + '#/');
  await page.waitForSelector('.day-card[data-week="1"][data-day="1"]');
  assert.deepEqual(errors, []);
  await browser.close();
});

test('vue d’ensemble : 12 semaines, retard, date de début modifiable', async () => {
  const { browser, page, errors } = await launch({ viewport: { width: 390, height: 800 } });
  // Parcours commencé il y a 10 jours, rien de coché : 10 jours de retard.
  await page.addInitScript(() => {
    const d = new Date(); d.setDate(d.getDate() - 10);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (!localStorage.getItem('russe3mois.progress')) localStorage.setItem('russe3mois.progress', JSON.stringify({ app: 'russe-3-mois', version: 1, startDate: iso }));
  });
  await page.goto(server.url + '#/plan');
  await page.waitForSelector('details.week');
  assert.equal(await page.locator('details.week').count(), 12);
  assert.match(await page.textContent('main'), /10 jours de retard/);
  assert.ok(await page.locator('details.week[data-week="1"][open]').count(), 'semaine en cours ouverte');
  // Repartir d'aujourd'hui
  const today = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  await page.fill('#start-date', today);
  await page.click('#save-start');
  await page.waitForFunction(() => document.querySelector('main').textContent.includes('pile dans les temps'));
  const p = await page.evaluate(() => JSON.parse(localStorage.getItem('russe3mois.progress')));
  assert.equal(p.startDate, today);
  // Ouvrir un jour lointain
  await page.click('details.week[data-week="12"] summary');
  await page.click('details.week[data-week="12"] >> text=Jour 7');
  await page.waitForSelector('.day-card[data-week="12"][data-day="7"]');
  assert.match(await page.textContent('h1'), /Jour 84 sur 84/);
  assert.deepEqual(errors, []);
  await browser.close();
});
