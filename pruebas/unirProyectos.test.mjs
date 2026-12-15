// Unir dos proyectos repetidos sin perder lo de Gestión técnica.
//
// Hernán, 15/12/2026. «Unir» (Ajustes → Proyectos) mudaba al proyecto que queda
// lo de una lista de tablas y borraba el repetido. Las del CDE no estaban en la
// lista: un proyecto sin documentos se borraba con sus consultas y sus
// observaciones, y uno con documentos quedaba unido a medias. Lo encontró
// Claude al publicar Consultas y lo probó en la base de pruebas; se le contó a
// Hernán y se leyó su respuesta como el sí a arreglarlo (migración 517).
//
// Lo que no puede volver: que al unir se pierda una consulta o una observación,
// que se una a medias, o que algo ya emitido cambie de número.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mirarLoDelCde, mudarLoDelCde } from "../src/lib/unirLoDelCde.js";

const leer = ruta => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");
const sinComentarios = sql => sql.replace(/--.*$/gm, "");

/** Una base de mentira: anota lo que le piden y contesta lo que se le diga. */
const baseQueContesta = respuesta => {
  const pedidos = [];
  return { pedidos, rpc: async (funcion, datos) => { pedidos.push({ funcion, datos }); return typeof respuesta === "function" ? respuesta(datos) : respuesta; } };
};

// ── Lo que la app le pide a la base ──

test("antes de unir se le pregunta a la base si se puede, sin mover nada", async () => {
  const base = baseQueContesta({ data: { movido: { documentos: 3 }, avisos: [] }, error: null });
  const r = await mirarLoDelCde(base, 15, 13);
  assert.deepEqual(base.pedidos, [{ funcion: "cde_mudar_proyecto", datos: { p_de: 15, p_a: 13, p_solo_mirar: true } }]);
  assert.deepEqual(r, { movido: { documentos: 3 }, avisos: [] });
});

test("mudar de verdad no pide «solo mirar»", async () => {
  const base = baseQueContesta({ data: { movido: { documentos: 3, consultas: 1 }, avisos: [] }, error: null });
  await mudarLoDelCde(base, 15, 13);
  assert.deepEqual(base.pedidos, [{ funcion: "cde_mudar_proyecto", datos: { p_de: 15, p_a: 13 } }]);
});

test("si la base dice que no se puede, se devuelve su motivo tal cual", async () => {
  const motivo = "No se unió nada: los dos proyectos tienen consultas al diseñador, y cada uno las numera por su cuenta. Dos proyectos así todavía no se pueden unir.";
  for (const pedir of [mirarLoDelCde, mudarLoDelCde]) {
    assert.deepEqual(await pedir(baseQueContesta({ data: null, error: { code: "P0001", message: motivo } }), 15, 13), { error: motivo });
  }
});

test("una base que todavía no tiene la 517 no frena la unión: se sigue como antes", async () => {
  const sinFuncion = [
    { code: "PGRST202", message: "Could not find the function public.cde_mudar_proyecto(p_a, p_de, p_solo_mirar) in the schema cache" },
    { message: "Could not find the function public.cde_mudar_proyecto(p_a, p_de) in the schema cache" },
    { code: "42883", message: "function public.cde_mudar_proyecto(bigint, bigint, boolean) does not exist" },
  ];
  for (const error of sinFuncion) {
    assert.deepEqual(await mirarLoDelCde(baseQueContesta({ data: null, error }), 15, 13), { falta: true });
    assert.deepEqual(await mudarLoDelCde(baseQueContesta({ data: null, error }), 15, 13), { falta: true });
  }
});

test("una falla cualquiera de la base no se confunde con «falta la función»", async () => {
  const r = await mirarLoDelCde(baseQueContesta({ data: null, error: { code: "57014", message: "canceling statement due to statement timeout" } }), 15, 13);
  assert.deepEqual(r, { error: "canceling statement due to statement timeout" });
  assert.deepEqual(await mirarLoDelCde(baseQueContesta({ data: null, error: {} }), 15, 13), { error: "No se pudo mudar lo de Gestión técnica." });
});

test("lo mudado se cuenta con el nombre de cada tabla, sin los ceros; y los avisos llegan enteros", async () => {
  const aviso = "El enlace de Ana (Estructuras SA) ahora alcanza también los documentos que tenía el otro proyecto. Si no corresponde, cortalo o cambiá qué ve, en Documentos.";
  const r = await mudarLoDelCde(baseQueContesta({ data: { movido: { documentos: 3, consultas: 0, obra_observaciones: "6" }, avisos: [aviso, null, ""] }, error: null }), 15, 13);
  assert.deepEqual(r, { movido: { documentos: 3, obra_observaciones: "6" }, avisos: [aviso] });
  assert.deepEqual(await mudarLoDelCde(baseQueContesta({ data: null, error: null }), 15, 13), { movido: {}, avisos: [] });
});

// ── El orden en «Unir» ──

test("«Unir» pregunta por lo de Gestión técnica antes de tocar nada, y lo muda antes que su lista", () => {
  const codigo = leer("src/lib/fusionarLead.js");
  const cuerpo = codigo.slice(codigo.indexOf("export async function fusionarLead"));
  const mirar = cuerpo.indexOf("mirarLoDelCde(supabase, de.id, a.id)");
  const oficina = cuerpo.indexOf('supabase.rpc("oficina_mudar_proyecto"');
  const mudar = cuerpo.indexOf("mudarLoDelCde(supabase, de.id, a.id)");
  const lista = cuerpo.indexOf("for (const [tabla, columna] of COLGADO_DE)");
  const borrar = cuerpo.indexOf('supabase.from("leads").delete()');
  assert.ok(mirar > 0 && oficina > 0 && mudar > 0 && lista > 0 && borrar > 0, "falta alguno de los pasos");
  assert.ok(mirar < oficina, "se pregunta antes de mudar lo de Oficina");
  assert.ok(oficina < mudar && mudar < lista && lista < borrar, "se muda después de Oficina, antes de la lista y de borrar el repetido");
  // Entre preguntar y lo de Oficina no se escribe nada: si no se puede, no se une nada.
  assert.doesNotMatch(cuerpo.slice(0, oficina), /\.update\(|\.insert\(|\.delete\(/);
  assert.match(cuerpo, /if \(loDelCde\.error\) return \{ error: loDelCde\.error \};/);
  assert.match(cuerpo, /if \(mudado\.error\) return \{ error: mudado\.error \};/);
  // Sin la función en la base no se la vuelve a llamar.
  assert.match(cuerpo, /if \(!loDelCde\.falta\) \{/);
});

test("lo que muda la base no está en la lista de «Unir»: desde la app esas tablas no se pueden escribir enteras", () => {
  const codigo = leer("src/lib/fusionarLead.js");
  const lista = codigo.slice(codigo.indexOf("const COLGADO_DE = ["), codigo.indexOf("];", codigo.indexOf("const COLGADO_DE = [")));
  for (const tabla of ["documentos", "documento_accesos", "documento_recibidos", "documento_envios", "consultas", "obra_observaciones", "obra_recorridas", "obra_avance_fotos"]) {
    assert.doesNotMatch(lista, new RegExp(`\\["${tabla}",`), tabla);
  }
});

test("la confirmación de «Unir» dice que también viajan documentos, consultas y observaciones", () => {
  assert.match(leer("src/components/ProyectosDelPipeline.jsx"), /bitácora, documentos, consultas y observaciones— /);
});

// ── La función de la base (517) ──

const sql = sinComentarios(leer("supabase/migrations/517_al_unir_dos_proyectos.sql"));
const cuerpoSql = sql.slice(sql.indexOf("as $$"), sql.indexOf("$$;"));
const MUDA = ["documentos", "documento_accesos", "documento_recibidos", "documento_envios", "consultas", "obra_recorridas", "obra_observaciones", "obra_avance_fotos"];
const primerCambio = Math.min(...["\n  update ", "\n    update ", "delete from "].map(x => cuerpoSql.indexOf(x)).filter(i => i >= 0));

test("la función corre con permiso propio, y solo la llaman el equipo y el servidor", () => {
  assert.match(sql, /create or replace function public\.cde_mudar_proyecto\(p_de bigint, p_a bigint, p_solo_mirar boolean default false\)\s+returns jsonb\s+language plpgsql security definer set search_path = public/);
  assert.match(sql, /revoke all on function public\.cde_mudar_proyecto\(bigint, bigint, boolean\) from public, anon;/);
  assert.match(sql, /grant execute on function public\.cde_mudar_proyecto\(bigint, bigint, boolean\) to authenticated, service_role;/);
});

test("muda cada tabla de Gestión técnica que cuelga del proyecto, y nada más", () => {
  for (const tabla of MUDA) assert.match(cuerpoSql, new RegExp(`update ${tabla}\\s+set lead_id = p_a where lead_id = p_de;`), tabla);
  const mudadas = [...cuerpoSql.matchAll(/update (\w+)(?: \w+)?\s+set lead_id = p_a/g)].map(m => m[1]).sort();
  assert.deepEqual(mudadas, [...MUDA, "documento_proyectos", "proyecto_archivos"].sort());
});

test("los archivos de las revisiones se mudan antes que sus documentos, y solo esos archivos", () => {
  const archivos = cuerpoSql.indexOf("update proyecto_archivos pa set lead_id = p_a");
  const documentos = cuerpoSql.indexOf("update documentos ");
  assert.ok(archivos > 0 && archivos < documentos);
  const pedazo = cuerpoSql.slice(archivos, documentos);
  assert.match(pedazo, /where pa\.lead_id = p_de\s+and exists \(/);
  assert.match(pedazo, /pa\.id in \(r\.archivo_id, r\.vista_archivo_id\)/);
});

test("se comprueba quién llama y si se puede ANTES de mover la primera fila", () => {
  for (const freno of [
    "lo une el Director o un admin",
    "No existe el proyecto que se queda",
    "tienen un documento con el mismo código",
    "tienen consultas al diseñador",
    "tienen envíos de documentos",
  ]) {
    const donde = cuerpoSql.indexOf(freno);
    assert.ok(donde > 0 && donde < primerCambio, freno);
  }
  assert.match(cuerpoSql, /public\.consulta_desde_la_app\(\) and not public\.es_admin_foreman\(\)/);
});

test("con «solo mirar» devuelve antes de mover la primera fila", () => {
  const mirar = cuerpoSql.indexOf("if p_solo_mirar then");
  assert.ok(mirar > 0 && mirar < primerCambio);
  assert.match(cuerpoSql.slice(mirar, primerCambio), /return jsonb_build_object\('movido', movido, 'avisos', avisos\);\s+end if;/);
});

test("dos documentos son el mismo código aunque cambien mayúsculas o espacios", () => {
  assert.match(cuerpoSql, /upper\(btrim\(x\.codigo\)\) = upper\(btrim\(d\.codigo\)\)/);
});

test("nada emitido cambia de número ni de código, y lo único que se borra es la sigla que sobra", () => {
  assert.doesNotMatch(cuerpoSql, /set\s+(numero|codigo)\b/);
  assert.deepEqual([...cuerpoSql.matchAll(/delete from (\w+)/g)].map(m => m[1]), ["documento_proyectos"]);
  // La sigla: la del que queda; si no tenía, la del que se va.
  assert.match(cuerpoSql, /if exists \(select 1 from documento_proyectos where lead_id = p_a\) then\s+delete from documento_proyectos where lead_id = p_de;\s+else\s+update documento_proyectos set lead_id = p_a where lead_id = p_de;/);
});

test("el aviso de los enlaces sale solo si los dos proyectos tenían documentos, y solo por los enlaces vivos que ven más de lo elegido", () => {
  const aviso = cuerpoSql.slice(cuerpoSql.indexOf("if n_documentos > 0 and exists (select 1 from documentos where lead_id = p_a) then"), cuerpoSql.indexOf("if p_solo_mirar then"));
  assert.match(aviso, /x\.lead_id in \(p_de, p_a\)/);
  assert.match(aviso, /x\.cortado_at is null/);
  assert.match(aviso, /x\.vence_el is null or x\.vence_el >= current_date/);
  assert.match(aviso, /x\.ve_todo or cardinality\(x\.disciplinas\) > 0/);
});

test("la 517 no cambia ningún dato al correrla: solo agrega la función", () => {
  const fuera = sql.slice(0, sql.indexOf("create or replace function")) + sql.slice(sql.indexOf("$$;") + 3);
  assert.doesNotMatch(fuera, /\b(update|delete|insert|alter|drop|create table)\b/i);
});
