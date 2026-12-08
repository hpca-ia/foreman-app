// LO QUE NO ESTÁ EN EL PRESUPUESTO ENTRA EN SU CAPÍTULO, COMO VIENE EN EL PAPEL.
//
// Hernán, 7/12/2026, después de llenar un presupuesto con un archivo de más de
// cien renglones repartidos en doce capítulos: «los rubros que no reconoce del
// presupuesto los ingresa como un capítulo de rubros mezclados, debe
// ingresarlos igual, tal como en el presupuesto que ingresa, para no
// confundir». Los 35 renglones que NOVA no encontró entre sus rubros —de
// estructura, de cisterna, de revestimientos, de carpintería— habían quedado
// todos juntos en «COTIZACIÓN PROVEEDOR».
//
// Ahora NOVA dice además bajo qué título está cada renglón en el papel, y cada
// renglón suelto entra:
//
//   · al capítulo del presupuesto que se llama igual (sin mirar mayúsculas ni
//     tildes), AL FINAL de sus rubros, en el orden en que viene en el papel;
//   · si no hay ninguno con ese nombre, a un capítulo nuevo con el título del
//     papel, que entra al final (Hernán, 1/12/2026: lo nuevo entra al final);
//   · y el que no está bajo ningún título, al capítulo que se elija en el
//     panel, como hasta ahora.
//
// Los rubros que el presupuesto ya tenía no se mueven. Sin base de datos:
// recibe lo leído y devuelve qué se escribe.

import { lugarDelRubroNuevo } from "./moverEnGrupo.js";

export const RESTO = "COTIZACIÓN PROVEEDOR";

const limpio = t => String(t ?? "").replace(/\s+/g, " ").trim();
const llano = t => limpio(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
// «3. ESTRUCTURA» y «3 ESTRUCTURA» son ESTRUCTURA: el número lo pone FOREMAN.
const sinNumero = t => t.replace(/^\d+(?:[.-]\d+)*[.):-]?\s+(?=\S)/, "");

/** Lo que se le agrega al pedido de lectura para que NOVA diga bajo qué título está cada renglón. */
export const PEDIDO_DE_CAPITULO = ' ADEMAS, en cada rubro pon "capitulo": el TITULO del capitulo bajo el que esta ese renglon en el documento, '
  + 'copiado tal como esta escrito pero sin su numero (por ejemplo "ESTRUCTURA", "OBRAS PRELIMINARES", "CARPINTERIA"). '
  + 'Todos los renglones que estan bajo un mismo titulo llevan exactamente el mismo texto. '
  + 'Si el documento no tiene titulos pero tiene varias hojas, pon el nombre de la hoja. '
  + 'Si el renglon no esta bajo ningun titulo, pon "". No inventes titulos ni uses el nombre del proveedor.';

/** El título bajo el que está el renglón en el papel, o "" si no trae ninguno. */
export function capituloDelPapel(r) {
  const t = sinNumero(limpio(r?.capitulo));
  return llano(t) ? t : "";
}

/**
 * A dónde entra cada renglón que no está en el presupuesto.
 *
 * @param sueltos    los renglones, ya revisados, en el orden del papel
 * @param capitulos  los del presupuesto: [{ nombre, orden }]
 * @param items      los rubros que el presupuesto ya tiene (para el lugar de cada uno)
 * @param resto      el capítulo de los que no traen título
 * @returns { filas: [{ rubro, capitulo, orden }], capitulos, nuevos: [nombres],
 *            grupos: [{ capitulo, nuevo, sinTitulo: cuántos no traían título, rubros: [los renglones] }],
 *            conTitulo, sinTitulo }
 */
export function planDeSueltos({ sueltos = [], capitulos = [], items = [], resto = RESTO } = {}) {
  const caps = capitulos.map(c => ({ ...c }));
  const porNombre = new Map();
  caps.forEach(c => { const k = llano(c.nombre); if (k && !porNombre.has(k)) porNombre.set(k, c); });
  const nuevos = [], siguiente = new Map(), grupos = new Map();
  let conTitulo = 0, sinTitulo = 0;
  const filas = sueltos.map(r => {
    const titulo = capituloDelPapel(r);
    if (titulo) conTitulo++; else sinTitulo++;
    const pedido = titulo || limpio(resto) || RESTO;
    let cap = porNombre.get(llano(pedido));
    if (!cap) {
      cap = { nombre: pedido, orden: Math.max(0, ...caps.map(c => Number(c.orden) || 0)) + 1 };
      caps.push(cap); porNombre.set(llano(pedido), cap); nuevos.push(cap.nombre);
    }
    if (!siguiente.has(cap.nombre)) siguiente.set(cap.nombre, lugarDelRubroNuevo(items.filter(i => i.capitulo === cap.nombre)));
    const lugar = siguiente.get(cap.nombre);
    siguiente.set(cap.nombre, lugar + 1);
    if (!grupos.has(cap.nombre)) grupos.set(cap.nombre, { capitulo: cap.nombre, nuevo: nuevos.includes(cap.nombre), sinTitulo: 0, rubros: [] });
    const g = grupos.get(cap.nombre);
    g.rubros.push(r);
    if (!titulo) g.sinTitulo++;
    return { rubro: r, capitulo: cap.nombre, orden: (Number(cap.orden) || 0) * 1000 + lugar };
  });
  return { filas, capitulos: caps, nuevos, grupos: [...grupos.values()], conTitulo, sinTitulo };
}
