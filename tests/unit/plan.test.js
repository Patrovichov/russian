// Tests du plan de 12 semaines et des statistiques de progression.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { flatDays, planStatus, taskKey, isDayDone, paceMessage } from '../../js/core/plan.js';
import { defaultState, setTask, recordAnswer, computeStreak, bestStreak, learnedCount } from '../../js/core/storage.js';

const plan = JSON.parse(readFileSync(new URL('../../data/plan.json', import.meta.url)));

test('plan : 84 jours à plat, de 20 à 30 minutes chacun', () => {
  const days = flatDays(plan);
  assert.equal(days.length, 84);
  assert.deepEqual([days[0].week, days[0].day, days[83].week, days[83].day], [1, 1, 12, 7]);
  for (const d of days) {
    const min = d.data.tasks.reduce((a, t) => a + t.min, 0);
    assert.ok(min >= 20 && min <= 30, `S${d.week} J${d.day} : ${min} min`);
  }
});

test('plan : jour courant = premier jour non terminé, avance / retard', () => {
  const checks = {};
  let st = planStatus(plan, checks, '2026-01-01', '2026-01-01');
  assert.deepEqual([st.current, st.calendar, st.delta], [0, 0, 0]);
  // On termine le jour 1 et le jour 2 dès le premier jour → 2 jours d'avance.
  for (const d of flatDays(plan).slice(0, 2)) d.data.tasks.forEach((_, i) => { checks[taskKey(d.week, d.day, i)] = '2026-01-01'; });
  st = planStatus(plan, checks, '2026-01-01', '2026-01-01');
  assert.deepEqual([st.current, st.delta, st.doneDays], [2, 2, 2]);
  // Une seule tâche du jour 3 : pas terminé.
  checks[taskKey(1, 3, 0)] = '2026-01-02';
  assert.equal(isDayDone(checks, st.days[2]), false);
  // Dix jours plus tard : en retard.
  st = planStatus(plan, checks, '2026-01-01', '2026-01-11');
  assert.equal(st.delta, -8);
  assert.match(paceMessage(st.delta), /8 jours de retard/);
  // Au-delà de 84 jours, le jour calendaire est borné.
  assert.equal(planStatus(plan, checks, '2026-01-01', '2027-01-01').calendar, 83);
  assert.match(paceMessage(1), /1 jour d’avance/);
});

test('setTask : coche, décoche et compte pour la série', () => {
  let s = defaultState('2026-01-01');
  s = setTask(s, '1-1-0', true, '2026-01-01');
  assert.equal(s.plan['1-1-0'], '2026-01-01');
  assert.equal(s.history['2026-01-01'].tasks, 1);
  assert.equal(computeStreak(s.history, '2026-01-01'), 1);
  s = setTask(s, '1-1-0', false, '2026-01-01');
  assert.equal(s.plan['1-1-0'], undefined);
  assert.equal(computeStreak(s.history, '2026-01-01'), 0);
});

test('recordAnswer garde le nombre d’éléments acquis du jour ; meilleure série', () => {
  let s = defaultState('2026-01-01');
  s.cards = { a: { box: 4 }, b: { box: 5 }, c: { box: 2 } };
  s = recordAnswer(s, 'd', true, '2026-01-02');
  assert.equal(s.history['2026-01-02'].learned, 2);
  assert.equal(learnedCount(s.cards), 2);
  const h = { '2026-01-01': { answers: 1 }, '2026-01-02': { answers: 3 }, '2026-01-03': { answers: 0, tasks: 1 }, '2026-01-05': { answers: 2 } };
  assert.equal(bestStreak(h), 3);
  assert.equal(bestStreak({}), 0);
});

test('statistiques : courbe des acquis (report des jours sans activité), activité, totaux', async () => {
  const { learnedSeries, activitySeries, totals } = await import('../../js/core/stats.js');
  const h = { '2026-01-02': { answers: 4, correct: 3, learned: 2 }, '2026-01-04': { answers: 2, correct: 2, learned: 5 }, '2026-01-05': { answers: 0, tasks: 2 } };
  assert.deepEqual(learnedSeries(h, '2026-01-01', '2026-01-06').map((p) => p.value), [0, 2, 2, 5, 5, 5]);
  assert.equal(learnedSeries({}, '2026-01-01', '2026-01-01').length, 1);
  const a = activitySeries(h, '2026-01-05', 4);
  assert.deepEqual(a.map((p) => [p.date, p.value]), [['2026-01-02', 4], ['2026-01-03', 0], ['2026-01-04', 2], ['2026-01-05', 0]]);
  assert.deepEqual(totals(h), { activeDays: 3, answers: 6, rate: 83 });
});

test('graphiques : graduations rondes', async () => {
  const { niceMax, ticks } = await import('../../js/core/chart.js');
  assert.equal(niceMax(0), 4);
  assert.equal(niceMax(7), 10);
  assert.equal(niceMax(130), 200);
  assert.deepEqual(ticks(10), [0, 5, 10]);
  assert.deepEqual(ticks(200), [0, 50, 100, 150, 200]);
  assert.ok(ticks(4).length <= 5);
});
