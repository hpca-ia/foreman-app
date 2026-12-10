// Las observaciones sobre planos, PDFs y fotos (CDE, migración 512).
//
// Hernán, 9/12/2026: «Planos y documentos son un módulo, en donde solo se ven
// planos en su versión más actualizada. El otro módulo es Observaciones, en
// donde se ponen pins o se hace mark up de planos y PDFs o fotos». Y que los
// planos marcados «se pueden copiar, con una nueva rev y nueva fecha, para
// futuras revisiones»: eligió la A, una revisión nueva dentro de
// Observaciones.
//
// Un número que se corre o un dibujo que aparece donde no estaba manda a
// arreglar otra cosa: estas reglas no se dejan a ojo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  puntoEn, puntoDentro, esToque, zoomEntre, desplazamientoAl, pedazoVisible,
  trazoParaGuardar, anclaDe, caminoDeNube, caminoDeFlecha, caminoDeRect, caminoDeLapiz, caminoDe,
  distanciaA, marcaTocada, estadoQueSeVe, marcasQueSeVen, numerosDeObservaciones, insigniasDe, pendientesEn, observacionesEn,
  rondaAbiertaDe, rondaQueSeMira, hayVersionNueva, hoyLocal, fechaCorta, etiquetaDeRonda, resumenPorDocumento,
  ubicacionDe, accionesDe, puedeTocarMarca, altoDeLaCapa, HERRAMIENTAS, COLORES, COLOR_DEL_ESTADO, PENDIENTES,
} from "../src/modules/observaciones/planos/marcas.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");

// ── Tocar y acercar ──

test("el punto tocado va de 0 a 1 sobre la hoja; dibujando, lo que se sale queda en el borde", () => {
  const hoja = { left: 100, top: 50, width: 2000, height: 1000 };
  assert.deepEqual(puntoEn(hoja, 600, 300), { x: 0.25, y: 0.25 });
  assert.deepEqual(puntoEn(hoja, 2100, 1050), { x: 1, y: 1 });
  assert.equal(puntoEn(hoja, 99, 300), null, "afuera de la hoja no se marca");
  assert.equal(puntoEn({ left: 0, top: 0, width: 0, height: 0 }, 1, 1), null);
  assert.deepEqual(puntoEn(hoja, 100 + 2000 / 3, 50), { x: 0.33333, y: 0 });
  assert.deepEqual(puntoDentro(hoja, 50, 2000), { x: 0, y: 1 }, "el dedo se pasó: el trazo sigue por el borde");
  assert.equal(puntoDentro(null, 1, 1), null);
});

test("un toque no es un arrastre, y el zoom va de la hoja entera a ocho veces", () => {
  assert.equal(esToque({ x: 10, y: 10, t: 0 }, { x: 14, y: 13, t: 200 }), true);
  assert.equal(esToque({ x: 10, y: 10, t: 0 }, { x: 30, y: 10, t: 200 }), false, "arrastró");
  assert.equal(esToque({ x: 10, y: 10, t: 0 }, { x: 10, y: 10, t: 900 }), false, "se quedó apretando");
  assert.deepEqual([zoomEntre(0.4), zoomEntre(2.5), zoomEntre(9), zoomEntre("x")], [1, 2.5, 8, 1]);
});

test("al acercar, el punto bajo los dedos se queda quieto; si los dedos se corren, el plano los sigue", () => {
  assert.deepEqual(desplazamientoAl({ viejo: 1, nuevo: 2, scrollLeft: 100, scrollTop: 0, cx: 300, cy: 200 }), { left: 500, top: 200 });
  assert.deepEqual(desplazamientoAl({ viejo: 2, nuevo: 1, scrollLeft: 0, scrollTop: 0, cx: 300, cy: 200 }), { left: 0, top: 0 });
  // Mismo zoom, los dedos se corrieron 20 a la derecha y 20 hacia arriba.
  assert.deepEqual(desplazamientoAl({ viejo: 2, nuevo: 2, scrollLeft: 500, scrollTop: 200, cx: 300, cy: 200, ax: 320, ay: 180 }), { left: 480, top: 220 });
});

test("nítido con zoom: se vuelve a dibujar solo el pedazo que se ve, con un margen", () => {
  // La hoja entera ya alcanza: no hace falta.
  assert.equal(pedazoVisible({ lienzo: { ancho: 1000, alto: 700 }, vista: { izq: 0, arr: 0, ancho: 1000, alto: 700 }, densidad: 2, anchoDibujado: 2800 }), null);
  // Con zoom 4, el pedazo del medio y un 10 % alrededor, a la resolución de la pantalla.
  assert.deepEqual(pedazoVisible({ lienzo: { ancho: 4000, alto: 2800 }, vista: { izq: 1000, arr: 700, ancho: 1000, alto: 700 }, densidad: 2, anchoDibujado: 2800 }),
    { x: 0.225, y: 0.225, w: 0.3, h: 0.3, anchoDeseado: 8000 });
  // En la esquina, el margen no se sale de la hoja.
  assert.deepEqual(pedazoVisible({ lienzo: { ancho: 4000, alto: 2800 }, vista: { izq: 0, arr: 0, ancho: 1000, alto: 700 }, densidad: 2, anchoDibujado: 2800 }),
    { x: 0, y: 0, w: 0.275, h: 0.275, anchoDeseado: 8000 });
  assert.equal(pedazoVisible({ lienzo: { ancho: 4000, alto: 2800 }, vista: { izq: 0, arr: 0, ancho: 10, alto: 10 }, anchoDibujado: 0 }), null, "una foto no se vuelve a dibujar");
});

// ── Los dibujos ──

test("lo que se guarda de un dibujo: de 0 a 1, redondeado, y sin los puntos que no agregan nada", () => {
  assert.deepEqual(trazoParaGuardar("texto", [{ x: 0.5, y: 0.5 }, { x: 0.6, y: 0.6 }]), [[0.5, 0.5]], "el texto va donde se tocó");
  assert.deepEqual(trazoParaGuardar("lapiz", [{ x: 0.1, y: 0.1 }, { x: 0.1005, y: 0.1 }, { x: 0.2, y: 0.2 }]), [[0.1, 0.1], [0.2, 0.2]]);
  assert.deepEqual(trazoParaGuardar("lapiz", [{ x: 0.1, y: 0.1 }, { x: 0.1001, y: 0.1 }]), [[0.1, 0.1], [0.1001, 0.1]], "un punto con el lápiz queda");
  assert.equal(trazoParaGuardar("lapiz", [{ x: 0.1, y: 0.1 }]), null);
  assert.deepEqual(trazoParaGuardar("nube", [{ x: 0.1, y: 0.1 }, { x: 0.3, y: 0.2 }, { x: 0.4, y: 0.5 }]), [[0.1, 0.1], [0.4, 0.5]], "una nube es su primera y su última esquina");
  assert.equal(trazoParaGuardar("nube", [{ x: 0.1, y: 0.1 }, { x: 0.102, y: 0.101 }]), null, "un toque no es una nube");
  assert.deepEqual(trazoParaGuardar("rect", [{ x: -0.2, y: 0.5 }, { x: 1.4, y: 0.9 }]), [[0, 0.5], [1, 0.9]], "no se sale de la hoja");
  assert.deepEqual(trazoParaGuardar("flecha", [[0.123456789, 0.2], [0.5, 0.6]]), [[0.12346, 0.2], [0.5, 0.6]]);
  const largo = Array.from({ length: 2500 }, (_, i) => ({ x: (i % 2) * 0.01, y: i * 0.0001 }));
  assert.equal(trazoParaGuardar("lapiz", largo).length, 2000, "el lápiz más largo que entra en la base");
  assert.equal(trazoParaGuardar("estrella", [{ x: 0, y: 0 }, { x: 1, y: 1 }]), null);
  assert.equal(trazoParaGuardar("lapiz", []), null);
});

test("el número de un dibujo va arriba a la izquierda de la nube, o donde empieza la flecha", () => {
  assert.deepEqual(anclaDe("nube", [[0.5, 0.6], [0.2, 0.3]]), { x: 0.2, y: 0.3 });
  assert.deepEqual(anclaDe("rect", [[0.5, 0.3], [0.2, 0.6]]), { x: 0.2, y: 0.3 });
  assert.deepEqual(anclaDe("flecha", [[0.5, 0.6], [0.2, 0.3]]), { x: 0.5, y: 0.6 });
  assert.equal(anclaDe("lapiz", []), null);
});

test("la nube de revisión son arcos hacia afuera, recorrida en el sentido del reloj, como en el CAD", () => {
  const d = caminoDeNube([0.1, 0.1], [0.3, 0.2], 1000);
  assert.ok(d.startsWith("M100,100 ") && d.endsWith(" Z"));
  const arcos = d.match(/ A[\d.]+,[\d.]+ 0 0 1 [\d.]+,[\d.]+/g);
  assert.equal(arcos.length, 24, "8 arriba, 4 a la derecha, 8 abajo y 4 a la izquierda");
  assert.equal(d.match(/ A/g).length, 24, "todos con el mismo sentido: si no, algún bulto sale hacia adentro");
  for (const esquina of ["300,100", "300,200", "100,200"]) assert.ok(d.includes(` ${esquina}`), esquina);
  assert.equal(caminoDeNube([0.1, 0.1], [0.1, 0.1], 1000), "");
});

test("la flecha apunta a lo que se marca; el rectángulo y el lápiz siguen al dedo", () => {
  assert.equal(caminoDeFlecha([0, 0], [0.1, 0], 1000), "M0,0 L100,0 M78.4,10.4 L100,0 L78.4,-10.4");
  assert.equal(caminoDeRect([0.1, 0.1], [0.2, 0.3], 1000), "M100,100 H200 V300 H100 Z");
  assert.equal(caminoDeLapiz([[0, 0], [0.1, 0.1], [0.2, 0]], 1000), "M0,0 Q100,100 150,50 L200,0");
  // En una foto parada, la capa es más alta que ancha: el mismo trazo cae más abajo.
  assert.equal(altoDeLaCapa(1.5), 1500);
  assert.equal(caminoDeRect([0.1, 0.1], [0.2, 0.3], altoDeLaCapa(1.5)), "M100,150 H200 V450 H100 Z");
  assert.equal(caminoDe({ tipo: "texto", trazo: [[0.1, 0.1]] }, 1000), "", "el texto se escribe, no se dibuja");
  assert.equal(caminoDe({ tipo: "pin" }, 1000), "");
});

test("tocar un dibujo: adentro de una nube es tocarla; cerca de una flecha, con tolerancia; los pines no cuentan", () => {
  const rect = { id: 1, tipo: "rect", trazo: [[0.1, 0.1], [0.3, 0.3]] };
  const flecha = { id: 2, tipo: "flecha", trazo: [[0.5, 0.5], [0.7, 0.5]] };
  const texto = { id: 3, tipo: "texto", trazo: [[0.8, 0.8]], texto: "Ojo" };
  const pin = { id: 4, tipo: "pin", x: 0.6, y: 0.51 };
  assert.equal(distanciaA(rect, { x: 0.2, y: 0.2 }, 1000), 0);
  assert.equal(distanciaA(rect, { x: 0.35, y: 0.2 }, 1000), 50);
  assert.equal(Math.round(distanciaA(flecha, { x: 0.6, y: 0.51 }, 1000)), 10);
  assert.equal(distanciaA(texto, { x: 0.81, y: 0.79 }, 1000), 0, "sobre las letras");
  assert.equal(marcaTocada([pin, rect, flecha, texto], { x: 0.6, y: 0.51 }, 1000, 14), flecha);
  assert.equal(marcaTocada([pin, rect, flecha, texto], { x: 0.6, y: 0.51 }, 1000, 5), null, "más lejos que la tolerancia");
});

test("las herramientas, los colores y los estados son los que se acordaron", () => {
  assert.deepEqual(HERRAMIENTAS.map(h => h.id), ["nube", "flecha", "lapiz", "rect", "texto"]);
  assert.equal(COLORES.length, 4);
  for (const c of COLORES) assert.match(c.id, /^#[0-9A-F]{6}$/, "lo mismo que acepta la base");
  assert.deepEqual(PENDIENTES, ["abierta", "en_proceso", "resuelta"]);
  assert.equal(COLOR_DEL_ESTADO.anulada, undefined, "lo anulado no se ve");
});

// ── Qué se ve, y con qué número ──

const ABIERTA = { id: 100, estado: "abierta" }, VERIFICADA = { id: 101, estado: "verificada" }, ANULADA = { id: 102, estado: "anulada" }, RESUELTA = { id: 103, estado: "resuelta" };
const R1 = { id: 1, documento_id: 7, revision_id: 20, numero: 1, fecha: "2026-12-01", cerrada_at: "2026-12-20T15:00:00Z" };
const R2 = { id: 2, documento_id: 7, revision_id: 21, numero: 2, fecha: "2026-12-20", cerrada_at: null };
const marca = (id, ronda_id, hoja, observacion, extra = {}) => ({ id, ronda_id, hoja, tipo: "pin", observacion_id: observacion.id, observacion, created_at: `2026-12-0${id}T10:00:00Z`, ...extra });
const MARCAS = [
  // La revisión 1, cerrada: cada marca guardó el estado que tenía ese día.
  marca(1, 1, 1, ABIERTA, { estado_al_cerrar: "en_proceso" }),
  marca(2, 1, 1, VERIFICADA, { tipo: "nube", estado_al_cerrar: "resuelta" }),
  marca(3, 1, 2, ANULADA, { estado_al_cerrar: "abierta" }),
  // La revisión 2, abierta: lo que pasó de la 1, y lo nuevo.
  marca(4, 2, 1, ABIERTA, { viene_de: 1 }),
  marca(5, 2, 1, RESUELTA, { tipo: "lapiz" }),
  marca(6, 2, 1, RESUELTA, { tipo: "texto", borrada_at: "2026-12-06" }),
  marca(7, 2, 2, ABIERTA, { tipo: "nube" }),
  // Un dibujo sobre una foto de la observación.
  marca(8, null, 1, ABIERTA, { tipo: "lapiz", foto_id: 55 }),
  // Una observación que esta persona no ve (la regla de la base no la trae).
  { ...marca(9, 2, 1, ABIERTA), observacion_id: 104, observacion: null },
];

test("en el plano se ven las marcas de esa revisión y esa hoja, sin las borradas ni las anuladas", () => {
  const ids = o => marcasQueSeVen(MARCAS, o).map(m => m.id);
  assert.deepEqual(ids({ ronda: R2, hoja: 1 }), [4, 5]);
  assert.deepEqual(ids({ ronda: R2 }), [4, 5, 7]);
  assert.deepEqual(ids({ ronda: R2, soloPendientes: true }), [4, 5, 7]);
  assert.deepEqual(ids({ fotoId: 55, hoja: 1 }), [8], "sobre la foto, solo lo de la foto");
  assert.deepEqual(ids({ ronda: null }), [], "sin revisión no hay nada que ver");
});

test("una revisión cerrada se ve como estaba ese día, aunque después hayan cambiado", () => {
  assert.equal(estadoQueSeVe(MARCAS[0], R1), "en_proceso", "ese día la estaban arreglando; hoy sigue abierta");
  assert.equal(estadoQueSeVe(MARCAS[3], R2), "abierta");
  // La anulada después de cerrar se ve como estaba: abierta.
  assert.deepEqual(marcasQueSeVen(MARCAS, { ronda: R1 }).map(m => m.id), [1, 2, 3]);
  assert.equal(pendientesEn(MARCAS, R1), 3);
  assert.equal(estadoQueSeVe({ observacion: { estado: "resuelta" } }, R1), "resuelta", "sin lo guardado, el de hoy");
});

test("el número de cada observación no cambia de una revisión a otra, ni cuando se anula otra", () => {
  const n = numerosDeObservaciones(MARCAS);
  assert.deepEqual([n[100], n[101], n[102], n[103]], [1, 2, 3, 4]);
  // La 7 de la revisión 1 es la 7 de la revisión 3: copiar una marca no la renumera.
  assert.deepEqual(numerosDeObservaciones([...MARCAS, marca(10, 2, 1, ABIERTA, { created_at: "2026-12-30T10:00:00Z" })])[100], 1);
});

test("cada observación lleva un solo número en la hoja: en su pin; si no tiene, en su primer dibujo", () => {
  const enLa2 = insigniasDe(marcasQueSeVen(MARCAS, { ronda: R2 }));
  assert.deepEqual(enLa2.map(i => [i.observacion_id, i.marca.id]), [[100, 4], [103, 5]]);
  const nubeYDespuesPin = [marca(10, 2, 1, ABIERTA, { tipo: "nube", x: 0.1, y: 0.1 }), marca(11, 2, 1, ABIERTA, { x: 0.5, y: 0.5 })];
  assert.deepEqual(insigniasDe(nubeYDespuesPin).map(i => [i.marca.id, i.x]), [[11, 0.5]]);
  assert.equal(pendientesEn(MARCAS, R2), 2, "dos observaciones, aunque una tenga dos marcas");
  assert.equal(observacionesEn(MARCAS, R2), 2);
});

// ── Las revisiones de Observaciones ──

test("se mira la revisión elegida; si no, la abierta; si no, la última", () => {
  assert.equal(rondaAbiertaDe([R1, R2]), R2);
  assert.equal(rondaQueSeMira([R1, R2], 1), R1);
  assert.equal(rondaQueSeMira([R1, R2], null), R2);
  assert.equal(rondaQueSeMira([R1], null), R1);
  assert.equal(rondaQueSeMira([], null), null);
});

test("si el documento tiene una versión más nueva que la de la revisión abierta, se ofrece una revisión nueva", () => {
  assert.equal(hayVersionNueva(R2, { revision_vigente_id: 22 }), true);
  assert.equal(hayVersionNueva(R2, { revision_vigente_id: 21 }), false);
  assert.equal(hayVersionNueva(R1, { revision_vigente_id: 22 }), false, "una cerrada no se toca");
  assert.equal(hayVersionNueva(null, { revision_vigente_id: 22 }), false);
});

test("la fecha de una revisión es la de Quito, y se escribe como la escribe Hernán", () => {
  assert.equal(hoyLocal(new Date(2026, 11, 9, 21, 30)), "2026-12-09", "a las nueve y media de la noche sigue siendo el 9");
  assert.equal(fechaCorta("2026-12-20"), "20/12/2026");
  assert.equal(fechaCorta("2026-01-05T10:00:00Z"), "5/1/2026");
  assert.equal(fechaCorta(null), "");
  assert.equal(etiquetaDeRonda(R2), "Revisión 2 · 20/12/2026");
  assert.equal(etiquetaDeRonda(null), "");
});

test("en la lista de planos, cada documento dice su revisión abierta y cuántas observaciones siguen pendientes", () => {
  const rondas = [{ id: 1, documento_id: 7, numero: 1, cerrada_at: null }, { id: 2, documento_id: 8, numero: 3, cerrada_at: null }, { id: 3, documento_id: 9, numero: 2, cerrada_at: "x" }];
  const filas = [
    { ronda_id: 1, observacion_id: 100, observacion: { estado: "abierta" } },
    { ronda_id: 1, observacion_id: 100, observacion: { estado: "abierta" } },
    { ronda_id: 1, observacion_id: 101, observacion: { estado: "verificada" } },
    { ronda_id: 1, observacion_id: 102, borrada_at: "x", observacion: { estado: "abierta" } },
    { ronda_id: 2, observacion_id: 103, observacion: { estado: "resuelta" } },
  ];
  assert.deepEqual(resumenPorDocumento(rondas, filas), { 7: { ronda: rondas[0], pendientes: 1 }, 8: { ronda: rondas[1], pendientes: 1 } });
  assert.deepEqual(resumenPorDocumento([], []), {});
});

// ── Quién puede qué ──

test("la observación se trabaja con las reglas de la lista de Observaciones", () => {
  const quien = (estado, o) => Object.entries(accionesDe({ estado }, o)).filter(([, v]) => v).map(([k]) => k);
  assert.deepEqual(quien("abierta", { entra: true }), ["anotar"], "el que solo entra, anota");
  assert.deepEqual(quien("abierta", { entra: true, esMia: true }), ["enProceso", "fotoDeComoQuedo", "resuelta", "anotar"], "el responsable la trabaja");
  assert.deepEqual(quien("resuelta", { entra: true, esMia: true }), ["fotoDeComoQuedo", "anotar"], "pero no la verifica");
  assert.deepEqual(quien("resuelta", { entra: true, editable: true }), ["fotoDeComoQuedo", "verificar", "reabrir", "anotar"]);
  assert.deepEqual(quien("verificada", { entra: true, editable: true }), ["anotar"]);
  assert.equal(ubicacionDe("RBG-ARQ-101", "B", 2, 5), "En el plano RBG-ARQ-101 rev B · hoja 2");
  assert.equal(ubicacionDe("RBG-ARQ-101", "0", 1, 1), "En el plano RBG-ARQ-101 rev 0");
});

test("un pin lo corre, y un dibujo lo borra, quien lo hizo o quien edita el proyecto; y solo en la revisión abierta", () => {
  const suya = { creado_por: 5 };
  assert.equal(puedeTocarMarca(suya, { quienId: 5, abierta: true }), true);
  assert.equal(puedeTocarMarca(suya, { quienId: 6, abierta: true }), false);
  assert.equal(puedeTocarMarca(suya, { editable: true, quienId: 6, abierta: true }), true);
  assert.equal(puedeTocarMarca(suya, { editable: true, abierta: false }), false, "lo cerrado queda como estaba");
  assert.equal(puedeTocarMarca(null, { editable: true }), false);
});

// ── La base (512) ──

test("la 512 no toca las tablas de ADMIN, no borra nada y no abre nada a quien no entra", () => {
  const sql = leer("../supabase/migrations/512_observaciones_con_markup.sql").replace(/--.*$/gm, "");
  assert.doesNotMatch(sql, /alter table public\.(obra_observaciones|observacion_fotos)\b/, "las tablas de ADMIN no se tocan");
  assert.doesNotMatch(sql, /\bfor (delete|all)\b/, "ninguna regla deja borrar");
  assert.doesNotMatch(sql, /security definer/i, "las funciones corren con las reglas de quien las usa");
  assert.doesNotMatch(sql, /\bto (anon|public)\b(?!\.)/);
  assert.match(sql, /revoke all on function public\.documento_ronda_abierta\(bigint, date, bigint, text\) from public, anon/);
  assert.match(sql, /revoke all on function public\.documento_nueva_ronda\(bigint, date, bigint, text\) from public, anon/);
  assert.match(sql, /organizacion_id bigint not null default public\.organizacion_actual\(\)/, "la tabla nueva del CDE nace con organizacion_id");
});

test("la 512: una sola revisión abierta por documento, y lo cerrado no se toca", () => {
  const sql = leer("../supabase/migrations/512_observaciones_con_markup.sql").replace(/--.*$/gm, "").replace(/\s+/g, " ");
  assert.match(sql, /create unique index if not exists documento_rondas_una_abierta on public\.documento_rondas \(documento_id\) where cerrada_at is null/);
  assert.match(sql, /raise exception 'Esa revisión ya se cerró: queda como estaba\.'/);
  assert.match(sql, /raise exception 'Esa revisión ya se cerró: se marca en la que está abierta\.'/);
  assert.match(sql, /case when tipo = 'pin' then true when jsonb_typeof\(trazo\) = 'array' then jsonb_array_length\(trazo\) between 1 and 2000 else false end/, "un dibujo sin trazo no pasa");
});

test("la 512: al abrir la revisión nueva se guarda cómo estaba cada una y se copia solo lo pendiente", () => {
  const sql = leer("../supabase/migrations/512_observaciones_con_markup.sql").replace(/--.*$/gm, "").replace(/\s+/g, " ");
  const cuerpo = sql.slice(sql.indexOf("create or replace function public.documento_nueva_ronda"));
  const guarda = cuerpo.indexOf("set estado_al_cerrar = o.estado"), cierra = cuerpo.indexOf("set cerrada_at = now() where id = vieja.id");
  assert.ok(guarda > 0 && cierra > guarda, "primero se guarda el estado: con la revisión cerrada, sus marcas ya no se tocan");
  assert.match(cuerpo, /m\.borrada_at is null and o\.estado in \('abierta', 'en_proceso', 'resuelta'\)/, "lo verificado, lo anulado y lo borrado se quedan");
  assert.match(cuerpo, /m\.id, m\.creado_por, m\.creado_nombre/, "cada copia dice de cuál viene y quién la dibujó");
  assert.match(cuerpo, /coalesce\(p_fecha, \(now\(\) at time zone 'America\/Guayaquil'\)::date\)/, "sin fecha, la de hoy en Ecuador");
  assert.match(sql, /pg_advisory_xact_lock\(hashtext\('documento_rondas'\), p_documento::integer\)/, "dos personas a la vez no abren dos revisiones");
});

// ── Dónde vive cada cosa ──

test("Documentos ya no tiene observaciones: se marcan en Observaciones, detrás de cde.ver", () => {
  for (const f of ["FichaDocumento.jsx", "ModuloDocumentos.jsx", "FilaDocumento.jsx", "ListaDeTodos.jsx", "datos.js"]) {
    assert.doesNotMatch(leer(`../src/modules/documentos/${f}`), /documento_pines|observacion_marcas|VisorDePlano|pines/i, f);
  }
  const modulo = leer("../src/modules/observaciones/ModuloObservaciones.jsx");
  assert.match(modulo, /const conPlanos = !!puede\?\.\("cde\.ver"\)/);
  assert.match(modulo, /const PlanosDelProyecto = lazy\(\(\) => import\("\.\/planos\/PlanosDelProyecto"\)\)/);
  assert.match(modulo, /const EnElPlano = lazy\(\(\) => import\("\.\/planos\/EnElPlano"\)\)/);
  assert.match(modulo, /solapa === "planos" && conPlanos/);
  assert.match(modulo, /\{conPlanos && \(\s*<Suspense/);
});

test("un dibujo no se borra de la base: se marca borrado, con quién y cuándo", () => {
  const datos = leer("../src/modules/observaciones/planos/datosDePlanos.js");
  assert.doesNotMatch(datos, /\.delete\(/);
  assert.match(datos, /update\(\{ borrada_at: new Date\(\)\.toISOString\(\), borrada_por:/);
  assert.doesNotMatch(datos, /from\("usuarios"\)/);
});

test("con el Apple Pencil, el lápiz dibuja y el dedo mueve el plano", () => {
  const visor = leer("../src/modules/observaciones/planos/VisorDePlano.jsx");
  assert.match(visor, /addEventListener\("touchstart", alTocar, \{ passive: false \}\)/, "sin esto, el lápiz arrastra el plano en vez de dibujar");
  assert.match(visor, /touchType === "stylus"/);
  assert.match(visor, /e\.pointerType === "pen" && dedoDibuja/, "al ver un lápiz, el dedo pasa a mover");
});
