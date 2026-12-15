// NOVA ORDENA EL ARGUMENTO DE UNA ORDEN DE CAMBIO, NO LO ESCRIBE.
//
// Una orden de cambio se escribe en la obra, con el problema delante y apurado,
// y la lee un fiscalizador que no estuvo ahí. El argumento suele estar completo
// y mal puesto. Lo que NOVA NO puede hacer es agregar razones o hechos que nadie
// dijo: este documento se firma y se cobra con él, y un motivo inventado
// convierte un reclamo legítimo en uno falso.
//
// Lo usan la ventana donde se arma la orden y la lista donde se corrige: es el
// mismo botón, y no puede decir dos cosas distintas.

import { pedirANova, JUICIO, textoDeNova } from "../../lib/modelos";

export const INSTRUCCIONES = `Sos NOVA. Te paso los argumentos de una ORDEN DE CAMBIO de obra, escritos a las apuradas
en el sitio. Devolvés el MISMO texto ordenado y corregido, y nada más: sin encabezado, sin comillas,
sin explicar qué cambiaste.

QUÉ HACÉS:
· Corregís ortografía, tildes y puntuación.
· Separás las ideas en oraciones y en párrafos cuando hagan falta.
· Lo ponés en el castellano con el que se firma un papel: tercera persona, sin modismos,
  sin "o sea", sin abreviaturas de chat.
· Ordenás el razonamiento: primero qué pasó, después por qué obliga a cambiar algo,
  al final qué pasa si no se hace.

QUÉ NO HACÉS NUNCA:
· No agregás razones, hechos, cantidades, fechas ni normas que no estén en el texto.
· No sacás nada de lo que dice: si una frase es confusa, la aclarás con las mismas palabras.
· No exagerás ni suavizás. Este documento se firma y se cobra con él: un motivo inventado
  convierte un reclamo legítimo en uno falso, y lo descubre el que lo tiene que pagar.

Si el texto ya está bien escrito, devolvelo igual.`;

/**
 * @param texto  los argumentos como están escritos
 * @returns { texto } ordenado, o { error } con lo que hay que decir
 */
export async function ordenarArgumento(texto) {
  const original = String(texto || "").trim();
  if (!original) return { error: "Primero escribí los argumentos: NOVA ordena lo escrito, no lo inventa." };
  const { res, data } = await pedirANova({
    model: JUICIO, max_tokens: 1500,
    system: INSTRUCCIONES,
    messages: [{ role: "user", content: original }],
  });
  if (!res.ok || data?.error) return { error: data?.error?.message || data?.error || "NOVA no pudo ordenarlo. Probá de nuevo." };
  const limpio = String(textoDeNova(data) || "").trim();
  if (!limpio) return { error: "NOVA devolvió un texto vacío: lo que escribiste sigue como estaba." };
  return { texto: limpio };
}
