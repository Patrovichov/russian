/**
 * Reconnaissance vocale (mode « répète après moi »), via la Web Speech API.
 * Disponible surtout dans Chrome, Edge et Safari ; absente de Firefox.
 * Dans Chrome, la reconnaissance passe par un service en ligne et demande
 * l'autorisation d'utiliser le micro.
 */

function Recognition() {
  return globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition || null;
}

/** La reconnaissance vocale est-elle disponible dans ce navigateur ? */
export function isRecognitionSupported() {
  return !!Recognition();
}

/**
 * Écoute une phrase en russe.
 * @returns {Promise<string[]>} transcriptions possibles (la plus probable d'abord)
 * Rejette avec une Error dont le message est en français.
 */
export function listenOnce({ lang = 'ru-RU', timeoutMs = 8000 } = {}) {
  const R = Recognition();
  if (!R) return Promise.reject(new Error('La reconnaissance vocale n’est pas disponible dans ce navigateur (essayez Chrome ou Edge).'));
  return new Promise((resolve, reject) => {
    const rec = new R();
    rec.lang = lang;
    rec.interimResults = false;
    rec.maxAlternatives = 3;
    let done = false;
    const finish = (fn, v) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { rec.stop(); } catch { /* déjà arrêtée */ }
      fn(v);
    };
    const timer = setTimeout(() => finish(reject, new Error('Je n’ai rien entendu. Réessayez en parlant un peu plus fort.')), timeoutMs);
    rec.onresult = (e) => {
      const alts = [...e.results[0]].map((a) => a.transcript);
      finish(resolve, alts);
    };
    rec.onerror = (e) => {
      const messages = {
        'not-allowed': 'Accès au micro refusé. Autorisez le micro pour ce site dans le navigateur.',
        'service-not-allowed': 'Accès au micro refusé. Autorisez le micro pour ce site dans le navigateur.',
        'no-speech': 'Je n’ai rien entendu. Réessayez en parlant un peu plus fort.',
        network: 'La reconnaissance vocale a besoin d’Internet.',
        'audio-capture': 'Aucun micro détecté.',
      };
      finish(reject, new Error(messages[e.error] || `Erreur de reconnaissance (${e.error}).`));
    };
    rec.onend = () => finish(reject, new Error('Je n’ai rien entendu. Réessayez.'));
    rec.start();
  });
}
