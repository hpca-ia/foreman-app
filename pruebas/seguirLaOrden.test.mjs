// SEGUIR LLENANDO UNA ORDEN DE CAMBIO EN LA MISMA VENTANA EN QUE SE EMPEZÓ.
//
// Hernán, 10/12/2026: «Una vez abierta y guardada una orden de cambio poder
// abrir el mismo cuadro de diálogo con el que se inició». Y en el mismo
// pedido: traer la cotización de una orden de compra a la orden de cambio.
//
// Todos los nombres y los números de acá son inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  formularioDeLaOrden, partidasDeLaOrden, cambiosDeLaCabecera, planDePartidas, seTocoAlgo, loQueFaltaEnLaPartida,
} from "../src/modules/controlObra/seguirLaOrden.js";
import { partidasDeCotizacion } from "../src/modules/controlObra/cuentaOrdenCambio.js";

const fuente = ruta => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");

const ORDEN = {
  id: 7, numero: 3, codigo: "OC-03", estado: "borrador", titulo: "Muro de contención en lindero",
  tipo: "Condición del terreno", lugar: "Quito", fecha: "2026-12-01", emitido_por: "Ana Prueba",
  justificacion: "Se encontró relleno suelto.", soportes: null, afecta: ["costo", "plazo"],
  honorarios_pct: null, reemplaza_a: null, fecha_limite_aprobacion: "2026-12-15",
  impacta_crono: true, dias_impacto: 5, impacto_cronograma: "Se atrasa la losa",
};

const GUARDADAS = [
  { id: 101, orden_id: 7, orden: 0, item: "ADIC-01", tipo: "aumenta", descripcion: "Excavación a mano", unidad: "m3",
    cantidad: 10, precio_unitario: 20, costo_unitario: 15, obra_rubro_id: null, rubro_codigo: null,
    especificacion: "Hasta 1,5 m", capitulo: "PRELIMINARES", clase: "nuevo", cotizacion_id: 55 },
  { id: 102, orden_id: 7, orden: 1, item: "ADIC-02", tipo: "aumenta", descripcion: "Hormigón ciclópeo", unidad: "m3",
    cantidad: 4, precio_unitario: 120, costo_unitario: null, obra_rubro_id: null, rubro_codigo: null, clase: "nuevo" },
  { id: 103, orden_id: 7, orden: 2, item: "RED-01", tipo: "quita", descripcion: "Cerramiento provisional", unidad: "m",
    cantidad: 6, precio_unitario: 12, costo_unitario: null, obra_rubro_id: 900, rubro_codigo: "1.04" },
];

test("la ventana se abre con todo lo que la orden ya tiene", () => {
  const f = formularioDeLaOrden(ORDEN);
  assert.equal(f.titulo, "Muro de contención en lindero");
  assert.equal(f.tipo, "Condición del terreno");
  assert.equal(f.fecha, "2026-12-01");
  assert.equal(f.fecha_limite_aprobacion, "2026-12-15");
  assert.deepEqual(f.afecta, ["costo", "plazo"]);
  assert.equal(f.impacta_crono, true);
  assert.equal(f.dias_impacto, "5");
  // Vacío es «el del contrato»; el 0 puesto a propósito queda en 0.
  assert.equal(f.honorarios_pct, "");
  assert.equal(formularioDeLaOrden({ ...ORDEN, honorarios_pct: 0 }).honorarios_pct, "0");

  const p = partidasDeLaOrden([GUARDADAS[2], GUARDADAS[0], GUARDADAS[1]]);
  assert.deepEqual(p.map(x => x.id), [101, 102, 103], "en el orden guardado, no en el que llegaron");
  assert.equal(p[0].costo_unitario, 15);
  assert.equal(p[1].costo_unitario, "", "sin costo es «no se sabe», no cero");
  assert.equal(p[2].obra_rubro_id, "900");
});

test("si no se tocó nada, no se escribe nada", () => {
  assert.deepEqual(cambiosDeLaCabecera(ORDEN, formularioDeLaOrden(ORDEN)), {});
  const plan = planDePartidas(GUARDADAS, partidasDeLaOrden(GUARDADAS));
  assert.deepEqual(plan.borrar, []);
  assert.deepEqual(plan.cambiar, []);
  assert.deepEqual(plan.agregar, []);
  assert.equal(plan.final.length, 3);
  const inicial = { f: formularioDeLaOrden(ORDEN), lineas: partidasDeLaOrden(GUARDADAS) };
  assert.equal(seTocoAlgo(inicial, { f: formularioDeLaOrden(ORDEN), lineas: partidasDeLaOrden(GUARDADAS) }), false);
});

test("de la cabecera se escribe solo lo que cambió, con las mismas reglas que al crearla", () => {
  const f = { ...formularioDeLaOrden(ORDEN), justificacion: "  Se encontró relleno suelto en el lindero norte.  ",
    afecta: ["plazo", "costo"], impacta_crono: false, honorarios_pct: "8" };
  assert.deepEqual(cambiosDeLaCabecera(ORDEN, f), {
    justificacion: "Se encontró relleno suelto en el lindero norte.",
    honorarios_pct: 8,
    impacta_crono: false,
    // «No lo corre» borra los días, igual que al crearla.
    dias_impacto: null,
  });
  // Un título no se borra: es lo que se cita en las actas.
  assert.deepEqual(cambiosDeLaCabecera(ORDEN, { ...formularioDeLaOrden(ORDEN), titulo: "  " }), {});
});

test("las partidas: se corrige lo que cambió, se borra lo sacado y se agrega lo nuevo, renumerado", () => {
  const ventana = partidasDeLaOrden(GUARDADAS);
  // Se corrige la cantidad de la primera, se saca la segunda y se suma una nueva al final.
  ventana[0] = { ...ventana[0], cantidad: "12" };
  ventana.splice(1, 1);
  ventana.push({ tipo: "aumenta", descripcion: "Drenaje con tubo perforado", unidad: "m", cantidad: 8,
    precio_unitario: "30", costo_unitario: 22, obra_rubro_id: "", rubro_codigo: "", _cot: "c1" });
  const plan = planDePartidas(GUARDADAS, ventana, l => (l._cot === "c1" ? 77 : null));
  assert.deepEqual(plan.borrar, [102]);
  assert.deepEqual(plan.cambiar, [
    { id: 101, campos: { cantidad: 12 } },
    // La reducción sube un lugar: cambia su posición, no su ITEM (sigue siendo RED-01).
    { id: 103, campos: { orden: 1 } },
  ]);
  assert.equal(plan.agregar.length, 1);
  assert.deepEqual(plan.agregar[0], {
    tipo: "aumenta", descripcion: "Drenaje con tubo perforado", unidad: "m", cantidad: 8, precio_unitario: 30,
    costo_unitario: 22, obra_rubro_id: null, rubro_codigo: null, orden: 2, item: "ADIC-02", cotizacion_id: 77,
  });
  // El cuadro final, para el PDF del visto, conserva lo que la ventana no muestra.
  assert.deepEqual(plan.final.map(l => l.item), ["ADIC-01", "RED-01", "ADIC-02"]);
  assert.equal(plan.final[0].especificacion, "Hasta 1,5 m");
  assert.equal(plan.final[0].cantidad, 12);
});

test("lo que la ventana no muestra no se toca, y la clase cambia solo si cambió el rubro al que apunta", () => {
  const ventana = partidasDeLaOrden(GUARDADAS);
  ventana[0] = { ...ventana[0], descripcion: "Excavación a mano en suelo suelto" };
  ventana[1] = { ...ventana[1], rubro_codigo: "2.01" };
  const plan = planDePartidas(GUARDADAS, ventana);
  assert.deepEqual(plan.cambiar, [
    { id: 101, campos: { descripcion: "Excavación a mano en suelo suelto" } },
    { id: 102, campos: { rubro_codigo: "2.01", clase: "mas" } },
  ]);
  // Ni la especificación, ni el capítulo, ni la cotización de la primera.
  assert.ok(!("especificacion" in plan.cambiar[0].campos));
  assert.ok(!("cotizacion_id" in plan.cambiar[0].campos));
});

test("una partida guardada que quedó sin descripción no se borra sola: se avisa", () => {
  const ventana = partidasDeLaOrden(GUARDADAS);
  ventana[1] = { ...ventana[1], descripcion: "   " };
  const plan = planDePartidas(GUARDADAS, ventana);
  assert.deepEqual(plan.sinDescripcion, [2]);
  assert.deepEqual(plan.borrar, []);
});

test("una reducción no lleva costo, aunque antes fuera adición", () => {
  const ventana = partidasDeLaOrden(GUARDADAS);
  ventana[0] = { ...ventana[0], tipo: "quita" };
  const plan = planDePartidas(GUARDADAS, ventana);
  const c = plan.cambiar.find(x => x.id === 101).campos;
  assert.equal(c.tipo, "quita");
  assert.equal(c.costo_unitario, null);
  assert.equal(c.item, "RED-01");
});

test("los renglones de una orden de compra entran como partidas con el costo igual al precio", () => {
  const partidas = partidasDeCotizacion([
    { descripcion: "Dintel de hormigón", cantidad: 4, unidad: "u", monto: 100 },
    { descripcion: "Renglón sin precio", cantidad: 1, unidad: "u", monto: 0 },
  ]);
  assert.equal(partidas.length, 1);
  assert.equal(partidas[0].precio_unitario, 25);
  assert.equal(partidas[0].costo_unitario, 25);
});

test("la ventana sirve para las dos cosas: crear y seguir una guardada", () => {
  const modal = fuente("src/modules/controlObra/ModalOrdenCambio.jsx");
  assert.match(modal, /const editando = !!laOrden/);
  assert.match(modal, /editando \? await escribirCambios\(\) : await escribirNueva\(\)/);
  // Lo leído se suma a lo que ya hay: no reemplaza las partidas escritas.
  assert.match(modal, /setLineas\(v => \[\.\.\.v\.filter\(conAlgo\), \.\.\.partidas\.map/);
  assert.doesNotMatch(modal, /setLineas\(partidas\)/);
  // La cotización de una orden de compra: lo ya leído entra sin volver a leer; si no, lee NOVA.
  assert.match(modal, /cotizacionesParaLaOrden\(obra\)/);
  assert.match(modal, /renglonesQueSeTraen\(renglones\)/);
  assert.match(modal, /await leerArchivoDeCotizacion\(b\.file, \{ proveedor: c\.proveedor, codigo: c\.codigo, esFactura: c\.esFactura \}\)/);
  // Las fotos nuevas van después de las que ya tenía.
  assert.match(modal, /subirSoporte\(orden, archivo, "", currentUser, fotosGuardadas \+ i\)/);

  const panel = fuente("src/modules/controlObra/PanelOrdenesCambio.jsx");
  assert.match(panel, /Seguir llenándola en la ventana/);
  // Solo una orden que se puede editar: en borrador. Una que ya salió se cambia con su modificación.
  assert.match(panel, /\{editable && !o\.anulada && \(\s*<div[^]*?setEnVentana\(o\.id\)/);
  assert.match(panel, /orden=\{o\} lineasGuardadas=\{lineas\[o\.id\] \|\| \[\]\}/);
});

// Hernán, 14/12/2026: «en órdenes de cambio, el botón de adición no funciona».
// «Adición» ya venía marcada —tocarla no hacía nada— y el que agregaba quedaba
// apagado sin decir que faltaba el precio.
test("una adición incompleta dice qué le falta, y con todo entra", () => {
  const nueva = { tipo: "aumenta", descripcion: "", cantidad: 1, precio_unitario: "", costo_unitario: "" };
  assert.equal(loQueFaltaEnLaPartida(nueva), "Falta qué se adiciona.");
  assert.equal(loQueFaltaEnLaPartida({ ...nueva, descripcion: "Muro nuevo" }), "Falta el precio al cliente.");
  assert.equal(loQueFaltaEnLaPartida({ ...nueva, descripcion: "Muro nuevo", cantidad: "" }), "Falta la cantidad.");
  // El caso que parecía un botón roto: solo el costo.
  assert.match(loQueFaltaEnLaPartida({ ...nueva, descripcion: "Muro nuevo", costo_unitario: "40" }), /^Falta el precio al cliente: el costo es/);
  assert.equal(loQueFaltaEnLaPartida({ ...nueva, descripcion: "Muro nuevo", precio_unitario: "50" }), "");

  const baja = { tipo: "quita", obra_rubro_id: "", cantidad: 1, precio_unitario: "" };
  assert.equal(loQueFaltaEnLaPartida(baja), "Elegí qué rubro del presupuesto se reduce.");
  assert.equal(loQueFaltaEnLaPartida({ ...baja, obra_rubro_id: 8, precio_unitario: 12, cantidad: "" }), "Falta cuánto se reduce.");
  assert.match(loQueFaltaEnLaPartida({ ...baja, obra_rubro_id: 8 }), /no tiene precio/);
  assert.equal(loQueFaltaEnLaPartida({ ...baja, obra_rubro_id: 8, precio_unitario: 12 }), "");
});

test("en la orden desplegada, «Adición» y «Reducción» abren cada una lo suyo y su botón siempre responde", () => {
  const panel = fuente("src/modules/controlObra/PanelOrdenesCambio.jsx");
  assert.match(panel, /setAgregandoEn\(o\.id\);\s*setLinea\(tipo === "cantidad" \? \{ \.\.\.LINEA_VACIA, nueva: "" \} : \{ \.\.\.LINEA_VACIA, tipo \}\)/);
  assert.match(panel, /const falta = loQueFaltaEnLaPartida\(linea\);\s*setFaltaLinea\(falta\);\s*if \(falta\) return;/);
  // Se queda en lo que se estaba agregando, y el error de la base sale al lado del botón.
  assert.match(panel, /: \{ \.\.\.LINEA_VACIA, tipo: linea\.tipo \}\)/);
  assert.match(panel, /setFaltaLinea\(`No se pudo \$\{linea\.nueva !== undefined \? "cambiar" : "agregar"\}: /);
});
