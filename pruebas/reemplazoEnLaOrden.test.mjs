// EL MISMO RUBRO CUESTA MÁS: los dos caminos (Hernán, 14/12/2026).
//
// «Si un ítem está en contrato por 1.000 y cuesta 1.400 hay dos caminos: o que
// pague el contrato, o le enviamos a la orden por su valor total, luego
// eliminando contra el que se comparó». Nombres y montos inventados.
import test from "node:test";
import assert from "node:assert/strict";
import { reemplazoDe, reemplazosPendientes, abrirReemplazos } from "../src/modules/controlObra/reemplazoEnLaOrden.js";
import { contratoVigente } from "../src/modules/controlObra/rubrosVigentes.js";
import { decisionesPara, comoVa, vaALaOrden, DECISIONES } from "../src/modules/controlObra/cuentaDiferencias.js";
import { partidasParaOrden } from "../src/modules/controlObra/extraParaCobrar.js";
import { insumosDeOrden } from "../src/modules/controlObra/redactarOrden.js";

// El control guarda los rubros con IVA: 1.150 son 1.000 sin IVA.
const PUERTA = { id: 7, numero: 12, descripcion: "Puerta de madera", unidad: "u", cantidad: 1, total_base: 1150, iva_pct: 15 };
const VIDRIO = { id: 8, numero: 13, descripcion: "Vidrio templado", unidad: "m2", cantidad: 10, total_base: 575, iva_pct: 15, costo_unitario: 40 };
const RUBROS = [PUERTA, VIDRIO];

const puertaCara = (mas = {}) => ({
  id: 1, hallazgo: "subio_precio", decision: "reemplaza", obra_rubro_id: 7, descripcion: "Puerta de madera — subió de precio",
  unidad: "u", cantidad: 1, monto: 400, texto_papel: "Puerta maciza de roble", unidad_papel: "u", cantidad_papel: 1, monto_papel: 1400, ...mas,
});

test("contrato 1.000, cuesta 1.400: entra entera por 1.400 y sale la de 1.000", () => {
  const r = reemplazoDe(puertaCara(), RUBROS);
  assert.equal(r.entra.precio, 1400);
  assert.equal(r.totalQueSale, 1000);
  assert.equal(r.diferencia, 400);
  assert.equal(r.entra.descripcion, "Puerta maciza de roble", "con lo que dice el papel, no «subió de precio»");
});

test("el precio de lo que entra es costo más el porcentaje, o el que se escriba", () => {
  assert.equal(reemplazoDe(puertaCara(), RUBROS, { pct: 20 }).entra.precio, 1680);
  const aMano = reemplazoDe(puertaCara({ precio_unitario: 1500 }), RUBROS, { pct: 20 });
  assert.equal(aMano.entra.precio, 1500);
  assert.equal(aMano.diferencia, 500);
  assert.equal(aMano.entra.precioAMano, true);
});

test("a la orden van dos partidas, y el neto es la diferencia", () => {
  const l = puertaCara();
  const { lineas, sinArmar } = abrirReemplazos([l], { rubros: RUBROS });
  assert.equal(sinArmar.length, 0);
  assert.deepEqual(lineas.map(x => [x.hallazgo, x.obra_rubro_id, x.cantidad, x.monto]),
    [["nuevo", null, 1, 1400], ["menos_cantidad", 7, 1, null]]);
  assert.ok(lineas.every(x => x.decision === "cobrar" && !x.orden_cambio_id));
});

test("la partida que entra no lleva el rubro viejo, y la que sale lo lleva al precio del contrato", () => {
  const l = puertaCara();
  const { lineas } = abrirReemplazos([l], { rubros: RUBROS });
  const entra = lineas.find(x => x.hallazgo === "nuevo"), sale = lineas.find(x => x.hallazgo === "menos_cantidad");
  const partidas = partidasParaOrden({
    todo: [{ descripcion: entra.descripcion, unidad: entra.unidad, cantidad: entra.cantidad, costoUnitario: 1400 }],
    menos: [{ descripcion: sale.descripcion, unidad: sale.unidad, cantidad: sale.cantidad, costoUnitario: null,
      precioUnitario: 1000, rubro: PUERTA, quita: true }],
  }, 0);
  assert.deepEqual(partidas.map(p => p.tipo), ["aumenta", "quita"]);
  const neto = partidas.reduce((t, p) => t + (p.tipo === "quita" ? -1 : 1) * p.cantidad * p.precio_unitario, 0);
  assert.equal(neto, 400);
});

test("NOVA redacta en el mismo orden que las partidas, y sabe qué rubro sale", () => {
  const l = puertaCara();
  const otra = { id: 2, hallazgo: "menos_cantidad", decision: "cobrar", obra_rubro_id: 8, descripcion: "Vidrio — 2 de menos", unidad: "m2", cantidad: 2, monto: 80 };
  const { lineas } = abrirReemplazos([otra, l], { rubros: RUBROS });
  const ins = insumosDeOrden({ analisis: { proveedor: "PRUEBA" }, lineas, rubros: RUBROS, obra: { nombre: "OBRA" }, pct: 0 });
  const orden = ins.partidas.map(p => p.descripcion);
  assert.equal(orden[0], "Puerta maciza de roble", "primero lo que suma");
  assert.equal(orden.length, 3);
  assert.match(ins.partidas[0].quePaso, /reemplaza al rubro contractual 12/);
  const sale = ins.partidas.find(p => p.descripcion === "Puerta de madera");
  assert.match(sale.quePaso, /sale del contrato/);
  assert.equal(sale.costoUnitario, null, "sin costo cargado no se inventa un cero");
});

test("UN RUBRO SALE UNA SOLA VEZ aunque lo reemplacen dos renglones del papel", () => {
  const a = puertaCara(), b = puertaCara({ id: 3, texto_papel: "Cerradura de la puerta", monto_papel: 200 });
  const { lineas } = abrirReemplazos([a, b], { rubros: RUBROS });
  assert.equal(lineas.filter(x => x.hallazgo === "nuevo").length, 2);
  assert.equal(lineas.filter(x => x.hallazgo === "menos_cantidad").length, 1);
});

// Lo que ya quitaron otras órdenes, como lo carga la obra.
const ordenes = [{ id: 1, codigo: "OC-01", estado: "aprobada" }, { id: 2, codigo: "OC-02", estado: "borrador" },
  { id: 3, codigo: "OC-03", estado: "aprobada", anulada: true }, { id: 4, codigo: "OC-04", estado: "rechazada" }];
const quita = (cantidad, obra_rubro_id) => [{ tipo: "quita", obra_rubro_id, cantidad }];

test("lo que ya quitó otra orden, aprobada o en borrador, no se quita de nuevo", () => {
  // Ni la anulada ni la rechazada cuentan.
  const hoy = contratoVigente(RUBROS, { ordenes, lineas: { 1: quita(4, 8), 2: quita(1, 8), 3: quita(5, 8), 4: quita(5, 8) } });
  const l = puertaCara({ obra_rubro_id: 8, texto_papel: "Vidrio doble", monto_papel: 900 });
  const r = reemplazoDe(l, hoy);
  assert.equal(r.sale[0].cantidad, 5);
  assert.equal(r.totalQueSale, 250);
  assert.equal(r.sale[0].porque, "10 en el contrato · OC-01 le quitó 4 · OC-02 le quitó 1 (sin aprobar todavía)");
});

test("si otra orden ya lo sacó entero, solo entra lo nuevo y se dice quién lo sacó", () => {
  const hoy = contratoVigente(RUBROS, { ordenes, lineas: { 1: quita(1, 7) } });
  const l = puertaCara();
  assert.equal(reemplazoDe(l, hoy).totalQueSale, 0);
  assert.match(reemplazoDe(l, hoy).sale[0].porque, /OC-01 le quitó 1$/);
  assert.deepEqual(abrirReemplazos([l], { rubros: hoy }).lineas.map(x => x.hallazgo), ["nuevo"]);
});

test("la pantalla dice lo mismo que la orden cuando dos renglones sacan el mismo rubro", () => {
  const a = puertaCara(), b = puertaCara({ id: 3, texto_papel: "Cerradura", monto_papel: 200 });
  const cuentas = reemplazosPendientes([a, b, puertaCara({ id: 4, orden_cambio_id: 55 })], RUBROS);
  assert.deepEqual([...cuentas.keys()], [1, 3]);
  assert.deepEqual([...cuentas.values()].map(x => x.diferencia), [400, 200]);
  assert.match(cuentas.get(3).sale[0].porque, /otro renglón de esta misma orden/);
});

test("lo que vino de menos en un rubro que sale entero no se devuelve dos veces", () => {
  const menos = { id: 2, hallazgo: "menos_cantidad", decision: "cobrar", obra_rubro_id: 7, descripcion: "Puerta — 0,5 de menos", unidad: "u", cantidad: 0.5, monto: 500 };
  const l = puertaCara();
  const { lineas } = abrirReemplazos([menos, l], { rubros: RUBROS });
  const quitas = lineas.filter(x => x.hallazgo === "menos_cantidad");
  assert.equal(quitas.length, 1);
  assert.equal(quitas[0].cantidad, 1);
});

test("contra varios rubros, salen todos", () => {
  const l = puertaCara({ rubros: [7, 8] });
  const r = reemplazoDe(l, RUBROS);
  assert.equal(r.totalQueSale, 1500);
  assert.equal(r.diferencia, -100, "si entra por menos de lo que sale, se le descuenta al cliente");
  assert.equal(abrirReemplazos([l], { rubros: RUBROS }).lineas.filter(x => x.hallazgo === "menos_cantidad").length, 2);
});

test("sin el papel, o sin el rubro en el contrato, no se arma nada a ojo", () => {
  assert.equal(reemplazoDe(puertaCara({ texto_papel: null, monto_papel: null }), RUBROS), null);
  assert.equal(reemplazoDe(puertaCara({ obra_rubro_id: 99 }), RUBROS), null);
  assert.equal(reemplazoDe(puertaCara(), [{ ...PUERTA, total_base: 0 }]), null);
  const l = puertaCara({ obra_rubro_id: 99 });
  assert.equal(abrirReemplazos([l], { rubros: RUBROS }).sinArmar.length, 1);
});

test("se ofrece en todo lo que tiene rubro, cueste más o cueste menos; en lo nuevo no hay qué sacar", () => {
  assert.ok(decisionesPara("subio_precio").includes("reemplaza"));
  assert.ok(decisionesPara("subio_precio").includes("nuestro"), "el otro camino: que pague el contrato");
  assert.ok(!decisionesPara("subio_precio").includes("cobrar"), "la diferencia suelta no es un trabajo");
  for (const h of ["mas_cantidad", "menos_cantidad", "bajo_precio"]) assert.ok(decisionesPara(h).includes("reemplaza"), h);
  assert.ok(!decisionesPara("nuevo").includes("reemplaza"));
  assert.equal(DECISIONES.reemplaza.label, "Reemplaza al rubro del contrato");
});

test("cómo va el análisis lo cuenta con lo que va a la orden, por su valor total", () => {
  assert.ok(vaALaOrden(puertaCara()));
  assert.ok(!vaALaOrden(puertaCara({ decision: "nuestro" })));
  const va = comoVa([puertaCara(), { id: 2, hallazgo: "nuevo", decision: "cobrar", monto: 100 }]);
  assert.equal(va.monto, 1500);
  assert.equal(va.reemplazos, 1);
  assert.equal(va.sinDecidir, 0);
});

test("lo que no es un reemplazo pasa igual que antes", () => {
  const van = [{ id: 2, hallazgo: "nuevo", decision: "cobrar", monto: 100 }, { id: 3, hallazgo: "menos_cantidad", decision: "cobrar", obra_rubro_id: 7, monto: 50 }];
  assert.deepEqual(abrirReemplazos(van, { rubros: RUBROS }).lineas, van);
});
