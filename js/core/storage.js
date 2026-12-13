/**
 * Sauvegarde de la progression dans le localStorage, plus export/import JSON.
 *
 * Tout l'état tient dans UN objet sous une seule clé. Le champ `version`
 * permet de faire évoluer le format plus tard (voir `migrate`).
 *
 * Le module est « pur » autant que possible : le stockage (localStorage)
 * est injectable, ce qui permet de le tester avec Node.
 */
import { today as todayFn, addDays } from './dates.js';
import { review } from './srs.js';

export const STORAGE_KEY = 'russe3mois.progress';
export const CURRENT_VERSION = 1;
export const APP_ID = 'russe-3-mois';

/** État initial d'un nouvel apprenant. */
export function defaultState(today = todayFn()) {
  return {
    app: APP_ID,
    version: CURRENT_VERSION,
    startDate: today, // début du parcours de 12 semaines
    settings: {
      theme: 'auto', // 'auto' | 'light' | 'dark'
      showTranslit: true, // afficher la transcription latine
      voiceURI: null, // voix choisie à la main (null = automatique)
    },
    cards: {}, // id → carte de répétition espacée (voir srs.js)
    seen: {}, // id → true pour les fiches simplement consultées (ex. lettres)
    history: {}, // 'AAAA-MM-JJ' → { answers, correct }
    plan: {}, // 'semaine-jour' → true (cases cochées du plan, module 9)
  };
}

/**
 * Met un objet quelconque au format courant (complète les champs manquants).
 * Lève une erreur si l'objet n'est manifestement pas une sauvegarde de l'appli.
 */
export function migrate(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Fichier de progression invalide.');
  }
  if (raw.app && raw.app !== APP_ID) {
    throw new Error("Ce fichier ne vient pas de cette application.");
  }
  if (typeof raw.version === 'number' && raw.version > CURRENT_VERSION) {
    throw new Error('Ce fichier vient d’une version plus récente du site.');
  }
  const base = defaultState(raw.startDate || todayFn());
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  return {
    ...base,
    startDate: typeof raw.startDate === 'string' ? raw.startDate : base.startDate,
    settings: { ...base.settings, ...(isObj(raw.settings) ? raw.settings : {}) },
    cards: isObj(raw.cards) ? raw.cards : {},
    seen: isObj(raw.seen) ? raw.seen : {},
    history: isObj(raw.history) ? raw.history : {},
    plan: isObj(raw.plan) ? raw.plan : {},
    version: CURRENT_VERSION,
    app: APP_ID,
  };
}

/** Lit l'état depuis le stockage (ou renvoie un état neuf). */
export function loadState(backend = globalThis.localStorage) {
  try {
    const txt = backend && backend.getItem(STORAGE_KEY);
    return txt ? migrate(JSON.parse(txt)) : defaultState();
  } catch (e) {
    console.warn('Progression illisible, on repart de zéro :', e);
    return defaultState();
  }
}

/** Écrit l'état dans le stockage. */
export function saveState(state, backend = globalThis.localStorage) {
  backend.setItem(STORAGE_KEY, JSON.stringify(state));
}

/** Sérialise l'état pour l'export (fichier .json lisible). */
export function exportJSON(state) {
  return JSON.stringify({ ...state, exportedAt: new Date().toISOString() }, null, 2);
}

/** Lit un export JSON et renvoie un état valide (ou lève une erreur en français). */
export function importJSON(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('Le fichier n’est pas un JSON valide.');
  }
  const state = migrate(raw);
  delete state.exportedAt;
  return state;
}

/* ---------- Opérations sur l'état (fonctions pures) ---------- */

/** Enregistre une réponse : met à jour la carte SRS et l'historique du jour. */
export function recordAnswer(state, id, correct, today = todayFn()) {
  const day = state.history[today] || { answers: 0, correct: 0 };
  return {
    ...state,
    cards: { ...state.cards, [id]: review(state.cards[id], correct, today) },
    history: {
      ...state.history,
      [today]: { answers: day.answers + 1, correct: day.correct + (correct ? 1 : 0) },
    },
  };
}

/**
 * Série de jours consécutifs avec au moins une réponse.
 * Si l'on n'a pas encore travaillé aujourd'hui, la série d'hier compte encore
 * (elle n'est « cassée » qu'à la fin de la journée).
 */
export function computeStreak(history, today = todayFn()) {
  const active = (d) => history[d] && history[d].answers > 0;
  let day = active(today) ? today : addDays(today, -1);
  let streak = 0;
  while (active(day)) {
    streak++;
    day = addDays(day, -1);
  }
  return streak;
}

/* ---------- Store : l'état vivant de l'application ---------- */

/**
 * Petit conteneur d'état observable. Chaque modification est sauvegardée
 * immédiatement et les abonnés sont prévenus.
 */
export function createStore(backend = globalThis.localStorage) {
  let state = loadState(backend);
  const listeners = new Set();
  return {
    get: () => state,
    /** Remplace l'état par fn(état) puis sauvegarde. */
    update(fn) {
      state = fn(state);
      try {
        saveState(state, backend);
      } catch (e) {
        console.error('Sauvegarde impossible :', e);
      }
      listeners.forEach((l) => l(state));
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
