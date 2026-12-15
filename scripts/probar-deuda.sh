#!/bin/bash
# LAS PRUEBAS DE LA DEUDA CON PROVEEDORES (migración 225), en foreman-pruebas.
#
#   npm run probar-deuda
#
# No escribe nada en la base: usa tablas temporales y deshace todo al terminar
# (ver probar-deuda.mjs). Igual, se niega si la conexión no es la de foreman-pruebas.
set -euo pipefail
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$AQUI/bases.sh"
ADMIN="$(git worktree list --porcelain | awk '/^worktree /{print $2; exit}')"
URL="$({ grep '^DATABASE_URL_PRUEBAS=' "$ADMIN/.env.local" 2>/dev/null || true; } | head -1 | cut -d= -f2-)"
[[ "$URL" == *"postgres.$REF_ADMIN:"* && "$URL" != *"$REF_PRODUCCION"* ]] \
  || { echo "La conexión guardada no es la de foreman-pruebas. No hago nada."; exit 1; }
echo "Base: foreman-pruebas (ADMIN), solo tablas temporales"
DATABASE_URL="$URL" exec node --test "$AQUI/probar-deuda.mjs"
