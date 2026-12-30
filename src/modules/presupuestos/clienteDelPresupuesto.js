// EL CLIENTE DE UN PRESUPUESTO SE PUEDE CAMBIAR.
//
// Hernán, 30/12/2026: «¿Por qué presupuesto de grupo global sale como chronix?
// ¿cómo poder cambiar eso? de ahí vino la base pero deseo cambiar».
//
// El presupuesto se había armado como copia de otro, y la copia se lleva también
// el cliente. El nombre del presupuesto se podía cambiar; el cliente no: se
// elegía una sola vez, al crearlo. Y es el cliente el que sale escrito en el PDF
// y en el Excel.
//
// Acá está lo que decide la lista: qué clientes coinciden con lo escrito, y
// cuándo lo escrito es un cliente nuevo. Si ya hay uno que se llama igual
// —aunque cambien las mayúsculas o los acentos— no se ofrece crearlo de nuevo:
// se elige el que está.

const llano = t => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();

/**
 * @param clientes  [{ id, nombre }]
 * @param texto     lo que se va escribiendo
 * @returns { coinciden, nuevo } — `nuevo` es el nombre a crear, o "" si no corresponde
 */
export function clientesQueCoinciden(clientes = [], texto = "") {
  const q = llano(texto);
  const enOrden = [...(clientes || [])].filter(c => c && String(c.nombre || "").trim())
    .sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), "es"));
  const coinciden = q ? enOrden.filter(c => llano(c.nombre).includes(q)) : enOrden;
  const yaEsta = q && enOrden.some(c => llano(c.nombre) === q);
  return { coinciden, nuevo: q && !yaEsta ? String(texto).replace(/\s+/g, " ").trim() : "" };
}

/** Lo que se escribe en el presupuesto: el cliente por su número y también por su nombre, que es el que sale en el papel. */
export const filaDelCliente = cliente => ({ cliente_id: cliente?.id ?? null, cliente_nombre: String(cliente?.nombre || "").trim() });
