# Crédits et sources des données

Toutes les données du jeu viennent de sources libres. `tools/build_monde.mjs` les transforme en `assets/monde.bin` et `assets/drapeaux.bin`.

| Donnée | Source | Licence |
| --- | --- | --- |
| Contours des pays et frontières | [Natural Earth](https://www.naturalearthdata.com/) 1:50m, via le paquet [`world-atlas`](https://github.com/topojson/world-atlas) | domaine public (Natural Earth) ; ISC pour le paquet |
| Drapeaux | [`flag-icons`](https://github.com/lipis/flag-icons) | MIT |
| Noms des pays en français et en anglais | [`i18n-iso-countries`](https://github.com/michaelwittig/node-i18n-iso-countries) (norme ISO 3166-1) | MIT |

Les bruitages et la musique ne viennent d'aucun enregistrement : `tools/build_sons.mjs` les calcule (ondes, enveloppes, bruit filtré), ils appartiennent au projet.

Les licences MIT et ISC autorisent la réutilisation, y compris commerciale, à condition de garder leur mention : ce fichier en tient lieu, et le texte complet de chaque licence est dans le paquet correspondant sous `tools/node_modules/`.

Outils de construction, non distribués avec le jeu : `topojson-client`, `d3-geo` et `earcut` (ISC), `@resvg/resvg-js` (MPL-2.0).

Le jeu est écrit en [Blood](https://blood-lang.org) (licence MIT) et utilise ses paquets `ui` et `ui.app`.
