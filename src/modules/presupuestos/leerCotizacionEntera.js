// LEER UNA COTIZACIÓN ENTERA, AUNQUE SEA LARGA.
//
// Hernán, 2/12/2026, con la cotización eléctrica y electrónica de un proveedor
// (un Excel de tres hojas, noventa rubros): «Subir cotización» contestaba
// «Error parseando respuesta de NOVA» y mostraba un JSON a medio escribir.
//
// La lectura tenía dos topes y ninguno avisaba:
//
//   · EL EXCEL SE CORTABA A 15.000 LETRAS. El de ese día medía 18.128: los
//     últimos 43 renglones —el final de la segunda hoja, con sus totales— no
//     llegaban a NOVA. Las hojas iban pegadas una atrás de otra, sin nombre.
//
//   · LA RESPUESTA TENÍA UN TECHO y nadie miraba si se había cortado. Un JSON
//     cortado no cierra, y la pantalla tiraba todo lo leído.
//
// Acá el papel va entero, cada hoja con su nombre; y si la respuesta se corta
// se guarda lo que llegó completo y se le pide a NOVA que siga desde el último
// rubro, las veces que haga falta. Cada pedido tiene que terminar dentro del
// minuto que el servidor deja: por eso se lee de a partes y no con un techo
// más alto.
//
// Sin base ni pantalla: se puede probar.

import { jsonTolerante } from "../../lib/jsonTolerante.js";
import { pedirANova, textoDeNova } from "../../lib/modelos.js";

const n = v => Number(v) || 0;
const limpio = v => String(v ?? "").replace(/\s+/g, " ").trim();

// ── EL PAPEL, COMO TEXTO ──────────────────────────────────────────────────

/**
 * Cuánto texto se manda como máximo. No es un corte: pasado esto se dice y no
 * se lee, porque un papel leído a medias da un total que parece bueno.
 */
export const LIMITE_DE_LETRAS = 150000;

/**
 * El libro de Excel como texto: cada hoja con su nombre, y sin los renglones
 * vacíos ni las comas de relleno del final. Las comas de adentro quedan: son
 * las que dicen en qué columna está cada número.
 */
export function libroComoTexto(XLSX, libro) {
  return (libro?.SheetNames || []).map(nombre => {
    const renglones = XLSX.utils.sheet_to_csv(libro.Sheets[nombre]).split("\n")
      .map(l => l.replace(/[,\s]+$/, ""))
      .filter(l => l.replace(/[,\s]/g, ""));
    return renglones.length ? `--- hoja: ${nombre} ---\n${renglones.join("\n")}` : "";
  }).filter(Boolean).join("\n\n");
}

/** Por qué no se manda un texto, o null si entra. */
export function noEntraElTexto(texto) {
  const letras = String(texto || "").length;
  if (letras <= LIMITE_DE_LETRAS) return null;
  return `El archivo tiene ${letras.toLocaleString("es-EC")} letras de texto y NOVA lee hasta ${LIMITE_DE_LETRAS.toLocaleString("es-EC")} de una vez. `
    + "No se leyó nada, para no dejar renglones afuera sin avisar: subilo en partes (una hoja o un capítulo por archivo).";
}

/**
 * Lo que se agrega al pedido de lectura. Un Excel suele traer una hoja de
 * RESUMEN con los subtotales de las otras: leída como rubros, la cotización
 * suma el doble.
 */
export const NO_SON_RUBROS = ' Cuando el documento trae el DETALLE de los rubros, los renglones de SUBTOTAL y de TOTAL que suman ese detalle, '
  + 'y las tablas u hojas de RESUMEN que repiten esos subtotales, NO son rubros: no los pongas en "rubros". Si el documento tiene varias hojas, '
  + 'extrae los rubros de todas, en su orden, y en subtotal, iva y total pon los del documento completo.';

// ── LA RESPUESTA ──────────────────────────────────────────────────────────

/**
 * Las comillas de pulgadas —«Monitor 42"», «tubo de 3/4"»— que el modelo no
 * escapó adentro de un texto rompen el JSON entero. Acá se escapan: una comilla
 * adentro de un valor cierra el texto solo si después viene lo que puede venir
 * después de un valor (una llave, un corchete, o la coma y la clave que sigue).
 * Los saltos de línea de adentro de un texto también se escapan. No cambia ni
 * una letra de lo que el modelo escribió.
 */
export function conComillasEscapadas(texto) {
  const txt = String(texto || "");
  const CIERRA_VALOR = /^\s*(?:[}\]]|,\s*"[A-Za-z_][A-Za-z0-9_]*"\s*:|$)/;
  let salida = "", enTexto = false, esClave = false, anterior = "";
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i];
    if (!enTexto) {
      if (c === '"') { enTexto = true; esClave = anterior !== ":"; }
      if (!/\s/.test(c)) anterior = c;
      salida += c;
      continue;
    }
    if (c === "\\") { salida += c + (txt[i + 1] ?? ""); i++; continue; }
    if (c === "\n") { salida += "\\n"; continue; }
    if (c === "\r") continue;
    if (c === "\t") { salida += "\\t"; continue; }
    if (c === '"') {
      if (esClave || CIERRA_VALOR.test(txt.slice(i + 1))) { enTexto = false; anterior = '"'; salida += c; }
      else salida += '\\"';
      continue;
    }
    salida += c;
  }
  return salida;
}

const rubrosDe = d => (Array.isArray(d?.rubros) ? d.rubros : null);

/**
 * El JSON de la respuesta, haya llegado entero, cortado o con comillas sin
 * escapar. De una respuesta cortada quedan los rubros que llegaron completos:
 * el que quedó a medio escribir no entra.
 *
 * @returns {{ datos: object|null, cortado: boolean }}
 */
export function jsonDeRubros(texto) {
  const crudo = String(texto || "").replace(/```json|```/g, "").trim();
  if (!crudo) return { datos: null, cortado: false };
  const tal = jsonTolerante(crudo);
  if (rubrosDe(tal.datos) && !tal.cortado) return tal;
  const arreglado = jsonTolerante(conComillasEscapadas(crudo));
  if (rubrosDe(arreglado.datos) && !arreglado.cortado) return arreglado;
  // Cortada: vale la lectura que más rubros conserva.
  const mejor = (rubrosDe(arreglado.datos)?.length || 0) > (rubrosDe(tal.datos)?.length || 0) ? arreglado : tal;
  if (rubrosDe(mejor.datos)) return { datos: mejor.datos, cortado: true };
  return { datos: null, cortado: false };
}

// ── EL EMPALME ────────────────────────────────────────────────────────────

const mismoRubro = (a, b) => limpio(a?.descripcion).toLowerCase() === limpio(b?.descripcion).toLowerCase()
  && n(a?.cantidad) === n(b?.cantidad)
  && Math.abs(n(a?.precio_unitario) - n(b?.precio_unitario)) < 0.005;

/**
 * De lo que trae una parte nueva, lo que todavía no se tenía.
 *
 * Solo se mira el empalme: si la parte nueva empieza repitiendo los últimos
 * rubros que ya estaban, esos se sacan; y si volvió a empezar desde el primero,
 * entra lo que venga después de los que ya se tenían. No se sacan repetidos de
 * otro lado: un mismo material puede estar cotizado en dos capítulos con el
 * mismo precio, y son dos rubros.
 */
export function empalmar(viejos = [], nuevos = []) {
  if (!viejos.length || !nuevos.length) return nuevos;
  for (let k = Math.min(8, viejos.length, nuevos.length); k >= 1; k--) {
    let igual = true;
    for (let j = 0; j < k && igual; j++) igual = mismoRubro(nuevos[j], viejos[viejos.length - k + j]);
    if (igual) return nuevos.slice(k);
  }
  const desdeElPrincipio = mismoRubro(nuevos[0], viejos[0])
    && (viejos.length < 2 || nuevos.length < 2 || mismoRubro(nuevos[1], viejos[1]));
  if (desdeElPrincipio) {
    let p = 0;
    while (p < viejos.length && p < nuevos.length && mismoRubro(nuevos[p], viejos[p])) p++;
    // Si no repitió los mismos, no se sabe dónde empalma: no entra nada.
    return p >= viejos.length ? nuevos.slice(p) : [];
  }
  return nuevos;
}

/**
 * Lo que se le dice a NOVA para que siga, con los últimos rubros a la vista.
 *
 * @param usados  { de, numeros }: los números que ya puso y no puede repetir
 *                («de la BASE», «de FILA»), o null.
 */
export function pedidoDeSeguir(rubros = [], usados = null) {
  if (!rubros.length) return "";
  const ultimos = rubros.slice(-3).map(r => `- ${limpio(r.descripcion)} | cantidad ${r.cantidad ?? ""} | precio unitario ${r.precio_unitario ?? ""}`).join("\n");
  const numeros = [...new Set((usados?.numeros || []).map(Number).filter(x => Number.isFinite(x)))];
  return `\n\nCONTINUACION. Este documento es largo y tu respuesta anterior se corto antes de terminar. Ya tengo los primeros ${rubros.length} rubros. `
    + `Los ultimos que escribiste, en orden, fueron:\n${ultimos}\n`
    + `Segui desde el rubro SIGUIENTE al ultimo de esa lista, en el orden del documento, hasta el final. NO repitas ninguno de los ${rubros.length} que ya tengo. `
    + 'Responde con el MISMO JSON pedido arriba, y en "rubros" pon solo los que faltan. Si ya no falta ninguno, "rubros": [].'
    + (numeros.length ? ` Estos numeros ${usados.de} ya los usaste en los rubros anteriores, no los repitas: ${numeros.join(", ")}.` : "");
}

const OTRA_VEZ = "\n\nIMPORTANTE: tu respuesta anterior no fue un JSON valido y no se pudo leer. Responde SOLO el JSON, "
  + 'y adentro de los textos escribe las comillas dobles (las de pulgadas) como \\".';

// ── HABLAR CON NOVA ───────────────────────────────────────────────────────

/**
 * Un pedido a NOVA, clasificado: contestó (y si se cortó), el servidor lo cortó
 * por tiempo, o falló.
 *
 * @returns {{ texto, cortado } | { porTiempo: true } | { error }}
 */
export async function pedirLectura(cuerpo, llamar = pedirANova) {
  let res, data;
  try { ({ res, data } = await llamar(cuerpo)); }
  catch (e) {
    // «Load failed» es como el iPad dice que se cortó la conexión sin
    // respuesta (Hernán, 9/12/2026). Pasa sin señal, o si el iPad se bloquea
    // o se cambia de app mientras NOVA lee.
    return { error: "No se pudo hablar con NOVA: " + (e?.message || e) + ". Se cortó la conexión mientras leía. "
      + "Revisá la señal, quedate en FOREMAN hasta que termine (sin bloquear el iPad ni cambiar de app) y probá de nuevo." };
  }
  const e = res?.status;
  if (e === 504 || e === 408 || e === 524 || e === 502) return { porTiempo: true };
  const dentro = data?.error?.message || (typeof data?.error === "string" ? data.error : "");
  if (e === 401) return { error: dentro || "Tu sesión venció. Volvé a entrar a FOREMAN." };
  if (e === 413) return { error: "El archivo pesa demasiado para mandarlo. Probá con menos páginas o con una foto." };
  if (e === 429) return { error: "NOVA está en el límite de pedidos de la cuenta. Esperá un minuto y probá de nuevo." };
  if (!res?.ok || !data || data.error || data.type === "error") {
    return { error: dentro ? "NOVA no pudo leerla: " + dentro : `El servidor falló leyendo el archivo (${e || "sin respuesta"}). Probá de nuevo en un minuto.` };
  }
  return { texto: textoDeNova(data) || "", cortado: data.stop_reason === "max_tokens" };
}

/**
 * El papel va igual en cada parte: Anthropic lo guarda la primera vez y en las
 * siguientes no lo vuelve a leer desde cero, así cada parte escribe más en el
 * tiempo que tiene y cuesta menos. Si el papel es corto, no se guarda y no
 * pasa nada.
 */
export function conElPapelGuardado(contenido) {
  if (!Array.isArray(contenido) || contenido.length < 2 || !contenido[0] || typeof contenido[0] !== "object") return contenido;
  return [{ ...contenido[0], cache_control: { type: "ephemeral" } }, ...contenido.slice(1)];
}

/** Menos que esto no alcanza ni para pensar la respuesta. */
const TECHO_MINIMO = 4000;

/**
 * Lee el papel hasta el final, pidiendo la continuación cada vez que la
 * respuesta se corta.
 *
 * @param contenidoPara  (sigue) => el contenido del mensaje. `sigue` es "" en
 *                       la primera parte y el pedido de continuación después.
 * @param pedir          (cuerpo) => { texto, cortado } | { porTiempo } | { error }
 * @param usados         (rubros) => { de, numeros } | null
 * @param onPaso         (texto) => void, para contar en la pantalla por dónde va
 * @returns { leido, partes, incompleta } o { error }. `leido` es el JSON de
 *          siempre, con los rubros de todas las partes. `incompleta` queda en
 *          true solo si ni con todas las partes se llegó al final.
 */
export async function leerEnPartes({ contenidoPara, modelo, maxTokens = 8000, pedir = pedirLectura, usados, onPaso, partes = 8 }) {
  const leido = { rubros: [] };
  let techo = maxTokens, cortado = false, hechas = 0;
  for (let parte = 1; parte <= partes; parte++) {
    const sigue = parte === 1 ? "" : pedidoDeSeguir(leido.rubros, usados?.(leido.rubros));
    if (parte > 1) onPaso?.(`La cotización es larga: van ${leido.rubros.length} rubros leídos, sigo con lo que falta (parte ${parte})…`);
    let lectura = null, rescatado = null;
    for (let intento = 0; intento < 2 && !lectura; intento++) {
      if (intento) onPaso?.("NOVA contestó algo que no se pudo leer: se lo pido otra vez…");
      // `porPartes`: el servidor corta a tiempo y devuelve lo que NOVA alcanzó a
      // escribir, como una respuesta cortada (api/_novaATiempo.js). Así el
      // iPad no se cansa de esperar y lo leído no se pierde.
      const cuerpoCon = () => ({ model: modelo, max_tokens: techo, porPartes: true, messages: [{ role: "user", content: conElPapelGuardado(contenidoPara(sigue + (intento ? OTRA_VEZ : ""))) }] });
      let r = await pedir(cuerpoCon());
      // El servidor corta al minuto. Con un techo más bajo la respuesta termina
      // antes —cortada— y se sigue por partes.
      while (r.porTiempo && techo > TECHO_MINIMO) {
        techo = Math.max(TECHO_MINIMO, Math.round(techo / 2));
        onPaso?.("El servidor cortó la lectura por tiempo: la pido de a partes más chicas…");
        r = await pedir(cuerpoCon());
      }
      if (r.porTiempo) {
        return { error: "NOVA tardó más de un minuto y el servidor cortó la lectura, también pidiéndola de a partes más chicas. "
          + "Probá de nuevo en un rato; si es un PDF escaneado, subilo con menos páginas." };
      }
      if (r.error) return { error: r.error };
      const j = jsonDeRubros(r.texto);
      // Entero, o cortado de verdad por el techo: sirve tal cual.
      if (j.datos && (!j.cortado || r.cortado)) lectura = j;
      // Se cortó antes de terminar el primer rubro de esta parte: no hay nada
      // que guardar, y volver a pedir lo mismo da lo mismo.
      else if (!j.datos && r.cortado) lectura = { datos: { rubros: [] }, cortado: true };
      // NOVA terminó de escribir y el JSON igual no cierra: está mal escrito.
      // Se guarda lo que se pudo rescatar y se le pide otra vez.
      else if (j.datos) rescatado = rescatado || j;
    }
    // Mal escrito las dos veces: vale lo rescatado, y se sigue desde ahí.
    if (!lectura && rescatado) lectura = rescatado;
    if (!lectura) {
      return { error: "NOVA contestó dos veces algo que no se pudo leer. No se cargó nada. Probá de nuevo; "
        + "si vuelve a pasar, subí la cotización en PDF o en partes." };
    }
    hechas = parte;
    const nuevos = empalmar(leido.rubros, rubrosDe(lectura.datos) || []);
    leido.rubros.push(...nuevos);
    // Lo demás del papel —proveedor, totales, condiciones—: el proveedor es el
    // primero que se leyó; de lo otro vale lo último, que es la parte que
    // llegó al pie.
    for (const [k, v] of Object.entries(lectura.datos)) {
      if (k === "rubros" || v == null || v === "") continue;
      if (k === "proveedor" && leido.proveedor) continue;
      leido[k] = v;
    }
    cortado = lectura.cortado;
    if (!cortado) break;
    // Se cortó y no trajo nada nuevo: seguir pidiendo no agrega.
    if (!nuevos.length) break;
  }
  if (cortado && !leido.rubros.length) {
    return { error: "NOVA se quedó sin espacio antes de terminar de leer el primer rubro. No se cargó nada. "
      + "Probá de nuevo; si vuelve a pasar, subí la cotización en partes (una hoja o un capítulo por archivo)." };
  }
  return { leido, partes: hechas, incompleta: cortado };
}

/** El aviso de una lectura que no llegó al final, para mostrarlo con lo leído. */
export const avisoDeIncompleta = cuantos =>
  `OJO: la cotización es muy larga y NOVA no llegó al final. Se leyeron ${cuantos} rubros y el papel seguía. `
  + "Revisá el final contra el papel, o subila en partes (una hoja o un capítulo por archivo).";
