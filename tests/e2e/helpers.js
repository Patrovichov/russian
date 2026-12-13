// Outils pour les tests de bout en bout (Playwright + Chromium pré-installé).
// Démarre un petit serveur HTTP statique sur un port libre.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

// Playwright est importé via require() : cela fonctionne avec une installation
// globale (NODE_PATH) comme avec une installation locale (npm i -D playwright).
const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' };

export async function startServer() {
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    try {
      const file = join(ROOT, path === '/' ? 'index.html' : path);
      if (!file.startsWith(ROOT)) throw new Error('interdit');
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => { server.closeAllConnections(); server.close(); } };
}

/**
 * Script injecté AVANT le chargement de la page : remplace speechSynthesis
 * par une fausse version qui enregistre ce qui est « prononcé ».
 * withVoice = false simule un appareil sans voix russe.
 */
export function fakeSpeech(withVoice = true) {
  return `(() => {
    const voices = ${withVoice}
      ? [{ name: 'Google français', lang: 'fr-FR', voiceURI: 'fr', localService: false },
         { name: 'Google русский', lang: 'ru-RU', voiceURI: 'ru-google', localService: false }]
      : [{ name: 'Google français', lang: 'fr-FR', voiceURI: 'fr', localService: false }];
    window.__spoken = [];
    const synth = new EventTarget();
    synth.getVoices = () => voices;
    synth.speak = (u) => { window.__spoken.push({ text: u.text, rate: u.rate, pitch: u.pitch, voice: u.voice && u.voice.name, lang: u.lang }); setTimeout(() => u.onend && u.onend(), 5); };
    synth.cancel = () => {};
    synth.resume = () => {};
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  })();`;
}

export async function launch({ withVoice = true, viewport } = {}) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: viewport || { width: 1100, height: 800 } });
  await context.addInitScript(fakeSpeech(withVoice));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return { browser, context, page, errors };
}
