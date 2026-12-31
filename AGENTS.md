This is a Blood package (`package.blood` + `.blood` files).
Run `blood guide` for syntax/laws, `blood guide std` for typed stdlib signatures, and `blood guide list` for all topics.
Run `blood check` and `blood test` after edits (both auto-sync disk).

## Organisation du code

Tout le jeu est dans l'espace de noms `quizz` : un fichier appelle les fonctions des autres par leur nom court, sans import. Les dossiers sont des couches ; chaque couche n'appelle que celles au-dessus d'elle dans ce tableau :

| Dossier | Contenu | Règle |
| --- | --- | --- |
| `donnees/` | lecture de `assets/*.bin`, géométrie de la sphère, textes | pas de `ui.` |
| `etat/` | `Jeu`, `Monde`, `Pays`, constantes d'écran, de mode et de phase | types seulement |
| `rendu/` | caméra, projection, dessin du globe, drapeaux | n'écrit dans `Jeu` que la caméra et les listes de triangles |
| `regles/` | vivier, questions, réponses, score, classement | pas de `ui.` ; un bruitage se demande par `g.sons.push(S_*)` |
| `app/` | interface (`draw`), entrées (`on`), son (`son_tick`) | |
| racine | `main.blood` (chargement, fenêtre, mise en scène `--essai`), `web.blood` (entrée navigateur), `quiz_tests.blood` | |

## Où faire quoi

- Changer le barème ou les tolérances de clic : constantes en tête de `regles/quiz.blood`.
- Changer la liste des pays proposés, des pays « faciles », ou un nom de pays : `tools/build_monde.mjs`, puis `cd tools && npm run assets`.
- Ajouter un mode : constante `M_*` et `MODES` dans `etat/jeu.blood`, libellés dans `donnees/textes.blood`, question dans `question` (`regles/quiz.blood`), bandeau dans `bandeau` (`app/hud.blood`), test dans `quiz_tests.blood`. Le classement s'y adapte seul (un tableau par mode et par niveau).
- Ajouter un bruitage : constante `S_*` et `SONS` dans `etat/jeu.blood`, nom dans `son_nom` (`app/son.blood`), synthèse dans `tools/build_sons.mjs`.
- `on` ne joue aucun son : la fenêtre appelle `sur`, qui enchaîne `on` puis `son_tick`. Les tests appellent `on` et restent muets.
- `on` ne lit ni l'horloge ni le disque : l'hôte (`sur` pour la fenêtre, `web.blood` pour le navigateur) pose `g.maintenant` avant chaque message et écrit ce que `g.sauver` / `g.sauver_reglages` demandent de garder.
- Version navigateur : `sh tools/web.sh` fabrique `build/web`. Le globe (`g.out`) doit rester le premier `v.tris` de `draw` : la page le peint sous l'interface, les triangles suivants (drapeaux, roue) dessus.
- Changer l'aspect du globe : `rendu/globe.blood`. Chaque aspect proposé dans les paramètres est une constante `R_*` (`etat/jeu.blood`), une valeur `Aspect` dans `aspect`, une palette dans `teinte`, un nom dans `nom_rendu` (`donnees/textes.blood`).
- Écran étroit (téléphone) : `etroit(w)` dans `app/hud.blood` ; les panneaux prennent `tient(voulu, w)`. Dans le navigateur, la page donne la taille de l'écran au jeu par `quizz_taille`. La mise en page : `app/hud.blood` ; `dans_hud` doit suivre les panneaux à boutons, sinon leurs clics partent au globe.

## Vérifier

```sh
blood check
blood test
blood lint
```

Voir un écran sans ouvrir de fenêtre (`--essai <mode>`, puis `--verdict`, `--rate`, `--bilan`, `--signe` ; `--params`, `--classement`) :

```sh
blood build quizz.main -o build/quizz && ./build/quizz --essai 2 --verdict --headless-render build/essai.png --frames 3
```
