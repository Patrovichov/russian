/**
 * Petits graphiques SVG faits main (aucune bibliothèque) pour la page « Progrès ».
 *  - lineChart : courbe d'une seule série (trait 2 px, voile à 10 %, point final
 *    étiqueté), réticule vertical + infobulle au survol, au doigt et au clavier ;
 *  - columnChart : colonnes (≤ 24 px, bout arrondi de 4 px, base carrée),
 *    infobulle par colonne.
 * Couleurs : variables CSS --chart-1 (série), --chart-grid, --text, --muted,
 * réglées séparément pour le thème clair et le thème sombre (css/components.css).
 * Chaque graphique est accompagné d'un tableau des valeurs (voir progress.js).
 */
const NS = 'http://www.w3.org/2000/svg';

function el(tag, attrs = {}, text) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text;
  return e;
}

/** Maximum « rond » pour l'axe : 1, 2, 5, 10, 20, 50… (au moins 4). */
export function niceMax(v) {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

/** Graduations régulières de 0 à max (5 au plus), toutes entières. */
export function ticks(max) {
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000].find((s) => max / s <= 4) || Math.ceil(max / 4);
  const out = [];
  for (let v = 0; v <= max; v += step) out.push(v);
  return out;
}

/** Indices des étiquettes de l'axe horizontal (environ une tous les 70 px). */
function xLabelIndexes(n, width) {
  const maxLabels = Math.max(2, Math.floor(width / 70));
  if (n <= maxLabels) return [...Array(n).keys()];
  const step = Math.ceil((n - 1) / (maxLabels - 1));
  const idx = [];
  for (let i = 0; i < n; i += step) idx.push(i);
  if (idx.at(-1) !== n - 1) {
    if (n - 1 - idx.at(-1) < step / 2) idx.pop();
    idx.push(n - 1);
  }
  return idx;
}

/**
 * Prépare le cadre commun : SVG, grille horizontale, axe des valeurs, infobulle.
 * @returns {{svg, plot, x0, x1, y, tip, w, h, max}}
 */
function frame(container, { data, height, ariaLabel }) {
  container.replaceChildren();
  container.classList.add('chart');
  const w = Math.max(280, container.clientWidth || 600);
  const h = height;
  const max = niceMax(Math.max(...data.map((d) => d.value), 0));
  const left = 8 + String(max).length * 8;
  const pad = { top: 16, right: 40, bottom: 26, left };
  const y = (v) => pad.top + (h - pad.top - pad.bottom) * (1 - v / max);
  const svg = el('svg', { width: w, height: h, viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': ariaLabel, tabindex: '0' });
  for (const t of ticks(max)) {
    svg.append(el('line', { x1: pad.left, x2: w - pad.right, y1: y(t), y2: y(t), class: 'grid' }));
    svg.append(el('text', { x: pad.left - 6, y: y(t) + 4, 'text-anchor': 'end', class: 'tick' }, String(t)));
  }
  const tip = document.createElement('div');
  tip.className = 'chart-tip';
  tip.hidden = true;
  tip.setAttribute('role', 'status');
  container.append(svg, tip);
  return { svg, tip, w, h, max, y, x0: pad.left, x1: w - pad.right, bottom: h - pad.bottom };
}

/** Place l'infobulle au-dessus du point (x, y), sans déborder du graphique. */
function showTip(f, x, y, title, value) {
  f.tip.replaceChildren();
  const t = document.createElement('div');
  t.className = 'tip-title';
  t.textContent = title;
  const v = document.createElement('div');
  v.textContent = value;
  f.tip.append(t, v);
  f.tip.hidden = false;
  const tw = f.tip.offsetWidth;
  f.tip.style.left = `${Math.min(f.w - tw - 2, Math.max(2, x - tw / 2))}px`;
  f.tip.style.top = `${Math.max(0, y - f.tip.offsetHeight - 12)}px`;
}

/**
 * Courbe d'une série.
 * @param {HTMLElement} container
 * @param {object} o { data: [{label, value}], height, ariaLabel, format: (d) => texte de l'infobulle }
 */
export function lineChart(container, o) {
  const { data } = o;
  const f = frame(container, { data, height: o.height || 220, ariaLabel: o.ariaLabel });
  const n = data.length;
  const x = (i) => (n === 1 ? (f.x0 + f.x1) / 2 : f.x0 + ((f.x1 - f.x0) * i) / (n - 1));
  const pts = data.map((d, i) => [x(i), f.y(d.value)]);
  const line = pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join('');
  f.svg.append(el('path', { d: `${line}L${x(n - 1)},${f.bottom}L${x(0)},${f.bottom}Z`, class: 'area' }));
  f.svg.append(el('path', { d: line, class: 'line' }));
  for (const i of xLabelIndexes(n, f.x1 - f.x0)) {
    const anchor = i === 0 && n > 1 ? 'start' : i === n - 1 && n > 1 ? 'end' : 'middle';
    f.svg.append(el('text', { x: x(i), y: f.h - 6, 'text-anchor': anchor, class: 'tick' }, data[i].label));
  }
  // Point final + sa valeur (étiquette directe unique).
  const [ex, ey] = pts[n - 1];
  f.svg.append(el('circle', { cx: ex, cy: ey, r: 4.5, class: 'dot' }));
  f.svg.append(el('text', { x: ex + 8, y: ey + 4, class: 'end-label' }, String(data[n - 1].value)));

  // Réticule + infobulle : la souris (ou le doigt) choisit le jour le plus proche.
  const cross = el('line', { y1: 8, y2: f.bottom, class: 'crosshair', visibility: 'hidden' });
  const hot = el('circle', { r: 5, class: 'dot', visibility: 'hidden' });
  f.svg.append(cross, hot);
  let current = n - 1;
  const show = (i) => {
    current = i;
    const [px, py] = pts[i];
    cross.setAttribute('x1', px); cross.setAttribute('x2', px); cross.setAttribute('visibility', 'visible');
    hot.setAttribute('cx', px); hot.setAttribute('cy', py); hot.setAttribute('visibility', 'visible');
    showTip(f, px, py, data[i].title || data[i].label, o.format ? o.format(data[i]) : String(data[i].value));
  };
  const hide = () => { cross.setAttribute('visibility', 'hidden'); hot.setAttribute('visibility', 'hidden'); f.tip.hidden = true; };
  f.svg.addEventListener('pointermove', (e) => {
    const r = f.svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) * f.w) / r.width;
    const i = n === 1 ? 0 : Math.round(((px - f.x0) / (f.x1 - f.x0)) * (n - 1));
    show(Math.max(0, Math.min(n - 1, i)));
  });
  f.svg.addEventListener('pointerleave', hide);
  f.svg.addEventListener('focus', () => show(current));
  f.svg.addEventListener('blur', hide);
  f.svg.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      show(Math.max(0, Math.min(n - 1, current + (e.key === 'ArrowRight' ? 1 : -1))));
    }
  });
  return { show, hide };
}

/**
 * Colonnes (une par jour).
 * @param {HTMLElement} container
 * @param {object} o { data: [{label, value, title}], height, ariaLabel, format }
 */
export function columnChart(container, o) {
  const { data } = o;
  const f = frame(container, { data, height: o.height || 180, ariaLabel: o.ariaLabel });
  const n = data.length;
  const slot = (f.x1 - f.x0) / n;
  const bw = Math.max(2, Math.min(24, slot - 2)); // 2 px d'air entre colonnes voisines
  const cx = (i) => f.x0 + slot * (i + 0.5);
  const bars = data.map((d, i) => {
    const top = f.y(d.value);
    const hgt = f.bottom - top;
    const r = Math.min(4, hgt, bw / 2);
    const x = cx(i) - bw / 2;
    // Bout arrondi en haut, base carrée sur l'axe.
    const path = hgt <= 0 ? '' : `M${x},${f.bottom}V${top + r}Q${x},${top} ${x + r},${top}H${x + bw - r}Q${x + bw},${top} ${x + bw},${top + r}V${f.bottom}Z`;
    const bar = el('path', { d: path, class: 'bar' });
    f.svg.append(bar);
    return bar;
  });
  f.svg.append(el('line', { x1: f.x0, x2: f.x1, y1: f.bottom, y2: f.bottom, class: 'baseline' }));
  for (const i of xLabelIndexes(n, f.x1 - f.x0)) {
    f.svg.append(el('text', { x: cx(i), y: f.h - 6, 'text-anchor': 'middle', class: 'tick' }, data[i].label));
  }
  // Zones de survol : toute la hauteur de la colonne (plus facile à viser que la barre).
  let current = n - 1;
  const show = (i) => {
    current = i;
    bars.forEach((b, j) => b.classList.toggle('hover', i === j));
    showTip(f, cx(i), f.y(data[i].value), data[i].title || data[i].label, o.format ? o.format(data[i]) : String(data[i].value));
  };
  const hide = () => { bars.forEach((b) => b.classList.remove('hover')); f.tip.hidden = true; };
  data.forEach((_, i) => {
    const hit = el('rect', { x: f.x0 + slot * i, y: 0, width: slot, height: f.bottom, class: 'hit' });
    hit.addEventListener('pointerenter', () => show(i));
    f.svg.append(hit);
  });
  f.svg.addEventListener('pointerleave', hide);
  f.svg.addEventListener('focus', () => show(current));
  f.svg.addEventListener('blur', hide);
  f.svg.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      show(Math.max(0, Math.min(n - 1, current + (e.key === 'ArrowRight' ? 1 : -1))));
    }
  });
  return { show, hide };
}
