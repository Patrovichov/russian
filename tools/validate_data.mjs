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
      else if (k === 'forms' && v && typeof v === 'object') {
        // Formes verbales : { "я": "говорю́", "ты": "говори́шь" }
        for (const [p, f] of Object.entries(v)) checkRussian(file, f, `${path}.forms.${p}`);
      } else if (typeof v === 'string' && k !== '_doc') checkLoose(file, v, `${path}.${k}`);
      else walk(file, v, `${path}.${k}`);
    }
  } else if (typeof node === 'string') checkLoose(file, node, path);
}

/**
 * Contrôle « souple » des autres chaînes (options d'exercices, tableaux…) :
 * une chaîne entièrement cyrillique (sans lettre latine) est traitée comme du russe.
 * Les chaînes mixtes (« il a dix ans (ему́…) ») sont du français : ignorées.
 */
function checkLoose(file, text, where) {
  if (/[а-яё]/i.test(text) && !/[a-z]/i.test(stripStress(text))) checkRussian(file, text.replace(/_+/g, ' '), where);
}

function load(name) {
  return JSON.parse(readFileSync(join(DATA, name), 'utf8'));
}

/* 1) Tous les fichiers (y compris les sous-dossiers) : JSON valide + accents. */
const allFiles = readdirSync(DATA, { recursive: true }).filter((f) => f.endsWith('.json'));
for (const f of allFiles) {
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

/* 4) Vocabulaire par thèmes. */
{
  const index = load('vocab/index.json');
  const seenRu = new Map();
  for (const id of index.themes) {
    const f = `vocab/${id}.json`;
    let theme;
    try {
      theme = load(f);
    } catch {
      err('vocab/index.json', `thème « ${id} » listé mais fichier ${f} introuvable ou invalide`);
      continue;
    }
    if (theme.id !== id) err(f, `id « ${theme.id} » différent du nom de fichier`);
    for (const k of ['title', 'emoji', 'description']) if (!theme[k]) err(f, `champ « ${k} » manquant`);
    if (!Array.isArray(theme.words) || theme.words.length < 5) err(f, 'il faut au moins 5 mots');
    for (const w of theme.words || []) {
      if (!w.ru || !w.fr) err(f, `mot incomplet : ${JSON.stringify(w)}`);
      if (w.g && !['m', 'f', 'n', 'pl'].includes(w.g)) err(f, `« ${w.ru} » : genre inconnu « ${w.g} »`);
      const key = stripStress(w.ru).toLowerCase();
      if (seenRu.has(key)) err(f, `« ${w.ru} » existe déjà dans le thème ${seenRu.get(key)}`);
      seenRu.set(key, id);
    }
  }
  const unlisted = allFiles.filter((f) => f.startsWith('vocab/') && f !== 'vocab/index.json' && !index.themes.includes(f.slice(6, -5)));
  unlisted.forEach((f) => warn.push(`⚠ ${f} n'est pas listé dans vocab/index.json (il n'apparaîtra pas sur le site)`));
  // Les nombres doivent avoir un champ n unique, de 0 à 100.
  const nums = load('vocab/nombres.json').words.map((w) => w.n);
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 100) || new Set(nums).size !== nums.length) err('vocab/nombres.json', 'champ n manquant, en double ou hors de 0-100');
}

/* 5) Phrases et dialogues. */
{
  const f = 'phrases.json';
  for (const sec of load(f).sections) {
    if (!sec.id || !sec.title || !sec.phrases?.length) err(f, `section incomplète « ${sec.id} »`);
    for (const p of sec.phrases || []) if (!p.ru || !p.fr) err(f, `phrase incomplète dans ${sec.id}`);
  }
  const g = 'dialogues.json';
  for (const d of load(g).dialogues) {
    for (const l of d.lines) {
      if (!d.roles[l.who]) err(g, `${d.id} : rôle « ${l.who} » inconnu`);
      if (!l.ru || !l.fr) err(g, `${d.id} : réplique incomplète`);
    }
    for (const r of Object.values(d.roles)) if (!['f', 'm'].includes(r.voice)) err(g, `${d.id} : voice doit valoir f ou m`);
  }
}

/* 6) Grammaire : réponse parmi les options. */
{
  const f = 'grammar.json';
  const ids = new Set();
  for (const l of load(f).lessons) {
    if (ids.has(l.id)) err(f, `leçon « ${l.id} » en double`);
    ids.add(l.id);
    for (const k of ['title', 'summary']) if (!l[k]) err(f, `${l.id} : champ « ${k} » manquant`);
    if (!l.exercises?.length) err(f, `${l.id} : aucun exercice`);
    for (const [i, x] of (l.exercises || []).entries()) {
      if (!['gap', 'choose'].includes(x.type)) err(f, `${l.id} ex. ${i + 1} : type inconnu`);
      if (!x.options?.includes(x.answer)) err(f, `${l.id} ex. ${i + 1} : la réponse n'est pas dans les options`);
      if (new Set(x.options).size !== x.options?.length) err(f, `${l.id} ex. ${i + 1} : options en double`);
      if (x.type === 'gap' && !x.ru?.includes('___')) err(f, `${l.id} ex. ${i + 1} : trou « ___ » manquant`);
    }
    for (const r of l.table?.rows || []) if (r.length !== l.table.headers.length) err(f, `${l.id} : ligne de tableau de longueur incorrecte`);
  }
}

/* 7) Écoute : questions cohérentes. */
{
  const f = 'listening.json';
  const ids = new Set();
  for (const t of load(f).texts) {
    if (ids.has(t.id)) err(f, `texte « ${t.id} » en double`);
    ids.add(t.id);
    if (!t.sentences?.length) err(f, `${t.id} : aucune phrase`);
    for (const s of t.sentences || []) if (!s.ru || !s.fr) err(f, `${t.id} : phrase incomplète`);
    for (const q of t.questions || []) if (!q.options?.includes(q.answer)) err(f, `${t.id} : « ${q.q} » — réponse absente des options`);
  }
}

/* 8) Plan de 12 semaines : liens vers des pages qui existent. */
{
  const f = 'plan.json';
  const plan = load(f);
  const known = {
    vocabulaire: new Set(load('vocab/index.json').themes),
    phrases: new Set(load('phrases.json').sections.map((x) => x.id)),
    dialogue: new Set(load('dialogues.json').dialogues.map((x) => x.id)),
    grammaire: new Set(load('grammar.json').lessons.map((x) => x.id)),
    ecoute: new Set(load('listening.json').texts.map((x) => x.id)),
  };
  const ROUTES = ['', 'plan', 'progres', 'alphabet', 'lettres', 'lecture', 'ecriture', 'vocabulaire', 'phrases', 'grammaire', 'ecoute', 'reglages'];
  const checkHref = (href, where) => {
    const m = /^#\/([^?]*)(?:\?(.*))?$/.exec(href || '');
    if (!m) return err(f, `${where} : lien invalide « ${href} »`);
    const [name, a, b] = m[1].split('/');
    if (!ROUTES.includes(name)) return err(f, `${where} : page inconnue « ${href} »`);
    if (name === 'phrases' && a === 'dialogue') { if (!known.dialogue.has(b)) err(f, `${where} : dialogue inconnu « ${href} »`); }
    else if (a && known[name] && !known[name].has(a)) err(f, `${where} : « ${a} » introuvable (${href})`);
  };
  if (plan.weeks?.length !== 12) err(f, '12 semaines attendues');
  for (const w of plan.weeks || []) {
    if (w.days?.length !== 7) err(f, `semaine ${w.week} : 7 jours attendus`);
    for (const [d, day] of (w.days || []).entries()) {
      if (!day.title || !day.tasks?.length) err(f, `S${w.week} J${d + 1} : jour incomplet`);
      for (const [i, t] of (day.tasks || []).entries()) {
        if (!t.text || !(t.min > 0)) err(f, `S${w.week} J${d + 1} tâche ${i + 1} : texte ou durée manquants`);
        checkHref(t.href, `S${w.week} J${d + 1} tâche ${i + 1}`);
      }
    }
  }
}

warn.forEach((w) => console.log(w));
if (errors.length) {
  errors.forEach((e) => console.error(e));
  console.error(`\n${errors.length} erreur(s).`);
  process.exit(1);
}
console.log('✓ Données valides.');
