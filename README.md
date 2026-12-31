# Globe-trotteur

Quiz de géographie sur une planète en 3D, écrit en [Blood](https://blood-lang.org) v0.0.29. Client lourd pour macOS et Windows, et le même code compilé en WebAssembly pour le navigateur.

**▶ Jouer en ligne : <https://eferte.github.io/quizz/>** (ordinateur ou téléphone, rien à installer)

[![Globe-trotteur : le globe s'arrête sur un pays, quatre noms au choix](captures/pays.png)](https://eferte.github.io/quizz/)

| Le menu | La réponse |
| --- | --- |
| ![Menu : cinq épreuves, trois niveaux](captures/menu.png) | ![Réponse : nom français, nom anglais et drapeau](captures/verdict.png) |

On fait tourner le globe à la souris, on zoome à la molette, et on répond à dix questions par partie.

## Les épreuves

| Épreuve | Ce qu'on voit | Ce qu'on fait |
| --- | --- | --- |
| Quel est ce pays ? | le globe tourne et s'arrête sur un pays en surbrillance | choisir son nom parmi quatre |
| Où se trouve ce pays ? | un nom de pays en français | cliquer le pays sur le globe |
| À qui est ce drapeau ? | un drapeau | cliquer le pays sur le globe |
| Where is this country? | un nom de pays en anglais | cliquer le pays sur le globe |
| Mélange | une des quatre, au hasard | |

Après chaque réponse, le jeu montre le pays, son nom en français, son nom en anglais et son drapeau.

Trois niveaux : **Facile** (62 pays connus), **Normal** (tous les pays de plus de 20 000 km²), **Expert** (tous, micro-États compris). Une bonne réponse vaut 100 points, plus jusqu'à 50 points de vitesse et 10 points par bonne réponse déjà enchaînée (50 au plus).

**Classement.** Chaque épreuve a un tableau par niveau (15 tableaux), qui garde les dix meilleures parties, triées au score puis au temps de réponse cumulé. Une partie qui y a sa place demande un nom en fin de partie : Entrée l'enregistre ; Échap, « Passer » ou un nom vide n'enregistrent rien. Le bouton « Classement » du menu montre tous les tableaux. Ils sont gardés dans `classement.dat`.

**Son.** Bruitages et musique d'ambiance en boucle, tous synthétisés par `tools/build_sons.mjs`. La roue dentée (menu et barre du haut) ouvre les paramètres : volume des bruitages et volume de la musique, de 0 (coupé) à 10, et son du globe qui tourne (Roue, Harpe, Synthé ou Souffle, qu'on écoute en cliquant). Le tout est gardé dans `reglages.dat`.

**Aspect du globe.** Cinq rendus au choix dans les paramètres : Couleurs, Traits (frontières seules), Relief, Atlas (vieux parchemin) et Néon.

| Commande | Action |
| --- | --- |
| glisser | tourner le globe |
| molette, deux doigts | zoomer |
| clic | désigner un pays |
| 1 à 4 | choisir une proposition |
| Entrée, Espace | question suivante, rejouer |
| Échap | fermer un panneau, abandonner la saisie du nom, retour au menu |

## Jouer

Il faut Blood v0.0.29 (`blood --version`). Le jeu se lance depuis le dossier du projet : il lit `assets/`.

```sh
blood run quizz.main --release
```

### macOS

Le script construit `build/Globe-trotteur.app`, qui se lance par double-clic (Apple Silicon, macOS 15 ou plus) :

```sh
sh tools/app_mac.sh
```

### Windows

```powershell
blood build quizz.main --release -o build/quizz.exe
```

```powershell
.\build\quizz.exe
```

## Version navigateur

Le même code Blood se compile en WebAssembly ; la page n'ajoute que ce qui est propre au navigateur.

```sh
brew install llvm lld      # une fois : le clang d'Apple ne sait pas produire du WebAssembly
sh tools/web.sh            # fabrique build/web
python3 -m http.server 8123 --directory build/web
```

Puis ouvrir <http://localhost:8123>. Le dossier `build/web` (10 Mo) se dépose tel quel sur n'importe quel hébergement de fichiers statiques.

| Fichier | Rôle |
| --- | --- |
| `web.blood` | les fonctions que le jeu expose au navigateur (aucune importation) |
| `web/index.html`, `web/quizz.js` | la page : chargement des assets, dessin WebGL des triangles (globe, drapeaux, roue), son par Web Audio, réglages dans le stockage local du navigateur |
| `tools/web.sh` | compile, copie l'hôte navigateur de Blood (paquet `ui.web`) et y pose deux points d'accroche |

La version navigateur n'a pas de classement : le bilan montre l'épreuve, le niveau, le score et le temps, sans demander de nom ni rien enregistrer. L'interface (panneaux, textes, boutons) est dessinée par l'hôte de Blood. Le navigateur n'a pas la police de la version native : les textes y sont rendus avec la police système.

La version Windows n'a pas encore été essayée. Le jeu n'utilise que les paquets `ui` et `ui.app` de Blood ; seul le son dépend du système (`winmm` sous Windows, `mac/son_mac.m` sur Mac). Le support Windows de Blood est expérimental.

## Les fichiers

| Fichier | Rôle |
| --- | --- |
| `main.blood` | point d'entrée : chargement des assets, fenêtre, mise en scène `--essai` |
| `quiz_tests.blood` | tests des règles, du pointage et d'une partie complète |
| `etat/jeu.blood` | constantes, `Pays`, `Monde`, `Jeu` |
| `donnees/monde.blood` | lecture de `monde.bin` et `drapeaux.bin`, géométrie de la sphère |
| `donnees/textes.blood` | libellés des épreuves et des niveaux |
| `regles/quiz.blood` | vivier, questions, réponses, barème, réglages |
| `regles/hall.blood` | classement : tableaux, inscription, fichier |
| `rendu/camera.blood` | repère de vue, pointage, vol de caméra, glisser, zoom |
| `rendu/primitives.blood` | triangles, quadrilatères, traits |
| `rendu/globe.blood` | étoiles, halo, océan, pays, frontières, anneau, drapeaux, pays sous un point |
| `app/hud.blood` | menu, bandeau, propositions, verdict, bilan, classement, paramètres (`draw`) |
| `app/entrees.blood` | messages et leur traitement (`on`) |
| `app/son.blood` | bruitages et musique, par commandes MCI |
| `mac/son_mac.m` | les mêmes commandes jouées par AVFoundation sur Mac |
| `tools/build_monde.mjs` | fabrique `assets/monde.bin` et `assets/drapeaux.bin` |
| `tools/build_sons.mjs` | synthétise `assets/sons/*.wav` |
| `tools/app_mac.sh` | construit l'application macOS |

## Le rendu

Le globe n'a ni texture ni tampon de profondeur. Chaque pays est un maillage de triangles posés sur la sphère (118 000 en tout) ; à chaque image, `render` projette en perspective les pays tournés vers la caméra et donne la liste de triangles au paquet `ui`, qui les dessine sur la carte graphique (Metal sur Mac, Direct3D 12 sur Windows). Une image coûte moins d'une milliseconde de calcul. Les drapeaux sont dessinés de la même façon, comme une grille de 96 × 64 points colorés.

## Les assets

`assets/` est déjà construit. Pour le refaire (Node 20 ou plus) :

```sh
cd tools && npm install && npm run assets
```

Les contours viennent de Natural Earth (domaine public), les drapeaux de `flag-icons` (MIT), les noms de `i18n-iso-countries` (MIT) : voir `CREDITS.md`.

## Vérifier

```sh
blood check
```

```sh
blood test
```

```sh
blood lint
```
