#!/usr/bin/env bash
# Corre pruebas/index.html en un navegador sin pantalla y falla si alguna prueba falla.
# Uso: bash pruebas/correr.sh   (busca Chrome, Chromium o Edge)
set -euo pipefail

raiz="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

navegador=""
for candidato in google-chrome google-chrome-stable chromium chromium-browser msedge \
  "/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" \
  "/c/Program Files/Google/Chrome/Application/chrome.exe"; do
  if command -v "$candidato" >/dev/null 2>&1 || [ -x "$candidato" ]; then navegador="$candidato"; break; fi
done
[ -n "$navegador" ] || { echo "No encontré Chrome, Chromium ni Edge." >&2; exit 2; }

if command -v cygpath >/dev/null 2>&1; then ruta="$(cygpath -m "$raiz")"; else ruta="$raiz"; fi

pagina="$("$navegador" --headless=new --disable-gpu --no-sandbox --allow-file-access-from-files \
  --virtual-time-budget=10000 --dump-dom "file:///$ruta/pruebas/index.html" 2>/dev/null)"

resumen="$(grep -o 'id="resumen">[^<]*' <<<"$pagina" | sed 's/id="resumen">//')"
echo "Pruebas: ${resumen:-sin resultado}"

if [[ "$resumen" == TODAS\ BIEN* ]]; then exit 0; fi
grep -o 'class="mal">[^<]*' <<<"$pagina" | sed 's/class="mal">/  ✘ /' >&2 || true
exit 1
