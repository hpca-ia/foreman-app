#!/bin/bash
# LAS PRUEBAS DE LAS LIQUIDACIONES A PROVEEDORES (migración 237), en foreman-pruebas.
#
#   npm run probar-liquidaciones
#
# No deja nada escrito en la base: todo va en una transacción que se deshace al
# terminar (ver probar-liquidaciones.mjs). Igual, se niega si la conexión no es la de foreman-pruebas.
set -euo pipefail
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$AQUI/bases.sh"
ADMIN="$(git worktree list --porcelain | awk '/^worktree /{print $2; exit}')"
URL="$({ grep '^DATABASE_URL_PRUEBAS=' "$ADMIN/.env.local" 2>/dev/null || true; } | head -1 | cut -d= -f2-)"
[[ "$URL" == *"postgres.$REF_ADMIN:"* && "$URL" != *"$REF_PRODUCCION"* ]] \
  || { echo "La conexión guardada no es la de foreman-pruebas. No hago nada."; exit 1; }
echo "Base: foreman-pruebas (ADMIN), en una transacción que se deshace"
DATABASE_URL="$URL" exec node "$AQUI/probar-liquidaciones.mjs"
