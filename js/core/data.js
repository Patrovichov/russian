/**
 * Chargement des fichiers de données JSON (dossier data/), avec cache.
 * Chaque module appelle loadData('alphabet') → data/alphabet.json.
 */
const cache = new Map();

export function loadData(name) {
  if (!cache.has(name)) {
    const p = fetch(`data/${name}.json`).then((res) => {
      if (!res.ok) throw new Error(`Impossible de charger data/${name}.json (${res.status})`);
      return res.json();
    });
    p.catch(() => cache.delete(name)); // on pourra réessayer
    cache.set(name, p);
  }
  return cache.get(name);
}
