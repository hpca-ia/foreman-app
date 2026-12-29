import { supabase } from "./supabase";

// Que "Ferretería Kiwy" y "Kiwy" sean el mismo proveedor.
//
// El problema no se arregla pidiéndole a la gente que escriba igual: nadie
// escribe igual dos veces, y menos desde el teléfono en una obra. Se arregla
// con tres cosas, en este orden:
//
//   1. NO HACERLO ESCRIBIR. Si el nombre ya existe, se elige de una lista. La
//      mayoría de los duplicados nacen de tipear algo que ya estaba.
//
//   2. RECONOCER EL NÚCLEO. "Ferretería Kiwy", "FERRETERIA KIWY" y "Kiwy" se
//      parecen en lo único que importa: kiwy. Las palabras que no distinguen a
//      nadie —ferretería, comercial, distribuidora, cía, S.A.— se sacan antes
//      de comparar. Así, al escribir "kiwy" aparece el que ya existe aunque
//      esté guardado con el nombre largo.
//
//   3. EL RUC MANDA. Es la identidad de verdad: dos nombres con el mismo RUC
//      son el mismo proveedor, sin opinión de por medio, y dos "Kiwy" con RUC
//      distinto son dos negocios distintos por más que se llamen igual. NOVA
//      ya lo lee de la factura, así que casi siempre está.
//
// Lo que NO se hace: unir dos proveedores automáticamente porque se parecen.
// "Comercial Kiwy" y "Ferretería Kiwy" pueden ser dos negocios de dos
// hermanos. Se avisa y decide una persona; juntar plata de dos proveedores
// distintos es un error que después nadie encuentra.

export const sinTildes = s => String(s ?? "")
  .normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

// Palabras que no distinguen a nadie: casi todas las ferreterías del país se
// llaman "Ferretería algo", y la parte que importa es el algo.
const RELLENO = new Set([
  "ferreteria", "comercial", "distribuidora", "distribuidor", "importadora",
  "almacen", "deposito", "bodega", "grupo", "corporacion", "empresa", "negocio",
  "productos", "servicios", "materiales", "construccion", "construcciones",
  "cia", "compania", "sa", "s", "a", "ca", "ltda", "cltda", "srl", "eirl",
  "el", "la", "los", "las", "de", "del", "y", "e",
]);

/** Lo que queda de un nombre cuando se le saca lo que no distingue. */
export function nucleo(nombre) {
  const palabras = sinTildes(nombre).replace(/[.,/#!$%^&*;:{}=\-_`~()"']/g, " ")
    .split(/\s+/).filter(Boolean).filter(p => !RELLENO.has(p));
  // Si todo era relleno, vale el nombre entero: "Comercial" a secas es un
  // nombre pobre pero es el que eligieron, y vaciarlo lo haría coincidir con
  // cualquier otro nombre pobre.
  return (palabras.length ? palabras : sinTildes(nombre).split(/\s+/).filter(Boolean)).join(" ");
}

const soloDigitos = s => String(s ?? "").replace(/\D/g, "");
const p_ruc = p => soloDigitos(p?.ruc);

/** ¿Son el mismo? Por RUC si lo hay; si no, por el núcleo del nombre. */
export function esElMismo(a, b) {
  const ra = soloDigitos(a?.ruc), rb = soloDigitos(b?.ruc);
  if (ra && rb) return ra === rb;
  const na = nucleo(a?.nombre), nb = nucleo(b?.nombre);
  if (!na || !nb) return false;
  // Uno contenido en el otro también cuenta: "kiwy" dentro de "kiwy norte".
  return na === nb || na.includes(nb) || nb.includes(na);
}

/**
 * Los que se parecen a lo que alguien está escribiendo, mejor primero.
 *
 * Busca por el núcleo y no por el texto literal, que es lo que hace que
 * teclear "kiwy" encuentre "FERRETERÍA KIWY" — y es justamente el caso que
 * hoy termina en dos proveedores.
 */
export function parecidos(texto, lista = [], tope = 6) {
  const n = nucleo(texto);
  const plano = sinTildes(texto);
  if (!plano) return [];
  return lista
    .map(p => {
      const suyo = nucleo(p.nombre);
      let puntos = 0;
      if (suyo === n) puntos = 100;
      else if (suyo.startsWith(n) || n.startsWith(suyo)) puntos = 80;
      else if (suyo.includes(n) || n.includes(suyo)) puntos = 60;
      else if (sinTildes(p.nombre).includes(plano)) puntos = 40;
      return { ...p, puntos };
    })
    .filter(p => p.puntos > 0)
    .sort((a, b) => b.puntos - a.puntos || a.nombre.localeCompare(b.nombre, "es"))
    .slice(0, tope);
}

/** Los que ya están cargados y conviene mirar antes de crear otro. */
export async function listarProveedores() {
  const { data } = await supabase.from("proveedores").select("id,nombre,ruc,especialidad").order("nombre");
  return data || [];
}

/**
 * El proveedor que corresponde a lo que escribieron, creándolo si de verdad
 * es nuevo. Devuelve siempre una fila, para que lo que se guarde después
 * apunte a algo y no a un texto suelto.
 */
export async function buscarOCrear({ nombre, ruc }, lista = null) {
  const limpio = String(nombre || "").trim();
  if (!limpio) return null;
  const todos = lista || await listarProveedores();
  const ya = todos.find(p => esElMismo(p, { nombre: limpio, ruc }));
  if (ya) {
    // Si llegó el RUC y el guardado no lo tenía, se completa: la próxima vez
    // la comparación deja de ser por nombre y pasa a ser exacta.
    if (ruc && !p_ruc(ya)) await supabase.from("proveedores").update({ ruc }).eq("id", ya.id);
    return ya;
  }
  const { data } = await supabase.from("proveedores")
    .insert({ nombre: limpio, ruc: ruc || null }).select().single();
  return data || { nombre: limpio, ruc: ruc || null };
}
/**
 * Los que casi seguro son el mismo, para que alguien los una.
 *
 * Pares, no grupos: unir en cadena —A con B, B con C— junta a A con C sin que
 * nadie lo haya mirado, y así es como se pierde plata de un proveedor adentro
 * de otro.
 */
export function duplicadosProbables(lista = []) {
  const pares = [];
  for (let i = 0; i < lista.length; i++) {
    for (let j = i + 1; j < lista.length; j++) {
      const a = lista[i], b = lista[j];
      if (!esElMismo(a, b)) continue;
      const porRuc = !!(p_ruc(a) && p_ruc(b) && p_ruc(a) === p_ruc(b));
      pares.push({ a, b, porRuc, seguro: porRuc || nucleo(a.nombre) === nucleo(b.nombre) });
    }
  }
  return pares.sort((x, y) => (y.seguro ? 1 : 0) - (x.seguro ? 1 : 0));
}

// ── ENCONTRARLO POR LO QUE HACE ──
//
// Hernán, 29/12/2026: «el buscador de proveedor que sea también por actividad
// o material, así se puede buscar el proveedor más fácil cuando no recordamos
// el nombre». Nadie cargó nunca qué hace cada proveedor, pero FOREMAN ya lo
// sabe: está escrito en lo que se le compró (el detalle de sus facturas, sus
// gastos de caja chica, sus órdenes de compra y los renglones de sus
// cotizaciones) y en el objeto de sus contratos. Escribiendo «porcelanato»
// salen los proveedores a los que se les compró porcelanato, con la frase
// donde aparece, para reconocerlos.
//
// No se guarda nada nuevo ni se le pone una «especialidad» a nadie: se lee lo
// que hay. Sale solo el texto de la compra; nunca un monto.

const TOPE_POR_TABLA = 3000;
const VALE_MIN = 5 * 60 * 1000;
let _loComprado = null, _cuando = 0;

/** Para las pruebas: olvidar lo leído. */
export const olvidarLoComprado = () => { _loComprado = null; _cuando = 0; };

/**
 * Lo que se le compró a cada proveedor, en todos los proyectos: una fila por
 * papel. Se lee una vez y vale unos minutos. Una tabla que no se puede leer no
 * corta a las demás.
 * @returns [{ nombre, ruc, texto, plano }]
 */
export async function loQueSeLesCompro() {
  if (_loComprado && Date.now() - _cuando < VALE_MIN) return _loComprado;
  const leer = async (tabla, columnas, extra = q => q) => {
    try {
      const { data, error } = await extra(supabase.from(tabla).select(columnas)).order("id", { ascending: false }).limit(TOPE_POR_TABLA);
      return error ? [] : data || [];
    } catch { return []; }
  };
  const [facturas, gastos, ordenes, renglones, contratos] = await Promise.all([
    leer("obra_facturas", "id,razon_social,ruc,detalle", q => q.is("anulada_at", null)),
    leer("cajas_gastos", "id,proveedor,ruc,descripcion"),
    leer("compras_solicitudes", "id,proveedor,descripcion,estado"),
    leer("compras_items", "id,solicitud_id,descripcion"),
    leer("liq_contratos", "id,proveedor_nombre,proveedor_ruc,objeto"),
  ]);
  const deLaOrden = new Map(ordenes.filter(o => o.estado !== "anulada").map(o => [Number(o.id), o.proveedor]));
  _loComprado = filasDeLoComprado([
    ...facturas.map(f => ({ nombre: f.razon_social, ruc: f.ruc, texto: f.detalle })),
    ...gastos.map(g => ({ nombre: g.proveedor, ruc: g.ruc, texto: g.descripcion })),
    ...ordenes.filter(o => o.estado !== "anulada").map(o => ({ nombre: o.proveedor, texto: o.descripcion })),
    ...renglones.map(r => ({ nombre: deLaOrden.get(Number(r.solicitud_id)), texto: r.descripcion })),
    ...contratos.map(k => ({ nombre: k.proveedor_nombre, ruc: k.proveedor_ruc, texto: k.objeto })),
  ]);
  _cuando = Date.now();
  return _loComprado;
}

/** Las filas que sirven para buscar: con proveedor y con texto. */
export function filasDeLoComprado(filas = []) {
  return (filas || [])
    .map(f => ({ nombre: String(f?.nombre || "").trim(), ruc: soloDigitos(f?.ruc) || null, texto: String(f?.texto || "").replace(/\s+/g, " ").trim() }))
    .filter(f => f.nombre && f.texto)
    .map(f => ({ ...f, plano: sinTildes(f.texto) }));
}

/** La frase donde aparece lo buscado, corta, para mostrarla debajo del nombre. */
function muestraDe(texto, palabra, largo = 70) {
  if (texto.length <= largo) return texto;
  const en = Math.max(0, sinTildes(texto).indexOf(palabra));
  const desde = Math.max(0, Math.min(en - 20, texto.length - largo));
  return `${desde > 0 ? "…" : ""}${texto.slice(desde, desde + largo).trim()}${desde + largo < texto.length ? "…" : ""}`;
}

/**
 * LOS PROVEEDORES A LOS QUE SE LES COMPRÓ ESO. Busca cada palabra escrita (de
 * tres letras o más) en el texto de sus compras: tienen que estar todas en el
 * mismo papel. Un proveedor sale una vez, con el nombre y el RUC del listado
 * si está en él; primero el que más veces lo vendió.
 *
 * @param texto    lo que se está escribiendo
 * @param compras  lo de `loQueSeLesCompro`
 * @param lista    el listado de proveedores (para su nombre y su RUC de siempre, y su especialidad)
 * @returns [{ id, nombre, ruc, por, veces }]
 */
export function porLoQueHacen(texto, compras = [], lista = [], tope = 6) {
  const palabras = [...new Set(sinTildes(texto).split(/[^a-z0-9ñ]+/).filter(p => p.length >= 3))];
  if (!palabras.length) return [];
  const todas = [
    ...(compras || []),
    // Si alguna vez se le escribe la especialidad a un proveedor, también cuenta.
    ...filasDeLoComprado((lista || []).map(p => ({ nombre: p.nombre, ruc: p.ruc, texto: p.especialidad }))),
  ];
  const grupos = [];
  for (const c of todas) {
    if (!palabras.every(p => c.plano.includes(p))) continue;
    const suyo = nucleo(c.nombre);
    // El mismo proveedor: por su RUC si los dos lo traen; si no, por el mismo nombre.
    let g = grupos.find(x => (c.ruc && x.ruc ? x.ruc === c.ruc : x.nucleo === suyo));
    if (!g) { g = { nucleo: suyo, nombre: c.nombre, ruc: c.ruc, por: muestraDe(c.texto, palabras[0]), veces: 0 }; grupos.push(g); }
    if (!g.ruc && c.ruc) g.ruc = c.ruc;
    g.veces += 1;
  }
  return grupos
    .map(g => {
      const suyo = (lista || []).find(p => (g.ruc && soloDigitos(p.ruc) ? soloDigitos(p.ruc) === g.ruc : nucleo(p.nombre) === g.nucleo));
      return { id: suyo ? suyo.id : `c:${g.ruc || g.nucleo}`, nombre: suyo?.nombre || g.nombre, ruc: suyo?.ruc || g.ruc || null, por: g.por, veces: g.veces };
    })
    // Dos escrituras del mismo proveedor del listado son uno solo.
    .reduce((ya, p) => {
      const igual = ya.find(x => x.id === p.id);
      if (igual) igual.veces += p.veces; else ya.push(p);
      return ya;
    }, [])
    .sort((a, b) => b.veces - a.veces || a.nombre.localeCompare(b.nombre, "es"))
    .slice(0, tope);
}

/**
 * ¿LO ESCRITO ES UNA BÚSQUEDA Y NO UN NOMBRE? No se parece al nombre de nadie
 * del listado, pero sí aparece en lo que se le compró a alguien. Quien escribe
 * «pintura» y sale de la casilla sin elegir a nadie no está dando de alta un
 * proveedor que se llama «pintura»: si se guardara, el contrato cambiaría de
 * proveedor y el listado se llenaría de palabras sueltas.
 */
export function esUnaBusqueda(texto, compras, lista = []) {
  if (!compras || String(texto || "").trim().length < 3) return false;
  if (parecidos(texto, lista, 1).length) return false;
  return porLoQueHacen(texto, compras, lista, 1).length > 0;
}

