/**
 * Statistiques pour la page « Progrès » (fonctions pures, testées dans tests/unit).
 */
import { addDays, daysBetween } from './dates.js';
import { isActiveDay } from './storage.js';

/**
 * Nombre d'éléments acquis, jour par jour, de la date de début à aujourd'hui.
 * L'historique ne garde une valeur que les jours travaillés : les autres jours
 * reprennent la dernière valeur connue (rien n'est inventé).
 * @returns {{date: string, value: number}[]}
 */
export function learnedSeries(history, startDate, today) {
  const known = Object.keys(history).filter((d) => typeof history[d].learned === 'number').sort();
  const from = known.length && known[0] < startDate ? known[0] : startDate;
  const n = Math.max(0, daysBetween(from, today)) + 1;
  const out = [];
  let last = 0;
  for (let i = 0; i < n; i++) {
    const date = addDays(from, i);
    if (typeof history[date]?.learned === 'number') last = history[date].learned;
    out.push({ date, value: last });
  }
  return out;
}

/** Nombre de réponses par jour sur les n derniers jours (aujourd'hui compris). */
export function activitySeries(history, today, n = 28) {
  return Array.from({ length: n }, (_, i) => {
    const date = addDays(today, i - n + 1);
    const e = history[date];
    return { date, value: e?.answers || 0, correct: e?.correct || 0, tasks: e?.tasks || 0 };
  });
}

/** Totaux : jours travaillés, réponses, taux de réussite (0-100 ou null). */
export function totals(history) {
  const entries = Object.values(history);
  const answers = entries.reduce((a, e) => a + (e.answers || 0), 0);
  const correct = entries.reduce((a, e) => a + (e.correct || 0), 0);
  return {
    activeDays: entries.filter(isActiveDay).length,
    answers,
    rate: answers ? Math.round((100 * correct) / answers) : null,
  };
}
