// EL PROVEEDOR DEL CONTRATO, EN LIQUIDACIONES (Hernán, 29/12/2026).
//
// 1. «El proveedor sale automático del listado de proveedores; si le borro y
//    quiero ingresar uno nuevo ya no lo busca»: el casillero busca siempre, y
//    al cambiar de proveedor el RUC viene con el nuevo.
// 2. «Que sea también por actividad o material… cuando no recordamos el
//    nombre»: se busca en lo que se le compró a cada uno.
//
// Todos los nombres y números son inventados.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { alCambiarDeProveedor, dichoDelCambioDeProveedor } from "../src/modules/liquidaciones/reglas.js";

const leer = ruta => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");

// Las reglas del listado importan la conexión: acá se cargan sin ella.
const fuente = leer("src/lib/proveedores.js").replace(/^import .*$/m, "const supabase = null;");
const lib = await import(`data:text/javascript;base64,${Buffer.from(fuente).toString("base64")}`);
const { porLoQueHacen, filasDeLoComprado, esElMismo, nucleo } = lib;

const LISTA = [
  { id: 1, nombre: "PINTURAS DEL VALLE", ruc: "1790000000001", especialidad: null },
  { id: 2, nombre: "Maestro Inventado Uno", ruc: null, especialidad: null },
  { id: 3, nombre: "CERÁMICAS ANDINAS S.A.", ruc: "1790000000002", especialidad: "porcelanato y piedra" },
];
const COMPRAS = filasDeLoComprado([
  { nombre: "Pinturas del Valle", ruc: "1790000000001", texto: "Pintura de caucho interior blanca, 20 canecas" },
  { nombre: "PINTURAS DEL VALLE S.A.", ruc: "1790000000001", texto: "Pintura esmalte para puertas" },
  { nombre: "Maestro Inventado Uno", texto: "Mano de obra de pintura de fachada" },
  { nombre: "Vidriería Inventada", ruc: "1790000000003", texto: "Vidrio templado de 10 mm para mampara de baño principal y pasamanos de la escalera" },
  { nombre: "Cerámicas Andinas", ruc: "1790000000002", texto: "Porcelanato 60x60 gris" },
  { nombre: "", texto: "Sin proveedor: no cuenta" },
  { nombre: "Sin texto", texto: "" },
]);

test("por lo que hace: «pintura» encuentra a los que la vendieron, una vez cada uno y primero el que más", () => {
  const r = porLoQueHacen("pintura", COMPRAS, LISTA);
  assert.deepEqual(r.map(p => [p.nombre, p.veces]), [["PINTURAS DEL VALLE", 2], ["Maestro Inventado Uno", 1]]);
  assert.equal(r[0].id, 1, "es el del listado, con su nombre y su RUC de siempre");
  assert.equal(r[0].ruc, "1790000000001");
  assert.match(r[0].por, /Pintura de caucho/);
});

test("por lo que hace: no importan las tildes ni las mayúsculas, y todas las palabras van en el mismo papel", () => {
  assert.equal(porLoQueHacen("PORCELÁNATO", COMPRAS, LISTA)[0].nombre, "CERÁMICAS ANDINAS S.A.");
  assert.deepEqual(porLoQueHacen("pintura fachada", COMPRAS, LISTA).map(p => p.nombre), ["Maestro Inventado Uno"]);
  assert.deepEqual(porLoQueHacen("pintura porcelanato", COMPRAS, LISTA), []);
});

test("por lo que hace: uno que no está en el listado sale igual, con el RUC de su papel", () => {
  const [v] = porLoQueHacen("vidrio", COMPRAS, LISTA);
  assert.equal(v.nombre, "Vidriería Inventada");
  assert.equal(v.ruc, "1790000000003");
  assert.ok(String(v.id).startsWith("c:"), "no se confunde con un id del listado");
  assert.ok(v.por.length <= 75 && /Vidrio templado/.test(v.por), "la frase se muestra corta");
});

test("por lo que hace: con menos de tres letras no busca, y la especialidad del listado también cuenta", () => {
  assert.deepEqual(porLoQueHacen("pi", COMPRAS, LISTA), []);
  assert.deepEqual(porLoQueHacen("", COMPRAS, LISTA), []);
  assert.deepEqual(porLoQueHacen("piedra", COMPRAS, LISTA).map(p => p.id), [3]);
});

test("por lo que hace: nunca sale un monto", () => {
  const fuenteLib = leer("src/lib/proveedores.js");
  const lectura = fuenteLib.slice(fuenteLib.indexOf("export async function loQueSeLesCompro"), fuenteLib.indexOf("export function filasDeLoComprado"));
  assert.doesNotMatch(lectura, /monto|total|valor|precio/i, "no se leen columnas de plata");
  assert.match(lectura, /\.limit\(TOPE_POR_TABLA\)/);
});

test("cambiar de proveedor: elegido del listado, viene su RUC y es otro", () => {
  const r = alCambiarDeProveedor({ nombre: "PINTURAS DEL VALLE", antes: { nombre: "Maestro Inventado Uno", ruc: "1700000000001" }, enLista: LISTA[0], esElMismo });
  assert.deepEqual(r, { nombre: "PINTURAS DEL VALLE", ruc: "1790000000001", otro: true, rucBorrado: false });
});

test("cambiar de proveedor: otro que no trae RUC no se queda con el del anterior", () => {
  const r = alCambiarDeProveedor({ nombre: "Maestro Inventado Uno", antes: { nombre: "PINTURAS DEL VALLE", ruc: "1790000000001" }, enLista: LISTA[1], esElMismo });
  assert.deepEqual(r, { nombre: "Maestro Inventado Uno", ruc: null, otro: true, rucBorrado: true });
  const nuevo = alCambiarDeProveedor({ nombre: "Carpintero Inventado", antes: { nombre: "PINTURAS DEL VALLE", ruc: "1790000000001" }, esElMismo });
  assert.equal(nuevo.ruc, null);
  assert.equal(nuevo.rucBorrado, true);
});

test("cambiar de proveedor: corregirle el nombre al mismo conserva su RUC y no avisa nada", () => {
  const r = alCambiarDeProveedor({ nombre: "Pinturas del Valle S.A.", antes: { nombre: "PINTURAS DEL VALE", ruc: "1790000000001" }, enLista: LISTA[0], esElMismo });
  assert.equal(r.otro, false);
  assert.equal(r.ruc, "1790000000001");
  const sinLista = alCambiarDeProveedor({ nombre: "Maestro Inventado Uno Construcciones", antes: { nombre: "Maestro Inventado Uno", ruc: "1700000000001" }, esElMismo });
  assert.deepEqual([sinLista.otro, sinLista.ruc, sinLista.rucBorrado], [false, "1700000000001", false]);
  assert.equal(dichoDelCambioDeProveedor(r), "");
});

test("cambiar de proveedor: el RUC manda sobre el nombre parecido, y el elegido de las sugerencias trae el suyo", () => {
  const otroRuc = alCambiarDeProveedor({ nombre: "Pinturas del Valle Norte", antes: { nombre: "Pinturas del Valle", ruc: "1790000000001" }, elegidoRuc: "1790000000009", esElMismo });
  assert.deepEqual([otroRuc.otro, otroRuc.ruc], [true, "1790000000009"]);
  const sinRucAntes = alCambiarDeProveedor({ nombre: "Vidriería Inventada", antes: { nombre: "Maestro Inventado Uno", ruc: null }, elegidoRuc: "1790000000003", esElMismo });
  assert.deepEqual(sinRucAntes, { nombre: "Vidriería Inventada", ruc: "1790000000003", otro: true, rucBorrado: false });
});

test("cambiar de proveedor: se dice qué pasó con el RUC y con los pagos", () => {
  assert.equal(dichoDelCambioDeProveedor({ otro: true, ruc: null, rucBorrado: true, trajo: 2, quedaban: 3 }),
    "Cambiaste el proveedor del contrato. Borré el RUC del anterior: si sabés el de este, escribilo. Traje 2 pagos que ya se le hicieron en el proyecto. "
    + "Abajo, en «Anticipos entregados», siguen 3 pagos que estaban de antes: los que no sean de este contrato, quitalos.");
  assert.equal(dichoDelCambioDeProveedor({ otro: true, ruc: "1790000000001", trajo: 1, quedaban: 1 }),
    "Cambiaste el proveedor del contrato. Traje un pago que ya se le hizo en el proyecto. Abajo, en «Anticipos entregados», sigue un pago que estaba de antes: si no es de este contrato, quitalo.");
  assert.equal(dichoDelCambioDeProveedor({ otro: true, ruc: "1790000000001" }), "Cambiaste el proveedor del contrato.");
});

test("la ficha del contrato: un solo casillero que busca siempre, antes y después de crearlo", () => {
  const ficha = leer("src/modules/liquidaciones/FichaContrato.jsx");
  assert.equal((ficha.match(/<CampoProveedor /g) || []).length, 1);
  assert.doesNotMatch(ficha, /<CampoTexto valor=\{k\.proveedor_nombre\}/, "ya no pasa a ser un casillero de texto que no busca");
  assert.match(ficha, /valor=\{existe \? \(escrito \?\? k\.proveedor_nombre\) : borrador\.proveedor_nombre\}/);
  assert.match(ficha, /porLoQueHace/);
  assert.match(ficha, /if \(existe\) cambiarProveedor\(v, info\)/);
  // Vacío no se guarda, y los pagos de antes no se quitan solos.
  assert.match(ficha, /El proveedor no puede quedar vacío: sigue el que estaba\./);
  assert.doesNotMatch(ficha.slice(ficha.indexOf("const cambiarProveedor"), ficha.indexOf("const agregarTitulo")), /quitarAnticipo|anticipo_quitar/);
  const datos = leer("src/modules/liquidaciones/datos.js");
  const cambio = datos.slice(datos.indexOf("export async function cambiarProveedor"), datos.indexOf("/** Solo un contrato sin planillas"));
  assert.match(cambio, /proveedor_nombre: limpio, proveedor_ruc: ruc, proveedor_id/);
});

test("el casillero del proveedor: lo que se le compró sale aparte, y solo donde se pide", () => {
  const campo = leer("src/components/CampoProveedor.jsx");
  assert.match(campo, /porLoQueHace = false/, "en las demás pantallas sigue igual");
  assert.match(campo, /POR LO QUE SE LE COMPRÓ/);
  assert.match(campo, /porLoQueHace && !compras\) loQueSeLesCompro\(\)/, "se lee recién al entrar al casillero");
  for (const otra of ["src/modules/compras/ModalSolicitud.jsx", "src/modules/controlObra/ModalFactura.jsx", "src/modules/ModuloCajaChica.jsx", "src/modules/compras/EscribirProveedor.jsx"]) {
    assert.doesNotMatch(leer(otra), /porLoQueHace/, otra);
  }
  assert.equal(nucleo("Ferretería Inventada S.A."), "inventada");
});

// Una palabra para buscar no es un proveedor: si se guardara al salir de la
// casilla, el contrato cambiaría de proveedor y el listado se llenaría de
// palabras sueltas.
test("una búsqueda no es un nombre: «vidrio» sin elegir a nadie no se guarda como proveedor", () => {
  const { esUnaBusqueda } = lib;
  assert.equal(esUnaBusqueda("vidrio", COMPRAS, LISTA), true, "no es el nombre de nadie y sí algo que se compró");
  assert.equal(esUnaBusqueda("porcelanato", COMPRAS, LISTA), true, "la especialidad del listado también cuenta");
  // Parte del nombre de uno del listado: es un nombre a medio escribir, como siempre.
  assert.equal(esUnaBusqueda("pinturas del", COMPRAS, LISTA), false);
  assert.equal(esUnaBusqueda("Maestro Inventado Uno", COMPRAS, LISTA), false);
  // Un proveedor nuevo de verdad: no se parece a nadie ni se le compró nada.
  assert.equal(esUnaBusqueda("Constructora Zeta", COMPRAS, LISTA), false);
  // Sin haber leído las compras no se puede saber: no frena nada.
  assert.equal(esUnaBusqueda("vidrio", null, LISTA), false);
  assert.equal(esUnaBusqueda("vi", COMPRAS, LISTA), false);
  assert.equal(esUnaBusqueda("", COMPRAS, LISTA), false);
});

test("una búsqueda sin elegir: la casilla lo avisa, la ficha no cambia ni crea nada, y hay salida para un proveedor nuevo", async () => {
  const { dichoDeLaBusquedaSinElegir } = await import("../src/modules/liquidaciones/reglas.js");
  assert.equal(dichoDeLaBusquedaSinElegir(" pintura ", true),
    "Con «pintura» buscaste por lo que se le compra, y no elegiste a nadie: sigue el proveedor que estaba. "
    + "Elegí uno de la lista; si es un proveedor nuevo que se llama así, tocá la última opción de la lista.");
  assert.match(dichoDeLaBusquedaSinElegir("pintura", false), /el contrato todavía no tiene proveedor\./);
  const casilla = readFileSync(new URL("../src/components/CampoProveedor.jsx", import.meta.url), "utf8");
  assert.match(casilla, /const busqueda = porLoQueHace && !elegido && esUnaBusqueda\(valor, compras, lista\);/);
  assert.match(casilla, /onSalir\?\.\(valor, \{ esBusqueda: busqueda \}\);\s+if \(busqueda \|\| !registrar/);
  assert.match(casilla, /Ninguno de estos: «\{String\(valor \|\| ""\)\.trim\(\)\}» es un proveedor nuevo/);
  assert.match(casilla, /onSalir\?\.\(valor, \{ nuevo: true \}\);/);
  const ficha = readFileSync(new URL("../src/modules/liquidaciones/FichaContrato.jsx", import.meta.url), "utf8");
  assert.match(ficha, /if \(info\?\.esBusqueda\) \{ setEscrito\(null\); setAviso\(dichoDeLaBusquedaSinElegir\(nuevo, true\)\); return; \}/);
  assert.match(ficha, /else if \(info\?\.esBusqueda\) setAviso\(dichoDeLaBusquedaSinElegir\(v, false\)\);\s+else if \(String\(v \|\| ""\)\.trim\(\)\) guardar/);
});

