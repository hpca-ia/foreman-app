// LAS MARCAS DE UNA OBSERVACIÓN: reglas y dibujo, sin pantalla ni base.
//
// Hernán, 9/12/2026: «Planos y documentos son un módulo, en donde solo se ven
// planos en su versión más actualizada. El otro módulo es Observaciones, en
// donde se ponen pins o se hace mark up de planos y PDFs o fotos». Cada marca
// es de una observación de obra (la de ADMIN): un pin o un dibujo —nube,
// flecha, lápiz, rectángulo, texto— sobre la hoja de un documento o sobre una
// foto. Dónde está lo guarda la migración 512 (`observacion_marcas`), con el
// punto y el trazo de 0 a 1 sobre la hoja: así no depende del zoom ni de la
// pantalla.
//
// Y: «los planos que tienen las observaciones o pins se pueden copiar, con una
// nueva rev y nueva fecha, para futuras revisiones» (eligió la A). Cada
// documento tiene en Observaciones su revisión 1, 2…; al abrir la siguiente,
// la anterior queda como estaba ese día y lo pendiente pasa a la nueva.
//
// Después (9/12/2026): «los pines y observaciones escritas van de la mano.
// Markup puede ser observaciones de un plano para generar cambios en plano o
// dibujo» (migración 513). En el plano, un pin es de una observación de obra y
// un dibujo es de un CAMBIO que se le pide al plano (M1, M2…): pendiente,
// incorporado en una versión nueva, o descartado con su motivo. Sobre una foto,
// el dibujo sigue siendo de su observación. Y todo se ve en el plano y en lista.
//
// Y al probarlo (10/12/2026, migración 514): «las observaciones escritas no
// necesariamente son referentes a un pin. Pueden ser referentes a algo general
// como limpieza»: la observación GENERAL está en la lista del plano, con su
// número, y no tiene un punto. Y del mark-up: «quiero poder hacer líneas
// rectas, borrar con borrador y editar sus formas, cuadros de texto aparte del
// texto normal»: la línea y el cuadro de texto están acá; elegir, mover,
// cambiar el tamaño y el borrador, en edicion.js.

/** Lo que sigue pendiente: lo verificado y lo anulado ya no molestan. Igual que ABIERTAS_OBS de ADMIN. */
export const PENDIENTES = ["abierta", "en_proceso", "resuelta"];

/** El color de cada estado en el plano. Lo anulado no se ve. */
// `en_espera` no es un estado de una observación: es el color de un punto del punch list EN ESPERA DE CONFIRMACIÓN
// (entrega/estadosDelPunto.js), para su número en la matriz del PDF y su pin en las hojas de plano de ese PDF.
export const COLOR_DEL_ESTADO = { abierta: "#C0392B", en_proceso: "#D97706", resuelta: "#2563EB", verificada: "#15803D", en_espera: "#7E22CE" };

/** Los estados de un cambio al plano, y su color: violeta lo pendiente, verde lo incorporado, gris lo descartado. */
export const ESTADOS_DEL_CAMBIO = {
  pendiente: { label: "Pendiente", color: "#7C3AED" },
  incorporado: { label: "Incorporado", color: "#15803D" },
  descartado: { label: "Descartado", color: "#6B7280" },
};
export const COLOR_DEL_CAMBIO = Object.fromEntries(Object.entries(ESTADOS_DEL_CAMBIO).map(([k, v]) => [k, v.color]));

/** ¿Es una marca de un cambio al plano (y no de una observación)? */
export const esDeCambio = marca => marca?.cambio_id != null;

/** «M3»: el número de un cambio en su documento. */
export const etiquetaDeCambio = cambio => (cambio?.numero ? `M${cambio.numero}` : "M");

/** ¿Es una observación general, sin un punto en el plano? */
export const esGeneral = marca => marca?.tipo === "general";
/** Lo que no se dibuja en la capa: el pin es un botón y la general no tiene lugar. */
const sinDibujo = marca => marca?.tipo === "pin" || esGeneral(marca);

/** Las herramientas para dibujar, en el orden en que se ofrecen. */
export const HERRAMIENTAS = [
  { id: "nube", dice: "Nube" },
  { id: "flecha", dice: "Flecha" },
  { id: "linea", dice: "Línea recta" },
  { id: "lapiz", dice: "Lápiz" },
  { id: "rect", dice: "Rectángulo" },
  { id: "texto", dice: "Texto" },
  { id: "cuadro", dice: "Cuadro de texto" },
];
export const DIBUJOS = HERRAMIENTAS.map(h => h.id);
/** Además de dibujar: elegir una forma para moverla o cambiarla, y el borrador. */
export const ELEGIR = "elegir";
export const GOMA = "goma";
/** Hasta dónde llega lo escrito: un texto suelto es un renglón; el cuadro, un párrafo (lo que deja la base: 514). */
export const LARGO_DEL_TEXTO = { texto: 200, cuadro: 2000 };

/** Los colores para dibujar. */
export const COLORES = [
  { id: "#DC2626", dice: "Rojo" },
  { id: "#2563EB", dice: "Azul" },
  { id: "#16A34A", dice: "Verde" },
  { id: "#111827", dice: "Negro" },
];

/**
 * La capa del dibujo mide 1000 de ancho y lo que toque de alto: así una línea
 * tiene el mismo grueso en una hoja apaisada y en una foto parada.
 */
export const ANCHO_DE_LA_CAPA = 1000;
export const altoDeLaCapa = proporcion => ANCHO_DE_LA_CAPA * (Number(proporcion) > 0 ? Number(proporcion) : 1);
/** El grueso del trazo y el tamaño de la letra, en unidades de la capa. */
export const GRUESO = 3;
export const LETRA = 18;
/** El cuadro de texto: su letra, el alto de cada renglón, su margen y lo más angosto que puede ser. */
export const LETRA_DEL_CUADRO = 14;
export const RENGLON_DEL_CUADRO = 18;
export const MARGEN_DEL_CUADRO = 7;
export const ANCHO_MINIMO_DEL_CUADRO = 60;
/**
 * Los tamaños de letra del texto y del cuadro de texto (Hernán, 11/12/2026:
 * «dependiendo del tamaño del plano, escoger el tipo de letra»). Lo escrito va
 * sobre el papel: crece y se achica con la hoja. En un plano grande, que se
 * mira de cerca, la letra mediana tapa el dibujo: para eso están las chicas.
 * Cada tamaño es tantas veces la mediana, que es la de siempre.
 */
export const LETRAS = [
  { id: 0.35, dice: "Muy chica" },
  { id: 0.6, dice: "Chica" },
  { id: 1, dice: "Mediana" },
  { id: 1.6, dice: "Grande" },
];
/** Cuántas veces la mediana mide la letra de una marca. Sin anotar —lo escrito antes de que se pudiera elegir—, es la mediana. */
export const letraDe = marca => { const n = Number(marca?.letra); return n >= 0.2 && n <= 4 ? n : 1; };
/** ¿Es una marca que se escribe? Solo esas tienen tamaño de letra. */
export const llevaLetra = marca => marca?.tipo === "texto" || marca?.tipo === "cuadro";
/**
 * Cuánto se perdona al tocar un dibujo, en píxeles de la pantalla. El dedo tapa
 * lo que toca y apunta peor que el lápiz o el mouse: con lo mismo que ellos, un
 * trazo fino casi nunca se dejaba elegir.
 */
export const perdonAlTocar = tipo => (tipo === "touch" ? 26 : 14);
/**
 * Y en los puntos de donde se estira una forma. Con el dedo, algo menos que al
 * tocar la forma: en una forma chica tiene que quedar de dónde agarrarla para
 * moverla sin estirarla.
 */
export const perdonEnLaManija = tipo => (tipo === "touch" ? 22 : 16.8);

const redondear = n => Math.round(n * 100000) / 100000;
const entre01 = n => Math.max(0, Math.min(1, Number(n) || 0));
const r1 = n => Math.round(n * 10) / 10;

/**
 * El punto tocado, de 0 a 1 sobre la hoja: así no depende del zoom ni de la
 * pantalla. null si se tocó afuera de la hoja.
 * @param rect  lo que da getBoundingClientRect() de la hoja dibujada
 */
export function puntoEn(rect, clientX, clientY) {
  if (!rect || !(rect.width > 0) || !(rect.height > 0)) return null;
  const x = (clientX - rect.left) / rect.width;
  const y = (clientY - rect.top) / rect.height;
  if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return null;
  return { x: redondear(x), y: redondear(y) };
}

/** Lo mismo, pero el trazo que se sale de la hoja queda en su borde: dibujando, el dedo se pasa. */
export function puntoDentro(rect, clientX, clientY) {
  if (!rect || !(rect.width > 0) || !(rect.height > 0)) return null;
  return { x: redondear(entre01((clientX - rect.left) / rect.width)), y: redondear(entre01((clientY - rect.top) / rect.height)) };
}

/**
 * Dónde está la hoja para un trazo que ya empezó. Si desde que se apoyó el plano
 * se desplazó (la mano apoyada mientras dibuja el lápiz, la rueda del ratón), la
 * hoja se sigue: lo dibujado queda bajo la punta. Si lo que pasó es que algo de
 * la pantalla cambió de alto (un cartel, la barra en un teléfono), no: el trazo
 * no pega un salto. Si cambió el zoom, vale lo que se ve ahora.
 * @param alApoyar  { left, top, width, height, scrollLeft, scrollTop }: la hoja y el marco al apoyar
 * @param ahora     el rectángulo de la hoja ahora
 * @param marco     { scrollLeft, scrollTop }: cuánto está desplazado el plano ahora
 */
export function hojaDelTrazo(alApoyar, ahora, marco) {
  if (!alApoyar) return ahora || null;
  if (ahora && Math.abs(ahora.width - alApoyar.width) > 0.5) return ahora;
  return {
    left: alApoyar.left - ((marco?.scrollLeft || 0) - (alApoyar.scrollLeft || 0)),
    top: alApoyar.top - ((marco?.scrollTop || 0) - (alApoyar.scrollTop || 0)),
    width: alApoyar.width, height: alApoyar.height,
  };
}

/** ¿Fue un toque, y no un arrastre? Se movió menos de 8 píxeles y duró menos de lo que dura un toque. */
export const esToque = (inicio, fin, ms = 600) =>
  !!inicio && !!fin && Math.hypot(fin.x - inicio.x, fin.y - inicio.y) < 8 && (fin.t - inicio.t) < ms;

/** El zoom, entre 1 (la hoja entera a lo ancho) y 8. */
export const zoomEntre = z => Math.max(1, Math.min(8, Math.round((Number(z) || 1) * 100) / 100));

/**
 * Dónde dejar el desplazamiento para que, al cambiar el zoom, el punto que
 * está bajo los dedos —o en el medio de la pantalla— se quede quieto. Si los
 * dedos además se corrieron (de `cx, cy` a `ax, ay`), el plano los sigue.
 * @param cx, cy  ese punto, medido desde la esquina del marco
 */
export function desplazamientoAl({ viejo, nuevo, scrollLeft = 0, scrollTop = 0, cx = 0, cy = 0, ax = cx, ay = cy }) {
  const f = (Number(nuevo) || 1) / (Number(viejo) || 1);
  return { left: Math.max(0, (scrollLeft + cx) * f - ax), top: Math.max(0, (scrollTop + cy) * f - ay) };
}

/** Así informa la Mac una muesca lenta de una rueda común: 4 píxeles y un pico. Las rápidas llegan como múltiplos. */
const MUESCA_DE_MAC = 4.000244140625;
/**
 * LA RUEDA DEL MOUSE ACERCA Y ALEJA (Hernán, 10/12/2026: «hacer zoom in y out
 * con el mouse»). Por cuánto se multiplica el zoom con un movimiento de la
 * rueda, o de dos dedos en el panel táctil. Hacia adelante (deltaY negativo)
 * acerca; hacia atrás, aleja lo mismo.
 * - Una muesca de una rueda común cambia siempre algo que se nota, un 10 % o
 *   más, aunque la computadora la informe con un número chico.
 * - Dos dedos en el panel táctil, o un mouse sin muescas, mandan muchos
 *   movimientos chicos: cada uno cambia en proporción a lo que se movió.
 * - El pellizco del panel táctil llega como rueda con Ctrl, y cambia más rápido.
 * Ningún movimiento solo lleva el zoom a más del doble ni a menos de la mitad.
 * @param deltaMode  0 píxeles, 1 renglones, 2 páginas (como lo dice el navegador)
 */
export function factorDeLaRueda({ deltaY = 0, deltaMode = 0, ctrlKey = false } = {}) {
  const dy = Number(deltaY) || 0;
  if (!dy) return 1;
  const tam = Math.abs(dy) * (deltaMode === 1 ? 40 : deltaMode === 2 ? 800 : 1);
  const muesca = deltaMode !== 0 || tam % MUESCA_DE_MAC === 0 || tam >= 50;
  const paso = Math.min(1, muesca ? Math.max(0.14, tam * 0.003) : tam * (ctrlKey ? 0.01 : 0.003));
  return 2 ** (dy < 0 ? paso : -paso);
}

/**
 * NÍTIDO CON ZOOM: el pedazo de la hoja que se ve en pantalla, de 0 a 1, con
 * un margen para que al correrse un poco no se note el borde. null si no hace
 * falta volver a dibujarlo: la hoja entera ya tiene los píxeles que muestra la
 * pantalla.
 * @param lienzo         { ancho, alto } de la hoja en pantalla (px de CSS)
 * @param vista          { izq, arr, ancho, alto } lo que se ve de esa hoja (px de CSS)
 * @param anchoDibujado  a cuántos píxeles se dibujó la hoja entera
 */
export function pedazoVisible({ lienzo, vista, densidad = 1, anchoDibujado = 0, margen = 0.1 }) {
  if (!(lienzo?.ancho > 0) || !(lienzo?.alto > 0) || !vista || !(anchoDibujado > 0)) return null;
  if (lienzo.ancho * densidad <= anchoDibujado * 1.15) return null;
  const mx = vista.ancho * margen, my = vista.alto * margen;
  const x0 = Math.max(0, vista.izq - mx), y0 = Math.max(0, vista.arr - my);
  const x1 = Math.min(lienzo.ancho, vista.izq + vista.ancho + mx), y1 = Math.min(lienzo.alto, vista.arr + vista.alto + my);
  if (x1 <= x0 || y1 <= y0) return null;
  return { x: x0 / lienzo.ancho, y: y0 / lienzo.alto, w: (x1 - x0) / lienzo.ancho, h: (y1 - y0) / lienzo.alto, anchoDeseado: lienzo.ancho * densidad };
}

// ── El trazo ─────────────────────────────────────────────────────────────────

/**
 * Lo que se guarda de un dibujo: los puntos de 0 a 1, redondeados, y sin los
 * que no agregan nada (el lápiz manda decenas por segundo).
 * @returns [[x, y], …] o null si el dibujo no alcanza a ser uno
 */
export function trazoParaGuardar(tipo, puntos = []) {
  const ps = (Array.isArray(puntos) ? puntos : [])
    .filter(p => p && Number.isFinite(Number(p.x ?? p[0])) && Number.isFinite(Number(p.y ?? p[1])))
    .map(p => [redondear(entre01(p.x ?? p[0])), redondear(entre01(p.y ?? p[1]))]);
  if (!ps.length) return null;
  if (tipo === "texto") return [ps[0]];
  if (tipo === "lapiz") {
    const quedan = [ps[0]];
    for (const p of ps.slice(1)) {
      const u = quedan[quedan.length - 1];
      if (Math.hypot(p[0] - u[0], p[1] - u[1]) >= 0.0015) quedan.push(p);
    }
    if (quedan.length === 1 && ps.length > 1) quedan.push(ps[ps.length - 1]);
    return quedan.length >= 2 ? quedan.slice(0, 2000) : null;
  }
  if (["nube", "rect", "flecha", "linea", "cuadro"].includes(tipo)) {
    const a = ps[0], b = ps[ps.length - 1];
    return Math.hypot(b[0] - a[0], b[1] - a[1]) >= 0.006 ? [a, b] : null;
  }
  return null;
}

/** Dónde va el número de un dibujo: arriba a la izquierda de una nube, un rectángulo o un cuadro de texto; en la cola de una flecha; al empezar la línea, el lápiz o el texto. */
export function anclaDe(tipo, trazo = []) {
  const t = Array.isArray(trazo) ? trazo : [];
  if (!t.length) return null;
  if (tipo === "nube" || tipo === "rect" || tipo === "cuadro") {
    const [a, b = a] = t;
    return { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]) };
  }
  return { x: t[0][0], y: t[0][1] };
}

const enCapa = (p, alto) => [Number(p[0]) * ANCHO_DE_LA_CAPA, Number(p[1]) * alto];
const par = ([x, y]) => `${r1(x)},${r1(y)}`;

/** La nube de revisión: un rectángulo hecho de arcos hacia afuera, como en el CAD. */
export function caminoDeNube(a, b, alto) {
  const [x1, y1] = enCapa(a, alto), [x2, y2] = enCapa(b, alto);
  const izq = Math.min(x1, x2), der = Math.max(x1, x2), arr = Math.min(y1, y2), aba = Math.max(y1, y2);
  if (der - izq < 1 || aba - arr < 1) return "";
  const paso = Math.max(6, Math.min(26, Math.min(der - izq, aba - arr) / 2));
  // Se recorre en el sentido del reloj; con el arco también en ese sentido, cada bulto sale hacia afuera.
  const esquinas = [[izq, arr], [der, arr], [der, aba], [izq, aba], [izq, arr]];
  let d = `M${par(esquinas[0])}`;
  for (let i = 0; i < 4; i += 1) {
    const [ax, ay] = esquinas[i], [bx, by] = esquinas[i + 1];
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / paso));
    const radio = r1((Math.hypot(bx - ax, by - ay) / n) * 0.6);
    for (let k = 1; k <= n; k += 1) d += ` A${radio},${radio} 0 0 1 ${par([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n])}`;
  }
  return `${d} Z`;
}

/** La flecha: la línea y su punta, que apunta a lo que se marca. */
export function caminoDeFlecha(a, b, alto) {
  const [x1, y1] = enCapa(a, alto), [x2, y2] = enCapa(b, alto);
  const largo = Math.hypot(x2 - x1, y2 - y1);
  if (largo < 1) return "";
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const punta = Math.min(24, Math.max(8, largo * 0.3));
  const h1 = [x2 - punta * Math.cos(ang - 0.45), y2 - punta * Math.sin(ang - 0.45)];
  const h2 = [x2 - punta * Math.cos(ang + 0.45), y2 - punta * Math.sin(ang + 0.45)];
  return `M${par([x1, y1])} L${par([x2, y2])} M${par(h1)} L${par([x2, y2])} L${par(h2)}`;
}

/** La línea recta: de un punto al otro. */
export function caminoDeLinea(a, b, alto) {
  const [x1, y1] = enCapa(a, alto), [x2, y2] = enCapa(b, alto);
  if (Math.hypot(x2 - x1, y2 - y1) < 1) return "";
  return `M${par([x1, y1])} L${par([x2, y2])}`;
}

export function caminoDeRect(a, b, alto) {
  const [x1, y1] = enCapa(a, alto), [x2, y2] = enCapa(b, alto);
  if (Math.abs(x2 - x1) < 1 || Math.abs(y2 - y1) < 1) return "";
  return `M${par([Math.min(x1, x2), Math.min(y1, y2)])} H${r1(Math.max(x1, x2))} V${r1(Math.max(y1, y2))} H${r1(Math.min(x1, x2))} Z`;
}

/** El lápiz, suavizado: curvas que pasan por el medio de cada tramo. */
export function caminoDeLapiz(puntos = [], alto) {
  const p = (Array.isArray(puntos) ? puntos : []).map(q => enCapa(q, alto));
  if (!p.length) return "";
  if (p.length === 1) return `M${par(p[0])} l0.1,0`;
  let d = `M${par(p[0])}`;
  for (let i = 1; i < p.length - 1; i += 1) d += ` Q${par(p[i])} ${par([(p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2])}`;
  return `${d} L${par(p[p.length - 1])}`;
}

/** El camino de SVG de cualquier dibujo. El texto y el cuadro de texto no tienen camino: se escriben (cajaDelCuadro). */
export function caminoDe(marca, alto) {
  const t = Array.isArray(marca?.trazo) ? marca.trazo : [];
  if (!t.length) return "";
  if (marca.tipo === "nube") return caminoDeNube(t[0], t[t.length - 1], alto);
  if (marca.tipo === "flecha") return caminoDeFlecha(t[0], t[t.length - 1], alto);
  if (marca.tipo === "linea") return caminoDeLinea(t[0], t[t.length - 1], alto);
  if (marca.tipo === "rect") return caminoDeRect(t[0], t[t.length - 1], alto);
  if (marca.tipo === "lapiz") return caminoDeLapiz(t, alto);
  return "";
}

// ── El cuadro de texto ───────────────────────────────────────────────────────

/**
 * Cuánto mide un texto, a ojo, en unidades de la capa. Sirve donde no hay
 * pantalla; en la pantalla y en el PDF se mide de verdad (medidaDeTexto.js).
 * @param tamano  el tamaño de la letra con que se escribe, en unidades de la capa
 */
export const medirAOjo = (texto, tamano = LETRA_DEL_CUADRO) => String(texto ?? "").length * tamano * 0.56;

/**
 * Lo escrito, partido en renglones que entran en ese ancho: por palabras, y
 * una palabra más larga que el cuadro, por letras. Un Enter es un renglón.
 * @param medir  (texto) → su ancho en unidades de la capa
 */
export function renglonesDe(texto, ancho, medir = medirAOjo) {
  const cabe = t => medir(t) <= ancho;
  const renglones = [];
  for (const parrafo of String(texto ?? "").replace(/\r/g, "").split("\n")) {
    let actual = "";
    for (const palabra of parrafo.split(/\s+/).filter(Boolean)) {
      const junto = actual ? `${actual} ${palabra}` : palabra;
      if (cabe(junto)) { actual = junto; continue; }
      if (actual) renglones.push(actual);
      let resto = palabra;
      while (resto.length > 1 && !cabe(resto)) {
        // Lo más que entra de la palabra, buscando por mitades.
        let desde = 1, hasta = resto.length - 1;
        while (desde < hasta) {
          const medio = Math.ceil((desde + hasta) / 2);
          if (cabe(resto.slice(0, medio))) desde = medio; else hasta = medio - 1;
        }
        renglones.push(resto.slice(0, desde));
        resto = resto.slice(desde);
      }
      actual = resto;
    }
    renglones.push(actual);
  }
  return renglones.length ? renglones : [""];
}

/**
 * El cuadro de texto como se ve, en unidades de la capa: tiene el ancho que se
 * le dio, y el alto que se le dio o el que pide lo escrito, lo que sea más.
 * Así nunca queda texto escondido.
 * @param medir  (texto, tamaño de la letra) → su ancho, las dos cosas en unidades de la capa
 * @returns { izq, arr, ancho, alto, renglones, letra } o null (`letra`: cuántas veces la mediana)
 */
export function cajaDelCuadro(marca, alto, medir = medirAOjo) {
  const t = Array.isArray(marca?.trazo) ? marca.trazo : [];
  if (!t.length) return null;
  const letra = letraDe(marca);
  const [x1, y1] = enCapa(t[0], alto), [x2, y2] = enCapa(t[t.length - 1], alto);
  const ancho = Math.max(Math.abs(x2 - x1), ANCHO_MINIMO_DEL_CUADRO * letra);
  // Lo escrito se mide con el tamaño con que se escribe, no con la mediana multiplicada: la letra de la app no
  // crece pareja (más chica, cada letra ocupa en proporción más), y con la cuenta lo escrito se salía del cuadro.
  const tamano = LETRA_DEL_CUADRO * letra;
  const renglones = renglonesDe(marca.texto, ancho - 2 * MARGEN_DEL_CUADRO * letra, texto => medir(texto, tamano));
  const pide = (renglones.length * RENGLON_DEL_CUADRO + 2 * MARGEN_DEL_CUADRO) * letra;
  return { izq: Math.min(x1, x2), arr: Math.min(y1, y2), ancho, alto: Math.max(Math.abs(y2 - y1), pide), renglones, letra };
}

// ── Tocar un dibujo ──────────────────────────────────────────────────────────

function aSegmento(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** El rectángulo que ocupa una nube, un rectángulo o un cuadro de texto, en la capa. */
function rectanguloDe(marca, t, alto, medir) {
  if (marca.tipo === "cuadro") {
    const c = cajaDelCuadro(marca, alto, medir);
    return c ? { izq: c.izq, der: c.izq + c.ancho, arr: c.arr, aba: c.arr + c.alto } : null;
  }
  if (marca.tipo !== "nube" && marca.tipo !== "rect") return null;
  const a = t[0], b = t[t.length - 1];
  return { izq: Math.min(a[0], b[0]), der: Math.max(a[0], b[0]), arr: Math.min(a[1], b[1]), aba: Math.max(a[1], b[1]) };
}

/** Cuánto le falta al punto para tocar el dibujo, en unidades de la capa. Adentro de una nube, un rectángulo o un cuadro de texto es tocarlo. */
export function distanciaA(marca, punto, alto, medir = medirAOjo) {
  const t = Array.isArray(marca?.trazo) ? marca.trazo.map(q => enCapa(q, alto)) : [];
  if (!t.length || !punto) return Infinity;
  const p = enCapa([punto.x, punto.y], alto);
  const r = rectanguloDe(marca, t, alto, medir);
  if (r) return Math.hypot(Math.max(r.izq - p[0], 0, p[0] - r.der), Math.max(r.arr - p[1], 0, p[1] - r.aba));
  if (marca.tipo === "texto") {
    const letra = LETRA * letraDe(marca);
    const ancho = Math.max(1, String(marca.texto || "").length) * letra * 0.55;
    const [x, y] = t[0];
    const dx = Math.max(x - p[0], 0, p[0] - (x + ancho)), dy = Math.max(y - letra - p[1], 0, p[1] - (y + letra * 0.22));
    return Math.hypot(dx, dy);
  }
  if (t.length === 1) return Math.hypot(p[0] - t[0][0], p[1] - t[0][1]);
  let d = Infinity;
  for (let i = 1; i < t.length; i += 1) d = Math.min(d, aSegmento(p, t[i - 1], t[i]));
  return d;
}

/**
 * Cuánto le falta al punto para tocar la TINTA del dibujo: en una nube o un
 * rectángulo, su borde (adentro están vacíos); el texto y el cuadro de texto
 * son macizos. Es lo que borra el borrador, y lo primero que se mira al tocar.
 */
export function distanciaALaTinta(marca, punto, alto, medir = medirAOjo) {
  if (marca?.tipo !== "nube" && marca?.tipo !== "rect") return distanciaA(marca, punto, alto, medir);
  const t = Array.isArray(marca.trazo) ? marca.trazo.map(q => enCapa(q, alto)) : [];
  if (!t.length || !punto) return Infinity;
  const p = enCapa([punto.x, punto.y], alto);
  const r = rectanguloDe(marca, t, alto, medir);
  const afuera = Math.hypot(Math.max(r.izq - p[0], 0, p[0] - r.der), Math.max(r.arr - p[1], 0, p[1] - r.aba));
  return afuera > 0 ? afuera : Math.min(p[0] - r.izq, r.der - p[0], p[1] - r.arr, r.aba - p[1]);
}

/**
 * El dibujo que se tocó. Primero, la tinta: el más cercano a menos de
 * `tolerancia` (en unidades de la capa) y, entre iguales, el de más arriba.
 * Si no, se tocó adentro de una nube o un rectángulo: el más chico, que es el
 * que está adentro de los otros.
 */
export function marcaTocada(marcas = [], punto, alto, tolerancia = 14, medir = medirAOjo) {
  const dibujos = (Array.isArray(marcas) ? marcas : []).filter(m => m && !sinDibujo(m));
  let mejor = null, menor = Infinity;
  for (const m of dibujos) {
    const d = distanciaALaTinta(m, punto, alto, medir);
    if (d <= menor) { menor = d; mejor = m; }
  }
  if (mejor && menor <= tolerancia) return mejor;
  let adentro = null, area = Infinity;
  for (const m of dibujos) {
    if ((m.tipo !== "nube" && m.tipo !== "rect") || distanciaA(m, punto, alto, medir) > 0) continue;
    const [a, b = a] = [m.trazo[0], m.trazo[m.trazo.length - 1]];
    const suya = Math.abs(b[0] - a[0]) * Math.abs(b[1] - a[1]);
    if (suya <= area) { area = suya; adentro = m; }
  }
  return adentro;
}

// ── Qué se ve ────────────────────────────────────────────────────────────────

/**
 * El estado con que se pinta una marca —el de su observación o el de su
 * cambio—: el de hoy, o en una revisión cerrada, el que tenía ese día.
 */
export function estadoQueSeVe(marca, ronda = null) {
  const hoy = esDeCambio(marca) ? marca?.cambio?.estado : marca?.observacion?.estado;
  if (ronda?.cerrada_at) return marca?.estado_al_cerrar || hoy || null;
  return hoy || null;
}

/** ¿Sigue pendiente? Una observación abierta, en proceso o resuelta; un cambio que no se incorporó ni se descartó. */
export const estaPendiente = (marca, estado) => (esDeCambio(marca) ? estado === "pendiente" : PENDIENTES.includes(estado));

/** El color de la marca en el plano, por su estado. */
export const colorDeLaMarca = (marca, ronda = null) =>
  (esDeCambio(marca) ? COLOR_DEL_CAMBIO : COLOR_DEL_ESTADO)[estadoQueSeVe(marca, ronda)] || "#666666";

/**
 * Las marcas que se ven: las de esa revisión de Observaciones —o las de esa
 * foto— y esa hoja; sin las borradas ni las de observaciones anuladas; con
 * `soloPendientes`, solo lo que falta. Una observación general no es de
 * ninguna hoja: está cuando no se pide una (la lista, las cuentas).
 */
export function marcasQueSeVen(marcas = [], { ronda = null, fotoId = null, hoja = null, soloPendientes = false } = {}) {
  return (Array.isArray(marcas) ? marcas : []).filter(m => {
    if (!m || m.borrada_at || (esDeCambio(m) ? !m.cambio : !m.observacion)) return false;
    if (fotoId != null ? String(m.foto_id) !== String(fotoId) : (!ronda || m.ronda_id !== ronda.id)) return false;
    if (hoja != null && (esGeneral(m) || Number(m.hoja || 1) !== Number(hoja))) return false;
    const e = estadoQueSeVe(m, ronda);
    if (e === "anulada") return false;
    return !soloPendientes || estaPendiente(m, e);
  });
}

/**
 * El número de cada observación en su documento, en el orden en que se marcó
 * por primera vez. No cambia de una revisión a otra ni cuando se anula otra:
 * el 7 de la revisión 1 es el 7 de la revisión 3.
 * @returns { [observacion_id]: número }
 */
export function numerosDeObservaciones(marcas = []) {
  const primera = new Map();
  for (const m of Array.isArray(marcas) ? marcas : []) {
    if (!m || m.observacion_id == null) continue;
    const clave = [String(m.created_at || ""), Number(m.id) || 0];
    const antes = primera.get(m.observacion_id);
    if (!antes || clave[0] < antes[0] || (clave[0] === antes[0] && clave[1] < antes[1])) primera.set(m.observacion_id, clave);
  }
  const orden = [...primera.entries()].sort((a, b) => a[1][0].localeCompare(b[1][0]) || a[1][1] - b[1][1]);
  return Object.fromEntries(orden.map(([id], i) => [id, i + 1]));
}

/**
 * Un número por observación y uno por cambio en la hoja: el de la observación
 * en su pin; el del cambio en su primer dibujo. Es lo que se toca para abrirlo.
 * Una observación general no tiene lugar (x e y vacíos): va solo en la lista.
 * @returns [{ clave, observacion_id, cambio_id, marca, x, y }]
 */
export function insigniasDe(marcas = []) {
  const porDueno = new Map();
  for (const m of Array.isArray(marcas) ? marcas : []) {
    if (!m) continue;
    const clave = esDeCambio(m) ? `c${m.cambio_id}` : `o${m.observacion_id}`;
    const antes = porDueno.get(clave);
    const esPin = x => x.tipo === "pin";
    const mejor = !antes || (esPin(m) && !esPin(antes)) || (esPin(m) === esPin(antes) && Number(m.id) < Number(antes.id));
    if (mejor) porDueno.set(clave, m);
  }
  return [...porDueno.entries()].map(([clave, m]) => ({
    clave, observacion_id: esDeCambio(m) ? null : m.observacion_id, cambio_id: esDeCambio(m) ? m.cambio_id : null, marca: m,
    x: esGeneral(m) || m.x == null ? null : Number(m.x), y: esGeneral(m) || m.y == null ? null : Number(m.y),
  }));
}

const distintas = (marcas, deCambios) => new Set(marcas.filter(m => esDeCambio(m) === deCambios).map(m => (deCambios ? m.cambio_id : m.observacion_id))).size;

/** Cuántas observaciones distintas siguen pendientes en esa revisión de Observaciones. */
export const pendientesEn = (marcas = [], ronda = null) => distintas(marcasQueSeVen(marcas, { ronda, soloPendientes: true }), false);

/** Cuántas observaciones distintas se ven en esa revisión (sin las anuladas). */
export const observacionesEn = (marcas = [], ronda = null) => distintas(marcasQueSeVen(marcas, { ronda }), false);

/** Cuántos cambios al plano siguen pendientes en esa revisión. */
export const cambiosPendientesEn = (marcas = [], ronda = null) => distintas(marcasQueSeVen(marcas, { ronda, soloPendientes: true }), true);

/** Cuántos cambios al plano se ven en esa revisión. */
export const cambiosEn = (marcas = [], ronda = null) => distintas(marcasQueSeVen(marcas, { ronda }), true);

/**
 * LA LISTA de una revisión, en todas sus hojas (Hernán: «que se vea como plano
 * con sus pines o markups… pero también como listado»): cada observación, por
 * su pin, y cada cambio, por su primer dibujo; con su número, su estado —el de
 * ese día, en una revisión cerrada— y la hoja donde está. Una observación
 * general (`general`) no tiene hoja ni lugar.
 * @param numeros  los de las observaciones (numerosDeObservaciones)
 * @returns { observaciones: [{ id, numero, observacion, estado, general, hoja, x, y }], cambios: [{ id, numero, cambio, estado, hoja, x, y }] }
 */
export function listaDeLaRevision(marcas = [], { ronda = null, soloPendientes = false, numeros = {} } = {}) {
  const insignias = insigniasDe(marcasQueSeVen(marcas, { ronda, soloPendientes }));
  const fila = i => ({ estado: estadoQueSeVe(i.marca, ronda), hoja: esGeneral(i.marca) ? null : Number(i.marca.hoja) || 1, x: i.x, y: i.y });
  const enOrden = (a, b) => (a.numero ?? 1e9) - (b.numero ?? 1e9);
  return {
    observaciones: insignias.filter(i => i.observacion_id != null)
      .map(i => ({ id: i.observacion_id, numero: numeros[i.observacion_id] || null, observacion: i.marca.observacion, general: esGeneral(i.marca), ...fila(i) })).sort(enOrden),
    cambios: insignias.filter(i => i.cambio_id != null)
      .map(i => ({ id: i.cambio_id, numero: i.marca.cambio?.numero || null, cambio: i.marca.cambio, ...fila(i) })).sort(enOrden),
  };
}

/**
 * De las observaciones de un proyecto, cuáles están marcadas en un plano: con
 * su pin, o generales, sin pin. Las que no tienen pin se ven solo en la lista
 * de su plano, y no en la de Observaciones del proyecto (Hernán, 10/12/2026:
 * «las observaciones hechas sin pin, que se vean en el listado lateral, no
 * afuera»). Vale la revisión más nueva en que está cada una —la de su marca
 * más nueva—: si a una general después se le puso un pin, tiene pin.
 * @param marcas  [{ id, observacion_id, ronda_id, documento_id, tipo, borrada_at }]
 * @returns { conPin: Set, sinPin: Set } con los ids de las observaciones
 */
export function observacionesDePlanos(marcas = []) {
  const porObservacion = new Map();
  for (const m of Array.isArray(marcas) ? marcas : []) {
    if (!m || m.observacion_id == null || m.documento_id == null || m.borrada_at) continue;
    if (m.tipo !== "pin" && !esGeneral(m)) continue;
    if (!porObservacion.has(m.observacion_id)) porObservacion.set(m.observacion_id, []);
    porObservacion.get(m.observacion_id).push(m);
  }
  const conPin = new Set(), sinPin = new Set();
  for (const [id, suyas] of porObservacion) {
    const ultima = suyas.reduce((a, b) => (Number(b.id) > Number(a.id) ? b : a));
    const tienePin = suyas.some(m => m.ronda_id === ultima.ronda_id && m.tipo === "pin");
    (tienePin ? conPin : sinPin).add(id);
  }
  return { conPin, sinPin };
}

/**
 * Lo escrito en un dibujo —sus textos y sus cuadros de texto—, para proponerlo
 * como lo que hay que cambiar: quien ya lo escribió en el plano no lo escribe
 * de nuevo.
 */
export const textoDelDibujo = (formas = []) =>
  (Array.isArray(formas) ? formas : []).filter(f => LARGO_DEL_TEXTO[f?.tipo]).map(f => String(f.texto || "").trim()).filter(Boolean).join("\n").slice(0, 2000);

/**
 * Lo que dice un cambio que se dibujó sin escribir qué hay que cambiar. El
 * mark-up se guarda sin pedir nada antes (Hernán, 10/12/2026: «no se queda
 * grabado el mark up: se lo hace, se cierra, al abrir ya no está»): el dibujo
 * marca dónde, y qué hay que cambiar se dice después, si hace falta.
 */
export const CAMBIO_SIN_DECIR = "Cambio marcado en el plano";
/** ¿A este cambio todavía no se le dijo qué hay que cambiar? */
export const sinDecir = cambio => { const t = String(cambio?.texto || "").trim(); return !t || t === CAMBIO_SIN_DECIR; };
/** Lo que dice un cambio nuevo: lo escrito en su dibujo; si no se escribió nada, que está marcado en el plano. */
export const textoDelCambioNuevo = (formas = [], escrito = "") => String(escrito || "").trim().slice(0, 2000) || textoDelDibujo(formas) || CAMBIO_SIN_DECIR;

// ── Las revisiones de Observaciones ─────────────────────────────────────────

export const rondaAbiertaDe = (rondas = []) => (Array.isArray(rondas) ? rondas : []).find(r => r && !r.cerrada_at) || null;

/** La que se mira: la elegida; si no, la abierta; si no, la última. */
export function rondaQueSeMira(rondas = [], elegidaId = null) {
  const todas = Array.isArray(rondas) ? rondas : [];
  return todas.find(r => r.id === elegidaId) || rondaAbiertaDe(todas) || todas.slice().sort((a, b) => b.numero - a.numero)[0] || null;
}

/** ¿El documento tiene una versión más nueva que la de la revisión abierta? Entonces conviene abrir otra. */
export const hayVersionNueva = (ronda, documento) =>
  !!ronda && !ronda.cerrada_at && documento?.revision_vigente_id != null && ronda.revision_id !== documento.revision_vigente_id;

/** La fecha de hoy donde está la persona («2026-12-20»), no la de Londres que da toISOString. */
export function hoyLocal(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** «20/12/2026», como escribe Hernán las fechas. */
export function fechaCorta(f) {
  const m = String(f || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${Number(m[3])}/${Number(m[2])}/${m[1]}` : "";
}

/** «Revisión 2 · 20/12/2026». */
export const etiquetaDeRonda = r => (r ? `Revisión ${r.numero} · ${fechaCorta(r.fecha)}` : "");

/**
 * Para la lista de planos de un proyecto: la revisión abierta de cada
 * documento, cuántas observaciones tiene pendientes y cuántos cambios.
 * @param rondas  las abiertas [{ id, documento_id, numero, fecha }]
 * @param filas   las marcas de esas revisiones [{ ronda_id, observacion_id, cambio_id, borrada_at, observacion: { estado }, cambio: { estado } }]
 * @returns { [documento_id]: { ronda, pendientes, cambios } }
 */
export function resumenPorDocumento(rondas = [], filas = []) {
  const porRonda = new Map();
  const de = id => { if (!porRonda.has(id)) porRonda.set(id, { obs: new Set(), cambios: new Set() }); return porRonda.get(id); };
  for (const f of Array.isArray(filas) ? filas : []) {
    if (!f || f.borrada_at) continue;
    if (esDeCambio(f)) { if (f.cambio?.estado === "pendiente") de(f.ronda_id).cambios.add(f.cambio_id); }
    else if (PENDIENTES.includes(f.observacion?.estado)) de(f.ronda_id).obs.add(f.observacion_id);
  }
  const resumen = {};
  for (const r of Array.isArray(rondas) ? rondas : []) {
    if (!r || r.cerrada_at) continue;
    resumen[r.documento_id] = { ronda: r, pendientes: porRonda.get(r.id)?.obs.size || 0, cambios: porRonda.get(r.id)?.cambios.size || 0 };
  }
  return resumen;
}

/** Dónde está, en palabras, para la observación: «En el plano RBG-ARQ-101 rev B · hoja 2». */
export function ubicacionDe(codigo, revision, hoja = 1, hojas = 1) {
  return `En el plano ${String(codigo || "").trim()} rev ${String(revision || "").trim()}${Number(hojas) > 1 ? ` · hoja ${hoja}` : ""}`;
}

/** Lo mismo para una observación general, que no está en un punto: «Del plano RBG-ARQ-101 rev B · general». */
export const ubicacionGeneral = (codigo, revision) => `Del plano ${String(codigo || "").trim()} rev ${String(revision || "").trim()} · general`;

/**
 * Qué puede hacer esta persona con una observación. Las mismas reglas que
 * Observaciones de obra (ADMIN): anotar, cualquiera que entre al proyecto;
 * trabajarla —en proceso, foto de cómo quedó, resuelta—, quien edita el
 * proyecto o su responsable; verificarla o devolverla, solo quien edita,
 * porque es lo que apaga la alarma.
 */
export function accionesDe(obs, { editable = false, esMia = false, entra = false } = {}) {
  const e = obs?.estado;
  const trabaja = !!(editable || esMia);
  return {
    enProceso: trabaja && e === "abierta",
    fotoDeComoQuedo: trabaja && ["abierta", "en_proceso", "resuelta"].includes(e),
    resuelta: trabaja && ["abierta", "en_proceso"].includes(e),
    verificar: !!editable && e === "resuelta",
    reabrir: !!editable && e === "resuelta",
    anotar: !!entra,
  };
}

/** ¿Puede correr un pin o borrar un dibujo? Quien edita el proyecto o quien lo hizo, y solo en lo que está abierto. */
export const puedeTocarMarca = (marca, { editable = false, quienId = null, abierta = true } = {}) =>
  !!marca && !!abierta && (!!editable || (quienId != null && String(marca.creado_por) === String(quienId)));

/**
 * Qué puede hacer esta persona con un cambio al plano: quien lo pidió o quien
 * edita el proyecto, en la revisión abierta. Mientras está pendiente: corregir
 * qué dice y quién lo cambia, dibujarle más, o descartarlo con su motivo. Uno
 * descartado vuelve a pendiente si sus dibujos siguen en esta revisión. Lo
 * incorporado no se toca: lo dice la versión nueva del plano.
 * @param conDibujoAca  si tiene dibujos en la revisión abierta
 */
export function accionesDelCambio(cambio, { editable = false, quienId = null, abierta = false, conDibujoAca = false } = {}) {
  const e = cambio?.estado;
  const suyo = quienId != null && cambio?.creado_por != null && String(cambio.creado_por) === String(quienId);
  const trabaja = !!cambio && !!abierta && (!!editable || suyo);
  return {
    corregir: trabaja && e === "pendiente",
    dibujar: trabaja && e === "pendiente",
    descartar: trabaja && e === "pendiente",
    volver: trabaja && e === "descartado" && !!conDibujoAca,
  };
}
