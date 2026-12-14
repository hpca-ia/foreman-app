// LAS CUATRO OPCIONES DE UN RENGLÓN DE LA COTIZACIÓN (Hernán, 14/12/2026).
//
// «Se puede mantener el rubro del contrato; un rubro nuevo reemplaza a otro,
// entonces se suma y la ODC resta el del contrato; puede ser un rubro
// completamente nuevo para ODC; solo actualizar cantidades». Y que se vea la
// cantidad y el unitario de lo aprobado contra lo que cotizan.
// Nombres y montos inventados.
import test from "node:test";
import assert from "node:assert/strict";
import { opcionesPara, decisionDe, segunLaOpcion, cambioDesdeQueSeLeyo, laProximaOrden,
  noHayDiferencia, papelDeLaLinea, opcionDeLaLinea } from "../src/modules/controlObra/opcionesDeLaOrden.js";
import { contratoVigente, loAprobado, porQueEsaCantidad, paraMedirBeneficios, yaSalio } from "../src/modules/controlObra/rubrosVigentes.js";
import { comoSeLlama } from "../src/modules/controlObra/cuentaDiferencias.js";
import { compararContraPresupuesto } from "../src/modules/controlObra/compararProforma.js";
import { loQueNoEstaPresupuestado } from "../src/modules/controlObra/extraParaCobrar.js";
import { loQuePagamosNosotros, deDondeSaleLoNuestro } from "../src/modules/controlObra/cuentaBeneficios.js";

// El control guarda los rubros con IVA: 460 son 400 sin IVA, 10 luces a $40.
const LUZ = { id: 1, numero: 20, descripcion: "Luz empotrada", unidad: "u", cantidad: 10, total_base: 460, iva_pct: 15 };
const LAMPARA = { id: 2, numero: 21, descripcion: "Lámpara colgante", unidad: "u", cantidad: 3, total_base: 690, iva_pct: 15 };
const TUMBADO = { id: 3, numero: 30, descripcion: "Tumbado", unidad: "m2", cantidad: 100, total_base: 2300, iva_pct: 15 };
const GLOBAL = { id: 4, numero: 31, descripcion: "Instalación provisional", unidad: "glb", cantidad: 1, total_base: 1150, iva_pct: 15 };
const RUBROS = [LUZ, LAMPARA, TUMBADO, GLOBAL];
const por = ops => Object.fromEntries(ops.map(o => [o.id, o]));

test("30 luces a $25 contra 10 a $40: las cuatro, con lo que le cambia al cliente", () => {
  const ops = opcionesPara({ cantidad: 30, unidad: "u", monto: 750 }, [LUZ], { pct: 20 });
  assert.deepEqual(ops.map(o => o.id), ["mantiene", "reemplaza", "nuevo", "cantidad"]);
  const o = por(ops);
  assert.equal(o.mantiene.alCliente, 0);
  assert.equal(o.mantiene.queda, -350, "el cliente paga 10 ($400) y hay que comprar 30 ($750)");
  assert.equal(o.reemplaza.alCliente, 500, "entran $900 y salen $400");
  assert.equal(o.nuevo.alCliente, 900, "el rubro del contrato queda como está");
  assert.equal(o.cantidad.alCliente, 800, "20 de más, al precio firmado");
  assert.equal(o.cantidad.pierde, 0);
});

test("una lámpara más barata y menos: reemplazarla le descuenta al cliente", () => {
  const o = por(opcionesPara({ cantidad: 2, unidad: "u", monto: 50 }, [LAMPARA], { pct: 20 }));
  assert.equal(o.reemplaza.alCliente, 60 - 600);
  assert.equal(o.cantidad.alCliente, -200, "una de menos, al precio firmado");
  assert.deepEqual([o.mantiene.faltan, o.mantiene.vendido], [1, 400], "cubre 2 de 3: la otra se compra aparte");
});

test("si cada unidad de más cuesta más de lo que se cobra, se avisa cuánto se pierde", () => {
  const o = por(opcionesPara({ cantidad: 12, unidad: "u", monto: 600 }, [LUZ]));
  assert.equal(o.cantidad.pierde, 20);
});

test("«solo la cantidad» no se ofrece si no cambió o si miden cosas distintas", () => {
  const ids = (papel, r) => opcionesPara(papel, r).map(o => o.id);
  assert.deepEqual(ids({ cantidad: 10, unidad: "u", monto: 300 }, [LUZ]), ["mantiene", "reemplaza", "nuevo"]);
  assert.deepEqual(ids({ cantidad: 25, unidad: "m", monto: 900 }, [GLOBAL]), ["mantiene", "reemplaza", "nuevo"]);
  assert.deepEqual(ids({ cantidad: 2, unidad: "glb", monto: 900 }, [LUZ, LAMPARA]), ["mantiene", "reemplaza", "nuevo"]);
});

test("sin rubro: es nuevo, o reemplaza a uno que falta señalar", () => {
  const ops = opcionesPara({ cantidad: 1, unidad: "u", monto: 16 }, [], { pct: 20 });
  assert.deepEqual(ops.map(o => [o.id, o.alCliente]), [["mantiene", 0], ["reemplaza", null], ["nuevo", 19.2]]);
  assert.ok(ops[1].faltaElRubro);
});

// ── De la opción a la decisión guardada ──────────────────────────────────────
const comparar = (items, rubros = RUBROS) => {
  const h = loQueNoEstaPresupuestado(compararContraPresupuesto(items.map(segunLaOpcion), rubros));
  return [...h.todo, ...h.menos].map(x => [x.hallazgo, x.cantidad, x.rubro_id ?? null, decisionDe(x.opcion, x.hallazgo)]);
};
const renglon = (mas = {}) => ({ descripcion: "Luz nueva", unidad: "u", cantidad: 30, monto: 750, rubro_id: 1, ...mas });

test("lo que se elige al emparejar queda decidido en el análisis", () => {
  assert.deepEqual(comparar([renglon()]), [["mas_cantidad", 20, 1, null]], "sin elegir, queda por decidir");
  assert.deepEqual(comparar([renglon({ opcion: "cantidad" })]), [["mas_cantidad", 20, 1, "cobrar"]]);
  assert.deepEqual(comparar([renglon({ opcion: "reemplaza" })]), [["mas_cantidad", 20, 1, "reemplaza"]]);
  assert.deepEqual(comparar([renglon({ opcion: "mantiene" })]), [["mas_cantidad", 20, 1, "nuestro"]]);
  assert.deepEqual(comparar([renglon({ opcion: "nuevo" })]), [["nuevo", 30, null, "cobrar"]]);
  assert.deepEqual(comparar([renglon({ cantidad: 10, monto: 300, opcion: "mantiene" })]), [["bajo_precio", 10, 1, "eficiencia"]]);
});

test("un reemplazo es una diferencia aunque cueste y traiga lo mismo", () => {
  assert.deepEqual(comparar([renglon({ cantidad: 10, monto: 400 })]), []);
  assert.deepEqual(comparar([renglon({ cantidad: 10, monto: 400, opcion: "reemplaza" })]), [["bajo_precio", 10, 1, "reemplaza"]]);
});

test("dos renglones que reemplazan al mismo rubro entran los dos", () => {
  const ls = comparar([renglon({ opcion: "reemplaza" }), renglon({ descripcion: "Otra luz", cantidad: 4, monto: 400, opcion: "reemplaza" })]);
  assert.deepEqual(ls.map(l => [l[2], l[3]]), [[1, "reemplaza"], [1, "reemplaza"]]);
});

test("cada decisión se llama igual en las dos pantallas, y un descuento no dice «se cobra»", () => {
  assert.equal(comoSeLlama("cobrar", "menos_cantidad"), "Solo actualizar la cantidad");
  assert.equal(comoSeLlama("reemplaza", "bajo_precio"), "Reemplaza al rubro del contrato");
  assert.equal(comoSeLlama("nuestro", "mas_cantidad"), "Se mantiene el rubro del contrato");
  assert.equal(comoSeLlama("nuestro", "nuevo"), "Lo pagamos nosotros");
});

// ── Lo que movieron otras órdenes ────────────────────────────────────────────
const ordenes = [{ id: 1, codigo: "OC-01", estado: "aprobada" }, { id: 2, codigo: "OC-02", estado: "enviada" }, { id: 3, codigo: "OC-03", estado: "aprobada", anulada: true }];
const QUITAS = { ordenes, lineas: {
  1: [{ tipo: "quita", obra_rubro_id: 3, cantidad: 30 }, { tipo: "quita", obra_rubro_id: 2, cantidad: 3 }],
  2: [{ tipo: "aumenta", clase: "mas", obra_rubro_id: 1, cantidad: 5, descripcion: "Luz empotrada — 5 u de más" },
    { tipo: "aumenta", clase: "nuevo", obra_rubro_id: 3, cantidad: 7, descripcion: "Otra cosa" }],
  3: [{ tipo: "quita", obra_rubro_id: 1, cantidad: 9 }] } };

test("lo aprobado cuenta las órdenes, al precio firmado, y dice cuáles", () => {
  const [luz, lampara, tumbado, global] = contratoVigente(RUBROS, QUITAS);
  assert.deepEqual(loAprobado(luz), { cantidad: 15, unidad: "u", unitario: 40, total: 600 });
  assert.equal(porQueEsaCantidad(luz), "10 en el contrato · OC-02 le sumó 5 (sin aprobar todavía)");
  assert.deepEqual(loAprobado(tumbado), { cantidad: 70, unidad: "m2", unitario: 20, total: 1400 });
  assert.ok(yaSalio(lampara));
  assert.equal(global, GLOBAL, "el que nadie tocó vuelve igual");
});

test("una cotización por lo que queda ya no vuelve a descontar lo que sacó otra orden", () => {
  const tumbado = [{ descripcion: "Tumbado", unidad: "m2", cantidad: 70, monto: 1400, rubro_id: 3 }];
  assert.equal(comparar(tumbado).length, 1, "contra lo firmado daba 30 de menos");
  assert.deepEqual(comparar(tumbado, contratoVigente(RUBROS, QUITAS)), []);
});

test("los renglones con que una orden entra al control no se ofrecen: ya están contados", () => {
  const delControl = [{ id: 90, origen: "orden_cambio", orden_cambio_id: 1, descripcion: "(–) Tumbado · OC-01", cantidad: 30, total_base: -690, iva_pct: 15 },
    { id: 91, origen: "orden_cambio", orden_cambio_id: 2, descripcion: "Luz empotrada — 5 u de más · OC-02", cantidad: 5, total_base: 230, iva_pct: 15 },
    { id: 92, origen: "orden_cambio", orden_cambio_id: 2, descripcion: "Otra cosa · OC-02", cantidad: 7, total_base: 100, iva_pct: 15 }];
  assert.deepEqual(contratoVigente([...RUBROS, ...delControl], QUITAS).map(r => r.id), [1, 2, 3, 4, 92]);
});

test("si otra orden movió el rubro después de leer, se avisa con los dos números y no se cambia solo", () => {
  const hoy = contratoVigente(RUBROS, QUITAS);
  const l = { id: 1, hallazgo: "mas_cantidad", obra_rubro_id: 3, cantidad: 10, unidad: "m2", monto: 200, cantidad_papel: 110, monto_papel: 2200 };
  assert.equal(cambioDesdeQueSeLeyo(l, hoy[2]).hoy.cantidad, 40);
  assert.equal(cambioDesdeQueSeLeyo({ ...l, cantidad_papel: 70, monto_papel: 1400 }, hoy[2]).hoy, null, "ya no hay diferencia");
  assert.equal(cambioDesdeQueSeLeyo({ ...l, cantidad: 40 }, hoy[2]), null);
  assert.equal(cambioDesdeQueSeLeyo({ ...l, orden_cambio_id: 5 }, hoy[2]), null, "lo que ya salió no se revisa");
  assert.equal(cambioDesdeQueSeLeyo(l, TUMBADO), null);
  // Un renglón que ya salió en la OC-02 se lee contra lo que había antes de ella.
  assert.equal(contratoVigente(RUBROS, QUITAS, { antesDe: 2 })[0].cantidad, 10);
});

// ── La orden, antes de crearla ───────────────────────────────────────────────
const linea = (id, mas) => ({ id, unidad: "u", decision: "cobrar", orden_cambio_id: null, precio_unitario: null, ...mas });
const DECIDIDAS = [
  linea(1, { hallazgo: "mas_cantidad", obra_rubro_id: 1, descripcion: "Luz — 20 u de más", cantidad: 20, monto: 500, texto_papel: "Luz", cantidad_papel: 30, monto_papel: 750 }),
  linea(2, { hallazgo: "menos_cantidad", decision: "reemplaza", obra_rubro_id: 2, descripcion: "Lámpara — 1 u de menos", cantidad: 1, monto: 25,
    texto_papel: "Lámpara chica", unidad_papel: "u", cantidad_papel: 2, monto_papel: 50 }),
  linea(3, { hallazgo: "menos_cantidad", obra_rubro_id: 3, descripcion: "Tumbado — 30 m2 de menos", unidad: "m2", cantidad: 30, monto: 450 }),
  linea(4, { hallazgo: "nuevo", obra_rubro_id: null, descripcion: "Transporte", cantidad: 1, monto: 10 }),
  linea(5, { hallazgo: "mas_cantidad", decision: "nuestro", obra_rubro_id: 4, descripcion: "x", cantidad: 1, monto: 10 }),
  linea(6, { hallazgo: "nuevo", obra_rubro_id: null, descripcion: "ya salió", cantidad: 1, monto: 10, orden_cambio_id: 9 }),
];

test("cada partida con lo aprobado al lado, en cuánto queda, y el neto", () => {
  const o = laProximaOrden(DECIDIDAS, { rubros: RUBROS, pct: 20 });
  assert.deepEqual(o.elegidas.map(l => l.id), [1, 2, 3, 4]);
  assert.deepEqual(o.filas.map(f => [f.partida.descripcion, f.antes?.cantidad ?? null, f.cambio.cantidad, f.cambio.unitario, f.cambio.total, f.queda?.cantidad ?? null]), [
    ["Luz — 20 u de más", 10, 20, 40, 800, 30],
    ["Transporte", null, 1, 12, 12, null],
    ["Lámpara chica", null, 2, 30, 60, null],
    ["Tumbado — 30 m2 de menos", 100, -30, 20, -600, 70],
    ["Lámpara colgante", 3, -3, 200, -600, 0],
  ]);
  assert.deepEqual([o.suma, o.resta, o.neto], [872, 1200, -328]);
  assert.deepEqual([o.filas[2].enLugarDe, o.filas[4].loReemplaza, o.filas[0].enLugarDe], ["21 Lámpara colgante", "Lámpara chica", undefined]);
  assert.equal(o.filas.length, o.partidas.length, "la tabla es la orden, renglón por renglón");
});

test("cada renglón de la orden sabe de qué diferencia salió: ahí se cambia", () => {
  const o = laProximaOrden(DECIDIDAS, { rubros: RUBROS, pct: 20 });
  assert.deepEqual(o.filas.map(f => f.deLinea), [1, 4, 2, 3, 2], "lo que reemplaza y lo que sale son la misma decisión");
});

test("un rubro que ya movió otra orden parte de lo que queda, y vuelve al precio firmado", () => {
  const hoy = contratoVigente(RUBROS, QUITAS);
  const o = laProximaOrden([DECIDIDAS[0], linea(7, { hallazgo: "mas_cantidad", obra_rubro_id: 2, descripcion: "Lámpara", cantidad: 2, monto: 50 })], { rubros: hoy });
  assert.deepEqual(o.filas.map(f => [f.antes.cantidad, f.queda.cantidad, f.cambio.unitario]), [[15, 35, 40], [0, 2, 200]]);
});

test("un reemplazo sin precio en el contrato no se arma", () => {
  const o = laProximaOrden([{ ...DECIDIDAS[1], obra_rubro_id: 99 }], { rubros: RUBROS });
  assert.equal(o.sinArmar.length, 1);
});

// ── Se mantiene el rubro: lo que llega a Beneficios ──────────────────────────
test("mantener el rubro con más cantidad es el contrato entero contra el papel entero", () => {
  const l = { hallazgo: "mas_cantidad", decision: "nuestro", obra_rubro_id: 1, descripcion: "Luz", unidad: "u", cantidad: 20, monto: 500, unidad_papel: "u", cantidad_papel: 30, monto_papel: 750 };
  const s = deDondeSaleLoNuestro(l, RUBROS);
  assert.deepEqual([s.vendido, s.cuesta, s.queda], [400, 750, -350], "antes decía $300 a favor de 20 luces que nadie paga");
  const f = loQuePagamosNosotros(l, RUBROS);
  assert.deepEqual([f.presupuestado, f.real, f.cantidad], [400, 750, 10]);
});

test("con menos cantidad, la parte que cubre; si miden distinto, total contra total", () => {
  const l = { hallazgo: "menos_cantidad", decision: "nuestro", obra_rubro_id: 2, cantidad: 1, monto: 25, unidad: "u", unidad_papel: "u", cantidad_papel: 2, monto_papel: 50 };
  const s = deDondeSaleLoNuestro(l, RUBROS);
  assert.deepEqual([s.vendido, s.cuesta], [400, 50]);
  const g = deDondeSaleLoNuestro({ ...l, hallazgo: "mas_cantidad", obra_rubro_id: 4, unidad_papel: "m", cantidad_papel: 25, monto_papel: 900 }, RUBROS);
  assert.deepEqual([g.vendido, g.cuesta], [1000, 900]);
});

test("lo que suma otra orden deja su margen por su lado: acá no se cuenta", () => {
  const medidos = paraMedirBeneficios(RUBROS, QUITAS);
  assert.deepEqual([medidos[0].cantidad, medidos[0]._aumento, medidos[0]._queda], [10, 5, 10]);
  const l = { hallazgo: "subio_precio", decision: "nuestro", obra_rubro_id: 1, cantidad: 15, monto: 75, unidad: "u", unidad_papel: "u", cantidad_papel: 15, monto_papel: 675 };
  const s = deDondeSaleLoNuestro(l, medidos);
  assert.deepEqual([s.vendido, s.cuesta], [400, 450]);
  // Trae 12 de los 15: alcanza para los 10 firmados, y 2 son de la otra orden.
  const m = deDondeSaleLoNuestro({ ...l, hallazgo: "menos_cantidad", cantidad: 3, cantidad_papel: 12, monto_papel: 300 }, medidos);
  assert.deepEqual([m.vendido, m.cuesta], [400, 250]);
});

test("Beneficios mide contra lo firmado: solo una orden aprobada le baja la cantidad", () => {
  const l = { hallazgo: "mas_cantidad", decision: "nuestro", obra_rubro_id: 3, cantidad: 20, monto: 300, unidad: "m2", unidad_papel: "m2", cantidad_papel: 90, monto_papel: 1350 };
  const aprobada = paraMedirBeneficios(RUBROS, QUITAS);
  assert.deepEqual([aprobada[2].cantidad, aprobada[2]._queda], [100, 70]);
  const s = deDondeSaleLoNuestro(l, aprobada);
  assert.deepEqual([s.vendido, s.cuesta], [1400, 1350], "quedan 70 aprobados y hay que comprar 90");
  const borrador = { ordenes: [{ id: 1, codigo: "OC-01", estado: "borrador" }], lineas: QUITAS.lineas };
  assert.equal(paraMedirBeneficios(RUBROS, borrador)[2]._queda, 100);
  assert.equal(paraMedirBeneficios(RUBROS, null)[2], TUMBADO, "sin órdenes, el rubro tal cual");
});

test("reemplazar por algo más barato también va a la orden, y el cliente paga menos", () => {
  const l = linea(8, { hallazgo: "bajo_precio", decision: "reemplaza", obra_rubro_id: 1, descripcion: "Luz — bajó de precio", cantidad: 10, monto: 150,
    texto_papel: "Luz sencilla", unidad_papel: "u", cantidad_papel: 10, monto_papel: 250 });
  const o = laProximaOrden([l], { rubros: RUBROS, pct: 20 });
  assert.deepEqual(o.filas.map(f => [f.partida.descripcion, f.partida.tipo, f.cambio.total]), [["Luz sencilla", "aumenta", 300], ["Luz empotrada", "quita", -400]]);
  assert.equal(o.neto, -100);
});

// ── Se decide una sola vez: lo guardado abre la misma tarjeta ────────────────
test("lo que se eligió al leer vuelve marcado al abrir «cambiar», en las cuatro", () => {
  const papel = { cantidad: 30, unidad: "u", monto: 750 };
  const guardadaCon = (opcion, hallazgo) => ({ decision: decisionDe(opcion, hallazgo), hallazgo });
  for (const { id } of opcionesPara(papel, [LUZ])) {
    // «Es un rubro nuevo» lo separa del contrato: queda sin rubro y como trabajo nuevo.
    assert.equal(opcionDeLaLinea(guardadaCon(id, id === "nuevo" ? "nuevo" : "mas_cantidad")), id);
  }
  assert.equal(opcionDeLaLinea({ decision: "reemplaza", hallazgo: "nuevo" }), "reemplaza");
  assert.equal(opcionDeLaLinea({ decision: "eficiencia", hallazgo: "bajo_precio" }), "mantiene");
  for (const decision of ["pendiente", "no_se_paga", "incluido"]) assert.equal(opcionDeLaLinea({ decision, hallazgo: "nuevo" }), null);
});

test("la tarjeta guardada muestra el papel entero, no solo la diferencia", () => {
  const l = DECIDIDAS[0];
  const p = papelDeLaLinea(l);
  assert.deepEqual([p.descripcion, p.cantidad, p.monto, p.precio, p.opcion], ["Luz", 30, 750, null, "cantidad"]);
  assert.deepEqual(opcionesPara(p, [LUZ], { pct: 20 }).map(o => o.alCliente), [0, 500, 900, 800], "las mismas cuentas que al leer");
  assert.equal(papelDeLaLinea({ ...l, monto_papel: null }), null, "una lectura vieja no inventa el papel");
  assert.equal(papelDeLaLinea(DECIDIDAS[3]).monto, 10, "lo nuevo es todo diferencia: el papel es eso mismo");
});

test("con un precio al cliente puesto a mano, las opciones salen a ese precio", () => {
  const o = por(opcionesPara({ cantidad: 30, unidad: "u", monto: 750, precio: 35 }, [LUZ], { pct: 20 }));
  assert.deepEqual([o.nuevo.alCliente, o.reemplaza.alCliente, o.cantidad.alCliente], [1050, 650, 800], "la cantidad sigue al precio firmado");
});

test("lo que calza no cuenta como «falta elegir»", () => {
  assert.equal(noHayDiferencia({ cantidad: 10, unidad: "u", monto: 400 }, [LUZ]), true);
  assert.equal(noHayDiferencia({ cantidad: 10, unidad: "u", monto: 300 }, [LUZ]), false, "a otro precio hay algo que mirar");
  assert.equal(noHayDiferencia({ cantidad: 12, unidad: "u", monto: 480 }, [LUZ]), false);
  assert.equal(noHayDiferencia({ cantidad: 1, unidad: "glb", monto: 1000 }, [LUZ, LAMPARA]), true, "contra varios, el total contra la suma");
  assert.equal(noHayDiferencia({ cantidad: 1, unidad: "u", monto: 10 }, []), false, "sin rubro es trabajo nuevo");
});
