// Los documentos del CDE: qué revisión sigue, a qué estado se puede pasar y
// qué código se propone. Hernán, 1/12/2026, al aprobar el plan: «letras
// mientras está en revisión (A, B, C) y números desde que se emite para
// construcción (0, 1, 2). Que sea configurable por organización», y «lo propone
// FOREMAN con el formato proyecto-disciplina-número (ej. RBG-ARQ-101), y se
// puede corregir».
//
// Un plano con la letra equivocada se construye igual: nadie lo nota hasta que
// está hecho. Por eso estas cuentas no se dejan a ojo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  siguienteRevision, emisionQueSigue, esquemaDe, letrasDeNumero, numeroDeLetras, revisionRepetida, vigenteDe, enOrden,
  pasosDesde, puedePasar, estadoDice, ORDEN_DE_ESTADOS,
  siglaDe, siglaLimpia, proponerCodigo, codigoLimpio, codigoRepetido,
  claseDeArchivo, porQueNoEntra, topeDe, rutaDeRevision,
  porDisciplina, filtrar, cuentaPorEstado, movimientoDice, tituloDelPedido, aprobacionDe,
} from "../src/modules/documentos/reglas.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const MB = 1024 * 1024;

// ── Las revisiones ──

test("la primera revisión de un documento es la A; la primera para construcción, la 0", () => {
  assert.equal(siguienteRevision([], "revision"), "A");
  assert.equal(siguienteRevision([], "construccion"), "0");
});

test("en revisión siguen las letras: A, B, C", () => {
  const revs = [{ revision: "A", emision: "revision" }, { revision: "B", emision: "revision" }];
  assert.equal(siguienteRevision(revs, "revision"), "C");
});

test("al emitirse para construcción arranca en 0, aunque en revisión ya fuera por la C", () => {
  const revs = [{ revision: "A", emision: "revision" }, { revision: "B", emision: "revision" }, { revision: "C", emision: "revision" }];
  assert.equal(siguienteRevision(revs, "construccion"), "0");
  assert.equal(siguienteRevision([...revs, { revision: "0", emision: "construccion" }, { revision: "1", emision: "construccion" }], "construccion"), "2");
});

test("después de la Z viene la AA, no un símbolo", () => {
  assert.equal(letrasDeNumero(26), "Z");
  assert.equal(letrasDeNumero(27), "AA");
  assert.equal(numeroDeLetras("AA"), 27);
  assert.equal(siguienteRevision([{ revision: "Z", emision: "revision" }], "revision"), "AA");
});

test("una revisión corregida a mano con otro formato no rompe la cuenta de las demás", () => {
  const revs = [{ revision: "A", emision: "revision" }, { revision: "B1", emision: "revision" }, { revision: "B", emision: "revision" }];
  assert.equal(siguienteRevision(revs, "revision"), "C");
  // Y en números, una letra colada no cuenta.
  assert.equal(siguienteRevision([{ revision: "0", emision: "construccion" }, { revision: "X", emision: "construccion" }], "construccion"), "1");
});

test("cada organización elige cómo numera; sin elegir, letras y después números", () => {
  assert.deepEqual(esquemaDe(null), { revision: "letras", construccion: "numeros" });
  assert.deepEqual(esquemaDe({ revisiones: { revision: "numeros", construccion: "letras" } }), { revision: "numeros", construccion: "letras" });
  // Un valor que no existe no deja al documento sin numeración.
  assert.deepEqual(esquemaDe({ revisiones: { revision: "romanos" } }), { revision: "letras", construccion: "numeros" });
  const todoNumeros = esquemaDe({ revisiones: { revision: "numeros", construccion: "numeros" } });
  assert.equal(siguienteRevision([], "revision", todoNumeros), "0");
  assert.equal(siguienteRevision([{ revision: "0", emision: "revision" }], "revision", todoNumeros), "1");
});

test("un documento que ya se emitió para construcción no vuelve solo a las letras", () => {
  assert.equal(emisionQueSigue([{ revision: "A", emision: "revision" }]), "revision");
  assert.equal(emisionQueSigue([{ revision: "A", emision: "revision" }, { revision: "0", emision: "construccion" }]), "construccion");
});

test("no se puede subir dos veces la misma revisión, se escriba como se escriba", () => {
  const revs = [{ revision: "A" }, { revision: "B" }];
  assert.equal(revisionRepetida(revs, " b "), true);
  assert.equal(revisionRepetida(revs, "C"), false);
  assert.equal(revisionRepetida(revs, ""), false);
});

test("la vigente es la que nadie reemplazó, y la lista va de la más nueva a la más vieja", () => {
  const revs = [
    { id: 1, revision: "A", created_at: "2026-12-01T10:00:00Z", reemplazada_at: "2026-12-03T09:00:00Z" },
    { id: 2, revision: "B", created_at: "2026-12-03T09:00:00Z", reemplazada_at: null },
  ];
  assert.equal(vigenteDe(revs).revision, "B");
  assert.deepEqual(enOrden(revs).map(r => r.revision), ["B", "A"]);
  assert.equal(vigenteDe([]), null);
});

// ── Los estados ──

test("los estados van En curso → Liberado → Aprobado → Archivado, de a un paso", () => {
  assert.deepEqual(ORDEN_DE_ESTADOS, ["en_curso", "compartido", "aprobado", "archivado"]);
  assert.equal(puedePasar("en_curso", "compartido"), true);
  assert.equal(puedePasar("compartido", "aprobado"), true);
  assert.equal(puedePasar("aprobado", "archivado"), true);
  // No se aprueba lo que nunca se compartió.
  assert.equal(puedePasar("en_curso", "aprobado"), false);
});

test("lo compartido puede volver a En curso; lo aprobado no vuelve atrás y de archivado no se sale", () => {
  assert.equal(puedePasar("compartido", "en_curso"), true);
  assert.equal(puedePasar("aprobado", "compartido"), false);
  assert.equal(puedePasar("aprobado", "en_curso"), false);
  assert.deepEqual(pasosDesde("archivado"), []);
  assert.deepEqual(pasosDesde("no-existe"), []);
  assert.equal(estadoDice("en_curso"), "En curso");
});

// ── El código ──

test("la sigla se propone del nombre del proyecto: RES BG es RBG", () => {
  assert.equal(siglaDe("RES BG"), "RBG");
  assert.equal(siglaDe("Casa Machala"), "CM");
  assert.equal(siglaDe("Aeropuerto"), "AER");
  assert.equal(siglaDe("Edificio de la Colón"), "EC");
  assert.equal(siglaDe(""), "PRY");
  assert.equal(siglaLimpia(" rbg-2 "), "RBG2");
});

test("el código es proyecto-disciplina-número y arranca en 101", () => {
  assert.equal(proponerCodigo({ sigla: "RBG", disciplina: "ARQ", codigos: [] }), "RBG-ARQ-101");
});

test("el número sigue al más alto de esa disciplina, sin mirar las otras", () => {
  const codigos = ["RBG-ARQ-101", "RBG-ARQ-102", "RBG-EST-101", "RBG-ARQ-110"];
  assert.equal(proponerCodigo({ sigla: "RBG", disciplina: "ARQ", codigos }), "RBG-ARQ-111");
  assert.equal(proponerCodigo({ sigla: "RBG", disciplina: "EST", codigos }), "RBG-EST-102");
  assert.equal(proponerCodigo({ sigla: "RBG", disciplina: "HID", codigos }), "RBG-HID-101");
});

test("un código corregido a mano con otro formato no cuenta ni estorba", () => {
  const codigos = ["RBG-ARQ-101", "PLANTA-BAJA", "RBG-ARQ-10A", "rbg-arq-105"];
  assert.equal(proponerCodigo({ sigla: "RBG", disciplina: "ARQ", codigos }), "RBG-ARQ-106");
  assert.equal(proponerCodigo({ sigla: "", disciplina: "ARQ", codigos }), "");
});

test("el código no se repite en el proyecto, se escriba como se escriba", () => {
  const docs = [{ id: 1, codigo: "RBG-ARQ-101" }, { id: 2, codigo: "RBG-ARQ-102" }];
  assert.equal(codigoRepetido(docs, "rbg-arq-101"), true);
  assert.equal(codigoRepetido(docs, " RBG ARQ 102 "), true);
  assert.equal(codigoRepetido(docs, "RBG-ARQ-103"), false);
  // Al corregir un documento, su propio código no es una repetición.
  assert.equal(codigoRepetido(docs, "RBG-ARQ-101", 1), false);
  assert.equal(codigoLimpio(" rbg  arq 101 "), "RBG-ARQ-101");
});

// ── Los archivos ──

test("el tope de un archivo es el de la organización; sin dato, 50 MB", () => {
  assert.equal(topeDe(null), 50);
  assert.equal(topeDe({ tope_archivo_mb: 500 }), 500);
  assert.equal(porQueNoEntra({ name: "planta.pdf", size: 49 * MB }, 50), "");
  assert.match(porQueNoEntra({ name: "modelo.rvt", size: 51 * MB }, 50), /pesa 51,0 MB y el tope es 50 MB/);
  // Con el tope subido, el mismo archivo entra.
  assert.equal(porQueNoEntra({ name: "modelo.rvt", size: 51 * MB }, 500), "");
  assert.match(porQueNoEntra({ name: "vacio.pdf", size: 0 }, 50), /vacío/);
  assert.match(porQueNoEntra(null, 50), /Falta elegir/);
});

test("un CAD es un CAD y un PDF un PDF", () => {
  assert.equal(claseDeArchivo("Planta baja.DWG"), "cad");
  assert.equal(claseDeArchivo("modelo.ifc"), "cad");
  assert.equal(claseDeArchivo("A-101.pdf"), "pdf");
  assert.equal(claseDeArchivo("render.JPG"), "imagen");
  assert.equal(claseDeArchivo("memoria.docx"), "hoja");
  assert.equal(claseDeArchivo("algo.zip"), "otro");
});

test("cada revisión se guarda en su propia ruta: nunca pisa el archivo de otra", () => {
  const a = rutaDeRevision({ leadId: 40, documentoId: 7, revision: "A", nombre: "Planta baja (1).pdf", ahora: 1000 });
  const b = rutaDeRevision({ leadId: 40, documentoId: 7, revision: "B", nombre: "Planta baja (1).pdf", ahora: 2000 });
  assert.equal(a, "proyecto-40/documentos/7/rev-A-1000-Planta_baja__1_.pdf");
  assert.notEqual(a, b);
  // Empieza con la carpeta del proyecto: el respaldo a Dropbox la reconoce sin tocar su lista.
  assert.match(a, /^proyecto-40\//);
  // El PDF que acompaña a un CAD va al lado, con su marca.
  assert.match(rutaDeRevision({ leadId: 40, documentoId: 7, revision: "A", nombre: "x.pdf", ahora: 1, sufijo: "vista" }), /rev-A-1-vista-x\.pdf$/);
});

test("la subida nunca pisa: el módulo no usa upsert ni escribe en proyecto_archivos sin pasar por su ruta", () => {
  const datos = leer("../src/modules/documentos/datos.js");
  assert.doesNotMatch(datos, /upsert:\s*true/);
  assert.match(datos, /rutaDeRevision\(/);
});

// ── La lista ──

const DISCIPLINAS = [{ id: 2, codigo: "EST", nombre: "Estructura", orden: 20 }, { id: 1, codigo: "ARQ", nombre: "Arquitectura", orden: 10 }];
const DOCS = [
  { id: 1, codigo: "RBG-ARQ-110", titulo: "Cortes", disciplina_id: 1, vigente: { estado: "aprobado" } },
  { id: 2, codigo: "RBG-ARQ-102", titulo: "Planta alta", disciplina_id: 1, vigente: { estado: "compartido" } },
  { id: 3, codigo: "RBG-EST-101", titulo: "Cimentación", disciplina_id: 2, vigente: { estado: "en_curso" } },
  { id: 4, codigo: "MEMORIA", titulo: "Memoria técnica", disciplina_id: null, vigente: { estado: "archivado" } },
];

test("la lista sale por disciplina, en el orden de la oficina, y adentro por código", () => {
  const grupos = porDisciplina(DOCS, DISCIPLINAS);
  assert.deepEqual(grupos.map(g => g.disciplina?.codigo || "sin"), ["ARQ", "EST", "sin"]);
  assert.deepEqual(grupos[0].documentos.map(d => d.codigo), ["RBG-ARQ-102", "RBG-ARQ-110"]);
});

test("lo archivado no estorba: sale solo si se lo pide", () => {
  assert.deepEqual(filtrar(DOCS).map(d => d.id), [1, 2, 3]);
  assert.deepEqual(filtrar(DOCS, { estado: "archivado" }).map(d => d.id), [4]);
  assert.deepEqual(filtrar(DOCS, { estado: "aprobado" }).map(d => d.id), [1]);
  // Se busca por código o por título, sin importar tildes ni mayúsculas.
  assert.deepEqual(filtrar(DOCS, { texto: "cimentacion" }).map(d => d.id), [3]);
  assert.deepEqual(filtrar(DOCS, { texto: "arq-1" }).map(d => d.id), [1, 2]);
  assert.deepEqual(cuentaPorEstado(DOCS), { en_curso: 1, compartido: 1, aprobado: 1, archivado: 1, total: 4 });
});

// ── La historia y la aprobación del cliente ──

test("la historia se lee en frases", () => {
  assert.equal(movimientoDice({ que: "creado", a: "A" }), "Creó el documento con la revisión A");
  assert.equal(movimientoDice({ que: "revision", de: "A", a: "B" }), "Subió la revisión B, que reemplaza a la A");
  assert.equal(movimientoDice({ que: "estado", revision: "B", de: "en_curso", a: "compartido" }), "Pasó la revisión B de En curso a Liberado");
  assert.equal(movimientoDice({ que: "aprobacion", revision: "B" }), "Le pidió al cliente que apruebe la revisión B");
});

const DOC = { id: 7, codigo: "RBG-ARQ-101", titulo: "Planta baja" };
const REV_A = { id: 70, revision: "A", archivo_id: 41, aprobacion_task_id: 196 };
const REV_B = { id: 71, revision: "B", archivo_id: 52, aprobacion_task_id: 300 };

test("el pedido al cliente dice el código y la revisión: es lo que queda en el registro", () => {
  assert.equal(tituloDelPedido(DOC, REV_B), "Aprobar RBG-ARQ-101 rev. B · Planta baja");
});

test("una aprobación del cliente es de UNA revisión: la de su archivo, no la del documento entero", () => {
  const filas = [
    { id: 1, task_id: 196, pedida_at: "2026-12-01T10:00:00Z", respuesta: "aprobado", respuesta_at: "2026-12-02T15:00:00Z", archivos: [{ id: 41 }], pide_archivos: [41] },
    { id: 2, task_id: 300, pedida_at: "2026-12-05T10:00:00Z", respuesta: null, pide_archivos: [52], vence_el: "2026-12-10" },
  ];
  assert.deepEqual(aprobacionDe(filas, REV_A), { estado: "aprobado", pedida_at: "2026-12-01T10:00:00Z", cuando: "2026-12-02T15:00:00Z", nota: "", vence_el: null });
  // La B sigue esperando: que la A esté aprobada no la aprueba.
  assert.equal(aprobacionDe(filas, REV_B).estado, "pendiente");
  assert.equal(aprobacionDe(filas, REV_B).vence_el, "2026-12-10");
  // A la que nunca se le pidió, nada.
  assert.equal(aprobacionDe(filas, { id: 72, revision: "C", archivo_id: 60, aprobacion_task_id: null }), null);
});

test("si el cliente observó y después se le volvió a pedir, vale el último pedido", () => {
  const filas = [
    { id: 1, task_id: 300, pedida_at: "2026-12-05T10:00:00Z", respuesta: "observado", respuesta_at: "2026-12-06T09:00:00Z", respuesta_nota: "Falta la cota del baño", archivos: [{ id: 52 }] },
    { id: 2, task_id: 300, pedida_at: "2026-12-07T10:00:00Z", respuesta: null, pide_archivos: [52] },
  ];
  assert.equal(aprobacionDe(filas.slice(0, 1), REV_B).estado, "observado");
  assert.equal(aprobacionDe(filas.slice(0, 1), REV_B).nota, "Falta la cota del baño");
  assert.equal(aprobacionDe(filas, REV_B).estado, "pendiente");
  // Y uno retirado sin respuesta se dice retirado.
  assert.equal(aprobacionDe([{ id: 3, task_id: 300, pedida_at: "2026-12-08T10:00:00Z", respuesta: null, retirada_at: "2026-12-09T10:00:00Z", pide_archivos: [52] }], REV_B).estado, "retirado");
});

// ── Las migraciones del CDE ──

test("las tablas del CDE nacen con organizacion_id", () => {
  const sql = leer("../supabase/migrations/500_organizaciones_y_disciplinas.sql") + leer("../supabase/migrations/501_documentos_y_revisiones.sql");
  const tablas = [...sql.matchAll(/create table if not exists public\.(\w+) \(([\s\S]*?)\n\);/g)];
  assert.deepEqual(tablas.map(t => t[1]), ["organizaciones", "documento_disciplinas", "documento_proyectos", "documentos", "documento_revisiones", "documento_movimientos"]);
  for (const [, nombre, cuerpo] of tablas) {
    if (nombre === "organizaciones") continue;
    assert.match(cuerpo, /organizacion_id\s+bigint not null default public\.organizacion_actual\(\) references public\.organizaciones\(id\)/, `${nombre} sin organizacion_id`);
  }
});

test("la historia de un documento solo se agrega: no hay regla que deje corregirla ni borrarla", () => {
  const sql = leer("../supabase/migrations/501_documentos_y_revisiones.sql");
  const reglas = [...sql.matchAll(/create policy "([^"]+)" on public\.documento_movimientos for (\w+)/g)].map(m => m[2]);
  assert.deepEqual(reglas.sort(), ["insert", "select"]);
});

test("cde-en-pruebas corre solo las migraciones del CDE y solo en la base del CDE", async () => {
  const paquete = JSON.parse(leer("../package.json"));
  assert.equal(paquete.scripts["cde-en-pruebas"], "node scripts/migrar.mjs --dale --desde 500 --solo-pruebas");
  const migrar = leer("../scripts/migrar.mjs");
  // El candado está antes de conectarse, y no tiene ningún identificador escrito: salen de bases.sh.
  assert.ok(migrar.indexOf("porQueNoEsLaDelCde(url") < migrar.indexOf("new pg.Client("));
  assert.doesNotMatch(migrar, /qxoincfvscvbqvoxamdi|kmjvowggbuvukzskyopz|embwpnyrwpqrdlrawaup/);
  const { porQueNoEsLaDelCde, refDe } = await import("../scripts/soloLaBaseDelCde.mjs");
  const bases = leer("../scripts/bases.sh");
  const [prod, admin, cde] = ["REF_PRODUCCION", "REF_ADMIN", "REF_CDE"].map(n => refDe(n, bases));
  assert.ok(prod && admin && cde && new Set([prod, admin, cde]).size === 3);
  const con = ref => `postgresql://postgres.${ref}:clave@aws-0-us-east-1.pooler.supabase.com:5432/postgres`;
  assert.equal(porQueNoEsLaDelCde(con(cde), bases), "");
  assert.equal(porQueNoEsLaDelCde(`postgresql://postgres:clave@db.${cde}.supabase.co:5432/postgres`, bases), "");
  assert.match(porQueNoEsLaDelCde(con(prod), bases), /PRODUCCIÓN/);
  assert.match(porQueNoEsLaDelCde(con(admin), bases), /foreman-pruebas, la base de pruebas de ADMIN/);
  assert.match(porQueNoEsLaDelCde(con("otroproyectocualquiera"), bases), /no es la de la base del CDE/);
  // Aunque el identificador del CDE aparezca en otra parte de la conexión, a producción no entra.
  assert.match(porQueNoEsLaDelCde(`${con(prod)}?application_name=${cde}`, bases), /PRODUCCIÓN/);
  assert.match(porQueNoEsLaDelCde(`postgresql://postgres.${prod}:postgres.${cde}:@x/postgres`, bases), /PRODUCCIÓN/);
  // Si no se puede comprobar, la respuesta es no.
  assert.match(porQueNoEsLaDelCde(con(cde), ""), /No encuentro el identificador/);
  assert.match(porQueNoEsLaDelCde("", bases), /no es la de la base del CDE/);
  assert.match(porQueNoEsLaDelCde(undefined, bases), /no es la de la base del CDE/);
});

test("lo descargado lleva el código y la revisión adelante, sin repetir el código", async () => {
  const { nombreDeDescarga } = await import("../src/modules/documentos/reglas.js");
  assert.equal(nombreDeDescarga("RBG-ARQ-101", "B", "planta baja.pdf"), "RBG-ARQ-101 rev B - planta baja.pdf");
  assert.equal(nombreDeDescarga("rbg-arq-101", "b", "RBG-ARQ-101_planta baja.dwg"), "RBG-ARQ-101 rev B - planta baja.dwg");
  assert.equal(nombreDeDescarga("RBG-ARQ-101", "0", "RBG-ARQ-101.pdf"), "RBG-ARQ-101 rev 0.pdf");
  assert.equal(nombreDeDescarga("", "", "memoria.docx"), "memoria.docx");
  assert.equal(nombreDeDescarga("RBG-EST-101", "A", ""), "RBG-EST-101 rev A - archivo");
});

// ── Traer un archivo desde su enlace de la nube (api/_enlaceDeNube.js, api/traer.js) ──

test("el enlace de compartir se convierte en el de bajar, en cada servicio", async () => {
  const { enlaceParaBajar, servicioDe } = await import("../api/_enlaceDeNube.js");
  const dbx = enlaceParaBajar("https://www.dropbox.com/scl/fi/abc123/Planta%20baja.pdf?rlkey=xyz&dl=0");
  assert.equal(dbx.servicio, "dropbox");
  assert.equal(dbx.url, "https://www.dropbox.com/scl/fi/abc123/Planta%20baja.pdf?rlkey=xyz&dl=1");
  assert.equal(enlaceParaBajar("https://www.dropbox.com/s/abc/plano.dwg").url, "https://www.dropbox.com/s/abc/plano.dwg?dl=1");

  const drive = enlaceParaBajar("https://drive.google.com/file/d/1AbC_d-9/view?usp=sharing");
  assert.equal(drive.url, "https://drive.usercontent.google.com/download?id=1AbC_d-9&export=download&confirm=t");
  assert.equal(enlaceParaBajar("https://drive.google.com/open?id=1AbC").url, "https://drive.usercontent.google.com/download?id=1AbC&export=download&confirm=t");
  // Lo hecho en Google no es un archivo: se pide convertido.
  assert.equal(enlaceParaBajar("https://docs.google.com/document/d/1Doc/edit").url, "https://docs.google.com/document/d/1Doc/export?format=pdf");
  assert.equal(enlaceParaBajar("https://docs.google.com/spreadsheets/d/1Hoja/edit#gid=0").url, "https://docs.google.com/spreadsheets/d/1Hoja/export?format=xlsx");

  const uno = enlaceParaBajar("https://1drv.ms/b/s!AbCdEf");
  assert.equal(uno.servicio, "onedrive");
  assert.match(uno.url, /^https:\/\/api\.onedrive\.com\/v1\.0\/shares\/u![\w-]+\/root\/content$/);
  assert.equal(enlaceParaBajar("https://estudio.sharepoint.com/:b:/g/personal/ana/EabC?e=1").url, "https://estudio.sharepoint.com/:b:/g/personal/ana/EabC?e=1&download=1");
  assert.equal(servicioDe("https://estudio-my.sharepoint.com/x"), "onedrive");
});

test("una carpeta no es un archivo, y lo que no es un enlace de la nube no se acepta", async () => {
  const { enlaceParaBajar } = await import("../api/_enlaceDeNube.js");
  assert.match(enlaceParaBajar("https://www.dropbox.com/scl/fo/abc/h?rlkey=x&dl=0").error, /carpeta de Dropbox/);
  assert.match(enlaceParaBajar("https://www.dropbox.com/sh/abc/xyz").error, /carpeta de Dropbox/);
  assert.match(enlaceParaBajar("https://drive.google.com/drive/folders/1AbC").error, /carpeta de Drive/);
  assert.match(enlaceParaBajar("https://drive.google.com/drive/my-drive").error, /No reconozco/);
  for (const malo of ["", "plano.pdf", "https://ejemplo.com/plano.pdf", "http://www.dropbox.com/s/a/b.pdf", "ftp://dropbox.com/a"]) {
    assert.match(enlaceParaBajar(malo).error, /Pegá el enlace de compartir/, malo);
  }
});

test("el servidor solo va a Dropbox, Google y Microsoft: ni adentro, ni a un parecido", async () => {
  const { sePuedeIr } = await import("../api/_enlaceDeNube.js");
  for (const bueno of ["https://www.dropbox.com/s/a", "https://uc1234.dl.dropboxusercontent.com/cd/0/get/x", "https://drive.usercontent.google.com/download?id=1",
    "https://doc-0s-docs.googleusercontent.com/x", "https://public.bn.files.1drv.com/y", "https://estudio.sharepoint.com/z"]) {
    assert.equal(sePuedeIr(bueno), true, bueno);
  }
  for (const malo of ["http://www.dropbox.com/s/a", "https://169.254.169.254/latest/meta-data", "https://localhost/x", "https://10.0.0.5/x",
    "https://dropbox.com.malo.net/s/a", "https://nodropbox.com/s/a", "https://dropbox.com@malo.net/s/a", "https://www.dropbox.com:8443/s/a",
    "https://qxoincfvscvbqvoxamdi.supabase.co/rest/v1/usuarios", "file:///etc/passwd", "https://google.com.ar.malo.io/x"]) {
    assert.equal(sePuedeIr(malo), false, malo);
  }
});

test("una redirección a otro sitio no se sigue, y las vueltas tienen fin", async () => {
  const { bajar } = await import("../api/_traer.js");
  const salto = a => ({ status: 302, headers: new Map([["location", a]]) });
  const idas = [];
  const ir = async url => { idas.push(url); return url.includes("dropbox.com/s/") ? salto("https://169.254.169.254/latest") : { status: 200, headers: new Map() }; };
  const r = await bajar("https://www.dropbox.com/s/a/plano.pdf?dl=1", { ir });
  assert.match(r.error, /no es Dropbox, Google Drive ni OneDrive/);
  assert.deepEqual(idas, ["https://www.dropbox.com/s/a/plano.pdf?dl=1"], "a la dirección de adentro no se llegó a ir");

  const bien = await bajar("https://www.dropbox.com/s/a/plano.pdf?dl=1", { ir: async url => (url.includes("dropbox.com/s/") ? salto("https://uc1.dl.dropboxusercontent.com/cd/plano.pdf") : { status: 200, headers: new Map() }) });
  assert.equal(bien.respuesta.status, 200);
  assert.equal(bien.direccion, "https://uc1.dl.dropboxusercontent.com/cd/plano.pdf");

  const vueltas = await bajar("https://www.dropbox.com/s/a", { ir: async () => salto("https://www.dropbox.com/s/a") });
  assert.match(vueltas.error, /demasiadas vueltas/);
});

test("lo que pasa del tope se corta sin terminar de bajarlo", async () => {
  const { leerHasta } = await import("../api/_traer.js");
  const cuerpo = n => new Response(new Uint8Array(n)).body;
  const entra = await leerHasta({ body: cuerpo(1000) }, 1000);
  assert.equal(entra.bytes.length, 1000);
  assert.equal((await leerHasta({ body: cuerpo(1001) }, 1000)).pasado, true);
});

test("el nombre sale de lo que contesta el servicio, y no puede salirse de su carpeta", async () => {
  const { nombreDeLaRespuesta, rutaDeLoTraido, porQueNoEsArchivo } = await import("../api/_enlaceDeNube.js");
  assert.equal(nombreDeLaRespuesta(`attachment; filename="plano.pdf"; filename*=UTF-8''Planta%20baja%20%C3%A1rea.pdf`, "https://x"), "Planta baja área.pdf");
  assert.equal(nombreDeLaRespuesta('attachment; filename="RBG-ARQ-101.dwg"', "https://x"), "RBG-ARQ-101.dwg");
  assert.equal(nombreDeLaRespuesta("", "https://uc1.dl.dropboxusercontent.com/cd/0/Memoria%20t%C3%A9cnica.docx"), "Memoria técnica.docx");
  assert.equal(nombreDeLaRespuesta("", "https://api.onedrive.com/v1.0/shares/u!abc/root/content"), "");
  assert.equal(nombreDeLaRespuesta('attachment; filename="../../otro/plano.pdf"', "https://x"), "_.._otro_plano.pdf");
  assert.equal(rutaDeLoTraido(40, "Planta baja área.pdf", 1700000000000), "proyecto-40/documentos/traidos/1700000000000-Planta_baja_area.pdf");
  assert.ok(!rutaDeLoTraido(40, "../../x.pdf", 1).includes("/.."), "sin subir de carpeta");

  assert.equal(porQueNoEsArchivo({ estado: 200, tipo: "application/pdf", servicio: "dropbox" }), "");
  assert.match(porQueNoEsArchivo({ estado: 200, tipo: "text/html; charset=utf-8", servicio: "drive" }), /Google Drive mostró una página/);
  assert.match(porQueNoEsArchivo({ estado: 403, tipo: "", servicio: "onedrive" }), /OneDrive no deja bajar/);
  assert.match(porQueNoEsArchivo({ estado: 404, tipo: "", servicio: "dropbox" }), /no existe/);
});

// ── Subir varios de una vez (src/modules/documentos/lote.js) ──

const DISC = [{ id: 1, codigo: "ARQ" }, { id: 2, codigo: "EST" }, { id: 3, codigo: "ELE" }];

test("del nombre del archivo se lee el código, la disciplina, la revisión y el título", async () => {
  const { leerNombre } = await import("../src/modules/documentos/lote.js");
  assert.deepEqual(leerNombre("RBG-ARQ-101 Planta baja rev B.pdf", DISC), { codigo: "RBG-ARQ-101", disciplina: "ARQ", revision: "B", titulo: "Planta baja" });
  assert.deepEqual(leerNombre("rbg_est_204_Cimentación_Rev.02.dwg", DISC), { codigo: "RBG-EST-204", disciplina: "EST", revision: "02", titulo: "Cimentación" });
  assert.deepEqual(leerNombre("EST_cimentacion.dwg", DISC), { codigo: "", disciplina: "EST", revision: "", titulo: "cimentacion" });
  assert.deepEqual(leerNombre("planta alta.pdf", DISC), { codigo: "", disciplina: "", revision: "", titulo: "planta alta" });
  // «ARQ» adentro de otra palabra no es la disciplina, y «revestimientos» no es una revisión.
  assert.deepEqual(leerNombre("Marquesina y revestimientos.pdf", DISC), { codigo: "", disciplina: "", revision: "", titulo: "Marquesina y revestimientos" });
  // Si el nombre es solo el código, el título es el nombre: no queda vacío.
  assert.equal(leerNombre("RBG-ARQ-101.pdf", DISC).titulo, "RBG-ARQ-101");
  assert.equal(leerNombre("RBG-ARQ-101.pdf", DISC).codigo, "RBG-ARQ-101");
  // Una disciplina que la oficina no tiene no se inventa.
  assert.equal(leerNombre("RBG-XYZ-101 algo.pdf", DISC).codigo, "");
});

test("el lote: lo que ya existe es su revisión siguiente, y a los nuevos no se les repite el código", async () => {
  const { armarLote, cuentaDelLote } = await import("../src/modules/documentos/lote.js");
  const documentos = [
    { id: 7, codigo: "RBG-ARQ-101", titulo: "Planta baja", disciplina_id: 1, revisiones: [{ revision: "A", emision: "revision" }, { revision: "B", emision: "revision" }] },
    { id: 8, codigo: "RBG-ARQ-102", titulo: "Planta alta", disciplina_id: 1, revisiones: [{ revision: "A", emision: "revision" }] },
  ];
  const archivos = ["RBG-ARQ-101 planta baja.pdf", "fachada norte.pdf", "fachada sur.pdf", "EST losa.pdf", "RBG-ELE-300 tableros rev C.pdf"].map(name => ({ name, size: 1000 }));
  const filas = armarLote(archivos, { sigla: "RBG", disciplinas: DISC, documentos, emision: "revision", disciplinaPorDefecto: "ARQ" });
  assert.deepEqual(filas.map(f => [f.tipo, f.codigo, f.revision, f.titulo, f.disciplina]), [
    ["revision", "RBG-ARQ-101", "C", "Planta baja", "ARQ"],
    ["nuevo", "RBG-ARQ-103", "A", "fachada norte", "ARQ"],
    ["nuevo", "RBG-ARQ-104", "A", "fachada sur", "ARQ"],
    ["nuevo", "RBG-EST-101", "A", "losa", "EST"],
    ["nuevo", "RBG-ELE-300", "C", "tableros", "ELE"],
  ]);
  assert.equal(filas[0].documentoId, 7);
  assert.equal(cuentaDelLote(filas), "4 documentos nuevos y 1 revisión");
  // Emitido para construcción: los nuevos arrancan en 0.
  assert.equal(armarLote([{ name: "x.pdf", size: 1 }], { sigla: "RBG", disciplinas: DISC, emision: "construccion" })[0].revision, "0");
});

test("una fila que no se puede guardar dice por qué, mirando a las demás", async () => {
  const { porQueNoVa, corregirFila } = await import("../src/modules/documentos/lote.js");
  const documentos = [{ id: 7, codigo: "RBG-ARQ-101", titulo: "Planta baja", disciplina_id: 1, revisiones: [{ revision: "A", emision: "revision" }] }];
  const f = (clave, extra) => ({ clave, archivo: { name: `${clave}.pdf`, size: 1000 }, tipo: "nuevo", documentoId: null, disciplina: "ARQ", codigo: "RBG-ARQ-105", titulo: "Corte", revision: "A", ...extra });
  const a = f("a"), b = f("b", { codigo: "rbg-arq-105" });
  assert.equal(porQueNoVa(a, [a], documentos, 50), "");
  assert.match(porQueNoVa(a, [a, b], documentos, 50), /está dos veces/);
  assert.match(porQueNoVa(f("c", { titulo: " " }), [], documentos, 50), /Falta el título/);
  assert.match(porQueNoVa(f("d", { codigo: "" }), [], documentos, 50), /Falta el código/);
  assert.match(porQueNoVa(f("e", { revision: "" }), [], documentos, 50), /Falta la revisión/);
  assert.match(porQueNoVa(f("g", { archivo: { name: "g.pdf", size: 60 * 1024 * 1024 } }), [], documentos, 50), /tope es 50 MB/);
  const r = f("r", { tipo: "revision", documentoId: 7, codigo: "RBG-ARQ-101", revision: "A" });
  assert.match(porQueNoVa(r, [r], documentos, 50), /ya tiene una revisión A/);
  assert.equal(porQueNoVa({ ...r, revision: "B" }, [r], documentos, 50), "");
  const r2 = { ...r, clave: "r2", revision: "C" };
  assert.match(porQueNoVa({ ...r, revision: "B" }, [{ ...r, revision: "B" }, r2], documentos, 50), /una revisión por vez/);

  // Escribir a mano el código de uno que ya está lo vuelve su revisión; cambiarlo de nuevo, lo devuelve a nuevo.
  const pasa = corregirFila(a, { codigo: "RBG-ARQ-101" }, { documentos, disciplinas: DISC });
  assert.deepEqual([pasa.tipo, pasa.documentoId, pasa.revision, pasa.titulo], ["revision", 7, "B", "Planta baja"]);
  const vuelve = corregirFila(pasa, { codigo: "RBG-ARQ-109" }, { documentos, disciplinas: DISC });
  assert.deepEqual([vuelve.tipo, vuelve.documentoId, vuelve.revision], ["nuevo", null, "A"]);
  assert.equal(corregirFila(a, { titulo: "Corte A-A" }).titulo, "Corte A-A");
});

// ── El aviso al equipo (api/_aviso-documento.js) ──

test("el aviso le llega a quien entra al proyecto y ve Documentos, y no a quien lo subió", async () => {
  const { quienesSeEnteran, resumenDeLoSubido } = await import("../api/_aviso-documento.js");
  const usuarios = [
    { id: 1, nombre: "Hernán", email: "director@x.ec", rol: "owner", activo: true },
    { id: 2, nombre: "Ana", email: "ana@x.ec", rol: "arquitecto", activo: true },
    { id: 3, nombre: "Luis", email: "luis@x.ec", rol: "residente", activo: true },
    { id: 4, nombre: "Eva", email: "eva@x.ec", rol: "arquitecto", activo: true },
    { id: 5, nombre: "Sin correo", email: "", rol: "arquitecto", activo: true },
    { id: 6, nombre: "Se fue", email: "sefue@x.ec", rol: "arquitecto", activo: false },
    { id: 7, nombre: "Otro proyecto", email: "otro@x.ec", rol: "arquitecto", activo: true },
  ];
  const con = { lead: { id: 40, created_by: 2, responsable_id: 4 }, accesos: [3, 5, 6].map(usuario_id => ({ usuario_id })), usuarios,
    permisosRol: [{ rol: "arquitecto", activo: true }], permisosUsuario: [{ usuario_id: 3, activo: true }] };
  // Ana lo subió: no se le avisa a ella. El Director siempre; Luis por su permiso propio; Eva por el de su rol.
  assert.deepEqual(quienesSeEnteran({ ...con, autorId: 2 }).map(u => u.nombre), ["Hernán", "Luis", "Eva"]);
  // El permiso de la persona manda sobre el de su rol.
  assert.deepEqual(quienesSeEnteran({ ...con, permisosUsuario: [{ usuario_id: 4, activo: false }], autorId: 1 }).map(u => u.nombre), ["Ana"]);
  // Sin ningún permiso prendido, solo el Director.
  assert.deepEqual(quienesSeEnteran({ ...con, permisosRol: [], permisosUsuario: [], autorId: 2 }).map(u => u.nombre), ["Hernán"]);

  assert.equal(resumenDeLoSubido([{ codigo: "RBG-ARQ-101", revision: "C", nueva: true }]), "RBG-ARQ-101 tiene una revisión nueva: la C");
  assert.equal(resumenDeLoSubido([{ codigo: "RBG-ARQ-109", revision: "A" }]), "Documento nuevo: RBG-ARQ-109");
  assert.equal(resumenDeLoSubido([{ codigo: "a" }, { codigo: "b" }, { codigo: "c", nueva: true }]), "2 documentos nuevos y 1 revisión nueva");
});

// ── Quién lo ve, por cargo (reglas.js y migración 502) ──

test("sin lista lo ve todo el equipo; con lista, esos cargos y el Director", async () => {
  const { loVe, cargosLimpios, cargosAlGuardar, quienLoVeDice } = await import("../src/modules/documentos/reglas.js");
  assert.equal(loVe([], "residente"), true);
  assert.equal(loVe(null, "residente"), true);
  assert.equal(loVe(["gerente", "arquitecto"], "residente"), false);
  assert.equal(loVe(["gerente", "arquitecto"], "arquitecto"), true);
  assert.equal(loVe(["gerente"], "owner"), true);
  assert.equal(loVe(["gerente"], ""), false);
  // El Director no se anota —ve siempre—, y no hay repetidos ni cargos inventados.
  assert.deepEqual(cargosLimpios(["gerente", "owner", "gerente", " ", null, "marciano"], ["gerente", "arquitecto"]), ["gerente"]);
  // Quien restringe queda adentro.
  assert.deepEqual(cargosAlGuardar(["arquitecto"], "gerente"), ["arquitecto", "gerente"]);
  assert.deepEqual(cargosAlGuardar(["arquitecto"], "owner"), ["arquitecto"]);
  assert.deepEqual(cargosAlGuardar([], "gerente"), []);
  const et = { gerente: "Gerente de Proyecto", arquitecto: "Arquitecto", residente: "Residente" };
  assert.equal(quienLoVeDice([], et), "Todo el equipo");
  assert.equal(quienLoVeDice(["gerente"], et), "Solo Gerente de Proyecto");
  assert.equal(quienLoVeDice(["gerente", "arquitecto", "residente"], et), "Solo Gerente de Proyecto, Arquitecto y Residente");
});

test("la 502 pone el candado en la base: ninguna tabla de documentos queda abierta a cualquiera", () => {
  const sql = readFileSync(new URL("../supabase/migrations/502_quien_ve_cada_documento.sql", import.meta.url), "utf8");
  for (const tabla of ["documentos", "documento_revisiones"]) {
    assert.match(sql, new RegExp(`drop policy if exists "equipo foreman" on public\\.${tabla};`), `${tabla} deja la regla abierta`);
    assert.match(sql, new RegExp(`create policy "por cargo" on public\\.${tabla} for all to authenticated`), tabla);
  }
  assert.match(sql, /drop policy if exists "equipo foreman lee" on public\.documento_movimientos;/);
  // La historia sigue sin poder corregirse ni borrarse.
  assert.doesNotMatch(sql, /on public\.documento_movimientos for (update|delete|all)/);
  // Y ni el documento ni la disciplina se crean con `using (true)` para escribir.
  assert.doesNotMatch(sql.replace(/--.*$/gm, ""), /for (all|insert|update|delete) to authenticated\s+using \(true\)/);
  assert.match(sql, /create trigger documento_toma_los_cargos before insert on public\.documentos/);
});

test("en el aviso, a cada quien se le nombra solo lo que su cargo ve", async () => {
  const { repartirAviso } = await import("../api/_aviso-documento.js");
  const subidos = [{ codigo: "RBG-ARQ-101" }, { codigo: "RBG-PRE-101" }];
  const cargosDe = { "RBG-ARQ-101": [], "RBG-PRE-101": ["gerente"] };
  const usuarios = [{ id: 1, rol: "owner" }, { id: 2, rol: "gerente" }, { id: 3, rol: "residente" }, { id: 4, rol: "arquitecto" }];
  const grupos = repartirAviso(subidos, cargosDe, usuarios);
  assert.deepEqual(grupos.map(g => [g.para.map(u => u.id), g.subidos.map(s => s.codigo)]), [
    [[1, 2], ["RBG-ARQ-101", "RBG-PRE-101"]],
    [[3, 4], ["RBG-ARQ-101"]],
  ]);
  // Si todo lo subido es restringido, al que no lo ve no le llega nada.
  assert.deepEqual(repartirAviso([subidos[1]], cargosDe, usuarios).map(g => g.para.map(u => u.id)), [[1, 2]]);
});

test("en los archivos del proyecto no aparece el de un documento que la persona no ve", async () => {
  const { sinLosRestringidos, esDeDocumentos } = await import("../src/modules/documentos/reglas.js");
  const archivos = [
    { id: 1, storage_path: "proyecto-40/documentos/7/rev-A-1-planta.pdf" },
    { id: 2, storage_path: "proyecto-40/documentos/9/rev-A-1-presupuesto.xlsx" },
    { id: 3, storage_path: "proyecto-40/documentos/traidos/1-otro.pdf" },
    { id: 4, storage_path: "leads/40/1700-foto.jpg" },
    { id: 5, storage_path: "proyecto-40/contratos/documentos de obra.pdf" },
  ];
  assert.deepEqual(archivos.map(esDeDocumentos), [true, true, true, false, false]);
  // Ve la revisión del plano, no la del presupuesto ni la traída de un documento restringido. Lo que no es de Documentos queda siempre.
  assert.deepEqual(sinLosRestringidos(archivos, [1]).map(a => a.id), [1, 4, 5]);
  assert.deepEqual(sinLosRestringidos(archivos, [1, 2, 3]).map(a => a.id), [1, 2, 3, 4, 5]);
});

// ── El enlace del externo (api/_externo.js) ──

test("el enlace vale hasta el día en que vence, y cortado no vale", async () => {
  const { porQueNoSirve, esLlave, hoyEnEcuador } = await import("../api/_externo.js");
  assert.match(porQueNoSirve(null), /no existe/);
  assert.equal(porQueNoSirve({ vence_el: "2026-12-10" }, "2026-12-10"), "");
  assert.match(porQueNoSirve({ vence_el: "2026-12-10" }, "2026-12-11"), /venció/);
  assert.equal(porQueNoSirve({ vence_el: null }, "2030-01-01"), "");
  assert.match(porQueNoSirve({ vence_el: "2030-01-01", cortado_at: "2026-12-01T10:00:00Z" }, "2026-12-01"), /ya no está activo/);
  // A las 3 de la madrugada de Londres, en Ecuador todavía es el día anterior.
  assert.equal(hoyEnEcuador(new Date("2026-12-11T03:00:00Z")), "2026-12-10");
  assert.equal(esLlave("a".repeat(48)), true);
  for (const mala of ["", "abc", "a".repeat(39), `${"a".repeat(40)}&select=*`, "A".repeat(48), null, 123]) assert.equal(esLlave(mala), false, String(mala));
});

test("el externo ve solo lo elegido que ya salió de la oficina, y sus comentarios que no son internos", async () => {
  const { loQueVe, revisionQueSale } = await import("../api/_externo.js");
  const acceso = { id: 5, nombre: "Ing. Pérez", empresa: "Estructuras SA", vence_el: "2026-12-31" };
  const documentos = [
    { id: 9, codigo: "RBG-EST-102", titulo: "Losa", disciplina_id: 2, revision_vigente_id: 22 },
    { id: 8, codigo: "RBG-EST-101", titulo: "Cimentación", disciplina_id: 2, revision_vigente_id: 12 },
  ];
  const revisiones = [
    { id: 11, documento_id: 8, revision: "A", estado: "aprobado", reemplazada_at: "x", archivo_id: 100, created_at: "2026-11-20T10:00:00Z" },
    { id: 12, documento_id: 8, revision: "B", estado: "compartido", archivo_id: 101, vista_archivo_id: 102, vista_previa: "p/mini.jpg", nota: "Se bajó el nivel", created_at: "2026-12-01T10:00:00Z" },
    { id: 22, documento_id: 9, revision: "A", estado: "en_curso", archivo_id: 103 },
  ];
  assert.equal(revisionQueSale(documentos[1], revisiones).revision, "B");
  assert.equal(revisionQueSale(documentos[0], revisiones), null, "lo que está en curso no sale");
  // Si después se sube una C que sigue en curso, el externo sigue viendo la B, y se le dice que viene otra.
  const conC = [...revisiones.map(r => (r.id === 12 ? { ...r, reemplazada_at: "x" } : r)), { id: 13, documento_id: 8, revision: "C", estado: "en_curso", created_at: "2026-12-05T10:00:00Z" }];
  assert.equal(revisionQueSale({ ...documentos[1], revision_vigente_id: 13 }, conC).revision, "B");
  const { hayOtraEnPreparacion } = await import("../api/_externo.js");
  assert.equal(hayOtraEnPreparacion({ ...documentos[1], revision_vigente_id: 13 }, conC, conC.find(r => r.id === 12)), true);
  assert.equal(hayOtraEnPreparacion(documentos[1], revisiones, revisiones.find(r => r.id === 12)), false);
  const ve = loQueVe({
    acceso, proyecto: { nombre: "RES BG" }, documentos, revisiones, disciplinas: [{ id: 2, codigo: "EST", nombre: "Estructura" }],
    archivos: [{ id: 101, nombre: "cim.dwg", tamano: 500, tipo: "cad", storage_path: "proyecto-40/documentos/8/secreto.dwg" }],
    comentarios: [
      { id: 2, documento_id: 8, texto: "Listo", autor_id: 2, autor_nombre: "Ana", created_at: "2026-12-02T10:00:00Z" },
      { id: 1, documento_id: 8, texto: "Revisar eje 3", acceso_id: 5, autor_nombre: "Ing. Pérez · Estructuras SA", revision: "B", created_at: "2026-12-01T12:00:00Z" },
      { id: 3, documento_id: 8, texto: "Ojo: cobra caro", autor_id: 1, autor_nombre: "Hernán", interno: true, created_at: "2026-12-02T11:00:00Z" },
      { id: 4, documento_id: 8, texto: "Coincido", acceso_id: 6, autor_nombre: "Arq. Ruiz", created_at: "2026-12-02T12:00:00Z" },
    ],
    miniaturas: { 12: "https://firmado" },
  });
  assert.deepEqual(ve.documentos.map(d => d.codigo), ["RBG-EST-101", "RBG-EST-102"]);
  const cim = ve.documentos[0];
  assert.deepEqual([cim.revision.revision, cim.revision.tienePdf, cim.revision.miniatura, cim.disciplina], ["B", true, "https://firmado", "EST · Estructura"]);
  // Ve los comentarios del plano —los suyos, los del equipo y los de otro externo—, en orden; el interno no.
  assert.deepEqual(cim.comentarios.map(c => [c.texto, c.deAfuera, c.mio]), [["Revisar eje 3", true, true], ["Listo", false, false], ["Coincido", true, false]]);
  assert.equal(ve.documentos[1].revision, null);
  // Ni la ruta del archivo ni nada interno viaja en la respuesta.
  const todo = JSON.stringify(ve);
  for (const prohibido of ["secreto", "storage_path", "cobra caro", "huella", "archivo_id"]) assert.ok(!todo.includes(prohibido), prohibido);
});

test("Documentos entra al servidor por una sola función, y siguen siendo once", async () => {
  const { readdirSync } = await import("node:fs");
  const funciones = readdirSync(new URL("../api/", import.meta.url)).filter(f => f.endsWith(".js") && !f.startsWith("_"));
  assert.ok(funciones.includes("documentos.js") && !funciones.includes("traer.js"));
  assert.equal(funciones.length, 11);
  const puerta = readFileSync(new URL("../api/documentos.js", import.meta.url), "utf8");
  assert.match(puerta, /const HACE = \{ traer, externo \};/);
  assert.match(puerta, /export default conAviso\("documentos", handler\);/);
  // El lado del externo no confía en ninguna sesión: no la mira.
  const externo = readFileSync(new URL("../api/_externo.js", import.meta.url), "utf8");
  assert.doesNotMatch(externo, /usuarioDeToken|sesionValida/);
  assert.match(externo, /if \(!esLlave\(llave\)\) return res\.status\(404\)/);
});

test("el enlace de alguien de afuera: vale, venció o se cortó; y qué cambia al elegirle documentos", async () => {
  const { estadoDelAcceso, cambioDeElegidos, fechaEn } = await import("../src/modules/documentos/reglas.js");
  assert.deepEqual(estadoDelAcceso({ vence_el: "2026-12-31" }, "2026-12-31"), { vale: true, dice: "Vale hasta el 31/12/2026", tono: "success" });
  assert.deepEqual(estadoDelAcceso({ vence_el: "2026-12-31" }, "2027-01-01"), { vale: false, dice: "Venció el 31/12/2026", tono: "warning" });
  assert.equal(estadoDelAcceso({ vence_el: "2030-01-01", cortado_at: "x" }, "2026-12-01").dice, "Desactivado");
  assert.equal(estadoDelAcceso({ vence_el: null }, "2026-12-01").dice, "Sin vencimiento");
  assert.deepEqual(cambioDeElegidos([1, 2, 3], [2, 3, 4]), { agregar: [4], sacar: [1] });
  assert.deepEqual(cambioDeElegidos([], []), { agregar: [], sacar: [] });
  assert.equal(fechaEn(30, new Date(2026, 11, 1, 10)), "2026-12-31");
});

test("la 503 no le abre nada a quien no tiene sesión, y un comentario no se corrige", () => {
  const sql = readFileSync(new URL("../supabase/migrations/503_accesos_externos_y_comentarios.sql", import.meta.url), "utf8").replace(/--.*$/gm, "");
  assert.doesNotMatch(sql, /to anon|to public/);
  assert.doesNotMatch(sql, /on public\.documento_comentarios for (update|delete|all)/);
  assert.doesNotMatch(sql, /on public\.documento_aperturas for (insert|update|delete|all)/);
  for (const tabla of ["documento_accesos", "documento_comentarios"]) assert.match(sql, new RegExp(`create table if not exists public\\.${tabla} \\([^;]*organizacion_id`), tabla);
  // Desde la app nadie escribe un comentario haciéndose pasar por alguien de afuera.
  assert.match(sql, /with check \(acceso_id is null and exists/);
});

test("restringir la carpeta restringe lo que tiene adentro, menos lo marcado distinto a mano", async () => {
  const { losQueSiguenALaDisciplina, mismosCargos } = await import("../src/modules/documentos/reglas.js");
  const documentos = [
    { id: 1, disciplina_id: 5, cargos: [] },
    { id: 2, disciplina_id: 5, cargos: ["gerente"] },      // marcado a mano: más cerrado que su carpeta
    { id: 3, disciplina_id: 5, cargos: null },
    { id: 4, disciplina_id: 6, cargos: [] },               // otra carpeta
  ];
  // La carpeta 5 estaba abierta: cambian los que estaban abiertos como ella.
  assert.deepEqual(losQueSiguenALaDisciplina(documentos, 5, []), [1, 3]);
  // Si la carpeta estaba en «gerente», al cambiarla cambia el que la seguía.
  assert.deepEqual(losQueSiguenALaDisciplina(documentos, 5, ["gerente"]), [2]);
  assert.equal(mismosCargos(["arquitecto", "gerente"], ["gerente", "arquitecto", "owner"]), true);
  assert.equal(mismosCargos([], ["gerente"]), false);
});

test("el externo sube a una carpeta propia de su enlace, y solo se anota lo que está ahí", async () => {
  const { rutaDeRecibido, esRutaDeEsteAcceso, loQueVe } = await import("../api/_externo.js");
  const acceso = { id: 5, lead_id: 40, nombre: "Ing. Pérez" };
  const ruta = rutaDeRecibido(40, 5, "Cimentación rev C.pdf", 1700000000000);
  assert.equal(ruta, "proyecto-40/documentos/recibidos/5/1700000000000-Cimentacion_rev_C.pdf");
  assert.equal(esRutaDeEsteAcceso(ruta, acceso), true);
  assert.ok(!rutaDeRecibido(40, 5, "../../../otro.pdf", 1).includes("/.."));
  for (const mala of [
    "proyecto-40/documentos/recibidos/6/1700000000000-a.pdf",          // la carpeta de otro enlace
    "proyecto-41/documentos/recibidos/5/1700000000000-a.pdf",          // otro proyecto
    "proyecto-40/documentos/7/rev-B-1700000000000-planta.pdf",         // una revisión de verdad
    "proyecto-40/documentos/recibidos/5/../../7/1700000000000-a.pdf",  // salirse de la carpeta
    "proyecto-40/documentos/recibidos/5/1700000000000-a.pdf?x=1", "", null, 5,
  ]) assert.equal(esRutaDeEsteAcceso(mala, acceso), false, String(mala));
  // En su página ve lo que subió y en qué quedó, sin la ruta.
  const ve = loQueVe({ acceso, proyecto: { nombre: "RES BG" }, documentos: [{ id: 8, codigo: "RBG-EST-101", titulo: "Cimentación" }],
    recibidos: [{ id: 1, documento_id: 8, nombre: "cim-C.pdf", tamano: 10, estado: "devuelto", motivo: "Falta la firma", storage_path: "secreto", created_at: "x" },
      { id: 2, documento_id: null, titulo: "Memoria de cálculo", nombre: "memoria.pdf", tamano: 20, estado: "recibido", created_at: "y" }] });
  assert.deepEqual(ve.subidos.map(x => [x.de, x.estado, x.motivo]), [["RBG-EST-101", "devuelto", "Falta la firma"], ["Memoria de cálculo", "recibido", ""]]);
  assert.ok(!JSON.stringify(ve).includes("secreto"));
});

test("la 504: lo que sube un externo lo anota solo el servidor, y devolver pide el motivo", () => {
  const sql = readFileSync(new URL("../supabase/migrations/504_lo_que_sube_el_externo.sql", import.meta.url), "utf8").replace(/--.*$/gm, "");
  assert.doesNotMatch(sql, /to anon|to public/);
  assert.doesNotMatch(sql, /on public\.documento_recibidos for (insert|delete|all)/);
  assert.match(sql, /check \(estado <> 'devuelto' or length\(trim\(coalesce\(motivo, ''\)\)\) > 0\)/);
  assert.match(sql, /organizacion_id bigint not null default public\.organizacion_actual\(\)/);
  const externo = readFileSync(new URL("../api/_externo.js", import.meta.url), "utf8");
  assert.match(externo, /if \(!acceso\.puede_subir\) return res\.status\(403\)/);
  assert.match(externo, /if \(!esRutaDeEsteAcceso\(ruta, acceso\)\) return res\.status\(400\)/);
});

test("elegirle un documento a un externo es compartírselo: lo que está en curso pasa a compartido", async () => {
  const { porCompartir, yaSalio } = await import("../src/modules/documentos/reglas.js");
  const rev = (id, estado) => ({ id, estado });
  const documentos = [
    { id: 1, vigente: rev(10, "en_curso"), revisiones: [rev(10, "en_curso")] },                       // nunca se compartió
    { id: 2, vigente: rev(21, "en_curso"), revisiones: [rev(21, "en_curso"), rev(20, "compartido")] }, // ya ve la anterior
    { id: 3, vigente: rev(30, "aprobado"), revisiones: [rev(30, "aprobado")] },
    { id: 4, vigente: rev(40, "en_curso"), revisiones: [rev(40, "en_curso")] },                       // no se le eligió
    { id: 5, vigente: null, revisiones: [] },
  ];
  assert.deepEqual(porCompartir(documentos, [1, 2, 3, 5]).map(r => r.id), [10]);
  assert.deepEqual([yaSalio(rev(1, "compartido")), yaSalio(rev(1, "aprobado")), yaSalio(rev(1, "en_curso")), yaSalio(rev(1, "archivado")), yaSalio(null)], [true, true, false, false, false]);
});

test("el externo que ve todo: entra lo nuevo, pero no lo restringido ni lo que no se compartió", async () => {
  const { documentosDelAcceso } = await import("../api/_externo.js");
  const { loQueVeElExterno, alcanceDice } = await import("../src/modules/documentos/reglas.js");
  const documentos = [
    { id: 1, disciplina_id: 10, cargos: [] },            // compartido
    { id: 2, disciplina_id: 10, cargos: [] },            // en curso: todavía no sale
    { id: 3, disciplina_id: 20, cargos: ["gerente"] },   // restringido, compartido
    { id: 4, disciplina_id: 20, cargos: [] },            // compartido
  ];
  const revisiones = [
    { id: 11, documento_id: 1, estado: "compartido" }, { id: 21, documento_id: 2, estado: "en_curso" },
    { id: 31, documento_id: 3, estado: "aprobado" }, { id: 41, documento_id: 4, estado: "compartido" },
  ];
  const ids = (acceso, elegidos = []) => documentosDelAcceso(acceso, documentos, elegidos, revisiones).map(d => d.id);
  assert.deepEqual(ids({ ve_todo: true }), [1, 4]);
  assert.deepEqual(ids({ disciplinas: [10] }), [1]);
  assert.deepEqual(ids({ disciplinas: [20] }), [4]);
  assert.deepEqual(ids({}), []);
  // Lo elegido a mano entra siempre: también el restringido y el que está en curso.
  assert.deepEqual(ids({ ve_todo: true }, [2, 3]), [1, 2, 3, 4]);
  assert.deepEqual(ids({}, [3]), [3]);
  // La pantalla del equipo cuenta lo mismo que entrega el servidor.
  const conRevs = documentos.map(d => ({ ...d, revisiones: revisiones.filter(r => r.documento_id === d.id) }));
  assert.deepEqual(loQueVeElExterno({ ve_todo: true, elegidos: [] }, conRevs), [1, 4]);
  assert.deepEqual(loQueVeElExterno({ disciplinas: [20], elegidos: [2] }, conRevs), [2, 4]);
  const disc = [{ id: 10, codigo: "ARQ" }, { id: 20, codigo: "EST" }];
  assert.equal(alcanceDice({ ve_todo: true, elegidos: [1] }, disc), "Ve todo el proyecto");
  assert.equal(alcanceDice({ disciplinas: [10, 20], elegidos: [] }, disc), "Ve ARQ, EST enteras");
  assert.equal(alcanceDice({ disciplinas: [10], elegidos: [4, 3] }, disc), "Ve ARQ entera y 2 documentos más");
  assert.equal(alcanceDice({ elegidos: [1] }, disc), "Ve 1 documento");
  assert.equal(alcanceDice({ elegidos: [] }, disc), "No ve ningún documento");
});

// ── Anular una revisión subida por error (migración 506) ──

test("una anulada libera su letra y no cuenta para nada de lo que se propone", async () => {
  const { siguienteRevision, revisionRepetida, emisionQueSigue, yaSalio, movimientoDice } = await import("../src/modules/documentos/reglas.js");
  const revisiones = [
    { revision: "A", emision: "revision", estado: "aprobado" },
    { revision: "B", emision: "revision", estado: "compartido", anulada_at: "2026-12-01T10:00:00Z" },
    { revision: "0", emision: "construccion", estado: "en_curso", anulada_at: "2026-12-01T11:00:00Z" },
  ];
  assert.equal(siguienteRevision(revisiones, "revision"), "B");
  assert.equal(revisionRepetida(revisiones, "B"), false);
  assert.equal(revisionRepetida(revisiones, "A"), true);
  // La emitida para construcción se anuló: el documento sigue en revisión.
  assert.equal(emisionQueSigue(revisiones), "revision");
  assert.equal(siguienteRevision(revisiones, "construccion"), "0");
  assert.equal(yaSalio(revisiones[1]), false, "una anulada no la ve ningún externo");
  assert.equal(movimientoDice({ que: "anulada", revision: "B", de: "B", a: "A" }), "Anuló la revisión B: la vigente vuelve a ser la A");
  assert.equal(movimientoDice({ que: "anulada", revision: "A", de: "A", a: null }), "Anuló la revisión A: el documento quedó sin revisión");
});

test("quién anula: en curso, quien edita el proyecto; si ya salió de la oficina, solo el Director", async () => {
  const { porQueNoAnula, sinNada, filtrar, cuentaPorEstado } = await import("../src/modules/documentos/reglas.js");
  const con = (estado, cargo, extra = {}) => porQueNoAnula({ estado }, { esVigente: true, editable: true, cargo, ...extra });
  assert.equal(con("en_curso", "residente"), "");
  assert.match(con("compartido", "residente"), /solo el Director/);
  assert.match(con("aprobado", "gerente"), /solo el Director/);
  assert.equal(con("aprobado", "owner"), "");
  assert.match(con("en_curso", "residente", { editable: false }), /No podés cambiar/);
  assert.match(con("en_curso", "owner", { esVigente: false }), /Solo se anula la revisión vigente/);
  assert.match(porQueNoAnula({ estado: "en_curso", anulada_at: "x" }, { esVigente: true, editable: true, cargo: "owner" }), /Ya está anulada/);
  // El documento al que se le anuló todo sale de la lista y se cuenta con lo archivado.
  const anulado = { codigo: "X-1", titulo: "Error", vigente: null, revisiones: [{ anulada_at: "x" }] };
  const vivo = { codigo: "X-2", titulo: "Bien", vigente: { estado: "en_curso" }, revisiones: [{ estado: "en_curso" }] };
  const vacio = { codigo: "X-3", titulo: "Recién creado", vigente: null, revisiones: [] };
  assert.deepEqual([sinNada(anulado), sinNada(vivo), sinNada(vacio)], [true, false, false]);
  assert.deepEqual(filtrar([anulado, vivo]).map(d => d.codigo), ["X-2"]);
  assert.deepEqual(filtrar([anulado, vivo], { estado: "archivado" }).map(d => d.codigo), ["X-1"]);
  assert.equal(cuentaPorEstado([anulado, vivo]).archivado, 1);
});

test("la 506: anular lo hace la base de una vez, pide motivo y cuida lo que ya salió de la oficina", () => {
  const sql = readFileSync(new URL("../supabase/migrations/506_anular_una_revision.sql", import.meta.url), "utf8").replace(/--.*$/gm, "");
  assert.match(sql, /where id = esta\.documento_id for update/);
  assert.match(sql, /if esta\.estado <> 'en_curso' and public\.cde_cargo\(\) <> 'owner' then/);
  assert.match(sql, /if length\(trim\(coalesce\(p_motivo, ''\)\)\) = 0 then/);
  assert.match(sql, /on public\.documento_revisiones \(documento_id, revision\) where anulada_at is null/);
  assert.doesNotMatch(sql, /security definer/i, "corre con el permiso de quien llama: la regla por cargo sigue valiendo");
  assert.doesNotMatch(sql, /delete from/i, "anular no borra nada");
  assert.match(sql, /revoke all on function public\.documento_anular_revision\(bigint, text, bigint, text\) from public, anon;/);
});

test("al externo no se le muestra una revisión anulada: vuelve a ver la anterior compartida", async () => {
  const { revisionQueSale } = await import("../api/_externo.js");
  const revisiones = [
    { id: 1, documento_id: 8, revision: "A", estado: "compartido", created_at: "2026-12-01T10:00:00Z" },
    { id: 2, documento_id: 8, revision: "B", estado: "compartido", anulada_at: "2026-12-03T10:00:00Z", created_at: "2026-12-02T10:00:00Z" },
  ];
  assert.equal(revisionQueSale({ id: 8 }, revisiones).revision, "A");
  assert.equal(revisionQueSale({ id: 8 }, [revisiones[1]]), null);
});

// ── Quién aprobó (migración 507) ──

test("cada aprobación deja su firma: la de adentro y la del cliente, por separado", async () => {
  const { aprobacionesDe, pasosPara, movimientoDice } = await import("../src/modules/documentos/reglas.js");
  assert.deepEqual(aprobacionesDe({ estado: "aprobado" }), [], "una aprobada de antes no tiene firma: no se inventa");
  assert.deepEqual(aprobacionesDe({ aprobada_at: "2026-12-02T10:00:00Z", aprobada_nombre: "Hernán" }).map(f => [f.quien, f.dice]), [["interna", "Aprobada por Hernán"]]);
  assert.deepEqual(aprobacionesDe({ cliente_aprobo_at: "2026-12-03T10:00:00Z" }).map(f => f.dice), ["Aprobada por el cliente"]);
  // Las dos, en el orden en que pasaron.
  assert.deepEqual(aprobacionesDe({ cliente_aprobo_at: "2026-12-01T10:00:00Z", aprobada_at: "2026-12-02T10:00:00Z", aprobada_nombre: "Hernán" }).map(f => f.quien), ["cliente", "interna"]);
  // Sin el permiso, el paso de aprobar no está; los demás sí.
  const con = pasosPara("compartido", true).map(p => p.a), sin = pasosPara("compartido", false).map(p => p.a);
  assert.ok(con.includes("aprobado"));
  assert.deepEqual(sin, con.filter(a => a !== "aprobado"));
  assert.equal(movimientoDice({ que: "cliente", revision: "B" }), "El cliente aprobó la revisión B");
});

test("la 507: aprobar pide el permiso en la base, y la respuesta del cliente nunca se frena por Documentos", () => {
  const sql = readFileSync(new URL("../supabase/migrations/507_quien_aprobo.sql", import.meta.url), "utf8").replace(/--.*$/gm, "");
  assert.match(sql, /if current_user = 'authenticated' and not public\.cde_puede_aprobar\(\) then\s+raise exception/);
  assert.match(sql, /select public\.cde_cargo\(\) = 'owner'/);
  assert.match(sql, /exception when others then\s+null;/, "si lo de Documentos falla, lo del cliente se guarda igual");
  assert.match(sql, /after insert or update of respuesta on public\.aprobaciones_cliente/);
  assert.match(sql, /x\.anulada_at is null and x\.reemplazada_at is null/);
  const permisos = readFileSync(new URL("../src/lib/permisos.js", import.meta.url), "utf8");
  assert.match(permisos, /id: "cde\.aprobar"/);
  assert.doesNotMatch(permisos, /"cde\.aprobar": true/, "apagado de fábrica: aprueba solo el Director");
});

test("el botón dice lo que hace: liberar para externos; y «Ver» solo está si se puede ver", async () => {
  const { pasosDesde, estadoDice, seVe } = await import("../src/modules/documentos/reglas.js");
  assert.equal(pasosDesde("en_curso").find(p => p.a === "compartido").dice, "Liberar para externos");
  assert.equal(estadoDice("compartido"), "Liberado");
  assert.equal(seVe({ archivo: { tipo: "pdf" } }), true);
  assert.equal(seVe({ archivo: { tipo: "imagen" } }), true);
  // Un DWG solo no se ve; con su PDF al lado, sí. Un Word o un Excel se descargan.
  assert.equal(seVe({ archivo: { tipo: "cad" } }), false);
  assert.equal(seVe({ archivo: { tipo: "cad" }, vista: { id: 9 } }), true);
  assert.equal(seVe({ archivo: { tipo: "otro" } }), false);
  assert.equal(seVe(null), false);
});

// ── El envío formal (src/modules/documentos/envios.js, migración 508) ──

test("la constancia dice lo que quedó guardado en el envío, en orden y sin volver al documento", async () => {
  const { constanciaDe, propositoDice, porQueNoSeManda, loQueSePuedeMandar } = await import("../src/modules/documentos/envios.js");
  const envio = { codigo: "RBG-ENV-003", created_at: "2026-12-09T20:30:00Z", enviado_nombre: "Hernán Cueva", para_nombre: "Ing. Pérez", para_empresa: "Estructuras S.A.", para_email: "perez@x.ec", proposito: "construccion", nota: "Va el juego de estructura." };
  const items = [{ codigo: "RBG-EST-102", titulo: "Losa nivel 2", revision: "0", emision: "construccion" }, { codigo: "RBG-EST-101", titulo: "Cimentación", revision: "B", emision: "revision" }];
  const c = constanciaDe({ envio, items, proyecto: "RES BG", organizacion: "HCARQ S.A." });
  assert.equal(c.titulo, "Envío de documentos RBG-ENV-003");
  assert.equal(c.archivo, "RBG-ENV-003 - Ing. Pérez.pdf");
  assert.deepEqual(c.datos.map(d => d[0]), ["Proyecto", "Fecha", "De", "Para", "Se envía"]);
  // La hora es la de Ecuador: 20:30 en Londres son las 15:30 acá.
  assert.match(c.datos[1][1], /^9 de diciembre de 2026, 0?3:30/);
  assert.equal(c.datos[3][1], "Ing. Pérez · Estructuras S.A. · perez@x.ec");
  assert.equal(c.datos[4][1], "Para construcción");
  assert.deepEqual(c.filas, [["1", "RBG-EST-101", "Cimentación", "B", "En revisión"], ["2", "RBG-EST-102", "Losa nivel 2", "0", "Para construcción"]]);
  assert.match(c.pie, /^2 documentos\./);
  assert.equal(constanciaDe({ envio: { ...envio, para_nombre: "A/B: <x>" }, items: [] }).archivo, "RBG-ENV-003 - AB x.pdf");
  assert.equal(propositoDice("revision"), "Para revisión");
  assert.match(porQueNoSeManda({ revisiones: [], proposito: "revision", paraNombre: "X" }), /Falta elegir qué/);
  assert.match(porQueNoSeManda({ revisiones: [1], proposito: "", paraNombre: "X" }), /para qué/);
  assert.match(porQueNoSeManda({ revisiones: [1], proposito: "revision", paraNombre: " " }), /a quién/);
  assert.equal(porQueNoSeManda({ revisiones: [1], proposito: "revision", paraNombre: "X" }), "");
  // Se manda la vigente de cada documento; lo anulado y lo que no tiene revisión, no.
  const docs = [{ id: 1, vigente: { id: 10 } }, { id: 2, vigente: null }, { id: 3, vigente: { id: 30, anulada_at: "x" } }];
  assert.deepEqual(loQueSePuedeMandar(docs).map(x => x.revision.id), [10]);
});

test("el seguimiento de un envío cuenta solo lo que pasó después de mandarlo, y sin enlace no inventa", async () => {
  const { seguimientoDe } = await import("../src/modules/documentos/envios.js");
  const envio = { acceso_id: 5, created_at: "2026-12-09T15:00:00Z" };
  const items = [{ documento_id: 8 }, { documento_id: 9 }];
  assert.equal(seguimientoDe({ acceso_id: null }, items, []).dice, "Sin enlace: no se sabe si lo vio");
  // Había abierto el enlace el día anterior: eso no dice que vio este envío.
  const antes = [{ que: "abrio", created_at: "2026-12-08T10:00:00Z" }, { que: "descargo", documento_id: 8, created_at: "2026-12-08T10:05:00Z" }];
  assert.equal(seguimientoDe(envio, items, antes).dice, "Todavía no lo abrió");
  const abrio = [...antes, { que: "abrio", created_at: "2026-12-09T16:00:00Z" }];
  assert.deepEqual([seguimientoDe(envio, items, abrio).dice, seguimientoDe(envio, items, abrio).abrio], ["Lo abrió, sin descargar", "2026-12-09T16:00:00Z"]);
  const bajoUno = [...abrio, { que: "descargo", documento_id: 8, created_at: "2026-12-09T16:05:00Z" }, { que: "descargo", documento_id: 77, created_at: "2026-12-09T16:06:00Z" }];
  assert.equal(seguimientoDe(envio, items, bajoUno).dice, "Descargó 1 de 2");
  const bajoTodo = [...bajoUno, { que: "descargo", documento_id: 9, created_at: "2026-12-09T16:07:00Z" }, { que: "descargo", documento_id: 9, created_at: "2026-12-10T09:00:00Z" }];
  const s = seguimientoDe(envio, items, bajoTodo);
  assert.equal(s.dice, "Descargó los 2");
  assert.equal(s.descargados[9], "2026-12-09T16:07:00Z", "la primera vez que lo bajó");
});

test("la constancia sale en PDF de verdad", async () => {
  const { armarConstancia } = await import("../src/modules/documentos/constanciaPdf.js");
  const envio = { codigo: "RBG-ENV-001", created_at: "2026-12-09T15:00:00Z", enviado_nombre: "Hernán", para_nombre: "Ing. Pérez", proposito: "revision", nota: "Con tildes: revisión, cimentación, ñ." };
  const items = Array.from({ length: 45 }, (_, i) => ({ codigo: `RBG-ARQ-${101 + i}`, titulo: `Plano número ${i + 1}`, revision: "A", emision: "revision" }));
  const { doc, archivo } = await armarConstancia({ envio, items, proyecto: "RES BG", organizacion: "HCARQ S.A." });
  const bytes = Buffer.from(doc.output("arraybuffer"));
  assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
  assert.ok(bytes.length > 3000);
  assert.ok(doc.getNumberOfPages() >= 2, "45 documentos no entran en una hoja: la tabla sigue en la otra");
  assert.equal(archivo, "RBG-ENV-001 - Ing. Pérez.pdf");
});

test("la 508: un envío se crea y no se cambia, y el número lo da la base con candado", () => {
  const sql = readFileSync(new URL("../supabase/migrations/508_envios_formales.sql", import.meta.url), "utf8").replace(/--.*$/gm, "");
  assert.match(sql, /perform pg_advisory_xact_lock\(hashtext\('documento_envios'\), p_lead_id::integer\);/);
  assert.match(sql, /unique \(lead_id, numero\)/);
  for (const tabla of ["documento_envios", "documento_envio_items"]) {
    assert.doesNotMatch(sql, new RegExp(`on public\\.${tabla} for (update|delete|all)`), `${tabla} no se cambia ni se borra`);
    assert.match(sql, new RegExp(`create table if not exists public\\.${tabla} \\([^;]*organizacion_id`), tabla);
  }
  assert.doesNotMatch(sql, /\bto (anon|public)\b(?!\.)|security definer/i);
  assert.match(sql, /if cuantas <> cardinality\(p_revisiones\) then\s+raise exception/);
});

test("el correo de un envío lleva el enlace solo si todavía sirve", async () => {
  const { enlaceQueSirve } = await import("../api/_aviso-envio.js");
  const llave = "a".repeat(48);
  assert.match(enlaceQueSirve({ token: llave, vence_el: "2026-12-31" }, "2026-12-31"), new RegExp(`/\\?docs=${llave}$`));
  assert.equal(enlaceQueSirve({ token: llave, vence_el: "2026-12-31" }, "2027-01-01"), "");
  assert.equal(enlaceQueSirve({ token: llave, cortado_at: "x" }, "2026-12-01"), "");
  assert.equal(enlaceQueSirve(null, "2026-12-01"), "");
  const { movimientoDice } = await import("../src/modules/documentos/reglas.js");
  assert.equal(movimientoDice({ que: "envio", revision: "B", a: "RBG-ENV-003", detalle: "Ing. Pérez" }), "Se envió la revisión B a Ing. Pérez (RBG-ENV-003)");
});

// ── La subida que se reanuda (subidaReglas.js) ──

test("lo pesado va en pedazos de 6 MB al depósito del proyecto; lo liviano, de una", async () => {
  const { PEDAZO, vaEnPedazos, direccionDeSubida, porcentaje, avanceDice, errorDeSubidaDice } = await import("../src/modules/documentos/subidaReglas.js");
  assert.equal(PEDAZO, 6 * 1024 * 1024, "el depósito exige pedazos de 6 MB exactos");
  assert.equal(vaEnPedazos({ size: PEDAZO }), false);
  assert.equal(vaEnPedazos({ size: PEDAZO + 1 }), true);
  assert.equal(vaEnPedazos(null), false);
  assert.equal(direccionDeSubida("https://abcdefghij0123456789.supabase.co"), "https://abcdefghij0123456789.storage.supabase.co/storage/v1/upload/resumable");
  assert.equal(direccionDeSubida("https://abcdefghij0123456789.supabase.co/"), "https://abcdefghij0123456789.storage.supabase.co/storage/v1/upload/resumable");
  // Una base en otra dirección (propia, o de afuera de Supabase) se usa tal cual.
  assert.equal(direccionDeSubida("https://base.estudio.ec"), "https://base.estudio.ec/storage/v1/upload/resumable");
  assert.deepEqual([porcentaje(0, 100), porcentaje(43.9, 100), porcentaje(100, 100), porcentaje(5, 0), porcentaje(200, 100)], [0, 43, 99, 0, 99]);
  assert.equal(avanceDice(43), "Subiendo… 43 %");
  assert.equal(avanceDice(0), "Subiendo…");
  const f = { name: "modelo.rvt" };
  assert.match(errorDeSubidaDice({ originalResponse: { getStatus: () => 413 } }, f), /más pesado de lo que acepta el depósito.*Supabase/);
  assert.match(errorDeSubidaDice({ message: "The object exceeded the maximum allowed size" }, f), /más pesado de lo que acepta el depósito/);
  assert.match(errorDeSubidaDice({ message: "jwt expired" }, f), /Tu sesión venció/);
  assert.match(errorDeSubidaDice({ message: "network error" }, f), /«modelo\.rvt» no terminó de subir.*sigue desde donde quedó/);
});

// ── El espacio y las versiones viejas (migración 509) ──

test("el espacio avisa desde el 80 %, frena al llenarse, y sin tope no molesta", async () => {
  const { espacioDe, totalDeEspacio, cupoEnBytes, pesoDice, GB } = await import("../src/modules/documentos/reglas.js");
  assert.deepEqual([espacioDe(10 * GB, 50 * GB).nivel, espacioDe(40 * GB, 50 * GB).nivel, espacioDe(39.9 * GB, 50 * GB).nivel, espacioDe(50 * GB, 50 * GB).nivel, espacioDe(70 * GB, 50 * GB).nivel],
    ["bien", "aviso", "bien", "lleno", "lleno"]);
  assert.equal(espacioDe(40 * GB, 50 * GB).dice, "Queda poco espacio: 40 GB de 50 GB (80 %)");
  assert.match(espacioDe(60 * GB, 50 * GB).dice, /^El espacio está lleno: 60 GB de 50 GB \(120 %\)/);
  assert.deepEqual([espacioDe(900 * GB, null).nivel, espacioDe(900 * GB, null).hayCupo, espacioDe(900 * GB, 0).nivel], ["bien", false, "bien"]);
  assert.equal(espacioDe(0, null).dice, "Nada en uso, sin tope");
  assert.deepEqual(totalDeEspacio([{ bytes: "1000", viejas_bytes: 200, viejas: 2, recibidos_bytes: 0 }, { bytes: 500, viejas_bytes: 0, viejas: 0, recibidos_bytes: 100 }]),
    { bytes: 1500, viejas_bytes: 200, viejas: 2, recibidos_bytes: 100 });
  assert.deepEqual(totalDeEspacio(null), { bytes: 0, viejas_bytes: 0, viejas: 0, recibidos_bytes: 0 });
  // Lo que escribe la persona: vacío o cero es sin tope; con coma también vale; un texto no es un número.
  assert.deepEqual([cupoEnBytes(""), cupoEnBytes("0"), cupoEnBytes("50"), cupoEnBytes("2,5"), cupoEnBytes("mucho"), cupoEnBytes("-3")], [null, null, 50 * GB, 2.5 * GB, undefined, undefined]);
  assert.deepEqual([pesoDice(2.5 * GB), pesoDice(120 * GB), pesoDice(3.4 * 1024 * 1024)], ["2,5 GB", "120 GB", "3,4 MB"]);
});

test("una versión es vieja cuando la reemplazaron hace más de los meses fijados; la vigente, nunca", async () => {
  const { esVersionVieja } = await import("../src/modules/documentos/reglas.js");
  const hoy = new Date("2026-12-09T12:00:00Z");
  assert.equal(esVersionVieja({ reemplazada_at: "2026-05-01T12:00:00Z" }, 6, hoy), true);
  assert.equal(esVersionVieja({ reemplazada_at: "2026-07-01T12:00:00Z" }, 6, hoy), false);
  assert.equal(esVersionVieja({ reemplazada_at: "2026-05-01T12:00:00Z" }, 12, hoy), false);
  assert.equal(esVersionVieja({ reemplazada_at: null }, 6, hoy), false, "la vigente no es vieja aunque tenga años");
  assert.equal(esVersionVieja(null, 6, hoy), false);
});

test("con el espacio lleno el externo tampoco sube; y la 509 solo cuenta, no mueve ni borra", async () => {
  const { estaLleno } = await import("../api/_externo.js");
  const filas = [{ bytes: "600" }, { bytes: 300 }];
  assert.equal(estaLleno(filas, 1000, 50), false);
  assert.equal(estaLleno(filas, 1000, 101), true);
  assert.equal(estaLleno(filas, 0, 9999), false, "sin tope no se frena");
  assert.equal(estaLleno(null, 1000, 10), false);
  const sql = readFileSync(new URL("../supabase/migrations/509_espacio_y_versiones_viejas.sql", import.meta.url), "utf8").replace(/--.*$/gm, "");
  assert.doesNotMatch(sql, /\b(delete from|update public|drop table|truncate)\b/i);
  // Corre con permiso propio, así que solo puede devolver números: ni nombres ni rutas.
  assert.match(sql, /returns table \(lead_id bigint, bytes bigint, viejas_bytes bigint, viejas integer, recibidos_bytes bigint\)/);
  assert.match(sql, /security definer set search_path = public/);
  assert.match(sql, /revoke all on function public\.cde_espacio\(\) from public, anon;/);
});

test("una subida cortada se retoma solo si iba a los documentos del mismo proyecto, y se anota donde quedó de verdad", async () => {
  const { previaQueSirve, seLeeEntero, TOPE_PARA_LEER } = await import("../src/modules/documentos/subidaReglas.js");
  const ruta = "proyecto-40/documentos/9/rev-B-1700000000500-planta.dwg";
  const previa = (objectName, creationTime = "Wed Dec 09 2026 10:00:00 GMT-0500", bucketName = "task-files") => ({ metadata: { bucketName, objectName }, creationTime });
  const vieja = previa("proyecto-40/documentos/9/rev-B-1700000000000-planta.dwg");
  const nueva = previa("proyecto-40/documentos/12/rev-A-1700000000300-planta.dwg", "Wed Dec 09 2026 15:00:00 GMT-0500");
  assert.equal(previaQueSirve([vieja, nueva], ruta, "task-files"), nueva, "la más nueva");
  assert.equal(previaQueSirve([previa("proyecto-41/documentos/9/rev-B-1-planta.dwg")], ruta, "task-files"), null, "la de otro proyecto no");
  assert.equal(previaQueSirve([previa("proyecto-40/documentos/9/x.dwg", undefined, "otro")], ruta, "task-files"), null, "la de otro depósito no");
  assert.equal(previaQueSirve([previa("proyecto-40/documentos/recibidos/5/1-x.dwg")], ruta, "task-files"), null, "la carpeta de un externo no");
  assert.equal(previaQueSirve([previa("proyecto-40/documentos/9/../../otro.dwg")], ruta, "task-files"), null);
  assert.equal(previaQueSirve([vieja], "leads/40/foto.jpg", "task-files"), null);
  assert.equal(previaQueSirve(null, ruta, "task-files"), null);
  assert.equal(previaQueSirve([], ruta, "task-files"), null);
  // Lo de más de 100 MB no se lee entero en el navegador: sube sin huella ni miniatura.
  assert.equal(TOPE_PARA_LEER, 100 * 1024 * 1024);
  assert.equal(seLeeEntero({ size: TOPE_PARA_LEER }), true);
  assert.equal(seLeeEntero({ size: TOPE_PARA_LEER + 1 }), false);
  // Lo retomado se anota donde quedó, no donde iba el intento nuevo.
  const subida = readFileSync(new URL("../src/modules/documentos/subida.js", import.meta.url), "utf8");
  assert.match(subida, /metadata\.objectName = previa\.metadata\.objectName;/);
  assert.match(subida, /onSuccess: \(\) => resolver\(\{ error: null, ruta: metadata\.objectName \}\)/);
  const datos = readFileSync(new URL("../src/modules/documentos/datos.js", import.meta.url), "utf8");
  assert.match(datos, /ruta = r\.ruta \|\| ruta;/);
  assert.ok(datos.indexOf("ruta = r.ruta || ruta;") < datos.indexOf('from("proyecto_archivos").insert({\n    lead_id: lead.id, storage_path: ruta'), "se corrige antes de anotarla");
});

test("la 510 suma la disciplina REN · Renders sin pisar una que ya esté", () => {
  const sql = readFileSync(new URL("../supabase/migrations/510_disciplina_renders.sql", import.meta.url), "utf8").replace(/--.*$/gm, "");
  assert.match(sql, /select 'REN', 'Renders', 85\s+where not exists \(select 1 from public\.documento_disciplinas where codigo = 'REN'\);/);
  assert.doesNotMatch(sql, /\b(delete|update|drop)\b/i);
});

// ── Todos los proyectos ──

test("todos los proyectos: agrupados por proyecto en su orden, y se busca también por el nombre del proyecto", async () => {
  const { porProyecto, filtrar, enTandas } = await import("../src/modules/documentos/reglas.js");
  const proyectos = [{ id: 41, nombre: "Diners Aereo GYE" }, { id: 40, nombre: "RES BG" }, { id: 42, nombre: "Casa Machala" }];
  const v = estado => ({ id: Math.random(), estado });
  const documentos = [
    { id: 1, lead_id: 40, codigo: "RBG-EST-101", titulo: "Cimentación", proyecto: "RES BG", vigente: v("aprobado"), revisiones: [{}] },
    { id: 2, lead_id: 40, codigo: "RBG-ARQ-101", titulo: "Planta baja", proyecto: "RES BG", vigente: v("compartido"), revisiones: [{}] },
    { id: 3, lead_id: 41, codigo: "DAG-ARQ-101", titulo: "Plano de prueba", proyecto: "Diners Aereo GYE", vigente: v("en_curso"), revisiones: [{}] },
    { id: 4, lead_id: 99, codigo: "XXX-ARQ-101", titulo: "De un proyecto al que no entra", vigente: v("en_curso"), revisiones: [{}] },
  ];
  // En el orden de la lista de proyectos, sin el que no tiene nada ni el que no está; adentro, por código.
  assert.deepEqual(porProyecto(documentos, proyectos).map(g => [g.proyecto.nombre, g.documentos.map(d => d.codigo)]),
    [["Diners Aereo GYE", ["DAG-ARQ-101"]], ["RES BG", ["RBG-ARQ-101", "RBG-EST-101"]]]);
  assert.deepEqual(filtrar(documentos, { texto: "diners" }).map(d => d.id), [3]);
  assert.deepEqual(filtrar(documentos, { texto: "res bg" }).map(d => d.id), [1, 2]);
  assert.deepEqual(filtrar(documentos, { texto: "planta" }).map(d => d.id), [2], "el código y el título siguen valiendo");
  assert.deepEqual(porProyecto([], proyectos), []);
  assert.deepEqual(enTandas([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(enTandas([], 100), []);
  assert.deepEqual(enTandas([1, 2], 0), [[1], [2]]);
});

// ── Las observaciones sobre el plano (pines.js, migración 511) ──

test("el punto tocado va de 0 a 1 sobre la hoja, y un toque no es un arrastre", async () => {
  const { puntoEn, esToque, zoomEntre, desplazamientoAl } = await import("../src/modules/documentos/pines.js");
  const hoja = { left: 100, top: 50, width: 2000, height: 1000 };
  assert.deepEqual(puntoEn(hoja, 600, 300), { x: 0.25, y: 0.25 });
  assert.deepEqual(puntoEn(hoja, 2100, 1050), { x: 1, y: 1 });
  assert.equal(puntoEn(hoja, 99, 300), null, "afuera de la hoja");
  assert.equal(puntoEn({ left: 0, top: 0, width: 0, height: 0 }, 1, 1), null);
  assert.deepEqual(puntoEn(hoja, 100 + 2000 / 3, 50), { x: 0.33333, y: 0 });
  assert.equal(esToque({ x: 10, y: 10, t: 0 }, { x: 14, y: 13, t: 200 }), true);
  assert.equal(esToque({ x: 10, y: 10, t: 0 }, { x: 30, y: 10, t: 200 }), false, "arrastró");
  assert.equal(esToque({ x: 10, y: 10, t: 0 }, { x: 10, y: 10, t: 900 }), false, "se quedó apretando");
  assert.deepEqual([zoomEntre(0.4), zoomEntre(2.345), zoomEntre(9)], [1, 2.35, 6]);
  // Al pasar de 1 a 2 con el punto (300, 200) del marco quieto, el desplazamiento se duplica alrededor de ese punto.
  assert.deepEqual(desplazamientoAl({ viejo: 1, nuevo: 2, scrollLeft: 100, scrollTop: 0, cx: 300, cy: 200 }), { left: 500, top: 200 });
  assert.deepEqual(desplazamientoAl({ viejo: 2, nuevo: 1, scrollLeft: 0, scrollTop: 0, cx: 300, cy: 200 }), { left: 0, top: 0 });
});

test("en el plano se ven los pines de esa revisión y esa hoja, sin anuladas; y los números no se corren", async () => {
  const { pinesQueSeVen, numeros, ubicacionDe } = await import("../src/modules/documentos/pines.js");
  const pin = (id, revision_id, hoja, estado, created_at) => ({ id, revision_id, hoja, observacion_id: id * 10, observacion: { estado }, created_at });
  const pines = [pin(1, 20, 1, "abierta", "1"), pin(2, 20, 2, "verificada", "2"), pin(3, 20, 1, "anulada", "3"), pin(4, 20, 1, "resuelta", "4"), pin(5, 19, 1, "abierta", "0")];
  assert.deepEqual(pinesQueSeVen(pines, { revisionId: 20, hoja: 1 }).map(p => p.id), [1, 4]);
  assert.deepEqual(pinesQueSeVen(pines, { revisionId: 20 }).map(p => p.id), [1, 2, 4]);
  assert.deepEqual(pinesQueSeVen(pines, { revisionId: 20, soloPendientes: true }).map(p => p.id), [1, 4]);
  // El anulado conserva su número: el 4 sigue siendo el 4.
  assert.deepEqual(numeros(pines, 20), { 1: 1, 2: 2, 3: 3, 4: 4 });
  assert.equal(ubicacionDe("RBG-ARQ-101", "B", 2, 5), "En el plano RBG-ARQ-101 rev B · hoja 2");
  assert.equal(ubicacionDe("RBG-ARQ-101", "0", 1, 1), "En el plano RBG-ARQ-101 rev 0");
});

test("al subir una revisión, se ofrecen pasar las pendientes de la anterior que todavía no están", async () => {
  const { revisionAnterior, porPasar, pendientesPorDocumento } = await import("../src/modules/documentos/pines.js");
  const A = { id: 1, created_at: "2026-11-01" }, B = { id: 2, created_at: "2026-11-10" }, Banulada = { id: 3, created_at: "2026-11-15", anulada_at: "x" }, C = { id: 4, created_at: "2026-11-20" };
  assert.equal(revisionAnterior([C, Banulada, B, A], C), B, "la anterior que no se anuló");
  assert.equal(revisionAnterior([A], A), null);
  const pin = (id, revision_id, observacion_id, estado) => ({ id, revision_id, observacion_id, hoja: 1, observacion: { estado } });
  const pines = [pin(1, 2, 100, "abierta"), pin(2, 2, 101, "verificada"), pin(3, 2, 102, "en_proceso"), pin(4, 2, 103, "anulada"), pin(5, 4, 102, "en_proceso")];
  // La 101 está cerrada, la 103 anulada y la 102 ya se pasó: queda la 100.
  assert.deepEqual(porPasar(pines, B, C).map(p => p.observacion_id), [100]);
  assert.deepEqual(porPasar(pines, null, C), []);
  const docs = [{ id: 7, vigente: { id: 4 } }, { id: 8, vigente: { id: 9 } }, { id: 9, vigente: null }];
  const filas = [{ documento_id: 7, revision_id: 4, observacion: { estado: "abierta" } }, { documento_id: 7, revision_id: 4, observacion: { estado: "verificada" } },
    { documento_id: 7, revision_id: 2, observacion: { estado: "abierta" } }, { documento_id: 8, revision_id: 9, observacion: { estado: "resuelta" } }, { documento_id: 9, revision_id: 1, observacion: { estado: "abierta" } }];
  assert.deepEqual(pendientesPorDocumento(filas, docs), { 7: 1, 8: 1 }, "solo lo pendiente de la vigente");
});

test("las acciones sobre la observación de un pin siguen las reglas de Observaciones de obra", async () => {
  const { accionesDe } = await import("../src/modules/documentos/pines.js");
  const quien = (estado, o) => Object.entries(accionesDe({ estado }, o)).filter(([, v]) => v).map(([k]) => k);
  assert.deepEqual(quien("abierta", { entra: true }), ["anotar"], "el que solo entra, anota");
  assert.deepEqual(quien("abierta", { entra: true, esMia: true }), ["enProceso", "fotoDeComoQuedo", "resuelta", "anotar"], "el responsable la trabaja");
  assert.deepEqual(quien("resuelta", { entra: true, esMia: true }), ["fotoDeComoQuedo", "anotar"], "pero no la verifica");
  assert.deepEqual(quien("resuelta", { entra: true, editable: true }), ["fotoDeComoQuedo", "verificar", "reabrir", "anotar"]);
  assert.deepEqual(quien("verificada", { entra: true, editable: true }), ["anotar"]);
});

test("la 511: un pin dice dónde está una observación de ADMIN, sin tocar su tabla, y no se borra", () => {
  const sql = readFileSync(new URL("../supabase/migrations/511_observaciones_sobre_el_plano.sql", import.meta.url), "utf8").replace(/--.*$/gm, "");
  assert.doesNotMatch(sql, /alter table public\.obra_observaciones/, "la tabla de ADMIN no se toca");
  assert.doesNotMatch(sql, /on public\.documento_pines for (delete|all)/);
  assert.match(sql, /unique \(observacion_id, revision_id\)/);
  assert.match(sql, /references public\.obra_observaciones\(id\) on delete cascade/);
  assert.match(sql, /create trigger documento_pin_coherente before insert or update on public\.documento_pines/);
  assert.doesNotMatch(sql, /\bto (anon|public)\b(?!\.)|security definer/i);
});
