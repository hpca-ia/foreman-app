// El enlace del proveedor va aparte del CDE: es solo de Liquidaciones (CDE, migración 531).
//
// Hernán, 31/12/2026: «a ver pero hay porveedores que oslo deberina poder
// ingresar a liquidaciones y no al resto del cde, me explico? Al CDE pueden
// entrar clientes. El ingreso a liquidaciones deberia ser unico». A «¿Programo
// un enlace aparte, solo para Liquidaciones, para los proveedores?» contestó
// «Sí, programalo».
//
// Acá se separa lo que ve alguien de afuera. Si estas reglas fallan, un
// proveedor que entra por sus planillas ve documentos o el punch list, o a un
// cliente del CDE se le muestra un contrato. Eso no se ve en la pantalla del
// equipo: por eso no se deja a ojo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { elAcceso, loAbreElDeLiquidaciones, loQueVeElDeLiquidaciones, SOLO_PLANILLAS, loQueVe } from "../api/_externo.js";
import { ES_DE_LA_ENTREGA } from "../api/_entregaDelExterno.js";
import { ES_DE_LLENAR } from "../api/_llenarLaPlanilla.js";
import { losEnlacesDelCde, sinLaColumna } from "../src/modules/documentos/enlacesDelCde.js";
import { enlacesDelPanel, enlaceDice, extenderHasta, venceEnTreintaDias } from "../src/modules/documentos/liquidacion/reglasDelEnlace.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const sinComentarios = texto => texto.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*--.*$/gm, "");
const SQL_531 = "../supabase/migrations/531_enlace_solo_de_liquidaciones.sql";
const LLAVE = "a".repeat(48);

// Todo inventado. Carla es de Carpintería Inventada: su enlace es solo de Liquidaciones.
const carla = { id: 31, lead_id: 15, nombre: "Carla Ensayo", empresa: "Carpintería Inventada", email: null, vence_el: "2027-01-30", cortado_at: null, puede_subir: false, ve_todo: false, disciplinas: [], creado_por: 1, solo_liquidaciones: true };
const contesta = (filas, ok = true, error = null) => ({ ok, json: async () => (ok ? filas : error) });

// ── El servidor: qué abre un enlace solo de Liquidaciones ──

test("Un enlace solo de Liquidaciones abre su página, sus planillas y llenarlas; nada más", () => {
  assert.equal(loAbreElDeLiquidaciones("ver"), true);
  assert.equal(loAbreElDeLiquidaciones("liq-planilla"), true);
  for (const que of ["liq-llenar-lista", "liq-llenar-empezar", "liq-llenar-ver", "liq-llenar-periodo", "liq-llenar-cantidad", "liq-llenar-actividades", "liq-llenar-adicional",
    "liq-llenar-adicional-quitar", "liq-llenar-subir-permiso", "liq-llenar-subir-listo", "liq-llenar-archivo", "liq-llenar-archivo-quitar", "liq-llenar-enviar"]) {
    assert.equal(ES_DE_LLENAR(que), true, que);
    assert.equal(loAbreElDeLiquidaciones(que), true, que);
  }
});

test("No abre un documento, ni comenta, ni sube archivos al CDE, ni el punch list aunque un punto lo nombre", () => {
  for (const que of ["archivo", "comentar", "subir-permiso", "subir-listo"]) assert.equal(loAbreElDeLiquidaciones(que), false, que);
  for (const que of ["entregas", "punto-foto-permiso", "punto-foto-lista", "punto-resuelto"]) {
    assert.equal(ES_DE_LA_ENTREGA(que), true, que);
    assert.equal(loAbreElDeLiquidaciones(que), false, que);
  }
  for (const que of ["", undefined, null, 7, "VER", "liq-llenar-aprobar", "cualquier-cosa"]) assert.equal(loAbreElDeLiquidaciones(que), false, String(que));
  assert.equal(SOLO_PLANILLAS, "Este enlace es solo para las planillas de liquidación.");
});

test("Su página trae el proyecto, a quién es y sus planillas: ni un documento, ni lo que subió, ni listas de entrega", () => {
  const planillas = [{ id: 5, codigo: "CT-01", planillas: [] }];
  const pagina = loQueVeElDeLiquidaciones({ acceso: carla, proyecto: { id: 15, nombre: "Casa Inventada" }, liquidaciones: planillas });
  assert.deepEqual(pagina, {
    solo_liquidaciones: true,
    quien: { nombre: "Carla Ensayo", empresa: "Carpintería Inventada", vence_el: "2027-01-30", puede_subir: false },
    proyecto: "Casa Inventada", documentos: [], subidos: [], entregas: [], liquidaciones: planillas,
  });
  // Aunque la fila dijera otra cosa, por esta página nunca se sube al CDE; y no viaja nada más del enlace.
  const rara = loQueVeElDeLiquidaciones({ acceso: { ...carla, puede_subir: true, token: LLAVE, email: "x@pruebas.invalid" }, proyecto: null, liquidaciones: null });
  assert.equal(rara.quien.puede_subir, false);
  assert.deepEqual(rara.liquidaciones, []);
  assert.equal(rara.proyecto, "");
  assert.ok(!JSON.stringify(rara).includes(LLAVE) && !JSON.stringify(rara).includes("pruebas.invalid"));
  // Un enlace del CDE no lleva esa marca: su página es la de siempre.
  assert.equal("solo_liquidaciones" in loQueVe({ acceso: { ...carla, solo_liquidaciones: false }, proyecto: null }), false);
});

test("El servidor lee la clase del enlace junto con el enlace, y las columnas las pide por su nombre", async () => {
  const pedidos = [];
  const acceso = await elAcceso(LLAVE, async camino => { pedidos.push(camino); return contesta([carla]); });
  assert.deepEqual(acceso, carla);
  assert.deepEqual(pedidos, [`documento_accesos?token=eq.${LLAVE}&select=id,lead_id,nombre,empresa,email,vence_el,cortado_at,puede_subir,ve_todo,disciplinas,creado_por,solo_liquidaciones`]);
  // Una llave que no es de nadie.
  assert.equal(await elAcceso(LLAVE, async () => contesta([])), null);
});

test("En una base sin la 531 la columna no existe: el enlace se lee como antes y no es «solo»", async () => {
  const pedidos = [];
  const delCde = { ...carla, solo_liquidaciones: undefined };
  delete delCde.solo_liquidaciones;
  const acceso = await elAcceso(LLAVE, async camino => {
    pedidos.push(camino);
    return camino.includes("solo_liquidaciones") ? contesta(null, false, { code: "42703", message: "column documento_accesos.solo_liquidaciones does not exist" }) : contesta([delCde]);
  });
  assert.deepEqual(acceso, delCde);
  assert.equal(pedidos.length, 2);
  assert.ok(!pedidos[1].includes("solo_liquidaciones"));
  assert.equal(acceso.solo_liquidaciones === true, false);
});

test("Si la base falla por otra cosa, no se prueba sin la columna: un enlace solo de Liquidaciones nunca se lee como del CDE", async () => {
  for (const error of [{ code: "PGRST301", message: "JWT expired" }, { message: "upstream timeout" }, null]) {
    const pedidos = [];
    const acceso = await elAcceso(LLAVE, async camino => { pedidos.push(camino); return contesta(null, false, error); });
    assert.equal(acceso, null);
    assert.equal(pedidos.length, 1, JSON.stringify(error));
  }
});

test("El freno está antes que todo lo del CDE: primero la llave, después la clase del enlace, y recién después cada pedido", () => {
  const externo = sinComentarios(leer("../api/_externo.js"));
  const llave = externo.indexOf("const acceso = await elAcceso(llave);");
  const motivo = externo.indexOf("if (motivo) return res.status(acceso ? 410 : 404).json({ error: motivo });");
  const freno = externo.indexOf("if (soloPlanillas && !loAbreElDeLiquidaciones(que)) return res.status(403).json({ error: SOLO_PLANILLAS });");
  const entrega = externo.indexOf("if (ES_DE_LA_ENTREGA(que)) return entregaDelExterno(req, res, acceso);");
  const pagina = externo.indexOf("if (soloPlanillas) {");
  const documentos = externo.indexOf("const todo = await cargar(acceso);");
  assert.ok(llave > 0 && motivo > llave && freno > motivo && entrega > freno && pagina > entrega && documentos > pagina, "el orden de los pasos");
  assert.match(externo, /const soloPlanillas = acceso\.solo_liquidaciones === true;/);
  // Su página se arma y se devuelve antes de leer los documentos del proyecto.
  const bloque = externo.slice(pagina, documentos);
  assert.match(bloque, /return res\.status\(200\)\.json\(loQueVeElDeLiquidaciones\(\{ acceso, proyecto, liquidaciones: await liquidacionesDelExterno\(acceso\) \}\)\);/);
  assert.match(bloque, /await abrio\(\);/, "queda anotado que abrió, como en cualquier enlace");
  assert.ok(!/documentos\?|documento_revisiones|documento_acceso_items|entregasDelExterno/.test(bloque));
  // Y el enlace no se vuelve a leer en otro lado sin su clase.
  assert.equal([...externo.matchAll(/documento_accesos\?token=/g)].length, 2, "las dos lecturas de elAcceso, y ninguna más");
});

// ── Las listas del CDE ──

const consulta = () => {
  const pasos = [];
  const q = { eq: (columna, valor) => { pasos.push(["eq", columna, valor]); return q; }, order: (columna) => { pasos.push(["order", columna]); return q; }, pasos };
  return q;
};

test("Las listas del CDE piden solo los enlaces del CDE: el filtro va antes de ordenar", async () => {
  const q = consulta();
  const r = await losEnlacesDelCde(async soloDelCde => { soloDelCde(q.eq("lead_id", 15)).order("nombre"); return { data: [{ id: 1 }], error: null }; });
  assert.deepEqual(r, { data: [{ id: 1 }], error: null });
  assert.deepEqual(q.pasos, [["eq", "lead_id", 15], ["eq", "solo_liquidaciones", false], ["order", "nombre"]]);
});

test("En una base sin la 531 las listas del CDE se leen como antes; cualquier otro error sale tal cual, sin probar de nuevo", async () => {
  let veces = 0;
  const filtros = [];
  const r = await losEnlacesDelCde(async soloDelCde => {
    veces++;
    const q = consulta();
    soloDelCde(q.eq("lead_id", 15));
    filtros.push(q.pasos.length);
    return q.pasos.length === 2 ? { data: null, error: { code: "42703", message: "column documento_accesos.solo_liquidaciones does not exist" } } : { data: [{ id: 2 }], error: null };
  });
  assert.deepEqual(r, { data: [{ id: 2 }], error: null });
  assert.deepEqual(filtros, [2, 1], "primero con el filtro, después sin él");
  veces = 0;
  const roto = await losEnlacesDelCde(async () => { veces++; return { data: null, error: { code: "42501", message: "permission denied" } }; });
  assert.equal(veces, 1);
  assert.equal(roto.error.code, "42501");
  assert.equal(sinLaColumna({ code: "42703" }), true);
  for (const e of [null, undefined, {}, { code: "PGRST116" }, { message: "solo_liquidaciones" }]) assert.equal(sinLaColumna(e), false);
});

test("Documentos → Externos, los envíos, las consultas, los materiales y el punch list listan sin los enlaces solo de Liquidaciones", () => {
  // En estos archivos, toda lectura de la lista de enlaces pasa por el filtro.
  const listas = {
    "../src/modules/consultas/datos.js": 2,
    "../src/modules/materiales/datos.js": 1,
    "../src/modules/observaciones/entrega/datosDeExternos.js": 1,
    "../src/modules/observaciones/entrega/datosDeResponsables.js": 1,
  };
  for (const [archivo, cuantas] of Object.entries(listas)) {
    const codigo = sinComentarios(leer(archivo));
    assert.equal([...codigo.matchAll(/from\("documento_accesos"\)/g)].length, cuantas, archivo);
    assert.equal([...codigo.matchAll(/losEnlacesDelCde\(soloDelCde => soloDelCde\(supabase\.from\("documento_accesos"\)\.select\("[a-z_,]+"\)\.eq\("lead_id", [a-zA-Z.]+\)\)\.order\("nombre"\)\)/g)].length, cuantas, archivo);
    assert.match(codigo, /import \{ losEnlacesDelCde \} from "(\.\.\/)+documentos\/enlacesDelCde";/, archivo);
  }
  // Documentos: la lista de Externos (que también usan los envíos) va filtrada; lo demás son cambios a UN enlace, por su id.
  const documentos = sinComentarios(leer("../src/modules/documentos/datos.js"));
  assert.match(documentos, /export async function cargarAccesos\(leadId\) \{\s*const \{ data: accesos, error \} = await losEnlacesDelCde\(soloDelCde => soloDelCde\(supabase\.from\("documento_accesos"\)\.select\("\*"\)\.eq\("lead_id", leadId\)\)\.order\("created_at", \{ ascending: false \}\)\);/);
  assert.equal([...documentos.matchAll(/from\("documento_accesos"\)\.select\(/g)].length, 1, "una sola lectura de la lista");
  assert.match(sinComentarios(leer("../src/modules/documentos/Envios.jsx")), /cargarAccesos\(leadId\)/);
  assert.match(sinComentarios(leer("../src/modules/documentos/AccesosExternos.jsx")), /cargarAccesos\(leadId\)/);
  // La regla no trae nada de afuera.
  assert.ok(!/^\s*import\s/m.test(sinComentarios(leer("../src/modules/documentos/enlacesDelCde.js"))));
});

// ── El panel del contrato ──

const enlace = (id, extra = {}) => ({ id, nombre: `Externo ${id}`, ve: false, solo_liquidaciones: false, cortado_at: null, ...extra });

test("El panel del contrato lista los enlaces solo de Liquidaciones; los Externos del CDE no salen", () => {
  const lista = enlacesDelPanel([enlace(1), enlace(2, { solo_liquidaciones: true }), enlace(3, { ve_todo: true }), enlace(4, { solo_liquidaciones: true, ve: true })]);
  assert.deepEqual(lista.map(a => a.id), [4, 2], "arriba el que ya ve este contrato");
  assert.ok(lista.every(a => a.delCde === false));
});

test("El que ya veía este contrato y es del CDE sale marcado, para separarlo: no se le corta solo", () => {
  const lista = enlacesDelPanel([enlace(1, { ve: true }), enlace(2, { solo_liquidaciones: true, ve: true }), enlace(3)]);
  assert.deepEqual(lista.map(a => [a.id, a.delCde]), [[1, true], [2, false]]);
});

test("Un enlace desactivado que no ve este contrato no sale; si lo ve, sale para poder activarlo", () => {
  const cortado = { cortado_at: "2026-12-30T10:00:00Z", solo_liquidaciones: true };
  assert.deepEqual(enlacesDelPanel([enlace(1, cortado), enlace(2, { ...cortado, ve: true })]).map(a => a.id), [2]);
  // Uno vencido sí sale: la fecha se le cambia.
  const vencido = enlace(3, { solo_liquidaciones: true, vence_el: "2026-01-01" });
  assert.deepEqual(enlacesDelPanel([vencido]).map(a => a.id), [3]);
  assert.equal(enlaceDice(vencido, "2026-12-31").vale, false);
});

test("En una base sin la 531 el panel lista a todos, como antes, y no marca a nadie", () => {
  const lista = enlacesDelPanel([enlace(1), enlace(2, { ve: true }), enlace(3, { cortado_at: "2026-12-30T10:00:00Z" })], false);
  assert.deepEqual(lista.map(a => a.id), [2, 1, 3]);
  assert.ok(lista.every(a => a.delCde === false));
  assert.deepEqual(enlacesDelPanel(null), []);
  assert.deepEqual(enlacesDelPanel([null, undefined]), []);
});

test("El panel lee la clase de cada enlace y crea el suyo solo de Liquidaciones; sin la 531, como antes", () => {
  const datos = sinComentarios(leer("../src/modules/documentos/liquidacion/datosDelEnlace.js"));
  assert.match(datos, /const DEL_ENLACE = "id,nombre,empresa,email,token,vence_el,cortado_at,ultima_apertura_at,created_at";/);
  assert.match(datos, /select\(`\$\{DEL_ENLACE\},solo_liquidaciones`\)\.eq\("lead_id", proyecto\.id\)\.order\("created_at", \{ ascending: false \}\);\s*if \(!sinLaColumna\(con\.error\)\) return \{ \.\.\.con, con531: true \};/);
  assert.match(datos, /select\(DEL_ENLACE\)\.eq\("lead_id", proyecto\.id\)\.order\("created_at", \{ ascending: false \}\)\), con531: false \};/);
  assert.match(datos, /accesos: enlacesDelPanel\(lista, accesos\.con531\), con530: atados\.con530, con531: accesos\.con531 \};/);
  assert.match(datos, /export async function otroExterno\(\{ proyecto, contratoId, nombre, email = "", venceEl = null, quien = null, soloLiquidaciones = true \}\) \{\s*const r = await crearAcceso\(\{ lead: proyecto, nombre, email, venceEl, quien, soloLiquidaciones \}\);/);
  const panel = sinComentarios(leer("../src/modules/documentos/liquidacion/EnlaceDelExterno.jsx"));
  assert.match(panel, /quien: currentUser, soloLiquidaciones: datos\.con531 \}\);/);
  // Crear el enlace manda la columna solo cuando es de Liquidaciones: un enlace del CDE se crea igual en una base sin la 531.
  const documentos = sinComentarios(leer("../src/modules/documentos/datos.js"));
  assert.match(documentos, /\.\.\.\(soloLiquidaciones \? \{ solo_liquidaciones: true \} : \{\}\),/);
  assert.match(documentos, /if \(soloLiquidaciones && \(documentoIds\.length \|\| puedeSubir \|\| veTodo \|\| disciplinas\.length\)\) return \{ error: "Un enlace solo de Liquidaciones no lleva documentos\." \};/);
});

test("Extender un enlace lo deja con 30 días desde hoy, y nunca lo acorta", () => {
  const hoy = "2026-12-31";
  assert.equal(venceEnTreintaDias(hoy), "2027-01-30");
  assert.equal(extenderHasta({ vence_el: "2026-12-20" }, hoy), "2027-01-30", "vencido");
  assert.equal(extenderHasta({ vence_el: "2027-01-05T05:00:00.000Z" }, hoy), "2027-01-30", "por vencer");
  assert.equal(extenderHasta({ vence_el: "2027-01-30" }, hoy), "", "ya vale hasta ese día");
  assert.equal(extenderHasta({ vence_el: "2027-03-15" }, hoy), "", "vale hasta más adelante: no se acorta");
  assert.equal(extenderHasta({ vence_el: null }, hoy), "", "sin vencimiento no hay nada que extender");
  assert.equal(extenderHasta(null, hoy), "");
  assert.equal(extenderHasta({ vence_el: "2026-12-20" }, ""), "", "sin saber qué día es, nada");
});

test("Como ese enlace no aparece en Documentos → Externos, se extiende y se desactiva en el panel del contrato", () => {
  const panel = sinComentarios(leer("../src/modules/documentos/liquidacion/EnlaceDelExterno.jsx"));
  assert.match(panel, /\{a\.ve && datos\.con531 && !a\.delCde && \(\s*<div className="fecha-del-enlace"/);
  // Extender es un botón, como en el punch list: en el iPad el casillero de fecha del sistema da problemas.
  assert.match(panel, /\{extenderHasta\(a, hoy\) && \(\s*<button type="button" style=\{boton\} disabled=\{!!ocupado\} onClick=\{\(\) => extender\(a\)\}>/);
  assert.match(panel, /"Extender su enlace 30 días"/);
  assert.match(panel, /const venceEl = extenderHasta\(a, hoy\);\s*if \(ocupado \|\| !venceEl\) return;/);
  assert.match(panel, /const e = await cambiarVencimiento\(a\.id, venceEl\);/);
  const tarjeta = panel.slice(panel.indexOf('className="fecha-del-enlace"'), panel.indexOf("{!nuevo ? ("));
  assert.ok(!/type="date"/.test(tarjeta), "sin casillero de fecha en la tarjeta del enlace");
  // Desactivar pregunta antes; activar, no.
  assert.match(panel, /a\.cortado_at \? "Activar el enlace" : "Desactivar el enlace"/);
  assert.match(panel, /if \(!activo && typeof window !== "undefined" && !window\.confirm\(`¿Desactivar el enlace de \$\{a\.nombre\}\?/);
  assert.match(panel, /const e = await activarAcceso\(a\.id, activo\);/);
  // El panel dice qué es, y al que quedó mezclado le dice cómo separarlo.
  assert.match(panel, /\{datos\?\.con531 && <span className="enlace-aparte"> Es un enlace aparte, <b>solo de Liquidaciones<\/b>: no abre documentos ni el punch list del CDE\.<\/span>\}/);
  assert.match(panel, /\{a\.delCde && \(\s*<div className="enlace-del-cde"/);
  // Lo que guarda sigue sin escribir ninguna tabla a mano desde acá: usa lo de Documentos.
  const datos = sinComentarios(leer("../src/modules/documentos/liquidacion/datosDelEnlace.js"));
  assert.match(datos, /import \{ crearAcceso, enlaceDelExterno, activarAcceso, cambiarVencimiento \} from "\.\.\/datos";/);
  assert.match(datos, /export \{ enlaceDelExterno, activarAcceso, cambiarVencimiento \};/);
  assert.ok(!/\.(insert|update|delete|upsert)\(/.test(datos));
});

// ── La página del proveedor ──

test("La página de un enlace solo de Liquidaciones no habla de documentos, ni cuando todavía no tiene planillas", () => {
  const portal = sinComentarios(leer("../src/modules/documentos/PortalExterno.jsx"));
  assert.match(portal, /else if \(d\.solo_liquidaciones\) document\.title = "Planillas de liquidación · FOREMAN";/);
  assert.match(portal, /: datos\?\.solo_liquidaciones \? "FOREMAN · PLANILLAS DE LIQUIDACIÓN" : "FOREMAN · DOCUMENTOS"\}/);
  assert.match(portal, /const soloPlanillas = datos\.solo_liquidaciones === true;/);
  assert.match(portal, /\{soloPlanillas \? "Todavía no hay ninguna planilla para ver\. Cuando haya una, aparece acá, en este mismo enlace\." : datos\.quien\.puede_subir \?/);
  assert.match(portal, /\{!soloPlanillas && \(datos\.documentos\.length > 0 \|\| \(!conListas && !conPlanillas\)\) && \(/);
});

// ── La base (migración 531) ──

test("LA MIGRACIÓN 531 le agrega al enlace su clase, que nace en «del CDE», y una regla: el solo de Liquidaciones no lleva nada del CDE", () => {
  const sql = sinComentarios(leer(SQL_531));
  assert.match(sql, /alter table public\.documento_accesos add column if not exists solo_liquidaciones boolean not null default false;/);
  assert.match(sql, /add constraint documento_accesos_solo_liquidaciones\s+check \(not solo_liquidaciones or \(not ve_todo and not puede_subir and cardinality\(disciplinas\) = 0\)\);/);
  assert.match(sql, /if not exists \(select 1 from pg_constraint\s+where conname = 'documento_accesos_solo_liquidaciones'/);
});

test("Qué cuenta como «del CDE»: lo que se le dio y lo que pasó por el enlace; que el punch list lo nombre, no", () => {
  const sql = sinComentarios(leer(SQL_531));
  const funcion = sql.slice(sql.indexOf("function public.cde_enlace_en_uso("), sql.indexOf("function public.cde_enlace_de_una_clase("));
  assert.match(funcion, /a\.ve_todo or a\.puede_subir or cardinality\(a\.disciplinas\) > 0/);
  const tablas = [...funcion.matchAll(/from public\.(\w+) \w+ where \w+\.acceso_id = p_acceso/g)].map(m => m[1]);
  assert.deepEqual(tablas, ["documento_acceso_items", "documento_recibidos", "documento_comentarios", "documento_envios", "consultas", "materiales", "entrega_avisos", "entrega_subidas"]);
  assert.ok(!/obra_observaciones|responsable_externo/.test(funcion), "el nombre escrito en un punto no hace del CDE a un enlace");
});

test("La base no deja darle un documento a un enlace solo de Liquidaciones, ni cambiarle la clase a uno que ya se usa", () => {
  const sql = sinComentarios(leer(SQL_531));
  assert.match(sql, /create trigger documento_no_va_a_liquidaciones\s+before insert on public\.documento_acceso_items\s+for each row execute function public\.cde_documento_no_va_a_liquidaciones\(\);/);
  assert.match(sql, /select a\.solo_liquidaciones into v_solo from public\.documento_accesos a where a\.id = new\.acceso_id for share;\s*if v_solo then\s*raise exception 'Ese enlace es solo de Liquidaciones: no se le dan documentos\./);
  assert.match(sql, /create trigger documento_accesos_de_una_clase\s+before insert or update of solo_liquidaciones, ve_todo, puede_subir, disciplinas on public\.documento_accesos/);
  const clase = sql.slice(sql.indexOf("function public.cde_enlace_de_una_clase("), sql.indexOf("drop trigger if exists documento_accesos_de_una_clase"));
  assert.match(clase, /if new\.solo_liquidaciones then\s*if new\.ve_todo or new\.puede_subir or cardinality\(new\.disciplinas\) > 0 then\s*raise exception/);
  assert.match(clase, /if tg_op = 'UPDATE' and not old\.solo_liquidaciones and public\.cde_enlace_en_uso\(new\.id\) then\s*raise exception/);
  assert.match(clase, /elsif tg_op = 'UPDATE' and old\.solo_liquidaciones\s+and exists \(select 1 from public\.liq_contrato_accesos x where x\.acceso_id = new\.id\) then\s*raise exception/);
});

test("Mostrar un contrato: a un enlace del CDE no; a uno sin nada del CDE lo deja solo de Liquidaciones; y lo demás es lo de la 527", () => {
  const sql = sinComentarios(leer(SQL_531));
  const desde = sql.indexOf("create or replace function public.liq_enlace_del_externo(");
  const nueva = sql.slice(desde, sql.indexOf("$$;", desde));
  assert.match(nueva, /begin\s*if not public\.liquidaciones_puede\('liquidaciones\.aprobar'\) then\s*raise exception 'Solo el Director o quien da el visto de la oficina puede mostrarle un contrato a un Externo\.' using errcode = '42501';/);
  assert.match(nueva, /select \* into a from public\.documento_accesos x where x\.id = p_acceso for update;/);
  assert.match(nueva, /Ese enlace es de otro proyecto: no puede ver este contrato\./);
  assert.match(nueva, /El contrato está anulado: no se comparte\./);
  // Si ya lo veía, no cambia nada. Si no: la clase primero, y recién después la fila.
  const yaLoVeia = nueva.indexOf("if found then return fila; end if;");
  const clase = nueva.indexOf("if not a.solo_liquidaciones then");
  const fila = nueva.indexOf("insert into public.liq_contrato_accesos");
  assert.ok(yaLoVeia > 0 && clase > yaLoVeia && fila > clase);
  assert.match(nueva.slice(clase, fila), /if public\.cde_enlace_en_uso\(a\.id\) then\s*raise exception 'Ese enlace es del CDE: abre documentos, consultas o punch list\. Al proveedor se le crea un enlace aparte, solo de Liquidaciones, con «Otro Externo…»\.';\s*end if;\s*update public\.documento_accesos x set solo_liquidaciones = true where x\.id = a\.id;/);
  // Lo de la 527 que no es la clase del enlace sigue letra por letra.
  const sql527 = sinComentarios(leer("../supabase/migrations/527_liquidaciones_enlace_del_externo.sql"));
  const d527 = sql527.indexOf("create or replace function public.liq_enlace_del_externo(");
  const vieja = sql527.slice(d527, sql527.indexOf("$$;", d527));
  const sinLaClase = nueva
    .replace("where x.id = p_acceso for update;", "where x.id = p_acceso;")
    .replace(/\s*select \* into fila from public\.liq_contrato_accesos x where x\.contrato_id = k\.id and x\.acceso_id = a\.id;\s*if found then return fila; end if;\s*if not a\.solo_liquidaciones then[\s\S]*?set solo_liquidaciones = true where x\.id = a\.id;\s*end if;\n/, "\n");
  assert.equal(sinLaClase.replace(/\s+/g, " "), vieja.replace(/\s+/g, " "));
  // Y la última definición de esa función, entre todas las migraciones, es esta.
  const todas = readdirSync(new URL("../supabase/migrations/", import.meta.url)).filter(f => /^\d+_.*\.sql$/.test(f))
    .filter(f => leer(`../supabase/migrations/${f}`).includes("create or replace function public.liq_enlace_del_externo("));
  assert.deepEqual(todas.sort(), ["527_liquidaciones_enlace_del_externo.sql", "531_enlace_solo_de_liquidaciones.sql"]);
});

test("Los enlaces que ya veían un contrato: el que no tiene nada del CDE pasa a ser solo de Liquidaciones; a nadie se le corta nada", () => {
  const sql = sinComentarios(leer(SQL_531));
  assert.match(sql, /update public\.documento_accesos a\s+set solo_liquidaciones = true\s+where not a\.solo_liquidaciones\s+and exists \(select 1 from public\.liq_contrato_accesos x where x\.acceso_id = a\.id\)\s+and not public\.cde_enlace_en_uso\(a\.id\);/);
  // No borra enlaces ni deja de mostrarle un contrato a nadie: el único «delete» es el de dejar de mostrar, que ya estaba.
  assert.equal([...sql.matchAll(/\bdelete from\b/g)].length, 1);
  assert.ok(!/drop (table|column|function|policy)|truncate/i.test(sql));
  assert.ok(!/delete from public\.documento_accesos|update public\.liq_contrato_accesos/.test(sql));
});

test("La 531 no toca lo de llenar las planillas (530) ni las tablas de Liquidaciones, y sus funciones de adentro no se llaman desde afuera", () => {
  const sql = sinComentarios(leer(SQL_531));
  assert.ok(!/function public\.(liq_externo_\w+|liq_enlace_llena)\(/.test(sql));
  assert.ok(!/alter table public\.liq_/.test(sql));
  assert.deepEqual([...sql.matchAll(/create or replace function public\.(\w+)\(/g)].map(m => m[1]), ["cde_enlace_en_uso", "cde_enlace_de_una_clase", "cde_documento_no_va_a_liquidaciones", "liq_enlace_del_externo"]);
  for (const interna of ["cde_enlace_en_uso(bigint)", "cde_enlace_de_una_clase()", "cde_documento_no_va_a_liquidaciones()"]) {
    assert.ok(sql.includes(`revoke all on function public.${interna} from public, anon, authenticated;`), interna);
  }
  assert.match(sql, /revoke all on function public\.liq_enlace_del_externo\(bigint, bigint, boolean\) from public, anon;\s*grant execute on function public\.liq_enlace_del_externo\(bigint, bigint, boolean\) to authenticated, service_role;/);
  // Se publica antes que Materiales parte 2: no necesita la 528 ni la 529, y pasa la regla del punch list (ni en sus comentarios).
  const entera = leer(SQL_531);
  assert.doesNotMatch(entera, /faltan|por_resolver|esperan_/i);
  assert.ok(!/material_(zonas|planos)|528|529/.test(entera));
});

test("No se agrega una función al servidor, y el servidor del enlace sigue lejos de las 1.500 líneas", () => {
  const funciones = readdirSync(new URL("../api/", import.meta.url)).filter(f => f.endsWith(".js") && !f.startsWith("_"));
  assert.ok(funciones.length <= 12, `Vercel deja 12 funciones y hay ${funciones.length}`);
  assert.ok(leer("../api/_externo.js").split("\n").length < 1500);
});
