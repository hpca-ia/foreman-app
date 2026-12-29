// Materiales, segunda parte, segunda entrega: cuando llega una versión nueva
// del plano.
//
// El dibujo 7 —«Cuando llega una revisión nueva del plano. Nada cambia solo:
// primero se ve cuánto cambia»— lo aprobó Hernán el 28/12/2026 con los otros
// dos («Sí, programala»), y esta entrega la pidió ese mismo día: «Sí, arrancá».
//
// De lo marcado sale la cantidad que se compra. Si al llegar un plano nuevo la
// cantidad cambiara sola, o si lo que se lee antes de aplicar no fuera lo que
// queda después, nadie lo vería hasta que falte o sobre material en la obra.
// Por eso acá se comprueba que PASAR NO ES APLICAR, que la cuenta del antes y
// el después es la misma que aplica, y que la resta que se muestra da lo que
// dice.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  vale, esPasada, versionesDelPlano, hojasParaPasar, hojasQueNoMidenIgual, enLasHojasDice, hojaParaLaBase,
  cambioLaForma, loQueCambio, cambiosDice, cuadroDe, ladoDice, cambiaDice, filasDeLaComparacion, cuantosCambianDice,
  faltanEscalasDice, noPasanDice, pasandoDice,
} from "../src/modules/materiales/plano/versiones.js";
import { unidadDe } from "../src/modules/materiales/plano/medicion.js";
import { movimientoDice } from "../src/modules/materiales/reglas.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const tiene = (texto, pedazo, donde = "") => assert.ok(texto.includes(pedazo), `${donde ? `${donde}: ` : ""}falta «${pedazo}»`);
const noTiene = (texto, pedazo, donde = "") => assert.ok(!texto.includes(pedazo), `${donde ? `${donde}: ` : ""}sobra «${pedazo}»`);
const cerca = (a, b, pelo = 1e-9) => Math.abs(a - b) <= pelo;
const junto = t => t.replace(/\s+/g, " ").trim();

const LA_528 = "../supabase/migrations/528_materiales_donde_va.sql";
const LA_529 = "../supabase/migrations/529_materiales_version_nueva_del_plano.sql";
const PLANO = "../src/modules/materiales/plano/";

/** Una función de una migración, entera: desde su «create or replace» hasta donde termina. */
function funcionDe(sql, funcion, cual = "529") {
  const desde = sql.indexOf(`create or replace function public.${funcion}(`);
  assert.ok(desde >= 0, `la ${cual} define ${funcion}`);
  const hasta = sql.indexOf("\n$$;", desde);
  assert.ok(hasta > desde, `${funcion} termina`);
  return sql.slice(desde, hasta);
}
/** La cabecera de una función: sus parámetros, lo que devuelve y con qué permisos corre. */
const cabeceraDe = (sql, funcion, cual) => { const f = funcionDe(sql, funcion, cual); return junto(f.slice(0, f.indexOf("$$"))); };
/** Los nombres de los parámetros de una función, leídos de la migración. */
function parametrosDe(sql, funcion) {
  const hallado = sql.match(new RegExp(`create or replace function public\\.${funcion}\\(([\\s\\S]*?)\\)\\s+returns`));
  assert.ok(hallado, `la migración define ${funcion}`);
  return [...hallado[1].matchAll(/\b(p_[a-z0-9_]+)\s+[a-z]/g)].map(x => x[1]);
}
/** Las columnas con las que nace una tabla. */
function columnasDe(sql, tabla) {
  const desde = sql.indexOf(`create table if not exists public.${tabla} (`);
  if (desde < 0) return [];
  const bloque = sql.slice(desde, sql.indexOf("\n);", desde));
  return [...bloque.matchAll(/^\s+([a-z_0-9]+)\s+(?:bigserial|bigint|text|int|integer|numeric|jsonb|timestamptz|boolean|date)\b/gm)].map(x => x[1]);
}
const agregadasA = (sql, tabla) => [...sql.matchAll(new RegExp(`alter table public\\.${tabla} add column if not exists (\\w+)`, "g"))].map(x => x[1]);

// Un plano con dos versiones: lo marcado está sobre la 1 y llegó la 2.
const R1 = { id: 3011, revision: "1" }, R2 = { id: 3012, revision: "2" }, R3 = { id: 3013, revision: "3" };
const PLANO_101 = { id: 301, codigo: "RBG-ARQ-101", vigente: R2, revisiones: [R2, R1] };
const LA_PASADA = { id: 7, documento_id: 301, de_revision_id: 3011, a_revision_id: 3012 };
const M2 = unidadDe("zona");

// ── Nada cambia solo ──

test("nada cambia solo: con una versión nueva se sigue donde está lo que vale; recién al pasarlo se trabaja sobre la nueva", () => {
  const enLa1 = [{ id: 1, revision_id: 3011, estado: "vale" }];
  // Llegó la rev. 2 y nadie hizo nada: se sigue sobre la 1, y se avisa.
  assert.deepEqual(versionesDelPlano(PLANO_101, enLa1, null), { marcada: R1, vigente: R2, origen: null, destino: null, pasando: false, vieja: true, revision: R1 });
  // Se pasó: ahora se trabaja sobre la 2 (lo pasado), pero lo que vale sigue siendo lo de la 1.
  const pasando = versionesDelPlano(PLANO_101, [...enLa1, { id: 2, revision_id: 3012, estado: "pasada", copia_de: 1 }], LA_PASADA);
  assert.deepEqual(pasando, { marcada: R1, vigente: R2, origen: R1, destino: R2, pasando: true, vieja: true, revision: R2 });
  // Se aplicó: lo que vale está sobre la 2. Lo de la 1 quedó como anterior y no cuenta.
  const aplicada = versionesDelPlano(PLANO_101, [{ id: 1, revision_id: 3011, estado: "anterior" }, { id: 2, revision_id: 3012, estado: "vale" }], null);
  assert.deepEqual(aplicada, { marcada: R2, vigente: R2, origen: null, destino: null, pasando: false, vieja: false, revision: R2 });
  // Sin nada marcado: la vigente, sin aviso.
  assert.deepEqual(versionesDelPlano(PLANO_101, [], null), { marcada: null, vigente: R2, origen: null, destino: null, pasando: false, vieja: false, revision: R2 });
  // Mientras se pasaba a la 2 llegó la 3: se sigue sobre la 2, que es a donde se pasó.
  const con3 = versionesDelPlano({ ...PLANO_101, vigente: R3, revisiones: [R3, R2, R1] }, enLa1, LA_PASADA);
  assert.equal(con3.revision, R2);
  assert.equal(con3.vigente, R3);
  // Los números pueden llegar como texto: es la misma versión.
  assert.equal(versionesDelPlano(PLANO_101, [{ id: 1, revision_id: "3011", estado: "vale" }], { de_revision_id: "3011", a_revision_id: "3012" }).destino, R2);
  // Una marca que no dice en qué está, vale: así estaba todo antes de esta entrega.
  assert.equal(vale({}), true);
  assert.equal(vale({ estado: "pasada" }), false);
  assert.equal(vale({ estado: "anterior" }), false);
  assert.equal(esPasada({ estado: "pasada" }), true);
  assert.equal(esPasada({}), false);
});

test("pasar no es aplicar: la base cuenta solo lo que vale, y lo pasado nace sin contar", () => {
  const sql = leer(LA_529);
  // Todo lo que ya estaba marcado queda en «vale».
  tiene(sql, "alter table public.material_marcas add column if not exists estado   text not null default 'vale';");
  tiene(sql, "alter table public.material_marcas add constraint material_marcas_estado check (estado in ('vale', 'pasada', 'anterior'));");
  // Una sola cuenta: lo que vale hoy, o lo que valdría si se aplicara lo pasado de ESE plano.
  const suma = funcionDe(sql, "material_suma");
  tiene(suma, "and mm.estado = case when p_aplicando is not null and mm.documento_id = p_aplicando then 'pasada' else 'vale' end");
  // Cada marca menos sus descuentos, nunca menos de cero; lo que está sin medir no suma ni vale cero.
  assert.match(suma, /select round\(sum\(case when p\.medida is null then null\s+else greatest\(p\.medida - coalesce\(\(select sum\(h\.medida\) from cuentan h where h\.descuenta_de = p\.id\), 0\), 0\) end\)\s+filter \(where p\.descuenta_de is null\), 2\),/);
  tiene(suma, "(count(*) filter (where p.medida is null))::int");
  // Lo medido del material sale de esa cuenta, sin lo pasado.
  tiene(funcionDe(sql, "material_cuadrar"), "select s.suma, s.unidad, s.sin into v_suma, v_unidad, v_sin from public.material_suma(p_material) s;");
  // Las formas pasadas nacen «pasada», y dicen de cuál salieron.
  const pasar = funcionDe(sql, "material_pasar");
  assert.equal((pasar.match(/mm\.creada_por, mm\.creada_nombre, mm\.created_at, 'pasada', mm\.id/g) || []).length, 2, "las marcas y sus descuentos");
  // Solo se pasa lo que vale; primero las marcas, y cada descuento colgado de la copia de su marca.
  tiene(pasar, "where mm.documento_id = p_documento and mm.estado = 'vale' and mm.descuenta_de is null");
  tiene(pasar, "join public.material_marcas c on c.copia_de = mm.descuenta_de and c.documento_id = p_documento and c.estado = 'pasada'");
  // Lo que se marca mientras tanto sobre la versión nueva tampoco cuenta hasta aplicar.
  tiene(funcionDe(sql, "material_marcar"), "if exists (select 1 from public.material_pasadas x where x.documento_id = p_documento and x.estado = 'abierta') then v_estado := 'pasada'; end if;");
  // Se pasa a la versión vigente, lo de UNA versión, y una sola vez a la vez.
  tiene(pasar, "if d.revision_vigente_id is distinct from p_revision then");
  tiene(pasar, "if found then raise exception 'Lo marcado de este plano ya se está pasando a la rev. %.', otra; end if;");
  tiene(pasar, "if cuantas = 0 then raise exception 'Este plano no tiene nada marcado para pasar.'; end if;");
  tiene(pasar, "if desde = p_revision then raise exception 'Lo marcado de este plano ya está sobre la rev. %.', r.revision; end if;");
  tiene(sql, "create unique index if not exists material_pasadas_una_abierta on public.material_pasadas (documento_id) where estado = 'abierta';");
  // El aviso de «marcado sobre una versión anterior» mira solo lo que vale.
  tiene(funcionDe(sql, "material_marcas_viejas"), "where d.lead_id = any (p_leads) and mm.estado = 'vale' and mm.revision_id <> d.revision_vigente_id;");
});

test("la pantalla lee lo que vale y lo pasado, nunca lo de una versión ya reemplazada; la lista y la ficha, solo lo que vale", () => {
  const datos = leer(`${PLANO}datosDelPlano.js`);
  tiene(datos, 'const SE_LEEN = ["vale", "pasada"];');
  tiene(datos, 'supabase.from("material_marcas").select(MARCA).eq("documento_id", documentoId).in("estado", SE_LEEN).order("id")');
  // Al elegir el plano y en la ficha del material: solo lo que cuenta.
  tiene(datos, '.in("documento_id", tanda).eq("estado", "vale").order("id")');
  tiene(datos, 'supabase.from("material_marcas").select(MARCA).eq("material_id", materialId).eq("estado", "vale").order("id")');
  assert.equal((datos.match(/supabase\.from\("material_marcas"\)/g) || []).length, 3, "tres lecturas de marcas, las tres dicen cuáles");
  // De las pasadas, solo la abierta.
  assert.equal((datos.match(/supabase\.from\("material_pasadas"\)\.select\(PASADA\)[^;]*\.eq\("estado", "abierta"\)/g) || []).length, 2);
  // En el visor: mientras se pasa, se ve y se corrige lo pasado; si no, lo que vale.
  const visor = leer(`${PLANO}PlanoDeMateriales.jsx`);
  tiene(visor, "const pasada = listo ? datos.pasada || null : null;");
  tiene(visor, "const marcas = listo ? datos.marcas.filter(pasada ? esPasada : vale) : [];");
  tiene(visor, "const versiones = versionesDelPlano(documento, listo ? datos.marcas : [], pasada);");
  // En una base sin la 529 se dice cuál falta.
  tiene(datos, 'export const SIN_VERSION_NUEVA = "Falta la migración 529 del CDE en esta base.";');
  tiene(datos, "const dice = e => (faltaLa529(e) ? SIN_VERSION_NUEVA : falta(e) ? SIN_DONDE_VA :");
});

// ── Qué pasa y qué no ──

test("pasan las hojas que tienen algo marcado o una escala, si la versión nueva tiene esa hoja; lo demás se dice y no se pone en otra", () => {
  const marcas = [
    { id: 1, hoja: 1, estado: "vale", descuenta_de: null }, { id: 2, hoja: 1, estado: "vale", descuenta_de: null },
    { id: 3, hoja: 1, estado: "vale", descuenta_de: 1 }, // un descuento no es otra marca
    { id: 4, hoja: 3, estado: "vale", descuenta_de: null },
    { id: 5, hoja: 3, estado: "vale", descuenta_de: 4 }, // la puerta de esa pared: se va con ella, no es «otra marca» que avisar
    { id: 9, hoja: 5, estado: "pasada", descuenta_de: null }, // lo pasado no se vuelve a pasar
  ];
  const escalas = [{ hoja: 1 }, { hoja: 2 }];
  assert.deepEqual(hojasParaPasar(marcas, escalas, 3), { pasan: [1, 2, 3], noPasan: [] });
  assert.deepEqual(hojasParaPasar(marcas, escalas, 2), { pasan: [1, 2], noPasan: [{ hoja: 3, marcas: 1 }] });
  // La hoja 2 solo tenía escala: si la nueva no la tiene, no hay nada que avisar.
  assert.deepEqual(hojasParaPasar(marcas, escalas, 1), { pasan: [1], noPasan: [{ hoja: 3, marcas: 1 }] });
  assert.deepEqual(hojasParaPasar([], [], 4), { pasan: [], noPasan: [] });
  assert.equal(noPasanDice([{ hoja: 3, marcas: 1 }]), "1 marca de la hoja 3");
  assert.equal(noPasanDice([{ hoja: 3, marcas: 2 }]), "2 marcas de la hoja 3");
  assert.equal(noPasanDice([{ hoja: 3, marcas: 1 }, { hoja: 4, marcas: 2 }]), "1 marca de la hoja 3 y 2 de la hoja 4");
  assert.equal(noPasanDice([{ hoja: 3, marcas: 2 }, { hoja: 4, marcas: 1 }, { hoja: 6, marcas: 5 }]), "2 marcas de la hoja 3, 1 de la hoja 4 y 5 de la hoja 6");
  assert.equal(noPasanDice([]), "");
  // La base pone las formas solo en las hojas que la pantalla le dijo que existen.
  tiene(funcionDe(leer(LA_529), "material_pasar"), "and mm.hoja in (select x.hoja from jsonb_to_recordset(p_hojas) as x(hoja numeric))");
  // Y la pantalla las saca de abrir la versión nueva, después de leer de nuevo lo marcado.
  const visor = leer(`${PLANO}PlanoDeMateriales.jsx`);
  tiene(visor, "const nuevo = await abrirPlano(vigente);");
  tiene(visor, "const { pasan } = hojasParaPasar(d.marcas.filter(vale), d.escalas.filter(e => mismo(e.revision_id, revisionId)), nuevo.hojas || 1);");
  tiene(visor, "const r = await pasarALaVersionNueva({ documentoId: documento.id, revisionId: vigente.id, hojas: hojasNuevas }, quien);");
});

test("la misma escala solo si la hoja mide igual: el mismo ancho de papel y la misma forma. Una imagen no dice cuánto mide", () => {
  // Un A3 acostado, en puntos de PDF.
  assert.deepEqual(hojaParaLaBase(1, { anchoPt: 1190.55, altoPt: 841.89 }), { hoja: 1, proporcion: 0.707144, ancho_pt: 1190.55 });
  // Una imagen, o un papel que no se pudo medir: sin medidas, y la base no copia la escala.
  assert.deepEqual(hojaParaLaBase(2, null), { hoja: 2, proporcion: null, ancho_pt: null });
  assert.deepEqual(hojaParaLaBase(3, { anchoPt: 0, altoPt: 841.89 }), { hoja: 3, proporcion: null, ancho_pt: null });
  const sql = leer(LA_529);
  const pasar = funcionDe(sql, "material_pasar");
  // Lo que manda la pantalla de cada hoja es lo que la base lee de cada hoja.
  assert.deepEqual(Object.keys(hojaParaLaBase(1, null)), ["hoja", "proporcion", "ancho_pt"]);
  tiene(pasar, "from jsonb_to_recordset(p_hojas) as x(hoja numeric, proporcion numeric, ancho_pt numeric)");
  // Mide igual: una milésima de diferencia, no más. Sin ancho de papel de un lado o del otro, no se copia.
  assert.match(pasar, /where e\.revision_id = desde\s+and e\.ancho_pt is not null and h\.ancho_pt > 0 and h\.proporcion > 0\s+and abs\(h\.ancho_pt - e\.ancho_pt\) <= e\.ancho_pt \* 0\.001\s+and abs\(h\.proporcion - e\.proporcion\) <= e\.proporcion \* 0\.001\s+on conflict \(revision_id, hoja\) do nothing;/);
  // La escala copiada dice de cuál salió; si una persona la vuelve a dar, deja de ser una copia.
  tiene(sql, "alter table public.material_escalas add column if not exists copiada_de bigint references public.material_escalas(id) on delete set null;");
  tiene(funcionDe(sql, "material_escala_poner"), "puesta_por = excluded.puesta_por, puesta_nombre = excluded.puesta_nombre, puesta_at = now(), copiada_de = null");
  // Las formas se miden con la escala de la hoja nueva: sin ella quedan sin medir, no con la de antes.
  assert.equal((pasar.match(/left join public\.material_escalas e on e\.revision_id = p_revision and e\.hoja = mm\.hoja/g) || []).length, 2);
  // La pantalla mide el papel sin dibujarlo; una imagen no tiene con qué.
  tiene(leer(`${PLANO}PlanoDeMateriales.jsx`), "for (const n of pasan) hojasNuevas.push(hojaParaLaBase(n, nuevo.medidas ? await nuevo.medidas(n) : null));");
  assert.match(leer("../src/modules/observaciones/planos/dibujoDePlano.js"), /async medidas\(n\) \{\s+const pagina = await doc\.getPage\(Math\.max\(1, Math\.min\(doc\.numPages, n\)\)\);\s+const papel = pagina\.getViewport\(\{ scale: 1 \}\);\s+return \{ anchoPt: papel\.width, altoPt: papel\.height \};/);
});

test("donde la escala no pasó sola se avisa que las formas pueden haber quedado corridas, también después de darla", () => {
  const pasada = { de_revision_id: 10, a_revision_id: 20 };
  const escalas = [
    { revision_id: 10, hoja: 1 }, { revision_id: 10, hoja: 2 }, { revision_id: 10, hoja: 3 },
    { revision_id: 20, hoja: 1, copiada_de: 5 },    // pasó sola: la hoja mide igual
    { revision_id: 20, hoja: 2, copiada_de: null }, // la dio una persona: la hoja no medía igual
  ];
  const enLaHoja = n => ({ id: 100 + n, hoja: n, estado: "pasada" });
  assert.deepEqual(hojasQueNoMidenIgual(escalas, pasada, [enLaHoja(1), enLaHoja(2)]), [2]);
  // La hoja 3 tenía escala y en la nueva todavía no: también.
  assert.deepEqual(hojasQueNoMidenIgual(escalas, pasada, [enLaHoja(1), enLaHoja(2), enLaHoja(3)]), [2, 3]);
  // Una hoja que antes tampoco tenía escala no tiene con qué compararse; y sin nada pasado ahí, nada que avisar.
  assert.deepEqual(hojasQueNoMidenIgual(escalas, pasada, [enLaHoja(4)]), []);
  assert.deepEqual(hojasQueNoMidenIgual(escalas, pasada, [{ id: 1, hoja: 2, estado: "vale" }]), []);
  assert.deepEqual(hojasQueNoMidenIgual(escalas, null, [enLaHoja(2)]), []);
  assert.equal(enLasHojasDice([2]), "En la hoja 2");
  assert.equal(enLasHojasDice([2, 5]), "En las hojas 2 y 5");
  assert.equal(enLasHojasDice([2, 3, 5]), "En las hojas 2, 3 y 5");
  assert.equal(enLasHojasDice([]), "");
  const pantalla = leer(`${PLANO}VersionNueva.jsx`);
  tiene(pantalla, "const noMidenIgual = hojasQueNoMidenIgual(escalas, pasada, marcas);");
  tiene(pantalla, "Las formas se pusieron en el mismo lugar de la hoja y pueden haber quedado corridas: miralas y corregilas antes de aplicar.");
});

// ── Mientras hay algo pasado sin aplicar ──

test("mientras hay algo pasado sin aplicar, lo de la versión anterior no se toca: se corrige en la nueva, o se descarta lo pasado", () => {
  const sql = leer(LA_529);
  const MENSAJE = "raise exception 'Lo marcado de este plano se está pasando a la rev. %: se corrige ahí, o se descarta lo pasado.', otra;";
  // Ni marcar ni dar la escala sobre la anterior: las dos pasan por `material_plano`.
  const plano = funcionDe(sql, "material_plano");
  assert.match(plano, /select \* into pas from public\.material_pasadas x where x\.documento_id = p_documento and x\.estado = 'abierta';\s+if found then\s+if pas\.a_revision_id <> p_revision then/);
  tiene(plano, MENSAJE);
  for (const f of ["material_escala_poner", "material_marcar"]) tiene(funcionDe(sql, f), "public.material_plano(p_documento, p_revision);", f);
  // Ni cambiar ni borrar una marca de la anterior: las dos (528) la toman con `material_marca_tomar`.
  const tomar = funcionDe(sql, "material_marca_tomar");
  assert.match(tomar, /if fila\.estado = 'vale' then\s+select x\.revision into otra\s+from public\.material_pasadas q join public\.documento_revisiones x on x\.id = q\.a_revision_id\s+where q\.documento_id = fila\.documento_id and q\.estado = 'abierta';\s+if found then raise exception 'Lo marcado de este plano se está pasando a la rev\. %: se corrige ahí, o se descarta lo pasado\.', otra; end if;/);
  const la528 = leer(LA_528);
  for (const f of ["material_marca_cambiar", "material_marca_borrar"]) {
    tiene(funcionDe(la528, f, "528"), "public.material_marca_tomar(p_marca)", f);
    noTiene(sql, `create or replace function public.${f}(`, "la 529 no las vuelve a definir");
  }
  // Lo de una versión ya reemplazada no se cambia más, ni se le cuelga un descuento, ni se vuelve a calcular.
  tiene(tomar, "if fila.estado = 'anterior' then raise exception 'Esa marca es de una versión anterior del plano: ya no se cambia.'; end if;");
  tiene(funcionDe(sql, "material_marcar"), "if padre.estado <> v_estado then raise exception 'Esa marca es de una versión anterior del plano: ya no se cambia.'; end if;");
  assert.equal((funcionDe(sql, "material_escala_poner").match(/where mm\.revision_id = p_revision and mm\.hoja = p_hoja and mm\.estado <> 'anterior'/g) || []).length, 2);
  // Y no ata: después de aplicar se marca sobre la nueva aunque la anterior tenga lo suyo guardado.
  tiene(plano, "where mm.documento_id = p_documento and mm.estado = 'vale' and mm.revision_id <> p_revision");
  // «Un material, una sola unidad» tampoco mira lo de una versión ya reemplazada.
  tiene(funcionDe(sql, "material_marcar"), "where x.material_id = p_material and x.descuenta_de is null and x.estado <> 'anterior'");
});

test("de a uno por plano: pasar, aplicar, descartar, marcar y dar la escala toman primero el candado del plano", () => {
  const sql = leer(LA_529);
  tiene(funcionDe(sql, "material_documento_de_a_uno"), "select pg_advisory_xact_lock(hashtextextended('material_documento:' || p_documento::text, 0));");
  // Antes que el candado de la hoja: siempre en el mismo orden, para que dos personas no se traben entre sí.
  for (const f of ["material_escala_poner", "material_marcar", "material_marca_tomar"]) {
    const cuerpo = funcionDe(sql, f);
    const delPlano = cuerpo.indexOf("perform public.material_documento_de_a_uno("), deLaHoja = cuerpo.indexOf("perform public.material_hoja_de_a_uno(");
    assert.ok(delPlano > 0 && deLaHoja > delPlano, f);
  }
  // Y antes de leer nada de lo marcado.
  for (const f of ["material_pasar", "material_pasada_aplicar", "material_pasada_descartar"]) {
    const cuerpo = funcionDe(sql, f);
    const candado = cuerpo.indexOf("perform public.material_documento_de_a_uno(p_documento);");
    assert.ok(candado > 0, f);
    for (const lectura of ["from public.material_pasadas", "from public.material_marcas", "from public.documentos"]) {
      const donde = cuerpo.indexOf(lectura);
      assert.ok(donde < 0 || donde > candado, `${f}: ${lectura}`);
    }
  }
});

// ── Qué cambió ──

test("qué cambió entre lo que vale y lo pasado: la forma corregida, la nueva y la que ya no está. FOREMAN no adivina el dibujo", () => {
  const SALA = [[0.1, 0.1], [0.4, 0.1], [0.4, 0.3], [0.1, 0.3]];
  const valen = [
    { id: 1, estado: "vale", hoja: 1, tipo: "zona", puntos: SALA, alto: null },
    { id: 2, estado: "vale", hoja: 1, tipo: "pared", puntos: [[0.5, 0.1], [0.6, 0.1]], alto: 2.4, nombre: null },
    { id: 3, estado: "vale", hoja: 1, tipo: "punto", puntos: [[0.7, 0.7]] },
    { id: 4, estado: "vale", hoja: 2, tipo: "linea", puntos: [[0.1, 0.1], [0.2, 0.1]] },
  ];
  const pasadas = [
    // La sala, corregida: medio metro más ancha.
    { id: 11, estado: "pasada", copia_de: 1, hoja: 1, tipo: "zona", puntos: [[0.1, 0.1], [0.45, 0.1], [0.45, 0.3], [0.1, 0.3]], alto: null },
    // La pared, tal cual pasó (un nombre nuevo no es un cambio de forma).
    { id: 12, estado: "pasada", copia_de: "2", hoja: 1, tipo: "pared", puntos: [[0.5, 0.1 + 1e-9], [0.6, 0.1]], alto: 2.4, nombre: "la del baño" },
    // Un punto marcado directamente sobre la versión nueva.
    { id: 15, estado: "pasada", copia_de: null, hoja: 1, tipo: "punto", puntos: [[0.8, 0.8]] },
    // El punto 3 se borró del lado nuevo, y la línea 4 está en la hoja 2, que la versión nueva no tiene.
  ];
  const cambio = loQueCambio([...valen, ...pasadas]);
  assert.deepEqual([...cambio.cambiaron], [11]);
  assert.deepEqual([...cambio.nuevas], [15]);
  assert.deepEqual([...cambio.quitadas], [3, 4]);
  assert.deepEqual(cambio.hojas, [1, 2]);
  assert.equal(cambiosDice(cambio), "1 forma corregida · 1 nueva · 2 que ya no están");
  assert.equal(cambiosDice({ cambiaron: new Set([1, 2, 3]), nuevas: new Set([4, 5]), quitadas: new Set([6]) }), "3 formas corregidas · 2 nuevas · 1 que ya no está");
  // Recién pasado, sin tocar nada: se dice lo que hizo la gente, no que el dibujo siga igual.
  const recien = loQueCambio([valen[0], { ...valen[0], id: 21, estado: "pasada", copia_de: 1 }]);
  assert.deepEqual([recien.cambiaron.size, recien.nuevas.size, recien.quitadas.size], [0, 0, 0]);
  assert.equal(cambiosDice(recien), "todavía no se corrigió ninguna forma");
  // En una pared, cambiarle el alto también la cambia.
  assert.equal(cambioLaForma(valen[1], { ...valen[1], alto: 2.6 }), true);
  assert.equal(cambioLaForma(valen[1], { ...valen[1], alto: "2.4" }), false);
  assert.equal(cambioLaForma(valen[1], { ...valen[1], nombre: "otra" }), false);
  assert.equal(cambioLaForma(valen[0], { ...valen[0], puntos: SALA.slice(0, 3) }), true);
  // El recuadro que la señala, de 0 a 1 sobre la hoja.
  const cuadro = cuadroDe({ puntos: SALA });
  assert.ok(cerca(cuadro.x, 0.1) && cerca(cuadro.y, 0.1) && cerca(cuadro.w, 0.3) && cerca(cuadro.h, 0.2));
  assert.equal(cuadroDe({ puntos: [] }), null);
  // En la pantalla: de un lado «ya no está»; del otro, «cambió» y «nueva».
  const pantalla = leer(`${PLANO}VersionNueva.jsx`);
  tiene(pantalla, 'const senalesDe = Object.fromEntries([...cambio.quitadas].map(id => [id, "ya no está"]));');
  tiene(pantalla, 'const senalesA = Object.fromEntries([...[...cambio.cambiaron].map(id => [id, "cambió"]), ...[...cambio.nuevas].map(id => [id, "nueva"])]);');
  tiene(pantalla, "No adivina qué cambió en el dibujo: las que se movieron las corregís vos.");
  tiene(leer(`${PLANO}CapaDeMateriales.jsx`), '<g key={`s${m.id}`} className="senal-de-marca">');
});

// ── Antes de aplicar ──

test("antes de aplicar, de cada material se lee lo que mide con una versión y con la otra, y la resta da lo que dice", () => {
  assert.equal(ladoDice({ medido: 27.1, unidad: M2, sin_medir: 0 }), "27,10 m²");
  assert.equal(ladoDice({ medido: 20, unidad: M2, sin_medir: 1 }), "20,00 m² · 1 sin medir");
  assert.equal(ladoDice({ medido: 20, unidad: M2, sin_medir: 3 }), "20,00 m² · 3 sin medir");
  assert.equal(ladoDice({ medido: 3, unidad: "u", sin_medir: 0 }), "3 u");
  // Sin número no se escribe un cero: o está sin medir, o no hay nada marcado.
  assert.equal(ladoDice({ medido: null, unidad: null, sin_medir: 2 }), "sin medir");
  assert.equal(ladoDice({ medido: null, unidad: null, sin_medir: 0 }), "sin marcar");
  const m2 = (medido, sin = 0) => ({ medido, unidad: M2, sin_medir: sin });
  // 24,96 − 23,00 = 1,96. 15,20 − 13,76 = 1,44.
  assert.deepEqual(cambiaDice(m2(23), m2(24.96)), { dice: "+1,96 m²", signo: 1 });
  assert.deepEqual(cambiaDice(m2(13.76), m2(15.2)), { dice: "+1,44 m²", signo: 1 });
  // 16,50 − 18,00 = −1,50: con el signo menos de verdad.
  assert.deepEqual(cambiaDice({ medido: 18, unidad: "m", sin_medir: 0 }, { medido: 16.5, unidad: "m", sin_medir: 0 }), { dice: "−1,50 m", signo: -1 });
  assert.deepEqual(cambiaDice({ medido: 3, unidad: "u" }, { medido: 4, unidad: "u" }), { dice: "+1 u", signo: 1 });
  assert.deepEqual(cambiaDice(m2(23), m2(23)), { dice: "igual", signo: 0 });
  // 0,30 − 0,10 no es 0,19999…: se resta con los dos números que se muestran.
  assert.deepEqual(cambiaDice(m2(0.1), m2(0.3)), { dice: "+0,20 m²", signo: 1 });
  // Y el polvo de una cuenta no es un cambio: nunca «−0,00».
  assert.deepEqual(cambiaDice(m2(0.1 + 0.2), m2(0.3)), { dice: "igual", signo: 0 });
  // Sin marcar cuenta como cero: lo que aparece o desaparece entero.
  assert.deepEqual(cambiaDice({ medido: null, unidad: null, sin_medir: 0 }, m2(5)), { dice: "+5,00 m²", signo: 1 });
  assert.deepEqual(cambiaDice(m2(5), { medido: null, unidad: null, sin_medir: 0 }), { dice: "−5,00 m²", signo: -1 });
  // Con marcas sin medir de un lado, la suma está a medias: no se compara.
  assert.deepEqual(cambiaDice(m2(5), { medido: null, unidad: null, sin_medir: 1 }), { dice: "no se compara: hay marcas sin medir", signo: null });
  assert.deepEqual(cambiaDice(m2(5, 1), m2(6)), { dice: "no se compara: hay marcas sin medir", signo: null });
  assert.deepEqual(cambiaDice(m2(5), { medido: 5, unidad: "m", sin_medir: 0 }), { dice: "cambia de unidad", signo: null });
});

test("la tabla va en el orden de la lista, dice cuándo la cantidad final no cambia y cuántos materiales cambian de verdad", () => {
  const materiales = {
    1: { id: 1, numero: 1, codigo: "RBG-MAT-001", cantidad_final: 27.2, cantidad_vale: "mano" },
    3: { id: 3, numero: 3, codigo: "RBG-MAT-003", cantidad_final: null, cantidad_vale: null },
    6: { id: 6, numero: 6, codigo: "RBG-MAT-006", cantidad_final: 20, cantidad_vale: "plano" },
    10: { id: 10, numero: 10, codigo: "RBG-MAT-010", cantidad_final: 4, cantidad_vale: null },
  };
  const lado = (medido, unidad, sin = 0) => ({ medido, unidad, sin_medir: sin });
  const comparacion = { materiales: [
    { material_id: 10, antes: lado(3, "u"), despues: lado(3, "u"), en_otros: false },
    { material_id: 6, antes: lado(18, "m"), despues: lado(18, "m"), en_otros: true },
    { material_id: 3, antes: lado(13.76, M2), despues: lado(null, null, 1), en_otros: false },
    { material_id: 1, antes: lado(23, M2), despues: lado(24.96, M2), en_otros: false },
  ], faltan_escalas: [1] };
  const filas = filasDeLaComparacion(comparacion, materiales);
  assert.deepEqual(filas.map(f => f.material_id), [1, 3, 6, 10]);
  assert.deepEqual(filas.map(f => [f.antesDice, f.despuesDice, f.cambia.dice]), [
    ["23,00 m²", "24,96 m²", "+1,96 m²"],
    ["13,76 m²", "sin medir", "no se compara: hay marcas sin medir"],
    ["18,00 m", "18,00 m", "igual"],
    ["3 u", "3 u", "igual"],
  ]);
  // Su cantidad final es la escrita a mano: lo medido cambia, la final no. Se dice, para que nadie crea que cambió lo que se compra.
  assert.deepEqual(filas.map(f => f.laFinalNoCambia), [true, false, false, true]);
  assert.deepEqual(filas.map(f => f.enOtros), [false, false, true, false]);
  // Lo que no se puede comparar no se cuenta como un cambio: se dice aparte.
  assert.equal(cuantosCambianDice(filas), "Cambia 1 material de 4. 1 todavía no se puede comparar: tiene marcas sin medir.");
  const igual = { cambia: { signo: 0 } }, mas = { cambia: { signo: 1 } }, menos = { cambia: { signo: -1 } }, sin = { cambia: { signo: null } };
  assert.equal(cuantosCambianDice([mas, menos, igual, igual, igual]), "Cambian 2 materiales de 5.");
  assert.equal(cuantosCambianDice([igual, igual]), "Ningún material cambia de cantidad.");
  assert.equal(cuantosCambianDice([igual, sin, sin]), "Por ahora ningún material cambia de cantidad. 2 todavía no se pueden comparar: tienen marcas sin medir.");
  // Un material que la pantalla no llegó a cargar no rompe la tabla.
  assert.equal(filasDeLaComparacion({ materiales: [{ material_id: 99, antes: lado(1, "u"), despues: lado(2, "u") }] }, {})[0].laFinalNoCambia, false);
  assert.deepEqual(filasDeLaComparacion(null, materiales), []);
  assert.equal(faltanEscalasDice([2]), "Falta la escala de la hoja 2");
  assert.equal(faltanEscalasDice([2, 5]), "Faltan las escalas de las hojas 2 y 5");
  assert.equal(faltanEscalasDice([1, 2, 5]), "Faltan las escalas de las hojas 1, 2 y 5");
  assert.equal(faltanEscalasDice([]), "");
});

test("el antes y el después los calcula la base con la misma cuenta que después aplica: la pantalla no suma nada", () => {
  const sql = leer(LA_529);
  const comparar = funcionDe(sql, "material_pasada_comparar");
  tiene(comparar, "cross join lateral public.material_suma(t.material_id) a");
  tiene(comparar, "cross join lateral public.material_suma(t.material_id, p_documento) b;");
  // Entran los materiales de lo que vale y de lo pasado: uno que se quitó o uno que se agregó también se ve.
  assert.match(comparar, /from \(select distinct mm\.material_id from public\.material_marcas mm\s+where mm\.documento_id = p_documento and mm\.estado in \('vale', 'pasada'\)\) t/);
  // Lo que devuelve es lo que lee la pantalla, con esos nombres.
  for (const clave of ["'material_id'", "'antes'", "'despues'", "'en_otros'", "'medido'", "'unidad'", "'sin_medir'", "'materiales'", "'faltan_escalas'", "'de_revision_id'", "'a_revision_id'"]) tiene(comparar, clave);
  const reglas = leer(`${PLANO}versiones.js`);
  for (const lee of ["comparacion?.materiales", "f.material_id", "f.antes", "f.despues", "f.en_otros", "lado?.medido", "lado?.sin_medir", "lado.unidad"]) tiene(reglas, lee);
  const pantalla = leer(`${PLANO}VersionNueva.jsx`);
  tiene(pantalla, "const faltan = comparacion?.faltan_escalas || [];");
  tiene(pantalla, "compararLoPasado(documentoId).then(r => { if (sigue) setComparacion(r.error ? { error: r.error } : r.comparacion || { materiales: [], faltan_escalas: [] }); });");
  // Sin nada pasado, la base contesta vacío en vez de inventar una comparación.
  tiene(comparar, "if not found then return null; end if;");
  // Ni la pantalla ni sus reglas hacen la suma de un material.
  for (const archivo of ["VersionNueva.jsx", "versiones.js"]) assert.doesNotMatch(leer(`${PLANO}${archivo}`), /sumaDe|medidaDe\(|superficieDe|largoDe/, archivo);
  // Al aplicar, lo medido de cada material sale de esa misma cuenta, ya sin `p_aplicando`: lo pasado ya vale.
  const aplicar = funcionDe(sql, "material_pasada_aplicar");
  tiene(aplicar, "ahora := public.material_cuadrar(mat, 'plano');");
});

// ── Aplicar, seguir o descartar ──

test("aplicar: lo de antes queda guardado como anterior, lo pasado empieza a contar, y queda quién y cuándo", () => {
  const sql = leer(LA_529);
  const aplicar = funcionDe(sql, "material_pasada_aplicar");
  // En ese orden: si no, lo de antes y lo pasado se confundirían.
  const aAnterior = aplicar.indexOf("update public.material_marcas set estado = 'anterior', updated_at = now() where documento_id = p_documento and estado = 'vale';");
  const aVale = aplicar.indexOf("update public.material_marcas set estado = 'vale', updated_at = now() where documento_id = p_documento and estado = 'pasada';");
  assert.ok(aAnterior > 0 && aVale > aAnterior);
  // Nada se borra al aplicar.
  assert.doesNotMatch(aplicar, /delete from/);
  // Se aplica lo que la persona tenía a la vista, y una sola vez.
  tiene(aplicar, "select * into pas from public.material_pasadas x where x.documento_id = p_documento and x.estado = 'abierta' for update;");
  tiene(aplicar, "if not found then raise exception 'Este plano no tiene nada pasado para aplicar. Puede que otra persona ya lo haya aplicado o descartado.'; end if;");
  tiene(aplicar, "if pas.a_revision_id is distinct from p_revision then raise exception 'Lo pasado de este plano ya es otro. Cerrá el plano y volvé a abrirlo.'; end if;");
  // Una versión que se anuló en Documentos no se aplica.
  tiene(aplicar, "if r_a.anulada_at is not null then raise exception 'La rev. % se anuló en Documentos: lo pasado no se puede aplicar. Descartalo.', r_a.revision; end if;");
  // Los materiales se toman en orden antes de tocar nada, y entran los de un lado y los del otro.
  assert.match(aplicar, /select coalesce\(array_agg\(t\.material_id order by t\.material_id\), '\{\}'::bigint\[\]\) into mats\s+from \(select distinct mm\.material_id from public\.material_marcas mm\s+where mm\.documento_id = p_documento and mm\.estado in \('vale', 'pasada'\)\) t;\s+foreach mat in array mats loop\s+perform public\.material_tomar\(mat\);\s+end loop;/);
  assert.ok(aplicar.indexOf("perform public.material_tomar(mat);") < aAnterior);
  // Queda quién aplicó y cuándo.
  assert.match(aplicar, /update public\.material_pasadas\s+set estado = 'aplicada', cerrada_por = firma\.id, cerrada_nombre = firma\.nombre, cerrada_at = now\(\)\s+where id = pas\.id returning \* into pas;/);
  tiene(sql, "check ((estado = 'abierta') = (cerrada_at is null))");
  // En la pantalla se pregunta antes, ahí mismo, y el botón solo anda si se puede.
  const pantalla = leer(`${PLANO}VersionNueva.jsx`);
  tiene(pantalla, "const sePuedeAplicar = puede && !!comparacion && !comparacion.error && !faltan.length && !anulada && !!destino;");
  tiene(pantalla, '<Button size="md" disabled={!sePuedeAplicar || ocupado} onClick={() => setConfirma("aplicar")}>');
  assert.equal((pantalla.match(/hacer\("aplicar"\)/g) || []).length, 1, "se aplica solo desde el «Sí, aplicar»");
  const confirmar = pantalla.slice(pantalla.indexOf('className="confirmar-aplicar"'), pantalla.indexOf('className="confirmar-descartar"'));
  tiene(confirmar, 'onClick={() => hacer("aplicar")}');
  tiene(confirmar, "Lo medido en el plano pasa a salir de ahí. Lo marcado sobre la rev. {deRev} queda guardado, pero ya no cuenta ni se cambia.");
  assert.doesNotMatch(pantalla, /window\.confirm|[^a-zA-Z]confirm\(|alert\(/);
  // Mientras se aplica no se toca dos veces.
  tiene(pantalla, "setConfirma(\"\"); setAviso(\"\"); setHaciendo(que);");
});

test("aplicar no deja a un material sin medida por un olvido: si a una hoja que tenía escala le falta en la nueva, primero se le da", () => {
  const sql = leer(LA_529);
  const sinEscala = funcionDe(sql, "material_pasada_sin_escala");
  // Un punto no necesita escala; una hoja que antes tampoco la tenía ya estaba sin medir.
  tiene(sinEscala, "where q.id = p_pasada and mm.tipo <> 'punto'");
  tiene(sinEscala, "and not exists (select 1 from public.material_escalas e where e.revision_id = q.a_revision_id and e.hoja = mm.hoja)");
  tiene(sinEscala, "and exists (select 1 from public.material_escalas e where e.revision_id = q.de_revision_id and e.hoja = mm.hoja)) h;");
  const aplicar = funcionDe(sql, "material_pasada_aplicar");
  assert.match(aplicar, /sin_escala := public\.material_pasada_sin_escala\(pas\.id\);\s+if array_length\(sin_escala, 1\) > 0 then\s+raise exception 'Falta la escala de la hoja % en la rev\. %: dásela antes de aplicar\. Sin ella, lo marcado ahí se quedaría sin medida\.', sin_escala\[1\], r_a\.revision;/);
  const mira = aplicar.indexOf("sin_escala := public.material_pasada_sin_escala(pas.id);");
  assert.ok(mira > 0 && mira < aplicar.indexOf("update public.material_marcas set estado = 'anterior'"), "antes de cambiar nada");
  // La pantalla lo sabe de antemano por la misma función, y lleva a darla con la regla ya en la mano.
  tiene(funcionDe(sql, "material_pasada_comparar"), "'faltan_escalas', to_jsonb(public.material_pasada_sin_escala(pas.id))");
  const pantalla = leer(`${PLANO}VersionNueva.jsx`);
  tiene(pantalla, "{sePuedeCorregir && <Button variant=\"outline\" size=\"sm\" disabled={ocupado} onClick={() => onCorregir?.(faltan[0], true)}>Dar la escala de la hoja {faltan[0]}</Button>}");
  tiene(leer(`${PLANO}PlanoDeMateriales.jsx`), "onCorregir={(n, conLaEscala) => { setHoja(Math.max(1, Number(n) || 1)); setRecien(\"\"); setHerramienta(conLaEscala ? ESCALA : ELEGIR); setCorrigiendo(true); }}");
});

test("en la historia de cada material cuya medida cambió al aplicar queda una línea, con el antes y el después", () => {
  const sql = leer(LA_529);
  const aplicar = funcionDe(sql, "material_pasada_aplicar");
  // Solo si cambió: un material que mide lo mismo no suma ruido a su historia.
  assert.match(aplicar, /if antes\.medido is distinct from ahora\.medido or antes\.medido_unidad is distinct from ahora\.medido_unidad then\s+perform public\.material_anota\(mat, 'medido',\s+jsonb_build_object\('cantidad', antes\.medido, 'unidad', antes\.medido_unidad, 'origen', 'plano'\)::text,\s+jsonb_build_object\('cantidad', ahora\.medido, 'unidad', ahora\.medido_unidad, 'origen', 'plano'\)::text,\s+r_de\.revision \|\| '\|' \|\| r_a\.revision \|\| '\|' \|\| coalesce\(d\.codigo, ''\), firma\.id, firma\.nombre\);/);
  // La lista de lo que se puede anotar es la de la 519, con esa más.
  const lista = (texto, cual) => {
    const hallada = texto.match(/add constraint material_movimientos_que check \(\s+que in \(([^)]*)\)\);/);
    assert.ok(hallada, `la ${cual} dice qué se puede anotar`);
    return [...hallada[1].matchAll(/'([a-z_]+)'/g)].map(x => x[1]);
  };
  assert.deepEqual(lista(sql, "529"), [...lista(leer("../supabase/migrations/519_aprobacion_de_materiales.sql"), "519"), "medido"]);
  // Y se lee como una frase, con las cantidades como las escribe la base.
  const de = '{"origen": "plano", "unidad": "m²", "cantidad": 23.00}', a = '{"origen": "plano", "unidad": "m²", "cantidad": 24.96}';
  const vacio = '{"origen": "plano", "unidad": null, "cantidad": null}';
  assert.equal(movimientoDice({ que: "medido", de, a, detalle: "1|2|RBG-ARQ-101" }), "aplicó la rev. 2 del plano RBG-ARQ-101 (estaba marcado sobre la rev. 1): lo medido pasó de 23,00 m² a 24,96 m²");
  assert.equal(movimientoDice({ que: "medido", de: vacio, a: '{"origen": "plano", "unidad": "m", "cantidad": 18.00}', detalle: "A|B|CASA-ARQ-001" }), "aplicó la rev. B del plano CASA-ARQ-001 (estaba marcado sobre la rev. A): lo medido quedó en 18,00 m");
  assert.equal(movimientoDice({ que: "medido", de: '{"origen": "plano", "unidad": "u", "cantidad": 3}', a: vacio, detalle: "1|2|PL|07" }), "aplicó la rev. 2 del plano PL|07 (estaba marcado sobre la rev. 1): lo medido quedó sin medida (era 3 u)");
});

test("«seguir con la versión anterior» no toca nada, y «descartar» borra solo lo pasado", () => {
  const sql = leer(LA_529);
  const descartar = funcionDe(sql, "material_pasada_descartar");
  tiene(descartar, "delete from public.material_marcas where documento_id = p_documento and estado = 'pasada';");
  // De las escalas, solo las que se copiaron al pasar: la que dio una persona se queda.
  tiene(descartar, "delete from public.material_escalas where revision_id = pas.a_revision_id and copiada_de is not null;");
  // En toda la migración no se borra nada más.
  assert.equal((sql.match(/\bdelete from\b/g) || []).length, 2);
  assert.match(descartar, /update public\.material_pasadas\s+set estado = 'descartada', cerrada_por = firma\.id, cerrada_nombre = firma\.nombre, cerrada_at = now\(\)/);
  tiene(descartar, "if pas.a_revision_id is distinct from p_revision then raise exception 'Lo pasado de este plano ya es otro. Cerrá el plano y volvé a abrirlo.'; end if;");
  // Descartar no cambia lo que vale: no hace falta volver a sumar ningún material.
  noTiene(descartar, "material_cuadrar");
  const pantalla = leer(`${PLANO}VersionNueva.jsx`);
  // «Seguir con la rev. anterior» y «Cerrar» son lo mismo: cerrar. No llaman a la base.
  tiene(pantalla, '<Button variant="outline" size="md" disabled={ocupado} onClick={onCerrar}>Seguir con la rev. {deRev}</Button>');
  tiene(pantalla, '<Button variant="secondary" size="sm" disabled={ocupado} onClick={onCerrar}><X size={13} /> Cerrar</Button>');
  tiene(pantalla, "«Seguir con la rev. {deRev}» no borra nada: lo pasado queda guardado para seguir después.");
  // Descartar se pregunta antes, ahí mismo.
  assert.equal((pantalla.match(/hacer\("descartar"\)/g) || []).length, 1);
  tiene(pantalla, "<b>¿Descartar lo pasado?</b> Se borra lo que se pasó y lo que se corrigió en la rev. {aRev}. Lo marcado sobre la rev. {deRev} queda como está.");
  // Al volver a abrir el plano con algo pasado, se cae de nuevo en el antes y el después.
  const visor = leer(`${PLANO}PlanoDeMateriales.jsx`);
  tiene(visor, "const [corrigiendo, setCorrigiendo] = useState(false);");
  tiene(visor, "const comparando = !!pasada && !corrigiendo;");
});

// ── La pantalla ──

test("la pantalla es el dibujo aprobado: las dos versiones lado a lado, el antes y el después, y dos botones", () => {
  const pantalla = leer(`${PLANO}VersionNueva.jsx`);
  for (const dice of [
    "lo marcado se pasó a la rev. {aRev}, y todavía no cuenta.",
    "La cantidad final sigue saliendo de la rev. {deRev} hasta que alguien aplique la nueva.",
    'bajada="donde está marcado hoy"', 'bajada="la que llegó"',
    "ANTES DE APLICAR", ">MATERIAL<", ">CON LA REV. {deRev}<", ">CON LA REV. {aRev}<", ">CAMBIA<",
    "`Aplicar la rev. ${aRev}`", "Seguir con la rev. {deRev}",
    "El presupuesto no se toca: sigue de referencia.",
    "FOREMAN puso las mismas formas sobre la hoja nueva, con la misma escala donde la hoja mide igual.",
  ]) tiene(pantalla, dice);
  tiene(pantalla, "<Lado titulo={`REV. ${deRev}`}");
  tiene(pantalla, "<Lado titulo={`REV. ${aRev}`}");
  // De un lado lo que vale; del otro, lo pasado. Cada versión con su hoja entera, sin recortar.
  tiene(pantalla, "marcas={deLaHoja(valen)} materiales={materiales} senales={senalesDe}");
  tiene(pantalla, "marcas={deLaHoja(pasadas)} materiales={materiales} senales={senalesA}");
  tiene(pantalla, 'style={{ width: "100%", display: "block" }} />');
  // En el teléfono van una debajo de la otra, y la tabla, una tarjeta por material: cuatro columnas no entran.
  tiene(pantalla, 'style={{ display: "flex", gap: 12, flexDirection: angosto ? "column" : "row" }}');
  tiene(pantalla, "{!!filas.length && angosto && (");
  tiene(pantalla, "{!!filas.length && !angosto && (");
  // Se dice cuando la cantidad final no cambia, y cuando el total incluye otros planos.
  tiene(pantalla, "Su cantidad final es la escrita a mano ({finalDice(material)}): no cambia.");
  tiene(pantalla, "También está marcado en otros planos: va el total del material.");
  // Corregir es abrir la versión nueva: lo ofrece solo a quien puede marcar y la puede ver.
  tiene(pantalla, "const veLaNueva = verAnteriores || mismo(destino?.id, vigente?.id);");
  tiene(pantalla, "const sePuedeCorregir = puede && !anulada && !!destino && veLaNueva;");
  // Quien no ve las versiones anteriores no ve la anterior acá tampoco.
  tiene(pantalla, ": !laVe ? { error: `Tu cargo no ve la rev. ${rev(revision)} en Documentos.` }");
  tiene(pantalla, 'abrir("de", origenRef.current, verAnteriores);');
  // Sin entrar al proyecto se mira, y nada más.
  tiene(pantalla, "Para corregir, aplicar o descartar hay que entrar al proyecto.");
});

test("en el plano: el cartel ofrece pasar, lo pasado se corrige con las herramientas de siempre y se dice que todavía no cuenta", () => {
  const visor = leer(`${PLANO}PlanoDeMateriales.jsx`);
  // El cartel de «llegó una versión nueva» sale mientras nadie lo pasó, también para quien no ve la anterior.
  tiene(visor, "const vieja = versiones.vieja && !pasada;");
  tiene(visor, "{listo && vieja && (");
  tiene(visor, "<b>Este plano ya tiene la rev. {vigente?.revision}.</b> Lo marcado está sobre la rev. {revision?.revision}, y la cantidad sigue saliendo de ahí: nada cambia solo.");
  tiene(visor, "{pasando ? \"Pasando…\" : `Pasar lo marcado a la rev. ${vigente?.revision}`}");
  // Lo ofrece solo a quien puede marcar.
  assert.match(visor, /\{puede && \(\s+<Button size="sm" className="pasar-a-la-nueva" disabled=\{pasando\} onClick=\{pasar\}>/);
  // Con algo pasado, primero el antes y el después; y esa pantalla se trae recién ahí.
  tiene(visor, 'const VersionNueva = lazy(() => import("./VersionNueva"));');
  assert.doesNotMatch(visor, /^import VersionNueva/m);
  tiene(visor, "if (comparando) return undefined;");
  assert.match(visor, /if \(comparando\) \{\s+return \(\s+<Suspense /);
  // Corrigiendo: se dice qué se está viendo y cómo volver.
  tiene(visor, "<b>Esto es lo pasado a la rev. {revision?.revision}: todavía no cuenta.</b>");
  tiene(visor, '<Button size="sm" className="ver-antes-y-despues" onClick={verAntesYDespues}>Ver antes y después</Button>');
  tiene(visor, "sinContar={!!pasada}");
  // Al terminar queda dicho qué pasó.
  tiene(visor, "<b>Listo: se aplicó la rev. {revision?.revision}.</b> La cantidad ahora sale de ahí; lo marcado sobre la versión anterior quedó guardado.");
  tiene(visor, "<b>Se descartó lo pasado.</b> Lo marcado sigue sobre la rev. {revision?.revision}, como estaba.");
  // En la lista de lo marcado no se suma lo pasado con lo que vale.
  const lista = leer(`${PLANO}LoMarcado.jsx`);
  tiene(lista, '{sinContar ? "LO PASADO A ESTA HOJA" : "LO MARCADO EN ESTA HOJA"}');
  tiene(lista, "const enTodas = !sinContar && material.medido != null && Number(material.medido) !== g.total;");
  tiene(lista, "Hoy el material cuenta <b style={{ color: colors.inkSoft }}>{medidaDice(material.medido, material.medido_unidad)}</b>: lo de esta versión, todavía no.");
  // Y al elegir el plano se ve cuál se está pasando.
  assert.equal(pasandoDice("2"), "pasándose a la rev. 2: falta aplicar");
  const elegir = leer(`${PLANO}DondeVa.jsx`);
  tiene(elegir, '{pasandoA(d) != null && <span className="pasandose"');
  tiene(elegir, "{p.vieja && pasandoA(d) == null && <span className=\"version-vieja\"");
});

// ── La base ──

test("la base: las pasadas nacen protegidas y con su organización; se leen por el cargo y solo se escriben por sus funciones", () => {
  const sql = leer(LA_529);
  assert.match(sql, /create table if not exists public\.material_pasadas \(\s+id\s+bigserial primary key,\s+organizacion_id\s+bigint not null default public\.organizacion_actual\(\) references public\.organizaciones\(id\),/);
  tiene(sql, "alter table public.material_pasadas enable row level security;");
  // Una sola regla, de lectura: la ve quien ve su documento.
  assert.equal((sql.match(/create policy "/g) || []).length, 1);
  assert.match(sql, /create policy "quien ve el plano" on public\.material_pasadas for select to authenticated\s+using \(exists \(select 1 from public\.documentos d where d\.id = documento_id\)\);/);
  assert.doesNotMatch(sql, /for (insert|update|delete|all) to/);
  tiene(sql, "revoke all on public.material_pasadas from public, anon, authenticated;");
  tiene(sql, "grant select on public.material_pasadas to authenticated;");
  assert.doesNotMatch(sql, /grant [^;]*\b(insert|update|delete)\b[^;]* to (authenticated|anon|public)/);
  assert.doesNotMatch(sql, /to anon\b/);
  // Las de adentro no se pueden llamar desde la pantalla.
  for (const f of ["material_documento_de_a_uno", "material_suma", "material_pasada_sin_escala"]) {
    assert.match(sql, new RegExp(`revoke all on function public\\.${f}\\([^)]*\\) from public, anon, authenticated;`), f);
    assert.match(sql, new RegExp(`grant execute on function public\\.${f}\\([^)]*\\) to service_role;`), f);
    assert.doesNotMatch(sql, new RegExp(`grant execute on function public\\.${f}\\([^)]*\\) to authenticated`), f);
  }
  // Las de la pantalla, solo con la sesión iniciada.
  const DE_LA_PANTALLA = ["material_pasar", "material_pasada_comparar", "material_pasada_aplicar", "material_pasada_descartar"];
  for (const f of DE_LA_PANTALLA) {
    assert.match(sql, new RegExp(`revoke all on function public\\.${f}\\([^)]*\\) from public, anon;`), f);
    assert.match(sql, new RegExp(`grant execute on function public\\.${f}\\([^)]*\\) to authenticated, service_role;`), f);
    // Corren con los permisos de la función, con el camino de búsqueda fijo, y comprueban que el cargo vea el plano.
    const cuerpo = funcionDe(sql, f);
    assert.match(cuerpo.slice(0, cuerpo.indexOf("$$")), /security definer set search_path = public/, f);
    tiene(cuerpo, "if public.material_desde_la_app() and not public.cde_ve(d.cargos) then raise exception 'Tu cargo no ve este plano.'; end if;", f);
  }
  // Las que escriben firman con la persona de la sesión, no con lo que diga la pantalla.
  for (const f of ["material_pasar", "material_pasada_aplicar", "material_pasada_descartar"]) tiene(funcionDe(sql, f), "select * into firma from public.material_firma(p_autor_id, p_autor_nombre);", f);
  // Los permisos se dan con la firma exacta de cada función.
  tiene(sql, "grant execute on function public.material_pasar(bigint, bigint, jsonb, bigint, text) to authenticated, service_role;");
  tiene(sql, "grant execute on function public.material_pasada_aplicar(bigint, bigint, bigint, text) to authenticated, service_role;");
  tiene(sql, "grant execute on function public.material_pasada_descartar(bigint, bigint, bigint, text) to authenticated, service_role;");
  tiene(sql, "grant execute on function public.material_pasada_comparar(bigint) to authenticated, service_role;");
});

test("la migración 529 es del CDE, se puede correr más de una vez y no toca lo de otros", () => {
  const sql = leer(LA_529);
  // Nada se borra ni se cambia de lo que ya existe: una tabla nueva, columnas nuevas y funciones.
  assert.doesNotMatch(sql, /drop table|drop column|truncate|drop function/);
  assert.doesNotMatch(sql, /cronograma|liq_|ordenes_cambio|planillas|presupuesto_/);
  assert.equal((sql.match(/create table (?!if not exists)/g) || []).length, 0);
  assert.equal((sql.match(/add column (?!if not exists)/g) || []).length, 0);
  assert.equal((sql.match(/create (unique )?index (?!if not exists)/g) || []).length, 0);
  assert.equal((sql.match(/create function /g) || []).length, 0, "todas con «create or replace»");
  assert.equal((sql.match(/create policy "/g) || []).length, (sql.match(/drop policy if exists "/g) || []).length, "cada regla se quita antes de volver a crearla");
  assert.equal((sql.match(/add constraint /g) || []).length, (sql.match(/drop constraint if exists /g) || []).length);
  // A lo que ya existía le agrega tres columnas: dos a las marcas (todo lo marcado queda en «vale») y una a las escalas.
  assert.deepEqual(agregadasA(sql, "material_marcas"), ["estado", "copia_de"]);
  assert.deepEqual(agregadasA(sql, "material_escalas"), ["copiada_de"]);
  assert.deepEqual([...sql.matchAll(/alter table public\.(\w+) add column/g)].map(x => x[1]), ["material_marcas", "material_marcas", "material_escalas"]);
  // De `materiales` no cambia ninguna columna, y el presupuesto no aparece.
  assert.doesNotMatch(sql, /alter table public\.materiales\b/);
  // Las funciones de la 528 que vuelve a definir conservan sus parámetros, lo que devuelven y sus permisos:
  // lo que ya las llama —la pantalla y las otras funciones— sigue andando igual.
  const la528 = leer(LA_528);
  for (const f of ["material_cuadrar", "material_plano", "material_escala_poner", "material_marcar", "material_marca_tomar", "material_marcas_viejas"]) {
    assert.equal(cabeceraDe(sql, f, "529"), cabeceraDe(la528, f, "528"), f);
  }
  // Es la que sigue a la 528: no hay otra 529, ni una migración del CDE por debajo de la 500.
  assert.match(LA_529, /\/529_[a-z_]+\.sql$/);
});

test("la pantalla le manda a cada función de la 529 los parámetros que la función tiene, con su nombre", () => {
  const sql = leer(LA_529);
  const datos = leer(`${PLANO}datosDelPlano.js`);
  const FIRMA = ["p_autor_id", "p_autor_nombre"];
  const llamadas = {
    material_pasar: ["p_documento", "p_revision", "p_hojas"],
    material_pasada_aplicar: ["p_documento", "p_revision"],
    material_pasada_descartar: ["p_documento", "p_revision"],
  };
  for (const [funcion, manda] of Object.entries(llamadas)) {
    const desde = datos.indexOf(`llamar("${funcion}", {`);
    assert.ok(desde >= 0, `la pantalla llama a ${funcion}`);
    const cuerpo = datos.slice(desde, datos.indexOf("});", desde));
    assert.deepEqual([...new Set([...cuerpo.matchAll(/\b(p_[a-z0-9_]+):/g)].map(x => x[1]))], manda, `${funcion}: lo que manda la pantalla`);
    assert.match(cuerpo, /\.\.\.firma\(quien\)/, `${funcion}: va firmada`);
    assert.deepEqual(parametrosDe(sql, funcion), [...manda, ...FIRMA], `${funcion}: lo que espera la base`);
  }
  // La que solo lee no se firma.
  tiene(datos, 'const r = await llamar("material_pasada_comparar", { p_documento: documentoId });');
  assert.deepEqual(parametrosDe(sql, "material_pasada_comparar"), ["p_documento"]);
  // Se aplica o se descarta lo que la persona tiene a la vista: la versión a la que se pasó.
  const pantalla = leer(`${PLANO}VersionNueva.jsx`);
  tiene(pantalla, "? await aplicarLoPasado({ documentoId: documento.id, revisionId: destino?.id ?? pasada?.a_revision_id }, quien)");
  tiene(pantalla, ": await descartarLoPasado({ documentoId: documento.id, revisionId: destino?.id ?? pasada?.a_revision_id }, quien);");
  // Todo cambio sigue pasando por un solo lugar, y de las tablas solo se lee.
  assert.equal((datos.match(/supabase\.rpc\(/g) || []).length, 2, "`llamar` y la lectura de las versiones viejas");
  assert.doesNotMatch(datos, /\.(insert|update|upsert|delete)\(/);
  assert.equal((datos.match(/supabase\.from\("material_pasadas"\)\.select\(/g) || []).length, (datos.match(/supabase\.from\("material_pasadas"\)/g) || []).length);
});

test("lo que la pantalla pide de cada tabla existe en la base, con ese nombre", () => {
  const la528 = leer(LA_528), sql = leer(LA_529);
  const datos = leer(`${PLANO}datosDelPlano.js`);
  const pedidas = nombre => {
    const hallada = datos.match(new RegExp(`const ${nombre} = "([a-z_0-9,]+)";`));
    assert.ok(hallada, nombre);
    return hallada[1].split(",");
  };
  const hay = {
    material_marcas: [...columnasDe(la528, "material_marcas"), ...agregadasA(sql, "material_marcas")],
    material_escalas: [...columnasDe(la528, "material_escalas"), ...agregadasA(sql, "material_escalas")],
    material_pasadas: columnasDe(sql, "material_pasadas"),
  };
  assert.ok(hay.material_marcas.length >= 16 && hay.material_escalas.length >= 14 && hay.material_pasadas.length === 12, JSON.stringify(hay));
  for (const [tabla, nombre] of [["material_marcas", "MARCA"], ["material_escalas", "ESCALA"], ["material_pasadas", "PASADA"]]) {
    for (const columna of pedidas(nombre)) assert.ok(hay[tabla].includes(columna), `${tabla}.${columna}`);
  }
  // Y lo que usan las reglas de cada marca y de cada escala está entre lo pedido.
  for (const columna of ["estado", "copia_de", "revision_id", "hoja", "descuenta_de", "tipo", "puntos", "alto"]) assert.ok(pedidas("MARCA").includes(columna), columna);
  for (const columna of ["revision_id", "hoja", "copiada_de"]) assert.ok(pedidas("ESCALA").includes(columna), columna);
  for (const columna of ["de_revision_id", "a_revision_id", "pasada_nombre", "pasada_at"]) assert.ok(pedidas("PASADA").includes(columna), columna);
});

// ── El armado ──

test("las reglas de la versión nueva no saben de pantallas ni de la base, y nada de esto se le agrega a Observaciones", () => {
  const reglas = leer(`${PLANO}versiones.js`);
  // Un solo import: las cuentas de siempre. Así se pueden probar solas.
  assert.deepEqual(reglas.match(/^import .*$/gm), ['import { medidaDice, r2 } from "./medicion.js";']);
  for (const archivo of ["versiones.js", "VersionNueva.jsx"]) assert.doesNotMatch(leer(`${PLANO}${archivo}`), /supabase/, archivo);
  // La lista de materiales no trae de entrada ni el lector de PDF ni estas pantallas.
  const lista = leer("../src/modules/materiales/ModuloMateriales.jsx");
  assert.doesNotMatch(lista, /^import .*plano\/(VersionNueva|versiones)/m);
  // Ningún archivo pasa las 1.500 líneas; el visor de Observaciones, que ya era grande, no creció.
  for (const archivo of ["VersionNueva.jsx", "versiones.js", "PlanoDeMateriales.jsx", "datosDelPlano.js", "CapaDeMateriales.jsx", "LoMarcado.jsx", "DondeVa.jsx"]) {
    assert.ok(leer(`${PLANO}${archivo}`).split("\n").length < 1500, archivo);
  }
  assert.ok(leer("../src/modules/observaciones/planos/VisorDePlano.jsx").split("\n").length <= 1294);
  // Observaciones no sabe nada de Materiales; a su dibujo del plano solo se le agregó medir el papel y dibujar más chico.
  const dibujo = leer("../src/modules/observaciones/planos/dibujoDePlano.js");
  assert.doesNotMatch(dibujo, /from "[^"]*materiales/);
  tiene(dibujo, "async hoja(n, ancho = ANCHO_DEL_PLANO) {");
  // Sin pedir un ancho, la hoja se dibuja como siempre: Observaciones no cambia.
  tiene(dibujo, "escalaPara(papel.width, Math.max(200, Math.min(ANCHO_DEL_PLANO, Number(ancho) || ANCHO_DEL_PLANO)))");
  tiene(leer(`${PLANO}VersionNueva.jsx`), "const d = await plano.hoja(hoja, ANCHO_LADO_A_LADO);");
});
