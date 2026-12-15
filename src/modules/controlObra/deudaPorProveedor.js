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

const CAMPOS = ["valorOrdenes", "comprado", "pagado", "retenido", "deuda", "conFactura", "sinFactura", "aFavor", "sinComprar", "faltaFacturar"];

/**
 * @param filas  las de deuda_con_proveedores
 * @returns [{ clave, ruc, nombre, valorOrdenes, comprado, pagado, retenido, deuda, conFactura, sinFactura,
 *             aFavor, sinComprar, faltaFacturar, alertas, obras: [obraId], filas }]
 *   ordenadas por lo que se debe, de mayor a menor.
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
    .sort((a, b) => b.deuda - a.deuda || a.nombre.localeCompare(b.nombre));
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
