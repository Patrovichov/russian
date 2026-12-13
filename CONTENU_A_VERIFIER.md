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
4. **Prononciation des MP3 et de la synthèse vocale** : le texte est envoyé **sans** marque d'accent, car beaucoup de moteurs la lisent mal ou l'ignorent. La voix place donc l'accent d'après son dictionnaire. C'est fiable pour les mots courants du site, mais un **homographe** (ex. за́мок « château » / замо́к « cadenas ») pourrait être mal accentué. Le mode écoute en contient deux : **сто́ит** (« coûte ») / стои́т (« se tient debout »), et **до́ма** (« à la maison ») / дома́ (« des maisons »). Le contexte aide la voix, mais **écoutez ces deux phrases** (textes « Samedi au café » et « Un dimanche d'hiver ») et signalez une mauvaise lecture.
5. **Traductions de mots « faux amis »** : торт = gâteau (et non tarte), лимо́н = citron, но́мер = numéro **ou** chambre d'hôtel. Elles sont indiquées dans le champ `note` ou dans `accept`.
6. **Paires minimales** de la section « Sons difficiles » (был/бил, брат/брать, мат/мать, у́гол/у́голь, лук/люк, нос/нёс, сел/съел) : je suis sûr de leur exactitude. Une relecture de la formulation des traductions françaises reste bienvenue.

## Vocabulaire, phrases et dialogues (modules 5 et 6)

7. **« Что вы хоти́те? »** (le serveur, au café) : c'est correct et simple, mais un serveur dira plus souvent « Что бу́дете зака́зывать? » (« Qu'allez-vous commander ? »). J'ai gardé la forme la plus facile pour un débutant.
8. **« Я учу́ ру́сский три ме́сяца. »** (« J'apprends le russe depuis trois mois ») : c'est correct. « Я учу́ ру́сский уже́ три ме́сяца » serait encore plus naturel à l'oral.
9. **Règle de l'âge** (Мне два́дцать оди́н **год**, два́дцать два **го́да**, два́дцать **лет**) : elle est donnée en note sous une forme simplifiée. Elle sera détaillée dans le module de grammaire.
10. **Prononciations signalées en note** : здра́вствуйте (le premier в est muet), пожа́луйста (« pajalousta »), ничего́ et сего́дня (г prononcé « v »), коне́чно (« kaniéchna »), по́здно (д muet). Elles correspondent à la norme courante. Certaines personnes prononcent коне́чно avec « tch ».
11. **Genres** : ко́фе est masculin selon la norme, même si le neutre est toléré à l'oral. па́па et де́душка sont masculins.
12. **Formes verbales** (я / ты) : vérifiées une par une. Attention aux déplacements d'accent signalés : учу́ / у́чишь, пишу́ / пи́шешь, могу́ / мо́жешь, смотрю́ / смо́тришь, люблю́ / лю́бишь, хочу́ / хо́чешь.

## Grammaire, écoute et plan (modules 7 à 10)

13. **Fiches de grammaire simplifiées** : les règles sont volontairement incomplètes, pour débuter. Par exemple : le pluriel (exceptions comme го́род → города́ non mentionnées), во devant « certains groupes de consonnes » (во Фра́нции), le prépositionnel limité à -е et -ии, et l'accusatif limité aux noms de choses masculins (les noms de personnes masculins changent : Я люблю́ бра́та, ce n'est pas encore vu).
14. **Mauvaises réponses des exercices** : les options fausses sont parfois des formes qui **n'existent pas** (кни́гы, кафу́, кафе́е, ма́ми). C'est voulu, pour faire réfléchir à la règle. Elles portent un accent seulement pour satisfaire le validateur.
15. **учи́тельница** est traduite par « professeure » : c'est une enseignante d'école. À l'université on dit преподава́тельница.
16. **« Днём я обе́даю »** : обе́дать = prendre le repas de midi (le « déjeuner » français). днём = « dans la journée », traduit ici par « à midi ».
17. **Durées du plan** : les minutes indiquées pour chaque tâche sont des estimations pour un débutant. Le plan est un guide : on peut avancer plus vite ou plus lentement.

## Limites techniques à connaître

- **Évaluation du tracé** (Écriture) : le site compare la forme dessinée au modèle (part de la forme couverte, part du tracé à l'intérieur). Il ne vérifie **pas** l'ordre ni le sens des traits. C'est une aide à l'entraînement, pas une correction d'enseignant.
- **« Répète après moi »** : la reconnaissance vocale est faite pour des locuteurs natifs. Un « Presque » peut venir de l'outil autant que de votre prononciation. Servez-vous-en comme d'un indicateur, et comparez toujours à l'oreille avec le modèle.

Si vous trouvez une erreur, corrigez le fichier JSON concerné dans `data/`, puis relancez `node tools/validate_data.mjs`.
