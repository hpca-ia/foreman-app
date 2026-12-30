// LIQUIDACIONES A PROVEEDORES: las reglas que no tocan la base.
//
// Las cuentas NO están acá: las hace la base (migración 237, liq_cuentas y
// liq_planilla) y la pantalla solo las muestra. Acá está lo que la pantalla
// necesita decidir: cómo se dice cada estado, a quién le toca, en qué grupo de
// la lista cae cada planilla y cómo se escriben los números.

import { papelDe, esDeVenta } from "../compras/quePapelEs.js";
import { laPartida } from "../controlObra/gastosPorAprobar.js";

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

// ── Cambiarle el proveedor a un contrato que ya existe ──
//
// Hernán, 29/12/2026: «el proveedor sale automático del listado de
// proveedores; si le borro y quiero ingresar uno nuevo ya no lo busca». El
// casillero ahora busca siempre. Al elegir otro, su RUC viene con él: el RUC
// del contrato es el que trae los pagos del contratista, y uno viejo traería
// los pagos de otro.

/**
 * Qué RUC le queda al contrato y si el proveedor es otro.
 *
 * - Elegido de la lista (o escrito igual que uno del listado): su RUC.
 * - El mismo de antes con el nombre corregido: conserva el RUC que tenía.
 * - Otro que no trae RUC: queda vacío, y se avisa. No se le deja el del anterior.
 *
 * @param nombre      lo que quedó escrito
 * @param antes       { nombre, ruc } del contrato
 * @param enLista     el proveedor del listado que se llama así, si hay
 * @param elegidoRuc  el RUC del que se eligió de las sugerencias, si traía
 * @param esElMismo   (a, b) => ¿son el mismo proveedor por su nombre? (lib/proveedores)
 * @returns { nombre, ruc, otro, rucBorrado }
 */
export function alCambiarDeProveedor({ nombre, antes = {}, enLista = null, elegidoRuc = null, esElMismo = null } = {}) {
  const limpio = String(nombre || "").trim();
  const digitos = v => String(v ?? "").replace(/\D/g, "");
  const traido = digitos(elegidoRuc) ? String(elegidoRuc).trim() : digitos(enLista?.ruc) ? String(enLista.ruc).trim() : "";
  const deAntes = digitos(antes?.ruc);
  // El RUC manda; si alguno no lo tiene, decide el nombre.
  const mismo = traido && deAntes
    ? digitos(traido) === deAntes
    : !!esElMismo?.({ nombre: limpio }, { nombre: antes?.nombre });
  const ruc = traido || (mismo ? String(antes?.ruc || "").trim() : "");
  return { nombre: limpio, ruc: ruc || null, otro: !mismo, rucBorrado: !mismo && !!deAntes && !ruc };
}

/** Lo que se le dice a quien cambió el proveedor. Corregirle el nombre al mismo no dice nada. */
export function dichoDelCambioDeProveedor({ otro = false, ruc = null, rucBorrado = false, trajo = 0, quedaban = 0 } = {}) {
  if (!otro) return "";
  const partes = ["Cambiaste el proveedor del contrato."];
  if (rucBorrado && !ruc) partes.push("Borré el RUC del anterior: si sabés el de este, escribilo.");
  if (trajo > 0) partes.push(trajo === 1 ? "Traje un pago que ya se le hizo en el proyecto." : `Traje ${trajo} pagos que ya se le hicieron en el proyecto.`);
  if (quedaban > 0) {
    partes.push(quedaban === 1
      ? "Abajo, en «Anticipos entregados», sigue un pago que estaba de antes: si no es de este contrato, quitalo."
      : `Abajo, en «Anticipos entregados», siguen ${quedaban} pagos que estaban de antes: los que no sean de este contrato, quitalos.`);
  }
  return partes.join(" ");
}

/**
 * Se escribió una palabra para buscar («pintura») y se salió de la casilla sin
 * elegir a nadie: no se guarda como proveedor, y se dice qué hacer.
 * @param habia  ¿el contrato ya tenía proveedor?
 */
export function dichoDeLaBusquedaSinElegir(texto, habia = false) {
  const t = String(texto || "").trim();
  return `Con «${t}» buscaste por lo que se le compra, y no elegiste a nadie: ${habia ? "sigue el proveedor que estaba" : "el contrato todavía no tiene proveedor"}. `
    + "Elegí uno de la lista; si es un proveedor nuevo que se llama así, tocá la última opción de la lista.";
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

// ── Los comprobantes de los anticipos, que la planilla anexa sola ──
//
// Hernán, 29/12/2026: «Los anticipos deben tener documento subido a la orden de
// compra o caja chica, que jale los comprobantes a liquidación como anexo».
//
// Cada anticipo se trajo de un pago que ya tiene su papel en otro lado: el
// comprobante de pago que se subió en la orden de compra o en el control, o el
// papel de su TR o de su gasto de caja chica. La planilla no lo vuelve a
// pedir: lo anexa sola y abre el que hoy está allá.
//
// Y LA COTIZACIÓN (Hernán, 29/12/2026: «no solo quiero ver el comprobante de
// pago, también quiero ver la cotización en caso de existir, para verificar lo
// contratado… puedes traer los docs juntos o separados»). Van separados, cada
// uno con su nombre: al lado del comprobante, la cotización con la que se
// compró en la orden de compra de ese pago.

const texto = v => String(v ?? "").trim();
const mismo = (a, b) => a != null && b != null && Number(a) === Number(b);

/** Cómo se llama en la planilla un papel del control: «TR52 · Factura 001-001-000123 · Proveedor». */
export function nombreDelPapel(f) {
  const que = { factura: "Factura", recibo: "Recibo", nota_venta: "Nota de venta", proforma: "Proforma", anticipo: "Anticipo", pasaje: "Pasaje", nota_credito: "Nota de crédito" }[f?.clase] || "Papel";
  return [f?.tr ? `TR${f.tr}` : null, [que, texto(f?.numero_factura)].filter(Boolean).join(" "), texto(f?.razon_social) || null]
    .filter(Boolean).join(" · ");
}

/** De qué pago, de qué TR y de qué órdenes de compra sale un anticipo traído. */
function deDondeSale(fila, { pagos = [], facturas = [], ordenes = [] } = {}) {
  const pago = fila.origen === "control" ? pagos.find(p => mismo(p.id, fila.pago_id)) : null;
  const factura = facturas.find(f => mismo(f.id, pago?.factura_id ?? fila.factura_id)) || null;
  // Las órdenes de compra de ese pago: la que se pagó sin papel en el control, o la de su TR.
  const susOrdenes = fila.origen === "orden" ? [Number(fila.solicitud_id)].filter(Boolean)
    : factura ? ordenes.filter(o => mismo(o.factura_id, factura.id)).map(o => Number(o.id)) : [];
  return { pago, factura, susOrdenes };
}

/** Las órdenes de compra de las que sale un anticipo traído: la suya, o las de su TR. */
export const ordenesDeUnAnticipo = (fila, fuentes = {}) => (fila && fila.origen !== "manual" ? deDondeSale(fila, fuentes).susOrdenes : []);

/**
 * LA COTIZACIÓN CON LA QUE SE COMPRÓ en una orden de compra: la que se eligió
 * o, si la orden tiene una sola, esa. Una factura subida a la orden no es una
 * cotización. Con varias y ninguna elegida no se trae ninguna: una orden
 * guarda las de todos los que cotizaron, y la planilla no puede llevar la de
 * otro proveedor.
 *
 * @returns { papel, otroNombre? } · { varias: n } · {} si no hay ninguna
 *   otroNombre: la única que hay dice un nombre distinto al del proveedor de la orden
 */
export function cotizacionDeLaOrden(orden, adjuntos = [], nucleo = v => texto(v).toLowerCase()) {
  if (!orden?.id || orden.estado === "anulada") return {};
  const todas = (adjuntos || []).filter(a => mismo(a.solicitud_id, orden.id) && a.tipo === "cotizacion"
    && !esDeVenta(papelDe(a)) && texto(a.storage_path));
  const elegida = orden.proforma_id != null ? todas.find(a => mismo(a.id, orden.proforma_id)) : null;
  const papel = elegida || (todas.length === 1 ? todas[0] : null);
  if (!papel) return todas.length > 1 ? { varias: todas.length } : {};
  const suyo = texto(orden.proveedor), otro = texto(papel.proveedor);
  return !elegida && suyo && otro && nucleo(suyo) !== nucleo(otro) ? { papel, otroNombre: otro } : { papel };
}

/**
 * Los papeles de UN anticipo. Primero el comprobante del pago: el que se subió
 * en el control y los que se subieron en su orden de compra (si la orden tiene
 * varios pagos, el del mismo valor). Si el pago no tiene ninguno, el papel de
 * su TR o de su gasto de caja chica. El de uno escrito a mano es el que se le
 * subió. Y al final, si la tiene, la cotización de su orden de compra.
 *
 * @param fila     el anticipo, como está en liq_anticipos
 * @param fuentes  { pagos, facturas, gastos, ordenes, adjuntos, nucleo }: lo que se leyó de cada lado
 * @returns [{ nombre, ruta, que }] · `que`: "pago" (un comprobante de pago), "papel" o "cotizacion"
 */
export function comprobantesDelAnticipo(fila, fuentes = {}) {
  const { gastos = [], ordenes = [], adjuntos = [], nucleo } = fuentes;
  const out = [];
  const pone = (nombre, ruta, que) => { if (texto(ruta) && !out.some(x => x.ruta === texto(ruta))) out.push({ nombre, ruta: texto(ruta), que }); };
  if (!fila) return out;
  if (fila.origen === "manual") {
    pone(texto(fila.archivo_nombre) || "Papel del anticipo", fila.archivo_path, "papel");
    return out;
  }
  const { pago, factura, susOrdenes } = deDondeSale(fila, fuentes);
  const deLaTr = factura?.tr ? ` · TR${factura.tr}` : "";
  if (pago) pone(`Comprobante de pago${deLaTr}`, pago.archivo_url, "pago");
  const deLaOrden = adjuntos.filter(x => x.tipo === "pago" && susOrdenes.includes(Number(x.solicitud_id)) && texto(x.storage_path));
  // Una orden con varios pagos tiene varios comprobantes: va el de este valor. Si ninguno lo dice, van todos.
  const elSuyo = deLaOrden.filter(x => x.monto != null && Math.abs(Number(x.monto) - Number(fila.monto)) < 0.005);
  for (const x of (elSuyo.length ? elSuyo : deLaOrden)) pone(`Comprobante de pago · ODC${x.solicitud_id}${deLaTr}`, x.storage_path, "pago");
  if (!out.length) {
    if (factura) pone(nombreDelPapel(factura) || "Papel del control", factura.archivo_url, "papel");
    const gasto = gastos.find(g => mismo(g.id, fila.origen === "caja" ? fila.caja_gasto_id : factura?.caja_gasto_id));
    if (!out.length && gasto) pone(`Papel de la caja chica${deLaTr}`, gasto.archivo_url, "papel");
  }
  for (const id of susOrdenes) {
    const c = cotizacionDeLaOrden(ordenes.find(o => mismo(o.id, id)) || { id }, adjuntos, nucleo);
    if (c.papel) pone(`Cotización · ODC${id}`, c.papel.storage_path, "cotizacion");
  }
  return out;
}

/** ¿Es un comprobante (del pago, o su papel) y no la cotización? */
export const esComprobante = x => !!x && x.que !== "cotizacion";

/** Cómo se llama cada papel al lado de su anticipo. */
export const rotuloDelPapel = x => (x?.que === "pago" ? "Comprobante de pago" : x?.que === "cotizacion" ? "Cotización" : "Su papel");

/**
 * Lo que hay que saber de la cotización de un anticipo cuando no se trae, o
 * cuando la que se trae puede no ser la suya. "" si no hay nada que decir.
 */
export function sobreLaCotizacion(fila, fuentes = {}) {
  if (!fila || fila.origen === "manual") return "";
  const { ordenes = [], adjuntos = [], nucleo } = fuentes;
  const dicho = [];
  for (const id of deDondeSale(fila, fuentes).susOrdenes) {
    const c = cotizacionDeLaOrden(ordenes.find(o => mismo(o.id, id)) || { id }, adjuntos, nucleo);
    if (c.varias) dicho.push(`La orden de compra ${id} tiene ${c.varias} cotizaciones y no dice con cuál se compró: no se trae ninguna. Se elige en la orden.`);
    else if (c.otroNombre) dicho.push(`La cotización de la orden de compra ${id} dice otro nombre: «${c.otroNombre}».`);
  }
  return dicho.join(" ");
}

/** «ODC12 · TR45 · 03/12/2026 · $1.200,00»: cuál anticipo es, para decir a qué respalda su comprobante. */
export function cualAnticipo(a) {
  return [a?.de_donde || "A mano", a?.tr ? `TR${a.tr}` : null, fechaCorta(a?.fecha) || null, plata(a?.monto)].filter(Boolean).join(" · ");
}

/**
 * Los anexos que una planilla trae sola: el comprobante, y la cotización si
 * la tiene, de cada anticipo que ella ve por primera vez (los de antes ya
 * fueron en su planilla). Si el mismo papel ya está anexado a mano, no se
 * repite; tampoco la cotización de una orden con dos anticipos.
 *
 * @param anticipos  los de la planilla, cada uno con `nuevo`
 * @param papeles    { [id del anticipo]: [{ nombre, ruta, que }] }
 * @param yaEstan    las rutas de los anexos que la planilla ya tiene
 */
export function anexosDeLosAnticipos(anticipos = [], papeles = {}, yaEstan = []) {
  const vistas = new Set(yaEstan.map(texto).filter(Boolean));
  const out = [];
  for (const a of anticipos) {
    if (!a?.nuevo) continue;
    (papeles?.[a.id] || []).forEach((p, j) => {
      if (!texto(p.ruta) || vistas.has(texto(p.ruta))) return;
      vistas.add(texto(p.ruta));
      out.push({ id: `anticipo-${a.id}-${j}`, de_anticipo: true, anticipo_id: a.id, que: p.que, nombre: p.nombre, storage_path: texto(p.ruta), nota: null,
        para: `Anticipo: ${cualAnticipo(a)}` });
    });
  }
  return out;
}

/**
 * La planilla con los comprobantes de sus anticipos: cada anticipo con sus
 * `papeles`, y los de los nuevos sumados al final de `archivos`, que es de
 * donde salen la lista de anexos, el PDF y el Excel.
 */
export function conComprobantes(d, papeles, notas = {}) {
  if (!d || !papeles) return d;
  const anticipos = (d.anticipos || []).map(a => ({ ...a, papeles: papeles[a.id] || [], sobre_la_cotizacion: notas?.[a.id] || "" }));
  const propios = (d.archivos || []).filter(a => !a.de_anticipo);
  return { ...d, anticipos, archivos: [...propios, ...anexosDeLosAnticipos(anticipos, papeles, propios.map(a => a.storage_path))] };
}

// ── A qué va un renglón: un rubro, o una orden de cambio por aprobar ──
//
// Hernán, 29/12/2026: «para qué se pondría a qué rubro del presupuesto se pone
// cada rubro?... se debe poder escoger de las ODC aún no aprobadas también».
// El trabajo de una orden de cambio que el cliente todavía no aprobó no tiene
// rubro en el presupuesto de la obra: el renglón va contra su adición, y al
// aprobarse pasa solo al rubro que sale de ella (migración 247). Es lo mismo
// que ya hacen las facturas del control, la caja chica y las órdenes de compra.

/**
 * @param fila    { obra_rubro_id, orden_cambio_linea_id }: un renglón del contrato o un trabajo adicional
 * @param rubro   el rubro de la obra de `obra_rubro_id`, si está a la vista
 * @param ordenes, lineas  las órdenes de cambio de la obra y sus partidas (vacías para quien no las ve)
 * @returns { tipo: "rubro" | "partida" | "falta", numero, texto, espera, porque }
 *          `espera`: true si la orden todavía se puede aprobar, false si ya no, null si no se sabe
 */
export function destinoDelRenglon(fila, { rubro = null, ordenes = [], lineas = [] } = {}) {
  if (fila?.obra_rubro_id) {
    return { tipo: "rubro", numero: String(rubro?.numero ?? rubro?.codigo ?? "·"), texto: rubro?.descripcion || "", espera: null, porque: "" };
  }
  if (!fila?.orden_cambio_linea_id) return { tipo: "falta", numero: "", texto: "", espera: null, porque: "" };
  const p = laPartida(fila.orden_cambio_linea_id, ordenes, lineas);
  // Sin el código es que esta persona no ve las órdenes de cambio: no se dice ni que espera ni que no.
  if (!p.codigo) return { tipo: "partida", numero: "Orden de cambio", texto: "", espera: null, porque: "" };
  return { tipo: "partida", numero: p.codigo, texto: p.texto, espera: p.espera, porque: p.espera ? "" : p.porque };
}

/** Cómo se dice ese destino en su botón. `corto`: sin la descripción, para una columna angosta. */
export function dichoDelDestino(d, { corto = false, largo = 28 } = {}) {
  if (!d || d.tipo === "falta") return corto ? "Elegir" : "Elegir rubro";
  if (d.tipo === "rubro") return corto ? d.numero : `${d.numero} ${String(d.texto || "").slice(0, largo)}`.trim();
  if (d.espera === false) return corto ? `${d.numero}: elegir` : `${d.numero} ya no espera: elegir rubro`;
  const cabeza = d.espera ? `${d.numero} por aprobar` : d.numero;
  return corto || !d.texto ? cabeza : `${cabeza} · ${String(d.texto).slice(0, Math.max(8, largo - 10))}`;
}

/** Lo que se lee al dejar el cursor encima: la descripción entera, o por qué ya no espera. */
export function detalleDelDestino(d) {
  if (!d || d.tipo === "falta") return "";
  if (d.tipo === "rubro") return d.texto || "";
  if (d.espera === false) return `${d.porque} Hay que elegirle un rubro.`.trim();
  return [d.texto, d.espera ? "Al aprobarse la orden de cambio, pasa solo a su rubro." : ""].filter(Boolean).join(" · ");
}
