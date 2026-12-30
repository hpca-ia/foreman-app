// EL EXCEL QUE EXPORTA FOREMAN, LEÍDO POR FOREMAN (Hernán, 29/12/2026: exportó
// un presupuesto, lo modificó y lo volvió a subir con «Actualizar desde Excel»;
// salieron once avisos y todos los rubros como nuevos: «es el mismo presupuesto
// exportado por ti a Excel... es la misma info»).
//
// La hoja de ejemplo de abajo la escribió excelPresupuesto() de verdad, con
// datos inventados: está copiada tal cual salió. El exportador no se puede
// correr acá (dibuja con el navegador), así que al final se vigila en su código
// lo que el lector da por hecho: si cambia uno, cambia el otro.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { esExcelDeForeman, leerExcelDeForeman, filaDelDetalle, descripcionYNota } from "../src/modules/presupuestos/leerExcelDeForeman.js";
import { interpretarPresupuesto } from "../src/modules/controlObra/leerPresupuesto.js";
import {
  renglonesDeLaLectura, compararConElPresupuesto, eleccionesDeEntrada, planDeLaVersion, efectoEnPlata, conLosCapitulosDelPresupuesto,
  dichoDeLoQueEntro, capitulosQueNoEstan,
} from "../src/modules/presupuestos/versionesDelExcel.js";

const codigoDe = r => readFileSync(new URL(r, import.meta.url), "utf8");
const copia = x => JSON.parse(JSON.stringify(x));
const r2 = v => Math.round(v * 100) / 100;

// Con resumen arriba, dos hojas del Excel original y capítulos sin hoja, un
// subcapítulo, extras, rubros que no cotizan (uno sin unidad), notas, una parte
// en efectivo, un capítulo con «total» en el nombre y un capítulo opcional.
const HOJA = [
  ["", "", "Estudio inventado"],
  ["", "", "Quito"],
  ["Presupuesto"],
  ["Quito, 29 de diciembre de 2026"],
  ["Proyecto:  Oficinas de prueba v1"],
  ["Cliente:  Cliente inventado"],
  ["Versión:  1"],
  ["RESUMEN GENERAL"],
  ["N°", "Capítulo", "", "Presupuesto", "Extras", "Total"],
  ["", "TORRE A", "", 4942.12, 1290, 6232.12],
  ["1", "TRABAJOS PRELIMINARES", "", 529, "", 529],
  ["2", "ACABADOS (NO SUMAN AL TOTAL DE LA OFERTA)", "", 4413.12, 1290, 5703.12],
  ["", "TORRE B", "", 2205.2, "", 2205.2],
  ["3", "INSTALACIONES ELÉCTRICAS", "", 2205.2, "", 2205.2],
  ["", "OTROS", "", 450, "", 450],
  ["4", "JARDÍN", "", 450, "", 450],
  ["", "TOTAL", "", 7597.32, 1290, 8887.32],
  ["N°", "Descripción", "Unidad", "Cantidad", "P. unitario", "Total"],
  ["TORRE A"],
  ["1", "TRABAJOS PRELIMINARES", "", "", "", 529],
  ["1.1", "Replanteo y nivelación", "m²", 245, 0.8, 196],
  ["1.2", "Desmontaje de mamparas", "glb", 1, "", "NO COTIZA"],
  ["1.3", "Planos de cierre de obra", "", 1, "", "NO COTIZA"],
  ["1.4", "Limpieza permanente\n⚠ Incluye el desalojo", "semana", 6, 55.5, 333],
  ["2", "ACABADOS (NO SUMAN AL TOTAL DE LA OFERTA)", "", "", "", 4413.12],
  ["2.1", "Piso de vinil en rollo (en efectivo)", "m²", 120, 18, 2160],
  ["2.2", "Piso de vinil en rollo", "m²", 14, 18, 252],
  ["2.3", "Pinturas", "", "", "", 2001.12],
  ["2.3.1", "Pintura de caucho, dos manos", "m²", 310.25, 4.35, 1349.59],
  ["2.3.2", "Empaste interior", "m²", 310.25, 2.1, 651.53],
  ["", "EXTRAS", "", "", "", 1290],
  ["2.4", "Papel tapiz en gerencia", "m²", 22, 31, 682],
  ["2.5", "Microcemento en recepción\n⚠ Pedido en obra", "m²", 9.5, 64, 608],
  ["", "SUBTOTAL TORRE A", "", "", "", 6232.12],
  ["TORRE B"],
  ["3", "INSTALACIONES ELÉCTRICAS", "", "", "", 2205.2],
  ["3.1", "Punto de tomacorriente doble (40 % en efectivo)", "u", 48, 27.4, 1315.2],
  ["3.2", "Tablero de distribución", "u", 1, 890, 890],
  ["", "SUBTOTAL TORRE B", "", "", "", 2205.2],
  ["OTROS"],
  ["4", "JARDÍN", "", "", "", 450],
  ["4.1", "Césped en rollo", "m²", 60, 7.5, 450],
  ["", "SUBTOTAL OTROS", "", "", "", 450],
  ["RUBROS QUE NO SE COTIZAN"],
  ["Capítulo", "Rubro", "Por qué no se cotiza"],
  ["TORRE A · TRABAJOS PRELIMINARES", "Desmontaje de mamparas", "incluido en otro rubro"],
  ["TORRE A · TRABAJOS PRELIMINARES", "Planos de cierre de obra", "Lo entrega la oficina"],
  ["", "", "TORRE A", "", "", 6232.12],
  ["", "", "TORRE B", "", "", 2205.2],
  ["", "", "Otros", "", "", 450],
  ["", "", "Presupuesto", "", "", 7597.32],
  ["", "", "Extras", "", "", 1290],
  ["", "", "Subtotal", "", "", 8887.32],
  ["", "", "Dirección técnica (8 %)", "", "", 710.99],
  ["", "", "Con factura", "", "", 6912.23],
  ["", "", "IVA (15 %) de lo facturado", "", "", 1036.83],
  ["", "", "Total con factura", "", "", 7949.06],
  ["", "", "Total en efectivo, sin IVA", "", "", 2686.08],
  ["", "", "GRAN TOTAL", "", "", 10635.14],
  ["FORMA DE PAGO POR CAPÍTULO"],
  ["Capítulo", "", "Rubros en efectivo", "% del resto", "En efectivo", "Con factura"],
  ["TORRE A · Acabados (no suman al total de la oferta)", "", 2160, "", 2160, 3543.12],
  ["TORRE B · Instalaciones eléctricas", "", 526.08, "", 526.08, 1679.12],
  ["La parte en efectivo es referencial. Lo pagado en efectivo y lo pagado contra factura se liquidan en el control de obra."],
  ["EXTRAS OPCIONALES · no incluidos en el total del presupuesto"],
  ["5", "PUERTA AUTOMÁTICA", "", "", "", 4100],
  ["5.1", "Puerta corrediza automática", "u", 1, 4100, 4100],
  ["5.2", "Sensor de presencia", "u", 2, "", "NO COTIZA"],
  ["", "", "Subtotal de opcionales", "", "", 4100],
  ["", "", "Dirección técnica (8 %)", "", "", 328],
  ["", "", "IVA (15 %)", "", "", 664.2],
  ["", "", "TOTAL DE OPCIONALES", "", "", 5092.2],
  ["", "", "No está sumado en el total del presupuesto."],
  ["NOTAS Y CONDICIONES"],
  ["1.", "Validez: 15 días"],
  ["", "Arq. De Prueba", "", "Aceptación del cliente"],
  ["", "Dirección", "", "Cliente inventado"],
  ["", "Estudio inventado", "", "Fecha:"],
];
const fila = (filas, empieza) => filas.findIndex(f => String(f[1] ?? "").startsWith(empieza));

// El presupuesto del que salió esa hoja.
let sig = 1;
const rubro = (capitulo, descripcion, unidad, cantidad, precio, mas = {}) => ({ id: sig++, capitulo, descripcion, unidad, cantidad, precio_unitario: precio, total: r2(cantidad * precio), orden: sig, fuente_id: null, ...mas });
const A = "TORRE A · Trabajos preliminares", B = "TORRE A · Acabados (no suman al total de la oferta)", C = "TORRE B · Instalaciones eléctricas";
const ITEMS = [
  rubro(A, "Replanteo y nivelación", "m2", 245, 0.8),
  rubro(A, "Desmontaje de mamparas", "glb", 1, 0, { nota: "NO COTIZA: incluido en otro rubro" }),
  rubro(A, "Planos de cierre de obra", "", 1, 0, { nota: "No cotiza. Lo entrega la oficina" }),
  rubro(A, "Limpieza permanente", "semana", 6, 55.5, { nota: "Incluye el desalojo" }),
  rubro(B, "Pintura de caucho, dos manos", "m2", 310.25, 4.35, { subcapitulo: "Pinturas" }),
  rubro(B, "Empaste interior", "m2", 310.25, 2.1, { subcapitulo: "Pinturas" }),
  rubro(B, "Piso de vinil en rollo", "m2", 120, 18, { en_efectivo: true }),
  rubro(B, "Piso de vinil en rollo", "m2", 14, 18),
  rubro(B, "Papel tapiz en gerencia", "m2", 22, 31, { extra: true }),
  rubro(B, "Microcemento en recepción", "m2", 9.5, 64, { extra: true, nota: "Pedido en obra" }),
  rubro(C, "Punto de tomacorriente doble", "u", 48, 27.4, { efectivo_pct: 40 }),
  rubro(C, "Tablero de distribución", "u", 1, 890),
  rubro("Jardín", "Césped en rollo", "m2", 60, 7.5),
  rubro("Puerta automática", "Puerta corrediza automática", "u", 1, 4100),
  rubro("Puerta automática", "Sensor de presencia", "u", 2, 0, { nota: "NO COTIZA" }),
];
const CAPITULOS = [A, B, C, "Jardín", "Puerta automática"].map((nombre, k) => ({ nombre, orden: k + 1, ...(nombre === "Puerta automática" ? { opcional: true } : {}) }));

/** Lee la hoja y la compara con el presupuesto, como lo hace la pantalla. */
function comparar(filas, { items = ITEMS, capitulos = CAPITULOS } = {}) {
  const r = leerExcelDeForeman(filas);
  const lineas = conLosCapitulosDelPresupuesto(renglonesDeLaLectura(r, { hojas: ["Detallado"] }), capitulos.map(c => c.nombre));
  const comp = compararConElPresupuesto({ items, fuenteId: null, lineas, trae: "final", deForeman: true, conOpcionales: r.conOpcionales, capitulos });
  return { r, lineas, comp, tipos: comp.filas.reduce((t, f) => ({ ...t, [f.tipo]: (t[f.tipo] || 0) + 1 }), {}) };
}

test("reconoce la hoja que exportó FOREMAN, y no la de otro", () => {
  assert.equal(filaDelDetalle(HOJA), 17);
  assert.equal(esExcelDeForeman(HOJA), true);
  // Los seis títulos solos no alcanzan: cualquier planilla puede llamar así a sus columnas.
  assert.equal(esExcelDeForeman([["N°", "Descripción", "Unidad", "Cantidad", "P. unitario", "Total"], ["1", "Algo", "u", 2, 5, 10], ["", "TOTAL", "", "", "", 10]]), false);
  assert.equal(esExcelDeForeman([["RUBRO", "DESCRIPCION", "UNIDAD", "CANTIDAD", "P.UNITARIO", "TOTAL"], [1, "Algo", "u", 2, 5, 10]]), false);
  assert.equal(esExcelDeForeman([]), false);
});

test("lee cada renglón como lo escribió el exportador: sin avisos", () => {
  const r = leerExcelDeForeman(HOJA);
  assert.equal(r.deForeman, true);
  assert.deepEqual(r.advertencias, []);
  assert.deepEqual(r.notas, []);
  assert.equal(r.rubros.length, 15);
  // Los capítulos, con su hoja delante; los que no tienen hoja, sin «OTROS».
  assert.deepEqual(r.capitulos.map(c => c.nombre), [
    "TORRE A · TRABAJOS PRELIMINARES", "TORRE A · ACABADOS (NO SUMAN AL TOTAL DE LA OFERTA)", "TORRE B · INSTALACIONES ELÉCTRICAS", "JARDÍN", "PUERTA AUTOMÁTICA"]);
  assert.deepEqual(r.capitulos.map(c => c.rubros), [4, 6, 2, 1, 2]);
  // Lo que suma el Excel es lo que suman los rubros; los opcionales, aparte.
  assert.equal(r.subtotalExcel, 8887.32);
  assert.equal(r.sumaRubros, 8887.32);
  assert.equal(r.conOpcionales, true);
  assert.deepEqual(r.rubros.filter(x => x.opcional).map(x => x.descripcion), ["Puerta corrediza automática", "Sensor de presencia"]);
});

test("el rubro que NO COTIZA y no tiene unidad es un rubro, no un título", () => {
  const r = leerExcelDeForeman(HOJA);
  const planos = r.rubros.find(x => x.descripcion === "Planos de cierre de obra");
  assert.equal(planos.capitulo, "TORRE A · TRABAJOS PRELIMINARES");
  assert.equal(planos.noCotiza, true);
  assert.equal(planos.unidad, "");
  // Y no quedó delante del nombre de ningún capítulo.
  assert.equal(r.capitulos.some(c => /planos/i.test(c.nombre)), false);
  assert.equal(r.rubros.filter(x => x.noCotiza).length, 3);
  // El lector de siempre, con el mismo Excel, es el que se confundía: por eso hay uno aparte.
  const viejo = interpretarPresupuesto(HOJA, { fila_encabezado: 17, col_item: 0, col_descripcion: 1, col_unidad: 2, col_cantidad: 3, col_precio: 4, col_total: 5, col_capitulo: null }, { conPendientes: true, respetarMapa: true });
  assert.ok(viejo.advertencias.filter(a => a.nivel === "error").length > 0);
});

test("los extras, el subcapítulo, la nota y la marca del efectivo", () => {
  const r = leerExcelDeForeman(HOJA);
  const de = d => r.rubros.filter(x => x.descripcion === d);
  assert.deepEqual(r.rubros.filter(x => x.extra).map(x => x.descripcion), ["Papel tapiz en gerencia", "Microcemento en recepción"]);
  assert.equal(de("Microcemento en recepción")[0].nota, "Pedido en obra");
  assert.equal(de("Limpieza permanente")[0].nota, "Incluye el desalojo");
  assert.equal(de("Pintura de caucho, dos manos")[0].subcapitulo, "Pinturas");
  assert.equal(de("Pintura de caucho, dos manos")[0].capitulo, "TORRE A · ACABADOS (NO SUMAN AL TOTAL DE LA OFERTA)");
  // «(en efectivo)» y «(40 % en efectivo)» los pega el exportador: no son del nombre.
  assert.equal(de("Piso de vinil en rollo").length, 2);
  assert.equal(de("Punto de tomacorriente doble").length, 1);
  assert.deepEqual(descripcionYNota("Zócalo (en efectivo)\n⚠ Va con remate"), { descripcion: "Zócalo", nota: "Va con remate" });
  assert.deepEqual(descripcionYNota("Zócalo (12,5 % en efectivo)"), { descripcion: "Zócalo", nota: "" });
  assert.deepEqual(descripcionYNota("Tubo (PVC)"), { descripcion: "Tubo (PVC)", nota: "" });
});

test("un capítulo con «total» en el nombre no es el TOTAL, y el que tiene extras suma bien", () => {
  const r = leerExcelDeForeman(HOJA);
  const acabados = r.capitulos[1];
  assert.equal(acabados.declarado, 4413.12);
  assert.equal(r2(acabados.suma), 4413.12);
  assert.equal(r2(acabados.sumaExtras), 1290);
  assert.equal(r.totalExcel, null);          // el pie dice «GRAN TOTAL», con IVA: no se compara con los rubros
});

test("recién exportado: todo igual al presupuesto, nada nuevo", () => {
  const { tipos, comp, lineas } = comparar(HOJA);
  assert.deepEqual(tipos, { igual: 15 });
  assert.equal(comp.sinTocar, 0);
  // Los capítulos vuelven con el nombre del presupuesto, no en mayúsculas.
  assert.deepEqual([...new Set(lineas.map(l => l.capitulo))], CAPITULOS.map(c => c.nombre));
});

test("si no se exportaron los opcionales, sus rubros no «faltan»", () => {
  const sinOpcionales = HOJA.slice(0, 64).concat(HOJA.slice(73));
  const { r, tipos, comp } = comparar(sinOpcionales);
  assert.equal(r.conOpcionales, false);
  assert.equal(r.rubros.length, 13);
  assert.deepEqual(tipos, { igual: 13 });
  assert.equal(comp.sinTocar, 2);
});

test("la copia modificada: lo que cambió, lo que entra y lo que ya no está", () => {
  const filas = copia(HOJA);
  filas[fila(filas, "Replanteo")][3] = 300; filas[fila(filas, "Replanteo")][5] = 240;      // cambia la cantidad
  filas[fila(filas, "Tablero")][4] = 950; filas[fila(filas, "Tablero")][5] = 950;          // cambia el precio
  filas[fila(filas, "Planos de cierre")][2] = "u";                                        // le pone la unidad que faltaba
  filas[fila(filas, "Césped")][4] = "";                                                   // le borra el precio
  filas.splice(fila(filas, "Empaste"), 1);                                                // borra un renglón
  filas.splice(fila(filas, "Microcemento"), 0, ["", "Zócalo de vinil", "ml", 40, 6.5, 260]); // agrega uno, entre los extras
  const { r, comp, tipos } = comparar(filas);
  assert.deepEqual(tipos, { igual: 10, cambia: 4, nuevo: 1, falta: 1 });
  assert.deepEqual(r.advertencias, []);
  // Las sumas del Excel quedaron viejas: se dice, y no frena nada.
  assert.equal(r.notas.length, 1);
  assert.match(r.notas[0].texto, /FOREMAN suma los rubros/);

  const de = d => comp.filas.find(f => (f.linea?.descripcion || f.item?.descripcion || "").startsWith(d));
  // Es lo que se cambió en el Excel, no un choque entre dos fuentes.
  assert.equal(comp.filas.some(f => (f.campos || []).some(c => c.choque)), false);
  assert.deepEqual(de("Replanteo").campos.map(c => [c.campo, c.foreman, c.excel]), [["cantidad", 245, 300]]);
  assert.deepEqual(de("Tablero").campos.map(c => [c.campo, c.foreman, c.excel]), [["precio", 890, 950]]);
  // El que no cotiza no compara el precio: su celda sale vacía a propósito.
  assert.deepEqual(de("Planos de cierre").campos.map(c => c.campo), ["unidad"]);
  // Un precio borrado en un rubro normal sí es un cambio: queda en cero.
  assert.deepEqual(de("Césped").campos.map(c => [c.campo, c.foreman, c.excel]), [["precio", 7.5, 0]]);
  assert.equal(de("Zócalo").tipo, "nuevo");
  assert.equal(de("Zócalo").linea.extra, true);
  assert.equal(de("Zócalo").linea.capitulo, B);
  assert.equal(de("Empaste").tipo, "falta");

  // De entrada: lo que cambia y lo que entra, marcado; lo que falta, no.
  const elecciones = eleccionesDeEntrada(comp.filas);
  assert.equal(elecciones[comp.filas.indexOf(de("Empaste"))].si, false);
  assert.equal(elecciones[comp.filas.indexOf(de("Zócalo"))].si, true);
  const plan = planDeLaVersion({ filas: comp.filas, elecciones, trae: "final", sinLigar: true });
  assert.deepEqual(plan.quitar, []);
  assert.equal(plan.entran.length, 1);
  assert.equal(plan.resumen.faltan, 1);
  // NADA SE LIGA al archivo: ni los iguales, ni los que cambian, ni el nuevo.
  assert.equal(plan.actualizar.length, 4);
  assert.equal([...plan.actualizar.map(u => u.campos), ...plan.entran.map(x => x.campos)].some(c => Object.keys(c).some(k => k.startsWith("fuente_"))), false);
  assert.deepEqual(plan.actualizar.find(u => u.id === ITEMS[0].id).campos, { cantidad: 300, precio_unitario: 0.8, total: 240 });
  assert.deepEqual(plan.actualizar.find(u => u.id === ITEMS.find(i => i.descripcion.startsWith("Planos")).id).campos, { unidad: "u" });
  // Lo que se desmarca no escribe nada en ese rubro.
  const sinElTablero = elecciones.map((e, i) => (comp.filas[i] === de("Tablero") ? { ...e, si: false } : e));
  assert.equal(planDeLaVersion({ filas: comp.filas, elecciones: sinElTablero, trae: "final", sinLigar: true }).actualizar.length, 3);

  // Marcado para quitar: sale, y la plata lo dice.
  const k = comp.filas.indexOf(de("Empaste"));
  const marcadas = elecciones.map((e, i) => (i === k ? { ...e, si: true } : e));
  assert.deepEqual(planDeLaVersion({ filas: comp.filas, elecciones: marcadas, trae: "final", sinLigar: true }).quitar, [ITEMS.find(i => i.descripcion === "Empaste interior").id]);
  assert.equal(r2(efectoEnPlata(comp.filas, elecciones, "final").mueve - efectoEnPlata(comp.filas, marcadas, "final").mueve), 651.53);
});

test("el total escrito a mano que no es cantidad × precio se avisa, sin frenar", () => {
  const filas = copia(HOJA);
  filas[fila(filas, "Tablero")][5] = 1200;
  const r = leerExcelDeForeman(filas);
  assert.deepEqual(r.advertencias, []);
  assert.match(r.notas[0].texto, /En 1 renglón el total escrito en el Excel no es cantidad × precio/);
  assert.equal(r.rubros.find(x => x.descripcion === "Tablero de distribución").total, 890);
});

test("se compara con todos los rubros, vengan del Excel que vengan, y lo ya ligado no confunde", () => {
  // El presupuesto nació de un Excel ajeno: sus rubros están ligados a él, con
  // lo que ese Excel decía entonces. El de FOREMAN se compara con lo de ahora.
  const ligados = ITEMS.map(i => ({ ...i, fuente_id: 3, fuente_llave: "otra cosa|1", fuente_valores: { cantidad: 1, precio: 1, unidad: "glb" } }));
  assert.deepEqual(comparar(HOJA, { items: ligados }).tipos, { igual: 15 });
  // Un rubro renombrado en FOREMAN después de exportar: no está en el Excel
  // (sin marcar) y el del Excel es nuevo. Nunca «ya no viene», que viene marcado.
  const renombrado = ligados.map(i => (i.descripcion === "Césped en rollo" ? { ...i, descripcion: "Césped natural en rollo" } : i));
  const { tipos, comp } = comparar(HOJA, { items: renombrado });
  assert.deepEqual(tipos, { igual: 14, nuevo: 1, falta: 1 });
  assert.equal(comp.filas.some(f => f.tipo === "quitado"), false);
});

test("el rubro nuevo dentro de un subcapítulo entra en ese subcapítulo", () => {
  const filas = copia(HOJA);
  filas.splice(fila(filas, "Empaste") + 1, 0, ["", "Sellador acrílico", "m2", 310.25, 1.2, 372.3]);
  const { comp } = comparar(filas);
  const nuevo = comp.filas.find(f => f.tipo === "nuevo");
  assert.equal(nuevo.linea.subcapitulo, "Pinturas");
  const plan = planDeLaVersion({ filas: comp.filas, elecciones: eleccionesDeEntrada(comp.filas), trae: "final", sinLigar: true });
  assert.deepEqual(plan.entran[0].campos, { capitulo: B, descripcion: "Sellador acrílico", unidad: "m2", cantidad: 310.25, utilidad_pct: 0, precio_unitario: 1.2, total: 372.3, nota: null, extra: false, subcapitulo: "Pinturas" });
});

// Hernán, 29/12/2026: «null value in column "extra" of relation
// "presupuesto_items" violates not-null constraint». Los rubros nuevos se
// escriben juntos; la columna que falta en uno y está en otro le llega vacía a
// la base. Entraban un extra y uno que no lo era, y la escritura se cortaba.
test("los rubros que entran llevan todos las mismas columnas, y «extra» nunca va vacío", () => {
  const filas = copia(HOJA);
  filas.splice(fila(filas, "Microcemento"), 0, ["", "Zócalo de vinil", "ml", 40, 6.5, 260]);                    // un extra
  filas.splice(fila(filas, "Empaste") + 1, 0, ["", "Sellador acrílico\n⚠ Va antes del empaste", "m2", 310.25, 1.2, 372.3]);  // en un subcapítulo, con nota
  filas.splice(fila(filas, "Tablero") + 1, 0, ["", "Puesta a tierra", "glb", 1, 180, 180]);                     // uno común, en otro capítulo
  const { comp } = comparar(filas);
  const columnas = campos => Object.keys(campos).sort().join(",");
  for (const sinLigar of [true, false]) {
    const plan = planDeLaVersion({ filas: comp.filas, elecciones: eleccionesDeEntrada(comp.filas), fuenteId: 5, trae: "final", sinLigar });
    assert.equal(plan.entran.length, 3);
    assert.equal(new Set(plan.entran.map(x => columnas(x.campos))).size, 1);
    assert.deepEqual(plan.entran.map(x => x.campos.extra).sort(), [false, false, true]);
    assert.deepEqual(plan.entran.map(x => x.campos.nota).sort(), ["Va antes del empaste", null, null]);
  }
});

test("lo nuevo entra todo junto y al final: si algo falla, repetir no duplica", () => {
  const m = codigoDe("../src/modules/ModuloPresupuestos.jsx");
  const f = m.slice(m.indexOf("async function aplicarVersionDelExcel"), m.indexOf("async function aplicarVersionDelExcel") + 4000);
  // Una sola escritura para todos los rubros nuevos, no una por capítulo.
  assert.equal(f.split('.from("presupuesto_items").insert(').length - 1, 1);
  assert.match(f, /if \(nuevos\.length\) \{\s+const \{ error \} = await supabase\.from\("presupuesto_items"\)\.insert\(nuevos\);/);
  // Y va después de lo que da lo mismo hacer dos veces: actualizar y quitar.
  assert.ok(f.indexOf(".update(u.campos)") > 0 && f.indexOf(".update(u.campos)") < f.indexOf('.delete().in("id", quitar)'));
  assert.ok(f.indexOf('.delete().in("id", quitar)') < f.indexOf(".insert(nuevos)"));
  // «extra» no admite vacío en la base: nunca sale sin valor.
  assert.match(f, /nuevos\.push\(\{ presupuesto_id: pid, \.\.\.x\.campos, extra: !!x\.campos\.extra, orden: ultimo \+ 1 \+ k \}\)/);
});

test("con un Excel de otro lado nada cambia: lo que no está no se toca ni se muestra", () => {
  const { lineas } = comparar(HOJA);
  const comp = compararConElPresupuesto({ items: [...ITEMS, rubro("Jardín", "Riego por goteo", "glb", 1, 300)], fuenteId: null, lineas: lineas.filter(l => !/Puerta/.test(l.capitulo)), trae: "final" });
  assert.equal(comp.filas.some(f => f.tipo === "falta"), false);
  assert.equal(comp.sinTocar, 3);
});

test("el exportador sigue escribiendo lo que el lector da por hecho", () => {
  const d = codigoDe("../src/modules/presupuestos/documentoPresupuesto.js");
  const excel = d.slice(d.indexOf("export async function excelPresupuesto"));
  assert.ok(excel.length > 1000);
  assert.match(excel, /\["N°", "Descripción", "Unidad", "Cantidad", "P\. unitario", "Total"\]/);
  assert.match(excel, /\[r\.numero, r\.descripcion, r\.unidad, r\.cantidad, null, "NO COTIZA"/);
  assert.match(excel, /\.value = "EXTRAS";/);
  assert.match(excel, /\.value = `SUBTOTAL \$\{/);
  assert.match(excel, /\.value = "RUBROS QUE NO SE COTIZAN";/);
  assert.match(excel, /lineaTotal\("Subtotal",/);
  assert.match(excel, /"EXTRAS OPCIONALES · /);
  assert.match(excel, /\.value = "NOTAS Y CONDICIONES";/);
  // La nota va en otra línea, detrás de la marca; y la del efectivo, entre paréntesis.
  assert.match(d, /const conNota = \(r, incluir, marca = "⚠"/);
  assert.match(codigoDe("../src/modules/presupuestos/efectivoYFactura.js"), /MARCA_EN_EFECTIVO = "\(en efectivo\)"/);
});

test("la pantalla lee el Excel de FOREMAN sin NOVA, pregunta la hoja y no quita nada sin marcarlo", () => {
  const p = codigoDe("../src/modules/presupuestos/ActualizarDesdeExcel.jsx");
  // Antes de reconocer el formato, mira si es de FOREMAN.
  assert.ok(p.indexOf("esExcelDeForeman(h.filas)") > 0 && p.indexOf("esExcelDeForeman(h.filas)") < p.indexOf("await reconocerExcel("));
  // Con varias hojas de FOREMAN pregunta cuál: nunca las suma.
  assert.match(p, /if \(propias\.length === 1\) compararLaHoja\(propias\[0\], \{ otras \}\);/);
  assert.match(p, /setPaso\("hoja"\);/);
  // Siempre precio final. No abre un Excel en la lista ni liga los rubros:
  // sale antes de crear la fuente, de anotar la versión y de recordar el formato.
  assert.match(p, /const traeAhora = lectura\?\.deForeman \? "final" :/);
  const guardar = p.slice(p.indexOf("async function aceptar()"));
  assert.match(guardar, /if \(lectura\.deForeman\) \{\s+const plan = planDeLaVersion\(\{ filas, elecciones, trae: "final", sinLigar: true \}\);/);
  assert.ok(guardar.indexOf("if (lectura.deForeman)") < guardar.indexOf('from("presupuesto_fuentes")'));
  assert.ok(guardar.indexOf('setPaso("listo");\n        return;') > 0 && guardar.indexOf('setPaso("listo");\n        return;') < guardar.indexOf('from("presupuesto_fuentes")'));
  // «Marcar todo» no marca lo que no está en el Excel.
  assert.match(p, /filas\[k\]\?\.tipo === "igual" \|\| filas\[k\]\?\.tipo === "falta" \? e : \{ \.\.\.e, si: true \}/);
  // Y sus avisos no piden el «Lo vi»: no frenan.
  assert.match(p, /className="nota-del-excel"/);
});

// ── NADA QUEDA AFUERA SIN QUE SE SEPA (Hernán, 29/12/2026: «no ingresó los
// rubros nuevos, es decir, no lo leyó bien»). De 36 rubros nuevos se
// escribieron 14 y la pantalla dijo solo «Entraron 14 cambios». ──

test("un renglón con cantidad y precio y la descripción vacía se avisa con su número, y lo demás se lee", () => {
  const filas = copia(HOJA);
  const antes = leerExcelDeForeman(filas).rubros.length;
  const k = fila(filas, "Tablero");
  filas[k][1] = "";
  const r = leerExcelDeForeman(filas);
  assert.equal(r.rubros.length, antes - 1);
  assert.deepEqual(r.sinDescripcion, [{ fila: k, texto: "N° 3.2" }]);
  assert.match(r.notas[0].texto, /^Hay 1 renglón con cantidad o precio y la descripción vacía: NO se leyó\./);
  assert.deepEqual(r.notas[0].filas, [{ fila: k, texto: "N° 3.2" }]);
  assert.deepEqual(r.advertencias, []);                                  // avisa, no frena
  assert.ok(r.rubros.some(x => x.descripcion === "Césped en rollo"));    // lo de abajo se lee
  // La hoja recién exportada no tiene ninguno.
  assert.deepEqual(leerExcelDeForeman(HOJA).sinDescripcion, []);
});

test("un rubro sin número ni descripción no se toma por el pie: lo de abajo se sigue leyendo", () => {
  const filas = copia(HOJA);
  const todos = leerExcelDeForeman(filas).rubros.map(x => x.descripcion);
  const k = filas.findIndex(f => f[0] === "2.2");
  filas[k][0] = ""; filas[k][1] = "";                                    // quedan «m²», 14, 18 y 252
  assert.equal(esExcelDeForeman(filas), true);
  const r = leerExcelDeForeman(filas);
  assert.equal(r.rubros.length, todos.length - 1);
  for (const d of ["Pintura de caucho, dos manos", "Papel tapiz en gerencia", "Tablero de distribución", "Césped en rollo"]) assert.ok(r.rubros.some(x => x.descripcion === d), d);
  assert.equal(r.sinDescripcion.length, 1);
  assert.match(r.sinDescripcion[0].texto, /^sin número, en ACABADOS/);
  assert.match(r.notas[0].texto, /descripción vacía/);
  // El pie de verdad se sigue reconociendo: el subtotal que dice el Excel.
  assert.equal(r.subtotalExcel, leerExcelDeForeman(HOJA).subtotalExcel);
});

test("al terminar se cuenta lo que entró y lo que quedó sin marcar, y se dice entero", () => {
  const filas = copia(HOJA);
  filas[fila(filas, "Replanteo")][3] = 300;                              // cambia
  filas[fila(filas, "Tablero")][4] = 950;                                // cambia
  filas.splice(fila(filas, "Tablero") + 1, 0, ["3.3", "Luminaria de emergencia", "u", 6, 42, 252], ["3.4", "Canaleta metálica", "ml", 30, 9, 270]);
  filas.splice(fila(filas, "Empaste"), 1);                               // falta en el Excel
  const { comp } = comparar(filas);
  const de = d => comp.filas.findIndex(f => (f.linea?.descripcion || f.item?.descripcion || "").startsWith(d));
  const todo = eleccionesDeEntrada(comp.filas);
  const completo = planDeLaVersion({ filas: comp.filas, elecciones: todo, trae: "final", sinLigar: true });
  assert.deepEqual([completo.resumen.entran, completo.resumen.cambiosTomados, completo.resumen.quitan, completo.resumen.nuevosAfuera, completo.resumen.cambiosAfuera], [2, 2, 0, 0, 0]);
  assert.deepEqual(dichoDeLoQueEntro(completo.resumen), { entro: "Entraron 2 rubros nuevos, cambiaron 2 rubros y se quitaron 0.", afuera: "" });

  // Se desmarcan un nuevo y un cambio, y se marca para quitar el que falta.
  const elegido = todo.map((e, i) => (i === de("Canaleta") || i === de("Tablero") ? { ...e, si: false } : i === de("Empaste") ? { ...e, si: true } : e));
  const plan = planDeLaVersion({ filas: comp.filas, elecciones: elegido, trae: "final", sinLigar: true });
  assert.deepEqual([plan.entran.length, plan.resumen.entran, plan.resumen.cambiosTomados, plan.resumen.quitan, plan.resumen.nuevosAfuera, plan.resumen.cambiosAfuera], [1, 1, 1, 1, 1, 1]);
  assert.deepEqual(dichoDeLoQueEntro(plan.resumen), {
    entro: "Entró 1 rubro nuevo, cambió 1 rubro y se quitó 1.",
    afuera: "Quedaron sin marcar y NO entraron: 1 rubro nuevo y 1 cambio.",
  });
  assert.equal(dichoDeLoQueEntro({ entran: 14, cambiosTomados: 0, quitan: 0, nuevosAfuera: 22, cambiosAfuera: 10 }).afuera, "Quedaron sin marcar y NO entraron: 22 rubros nuevos y 10 cambios.");
  assert.equal(dichoDeLoQueEntro({ entran: 3, nuevosAfuera: 1 }).afuera, "Quedó sin marcar y NO entró: 1 rubro nuevo.");
  // La pantalla lo muestra: lo que entró, y aparte y en ámbar lo que no.
  const p = codigoDe("../src/modules/presupuestos/ActualizarDesdeExcel.jsx");
  assert.match(p, /setHecho\(\{ \.\.\.plan\.resumen, noAceptados: 0, deForeman: true,/);
  assert.match(p, /hecho\.deForeman \? <span className="lo-que-entro">\{dichoDeLoQueEntro\(hecho\)\.entro\}<\/span>/);
  assert.match(p, /hecho\.deForeman && dichoDeLoQueEntro\(hecho\)\.afuera && \(\s+<div className="lo-que-quedo-afuera"/);
});

test("un capítulo del Excel que el presupuesto no tiene se dice que es nuevo, antes de aceptar", () => {
  const filas = copia(HOJA);
  // En el Excel se le cambió el nombre al capítulo (en el detalle, no en el resumen de arriba).
  filas[filas.findIndex((f, k) => k > filaDelDetalle(filas) && f[0] === "4" && f[1] === "JARDÍN")][1] = "ÁREAS VERDES";
  const { lineas, comp } = comparar(filas);
  const nombres = [...CAPITULOS.map(c => c.nombre), ...ITEMS.map(i => i.capitulo)];
  assert.deepEqual([...capitulosQueNoEstan(lineas, nombres)], ["ÁREAS VERDES"]);
  // Su rubro sale como nuevo en ese capítulo, y el del presupuesto como «no está en el Excel».
  assert.equal(comp.filas.find(f => f.linea?.descripcion === "Césped en rollo").tipo, "nuevo");
  assert.equal(comp.filas.find(f => f.item?.descripcion === "Césped en rollo").tipo, "falta");
  // Sin acentos ni mayúsculas de por medio no es otro capítulo.
  assert.equal(capitulosQueNoEstan(comparar(HOJA).lineas, nombres).size, 0);
  const p = codigoDe("../src/modules/presupuestos/ActualizarDesdeExcel.jsx");
  assert.match(p, /capsNuevos\.has\(cap\) && <span className="capitulo-nuevo"/);
  assert.match(p, /Capítulo nuevo: no está en el presupuesto, entra al final/);
});
