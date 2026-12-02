// EL PRECIO, LA BASE Y LA UTILIDAD DE UN RUBRO.
//
// Hernán, 2/12/2026, con un rubro de $7,91 de base, $35,00 de precio final y
// «342,48» en Util%: «Estos rubros vienen con ese porcentaje de utilidad
// arrastrando de otros presupuestos… no es una utilidad, es un ajuste de
// precio, lo que me puede dañar el presupuesto al encerar».
//
// Qué pasaba: al cambiar un precio a mano, el precio viejo quedaba como base y
// la diferencia se anotaba como utilidad. Ese % viajaba con el rubro a cada
// presupuesto nuevo. Y poner Util% en 0 —en la fila o en el capítulo entero—
// devolvía el precio a esa base vieja.
//
// LA REGLA:
//   · UTILIDAD es lo que se escribe en Util% (del rubro o del capítulo). Nada
//     más la crea.
//   · Cambiar el precio final a mano es un AJUSTE DE PRECIO: la base se mueve
//     con el precio y Util% queda como estaba. Con Util% en 0, que es lo
//     normal, la base es el precio.
//   · La excepción es un rubro cuya base es un COSTO de verdad, el que cotizó
//     un proveedor: ahí la base no se mueve y la diferencia sí es margen.
//
// OJO CON LA BASE: al activar la obra baja como el costo del rubro
// (ActivarObra.jsx), y de ahí mide Beneficios. Un rubro sin utilidad baja con
// el costo igual al precio, que es lo que dice su Util% en 0.
//
// Sin base de datos y sin navegador, para probarla sola. La usan la tabla de
// Armar, la de Revisar y «Actualizar desde Excel»: una sola regla.

const n = v => Number(v) || 0;
const r2 = v => Math.round(n(v) * 100) / 100;

/** La base de este rubro es un costo de verdad: lo cotizó un proveedor. */
export const baseEsCosto = item => !!String(item?.cotizacion_proveedor || "").trim();

/** El margen de un precio sobre un costo, en %, con dos decimales. */
export const margenSobre = (precio, costo) => Math.round((n(precio) / n(costo) - 1) * 10000) / 100;

/**
 * Lo que se guarda al cambiar a mano el precio final de un rubro.
 * @returns { precio_unitario, utilidad_pct, precio_base? }
 */
export function alCambiarElPrecio(item, precio) {
  const v = r2(precio);
  const base = n(item?.precio_base), pct = n(item?.utilidad_pct);
  // Sobre un costo cotizado: el costo no se toca, y la diferencia es margen.
  if (baseEsCosto(item) && base > 0) return { precio_unitario: v, utilidad_pct: margenSobre(v, base) };
  // Con una utilidad puesta, el precio escrito es el precio CON esa utilidad:
  // la base es ese precio sin ella, y la utilidad no se pierde. La base va en
  // centavos, como todo precio que puede salir en un papel.
  const factor = 1 + pct / 100;
  if (pct !== 0 && factor > 0) return { precio_unitario: v, precio_base: r2(v / factor), utilidad_pct: pct };
  // Lo normal: el precio escrito es el precio, y desde ahí se mide lo demás.
  return { precio_unitario: v, precio_base: v, utilidad_pct: 0 };
}

/**
 * FIJAR EL PRECIO de un rubro que ya trae un % que no es utilidad: el precio
 * final queda igual, pasa a ser la base, y Util% queda en 0. El total no
 * cambia, y desde ahí poner o sacar utilidad ya no lo daña.
 *
 * @returns los campos a guardar, o null si no hay nada que fijar: ya está
 *   fijo, no tiene precio, o su base es el costo de un proveedor (ese % sí es
 *   margen, y fijarlo borraría el costo).
 */
export function alFijarElPrecio(item) {
  const precio = r2(item?.precio_unitario), base = n(item?.precio_base), pct = n(item?.utilidad_pct);
  if (baseEsCosto(item) || !(precio > 0)) return null;
  const baseDistinta = base > 0 && Math.abs(base - precio) > 0.005;
  if (pct === 0 && !baseDistinta) return null;
  return { precio_base: precio, utilidad_pct: 0 };
}

/**
 * UN RUBRO QUE SE TRAE DE OTRO PRESUPUESTO LLEGA CON EL PRECIO FIJADO
 * (Hernán, 2/12/2026: «Con el precio fijado»). El mismo precio final, ese
 * precio como base y Util% en 0. El % que tenía allá no viaja: de ahí venían
 * los porcentajes «arrastrados», y acá el que manda es el precio.
 *
 * Sin precio no hay qué fijar: llega como estaba.
 * @returns { precio_unitario, precio_base, utilidad_pct }
 */
export function alCopiarElRubro(rubro) {
  const precio = r2(rubro?.precio_unitario);
  if (precio > 0) return { precio_unitario: precio, precio_base: precio, utilidad_pct: 0 };
  return { precio_unitario: precio, precio_base: r2(rubro?.precio_base ?? precio), utilidad_pct: n(rubro?.utilidad_pct) };
}

/**
 * Los rubros de un presupuesto que se pueden fijar, en su orden, y los que
 * tienen un % pero se dejan como están, con el porqué.
 */
export function paraFijar(items) {
  const enOrden = [...(items || [])].sort((a, b) => n(a.orden) - n(b.orden));
  const conPct = i => n(i.utilidad_pct) !== 0;
  return {
    seFijan: enOrden.filter(i => alFijarElPrecio(i)),
    conCosto: enOrden.filter(i => conPct(i) && baseEsCosto(i)).length,
    sinPrecio: enOrden.filter(i => conPct(i) && !baseEsCosto(i) && !(r2(i.precio_unitario) > 0)).length,
  };
}
