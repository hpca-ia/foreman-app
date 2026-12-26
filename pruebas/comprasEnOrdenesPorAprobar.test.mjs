// Órdenes de compra contra una orden de cambio que todavía no se aprobó
// (Hernán, 23/12/2026: «Agrega caja chica y órdenes de compra»; eligió «La
// orden entera»). Migración 238. Datos inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { asignacionesSinTitulo } from "../src/modules/controlObra/repartoDeFactura.js";
import { asignacionesAlCambiarElTotal } from "../src/modules/compras/anticipos.js";
import { repartosParaElControl } from "../src/modules/compras/repartoDeLaCompra.js";
import { comprometidoPorGrupo } from "../src/modules/controlObra/calculos.js";

const leer = ruta => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");
const rubros = [
  { id: 7, numero: "1.1", descripcion: "Mampostería", capitulo: "ALBAÑILERÍA", actividad_id: 3, total_base: 1000 },
  { id: 8, numero: "1.2", descripcion: "Enlucido", capitulo: "ALBAÑILERÍA", actividad_id: 3, total_base: 500 },
];

test("una fila con la partida de una orden por aprobar pasa como está: no es un título y no se reparte", () => {
  const filas = asignacionesSinTitulo([{ orden_cambio_linea_id: 51, obra_rubro_id: null, obra_actividad_id: null, monto: 40 },
    { obra_actividad_id: 3, monto: 30 }], rubros);
  assert.deepEqual(filas[0], { obra_rubro_id: null, obra_actividad_id: null, orden_cambio_linea_id: 51, monto: 40 });
  // La agrupación, como siempre, repartida entre sus rubros.
  assert.equal(filas.length, 3);
  assert.ok(filas.slice(1).every(f => f.obra_rubro_id != null && f.orden_cambio_linea_id === undefined));
});

test("si el documento sube, crece la fila de la misma partida; no se parte en dos", () => {
  const plan = asignacionesAlCambiarElTotal([{ id: 1, obra_rubro_id: null, obra_actividad_id: null, orden_cambio_linea_id: 51, monto: 100 }],
    150, { orden_cambio_linea_id: 51 });
  assert.deepEqual(plan, { agregar: [], cambiar: [{ id: 1, monto: 150 }], sinDestino: false });
  // Otra partida: se agrega.
  const otro = asignacionesAlCambiarElTotal([{ id: 1, obra_rubro_id: null, obra_actividad_id: null, orden_cambio_linea_id: 51, monto: 100 }],
    150, { orden_cambio_linea_id: 52 });
  assert.deepEqual(otro.agregar, [{ orden_cambio_linea_id: 52, monto: 50 }]);
});

test("lo que el reparto no cubre va a la partida de la orden", () => {
  const { repartos, sinAsignar } = repartosParaElControl([{ id: 7, monto: 60 }], 100, { orden_cambio_linea_id: 51 });
  assert.deepEqual(repartos, [{ obra_rubro_id: 7, monto: 60 }, { orden_cambio_linea_id: 51, monto: 40 }]);
  assert.equal(sinAsignar, 0);
});

test("una orden contra una orden de cambio por aprobar no compromete ningún rubro todavía", () => {
  const conPartida = { id: 1, estado: "aprobada", monto_estimado: 300, orden_cambio_linea_id: 51, obra_rubro_id: null, obra_actividad_id: null };
  const comun = { id: 2, estado: "aprobada", monto_estimado: 200, obra_rubro_id: 7, obra_actividad_id: 3 };
  const sola = comprometidoPorGrupo([conPartida], rubros, []);
  const ambas = comprometidoPorGrupo([conPartida, comun], rubros, []);
  const soloComun = comprometidoPorGrupo([comun], rubros, []);
  assert.deepEqual(ambas, soloComun);
  assert.equal(Object.keys(sola.porCapitulo || {}).length, 0);
});

test("la migración 238: la partida en la orden, el disparador al aprobar y al deshacer, y el rubro que la anota", () => {
  const m = leer("supabase/migrations/238_compras_en_ordenes_por_aprobar.sql");
  assert.match(m, /add column if not exists orden_cambio_linea_id bigint references public\.orden_cambio_lineas\(id\) on delete set null/);
  assert.match(m, /set obra_rubro_id = new\.id, obra_actividad_id = new\.actividad_id/);
  assert.match(m, /and obra_rubro_id is null and obra_actividad_id is null;/);
  assert.match(m, /after insert on public\.obra_rubros/);
  assert.match(m, /before delete on public\.obra_rubros/);
  assert.match(m, /before insert or update of obra_rubro_id on public\.compras_solicitudes/);
  assert.match(m, /security definer set search_path = public/);
  assert.doesNotMatch(m, /\b(drop table|delete from|truncate)\b/i);
});

test("compras: la partida se guarda en la orden y viaja al control en todos los caminos", () => {
  const s = leer("src/modules/compras/compras.js");
  assert.match(s, /: s\?\.orden_cambio_linea_id \? \{ orden_cambio_linea_id: s\.orden_cambio_linea_id \} : null\);/);
  assert.match(s, /export async function guardarImputacion\(id, \{ obra_actividad_id, obra_rubro_id, capitulo, destino, orden_cambio_linea_id \}\)/);
  assert.match(s, /orden_cambio_linea_id: datos\.orden_cambio_linea_id \? Number\(datos\.orden_cambio_linea_id\) : null,/);
  // facturarCompra y engancharFactura toman el destino de la orden con la partida.
  assert.equal((s.match(/const destino = destinoDe\(solicitud\);/g) || []).length, 2);
  // El pago a cuenta ya no pierde la parte que va a una partida.
  assert.match(s, /\.\.\.\(x\.tipo === "linea" \? \{ orden_cambio_linea_id: x\.id \} : \{\}\),/);
  // Y los filtros de los repartos la dejan pasar.
  assert.equal((s.match(/x\.obra_rubro_id \|\| x\.obra_actividad_id \|\| x\.orden_cambio_linea_id/g) || []).length, 2);
});

test("la ventana de la orden: las órdenes por aprobar en el presupuesto al costado, en ámbar, sin «toda la orden»", () => {
  const s = leer("src/modules/compras/ModalSolicitud.jsx");
  // Para el destino de la orden y, desde el 25/12/2026, para cada renglón de la factura que se carga.
  assert.match(s, /porAprobar=\{eligiendoEn\?\.tipo === "destino" \|\| eligiendoEn\?\.tipo === "factura" \? porAprobar : \[\]\} ordenEntera=\{false\}/);
  assert.match(s, /eligiendoEn\?\.tipo === "factura" \? \(tipo, id\) => \{ if \(tipo === "linea"\) elegirParaElRenglon\(`ocl:\$\{id\}`\); \}/);
  assert.match(s, /elegirDestino\(\{ obra_actividad_id: "", obra_rubro_id: "", capitulo: "", orden_cambio_linea_id: String\(id\) \}\)/);
  // Elegir un rubro o una agrupación borra la partida.
  assert.equal((s.match(/capitulo: rb\.capitulo \|\| "", orden_cambio_linea_id: "" \}/g) || []).length, 2);
  assert.match(s, /obra_rubro_id: "", capitulo: "", orden_cambio_linea_id: "" \}\) : null\}/);
  assert.match(s, /Queda en la orden de cambio y no suma al control hasta que se apruebe/);
  assert.equal((s.match(/: viva\.orden_cambio_linea_id \? \{ orden_cambio_linea_id: viva\.orden_cambio_linea_id \} : null;/g) || []).length, 2);
});

test("en las listas, una orden con partida no se ve «sin asignar»", () => {
  assert.match(leer("src/modules/compras/ModuloCompras.jsx"), /asignada a una orden de cambio por aprobar/);
  assert.match(leer("src/modules/controlObra/estadoDeLasTR.js"), /!s\.orden_cambio_linea_id && !String\(s\.capitulo/);
  assert.match(leer("src/modules/controlObra/PedidoDelDocumento.jsx"), /EN UNA ORDEN DE CAMBIO POR APROBAR/);
  assert.match(leer("src/modules/compras/compras.js"), /!s\.capitulo && !s\.orden_cambio_linea_id && !s\.factura_id/);
});
