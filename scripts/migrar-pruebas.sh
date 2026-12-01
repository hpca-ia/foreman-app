#!/bin/bash
# LAS MIGRACIONES DE ADMIN, EN LA BASE DE PRUEBAS DE ADMIN (foreman-pruebas).
#
#   npm run migrar-pruebas                        muestra qué falta
#   npm run migrar-pruebas -- --dale --hasta 207  las corre hasta la 207
#
# En la carpeta de ADMIN, «npm run migrar» usa PRODUCCIÓN. Este no puede: toma
# DATABASE_URL_PRUEBAS y se niega si no es foreman-pruebas.
set -euo pipefail
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$AQUI/bases.sh"
ADMIN="$(git worktree list --porcelain | awk '/^worktree /{print $2; exit}')"
URL="$({ grep '^DATABASE_URL_PRUEBAS=' "$ADMIN/.env.local" 2>/dev/null || true; } | head -1 | cut -d= -f2-)"
[[ "$URL" == *"postgres.$REF_ADMIN:"* && "$URL" != *"$REF_PRODUCCION"* ]] \
  || { echo "La conexión guardada no es la de foreman-pruebas. No hago nada."; exit 1; }
echo "Base: foreman-pruebas (ADMIN)"
DATABASE_URL="$URL" exec node "$AQUI/migrar.mjs" "$@"
