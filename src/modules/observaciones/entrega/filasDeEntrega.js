// LA LISTA DE ENTREGA (el punch list): lo que va ESCRITO en el PDF y en el
// mensaje. Reglas, sin pantalla ni base.
//
// EL PDF ES UNA MATRIZ, COMO LA DE LA PANTALLA (Hernán, 22/12/2026: «El formato
// pdf de salida, hazlo tipo matriz.. no listado»; 23/12/2026: «Que el PDF
// resultante sea una matriz»): una fila por punto y una columna por cada dato,
// con las mismas palabras de la ficha sencilla —lo solicitado, ingreso,
// terminación, asignación, comentarios, estado— y al final las dos fotos, la
// de cómo estaba al lado de la de cómo quedó.
//
// Está aparte de listaDeEntrega.js porque necesita las reglas de los planos
// (los colores de cada estado, cómo se escribe una fecha), y aquel archivo se
// carga de entrada con la pantalla de Observaciones y con el enlace del
// cliente. Este se trae recién con el panel de la lista.
import { COLOR_DEL_ESTADO, fechaCorta, hoyLocal } from "../planos/marcas.js";
import { numerosDeLaLista, quienesLaArreglan, loQueDijoElCliente, leFalta, fraseDelAvance, SIN_RESPONSABLE } from "./listaDeEntrega.js";
import { ESTADOS_DEL_PUNTO, estadoDelPunto, queLeFaltaDice, motivoDeLaCancelacion, vistosBuenos } from "./estadosDelPunto.js";
import { ingresoDe, terminacionDe } from "./realizacion.js";
import { categoriaDe } from "./categorias.js";

const GRIS = "#6B7280";
/** La marca de lo que supuso FOREMAN en la terminación; al pie de la matriz se dice qué quiere decir. */
export const MARCA_DE_LO_SUPUESTO = "*";
/** Un momento en su columna: la fecha arriba y la hora abajo. */
const enDosRenglones = momento => [momento?.fecha ? fechaCorta(momento.fecha) : "", momento?.hora || ""].filter(Boolean).join("\n");
const sinTildes = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/**
 * Las observaciones de la lista, como van escritas en el PDF y en el mensaje:
 * en el orden de su número. Con `soloLoQueFalta` —en la pantalla, «Solo sin
 * cerrar»—, sin las cerradas ni las canceladas; cada una conserva su número.
 * @param fotos   { [observacion_id]: [{ id, momento }] }: de cada una, la primera de cómo estaba y la primera de cómo quedó
 * @param puntos  { [observacion_id]: { acuerdo, hora_ingreso, hora_salida, realizacion_fecha, … } }: lo que se quedó con el cliente sobre cada punto (migración 520), su horario (521) y su realización (523)
 * @returns [{ id, numero, falta, cancelada, que, detalle, donde, categoria, acuerdo, quien, ingreso, terminacion, terminacionSupuesta,
 *             estado, cualEstado, color, leFalta, motivo, cliente, notaDelCliente, antes, despues }]
 *          `estado` es uno de los cinco, escrito («Se está ejecutando»); `cualEstado`, su clave; `leFalta`, lo que le
 *          falta para pasar al que sigue; `ingreso` y `terminacion`, los dos momentos del punto, cada uno con la fecha
 *          arriba y la hora abajo; `terminacionSupuesta`, que la terminación (o parte) la puso FOREMAN.
 */
export function filasDeLaLista(observaciones = [], { responsables = {}, fotos = {}, puntos = {}, numeros = null, soloLoQueFalta = false } = {}) {
  const todas = (Array.isArray(observaciones) ? observaciones : []).filter(Boolean);
  const n = numeros || numerosDeLaLista(todas);
  return todas.filter(o => !soloLoQueFalta || leFalta(o)).sort((a, b) => (n[a.id] ?? 1e9) - (n[b.id] ?? 1e9)).map(o => {
    const suyas = (fotos || {})[o.id] || [];
    const punto = (puntos || {})[o.id] || {};
    const cual = estadoDelPunto(o, punto), terminacion = terminacionDe(punto, o);
    return {
      id: o.id, numero: n[o.id] != null ? String(n[o.id]) : "-", falta: leFalta(o), cancelada: cual === "cancelada",
      que: o.titulo || "-", detalle: o.detalle || "", donde: o.ubicacion || "", categoria: categoriaDe(punto),
      acuerdo: String(punto.acuerdo || "").trim(),
      quien: quienesLaArreglan(o, responsables).join(", "),
      // Los dos momentos del punto: el ingreso, y la terminación (lo escrito a mano o, si no hay, el momento en que se marcó terminado: eso se marca).
      ingreso: enDosRenglones(ingresoDe(o, punto)), terminacion: enDosRenglones(terminacion),
      terminacionSupuesta: !!(terminacion.loPusoForeman.fecha || terminacion.loPusoForeman.hora),
      // El estado: uno de los seis, con el color con que se pinta en el plano, y lo que le falta para pasar al que sigue.
      estado: ESTADOS_DEL_PUNTO[cual].label, cualEstado: cual, color: COLOR_DEL_ESTADO[ESTADOS_DEL_PUNTO[cual].como] || GRIS,
      leFalta: queLeFaltaDice(o, punto), motivo: motivoDeLaCancelacion(o),
      // Lo que contestó el cliente, si todavía vale; su nota, solo cuando dijo «todavía no».
      cliente: loQueDijoElCliente(o), notaDelCliente: vistosBuenos(o).cliente === "no" ? String(o.cliente_nota || "").trim() : "",
      antes: suyas.find(f => f && f.momento !== "solucion") || null,
      despues: suyas.find(f => f && f.momento === "solucion") || null,
    };
  });
}

/** El nombre del archivo: «Lista de entrega - Casa Pérez - 2026-12-16.pdf». Sin signos que un teléfono o Windows no acepten. */
export function nombreDelPdfDeLaLista({ proyecto = "", hoy = hoyLocal(), deQuien = "", nombre = "" } = {}) {
  const limpio = t => sinTildes(t).replace(/[^A-Za-z0-9._ -]+/g, "-").replace(/\s+/g, " ").trim();
  // El de un solo responsable lleva su nombre: mandados varios el mismo día, no se pisan ni se confunden.
  const suyo = limpio(deQuien).slice(0, 40);
  // Con dos listas del mismo día (una y su copia), el nombre de la lista va en el del archivo: si no, se pisan.
  const deCual = limpio(nombre).slice(0, 40);
  return `Lista de entrega - ${limpio(proyecto).slice(0, 60) || "proyecto"}${deCual ? ` - ${deCual}` : ""}${suyo ? ` - ${suyo}` : ""} - ${hoy}.pdf`;
}

/**
 * La lista en texto, para el mensaje que acompaña al PDF (o para mandarla sola
 * por WhatsApp o por correo). Si es muy larga se corta en un renglón entero y
 * dice que sigue en el PDF: un enlace no aguanta cualquier largo.
 * @param filas  las de filasDeLaLista
 */
export function resumenDeLaLista({ proyecto = "", fecha = "", cerrada = false, avance = null, filas = [], soloLoQueFalta = false, deQuien = "", nombre = "", tope = 1400 } = {}) {
  const lineas = [
    `Lista de entrega${proyecto ? ` · ${proyecto}` : ""}${nombre ? ` · ${nombre}` : ""}`,
    // La de un solo responsable lo dice arriba: lo que sigue —el avance y los puntos— es solo lo suyo.
    deQuien ? (deQuien === SIN_RESPONSABLE ? "Los puntos sin responsable" : `Los puntos a cargo de ${deQuien}`) : "",
    [fecha ? `Recorrido del ${fechaCorta(fecha)}` : "", cerrada ? "lista cerrada" : "", soloLoQueFalta ? "solo sin cerrar" : ""].filter(Boolean).join(" · "),
    avance ? fraseDelAvance(avance) : "",
  ].filter(Boolean);
  if (filas.length) lineas.push("");
  for (const f of filas) lineas.push(`${f.numero}. ${f.que} — ${f.estado}${f.quien ? ` — ${f.quien}` : ""}${f.donde ? ` — ${f.donde}` : ""}`);
  if (!filas.length && soloLoQueFalta && avance?.total) lineas.push("", "Está todo cerrado.");
  const texto = lineas.join("\n");
  if (texto.length <= tope) return texto;
  return `${texto.slice(0, tope).replace(/\n[^\n]*$/, "")}\n… (sigue en el PDF)`;
}

/**
 * LAS COLUMNAS DE LA MATRIZ DEL PDF, con las mismas palabras que la de la
 * pantalla (TablaParaCompletar.jsx). Las dos últimas son las fotos.
 */
export const COLUMNAS_DE_LA_MATRIZ = ["N°", "Lo solicitado", "Ingreso", "Terminación", "Asignación", "Comentarios", "Estado", "Cómo estaba", "Cómo quedó"];
/** En qué columna va cada cosa que el dibujo necesita ubicar. */
export const COLUMNA = { numero: 0, estado: 6, antes: 7, despues: 8 };

/** El estado de una fila y, debajo, lo que le falta para pasar al que sigue —o por qué no se hace—, y lo que el cliente escribió al decir «todavía no». */
export const estadoDeLaFila = f => [
  f.estado,
  f.cancelada ? (f.motivo ? `Motivo: ${f.motivo}` : "") : f.leFalta,
  f.notaDelCliente ? `"${f.notaDelCliente}"` : "",
].filter(Boolean).join("\n");

/**
 * UNA FILA DE LA MATRIZ: lo que va escrito en cada columna, en el orden de
 * COLUMNAS_DE_LA_MATRIZ. Cada dato en la suya; lo que no hay queda vacío. Las
 * fotos las pone el dibujo.
 */
export const celdasDeLaFila = f => [
  f.numero,
  [f.que, f.detalle, f.donde ? `Dónde: ${f.donde}` : "", f.categoria ? `Categoría: ${f.categoria}` : ""].filter(Boolean).join("\n"),
  f.ingreso || "",
  f.terminacion ? `${f.terminacion}${f.terminacionSupuesta ? ` ${MARCA_DE_LO_SUPUESTO}` : ""}` : "",
  f.quien || (f.falta ? "Sin responsable" : ""),
  f.acuerdo || "",
  estadoDeLaFila(f),
  "",
  "",
];

/** Al pie de la matriz, qué quiere decir la marca de la terminación; o nada, si en esas filas todo lo escribió alguien. */
export const loSupuestoDice = (filas = []) => (filas.some(f => f && f.terminacion && f.terminacionSupuesta)
  ? `${MARCA_DE_LO_SUPUESTO} En «Terminación», lo puso FOREMAN: es el momento en que el punto se marcó terminado.`
  : "");

/** Al pie de la matriz, qué color es cada estado: solo los que hay en esas filas. */
export function losColoresDicen(filas = []) {
  const COMO_SE_LLAMA = { abierta: "rojo", confirmar: "morado", ejecutando: "naranja", terminada: "azul", cerrada: "verde", cancelada: "gris" };
  const hay = Object.keys(ESTADOS_DEL_PUNTO).filter(e => filas.some(f => f && f.cualEstado === e));
  if (!hay.length) return "";
  return `El número lleva el color de su estado: ${hay.map(e => `${COMO_SE_LLAMA[e]}, ${ESTADOS_DEL_PUNTO[e].label.toLowerCase()}`).join("; ")}.`;
}
