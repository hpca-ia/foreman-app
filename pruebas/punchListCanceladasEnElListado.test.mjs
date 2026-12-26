// El punch list: LAS CANCELADAS, TAMBIÉN EN EL LISTADO (CDE).
//
// Hernán, 23/12/2026: «mostrar las actividades canceladas también en el
// listado».
//
// La lista abre mirando «Lo que falta». Una actividad cancelada desaparecía de
// ahí: había que tocar «Cancelada» o «Todos» para verla. Ahora va ahí mismo,
// tachada y con su motivo. No cuenta entre lo que falta.
//
// Hasta el 26/12/2026 iba al final y aparte. Ese día Hernán pidió: «Poner el
// listado en el mismo orden siempre, debería ser en su orden numérico». Desde
// entonces cada cancelada va EN EL LUGAR DE SU NÚMERO, sin renglón que la separe.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as canceladas from "../src/modules/observaciones/entrega/canceladas.js";
import { enOrdenDeNumero } from "../src/modules/observaciones/entrega/listaDeEntrega.js";
import { leFaltaAlPunto, estadoDelPunto } from "../src/modules/observaciones/entrega/estadosDelPunto.js";
import { filasDeLaLista } from "../src/modules/observaciones/entrega/filasDeEntrega.js";

const { estaCancelado, seVeEnLoQueFalta, lasCanceladas } = canceladas;
const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const reglas = leer("../src/modules/observaciones/entrega/canceladas.js");
const modulo = leer("../src/modules/observaciones/ModuloObservaciones.jsx");
const matriz = leer("../src/modules/observaciones/entrega/TablaParaCompletar.jsx");
const estilos = leer("../src/theme/tokens.css");
const trozo = (fuente, desde, hasta) => fuente.slice(fuente.indexOf(desde), fuente.indexOf(hasta, fuente.indexOf(desde)));

// Uno de cada estado.
const abierta = { id: 1, estado: "abierta", titulo: "Gotea la llave" };
const ejecutando = { id: 2, estado: "abierta", titulo: "Falta el sello", fecha_limite: "2026-12-26", hora_ingreso: "08:00" };
const terminada = { id: 3, estado: "resuelta", titulo: "Zócalo suelto", resuelta_at: "2026-12-22T15:00:00Z" };
const cerrada = { id: 4, estado: "verificada", titulo: "Rejilla", resuelta_at: "2026-12-20T15:00:00Z", cliente_visto_at: "2026-12-21T15:00:00Z", cliente_conforme: true };
const cancelada = { id: 5, estado: "anulada", titulo: "Cambiar la mesada", cierre_nota: "El cliente ya no la quiere" };
const otraCancelada = { id: 6, estado: "anulada", titulo: "Pintar el techo" };

test("los datos de estas pruebas son uno de cada estado", () => {
  assert.deepEqual([abierta, ejecutando, terminada, cerrada, cancelada].map(o => estadoDelPunto(o)), ["abierta", "ejecutando", "terminada", "cerrada", "cancelada"]);
});

// ── Las reglas ───────────────────────────────────────────────────────────────

test("mirando «Lo que falta» se ve lo que falta y, también, lo cancelado; lo cerrado no", () => {
  assert.equal(seVeEnLoQueFalta(abierta), true);
  assert.equal(seVeEnLoQueFalta(ejecutando), true);
  assert.equal(seVeEnLoQueFalta(terminada), true, "terminada: falta el visto bueno");
  assert.equal(seVeEnLoQueFalta(cancelada), true, "la cancelada también se ve");
  assert.equal(seVeEnLoQueFalta(cerrada), false);
  assert.equal(seVeEnLoQueFalta(null), false);
});

test("una cancelada se ve, pero NO cuenta entre lo que falta: no se hace", () => {
  assert.equal(estaCancelado(cancelada), true);
  assert.equal(leFaltaAlPunto(cancelada), false);
  assert.equal(estaCancelado(abierta), false);
  assert.equal(estaCancelado(cerrada), false);
  assert.equal(estaCancelado(null), false);
});

test("las canceladas de una lista salen aparte, en el orden en que venían", () => {
  assert.deepEqual(lasCanceladas([otraCancelada, abierta, cerrada, cancelada, terminada]).map(o => o.id), [6, 5]);
  assert.deepEqual(lasCanceladas([abierta, cerrada]), []);
  assert.deepEqual(lasCanceladas(null), []);
});

test("ya no hay un renglón que las separe del resto: cada una va en el lugar de su número (Hernán, 26/12/2026)", () => {
  assert.equal("canceladasDice" in canceladas, false, "el texto de ese renglón ya no existe");
  for (const fuente of [modulo, matriz]) {
    assert.doesNotMatch(fuente, /aparte-las-canceladas/);
    assert.doesNotMatch(fuente, /canceladasDice|APARTE/);
  }
});

test("las reglas de las canceladas solo traen los estados, y el archivo que el servidor copia igual no se tocó", () => {
  const traidos = [...reglas.matchAll(/^import .* from "(.+)";$/gm)].map(m => m[1]);
  assert.deepEqual(traidos, ["./estadosDelPunto.js"]);
  assert.equal(leer("../api/_estadosDelPunto.js"), leer("../src/modules/observaciones/entrega/estadosDelPunto.js"));
});

// ── La pantalla ──────────────────────────────────────────────────────────────

test("la pantalla suma las canceladas solo mirando «Lo que falta», y solo las de lo que se mira: esa lista, esa persona, esa categoría", () => {
  const suma = trozo(modulo, "const canceladasTambien =", "// Las que no están acá");
  assert.match(suma, /enPunchList && queEstado === "faltan"\s*\? lasCanceladas\(observaciones\)\.filter\(o => /);
  assert.match(suma, /\(!recorridaSel \|\| o\.recorrida_id === recorridaSel\)/);
  assert.match(suma, /\(!deQuien \|\| esDe\(o, responsables, deQuien\)\)/);
  assert.match(suma, /esDeLaCategoria\(deLosPuntos\.puntos\[o\.id\], deCategoria\)/);
  assert.match(suma, /: \[\];/, "mirando «Cancelada» o «Todos» ya están en la lista: no van dos veces");
});

test("la cuenta de «Sin cerrar» (hasta el 25/12/2026, «Lo que falta») sigue siendo la de lo que no está cerrado: las canceladas no la suben", () => {
  assert.match(modulo, /\{ id: "faltan", dice: "Sin cerrar", n: deEsos\.filter\(leFaltaAlPunto\)\.length, pista: "Todo lo que no está cerrado ni cancelado: lo que falta terminar y lo terminado que espera el visto bueno\. Lo cancelado se ve igual, tachado y en el lugar de su número: no se hace\." \}/);
  // Y la lista de lo que falta es la de siempre: las canceladas van en otra, y se juntan recién al mostrarlas.
  assert.match(modulo, /queEstado === "faltan" \? leFaltaAlPunto\(o\) : estadoDe\(o\) === queEstado/);
});

test("la matriz recibe las canceladas aparte, y se muestra aunque no falte nada y solo haya canceladas", () => {
  assert.match(modulo, /\{enPunchList && enTabla && entregaSel && loQueSeVe\.length > 0 && \(/);
  assert.match(modulo, /<TablaParaCompletar observaciones=\{lista\} canceladas=\{canceladasTambien\} numeros=\{numeroEnLaLista\}/);
});

test("en las tarjetas cada cancelada va en el lugar de su número, entre las demás, y con el título tachado", () => {
  assert.match(modulo, /const loQueSeVe = canceladasTambien\.length \? enOrdenDeNumero\(\[\.\.\.lista, \.\.\.canceladasTambien\]\) : lista;/);
  assert.match(modulo, /\{!\(enPunchList && enTabla\) && loQueSeVe\.map\(o => \{/);
  // Con los datos de acá: la 5 y la 6, canceladas, quedan después de la 3 y no antes ni mezcladas de otro modo.
  assert.deepEqual(enOrdenDeNumero([abierta, ejecutando, terminada, otraCancelada, cancelada]).map(o => o.id), [1, 2, 3, 5, 6]);
  assert.deepEqual(enOrdenDeNumero([cancelada, terminada, abierta]).map(o => o.id), [1, 3, 5]);
  assert.match(modulo, /enPunchList && estadoDe\(o\) === "cancelada" \? <span className="cancelada" style=\{\{ textDecoration: "line-through", color: colors\.muted \}\}>\{o\.titulo\}<\/span> : o\.titulo/);
});

test("llegar a un punto cancelado desde un aviso no cambia lo que se mira: en «Lo que falta» ya se ve", () => {
  assert.match(modulo, /setQueEstado\(antes => \(antes === "faltan" && seVeEnLoQueFalta\(o\) \? antes : "todos"\)\)/);
});

// ── La matriz ────────────────────────────────────────────────────────────────

test("en la matriz cada cancelada va en el lugar de su número: una sola lista de filas, ordenada por número", () => {
  assert.match(matriz, /const porNumero = \(a, b\) => \(numeros\[a\.id\] \?\? 1e9\) - \(numeros\[b\.id\] \?\? 1e9\);/);
  assert.match(matriz, /const filas = \[\.\.\.observaciones\.filter\(o => !fijos \|\| fijos\.has\(String\(o\.id\)\)\), \.\.\.\(falta === "todos" \? canceladas : \[\]\)\]\.sort\(porNumero\);/);
  assert.match(matriz, /\{filas\.map\(o => \{/);
});

test("buscando lo que falta completar —«Sin fecha», «Sin hora»…— las canceladas no van, ni se cuentan: no les falta nada", () => {
  assert.match(matriz, /\.\.\.\(falta === "todos" \? canceladas : \[\]\)/);
  assert.match(matriz, /const cuentas = loQueFaltaCompletar\(observaciones, datos\);/, "las cuentas son de lo que falta, sin las canceladas");
});

test("una cancelada se ve apagada y tachada en la matriz", () => {
  assert.match(estilos, /\.tabla-para-completar \.fila\[data-estado="cancelada"\] > \.celda:not\(\.fija\) \{ opacity: 0\.55; \}/);
  assert.match(estilos, /\.tabla-para-completar \.fila\[data-estado="cancelada"\] > \.fija \.abrir-la-ficha > span > span:first-child \{ text-decoration: line-through;/);
  assert.match(matriz, /<div key=\{o\.id\} className="fila" data-punto=\{o\.id\} data-estado=\{estado\}>/);
});

test("si no falta nada y solo hay canceladas, la matriz no dice «no hay puntos»: las muestra", () => {
  // Las canceladas son filas como las demás: con una sola, la matriz ya no está vacía.
  assert.match(matriz, /\{!filas\.length && <div/);
});

// ── Lo que no cambió ─────────────────────────────────────────────────────────

test("el PDF con «Solo lo que falta» sigue sin las canceladas; el PDF de la lista entera las trae, como antes", () => {
  const todas = [abierta, ejecutando, terminada, cerrada, cancelada];
  assert.deepEqual(filasDeLaLista(todas, { soloLoQueFalta: true }).map(f => f.id), [1, 2, 3]);
  const entera = filasDeLaLista(todas);
  assert.deepEqual(entera.map(f => f.id), [1, 2, 3, 4, 5]);
  assert.equal(entera.find(f => f.id === 5).cancelada, true);
});
