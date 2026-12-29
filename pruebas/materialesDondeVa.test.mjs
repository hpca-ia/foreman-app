// Materiales, segunda parte: dónde va cada material, marcado sobre el plano, y
// cuánto mide.
//
// Hernán, 17/12/2026: «la aprobación de materiales debería tener un pdf plano
// donde se pueda señalar en dónde va tal material? […] se puede ver en planta y
// paredes? con metrajes?». Y: «la del presupuesto no es siempre la final, esta
// es la final y que se ejecuta, el presupuesto siempre es referencial». El
// diseño —tres dibujos, del 20/12— lo aprobó el 28/12/2026: «Sí, programala».
//
// De acá sale la cantidad que se compra. Un largo mal redondeado, una escala
// mal tomada o un descuento que no descuenta es material de más o de menos en
// la obra: por eso las cuentas se comprueban contra el papel, con una casa de
// medidas conocidas dibujada a 1:50.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  r2, TIPOS, FORMAS, unidadDe, puntasQueFaltan, hayEscala, largoDe, superficieDe, medidaDe,
  PUNTAS_JUNTAS, puntasJuntas, metrosPorAncho, distanciaDe, escalaQueQuedo, medidaParaLaEscala,
  metrosDice, medidaDice, descuentoDice, ladosDe, cuentaDe, faltaDice, sumaDe, loMarcadoEn, dondeEsta,
  distanciaALaMarca, marcasTocadas, puntaTocada, afinarElToque, conElToque, sobreLaLinea, anclaDe,
  COLORES, colorDe, numeroCorto, porQueNoSeMarca, versionParaMarcar, planosParaMarcar, marcadoDice, versionViejaDice,
} from "../src/modules/materiales/plano/medicion.js";
import {
  laFinalDe, finalDice, faltanMedirDice, aMediasDice, soloMarcadoDice, deDondeSaleDice, laOtraDice, diferenciaDice,
  movimientoDice, listaDeMateriales, constanciaDeMaterial, ORIGENES, origenDice,
} from "../src/modules/materiales/reglas.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");

// Un A3 acostado (420 × 297 mm) dibujado a 1:50: el ancho de la hoja son 21 m de obra.
const FORMA = 297 / 420;
const A3 = { proporcion: FORMA, metros_por_ancho: 21, ancho_pt: 1190.55 };
/** Un lugar de la obra, en metros desde la esquina de la hoja, llevado a la hoja (de 0 a 1). */
const en = (xm, ym) => [xm / 21, ym / (21 * FORMA)];
const cerca = (a, b, pelo = 1e-9) => Math.abs(a - b) <= pelo;
const a5 = v => Math.round(v * 1e5) / 1e5;

// La sala: 6 × 4 m. Y una pared en «L» de 4 m + 2,40 m.
const SALA = [en(0, 0), en(6, 0), en(6, 4), en(0, 4)];
const HUECO = [en(2, 1), en(3, 1), en(3, 2), en(2, 2)];

// ── Las formas ──

test("cada herramienta mide en lo suyo: la zona y la pared en m², la línea en metros, el punto en unidades", () => {
  assert.deepEqual(FORMAS, ["zona", "pared", "linea", "punto"]);
  assert.deepEqual(FORMAS.map(unidadDe), ["m²", "m²", "m", "u"]);
  assert.equal(unidadDe("otra"), "");
  // Cuántas puntas faltan para que lo dibujado ya sea una forma que se puede guardar.
  assert.equal(puntasQueFaltan("zona", SALA.slice(0, 2)), 1);
  assert.equal(puntasQueFaltan("zona", SALA.slice(0, 3)), 0);
  assert.equal(puntasQueFaltan("pared", [en(0, 0)]), 1);
  assert.equal(puntasQueFaltan("linea", [en(0, 0), en(1, 0)]), 0);
  assert.equal(puntasQueFaltan("punto", []), 1);
  assert.deepEqual(Object.keys(TIPOS).map(t => TIPOS[t].dice), ["Zona", "Pared", "Línea", "Punto"]);
});

// ── Medir ──

test("sin escala no hay medida: no se estima nada. Un punto no la necesita", () => {
  assert.equal(hayEscala(null), false);
  assert.equal(hayEscala({ proporcion: FORMA, metros_por_ancho: 0 }), false);
  assert.equal(hayEscala({ proporcion: 0, metros_por_ancho: 21 }), false);
  assert.equal(hayEscala(A3), true);
  assert.equal(largoDe([en(0, 0), en(8.8, 0)], null), null);
  assert.equal(superficieDe(SALA, null), null);
  for (const tipo of ["zona", "pared", "linea"]) assert.equal(medidaDe({ tipo, puntos: SALA, alto: 2.4 }, null), null, tipo);
  assert.equal(medidaDe({ tipo: "punto", puntos: [en(1, 1)] }, null), 1);
  assert.equal(medidaDe({ tipo: "punto", puntos: [en(1, 1)] }, A3), 1);
  // Lo que no es una forma no mide nada.
  assert.equal(medidaDe({ tipo: "otra", puntos: SALA }, A3), null);
  assert.equal(largoDe([en(0, 0)], A3), null);
  assert.equal(superficieDe(SALA.slice(0, 2), A3), null);
});

test("el largo de una línea sale de la escala de la hoja, a lo ancho, a lo alto y en diagonal", () => {
  assert.equal(largoDe([en(0, 0), en(8.8, 0)], A3), 8.8);
  assert.equal(largoDe([en(0, 0), en(0, 8)], A3), 8, "a lo alto: la hoja no es cuadrada, y se tiene en cuenta");
  assert.equal(largoDe([en(0, 0), en(3, 4)], A3), 5, "3 y 4 hacen 5");
  // Una barredera que da la vuelta al dormitorio de 5 × 4: 18 m.
  assert.equal(largoDe([en(0, 4), en(5, 4), en(5, 8), en(0, 8), en(0, 4)], A3), 18);
  assert.equal(medidaDe({ tipo: "linea", puntos: [en(0, 4), en(5, 4), en(5, 8)] }, A3), 9);
  assert.equal(distanciaDe(en(0, 0), en(4, 0), A3), 4, "para probar la escala contra otra cota");
  assert.equal(distanciaDe(en(0, 0), en(4, 0), null), null);
});

test("la pared: su largo se redondea al centímetro ANTES de multiplicarlo por el alto, y lo que se lee da lo que dice", () => {
  const pared = { tipo: "pared", puntos: [en(0, 0), en(8.8, 0)], alto: 2.4 };
  assert.equal(medidaDe(pared, A3), 21.12);
  assert.equal(r2(8.8 * 2.4), 21.12, "8,80 m × 2,40 m de alto = 21,12 m²");
  // En «L»: 4 m + 2,40 m = 6,40 m de pared.
  assert.equal(largoDe([en(0, 0), en(4, 0), en(4, 2.4)], A3), 6.4);
  assert.equal(medidaDe({ tipo: "pared", puntos: [en(0, 0), en(4, 0), en(4, 2.4)], alto: 2.4 }, A3), 15.36);
  // 3,3349 m se lee «3,33 m». 3,33 × 2,45 = 8,1585 → 8,16. Con el largo sin redondear daría 8,17, y la cuenta
  // que se lee —«3,33 m × 2,45 m de alto»— no daría lo que dice.
  const justa = { tipo: "pared", puntos: [en(0, 0), en(3.3349, 0)], alto: 2.45 };
  assert.equal(largoDe(justa.puntos, A3), 3.33);
  assert.equal(medidaDe(justa, A3), 8.16);
  assert.equal(r2(3.3349 * 2.45), 8.17, "sin redondear antes, saldría otra");
  // Sin el alto no hay m²: no se supone ninguno.
  assert.equal(medidaDe({ ...pared, alto: null }, A3), null);
  assert.equal(medidaDe({ ...pared, alto: 0 }, A3), null);
  assert.equal(medidaDe({ ...pared, alto: "" }, A3), null);
});

test("la superficie de una zona: un rectángulo, una «L» y un triángulo, se toquen las esquinas para el lado que sea", () => {
  assert.equal(superficieDe(SALA, A3), 24);
  assert.equal(superficieDe([...SALA].reverse(), A3), 24, "para el otro lado da lo mismo");
  // Una «L»: 6 × 2 más 3 × 2.
  assert.equal(superficieDe([en(0, 0), en(6, 0), en(6, 4), en(3, 4), en(3, 2), en(0, 2)], A3), 18);
  assert.equal(superficieDe([en(0, 0), en(4, 0), en(0, 3)], A3), 6);
  assert.equal(medidaDe({ tipo: "zona", puntos: HUECO }, A3), 1);
  // 3,33 × 3,33 = 11,0889 → 11,09.
  assert.equal(superficieDe([en(0, 0), en(3.33, 0), en(3.33, 3.33), en(0, 3.33)], A3), 11.09);
});

test("r2 redondea a dos decimales con la mitad hacia arriba, como la base", () => {
  assert.equal(r2(8.1585), 8.16);
  assert.equal(r2(1.005), 1.01);
  assert.equal(r2(2.675), 2.68);
  assert.equal(r2(0.004), 0);
  assert.equal(r2(19.65), 19.65);
});

// ── La escala de la hoja ──

test("la escala sale de dos puntas de una cota y de cuánto mide de verdad", () => {
  // La cota de 12,00 del frente, y la de 8,00 del costado: las dos dicen lo mismo de la hoja.
  assert.ok(cerca(metrosPorAncho(en(0, 0), en(12, 0), 12, FORMA), 21));
  assert.ok(cerca(metrosPorAncho(en(0, 0), en(0, 8), 8, FORMA), 21));
  assert.ok(cerca(metrosPorAncho(en(1, 1), en(4, 5), 5, FORMA), 21), "y una diagonal de 3 y 4");
  // Si se escribe otra medida, la hoja queda a otra escala: no se corrige sola.
  assert.ok(cerca(metrosPorAncho(en(0, 0), en(12, 0), 6, FORMA), 10.5));
  // Lo que no alcanza para saberla.
  assert.equal(metrosPorAncho(en(0, 0), en(12, 0), 0, FORMA), null);
  assert.equal(metrosPorAncho(en(0, 0), en(12, 0), -3, FORMA), null);
  assert.equal(metrosPorAncho(en(0, 0), null, 12, FORMA), null);
  assert.equal(metrosPorAncho(en(0, 0), en(12, 0), 12, 0), null);
});

test("dos puntas casi en el mismo lugar no sirven para dar la escala: lo mismo que rechaza la base", () => {
  assert.equal(PUNTAS_JUNTAS, 0.005);
  const a = [0.4, 0.4];
  assert.equal(puntasJuntas(a, [0.404, 0.4], FORMA), true);
  assert.equal(puntasJuntas(a, [0.406, 0.4], FORMA), false);
  assert.equal(puntasJuntas(a, null, FORMA), false);
  assert.equal(metrosPorAncho(a, [0.404, 0.4], 0.1, FORMA), null);
  // La base usa el mismo número, y lo dice igual.
  const sql = leer("../supabase/migrations/528_materiales_donde_va.sql");
  assert.match(sql, /if largo < 0\.005 then raise exception 'Las dos puntas están casi en el mismo lugar: tocá los dos extremos de una cota\.'; end if;/);
});

test("a qué escala quedó la hoja, para compararla con la del rótulo: exacta, cerca de una común, o ninguna", () => {
  assert.deepEqual(escalaQueQuedo(A3), { n: 50, dice: "1:50", exacta: true, cerca: false, comun: 50 });
  assert.equal(escalaQueQuedo({ ...A3, metros_por_ancho: 42 }).dice, "1:100");
  assert.equal(escalaQueQuedo({ ...A3, metros_por_ancho: 840 }).dice, "1:2.000");
  // Un pelo corrida al tocar las puntas: no se dice «1:50» si no lo es. Se dice cuál quedó y de cuál está cerca.
  const corrida = escalaQueQuedo({ ...A3, metros_por_ancho: 20.622 });
  assert.equal(corrida.dice, "1:49,1");
  assert.equal(corrida.exacta, false);
  assert.equal(corrida.cerca, true);
  assert.equal(corrida.comun, 50);
  // Lejos de todas: ni exacta ni cerca.
  const rara = escalaQueQuedo({ ...A3, metros_por_ancho: 23.1 });
  assert.equal(rara.dice, "1:55");
  assert.equal(rara.exacta, false);
  assert.equal(rara.cerca, false);
  assert.equal(rara.comun, null);
  // De una imagen no se sabe a qué tamaño se imprime: no se dice ninguna.
  assert.equal(escalaQueQuedo({ ...A3, ancho_pt: null }), null);
  assert.equal(escalaQueQuedo(null), null);
});

test("«usar 1:50 exacto» es volver a dar la escala con las mismas dos puntas y la medida que la deja justa", () => {
  assert.equal(medidaParaLaEscala(en(0, 0), en(12, 0), 50, A3), 12);
  assert.equal(medidaParaLaEscala(en(0, 0), en(12, 0), 100, A3), 24);
  // Con esa medida, la hoja queda a 1:50.
  const medida = medidaParaLaEscala(en(0.3, 0.2), en(11.9, 0.2), 50, A3);
  const k = metrosPorAncho(en(0.3, 0.2), en(11.9, 0.2), medida, FORMA);
  assert.equal(escalaQueQuedo({ ...A3, metros_por_ancho: k }).dice, "1:50");
  assert.equal(escalaQueQuedo({ ...A3, metros_por_ancho: k }).exacta, true);
  // De una imagen, o sin la forma de la hoja, no se puede.
  assert.equal(medidaParaLaEscala(en(0, 0), en(12, 0), 50, { ancho_pt: null, proporcion: FORMA }), null);
  assert.equal(medidaParaLaEscala(en(0, 0), en(12, 0), 50, { ancho_pt: 1190.55, proporcion: null }), null);
});

// ── Cómo se dice ──

test("una medida se dice siempre con dos decimales, con coma; las unidades, sin decimales", () => {
  assert.equal(metrosDice(8.8), "8,80");
  assert.equal(metrosDice(1234.5), "1.234,50");
  assert.equal(metrosDice(0), "0,00");
  assert.equal(metrosDice(null), "");
  assert.equal(metrosDice(""), "");
  assert.equal(medidaDice(21.12, "m²"), "21,12 m²");
  assert.equal(medidaDice(6.4, "m"), "6,40 m");
  assert.equal(medidaDice(3, "u"), "3 u");
  assert.equal(medidaDice(1250, "u"), "1.250 u");
  assert.equal(medidaDice(null, "m²"), "", "sin medida no se dice nada: nunca un cero");
});

test("un descuento se nombra como se escribió: «la puerta», «el ducto»; sin nombre, «un hueco» o «un tramo»", () => {
  assert.equal(descuentoDice({ tipo: "pared", nombre: "puerta" }), "la puerta");
  assert.equal(descuentoDice({ tipo: "pared", nombre: " Ventana " }), "la ventana");
  assert.equal(descuentoDice({ tipo: "zona", nombre: "Ducto" }), "el ducto");
  assert.equal(descuentoDice({ tipo: "zona", nombre: "tablero" }), "«tablero»");
  assert.equal(descuentoDice({ tipo: "zona", nombre: "" }), "un hueco");
  assert.equal(descuentoDice({ tipo: "pared" }), "un tramo");
});

test("la cuenta de una pared se lee entera y cierra: largo por alto, menos la puerta, lo que queda", () => {
  const pared = { id: 1, tipo: "pared", largo: 8.8, alto: 2.4, medida: 21.12 };
  const puerta = { id: 2, tipo: "pared", descuenta_de: 1, nombre: "puerta", largo: 0.7, alto: 2.1, medida: 1.47 };
  const c = cuentaDe(pared, [puerta], A3);
  assert.equal(c.cuenta, "8,80 m × 2,40 m de alto = 21,12 m²");
  assert.deepEqual(c.descuentos, [{ id: 2, falta: "", dice: "menos la puerta, 0,70 × 2,10 = 1,47 m²" }]);
  assert.equal(c.neto, 19.65);
  assert.equal(c.unidad, "m²");
  assert.equal(c.falta, "");
  // La aritmética del papel: cada número que se muestra sale de los que tiene al lado.
  assert.equal(r2(8.8 * 2.4), 21.12);
  assert.equal(r2(0.7 * 2.1), 1.47);
  assert.equal(r2(21.12 - 1.47), 19.65);
  // Dos descuentos.
  const ventana = { id: 3, tipo: "pared", descuenta_de: 1, nombre: "ventana", largo: 1.2, alto: 1.1, medida: 1.32 };
  assert.equal(cuentaDe(pared, [puerta, ventana], A3).neto, 18.33);
  assert.equal(r2(21.12 - 1.47 - 1.32), 18.33);
});

test("a una pared sin alto, o en una hoja sin escala, no se le inventa la medida: se dice qué falta", () => {
  const sinAlto = cuentaDe({ id: 1, tipo: "pared", largo: 8.8, alto: null, medida: null }, [], A3);
  assert.equal(sinAlto.falta, "alto");
  assert.equal(sinAlto.cuenta, "8,80 m de largo");
  assert.equal(sinAlto.neto, null);
  assert.equal(faltaDice(sinAlto.falta), "falta el alto");
  const sinEscala = cuentaDe({ id: 1, tipo: "pared", largo: null, alto: 2.4, medida: null }, [], null);
  assert.equal(sinEscala.falta, "escala");
  assert.equal(sinEscala.cuenta, "");
  assert.equal(faltaDice(sinEscala.falta), "sin medir: falta la escala de esta hoja");
  assert.equal(cuentaDe({ id: 1, tipo: "zona", puntos: SALA, medida: null }, [], null).falta, "escala");
  assert.equal(cuentaDe({ id: 1, tipo: "linea", medida: null }, [], null).falta, "escala");
  assert.equal(faltaDice(""), "");
  // Un punto nunca queda sin medir.
  assert.equal(cuentaDe({ id: 1, tipo: "punto", medida: 1 }, [], null).falta, "");
});

test("un descuento sin medir todavía no descuenta, y se dice; uno más grande que la marca no la deja en negativo", () => {
  const pared = { id: 1, tipo: "pared", largo: 8.8, alto: 2.4, medida: 21.12 };
  const sinAlto = cuentaDe(pared, [{ id: 2, tipo: "pared", descuenta_de: 1, nombre: "puerta", largo: 0.7, alto: null, medida: null }], A3);
  assert.deepEqual(sinAlto.descuentos, [{ id: 2, falta: "alto", dice: "la puerta, 0,70 m de largo: falta el alto, todavía no descuenta" }]);
  assert.equal(sinAlto.neto, 21.12);
  const sinEscala = cuentaDe({ id: 1, tipo: "zona", puntos: SALA, medida: 24 }, [{ id: 2, tipo: "zona", descuenta_de: 1, nombre: null, puntos: HUECO, medida: null }], A3);
  assert.deepEqual(sinEscala.descuentos, [{ id: 2, falta: "escala", dice: "un hueco: sin medir, todavía no descuenta" }]);
  assert.equal(sinEscala.neto, 24);
  const deMas = cuentaDe({ id: 1, tipo: "zona", puntos: HUECO, medida: 1 }, [{ id: 2, tipo: "zona", descuenta_de: 1, puntos: SALA, medida: 24 }], A3);
  assert.equal(deMas.neto, 0);
});

test("de una zona se dicen los dos lados solo si es un rectángulo derecho Y los lados dan la superficie guardada", () => {
  assert.deepEqual(ladosDe({ tipo: "zona", puntos: SALA, medida: 24 }, A3), [6, 4]);
  // Empezando por otro lado.
  assert.deepEqual(ladosDe({ tipo: "zona", puntos: [en(0, 0), en(0, 4), en(6, 4), en(6, 0)], medida: 24 }, A3), [6, 4]);
  // Una «L», un triángulo, un rectángulo girado: no hay dos lados que decir.
  assert.equal(ladosDe({ tipo: "zona", puntos: [en(0, 0), en(6, 0), en(6, 4), en(3, 4), en(3, 2), en(0, 2)], medida: 18 }, A3), null);
  assert.equal(ladosDe({ tipo: "zona", puntos: [en(0, 0), en(4, 0), en(0, 3)], medida: 6 }, A3), null);
  assert.equal(ladosDe({ tipo: "zona", puntos: [en(0, 0), en(6, 1), en(5, 5), en(-1, 4)].map(([x, y]) => [x + 0.1, y]), medida: 24 }, A3), null);
  // Los lados redondeados no dan lo guardado: no se muestra una cuenta que no cierra.
  assert.equal(ladosDe({ tipo: "zona", puntos: SALA, medida: 23.9 }, A3), null);
  assert.equal(ladosDe({ tipo: "zona", puntos: SALA, medida: 24 }, null), null);
  // En la cuenta de la zona, con su hueco.
  const c = cuentaDe({ id: 1, tipo: "zona", puntos: SALA, medida: 24 }, [{ id: 2, tipo: "zona", descuenta_de: 1, nombre: "ducto", puntos: HUECO, medida: 1 }], A3);
  assert.equal(c.cuenta, "6,00 × 4,00");
  assert.deepEqual(c.descuentos, [{ id: 2, falta: "", dice: "menos el ducto, 1,00 × 1,00 = 1,00 m²" }]);
  assert.equal(c.neto, 23);
});

// ── Lo que suma un material ──

test("lo medido de un material es la suma de cada marca menos sus descuentos; lo que está sin medir no suma ni vale cero", () => {
  const marcas = [
    { id: 1, material_id: 7, tipo: "zona", medida: 24, descuenta_de: null },
    { id: 2, material_id: 7, tipo: "zona", medida: 1, descuenta_de: 1 },
    { id: 3, material_id: 7, tipo: "zona", medida: 10.5, descuenta_de: null },
    { id: 4, material_id: 7, tipo: "zona", medida: null, descuenta_de: null },
  ];
  assert.deepEqual(sumaDe(marcas), { total: 33.5, unidad: "m²", sinMedir: 1, marcas: 3 });
  assert.equal(r2(24 - 1 + 10.5), 33.5);
  // Ninguna medida: no hay total. No es cero: es «sin medir».
  assert.deepEqual(sumaDe([{ id: 4, tipo: "pared", medida: null, descuenta_de: null }]), { total: null, unidad: "m²", sinMedir: 1, marcas: 1 });
  assert.deepEqual(sumaDe([]), { total: null, unidad: "", sinMedir: 0, marcas: 0 });
  assert.deepEqual(sumaDe(null), { total: null, unidad: "", sinMedir: 0, marcas: 0 });
  // Los puntos se cuentan.
  assert.deepEqual(sumaDe([1, 2, 3].map(id => ({ id, tipo: "punto", medida: 1, descuenta_de: null }))), { total: 3, unidad: "u", sinMedir: 0, marcas: 3 });
  // Un descuento sin medir cuenta entre lo que falta medir, y no descuenta.
  assert.deepEqual(sumaDe([{ id: 1, tipo: "pared", medida: 21.12, descuenta_de: null }, { id: 2, tipo: "pared", medida: null, descuenta_de: 1 }]), { total: 21.12, unidad: "m²", sinMedir: 1, marcas: 1 });
  // Un descuento más grande que su marca la deja en cero, no le resta a las demás.
  assert.equal(sumaDe([{ id: 1, tipo: "zona", medida: 2, descuenta_de: null }, { id: 2, tipo: "zona", medida: 5, descuenta_de: 1 }, { id: 3, tipo: "zona", medida: 10, descuenta_de: null }]).total, 10);
  // No se arrastran errores de coma: 0,1 + 0,2.
  assert.equal(sumaDe([{ id: 1, tipo: "linea", medida: 0.1, descuenta_de: null }, { id: 2, tipo: "linea", medida: 0.2, descuenta_de: null }]).total, 0.3);
});

test("la base suma igual que la pantalla: cada marca menos sus descuentos, nunca menos de cero, y lo sin medir aparte", () => {
  const sql = leer("../supabase/migrations/528_materiales_donde_va.sql");
  assert.match(sql, /select round\(sum\(case when p\.medida is null then null\s+else greatest\(p\.medida - coalesce\(\(select sum\(h\.medida\) from public\.material_marcas h where h\.descuenta_de = p\.id\), 0\), 0\) end\), 2\),/);
  assert.match(sql, /select count\(\*\) into sin from public\.material_marcas p where p\.material_id = p_material and p\.medida is null;/);
  // El largo, al centímetro; y la pared, ese largo ya redondeado por su alto.
  assert.match(sql, /return round\(suma \* p_metros_por_ancho, 2\);/);
  assert.match(sql, /return round\(public\.material_largo\(p_tipo, p_puntos, p_proporcion, p_metros_por_ancho\) \* p_alto, 2\);/);
  assert.match(sql, /return round\(abs\(suma\) \/ 2 \* p_metros_por_ancho \* p_metros_por_ancho, 2\);/);
  assert.match(sql, /if p_tipo = 'punto' then return 1; end if;\s+if p_metros_por_ancho is null or p_proporcion is null then return null; end if;/);
  // Las unidades, las mismas de la pantalla.
  assert.match(sql, /medido_unidad in \('m²', 'm', 'u'\)/);
  assert.deepEqual([...new Set(FORMAS.map(unidadDe))], ["m²", "m", "u"]);
  // Y las mismas cuatro formas.
  assert.match(sql, /tipo\s+text not null check \(tipo in \('zona', 'pared', 'linea', 'punto'\)\),/);
});

test("lo marcado en una hoja va por material: cada marca con su cuenta, y los puntos juntos", () => {
  const marcas = [
    { id: 1, material_id: 7, tipo: "zona", puntos: SALA, medida: 24, descuenta_de: null },
    { id: 2, material_id: 7, tipo: "zona", puntos: HUECO, medida: 1, descuenta_de: 1, nombre: "ducto" },
    { id: 3, material_id: 9, tipo: "punto", puntos: [en(7, 6)], medida: 1, descuenta_de: null },
    { id: 4, material_id: 9, tipo: "punto", puntos: [en(8, 6)], medida: 1, descuenta_de: null },
    { id: 5, material_id: 8, tipo: "pared", puntos: [en(0, 0), en(8.8, 0)], largo: 8.8, alto: null, medida: null, descuenta_de: null },
  ];
  const grupos = loMarcadoEn(marcas, A3);
  assert.deepEqual(grupos.map(g => [g.material_id, g.total, g.unidad, g.sinMedir, g.renglones.length, g.puntos.length]),
    [[7, 23, "m²", 0, 1, 0], [9, 2, "u", 0, 0, 2], [8, null, "m²", 1, 1, 0]]);
  assert.equal(grupos[0].renglones[0].cuenta, "6,00 × 4,00");
  assert.equal(grupos[0].renglones[0].neto, 23);
  assert.equal(grupos[0].renglones[0].descuentos[0].dice, "menos el ducto, 1,00 × 1,00 = 1,00 m²");
  assert.equal(grupos[2].renglones[0].falta, "alto");
  assert.deepEqual(loMarcadoEn(null, A3), []);
});

test("en la ficha, dónde está marcado un material: por plano y por hoja, con lo que suma en cada una", () => {
  const marcas = [
    { id: 1, documento_id: 302, revision_id: 3021, hoja: 2, tipo: "zona", medida: 12, descuenta_de: null },
    { id: 2, documento_id: 301, revision_id: 3011, hoja: 1, tipo: "zona", medida: 24, descuenta_de: null },
    { id: 3, documento_id: 301, revision_id: 3011, hoja: 1, tipo: "zona", medida: 1, descuenta_de: 2 },
    { id: 4, documento_id: 302, revision_id: 3021, hoja: 1, tipo: "zona", medida: null, descuenta_de: null },
  ];
  const documentos = { 301: { codigo: "RBG-ARQ-101", titulo: "Planta baja" }, 302: { codigo: "RBG-ARQ-102", titulo: "Planta alta" } };
  assert.deepEqual(dondeEsta(marcas, documentos).map(h => [h.codigo, h.hoja, h.total, h.sinMedir, h.marcas]),
    [["RBG-ARQ-101", 1, 23, 0, 1], ["RBG-ARQ-102", 1, null, 1, 1], ["RBG-ARQ-102", 2, 12, 0, 1]]);
  // De un plano que esta persona no ve no llega el código: queda vacío, no se inventa.
  assert.equal(dondeEsta(marcas.slice(0, 1), {})[0].codigo, "");
});

// ── Tocar ──

test("al tocar se elige la marca más cercana al dedo; adentro de una zona cuenta, pero le gana lo que tenga encima", () => {
  const zona = { id: 1, tipo: "zona", puntos: SALA, descuenta_de: null };
  const hueco = { id: 2, tipo: "zona", puntos: HUECO, descuenta_de: 1 };
  const punto = { id: 3, tipo: "punto", puntos: [en(5, 3)], descuenta_de: null };
  const linea = { id: 4, tipo: "linea", puntos: [en(0, 6), en(6, 6)], descuenta_de: null };
  const todas = [zona, hueco, punto, linea];
  const perdon = 0.01;
  assert.equal(distanciaALaMarca(zona, en(3, 3), FORMA), 0, "adentro de la zona");
  assert.ok(cerca(distanciaALaMarca(linea, en(3, 6.105), FORMA), 0.005));
  assert.ok(cerca(distanciaALaMarca(punto, en(5.21, 3), FORMA), 0.01));
  assert.equal(distanciaALaMarca({ puntos: [] }, en(1, 1), FORMA), Infinity);
  // Adentro del hueco: primero el hueco, después la zona. El toque siguiente elige la otra.
  assert.deepEqual(marcasTocadas(todas, en(2.5, 1.5), FORMA, perdon).map(m => m.id), [2, 1]);
  // Sobre el punto: el punto, y después la zona donde está.
  assert.deepEqual(marcasTocadas(todas, en(5, 3), FORMA, perdon).map(m => m.id), [3, 1]);
  // En la zona, lejos de todo lo demás: la zona.
  assert.deepEqual(marcasTocadas(todas, en(1, 3), FORMA, perdon).map(m => m.id), [1]);
  // Cerca de la línea, afuera de la zona.
  assert.deepEqual(marcasTocadas(todas, en(3, 6.1), FORMA, perdon).map(m => m.id), [4]);
  // En el aire: ninguna.
  assert.deepEqual(marcasTocadas(todas, en(10, 7), FORMA, perdon), []);
  // Dos zonas encimadas (el piso y el cielo raso del mismo cuarto): las dos, la más nueva primero.
  assert.deepEqual(marcasTocadas([zona, { id: 9, tipo: "zona", puntos: SALA, descuenta_de: null }], en(3, 3), FORMA, perdon).map(m => m.id), [9, 1]);
});

test("una punta se agarra si el dedo cae cerca; si no, no se agarra ninguna", () => {
  const marca = { id: 1, tipo: "zona", puntos: SALA };
  assert.equal(puntaTocada(marca, en(6.05, 3.95), FORMA, 0.01), 2);
  assert.equal(puntaTocada(marca, en(0, 0), FORMA, 0.01), 0);
  assert.equal(puntaTocada(marca, en(3, 2), FORMA, 0.01), -1);
  assert.equal(puntaTocada(null, en(3, 2), FORMA, 0.01), -1);
});

test("el toque se afina un pelo: se pega a una punta que ya está y se alinea con la anterior, nunca se va a otro lado", () => {
  const puntas = SALA;
  // A un pelo de la esquina de la sala: ES esa esquina (así una pared arranca justo donde termina la zona).
  assert.deepEqual(afinarElToque(en(6.05, 4.04), { puntas, cerca: 0.01, derecho: 0.005, proporcion: FORMA }), en(6, 4));
  // Lejos de toda punta, pero casi a la altura de la anterior: queda derecho con ella.
  // (Las puntas guardadas van a cinco decimales: con ellas la línea queda derecha de verdad, no «casi».)
  const anterior = en(8, 2).map(a5);
  const [x, y] = afinarElToque(en(10, 2.03), { puntas, guias: [anterior], cerca: 0.01, derecho: 0.005, proporcion: FORMA });
  assert.ok(cerca(x, en(10, 0)[0], 1e-5));
  assert.equal(y, anterior[1]);
  // Casi en la vertical de la primera, al ir a cerrar.
  const primera = en(7, 5).map(a5);
  const [x2, y2] = afinarElToque(en(7.04, 7), { puntas: [], guias: [null, primera], cerca: 0.01, derecho: 0.005, proporcion: FORMA });
  assert.equal(x2, primera[0]);
  assert.ok(cerca(y2, en(0, 7)[1], 1e-5));
  // Ni cerca ni derecho: queda donde se tocó.
  const libre = afinarElToque(en(10, 3), { puntas, guias: [anterior], cerca: 0.01, derecho: 0.005, proporcion: FORMA });
  assert.ok(cerca(libre[0], en(10, 3)[0], 1e-5) && cerca(libre[1], en(10, 3)[1], 1e-5));
  // Sin nada que perdonar, no se corre.
  const justo = afinarElToque([0.123456789, 0.5], {});
  assert.deepEqual(justo, [0.12346, 0.5]);
});

test("una zona se cierra tocando de nuevo la primera esquina; una pared o una línea, tocando de nuevo la última punta", () => {
  const cercaDe = 0.01;
  // La zona: con tres esquinas, tocar la primera la cierra sin agregar otra.
  const tres = SALA.slice(0, 3);
  assert.deepEqual(conElToque("zona", tres, en(0.05, 0.05), { cerca: cercaDe, proporcion: FORMA }), { puntos: tres, termina: true });
  // Con dos todavía no es una zona: no se cierra.
  assert.equal(conElToque("zona", SALA.slice(0, 2), en(3, 3), { cerca: cercaDe, proporcion: FORMA }).termina, false);
  assert.equal(conElToque("zona", SALA.slice(0, 2), en(3, 3), { cerca: cercaDe, proporcion: FORMA }).puntos.length, 3);
  // Tocar la última punta de una zona no la cierra: se cierra en la primera.
  assert.equal(conElToque("zona", tres, en(8, 8), { cerca: cercaDe, proporcion: FORMA }).termina, false);
  // La línea: tocar de nuevo la última punta la termina.
  const dos = [en(0, 0), en(4, 0)];
  assert.deepEqual(conElToque("linea", dos, en(4.02, 0.02), { cerca: cercaDe, proporcion: FORMA }), { puntos: dos, termina: true });
  assert.deepEqual(conElToque("pared", dos, en(4, 0), { cerca: cercaDe, proporcion: FORMA }), { puntos: dos, termina: true });
  // Con una sola punta, tocar de nuevo el mismo lugar no agrega nada ni termina.
  assert.deepEqual(conElToque("linea", [en(0, 0)], en(0, 0), { cerca: cercaDe, proporcion: FORMA }), { puntos: [en(0, 0)], termina: false });
  // Cada toque en otro lugar agrega una punta.
  assert.deepEqual(conElToque("linea", dos, en(4, 3), { cerca: cercaDe, proporcion: FORMA }), { puntos: [...dos, en(4, 3)], termina: false });
  assert.deepEqual(conElToque("zona", [], en(1, 1), { cerca: cercaDe, proporcion: FORMA }), { puntos: [en(1, 1)], termina: false });
});

test("una puerta son dos toques sobre la pared: se termina sola con el segundo, y se mide a lo largo de la pared", () => {
  const una = conElToque("pared", [], en(1, 0), { proporcion: FORMA, deADos: true });
  assert.equal(una.termina, false);
  const dos = conElToque("pared", una.puntos, en(1.8, 0), { proporcion: FORMA, deADos: true });
  assert.equal(dos.termina, true);
  assert.equal(largoDe(dos.puntos, A3), 0.8);
  // El dedo cae al lado de la pared: el punto va SOBRE ella.
  const pared = [en(0, 0), en(8, 0)];
  const sobre = sobreLaLinea(en(3, 0.3), pared, FORMA);
  assert.ok(cerca(sobre[0], en(3, 0)[0], 1e-5));
  assert.equal(sobre[1], 0);
  // Más allá de la punta: queda en la punta, no afuera de la pared.
  assert.deepEqual(sobreLaLinea(en(9, 0.2), pared, FORMA), en(8, 0).map(a5));
  // En una pared en «L», sobre el tramo más cercano.
  const ele = [en(0, 0), en(4, 0), en(4, 3)];
  const enElSegundo = sobreLaLinea(en(4.2, 2), ele, FORMA);
  assert.ok(cerca(enElSegundo[0], en(4, 0)[0], 1e-5) && cerca(enElSegundo[1], en(0, 2)[1], 1e-5));
  // Una pared sin puntas: queda donde se tocó.
  assert.deepEqual(sobreLaLinea([0.3, 0.3], [], FORMA), [0.3, 0.3]);
});

test("la etiqueta de una marca va en el medio de la zona, en el medio del tramo más largo de la línea, o en el punto", () => {
  const [cx, cy] = anclaDe({ tipo: "zona", puntos: SALA }, FORMA);
  assert.ok(cerca(cx, en(3, 2)[0]) && cerca(cy, en(3, 2)[1]));
  const [lx, ly] = anclaDe({ tipo: "linea", puntos: [en(0, 0), en(1, 0), en(1, 5)] }, FORMA);
  assert.ok(cerca(lx, en(1, 2.5)[0]) && cerca(ly, en(1, 2.5)[1]));
  assert.deepEqual(anclaDe({ tipo: "punto", puntos: [en(7, 6)] }, FORMA), en(7, 6));
  assert.deepEqual(anclaDe({ tipo: "zona", puntos: [] }, FORMA), [0, 0]);
});

// ── Los materiales en el plano ──

test("un material se mide en una sola unidad: no se le suma una línea a una zona, y se dice antes de marcar", () => {
  const piso = { id: 7, estado: "aprobado", medido: 23, medido_unidad: "m²" };
  assert.equal(porQueNoSeMarca(piso, "linea"), "ya está marcado en m²: con Línea saldría en m, y no se pueden sumar");
  assert.equal(porQueNoSeMarca(piso, "punto"), "ya está marcado en m²: con Punto saldría en u, y no se pueden sumar");
  assert.equal(porQueNoSeMarca(piso, "zona"), "");
  assert.equal(porQueNoSeMarca(piso, "pared"), "", "zona y pared dan m²: se suman");
  // Todavía sin nada medido (la hoja no tiene escala), pero ya marcado con una pared: vale lo marcado.
  const sinMedir = { id: 8, estado: "en_revision", medido: null, medido_unidad: null };
  assert.equal(porQueNoSeMarca(sinMedir, "punto", [{ id: 1, tipo: "pared", descuenta_de: null }]), "ya está marcado en m²: con Punto saldría en u, y no se pueden sumar");
  assert.equal(porQueNoSeMarca(sinMedir, "punto", []), "");
  assert.equal(porQueNoSeMarca({ id: 9, estado: "anulado" }, "zona"), "está anulado");
  assert.equal(porQueNoSeMarca(null, "zona"), "");
  // La base lo rechaza igual, con las mismas palabras.
  assert.match(leer("../supabase/migrations/528_materiales_donde_va.sql"),
    /raise exception 'Este material ya está marcado en %: con esta herramienta saldría en %, y no se pueden sumar\.', otra, public\.material_unidad_de\(p_tipo\);/);
});

test("cada material tiene su color, siempre el mismo, y en el plano va lo último de su código", () => {
  assert.equal(COLORES.length, 10);
  assert.equal(new Set(COLORES).size, 10);
  assert.equal(colorDe({ numero: 12 }), COLORES[2]);
  assert.equal(colorDe({ numero: 3 }), colorDe({ numero: 13 }));
  assert.equal(colorDe({}), COLORES[0]);
  assert.equal(numeroCorto({ codigo: "RBG-MAT-007", numero: 7 }), "007");
  assert.equal(numeroCorto({ numero: 7 }), "7");
});

// ── La versión del plano ──

test("nada cambia solo: si llega una versión nueva del plano, lo marcado sigue sobre la que se marcó, y se avisa", () => {
  const r1 = { id: 3011, revision: "1" }, r2v = { id: 3012, revision: "2" };
  const plano = { id: 301, codigo: "RBG-ARQ-101", vigente: r2v, revisiones: [r2v, r1] };
  // Marcado sobre la rev. 1 y ya hay rev. 2: se sigue sobre la 1.
  assert.deepEqual(versionParaMarcar(plano, 3011), { revision: r1, vigente: r2v, vieja: true });
  // Marcado sobre la vigente: nada que avisar.
  assert.deepEqual(versionParaMarcar(plano, 3012), { revision: r2v, vigente: r2v, vieja: false });
  // Sin nada marcado: la vigente.
  assert.deepEqual(versionParaMarcar(plano, null), { revision: r2v, vigente: r2v, vieja: false });
  // La versión marcada no llegó (un cargo que no ve las anteriores): no se inventa; se cae en la vigente.
  assert.deepEqual(versionParaMarcar({ ...plano, revisiones: [r2v] }, 3011), { revision: r2v, vigente: r2v, vieja: false });
  assert.equal(versionViejaDice("1", "2"), "marcado sobre la rev. 1; ya hay rev. 2");
  assert.equal(versionViejaDice("B", "A", false), "marcado sobre la rev. B; la vigente es la rev. A", "si se anuló la última, la vigente no es más nueva");
  // La base no deja marcar un plano sobre dos versiones a la vez.
  assert.match(leer("../supabase/migrations/528_materiales_donde_va.sql"), /if otra is not null then raise exception 'Este plano ya está marcado sobre la rev\. %: se sigue marcando ahí\.', otra; end if;/);
});

test("al elegir el plano se ve cuánto tiene marcado cada uno: las marcas sin contar los descuentos, y de cuántos materiales", () => {
  const r1 = { id: 3011, revision: "1" }, r2v = { id: 3012, revision: "2" };
  const documentos = [
    { id: 301, codigo: "RBG-ARQ-101", vigente: r2v, revisiones: [r2v, r1] },
    { id: 302, codigo: "RBG-ARQ-102", vigente: { id: 3021, revision: "1" }, revisiones: [{ id: 3021, revision: "1" }] },
  ];
  const marcas = [
    { id: 1, material_id: 7, documento_id: 301, revision_id: 3011, hoja: 1, descuenta_de: null },
    { id: 2, material_id: 7, documento_id: 301, revision_id: 3011, hoja: 1, descuenta_de: 1 },
    { id: 3, material_id: 8, documento_id: 301, revision_id: 3011, hoja: 1, descuenta_de: null },
    { id: 4, material_id: 8, documento_id: 301, revision_id: 3011, hoja: 2, descuenta_de: null },
  ];
  const escalas = [{ id: 1, documento_id: 301, revision_id: 3011, hoja: 1 }, { id: 2, documento_id: 301, revision_id: 3012, hoja: 1 }, { id: 3, documento_id: 301, revision_id: 3011, hoja: 2 }];
  const planos = planosParaMarcar(documentos, marcas, escalas);
  assert.deepEqual(planos.map(p => [p.documento.id, p.revision.id, p.vieja, p.marcas, p.materiales, p.hojasConEscala]),
    [[301, 3011, true, 3, 2, 2], [302, 3021, false, 0, 0, 0]]);
  assert.equal(marcadoDice(0, 0), "sin marcar");
  assert.equal(marcadoDice(1, 1), "1 marca");
  assert.equal(marcadoDice(3, 1), "3 marcas");
  assert.equal(marcadoDice(6, 4), "6 marcas de 4 materiales");
});

// ── La cantidad final: la escrita a mano o la medida en el plano ──

const soloMano = { cantidad_final: 27.2, cantidad_unidad: "m²", cantidad_origen: "mano", cantidad_nombre: "Hernán Cueva", medido: null, medido_unidad: null, medido_sin_medir: 0, cantidad_vale: null };
const soloPlano = { cantidad_final: null, cantidad_unidad: null, medido: 23.02, medido_unidad: "m²", medido_sin_medir: 0, cantidad_vale: null };
const lasDos = vale => ({ ...soloMano, medido: 23.02, medido_unidad: "m²", medido_sin_medir: 0, cantidad_vale: vale });

test("la cantidad final es la escrita a mano o la medida en el plano: con una sola, esa; con las dos, la que eligió una persona", () => {
  assert.deepEqual(laFinalDe(soloMano), { origen: "mano", cantidad: 27.2, unidad: "m²", mano: { cantidad: 27.2, unidad: "m²" }, plano: null, hayDos: false });
  assert.deepEqual(laFinalDe(soloPlano), { origen: "plano", cantidad: 23.02, unidad: "m²", mano: null, plano: { cantidad: 23.02, unidad: "m²", sinMedir: 0 }, hayDos: false });
  assert.equal(laFinalDe(lasDos("plano")).origen, "plano");
  assert.equal(laFinalDe(lasDos("plano")).cantidad, 23.02);
  assert.equal(laFinalDe(lasDos("mano")).origen, "mano");
  assert.equal(laFinalDe(lasDos("mano")).cantidad, 27.2);
  assert.equal(laFinalDe(lasDos("mano")).hayDos, true);
  // Ninguna pisa a la otra: las dos siguen a la vista, valga la que valga.
  for (const vale of ["mano", "plano"]) {
    assert.deepEqual(laFinalDe(lasDos(vale)).mano, { cantidad: 27.2, unidad: "m²" });
    assert.deepEqual(laFinalDe(lasDos(vale)).plano, { cantidad: 23.02, unidad: "m²", sinMedir: 0 });
  }
  // Sin ninguna, no hay final: no es cero.
  assert.deepEqual(laFinalDe({}), { origen: "", cantidad: null, unidad: "", mano: null, plano: null, hayDos: false });
  assert.deepEqual(laFinalDe(null), { origen: "", cantidad: null, unidad: "", mano: null, plano: null, hayDos: false });
  // Un cero escrito a mano es una cantidad: no es «sin cantidad».
  assert.equal(laFinalDe({ cantidad_final: 0, cantidad_unidad: "u" }).origen, "mano");
});

test("la final se dice como es: la escrita, como se escribió; la medida, siempre con dos decimales", () => {
  assert.equal(finalDice(soloMano), "27,2 m²");
  assert.equal(finalDice(soloPlano), "23,02 m²");
  assert.equal(finalDice({ ...soloPlano, medido: 4.8 }), "4,80 m²");
  assert.equal(finalDice({ ...soloPlano, medido: 3, medido_unidad: "u" }), "3 u");
  assert.equal(finalDice(lasDos("plano")), "23,02 m²");
  assert.equal(finalDice(lasDos("mano")), "27,2 m²");
  assert.equal(finalDice({}), "");
  // De dónde sale.
  assert.equal(deDondeSaleDice(soloPlano), "medida en el plano");
  assert.equal(deDondeSaleDice(soloMano), "a mano · la escribió Hernán Cueva");
  assert.equal(deDondeSaleDice({}), "");
  // La que no vale queda a la vista.
  assert.equal(laOtraDice(lasDos("plano")), "escrita a mano: 27,2 m²");
  assert.equal(laOtraDice(lasDos("mano")), "medida en el plano: 23,02 m²");
  assert.equal(laOtraDice(soloMano), "");
  assert.equal(laOtraDice(soloPlano), "");
  // Lo de la primera parte no cambió: «a mano» sigue diciendo quién la escribió.
  assert.deepEqual(ORIGENES, { mano: "a mano", plano: "del plano", revit: "de Revit" });
  assert.equal(origenDice(soloMano), "a mano · la escribió Hernán Cueva");
});

test("la primera vez que hay las dos, sigue valiendo la que ya estaba hasta que una persona elija: lo anota la base", () => {
  const sql = leer("../supabase/migrations/528_materiales_donde_va.sql");
  assert.match(sql, /vale := m\.cantidad_vale;\s+if m\.cantidad_final is null or suma is null then\s+vale := null;\s+elsif vale is null then\s+vale := case when p_llego = 'mano' then 'plano' else 'mano' end;\s+end if;/);
  // Escribir a mano avisa que la que llega es la de mano; marcar, mover, borrar y dar la escala, la del plano.
  assert.match(sql, /return public\.material_cuadrar\(m\.id, 'mano'\);/);
  assert.equal((sql.match(/perform public\.material_cuadrar\([a-z_.]+, 'plano'\);/g) || []).length, 3, "al marcar, al cambiar una marca y al dar la escala");
  assert.match(sql, /return public\.material_cuadrar\(fila\.material_id, 'plano'\);|perform public\.material_cuadrar\(fila\.material_id, 'plano'\);/);
  // Solo se elige cuando hay las dos, y la base no guarda una elección sin ellas.
  assert.match(sql, /cantidad_vale is null\s+or \(cantidad_vale in \('mano', 'plano'\) and cantidad_final is not null and medido is not null\)\);/);
  assert.match(sql, /raise exception 'Para elegir hacen falta las dos: la escrita a mano y la medida en el plano\.';/);
  // Si en la pantalla llegara sin elegir (no debería), vale la de mano: la que ya estaba en la primera parte.
  assert.equal(laFinalDe(lasDos(null)).origen, "mano");
});

test("una suma del plano con marcas sin medir está a medias: se dice cuántas faltan y no se compara con el presupuesto", () => {
  assert.equal(faltanMedirDice(0), "");
  assert.equal(faltanMedirDice(1), "falta medir 1 marca");
  assert.equal(faltanMedirDice(3), "faltan medir 3 marcas");
  const aMedias = { ...soloPlano, medido_sin_medir: 2 };
  assert.equal(aMediasDice(aMedias), "faltan medir 2 marcas");
  assert.equal(aMediasDice(soloPlano), "");
  assert.equal(deDondeSaleDice(aMedias), "medida en el plano · faltan medir 2 marcas");
  // Si la final es la escrita a mano, lo que le falta al plano no es de la final: se dice al lado de la otra.
  assert.equal(aMediasDice({ ...lasDos("mano"), medido_sin_medir: 1 }), "");
  assert.equal(laOtraDice({ ...lasDos("mano"), medido_sin_medir: 1 }), "medida en el plano: 23,02 m² · falta medir 1 marca");
  // Marcado pero todavía sin ninguna medida: no hay número, y se dice por qué.
  const soloMarcado = { cantidad_final: null, medido: null, medido_unidad: null, medido_sin_medir: 1 };
  assert.equal(finalDice(soloMarcado), "");
  assert.equal(soloMarcadoDice(soloMarcado), "marcado en el plano · falta medir 1 marca");
  assert.equal(soloMarcadoDice({ ...soloMarcado, medido_sin_medir: 4 }), "marcado en el plano · faltan medir 4 marcas");
  assert.equal(soloMarcadoDice(aMedias), "", "con algo medido ya hay número, y lo que falta va al lado");
  assert.equal(soloMarcadoDice(soloMano), "");
  assert.equal(soloMarcadoDice({}), "");
  // Contra el presupuesto: entera se compara; a medias, no.
  const referencia = { sumas: [{ unidad: "m2", cantidad: 25.6 }] };
  assert.equal(diferenciaDice(soloPlano, referencia), "la final es 2,58 m² menos");
  assert.equal(r2(25.6 - 23.02), 2.58);
  assert.equal(diferenciaDice(aMedias, referencia), "");
  assert.equal(diferenciaDice(lasDos("mano"), referencia), "la final es 1,6 m² más");
  assert.equal(diferenciaDice({ ...lasDos("mano"), medido_sin_medir: 2 }, referencia), "la final es 1,6 m² más", "lo que le falta al plano no frena a la escrita a mano");
  assert.equal(diferenciaDice({ ...soloPlano, medido: 25.6 }, referencia), "igual a la del presupuesto");
  // Otra unidad, o un presupuesto con dos unidades: no se compara nada.
  assert.equal(diferenciaDice({ ...soloPlano, medido: 18, medido_unidad: "m" }, referencia), "");
  assert.equal(diferenciaDice(soloPlano, { sumas: [{ unidad: "m2", cantidad: 25.6 }, { unidad: "u", cantidad: 4 }] }), "");
});

test("elegir cuál vale queda en la historia, con las dos cantidades a la vista", () => {
  const mano = JSON.stringify({ cantidad: 27.2, unidad: "m²", origen: "mano" });
  const plano = JSON.stringify({ cantidad: 23.02, unidad: "m²", origen: "plano" });
  assert.equal(movimientoDice({ que: "cantidad", de: mano, a: plano, detalle: "Vale la medida en el plano" }),
    "eligió cuál es la cantidad final: la medida en el plano, 23,02 m² (la otra, 27,2 m², queda a la vista)");
  assert.equal(movimientoDice({ que: "cantidad", de: plano, a: mano, detalle: "Vale la escrita a mano" }),
    "eligió cuál es la cantidad final: la escrita a mano, 27,2 m² (la otra, 23,02 m², queda a la vista)");
  // Lo de la primera parte sigue igual: una nota que no es una elección no se toma por una.
  assert.equal(movimientoDice({ que: "cantidad", de: JSON.stringify({ cantidad: null }), a: mano, detalle: "medida en obra" }), "anotó la cantidad final: 27,2 m²");
  // La base escribe esas mismas dos frases, y no junta una elección con lo que se escribe después.
  const sql = leer("../supabase/migrations/528_materiales_donde_va.sql");
  assert.match(sql, /case when p_vale = 'plano' then 'Vale la medida en el plano' else 'Vale la escrita a mano' end, firma\.id, firma\.nombre\);/);
  assert.match(sql, /and ultimo\.detalle is distinct from 'Vale la medida en el plano' and ultimo\.detalle is distinct from 'Vale la escrita a mano' then/);
});

test("en los PDF sale la final que vale, con lo que le falta medir; y la otra, dicha como la que no vale", () => {
  const base = { id: 7, lead_id: 40, numero: 3, codigo: "RBG-MAT-003", nombre: "Porcelanato 60×60", estado: "por_presentar", con_cliente: false, presentacion_numero: 0, creado_nombre: "Hernán Cueva", created_at: "2026-12-15T15:00:00Z" };
  const fila = m => listaDeMateriales({ materiales: [{ ...base, ...m }], proyecto: "Residencia", hoy: "2026-12-28" }).filas[0].at(-1);
  assert.equal(fila(soloMano), "27,2 m²");
  assert.equal(fila(soloPlano), "23,02 m²");
  assert.equal(fila({ ...soloPlano, medido_sin_medir: 2 }), "23,02 m²\nfaltan medir 2 marcas");
  assert.equal(fila(lasDos("plano")), "23,02 m²");
  assert.equal(fila({}), "");
  const dato = (m, cual) => (constanciaDeMaterial({ material: { ...base, ...m }, hoy: "2026-12-28" }).datos.find(d => d[0] === cual) || [])[1];
  assert.equal(dato(soloPlano, "Cantidad final"), "23,02 m² · medida en el plano");
  assert.equal(dato({ ...soloPlano, medido_sin_medir: 1 }, "Cantidad final"), "23,02 m² · medida en el plano · falta medir 1 marca");
  assert.equal(dato(lasDos("plano"), "Cantidad final"), "23,02 m² · medida en el plano");
  assert.equal(dato(lasDos("plano"), "La otra cantidad"), "escrita a mano: 27,2 m² · queda a la vista: no es la que vale");
  assert.equal(dato(lasDos("mano"), "La otra cantidad"), "medida en el plano: 23,02 m² · queda a la vista: no es la que vale");
  assert.equal(dato(soloMano, "La otra cantidad"), undefined);
});

// ── La base ──

/** Los nombres de los parámetros de una función, leídos de la migración. */
function parametrosDe(sql, funcion) {
  const hallado = sql.match(new RegExp(`create or replace function public\\.${funcion}\\(([\\s\\S]*?)\\)\\s+returns`));
  assert.ok(hallado, `la 528 define ${funcion}`);
  return [...hallado[1].matchAll(/\b(p_[a-z0-9_]+)\s+[a-z]/g)].map(x => x[1]);
}

test("la base: las dos tablas nacen protegidas y con su organización; se leen por el cargo y solo se escriben por sus funciones", () => {
  const sql = leer("../supabase/migrations/528_materiales_donde_va.sql");
  for (const tabla of ["material_escalas", "material_marcas"]) {
    assert.match(sql, new RegExp(`create table if not exists public\\.${tabla} \\(\\s+id\\s+bigserial primary key,\\s+organizacion_id\\s+bigint not null default public\\.organizacion_actual\\(\\) references public\\.organizaciones\\(id\\),`), tabla);
    assert.match(sql, new RegExp(`alter table public\\.${tabla} enable row level security;`), tabla);
    // Una sola regla, de lectura: ve la marca quien ve su documento.
    assert.equal((sql.match(new RegExp(`create policy "[^"]+" on public\\.${tabla} `, "g")) || []).length, 1, tabla);
    assert.match(sql, new RegExp(`create policy "quien ve el plano" on public\\.${tabla} for select to authenticated\\s+using \\(exists \\(select 1 from public\\.documentos d where d\\.id = documento_id\\)\\);`), tabla);
  }
  // Y el documento lo ve quien tiene el cargo (502): por eso alcanza con preguntar por él.
  assert.match(leer("../supabase/migrations/502_quien_ve_cada_documento.sql"), /using \(public\.cde_ve\(cargos\)\) with check \(public\.cde_ve\(cargos\)\);/);
  assert.doesNotMatch(sql, /for (insert|update|delete|all) to/);
  assert.match(sql, /revoke all on public\.material_escalas, public\.material_marcas from public, anon, authenticated;\s+grant select on public\.material_escalas, public\.material_marcas to authenticated;/);
  assert.doesNotMatch(sql, /grant [^;]*\b(insert|update|delete)\b[^;]* to (authenticated|anon|public)/);
  assert.doesNotMatch(sql, /to anon\b/);
  // Las funciones de adentro no se pueden llamar desde la pantalla.
  for (const f of ["material_unidad_de", "material_puntos", "material_medir", "material_largo", "material_cuadrar", "material_hoja_de_a_uno", "material_plano", "material_marca_tomar"]) {
    assert.match(sql, new RegExp(`revoke all on function public\\.${f}\\([^)]*\\) from public, anon, authenticated;`), f);
    assert.match(sql, new RegExp(`grant execute on function public\\.${f}\\([^)]*\\) to service_role;`), f);
    assert.doesNotMatch(sql, new RegExp(`grant execute on function public\\.${f}\\([^)]*\\) to authenticated`), f);
  }
  // Las de la pantalla, solo con la sesión iniciada.
  for (const f of ["material_escala_poner", "material_marcar", "material_marca_cambiar", "material_marca_borrar", "material_cantidad", "material_cantidad_vale", "material_marcas_viejas"]) {
    assert.match(sql, new RegExp(`revoke all on function public\\.${f}\\([^)]*\\) from public, anon;`), f);
    assert.match(sql, new RegExp(`grant execute on function public\\.${f}\\([^)]*\\) to authenticated, service_role;`), f);
  }
  // Las que escriben corren con los permisos de la función y con el camino de búsqueda fijo.
  for (const f of ["material_escala_poner", "material_marcar", "material_marca_cambiar", "material_marca_borrar", "material_cantidad", "material_cantidad_vale"]) {
    const desde = sql.indexOf(`create or replace function public.${f}(`);
    assert.match(sql.slice(desde, sql.indexOf("$$", desde)), /language plpgsql security definer set search_path = public/, f);
  }
  // La de lectura para la lista corre con los permisos de quien la llama: de un plano que su cargo no ve, no dice nada.
  const viejas = sql.slice(sql.indexOf("create or replace function public.material_marcas_viejas("));
  assert.doesNotMatch(viejas.slice(0, viejas.indexOf("$$;")), /security definer/);
  // Quien marca tiene que ver el plano; y un plano de otro proyecto no se marca.
  assert.match(sql, /if public\.material_desde_la_app\(\) and not public\.cde_ve\(d\.cargos\) then raise exception 'Tu cargo no ve este plano\.'; end if;/);
  assert.match(sql, /if d\.lead_id is distinct from m\.lead_id then raise exception 'Ese plano es de otro proyecto\.'; end if;/);
  assert.match(sql, /if r\.anulada_at is not null then raise exception 'Esa versión del plano se anuló en Documentos\.'; end if;/);
});

test("la migración 528 es del CDE, se puede correr más de una vez y no toca lo de otros", () => {
  const sql = leer("../supabase/migrations/528_materiales_donde_va.sql");
  // Nada se borra ni se cambia de lo que ya existe: tablas nuevas, columnas nuevas vacías y funciones.
  assert.doesNotMatch(sql, /drop table|drop column|truncate|delete from public\.(?!material_marcas)/);
  assert.doesNotMatch(sql, /cronograma|liq_|ordenes_cambio|planillas/);
  assert.equal((sql.match(/create table (?!if not exists)/g) || []).length, 0);
  assert.equal((sql.match(/add column (?!if not exists)/g) || []).length, 0);
  assert.equal((sql.match(/create function /g) || []).length, 0, "todas con «create or replace»");
  assert.equal((sql.match(/create policy "/g) || []).length, (sql.match(/drop policy if exists "/g) || []).length, "cada regla se quita antes de volver a crearla");
  assert.equal((sql.match(/add constraint /g) || []).length, (sql.match(/drop constraint if exists /g) || []).length);
  // A `materiales` solo le agrega cinco columnas, vacías.
  assert.deepEqual([...sql.matchAll(/alter table public\.materiales add column if not exists (\w+)/g)].map(x => x[1]), ["medido", "medido_unidad", "medido_sin_medir", "medido_at", "cantidad_vale"]);
  // De a uno por hoja: la escala y las marcas de una hoja no se cruzan.
  assert.match(sql, /select pg_advisory_xact_lock\(hashtextextended\('material_hoja:' \|\| p_revision::text \|\| ':' \|\| p_hoja::text, 0\)\);/);
  // Al cambiar la escala, lo ya marcado en esa hoja se calcula de nuevo.
  assert.match(sql, /update public\.material_marcas mm\s+set largo = public\.material_largo\(mm\.tipo, mm\.puntos, e\.proporcion, e\.metros_por_ancho\),\s+medida = public\.material_medir\(mm\.tipo, mm\.puntos, mm\.alto, e\.proporcion, e\.metros_por_ancho\), updated_at = now\(\)\s+where mm\.revision_id = p_revision and mm\.hoja = p_hoja;/);
  // Una escala por hoja de cada versión.
  assert.match(sql, /unique \(revision_id, hoja\)/);
  assert.match(sql, /on conflict \(revision_id, hoja\) do update/);
});

test("la pantalla le manda a cada función de la base los parámetros que la función tiene, con su nombre", () => {
  const sql = leer("../supabase/migrations/528_materiales_donde_va.sql");
  const datos = leer("../src/modules/materiales/plano/datosDelPlano.js");
  const FIRMA = ["p_autor_id", "p_autor_nombre"];
  const llamadas = {
    material_escala_poner: ["p_documento", "p_revision", "p_hoja", "p_x1", "p_y1", "p_x2", "p_y2", "p_medida", "p_proporcion", "p_ancho_pt"],
    material_marcar: ["p_material", "p_documento", "p_revision", "p_hoja", "p_tipo", "p_puntos", "p_alto", "p_descuenta_de", "p_nombre"],
    material_marca_cambiar: ["p_marca", "p_puntos", "p_alto", "p_nombre"],
    material_marca_borrar: ["p_marca"],
    material_cantidad_vale: ["p_material", "p_vale"],
  };
  for (const [funcion, manda] of Object.entries(llamadas)) {
    const desde = datos.indexOf(`llamar("${funcion}", {`);
    assert.ok(desde >= 0, `la pantalla llama a ${funcion}`);
    const cuerpo = datos.slice(desde, datos.indexOf("});", desde));
    const enviados = [...new Set([...cuerpo.matchAll(/\b(p_[a-z0-9_]+):/g)].map(x => x[1]))];
    assert.deepEqual(enviados, manda, `${funcion}: lo que manda la pantalla`);
    assert.match(cuerpo, /\.\.\.firma\(quien\)/, `${funcion}: va firmada`);
    assert.deepEqual(parametrosDe(sql, funcion), [...manda, ...FIRMA], `${funcion}: lo que espera la base`);
  }
  assert.match(datos, /const firma = quien => \(\{ p_autor_id: quien\?\.id \?\? null, p_autor_nombre: quien\?\.name \|\| null \}\);/);
  assert.match(datos, /supabase\.rpc\("material_marcas_viejas", \{ p_leads: ids \}\)/);
  assert.deepEqual(parametrosDe(sql, "material_marcas_viejas"), ["p_leads"]);
});

// ── El armado ──

test("las tablas del plano no se escriben a mano desde la pantalla: todo cambio pasa por una función de la base", () => {
  const archivos = ["datosDelPlano.js", "PlanoDeMateriales.jsx", "DondeVa.jsx", "MedidoEnElPlano.jsx", "TarjetaDeMarca.jsx", "LoMarcado.jsx", "ElegirMaterial.jsx", "CapaDeMateriales.jsx", "useHoja.js", "medicion.js"];
  // La base se toca en un solo archivo.
  for (const archivo of archivos) {
    if (archivo !== "datosDelPlano.js") assert.doesNotMatch(leer(`../src/modules/materiales/plano/${archivo}`), /supabase/, archivo);
  }
  const datos = leer("../src/modules/materiales/plano/datosDelPlano.js");
  assert.doesNotMatch(datos, /\.(insert|update|upsert|delete)\(/);
  assert.equal((datos.match(/supabase\.from\("material_(marcas|escalas)"\)\.select\(/g) || []).length, (datos.match(/supabase\.from\("material_(marcas|escalas)"\)/g) || []).length, "de esas dos tablas solo se lee");
  assert.equal((datos.match(/supabase\.rpc\(/g) || []).length, 2, "un solo lugar para escribir (`llamar`) y la lectura de las versiones viejas");
  // Las cuentas (medicion.js) no saben de pantallas ni de la base: se pueden probar solas.
  assert.doesNotMatch(leer("../src/modules/materiales/plano/medicion.js"), /^import /m);
  // En una base sin la 528 se dice qué falta, y el aviso de la lista —un adorno— no frena nada.
  assert.match(datos, /export const SIN_DONDE_VA = "Falta la migración 528 del CDE en esta base\.";/);
  assert.match(datos, /const \{ data, error \} = await supabase\.rpc\("material_marcas_viejas", \{ p_leads: ids \}\);\s+if \(error\) return \{\};/);
  // Nunca `select *` de más: de los materiales, solo lo que hace falta para marcar.
  assert.match(datos, /const MATERIAL = "id,lead_id,numero,codigo,nombre,estado,cantidad_final,cantidad_unidad,cantidad_vale,medido,medido_unidad,medido_sin_medir";/);
});

test("lo que se cambia de una marca parte de lo último que contestó la base: el alto y el nombre, escritos de seguido, no se pisan", () => {
  // La función de la base REEMPLAZA el alto y el nombre por lo que le llega: por eso la pantalla le manda siempre los dos.
  const sql = leer("../supabase/migrations/528_materiales_donde_va.sql");
  assert.match(sql, /set puntos = v_puntos, alto = v_alto, nombre = v_nombre,/);
  const datos = leer("../src/modules/materiales/plano/datosDelPlano.js");
  assert.match(datos, /p_alto: "alto" in cambio \? cambio\.alto : marca\.alto \?\? null,\s+p_nombre: "nombre" in cambio \? cambio\.nombre : marca\.nombre \?\? null,/);
  // Y la marca que se le pasa es la que anotó la última respuesta de la base, no la que había en la pantalla al
  // tocar: si no, escribir el alto y tocar «puerta» enseguida borraba el alto.
  const visor = leer("../src/modules/materiales/plano/PlanoDeMateriales.jsx");
  assert.match(visor, /const sabidas = useRef\(new Map\(\)\);/);
  assert.match(visor, /const ponerMarca = marca => \{ sabidas\.current\.set\(marca\.id, marca\); verMarca\(marca\); \};/);
  assert.match(visor, /const laSabida = marca => sabidas\.current\.get\(marca\.id\) \|\| marca;/);
  assert.match(visor, /const r = await cambiarMarca\(laSabida\(marca\), cambio, quien\);/);
  assert.match(visor, /const r = await cambiarMarca\(laSabida\(marca\), \{ puntos \}, quien\);/);
  assert.equal((visor.match(/cambiarMarca\(/g) || []).length, 2, "no hay otro camino para cambiar una marca");
  // Se guarda de a una cosa por vez, en el orden en que se hizo.
  assert.match(visor, /const hecha = cola\.current\.then\(tarea\)\.catch\(\(\) => \{ setAviso\("No se pudo guardar\. Probá de nuevo\."\); \}\)\.finally\(\(\) => setGuardando\(n => n - 1\)\);\s+cola\.current = hecha;/);
});

test("se guarda solo: cada forma terminada se guarda al instante, y cerrar o cambiar de herramienta guarda lo que se estaba dibujando", () => {
  const visor = leer("../src/modules/materiales/plano/PlanoDeMateriales.jsx");
  // Lo que se estaba dibujando queda guardado si ya es una forma; si no, se descarta sin preguntar.
  assert.match(visor, /function soltarTrazo\(\) \{\s+if \(trazo\.length && forma && puntasQueFaltan\(forma, trazo\) === 0\) terminar\(trazo\);\s+else if \(trazo\.length\) setTrazo\(\[\]\);\s+\}/);
  for (const donde of ["function ponerHerramienta(cual) {", "function elegirMaterial(m) {", "function irALaHoja(n) {", "function descontarDe(marca) {", "function elegirDeLaLista(marca) {", "async function guardarLoPendiente() {"]) {
    const desde = visor.indexOf(donde);
    assert.ok(desde >= 0, donde);
    assert.match(visor.slice(desde, desde + donde.length + 40), /\{\s+soltarTrazo\(\);/, donde);
  }
  // Cerrar guarda lo pendiente y espera a que termine lo que se está guardando. Lo mismo antes de pasar lo marcado a una versión nueva y de ir al antes y el después.
  assert.match(visor, /async function guardarLoPendiente\(\) \{[\s\S]{0,400}await cola\.current;\s+\}/);
  assert.match(visor, /async function cerrar\(\) \{\s+await guardarLoPendiente\(\);\s+onCerrar\?\.\(huboCambio\.current\);/);
  assert.match(visor, /async function pasar\(\) \{[\s\S]{0,200}await guardarLoPendiente\(\);/);
  assert.match(visor, /async function verAntesYDespues\(\) \{\s+await guardarLoPendiente\(\);/);
  // Un punto se guarda con su toque; no hay un botón «Guardar» para las marcas.
  assert.match(visor, /if \(forma === "punto"\) \{ guardarPunto\(afinado\); return; \}/);
  assert.doesNotMatch(visor, />\s*Guardar\s*</, "el único «Guardar» es el de la escala, que dice qué guarda");
  assert.match(visor, /Guardar la escala/);
  // El alto de la pared se guarda solo mientras se escribe, y al salir del casillero o cerrarse la tarjeta.
  const tarjeta = leer("../src/modules/materiales/plano/TarjetaDeMarca.jsx");
  assert.match(tarjeta, /setTimeout\(/);
  assert.match(tarjeta, /onBlur=/);
});

test("un toque marca y un arrastre mueve el plano; una punta solo se arrastra con «Elegir»", () => {
  const visor = leer("../src/modules/materiales/plano/PlanoDeMateriales.jsx");
  assert.match(visor, /alAgarrar: \(p, tipo\) => \{\s+if \(!sePuedeMarcar \|\| herramienta !== ELEGIR \|\| !marcaElegida\) return false;/);
  // La tarjeta lo dice cuando hay otra herramienta puesta.
  assert.match(visor, /seCorrige=\{herramienta === ELEGIR\}/);
  assert.match(leer("../src/modules/materiales/plano/TarjetaDeMarca.jsx"), /\{seCorrige \? "" : "tocá «Elegir» y "\}/);
  // Si la base no acepta la punta movida, vuelve a donde estaba.
  assert.match(visor, /if \(r\.error\) \{ setAviso\(r\.error\); verMarca\(laSabida\(marca\)\); return; \}/);
  // Con varias marcas encimadas, el toque siguiente elige la otra.
  assert.match(visor, /setElegida\(tocadas\[\(tocadas\.findIndex\(m => m\.id === elegida\) \+ 1\) % tocadas\.length\]\.id\);/);
  // Los gestos son los de Observaciones (se llaman, no se copian): pellizco, arrastre, rueda.
  const hoja = leer("../src/modules/materiales/plano/useHoja.js");
  assert.match(hoja, /from "\.\.\/\.\.\/observaciones\/planos\/marcas";/);
  assert.match(hoja, /from "\.\.\/\.\.\/observaciones\/planos\/gestos";/);
  assert.match(hoja, /if \(corrio \|\| \(e\.pointerType === "mouse" && e\.button === 1\)\) return;/, "si se arrastró el plano, no fue un toque");
  assert.match(hoja, /if \(p\.freno \|\| gesto\.current\.huboPellizco \|\| punteros\.current\.size\) return;/, "después de un pellizco, levantar el dedo no marca");
});

test("la tira que dice qué hacer tiene su lugar fijo: el plano no se corre solo bajo el dedo", () => {
  const visor = leer("../src/modules/materiales/plano/PlanoDeMateriales.jsx");
  assert.match(visor, /const ALTO_DE_QUE_HACER = 44;/);
  // Siempre está, con el mismo alto; si el texto no entra, crece por encima del plano y no lo empuja.
  assert.match(visor, /<div className="que-hacer" style=\{\{ position: "relative", height: ALTO_DE_QUE_HACER, flexShrink: 0, zIndex: 4 \}\}>\s+<div style=\{\{ \.\.\.tira, position: "absolute", top: 0, left: 0, right: 0, minHeight: ALTO_DE_QUE_HACER,/);
  assert.doesNotMatch(visor, /\{[a-zA-Z!&| ]+&& \(?\s*<div className="que-hacer"/, "no aparece y desaparece");
  // Un aviso de error flota sobre el plano: tampoco lo empuja.
  assert.match(visor, /className="aviso-del-plano"[^>]*position: "absolute"/);
});

test("quién marca: quien entra al proyecto. Quien no ve las versiones anteriores no ve lo marcado sobre una", () => {
  const lista = leer("../src/modules/materiales/ModuloMateriales.jsx");
  assert.match(lista, /puede=\{!!nivelProyecto\(dondeVa\.leadId\)\} verAnteriores=\{verAnteriores\} pedido=\{dondeVa\.pedido\} onCerrar=\{cerrarDondeVa\} \/>/);
  assert.match(lista, /const verAnteriores = currentUser\?\.role === "owner" \|\| !!puede\?\.\("cde\.anteriores"\);/);
  const visor = leer("../src/modules/materiales/plano/PlanoDeMateriales.jsx");
  // (Desde la 529, también si lo pasado quedó sobre una versión que ya no es la vigente.)
  assert.match(visor, /const noLaVe = \(vieja \|\| pasadaVieja\) && !verAnteriores;/);
  assert.match(visor, /const sePuedeMarcar = puede && listo && !noLaVe && !!dibujo && proporcion > 0;/);
  assert.match(visor, /if \(herramienta === ESCALA && puede\) \{ tocarConLaRegla\(punto, tipo, ancho\); return; \}/);
  assert.match(visor, /Lo marcado de este plano está sobre la rev\. \$\{revisionRef\.current\?\.revision\}, una versión anterior que tu cargo no ve\./);
  // La aplicación le pasa al módulo con qué mirar los permisos.
  assert.match(leer("../src/App.jsx"), /<ModuloMateriales currentUser=\{usuario\} users=\{conCde\} nivelProyecto=\{nivelProyecto\} puede=\{puede\} onCambio=\{refrescarMateriales\} \/>/);
});

test("el visor del plano se trae recién al abrirlo, y no se le agrega nada a lo de Observaciones", () => {
  const lista = leer("../src/modules/materiales/ModuloMateriales.jsx");
  assert.match(lista, /const DondeVa = lazy\(\(\) => import\("\.\/plano\/DondeVa"\)\);/);
  assert.doesNotMatch(lista, /^import .*plano\/(DondeVa|PlanoDeMateriales|useHoja|CapaDeMateriales)/m);
  // Lo que la lista trae de entrada del plano son solo datos y textos: nada del lector de PDF.
  for (const archivo of ["datosDelPlano.js", "medicion.js", "MedidoEnElPlano.jsx"]) {
    assert.doesNotMatch(leer(`../src/modules/materiales/plano/${archivo}`), /dibujoDePlano|hojasDePdf|PlanoDeMateriales/, archivo);
  }
  // Se usa lo de Observaciones tal cual está.
  const visor = leer("../src/modules/materiales/plano/PlanoDeMateriales.jsx");
  assert.match(visor, /import \{ abrirPlano \} from "\.\.\/\.\.\/observaciones\/planos\/dibujoDePlano";/);
  assert.match(visor, /import \{ perdonAlTocar, perdonEnLaManija \} from "\.\.\/\.\.\/observaciones\/planos\/marcas";/);
  // Y Observaciones no sabe nada de Materiales.
  for (const archivo of ["VisorDePlano.jsx", "dibujoDePlano.js", "marcas.js", "gestos.js"]) {
    assert.doesNotMatch(leer(`../src/modules/observaciones/planos/${archivo}`), /from "[^"]*materiales/, archivo);
  }
  // Lo único que se le agregó al dibujo del plano: el tamaño del papel, para poder decir «1:50».
  assert.match(leer("../src/modules/observaciones/planos/dibujoDePlano.js"), /anchoPt: papel\.width, altoPt: papel\.height/);
  // Ningún archivo pasa las 1.500 líneas; el visor de Observaciones, que ya era grande, no creció.
  for (const archivo of ["CapaDeMateriales.jsx", "DondeVa.jsx", "ElegirMaterial.jsx", "LoMarcado.jsx", "MedidoEnElPlano.jsx", "PlanoDeMateriales.jsx", "TarjetaDeMarca.jsx", "datosDelPlano.js", "medicion.js", "useHoja.js"]) {
    assert.ok(leer(`../src/modules/materiales/plano/${archivo}`).split("\n").length < 1500, archivo);
  }
  assert.ok(leer("../src/modules/observaciones/planos/VisorDePlano.jsx").split("\n").length <= 1294);
});

test("la lista y la ficha dicen la final que vale, y avisan lo que falta medir y lo marcado sobre una versión anterior", () => {
  const lista = leer("../src/modules/materiales/ModuloMateriales.jsx");
  assert.match(lista, /\{!anulado && \(aMediasDice\(m\) \|\| soloMarcadoDice\(m\)\) && <span className="falta-medir"/);
  assert.match(lista, /versionViejaDice\(/);
  const ficha = leer("../src/modules/materiales/CantidadFinal.jsx");
  assert.match(ficha, /import \{ elegirCualVale \} from "\.\/plano\/datosDelPlano";/);
  assert.match(ficha, /<MedidoEnElPlano material=\{material\} puede=\{puede\} onAbrir=\{onDondeVa\}/);
  // En la ficha, lo marcado sobre una versión anterior se dice en su renglón.
  assert.match(leer("../src/modules/materiales/plano/MedidoEnElPlano.jsx"), /versionViejaDice\(/);
  // El presupuesto no se toca desde acá: ni la pantalla ni la base escriben en él.
  const sql = leer("../supabase/migrations/528_materiales_donde_va.sql");
  assert.doesNotMatch(sql, /update public\.(obra_rubros|presupuesto|obras|rubros)/);
});
