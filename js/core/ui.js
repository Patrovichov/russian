/**
 * Petits outils d'interface partagés par tous les modules :
 *  - h() pour créer des éléments DOM sans innerHTML (pas d'injection possible),
 *  - boutons « écouter » (normal / lent),
 *  - rendu d'un mot russe avec transcription,
 *  - toast, fenêtre modale, mélange aléatoire.
 */
import { speak } from './audio.js';
import { transliterateSegments } from './text.js';

/**
 * Crée un élément : h('button', { class: 'btn', onclick: fn }, 'Texte', enfant…)
 * Les attributs commençant par « on » deviennent des écouteurs d'événement.
 */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  appendAll(el, children);
  return el;
}

function appendAll(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(frenchSpacing(String(c))));
  }
}

/**
 * Typographie française : espace insécable avant ? ! : ; » et après «,
 * pour que la ponctuation ne se retrouve jamais seule en début de ligne.
 */
export function frenchSpacing(s) {
  return s.replace(/ ([?!:;»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
}

/** Vide un conteneur et y place de nouveaux enfants. */
export function mount(container, ...children) {
  container.replaceChildren();
  appendAll(container, children);
  return container;
}

/**
 * Boutons « écouter » : 🔊 normal et 🐢 lent.
 * @param {string} text texte russe à prononcer
 * @param {object} opts { big, compact, label, voice: 'm'|'f' (personnage de dialogue),
 *                       single: true = seulement 🔊 (pour les tableaux serrés) }
 */
export function listenButtons(text, opts = {}) {
  const play = async (btn, slow) => {
    btn.classList.add('playing');
    try {
      await speak(text, { slow, voice: opts.voice });
    } finally {
      btn.classList.remove('playing');
    }
  };
  const normal = h('button', { type: 'button', title: 'Écouter (vitesse normale)', 'aria-label': `Écouter ${opts.label || ''}`.trim() }, '🔊', opts.compact ? null : ' Écouter');
  const slow = h('button', { type: 'button', title: 'Écouter lentement', 'aria-label': `Écouter lentement ${opts.label || ''}`.trim() }, '🐢', opts.compact ? null : ' Lent');
  normal.addEventListener('click', () => play(normal, false));
  slow.addEventListener('click', () => play(slow, true));
  return h('span', { class: `listen${opts.big ? ' big' : ''}` }, normal, opts.single ? null : slow);
}

/** Transcription latine avec la voyelle accentuée en gras. */
export function translitEl(text) {
  const el = h('span', { class: 'translit' });
  for (const seg of transliterateSegments(text)) {
    el.append(seg.stressed ? h('b', {}, seg.text) : document.createTextNode(seg.text));
  }
  return el;
}

/** Affiche brièvement un message en bas de l'écran. */
let toastTimer;
export function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

/**
 * Ouvre une fenêtre modale (<dialog>). Renvoie { dialog, close }.
 * @param {string} title titre
 * @param {Node|Node[]} body contenu
 * @param {Node[]} footer boutons du pied (facultatif)
 */
export function openModal(title, body, footer = null) {
  const closeBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Fermer' }, '✕');
  const dialog = h('dialog', { class: 'modal' },
    h('div', { class: 'modal-head' }, h('h2', {}, title), closeBtn),
    h('div', { class: 'modal-body' }, body),
    footer ? h('div', { class: 'modal-foot' }, footer) : null,
  );
  const close = () => {
    dialog.close();
    dialog.remove();
  };
  closeBtn.addEventListener('click', close);
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });
  // Clic sur le fond = fermer.
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) close();
  });
  document.body.append(dialog);
  dialog.showModal();
  return { dialog, close };
}

/** Mélange (Fisher-Yates) — renvoie une copie. */
export function shuffle(arr, random = Math.random) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Prend n éléments au hasard (sans doublon), en excluant ceux donnés. */
export function sample(arr, n, exclude = []) {
  return shuffle(arr.filter((x) => !exclude.includes(x))).slice(0, n);
}

/** Barre de progression. */
export function progressBar(ratio, label) {
  const pct = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
  return h('div', { class: 'progress', role: 'progressbar', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': label || 'Progression' },
    h('span', { style: { width: `${pct}%` } }));
}

/** Rangée de puces (filtres / onglets). Renvoie l'élément ; onChange(value). */
export function chips(options, current, onChange) {
  const row = h('div', { class: 'chips', role: 'group' });
  for (const o of options) {
    const b = h('button', { class: 'chip', type: 'button', 'aria-pressed': String(o.value === current) }, o.label);
    b.addEventListener('click', () => {
      row.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', 'false'));
      b.setAttribute('aria-pressed', 'true');
      onChange(o.value);
    });
    row.append(b);
  }
  return row;
}

/* ---------- Clavier cyrillique virtuel ---------- */

/** Disposition russe standard (ЙЦУКЕН), celle des claviers vendus en Russie. */
export const RU_LAYOUT = [
  'йцукенгшщзхъ',
  'фывапролджэ',
  'ячсмитьбюё',
];

/**
 * Clavier virtuel qui écrit dans un <input>. Il remplace le clavier du téléphone
 * (inputmode="none") tant qu'il est affiché ; un bouton permet de revenir au
 * clavier du système (utile si vous avez installé la disposition russe).
 */
export function cyrillicKeyboard(input) {
  const insert = (txt) => {
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? input.value.length;
    input.value = input.value.slice(0, start) + txt + input.value.slice(end);
    input.setSelectionRange(start + txt.length, start + txt.length);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const backspace = () => {
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? input.value.length;
    const from = start === end ? Math.max(0, start - 1) : start;
    input.value = input.value.slice(0, from) + input.value.slice(end);
    input.setSelectionRange(from, from);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const key = (label, action, cls = '') => {
    const b = h('button', { type: 'button', class: `key ${cls}`, 'aria-label': label === '⌫' ? 'Effacer' : label === '␣' ? 'Espace' : label }, label);
    // pointerdown + preventDefault : le champ garde le focus (pas de clavier système qui surgit).
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); action(); });
    b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); action(); } });
    return b;
  };
  const kb = h('div', { class: 'ru-keyboard', role: 'group', 'aria-label': 'Clavier cyrillique' },
    RU_LAYOUT.map((row, i) => h('div', { class: 'krow' },
      [...row].map((c) => key(c, () => insert(c))),
      i === 2 ? key('⌫', backspace, 'wide') : null)),
    h('div', { class: 'krow' }, key('␣', () => insert(' '), 'space')));

  input.setAttribute('inputmode', 'none');
  const toggle = h('button', { type: 'button', class: 'btn small ghost' }, '⌨️ Utiliser mon clavier');
  toggle.addEventListener('click', () => {
    const hide = !kb.hidden;
    kb.hidden = hide;
    if (hide) input.removeAttribute('inputmode');
    else input.setAttribute('inputmode', 'none');
    toggle.textContent = hide ? '🔤 Afficher le clavier cyrillique' : '⌨️ Utiliser mon clavier';
    input.focus();
  });
  return h('div', { class: 'kb-wrap' }, kb, toggle);
}
