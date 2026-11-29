import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { escalaPara, ANCHO_DE_HOJA, TOPE_DE_HOJAS } from "../src/lib/hojasDePdf.js";

// LAS HOJAS DE UN PDF, COMO IMÁGENES (Hernán, 28/11/2026, en el iPad: «debo
// poder ver la factura al momento de reasignar... no me deja en ningún lado»).

const codigoDe = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");

test("una hoja se dibuja nítida sin pasarse: A4 a 1400 px, y con tope", () => {
  // Una hoja A4 mide 595 puntos de ancho.
  assert.equal(Math.round(escalaPara(595) * 595), ANCHO_DE_HOJA);
  // Un tiquete angosto no se agranda más de 3 veces; un plano enorme no baja de la mitad.
  assert.equal(escalaPara(200), 3);
  assert.equal(escalaPara(10000), 0.5);
  assert.equal(escalaPara(0), 1);
  assert.equal(TOPE_DE_HOJAS, 12);
});

test("la ficha de la factura muestra el PDF dibujado, no el visor del navegador", () => {
  const ficha = codigoDe("../src/modules/controlObra/ModalFactura.jsx");
  assert.match(ficha, /papel\.tipo === "pdf" \? \(\s+(\/\/.*\s+)*<HojasDelPdf url=\{papel\.url\} alto=\{460\}/);
  assert.doesNotMatch(ficha, /<iframe src=\{papel\.url\}/);
  // La foto sigue viéndose como foto.
  assert.match(ficha, /papel\.tipo === "imagen" \? \(\s+<img src=\{papel\.url\}/);
});

test("el lector de PDF se trae recién cuando hace falta, y suelta cada lienzo", () => {
  const lib = codigoDe("../src/lib/hojasDePdf.js");
  assert.match(lib, /await import\("pdfjs-dist\/legacy\/build\/pdf"\)/);
  assert.match(lib, /lienzo\.width = 0; lienzo\.height = 0;/);
  assert.match(lib, /await doc\.destroy\(\)/);
});
