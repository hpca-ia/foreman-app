// El punch list: EL BUSCADOR DE ACTIVIDADES, POR NOMBRE (CDE).
//
// Hernán, 23/12/2026: «ponme un buscador de las actividades del punch list...
// por nombre».
//
// Se escribe una parte del nombre y la lista queda con las actividades que lo
// tienen. Se busca en la lista ENTERA: la pantalla abre mirando «Lo que
// falta», y lo que se busca puede estar cerrado o cancelado. Si el buscador
// dijera «no hay» de una actividad que está, nadie lo volvería a usar.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { palabrasBuscadas, seBusca, tieneEseNombre, alBuscar, encontradasDice } from "../src/modules/observaciones/entrega/buscarActividades.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const sinComentarios = texto => texto.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const reglas = leer("../src/modules/observaciones/entrega/buscarActividades.js");
const modulo = leer("../src/modules/observaciones/ModuloObservaciones.jsx");

const llave = { id: 3, titulo: "Gotea la llave del lavamanos del baño de visitas", ubicacion: "Baño de visitas" };
const griferia = { id: 10, titulo: "Cambiar la grifería de la cocina por la del catálogo nuevo", estado: "anulada" };
const manija = { id: 12, titulo: "Manija floja en el mueble bajo de la cocina", ubicacion: "Cocina", responsable_externo: "Carpintería Suárez" };
const sinNombre = { id: 20, titulo: null };

// ── Qué se compara ───────────────────────────────────────────────────────────

test("Se busca por una parte del nombre de la actividad, sin mirar las mayúsculas ni las tildes", () => {
  assert.equal(tieneEseNombre(llave, "llave"), true);
  assert.equal(tieneEseNombre(llave, "LLAVE"), true);
  assert.equal(tieneEseNombre(griferia, "griferia"), true, "sin la tilde también la encuentra");
  assert.equal(tieneEseNombre(griferia, "GRIFERÍA"), true);
  assert.equal(tieneEseNombre(llave, "bano"), true, "y sin la eñe");
  assert.equal(tieneEseNombre(llave, "lav"), true, "alcanza con el principio de una palabra");
  assert.equal(tieneEseNombre(llave, "cocina"), false);
});

test("Con varias palabras tienen que estar todas, en cualquier orden y con los espacios que sean", () => {
  assert.equal(tieneEseNombre(griferia, "cocina griferia"), true);
  assert.equal(tieneEseNombre(griferia, "  COCINA    grifería "), true);
  assert.equal(tieneEseNombre(manija, "cocina griferia"), false, "tiene «cocina» y no «grifería»");
  assert.deepEqual(palabrasBuscadas("  COCINA    grifería "), ["cocina", "griferia"]);
});

test("Es por nombre: no mira el lugar, ni el responsable, ni otra cosa de la actividad", () => {
  assert.equal(tieneEseNombre(manija, "Suárez"), false, "el responsable no es el nombre");
  assert.equal(tieneEseNombre({ titulo: "Zócalo suelto", ubicacion: "Pasillo", detalle: "pegar de nuevo", cierre_nota: "pasillo" }, "pasillo"), false);
  assert.match(reglas, /const nombre = llano\(actividad\?\.titulo\);/);
});

test("Sin nada escrito no se busca nada: están todas, también una actividad sin nombre", () => {
  for (const vacio of ["", "   ", null, undefined]) {
    assert.equal(seBusca(vacio), false);
    assert.equal(tieneEseNombre(llave, vacio), true);
    assert.equal(tieneEseNombre(sinNombre, vacio), true);
  }
  assert.equal(seBusca(" a "), true);
  assert.equal(tieneEseNombre(sinNombre, "llave"), false);
  assert.equal(tieneEseNombre(null, "llave"), false);
});

// ── Se busca en la lista entera ──────────────────────────────────────────────

test("Al empezar a escribir se pasa a mirar «Todos», porque lo que se busca puede estar cerrado, y se recuerda lo que se miraba", () => {
  assert.deepEqual(alBuscar({ texto: "", antes: null }, "l", "faltan"), { texto: "l", antes: "faltan", estado: "todos" });
  assert.deepEqual(alBuscar({ texto: "", antes: null }, "l", "abierta"), { texto: "l", antes: "abierta", estado: "todos" });
  // Si ya se miraba «Todos», no hay nada que recordar.
  assert.deepEqual(alBuscar({ texto: "", antes: null }, "l", "todos"), { texto: "l", antes: null, estado: "todos" });
});

test("Mientras se sigue escribiendo no se cambia lo que se mira", () => {
  assert.deepEqual(alBuscar({ texto: "l", antes: "faltan" }, "ll", "todos"), { texto: "ll", antes: "faltan", estado: "todos" });
  // Y si mientras tanto se eligió otro estado, se respeta.
  assert.deepEqual(alBuscar({ texto: "ll", antes: "faltan" }, "lla", "abierta"), { texto: "lla", antes: "faltan", estado: "abierta" });
  // Un espacio de más no es empezar ni terminar de buscar.
  assert.deepEqual(alBuscar({ texto: "", antes: null }, "  ", "faltan"), { texto: "  ", antes: null, estado: "faltan" });
});

test("Al borrar lo escrito vuelve lo que se estaba mirando, salvo que mientras tanto se haya elegido otro estado", () => {
  assert.deepEqual(alBuscar({ texto: "llave", antes: "faltan" }, "", "todos"), { texto: "", antes: null, estado: "faltan" });
  assert.deepEqual(alBuscar({ texto: "llave", antes: "faltan" }, "", "abierta"), { texto: "", antes: null, estado: "abierta" });
  assert.deepEqual(alBuscar({ texto: "llave", antes: null }, "", "todos"), { texto: "", antes: null, estado: "todos" });
});

// ── Lo que dice ──────────────────────────────────────────────────────────────

test("Debajo del buscador se dice cuántas actividades tienen ese nombre", () => {
  assert.equal(encontradasDice({ texto: "llave", aLaVista: 1, conEseNombre: 1 }), "1 actividad con «llave» en el nombre.");
  assert.equal(encontradasDice({ texto: "  cocina   griferia ", aLaVista: 3, conEseNombre: 3 }), "3 actividades con «cocina griferia» en el nombre.");
  assert.equal(encontradasDice({ texto: "xyz", aLaVista: 0, conEseNombre: 0 }), "Ninguna actividad de esta lista tiene «xyz» en el nombre.");
});

test("Si hay más con ese nombre que las que se ven, se dice: no se deja creer que no existen", () => {
  assert.equal(encontradasDice({ texto: "cocina", aLaVista: 1, conEseNombre: 3 }),
    "3 actividades con «cocina» en el nombre. Se ve 1: las demás están en otro estado, o son de otro responsable o de otra categoría.");
  assert.equal(encontradasDice({ texto: "cocina", aLaVista: 2, conEseNombre: 3 }),
    "3 actividades con «cocina» en el nombre. Se ven 2: la otra está en otro estado, o es de otro responsable o de otra categoría.");
  assert.equal(encontradasDice({ texto: "cocina", aLaVista: 0, conEseNombre: 1 }),
    "1 actividad con «cocina» en el nombre. No se ve ninguna: la otra está en otro estado, o es de otro responsable o de otra categoría.");
});

// ── La pantalla ──────────────────────────────────────────────────────────────

test("El buscador está en el punch list, junto a «Matriz · Tarjetas», y dice para qué es", () => {
  const fila = modulo.slice(modulo.indexOf('<div className="como-se-ve"'), modulo.indexOf('className="lo-encontrado"'));
  assert.match(fila, /<span className="buscar-actividad"/);
  assert.match(fila, /aria-label="Buscar una actividad por su nombre" placeholder="Buscar una actividad por su nombre"/);
  assert.match(fila, /value=\{busca\.texto\} onChange=\{e => buscarPorNombre\(e\.target\.value\)\}/);
  // Y se limpia con un toque. Dice «Limpiar» y no «Borrar»: justo arriba está «Borrar la lista», que sí borra.
  assert.match(fila, /\{seBusca\(busca\.texto\) && \(\s+<button type="button" className="limpiar-lo-buscado" aria-label="Limpiar lo buscado" onClick=\{\(\) => buscarPorNombre\(""\)\}/);
  assert.match(fila, />Limpiar<\/button>/);
  assert.doesNotMatch(fila, />Borrar<\/button>/);
  // Esa fila es solo del punch list.
  assert.match(modulo, /\{enPunchList && deLaEntrega\.length > 0 && !deLosPuntos\.sinTablas && \(\s+<div className="como-se-ve"/);
});

test("Lo buscado vale en la matriz y en las tarjetas, y también para las canceladas que se ven con lo que falta", () => {
  assert.match(modulo, /&& esDeLaCategoria\(deLosPuntos\.puntos\[o\.id\], deCategoria\) && tieneEseNombre\(o, busca\.texto\)\s+: verCerradas \|\| ABIERTAS_OBS\.includes\(o\.estado\)\);/);
  const canceladas = modulo.slice(modulo.indexOf("const canceladasTambien = "), modulo.indexOf("const sinPinEnPlanos"));
  assert.match(canceladas, /esDeLaCategoria\(deLosPuntos\.puntos\[o\.id\], deCategoria\) && tieneEseNombre\(o, busca\.texto\)\)/);
  // La matriz y las tarjetas muestran esa misma lista.
  assert.match(modulo, /<TablaParaCompletar observaciones=\{lista\} canceladas=\{canceladasTambien\}/);
  assert.match(modulo, /const loQueSeVe = canceladasTambien\.length \? enOrdenDeNumero\(\[\.\.\.lista, \.\.\.canceladasTambien\]\) : lista;/);
  assert.match(modulo, /\{!\(enPunchList && enTabla\) && loQueSeVe\.map\(o => \{/);
});

test("En «Observaciones», fuera del punch list, no se filtra nada por nombre", () => {
  const seVe = modulo.slice(modulo.indexOf("const seVe = o => (enPunchList"), modulo.indexOf("const lista = (enPunchList ? enOrdenDeNumero(observaciones) : ordenarObservaciones(observaciones))"));
  assert.ok(seVe.length > 100, "se encontró dónde se decide qué se ve");
  const [delPunchList, deObservaciones] = seVe.split(": verCerradas");
  assert.match(delPunchList, /tieneEseNombre/);
  assert.doesNotMatch(deObservaciones, /tieneEseNombre/);
});

test("Al escribir, la pantalla pasa a «Todos» y al borrar vuelve: lo decide la regla, no la pantalla", () => {
  assert.match(modulo, /const \[busca, setBusca\] = useState\(\{ texto: "", antes: null \}\);/);
  assert.match(modulo, /const b = alBuscar\(busca, texto, queEstado\);\s+setBusca\(\{ texto: b\.texto, antes: b\.antes \}\);\s+if \(b\.estado !== queEstado\) setQueEstado\(b\.estado\);/);
});

test("Lo que se cuenta es de la lista que se mira: las que tienen ese nombre, se vean o no", () => {
  assert.match(modulo, /\{enPunchList && entregaSel && seBusca\(busca\.texto\) && \(\s+<div role="status" className="lo-encontrado"/);
  assert.match(modulo, /encontradasDice\(\{ texto: busca\.texto, aLaVista: loQueSeVe\.length, conEseNombre: deLaEntrega\.filter\(o => tieneEseNombre\(o, busca\.texto\)\)\.length \}\)/);
  assert.match(modulo, /seBusca\(busca\.texto\) \? "No se ve ninguna actividad con ese nombre\." : deQuien \?/);
});

test("Un punto nuevo no queda escondido por lo que se estaba buscando: si su nombre no lo tiene, el buscador se limpia", () => {
  const crear = modulo.slice(modulo.indexOf("async function crearElPunto("), modulo.indexOf("const abrirPuntoNuevo = "));
  assert.match(crear, /setObservaciones\(antes => [^\n]+\n(\s+\/\/[^\n]*\n)*\s+if \(!tieneEseNombre\(res\.observacion, busca\.texto\)\) buscarPorNombre\(""\);/);
  // Si el nombre del punto nuevo tiene lo buscado, la lista sigue como estaba.
  assert.equal(tieneEseNombre({ titulo: "Falta el zócalo de la cocina" }, "cocina"), true);
  assert.equal(tieneEseNombre({ titulo: "Zócalo suelto en el pasillo" }, "cocina"), false);
});

test("Tampoco queda escondido el punto al que se llega desde otro lado", () => {
  assert.match(modulo, /if \(enPunchList\) setBusca\(b => \(tieneEseNombre\(o, b\.texto\) \? b : \{ texto: "", antes: null \}\)\);/);
});

test("Lo buscado no queda pegado al entrar a otro proyecto", () => {
  assert.match(modulo, /setSeBorro\(""\); setSeDuplico\(null\); setBusca\(\{ texto: "", antes: null \}\);/);
});

test("Las reglas del buscador no traen nada de otro archivo", () => {
  assert.doesNotMatch(sinComentarios(reglas), /\bimport\b|\brequire\(/);
});
