// El punch list: las fotos del documento, la matriz con su horario y la ficha
// de cada pendiente (CDE, migración 521).
//
// Hernán, 22/12/2026, después de usar «Desde un documento» en el FOREMAN de
// verdad: «no se importaron las fotografías…»; «tampoco veo dónde subir fotos
// de cada actividad pendiente»; «está el listado, abrís el listado y se abre
// una ficha de cada pendiente, en donde está lo solicitado, fecha, asignación,
// comentario y cómo quedó…»; «se debe poder poner más de una foto por cada
// observación»; «cada actividad debe tener hora de ingreso y de salida… Debe
// ser una matriz».
//
// LEE NOVA, JUZGA EL CÓDIGO. Dónde está cada foto lo dice el PDF, no NOVA; de
// qué observación es lo dice NOVA, y lo que contesta lo frena el código: un
// número que no es de una imagen de esa página, una clave que no se le mandó,
// la misma foto para dos puntos, una caja inventada en una página que no es un
// escaneo. Una foto en el punto equivocado es peor que una foto de menos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { deflateSync, crc32 } from "node:zlib";
import {
  SIN_521, FOTO_MINIMA, TOPE_DE_FOTOS_POR_PAGINA, PAGINAS_POR_PEDIDO_DE_FOTOS, cajasDeLasImagenes, fotosDeLaPagina, enOrdenDeLectura, PEDIDO_DE_FOTOS, puntosParaEsasPaginas,
  numerarFotos, pedidoDeFotos, interpretarFotos, rutaDeLaFoto, paginasSinBuscar, faltanSusFotos, fotosDice, fraseDeLasFotos,
} from "../src/modules/observaciones/entrega/reglasDeFotos.js";
import { horaCorta, horarioDice, paraCuandoDice, HORAS_MARCADAS, MINUTOS_ENTRE_HORAS, horasParaElegir } from "../src/modules/observaciones/entrega/horario.js";
import { filasDeLaLista, celdasDeLaFila, COLUMNAS_DE_LA_MATRIZ } from "../src/modules/observaciones/entrega/filasDeEntrega.js";
import { horariosDe, conLoDelPunchList } from "../api/_acuerdosDeEntrega.js";
import { listasQueVe } from "../api/_entregaDelExterno.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const require = createRequire(import.meta.url);

// ── Dónde está cada foto: lo dice el PDF ──

/** Una imagen PNG lisa, armada a mano: para pegar en un PDF de prueba. */
function png(ancho, alto, [r, g, b]) {
  const fila = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: ancho * 3 }, (_, i) => [r, g, b][i % 3]))]);
  const trozo = (tipo, datos) => {
    const cuerpo = Buffer.concat([Buffer.from(tipo), datos]);
    const largo = Buffer.alloc(4), suma = Buffer.alloc(4);
    largo.writeUInt32BE(datos.length); suma.writeUInt32BE(crc32(cuerpo) >>> 0);
    return Buffer.concat([largo, cuerpo, suma]);
  };
  const cabeza = Buffer.alloc(13);
  cabeza.writeUInt32BE(ancho, 0); cabeza.writeUInt32BE(alto, 4); cabeza[8] = 8; cabeza[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), trozo("IHDR", cabeza),
    trozo("IDAT", deflateSync(Buffer.concat(Array.from({ length: alto }, () => fila)))), trozo("IEND", Buffer.alloc(0))]);
}

test("EL PDF DICE DÓNDE ESTÁ CADA FOTO: con un PDF de verdad, el lector da la caja exacta de cada imagen de la página", async () => {
  const { jsPDF } = require("jspdf");
  const pdfjs = require("pdfjs-dist/legacy/build/pdf.js");
  const imagen = `data:image/png;base64,${png(8, 6, [200, 120, 60]).toString("base64")}`;
  // Una hoja de 1000 × 1000 puntos: lo que se pone en puntos se lee igual en milésimas.
  const doc = new jsPDF({ unit: "pt", format: [1000, 1000] });
  doc.setFontSize(18);
  doc.text("1. Fisura en la pared junto a la ventana", 60, 90);
  doc.addImage(imagen, "PNG", 60, 110, 300, 200);
  doc.addImage(imagen, "PNG", 380, 110, 300, 200);
  doc.text("2. Zócalo suelto detrás del sofá", 60, 380);
  doc.addImage(imagen, "PNG", 60, 400, 320, 240);
  doc.addImage(imagen, "PNG", 850, 20, 100, 30);      // el logo
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(doc.output("arraybuffer")), useSystemFonts: true }).promise;
  const hoja = await pdf.getPage(1);
  const cajas = cajasDeLasImagenes(await hoja.getOperatorList(), pdfjs.OPS, hoja.getViewport({ scale: 1 }));
  await pdf.destroy();
  assert.deepEqual(cajas, [[60, 110, 360, 310], [380, 110, 680, 310], [60, 400, 380, 640], [850, 20, 950, 50]]);
  // Y de esas, las que pueden ser la foto de una observación: el logo es muy bajo para serlo.
  assert.deepEqual(fotosDeLaPagina(cajas), { fotos: [[60, 110, 360, 310], [380, 110, 680, 310], [60, 400, 380, 640]], escaneo: false });
});

test("Las cuentas del lector se siguen con cualquier página: lo que está adentro de un grupo se mueve con el grupo", () => {
  const OPS = { save: 1, restore: 2, transform: 3, paintImageXObject: 4, paintFormXObjectBegin: 5, paintFormXObjectEnd: 6, paintInlineImageXObject: 7 };
  // Hoja de 500 × 1000, con el origen abajo (como todo PDF): la vista lo da vuelta.
  const vista = { width: 500, height: 1000, transform: [1, 0, 0, -1, 0, 1000] };
  const operaciones = {
    fnArray: [OPS.save, OPS.transform, OPS.paintImageXObject, OPS.restore,
      OPS.paintFormXObjectBegin, OPS.save, OPS.transform, OPS.paintInlineImageXObject, OPS.restore, OPS.paintFormXObjectEnd,
      OPS.save, OPS.transform, OPS.paintImageXObject, OPS.restore],
    argsArray: [null, [100, 0, 0, 200, 50, 700], ["img1", 8, 6], null,
      [[1, 0, 0, 1, 200, 0], null], null, [100, 0, 0, 100, 0, 100], [{}], null, null,
      null, [50, 0, 0, 50, 0, 0], ["img2", 8, 6], null],
  };
  assert.deepEqual(cajasDeLasImagenes(operaciones, OPS, vista), [
    [100, 100, 300, 300],   // 50..150 de 500 de ancho; de 700 a 900 desde abajo es de 100 a 300 desde arriba
    [400, 800, 600, 900],   // adentro del grupo, corrida 200 a la derecha
    [0, 950, 100, 1000],    // después del grupo, el corrimiento ya no vale
  ]);
  assert.deepEqual(cajasDeLasImagenes(null, OPS, vista), []);
  assert.deepEqual(cajasDeLasImagenes(operaciones, OPS, { width: 0, height: 0 }), []);
});

test("Un ícono, una viñeta o una línea no son la foto de una observación", () => {
  const { ancho, alto } = FOTO_MINIMA;
  const r = fotosDeLaPagina([[10, 10, 10 + ancho - 1, 400], [10, 10, 400, 10 + alto - 1], [0, 0, 62, 62], [100, 100, 400, 300]]);
  assert.deepEqual(r, { fotos: [[100, 100, 400, 300]], escaneo: false });
  // Lo que se sale de la hoja se recorta a la hoja, y lo que no es una caja no cuenta.
  assert.deepEqual(fotosDeLaPagina([[-50, 900, 500, 1200], [1, 2, 3], null, [NaN, 0, 10, 10]]).fotos, [[0, 900, 500, 1000]]);
});

test("UNA HOJA ESCANEADA es una sola imagen del tamaño de la hoja: no tiene fotos sueltas, y se avisa", () => {
  assert.deepEqual(fotosDeLaPagina([[0, 0, 1000, 1000]]), { fotos: [], escaneo: true });
  assert.deepEqual(fotosDeLaPagina([[20, 15, 985, 990]]), { fotos: [], escaneo: true });
  // Algunos programas parten la hoja en tiras, una debajo de la otra: juntas son la hoja.
  const tiras = Array.from({ length: 10 }, (_, i) => [0, i * 100, 1000, (i + 1) * 100]);
  assert.deepEqual(fotosDeLaPagina(tiras), { fotos: [], escaneo: true });
  // Una página sin ninguna imagen no es un escaneo: no hay nada que buscar.
  assert.deepEqual(fotosDeLaPagina([]), { fotos: [], escaneo: false });
  // Si además de la imagen grande hay otras, la grande es el fondo (un membrete) y las otras, las fotos.
  assert.deepEqual(fotosDeLaPagina([[0, 0, 1000, 1000], [100, 200, 450, 450]]), { fotos: [[100, 200, 450, 450]], escaneo: false });
});

test("Dos fotos apiladas con aire entre ellas son dos; la misma imagen dibujada dos veces, una; y demasiadas, las más grandes", () => {
  assert.equal(fotosDeLaPagina([[100, 100, 400, 300], [100, 320, 400, 520]]).fotos.length, 2);
  assert.equal(fotosDeLaPagina([[100, 100, 400, 300], [101, 100, 400, 301]]).fotos.length, 1);
  const muchas = Array.from({ length: 20 }, (_, i) => [(i % 5) * 190, Math.floor(i / 5) * 200, (i % 5) * 190 + 100 + i, Math.floor(i / 5) * 200 + 100]);
  const elegidas = fotosDeLaPagina(muchas).fotos;
  assert.equal(elegidas.length, TOPE_DE_FOTOS_POR_PAGINA);
  assert.ok(!elegidas.some(c => c[2] - c[0] < 108), "quedaron las más anchas");
});

test("Las fotos se numeran en el orden en que se lee la página: de arriba abajo y, en la misma fila, de izquierda a derecha", () => {
  const cajas = [[550, 120, 900, 400], [60, 400, 380, 640], [60, 110, 360, 310], [400, 105, 520, 300]];
  assert.deepEqual(enOrdenDeLectura(cajas), [[60, 110, 360, 310], [400, 105, 520, 300], [550, 120, 900, 400], [60, 400, 380, 640]]);
  // El número sigue de corrido de una página a la otra del mismo pedido: no hay dos «1».
  const numeradas = numerarFotos([{ pagina: 2, fotos: [[1, 1, 200, 200], [300, 1, 500, 200]] }, { pagina: 3, fotos: [], escaneo: true }, { pagina: 4, fotos: [[1, 1, 200, 200]] }]);
  assert.deepEqual(numeradas.map(p => p.marcas.map(m => m.numero)), [[1, 2], [], [3]]);
});

// ── De qué observación es cada una: lo dice NOVA, y el código revisa ──

const PUNTOS = [
  { leido_id: 11, titulo: "Fisura en la pared junto a la ventana", ubicacion: "Sala", pagina: 2 },
  { leido_id: 12, titulo: "Zócalo suelto", ubicacion: "", pagina: 2 },
  { observacion_id: 70, titulo: "Puerta que roza", ubicacion: "Baño", pagina: 3 },
  { observacion_id: 71, titulo: "Vidrio rayado", ubicacion: "", pagina: 6 },
  { leido_id: 13, titulo: "Sin página en el documento", pagina: null },
  { leido_id: 14, titulo: "   ", pagina: 2 },
];

test("A NOVA se le mandan solo los puntos de esas páginas, de la anterior y de la siguiente, y los que no dicen su página", () => {
  assert.deepEqual(puntosParaEsasPaginas(PUNTOS, [2]).map(p => p.leido_id ?? p.observacion_id), [11, 12, 70, 13]);
  // El texto puede quedar al pie de una hoja y su foto arriba de la siguiente.
  assert.deepEqual(puntosParaEsasPaginas(PUNTOS, [4, 5]).map(p => p.leido_id ?? p.observacion_id), [70, 71, 13]);
  assert.deepEqual(puntosParaEsasPaginas(PUNTOS, []), []);
});

const PAGINAS = numerarFotos([
  { pagina: 2, tipo: "image/jpeg", datos: "AAAA", fotos: [[60, 110, 360, 310], [380, 110, 680, 310], [60, 400, 380, 640]] },
  { pagina: 3, tipo: "image/jpeg", datos: "BBBB", fotos: [], escaneo: true },
]);
const PEDIDO = pedidoDeFotos(PAGINAS, puntosParaEsasPaginas(PUNTOS, [2, 3]), { documento: "Observaciones del cliente.pdf" });

test("El pedido a NOVA: cada página con sus números, y las observaciones con una clave que no es su número de la base", () => {
  const textos = PEDIDO.contenido.filter(c => c.type === "text").map(c => c.text);
  assert.deepEqual(textos.slice(0, 3), ["Documento: «Observaciones del cliente.pdf».", "PÁGINA 2 — imágenes numeradas: 1, 2, 3.", "PÁGINA 3 — ESCANEO: no tiene recuadros."]);
  assert.equal(textos[3], "OBSERVACIONES:\nO1 (pág. 2): Fisura en la pared junto a la ventana · Sala\nO2 (pág. 2): Zócalo suelto\nO3 (pág. 3): Puerta que roza · Baño\nO4: Sin página en el documento");
  assert.deepEqual(PEDIDO.contenido.filter(c => c.type === "image").map(c => c.source.data), ["AAAA", "BBBB"]);
  assert.deepEqual(PEDIDO.marcas, { 1: { pagina: 2, caja: [60, 110, 360, 310] }, 2: { pagina: 2, caja: [380, 110, 680, 310] }, 3: { pagina: 2, caja: [60, 400, 380, 640] } });
  assert.deepEqual(Object.keys(PEDIDO.claves), ["O1", "O2", "O3", "O4"]);
  assert.deepEqual(PEDIDO.escaneos, [3]);
  assert.ok(!JSON.stringify(PEDIDO.contenido).includes("leido_id"), "los números de la base no viajan");
  // Y se le dice que ante la duda no la ponga.
  assert.match(PEDIDO_DE_FOTOS, /Es mejor dejar una foto sin poner que ponerla en la observación equivocada/);
  assert.match(PEDIDO_DE_FOTOS, /un logo, una firma, un sello/);
  assert.match(PEDIDO_DE_FOTOS, /Si una observación tiene varias fotos, todas son de ella/);
});

test("MÁS DE UNA FOTO POR OBSERVACIÓN: si NOVA dice que dos imágenes son del mismo punto, entran las dos", () => {
  const r = interpretarFotos('{"fotos":[{"foto":1,"de":"O1"},{"foto":2,"de":"O1"},{"foto":3,"de":"O2"}]}', PEDIDO);
  assert.equal(r.ilegible, false);
  assert.deepEqual(r.fotos.map(f => [f.punto.leido_id, f.pagina, f.caja, f.aproximada]), [
    [11, 2, [60, 110, 360, 310], false], [11, 2, [380, 110, 680, 310], false], [12, 2, [60, 400, 380, 640], false],
  ]);
});

test("La caja de una foto con recuadro es SIEMPRE la del PDF: la que NOVA escriba al lado no se usa", () => {
  const r = interpretarFotos('{"fotos":[{"foto":1,"de":"O1","caja":[0,0,999,999],"pagina":3}]}', PEDIDO);
  assert.deepEqual(r.fotos.map(f => [f.caja, f.pagina, f.aproximada]), [[[60, 110, 360, 310], 2, false]]);
});

test("Lo que NOVA contesta se revisa: no entra un número que no es de esas páginas, una clave que no se le mandó, ni la misma foto dos veces", () => {
  const r = interpretarFotos(JSON.stringify({ fotos: [
    { foto: 9, de: "O1" },            // ese número no existe
    { foto: 1, de: "O9" },            // esa clave no se le mandó
    { foto: 1, de: null },            // un logo: no es de nadie
    { foto: "2", de: " o2 " },        // vale: el número como texto y la clave en minúscula
    { foto: 2, de: "O1" },            // la 2 ya se puso: no va a dos puntos
    { foto: 1.5, de: "O1" },
    { de: "O1" },                     // ni número ni caja
    null, "x",
  ] }), PEDIDO);
  assert.deepEqual(r.fotos.map(f => [f.punto.leido_id, f.caja]), [[12, [380, 110, 680, 310]]]);
});

test("Una foto no se le pone a un punto de una página lejana, aunque NOVA lo diga", () => {
  const lejos = pedidoDeFotos(numerarFotos([{ pagina: 2, datos: "A", fotos: [[60, 110, 360, 310]] }]), [PUNTOS[3], PUNTOS[4]]);
  // O1 salió de la página 6: la foto es de la 2. O2 no dice su página: se acepta.
  assert.deepEqual(interpretarFotos('{"fotos":[{"foto":1,"de":"O1"}]}', lejos).fotos, []);
  assert.equal(interpretarFotos('{"fotos":[{"foto":1,"de":"O2"}]}', lejos).fotos.length, 1);
});

test("EN UNA HOJA ESCANEADA la caja la marca NOVA: entra solo si cabe en la hoja, no es mínima ni es la hoja entera, y queda avisada como aproximada", () => {
  const r = interpretarFotos(JSON.stringify({ fotos: [
    { pagina: 3, caja: [480, 420, 80, 120], de: "O3" },      // vale, aunque venga al revés
    { pagina: 3, caja: [82, 121, 479, 421], de: "O3" },      // casi la misma: es la misma foto dicha dos veces
    { pagina: 3, caja: [0, 0, 1000, 1000], de: "O3" },       // la hoja entera no es una foto
    { pagina: 3, caja: [10, 10, 40, 40], de: "O3" },         // mínima
    { pagina: 3, caja: [10, 10, 1400, 500], de: "O3" },      // se sale de la hoja
    { pagina: 3, caja: [10, 10, 400], de: "O3" },
    { pagina: 2, caja: [100, 100, 400, 400], de: "O1" },     // la 2 no es un escaneo: ahí manda el PDF
    { pagina: 3, caja: [500, 500, 900, 800], de: "O1" },     // otra foto del escaneo, de un punto de la página de al lado
  ] }), PEDIDO);
  assert.deepEqual(r.fotos.map(f => [f.punto.leido_id ?? f.punto.observacion_id, f.pagina, f.caja, f.aproximada]), [
    [70, 3, [80, 120, 480, 420], true], [11, 3, [500, 500, 900, 800], true],
  ]);
});

test("Si NOVA no contesta la lista, no se entiende: no se inventa ninguna foto", () => {
  for (const texto of ["", "No encontré fotos.", "{\"fotos\": \"ninguna\"}", "{\"otra\": []}", "{rota"]) {
    assert.deepEqual(interpretarFotos(texto, PEDIDO), { fotos: [], ilegible: true }, texto);
  }
  // Una lista vacía sí se entiende: en esas páginas no hay fotos de observaciones.
  assert.deepEqual(interpretarFotos('Acá va:\n```json\n{"fotos":[]}\n```', PEDIDO), { fotos: [], ilegible: false });
});

// ── Guardarlas ──

test("Cada recorte se guarda en la carpeta de fotos de SU lista: es la única que la migración 521 acepta", () => {
  const ruta = rutaDeLaFoto({ id: 9, lead_id: 15, recorrida_id: 6 }, 3, 2, 1795000000000);
  assert.equal(ruta, "entrega/15/6/fotos/d9-p3-2-1795000000000.jpg");
  const sql = leer("../supabase/migrations/521_punch_list_fotos_y_horario.sql");
  assert.match(sql, /carpeta := 'entrega\/' \|\| d\.lead_id \|\| '\/' \|\| d\.recorrida_id \|\| '\/fotos\/';/);
  assert.match(sql, /left\(ruta, length\(carpeta\)\) <> carpeta or position\('\.\.' in ruta\) > 0/);
});

test("El documento recuerda en qué páginas ya se buscó: «Traer las fotos» se ofrece solo si está leído y le quedan páginas", () => {
  assert.deepEqual(paginasSinBuscar({ paginas: 5, fotos_paginas: [2, 4] }), [1, 3, 5]);
  assert.deepEqual(paginasSinBuscar({ paginas: 3 }), [1, 2, 3], "un documento leído antes de la 521 tiene todo por buscar");
  assert.deepEqual(paginasSinBuscar({ paginas: 2, fotos_paginas: [1, 2] }), []);
  assert.equal(faltanSusFotos({ leido_at: "2026-12-22T10:00:00Z", paginas: 3, fotos_paginas: [] }), true);
  assert.equal(faltanSusFotos({ leido_at: null, paginas: 3, fotos_paginas: [] }), false, "sin leer no hay de qué punto sería cada foto");
  assert.equal(faltanSusFotos({ leido_at: "2026-12-22T10:00:00Z", paginas: 3, fotos_paginas: [1, 2, 3] }), false);
});

test("Al terminar se dice cuántas fotos se trajeron, cuáles hay que mirar y en qué páginas no se pudo", () => {
  assert.equal(fotosDice(1), "1 foto");
  assert.equal(fotosDice(4), "4 fotos");
  assert.equal(fraseDeLasFotos({ fotos: 5 }), "Se trajeron 5 fotos.");
  assert.equal(fraseDeLasFotos({ fotos: 1 }, "cliente.pdf"), "Se trajo 1 foto de «cliente.pdf».");
  assert.equal(fraseDeLasFotos({ fotos: 0 }), "No se encontró ninguna foto que sea de una observación.");
  assert.equal(fraseDeLasFotos({ fotos: 3, aproximadas: 2, pendientes: [4] }),
    "Se trajeron 3 fotos. 2 salieron de una página escaneada: el recorte es aproximado, miralo. En la página 4 no se pudieron buscar las fotos: tocá «Traer las fotos» para probar de nuevo.");
  // Si no se pudo buscar, no se dice que no hay fotos: no se sabe.
  assert.equal(fraseDeLasFotos({ fotos: 0, pendientes: [2, 5] }), "En las páginas 2, 5 no se pudieron buscar las fotos: tocá «Traer las fotos» para probar de nuevo.");
  assert.equal(fraseDeLasFotos({ fotos: 0, pendientes: [1] }, "cliente.pdf"), "En la página 1 no se pudieron buscar las fotos de «cliente.pdf»: tocá «Traer las fotos» para probar de nuevo.");
});

const fotosDatos = leer("../src/modules/observaciones/entrega/datosDeFotos.js");
const sql521 = leer("../supabase/migrations/521_punch_list_fotos_y_horario.sql");

test("Traer las fotos es una pasada aparte: usa la puerta de NOVA de siempre, no toca lo leído y no deja un grupo de páginas a medias", () => {
  assert.match(fotosDatos, /model: LECTURA, max_tokens: 1500, porPartes: true, system: PEDIDO_DE_FOTOS/);
  assert.match(fotosDatos, /import \{ llamar, firma, pedirTanda \} from "\.\/datosDeDocumentos";/);
  assert.doesNotMatch(fotosDatos, /fetch\(/);
  assert.equal(PAGINAS_POR_PEDIDO_DE_FOTOS, 3);
  // Lo que contesta NOVA pasa por la revisión antes de recortar nada.
  assert.match(fotosDatos, /interpretarFotos\(r\.texto, pedido\)/);
  // El documento se mira como está en la base, no como lo tiene la pantalla: recién leído, todavía tiene el de antes.
  assert.match(fotosDatos, /supabase\.from\("entrega_documentos"\)\.select\(DOCUMENTO_CON_SU_ARCHIVO\)\.eq\("id", documento\.id\)\.maybeSingle\(\)/);
  // Una página sin imágenes queda buscada sin preguntarle a NOVA.
  assert.match(fotosDatos, /if \(\(!suyas\.fotos\.length && !suyas\.escaneo\) \|\| !hayAQuien\) sinNada\.push\(n\); else conFotos\.push/);
  // Si una foto no se pudo subir, de ese grupo no queda nada y sus páginas se prueban de nuevo.
  assert.match(fotosDatos, /await deshacer\(\);\s*pendientes\.push\(\.\.\.paginas\.map\(p => p\.pagina\)\);/);
  // Y lo que la base no aceptó se borra del depósito: no quedan archivos sueltos.
  assert.match(fotosDatos, /const sobran = subidas\.filter\(s => !puestas\.has\(s\.ruta\)\);/);
  // Nada se escribe a mano en las tablas: las fotos se anotan por la función de la 521.
  for (const [, tabla, resto] of fotosDatos.matchAll(/\.from\("([a-z_]+)"\)([^;]*)/g)) assert.doesNotMatch(resto, /\.(insert|update|upsert|delete)\(/, tabla);
  assert.match(fotosDatos, /llamar\("entrega_fotos_guardar", \{\s*p_documento: doc\.id, p_paginas: paginas, p_fotos: fotos, p_modelo: modelo, \.\.\.firma\(quien\),/);
  assert.equal(SIN_521, "Falta la migración 521 del CDE en esta base.");
});

test("La 521 no cambia la 520: vuelve a definir sus funciones con la misma firma y la misma respuesta, y la versión publicada sigue andando", () => {
  const sql520 = leer("../supabase/migrations/520_punch_list_desde_un_documento.sql");
  const firmaDe = (sql, funcion) => {
    const m = new RegExp(`create or replace function public\\.${funcion}\\(([^)]*)\\)\\s*returns ([^\\n]+)`).exec(sql);
    assert.ok(m, funcion);
    return [m[1].replace(/\s+/g, " ").trim(), m[2].trim()];
  };
  for (const funcion of ["entrega_leido_juntar", "entrega_leido_separar", "entrega_leidos_pasar", "entrega_leidos_descartar"]) {
    assert.deepEqual(firmaDe(sql521, funcion), firmaDe(sql520, funcion), funcion);
  }
  // No crea ni borra tablas, ni cambia las reglas de las de la 520: solo suma columnas.
  assert.doesNotMatch(sql521, /create table|drop table|drop column|create policy|drop policy|grant [a-z, ]+ on (table )?public\.entrega_/i);
  assert.deepEqual([...sql521.matchAll(/alter table public\.(\w+) add column if not exists (\w+)/g)].map(m => `${m[1]}.${m[2]}`), [
    "entrega_documentos.fotos_paginas", "entrega_documentos.fotos_at", "entrega_documentos.fotos_con", "entrega_leidos.fotos",
    "entrega_puntos.hora_ingreso", "entrega_puntos.hora_salida", "entrega_puntos.horario_por", "entrega_puntos.horario_nombre", "entrega_puntos.horario_at",
  ]);
  // Al pasar a la lista, las fotos del borrador quedan como fotos de «cómo estaba», donde ya van las de la cámara.
  assert.match(sql521, /insert into public\.observacion_fotos \(observacion_id, momento, storage_path, descripcion, autor_id, autor_nombre\)\s*select o, 'problema', f\.value ->> 'ruta'/);
  // Las funciones nuevas no son para quien no entró; la de adentro, tampoco para la pantalla.
  for (const funcion of ["entrega_fotos_guardar", "entrega_leido_foto_quitar", "entrega_horario"]) {
    assert.match(sql521, new RegExp(`revoke all on function public\\.${funcion}\\([^)]*\\) from public, anon;`), funcion);
    assert.match(sql521, new RegExp(`grant execute on function public\\.${funcion}\\([^)]*\\) to authenticated, service_role;`), funcion);
  }
  assert.match(sql521, /revoke all on function public\.entrega_foto_dice\(bigint, integer, boolean\) from public, anon, authenticated;/);
});

// ── El horario de cada actividad ──

test("CADA ACTIVIDAD TIENE HORA DE INGRESO Y DE SALIDA: se dicen cortas, y juntas con la fecha", () => {
  assert.deepEqual(["22:00:00", "5:30", "08:05", "25:00", "12:75", "", null, "tarde"].map(horaCorta), ["22:00", "05:30", "08:05", "", "", "", "", ""]);
  assert.equal(horarioDice({ hora_ingreso: "22:00:00", hora_salida: "05:30:00" }), "22:00 a 05:30");
  assert.equal(horarioDice({ hora_ingreso: "08:00:00" }), "ingreso 08:00");
  assert.equal(horarioDice({ hora_salida: "17:00" }), "salida 17:00");
  assert.equal(horarioDice(null), "");
  assert.equal(paraCuandoDice("27 dic", { hora_ingreso: "22:00", hora_salida: "05:30" }), "para el 27 dic · 22:00 a 05:30");
  assert.equal(paraCuandoDice("27 dic", {}), "para el 27 dic");
  assert.equal(paraCuandoDice("", { hora_ingreso: "08:00" }), "horario: ingreso 08:00");
  assert.equal(paraCuandoDice("", null), "");
});

test("La salida puede ser más temprano que el ingreso: es un trabajo de noche, y la base no lo frena", () => {
  const horario = sql521.slice(sql521.indexOf("create or replace function public.entrega_horario("), sql521.indexOf("-- ── Las reglas"));
  assert.doesNotMatch(horario, /sale\s*<\s*entra|entra\s*>\s*sale|hora_salida\s*<|hora_ingreso\s*>/);
  // Cada hora por separado: lo que no se manda queda como estaba, y vacía se borra.
  assert.match(horario, /entra := case when p_ingreso is null then p\.hora_ingreso when ing = '' then null else ing::time end;/);
  assert.match(horario, /sale  := case when p_salida  is null then p\.hora_salida  when sal = '' then null else sal::time end;/);
  // Y es solo de los puntos de un punch list.
  assert.match(horario, /raise exception 'El horario es de los puntos de un punch list\.'/);
});

const respuesta = filas => ({ ok: true, json: async () => filas });

test("El horario le llega al cliente y a quien lo arregla, solo en los puntos del punch list; y si la 521 no está, la página sale igual", async () => {
  const pedidos = [];
  const horarios = await horariosDe([104, 106, 104, "x"], async ruta => {
    pedidos.push(ruta);
    return respuesta([{ observacion_id: 104, hora_ingreso: "22:00:00", hora_salida: "05:30:00" }, { observacion_id: 106, hora_ingreso: null, hora_salida: null }]);
  });
  assert.deepEqual(pedidos, ["entrega_puntos?observacion_id=in.(104,106)&select=observacion_id,hora_ingreso,hora_salida"]);
  assert.deepEqual(horarios, { 104: { hora_ingreso: "22:00", hora_salida: "05:30" } });
  // Sin la columna (la 521 sin correr) la base contesta un error: no hay horarios, y nada más.
  assert.deepEqual(await horariosDe([104], async () => ({ ok: false, json: async () => ({ message: "column entrega_puntos.hora_ingreso does not exist" }) })), {});
  assert.deepEqual(await horariosDe([104], async () => { throw new Error("sin red"); }), {});
  assert.deepEqual(await horariosDe([], async () => { throw new Error("no se pide nada"); }), {});

  const recorridas = [{ id: 3, tipo: "entrega" }, { id: 2, tipo: "interna" }];
  const [punto, visita] = conLoDelPunchList([{ id: 104, recorrida_id: 3, fecha_limite: "2027-01-15" }, { id: 10, recorrida_id: 2, fecha_limite: "2027-01-10" }], recorridas, {}, {}, { 104: horarios[104], 10: { hora_ingreso: "08:00" } });
  assert.deepEqual([punto.hora_ingreso, punto.hora_salida], ["22:00", "05:30"]);
  assert.ok(!("hora_ingreso" in visita) && !("fecha_limite" in visita), "en la observación de una visita no sale ni la fecha ni el horario");
});

test("Quien lo arregla ve a qué hora ingresa y sale, por su enlace", () => {
  const acceso = { id: 1, nombre: "Pinturas del Valle", lead_id: 15 };
  const listas = listasQueVe({
    acceso, recorridos: [{ id: 3, tipo: "entrega", fecha: "2026-12-20", lead_id: 15 }],
    observaciones: [{ id: 104, recorrida_id: 3, titulo: "Pintar la pared", estado: "abierta", responsable_externo: "Pinturas del Valle", visible_cliente: true, fecha_limite: "2027-01-15" }],
    horarios: { 104: { hora_ingreso: "22:00", hora_salida: "05:30" } }, hoy: "2026-12-22",
  });
  const punto = (listas[0]?.suyos || listas[0]?.puntos || []).find(p => p.id === 104) || listas.flatMap(l => Object.values(l).filter(Array.isArray).flat()).find(p => p && p.id === 104);
  assert.ok(punto, "el punto está en lo que ve");
  assert.deepEqual([punto.hora_ingreso, punto.hora_salida], ["22:00", "05:30"]);
});

test("En el PDF, que es una matriz, el ingreso va en su columna, con la fecha arriba y la hora abajo. La hora de salida ya no se pide ni sale", () => {
  const [fila, sinNada] = filasDeLaLista([
    { id: 10, estado: "abierta", titulo: "Fisura en la losa", fecha_limite: "2026-12-27", responsable_externo: "Albañil Ruiz" },
    { id: 11, estado: "abierta", titulo: "Zócalo suelto" },
  ], { puntos: { 10: { acuerdo: "Se inyecta", hora_ingreso: "22:00:00", hora_salida: "05:30:00" } } });
  // Hernán, 23/12/2026: «Fecha de ingreso, fecha de terminación, con hora». El ingreso es un solo dato, con su fecha y su hora.
  assert.equal(fila.ingreso, "27/12/2026\n22:00");
  const columna = nombre => COLUMNAS_DE_LA_MATRIZ.indexOf(nombre);
  const celdas = celdasDeLaFila(fila);
  assert.equal(celdas[columna("Ingreso")], "27/12/2026\n22:00");
  assert.deepEqual([columna("Fecha"), columna("Salida")], [-1, -1], "ya no hay una columna para la fecha sola ni para la salida");
  assert.ok(!celdas.some(c => c.includes("05:30")), "la hora de salida que estaba cargada no sale en el PDF");
  assert.deepEqual([celdas[columna("Lo solicitado")], celdas[columna("Asignación")], celdas[columna("Comentarios")]], ["Fisura en la losa", "Albañil Ruiz", "Se inyecta"]);
  assert.equal(sinNada.ingreso, "");
  assert.equal(celdasDeLaFila(sinNada)[columna("Ingreso")], "");
  // Con la fecha sola, o con la hora sola, va lo que hay.
  const [soloFecha, soloHora] = filasDeLaLista([{ id: 1, estado: "abierta", titulo: "A", fecha_limite: "2026-12-27" }, { id: 2, estado: "abierta", titulo: "B" }], { puntos: { 2: { hora_ingreso: "08:30:00" } } });
  assert.deepEqual([soloFecha.ingreso, soloHora.ingreso], ["27/12/2026", "08:30"]);
});

// ── La matriz y la ficha: cómo están conectadas ──

const CARPETA_DE_ENTREGA = "../src/modules/observaciones/entrega/";
const modulo = leer("../src/modules/observaciones/ModuloObservaciones.jsx");
const matriz = leer(`${CARPETA_DE_ENTREGA}TablaParaCompletar.jsx`);
const ficha = leer(`${CARPETA_DE_ENTREGA}FichaDelPunto.jsx`);
const borrador = leer(`${CARPETA_DE_ENTREGA}DesdeUnDocumento.jsx`);
const estilos = leer("../src/theme/tokens.css");

test("DEBE SER UNA MATRIZ: una fila por actividad y las columnas con sus palabras, en su orden", () => {
  // Son las de la ficha sencilla (Hernán, 23/12/2026: «Hazlo sencillo… Fecha de ingreso, fecha de terminación, con hora»): el ingreso y la
  // terminación, cada uno con su fecha y su hora. Sus reglas están en punchListRealizacion.test.mjs y en punchListUnaSolaPagina.test.mjs.
  assert.match(matriz, /<div className="fija">LO SOLICITADO<\/div>\s+<div title="[^"]*">INGRESO<\/div>\s+<div title="[^"]*">TERMINACIÓN<\/div>\s+<div>ASIGNACIÓN<\/div><div>COMENTARIOS<\/div><div>CÓMO QUEDÓ<\/div>/);
  // Al punch list se entra a la matriz; las tarjetas quedan como la otra forma de verlo.
  assert.match(modulo, /const \[enTabla, setEnTabla\] = useState\(true\);/);
  assert.match(modulo, /<button onClick=\{\(\) => setEnTabla\(true\)\}[^>]*>Matriz<\/button>\s*<button onClick=\{\(\) => setEnTabla\(false\)\}[^>]*>Tarjetas<\/button>/);
  // La fecha y la hora de ingreso se llenan ahí mismo, cada una en su casillero. La hora de salida ya no se pide.
  assert.match(matriz, /<Casillero tipo="fecha" valor=\{ingreso\.fecha\} onGuardar=\{v => guardar\.enLaObservacion\(o, \{ fecha_limite: v \|\| null \}, "la fecha de ingreso"\)\}/);
  assert.match(matriz, /<Casillero tipo="hora" valor=\{ingreso\.hora\} onGuardar=\{v => guardar\.horario\(o, "ingreso", v\)\}/);
  assert.doesNotMatch(matriz, /guardar\.horario\(o, "salida"/);
  // La completa quien edita el proyecto.
  assert.match(modulo, /<TablaParaCompletar [^>]*editable=\{editable\}/s);
});

test("Es una matriz en cualquier pantalla: en una angosta se corre de costado y la primera columna queda quieta", () => {
  assert.match(estilos, /\.tabla-para-completar \.matriz \{ overflow-x: auto;/);
  assert.match(estilos, /\.tabla-para-completar \.fila \{\s*display: grid; grid-template-columns: minmax\(190px, 1\.7fr\) 132px 132px /);
  // Son seis columnas: con el ingreso y la terminación (132 px cada una) y lugar en la última para el sello más largo,
  // «SE ESTÁ EJECUTANDO», entra entera desde 916 px —un iPad acostado—; más angosta, se corre de costado.
  assert.match(estilos, /minmax\(150px, 1\.6fr\) minmax\(132px, 0\.9fr\);/);
  assert.match(estilos, /border-top: 1px solid var\(--neutral-soft\); min-width: 916px;/);
  assert.match(estilos, /\.tabla-para-completar \.fila > \.fija \{\s*position: sticky; left: 0;/);
  // En el teléfono sigue siendo una fila con sus seis columnas: no se apila.
  assert.match(estilos, /@media \(max-width: 768px\) \{\s*\.tabla-para-completar \.fila \{ grid-template-columns: 150px 130px 130px 130px 190px 134px; min-width: 0; width: max-content; \}/);
});

test("LO QUE PIDIÓ: la hora se elige de una lista de horas marcadas, de media en media hora, y no del reloj del aparato", () => {
  // Hernán, 22/12/2026: «Escoger la hora es difícil pues el contador de horas y minutos arranca en minutos random, debe
  // tener horas marcadas como 14:00 a 15:30. No tan exacto como está».
  assert.equal(MINUTOS_ENTRE_HORAS, 30);
  assert.equal(HORAS_MARCADAS.length, 48);
  assert.ok(HORAS_MARCADAS.every(h => /^([01]\d|2[0-3]):(00|30)$/.test(h)), "todas en punto o y media");
  assert.equal(new Set(HORAS_MARCADAS).size, 48, "ninguna repetida: están las 48 del día");
  for (const h of ["14:00", "15:30", "22:00", "05:30", "00:00"]) assert.ok(HORAS_MARCADAS.includes(h), `falta ${h}`);
  // Arranca a las 6, cuando empieza el día de una obra, y da la vuelta: un trabajo de noche se elige sin volver arriba.
  assert.deepEqual(HORAS_MARCADAS.slice(0, 3), ["06:00", "06:30", "07:00"]);
  assert.deepEqual(HORAS_MARCADAS.slice(-2), ["05:00", "05:30"]);
  assert.ok(HORAS_MARCADAS.indexOf("23:30") + 1 === HORAS_MARCADAS.indexOf("00:00"), "después de las 23:30 siguen las 00:00");

  // Una hora ya guardada que no es de las marcadas no se pierde ni se redondea: sigue en la lista, en su lugar.
  assert.equal(horasParaElegir(""), HORAS_MARCADAS);
  assert.equal(horasParaElegir("14:00"), HORAS_MARCADAS);
  assert.equal(horasParaElegir("14:00:00"), HORAS_MARCADAS);
  assert.equal(horasParaElegir("no es una hora"), HORAS_MARCADAS);
  const conLaDeForeman = horasParaElegir("19:43");
  assert.equal(conLaDeForeman.length, 49);
  assert.deepEqual(conLaDeForeman.slice(conLaDeForeman.indexOf("19:30"), conLaDeForeman.indexOf("19:30") + 3), ["19:30", "19:43", "20:00"]);
  const deMadrugada = horasParaElegir("02:10:00");
  assert.deepEqual(deMadrugada.slice(deMadrugada.indexOf("02:00"), deMadrugada.indexOf("02:00") + 3), ["02:00", "02:10", "02:30"]);
  assert.deepEqual(horasParaElegir("05:45").slice(-2), ["05:30", "05:45"]);
  assert.equal(HORAS_MARCADAS.length, 48, "armar la lista de un casillero no toca la de todos");

  // La pantalla: una lista con «sin hora» primero; es el mismo casillero de la matriz y de la ficha, así que vale para
  // el ingreso, la salida, la realización y cuándo culminó.
  const casilleros = leer(`${CARPETA_DE_ENTREGA}Casilleros.jsx`);
  assert.match(casilleros, /import \{ horaCorta, horasParaElegir \} from "\.\/horario";/);
  assert.match(casilleros, /<select \{\.\.\.delCampo\} value=\{horaCorta\(texto\)\}>\s+<option value="">—<\/option>\s+\{horasParaElegir\(texto\)\.map\(h => <option key=\{h\} value=\{h\}>\{h\}<\/option>\)\}\s+<\/select>/);
  assert.doesNotMatch(casilleros, /type="time"|"time"/, "ya no hay un reloj del aparato");
  // Elegida, se guarda sin esperar.
  assert.match(casilleros, /const espera = tipo === "hora" \? 0 : PAUSA_MS;/);
});

test("En el iPad la fecha y la hora no se salen de su columna: van adentro de una caja que tiene el borde y el ancho, y corta lo que se pase", () => {
  // Hernán, 22/12/2026, con una foto de su iPad: «la matriz se ve rara». Safari les daba a esos dos casilleros un ancho
  // propio: cada uno pisaba al de al lado. Es el mismo casillero en la matriz y en la ficha, así que se arregla en los dos.
  const casilleros = leer(`${CARPETA_DE_ENTREGA}Casilleros.jsx`);
  assert.match(casilleros, /const deTiempo = tipo === "fecha" \|\| tipo === "hora";/);
  assert.match(casilleros, /if \(deTiempo\) \{\s+const \{ style, \.\.\.delCampo \} = comun;/);
  assert.match(casilleros, /<span className="casillero-de-tiempo" style=\{\{ \.\.\.style, display: "block", padding: 0, overflow: "hidden" \}\}>\s+\{tipo === "fecha" \? <input type="date" \{\.\.\.delCampo\} \/> : \(\s+<select \{\.\.\.delCampo\} value=\{horaCorta\(texto\)\}>/);
  // La caja lleva el borde, el ancho de la columna y el rojo de «no se pudo guardar»: son los del casillero de siempre.
  assert.match(casilleros, /style: \{ \.\.\.casillero, \.\.\.\(estilo \|\| \{\}\), \.\.\.\(fallo \? \{ borderColor: colors\.danger, background: colors\.dangerSoft \} : \{\}\) \},/);
  assert.match(casilleros, /export const casillero = \{ border: `1px solid \$\{colors\.border\}`, borderRadius: 8, padding: "6px 8px", fontSize: 12\.5, fontFamily: colors\.font, color: colors\.ink, width: "100%", boxSizing: "border-box", background: "#fff" \};/);
  // El de adentro queda sin su apariencia de fábrica, sin borde ni ancho propio, y con un alto fijo (vacío, se achicaría).
  const regla = (estilos.match(/\.casillero-de-tiempo > input \{([^}]*)\}/) || [])[1] || "";
  for (const parte of ["-webkit-appearance: none;", "appearance: none;", "box-sizing: border-box;", "width: 100%;", "min-width: 0;", "max-width: 100%;", "height: 29px;", "border: 0;", "outline: none;", "font: inherit;"]) {
    assert.ok(regla.includes(parte), `al casillero de adentro le falta «${parte}»`);
  }
  // El borde de «acá estoy» lo dibuja la caja: el del casillero de adentro quedaría cortado.
  assert.match(estilos, /\.casillero-de-tiempo:focus-within \{ outline: /);
  // La lista de la hora va en la misma caja, igual de quieta.
  const lista = (estilos.match(/\.casillero-de-tiempo > select \{([^}]*)\}/) || [])[1] || "";
  for (const parte of ["-webkit-appearance: none;", "appearance: none;", "box-sizing: border-box;", "width: 100%;", "min-width: 0;", "max-width: 100%;", "height: 29px;", "border: 0;", "outline: none;", "font: inherit;"]) {
    assert.ok(lista.includes(parte), `a la lista de la hora le falta «${parte}»`);
  }
  // La matriz y la ficha no tienen una fecha ni una hora por fuera de ese casillero.
  assert.doesNotMatch(matriz, /type="(date|time)"/);
  assert.doesNotMatch(ficha, /type="(date|time)"/);
});

test("LA FICHA DE CADA PENDIENTE: tocar un punto la abre, con lo solicitado, las fotos, el ingreso y la terminación, la asignación, los comentarios y el estado, en ese orden", () => {
  // Hernán, 23/12/2026: «Hazlo sencillo. Fotos como estaba como quedó side by side. Fecha de ingreso fecha de terminación con hora.
  // Comentarios solo 1 campo. Se pueden adicionar. Estado.»
  const bloques = [...ficha.matchAll(/<div style=\{titulo\}>([^<]+)<\/div>/g)].map(m => m[1]);
  assert.deepEqual(bloques, ["LO SOLICITADO", "FOTOS", "INGRESO", "TERMINACIÓN", "ASIGNACIÓN", "COMENTARIOS", "ESTADO"]);
  // Se abre desde la matriz y desde las tarjetas; en el punch list el punto ya no se abre adentro de la tarjeta.
  assert.match(modulo, /onAbrir=\{setAbierta\} \/>/);
  assert.match(matriz, /<button className="abrir-la-ficha" onClick=\{\(\) => onAbrir\?\.\(o\.id\)\}/);
  assert.match(modulo, /const esta = abierta === o\.id && !conFicha;/);
  assert.match(modulo, /const conFicha = enPunchList && !deLosPuntos\.sinTablas;/);
  assert.match(modulo, /const FichaDelPunto = lazy\(\(\) => import\("\.\/entrega\/FichaDelPunto"\)\)/);
  // De un punto se pasa al anterior o al siguiente sin volver a la lista.
  assert.match(modulo, /onAnterior=\{!fichaNueva && anteriorDeLaFicha \? \(\) => setAbierta\(anteriorDeLaFicha\.id\) : undefined\}/);
  assert.match(modulo, /onSiguiente=\{!fichaNueva && siguienteDeLaFicha \? \(\) => setAbierta\(siguienteDeLaFicha\.id\) : undefined\}/);
  // No tiene botón de guardar ni nada obligatorio: cada casillero se guarda solo, también al pasar de punto.
  assert.doesNotMatch(ficha, />\s*Guardar\s*</);
  assert.doesNotMatch(ficha, /\brequired\b/);
  assert.match(ficha, /const pagina = clave \|\| o\.id;/);
  assert.match(ficha, /<div key=\{pagina\} style=\{\{ flex: 1, overflow: "auto"/);
});

test("La ficha no hace de nuevo lo que la tarjeta ya hacía: las fotos, las notas y los pasos son los de siempre", () => {
  // Nada de la base ni de las fotos entra a la ficha por su cuenta: llega por lo que le pasa la pantalla de Observaciones.
  assert.doesNotMatch(ficha, /supabase|subirFotoObs|borrarFotoObs|marcarResuelta|verificar\(|reabrir\(/);
  for (const paso of ["onQuitarFoto={f => hacer(() => borrarFotoObs(f))}", "onResuelta={() => hacer(() => marcarResuelta(fichaDe, currentUser))}",
    "onVerificar={() => hacer(() => verificar(fichaDe, currentUser))}", "onReabrir={motivo => hacer(() => reabrir(fichaDe, currentUser, motivo))}"]) {
    assert.ok(modulo.includes(paso), paso);
  }
  // Los permisos son los de la tarjeta: completa quien edita; sube fotos y anota quien entra o a quien le toca arreglarlo.
  assert.match(ficha, /const sube = puedeAnotar \|\| esMia;/);
  assert.match(modulo, /puedeAnotar=\{puedeAnotar\} editable=\{editable\} esMia=\{!!fichaDe && esMiObservacion\(fichaDe\)\} cerrada=\{!!fichaDe && enListaCerrada\(fichaDe\)\}/);
  // Queda por debajo del plano y de los visores, que se abren desde ella.
  assert.match(ficha, /zIndex: 900,/);
});

test("Con una foto, una página o el plano abiertos encima, el teclado es de eso: Escape no cierra también la ficha ni las flechas cambian de punto", () => {
  // Lo primero que hace la ficha con una tecla es mirar si ella es lo de arriba.
  assert.match(ficha, /alTeclear\.current = e => \{\s*const arriba = document\.elementFromPoint\?\.\(window\.innerWidth \/ 2, window\.innerHeight \/ 2\);\s*if \(arriba && raiz\.current && !raiz\.current\.contains\(arriba\)\) return;/);
  assert.match(ficha, /<div ref=\{raiz\} className="ficha-del-punto"/);
  // Escucha una sola vez, al abrirse: así se entera antes que lo que se abra después, encima.
  assert.match(ficha, /useEffect\(\(\) => \{\s*const tecla = e => alTeclear\.current\?\.\(e\);\s*window\.addEventListener\("keydown", tecla\);\s*return \(\) => window\.removeEventListener\("keydown", tecla\);\s*\}, \[\]\);/);
  // Escribiendo, las flechas mueven el cursor y no cambian de punto.
  assert.match(ficha, /else if \(!escribiendo && e\.key === "ArrowLeft"\) onAnterior\?\.\(\);\s*else if \(!escribiendo && e\.key === "ArrowRight"\) onSiguiente\?\.\(\);/);
});

test("SE DEBE PODER PONER MÁS DE UNA FOTO: de la galería entran varias de una vez, y cada punto muestra todas las suyas", () => {
  assert.match(modulo, /<input ref=\{galRef\} type="file" accept="image\/\*" multiple style=\{\{ display: "none" \}\}/);
  // Las elegidas van a la subida de varias fotos, que también usan las pegadas y las arrastradas (23/12/2026).
  assert.match(modulo, /onChange=\{ev => \{ const elegidas = \[\.\.\.\(ev\.target\.files \|\| \[\]\)\]; ev\.target\.value = ""; subirFotos\(elegidas, momentoRef\.current\); \}\}/);
  assert.match(modulo, /for \(const archivo of archivos\) \{\s*n \+= 1;[\s\S]{0,200}setSubiendo\(archivos\.length > 1 \? `Subiendo la foto \$\{n\} de \$\{archivos\.length\}…` : "Subiendo la foto…"\);\s*const res = await subirFotoObs\(o, archivo, \{ momento, quien: currentUser \}\);/);
  // Si alguna no subió, se dice cuántas; las demás quedan.
  assert.match(modulo, /de las \$\{archivos\.length\} fotos no se pudieron subir/);
  // En la ficha, las de cómo estaba y las de cómo quedó, cada grupo con su «Sacar una foto» y su «Elegir fotos».
  assert.equal(ficha.split("<Fotos cuales=").length, 3);
  assert.match(ficha, /onCamara=\{\(\) => onFoto\?\.\("problema", "camara"\)\} onGaleria=\{\(\) => onFoto\?\.\("problema", "galeria"\)\}/);
  assert.match(ficha, /onCamara=\{\(\) => onFoto\?\.\("solucion", "camara"\)\} onGaleria=\{\(\) => onFoto\?\.\("solucion", "galeria"\)\}/);
  assert.match(ficha, /cuales\.map\(f => \(/);
});

test("En el borrador cada punto muestra las fotos que trajo, se puede sacar la que no es, y descartar el borrador se lleva sus archivos", () => {
  // Después de leer cada documento se buscan sus fotos; si eso falla, lo leído queda.
  assert.match(borrador, /const f = await fotosDe\(documento, como\);/);
  assert.match(borrador, /Las fotos de \$\{como\} no se trajeron: \$\{r\.error\} Se traen con «Traer las fotos», en el renglón del documento\./);
  // «Con sus fotos» se dice solo si alguno de los puntos que pasaron traía una.
  assert.match(borrador, /setConFotos\(leidos\.some\(l => l\.incluido && \(l\.fotos \|\| \[\]\)\.length > 0\)\);/);
  assert.match(borrador, /al punch list\{conFotos \? ", con sus fotos" : ""\}\./);
  assert.match(borrador, /\{f\.fotos\.map\(x => \(/);
  assert.match(borrador, /<button onClick=\{\(\) => quitarFoto\(f, x\.ruta\)\} aria-label="Sacar esta foto del punto"/);
  // A un documento leído antes —también con sus puntos ya en la lista— se le traen con su botón.
  assert.match(borrador, /\{faltanSusFotos\(d\) && puedeAnotar && !cerrada && !ocupado && <button className="traer-las-fotos" onClick=\{\(\) => traerFotos\(d\)\}/);
  // Y con el bloque cerrado, se avisa que faltan.
  assert.match(borrador, /del que todavía no se trajeron las fotos\./);
  assert.match(borrador, /descartarBorrador\(lista, quien, leidos\)/);
  const datos = leer(`${CARPETA_DE_ENTREGA}datosDeDocumentos.js`);
  assert.match(datos, /if \(rutas\.length\) await supabase\.storage\.from\(BUCKET\)\.remove\(rutas\)/);
  // Las fotos que llegan a puntos ya pasados hacen que la lista se vuelva a cargar.
  assert.match(modulo, /onCompletar=\{\(\) => \{ setDesdeDocumento\(false\); setEnTabla\(true\); \}\} onFotos=\{cargar\} \/>/);
});

test("Nada de esto entra con la pantalla de Observaciones, ni agrega una función al servidor ni código a los archivos grandes", () => {
  assert.doesNotMatch(modulo, /^import [^;]*(reglasDeFotos|datosDeFotos|horario|Casilleros|FichaDelPunto)/m);
  assert.ok(modulo.split("\n").length < 1500, "la pantalla de Observaciones sigue por debajo de las 1.500 líneas");
  // El enlace del cliente sigue pidiendo lo del punch list por su archivo de apoyo: portal.js no cambió.
  assert.doesNotMatch(leer("../api/portal.js"), /hora_ingreso|horariosDe/);
  assert.match(leer("../api/_acuerdosDeEntrega.js"), /const \[acuerdos, horarios, realizados\] = await Promise\.all\(\[acuerdosDe\(suyas\.map\(o => o\.id\), leer\), horariosDe\(suyas\.map\(o => o\.id\), leer\), realizadosDe\(suyas\.map\(o => o\.id\), leer\)\]\);/);
});
