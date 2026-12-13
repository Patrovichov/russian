/**
 * Service audio unique du site.
 *
 * Ordre de priorité pour prononcer un texte russe :
 *   1. un MP3 pré-généré (listé dans audio/manifest.json, voir tools/generate_audio.py) ;
 *   2. la synthèse vocale du navigateur (Web Speech API, langue ru-RU),
 *      avec la meilleure voix russe disponible.
 *
 * Deux vitesses : « normal » et « lent ».
 * Si aucune voix russe n'est installée (et pas de MP3), le statut passe à
 * 'no-voice' et l'interface affiche un bandeau d'aide (voir ui.js).
 */
import { stripStress } from './text.js';

export const RATES = { normal: 0.95, slow: 0.6 }; // synthèse du navigateur
export const MP3_RATES = { normal: 1, slow: 0.7 }; // lecture des MP3 (0.6 déforme trop)

/** Clé d'un texte dans le manifeste des MP3 : texte sans accent tonique, espaces resserrés. */
export function audioKey(text) {
  return stripStress(text).replace(/\s+/g, ' ').trim();
}

/** Est-ce une voix russe ? (« ru-RU », « ru_RU », « ru »…) */
export function isRussianVoice(v) {
  return /^ru([-_]|$)/i.test(v.lang || '');
}

/**
 * Note une voix : plus c'est haut, meilleure elle est (heuristique).
 * Les voix « neuronales » d'Edge et les voix Google sont nettement meilleures
 * que les voix système de base.
 */
export function scoreVoice(v) {
  if (!isRussianVoice(v)) return -1;
  const name = v.name || '';
  let s = 0;
  if (/natural|neural|online/i.test(name)) s += 50; // Edge : « Microsoft Svetlana Online (Natural) »
  if (/google/i.test(name)) s += 40; // Chrome : « Google русский »
  if (/premium|enhanced|améliorée/i.test(name)) s += 30; // macOS / iOS, voix téléchargées de qualité
  if (/milena|yuri|katya|svetlana|dmitry|irina|pavel/i.test(name)) s += 10;
  if (/^ru[-_]RU$/i.test(v.lang)) s += 5;
  if (v.localService) s += 1;
  return s;
}

const MALE = /dmitry|pavel|yuri|maxim|dmitri|male|мужской/i;
const FEMALE = /svetlana|irina|milena|katya|ekaterina|dariya|female|женский/i;

/** Genre deviné d'après le nom de la voix : 'm', 'f' ou null. */
export function voiceGender(v) {
  if (MALE.test(v.name || '')) return 'm';
  if (FEMALE.test(v.name || '')) return 'f';
  return null;
}

/**
 * Voix pour un personnage de dialogue ('m' ou 'f').
 * On prend la meilleure voix russe du bon genre si elle existe ; sinon la voix
 * par défaut, et pitch indique comment la différencier (plus grave / plus aiguë).
 */
export function pickVoiceFor(gender, voices, fallback) {
  const same = voices.filter((v) => isRussianVoice(v) && voiceGender(v) === gender);
  if (same.length) return { voice: pickBestVoice(same), pitch: 1 };
  const fbGender = fallback ? voiceGender(fallback) : null;
  if (fbGender === gender) return { voice: fallback, pitch: 1 };
  return { voice: fallback, pitch: gender === 'm' ? 0.75 : 1.2 };
}

/** Renvoie la meilleure voix russe d'une liste, ou null. */
export function pickBestVoice(voices) {
  const ru = voices.filter(isRussianVoice);
  if (!ru.length) return null;
  return ru.reduce((best, v) => (scoreVoice(v) > scoreVoice(best) ? v : best));
}

/* ---------- État du service (côté navigateur) ---------- */

const state = {
  status: 'loading', // 'loading' | 'ok' | 'no-voice' | 'unsupported'
  voice: null, // voix de synthèse retenue
  voices: [], // toutes les voix russes trouvées
  preferredURI: null, // voix imposée par l'utilisateur (réglages)
  manifest: {}, // clé → fichier MP3
  current: null, // lecture en cours (Audio ou SpeechSynthesisUtterance)
};
const listeners = new Set();

/** Être prévenu des changements de statut (pour afficher le bandeau, la page Réglages…). */
export function onAudioChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function emit() {
  listeners.forEach((fn) => fn(getAudioInfo()));
}

/** Informations sur l'audio, pour l'interface. */
export function getAudioInfo() {
  return {
    status: state.status,
    voice: state.voice ? { name: state.voice.name, lang: state.voice.lang, uri: state.voice.voiceURI } : null,
    voices: state.voices.map((v) => ({ name: v.name, lang: v.lang, uri: v.voiceURI })),
    mp3Count: Object.keys(state.manifest).length,
  };
}

/** Choisit la voix d'après la préférence de l'utilisateur, sinon la meilleure. */
function chooseVoice() {
  const pref = state.voices.find((v) => v.voiceURI === state.preferredURI);
  state.voice = pref || pickBestVoice(state.voices);
}

/** Lit la liste des voix ; Chrome la remplit de façon asynchrone. */
function loadVoices(synth) {
  return new Promise((resolve) => {
    let done = false;
    let timedOut = false;
    const finish = () => {
      if (done) return;
      const list = synth.getVoices();
      // Certains navigateurs renvoient [] au premier appel : on attend l'événement.
      if (!list.length && !timedOut) return;
      done = true;
      resolve(list);
    };
    synth.addEventListener?.('voiceschanged', finish);
    finish();
    setTimeout(() => {
      timedOut = true;
      finish();
    }, 2500);
  });
}

/**
 * Initialise l'audio : charge le manifeste des MP3 et la liste des voix.
 * @param {object} opts { preferredURI, manifestUrl }
 */
export async function initAudio(opts = {}) {
  state.preferredURI = opts.preferredURI || null;
  const manifestUrl = opts.manifestUrl || 'audio/manifest.json';

  // 1) Manifeste des MP3 (facultatif : son absence n'est pas une erreur).
  try {
    const res = await fetch(manifestUrl, { cache: 'no-cache' });
    if (res.ok) {
      const json = await res.json();
      state.manifest = json.files || {};
    }
  } catch {
    state.manifest = {};
  }

  // 2) Voix de synthèse.
  const synth = globalThis.speechSynthesis;
  if (!synth || typeof globalThis.SpeechSynthesisUtterance === 'undefined') {
    state.status = 'unsupported';
  } else {
    const all = await loadVoices(synth);
    state.voices = all.filter(isRussianVoice);
    chooseVoice();
    state.status = state.voice ? 'ok' : 'no-voice';
    // Les voix peuvent arriver plus tard (installation, chargement lent).
    synth.addEventListener?.('voiceschanged', () => {
      state.voices = synth.getVoices().filter(isRussianVoice);
      chooseVoice();
      state.status = state.voice ? 'ok' : 'no-voice';
      emit();
    });
  }
  emit();
  return getAudioInfo();
}

/** Change la voix préférée (null = choix automatique). */
export function setPreferredVoice(uri) {
  state.preferredURI = uri || null;
  chooseVoice();
  emit();
}

/** Y a-t-il un MP3 pour ce texte ? */
export function hasMp3(text) {
  return audioKey(text) in state.manifest;
}

/** Peut-on prononcer ce texte (MP3 ou voix russe) ? */
export function canSpeak(text) {
  return hasMp3(text) || state.status === 'ok';
}

/** Arrête toute lecture en cours. */
export function stop() {
  if (state.current instanceof globalThis.Audio) state.current.pause();
  globalThis.speechSynthesis?.cancel();
  state.current = null;
}

/**
 * Prononce un texte russe.
 * @param {string} text texte (les accents toniques sont retirés automatiquement)
 * @param {object} opts { slow: boolean, voice: 'm'|'f' (personnage de dialogue, facultatif),
 *                       rate: vitesse relative (1 = normale, 0.5 = moitié) — prioritaire sur slow }
 * @returns {Promise<'mp3'|'tts'|'none'>} la source utilisée, résolue à la fin de la lecture
 */
export function speak(text, opts = {}) {
  const speed = opts.slow ? 'slow' : 'normal';
  // Vitesse relative libre (curseur du mode écoute) ou vitesse « normal / lent ».
  const ttsRate = opts.rate ? RATES.normal * opts.rate : RATES[speed];
  const mp3Rate = opts.rate ? MP3_RATES.normal * opts.rate : MP3_RATES[speed];
  const key = audioKey(text);
  stop();

  // 1) MP3 pré-généré : d'abord la version « voix masculine / féminine » (clé « m|texte »)
  //    si on en demande une, sinon la version par défaut.
  const file = (opts.voice && state.manifest[`${opts.voice}|${key}`]) || state.manifest[key];
  if (file) {
    return new Promise((resolve) => {
      const audio = new Audio(`audio/${file}`);
      audio.playbackRate = mp3Rate;
      audio.preservesPitch = true;
      state.current = audio;
      audio.onended = () => resolve('mp3');
      audio.onerror = () => resolve(speakTTS(key, ttsRate, opts.voice)); // fichier absent → synthèse
      audio.play().catch(() => resolve(speakTTS(key, ttsRate, opts.voice)));
    });
  }
  // 2) Synthèse vocale.
  return speakTTS(key, ttsRate, opts.voice);
}

function speakTTS(text, rate, gender) {
  const synth = globalThis.speechSynthesis;
  if (!synth || state.status !== 'ok') {
    emit(); // l'interface rappellera qu'il manque une voix
    return Promise.resolve('none');
  }
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    // Personnage de dialogue : voix du bon genre si possible (sauf voix imposée dans les réglages).
    const { voice, pitch } = gender && !state.preferredURI
      ? pickVoiceFor(gender, state.voices, state.voice)
      : { voice: state.voice, pitch: 1 };
    u.lang = voice?.lang || 'ru-RU';
    if (voice) u.voice = voice;
    u.pitch = pitch;
    u.rate = rate;
    u.onend = () => resolve('tts');
    u.onerror = () => resolve('tts');
    state.current = u; // garder une référence évite un bug de Chrome (lecture coupée)
    synth.resume(); // Chrome reste parfois bloqué en « pause »
    synth.speak(u);
  });
}

/** Instructions pour installer une voix russe, selon le système détecté. */
export function voiceHelp(ua = globalThis.navigator?.userAgent || '') {
  const steps = {
    windows:
      'Windows : Paramètres → Heure et langue → Voix (ou « Langue et région ») → Ajouter des voix → choisissez « Russe (Russie) ». Redémarrez ensuite le navigateur. Astuce : Microsoft Edge propose directement des voix russes de très bonne qualité (Svetlana, Dmitry).',
    mac:
      'macOS : Réglages Système → Accessibilité → Contenu énoncé → Voix du système → Gérer les voix → cochez une voix russe (ex. « Milena »). Redémarrez ensuite le navigateur.',
    ios:
      'iPhone / iPad : Réglages → Accessibilité → Contenu énoncé → Voix → Russe → téléchargez « Milena ». Rechargez ensuite la page.',
    android:
      'Android : Paramètres → Système → Langues et saisie → Synthèse vocale → moteur Google → Installer des données vocales → Russe. Chrome sur Android utilise ensuite cette voix.',
    linux:
      'Linux : le plus simple est d’utiliser Chrome ou Edge (voix en ligne incluses). Sinon installez speech-dispatcher avec espeak-ng (qualité moyenne). Encore mieux : générez les MP3 avec le script tools/generate_audio.py (voir le README).',
  };
  let os = 'windows';
  if (/iphone|ipad|ipod/i.test(ua)) os = 'ios';
  else if (/android/i.test(ua)) os = 'android';
  else if (/mac os x|macintosh/i.test(ua)) os = 'mac';
  else if (/linux|x11|cros/i.test(ua)) os = 'linux';
  return { os, main: steps[os], all: steps };
}
