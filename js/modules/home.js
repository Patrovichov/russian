/**
 * Page d'accueil : rappel de l'objectif des 3 mois, série de jours,
 * progression rapide et suggestion de la prochaine activité.
 * (La page « Aujourd'hui » complète, jour par jour, viendra avec le module 9.)
 */
import { h, mount, progressBar } from '../core/ui.js';
import { loadData } from '../core/data.js';
import { computeStreak } from '../core/storage.js';
import { boxStats, isDue } from '../core/srs.js';
import { today, addDays, daysBetween, parseISODate } from '../core/dates.js';
import { loadVocab } from './writing.js';

const PLAN_DAYS = 84; // 12 semaines

export default {
  title: 'Accueil',
  async render(view, { store }) {
    const [alpha, words, themes, phrases] = await Promise.all([
      loadData('alphabet'), loadData('words-international'), loadVocab(), loadData('phrases'),
    ]);
    const s = store.get();
    const t = today();

    const dayNum = Math.min(PLAN_DAYS, Math.max(1, daysBetween(s.startDate, t) + 1));
    const goalDate = parseISODate(addDays(s.startDate, PLAN_DAYS));
    const streak = computeStreak(s.history, t);
    const todayAnswers = s.history[t]?.answers || 0;

    const letterIds = alpha.letters.map((l) => `L:${l.upper}`);
    const wordIds = words.words.map((w) => `W:${w.ru}`);
    const ls = boxStats(letterIds, s.cards);
    const ws = boxStats(wordIds, s.cards);
    const seenLetters = alpha.letters.filter((l) => s.seen[`L:${l.upper}`]).length;
    const dueLetters = letterIds.filter((id) => isDue(s.cards[id], t)).length;
    const dueWords = wordIds.filter((id) => isDue(s.cards[id], t)).length;
    const vocabIds = themes.flatMap((th) => th.words.map((w) => `V:${w.ru}`));
    const vs = boxStats(vocabIds, s.cards);
    const dueVocab = vocabIds.filter((id) => isDue(s.cards[id], t)).length;
    const presIds = phrases.sections[0].phrases.map((p) => `P:${p.ru}`);
    const phraseIds = phrases.sections.flatMap((sec) => sec.phrases.map((p) => `P:${p.ru}`));
    const ps = boxStats(phraseIds, s.cards);

    // Suggestion de la prochaine étape (la page « Aujourd'hui » détaillée viendra avec le plan de 12 semaines).
    let next;
    if (seenLetters < 33) next = { href: '#/alphabet', text: `Découvrir les lettres de l’alphabet (${seenLetters}/33 vues)` };
    else if (dueLetters > 0) next = { href: '#/lettres', text: `Réviser ${dueLetters} lettre(s) à revoir aujourd’hui` };
    else if (ls.learned < 20) next = { href: '#/lettres', text: 'Continuer l’entraînement aux lettres' };
    else if (dueVocab > 0) next = { href: '#/vocabulaire', text: `Réviser ${dueVocab} mot(s) de vocabulaire` };
    else if (dueWords > 0) next = { href: '#/lecture', text: `Relire ${dueWords} mot(s) à revoir` };
    else if (boxStats(presIds, s.cards).learned < presIds.length / 2) next = { href: '#/phrases/presentation', text: 'Apprendre à vous présenter en russe' };
    else next = { href: '#/vocabulaire', text: 'Apprendre un nouveau thème de vocabulaire' };

    mount(view,
      h('h1', {}, 'Приве́т ! 👋'),
      h('section', { class: 'card' },
        h('p', { style: { margin: 0 } }, h('strong', {}, '🎯 Objectif : '),
          `vous présenter et tenir une conversation simple d’ici le ${goalDate.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}.`),
        h('p', { class: 'small muted' }, `Jour ${dayNum} sur ${PLAN_DAYS} · 20 à 30 minutes par jour suffisent.`),
        progressBar(dayNum / PLAN_DAYS, 'Avancement dans le parcours de 12 semaines'),
      ),
      h('div', { class: 'grid cols-3', style: { marginTop: '12px' } },
        h('div', { class: 'card stat' }, h('span', { class: 'value', id: 'streak' }, `🔥 ${streak}`), h('span', { class: 'label' }, streak > 1 ? 'jours d’affilée' : 'jour d’affilée')),
        h('div', { class: 'card stat' }, h('span', { class: 'value' }, `${ls.learned}/33`), h('span', { class: 'label' }, 'lettres acquises')),
        h('div', { class: 'card stat' }, h('span', { class: 'value' }, `${vs.learned}/${vocabIds.length}`), h('span', { class: 'label' }, 'mots de vocabulaire acquis')),
        h('div', { class: 'card stat' }, h('span', { class: 'value' }, `${ps.learned}/${phraseIds.length}`), h('span', { class: 'label' }, 'phrases acquises')),
        h('div', { class: 'card stat' }, h('span', { class: 'value' }, `${ws.learned}/${wordIds.length}`), h('span', { class: 'label' }, 'mots lus (lecture)')),
      ),
      h('section', { class: 'card', style: { marginTop: '12px' } },
        h('h2', { style: { marginTop: 0 } }, '👉 Prochaine étape'),
        h('a', { class: 'btn primary', href: next.href, id: 'next-step' }, next.text),
        h('p', { class: 'small muted', style: { marginTop: '10px' } },
          todayAnswers ? `Aujourd’hui : ${todayAnswers} réponse(s), dont ${s.history[t].correct} juste(s). Bravo !` : 'Pas encore d’exercice aujourd’hui.'),
      ),
      h('h2', {}, 'Les modules'),
      h('div', { class: 'grid cols-3' },
        tile('#/alphabet', '🔤', 'Alphabet', 'Les 33 lettres, leurs sons, la forme manuscrite et les sons difficiles.'),
        tile('#/lettres', '🎯', 'Entraînement aux lettres', 'Quiz audio et visuels, cartes d’association, répétition espacée.'),
        tile('#/lecture', '📖', 'Lecture de mots', 'Lisez des mots internationaux en cyrillique : métro, restaurant, Moscou…'),
        tile('#/ecriture', '✍️', 'Écriture', 'Tracez les lettres au doigt, puis faites des dictées avec le clavier cyrillique.'),
        tile('#/vocabulaire', '🗂️', 'Vocabulaire', '8 thèmes en cartes mémoire : salutations, nombres, famille, nourriture…'),
        tile('#/phrases', '💬', 'Phrases et dialogues', 'Se présenter, puis jouer des dialogues : au café, demander son chemin…'),
      ),
      h('p', { class: 'small muted', style: { marginTop: '16px' } },
        'Bientôt : grammaire, mode écoute, plan jour par jour sur 12 semaines, statistiques détaillées.'),
    );
  },
};

function tile(href, icon, title, text) {
  return h('a', { class: 'tile', href }, h('div', { class: 'tile-icon' }, icon), h('h3', {}, title), h('p', {}, text));
}
