import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { estructura } from "../src/modules/presupuestos/estructura.js";

// Lo que esta función no copia, para el documento no existe: el PDF se arma
// con lo que sale de acá y nada más. Se le escaparon la etapa y la nota, y el
// resultado fue un documento que anunciaba las etapas con la columna en blanco.

const capitulos = [{ nombre: "OBRA GRIS", orden: 1 }];
const items = [
  { capitulo: "OBRA GRIS", orden: 1, descripcion: "Replanteo", unidad: "m2", cantidad: 10, precio_unitario: 2, total: 20, etapa: "ETAPA 1" },
  { capitulo: "OBRA GRIS", orden: 2, descripcion: "Mampostería", unidad: "m2", cantidad: 5, precio_unitario: 10, total: 50, etapa: "ETAPA 2", nota: "falta la cotización" },
];

test("la etapa de cada rubro llega al documento", () => {
  const caps = estructura({ capitulos, items });
  assert.deepEqual(caps[0].rubros.map(r => r.etapa), ["ETAPA 1", "ETAPA 2"]);
});

test("la advertencia escrita a mano también", () => {
  const caps = estructura({ capitulos, items });
  assert.equal(caps[0].rubros[1].nota, "falta la cotización");
});

test("un rubro sin etapa ni nota no inventa nada", () => {
  const caps = estructura({ capitulos, items: [{ capitulo: "OBRA GRIS", descripcion: "X", total: 1 }] });
  assert.equal(caps[0].rubros[0].etapa, "");
  assert.equal(caps[0].rubros[0].nota, "");
});

test("el rubro lleva su id: es con lo que se elige si su nota sale", () => {
  const caps = estructura({
    capitulos: ["ALBAÑILERÍA"],
    items: [{ id: 77, capitulo: "ALBAÑILERÍA", descripcion: "Tabique", nota: "Rubro omitido por error", total: 10 }],
  });
  assert.equal(caps[0].rubros[0].id, 77);
  assert.equal(caps[0].rubros[0].nota, "Rubro omitido por error");
});

// LOS EXTRAS SUMAN APARTE. El presupuesto de un cliente trae, en cada
// capítulo, una línea "Extras (describir)" con rubros debajo: tienen que salir
// al final del capítulo y con su propio subtotal, sin mezclarse con lo pedido.
test("los extras van al final del capítulo y suman aparte", () => {
  const conExtras = [
    { capitulo: "OBRA GRIS", orden: 1, descripcion: "Extra: muro adicional", total: 30, extra: true },
    { capitulo: "OBRA GRIS", orden: 2, descripcion: "Replanteo", total: 20 },
    { capitulo: "OBRA GRIS", orden: 3, descripcion: "Mampostería", total: 50 },
  ];
  const [c] = estructura({ capitulos, items: conExtras });
  assert.deepEqual(c.rubros.map(r => r.descripcion), ["Replanteo", "Mampostería", "Extra: muro adicional"]);
  assert.deepEqual(c.rubros.map(r => r.numero), ["1.1", "1.2", "1.3"]);
  assert.equal(c.rubros[2].extra, true);
  assert.equal(c.subtotalBase, 70);
  assert.equal(c.subtotalExtras, 30);
  assert.equal(c.subtotal, 100);
  assert.equal(c.hayExtras, true);
});

test("un capítulo sin extras no dice que los tiene", () => {
  const [c] = estructura({ capitulos, items });
  assert.equal(c.hayExtras, false);
  assert.equal(c.subtotalExtras, 0);
  assert.equal(c.subtotalBase, c.subtotal);
});

// NO COTIZA. Un rubro marcado así no va en el cuadro de precios —un renglón
// sin precio parece un olvido—: va al pie, con el porqué.
import { noCotizados, motivoNoCotiza } from "../src/modules/presupuestos/estructura.js";

test("los rubros NO COTIZA se quedan en el cuadro, marcados, y van también al pie con su motivo", () => {
  const conNoCotiza = [
    { id: 1, capitulo: "OBRA GRIS", orden: 1, descripcion: "Replanteo", total: 20 },
    { id: 2, capitulo: "OBRA GRIS", orden: 2, descripcion: "Acometida eléctrica", total: 0, nota: "NO COTIZA - la hace la empresa eléctrica" },
    { id: 3, capitulo: "OBRA GRIS", orden: 3, descripcion: "Mampostería", total: 50 },
  ];
  const [c] = estructura({ capitulos, items: conNoCotiza });
  assert.deepEqual(c.rubros.map(r => r.descripcion), ["Replanteo", "Acometida eléctrica", "Mampostería"]);
  assert.deepEqual(c.rubros.map(r => r.numero), ["1.1", "1.2", "1.3"]);
  assert.deepEqual(c.rubros.map(r => r.noCotiza), [false, true, false]);
  const pie = noCotizados({ capitulos, items: conNoCotiza });
  assert.equal(pie.length, 1);
  assert.equal(pie[0].descripcion, "Acometida eléctrica");
  assert.equal(pie[0].motivo, "la hace la empresa eléctrica");
});

test("el motivo es lo que la nota dice además de NO COTIZA", () => {
  assert.equal(motivoNoCotiza("No cotiza: lo provee el cliente"), "lo provee el cliente");
  assert.equal(motivoNoCotiza("no se cotiza (falta diseño)"), "falta diseño");
  assert.equal(motivoNoCotiza("NO COTIZA"), "");
});

test("una nota cualquiera no marca al rubro como NO COTIZA", () => {
  const [c] = estructura({ capitulos, items: [{ capitulo: "OBRA GRIS", descripcion: "X", total: 1, nota: "precio cotizado ayer" }] });
  assert.equal(c.rubros[0].noCotiza, false);
});

// LAS HOJAS DEL EXCEL: cuánto cuesta cada una.
import { porBloques, bloqueDe, tramoDe } from "../src/modules/presupuestos/estructura.js";

test("los capítulos se agrupan por la hoja de donde vinieron", () => {
  const caps = [
    { nombre: "CASA PRINCIPAL · PRELIMINARES", subtotal: 100, subtotalBase: 100, subtotalExtras: 0 },
    { nombre: "CASA PRINCIPAL · OBRA GRIS", subtotal: 300, subtotalBase: 250, subtotalExtras: 50 },
    { nombre: "VIVIENDA CUIDADOR · OBRA GRIS", subtotal: 80, subtotalBase: 80, subtotalExtras: 0 },
  ];
  const b = porBloques(caps);
  assert.deepEqual(b.map(x => [x.nombre, x.subtotal, x.subtotalBase, x.subtotalExtras]),
    [["CASA PRINCIPAL", 400, 350, 50], ["VIVIENDA CUIDADOR", 80, 80, 0]]);
  assert.equal(bloqueDe("PRELIMINARES"), "");
});

// Se pedían dos hojas. Desde que los títulos se crean a mano (7/12/2026), el
// primero tiene que verse apenas se crea.
test("con un solo título ya se agrupa; sin ninguno, no", () => {
  const uno = porBloques([{ nombre: "CASA · A", subtotal: 1 }, { nombre: "CASA · B", subtotal: 2 }]);
  assert.deepEqual(uno.map(x => [x.nombre, x.capitulos, x.subtotal]), [["CASA", ["CASA · A", "CASA · B"], 3]]);
  // Un título y capítulos sin título: los sin título van como «Otros».
  const conOtros = porBloques([{ nombre: "A", subtotal: 1 }, { nombre: "CASA · B", subtotal: 2 }]);
  assert.deepEqual(conOtros.map(x => [x.nombre, x.subtotal]), [["Otros", 1], ["CASA", 2]]);
  assert.equal(porBloques([{ nombre: "A", subtotal: 1 }]), null);
  assert.equal(porBloques([{ nombre: "A", subtotal: 1 }, { nombre: "B", subtotal: 2 }]), null);
  assert.equal(porBloques([]), null);
});

// Datos inventados. PISCINA entró después de las hojas, y dejó partida a INSTALACIONES.
const partida = [
  { nombre: "PRELIMINARES", subtotal: 100 },
  { nombre: "ESTRUCTURA", subtotal: 200, subtotalBase: 180, subtotalExtras: 20 },
  { nombre: "INSTALACIONES · AGUA", subtotal: 30 },
  { nombre: "INSTALACIONES · LUZ", subtotal: 40 },
  { nombre: "PISCINA", subtotal: 7 },
  { nombre: "INSTALACIONES · GAS", subtotal: 5 },
  { nombre: "EXTERIORES · JARDINES", subtotal: 9 },
];

test("con cada hoja junta, el tramo es la hoja entera: lo mismo que antes", () => {
  const caps = [
    { nombre: "CASA PRINCIPAL · PRELIMINARES", subtotal: 100, subtotalBase: 100, subtotalExtras: 0 },
    { nombre: "CASA PRINCIPAL · OBRA GRIS", subtotal: 300, subtotalBase: 250, subtotalExtras: 50 },
    { nombre: "VIVIENDA CUIDADOR · OBRA GRIS", subtotal: 80, subtotalBase: 80, subtotalExtras: 0 },
  ];
  const hojas = porBloques(caps);
  caps.forEach((c, k) => {
    const t = tramoDe(caps, k), h = hojas.find(x => x.nombre === bloqueDe(c.nombre));
    assert.deepEqual([t.nombre, t.capitulos, t.subtotal, t.subtotalBase, t.subtotalExtras],
      [h.nombre, h.capitulos, h.subtotal, h.subtotalBase, h.subtotalExtras]);
  });
});

test("una hoja partida: cada banda dice lo que suman los capítulos que tiene debajo, no la hoja completa", () => {
  // Los capítulos sin hoja son tres y suman 307, pero están en dos partes.
  assert.equal(porBloques(partida).find(h => h.nombre === "Otros").subtotal, 307);
  const arriba = tramoDe(partida, 0);
  assert.deepEqual([arriba.nombre, arriba.capitulos, arriba.subtotal, arriba.subtotalBase, arriba.subtotalExtras, arriba.desde, arriba.hasta],
    ["Otros", ["PRELIMINARES", "ESTRUCTURA"], 300, 280, 20, 0, 1]);
  assert.deepEqual(tramoDe(partida, 1), arriba);
  // PISCINA sola: su banda dice 7, no 307.
  const piscina = tramoDe(partida, 4);
  assert.deepEqual([piscina.nombre, piscina.capitulos, piscina.subtotal, piscina.desde, piscina.hasta], ["Otros", ["PISCINA"], 7, 4, 4]);
  // Y la hoja que quedó cortada por PISCINA también dice cada parte lo suyo.
  assert.deepEqual([tramoDe(partida, 2).capitulos, tramoDe(partida, 2).subtotal], [["INSTALACIONES · AGUA", "INSTALACIONES · LUZ"], 70]);
  assert.deepEqual([tramoDe(partida, 5).capitulos, tramoDe(partida, 5).subtotal], [["INSTALACIONES · GAS"], 5]);
  // Entre todos los tramos suman lo mismo que el presupuesto.
  const inicios = partida.map((_, k) => tramoDe(partida, k)).filter((t, k) => t.desde === k);
  assert.equal(inicios.reduce((s, t) => s + t.subtotal, 0), partida.reduce((s, c) => s + c.subtotal, 0));
});

test("la pantalla, el PDF y el Excel escriben la hoja por tramo: ninguno busca la suma de la hoja completa", () => {
  const leer = r => readFileSync(new URL(r, import.meta.url), "utf8");
  const pantalla = leer("../src/modules/ModuloPresupuestos.jsx"), documento = leer("../src/modules/presupuestos/documentoPresupuesto.js");
  for (const fuente of [pantalla, documento]) assert.doesNotMatch(fuente, /\.find\(\w+ ?=> ?\w+\.nombre ?=== ?\(bloqueDe\(/);
  assert.match(pantalla, /const hojaAca = abreHoja \? tramoDe\(capsEd, capIdx\) : null;/);
  assert.match(pantalla, /const h = tramoDe\(capsDeHojas, k\);/);
  assert.equal(documento.split("tramoDe(caps, caps.indexOf(c))").length - 1, 5);
});
