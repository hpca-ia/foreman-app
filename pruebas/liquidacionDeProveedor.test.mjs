// La liquidación de un proveedor contra el presupuesto con órdenes: qué
// renglón actualiza una cantidad, cuál entra como rubro nuevo en alerta, y qué
// se cobra de cada uno.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { presupuestoActualizado } from "../src/modules/controlObra/presupuestoActualizado.js";
import { liquidacion, costosDe } from "../src/modules/controlObra/liquidacion.js";
import {
  IGUAL, OTRO_PRECIO, NUEVO, APLICADA, POR_DECIDIR, SE_COBRA, ANULADA,
  precioAlCliente, pctEntre, pctDelRubro, pctDelPresupuesto, mismoPrecio, mismoTexto, pctEscrito, renglonDelPapel, destinosDe, clasificar,
  pctInicial, pctDe, ejecutadoQueDeja, rubrosDeLasLiquidaciones, sumaDeNuevos, rubrosEnDiscusion, rubrosCambiados, resumenDe, loQueVaAHacer,
  SIN_EJECUTAR, esSinEjecutar, noVienen, renglonesSinEjecutar, delMismoPrecio, rubrosSinEjecutar, clavesDeLaCotizacion, marcadosPara,
} from "../src/modules/controlObra/liquidacionDeProveedor.js";

const c2 = v => Math.round(v * 100) / 100;
// Un rubro como está en el control: el total con IVA y el precio al centavo.
const rubro = (id, descripcion, cantidad, costo, pct = 20, extra = {}) => {
  const precio = costo == null ? pct : c2(costo * (1 + pct / 100));
  return {
    id, numero: id, descripcion, unidad: "m2", cantidad, costo_unitario: costo, precio_unitario: precio,
    total_base: c2(cantidad * precio * 1.15), iva_pct: 15, capitulo: "OBRA", capitulo_orden: 1, orden: id, origen: "base", ...extra,
  };
};
// Un contrato chico, armado como el del caso real: cada rubro con lo que cobra
// el proveedor y su 20 %, una puerta vendida al costo y un rubro sin costo.
const rubros = [
  rubro(1, "Pintura de paredes", 47.7, 3.2),
  rubro(2, "Pared de gypsum doble cara", 10.9, 25.38),
  rubro(3, "Puerta de vidrio templado", 1, 750, 0),
  rubro(4, "Punto de iluminación", 30, 2.86),
  rubro(5, "Limpieza final", 1, null, 90),
];
const obra = { id: 14, honorarios_pct: null };
const matriz = presupuestoActualizado({ rubros, ordenes: [], lineasDeOrdenes: {}, obra });
const { destinos } = destinosDe({ matriz, rubros });

test("el precio al cliente es lo del proveedor más su porcentaje, al centavo", () => {
  assert.equal(precioAlCliente(25.38, 20), 30.46);
  assert.equal(precioAlCliente(27, 20), 32.4);
  assert.equal(precioAlCliente(750, 0), 750);
  assert.equal(precioAlCliente(40, 12.5), 45);
});

test("el porcentaje de un rubro es el número redondo que da su precio, no la división", () => {
  // $2,86 más 20 % quedó en $3,43: la división da 19,93 %.
  assert.equal(pctDelRubro(rubros[3]), 20);
  assert.equal(pctDelRubro(rubros[1]), 20);
  assert.equal(pctDelRubro(rubros[2]), 0);
  assert.equal(pctDelRubro(rubros[4]), null, "sin costo no se sabe");
  assert.equal(pctDelRubro(rubro(9, "Otro", 2, 40, 12.5)), 12.5);
  assert.equal(pctDelRubro({ ...rubro(9, "Bajo el costo", 2, 40, 0), precio_unitario: 30, total_base: c2(2 * 30 * 1.15) }), null);
  assert.equal(pctEntre(85.67, 102.8), 20);
  assert.equal(pctEntre(null, 30), null);
});

test("el porcentaje del presupuesto es el que más se repite, y sin costos no hay ninguno", () => {
  assert.equal(pctDelPresupuesto(rubros), 20);
  assert.equal(pctDelPresupuesto([rubros[4]]), null);
  assert.equal(pctDelPresupuesto([]), null);
});

test("mismo precio: al centavo del unitario, o el mismo total con otro redondeo", () => {
  assert.equal(mismoPrecio({ costo: 25.38, cantidad: 11.5 }, 25.38), true);
  assert.equal(mismoPrecio({ costo: 25.3798, cantidad: 10.9 }, 25.38), true);
  assert.equal(mismoPrecio({ costo: 27, cantidad: 11.5 }, 25.38), false);
  assert.equal(mismoPrecio({ costo: 25.39, cantidad: 0.4 }, 25.38), false, "un centavo de diferencia en el unitario es otro precio");
  assert.equal(mismoPrecio({ costo: 3.2, cantidad: 52 }, null), null, "sin costo cargado no se sabe");
  // Una cantidad chica no vuelve igual un precio que no se parece.
  assert.equal(mismoPrecio({ costo: 30, cantidad: 0.001 }, 25.38), false);
});

test("lo escrito en la casilla del porcentaje", () => {
  assert.equal(pctEscrito(""), null);
  assert.equal(pctEscrito("20"), 20);
  assert.equal(pctEscrito("12,5"), 12.5);
  assert.equal(pctEscrito("-3"), null);
  assert.equal(pctEscrito("abc"), null);
  assert.equal(pctEscrito(0), 0);
});

test("un renglón del papel sale con su unitario; un global sin cantidad es una unidad", () => {
  assert.deepEqual(renglonDelPapel({ descripcion: " Pintura de paredes ", unidad: "m2", cantidad: 52, monto: 166.4, clave: 1, porTexto: true }),
    { descripcion: "Pintura de paredes", unidad: "m2", cantidad: 52, costo: 3.2, clave: "1", porTexto: true, porParecido: false });
  const g = renglonDelPapel({ descripcion: "Desalojo", monto: 80 });
  assert.equal(g.cantidad, 1); assert.equal(g.costo, 80); assert.equal(g.clave, null);
});

test("se liquida contra los renglones que se miden: los del contrato, con su costo y su precio", () => {
  assert.deepEqual(destinos.map(d => d.clave), ["1", "2", "3", "4", "5"]);
  assert.deepEqual(destinos[1], { clave: "2", numero: "2", descripcion: "Pared de gypsum doble cara", unidad: "m2",
    cantidad: 10.9, precio: 30.46, costo: 25.38, rubroId: 2, deOrden: false, capitulo: "OBRA" });
  assert.equal(destinos[4].costo, null, "el que no tiene costo cargado lo dice");
});

test("lo que agregó una orden aprobada también es un renglón contra el que se liquida", () => {
  const ordenes = [{ id: 1, numero: 1, codigo: "OC-01", titulo: "Cielo raso", estado: "aprobada" },
    { id: 2, numero: 2, codigo: "OC-02", titulo: "Sin firmar", estado: "enviada" }];
  const lineasDeOrdenes = {
    1: [
      { id: 11, tipo: "aumenta", clase: "nuevo", item: "ADIC-01", descripcion: "Cielo raso de gypsum", unidad: "m2", cantidad: 30, precio_unitario: 24 },
      { id: 12, tipo: "aumenta", clase: "mas", obra_rubro_id: 1, rubro_codigo: "1", descripcion: "Pintura de paredes", unidad: "m2", cantidad: 10, precio_unitario: 3.84 },
    ],
    2: [{ id: 21, tipo: "aumenta", clase: "nuevo", item: "ADIC-02", descripcion: "Letrero", unidad: "u", cantidad: 1, precio_unitario: 500 }],
  };
  // En el control, lo de una orden es un rubro aparte, en el capítulo de su orden.
  const conOrden = [...rubros,
    rubro(60, "Cielo raso de gypsum · OC-01", 30, 20, 20, { origen: "orden_cambio", orden_cambio_id: 1 }),
    rubro(61, "Pintura de paredes · OC-01", 10, 3.2, 20, { origen: "orden_cambio", orden_cambio_id: 1 })];
  const m = presupuestoActualizado({ rubros: conOrden, ordenes, lineasDeOrdenes, obra });
  const d = destinosDe({ matriz: m, rubros: conOrden, ordenes, lineasDeOrdenes });
  assert.deepEqual(d.destinos.map(x => x.clave), ["1", "2", "3", "4", "5", "o1-11"], "lo que espera firma no se mide");
  const delBloque = d.destinos[5];
  assert.equal(delBloque.deOrden, true); assert.equal(delBloque.costo, 20); assert.equal(delBloque.precio, 24); assert.equal(delBloque.rubroId, 60);
  assert.equal(d.destinos[0].cantidad, 57.7, "el rubro del contrato, con lo que la orden le sumó");
  // NOVA empareja contra los rubros del control: cada uno va a su renglón.
  assert.equal(d.claveDelRubro["60"], "o1-11");
  assert.equal(d.claveDelRubro["61"], "1", "el «de más» va al renglón del rubro que agranda");
  assert.equal(d.claveDelRubro["2"], "2");
});

const papel = [
  { descripcion: "Pintura de paredes", unidad: "m2", cantidad: 52, costo: 3.2, clave: "1" },
  { descripcion: "Pared de gypsum doble cara", unidad: "m2", cantidad: 11.5, costo: 27, clave: "2" },
  { descripcion: "Punto eléctrico adicional", unidad: "u", cantidad: 3, costo: 40, clave: null },
  { descripcion: "Puerta de vidrio templado 10 mm", unidad: "u", cantidad: 1, costo: 780, clave: "3" },
  { descripcion: "LIMPIEZA FINAL.", unidad: "glb", cantidad: 1, costo: 75, clave: "5" },
];

test("cada renglón es igual, de otro precio o nuevo", () => {
  const c = clasificar(papel, destinos);
  assert.deepEqual(c.map(x => x.clase), [IGUAL, OTRO_PRECIO, NUEVO, OTRO_PRECIO, IGUAL]);
  assert.equal(c[0].monto, 166.4);
  assert.equal(c[0].textoDistinto, false);
  assert.equal(c[1].destino.costo, 25.38);
  assert.equal(c[2].destino, null);
  assert.equal(c[3].textoDistinto, true, "el texto del papel no es el del rubro");
  // Sin costo cargado no se pudo comparar el precio: va como igual, y se dice.
  assert.equal(c[4].sinCosto, true);
  assert.equal(c[4].textoDistinto, false, "mayúsculas y puntos no hacen otro texto");
  assert.equal(mismoTexto("Punto de iluminación", "PUNTO DE ILUMINACION"), true);
});

test("un renglón del presupuesto que ya no está deja al del papel como nuevo", () => {
  const c = clasificar([{ descripcion: "Algo", cantidad: 2, costo: 10, clave: "999" }], destinos);
  assert.equal(c[0].clase, NUEVO); assert.equal(c[0].clave, null);
});

test("el porcentaje con que nace un rubro nuevo: el de su rubro si es de otro precio, si no el general", () => {
  const c = clasificar(papel, destinos);
  assert.equal(pctInicial(c[1], 20), 20);
  assert.equal(pctInicial(c[3], 20), 0, "la puerta se vendió al costo: no pasa a tener 20 %");
  assert.equal(pctInicial(c[2], 20), 20);
  assert.equal(pctInicial(c[2], null), null, "sin porcentaje del presupuesto no se inventa uno");
  assert.equal(pctDe({ pct: 15 }, { pct: 20 }), 15);
  assert.equal(pctDe({ pct: null }, { pct: 20 }), 20);
  assert.equal(pctDe({ pct: 0 }, { pct: 20 }), 0, "cero es un porcentaje, no un vacío");
});

test("antes de aplicar se ve qué va a quedar ejecutado en cada rubro", () => {
  const c = clasificar([...papel, { descripcion: "Pintura de paredes", unidad: "m2", cantidad: 3, costo: 3.2, clave: "1" }], destinos);
  const v = loQueVaAHacer(c, { 1: 40 }, {});
  assert.deepEqual(v.porRubro["1"], { antes: 40, delPapel: 55, seSuma: false, queda: 55 });
  assert.deepEqual(v.porRubro["5"], { antes: null, delPapel: 1, seSuma: false, queda: 1 });
  assert.equal(v.iguales, 3); assert.equal(v.otroPrecio, 2); assert.equal(v.nuevos, 1);
  // Si la liquidación es parcial, se suma a lo que ya estaba medido.
  assert.equal(loQueVaAHacer(c, { 1: 40 }, { 1: true }).porRubro["1"].queda, 95);
  // Sin nada medido antes no hay a qué sumar.
  assert.equal(loQueVaAHacer(c, {}, { 1: true }).porRubro["1"].seSuma, false);
});

const linea = (id, clase, estado, cantidad, rubroId, extra = {}) => ({
  id, clase, estado, cantidad, clave: rubroId == null ? null : String(rubroId), obra_rubro_id: rubroId, costo_unitario: 10, descripcion: `Renglón ${id}`, ejecutado_antes: null, se_suma: false, pct: null, ...extra,
});

test("lo ejecutado que deja la liquidación: los iguales suman su cantidad", () => {
  const q = ejecutadoQueDeja([
    linea(1, IGUAL, APLICADA, 52, 1),
    linea(2, IGUAL, APLICADA, 3, 1),
    linea(3, NUEVO, POR_DECIDIR, 3, null),
  ]);
  assert.deepEqual(q, { 1: { cantidad: 55, antes: null } });
});

test("lo ejecutado que deja: reemplaza lo que había, o se suma si así se pidió", () => {
  assert.deepEqual(ejecutadoQueDeja([linea(1, IGUAL, APLICADA, 52, 1, { ejecutado_antes: 40 })]), { 1: { cantidad: 52, antes: 40 } });
  assert.deepEqual(ejecutadoQueDeja([linea(1, IGUAL, APLICADA, 52, 1, { ejecutado_antes: 40, se_suma: true })]), { 1: { cantidad: 92, antes: 40 } });
});

test("un rubro de otro precio: por decidir o cambiado no le escribe nada al del contrato; si se anula le pasa la cantidad", () => {
  const por = ejecutadoQueDeja([linea(1, OTRO_PRECIO, POR_DECIDIR, 11.5, 2)]);
  assert.deepEqual(por, { 2: { cantidad: null, antes: null } }, "sigue sin medir: se liquida por lo vigente");
  const cobra = ejecutadoQueDeja([linea(1, OTRO_PRECIO, SE_COBRA, 11.5, 2)]);
  assert.deepEqual(cobra, { 2: { cantidad: null, antes: null } }, "no se le escribe un cero: Beneficios lo leería como trabajo sin hacer");
  // Y lo que alguien había escrito a mano sigue ahí.
  assert.deepEqual(ejecutadoQueDeja([linea(1, OTRO_PRECIO, SE_COBRA, 11.5, 2, { ejecutado_antes: 9 })]), { 2: { cantidad: 9, antes: 9 } });
  const anula = ejecutadoQueDeja([linea(1, OTRO_PRECIO, ANULADA, 11.5, 2)]);
  assert.deepEqual(anula, { 2: { cantidad: 11.5, antes: null } }, "vale el del contrato, por lo que liquidó el proveedor");
  // Volver atrás una decisión deja el rubro como estaba antes de la liquidación.
  assert.deepEqual(ejecutadoQueDeja([linea(1, OTRO_PRECIO, POR_DECIDIR, 11.5, 2, { ejecutado_antes: 9 })]), { 2: { cantidad: 9, antes: 9 } });
});

test("el mismo rubro con un renglón igual y otro de otro precio", () => {
  const dos = [linea(1, IGUAL, APLICADA, 5, 2), linea(2, OTRO_PRECIO, POR_DECIDIR, 6.5, 2)];
  assert.equal(ejecutadoQueDeja(dos)["2"].cantidad, 5);
  dos[1].estado = ANULADA;
  assert.equal(ejecutadoQueDeja(dos)["2"].cantidad, 11.5);
  dos[1].estado = SE_COBRA;
  assert.equal(ejecutadoQueDeja(dos)["2"].cantidad, 5);
});

test("un renglón igual que se saca, o la liquidación entera anulada, devuelven el rubro a como estaba", () => {
  assert.deepEqual(ejecutadoQueDeja([linea(1, IGUAL, ANULADA, 52, 1, { ejecutado_antes: 40 })]), { 1: { cantidad: 40, antes: 40 } });
  assert.deepEqual(ejecutadoQueDeja([linea(1, IGUAL, ANULADA, 52, 1)]), { 1: { cantidad: null, antes: null } });
  assert.deepEqual(ejecutadoQueDeja([linea(1, IGUAL, APLICADA, 52, 1, { ejecutado_antes: 40 }), linea(2, OTRO_PRECIO, SE_COBRA, 3, 2)], { anulada: true }),
    { 1: { cantidad: 40, antes: 40 }, 2: { cantidad: null, antes: null } });
});

const liquidaciones = [
  { id: 7, proveedor: "Acabados del Valle", pct: 20, anulada: false, lineas: [
    linea(1, IGUAL, APLICADA, 52, 1, { costo_unitario: 3.2 }),
    linea(2, OTRO_PRECIO, POR_DECIDIR, 11.5, 2, { costo_unitario: 27, descripcion: "Pared de gypsum doble cara" }),
    linea(3, NUEVO, SE_COBRA, 3, null, { costo_unitario: 40, descripcion: "Punto eléctrico adicional", decidido_nombre: "Dirección" }),
    linea(4, OTRO_PRECIO, ANULADA, 1, 3, { costo_unitario: 780, pct: 0 }),
  ] },
  { id: 8, proveedor: "Otra", pct: 10, anulada: true, lineas: [linea(9, NUEVO, SE_COBRA, 1, null, { costo_unitario: 500 })] },
];

test("los rubros nuevos de la matriz: numerados, con su precio y sin los de una liquidación anulada", () => {
  const nuevos = rubrosDeLasLiquidaciones(liquidaciones);
  assert.deepEqual(nuevos.map(x => [x.numero, x.estado, x.precio, x.total, x.pct, x.pctPropio]), [
    ["ADC.01", POR_DECIDIR, 32.4, 372.6, 20, false],
    ["ADC.02", SE_COBRA, 48, 144, 20, false],
    ["ADC.03", ANULADA, 780, 780, 0, true],
  ]);
  assert.equal(nuevos[0].proveedor, "Acabados del Valle");
  assert.deepEqual(sumaDeNuevos(nuevos), { seCobra: 144, porDecidir: 372.6, cuantosSeCobran: 1, cuantosPorDecidir: 1, cuantosAnulados: 1 });
  assert.deepEqual(rubrosEnDiscusion(liquidaciones), { 2: "Acabados del Valle" });
  assert.deepEqual(resumenDe(liquidaciones[0]), { renglones: 4, aplicadas: 1, sinEjecutar: 0, porDecidir: 1, seCobran: 1, anuladas: 1 });
});

test("la liquidación suma lo nuevo que se cobra, y lo que está por decidir va aparte", () => {
  const sin = liquidacion({ matriz, ejecutado: {}, modalidad: "rubros", costos: costosDe(rubros) });
  const con = liquidacion({ matriz, ejecutado: {}, modalidad: "rubros", costos: costosDe(rubros), deProveedor: rubrosDeLasLiquidaciones(liquidaciones) });
  assert.equal(con.totales.nuevos, 144);
  assert.equal(con.totales.porDecidir, 372.6);
  assert.equal(con.totales.porDecidirConIva, 428.49);
  assert.equal(con.totales.liquidacion, c2(sin.totales.liquidacion + 144));
  assert.equal(con.totales.conIva, c2(sin.totales.conIva + 144 * 1.15));
  // La diferencia de cantidades sigue siendo solo la de cantidades.
  assert.equal(con.totales.diferencia, sin.totales.diferencia);
  // Sin rubros nuevos, la cuenta es la de siempre.
  assert.equal(sin.totales.nuevos, 0); assert.equal(sin.totales.porDecidir, 0);
  // Llave en mano: lo que se decidió cobrar también entra, es trabajo que el contrato no tenía.
  const llave = liquidacion({ matriz, ejecutado: {}, modalidad: "llave_en_mano", deProveedor: rubrosDeLasLiquidaciones(liquidaciones) });
  assert.equal(llave.totales.liquidacion, c2(sin.totales.vigente + 144));
});

// El rubro del contrato que se cambió por uno nuevo: la pared de gypsum, que
// el proveedor liquidó a 27 en vez de 25,38.
const cambiada = estado => [{ id: 7, proveedor: "Acabados del Valle", pct: 20, anulada: false, lineas: [
  linea(2, OTRO_PRECIO, estado, 11.5, 2, { costo_unitario: 27, descripcion: "Pared de gypsum doble cara" }),
] }];

test("«se cambia»: el rubro del contrato deja de cobrarse y entra el nuevo, sin cobrar dos veces", () => {
  const sin = liquidacion({ matriz, ejecutado: {}, modalidad: "rubros", costos: costosDe(rubros) });
  assert.deepEqual(rubrosCambiados(cambiada(POR_DECIDIR)), {}, "por decidir todavía no cambia nada");
  assert.deepEqual(rubrosCambiados(cambiada(ANULADA)), {});
  const q = cambiada(SE_COBRA);
  assert.deepEqual(rubrosCambiados(q), { 2: { numeros: ["ADC.01"], proveedor: "Acabados del Valle", conCantidad: false } });
  const con = liquidacion({ matriz, ejecutado: {}, modalidad: "rubros", costos: costosDe(rubros),
    deProveedor: rubrosDeLasLiquidaciones(q), cambiados: rubrosCambiados(q) });
  // 10,9 × 30,46 = 332,02 del contrato salen; 11,5 × 32,40 = 372,60 entran.
  assert.equal(con.porFila["2"].cobra, 0);
  assert.equal(con.porFila["2"].reemplazado, true);
  assert.equal(con.totales.reemplazado, 332.02);
  assert.equal(con.totales.nuevos, 372.6);
  assert.equal(con.totales.deNuevos, 40.58);
  assert.equal(con.totales.contraElVigente, 40.58);
  assert.equal(con.totales.liquidacion, c2(sin.totales.liquidacion + 40.58));
  // No es una diferencia de cantidad: Diferencias no lo lista como trabajo sin hacer.
  assert.equal(con.totales.diferencia, 0);
  assert.deepEqual(con.diferencias, []);
  assert.deepEqual(con.deltas, {});
  // Lo que alguien había escrito a mano en ese rubro no se cobra encima del nuevo.
  const conMano = liquidacion({ matriz, ejecutado: { 2: 10 }, modalidad: "rubros", costos: costosDe(rubros),
    deProveedor: rubrosDeLasLiquidaciones(q), cambiados: rubrosCambiados(q) });
  assert.equal(conMano.totales.liquidacion, con.totales.liquidacion);
  // Llave en mano: tampoco se cobra dos veces.
  const llave = liquidacion({ matriz, ejecutado: {}, modalidad: "llave_en_mano",
    deProveedor: rubrosDeLasLiquidaciones(q), cambiados: rubrosCambiados(q) });
  assert.equal(llave.totales.liquidacion, c2(sin.totales.vigente + 40.58));
  // Quien no sabe de las liquidaciones (Beneficios, Diferencias) ve el rubro como estaba.
  assert.deepEqual(ejecutadoQueDeja(q[0].lineas), { 2: { cantidad: null, antes: null } });
});

test("«se cambia» una parte: lo que el papel trajo al precio del contrato se cobra por el rubro del contrato", () => {
  const q = [{ id: 7, proveedor: "Acabados del Valle", pct: 20, anulada: false, lineas: [
    linea(1, IGUAL, APLICADA, 8, 2, { costo_unitario: 25.38 }),
    linea(2, OTRO_PRECIO, SE_COBRA, 3.5, 2, { costo_unitario: 27 }),
  ] }];
  assert.equal(rubrosCambiados(q)["2"].conCantidad, true);
  assert.equal(ejecutadoQueDeja(q[0].lineas)["2"].cantidad, 8);
  const con = liquidacion({ matriz, ejecutado: { 2: 8 }, modalidad: "rubros", costos: costosDe(rubros),
    deProveedor: rubrosDeLasLiquidaciones(q), cambiados: rubrosCambiados(q) });
  // 8 × 30,46 por el del contrato, y 3,5 × 32,40 por el nuevo.
  assert.equal(con.porFila["2"].cobra, c2(332.02 + c2(-2.9 * 30.46)));
  assert.equal(con.porFila["2"].reemplazado, undefined);
  assert.equal(con.totales.reemplazado, 0);
  assert.equal(con.totales.nuevos, 113.4);
  assert.equal(con.totales.diferencia, c2(-2.9 * 30.46));
});

test("con honorarios, lo que se cambia arrastra el honorario de la diferencia y no el del rubro entero", () => {
  const conHonorarios = [...rubros.slice(0, 2),
    { ...rubro(9, "Honorarios de administración 10 %", 1, null, 100), unidad: "glb", capitulo: "HONORARIOS", capitulo_orden: 9 }];
  const m = presupuestoActualizado({ rubros: conHonorarios, ordenes: [], lineasDeOrdenes: {}, obra: { id: 1, honorarios_pct: 10 } });
  const q = cambiada(SE_COBRA);
  for (const modalidad of ["rubros", "llave_en_mano"]) {
    const sin = liquidacion({ matriz: m, modalidad });
    const con = liquidacion({ matriz: m, modalidad, deProveedor: rubrosDeLasLiquidaciones(q), cambiados: rubrosCambiados(q) });
    assert.equal(con.totales.honorarios, 0, modalidad);
    assert.equal(con.totales.honorariosDeNuevos, 4.06, modalidad);
    assert.equal(con.totales.liquidacion, c2(sin.totales.liquidacion + 40.58 + 4.06), modalidad);
  }
});

test("con honorarios en el contrato, lo nuevo que se cobra arrastra el suyo", () => {
  const conHonorarios = [...rubros.slice(0, 2),
    { ...rubro(9, "Honorarios de administración 10 %", 1, null, 100), unidad: "glb", capitulo: "HONORARIOS", capitulo_orden: 9 }];
  const m = presupuestoActualizado({ rubros: conHonorarios, ordenes: [], lineasDeOrdenes: {}, obra: { id: 1, honorarios_pct: 10 } });
  const sin = liquidacion({ matriz: m });
  const con = liquidacion({ matriz: m, deProveedor: [{ estado: SE_COBRA, total: 144 }, { estado: POR_DECIDIR, total: 500 }] });
  assert.equal(con.totales.honorariosDeNuevos, 14.4);
  assert.equal(con.totales.deNuevos, 158.4);
  assert.equal(con.totales.liquidacion, c2(sin.totales.liquidacion + 158.4));
  assert.equal(con.porFila["9"].cobra, c2(sin.porFila["9"].cobra + 14.4), "el honorario va en su renglón");
});

// LO QUE EL PROVEEDOR COTIZÓ Y NO LIQUIDÓ. Un electricista que cotizó los
// puntos de iluminación y la limpieza, y en su liquidación trae solo pintura.
test("lo que no viene en la liquidación: los rubros contra los que no va ningún renglón del papel", () => {
  const c = clasificar([
    { descripcion: "Pintura de paredes", unidad: "m2", cantidad: 52, costo: 3.2, clave: "1" },
    { descripcion: "Pared de gypsum doble cara", unidad: "m2", cantidad: 11.5, costo: 27, clave: "2" },
    { descripcion: "Punto eléctrico adicional", unidad: "u", cantidad: 3, costo: 40, clave: null },
  ], destinos);
  const faltan = noVienen(c, destinos);
  // El de otro precio también «vino»: está en discusión, no sin ejecutar.
  assert.deepEqual(faltan.map(d => d.clave), ["3", "4", "5"]);
  // Sin marcar no se toca ninguno: puede ser trabajo de otro proveedor.
  assert.deepEqual(renglonesSinEjecutar({}, faltan), []);
  const cero = renglonesSinEjecutar({ 4: true, 5: true, 1: true }, faltan);
  assert.deepEqual(cero.map(l => [l.clave, l.clase, l.cantidad, l.costo, l.nota]), [
    ["4", IGUAL, 0, 2.86, SIN_EJECUTAR], ["5", IGUAL, 0, 0, SIN_EJECUTAR]], "el que sí vino no se pone en cero aunque quede marcado");
  assert.equal(cero[0].descripcion, "Punto de iluminación");
});

test("la cotización dice cuáles rubros son del proveedor: los que NOVA le encontró a cada renglón", () => {
  const { claveDelRubro } = destinosDe({ matriz, rubros });
  const cotizados = clavesDeLaCotizacion([
    { descripcion: "Punto de iluminación", rubro_id: 4 },
    { descripcion: "Limpieza y pintura", rubros: [5, 1] },
    { descripcion: "Algo que no está en el presupuesto", rubro_id: null },
    { descripcion: "Un rubro que ya no existe", rubro_id: 999 },
  ], claveDelRubro);
  assert.deepEqual([...cotizados].sort(), ["1", "4", "5"]);
  assert.deepEqual([...clavesDeLaCotizacion([], claveDelRubro)], []);
  // De lo cotizado, queda marcado solo lo que no vino en la liquidación.
  const c = clasificar([{ descripcion: "Pintura de paredes", unidad: "m2", cantidad: 52, costo: 3.2, clave: "1" }], destinos);
  const faltan = noVienen(c, destinos);
  assert.deepEqual(faltan.filter(d => cotizados.has(d.clave)).map(d => d.clave), ["4", "5"]);
});

test("qué queda marcado: lo de la cotización que no vino, más lo marcado a mano, menos lo que se sacó", () => {
  const papel = [{ descripcion: "Pintura de paredes", unidad: "m2", cantidad: 52, costo: 3.2, clave: "1" }];
  const faltan = noVienen(clasificar(papel, destinos), destinos);
  const cotizados = new Set(["1", "4", "5"]);
  // Sin cotización y sin tocar nada, no se marca ninguno.
  assert.deepEqual(marcadosPara(faltan, {}, null), {});
  // La cotización marca lo suyo que no vino; el 1 vino, así que no.
  assert.deepEqual(marcadosPara(faltan, {}, cotizados), { 4: true, 5: true });
  // Lo que se saca a mano no vuelve a marcarse, y lo que se agrega a mano queda.
  assert.deepEqual(marcadosPara(faltan, { 5: false, 2: true }, cotizados), { 2: true, 4: true });
  // Si un renglón del papel deja de ir contra el rubro 1, pasa a faltar y la cotización lo marca sola.
  const sinPareja = noVienen(clasificar([{ ...papel[0], clave: null }], destinos), destinos);
  assert.deepEqual(marcadosPara(sinPareja, {}, cotizados), { 1: true, 4: true, 5: true });
  // Y al revés: el que pasa a venir en la liquidación deja de estar marcado, aunque se lo hubiera marcado a mano.
  const conLuz = noVienen(clasificar([...papel, { descripcion: "Punto de iluminación", unidad: "u", cantidad: 28, costo: 2.86, clave: "4" }], destinos), destinos);
  assert.deepEqual(marcadosPara(conLuz, { 4: true }, cotizados), { 5: true });
});

test("lo que no se ejecutó queda en cero, y anular la liquidación le devuelve lo que tenía", () => {
  const lineas = [
    linea(1, IGUAL, APLICADA, 52, 1),
    linea(2, IGUAL, APLICADA, 0, 4, { nota: SIN_EJECUTAR, ejecutado_antes: 28 }),
    linea(3, IGUAL, APLICADA, 0, 5, { nota: SIN_EJECUTAR }),
  ];
  assert.equal(esSinEjecutar(lineas[1]), true);
  assert.equal(esSinEjecutar(lineas[0]), false);
  assert.deepEqual(ejecutadoQueDeja(lineas), {
    1: { cantidad: 52, antes: null }, 4: { cantidad: 0, antes: 28 }, 5: { cantidad: 0, antes: null } });
  assert.deepEqual(ejecutadoQueDeja(lineas, { anulada: true }), {
    1: { cantidad: null, antes: null }, 4: { cantidad: 28, antes: 28 }, 5: { cantidad: null, antes: null } });
  const q = [{ id: 7, proveedor: "Acabados del Valle", pct: 20, anulada: false, lineas }];
  assert.deepEqual(rubrosSinEjecutar(q), { 4: "Acabados del Valle", 5: "Acabados del Valle" });
  assert.deepEqual(rubrosSinEjecutar([{ ...q[0], anulada: true }]), {});
  // En el resumen no se cuentan como renglones del papel.
  assert.deepEqual(resumenDe(q[0]), { renglones: 1, aplicadas: 1, sinEjecutar: 2, porDecidir: 0, seCobran: 0, anuladas: 0 });
  // No son rubros nuevos: no entran al bloque de proveedores.
  assert.deepEqual(rubrosDeLasLiquidaciones(q), []);
  // Y en la liquidación dejan de cobrarse, por rubros: 30 × 3,43 y la limpieza de 90.
  const sin = liquidacion({ matriz, ejecutado: {}, modalidad: "rubros", costos: costosDe(rubros) });
  const con = liquidacion({ matriz, ejecutado: { 4: 0, 5: 0 }, modalidad: "rubros", costos: costosDe(rubros) });
  assert.equal(con.totales.liquidacion, c2(sin.totales.liquidacion - 102.9 - 90));
});

test("la pista del mismo precio: el único rubro libre que cuesta lo mismo, y nunca un emparejamiento", () => {
  const papel = [
    { descripcion: "Puntos de luz", unidad: "m2", cantidad: 28, costo: 2.86, clave: null },
    { descripcion: "Pintura de paredes", unidad: "m2", cantidad: 52, costo: 3.2, clave: "1" },
  ];
  const c = clasificar(papel, destinos);
  assert.equal(c[0].clase, NUEVO);
  assert.equal(delMismoPrecio(c[0], destinos, c)?.clave, "4", "no comparten una palabra, pero cuestan lo mismo");
  assert.equal(delMismoPrecio(c[1], destinos, c), null, "el que ya está emparejado no necesita pista");
  // Si otro renglón ya va contra ese rubro, no se ofrece de nuevo.
  const ocupado = clasificar([papel[0], { descripcion: "Punto de iluminación", unidad: "m2", cantidad: 2, costo: 2.86, clave: "4" }], destinos);
  assert.equal(delMismoPrecio(ocupado[0], destinos, ocupado), null);
  // Con otra unidad no es el mismo trabajo.
  const otraUnidad = clasificar([{ ...papel[0], unidad: "kg" }], destinos);
  assert.equal(delMismoPrecio(otraUnidad[0], destinos, otraUnidad), null);
  // Dos rubros libres al mismo precio: no se adivina cuál.
  const dos = [...destinos, { ...destinos[3], clave: "44", numero: "44" }];
  assert.equal(delMismoPrecio(c[0], dos, c), null);
});

test("la migración 213 guarda lo que la pantalla escribe", () => {
  const sql = readFileSync(new URL("../supabase/migrations/213_liquidacion_de_proveedor.sql", import.meta.url), "utf8");
  for (const col of ["obra_id", "proveedor", "origen", "archivo_path", "pct", "totales", "anulada", "subido_nombre"]) {
    assert.match(sql, new RegExp(`\\b${col}\\b`), `obra_liquidaciones_proveedor.${col}`);
  }
  for (const col of ["liquidacion_id", "costo_unitario", "clave", "obra_rubro_id", "clase", "estado", "ejecutado_antes", "se_suma", "decidido_nombre"]) {
    assert.match(sql, new RegExp(`\\b${col}\\b`), `obra_liquidacion_lineas.${col}`);
  }
  for (const v of [IGUAL, OTRO_PRECIO, NUEVO, APLICADA, POR_DECIDIR, SE_COBRA, ANULADA]) assert.match(sql, new RegExp(`'${v}'`));
  assert.match(sql, /'archivo', 'portal'/, "preparada para la planilla que cargue el proveedor por su enlace");
});
