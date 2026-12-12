import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  destinoDe, columnasDelDestino, opcionesDeDestino, filtrarOpciones, textoDelDestino, pedidoDePropuesta, propuestasDe,
} from "../src/modules/compras/destinoDelRenglon.js";
import { desdeLosRenglones, renglonesDeLaCotizacion, cotizacionRepartida, repartosParaElControl } from "../src/modules/compras/repartoDeLaCompra.js";

// Hernán, 11/12/2026: «que se pueda abrir todos los rubros y con un buscador
// asignar el rubro de la factura o cotización a cada uno de los rubros o
// capítulos o prorrata del control… el camino de la asignación puede iniciar
// desde la proforma». Obra inventada: dos capítulos, cinco rubros.
const rubros = [
  { id: 11, capitulo: "CARPINTERÍA", numero: "1.1", descripcion: "Muebles bajos de cocina", total_base: 3000 },
  { id: 12, capitulo: "CARPINTERÍA", numero: "1.2", descripcion: "Puertas de madera tamboradas", total_base: 1000 },
  { id: 13, capitulo: "CARPINTERÍA", numero: "1.3", descripcion: "Closets de dormitorio", total_base: 4000 },
  { id: 21, capitulo: "PINTURA", numero: "2.1", descripcion: "Pintura de caucho interior", total_base: 900 },
  { id: 22, capitulo: "PINTURA", numero: "2.2", descripcion: "Empaste de paredes", total_base: 100 },
];
const actividades = [{ id: 7, codigo: "01", nombre: "Instalaciones" }, { id: 8, codigo: "X1", nombre: "Logística", extra: true }];

test("EL DESTINO va y vuelve de las tres columnas de la base: una sola, las otras vacías", () => {
  for (const d of ["rubro:12", "act:7", "cap:CARPINTERÍA"]) assert.equal(destinoDe(columnasDelDestino(d)), d);
  assert.deepEqual(columnasDelDestino("rubro:12"), { obra_rubro_id: 12, obra_actividad_id: null, capitulo: null });
  assert.deepEqual(columnasDelDestino(null), { obra_rubro_id: null, obra_actividad_id: null, capitulo: null });
  assert.deepEqual(columnasDelDestino("rubro:abc"), { obra_rubro_id: null, obra_actividad_id: null, capitulo: null });
  assert.equal(destinoDe({ obra_rubro_id: null, capitulo: null }), null);
  // Lo de la pantalla manda sobre lo de la base: es lo último que se eligió.
  assert.equal(destinoDe({ destino: "cap:PINTURA", obra_rubro_id: 12 }), "cap:PINTURA");
});

test("LAS OPCIONES, en el orden del presupuesto: cada capítulo con «Todo el capítulo, a prorrata» primero", () => {
  const o = opcionesDeDestino({ rubros, detalleDe: r => `queda $${r.total_base}` });
  assert.deepEqual(o.map(x => x.value), ["cap:CARPINTERÍA", "rubro:11", "rubro:12", "rubro:13", "cap:PINTURA", "rubro:21", "rubro:22"]);
  assert.equal(o[0].texto, "Todo el capítulo CARPINTERÍA, a prorrata");
  assert.equal(o[0].todo, true);
  assert.equal(o[2].texto, "1.2 Puertas de madera tamboradas");
  assert.equal(o[2].grupo, "CARPINTERÍA");
  assert.equal(o[2].detalle, "queda $1000");
  // Sin agrupaciones, salvo que se pidan (las pide el control de obra).
  assert.ok(!o.some(x => x.value.startsWith("act:")));
  const conAgrupaciones = opcionesDeDestino({ rubros, actividades, conAgrupaciones: true });
  assert.deepEqual(conAgrupaciones.filter(x => x.value.startsWith("act:")).map(x => [x.value, x.grupo]),
    [["act:7", "Agrupaciones del control"], ["act:8", "Fuera del presupuesto"]]);
});

test("EL BUSCADOR: por partes, sin tildes, en el rubro o en el capítulo", () => {
  const o = opcionesDeDestino({ rubros });
  const valores = q => filtrarOpciones(o, q).map(x => x.value);
  assert.deepEqual(valores("puer"), ["rubro:12"]);
  assert.deepEqual(valores("closet"), ["rubro:13"]);
  assert.ok(valores("carpinteria").includes("cap:CARPINTERÍA"), "sin tilde encuentra el capítulo");
  assert.ok(valores("carpinteria").includes("rubro:11"), "y sus rubros");
  assert.ok(!valores("carpinteria").includes("rubro:21"));
  assert.deepEqual(valores("puer mad"), ["rubro:12"]);
  assert.equal(valores("").length, o.length, "sin escribir nada, todas");
  assert.deepEqual(valores("ascensor"), []);
});

test("LO QUE DICE EL BOTÓN: el capítulo y el rubro, o el capítulo entero", () => {
  const o = opcionesDeDestino({ rubros });
  assert.equal(textoDelDestino("rubro:12", o), "CARPINTERÍA · 1.2 Puertas de madera tamboradas");
  assert.equal(textoDelDestino("cap:PINTURA", o), "Todo el capítulo PINTURA, a prorrata");
  assert.equal(textoDelDestino("rubro:999", o), "");
});

test("NOVA PROPONE: solo rubros de la obra, solo renglones de la lista, uno por renglón; null no se inventa", () => {
  const items = [{ id: 501, descripcion: "Puerta MDF 0,90" }, { id: 502, descripcion: "Bisagras" }, { id: 503, descripcion: "Pintura" }];
  const p = propuestasDe({ renglones: [
    { n: 1, rubro_id: 12 }, { n: 1, rubro_id: 13 },  // el mismo renglón dos veces: vale el primero
    { n: 2, rubro_id: null },                         // no está seguro: queda para el buscador
    { n: 3, rubro_id: 999 },                          // un rubro que no es de la obra
    { n: 9, rubro_id: 21 },                           // un renglón que no existe
  ] }, items, rubros);
  assert.deepEqual(p, [{ id: 501, destino: "rubro:12" }]);
  assert.deepEqual(propuestasDe("cualquier cosa", items, rubros), []);

  const pedido = pedidoDePropuesta([{ descripcion: "Puerta MDF 0,90", cantidad: 3, unidad: "u", monto: 450 }], rubros);
  const texto = pedido.messages[0].content;
  assert.match(texto, /1\. Puerta MDF 0,90 \(3 u · \$450,00\)/);
  assert.match(texto, /12:CARPINTERÍA · 1\.2 · Puertas de madera tamboradas/);
  assert.match(pedido.system, /null es mejor que adivinar/);
});

test("EL REPARTO DE LA COTIZACIÓN: los renglones de ese papel, sin los no aprobados", () => {
  const items = [
    { id: 1, adjunto_id: 40, descripcion: "Muebles bajos", monto: 600, obra_rubro_id: 11 },
    { id: 2, adjunto_id: 40, descripcion: "Puertas", monto: 300, capitulo: "CARPINTERÍA" },
    { id: 3, adjunto_id: 40, descripcion: "Pintura", monto: 100, aprobado: false, obra_rubro_id: 21 },
    { id: 4, adjunto_id: 41, descripcion: "Otra cotización", monto: 999, obra_rubro_id: 22 },
  ];
  const r = renglonesDeLaCotizacion(items, 40);
  assert.deepEqual(r.map(x => [x.id, x.destino, x.deLaCotizacion]), [[1, "rubro:11", true], [2, "cap:CARPINTERÍA", true]]);
  assert.equal(cotizacionRepartida(r), true);
  assert.equal(cotizacionRepartida([{ id: 9, destino: null }]), false);
});

test("LA FACTURA EN UN RENGLÓN HEREDA EL REPARTO DE LA COTIZACIÓN, llevado a su total; el capítulo, a prorrata de sus rubros", () => {
  // Cotización sin IVA: $600 a muebles bajos y $400 a «todo CARPINTERÍA».
  // La factura llega en un renglón por $1.150 (con IVA).
  const cotizacion = [
    { k: "c1", id: 1, monto: 600, destino: "rubro:11", deLaCotizacion: true },
    { k: "c2", id: 2, monto: 400, destino: "cap:CARPINTERÍA", deLaCotizacion: true },
  ];
  const r = desdeLosRenglones(cotizacion, 1150, rubros);
  const de = id => r.find(x => x.id === id)?.monto || 0;
  // 600/1000 de 1150 = 690 a muebles bajos; 460 al capítulo, por peso: 3000 : 1000 : 4000.
  assert.equal(Math.round((de(11)) * 100) / 100, 690 + 172.5);
  assert.equal(de(12), 57.5);
  assert.equal(de(13), 230);
  assert.equal(Math.round(r.reduce((t, x) => t + x.monto, 0) * 100) / 100, 1150);
  // Al control: todo con rubro, nada al destino de la orden.
  const { repartos } = repartosParaElControl(r, 1150, { obra_actividad_id: 7 });
  assert.equal(Math.round(repartos.reduce((t, x) => t + x.monto, 0) * 100) / 100, 1150);
  assert.ok(repartos.every(x => x.obra_rubro_id != null));
});

test("EN LA PANTALLA: la 217, el buscador en la orden y en el control, y el reparto guardado en la cotización", () => {
  const leer = p => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  const migracion = leer("supabase/migrations/217_rubro_de_cada_renglon.sql");
  for (const c of ["obra_rubro_id", "obra_actividad_id", "capitulo"]) assert.match(migracion, new RegExp(`add column if not exists ${c}`));
  assert.match(migracion, /No cambia ningún dato existente/);

  const renglones = leer("src/modules/compras/renglones.js");
  assert.match(renglones, /const DESTINO = "obra_rubro_id,obra_actividad_id,capitulo"/);
  assert.match(renglones, /update\(columnasDelDestino\(destino\)\)/);

  const orden = leer("src/modules/compras/ModalSolicitud.jsx");
  // En el presupuesto al costado, no en una lista (Hernán, 12/12/2026).
  assert.match(orden, /<DestinoEnElPresupuesto destino=\{destinoDe\(it\)\}/);
  assert.doesNotMatch(orden, /BuscadorDeDestino/);
  assert.doesNotMatch(orden, /<select value=\{form\.obra_(actividad|rubro)_id/);
  assert.match(leer("src/modules/compras/RenglonesDeCotizacion.jsx"), /<DestinoEnElPresupuesto destino=\{destinoDe\(x\)\}/);
  assert.doesNotMatch(leer("src/modules/compras/RepartoEntreRubros.jsx"), /<select/);
  assert.match(orden, /asignar=\{puedeAsignar \? \{ opciones: opcionesDeRubros, onDestino: ponerDestino/);
  assert.match(orden, /leidos\.length <= 1 && cotizacionRepartida\(renglonesDelPedido\)/);
  assert.doesNotMatch(orden, /<select value=\{it\.obra_rubro_id/);

  const control = leer("src/modules/controlObra/ModalFactura.jsx");
  // La factura del control, también en el presupuesto al costado (12/12/2026).
  assert.match(control, /<DestinoEnElPresupuesto destino=\{it\.destino \?\? null\} opciones=\{opcionesDeRubros\}/);
  assert.doesNotMatch(control, /BuscadorDeDestino/);
  assert.doesNotMatch(control, /<select value=\{it\.destino/);
  assert.doesNotMatch(control, /capElegido|Asignar a un rubro exacto|una agrupación entera: se reparte/);
});

test("LEER DE NUEVO no pierde lo repartido: el renglón que dice lo mismo conserva su destino", async () => {
  const { conservarDestinos } = await import("../src/modules/compras/destinoDelRenglon.js");
  const antes = [
    { descripcion: "Puertas de baño", obra_rubro_id: 12, obra_actividad_id: null, capitulo: null },
    { descripcion: "Closet  DORMITORIO", obra_rubro_id: null, obra_actividad_id: null, capitulo: "CARPINTERÍA" },
    { descripcion: "Bisagras", obra_rubro_id: null, obra_actividad_id: null, capitulo: null },
  ];
  const nuevas = [{ descripcion: "puertas de bano", monto: 200 }, { descripcion: "Closet dormitorio", monto: 300 }, { descripcion: "Tiradores", monto: 40 }];
  const r = conservarDestinos(nuevas, antes);
  assert.equal(r[0].obra_rubro_id, 12);
  assert.equal(r[0].monto, 200);
  assert.equal(r[1].capitulo, "CARPINTERÍA");
  assert.equal(r[1].obra_rubro_id, null);
  assert.equal(r[2].obra_rubro_id, undefined, "lo que no estaba, sin destino");
  // Sin la 217 no hay nada que conservar.
  assert.deepEqual(conservarDestinos(nuevas, []), nuevas);
});
