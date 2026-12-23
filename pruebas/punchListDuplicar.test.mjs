// El punch list: DUPLICAR UNA LISTA, Y EL NOMBRE DE CADA LISTA (CDE, migración 525).
//
// Hernán, 22/12/2026: «Importante poder duplicar un punch list por si quieres
// proponer dos opciones de gestión... me explico?». Se le llevó dibujado con la
// copia como un borrador que solo veía el equipo, y eligió otra cosa (23/12):
// «ver el cliente las dos op».
//
// Duplicar deja DOS LISTAS DE VERDAD, iguales: las ven el equipo, el cliente y
// los Externos. Como las dos son del mismo día, cada una lleva su nombre
// —«Opción A», «Opción B»—, y ese nombre se dice en todos los lugares donde se
// nombra la lista. Las fotos no se copian en el depósito: las dos listas
// apuntan al mismo archivo, y por eso quitar una foto de una no se lo lleva.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import {
  SIN_525, LARGO_DEL_NOMBRE, mismoNombre, nombreDeLaLista, conSuNombre, enOrdenDeNombre, hayOtraLista, nombresDeLasOtras,
  nombresParaDuplicar, porQueNoEsNombre, porQueNoSeDuplica, seDuplicoDice,
} from "../src/modules/observaciones/entrega/nombreDeLaLista.js";
import { seBorroLaListaDice } from "../src/modules/observaciones/entrega/listaDeEntrega.js";
import { nombreDelPdfDeLaLista, resumenDeLaLista } from "../src/modules/observaciones/entrega/filasDeEntrega.js";
import { listasQueVe } from "../api/_entregaDelExterno.js";
import { correoDeLaLista } from "../api/_avisoDeEntrega.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const sinComentarios = texto => texto.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const trozo = (fuente, desde, hasta) => fuente.slice(fuente.indexOf(desde), fuente.indexOf(hasta, fuente.indexOf(desde)));
const reglas = leer("../src/modules/observaciones/entrega/nombreDeLaLista.js");
const datos = leer("../src/modules/observaciones/entrega/datosDeEntrega.js");
const panel = leer("../src/modules/observaciones/entrega/PanelDeEntrega.jsx");
const modulo = leer("../src/modules/observaciones/ModuloObservaciones.jsx");
const observacionesJs = leer("../src/modules/observaciones/observaciones.js");
const migracion = leer("../supabase/migrations/525_punch_list_duplicar.sql");
const sql = migracion.replace(/^\s*--.*$/gm, "");

// Un proyecto con su punch list, un recorrido con el cliente y uno interno.
const lista = { id: 3, lead_id: 40, fecha: "2026-12-21", tipo: "entrega", nota: "", cerrada_at: null };
const conCliente = { id: 2, lead_id: 40, fecha: "2026-12-14", tipo: "cliente", nota: "Visita antes de enlucir." };
const interna = { id: 1, lead_id: 40, fecha: "2026-12-09", tipo: "interna", nota: "Opción A" };
const opcionA = { ...lista, nota: "Opción A" };
const opcionB = { ...lista, id: 8, nota: "Opción B" };

// ── El nombre de cada lista ──────────────────────────────────────────────────

test("El nombre de un punch list va en la nota de su recorrido, sin espacios de más; una lista sola no tiene nombre", () => {
  assert.equal(nombreDeLaLista(lista), "");
  assert.equal(nombreDeLaLista({ ...lista, nota: null }), "");
  assert.equal(nombreDeLaLista(opcionA), "Opción A");
  assert.equal(nombreDeLaLista({ ...lista, nota: "  Plan   económico " }), "Plan económico");
});

test("La nota de un recorrido interno o con el cliente no es un nombre: ahí sigue siendo una nota", () => {
  assert.equal(nombreDeLaLista(conCliente), "");
  assert.equal(nombreDeLaLista(interna), "");
  assert.equal(nombreDeLaLista(null), "");
});

test("Con nombre, la lista se dice «Lista del 21 dic · Opción A»; sin nombre, como siempre", () => {
  assert.equal(conSuNombre("Lista del 21 dic", opcionA), "Lista del 21 dic · Opción A");
  assert.equal(conSuNombre("Lista del 21 dic", lista), "Lista del 21 dic");
  assert.equal(conSuNombre("2026-12-14 · Con el cliente", conCliente), "2026-12-14 · Con el cliente", "la nota de una visita no se pega a su nombre");
});

test("«Opción A» y «opción a» son el mismo nombre: no se distinguen por las mayúsculas ni por los espacios", () => {
  assert.equal(mismoNombre("Opción A", " opción  a "), true);
  assert.equal(mismoNombre("Opción A", "Opción B"), false);
});

test("«Opción A» va antes que «Opción B», aunque la copia sea la más nueva y la base la mande primera", () => {
  const delDiaSiguiente = { ...lista, id: 9, fecha: "2026-12-22", nota: "" };
  const comoLlegan = [delDiaSiguiente, opcionB, opcionA, conCliente, interna];
  assert.deepEqual(enOrdenDeNombre(comoLlegan).map(r => r.id), [9, 3, 8, 2, 1]);
  assert.deepEqual(comoLlegan.map(r => r.id), [9, 8, 3, 2, 1], "la lista que llegó no se toca");
});

test("Solo cambian de lugar entre ellas las del mismo día que tienen nombre: lo demás queda donde estaba", () => {
  const sinNombre = { ...lista, id: 5 };
  const opcionC = { ...lista, id: 12, nota: "Opción C" };
  const otroDia = { ...lista, id: 20, fecha: "2026-12-10", nota: "Antes" };
  assert.deepEqual(enOrdenDeNombre([opcionC, sinNombre, opcionB, opcionA, otroDia]).map(r => r.id), [3, 5, 8, 12, 20]);
  assert.deepEqual(enOrdenDeNombre([opcionB, lista]).map(r => r.id), [8, 3], "una sola con nombre no se mueve");
  // «Opción 10» va después de «Opción 2»: los números se leen como números.
  assert.deepEqual(enOrdenDeNombre([{ ...lista, id: 1, nota: "Opción 10" }, { ...lista, id: 2, nota: "opción 2" }]).map(r => r.id), [2, 1]);
  assert.deepEqual(enOrdenDeNombre(null), []);
});

test("En el enlace del Externo las listas llegan con el nombre ya leído, y se ordenan igual", () => {
  const delExterno = [{ id: 8, fecha: "2026-12-21", nombre: "Opción B" }, { id: 3, fecha: "2026-12-21", nombre: "Opción A" }];
  assert.deepEqual(enOrdenDeNombre(delExterno, l => l.nombre).map(l => l.id), [3, 8]);
});

// ── Duplicar: los dos nombres ───────────────────────────────────────────────

test("Al duplicar una lista sin nombre se propone «Opción A» para ella y «Opción B» para la copia", () => {
  assert.deepEqual(nombresParaDuplicar(lista, [lista, conCliente, interna]), { nombre: "Opción A", copia: "Opción B" });
});

test("Una lista que ya tiene nombre lo conserva, y la copia toma la primera «Opción» que nadie usa en ese proyecto", () => {
  assert.deepEqual(nombresParaDuplicar(opcionB, [opcionA, opcionB]), { nombre: "Opción B", copia: "Opción C" });
  assert.deepEqual(nombresParaDuplicar(opcionA, [opcionA, opcionB]), { nombre: "Opción A", copia: "Opción C" });
  assert.deepEqual(nombresParaDuplicar({ ...lista, nota: "Plan económico" }, []), { nombre: "Plan económico", copia: "Opción A" });
  // El «Opción A» de un recorrido interno es una nota, no un nombre: no ocupa la letra.
  assert.deepEqual(nombresDeLasOtras([lista, conCliente, interna], lista), []);
  // Y el de una lista de otro proyecto tampoco.
  assert.deepEqual(nombresDeLasOtras([{ ...opcionA, id: 70, lead_id: 99 }], lista), []);
});

test("No se duplica sin los dos nombres, con los dos iguales, con uno repetido en el proyecto, con uno muy largo, ni una lista sin puntos", () => {
  const con = (nombre, copia, mas = {}) => porQueNoSeDuplica({ nombre, copia, puntos: 12, ...mas }, ["Opción C"]);
  assert.equal(con("Opción A", "Opción B"), "");
  assert.equal(con("  ", "Opción B"), "Poné cómo se llama esta lista, para no confundirla con su copia.");
  assert.equal(con("Opción A", ""), "Poné cómo se llama la copia, para no confundirla con esta.");
  assert.equal(con("Opción A", " opción a "), "Las dos listas no se pueden llamar igual.");
  assert.equal(con("Opción A", "opción c"), "En este proyecto ya hay otra lista con ese nombre: poné uno distinto.");
  assert.equal(con("OPCIÓN C", "Opción B"), "En este proyecto ya hay otra lista con ese nombre: poné uno distinto.");
  assert.equal(con("Opción A", "x".repeat(LARGO_DEL_NOMBRE + 1)), "El nombre es demasiado largo (40 letras como mucho).");
  assert.equal(con("Opción A", "x".repeat(LARGO_DEL_NOMBRE)), "");
  assert.equal(con("Opción A", "Opción B", { puntos: 0 }), "La lista no tiene ningún punto: no hay qué duplicar.");
});

test("La pantalla avisa con las mismas palabras que la base, que lo vuelve a mirar al duplicar", () => {
  for (const frase of [
    "Poné cómo se llama esta lista, para no confundirla con su copia.", "Poné cómo se llama la copia, para no confundirla con esta.",
    "El nombre es demasiado largo (40 letras como mucho).", "Las dos listas no se pueden llamar igual.",
    "En este proyecto ya hay otra lista con ese nombre: poné uno distinto.", "La lista no tiene ningún punto: no hay qué duplicar.",
  ]) assert.ok(sql.includes(`raise exception '${frase}'`), frase);
  assert.equal(LARGO_DEL_NOMBRE, 40);
  assert.match(sql, /if length\(suyo\) > 40 or length\(copia\) > 40 then/);
});

test("Cambiarle el nombre a una lista: vacío es sacárselo; repetido o muy largo no sirve", () => {
  assert.equal(porQueNoEsNombre("", ["Opción A"]), "");
  assert.equal(porQueNoEsNombre("Plan económico", ["Opción A"]), "");
  assert.equal(porQueNoEsNombre(" opción a", ["Opción A"]), "En este proyecto ya hay otra lista con ese nombre: poné uno distinto.");
  assert.equal(porQueNoEsNombre("x".repeat(41)), "El nombre es demasiado largo (40 letras como mucho).");
});

test("Ponerle nombre se ofrece cuando hay otra lista de entrega en el proyecto: una sola no lo necesita", () => {
  assert.equal(hayOtraLista([lista, conCliente, interna], lista), false);
  assert.equal(hayOtraLista([opcionA, opcionB], opcionA), true);
  assert.match(panel, /\{editable && nombrando == null && \(comoSeLlama \|\| hayOtraLista\(listas, recorrido\)\) && \(/);
});

test("Ya duplicada, se dice cuál es la copia, que tiene lo mismo, cómo quedó la original y que las ven todos", () => {
  const dice = seDuplicoDice({ nombre: "Opción A", copia: "Opción B", puntos: 12, fotos: 12 });
  assert.equal(dice, "Esta es la copia, «Opción B»: tiene los mismos 12 puntos, con sus fotos. La original quedó como «Opción A». "
    + "Las dos las ven el equipo, el cliente y los Externos; la que no se elija se borra con «Borrar la lista».");
  assert.match(seDuplicoDice({ nombre: "A", copia: "B", puntos: 1, fotos: 1 }), /tiene el mismo punto, con su foto\./);
  assert.match(seDuplicoDice({ nombre: "A", copia: "B", puntos: 3, fotos: 0 }), /tiene los mismos 3 puntos\. La original/);
});

// ── El nombre, en cada lugar donde se nombra la lista ───────────────────────

test("En FOREMAN el nombre va en el botón de cada lista y arriba del panel, y se puede cambiar ahí mismo", () => {
  // También para quien ve las listas de entrega en «Observaciones», porque no tiene la entrada «Punch list».
  assert.match(modulo, /\{conSuNombre\(enPunchList \? `Lista del \$\{dia\(rec\.fecha\)\}` : `\$\{dia\(rec\.fecha\)\} · \$\{t\.label\}`, rec\)\} <span/);
  assert.match(panel, /const comoSeLlama = nombreDeLaLista\(recorrido\);/);
  assert.match(panel, /\{comoSeLlama && nombrando == null && <strong className="nombre-de-la-lista"/);
  assert.match(panel, /const noSirve = porQueNoEsNombre\(nombrando, lasOtras\);\s+if \(noSirve\) \{ setAviso\(noSirve\); return; \}/);
  assert.match(panel, /const error = await nombrarLaLista\(recorrido, nombrando\);/);
  assert.match(datos, /export const nombrarLaLista = \(recorrido, nombre\) => guardarRecorrida\(recorrido\.id, \{ nota: String\(nombre \?\? ""\)\.replace\(\/\\s\+\/g, " "\)\.trim\(\) \|\| null \}\);/);
});

test("En la pantalla las listas van por su nombre, y la que se abre al entrar sale de ese orden", () => {
  assert.match(modulo, /const enOrden = enOrdenDeNombre\(va\.recorridos\);\s+setRecorridas\(enOrden\);/);
  assert.match(modulo, /enOrden\.some\(x => x\.id === sel\) \? sel : listaQueSeAbre\(enOrden\)\?\.id \?\? null/);
});

test("El PDF dice de cuál lista es: en su encabezado, en el nombre del archivo y en el mensaje que lo acompaña", () => {
  assert.equal(nombreDelPdfDeLaLista({ proyecto: "Casa Pérez", hoy: "2026-12-23", nombre: "Opción B" }), "Lista de entrega - Casa Perez - Opcion B - 2026-12-23.pdf");
  assert.equal(nombreDelPdfDeLaLista({ proyecto: "Casa Pérez", hoy: "2026-12-23", nombre: "Opción B", deQuien: "Luis Andrade" }), "Lista de entrega - Casa Perez - Opcion B - Luis Andrade - 2026-12-23.pdf");
  assert.equal(nombreDelPdfDeLaLista({ proyecto: "Casa Pérez", hoy: "2026-12-23" }), "Lista de entrega - Casa Perez - 2026-12-23.pdf", "sin nombre, como siempre");
  assert.equal(resumenDeLaLista({ proyecto: "Casa Pérez", fecha: "2026-12-21", nombre: "Opción B" }).split("\n")[0], "Lista de entrega · Casa Pérez · Opción B");
  assert.equal(resumenDeLaLista({ proyecto: "Casa Pérez", fecha: "2026-12-21" }).split("\n")[0], "Lista de entrega · Casa Pérez");
  const pdf = leer("../src/modules/observaciones/entrega/pdfDeEntrega.js");
  assert.match(pdf, /const comoSeLlama = nombreDeLaLista\(recorrido\);/);
  assert.match(pdf, /comoSeLlama \? \["Nombre", papel\(comoSeLlama\)\] : null,/);
  assert.match(pdf, /nombreDelPdfDeLaLista\(\{ proyecto, hoy, deQuien, nombre: comoSeLlama \}\)/);
  assert.match(pdf, /resumenDeLaLista\(\{ proyecto, fecha: recorrido\?\.fecha, cerrada, avance, filas, soloLoQueFalta, deQuien, nombre: comoSeLlama \}\)/);
});

test("El cliente ve las dos listas en su enlace, cada una con su nombre y «Opción A» primero", () => {
  const portal = leer("../src/portal/PortalCliente.jsx");
  assert.match(portal, /: enOrdenDeNombre\(recorridas\)\.map\(rec => \{/);
  assert.match(portal, /\{entrega \? "Lista de entrega" : "Visita"\} del \{dia\(rec\.fecha\)\}\{nombreDeLaLista\(rec\) \? <span className="nombre-de-la-lista"> · \{nombreDeLaLista\(rec\)\}<\/span> : null\}/);
  // El servidor ya le mandaba la nota de cada recorrido: no hizo falta tocarlo.
  assert.match(leer("../api/portal.js"), /obra_recorridas\?lead_id=eq\.\$\{lead\.id\}&tipo=in\.\(cliente,entrega\)&select=id,fecha,tipo,nota,participantes/);
});

test("El Externo también ve las dos, cada una con su nombre", () => {
  const acceso = { id: 31, lead_id: 15, nombre: "Carpintería Ruiz" };
  const recorridos = [{ id: 7, fecha: "2026-12-14", tipo: "entrega", nota: " Opción A ", cerrada_at: null }, { id: 9, fecha: "2026-12-14", tipo: "entrega", nota: "Opción B", cerrada_at: null },
    { id: 11, fecha: "2026-12-01", tipo: "entrega", nota: null, cerrada_at: null }];
  const punto = (id, recorrida_id) => ({ id, recorrida_id, titulo: `Punto ${id}`, estado: "abierta", responsable_externo: "Carpintería Ruiz", visible_cliente: true });
  const ve = listasQueVe({ acceso, recorridos, observaciones: [punto(101, 7), punto(201, 9), punto(301, 11)] });
  assert.deepEqual(ve.map(l => [l.id, l.nombre]).sort((a, b) => a[0] - b[0]), [[7, "Opción A"], [9, "Opción B"], [11, ""]]);
  const servidor = leer("../api/_entregaDelExterno.js");
  assert.match(servidor, /obra_recorridas\?lead_id=eq\.\$\{acceso\.lead_id\}&tipo=eq\.\$\{ENTREGA\}&select=id,fecha,tipo,nota,cerrada_at&order=id/);
  const pagina = leer("../src/modules/observaciones/entrega/ListaDelExterno.jsx");
  assert.match(pagina, /\{enOrdenDeNombre\(listas, l => l\.nombre\)\.map\(l => \{/);
  assert.match(pagina, /\{l\.nombre \? <strong className="nombre-de-la-lista"[^>]*>\{l\.nombre\} · <\/strong> : null\}Recorrido del \{diaLargo\(l\.fecha\)\}/);
});

test("El correo a un responsable dice de cuál lista se le manda", () => {
  const puntos = [{ id: 1, numero: 1, titulo: "Gotea la llave", estado: "abierta" }];
  const con = correoDeLaLista({ nombre: "Luis", proyecto: "Casa Lasso", fecha: "2026-12-14", lista: "Opción B", puntos, total: 3, faltan: 2 });
  assert.ok(con.cuerpo.includes("del recorrido del 14 de diciembre de 2026 («Opción B»)."), con.cuerpo.slice(0, 300));
  const sin = correoDeLaLista({ nombre: "Luis", proyecto: "Casa Lasso", fecha: "2026-12-14", puntos, total: 3, faltan: 2 });
  assert.ok(sin.cuerpo.includes("del recorrido del 14 de diciembre de 2026."), "sin nombre, como siempre");
  // Un nombre lo escribe una persona: va escapado.
  assert.ok(correoDeLaLista({ nombre: "Luis", fecha: "2026-12-14", lista: "<b>A</b>", puntos, total: 1, faltan: 1 }).cuerpo.includes("(«&lt;b&gt;A&lt;/b&gt;»)"));
  const servidor = leer("../api/_avisoDeEntrega.js");
  assert.match(servidor, /obra_recorridas\?id=eq\.\$\{recorridaId\}&select=id,lead_id,fecha,tipo,nota/);
  assert.match(servidor, /fecha: recorrido\.fecha, lista: String\(recorrido\.nota \|\| ""\)\.replace\(\/\\s\+\/g, " "\)\.trim\(\), puntos: conNumero\(puntos\)/);
});

test("Al anotar desde un plano, «De qué recorrida» dice el nombre de cada lista", () => {
  const nueva = leer("../src/modules/observaciones/planos/ObservacionNueva.jsx");
  assert.match(nueva, /\{conSuNombre\(`\$\{r\.fecha\} · \$\{TIPOS_RECORRIDA\[r\.tipo\]\?\.label \|\| r\.tipo\}`, r\)\}/);
});

test("Al borrar una de las dos se dice cuál se borró", () => {
  assert.equal(seBorroLaListaDice("21/12/2026", { puntos: 12, documentos: 0 }, "Opción B"), "Se borró la lista del 21/12/2026 («Opción B»), con sus 12 puntos.");
  assert.equal(seBorroLaListaDice("21/12/2026", { puntos: 12, documentos: 2 }), "Se borró la lista del 21/12/2026, con sus 12 puntos y sus 2 documentos.");
  assert.match(panel, /onBorrada\?\.\(seBorroLaListaDice\(fechaCorta\(recorrido\.fecha\), r, comoSeLlama\)\);/);
});

// ── La pantalla: el botón «Duplicar» ────────────────────────────────────────

test("Duplica quien edita el proyecto; también una lista cerrada, porque la copia nace abierta", () => {
  assert.match(panel, /\{editable && !duplicando && \(\s+<Button variant="outline" size="sm" className="duplicar-la-lista" disabled=\{!observaciones\.length \|\| ocupado\}/);
  const boton = trozo(panel, "{editable && !duplicando && (", "{editable && !cerrada && !preguntando && (");
  assert.doesNotMatch(boton, /cerrada/, "no depende de que la lista esté abierta");
  assert.match(boton, /setDuplicando\(nombresParaDuplicar\(recorrido, listas\)\)/);
});

test("Antes de duplicar se dice qué pasa: quiénes ven las dos, qué no lleva la copia y cómo se elige después", () => {
  const pregunta = trozo(panel, "{duplicando && (", "{porBorrar && (");
  assert.match(pregunta, /Las dos las ven el equipo, el cliente y los Externos\. La que no se elija se borra con «Borrar la lista»\./);
  assert.match(pregunta, /La copia no lleva los documentos que leyó NOVA ni los pines de los planos, y no se le mandó a nadie\. Cada responsable va a ver sus puntos en las dos\./);
  assert.match(pregunta, /aria-label="Nombre de esta lista" value=\{duplicando\.nombre\} maxLength=\{LARGO_DEL_NOMBRE\}/);
  assert.match(pregunta, /aria-label="Nombre de la copia" value=\{duplicando\.copia\} maxLength=\{LARGO_DEL_NOMBRE\}/);
  assert.doesNotMatch(sinComentarios(panel), /window\.confirm|window\.prompt/, "no se pregunta con la ventana del navegador: en el iPad tapa la pantalla");
});

test("Con los nombres mal no se le pide nada a la base: se avisa ahí mismo", () => {
  const duplicarla = trozo(panel, "async function duplicarla() {", "async function ponerleNombre() {");
  const avisa = duplicarla.indexOf("const noSePuede = porQueNoSeDuplica({ ...duplicando, puntos: observaciones.length }, lasOtras);");
  const frena = duplicarla.indexOf("if (noSePuede) { setAviso(noSePuede); return; }");
  const pide = duplicarla.indexOf("await duplicarLaLista(recorrido, { ...duplicando, quien })");
  assert.ok(avisa > 0 && frena > avisa && pide > frena);
  assert.match(duplicarla, /if \(r\.error\) \{ setOcupado\(false\); setAviso\(`No se duplicó: \$\{r\.error\}`\); return; \}/);
});

test("Duplicada, la pantalla pasa a la copia y lo dice; el aviso se va al cambiar de lista o de nombre", () => {
  assert.match(panel, /await onDuplicada\?\.\(\{ recorrida: r\.recorrida, frase: seDuplicoDice\(r\) \}\);/);
  assert.match(modulo, /listas=\{recorridas\} onDuplicada=\{async \(\{ recorrida, frase \}\) => \{ setSeBorro\(""\); setSeDuplico\(\{ lista: recorrida, frase \}\); await cargar\(\); setRecorridaSel\(recorrida\); \}\}/);
  assert.match(modulo, /\{seDuplico && seDuplico\.lista === recorridaSel && \(\s+<div role="status" className="se-duplico-la-lista"/);
  assert.match(modulo, /onClick=\{\(\) => \{ if \(rec\.id !== recorridaSel\) setSeDuplico\(null\); setRecorridaSel\(/);
  assert.match(modulo, /onCambio=\{\(\) => \{ setSeDuplico\(null\); return cargar\(\); \}\}/);
});

test("A la base se le pide duplicar con la lista, los dos nombres y quién lo hace; sin la migración 525 se dice cuál falta", () => {
  const duplicar = trozo(datos, "export async function duplicarLaLista(", "export const nombrarLaLista");
  assert.match(duplicar, /supabase\.rpc\("entrega_lista_duplicar", \{\s+p_recorrida: recorrido\.id, p_nombre: nombre, p_nombre_copia: copia, p_autor_id: quien\?\.id \?\? null, p_autor_nombre: quien\?\.name \|\| null,\s+\}\);/);
  assert.match(duplicar, /if \(error\) return \{ error: noEsta\(error\) \? SIN_525 : error\.message \|\| "No se pudo duplicar\. Probá de nuevo\." \};/);
  assert.match(duplicar, /if \(data\?\.recorrida == null\) return \{ error: "No se pudo duplicar\. Probá de nuevo\." \};/);
  assert.equal(SIN_525, "Falta la migración 525 del CDE en esta base.");
});

// ── Las fotos: un archivo, dos listas ────────────────────────────────────────

test("Quitar una foto saca el archivo del depósito solo si ningún otro punto lo usa: la copia apunta al mismo archivo", () => {
  const quitar = trozo(observacionesJs, "export async function borrarFotoObs(foto) {", "\n}\n");
  const cuenta = quitar.indexOf('supabase.from("observacion_fotos").select("id", { count: "exact", head: true })');
  const saca = quitar.indexOf('if (!otras.error && otras.count === 0) await supabase.storage.from("task-files").remove([foto.storage_path]);');
  const borra = quitar.indexOf('await supabase.from("observacion_fotos").delete().eq("id", foto.id);');
  assert.ok(cuenta > 0 && saca > cuenta && borra > saca, "primero se cuenta quién más lo usa, y la fila se borra al final");
  assert.match(quitar, /\.eq\("storage_path", foto\.storage_path\)\.neq\("id", foto\.id\);/);
  // Si no se pudo contar, el archivo queda: `otras.error` frena el `remove`.
  assert.equal((quitar.match(/\.remove\(/g) || []).length, 1);
});

test("La copia no copia archivos: sus fotos llevan la misma dirección en el depósito", () => {
  assert.match(sql, /insert into public\.observacion_fotos \(observacion_id, momento, storage_path, descripcion, autor_id, autor_nombre, created_at\)\s+select punto, f\.momento, f\.storage_path, f\.descripcion, f\.autor_id, f\.autor_nombre, f\.created_at\s+from public\.observacion_fotos f where f\.observacion_id = o\.id order by f\.id;/);
  assert.doesNotMatch(sql, /storage\.objects/);
});

// ── La migración 525 ─────────────────────────────────────────────────────────

test("La base duplica de una vez o nada, con quien entró como firma, y devuelve cuál es la copia y cuánto llevó", () => {
  assert.match(sql, /create or replace function public\.entrega_lista_duplicar\(\s+p_recorrida\s+bigint,\s+p_nombre\s+text,\s+p_nombre_copia\s+text,\s+p_autor_id\s+bigint default null,\s+p_autor_nombre\s+text\s+default null\s+\) returns jsonb\s+language plpgsql security definer set search_path = public/);
  assert.match(sql, /r := public\.entrega_lista\(p_recorrida, false\);\s+select \* into firma from public\.entrega_firma\(p_autor_id, p_autor_nombre\);/);
  assert.match(sql, /return jsonb_build_object\('recorrida', nueva, 'puntos', puntos, 'fotos', fotos, 'nombre', suyo, 'nombre_copia', copia\);/);
  // Todo se comprueba antes de escribir nada.
  const primeraEscritura = sql.indexOf("update public.obra_recorridas x set nota = suyo");
  for (const m of sql.matchAll(/raise exception/g)) assert.ok(m.index < primeraEscritura, "ningún aviso después de empezar a escribir");
});

test("La copia nace abierta y firmada por quien duplica, del mismo día y con los mismos participantes", () => {
  assert.match(sql, /insert into public\.obra_recorridas \(lead_id, obra_id, fecha, tipo, nota, participantes, created_by, created_nombre\)\s+values \(r\.lead_id, r\.obra_id, r\.fecha, r\.tipo, copia, r\.participantes, firma\.id, firma\.nombre\)\s+returning id into nueva;/);
});

test("Cada punto va como está y en su orden —el mismo número en las dos—, con su comentario, horario y categoría, sus responsables y sus notas", () => {
  assert.match(sql, /for o in select \* from public\.obra_observaciones x where x\.recorrida_id = r\.id order by x\.id loop/);
  const punto = trozo(sql, "insert into public.obra_observaciones (", "returning id into punto;");
  for (const columna of ["titulo", "detalle", "ubicacion", "estado", "prioridad", "fecha_limite", "responsable_externo", "resuelta_at", "verificada_at", "cierre_nota",
    "visible_cliente", "cliente_visto_at", "cliente_conforme", "cliente_nota"]) assert.ok(punto.includes(`o.${columna}`), columna);
  const suyo = trozo(sql, "insert into public.entrega_puntos (", "from public.entrega_puntos p where p.observacion_id = o.id;");
  for (const columna of ["acuerdo", "hora_ingreso", "hora_salida", "realizacion_fecha", "culmino_fecha", "culmino_hora", "categoria"]) assert.ok(suyo.includes(`p.${columna}`), columna);
  assert.match(sql, /insert into public\.observacion_responsables \(observacion_id, usuario_id, nombre, created_at\)/);
  assert.match(sql, /insert into public\.observacion_notas \(observacion_id, texto, autor_id, autor_nombre, de_cliente, created_at\)/);
});

test("La copia no lleva los documentos de NOVA, los pines de los planos, lo que subió un Externo ni a quién se le mandó", () => {
  // De qué página salió cada punto tampoco: el documento queda en la original.
  assert.match(sql, /select punto, p\.organizacion_id, p\.acuerdo, p\.acuerdo_por, p\.acuerdo_nombre, p\.acuerdo_at, '\[\]'::jsonb,/);
  for (const tabla of ["entrega_documentos", "entrega_leidos", "observacion_marcas", "entrega_subidas", "entrega_avisos", "proyecto_archivos"]) {
    assert.doesNotMatch(sql, new RegExp(`insert into public\\.${tabla}\\b`), tabla);
  }
});

test("La migración 525 no cambia ninguna tabla ni otra función, la usan solo el equipo y el servidor, y se puede correr más de una vez", () => {
  assert.doesNotMatch(sql, /\b(alter table|create table|drop |delete from|truncate)\b/i);
  assert.equal((sql.match(/create or replace function/g) || []).length, 1);
  assert.match(sql, /revoke all on function public\.entrega_lista_duplicar\(bigint, text, text, bigint, text\) from public, anon;/);
  assert.match(sql, /grant execute on function public\.entrega_lista_duplicar\(bigint, text, text, bigint, text\) to authenticated, service_role;/);
});

// ── Dónde vive ───────────────────────────────────────────────────────────────

test("Las reglas de los nombres no traen nada de otro archivo, y nada de esto agrega una función al servidor", () => {
  assert.doesNotMatch(sinComentarios(reglas), /\bimport\b|\brequire\(/);
  // La pantalla de Observaciones no carga de entrada lo que lee y guarda la lista: eso entra con el panel.
  assert.doesNotMatch(modulo, /from\s+"[^"]*datosDeEntrega"/);
  const funciones = readdirSync(new URL("../api/", import.meta.url)).filter(f => f.endsWith(".js") && !f.startsWith("_"));
  assert.ok(funciones.length <= 12, `Vercel deja 12 funciones y hay ${funciones.length}`);
});
