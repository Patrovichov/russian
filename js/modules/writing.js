/**
 * Module 4 — Écriture.
 *  1. Copie guidée : on trace chaque lettre au doigt ou à la souris sur un canvas,
 *     par-dessus un modèle (manuscrit ou imprimé), puis de mémoire (modèle caché).
 *     Le tracé est évalué (couverture + précision, voir core/trace.js).
 *  2. Dictée : on entend un mot, on le tape en cyrillique (clavier virtuel fourni).
 *     Correction lettre par lettre ; répétition espacée sur les mots ratés.
 */
import { h, mount, listenButtons, chips, progressBar, shuffle, cyrillicKeyboard, toast } from '../core/ui.js';
import { loadData } from '../core/data.js';
import { speak, canSpeak } from '../core/audio.js';
import { recordAnswer } from '../core/storage.js';
import { pickSession } from '../core/srs.js';
import { diffChars } from '../core/quiz.js';
import { normalizeAnswer, stripStress } from '../core/text.js';
import { traceScore, alphaMask } from '../core/trace.js';
import { highlightLetter } from './alphabet.js';

/** Charge tous les thèmes de vocabulaire (partagé avec d'autres modules). */
export async function loadVocab() {
  const { themes } = await loadData('vocab/index');
  return Promise.all(themes.map((id) => loadData(`vocab/${id}`)));
}

export default {
  title: 'Écriture',
  async render(view, { store, params }) {
    const [{ letters }, intl, themes] = await Promise.all([loadData('alphabet'), loadData('words-international'), loadVocab()]);
    await document.fonts.load('100px "Marck Script"', 'Жж').catch(() => {});
    let tab = params.vue === 'dictee' ? 'dictee' : 'copie';
    let cleanupTab = null;
    let onKey = null;
    const keyHandler = (e) => onKey && onKey(e);
    document.addEventListener('keydown', keyHandler);
    const content = h('div');

    const switchTab = (t) => {
      tab = t;
      if (cleanupTab) cleanupTab();
      cleanupTab = null;
      onKey = null;
      cleanupTab = t === 'copie' ? renderCopy() : renderDictationMenu();
    };

    mount(view,
      h('h1', {}, '✍️ Écriture'),
      chips([{ value: 'copie', label: '✏️ Copie guidée' }, { value: 'dictee', label: '🎧 Dictée' }], tab, switchTab),
      content);

    /* ================= 1. Copie guidée ================= */
    function renderCopy() {
      let current = 0;
      let opts = { lower: false, script: true, showModel: true };
      let strokes = []; // [[{x,y}, …], …] en pixels CSS
      let size = { w: 0, h: 0 };

      const wrap = h('div', { class: 'trace-wrap' });
      const modelCv = h('canvas', { 'aria-hidden': 'true' });
      const inkCv = h('canvas', { class: 'ink', 'aria-label': 'Zone de tracé : dessinez la lettre ici', role: 'img' });
      wrap.append(modelCv, inkCv);
      const result = h('div', { class: 'feedback', 'aria-live': 'polite' });
      const info = h('div');
      const picker = h('div', { class: 'letter-picker' });

      const glyph = () => (opts.lower ? letters[current].lower : letters[current].upper);
      const font = () => `${opts.lower ? 0.62 : 0.72}px`; // facteur appliqué à la hauteur
      const fontFor = (H) => `${Math.round(H * parseFloat(font()))}px ${opts.script ? '"Marck Script", cursive' : '"Segoe UI", Roboto, Arial, sans-serif'}`;
      const inkWidth = (H) => Math.max(4, H * 0.04);

      /** Dessine le modèle et les lignes d'écriture (comme un cahier). */
      function drawModel(ctx, W, H, { guides = true, alpha = 0.28 } = {}) {
        ctx.clearRect(0, 0, W, H);
        const cs = getComputedStyle(document.documentElement);
        if (guides) {
          ctx.strokeStyle = cs.getPropertyValue('--border');
          ctx.lineWidth = 1;
          for (const r of [0.28, 0.5, 0.78]) {
            ctx.beginPath(); ctx.moveTo(0, H * r); ctx.lineTo(W, H * r); ctx.stroke();
          }
        }
        if (!opts.showModel && guides) return;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = cs.getPropertyValue('--text');
        ctx.font = fontFor(H);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(glyph(), W / 2, H * 0.78);
        ctx.globalAlpha = 1;
      }

      function setupCanvas(cv) {
        const r = wrap.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        cv.width = Math.round(r.width * dpr);
        cv.height = Math.round(r.height * dpr);
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        return ctx;
      }

      function drawStrokes(ctx, width, color) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (const s of strokes) {
          ctx.beginPath();
          s.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
          if (s.length === 1) ctx.lineTo(s[0].x + 0.1, s[0].y);
          ctx.stroke();
        }
      }

      function redraw() {
        const r = wrap.getBoundingClientRect();
        size = { w: r.width, h: r.height };
        drawModel(setupCanvas(modelCv), size.w, size.h);
        const ink = setupCanvas(inkCv);
        drawStrokes(ink, inkWidth(size.h), getComputedStyle(document.documentElement).getPropertyValue('--primary'));
      }

      /* --- Dessin au doigt / à la souris (Pointer Events) --- */
      let drawing = null;
      const pos = (e) => {
        const r = inkCv.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
      };
      inkCv.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        inkCv.setPointerCapture(e.pointerId);
        drawing = [pos(e)];
        strokes.push(drawing);
        redraw();
      });
      inkCv.addEventListener('pointermove', (e) => {
        if (!drawing) return;
        for (const ev of e.getCoalescedEvents?.() || [e]) drawing.push(pos(ev));
        redraw();
      });
      const end = () => { drawing = null; };
      inkCv.addEventListener('pointerup', end);
      inkCv.addEventListener('pointercancel', end);

      /** Compare le tracé au modèle, sur des canvas hors écran à faible résolution. */
      function evaluate() {
        if (!strokes.length) {
          toast('Tracez d’abord la lettre dans le cadre.');
          return;
        }
        const W = Math.round(size.w);
        const H = Math.round(size.h);
        const off = () => {
          const c = document.createElement('canvas');
          c.width = W; c.height = H;
          return c.getContext('2d', { willReadFrequently: true });
        };
        const keepModel = opts.showModel;
        opts.showModel = true;
        const m = off();
        drawModel(m, W, H, { guides: false, alpha: 1 });
        const mz = off();
        drawModel(mz, W, H, { guides: false, alpha: 1 });
        mz.strokeStyle = '#000';
        mz.lineWidth = inkWidth(H) * 2.2; // zone tolérée autour du modèle
        mz.lineJoin = 'round';
        mz.font = fontFor(H);
        mz.textAlign = 'center';
        mz.strokeText(glyph(), W / 2, H * 0.78);
        opts.showModel = keepModel;
        const ink = off();
        drawStrokes(ink, inkWidth(H), '#000');
        const fat = off();
        drawStrokes(fat, inkWidth(H) * 3, '#000');
        const get = (ctx) => alphaMask(ctx.getImageData(0, 0, W, H));
        const res = traceScore({ model: get(m), modelZone: get(mz), ink: get(ink), inkFat: get(fat) });

        const l = letters[current];
        store.update((s) => recordAnswer(s, `WR:${l.upper}`, res.stars >= 2));
        const msg = ['Essayez encore : suivez bien la forme grise.', 'Pas mal ! Recommencez pour être plus précis.', 'Bien ! Essayez maintenant de mémoire (modèle caché).', 'Excellent ! 🎉'][res.stars];
        result.className = `feedback ${res.stars >= 2 ? 'ok' : 'ko'}`;
        mount(result,
          h('div', { class: 'stars', id: 'trace-stars' }, '★'.repeat(res.stars) + '☆'.repeat(3 - res.stars)),
          h('div', {}, msg),
          h('div', { class: 'small' }, `Forme couverte : ${Math.round(res.coverage * 100)} % · Tracé dans la forme : ${Math.round(res.precision * 100)} %`));
        renderPicker();
      }

      function clear() {
        strokes = [];
        mount(result);
        result.className = 'feedback';
        redraw();
      }

      function select(i) {
        current = (i + letters.length) % letters.length;
        clear();
        renderPicker();
        renderInfo();
      }

      function renderPicker() {
        const cards = store.get().cards;
        mount(picker, letters.map((l, i) => h('button', {
          type: 'button', 'aria-pressed': String(i === current), class: cards[`WR:${l.upper}`]?.correct ? 'done' : '',
          title: cards[`WR:${l.upper}`]?.correct ? 'Déjà réussie' : '', onclick: () => select(i),
        }, l.upper)));
      }

      function renderInfo() {
        const l = letters[current];
        mount(info,
          h('p', { style: { textAlign: 'center' } },
            h('span', { class: 'ru', style: { fontSize: '1.4rem' } }, `${l.upper} ${l.lower}`), ' — ', l.sound, h('br'),
            h('span', { class: 'small muted' }, 'Mot exemple : '), highlightLetter(l.example.word, l.lower), ' ',
            listenButtons(l.example.word, { compact: true })),
          l.script ? h('p', { class: 'note warn small' }, '✍️ ', l.script) : null);
      }

      const toggle = (label, key, on, off) => {
        const b = h('button', { class: 'chip', type: 'button', 'aria-pressed': String(!!opts[key]) }, opts[key] ? on : off);
        b.addEventListener('click', () => {
          opts[key] = !opts[key];
          b.setAttribute('aria-pressed', String(!!opts[key]));
          b.textContent = opts[key] ? on : off;
          clear();
        });
        return b;
      };

      mount(content,
        h('p', {}, 'Tracez la lettre par-dessus le modèle gris, avec le doigt ou la souris. Puis cachez le modèle et écrivez-la de mémoire. Écrire à la main aide énormément à mémoriser !'),
        picker,
        h('div', { class: 'chips', style: { justifyContent: 'center' } },
          toggle('casse', 'lower', 'minuscule', 'MAJUSCULE'),
          toggle('style', 'script', '✍️ manuscrit', '🖨️ imprimé'),
          toggle('modèle', 'showModel', '👁️ modèle visible', '🙈 de mémoire')),
        wrap,
        h('div', { class: 'btn-row', style: { justifyContent: 'center' } },
          h('button', { class: 'btn', type: 'button', onclick: clear }, '🧽 Effacer'),
          h('button', { class: 'btn primary', type: 'button', id: 'trace-check', onclick: evaluate }, '✔ Vérifier'),
          h('button', { class: 'btn', type: 'button', onclick: () => select(current + 1) }, 'Suivante →')),
        result,
        info);
      renderPicker();
      renderInfo();
      requestAnimationFrame(redraw);
      const ro = new ResizeObserver(() => redraw());
      ro.observe(wrap);
      return () => ro.disconnect();
    }

    /* ================= 2. Dictée ================= */
    function dictationSources() {
      const isWord = (w) => !/[…?!.,]/.test(w.ru);
      const vocabWords = themes.flatMap((t) => t.words.filter(isWord).map((w) => ({ ...w, theme: t.id })));
      const all = [...vocabWords, ...intl.words.map((w) => ({ ...w, theme: 'intl' }))];
      const short = all.filter((w) => !/\s/.test(w.ru) && stripStress(w.ru).length <= 5);
      return [
        { id: 'courts', label: '🐣 Mots courts', words: short },
        { id: 'intl', label: '🌍 Mots internationaux', words: all.filter((w) => w.theme === 'intl') },
        ...themes.map((t) => ({ id: t.id, label: `${t.emoji} ${t.title}`, words: vocabWords.filter((w) => w.theme === t.id) })),
      ];
    }

    function renderDictationMenu() {
      const sources = dictationSources();
      mount(content,
        h('p', {}, 'Écoutez un mot, puis écrivez-le en cyrillique. Un clavier russe s’affiche sous la zone de réponse. Les majuscules, l’accent tonique et la différence е/ё ne comptent pas.'),
        canSpeak('тест') ? null : h('p', { class: 'note warn' }, '🔇 Aucune voix russe ni MP3 disponible : la dictée affichera la traduction pour vous guider. Voir Réglages pour installer une voix.'),
        h('h2', {}, 'Choisissez une liste'),
        h('div', { class: 'grid cols-3' }, sources.map((src) => h('button', {
          class: 'tile', type: 'button', style: { textAlign: 'left', cursor: 'pointer', font: 'inherit' }, dataset: { source: src.id },
          onclick: () => startDictation(src),
        }, h('h3', {}, src.label), h('p', {}, `${src.words.length} mots`)))));
    }

    function startDictation(src) {
      const ids = pickSession(src.words.map((w) => `D:${w.ru}`), store.get().cards, { size: 8, maxNew: 5 });
      const items = shuffle(ids.map((id) => src.words.find((w) => `D:${w.ru}` === id)));
      dictationQuestion({ src, items, index: 0, score: 0, missed: [] });
    }

    function dictationQuestion(session) {
      if (session.index >= session.items.length) return dictationSummary(session);
      const w = session.items[session.index];
      const noAudio = !canSpeak(w.ru);
      const input = h('input', { type: 'text', class: 'answer-input', id: 'dictee-input', lang: 'ru', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Votre réponse en cyrillique' });
      const warn = h('p', { class: 'small', style: { color: 'var(--ko)', minHeight: '1.2em' } });
      input.addEventListener('input', () => {
        warn.textContent = /[a-z]/i.test(input.value) ? 'Attention : vous tapez en lettres latines. Utilisez le clavier cyrillique ci-dessous.' : '';
      });
      const hint = h('p', { class: 'muted' });
      const hintBtn = h('button', { class: 'btn small ghost', type: 'button' }, '💡 Indice');
      let hintLevel = 0;
      hintBtn.addEventListener('click', () => {
        hintLevel++;
        const n = [...stripStress(w.ru)].length;
        hint.textContent = hintLevel === 1 ? `${n} lettres · sens : ${w.fr}` : `${n} lettres · sens : ${w.fr} · commence par « ${stripStress(w.ru)[0]} »`;
        if (hintLevel >= 2) hintBtn.disabled = true;
      });
      if (noAudio) hint.textContent = `Sens : ${w.fr}`;
      const feedback = h('div', { class: 'feedback', 'aria-live': 'polite' });
      const nextBtn = h('button', { class: 'btn primary', type: 'button', hidden: true, id: 'next-q' }, 'Suivant →');
      let answered = false;

      const check = () => {
        if (answered || !input.value.trim()) return;
        answered = true;
        input.readOnly = true;
        const expected = normalizeAnswer(w.ru);
        const given = normalizeAnswer(input.value);
        const ok = expected === given;
        store.update((s) => recordAnswer(s, `D:${w.ru}`, ok));
        if (ok) session.score++;
        else session.missed.push(w);
        feedback.className = `feedback ${ok ? 'ok' : 'ko'}`;
        mount(feedback,
          h('strong', {}, ok ? '✔ Parfait ! ' : '✘ Presque… Voici la correction :'),
          ok ? null : h('div', { class: 'diff', id: 'diff' }, diffChars(expected, given).map((d) =>
            h('span', { class: d.status, title: { wrong: `vous avez écrit « ${d.got} »`, missing: 'lettre oubliée', extra: 'lettre en trop', ok: '' }[d.status] }, d.ch))),
          h('div', {}, h('span', { class: 'ru', style: { fontSize: '1.4rem' } }, w.ru), ' = ', w.fr, ' ', listenButtons(w.ru, { compact: true })));
        nextBtn.hidden = false;
        nextBtn.focus();
      };
      const goNext = () => { session.index++; dictationQuestion(session); };
      nextBtn.addEventListener('click', goNext);
      onKey = (e) => {
        if (e.key !== 'Enter') return;
        // preventDefault : sinon, comme check() donne le focus au bouton « Suivant »,
        // le navigateur « clique » aussitôt dessus avec cette même touche Entrée.
        if (!answered && document.activeElement === input) { e.preventDefault(); check(); }
        else if (answered && document.activeElement !== nextBtn) { e.preventDefault(); goNext(); }
      };

      mount(content,
        h('div', { class: 'quiz-head' },
          h('button', { class: 'btn small ghost', type: 'button', onclick: () => { onKey = null; renderDictationMenu(); } }, '✕ Quitter'),
          progressBar(session.index / session.items.length),
          h('span', { class: 'small muted' }, `${session.index}/${session.items.length}`)),
        h('section', { class: 'card' },
          h('div', { class: 'prompt' },
            h('p', { class: 'muted' }, 'Écoutez et écrivez le mot en cyrillique.'),
            listenButtons(w.ru, { big: true }), ' ', hintBtn, hint),
          input, warn,
          h('div', { class: 'btn-row' }, h('button', { class: 'btn primary', type: 'button', id: 'dictee-check', onclick: check }, '✔ Vérifier')),
          cyrillicKeyboard(input),
          feedback,
          h('div', { class: 'btn-row' }, nextBtn)));
      input.focus();
      speak(w.ru);
    }

    function dictationSummary(session) {
      onKey = null;
      const total = session.items.length;
      mount(content,
        h('section', { class: 'card' },
          h('h2', { style: { marginTop: 0 } }, session.score === total ? '🏆 Sans faute !' : '👏 Dictée terminée'),
          h('p', { id: 'score' }, `Score : ${session.score} / ${total}`),
          progressBar(session.score / total),
          session.missed.length ? [h('h3', {}, 'À revoir :'),
            h('ul', { class: 'word-list' }, session.missed.map((w) => h('li', {}, h('span', { class: 'ru' }, w.ru), listenButtons(w.ru, { compact: true }), h('span', { class: 'fr' }, w.fr))))] : null),
        h('div', { class: 'btn-row' },
          h('button', { class: 'btn primary', type: 'button', onclick: () => startDictation(session.src) }, '↻ Encore'),
          h('button', { class: 'btn', type: 'button', onclick: renderDictationMenu }, 'Autre liste')));
    }

    switchTab(tab);
    return () => {
      if (cleanupTab) cleanupTab();
      document.removeEventListener('keydown', keyHandler);
    };
  },
};
