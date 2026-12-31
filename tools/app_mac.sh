#!/bin/sh
# Construit `build/Globe-trotteur.app` : une application macOS qui se lance par double-clic.
# À lancer depuis la racine du projet : sh tools/app_mac.sh
set -eu

NOM="Globe-trotteur"
APP="build/$NOM.app"
VERSION=$(sed -n 's/.*version: "\(.*\)".*/\1/p' package.blood | head -1)

blood build quizz.main --release -o build/quizz

rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp build/quizz "$APP/Contents/MacOS/quizz-bin"
cp -R assets "$APP/Contents/Resources/assets"
cp LICENSE CREDITS.md "$APP/Contents/Resources/" 2>/dev/null || true

# Le jeu lit `assets/` et écrit `classement.dat` et `reglages.dat` dans le dossier courant. Lancé par le Finder, ce
# dossier est `/` : le lanceur se place dans Application Support, où un lien mène aux assets.
cat > "$APP/Contents/MacOS/quizz" <<'LANCEUR'
#!/bin/sh
ICI=$(cd "$(dirname "$0")" && pwd)
DOSSIER="$HOME/Library/Application Support/Globe-trotteur"
# Le jeu s'appelait « Quiz du globe » : son classement et ses réglages suivent le nouveau nom.
ANCIEN="$HOME/Library/Application Support/Quiz du globe"
[ -d "$ANCIEN" ] && [ ! -d "$DOSSIER" ] && mv "$ANCIEN" "$DOSSIER"
mkdir -p "$DOSSIER" && cd "$DOSSIER" && ln -sfn "$ICI/../Resources/assets" assets || cd "$ICI/../Resources"
exec "$ICI/quizz-bin" "$@"
LANCEUR
chmod +x "$APP/Contents/MacOS/quizz"

cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleName</key><string>$NOM</string>
    <key>CFBundleDisplayName</key><string>$NOM</string>
    <key>CFBundleIdentifier</key><string>local.quizz.globe</string>
    <key>CFBundleExecutable</key><string>quizz</string>
    <key>CFBundlePackageType</key><string>APPL</string>
    <key>CFBundleShortVersionString</key><string>$VERSION</string>
    <key>CFBundleVersion</key><string>$VERSION</string>
    <key>LSMinimumSystemVersion</key><string>15.0</string>
    <key>LSApplicationCategoryType</key><string>public.app-category.trivia-games</string>
    <key>NSHighResolutionCapable</key><true/>
</dict>
</plist>
PLIST

# Signature locale (ad hoc) : suffit pour lancer l'application sur ce Mac.
codesign --force --deep -s - "$APP"
echo "ok : $APP"
