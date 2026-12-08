// LA CANTIDAD QUE DICE EL PAPEL.
//
// Hernán, 7/12/2026, después de llenar un presupuesto con un Excel de más de
// cien renglones: «aparentemente algo está mal» con la plata. Nueve renglones
// traían precio y la cantidad escrita en 0,00 —cosas que quien cotizó dejó a
// la vista sin contarlas— y entraron con cantidad 1: varios miles de dólares
// que el papel no decía.
//
// La cuenta era `cantidad || 1`. Está pensada para el renglón que NO trae
// cantidad porque es un global («Transporte: $350»), y ahí está bien: vale
// por 1. Pero trataba igual al que SÍ la trae, y en cero.
//
//   · sin cantidad (no viene, está vacía o no es un número): es un global, 1;
//   · una cantidad escrita, también el 0: esa.

export function cantidadCotizada(v) {
  if (v === null || v === undefined) return 1;
  if (typeof v === "string" && !v.trim()) return 1;
  const x = Number(v);
  return Number.isFinite(x) ? x : 1;
}

/** ¿El renglón trae precio y la cantidad escrita en cero? No suma, y en la revisión se dice. */
export const cotizadoEnCero = r => cantidadCotizada(r?.cantidad) === 0 && (Number(r?.precio_unitario) || 0) > 0;

/** Lo que se le agrega al pedido de lectura para que NOVA no confunda las dos cosas. */
export const PEDIDO_DE_CANTIDAD = ' En "cantidad" pon la cantidad TAL COMO ESTA ESCRITA en el renglon: si esta escrita en 0, pon 0, no la cambies por 1; '
  + 'y si el renglon no trae ninguna cantidad (es un valor global), pon null.';
