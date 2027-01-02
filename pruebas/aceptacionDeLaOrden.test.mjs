// La aceptación del cliente, guardada con la orden de cambio (migración 249).
// Hernán, 02/01/2027: «Una vez aprobada la cotización simple, se puede en la
// orden adjuntar la aceptación formal por correo o cualquier medio… como anexo».
// Todos los datos son inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const A = await import("../src/modules/controlObra/aceptacionDeLaOrden.js");
const leer = ruta => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");

test("cualquier archivo sirve —el correo, una captura, el papel firmado— mientras no esté vacío ni pese de más", () => {
  assert.equal(A.porQueNoSeGuarda({ name: "Re - cotizacion aprobada.eml", size: 40000 }), "");
  assert.equal(A.porQueNoSeGuarda({ name: "captura.png", size: 1 }), "");
  assert.equal(A.porQueNoSeGuarda({ name: "firmado.pdf", size: A.TOPE_DE_LA_ACEPTACION }), "");
  assert.match(A.porQueNoSeGuarda({ name: "firmado.pdf", size: A.TOPE_DE_LA_ACEPTACION + 1 }), /«firmado\.pdf» pesa 20,0 MB: el tope es 20,0 MB/);
  assert.match(A.porQueNoSeGuarda({ name: "vacio.eml", size: 0 }), /«vacio\.eml» está vacío/);
  assert.match(A.porQueNoSeGuarda(null), /No llegó/);
});

test("se guarda en la carpeta de su orden, aparte de los soportes gráficos, con un nombre que el depósito acepta", () => {
  assert.equal(A.rutaDeLaAceptacion({ id: 12 }, { name: "Re: Cotización aprobada (señor).eml" }, 1700000000000),
    "orden-12/aceptacion/1700000000000-Re__Cotizacion_aprobada__senor_.eml");
  assert.equal(A.rutaDeLaAceptacion({ id: 12 }, {}, 1700000000000), "orden-12/aceptacion/1700000000000-aceptacion");
  // Los soportes van en «orden-12/<fecha>-…»: no se mezclan.
  assert.match(leer("src/modules/controlObra/ordenesDeCambio.js"), /`orden-\$\{[^}]+\}\/\$\{Date\.now\(\)\}-/);
  assert.equal(A.esImagen({ nombre: "captura.PNG" }), true);
  assert.equal(A.esImagen({ nombre: "correo.eml" }), false);
  assert.equal(A.esImagen({ nombre: "firmado.pdf" }), false);
});

test("la pieza: está en la tarjeta de la orden en cualquier estado, no pregunta con ventanas y muestra la captura entera", () => {
  const panel = leer("src/modules/controlObra/PanelOrdenesCambio.jsx");
  // Con `puedeEditar` y no con `editable`: hace falta justo cuando la orden ya no es un borrador.
  assert.match(panel, /<AceptacionDelCliente orden=\{o\} puedeEditar=\{puedeEditar\} currentUser=\{currentUser\} \/>/);
  const pieza = leer("src/modules/controlObra/AceptacionDelCliente.jsx");
  assert.ok(!/window\.confirm|[^.]confirm\(|alert\(|window\.prompt/.test(pieza));
  assert.match(pieza, /objectFit: "contain"/);
  assert.ok(!/objectFit: "cover"/.test(pieza));
  assert.match(pieza, /queda con la orden, no sale en el PDF/);
  assert.match(pieza, /<Boton tono="mal" chico onClick=\{\(\) => quitar\(a\)\}>Sí, quitar<\/Boton>/);
  // Sin la 249 la tarjeta sigue igual: solo se le avisa a quien puede armarlas.
  assert.match(pieza, /if \(sinTabla\) return puedeEditar \? <div [^>]*>\{SIN_249\}<\/div> : null;/);
});

test("no sale en el PDF ni en el correo de la orden, y se va con ella si se borra", () => {
  for (const archivo of ["src/modules/controlObra/pdfOrdenCambio.js", "api/_aviso-orden-cambio.js"]) {
    let texto = "";
    try { texto = leer(archivo); } catch { continue; }
    assert.ok(!/orden_cambio_aceptaciones|aceptacionDeLaOrden/.test(texto), archivo);
  }
  const ordenes = leer("src/modules/controlObra/ordenesDeCambio.js");
  // Las rutas se anotan antes de borrar la orden, y los archivos se quitan recién si se borró.
  const pasos = ["const aceptaciones = await rutasDeAceptaciones(id);", 'await supabase.from("ordenes_cambio").delete().eq("id", id);', "if (error) return error.message;",
    'if (aceptaciones.length) await supabase.storage.from("task-files").remove(aceptaciones);'].map(x => ordenes.indexOf(x));
  assert.ok(pasos.every(i => i > 0) && pasos.every((i, k) => k === 0 || i > pasos[k - 1]), String(pasos));
  const enLaBase = leer("src/modules/controlObra/aceptacionDeLaOrdenEnLaBase.js");
  assert.ok(!/select\("\*"\)|select\(\)/.test(enLaBase));
  assert.match(enLaBase, /if \(e2\) \{ await deposito\.remove\(\[ruta\]\);/);
});
