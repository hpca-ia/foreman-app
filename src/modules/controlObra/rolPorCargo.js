// ASIGNAR EL ROL ENTERO, CADA CARGO A SU RUBRO.
//
// Hernán, 28/11/2026. Los pagos del rol entran al control sin rubro —se lo pone
// después quien lleva el control— y había que abrirlos uno por uno: 18 de los
// 28 documentos sin asignar del Aeropuerto eran pagos del rol. A la pregunta
// «¿todo el rol va a un mismo rubro, o cada cargo va al suyo?» contestó: «la
// segunda». Cada cargo va a su rubro: los albañiles a uno, los peones a otro.
//
// Acá no se consulta ni se guarda nada: con los pagos sin asignar y las líneas
// del rol se arma qué hay que asignar, agrupado por rol y por cargo, y las
// filas que quedarían. Lo que no cuadra no se reparte a ojo: se deja para
// abrirlo a mano.

import { rubrosDelTitulo } from "./repartoDeFactura.js";
import { recibeGasto } from "./calculos.js";

const n = v => Number(v) || 0;
const c2 = v => Math.round(n(v) * 100) / 100;

export const SIN_CARGO = "SIN CARGO";

/**
 * El cargo como clave: «ALBAÑIL», «Albañil» y « albañil » son el mismo. Para
 * mostrarlo se usa la forma más escrita (`nombreDelCargo`).
 */
export function claveDeCargo(cargo) {
  const t = String(cargo || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toUpperCase();
  return t || SIN_CARGO;
}

const conMayuscula = t => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();

/**
 * Los pagos del rol que no tienen rubro, por rol y por cargo.
 *
 * @param sinAsignar  [{ factura, falta }] — lo que devuelve `documentosSinAsignar`
 * @param lineas      las líneas del rol de esos pagos: { obra_factura_id, rol_id, nombre, cargo, a_pagar }
 * @param roles       { rolId: { numero, desde, hasta } } — o se toma de `factura._traza.rol`
 *
 * @returns [{ clave, rol, total, cuantos, cargos: [{ clave, nombre, pagos, monto, trabajadores }],
 *            pagos: [{ factura, falta, cargo, trabajador }], aMano: [{ factura, falta, porQue }] }]
 */
export function pagosDelRolSinRubro({ sinAsignar = [], lineas = [], roles = {} } = {}) {
  const lineasDe = new Map();
  (lineas || []).forEach(l => { const k = Number(l.obra_factura_id); if (!lineasDe.has(k)) lineasDe.set(k, []); lineasDe.get(k).push(l); });

  const grupos = new Map();
  (sinAsignar || []).forEach(x => {
    const f = x?.factura;
    if (!f || f.origen !== "rol") return;
    const suyas = lineasDe.get(Number(f.id)) || [];
    const rol = (suyas[0] && roles[suyas[0].rol_id]) || f._traza?.rol || null;
    const k = rol?.numero != null ? `rol${rol.numero}` : "sin-rol";
    if (!grupos.has(k)) grupos.set(k, { clave: k, rol, total: 0, cuantos: 0, pagos: [], aMano: [], porCargo: new Map() });
    const g = grupos.get(k);
    const falta = c2(x.falta);
    g.total = c2(g.total + falta); g.cuantos += 1;

    // UN PAGO, UN CARGO. Si un mismo documento cubrió a gente de cargos
    // distintos, o no se sabe de quién es, no se reparte a ojo: se abre.
    const cargos = [...new Set(suyas.map(l => claveDeCargo(l.cargo)))];
    const comoSeEscribe = k => conMayuscula(String(suyas.find(l => claveDeCargo(l.cargo) === k)?.cargo || "").trim() || "sin cargo");
    if (!suyas.length) { g.aMano.push({ factura: f, falta, porQue: "no se encontró de qué persona del rol es" }); return; }
    if (cargos.length > 1) { g.aMano.push({ factura: f, falta, porQue: `cubre a gente de varios cargos (${cargos.map(comoSeEscribe).join(", ")})` }); return; }
    // Ya tiene una parte asignada: lo que falta no es el pago entero, y a qué
    // va el resto lo sabe quien asignó la primera parte.
    if (Math.abs(falta - Math.abs(n(f.total))) > 0.01) { g.aMano.push({ factura: f, falta, porQue: "ya tiene una parte asignada" }); return; }

    const clave = cargos[0];
    const trabajador = suyas.map(l => String(l.nombre || "").trim()).filter(Boolean).join(", ") || f.razon_social || "";
    g.pagos.push({ factura: f, falta, cargo: clave, trabajador });
    if (!g.porCargo.has(clave)) g.porCargo.set(clave, { clave, escritos: {}, pagos: 0, monto: 0, trabajadores: new Set() });
    const c = g.porCargo.get(clave);
    c.pagos += 1; c.monto = c2(c.monto + falta);
    suyas.forEach(l => {
      const escrito = String(l.cargo || "").trim();
      if (escrito) c.escritos[escrito] = (c.escritos[escrito] || 0) + 1;
      if (String(l.nombre || "").trim()) c.trabajadores.add(String(l.nombre).trim());
    });
  });

  return [...grupos.values()]
    .map(({ porCargo, ...g }) => ({
      ...g,
      cargos: [...porCargo.values()].map(c => ({
        clave: c.clave, pagos: c.pagos, monto: c.monto, trabajadores: [...c.trabajadores].sort(),
        // Como más se lo escribió, con su eñe y su tilde: la clave no las lleva.
        nombre: c.clave === SIN_CARGO ? "Sin cargo"
          : conMayuscula(Object.entries(c.escritos).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || c.clave),
      })).sort((a, b) => b.monto - a.monto),
    }))
    .sort((a, b) => (a.rol?.numero ?? 1e9) - (b.rol?.numero ?? 1e9));
}

/**
 * A QUÉ FUE CADA CARGO LA ÚLTIMA VEZ: lo que se propone al abrir. No es una
 * regla escrita en ningún lado —se mira qué se hizo con los pagos del rol que
 * ya están asignados enteros a un solo destino—. El chofer del rol 1 fue a
 * «Camioneta y chofer de obra»: el del rol 2 se propone ahí.
 *
 * @returns { [claveDeCargo]: "rubro:1427" | "actividad:181" }
 */
export function destinoDeSiempre({ facturas = [], lineas = [], asignaciones = [] } = {}) {
  const cargoDe = new Map();
  (lineas || []).forEach(l => {
    const k = Number(l.obra_factura_id);
    const c = claveDeCargo(l.cargo);
    cargoDe.set(k, cargoDe.has(k) && cargoDe.get(k) !== c ? null : c);
  });
  const asignacionesDe = new Map();
  (asignaciones || []).forEach(a => { const k = Number(a.factura_id); if (!asignacionesDe.has(k)) asignacionesDe.set(k, []); asignacionesDe.get(k).push(a); });

  const visto = {};
  [...(facturas || [])].filter(f => f?.origen === "rol")
    .sort((a, b) => String(a.fecha || "").localeCompare(String(b.fecha || "")) || n(a.id) - n(b.id))
    .forEach(f => {
      const cargo = cargoDe.get(Number(f.id));
      const suyas = asignacionesDe.get(Number(f.id)) || [];
      if (!cargo || suyas.length !== 1) return;
      const a = suyas[0];
      // El más reciente manda: se pisa en orden de fecha.
      if (a.obra_rubro_id) visto[cargo] = `rubro:${Number(a.obra_rubro_id)}`;
      else if (a.obra_actividad_id) visto[cargo] = `actividad:${Number(a.obra_actividad_id)}`;
    });
  return visto;
}

/**
 * A dónde se puede mandar un pago: los rubros que reciben gasto, por capítulo,
 * y las agrupaciones que no tienen rubros propios (Oficina, Salarios) —la que
 * sí tiene rubros no lleva el peso: lo llevan ellos—.
 *
 * @returns [{ grupo, opciones: [{ valor, texto }] }]
 */
export function destinosPosibles(rubros = [], actividades = []) {
  const porCapitulo = new Map();
  (rubros || []).filter(r => r && !r.oculto && recibeGasto(r)).forEach(r => {
    const cap = String(r.capitulo || "Sin capítulo");
    if (!porCapitulo.has(cap)) porCapitulo.set(cap, []);
    porCapitulo.get(cap).push({ valor: `rubro:${Number(r.id)}`, texto: `${r.numero || ""} ${r.descripcion || ""}`.trim() });
  });
  const grupos = [...porCapitulo.entries()].map(([grupo, opciones]) => ({ grupo, opciones }));
  const sueltas = (actividades || []).filter(a => a && !rubrosDelTitulo({ tipo: "actividad", id: a.id }, rubros).length)
    .map(a => ({ valor: `actividad:${Number(a.id)}`, texto: a.nombre || `Agrupación ${a.id}` }));
  if (sueltas.length) grupos.push({ grupo: "Agrupaciones sin rubros", opciones: sueltas });
  return grupos;
}

/** El nombre de un destino elegido, para decirlo: «160 CAMIONETA Y CHOFER DE OBRA». */
export function nombreDelDestino(valor, rubros = [], actividades = []) {
  const [tipo, id] = String(valor || "").split(":");
  if (tipo === "rubro") { const r = (rubros || []).find(x => Number(x.id) === Number(id)); return r ? `${r.numero || ""} ${r.descripcion || ""}`.trim() : ""; }
  if (tipo === "actividad") { const a = (actividades || []).find(x => Number(x.id) === Number(id)); return a ? `agrupación ${a.nombre || ""}`.trim() : ""; }
  return "";
}

/**
 * Las filas de `obra_asignaciones` que quedarían, con lo elegido para cada
 * cargo. Los cargos sin destino elegido no se tocan: siguen sin asignar.
 *
 * @param grupo     uno de los que devuelve `pagosDelRolSinRubro`
 * @param eleccion  { [claveDeCargo]: "rubro:1427" | "actividad:181" | "" }
 * @returns { filas: [{ factura_id, obra_rubro_id, obra_actividad_id, capitulo, monto }],
 *            pagos: [{ factura, cargo, destino, monto }], total, quedan }
 */
export function filasParaAsignar(grupo, eleccion = {}) {
  const filas = [], pagos = [];
  let total = 0, quedan = 0;
  (grupo?.pagos || []).forEach(p => {
    const destino = eleccion[p.cargo];
    const [tipo, id] = String(destino || "").split(":");
    if (!(Number(id) > 0) || (tipo !== "rubro" && tipo !== "actividad")) { quedan += 1; return; }
    // El signo del documento: una nota de crédito se asigna en negativo.
    const monto = c2((n(p.factura.total) < 0 ? -1 : 1) * p.falta);
    filas.push({ factura_id: p.factura.id, obra_rubro_id: tipo === "rubro" ? Number(id) : null,
      obra_actividad_id: tipo === "actividad" ? Number(id) : null, capitulo: null, monto });
    pagos.push({ factura: p.factura, cargo: p.cargo, destino, monto });
    total = c2(total + p.falta);
  });
  return { filas, pagos, total, quedan: quedan + (grupo?.aMano || []).length };
}
