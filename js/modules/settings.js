/**
 * Page Réglages : thème, transcription, voix, sauvegarde (export / import / remise à zéro).
 */
import { h, mount, toast, listenButtons } from '../core/ui.js';
import { getAudioInfo, onAudioChange, setPreferredVoice, voiceHelp } from '../core/audio.js';
import { exportJSON, importJSON, defaultState } from '../core/storage.js';
import { today } from '../core/dates.js';

export default {
  title: 'Réglages',
  render(view, { store }) {
    const setSetting = (key, value) =>
      store.update((s) => ({ ...s, settings: { ...s.settings, [key]: value } }));

    /* --- Apparence --- */
    const theme = h('select', { id: 'set-theme' },
      [['auto', 'Automatique (comme le système)'], ['light', 'Clair'], ['dark', 'Sombre']]
        .map(([v, l]) => h('option', { value: v, selected: store.get().settings.theme === v }, l)));
    theme.addEventListener('change', () => setSetting('theme', theme.value));

    const translit = h('input', { type: 'checkbox', id: 'set-translit', checked: store.get().settings.showTranslit });
    translit.addEventListener('change', () => setSetting('showTranslit', translit.checked));

    /* --- Audio --- */
    const audioBox = h('div');
    const renderAudio = (info) => {
      const statusText = {
        loading: '⏳ Recherche des voix…',
        ok: `✅ Voix russe utilisée : ${info.voice?.name} (${info.voice?.lang})`,
        'no-voice': '🔇 Aucune voix russe installée sur cet appareil.',
        unsupported: '🔇 Ce navigateur ne gère pas la synthèse vocale.',
      }[info.status];
      const select = h('select', { id: 'set-voice', disabled: !info.voices.length },
        h('option', { value: '' }, 'Automatique (meilleure voix)'),
        info.voices.map((v) => h('option', { value: v.uri, selected: store.get().settings.voiceURI === v.uri }, `${v.name} (${v.lang})`)));
      select.addEventListener('change', () => {
        setSetting('voiceURI', select.value || null);
        setPreferredVoice(select.value || null);
      });
      const help = voiceHelp();
      mount(audioBox,
        h('p', { id: 'audio-status' }, statusText),
        h('p', { class: 'small muted' }, `Enregistrements MP3 disponibles : ${info.mp3Count}. Ils sont utilisés en priorité (voir le README pour les générer).`),
        h('label', { class: 'field' }, 'Voix russe', select),
        h('div', { class: 'btn-row' }, 'Test : ', h('span', { class: 'ru' }, 'Приве́т! Меня́ зову́т А́нна.'), listenButtons('Приве́т! Меня́ зову́т А́нна.')),
        info.status !== 'ok'
          ? h('details', { open: true }, h('summary', {}, 'Comment installer une voix russe'),
            h('ul', {}, Object.values(help.all).map((t) => h('li', {}, t))))
          : null,
      );
    };
    renderAudio(getAudioInfo());
    const unsub = onAudioChange(renderAudio);

    /* --- Sauvegarde --- */
    const exportBtn = h('button', { class: 'btn', type: 'button', id: 'export-btn' }, '⬇️ Exporter ma progression');
    exportBtn.addEventListener('click', () => {
      const blob = new Blob([exportJSON(store.get())], { type: 'application/json' });
      const a = h('a', { href: URL.createObjectURL(blob), download: `russe-progression-${today()}.json` });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast('Fichier de progression téléchargé.');
    });

    const fileInput = h('input', { type: 'file', accept: 'application/json,.json', id: 'import-file', hidden: true });
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files[0];
      if (!file) return;
      try {
        const state = importJSON(await file.text());
        if (!confirm('Remplacer la progression actuelle par celle du fichier ?')) return;
        store.update(() => state);
        toast('Progression importée ✔');
        theme.value = state.settings.theme;
        translit.checked = state.settings.showTranslit;
      } catch (e) {
        alert(`Import impossible : ${e.message}`);
      } finally {
        fileInput.value = '';
      }
    });
    const importBtn = h('button', { class: 'btn', type: 'button', onclick: () => fileInput.click() }, '⬆️ Importer un fichier');

    const resetBtn = h('button', { class: 'btn danger', type: 'button' }, '🗑️ Tout remettre à zéro');
    resetBtn.addEventListener('click', () => {
      if (!confirm('Effacer toute la progression ? Pensez à exporter avant. Cette action est irréversible.')) return;
      const keep = store.get().settings;
      store.update(() => ({ ...defaultState(), settings: keep }));
      toast('Progression effacée.');
    });

    mount(view,
      h('h1', {}, '⚙️ Réglages'),
      h('section', { class: 'card' },
        h('h2', { style: { marginTop: 0 } }, 'Apparence'),
        h('label', { class: 'field' }, 'Thème', theme),
        h('label', { class: 'switch' }, translit, 'Afficher la transcription latine (ex. « réstorAn »)'),
      ),
      h('section', { class: 'card' }, h('h2', { style: { marginTop: 0 } }, 'Audio'), audioBox),
      h('section', { class: 'card' },
        h('h2', { style: { marginTop: 0 } }, 'Ma progression'),
        h('p', {}, 'Elle est enregistrée automatiquement dans ce navigateur. Exportez-la régulièrement pour ne pas la perdre (ou pour la transférer sur un autre appareil).'),
        h('p', { class: 'small muted' }, `Parcours commencé le ${new Date(store.get().startDate).toLocaleDateString('fr-FR')}.`),
        h('div', { class: 'btn-row' }, exportBtn, importBtn, fileInput, resetBtn),
      ),
    );
    return unsub;
  },
};
