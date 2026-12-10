// api/_novaATiempo.js — Lo que NOVA alcanzó a escribir, entregado antes del corte.
//
// Hernán, 9/12/2026, desde el iPad: «Subir cotización» con una cotización
// larga contestó «No se pudo hablar con NOVA: Load failed».
//
// Leer un papel largo y escribir sus rubros le lleva a NOVA más de un minuto.
// El servidor la deja trabajar sesenta segundos (maxDuration de api/nova.js),
// y el iPad no espera más de eso sin recibir nada: corta la conexión y la
// pantalla solo ve «Load failed». Lo que NOVA había leído se perdía entero, y
// la lectura por partes (src/modules/presupuestos/leerCotizacionEntera.js)
// nunca arrancaba, porque no le llegaba ni un corte del servidor ni una
// respuesta a medias.
//
// Ahora, cuando la pantalla lo pide (`porPartes`), la respuesta de Anthropic
// se lee en chorro y se corta a tiempo, antes que el servidor y que el iPad.
// Lo escrito hasta ahí vuelve como una respuesta cortada —igual que si se
// hubiera quedado sin espacio—, y la lectura por partes le pide a NOVA que
// siga desde el último rubro. Nada de lo leído se pierde.
//
// Sin `porPartes` todo sigue como antes: NOVA por WhatsApp, el resumen
// diario y las demás pantallas no cambian.

export const URL_DE_ANTHROPIC = "https://api.anthropic.com/v1/messages";

// Cuánto se la deja escribir, contado desde que entra el pedido: el servidor
// corta a los 60 y el iPad, más o menos ahí. Quedan quince de margen para
// armar la respuesta y que llegue.
export const CORTE_MS = 45000;

const json = async r => { try { return await r.json(); } catch { return null; } };

/** Lo que se devuelve si NOVA no alcanzó a escribir nada antes del corte. */
const sinNadaEscrito = () => ({
  estado: 504,
  cuerpo: {
    type: "error", porTiempo: true,
    error: { type: "timeout_error", message: "NOVA no alcanzó a escribir nada antes del corte del servidor." },
  },
});

/**
 * Un pedido a Anthropic que se corta a tiempo.
 *
 * @param cuerpo  el pedido de siempre ({ model, max_tokens, messages }).
 * @param hasta   la hora (Date.now()) en que se corta.
 * @param llamar  fetch, o uno de prueba.
 * @returns {{ estado, cuerpo }} con el cuerpo de una respuesta normal de
 *          Anthropic. Si se cortó por tiempo, `stop_reason` es "max_tokens" y
 *          `cortadoPorTiempo` es true.
 */
export async function pedirATiempo({ headers, cuerpo, hasta, llamar = fetch }) {
  const corte = new AbortController();
  const reloj = setTimeout(() => corte.abort(), Math.max(0, hasta - Date.now()));
  try {
    let r;
    try {
      r = await llamar(URL_DE_ANTHROPIC, {
        method: "POST", headers, body: JSON.stringify({ ...cuerpo, stream: true }), signal: corte.signal,
      });
    } catch (e) {
      if (corte.signal.aborted) return sinNadaEscrito();
      throw e;
    }
    // Un error antes de empezar —el modelo, la clave, el papel— llega entero,
    // con su estado, como siempre.
    if (!r.ok || !r.body) return { estado: r.status, cuerpo: await json(r) };
    return await leerElChorro(r.body, corte.signal);
  } finally {
    clearTimeout(reloj);
  }
}

/**
 * Junta lo que va llegando del chorro de Anthropic (server-sent events).
 * Solo el texto: lo que NOVA piensa antes de escribir no va a la pantalla.
 */
export async function leerElChorro(chorro, senal) {
  const lector = chorro.getReader();
  const dec = new TextDecoder();
  let pendiente = "", texto = "", mensaje = {}, stop = null, usage = null, error = null;
  const renglon = l => {
    if (!l.startsWith("data:")) return;
    let ev;
    try { ev = JSON.parse(l.slice(5)); } catch { return; }
    if (ev?.type === "message_start") { mensaje = ev.message || {}; usage = mensaje.usage || null; }
    else if (ev?.type === "content_block_delta" && ev.delta?.type === "text_delta") texto += ev.delta.text || "";
    else if (ev?.type === "message_delta") { stop = ev.delta?.stop_reason ?? stop; usage = { ...usage, ...ev.usage }; }
    else if (ev?.type === "error") error = ev.error || { message: "Anthropic cortó la respuesta." };
  };
  let cortado = false;
  try {
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      pendiente += dec.decode(value, { stream: true });
      const renglones = pendiente.split("\n");
      pendiente = renglones.pop();
      renglones.forEach(l => renglon(l.trimEnd()));
      if (error) break;
    }
    if (pendiente) renglon(pendiente.trimEnd());
  } catch (e) {
    if (!senal?.aborted) throw e;
    cortado = true;
  }
  if (cortado) { try { await lector.cancel(); } catch { /* ya estaba cerrado */ } }

  // Anthropic se cayó a mitad de camino (sobrecarga): es un error, no un corte.
  if (error) {
    const estado = /overloaded/i.test(error.type || "") ? 529 : 500;
    return { estado, cuerpo: { type: "error", error } };
  }
  if (cortado && !texto) return sinNadaEscrito();
  return {
    estado: 200,
    cuerpo: {
      id: mensaje.id, type: "message", role: "assistant", model: mensaje.model,
      content: [{ type: "text", text: texto }],
      stop_reason: cortado ? "max_tokens" : (stop || "end_turn"),
      usage,
      ...(cortado ? { cortadoPorTiempo: true } : {}),
    },
  };
}
