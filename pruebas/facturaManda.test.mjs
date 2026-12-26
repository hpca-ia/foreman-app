// LA FACTURA MANDA (Hernán, 25/12/2026): «La orden de compra debe cambiar al
// monto de la factura o debe Nova alertar el error entre cotización y factura.
// A la final factura manda». Números inventados, con la forma del caso: una
// cotización de $920 con el 50 % pagado, y la factura del mismo trabajo por
// $977,50 que llegó en otra orden.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { anticipoQueQuedaFijo, diferenciaConLoAprobado, deQueOrdenPuedeSer, ANTES_DE_COMPRAR, avisoDeFacturaSinCargar } from "../src/modules/compras/facturaManda.js";
import { anticiposDeLaOrden } from "../src/modules/compras/anticipos.js";

const leer = r => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");
const COMPRADA = { id: 7, estado: "comprada", monto: 920, anticipo_pct: 50, anticipo_monto: null };

test("EL ANTICIPO APROBADO EN % NO CAMBIA CON LA FACTURA: queda en la plata que se aprobó", () => {
  const r = anticipoQueQuedaFijo({ solicitud: COMPRADA, antes: 920, total: 977.5 });
  assert.deepEqual(r.campos, { anticipo_pct: null, anticipo_monto: 460 });
  assert.match(r.nota, /^El anticipo aprobado, 50 % de \$920,00, queda en \$460,00\.$/);
  // Con lo que se guardó, al anticipo pagado entero no le falta nada.
  const antes = anticiposDeLaOrden({ orden: COMPRADA, base: 977.5, pagado: 460 });
  assert.equal(antes.lista[0].falta, 28.75, "así estaba: le faltaban $28,75 a un anticipo pagado");
  const ahora = anticiposDeLaOrden({ orden: { ...COMPRADA, ...r.campos }, base: 977.5, pagado: 460 });
  assert.equal(ahora.lista[0].monto, 460);
  assert.equal(ahora.lista[0].falta, 0);
  assert.equal(ahora.porPagar, null);
  assert.equal(ahora.despues, 517.5);
});

test("el anticipo queda como estaba si no hay visto, si se aprobó en plata o si la factura dice lo mismo", () => {
  assert.equal(anticipoQueQuedaFijo({ solicitud: { ...COMPRADA, estado: "borrador" }, antes: 920, total: 977.5 }), null);
  assert.equal(anticipoQueQuedaFijo({ solicitud: { ...COMPRADA, estado: "pendiente_aprobacion" }, antes: 920, total: 977.5 }), null);
  assert.equal(anticipoQueQuedaFijo({ solicitud: { ...COMPRADA, anticipo_pct: null, anticipo_monto: 460 }, antes: 920, total: 977.5 }), null);
  assert.equal(anticipoQueQuedaFijo({ solicitud: COMPRADA, antes: 920, total: 920 }), null);
  assert.equal(anticipoQueQuedaFijo({ solicitud: COMPRADA, antes: null, total: 977.5 }), null);
  // Una factura por menos que el anticipo: guardarlo sería pagar todo, y la base no lo deja.
  assert.equal(anticipoQueQuedaFijo({ solicitud: { ...COMPRADA, estado: "aprobada" }, antes: 920, total: 400 }), null);
  // Aprobada y sin pagar todavía: también queda en lo aprobado.
  assert.deepEqual(anticipoQueQuedaFijo({ solicitud: { ...COMPRADA, estado: "aprobada" }, antes: 920, total: 860 }).campos,
    { anticipo_pct: null, anticipo_monto: 460 });
});

test("LA DIFERENCIA CON LO APROBADO SE DICE, más o menos, y manda la factura", () => {
  assert.deepEqual(diferenciaConLoAprobado({ antes: 920, total: 977.5 }), {
    dif: 57.5, texto: "La factura es $57,50 más que lo aprobado ($920,00). Manda la factura: la orden pasa a $977,50.",
  });
  assert.equal(diferenciaConLoAprobado({ antes: 920, total: 900 }).texto,
    "La factura es $20,00 menos que lo aprobado ($920,00). Manda la factura: la orden pasa a $900,00.");
  assert.equal(diferenciaConLoAprobado({ antes: 920, total: 920.004 }), null);
  assert.equal(diferenciaConLoAprobado({ antes: null, total: 977.5 }), null);
  assert.equal(diferenciaConLoAprobado({ antes: 920, total: 0 }), null);
});

test("¿ES LA FACTURA DE OTRA ORDEN? Solo las de la misma agrupación con la cotización pagada", () => {
  const candidatas = [
    { id: 7, descripcion: "Colocación de piso", total: 920, pagado: 460, actividad: 18 },
    { id: 9, descripcion: "Otra cosa", total: 300, pagado: 100, actividad: 25 },
    { id: 11, descripcion: "Sin pagar", total: 500, pagado: 0, actividad: 18 },
    { id: 12, descripcion: "Esta misma", total: 500, pagado: 200, actividad: 18 },
  ];
  const orden = { id: 12, estado: "aprobada" };
  assert.deepEqual(deQueOrdenPuedeSer({ orden, actividad: 18, tieneFactura: true, candidatas }).map(c => c.id), [7]);
  // Sin agrupación elegida todavía: todas las del proyecto con plata pagada, la más nueva primero.
  assert.deepEqual(deQueOrdenPuedeSer({ orden, actividad: null, tieneFactura: true, candidatas }).map(c => c.id), [9, 7]);
  assert.deepEqual(deQueOrdenPuedeSer({ orden, actividad: 18, tieneFactura: false, candidatas }), []);
  // Ya comprada, o anulada: tarde para llevarla a otra.
  assert.deepEqual(deQueOrdenPuedeSer({ orden: { ...orden, estado: "comprada" }, actividad: 18, tieneFactura: true, candidatas }), []);
  assert.deepEqual(deQueOrdenPuedeSer({ orden: { ...orden, estado: "anulada" }, actividad: 18, tieneFactura: true, candidatas }), []);
  assert.deepEqual(ANTES_DE_COMPRAR, ["borrador", "requiere_info", "pendiente_aprobacion", "aprobada"]);
});

test("AL CARGAR LA FACTURA, la orden toma su total, el anticipo fijo y la nota, por los dos caminos", () => {
  const src = leer("src/modules/compras/compras.js");
  const f = src.slice(src.indexOf("export async function facturaAlControl"), src.indexOf("export async function pagadoDeLaCompra") > 0 ? src.indexOf("export async function pagadoDeLaCompra") : undefined);
  // La cuenta es la de todos los caminos (facturaManda.js, loQueCambiaConLaFactura: 26/12/2026).
  assert.match(f, /const manda = loQueCambiaConLaFactura\(\{ solicitud, antes: datos\.antes, total, proveedor \}\)/);
  assert.match(f, /const alOrden = manda\.campos;/);
  assert.match(f, /const loQueCambio = manda\.nota;/);
  assert.equal((f.match(/\.update\(alOrden\)/g) || []).length, 2, "sin documento y con el documento a cuenta");
  assert.doesNotMatch(f, /update\(\{ monto: total/);
  assert.match(f, /if \(loQueCambio\) await anotar\(/);
  assert.match(f, /pasó a ser esta factura.*\$\{loQueCambio \? ` \$\{loQueCambio\}` : ""\}/);
  assert.equal((f.match(/anticipo: fijo\?\.campos \|\| null, diferencia/g) || []).length, 2);
  // Lo aprobado viene de la ventana; desde el control, el monto de la orden.
  const manda = leer("src/modules/compras/facturaManda.js");
  assert.match(manda, /const aprobado = n\(antes\) > 0 \? c2\(antes\) : n\(solicitud\?\.monto\) > 0 \? c2\(solicitud\.monto\) : null;/);
});

test("POR LOS DEMÁS CAMINOS TAMBIÉN (26/12/2026): enganchar desde el control, Alertas o caja chica, y Pendientes", () => {
  const src = leer("src/modules/compras/compras.js");
  const f = src.slice(src.indexOf("export async function engancharYPonerAlDia"), src.indexOf("export async function deshacerPago"));
  assert.match(f, /if \(doc && !esACuenta\(doc\) && Number\(doc\.total\) > 0 && !otras\?\.length\)/);
  assert.match(f, /loQueCambiaConLaFactura\(\{ solicitud, total: doc\.total/);
  const pend = leer("src/modules/compras/datosDePendientes.js");
  assert.match(pend, /decision\?\.accion === "nueva" \|\| decision\?\.accion === "reemplazar"\) \{[\s\S]{0,200}await facturaAlControl\(solicitud/);
  const ventana = leer("src/modules/compras/ModalSolicitud.jsx");
  assert.match(ventana, /\.\.\.\(cambia\?\.anticipo \|\| \{\}\) \},/);
});

test("LA VENTANA: manda lo aprobado, muestra la diferencia y no vuelve a escribir el % encima", () => {
  const modal = leer("src/modules/compras/ModalSolicitud.jsx");
  assert.match(modal, /archivo_nombre: llego\.adjunto\?\.nombre, antes \}, currentUser\)/);
  assert.match(modal, /if \(r\.anticipo\) \{\s+const e = anticipoEscrito\(r\.anticipo\);\s+setAnticipoForm\(/);
  assert.match(modal, /anticipoYaGuardado\.current = \{ id: viva\.id, campos: r\.anticipo \}/);
  assert.match(modal, /monto: total, proveedor, \.\.\.\(r\.anticipo \|\| \{\}\) \}\)\)/);
  assert.match(modal, /aprobado=\{delVisto\?\.monto \?\? null\}/);
  const cuadro = leer("src/modules/compras/LlegoLaFactura.jsx");
  assert.match(cuadro, /const diferencia = yaTiene \? null : diferenciaConLoAprobado\(\{ antes: aprobado, total: datos\?\.total \}\)/);
  assert.match(cuadro, /className="diferencia-con-lo-aprobado"/);
});

test("LA VENTANA: pregunta por la otra orden y la abre", () => {
  const modal = leer("src/modules/compras/ModalSolicitud.jsx");
  assert.match(modal, /const conFacturaSinComprar = editando && !!viva\?\.id && facturasDeLaOrden\.length > 0 && ANTES_DE_COMPRAR\.includes\(estado\)/);
  assert.match(modal, /cotizacionesPagadasSinFactura\(\{ obraId: obra\.id, leadId: viva\.lead_id \}\)/);
  assert.match(modal, /deQueOrdenPuedeSer\(\{ orden: viva, actividad: agrupacionDeLaOrden, tieneFactura: true, candidatas \}\)/);
  assert.match(modal, /className="factura-de-otra-orden"/);
  assert.match(modal, /¿Es la factura de la orden \{numeroDeCompra\(o\)\}\?/);
  assert.match(modal, /if \(await guardarElAnticipoYa\(\)\) \{ onCerrar\(\); onAbrirOtra\?\.\(id\); \}/);
  const modulo = leer("src/modules/compras/ModuloCompras.jsx");
  assert.match(modulo, /<ModalSolicitud key=\{abierta\?\.id \?\? "nueva"\}/);
  assert.match(modulo, /onAbrirOtra=\{id => \{ const s = solicitudes\.find\(x => String\(x\.id\) === String\(id\)\); if \(s\) setAbierta\(s\); \}\}/);
  const compras = leer("src/modules/compras/compras.js");
  assert.match(compras, /export async function cotizacionesPagadasSinFactura\(\{ obraId, leadId \} = \{\}\)/);
  assert.match(compras, /\.filter\(x => Number\(x\.documento\?\.pagado\) > 0\.005\)/);
});

// Hernán, 25/12/2026: «En la 77, me sigue saliendo el valor de la cotización
// no de la factura». La factura estaba subida y no había entrado al control.
test("LA FACTURA SUBIDA SIN CARGAR se avisa arriba, con lo que la orden sigue diciendo", () => {
  assert.deepEqual(avisoDeFacturaSinCargar({ factura: { monto: 977.5 }, monto: 920 }), {
    titulo: "La factura de $977,50 está subida, pero no entró al control",
    detalle: "Hasta que entre, la orden sigue en $920,00 y lo que se debe se calcula sobre eso. Al cargarla, NOVA la lee y, antes de que entre, ves qué cambia.",
  });
  assert.equal(avisoDeFacturaSinCargar({ factura: { monto: null }, monto: null }).titulo, "La factura está subida, pero no entró al control");
  assert.match(avisoDeFacturaSinCargar({ factura: {}, monto: null }).detalle, /^Hasta que entre, la orden sigue en lo de antes/);
  assert.equal(avisoDeFacturaSinCargar({ factura: null, monto: 920 }), null);

  const modal = leer("src/modules/compras/ModalSolicitud.jsx");
  // La misma regla que el enlace de su fila, ya con lo pagado leído y sin el cuadro abierto.
  assert.match(modal, /const laFacturaSinCargar = loPagado != null && !llego\s+\? \[\.\.\.facturasDeLaOrden\.filter\(a => esDeVenta\(papelDe\(a\)\)\), \.\.\.documentosDeLaCompra\]\s+\.filter\(facturaSinCargar\)/);
  assert.ok(modal.indexOf("const facturaSinCargar = a =>") < modal.indexOf("const laFacturaSinCargar ="), "la regla se define antes de usarla");
  assert.match(modal, /className="factura-sin-cargar"/);
  assert.match(modal, /onClick=\{\(\) => cargarLaFacturaSubida\(laFacturaSinCargar\)\}>\s+<FileText size=\{13\} \/> Cargar la factura al control/);
  assert.match(modal, /const cargarLaFacturaSubida = a => \{ irAlCuadroDeLaFactura\.current = true; esLaFactura\(a\); \}/);
  // Va arriba: después de «qué toca» y antes del cuerpo de la orden.
  const arriba = modal.indexOf('className="factura-sin-cargar"');
  assert.ok(arriba > modal.indexOf("{editando && queToca && (") && arriba < modal.indexOf('className="cuerpo-de-la-orden"'));
});
