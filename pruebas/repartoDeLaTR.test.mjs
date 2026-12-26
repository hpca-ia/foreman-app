// CÓMO SE REPARTE UNA TR, y el PDF de todas (Hernán, 25/12/2026: «cómo está
// atomizada según su documento y a dónde se asignó en el presupuesto; así se
// puede manualmente ver errores»). Nombres y montos inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { repartoDeLaTR, nombreDelDestino, filasDeRenglones, filasDelReparto, cuentaEnTexto } from "../src/lib/repartoDeLaTR.js";
import { armarTodasLasTR } from "../src/lib/armarTodasLasTR.js";
import { armarExpediente } from "../src/lib/armarExpediente.js";

const RUBROS = [{ id: 1, numero: "3.2", descripcion: "Estructura metálica" }, { id: 2, numero: "5.1", descripcion: "Pintura" }];
const ACTIVIDADES = [{ id: 7, nombre: "Cubierta" }];
const LINEAS_OC = [{ id: 185, orden_id: 40, descripcion: "Piedra nueva de prueba" }];
const ORDENES_OC = [{ id: 40, codigo: "OC-12", numero: 12 }];
const nombres = { rubros: RUBROS, actividades: ACTIVIDADES, lineasOC: LINEAS_OC, ordenesOC: ORDENES_OC };
// Una factura de $115 (base 100 + IVA 15) leída en dos renglones.
const FACTURA = { id: 10, tr: 50, clase: "factura", numero_factura: "001-001-000000010", razon_social: "FERRETERÍA DE PRUEBA",
  fecha: "2026-12-20", subtotal_15: 100, iva: 15, total: 115, planilla_id: 3 };
const LEIDOS = [
  { factura_id: 10, orden: 2, cantidad: 4, unidad: "gal", descripcion: "Pintura de prueba", total: 60 },
  { factura_id: 10, orden: 1, cantidad: 2, unidad: "u", descripcion: "Brocha de prueba", total: 40 },
];

test("el nombre de cada destino, como se lee en el presupuesto", () => {
  assert.equal(nombreDelDestino({ obra_rubro_id: 1 }, nombres), "3.2 Estructura metálica");
  assert.equal(nombreDelDestino({ obra_actividad_id: 7 }, nombres), "Agrupación: Cubierta");
  assert.equal(nombreDelDestino({ capitulo: "Acabados" }, nombres), "Capítulo: Acabados");
  assert.equal(nombreDelDestino({ orden_cambio_linea_id: 185 }, nombres), "OC-12 por aprobar · Piedra nueva de prueba");
  assert.equal(nombreDelDestino({}, nombres), "SIN ASIGNAR");
});

test("a un solo rubro: cada renglón, en su orden, muestra ese rubro, y la cuenta cuadra", () => {
  const r = repartoDeLaTR({ ...nombres, facturas: [FACTURA], facturaItems: LEIDOS, asignaciones: [{ factura_id: 10, obra_rubro_id: 2, monto: 115 }] });
  assert.deepEqual(filasDeRenglones(r), [["2 u", "Brocha de prueba", "$40,00", "5.1 Pintura"], ["4 gal", "Pintura de prueba", "$60,00", "5.1 Pintura"]]);
  assert.deepEqual(filasDelReparto(r), [["5.1 Pintura", "$115,00"]]);
  assert.deepEqual(r.avisos, []);
  assert.equal(cuentaEnTexto(r), "Renglones $100,00 sin IVA · base del papel $100,00. Total con IVA $115,00 · asignado $115,00.");
});

test("repartida entre varios: no se adivina qué renglón fue a dónde, y lo que falta se dice", () => {
  const r = repartoDeLaTR({ ...nombres, facturas: [FACTURA], facturaItems: LEIDOS,
    asignaciones: [{ factura_id: 10, obra_rubro_id: 2, monto: 60 }, { factura_id: 10, orden_cambio_linea_id: 185, monto: 40 }] });
  assert.ok(r.renglones.every(x => x.destino === "Repartida: ver «Asignada a»"));
  assert.deepEqual(filasDelReparto(r), [["5.1 Pintura", "$60,00"], ["OC-12 por aprobar · Piedra nueva de prueba", "$40,00"], ["SIN ASIGNAR", "$15,00"]]);
  assert.deepEqual(r.avisos, ["Falta asignar $15,00."]);
});

test("los renglones que no suman la base del papel se avisan: falta uno o está mal leído", () => {
  const r = repartoDeLaTR({ ...nombres, facturas: [FACTURA], facturaItems: LEIDOS.slice(0, 1), asignaciones: [{ factura_id: 10, obra_rubro_id: 2, monto: 130 }] });
  assert.deepEqual(r.avisos, [
    "Los renglones suman $60,00 y la base del papel sin IVA es $100,00: falta un renglón o está mal leído.",
    "Se asignó $15,00 de más.",
  ]);
});

test("de una orden con sus renglones asignados uno por uno: cada renglón con el suyo", () => {
  const orden = { id: 77, tr: 50, factura_id: 10 };
  const adjuntos = [{ id: 5, solicitud_id: 77, tipo: "cotizacion" }, { id: 6, solicitud_id: 77, tipo: "respaldo", es_factura: true }];
  const comprasItems = [
    { solicitud_id: 77, adjunto_id: 5, orden: 1, descripcion: "De la cotización: no va", monto: 999, obra_rubro_id: 1 },
    { solicitud_id: 77, adjunto_id: 6, orden: 1, descripcion: "Perfil de prueba", cantidad: 3, unidad: "u", monto: 70, obra_rubro_id: 1 },
    { solicitud_id: 77, adjunto_id: 6, orden: 2, descripcion: "Pintura de prueba", cantidad: 1, unidad: "gal", monto: 30, obra_rubro_id: 2 },
  ];
  const r = repartoDeLaTR({ ...nombres, facturas: [FACTURA], ordenes: [orden], adjuntos, comprasItems, facturaItems: LEIDOS,
    asignaciones: [{ factura_id: 10, obra_rubro_id: 1, monto: 80.5 }, { factura_id: 10, obra_rubro_id: 2, monto: 34.5 }] });
  assert.deepEqual(filasDeRenglones(r), [["3 u", "Perfil de prueba", "$70,00", "3.2 Estructura metálica"], ["1 gal", "Pintura de prueba", "$30,00", "5.1 Pintura"]]);
  assert.equal(r.de, "orden");
});

test("sin documento vivo en el control no hay reparto; sin renglones leídos se dice", () => {
  assert.equal(repartoDeLaTR({ facturas: [{ ...FACTURA, anulada_at: "2026-12-21" }] }), null);
  assert.equal(repartoDeLaTR({}), null);
  const r = repartoDeLaTR({ ...nombres, facturas: [FACTURA], asignaciones: [{ factura_id: 10, obra_actividad_id: 7, monto: 115 }] });
  assert.deepEqual(r.avisos, ["El papel no tiene renglones leídos: no se puede ver qué se compró, solo a dónde se asignó."]);
  // Un pago del rol o un anticipo no traen renglones: no es para mirar.
  for (const f of [{ ...FACTURA, origen: "rol", clase: "recibo" }, { ...FACTURA, clase: "anticipo" }]) {
    assert.deepEqual(repartoDeLaTR({ facturas: [f], asignaciones: [{ factura_id: 10, obra_rubro_id: 2, monto: 115 }] }).avisos, []);
  }
});

test("EN EL PDF DE CADA TR: el cuadro de renglones con su destino, y «Asignada a» con la orden de cambio por su nombre", () => {
  const e = armarExpediente({ tr: 50, facturas: [FACTURA], facturaItems: LEIDOS, ...nombres,
    asignaciones: [{ factura_id: 10, obra_rubro_id: 2, monto: 75 }, { factura_id: 10, orden_cambio_linea_id: 185, monto: 40 }] });
  const renglones = e.bloques.find(b => b.titulo === "Lo que dice el papel y a dónde se asignó");
  assert.equal(renglones.filas.length, 2);
  assert.match(renglones.nota, /Renglones \$100,00 sin IVA/);
  assert.deepEqual(e.bloques.find(b => b.titulo === "Asignada a").filas, [["5.1 Pintura", "$75,00"], ["OC-12 por aprobar · Piedra nueva de prueba", "$40,00"]]);
});

test("EL PDF DE TODAS: por número, primero las que no cuadran, y al final las que no tienen documento", () => {
  const e = armarTodasLasTR({
    proyecto: "PROYECTO DE PRUEBA", ...nombres,
    lista: [{ tr: 60, codigo: "PR9-TR60" }, { tr: 50, codigo: "PR9-TR50" }, { tr: 70, codigo: "PR9-TR70" }, { tr: null, codigo: "" }],
    facturas: [FACTURA, { id: 11, tr: 60, clase: "nota_venta", razon_social: "OTRO DE PRUEBA", subtotal_0: 20, total: 20 }],
    ordenes: [{ id: 80, tr: 70, proveedor: "TERCERO DE PRUEBA", descripcion: "Algo por comprar", monto: 300 }],
    gastos: [{ id: 3, tr: 60, caja_id: 9, monto: 20 }],
    facturaItems: LEIDOS,
    asignaciones: [{ factura_id: 10, obra_rubro_id: 2, monto: 115 }],
    planillas: [{ id: 3, numero: 2 }],
    pagos: [{ factura_id: 10, monto: 115 }],
  });
  assert.equal(e.cuantas, 3);
  assert.deepEqual(e.bloques.map(b => b.titulo), ["Para mirar: las que no cuadran", "PR9-TR50 · Directo en el control · FERRETERÍA DE PRUEBA",
    "PR9-TR60 · CC9 · OTRO DE PRUEBA", "Todavía sin documento en el control"]);
  assert.deepEqual(e.bloques[0].filas.map(f => f[0]), ["PR9-TR60"]);
  assert.match(e.bloques[0].filas[0][2], /no tiene renglones leídos.*Falta asignar \$20,00/);
  assert.match(e.bloques[1].nota, /^Factura N° 001-001-000000010 del 20\/12\/2026 · PL2 · pagado \$115,00\./);
  assert.deepEqual(e.bloques[2].filas, [["—", "Sin renglones leídos", "$20,00", "SIN ASIGNAR"]]);
  assert.deepEqual(e.bloques[3].filas, [["PR9-TR70", "ODC80", "TERCERO DE PRUEBA", "Algo por comprar", "$300,00"]]);
  assert.deepEqual(e.resumen.map(r => [r.label, r.valor]), [["Transacciones", "3"], ["Para mirar", "1"], ["Revisadas", "0"], ["Sin documento todavía", "1"]]);
  assert.deepEqual(armarTodasLasTR({ lista: [] }), { vacio: true });
});
