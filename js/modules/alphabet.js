/**
 * Module 1 — Alphabet cyrillique.
 *  - les 33 lettres en 3 groupes (amies, fausses amies, nouvelles) ;
 *  - fiche détaillée : majuscule / minuscule, imprimé / manuscrit, son, mot exemple
 *    avec audio (on ne fait JAMAIS lire la lettre seule à la synthèse vocale), astuce ;
 *  - section « sons difficiles ».
 */
import { h, mount, listenButtons, openModal, chips, translitEl } from '../core/ui.js';
import { loadData } from '../core/data.js';

/** Met en couleur les occurrences d'une lettre dans un mot (accent tonique conservé). */
export function highlightLetter(word, lower) {
  const frag = h('span', { class: 'ru' });
  for (const c of word) {
    if (c.toLowerCase() === lower) frag.append(h('span', { class: 'hl' }, c));
    else if (c === '́' && frag.lastChild?.classList?.contains('hl')) frag.lastChild.append(c);
    else frag.append(c);
  }
  return frag;
}

const groupClass = { amies: 'g1', fausses: 'g2', nouvelles: 'g3' };

export default {
  title: 'Alphabet',
  async render(view, { store, params }) {
    const [alpha, sounds] = await Promise.all([loadData('alphabet'), loadData('sounds')]);
    const { letters, groups } = alpha;
    const content = h('div');
    let filter = params.vue || 'groupes';

    /** Ouvre la fiche d'une lettre (avec navigation précédente / suivante). */
    function openLetter(index) {
      const l = letters[index];
      store.update((s) => ({ ...s, seen: { ...s.seen, [`L:${l.upper}`]: true } }));
      const group = groups.find((g) => g.id === l.group);
      const showTr = store.get().settings.showTranslit;
      const body = h('div', { class: 'letter-detail' },
        h('p', {}, h('span', { class: `tag ${groupClass[l.group]}` }, group.emoji, ' ', group.label),
          ' ', h('span', { class: 'muted small' }, 'Nom de la lettre : '), h('span', { class: 'ru' }, `« ${l.name} »`)),
        h('div', { class: 'forms' },
          h('div', { class: 'form' }, h('div', { class: 'big ru' }, l.upper, ' ', l.lower), h('div', { class: 'lbl' }, 'Imprimé')),
          h('div', { class: 'form' }, h('div', { class: 'script', lang: 'ru' }, l.upper, ' ', l.lower), h('div', { class: 'lbl' }, 'Manuscrit')),
        ),
        h('p', {}, h('strong', {}, 'Son : '), l.sound),
        l.script ? h('p', { class: 'note warn' }, '✍️ ', l.script) : null,
        h('h3', {}, 'Mot exemple'),
        h('div', { class: 'example' },
          h('span', { class: 'word' }, highlightLetter(l.example.word, l.lower)),
          listenButtons(l.example.word, { label: l.example.word }),
        ),
        h('p', {}, h('span', { class: 'muted' }, '= '), l.example.fr,
          l.example.pron ? [h('span', { class: 'muted' }, ' · se prononce '), h('em', {}, `« ${l.example.pron} »`)] : null),
        showTr ? h('p', { class: 'small' }, 'Transcription : ', translitEl(l.example.word)) : null,
        h('div', { class: 'note' }, '💡 ', l.tip),
      );
      const prev = h('button', { class: 'btn', type: 'button', disabled: index === 0 }, '← ', index > 0 ? letters[index - 1].upper : '');
      const next = h('button', { class: 'btn primary', type: 'button', disabled: index === letters.length - 1 }, index < letters.length - 1 ? letters[index + 1].upper : '', ' →');
      const modal = openModal(`Lettre ${l.upper} ${l.lower}`, body, [prev, next]);
      prev.addEventListener('click', () => { modal.close(); openLetter(index - 1); });
      next.addEventListener('click', () => { modal.close(); openLetter(index + 1); });
    }

    function letterCard(l) {
      const seen = store.get().seen[`L:${l.upper}`];
      return h('button', {
        type: 'button', class: `letter-card ${groupClass[l.group]}`,
        'aria-label': `Lettre ${l.upper}, son ${l.short}`,
        dataset: { letter: l.upper },
        onclick: () => {
          openLetter(letters.indexOf(l));
          renderContent(); // met à jour la pastille « vu »
        },
      },
      seen ? h('span', { class: 'seen-dot', title: 'Déjà consultée' }, '✓') : null,
      h('span', { class: 'glyph' }, l.upper, l.lower),
      h('span', { class: 'snd' }, l.short));
    }

    function renderGroups() {
      return groups.map((g) => {
        const list = letters.filter((l) => l.group === g.id);
        return h('section', {},
          h('h2', {}, g.emoji, ' ', g.label, ' ', h('span', { class: 'muted small' }, `(${list.length})`)),
          h('p', { class: 'muted' }, g.description),
          h('div', { class: 'letter-grid' }, list.map(letterCard)));
      });
    }

    function renderSounds() {
      const vt = sounds.vowelTable;
      return [
        h('p', {}, 'Les sons qui n’existent pas en français, et les règles de prononciation à connaître dès le début. Écoutez chaque exemple, puis répétez à voix haute.'),
        h('section', { class: 'card' },
          h('h2', { style: { marginTop: 0 } }, vt.title),
          h('p', {}, vt.explain),
          h('table', { class: 'simple' },
            h('tr', {}, h('th', {}, 'Dure'), vt.hard.map((v, i) => h('td', { class: 'ru' }, v, h('div', { class: 'small muted' }, vt.hardSounds[i])))),
            h('tr', {}, h('th', {}, 'Douce'), vt.soft.map((v, i) => h('td', { class: 'ru' }, v, h('div', { class: 'small muted' }, vt.softSounds[i])))))),
        sounds.sections.map((s) => h('section', { class: 'card', id: `son-${s.id}` },
          h('h2', { style: { marginTop: 0 } }, s.title),
          s.explain.map((p) => h('p', {}, p)),
          s.examples.length ? h('div', { class: 'pairs' }, s.examples.map((e) =>
            h('div', { class: 'pair' }, h('span', { class: 'ru' }, e.ru), listenButtons(e.ru, { compact: true, label: e.ru }), h('span', { class: 'fr' }, e.fr)))) : null,
          s.pairs.length ? [
            h('h3', {}, 'Comparez :'),
            h('div', { class: 'pairs' }, s.pairs.map((p) => h('div', { class: 'pair' },
              h('span', { class: 'ru' }, p.a.ru), listenButtons(p.a.ru, { compact: true, label: p.a.ru }), h('span', { class: 'fr' }, p.a.fr),
              h('span', { class: 'muted' }, '≠'),
              h('span', { class: 'ru' }, p.b.ru), listenButtons(p.b.ru, { compact: true, label: p.b.ru }), h('span', { class: 'fr' }, p.b.fr)))),
          ] : null)),
      ];
    }

    function renderAll() {
      return h('div', { class: 'letter-grid' }, letters.map(letterCard));
    }

    function renderContent() {
      const parts = { groupes: renderGroups, ordre: renderAll, sons: renderSounds }[filter]();
      mount(content, parts);
    }

    const seenCount = letters.filter((l) => store.get().seen[`L:${l.upper}`]).length;
    mount(view,
      h('h1', {}, '🔤 L’alphabet cyrillique'),
      h('p', {}, '33 lettres, dont beaucoup que vous connaissez déjà. Touchez une lettre pour voir sa fiche : son, forme manuscrite, mot exemple à écouter et astuce pour la retenir.'),
      h('p', { class: 'small muted' }, `Fiches consultées : ${seenCount} / 33. Quand vous êtes prêt, entraînez-vous dans `, h('a', { href: '#/lettres' }, 'Lettres 🎯'), '.'),
      chips([
        { value: 'groupes', label: 'Par groupes' },
        { value: 'ordre', label: 'Ordre alphabétique' },
        { value: 'sons', label: 'Sons difficiles' },
      ], filter, (v) => { filter = v; renderContent(); }),
      content,
    );
    renderContent();
  },
};
