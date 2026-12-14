// Qué modelo usa NOVA del lado del servidor.
//
// Gemelo de src/lib/modelos.js, que es el del navegador: una función de /api no
// puede importar de src/. El criterio es el mismo —leer un documento no es lo
// mismo que razonar— y si uno cambia, el otro también.

// Razonar: agrupar las secciones de un presupuesto ajeno en rubros, decidir qué
// va con qué. Es la decisión que después manda sobre el control entero.
// De vuelta en el conocido: ver la nota en src/lib/modelos.js.
export const JUICIO = "claude-opus-5-5";

// Leer: sacar los subtotales de un PDF, armar el resumen del día con datos que
// ya están. Volumen y precisión, no criterio.
export const LECTURA = "claude-sonnet-5-5";

// El que nunca falló de este lado. Es a donde cae cualquier llamada cuyo modelo
// la cuenta rechace: por WhatsApp no hay pantalla donde ver un error, y NOVA
// muda es peor que NOVA contestando con el modelo anterior.
export const CONOCIDO = "claude-sonnet-4-5";

/** ¿El error habla del modelo? La sesión vencida o la API caída no: esas se devuelven tal cual. */
export const esDelModelo = (estado, cuerpo) => estado >= 400
  && /model|not_found|not found|permission|unsupported|invalid_request/i.test(JSON.stringify(cuerpo?.error || cuerpo || ""));

/**
 * LA FILA DE MODELOS QUE SE PRUEBAN, en orden, y con qué pedido va cada uno.
 *
 * Primero el que se pidió. Si la cuenta lo rechaza, el respaldo que trae el
 * pedido —Diferencias pide con Fable y trae al que leía hasta ayer—, y al
 * final el que nunca falló de este lado.
 *
 * CUÁNTO PENSAR (`output_config.effort`) SE LE DICE SOLO AL PRIMERO: se eligió
 * para ese modelo, y uno anterior no entiende ese pedido y lo rechaza entero.
 * Con eso adentro, el último respaldo fallaba por la misma razón que el
 * primero y NOVA se quedaba muda igual.
 *
 * @returns [{ model, cuerpo }]
 */
export function filaDeModelos(body = {}, respaldo = null) {
  const pedido = body.model || CONOCIDO;
  const { output_config, ...sinEsfuerzo } = body;
  const { effort, ...resto } = output_config || {};
  const paraLosDemas = Object.keys(resto).length ? { ...sinEsfuerzo, output_config: resto } : sinEsfuerzo;
  const suyo = typeof respaldo === "string" && respaldo.trim() ? respaldo.trim() : null;
  return [...new Set([pedido, suyo, CONOCIDO].filter(Boolean))]
    .map((model, i) => ({ model, cuerpo: { ...(i === 0 ? body : paraLosDemas), model } }));
}
