#!/usr/bin/env node
/**
 * Validation des fichiers de données (data/*.json).
 * Lancer :  node tools/validate_data.mjs   (ou npm run validate)
 *
 * Vérifie notamment :
 *  - que chaque mot russe de 2 syllabes ou plus porte son accent tonique (U+0301) ;
 *  - que l'accent est placé sur une voyelle, et une seule fois par mot ;
 *  - l'alphabet : 33 lettres, sons courts uniques, mot exemple contenant la lettre ;
 *  - les mots de lecture : pas de doublon, niveau cohérent avec les lettres utilisées.
 * Code de sortie 1 en cas d'erreur (pratique pour l'intégration continue).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hasRequiredStress, stripStress } from '../js/core/text.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'data');
const errors = [];
const warn = [];
const err = (file, msg) => errors.push(`✗ ${file} : ${msg}`);

const VOWELS = 'аеёиоуыэюяАЕЁИОУЫЭЮЯ';

/** Contrôles communs à tout texte russe. */
function checkRussian(file, text, where) {
  if (!hasRequiredStress(text)) err(file, `accent tonique manquant dans « ${text} » (${where})`);
  // L'accent doit suivre une voyelle.
  [...text].forEach((c, i, arr) => {
    if (c === '́' && !VOWELS.includes(arr[i - 1])) err(file, `accent mal placé dans « ${text} » (${where})`);
  });
  // Un seul accent par mot.
  for (const w of text.split(/[\s\-–—]+/)) {
    if ((w.match(/́/g) || []).length > 1) err(file, `plusieurs accents dans « ${w} » (${where})`);
  }
  // Lettres latines glissées par erreur dans du cyrillique (ex. « o » latin).
  if (/[а-яё]/i.test(text) && /[a-z]/i.test(stripStress(text))) err(file, `mélange de lettres latines et cyrilliques dans « ${text} » (${where})`);
}

/** Parcourt récursivement un JSON et vérifie les champs qui contiennent du russe. */
const RU_KEYS = new Set(['ru', 'word']);
function walk(file, node, path = '') {
  if (Array.isArray(node)) node.forEach((n, i) => walk(file, n, `${path}[${i}]`));
  else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (RU_KEYS.has(k) && typeof v === 'string') checkRussian(file, v, `${path}.${k}`);
      else walk(file, v, `${path}.${k}`);
    }
  }
}

function load(name) {
  return JSON.parse(readFileSync(join(DATA, name), 'utf8'));
}

/* 1) Tous les fichiers : JSON valide + accents. */
for (const f of readdirSync(DATA).filter((f) => f.endsWith('.json'))) {
  try {
    walk(f, load(f));
  } catch (e) {
    err(f, `JSON invalide : ${e.message}`);
  }
}

/* 2) Alphabet. */
{
  const f = 'alphabet.json';
  const { letters, groups } = load(f);
  const groupIds = groups.map((g) => g.id);
  const uppers = letters.map((l) => l.upper);
  if (letters.length !== 33) err(f, `33 lettres attendues, ${letters.length} trouvées`);
  if ('АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ' !== uppers.join('')) err(f, 'lettres manquantes ou dans le désordre');
  const shorts = new Set();
  for (const l of letters) {
    if (l.upper.toLowerCase() !== l.lower) err(f, `${l.upper} : minuscule incohérente`);
    if (!groupIds.includes(l.group)) err(f, `${l.upper} : groupe inconnu « ${l.group} »`);
    if (shorts.has(l.short)) err(f, `${l.upper} : son court « ${l.short} » en double`);
    shorts.add(l.short);
    for (const k of ['sound', 'tip', 'name']) if (!l[k]) err(f, `${l.upper} : champ « ${k} » manquant`);
    if (!l.example?.word || !l.example?.fr) err(f, `${l.upper} : exemple incomplet`);
    else if (!stripStress(l.example.word).toLowerCase().includes(l.lower)) err(f, `${l.upper} : le mot exemple « ${l.example.word} » ne contient pas la lettre`);
    for (const c of l.confusions || []) if (!uppers.includes(c)) err(f, `${l.upper} : confusion inconnue « ${c} »`);
  }
}

/* 3) Mots internationaux : niveaux cohérents avec les lettres. */
{
  const f = 'words-international.json';
  const { words, levels } = load(f);
  const alpha = load('alphabet.json').letters;
  const byGroup = (g) => alpha.filter((l) => l.group === g).map((l) => l.lower).join('');
  const L1 = byGroup('amies') + byGroup('fausses');
  const L2 = L1 + 'бгдилпфз';
  const seen = new Set();
  const levelIds = levels.map((l) => l.level);
  for (const w of words) {
    const plain = stripStress(w.ru).toLowerCase().replace(/[\s-]/g, '');
    if (seen.has(plain)) err(f, `doublon « ${w.ru} »`);
    seen.add(plain);
    if (!w.fr) err(f, `« ${w.ru} » : traduction manquante`);
    if (!levelIds.includes(w.level)) err(f, `« ${w.ru} » : niveau inconnu ${w.level}`);
    const allowed = w.level === 1 ? L1 : w.level === 2 ? L2 : null;
    if (allowed) {
      const bad = [...plain].filter((c) => !allowed.includes(c));
      if (bad.length) err(f, `« ${w.ru} » (niveau ${w.level}) utilise des lettres d'un niveau supérieur : ${[...new Set(bad)].join(' ')}`);
    }
  }
  for (const lv of levelIds) {
    const n = words.filter((w) => w.level === lv).length;
    if (n < 8) warn.push(`⚠ ${f} : seulement ${n} mots au niveau ${lv}`);
  }
}

warn.forEach((w) => console.log(w));
if (errors.length) {
  errors.forEach((e) => console.error(e));
  console.error(`\n${errors.length} erreur(s).`);
  process.exit(1);
}
console.log('✓ Données valides.');
