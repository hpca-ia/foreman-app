// LAS FOTOS SE VEN ENTERAS (CDE).
//
// Hernán, 25/12/2026: «Las fotos que se ven en lo que se carga no se ven bien,
// por el tamaño se cortan, seria ideal que se vean competas, no tiene que ser
// grandes».
//
// Cada foto llenaba su cuadro y lo que sobraba se recortaba. De una foto
// parada, sacada con el teléfono, en la ficha de la actividad se veía una franja
// del medio; en la matriz, un cuadradito del centro. Ahora entra ENTERA en su
// cuadro, más chica si hace falta. El cuadro no cambia de tamaño.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FOTO_ENTERA } from "../src/modules/observaciones/entrega/fotoEntera.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const sinComentarios = texto => texto.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const OBS = "../src/modules/observaciones/";
const fuente = ruta => sinComentarios(leer(ruta));
const cuantas = (texto, que) => texto.split(que).length - 1;

test("LA REGLA: la foto entra entera en su cuadro, sin recortarse, y lo que queda libre va en gris", () => {
  // `contain` achica la foto hasta que entra entera; `cover` la agrandaba hasta llenar el cuadro y recortaba lo que sobraba.
  assert.equal(FOTO_ENTERA.objectFit, "contain");
  assert.match(FOTO_ENTERA.background, /^var\(--neutral-soft, #F1F1EE\)$/, "el gris de siempre, también donde no llegó la hoja de estilos");
  assert.deepEqual(Object.keys(FOTO_ENTERA), ["objectFit", "background"], "no toca el tamaño del cuadro: nada se corre de lugar");
  assert.match(leer("../src/theme/tokens.css"), /--neutral-soft: #F1F1EE;/);
  // No trae nada de otro archivo: la pueden cargar de entrada Observaciones y el enlace del cliente.
  assert.ok(!/^\s*import\s/m.test(leer(`${OBS}entrega/fotoEntera.js`)));
});

// Cada lugar donde se ve una foto, con el cuadro que tenía. `veces` es cuántas <img> de ese archivo llevan la regla.
const LUGARES = [
  { donde: "la ficha de cada actividad", archivo: `${OBS}entrega/FichaDelPunto.jsx`, veces: 1,
    cuadro: /style=\{\{ width: "100%", height: alto, \.\.\.FOTO_ENTERA, borderRadius: 7, border: `1px solid \$\{colors\.border\}`, display: "block", cursor: "zoom-in" \}\}/ },
  { donde: "las miniaturas de la matriz", archivo: `${OBS}entrega/TablaParaCompletar.jsx`, veces: 1,
    cuadro: /style=\{\{ width: 40, height: 40, \.\.\.FOTO_ENTERA, borderRadius: 6, flexShrink: 0, overflow: "hidden" \}\}/ },
  { donde: "las tarjetas, en Punch list y en Observaciones", archivo: `${OBS}ModuloObservaciones.jsx`, veces: 2,
    cuadro: /style=\{\{ width: 42, height: 42, \.\.\.FOTO_ENTERA, borderRadius: 7, flexShrink: 0 \}\}[\s\S]*style=\{\{ width: "100%", height: 72, \.\.\.FOTO_ENTERA, borderRadius: 6,/ },
  { donde: "lo que se está por subir", archivo: `${OBS}FotosAlVuelo.jsx`, veces: 1,
    cuadro: /style=\{\{ width: "100%", height: "100%", \.\.\.FOTO_ENTERA \}\}/ },
  { donde: "las fotos que se traen de un documento", archivo: `${OBS}entrega/DesdeUnDocumento.jsx`, veces: 1,
    cuadro: /style=\{\{ width: 74, height: 58, \.\.\.FOTO_ENTERA, borderRadius: 6,/ },
  { donde: "las fotos de avance", archivo: `${OBS}PanelAvance.jsx`, veces: 1,
    cuadro: /style=\{\{ width: "100%", height: 94, \.\.\.FOTO_ENTERA, borderRadius: 7,/ },
  { donde: "la observación vista desde su plano, al elegir sobre qué foto dibujar", archivo: `${OBS}planos/EnElPlano.jsx`, veces: 1,
    cuadro: /style=\{\{ width: 64, height: 64, \.\.\.FOTO_ENTERA, borderRadius: 6,/ },
  { donde: "la tarjeta de la observación en su plano", archivo: `${OBS}planos/TarjetaDeObservacion.jsx`, veces: 1,
    cuadro: /style=\{\{ width: 74, height: 74, \.\.\.FOTO_ENTERA, borderRadius: 6,/ },
  { donde: "la página del Externo", archivo: `${OBS}entrega/ListaDelExterno.jsx`, veces: 1,
    cuadro: /style=\{\{ width: lado, height: lado, \.\.\.FOTO_ENTERA, borderRadius: 7,/ },
  { donde: "el punch list que ve el cliente", archivo: "../src/portal/FotosDelPunto.jsx", veces: 2,
    cuadro: /style=\{\{ display: "block", width: "100%", aspectRatio: "4 \/ 3", \.\.\.FOTO_ENTERA, borderRadius: 9, border: borde \}\}[\s\S]*style=\{\{ display: "block", width: 54, height: 54, \.\.\.FOTO_ENTERA, borderRadius: 7, border: borde \}\}/ },
];

for (const { donde, archivo, veces, cuadro } of LUGARES) {
  test(`en ${donde} la foto se ve entera, en el cuadro de siempre`, () => {
    const texto = fuente(archivo);
    assert.match(texto, cuadro, "el cuadro conserva su tamaño y la foto entra entera");
    assert.equal(cuantas(texto, "...FOTO_ENTERA"), veces);
    // Ninguna foto de ese archivo se recorta para llenar su cuadro.
    assert.equal(cuantas(texto, 'objectFit: "cover"'), 0, "no queda ninguna recortada");
    assert.match(texto, /import \{ FOTO_ENTERA \} from "[./]+(?:modules\/observaciones\/)?(?:entrega\/)?fotoEntera";/);
  });
}

test("en la ficha, una sola foto ocupa su mitad y varias van en cuadritos: los tamaños son los de antes", () => {
  const ficha = fuente(`${OBS}entrega/FichaDelPunto.jsx`);
  assert.match(ficha, /const sola = cuales\.length === 1;\s+const alto = sola \? 150 : 92;/);
  assert.match(ficha, /gridTemplateColumns: sola \? "minmax\(0, 1fr\)" : "repeat\(auto-fill, minmax\(84px, 1fr\)\)"/);
  // Tocarla la sigue abriendo grande.
  assert.match(ficha, /draggable=\{false\} onClick=\{\(\) => onMirar\?\.\(f\)\}/);
});

test("el PDF ya ponía cada foto entera en su celda: se achica hasta que entra de ancho y de alto", () => {
  const pdf = fuente(`${OBS}entrega/pdfDeEntrega.js`);
  assert.match(pdf, /const k = Math\.min\(\(celda\.width - 3\) \/ foto\.ancho, \(celda\.height - 3\) \/ foto\.alto\);\s+const w = foto\.ancho \* k, h = foto\.alto \* k;/);
});

test("no se tocó lo que no es una foto de la obra en estas pantallas, ni el resto del enlace del cliente", () => {
  // La miniatura de un plano es la primera hoja de un documento: se sigue viendo su parte de arriba.
  assert.match(fuente(`${OBS}planos/PlanosDelProyecto.jsx`), /objectFit: "cover", objectPosition: "top"/);
  // En el enlace del cliente, las fotos de avance y las miniaturas de las visitas siguen como estaban: no se pidió, y lo ven todos los clientes.
  assert.equal(cuantas(fuente("../src/portal/PortalCliente.jsx"), 'objectFit: "cover"'), 4);
  assert.equal(cuantas(fuente("../src/portal/PortalCliente.jsx"), "FOTO_ENTERA"), 0);
});

test("Nada de esto agrega una migración ni pasa la pantalla grande de las 1.500 líneas", () => {
  assert.ok(leer(`${OBS}ModuloObservaciones.jsx`).split("\n").length < 1500);
  // La regla es un archivo aparte y chico: la pantalla grande solo la trae.
  assert.match(fuente(`${OBS}ModuloObservaciones.jsx`), /^import \{ FOTO_ENTERA \} from "\.\/entrega\/fotoEntera";$/m);
});
