// Cómo se agrupa un presupuesto para imprimirlo: capítulos con sus rubros,
// numerados y sumados.
//
// Vive aparte del documento porque es lo único que se puede probar sin un
// navegador —el otro archivo carga jsPDF y ExcelJS— y porque es el cuello de
// botella de todo lo que sale impreso: lo que esta función no copia, para el
// documento no existe.

import { etiquetaUnidad } from "../../lib/unidades.js";
import { subDe, subcapitulosDe, partesDelCapitulo } from "./subcapitulos.js";

const n = v => Number(v) || 0;
const r2 = v => Math.round(v * 100) / 100;

// LOS RUBROS QUE NO SE COTIZAN.
//
// Un presupuesto de cliente trae rubros que no nos tocan —los pone otro, los
// provee el cliente, falta definirlos— marcados con la nota "NO COTIZA". Se
// quedan en el cuadro, en su lugar y con su número —el cliente los busca
// donde los puso él—, pero en vez de precio dicen NO COTIZA. Y además se
// listan al pie, cada uno con el porqué, que es lo que el cliente necesita
// para saber qué le falta contratar por otro lado.
const NO_COTIZA = /\bno\s+(se\s+)?cotiza(do|da|mos|n)?\b/i;

/** ¿La nota de este rubro dice que no se cotiza? */
export const esNoCotiza = i => NO_COTIZA.test(String(i?.nota || ""));

/** El porqué: lo que dice la nota además de "NO COTIZA". Vacío si no lo dice. */
export function motivoNoCotiza(nota) {
  let m = String(nota || "").replace(NO_COTIZA, " ").replace(/^[\s:;,.\-–—()]+|[\s:;,\-–—(]+$/g, "").replace(/\s+/g, " ").trim();
  // "NO COTIZA (falta diseño)": se fue el paréntesis de apertura, va el de cierre.
  if (m.endsWith(")") && (m.match(/\(/g) || []).length < (m.match(/\)/g) || []).length) m = m.slice(0, -1).trim();
  return m;
}

/**
 * Capítulos con sus rubros, numerados como en pantalla (1, 1.1, 1.2…) y sin
 * capítulos vacíos.
 *
 * CON SUBCAPÍTULOS (Hernán, 2/12/2026) la cuenta es 4 / 4.1 / 4.1.1: los
 * rubros salen en el orden en que se ven —los sueltos, cada subcapítulo con
 * los suyos, y los extras al final—, cada uno dice de qué subcapítulo es, y el
 * capítulo trae `subcapitulos` con lo que suma cada uno. Un subcapítulo sin
 * rubros no sale, igual que un capítulo vacío. La cuenta es la de
 * subcapitulos.js, la misma de la pantalla.
 *
 * @param desde  cuántos capítulos hay antes: el primero de acá es el desde + 1
 */
export function estructura({ capitulos = [], items = [], desde = 0 }) {
  const orden = [...capitulos].sort((a, b) => a.orden - b.orden).map(c => c.nombre);
  // Un rubro cuyo capítulo no está en la lista no se pierde: va al final.
  items.forEach(i => { if (i.capitulo && !orden.includes(i.capitulo)) orden.push(i.capitulo); });
  if (items.some(i => !i.capitulo)) orden.push("");
  const salida = [];
  orden.forEach(nombre => {
    // Los extras van al final del capítulo, debajo de lo pedido, y suman
    // aparte: el capítulo dice cuánto es cada cosa.
    const delCap = items.filter(i => (i.capitulo || "") === nombre);
    if (!delCap.length) return;
    const suma = l => r2(l.reduce((s, i) => s + n(i.total), 0));
    // `desde`: los extras opcionales siguen la cuenta de los capítulos del
    // presupuesto (si son 6, el primer opcional es el 7), como en la pantalla.
    const num = desde + salida.length + 1;
    const cap = capitulos.find(c => c.nombre === nombre) || { nombre };
    // Sin los subcapítulos que no tienen rubros: en el documento no existen,
    // y no se llevan un número. Un extra no cuenta: va con los extras.
    const conRubros = new Set(delCap.filter(i => !i.extra).map(subDe));
    const partes = partesDelCapitulo(num, { ...cap, subcapitulos: subcapitulosDe(cap, delCap).filter(s => conRubros.has(s)) },
      delCap.map(i => (i.extra && subDe(i) ? { ...i, subcapitulo: null } : i)));
    // El número va con el renglón, no con el id: hay rubros que llegan sin id.
    const enFila = partes.filas.filter(f => f.tipo === "rubro");
    const suyos = enFila.map(f => f.item);
    salida.push({
      numero: String(num),
      nombre: nombre || "OTROS",
      subtotal: suma(suyos),
      subtotalBase: suma(suyos.filter(i => !i.extra)),
      subtotalExtras: suma(suyos.filter(i => i.extra)),
      hayExtras: suyos.some(i => i.extra),
      subcapitulos: partes.subcapitulos.filter(s => s.rubros > 0).map(s => ({ numero: s.numero, nombre: s.nombre, subtotal: s.subtotal })),
      rubros: enFila.map(({ item: i, numero }) => ({
        // El id viaja para colgarle al rubro lo que es suyo y no está en la tabla: su foto en el anexo.
        id: i.id ?? null,
        numero, subcapitulo: i.extra ? "" : subDe(i),
        descripcion: i.descripcion || "", unidad: etiquetaUnidad(i.unidad),
        cantidad: n(i.cantidad), precio_unitario: n(i.precio_unitario), total: n(i.total),
        // LA ETAPA Y LA NOTA VIAJAN CON EL RUBRO.
        //
        // Acá se quedaban afuera, y eso rompía dos cosas sin que se notara:
        // el PDF por etapas salía con la columna ETAPA en blanco —el documento
        // decía que el presupuesto se cobra por etapas y después no decía cuál
        // es la de cada renglón, que es justo lo que el cliente va a mirar—, y
        // la advertencia escrita a mano en un rubro no se imprimía nunca,
        // aunque la pantalla de exportar la contara.
        //
        // Las dos las usa `tabla()` más abajo. Lo que esta función no copia,
        // para el documento no existe.
        etapa: String(i.etapa || "").trim(), nota: i.nota || "",
        // Y SU id, que es con lo que el documento sabe de qué rubro es cada
        // nota. Sin él, elegir que una nota no salga no tenía efecto: la
        // pantalla la excluía por id y el documento no tenía ninguno con qué
        // compararlo, así que salían todas igual.
        id: i.id,
        extra: !!i.extra,
        noCotiza: esNoCotiza(i),
        // El rubro que se paga entero en efectivo, o con su propio monto en
        // efectivo (efectivoYFactura.js): solo si lo tiene.
        ...(i.en_efectivo === true ? { en_efectivo: true } : {}),
        ...(i.efectivo_pct != null && i.efectivo_pct !== "" && Number.isFinite(Number(i.efectivo_pct)) ? { efectivo_pct: Number(i.efectivo_pct) } : {}),
      })),
    });
  });
  return salida;
}

/**
 * Los renglones de un capítulo de `estructura()`, en el orden en que se
 * imprimen: antes del primer rubro de cada subcapítulo va su título con lo que
 * suma, y antes del primer extra, el de los extras. Lo usan el PDF, el Excel y
 * la vista previa, para que los tres pongan los títulos en el mismo lugar.
 *
 * @returns [{ tipo: "sub", numero, nombre, subtotal, rubros } | { tipo: "extras", subtotal, rubros } | { tipo: "rubro", r }]
 *          `rubros` es cuántos renglones de rubro vienen debajo de ese título.
 */
export function renglonesDe(c) {
  const salida = [];
  (c.rubros || []).forEach((r, k) => {
    const antes = c.rubros[k - 1];
    if (r.extra && !antes?.extra) {
      salida.push({ tipo: "extras", subtotal: c.subtotalExtras, rubros: c.rubros.filter(x => x.extra).length });
    } else if (!r.extra && r.subcapitulo && r.subcapitulo !== antes?.subcapitulo) {
      const s = (c.subcapitulos || []).find(x => x.nombre === r.subcapitulo);
      salida.push({ tipo: "sub", numero: s?.numero || "", nombre: r.subcapitulo, subtotal: s?.subtotal ?? 0,
        rubros: c.rubros.filter(x => !x.extra && x.subcapitulo === r.subcapitulo).length });
    }
    salida.push({ tipo: "rubro", r });
  });
  return salida;
}

/**
 * Los rubros que no se cotizan, en el orden del presupuesto, con su capítulo
 * y el porqué. Van al pie del cuadro.
 */
export function noCotizados({ capitulos = [], items = [] }) {
  const orden = [...capitulos].sort((a, b) => a.orden - b.orden).map(c => c.nombre);
  const pos = c => { const k = orden.indexOf(c); return k < 0 ? orden.length : k; };
  return items.filter(esNoCotiza)
    .sort((a, b) => (pos(a.capitulo) - pos(b.capitulo)) || (n(a.orden) - n(b.orden)))
    .map(i => ({
      id: i.id, capitulo: i.capitulo || "OTROS", descripcion: i.descripcion || "",
      unidad: etiquetaUnidad(i.unidad), cantidad: n(i.cantidad), total: n(i.total),
      motivo: motivoNoCotiza(i.nota),
    }));
}

// LAS HOJAS DEL EXCEL ORIGINAL.
//
// Un presupuesto que vino en un libro de varias hojas —la casa principal, la
// vivienda del cuidador, las obras exteriores— trae sus capítulos con el
// nombre de la hoja adelante: "CASA PRINCIPAL · OBRAS PRELIMINARES". Cuánto
// cuesta cada hoja es lo primero que pregunta el cliente, y sin esto había que
// sumarlo a mano. El separador es el que pone el lector al importar.
export const SEPARADOR_BLOQUE = " · ";

/** La hoja (o bloque) de un capítulo: lo que va antes de " · ", o "". */
export function bloqueDe(nombre) {
  const t = String(nombre || "");
  const i = t.indexOf(SEPARADOR_BLOQUE);
  return i > 0 ? t.slice(0, i).trim() : "";
}

/**
 * Los capítulos agrupados por hoja —su título general—, con lo que suma cada
 * una. Los capítulos sin título forman su propio grupo ("Otros").
 *
 * ALCANZA CON UN TÍTULO. Se pedían dos, porque un presupuesto importado con
 * una sola hoja no gana nada agrupado. Pero desde que los títulos se crean a
 * mano (Hernán, 7/12/2026, presupuestos/titulos.js) el primero tiene que verse
 * apenas se crea: si no, el capítulo quedaba con «TÍTULO · » pegado al nombre
 * y nada más. Sin ningún título no se agrupa: da null.
 *
 * @param caps [{ nombre, subtotal, subtotalBase?, subtotalExtras? }] en su orden
 * @returns [{ nombre, capitulos: [nombres], subtotal, subtotalBase, subtotalExtras }] o null
 */
export function porBloques(caps = []) {
  const nombres = [...new Set(caps.map(c => bloqueDe(c.nombre)))];
  if (!nombres.some(Boolean)) return null;
  return nombres.map(b => {
    const suyos = caps.filter(c => bloqueDe(c.nombre) === b);
    const suma = k => r2(suyos.reduce((s, c) => s + n(c[k] ?? (k === "subtotalBase" ? c.subtotal : 0)), 0));
    return {
      nombre: b || "Otros", capitulos: suyos.map(c => c.nombre),
      subtotal: suma("subtotal"), subtotalBase: suma("subtotalBase"), subtotalExtras: suma("subtotalExtras"),
    };
  });
}

/**
 * La hoja de un capítulo contando solo SU TRAMO: los capítulos seguidos que
 * son de la misma hoja. Es lo que se escribe en la banda de la hoja y en su
 * subtotal: lo que suman los capítulos que tiene debajo.
 *
 * Con cada hoja junta —lo normal— el tramo es la hoja entera y da lo mismo que
 * porBloques. Pero un capítulo que entra al final, después de las hojas, deja
 * partida a la suya, y la banda volvía a salir encima de ese solo capítulo con
 * la suma de la hoja completa (Hernán, 7/12/2026: «PISCINA está en un capítulo
 * que dice otro y suma 473.000»). Ahora cada parte dice lo suyo.
 *
 * @param caps los mismos que recibe porBloques, en su orden
 * @param k    el lugar del capítulo en esa lista
 * @returns { nombre, capitulos: [nombres], subtotal, subtotalBase, subtotalExtras, desde, hasta }
 */
export function tramoDe(caps = [], k = 0) {
  const b = bloqueDe(caps[k]?.nombre);
  let desde = k, hasta = k;
  while (desde > 0 && bloqueDe(caps[desde - 1].nombre) === b) desde--;
  while (hasta < caps.length - 1 && bloqueDe(caps[hasta + 1].nombre) === b) hasta++;
  const suyos = caps.slice(Math.max(0, desde), hasta + 1);
  const suma = campo => r2(suyos.reduce((s, c) => s + n(c[campo] ?? (campo === "subtotalBase" ? c.subtotal : 0)), 0));
  return {
    nombre: b || "Otros", capitulos: suyos.map(c => c.nombre), desde, hasta,
    subtotal: suma("subtotal"), subtotalBase: suma("subtotalBase"), subtotalExtras: suma("subtotalExtras"),
  };
}
