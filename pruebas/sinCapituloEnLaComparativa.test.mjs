// «Sin capítulo», dicho a mano en la comparativa, tiene que quedar.
//
// Hernán, 8/12/2026, con una cotización repartida en varios capítulos y con
// alternativas que no quería en ninguno: «en comparativo quiero poner rubros en
// "sin rubro" y no agarra la opción». La opción estaba —«sin capítulo…», en el
// selector de cada renglón—, pero no quedaba nunca: al renglón vacío la matriz
// lo devolvía sola al capítulo de la mayoría de su papel. Esa regla es para lo
// que NOVA no supo ubicar; lo que la persona dijo a mano se respeta.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  matrizDeCotizaciones, renglonesDe, alCapitulo, capituloDicho, heredarFilas, SIN_CAPITULO,
} from "../src/modules/presupuestos/matrizDeCotizaciones.js";

const CAPITULOS = [{ nombre: "CISTERNA", orden: 1 }, { nombre: "PISCINA", orden: 2 }];
const linea = (descripcion, total, mas = {}) => ({ descripcion, unidad: "u", cantidad: 1, precio_unitario: total, total, filas: [], ...mas });
const COTIZACION = {
  id: 7, proveedor: "Aguas del Sur", version: 1, reemplaza_a: null, reemplazada_at: null, elegidos: [],
  renglones: [
    linea("Bomba sumergible", 1100, { capitulo: "CISTERNA" }),
    linea("Tablero de control", 900, { capitulo: "CISTERNA" }),
    linea("Filtro de piscina", 700, { capitulo: "PISCINA" }),
    linea("Alternativa que no va", 50, { capitulo: "CISTERNA" }),
  ],
};
const conRenglon = (cot, k, campos) => ({ ...cot, renglones: cot.renglones.map((r, i) => (i === k ? { ...r, ...campos } : r)) });

test("lo que el selector guarda: un capítulo, o «sin capítulo» dicho a mano", () => {
  assert.deepEqual(capituloDicho("PISCINA"), { capitulo: "PISCINA", sin_capitulo: false });
  assert.deepEqual(capituloDicho(""), { capitulo: "", sin_capitulo: true });
  assert.deepEqual(capituloDicho(null), { capitulo: "", sin_capitulo: true });
});

test("EL ERROR: un renglón puesto en «sin capítulo» queda sin capítulo, y no vuelve al de la mayoría", () => {
  const cot = conRenglon(COTIZACION, 3, capituloDicho(""));
  assert.deepEqual(renglonesDe(cot).map(r => r.capitulo), ["CISTERNA", "CISTERNA", "PISCINA", SIN_CAPITULO]);
  const m = matrizDeCotizaciones({ capitulos: CAPITULOS, items: [], cotizaciones: [cot] });
  // Sale de su capítulo: ni en sus filas ni en su subtotal.
  const cisterna = m.grupos.find(g => g.capitulo === "CISTERNA");
  assert.equal(cisterna.filas.length, 2);
  assert.equal(cisterna.sub[7].total, 2000);
  // Y queda en «Sin capítulo todavía», que va al final y avisa en la empresa.
  const sinLugar = m.grupos.find(g => g.capitulo === SIN_CAPITULO);
  assert.equal(sinLugar.filas.length, 1);
  assert.equal(m.grupos.at(-1).capitulo, SIN_CAPITULO);
  assert.equal(m.empresas[0].sinCapitulo, 1);
});

test("lo que NOVA no supo ubicar sigue yendo al capítulo de la mayoría: eso no cambió", () => {
  const cot = conRenglon(COTIZACION, 3, { capitulo: "" });
  assert.deepEqual(renglonesDe(cot).map(r => r.capitulo), ["CISTERNA", "CISTERNA", "PISCINA", "CISTERNA"]);
  const sinDecir = conRenglon(COTIZACION, 3, { capitulo: undefined });
  assert.equal(renglonesDe(sinDecir)[3].capitulo, "CISTERNA");
});

test("se arrepiente: al decirle un capítulo, vuelve a ese capítulo", () => {
  const sin = conRenglon(COTIZACION, 3, capituloDicho(""));
  const otraVez = conRenglon(sin, 3, capituloDicho("PISCINA"));
  assert.equal(renglonesDe(otraVez)[3].capitulo, "PISCINA");
  assert.equal(matrizDeCotizaciones({ capitulos: CAPITULOS, items: [], cotizaciones: [otraVez] }).empresas[0].sinCapitulo, 0);
});

test("«toda la cotización va al capítulo» borra el «sin capítulo» de cada renglón", () => {
  const sin = conRenglon(COTIZACION, 3, capituloDicho(""));
  const todos = alCapitulo(sin.renglones, "PISCINA");
  assert.ok(todos.every(r => r.capitulo === "PISCINA" && r.sin_capitulo === false));
  assert.deepEqual(renglonesDe({ ...sin, renglones: todos }).map(r => r.capitulo), ["PISCINA", "PISCINA", "PISCINA", "PISCINA"]);
  // Y decirle que a ninguno los deja a todos sin capítulo, como antes.
  assert.ok(renglonesDe({ ...sin, renglones: alCapitulo(sin.renglones, "") }).every(r => r.capitulo === SIN_CAPITULO));
});

test("la versión nueva de la empresa hereda la decisión: el mismo renglón sigue sin capítulo", () => {
  const sin = conRenglon(COTIZACION, 3, capituloDicho(""));
  const comoEstaba = matrizDeCotizaciones({ capitulos: CAPITULOS, items: [], cotizaciones: [sin] }).empresas[0].renglones;
  const nueva = COTIZACION.renglones.map(r => linea(r.descripcion, r.total + 10, { capitulo: "" }));
  const heredados = heredarFilas(nueva, comoEstaba);
  assert.equal(heredados[3].sin_capitulo, true);
  assert.deepEqual(renglonesDe({ ...sin, id: 8, version: 2, renglones: heredados }).map(r => r.capitulo), ["CISTERNA", "CISTERNA", "PISCINA", SIN_CAPITULO]);
  // Los demás no arrastran la marca.
  assert.ok(heredados.slice(0, 3).every(r => r.sin_capitulo == null));
});

test("la pantalla guarda la opción con esa marca, y lo que no tiene capítulo no se elige ni pasa", () => {
  const pantalla = readFileSync(new URL("../src/modules/presupuestos/MatrizCotizaciones.jsx", import.meta.url), "utf8");
  assert.match(pantalla, /className="capitulo-del-renglon"[^\n]*enRenglon\(enRevision, r\.k, \{ \.\.\.capituloDicho\(ev\.target\.value\), filas: \[\]/);
  assert.match(pantalla, /<option value="">sin capítulo…<\/option>/);
  // Al subir una versión nueva, el «sin capítulo» heredado no se pisa con el capítulo de la empresa.
  assert.match(pantalla, /renglones\.map\(r => \(r\.capitulo \|\| r\.sin_capitulo === true \? r : \{ \.\.\.r, capitulo: suCapitulo \}\)\)/);
  // Lo elegido que quedó sin capítulo no tiene a dónde pasar.
  assert.match(pantalla, /filter\(\(\[clave, c\]\) => matriz\.celdaDe\(clave, c\) && !sinLugar\.has\(clave\)\)/);
  assert.match(pantalla, /className="celda-cotizada"[^\n]*disabled=\{!puedeEditar \|\| sinLugar\}/);
});
