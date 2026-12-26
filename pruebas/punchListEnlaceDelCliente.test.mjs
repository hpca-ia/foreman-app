// El punch list: EL ENLACE DEL CLIENTE EN SU PANTALLA, Y SUS FOTOS GRANDES (CDE).
//
// Hernán, 23/12/2026: «cmo comparto el link de punch list al cliente, para que
// vean los avances y fotos grandes.. ahora solo puedo cpmpratir el pdf».
//
// El enlace del cliente ya existía —uno por proyecto—, pero se copiaba en
// Observaciones → «Para aprobar»: en «Punch list» solo estaba el PDF. Y a quien
// lo abría le aparecían las fotos de avance, con su punch list en otra pestaña
// y las fotos de cada punto en miniatura. Ahora el enlace está al lado del
// PDF, abre en el punch list y las fotos van grandes: cómo estaba y cómo quedó,
// lado a lado.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  VER_EL_PUNCH_LIST, enlaceDelCliente, pideElPunchList, mitadesDelPunto, paraVerEnGrande, sinFotoDice,
} from "../src/modules/observaciones/entrega/punchListDelCliente.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const sinComentarios = texto => texto.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const reglas = leer("../src/modules/observaciones/entrega/punchListDelCliente.js");
const panel = sinComentarios(leer("../src/modules/observaciones/entrega/PanelDeEntrega.jsx"));
const cuadro = sinComentarios(leer("../src/modules/observaciones/EnlaceDelCliente.jsx"));
const pantalla = sinComentarios(leer("../src/modules/observaciones/ModuloObservaciones.jsx"));
const portal = sinComentarios(leer("../src/portal/PortalCliente.jsx"));
const fotosDelPunto = sinComentarios(leer("../src/portal/FotosDelPunto.jsx"));

const ORIGEN = "https://foreman.ejemplo";
const LLAVE = "aB3-dE6_gH9jK2mN5pQ8sT1vW4yZ7cF0";

// ── El enlace ───────────────────────────────────────────────────────────────

test("El enlace del cliente sin marca es el de siempre, letra por letra: el que ya se mandó sigue abriendo igual", () => {
  assert.equal(enlaceDelCliente(ORIGEN, LLAVE), `${ORIGEN}/?cliente=${LLAVE}`);
  assert.equal(enlaceDelCliente(ORIGEN, LLAVE, ""), `${ORIGEN}/?cliente=${LLAVE}`);
});

test("El que se copia desde «Punch list» lleva la misma llave y, además, la marca del punch list", () => {
  const enlace = enlaceDelCliente(ORIGEN, LLAVE, VER_EL_PUNCH_LIST);
  assert.equal(enlace, `${ORIGEN}/?cliente=${LLAVE}&ver=punchlist`);
  const leido = new URL(enlace).searchParams;
  assert.equal(leido.get("cliente"), LLAVE, "la llave no cambia: es el mismo acceso");
  assert.equal(leido.get("ver"), VER_EL_PUNCH_LIST);
});

test("Sin llave no hay enlace: no se arma una dirección a medias", () => {
  assert.equal(enlaceDelCliente(ORIGEN, null, VER_EL_PUNCH_LIST), "");
  assert.equal(enlaceDelCliente(ORIGEN, "", VER_EL_PUNCH_LIST), "");
  assert.equal(enlaceDelCliente(ORIGEN, undefined), "");
});

test("La página del cliente sabe si se pidió el punch list por lo que viene después del «?»", () => {
  assert.equal(pideElPunchList(`?cliente=${LLAVE}&ver=punchlist`), true);
  assert.equal(pideElPunchList(new URL(enlaceDelCliente(ORIGEN, LLAVE, VER_EL_PUNCH_LIST)).search), true, "lo que arma el enlace es lo que lee la página");
  assert.equal(pideElPunchList(`?cliente=${LLAVE}`), false, "el enlace de siempre abre donde abría");
  assert.equal(pideElPunchList(`?cliente=${LLAVE}&ver=otra-cosa`), false);
  assert.equal(pideElPunchList(""), false);
  assert.equal(pideElPunchList(undefined), false);
  assert.equal(pideElPunchList(null), false);
});

// ── Las fotos ───────────────────────────────────────────────────────────────

const fotos = [
  { id: 1, momento: "problema", url: "https://fotos.ejemplo/1.jpg" },
  { id: 2, momento: "solucion", url: "https://fotos.ejemplo/2.jpg" },
  { id: 3, momento: "problema", url: "https://fotos.ejemplo/3.jpg" },
  { id: 4, momento: "solucion", url: null },
  { id: 5, momento: null, url: "https://fotos.ejemplo/5.jpg" },
];

test("Las fotos de un punto van en dos mitades, con las palabras de la ficha: «Cómo estaba» y «Cómo quedó»", () => {
  const [estaba, quedo] = mitadesDelPunto(fotos);
  assert.equal(estaba.dice, "Cómo estaba");
  assert.equal(quedo.dice, "Cómo quedó");
  assert.deepEqual(estaba.fotos.map(f => f.id), [1, 3, 5], "todo lo que no es de la solución es de cómo estaba, en su orden");
  assert.deepEqual(quedo.fotos.map(f => f.id), [2]);
});

test("La foto que no trae enlace no se dibuja: una miniatura rota hace dudar de todo lo demás", () => {
  const todas = mitadesDelPunto(fotos).flatMap(m => m.fotos);
  assert.equal(todas.some(f => f.id === 4), false);
  assert.equal(todas.every(f => f.url), true);
});

test("Siempre son las dos mitades, aunque una esté vacía o no haya ninguna foto", () => {
  assert.deepEqual(mitadesDelPunto([]).map(m => [m.dice, m.fotos.length]), [["Cómo estaba", 0], ["Cómo quedó", 0]]);
  assert.deepEqual(mitadesDelPunto(undefined).map(m => m.fotos.length), [0, 0]);
  assert.deepEqual(mitadesDelPunto(null).map(m => m.fotos.length), [0, 0]);
  assert.deepEqual(mitadesDelPunto([fotos[0]]).map(m => m.fotos.length), [1, 0]);
});

test("En grande se pasan en orden: primero cómo estaba y después cómo quedó, cada una con su nombre y su punto", () => {
  const fila = paraVerEnGrande(fotos, "3. Gotea la llave del lavamanos");
  assert.deepEqual(fila.map(f => f.id), [1, 3, 5, 2]);
  assert.deepEqual(fila.map(f => f.titulo), ["Cómo estaba", "Cómo estaba", "Cómo estaba", "Cómo quedó"]);
  assert.equal(fila.every(f => f.descripcion === "3. Gotea la llave del lavamanos"), true);
  assert.equal(fila.every(f => f.url), true);
  assert.deepEqual(paraVerEnGrande([], "x"), []);
});

test("La mitad sin foto lo dice; y en un punto que no se terminó, «Cómo quedó» dice que todavía no hay", () => {
  assert.equal(sinFotoDice("solucion", "abierta"), "Todavía sin foto");
  assert.equal(sinFotoDice("solucion", "ejecutando"), "Todavía sin foto");
  assert.equal(sinFotoDice("solucion", "terminada"), "Sin foto");
  assert.equal(sinFotoDice("solucion", "cerrada"), "Sin foto");
  assert.equal(sinFotoDice("solucion", "cancelada"), "Sin foto", "una cancelada no va a tener foto de cómo quedó");
  assert.equal(sinFotoDice("problema", "abierta"), "Sin foto");
  assert.equal(sinFotoDice("problema", "cerrada"), "Sin foto");
});

// ── Dónde está, en la pantalla del equipo ───────────────────────────────────

test("En «Punch list», al lado del PDF, hay un botón «Enlace del cliente», y lo tiene quien edita el proyecto", () => {
  const fila = panel.slice(panel.indexOf("PDF de la lista</Button>"), panel.indexOf("Mandar a los responsables</Button>"));
  assert.match(fila, /\{editable && \(\s*<Button variant="outline" size="sm" className="enlace-del-cliente-boton" aria-expanded=\{conElEnlace\} onClick=\{\(\) => setConElEnlace\(v => !v\)\}><Link2 size=\{12\} \/> Enlace del cliente<\/Button>\s*\)\}/);
});

test("El botón abre el mismo cuadro de Observaciones, con la marca del punch list", () => {
  assert.match(panel, /import EnlaceDelCliente from "\.\.\/EnlaceDelCliente";/);
  assert.match(panel, /\{editable && conElEnlace && \(\s*<div className="enlace-del-cliente-en-punch-list"[^>]*>\s*<EnlaceDelCliente lead=\{lead\} ver=\{VER_EL_PUNCH_LIST\} \/>/);
});

test("Ahí mismo se dice qué ve el cliente con ese enlace: su punch list y también lo demás del proyecto", () => {
  const cuerpo = panel.slice(panel.indexOf('className="enlace-del-cliente-en-punch-list"'));
  assert.match(cuerpo, /le abre en su punch list/);
  assert.match(cuerpo, /Es el enlace del proyecto: con él ve también lo demás que se le muestra/);
  assert.match(cuerpo, /Un punto con «La ve el cliente» apagado no le aparece\./);
});

test("El cuadro arma su enlace con la regla, y sin marca queda como estaba", () => {
  assert.match(cuadro, /export default function EnlaceDelCliente\(\{ lead, onCambio, ver = "" \}\)/);
  assert.match(cuadro, /const url = enlaceDelCliente\(window\.location\.origin, token, ver\);/);
  assert.doesNotMatch(cuadro, /\?cliente=\$\{token\}/, "la dirección no se arma en dos lugares");
});

test("En Observaciones → «Para aprobar» el enlace sigue sin marca: abre donde abría", () => {
  assert.match(pantalla, /\{editable && <EnlaceDelCliente lead=\{lead\} onCambio=\{\(\) => \{\}\} \/>\}/);
  assert.doesNotMatch(pantalla, /VER_EL_PUNCH_LIST/);
});

// ── Lo que ve el cliente ────────────────────────────────────────────────────

test("Con la marca, la página del cliente abre en la pestaña donde está su punch list, si tiene alguno con algo para ver", () => {
  assert.match(portal, /const alPunchList = pideElPunchList\(window\.location\.search\)\s*&& recorridas\.some\(r => esEntrega\(r\) && observaciones\.some\(o => o\.recorrida_id === r\.id\)\);/);
  assert.match(portal, /const porDefecto = alPunchList \? "recorridas" : enObra \? "avance" :/);
});

test("Y lo deja parado en su lista una sola vez, al llegar: después de contestar no se lo mueve", () => {
  assert.match(portal, /const llevado = useRef\(false\);/);
  assert.match(portal, /if \(llevado\.current \|\| !info \|\| !pideElPunchList\(window\.location\.search\)\) return;\s*llevado\.current = true;/);
  assert.match(portal, /document\.querySelector\('\.de-una-recorrida\[data-entrega="si"\]'\)/);
  assert.match(portal, /className="de-una-recorrida" data-entrega=\{entrega \? "si" : undefined\}/);
});

test("Las fotos de un punto del punch list van grandes y lado a lado; las de una visita, como estaban", () => {
  assert.match(portal, /\{esPunto && <FotosDelPunto fotos=\{o\.fotos\} estado=\{estado\} punto=\{[^\n]+\} onFoto=\{onFoto\} \/>\}/);
  assert.match(portal, /\{!esPunto && \(antes\.length > 0 \|\| despues\.length > 0\) && \(/);
  assert.match(portal, /<Observacion key=\{o\.id\} o=\{o\} esPunto=\{!!entrega\} enviando=\{enviando === o\.id\}\s*onFoto=\{\(fotos, indice\) => setGaleria\(\{ fotos, indice \}\)\}/);
});

test("Lado a lado son dos columnas iguales, con el cuadro de la primera foto de cada lado a todo el ancho de su columna", () => {
  assert.match(fotosDelPunto, /className="fotos-del-punto" style=\{\{ display: "grid", gridTemplateColumns: "minmax\(0, 1fr\) minmax\(0, 1fr\)"/);
  // El cuadro sigue siendo de 4 a 3; desde el 25/12/2026 la foto entra ENTERA en él, sin recortarse (punchListFotosEnteras.test.mjs).
  assert.match(fotosDelPunto, /className="foto-grande"[\s\S]*?width: "100%", aspectRatio: "4 \/ 3", \.\.\.FOTO_ENTERA/);
  assert.match(fotosDelPunto, /\{m\.dice\.toUpperCase\(\)\}/);
});

test("Tocar una foto la abre en grande en la misma página, sin mandar al cliente a otra pestaña", () => {
  assert.match(fotosDelPunto, /const abrir = f => onFoto\?\.\(todas, Math\.max\(0, todas\.findIndex\(x => x\.id === f\.id\)\)\);/);
  assert.match(fotosDelPunto, /onClick=\{\(\) => abrir\(m\.fotos\[0\]\)\}/);
  assert.match(fotosDelPunto, /onClick=\{\(\) => abrir\(f\)\}/);
  assert.doesNotMatch(fotosDelPunto, /target="_blank"/);
});

test("Un punto sin ninguna foto no dibuja el cuadro de fotos", () => {
  assert.match(fotosDelPunto, /if \(!mitades\.some\(m => m\.fotos\.length\)\) return null;/);
});

test("Las reglas solo traen las dos mitades de la ficha: las palabras no se escriben dos veces", () => {
  const traidos = [...reglas.matchAll(/^import .* from "([^"]+)";$/gm)].map(m => m[1]);
  assert.deepEqual(traidos, ["./fotosPegadas.js"]);
  assert.doesNotMatch(sinComentarios(reglas), /"Cómo estaba"|"Cómo quedó"/);
});
