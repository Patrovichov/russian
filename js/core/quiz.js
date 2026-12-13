/**
 * Fonctions communes aux quiz (pures, testables sans navigateur).
 */

/**
 * Construit une liste de choix : la bonne réponse + des distracteurs.
 * Les « confusions » (éléments souvent confondus) sont prioritaires,
 * pour que le quiz entraîne vraiment à distinguer В/Б, Ш/Щ, И/Ы…
 *
 * @param {*} answer bonne réponse
 * @param {Array} pool tous les choix possibles
 * @param {Array} confusions choix à privilégier comme distracteurs
 * @param {number} n nombre total de choix
 * @param {function} random générateur aléatoire (pour les tests)
 */
export function buildOptions(answer, pool, confusions = [], n = 4, random = Math.random) {
  const shuffle = (arr) => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const others = [...new Set(pool)].filter((x) => x !== answer);
  const conf = shuffle(confusions.filter((c) => others.includes(c))).slice(0, Math.min(2, n - 1));
  const rest = shuffle(others.filter((x) => !conf.includes(x))).slice(0, n - 1 - conf.length);
  return shuffle([answer, ...conf, ...rest]);
}

/**
 * Masque la première occurrence d'une lettre dans un mot (en ignorant la casse).
 * Renvoie { before, after } ; la marque d'accent qui suit la lettre est retirée
 * avec elle (sinon elle « flotterait » sur le trou).
 */
export function maskLetter(word, lower) {
  const chars = [...word];
  const i = chars.findIndex((c) => c.toLowerCase() === lower);
  if (i < 0) return null;
  const skip = chars[i + 1] === '́' ? 2 : 1;
  return { before: chars.slice(0, i).join(''), after: chars.slice(i + skip).join('') };
}

/** Distance d'édition (Levenshtein) entre deux chaînes. */
export function levenshtein(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  }
  return dp[a.length][b.length];
}

/**
 * Compare une réponse libre aux réponses attendues, avec tolérance aux fautes
 * de frappe : 1 faute permise à partir de 5 lettres, 2 à partir de 9.
 * Les précisions entre parenthèses sont facultatives : « carte (géographique) »
 * accepte « carte ». La fonction de normalisation est fournie par l'appelant.
 *
 * @returns {'exact'|'close'|false}
 */
export function matchAnswer(input, expected, normalize) {
  const a = normalize(input);
  if (!a) return false;
  const targets = new Set();
  for (const e of expected) {
    targets.add(normalize(e));
    targets.add(normalize(e.replace(/\(.*?\)/g, '')));
  }
  if (targets.has(a)) return 'exact';
  for (const t of targets) {
    const tol = t.length >= 9 ? 2 : t.length >= 5 ? 1 : 0;
    if (tol && levenshtein(a, t) <= tol) return 'close';
  }
  return false;
}

/** Ressemblance entre deux chaînes, de 0 (rien à voir) à 1 (identiques). */
export function similarity(a, b) {
  if (!a && !b) return 1;
  return 1 - levenshtein(a, b) / Math.max(a.length, b.length);
}

/**
 * Compare lettre à lettre une réponse à la bonne réponse (alignement de Levenshtein).
 * Renvoie une liste de { ch, status } avec status :
 *   'ok'      lettre juste
 *   'wrong'   lettre fausse (ch = la bonne lettre, got = la lettre tapée)
 *   'missing' lettre oubliée (ch = la bonne lettre)
 *   'extra'   lettre en trop (ch = la lettre tapée)
 */
export function diffChars(expected, given) {
  const a = [...expected];
  const b = [...given];
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  // Remontée du chemin optimal, de la fin vers le début.
  const out = [];
  let i = a.length;
  let j = b.length;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) {
      out.push(a[i - 1] === b[j - 1] ? { ch: a[i - 1], status: 'ok' } : { ch: a[i - 1], got: b[j - 1], status: 'wrong' });
      i--; j--;
    } else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
      out.push({ ch: a[i - 1], status: 'missing' });
      i--;
    } else {
      out.push({ ch: b[j - 1], status: 'extra' });
      j--;
    }
  }
  return out.reverse();
}

/**
 * Écrit un nombre de 0 à 100 en russe à partir de la liste des nombres de base
 * (data/vocab/nombres.json : { n, ru }). 21 = « два́дцать оди́н ».
 */
export function numberToRussian(n, base) {
  const byN = new Map(base.map((w) => [w.n, w.ru]));
  if (byN.has(n)) return byN.get(n);
  const tens = Math.floor(n / 10) * 10;
  const units = n % 10;
  if (n > 20 && n < 100 && byN.has(tens) && byN.has(units)) return `${byN.get(tens)} ${byN.get(units)}`;
  throw new Error(`Nombre non géré : ${n}`);
}
