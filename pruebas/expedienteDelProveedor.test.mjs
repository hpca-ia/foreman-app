// EL EXPEDIENTE PARA EL PROVEEDOR (Hernán, 14/12/2026: «solo tiene la cotización
// original, el listado de lo aprobado y el comprobante de pago»).
//
//   node --test pruebas/
//
// Nombres y montos inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { armarExpedienteDelProveedor, suCotizacion, susFacturas, esExpediente, rutaDelExpediente, estaAutorizada } from "../src/modules/compras/expedienteDelProveedor.js";

const ITEMS = [
  { id: 11, adjunto_id: 7, orden: 1, descripcion: "Puerta de ingreso de prueba", cantidad: 1, unidad: "u", unitario: 800, monto: 800, aprobado: false },
  { id: 12, adjunto_id: 7, orden: 2, descripcion: "Puertas interiores de prueba", cantidad: 6, unidad: "u", unitario: 150, monto: 900, aprobado: true },
  { id: 13, adjunto_id: 7, orden: 3, descripcion: "Cerraduras de prueba", cantidad: 5, unidad: "u", unitario: 40, monto: 200, aprobado: true },
  { id: 21, adjunto_id: 8, orden: 1, descripcion: "Puerta de OTRO proveedor", cantidad: 1, unidad: "u", unitario: 700, monto: 700, aprobado: null },
];
const PIE = { subtotal: 1980, iva: 297, total: 2277, cantidades: { 3: { cantidad: 7, monto: 280 } } };
const SUYA = { id: 7, tipo: "cotizacion", proveedor: "PUERTAS ALFA", monto: 2277, lectura: PIE, storage_path: "compra-60/alfa.pdf" };
const DE_OTRO = { id: 8, tipo: "cotizacion", proveedor: "PUERTAS BETA", monto: 805, storage_path: "compra-60/beta.pdf" };
const PAGO = { id: 9, tipo: "pago", proveedor: "PUERTAS ALFA", monto: 500, storage_path: "compra-60/transferencia.pdf" };
const RESPALDO = { id: 10, tipo: "respaldo", nombre: "nota interna.pdf", storage_path: "compra-60/nota.pdf" };
const ORDEN = { id: 60, estado: "comprada", aprobado_at: "2026-12-14T15:00:00Z", proveedor: "PUERTAS ALFA", proforma_id: 7, monto: 1265, monto_estimado: 3000,
  descripcion: "Puertas interiores de prueba y 1 cosa más", justificacion: "JUSTIFICACIÓN INTERNA", capitulo: "CAPÍTULO INTERNO", solicitante_nombre: "QUIEN PIDIÓ",
  aprobador_nombre: "QUIEN APROBÓ", lead_id: 5, tr: 395 };
const armar = (mas = {}, op) => armarExpedienteDelProveedor({ orden: ORDEN, adjuntos: [SUYA, DE_OTRO, PAGO, RESPALDO], renglones: ITEMS, ...mas }, op);

test("su cotización, lo aprobado con sus cantidades y el comprobante: nada más", () => {
  const e = armar();
  assert.equal(e.titulo, "Orden de compra N° 60");
  assert.deepEqual(e.papeles.map(p => [p.que, p.ruta]), [["cotizacion", "compra-60/alfa.pdf"], ["comprobante", "compra-60/transferencia.pdf"]]);
  assert.equal(e.bloques.length, 1);
  const [b] = e.bloques;
  assert.equal(b.titulo, "Lo aprobado");
  assert.deepEqual(b.filas.map(f => [f[1].split("\n")[0], f[2], f[4]]), [
    ["Puertas interiores de prueba", "6 u", "$900,00"], ["Cerraduras de prueba", "5 u", "$200,00"],
    ["", "", "$1.100,00"], ["", "", "$165,00"], ["", "", "$1.265,00"]]);
  // La cantidad distinta de su papel se le dice, y que despache solo eso.
  assert.match(b.filas[1][1], /su cotización dice 7 u/);
  assert.match(b.nota, /^2 de 3 renglones de su cotización.*Se despacha y se factura solo lo de esta lista/);
  assert.deepEqual(e.resumen.map(r => [r.label, r.valor]), [["Proveedor", "PUERTAS ALFA"], ["Aprobada el", "14 de diciembre de 2026"],
    ["Valor aprobado", "$1.265,00"], ["Comprobante de pago", "Va detrás"]]);
});

test("no sale nada nuestro: ni quién pidió, ni para qué, ni el proyecto, ni los precios de otro", () => {
  const todo = JSON.stringify(armar());
  for (const x of ["INTERN", "QUIEN", "BETA", "OTRO proveedor", "TR395", "nota", "3000", "3.000", "Puerta de ingreso"]) {
    assert.ok(!todo.replace(/"nota":/g, "").includes(x), `se coló «${x}»`);
  }
});

test("si no se sabe cuál es la suya, no va ninguna y se dice", () => {
  const sinElegir = { ...ORDEN, proforma_id: null };
  const varias = armar({ orden: sinElegir });
  assert.deepEqual(varias.papeles.map(p => p.que), ["comprobante"]);
  assert.match(varias.sinCotizacion, /tiene 2 cotizaciones y no dice con cuál se compra/);
  assert.deepEqual(varias.bloques[0].filas, [["Puertas interiores de prueba y 1 cosa más", "$1.265,00"]]);
  // Una sola, con el nombre de otro: tampoco.
  const nucleo = t => t.toLowerCase().replace(/\s*(s\.a\.|cía\.?)$/, "");
  assert.match(armar({ orden: sinElegir, adjuntos: [DE_OTRO] }, { nucleo }).sinCotizacion, /el nombre de otro proveedor/);
  assert.ok(suCotizacion({ proveedor: "Puertas Alfa S.A." }, [SUYA], nucleo).papel, "el mismo, escrito distinto, sí");
  // La elegida que ya no está no se cambia por la que quedó.
  assert.match(armar({ adjuntos: [DE_OTRO] }).sinCotizacion, /no tiene una cotización/);
});

test("una sola cotización sin elegir: sus renglones valen solo si suman lo que dice la orden", () => {
  const una = { orden: { ...ORDEN, proforma_id: null, monto: 2277 }, adjuntos: [{ ...SUYA, lectura: { ...PIE, cantidades: undefined } }],
    renglones: ITEMS.slice(0, 2).map(x => ({ ...x, aprobado: null })).concat({ ...ITEMS[2], cantidad: 7, monto: 280, aprobado: null }) };
  assert.equal(armar(una).bloques[0].filas.length, 3 + 3);
  // La orden es por menos: se compra una parte y acá no se sabe cuál. No se listan los tres.
  const parte = armar({ ...una, orden: { ...una.orden, monto: 900 } });
  assert.deepEqual(parte.bloques[0].filas, [["Puertas interiores de prueba y 1 cosa más", "$900,00"]]);
  assert.match(parte.bloques[0].nota, /detalle está en su cotización/);
});

test("sin un monto acordado no se le pasa nuestro estimado", () => {
  const e = armar({ orden: { ...ORDEN, proforma_id: null, monto: null }, adjuntos: [] });
  assert.deepEqual(e.bloques[0].filas, [["Puertas interiores de prueba y 1 cosa más", "—"]]);
  assert.ok(!e.resumen.some(r => r.label === "Valor aprobado"));
});

test("los comprobantes: los de la orden y los del control, sin repetir, y un vale no es un pago", () => {
  const e = armar({ pagos: [{ id: 1, monto: 250, fecha: "2026-12-12", archivo_url: "obra-14/pago.pdf" }, { id: 2, monto: 500, fecha: "2026-12-13", archivo_url: PAGO.storage_path },
    { id: 3, monto: 80, archivo_url: "obra-14/vale.pdf", nota_credito_id: 4 }, { id: 5, monto: 20 }] });
  assert.deepEqual(e.papeles.filter(p => p.que === "comprobante").map(p => p.titulo),
    ["Comprobante de pago — $500,00", "Comprobante de pago del 12 de diciembre de 2026 — $250,00"]);
});

test("una orden sin el visto no se le manda a nadie", () => {
  for (const estado of ["borrador", "pendiente_aprobacion", "requiere_info", "rechazada", "anulada"]) {
    const orden = { ...ORDEN, estado, aprobado_at: ["rechazada", "anulada"].includes(estado) ? ORDEN.aprobado_at : null };
    assert.equal(estaAutorizada(orden), false, estado);
    assert.equal(armar({ orden }).vacio, true, estado);
  }
});

test("la ruta del que se manda se reconoce, y un papel cualquiera no", () => {
  assert.equal(esExpediente(rutaDelExpediente(60)), true);
  for (const r of ["compra-60/alfa.pdf", "compra-60/1-expediente-proveedor.pdf", "", null]) assert.equal(esExpediente(r), false, String(r));
});

test("a dónde se despacha va primero, antes que el listado; sin lugar puesto, no se inventa", () => {
  const e = armar({ entrega: " Calle de Prueba 123. Recibe RESIDENTE DE PRUEBA " });
  assert.deepEqual(e.bloques.map(b => b.titulo), ["Lugar de entrega", "Lo aprobado"]);
  assert.deepEqual(e.bloques[0].filas, [["Calle de Prueba 123. Recibe RESIDENTE DE PRUEBA"]]);
  for (const entrega of ["", "  ", null, undefined]) assert.deepEqual(armar({ entrega }).bloques.map(b => b.titulo), ["Lo aprobado"]);
});

// SU FACTURA, SI YA LA MANDÓ (Hernán, 17/12/2026: «debería subir el último
// documento válido, en orden de importancia: factura, cotización»).

// Y LAS DOS (Hernán, 25/12/2026: «debe mostrar la proforma y la factura»).
test("con su factura subida, detrás van su cotización y después su factura; lo aprobado sigue saliendo de la cotización", () => {
  const FACTURA = { id: 30, tipo: "respaldo", es_factura: true, proveedor: "PUERTAS ALFA", monto: 1265, storage_path: "compra-60/factura.pdf", created_at: "2026-12-16T10:00:00Z" };
  const e = armar({ adjuntos: [SUYA, DE_OTRO, PAGO, RESPALDO, FACTURA] });
  const suyos = e.papeles.filter(p => p.que !== "comprobante");
  assert.deepEqual(suyos.map(p => [p.ruta, p.que]), [["compra-60/alfa.pdf", "cotizacion"], ["compra-60/factura.pdf", "factura"]]);
  assert.match(suyos[1].titulo, /^Factura — PUERTAS ALFA — /);
  assert.equal(e.sinCotizacion, null);
  const lista = e.bloques.at(-1);
  assert.ok(lista.filas.some(f => /Puertas interiores de prueba/.test(f[1])), "lo aprobado, renglón por renglón");
  // Nunca la de otro proveedor, y el comprobante al final.
  assert.ok(!e.papeles.some(p => p.ruta === "compra-60/beta.pdf"));
  assert.equal(e.papeles.at(-1).que, "comprobante");
});

test("con su factura y varias cotizaciones sin elegir: va la factura, y se dice por qué falta la cotización", () => {
  const FACTURA = { id: 30, tipo: "respaldo", es_factura: true, proveedor: "PUERTAS ALFA", monto: 1265, storage_path: "compra-60/factura.pdf" };
  const e = armar({ orden: { ...ORDEN, proforma_id: null }, adjuntos: [SUYA, DE_OTRO, FACTURA] });
  assert.deepEqual(e.papeles.map(p => p.que), ["factura"]);
  assert.match(e.sinCotizacion, /tiene 2 cotizaciones y no dice con cuál se compra/);
});

test("como la orden 92: sin cotización y la factura subida dos veces → va la última, y lo aprobado sale de la que tiene renglones", () => {
  const PRIMERA = { id: 41, tipo: "cotizacion", es_factura: true, proveedor: "INSTALACIONES DE PRUEBA", monto: 2500, storage_path: "compra-92/factura-1.pdf",
    created_at: "2026-12-17T14:45:00Z", lectura: { subtotal: 2173.91, iva: 326.09, total: 2500 } };
  const ULTIMA = { id: 45, tipo: "respaldo", es_factura: true, proveedor: "INSTALACIONES DE PRUEBA", monto: 2500, storage_path: "compra-92/factura-2.pdf", created_at: "2026-12-17T20:31:00Z" };
  const orden = { id: 92, estado: "comprada", aprobado_at: "2026-12-17T15:00:00Z", proveedor: "INSTALACIONES DE PRUEBA", proforma_id: null, monto: 2500, descripcion: "Instalación de prueba" };
  const renglones = [{ id: 1, adjunto_id: 41, orden: 1, descripcion: "Instalación eléctrica de prueba", cantidad: 1, unidad: "glb", unitario: 2173.91, monto: 2173.91, aprobado: true }];
  const e = armarExpedienteDelProveedor({ orden, adjuntos: [ULTIMA, PRIMERA], renglones });
  assert.deepEqual(e.papeles.map(p => [p.ruta, p.que]), [["compra-92/factura-2.pdf", "factura"]]);
  assert.equal(e.sinCotizacion, null);
  assert.ok(e.bloques.at(-1).filas.some(f => /Instalación eléctrica de prueba/.test(f[1])));
  assert.match(e.resumen.find(r => r.label === "Valor aprobado").valor, /2\.?500/);
});

test("una factura con el nombre de otro proveedor no va: va su cotización", () => {
  const AJENA = { id: 31, tipo: "respaldo", es_factura: true, proveedor: "PUERTAS BETA", monto: 805, storage_path: "compra-60/factura-beta.pdf", created_at: "2026-12-16T10:00:00Z" };
  const e = armar({ adjuntos: [SUYA, DE_OTRO, PAGO, AJENA] });
  assert.deepEqual(e.papeles.filter(p => p.que !== "comprobante").map(p => p.ruta), ["compra-60/alfa.pdf"]);
  assert.deepEqual(susFacturas(ORDEN, [AJENA]), []);
});

test("una nota de venta cuenta como su factura, y se nombra como lo que es", () => {
  const NOTA = { id: 32, tipo: "cotizacion", es_factura: true, papel_es: "nota_venta", proveedor: "PUERTAS ALFA", monto: 1265, storage_path: "compra-60/nota-de-venta.pdf" };
  const e = armar({ adjuntos: [SUYA, DE_OTRO, PAGO, NOTA] });
  assert.deepEqual(e.papeles.map(p => p.que), ["cotizacion", "factura", "comprobante"]);
  const suyo = e.papeles.find(p => p.que === "factura");
  assert.equal(suyo.ruta, "compra-60/nota-de-venta.pdf");
  assert.match(suyo.titulo, /^Nota de venta — /);
  // Y una nota de venta subida como cotización no se toma por cotización.
  assert.deepEqual(suCotizacion({ proveedor: "PUERTAS ALFA" }, [NOTA]), { porque: "La orden no tiene una cotización cargada: este documento sale sin ella." });
});

test("sin archivo no hay factura que mandar: va la cotización", () => {
  const SIN_ARCHIVO = { id: 33, tipo: "respaldo", es_factura: true, proveedor: "PUERTAS ALFA", monto: 1265, storage_path: "" };
  const e = armar({ adjuntos: [SUYA, PAGO, SIN_ARCHIVO] });
  assert.deepEqual(e.papeles.filter(p => p.que !== "comprobante").map(p => p.que), ["cotizacion"]);
});
