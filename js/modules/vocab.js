/**
 * Module 5 — Vocabulaire par thèmes.
 *  - cartes mémoire : russe → français ou français → russe, auto-évaluation
 *    (« je savais » / « à revoir ») reliée à la répétition espacée ;
 *  - liste du thème avec audio, transcription (masquable), genre, formes verbales ;
 *  - révision du jour : tous les mots à revoir, tous thèmes confondus ;
 *  - entraînement aux nombres 0-100 : j'entends un nombre, je l'écris en chiffres.
 * L'accent tonique est toujours affiché (рестора́н).
 */
import { h, mount, listenButtons, chips, progressBar, shuffle, translitEl, toast } from '../core/ui.js';
import { speak, canSpeak } from '../core/audio.js';
import { recordAnswer } from '../core/storage.js';
import { pickSession, boxStats, isDue } from '../core/srs.js';
import { numberToRussian } from '../core/quiz.js';
import { loadVocab } from './writing.js';

const GENDER = { m: 'masculin', f: 'féminin', n: 'neutre', pl: 'pluriel' };
const id = (w) => `V:${w.ru}`;

export default {
  title: 'Vocabulaire',
  async render(view, { store, rest = [] }) {
    const themes = await loadVocab();
    let direction = 'ru-fr';
    let onKey = null;
    const keyHandler = (e) => onKey && onKey(e);
    document.addEventListener('keydown', keyHandler);

    const showTr = () => store.get().settings.showTranslit;
    const translitToggle = () => {
      const cb = h('input', { type: 'checkbox', checked: showTr(), id: 'toggle-translit' });
      cb.addEventListener('change', () => {
        store.update((s) => ({ ...s, settings: { ...s.settings, showTranslit: cb.checked } }));
        document.querySelectorAll('.translit-wrap').forEach((el) => { el.hidden = !cb.checked; });
      });
      return h('label', { class: 'switch' }, cb, 'Afficher la transcription latine');
    };
    const translitWrap = (ru) => h('span', { class: 'translit-wrap', hidden: !showTr() }, translitEl(ru));
    const genderTag = (w) => (w.g ? h('span', { class: 'tag', title: GENDER[w.g] }, w.g === 'pl' ? 'pl.' : w.g) : null);
    const formsLine = (w) => (w.forms
      ? h('div', { class: 'forms-line small' }, Object.entries(w.forms).map(([p, f], i) =>
        [i ? ' · ' : '', h('span', { class: 'muted' }, `${p} `), f, ' ', listenButtons(`${p} ${f}`, { compact: true, label: `${p} ${f}` })]))
      : null);

    /* ---------------- Liste des thèmes ---------------- */
    function renderIndex() {
      onKey = null;
      const cards = store.get().cards;
      const allWords = themes.flatMap((t) => t.words);
      const due = allWords.filter((w) => isDue(cards[id(w)]));
      mount(view,
        h('h1', {}, '🗂️ Vocabulaire par thèmes'),
        h('p', {}, 'Cartes mémoire avec audio. Regardez le mot, essayez de vous souvenir, retournez la carte, puis soyez honnête : les mots « à revoir » reviendront plus souvent.'),
        due.length
          ? h('section', { class: 'card' },
            h('strong', {}, `🔁 ${due.length} mot(s) à revoir aujourd’hui`), ' ',
            h('button', { class: 'btn primary small', type: 'button', id: 'review-due', onclick: () => startCards({ title: 'Révision du jour', words: due }, true) }, 'Réviser maintenant'))
          : null,
        h('div', { class: 'grid cols-2', style: { marginTop: '12px' } }, themes.map((t) => {
          const st = boxStats(t.words.map(id), cards);
          return h('a', { class: 'tile', href: `#/vocabulaire/${t.id}`, dataset: { theme: t.id } },
            h('div', { class: 'tile-icon' }, t.emoji),
            h('h3', {}, t.title),
            h('p', {}, t.description),
            h('p', { class: 'small', style: { margin: '8px 0 4px' } }, `${st.learned} / ${t.words.length} acquis`),
            progressBar(st.learned / t.words.length));
        })));
    }

    /* ---------------- Page d'un thème ---------------- */
    function renderTheme(theme) {
      onKey = null;
      const isNumbers = theme.id === 'nombres';
      mount(view,
        h('a', { class: 'btn small ghost', href: '#/vocabulaire' }, '← Thèmes'),
        h('h1', {}, theme.emoji, ' ', theme.title),
        h('p', { class: 'muted' }, theme.description),
        h('div', { class: 'btn-row' },
          h('button', { class: 'btn primary', type: 'button', id: 'start-cards', onclick: () => startCards(theme) }, '🃏 Cartes mémoire'),
          isNumbers ? h('button', { class: 'btn', type: 'button', id: 'start-numbers', onclick: () => startNumbers(theme) }, '🎧 Nombres à l’oreille') : null),
        h('p', { class: 'small muted' }, 'Sens des cartes :'),
        chips([{ value: 'ru-fr', label: 'Russe → français' }, { value: 'fr-ru', label: 'Français → russe' }], direction, (v) => { direction = v; }),
        translitToggle(),
        h('table', { class: 'vocab-table' }, theme.words.map((w) => {
          const c = store.get().cards[id(w)];
          return h('tr', {},
            h('td', { class: 'ru' }, w.ru, ' ', genderTag(w), h('div', {}, translitWrap(w.ru)), formsLine(w)),
            h('td', {}, listenButtons(w.ru, { compact: true, label: w.ru })),
            h('td', { class: 'fr' }, w.fr, w.note ? h('div', { class: 'small' }, '💡 ', w.note) : null),
            h('td', { class: 'small', title: c ? `boîte ${c.box}` : 'jamais vu' }, c ? (c.box >= 4 ? '🟢' : c.box >= 2 ? '🟡' : '🔴') : '⚪'));
        })));
    }

    /* ---------------- Cartes mémoire ---------------- */
    function startCards(theme, reviewOnly = false) {
      const ids = reviewOnly
        ? theme.words.map(id).slice(0, 20)
        : pickSession(theme.words.map(id), store.get().cards, { size: 10, maxNew: 6 });
      const items = shuffle(ids.map((i) => theme.words.find((w) => id(w) === i)));
      showCard({ theme, items, index: 0, known: 0, again: [] });
    }

    function showCard(session) {
      if (session.index >= session.items.length) return cardsSummary(session);
      const w = session.items[session.index];
      const ruFirst = direction === 'ru-fr';
      let flipped = false;
      const back = h('div', { class: 'back', hidden: true });
      const actions = h('div', { class: 'btn-row', style: { justifyContent: 'center' } });

      const grade = (ok) => {
        store.update((s) => recordAnswer(s, id(w), ok));
        if (ok) session.known++;
        else session.again.push(w);
        session.index++;
        showCard(session);
      };
      const flip = () => {
        if (flipped) return;
        flipped = true;
        back.hidden = false;
        mount(back,
          ruFirst ? h('div', { class: 'big-fr' }, w.fr) : [h('div', { class: 'big-ru' }, w.ru, ' ', genderTag(w)), listenButtons(w.ru, { label: w.ru })],
          ruFirst ? null : h('div', {}, translitWrap(w.ru)),
          formsLine(w),
          w.note ? h('p', { class: 'small muted', style: { marginTop: '8px' } }, '💡 ', w.note) : null);
        if (!ruFirst) speak(w.ru);
        mount(actions,
          h('button', { class: 'btn', type: 'button', id: 'grade-again', onclick: () => grade(false) }, '✘ À revoir'),
          h('button', { class: 'btn primary', type: 'button', id: 'grade-ok', onclick: () => grade(true) }, '✔ Je savais'));
        actions.querySelector('#grade-ok').focus();
      };
      mount(actions, h('button', { class: 'btn primary', type: 'button', id: 'flip', onclick: flip }, '↻ Retourner la carte'));
      onKey = (e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          if (!flipped) { e.preventDefault(); flip(); }
        } else if (flipped && (e.key === '1' || e.key === 'ArrowLeft')) grade(false);
        else if (flipped && (e.key === '2' || e.key === 'ArrowRight')) grade(true);
      };

      const front = ruFirst
        ? [h('div', { class: 'front', id: 'card-front' }, w.ru), genderTag(w), listenButtons(w.ru, { big: true, label: w.ru }), h('div', {}, translitWrap(w.ru))]
        : [h('div', { class: 'front fr', id: 'card-front' }, w.fr), genderTag(w), h('p', { class: 'small muted' }, 'Dites-le en russe à voix haute, puis retournez la carte.')];

      mount(view,
        h('div', { class: 'quiz-head' },
          h('button', { class: 'btn small ghost', type: 'button', onclick: () => (session.theme.id ? renderTheme(session.theme) : renderIndex()) }, '✕ Quitter'),
          progressBar(session.index / session.items.length),
          h('span', { class: 'small muted' }, `${session.index}/${session.items.length}`)),
        h('section', { class: 'card flashcard' }, front, back),
        actions,
        h('p', { class: 'small muted', style: { textAlign: 'center' } }, 'Clavier : Espace pour retourner, puis 1 (à revoir) ou 2 (je savais).'));
      if (ruFirst) speak(w.ru);
    }

    function cardsSummary(session) {
      onKey = null;
      const total = session.items.length;
      mount(view,
        h('h1', {}, '👏 Série terminée'),
        h('section', { class: 'card' },
          h('p', { id: 'score' }, `Je savais : ${session.known} / ${total}`),
          progressBar(total ? session.known / total : 0),
          session.again.length ? [h('h3', {}, 'À revoir bientôt :'),
            h('ul', { class: 'word-list' }, session.again.map((w) => h('li', {}, h('span', { class: 'ru' }, w.ru), listenButtons(w.ru, { compact: true }), h('span', { class: 'fr' }, w.fr))))] : null),
        h('div', { class: 'btn-row' },
          session.theme.id ? h('button', { class: 'btn primary', type: 'button', onclick: () => startCards(session.theme) }, '↻ Encore') : null,
          h('a', { class: 'btn', href: '#/vocabulaire' }, 'Thèmes')));
    }

    /* ---------------- Nombres à l'oreille ---------------- */
    function startNumbers(theme) {
      if (!canSpeak('один')) toast('Pas de voix russe : le nombre sera écrit en russe à la place.');
      // Mélange : nombres de base + nombres composés (21-99).
      const nums = shuffle([...shuffle(theme.words.map((w) => w.n)).slice(0, 5), ...Array.from({ length: 5 }, () => 21 + Math.floor(Math.random() * 79))]);
      numberQuestion({ theme, nums, index: 0, score: 0 });
    }

    function numberQuestion(session) {
      const total = session.nums.length;
      if (session.index >= total) {
        onKey = null;
        mount(view,
          h('h1', {}, '🔢 Terminé'),
          h('section', { class: 'card' }, h('p', { id: 'score' }, `Score : ${session.score} / ${total}`), progressBar(session.score / total)),
          h('div', { class: 'btn-row' },
            h('button', { class: 'btn primary', type: 'button', onclick: () => startNumbers(session.theme) }, '↻ Encore'),
            h('button', { class: 'btn', type: 'button', onclick: () => renderTheme(session.theme) }, 'Retour')));
        return;
      }
      const n = session.nums[session.index];
      const ru = numberToRussian(n, session.theme.words);
      const input = h('input', { type: 'text', inputmode: 'numeric', class: 'answer-input', id: 'number-input', autocomplete: 'off', 'aria-label': 'Le nombre en chiffres' });
      const feedback = h('div', { class: 'feedback', 'aria-live': 'polite' });
      const nextBtn = h('button', { class: 'btn primary', type: 'button', hidden: true, id: 'next-q' }, 'Suivant →');
      let answered = false;
      const check = () => {
        if (answered || !input.value.trim()) return;
        answered = true;
        input.readOnly = true;
        const ok = Number(input.value.trim()) === n;
        if (ok) session.score++;
        // Les nombres de base comptent dans la répétition espacée.
        const base = session.theme.words.find((w) => w.n === n);
        store.update((s) => recordAnswer(s, base ? id(base) : `N:${n}`, ok));
        feedback.className = `feedback ${ok ? 'ok' : 'ko'}`;
        mount(feedback, h('strong', {}, ok ? '✔ Oui ! ' : `✘ C’était ${n}. `), h('span', { class: 'ru', style: { fontSize: '1.3rem' } }, ru), ' ', listenButtons(ru, { compact: true }));
        nextBtn.hidden = false;
        nextBtn.focus();
      };
      const goNext = () => { session.index++; numberQuestion(session); };
      nextBtn.addEventListener('click', goNext);
      onKey = (e) => {
        if (e.key !== 'Enter') return;
        if (!answered && document.activeElement === input) { e.preventDefault(); check(); }
        else if (answered && document.activeElement !== nextBtn) { e.preventDefault(); goNext(); }
      };
      mount(view,
        h('div', { class: 'quiz-head' },
          h('button', { class: 'btn small ghost', type: 'button', onclick: () => renderTheme(session.theme) }, '✕ Quitter'),
          progressBar(session.index / total), h('span', { class: 'small muted' }, `${session.index}/${total}`)),
        h('section', { class: 'card' },
          h('div', { class: 'prompt' },
            h('p', { class: 'muted' }, 'Écoutez le nombre et écrivez-le en chiffres.'),
            canSpeak(ru) ? listenButtons(ru, { big: true }) : h('div', { class: 'reading-word' }, ru)),
          input,
          h('div', { class: 'btn-row' }, h('button', { class: 'btn primary', type: 'button', id: 'number-check', onclick: check }, '✔ Vérifier')),
          feedback, h('div', { class: 'btn-row' }, nextBtn)));
      input.focus();
      speak(ru);
    }

    /* ---------------- Routage interne : #/vocabulaire/<thème> ---------------- */
    const theme = themes.find((t) => t.id === rest[0]);
    if (theme) renderTheme(theme);
    else renderIndex();
    return () => document.removeEventListener('keydown', keyHandler);
  },
};
