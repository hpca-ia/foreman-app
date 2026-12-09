// LOS SUBCAPÍTULOS DE UN CAPÍTULO.
//
// Hernán, 2/12/2026: «siempre en presupuestos hay capítulos y subcapítulos
// antes de los rubros». Un capítulo puede tener subcapítulos, y la cuenta es
// capítulo 4, subcapítulo 4.1, rubro 4.1.1. Cada subcapítulo suma lo suyo; el
// capítulo sigue sumando todo.
//
// El subcapítulo de un rubro es un nombre (`subcapitulo`, migración 207); sin
// nombre, el rubro está suelto en su capítulo, que es como están todos los
// presupuestos de antes: un capítulo sin subcapítulos se ve y se numera igual
// que siempre. El orden de los subcapítulos, y los que todavía no tienen
// rubros, están en la lista de capítulos del presupuesto:
// { nombre, orden, subcapitulos: ["A", "B"] }.
//
// Sin base de datos a propósito: se prueba sin navegador, y de acá sacan la
// misma cuenta la pantalla, el PDF, el Excel y el enlace del cliente.

const n = v => Number(v) || 0;
const r2 = v => Math.round(v * 100) / 100;
const porOrden = (a, b) => n(a.orden) - n(b.orden);
const suma = lista => r2(lista.reduce((s, i) => s + n(i.total), 0));

/** El subcapítulo de un rubro: su nombre, o "" si está suelto en el capítulo. */
export const subDe = i => String(i?.subcapitulo ?? "").trim();

/**
 * Los subcapítulos de un capítulo, en su orden: los de la lista guardada y,
 * al final, los que aparecen en los rubros y no están en ella (un presupuesto
 * duplicado no copia la lista; ahí salen en el orden de sus rubros).
 */
export function subcapitulosDe(cap, rubrosDelCap = []) {
  const lista = [];
  const poner = s => { const t = String(s ?? "").trim(); if (t && !lista.includes(t)) lista.push(t); };
  (Array.isArray(cap?.subcapitulos) ? cap.subcapitulos : []).forEach(poner);
  [...rubrosDelCap].sort(porOrden).forEach(i => poner(subDe(i)));
  return lista;
}

/**
 * Un capítulo como se ve: primero sus rubros sueltos, después cada
 * subcapítulo con los suyos, y al final los extras, que suman aparte.
 *
 * LA CUENTA. Los rubros sueltos y los subcapítulos comparten la numeración del
 * capítulo: con dos sueltos y dos subcapítulos salen 4.1, 4.2, y después 4.3 y
 * 4.4 con sus rubros 4.3.1, 4.3.2… Los extras siguen esa misma cuenta, como
 * siempre. Sin subcapítulos sale exactamente lo de antes: 4.1, 4.2, 4.3.
 *
 * @param numCap        el número del capítulo, como se muestra
 * @param cap           { nombre, subcapitulos? }
 * @param rubrosDelCap  los rubros de ese capítulo, en cualquier orden
 * @returns {
 *   subcapitulos: [{ nombre, numero, subtotal, rubros }]  todos, también los vacíos
 *   filas: [{ tipo: "sub", …subcapítulo } | { tipo: "extras", subtotal }
 *         | { tipo: "rubro", item, numero, sub, extra, primero, ultimo }]
 *   numeros: Map(id → "4.1.1"),  enOrden: [rubros, como se ven]
 * }
 */
export function partesDelCapitulo(numCap, cap, rubrosDelCap = []) {
  const subs = subcapitulosDe(cap, rubrosDelCap);
  const base = rubrosDelCap.filter(i => !i.extra).sort(porOrden);
  const extras = rubrosDelCap.filter(i => i.extra).sort(porOrden);
  const filas = [], numeros = new Map();
  let k = 0;
  const rubro = (item, numero, sub, extra = false) => { numeros.set(item.id, numero); filas.push({ tipo: "rubro", item, numero, sub, extra }); };

  base.filter(i => !subDe(i)).forEach(item => rubro(item, `${numCap}.${++k}`, ""));
  const subcapitulos = subs.map((nombre, j) => {
    const suyos = base.filter(i => subDe(i) === nombre);
    const numero = `${numCap}.${++k}`;
    const s = { nombre, numero, subtotal: suma(suyos), rubros: suyos.length, primero: j === 0, ultimo: j === subs.length - 1 };
    filas.push({ tipo: "sub", ...s });
    suyos.forEach((item, x) => rubro(item, `${numero}.${x + 1}`, nombre));
    return s;
  });
  if (extras.length) filas.push({ tipo: "extras", subtotal: suma(extras) });
  extras.forEach(item => rubro(item, `${numCap}.${++k}`, subDe(item), true));

  // Hasta dónde llegan las flechas de cada rubro: el borde de su grupo —los
  // sueltos, su subcapítulo, los extras—, no el del capítulo.
  const grupo = f => `${f.extra ? "x" : ""}|${f.sub}`;
  const rubros = filas.filter(f => f.tipo === "rubro");
  rubros.forEach((f, i) => {
    f.primero = i === 0 || grupo(rubros[i - 1]) !== grupo(f);
    f.ultimo = i === rubros.length - 1 || grupo(rubros[i + 1]) !== grupo(f);
  });
  return { subcapitulos, filas, numeros, enOrden: rubros.map(f => f.item) };
}

/**
 * El número de cada rubro del presupuesto, como se ve en pantalla.
 * @returns Map(id → "4.1.1")
 */
export function numerosDePantalla(capitulos = [], items = []) {
  const todos = new Map();
  capitulos.forEach(c => {
    partesDelCapitulo(c.orden, c, items.filter(i => i.capitulo === c.nombre)).numeros.forEach((num, id) => todos.set(id, num));
  });
  return todos;
}

/**
 * PARA GUARDAR EL ORDEN. Los rubros de un capítulo con cada subcapítulo junto
 * —los sueltos primero, después cada subcapítulo en su orden—, sin cambiar el
 * orden que traen dentro de cada grupo. Lo que se guarda como `orden` es esta
 * fila, así la obra y todo lo que lee los rubros por su orden los ve igual
 * que el presupuesto. Sin subcapítulos devuelve la misma fila que recibe.
 */
export function juntosPorSubcapitulo(rubrosEnFila, subs = []) {
  const lugar = i => { const s = subDe(i); if (!s) return 0; const k = subs.indexOf(s); return k < 0 ? subs.length + 1 : k + 1; };
  return rubrosEnFila.map((i, k) => ({ i, k, g: lugar(i) })).sort((a, b) => (a.g - b.g) || (a.k - b.k)).map(x => x.i);
}

/** ¿Los dos rubros se ven en el mismo grupo de su capítulo (sueltos, un subcapítulo, extras)? */
export const mismoGrupo = (a, b) => a.capitulo === b.capitulo && !!a.extra === !!b.extra && subDe(a) === subDe(b);

// ── LA LISTA DE SUBCAPÍTULOS DE UN CAPÍTULO ──

/** La lista de capítulos con los subcapítulos de uno cambiados. Sin ninguno, el campo no queda. */
export function conSubcapitulos(capitulos, capNombre, lista) {
  return capitulos.map(c => {
    if (c.nombre !== capNombre) return c;
    const { subcapitulos: _antes, ...resto } = c;
    return lista.length ? { ...resto, subcapitulos: [...lista] } : resto;
  });
}

/**
 * Por qué no se puede usar ese nombre para un subcapítulo, o null si se puede.
 * `propio` es el nombre que ya tiene el que se está renombrando.
 */
export function porQueNoEseNombre(subs, nombre, propio = null) {
  const t = String(nombre ?? "").trim();
  if (!t) return "Escribí el nombre del subcapítulo.";
  if (t !== propio && subs.includes(t)) return `Este capítulo ya tiene un subcapítulo «${t}».`;
  return null;
}

/** La lista con un subcapítulo corrido un lugar: -1 sube, 1 baja. En el borde queda igual. */
export function subcapituloCorrido(subs, nombre, dir) {
  const i = subs.indexOf(nombre), j = i + dir;
  if (i < 0 || j < 0 || j >= subs.length) return [...subs];
  const lista = [...subs];
  [lista[i], lista[j]] = [lista[j], lista[i]];
  return lista;
}
