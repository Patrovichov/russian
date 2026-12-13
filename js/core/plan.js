/**
 * Logique du plan de 12 semaines (fonctions pures, testées dans tests/unit).
 *
 * Le plan (data/plan.json) contient 12 semaines × 7 jours ; chaque jour a des tâches.
 * Les cases cochées sont rangées dans state.plan sous la clé « semaine-jour-tâche »
 * (semaine et jour comptés à partir de 1, tâche à partir de 0), ex. « 3-2-0 ».
 *
 * Le « jour du plan » est le premier jour qui n'est pas entièrement coché : on
 * avance à son rythme. On le compare au « jour du calendrier » (jours écoulés
 * depuis la date de début) pour dire si l'on est en avance ou en retard.
 */
import { daysBetween } from './dates.js';

export const taskKey = (week, day, i) => `${week}-${day}-${i}`;

/** Liste à plat des 84 jours : { index (0-83), week (1-12), day (1-7), data }. */
export function flatDays(plan) {
  return plan.weeks.flatMap((w) => w.days.map((d, j) => ({ week: w.week, day: j + 1, data: d, weekData: w })))
    .map((d, index) => ({ ...d, index }));
}

/** Nombre de tâches cochées d'un jour. */
export function doneCount(checks, d) {
  return d.data.tasks.filter((_, i) => checks[taskKey(d.week, d.day, i)]).length;
}

/** Un jour est terminé quand toutes ses tâches sont cochées. */
export function isDayDone(checks, d) {
  return doneCount(checks, d) === d.data.tasks.length;
}

/**
 * Où en est-on ?
 * @returns {{ days, current, calendar, delta, finished, doneDays }}
 *   current : jour du plan à faire (premier jour non terminé ; le dernier si tout est fini),
 *   calendar : index du jour selon la date (0 le jour du début, borné à 0-83),
 *   delta : current - calendar (> 0 = en avance, < 0 = en retard).
 */
export function planStatus(plan, checks, startDate, today) {
  const days = flatDays(plan);
  const firstTodo = days.findIndex((d) => !isDayDone(checks, d));
  const finished = firstTodo === -1;
  const current = finished ? days.length - 1 : firstTodo;
  const calendar = Math.max(0, Math.min(days.length - 1, daysBetween(startDate, today)));
  const doneDays = days.filter((d) => isDayDone(checks, d)).length;
  return { days, current, calendar, delta: finished ? 0 : current - calendar, finished, doneDays };
}

/** Message d'encouragement selon l'avance ou le retard. */
export function paceMessage(delta) {
  if (delta === 0) return 'Vous êtes pile dans les temps. 👌';
  if (delta > 0) return `Vous avez ${delta} jour${delta > 1 ? 's' : ''} d’avance. Bravo ! 🚀`;
  const n = -delta;
  if (n <= 3) return `Vous avez ${n} jour${n > 1 ? 's' : ''} de retard : rien de grave, continuez simplement là où vous en êtes.`;
  return `Vous avez ${n} jours de retard. Pas de panique : reprenez ici, à votre rythme. Vous pouvez aussi décaler la date de début dans « Plan ».`;
}
