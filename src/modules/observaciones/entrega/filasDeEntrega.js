// LA LISTA DE ENTREGA (el punch list): lo que va ESCRITO en el PDF y en el
// mensaje. Reglas, sin pantalla ni base.
//
// Está aparte de listaDeEntrega.js porque necesita las reglas de los planos
// (los colores de cada estado, cómo se escribe una fecha), y aquel archivo se
// carga de entrada con la pantalla de Observaciones y con el enlace del
// cliente. Este se trae recién con el panel de la lista.
import { COLOR_DEL_ESTADO, fechaCorta, hoyLocal } from "../planos/marcas.js";
import { ESTADO_DE_LA_OBSERVACION, numerosDeLaLista, quienesLaArreglan, loQueDijoElCliente, leFalta, fraseDelAvance } from "./listaDeEntrega.js";
import { horarioDice } from "./horario.js";
import { realizacionDe, culminoDe, momentoDice } from "./realizacion.js";

const GRIS = "#6B7280";
const sinTildes = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/**
 * Las observaciones de la lista, como van escritas en el PDF y en el mensaje:
 * en el orden de su número. Con `soloLoQueFalta`, sin las verificadas ni las
 * anuladas; cada una conserva su número.
 * @param fotos   { [observacion_id]: [{ id, momento }] }: de cada una, la primera de cómo estaba y la primera de cómo quedó
 * @param puntos  { [observacion_id]: { acuerdo, hora_ingreso, hora_salida, realizacion_fecha, … } }: lo que se quedó con el cliente sobre cada punto (migración 520), su horario (521) y su realización (523)
 * @returns [{ id, numero, falta, anulada, que, detalle, donde, acuerdo, quien, limite, horario, realizacion, culmino, estado, color, cliente, notaDelCliente, antes, despues }]
 */
export function filasDeLaLista(observaciones = [], { responsables = {}, fotos = {}, puntos = {}, numeros = null, soloLoQueFalta = false } = {}) {
  const todas = (Array.isArray(observaciones) ? observaciones : []).filter(Boolean);
  const n = numeros || numerosDeLaLista(todas);
  return todas.filter(o => !soloLoQueFalta || leFalta(o)).sort((a, b) => (n[a.id] ?? 1e9) - (n[b.id] ?? 1e9)).map(o => {
    const suyas = (fotos || {})[o.id] || [];
    return {
      id: o.id, numero: n[o.id] != null ? String(n[o.id]) : "-", falta: leFalta(o), anulada: o.estado === "anulada",
      que: o.titulo || "-", detalle: o.detalle || "", donde: o.ubicacion || "",
      acuerdo: String((puntos || {})[o.id]?.acuerdo || "").trim(),
      quien: quienesLaArreglan(o, responsables).join(", "), limite: fechaCorta(o.fecha_limite), horario: horarioDice((puntos || {})[o.id]),
      // Lo que pasó: cuándo se hizo y cuándo culminó (lo escrito a mano o, si no hay, el momento en que se marcó resuelto).
      realizacion: momentoDice(realizacionDe((puntos || {})[o.id]), fechaCorta), culmino: momentoDice(culminoDe((puntos || {})[o.id], o), fechaCorta),
      estado: ESTADO_DE_LA_OBSERVACION[o.estado] || o.estado || "", color: COLOR_DEL_ESTADO[o.estado] || GRIS,
      cliente: loQueDijoElCliente(o), notaDelCliente: String(o.cliente_nota || "").trim(),
      antes: suyas.find(f => f && f.momento !== "solucion") || null,
      despues: suyas.find(f => f && f.momento === "solucion") || null,
    };
  });
}

/** El nombre del archivo: «Lista de entrega - Casa Pérez - 2026-12-16.pdf». Sin signos que un teléfono o Windows no acepten. */
export function nombreDelPdfDeLaLista({ proyecto = "", hoy = hoyLocal() } = {}) {
  const limpio = t => sinTildes(t).replace(/[^A-Za-z0-9._ -]+/g, "-").replace(/\s+/g, " ").trim();
  return `Lista de entrega - ${limpio(proyecto).slice(0, 60) || "proyecto"} - ${hoy}.pdf`;
}

/**
 * La lista en texto, para el mensaje que acompaña al PDF (o para mandarla sola
 * por WhatsApp o por correo). Si es muy larga se corta en un renglón entero y
 * dice que sigue en el PDF: un enlace no aguanta cualquier largo.
 * @param filas  las de filasDeLaLista
 */
export function resumenDeLaLista({ proyecto = "", fecha = "", cerrada = false, avance = null, filas = [], soloLoQueFalta = false, tope = 1400 } = {}) {
  const lineas = [
    `Lista de entrega${proyecto ? ` · ${proyecto}` : ""}`,
    [fecha ? `Recorrido del ${fechaCorta(fecha)}` : "", cerrada ? "lista cerrada" : "", soloLoQueFalta ? "solo lo que falta" : ""].filter(Boolean).join(" · "),
    avance ? fraseDelAvance(avance) : "",
  ].filter(Boolean);
  if (filas.length) lineas.push("");
  for (const f of filas) lineas.push(`${f.numero}. ${f.que} — ${f.estado}${f.quien ? ` — ${f.quien}` : ""}${f.donde ? ` — ${f.donde}` : ""}`);
  if (!filas.length && soloLoQueFalta && avance?.total) lineas.push("", "No falta nada.");
  const texto = lineas.join("\n");
  if (texto.length <= tope) return texto;
  return `${texto.slice(0, tope).replace(/\n[^\n]*$/, "")}\n… (sigue en el PDF)`;
}

/** Lo que va escrito de cada observación en la tabla: qué es, dónde, qué se acordó, quién la arregla, para cuándo, y cuándo se hizo y culminó. */
export const textoDeLaFila = f => [
  f.que, f.detalle, f.donde ? `Dónde: ${f.donde}` : "",
  f.acuerdo ? `Acuerdo: ${f.acuerdo}` : "",
  f.quien ? `La arregla: ${f.quien}` : f.falta ? "Sin responsable" : "",
  f.limite ? `Para el ${f.limite}` : "",
  f.horario ? `Horario: ${f.horario}` : "",
  f.realizacion ? `Realización: ${f.realizacion}` : "",
  f.culmino ? `Culminó: ${f.culmino}` : "",
].filter(Boolean).join("\n");

/** Su estado y, si el cliente contestó, qué dijo. */
export const estadoDeLaFila = f => [f.estado, f.cliente ? `Cliente: ${f.cliente.toLowerCase()}` : "", f.notaDelCliente ? `"${f.notaDelCliente}"` : ""].filter(Boolean).join("\n");
