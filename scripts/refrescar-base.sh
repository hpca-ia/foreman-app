#!/bin/bash
# REFRESCAR UNA BASE DE PRUEBAS con los datos del momento de producción.
#
#   npm run refrescar-pruebas   la de ADMIN, foreman-pruebas
#   npm run refrescar-cde       la del CDE, foreman-cde; al final vuelve a
#                               correr las migraciones del CDE (500 en adelante)
#   … -- --cuando               solo dice de cuándo son los datos de esa base
#
# NO SE CORRE ANTES DE CADA VISTA PREVIA (Hernán, 3/12/2026: «refrescar solo
# cuando yo lo pida o una vez al día como máximo»). Son unos 7 minutos.
#
# Cada comando escribe en UNA sola base y no toca la otra (Hernán, 1/12/2026:
# «quiero que los dos trabajen en paralelo, de forma independiente»).
#
# Hernán, 30/11/2026: «hay arreglos y pruebas que se trabajan en vivo...
# el banco de pruebas debe tener datos frescos». Vacía el esquema public de la
# base y lo vuelve a llenar con una copia de PRODUCCIÓN, sin los archivos. En
# producción solo lee. Vaciar y llenar va en UNA transacción: si algo falla, la
# base queda como estaba. Lo que se haya hecho en pruebas se pierde: es lo que
# se quiere. Tarda unos 7 minutos.
#
# Los correos y teléfonos de clientes, proveedores y externos entran ya
# cambiados por otros de prueba, en esa misma transacción: ver
# scripts/contactos-de-prueba.sql (Hernán, 1/12/2026). Es el primer candado; el
# segundo es el bloqueo de envíos de api/_vistaPrevia.js.
#
# De dónde sale cada conexión (los .env.local no se suben a GitHub):
#   producción        DATABASE_URL en el de ADMIN
#   foreman-pruebas   DATABASE_URL_PRUEBAS en el de ADMIN
#   foreman-cde       DATABASE_URL en el de CDE
# Hace falta pg_dump y psql: brew install libpq.
set -euo pipefail
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$AQUI/bases.sh"

CUAL="${1:-}"
OPCION="${2:-}"
case "$CUAL" in
  admin) REF="$REF_ADMIN"; OTRA="$REF_CDE"; NOMBRE="foreman-pruebas (ADMIN)" ;;
  cde) REF="$REF_CDE"; OTRA="$REF_ADMIN"; NOMBRE="foreman-cde (CDE)" ;;
  *) echo "Usá: npm run refrescar-pruebas  ·  o  npm run refrescar-cde"; exit 1 ;;
esac
[[ -z "$OPCION" || "$OPCION" == "--cuando" ]] || { echo "No conozco la opción «$OPCION». No hago nada."; exit 1; }
[[ -n "$REF" ]] || { echo "La base $NOMBRE todavía no existe. No hago nada."; exit 1; }

command -v brew >/dev/null || { echo "Falta Homebrew (y con él, brew install libpq)."; exit 1; }
P="$(brew --prefix libpq)/bin"
[[ -x "$P/pg_dump" && -x "$P/psql" ]] || { echo "Faltan pg_dump y psql: brew install libpq"; exit 1; }
# Sin el reemplazo de contactos no hay copia: entrarían los de verdad.
CONTACTOS="$AQUI/contactos-de-prueba.sql"
[[ -s "$CONTACTOS" ]] || { echo "Falta scripts/contactos-de-prueba.sql. No hago nada."; exit 1; }

ADMIN="$(git worktree list --porcelain | awk '/^worktree /{print $2; exit}')"
CDE="$(git worktree list --porcelain | awk '/^worktree /{w=$2} /^branch refs\/heads\/cde$/{print w}')"
leer() { { grep "^$2=" "$1" 2>/dev/null || true; } | head -1 | cut -d= -f2-; }
PROD="$(leer "$ADMIN/.env.local" DATABASE_URL)"
if [[ "$CUAL" == "admin" ]]; then
  TEST="$(leer "$ADMIN/.env.local" DATABASE_URL_PRUEBAS)"
else
  [[ -n "$CDE" ]] || { echo "No encuentro la carpeta de CDE (la de la rama cde)."; exit 1; }
  TEST="$(leer "$CDE/.env.local" DATABASE_URL)"
  grep -q '"cde-en-pruebas"' "$CDE/package.json" || { echo "La carpeta de CDE no tiene «npm run cde-en-pruebas». No hago nada."; exit 1; }
fi
# El identificador va en el usuario de la conexión: postgres.IDENTIFICADOR:clave
[[ "$PROD" == *"postgres.$REF_PRODUCCION:"* ]] || { echo "El origen no es producción. No hago nada."; exit 1; }
[[ "$TEST" == *"postgres.$REF:"* ]] || { echo "La conexión guardada no es la de $NOMBRE. No hago nada."; exit 1; }
[[ "$TEST" != *"$REF_PRODUCCION"* ]] || { echo "El destino apunta a producción. No hago nada."; exit 1; }
[[ -z "$OTRA" || "$TEST" != *"$OTRA"* ]] || { echo "El destino es la otra base de pruebas. No hago nada."; exit 1; }

# DE CUÁNDO SON LOS DATOS. Cada refresco lo deja anotado en la misma base, como
# comentario de la tabla de migraciones: así lo sabe cualquier chat, lo haya
# corrido quien lo haya corrido. No es una fila: no cambia ninguna cuenta.
ANOTADO="select coalesce(substring(obj_description('public.foreman_migraciones'::regclass) from 'REFRESCO (.*)'), '')"
if [[ "$OPCION" == "--cuando" ]]; then
  DESDE="$("$P/psql" "$TEST" -Atc "$ANOTADO" 2>/dev/null || true)"
  if [[ -n "$DESDE" ]]; then echo "$NOMBRE tiene los datos del $DESDE."
  else echo "$NOMBRE no tiene anotado de cuándo son sus datos: se refrescó antes del 3/12/2026."; fi
  exit 0
fi

# EN LA BASE DE ADMIN NO QUEDA NADA DEL CDE. Hasta el 3/12/2026 este comando se
# negaba si encontraba ahí migraciones del CDE (desde la 500), para no
# borrarlas. Desde que el CDE tiene su base, foreman-cde, ya no hay qué cuidar
# (Hernán, 3/12/2026: «foreman-pruebas queda solo para ADMIN… el refresco de
# uno nunca toca al otro»): la base queda igual a producción.

TMP="$(mktemp -d)"
INICIO=$(date +%s)
TODO="$TMP/refrescar.sql"
# La copia tiene datos reales: no queda en la computadora.
trap 'rm -rf "$TMP"' EXIT

echo "Refrescando $NOMBRE. La otra base no se toca."
echo "1) Leyendo producción (solo lectura)…"
LEIDO="$(date '+%d/%m/%Y a las %H:%M')"
{
  # Vaciar public: tablas, secuencias y funciones. El esquema, sus permisos y
  # los depósitos de archivos quedan.
  cat <<'SQL'
do $$ declare r record; begin
  for r in select format('%I.%I', schemaname, tablename) t from pg_tables where schemaname = 'public' loop
    execute 'drop table if exists ' || r.t || ' cascade';
  end loop;
  for r in select format('%I.%I', schemaname, sequencename) s from pg_sequences where schemaname = 'public' loop
    execute 'drop sequence if exists ' || r.s || ' cascade';
  end loop;
  for r in select p.oid::regprocedure::text f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.prokind in ('f', 'p') loop
    execute 'drop routine if exists ' || r.f || ' cascade';
  end loop;
end $$;
SQL
  "$P/pg_dump" "$PROD" --schema=public --no-owner --no-publications --no-subscriptions --quote-all-identifiers \
    | sed -e '/^CREATE SCHEMA "public";$/d' -e '/^COMMENT ON SCHEMA "public" IS/d' -e '/^SET transaction_timeout/d' \
          -e '/^ALTER DEFAULT PRIVILEGES FOR ROLE "supabase_admin"/d'
  # Los contactos reales, por otros de prueba, antes de que se vea nada.
  cat "$CONTACTOS"
  # La base del CDE nace vacía: los depósitos de archivos y sus reglas no están
  # en public. Se puede correr muchas veces.
  if [[ "$CUAL" == "cde" ]]; then cat "$AQUI/depositos-de-prueba.sql"; fi
  # Las tablas nuevas vuelven a avisar en vivo.
  echo "alter publication supabase_realtime add table public.tasks, public.comments;"
  # De cuándo son estos datos: la hora en que se leyó producción.
  echo "comment on table public.foreman_migraciones is 'REFRESCO $LEIDO';"
} > "$TODO"

echo "2) Vaciando y llenando $NOMBRE, todo junto o nada…"
"$P/psql" "$TEST" -v ON_ERROR_STOP=1 --single-transaction -q -f "$TODO" > "$TMP/refrescar.log" 2>&1 \
  || { echo "Falló; la base quedó como estaba:"; tail -4 "$TMP/refrescar.log"; exit 1; }

echo "3) Correos y teléfonos de clientes, proveedores y externos, cambiados por otros de prueba:"
grep -oE 'CONTACTOS .*' "$TMP/refrescar.log" | sed -e 's/^CONTACTOS /   /' || true
grep -q 'CONTACTOS total' "$TMP/refrescar.log" || { echo "   OJO: no encontré el total del reemplazo. Revisar antes de usar esta base."; exit 1; }

echo "4) Comparando tabla por tabla (cantidad de filas)…"
CUENTA="select string_agg(table_name || '=' || (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from public.%I', table_name), false, true, '')))[1]::text, ',' order by table_name) from information_schema.tables where table_schema='public' and table_type='BASE TABLE'"
A="$("$P/psql" "$PROD" -Atc "set default_transaction_read_only = on; $CUENTA" | tail -1)"
B="$("$P/psql" "$TEST" -Atc "$CUENTA")"
FILAS=$(echo "$B" | tr ',' '\n' | cut -d= -f2 | paste -sd+ - | bc)
if [[ "$A" == "$B" ]]; then
  echo "   Iguales: $(echo "$B" | tr ',' '\n' | wc -l | tr -d ' ') tablas, $FILAS filas."
else
  # Entre leer y comparar alguien pudo cargar algo en producción: se dice cuál.
  echo "   Distintas en (pudo entrar algo nuevo en producción mientras tanto):"
  # «|| true»: con diferencias, diff termina en 1 y cortaba acá el comando,
  # como si hubiera fallado, con la copia ya bien hecha (1/12/2026).
  diff <(echo "$A" | tr ',' '\n') <(echo "$B" | tr ',' '\n') | grep '^[<>]' \
    | sed -e 's/^</   producción:/' -e 's/^>/   pruebas:   /' || true
fi

# Las del CDE salen de su carpeta, con su comando. Recibe la conexión desde acá
# para que no pueda escribir en otra base.
if [[ "$CUAL" == "cde" ]]; then
  echo "5) Volviendo a correr las migraciones del CDE (500 en adelante)…"
  (cd "$CDE" && DATABASE_URL="$TEST" npm run -s cde-en-pruebas) \
    || { echo "La copia quedó bien, pero las migraciones del CDE fallaron. Con eso arreglado: npm run cde-en-pruebas, en la carpeta de CDE."; exit 1; }
fi
echo "Listo en $(( $(date +%s) - INICIO )) segundos. $NOMBRE tiene los datos del $LEIDO."
