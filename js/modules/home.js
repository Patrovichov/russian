/**
 * Page d'accueil « Aujourd'hui » : rappel de l'objectif des 3 mois, séance du
 * jour tirée du plan de 12 semaines (cases à cocher), série de jours et
 * accès à tous les modules.
 */
import { h, mount, progressBar } from '../core/ui.js';
import { loadData } from '../core/data.js';
import { computeStreak } from '../core/storage.js';
import { boxStats, isDue } from '../core/srs.js';
import { today, addDays, daysBetween, parseISODate } from '../core/dates.js';
import { planStatus, isDayDone, paceMessage } from '../core/plan.js';
import { dayCard } from './plan.js';
import { loadVocab } from './writing.js';

export const PLAN_DAYS = 84; // 12 semaines

/** Date lisible : « 7 mars 2027 ». */
export const longDate = (iso) => parseISODate(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

export default {
  title: 'Aujourd’hui',
  async render(view, { store }) {
    const [alpha, themes, phrases, plan] = await Promise.all([
      loadData('alphabet'), loadVocab(), loadData('phrases'), loadData('plan'),
    ]);
    const s = store.get();
    const t = today();

    const goalISO = addDays(s.startDate, PLAN_DAYS);
    const left = daysBetween(t, goalISO);
    const calDay = Math.min(PLAN_DAYS, Math.max(1, daysBetween(s.startDate, t) + 1));
    const st = planStatus(plan, s.plan, s.startDate, t);
    const d = st.days[st.current];

    const ls = boxStats(alpha.letters.map((l) => `L:${l.upper}`), s.cards);
    const vocabIds = themes.flatMap((th) => th.words.map((w) => `V:${w.ru}`));
    const vs = boxStats(vocabIds, s.cards);
    const phraseIds = phrases.sections.flatMap((sec) => sec.phrases.map((p) => `P:${p.ru}`));
    const ps = boxStats(phraseIds, s.cards);
    const due = Object.values(s.cards).filter((c) => isDue(c, t)).length;

    // Lien « prendre de l'avance » quand la séance du jour est finie.
    const next = st.days[d.index + 1];
    const aheadLink = next ? h('a', { class: 'btn', href: `#/plan/${next.week}/${next.day}`, id: 'go-ahead' }, `En forme ? Jour suivant : ${next.data.title} →`) : null;
    const streakEl = h('span', { class: 'value', id: 'streak' });
    const streakLabel = h('span', { class: 'label' });
    const updateStreak = () => {
      const n = computeStreak(store.get().history, today());
      streakEl.textContent = `🔥 ${n}`;
      streakLabel.textContent = n > 1 ? 'jours d’affilée' : 'jour d’affilée';
    };
    updateStreak();
    const updateAhead = () => {
      if (aheadLink) aheadLink.hidden = !isDayDone(store.get().plan, d);
      updateStreak();
    };
    updateAhead();

    mount(view,
      h('h1', {}, 'Приве́т ! Aujourd’hui 👋'),
      h('section', { class: 'card goal-card' },
        h('p', { style: { margin: 0 } }, h('strong', {}, '🎯 Objectif : '),
          `vous présenter et tenir une conversation simple d’ici le ${longDate(goalISO)}`,
          left > 0 ? ` (encore ${left} jour${left > 1 ? 's' : ''}).` : '. Le délai est atteint : continuez à pratiquer !'),
        h('p', { class: 'small muted' }, `Jour ${calDay} sur ${PLAN_DAYS} du calendrier · ${st.doneDays} jour${st.doneDays > 1 ? 's' : ''} du plan terminé${st.doneDays > 1 ? 's' : ''}. `,
          st.finished ? 'Plan terminé ! 🎓' : paceMessage(st.delta)),
        progressBar(st.doneDays / PLAN_DAYS, 'Jours du plan terminés')),
      st.finished
        ? h('section', { class: 'card' }, h('h2', { style: { marginTop: 0 } }, '🎓 Les 12 semaines sont terminées !'),
          h('p', {}, 'Continuez à faire vivre votre russe : révisions du jour, écoute à vitesse normale, et rejouez les dialogues.'),
          h('a', { class: 'btn primary', href: '#/vocabulaire' }, 'Révisions du jour'))
        : dayCard(store, d, { heading: `Séance du jour : ${d.data.title}`, onChange: updateAhead }),
      h('div', { class: 'btn-row' }, aheadLink, h('a', { class: 'btn ghost', href: '#/plan' }, '📅 Tout le plan')),
      h('div', { class: 'grid cols-3 stats-row' },
        h('div', { class: 'card stat' }, streakEl, streakLabel),
        h('div', { class: 'card stat' }, h('span', { class: 'value' }, `🔁 ${due}`), h('span', { class: 'label' }, 'éléments à réviser aujourd’hui')),
        h('div', { class: 'card stat' }, h('span', { class: 'value' }, `${ls.learned}/33`), h('span', { class: 'label' }, 'lettres acquises')),
        h('div', { class: 'card stat' }, h('span', { class: 'value' }, `${vs.learned}/${vocabIds.length}`), h('span', { class: 'label' }, 'mots acquis')),
        h('div', { class: 'card stat' }, h('span', { class: 'value' }, `${ps.learned}/${phraseIds.length}`), h('span', { class: 'label' }, 'phrases acquises')),
        h('a', { class: 'card stat tile', href: '#/progres' }, h('span', { class: 'value' }, '📈'), h('span', { class: 'label' }, 'Voir tous mes progrès')),
      ),
      h('h2', {}, 'Tous les modules'),
      h('div', { class: 'grid cols-3' },
        tile('#/alphabet', '🔤', 'Alphabet', 'Les 33 lettres, leurs sons, la forme manuscrite et les sons difficiles.'),
        tile('#/lettres', '🎯', 'Entraînement aux lettres', 'Quiz audio et visuels, cartes d’association, répétition espacée.'),
        tile('#/lecture', '📖', 'Lecture de mots', 'Lisez des mots internationaux en cyrillique : métro, restaurant, Moscou…'),
        tile('#/ecriture', '✍️', 'Écriture', 'Tracez les lettres au doigt, puis faites des dictées avec le clavier cyrillique.'),
        tile('#/vocabulaire', '🗂️', 'Vocabulaire', '8 thèmes en cartes mémoire : salutations, nombres, famille, nourriture…'),
        tile('#/phrases', '💬', 'Phrases et dialogues', 'Se présenter, puis jouer des dialogues : au café, demander son chemin…'),
        tile('#/grammaire', '🧩', 'Grammaire', '9 fiches très courtes, sans jargon, avec exercices.'),
        tile('#/ecoute', '🎧', 'Écoute', 'Petits textes à vitesse réglable et questions de compréhension.'),
        tile('#/progres', '📈', 'Progrès', 'Série, courbe de progression, mots acquis et à revoir.'),
      ),
    );
  },
};

function tile(href, icon, title, text) {
  return h('a', { class: 'tile', href }, h('div', { class: 'tile-icon' }, icon), h('h3', {}, title), h('p', {}, text));
}
