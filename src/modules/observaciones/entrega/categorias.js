// LAS CATEGORÍAS DEL PUNCH LIST (Hernán, 23/12/2026: «Tal vez categorías
// escritas y guardadas. Baños, accesorios, acabados, pinturas, etc»).
//
// Cada punto puede tener UNA categoría. Se escribe una vez y queda guardada en
// la lista de la oficina (migración 524, `entrega_categorias`), para elegirla
// de un toque en los demás puntos y en los demás proyectos. En el punto se
// guarda su nombre (`entrega_puntos.categoria`).
//
// «Baños», «baños» y «BANOS» son la misma: vale como se escribió la primera
// vez. La base compara igual (`entrega_categoria_clave`).
//
// Acá, solo las reglas. Sin pantalla ni base, y sin traer nada.

export const SIN_524 = "Falta la migración 524 del CDE en esta base.";
/** Hasta dónde llega el nombre de una categoría: lo dice la base (524). */
export const LARGO_DE_UNA_CATEGORIA = 30;
/** En el filtro, los puntos que no tienen ninguna. No es un nombre que se pueda guardar (porQueNoEsCategoria). */
export const SIN_CATEGORIA = "\u0000sin categoría";

const prolija = t => String(t ?? "").replace(/\s+/g, " ").trim();

/** Cómo se compara: sin mayúsculas, sin tildes y sin signos. */
export const claveDeCategoria = t => prolija(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");

/** ¿Son la misma? Una vacía no es igual a nada. */
export const mismaCategoria = (a, b) => !!claveDeCategoria(a) && claveDeCategoria(a) === claveDeCategoria(b);

/** La categoría de un punto (lo suyo, de `entrega_puntos`), o "". */
export const categoriaDe = punto => prolija(punto?.categoria);

/**
 * Por qué no se puede guardar ese nombre, o "" si se puede. Vacío se puede: es sacarla.
 * «Sin categoría» no se puede: así se llaman, en el filtro, los puntos que no tienen ninguna.
 */
export function porQueNoEsCategoria(texto) {
  const t = prolija(texto);
  if (!t) return "";
  if (!claveDeCategoria(t)) return "Esa categoría no se entiende: escribila con letras.";
  if (claveDeCategoria(t) === claveDeCategoria(SIN_CATEGORIA)) return "«Sin categoría» no es una categoría. Para sacársela a un punto, tocá la que tiene puesta.";
  if (t.length > LARGO_DE_UNA_CATEGORIA) return `La categoría es demasiado larga (${LARGO_DE_UNA_CATEGORIA} letras como mucho).`;
  return "";
}

/**
 * Cómo queda escrita: si ya hay una guardada igual, esa. Si es nueva, lo
 * escrito, prolijo y con la primera letra en mayúscula, como las demás
 * («carpintería» → «Carpintería»); el resto no se toca («PVC» sigue «PVC»).
 * @param guardadas  los nombres de la lista de la oficina
 */
export function comoQuedaLaCategoria(texto, guardadas = []) {
  const t = prolija(texto);
  return guardadas.find(g => mismaCategoria(g, t)) || t.charAt(0).toLocaleUpperCase("es") + t.slice(1);
}

const alfabetico = (a, b) => a.localeCompare(b, "es", { sensitivity: "base" });

/**
 * Las que se ofrecen para elegir en un punto: las guardadas, por orden
 * alfabético. Si el punto tiene una que ya no está en la lista —la sacaron—,
 * va también, para que se vea cuál tiene.
 * @returns [nombre]
 */
export function categoriasParaElegir(guardadas = [], laDelPunto = "") {
  const lista = [];
  for (const g of guardadas.map(prolija).filter(Boolean)) if (!lista.some(x => mismaCategoria(x, g))) lista.push(g);
  const suya = prolija(laDelPunto);
  if (suya && !lista.some(x => mismaCategoria(x, suya))) lista.push(suya);
  return lista.sort(alfabetico);
}

/**
 * Las categorías que hay en una lista, con cuántos puntos tiene cada una, para
 * elegir cuál mirar. Por orden alfabético; al final, los que no tienen ninguna.
 * Si ningún punto tiene categoría, no hay nada que elegir: [].
 * @param puntos  { [observacion_id]: { categoria } }
 * @returns [{ categoria, puntos }]  la última puede ser { categoria: SIN_CATEGORIA }
 */
export function categoriasDeLaLista(observaciones = [], puntos = {}) {
  const cuentas = [];
  let sin = 0;
  for (const o of observaciones) {
    const c = categoriaDe(puntos[o.id]);
    if (!c) { sin += 1; continue; }
    const ya = cuentas.find(x => mismaCategoria(x.categoria, c));
    if (ya) ya.puntos += 1; else cuentas.push({ categoria: c, puntos: 1 });
  }
  if (!cuentas.length) return [];
  cuentas.sort((a, b) => alfabetico(a.categoria, b.categoria));
  return sin ? [...cuentas, { categoria: SIN_CATEGORIA, puntos: sin }] : cuentas;
}

/** ¿Este punto se ve, mirando esa categoría? Sin elegir ninguna, se ven todos. */
export function esDeLaCategoria(punto, categoria) {
  if (!categoria) return true;
  return categoria === SIN_CATEGORIA ? !categoriaDe(punto) : mismaCategoria(categoriaDe(punto), categoria);
}

/** Cómo se dice en el filtro. */
export const categoriaDice = categoria => (categoria === SIN_CATEGORIA ? "Sin categoría" : prolija(categoria));
