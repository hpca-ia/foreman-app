// REVISAR LA TR (Hernán, 26/12/2026: «en una pantalla ver el PDF pero también
// tener la posibilidad de reasignar ahí; por rubro, por capítulo, prorrateado
// o con porcentajes»). Nombres y montos inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { repartoDeLaTR, huellaDelReparto, destinosGuardados, filasDeRenglones, huellaDeRevision, revisionVigente, revisionDeLaTR, revisadaEnTexto } from "../src/lib/repartoDeLaTR.js";
import { armarTodasLasTR } from "../src/lib/armarTodasLasTR.js";
import { armarExpediente } from "../src/lib/armarExpediente.js";
import { filasDeAsignacion } from "../src/modules/controlObra/repartoDeFactura.js";
import {
  colaDeRevision, siguienteParaMirar, comoEstaRepartida, repartoPorRenglones, repartosDeAsignaciones,
  destinoVigente, loQueSeGuarda, asignacionEnPalabras, claveParaEditar,
} from "../src/modules/controlObra/cuentaDeRevisarTR.js";

// Dos capítulos: Pintura con dos rubros (uno pesa el triple) y Estructura con uno.
const RUBROS = [
  { id: 1, numero: "3.2", descripcion: "Estructura metálica", capitulo: "ESTRUCTURA", total_base: 1000 },
  { id: 2, numero: "5.1", descripcion: "Pintura interior", capitulo: "PINTURA", total_base: 300 },
  { id: 3, numero: "5.2", descripcion: "Pintura exterior", capitulo: "PINTURA", total_base: 100 },
  // El rubro que salió de la adición 185 cuando se aprobó su orden.
  { id: 9, numero: "OC-12.1", descripcion: "Piedra nueva de prueba", capitulo: "ADICIONALES", total_base: 50, orden_cambio_linea_id: 185 },
];
const nombres = { rubros: RUBROS, actividades: [{ id: 7, nombre: "Cubierta" }], lineasOC: [], ordenesOC: [] };
// $115: base 100 + IVA 15, en dos renglones.
const FACTURA = { id: 10, tr: 50, clase: "factura", subtotal_15: 100, iva: 15, total: 115 };
const RENGLONES = [
  { id: 101, factura_id: 10, orden: 1, cantidad: 2, unidad: "u", descripcion: "Brocha de prueba", total: 40 },
  { id: 102, factura_id: 10, orden: 2, cantidad: 4, unidad: "gal", descripcion: "Pintura de prueba", total: 60 },
];
const fila = (rubro, monto, extra = {}) => ({ id: Math.round(monto * 100), factura_id: 10, obra_rubro_id: rubro, obra_actividad_id: null, capitulo: null, monto, ...extra });

test("la huella no depende del orden y la adición de una orden sigue igual al aprobarse", () => {
  const a = [fila(2, 69), fila(1, 46)];
  assert.equal(huellaDelReparto(a), huellaDelReparto([...a].reverse()));
  assert.equal(huellaDelReparto(a), "rubro:1=46.00|rubro:2=69.00");
  // Por aprobar, sin rubro; aprobada, con el rubro que salió de ella: la misma huella.
  assert.equal(huellaDelReparto([fila(null, 20, { orden_cambio_linea_id: 185 })]), huellaDelReparto([fila(9, 20, { orden_cambio_linea_id: 185 })]));
  assert.equal(huellaDelReparto([fila(1, 0)]), "");
});

test("los destinos de los renglones valen mientras nadie cambie lo asignado por otro lado", () => {
  const asig = [fila(1, 46), fila(2, 69)];
  const conDestino = [{ ...RENGLONES[0], destino: "rubro:1" }, { ...RENGLONES[1], destino: "rubro:2" }];
  const f = { ...FACTURA, renglones_asignados: huellaDelReparto(asig) };
  assert.deepEqual(destinosGuardados(f, conDestino, asig), ["rubro:1", "rubro:2"]);
  // Alguien la cambió desde la ventana de la factura: ya no valen.
  assert.equal(destinosGuardados(f, conDestino, [fila(2, 115)]), null);
  // Sin huella, tampoco.
  assert.equal(destinosGuardados(FACTURA, conDestino, asig), null);
});

test("el PDF de la TR muestra el destino de cada renglón cuando vale, y «repartida» cuando no", () => {
  const asig = [fila(1, 46), fila(2, 69)];
  const conDestino = [{ ...RENGLONES[0], destino: "rubro:1" }, { ...RENGLONES[1], destino: "rubro:2" }];
  const vale = repartoDeLaTR({ ...nombres, facturas: [{ ...FACTURA, renglones_asignados: huellaDelReparto(asig) }], facturaItems: conDestino, asignaciones: asig });
  assert.deepEqual(filasDeRenglones(vale).map(x => x[3]), ["3.2 Estructura metálica", "5.1 Pintura interior"]);
  const noVale = repartoDeLaTR({ ...nombres, facturas: [{ ...FACTURA, renglones_asignados: "rubro:2=115.00" }], facturaItems: conDestino, asignaciones: asig });
  assert.deepEqual(filasDeRenglones(noVale).map(x => x[3]), ["Repartida: ver «Asignada a»", "Repartida: ver «Asignada a»"]);
});

test("cómo está repartida: por renglones si un solo destino o sus destinos valen; por montos si se repartió a mano", () => {
  const uno = comoEstaRepartida({ factura: FACTURA, renglones: RENGLONES, asignaciones: [fila(2, 115)] });
  assert.equal(uno.modo, "renglones");
  assert.equal(uno.derivados, true);
  assert.deepEqual(uno.renglones.map(r => r.destino), ["rubro:2", "rubro:2"]);

  const nada = comoEstaRepartida({ factura: FACTURA, renglones: RENGLONES, asignaciones: [] });
  assert.equal(nada.modo, "renglones");
  assert.deepEqual(nada.renglones.map(r => r.destino), [null, null]);

  const aMano = comoEstaRepartida({ factura: FACTURA, renglones: RENGLONES, asignaciones: [fila(1, 57.5), fila(2, 57.5)] });
  assert.equal(aMano.modo, "montos");

  const sinRenglones = comoEstaRepartida({ factura: FACTURA, renglones: [], asignaciones: [fila(2, 115)] });
  assert.equal(sinRenglones.modo, "montos");
});

test("por renglones: cada uno a su destino con su IVA; el capítulo entero, a prorrata de sus rubros", () => {
  const finales = repartoPorRenglones({ total: 115, rubros: RUBROS,
    renglones: [{ ...RENGLONES[0], destino: "rubro:1" }, { ...RENGLONES[1], destino: "cap:PINTURA" }] });
  // $40 + $60 de base → $46 y $69 con IVA; los $69 del capítulo, 3 a 1 por lo que presupuesta cada rubro.
  assert.deepEqual(finales, [{ tipo: "rubro", id: 1, monto: 46 }, { tipo: "rubro", id: 2, monto: 51.75 }, { tipo: "rubro", id: 3, monto: 17.25 }]);
});

test("por renglones con uno sin destino: a los demás les toca lo suyo y el resto falta asignar", () => {
  const finales = repartoPorRenglones({ total: 115, rubros: RUBROS, renglones: [{ ...RENGLONES[0], destino: "rubro:1" }, { ...RENGLONES[1], destino: null }] });
  assert.deepEqual(finales, [{ tipo: "rubro", id: 1, monto: 46 }]);
});

test("una adición cuya orden ya se aprobó va al rubro que salió de ella", () => {
  const porAprobar = [{ id: 40, codigo: "OC-13", adiciones: [{ id: 300, texto: "Otra", monto: 10 }] }];
  assert.equal(destinoVigente("ocl:300", { porAprobar, rubros: RUBROS }), "ocl:300");
  assert.equal(destinoVigente("ocl:185", { porAprobar, rubros: RUBROS }), "rubro:9");
  assert.equal(destinoVigente("oc:40", { porAprobar, rubros: RUBROS }), "oc:40");
  assert.equal(destinoVigente("oc:99", { porAprobar, rubros: RUBROS }), null);
  assert.equal(destinoVigente("rubro:2", { porAprobar, rubros: RUBROS }), "rubro:2");
  assert.equal(claveParaEditar(fila(9, 20, { orden_cambio_linea_id: 185 })), "rubro:9");
  assert.equal(claveParaEditar(fila(null, 20, { orden_cambio_linea_id: 185 })), "ocl:185");
});

test("lo que se guarda por renglones lleva sus destinos y la huella de lo asignado", () => {
  const renglones = [{ ...RENGLONES[0], destino: "rubro:1" }, { ...RENGLONES[1], destino: "rubro:2" }];
  const finales = repartoPorRenglones({ total: 115, rubros: RUBROS, renglones });
  const g = loQueSeGuarda({ factura: FACTURA, finales, modo: "renglones", renglones });
  assert.equal(g.sobra, 0);
  assert.deepEqual(g.filas.map(f => [f.obra_rubro_id, f.monto]), [[1, 46], [2, 69]]);
  assert.deepEqual(g.renglones, [{ id: 101, destino: "rubro:1" }, { id: 102, destino: "rubro:2" }]);
  assert.equal(g.huella, "rubro:1=46.00|rubro:2=69.00");
  // Y la huella de lo guardado es la que después se compara.
  assert.deepEqual(destinosGuardados({ ...FACTURA, renglones_asignados: g.huella }, renglones, g.filas), ["rubro:1", "rubro:2"]);
});

test("por montos: los renglones dejan de decir a dónde fue cada uno; y lo que se pasa no se guarda", () => {
  const renglones = [{ ...RENGLONES[0], destino: "rubro:1" }, { ...RENGLONES[1], destino: "rubro:2" }];
  const g = loQueSeGuarda({ factura: FACTURA, modo: "montos", renglones,
    finales: [{ tipo: "rubro", id: 1, monto: 69 }, { tipo: "rubro", id: 2, monto: 46 }] });
  assert.deepEqual(g.renglones, [{ id: 101, destino: null }, { id: 102, destino: null }]);
  assert.equal(g.huella, null);
  // Sin destinos que borrar, no se toca ningún renglón.
  assert.equal(loQueSeGuarda({ factura: FACTURA, modo: "montos", renglones: RENGLONES, finales: [] }).renglones, null);
  const pasado = loQueSeGuarda({ factura: FACTURA, modo: "montos", renglones: RENGLONES,
    finales: [{ tipo: "rubro", id: 1, monto: 100 }, { tipo: "rubro", id: 2, monto: 30 }] });
  assert.equal(pasado.sobra, 15);
});

test("las filas de la asignación: la columna de la partida solo si hay una, y nada en cero", () => {
  assert.deepEqual(filasDeAsignacion([{ tipo: "rubro", id: 1, monto: 10 }, { tipo: "rubro", id: 2, monto: 0 }], 10),
    [{ factura_id: 10, obra_actividad_id: null, obra_rubro_id: 1, capitulo: null, monto: 10 }]);
  assert.deepEqual(filasDeAsignacion([{ tipo: "linea", id: 185, monto: 5 }, { tipo: "actividad", id: 7, monto: 3 }], 10), [
    { factura_id: 10, obra_actividad_id: null, obra_rubro_id: null, capitulo: null, orden_cambio_linea_id: 185, monto: 5 },
    { factura_id: 10, obra_actividad_id: 7, obra_rubro_id: null, capitulo: null, orden_cambio_linea_id: null, monto: 3 },
  ]);
});

test("lo asignado se vuelve a editar como en la ventana de la factura", () => {
  assert.deepEqual(repartosDeAsignaciones([fila(1, 46), { factura_id: 10, obra_actividad_id: 7, monto: 69 }], RUBROS),
    [{ tipo: "rubro", id: 1, monto: 46 }, { tipo: "actividad", id: 7, monto: 69 }]);
  assert.equal(asignacionEnPalabras([fila(1, 46), fila(2, 69)], nombres), "3.2 Estructura metálica $46,00 + 5.1 Pintura interior $69,00");
});

test("la cola: en orden de TR, sin el rol ni las anuladas, y marca las que no cuadran", () => {
  const facturas = [
    { ...FACTURA, id: 10, tr: 50 },
    { ...FACTURA, id: 11, tr: 40, total: 115 },                 // asignada de menos
    { ...FACTURA, id: 12, tr: 45, origen: "rol" },              // el rol se asigna donde nace
    { ...FACTURA, id: 13, tr: 46, anulada_at: "2026-12-01" },   // anulada
  ];
  const asignaciones = [fila(2, 115), { ...fila(2, 50), factura_id: 11 }];
  const renglones = [...RENGLONES, { ...RENGLONES[0], id: 201, factura_id: 11, total: 100 }];
  const trs = [{ tr: 50, facturaId: 10 }, { tr: 40, facturaId: 11 }, { tr: 45, facturaId: 12 }, { tr: 46, facturaId: 13 }, { tr: 60, facturaId: null }];
  const cola = colaDeRevision({ trs, facturas, asignaciones, renglones, ...nombres });
  assert.deepEqual(cola.map(x => [x.tr, x.facturaId, x.paraMirar]), [[40, 11, true], [50, 10, false]]);
  assert.deepEqual(cola[0].avisos, ["Falta asignar $65,00."]);
  assert.equal(siguienteParaMirar(cola, -1, 1), 0);
  assert.equal(siguienteParaMirar(cola, 0, 1), -1);
  assert.equal(siguienteParaMirar(cola, 1, -1), 0);
});

// EL ✓ DE «REVISADA» (Hernán, 26/12/2026): «las TR ya revisadas poner un check
// que ya está así, no volver a revisar, a menos que se reingrese a la misma».
// Y si después alguien le cambia algo, «se va solo».
test("el ✓ vale mientras no cambie lo asignado, un renglón o el total", () => {
  const asig = [fila(2, 115)];
  const its = [{ ...RENGLONES[0], destino: "rubro:2" }, { ...RENGLONES[1], destino: "rubro:2" }];
  const huella = huellaDeRevision({ factura: FACTURA, asignaciones: asig, renglones: its });
  // No depende del orden en que llegan.
  assert.equal(huellaDeRevision({ factura: FACTURA, asignaciones: [...asig].reverse(), renglones: [...its].reverse() }), huella);
  const marcada = { ...FACTURA, revisada_at: "2026-12-26T15:00:00Z", revisada_por: "PERSONA DE PRUEBA", revisada_huella: huella };
  assert.deepEqual(revisionVigente({ factura: marcada, asignaciones: asig, renglones: its }), { cuando: "2026-12-26T15:00:00Z", quien: "PERSONA DE PRUEBA" });
  assert.equal(revisadaEnTexto(revisionVigente({ factura: marcada, asignaciones: asig, renglones: its })), "Revisada por PERSONA DE PRUEBA el 26/12/2026");
  // Se va solo: otro reparto, otro destino de un renglón, otro total.
  assert.equal(revisionVigente({ factura: marcada, asignaciones: [fila(2, 100), fila(3, 15)], renglones: its }), null);
  assert.equal(revisionVigente({ factura: marcada, asignaciones: asig, renglones: [its[0], { ...its[1], destino: "rubro:3" }] }), null);
  assert.equal(revisionVigente({ factura: { ...marcada, total: 120 }, asignaciones: asig, renglones: its }), null);
  assert.equal(revisionVigente({ factura: FACTURA, asignaciones: asig, renglones: its }), null);
  // La TR: todos sus documentos que cuentan, revisados; el anulado no cuenta.
  const anulada = { ...FACTURA, id: 99, anulada_at: "2026-12-01" };
  assert.ok(revisionDeLaTR({ facturas: [marcada, anulada], asignaciones: asig, renglones: its }));
  assert.equal(revisionDeLaTR({ facturas: [marcada, { ...FACTURA, id: 98 }], asignaciones: asig, renglones: its }), null);
});

test("la cola salta la revisada aunque no cuadre; y el PDF de todas no la pone entre las para mirar", () => {
  const asig11 = [{ ...fila(2, 50), factura_id: 11 }];
  const its11 = [{ ...RENGLONES[0], id: 201, factura_id: 11, total: 100 }];
  const f11 = { ...FACTURA, id: 11, tr: 40, total: 115 };
  const marcada = { ...f11, revisada_at: "2026-12-26T15:00:00Z", revisada_por: "PERSONA DE PRUEBA",
    revisada_huella: huellaDeRevision({ factura: f11, asignaciones: asig11, renglones: its11 }) };
  const cola = colaDeRevision({ trs: [{ tr: 40, facturaId: 11 }], facturas: [marcada], asignaciones: asig11, renglones: its11, ...nombres });
  assert.deepEqual(cola.map(x => [x.paraMirar, !!x.revisada]), [[false, true]]);
  assert.deepEqual(cola[0].avisos, ["Falta asignar $65,00."]);

  const e = armarTodasLasTR({ ...nombres, lista: [{ tr: 40, codigo: "PR9-TR40" }], facturas: [marcada], asignaciones: asig11, facturaItems: its11 });
  assert.deepEqual(e.bloques.map(b => b.titulo), ["PR9-TR40 · Directo en el control · sin proveedor · REVISADA"]);
  assert.match(e.bloques[0].nota, /^Revisada por PERSONA DE PRUEBA el 26\/12\/2026: está bien así\./);
  assert.deepEqual(e.resumen.map(r => [r.label, r.valor]), [["Transacciones", "1"], ["Para mirar", "0"], ["Revisadas", "1"], ["Sin documento todavía", "0"]]);

  // El expediente de la TR también lo dice, donde está a dónde se asignó.
  const x = armarExpediente({ tr: 40, facturas: [marcada], asignaciones: asig11, facturaItems: its11, ...nombres });
  const asignada = x.bloques.find(b => b.titulo.startsWith("Asignada a"));
  assert.equal(asignada.titulo, "Asignada a · REVISADA");
  assert.match(asignada.nota, /^Revisada por PERSONA DE PRUEBA el 26\/12\/2026: está bien así\./);
  // Si le cambian algo, el expediente deja de decirlo.
  const y = armarExpediente({ tr: 40, facturas: [marcada], asignaciones: [{ ...fila(2, 115), factura_id: 11 }], facturaItems: its11, ...nombres });
  assert.equal(y.bloques.find(b => b.titulo.startsWith("Asignada a")).titulo, "Asignada a");
});
