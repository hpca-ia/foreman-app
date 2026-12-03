// Al refrescar la base de pruebas, los correos y teléfonos de clientes,
// proveedores y externos entran ya cambiados (Hernán, 1/12/2026). El bloqueo
// de envíos sigue, como segundo candado (vistaPreviaNoManda.test.mjs).
//
// El reemplazo corre en Postgres y acá no hay uno: estas pruebas cuidan que el
// refresco no se pueda saltar el reemplazo. Los casos —cédulas, RUC, fierros,
// correos parecidos— se probaron en la base de pruebas, deshaciendo todo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const codigo = r => readFileSync(new URL(r, import.meta.url), "utf8");
const sh = codigo("../scripts/refrescar-base.sh");
const sql = codigo("../scripts/contactos-de-prueba.sql");

test("el reemplazo va en la misma transacción que la copia, antes de que se vea nada", () => {
  const copia = sh.indexOf('"$P/pg_dump" "$PROD"'), cambio = sh.indexOf('cat "$CONTACTOS"');
  const enVivo = sh.indexOf("alter publication supabase_realtime"), carga = sh.indexOf('} > "$TODO"');
  assert.ok(copia > 0 && copia < cambio && cambio < enVivo && enVivo < carga);
  assert.match(sh, /psql" "\$TEST" -v ON_ERROR_STOP=1 --single-transaction -q -f "\$TODO"/);
  // Nada que corte la transacción a la mitad.
  assert.doesNotMatch(sql.replace(/--.*$/gm, ""), /\b(commit|rollback)\s*;|^\s*\\/im);
});

test("sin el archivo del reemplazo no se copia nada", () => {
  const seguro = sh.indexOf('[[ -s "$CONTACTOS" ]] ||');
  assert.ok(seguro > 0 && seguro < sh.indexOf('"$P/pg_dump" "$PROD"'));
  assert.match(sh, /grep -q 'CONTACTOS total'/);
});

// Hernán, 3/12/2026: «foreman-pruebas queda solo para ADMIN… Quita de la hoja
// la regla… de que el refresco se niega por las migraciones del CDE». El CDE
// tiene su base; la de ADMIN queda igual a producción y no pregunta nada.
test("el refresco ya no se niega por las migraciones del CDE, ni pregunta por ellas", () => {
  assert.doesNotMatch(sh, /SIN_PUBLICAR|CUIDAR_CDE|sacar-cde|version::numeric >= 500/);
  assert.doesNotMatch(sh, /lock table public\.foreman_migraciones/);
});

test("deja anotado de cuándo son los datos, adentro de la misma transacción, y --cuando solo lo lee", () => {
  const leido = sh.indexOf(`LEIDO="$(date`);
  const copia = sh.indexOf('"$P/pg_dump" "$PROD"');
  const anota = sh.indexOf("comment on table public.foreman_migraciones is 'REFRESCO $LEIDO';");
  const carga = sh.indexOf('--single-transaction -q -f "$TODO"');
  assert.ok(leido > 0 && leido < copia, "la hora es la de cuando se leyó producción");
  assert.ok(anota > copia && anota < carga, "va en el mismo archivo que la copia");
  const cuando = sh.indexOf('if [[ "$OPCION" == "--cuando" ]]; then');
  const sale = sh.indexOf("exit 0", cuando);
  assert.ok(cuando > 0 && sale > cuando && sale < sh.indexOf('TMP="$(mktemp -d)"'), "termina antes de leer producción o de escribir");
});

test("si entra algo nuevo en producción mientras copia, lo dice y termina bien", () => {
  const desde = sh.indexOf('if [[ "$A" == "$B" ]]; then');
  const tramo = sh.slice(desde);
  const correr = (a, b) => spawnSync("bash", ["-c", `set -euo pipefail; CUAL=admin; NOMBRE=x; LEIDO=hoy; A='${a}'; B='${b}'; FILAS=1; INICIO=0; ${tramo}`], { encoding: "utf8" });
  const distinto = correr("leads=12,obras=3,tasks=5", "leads=11,obras=2,tasks=5");
  assert.equal(distinto.status, 0, distinto.stderr);
  assert.match(distinto.stdout, /producción: obras=3/);
  assert.match(distinto.stdout, /pruebas: +obras=2/);
  assert.doesNotMatch(distinto.stdout, /tasks/);
  assert.match(distinto.stdout, /Listo en/);
  const igual = correr("tasks=5", "tasks=5");
  assert.equal(igual.status, 0);
  assert.match(igual.stdout, /Iguales: 1 tablas/);
});

test("si queda un contacto real, se deshace todo", () => {
  assert.equal((sql.match(/raise exception 'Quedaron/g) || []).length, 2);
});

test("solo mira textos, listas y datos estructurados, y deja al equipo y a la oficina", () => {
  assert.match(sql, /t\.typname in \('text', 'varchar', 'jsonb', '_text'\)/);
  assert.match(sql, /c\.relname not in \('usuarios', 'ajustes_oficina', 'foreman_migraciones'\)/);
  assert.match(sql, /e\.key = 'membrete' then e\.value/);
  // Las direcciones no existen: ni el dominio, ni el código de país.
  assert.match(sql, /'@pruebas\.invalid'/);
  assert.match(sql, /'\+999 00 '/);
});
