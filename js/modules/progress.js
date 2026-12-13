/**
 * Module 10 — Suivi des progrès.
 * Série de jours (actuelle et record), courbe des éléments acquis, activité des
 * 4 dernières semaines, progression par module, mots acquis et mots à revoir,
 * et rappel de l'objectif des 3 mois.
 */
import { h, mount, progressBar, listenButtons } from '../core/ui.js';
import { loadData } from '../core/data.js';
import { computeStreak, bestStreak } from '../core/storage.js';
import { boxStats, isDue, isLearned } from '../core/srs.js';
import { today, addDays, daysBetween, parseISODate } from '../core/dates.js';
import { planStatus } from '../core/plan.js';
import { learnedSeries, activitySeries, totals } from '../core/stats.js';
import { lineChart, columnChart } from '../core/chart.js';
import { loadVocab } from './writing.js';
import { PASS_SCORE as GRAMMAR_PASS } from './grammar.js';
import { PASS_SCORE as LISTEN_PASS } from './listening.js';

const PLAN_DAYS = 84;
const LIST_LIMIT = 60;

const shortDate = (iso) => parseISODate(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const longDate = (iso) => parseISODate(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;

export default {
  title: 'Progrès',
  async render(view, { store }) {
    const [alpha, words, themes, phrases, dialogues, grammar, listening, plan] = await Promise.all([
      loadData('alphabet'), loadData('words-international'), loadVocab(), loadData('phrases'),
      loadData('dialogues'), loadData('grammar'), loadData('listening'), loadData('plan'),
    ]);
    const s = store.get();
    const t = today();
    const tot = totals(s.history);
    const streak = computeStreak(s.history, t);
    const best = Math.max(bestStreak(s.history), streak);
    const goalISO = addDays(s.startDate, PLAN_DAYS);
    const left = daysBetween(t, goalISO);
    const st = planStatus(plan, s.plan, s.startDate, t);

    /* ---------- Progression par module ---------- */
    const ids = (prefix, list, key) => list.map((x) => `${prefix}${key(x)}`);
    const letterIds = ids('L:', alpha.letters, (l) => l.upper);
    const learned = (list) => boxStats(list, s.cards).learned;
    const vocabItems = themes.flatMap((th) => th.words.map((w) => ({ id: `V:${w.ru}`, ru: w.ru, fr: w.fr, src: th.title })));
    const readItems = words.words.map((w) => ({ id: `W:${w.ru}`, ru: w.ru, fr: w.fr, src: 'Lecture' }));
    const phraseItems = phrases.sections.flatMap((sec) => sec.phrases.map((p) => ({ id: `P:${p.ru}`, ru: p.ru, fr: p.fr, src: 'Phrases' })));
    const modules = [
      { icon: '🔤', name: 'Alphabet : fiches consultées', href: '#/alphabet', n: alpha.letters.filter((l) => s.seen[`L:${l.upper}`]).length, of: 33 },
      { icon: '🎯', name: 'Lettres acquises', href: '#/lettres', n: learned(letterIds), of: 33 },
      { icon: '📖', name: 'Mots lus (lecture)', href: '#/lecture', n: learned(readItems.map((x) => x.id)), of: readItems.length },
      { icon: '✍️', name: 'Lettres bien tracées', href: '#/ecriture', n: learned(ids('WR:', alpha.letters, (l) => l.upper)), of: 33 },
      { icon: '🗂️', name: 'Mots de vocabulaire', href: '#/vocabulaire', n: learned(vocabItems.map((x) => x.id)), of: vocabItems.length },
      { icon: '💬', name: 'Phrases utiles', href: '#/phrases', n: learned(phraseItems.map((x) => x.id)), of: phraseItems.length },
      { icon: '🎭', name: 'Dialogues joués', href: '#/phrases', n: dialogues.dialogues.filter((d) => s.seen[`DLG:${d.id}`]).length, of: dialogues.dialogues.length },
      { icon: '🧩', name: `Fiches de grammaire réussies (≥ ${GRAMMAR_PASS} %)`, href: '#/grammaire', n: grammar.lessons.filter((l) => (s.seen[`G:${l.id}`] ?? 0) >= GRAMMAR_PASS).length, of: grammar.lessons.length },
      { icon: '🎧', name: `Textes compris (≥ ${LISTEN_PASS} %)`, href: '#/ecoute', n: listening.texts.filter((x) => (s.seen[`E:${x.id}`] ?? 0) >= LISTEN_PASS).length, of: listening.texts.length },
      { icon: '📅', name: 'Jours du plan terminés', href: '#/plan', n: st.doneDays, of: PLAN_DAYS },
    ];

    /* ---------- Mots acquis / à revoir ---------- */
    const items = [...vocabItems, ...readItems, ...phraseItems];
    const acquired = items.filter((x) => isLearned(s.cards[x.id]));
    const toReview = items.filter((x) => s.cards[x.id] && isDue(s.cards[x.id], t))
      .sort((a, b) => s.cards[a.id].box - s.cards[b.id].box);
    const wordList = (list, id) => (list.length
      ? h('ul', { class: 'word-list compact', id }, list.slice(0, LIST_LIMIT).map((x) => h('li', {},
        h('span', { class: 'ru' }, x.ru), listenButtons(x.ru, { compact: true, single: true, label: x.ru }), h('span', { class: 'fr' }, x.fr))),
      list.length > LIST_LIMIT ? h('li', { class: 'muted small' }, `… et ${list.length - LIST_LIMIT} autres`) : null)
      : h('p', { class: 'muted', id }, 'Aucun pour le moment.'));

    /* ---------- Graphiques ---------- */
    const lSeries = learnedSeries(s.history, s.startDate, t);
    const lineData = lSeries.map((p) => ({ label: shortDate(p.date), title: longDate(p.date), value: p.value }));
    const aSeries = activitySeries(s.history, t, 28);
    const colData = aSeries.map((p) => ({
      label: shortDate(p.date), title: longDate(p.date), value: p.value, correct: p.correct, tasks: p.tasks,
    }));
    const lineBox = h('div', { id: 'chart-learned' });
    const colBox = h('div', { id: 'chart-activity' });
    const draw = () => {
      lineChart(lineBox, {
        data: lineData, height: 220, ariaLabel: `Éléments acquis au fil des jours : ${lineData.at(-1).value} aujourd’hui.`,
        format: (d) => plural(d.value, 'élément acquis', 'éléments acquis'),
      });
      columnChart(colBox, {
        data: colData, height: 170, ariaLabel: `Réponses par jour sur les 28 derniers jours : ${tot.answers} au total depuis le début.`,
        format: (d) => (d.value ? `${plural(d.value, 'réponse', 'réponses')}, ${d.correct} juste${d.correct > 1 ? 's' : ''}` : 'Aucune réponse')
          + (d.tasks ? ` · ${plural(d.tasks, 'tâche cochée', 'tâches cochées')}` : ''),
      });
    };
    const table = (head, rows) => h('details', { class: 'table-view' }, h('summary', {}, 'Voir les valeurs en tableau'),
      h('div', { class: 'table-scroll' }, h('table', { class: 'simple' },
        h('thead', {}, h('tr', {}, head.map((c) => h('th', {}, c)))),
        h('tbody', {}, rows.map((r) => h('tr', {}, r.map((c) => h('td', {}, String(c)))))))));

    mount(view,
      h('h1', {}, '📈 Mes progrès'),
      h('section', { class: 'card goal-card' },
        h('p', { style: { margin: 0 } }, h('strong', {}, '🎯 Objectif dans 3 mois : '), 'vous présenter et tenir une conversation simple en russe.'),
        h('p', { class: 'small muted' },
          left > 0 ? `Échéance : ${parseISODate(goalISO).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })} — encore ${plural(left, 'jour', 'jours')}.` : 'Les 3 mois sont écoulés : bravo pour le chemin parcouru, continuez !',
          ` Plan : ${st.doneDays} / ${PLAN_DAYS} jours terminés.`),
        progressBar(st.doneDays / PLAN_DAYS, 'Jours du plan terminés')),
      h('div', { class: 'grid cols-3 stats-row' },
        stat(`🔥 ${streak}`, streak > 1 ? 'jours d’affilée' : 'jour d’affilée', 'stat-streak'),
        stat(`🏆 ${best}`, 'meilleure série', 'stat-best'),
        stat(String(tot.activeDays), tot.activeDays > 1 ? 'jours travaillés' : 'jour travaillé', 'stat-days'),
        stat(String(tot.answers), 'réponses données', 'stat-answers'),
        stat(tot.rate === null ? '–' : `${tot.rate} %`, 'de bonnes réponses', 'stat-rate'),
        stat(String(acquired.length), 'mots et phrases acquis', 'stat-acquired')),

      h('section', { class: 'card' },
        h('h2', { style: { marginTop: 0 } }, 'Éléments acquis au fil des jours'),
        h('p', { class: 'small muted' }, 'Lettres, mots, phrases, exercices… tout ce qui est arrivé en boîte 4 ou 5 de la répétition espacée. Survolez ou touchez la courbe pour voir un jour.'),
        lineBox,
        table(['Date', 'Éléments acquis'], lSeries.filter((p) => s.history[p.date]?.learned !== undefined || p === lSeries.at(-1)).map((p) => [longDate(p.date), p.value]))),

      h('section', { class: 'card' },
        h('h2', { style: { marginTop: 0 } }, 'Activité des 4 dernières semaines'),
        h('p', { class: 'small muted' }, 'Nombre de réponses aux exercices, jour par jour.'),
        colBox,
        table(['Date', 'Réponses', 'Justes', 'Tâches cochées'], aSeries.filter((p) => p.value || p.tasks).map((p) => [longDate(p.date), p.value, p.correct, p.tasks]))),

      h('h2', {}, 'Par module'),
      h('section', { class: 'card module-progress' }, modules.map((m) => h('a', { class: 'mod-row', href: m.href },
        h('span', { class: 'mod-name' }, `${m.icon} ${m.name}`),
        h('span', { class: 'mod-count' }, `${m.n} / ${m.of}`),
        progressBar(m.n / m.of, m.name)))),

      h('div', { class: 'grid cols-2', style: { marginTop: '12px' } },
        h('section', { class: 'card' },
          h('h2', { style: { marginTop: 0 } }, `🔁 À revoir aujourd’hui (${toReview.length})`),
          h('p', { class: 'small muted' }, 'Les plus fragiles d’abord. Révisez-les dans Vocabulaire, Lecture ou Phrases.'),
          wordList(toReview, 'list-review'),
          toReview.length ? h('a', { class: 'btn small', href: '#/vocabulaire' }, 'Réviser le vocabulaire →') : null),
        h('section', { class: 'card' },
          h('h2', { style: { marginTop: 0 } }, `✅ Acquis (${acquired.length})`),
          h('p', { class: 'small muted' }, 'Mots et phrases réussis plusieurs fois, à des jours différents.'),
          wordList(acquired, 'list-acquired'))),
    );

    // Les graphiques se dessinent à la largeur réelle, et se redessinent si elle change.
    draw();
    let lastWidth = lineBox.clientWidth;
    const ro = new ResizeObserver(() => {
      if (Math.abs(lineBox.clientWidth - lastWidth) > 4) { lastWidth = lineBox.clientWidth; draw(); }
    });
    ro.observe(lineBox);
    return () => ro.disconnect();
  },
};

function stat(value, label, id) {
  return h('div', { class: 'card stat' }, h('span', { class: 'value', id }, value), h('span', { class: 'label' }, label));
}
