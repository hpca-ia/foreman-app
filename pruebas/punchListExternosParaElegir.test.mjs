// LOS EXTERNOS DEL PUNCH LIST, DE UNA LISTA PARA ELEGIR (CDE).
//
// Hernán, 23/12/2026: «Cuando se incluyan proveedores externos se vayan
// grabando y estén en un dropdown.»
//
// Hasta ese día el Externo de cada punto se escribía a mano, cada vez. Con una
// lista de 52 puntos y seis contratistas, eso son 52 nombres tipeados, y basta
// escribir uno de dos maneras para que «Mandar a los responsables» lo tome por
// dos personas. Ahora se elige, y lo que se escribe nuevo queda guardado en la
// lista de proveedores de FOREMAN, la misma de Caja chica y de las órdenes.
//
// Si esto falla: un nombre a medio escribir termina guardado como proveedor, o
// el mismo proveedor queda dos veces, o un Externo desactivado sigue saliendo
// para elegir. Los nombres de acá son inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  opcionesDeExterno, queOfrecer, estaEnLaLista, seGuardaEnLaLista, loQueQueda, detalleDe, LETRAS_PARA_GUARDARLO,
} from "../src/modules/observaciones/entrega/externosParaElegir.js";
import { nombraA } from "../src/modules/observaciones/entrega/responsablesDeEntrega.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");

// Un proyecto inventado: tres nombres ya escritos en sus puntos, dos Externos con enlace y cinco proveedores.
const escritos = ["Gasfitero López", "gasfitero  lopez", "GASFITERO LÓPEZ", "Pinturas del Valle", "Luis Ruiz", "Luis Ruiz"];
const accesos = [
  { id: 1, nombre: "Luis Ruiz", empresa: "Carpintería Ruiz", cortado_at: null },
  { id: 2, nombre: "Marta Vidal", empresa: "", cortado_at: null },
  { id: 3, nombre: "Externo Desactivado", empresa: "Ya no viene", cortado_at: "2026-12-01T10:00:00Z" },
];
const proveedores = [
  { id: 10, nombre: "Vidrios de Prueba S.A." }, { id: 11, nombre: "FERRETERÍA INVENTADA" }, { id: 12, nombre: "Aluminios Ejemplo" },
  { id: 13, nombre: "pinturas del valle" }, { id: 14, nombre: "Carpintería Ruiz" },
];
const todo = { escritos, accesos, proveedores };

test("la lista para elegir: arriba los de este proyecto —primero el que más puntos tiene—, después los proveedores de FOREMAN por orden alfabético, y nadie dos veces", () => {
  const lista = opcionesDeExterno(todo);
  assert.deepEqual(lista.map(o => [o.nombre, o.de, o.veces]), [
    ["Gasfitero López", "proyecto", 3],      // escrito de tres maneras: es uno solo, con sus tres puntos
    ["Luis Ruiz", "proyecto", 2],
    ["Pinturas del Valle", "proyecto", 1],
    ["Marta Vidal", "proyecto", 0],          // tiene enlace en el proyecto y todavía ningún punto
    ["Aluminios Ejemplo", "proveedor", 0],
    ["Carpintería Ruiz", "proveedor", 0],
    ["FERRETERÍA INVENTADA", "proveedor", 0],
    ["Vidrios de Prueba S.A.", "proveedor", 0],
  ]);
  // «pinturas del valle» está en los proveedores y también en un punto: sale una vez, arriba.
  assert.equal(lista.filter(o => /pinturas del valle/i.test(o.nombre)).length, 1);
});

test("un Externo con enlace se muestra como está en su enlace, con su empresa: es el nombre que hace que el punto sea suyo. El desactivado no se ofrece", () => {
  const lista = opcionesDeExterno({ escritos: ["luis  ruiz"], accesos, proveedores: [] });
  const luis = lista.find(o => o.nombre === "Luis Ruiz");
  assert.deepEqual([luis.conEnlace, luis.empresa, luis.veces], [true, "Carpintería Ruiz", 1], "lo escrito «luis  ruiz» y el Externo son el mismo: queda como en su enlace");
  assert.ok(nombraA(luis.nombre, accesos[0]), "lo que se guarda en el punto nombra a ese Externo: «Mandar a los responsables» lo encuentra");
  assert.equal(lista.some(o => /desactivado/i.test(o.nombre)), false);
  assert.deepEqual(lista.map(o => o.nombre), ["Luis Ruiz", "Marta Vidal"]);
});

test("escribir achica la lista: todas las palabras, en cualquier orden, sin mirar tildes ni mayúsculas, en el nombre o en la empresa; los del proyecto siguen arriba", () => {
  const lista = opcionesDeExterno(todo);
  assert.deepEqual(queOfrecer(lista, "ruiz").map(o => o.nombre), ["Luis Ruiz", "Carpintería Ruiz"], "por su empresa también: «Luis Ruiz · Carpintería Ruiz»");
  assert.deepEqual(queOfrecer(lista, "RUIZ carp").map(o => o.nombre), ["Luis Ruiz", "Carpintería Ruiz"]);
  assert.deepEqual(queOfrecer(lista, "lopez").map(o => o.nombre), ["Gasfitero López"]);
  assert.deepEqual(queOfrecer(lista, "ferreteria inv").map(o => o.nombre), ["FERRETERÍA INVENTADA"]);
  assert.deepEqual(queOfrecer(lista, "no existe"), []);
  // Adentro de un grupo, primero el que empieza con lo escrito.
  const dos = opcionesDeExterno({ proveedores: [{ nombre: "Aceros Vidal" }, { nombre: "Vidal Hermanos" }] });
  assert.deepEqual(queOfrecer(dos, "vidal").map(o => o.nombre), ["Vidal Hermanos", "Aceros Vidal"]);
});

test("sin nada escrito se ofrece todo, en su orden, hasta el tope", () => {
  const lista = opcionesDeExterno(todo);
  assert.deepEqual(queOfrecer(lista, ""), lista);
  assert.deepEqual(queOfrecer(lista, "   "), lista);
  assert.equal(queOfrecer(lista, "", 3).length, 3);
  assert.deepEqual(queOfrecer(null, "algo"), []);
});

test("lo escrito que ya es uno de la lista no se ofrece como nuevo, aunque esté escrito de otra manera", () => {
  const lista = opcionesDeExterno(todo);
  assert.equal(estaEnLaLista("gasfitero lopez", lista), true);
  assert.equal(estaEnLaLista("Vidrios de Prueba SA", lista), true, "sin el punto de «S.A.» es el mismo");
  assert.equal(estaEnLaLista("Gasfitero", lista), false, "una parte del nombre no es ese nombre");
  assert.equal(estaEnLaLista("", lista), false);
});

test("qué se guarda en la lista de proveedores: un nombre —tres letras o más— que todavía no figura. Lo que ya está no se repite", () => {
  assert.equal(LETRAS_PARA_GUARDARLO, 3);
  assert.equal(seGuardaEnLaLista("Electricista Mora", proveedores), true);
  assert.equal(seGuardaEnLaLista("ferreteria inventada", proveedores), false, "ya está, aunque se escriba sin tilde y en minúsculas");
  assert.equal(seGuardaEnLaLista("Ga", proveedores), false, "dos letras todavía no son un nombre");
  assert.equal(seGuardaEnLaLista("  ", proveedores), false);
  assert.equal(seGuardaEnLaLista("J. P.", proveedores), false, "los signos no cuentan como letras");
  // Un Externo del proyecto que no es proveedor también queda guardado: así está para elegir en los demás proyectos.
  assert.equal(seGuardaEnLaLista("Marta Vidal", proveedores), true);
});

test("al irse con algo escrito y sin elegir: si es uno de la lista queda ese, como está en la lista; si no, lo escrito. Y a la lista de proveedores va solo el nombre que no encuentra a nadie: una búsqueda a medias no es un proveedor", () => {
  const opciones = opcionesDeExterno(todo);
  // Nada escrito: no cambia nada. Abrir la lista para mirar no borra al que estaba.
  assert.equal(loQueQueda("", opciones), null);
  assert.equal(loQueQueda("   ", opciones), null);
  assert.equal(loQueQueda("...", opciones), null, "los signos solos no son un nombre");
  // Es uno de la lista, escrito de otra manera: queda como está en la lista, y no hay nada nuevo que guardar.
  assert.deepEqual(loQueQueda("ferreteria inventada", opciones), { nombre: "FERRETERÍA INVENTADA", aLaLista: false });
  assert.deepEqual(loQueQueda("  luis   ruiz ", opciones), { nombre: "Luis Ruiz", aLaLista: false });
  // Un nombre nuevo, que no encuentra a nadie: queda lo escrito, y se guarda para la próxima.
  assert.deepEqual(loQueQueda(" Plomería   Tres Ríos ", opciones), { nombre: "Plomería Tres Ríos", aLaLista: true });
  // Una búsqueda a medias —todavía encuentra nombres—: queda en el punto lo escrito, pero NO va a la lista de proveedores.
  assert.deepEqual(loQueQueda("vid", opciones), { nombre: "vid", aLaLista: false });
  assert.deepEqual(loQueQueda("Gasfitero", opciones), { nombre: "Gasfitero", aLaLista: false });
  assert.equal(queOfrecer(opciones, "vid").length > 0, true);
  // Con menos de tres letras todavía no es un nombre para la lista.
  assert.deepEqual(loQueQueda("Zq", opciones), { nombre: "Zq", aLaLista: false });
  assert.equal(queOfrecer(opciones, "Zq").length, 0);
  // Sin lista (todavía no cargó, o no se pudo leer): lo escrito queda igual; que no se repita lo mira la puerta de proveedores.
  assert.deepEqual(loQueQueda("Plomería Tres Ríos", []), { nombre: "Plomería Tres Ríos", aLaLista: true });
  assert.deepEqual(loQueQueda("Plomería Tres Ríos"), { nombre: "Plomería Tres Ríos", aLaLista: true });
});

test("el renglón chico de cada uno dice su empresa, si tiene enlace y en cuántos puntos está", () => {
  const lista = opcionesDeExterno(todo);
  const de = nombre => detalleDe(lista.find(o => o.nombre === nombre));
  assert.equal(de("Luis Ruiz"), "Carpintería Ruiz · con enlace · en 2 puntos");
  assert.equal(de("Gasfitero López"), "en 3 puntos");
  assert.equal(de("Pinturas del Valle"), "en 1 punto");
  assert.equal(de("Marta Vidal"), "con enlace");
  assert.equal(de("Aluminios Ejemplo"), "");
  assert.equal(detalleDe(null), "");
});

test("las reglas no traen nada de afuera salvo cómo se compara un nombre: se prueban sin pantalla y sin base", () => {
  const reglas = leer("../src/modules/observaciones/entrega/externosParaElegir.js");
  const traidos = [...reglas.matchAll(/^import [^;]*from "([^"]+)";/gm)].map(m => m[1]);
  assert.deepEqual(traidos, ["./responsablesDeEntrega.js"]);
});

test("de dónde sale la lista y dónde queda lo nuevo: los puntos del proyecto, sus Externos sin la llave del enlace y los proveedores de FOREMAN; lo nuevo, por la misma puerta que Caja chica", () => {
  const datos = leer("../src/modules/observaciones/entrega/datosDeExternos.js");
  assert.match(datos, /from\("obra_observaciones"\)\.select\("responsable_externo"\)\.eq\("lead_id", leadId\)/);
  assert.match(datos, /from\("documento_accesos"\)\.select\("id,nombre,empresa,cortado_at"\)\.eq\("lead_id", leadId\)/, "del Externo, solo lo que hace falta: nunca la llave de su enlace");
  assert.match(datos, /from\("proveedores"\)\.select\("id,nombre,ruc"\)/);
  assert.doesNotMatch(datos, /select\("\*"\)|token/);
  // Lo nuevo se guarda por la puerta de siempre, que no repite al que ya está ni al que se le parece.
  assert.match(datos, /import \{ buscarOCrear \} from "\.\.\/\.\.\/\.\.\/lib\/proveedores";/);
  assert.match(datos, /if \(!aLaLista \|\| !seGuardaEnLaLista\(limpio, datos\.proveedores\)\) return \{ nuevo: false/, "elegir uno de la lista no agrega nada a la de proveedores");
  assert.match(datos, /const fila = await buscarOCrear\(\{ nombre: limpio \}, datos\.proveedores\);/);
  // «Quedó guardado» se dice solo si de verdad se guardó uno nuevo: con uno que ya estaba, o sin número, no.
  assert.match(datos, /if \(fila\?\.id == null \|\| antes\.has\(fila\.id\)\) return \{ nuevo: false/);
  // Si alguna de las tres no se puede leer, esa parte queda vacía y el casillero sigue sirviendo para escribir.
  assert.match(datos, /const filas = r => \(r && !r\.error && Array\.isArray\(r\.data\) \? r\.data : \[\]\);/);
  assert.match(datos, /leer\(leadId\)\.catch\(\(\) => NADA\)/);
  // Esta lista no necesita ninguna migración: no hay tabla nueva.
  const puerta = leer("../src/lib/proveedores.js");
  assert.match(puerta, /export async function buscarOCrear\(\{ nombre, ruc \}, lista = null\)/);
  assert.match(puerta, /const ya = todos\.find\(p => esElMismo\(p, \{ nombre: limpio, ruc \}\)\);/, "la puerta mira primero si ya está");
});

test("el casillero se guarda solo —al elegir uno y, si hay algo escrito, al tocar afuera, con Enter y al cerrarse—; con el renglón vacío, cerrar no cambia nada", () => {
  const casillero = leer("../src/modules/observaciones/entrega/ElegirExterno.jsx");
  // Elegir uno lo guarda en el momento.
  assert.match(casillero, /role="option"[^>]*onClick=\{\(\) => elegir\(o\.nombre\)\}/);
  assert.match(casillero, /cerrar\(\);\s+\/\/ Ya está en la lista: no hay nada nuevo que guardar en la de proveedores\.\s+poner\(nombre, \{ aLaLista: false \}\);/);
  // Irse deja lo escrito; con el renglón vacío no cambia nada (abrir la lista para mirar no borra al que estaba).
  assert.match(casillero, /const queda = loQueQueda\(estado\.current\.texto, estado\.current\.opciones\);\s+cerrar\(\);\s+if \(queda\) poner\(queda\.nombre, \{ aLaLista: queda\.aLaLista \}\);/);
  // Irse dos veces seguidas (tocar afuera y, enseguida, perder el foco) no guarda dos veces: lo escrito se vacía en el acto.
  assert.match(casillero, /const cerrar = useCallback\(\(\) => \{ estado\.current\.texto = ""; setAbierto\(false\); setTexto\(""\); \}, \[\]\);/);
  // Tocar afuera es irse. Con el teclado, pasar a otro casillero también es irse.
  assert.match(casillero, /const afuera = ev => \{ if \(raiz\.current && !raiz\.current\.contains\(ev\.target\)\) salir\(\); \};/);
  assert.match(casillero, /if \(e\.abierto && !e\.conPuntero && ev\.relatedTarget && !raiz\.current\?\.contains\(ev\.relatedTarget\)\) salir\(\);/);
  assert.match(casillero, /className="elegir-externo"[^>]*onBlur=\{alPerderElFoco\}>/);
  assert.match(casillero, /if \(ev\.key === "Enter"\) \{ ev\.preventDefault\(\); salir\(\); \}/);
  // Escape es arrepentirse: cierra la lista sin guardar lo escrito, y no cierra también la ficha.
  assert.match(casillero, /else if \(ev\.key === "Escape"\) \{ ev\.stopPropagation\(\); cerrar\(\); \}/);
  // En el iPad no hay Escape: con algo escrito, la lista trae su renglón para cerrar sin cambiar nada.
  assert.match(casillero, /\{escrito && \(\s+<button type="button" className="cerrar-sin-cambiar" onClick=\{cerrar\}/);
  assert.match(casillero, />\s+Cerrar sin cambiar nada\s+<\/button>/);
  // Cerrar guarda lo escrito en el punto.
  assert.match(casillero, /e\.vivo = false;\s+const queda = e\.abierto \? loQueQueda\(e\.texto, e\.opciones\) : null;\s+if \(queda\) poner\(queda\.nombre, \{ aLaLista: false \}\);/);
  // No se guarda cada tanto mientras se escribe: lo escrito a medias es una búsqueda, no un nombre.
  assert.doesNotMatch(casillero, /setTimeout|setInterval|visibilitychange/);
  // Si no se pudo guardar, sigue valiendo lo último que de verdad se guardó, no se anota en la lista, y se dice con cómo probar de nuevo.
  assert.match(casillero, /if \(pudo === false\) \{[^}]*if \(e\.guardado !== ahora\) return;\s+e\.guardado = e\.firme;\s+e\.sinGuardar = ahora;\s+e\.alProbarDeNuevo = \{ aLaLista \};\s+if \(e\.vivo\) setFallo\(ahora\);\s+return;/);
  assert.match(casillero, /No se pudo guardar «\{fallo\}»\./);
  assert.match(casillero, /poner\(fallo, estado\.current\.alProbarDeNuevo \|\| \{\}\); \}\}[^>]*>Probar de nuevo<\/button>/);
  // Lo que cambió afuera se muestra, salvo que acá haya quedado algo sin guardar.
  assert.match(casillero, /if \(e\.sinGuardar\) return;\s+e\.guardado = e\.firme = valor \|\| "";\s+setPuesto\(valor \|\| ""\);/);
  // Los dos grupos, con sus nombres.
  assert.match(casillero, /const DE = \{ proyecto: "DE ESTE PROYECTO", proveedor: "PROVEEDORES" \};/);
});

test("a la lista de proveedores va solo lo nuevo: lo escrito que no encuentra a nadie, o lo que se manda con «Usar». Elegir uno de la lista no agrega nada, y se dice «quedó guardado» solo cuando de verdad se guardó", () => {
  const casillero = leer("../src/modules/observaciones/entrega/ElegirExterno.jsx");
  // Todo lo que se pone pasa por un solo lugar, que le dice a los datos si puede ser nuevo.
  assert.match(casillero, /const poner = useCallback\(async \(nombre, \{ aLaLista = true \} = \{\}\) => \{/);
  assert.match(casillero, /if \(!ahora\) return;\s+const r = await guardarEnLaLista\(e\.leadId, ahora, \{ aLaLista \}\);/);
  // «Usar «…»» es decir a propósito que es nuevo: va con lo de siempre, que lo guarda.
  assert.match(casillero, /className="usar-lo-escrito" onClick=\{\(\) => \{ cerrar\(\); poner\(escrito\); \}\}/);
  assert.match(casillero, /const sinEstar = hayLista && nombreLlano\(escrito\)\.length >= LETRAS_PARA_GUARDARLO && !estaEnLaLista\(escrito, opciones\);/);
  assert.match(casillero, /no está en la lista: queda guardado para la próxima/);
  // Quitar al Externo no guarda nada en ninguna lista.
  assert.match(casillero, /className="quitar-el-externo"[^>]*onClick=\{\(\) => \{ cerrar\(\); poner\(""\); \}\}/);
  // Se dice que quedó guardado solo cuando de verdad se guardó uno nuevo.
  assert.match(casillero, /setQuedo\(r\.nuevo \? r\.nombre : ""\);/);
  assert.match(casillero, /quedó guardado en la lista de proveedores: ya está para elegir\./);
});

test("al tocar afuera con la lista abierta, lo tocado recibe su toque: la lista se cierra con el toque ya hecho, no cuando empieza", () => {
  const casillero = leer("../src/modules/observaciones/entrega/ElegirExterno.jsx");
  // La lista va en el renglón: al cerrarse, lo de abajo sube. Si se cerrara al empezar el toque (mousedown, touchstart,
  // o al perder el foco), «Guardar» se correría de debajo del dedo y no se enteraría, o se tocaría otro botón sin querer.
  assert.match(casillero, /document\.addEventListener\("click", afuera, true\);/, "antes que lo tocado: así lo tocado ya encuentra puesto lo escrito");
  assert.doesNotMatch(casillero, /addEventListener\("(mousedown|touchstart|touchend|pointerup|mouseup)"/);
  // El foco cambia cuando el toque empieza: con mouse o dedo no se mira. Solo con el teclado.
  assert.match(casillero, /const conPuntero = \(\) => \{ e\.conPuntero = true; \};\s+const conTeclado = \(\) => \{ e\.conPuntero = false; \};/);
  assert.match(casillero, /document\.addEventListener\("pointerdown", conPuntero, true\);\s+document\.addEventListener\("keydown", conTeclado, true\);/);
  // Lo que se pone le llega al formulario en el acto, antes de cualquier espera: «Guardar» lo lee enseguida.
  const poner = casillero.slice(casillero.indexOf("const poner = useCallback"), casillero.indexOf("const abrir = useCallback"));
  assert.ok(poner.indexOf("e.onEscribir?.(ahora);") > 0 && poner.indexOf("e.onEscribir?.(ahora);") < poner.indexOf("await"));
});

test("en el iPad se elige sin teclado, la lista no flota y un doble toque no elige un nombre sin querer", () => {
  const casillero = leer("../src/modules/observaciones/entrega/ElegirExterno.jsx");
  // El casillero es un botón: al tocarlo se abre la lista y el teclado no sale. El cursor va solo al renglón de buscar únicamente con mouse.
  assert.match(casillero, /<button type="button" className="externo-puesto" aria-haspopup="listbox" aria-expanded=\{abierto\}/);
  assert.match(casillero, /if \(!conDedo\(\)\) caja\.current\?\.focus\?\.\(\{ preventScroll: true \}\);/);
  assert.match(casillero, /const conDedo = \(\) => typeof window !== "undefined" && !!window\.matchMedia\?\.\("\(pointer: coarse\)"\)\.matches;/);
  // Al tocar el renglón de buscar sí sale el teclado: la lista se sube, dejando lugar para la barra de arriba.
  assert.match(casillero, /raiz\.current\?\.scrollIntoView\?\.\(\{ block: "start", behavior: "smooth" \}\)/);
  assert.match(casillero, /scrollMarginTop: 96/);
  // La lista va en el renglón: adentro de la matriz, que se corre de costado, una flotante se corta.
  assert.doesNotMatch(casillero, /position: "absolute"|position: "fixed"/);
  // Recién abierta no toma un toque: la pantalla se puede haber corrido debajo del dedo.
  assert.match(casillero, /const RECIEN_ABIERTA_MS = 350;/);
  assert.match(casillero, /if \(Date\.now\(\) - estado\.current\.abiertoEn < RECIEN_ABIERTA_MS\) return;/);
  // «Usar lo escrito» va debajo de los que encontró: el que busca tiene primero lo que buscaba. Si no encontró a nadie, es lo único que hay.
  assert.ok(casillero.indexOf('className="usar-lo-escrito"') > casillero.indexOf('role="listbox"'));
  assert.match(casillero, /\{datos && !ofrecidas\.length && !sinEstar && \(/);
});

test("está donde se elige quién lo arregla —la matriz y la ficha— y donde se anota un punto nuevo, en la lista y sobre un plano", () => {
  const casilleros = leer("../src/modules/observaciones/entrega/Casilleros.jsx");
  assert.match(casilleros, /<ElegirExterno valor=\{externo\} leadId=\{observacion\?\.lead_id \?\? null\} onGuardar=\{onExterno\} \/>/);
  assert.doesNotMatch(casilleros, /O un contratista, por su nombre/, "ya no es un casillero para escribir a mano");
  // La matriz y la ficha lo guardan en el punto, como siempre: en `responsable_externo`.
  for (const ruta of ["TablaParaCompletar.jsx", "FichaDelPunto.jsx"]) {
    assert.match(leer(`../src/modules/observaciones/entrega/${ruta}`), /onExterno=\{t => guardar\.enLaObservacion\(o, \{ responsable_externo: String\(t\)\.trim\(\) \|\| null \}, "el Externo"\)\}/, ruta);
  }
  // Al anotar un punto nuevo, el formulario lee lo que se va escribiendo.
  const modulo = leer("../src/modules/observaciones/ModuloObservaciones.jsx");
  assert.match(modulo, /const ElegirExterno = lazy\(\(\) => import\("\.\/entrega\/ElegirExterno"\)\);/, "se trae recién cuando hace falta");
  assert.doesNotMatch(modulo, /^import [^;]*(ElegirExterno|datosDeExternos|externosParaElegir)/m);
  assert.match(modulo, /<ElegirExterno valor=\{nueva\.responsable_externo\} leadId=\{lead\?\.id \?\? null\} estilo=\{inputStyle\}\s+onEscribir=\{t => setNueva\(n => \(\{ \.\.\.n, responsable_externo: t \}\)\)\} \/>/);
  const enElPlano = leer("../src/modules/observaciones/planos/ObservacionNueva.jsx");
  assert.match(enElPlano, /<ElegirExterno valor=\{externo\} leadId=\{leadId\} estilo=\{inputStyle\} onEscribir=\{setExterno\}/);
  // Se les dice Externos (Hernán, 15/12/2026), no «gente de afuera».
  for (const fuente of [casilleros, leer("../src/modules/observaciones/entrega/ElegirExterno.jsx")]) assert.doesNotMatch(fuente, /de afuera/);
});
