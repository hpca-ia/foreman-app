// Caja chica: el gasto también puede ir a una adición de una orden de cambio
// que todavía no se aprobó (Hernán, 23/12/2026: «Agrega caja chica y órdenes
// de compra»). Datos inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { repartoDelGasto } from "../src/modules/cajaChica/repartoDelGasto.js";
import { agrupacionesDeCaja } from "../src/modules/controlObra/repartoDeFactura.js";

const leer = ruta => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");

test("una adición por aprobar es un destino: sola se lleva el documento entero", () => {
  assert.deepEqual(repartoDelGasto([{ orden_cambio_linea_id: 51, monto: 0 }], 23.4),
    [{ orden_cambio_linea_id: 51, monto: 23.4 }]);
  // Con un rubro al lado, cada uno lo suyo; el que quedó en cero completa.
  assert.deepEqual(repartoDelGasto([{ obra_rubro_id: 7, monto: 10 }, { orden_cambio_linea_id: 51, monto: 0 }], 25),
    [{ obra_rubro_id: 7, monto: 10 }, { orden_cambio_linea_id: 51, monto: 15 }]);
  // Y la nota de crédito sale positiva: el signo lo pone el documento al guardar.
  assert.deepEqual(repartoDelGasto([{ orden_cambio_linea_id: 51, monto: 0 }], -8),
    [{ orden_cambio_linea_id: 51, monto: 8 }]);
});

test("la adición elegida no se toca al ordenar las agrupaciones", () => {
  const { seleccion, faltaElegir } = agrupacionesDeCaja([{ orden_cambio_linea_id: 51, monto: 5 }], [{ id: 7, actividad_id: 3 }]);
  assert.deepEqual(seleccion, [{ orden_cambio_linea_id: 51, monto: 5 }]);
  assert.deepEqual(faltaElegir, []);
});

test("el selector de la caja ofrece las órdenes por aprobar, sin «toda la orden» y sin montos", () => {
  const s = leer("src/modules/cajaChica/SelectorActividad.jsx");
  assert.match(s, /from\("ordenes_cambio"\)/);
  assert.match(s, /ordenesParaGastar\(ocs\.ordenes, ocs\.lineas/);
  assert.match(s, /porAprobar=\{pendiente \? \[\] : porAprobar\} onElegirPorAprobar=\{alTocarPorAprobar\}/);
  assert.match(s, /ordenEntera=\{false\}/);
  assert.match(s, /sinPrecios/);
  // Elegida, se ve en ámbar; si la orden ya no espera, en rojo y pide otro destino.
  assert.match(s, /laPartida\(s\.orden_cambio_linea_id, ocs\.ordenes, ocs\.lineas\)/);
  assert.match(s, /Elegí otro destino para este gasto/);
  const p = leer("src/modules/controlObra/PanelPresupuesto.jsx");
  assert.match(p, /ordenEntera = true \}\) \{/);
  assert.match(p, /\{eligiendo && ordenEntera && o\.adiciones\.length > 1 && \(/);
});

test("al guardar, la adición va a la asignación sin rubro ni agrupación; al corregir, vuelve al formulario", () => {
  const s = leer("src/modules/ModuloCajaChica.jsx");
  assert.match(s, /const esPartida = r => !r\.obra_rubro_id && r\.obra_actividad_id == null && !!r\.orden_cambio_linea_id;/);
  assert.match(s, /\.\.\.\(conPartida \? \{ orden_cambio_linea_id: esPartida\(r\) \? Number\(r\.orden_cambio_linea_id\) : null \} : \{\}\)/);
  assert.match(s, /select\("obra_rubro_id,obra_actividad_id,orden_cambio_linea_id,monto"\)/);
  assert.match(s, /: \{ orden_cambio_linea_id: a\.orden_cambio_linea_id \}\)/);
  // Y en la lista de la caja dice a qué orden fue.
  assert.match(s, /a\.orden_cambio_linea_id \? nombrePartida\(a\.orden_cambio_linea_id\)/);
  assert.match(s, /`\$\{x\.codigo\} por aprobar · \$\{x\.texto\}`/);
});
