// EL ANEXO CON LAS FOTOS DE LO COTIZADO, SIN PRECIOS.
//
// Hernán, 30/12/2026: «ingresé una cotización que lleva fotos y descripción, me
// gustaría poner esos elementos como anexos... para que el cliente vea lo
// cotizado, sin los precios, ya que en presupuesto los variamos para arriba»; y
// «podría escoger cuál es el documento a sacar fotos y descripción y ahí lo
// organices en la exportación».
//
// Acá se arma una cotización inventada en PDF —membrete con logo, tres muebles
// con su foto, su descripción y sus precios—, se lee con el lector de verdad,
// se empareja con un presupuesto inventado y se dibuja el anexo. Lo que se
// comprueba es lo que le importa: cada foto con su rubro, y ni un precio ni el
// nombre del proveedor en lo que le llega al cliente.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { cajasDeLaPagina, puedeSerFoto, renglonesConFoto, emparejarFotos, aRGBA, dichoDeLasFotos, MINIMO } from "../src/modules/presupuestos/fotosDeLaCotizacion.js";
import { leerFotosDelPdf } from "../src/modules/presupuestos/leerFotosDelPdf.js";
import { gruposDelAnexo, dibujarAnexo, tamanoEnElPapel, TITULO_DEL_ANEXO, LADO_DE_LA_FOTO } from "../src/modules/presupuestos/anexoEnElPdf.js";
import { estructura } from "../src/modules/presupuestos/estructura.js";

const req = createRequire(import.meta.url);
const { jsPDF } = req("jspdf");
const pdfjs = req("pdfjs-dist/legacy/build/pdf.js");
const fuente = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");

// Una imagen lisa de un color: se reconoce por su primer punto.
const lisa = (w, h, [r, g, b]) => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < data.length; i += 4) { data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255; }
  return { data, width: w, height: h };
};
const color = img => [img.data[0], img.data[1], img.data[2]];

const PROVEEDOR = "MUEBLES INVENTADOS DEL VALLE S.A.";
const PRODUCTOS = [
  { foto: lisa(120, 90, [200, 30, 30]), precio: "1.250,00", total: "5.000,00", cant: "4",
    lineas: ["MESON DE TALLER PARA CUATRO PUESTOS MEDIDAS 2210X1130 MM.", "Tablero de pino cepillado con borde redondeado. Patas de tubo cuadrado.", "Incluye repisa inferior y ganchos laterales."] },
  { foto: lisa(90, 130, [30, 160, 60]), precio: "310,50", total: "3.726,00", cant: "12",
    lineas: ["BANQUETA APILABLE DE VISITA MODELO BRISA.", "Asiento y respaldo de polipropileno. Patas de acero pintado.", "Se entrega armada."] },
  { foto: lisa(140, 70, [40, 60, 210]), precio: "890,00", total: "1.780,00", cant: "2",
    lineas: ["APARADOR BAJO DE TRES HOJAS MEDIDAS 1420X480X860 MM.", "Hojas corredizas con tirador embutido y entrepaño fijo."] },
];

/** La cotización inventada, como la mandaría un proveedor: una tabla con foto, descripción, cantidad, precio y total. */
function cotizacionInventada(productos = PRODUCTOS) {
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  doc.addImage(lisa(134, 80, [10, 10, 10]), "RGBA", 36, 40, 50, 30, "logo");
  doc.setFontSize(11); doc.text(PROVEEDOR, 100, 55);
  doc.setFontSize(8); doc.text("RUC 1790000000001 · COTIZACION 0042", 100, 68);
  let y = 120;
  productos.forEach((p, k) => {
    const alto = p.foto.height * 56 / p.foto.width;
    doc.addImage(p.foto, "RGBA", 100, y, 56, alto, `p${k}`);
    doc.setFontSize(7.5);
    p.lineas.forEach((l, i) => doc.text(l, 170, y + 9 + i * 9));
    doc.text(p.cant, 440, y + 9); doc.text(p.precio, 470, y + 9); doc.text(p.total, 520, y + 9);
    y += Math.max(alto, p.lineas.length * 9) + 18;
  });
  doc.text("SUBTOTAL 10.506,00", 440, y + 10);
  return new Uint8Array(doc.output("arraybuffer"));
}

const RUBROS = [
  { id: 11, capitulo: "MOBILIARIO", orden: 1, unidad: "u", cantidad: 4, precio_unitario: 1600, total: 6400,
    descripcion: "MESON DE TALLER PARA CUATRO PUESTOS MEDIDAS 2210X1130 MM. Tablero de pino cepillado con borde redondeado. Patas de tubo cuadrado. Incluye repisa inferior y ganchos laterales." },
  // La descripción se acortó en el presupuesto: sigue siendo la de ese papel.
  { id: 12, capitulo: "MOBILIARIO", orden: 2, unidad: "u", cantidad: 12, precio_unitario: 400, total: 4800,
    descripcion: "BANQUETA APILABLE DE VISITA MODELO BRISA. Asiento y respaldo de polipropileno." },
  { id: 13, capitulo: "MOBILIARIO", orden: 3, unidad: "u", cantidad: 2, precio_unitario: 1100, total: 2200,
    descripcion: "APARADOR BAJO DE TRES HOJAS MEDIDAS 1420X480X860 MM. Hojas corredizas con tirador embutido y entrepaño fijo." },
  { id: 21, capitulo: "OBRA CIVIL", orden: 4, unidad: "m2", cantidad: 80, precio_unitario: 12, total: 960,
    descripcion: "Pintura de caucho en paredes interiores, dos manos, incluye empaste y lijado." },
  // Dos palabras no alcanzan para saber de quién es una foto.
  { id: 22, capitulo: "MOBILIARIO", orden: 5, unidad: "u", cantidad: 1, precio_unitario: 90, total: 90, descripcion: "Banqueta apilable" },
];
const CAPITULOS = [{ nombre: "OBRA CIVIL", orden: 1 }, { nombre: "MOBILIARIO", orden: 2 }];

test("las órdenes de dibujo del PDF dicen dónde cae cada imagen y de qué tamaño", () => {
  const OPS = { save: 1, restore: 2, transform: 3, paintImageXObject: 4, paintFormXObjectBegin: 5, paintFormXObjectEnd: 6 };
  const cajas = cajasDeLaPagina(OPS, {
    fnArray: [1, 3, 4, 2, 5, 1, 3, 4, 2, 6, 4],
    argsArray: [null, [56, 0, 0, 42, 100, 500], ["img_a", 156, 115], null, [[1, 0, 0, 1, 10, 20], null], null, [40, 0, 0, 60, 90, 300], ["img_b", 120, 180], null, null, ["img_c", 1, 1]],
  });
  assert.deepEqual(cajas.map(c => [c.id, c.x, c.y, c.w, c.h, c.pw, c.ph]), [
    ["img_a", 100, 500, 56, 42, 156, 115],
    ["img_b", 100, 320, 40, 60, 120, 180],   // dentro de un formulario corrido 10 y 20
    ["img_c", 0, 0, 1, 1, 1, 1],             // al salir, la matriz vuelve a ser la de antes
  ]);
});

test("un ícono no es una foto, y la hoja entera escaneada tampoco", () => {
  const hoja = { ancho: 595, alto: 842 };
  assert.equal(puedeSerFoto({ w: 56, h: 42, pw: 156, ph: 115 }, hoja), true);
  assert.equal(puedeSerFoto({ w: 10, h: 10, pw: 16, ph: 16 }, hoja), false, "un ícono");
  assert.equal(puedeSerFoto({ w: 595, h: 842, pw: 1654, ph: 2339 }, hoja), false, "el escaneo de la hoja");
});

test("de la cotización se sacan las fotos, y cada rubro queda con la suya", async () => {
  const { paginas, total } = await leerFotosDelPdf(pdfjs, { data: cotizacionInventada() });
  assert.equal(total, 1);
  assert.equal(paginas[0].cajas.length, 4, "el logo y las tres fotos");
  const renglones = renglonesConFoto(paginas);
  const { pares, sobran } = emparejarFotos({ items: RUBROS, renglones });
  assert.deepEqual(pares.map(p => [p.item.id, color(p.renglon.imagen)]), [
    [11, [200, 30, 30]], [12, [30, 160, 60]], [13, [40, 60, 210]],
  ]);
  assert.ok(pares.every(p => p.puntaje >= MINIMO && !p.compartida));
  assert.equal(sobran, 1, "el logo del proveedor no es de ningún rubro");
  assert.deepEqual(dichoDeLasFotos({ documentos: 1, fotos: renglones.length, rubros: pares.length, sobran }), { bien: true, texto: "3 rubros del presupuesto salen con su foto." });
});

test("el anexo lleva las fotos y las descripciones, y ni un precio ni el nombre del proveedor", async () => {
  const { paginas } = await leerFotosDelPdf(pdfjs, { data: cotizacionInventada() });
  const { pares } = emparejarFotos({ items: RUBROS, renglones: renglonesConFoto(paginas) });
  const fotos = new Map(pares.map(p => [p.item.id, p.renglon.imagen]));
  const caps = estructura({ capitulos: CAPITULOS, items: RUBROS });
  const grupos = gruposDelAnexo(caps, fotos);
  assert.deepEqual(grupos.map(g => [g.numero, g.nombre, g.rubros.map(r => r.numero)]), [["2", "MOBILIARIO", ["2.1", "2.2", "2.3"]]], "solo el capítulo que tiene fotos, con los números del documento");

  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 48;
  const t = { fuenteTitulo: "helvetica", primario: [30, 30, 30], texto: [30, 30, 30], gris: [125, 125, 125], linea: [222, 222, 222], capTexto: [30, 30, 30] };
  assert.equal(dibujarAnexo(doc, { grupos, t, M, W, H }), 3);
  assert.equal(doc.getNumberOfPages(), 2, "va en hoja aparte, al final");

  const leido = await leerFotosDelPdf(pdfjs, { data: new Uint8Array(doc.output("arraybuffer")) });
  const hoja = leido.paginas[1];
  const escrito = hoja.textos.map(x => x.s).join(" ");
  assert.ok(escrito.includes(TITULO_DEL_ANEXO));
  for (const r of RUBROS.slice(0, 3)) assert.ok(escrito.includes(r.descripcion.split(".")[0]), "la descripción del rubro");
  for (const p of PRODUCTOS) for (const numero of [p.precio, p.total]) assert.ok(!escrito.includes(numero), `no sale el ${numero} del proveedor`);
  assert.ok(!escrito.includes("$") && !/\b(1600|1100|6400|4800|2200)\b/.test(escrito), "tampoco los precios del presupuesto: el anexo no lleva plata");
  assert.ok(!escrito.includes(PROVEEDOR) && !/RUC|COTIZACION 0042/.test(escrito), "ni el proveedor ni su número de cotización");

  // Las tres fotos, enteras y a su proporción, dentro de su cuadro.
  assert.equal(hoja.cajas.length, 3);
  hoja.cajas.forEach((c, k) => {
    const p = PRODUCTOS[k].foto;
    assert.deepEqual(color(c.imagen), color(p), "en el orden del presupuesto");
    assert.ok(Math.abs(c.w / c.h - p.width / p.height) < 0.01, "a su proporción");
    assert.ok(c.x >= M - 0.01 && c.x + c.w <= M + LADO_DE_LA_FOTO + 0.01 && c.h <= LADO_DE_LA_FOTO + 0.01, "dentro de su cuadro");
    assert.ok(c.y > 56, "arriba del pie de página");
  });
  // Ningún renglón se pasa del margen derecho.
  doc.setFont("helvetica", "normal"); doc.setFontSize(9);
  for (const x of hoja.textos.filter(q => q.x > M + LADO_DE_LA_FOTO)) assert.ok(x.x + doc.getTextWidth(x.s) <= W - M + 0.5, "el texto entra en la hoja");
});

test("la foto sale entera y no se agranda más allá de sus píxeles", () => {
  assert.deepEqual(tamanoEnElPapel({ width: 208, height: 104 }), { w: 104, h: 52 });
  assert.deepEqual(tamanoEnElPapel({ width: 100, height: 400 }), { w: 26, h: 104 });
  assert.deepEqual(tamanoEnElPapel({ width: 60, height: 50 }), { w: 60, h: 50 }, "una chica queda chica: estirada se ve borrosa");
  assert.deepEqual(tamanoEnElPapel(null), { w: 0, h: 0 });
});

test("muchas fotos siguen en otra hoja, y el nombre del capítulo no queda solo al pie", () => {
  const foto = lisa(104, 104, [9, 9, 9]);
  const grupos = [
    { numero: "1", nombre: "UNO", rubros: Array.from({ length: 6 }, (_, k) => ({ id: k + 1, numero: `1.${k + 1}`, descripcion: "Mueble inventado de prueba con una descripcion corta.", foto })) },
    { numero: "2", nombre: "DOS", rubros: [{ id: 99, numero: "2.1", descripcion: "Otro mueble inventado.", foto }] },
  ];
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  const t = { primario: [0, 0, 0], texto: [0, 0, 0], gris: [120, 120, 120], linea: [220, 220, 220] };
  assert.equal(dibujarAnexo(doc, { grupos, t, M: 48, W, H }), 7);
  assert.equal(doc.getNumberOfPages(), 3, "la hoja en blanco de adelante y dos de anexo");
  assert.equal(dibujarAnexo(new jsPDF({ unit: "pt", format: "a4" }), { grupos: [], t, M: 48, W, H }), 0, "sin fotos no agrega ninguna hoja");
});

// ── Dos cotizaciones con muebles parecidos ────────────────────────────────

const renglon = (texto, tinte, documento) => ({ pagina: 1, documento, caja: {}, imagen: lisa(60, 60, tinte), textos: [texto, texto] });

test("un mueble parecido no se lleva la foto de otro: cada foto va primero al rubro que más se le parece", () => {
  const gris = renglon("BUTACA DE LECTURA MODELO NUBE FORRADA EN PANA GRIS PATAS TORNEADAS DE NOGAL COJIN SUELTO OREJERAS ALTAS 2 180,00 360,00", [128, 128, 128], "a");
  const negra = renglon("BUTACA DE LECTURA MODELO NUBE FORRADA EN PANA NEGRA PATAS TORNEADAS DE NOGAL COJIN SUELTO OREJERAS ALTAS 3 180,00 540,00", [0, 0, 0], "b");
  const items = [
    { id: 1, orden: 1, descripcion: "BUTACA DE LECTURA MODELO NUBE FORRADA EN PANA GRIS PATAS TORNEADAS DE NOGAL COJIN SUELTO OREJERAS ALTAS" },
    { id: 2, orden: 2, descripcion: "BUTACA DE LECTURA MODELO NUBE FORRADA EN PANA NEGRA PATAS TORNEADAS DE NOGAL COJIN SUELTO OREJERAS ALTAS" },
  ];
  // Con los dos documentos, cada una con la suya.
  let r = emparejarFotos({ items, renglones: [gris, negra] });
  assert.deepEqual(r.pares.map(p => [p.item.id, color(p.renglon.imagen)]), [[1, [128, 128, 128]], [2, [0, 0, 0]]]);
  // Con uno solo, la negra se parece en más del 90 % a la gris, pero no es la misma: se queda sin foto.
  r = emparejarFotos({ items, renglones: [gris] });
  assert.deepEqual(r.pares.map(p => p.item.id), [1], "la foto de otro color no se le pone a nadie");
  assert.equal(r.sobran, 0);
});

test("el mismo mueble cotizado dos veces comparte la foto, y con los dos papeles cada rubro usa el suyo", () => {
  const texto = "FICHERO DE CHAPA DE CINCO CAJONES CON TRABA MEDIDAS 430X570X1290 MM 1 210,00 210,00";
  const uno = renglon(texto, [1, 1, 1], "a"), otro = renglon(texto, [2, 2, 2], "b");
  const items = [
    { id: 5, orden: 1, descripcion: "FICHERO DE CHAPA DE CINCO CAJONES CON TRABA MEDIDAS 430X570X1290 MM" },
    { id: 6, orden: 2, descripcion: "FICHERO DE CHAPA DE CINCO CAJONES CON TRABA MEDIDAS 430X570X1290 MM" },
  ];
  let r = emparejarFotos({ items, renglones: [uno] });
  assert.deepEqual(r.pares.map(p => [p.item.id, p.compartida]), [[5, false], [6, true]]);
  r = emparejarFotos({ items, renglones: [uno, otro] });
  assert.deepEqual(r.pares.map(p => [p.item.id, color(p.renglon.imagen), p.compartida]), [[5, [1, 1, 1], false], [6, [2, 2, 2], false]]);
});

test("una foto centrada en su fila también encuentra su texto", () => {
  // La foto está a media altura de la fila: el texto empieza más arriba que ella.
  const pagina = { numero: 1, ancho: 595, alto: 842, cajas: [
    { x: 100, y: 600, w: 50, h: 30, pw: 150, ph: 90, imagen: lisa(150, 90, [7, 7, 7]) },
    { x: 100, y: 480, w: 50, h: 30, pw: 150, ph: 90, imagen: lisa(150, 90, [8, 8, 8]) },
  ], textos: [
    { s: "PUPITRE DE DIBUJO MEDIDAS 1380X640 MM", x: 170, y: 660 }, { s: "tablero enchapado de 30 mm", x: 170, y: 650 }, { s: "caballete de madera con bandeja", x: 170, y: 590 },
    { s: "ESTANTE ABIERTO DE SIETE NIVELES", x: 170, y: 540 }, { s: "tablones de cedro lustrado", x: 170, y: 530 }, { s: "medidas 870x310x1930 mm", x: 170, y: 470 },
  ] };
  const { pares } = emparejarFotos({ renglones: renglonesConFoto([pagina]), items: [
    { id: 1, orden: 1, descripcion: "PUPITRE DE DIBUJO MEDIDAS 1380X640 MM tablero enchapado de 30 mm caballete de madera con bandeja" },
    { id: 2, orden: 2, descripcion: "ESTANTE ABIERTO DE SIETE NIVELES tablones de cedro lustrado medidas 870x310x1930 mm" },
  ] });
  assert.deepEqual(pares.map(p => [p.item.id, color(p.renglon.imagen)]), [[1, [7, 7, 7]], [2, [8, 8, 8]]]);
});

test("la imagen llega en tres formatos y sale siempre igual; lo transparente queda blanco", () => {
  assert.deepEqual([...aRGBA({ width: 2, height: 1, data: Uint8Array.from([10, 20, 30, 40, 50, 60]) }).data], [10, 20, 30, 255, 40, 50, 60, 255]);
  assert.deepEqual([...aRGBA({ width: 2, height: 1, data: Uint8Array.from([0, 0, 0, 0, 100, 100, 100, 255]) }).data], [255, 255, 255, 255, 100, 100, 100, 255]);
  assert.deepEqual([...aRGBA({ width: 9, height: 1, data: Uint8Array.from([0b10000000, 0b10000000]) }).data].filter((_, i) => i % 4 === 0), [255, 0, 0, 0, 0, 0, 0, 0, 255]);
  assert.equal(aRGBA({ width: 3, height: 3, data: Uint8Array.from([1, 2]) }), null);
  assert.equal(aRGBA(null), null);
});

test("se dice qué se encontró, y por qué cuando no se encontró nada", () => {
  assert.match(dichoDeLasFotos({ documentos: 1, fotos: 0 }).texto, /no trae fotos que se puedan sacar.*escaneado/);
  assert.equal(dichoDeLasFotos({ documentos: 1, fotos: 0 }).bien, false);
  assert.match(dichoDeLasFotos({ documentos: 2, fotos: 9, rubros: 0, sobran: 9 }).texto, /Traen 9 imágenes, pero lo que dice al lado no coincide/);
  assert.equal(dichoDeLasFotos({ documentos: 2, fotos: 18, rubros: 16, sobran: 2 }).texto, "16 rubros del presupuesto salen con su foto.", "un logo por documento no se cuenta");
  assert.equal(dichoDeLasFotos({ documentos: 1, fotos: 8, rubros: 1, sobran: 4 }).texto, "1 rubro del presupuesto sale con su foto. Quedaron 3 imágenes sin rubro: lo que dice al lado no coincide con ninguno del presupuesto.");
});

test("el documento recibe las fotos, las pone al final y no las manda al que cotiza; la pantalla guarda qué documento se eligió", () => {
  const documento = fuente("../src/modules/presupuestos/documentoPresupuesto.js");
  assert.match(documento, /opcionales: losExtras = null, fotos = null \}\) \{\n  const \{ items, capitulos, opcionales \} = comoSeCuenta\(presupuesto, losItems, losCapitulos, losExtras\);\n  await cargarPDF\(\);/);
  assert.match(documento, /if \(fotos\?\.size && !cotizar\) dibujarAnexo\(doc, \{ grupos: gruposDelAnexo\(\[\.\.\.caps, \.\.\.\(O\?\.caps \|\| \[\]\)\], fotos\), t, M, W, H \}\);\n\n  \/\/ ── Pie en cada página/);
  const pantalla = fuente("../src/modules/presupuestos/ExportarPresupuesto.jsx");
  assert.match(pantalla, /pdfPresupuesto\(\{ \.\.\.opciones, fotos, /);
  assert.match(pantalla, /\.\.\.\(anexoDe\.length \? \{ anexoDe \} : \{\}\)/);
  assert.match(pantalla, /setAnexoDe\(Array\.isArray\(propia\.anexoDe\) \? propia\.anexoDe : \[\]\)/);
  assert.match(pantalla, /<AnexoDeFotos presupuestoId=\{presupuesto\.id\} items=\{todosLosItems\} elegidos=\{anexoDe\} onElegir=\{setAnexoDe\}/);
  const seccion = fuente("../src/modules/presupuestos/AnexoDeFotos.jsx");
  assert.match(seccion, /No sale ningún precio ni el nombre del proveedor\./);
  assert.match(seccion, /a\.tipo !== "presupuesto" && a\.ruta && !a\.soltado_at && esPdf\(a\)/);
});
