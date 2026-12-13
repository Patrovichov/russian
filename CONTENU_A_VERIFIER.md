# Contenu : choix faits et points à vérifier

J'ai rédigé le contenu russe avec soin : orthographe, accents toniques, traductions. Le validateur (`node tools/validate_data.mjs`) contrôle automatiquement la **forme** : accent présent et bien placé, niveaux cohérents, pas de lettres latines mélangées au cyrillique. Il ne peut pas contrôler le **fond**. Voici ce qu'un russophone devrait idéalement relire, et les choix pédagogiques assumés.

## Choix assumés (pas des erreurs)

- **Monosyllabes sans accent écrit** (`банк`, `дом`, `сыр`) : c'est la convention des manuels, puisqu'il n'y a qu'une voyelle possible. De même, `ё` est toujours accentué et ne reçoit pas de marque.
- **Е classée parmi les « fausses amies »** : elle ressemble au E latin mais se dit « ié » ou « é », jamais « eu ». Certains manuels la classent parmi les « amies ».
- **Prononciations « à la française »** (champ `pron` de l'alphabet, par ex. `va-DA` pour вода́) : ce sont des **approximations** destinées à des débutants, pas de l'API phonétique. Elles tiennent compte de la réduction des voyelles (о → « a ») et de l'assourdissement final (хлеб → « khliép »).
- **Transcription latine automatique** (interrupteur « transcription ») : elle suit l'**orthographe**, lettre par lettre, et non la prononciation réelle. Par exemple, молоко́ donne « molokO » alors qu'on dit « malako ». C'est voulu : l'aide reste fidèle à ce qui est écrit, et la section « Sons difficiles » explique les écarts.
- **Astuces mnémotechniques** : ce sont des créations personnelles (« Б : la minuscule ressemble à un 6 »…). Elles sont faites pour aider à retenir, pas pour l'étymologie.

## Points à faire vérifier

1. **йо́гурт** : l'accent sur la première syllabe est la norme classique, mais **йогу́рт** est aussi admis par les dictionnaires récents. Je n'ai gardé que la première forme.
2. **Noms des lettres** : « эль » est parfois écrit « эл », et « эм / эн / эс / эф » sont les formes standard. Ces noms ne sont pas prononcés par le site (ils sont seulement affichés).
3. **Щ décrit comme « ch long et doux »** : c'est la prononciation moscovite moderne. La transcription française traditionnelle « chtch » correspond à une prononciation ancienne ou régionale. J'indique les deux.
4. **Prononciation des MP3 et de la synthèse vocale** : le texte est envoyé **sans** marque d'accent, car beaucoup de moteurs la lisent mal ou l'ignorent. La voix place donc l'accent d'après son dictionnaire. C'est fiable pour les mots courants du site, mais un **homographe** (ex. за́мок « château » / замо́к « cadenas ») pourrait être mal accentué. Il n'y en a aucun dans le contenu actuel ; à surveiller lors des ajouts.
5. **Traductions de mots « faux amis »** : торт = gâteau (et non tarte), лимо́н = citron, но́мер = numéro **ou** chambre d'hôtel. Elles sont indiquées dans le champ `note` ou dans `accept`.
6. **Paires minimales** de la section « Sons difficiles » (был/бил, брат/брать, мат/мать, у́гол/у́голь, лук/люк, нос/нёс, сел/съел) : je suis sûr de leur exactitude. Une relecture de la formulation des traductions françaises reste bienvenue.

Si vous trouvez une erreur, corrigez le fichier JSON concerné dans `data/`, puis relancez `node tools/validate_data.mjs`.
