// El punch list: LA CATEGORÍA de cada punto (CDE, migración 524).
//
// Hernán, 23/12/2026, mientras se hacía la ficha sencilla: «Tal vez categorías
// escritas y guardadas. Baños, accesorios, acabados, pinturas, etc».
//
// Cada punto puede tener UNA categoría. Se escribe una vez y queda guardada en
// la lista de la oficina, para elegirla de un toque en los demás puntos y en
// los demás proyectos. Se elige en la ficha; se ve en la matriz y en el PDF; y
// arriba de la lista se elige cuál mirar.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  SIN_524, LARGO_DE_UNA_CATEGORIA, SIN_CATEGORIA, claveDeCategoria, mismaCategoria, categoriaDe, porQueNoEsCategoria,
  comoQuedaLaCategoria, categoriasParaElegir, categoriasDeLaLista, esDeLaCategoria, categoriaDice,
} from "../src/modules/observaciones/entrega/categorias.js";
import { filasDeLaLista, celdasDeLaFila, COLUMNAS_DE_LA_MATRIZ } from "../src/modules/observaciones/entrega/filasDeEntrega.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const ENTREGA = "../src/modules/observaciones/entrega/";
const migracion = leer("../supabase/migrations/524_punch_list_categorias.sql");
const reglas = leer(`${ENTREGA}categorias.js`);
const datos = leer(`${ENTREGA}datosDeCategorias.js`);
const casillero = leer(`${ENTREGA}ElegirCategoria.jsx`);
const ficha = leer(`${ENTREGA}FichaDelPunto.jsx`);
const matriz = leer(`${ENTREGA}TablaParaCompletar.jsx`);
const casilleros = leer(`${ENTREGA}Casilleros.jsx`);
const modulo = leer("../src/modules/observaciones/ModuloObservaciones.jsx");
const trozo = (fuente, desde, hasta) => fuente.slice(fuente.indexOf(desde), fuente.indexOf(hasta, fuente.indexOf(desde)));

const GUARDADAS = ["Acabados", "Accesorios", "Baños", "Pinturas"];

// ── Las reglas ──

test("«Baños», «baños» y «BANOS.» son la misma categoría: se compara sin mayúsculas, sin tildes y sin signos", () => {
  assert.equal(claveDeCategoria("  Baños "), "banos");
  assert.equal(claveDeCategoria("BANOS."), "banos");
  assert.equal(claveDeCategoria("Carpintería  de   obra"), "carpinteriadeobra");
  assert.equal(claveDeCategoria("***"), "");
  assert.equal(mismaCategoria("Baños", "baños"), true);
  assert.equal(mismaCategoria("Baños", "BANOS."), true);
  assert.equal(mismaCategoria("Baños", "Baño"), false);
  // Una vacía no es igual a nada, ni a otra vacía.
  assert.equal(mismaCategoria("", ""), false);
  assert.equal(mismaCategoria(null, undefined), false);
  // LA BASE COMPARA IGUAL: mismas letras con tilde, y fuera todo lo que no es letra ni número.
  const enLaBase = trozo(migracion, "create or replace function public.entrega_categoria_clave", "$$;\n");
  assert.match(enLaBase, /translate\(lower\(coalesce\(p_texto, ''\)\),/);
  const [, desde, hasta] = enLaBase.match(/'([^']+)',\s+'([a-z]+)'\),\s+'\[\^a-z0-9\]\+', '', 'g'\)/);
  assert.equal([...desde].length, [...hasta].length, "cada letra con tilde tiene su letra sin tilde");
  [...desde].forEach((letra, i) => assert.equal(claveDeCategoria(letra), hasta[i], `«${letra}» se compara como «${hasta[i]}» también acá`));
  for (const letra of "áéíóúüñÁÉÍÓÚÜÑ") assert.ok(desde.includes(letra), `la base sabe qué hacer con «${letra}»`);
});

test("ESCRITA Y GUARDADA: la que ya está en la lista vale como se escribió la primera vez; una nueva va con la primera letra en mayúscula", () => {
  assert.equal(comoQuedaLaCategoria("baños", GUARDADAS), "Baños");
  assert.equal(comoQuedaLaCategoria("  PINTURAS ", GUARDADAS), "Pinturas");
  assert.equal(comoQuedaLaCategoria("carpintería  de obra", GUARDADAS), "Carpintería de obra");
  // Solo la primera letra: lo demás queda como se escribió.
  assert.equal(comoQuedaLaCategoria("PVC", GUARDADAS), "PVC");
  assert.equal(comoQuedaLaCategoria("áreas verdes", []), "Áreas verdes");
  assert.equal(comoQuedaLaCategoria("", GUARDADAS), "");
  // Lo que no se puede guardar se dice antes de mandarlo. Vacía sí: es sacarle la categoría al punto.
  assert.equal(porQueNoEsCategoria(""), "");
  assert.equal(porQueNoEsCategoria("Baños"), "");
  assert.match(porQueNoEsCategoria("***"), /no se entiende/);
  assert.equal(LARGO_DE_UNA_CATEGORIA, 30);
  assert.equal(porQueNoEsCategoria("x".repeat(30)), "");
  assert.match(porQueNoEsCategoria("x".repeat(31)), /demasiado larga \(30 letras como mucho\)/);
  // La base dice lo mismo, con las mismas palabras.
  assert.match(migracion, /raise exception 'Esa categoría no se entiende: escribila con letras\.'/);
  assert.match(migracion, /if length\(coalesce\(texto, ''\)\) > 30 then raise exception 'La categoría es demasiado larga \(30 letras como mucho\)\.'/);
});

test("Lo que se ofrece para elegir en un punto: las guardadas, por orden alfabético; y la del punto, aunque la hayan sacado de la lista", () => {
  assert.deepEqual(categoriasParaElegir(["Pinturas", "Baños", "Acabados", "Accesorios"]), ["Acabados", "Accesorios", "Baños", "Pinturas"]);
  // Las tildes no cambian el orden, y una repetida va una sola vez.
  assert.deepEqual(categoriasParaElegir(["Vidrios", "Áreas verdes", "baños", "Baños"]), ["Áreas verdes", "baños", "Vidrios"]);
  assert.deepEqual(categoriasParaElegir(GUARDADAS, "Carpintería"), ["Acabados", "Accesorios", "Baños", "Carpintería", "Pinturas"]);
  assert.deepEqual(categoriasParaElegir(GUARDADAS, "baños"), GUARDADAS);
  assert.deepEqual(categoriasParaElegir([], ""), []);
  assert.equal(categoriaDe({ categoria: "  Baños " }), "Baños");
  for (const nada of [null, undefined, {}, { categoria: null }]) assert.equal(categoriaDe(nada), "");
});

test("Arriba de la lista se elige qué categoría mirar: las que hay, con cuántos puntos, y al final los que no tienen ninguna", () => {
  const observaciones = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }];
  const puntos = { 1: { categoria: "Pinturas" }, 2: { categoria: "Baños" }, 3: { categoria: "Baños" }, 5: { categoria: null } };
  const hay = categoriasDeLaLista(observaciones, puntos);
  assert.deepEqual(hay, [{ categoria: "Baños", puntos: 2 }, { categoria: "Pinturas", puntos: 1 }, { categoria: SIN_CATEGORIA, puntos: 2 }]);
  assert.deepEqual(hay.map(x => categoriaDice(x.categoria)), ["Baños", "Pinturas", "Sin categoría"]);
  // Si todos tienen, no se ofrece «Sin categoría». Y si ninguno tiene, no hay nada que elegir: el renglón no aparece.
  assert.deepEqual(categoriasDeLaLista([{ id: 1 }], puntos), [{ categoria: "Pinturas", puntos: 1 }]);
  assert.deepEqual(categoriasDeLaLista(observaciones, {}), []);
  assert.deepEqual(categoriasDeLaLista([], puntos), []);
  // Qué se ve con cada una.
  assert.equal(esDeLaCategoria(puntos[2], "Baños"), true);
  assert.equal(esDeLaCategoria(puntos[1], "Baños"), false);
  assert.equal(esDeLaCategoria(undefined, "Baños"), false);
  assert.equal(esDeLaCategoria(undefined, SIN_CATEGORIA), true);
  assert.equal(esDeLaCategoria(puntos[5], SIN_CATEGORIA), true);
  assert.equal(esDeLaCategoria(puntos[2], SIN_CATEGORIA), false);
  // Sin elegir ninguna, se ven todos.
  for (const p of [puntos[1], puntos[5], undefined]) assert.equal(esDeLaCategoria(p, null), true);
  // «Sin categoría» no se puede guardar como nombre: en el filtro habría dos iguales.
  for (const asi of ["Sin categoría", "sin categoria", " SIN  CATEGORÍA. "]) assert.match(porQueNoEsCategoria(asi), /^«Sin categoría» no es una categoría\. Para sacársela a un punto, tocá la que tiene puesta\.$/);
  assert.equal(porQueNoEsCategoria("Sin terminar"), "");
  assert.notEqual(SIN_CATEGORIA, "Sin categoría");
});

// ── La base (migración 524) ──

test("LA LISTA GUARDADA es de cada oficina y nace con las cuatro que él nombró; en el punto se guarda el nombre", () => {
  assert.match(migracion, /create table if not exists public\.entrega_categorias \(\s+id\s+bigserial primary key,\s+organizacion_id bigint not null default public\.organizacion_actual\(\) references public\.organizaciones\(id\),/);
  assert.match(migracion, /unique \(organizacion_id, clave\)/);
  assert.match(migracion, /from \(values \('Baños'\), \('Accesorios'\), \('Acabados'\), \('Pinturas'\)\) as v\(nombre\)/);
  // Solo si la oficina no tiene ninguna: al volver a correrla no vuelve la que se haya sacado.
  assert.match(migracion, /where not exists \(select 1 from public\.entrega_categorias c where c\.organizacion_id = public\.organizacion_actual\(\)\);/);
  assert.match(migracion, /alter table public\.entrega_puntos add column if not exists categoria text;/);
  assert.match(migracion, /check \(categoria is null or \(categoria = btrim\(categoria\) and length\(categoria\) between 1 and 30\)\);/);
  // Leer, el equipo. Escribir, nadie desde la app: todo pasa por las funciones, que firman con la persona de la sesión.
  assert.match(migracion, /alter table public\.entrega_categorias enable row level security;/);
  assert.match(migracion, /create policy "equipo foreman lee" on public\.entrega_categorias for select to authenticated using \(true\);/);
  assert.match(migracion, /revoke all on public\.entrega_categorias from public, anon, authenticated;\s+grant select on public\.entrega_categorias to authenticated;/);
  for (const f of ["entrega_categoria(bigint, text, bigint, text)", "entrega_categoria_quitar(text, bigint, text)"]) {
    assert.ok(migracion.includes(`revoke all on function public.${f} from public, anon;`), f);
    assert.ok(migracion.includes(`grant execute on function public.${f} to authenticated, service_role;`), f);
  }
  assert.equal((migracion.match(/select \* into firma from public\.entrega_firma\(p_autor_id, p_autor_nombre\);/g) || []).length, 3);
});

test("Ponerle la categoría a un punto: una nueva queda guardada, la que ya estaba vale como está guardada, y vacía se la saca", () => {
  const poner = trozo(migracion, "create or replace function public.entrega_categoria(p_observacion", "\n$$;");
  // Solo en los puntos de un punch list.
  assert.match(poner, /where o\.id = p_observacion and r\.tipo = 'entrega'\) then\s+raise exception 'La categoría es de los puntos de un punch list\.';/);
  // Sin espacios de más.
  assert.match(poner, /texto\s+text := public\.entrega_texto\(p_categoria\);/);
  // Nueva: entra a la lista. Ya estaba: no se repite, y al punto va como está guardada.
  assert.match(poner, /insert into public\.entrega_categorias \(organizacion_id, nombre, clave, creada_por, creada_nombre\)\s+values \(oficina, texto, la_clave, firma\.id, firma\.nombre\)\s+on conflict \(organizacion_id, clave\) do nothing;/);
  assert.match(poner, /select c\.nombre into guardada from public\.entrega_categorias c where c\.organizacion_id = oficina and c\.clave = la_clave;\s+texto := coalesce\(guardada, texto\);/);
  // Queda quién la puso y cuándo; si no cambió, no se vuelve a firmar.
  assert.match(poner, /where public\.entrega_puntos\.categoria is distinct from excluded\.categoria;/);
  // Sacar una categoría que nunca se puso no deja nada anotado.
  assert.match(poner, /if texto is null and not exists \(select 1 from public\.entrega_puntos x where x\.observacion_id = p_observacion\) then\s+return null;/);

  // SACAR UNA DE LA LISTA no toca los puntos: deja de ofrecerse, nada más.
  const quitar = trozo(migracion, "create or replace function public.entrega_categoria_quitar", "\n$$;");
  assert.match(quitar, /delete from public\.entrega_categorias c where c\.organizacion_id = public\.organizacion_actual\(\) and c\.clave = la_clave;/);
  assert.doesNotMatch(quitar, /entrega_puntos/);
});

test("Lo que queda anotado de una lista borrada lleva también la categoría: la función es la de la 523, con ese solo cambio", () => {
  const laDe = (sql) => trozo(sql, "create or replace function public.entrega_lista_borrar(", "\n$$;");
  const antes = laDe(leer("../supabase/migrations/523_punch_list_realizacion.sql")), ahora = laDe(migracion);
  assert.notEqual(antes, ahora);
  assert.equal(ahora.replace("p.acuerdo, p.categoria, p.hora_ingreso", "p.acuerdo, p.hora_ingreso"), antes);
  // Ninguna otra función de las anteriores se vuelve a definir.
  const definidas = [...migracion.matchAll(/create or replace function public\.([a-z_]+)\(/g)].map(m => m[1]);
  assert.deepEqual(definidas, ["entrega_categoria_clave", "entrega_categoria", "entrega_categoria_quitar", "entrega_lista_borrar"]);
  // Se puede correr más de una vez.
  assert.doesNotMatch(migracion, /create table public\.|add column categoria|create policy (?!"equipo foreman lee")/);
  assert.match(migracion, /drop policy if exists "equipo foreman lee" on public\.entrega_categorias;/);
});

// ── La pantalla ──

test("EN LA FICHA, la categoría se elige de un toque, debajo de lo solicitado; otro toque en la que está puesta se la saca", () => {
  assert.match(ficha, /\{existe && <ElegirCategoria valor=\{categoriaDe\(punto\)\} puede=\{completa\} corrige=\{editable\} quien=\{quien\} onElegir=\{nombre => guardar\.categoria\(o, nombre\)\} \/>\}/);
  // Va en «lo solicitado», que es lo que está vivo en un punto recién creado; y recién cuando el punto existe.
  assert.ok(ficha.indexOf('className="bloque lo-solicitado"') < ficha.indexOf("<ElegirCategoria ") && ficha.indexOf("<ElegirCategoria ") < ficha.indexOf('className="lo-demas"'));
  assert.match(casillero, /const opciones = categoriasParaElegir\(categorias, valor\);/);
  assert.match(casillero, /<button key=\{c\} type="button" className="categoria" aria-pressed=\{puesta\} disabled=\{guardando\}[^\n]*\s+onClick=\{\(\) => elegir\(puesta \? "" : c\)\} style=\{pastilla\(puesta\)\}>\{c\}<\/button>/);
  // Se guarda por la función de la base, y lo guardado se ve enseguida en la ficha y en la matriz.
  const guardar = trozo(casilleros, "const categoria = async (o, nombre) => {", "const gente = ");
  assert.match(guardar, /const r = await ponerCategoria\(o\.id, nombre, quien\);/);
  assert.match(guardar, /if \(r\.error\) \{ setAviso\(`No se pudo guardar la categoría \$\{de\(o\)\}: \$\{r\.error\}`\); return false; \}/);
  assert.match(guardar, /onPunto\?\.\(r\.punto \|\| \{ \.\.\.\(puntos\[o\.id\] \|\| \{ fuentes: \[\] \}\), observacion_id: o\.id, categoria: null \}\);/);
  assert.match(datos, /supabase\.rpc\("entrega_categoria", \{ p_observacion: observacionId, p_categoria: comoQuedaLaCategoria\(categoria, ultimo\.categorias\), \.\.\.firma\(quien\) \}\)/);
  // Quien no la puede cambiar ve cuál tiene, y nada más.
  assert.match(casillero, /if \(!puede\) \{\s+return valor \? \(/);
});

test("«Otra» abre un renglón para escribir una nueva, que queda guardada para los demás puntos. Se guarda sola: con Enter, al salir y al cerrar", () => {
  assert.match(casillero, /<button type="button" className="otra-categoria" onClick=\{\(\) => \{ setAviso\(""\); setEscribiendo\(true\); \}\} style=\{punteada\}><Plus size=\{11\} \/> Otra<\/button>/);
  assert.match(casillero, /<input className="categoria-nueva" autoFocus value=\{texto\} maxLength=\{LARGO_DE_UNA_CATEGORIA\}[^\n]*onBlur=\{guardarLoEscrito\}/);
  assert.match(casillero, /onKeyDown=\{ev => \{ if \(ev\.key === "Enter"\) \{ ev\.preventDefault\(\); ev\.stopPropagation\(\); guardarLoEscrito\(\); \} \}\}/);
  // Cerrar guarda.
  assert.match(casillero, /return \(\) => \{ e\.montado = false; guardarLoEscrito\(\); \};/);
  // Una sola vez, aunque lleguen Enter y la salida del renglón; y sin nada escrito no guarda nada.
  const guardar = trozo(casillero, "const guardarLoEscrito = useCallback(", "// Cerrar guarda.");
  assert.match(guardar, /e\.texto = "";\s+if \(e\.montado\) \{ setTexto\(""\); setEscribiendo\(false\); \}\s+if \(!t\) return;/);
  // Si no se pudo, lo escrito vuelve al renglón.
  assert.match(guardar, /if \(pudo === false && e\.montado\) \{ setTexto\(t\); setEscribiendo\(true\); \}/);
  // La nueva se ve enseguida en todas las fichas, sin volver a pedir la lista.
  assert.match(datos, /if \(quedo && ultimo\.lista && !ultimo\.sinTabla && !ultimo\.categorias\.some\(c => mismaCategoria\(c, quedo\)\)\) poner\(\[\.\.\.ultimo\.categorias, quedo\]\);/);
  assert.doesNotMatch(casillero, /\brequired\b|>\s*Guardar\s*</);
});

test("«corregir la lista» deja sacar una guardada —una mal escrita—, preguntando antes. Los puntos que la tienen la conservan", () => {
  assert.match(casillero, /\{corrige && \(corrigiendo \|\| categorias\.length > 0\) && !escribiendo && \(\s+<button type="button" className="corregir-la-lista"/);
  assert.match(casillero, /if \(!window\.confirm\(`¿Sacar «\$\{nombre\}» de la lista de categorías\?\\n\\nLos puntos que ya la tienen la conservan\.`\)\) return;/);
  assert.match(casillero, /const r = await quitarDeLasGuardadas\(nombre, quien\);/);
  assert.match(datos, /supabase\.rpc\("entrega_categoria_quitar", \{ p_categoria: String\(categoria \?\? ""\), \.\.\.firma\(quien\) \}\)/);
  // Solo quien edita el proyecto.
  assert.match(ficha, /corrige=\{editable\}/);
});

test("EN LA MATRIZ cada punto muestra su categoría, y arriba de la lista se elige cuál mirar; las cuentas de los estados pasan a ser las de esa", () => {
  assert.match(matriz, /\{categoriaDe\(puntos\[o\.id\]\) && <span className="categoria" title="Categoría"[^>]*>\{categoriaDe\(puntos\[o\.id\]\)\}<\/span>\}/);
  assert.match(modulo, /\? categoriasDeLaLista\(losDe\(observaciones\.filter\(o => o\.recorrida_id === recorridaSel\), responsables, deQuien\), deLosPuntos\.puntos\)/);
  // Vale para la lista donde se eligió; y si esa categoría ya no tiene ningún punto, se vuelven a ver todas.
  assert.match(modulo, /const deCategoria = deCategoriaSel && deCategoriaSel\.lista === recorridaSel && categoriasQueHay\.some\(x => x\.categoria === deCategoriaSel\.categoria\)\s+\? deCategoriaSel\.categoria : null;/);
  assert.match(modulo, /&& esDeLaCategoria\(deLosPuntos\.puntos\[o\.id\], deCategoria\) && tieneEseNombre\(o, busca\.texto\)\s+: verCerradas/);
  assert.match(modulo, /const deEsos = losDe\(deLaEntrega, responsables, deQuien\)\.filter\(o => esDeLaCategoria\(deLosPuntos\.puntos\[o\.id\], deCategoria\)\);/);
  // El renglón aparece cuando algún punto de la lista tiene categoría.
  assert.match(modulo, /\{enPunchList && categoriasQueHay\.length > 0 && \(\s+<div className="categorias-de-la-lista" role="group" aria-label="Qué categoría se mira"/);
  assert.match(modulo, /<button type="button" data-categoria="todas" aria-pressed=\{!deCategoria\} onClick=\{\(\) => setDeCategoriaSel\(null\)\}[^>]*>Todas<\/button>/);
  assert.match(modulo, /onClick=\{\(\) => setDeCategoriaSel\(deCategoria === x\.categoria \? null : \{ lista: recorridaSel, categoria: x\.categoria \}\)\}/);
  // En las tarjetas, la categoría va en el renglón chico de cada punto.
  assert.match(modulo, /\{enPunchList && categoriaDe\(deLosPuntos\.puntos\[o\.id\]\) \? ` · \$\{categoriaDe\(deLosPuntos\.puntos\[o\.id\]\)\}` : ""\}/);
  // Las reglas no traen nada: la pantalla de Observaciones no carga por ellas ni la ficha ni la base de categorías.
  assert.doesNotMatch(reglas, /^import /m);
  assert.doesNotMatch(modulo, /^import [^;]*(datosDeCategorias|ElegirCategoria)/m);
  assert.ok(modulo.split("\n").length < 1500, "ModuloObservaciones.jsx sigue debajo de los 1.500 renglones");
});

test("EN EL PDF, que es una matriz, la categoría va en «Lo solicitado», debajo del lugar. No hay columnas nuevas", () => {
  const observaciones = [
    { id: 1, titulo: "Falta sellar la mesada", ubicacion: "Baño 2", estado: "abierta" },
    { id: 2, titulo: "Pintura manchada", estado: "abierta" },
  ];
  const [conCategoria, sinNada] = filasDeLaLista(observaciones, { puntos: { 1: { categoria: "Baños" } } });
  assert.equal(conCategoria.categoria, "Baños");
  assert.equal(sinNada.categoria, "");
  const columna = COLUMNAS_DE_LA_MATRIZ.indexOf("Lo solicitado");
  assert.equal(celdasDeLaFila(conCategoria)[columna], "Falta sellar la mesada\nDónde: Baño 2\nCategoría: Baños");
  assert.equal(celdasDeLaFila(sinNada)[columna], "Pintura manchada");
  assert.equal(COLUMNAS_DE_LA_MATRIZ.length, 9);
});

test("SIN LA 524 —el FOREMAN de verdad, hasta que se corra ahí— no aparece nada de categorías, y nada se rompe", () => {
  assert.equal(SIN_524, "Falta la migración 524 del CDE en esta base.");
  // La lista no se puede leer: la ficha no dibuja el renglón.
  assert.match(datos, /if \(error\) return \{ categorias: \[\], sinTabla: falta\(error\), lista: true \};/);
  assert.match(casillero, /if \(sinTabla\) return null;/);
  // Y como ningún punto trae categoría, no hay filtro ni etiqueta ni renglón en el PDF.
  assert.deepEqual(categoriasDeLaLista([{ id: 1 }, { id: 2 }], { 1: { acuerdo: "x" } }), []);
  assert.equal(filasDeLaLista([{ id: 1, titulo: "x", estado: "abierta" }], { puntos: { 1: { acuerdo: "x" } } })[0].categoria, "");
  // Los puntos se leen con todas sus columnas: con la 524 corrida, la categoría llega sola.
  assert.match(leer(`${ENTREGA}datosDePuntos.js`), /supabase\.from\("entrega_puntos"\)\.select\("\*"\)/);
});
