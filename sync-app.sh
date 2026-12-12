#!/bin/sh
# copies the web app into ./app and adds the desktop content security policy
set -e
SRC="${1:-../meezan}"
rm -rf app && mkdir app
cp "$SRC"/index.html "$SRC"/*.js "$SRC"/styles.css app/
[ -d "$SRC"/vendor ] && cp -r "$SRC"/vendor app/vendor
cp build/icon.png app/icon.png
python3 - <<'PY'
p='app/index.html'; h=open(p, encoding='utf-8').read()
csp = "default-src 'self'; script-src 'self' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: mediastream:; connect-src 'self' blob: data:; font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'"
h = h.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="%s">' % csp, 1)
open(p, 'w', encoding='utf-8').write(h)
PY
echo "app synced from $SRC"
