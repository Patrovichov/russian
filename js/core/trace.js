/**
 * Évaluation d'un tracé de lettre (module Écriture), sur des masques de pixels.
 * Fonctions pures : les masques sont des tableaux (Uint8Array…) où 1 = pixel encré.
 *
 *  - couverture : quelle part du modèle a été recouverte par le tracé ?
 *    (on compare au tracé « épaissi », pour tolérer un petit décalage)
 *  - précision : quelle part du tracé tombe dans la zone du modèle ?
 *    (on compare au modèle « épaissi », pour la même raison)
 */
export function traceScore({ model, modelZone, ink, inkFat }) {
  let modelPx = 0;
  let covered = 0;
  let inkPx = 0;
  let inside = 0;
  for (let i = 0; i < model.length; i++) {
    if (model[i]) {
      modelPx++;
      if (inkFat[i]) covered++;
    }
    if (ink[i]) {
      inkPx++;
      if (modelZone[i]) inside++;
    }
  }
  const coverage = modelPx ? covered / modelPx : 0;
  const precision = inkPx ? inside / inkPx : 0;
  const score = coverage * precision;
  const stars = score >= 0.7 ? 3 : score >= 0.45 ? 2 : score >= 0.25 ? 1 : 0;
  return { coverage, precision, score, stars };
}

/** Convertit les données RGBA d'un canvas en masque (pixel encré si opacité > 40). */
export function alphaMask(imageData) {
  const { data } = imageData;
  const mask = new Uint8Array(data.length / 4);
  for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4 + 3] > 40 ? 1 : 0;
  return mask;
}
