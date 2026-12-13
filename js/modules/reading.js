/**
 * Module 3 — Lecture de mots internationaux.
 * On lit un mot écrit en cyrillique (рестора́н, метро́…), on le prononce à voix
 * haute, puis on devine ce qu'il veut dire. Correction avec audio.
 *  - niveaux 1-2 : choix multiples ; niveaux 3-4 : réponse libre (tolérance aux fautes) ;
 *  - répétition espacée : les mots ratés reviennent plus souvent ;
 *  - mode « liste » pour parcourir et écouter tous les mots d'un niveau.
 */
import { h, mount, listenButtons, progressBar, translitEl, shuffle } from '../core/ui.js';
import { loadData } from '../core/data.js';
import { speak } from '../core/audio.js';
import { recordAnswer } from '../core/storage.js';
import { pickSession, boxStats } from '../core/srs.js';
import { buildOptions, matchAnswer } from '../core/quiz.js';
import { normalizeFrench } from '../core/text.js';

const SESSION_SIZE = 8;
const FREE_TEXT_FROM_LEVEL = 3;

export default {
  title: 'Lecture de mots',
  async render(view, { store, params }) {
    const { words, levels } = await loadData('words-international');
    const id = (w) => `W:${w.ru}`;
    const ofLevel = (lv) => words.filter((w) => w.level === lv);
    let onKey = null;
    const keyHandler = (e) => onKey && onKey(e);
    document.addEventListener('keydown', keyHandler);

    const translitToggle = () => {
      const cb = h('input', { type: 'checkbox', checked: store.get().settings.showTranslit, id: 'toggle-translit' });
      cb.addEventListener('change', () => {
        store.update((s) => ({ ...s, settings: { ...s.settings, showTranslit: cb.checked } }));
        document.querySelectorAll('.translit-wrap').forEach((el) => { el.hidden = !cb.checked; });
      });
      return h('label', { class: 'switch' }, cb, 'Afficher la transcription latine');
    };
    const translitWrap = (ru) => h('span', { class: 'translit-wrap', hidden: !store.get().settings.showTranslit }, translitEl(ru));

    /* ---------------- Menu des niveaux ---------------- */
    function renderMenu() {
      onKey = null;
      const cards = store.get().cards;
      // Niveau recommandé : le premier dont moins de 70 % des mots sont acquis.
      const recommended = levels.find((lv) => {
        const ws = ofLevel(lv.level);
        return boxStats(ws.map(id), cards).learned < 0.7 * ws.length;
      })?.level ?? levels.at(-1).level;

      mount(view,
        h('h1', {}, '📖 Lecture de mots'),
        h('p', {}, 'Ces mots ressemblent au français ou à l’anglais : une fois déchiffrés, vous les comprenez ! Lisez chaque mot à voix haute, ', h('strong', {}, 'puis'), ' écoutez pour vérifier, et devinez son sens.'),
        h('p', { class: 'note' }, '💡 La voyelle accentuée est marquée d’un accent (рестора́н) : prononcez-la plus fort et plus longue. Rappel : un о non accentué se dit « a ».'),
        translitToggle(),
        h('div', { class: 'grid cols-2' }, levels.map((lv) => {
          const ws = ofLevel(lv.level);
          const st = boxStats(ws.map(id), cards);
          return h('section', { class: 'card', dataset: { level: lv.level } },
            h('h2', { style: { marginTop: 0 } }, lv.label, ' ', lv.level === recommended ? h('span', { class: 'tag g1' }, 'recommandé') : null),
            h('p', { class: 'muted small' }, lv.description),
            h('p', { class: 'small' }, `${st.learned} / ${ws.length} mots acquis`),
            progressBar(st.learned / ws.length),
            h('div', { class: 'btn-row' },
              h('button', { class: 'btn primary', type: 'button', onclick: () => startSession(lv.level) }, '▶ S’entraîner'),
              h('button', { class: 'btn', type: 'button', onclick: () => renderList(lv) }, '📋 Voir la liste')));
        })),
      );
    }

    /* ---------------- Liste d'un niveau ---------------- */
    function renderList(lv) {
      onKey = null;
      mount(view,
        h('button', { class: 'btn small ghost', type: 'button', onclick: renderMenu }, '← Niveaux'),
        h('h1', {}, `${lv.label} : tous les mots`),
        h('p', { class: 'muted' }, 'Essayez de lire chaque mot avant d’afficher sa traduction.'),
        translitToggle(),
        h('ul', { class: 'word-list' }, ofLevel(lv.level).map((w) => {
          const fr = h('span', { class: 'fr', hidden: true }, w.fr, w.note ? h('span', { class: 'small' }, ` — ${w.note}`) : null);
          const reveal = h('button', { class: 'btn small', type: 'button' }, 'Traduction');
          reveal.addEventListener('click', () => { fr.hidden = false; reveal.remove(); });
          return h('li', {}, h('span', { class: 'ru' }, w.ru), listenButtons(w.ru, { compact: true, label: w.ru }), translitWrap(w.ru), reveal, fr);
        })),
      );
    }

    /* ---------------- Séance d'entraînement ---------------- */
    function startSession(level) {
      const pool = ofLevel(level);
      const ids = pickSession(pool.map(id), store.get().cards, { size: SESSION_SIZE, maxNew: 5 });
      const items = shuffle(ids.map((i) => pool.find((w) => id(w) === i)));
      const session = { level, pool, items, index: 0, score: 0, missed: [] };
      nextWord(session);
    }

    function nextWord(session) {
      if (session.index >= session.items.length) return renderSummary(session);
      const w = session.items[session.index];
      const free = session.level >= FREE_TEXT_FROM_LEVEL;
      const feedback = h('div', { class: 'feedback', 'aria-live': 'polite' });
      const nextBtn = h('button', { class: 'btn primary', type: 'button', hidden: true, id: 'next-q' }, 'Suivant →');
      let answered = false;

      function finish(result, given) {
        if (answered) return;
        answered = true;
        const ok = !!result;
        store.update((s) => recordAnswer(s, id(w), ok));
        if (ok) session.score++;
        else session.missed.push(w);
        feedback.className = `feedback ${ok ? 'ok' : 'ko'}`;
        mount(feedback,
          h('strong', {}, ok ? (result === 'close' ? '✔ Oui (attention à l’orthographe) ! ' : '✔ Bravo ! ') : given ? '✘ Non. ' : 'La réponse : '),
          h('span', { class: 'ru' }, w.ru), ' = ', h('strong', {}, w.fr), ' ',
          listenButtons(w.ru, { compact: true }),
          h('br'), translitEl(w.ru),
          w.note ? h('div', { class: 'small', style: { marginTop: '4px' } }, '💡 ', w.note) : null);
        speak(w.ru);
        nextBtn.hidden = false;
        nextBtn.focus();
      }

      let answerZone;
      let optionButtons = [];
      if (free) {
        const input = h('input', { type: 'text', id: 'answer', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'Votre réponse en français', style: { flex: '1 1 200px' } });
        const form = h('form', { class: 'btn-row', style: { margin: 0 } },
          input,
          h('button', { class: 'btn primary', type: 'submit' }, 'Valider'),
          h('button', { class: 'btn ghost', type: 'button', onclick: () => finish(false, '') }, 'Je ne sais pas'));
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          if (answered || !input.value.trim()) return;
          input.disabled = true;
          finish(matchAnswer(input.value, [w.fr, ...(w.accept || [])], normalizeFrench), input.value);
        });
        answerZone = h('div', { class: 'field' }, h('label', { for: 'answer' }, 'Que veut dire ce mot ?'), form);
        setTimeout(() => input.focus(), 0);
      } else {
        // Les distracteurs viennent du même niveau.
        const options = buildOptions(w.fr, session.pool.map((x) => x.fr), [], 4);
        optionButtons = options.map((opt, i) => {
          const b = h('button', { class: 'option', type: 'button', dataset: { value: opt } }, h('span', { class: 'muted small' }, `${i + 1}. `), opt);
          b.addEventListener('click', () => {
            if (answered) return;
            optionButtons.forEach((x) => {
              x.disabled = true;
              if (x.dataset.value === w.fr) x.classList.add('correct');
              else if (x === b) x.classList.add('wrong');
            });
            finish(opt === w.fr, opt);
          });
          return b;
        });
        answerZone = h('div', {}, h('p', { class: 'muted' }, 'Que veut dire ce mot ?'), h('div', { class: 'options' }, optionButtons));
      }

      const goNext = () => { session.index++; nextWord(session); };
      nextBtn.addEventListener('click', goNext);
      onKey = (e) => {
        if (!answered && !free && /^[1-4]$/.test(e.key)) optionButtons[Number(e.key) - 1]?.click();
        else if (answered && e.key === 'Enter' && document.activeElement !== nextBtn) goNext();
      };

      mount(view,
        h('div', { class: 'quiz-head' },
          h('button', { class: 'btn small ghost', type: 'button', onclick: renderMenu }, '✕ Quitter'),
          progressBar(session.index / session.items.length),
          h('span', { class: 'small muted' }, `${session.index}/${session.items.length}`)),
        h('section', { class: 'card' },
          h('div', { class: 'prompt' },
            h('p', { class: 'muted' }, '1. Lisez ce mot à voix haute. 2. Écoutez pour vérifier.'),
            h('div', { class: 'reading-word', id: 'reading-word' }, w.ru),
            h('div', { style: { margin: '10px 0' } }, translitWrap(w.ru)),
            listenButtons(w.ru, { big: true })),
          answerZone, feedback, h('div', { class: 'btn-row' }, nextBtn)),
      );
    }

    function renderSummary(session) {
      onKey = null;
      const total = session.items.length;
      mount(view,
        h('h1', {}, session.score === total ? '🏆 Parfait !' : '👏 Séance terminée'),
        h('section', { class: 'card' },
          h('p', { id: 'score' }, `Score : ${session.score} / ${total}`),
          progressBar(session.score / total),
          session.missed.length
            ? [h('h3', { style: { marginTop: '14px' } }, 'À relire :'),
              h('ul', { class: 'word-list' }, session.missed.map((w) => h('li', {},
                h('span', { class: 'ru' }, w.ru), listenButtons(w.ru, { compact: true }), h('span', { class: 'fr' }, w.fr))))]
            : null),
        h('div', { class: 'btn-row' },
          h('button', { class: 'btn primary', type: 'button', onclick: () => startSession(session.level) }, '↻ Encore'),
          h('button', { class: 'btn', type: 'button', onclick: renderMenu }, 'Niveaux')),
      );
    }

    // ?niveau=N lance directement une séance de ce niveau (liens du plan).
    if (levels.some((lv) => String(lv.level) === params.niveau)) startSession(Number(params.niveau));
    else renderMenu();
    return () => document.removeEventListener('keydown', keyHandler);
  },
};
