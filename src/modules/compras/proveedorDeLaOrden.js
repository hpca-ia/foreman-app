// A QUIÉN SE LE COMPRA, PARA EL LISTADO.
//
// Hernán, 14/12/2026: «en el listado de las órdenes agregá una columna del
// proveedor y luego el concepto; ahora aparece el concepto y es difícil
// buscar». La orden guarda su proveedor recién cuando se elige una cotización
// o se carga la factura. Antes de eso el nombre está solo en la cotización que
// se subió, y la orden no aparecía ni buscándola por él.

const limpio = v => String(v ?? "").replace(/\s+/g, " ").trim();
const clave = v => limpio(v).toUpperCase();

/**
 * @param orden    la de la lista: { id, proveedor, proforma_id }
 * @param papeles  los adjuntos de las órdenes: { id, solicitud_id, tipo, proveedor, nombre }
 * @returns { nombre, cotizan, dudoso }
 *   nombre   a quién se le compra: el de la orden, el de la cotización elegida,
 *            o el único que cotizó. "" si todavía no se sabe.
 *   cotizan  si cotizaron varios y no se eligió ninguno, sus nombres
 *   dudoso   ese nombre es el de un archivo: hay que escribir el proveedor
 */
export function proveedorDeLaOrden(orden, papeles = []) {
  const suyos = (papeles || []).filter(a => Number(a.solicitud_id) === Number(orden?.id)).map(a => a.nombre);
  const es = nombre => ({ nombre, cotizan: [], ...(pareceNombreDeArchivo(nombre, suyos) ? { dudoso: true } : {}) });
  if (limpio(orden?.proveedor)) return es(limpio(orden.proveedor));
  const cotizaciones = (papeles || []).filter(a => Number(a.solicitud_id) === Number(orden?.id)
    && (a.tipo || "cotizacion") === "cotizacion" && limpio(a.proveedor));
  const elegida = orden?.proforma_id != null ? cotizaciones.find(a => Number(a.id) === Number(orden.proforma_id)) : null;
  if (elegida) return es(limpio(elegida.proveedor));
  const nombres = [...new Map(cotizaciones.map(a => [clave(a.proveedor), limpio(a.proveedor)])).values()];
  return nombres.length === 1 ? es(nombres[0]) : { nombre: "", cotizan: nombres };
}

// ── EL NOMBRE DEL ARCHIVO NO ES UN PROVEEDOR ──
//
// Cuando NOVA no leía de quién era el papel, quedaba como proveedor el nombre
// del archivo: «Proforma 99 de prueba», «captura-2026-01-02». Así salía en
// el listado y en el documento que se le manda. Ya no se pone; en las que
// quedaron se avisa, y se escribe a mano (Hernán, 14/12/2026: «llenar de manera
// manual el proveedor también, porque en el listado no salen algunos bien»).

const sinExtension = v => limpio(v).replace(/\.[a-z0-9]{2,5}$/i, "").trim();
const DE_ARCHIVO = /\d{4}|(^|[^a-záéíóúñ])(prof|proformas?|cotizaci[oó]n(es)?|cotiz|presupuesto|factura|captura|pantalla|screenshot|scan|escaneo|img|image|foto|whatsapp|documento)([^a-záéíóúñ]|$)/i;

/**
 * ¿El proveedor escrito es el nombre de un archivo? Tiene que ser igual al del
 * papel Y sonar a archivo: «METALES.pdf» de METALES está bien puesto.
 * @param archivos  los nombres de los papeles de esa orden
 */
export function pareceNombreDeArchivo(nombre, archivos = []) {
  const suyo = clave(nombre);
  if (!suyo || !DE_ARCHIVO.test(suyo)) return false;
  // Al guardarse se cortaba en 60 letras.
  return (archivos || []).some(a => { const b = clave(sinExtension(a)); return !!b && (b === suyo || b.slice(0, 60).trim() === suyo); });
}

/**
 * Qué más hay que corregir cuando se escribe a mano el proveedor de la orden:
 * lo que tenía el mismo nombre equivocado. Un nombre distinto es otro dato —el
 * comercial de la cotización, la razón social de la factura— y no se toca.
 *
 * @param papel    la cotización con la que se compra, o null
 * @param factura  el documento del control, o null
 * @returns { papel: bool, factura: bool }
 */
export function quienMasTieneEseNombre({ antes, papel = null, factura = null, elegida = false }) {
  const mal = clave(antes);
  const igual = v => !clave(v) || clave(v) === mal;
  return {
    // Sin una elegida, la única cotización se reconoce por el nombre: tienen que decir lo mismo.
    papel: !!papel && (igual(papel.proveedor) || !elegida || pareceNombreDeArchivo(papel.proveedor, [papel.nombre])),
    factura: !!factura && !factura.anulada_at && igual(factura.razon_social),
  };
}
