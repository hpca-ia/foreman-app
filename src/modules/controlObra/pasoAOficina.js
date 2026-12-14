import { supabase } from "../../lib/supabase";

// CUÁNTO DE CADA DOCUMENTO PASÓ A OFICINA, a «Cuentas por pagar» (migración 224).
//
// El proyecto deja de deberlo y no es un pago: está en `obra_facturas.a_oficina`.
// Quien ya tiene la fila entera lo lee de ahí. Esto es para quien lee un
// documento con sus columnas contadas: va aparte, y sin la 224 no hay ninguno.

/** @returns Map(facturaId → plata), solo los que tienen algo allá */
export async function loQuePasoAOficina(ids = []) {
  const res = new Map();
  const buscados = [...new Set((ids || []).filter(x => x != null).map(Number))];
  for (let i = 0; i < buscados.length; i += 200) {
    const { data, error } = await supabase.from("obra_facturas").select("id,a_oficina").in("id", buscados.slice(i, i + 200)).gt("a_oficina", 0);
    if (error) return res;
    (data || []).forEach(f => res.set(Number(f.id), Number(f.a_oficina) || 0));
  }
  return res;
}
