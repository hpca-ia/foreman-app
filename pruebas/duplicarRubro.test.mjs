// Duplicar un rubro del mismo presupuesto, y dejar marcado lo recién agregado,
// movido o duplicado (Hernán, 2/12/2026: «copiar un rubro ya existente
// inmediatamente abajo», «duplicar y asignar dónde va», «que quede marcado
// porque es difícil encontrarlo», y «que sea de un cuadrado tipo checkbox sin
// check, y abajo al pie la opción de duplicar o mover»).
//
//   node --test pruebas/

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { copiaDelRubro, filaConCopias, avisoDeCopias, ETIQUETA_DE_RECIEN, recienDe, elToqueSacaLaMarca } from "../src/modules/presupuestos/duplicarRubro.js";

const codigoDe = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const DONDE = { presupuestoId: 7, capitulo: "CARPINTERIA", orden: 3004 };

test("la copia es igual al original: descripción, unidad, cantidad, base, utilidad, precio y total", () => {
  const original = { id: 50, presupuesto_id: 7, capitulo: "CARPINTERIA", orden: 3001, rubro_id: 12, descripcion: "Puerta de madera", unidad: "u",
    cantidad: 3, precio_base: 200, utilidad_pct: 25, precio_unitario: 250, total: 750, created_at: "2026-11-30" };
  assert.deepEqual(copiaDelRubro(original, DONDE), {
    presupuesto_id: 7, capitulo: "CARPINTERIA", rubro_id: 12, descripcion: "Puerta de madera", unidad: "u",
    cantidad: 3, precio_unitario: 250, precio_base: 200, utilidad_pct: 25, total: 750, orden: 3004 });
});

test("lleva su nota, su etapa y si es un extra; lo que no tiene, no lo inventa", () => {
  const c = copiaDelRubro({ descripcion: "Closet", unidad: "ml", cantidad: 2, precio_unitario: 90, total: 180, nota: "Aproximado", etapa: "Etapa 2", extra: true }, DONDE);
  assert.deepEqual([c.nota, c.etapa, c.extra], ["Aproximado", "Etapa 2", true]);
  const simple = copiaDelRubro({ descripcion: "Closet", unidad: "ml", cantidad: 2, precio_unitario: 90, total: 180, nota: "", etapa: "  ", extra: false }, DONDE);
  for (const campo of ["nota", "etapa", "extra", "precio_base"]) assert.equal(campo in simple, false, campo);
  assert.equal(simple.rubro_id, null);
});

test("no se copia de qué proveedor, de qué fila de la comparativa ni de qué renglón del Excel salió, ni el «listo»", () => {
  const c = copiaDelRubro({ id: 9, descripcion: "Ventana", unidad: "u", cantidad: 1, precio_unitario: 100, total: 100, listo: true,
    cotizacion_proveedor: "Proveedor de prueba", cotizacion_renglon: "V1", cotizacion_id: 4, comparativa_fila: "c1-0",
    fuente_llave: "vidrio|ventana|1", fuente_nota: "quedó el del Excel", fuente_id: 2 }, DONDE);
  for (const campo of Object.keys(c)) assert.doesNotMatch(campo, /^(id|listo|created_at|cotizacion_|comparativa_|fuente_)/, campo);
});

test("el total es el del original, tal cual; si no lo trae, cantidad por precio a centavos", () => {
  // Un total que no es cantidad × precio (viene así de un Excel): la copia lo repite, no lo corrige.
  assert.equal(copiaDelRubro({ descripcion: "x", cantidad: 3, precio_unitario: 33.333, total: 115 }, DONDE).total, 115);
  assert.equal(copiaDelRubro({ descripcion: "x", cantidad: 3, precio_unitario: 33.333 }, DONDE).total, 99.99);
  assert.equal(copiaDelRubro({ descripcion: "x", cantidad: 3, precio_unitario: 33.333 }, DONDE).precio_unitario, 33.33);
});

test("la copia queda JUSTO DEBAJO de su original, y los de abajo se corren", () => {
  assert.deepEqual(filaConCopias(["a", "b", "c", "x"], ["x"], { debajoDe: "a" }), ["a", "x", "b", "c"]);
  assert.deepEqual(filaConCopias(["a", "b", "c", "x"], ["x"], { debajoDe: "c" }), ["a", "b", "c", "x"]);
  assert.deepEqual(filaConCopias(["a", "b", "c"], ["x"], { debajoDe: "b" }), ["a", "b", "x", "c"]);
});

test("duplicar y elegir dónde: las copias entran donde se tocó, encima de esa fila y en su orden", () => {
  assert.deepEqual(filaConCopias(["a", "b", "c", "x", "y"], ["x", "y"], { encimaDe: "b" }), ["a", "x", "y", "b", "c"]);
  assert.deepEqual(filaConCopias(["a", "b", "c", "x"], ["x"], { encimaDe: "a" }), ["x", "a", "b", "c"]);
});

test("a un capítulo, o si la fila ya no está, las copias van al final; las que ya estaban no se mueven", () => {
  assert.deepEqual(filaConCopias(["a", "b", "x", "y"], ["x", "y"]), ["a", "b", "x", "y"]);
  assert.deepEqual(filaConCopias(["a", "b", "x"], ["x"], { encimaDe: "no-esta" }), ["a", "b", "x"]);
  assert.deepEqual(filaConCopias([], ["x"], { debajoDe: "a" }), ["x"]);
});

test("el aviso dice qué se duplicó y dónde quedó", () => {
  assert.equal(avisoDeCopias([{ descripcion: "Puerta de madera" }], { debajoDe: true }), "Se duplicó «Puerta de madera»: la copia quedó justo debajo.");
  assert.equal(avisoDeCopias([{ descripcion: "Puerta" }], { capitulo: "CARPINTERIA" }), "Se duplicó «Puerta»: la copia quedó en «CARPINTERIA».");
  assert.equal(avisoDeCopias([{ descripcion: "a" }, { descripcion: "b" }], { capitulo: "CARPINTERIA" }), "Se duplicaron 2 rubros: las copias quedaron en «CARPINTERIA».");
  // A un subcapítulo, se lo nombra; sin subcapítulo, queda como antes.
  assert.equal(avisoDeCopias([{ descripcion: "Puerta" }], { capitulo: "CARPINTERIA", subcapitulo: "Puertas" }), "Se duplicó «Puerta»: la copia quedó en «Puertas», en CARPINTERIA.");
  assert.equal(avisoDeCopias([{ descripcion: "Puerta" }], { capitulo: "CARPINTERIA", subcapitulo: "" }), "Se duplicó «Puerta»: la copia quedó en «CARPINTERIA».");
  // Una descripción larga se corta: el aviso es un renglón.
  assert.ok(avisoDeCopias([{ descripcion: "x".repeat(200) }], { debajoDe: true }).length < 100);
});

test("lo recién agregado, movido o duplicado: una marca por rubro, que reemplaza a las de antes y se va con el siguiente toque", () => {
  assert.deepEqual(recienDe([5, 6], "copia"), { 5: "copia", 6: "copia" });
  assert.deepEqual(recienDe([5, null, undefined], "nuevo"), { 5: "nuevo" });
  assert.deepEqual(recienDe([], "movido"), {});
  // Cualquier toque la saca, menos el del aviso de abajo (su «Ver» lleva hasta el rubro).
  const enElAviso = { closest: s => (s === ".aviso-abajo" ? {} : null) }, enOtroLado = { closest: () => null };
  assert.equal(elToqueSacaLaMarca(enOtroLado), true);
  assert.equal(elToqueSacaLaMarca(enElAviso), false);
  assert.equal(elToqueSacaLaMarca(null), true);
  assert.equal(elToqueSacaLaMarca({}), true);   // un nodo sin «closest» (el documento)
  assert.deepEqual(Object.keys(ETIQUETA_DE_RECIEN), ["nuevo", "movido", "copia"]);
});

test("la pantalla: una casilla cuadrada para marcar, «Mover» o «Duplicar» al pie, y el botón de duplicar en cada fila", () => {
  const s = codigoDe("../src/modules/ModuloPresupuestos.jsx");
  // La casilla: un cuadrado sin el ✓ adentro. La flecha ⇕ ya no está.
  assert.match(s, /className="marcar-rubro" onClick=\{\(\)=>marcar\(item\)\} aria-pressed=\{marcado\(item\.id\)\}/);
  assert.doesNotMatch(s, /⇕/);
  // Al pie, en la barra de los marcados, se elige qué se hace con ellos.
  const barra = s.slice(s.indexOf('className="barra-de-marcados"'), s.indexOf("{avisoAbajo}"));
  assert.match(barra, /className="mover-o-duplicar"/);
  // Desde el 02/01/2027 hay un tercer modo, «Sumar cantidades» (sumarCantidades.test.mjs).
  assert.match(barra, /\["mover","Mover","modo-mover"\],\["duplicar","Duplicar","modo-duplicar"\]/);
  assert.match(barra, /setCopiando\(vale==="duplicar"\); setSumando\(vale==="sumar"\);/);
  // El destino de la barra puede ser un capítulo o uno de sus subcapítulos.
  assert.match(barra, /if\(copia\) await duplicarRubros\(ms,\{capitulo:capDestino,sub:subDestino\}\); else await llevarRubrosAlCapitulo\(ms,capDestino,subDestino\);/);
  // Los mismos destinos de mover reciben las copias.
  assert.match(s, /if\(copia\) await duplicarRubros\(ms,\{encimaDe:item\}\); else await moverRubrosJuntoA\(ms,item\);/);
  assert.match(s, /if\(copia\) await duplicarRubros\(ms,\{capitulo:cap\.nombre\}\); else await llevarRubrosAlCapitulo\(ms,cap\.nombre\);/);
  // …y el título de un subcapítulo: la copia entra al final de ese subcapítulo.
  assert.match(s, /if\(copia\) await duplicarRubros\(ms,\{capitulo:cap\.nombre,sub:f\.nombre\}\); else await llevarRubrosAlCapitulo\(ms,cap\.nombre,f\.nombre\);/);
  // Sin nada marcado vuelve a «mover».
  assert.match(s, /useEffect\(\(\) => \{ if \(!moviendo\.length\) \{ setCopiando\(false\); setSumando\(false\); setSumarEn\(null\); \} \}, \[moviendo\.length\]\);/);
  // En cada fila, duplicar justo debajo.
  assert.match(s, /className="duplicar-rubro" onClick=\{\(\)=>duplicarRubros\(\[item\],\{debajoDe:item\}\)\}/);
  // Duplicar no usa la regla de los rubros traídos de otro presupuesto.
  const duplicar = s.slice(s.indexOf("async function duplicarRubros"), s.indexOf("async function deshacerCopias"));
  assert.match(duplicar, /copiaDelRubro\(r, \{ presupuestoId: presupuestoActivo\.id, capitulo, orden:/);
  assert.doesNotMatch(duplicar, /filaCopiada/);
  // CON SUBCAPÍTULOS: la copia queda en el de la fila que se tocó (o en el de
  // su original, si va debajo), o en el que se eligió; al capítulo, suelta.
  assert.match(duplicar, /const sub = ancla \? subDe\(base\.find\(i => i\.id === ancla\.id\) \|\| ancla\) : String\(lugar\.sub \|\| ""\)\.trim\(\);/);
  assert.match(duplicar, /\.\.\.\(sub \? \{ subcapitulo: sub \} : \{\}\) \}\)\);/);
  assert.doesNotMatch(duplicar, /window\.confirm/);
});

test("la pantalla: lo que se agrega, se mueve o se duplica queda marcado, y la fila se puede ir a buscar", () => {
  const s = codigoDe("../src/modules/ModuloPresupuestos.jsx");
  assert.match(s, /<tr id=\{`rubro-\$\{item\.id\}`\} className=\{recien\[item\.id\]\?"rubro-recien":undefined\}/);
  assert.match(s, /<span className="recien-llegado"/);
  // LA MARCA SE VA CON EL SIGUIENTE TOQUE (Hernán, 2/12/2026): se escucha el
  // toque en toda la pantalla, y recién un instante después de marcar.
  assert.match(s, /const quitar = e => \{ if \(elToqueSacaLaMarca\(e\.target\)\) setRecien\(\{\}\); \};/);
  assert.match(s, /const reloj = setTimeout\(\(\) => document\.addEventListener\("click", quitar, true\), 0\);/);
  assert.match(s, /return \(\) => \{ clearTimeout\(reloj\); document\.removeEventListener\("click", quitar, true\); \};\n  \}, \[recien\]\);/);
  assert.doesNotMatch(s, /sinElRecien/);
  assert.match(s, /marcarRecien\(\[data\.id\], "nuevo"\);/);                       // agregar de la base o a mano
  assert.match(s, /marcarRecien\(\(data \|\| \[\]\)\.map\(d => d\.id\), "nuevo"\);/);   // traer de otro presupuesto
  assert.match(s, /if \(guardado\) marcarRecien\(enOrden, "movido"\);/);             // «acá»
  assert.match(s, /marcarRecien\(fila\.filter\(id => van\.has\(id\)\), "movido", \{ ir: false \}\);/);   // a un capítulo
  assert.match(s, /marcarRecien\(idsCopias, "copia"\);/);
  // Al llevarlos a otro capítulo, el aviso de abajo lleva hasta ellos.
  assert.match(s, /\(\) => irAlRubro\(primero, true\), "Ver"\);/);
  // Y el aviso de duplicar se puede deshacer: se van solo las copias.
  assert.match(s, /\(\) => deshacerCopias\(idsCopias\)\);/);
  const aviso = codigoDe("../src/components/AvisoAbajo.jsx");
  assert.match(aviso, /\(texto, deshacer = null, etiqueta = "Deshacer"\)/);
});
