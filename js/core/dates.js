/**
 * Petites fonctions de dates, en heure LOCALE, au format 'AAAA-MM-JJ'.
 * On manipule des chaînes plutôt que des objets Date pour que la
 * sauvegarde JSON reste lisible et que les comparaisons soient simples.
 */

/** Date du jour au format 'AAAA-MM-JJ' (heure locale). */
export function today(now = new Date()) {
  return toISODate(now);
}

/** Convertit un objet Date en 'AAAA-MM-JJ' (heure locale). */
export function toISODate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Transforme 'AAAA-MM-JJ' en Date locale à midi (évite les soucis d'heure d'été). */
export function parseISODate(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

/** Ajoute n jours à une date 'AAAA-MM-JJ'. */
export function addDays(s, n) {
  const d = parseISODate(s);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

/** Nombre de jours entre a et b (b - a). */
export function daysBetween(a, b) {
  return Math.round((parseISODate(b) - parseISODate(a)) / 86400000);
}
