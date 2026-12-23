// El punch list: borrar la lista entera, para empezar de nuevo (CDE, migración 522).
//
// Hernán, 22/12/2026, con una lista de 52 puntos leída de dos PDF: «Quiero
// poder borrar la lista realizada, para empezar de nuevo».
//
// NO SE PUEDE DESHACER. Por eso las reglas son sobre todo de cuidado: quién la
// borra, qué se le dice antes, que el número que lee sea el que se borra, que
// la base lo haga entero o nada y que quede anotado qué tenía.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { alBorrarLaListaDice, seBorroLaListaDice, avanceDe } from "../src/modules/observaciones/entrega/listaDeEntrega.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const migracion = leer("../supabase/migrations/522_punch_list_borrar_la_lista.sql");
const panel = leer("../src/modules/observaciones/entrega/PanelDeEntrega.jsx");
const datos = leer("../src/modules/observaciones/entrega/datosDeEntrega.js");
const modulo = leer("../src/modules/observaciones/ModuloObservaciones.jsx");

// ── Lo que se dice antes y después ──

test("Antes de borrar la lista se dice qué se lleva: sus puntos con lo que se completó en la matriz, y que no se puede deshacer", () => {
  assert.deepEqual(alBorrarLaListaDice({ puntos: 52, documentos: 2, sinPasar: 0 }, avanceDe([])), [
    "Se borran sus 52 puntos, con sus fechas, horarios, asignación, comentarios y fotos.",
    "También sus 2 documentos, con lo que NOVA leyó de ellos.",
    "El cliente y los responsables dejan de verla. No se puede deshacer.",
  ]);
  assert.deepEqual(alBorrarLaListaDice({ puntos: 1, documentos: 1 }), [
    "Se borra su único punto, con su fecha, su horario, su asignación, su comentario y sus fotos.",
    "También su documento, con lo que NOVA leyó de él.",
    "El cliente y los responsables dejan de verla. No se puede deshacer.",
  ]);
  // Una lista recién empezada también se borra: se dice que no tiene nada.
  assert.deepEqual(alBorrarLaListaDice({ puntos: 0, documentos: 0, sinPasar: 0 }), ["La lista no tiene puntos.", "El cliente y los responsables dejan de verla. No se puede deshacer."]);
  assert.deepEqual(alBorrarLaListaDice(), ["La lista no tiene puntos.", "El cliente y los responsables dejan de verla. No se puede deshacer."]);
  // La última frase está siempre, y es la misma.
  for (const tiene of [{ puntos: 3 }, { puntos: 0, documentos: 4 }, { puntos: 9, sinPasar: 2 }]) assert.equal(alBorrarLaListaDice(tiene).at(-1), "El cliente y los responsables dejan de verla. No se puede deshacer.");
});

test("Lo ya arreglado y lo que contestó el cliente se nombran aparte: es lo que más cuesta volver a tener", () => {
  const lista = [
    { estado: "verificada", cliente_visto_at: "2026-12-21T15:00:00Z", cliente_conforme: true }, { estado: "verificada" }, { estado: "verificada" },
    { estado: "resuelta", cliente_visto_at: "2026-12-21T15:00:00Z", cliente_conforme: false }, { estado: "resuelta" },
    { estado: "abierta" }, { estado: "en_proceso" }, { estado: "anulada" },
  ];
  const dice = alBorrarLaListaDice({ puntos: 8 }, avanceDe(lista));
  assert.equal(dice[0], "Se borran sus 8 puntos, con sus fechas, horarios, asignación, comentarios y fotos.");
  // Cerrado es con los dos vistos buenos: de los tres que tienen el nuestro, solo uno tiene también el del cliente.
  assert.equal(dice[1], "Ya hay 1 cerrado y 4 terminados: se borran igual.");
  assert.equal(dice[2], "El cliente ya contestó 2 puntos: eso también se borra.");
  assert.equal(dice.length, 4);
  // De a uno, en singular.
  assert.equal(alBorrarLaListaDice({ puntos: 2 }, avanceDe([{ estado: "resuelta" }, { estado: "abierta" }]))[1], "Ya hay 1 terminado: se borra igual.");
  assert.equal(alBorrarLaListaDice({ puntos: 2 }, avanceDe([{ estado: "verificada", visible_cliente: false }, { estado: "abierta" }]))[1], "Ya hay 1 cerrado: se borra igual.");
  assert.equal(alBorrarLaListaDice({ puntos: 2 }, avanceDe([{ estado: "verificada", cliente_visto_at: "x", cliente_conforme: true }, { estado: "abierta" }]))[2], "El cliente ya contestó 1 punto: eso también se borra.");
  // Si nada está arreglado ni contestado, no se dice.
  assert.equal(alBorrarLaListaDice({ puntos: 2 }, avanceDe([{ estado: "abierta" }, { estado: "en_proceso" }])).length, 2);
});

test("El borrador de NOVA que no pasó a la lista también se va, y se dice", () => {
  assert.equal(alBorrarLaListaDice({ puntos: 5, documentos: 2, sinPasar: 8 })[1], "También sus 2 documentos, con lo que NOVA leyó de ellos, y los 8 puntos del borrador que no pasaron a la lista.");
  assert.equal(alBorrarLaListaDice({ puntos: 0, documentos: 1, sinPasar: 1 })[1], "También su documento, con lo que NOVA leyó de él, y el punto del borrador que no pasó a la lista.");
  // Números que no son números no rompen la frase: cuentan como ninguno.
  assert.deepEqual(alBorrarLaListaDice({ puntos: "x", documentos: null, sinPasar: -3 }), ["La lista no tiene puntos.", "El cliente y los responsables dejan de verla. No se puede deshacer."]);
});

test("Después de borrarla se dice qué se borró, con los números que devolvió la base", () => {
  assert.equal(seBorroLaListaDice("21/12/2026", { puntos: 52, documentos: 2 }), "Se borró la lista del 21/12/2026, con sus 52 puntos y sus 2 documentos.");
  assert.equal(seBorroLaListaDice("21/12/2026", { puntos: 1, documentos: 1 }), "Se borró la lista del 21/12/2026, con su punto y su documento.");
  assert.equal(seBorroLaListaDice("21/12/2026", { puntos: 12, documentos: 0 }), "Se borró la lista del 21/12/2026, con sus 12 puntos.");
  assert.equal(seBorroLaListaDice("21/12/2026", { puntos: 0, documentos: 0 }), "Se borró la lista del 21/12/2026.");
  assert.equal(seBorroLaListaDice("", {}), "Se borró la lista.");
});

// ── Quién la borra, y cómo se le pregunta ──

test("La borra quien edita el proyecto, y se pregunta en la pantalla, sin la ventana del navegador", () => {
  assert.match(panel, /\{editable && !cerrada && !porBorrar && \(\s*<Button variant="danger" size="sm" className="borrar-la-lista"[^>]*onClick=\{preguntarSiSeBorra\}><Trash2 size=\{12\} \/> Borrar la lista<\/Button>/);
  assert.match(panel, /<div role="alertdialog" aria-label="Borrar la lista entera" className="borrar-la-lista-pregunta"/);
  assert.match(panel, />¿Borrar esta lista entera\?<\/div>\s*\{alBorrarLaListaDice\(porBorrar, avance\)\.map\(frase => \(/);
  // En el iPad la ventana del navegador tapa la pantalla, y ahí no se lee qué se va.
  assert.doesNotMatch(panel, /window\.confirm|window\.alert|window\.prompt/);
  // Se puede decir que no, y la lista queda como estaba.
  assert.match(panel, /onClick=\{\(\) => \{ setPorBorrar\(null\); setEntendido\(false\); \}\}>No, dejarla<\/Button>/);
});

test("El botón que borra no se prende hasta que quien la borra marca que sabe que no se puede deshacer", () => {
  assert.match(panel, /<input type="checkbox" checked=\{entendido\} disabled=\{ocupado\} onChange=\{e => setEntendido\(e\.target\.checked\)\}/);
  assert.match(panel, /Sí, quiero borrarla\. Sé que no se puede deshacer\./);
  assert.match(panel, /<Button variant="danger" size="sm" disabled=\{!entendido \|\| ocupado\} onClick=\{borrarla\}>/);
  assert.match(panel, /if \(ocupado \|\| !porBorrar \|\| porBorrar\.leyendo \|\| !entendido\) return;/);
  // Cada vez que se pregunta, la marca empieza sin poner.
  assert.match(panel, /setPreguntando\(false\); setDuplicando\(null\); setEntendido\(false\); setPorBorrar\(\{ leyendo: true \}\);/);
});

test("El número que se le dice es el que la lista tiene en la base en ese momento, y si la lista cambió mientras tanto no se borra", () => {
  // Se cuenta en la base al preguntar: la pantalla puede haber quedado vieja.
  assert.match(datos, /const contar = tabla => supabase\.from\(tabla\)\.select\("id", \{ count: "exact", head: true \}\)\.eq\("recorrida_id", recorrido\.id\);/);
  assert.match(datos, /contar\("obra_observaciones"\), contar\("entrega_documentos"\), contar\("entrega_leidos"\)\.is\("pasado_at", null\)\.eq\("incluido", true\),/);
  assert.match(panel, /const tiene = await loQueTieneLaLista\(recorrido\);\s+if \(tiene\.error\) \{ setPorBorrar\(null\); setAviso\(`No se pudo: \$\{tiene\.error\}`\); return; \}\s+setPorBorrar\(tiene\);/);
  // Ese mismo número viaja con el pedido de borrar…
  assert.match(panel, /const r = await borrarLaLista\(recorrido, \{ puntos: porBorrar\.puntos, quien \}\);/);
  assert.match(datos, /supabase\.rpc\("entrega_lista_borrar", \{\s+p_recorrida: recorrido\.id, p_puntos: puntos, p_autor_id: quien\?\.id \?\? null, p_autor_nombre: quien\?\.name \|\| null,\s+\}\);/);
  // …y la base lo compara con lo que la lista tiene de verdad, con la lista tomada para que nadie le sume un punto en el medio.
  assert.match(migracion, /r := public\.entrega_lista\(p_recorrida, false\);/);
  assert.match(migracion, /if p_puntos is distinct from cuantos then\s+raise exception 'La lista cambió mientras la mirabas: ahora tiene %\. Si igual la querés borrar, tocá «Borrar la lista» otra vez\.',/);
  // Si no se borró, se dice, y la pantalla vuelve a leer la lista.
  assert.match(panel, /setOcupado\(false\); setPorBorrar\(null\); setEntendido\(false\); setAviso\(`No se borró: \$\{r\.error\}`\);\s+await onCambio\?\.\(\);/);
});

test("Borrada, la pantalla lo dice y pasa a otra lista o a empezar una: el panel se fue con la lista", () => {
  // Con su nombre, si lo tiene: de una lista y su copia, se dice cuál se borró (migración 525).
  assert.match(panel, /onBorrada\?\.\(seBorroLaListaDice\(fechaCorta\(recorrido\.fecha\), r, comoSeLlama\)\);/);
  assert.match(modulo, /<PanelDeEntrega key=\{entregaSel\.id\}[\s\S]*?onBorrada=\{frase => \{ setSeDuplico\(null\); setSeBorro\(frase\); \}\}\s/);
  assert.match(modulo, /\{seBorro && <div role="status" className="se-borro-la-lista"/);
  // El aviso no queda pegado: se va al entrar a otro proyecto y al empezar la lista nueva.
  assert.match(modulo, /setBuscada\(null\); setAviso\(""\); setSeBorro\(""\);/);
  assert.match(modulo, /setNuevaRec\(null\); setSeBorro\(""\); setSeDuplico\(null\); setRecorridaSel\(res\.recorrida\.id\); await cargar\(\);/);
  // Sin la lista, se elige la que queda; y si no queda ninguna, se ofrece empezar el punch list.
  assert.match(modulo, /if \(enPunchList\) setRecorridaSel\(sel => \(enOrden\.some\(x => x\.id === sel\) \? sel : listaQueSeAbre\(enOrden\)\?\.id \?\? null\)\);/);
});

test("Una lista cerrada no se borra: cerrarla es decir que esa visita terminó, y para borrarla primero se vuelve a abrir", () => {
  // El botón no está en una lista cerrada: ahí está «Volver a abrirla».
  assert.match(panel, /\{editable && cerrada && \(\s*<Button variant="secondary" size="sm" style=\{\{ marginLeft: "auto" \}\} disabled=\{ocupado\} onClick=\{\(\) => cambiar\(abrirLaLista\)\}>/);
  assert.match(panel, /\{editable && !cerrada && !porBorrar && \(/);
  // Y la base tampoco la borra, la pida quien la pida.
  const cerrada = migracion.indexOf("if r.cerrada_at is not null then\n    raise exception 'La lista está cerrada. Para borrarla, primero volvé a abrirla.';");
  assert.ok(cerrada > 0 && cerrada < migracion.indexOf("insert into public.entrega_borradas ("), "se comprueba antes de anotar o borrar nada");
});

// ── Lo que hace la base (migración 522) ──

test("La base borra la lista entera o nada: primero anota qué tenía, después se lleva los puntos y la lista", () => {
  assert.match(migracion, /create or replace function public\.entrega_lista_borrar\(p_recorrida bigint, p_puntos integer, p_autor_id bigint default null, p_autor_nombre text default null\)\s+returns jsonb\s+language plpgsql security definer set search_path = public/);
  const anota = migracion.indexOf("insert into public.entrega_borradas (");
  const puntos = migracion.indexOf("delete from public.obra_observaciones o where o.recorrida_id = r.id;");
  const lista = migracion.indexOf("delete from public.obra_recorridas x where x.id = r.id;");
  const archivos = migracion.indexOf("delete from public.proyecto_archivos a where a.id = archivo");
  assert.ok(anota > 0 && puntos > anota && lista > puntos && archivos > lista, "el orden: anotar, los puntos, la lista y, al final, sus PDF");
  // Solo un punch list: un recorrido interno o con el cliente no se borra por acá.
  assert.match(leer("../supabase/migrations/520_punch_list_desde_un_documento.sql"), /if r\.tipo is distinct from 'entrega' then raise exception 'Eso no es un punch list\.'; end if;/);
  // Los puntos de la lista se borran por la lista, no por una cuenta hecha en la pantalla.
  assert.doesNotMatch(migracion, /delete from public\.obra_observaciones[^;]*any\(/);
});

test("Queda anotado quién la borró —la persona de la sesión, no lo que mande la pantalla—, cuándo y el texto de cada punto", () => {
  assert.match(migracion, /select \* into firma from public\.entrega_firma\(p_autor_id, p_autor_nombre\);/);
  assert.match(migracion, /values \(r\.lead_id, r\.id, r\.fecha, r\.participantes, r\.cerrada_at, r\.created_at, r\.created_nombre, cuantos, coalesce\(array_length\(archivos, 1\), 0\), contenido, papeles, firma\.id, firma\.nombre\);/);
  for (const dato of ["o.titulo", "o.detalle", "o.ubicacion", "o.estado", "o.fecha_limite", "p.acuerdo", "p.hora_ingreso", "p.hora_salida", "o.resuelta_at", "o.verificada_at", "o.cliente_conforme"]) {
    assert.ok(migracion.includes(dato), `de cada punto se guarda ${dato}`);
  }
  // Lo anotado lo lee el equipo y no lo escribe nadie desde la app: solo la función.
  assert.match(migracion, /alter table public\.entrega_borradas enable row level security;/);
  assert.match(migracion, /create policy "equipo foreman lee" on public\.entrega_borradas for select to authenticated using \(true\);/);
  assert.match(migracion, /revoke all on public\.entrega_borradas from public, anon, authenticated;\s+grant select on public\.entrega_borradas to authenticated;/);
  assert.doesNotMatch(migracion, /grant [^;]*(insert|update|delete)[^;]*on public\.entrega_borradas to authenticated/);
  // Nadie sin sesión llama a la función.
  assert.match(migracion, /revoke all on function public\.entrega_lista_borrar\(bigint, integer, bigint, text\) from public, anon;\s+grant execute on function public\.entrega_lista_borrar\(bigint, integer, bigint, text\) to authenticated, service_role;/);
});

test("Los archivos se sacan del depósito después de borrar, y uno que todavía use otra cosa no se toca", () => {
  // La base devuelve cuáles quedaron sueltos: las fotos de los puntos, las que subió un externo, las del borrador y los PDF.
  for (const de of ["from public.observacion_fotos f where f.observacion_id = any(ids)", "from public.entrega_subidas s where s.observacion_id = any(ids)", "jsonb_array_elements(l.fotos) foto where l.recorrida_id = r.id"]) {
    assert.ok(migracion.includes(de), `faltan las de «${de}»`);
  }
  // Un PDF que además usa otra parte del proyecto se queda en los archivos: no tira abajo el borrado.
  assert.match(migracion, /set constraints all immediate;\s+foreach archivo in array archivos loop\s+begin\s+delete from public\.proyecto_archivos a where a\.id = archivo returning a\.storage_path into ruta;[\s\S]*?exception when foreign_key_violation then\s+null;\s+end;\s+end loop;/);
  // Y de lo que se manda a sacar se quita lo que todavía use otro punto, otra lista o los archivos del proyecto.
  for (const queda of ["public.observacion_fotos f where f.storage_path = x.ruta", "public.proyecto_archivos a where a.storage_path = x.ruta", "public.entrega_subidas s where s.ruta = x.ruta", "public.entrega_leidos l cross join lateral jsonb_array_elements(l.fotos) foto where foto ->> 'ruta' = x.ruta"]) {
    assert.ok(migracion.includes(`and not exists (select 1 from ${queda})`) || migracion.includes(`where not exists (select 1 from ${queda})`), `no se comprueba «${queda}»`);
  }
  // La pantalla los saca recién cuando la base ya borró; si la base no borró, no saca ninguno.
  const funcion = datos.slice(datos.indexOf("export async function borrarLaLista"));
  assert.match(funcion, /if \(error\) return \{ error: noEsta\(error\) \? SIN_522 : error\.message \|\| "No se pudo borrar\. Probá de nuevo\." \};\s+for \(const tanda of enTandas\(Array\.isArray\(data\?\.rutas\) \? data\.rutas : \[\], 100\)\) \{\s+try \{ await supabase\.storage\.from\(DEPOSITO\)\.remove\(tanda\); \}/);
  assert.match(datos, /export const SIN_522 = "Falta la migración 522 del CDE en esta base\.";/);
});

test("La migración 522 no cambia nada de lo que ya estaba y se puede correr más de una vez", () => {
  // Una sola función, nueva: ninguna de la 520 ni de la 521 se vuelve a definir.
  assert.deepEqual([...migracion.matchAll(/create or replace function public\.([a-z_0-9]+)\(/g)].map(m => m[1]), ["entrega_lista_borrar"]);
  assert.deepEqual([...migracion.matchAll(/create table if not exists public\.([a-z_0-9]+)/g)].map(m => m[1]), ["entrega_borradas"]);
  assert.doesNotMatch(migracion, /\balter table public\.(?!entrega_borradas\b)/, "no toca ninguna tabla que ya existía");
  assert.doesNotMatch(migracion, /drop (table|function|column)/i);
  assert.match(migracion, /create index if not exists entrega_borradas_del_proyecto/);
  assert.match(migracion, /drop policy if exists "equipo foreman lee" on public\.entrega_borradas;/);
  // La que se borra ya no existe: de ella queda el número, sin atarla a una fila que no está.
  assert.match(migracion, /recorrida_id {4}bigint not null,/);
  // Es la que sigue a la 521 en las del CDE.
  const delCde = readdirSync(new URL("../supabase/migrations/", import.meta.url)).filter(f => /^5\d\d_/.test(f)).map(f => Number(f.slice(0, 3))).sort((a, b) => a - b);
  assert.ok(delCde.includes(521) && delCde.includes(522));
});

test("Nada de esto entra con la pantalla de Observaciones, ni agrega una función al servidor", () => {
  // El panel de la lista se carga recién al abrir una lista, y con él lo de borrarla.
  assert.match(modulo, /const PanelDeEntrega = lazy\(\(\) => import\("\.\/entrega\/PanelDeEntrega"\)\);/);
  assert.doesNotMatch(modulo, /^import [^;]*datosDeEntrega/m);
  assert.ok(modulo.split("\n").length < 1500, "la pantalla de Observaciones sigue por debajo de las 1.500 líneas");
  // Borrar la lista es una función de la base, llamada desde la app: en el servidor no hay nada nuevo.
  const servidor = readdirSync(new URL("../api/", import.meta.url)).filter(f => f.endsWith(".js"));
  for (const archivo of servidor) assert.doesNotMatch(leer(`../api/${archivo}`), /entrega_lista_borrar|entrega_borradas/, `${archivo} no tiene por qué nombrarlo`);
  assert.ok(servidor.filter(f => !f.startsWith("_")).length <= 12, "Vercel deja 12 funciones");
});
