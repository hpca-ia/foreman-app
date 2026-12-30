// A una lista de textos no se le suma una frase suelta.
//
// 29/12/2026: una planilla de liquidación recién creada no se podía abrir. En
// liq_que_falta (migración 237) había `falta := falta || 'Falta el período.';`
// y Postgres, ante una frase sin tipo sumada a una lista, la toma por otra
// lista y corta con «malformed array literal». Solo se veía con la planilla
// vacía, que es justo como nace. La 243 la corrige.
//
// Acá se mira la ÚLTIMA definición de cada función de las migraciones: a una
// variable que es una lista (tipo[]) no se le puede sumar una frase suelta sin
// decir su tipo ('…'::text), ni armarla con format() o array_append().

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const CARPETA = new URL("../supabase/migrations/", import.meta.url);
const archivos = readdirSync(CARPETA).filter(f => /^\d+_.*\.sql$/.test(f)).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));

/** La última definición de cada función: { nombre: { archivo, cuerpo } }. */
function ultimasDefiniciones() {
  const ultimas = {};
  for (const archivo of archivos) {
    const sql = readFileSync(new URL(archivo, CARPETA), "utf8");
    for (const m of sql.matchAll(/create or replace function\s+([\w.]+)\s*\(([^$]*?)\$\$([\s\S]*?)\$\$/gi)) {
      ultimas[`${m[1].toLowerCase()}(${m[2].split(")")[0].replace(/\s+/g, " ").trim()})`] = { archivo, cuerpo: m[3] };
    }
  }
  return ultimas;
}

/** Las frases sueltas sumadas a una lista, en el cuerpo de una función. */
export function frasesSueltas(cuerpo) {
  const malas = [];
  const listas = new Set([...cuerpo.matchAll(/^\s*(\w+)\s+[\w.]+\[\]/gm)].map(m => m[1]));
  for (const v of listas) {
    const despues = new RegExp(`\\b${v}\\s*:=\\s*${v}\\s*\\|\\|\\s*'((?:[^']|'')*)'(?!\\s*::)`, "g");
    const antes = new RegExp(`\\b${v}\\s*:=\\s*'((?:[^']|'')*)'(?!\\s*::)\\s*\\|\\|\\s*${v}\\b`, "g");
    for (const m of cuerpo.matchAll(despues)) malas.push(`${v} || '${m[1].slice(0, 40)}'`);
    for (const m of cuerpo.matchAll(antes)) malas.push(`'${m[1].slice(0, 40)}' || ${v}`);
  }
  return malas;
}

test("la regla reconoce el error y deja pasar las formas que andan", () => {
  const mala = "declare\n  falta text[] := '{}';\nbegin\n  falta := falta || 'Falta el período.';\nend";
  assert.deepEqual(frasesSueltas(mala), ["falta || 'Falta el período.'"]);
  const buenas = "declare\n  falta text[] := '{}';\n  nota text;\nbegin\n  falta := falta || 'Falta el período.'::text;\n"
    + "  falta := falta || format('Falta «%s».', 'x');\n  falta := array_append(falta, 'Otra');\n  nota := nota || 'una frase';\nend";
  assert.deepEqual(frasesSueltas(buenas), []);
});

test("ninguna función, en su última definición, le suma una frase suelta a una lista", () => {
  const malas = [];
  for (const [nombre, { archivo, cuerpo }] of Object.entries(ultimasDefiniciones())) {
    for (const frase of frasesSueltas(cuerpo)) malas.push(`${archivo} · ${nombre} · ${frase}`);
  }
  assert.deepEqual(malas, []);
});

test("liq_que_falta: la de la 243 es la de la 237 salvo las cuatro frases, y la última (247) las conserva", () => {
  const ultimas = ultimasDefiniciones();
  const clave = Object.keys(ultimas).find(k => k.startsWith("public.liq_que_falta("));
  assert.ok(clave, "no se encontró liq_que_falta");
  // La 247 la vuelve a definir, partiendo de la 243 (pruebas/liquidacionesOrdenPorAprobar.test.mjs).
  assert.equal(ultimas[clave].archivo, "247_liquidaciones_contra_orden_por_aprobar.sql");
  const de237 = readFileSync(new URL("237_liquidaciones_a_proveedores.sql", CARPETA), "utf8")
    .match(/create or replace function public\.liq_que_falta\([\s\S]*?\nend \$\$;/)[0];
  const de243 = readFileSync(new URL("243_liq_que_falta_no_se_corta.sql", CARPETA), "utf8")
    .match(/create or replace function public\.liq_que_falta\([\s\S]*?\nend \$\$;/)[0];
  assert.equal((de243.match(/'::text;/g) || []).length, 4);
  // Sacándole los cuatro ::text, es la misma función: no cambia ninguna otra regla.
  assert.equal(de243.replaceAll("'::text;", "';"), de237);
  // Las cuatro frases que cortaban.
  for (const frase of ["La planilla está vacía: falta la cantidad de algún rubro.", "Falta el período.",
    "A un trabajo adicional le falta la descripción.", "A un descuento le falta la descripción."]) {
    assert.ok(de243.includes(`falta := falta || '${frase}'::text;`), frase);
    assert.ok(ultimas[clave].cuerpo.includes(`falta := falta || '${frase}'::text;`), `en la 247: ${frase}`);
  }
});
