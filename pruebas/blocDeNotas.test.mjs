// El bloc de notas: una hoja general y una por proyecto, privadas, que se
// guardan solas y no pierden lo escrito.
//
// Hernán, 3/12/2026: «También quiero un block de notas»; «hay veces que se
// toma notas por proyecto, otras generales».
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GENERAL, MAXIMO, hojaAlAbrir, hojasDelBloc, claveDelBorrador, claveDeLaUltimaHoja, alRecuperarBorrador,
  SEPARADOR_DEL_BORRADOR, horaCorta, estadoEnPalabras } from "../src/lib/blocDeNotas.js";
import { ponerProyectoALaVista, proyectoALaVista } from "../src/lib/proyectoALaVista.js";

const codigoDe = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const PROYECTOS = [{ id: 15, nombre: "Obra de prueba" }, { id: 7, nombre: "Casa de prueba" }, { id: 22, nombre: "Local de prueba" }];

test("SE ABRE EN LA HOJA DEL PROYECTO DONDE LA PERSONA ESTÁ PARADA; si no está en ninguno, en la última que usó", () => {
  assert.equal(hojaAlAbrir({ aLaVista: 15, ultima: 7, proyectos: PROYECTOS }), 15);
  assert.equal(hojaAlAbrir({ aLaVista: null, ultima: 7, proyectos: PROYECTOS }), 7);
  assert.equal(hojaAlAbrir({ aLaVista: null, ultima: GENERAL, proyectos: PROYECTOS }), GENERAL);
  // La primera vez, y sin proyecto a la vista: la general.
  assert.equal(hojaAlAbrir({ proyectos: PROYECTOS }), GENERAL);
  assert.equal(hojaAlAbrir(), GENERAL);
});

test("un proyecto que la persona no ve no abre su hoja: ni el que está a la vista ni el último usado", () => {
  assert.equal(hojaAlAbrir({ aLaVista: 99, ultima: 7, proyectos: PROYECTOS }), 7);
  assert.equal(hojaAlAbrir({ aLaVista: null, ultima: 99, proyectos: PROYECTOS }), GENERAL);
  assert.equal(hojaAlAbrir({ aLaVista: 99, ultima: 98, proyectos: PROYECTOS }), GENERAL);
});

test("LAS HOJAS PARA ELEGIR: primero los proyectos con notas y el de acá; después el resto, por nombre", () => {
  const h = hojasDelBloc({ proyectos: PROYECTOS, conNotas: [22], aLaVista: 15 });
  assert.deepEqual(h.conNotas.map(x => [x.id, x.aca]), [[15, true], [22, false]]);
  assert.deepEqual(h.sinNotas.map(x => x.nombre), ["Casa de prueba"]);
  // Sin notas en ningún proyecto y sin estar en ninguno: todos abajo, por nombre.
  const vacio = hojasDelBloc({ proyectos: PROYECTOS });
  assert.deepEqual(vacio.conNotas, []);
  assert.deepEqual(vacio.sinNotas.map(x => x.nombre), ["Casa de prueba", "Local de prueba", "Obra de prueba"]);
  // Una nota de un proyecto que ya no está en la lista no inventa una hoja.
  assert.deepEqual(hojasDelBloc({ proyectos: PROYECTOS, conNotas: [99] }).conNotas, []);
});

test("lo de cada persona y cada hoja se guarda aparte en el equipo", () => {
  assert.notEqual(claveDelBorrador(1, 15), claveDelBorrador(2, 15));
  assert.notEqual(claveDelBorrador(1, 15), claveDelBorrador(1, GENERAL));
  assert.notEqual(claveDeLaUltimaHoja(1), claveDeLaUltimaHoja(2));
});

test("NUNCA SE PIERDE LO ESCRITO · sin nada a medias, vale lo de la base", () => {
  assert.deepEqual(alRecuperarBorrador({ borrador: null, enLaBase: { texto: "comprar cemento", cuando: "t1" } }), { texto: "comprar cemento", sinGuardar: false });
  assert.deepEqual(alRecuperarBorrador({ borrador: { texto: "comprar cemento", base: "t0" }, enLaBase: { texto: "comprar cemento", cuando: "t1" } }),
    { texto: "comprar cemento", sinGuardar: false });
  assert.deepEqual(alRecuperarBorrador(), { texto: "", sinGuardar: false });
});

test("NUNCA SE PIERDE LO ESCRITO · se cortó la señal y la base no cambió: vuelve lo que se estaba escribiendo", () => {
  const r = alRecuperarBorrador({ borrador: { texto: "comprar cemento y arena", base: "t1" }, enLaBase: { texto: "comprar cemento", cuando: "t1" } });
  assert.deepEqual(r, { texto: "comprar cemento y arena", sinGuardar: true });
  // La hoja todavía no existía en la base y se escribió sin señal.
  assert.deepEqual(alRecuperarBorrador({ borrador: { texto: "primera nota", base: null }, enLaBase: { texto: "", cuando: null } }), { texto: "primera nota", sinGuardar: true });
  // Borrar todo también es algo que se escribió.
  assert.deepEqual(alRecuperarBorrador({ borrador: { texto: "", base: "t1" }, enLaBase: { texto: "algo", cuando: "t1" } }), { texto: "", sinGuardar: true });
});

test("NUNCA SE PIERDE LO ESCRITO · la hoja cambió desde otro equipo: quedan las dos cosas a la vista", () => {
  const r = alRecuperarBorrador({ borrador: { texto: "llamar al proveedor", base: "t1" }, enLaBase: { texto: "medir la losa", cuando: "t2" } });
  assert.equal(r.sinGuardar, true);
  assert.equal(r.texto, `medir la losa\n\n${SEPARADOR_DEL_BORRADOR}\nllamar al proveedor`);
  // Se escribió sin haber podido leer la hoja: tampoco se pisa lo de la base.
  const sinLeer = alRecuperarBorrador({ borrador: { texto: "nota sin señal", base: "?" }, enLaBase: { texto: "lo que había", cuando: "t2" } });
  assert.ok(sinLeer.texto.startsWith("lo que había") && sinLeer.texto.endsWith("nota sin señal") && sinLeer.sinGuardar);
});

test("al juntar no se repite lo que ya está: si una contiene a la otra, queda la más completa", () => {
  assert.deepEqual(alRecuperarBorrador({ borrador: { texto: "medir la losa y el muro", base: "t1" }, enLaBase: { texto: "medir la losa", cuando: "t2" } }),
    { texto: "medir la losa y el muro", sinGuardar: true });
  assert.deepEqual(alRecuperarBorrador({ borrador: { texto: "medir la losa", base: "t1" }, enLaBase: { texto: "medir la losa y el muro", cuando: "t2" } }),
    { texto: "medir la losa y el muro", sinGuardar: false });
  // Sin señal, sobre una hoja que en la base está vacía: lo escrito, sin separador.
  assert.deepEqual(alRecuperarBorrador({ borrador: { texto: "nota sin señal", base: "?" }, enLaBase: { texto: "", cuando: null } }), { texto: "nota sin señal", sinGuardar: true });
  // Un borrador vacío contra una hoja que cambió en otro equipo no borra nada.
  assert.deepEqual(alRecuperarBorrador({ borrador: { texto: "  ", base: "t1" }, enLaBase: { texto: "lo nuevo", cuando: "t2" } }), { texto: "lo nuevo", sinGuardar: false });
});

test("lo juntado no pasa del tope de la hoja", () => {
  const r = alRecuperarBorrador({ borrador: { texto: "b".repeat(MAXIMO), base: "t1" }, enLaBase: { texto: "a".repeat(50), cuando: "t2" } });
  assert.equal(r.texto.length, MAXIMO);
});

test("EL ESTADO AL LADO: guardando, guardado con su hora, o que quedó en el equipo", () => {
  const ahora = new Date(2026, 11, 3, 16, 0);
  assert.deepEqual(estadoEnPalabras({ estado: "abriendo" }), { texto: "Abriendo…", mal: false });
  assert.equal(estadoEnPalabras({ estado: "escribiendo" }).texto, "Guardando…");
  assert.equal(estadoEnPalabras({ estado: "guardando" }).texto, "Guardando…");
  assert.deepEqual(estadoEnPalabras({ estado: "guardado", cuando: new Date(2026, 11, 3, 15, 4), ahora }), { texto: "Guardado · hoy 15:04", mal: false });
  // Una hoja nueva todavía no tiene hora: dice cómo funciona, no una hora inventada.
  assert.equal(estadoEnPalabras({ estado: "guardado", cuando: null, ahora }).texto, "Se guarda sola mientras escribís.");
  const mal = estadoEnPalabras({ estado: "sin-guardar" });
  assert.equal(mal.mal, true);
  assert.match(mal.texto, /quedó en este equipo/);
  assert.equal(horaCorta(new Date(2026, 10, 28, 9, 5), ahora), "28 nov 9:05");
  assert.equal(horaCorta(new Date(2025, 10, 28, 9, 5), ahora), "28 nov 2025 9:05");
  assert.equal(horaCorta(null, ahora), "");
  assert.equal(horaCorta("no es una fecha", ahora), "");
});

test("EL PROYECTO A LA VISTA: cada módulo avisa el suyo y vale el último; al salir, se retira", () => {
  assert.equal(proyectoALaVista(), null);
  ponerProyectoALaVista("compras", 15);
  ponerProyectoALaVista("presupuestos", "7");
  assert.equal(proyectoALaVista(), 7);
  ponerProyectoALaVista("presupuestos", null);
  assert.equal(proyectoALaVista(), 15);
  // Volver a avisar lo pone último.
  ponerProyectoALaVista("obra", 22); ponerProyectoALaVista("compras", 15);
  assert.equal(proyectoALaVista(), 15);
  // Lo que no es un proyecto no cuenta.
  for (const nada of [0, "", "oficina", undefined, -3]) { ponerProyectoALaVista("compras", nada); assert.equal(proyectoALaVista(), 22); }
  ponerProyectoALaVista("obra", null);
  assert.equal(proyectoALaVista(), null);
});

test("LA BASE CUIDA QUE SEAN PRIVADAS: la regla compara al dueño con quien pregunta, para leer y para escribir", () => {
  const sql = codigoDe("../supabase/migrations/210_bloc_de_notas.sql");
  assert.match(sql, /create table if not exists public\.notas_personales/);
  assert.match(sql, /alter table public\.notas_personales enable row level security;/);
  assert.match(sql, /for all to authenticated\s+using \(usuario_id = public\.usuario_foreman\(\)\)\s+with check \(usuario_id = public\.usuario_foreman\(\)\);/);
  // Ninguna regla abierta a todo el equipo, como en las tablas compartidas.
  assert.doesNotMatch(sql, /using \(true\)/);
  // Una fila por persona y por hoja; el tope, el mismo que usa la pantalla.
  assert.match(sql, /primary key \(usuario_id, lead_id\)/);
  assert.match(sql, new RegExp(`char_length\\(texto\\) <= ${MAXIMO}`));
  // No borra ni cambia nada de lo que ya existe.
  assert.doesNotMatch(sql, /\b(drop table|delete from|truncate|update public)\b/i);
});

test("la pantalla pide las columnas por su nombre y guarda una fila por persona y hoja", () => {
  const datos = codigoDe("../src/lib/notasPersonales.js");
  assert.doesNotMatch(datos, /select\(\s*["'`]\*/);
  assert.match(datos, /\.upsert\(\{ usuario_id: usuarioId, lead_id: hoja, texto, updated_at: cuando \}, \{ onConflict: "usuario_id,lead_id" \}\)/);
  assert.equal(GENERAL, 0);
});

test("EL BLOC ESTÁ EN TODA LA APP, al lado de la calculadora, con los proyectos que la persona ve", () => {
  const app = codigoDe("../src/App.jsx");
  assert.equal(app.split("<BlocDeNotas usuario={usuario} proyectos={mios} />").length - 1, 1);
  assert.ok(app.indexOf("<BlocDeNotas") > app.indexOf("<CalculadoraFlotante />"));
  // El aviso del proyecto del tablero va ANTES del return de la pantalla de ingreso, y con lo que ya existe ahí.
  const hook = app.indexOf('useProyectoALaVista("tablero", vistaPedida === "tareas"');
  assert.ok(hook > 0 && hook < app.indexOf("if (!usuario) return <LoginScreen"));
  assert.ok(app.indexOf("const [vistaPedida, setVista]") < hook && app.indexOf("const [filtroP, setFiltroP]") < hook);
});

test("Presupuestos, Compras y Control de obra avisan qué proyecto tienen a la vista", () => {
  assert.match(codigoDe("../src/modules/ModuloPresupuestos.jsx"), /useProyectoALaVista\("presupuestos", presupuestoActivo\?\.lead_id \|\| null\);/);
  assert.match(codigoDe("../src/modules/compras/ModuloCompras.jsx"), /useProyectoALaVista\("compras", \/\^\\d\+\$\/\.test\(String\(proyectoPuesto\)\) \? Number\(proyectoPuesto\) : null\);/);
  assert.match(codigoDe("../src/modules/controlObra/ModuloControlObra.jsx"), /useProyectoALaVista\("obra", vista === "obra" \? obraActiva\?\.lead_id \|\| null : null\);/);
});

test("los dos íconos no se tapan: con la calculadora abierta el bloc se corre; en el iPad y el teléfono se abre arriba", () => {
  const estilos = codigoDe("../src/theme/tokens.css"), calculadora = codigoDe("../src/modules/presupuestos/CalculadoraFlotante.jsx"), bloc = codigoDe("../src/components/BlocDeNotas.jsx");
  assert.match(calculadora, /document\.body\.classList\.toggle\("con-la-calculadora", abierta\);/);
  assert.match(calculadora, /return \(\) => document\.body\.classList\.remove\("con-la-calculadora"\);/);
  assert.match(estilos, /\.bloc-flotante \{ right: 72px;/);
  assert.match(estilos, /\.con-la-calculadora \.bloc-flotante \{ right: 278px; \}/);
  assert.match(estilos, /\.con-barra-de-marcados \.bloc-flotante \{ bottom: calc\(76px/);
  assert.match(estilos, /@media \(pointer: coarse\) \{\s+\.bloc-texto \{ font-size: 16px; \}\s+\.bloc-flotante\.bloc-abierto \{ top: calc\(64px \+ env\(safe-area-inset-top, 0px\)\); bottom: auto !important; \}/);
  assert.match(estilos, /@media print \{ \.bloc-flotante \{ display: none; \} \}/);
  // Abierto queda por encima de la calculadora y de las ventanas; debajo de los visores a pantalla completa.
  const capas = [...bloc.matchAll(/zIndex: (\d+)/g)].map(m => Number(m[1]));
  assert.deepEqual(capas, [310, 330]);
});

test("no hay botón de guardar: se guarda sola, al dejar de escribir, al cerrar y al esconder la pestaña", () => {
  const bloc = codigoDe("../src/components/BlocDeNotas.jsx");
  assert.doesNotMatch(bloc, />\s*Guardar\s*</);
  assert.match(bloc, /const cerrar = \(\) => \{ guardarYa\(\);/);
  assert.match(bloc, /document\.addEventListener\("visibilitychange", alEsconder\);/);
  assert.match(bloc, /window\.addEventListener\("online", alVolverLaSenal\);/);
  // Cada letra queda en el equipo antes de ir a la base.
  assert.match(bloc, /ponerLocal\(claveDelBorrador\(quien, v\.hoja\), \{ texto: t, base: v\.base \}\);/);
  // Y un guardado que falla no se repite para siempre.
  assert.match(bloc, /if \(v\.intentos >= INTENTOS\) return;/);
  assert.match(bloc, /Solo vos las ves/);
});
