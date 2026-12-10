import { test } from "node:test";
import assert from "node:assert/strict";

// La base no se toca acá: se prueba lo que decide con qué nombre y con qué tipo
// se le entrega al lector un archivo que ya estaba guardado en Compras. De eso
// depende que un PDF se lea como PDF y una foto como foto.
const fuente = await import("node:fs").then(fs => fs.readFileSync(
  new URL("../src/modules/controlObra/cotizacionesDeCompras.js", import.meta.url), "utf8"));
// Desde un módulo «data:» no se resuelven rutas relativas: la de los códigos
// (ODC6) se le pasa entera.
const sinBase = fuente.replace(/^import \{ supabase \} from "..\/..\/lib\/supabase";\n/, "const supabase = null;\n")
  .replace('"../../lib/trazabilidad.js"', JSON.stringify(new URL("../src/lib/trazabilidad.js", import.meta.url).href));
const { nombreDelArchivo, tipoDelArchivo, renglonesQueSeTraen } = await import(
  "data:text/javascript;base64," + Buffer.from(sinBase).toString("base64"));

test("el archivo se entrega con el nombre que le pusieron al subirlo", () => {
  assert.equal(nombreDelArchivo({ nombre: "Proforma kywi aeropuerto 01.pdf", storage_path: "compra-10/1-Proforma.pdf" }),
    "Proforma kywi aeropuerto 01.pdf");
  assert.equal(nombreDelArchivo({ nombre: "cotización pasajes.png", storage_path: "compra-15/2-x.png" }), "cotización pasajes.png");
});

test("si el nombre no trae extensión, se toma la de donde está guardado", () => {
  // Las fotos sacadas desde el teléfono llegan con un nombre que es un código.
  assert.equal(nombreDelArchivo({ nombre: "a23ee908-00ed-4ab7-82be-650e752d17", storage_path: "compra-22/17-a23ee908.jpg" }),
    "a23ee908-00ed-4ab7-82be-650e752d17.jpg");
  // Un punto en el medio del nombre no es una extensión.
  assert.equal(nombreDelArchivo({ nombre: "FACT MELBA BURGOS 192 HCARQ SA  07.10", storage_path: "compra-8/3-FACT.pdf" }),
    "FACT MELBA BURGOS 192 HCARQ SA  07.10.pdf");
  assert.equal(nombreDelArchivo({ nombre: "", storage_path: "compra-1/9-x.pdf" }), "cotizacion.pdf");
  assert.equal(nombreDelArchivo({ nombre: "sin nada", storage_path: "compra-1/9-x" }), "sin nada");
});

test("el tipo es el que guardó el almacenamiento, y si no dice nada, el de la extensión", () => {
  assert.equal(tipoDelArchivo("proforma.pdf", "application/pdf"), "application/pdf");
  assert.equal(tipoDelArchivo("proforma.pdf", ""), "application/pdf");
  assert.equal(tipoDelArchivo("foto.JPG", "application/octet-stream"), "image/jpeg");
  assert.equal(tipoDelArchivo("presupuesto.xlsx", ""), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  assert.equal(tipoDelArchivo("raro.zzz", ""), "");
  assert.equal(tipoDelArchivo("foto.png", "image/webp"), "image/webp", "si el almacenamiento lo sabe, manda");
});

// LO QUE PASA DE UNA ORDEN DE COMPRA A UNA ORDEN DE CAMBIO (10/12/2026).
// Nombres y números inventados.

test("si nadie decidió por renglón, pasan todos los renglones, sin IVA como en la orden de compra", () => {
  const r = renglonesQueSeTraen([
    { descripcion: "Dintel de hormigón", cantidad: 4, unidad: "u", unitario: 25, monto: 100, aprobado: null },
    { descripcion: "Caja de revisión", cantidad: 2, unidad: "u", unitario: 40, monto: 80, aprobado: null },
  ]);
  assert.equal(r.fuera, 0);
  assert.deepEqual(r.items, [
    { descripcion: "Dintel de hormigón", cantidad: 4, unidad: "u", monto: 100 },
    { descripcion: "Caja de revisión", cantidad: 2, unidad: "u", monto: 80 },
  ]);
});

test("si quien dio el visto aprobó por renglón, pasan solo los aprobados y se cuenta cuántos quedaron afuera", () => {
  const r = renglonesQueSeTraen([
    { descripcion: "Dintel de hormigón", cantidad: 4, monto: 100, aprobado: true },
    { descripcion: "Caja de revisión", cantidad: 2, monto: 80, aprobado: false },
    { descripcion: "Tapa metálica", cantidad: 1, monto: 30, aprobado: false },
  ]);
  assert.deepEqual(r.items.map(x => x.descripcion), ["Dintel de hormigón"]);
  assert.equal(r.fuera, 2);
});

test("si no se aprobó ninguno, no pasa nada y se sabe por qué", () => {
  const r = renglonesQueSeTraen([{ descripcion: "Caja de revisión", cantidad: 2, monto: 80, aprobado: false }]);
  assert.deepEqual(r.items, []);
  assert.equal(r.fuera, 1);
  assert.deepEqual(renglonesQueSeTraen([]), { items: [], fuera: 0 });
});

test("la lista para la orden de cambio no ofrece las órdenes de compra anuladas y dice su código", () => {
  assert.match(fuente, /filter\(c => c\.estado !== "anulada"\)/);
  assert.match(fuente, /codigo: codigoODC\(c\.pedidoId\)/);
});

test("si el archivo de la cotización no está, se dice en castellano y qué hacer", () => {
  assert.match(fuente, /not found\|no such\|404/);
  assert.match(fuente, /no está guardado en FOREMAN: subilo a mano/);
});
