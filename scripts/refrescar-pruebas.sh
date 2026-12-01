#!/bin/bash
# REFRESCAR LA BASE DE PRUEBAS con los datos del momento de producción.
#
#   npm run refrescar-pruebas
#
# Hernán, 30/11/2026: «hay arreglos y pruebas que se trabajan en vivo...
# el banco de pruebas debe tener datos frescos». Vacía el esquema public de
# PRUEBAS y lo vuelve a llenar con una copia de PRODUCCIÓN, sin los archivos. En
# producción solo lee. Vaciar y llenar va en UNA transacción: si algo falla, la
# base de pruebas queda como estaba. Lo que se haya hecho en pruebas se pierde:
# es lo que se quiere. Tarda unos 7 minutos.
#
# Los correos y teléfonos de clientes, proveedores y externos entran ya
# cambiados por otros de prueba, en esa misma transacción: ver
# scripts/contactos-de-prueba.sql (Hernán, 1/12/2026). Es el primer candado; el
# segundo es el bloqueo de envíos de api/_vistaPrevia.js.
#
# La conexión a producción sale del .env.local de ADMIN (la carpeta principal),
# y la de pruebas, del de CDE (la carpeta de la rama cde). Hace falta pg_dump
# y psql: brew install libpq.
set -euo pipefail
command -v brew >/dev/null || { echo "Falta Homebrew (y con él, brew install libpq)."; exit 1; }
P="$(brew --prefix libpq)/bin"
[[ -x "$P/pg_dump" && -x "$P/psql" ]] || { echo "Faltan pg_dump y psql: brew install libpq"; exit 1; }
# Sin el reemplazo de contactos no hay copia: entrarían los de verdad.
CONTACTOS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/contactos-de-prueba.sql"
[[ -s "$CONTACTOS" ]] || { echo "Falta scripts/contactos-de-prueba.sql. No hago nada."; exit 1; }
ADMIN="$(git worktree list --porcelain | awk '/^worktree /{print $2; exit}')"
CDE="$(git worktree list --porcelain | awk '/^worktree /{w=$2} /^branch refs\/heads\/cde$/{print w}')"
[[ -n "$CDE" ]] || { echo "No encuentro la carpeta de CDE (la de la rama cde)."; exit 1; }
PROD="$(grep '^DATABASE_URL=' "$ADMIN/.env.local" | cut -d= -f2-)"
TEST="$(grep '^DATABASE_URL=' "$CDE/.env.local" | cut -d= -f2-)"
[[ "$PROD" == *qxoincfvscvbqvoxamdi* ]] || { echo "El origen no es producción. No hago nada."; exit 1; }
[[ "$TEST" == *kmjvowggbuvukzskyopz* ]] || { echo "El destino no es la base de pruebas. No hago nada."; exit 1; }
[[ "$TEST" != *qxoincfvscvbqvoxamdi* ]] || { echo "El destino apunta a producción. No hago nada."; exit 1; }

# EL TRABAJO DEL CDE NO SE TOCA (Hernán, 1/12/2026). Sus migraciones van desde
# la 500, y este refresco vacía la base entera: las borraría con sus datos. Si
# hay alguna que producción todavía no tiene, no se hace nada. Se mira acá, para
# no esperar, y otra vez adentro de la transacción, porque la copia tarda y el
# chat de CDE puede correr una mientras tanto (ese día casi pasa).
DEL_CDE="version::text ~ '^[0-9]+$' and version::numeric >= 500"
PUBLICADAS="$("$P/psql" "$PROD" -Atc "set default_transaction_read_only = on; select coalesce(string_agg(version::text, ','), '') from public.foreman_migraciones where $DEL_CDE" | tail -1)"
[[ "$PUBLICADAS" =~ ^[0-9,]*$ ]] || { echo "No entendí qué migraciones del CDE tiene producción. No hago nada."; exit 1; }
SIN_PUBLICAR="from public.foreman_migraciones where $DEL_CDE and version::text <> all (string_to_array('$PUBLICADAS', ','))"
HAY="$("$P/psql" "$TEST" -v ON_ERROR_STOP=1 -Atc "select coalesce(string_agg(version::text, ', ' order by version::text), 'ninguna') $SIN_PUBLICAR")"
[[ "$HAY" == "ninguna" ]] || { echo "En la base de pruebas hay trabajo del CDE sin publicar (migraciones $HAY). No hago nada: el refresco lo borraría."; exit 1; }

TMP="$(mktemp -d)"
INICIO=$(date +%s)
TODO="$TMP/refrescar.sql"
# La copia tiene datos reales: no queda en la computadora.
trap 'rm -rf "$TMP"' EXIT

echo "1) Leyendo producción (solo lectura)…"
{
  cat <<SQL
do \$\$ declare hay text; begin
  lock table public.foreman_migraciones in access exclusive mode;
  select string_agg(version::text, ', ' order by version::text) into hay $SIN_PUBLICAR;
  if hay is not null then
    raise exception 'El CDE corrió migraciones mientras se copiaba (%). No se tocó nada.', hay;
  end if;
end \$\$;
SQL
  # Vaciar public en pruebas: tablas, secuencias y funciones. El esquema, sus
  # permisos y los depósitos de archivos quedan.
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
  # Las tablas nuevas vuelven a avisar en vivo.
  echo "alter publication supabase_realtime add table public.tasks, public.comments;"
} > "$TODO"

echo "2) Vaciando y llenando la base de pruebas, todo junto o nada…"
"$P/psql" "$TEST" -v ON_ERROR_STOP=1 --single-transaction -q -f "$TODO" > "$TMP/refrescar.log" 2>&1 \
  || { echo "Falló; la base de pruebas quedó como estaba:"; tail -4 "$TMP/refrescar.log"; exit 1; }

echo "3) Correos y teléfonos de clientes, proveedores y externos, cambiados por otros de prueba:"
grep -oE 'CONTACTOS .*' "$TMP/refrescar.log" | sed -e 's/^CONTACTOS /   /' || true
grep -q 'CONTACTOS total' "$TMP/refrescar.log" || { echo "   OJO: no encontré el total del reemplazo. Revisar antes de usar la base de pruebas."; exit 1; }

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
echo "Listo en $(( $(date +%s) - INICIO )) segundos. La base de pruebas tiene los datos de las $(date +%H:%M)."
