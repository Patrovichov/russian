/**
 * Répétition espacée — système de Leitner à 5 boîtes.
 *
 *  Boîte 1 : à revoir tout de suite (le jour même)
 *  Boîte 2 : dans 1 jour
 *  Boîte 3 : dans 3 jours
 *  Boîte 4 : dans 7 jours
 *  Boîte 5 : dans 14 jours (« acquis »)
 *
 * Bonne réponse → boîte suivante. Mauvaise réponse → retour en boîte 1.
 * Une « carte » est un petit objet stocké dans la progression :
 *   { box, due, seen, correct, wrong, last }
 */
import { addDays, today as todayFn } from './dates.js';

export const INTERVALS = [0, 1, 3, 7, 14]; // en jours, pour les boîtes 1 à 5
export const MAX_BOX = INTERVALS.length;
export const LEARNED_BOX = 4; // à partir de la boîte 4, on considère l'élément « acquis »

/** Carte vierge pour un élément jamais vu. */
export function newCard() {
  return { box: 0, due: null, seen: 0, correct: 0, wrong: 0, last: null };
}

/**
 * Applique une réponse à une carte et renvoie une NOUVELLE carte.
 * @param {object|undefined} card carte existante (ou undefined si jamais vue)
 * @param {boolean} correct la réponse était-elle juste ?
 * @param {string} today date 'AAAA-MM-JJ'
 */
export function review(card, correct, today = todayFn()) {
  const c = { ...newCard(), ...(card || {}) };
  c.seen += 1;
  c.last = today;
  if (correct) {
    c.correct += 1;
    c.box = Math.min(Math.max(c.box, 0) + 1, MAX_BOX);
  } else {
    c.wrong += 1;
    c.box = 1;
  }
  c.due = addDays(today, INTERVALS[c.box - 1]);
  return c;
}

/** La carte est-elle à réviser aujourd'hui ? (Une carte jamais vue n'est pas « due ».) */
export function isDue(card, today = todayFn()) {
  return !!card && card.box > 0 && !!card.due && card.due <= today;
}

/** La carte est-elle considérée comme acquise ? */
export function isLearned(card) {
  return !!card && card.box >= LEARNED_BOX;
}

/**
 * Choisit les éléments d'une séance d'exercices.
 *  1. d'abord les éléments à réviser (les boîtes basses en premier), en gardant
 *     quelques places (reserveNew) pour des nouveautés, afin que l'on progresse
 *     même quand il y a beaucoup de révisions ;
 *  2. puis quelques nouveaux éléments (dans l'ordre fourni = ordre pédagogique),
 *  3. puis, s'il reste de la place, des éléments déjà vus, tirés au hasard
 *     avec un poids plus fort pour les boîtes basses (les ratés reviennent plus).
 *
 * @param {string[]} ids identifiants des éléments disponibles (ordre pédagogique)
 * @param {object} cards map id → carte
 * @param {object} opts { size, maxNew, reserveNew, today, random }
 * @returns {string[]} identifiants retenus (sans doublon)
 */
export function pickSession(ids, cards, opts = {}) {
  const { size = 10, maxNew = 5, reserveNew = 3, today = todayFn(), random = Math.random } = opts;
  const chosen = [];
  const add = (id) => {
    if (chosen.length < size && !chosen.includes(id)) chosen.push(id);
  };

  const fresh = ids.filter((id) => !cards[id] || cards[id].box === 0);
  const due = ids
    .filter((id) => isDue(cards[id], today))
    .sort((a, b) => cards[a].box - cards[b].box || (cards[a].due < cards[b].due ? -1 : 1));
  const reserved = Math.min(reserveNew, maxNew, fresh.length);
  due.slice(0, size - reserved).forEach(add);
  fresh.slice(0, maxNew).forEach(add);
  due.forEach(add); // s'il reste de la place

  // Complément pondéré parmi les éléments déjà vus mais pas encore dus.
  let pool = ids.filter((id) => !chosen.includes(id) && cards[id] && cards[id].box > 0);
  while (chosen.length < size && pool.length) {
    const weights = pool.map((id) => MAX_BOX + 1 - cards[id].box);
    const total = weights.reduce((s, w) => s + w, 0);
    let r = random() * total;
    let idx = 0;
    while (r >= weights[idx]) r -= weights[idx++];
    add(pool[idx]);
    pool = pool.filter((_, i) => i !== idx);
  }

  // Si on manque encore d'éléments (début d'apprentissage), on prend d'autres nouveaux.
  fresh.forEach(add);
  return chosen;
}

/** Statistiques par boîte pour un ensemble d'identifiants. */
export function boxStats(ids, cards) {
  const stats = { new: 0, boxes: [0, 0, 0, 0, 0], learned: 0 };
  for (const id of ids) {
    const c = cards[id];
    if (!c || c.box === 0) stats.new++;
    else {
      stats.boxes[c.box - 1]++;
      if (isLearned(c)) stats.learned++;
    }
  }
  return stats;
}
