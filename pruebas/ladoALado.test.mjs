// Dos cotizaciones del mismo proveedor, lado a lado.
//
// Hernán, 8/12/2026: «En el comparativo de presupuestos o cotizaciones, se debe
// poder comparar cotizaciones de un mismo proveedor. También modificar su
// nombre para poner Vol 1 o 2. Se debe poder escoger por rubros (ya lo
// trabajamos). Se puede actualizar presupuestos y también actualizar versiones
// de un mismo proveedor para ver diferencias y así aplicar al presupuesto».
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  matrizDeCotizaciones, elegir, planDeAplicar, elegidosDe, repartoDeLoElegido,
  anterioresDe, heredarFilas, cambiosDeVersion,
  sinVolumen, nombreParaOtra, laAnteriorDe, esAnteriorALaVista, paraVerLaAnterior,
} from "../src/modules/presupuestos/matrizDeCotizaciones.js";

const CARPINTERIA = "CARPINTERÍA";
const CAPITULOS = [{ nombre: CARPINTERIA, orden: 1 }];
const linea = (descripcion, unidad, cantidad, precio_unitario, mas = {}) => ({ descripcion, unidad, cantidad, precio_unitario, capitulo: CARPINTERIA, ...mas });
const armar = (cotizaciones, items = []) => matrizDeCotizaciones({ capitulos: CAPITULOS, items, cotizaciones });
const comoLaVe = cot => armar([{ ...cot, reemplazada_at: null }]).empresas[0].renglones;

// Una carpintería inventada manda su cotización, y después la corrige: baja las puertas, sube el clóset y agrega un mueble.
const V1 = { id: 1, proveedor: "Maderas del Valle", archivo_id: 71, version: 1, reemplaza_a: null, reemplazada_at: "2026-12-08T15:00:00.000Z", elegidos: ["c1-0", "c1-1"], renglones: [
  linea("Puerta de dormitorio", "u", 6, 300), linea("Clóset de dormitorio", "ml", 10, 200), linea("Mesón de cocina", "ml", 4, 150),
] };
const LEIDA = [
  linea("Puerta de dormitorio", "u", 6, 280, { capitulo: "", filas: [] }), linea("Clóset de dormitorio", "ml", 10, 220, { capitulo: "", filas: [] }),
  linea("Mueble de baño", "u", 2, 400, { filas: [] }),
];
const V2 = { id: 2, proveedor: "Maderas del Valle", archivo_id: 72, version: 2, reemplaza_a: 1, reemplazada_at: null, elegidos: ["c1-0", "c1-1"], renglones: heredarFilas(LEIDA, comoLaVe(V1)) };
const OTRA = { id: 3, proveedor: "Otra Carpintería", archivo_id: 73, version: 1, reemplaza_a: null, reemplazada_at: null, renglones: [linea("Puerta de dormitorio", "u", 6, 310, { filas: ["c1-0"] })] };

test("«PONER VOL 1 O 2»: el nombre sin su volumen, escrito de cualquier forma", () => {
  assert.equal(sinVolumen("Maderas del Valle Vol 2"), "Maderas del Valle");
  assert.equal(sinVolumen("Maderas del Valle · Vol. 3"), "Maderas del Valle");
  assert.equal(sinVolumen("Maderas del Valle (volumen 2)"), "Maderas del Valle");
  assert.equal(sinVolumen("Maderas del Valle - VOL 12"), "Maderas del Valle");
  // Lo que no es un volumen queda como está.
  assert.equal(sinVolumen("Revol 2"), "Revol 2");
  assert.equal(sinVolumen("Volcán Maderas"), "Volcán Maderas");
  assert.equal(sinVolumen("Maderas 2000"), "Maderas 2000");
  assert.equal(sinVolumen(null), "");
});

test("subir OTRA del mismo proveedor: entra con el «Vol» que sigue, y la que ya estaba no se toca", () => {
  const A = { id: 1, proveedor: "Maderas del Valle", reemplazada_at: null };
  // De otro proveedor, o la primera: su nombre, sin tocar.
  assert.equal(nombreParaOtra("Maderas del Valle", []), "Maderas del Valle");
  assert.equal(nombreParaOtra("Otra Carpintería", [A]), "Otra Carpintería");
  // El mismo, aunque NOVA lo lea con otras mayúsculas o sin tilde.
  assert.equal(nombreParaOtra("MADERAS DEL VALLE", [A]), "MADERAS DEL VALLE Vol 2");
  assert.equal(nombreParaOtra("Carpinteria Lopez", [{ id: 9, proveedor: "Carpintería López", reemplazada_at: null }]), "Carpinteria Lopez Vol 2");
  // Con dos, la tercera. Y si la primera ya se renombró «Vol 1», igual.
  assert.equal(nombreParaOtra("Maderas del Valle", [A, { id: 2, proveedor: "Maderas del Valle Vol 2", reemplazada_at: null }]), "Maderas del Valle Vol 3");
  assert.equal(nombreParaOtra("Maderas del Valle", [{ ...A, proveedor: "Maderas del Valle Vol 1" }]), "Maderas del Valle Vol 2");
  // Un volumen que ya se usa no se repite.
  assert.equal(nombreParaOtra("Maderas del Valle Vol 2", [A, { id: 2, proveedor: "Maderas del Valle Vol 2", reemplazada_at: null }]), "Maderas del Valle Vol 3");
  // Si su papel ya trae un volumen que nadie usa, es el suyo.
  assert.equal(nombreParaOtra("Maderas del Valle Vol 5", [A]), "Maderas del Valle Vol 5");
  // Una versión guardada y oculta no cuenta: no está a la vista.
  assert.equal(nombreParaOtra("Maderas del Valle", [{ ...A, reemplazada_at: "2026-12-01T00:00:00Z" }]), "Maderas del Valle");
  assert.equal(nombreParaOtra("", [A]), "");
});

test("la versión anterior se pone AL LADO de la nueva: dos columnas juntas que comparten las filas", () => {
  assert.equal(laAnteriorDe(V2, [V1, V2]).id, 1);
  assert.equal(laAnteriorDe(V1, [V1, V2]), null);
  // Mientras está guardada, en la matriz solo va la nueva.
  assert.deepEqual(armar([V1, V2, OTRA]).empresas.map(e => e.id), [2, 3]);
  assert.equal(esAnteriorALaVista(V1, [V1, V2]), false);

  const p = paraVerLaAnterior(V2, [V1, V2, OTRA]);
  // Vuelve a la vista, sin nada elegido —lo elegido lo tiene la nueva— y con su «Vol» porque se llaman igual.
  assert.deepEqual(p, { id: 1, campos: { reemplazada_at: null, elegidos: [], proveedor: "Maderas del Valle Vol 1" } });
  const V1v = { ...V1, ...p.campos };
  const todas = [V1v, V2, OTRA];
  assert.equal(esAnteriorALaVista(V1v, todas), true);
  assert.equal(esAnteriorALaVista(V2, todas), false);
  // Ya está al lado: no hay nada más que traer.
  assert.equal(paraVerLaAnterior(V2, todas), null);
  assert.equal(paraVerLaAnterior(OTRA, todas), null);

  const m = armar(todas);
  // La anterior y la nueva, juntas y en ese orden; la otra empresa después.
  assert.deepEqual(m.empresas.map(e => [e.id, e.proveedor, e.version]), [[1, "Maderas del Valle Vol 1", 1], [2, "Maderas del Valle", 2], [3, "Otra Carpintería", 1]]);
  const filas = m.grupos[0].filas;
  // Cada fila, con lo que dice cada versión: las dos cotizan puertas y clóset; el mesón solo la anterior; el mueble solo la nueva.
  assert.deepEqual(filas.map(f => [f.clave, f.celdas[1]?.unitario ?? null, f.celdas[2]?.unitario ?? null]),
    [["c1-0", 300, 280], ["c1-1", 200, 220], ["c1-2", 150, null], ["c2-2", null, 400]]);
  // El menor de cada fila, entre las que la cotizan: la nueva en puertas, la anterior en el clóset.
  assert.deepEqual(filas.slice(0, 2).map(f => f.menor), ["2", "1"]);
  // Lo que ya estaba elegido sigue siendo de la nueva.
  assert.deepEqual(elegidosDe(todas), { "c1-0": 2, "c1-1": 2 });
});

test("«ESCOGER POR RUBROS»: una fila de la versión nueva y otra de la anterior, y cada una pasa con su precio y su nombre", () => {
  const V1v = { ...V1, ...paraVerLaAnterior(V2, [V1, V2]).campos };
  const m = armar([V1v, V2]);
  let elegidos = elegidosDe([V1v, V2]);
  // El clóset estaba más barato antes: se elige el de la anterior. Y el mesón, que la nueva ya no trae.
  elegidos = elegir(m, elegidos, 1, { fila: "c1-1" });
  elegidos = elegir(m, elegidos, 1, { fila: "c1-2" });
  elegidos = elegir(m, elegidos, 2, { fila: "c2-2" });
  assert.deepEqual(elegidos, { "c1-0": 2, "c1-1": 1, "c1-2": 1, "c2-2": 2 });
  const plan = planDeAplicar({ matriz: m, elegidos, items: [] });
  assert.deepEqual(plan.rubros.map(x => [x.descripcion, x.precio_base, x.cantidad, x.cotizacion_proveedor]).sort((a, b) => a[0].localeCompare(b[0])), [
    ["Clóset de dormitorio", 200, 10, "Maderas del Valle Vol 1"], ["Mesón de cocina", 150, 4, "Maderas del Valle Vol 1"],
    ["Mueble de baño", 400, 2, "Maderas del Valle"], ["Puerta de dormitorio", 280, 6, "Maderas del Valle"],
  ]);
  // Con cuánto queda cada una: dos renglones, uno por columna, aunque sean del mismo proveedor.
  assert.deepEqual(repartoDeLoElegido(plan.rubros).map(x => [x.proveedor, x.rubros, x.costo]).sort((a, b) => a[0].localeCompare(b[0])),
    [["Maderas del Valle", 2, 2480], ["Maderas del Valle Vol 1", 2, 2600]]);
});

test("«VER DIFERENCIAS»: con la anterior al lado, «qué cambió» sigue diciendo lo mismo", () => {
  const V1v = { ...V1, ...paraVerLaAnterior(V2, [V1, V2]).campos };
  const cambios = todas => cambiosDeVersion({ matriz: armar(todas), anterior: armar(anterioresDe(todas)), cotId: 2, anteriorId: 1 });
  const oculta = cambios([V1, V2]), alLado = cambios([V1v, V2]);
  // Las mismas filas con los mismos precios; solo cambia el orden, que ahora es el de la matriz.
  const lista = c => c.filas.map(f => [f.descripcion, f.que, f.antes, f.ahora]).sort((a, b) => a[0].localeCompare(b[0]));
  assert.deepEqual(lista(alLado), lista(oculta));
  assert.deepEqual(alLado.filas.map(f => [f.descripcion, f.que]),
    [["Puerta de dormitorio", "bajo"], ["Clóset de dormitorio", "subio"], ["Mesón de cocina", "ya_no"], ["Mueble de baño", "nuevo"]]);
  assert.deepEqual([alLado.antes, alLado.ahora, alLado.diferencia], [oculta.antes, oculta.ahora, oculta.diferencia]);
});

test("DOS RENGLONES QUE SE LLAMAN IGUAL: en la versión nueva cada uno sigue en su fila, y no se inventan diferencias", () => {
  // Como en dos de sus cotizaciones reales: el mismo nombre dos veces, con otra unidad y otro precio.
  const R1 = { id: 7, proveedor: "Pisos del Sur", version: 1, reemplaza_a: null, reemplazada_at: "2026-12-08T15:00:00.000Z", elegidos: [], renglones: [
    linea("Piso de madera", "m2", 80, 45), linea("Barredera", "ml", 60, 6), linea("Piso de madera", "ml", 12, 30),
  ] };
  const igualita = R1.renglones.map(r => ({ ...r, capitulo: "", filas: [] }));
  const heredados = heredarFilas(igualita, comoLaVe(R1));
  assert.deepEqual(heredados.map(r => r.filas), [["c7-0"], ["c7-1"], ["c7-2"]]);
  const R2 = { id: 8, proveedor: "Pisos del Sur", version: 2, reemplaza_a: 7, reemplazada_at: null, elegidos: [], renglones: heredados };
  const cambio = cambiosDeVersion({ matriz: armar([R1, R2]), anterior: armar(anterioresDe([R1, R2])), cotId: 8, anteriorId: 7 });
  assert.deepEqual([cambio.filas.length, cambio.diferencia], [0, 0]);
  // Si solo cambia el precio del segundo, es ese el que dice que bajó.
  const conRebaja = heredarFilas(igualita.map((r, i) => (i === 2 ? { ...r, precio_unitario: 25 } : r)), comoLaVe(R1));
  const R3 = { ...R2, renglones: conRebaja };
  const c3 = cambiosDeVersion({ matriz: armar([R1, R3]), anterior: armar(anterioresDe([R1, R3])), cotId: 8, anteriorId: 7 });
  assert.deepEqual(c3.filas.map(f => [f.clave, f.que, f.antes, f.ahora]), [["c7-2", "bajo", 30, 25]]);
  // Y si la nueva trae uno más con ese nombre, ese es el nuevo: va a su propia fila, en el mismo capítulo.
  const conOtro = heredarFilas([...igualita, linea("Piso de madera", "u", 1, 500, { capitulo: "", filas: [] })], comoLaVe(R1));
  assert.deepEqual(conOtro.map(r => [r.capitulo, r.filas]), [[CARPINTERIA, ["c7-0"]], [CARPINTERIA, ["c7-1"]], [CARPINTERIA, ["c7-2"]], [CARPINTERIA, []]]);
});

test("si a la nueva ya se le cambió el nombre, la anterior vuelve con el suyo", () => {
  const renombrada = { ...V2, proveedor: "Maderas del Valle Vol 2" };
  assert.deepEqual(paraVerLaAnterior(renombrada, [V1, renombrada]).campos, { reemplazada_at: null, elegidos: [] });
});

test("las dos TOTALIZARON: cada versión se compara por su total, en la misma fila, y se elige una", () => {
  const T1 = { id: 5, proveedor: "Vidrios Andinos", version: 1, reemplaza_a: null, reemplazada_at: "2026-12-08T15:00:00.000Z", elegidos: [], renglones: [linea("Ventanería completa", "glb", 1, 12000)] };
  const T2 = { id: 6, proveedor: "Vidrios Andinos", version: 2, reemplaza_a: 5, reemplazada_at: null, elegidos: [],
    renglones: heredarFilas([linea("Ventanería completa", "glb", 1, 11000, { capitulo: "", filas: [] })], comoLaVe(T1)) };
  const T1v = { ...T1, ...paraVerLaAnterior(T2, [T1, T2]).campos };
  const m = armar([T1v, T2]);
  const g = m.grupos[0];
  assert.equal(g.filas.length, 1);
  assert.deepEqual([g.sub[5].total, g.sub[5].totaliza, g.sub[6].total, g.sub[6].totaliza], [12000, true, 11000, true]);
  // Ningún número repartido ni estimado: cada celda es el total que dio esa versión.
  assert.deepEqual([g.filas[0].celdas[5].total, g.filas[0].celdas[6].total], [12000, 11000]);
  const elegidos = elegir(m, {}, 5, { capitulo: CARPINTERIA });
  assert.deepEqual(planDeAplicar({ matriz: m, elegidos, items: [] }).rubros.map(x => [x.cotizacion_proveedor, x.costo]), [["Vidrios Andinos Vol 1", 12000]]);
});

test("la pantalla: el nombre se nota editable, la anterior se pone al lado y se oculta sin borrarla", () => {
  const pantalla = readFileSync(new URL("../src/modules/presupuestos/MatrizCotizaciones.jsx", import.meta.url), "utf8");
  for (const clase of ["nombre-editable", "nombre-de-cotizacion", "anterior-al-lado", "ocultar-anterior"]) assert.match(pantalla, new RegExp(`className="${clase}"`), clase);
  // Otra del mismo proveedor: el nombre sale de las que hay EN ESE MOMENTO, también al subir varias juntas.
  assert.match(pantalla, /const nombre = nombreParaOtra\(leido, lasQueHay\);/);
  assert.match(pantalla, /lasQueHay = \[\.\.\.lasQueHay, r\.cotizacion\];/);
  // Ocultar es volver a guardarla: no se borra.
  const ocultar = pantalla.slice(pantalla.indexOf("async function ocultarLaAnterior"), pantalla.indexOf("// UNA VERSIÓN NUEVA DE LA MISMA EMPRESA"));
  assert.match(ocultar, /const campos = \{ reemplazada_at: new Date\(\)\.toISOString\(\), elegidos: \[\] \};/);
  assert.doesNotMatch(ocultar, /borrarCotizacion|\.delete\(/);
  // A una anterior puesta al lado no se le sube una versión nueva ni se la quita: se la oculta.
  assert.match(pantalla, /\{puedeEditar && !alLado && \(\s+<button className="nueva-version"/);
  assert.match(pantalla, /\{puedeEditar && !alLado && \(quitando === e\.id/);
  // Un nombre vacío no se guarda.
  assert.match(pantalla, /if \(!nombre\) ev\.target\.value = e\.proveedor; else if \(nombre !== e\.proveedor\) cambiar\(cot, \{ proveedor: nombre \}\);/);
  assert.doesNotMatch(pantalla, /window\.confirm|\bconfirm\(/);
  // En el iPad, letra de 16 para que no haga zoom al tocar el nombre.
  const estilos = readFileSync(new URL("../src/theme/tokens.css", import.meta.url), "utf8");
  assert.match(estilos, /@media \(pointer: coarse\) \{\s+\.nombre-de-cotizacion \{ font-size: 16px !important; \}\s+\}/);
});
