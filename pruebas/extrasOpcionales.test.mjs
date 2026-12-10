// Extras opcionales: capítulos debajo del total, que no suman.
//
// Hernán, 7/12/2026: capítulos de extras después del total, «que no sumen al
// presupuesto por si el cliente desea agregar esos extras». 8/12/2026: quedan
// las dos cosas (los extras del capítulo siguen sumando), se elige al exportar
// si salen, y su valor va con honorarios e IVA.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  esOpcional, nombresOpcionales, hayOpcionales, losQueSuman, losOpcionales, estaPartida, partirOpcionales,
  conOpcional, valorDeOpcionales, paraValorarOpcionales, opcionalesDelDocumento,
} from "../src/modules/presupuestos/opcionales.js";
import { estructura } from "../src/modules/presupuestos/estructura.js";
import { cuadreConElPresupuesto } from "../src/modules/controlObra/cuadreConElPresupuesto.js";
import { fotoParaElCliente, elegidosSinUtilidad } from "../src/modules/presupuestos/presupuestoParaElCliente.js";

const codigoDe = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const CAPS = [{ nombre: "OBRA GRIS", orden: 1 }, { nombre: "ACABADOS", orden: 2, subcapitulos: ["Pisos"] }, { nombre: "PISCINA", orden: 3, opcional: true }, { nombre: "PAISAJISMO", orden: 4, opcional: true }];
const rubro = (id, capitulo, total, mas = {}) => ({ id, capitulo, total, descripcion: `Rubro ${id}`, unidad: "u", cantidad: 1, precio_unitario: total, orden: id, ...mas });
const ITEMS = [
  rubro(1, "OBRA GRIS", 1000), rubro(2, "ACABADOS", 500), rubro(3, "ACABADOS", 200, { extra: true }),
  rubro(4, "PISCINA", 8000), rubro(5, "PAISAJISMO", 2000),
];

test("un presupuesto sin capítulos opcionales no cambia en nada", () => {
  const caps = [{ nombre: "A", orden: 1 }, { nombre: "B", orden: 2 }], items = [rubro(1, "A", 10), rubro(2, "B", 20)];
  assert.equal(hayOpcionales(caps), false);
  // Las mismas listas, no copias: nada que comparar ni que volver a guardar.
  assert.equal(losQueSuman(items, caps), items);
  assert.deepEqual(losOpcionales(items, caps), []);
  assert.equal(estaPartida(caps), true);
  assert.equal(partirOpcionales(caps), caps);
  assert.deepEqual(valorDeOpcionales(items, caps, { honorarios_pct: 10, iva_pct: 15 }).total, 0);
  assert.equal(opcionalesDelDocumento(null, {}), null);
  assert.equal(opcionalesDelDocumento({ capitulos: [], items: [] }, {}), null);
  // Un presupuesto que no trae la lista de capítulos (los de antes): todo suma.
  assert.equal(losQueSuman(items, null), items);
  assert.equal(losQueSuman(items, undefined), items);
});

test("LOS OPCIONALES NO SUMAN; los extras del capítulo de siempre, sí", () => {
  assert.deepEqual([...nombresOpcionales(CAPS)], ["PISCINA", "PAISAJISMO"]);
  // El rubro 3 es un «extra del capítulo» (migración 122): sigue sumando.
  assert.deepEqual(losQueSuman(ITEMS, CAPS).map(i => i.id), [1, 2, 3]);
  assert.deepEqual(losOpcionales(ITEMS, CAPS).map(i => i.id), [4, 5]);
  assert.equal(esOpcional(CAPS[0]), false);
  assert.equal(esOpcional(CAPS[2]), true);
});

test("los opcionales van al final, cada grupo en su orden", () => {
  // Se agregó un capítulo nuevo: entró al final, debajo de los opcionales.
  const conNuevo = [...CAPS, { nombre: "CUBIERTA", orden: 5 }];
  assert.equal(estaPartida(conNuevo), false);
  const partida = partirOpcionales(conNuevo);
  assert.deepEqual(partida.map(c => [c.nombre, c.orden, !!c.opcional]),
    [["OBRA GRIS", 1, false], ["ACABADOS", 2, false], ["CUBIERTA", 3, false], ["PISCINA", 4, true], ["PAISAJISMO", 5, true]]);
  // Conserva lo demás de cada capítulo.
  assert.deepEqual(partida[1].subcapitulos, ["Pisos"]);
  assert.equal(estaPartida(partida), true);
  assert.equal(partirOpcionales(partida), partida);
  assert.equal(estaPartida([]), true);
});

test("pasar un capítulo a opcional, e incluirlo de nuevo", () => {
  const aOpcional = conOpcional(CAPS, "OBRA GRIS", true);
  assert.deepEqual(aOpcional.map(c => [c.nombre, c.orden, !!c.opcional]),
    [["ACABADOS", 1, false], ["PISCINA", 2, true], ["PAISAJISMO", 3, true], ["OBRA GRIS", 4, true]]);
  // Incluirlo: va al final de los que suman, antes de los opcionales, y pierde la marca.
  const incluido = conOpcional(CAPS, "PAISAJISMO", false);
  assert.deepEqual(incluido.map(c => [c.nombre, c.orden, "opcional" in c]),
    [["OBRA GRIS", 1, false], ["ACABADOS", 2, false], ["PAISAJISMO", 3, false], ["PISCINA", 4, true]]);
  // Conserva sus subcapítulos.
  assert.deepEqual(conOpcional(CAPS, "ACABADOS", true).at(-1), { nombre: "ACABADOS", orden: 4, subcapitulos: ["Pisos"], opcional: true });
  // Lo que ya está así, o un capítulo que no existe: la misma lista.
  assert.equal(conOpcional(CAPS, "PISCINA", true), CAPS);
  assert.equal(conOpcional(CAPS, "OBRA GRIS", false), CAPS);
  assert.equal(conOpcional(CAPS, "NO EXISTE", true), CAPS);
  assert.deepEqual(CAPS.map(c => c.orden), [1, 2, 3, 4], "no cambia la lista que recibe");
});

test("«CON HONORARIOS E IVA»: cuánto serían los opcionales si el cliente los agrega", () => {
  const v = valorDeOpcionales(ITEMS, CAPS, { honorarios_pct: 10, iva_pct: 15 });
  // 8.000 + 2.000 = 10.000; 10 % de honorarios = 1.000; IVA 15 % de 11.000 = 1.650.
  assert.deepEqual([v.rubros, v.subtotal, v.honorarios_monto, v.iva, v.total], [2, 10000, 1000, 1650, 12650]);
  assert.deepEqual(v.capitulos, [{ nombre: "PISCINA", rubros: 1, subtotal: 8000 }, { nombre: "PAISAJISMO", rubros: 1, subtotal: 2000 }]);
  // Varios honorarios: los de porcentaje se aplican; el de monto fijo no se repite.
  const p = { iva_pct: 15, honorarios: [{ nombre: "Dirección", tipo: "pct", valor: 8 }, { nombre: "Diseño", tipo: "monto", valor: 5000 }] };
  const varios = valorDeOpcionales(ITEMS, CAPS, p);
  assert.deepEqual([varios.honorarios_monto, varios.iva, varios.total], [800, 1620, 12420]);
  assert.deepEqual(paraValorarOpcionales(p).honorarios, [{ nombre: "Dirección", tipo: "pct", valor: 8 }]);
  assert.equal(p.honorarios.length, 2, "no cambia el presupuesto que recibe");
  // Sin IVA, si el presupuesto se presenta sin IVA.
  assert.equal(valorDeOpcionales(ITEMS, CAPS, { honorarios_pct: 10, iva_pct: 15 }, false).total, 11000);
});

test("EN EL DOCUMENTO: siguen la numeración del presupuesto y traen su valor aparte", () => {
  const delPresupuesto = estructura({ capitulos: CAPS.filter(c => !esOpcional(c)), items: losQueSuman(ITEMS, CAPS) });
  assert.deepEqual(delPresupuesto.map(c => c.numero), ["1", "2"]);
  const opc = { capitulos: CAPS.filter(esOpcional), items: losOpcionales(ITEMS, CAPS) };
  const O = opcionalesDelDocumento(opc, { honorarios_pct: 10, iva_pct: 15 }, { desde: delPresupuesto.length });
  // El presupuesto tiene 2 capítulos: los opcionales son el 3 y el 4, como en la pantalla.
  assert.deepEqual(O.caps.map(c => [c.numero, c.nombre, c.subtotal]), [["3", "PISCINA", 8000], ["4", "PAISAJISMO", 2000]]);
  assert.deepEqual(O.caps[0].rubros.map(r => r.numero), ["3.1"]);
  assert.deepEqual([O.tot.subtotal, O.tot.honorarios_monto, O.tot.iva, O.tot.total], [10000, 1000, 1650, 12650]);
  assert.equal(O.iva, null, "el IVA va al final si no se pidió en cada rubro");
  // Sin `desde` la estructura numera como siempre: nada cambia para los demás.
  assert.deepEqual(estructura({ capitulos: CAPS, items: ITEMS }).map(c => c.numero), ["1", "2", "3", "4"]);
});

test("en el documento, con el IVA en cada rubro: cada opcional con su IVA y el total con IVA adentro", () => {
  const opc = { capitulos: CAPS.filter(esOpcional), items: losOpcionales(ITEMS, CAPS) };
  const O = opcionalesDelDocumento(opc, { honorarios_pct: 10, iva_pct: 15 }, { desde: 2, ivaEnRubros: true });
  assert.deepEqual(O.iva.de(opc.items[0]), { iva: 1200, conIva: 9200 });
  assert.equal(O.iva.conIva, 11500);
  // Rubros con IVA más honorarios con IVA: el mismo total que con el IVA al final.
  assert.equal(O.iva.total, 12650);
  assert.equal(O.iva.total, O.tot.total);
  // Sin IVA, o en el formato para cotizar (sin precios), no hay IVA por rubro.
  assert.equal(opcionalesDelDocumento(opc, { iva_pct: 15 }, { ivaEnRubros: true, conIva: false }).iva, null);
  assert.equal(opcionalesDelDocumento(opc, { iva_pct: 15 }, { ivaEnRubros: true, conPrecio: false }).iva, null);
});

test("EL CONTROL DE LA OBRA no reclama los opcionales: no bajan hasta que se incluyen", () => {
  const presupuesto = { subtotal: 1700, iva_pct: 15, total: 1955, honorarios_monto: 0, capitulos: CAPS };
  const baja = losQueSuman(ITEMS, CAPS);
  const rubros = baja.map(i => ({ id: 100 + i.id, numero: i.id, descripcion: i.descripcion, capitulo: i.capitulo, iva_pct: 15,
    total_base: Math.round(i.total * 115) / 100, origen: "base", presupuesto_item_id: i.id }));
  const c = cuadreConElPresupuesto({ rubros, presupuesto, items: ITEMS });
  assert.equal(c.cuadra, true);
  assert.deepEqual(c.sinRubro, [], "la piscina y el paisajismo no «faltan» en el control");
  // Sin la marca en la lista, esos renglones sí se reclaman, como siempre.
  const sinMarca = cuadreConElPresupuesto({ rubros, presupuesto: { ...presupuesto, capitulos: CAPS.map(({ opcional, ...x }) => x) }, items: ITEMS });
  assert.deepEqual(sinMarca.sinRubro.map(x => x.id), [4, 5]);
});

test("AL CLIENTE, por su enlace, los opcionales no le llegan: ni sus rubros ni su plata", () => {
  const presupuesto = { id: 9, nombre: "Casa de prueba", honorarios_pct: 10, iva_pct: 15 };
  const items = ITEMS.map(i => ({ ...i, precio_base: i.total, utilidad_pct: 0 }));
  const foto = fotoParaElCliente({ presupuesto, capitulos: CAPS, items, cotizaciones: [], elegidos: {} });
  assert.deepEqual(foto.capitulos.map(c => c.nombre), ["OBRA GRIS", "ACABADOS"]);
  // 1.700 de lo que suma; 10 % de honorarios; IVA 15 %.
  assert.deepEqual([foto.totales.subtotal, foto.totales.total], [1700, 2150.5]);
  assert.equal(JSON.stringify(foto).includes("PISCINA"), false);
  assert.equal(JSON.stringify(foto).includes("8000"), false);
  assert.equal(elegidosSinUtilidad({ capitulos: CAPS, items, cotizaciones: [], elegidos: {} }), 0);
  // Sin opcionales, la foto es la de siempre.
  const sin = CAPS.map(({ opcional, ...x }) => x);
  assert.deepEqual(fotoParaElCliente({ presupuesto, capitulos: sin, items, cotizaciones: [], elegidos: {} }).capitulos.map(c => c.nombre),
    ["OBRA GRIS", "ACABADOS", "PISCINA", "PAISAJISMO"]);
});

test("QUÉ CAPÍTULO ES OPCIONAL SE DICE EN UN SOLO LUGAR: la lista de capítulos del presupuesto", () => {
  const pantalla = codigoDe("../src/modules/ModuloPresupuestos.jsx");
  // La lista se guarda con la marca, y los opcionales siempre al final.
  assert.match(pantalla, /const limpia = partirOpcionales\(lista\)\.map\(\(c, k\) => \(\{[^\n]*\.\.\.\(c\.opcional \? \{ opcional: true \} : \{\}\) \}\)\);/);
  // Los rubros no llevan marca propia: no hay columna ni migración que correr.
  assert.doesNotMatch(pantalla, /update\(\{ opcional/);
  assert.doesNotMatch(pantalla, /migración 212/);
  // Pasar a opcional guarda primero la lista, y sin eso no cambia nada.
  const poner = pantalla.slice(pantalla.indexOf("async function ponerOpcional("), pantalla.indexOf("async function agregarCapituloOpcional("));
  assert.ok(poner.indexOf("guardarCapitulos(lista, pid, { callado: true })") < poner.indexOf("setCapitulosActivos(lista)"));
  assert.match(poner, /if \(error\) \{ setAvisoTitulo\([^\n]*return false; \}/);
  assert.match(poner, /await recalcTotales\(numerados, \{\}, lista\);/);
  // El total del presupuesto se guarda sin ellos.
  assert.match(pantalla, /async function recalcTotales\(itemsList, overrides=\{\}, caps=capsRef\.current\)/);
  // La copia de un presupuesto lleva su lista de capítulos: los opcionales de la v1 no pasan a sumar en la v2.
  const duplicar = pantalla.slice(pantalla.indexOf("async function duplicarPresupuesto("), pantalla.indexOf("const { data: orig }"));
  assert.match(duplicar, /\.\.\.\(listaDeCapitulos\?\.length \? \{ capitulos: listaDeCapitulos \} : \{\}\),/);
  // Sin ventanas del navegador para preguntar.
  assert.doesNotMatch(poner, /window\.confirm|confirm\(/);
});

test("LA PANTALLA los dibuja debajo del total, con su valor, y las etapas no los cuentan", () => {
  const pantalla = codigoDe("../src/modules/ModuloPresupuestos.jsx");
  assert.match(pantalla, /\{capitulosActivos\.filter\(c=>!esOpcional\(c\)\)\.map\(dibujarCapitulo=cap=>\{/);
  assert.match(pantalla, /\{capitulosActivos\.filter\(esOpcional\)\.map\(dibujarCapitulo\)\}/);
  // Los que suman se dibujan antes que los opcionales.
  assert.ok(pantalla.indexOf(".map(dibujarCapitulo=cap=>{") < pantalla.indexOf("capitulosActivos.filter(esOpcional).map(dibujarCapitulo)"));
  for (const clase of ["extras-opcionales", "valor-de-opcionales", "total-de-opcionales", "pasar-a-opcionales", "incluir-en-el-presupuesto", "mas-capitulo-opcional"])
    assert.ok(pantalla.includes(clase), `falta ${clase}`);
  assert.match(pantalla, /<PanelEtapas items=\{itemsQueSuman\} capitulos=\{capitulosActivos\.filter\(c=>!esOpcional\(c\)\)\}/);
  // En «Etapas» y «Revisar» los capítulos no se arman: la sección de opcionales tampoco se dibuja ahí.
  assert.match(pantalla, /\{modoDetalle==="armar"&&dibujarCapitulo&&<>/);
});

test("AL EXPORTAR SE ELIGE: sin marcar la casilla, el documento no los trae", () => {
  const exportar = codigoDe("../src/modules/presupuestos/ExportarPresupuesto.jsx");
  // El documento se arma con lo que suma; los opcionales van aparte.
  assert.match(exportar, /const items = useMemo\(\(\) => losQueSuman\(todosLosItems, todosLosCapitulos\), \[todosLosItems, todosLosCapitulos\]\);/);
  assert.match(exportar, /const \[conOpcionales, setConOpcionales\] = useState\(false\);/);
  assert.match(exportar, /const opcionales = conOpcionales && itemsOpcionales\.length \? \{ capitulos: capitulosOpcionales, items: itemsOpcionales \} : null;/);
  assert.match(exportar, /className="incluir-opcionales" checked=\{conOpcionales\}/);
  // Lo elegido queda con el presupuesto, y solo si se marcó.
  assert.match(exportar, /\.\.\.\(conOpcionales \? \{ conOpcionales: true \} : \{\}\),/);
  assert.match(exportar, /setConOpcionales\(propia\.conOpcionales === true\);/);
  // El PDF y el Excel los escriben después del total, con sus propias sumas.
  const doc = codigoDe("../src/modules/presupuestos/documentoPresupuesto.js");
  const pdf = doc.slice(doc.indexOf("export async function pdfPresupuesto("), doc.indexOf("export async function excelPresupuesto("));
  const excel = doc.slice(doc.indexOf("export async function excelPresupuesto("));
  assert.ok(pdf.indexOf('["TOTAL", `$ ${money(tot.total)}`]') < pdf.indexOf('espaciado("EXTRAS OPCIONALES"'));
  assert.ok(pdf.indexOf('espaciado("EXTRAS OPCIONALES"') < pdf.indexOf('espaciado("NOTAS Y CONDICIONES"'));
  assert.match(pdf, /"No están incluidos en el total del presupuesto\."/);
  assert.match(pdf, /\["TOTAL DE LOS EXTRAS OPCIONALES", `\$ \$\{money\(VO\.tot\.total\)\}`\]/);
  assert.ok(excel.indexOf('lineaTotal("TOTAL", ') < excel.indexOf("escribirCapitulos(O.caps, "));
  // Sus celdas no entran en las del subtotal del presupuesto.
  assert.match(excel, /const celdasO = \[\], celdasDeCapO = new Map\(\);\n\s+escribirCapitulos\(O\.caps, porBloques\(O\.caps\), O\.iva, celdasO, \[\], celdasDeCapO\);/);
  assert.match(excel, /lineaTotal\("TOTAL DE OPCIONALES", /);
});

test("LA OBRA Y EL CRONOGRAMA no reciben los opcionales", () => {
  assert.match(codigoDe("../src/modules/controlObra/ActivarObra.jsx"), /setItems\(losQueSuman\(data \|\| \[\], p\.capitulos\)\);/);
  const crono = codigoDe("../src/modules/cronograma/ModuloCronograma.jsx");
  assert.match(crono, /capitulosComoAgrupaciones\(losQueSuman\(data \|\| \[\], fuente\.capitulos\), fuente\.iva_pct\)/);
  assert.match(crono, /select\("id,nombre,estado,archivado_at,created_at,iva_pct,total,capitulos"\)/);
});
