// SOLO LAS QUE CUENTAN (migración 204): las facturas anuladas no suman en
// ningún lado. Las pantallas que traen la fila entera las apartan con `vivas`
// (queCambio.js); las que piden tres columnas para sumar usan esto, que le
// pone el filtro a la consulta y, si la 204 todavía no corrió y la columna no
// existe, la repite como antes.

/**
 * @param armar  recibe una función `filtrar(q)` y devuelve la consulta:
 *   `soloVivas(f => f(supabase.from("obra_facturas").select("id,total").eq("obra_id", id)))`
 * @returns { data, error } como cualquier consulta
 */
export async function soloVivas(armar) {
  const con = await armar(q => q.is("anulada_at", null));
  if (con.error && /anulada_at/i.test(con.error.message || "")) return armar(q => q);
  return con;
}
