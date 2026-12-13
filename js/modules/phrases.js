/**
 * Module 6 — Phrases utiles et dialogues.
 *  - Phrases (présentation d'abord) : audio, traduction masquable, « répète après moi »
 *    (reconnaissance vocale si le navigateur la propose), entraînement français → russe
 *    avec répétition espacée.
 *  - Dialogues : audio ligne par ligne ou en entier (voix différentes par personnage),
 *    traduction masquable, et jeu de rôle : vous dites les répliques d'un personnage.
 */
import { h, mount, listenButtons, chips, progressBar, shuffle, translitEl, toast } from '../core/ui.js';
import { loadData } from '../core/data.js';
import { speak, stop as stopAudio } from '../core/audio.js';
import { recordAnswer } from '../core/storage.js';
import { pickSession, boxStats } from '../core/srs.js';
import { similarity } from '../core/quiz.js';
import { normalizeAnswer } from '../core/text.js';
import { isRecognitionSupported, listenOnce } from '../core/speech.js';

const pid = (p) => `P:${p.ru}`;

/** Évalue une prononciation reconnue par rapport au texte attendu. */
export function gradeSpeech(expected, alternatives) {
  const target = normalizeAnswer(expected);
  let best = { text: alternatives[0] || '', score: 0 };
  for (const alt of alternatives) {
    const score = similarity(target, normalizeAnswer(alt));
    if (score > best.score) best = { text: alt, score };
  }
  const level = best.score >= 0.85 ? 'good' : best.score >= 0.6 ? 'mid' : 'bad';
  return { ...best, level };
}

/**
 * Bouton « 🎤 Répète après moi » : fait écouter le modèle, puis écoute l'utilisateur
 * et affiche ce qui a été compris, avec une appréciation.
 * onResult(level) est appelé après chaque essai reconnu.
 */
function repeatAfterMe(text, { voice, onResult } = {}) {
  const out = h('div', { class: 'rec-result', hidden: true, 'aria-live': 'polite' });
  const btn = h('button', { class: 'btn small', type: 'button', title: 'Écoutez, puis répétez : le site vous écoute' }, '🎤 Répéter');
  btn.addEventListener('click', async () => {
    if (!isRecognitionSupported()) {
      toast('La reconnaissance vocale demande Chrome, Edge ou Safari. Écoutez, puis répétez à voix haute.');
      speak(text, { voice });
      return;
    }
    btn.disabled = true;
    try {
      await speak(text, { voice });
      out.hidden = false;
      out.className = 'rec-result';
      out.textContent = '🎙️ À vous… parlez maintenant.';
      const alts = await listenOnce();
      const r = gradeSpeech(text, alts);
      out.className = `rec-result ${r.level}`;
      const msg = { good: '✔ Excellent !', mid: '≈ Presque ! Réécoutez et réessayez.', bad: '✘ Pas encore… Réécoutez lentement (🐢) puis réessayez.' }[r.level];
      mount(out, msg, ' ', h('span', { class: 'small' }, `J’ai compris : « ${r.text} » (${Math.round(r.score * 100)} %)`));
      onResult?.(r.level);
    } catch (e) {
      out.hidden = false;
      out.className = 'rec-result bad';
      out.textContent = e.message;
    } finally {
      btn.disabled = false;
    }
  });
  return { btn, out };
}

export default {
  title: 'Phrases et dialogues',
  async render(view, { store, rest = [] }) {
    const [{ sections }, { dialogues }] = await Promise.all([loadData('phrases'), loadData('dialogues')]);
    let hideFr = false;
    let playToken = 0; // incrémenté pour arrêter une lecture en cours
    let onKey = null;
    const keyHandler = (e) => onKey && onKey(e);
    document.addEventListener('keydown', keyHandler);
    const showTr = () => store.get().settings.showTranslit;
    const translitWrap = (ru) => h('span', { class: 'translit-wrap small', hidden: !showTr() }, translitEl(ru));

    const hideToggle = (container) => {
      const cb = h('input', { type: 'checkbox', id: 'toggle-fr', checked: hideFr });
      cb.addEventListener('change', () => {
        hideFr = cb.checked;
        container.classList.toggle('hide-fr', hideFr);
      });
      return h('label', { class: 'switch' }, cb, 'Cacher la traduction');
    };
    const translitToggle = () => {
      const cb = h('input', { type: 'checkbox', checked: showTr(), id: 'toggle-translit' });
      cb.addEventListener('change', () => {
        store.update((s) => ({ ...s, settings: { ...s.settings, showTranslit: cb.checked } }));
        document.querySelectorAll('.translit-wrap').forEach((el) => { el.hidden = !cb.checked; });
      });
      return h('label', { class: 'switch' }, cb, 'Transcription latine');
    };

    const recNote = isRecognitionSupported()
      ? h('p', { class: 'small muted' }, '🎤 « Répéter » : le site lit la phrase, puis vous écoute (autorisez le micro). La reconnaissance passe par le service en ligne du navigateur.')
      : h('p', { class: 'note warn small' }, '🎤 Votre navigateur ne propose pas la reconnaissance vocale (essayez Chrome ou Edge). Vous pouvez quand même écouter et répéter à voix haute.');

    /* ================= Accueil du module ================= */
    function renderIndex() {
      onKey = null;
      playToken++;
      const cards = store.get().cards;
      mount(view,
        h('h1', {}, '💬 Phrases et dialogues'),
        h('p', {}, 'Commencez par apprendre à vous présenter, puis entraînez-vous avec des dialogues de la vie courante.'),
        h('h2', {}, 'Phrases utiles'),
        h('div', { class: 'grid cols-3' }, sections.map((s) => {
          const st = boxStats(s.phrases.map(pid), cards);
          return h('a', { class: 'tile', href: `#/phrases/${s.id}`, dataset: { section: s.id } },
            h('div', { class: 'tile-icon' }, s.emoji), h('h3', {}, s.title), h('p', {}, s.description),
            h('p', { class: 'small', style: { margin: '8px 0 4px' } }, `${st.learned} / ${s.phrases.length} acquises`),
            progressBar(st.learned / s.phrases.length));
        })),
        h('h2', {}, 'Dialogues'),
        h('div', { class: 'grid cols-2' }, dialogues.map((d) => h('a', { class: 'tile', href: `#/phrases/dialogue/${d.id}`, dataset: { dialogue: d.id } },
          h('div', { class: 'tile-icon' }, d.emoji, store.get().seen[`DLG:${d.id}`] ? ' ✅' : ''), h('h3', {}, d.title), h('p', {}, d.context)))));
    }

    /* ================= Une section de phrases ================= */
    function renderSection(sec) {
      onKey = null;
      const list = h('div', { class: hideFr ? 'hide-fr' : '' }, sec.phrases.map((p) => {
        const rec = repeatAfterMe(p.ru, { onResult: (lvl) => store.update((s) => recordAnswer(s, pid(p), lvl === 'good')) });
        return h('div', { class: 'phrase' },
          h('span', { class: 'ru' }, p.ru, h('br'), translitWrap(p.ru)),
          listenButtons(p.ru, { compact: true, label: p.ru }), rec.btn,
          h('span', { class: 'fr' }, p.fr),
          p.note ? h('span', { class: 'note-small' }, '💡 ', p.note) : null,
          rec.out);
      }));
      mount(view,
        h('a', { class: 'btn small ghost', href: '#/phrases' }, '← Phrases et dialogues'),
        h('h1', {}, sec.emoji, ' ', sec.title),
        h('p', { class: 'muted' }, sec.description),
        h('div', { class: 'btn-row' },
          h('button', { class: 'btn primary', type: 'button', id: 'start-practice', onclick: () => startPractice(sec) }, '🗣️ S’entraîner : français → russe')),
        h('div', { class: 'btn-row' }, hideToggle(list), translitToggle()),
        recNote,
        list);
    }

    /* --- Entraînement : on voit le français, on dit la phrase russe, on vérifie --- */
    function startPractice(sec) {
      const ids = pickSession(sec.phrases.map(pid), store.get().cards, { size: 8, maxNew: 5 });
      const items = shuffle(ids.map((i) => sec.phrases.find((p) => pid(p) === i)));
      practiceCard({ sec, items, index: 0, known: 0 });
    }

    function practiceCard(session) {
      const total = session.items.length;
      if (session.index >= total) {
        onKey = null;
        mount(view,
          h('h1', {}, '👏 Entraînement terminé'),
          h('section', { class: 'card' }, h('p', { id: 'score' }, `Réussies : ${session.known} / ${total}`), progressBar(session.known / total)),
          h('div', { class: 'btn-row' },
            h('button', { class: 'btn primary', type: 'button', onclick: () => startPractice(session.sec) }, '↻ Encore'),
            h('button', { class: 'btn', type: 'button', onclick: () => renderSection(session.sec) }, 'Retour')));
        return;
      }
      const p = session.items[session.index];
      let revealed = false;
      const back = h('div', { class: 'back', hidden: true });
      const actions = h('div', { class: 'btn-row', style: { justifyContent: 'center' } });
      const grade = (ok) => {
        store.update((s) => recordAnswer(s, pid(p), ok));
        if (ok) session.known++;
        session.index++;
        practiceCard(session);
      };
      const reveal = () => {
        if (revealed) return;
        revealed = true;
        back.hidden = false;
        const rec = repeatAfterMe(p.ru);
        mount(back, h('div', { class: 'big-ru' }, p.ru), h('div', {}, translitWrap(p.ru)), listenButtons(p.ru), ' ', rec.btn, rec.out,
          p.note ? h('p', { class: 'small muted' }, '💡 ', p.note) : null);
        speak(p.ru);
        mount(actions,
          h('button', { class: 'btn', type: 'button', id: 'grade-again', onclick: () => grade(false) }, '✘ À revoir'),
          h('button', { class: 'btn primary', type: 'button', id: 'grade-ok', onclick: () => grade(true) }, '✔ Je l’avais'));
      };
      mount(actions, h('button', { class: 'btn primary', type: 'button', id: 'flip', onclick: reveal }, '👀 Voir la réponse'));
      onKey = (e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !revealed && e.target === document.body) { e.preventDefault(); reveal(); }
        else if (revealed && e.key === '1') grade(false);
        else if (revealed && e.key === '2') grade(true);
      };
      mount(view,
        h('div', { class: 'quiz-head' },
          h('button', { class: 'btn small ghost', type: 'button', onclick: () => renderSection(session.sec) }, '✕ Quitter'),
          progressBar(session.index / total), h('span', { class: 'small muted' }, `${session.index}/${total}`)),
        h('section', { class: 'card flashcard' },
          h('p', { class: 'small muted' }, 'Comment dit-on en russe… ? Dites-le à voix haute, puis vérifiez.'),
          h('div', { class: 'front fr', id: 'card-front' }, p.fr),
          back),
        actions);
    }

    /* ================= Un dialogue ================= */
    function renderDialogue(d) {
      onKey = null;
      let role = null; // rôle joué par l'utilisateur (null = simple écoute)
      const lineEls = [];
      const container = h('div', { class: `dialogue${hideFr ? ' hide-fr' : ''}` });
      const status = h('p', { class: 'small', 'aria-live': 'polite', id: 'dialogue-status' });
      const playBtn = h('button', { class: 'btn primary', type: 'button', id: 'play-all' }, '▶ Écouter tout le dialogue');
      const stopBtn = h('button', { class: 'btn', type: 'button', id: 'stop-all', hidden: true }, '⏹ Arrêter');
      const slowCb = h('input', { type: 'checkbox', id: 'slow-all' });

      function buildLines() {
        lineEls.length = 0;
        mount(container, d.lines.map((l, i) => {
          const r = d.roles[l.who];
          const mine = role === l.who;
          const rec = repeatAfterMe(l.ru, { voice: r.voice });
          const el = h('div', { class: `line ${l.who}${mine ? ' hidden-ru' : ''}`, dataset: { index: i } },
            h('span', { class: 'who' }, r.name, ' · ', r.ru, mine ? ' (vous)' : ''),
            h('span', { class: 'ru' }, l.ru),
            h('span', { class: 'fr' }, l.fr),
            l.note ? h('span', { class: 'fr small' }, '💡 ', l.note) : null,
            // Les boutons « écouter » d'une réplique utilisent la voix du personnage.
            h('div', { class: 'tools' }, listenButtons(l.ru, { compact: true, label: l.ru, voice: r.voice }), rec.btn),
            rec.out);
          lineEls.push(el);
          return el;
        }));
      }

      /** Joue le dialogue ; en jeu de rôle, s'arrête à chaque réplique de l'utilisateur. */
      async function playAll() {
        const token = ++playToken;
        playBtn.hidden = true;
        stopBtn.hidden = false;
        const alive = () => token === playToken;
        for (let i = 0; i < d.lines.length && alive(); i++) {
          const l = d.lines[i];
          const el = lineEls[i];
          lineEls.forEach((x) => x.classList.remove('current'));
          el.classList.add('current');
          el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          if (role === l.who) {
            status.textContent = `🎙️ À vous ! Dites en russe : « ${l.fr} »`;
            await yourTurn(l, el, alive);
            if (!alive()) break;
            el.classList.remove('hidden-ru');
            status.textContent = 'Voici le modèle :';
          } else {
            status.textContent = '';
          }
          await speak(l.ru, { voice: d.roles[l.who].voice, slow: slowCb.checked });
          if (alive()) await new Promise((r) => setTimeout(r, 350));
        }
        if (alive()) {
          status.textContent = role ? '🎉 Bravo, vous avez joué tout le dialogue !' : '✔ Fin du dialogue.';
          store.update((s) => ({ ...s, seen: { ...s.seen, [`DLG:${d.id}`]: true } }));
          playToken++;
        }
        lineEls.forEach((x) => x.classList.remove('current'));
        playBtn.hidden = false;
        stopBtn.hidden = true;
      }

      /** Tour de l'utilisateur : reconnaissance vocale si possible, sinon bouton « continuer ». */
      function yourTurn(l, el, alive) {
        return new Promise((resolve) => {
          const box = h('div', { class: 'tools', id: 'your-turn' });
          const done = () => { box.remove(); resolve(); };
          const cont = h('button', { class: 'btn small primary', type: 'button', id: 'turn-done', onclick: done }, '✔ J’ai dit ma réplique');
          box.append(cont);
          if (isRecognitionSupported()) {
            const mic = h('button', { class: 'btn small', type: 'button', id: 'turn-mic' }, '🎤 Parler');
            mic.addEventListener('click', async () => {
              mic.disabled = true;
              try {
                const r = gradeSpeech(l.ru, await listenOnce());
                status.textContent = `${{ good: '✔ Excellent !', mid: '≈ Presque !', bad: '✘ Pas tout à fait.' }[r.level]} J’ai compris : « ${r.text} »`;
                done();
              } catch (e) {
                status.textContent = e.message;
                mic.disabled = false;
              }
            });
            box.prepend(mic);
          }
          el.append(box);
          const watch = setInterval(() => { if (!alive()) { clearInterval(watch); done(); } }, 200);
        });
      }

      playBtn.addEventListener('click', playAll);
      stopBtn.addEventListener('click', () => { playToken++; stopAudio(); status.textContent = ''; });

      const roleChips = chips(
        [{ value: '', label: '👂 Écouter seulement' }, ...Object.entries(d.roles).map(([k, r]) => ({ value: k, label: `🎭 Jouer ${r.name}` }))],
        '', (v) => { playToken++; stopAudio(); role = v || null; status.textContent = role ? 'Les répliques de votre personnage sont floutées : à vous de les dire ! Lancez le dialogue.' : ''; buildLines(); });

      buildLines();
      mount(view,
        h('a', { class: 'btn small ghost', href: '#/phrases' }, '← Phrases et dialogues'),
        h('h1', {}, d.emoji, ' ', d.title),
        h('p', { class: 'muted' }, d.context),
        roleChips,
        h('div', { class: 'btn-row' }, playBtn, stopBtn, h('label', { class: 'switch' }, slowCb, '🐢 Lentement'), hideToggle(container)),
        recNote,
        status,
        container);
    }

    /* ================= Routage interne ================= */
    // #/phrases · #/phrases/<section> · #/phrases/dialogue/<id>
    const sec = sections.find((s) => s.id === rest[0]);
    const dlg = rest[0] === 'dialogue' && dialogues.find((x) => x.id === rest[1]);
    if (dlg) renderDialogue(dlg);
    else if (sec) renderSection(sec);
    else renderIndex();
    return () => {
      playToken++;
      document.removeEventListener('keydown', keyHandler);
    };
  },
};
