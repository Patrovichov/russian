/**
 * Outils texte pour le russe :
 *  - l'accent tonique est stocké dans les données avec le caractère combinant
 *    U+0301 (ex. "рестора́н") ;
 *  - on le retire avant la synthèse vocale et pour comparer des réponses tapées ;
 *  - on produit une transcription latine « à la française », indicative.
 */

export const STRESS = '́';
const VOWELS = 'аеёиоуыэюяАЕЁИОУЫЭЮЯ';

/** Retire les marques d'accent tonique. */
export function stripStress(s) {
  return String(s).replace(/́/g, '');
}

/**
 * Normalise une réponse pour la comparer : minuscules, sans accent tonique,
 * espaces resserrés, ё → е (les Russes écrivent souvent е à la place de ё).
 */
export function normalizeAnswer(s) {
  return stripStress(s)
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[.,!?;:«»"'()\-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Normalise un texte français pour comparer (sans accents, minuscules). */
export function normalizeFrench(s) {
  return String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Compte les voyelles d'un mot (sans la marque d'accent). */
export function countVowels(word) {
  return [...stripStress(word)].filter((c) => VOWELS.includes(c)).length;
}

/**
 * Vérifie qu'un mot a bien son accent tonique marqué.
 * Règle du projet : tout mot de 2 voyelles ou plus porte U+0301,
 * sauf s'il contient ё (toujours accentué). Les monosyllabes n'en ont pas besoin.
 * Pour une expression de plusieurs mots, chaque mot est vérifié.
 */
export function hasRequiredStress(text) {
  return String(text)
    .split(/[\s\-–—,.!?;:«»"()]+/)
    .filter(Boolean)
    .every((w) => countVowels(w) < 2 || w.includes(STRESS) || /ё/i.test(w));
}

/* ---------- Transcription latine « à la française » ---------- */

const TRANSLIT = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', ж: 'j', з: 'z', и: 'i', й: 'ï',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't',
  у: 'ou', ф: 'f', х: 'kh', ц: 'ts', ч: 'tch', ш: 'ch', щ: 'chtch', ъ: '',
  ы: 'y', ь: "'", э: 'è', ю: 'iou', я: 'ia', ё: 'io',
};

/**
 * Transcrit un texte russe en segments latins.
 * Retourne un tableau { text, stressed } pour pouvoir mettre la voyelle
 * accentuée en gras à l'affichage. Les monosyllabes ont leur voyelle en gras.
 */
export function transliterateSegments(text) {
  const out = [];
  // On traite mot par mot pour gérer les monosyllabes.
  const tokens = String(text).split(/(\s+|[-–—,.!?;:«»"()]+)/);
  for (const token of tokens) {
    if (!token) continue;
    if (!/[а-яё]/i.test(token)) {
      out.push({ text: token, stressed: false });
      continue;
    }
    const chars = [...token];
    const single = countVowels(token) === 1 && !token.includes(STRESS);
    let prev = ''; // lettre précédente (pour е/ё en début de mot ou après voyelle)
    for (let i = 0; i < chars.length; i++) {
      const c = chars[i];
      if (c === STRESS) continue;
      const lower = c.toLowerCase();
      const upper = c !== lower;
      const stressed =
        VOWELS.includes(c) && (chars[i + 1] === STRESS || single || lower === 'ё');
      let t;
      if (lower === 'е') {
        // е se dit « ié » en début de mot, après voyelle ou après ь/ъ ; « é » sinon.
        t = !prev || VOWELS.includes(prev) || 'ьъЬЪ'.includes(prev) ? 'ié' : 'é';
      } else if (lower in TRANSLIT) {
        t = TRANSLIT[lower];
      } else {
        t = c;
      }
      if (upper && t) t = t[0].toUpperCase() + t.slice(1);
      out.push({ text: t, stressed });
      prev = c;
    }
  }
  // Fusionne les segments consécutifs de même type (plus léger à afficher).
  return out.reduce((acc, seg) => {
    const last = acc[acc.length - 1];
    if (last && last.stressed === seg.stressed) last.text += seg.text;
    else acc.push({ ...seg });
    return acc;
  }, []);
}

/** Version texte simple : la voyelle accentuée est en MAJUSCULES. */
export function transliterate(text) {
  return transliterateSegments(text)
    .map((s) => (s.stressed ? s.text.toUpperCase() : s.text))
    .join('');
}
