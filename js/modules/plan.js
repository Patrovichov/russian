/**
 * Module 9 — Plan de 12 semaines.
 *  - #/plan            : vue d'ensemble des 12 semaines + date de début modifiable ;
 *  - #/plan/<s>/<j>    : un jour précis (pour rattraper ou prendre de l'avance).
 * La carte d'un jour (dayCard) est aussi utilisée par la page d'accueil « Aujourd'hui ».
 */
import { h, mount, progressBar, toast } from '../core/ui.js';
import { loadData } from '../core/data.js';
import { setTask } from '../core/storage.js';
import { planStatus, taskKey, doneCount, isDayDone, paceMessage } from '../core/plan.js';
import { today, addDays, parseISODate } from '../core/dates.js';

/**
 * Carte d'un jour du plan, avec ses cases à cocher.
 * @param {object} store
 * @param {object} d jour (voir flatDays)
 * @param {object} opts { heading: titre affiché, onChange: rappel après chaque coche }
 */
export function dayCard(store, d, opts = {}) {
  const total = d.data.tasks.reduce((a, t) => a + t.min, 0);
  const bar = h('div');
  const done = h('div', { class: 'day-done', 'aria-live': 'polite' });
  const refresh = () => {
    const checks = store.get().plan;
    const n = doneCount(checks, d);
    mount(bar, progressBar(n / d.data.tasks.length, 'Tâches du jour'));
    done.textContent = isDayDone(checks, d) ? '🎉 Journée terminée ! Молоде́ц (bravo) !' : `${n} / ${d.data.tasks.length} tâches faites`;
    done.classList.toggle('ok', isDayDone(checks, d));
  };
  const items = d.data.tasks.map((t, i) => {
    const key = taskKey(d.week, d.day, i);
    const cb = h('input', { type: 'checkbox', checked: !!store.get().plan[key], id: `task-${key}`, dataset: { key } });
    cb.addEventListener('change', () => {
      store.update((s) => setTask(s, key, cb.checked));
      li.classList.toggle('checked', cb.checked);
      refresh();
      opts.onChange?.();
    });
    const li = h('li', { class: `task${cb.checked ? ' checked' : ''}` },
      cb,
      h('label', { for: `task-${key}` }, t.text, h('span', { class: 'small muted' }, ` · ${t.min} min`)),
      h('a', { class: 'btn small', href: t.href }, 'Y aller →'));
    return li;
  });
  refresh();
  return h('section', { class: 'card day-card', dataset: { week: d.week, day: d.day } },
    h('p', { class: 'small muted', style: { margin: 0 } }, `Semaine ${d.week} · ${d.weekData.title} · jour ${d.day}/7`),
    h('h2', { style: { margin: '4px 0 8px' } }, opts.heading || d.data.title),
    h('p', { class: 'small muted' }, `⏱ Environ ${total} minutes. Faites l’activité, puis cochez la case.`),
    h('ul', { class: 'tasks' }, items),
    bar, done);
}

export default {
  title: 'Plan de 12 semaines',
  async render(view, { store, rest }) {
    const plan = await loadData('plan');

    const w = Number(rest[0]);
    const dnum = Number(rest[1]);
    const status = planStatus(plan, store.get().plan, store.get().startDate, today());
    const one = status.days.find((x) => x.week === w && x.day === dnum);
    if (one) return renderDay(one);
    renderOverview();

    /* ---------------- Un jour ---------------- */
    function renderDay(d) {
      const prev = status.days[d.index - 1];
      const next = status.days[d.index + 1];
      mount(view,
        h('a', { class: 'btn small ghost', href: '#/plan' }, '← Tout le plan'),
        h('h1', {}, `📅 Jour ${d.index + 1} sur 84`),
        h('p', { class: 'muted' }, `🎯 Objectif de la semaine ${d.week} : ${d.weekData.goal}`),
        dayCard(store, d),
        h('div', { class: 'btn-row' },
          prev ? h('a', { class: 'btn small ghost', href: `#/plan/${prev.week}/${prev.day}` }, '← Jour précédent') : null,
          next ? h('a', { class: 'btn small ghost', href: `#/plan/${next.week}/${next.day}` }, 'Jour suivant →') : null),
      );
    }

    /* ---------------- Vue d'ensemble ---------------- */
    function renderOverview() {
      const s = store.get();
      const st = planStatus(plan, s.plan, s.startDate, today());
      const dateInput = h('input', { type: 'date', value: s.startDate, id: 'start-date' });
      const saveDate = h('button', { class: 'btn small', type: 'button', id: 'save-start' }, 'Enregistrer');
      saveDate.addEventListener('click', () => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateInput.value)) return toast('Date invalide.');
        store.update((x) => ({ ...x, startDate: dateInput.value }));
        toast('Date de début enregistrée.');
        renderOverview();
      });
      const end = parseISODate(addDays(s.startDate, 84)).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

      mount(view,
        h('h1', {}, '📅 Plan de 12 semaines'),
        h('p', {}, '20 à 30 minutes par jour. Semaines 1-2 : l’alphabet. Semaines 3-6 : phrases de base et se présenter. Semaines 7-12 : mini-conversations.'),
        h('section', { class: 'card' },
          h('p', { style: { marginTop: 0 } }, h('strong', {}, `${st.doneDays} / 84 jours terminés. `), st.finished ? 'Plan terminé : félicitations ! 🎓' : paceMessage(st.delta)),
          progressBar(st.doneDays / 84, 'Jours terminés'),
          h('div', { class: 'btn-row' },
            h('label', { for: 'start-date' }, 'Date de début : '), dateInput, saveDate,
            h('span', { class: 'small muted' }, `Fin prévue : ${end}`)),
          h('a', { class: 'btn primary', href: '#/' }, '▶ Voir la séance d’aujourd’hui')),
        plan.weeks.map((wk) => {
          const days = st.days.filter((x) => x.week === wk.week);
          const nDone = days.filter((x) => isDayDone(s.plan, x)).length;
          const isCurrent = days.some((x) => x.index === st.current);
          return h('details', { class: `card week${isCurrent ? ' current' : ''}`, open: isCurrent, dataset: { week: wk.week } },
            h('summary', {}, h('strong', {}, `Semaine ${wk.week} — ${wk.title}`), ' ',
              h('span', { class: `tag ${nDone === 7 ? 'g1' : ''}` }, `${nDone}/7`)),
            h('p', { class: 'small muted' }, `🎯 ${wk.goal}`),
            h('ol', { class: 'plan-days' }, days.map((x) => {
              const icon = isDayDone(s.plan, x) ? '✅' : x.index === st.current ? '👉' : x.index === st.calendar ? '📍' : '○';
              return h('li', { class: x.index === st.current ? 'current' : '' },
                h('a', { href: `#/plan/${x.week}/${x.day}` }, `${icon} Jour ${x.day} : ${x.data.title}`),
                h('span', { class: 'small muted' }, ` ${doneCount(s.plan, x)}/${x.data.tasks.length}`));
            })));
        }),
        h('p', { class: 'small muted' }, '👉 jour à faire · 📍 jour du calendrier · ✅ terminé. Vous pouvez ouvrir n’importe quel jour pour rattraper ou prendre de l’avance.'),
      );
    }
  },
};
