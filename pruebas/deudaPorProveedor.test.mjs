import test from "node:test";
import assert from "node:assert/strict";
import { deudaPorProveedor, totalesDeLaDeuda, claveDeLaFila, esCompra } from "../src/modules/controlObra/deudaPorProveedor.js";

// Filas como las devuelve deuda_con_proveedores (migración 225), con datos inventados.
const orden = (extra = {}) => ({ tipo: "orden", estado: "comprada", ruc: "", proveedor: "Ferretería Inventada", obra_id: 1,
  valor: "0", pagado: "0", retenido: "0", deuda: "0", con_factura: "0", sin_factura: "0", a_favor: "0", sin_comprar: "0", falta_facturar: "0", alerta: null, ...extra });
const papel = (extra = {}) => orden({ tipo: "documento", estado: "factura", ...extra });

test("la clave: el RUC, y si no hay, el nombre en mayúsculas", () => {
  assert.equal(claveDeLaFila({ ruc: " 0990000000001 ", proveedor: "x" }), "0990000000001");
  assert.equal(claveDeLaFila({ ruc: "", proveedor: " Ferretería Inventada " }), "FERRETERÍA INVENTADA");
  assert.equal(claveDeLaFila({}), "SIN PROVEEDOR");
});

test("el ejemplo de Hernán: $3.000 con factura + $3.000 sin factura = $6.000", () => {
  const [c] = deudaPorProveedor([orden({ ruc: "0990000000001", valor: "10000.00", pagado: "4000.00", deuda: "6000.00", con_factura: "3000.00", sin_factura: "3000.00", falta_facturar: "3000.00" })]);
  assert.equal(c.deuda, 6000);
  assert.equal(c.conFactura, 3000);
  assert.equal(c.sinFactura, 3000);
  assert.equal(c.valorOrdenes, 10000);
  assert.equal(c.pagado, 4000);
});

test("la orden sin RUC va a la cuenta del proveedor que tiene ese nombre con RUC", () => {
  const cuentas = deudaPorProveedor([
    papel({ ruc: "0990000000001", proveedor: "FERRETERÍA INVENTADA", valor: "500", deuda: "300", con_factura: "300" }),
    orden({ ruc: "", proveedor: "Ferretería Inventada", valor: "1000", deuda: "1000", sin_factura: "1000" }),
  ]);
  assert.equal(cuentas.length, 1);
  assert.equal(cuentas[0].clave, "0990000000001");
  assert.equal(cuentas[0].deuda, 1300);
  assert.equal(cuentas[0].filas.length, 2);
});

test("«Sin proveedor» no se junta con nadie por el nombre", () => {
  const cuentas = deudaPorProveedor([
    papel({ ruc: "0990000000001", proveedor: "Sin proveedor", valor: "10", deuda: "10", con_factura: "10" }),
    orden({ ruc: "", proveedor: "Sin proveedor", valor: "20", deuda: "20", sin_factura: "20" }),
  ]);
  assert.equal(cuentas.length, 2);
});

test("lo pagado de más va a favor y no le resta a nadie", () => {
  const cuentas = deudaPorProveedor([
    papel({ ruc: "1", proveedor: "AEROLÍNEA INVENTADA", valor: "82.54", pagado: "84.62", a_favor: "2.08", alerta: "pagado_de_mas" }),
    papel({ ruc: "2", proveedor: "OTRO INVENTADO", valor: "100", deuda: "100", con_factura: "100" }),
  ]);
  const t = totalesDeLaDeuda(cuentas);
  assert.equal(t.deuda, 100);
  assert.equal(t.aFavor, 2.08);
  assert.equal(cuentas.find(c => c.ruc === "1").alertas, 1);
});

test("la aprobada sin comprar no es deuda ni compra: va en «sin comprar»", () => {
  const f = orden({ estado: "aprobada", valor: "460", sin_comprar: "460" });
  assert.equal(esCompra(f), false);
  const [c] = deudaPorProveedor([f]);
  assert.equal(c.deuda, 0);
  assert.equal(c.comprado, 0);
  assert.equal(c.sinComprar, 460);
});

test("la proforma suelta sin pagar no es una compra; pagada, sí", () => {
  assert.equal(esCompra(papel({ estado: "proforma", valor: "900" })), false);
  assert.equal(esCompra(papel({ estado: "proforma", valor: "900", pagado: "900" })), true);
  assert.equal(esCompra(papel({ estado: "nota_credito", valor: "-150" })), false);
});

test("las sumas van en centavos: sin restos de un centavo", () => {
  const filas = Array.from({ length: 10 }, () => papel({ ruc: "1", valor: "0.10", deuda: "0.10", con_factura: "0.10" }));
  const [c] = deudaPorProveedor(filas);
  assert.equal(c.deuda, 1);
  assert.equal(totalesDeLaDeuda([c, c, c]).deuda, 3);
});

test("se ordena por lo que se debe, y cada cuenta dice en cuántas obras", () => {
  const cuentas = deudaPorProveedor([
    papel({ ruc: "1", proveedor: "A", valor: "10", deuda: "10", con_factura: "10", obra_id: 1 }),
    papel({ ruc: "2", proveedor: "B", valor: "50", deuda: "50", con_factura: "50", obra_id: 1 }),
    papel({ ruc: "2", proveedor: "B", valor: "5", deuda: "5", con_factura: "5", obra_id: 2 }),
  ]);
  assert.deepEqual(cuentas.map(c => c.nombre), ["B", "A"]);
  assert.deepEqual(cuentas[0].obras.sort(), [1, 2]);
  const t = totalesDeLaDeuda(cuentas);
  assert.equal(t.proveedores, 2);
  assert.equal(t.debemos, 2);
  assert.equal(t.conFactura, 65);
});

test("los filtros: por proyecto, por tipo de deuda y por nombre o RUC", async () => {
  const { esDelTipo, deLaObra, buscarCuentas } = await import("../src/modules/controlObra/deudaPorProveedor.js");
  const filas = [
    orden({ obra_id: 1, ruc: "1", proveedor: "Ferretería Ñandú", valor: "100", deuda: "100", sin_factura: "100" }),
    papel({ obra_id: 2, ruc: "2", proveedor: "Vidriería", valor: "50", deuda: "50", con_factura: "50" }),
    orden({ obra_id: 2, estado: "aprobada", valor: "30", sin_comprar: "30" }),
  ];
  assert.equal(deLaObra(filas, 2).length, 2);
  assert.equal(deLaObra(filas, null).length, 3);
  assert.deepEqual(filas.filter(f => esDelTipo(f, "sin")).map(f => f.ruc), ["1"]);
  assert.deepEqual(filas.filter(f => esDelTipo(f, "con")).map(f => f.ruc), ["2"]);
  assert.equal(filas.filter(f => esDelTipo(f, "debe")).length, 2);
  assert.equal(filas.filter(f => esDelTipo(f, "sin_comprar")).length, 1);
  const cuentas = deudaPorProveedor(filas);
  assert.equal(cuentas.filter(c => esDelTipo(c, "con")).length, 1);
  assert.deepEqual(buscarCuentas(cuentas, "nandu").map(c => c.ruc), ["1"]);
  assert.deepEqual(buscarCuentas(cuentas, "2").map(c => c.ruc), ["2"]);
  assert.equal(buscarCuentas(cuentas, "").length, cuentas.length);
});

test("por proyecto: las filas de una cuenta, el proyecto que más debe primero", async () => {
  const { porObra } = await import("../src/modules/controlObra/deudaPorProveedor.js");
  const grupos = porObra([
    papel({ obra_id: 1, deuda: "10.10" }), papel({ obra_id: 2, deuda: "50" }), papel({ obra_id: 1, deuda: "0.20" }),
  ]);
  assert.deepEqual(grupos.map(g => [g.obraId, g.deuda, g.filas.length]), [[2, 50, 1], [1, 10.3, 2]]);
});

test("qué es cada fila", async () => {
  const { queEs } = await import("../src/modules/controlObra/deudaPorProveedor.js");
  assert.equal(queEs(orden({ solicitud_id: 22 })), "Orden N° 22");
  assert.equal(queEs(orden({ solicitud_id: 50, estado: "aprobada" })), "Orden N° 50 · aprobada, sin comprar");
  assert.equal(queEs(papel({ estado: "factura", sin_factura: "30" })), "Pago sin factura");
  assert.equal(queEs(papel({ estado: "factura", con_factura: "30" }), { factura: "Factura" }), "Factura");
  assert.equal(queEs(papel({ estado: "anticipo" })), "Anticipo");
});

test("la cuenta suma lo que pasó a Oficina, y ordena por deuda y después por lo comprado", () => {
  const cuentas = deudaPorProveedor([
    papel({ ruc: "1", proveedor: "A", valor: "10", pagado: "10" }),
    papel({ ruc: "2", proveedor: "B", valor: "900", pagado: "300", a_oficina: "600" }),
  ]);
  assert.deepEqual(cuentas.map(c => c.nombre), ["B", "A"]);
  assert.equal(cuentas[0].aOficina, 600);
});

test("pendientes de factura: las órdenes sin factura o en parte, y los pagos sin factura; sin caja chica ni rol; el más viejo primero", async () => {
  const { pendientesDeFactura, totalesPendientes } = await import("../src/modules/controlObra/deudaPorProveedor.js");
  const lista = pendientesDeFactura([
    orden({ solicitud_id: 22, lead_id: 28, valor: "1000", pagado: "400", facturado: "0", falta_facturar: "1000", dias: 40 }),
    orden({ solicitud_id: 23, lead_id: 28, valor: "1000", pagado: "1000", facturado: "700", falta_facturar: "300", dias: 10 }),
    orden({ solicitud_id: 24, lead_id: 28, valor: "500", facturado: "500", falta_facturar: "0", dias: 90 }),
    orden({ solicitud_id: 25, lead_id: 28, estado: "aprobada", valor: "200", pagado: "200", falta_facturar: "200", dias: 5 }),
    papel({ factura_id: 70, lead_id: 28, estado: "anticipo", valor: "300", pagado: "300", falta_facturar: "300", dias: 31 }),
    papel({ factura_id: 71, lead_id: 28, estado: "factura", origen: "caja_chica", valor: "20", falta_facturar: "20", dias: 60 }),
    papel({ factura_id: 72, lead_id: 28, estado: "factura", origen: "rol", valor: "20", falta_facturar: "20", dias: 60 }),
    papel({ factura_id: 73, lead_id: 28, estado: "factura", valor: "80", pagado: "0", falta_facturar: "80", dias: 30 }),
  ], id => (id === 70 ? 52 : null));
  assert.deepEqual(lista.map(p => [p.codigo, p.sinFactura, p.viejo, p.estado]), [
    ["ODC22", 1000, true, "Sin factura · pagado en parte"],
    ["PR28-TR52", 300, true, "Anticipo sin liquidar · pagado"],
    ["", 80, false, "Pago sin factura · sin pagos"],
    ["ODC23", 300, false, "Facturada en parte · pagado"],
    ["ODC25", 200, false, "Aprobada, sin comprar · pagado"],
  ]);
  assert.deepEqual(totalesPendientes(lista), { cuantos: 5, sinFactura: 1880, viejos: 2, sinFacturaViejo: 1300 });
});

test("la deuda en las tarjetas de una obra: por RUC, y sin RUC por el nombre; lo que no tiene tarjeta, aparte", async () => {
  const { deudaPorTarjeta } = await import("../src/modules/controlObra/deudaPorProveedor.js");
  const cuentas = [{ clave: "0990000000001", nombre: "Metales Inventados S.A." }, { clave: "VIDRIOS", nombre: "Vidrios" }];
  const { porClave, sinTarjeta } = deudaPorTarjeta([
    papel({ ruc: "0990000000001", deuda: "100", con_factura: "100" }),
    orden({ ruc: "", proveedor: "metales inventados s.a.", deuda: "50", sin_factura: "50" }),
    orden({ ruc: "", proveedor: "Vidrios", deuda: "30.10", sin_factura: "30.10" }),
    papel({ ruc: "0990000000009", proveedor: "Otro", deuda: "7", con_factura: "7" }),
  ], cuentas);
  assert.deepEqual(porClave.get("0990000000001"), { deuda: 150, conFactura: 100, sinFactura: 50, aFavor: 0 });
  assert.deepEqual(porClave.get("VIDRIOS"), { deuda: 30.1, conFactura: 0, sinFactura: 30.1, aFavor: 0 });
  assert.equal(sinTarjeta, 7);
});

test("la ventana de la orden: «se le debe» es el de la base, con y sin factura; y si la factura dice otro monto, cuál vale", async () => {
  const { conLaDeudaDeLaBase } = await import("../src/modules/controlObra/deudaPorProveedor.js");
  const plata = { filas: [{ k: "compra", etiqueta: "La compra", valor: 1000 }, { k: "pagado", etiqueta: "Pagado", valor: 400 }, { k: "debe", etiqueta: "Se le debe al proveedor", valor: 600 }], avisos: [] };
  // Llegó una factura de $1.100 por la orden de $1.000, con el anticipo aplicado.
  const r = conLaDeudaDeLaBase(plata, orden({ valor_orden: "1000", valor: "1100", facturado: "1100", pagado: "400", deuda: "700", con_factura: "700" }));
  assert.deepEqual(r.filas.map(f => [f.k, f.valor ?? f.texto, f.nota]), [
    ["compra", 1000, undefined], ["vale", 1100, undefined], ["pagado", 400, undefined], ["debe", 700, "con factura $700,00"]]);
  // Solo el anticipo, sin factura.
  const s = conLaDeudaDeLaBase(plata, orden({ valor_orden: "1000", valor: "1000", pagado: "400", deuda: "600", sin_factura: "600" }));
  assert.equal(s.filas.at(-1).nota, "sin factura $600,00");
  // Pagada entera según la factura (vino por menos).
  const t = conLaDeudaDeLaBase(plata, orden({ valor_orden: "1000", valor: "400", facturado: "400", pagado: "400", deuda: "0" }));
  assert.equal(t.filas.at(-1).texto, "Nada: está pagada entera");
  // Una aprobada sin comprar, o sin la fila de la base: queda como estaba.
  assert.equal(conLaDeudaDeLaBase(plata, orden({ estado: "aprobada", deuda: "0" })), plata);
  assert.equal(conLaDeudaDeLaBase(plata, null), plata);
});
