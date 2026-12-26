// LA PLATA DE LA ORDEN DE COMPRA: una sola cuenta de «cuánto vale», «a cuenta»
// y «qué falta en el control» (revisión del 26/12/2026, tanda 1).
//
// Cada caso salió de órdenes de verdad, con los números cambiados: un
// comprobante de pago tomado como cotización, lo que falta de una orden pagada
// solo con el anticipo fuera del control, la factura que no mandaba por todos
// los caminos y el IVA sumado dos veces.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { montoDeSolicitud, comprometidoPorGrupo, loQueFaltaDeLaComprada, esCotizacion } from "../src/modules/controlObra/calculos.js";
import { esACuenta } from "../src/modules/compras/anticipos.js";
import { loQueCambiaConLaFactura } from "../src/modules/compras/facturaManda.js";
import { cuentaDeLoAprobado, renglonesConElIvaAdentro, dichoDeLaCuenta } from "../src/modules/compras/porRenglones.js";
import { presupuestoDelDestino } from "../src/modules/compras/presupuestoDelDestino.js";

const leer = p => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

// ── «A CUENTA»: LA MISMA REGLA EN LA PANTALLA Y EN LA BASE ─────────────────

/** La función de la deuda con proveedores tal como quedó en la última migración que la define. */
function laUltimaDeLaDeuda() {
  const dir = new URL("../supabase/migrations/", import.meta.url);
  const n = readdirSync(dir).filter(x => /^\d+_.*\.sql$/.test(x)).sort()
    .filter(x => readFileSync(new URL(x, dir), "utf8").includes("function public.deuda_con_proveedores(")).pop();
  return { nombre: n, sql: readFileSync(new URL(n, dir), "utf8") };
}

test("la base dice «a cuenta» con la misma regla que la pantalla: el RUC solo no hace factura", () => {
  const { nombre, sql } = laUltimaDeLaDeuda();
  assert.match(nombre, /^241_/, "la última que define la deuda es la 241: si hay otra, que también siga esta regla");
  const regla = sql.slice(sql.indexOf("as es_vale,"), sql.indexOf("as a_cuenta") + "as a_cuenta".length);
  assert.ok(regla.length > 50, "se encontró la regla «a cuenta» en la función");
  // Lo que mira esACuenta (anticipos.js): la clase, la marca de «sin factura», el número y la clave.
  for (const campo of ["'anticipo'", "'proforma'", "sin_factura_at", "numero_factura", "clave_acceso", "facturada_con_id"]) {
    assert.ok(regla.includes(campo), `la regla de la base mira ${campo}`);
  }
  assert.doesNotMatch(regla, /\bruc\b/, "el RUC no decide si es factura (Hernán, 16/12/2026)");
});

test("esACuenta: anticipo, proforma, o sin número ni clave aunque tenga RUC", () => {
  assert.equal(esACuenta({ clase: "anticipo", numero_factura: "001-001-1" }), true);
  assert.equal(esACuenta({ clase: "proforma" }), true);
  assert.equal(esACuenta({ clase: "factura", ruc: "0990000000001" }), true);
  assert.equal(esACuenta({ clase: "factura", numero_factura: "001-001-000000123" }), false);
  assert.equal(esACuenta({ clase: "factura", clave_acceso: "1".repeat(49) }), false);
  assert.equal(esACuenta({ clase: "factura", ruc: "0990000000001", facturada_con_id: 7 }), false, "ya liquidado con su factura");
});

// ── CUÁNTO VALE LA ORDEN: SOLO LAS COTIZACIONES ────────────────────────────

const orden = (mas = {}) => ({ id: 86, estado: "comprada", monto: null, monto_estimado: null, factura_id: null, ...mas });
const papel = (tipo, monto, mas = {}) => ({ id: Math.round(Math.random() * 1e6), solicitud_id: 86, tipo, monto, ...mas });

test("un comprobante de pago no es una cotización: la orden vale lo cotizado, no lo pagado", () => {
  const m = montoDeSolicitud(orden(), [papel("cotizacion", 787.75), papel("pago", 500)]);
  assert.equal(m.monto, 787.75);
  assert.match(m.de, /única/);
});

test("un respaldo tampoco", () => {
  assert.equal(montoDeSolicitud(orden(), [papel("cotizacion", 120.75), papel("respaldo", 118.45)]).monto, 120.75);
});

test("solo con el comprobante: vale el estimado, o nada", () => {
  assert.deepEqual(montoDeSolicitud(orden({ monto_estimado: 120 }), [papel("pago", 100)]), { monto: 120, de: "estimado" });
  assert.equal(montoDeSolicitud(orden(), [papel("pago", 100)]).monto, 0);
});

test("los papeles de antes, sin tipo, siguen contando como cotización", () => {
  assert.equal(esCotizacion({ monto: 10 }), true);
  assert.equal(montoDeSolicitud(orden(), [{ solicitud_id: 86, monto: 300 }]).monto, 300);
});

// ── LO QUE FALTA DE UNA ORDEN PAGADA SOLO CON EL ANTICIPO ──────────────────

const docs = lista => new Map(lista.map(f => [Number(f.id), f]));

test("comprada con el anticipo en el control: falta lo que la orden vale de más", () => {
  const s = orden({ id: 22, monto: 4000, factura_id: 9 });
  assert.equal(loQueFaltaDeLaComprada(s, [], docs([{ id: 9, clase: "anticipo", total: 1500 }])), 2500);
  // Una proforma pagada, o una «factura» sin número aunque tenga RUC, también es a cuenta.
  assert.equal(loQueFaltaDeLaComprada(s, [], docs([{ id: 9, clase: "factura", ruc: "0990000000001", total: 1000 }])), 3000);
});

test("con su factura no falta nada; sin documento falta la orden entera", () => {
  const s = orden({ id: 22, monto: 4000, factura_id: 9 });
  assert.equal(loQueFaltaDeLaComprada(s, [], docs([{ id: 9, clase: "factura", numero_factura: "001-001-5", total: 3900 }])), 0);
  assert.equal(loQueFaltaDeLaComprada({ ...s, factura_id: null }, [], new Map()), 4000);
  assert.equal(loQueFaltaDeLaComprada({ ...s, estado: "aprobada" }, [], new Map()), 0, "aprobada: está en lo comprometido, no acá");
  assert.equal(loQueFaltaDeLaComprada(s, [], docs([{ id: 9, clase: "anticipo", total: 4000 }])), 0, "el anticipo era todo");
  assert.equal(loQueFaltaDeLaComprada(s, [], docs([{ id: 9, clase: "anticipo", total: 1500, anulada_at: "2026-12-01" }])), 0);
});

test("en el control va a «Comprado, falta la factura», y dice que lo pagado ya está en el control", () => {
  const solicitudes = [
    orden({ id: 22, estado: "recibida", monto: 4000, factura_id: 9, obra_rubro_id: 1 }),
    orden({ id: 23, monto: 300, obra_rubro_id: 1 }),
    orden({ id: 24, monto: 800, factura_id: 10, obra_rubro_id: 1 }),
  ];
  const facturas = [{ id: 9, clase: "anticipo", total: 1500 }, { id: 10, clase: "factura", numero_factura: "001-001-7", total: 800 }];
  const c = comprometidoPorGrupo(solicitudes, [{ id: 1, capitulo: "PISOS" }], [], facturas);
  assert.equal(c.comprado, 2800);
  assert.equal(c.compradas, 2);
  const del22 = c.detalleComprado.find(d => d.id === 22);
  assert.deepEqual([del22.monto, del22.faltaDeLaOrden, del22.documento], [2500, true, 1500]);
  // Sin los documentos, como antes: la que tiene documento no está.
  assert.equal(comprometidoPorGrupo(solicitudes, [], []).comprado, 300);
});

test("y baja lo disponible del rubro al aprobar otra", () => {
  const rubros = [{ id: 1, obra_id: 13, numero: 1, descripcion: "Piso", capitulo: "PISOS", capitulo_orden: 1, orden: 1, total_base: 10000, actividad_id: 5 }];
  const actividades = [{ id: 5, obra_id: 13, nombre: "Pisos", orden: 1 }];
  const facturas = [{ id: 9, obra_id: 13, clase: "anticipo", total: 1500, _planillaNumero: 1 }];
  const asignaciones = [{ id: 1, factura_id: 9, obra_rubro_id: 1, monto: 1500 }];
  const ya = orden({ id: 22, lead_id: 15, estado: "comprada", monto: 4000, factura_id: 9, obra_rubro_id: 1, obra_actividad_id: 5 });
  const esta = orden({ id: 40, lead_id: 15, estado: "pendiente_aprobacion", monto_estimado: 100, obra_rubro_id: 1, obra_actividad_id: 5 });
  const p = presupuestoDelDestino({ rubros, actividades, facturas, asignaciones, pagos: [], adjuntos: [],
    solicitudes: [ya, esta], destino: { obra_rubro_id: 1, obra_actividad_id: 5 }, solicitud: esta });
  assert.equal(p.principal.invertido, 1500);
  assert.equal(p.principal.comprometido, 2500, "lo que falta de la orden 22");
  assert.equal(p.principal.disponible, 6000);
});

// ── LA FACTURA MANDA, POR CUALQUIER CAMINO ─────────────────────────────────

test("la orden pasa al total de la factura y el anticipo aprobado en % queda en su plata", () => {
  const s = { estado: "aprobada", monto: 920, anticipo_pct: 50, anticipo_monto: null, proveedor: "Maestro inventado" };
  const r = loQueCambiaConLaFactura({ solicitud: s, total: 977.5 });
  assert.deepEqual(r.campos, { monto: 977.5, anticipo_pct: null, anticipo_monto: 460 });
  assert.match(r.nota, /\$57,50 más que lo aprobado/);
  assert.match(r.nota, /queda en \$460,00/);
});

test("misma plata: no cambia nada que decir; sin total, nada", () => {
  const s = { estado: "comprada", monto: 500, anticipo_pct: null };
  assert.deepEqual(loQueCambiaConLaFactura({ solicitud: s, total: 500, proveedor: " Ferretería X " }),
    { campos: { monto: 500, proveedor: "Ferretería X" }, nota: "", anticipo: null, diferencia: null });
  assert.deepEqual(loQueCambiaConLaFactura({ solicitud: s, total: 0 }).campos, {});
});

test("lo aprobado se puede decir aparte (el de la cotización), si no es el monto de la orden", () => {
  const r = loQueCambiaConLaFactura({ solicitud: { estado: "comprada", monto: null }, antes: 100, total: 90 });
  assert.equal(r.diferencia.dif, -10);
});

// ── EL IVA, UNA SOLA VEZ ───────────────────────────────────────────────────

const PIE = { subtotal: 200, iva: 30, total: 230 };

test("renglones con el IVA adentro: al aprobar una parte no se les vuelve a sumar", () => {
  const items = [{ id: 1, orden: 1, monto: 115 }, { id: 2, orden: 2, monto: 115 }];
  assert.equal(renglonesConElIvaAdentro(items, PIE), true);
  const c = cuentaDeLoAprobado({ items, fuera: new Set([2]), pie: PIE, montoDelPapel: 230 });
  assert.equal(c.total, 115, "no $132,25");
  assert.equal(c.comoVa, "iva-adentro");
  assert.match(dichoDeLaCuenta(c), /con el IVA que ya traen los renglones/);
});

test("renglones sin el IVA: se suma el del papel, como siempre", () => {
  const items = [{ id: 1, orden: 1, monto: 100 }, { id: 2, orden: 2, monto: 100 }];
  assert.equal(renglonesConElIvaAdentro(items, PIE), false);
  const c = cuentaDeLoAprobado({ items, fuera: new Set([2]), pie: PIE, montoDelPapel: 230 });
  assert.deepEqual([c.subtotal, c.iva, c.total, c.comoVa], [100, 15, 115, "con-iva"]);
});

test("con una cantidad corregida, el IVA adentro se mira con lo que decía el papel", () => {
  const items = [{ id: 1, orden: 1, monto: 57.5 }, { id: 2, orden: 2, monto: 115 }];
  const pie = { ...PIE, cantidades: { 1: { cantidad: 2, monto: 115 } } };
  assert.equal(renglonesConElIvaAdentro(items, pie), true);
  assert.equal(cuentaDeLoAprobado({ items, fuera: new Set(), pie, montoDelPapel: 230 }).total, 172.5);
});
