/**
 * Module 2 — Entraînement aux lettres.
 * Trois exercices, tous reliés à la répétition espacée (Leitner, voir core/srs.js) :
 *   1. « J'entends → je choisis la lettre » : on entend le mot exemple, une lettre
 *      y est masquée, on choisit laquelle ;
 *   2. « Je vois → je choisis le son » : on voit la lettre, on choisit son son ;
 *   3. « Associer » : jeu de cartes, relier 5 lettres à leurs 5 sons.
 * Les lettres ratées retournent en boîte 1 et reviennent donc plus souvent.
 */
import { h, mount, listenButtons, chips, progressBar, shuffle, toast } from '../core/ui.js';
import { loadData } from '../core/data.js';
import { speak, canSpeak } from '../core/audio.js';
import { recordAnswer } from '../core/storage.js';
import { pickSession, boxStats } from '../core/srs.js';
import { buildOptions, maskLetter } from '../core/quiz.js';
import { highlightLetter } from './alphabet.js';

const SESSION_SIZE = 10;
const MODES = {
  audio: { icon: '🎧', title: 'J’entends → je choisis la lettre', text: 'Écoutez le mot et retrouvez la lettre cachée.' },
  visual: { icon: '👀', title: 'Je vois → je choisis le son', text: 'Une lettre s’affiche : quel son fait-elle ?' },
  match: { icon: '🃏', title: 'Associer lettres et sons', text: 'Reliez 5 lettres à leurs sons, le plus vite possible.' },
};

export default {
  title: 'Entraînement aux lettres',
  async render(view, { store, params }) {
    const { letters, groups } = await loadData('alphabet');
    const byUpper = Object.fromEntries(letters.map((l) => [l.upper, l]));
    const id = (l) => `L:${l.upper}`;
    // ?groupe=amies|fausses|nouvelles présélectionne un groupe (liens du plan).
    let set = groups.some((g) => g.id === params.groupe) ? params.groupe : 'toutes';
    let onKey = null; // raccourcis clavier de la question en cours

    const keyHandler = (e) => onKey && onKey(e);
    document.addEventListener('keydown', keyHandler);

    // Ordre pédagogique des nouveautés : amies, puis fausses amies, puis nouvelles.
    const groupRank = Object.fromEntries(groups.map((g, i) => [g.id, i]));
    const lettersOfSet = () => (set === 'toutes' ? letters : letters.filter((l) => l.group === set))
      .slice()
      .sort((a, b) => groupRank[a.group] - groupRank[b.group]);

    /* ---------------- Menu ---------------- */
    function renderMenu() {
      onKey = null;
      const cards = store.get().cards;
      const all = letters.map(id);
      const st = boxStats(all, cards);
      const modeTiles = Object.entries(MODES).map(([key, m]) =>
        h('button', { class: 'tile', type: 'button', style: { textAlign: 'left', cursor: 'pointer', font: 'inherit' }, dataset: { mode: key }, onclick: () => startSession(key) },
          h('div', { class: 'tile-icon' }, m.icon), h('h3', {}, m.title), h('p', {}, m.text)));

      mount(view,
        h('h1', {}, '🎯 Entraînement aux lettres'),
        h('p', {}, 'Chaque séance dure 2 à 3 minutes. Les lettres que vous ratez reviennent plus souvent ; celles que vous maîtrisez s’espacent (1, 3, 7 puis 14 jours).'),
        h('section', { class: 'card' },
          h('h2', { style: { marginTop: 0 } }, 'Mes boîtes de révision'),
          h('div', { class: 'boxes' },
            h('div', { class: 'b' }, h('div', { class: 'n' }, st.new), h('div', { class: 'l' }, 'nouvelles')),
            st.boxes.map((n, i) => h('div', { class: 'b' }, h('div', { class: 'n' }, n), h('div', { class: 'l' }, `boîte ${i + 1}`)))),
          h('div', { class: 'mini-letters', 'aria-label': 'État de chaque lettre' },
            letters.map((l) => h('span', { title: `${l.upper} : ${cards[id(l)] ? `boîte ${cards[id(l)].box}` : 'jamais vue'}`, dataset: { box: cards[id(l)]?.box || 0 } }, l.upper))),
          h('p', { class: 'small muted', style: { marginTop: '8px' } }, `🔴 à revoir · 🟡 en cours · 🟢 acquises (${st.learned}/33)`),
        ),
        h('h2', {}, 'Lettres à travailler'),
        chips([{ value: 'toutes', label: 'Toutes' }, ...groups.map((g) => ({ value: g.id, label: `${g.emoji} ${g.label}` }))], set, (v) => { set = v; }),
        h('h2', {}, 'Choisissez un exercice'),
        h('div', { class: 'grid cols-3' }, modeTiles),
      );
    }

    /* ---------------- Séance ---------------- */
    function startSession(mode) {
      const pool = lettersOfSet();
      const ids = pickSession(pool.map(id), store.get().cards, { size: SESSION_SIZE, maxNew: 5 });
      const items = shuffle(ids.map((i) => byUpper[i.slice(2)]));
      const session = { mode, pool, items, index: 0, score: 0, missed: [] };
      if (mode === 'audio' && !canSpeak('тест')) toast('Pas de voix russe : le mot sera aussi affiché en entier après la réponse.');
      if (mode === 'match') nextMatchRound(session);
      else nextQuestion(session);
    }

    /** Enregistre la réponse dans la progression. */
    function record(session, letter, correct) {
      store.update((s) => recordAnswer(s, id(letter), correct));
      if (correct) session.score++;
      else if (!session.missed.includes(letter)) session.missed.push(letter);
    }

    function header(session, total, done) {
      const quit = h('button', { class: 'btn small ghost', type: 'button', onclick: renderMenu }, '✕ Quitter');
      return h('div', { class: 'quiz-head' }, quit, progressBar(done / total), h('span', { class: 'small muted' }, `${done}/${total}`));
    }

    /** Questions des modes « audio » et « visuel ». */
    function nextQuestion(session) {
      if (session.index >= session.items.length) return renderSummary(session);
      const l = session.items[session.index];
      const audioMode = session.mode === 'audio';
      const poolValues = audioMode ? letters.map((x) => x.upper) : letters.map((x) => x.short);
      const answer = audioMode ? l.upper : l.short;
      const conf = audioMode ? l.confusions : (l.confusions || []).map((c) => byUpper[c].short);
      const options = buildOptions(answer, poolValues, conf, 4);
      const feedback = h('div', { class: 'feedback', 'aria-live': 'polite' });
      const nextBtn = h('button', { class: 'btn primary', type: 'button', hidden: true, id: 'next-q' }, 'Suivant →');
      let answered = false;

      const optionButtons = options.map((opt, i) => {
        const label = audioMode ? byUpper[opt].lower : opt;
        const b = h('button', { class: `option${audioMode ? ' letter-opt' : ''}`, type: 'button', dataset: { value: opt } }, h('span', { class: 'muted small' }, `${i + 1}. `), label);
        b.addEventListener('click', () => choose(opt));
        return b;
      });

      function choose(opt) {
        if (answered) return;
        answered = true;
        const ok = opt === answer;
        record(session, l, ok);
        optionButtons.forEach((b) => {
          b.disabled = true;
          if (b.dataset.value === answer) b.classList.add('correct');
          else if (b.dataset.value === opt) b.classList.add('wrong');
        });
        feedback.className = `feedback ${ok ? 'ok' : 'ko'}`;
        mount(feedback,
          h('strong', {}, ok ? '✔ Bravo ! ' : '✘ Pas tout à fait. '),
          h('span', { class: 'ru' }, `${l.upper} ${l.lower}`), ' se prononce ', l.sound, '. ',
          h('br'), 'Exemple : ', h('span', { class: 'ru' }, highlightLetter(l.example.word, l.lower)), ` (${l.example.fr}) `,
          listenButtons(l.example.word, { compact: true }));
        if (!audioMode) speak(l.example.word);
        nextBtn.hidden = false;
        nextBtn.focus();
      }

      const goNext = () => { session.index++; nextQuestion(session); };
      nextBtn.addEventListener('click', goNext);
      onKey = (e) => {
        if (!answered && /^[1-4]$/.test(e.key)) optionButtons[Number(e.key) - 1]?.click();
        else if (answered && e.key === 'Enter' && document.activeElement !== nextBtn) goNext();
      };

      let prompt;
      if (audioMode) {
        const m = maskLetter(l.example.word, l.lower);
        prompt = h('div', { class: 'prompt' },
          h('p', { class: 'muted' }, 'Écoutez le mot. Quelle lettre manque ?'),
          h('div', { class: 'masked ru' }, m.before, h('span', { class: 'gap' }, '_'), m.after),
          h('p', { class: 'small muted' }, `(${l.example.fr})`),
          listenButtons(l.example.word, { big: true }));
      } else {
        prompt = h('div', { class: 'prompt' },
          h('p', { class: 'muted' }, 'Quel son fait cette lettre ?'),
          h('div', { class: 'big-letter' }, l.upper, ' ', l.lower));
      }

      mount(view,
        header(session, session.items.length, session.index),
        h('section', { class: 'card' }, prompt, h('div', { class: 'options' }, optionButtons), feedback, h('div', { class: 'btn-row' }, nextBtn)),
        h('p', { class: 'small muted' }, 'Astuce clavier : touches 1 à 4 pour répondre, Entrée pour continuer.'),
      );
      if (audioMode) speak(l.example.word);
    }

    /** Jeu d'association : manches de 5 paires. */
    function nextMatchRound(session) {
      onKey = null;
      const start = session.index;
      const round = session.items.slice(start, start + 5);
      if (!round.length) return renderSummary(session);
      const failed = new Set();
      let selected = null; // { side, letter, el }
      let remaining = round.length;

      const make = (l, side) => {
        const b = h('button', { class: `option${side === 'L' ? ' letter-opt' : ''}`, type: 'button', dataset: { letter: l.upper, side } },
          side === 'L' ? `${l.upper} ${l.lower}` : l.short);
        b.addEventListener('click', () => pick(l, side, b));
        return b;
      };
      const left = shuffle(round).map((l) => make(l, 'L'));
      const right = shuffle(round).map((l) => make(l, 'R'));

      function pick(l, side, el) {
        if (el.classList.contains('done')) return;
        if (!selected || selected.side === side) {
          if (selected) selected.el.classList.remove('selected');
          selected = { side, letter: l, el };
          el.classList.add('selected');
          return;
        }
        // Une lettre et un son sont sélectionnés : on vérifie la paire.
        const letterSel = side === 'L' ? l : selected.letter;
        const soundSel = side === 'R' ? l : selected.letter;
        const pair = [selected.el, el];
        selected.el.classList.remove('selected');
        selected = null;
        if (letterSel === soundSel) {
          pair.forEach((b) => { b.classList.add('done', 'correct'); b.disabled = true; });
          speak(letterSel.example.word);
          record(session, letterSel, !failed.has(letterSel));
          if (--remaining === 0) {
            session.index += round.length;
            setTimeout(() => nextMatchRound(session), 900);
          }
        } else {
          failed.add(letterSel); // la lettre choisie a été mal associée
          pair.forEach((b) => { b.classList.add('shake', 'wrong'); setTimeout(() => b.classList.remove('shake', 'wrong'), 450); });
        }
      }

      mount(view,
        header(session, session.items.length, start),
        h('section', { class: 'card' },
          h('p', { class: 'muted', style: { textAlign: 'center' } }, 'Touchez une lettre, puis le son qui lui correspond.'),
          h('div', { class: 'match' }, h('div', { class: 'col' }, left), h('div', { class: 'col' }, right))),
      );
    }

    /* ---------------- Bilan ---------------- */
    function renderSummary(session) {
      onKey = null;
      const total = session.items.length;
      mount(view,
        h('h1', {}, session.score === total ? '🏆 Parfait !' : '👏 Séance terminée'),
        h('section', { class: 'card' },
          h('p', { id: 'score' }, `Score : ${session.score} / ${total}`),
          progressBar(session.score / total),
          session.missed.length
            ? [h('h3', { style: { marginTop: '14px' } }, 'À revoir (elles reviendront bientôt) :'),
              h('div', { class: 'pairs' }, session.missed.map((l) => h('div', { class: 'pair' },
                h('span', { class: 'ru' }, `${l.upper} ${l.lower}`), h('span', { class: 'fr' }, l.sound),
                h('span', { class: 'ru' }, l.example.word), listenButtons(l.example.word, { compact: true }))))]
            : h('p', { style: { marginTop: '12px' } }, 'Aucune erreur, bravo !'),
        ),
        h('div', { class: 'btn-row' },
          h('button', { class: 'btn primary', type: 'button', onclick: () => startSession(session.mode) }, '↻ Nouvelle séance'),
          h('button', { class: 'btn', type: 'button', onclick: renderMenu }, 'Changer d’exercice')),
      );
    }

    // ?mode=audio|visual|match lance directement l'exercice (liens du plan).
    if (MODES[params.mode]) startSession(params.mode);
    else renderMenu();
    return () => document.removeEventListener('keydown', keyHandler);
  },
};
