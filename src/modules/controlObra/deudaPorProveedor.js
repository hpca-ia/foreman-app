// LA DEUDA CON PROVEEDORES, JUNTA POR PROVEEDOR.
//
// La cuenta la hace la base, una sola vez para todas las pantallas
// (deuda_con_proveedores, migración 225): una fila por orden de compra y una por
// papel sin orden, cada una con su deuda con factura y sin factura. Acá solo se
// juntan esas filas por proveedor y se suman, en centavos: sumar plata en
// decimales deja restos de un centavo.
//
// Hernán, 15/12/2026: «Arriba: Total que debemos | Con factura | Sin factura.
// Por proveedor: total de OC, pagado, deuda con factura, deuda sin factura y
// deuda total». Lo pagado de más va aparte, «sin restarlo de la deuda con otros
// proveedores»; las aprobadas que nadie compró, también aparte: no son deuda.
//
// Sin base ni pantalla, para poder probarlo.

const cent = v => Math.round((Number(v) || 0) * 100);
const plata = c => c / 100;
const n = v => Number(v) || 0;
const nombreEnClave = t => String(t || "").trim().toUpperCase();
const SIN = "SIN PROVEEDOR";

/** De quién es una fila: el RUC si lo tiene; si no, el nombre. */
export const claveDeLaFila = f => String(f?.ruc || "").trim() || nombreEnClave(f?.proveedor) || SIN;

/**
 * Una orden comprada, o un papel por algo que se compró. No lo es una aprobada
 * que nadie compró, ni un vale, ni una proforma suelta que nadie pagó.
 */
export const esCompra = f => (f?.tipo === "orden" ? ["comprada", "recibida"].includes(f.estado)
  : f?.estado !== "nota_credito" && Number(f?.valor) > 0 && (f?.estado !== "proforma" || Number(f?.pagado) > 0.005));

const CAMPOS = ["valorOrdenes", "comprado", "pagado", "retenido", "aOficina", "deuda", "conFactura", "sinFactura", "aFavor", "sinComprar", "faltaFacturar"];

/**
 * @param filas  las de deuda_con_proveedores
 * @returns [{ clave, ruc, nombre, valorOrdenes, comprado, pagado, retenido, aOficina, deuda, conFactura, sinFactura,
 *             aFavor, sinComprar, faltaFacturar, alertas, obras: [obraId], filas }]
 *   ordenadas por lo que se debe, de mayor a menor, y después por lo comprado.
 *
 * La fila sin RUC va a la cuenta del proveedor que tiene ese mismo nombre con
 * RUC: una orden sin papel solo tiene el nombre que escribió compras, y abrirle
 * una cuenta aparte mostraría dos veces al mismo proveedor.
 */
export function deudaPorProveedor(filas = []) {
  const cuentas = new Map();
  const deNombre = new Map();  // el nombre en mayúsculas → la cuenta con RUC
  const conRuc = f => !!String(f?.ruc || "").trim();
  const ordenadas = [...(filas || [])].filter(Boolean).sort((a, b) => Number(conRuc(b)) - Number(conRuc(a)));

  for (const f of ordenadas) {
    const nombre = nombreEnClave(f.proveedor);
    let clave = claveDeLaFila(f);
    if (!conRuc(f) && nombre && nombre !== SIN && deNombre.has(nombre)) clave = deNombre.get(nombre);
    if (!cuentas.has(clave)) {
      cuentas.set(clave, { clave, ruc: conRuc(f) ? String(f.ruc).trim() : "", nombre: String(f.proveedor || "").trim() || "Sin proveedor",
        ...Object.fromEntries(CAMPOS.map(k => [k, 0])), alertas: 0, obras: new Set(), filas: [] });
    }
    if (conRuc(f) && nombre && nombre !== SIN && !deNombre.has(nombre)) deNombre.set(nombre, clave);
    const c = cuentas.get(clave);
    // Entre dos nombres para el mismo RUC gana el más largo: suele ser el completo.
    if (String(f.proveedor || "").trim().length > c.nombre.length) c.nombre = String(f.proveedor).trim();
    if (esCompra(f)) {
      if (f.tipo === "orden") c.valorOrdenes += cent(f.valor);
      c.comprado += cent(f.valor);
      c.pagado += cent(f.pagado);
      c.retenido += cent(f.retenido);
      c.aOficina += cent(f.a_oficina);
    }
    c.deuda += cent(f.deuda);
    c.conFactura += cent(f.con_factura);
    c.sinFactura += cent(f.sin_factura);
    c.aFavor += cent(f.a_favor);
    c.sinComprar += cent(f.sin_comprar);
    c.faltaFacturar += cent(f.falta_facturar);
    if (f.alerta) c.alertas += 1;
    if (f.obra_id != null) c.obras.add(Number(f.obra_id));
    c.filas.push(f);
  }

  return [...cuentas.values()]
    .map(c => ({ ...c, ...Object.fromEntries(CAMPOS.map(k => [k, plata(c[k])])), obras: [...c.obras],
      filas: c.filas.sort((a, b) => String(b.fecha || "").localeCompare(String(a.fecha || ""))) }))
    .sort((a, b) => b.deuda - a.deuda || b.comprado - a.comprado || a.nombre.localeCompare(b.nombre));
}

/** Los totales de arriba. */
export function totalesDeLaDeuda(cuentas = []) {
  const t = Object.fromEntries(CAMPOS.map(k => [k, 0]));
  let proveedores = 0, debemos = 0;
  for (const c of cuentas || []) {
    proveedores += 1;
    if (c.deuda > 0.005) debemos += 1;
    CAMPOS.forEach(k => { t[k] += cent(c[k]); });
  }
  return { proveedores, debemos, ...Object.fromEntries(CAMPOS.map(k => [k, plata(t[k])])) };
}

// ── PARA LA PANTALLA ──────────────────────────────────────────────────────────

/** Los filtros por tipo de deuda (Hernán, 15/12/2026). */
export const TIPOS_DE_DEUDA = [
  { id: "todo", label: "Todos" },
  { id: "debe", label: "Les debemos" },
  { id: "con", label: "Con factura" },
  { id: "sin", label: "Sin factura" },
  { id: "favor", label: "A favor" },
  { id: "sin_comprar", label: "Aprobado sin comprar" },
];

const POR_TIPO = {
  todo: () => true,
  debe: x => Number(x.deuda) > 0.005,
  con: x => Number(x.con_factura ?? x.conFactura) > 0.005,
  sin: x => Number(x.sin_factura ?? x.sinFactura) > 0.005,
  favor: x => Number(x.a_favor ?? x.aFavor) > 0.005,
  sin_comprar: x => Number(x.sin_comprar ?? x.sinComprar) > 0.005,
};

/** ¿Esta fila, o esta cuenta, tiene ese tipo de deuda? Sirve para las dos formas. */
export const esDelTipo = (x, tipo = "todo") => (POR_TIPO[tipo] || POR_TIPO.todo)(x || {});

/** Las filas de un proyecto, o de todos (obra = null). */
export const deLaObra = (filas = [], obra = null) =>
  obra == null ? [...(filas || [])] : (filas || []).filter(f => Number(f.obra_id) === Number(obra));

/** Buscar un proveedor por nombre o RUC, sin tildes y sin importar mayúsculas. */
const pelar = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const buscarCuentas = (cuentas = [], texto = "") => {
  const q = pelar(texto).trim();
  return q ? cuentas.filter(c => pelar(c.nombre).includes(q) || pelar(c.ruc).includes(q)) : cuentas;
};

/** Las filas de una cuenta, juntas por proyecto: [{ obraId, filas, deuda }], el que más debe primero. */
export function porObra(filas = []) {
  const m = new Map();
  for (const f of filas || []) {
    const k = f.obra_id == null ? null : Number(f.obra_id);
    if (!m.has(k)) m.set(k, { obraId: k, filas: [], deuda: 0 });
    const o = m.get(k);
    o.filas.push(f);
    o.deuda += cent(f.deuda);
  }
  return [...m.values()].map(o => ({ ...o, deuda: plata(o.deuda) })).sort((a, b) => b.deuda - a.deuda || (a.obraId ?? 0) - (b.obraId ?? 0));
}

/** Qué es una fila, en pocas palabras: «Orden N° 22», «Anticipo», «Pago sin factura»… */
export function queEs(f, etiquetas = {}) {
  if (f?.tipo === "orden") return `Orden N° ${f.solicitud_id}${f.estado === "aprobada" ? " · aprobada, sin comprar" : ""}`;
  // Cargado como factura, pero sin número, sin RUC y sin clave: un pago a cuenta.
  if (f?.estado === "factura" && (Number(f.sin_factura) > 0.005 || Number(f.falta_facturar) > 0.005)) return "Pago sin factura";
  return etiquetas[f?.estado] || (f?.estado ? f.estado[0].toUpperCase() + f.estado.slice(1) : "Documento");
}

/** Lo que avisa una fila. */
export const AVISOS_DE_LA_DEUDA = {
  facturado_mayor: "la factura pasa a la orden: vale lo facturado",
  pagado_de_mas: "pagado de más: va a favor",
  sin_monto: "la orden no tiene un monto cierto: no se puede decir cuánto se debe",
  pagada_sin_documento: "pagada en Compras, sin ningún papel en el control",
};

// ── PENDIENTES DE FACTURA ─────────────────────────────────────────────────────
//
// Hernán, 15/12/2026: «Lista: OC sin factura, OC facturadas parcialmente (con
// el monto pendiente de facturar) y pagos o anticipos sin factura, aunque
// estén totalmente pagados o no tengan OC. Ordenada por antigüedad; resalta lo
// de más de 30 días. Si un pago pertenece a una OC, se muestra dentro de esa OC».
// La caja chica y el rol de mano de obra no entran: se rinden por su lado.

export const DIAS_VIEJO = 30;
const FUERA_DE_PENDIENTES = ["caja_chica", "rol"];

function estadoPendiente(f) {
  const valor = n(f.valor), pagado = n(f.pagado), facturado = n(f.facturado);
  const pago = pagado <= 0.005 ? "sin pagos" : pagado + 0.005 >= valor ? "pagado" : "pagado en parte";
  if (f.tipo === "orden") {
    if (f.estado === "aprobada") return `Aprobada, sin comprar · ${pago}`;
    return `${facturado > 0.005 ? "Facturada en parte" : "Sin factura"} · ${pago}`;
  }
  const que = f.estado === "anticipo" ? "Anticipo sin liquidar" : f.estado === "proforma" ? "Proforma sin su factura" : "Pago sin factura";
  return `${que} · ${pago}`;
}

/**
 * Lo que todavía no tiene factura, el más viejo primero.
 * @param filas  las de deuda_con_proveedores
 * @param trDe   (facturaId) => el número de su TR, o null
 * @returns [{ clave, tipo, solicitudId, facturaId, obraId, leadId, proveedor, ruc, codigo, fecha, dias,
 *             valor, pagado, sinFactura, estado, viejo }]
 */
export function pendientesDeFactura(filas = [], trDe = () => null) {
  return (filas || [])
    .filter(f => n(f.falta_facturar) > 0.005 && !FUERA_DE_PENDIENTES.includes(f.origen))
    .map(f => {
      const tr = f.tipo === "orden" ? null : trDe(f.factura_id);
      const codigo = f.tipo === "orden" ? `ODC${f.solicitud_id}` : tr ? (f.lead_id ? `PR${f.lead_id}-TR${tr}` : `TR${tr}`) : "";
      const dias = f.dias == null ? null : Number(f.dias);
      return {
        clave: `${f.tipo}-${f.solicitud_id ?? f.factura_id}`, tipo: f.tipo,
        solicitudId: f.solicitud_id == null ? null : Number(f.solicitud_id),
        facturaId: f.factura_id == null ? null : Number(f.factura_id),
        obraId: f.obra_id == null ? null : Number(f.obra_id), leadId: f.lead_id == null ? null : Number(f.lead_id),
        proveedor: f.proveedor || "Sin proveedor", ruc: f.ruc || "", codigo, fecha: f.fecha || null, dias,
        valor: n(f.valor), pagado: n(f.pagado), sinFactura: n(f.falta_facturar),
        estado: estadoPendiente(f), viejo: dias != null && dias > DIAS_VIEJO,
      };
    })
    .sort((a, b) => (b.dias ?? -1) - (a.dias ?? -1) || b.sinFactura - a.sinFactura);
}

/** Cuántos, cuánto, y cuánto de eso tiene más de 30 días. */
export function totalesPendientes(lista = []) {
  const t = { cuantos: 0, sinFactura: 0, viejos: 0, sinFacturaViejo: 0 };
  for (const p of lista) {
    t.cuantos += 1; t.sinFactura += cent(p.sinFactura);
    if (p.viejo) { t.viejos += 1; t.sinFacturaViejo += cent(p.sinFactura); }
  }
  return { ...t, sinFactura: plata(t.sinFactura), sinFacturaViejo: plata(t.sinFacturaViejo) };
}

// ── LA DEUDA EN LAS TARJETAS DE UNA OBRA ──────────────────────────────────────
//
// La pestaña Proveedores de la obra arma sus tarjetas papel por papel —ahí se
// registra cada pago— y le suma las órdenes sin documento (ordenesPorPagar.js).
// Lo que se debe lo pone la base: cada fila va a la tarjeta de su RUC o, si no
// tiene RUC, a la del mismo nombre, la misma regla que usan las tarjetas.

/**
 * @param filas    las de deuda_con_proveedores de esa obra
 * @param cuentas  las tarjetas: [{ clave, nombre }]
 * @returns { porClave: Map(clave → { deuda, conFactura, sinFactura, aFavor }), sinTarjeta }
 */
export function deudaPorTarjeta(filas = [], cuentas = []) {
  const porClave = new Map();
  const nombre = t => String(t || "").trim().toUpperCase();
  let sinTarjeta = 0;
  for (const f of filas || []) {
    const clave = claveDeLaFila(f);
    const c = (cuentas || []).find(x => x.clave === clave)
      || (!String(f.ruc || "").trim() ? (cuentas || []).find(x => nombre(x.nombre) === nombre(f.proveedor)) : null);
    if (!c) { sinTarjeta += cent(f.deuda); continue; }
    if (!porClave.has(c.clave)) porClave.set(c.clave, { deuda: 0, conFactura: 0, sinFactura: 0, aFavor: 0 });
    const t = porClave.get(c.clave);
    t.deuda += cent(f.deuda); t.conFactura += cent(f.con_factura); t.sinFactura += cent(f.sin_factura); t.aFavor += cent(f.a_favor);
  }
  for (const [k, t] of porClave) porClave.set(k, { deuda: plata(t.deuda), conFactura: plata(t.conFactura), sinFactura: plata(t.sinFactura), aFavor: plata(t.aFavor) });
  return { porClave, sinTarjeta: plata(sinTarjeta) };
}

// ── LA DEUDA EN LA VENTANA DE LA ORDEN ────────────────────────────────────────
//
// «La plata de esta compra» (plataDeLaCompra, en compras/anticipo.js) dice
// cuánto se le debe al proveedor. En una orden comprada, ese número es el de la
// base: el mismo de Proveedores y de Fondos, con su parte con factura y sin
// factura. Y si la factura dice otro monto que la orden, se dice cuál vale.

const enDolares = v => `$${(Number(v) || 0).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * @param plata  lo de plataDeLaCompra: { filas, avisos }
 * @param fila   la de la orden en deuda_con_proveedores, o null
 * @returns otro { filas, avisos }; el mismo si no hay fila o la orden no está comprada
 */
export function conLaDeudaDeLaBase(plata, fila) {
  if (!plata || !fila || !["comprada", "recibida"].includes(fila.estado)) return plata;
  const filas = [...plata.filas];
  const deuda = n(fila.deuda), con = n(fila.con_factura), sin = n(fila.sin_factura);
  const i = filas.findIndex(f => f.k === "debe");
  if (deuda > 0.005) {
    const nota = [con > 0.005 && `con factura ${enDolares(con)}`, sin > 0.005 && `sin factura ${enDolares(sin)}`].filter(Boolean).join(" · ");
    const debe = { k: "debe", etiqueta: "Se le debe al proveedor", valor: deuda, ...(nota ? { nota } : {}) };
    if (i >= 0) filas[i] = debe; else filas.push(debe);
  } else if (i >= 0 && n(filas[i].valor) > 0.005) {
    filas[i] = { k: "debe", etiqueta: "Se le debe al proveedor", texto: "Nada: está pagada entera" };
  }
  // La factura por otro monto que la orden: la cuenta va por lo que vale.
  if (fila.valor != null && fila.valor_orden != null && Math.abs(n(fila.valor) - n(fila.valor_orden)) > 0.005) {
    const j = filas.findIndex(f => f.k === "compra");
    filas.splice(j >= 0 ? j + 1 : 0, 0, { k: "vale", etiqueta: "Vale según la factura", valor: n(fila.valor) });
  }
  return { ...plata, filas };
}
