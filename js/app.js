/**
 * Point d'entrée : routeur par ancre (#/alphabet…), thème, bandeau audio.
 *
 * Chaque page est un module de js/modules/ qui exporte par défaut :
 *   { title: 'Titre', render(container, ctx) }
 * où ctx = { store, params } ; render peut renvoyer une fonction de nettoyage.
 * Les modules sont chargés à la demande (import dynamique).
 */
import { createStore } from './core/storage.js';
import { initAudio, onAudioChange, voiceHelp, stop as stopAudio } from './core/audio.js';
import { h, mount } from './core/ui.js';

/** Table des routes : nom → chargeur du module. Ajouter un module = ajouter une ligne. */
const ROUTES = {
  '': () => import('./modules/home.js'),
  alphabet: () => import('./modules/alphabet.js'),
  lettres: () => import('./modules/letters-quiz.js'),
  lecture: () => import('./modules/reading.js'),
  ecriture: () => import('./modules/writing.js'),
  vocabulaire: () => import('./modules/vocab.js'),
  phrases: () => import('./modules/phrases.js'),
  grammaire: () => import('./modules/grammar.js'),
  ecoute: () => import('./modules/listening.js'),
  plan: () => import('./modules/plan.js'),
  progres: () => import('./modules/progress.js'),
  reglages: () => import('./modules/settings.js'),
};

export const store = createStore();
const view = document.getElementById('view');
let cleanup = null;

/* ---------- Thème clair / sombre ---------- */
function applyTheme(theme) {
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
}
function effectiveTheme() {
  const t = store.get().settings.theme;
  if (t !== 'auto') return t;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
document.getElementById('theme-toggle').addEventListener('click', () => {
  const next = effectiveTheme() === 'dark' ? 'light' : 'dark';
  store.update((s) => ({ ...s, settings: { ...s.settings, theme: next } }));
});
store.subscribe((s) => applyTheme(s.settings.theme));
applyTheme(store.get().settings.theme);

/* ---------- Bandeau audio ---------- */
const banner = document.getElementById('audio-banner');
let bannerDismissed = sessionStorage.getItem('russe3mois.bannerDismissed') === '1';

function renderBanner(info) {
  const show = (info.status === 'no-voice' || info.status === 'unsupported') && !bannerDismissed;
  banner.hidden = !show;
  if (!show) return;
  const help = voiceHelp();
  const title = info.status === 'unsupported'
    ? 'Votre navigateur ne sait pas lire de texte à voix haute.'
    : 'Aucune voix russe n’est installée : la prononciation ne fonctionnera pas.';
  const extra = info.mp3Count > 0
    ? `Bonne nouvelle : ${info.mp3Count} enregistrements MP3 sont disponibles et seront utilisés.`
    : 'Pour avoir le son, installez une voix russe :';
  mount(banner,
    h('strong', {}, '🔇 ', title),
    h('p', {}, extra),
    h('p', {}, help.main),
    h('details', {}, h('summary', {}, 'Instructions pour les autres systèmes'),
      h('ul', {}, Object.entries(help.all).filter(([os]) => os !== help.os).map(([, txt]) => h('li', {}, txt)))),
    h('button', {
      class: 'btn small', type: 'button',
      onclick: () => {
        bannerDismissed = true;
        sessionStorage.setItem('russe3mois.bannerDismissed', '1');
        banner.hidden = true;
      },
    }, 'Masquer pour cette session'),
  );
}
onAudioChange(renderBanner);
initAudio({ preferredURI: store.get().settings.voiceURI });

/* ---------- Menu « Plus » ---------- */
const moreBtn = document.getElementById('more-btn');
const morePanel = document.getElementById('more-panel');
function setMore(open) {
  morePanel.hidden = !open;
  // Ordinateur : le menu s'ouvre juste sous le bouton « Plus ».
  if (open && matchMedia('(min-width: 760px)').matches) {
    const r = moreBtn.getBoundingClientRect();
    morePanel.style.left = `${Math.min(r.left, innerWidth - morePanel.offsetWidth - 8)}px`;
  } else morePanel.style.left = '';
  moreBtn.setAttribute('aria-expanded', String(open));
}
moreBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  setMore(morePanel.hidden);
});
document.addEventListener('click', (e) => {
  if (!morePanel.hidden && !morePanel.contains(e.target)) setMore(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !morePanel.hidden) { setMore(false); moreBtn.focus(); }
});

/* ---------- Routeur ---------- */
function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, query = ''] = raw.split('?');
  const [name, ...rest] = path.split('/');
  return { name: name || '', rest, params: Object.fromEntries(new URLSearchParams(query)) };
}

async function route() {
  const { name, rest, params } = parseHash();
  const loader = ROUTES[name];
  if (typeof cleanup === 'function') cleanup();
  cleanup = null;
  stopAudio();

  setMore(false);
  document.querySelectorAll('.mainnav a, .more-panel a').forEach((a) => {
    a.classList.toggle('active', a.dataset.route === name);
    if (a.dataset.route === name) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });

  if (!loader) {
    mount(view, h('h1', {}, 'Page introuvable'), h('p', {}, h('a', { href: '#/' }, 'Retour à l’accueil')));
    return;
  }
  try {
    const mod = (await loader()).default;
    document.title = mod.title ? `${mod.title} · Russe en 3 mois` : 'Russe en 3 mois';
    view.replaceChildren();
    cleanup = await mod.render(view, { store, params, rest });
    window.scrollTo(0, 0);
  } catch (e) {
    console.error(e);
    mount(view,
      h('h1', {}, 'Oups, un problème de chargement'),
      h('p', {}, String(e.message || e)),
      h('p', { class: 'note warn' },
        'Si vous avez ouvert le fichier index.html directement (adresse en file://), le navigateur bloque la lecture des données. ',
        'Lancez plutôt un petit serveur local : « python3 -m http.server » dans le dossier du site, puis ouvrez http://localhost:8000.'),
    );
  }
}

window.addEventListener('hashchange', route);
route();
