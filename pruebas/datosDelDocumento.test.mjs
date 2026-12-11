import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { datosDelDocumento, listaDeRubros } from "../src/modules/compras/datosDelDocumento.js";
import { renglonesLeidos, desdeLosRenglones, repartosParaElControl } from "../src/modules/compras/repartoDeLaCompra.js";

// Rubros inventados de una obra inventada.
const rubros = [
  { id: 301, capitulo: "Carpintería", numero: "8.1", descripcion: "Muebles de cocina" },
  { id: 302, capitulo: "Carpintería", numero: "8.2", descripcion: "Closets" },
  { id: 303, capitulo: "Puertas", numero: "9.1", descripcion: "Puertas interiores" },
];

// Una factura itemizada como la devolvería NOVA.
const leida = {
  clase: "factura", proveedor: "  Carpintería Inventada  ", ruc: "1790000000001", numero: "001-001-000000123",
  fecha: "2026-12-10", subtotal: 815, iva: 122.25, total: 937.25, detalle: "muebles y puertas",
  items: [
    { descripcion: "Mueble alto de cocina", cantidad: 1, unidad: "u", unitario: 400, monto: 400, rubro_id: 301 },
    { descripcion: "Closet dormitorio", cantidad: 1, unidad: "u", unitario: 250, monto: 250, rubro_id: "302" },
    { descripcion: "Puerta MDF", cantidad: 2, unidad: "u", unitario: 50, monto: 100, rubro_id: 303 },
    { descripcion: "Transporte", cantidad: 0, unidad: "", unitario: 0, monto: 65, rubro_id: 999 },
    { descripcion: "   ", monto: 0 },
  ],
};

test("«leer los ítems»: NOVA devuelve cada renglón con el rubro que propone", () => {
  const d = datosDelDocumento(leida, rubros);
  assert.equal(d.proveedor, "Carpintería Inventada");
  assert.equal(d.items.length, 4);
  assert.deepEqual(d.items.map(x => x.monto), [400, 250, 100, 65]);
  assert.deepEqual(d.items.map(x => x.unitario), [400, 250, 50, 0]);
  // El rubro llega como número; uno que no está en la obra no se queda.
  assert.deepEqual(d.items.map(x => x.rubro_id), [301, 302, 303, null]);
});

test("sin la lista de rubros, ningún renglón trae rubro: nada se adivina", () => {
  const d = datosDelDocumento(leida);
  assert.deepEqual(d.items.map(x => x.rubro_id), [null, null, null, null]);
});

test("un documento sin renglones no inventa ninguno", () => {
  assert.deepEqual(datosDelDocumento({ clase: "factura", total: 100 }, rubros).items, []);
  assert.deepEqual(datosDelDocumento({ items: "no es una lista" }, rubros).items, []);
});

test("a NOVA se le pasa cada rubro con su número, su capítulo y su nombre", () => {
  const l = listaDeRubros(rubros);
  assert.match(l, /301:Carpintería · 8\.1 · Muebles de cocina/);
  assert.match(l, /303:Puertas · 9\.1 · Puertas interiores/);
  assert.equal(listaDeRubros([]), "");
});

test("cada renglón va a su rubro, y lo que queda sin rubro va al destino de la orden", () => {
  const d = datosDelDocumento(leida, rubros);
  const renglones = renglonesLeidos(d);
  assert.deepEqual(renglones.map(x => x.obra_rubro_id), [301, 302, 303, null]);
  // Sin IVA suman 815: la factura entra por eso y el reparto queda exacto.
  const reparto = desdeLosRenglones(renglones, 815, rubros);
  const { repartos } = repartosParaElControl(reparto, 815, { obra_rubro_id: 302 });
  const porRubro = {};
  for (const x of repartos) porRubro[x.obra_rubro_id] = Math.round(((porRubro[x.obra_rubro_id] || 0) + x.monto) * 100) / 100;
  // El transporte (65) va al destino de la orden: el rubro 302.
  assert.deepEqual(porRubro, { 301: 400, 302: 315, 303: 100 });
});

test("a NOVA se le piden los renglones y el rubro de cada uno, con la lista de la obra", () => {
  const lector = readFileSync(new URL("../src/modules/compras/leerProforma.js", import.meta.url), "utf8");
  assert.match(lector, /export async function leerDocumentoDeCompra\(archivo, \{ rubros = \[\] \} = \{\}\)/);
  assert.match(lector, /"items":\[\{"descripcion":"","cantidad":0,"unidad":"","unitario":0,"monto":0,"rubro_id":null\}\]/);
  assert.match(lector, /\$\{listaDeRubros\(rubros\)\}`/);
  assert.match(lector, /return datosDelDocumento\(JSON\.parse\(txt\.match\(\/\\\{\[\\s\\S\]\*\\\}\/\)\?\.\[0\] \|\| txt\), rubros\);/);
  const ventana = readFileSync(new URL("../src/modules/compras/ModalSolicitud.jsx", import.meta.url), "utf8");
  // Las dos lecturas de la orden le pasan los rubros: al comprar y cuando llega la factura.
  assert.equal((ventana.match(/leerDocumentoDeCompra\(archivo, \{ rubros \}\)/g) || []).length, 2);
});
