// A DÓNDE VA CADA RENGLÓN, en el control de obra: a un rubro, a una agrupación
// o a un capítulo entero, que se reparte entre sus rubros por lo que pesa cada
// uno (Hernán, 11/12/2026: «abrir todos los rubros y con un buscador asignar…
// a cada uno de los rubros o capítulos o prorrata del control»).
//
// Es el mismo destino que ya usa el control para los renglones de una factura
// («rubro:12», «act:7», «cap:ALBAÑILERÍA»), para que el reparto se haga con la
// misma cuenta (controlObra/repartoDeFactura.js) entre por donde entre.
//
// Sin red y sin base: se prueba sola (pruebas/destinoDelRenglon.test.mjs).

import { puntaje, pelado } from "../../lib/buscarRubros.js";

const n = v => (v == null || v === "" || isNaN(Number(v)) ? 0 : Number(v));
export const plata = v => `$${(Math.round(n(v) * 100) / 100).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** El destino de un renglón guardado (migración 217) o en la pantalla: «rubro:12», «act:7», «cap:NOMBRE» o null. */
export function destinoDe(x) {
  if (!x) return null;
  if (typeof x.destino === "string" && x.destino) return x.destino;
  if (x.obra_rubro_id != null) return `rubro:${Number(x.obra_rubro_id)}`;
  if (x.obra_actividad_id != null) return `act:${Number(x.obra_actividad_id)}`;
  if (x.capitulo) return `cap:${x.capitulo}`;
  return null;
}

/** Las tres columnas de la base para un destino: va una sola, las otras vacías. */
export function columnasDelDestino(destino) {
  const vacio = { obra_rubro_id: null, obra_actividad_id: null, capitulo: null };
  if (!destino || typeof destino !== "string") return vacio;
  const corte = destino.indexOf(":");
  const tipo = destino.slice(0, corte), id = destino.slice(corte + 1);
  if (tipo === "rubro" && n(id) > 0) return { ...vacio, obra_rubro_id: Number(id) };
  if (tipo === "act" && n(id) > 0) return { ...vacio, obra_actividad_id: Number(id) };
  if (tipo === "cap" && id.trim()) return { ...vacio, capitulo: id };
  return vacio;
}

/**
 * Las opciones del buscador, en el orden del presupuesto: cada capítulo con
 * «Todo el capítulo, a prorrata» primero y sus rubros debajo.
 *
 * @param rubros          los rubros que reciben gasto, ya filtrados por quien llama
 * @param actividades     las agrupaciones del control (solo con conAgrupaciones)
 * @param detalleDe       (rubro) => lo que se dice a la derecha («queda $…», «presupuesto $…»), o null
 * @param conAgrupaciones también las agrupaciones del control y las de afuera
 * @returns [{ value, texto, grupo, detalle, todo }]
 */
export function opcionesDeDestino({ rubros = [], actividades = [], detalleDe = null, conAgrupaciones = false } = {}) {
  // En el orden del presupuesto; sin orden guardado, como vienen.
  const orden = (rubros || []).map((r, i) => ({ r, i }))
    .sort((a, b) => (n(a.r.capitulo_orden) - n(b.r.capitulo_orden)) || (n(a.r.orden) - n(b.r.orden)) || (a.i - b.i))
    .map(x => x.r);
  const capitulos = [...new Set(orden.map(r => r.capitulo || ""))];
  const salida = [];
  for (const c of capitulos) {
    const suyos = orden.filter(r => (r.capitulo || "") === c);
    if (c) salida.push({ value: `cap:${c}`, texto: `Todo el capítulo ${c}, a prorrata`, grupo: c, detalle: "", todo: true });
    for (const r of suyos) {
      salida.push({
        value: `rubro:${r.id}`,
        texto: [r.numero, r.descripcion].filter(Boolean).join(" "),
        grupo: c || "Sin capítulo",
        detalle: detalleDe ? String(detalleDe(r) || "") : "",
        todo: false,
      });
    }
  }
  if (conAgrupaciones) {
    const deAca = (actividades || []).filter(a => !a.extra), deAfuera = (actividades || []).filter(a => a.extra);
    for (const [grupo, lista] of [["Agrupaciones del control", deAca], ["Fuera del presupuesto", deAfuera]]) {
      for (const a of lista) {
        salida.push({ value: `act:${a.id}`, texto: [a.codigo, a.nombre].filter(Boolean).join(" · "), grupo, detalle: "", todo: false });
      }
    }
  }
  return salida;
}

/**
 * Las opciones que responden a lo que se escribió, en el mismo orden. Busca en
 * el capítulo y en el rubro, sin tildes ni mayúsculas, por partes y en
 * cualquier orden: «puer mad» encuentra «2.1 Puertas de madera».
 */
export function filtrarOpciones(opciones = [], consulta = "") {
  if (!pelado(consulta)) return opciones || [];
  return (opciones || []).filter(o => puntaje(`${o.grupo} ${o.texto}`, consulta) > 0 || puntaje(o.texto, consulta) > 0);
}

/** Lo que dice el botón: «CARPINTERÍA · 1.1 Muebles bajos de cocina», o el «Todo el capítulo…». */
export function textoDelDestino(destino, opciones = []) {
  const o = (opciones || []).find(x => x.value === destino);
  if (!o) return "";
  return o.todo ? o.texto : `${o.grupo} · ${o.texto}`;
}

/**
 * Lo que se le pide a NOVA para proponer el rubro de cada renglón: solo texto,
 * lo que dice cada renglón y los rubros de la obra con su capítulo.
 *
 * @returns { system, messages }  para /api/nova
 */
export function pedidoDePropuesta(items = [], rubros = []) {
  const renglones = (items || []).map((x, i) => {
    const cuanto = [n(x.cantidad) ? `${n(x.cantidad)}${x.unidad ? ` ${x.unidad}` : ""}` : "", n(x.monto) ? plata(x.monto) : ""]
      .filter(Boolean).join(" · ");
    return `${i + 1}. ${String(x.descripcion || "").trim()}${cuanto ? ` (${cuanto})` : ""}`;
  }).join("\n");
  const lista = (rubros || []).slice(0, 300)
    .map(r => `${r.id}:${[r.capitulo, r.numero, r.descripcion].filter(Boolean).join(" · ")}`).join("\n");
  return {
    system: `Eres NOVA. Tenés los renglones de una cotización de construcción en Ecuador y los rubros del
presupuesto de la obra. Para cada renglón elegí el rubro al que corresponde ese trabajo o material.
Devolvé SOLO JSON, sin markdown:

{"renglones":[{"n":1,"rubro_id":301}]}

"n" es el número del renglón en la lista. "rubro_id" es el número del rubro, o null si no estás
seguro: null es mejor que adivinar, quien carga la compra lo elige con el buscador.`,
    messages: [{ role: "user", content: `RENGLONES DE LA COTIZACIÓN:\n${renglones}\n\nRUBROS DE LA OBRA (número:capítulo · rubro):\n${lista}` }],
  };
}

/**
 * Lo que NOVA propuso, en limpio: solo rubros que existen en la obra, solo
 * renglones de la lista, uno por renglón.
 *
 * @returns [{ id, destino }]  para guardar
 */
export function propuestasDe(p = {}, items = [], rubros = []) {
  const hay = new Set((rubros || []).map(r => Number(r.id)));
  const vistos = new Set();
  const salida = [];
  for (const x of Array.isArray(p?.renglones) ? p.renglones : []) {
    const k = Math.trunc(n(x?.n)) - 1;
    const item = (items || [])[k];
    const rubro = x?.rubro_id == null ? null : Number(x.rubro_id);
    if (!item || item.id == null || vistos.has(k) || rubro == null || !hay.has(rubro)) continue;
    vistos.add(k);
    salida.push({ id: item.id, destino: `rubro:${rubro}` });
  }
  return salida;
}

/**
 * Al volver a leer una cotización, los renglones nuevos reemplazan a los
 * viejos. El que dice lo mismo que uno de antes —sin mirar tildes, mayúsculas
 * ni espacios— se queda con el destino que se le había elegido. Los demás
 * quedan sin destino: no se adivina.
 *
 * @param nuevas  las filas por guardar
 * @param antes   las que había, con descripcion y las columnas de la 217
 */
export function conservarDestinos(nuevas = [], antes = []) {
  const clave = s => pelado(s).replace(/\s+/g, " ").trim();
  const destinoDeAntes = new Map();
  for (const a of antes || []) {
    const d = destinoDe(a);
    if (d && !destinoDeAntes.has(clave(a.descripcion))) destinoDeAntes.set(clave(a.descripcion), d);
  }
  return (nuevas || []).map(f => {
    const d = destinoDeAntes.get(clave(f.descripcion));
    return d ? { ...f, ...columnasDelDestino(d) } : f;
  });
}
