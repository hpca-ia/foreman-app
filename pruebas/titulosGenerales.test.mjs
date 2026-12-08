// LOS TÍTULOS GENERALES DEL PRESUPUESTO: cambiarles el nombre, crear más,
// agregarles capítulos, pasarles capítulos de otro y quitarlos.
//
// Hernán, 7/12/2026: «esos serían los títulos que pueden variarse o crear más,
// de ahí nacen los capítulos y subcapítulos». Datos inventados.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  tituloLimpio, sinTitulo, nombreCompleto, conTitulo, titulosDe, tituloQueYaEsta,
  cambiarTitulo, capituloNuevoEn, pasarATitulo, cambiarNombre, loQueQuedo, planInverso,
} from "../src/modules/presupuestos/titulos.js";
import { porBloques, tramoDe, bloqueDe } from "../src/modules/presupuestos/estructura.js";

// Dos títulos y, al final, dos capítulos sin título.
const CASA = ["CASA · PRELIMINARES", "CASA · OBRA GRIS", "INSTALACIONES · AGUA", "INSTALACIONES · LUZ", "PISCINA", "JARDINES"];

const lee = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");

test("un título va adelante del nombre del capítulo, y se le saca igual", () => {
  assert.equal(nombreCompleto("CASA", "OBRA GRIS"), "CASA · OBRA GRIS");
  assert.equal(nombreCompleto("", "OBRA GRIS"), "OBRA GRIS");
  assert.equal(nombreCompleto("  CASA   PRINCIPAL ", "  OBRA   GRIS "), "CASA PRINCIPAL · OBRA GRIS");
  assert.equal(sinTitulo("CASA · OBRA GRIS"), "OBRA GRIS");
  assert.equal(sinTitulo("OBRA GRIS"), "OBRA GRIS");
  // Lo que sigue al primer separador es todo del capítulo.
  assert.equal(sinTitulo("CASA · OBRA GRIS · PLANTA BAJA"), "OBRA GRIS · PLANTA BAJA");
  assert.equal(conTitulo("EXTERIORES", "CASA · OBRA GRIS"), "EXTERIORES · OBRA GRIS");
  assert.equal(conTitulo("", "CASA · OBRA GRIS"), "OBRA GRIS");
  assert.equal(conTitulo("EXTERIORES", "PISCINA"), "EXTERIORES · PISCINA");
  // Lo que arma una se lee igual con la que ya usaba el resto del presupuesto.
  assert.equal(bloqueDe(nombreCompleto("CASA", "OBRA GRIS")), "CASA");
});

test("un título no puede llevar el separador adentro: se partiría en dos al leerlo", () => {
  assert.equal(tituloLimpio("OBRA · EXTERIOR"), "OBRA - EXTERIOR");
  assert.equal(tituloLimpio("  OBRA  EXTERIOR  "), "OBRA EXTERIOR");
  assert.equal(tituloLimpio(null), "");
  assert.equal(bloqueDe(nombreCompleto("OBRA · EXTERIOR", "CERCAS")), "OBRA - EXTERIOR");
  assert.equal(sinTitulo(nombreCompleto("OBRA · EXTERIOR", "CERCAS")), "CERCAS");
});

test("los títulos que hay, en su orden; y el que ya existe se reconoce aunque se escriba distinto", () => {
  assert.deepEqual(titulosDe(CASA), ["CASA", "INSTALACIONES", ""]);
  assert.deepEqual(titulosDe(["A", "B"]), [""]);
  assert.equal(tituloQueYaEsta(CASA, "instalaciones"), "INSTALACIONES");
  assert.equal(tituloQueYaEsta(["OBRAS ELÉCTRICAS · A"], "obras electricas"), "OBRAS ELÉCTRICAS");
  assert.equal(tituloQueYaEsta(CASA, "  Exteriores "), "Exteriores");
  // Su propio título sí se puede volver a escribir de otra manera.
  assert.equal(tituloQueYaEsta(CASA, "Instalaciones", "INSTALACIONES"), "Instalaciones");
  assert.equal(tituloQueYaEsta(CASA, ""), "");
});

test("cambiarle el nombre a un título se lo cambia a todos sus capítulos, y nadie se mueve", () => {
  const r = cambiarTitulo(CASA, ["INSTALACIONES · AGUA", "INSTALACIONES · LUZ"], "Instalaciones hidrosanitarias");
  assert.deepEqual(r.renombres, [
    ["INSTALACIONES · AGUA", "Instalaciones hidrosanitarias · AGUA"],
    ["INSTALACIONES · LUZ", "Instalaciones hidrosanitarias · LUZ"],
  ]);
  assert.deepEqual(r.orden, ["CASA · PRELIMINARES", "CASA · OBRA GRIS",
    "Instalaciones hidrosanitarias · AGUA", "Instalaciones hidrosanitarias · LUZ", "PISCINA", "JARDINES"]);
});

test("el mismo nombre, o uno vacío en los que no tenían título, no cambia nada", () => {
  assert.deepEqual(cambiarTitulo(CASA, ["CASA · PRELIMINARES", "CASA · OBRA GRIS"], " CASA ").renombres, []);
  assert.deepEqual(cambiarTitulo(CASA, ["PISCINA", "JARDINES"], "  ").renombres, []);
  assert.deepEqual(cambiarTitulo(CASA, ["PISCINA", "JARDINES"], "").orden, CASA);
});

test("«Otros»: ponerles un título a los capítulos que no tenían", () => {
  const r = cambiarTitulo(CASA, ["PISCINA", "JARDINES"], "Exteriores");
  assert.deepEqual(r.renombres, [["PISCINA", "Exteriores · PISCINA"], ["JARDINES", "Exteriores · JARDINES"]]);
  assert.deepEqual(r.orden.slice(4), ["Exteriores · PISCINA", "Exteriores · JARDINES"]);
  // En un presupuesto sin ningún título, así nace el primero: y ya se agrupa.
  const primero = cambiarTitulo(["A", "B"], ["A", "B"], "Casa");
  assert.deepEqual(primero.orden, ["Casa · A", "Casa · B"]);
  assert.deepEqual(porBloques(primero.orden.map(n => ({ nombre: n, subtotal: 1 }))).map(h => h.nombre), ["Casa"]);
});

test("quitar un título deja sus capítulos, sin título, con los demás que no tienen", () => {
  const r = cambiarTitulo(CASA, ["INSTALACIONES · AGUA", "INSTALACIONES · LUZ"], "");
  assert.deepEqual(r.renombres, [["INSTALACIONES · AGUA", "AGUA"], ["INSTALACIONES · LUZ", "LUZ"]]);
  assert.deepEqual(r.orden, ["CASA · PRELIMINARES", "CASA · OBRA GRIS", "AGUA", "LUZ", "PISCINA", "JARDINES"]);
  // Los sin título estaban ANTES de ese título: los que lo pierden van con ellos.
  const otro = cambiarTitulo(["PISCINA", "CASA · A", "EXT · B"], ["EXT · B"], "");
  assert.deepEqual(otro.orden, ["PISCINA", "B", "CASA · A"]);
});

test("ponerle a un título el nombre de otro los junta en uno solo", () => {
  const r = cambiarTitulo(CASA, ["INSTALACIONES · AGUA", "INSTALACIONES · LUZ"], "casa");
  // Queda escrito como ya estaba el otro, no como se tipeó.
  assert.deepEqual(r.renombres, [["INSTALACIONES · AGUA", "CASA · AGUA"], ["INSTALACIONES · LUZ", "CASA · LUZ"]]);
  assert.deepEqual(r.orden, ["CASA · PRELIMINARES", "CASA · OBRA GRIS", "CASA · AGUA", "CASA · LUZ", "PISCINA", "JARDINES"]);
  assert.deepEqual(titulosDe(r.orden), ["CASA", ""]);
});

test("si al juntar quedarían dos capítulos iguales, no se hace y se dice cuál", () => {
  const lista = ["CASA · OBRA GRIS", "ANEXO · OBRA GRIS", "ANEXO · TECHO"];
  const r = cambiarTitulo(lista, ["ANEXO · OBRA GRIS", "ANEXO · TECHO"], "CASA");
  assert.match(r.error, /Ya hay un capítulo «OBRA GRIS» en «CASA»/);
  assert.equal(r.renombres, undefined);
  // Y al quitar un título, contra los que no tienen.
  const q = cambiarTitulo(["PISCINA", "EXT · PISCINA"], ["EXT · PISCINA"], "");
  assert.match(q.error, /Ya hay un capítulo «PISCINA» sin título/);
});

test("un título partido en dos tramos: se cambia el tramo que se tocó y cada título queda junto", () => {
  const partida = ["INST · AGUA", "PISCINA", "INST · GAS"];
  const r = cambiarTitulo(partida, ["INST · GAS"], "Gas y otros");
  assert.deepEqual(r.renombres, [["INST · GAS", "Gas y otros · GAS"]]);
  assert.deepEqual(r.orden, ["INST · AGUA", "PISCINA", "Gas y otros · GAS"]);
});

test("un capítulo nuevo nace dentro de su título, después del último que tiene", () => {
  const r = capituloNuevoEn(CASA, "CASA", "Acabados");
  assert.equal(r.nuevo, "CASA · Acabados");
  assert.deepEqual(r.orden, ["CASA · PRELIMINARES", "CASA · OBRA GRIS", "CASA · Acabados",
    "INSTALACIONES · AGUA", "INSTALACIONES · LUZ", "PISCINA", "JARDINES"]);
  // El título se reconoce aunque se escriba con minúsculas.
  assert.equal(capituloNuevoEn(CASA, "instalaciones", "Gas").nuevo, "INSTALACIONES · Gas");
  assert.equal(capituloNuevoEn(CASA, "instalaciones", "Gas").orden[4], "INSTALACIONES · Gas");
});

test("sin título, el capítulo nuevo entra con los que no tienen; sin ningún título, al final como siempre", () => {
  const r = capituloNuevoEn(["PISCINA", "CASA · A"], "", "Jardines");
  assert.deepEqual(r.orden, ["PISCINA", "Jardines", "CASA · A"]);
  assert.deepEqual(capituloNuevoEn(["A", "B"], "", "C").orden, ["A", "B", "C"]);
  assert.deepEqual(capituloNuevoEn([], "", "A"), { nuevo: "A", orden: ["A"] });
  // Todos con título y uno sin: va al final.
  assert.deepEqual(capituloNuevoEn(["CASA · A"], "", "Piscina").orden, ["CASA · A", "Piscina"]);
});

test("un título nuevo nace con su primer capítulo, al final del presupuesto", () => {
  const r = capituloNuevoEn(CASA, "Obras exteriores", "Cerramiento");
  assert.equal(r.nuevo, "Obras exteriores · Cerramiento");
  assert.deepEqual(r.orden, [...CASA, "Obras exteriores · Cerramiento"]);
  assert.deepEqual(titulosDe(r.orden), ["CASA", "INSTALACIONES", "", "Obras exteriores"]);
  // El primero de todos, en un presupuesto que no tenía ninguno.
  const primero = capituloNuevoEn(["A", "B"], "Casa", "C");
  assert.deepEqual(primero.orden, ["A", "B", "Casa · C"]);
  assert.deepEqual(porBloques(primero.orden.map(n => ({ nombre: n, subtotal: 1 }))).map(h => h.nombre), ["Otros", "Casa"]);
});

test("un capítulo nuevo sin nombre o repetido no entra, y se dice por qué", () => {
  assert.match(capituloNuevoEn(CASA, "CASA", "   ").error, /Escribí el nombre/);
  assert.match(capituloNuevoEn(CASA, "CASA", "OBRA GRIS").error, /Ya hay un capítulo «OBRA GRIS» en «CASA»/);
  assert.match(capituloNuevoEn(CASA, "", "PISCINA").error, /Ya hay un capítulo «PISCINA» sin título/);
  // El mismo nombre en otro título sí: son capítulos distintos.
  assert.equal(capituloNuevoEn(CASA, "INSTALACIONES", "OBRA GRIS").nuevo, "INSTALACIONES · OBRA GRIS");
});

test("pasar capítulos a otro título: entran después del último que ya tenía, en su orden", () => {
  const r = pasarATitulo(CASA, ["PISCINA", "JARDINES"], "CASA");
  assert.deepEqual(r.renombres, [["PISCINA", "CASA · PISCINA"], ["JARDINES", "CASA · JARDINES"]]);
  assert.deepEqual(r.orden, ["CASA · PRELIMINARES", "CASA · OBRA GRIS", "CASA · PISCINA", "CASA · JARDINES",
    "INSTALACIONES · AGUA", "INSTALACIONES · LUZ"]);
  // De un título a otro, y el orden en que se marcaron no importa: vale el de la lista.
  const otro = pasarATitulo(CASA, ["INSTALACIONES · LUZ", "CASA · OBRA GRIS"], "INSTALACIONES");
  assert.deepEqual(otro.renombres, [["CASA · OBRA GRIS", "INSTALACIONES · OBRA GRIS"]]);
  assert.deepEqual(otro.orden, ["CASA · PRELIMINARES", "INSTALACIONES · AGUA", "INSTALACIONES · LUZ",
    "INSTALACIONES · OBRA GRIS", "PISCINA", "JARDINES"]);
});

test("pasar capítulos a un título nuevo lo crea al final; pasarlos a «sin título» se lo quita", () => {
  const r = pasarATitulo(CASA, ["CASA · OBRA GRIS", "PISCINA"], "Exteriores");
  assert.deepEqual(r.orden, ["CASA · PRELIMINARES", "INSTALACIONES · AGUA", "INSTALACIONES · LUZ", "JARDINES",
    "Exteriores · OBRA GRIS", "Exteriores · PISCINA"]);
  const sin = pasarATitulo(CASA, ["INSTALACIONES · AGUA"], "");
  assert.deepEqual(sin.renombres, [["INSTALACIONES · AGUA", "AGUA"]]);
  assert.deepEqual(sin.orden, ["CASA · PRELIMINARES", "CASA · OBRA GRIS", "INSTALACIONES · LUZ", "PISCINA", "JARDINES", "AGUA"]);
  // El primer título de un presupuesto que no tenía: con los marcados.
  const primero = pasarATitulo(["A", "B", "C"], ["B"], "Casa");
  assert.deepEqual(primero.orden, ["A", "C", "Casa · B"]);
});

test("pasar a su mismo título no cambia nada; y si se repetiría un nombre, no se hace", () => {
  const r = pasarATitulo(CASA, ["CASA · OBRA GRIS"], "casa");
  assert.deepEqual(r, { renombres: [], orden: CASA });
  const lista = ["CASA · TECHO", "ANEXO · TECHO", "PISCINA"];
  assert.match(pasarATitulo(lista, ["ANEXO · TECHO"], "CASA").error, /Ya hay un capítulo «TECHO» en «CASA»/);
  // Dos marcados que quedarían con el mismo nombre.
  assert.match(pasarATitulo(lista, ["CASA · TECHO", "ANEXO · TECHO"], "Cubiertas").error, /Ya hay un capítulo «TECHO» en «Cubiertas»/);
  // Uno ya era de ese título y el otro chocaría con él.
  assert.match(pasarATitulo(lista, ["CASA · TECHO", "ANEXO · TECHO"], "CASA").error, /Ya hay un capítulo «TECHO» en «CASA»/);
});

test("cambiarle el nombre a un capítulo no lo saca de su título", () => {
  const r = cambiarNombre(CASA, "CASA · OBRA GRIS", "  Estructura ");
  assert.deepEqual(r.renombres, [["CASA · OBRA GRIS", "CASA · Estructura"]]);
  assert.deepEqual(r.orden, ["CASA · PRELIMINARES", "CASA · Estructura", ...CASA.slice(2)]);
  assert.deepEqual(cambiarNombre(CASA, "PISCINA", "Piscina y spa").renombres, [["PISCINA", "Piscina y spa"]]);
  // Vacío o igual: queda como estaba.
  assert.deepEqual(cambiarNombre(CASA, "CASA · OBRA GRIS", "").renombres, []);
  assert.deepEqual(cambiarNombre(CASA, "CASA · OBRA GRIS", "OBRA GRIS").renombres, []);
  // Repetido en su título no; el mismo nombre que uno de otro título, sí.
  assert.match(cambiarNombre(CASA, "CASA · OBRA GRIS", "PRELIMINARES").error, /Ya hay un capítulo «PRELIMINARES» en «CASA»/);
  assert.match(cambiarNombre(CASA, "PISCINA", "JARDINES").error, /sin título/);
  assert.equal(cambiarNombre(CASA, "CASA · OBRA GRIS", "AGUA").renombres[0][1], "CASA · AGUA");
});

test("ningún plan repite un nombre ni pierde un capítulo", () => {
  const planes = [
    cambiarTitulo(CASA, ["CASA · PRELIMINARES", "CASA · OBRA GRIS"], "Vivienda"),
    cambiarTitulo(CASA, ["INSTALACIONES · AGUA", "INSTALACIONES · LUZ"], ""),
    cambiarTitulo(CASA, ["PISCINA", "JARDINES"], "INSTALACIONES"),
    pasarATitulo(CASA, ["PISCINA", "CASA · OBRA GRIS"], "Nuevo"),
    pasarATitulo(CASA, ["INSTALACIONES · AGUA", "INSTALACIONES · LUZ"], "CASA"),
    cambiarNombre(CASA, "JARDINES", "Jardinería"),
  ];
  planes.forEach(p => {
    assert.equal(p.error, undefined);
    assert.equal(p.orden.length, CASA.length);
    assert.equal(new Set(p.orden).size, CASA.length);
    const mapa = new Map(p.renombres);
    assert.deepEqual([...p.orden].sort(), CASA.map(n => mapa.get(n) ?? n).sort());
    // Ningún nombre nuevo es el nombre viejo de otro que también cambia: los
    // cambios se pueden guardar de a uno, en cualquier orden, sin pisarse.
    p.renombres.forEach(([, b]) => assert.ok(!mapa.has(b), b));
    // Y cada título queda junto: una sola banda por título.
    const caps = p.orden.map(n => ({ nombre: n, subtotal: 1 }));
    const bandas = caps.filter((c, k) => k === 0 || bloqueDe(caps[k - 1].nombre) !== bloqueDe(c.nombre));
    assert.equal(bandas.length, titulosDe(p.orden).length);
    caps.forEach((c, k) => assert.equal(tramoDe(caps, k).capitulos.length, p.orden.filter(n => bloqueDe(n) === bloqueDe(c.nombre)).length));
  });
});

test("si un cambio se guardó a medias, la lista muestra lo que de verdad quedó", () => {
  const plan = cambiarTitulo(CASA, ["INSTALACIONES · AGUA", "INSTALACIONES · LUZ"], "Redes");
  assert.deepEqual(loQueQuedo(CASA, plan, plan.renombres), plan.orden);
  // Solo se guardó LUZ: AGUA sigue con su título viejo, y cada título junto.
  const medias = loQueQuedo(CASA, plan, [plan.renombres[1]]);
  assert.deepEqual(medias, ["CASA · PRELIMINARES", "CASA · OBRA GRIS", "INSTALACIONES · AGUA", "Redes · LUZ", "PISCINA", "JARDINES"]);
  // No se guardó ninguno: todo como estaba.
  assert.deepEqual(loQueQuedo(CASA, plan, []), CASA);
});

test("deshacer deja los nombres y el orden de antes", () => {
  const plan = pasarATitulo(CASA, ["PISCINA", "JARDINES"], "CASA");
  const vuelta = planInverso(CASA, plan);
  assert.deepEqual(vuelta.renombres, [["CASA · PISCINA", "PISCINA"], ["CASA · JARDINES", "JARDINES"]]);
  assert.deepEqual(vuelta.orden, CASA);
  const mapa = new Map(vuelta.renombres);
  assert.deepEqual(plan.orden.map(n => mapa.get(n) ?? n).sort(), [...CASA].sort());
});

// ── La pantalla ──

test("la pantalla usa estas cuentas y no arma los nombres por su lado", () => {
  const p = lee("../src/modules/ModuloPresupuestos.jsx");
  ["cambiarTitulo", "capituloNuevoEn", "pasarATitulo", "cambiarNombre", "loQueQuedo", "planInverso"]
    .forEach(f => assert.match(p, new RegExp(`\\b${f}\\(`), f));
  assert.match(p, /from "\.\/presupuestos\/titulos"/);
  // El cambio de nombre pasa por un solo lugar, que también pone al día el cronograma.
  assert.match(p, /async function aplicarTitulos\(/);
  assert.match(p, /cronograma_actividades/);
});

test("en pantalla se dice «título», no «hoja»", () => {
  const p = lee("../src/modules/ModuloPresupuestos.jsx");
  assert.doesNotMatch(p, /title="(Subir|Bajar) la hoja entera"/);
  assert.doesNotMatch(p, /de su hoja"/);
  assert.match(p, /className="titulo-general"/);
  assert.match(p, /className="pasar-a-titulo"/);
});
