// Pegar una cotización en la orden de compra: una captura o un documento.
//
// Hernán, 3/12/2026: «cuando se suba cotización en órdenes de compra, también
// que se pueda pegar un print screen o doc».
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { archivoDeLoPegado, archivoDelPortapapeles, conNombre, esDeOtroLugarParaPegar, esTextoParaElCampo,
  nombreDeLoPegado, tipoQueSirve, NADA_QUE_PEGAR, NO_SE_PUDO_LEER_LO_COPIADO } from "../src/modules/compras/loPegado.js";

const modal = readFileSync(new URL("../src/modules/compras/ModalSolicitud.jsx", import.meta.url), "utf8");
const item = (type, name = "image.png") => ({ kind: "file", type, getAsFile: () => new File(["x"], name, { type }) });
const texto = type => ({ kind: "string", type, getAsFile: () => null });
const AHORA = new Date(2026, 11, 3, 15, 4);

test("UNA CAPTURA PEGADA ES UN PAPEL: sale el archivo de lo pegado", () => {
  const a = archivoDeLoPegado({ items: [item("image/png")] });
  assert.equal(a.type, "image/png");
});

test("UN DOCUMENTO COPIADO TAMBIÉN: PDF, Word o Excel, con su nombre", () => {
  const word = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  assert.equal(archivoDeLoPegado({ items: [item("application/pdf", "proforma.pdf")] }).name, "proforma.pdf");
  assert.equal(archivoDeLoPegado({ items: [item(word, "cotizacion.docx")] }).name, "cotizacion.docx");
  // Algunos navegadores lo dan solo en la lista de archivos.
  assert.equal(archivoDeLoPegado({ items: [], files: [new File(["x"], "lista.xlsx")] }).name, "lista.xlsx");
});

test("con varios a la vez va primero el PDF y después la imagen", () => {
  assert.equal(archivoDeLoPegado({ items: [item("image/png"), item("application/pdf", "p.pdf")] }).name, "p.pdf");
  assert.equal(archivoDeLoPegado({ items: [texto("text/html"), item("image/png", "foto.png")] }).name, "foto.png");
});

test("pegar solo texto no trae ningún archivo: no pasa nada", () => {
  assert.equal(archivoDeLoPegado({ items: [texto("text/plain")] }), null);
  assert.equal(archivoDeLoPegado(null), null);
  assert.equal(archivoDeLoPegado({}), null);
});

test("PEGAR TEXTO EN UN CAMPO ES PEGAR TEXTO, aunque venga con su dibujo (Excel, Word)", () => {
  const deExcel = { types: ["text/plain", "text/html", "Files"] };
  assert.equal(esTextoParaElCampo(deExcel, { tagName: "TEXTAREA" }), true);
  assert.equal(esTextoParaElCampo(deExcel, { tagName: "INPUT" }), true);
  // Fuera de un campo, lo mismo es un papel.
  assert.equal(esTextoParaElCampo(deExcel, { tagName: "DIV" }), false);
  // Y una captura sola, pegada con el cursor en un campo, también es un papel.
  assert.equal(esTextoParaElCampo({ types: ["Files"] }, { tagName: "TEXTAREA" }), false);
  assert.equal(esTextoParaElCampo(deExcel, null), false);
});

test("lo que se pega en el cuadro de los anexos es de los anexos", () => {
  assert.equal(esDeOtroLugarParaPegar({ isContentEditable: true }), true);
  assert.equal(esDeOtroLugarParaPegar({ isContentEditable: false }), false);
  assert.equal(esDeOtroLugarParaPegar({ tagName: "TEXTAREA" }), false);
  assert.equal(esDeOtroLugarParaPegar(null), false);
});

test("UNA CAPTURA LLEVA LA FECHA Y LA HORA; un archivo copiado conserva su nombre", () => {
  assert.equal(nombreDeLoPegado({ name: "image.png", type: "image/png" }, AHORA), "captura-2026-12-03-15h04.png");
  assert.equal(nombreDeLoPegado({ name: "", type: "image/jpeg" }, AHORA), "captura-2026-12-03-15h04.jpg");
  assert.equal(nombreDeLoPegado({ name: "Pasted Graphic 2.png", type: "image/png" }, AHORA), "captura-2026-12-03-15h04.png");
  assert.equal(nombreDeLoPegado({ name: "", type: "application/pdf" }, AHORA), "captura-2026-12-03-15h04.pdf");
  assert.equal(nombreDeLoPegado({ name: "Proforma 221 pintura.pdf", type: "application/pdf" }, AHORA), "Proforma 221 pintura.pdf");
  // Una foto con nombre propio no es una captura sin nombre.
  assert.equal(nombreDeLoPegado({ name: "IMG_2041.jpeg", type: "image/jpeg" }, AHORA), "IMG_2041.jpeg");
});

test("al ponerle nombre no cambia el contenido ni el tipo", async () => {
  const captura = new File(["contenido"], "image.png", { type: "image/png" });
  const lista = conNombre(captura, AHORA);
  assert.equal(lista.name, "captura-2026-12-03-15h04.png");
  assert.equal(lista.type, "image/png");
  assert.equal(await lista.text(), "contenido");
  const propio = new File(["x"], "proforma.pdf", { type: "application/pdf" });
  assert.equal(conNombre(propio, AHORA), propio);
});

test("EL BOTÓN «PEGAR» (iPad y teléfono): pide lo copiado y devuelve la captura", async () => {
  const portapapeles = { read: async () => [{ types: ["text/plain"], getType: async () => new Blob(["hola"]) },
    { types: ["text/html", "image/png"], getType: async t => new Blob(["dibujo"], { type: t }) }] };
  const r = await archivoDelPortapapeles(portapapeles, AHORA);
  assert.equal(r.error, undefined);
  assert.equal(r.archivo.name, "captura-2026-12-03-15h04.png");
  assert.equal(r.archivo.type, "image/png");
  assert.equal(await r.archivo.text(), "dibujo");
  assert.equal(tipoQueSirve(["image/png", "application/pdf"]), "application/pdf");
  assert.equal(tipoQueSirve(["text/plain"]), null);
});

test("si no hay nada copiado que sirva, o el navegador no deja, lo dice y no sube nada", async () => {
  assert.deepEqual(await archivoDelPortapapeles({ read: async () => [{ types: ["text/plain"], getType: async () => new Blob(["x"]) }] }), { error: NADA_QUE_PEGAR });
  assert.deepEqual(await archivoDelPortapapeles({ read: async () => [] }), { error: NADA_QUE_PEGAR });
  assert.deepEqual(await archivoDelPortapapeles({ read: async () => { throw new Error("NotAllowedError"); } }), { error: NO_SE_PUDO_LEER_LO_COPIADO });
  assert.deepEqual(await archivoDelPortapapeles(null), { error: NO_SE_PUDO_LEER_LO_COPIADO });
  assert.deepEqual(await archivoDelPortapapeles({}), { error: NO_SE_PUDO_LEER_LO_COPIADO });
  for (const m of [NADA_QUE_PEGAR, NO_SE_PUDO_LEER_LO_COPIADO]) assert.match(m, /«Pegar»/);
});

test("EN LA VENTANA: lo pegado, lo del botón y lo elegido entran por el mismo lugar", () => {
  // El selector de archivos, Cmd+V y «Pegar» llaman a la misma función.
  assert.match(modal, /onChange=\{ev => \{ const archivo = ev\.target\.files\?\.\[0\]; ev\.target\.value = ""; recibirCotizacion\(archivo\); \}\}/);
  assert.match(modal, /recibir\(conNombre\(archivo\)\);/);
  assert.match(modal, /recibirCotizacion\(r\.archivo\);/);
  assert.equal(modal.split("async function recibirCotizacion(archivo, opciones = {})").length - 1, 1);
  // De a una: dos pegados seguidos no crean el pedido dos veces.
  assert.match(modal, /if \(recibiendo\.current\) \{ setAvisoPapel\(/);
  assert.match(modal, /try \{ await subirLaQueLlego\(archivo, opciones\); \} finally \{ recibiendo\.current = false; \}/);
  // «Subir la factura» entra por el mismo lugar, con su marca (Hernán, 8/12/2026).
  assert.match(modal, /recibirCotizacion\(archivo, \{ esFactura: true \}\)/);
  // Sin proyecto o sin descripción sigue quedando en espera, a la vista.
  const recibir = modal.slice(modal.indexOf("async function recibirCotizacion(archivo, opciones = {})"), modal.indexOf("async function subirLaQueLlego(archivo, opciones = {})"));
  assert.match(recibir, /setEnEspera\(l => \[\.\.\.l, archivo\]\)/);
  // Y una devuelta sigue volviendo sola al visto, también si la cotización se pegó.
  const subir = modal.slice(modal.indexOf("async function subirLaQueLlego(archivo, opciones = {})"), modal.indexOf("async function pegarCotizacion()"));
  assert.match(subir, /vuelveSolaAlSubir\(\{ solicitud: sol \}\)/);
});

test("CMD+V SOLO MIENTRAS EL PEDIDO SE ARMA O ESPERA EL VISTO: al comprar o pagar, lo que se sube es otro papel", () => {
  assert.match(modal, /const seEscuchaElPegado = puedeSubirPapeles && \["borrador", "requiere_info", "pendiente_aprobacion"\]\.includes\(estado\);/);
  const escucha = modal.slice(modal.indexOf("const pegar = ev => {"), modal.indexOf('window.addEventListener("paste", pegar);'));
  // No se pisa lo que ya tomó otro (los anexos), ni el texto de un campo.
  assert.match(escucha, /if \(!escucha \|\| ev\.defaultPrevented\) return;/);
  assert.match(escucha, /if \(esDeOtroLugarParaPegar\(ev\.target\) \|\| esTextoParaElCampo\(ev\.clipboardData, ev\.target\)\) return;/);
  // Si lo pegado no trae archivo, no se frena el pegado de nadie.
  assert.ok(escucha.indexOf("if (!archivo) return;") < escucha.indexOf("ev.preventDefault();"));
  assert.match(modal, /return \(\) => window\.removeEventListener\("paste", pegar\);/);
});

test("el botón «Pegar» está al lado de «Subir», para quien puede subir papeles", () => {
  const zona = modal.slice(modal.indexOf('className="subir-o-pegar-cotizacion"'), modal.indexOf("<input ref={proformaRef}"));
  assert.match(zona, /Subir otra cotización/);
  assert.match(zona, /<button className="pegar-cotizacion" onClick=\{pegarCotizacion\} disabled=\{subiendo\}/);
  assert.match(zona, /<ClipboardPaste size=\{13\} \/> Pegar/);
  assert.match(modal, /\{puedeSubirPapeles && \(\s+<div className="subir-o-pegar-cotizacion"/);
  // Y dice cómo, según se escuche o no el Cmd+V.
  assert.match(zona, /con Cmd\+V en cualquier parte de esta ventana, o con «Pegar»/);
});
