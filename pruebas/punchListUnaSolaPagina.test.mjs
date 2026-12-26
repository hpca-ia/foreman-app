// El punch list: agregar un punto en UNA SOLA PÁGINA, y la ficha sencilla (CDE, sin migración).
//
// Hernán, 23/12/2026: «el camino de agregar un item del punch list es muy
// largo, dos páginas distintas, la primera información preliminar y posterior
// otra página con más datos, revisa». Tenía razón: «+ Punto» abría un
// formulario corto y, al guardar, se abría sola la ficha, que volvía a pedir la
// foto y quién lo arregla. Se le llevó dibujada una sola página y contestó:
//
//   «Si. Hazlo sencillo. Fotos como estaba como quedó side by side. Fecha de
//   ingreso fecha de terminación con hora. Comentarios solo 1 campo. Se pueden
//   adicionar. Estado.»
//
// Así que «+ Punto» abre la ficha directamente, vacía; el punto se crea solo
// apenas se escribe qué falta, y la ficha —la de un punto nuevo y la de uno
// que ya estaba— tiene eso y nada más. El ingreso y la terminación están en
// punchListRealizacion.test.mjs; acá, la página nueva, las fotos y los
// comentarios.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { comentariosDe, sumarComentario, entraOtroComentario, LARGO_DE_UN_COMENTARIO, LARGO_DE_LOS_COMENTARIOS } from "../src/modules/observaciones/entrega/comentarios.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const ENTREGA = "../src/modules/observaciones/entrega/";
const ficha = leer(`${ENTREGA}FichaDelPunto.jsx`);
const casilleros = leer(`${ENTREGA}Casilleros.jsx`);
const modulo = leer("../src/modules/observaciones/ModuloObservaciones.jsx");
/** Un trozo del archivo: desde un texto hasta otro. */
const trozo = (fuente, desde, hasta) => fuente.slice(fuente.indexOf(desde), fuente.indexOf(hasta, fuente.indexOf(desde)));

// ── «+ Punto»: una sola página ──

test("«+ Punto» abre la ficha del punto nuevo directamente: ya no hay un formulario antes y otra página después", () => {
  assert.match(modulo, /onClick=\{\(\) => \(conFicha \? abrirPuntoNuevo\(\) : setNueva\(\{ \.\.\.NUEVA, recorrida_id: recorridaSel \}\)\)\}>/);
  assert.match(modulo, /const abrirPuntoNuevo = \(\) => \{ paginaNueva\.current \+= 1; setAviso\(""\); setNueva\(null\); setAbierta\(null\); setRecienCreado\(null\); setPuntoNuevo\(paginaNueva\.current\); \};/);
  // Es la misma ficha, que arranca vacía: la de un punto nuevo y la de uno que ya estaba son una sola página.
  assert.match(modulo, /const fichaNueva = conFicha && puntoNuevo != null;/);
  assert.match(modulo, /<FichaDelPunto observacion=\{fichaDe\} nuevo=\{fichaNueva\} clave=\{fichaNueva \? `nuevo-\$\{puntoNuevo\}` : null\}/);
  assert.match(ficha, /\{existe \? `Punto \$\{numero \?\? "—"\}` : "Punto nuevo"\}/);
  assert.match(ficha, /\{!existe && <div[^>]*>Escribí qué falta: se guarda solo\.<\/div>\}/);
  // El formulario corto de antes queda para Observaciones —ahí no hay ficha— y para una base sin las tablas del punch list.
  assert.match(modulo, /\{nueva && \(\s+<div style=/);
  assert.match(modulo, /const conFicha = enPunchList && !deLosPuntos\.sinTablas;/);
});

test("La ficha está puesta desde que se entra al punch list: «+ Punto» la abre en el mismo toque, con el cursor en «¿Qué falta?»", () => {
  // Sin punto abierto no dibuja nada. Así el archivo de la ficha ya llegó cuando se toca «+ Punto», y en el iPad el teclado sale solo.
  assert.match(modulo, /\{conFicha && \(\s+<Suspense fallback=\{null\}>\s+<FichaDelPunto observacion=\{fichaDe\}/);
  assert.match(ficha, /export default function FichaDelPunto\(props\) \{\s+if \(!props\.observacion && !props\.nuevo\) return null;\s+return <LaFicha \{\.\.\.props\} \/>;\s+\}/);
  // Lo que traba la pantalla de atrás y escucha el teclado es de la ficha abierta, no de la envoltura.
  const envoltura = ficha.slice(ficha.indexOf("export default function FichaDelPunto"));
  assert.doesNotMatch(envoltura, /useEffect|useState|useRef/);
  assert.match(ficha, /<Casillero tipo="renglon" foco=\{nuevo && !existe\} largo=\{500\} valor=\{o\.titulo \|\| ""\} dice="Qué falta"/);
  assert.match(casilleros, /if \(tipo === "renglon"\) return <input type="text" maxLength=\{largo\} placeholder=\{placeholder\} autoFocus=\{foco\} \{\.\.\.comun\} \/>;/);
  // Sigue llegando aparte, no con la pantalla de Observaciones.
  assert.match(modulo, /const FichaDelPunto = lazy\(\(\) => import\("\.\/entrega\/FichaDelPunto"\)\)/);
  assert.doesNotMatch(modulo, /^import [^;]*(FichaDelPunto|comentarios|realizacion)/m);
});

test("EL PUNTO NUEVO SE CREA SOLO, apenas se escribe qué falta, y una sola vez. No hay botón de guardar ni nada obligatorio", () => {
  // El casillero se guarda como todos: al salir, al dejar de escribir un momento y al cerrar. Ahí se crea el punto.
  assert.match(ficha, /estilo=\{elPrincipal\} onGuardar=\{guardarQueFalta\} \/>/);
  assert.match(ficha, /if \(!suya\.creando\) suya\.creando = crear\(\{ titulo: t, ubicacion: suya\.ubicacion \}\);/);
  // Sin nada escrito no se crea ningún punto; y uno que ya existe no queda sin texto.
  assert.match(ficha, /if \(!t\) return existe \|\| suya\.creando \? DESHACER : true;/);
  // Lo que se siguió escribiendo mientras se creaba va al punto ya creado: no se crea otro.
  assert.match(ficha, /return creado\.titulo === t \? true : guardar\.enLaObservacion\(creado, \{ titulo: t \}, "el texto"\);/);
  // Si no se pudo, se dice con lo que se había escrito, el casillero queda en rojo y el que sigue lo vuelve a intentar.
  assert.match(ficha, /if \(!r\?\.observacion\) \{ guardar\.setAviso\(`No se pudo guardar el punto «\$\{campos\.titulo\}»: \$\{r\?\.error \|\| "probá de nuevo\."\}`\); return null; \}/);
  assert.match(ficha, /if \(!creado\) \{ if \(suya\.creando === pedido\) suya\.creando = null; return false; \}/);
  // El «¿dónde?» escrito antes que el «¿qué falta?» espera, y va con el punto cuando se crea; escrito después, se le guarda.
  assert.match(ficha, /const suyo = existe \? o : suya\.creando \? await suya\.creando : null;/);
  assert.match(ficha, /if \(!suyo\) \{ suya\.ubicacion = t; return true; \}/);
  assert.doesNotMatch(ficha, />\s*Guardar\s*</);
  assert.doesNotMatch(ficha, /\brequired\b/);

  // La pantalla lo crea con lo mismo que el formulario de antes: en su lista, con la fecha del recorrido, y a la vista del cliente.
  const crear = trozo(modulo, "async function crearElPunto(", "const abrirPuntoNuevo");
  assert.match(crear, /await crearObservacion\(proyecto, \{ \.\.\.NUEVA, titulo, ubicacion, obra_id: proyecto\.obra_id \|\| null,\s+recorrida_id: rec\.id, tipo_recorrida: rec\.tipo \|\| "interna",/);
  assert.match(crear, /\.\.\.\(esEntrega\(rec\) \? \{ visible_cliente: true \} : \{\}\),/);
  assert.match(crear, /fecha_visto: rec\.fecha \|\| NUEVA\.fecha_visto,/);
  // Se ve enseguida, con su número, sin esperar a que la lista vuelva a cargar.
  assert.match(crear, /setObservaciones\(antes => \(antes\.some\(x => x\.id === res\.observacion\.id\) \? antes : \[\.\.\.antes, res\.observacion\]\)\);/);
  assert.match(modulo, /onCrear=\{campos => crearElPunto\(campos, puntoNuevo\)\}/);
});

test("Mientras el punto no existe, lo demás está a la vista y apagado; al crearse se habilita sin perder el cursor ni lo escrito", () => {
  assert.match(ficha, /const apagado = existe \? \{\} : \{ inert: "", "aria-disabled": true, style: \{ opacity: 0\.45, pointerEvents: "none" \} \};/);
  assert.match(ficha, /<div className="lo-demas" \{\.\.\.apagado\}>/);
  // Lo único vivo antes de que exista son los dos casilleros de «lo solicitado», que quedan afuera de lo apagado.
  assert.ok(ficha.indexOf('className="bloque lo-solicitado"') < ficha.indexOf('className="lo-demas"'));
  assert.ok(ficha.indexOf('className="lo-demas"') < ficha.indexOf('className="bloque fotos"'));
  // La página de un punto nuevo es la misma antes y después de crearlo: el casillero no se vuelve a armar.
  assert.match(ficha, /const pagina = clave \|\| o\.id;/);
  assert.match(ficha, /<div key=\{pagina\} style=\{\{ flex: 1, overflow: "auto"/);
  assert.match(ficha, /\{nuevo && existe && <span className="ya-guardado"[^>]*>✓ Guardado<\/span>\}/);
  // El punto recién creado vale también mientras la lista vuelve a cargar.
  assert.match(modulo, /const laAbierta = abierta != null \? observaciones\.find\(x => x\.id === abierta\) \|\| \(recienCreado\?\.id === abierta \? recienCreado : null\) : null;/);
  // Quien anota un punto nuevo dice también si es urgente y quién lo arregla, como en el formulario de antes.
  assert.match(ficha, /const completa = editable \|\| nuevo;/);
  assert.match(ficha, /\{completa && existe && \(\s+<div style=\{\{ marginTop: 7 \}\}>\s+<EligiendoQuien/);
});

test("«+ Otro punto» deja este guardado y abre uno en blanco; «Listo» vuelve a la lista. Cerrar guarda", () => {
  assert.match(ficha, /\{nuevo && <Button variant="outline" size="sm" className="otro-punto" onClick=\{onOtro\}><Plus size=\{13\} \/> Otro punto<\/Button>\}/);
  assert.match(ficha, /\? <Button variant="primary" size="sm" className="listo" onClick=\{onCerrar\}><Check size=\{13\} \/> Listo<\/Button>/);
  assert.match(modulo, /onCerrar=\{cerrarLaFicha\} onOtro=\{abrirPuntoNuevo\}/);
  assert.match(modulo, /const cerrarLaFicha = \(\) => \{ paginaNueva\.current \+= 1; setAbierta\(null\); setRecienCreado\(null\); setPuntoNuevo\(null\); \};/);
  // De un punto nuevo no se pasa al de al lado con las flechas: se sigue con «+ Otro punto».
  assert.match(ficha, /\{!nuevo && <button onClick=\{onAnterior\}/);
  assert.match(modulo, /onAnterior=\{!fichaNueva && anteriorDeLaFicha \?/);

  // LO QUE SE ESCRIBIÓ Y NO SE LLEGÓ A GUARDAR SE GUARDA AL CERRAR, cuando la página ya no está. Ese punto no se vuelve a
  // abrir —queda en la lista—, y si no se pudo guardar lo dice la pantalla, con lo que se había escrito.
  const crear = trozo(modulo, "async function crearElPunto(", "const abrirPuntoNuevo");
  assert.match(crear, /const sigue = \(\) => paginaNueva\.current === pagina && aLaVista\.current === proyecto\.id;/);
  assert.match(crear, /const fallo = error => \{ if \(!sigue\(\)\) setAviso\(`No se pudo guardar el punto «\$\{titulo\}»: \$\{error\}`\); return \{ error \}; \};/);
  assert.match(crear, /if \(sigue\(\)\) \{ setRecienCreado\(res\.observacion\); setAbierta\(res\.observacion\.id\); \}/);
  // Y no cae en otro proyecto, si mientras tanto se cambió de proyecto.
  assert.match(crear, /if \(aLaVista\.current !== proyecto\.id\) return \{ observacion: res\.observacion \};/);
  assert.match(modulo, /setObservaciones\(\[\]\); setEnSuPlano\(\[\]\); setAbierta\(null\);\s+paginaNueva\.current \+= 1; setPuntoNuevo\(null\); setRecienCreado\(null\);/);
  // Cada página tiene lo suyo: lo que se guarda al cerrar una no se mezcla con la siguiente.
  assert.match(ficha, /if \(dePagina\.current\?\.pagina !== pagina\) dePagina\.current = \{ pagina, creando: null, ubicacion: "" \};/);
  // Borrar el punto desde la página nueva la cierra: no queda una página a medias de un punto que ya no está.
  assert.match(modulo, /onBorrar=\{async \(\) => \{ if \(await hacer\(\(\) => borrarObservacion\(fichaDe\.id\)\)\) cerrarLaFicha\(\); \}\}/);
});

// ── La ficha sencilla ──

test("LAS FOTOS: cómo estaba y cómo quedó, UNA AL LADO DE LA OTRA, también en el teléfono", () => {
  // Hernán: «Fotos como estaba como quedó side by side». Dos mitades fijas: no se apilan en una pantalla angosta.
  assert.match(ficha, /<div className="lado-a-lado" style=\{\{ display: "grid", gridTemplateColumns: "minmax\(0, 1fr\) minmax\(0, 1fr\)", gap: 12 \}\}>/);
  const fotos = trozo(ficha, 'className="bloque fotos"', 'className="bloque ingreso-y-terminacion"');
  assert.ok(fotos.indexOf("CÓMO ESTABA") > 0 && fotos.indexOf("CÓMO ESTABA") < fotos.indexOf("CÓMO QUEDÓ"), "primero cómo estaba, a la izquierda");
  assert.match(fotos, /onCamara=\{\(\) => onFoto\?\.\("problema", "camara"\)\} onGaleria=\{\(\) => onFoto\?\.\("problema", "galeria"\)\}/);
  assert.match(fotos, /onCamara=\{\(\) => onFoto\?\.\("solucion", "camara"\)\} onGaleria=\{\(\) => onFoto\?\.\("solucion", "galeria"\)\}/);
  // Van en un solo bloque, arriba: ya no hay un bloque de «cómo quedó» al final de la ficha.
  assert.equal((ficha.match(/<Fotos cuales=/g) || []).length, 2);
  // Una sola foto ocupa su mitad entera: así el antes y el después se comparan de un vistazo.
  assert.match(ficha, /const sola = cuales\.length === 1;/);
  assert.match(ficha, /gridTemplateColumns: sola \? "minmax\(0, 1fr\)" : "repeat\(auto-fill, minmax\(84px, 1fr\)\)"/);
  // Suben al punto abierto, que puede ser el recién creado.
  assert.equal((modulo.match(/const o = laAbierta;\s+if \(!(archivo|archivos\.length) \|\| !o\) return;/g) || []).length, 2);
  // Se suben y se sacan como siempre: la ficha no toca la base ni los archivos.
  assert.doesNotMatch(ficha, /supabase|subirFotoObs|borrarFotoObs/);
});

test("LOS COMENTARIOS: cada uno que se agrega queda en la lista, debajo de los anteriores, con el día y quién lo escribió", () => {
  // Hernán: «Comentarios solo 1 campo. Se pueden adicionar».
  assert.deepEqual(comentariosDe("Sellar por fuera\n\n  23/12 Ana:  ya está  \r\n24/12 Hernán: lo vi"), ["Sellar por fuera", "23/12 Ana: ya está", "24/12 Hernán: lo vi"]);
  for (const nada of [null, undefined, "", "   \n \n"]) assert.deepEqual(comentariosDe(nada), []);
  const firma = { quien: "Hernán Cueva", hoy: "2026-12-23" };
  assert.equal(sumarComentario("", "El cliente pide tapa blanca", firma), "23/12 Hernán: El cliente pide tapa blanca");
  // Lo que ya estaba escrito —también lo de antes de este cambio, sin firma— sigue ahí: cada renglón es un comentario.
  assert.equal(sumarComentario("Sellar por fuera y probar con manguera", "ya se probó", { quien: "Ana Paredes", hoy: "2026-12-24" }),
    "Sellar por fuera y probar con manguera\n24/12 Ana: ya se probó");
  const tres = sumarComentario(sumarComentario(sumarComentario("", "uno", firma), "dos", firma), "tres", firma);
  assert.deepEqual(comentariosDe(tres), ["23/12 Hernán: uno", "23/12 Hernán: dos", "23/12 Hernán: tres"]);
  // Un comentario es un renglón: lo que se pega con saltos queda en uno solo, y no se parte en dos comentarios.
  assert.equal(sumarComentario("", "  primera parte\n segunda   parte ", firma), "23/12 Hernán: primera parte segunda parte");
  // Uno vacío no agrega nada. Sin saber quién o cuándo, va sin firma: no se inventa.
  assert.equal(sumarComentario("uno\ndos", "   ", firma), "uno\ndos");
  assert.equal(sumarComentario("", "hola"), "hola");
  assert.equal(sumarComentario("", "hola", { quien: "Ana Paredes" }), "Ana: hola");
  assert.equal(sumarComentario("", "hola", { hoy: "2026-12-23" }), "23/12: hola");
  assert.equal(sumarComentario("", "hola", { quien: "Ana", hoy: "ayer" }), "Ana: hola");
});

test("Los comentarios se guardan donde siempre —el acuerdo del punto—: los ve el cliente, salen en la matriz y en el PDF, y no hizo falta ninguna migración", () => {
  // Entre todos entran 2.000 letras: lo dice la base (migración 520). Si uno más no entra, se avisa antes de mandarlo.
  assert.equal(LARGO_DE_LOS_COMENTARIOS, 2000);
  assert.match(leer("../supabase/migrations/520_punch_list_desde_un_documento.sql"), /if length\(coalesce\(texto, ''\)\) > 2000 then raise exception/);
  assert.equal(LARGO_DE_UN_COMENTARIO, 500);
  const firma = { quien: "Hernán", hoy: "2026-12-23" };
  assert.equal(entraOtroComentario("x".repeat(1900), "y".repeat(80), firma), true);
  assert.equal(entraOtroComentario("x".repeat(1900), "y".repeat(100), firma), false);
  assert.match(ficha, /if \(!entraOtroComentario\(hilo\.texto, t, firma\)\) \{\s+guardar\.setAviso\("No entra otro comentario: entre todos llegan hasta 2\.000 letras\. Acortá alguno con «corregir»\."\);\s+return false;/);
  // Se guarda con la función de siempre, que firma con quien entró.
  assert.match(ficha, /const pudo = await guardar\.comentario\(o, todos\);/);
  assert.match(casilleros, /const comentario = async \(o, texto\) => \{\s+const r = await acordar\(o\.id, texto, quien\);/);
  assert.match(ficha, /<span>Los ve el cliente en su enlace\.<\/span>/);
  // En la matriz es el mismo texto, con un comentario por renglón.
  const matriz = leer(`${ENTREGA}TablaParaCompletar.jsx`);
  assert.match(matriz, /<Casillero valor=\{comentario\} onGuardar=\{t => guardar\.comentario\(o, t\)\} placeholder="Un comentario por renglón"/);
});

test("En la ficha hay UN SOLO casillero para comentar: se agrega con el botón, con Enter, al salir y al cerrar; nunca a medio escribir", () => {
  assert.equal((ficha.match(/placeholder="Escribir un comentario…"/g) || []).length, 1);
  // Las «notas» de antes ya no tienen un segundo casillero: quedan para leer, en el historial.
  assert.doesNotMatch(ficha, /Anotar algo|onAnotar/);
  assert.doesNotMatch(modulo.slice(modulo.indexOf("<FichaDelPunto ")), /onAnotar=/);
  assert.match(ficha, /\{verHistorial && notas\.map\(x => \(/);
  assert.match(ficha, /\{verHistorial \? "ocultar el historial" : `historial \(\$\{notas\.length\}\)`\}/);

  const agregar = trozo(ficha, "function AgregarComentario(", "/**\n * @param observacion");
  assert.match(agregar, /onBlur=\{agregar\}/);
  assert.match(agregar, /onKeyDown=\{ev => \{ if \(ev\.key === "Enter"\) \{ ev\.preventDefault\(\); agregar\(\); \} \}\}/);
  assert.match(agregar, /<Button variant="outline" size="sm" disabled=\{!texto\.trim\(\)\} onClick=\{agregar\}><Plus size=\{12\} \/> Agregar<\/Button>/);
  // Cerrar guarda: el comentario a medio escribir se agrega al cerrar la ficha o pasar a otro punto.
  assert.match(agregar, /return \(\) => \{ e\.montado = false; agregar\(\); \};/);
  // No se agrega solo al dejar de escribir: quedaría partido en dos.
  assert.doesNotMatch(agregar, /setTimeout/);
  // Tocar «Agregar» saca el cursor del casillero y además toca el botón: se agrega una vez sola.
  assert.match(agregar, /if \(!t\) return;\s+e\.texto = "";/);
  // Si no se pudo guardar, lo escrito vuelve al casillero.
  assert.match(agregar, /if \(pudo === false && e\.montado\) setTexto\(ahora => ahora \|\| t\);/);
  assert.match(ficha, /\{sube && existe && <AgregarComentario onAgregar=\{agregarComentario\} \/>\}/);
  // «corregir» muestra el texto entero, para arreglar o sacar un comentario.
  assert.match(ficha, /<Casillero valor=\{comentario\} dice="Comentarios" placeholder="Un comentario por renglón"[^\n]*onGuardar=\{t => guardar\.comentario\(o, t\)\} \/>/);
});

test("Dos comentarios agregados seguidos no se pisan, aunque la señal esté lenta: van de a uno, y cada uno se suma al anterior", () => {
  // Se guardan todos juntos, en un solo texto: si el segundo saliera antes de que vuelva el primero, lo borraría.
  assert.match(ficha, /if \(hilos\.current\?\.de !== o\.id\) hilos\.current = \{ de: o\.id, texto: punto\?\.acuerdo \|\| "", pendientes: 0, cola: Promise\.resolve\(\) \};/);
  assert.match(ficha, /else if \(!hilos\.current\.pendientes\) hilos\.current\.texto = punto\?\.acuerdo \|\| "";/);
  const agregar = trozo(ficha, "const agregarComentario = t => {", "const quieto = ");
  assert.match(agregar, /const paso = hilo\.cola\.then\(async \(\) => \{/);
  assert.match(agregar, /const antes = hilo\.texto, todos = sumarComentario\(antes, t, firma\);\s+hilo\.texto = todos;/);
  assert.match(agregar, /if \(!pudo\) hilo\.texto = antes;/);
  assert.match(agregar, /hilo\.cola = paso\.catch\(\(\) => \{\}\);/);
  // El hilo es el de ESE punto: lo que se agrega al cerrar una ficha no cae en los comentarios del punto siguiente.
  assert.match(ficha, /const hilo = hilos\.current;/);
  assert.doesNotMatch(agregar, /hilos\.current/);
});

test("LO SOLICITADO es qué falta y dónde; «Urgente» es un solo toque. El detalle queda para corregir un punto que ya estaba", () => {
  assert.match(ficha, /placeholder="¿Qué falta\? Ej: falta sellar la mesada del baño 2"/);
  assert.match(ficha, /placeholder="¿Dónde\? Planta baja, eje 3…" onGuardar=\{guardarDonde\} \/>/);
  assert.match(ficha, /\{existe && !nuevo && \(\s+<Casillero largo=\{4000\} valor=\{o\.detalle \|\| ""\} dice="Detalle"/);
  // Lo urgente se ve marcado en la lista y quien lo arregla también lo ve: en vez de cuatro prioridades, sí o no.
  // (Desde el 26/12/2026 ya no va primero —la lista va por número— y se marca solo mientras el punto está por resolver:
  // punchListUrgenteAtrasadaYOrden.test.mjs.)
  assert.match(ficha, /const urgente = esUrgente\(o\), sePuedeApurar = estaPorResolver\(o\);/);
  assert.match(ficha, /onClick=\{\(\) => guardar\.enLaObservacion\(o, \{ prioridad: urgente \? "media" : "urgente" \}, "si es urgente"\)\}/);
  // Enter pasa al casillero que sigue: salir del anterior es lo que lo guarda.
  assert.match(ficha, /<div className="los-textos" style=\{\{ display: "grid", gap: 6 \}\} onKeyDown=\{alEnter\}>/);
});

test("Lo que no se pudo guardar se dice arriba y queda a la vista, aunque la página esté corrida hacia abajo", () => {
  assert.match(ficha, /\{guardar\.aviso && \(\s+<div role="alert" className="no-se-guardo" style=\{\{ position: "sticky", top: 0, zIndex: 2,/);
});
