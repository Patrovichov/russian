/**
 * Module 8 — Mode écoute.
 * De petits textes (data/listening.json) lus phrase par phrase ou en entier,
 * à vitesse réglable (0,5× à 1,2×). Le texte est caché au départ : on écoute
 * d'abord, on répond aux questions de compréhension (en français), puis on
 * vérifie avec le texte et la traduction.
 *  - chaque question est suivie en répétition espacée (id « E:texte#n ») ;
 *  - le meilleur score d'un texte est gardé dans seen['E:texte'] (0-100).
 */
import { h, mount, listenButtons, progressBar, translitEl } from '../core/ui.js';
import { loadData } from '../core/data.js';
import { speak, stop as stopAudio } from '../core/audio.js';
import { recordAnswer } from '../core/storage.js';

export const PASS_SCORE = 75;
const PAUSE_MS = 700; // silence entre deux phrases en lecture continue
const LEVELS = { 1: 'Très facile', 2: 'Facile', 3: 'Un peu plus long' };

/** Meilleur score (0-100) d'un texte, ou null. */
export function textScore(state, id) {
  const v = state.seen[`E:${id}`];
  return typeof v === 'number' ? v : null;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export default {
  title: 'Écoute',
  async render(view, { store, rest }) {
    const { texts } = await loadData('listening');
    let playToken = 0; // incrémenté pour interrompre une lecture continue

    const text = texts.find((t) => t.id === rest[0]);
    if (text) renderText(text);
    else renderIndex();

    /* ---------------- Liste des textes ---------------- */
    function renderIndex() {
      const s = store.get();
      const recommended = texts.find((t) => (textScore(s, t.id) ?? 0) < PASS_SCORE)?.id;
      const done = texts.filter((t) => (textScore(s, t.id) ?? 0) >= PASS_SCORE).length;
      mount(view,
        h('h1', {}, '🎧 Écoute'),
        h('p', {}, 'Écoutez un petit texte ', h('strong', {}, 'sans le lire'), ', répondez aux questions, puis vérifiez avec le texte. Ralentissez la vitesse au début, puis rapprochez-vous de la vitesse normale.'),
        h('p', { class: 'small muted' }, `Textes compris (≥ ${PASS_SCORE} %) : ${done} / ${texts.length}`),
        progressBar(done / texts.length, 'Textes compris'),
        Object.entries(LEVELS).map(([lv, label]) => {
          const list = texts.filter((t) => String(t.level) === lv);
          if (!list.length) return null;
          return [h('h2', {}, `Niveau ${lv} — ${label}`),
            h('div', { class: 'grid cols-3 fill' }, list.map((t) => {
              const sc = textScore(s, t.id);
              return h('a', { class: 'tile', href: `#/ecoute/${t.id}`, dataset: { text: t.id } },
                h('div', { class: 'tile-icon' }, t.emoji),
                h('h3', {}, t.title, ' ', t.id === recommended ? h('span', { class: 'tag g1' }, 'recommandé') : null),
                h('p', {}, `${t.sentences.length} phrases · ${t.questions.length} questions`),
                h('p', { class: 'small', style: { marginTop: '6px' } },
                  sc === null ? 'Pas encore écouté' : `${sc >= PASS_SCORE ? '✅' : '🔁'} Meilleur score : ${sc} %`));
            }))];
        }),
      );
    }

    /* ---------------- Un texte ---------------- */
    function renderText(t) {
      let rate = store.get().settings.listenRate ?? (t.level === 1 ? 0.8 : 0.9);
      let showRu = false;
      let showFr = false;

      /* Vitesse */
      const rateOut = h('output', { id: 'rate-value' }, formatRate(rate));
      const slider = h('input', { type: 'range', min: '0.5', max: '1.2', step: '0.1', value: String(rate), id: 'rate', 'aria-label': 'Vitesse de lecture' });
      slider.addEventListener('input', () => {
        rate = Number(slider.value);
        rateOut.textContent = formatRate(rate);
        store.update((s) => ({ ...s, settings: { ...s.settings, listenRate: rate } }));
      });

      /* Phrases */
      const rows = t.sentences.map((sn, i) => {
        const btn = h('button', { class: 'icon-btn play-one', type: 'button', 'aria-label': `Écouter la phrase ${i + 1}`, onclick: () => playOne(i) }, '▶');
        const ru = h('div', { class: 'ru' }, sn.ru);
        const tr = h('div', { class: 'translit-wrap', hidden: !store.get().settings.showTranslit }, translitEl(sn.ru));
        const fr = h('div', { class: 'fr' }, sn.fr);
        return h('li', { class: 'sentence', dataset: { index: i } }, btn, h('div', { class: 'body' }, ru, tr, fr));
      });
      const list = h('ol', { class: 'sentences' }, rows);
      const applyVisibility = () => {
        list.classList.toggle('hide-ru', !showRu);
        list.classList.toggle('hide-fr', !showFr);
        toggleRu.textContent = showRu ? '🙈 Cacher le texte' : '👁 Afficher le texte';
        toggleFr.textContent = showFr ? '🙈 Cacher la traduction' : '🇫🇷 Afficher la traduction';
      };
      const toggleRu = h('button', { class: 'btn small', type: 'button', id: 'toggle-text', onclick: () => { showRu = !showRu; applyVisibility(); } });
      const toggleFr = h('button', { class: 'btn small', type: 'button', id: 'toggle-fr', onclick: () => { showFr = !showFr; applyVisibility(); } });

      /* Lecture */
      const status = h('span', { class: 'small muted', 'aria-live': 'polite' });
      const playAllBtn = h('button', { class: 'btn primary', type: 'button', id: 'play-all', onclick: playAll }, '▶ Écouter tout le texte');
      const stopBtn = h('button', { class: 'btn', type: 'button', id: 'stop', hidden: true, onclick: stopPlaying }, '⏹ Arrêter');
      const highlight = (i) => rows.forEach((r, j) => r.classList.toggle('current', i === j));

      async function playOne(i) {
        stopPlaying();
        highlight(i);
        await speak(t.sentences[i].ru, { rate });
        highlight(-1);
      }
      async function playAll() {
        const token = ++playToken;
        const alive = () => token === playToken;
        playAllBtn.hidden = true;
        stopBtn.hidden = false;
        for (let i = 0; i < t.sentences.length && alive(); i++) {
          highlight(i);
          status.textContent = `Phrase ${i + 1} / ${t.sentences.length}`;
          const used = await speak(t.sentences[i].ru, { rate });
          if (used === 'none') { status.textContent = 'Pas de voix russe disponible (voir le bandeau en haut).'; break; }
          if (alive()) await wait(PAUSE_MS / Math.min(rate, 1));
        }
        if (alive()) { status.textContent = 'Terminé. Répondez aux questions !'; finishPlaying(); }
      }
      function finishPlaying() {
        highlight(-1);
        playAllBtn.hidden = false;
        stopBtn.hidden = true;
      }
      function stopPlaying() {
        playToken++;
        stopAudio();
        status.textContent = '';
        finishPlaying();
      }

      mount(view,
        h('a', { class: 'btn small ghost', href: '#/ecoute' }, '← Tous les textes'),
        h('h1', {}, `${t.emoji} ${t.title}`),
        h('p', { class: 'muted' }, 'Écoutez 2 ou 3 fois avant d’afficher le texte. Chaque phrase a son bouton ▶.'),
        h('section', { class: 'card listen-controls' },
          h('label', { class: 'rate-label', for: 'rate' }, '🐢 Vitesse ', slider, ' ', rateOut, ' 🐇'),
          h('div', { class: 'btn-row' }, playAllBtn, stopBtn, status)),
        h('div', { class: 'btn-row' }, toggleRu, toggleFr),
        list,
        t.glossary?.length ? h('details', { class: 'card glossary' },
          h('summary', {}, `📒 Petit lexique (${t.glossary.length} mots)`),
          h('div', { class: 'pairs' }, t.glossary.map((g) => h('div', { class: 'pair' },
            h('span', { class: 'ru' }, g.ru), listenButtons(g.ru, { compact: true, label: g.ru }), h('span', { class: 'fr' }, g.fr))))) : null,
        renderQuestions(t, () => { showRu = true; showFr = true; applyVisibility(); }),
      );
      applyVisibility();
    }

    /* ---------------- Questions de compréhension ---------------- */
    function renderQuestions(t, revealAll) {
      let answered = 0;
      let correct = 0;
      const result = h('div', { class: 'feedback', id: 'listening-result', 'aria-live': 'polite' });
      const blocks = t.questions.map((q, n) => {
        const fb = h('div', { class: 'small q-feedback' });
        const opts = q.options.map((o) => h('button', {
          class: 'option', type: 'button', dataset: { value: o },
          onclick: () => answer(o),
        }, o));
        let done = false;
        function answer(value) {
          if (done) return;
          done = true;
          const ok = value === q.answer;
          store.update((s) => recordAnswer(s, `E:${t.id}#${n}`, ok));
          answered++;
          if (ok) correct++;
          opts.forEach((b) => {
            b.disabled = true;
            if (b.dataset.value === q.answer) b.classList.add('correct');
            else if (b.dataset.value === value) b.classList.add('wrong');
          });
          fb.textContent = ok ? '✔ Exact !' : `✘ Réponse : ${q.answer}`;
          if (answered === t.questions.length) finish();
        }
        return h('div', { class: 'question', dataset: { q: n } }, h('p', {}, h('strong', {}, `${n + 1}. ${q.q}`)), h('div', { class: 'options' }, opts), fb);
      });

      function finish() {
        const pct = Math.round((100 * correct) / t.questions.length);
        const prev = textScore(store.get(), t.id);
        store.update((s) => ({ ...s, seen: { ...s.seen, [`E:${t.id}`]: Math.max(prev ?? 0, pct) } }));
        const idx = texts.indexOf(t);
        const next = texts[idx + 1];
        result.className = `feedback ${pct >= PASS_SCORE ? 'ok' : 'ko'}`;
        mount(result,
          h('strong', {}, `${correct} / ${t.questions.length} (${pct} %) — `, pct >= PASS_SCORE ? 'Bien compris ! 🎉' : 'Réécoutez en lisant le texte, puis recommencez.'),
          h('div', { class: 'btn-row' },
            h('button', { class: 'btn small', type: 'button', onclick: revealAll }, '👁 Voir le texte et la traduction'),
            h('button', { class: 'btn small', type: 'button', onclick: () => renderText(t) }, '↻ Recommencer'),
            next ? h('a', { class: 'btn small primary', href: `#/ecoute/${next.id}` }, `Texte suivant : ${next.title} →`) : null));
      }

      return h('section', { class: 'questions' }, h('h2', {}, '❓ Avez-vous compris ?'), blocks, result);
    }

    return () => { playToken++; };
  },
};

function formatRate(r) {
  return `${r.toFixed(1).replace('.', ',')}×`;
}
