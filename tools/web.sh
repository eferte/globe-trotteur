#!/bin/sh
# Fabrique la version navigateur dans build/web : le jeu compilé en WebAssembly, la page, les assets.
# Il faut un clang qui sait produire du WebAssembly : `brew install llvm lld`.
set -e
cd "$(dirname "$0")/.."
: "${BLOOD_CC:=/opt/homebrew/opt/llvm/bin/clang}"
: "${BLOOD_WASM_LD:=/opt/homebrew/opt/lld/bin/wasm-ld}"
export BLOOD_CC BLOOD_WASM_LD
out=build/web
rm -rf "$out"
mkdir -p "$out/vendor" "$out/assets"
blood build --release --target wasm32-unknown-unknown --emit cdylib -o "$out/surface.wasm"

# L'hôte navigateur de Blood (paquet ui.web), pris dans le cache des paquets.
cache="${BLOOD_PKG_CACHE:-$HOME/.cache/blood/v1/pkgs}"
src=$(dirname "$(grep -l 'name: "ui.web"' "$cache"/*/package.blood | head -1)")/js
for f in abi.js editor.js host.js render.js trap.js window.js; do cp "$src/$f" "$out/vendor/$f"; done
chmod u+w "$out"/vendor/*.js
# Deux points d'accroche pour la page : à l'ouverture du jeu, et après chaque image.
node - "$out/vendor" <<'JS'
const fs = require('fs'), dir = process.argv[2]
function accroche(fichier, avant, apres) {
  const p = `${dir}/${fichier}`, s = fs.readFileSync(p, 'utf8')
  if (s.split(avant).length !== 2) throw Error(`${fichier} : point d'accroche introuvable`)
  fs.writeFileSync(p, s.replace(avant, apres))
}
accroche('window.js', "if (!handle) throw Error('Failed to open window')",
  "if (!handle) throw Error('Failed to open window')\n  globalThis.__quizz?.ouvert(e, handle)")
accroche('host.js', "lastInterleaved = !!draw(frame, width, height, scale, { baseInk: ink, overlayInk, showShapes, showLabels })",
  "lastInterleaved = !!draw(frame, width, height, scale, { baseInk: ink, overlayInk, showShapes, showLabels })\n    globalThis.__quizz?.trame(frame, width, height, scale)")
// L'hôte démarre de lui-même dès qu'il est chargé ; ici c'est la page qui le démarre, une fois ses fichiers lus.
// Sans cela deux exemplaires du jeu dessinent dans les mêmes calques, et l'image clignote.
accroche('host.js', "if (typeof document !== 'undefined' && document.getElementById('surface')) {\n  start().catch(fail)\n}", "")
// Le navigateur n'a pas la police avec laquelle Blood mesure les textes : un libellé un peu plus large
// que prévu déborde de quelques pixels au lieu d'être coupé.
accroche('render.js', "      ink.rect(x, y, w, h)\n      ink.clip()", "      ink.rect(x - 0.12 * w - 6, y, 1.24 * w + 12, h)\n      ink.clip()")
JS
cp web/index.html web/quizz.js "$out/"
cp assets/monde.bin assets/drapeaux.bin "$out/assets/"
cp -R assets/sons "$out/assets/sons"
echo "ok : $out ($(du -sh "$out" | cut -f1))"
