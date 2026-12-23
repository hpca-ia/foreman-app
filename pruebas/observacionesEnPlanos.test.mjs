// Las observaciones sobre planos, PDFs y fotos (CDE, migraciones 512 a 515).
//
// Hernán, 9/12/2026: «Planos y documentos son un módulo, en donde solo se ven
// planos en su versión más actualizada. El otro módulo es Observaciones, en
// donde se ponen pins o se hace mark up de planos y PDFs o fotos». Y que los
// planos marcados «se pueden copiar, con una nueva rev y nueva fecha, para
// futuras revisiones»: eligió la A, una revisión nueva dentro de
// Observaciones.
//
// Después, el mismo día: «los pines y observaciones escritas van de la mano.
// Markup puede ser observaciones de un plano para generar cambios en plano o
// dibujo», y que se vea «como plano con sus pines o markups… pero también
// como listado». En el plano, el pin es de una observación de obra y el
// dibujo es de un cambio al plano (M1, M2…); sobre una foto, el dibujo es de
// su observación (513).
//
// Y al probarlo, el 10/12/2026 (514): «Bajá las observaciones al módulo CDE de
// gestión»; «las observaciones escritas no necesariamente son referentes a un
// pin. Pueden ser referentes a algo general como limpieza»; del mark-up,
// «quiero poder hacer líneas rectas, borrar con borrador y editar sus formas,
// cuadros de texto aparte del texto normal»; y «esos comentarios tener la
// capacidad de exportar y enviar por correo o WP».
//
// Y al probar eso, el mismo día: «tanto los markup como los pins quiero poder
// ver en la misma pantalla. Las observaciones hechas sin pin, que se vean en
// el listado lateral, no afuera. En el menú solo se verían las observaciones.
// Ahora. En recorridos de obra hay observaciones no relacionadas a un plano,
// solo fotos con comentarios y responsables de resolver».
//
// Y con el mouse, el mismo día: «en plano no puedo panear con la mano, y sería
// bueno, aparte de tener botones, hacer zoom in y out con el mouse… también
// panear con mouse».
//
// Y esa tarde: «no se queda grabado el mark up, se lo hace, se cierra, al abrir
// ya no está». En la base no había ni un intento de guardar: «Listo» abría un
// formulario que pedía escribir qué había que cambiar, y «Cerrar» cerraba sin
// guardar ni avisar. El mark-up se guarda solo.
//
// Y EN EL iPAD (Hernán, 10/12/2026): «en el iPad el pinch in out no funciona,
// tampoco el mover con el dedo». El plano dejaba que el navegador lo
// desplazara, y el navegador se quedaba con el gesto; y dibujando con el dedo,
// el pellizco se perdía en un redondeo. Ahora los dedos los atiende el plano.
//
// Y AL PROBARLO EN EL iPAD (Hernán, 11/12/2026, 515): «dependiendo del tamaño
// del plano, escoger el tipo de letra»; «la opción de escoger el elemento del
// freehand para editar no funciona»; «el pin que apenas lo pones aparece con
// una forma extraña antes de que sea un pin»; y «el recorrido de obra no
// funciona». La letra de lo escrito se elige; al dedo se le perdona más al
// tocar, y el trazo a mano elegido se ve y se estira; el pin recién puesto ya
// es un pin; y «Empezar una recorrida» lleva adonde está su formulario.
//
// Y EN EL TELÉFONO (Hernán, 11/12/2026): «en móvil no se ve completo el menú de
// opciones de observaciones». Las cuatro pestañas no entran en una fila: los
// nombres se partían y, en un teléfono angosto, «Para aprobar» se salía de la
// pantalla. Ahí van de a dos por fila. Y lo que se abre sobre el plano —la
// tarjeta de una observación, o la que se está anotando— se veía por una
// ventanita de la mitad del alto del plano: en el teléfono ocupa lo que
// necesite, hasta la pantalla entera.
//
// Un número que se corre o un dibujo que aparece donde no estaba manda a
// arreglar otra cosa: estas reglas no se dejan a ojo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import {
  puntoEn, puntoDentro, hojaDelTrazo, esToque, zoomEntre, desplazamientoAl, factorDeLaRueda, pedazoVisible,
  trazoParaGuardar, anclaDe, caminoDeNube, caminoDeFlecha, caminoDeRect, caminoDeLapiz, caminoDe,
  distanciaA, marcaTocada, estadoQueSeVe, marcasQueSeVen, numerosDeObservaciones, insigniasDe, pendientesEn, observacionesEn,
  cambiosPendientesEn, cambiosEn, listaDeLaRevision, colorDeLaMarca, etiquetaDeCambio, esDeCambio, accionesDelCambio,
  rondaAbiertaDe, rondaQueSeMira, hayVersionNueva, hoyLocal, fechaCorta, etiquetaDeRonda, resumenPorDocumento,
  ubicacionDe, accionesDe, puedeTocarMarca, altoDeLaCapa, HERRAMIENTAS, COLORES, COLOR_DEL_ESTADO, COLOR_DEL_CAMBIO, ESTADOS_DEL_CAMBIO, PENDIENTES,
  caminoDeLinea, renglonesDe, cajaDelCuadro, distanciaALaTinta, esGeneral, ubicacionGeneral, DIBUJOS, ELEGIR, GOMA, LARGO_DEL_TEXTO,
  observacionesDePlanos, textoDelDibujo, textoDelCambioNuevo, sinDecir, CAMBIO_SIN_DECIR,
  LETRAS, letraDe, llevaLetra, perdonAlTocar, perdonEnLaManija, LETRA,
} from "../src/modules/observaciones/planos/marcas.js";
import { guardarBorrador, leerBorrador, borrarBorrador, DURA_EL_BORRADOR } from "../src/modules/observaciones/planos/borradorLocal.js";
import { UMBRAL_DEL_ARRASTRE, empezarPellizco, pellizcoA, velocidadAlSoltar, pasoDelImpulso, deslizar } from "../src/modules/observaciones/planos/gestos.js";
import {
  manijasDe, manijaTocada, moverForma, estirarForma, cuadroPorDefecto, cortarLapiz, pasarLaGoma, cambiosDelDibujo, hayCambios, formaDe, marcoDe,
} from "../src/modules/observaciones/planos/edicion.js";
import { hojasParaExportar, filasDeObservaciones, filasDeCambios, nombreDelPdf, resumenParaMandar } from "../src/modules/observaciones/planos/exportarPlano.js";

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
  assert.deepEqual(HERRAMIENTAS.map(h => h.id), ["nube", "flecha", "linea", "lapiz", "rect", "texto", "cuadro"]);
  assert.deepEqual(DIBUJOS, HERRAMIENTAS.map(h => h.id), "lo que se dibuja es lo que acepta la base (514)");
  assert.ok(!DIBUJOS.includes(ELEGIR) && !DIBUJOS.includes(GOMA), "elegir y el borrador no dibujan: cambian lo dibujado");
  assert.deepEqual(LARGO_DEL_TEXTO, { texto: 200, cuadro: 2000 }, "lo escrito entra en lo que deja la base (2.000)");
  assert.equal(COLORES.length, 4);
  for (const c of COLORES) assert.match(c.id, /^#[0-9A-F]{6}$/, "lo mismo que acepta la base");
  assert.deepEqual(PENDIENTES, ["abierta", "en_proceso", "resuelta"]);
  assert.equal(COLOR_DEL_ESTADO.anulada, undefined, "lo anulado no se ve");
  assert.deepEqual(Object.keys(ESTADOS_DEL_CAMBIO), ["pendiente", "incorporado", "descartado"], "los mismos que acepta la base (513)");
  assert.deepEqual(COLOR_DEL_CAMBIO, { pendiente: "#7C3AED", incorporado: "#15803D", descartado: "#6B7280" }, "violeta, verde y gris: no se confunden con los de una observación");
  assert.equal(etiquetaDeCambio({ numero: 3 }), "M3");
});

// ── Qué se ve, y con qué número ──

const ABIERTA = { id: 100, estado: "abierta" }, VERIFICADA = { id: 101, estado: "verificada" }, ANULADA = { id: 102, estado: "anulada" },
  RESUELTA = { id: 103, estado: "resuelta" }, EN_PROCESO = { id: 105, estado: "en_proceso" };
// Los cambios al plano (513): M1 pendiente, M2 incorporado en la versión 21, M3 descartado.
const M1 = { id: 301, numero: 1, estado: "pendiente", texto: "Mover la puerta 30 cm", creado_por: 5 };
const M2 = { id: 302, numero: 2, estado: "incorporado", incorporado_en: 21, texto: "Falta la cota del vano" };
const M3 = { id: 303, numero: 3, estado: "descartado", motivo: "El plano ya lo tenía", texto: "Cambiar el sello" };
const R1 = { id: 1, documento_id: 7, revision_id: 20, numero: 1, fecha: "2026-12-01", cerrada_at: "2026-12-20T15:00:00Z" };
const R2 = { id: 2, documento_id: 7, revision_id: 21, numero: 2, fecha: "2026-12-20", cerrada_at: null };
const marca = (id, ronda_id, hoja, observacion, extra = {}) => ({ id, ronda_id, hoja, tipo: "pin", x: 0.4, y: 0.5, observacion_id: observacion.id, observacion, created_at: `2026-12-0${id}T10:00:00Z`, ...extra });
const dibujo = (id, ronda_id, hoja, cambio, extra = {}) => ({ id, ronda_id, hoja, tipo: "nube", x: 0.2, y: 0.3, observacion_id: null, cambio_id: cambio.id, cambio, created_at: `2026-12-1${id % 10}T10:00:00Z`, ...extra });
const MARCAS = [
  // La revisión 1, cerrada: cada marca guardó el estado que tenía ese día.
  marca(1, 1, 1, ABIERTA, { estado_al_cerrar: "en_proceso" }),
  marca(2, 1, 1, VERIFICADA, { estado_al_cerrar: "resuelta" }),
  marca(3, 1, 2, ANULADA, { estado_al_cerrar: "abierta" }),
  dibujo(21, 1, 1, M2, { estado_al_cerrar: "incorporado" }),
  // La revisión 2, abierta: lo que pasó de la 1, y lo nuevo.
  marca(4, 2, 1, ABIERTA, { viene_de: 1 }),
  marca(5, 2, 1, RESUELTA),
  marca(7, 2, 2, EN_PROCESO),
  dibujo(22, 2, 1, M1, { tipo: "lapiz" }),
  dibujo(23, 2, 1, M1, { tipo: "texto", texto: "30 cm" }),
  dibujo(24, 2, 1, M1, { tipo: "flecha", borrada_at: "2026-12-06" }),
  dibujo(25, 2, 2, M3, { tipo: "rect", x: 0.7, y: 0.1 }),
  // Un dibujo sobre una foto de la observación.
  marca(8, null, 1, ABIERTA, { tipo: "lapiz", foto_id: 55 }),
  // Una observación y un cambio que esta persona no ve (la regla de la base no los trae).
  { ...marca(9, 2, 1, ABIERTA), observacion_id: 104, observacion: null },
  { ...dibujo(26, 2, 1, M1), cambio_id: 399, cambio: null },
];
const porId = id => MARCAS.find(m => m.id === id);

test("en el plano se ven las marcas de esa revisión y esa hoja, sin las borradas ni las anuladas", () => {
  const ids = o => marcasQueSeVen(MARCAS, o).map(m => m.id);
  assert.deepEqual(ids({ ronda: R2, hoja: 1 }), [4, 5, 22, 23]);
  assert.deepEqual(ids({ ronda: R2 }), [4, 5, 7, 22, 23, 25]);
  assert.deepEqual(ids({ ronda: R2, soloPendientes: true }), [4, 5, 7, 22, 23], "el cambio descartado no está pendiente");
  assert.deepEqual(ids({ fotoId: 55, hoja: 1 }), [8], "sobre la foto, solo lo de la foto");
  assert.deepEqual(ids({ ronda: null }), [], "sin revisión no hay nada que ver");
  assert.equal(esDeCambio(porId(22)), true);
  assert.equal(esDeCambio(porId(4)), false);
});

test("una revisión cerrada se ve como estaba ese día, aunque después hayan cambiado", () => {
  assert.equal(estadoQueSeVe(porId(1), R1), "en_proceso", "ese día la estaban arreglando; hoy sigue abierta");
  assert.equal(estadoQueSeVe(porId(4), R2), "abierta");
  // La anulada después de cerrar se ve como estaba: abierta.
  assert.deepEqual(marcasQueSeVen(MARCAS, { ronda: R1 }).map(m => m.id), [1, 2, 3, 21]);
  assert.equal(pendientesEn(MARCAS, R1), 3);
  assert.equal(estadoQueSeVe(porId(21), R1), "incorporado", "el cambio que trajo la versión nueva");
  assert.equal(cambiosPendientesEn(MARCAS, R1), 0);
  assert.equal(estadoQueSeVe({ observacion: { estado: "resuelta" } }, R1), "resuelta", "sin lo guardado, el de hoy");
  assert.equal(estadoQueSeVe({ cambio_id: 9, cambio: { estado: "descartado" } }, R1), "descartado");
});

test("el color en el plano: el de la observación por su estado; el del cambio, violeta, verde o gris", () => {
  assert.equal(colorDeLaMarca(porId(4), R2), COLOR_DEL_ESTADO.abierta);
  assert.equal(colorDeLaMarca(porId(1), R1), COLOR_DEL_ESTADO.en_proceso, "en la cerrada, el de ese día");
  assert.equal(colorDeLaMarca(porId(22), R2), "#7C3AED");
  assert.equal(colorDeLaMarca(porId(25), R2), "#6B7280");
  assert.equal(colorDeLaMarca(porId(21), R1), "#15803D");
});

test("el número de cada observación no cambia de una revisión a otra, ni cuando se anula otra; los cambios no toman número de observación", () => {
  const n = numerosDeObservaciones(MARCAS);
  assert.deepEqual([n[100], n[101], n[102], n[103], n[105], n[104]], [1, 2, 3, 4, 5, 6]);
  assert.equal(Object.keys(n).length, 6, "los dibujos de los cambios no cuentan");
  // La 7 de la revisión 1 es la 7 de la revisión 3: copiar una marca no la renumera.
  assert.deepEqual(numerosDeObservaciones([...MARCAS, marca(10, 2, 1, ABIERTA, { created_at: "2026-12-30T10:00:00Z" })])[100], 1);
});

test("cada observación lleva un solo número en la hoja, en su pin; cada cambio, su M en su primer dibujo", () => {
  const enLa2 = insigniasDe(marcasQueSeVen(MARCAS, { ronda: R2 }));
  assert.deepEqual(enLa2.map(i => [i.clave, i.marca.id]), [["o100", 4], ["o103", 5], ["o105", 7], ["c301", 22], ["c303", 25]]);
  assert.deepEqual(enLa2.filter(i => i.cambio_id != null).map(i => i.observacion_id), [null, null]);
  const nubeYDespuesPin = [marca(10, 2, 1, ABIERTA, { tipo: "nube", x: 0.1, y: 0.1 }), marca(11, 2, 1, ABIERTA, { x: 0.5, y: 0.5 })];
  assert.deepEqual(insigniasDe(nubeYDespuesPin).map(i => [i.marca.id, i.x]), [[11, 0.5]]);
  assert.equal(pendientesEn(MARCAS, R2), 3);
  assert.equal(observacionesEn(MARCAS, R2), 3);
  assert.equal(cambiosPendientesEn(MARCAS, R2), 1, "un cambio, aunque tenga dos dibujos");
  assert.equal(cambiosEn(MARCAS, R2), 2);
});

test("la lista del plano: lo mismo que se ve en él, en todas sus hojas, con el mismo número y el lugar adonde lleva", () => {
  const numeros = numerosDeObservaciones(MARCAS);
  const l = listaDeLaRevision(MARCAS, { ronda: R2, numeros });
  assert.deepEqual(l.observaciones.map(o => [o.numero, o.id, o.estado, o.hoja, o.x, o.y]), [[1, 100, "abierta", 1, 0.4, 0.5], [4, 103, "resuelta", 1, 0.4, 0.5], [5, 105, "en_proceso", 2, 0.4, 0.5]]);
  assert.deepEqual(l.cambios.map(c => [c.numero, c.id, c.estado, c.hoja, c.x, c.y]), [[1, 301, "pendiente", 1, 0.2, 0.3], [3, 303, "descartado", 2, 0.7, 0.1]]);
  assert.equal(l.cambios[0].cambio.texto, "Mover la puerta 30 cm");
  assert.deepEqual(listaDeLaRevision(MARCAS, { ronda: R2, soloPendientes: true, numeros }).cambios.map(c => c.numero), [1], "con «Pendientes», lo mismo que el plano");
  assert.deepEqual(listaDeLaRevision(MARCAS, { ronda: R1, numeros }).cambios.map(c => [c.numero, c.estado]), [[2, "incorporado"]], "una cerrada, como estaba ese día");
  assert.deepEqual(listaDeLaRevision([], { ronda: R2 }), { observaciones: [], cambios: [] });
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

test("en la lista de planos, cada documento dice su revisión abierta, cuántas observaciones siguen pendientes y cuántos cambios", () => {
  const rondas = [{ id: 1, documento_id: 7, numero: 1, cerrada_at: null }, { id: 2, documento_id: 8, numero: 3, cerrada_at: null }, { id: 3, documento_id: 9, numero: 2, cerrada_at: "x" }];
  const filas = [
    { ronda_id: 1, observacion_id: 100, observacion: { estado: "abierta" } },
    { ronda_id: 1, observacion_id: 100, observacion: { estado: "abierta" } },
    { ronda_id: 1, observacion_id: 101, observacion: { estado: "verificada" } },
    { ronda_id: 1, observacion_id: 102, borrada_at: "x", observacion: { estado: "abierta" } },
    { ronda_id: 2, observacion_id: 103, observacion: { estado: "resuelta" } },
    { ronda_id: 1, observacion_id: null, cambio_id: 301, cambio: { estado: "pendiente" } },
    { ronda_id: 1, observacion_id: null, cambio_id: 301, cambio: { estado: "pendiente" } },
    { ronda_id: 1, observacion_id: null, cambio_id: 302, cambio: { estado: "descartado" } },
    { ronda_id: 2, observacion_id: null, cambio_id: 303, borrada_at: "x", cambio: { estado: "pendiente" } },
  ];
  assert.deepEqual(resumenPorDocumento(rondas, filas), { 7: { ronda: rondas[0], pendientes: 1, cambios: 1 }, 8: { ronda: rondas[1], pendientes: 1, cambios: 0 } });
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

test("un cambio al plano lo corrige, le dibuja o lo descarta quien lo pidió o quien edita; lo incorporado no se toca", () => {
  const puede = (cambio, o) => Object.entries(accionesDelCambio(cambio, o)).filter(([, v]) => v).map(([k]) => k);
  assert.deepEqual(puede(M1, { quienId: 5, abierta: true }), ["corregir", "dibujar", "descartar"], "quien lo pidió");
  assert.deepEqual(puede(M1, { quienId: 6, abierta: true }), [], "otro que solo entra, lo mira");
  assert.deepEqual(puede(M1, { editable: true, quienId: 6, abierta: true }), ["corregir", "dibujar", "descartar"]);
  assert.deepEqual(puede(M3, { editable: true, abierta: true, conDibujoAca: true }), ["volver"], "el descartado vuelve a pendiente");
  assert.deepEqual(puede(M3, { editable: true, abierta: true, conDibujoAca: false }), [], "si su dibujo ya no pasó a esta revisión, no vuelve");
  assert.deepEqual(puede(M2, { editable: true, abierta: true, conDibujoAca: true }), [], "lo incorporado lo dice la versión nueva");
  assert.deepEqual(puede(M1, { editable: true, abierta: false }), [], "en una revisión cerrada no se toca");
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

// ── La base (513) ──

const LA_513 = "../supabase/migrations/513_cambios_al_plano.sql";

test("la 513 no toca las tablas de ADMIN, no borra nada y no abre nada a quien no entra", () => {
  const sql = leer(LA_513).replace(/--.*$/gm, "");
  assert.doesNotMatch(sql, /alter table public\.(obra_observaciones|observacion_fotos)\b/, "las tablas de ADMIN no se tocan");
  assert.doesNotMatch(sql, /\bfor (delete|all)\b/, "ninguna regla deja borrar");
  assert.doesNotMatch(sql, /security definer/i, "las funciones corren con las reglas de quien las usa");
  assert.doesNotMatch(sql, /\bto (anon|public)\b(?!\.)/);
  assert.doesNotMatch(sql, /grant [^;]*\bdelete\b[^;]* to authenticated/, "un cambio no se borra: se descarta, con su motivo");
  assert.match(sql, /revoke all on function public\.documento_nueva_ronda\(bigint, date, bigint, text, bigint\[\]\) from public, anon/);
  assert.match(sql, /drop function if exists public\.documento_nueva_ronda\(bigint, date, bigint, text\);/, "no quedan dos funciones con el mismo nombre");
  assert.match(sql, /organizacion_id\s+bigint not null default public\.organizacion_actual\(\)/, "la tabla nueva del CDE nace con organizacion_id");
});

test("la 513: en el plano, el pin es de una observación y el dibujo de un cambio; en una foto, el dibujo es de su observación", () => {
  const sql = leer(LA_513).replace(/--.*$/gm, "").replace(/\s+/g, " ");
  assert.match(sql, /when foto_id is not null then observacion_id is not null and cambio_id is null and tipo <> 'pin' when tipo = 'pin' then observacion_id is not null and cambio_id is null else cambio_id is not null and observacion_id is null end/);
  assert.match(sql, /when 'incorporado' then incorporado_en is not null when 'descartado' then incorporado_en is null and length\(btrim\(coalesce\(motivo, ''\)\)\) > 0/,
    "incorporado dice en qué versión; descartado, por qué");
  assert.match(sql, /raise exception 'Ese cambio no es de ese documento, o ya no está pendiente\.'/, "no se le dibuja a un cambio cerrado ni a uno de otro plano");
  assert.match(sql, /raise exception 'Un cambio no se pasa a otro documento ni cambia de número\.'/);
  assert.match(sql, /pg_advisory_xact_lock\(hashtext\('documento_cambios'\), new\.documento_id::integer\)/, "dos personas a la vez no sacan el mismo número");
});

test("la 513: al empezar la revisión sobre una versión nueva, lo que trae queda incorporado y no pasa; lo pendiente sí", () => {
  const sql = leer(LA_513).replace(/--.*$/gm, "").replace(/\s+/g, " ");
  const cuerpo = sql.slice(sql.indexOf("create or replace function public.documento_nueva_ronda"));
  const incorpora = cuerpo.indexOf("set estado = 'incorporado', incorporado_en = vigente");
  const guarda = cuerpo.indexOf("set estado_al_cerrar = c.estado"), cierra = cuerpo.indexOf("set cerrada_at = now() where id = vieja.id");
  assert.ok(incorpora > 0 && guarda > incorpora && cierra > guarda, "primero se incorpora, después se guarda cómo quedó y recién ahí se cierra");
  assert.match(cuerpo, /if vieja\.id is null or vieja\.revision_id = vigente then raise exception 'Solo una versión nueva del plano incorpora cambios\.'/);
  assert.match(cuerpo, /m\.borrada_at is null and \(o\.estado in \('abierta', 'en_proceso', 'resuelta'\) or c\.estado = 'pendiente'\)/, "pasa solo lo pendiente");
});

test("los cambios al plano no salen a ningún lado: ni a la lista de Observaciones de obra ni al enlace del cliente", () => {
  const archivos = dir => readdirSync(new URL(dir, import.meta.url), { recursive: true }).filter(f => /\.(js|jsx|mjs)$/.test(f)).map(f => `${dir}${f}`);
  const fuera = [...archivos("../api/"), ...archivos("../src/")].filter(f => !f.includes("/observaciones/planos/"))
    .filter(f => /documento_cambios/.test(leer(f)));
  assert.deepEqual(fuera, [], "solo los lee el plano");
  const datos = leer("../src/modules/observaciones/planos/datosDePlanos.js");
  assert.match(datos, /estado: "descartado", motivo: "No se pudo guardar el dibujo\."/, "si el dibujo no se guarda, el cambio no se borra: queda descartado");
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
  // En cada observación, dónde está en el plano: con el CDE; y en «Punch list», también quien tiene solo el punch list.
  assert.match(modulo, /\{\(conPlanos \|\| enPunchList\) && \(\s*<Suspense fallback=\{null\}>\s*<EnElPlano /);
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
  assert.match(visor, /if \(tipo === "pen" && dedoDibuja\) \{ setDedoDibuja\(false\); guardarDedo\(false\); \}/, "al ver un lápiz, el dedo pasa a mover");
});

// ══ Lo que pidió al probarlo (10/12/2026, migración 514) ══

// ── La línea recta y el cuadro de texto ──

// Para que las cuentas no dependan de una pantalla: cada letra mide 10.
const DIEZ_POR_LETRA = t => String(t ?? "").length * 10;

test("la línea recta y el cuadro de texto se guardan con sus dos puntas; la línea se dibuja y el cuadro se escribe", () => {
  assert.deepEqual(trazoParaGuardar("linea", [{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.15 }, { x: 0.3, y: 0.2 }]), [[0.1, 0.1], [0.3, 0.2]], "recta: de donde se apoyó a donde se soltó");
  assert.equal(trazoParaGuardar("linea", [{ x: 0.1, y: 0.1 }, { x: 0.101, y: 0.1 }]), null, "un toque no es una línea");
  assert.deepEqual(trazoParaGuardar("cuadro", [{ x: 0.5, y: 0.5 }, { x: 0.7, y: 0.6 }]), [[0.5, 0.5], [0.7, 0.6]]);
  assert.deepEqual(anclaDe("linea", [[0.3, 0.2], [0.1, 0.1]]), { x: 0.3, y: 0.2 }, "el número, donde empieza");
  assert.deepEqual(anclaDe("cuadro", [[0.7, 0.6], [0.5, 0.5]]), { x: 0.5, y: 0.5 }, "el número, arriba a la izquierda");
  assert.equal(caminoDeLinea([0, 0], [0.1, 0.05], 1000), "M0,0 L100,50");
  assert.equal(caminoDe({ tipo: "linea", trazo: [[0, 0], [0.1, 0.05]] }, 1000), "M0,0 L100,50");
  assert.equal(caminoDeLinea([0.1, 0.1], [0.1, 0.1], 1000), "");
  assert.equal(caminoDe({ tipo: "cuadro", trazo: [[0.1, 0.1], [0.3, 0.2]], texto: "Ojo" }, 1000), "", "el cuadro de texto se escribe, no es un camino");
});

test("lo escrito en un cuadro se parte en renglones que entran en su ancho: por palabras, y una palabra larga por letras", () => {
  assert.deepEqual(renglonesDe("Mover la puerta 30 cm", 100, DIEZ_POR_LETRA), ["Mover la", "puerta 30", "cm"]);
  assert.deepEqual(renglonesDe("uno\n\ndos", 100, DIEZ_POR_LETRA), ["uno", "", "dos"], "un Enter es un renglón; dos, un renglón en blanco");
  assert.deepEqual(renglonesDe("abcdefghijklmnopqrstuvwxy", 100, DIEZ_POR_LETRA), ["abcdefghij", "klmnopqrst", "uvwxy"]);
  assert.deepEqual(renglonesDe("ver abcdefghijklmno", 100, DIEZ_POR_LETRA), ["ver", "abcdefghij", "klmno"]);
  assert.deepEqual(renglonesDe("abc", 5, DIEZ_POR_LETRA), ["a", "b", "c"], "aunque no entre ni una letra, termina");
  assert.deepEqual(renglonesDe("", 100, DIEZ_POR_LETRA), [""]);
  assert.deepEqual(renglonesDe(null, 100, DIEZ_POR_LETRA), [""]);
  assert.deepEqual(renglonesDe("  muchos   espacios  ", 200, DIEZ_POR_LETRA), ["muchos espacios"]);
});

test("el cuadro de texto tiene el ancho que se le dio y crece hacia abajo con lo escrito: nunca queda texto escondido", () => {
  const cuadro = { tipo: "cuadro", trazo: [[0.1, 0.1], [0.3, 0.12]], texto: "Mover la puerta 30 cm" };
  const c = cajaDelCuadro(cuadro, 1000, DIEZ_POR_LETRA);
  assert.deepEqual(c.renglones, ["Mover la puerta 30", "cm"], "200 de ancho menos los márgenes: entran 18 letras");
  assert.deepEqual([c.izq, c.arr, c.ancho, c.alto], [100, 100, 200, 50], "se le dieron 20 de alto; dos renglones piden 50");
  const alto = cajaDelCuadro({ ...cuadro, trazo: [[0.3, 0.4], [0.1, 0.1]] }, 1000, DIEZ_POR_LETRA);
  assert.deepEqual([alto.izq, alto.arr, alto.ancho, alto.alto], [100, 100, 200, 300], "si se lo dibujó más alto, queda así; y da igual de qué esquina se empezó");
  assert.equal(cajaDelCuadro({ tipo: "cuadro", trazo: [[0.1, 0.1], [0.11, 0.3]], texto: "a" }, 1000, DIEZ_POR_LETRA).ancho, 60, "no queda más angosto que 60");
  assert.equal(cajaDelCuadro({ tipo: "cuadro", trazo: [] }, 1000), null);
  // Tocarlo: todo el cuadro que se ve, también lo que creció.
  assert.equal(distanciaA(cuadro, { x: 0.2, y: 0.14 }, 1000, DIEZ_POR_LETRA), 0);
  assert.equal(distanciaA(cuadro, { x: 0.2, y: 0.16 }, 1000, DIEZ_POR_LETRA), 10);
  assert.equal(distanciaALaTinta(cuadro, { x: 0.2, y: 0.14 }, 1000, DIEZ_POR_LETRA), 0, "es macizo: el borrador lo borra tocándolo en cualquier parte");
});

test("tocar un dibujo: primero la tinta; adentro de una nube, la forma más chica", () => {
  const nube = { id: 1, tipo: "nube", trazo: [[0.1, 0.1], [0.5, 0.5]] };
  const flecha = { id: 2, tipo: "flecha", trazo: [[0.2, 0.3], [0.4, 0.3]] };
  const rect = { id: 3, tipo: "rect", trazo: [[0.2, 0.35], [0.3, 0.45]] };
  assert.equal(distanciaALaTinta(nube, { x: 0.3, y: 0.3 }, 1000), 200, "adentro de una nube no hay tinta: la más cercana es su borde");
  assert.equal(distanciaALaTinta(nube, { x: 0.1, y: 0.3 }, 1000), 0);
  assert.equal(distanciaALaTinta(nube, { x: 0.05, y: 0.3 }, 1000), 50);
  assert.equal(distanciaA(nube, { x: 0.3, y: 0.3 }, 1000), 0, "para abrirla, adentro sigue siendo tocarla");
  assert.equal(marcaTocada([nube, flecha], { x: 0.3, y: 0.305 }, 1000, 14), flecha, "la flecha dibujada adentro de la nube se puede tocar");
  assert.equal(marcaTocada([flecha, nube], { x: 0.3, y: 0.305 }, 1000, 14), flecha, "en cualquier orden");
  assert.equal(marcaTocada([nube, flecha], { x: 0.3, y: 0.45 }, 1000, 14), nube, "lejos de toda tinta, pero adentro de la nube");
  assert.equal(marcaTocada([nube, flecha, rect], { x: 0.25, y: 0.4 }, 1000, 14), rect, "adentro de dos, la más chica");
  assert.equal(marcaTocada([nube, flecha, rect], { x: 0.8, y: 0.8 }, 1000, 14), null);
  assert.equal(marcaTocada([{ id: 9, tipo: "general", observacion_id: 1, x: null, y: null }, { id: 8, tipo: "pin", x: 0.3, y: 0.3 }], { x: 0.3, y: 0.3 }, 1000, 14), null, "un pin y una general no son dibujos");
});

// ── La observación general, sin pin ──

const LIMPIEZA = { id: 106, estado: "abierta", titulo: "Falta limpieza" };
const GENERAL = { id: 30, ronda_id: 2, hoja: 1, tipo: "general", x: null, y: null, observacion_id: 106, observacion: LIMPIEZA, created_at: "2026-12-21T10:00:00Z" };
const CON_GENERAL = [...MARCAS, GENERAL];

test("una observación general no está en ninguna hoja: se cuenta y está en la lista, con su número, sin lugar", () => {
  const ids = o => marcasQueSeVen(CON_GENERAL, o).map(m => m.id);
  assert.equal(esGeneral(GENERAL), true);
  assert.equal(esGeneral(porId(4)), false);
  assert.deepEqual(ids({ ronda: R2, hoja: 1 }), [4, 5, 22, 23], "en el plano no se dibuja, en ninguna hoja");
  assert.deepEqual(ids({ ronda: R2, hoja: 2 }), [7, 25]);
  assert.deepEqual(ids({ ronda: R2 }), [4, 5, 7, 22, 23, 25, 30], "en la lista y en las cuentas, sí");
  assert.equal(pendientesEn(CON_GENERAL, R2), 4);
  assert.equal(observacionesEn(CON_GENERAL, R2), 4);
  const numeros = numerosDeObservaciones(CON_GENERAL);
  assert.equal(numeros[106], 7, "lleva número como las demás, en el orden en que se anotó");
  const suya = insigniasDe(marcasQueSeVen(CON_GENERAL, { ronda: R2 })).find(i => i.observacion_id === 106);
  assert.deepEqual([suya.x, suya.y], [null, null], "sin lugar: no un 0, que sería la esquina de la hoja");
  const fila = listaDeLaRevision(CON_GENERAL, { ronda: R2, numeros }).observaciones.at(-1);
  assert.deepEqual([fila.numero, fila.id, fila.estado, fila.general, fila.hoja, fila.x, fila.y], [7, 106, "abierta", true, null, null, null]);
  assert.equal(listaDeLaRevision(CON_GENERAL, { ronda: R2, numeros }).observaciones[0].general, false);
  assert.deepEqual(resumenPorDocumento([R2], [GENERAL])[7], { ronda: R2, pendientes: 1, cambios: 0 }, "cuenta en la lista de planos del proyecto");
  assert.equal(ubicacionGeneral("RBG-ARQ-101", "B"), "Del plano RBG-ARQ-101 rev B · general");
  // Verificada, deja de estar pendiente como cualquier otra.
  const lista = [{ ...GENERAL, observacion: { ...LIMPIEZA, estado: "verificada" } }];
  assert.equal(pendientesEn(lista, R2), 0);
  assert.equal(observacionesEn(lista, R2), 1);
});

// ── Editar lo dibujado ──

const RECT = { clave: "r", tipo: "rect", trazo: [[0.1, 0.2], [0.3, 0.4]], color: "#DC2626" };
const LINEA = { clave: "l", tipo: "linea", trazo: [[0.1, 0.1], [0.3, 0.2]], color: "#2563EB" };

test("una forma se agarra de sus puntas o de sus esquinas; el trazo a mano, de las de su marco; el texto solo se mueve", () => {
  assert.deepEqual(manijasDe(LINEA, 1000), [{ id: "a", x: 0.1, y: 0.1 }, { id: "b", x: 0.3, y: 0.2 }]);
  assert.deepEqual(manijasDe({ tipo: "flecha", trazo: [[0.5, 0.5], [0.7, 0.5]] }, 1000).map(m => m.id), ["a", "b"]);
  assert.deepEqual(manijasDe({ ...RECT, trazo: [[0.3, 0.4], [0.1, 0.2]] }, 1000),
    [{ id: "no", x: 0.1, y: 0.2 }, { id: "ne", x: 0.3, y: 0.2 }, { id: "se", x: 0.3, y: 0.4 }, { id: "so", x: 0.1, y: 0.4 }], "las mismas esquinas, se haya dibujado desde donde sea");
  assert.equal(manijasDe({ tipo: "nube", trazo: [[0.1, 0.2], [0.3, 0.4]] }, 1000).length, 4);
  assert.deepEqual(manijasDe({ tipo: "lapiz", trazo: [[0.2, 0.3], [0.1, 0.1], [0.4, 0.2]] }, 1000),
    [{ id: "no", x: 0.1, y: 0.1 }, { id: "ne", x: 0.4, y: 0.1 }, { id: "se", x: 0.4, y: 0.3 }, { id: "so", x: 0.1, y: 0.3 }], "las esquinas del marco que rodea al trazo");
  assert.deepEqual(manijasDe({ tipo: "lapiz", trazo: [[0.5, 0.5], [0.5001, 0.5001]] }, 1000), [], "un punto no tiene de dónde estirarse");
  assert.deepEqual(manijasDe({ tipo: "texto", trazo: [[0.5, 0.5]], texto: "Ojo" }, 1000), [], "el tamaño del texto es el de su letra");
  assert.equal(manijaTocada(RECT, { x: 0.305, y: 0.395 }, 1000, 16), "se");
  assert.equal(manijaTocada(RECT, { x: 0.2, y: 0.3 }, 1000, 16), null, "en el medio no hay manija");
  assert.equal(manijaTocada(LINEA, { x: 0.1, y: 0.11 }, 1000, 16), "a");
  // En una foto parada la hoja es más alta: la misma diferencia en «y» está más lejos.
  assert.equal(manijaTocada(RECT, { x: 0.3, y: 0.41 }, 2000, 16), null);
});

test("mover una forma: entera, sin deformarse, y sin salirse de la hoja", () => {
  const m = moverForma(RECT, 0.05, -0.05);
  assert.deepEqual(m.trazo, [[0.15, 0.15], [0.35, 0.35]]);
  assert.deepEqual([m.x, m.y], [0.15, 0.15], "su número se mueve con ella");
  assert.equal(m.color, "#DC2626");
  assert.deepEqual(moverForma(RECT, 0.9, 0).trazo, [[0.8, 0.2], [1, 0.4]], "se frena en el borde, del mismo tamaño");
  assert.deepEqual(moverForma(RECT, -0.5, -0.5).trazo, [[0, 0], [0.2, 0.2]]);
  assert.equal(moverForma(RECT, 0, 0), RECT, "sin moverse, es la misma");
  assert.deepEqual(moverForma({ tipo: "texto", trazo: [[0.5, 0.5]], texto: "Ojo" }, 0.1, 0.2).trazo, [[0.6, 0.7]]);
  const lapiz = moverForma({ tipo: "lapiz", trazo: [[0.1, 0.1], [0.2, 0.3], [0.15, 0.4]] }, 0.1, 0.1);
  assert.deepEqual(lapiz.trazo, [[0.2, 0.2], [0.3, 0.4], [0.25, 0.5]]);
});

test("estirar una forma: la punta o la esquina va adonde se la lleva, y la opuesta se queda", () => {
  assert.deepEqual(estirarForma(LINEA, "b", { x: 0.5, y: 0.5 }, 1000).trazo, [[0.1, 0.1], [0.5, 0.5]]);
  const desdeLaCola = estirarForma(LINEA, "a", { x: 0, y: 0 }, 1000);
  assert.deepEqual(desdeLaCola.trazo, [[0, 0], [0.3, 0.2]]);
  assert.deepEqual([desdeLaCola.x, desdeLaCola.y], [0, 0]);
  assert.deepEqual(estirarForma(RECT, "se", { x: 0.5, y: 0.6 }, 1000).trazo, [[0.1, 0.2], [0.5, 0.6]]);
  const desdeArriba = estirarForma(RECT, "no", { x: 0.05, y: 0.1 }, 1000);
  assert.deepEqual(desdeArriba.trazo, [[0.3, 0.4], [0.05, 0.1]]);
  assert.deepEqual([desdeArriba.x, desdeArriba.y], [0.05, 0.1], "el número sigue arriba a la izquierda");
  assert.deepEqual(estirarForma(RECT, "se", { x: 0, y: 0 }, 1000).trazo, [[0.1, 0.2], [0, 0]], "se puede dar vuelta");
  assert.deepEqual(estirarForma(RECT, "se", { x: 1.4, y: -0.2 }, 1000).trazo, [[0.1, 0.2], [1, 0]], "no se sale de la hoja");
  assert.equal(estirarForma(RECT, "se", { x: 0.101, y: 0.3 }, 1000), RECT, "si quedaría un pelo, no cambia");
  assert.equal(estirarForma(LINEA, "b", { x: 0.1005, y: 0.1 }, 1000), LINEA);
  const aMano = { tipo: "lapiz", trazo: [[0, 0], [0.1, 0.1]] };
  assert.equal(estirarForma(aMano, "a", { x: 0.5, y: 0.5 }, 1000), aMano, "el lápiz no tiene puntas: se estira de las esquinas de su marco");
  // El cuadro de texto se agarra de las esquinas que se ven: si creció con lo escrito, desde ahí.
  const cuadro = { tipo: "cuadro", trazo: [[0.1, 0.1], [0.3, 0.12]], texto: "Mover la puerta 30 cm" };
  assert.deepEqual(manijasDe(cuadro, 1000, DIEZ_POR_LETRA).find(m => m.id === "se"), { id: "se", x: 0.3, y: 0.15 });
  assert.deepEqual(estirarForma(cuadro, "no", { x: 0.05, y: 0.05 }, 1000, DIEZ_POR_LETRA).trazo, [[0.3, 0.15], [0.05, 0.05]]);
});

test("un toque con el cuadro de texto da un cuadro cómodo, adentro de la hoja", () => {
  assert.deepEqual(cuadroPorDefecto({ x: 0.5, y: 0.5 }, 1000), [[0.5, 0.5], [0.74, 0.56]]);
  assert.deepEqual(cuadroPorDefecto({ x: 0.95, y: 0.99 }, 1000), [[0.76, 0.94], [1, 1]]);
  assert.deepEqual(cuadroPorDefecto({ x: 0.5, y: 0.5 }, 2000), [[0.5, 0.5], [0.74, 0.53]], "en una hoja parada mide lo mismo en la pantalla");
});

test("el borrador le borra al lápiz solo lo que toca, justo en su borde", () => {
  const raya = [[0, 0.5], [0.1, 0.5], [0.2, 0.5], [0.3, 0.5]];
  assert.deepEqual(cortarLapiz(raya, { x: 0.15, y: 0.5 }, 1000, 20), [[[0, 0.5], [0.1, 0.5], [0.13, 0.5]], [[0.17, 0.5], [0.2, 0.5], [0.3, 0.5]]]);
  assert.equal(cortarLapiz(raya, { x: 0.15, y: 0.6 }, 1000, 20), null, "si no lo toca, queda igual");
  assert.deepEqual(cortarLapiz(raya, { x: 0, y: 0.5 }, 1000, 20), [[[0.02, 0.5], [0.1, 0.5], [0.2, 0.5], [0.3, 0.5]]], "borrar una punta lo acorta");
  assert.deepEqual(cortarLapiz(raya, { x: 0.1, y: 0.5 }, 1000, 20), [[[0, 0.5], [0.08, 0.5]], [[0.12, 0.5], [0.2, 0.5], [0.3, 0.5]]], "aunque caiga justo sobre un punto");
  assert.deepEqual(cortarLapiz([[0.1, 0.5], [0.11, 0.5]], { x: 0.105, y: 0.5 }, 1000, 20), [], "uno corto se borra entero");
  assert.deepEqual(cortarLapiz([[0, 0.5], [0.022, 0.5]], { x: 0, y: 0.5 }, 1000, 20), [], "no deja motas");
  // En una hoja parada, el borrador sigue siendo redondo: 20 hacia abajo son 20.
  assert.equal(cortarLapiz(raya, { x: 0.15, y: 0.515 }, 2000, 20), null);
  assert.equal(cortarLapiz([], { x: 0, y: 0 }, 1000, 20), null);
});

test("el borrador saca entera la forma que toca; adentro de una nube no hay nada que borrar", () => {
  const nube = { clave: "n", tipo: "nube", trazo: [[0.1, 0.1], [0.5, 0.5]] };
  const flecha = { clave: "f", tipo: "flecha", trazo: [[0.2, 0.3], [0.4, 0.3]] };
  const lapiz = { clave: "p", id: 77, tipo: "lapiz", trazo: [[0.6, 0.8], [0.7, 0.8], [0.8, 0.8]], color: "#111827" };
  const texto = { clave: "t", tipo: "texto", trazo: [[0.6, 0.2]], texto: "Ojo" };
  const formas = [nube, flecha, lapiz, texto];
  assert.equal(pasarLaGoma(formas, { x: 0.3, y: 0.45 }, 1000, 13), formas, "adentro de la nube y lejos de todo: no cambia nada (el mismo arreglo)");
  assert.deepEqual(pasarLaGoma(formas, { x: 0.3, y: 0.305 }, 1000, 13).map(f => f.clave), ["n", "p", "t"], "la flecha se va; la nube que la rodea, no");
  assert.deepEqual(pasarLaGoma(formas, { x: 0.1, y: 0.3 }, 1000, 13).map(f => f.clave), ["f", "p", "t"], "por el borde de la nube, se va la nube");
  assert.deepEqual(pasarLaGoma(formas, { x: 0.61, y: 0.195 }, 1000, 13).map(f => f.clave), ["n", "f", "p"], "el texto, tocándolo");
  const cortado = pasarLaGoma(formas, { x: 0.7, y: 0.8 }, 1000, 20);
  assert.deepEqual(cortado.map(f => f.tipo), ["nube", "flecha", "lapiz", "lapiz", "texto"]);
  const [uno, otro] = cortado.filter(f => f.tipo === "lapiz");
  assert.deepEqual([uno.clave, uno.id, uno.trazo], ["p", 77, [[0.6, 0.8], [0.68, 0.8]]], "el primer pedazo sigue siendo el dibujo guardado");
  assert.deepEqual([otro.id, otro.trazo, otro.color], [undefined, [[0.72, 0.8], [0.8, 0.8]], "#111827"], "el otro es un dibujo nuevo, del mismo color");
  assert.notEqual(otro.clave, "p");
  assert.deepEqual([otro.x, otro.y], [0.72, 0.8]);
  assert.deepEqual(pasarLaGoma([lapiz], { x: 0.7, y: 0.8 }, 1000, 150), [], "con un borrador más grande que el trazo, no queda nada");
  assert.equal(pasarLaGoma(formas, null, 1000, 13), formas);
});

test("al terminar se guarda solo lo que cambió: lo nuevo, lo que se movió o cambió, y lo que se borró", () => {
  const guardadas = [
    { id: 1, tipo: "nube", trazo: [[0.1, 0.1], [0.3, 0.3]], color: "#DC2626", texto: null, x: 0.1, y: 0.1 },
    { id: 2, tipo: "flecha", trazo: [[0.5, 0.5], [0.7, 0.5]], color: "#DC2626", texto: null, x: 0.5, y: 0.5 },
    { id: 3, tipo: "texto", trazo: [[0.8, 0.8]], color: null, texto: "Ojo", x: 0.8, y: 0.8 },
    { id: 4, tipo: "lapiz", trazo: [[0, 0.5], [0.1, 0.5], [0.2, 0.5], [0.3, 0.5]], color: "#111827", texto: null, x: 0, y: 0.5 },
  ];
  const antes = guardadas.map(formaDe);
  assert.deepEqual(antes[0], { clave: "g1", id: 1, tipo: "nube", trazo: [[0.1, 0.1], [0.3, 0.3]], color: "#DC2626", texto: null, x: 0.1, y: 0.1 });
  assert.deepEqual(cambiosDelDibujo(antes, antes), { nuevas: [], cambiadas: [], borradas: [] });
  assert.equal(hayCambios(antes, antes), false);
  assert.equal(hayCambios([], []), false);

  const movida = moverForma(antes[1], 0.1, 0.1);
  const otroColor = { ...antes[0], color: "#2563EB" };
  const nueva = { clave: "n1", tipo: "linea", trazo: [[0.1, 0.9], [0.4, 0.9]], color: "#16A34A", x: 0.1, y: 0.9 };
  const c = cambiosDelDibujo(antes, [otroColor, movida, antes[3], nueva]);
  assert.deepEqual(c.nuevas, [nueva]);
  assert.deepEqual(c.cambiadas.map(f => [f.id, f.color, f.trazo[0]]), [[1, "#2563EB", [0.1, 0.1]], [2, "#DC2626", [0.6, 0.6]]]);
  assert.deepEqual(c.borradas.map(f => f.id), [3], "el texto ya no está: se borró");
  assert.equal(hayCambios(antes, [otroColor, movida, antes[3], nueva]), true);
  assert.deepEqual(cambiosDelDibujo(antes, [antes[0], antes[1], { ...antes[2], texto: "Ojo acá" }, antes[3]]).cambiadas.map(f => f.id), [3], "cambiarle lo escrito es cambiarla");

  // El borrador partió el lápiz guardado: su primer pedazo es el mismo dibujo, corregido; el otro, uno nuevo.
  const conGoma = cambiosDelDibujo(antes, pasarLaGoma(antes, { x: 0.15, y: 0.5 }, 1000, 20));
  assert.deepEqual(conGoma.cambiadas.map(f => [f.id, f.trazo.length]), [[4, 3]]);
  assert.deepEqual(conGoma.nuevas.map(f => [f.id, f.trazo[0]]), [[undefined, [0.17, 0.5]]]);
  assert.deepEqual(conGoma.borradas, []);
  // Y sin nada al empezar, todo es nuevo.
  assert.deepEqual(cambiosDelDibujo([], [nueva]), { nuevas: [nueva], cambiadas: [], borradas: [] });
});

// ── Exportar y mandar ──

test("al PDF van las hojas que tienen algo marcado; si no hay ninguna, la primera", () => {
  assert.deepEqual(hojasParaExportar(marcasQueSeVen(CON_GENERAL, { ronda: R2 }), 3), [1, 2]);
  assert.deepEqual(hojasParaExportar(marcasQueSeVen(CON_GENERAL, { ronda: R2, soloPendientes: true }), 3), [1, 2]);
  assert.deepEqual(hojasParaExportar([{ hoja: 3, tipo: "pin" }, { hoja: 9, tipo: "nube" }, { hoja: 1, tipo: "general" }], 3), [3], "una hoja que el plano no tiene no sale; la general no es de ninguna");
  assert.deepEqual(hojasParaExportar([GENERAL], 3), [1], "solo generales: la primera, para que se vea de qué plano se habla");
  assert.deepEqual(hojasParaExportar([], 1), [1]);
});

test("la lista del PDF dice lo mismo que la del plano: número, qué, estado, quién y dónde", () => {
  const numeros = numerosDeObservaciones(CON_GENERAL);
  const conTitulos = CON_GENERAL.map(m => (m.id === 4 ? { ...m, observacion: { ...m.observacion, titulo: "Fisura en la losa", detalle: "Junto al eje B", fecha_limite: "2026-12-24", responsable_externo: "Hormigones SA" } } : m));
  const lista = listaDeLaRevision(conTitulos, { ronda: R2, numeros });
  const obs = filasDeObservaciones(lista, { responsables: { 100: [{ nombre: "Luis" }, { nombre: "Ana" }] }, hojas: 2 });
  assert.deepEqual(obs[0], { numero: "1", que: "Fisura en la losa", detalle: "Junto al eje B", estado: "Abierta", quien: "Luis, Ana, Hormigones SA", limite: "24/12/2026", donde: "Hoja 1", color: COLOR_DEL_ESTADO.abierta });
  assert.deepEqual([obs.at(-1).numero, obs.at(-1).que, obs.at(-1).donde, obs.at(-1).quien], ["7", "Falta limpieza", "General", ""]);
  assert.equal(filasDeObservaciones(lista, { hojas: 1 })[0].donde, "En el plano", "con una sola hoja no hace falta decir cuál");
  const cambios = filasDeCambios(lista, { revisiones: [{ id: 21, revision: "C" }], hojas: 2 });
  assert.deepEqual(cambios.map(c => [c.numero, c.que, c.estado, c.donde]), [["M1", "Mover la puerta 30 cm", "Pendiente", "Hoja 1"], ["M3", "Cambiar el sello", "Descartado: El plano ya lo tenía", "Hoja 2"]]);
  assert.equal(cambios[0].color, "#7C3AED");
  const cerrada = filasDeCambios(listaDeLaRevision(MARCAS, { ronda: R1, numeros }), { revisiones: [{ id: 21, revision: "C" }], hojas: 2 });
  assert.deepEqual(cerrada.map(c => [c.numero, c.estado]), [["M2", "Incorporado en la rev. C"]]);
  assert.deepEqual(filasDeObservaciones(null), []);
  assert.deepEqual(filasDeCambios({ observaciones: [], cambios: [] }), []);
});

test("el archivo y el mensaje que acompaña: con nombre que cualquier aparato acepta, y la lista en texto", () => {
  assert.equal(nombreDelPdf({ codigo: "RBG-ARQ-101", revision: "B", hoy: "2026-12-10" }), "RBG-ARQ-101 rev B - observaciones - 2026-12-10.pdf");
  assert.equal(nombreDelPdf({ codigo: "Diseño/Ñandú: 3", revision: "Á", hoy: "2026-12-10" }), "Diseno-Nandu- 3 rev A - observaciones - 2026-12-10.pdf");
  assert.match(nombreDelPdf({}), /^plano rev - - observaciones - \d{4}-\d{2}-\d{2}\.pdf$/);
  const observaciones = [{ numero: "1", que: "Fisura en la losa", estado: "Abierta", quien: "Luis", donde: "Hoja 2" }, { numero: "7", que: "Falta limpieza", estado: "En proceso", quien: "", donde: "General" }];
  const cambios = [{ numero: "M1", que: "Mover la puerta 30 cm", estado: "Pendiente", quien: "Ana" }];
  const base = { proyecto: "RES Banderas", documento: { codigo: "RBG-ARQ-101", titulo: "Planta baja" }, revision: "B", ronda: R2 };
  assert.equal(resumenParaMandar({ ...base, observaciones, cambios }), [
    "Plano RBG-ARQ-101 · rev. B — Planta baja",
    "Proyecto: RES Banderas",
    "Revisión 2 · 20/12/2026",
    "",
    "OBSERVACIONES DE OBRA (2)",
    "1. Fisura en la losa — Abierta — Luis — hoja 2",
    "7. Falta limpieza — En proceso — general",
    "",
    "CAMBIOS AL PLANO (1)",
    "M1. Mover la puerta 30 cm — Pendiente — lo cambia Ana",
  ].join("\n"));
  assert.match(resumenParaMandar({ ...base, soloPendientes: true }), /Revisión 2 · 20\/12\/2026 · solo lo pendiente\n\nNada pendiente\.$/);
  assert.match(resumenParaMandar({ ...base }), /\n\nSin observaciones ni cambios\.$/);
  const muchas = Array.from({ length: 80 }, (_, i) => ({ numero: String(i + 1), que: "Una observación con su texto bastante largo", estado: "Abierta", quien: "Luis", donde: "Hoja 1" }));
  const largo = resumenParaMandar({ ...base, observaciones: muchas });
  assert.ok(largo.length <= 1400 + 25, "entra en un enlace");
  assert.ok(largo.endsWith("\n… (sigue en el PDF)"));
  assert.match(largo.split("\n").at(-2), /— hoja 1$/, "se corta en un renglón entero, no por la mitad");
});

// ── La base (514) ──

const LA_514 = "../supabase/migrations/514_observaciones_sin_pin_y_mas_formas.sql";

test("la 514 no toca las tablas de ADMIN, no borra nada y no abre nada a nadie", () => {
  const sql = leer(LA_514).replace(/--.*$/gm, "");
  assert.doesNotMatch(sql, /alter table public\.(?!observacion_marcas\b)/, "solo la tabla de las marcas, que es del CDE");
  assert.doesNotMatch(sql, /\b(drop table|drop column|delete from|truncate|update public\.)/i, "no borra ni cambia ninguna fila");
  assert.doesNotMatch(sql, /\b(grant|create policy|security definer)\b/i, "no abre nada: valen las reglas de la 512");
  assert.doesNotMatch(sql, /create (or replace )?function/i, "no reescribe ninguna función");
  for (const regla of sql.match(/add constraint (\w+)/g)) {
    assert.ok(sql.includes(`drop constraint if exists ${regla.replace("add constraint ", "")};`), `${regla}: se puede correr más de una vez`);
  }
  assert.match(sql, /create unique index if not exists observacion_marcas_una_general/);
});

test("la 514: la general es de una observación y no tiene lugar; todo lo demás, sí", () => {
  const sql = leer(LA_514).replace(/--.*$/gm, "").replace(/\s+/g, " ");
  assert.match(sql, /check \(tipo in \('pin', 'general', 'lapiz', 'linea', 'nube', 'flecha', 'rect', 'texto', 'cuadro'\)\)/);
  for (const h of DIBUJOS) assert.ok(sql.includes(`'${h}'`), `${h}: lo que se dibuja, la base lo acepta`);
  assert.match(sql, /alter column x drop not null; alter table public\.observacion_marcas alter column y drop not null;/);
  assert.match(sql, /case when tipo = 'general' then x is null and y is null else x is not null and y is not null end/, "un pin o un dibujo sin lugar no pasa");
  assert.match(sql, /case when tipo in \('pin', 'general'\) then true when jsonb_typeof\(trazo\) = 'array' then jsonb_array_length\(trazo\) between 1 and 2000 else false end/, "un dibujo sin trazo sigue sin pasar");
  assert.match(sql, /when foto_id is not null then observacion_id is not null and cambio_id is null and tipo not in \('pin', 'general'\) when tipo in \('pin', 'general'\) then observacion_id is not null and cambio_id is null else cambio_id is not null and observacion_id is null end/,
    "la general, como el pin, es de una observación; el dibujo en el plano sigue siendo de un cambio; en una foto no hay pines ni generales");
  assert.match(sql, /on public\.observacion_marcas \(ronda_id, observacion_id\) where tipo = 'general' and borrada_at is null/, "una observación está una sola vez como general en cada revisión");
  assert.match(sql, /check \(texto is null or length\(texto\) <= 2000\)/);
  assert.ok(Math.max(...Object.values(LARGO_DEL_TEXTO)) <= 2000);
  assert.match(sql, /case when tipo in \('texto', 'cuadro'\) then length\(btrim\(coalesce\(texto, ''\)\)\) > 0 else true end/, "un texto vacío no es una marca");
});

// ── Las pantallas ──

test("Observaciones está en el menú de la gestión técnica (CDE), con su permiso de siempre", () => {
  const menu = leer("../src/components/Sidebar.jsx");
  const obra = menu.indexOf('["OBRA", ['), tecnica = menu.indexOf('["GESTIÓN TÉCNICA", ['), suya = menu.indexOf('item("observaciones"');
  assert.ok(obra > 0 && tecnica > obra && suya > tecnica, "va debajo de GESTIÓN TÉCNICA, no de OBRA");
  assert.equal(menu.split('item("observaciones"').length, 2, "una sola vez");
  assert.match(menu, /puede\("observaciones\.ver"\) && item\("observaciones", "Observaciones"/, "la sigue viendo quien ya la veía");
  assert.match(leer("../src/App.jsx"), /puede\("observaciones\.ver"\) && vista === "observaciones"/);
  const permisos = leer("../src/lib/permisos.js");
  assert.equal(permisos.split('id: "observaciones.ver"').length, 2, "el permiso sigue estando, una vez");
  assert.ok(permisos.indexOf('id: "observaciones.ver"') > permisos.indexOf('id: "cde.ver"'), "en la ficha de permisos va con los del CDE");
});

test("la observación general se guarda sin lugar, y lo que no tiene lugar no se convierte en una esquina", () => {
  const datos = leer("../src/modules/observaciones/planos/datosDePlanos.js");
  assert.match(datos, /x: m\.x == null \? null : Number\(m\.x\), y: m\.y == null \? null : Number\(m\.y\)/, "Number(null) es 0: la general aparecería arriba a la izquierda");
  assert.match(datos, /x: esGeneral\(m\) \? null : m\.x, y: esGeneral\(m\) \? null : m\.y/);
  assert.match(datos, /marcas\.every\(esGeneral\) \? ubicacionGeneral\(documento\.codigo, revision\.revision\)/, "su ubicación en palabras dice que es general");
  assert.match(datos, /update\(\{ tipo: "pin", hoja, x, y \}\)/, "ponerle un pin a una general es lo mismo que correr un pin");
  assert.match(datos, /\(marca\.observacion\.ubicacion \|\| ""\) === antes\) await guardarObservacion/, "la ubicación escrita a mano no se pisa");
  const lista = leer("../src/modules/observaciones/planos/ListaDelPlano.jsx");
  assert.match(lista, /Observación general, sin pin/);
  assert.match(lista, /o\.general \? " · sin pin" : enLaHoja\(o\.hoja\)/);
  const visor = leer("../src/modules/observaciones/planos/VisorDePlano.jsx");
  assert.match(visor, /if \(esGeneral\(suya\)\) return;/, "«Ver en el plano» no lleva el plano a ningún lado");
  assert.match(visor, /if \(!general && suHoja != null && x != null && y != null\)/, "tocar su fila tampoco");
});

test("el mark-up se edita: lo que estaba se corrige en su lugar, y un cambio no queda sin dibujo", () => {
  const datos = leer("../src/modules/observaciones/planos/datosDePlanos.js");
  const guardar = datos.slice(datos.indexOf("export async function guardarDibujo"), datos.indexOf("// ── Los cambios al plano"));
  const agrega = guardar.indexOf("agregarMarcas({ observacion, cambio, base, marcas: nuevas, quien })");
  const corrige = guardar.indexOf("for (const f of cambiadas)"), borra = guardar.indexOf("for (const f of borradas)");
  assert.ok(agrega > 0 && corrige > agrega && borra > corrige, "primero lo nuevo, después lo corregido y al final lo borrado");
  assert.match(guardar, /\.update\(\{ trazo: f\.trazo, x: f\.x, y: f\.y, color: f\.color \|\| null, texto: textoDe\(f\), \.\.\.\(llevaLetra\(f\) && f\.letra != null \? \{ letra: letraParaGuardar\(f\) \} : \{\}\) \}\)\.eq\("id", f\.id\)/,
    "la letra se manda solo si a ese texto se le eligió una: lo demás se corrige como siempre");
  assert.match(guardar, /await borrarMarca\(f, quien\)/, "lo borrado no se borra de la base: queda marcado");
  const visor = leer("../src/modules/observaciones/planos/VisorDePlano.jsx");
  assert.doesNotMatch(visor, /window\.prompt/, "el texto se escribe en su ventana, no en un cartel del navegador");
  assert.match(visor, /no puede quedar sin dibujo\. Si ya no va, descartalo\./);
  assert.match(visor, /puedeTocarMarca\(m, \{ editable, quienId: quien\?\.id, abierta: esFoto \? entra : puedeMarcar \}\)/, "se editan solo los dibujos que esta persona puede tocar");
  assert.match(visor, /window\.confirm\("¿Salir sin guardar lo que dibujaste o cambiaste\?"\)/);
  const barra = leer("../src/modules/observaciones/planos/BarraDeDibujo.jsx");
  for (const dice of ["Elegir una forma", "Borrador", "Cambiar el texto", "Borrar la forma", "Deshacer"]) assert.ok(barra.includes(dice), dice);
  // «Editar el dibujo» empieza eligiendo: lo primero que se toca es la forma que se quiere cambiar.
  assert.match(visor, /\{ paraCorregir: !!cambio \}\);/);
  const sesion = leer("../src/modules/observaciones/planos/useDibujo.js");
  assert.match(sesion, /if \(paraCorregir && iniciales\.length\) setHerramienta\(ELEGIR\);/);
  // Los botones de la forma elegida van en un renglón que está siempre: la barra no cambia de alto
  // (y el plano no salta) justo cuando se está tocando una forma.
  assert.match(barra, /className="renglon-de-la-forma"[^>]*minHeight: 30/);
  assert.match(visor, /puntoDentro\(hojaDelTrazo\(trazo\.current\.alApoyar, lienzo\.current\?\.getBoundingClientRect\(\), marco\.current\), e\.clientX, e\.clientY\)/);
});

test("mientras se arrastra: si el plano se desplaza, el trazo lo sigue; si la pantalla se acomoda, no pega un salto", () => {
  const alApoyar = { left: 20, top: 100, width: 1000, height: 500, scrollLeft: 40, scrollTop: 10 };
  // Nada cambió: la hoja está donde estaba.
  assert.deepEqual(hojaDelTrazo(alApoyar, { left: 20, top: 100, width: 1000, height: 500 }, { scrollLeft: 40, scrollTop: 10 }),
    { left: 20, top: 100, width: 1000, height: 500 });
  // La barra creció 38 píxeles y empujó la hoja: para este trazo sigue donde estaba, y el punto no cambia.
  const empujada = hojaDelTrazo(alApoyar, { left: 20, top: 138, width: 1000, height: 500 }, { scrollLeft: 40, scrollTop: 10 });
  assert.deepEqual(empujada, { left: 20, top: 100, width: 1000, height: 500 });
  assert.deepEqual(puntoDentro(empujada, 520, 350), puntoDentro(alApoyar, 520, 350));
  // La mano apoyada desplazó el plano 30 abajo y 12 a la derecha mientras el lápiz dibuja: la hoja se sigue.
  const corrida = hojaDelTrazo(alApoyar, { left: 8, top: 70, width: 1000, height: 500 }, { scrollLeft: 52, scrollTop: 40 });
  assert.deepEqual(corrida, { left: 8, top: 70, width: 1000, height: 500 });
  assert.deepEqual(puntoDentro(corrida, 508, 320), { x: 0.5, y: 0.5 }, "la punta sigue sobre el mismo punto de la hoja");
  // Las dos cosas a la vez: se sigue el desplazamiento y se ignora el empujón.
  assert.deepEqual(hojaDelTrazo(alApoyar, { left: 8, top: 108, width: 1000, height: 500 }, { scrollLeft: 52, scrollTop: 40 }),
    { left: 8, top: 70, width: 1000, height: 500 });
  // Cambió el zoom: vale lo que se ve ahora.
  const conZoom = { left: -300, top: -80, width: 2000, height: 1000 };
  assert.equal(hojaDelTrazo(alApoyar, conZoom, { scrollLeft: 400, scrollTop: 200 }), conZoom);
  // Sin lo de al apoyar, lo de ahora; y sin la hoja a la vista, lo de al apoyar.
  assert.equal(hojaDelTrazo(null, conZoom, null), conZoom);
  assert.deepEqual(hojaDelTrazo(alApoyar, null, null), { left: 60, top: 110, width: 1000, height: 500 });
});

test("mandar el plano: lo manda la persona desde su WhatsApp o su correo; FOREMAN no manda nada ni elige a quién", () => {
  const compartir = leer("../src/modules/observaciones/planos/CompartirPlano.jsx");
  assert.match(compartir, /navigator\.share\(\{ files: \[pdf\.archivo\], title: pdf\.titulo \}\)/);
  assert.match(compartir, /href=\{`https:\/\/wa\.me\/\?text=\$\{texto\}`\}/, "sin número: a quién, lo elige quien lo manda");
  assert.match(compartir, /href=\{`mailto:\?subject=/, "sin dirección");
  for (const f of ["CompartirPlano.jsx", "exportarPlano.js"]) {
    assert.doesNotMatch(leer(`../src/modules/observaciones/planos/${f}`), /fetch\(|\/api\/|supabase/, `${f}: no pasa por el servidor ni lee la base`);
  }
  const exportar = leer("../src/modules/observaciones/planos/exportarPlano.js");
  assert.match(exportar, /Promise\.all\(\[import\("jspdf"\), import\("jspdf-autotable"\)\]\)/, "el PDF pesa: se carga recién cuando se pide");
});

// ── La misma pantalla: el plano con su lista, y lo que no tiene pin, en la lista ──

test("cuáles observaciones se ven solo en la lista de su plano: las que no tienen pin, por su revisión más nueva", () => {
  const m = (id, observacion_id, tipo, extra = {}) => ({ id, observacion_id, ronda_id: 2, documento_id: 7, tipo, borrada_at: null, ...extra });
  const r = observacionesDePlanos([
    m(1, 100, "pin"),
    m(2, 106, "general"),
    // La 107 era general en la revisión 1 y en la 2 se le puso un pin: tiene pin.
    m(3, 107, "general", { ronda_id: 1 }), m(4, 107, "pin"),
    // La 108 tenía pin en la 1… y eso no pasa al revés: una general no nace de un pin; vale la más nueva.
    m(5, 108, "pin", { ronda_id: 1 }), m(6, 108, "general"),
    // Lo borrado, lo dibujado sobre una foto y los dibujos de un cambio no cuentan.
    m(7, 109, "general", { borrada_at: "2026-12-10" }),
    m(8, 110, "lapiz", { documento_id: null, foto_id: 55 }),
    { id: 9, observacion_id: null, cambio_id: 301, ronda_id: 2, documento_id: 7, tipo: "nube", borrada_at: null },
    // La general que pasó a la revisión siguiente sigue siendo una sola observación.
    m(10, 111, "general", { ronda_id: 1 }), m(11, 111, "general"),
  ]);
  assert.deepEqual([...r.sinPin].sort(), [106, 108, 111]);
  assert.deepEqual([...r.conPin].sort(), [100, 107]);
  assert.deepEqual([observacionesDePlanos().sinPin.size, observacionesDePlanos(null).conPin.size], [0, 0]);
  // En la misma revisión, si tiene pin, tiene pin: es lo que muestra el plano.
  assert.deepEqual([...observacionesDePlanos([m(1, 5, "pin"), m(2, 5, "general")]).conPin], [5]);
});

test("en la lista de Observaciones del proyecto no van las que no tienen pin: se ven en la lista de su plano", () => {
  const datos = leer("../src/modules/observaciones/planos/datosDePlanos.js");
  const lee = datos.slice(datos.indexOf("export async function observacionesMarcadasEnPlanos"), datos.indexOf("/** Un documento con sus revisiones y archivos"));
  assert.match(lee, /\.in\("observacion_id", tanda\)\.not\("documento_id", "is", null\)\.is\("borrada_at", null\)/, "solo las marcas de un plano, sin las borradas");
  assert.match(lee, /if \(r\.error\) return observacionesDePlanos\(\[\]\);/, "si no se puede leer, ninguna queda escondida");
  const modulo = leer("../src/modules/observaciones/ModuloObservaciones.jsx");
  assert.match(modulo, /if \(conPlanos && !enPunchList && r\.observaciones\.length\) \{/, "solo para quien ve los planos: los demás las siguen viendo en la lista (y en «Punch list» no se pregunta: ahí van todos los puntos)");
  assert.match(modulo, /const \{ observacionesMarcadasEnPlanos \} = await import\("\.\/planos\/datosDePlanos"\);/, "lo del CDE se carga recién cuando se usa");
  assert.match(modulo, /\} catch \{ \/\* se ven todas \*\/ \}/);
  assert.match(modulo, /setObservaciones\(deAca\);/, "la lista y sus cuentas, sin las que están en la lista de su plano");
  assert.match(modulo, /className="en-la-lista-de-su-plano"/, "y se dice cuántas son y dónde están");
  assert.match(modulo, /onClick=\{\(\) => setSolapa\("planos"\)\}/);
  const nueva = leer("../src/modules/observaciones/planos/ObservacionNueva.jsx");
  assert.match(nueva, /Se ve en la lista de este plano\. No va a la lista de Observaciones del proyecto\./);
  assert.match(nueva, /Queda también en la lista de Observaciones del proyecto, con el plano escrito\./, "la que tiene pin sigue yendo");
  // Las de recorrido no tienen que ver con un plano: se dice cómo se anota la primera.
  assert.match(modulo, /className="como-se-anota"/);
  assert.match(modulo, /no hace falta un plano\./);
  assert.doesNotMatch(modulo, /de afuera/, "se dice Externos o contratista, no «de afuera»");
});

test("la misma pantalla: la lista está al costado desde que se abre el plano, y lo abierto se lee y se llena en ella", () => {
  const visor = leer("../src/modules/observaciones/planos/VisorDePlano.jsx");
  assert.match(visor, /useState\(\(\) => !esFoto && window\.innerWidth >= ANGOSTO && leerLista\(\)\)/, "a la vista de entrada, si entra al costado y no se la cerró");
  assert.match(visor, /const listaALaVista = !esFoto && \(verLista \|\| generalElegida\);/, "una observación sin pin trae la lista, aunque estuviera cerrada");
  assert.match(visor, /const enLaLista = !!loAbierto && !!lista && \(!angosto \|\| generalElegida\);/, "en el teléfono la lista tapa el plano: ahí, solo lo que no tiene pin");
  assert.match(visor, /\{!enLaLista && hueco\}/, "el cartel de abajo queda para cuando la lista no está al costado");
  assert.match(visor, /formulario=\{enLaLista && nueva \? \{ nodo: hueco \} : null\}/, "lo nuevo que se llena es una observación: un cambio al plano se guarda solo");
  assert.match(visor, /tarjeta=\{enLaLista && !nueva \? \{ tipo: obsElegida \? "observacion" : "cambio", id: \(obsElegida \|\| cambioAbierto\)\.id, nodo: hueco \} : null\}/);
  // Lo abierto se dibuja una sola vez, en su caja, y la caja cambia de lugar: abrir o cerrar la lista no borra lo que se escribía.
  assert.match(visor, /\{loAbierto && createPortal\(loAbierto, cajaDeLoAbierto\)\}/);
  assert.match(visor, /el\.appendChild\(caja\);\s*return \(\) => \{ if \(caja\.parentNode === el\) el\.removeChild\(caja\); \};/);
  assert.equal(visor.split("createPortal(").length, 2, "una sola caja, un solo lugar donde se dibuja");
  assert.match(visor, /setNueva\(\{ marcas: \[\{ tipo: "general" \}\] \}\);\s*setModo\(null\); elegir\(\);\s*setVerLista\(!angosto\);/, "la sin pin se anota con la lista a la vista, donde va a quedar");
  assert.match(visor, /else if \(verLista && angosto\) setVerLista\(false\);/, "Escape no cierra la lista del costado");
  assert.match(visor, /function alternarLista\(\) \{\s*if \(listaALaVista\) \{ cerrarLista\(\); return; \}/, "el botón cierra la lista que se ve, también la que trajo una observación sin pin");
  assert.match(visor, /if \(generalElegida\) elegir\(\);/, "y con la lista se cierra la sin pin, que no está en otro lado");
  assert.match(visor, /if \(angosto && !general\) setVerLista\(false\);/, "en el teléfono, una sin pin se queda en la lista");
  // Parada (el iPad vertical), la lista va abajo del plano: los planos son apaisados, y ahí sobra lugar abajo.
  assert.match(visor, /const listaAbajo = parada && !angosto;/);
  assert.match(visor, /flexDirection: listaAbajo \? "column" : "row"/);
  assert.match(visor, /encima=\{angosto\} abajo=\{listaAbajo\}/);
  const lista = leer("../src/modules/observaciones/planos/ListaDelPlano.jsx");
  assert.match(lista, /: abajo \? \{ height: "42%", flexShrink: 0, borderTop:/);
  assert.match(lista, /if \(abierta\("observacion"\)\?\.id === o\.id\) return enSuLugar\("abierta-en-la-lista", tarjeta\.nodo, `o\$\{o\.id\}`\);/, "la tarjeta se abre en su fila");
  assert.match(lista, /if \(abierta\("cambio"\)\?\.id === c\.id\) return enSuLugar\("abierta-en-la-lista", tarjeta\.nodo, `c\$\{c\.id\}`\);/);
  assert.match(lista, /sinFila\("observacion", lista\.observaciones\) && enSuLugar\(/, "lo abierto que ya no está entre las filas no desaparece mientras se lo mira");
  assert.match(lista, /\{formulario && enSuLugar\("nueva-en-la-lista", formulario\.nodo, "o-nueva"\)\}/, "lo nuevo se llena en su lugar");
  assert.doesNotMatch(lista, /c-nueva/, "un cambio al plano no se llena en ningún lado antes de guardarse: se guarda solo");
});

test("lo escrito en el dibujo es lo que hay que cambiar: quien ya lo escribió en el plano no lo escribe de nuevo", () => {
  assert.equal(textoDelDibujo([
    { tipo: "nube", trazo: [[0.1, 0.1], [0.2, 0.2]] },
    { tipo: "cuadro", texto: "  Mover la puerta 30 cm  " },
    { tipo: "texto", texto: "¿cota?" },
    { tipo: "cuadro", texto: "   " },
    { tipo: "flecha", texto: "esto no es texto" },
  ]), "Mover la puerta 30 cm\n¿cota?");
  assert.equal(textoDelDibujo([{ tipo: "nube" }]), "", "sin nada escrito, no se propone nada");
  assert.equal(textoDelDibujo(null), "");
  assert.equal(textoDelDibujo([{ tipo: "cuadro", texto: "a".repeat(2500) }]).length, 2000, "lo que entra en un cambio");
  // Con eso se guarda el cambio nuevo, sin preguntar nada: lo escrito en el dibujo es lo que hay que cambiar.
  assert.equal(textoDelCambioNuevo([{ tipo: "nube" }, { tipo: "cuadro", texto: "Mover la puerta" }]), "Mover la puerta");
  assert.equal(textoDelCambioNuevo([{ tipo: "cuadro", texto: "Mover la puerta" }], "  Correr el vano  "), "Correr el vano", "lo que se dice aparte manda");
});

// ══ El mark-up se guarda solo (10/12/2026): «no se queda grabado el mark up» ══

test("un cambio dibujado sin escribir nada se guarda igual: dice que está marcado en el plano, y después se le dice qué hay que cambiar", () => {
  assert.equal(textoDelCambioNuevo([{ tipo: "nube", trazo: [[0.1, 0.1], [0.2, 0.2]] }]), CAMBIO_SIN_DECIR);
  assert.equal(textoDelCambioNuevo([], "   "), CAMBIO_SIN_DECIR);
  assert.equal(textoDelCambioNuevo(null), CAMBIO_SIN_DECIR);
  assert.ok(CAMBIO_SIN_DECIR.trim().length >= 1 && CAMBIO_SIN_DECIR.length <= 2000, "entra en lo que la base acepta de un cambio (513)");
  assert.equal(textoDelCambioNuevo([], "a".repeat(2500)).length, 2000);
  assert.equal(sinDecir({ texto: CAMBIO_SIN_DECIR }), true);
  assert.equal(sinDecir({ texto: `  ${CAMBIO_SIN_DECIR} ` }), true);
  assert.equal(sinDecir({ texto: "" }), true);
  assert.equal(sinDecir(null), true);
  assert.equal(sinDecir({ texto: "Mover la puerta 30 cm" }), false);

  const datos = leer("../src/modules/observaciones/planos/datosDePlanos.js");
  const pedir = datos.slice(datos.indexOf("export async function pedirCambio"), datos.indexOf("export async function corregirCambio"));
  assert.doesNotMatch(pedir, /Falta decir qué hay que cambiar/, "guardar un mark-up no exige escribir nada");
  assert.match(pedir, /if \(!marcas\.length\) return \{ error: "Falta dibujar dónde\." \};/, "sin dibujo no hay cambio");
  assert.match(pedir, /const dicho = textoDelCambioNuevo\(marcas, texto\);/);
  // A uno que todavía no dice nada se le puede anotar solo quién lo cambia; uno que ya decía algo no queda vacío.
  const corregir = datos.slice(datos.indexOf("export async function corregirCambio"), datos.indexOf("export async function descartarCambio"));
  assert.match(corregir, /const dicho = escrito \|\| \(String\(cambio\?\.texto \|\| ""\)\.trim\(\) === CAMBIO_SIN_DECIR \? CAMBIO_SIN_DECIR : ""\);/);
  assert.match(corregir, /if \(!dicho\) return "Falta decir qué hay que cambiar\.";/);
  // Sin señal se dice en castellano, no «Load failed».
  assert.match(datos, /sinSenal\(e\) \? "No hay conexión\."/);

  const tarjeta = leer("../src/modules/observaciones/planos/TarjetaDeCambio.jsx");
  assert.match(tarjeta, /\{falta \? "Decir qué hay que cambiar" : "Corregir"\}/, "el que no dice nada lo pide a la vista");
  const texto = leer("../src/modules/observaciones/planos/TextoDelCambio.jsx");
  assert.match(texto, /useState\(falta \? "" : cambio\?\.texto \|\| ""\)/, "lo que dice solo no se corrige letra por letra: se escribe de cero");
  assert.match(texto, /const sePuede = !!texto\.trim\(\) \|\| falta;/);
  assert.match(texto, /El dibujo ya está guardado\./);
});

test("«Guardar» guarda el mark-up de una, y «Cerrar» lo guarda antes de cerrar: la única salida que no guarda es «Cancelar»", () => {
  const visor = leer("../src/modules/observaciones/planos/VisorDePlano.jsx");
  const terminar = visor.slice(visor.indexOf("async function terminarDibujo"), visor.indexOf("async function cerrar()"));
  // Un cambio nuevo: se guarda ya, sin formulario; después se lee lo guardado y recién ahí se sale del dibujo.
  assert.match(terminar, /r = await pedirCambio\(\{ documento, revision, hoja, marcas: d\.formas\.map\(conAncla\), quien \}\);/);
  assert.doesNotMatch(visor, /CambioNuevo|deCambio: true|volverAlDibujo/, "ya no hay un formulario entre el dibujo y el guardado");
  const guardo = terminar.indexOf("r = await pedirCambio"), leyo = terminar.indexOf("if (!paraCerrar) await cargar();", guardo), salio = terminar.indexOf("salirDeDibujar();", guardo);
  assert.ok(guardo > 0 && leyo > guardo && salio > leyo, "lo dibujado no desaparece ni un instante");
  assert.match(terminar, /elegir\(null, r\.cambio\.id\);\s*setHecho\(`Guardado: es el cambio \$\{etiquetaDeCambio\(r\.cambio\)\}\./, "queda abierto, con su número, y se dice que se guardó");
  // Si no se pudo guardar, el dibujo sigue en la pantalla: no se sale, y se dice por qué.
  assert.match(terminar, /if \(!r\?\.cambio\) \{ setOcupado\(false\); setAviso\(noSeGuardo\(r\?\.error\)\); return false; \}/);
  assert.match(terminar, /if \(fallo && !fallo\.quedoAlgo\) \{ setOcupado\(false\); setAviso\(noSeGuardo\(fallo\.error\)\); return false; \}/);
  assert.match(visor, /Sigue acá: probá de nuevo\./);
  assert.equal((terminar.match(/catch \(e\)/g) || []).length, 2, "un error que nadie esperaba no deja la pantalla trabada");
  // Mientras se guarda no se dibuja: un trazo hecho en ese momento no entraría en lo guardado, y se perdería sin aviso.
  assert.match(visor, /const esTrazo = e => dibujando && !ocupado && !d\.escribiendo &&/);
  // Con un texto a medio escribir no se guarda a medias: se dice qué falta.
  assert.match(terminar, /if \(d\.escribiendo\) \{ setAviso\("Estás escribiendo un texto: tocá «Listo» en esa ventana, y después guardá\."\); return false; \}/);
  // A un cambio que no decía nada, lo que después se escribe en su dibujo le queda como lo que hay que cambiar.
  assert.match(terminar, /const escrito = !fallo && para && sinDecir\(para\) \? textoDelDibujo\(d\.formas\) : "";/);

  // «Cerrar»: primero guarda. Si no se pudo, no cierra.
  const cerrar = visor.slice(visor.indexOf("async function cerrar()"), visor.indexOf("async function guardarNueva"));
  assert.match(cerrar, /if \(dibujando && !\(await terminarDibujo\(\{ paraCerrar: true \}\)\)\) return;/);
  assert.match(cerrar, /if \(nueva && !window\.confirm\("La observación que estabas anotando no está guardada\. ¿Cerrar igual\?"\)\) return;/);
  assert.ok(cerrar.indexOf("onCerrar?.();") > cerrar.indexOf("terminarDibujo"), "se cierra después de guardar");
  assert.match(visor, /disabled=\{ocupado\} onClick=\{cerrar\}/, "el botón de cerrar pasa por ahí");
  assert.equal((visor.match(/onCerrar\?\.\(\);/g) || []).length, 2, "se cierra en dos lugares: con su botón (que guarda) y con Escape cuando no hay nada abierto ni dibujándose");
  assert.match(visor, /else if \(dibujando\) cancelarDibujo\(\);/, "Escape, dibujando, es «Cancelar»: pregunta");
  assert.match(visor, /window\.confirm\("¿Salir sin guardar lo que dibujaste o cambiaste\?"\)/);
  // Recargar o cerrar la pestaña con algo sin guardar: el navegador pregunta.
  assert.match(visor, /const sinGuardar = dibujando && d\.cambio;/);
  assert.match(visor, /window\.addEventListener\("beforeunload", avisar\);/);

  // La barra dice lo que hace: «Guardar», y cómo se guarda.
  const barra = leer("../src/modules/observaciones/planos/BarraDeDibujo.jsx");
  assert.match(barra, /\{ocupado \? "Guardando…" : cambio \? "Guardar" : "Terminar"\}/);
  assert.match(visor, /const comoSeGuarda = d\.cambio \? "Se guarda con «Guardar», o al cerrar el plano\." : "";/);
  // Lo que salió bien se dice en verde y se va solo; lo que salió mal, en naranja, hasta que se lo cierra.
  assert.match(visor, /hecho \? \{ background: colors\.successSoft, color: colors\.success \}/);
  assert.match(visor, /setTimeout\(\(\) => setHecho\(""\), 9000\)/);

  // Guardar sobre lo que ya estaba dice si algo quedó guardado cuando falló: si no quedó nada, se puede volver a intentar.
  const datos = leer("../src/modules/observaciones/planos/datosDePlanos.js");
  const guardar = datos.slice(datos.indexOf("export async function guardarDibujo"), datos.indexOf("// ── Los cambios al plano"));
  assert.match(guardar, /const fallo = error => \(\{ error, quedoAlgo: hechos > 0 \}\);/);
  assert.match(guardar, /if \(e\) return fallo\(e\);\s*hechos \+= nuevas\.length;/);
});

test("el dibujo sin guardar queda anotado en el aparato: si la página se va sola, al abrir el plano está de nuevo ahí", () => {
  const almacen = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), cuantos: () => m.size }; };
  const a = almacen();
  const donde = { quienId: 1, documentoId: 13, revisionId: 14, hoja: 2 };
  const nube = { clave: "n1", tipo: "nube", trazo: [[0.1, 0.2], [0.3, 0.4]], color: "#DC2626", x: 0.1, y: 0.2 };
  const cuadro = { clave: "n2", tipo: "cuadro", trazo: [[0.5, 0.2], [0.7, 0.26]], color: "#2563EB", texto: "Mover la puerta", x: 0.5, y: 0.2 };
  const AHORA = Date.UTC(2026, 11, 10, 20);
  assert.equal(guardarBorrador(a, donde, [nube, cuadro], AHORA), true);
  // Se lee lo dibujado y nada más: sin las claves de la pantalla ni identificadores de la base.
  assert.deepEqual(leerBorrador(a, { quienId: 1, documentoId: 13 }, AHORA + 60000), {
    revisionId: 14, hoja: 2, at: AHORA,
    formas: [{ tipo: "nube", trazo: [[0.1, 0.2], [0.3, 0.4]], color: "#DC2626" }, { tipo: "cuadro", trazo: [[0.5, 0.2], [0.7, 0.26]], color: "#2563EB", texto: "Mover la puerta", letra: 1 }],
  });
  // Lo escrito vuelve con el tamaño de letra que tenía; lo que no se escribe no lleva letra.
  guardarBorrador(a, donde, [{ ...cuadro, letra: 0.35 }, { tipo: "texto", trazo: [[0.2, 0.2]], color: "#DC2626", texto: "Ojo", letra: 1.6 }, { ...nube, letra: 0.6 }, { ...cuadro, letra: 99 }], AHORA);
  assert.deepEqual(leerBorrador(a, donde, AHORA).formas.map(f => [f.tipo, f.letra]), [["cuadro", 0.35], ["texto", 1.6], ["nube", undefined], ["cuadro", 1]]);
  guardarBorrador(a, donde, [nube, cuadro], AHORA);
  // Es de esa persona y de ese documento.
  assert.equal(leerBorrador(a, { quienId: 5, documentoId: 13 }, AHORA), null);
  assert.equal(leerBorrador(a, { quienId: 1, documentoId: 14 }, AHORA), null);
  assert.equal(leerBorrador(a, { quienId: null, documentoId: 13 }, AHORA), null, "sin saber quién es, no se anota ni se lee");
  assert.equal(guardarBorrador(a, { documentoId: 13 }, [nube], AHORA), false);
  // Dura una semana: lo vencido se tira.
  assert.ok(leerBorrador(a, donde, AHORA + DURA_EL_BORRADOR - 1000));
  assert.equal(leerBorrador(a, donde, AHORA + DURA_EL_BORRADOR + 1000), null);
  assert.equal(a.cuantos(), 0, "y no queda ocupando lugar");
  // Guardado en la base, o descartado: se borra. Y sin formas (se deshizo todo), también.
  guardarBorrador(a, donde, [nube], AHORA);
  borrarBorrador(a, donde);
  assert.equal(leerBorrador(a, donde, AHORA), null);
  guardarBorrador(a, donde, [nube], AHORA);
  assert.equal(guardarBorrador(a, donde, [], AHORA), false);
  assert.equal(a.cuantos(), 0);
  // Lo que no es un dibujo no vuelve: un pin, un punto fuera de la hoja, un texto vacío, algo roto.
  guardarBorrador(a, donde, [{ tipo: "pin", trazo: [[0.1, 0.1]] }, { tipo: "linea", trazo: [[0.1, 0.1], [1.4, 0.2]] }, { tipo: "texto", trazo: [[0.1, 0.1]], texto: "  " }, null, nube, { ...nube, id: 99, color: "rojo" }], AHORA);
  assert.deepEqual(leerBorrador(a, donde, AHORA).formas, [{ tipo: "nube", trazo: [[0.1, 0.2], [0.3, 0.4]], color: "#DC2626" }, { tipo: "nube", trazo: [[0.1, 0.2], [0.3, 0.4]], color: null }]);
  a.setItem("foreman-dibujo-sin-guardar:1:13", "{esto no es");
  assert.equal(leerBorrador(a, donde, AHORA), null);
  assert.equal(a.cuantos(), 0, "lo que no se entiende se tira");
  // Sin memoria en el aparato, o si no deja escribir, se sigue dibujando igual.
  assert.equal(guardarBorrador(null, donde, [nube], AHORA), false);
  assert.equal(leerBorrador(null, donde, AHORA), null);
  assert.doesNotThrow(() => borrarBorrador(null, donde));
  const lleno = { getItem: () => null, setItem: () => { throw new Error("QuotaExceededError"); }, removeItem: () => { throw new Error("no"); } };
  assert.equal(guardarBorrador(lleno, donde, [nube], AHORA), false);
  assert.doesNotThrow(() => borrarBorrador(lleno, donde));

  const visor = leer("../src/modules/observaciones/planos/VisorDePlano.jsx");
  // Se anota mientras se dibuja un cambio nuevo; se borra al guardar o al descartar; y vuelve al abrir, una vez, donde se puede dibujar.
  assert.match(visor, /if \(!dibujando \|\| esFoto \|\| destino \|\| !revisionId\) \{ seAnoto\.current = false; return; \}\s*if \(!seAnoto\.current && !d\.formas\.length && !d\.pasos\) return;\s*seAnoto\.current = true;\s*guardarBorrador\(memoriaDelAparato\(\), \{ quienId, documentoId, revisionId, hoja \}, d\.formas\);/, "se lleva al día con cada trazo; si se deshace todo, lo que se sacó no vuelve");
  assert.match(visor, /function salirDeDibujar\(\) \{[^}]*if \(!esFoto && !destino\) borrarBorrador\(memoriaDelAparato\(\), \{ quienId, documentoId \}\);/);
  assert.match(visor, /if \(yaSeMiro\.current \|\| esFoto \|\| !listo \|\| !puedeDibujar \|\|/);
  assert.match(visor, /if \(!b \|\| b\.revisionId !== revisionId \|\| b\.hoja > hojas\) \{ yaSeMiro\.current = true; return; \}/, "sobre otra versión del plano no se pone");
  assert.match(visor, /if \(b\.hoja !== hoja\) \{ setHoja\(b\.hoja\); return; \}/, "vuelve en su hoja");
  assert.match(visor, /d\.retomar\(b\.formas\.map\(f => conAncla\(\{ clave: claveNueva\(\), \.\.\.f \}\)\)\);/);
  assert.match(visor, /Quedó un dibujo sin guardar en este plano, y está de nuevo acá\./);
});

// ══ Con el mouse (10/12/2026): la rueda acerca y aleja, y arrastrando se mueve el plano ══

test("la rueda del mouse acerca y aleja: una muesca se nota, los movimientos chicos se suman y ninguno pasa del doble", () => {
  const cerca = (a, b) => Math.abs(a - b) < 1e-9;
  // Hacia adelante acerca; hacia atrás aleja lo mismo.
  const adelante = factorDeLaRueda({ deltaY: -100 }), atras = factorDeLaRueda({ deltaY: 100 });
  assert.ok(adelante > 1 && atras < 1);
  assert.ok(cerca(adelante * atras, 1), "ida y vuelta deja el zoom donde estaba");
  // Una muesca de una rueda común: en Windows llega como 100 píxeles; en la Mac, como 4 y un pico; en Firefox, como 3 renglones.
  assert.ok(cerca(factorDeLaRueda({ deltaY: -100 }), 2 ** 0.3));
  assert.ok(cerca(factorDeLaRueda({ deltaY: -4.000244140625 }), 2 ** 0.14), "en la Mac la muesca lenta no se pierde: un 10 %");
  assert.ok(cerca(factorDeLaRueda({ deltaY: 4.000244140625 * 3 }), 2 ** -0.14));
  assert.ok(cerca(factorDeLaRueda({ deltaY: -3, deltaMode: 1 }), 2 ** 0.36));
  assert.ok(cerca(factorDeLaRueda({ deltaY: -1, deltaMode: 1 }), 2 ** 0.14), "un renglón solo también se nota");
  // Dos dedos en el panel táctil: en proporción y sin piso. Un movimiento de 4 justos no es una muesca.
  assert.ok(cerca(factorDeLaRueda({ deltaY: -4 }), 2 ** 0.012));
  assert.ok(cerca(factorDeLaRueda({ deltaY: -10 }) ** 3, factorDeLaRueda({ deltaY: -30 })), "tres movimientos chicos valen lo que uno grande");
  // El pellizco del panel táctil llega con Ctrl: más rápido. Una muesca con Ctrl sigue siendo una muesca.
  assert.ok(cerca(factorDeLaRueda({ deltaY: -5, ctrlKey: true }), 2 ** 0.05));
  assert.ok(cerca(factorDeLaRueda({ deltaY: -100, ctrlKey: true }), 2 ** 0.3));
  // Nunca a más del doble ni a menos de la mitad de una vez; y sin movimiento, nada.
  assert.equal(factorDeLaRueda({ deltaY: -5000 }), 2);
  assert.equal(factorDeLaRueda({ deltaY: 5000 }), 0.5);
  assert.equal(factorDeLaRueda({ deltaY: 1, deltaMode: 2 }), 0.5);
  assert.deepEqual([factorDeLaRueda({ deltaY: 0 }), factorDeLaRueda({}), factorDeLaRueda(), factorDeLaRueda({ deltaY: "x" })], [1, 1, 1, 1]);
});

test("con el mouse: la rueda acerca hacia donde está el puntero, y arrastrando se mueve el plano", () => {
  const visor = leer("../src/modules/observaciones/planos/VisorDePlano.jsx");
  // La rueda: React no deja frenarla, y sin frenarla además desplazaría la hoja.
  assert.match(visor, /m\.addEventListener\("wheel", rueda, \{ passive: false \}\)/);
  assert.match(visor, /if \(Math\.abs\(e\.deltaX\) > Math\.abs\(e\.deltaY\)\) return;\s*e\.preventDefault\(\);/, "de costado, el plano se corre como siempre");
  assert.match(visor, /acercar\(zoomFino\.current, \{ x: e\.clientX, y: e\.clientY \}\)/, "hacia donde está el puntero");
  assert.match(visor, /const desde = zoomEntre\(zoomFino\.current\) === zoomRef\.current \? zoomFino\.current : zoomRef\.current;/,
    "los movimientos chicos se suman; si el zoom cambió por otro lado, se parte de ahí");
  // El desplazamiento se pone cuando la hoja ya cambió de tamaño: antes, el navegador lo recorta y el punto se corre.
  assert.match(visor, /useLayoutEffect\(\(\) => \{ zoomPintado\.current = zoom; ponerElScroll\(\); \}, \[zoom, ponerElScroll\]\)/);
  assert.match(visor, /requestAnimationFrame\(\(\) => \{ if \(zoomPintado\.current === zoomRef\.current\) ponerElScroll\(\); \}\)/);
  // Arrastrar con el mouse: no desde un pin, y dibujando solo con el botón del medio.
  assert.match(visor, /if \(\(solo \|\| tipo === "pen"\) && !delMedio && \(esTrazo\(e\) \|\| agarra\) && !enUnPin\) \{/);
  assert.match(visor, /if \(\(delMedio \|\| e\.button === 0 \|\| e\.button == null\) && !enUnPin\) \{/);
  assert.equal(UMBRAL_DEL_ARRASTRE, 8, "lo mismo que perdona un toque");
  assert.match(visor, /if \(!a\.corrio && Math\.hypot\(dx, dy\) < UMBRAL_DEL_ARRASTRE\) return;/, "menos que eso es un clic");
  assert.match(visor, /desplazarA\(a\.left - dx, a\.top - dy\);/);
  assert.match(visor, /if \(!a\.deDedo && !e\.buttons\) \{ punteros\.current\.delete\(e\.pointerId\); soltarArrastre\(e\.pointerId\); return; \}/, "si se soltó afuera, no se sigue arrastrando");
  assert.match(visor, /if \(corrio \|\| \(e\.pointerType === "mouse" && e\.button === 1\)\) return;/, "arrastrar no marca ni elige");
  // La mano que agarra y la captura del puntero son del mouse: con el dedo no hacen falta.
  assert.match(visor, /if \(!a\.deDedo\) \{\s*try \{ e\.currentTarget\?\.setPointerCapture\?\.\(e\.pointerId\); \} catch \{[^}]*\}\s*setArrastrando\(true\);\s*\}/);
  assert.match(visor, /scrollbarGutter: "stable"/, "si la barra apareciera al acercar, la hoja se achicaría y el punto que se mira se correría");
  // La mano de puntero, cuando hay adónde mover la hoja.
  assert.match(visor, /cursor: arrastrando \? "grabbing" : modo && !\(dibujando && d\.herramienta === ELEGIR\) \? "crosshair" : !modo && seMueve \? "grab" : "default"/);
});

// ══ En el iPad (10/12/2026): «el pinch in out no funciona, tampoco el mover con el dedo» ══

test("dos dedos acercan, alejan y mueven el plano: el punto que estaba entre los dos sigue entre los dos", () => {
  const marco = { left: 100, top: 50 };
  // Los dedos se apoyan a 200 de distancia, con el plano al doble y desplazado.
  const inicio = empezarPellizco({ x: 400, y: 350 }, { x: 600, y: 350 }, { zoom: 2, scrollLeft: 300, scrollTop: 100, marco });
  assert.deepEqual(inicio, { d0: 200, z0: 2, left: 300, top: 100, cx: 400, cy: 300 });
  // Sin moverlos, nada cambia.
  assert.deepEqual(pellizcoA(inicio, { x: 400, y: 350 }, { x: 600, y: 350 }, marco), { zoom: 2, left: 300, top: 100 });
  // Se abren al doble sin correrse: el zoom se duplica y el punto del medio (700, 400 de la hoja) queda donde estaba.
  assert.deepEqual(pellizcoA(inicio, { x: 300, y: 350 }, { x: 700, y: 350 }, marco), { zoom: 4, left: 1000, top: 500 });
  // Se cierran a la mitad: se aleja, y no pasa del borde de la hoja.
  assert.deepEqual(pellizcoA(inicio, { x: 450, y: 350 }, { x: 550, y: 350 }, marco), { zoom: 1, left: 0, top: 0 });
  // Los dos se corren juntos 60 a la izquierda y 40 hacia arriba: el plano los sigue, con el mismo zoom.
  assert.deepEqual(pellizcoA(inicio, { x: 340, y: 310 }, { x: 540, y: 310 }, marco), { zoom: 2, left: 360, top: 140 });
  // Abrir y correr a la vez.
  assert.deepEqual(pellizcoA(inicio, { x: 240, y: 310 }, { x: 640, y: 310 }, marco), { zoom: 4, left: 1060, top: 540 });
  // No pasa de ocho veces ni baja de la hoja entera.
  assert.equal(pellizcoA(inicio, { x: 0, y: 350 }, { x: 2000, y: 350 }, marco).zoom, 8);
  assert.equal(pellizcoA(inicio, { x: 499, y: 350 }, { x: 501, y: 350 }, marco).zoom, 1);
  // Dos dedos en el mismo punto no rompen nada.
  assert.equal(empezarPellizco({ x: 5, y: 5 }, { x: 5, y: 5 }).d0, 1);
  assert.equal(pellizcoA(inicio, { x: 500, y: 350 }, { x: 500, y: 350 }, marco).zoom, 2);
});

test("el pellizco lento también acerca: se cuenta desde donde se apoyaron los dedos, no de a un movimiento", () => {
  // Lo que pasaba dibujando con el dedo: cada movimiento era más chico que el redondeo del zoom, y se perdía entero.
  const inicio = empezarPellizco({ x: 400, y: 300 }, { x: 600, y: 300 }, { zoom: 1 });
  let ultimo = null;
  // Los dedos se abren de 200 a 400 de a medio píxel: 400 movimientos de un cuarto por ciento.
  for (let i = 1; i <= 400; i++) ultimo = pellizcoA(inicio, { x: 400 - i / 4, y: 300 }, { x: 600 + i / 4, y: 300 });
  assert.equal(ultimo.zoom, 2);
  // Y de a un movimiento, como estaba, no avanzaba nada: la prueba de que el arreglo va por acá.
  let z = 1, d = 200;
  for (let i = 1; i <= 400; i++) { const ahora = 200 + i / 2; z = zoomEntre(z * ahora / d); d = ahora; }
  assert.equal(z, 1, "así estaba: el zoom no se movía");
});

test("soltado con impulso, el plano sigue un poco; soltado quieto, queda donde está", () => {
  const paso = (t, x, y = 0) => ({ t, x, y });
  // El dedo iba a la derecha a 1 píxel por milisegundo.
  const corriendo = [paso(900, 0), paso(916, 16), paso(932, 32), paso(948, 48), paso(964, 64)];
  assert.deepEqual(velocidadAlSoltar(corriendo, 970), { vx: 1, vy: 0 });
  // Se detuvo antes de levantarse: no hay impulso.
  assert.equal(velocidadAlSoltar(corriendo, 1040), null);
  // Iba despacio: se lo dejó donde se quería.
  assert.equal(velocidadAlSoltar([paso(900, 0), paso(932, 3), paso(964, 6)], 970), null);
  // El dedo que resbala al levantarse (un instante, dos puntos) no alcanza para saber hacia dónde iba.
  assert.equal(velocidadAlSoltar([paso(960, 0), paso(968, 30)], 970), null);
  assert.equal(velocidadAlSoltar([paso(950, 0), paso(958, 20), paso(966, 40)], 970), null, "menos de 30 ms de movimiento");
  // Lo de antes del último instante no cuenta: vino rápido y terminó despacio.
  assert.equal(velocidadAlSoltar([paso(700, 0), paso(716, 300), paso(900, 600), paso(932, 602), paso(964, 604)], 970), null);
  // Por rápido que se suelte, no sale más rápido que el tope; y en diagonal conserva la dirección.
  const rapido = velocidadAlSoltar([paso(900, 0, 0), paso(932, 300, 400), paso(964, 600, 800)], 970);
  assert.ok(Math.abs(Math.hypot(rapido.vx, rapido.vy) - 4) < 1e-9);
  assert.ok(Math.abs(rapido.vy / rapido.vx - 4 / 3) < 1e-9);
  assert.deepEqual([velocidadAlSoltar([], 0), velocidadAlSoltar(undefined, 0), velocidadAlSoltar(null, 5)], [null, null, null]);

  // Frena de a poco, y lo mismo con cualquier ritmo de pantalla: dos pasos de 8 ms valen lo que uno de 16.
  const uno = pasoDelImpulso({ vx: 1, vy: -0.5 }, 16);
  const a = pasoDelImpulso({ vx: 1, vy: -0.5 }, 8), b = pasoDelImpulso(a, 8);
  assert.ok(Math.abs(uno.dx - (a.dx + b.dx)) < 1e-9 && Math.abs(uno.vx - b.vx) < 1e-9 && Math.abs(uno.dy - (a.dy + b.dy)) < 1e-9);
  assert.ok(uno.vx < 1 && uno.vx > 0.9 && uno.dx > 15 && uno.dx < 16);
});

test("el impulso lleva el plano hasta frenar, no empuja contra el borde, y no pelea si otra cosa lo mueve", () => {
  // Un marco de mentira: el desplazamiento se redondea y no pasa de sus bordes, como en el navegador.
  const marcoDe = (left, top, maxLeft = 2000, maxTop = 1000) => {
    const m = { l: left, t: top };
    Object.defineProperty(m, "scrollLeft", { get: () => m.l, set: v => { m.l = Math.max(0, Math.min(maxLeft, Math.round(v))); } });
    Object.defineProperty(m, "scrollTop", { get: () => m.t, set: v => { m.t = Math.max(0, Math.min(maxTop, Math.round(v))); } });
    return m;
  };
  // Los cuadros de la pantalla, a mano: uno cada 16 ms.
  const pantalla = () => {
    let pendiente = null, reloj = 1000, n = 0;
    return { pedir: f => { pendiente = f; return ++n; }, soltar: () => { pendiente = null; },
      correr: (hasta = 2000) => { let c = 0; while (pendiente && c < hasta) { const f = pendiente; pendiente = null; reloj += 16; f(reloj); c++; } return c; },
      uno: () => { const f = pendiente; pendiente = null; reloj += 16; f?.(reloj); }, hay: () => !!pendiente };
  };

  // El dedo iba hacia la derecha y abajo: el plano sigue hacia ahí (el desplazamiento baja).
  let p = pantalla(), m = marcoDe(1000, 500);
  deslizar(m, { vx: 1, vy: 0.5 }, p);
  const cuadros = p.correr();
  assert.ok(cuadros > 20 && cuadros < 1200, `frena solo: ${cuadros} cuadros`);
  assert.ok(m.l < 780 && m.l > 730, `unos 250 píxeles: ${1000 - m.l}`);
  assert.ok(m.t < 390 && m.t > 365, `y la mitad hacia arriba: ${500 - m.t}`);
  assert.equal(p.hay(), false);

  // Contra el borde no sigue empujando: termina enseguida, sin quedar corriendo.
  p = pantalla(); m = marcoDe(10, 500);
  deslizar(m, { vx: 2, vy: 0 }, p);
  assert.ok(p.correr() < 10);
  assert.deepEqual([m.l, m.t], [0, 500]);

  // Si la hoja entra entera no hay adónde ir: no queda nada corriendo.
  p = pantalla(); m = marcoDe(0, 0, 0, 0);
  deslizar(m, { vx: -2, vy: -2 }, p);
  assert.ok(p.correr() < 5);

  // Frenarlo: dice que se estaba moviendo, y no se mueve más.
  p = pantalla(); m = marcoDe(1000, 500);
  const frenar = deslizar(m, { vx: 1, vy: 0 }, p);
  p.uno(); p.uno();
  const donde = m.l;
  assert.ok(donde < 1000);
  assert.equal(frenar(), true);
  assert.equal(p.hay(), false);
  assert.equal(frenar(), false, "ya estaba frenado");
  assert.equal(m.l, donde);

  // Frena aunque el cuadro ya pedido no se pueda cancelar: cuando llega, no hace nada.
  p = pantalla(); m = marcoDe(1000, 500);
  const frenarIgual = deslizar(m, { vx: 1, vy: 0 }, { ...p, soltar: () => {} });
  p.uno();
  const quedo = m.l;
  assert.equal(frenarIgual(), true);
  p.correr();
  assert.equal(m.l, quedo);

  // Otra cosa mueve el plano (un botón, la rueda): el impulso se termina ahí.
  p = pantalla(); m = marcoDe(1000, 500);
  deslizar(m, { vx: 1, vy: 0 }, p);
  p.uno();
  m.scrollLeft = 200;
  p.correr();
  assert.equal(m.l, 200);

  // Y si cambió el zoom o se cerró el plano, tampoco sigue.
  p = pantalla(); m = marcoDe(1000, 500);
  let sigue = true;
  deslizar(m, { vx: 1, vy: 0 }, { ...p, sigue: () => sigue });
  p.uno();
  const antes = m.l;
  sigue = false;
  p.correr();
  assert.equal(m.l, antes);
  assert.equal(deslizar(null, { vx: 1, vy: 0 }, p)(), false);
  assert.equal(deslizar(m, null, p)(), false);
});

test("en el iPad, los dedos los atiende el plano: el navegador no se queda con el gesto", () => {
  const visor = leer("../src/modules/observaciones/planos/VisorDePlano.jsx");
  // El navegador no desplaza ni agranda nada sobre el plano. Con `pan-x pan-y`, apenas los dedos se movían se
  // quedaba con el gesto y cancelaba los punteros: el pellizco no llegaba nunca.
  assert.match(visor, /className="marco-del-plano"[^\n]*\n\s*style=\{\{ flex: 1, overflow: "auto", touchAction: "none",/);
  assert.doesNotMatch(visor, /touchAction: [^\n]*pan-x/);
  // Por si el navegador no le hace caso a eso: el movimiento se frena también acá. Y el pellizco de Safari, siempre.
  assert.match(visor, /const alDeslizar = ev => \{ if \(conPunteros && ev\.cancelable\) ev\.preventDefault\(\); \};/);
  assert.match(visor, /m\.addEventListener\("touchmove", alDeslizar, \{ passive: false \}\)/);
  assert.match(visor, /m\.addEventListener\("gesturestart", empieza\); m\.addEventListener\("gesturechange", sigue\);/);
  assert.doesNotMatch(visor, /conDedos/);
  // …pero mientras haya dedos sobre el plano, ese pellizco no acerca: ya lo hacen los dedos, y sería dos veces.
  assert.match(visor, /if \(\[\.\.\.punteros\.current\.values\(\)\]\.some\(p => p\.tipo !== "mouse"\)\) return;\s*acercar\(valor,/);
  // Un dedo mueve el plano (no captura el puntero ni cambia el cursor: eso es del mouse); dos, lo acercan y lo mueven.
  assert.match(visor, /arrastre\.current = \{ pointerId: id, deDedo: true, x0: p\.x, y0: p\.y, left, top, corrio: gesto\.current\.huboPellizco, muestras: \[\] \};/,
    "después de un pellizco, el dedo que queda sigue moviendo el plano");
  assert.match(visor, /pellizco: \{ a: idA, b: idB, \.\.\.empezarPellizco\(a, b, \{ zoom: zoomRef\.current, scrollLeft: left, scrollTop: top, marco: m\.getBoundingClientRect\(\) \}\) \}/);
  assert.match(visor, /const \{ zoom: z, left, top \} = pellizcoA\(g, a, b, m\.getBoundingClientRect\(\)\);\s*llevar\(z, \{ left, top \}\);/);
  // Los dedos que mueven el plano son los que no dibujan; el mouse no cuenta.
  assert.match(visor, /const dedos = \(\) => \[\.\.\.punteros\.current\]\.filter\(\(\[id, p\]\) => p\.tipo !== "mouse" && trazo\.current\?\.pointerId !== id\);/);
  // Al levantar o cancelarse un dedo, los que quedan siguen desde ahí.
  assert.match(visor, /anclarLosDedos\(\);\s*if \(corrio && !punteros\.current\.size\) impulsar\(velocidadAlSoltar\(a\.muestras, e\.timeStamp\)\);/);
  assert.match(visor, /if \(p && p\.tipo !== "mouse"\) anclarLosDedos\(\);/);
  // El toque que frena el plano que venía deslizándose no marca ni elige.
  assert.match(visor, /const freno = frenar\(\);/);
  assert.match(visor, /if \(p\.freno \|\| gesto\.current\.huboPellizco \|\| punteros\.current\.size\) return;/);
  // El lápiz dibuja aunque la mano ya esté apoyada: lo que la mano movía se suelta.
  assert.match(visor, /if \(!solo\) soltarLosDemas\(e\.pointerId\);\s*empezarTrazo\(e\);\s*return;/);
  // Un segundo dedo mientras se dibujaba con el dedo: era para mover el plano, y lo empezado no queda dibujado.
  assert.match(visor, /if \(trazo\.current\?\.deDedo\) cancelarTrazo\(\);\s*anclarLosDedos\(\);/);
  // Si se levantaron todos los dedos y de alguno no avisaron, no queda apoyado de mentira. Se mira un instante
  // después y solo los que ya estaban: así no importa en qué orden lleguen los dos avisos, ni saca un dedo nuevo.
  assert.match(visor, /if \(ev\.touches\?\.length\) return;\s*const estaban = \[\.\.\.punteros\.current\]\.filter\(\(\[, p\]\) => p\.tipo !== "mouse"\)\.map\(\(\[id\]\) => id\);\s*if \(estaban\.length\) setTimeout\(\(\) => \{ if \(abierto\) alQuedarSinDedos\.current\?\.\(estaban\); \}, 80\);/);
  assert.match(visor, /const colgados = estaban\.filter\(id => punteros\.current\.has\(id\)\);/);
  assert.match(visor, /m\.addEventListener\("touchend", alLevantar\); m\.addEventListener\("touchcancel", alLevantar\);/);
  // Mientras el dedo dibuja, en una pantalla que se toca se dice cómo se mueve el plano.
  assert.match(visor, /const conDosDedos = tactil && dedoQueDibuja \? "Con dos dedos se mueve y se acerca el plano\." : "";/);
});

// ══ Al probarlo en el iPad (11/12/2026, 515): la letra, elegir con el dedo, el pin recién puesto y el recorrido ══

test("la letra de lo escrito se elige entre cuatro tamaños; sin anotar es la mediana, la de siempre", () => {
  assert.deepEqual(LETRAS.map(l => [l.id, l.dice]), [[0.35, "Muy chica"], [0.6, "Chica"], [1, "Mediana"], [1.6, "Grande"]]);
  assert.equal(letraDe({ tipo: "texto" }), 1);
  assert.equal(letraDe({ letra: null }), 1);
  assert.equal(letraDe(null), 1);
  assert.equal(letraDe({ letra: "0.60" }), 0.6, "de la base viene escrita");
  assert.equal(letraDe({ letra: 0.35 }), 0.35);
  for (const rara of [0, -1, 0.05, 9, "grande", NaN]) assert.equal(letraDe({ letra: rara }), 1, String(rara));
  assert.ok(llevaLetra({ tipo: "texto" }) && llevaLetra({ tipo: "cuadro" }));
  for (const tipo of ["nube", "flecha", "linea", "lapiz", "rect", "pin", "general"]) assert.equal(llevaLetra({ tipo }), false, tipo);
  // Una marca guardada con su letra se edita con esa letra; sin letra anotada, no se le inventa una.
  const guardada = { id: 5, tipo: "texto", trazo: [[0.8, 0.8]], color: null, texto: "Ojo", x: 0.8, y: 0.8, letra: 0.6 };
  assert.equal(formaDe(guardada).letra, 0.6);
  assert.equal("letra" in formaDe({ ...guardada, letra: null }), false);
  assert.equal("letra" in formaDe({ id: 6, tipo: "nube", trazo: [[0.1, 0.1], [0.3, 0.3]], letra: 0.6 }), false, "solo lo escrito tiene letra");
  // Cambiarle la letra es cambiarla; dejarla en la mediana cuando no tenía ninguna, no.
  const antes = [formaDe({ ...guardada, letra: null })];
  assert.deepEqual(cambiosDelDibujo(antes, [{ ...antes[0], letra: 0.35 }]).cambiadas.map(f => [f.id, f.letra]), [[5, 0.35]]);
  assert.equal(hayCambios(antes, [{ ...antes[0], letra: 1 }]), false);
  assert.equal(hayCambios([formaDe(guardada)], [{ ...formaDe(guardada), letra: 1 }]), true, "de chica a mediana sí es un cambio");
});

// Diez por letra con la mediana (14), y en proporción con las demás.
const POR_TAMANO = (t, tamano = 14) => String(t ?? "").length * 10 * (tamano / 14);

test("el cuadro de texto con otra letra: lo escrito, sus márgenes y lo que pide crecen o se achican juntos", () => {
  const cuadro = { tipo: "cuadro", trazo: [[0.1, 0.1], [0.3, 0.12]], texto: "Mover la puerta 30 cm" };
  assert.equal(cajaDelCuadro(cuadro, 1000, DIEZ_POR_LETRA).letra, 1);
  assert.deepEqual(cajaDelCuadro(cuadro, 1000, POR_TAMANO), cajaDelCuadro(cuadro, 1000, DIEZ_POR_LETRA), "con la mediana, como siempre");
  // Con la mitad de letra, en el mismo ancho entra el doble: todo en un renglón, que pide (18 + 14) × 0,5 = 16.
  const chica = cajaDelCuadro({ ...cuadro, letra: 0.5 }, 1000, POR_TAMANO);
  assert.deepEqual(chica.renglones, ["Mover la puerta 30 cm"]);
  assert.deepEqual([chica.izq, chica.arr, chica.ancho, chica.alto, chica.letra], [100, 100, 200, 20, 0.5], "queda el alto que se le dio");
  // Con el doble, entra la mitad: (200 / 2) − 14 = 86, ocho letras por renglón.
  const grande = cajaDelCuadro({ ...cuadro, letra: 2 }, 1000, POR_TAMANO);
  assert.deepEqual(grande.renglones, ["Mover la", "puerta", "30 cm"]);
  assert.equal(grande.alto, (3 * 18 + 14) * 2, "crece hacia abajo: nunca queda texto escondido");
  assert.equal(cajaDelCuadro({ tipo: "cuadro", trazo: [[0.1, 0.1], [0.11, 0.3]], texto: "a", letra: 0.5 }, 1000, POR_TAMANO).ancho, 30, "lo más angosto también se achica");
  // De sus esquinas se agarra donde se ve, con cualquier letra.
  assert.deepEqual(manijasDe({ ...cuadro, letra: 2 }, 1000, POR_TAMANO).find(m => m.id === "se"), { id: "se", x: 0.3, y: 0.236 });
  // Lo escrito se mide con el tamaño con que se escribe: la letra de la app no crece pareja (más chica, cada
  // letra ocupa en proporción más), y medir con la mediana y multiplicar dejaba lo escrito fuera del cuadro.
  const pedidos = [];
  const despareja = (t, tamano) => { pedidos.push(tamano); return String(t ?? "").length * tamano * (tamano < 10 ? 0.8 : 0.6); };
  const frase = { tipo: "cuadro", trazo: [[0.1, 0.1], [0.3, 0.12]], texto: "Mover la puerta 30 cm hacia el eje B", letra: 0.5 };
  // Con letra de 7, cada una mide 5,6: en 200 − 7 entran 34, y son 36. Con la cuenta desde la mediana (4,2) entraban todas.
  assert.deepEqual(cajaDelCuadro(frase, 1000, despareja).renglones, ["Mover la puerta 30 cm hacia el eje", "B"]);
  assert.ok(pedidos.length > 0 && pedidos.every(t => t === 7), "siempre con el tamaño de esa letra");
  assert.equal(renglonesDe("Mover la puerta 30 cm", 100).length > 1, true, "y sin decir con qué medir, a ojo con la mediana");
  // Un toque con el cuadro de texto da un cuadro cómodo para esa letra.
  assert.deepEqual(cuadroPorDefecto({ x: 0.5, y: 0.5 }, 1000, { letra: 0.5 }), [[0.5, 0.5], [0.62, 0.53]]);
  assert.deepEqual(cuadroPorDefecto({ x: 0.5, y: 0.5 }, 1000, { letra: 1.6 }), [[0.5, 0.5], [0.884, 0.596]]);
  // El texto suelto se toca donde se ve: con letra chica ocupa menos; con grande, más.
  const texto = { tipo: "texto", trazo: [[0.5, 0.5]], texto: "Ojo" };
  assert.equal(LETRA, 18);
  assert.equal(distanciaA(texto, { x: 0.51, y: 0.49 }, 1000), 0);
  assert.ok(Math.abs(distanciaA({ ...texto, letra: 0.35 }, { x: 0.51, y: 0.49 }, 1000) - 3.7) < 1e-6, "la letra muy chica mide 6,3 de alto: ese punto queda 3,7 arriba");
  assert.ok(distanciaA(texto, { x: 0.54, y: 0.475 }, 1000) > 10);
  assert.equal(distanciaA({ ...texto, letra: 1.6 }, { x: 0.54, y: 0.475 }, 1000), 0);
});

test("la letra elegida se ve en el plano y en el PDF, se guarda con la marca y se recuerda en el aparato", () => {
  const capa = leer("../src/modules/observaciones/planos/CapaDeMarcas.jsx");
  assert.match(capa, /fontSize=\{LETRA \* letra\}/);
  assert.match(capa, /strokeWidth=\{\(resaltada \? 7 : 4\) \* letra\}/, "el borde blanco de la letra acompaña su tamaño");
  assert.match(capa, /fontSize=\{LETRA_DEL_CUADRO \* c\.letra\}/);
  assert.match(capa, /y=\{c\.arr \+ \(MARGEN_DEL_CUADRO \+ LETRA_DEL_CUADRO \* 0\.9 \+ i \* RENGLON_DEL_CUADRO\) \* c\.letra\}/);
  const pdf = leer("../src/modules/observaciones/planos/exportarPlano.js");
  assert.match(pdf, /ctx\.font = `700 \$\{LETRA \* letra\}px \$\{LETRA_DE_LA_APP\}`;/);
  assert.match(pdf, /ctx\.font = fuenteDelCuadro\(LETRA_DEL_CUADRO \* c\.letra\);/, "en el papel, lo mismo que en la pantalla");
  assert.match(pdf, /const medir = \(t, tamano = LETRA_DEL_CUADRO\) => \{ ctx\.font = fuenteDelCuadro\(tamano\); return ctx\.measureText\(String\(t \?\? ""\)\)\.width; \};/, "y se mide con ese tamaño");
  const medida = leer("../src/modules/observaciones/planos/medidaDeTexto.js");
  assert.match(medida, /export const fuenteDelCuadro = \(tamano = LETRA_DEL_CUADRO\) => `600 \$\{tamano\}px \$\{LETRA_DE_LA_APP\}`;/);
  assert.match(medida, /export function medirEnPantalla\(texto, tamano = LETRA_DEL_CUADRO\) \{[\s\S]*?const fuente = fuenteDelCuadro\(tamano\);\s*if \(fuente !== puesta\) \{ c\.font = fuente; puesta = fuente; \}/);
  assert.match(leer("../src/modules/observaciones/planos/marcas.js"), /renglonesDe\(marca\.texto, ancho - 2 \* MARGEN_DEL_CUADRO \* letra, texto => medir\(texto, tamano\)\)/);
  // La barra: los cuatro tamaños, cuando se va a escribir o hay algo escrito elegido.
  const barra = leer("../src/modules/observaciones/planos/BarraDeDibujo.jsx");
  assert.match(barra, /\{conLetra && \(\s*<span className="tamano-de-la-letra" role="group" aria-label="Tamaño de la letra"/);
  assert.match(barra, /LETRAS\.map\(\(l, i\) => \(\s*<button key=\{l\.id\} aria-label=\{`Letra \$\{l\.dice\.toLowerCase\(\)\}`\}[^\n]*aria-pressed=\{letra === l\.id\} onClick=\{\(\) => onLetra\?\.\(l\.id\)\}/);
  const sesion = leer("../src/modules/observaciones/planos/useDibujo.js");
  assert.match(sesion, /conLetra: herramienta === "texto" \|\| herramienta === "cuadro" \|\| \(herramienta === ELEGIR && llevaLetra\(formaElegida\)\),/);
  assert.match(sesion, /letra: llevaLetra\(formaElegida\) \? letraDe\(formaElegida\) : letra,/, "con un texto elegido, se ve la suya");
  assert.match(sesion, /if \(!e\.clave\) \{ agregar\(\{ tipo: e\.tipo, trazo: e\.trazo, color, texto: dicho, letra \}\); return; \}/, "lo nuevo sale con la letra elegida");
  assert.match(sesion, /function ponerLetra\(n\) \{[\s\S]*?if \(!f \|\| !llevaLetra\(f\) \|\| letraDe\(f\) === nueva\) return;\s*recordar\(st\.formas\);\s*poner\(st\.formas\.map\(x => \(x\.clave === f\.clave \? \{ \.\.\.x, letra: nueva \} : x\)\)\);/,
    "al texto elegido se le cambia, y se puede deshacer");
  const visor = leer("../src/modules/observaciones/planos/VisorDePlano.jsx");
  assert.match(visor, /const d = useDibujo\(\{ letra: leerLetra\(\) \}\);/);
  assert.match(visor, /letra=\{d\.letra\} conLetra=\{d\.conLetra\}/);
  assert.match(visor, /onLetra=\{n => \{ d\.ponerLetra\(n\); guardarLetra\(n\); \}\}/, "la próxima vez empieza con la última que se usó");
  // La base: se lee, y se guarda solo si no es la mediana.
  const datos = leer("../src/modules/observaciones/planos/datosDePlanos.js");
  assert.match(datos, /const COLUMNAS = "[^"]*,texto,letra,[^"]*";/);
  assert.match(datos, /const letraParaGuardar = m => \(llevaLetra\(m\) && letraDe\(m\) !== 1 \? letraDe\(m\) : null\);/);
  assert.match(datos, /\.\.\.\(letraParaGuardar\(m\) \? \{ letra: letraParaGuardar\(m\) \} : \{\}\),/);
  assert.match(datos, /letra: m\.letra == null \? null : Number\(m\.letra\)/);
  assert.match(datos, /SIN_TABLAS = "Faltan las migraciones 512 a 515 del CDE en esta base\."/);
});

const LA_515 = "../supabase/migrations/515_letra_del_markup.sql";

test("la 515 no toca las tablas de ADMIN, no borra nada y no abre nada a nadie", () => {
  const sql = leer(LA_515).replace(/--.*$/gm, "");
  assert.doesNotMatch(sql, /alter table public\.(?!observacion_marcas\b)/, "solo la tabla de las marcas, que es del CDE");
  assert.doesNotMatch(sql, /\b(drop table|drop column|delete from|truncate)\b/i, "no borra nada");
  assert.doesNotMatch(sql, /\b(create policy|security definer)\b/i, "no abre nada: valen las reglas de la 512");
  assert.match(sql, /add column if not exists letra numeric\(3,2\);/);
  for (const regla of sql.match(/add constraint (\w+)/g)) {
    assert.ok(sql.includes(`drop constraint if exists ${regla.replace("add constraint ", "")};`), `${regla}: se puede correr más de una vez`);
  }
  assert.match(sql.replace(/\s+/g, " "), /check \( letra is null or \(tipo in \('texto', 'cuadro'\) and letra >= 0\.2 and letra <= 4\)\)/, "solo lo escrito tiene letra, y de un tamaño que se puede leer");
  for (const l of LETRAS) assert.ok(l.id >= 0.2 && l.id <= 4 && Math.round(l.id * 100) === l.id * 100, `${l.dice}: entra en la base tal cual`);
  // La función de la revisión nueva es la de la 513, copiando además la letra. Nada más cambia.
  const funcion = texto => { const i = texto.indexOf("create or replace function public.documento_nueva_ronda("); return texto.slice(i, texto.indexOf("$$;", i)); };
  const la513 = funcion(leer(LA_513)), la515 = funcion(leer(LA_515));
  assert.ok(la513.length > 500 && la515.length > 500);
  assert.equal(la515.replace("color, texto, letra, viene_de", "color, texto, viene_de").replace("m.color, m.texto, m.letra,", "m.color, m.texto,"), la513);
  assert.match(la515, /m\.color, m\.texto, m\.letra,\s*m\.id, m\.creado_por, m\.creado_nombre/, "lo que pasa a la revisión siguiente se ve del mismo tamaño");
  assert.match(sql, /revoke all on function public\.documento_nueva_ronda\(bigint, date, bigint, text, bigint\[\]\) from public, anon;/);
  assert.match(sql, /grant execute on function public\.documento_nueva_ronda\(bigint, date, bigint, text, bigint\[\]\) to authenticated, service_role;/);
});

test("al dedo se le perdona más que al lápiz o al mouse: un trazo fino se deja elegir, y no se elige la nube de alrededor", () => {
  assert.equal(perdonAlTocar("touch"), 26);
  for (const tipo of ["pen", "mouse", undefined]) assert.equal(perdonAlTocar(tipo), 14, String(tipo));
  assert.equal(perdonEnLaManija("touch"), 22, "en los puntos de una forma, algo menos: que quede de dónde moverla");
  assert.equal(perdonEnLaManija("pen"), 16.8);
  // Un trazo a mano adentro de una nube, y un toque unos 20 píxeles al costado del trazo.
  const nube = { id: 1, tipo: "nube", trazo: [[0.1, 0.3], [0.6, 0.8]] };
  const aMano = { id: 2, tipo: "lapiz", trazo: [[0.2, 0.5], [0.3, 0.52], [0.4, 0.5]] };
  const toque = { x: 0.3, y: 0.54 };
  assert.ok(distanciaALaTinta(aMano, toque, 1000) > 14 && distanciaALaTinta(aMano, toque, 1000) < 26);
  assert.equal(marcaTocada([nube, aMano], toque, 1000, perdonAlTocar("pen")), nube, "con lo que se le perdona al lápiz, ese toque elige la nube");
  assert.equal(marcaTocada([nube, aMano], toque, 1000, perdonAlTocar("touch")), aMano, "con el dedo, elige el trazo");
  assert.equal(marcaTocada([aMano], toque, 1000, perdonAlTocar("pen")), null);
  assert.equal(marcaTocada([aMano], { x: 0.3, y: 0.56 }, 1000, perdonAlTocar("touch")), null, "pero no desde cualquier lado");

  const visor = leer("../src/modules/observaciones/planos/VisorDePlano.jsx");
  assert.match(visor, /function medidas\(tipo\) \{[\s\S]*?tolerancia: perdonAlTocar\(tipo\) \* porPixel, manija: perdonEnLaManija\(tipo\) \* porPixel, radio: RADIO_DE_LA_GOMA \* porPixel \};/);
  assert.match(visor, /d\.apoyar\(p, medidas\(e\.pointerType\)\);/);
  assert.match(visor, /if \(p\) d\.mover\(p, medidas\(trazo\.current\.tipo\)\);/);
  assert.match(visor, /const tocado = marcaTocada\(visibles, punto, altoDeLaHoja, medidas\(tipo\)\.tolerancia, medirEnPantalla\);/, "fuera del mark-up también: abrir un cambio tocando su dibujo");
  assert.match(visor, /tocarHoja\(e\.clientX, e\.clientY, p\.tipo\);/);
  assert.match(leer("../src/modules/observaciones/planos/useDibujo.js"), /manijaTocada\(f, punto, medidas\.alto, medidas\.manija \?\? medidas\.tolerancia \* 1\.2, medirEnPantalla\)/);
  // Con «El dedo mueve», el dedo igual elige con un toque, y agarra la forma ya elegida; en otro lado mueve el plano.
  assert.match(visor, /if \(dibujando\) \{\s*\/\/[^\n]*\n\s*if \(p\.tipo !== "mouse" && d\.herramienta === ELEGIR && !ocupado && !d\.escribiendo\) elegirConUnToque\(e\.clientX, e\.clientY, p\.tipo\);\s*return;\s*\}/);
  assert.match(visor, /function elegirConUnToque\(cx, cy, tipo\) \{\s*const p = puntoDentro\(lienzo\.current\?\.getBoundingClientRect\(\), cx, cy\);\s*if \(!p\) return;\s*d\.apoyar\(p, medidas\(tipo\)\);\s*d\.soltar\(medidas\(tipo\)\);\s*\}/);
  assert.match(visor, /const agarra = solo && tipo === "touch" && dibujando && !dedoDibuja && !ocupado && !d\.escribiendo && !enUnPin && sobreLaElegida\(e\);/);
  assert.match(visor, /const f = d\.herramienta === ELEGIR \? d\.formaElegida : null;[\s\S]*?return !!manijaTocada\(f, p, m\.alto, m\.manija, medirEnPantalla\) \|\| distanciaALaTinta\(f, p, m\.alto, medirEnPantalla\) <= m\.tolerancia;/,
    "sobre su trazo o sus puntos; adentro de una nube elegida el dedo sigue moviendo el plano");
});

test("el trazo a mano alzada elegido se ve —con un marco— y se estira de las esquinas de ese marco", () => {
  const aMano = { clave: "m", tipo: "lapiz", trazo: [[0.2, 0.3], [0.1, 0.1], [0.4, 0.2]], color: "#DC2626" };
  assert.deepEqual(marcoDe(aMano), { izq: 0.1, arr: 0.1, der: 0.4, aba: 0.3 });
  for (const otra of [RECT, LINEA, { tipo: "texto", trazo: [[0.5, 0.5]], texto: "Ojo" }, { tipo: "lapiz", trazo: [[0.5, 0.5]] }, null]) assert.equal(marcoDe(otra), null);
  // La esquina va adonde se la lleva y la opuesta se queda: todo el trazo se agranda o se achica con ella.
  const grande = estirarForma(aMano, "se", { x: 0.7, y: 0.5 }, 1000);
  assert.deepEqual(grande.trazo, [[0.3, 0.5], [0.1, 0.1], [0.7, 0.3]]);
  assert.deepEqual(marcoDe(grande), { izq: 0.1, arr: 0.1, der: 0.7, aba: 0.5 });
  assert.equal(grande.color, "#DC2626");
  assert.deepEqual(estirarForma(aMano, "no", { x: 0.25, y: 0.2 }, 1000).trazo, [[0.3, 0.3], [0.25, 0.2], [0.4, 0.25]]);
  assert.equal(estirarForma(aMano, "se", { x: 0.4, y: 0.3 }, 1000), aMano, "sin llevarla a ningún lado, es la misma");
  // No se da vuelta ni desaparece: cruzando a la esquina opuesta, queda chiquito y del mismo lado.
  const cruzada = estirarForma(aMano, "se", { x: 0, y: 0 }, 1000);
  assert.ok(cruzada.trazo.every(([x, y]) => x >= 0.1 && x <= 0.105 && y >= 0.1 && y <= 0.105), JSON.stringify(cruzada.trazo));
  assert.ok(cruzada.trazo[0][0] > cruzada.trazo[1][0] && cruzada.trazo[0][1] > cruzada.trazo[1][1], "el primer punto sigue abajo y a la derecha del segundo");
  // No se sale de la hoja.
  assert.ok(estirarForma(aMano, "se", { x: 1.4, y: 1.7 }, 1000).trazo.every(([x, y]) => x >= 0 && x <= 1 && y >= 0 && y <= 1));
  assert.deepEqual(marcoDe(estirarForma(aMano, "se", { x: 1.4, y: 1.7 }, 1000)), { izq: 0.1, arr: 0.1, der: 1, aba: 1 });
  // Un trazo derecho, sin alto, se estira solo a lo largo.
  const derecho = { tipo: "lapiz", trazo: [[0.1, 0.5], [0.2, 0.5], [0.3, 0.5]] };
  assert.deepEqual(estirarForma(derecho, "ne", { x: 0.5, y: 0.9 }, 1000).trazo, [[0.1, 0.5], [0.3, 0.5], [0.5, 0.5]]);
  assert.equal(manijaTocada(aMano, { x: 0.405, y: 0.295 }, 1000, 22), "se");
  assert.equal(manijaTocada(aMano, { x: 0.25, y: 0.2 }, 1000, 22), null, "lejos de las esquinas, se mueve");
  // Lo estirado se guarda como cualquier forma que cambió.
  const guardado = formaDe({ id: 9, ...aMano });
  assert.deepEqual(cambiosDelDibujo([guardado], [estirarForma(guardado, "se", { x: 0.7, y: 0.5 }, 1000)]).cambiadas.map(f => f.id), [9]);

  const visor = leer("../src/modules/observaciones/planos/VisorDePlano.jsx");
  assert.match(visor, /const marcoDeLaElegida = dibujando && d\.herramienta === ELEGIR \? marcoDe\(d\.formaElegida\) : null;/);
  assert.match(visor, /\{marcoDeLaElegida && \(\s*<div className="marco-de-la-elegida"[^\n]*left: `\$\{marcoDeLaElegida\.izq \* 100\}%`, top: `\$\{marcoDeLaElegida\.arr \* 100\}%`,/);
  assert.match(visor, /manijas\.length \? "Arrastrala para moverla; de sus puntos se estira\." : "Arrastrala para moverla\. El tamaño se cambia con «Letra»\."/);
});

test("el pin recién puesto ya es un pin: redondo, con su borde y con el número que le va a tocar", () => {
  const visor = leer("../src/modules/observaciones/planos/VisorDePlano.jsx");
  const pin = visor.slice(visor.indexOf('<div className="pin-nuevo"'), visor.indexOf("</div>", visor.indexOf('<div className="pin-nuevo"')));
  assert.ok(pin.length > 100);
  assert.doesNotMatch(pin, /dashed/, "el borde a rayas sobre un círculo, en el iPad se veía como una mancha");
  assert.match(pin, /width: 32, height: 32, boxSizing: "border-box", borderRadius: "50%", background: COLOR_DEL_ESTADO\.abierta, color: "#fff", border: "3px solid #fff"/);
  assert.match(pin, /pointerEvents: "none"/, "no tapa el toque que lo corre");
  assert.match(pin, /\{Object\.keys\(numero\)\.length \+ 1\}$/);
  // El número que muestra es el que va a tener: las observaciones se numeran en el orden en que se marcaron.
  assert.equal(Object.keys(numerosDeObservaciones(MARCAS)).length + 1, numerosDeObservaciones([...MARCAS, { id: 9999, observacion_id: 9999, created_at: "2099-01-01T00:00:00Z" }])[9999]);
});

test("«Empezar una recorrida» lleva a la solapa donde está su formulario: desde «Planos» parecía que no hacía nada", () => {
  const modulo = leer("../src/modules/observaciones/ModuloObservaciones.jsx");
  assert.match(modulo, /const empezarUna = \(\) => \{ setSolapa\("observaciones"\); setNuevaRec\(\{ fecha: hoyISO, tipo: enPunchList \? ENTREGA : "interna", participantes: "", nota: "" \}\); \};/);
  assert.match(modulo, /onClick=\{empezarUna\}>\s*<Plus size=\{13\} \/> \{dice\.empezar\}/);
  assert.match(modulo, /: \{ volver: "Observaciones", anotar: "Observación", empezar: "Empezar una recorrida", verCerradas: "Ver también las cerradas" \};/, "en Observaciones se sigue llamando igual");
  // El formulario de la recorrida y sus fichas están en esa solapa, y en ninguna otra.
  const desde = modulo.indexOf('{solapa === "observaciones" && (<>');
  assert.ok(desde > 0 && modulo.indexOf("{nuevaRec && (") > desde && modulo.indexOf('"Empezar la recorrida"}</Button>') > desde);
  // El de la observación nueva está arriba de las solapas: se ve desde cualquiera.
  assert.ok(modulo.indexOf("{nueva && (") > 0 && modulo.indexOf("{nueva && (") < modulo.indexOf('[["observaciones", "Observaciones"]'));
});

test("en el teléfono las pestañas de Observaciones se ven completas: de a dos por fila, sin partirse ni salirse de la pantalla", () => {
  const modulo = leer("../src/modules/observaciones/ModuloObservaciones.jsx");
  const hoja = leer("../src/theme/tokens.css");

  // LA FILA. Lleva su clase y nada de estilo puesto a mano: uno puesto en el botón le gana a la clase, y la regla
  // del teléfono no se aplicaría. Cuál está elegida lo dice `aria-current`.
  const desde = modulo.indexOf('<div className="obs-solapas">');
  const fila = modulo.slice(desde, modulo.indexOf("</div>", desde));
  assert.ok(desde > 0 && fila.length > 0 && modulo.indexOf('{solapa === "avance" && (') > desde, "la fila de pestañas está, antes de lo que muestra cada una");
  assert.doesNotMatch(fila, /style=/, "ni la fila ni sus botones llevan estilo puesto");
  // Cada botón: su nombre y, si algo espera ahí a quien mira, el número (dicho entero para quien no ve la pantalla).
  assert.match(fila, /<button key=\{id\} type="button" aria-current=\{solapa === id \? "true" : undefined\} onClick=\{\(\) => setSolapa\(id\)\}\s*aria-label=\{esperan \? `\$\{label\}, \$\{teEsperanDice\(esperan\)\}` : undefined\}>\s*\{label\}\s*\{esperan > 0 && <span className="esperan">\{esperan > 99 \? "99\+" : esperan\}<\/span>\}\s*<\/button>/);
  // Las cinco, con su nombre entero y en su orden; «Planos» y «Consultas» (la A, 14/12/2026), solo con el permiso del CDE.
  assert.match(fila, /\[\["observaciones", "Observaciones"\], \.\.\.\(conPlanos \? \[\["planos", "Planos"\]\] : \[\]\), \["avance", "Fotos de avance"\], \["entregas", "Para aprobar"\],\s*\.\.\.\(conConsultas \? \[\["consultas", "Consultas", esperanPor\[lead\.id\] \|\| 0\]\] : \[\]\)\]/);
  assert.match(modulo, /const conConsultas = conPlanos && !!consultas;/, "sin el CDE no hay pestaña «Consultas»");
  assert.equal(modulo.split('className="obs-solapas"').length, 2, "una sola fila de pestañas");

  // SUS REGLAS, en la hoja de la app.
  const reglas = hoja.slice(hoja.indexOf("/* LAS PESTAÑAS DE OBSERVACIONES"), hoja.indexOf("/* Los botones de un modal"));
  assert.ok(reglas.length > 0, "las reglas de las pestañas están en la hoja, antes de las de los modales");
  const [grande, telefono] = reglas.split("@media (max-width: 480px) {");
  assert.ok(telefono, "hay una regla para el teléfono");
  const regla = (donde, selector) => {
    const i = donde.indexOf(`${selector} {`);
    assert.ok(i >= 0, `falta la regla de ${selector}`);
    return donde.slice(i, donde.indexOf("}", i));
  };

  // En la computadora y en el iPad: una fila con la elegida subrayada, como siempre.
  assert.match(regla(grande, ".obs-solapas"), /display: flex;/);
  assert.match(regla(grande, ".obs-solapas"), /border-bottom: 1px solid var\(--border\)/);
  assert.match(regla(grande, '.obs-solapas button[aria-current="true"]'), /border-bottom-color: var\(--brand\); color: var\(--brand\); font-weight: 600;/);
  // Y si no entran, la que sobra baja entera a otra fila: a ninguna se le parte el nombre ni se sale de la pantalla.
  assert.match(regla(grande, ".obs-solapas"), /flex-wrap: wrap;/);
  assert.match(regla(grande, ".obs-solapas button"), /white-space: nowrap;/);

  // En el teléfono: de a dos por fila, las dos del mismo ancho, y altas para el dedo.
  assert.match(regla(telefono, ".obs-solapas"), /display: grid; grid-template-columns: 1fr 1fr;/);
  const boton = regla(telefono, ".obs-solapas button");
  assert.match(boton, /min-width: 0;/, "ninguna ensancha su columna");
  assert.ok(Number(/min-height: (\d+)px;/.exec(boton)?.[1]) >= 38, "alto para acertarle con el dedo");
  assert.match(boton, /border-bottom: none;/, "en el teléfono no va subrayada");
  assert.match(regla(telefono, '.obs-solapas button[aria-current="true"]'), /background: var\(--surface\);/, "la elegida se distingue por su fondo");
  // Con el CDE son cinco y sin él, tres: la última ocupa su fila entera.
  assert.match(regla(telefono, ".obs-solapas button:last-child:nth-child(odd)"), /grid-column: 1 \/ -1;/);
  // El número de lo que espera en una pestaña va en su clase, no en un estilo puesto en el botón.
  assert.match(regla(grande, ".obs-solapas button .esperan"), /background: var\(--brand\); color: #fff;/);
  // No se deslizan de lado: una fila que se desliza deja la última cortada, que era lo que no se veía completo.
  assert.doesNotMatch(reglas.replace(/\/\*[\s\S]*?\*\//g, ""), /overflow/);
});


test("en el teléfono, lo abierto sobre el plano ocupa lo que necesite: la observación nueva no se llena por una ventanita", () => {
  const visor = leer("../src/modules/observaciones/planos/VisorDePlano.jsx");
  // En una pantalla grande, como siempre: abajo del plano y hasta la mitad de su alto, para que el plano se siga viendo.
  assert.match(visor, /const panel = \{ position: "absolute", right: 10, bottom: 10, left: 10, maxWidth: 560, marginLeft: "auto", maxHeight: "52%", overflow: "auto",/);
  // En una chica, la mitad del alto del plano son unos 250 píxeles (de 667, la barra de arriba se lleva 190) y la
  // observación nueva mide más de 550: va sobre todo el visor, hasta casi la pantalla entera. Lo demás no cambia:
  // sigue abajo, y si ni así entra se desliza por dentro.
  assert.match(visor, /const panelEnPantallaChica = \{ \.\.\.panel, position: "fixed", maxHeight: "calc\(100% - 20px\)" \};/);
  assert.ok(Math.round((667 - 190) * 0.52) < 550 && 667 - 20 > 550, "la cuenta que lo explica");
  // Chica es angosta o baja: el teléfono, parado o acostado. El iPad no: ni parado (768 × 1024) ni acostado (1024 × 768).
  const ANGOSTO = Number(/const ANGOSTO = (\d+);/.exec(visor)?.[1]), BAJA = Number(/const BAJA = (\d+);/.exec(visor)?.[1]);
  const chica = (ancho, alto) => ancho < ANGOSTO || alto < BAJA;
  assert.match(visor, /const \[chica, setChica\] = useState\(\(\) => window\.innerWidth < ANGOSTO \|\| window\.innerHeight < BAJA\);/);
  for (const [ancho, alto] of [[320, 568], [360, 740], [375, 667], [390, 844], [430, 932], [667, 375], [844, 390], [932, 430]]) assert.ok(chica(ancho, alto), `${ancho} × ${alto} es un teléfono`);
  for (const [ancho, alto] of [[768, 1024], [1024, 768], [820, 1180], [1180, 820], [1280, 800], [1440, 900]]) assert.ok(!chica(ancho, alto), `${ancho} × ${alto} no es un teléfono`);
  // Se vuelve a medir al girar el teléfono o al cambiar el tamaño de la ventana, junto con lo demás.
  assert.match(visor, /setAngosto\(es\);\s*setParada\(window\.innerHeight > window\.innerWidth\);\s*setChica\(es \|\| window\.innerHeight < BAJA\);/);
  // Y es la misma caja de siempre, con otro tamaño: lo que se estaba escribiendo no se pierde al girar.
  assert.match(visor, /<div className="panel-del-plano" style=\{chica \? panelEnPantallaChica : panel\}>\s*\{!enLaLista && hueco\}/);
});
