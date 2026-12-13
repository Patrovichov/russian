# 🇷🇺 Russe en 3 mois

Site statique pour apprendre le russe **en partant de zéro**, pour les francophones.
Objectif : en 12 semaines, savoir se présenter et tenir une conversation simple.

Aucun serveur ni base de données : HTML, CSS et JavaScript « vanilla » (modules ES), sans étape de compilation. La progression est enregistrée dans le navigateur (localStorage), avec export et import en JSON.

## État actuel

| Module | État |
|---|---|
| 1. Alphabet cyrillique (3 groupes, fiches, forme manuscrite, sons difficiles) | ✅ |
| 2. Entraînement aux lettres (audio → lettre, lettre → son, association) + répétition espacée | ✅ |
| 3. Lecture de mots internationaux (4 niveaux, QCM puis réponse libre) | ✅ |
| Audio (MP3 prioritaires, synthèse vocale du navigateur en repli, normal / lent) | ✅ |
| Sauvegarde (localStorage + export/import), thème clair/sombre, responsive | ✅ |
| 4. Écriture : copie guidée sur canvas (doigt / souris) avec évaluation du tracé, dictée avec clavier cyrillique | ✅ |
| 5. Vocabulaire : 8 thèmes (≈ 200 mots), cartes mémoire dans les deux sens, révision du jour, nombres à l'oreille | ✅ |
| 6. Phrases (présentation, questions, survie) et 4 dialogues : audio à 2 voix, jeu de rôle, « répète après moi » | ✅ |
| 7. Grammaire minimale : 9 fiches sans jargon (être, genres, âge, « j'ai », négation, pluriel, présent, lieu, objet) + exercices | ✅ |
| 8. Écoute : 7 mini-textes, lecture phrase par phrase ou en continu, vitesse de 0,5× à 1,2×, questions de compréhension | ✅ |
| 9. Plan de 12 semaines jour par jour (20-30 min), page « Aujourd'hui » avec cases à cocher, avance / retard | ✅ |
| 10. Progrès : série actuelle et record, courbe des éléments acquis, activité, progression par module, mots acquis / à revoir | ✅ |

## Lancer le site en local

Les navigateurs interdisent de lire des fichiers JSON quand on ouvre `index.html` directement (adresse en `file://`). Il faut donc un mini-serveur local. Python suffit :

```bash
cd russe
python3 -m http.server 8000
```

Ouvrez ensuite <http://localhost:8000>.

(Équivalents : `npx serve`, ou l'extension « Live Server » de VS Code.)

## Héberger sur GitHub Pages

1. Poussez le dossier dans un dépôt GitHub.
2. Allez dans *Settings → Pages → Build and deployment*, choisissez *Deploy from a branch*, puis la branche `main` et le dossier `/ (root)`.
3. Le site est publié à l'adresse `https://<utilisateur>.github.io/<dépôt>/`.

La navigation utilise des ancres (`#/alphabet`), donc aucune configuration supplémentaire n'est nécessaire.

## L'audio

Le service audio (`js/core/audio.js`) choisit la source dans cet ordre :

1. **Un MP3 pré-généré**, s'il est listé dans `audio/manifest.json`.
2. **La synthèse vocale du navigateur** (Web Speech API, `ru-RU`). Le site choisit automatiquement la meilleure voix russe : d'abord les voix « Natural » d'Edge, puis Google, puis les voix « Premium » ou « Enhanced » d'Apple, puis les autres. Vous pouvez imposer une voix dans **Réglages**.

Si aucune voix russe n'est installée, un bandeau l'explique avec les instructions pour votre système (Windows, macOS, iOS, Android, Linux).

Deux vitesses : 🔊 normal et 🐢 lent (débit 0,6 pour la synthèse, 0,7 pour les MP3).

Dans les dialogues, chaque personnage a sa voix : une voix russe masculine ou féminine si le système en propose (Dmitry, Svetlana…), sinon la même voix, rendue plus grave ou plus aiguë.

### Reconnaissance vocale (« répète après moi »)

Le bouton 🎤 lit la phrase, puis écoute votre prononciation (Web Speech API, `ru-RU`) et affiche ce qu'il a compris, avec un pourcentage de ressemblance. Elle fonctionne dans Chrome, Edge et Safari, mais pas dans Firefox. Le navigateur demande l'autorisation d'utiliser le micro, et dans Chrome l'audio est envoyé au service de reconnaissance en ligne de Google. Sans reconnaissance, on peut toujours écouter et répéter à voix haute, et le jeu de rôle propose un bouton « J'ai dit ma réplique ».

Pour une lettre isolée, le site ne fait **jamais** lire la lettre seule : il prononce un mot exemple qui la contient et affiche le son en français.

### Générer les MP3 (recommandé, meilleure qualité)

Le script `tools/generate_audio.py` utilise [edge-tts](https://github.com/rany2/edge-tts) avec les voix neuronales `ru-RU-SvetlanaNeural` (féminine) ou `ru-RU-DmitryNeural` (masculine). Il faut un accès Internet.

```bash
pip install edge-tts
```

```bash
python3 tools/generate_audio.py
```

```bash
python3 tools/generate_audio.py --voice dmitry
```

```bash
python3 tools/generate_audio.py --dry-run
```

Le script :

- parcourt tous les fichiers `data/*.json` (champs `ru` et `word`) ;
- y ajoute les formes verbales (`forms`) et les nombres de 21 à 99 que le site compose ;
- génère un MP3 par texte dans `audio/`, en sautant ceux qui existent déjà (relancez-le après chaque ajout de mots) ;
- génère aussi les répliques des dialogues avec la voix du personnage (Dmitry pour les hommes, Svetlana pour les femmes), sous les clés `m|texte` et `f|texte` du manifeste ;
- met à jour `audio/manifest.json`, que le site lit au démarrage.

Avec `--voice dmitry`, les noms de fichiers changent : le manifeste pointe alors vers les nouveaux fichiers et les anciens peuvent être supprimés.

## Ajouter du contenu

Tout le contenu se trouve dans `data/`. Chaque fichier commence par un champ `_doc` qui décrit son format.

**L'accent tonique** se marque avec le caractère combinant U+0301, placé **juste après** la voyelle accentuée : `рестора́н`. Pour le taper :

- copiez-collez `́` depuis un mot existant ;
- sous Windows : tapez le code `0301` puis Alt+X dans Word ;
- sous macOS ou Linux : utilisez la saisie Unicode, ou un site comme « russian accent marks ».

Par convention, les monosyllabes (`банк`, `дом`) et les mots avec `ё` ne portent pas d'accent écrit.

### Exemple : ajouter un mot de lecture

Dans `data/words-international.json` :

```json
{ "ru": "шокола́д", "fr": "chocolat", "level": 3, "accept": ["choco"], "note": "facultatif" }
```

- `level` : 1 = uniquement les lettres « amies » et « fausses amies », 2 = plus Б Г Д И Л П Ф З, 3 = toutes les lettres, 4 = mots longs.
- `accept` : autres traductions acceptées en réponse libre (facultatif).

### Ajouter un mot de vocabulaire ou un thème

Les thèmes sont dans `data/vocab/<thème>.json`, et leur ordre dans `data/vocab/index.json`. Un mot :

```json
{ "ru": "говори́ть", "fr": "parler", "g": "m", "note": "facultatif", "forms": { "я": "говорю́", "ты": "говори́шь" } }
```

- `g` : genre (`m`, `f`, `n` ou `pl`), facultatif.
- `forms` : formes conjuguées, pour les verbes.

Pour un nouveau thème, copiez un fichier existant, changez son `id` (identique au nom du fichier) et ajoutez cet `id` dans `index.json`.

### Ajouter une phrase ou un dialogue

- Phrases : `data/phrases.json`, par sections, avec `{ "ru", "fr", "note" }`.
- Dialogues : `data/dialogues.json`. Chaque dialogue a des rôles (`A`, `B`… avec `name`, `ru` et `voice`, qui vaut `m` ou `f`) et des répliques `{ "who": "A", "ru": "…", "fr": "…" }`.

### Ajouter une fiche de grammaire

Dans `data/grammar.json`, une fiche contient `id`, `title`, `emoji`, `summary`, `explain` (paragraphes courts), `examples` (`{ "ru", "fr" }`), un `table` facultatif (`headers`, `rows`) et des `exercises` de deux types :

```json
{ "type": "gap", "ru": "___ брат", "fr": "mon frère", "options": ["мой", "моя́", "моё"], "answer": "мой", "hint": "facultatif" }
{ "type": "choose", "fr": "Je suis français.", "options": ["Я францу́з.", "Я есть францу́з."], "answer": "Я францу́з." }
```

`answer` doit être l'une des `options` (le validateur le vérifie).

### Ajouter un texte d'écoute

Dans `data/listening.json` : `id`, `title`, `emoji`, `level` (1 à 3), `sentences` (`{ "ru", "fr" }`, lues une par une), `glossary` facultatif et `questions` en français (`{ "q", "options", "answer" }`).

### Modifier le plan de 12 semaines

`data/plan.json` contient 12 semaines de 7 jours. Chaque jour a un `title` et des `tasks` :

```json
{ "text": "Quiz « J'entends → je choisis la lettre »", "href": "#/lettres?groupe=fausses&mode=audio", "min": 5 }
```

Les liens peuvent viser directement un exercice : `#/lettres?mode=audio|visual|match&groupe=amies|fausses|nouvelles`, `#/lecture?niveau=2`, `#/ecriture?vue=dictee`, `#/vocabulaire/famille`, `#/phrases/presentation`, `#/phrases/dialogue/cafe`, `#/grammaire/age`, `#/ecoute/anna`. Le validateur vérifie que chaque lien mène à une page qui existe.

Les cases cochées sont enregistrées sous la clé « semaine-jour-numéro de tâche » : si vous changez l'ordre des tâches d'un jour déjà commencé, ses coches se décalent.

Le jour proposé sur la page « Aujourd'hui » est le premier jour du plan qui n'est pas entièrement coché. On avance donc à son rythme, et le site indique l'avance ou le retard par rapport au calendrier. La date de début se change dans « Plan ».

### Toujours valider après une modification

```bash
node tools/validate_data.mjs
```

Le validateur vérifie que le JSON est correct, que l'accent tonique est présent et bien placé (formes verbales comprises), que les lettres utilisées correspondent au niveau, qu'il n'y a pas de doublons (y compris entre thèmes de vocabulaire), que l'alphabet est complet et cohérent, et que chaque réplique de dialogue appartient à un rôle défini.

## Tests

Les tests unitaires utilisent Node 18 ou plus, sans dépendance :

```bash
npm test
```

Les tests de bout en bout utilisent Playwright et Chromium. Ils simulent une voix russe, ou son absence :

```bash
npm run test:e2e
```

Si Playwright n'est pas installé :

```bash
npm i -D playwright
```

```bash
npx playwright install chromium
```

## Structure du code

```
index.html              coquille : en-tête, navigation, zone de contenu
css/base.css            variables de thème (clair / sombre), mise en page
css/components.css      boutons, cartes, quiz, fenêtres modales…
fonts/                  police manuscrite Marck Script (licence OFL)
js/app.js               routeur (#/page), thème, bandeau audio
js/core/
  storage.js            état, sauvegarde localStorage, export/import, série de jours
  srs.js                répétition espacée (Leitner, 5 boîtes : 0, 1, 3, 7, 14 jours)
  audio.js              MP3 puis synthèse vocale, choix de la voix, aide à l'installation
  text.js               accent tonique, normalisation des réponses, transcription latine
  quiz.js               choix multiples, lettre masquée, tolérance aux fautes, correction lettre par lettre, nombres
  trace.js              évaluation d'un tracé de lettre (couverture + précision)
  speech.js             reconnaissance vocale (« répète après moi »)
  ui.js                 création d'éléments, boutons « écouter », modale, toast
  plan.js               plan de 12 semaines : jour à faire, avance / retard
  stats.js              statistiques de la page Progrès (courbe, activité, totaux)
  chart.js              graphiques SVG faits main (courbe, colonnes, infobulles)
  dates.js, data.js     dates locales, chargement des JSON
js/modules/             une page = un module (home = Aujourd'hui, alphabet, letters-quiz, reading,
                        writing, vocab, phrases, grammar, listening, plan, progress, settings)
data/                   contenu (JSON) ; data/vocab/ = un fichier par thème
audio/                  MP3 générés et manifest.json
tools/                  generate_audio.py, validate_data.mjs
tests/unit, tests/e2e   tests
```

### Ajouter une page

1. Créez `js/modules/ma-page.js`, qui exporte `{ title, render(container, { store, params, rest }) }` (`rest` = morceaux d'adresse après le nom de la page, ex. `#/grammaire/age` → `['age']`). `render` peut renvoyer une fonction de nettoyage.
2. Ajoutez une ligne à `ROUTES` dans `js/app.js`, et un lien dans la navigation de `index.html`.
3. Si le plan (`data/plan.json`) doit pouvoir y renvoyer, ajoutez aussi son nom à `ROUTES` dans `tools/validate_data.mjs`.

### Répétition espacée (Leitner)

Une bonne réponse fait monter l'élément d'une boîte. Une erreur le renvoie en boîte 1, qui est à revoir le jour même.

Chaque séance prend d'abord les éléments à revoir, en gardant toujours quelques places pour du nouveau, puis complète par un tirage pondéré qui favorise les boîtes basses.

Un élément est considéré « acquis » à partir de la boîte 4.

## Exactitude du contenu

Voir [CONTENU_A_VERIFIER.md](CONTENU_A_VERIFIER.md) pour les choix et les points à faire relire par un russophone.

## Licences

- Code : à votre convenance (projet personnel).
- Police Marck Script : SIL Open Font License 1.1, voir `fonts/LICENSE.txt`.
