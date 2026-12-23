// El punch list: PEGAR UNA CAPTURA Y ARRASTRAR FOTOS a un punto (CDE).
//
// Hernán, 23/12/2026: «en punch list aparte de subir o elegir fotos, poder
// hacer copy paste de una pantalla» y «o arrastrar fotos».
//
// En la ficha de un punto, una foto entra de cuatro maneras: la cámara, la
// galería, pegada (el botón «Pegar», ⌘V o Ctrl+V) y arrastrada desde otra
// ventana. Lo que llega sobre una mitad —cómo estaba o cómo quedó— va a esa
// mitad; lo que llega sin decir a cuál, se pregunta.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  esImagen, traeArchivos, imagenesDe, traeTexto, nombreDeCaptura, imagenesDelPortapapeles, LADOS, cuantasDice, sinImagenDice, PEGAR_A_MANO,
} from "../src/modules/observaciones/entrega/fotosPegadas.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const reglas = leer("../src/modules/observaciones/entrega/fotosPegadas.js");
const ficha = leer("../src/modules/observaciones/entrega/FichaDelPunto.jsx");
const modulo = leer("../src/modules/observaciones/ModuloObservaciones.jsx");
const trozo = (fuente, desde, hasta) => fuente.slice(fuente.indexOf(desde), fuente.indexOf(hasta, fuente.indexOf(desde)));

const archivo = (name, type = "") => ({ name, type });
const captura = archivo("image.png", "image/png");
const foto = archivo("IMG_0042.jpeg", "image/jpeg");
const papel = archivo("contrato.pdf", "application/pdf");

// ── Qué es una imagen ────────────────────────────────────────────────────────

test("una imagen se reconoce por su tipo; si no lo dice, por cómo termina su nombre", () => {
  assert.equal(esImagen(captura), true);
  assert.equal(esImagen(foto), true);
  assert.equal(esImagen(archivo("foto de la obra.HEIC")), true, "arrastrada de una carpeta que no dice el tipo");
  assert.equal(esImagen(archivo("captura.webp")), true);
  assert.equal(esImagen(papel), false);
  assert.equal(esImagen(archivo("presupuesto.xlsx")), false);
  // Un PDF que se llama como una foto sigue siendo un PDF: manda el tipo.
  assert.equal(esImagen(archivo("escaneo.png", "application/pdf")), false);
  assert.equal(esImagen(null), false);
});

test("de lo pegado o lo soltado salen las imágenes, y se cuenta lo que no lo es", () => {
  assert.deepEqual(imagenesDe({ files: [captura, papel, foto] }), { imagenes: [captura, foto], otros: 1 });
  assert.deepEqual(imagenesDe({ files: [papel] }), { imagenes: [], otros: 1 });
  assert.deepEqual(imagenesDe({ files: [] }), { imagenes: [], otros: 0 });
  assert.deepEqual(imagenesDe(null), { imagenes: [], otros: 0 });
});

test("si lo pegado no lista archivos, se toman sus ítems que son archivos", () => {
  const items = [
    { kind: "string", type: "text/html", getAsFile: () => null },
    { kind: "file", type: "image/png", getAsFile: () => captura },
  ];
  assert.deepEqual(imagenesDe({ files: [], items }), { imagenes: [captura], otros: 0 });
});

test("lo que se arrastra es para acá solo si son archivos: un texto o un enlace, no", () => {
  assert.equal(traeArchivos({ types: ["Files"] }), true);
  assert.equal(traeArchivos({ types: ["text/plain", "text/uri-list"] }), false);
  assert.equal(traeArchivos(null), false);
});

test("se sabe si lo pegado trae texto: en un casillero de escribir, el texto gana", () => {
  assert.equal(traeTexto({ getData: tipo => (tipo === "text/plain" ? "Baño 2\t3 un" : "") }), true);
  assert.equal(traeTexto({ getData: () => "   " }), false);
  assert.equal(traeTexto({ getData: () => { throw new Error("no se puede leer"); } }), false);
  assert.equal(traeTexto(null), false);
});

// ── El botón «Pegar» ─────────────────────────────────────────────────────────

test("una captura pegada con el botón sube con un nombre que dice cuándo se pegó", () => {
  const cuando = new Date(2026, 11, 23, 15, 30, 12);
  assert.equal(nombreDeCaptura("image/png", cuando), "captura-20261223-153012.png");
  assert.equal(nombreDeCaptura("image/jpeg", cuando), "captura-20261223-153012.jpg");
  assert.equal(nombreDeCaptura("image/png", cuando, 1), "captura-20261223-153012-2.png", "la segunda de una misma pegada no pisa a la primera");
  assert.equal(nombreDeCaptura("image/x-raro", cuando), "captura-20261223-153012.png");
});

test("del portapapeles leído con el botón sale una imagen por cada cosa copiada, la PNG si está", async () => {
  const pedidos = [];
  const cosa = tipos => ({ types: tipos, getType: async tipo => { pedidos.push(tipo); return new Blob(["x"], { type: tipo }); } });
  const cuando = new Date(2026, 11, 23, 9, 5, 7);
  const imagenes = await imagenesDelPortapapeles([cosa(["text/html", "image/jpeg", "image/png"]), cosa(["text/plain"]), cosa(["image/jpeg"])], cuando);
  assert.deepEqual(pedidos, ["image/png", "image/jpeg"], "de la primera, la PNG; la que solo trae texto no se pide");
  assert.deepEqual(imagenes.map(x => [x.name, x.type]), [["captura-20261223-090507.png", "image/png"], ["captura-20261223-090507-2.jpg", "image/jpeg"]]);
  assert.deepEqual(await imagenesDelPortapapeles([cosa(["text/plain"])]), []);
  assert.deepEqual(await imagenesDelPortapapeles([]), []);
});

// ── Lo que se dice ───────────────────────────────────────────────────────────

test("las dos mitades de las fotos: cómo estaba se guarda como «problema» y cómo quedó como «solucion»", () => {
  assert.deepEqual(LADOS.map(l => [l.momento, l.dice, l.clase]), [["problema", "Cómo estaba", "como-estaba"], ["solucion", "Cómo quedó", "como-quedo"]]);
});

test("se dice cuántas llegaron: capturas si se pegaron, fotos si se soltaron", () => {
  assert.equal(cuantasDice(1, true), "1 captura");
  assert.equal(cuantasDice(3, true), "3 capturas");
  assert.equal(cuantasDice(1), "1 foto");
  assert.equal(cuantasDice(4), "4 fotos");
});

test("lo que no trae ninguna imagen se dice, y no se sube nada", () => {
  assert.match(sinImagenDice({ otros: 1 }), /no es una imagen/);
  assert.match(sinImagenDice({ otros: 3 }), /no son imágenes/);
  assert.match(sinImagenDice({ pegado: true }), /En el portapapeles no hay ninguna imagen/);
  assert.match(sinImagenDice({}), /no trae ninguna imagen/);
  // Donde el botón no puede leer el portapapeles, se dice cómo pegar igual.
  assert.match(PEGAR_A_MANO, /⌘V/);
  assert.match(PEGAR_A_MANO, /un cartelito que dice «Pegar», tocalo/, "Safari pregunta antes de dejar leer");
});

test("las reglas de pegar y arrastrar no traen nada de otro archivo", () => {
  assert.doesNotMatch(reglas, /^\s*import\s/m);
});

// ── La ficha ─────────────────────────────────────────────────────────────────

test("cada mitad de las fotos tiene su botón «Pegar», además de la cámara y la galería", () => {
  const fotos = trozo(ficha, "function Fotos(", "\n}\n");
  assert.match(fotos, /Sacar una foto/);
  assert.match(fotos, /Elegir fotos/);
  assert.match(fotos, /className="pegar-una-captura"[^>]*onClick=\{onPegar\}/);
  assert.match(ficha, /className="como-estaba"[\s\S]{0,700}onPegar=\{\(\) => pegarEn\("problema"\)\}/);
  assert.match(ficha, /className="como-quedo"[\s\S]{0,700}onPegar=\{\(\) => pegarEn\("solucion"\)\}/);
});

test("cada mitad recibe las fotos que se le sueltan encima, y se pinta mientras se arrastra sobre ella", () => {
  assert.match(ficha, /className="como-estaba"[^>]*\{\.\.\.\(sube \? paraSoltar\("problema"\) : \{\}\)\}/);
  assert.match(ficha, /className="como-quedo"[^>]*\{\.\.\.\(sube \? paraSoltar\("solucion"\) : \{\}\)\}/);
  const soltar = trozo(ficha, "const paraSoltar = momento =>", "const mitad =");
  assert.match(soltar, /onDrop: ev => \{[\s\S]*recibir\(imagenesDe\(ev\.dataTransfer\), momento, false\)/);
  assert.match(soltar, /onDragOver: ev => \{ if \(traeArchivos\(ev\.dataTransfer\)\) \{ ev\.preventDefault\(\)/);
  assert.match(ficha, /soltandoEn === momento \? \{ outline:/);
});

test("lo que llega sin decir a qué mitad va se pregunta: no se adivina, y no sube hasta que se elige", () => {
  const recibir = trozo(ficha, "const recibir = (", "// ⌘V o Ctrl+V");
  assert.match(recibir, /if \(!momento\) \{ setPorUbicar\(\{ imagenes, pegadas \}\); return; \}\s*setPorUbicar\(null\);\s*onArchivos\?\.\(momento, imagenes\);/);
  const pregunta = trozo(ficha, 'className="donde-va"', "aviso-de-fotos");
  assert.match(pregunta, /¿Dónde \{porUbicar\.imagenes\.length === 1 \? "va" : "van"\}\?/);
  assert.match(pregunta, /LADOS\.map\(l => \([\s\S]*recibir\(\{ imagenes: porUbicar\.imagenes \}, l\.momento, porUbicar\.pegadas\)/);
  assert.match(pregunta, /setPorUbicar\(null\)/, "y se puede decir que no");
});

test("⌘V va a la mitad donde está el cursor; con el cursor en otro lado, se pregunta", () => {
  const pegar = trozo(ficha, "alPegar.current = ev =>", "useEffect(() => {\n    const pegar");
  assert.match(pegar, /recibir\(llego, ladoDe\(ev\.target\) \|\| sobre\.current, true\)/);
  assert.match(ficha, /onMouseEnter: \(\) => \{ sobre\.current = momento; \}/);
  assert.match(ficha, /document\.addEventListener\("paste", pegar\)/);
  assert.match(ficha, /document\.removeEventListener\("paste", pegar\)/);
});

test("en un casillero de escribir, pegar texto sigue pegando texto", () => {
  const pegar = trozo(ficha, "alPegar.current = ev =>", "useEffect(() => {\n    const pegar");
  const gana = pegar.indexOf("traeTexto(ev.clipboardData)) return;"), frena = pegar.indexOf("ev.preventDefault()");
  assert.ok(gana > 0 && frena > gana, "se mira si hay texto antes de quedarse con lo pegado");
  assert.match(pegar, /\/\^\(INPUT\|TEXTAREA\)\$\/\.test\(ev\.target\?\.tagName \|\| ""\) && traeTexto/);
  // Y lo que no trae ningún archivo no se toca.
  assert.match(pegar, /if \(!llego\.imagenes\.length && !llego\.otros\) return;/);
});

test("mientras hay algo encima de la ficha —una foto, el plano—, lo pegado no es de la ficha", () => {
  const pegar = trozo(ficha, "alPegar.current = ev =>", "useEffect(() => {\n    const pegar");
  assert.match(pegar, /if \(arriba && raiz\.current && !raiz\.current\.contains\(arriba\)\) return;/);
});

test("un punto nuevo que todavía no existe no recibe fotos: se dice que primero se escriba qué falta", () => {
  const recibir = trozo(ficha, "const recibir = (", "// ⌘V o Ctrl+V");
  assert.match(recibir, /if \(!existe\) \{ guardar\.setAviso\("Primero escribí qué falta/);
  assert.ok(recibir.indexOf("if (!existe)") < recibir.indexOf("onArchivos"), "antes de subir nada");
});

test("mientras sube lo anterior, lo nuevo espera: no se cruzan dos subidas", () => {
  const recibir = trozo(ficha, "const recibir = (", "// ⌘V o Ctrl+V");
  assert.match(recibir, /if \(subiendo \|\| ocupado\) \{ setAvisoDeFotos\("Esperá a que termine de subir lo anterior/);
});

test("una foto soltada en cualquier parte de la ficha no reemplaza a FOREMAN por la foto", () => {
  const raiz = trozo(ficha, '<div ref={raiz} className="ficha-del-punto"', "<div style={{ display: \"flex\", alignItems: \"center\", gap: 8, padding: \"10px 12px\"");
  assert.match(raiz, /onDragOver=\{ev => \{ if \(traeArchivos\(ev\.dataTransfer\)\) ev\.preventDefault\(\); \}\}/);
  assert.match(raiz, /onDrop=\{ev => \{ if \(!traeArchivos\(ev\.dataTransfer\)\) return; ev\.preventDefault\(\);[\s\S]*recibir\(imagenesDe\(ev\.dataTransfer\), null, false\)/);
  // Y la que cayó en una mitad no se pregunta además afuera.
  assert.match(ficha, /ev\.preventDefault\(\); ev\.stopPropagation\(\); setSoltandoEn\(null\);/);
});

test("el botón «Pegar» lee el portapapeles; si no se puede, dice cómo pegar con el teclado", () => {
  const boton = trozo(ficha, "const pegarEn = async momento =>", "// Una mitad de «FOTOS»");
  assert.match(boton, /navigator\.clipboard\.read\(\)/);
  assert.match(boton, /if \(!copiado\) \{ setAvisoDeFotos\(PEGAR_A_MANO\); return; \}/);
  assert.match(boton, /recibir\(\{ imagenes \}, momento, true\)/);
});

test("una foto de la misma ficha no se arrastra: soltarla en la otra mitad la subiría dos veces", () => {
  const fotos = trozo(ficha, "function Fotos(", "\n}\n");
  assert.match(fotos, /<img src=\{enlaces\[f\.id\]\}[^>]*draggable=\{false\}/);
});

test("la ficha dice que se puede arrastrar y pegar, a quien puede subir fotos", () => {
  assert.match(ficha, /\{sube && <div className="como-sumar-fotos"[^>]*>También podés arrastrar fotos hasta acá, o copiar una captura de pantalla y pegarla\.<\/div>\}/);
});

test("al pasar a otro punto no queda nada esperando: ni la pregunta ni el aviso son del punto siguiente", () => {
  assert.match(ficha, /setPorUbicar\(null\); setSoltandoEn\(null\); setAvisoDeFotos\(""\); \}, \[pagina\]\);/);
});

// ── El módulo ────────────────────────────────────────────────────────────────

test("las elegidas de la galería, las pegadas y las arrastradas suben por el mismo lugar, de a una", () => {
  const subir = trozo(modulo, "async function subirFotos(", "const empezarUna");
  assert.match(subir, /for \(const archivo of archivos\) \{[\s\S]*await subirFotoObs\(o, archivo, \{ momento, quien: currentUser \}\)/);
  assert.match(subir, /Subiendo la foto \$\{n\} de \$\{archivos\.length\}…/);
  // Una sola también avisa: lo pegado y lo arrastrado no abren ninguna ventana que diga que algo está pasando.
  assert.match(subir, /: "Subiendo la foto…"\);/);
  assert.match(subir, /await cargar\(\);/);
  assert.match(modulo, /subirFotos\(elegidas, momentoRef\.current\)/, "la galería");
  assert.match(modulo, /onArchivos=\{\(momento, archivos\) => subirFotos\(archivos, momento\)\}/, "lo pegado y lo arrastrado, desde la ficha");
});

test("la pantalla de Observaciones no trae de entrada las reglas de pegar: llegan con la ficha", () => {
  assert.doesNotMatch(modulo, /from\s+"[^"]*fotosPegadas|import\([^)]*fotosPegadas/);
  assert.match(ficha, /from "\.\/fotosPegadas"/);
});
