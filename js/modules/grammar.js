/**
 * Module 7 — Grammaire minimale.
 * Des fiches très courtes, sans jargon (data/grammar.json), chacune suivie
 * d'exercices : compléter un trou (« gap ») ou choisir la bonne traduction (« choose »).
 *  - chaque exercice est suivi en répétition espacée (id « G:leçon#n ») ;
 *  - le meilleur score de chaque fiche est gardé dans seen['G:leçon'] (0-100) ;
 *  - une fiche est « réussie » à partir de 80 %.
 */
import { h, mount, listenButtons, progressBar, translitEl, shuffle } from '../core/ui.js';
import { loadData } from '../core/data.js';
import { speak } from '../core/audio.js';
import { recordAnswer } from '../core/storage.js';

export const PASS_SCORE = 80;

/** Meilleur score (0-100) d'une fiche, ou null si jamais faite. */
export function lessonScore(state, id) {
  const v = state.seen[`G:${id}`];
  return typeof v === 'number' ? v : null;
}

/** Phrase d'un exercice « gap » avec le trou rempli (pour l'audio et la correction). */
const fillGap = (ex, word = ex.answer) => ex.ru.replace('___', word);

export default {
  title: 'Grammaire',
  async render(view, { store, rest }) {
    const { lessons } = await loadData('grammar');
    let onKey = null;
    const keyHandler = (e) => onKey && onKey(e);
    document.addEventListener('keydown', keyHandler);

    const lesson = lessons.find((l) => l.id === rest[0]);
    if (lesson) renderLesson(lesson);
    else renderIndex();

    /* ---------------- Liste des fiches ---------------- */
    function renderIndex() {
      onKey = null;
      const s = store.get();
      const recommended = lessons.find((l) => (lessonScore(s, l.id) ?? 0) < PASS_SCORE)?.id;
      const done = lessons.filter((l) => (lessonScore(s, l.id) ?? 0) >= PASS_SCORE).length;
      mount(view,
        h('h1', {}, '🧩 Grammaire minimale'),
        h('p', {}, 'Juste ce qu’il faut pour construire vos premières phrases. Chaque fiche se lit en 3 minutes, puis quelques exercices pour vérifier.'),
        h('p', { class: 'small muted' }, `Fiches réussies (≥ ${PASS_SCORE} %) : ${done} / ${lessons.length}`),
        progressBar(done / lessons.length, 'Fiches réussies'),
        h('div', { class: 'grid cols-2', style: { marginTop: '14px' } }, lessons.map((l, i) => {
          const sc = lessonScore(s, l.id);
          return h('a', { class: 'tile', href: `#/grammaire/${l.id}`, dataset: { lesson: l.id } },
            h('div', { class: 'tile-icon' }, l.emoji),
            h('h3', {}, `${i + 1}. ${l.title} `, l.id === recommended ? h('span', { class: 'tag g1' }, 'recommandé') : null),
            h('p', {}, l.summary),
            h('p', { class: 'small', style: { marginTop: '6px' } },
              sc === null ? 'Pas encore faite' : `${sc >= PASS_SCORE ? '✅' : '🔁'} Meilleur score : ${sc} %`));
        })),
      );
    }

    /* ---------------- Une fiche ---------------- */
    function renderLesson(l) {
      onKey = null;
      const idx = lessons.indexOf(l);
      const sc = lessonScore(store.get(), l.id);
      mount(view,
        h('a', { class: 'btn small ghost', href: '#/grammaire' }, '← Toutes les fiches'),
        h('h1', {}, `${l.emoji} ${l.title}`),
        h('p', { class: 'lead' }, h('strong', {}, l.summary)),
        h('section', { class: 'card grammar-explain' }, l.explain.map((p) => h('p', {}, p))),
        l.table ? h('div', { class: 'table-scroll' }, h('table', { class: 'simple' },
          h('thead', {}, h('tr', {}, l.table.headers.map((c) => h('th', {}, c)))),
          h('tbody', {}, l.table.rows.map((r) => h('tr', {}, r.map((c, i) => (i === 0 && !/[а-яё]/i.test(c)
            ? h('th', {}, c)
            : h('td', { class: 'ru' }, c, ' ', i > 0 && /[а-яё]/i.test(c) ? listenButtons(c, { compact: true, single: true, label: c }) : null)))))))) : null,
        h('h2', {}, 'Exemples'),
        h('div', { class: 'pairs' }, l.examples.map((e) => h('div', { class: 'pair' },
          h('span', { class: 'ru' }, e.ru), listenButtons(e.ru, { compact: true, label: e.ru }),
          h('span', { class: 'fr' }, e.fr, e.note ? h('span', { class: 'small' }, ` — ${e.note}`) : null)))),
        h('div', { class: 'btn-row' },
          h('button', { class: 'btn primary', type: 'button', id: 'start-exercises', onclick: () => startExercises(l) },
            `✏️ Exercices (${l.exercises.length})`),
          sc !== null ? h('span', { class: 'small muted' }, `Meilleur score : ${sc} %`) : null),
        h('div', { class: 'btn-row' },
          idx > 0 ? h('a', { class: 'btn small ghost', href: `#/grammaire/${lessons[idx - 1].id}` }, `← ${lessons[idx - 1].title}`) : null,
          idx < lessons.length - 1 ? h('a', { class: 'btn small ghost', href: `#/grammaire/${lessons[idx + 1].id}` }, `${lessons[idx + 1].title} →`) : null),
      );
    }

    /* ---------------- Exercices ---------------- */
    function startExercises(l) {
      const items = l.exercises.map((ex, n) => ({ ex, n }));
      const session = { l, items: shuffle(items), index: 0, score: 0, missed: [] };
      nextExercise(session);
    }

    function nextExercise(session) {
      if (session.index >= session.items.length) return renderSummary(session);
      const { ex, n } = session.items[session.index];
      const feedback = h('div', { class: 'feedback', 'aria-live': 'polite' });
      const nextBtn = h('button', { class: 'btn primary', type: 'button', hidden: true, id: 'next-q' }, 'Suivant →');
      const correct = ex.type === 'gap' ? fillGap(ex) : ex.answer;
      let answered = false;

      const gapEl = h('span', { class: 'gap' }, '___');
      const prompt = ex.type === 'gap'
        ? h('div', { class: 'prompt' },
          h('div', { class: 'gram-sentence' }, ex.ru.split('___')[0], gapEl, ex.ru.split('___')[1]),
          h('p', { class: 'muted' }, `« ${ex.fr} »`))
        : h('div', { class: 'prompt' },
          h('p', { class: 'small muted' }, 'Comment dit-on en russe :'),
          h('div', { class: 'gram-fr' }, `« ${ex.fr} »`));

      const optionEls = shuffle(ex.options).map((o, i) => h('button', {
        class: `option ${ex.type === 'gap' ? 'ru-opt' : 'ru-sentence'}`, type: 'button', dataset: { value: o },
        onclick: () => choose(o),
      }, h('span', { class: 'kbd' }, String(i + 1)), ' ', o));

      function choose(value) {
        if (answered) return;
        answered = true;
        const ok = value === ex.answer;
        store.update((s) => recordAnswer(s, `G:${session.l.id}#${n}`, ok));
        if (ok) session.score++;
        else session.missed.push(ex);
        optionEls.forEach((b) => {
          b.disabled = true;
          if (b.dataset.value === ex.answer) b.classList.add('correct');
          else if (b.dataset.value === value) b.classList.add('wrong');
        });
        if (ex.type === 'gap') { gapEl.textContent = ex.answer; gapEl.classList.add('filled'); }
        feedback.className = `feedback ${ok ? 'ok' : 'ko'}`;
        mount(feedback,
          h('strong', {}, ok ? '✔ Bravo ! ' : '✘ Non. '),
          h('span', { class: 'ru' }, correct), ' ', listenButtons(correct, { compact: true }),
          h('br'), translitEl(correct),
          ex.hint ? h('div', { class: 'small', style: { marginTop: '4px' } }, '💡 ', ex.hint) : null);
        speak(correct);
        nextBtn.hidden = false;
        nextBtn.focus();
      }
      nextBtn.addEventListener('click', () => { session.index++; nextExercise(session); });

      onKey = (e) => {
        if (e.target.closest?.('input, textarea')) return;
        if (!answered && /^[1-9]$/.test(e.key) && optionEls[+e.key - 1]) optionEls[+e.key - 1].click();
        else if (answered && e.key === 'Enter') { e.preventDefault(); nextBtn.click(); }
      };

      mount(view,
        h('div', { class: 'quiz-head' },
          h('button', { class: 'btn small ghost', type: 'button', onclick: () => renderLesson(session.l) }, '← Fiche'),
          progressBar(session.index / session.items.length, 'Avancement'),
          h('span', { class: 'small' }, `${session.index + 1} / ${session.items.length}`)),
        prompt,
        h('div', { class: 'options one-col' }, optionEls),
        feedback,
        h('div', { class: 'btn-row' }, nextBtn),
      );
    }

    function renderSummary(session) {
      onKey = null;
      const pct = Math.round((100 * session.score) / session.items.length);
      const prev = lessonScore(store.get(), session.l.id);
      store.update((s) => ({ ...s, seen: { ...s.seen, [`G:${session.l.id}`]: Math.max(prev ?? 0, pct) } }));
      const idx = lessons.indexOf(session.l);
      const next = lessons[idx + 1];
      mount(view,
        h('h1', {}, pct >= PASS_SCORE ? '🎉 Fiche réussie !' : '🔁 Encore un petit effort'),
        h('p', { class: 'big-score', id: 'grammar-score' }, `${session.score} / ${session.items.length} (${pct} %)`),
        session.missed.length ? h('section', { class: 'card' },
          h('h2', { style: { marginTop: 0 } }, 'À retenir'),
          h('div', { class: 'pairs' }, session.missed.map((ex) => {
            const c = ex.type === 'gap' ? fillGap(ex) : ex.answer;
            return h('div', { class: 'pair' }, h('span', { class: 'ru' }, c), listenButtons(c, { compact: true }), h('span', { class: 'fr' }, ex.fr));
          }))) : null,
        h('div', { class: 'btn-row' },
          h('button', { class: 'btn', type: 'button', onclick: () => startExercises(session.l) }, '↻ Recommencer'),
          h('button', { class: 'btn ghost', type: 'button', onclick: () => renderLesson(session.l) }, '📄 Relire la fiche'),
          next && pct >= PASS_SCORE ? h('a', { class: 'btn primary', href: `#/grammaire/${next.id}` }, `Fiche suivante : ${next.title} →`) : null,
          !next || pct < PASS_SCORE ? h('a', { class: 'btn ghost', href: '#/grammaire' }, 'Toutes les fiches') : null),
      );
    }

    return () => document.removeEventListener('keydown', keyHandler);
  },
};
