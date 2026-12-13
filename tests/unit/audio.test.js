// Tests du choix de voix et des clés de manifeste (fonctions pures).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickBestVoice, isRussianVoice, audioKey, voiceHelp } from '../../js/core/audio.js';

test('audio : on choisit la meilleure voix russe', () => {
  const voices = [
    { name: 'Google français', lang: 'fr-FR' },
    { name: 'Microsoft Irina - Russian', lang: 'ru-RU', localService: true },
    { name: 'Microsoft Svetlana Online (Natural) - Russian (Russia)', lang: 'ru-RU' },
    { name: 'Google русский', lang: 'ru-RU' },
  ];
  assert.match(pickBestVoice(voices).name, /Svetlana Online/);
  assert.equal(pickBestVoice(voices.slice(0, 1)), null);
  assert.ok(isRussianVoice({ lang: 'ru_RU' }));
  assert.ok(!isRussianVoice({ lang: 'fr-FR' }));
  // Sans voix neuronale, Google passe devant Irina.
  assert.equal(pickBestVoice([voices[1], voices[3]]).name, 'Google русский');
});

test('audio : clé de manifeste sans accent tonique', () => {
  assert.equal(audioKey('  Меня́  зову́т  '), 'Меня зовут');
});

test('audio : aide selon le système', () => {
  assert.equal(voiceHelp('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)').os, 'ios');
  assert.equal(voiceHelp('Mozilla/5.0 (Linux; Android 14)').os, 'android');
  assert.equal(voiceHelp('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)').os, 'mac');
  assert.equal(voiceHelp('Mozilla/5.0 (Windows NT 10.0; Win64; x64)').os, 'windows');
});

import { pickVoiceFor, voiceGender } from '../../js/core/audio.js';

test('audio : voix des personnages de dialogue', () => {
  const sv = { name: 'Microsoft Svetlana Online (Natural)', lang: 'ru-RU' };
  const dm = { name: 'Microsoft Dmitry Online (Natural)', lang: 'ru-RU' };
  const g = { name: 'Google русский', lang: 'ru-RU' };
  assert.equal(voiceGender(dm), 'm');
  assert.equal(voiceGender(g), null);
  assert.equal(pickVoiceFor('m', [sv, dm], sv).voice, dm);
  assert.equal(pickVoiceFor('f', [sv, dm], dm).voice, sv);
  // Une seule voix : on joue sur la hauteur.
  assert.deepEqual(pickVoiceFor('m', [g], g), { voice: g, pitch: 0.75 });
  assert.deepEqual(pickVoiceFor('f', [g], g), { voice: g, pitch: 1.2 });
  assert.deepEqual(pickVoiceFor('f', [sv], sv), { voice: sv, pitch: 1 });
});
