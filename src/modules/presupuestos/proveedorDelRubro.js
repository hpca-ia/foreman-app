// DE QUÉ PROVEEDOR ES EL COSTO DE UN RUBRO, DICHO DEBAJO DEL RUBRO.
//
// Hernán, 28/11/2026: «cuando en la comparativa de presupuesto se elija un
// proveedor y se lo pase al presupuesto... que en notas se diga cuál es el
// proveedor». El dato ya se guardaba con cada rubro (`cotizacion_proveedor`,
// migraciones 138 y 197), pero se veía en letra de 9 puntos debajo del costo,
// cortado, y no se encontraba.
//
// Va debajo de la descripción, donde están las notas, pero NO en la nota del
// rubro: esa sale en el PDF del cliente, y a quién se le compra es cosa de la
// oficina. Es una línea aparte que solo se ve en FOREMAN.

const texto = v => String(v ?? "").trim();

/** La línea que va debajo del rubro, o null si su costo no es de un proveedor. */
export function notaDelProveedor(item) {
  const quien = texto(item?.cotizacion_proveedor);
  if (!quien) return null;
  const partes = [`Proveedor: ${quien}`];
  if (texto(item?.comparativa_fila)) partes.push("elegido en la comparativa");
  // Un renglón de la proforma que cubría varios rubros se reparte: ese unitario
  // no lo cotizó nadie, y se dice.
  const repartido = texto(item?.cotizacion_renglon).match(/ · repartido entre (\d+) rubros$/);
  if (repartido) partes.push(`repartido entre ${repartido[1]} rubros`);
  return partes.join(" · ");
}

/** El renglón de la proforma del que salió, para verlo al apoyar el dedo. */
export function renglonDelProveedor(item) {
  const r = texto(item?.cotizacion_renglon).replace(/ · repartido entre \d+ rubros$/, "");
  return r ? `En la proforma: «${r}». Solo lo ve el equipo: no sale en el PDF del cliente.` : "Solo lo ve el equipo: no sale en el PDF del cliente.";
}
