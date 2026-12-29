// LIQUIDACIONES A PROVEEDORES: las reglas que no tocan la base.
//
// Las cuentas NO están acá: las hace la base (migración 237, liq_cuentas y
// liq_planilla) y la pantalla solo las muestra. Acá está lo que la pantalla
// necesita decidir: cómo se dice cada estado, a quién le toca, en qué grupo de
// la lista cae cada planilla y cómo se escriben los números.

const n = v => (v == null || v === "" || Number.isNaN(Number(v)) ? 0 : Number(v));
const c2 = v => Math.round(n(v) * 100) / 100;

/** $1.234,56 — y −$60,00 para lo que se resta. */
export const plata = v => `${c2(v) < 0 ? "−" : ""}$${Math.abs(c2(v)).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** 1.234,50 — las cantidades, con dos decimales. */
export const cantidad = v => `${n(v) < 0 ? "−" : ""}${Math.abs(n(v)).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** «30 %», o vacío si no hay. */
export const pct = v => (v == null || v === "" ? "" : `${n(v).toLocaleString("es-EC", { maximumFractionDigits: 3 })} %`);

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const partes = f => { const m = String(f || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? { a: +m[1], m: +m[2] - 1, d: +m[3] } : null; };

/** «1 al 15 dic», «28 nov al 5 dic», «28 dic 2026 al 3 ene 2027». */
export function periodoCorto(desde, hasta) {
  const a = partes(desde), b = partes(hasta);
  if (!a && !b) return "sin período";
  if (!a || !b) { const x = a || b; return `${x.d} ${MESES[x.m]}`; }
  if (a.a !== b.a) return `${a.d} ${MESES[a.m]} ${a.a} al ${b.d} ${MESES[b.m]} ${b.a}`;
  if (a.m !== b.m) return `${a.d} ${MESES[a.m]} al ${b.d} ${MESES[b.m]}`;
  return `${a.d} al ${b.d} ${MESES[b.m]}`;
}

/** «1 al 15 de diciembre de 2026», como en su formato. */
export function periodoLargo(desde, hasta) {
  const a = partes(desde), b = partes(hasta);
  if (!a || !b) return periodoCorto(desde, hasta);
  const fin = `${b.d} de ${MESES_LARGOS[b.m]} de ${b.a}`;
  if (a.a !== b.a) return `${a.d} de ${MESES_LARGOS[a.m]} de ${a.a} al ${fin}`;
  if (a.m !== b.m) return `${a.d} de ${MESES_LARGOS[a.m]} al ${fin}`;
  return `${a.d} al ${fin}`;
}

/** «20/11/2026», para las listas. */
export function fechaCorta(f) {
  const a = partes(f);
  return a ? `${String(a.d).padStart(2, "0")}/${String(a.m + 1).padStart(2, "0")}/${a.a}` : "";
}

/** «20 de noviembre de 2026». */
export function fechaLarga(f) {
  const a = partes(f);
  return a ? `${a.d} de ${MESES_LARGOS[a.m]} de ${a.a}` : "";
}

// ── Los estados ──

export const APROBADAS = ["revisada_oficina", "aprobada_fiscalizador", "lista_para_pago", "pagada"];

/** ¿Se pagó menos que el total a pagar? Lo que falta pasa a la siguiente. */
export const pagadaEnParte = p => p?.estado === "pagada" && p.pagado != null && c2(p.pagado) < c2(p.total_a_pagar);

/** Se cerró en cero: los anticipos entregados (o los descuentos) ya la cubrían y no quedó nada por pagar. */
export const cerradaSinPago = p => p?.estado === "pagada" && p.pagado != null && c2(p.pagado) === 0
  && p.total_a_pagar != null && c2(p.total_a_pagar) <= 0;

/** Cómo se dice el estado de una planilla, y de qué color va. */
export function estadoDe(p) {
  const e = p?.estado;
  if (e === "borrador") return p.observada_texto ? { texto: "Observada", tono: "mal" } : { texto: "Borrador", tono: "gris" };
  if (e === "enviada") return { texto: "Enviada", tono: "ambar" };
  if (e === "aprobada_residente") return { texto: "Aprobada por el residente", tono: "ambar" };
  if (e === "revisada_oficina" || e === "aprobada_fiscalizador") return { texto: "Aprobada", tono: "ambar" };
  if (e === "lista_para_pago") return { texto: "Lista para pago", tono: "gris" };
  if (e === "pagada") {
    if (cerradaSinPago(p)) return { texto: "Cerrada sin pago", tono: "ok" };
    return pagadaEnParte(p) ? { texto: "Pagada en parte", tono: "ok" } : { texto: "Pagada", tono: "ok" };
  }
  if (e === "anulada") return { texto: "Anulada", tono: "gris" };
  return { texto: e || "", tono: "gris" };
}

/** A quién le toca el paso que sigue. */
export function leTocaA(p) {
  const e = p?.estado;
  if (e === "borrador") return p.observada_texto ? "Quien la cargó" : "Quien la carga";
  if (e === "enviada") return "Residente";
  if (e === "aprobada_residente") return "Oficina";
  if (e === "lista_para_pago") return "Oficina, para pagarla";
  return "";
}

/** El visto del residente lo da el residente; si no, el Director (igual que liq_es_residente en la base). */
export const esResidente = usuario => ["residente", "owner"].includes(usuario?.role);

/** Lo que esta persona puede hacer con la planilla en el paso en que está. */
export function queMeToca(p, usuario, puede) {
  const oficina = !!puede?.("liquidaciones.aprobar");
  const residente = esResidente(usuario);
  const e = p?.estado;
  return {
    editar: e === "borrador",
    aprobar: (e === "enviada" && residente) || (e === "aprobada_residente" && oficina),
    observar: (e === "enviada" && residente) || ((e === "aprobada_residente" || e === "lista_para_pago") && oficina),
    aprobarPrecio: (e === "enviada" && (residente || oficina)) || (e === "aprobada_residente" && oficina),
  };
}

/** ¿Esta planilla espera algo de esta persona? Aprobarla, corregirla si la observaron, o pagarla. */
export function meToca(p, usuario, puede) {
  const t = queMeToca(p, usuario, puede);
  return t.aprobar || (p?.estado === "borrador" && !!p.observada_texto)
    || (p?.estado === "lista_para_pago" && !!puede?.("liquidaciones.aprobar"));
}

// ── Los grupos de la lista ──

export const GRUPOS = [
  { id: "mias", texto: "Me toca a mí", tono: "brand" },
  { id: "por_aprobar", texto: "Por aprobar", tono: "ambar" },
  { id: "observadas", texto: "Observadas", tono: "mal" },
  { id: "para_pago", texto: "Listas para pago", tono: "gris" },
  { id: "pagadas", texto: "Pagadas", tono: "ok" },
  { id: "borradores", texto: "Borradores", tono: "gris" },
  { id: "todas", texto: "Todas", tono: "gris" },
];

export function estaEn(grupo, p, usuario, puede) {
  const e = p?.estado;
  if (grupo === "todas") return e !== "anulada";
  if (grupo === "mias") return meToca(p, usuario, puede);
  if (grupo === "por_aprobar") return e === "enviada" || e === "aprobada_residente" || e === "revisada_oficina" || e === "aprobada_fiscalizador";
  if (grupo === "observadas") return e === "borrador" && !!p.observada_texto;
  if (grupo === "para_pago") return e === "lista_para_pago";
  if (grupo === "pagadas") return e === "pagada";
  if (grupo === "borradores") return e === "borrador" && !p.observada_texto;
  return false;
}

/** Cuántas hay en cada grupo. */
export function contarGrupos(planillas = [], usuario, puede) {
  const out = {};
  for (const g of GRUPOS) out[g.id] = planillas.filter(p => estaEn(g.id, p, usuario, puede)).length;
  return out;
}

/** El grupo con que abre la lista: lo que le toca, si hay algo; si no, todas. */
export function grupoInicial(planillas = [], usuario, puede) {
  return planillas.some(p => meToca(p, usuario, puede)) ? "mias" : "todas";
}

// ── Lo que se escribe ──

/** Un número escrito a mano («1.234,5», «1234.5», «12,5») → número, o null si no es uno. */
export function leerNumero(texto) {
  let t = String(texto ?? "").trim().replace(/\s|\$/g, "");
  if (!t) return null;
  if (t.includes(",") && t.includes(".")) t = t.lastIndexOf(",") > t.lastIndexOf(".") ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  else if (t.includes(",")) t = t.replace(",", ".");
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
}

/** La ruta de un archivo de la liquidación en el almacenamiento. */
export function rutaDelArchivo({ contratoId, planillaId = null, nombre }, ahora = Date.now()) {
  const limpio = String(nombre || "archivo").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.-]+/g, "-").replace(/-+/g, "-").slice(-80);
  return `liquidaciones/${Number(contratoId)}/${planillaId ? `planilla-${Number(planillaId)}/` : ""}${ahora}-${limpio}`;
}

// ── Los papeles del control, para anexarlos a una planilla ──

const sinTildes = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/**
 * ¿Este papel del control responde a lo que se escribió en el buscador? Cada
 * palabra tiene que estar: en la TR, el nombre, el número, el detalle o el total.
 */
export function papelResponde(f, texto) {
  const palabras = sinTildes(texto).split(/\s+/).filter(Boolean);
  if (!palabras.length) return true;
  const donde = sinTildes([f?.tr ? `tr${f.tr} tr ${f.tr}` : "", f?.razon_social, f?.numero_factura, f?.detalle, f?.archivo_nombre,
    f?.total != null ? Number(f.total).toFixed(2) : ""].join(" "));
  return palabras.every(p => donde.includes(p.replace(",", ".")));
}
