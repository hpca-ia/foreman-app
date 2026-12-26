// El punch list: EN ESPERA DE CONFIRMACIÓN (CDE, migración 526).
//
// Hernán, 26/12/2026: «En punch list ponme un botón de estado que sea en espera
// de confirmación».
//
// Es el sexto estado de un punto y el único que se pone A MANO, con su botón en
// la ficha. Por eso se guarda (los otros cinco se leen de lo que el punto ya
// tiene): un sí o un no en lo del punto, con quién lo puso y cuándo. Vale
// mientras el punto está sin terminar; se saca a mano («Ya se confirmó») y la
// base lo saca sola cuando el punto se marca terminado o se cancela.
//
// No dijo qué se confirma ni quién: el estado no lo supone. Lo que se espera se
// escribe, si hace falta, en los comentarios del punto.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import {
  ESTADOS_DEL_PUNTO, ORDEN_DE_LOS_ESTADOS, estadoDelPunto, estaEnEspera, estaPorResolver, esperaElVistoBueno, leFaltaAlPunto,
  queLeFaltaDice, cuantosPorEstado, tantosDice, enElSello,
} from "../src/modules/observaciones/entrega/estadosDelPunto.js";
import * as delServidor from "../api/_estadosDelPunto.js";
import { avanceDe, fraseDelAvance, detalleDelAvance } from "../src/modules/observaciones/entrega/listaDeEntrega.js";
import { filasDeLaLista, losColoresDicen } from "../src/modules/observaciones/entrega/filasDeEntrega.js";
import { sinFotoDice } from "../src/modules/observaciones/entrega/punchListDelCliente.js";
import { estadoParaElExterno } from "../src/modules/observaciones/entrega/responsablesDeEntrega.js";
import { COLOR_DEL_ESTADO, colorDeLaMarca } from "../src/modules/observaciones/planos/marcas.js";
import { enEsperaDe, conLoDelPunchList, conSusAcuerdos } from "../api/_acuerdosDeEntrega.js";
import { listasQueVe } from "../api/_entregaDelExterno.js";
import { estadoEnElCorreo } from "../api/_avisoDeEntrega.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const ENTREGA = "../src/modules/observaciones/entrega/";
const MIGRACIONES = "../supabase/migrations/";
const migracion = leer(`${MIGRACIONES}526_punch_list_espera_de_confirmacion.sql`);
const ficha = leer(`${ENTREGA}FichaDelPunto.jsx`);
const casilleros = leer(`${ENTREGA}Casilleros.jsx`);
const datos = leer(`${ENTREGA}datosDeEstados.js`);
const modulo = leer("../src/modules/observaciones/ModuloObservaciones.jsx");
const trozo = (fuente, desde, hasta) => fuente.slice(fuente.indexOf(desde), fuente.indexOf(hasta, fuente.indexOf(desde)));
const laFuncion = (sql, nombre) => trozo(sql, `create or replace function public.${nombre}(`, "\n$$;");

const EN_ESPERA = { espera_confirmacion: true };
const conFecha = { fecha_limite: "2026-12-28" }, conHora = { hora_ingreso: "08:00:00" };
const TERMINO = "2026-12-20T15:00:00Z", DESPUES = "2026-12-21T10:00:00Z";
const punto = (estado = "abierta", mas = {}) => ({ id: 1, estado, ...mas });

// ── La regla ──

test("EN ESPERA DE CONFIRMACIÓN se pone a mano: un punto sin terminar que alguien puso en espera está en ese estado, tenga o no su fecha y su hora", () => {
  assert.equal(ESTADOS_DEL_PUNTO.confirmar.label, "En espera de confirmación");
  assert.equal(ESTADOS_DEL_PUNTO.confirmar.pista, "Está esperando una confirmación para seguir.");
  assert.equal(estadoDelPunto(punto(), EN_ESPERA), "confirmar");
  assert.equal(estadoDelPunto(punto("en_proceso"), EN_ESPERA), "confirmar", "también el que se devolvió con «No quedó bien»");
  // Con su fecha y su hora estaría «Se está ejecutando»: lo que alguien puso a mano va primero.
  assert.equal(estadoDelPunto(punto("abierta", conFecha), conHora), "ejecutando");
  assert.equal(estadoDelPunto(punto("abierta", conFecha), { ...conHora, ...EN_ESPERA }), "confirmar");
  // Sin el botón, nada cambia: abierta o ejecutándose, como siempre.
  assert.equal(estadoDelPunto(punto(), {}), "abierta");
  assert.equal(estadoDelPunto(punto(), { espera_confirmacion: false }), "abierta");
  // Es un sí o un no de la base: otra cosa no es un sí.
  for (const raro of ["true", "si", 1, "", null, undefined]) assert.equal(estadoDelPunto(punto(), { espera_confirmacion: raro }), "abierta", String(raro));
  assert.deepEqual([estaEnEspera(punto(), EN_ESPERA), estaEnEspera(punto(), {}), estaEnEspera(punto(), null), estaEnEspera(null)], [true, false, false, false]);
  // Al cliente el punto le llega con todo en la misma fila: ahí se lee igual.
  assert.equal(estadoDelPunto({ ...punto(), ...EN_ESPERA }), "confirmar");
  assert.equal(estadoDelPunto({ ...punto(), ...conFecha, ...conHora, ...EN_ESPERA }), "confirmar");
});

test("Terminada, cerrada o cancelada, ya no espera ninguna confirmación, aunque el casillero hubiera quedado puesto", () => {
  assert.equal(estadoDelPunto(punto("resuelta"), EN_ESPERA), "terminada");
  assert.equal(estadoDelPunto(punto("verificada"), EN_ESPERA), "terminada", "le falta el visto bueno del cliente");
  assert.equal(estadoDelPunto(punto("verificada", { resuelta_at: TERMINO, cliente_visto_at: DESPUES, cliente_conforme: true }), EN_ESPERA), "cerrada");
  assert.equal(estadoDelPunto(punto("anulada"), EN_ESPERA), "cancelada");
});

test("Cuenta como POR RESOLVER: falta, no espera el visto bueno, y la cuenta de la lista la suma a lo que falta", () => {
  const o = punto();
  // Las cuentas de lo que falta miran la observación, que sigue sin terminar: no cambian por estar en espera.
  assert.deepEqual([estaPorResolver(o), esperaElVistoBueno(o), leFaltaAlPunto(o)], [true, false, true]);
  const lista = [{ id: 1, estado: "abierta" }, { id: 2, estado: "abierta" }, { id: 3, estado: "abierta", ...conFecha }, { id: 4, estado: "resuelta" }, { id: 5, estado: "anulada" }];
  const puntos = { 2: EN_ESPERA, 3: conHora, 4: EN_ESPERA, 5: EN_ESPERA };
  assert.deepEqual(cuantosPorEstado(lista, puntos), { abierta: 1, confirmar: 1, ejecutando: 1, terminada: 1, cerrada: 0, cancelada: 1 });
  const avance = avanceDe(lista, puntos);
  assert.deepEqual([avance.total, avance.abiertas, avance.porConfirmar, avance.ejecutando, avance.terminadas, avance.faltan, avance.esperan], [4, 1, 1, 1, 1, 3, 1]);
  // «Esperan visto bueno» es otra cosa: lo TERMINADO. Lo que espera una confirmación está entre lo que falta.
  assert.equal(fraseDelAvance(avance), "Faltan 3 de 4 · 1 espera visto bueno");
  assert.equal(detalleDelAvance(avance), "1 abierta · 1 en espera de confirmación · 1 se está ejecutando · 1 terminada · 1 cancelada");
  assert.deepEqual([tantosDice("confirmar", 1), tantosDice("confirmar", 4), tantosDice("confirmar", 0)], ["1 en espera de confirmación", "4 en espera de confirmación", ""]);
  // Con todo lo que falta en espera, igual falta.
  assert.equal(fraseDelAvance(avanceDe([{ id: 1, estado: "abierta" }], { 1: EN_ESPERA })), "Falta 1 de 1");
});

test("Lo que le falta para pasar al estado que sigue es la confirmación, lo lea el equipo, el cliente o quien lo arregla", () => {
  for (const quien of ["equipo", "cliente", "externo"]) assert.equal(queLeFaltaDice(punto(), EN_ESPERA, quien), "Falta la confirmación", quien);
  // No pide la fecha ni la hora: eso es de «Abierta».
  assert.equal(queLeFaltaDice(punto(), {}), "Falta la fecha y la hora");
});

test("Va segundo, entre «Abierta» y «Se está ejecutando», y es morado: en el sello, en el número del PDF y en el pin de las hojas de plano del PDF", () => {
  assert.equal(ORDEN_DE_LOS_ESTADOS.indexOf("confirmar"), 1);
  assert.deepEqual(ORDEN_DE_LOS_ESTADOS.slice(0, 3), ["abierta", "confirmar", "ejecutando"]);
  assert.equal(ESTADOS_DEL_PUNTO.confirmar.tinta, "#7E22CE");
  assert.equal(COLOR_DEL_ESTADO[ESTADOS_DEL_PUNTO.confirmar.como], "#7E22CE");
  // En la matriz del PDF, el número lleva ese color y al pie se dice cuál es.
  const filas = filasDeLaLista([{ id: 1, estado: "abierta", titulo: "Cambiar la grifería" }, { id: 2, estado: "abierta", titulo: "Pintar el zócalo" }], { puntos: { 1: EN_ESPERA } });
  assert.deepEqual(filas.map(f => [f.estado, f.cualEstado, f.color, f.leFalta]), [
    ["En espera de confirmación", "confirmar", "#7E22CE", "Falta la confirmación"],
    ["Abierta", "abierta", COLOR_DEL_ESTADO.abierta, "Falta la fecha y la hora"],
  ]);
  assert.equal(losColoresDicen(filas), "El número lleva el color de su estado: rojo, abierta; morado, en espera de confirmación.");
  // En las hojas de plano del PDF el pin se pinta con `como`: morado, no el gris de lo que no se conoce.
  assert.equal(colorDeLaMarca({ tipo: "pin", observacion: { estado: ESTADOS_DEL_PUNTO.confirmar.como } }), "#7E22CE");
  // No es un estado de las observaciones: los recorridos internos y con el cliente siguen con los suyos.
  assert.doesNotMatch(leer("../src/modules/observaciones/observaciones.js"), /en_espera|espera_confirmacion|confirmar:/);
});

// ── La pantalla ──

test("EL BOTÓN está en la ficha, en «Estado», entre «Terminada» y «No se hace: cancelarla»; puesta en espera, en su lugar dice «Ya se confirmó»", () => {
  const botones = trozo(ficha, "{/* Sin terminar: se marca terminada, se pone en espera de confirmación", "{cancelando !== null && (");
  // Lo ve quien puede marcarla terminada: quien edita el proyecto o quien la tiene a cargo. Y solo en un punto sin terminar.
  assert.match(botones, /\{existe && !estaTerminado\(o\) && estado !== "cancelada" && cancelando === null && \(editable \|\| esMia\) && \(/);
  assert.match(botones, /\{estado === "confirmar"\s+\? <Button variant="secondary" size="sm" disabled=\{ocupado \|\| esperando\} onClick=\{\(\) => ponerEnEspera\(false\)\}><Check size=\{12\} \/> Ya se confirmó<\/Button>\s+: <Button variant="secondary" size="sm" disabled=\{ocupado \|\| esperando\} onClick=\{\(\) => ponerEnEspera\(true\)\}><Hourglass size=\{12\} \/> En espera de confirmación<\/Button>\}/);
  assert.ok(botones.indexOf("<Check size={12} /> Terminada") < botones.indexOf("En espera de confirmación</Button>"));
  assert.ok(botones.indexOf("En espera de confirmación</Button>") < botones.indexOf("No se hace: cancelarla"));
  // Un toque y se guarda; mientras se guarda, el botón no admite otro.
  assert.match(ficha, /const ponerEnEspera = async pone => \{ setEsperando\(true\); try \{ await guardar\.espera\(o, pone\); \} finally \{ setEsperando\(false\); \} \};/);
  // Debajo del sello: desde cuándo espera y quién la puso; y cómo se sale, a quien puede sacarla.
  assert.match(ficha, /punto\?\.espera_confirmacion_at \? `En espera desde el \$\{elDia\(punto\.espera_confirmacion_at\)\}` : "",\s+punto\?\.espera_confirmacion_nombre \? `la puso \$\{punto\.espera_confirmacion_nombre\}` : "",/);
  assert.match(ficha, /\{enEsperaDesde \? `\$\{enEsperaDesde\}\. ` : ""\}\{editable \|\| esMia \? "Cuando llegue la confirmación, tocá «Ya se confirmó»\." : ""\}/);
  // El sello es el de siempre: el estado se lee de las reglas, también en la matriz, las tarjetas y los filtros de arriba.
  assert.match(casilleros, /const cual = estadoDelPunto\(observacion, punto \|\| \{\}\);\s+const e = ESTADOS_DEL_PUNTO\[cual\];/);
  assert.match(modulo, /\.\.\.ORDEN_DE_LOS_ESTADOS\.map\(e => \(\{ id: e, dice: ESTADOS_DEL_PUNTO\[e\]\.label, n: cuantos\[e\]/);
});

test("Se guarda por la función de la base, que firma con la persona de la sesión; y lo guardado se ve enseguida", () => {
  assert.match(datos, /supabase\.rpc\("entrega_espera_confirmacion", \{\s+p_observacion: observacionId, p_espera: !!espera, p_autor_id: quien\?\.id \?\? null, p_autor_nombre: quien\?\.name \|\| null,\s+\}\);/);
  // Si la 526 no está en esa base, se dice eso y no un error de la base.
  assert.match(datos, /export const SIN_526 = "Falta la migración 526 del CDE en esta base\.";/);
  assert.match(datos, /if \(error\) return \{ error: noEsta\(error\) \? SIN_526 : error\.message \|\| "No se pudo guardar\. Probá de nuevo\." \};/);
  // La base devuelve una fila vacía cuando no había nada que sacar: eso no es un punto.
  assert.match(datos, /return \{ punto: data\?\.observacion_id != null \? data : null \};/);
  assert.match(casilleros, /import \{ ponerEnEspera \} from "\.\/datosDeEstados";/);
  const espera = trozo(casilleros, "const espera = async (o, pone) => {", "return { aviso,");
  assert.match(espera, /const r = await ponerEnEspera\(o\.id, pone, quien\);/);
  assert.match(espera, /if \(r\.error\) \{ setAviso\(`No se pudo \$\{pone \? "poner en espera de confirmación el punto" : "sacar de la espera el punto"\} \$\{numeros\[o\.id\] \?\? ""\}: \$\{r\.error\}`\); return false; \}/);
  assert.match(espera, /onPunto\?\.\(r\.punto \|\| \{ \.\.\.\(puntos\[o\.id\] \|\| \{ fuentes: \[\] \}\), observacion_id: o\.id, espera_confirmacion: false \}\);/);
  assert.match(casilleros, /return \{ aviso, setAviso, comentario, horario, realizado, categoria, espera, enLaObservacion, gente \};/);
});

test("Lo que quedó en pantalla no sigue diciendo que espera: cuando cambia el estado de una observación, lo del punto se vuelve a leer", () => {
  // Al terminarla o cancelarla, la base saca la espera. Si la pantalla se quedara con lo que tenía, al decir «No quedó
  // bien» el punto reaparecería en espera de una confirmación que ya pasó.
  const puntos = leer(`${ENTREGA}datosDePuntos.js`);
  assert.match(puntos, /export function usePuntosDeLaLista\(recorridaId, observacionIds = \[\], estados = ""\) \{/);
  assert.match(puntos, /const clave = recorridaId \? `\$\{recorridaId\}:\$\{\[\.\.\.observacionIds\]\.sort\(\(a, b\) => a - b\)\.join\(","\)\}:\$\{estados\}` : "";/);
  // Sigue leyendo la lista y los puntos de la clave: lo que se agregó al final no los corre de lugar.
  assert.match(puntos, /const \[lista, ids\] = clave\.split\(":"\);/);
  assert.match(modulo, /const deLaListaALaVista = listaALaVista \? observaciones\.filter\(o => o\.recorrida_id === listaALaVista\) : \[\];\s+const deLosPuntos = usePuntosDeLaLista\(listaALaVista, deLaListaALaVista\.map\(o => o\.id\), deLaListaALaVista\.map\(o => o\.estado\)\.join\(\)\);/);
  // La app no la saca a mano al terminar, cancelar o reabrir: eso es de la base, para que valga también cuando la termina quien la arregla desde su enlace.
  assert.doesNotMatch(leer("../src/modules/observaciones/observaciones.js"), /espera/i);
  assert.doesNotMatch(trozo(datos, "export async function cancelarElPunto", "// «EN ESPERA DE CONFIRMACIÓN»"), /espera_confirmacion|ponerEnEspera|rpc\(/);
});

// ── La base ──

test("LA MIGRACIÓN 526 le agrega al punto su casillero, con quién y cuándo, y una función que lo pone o lo saca solo en un punto sin terminar de un punch list", () => {
  assert.match(migracion, /alter table public\.entrega_puntos add column if not exists espera_confirmacion boolean not null default false;/);
  for (const [columna, tipo] of [["espera_confirmacion_por", "bigint"], ["espera_confirmacion_nombre", "text"], ["espera_confirmacion_at", "timestamptz"]]) {
    assert.ok(migracion.includes(`alter table public.entrega_puntos add column if not exists ${columna} ${tipo};`), columna);
  }
  // No es un estado nuevo de la observación: su tabla no cambia de columnas ni de estados permitidos.
  assert.doesNotMatch(migracion, /alter table public\.obra_observaciones|create table|obra_observaciones_estado/);
  const poner = laFuncion(migracion, "entrega_espera_confirmacion");
  assert.match(poner, /^create or replace function public\.entrega_espera_confirmacion\(p_observacion bigint, p_espera boolean, p_autor_id bigint default null, p_autor_nombre text default null\)\s+returns public\.entrega_puntos\s+language plpgsql security definer set search_path = public/);
  // La observación se toma con candado antes de mirar su estado: si en ese momento alguien la termina, pasan de a uno.
  assert.match(poner, /select o\.estado into como\s+from public\.obra_observaciones o join public\.obra_recorridas r on r\.id = o\.recorrida_id\s+where o\.id = p_observacion and r\.tipo = 'entrega'\s+for update of o;/);
  assert.match(poner, /if not found then\s+raise exception 'En espera de confirmación se ponen las actividades de un punch list\.';/);
  assert.match(poner, /if pone and como in \('resuelta', 'verificada'\) then\s+raise exception 'Esa actividad ya está terminada: no espera ninguna confirmación\.';/);
  assert.match(poner, /if pone and como = 'anulada' then\s+raise exception 'Esa actividad está cancelada: no espera ninguna confirmación\.';/);
  // Firma la persona de la sesión, no lo que diga la pantalla.
  assert.match(poner, /select \* into firma from public\.entrega_firma\(p_autor_id, p_autor_nombre\);/);
  // Sacar de la espera lo que nunca se puso no deja nada anotado; y si no cambió nada, no se vuelve a firmar.
  assert.match(poner, /if not found then\s+-- [^\n]+\s+if not pone then return null; end if;/);
  assert.match(poner, /if p\.espera_confirmacion is distinct from pone then\s+update public\.entrega_puntos x\s+set espera_confirmacion = pone, espera_confirmacion_por = firma\.id, espera_confirmacion_nombre = firma\.nombre,\s+espera_confirmacion_at = now\(\), updated_at = now\(\)/);
  // La usan el equipo, desde la app, y el servidor; nadie más.
  assert.ok(migracion.includes("revoke all on function public.entrega_espera_confirmacion(bigint, boolean, bigint, text) from public, anon;"));
  assert.ok(migracion.includes("grant execute on function public.entrega_espera_confirmacion(bigint, boolean, bigint, text) to authenticated, service_role;"));
});

test("Al marcarlo terminado o cancelarlo, la base lo saca de la espera, lo marque quien lo marque, y nunca frena ese cambio", () => {
  // Un disparador en la tabla de las observaciones: corre solo cuando el estado pasa a resuelta, verificada o anulada.
  assert.match(migracion, /drop trigger if exists observacion_deja_de_esperar on public\.obra_observaciones;\s+create trigger observacion_deja_de_esperar\s+after update of estado on public\.obra_observaciones\s+for each row\s+when \(new\.estado in \('resuelta', 'verificada', 'anulada'\) and old\.estado is distinct from new\.estado\)\s+execute function public\.entrega_deja_de_esperar\(\);/);
  const saca = laFuncion(migracion, "entrega_deja_de_esperar");
  assert.match(saca, /^create or replace function public\.entrega_deja_de_esperar\(\) returns trigger\s+language plpgsql security definer set search_path = public/);
  // Toca solo lo del punto, y solo si estaba en espera.
  assert.match(saca, /update public\.entrega_puntos x\s+set espera_confirmacion = false, updated_at = now\(\)\s+where x\.observacion_id = new\.id and x\.espera_confirmacion;/);
  assert.doesNotMatch(saca, /obra_observaciones|delete |insert /);
  // Si eso fallara, la observación se guarda igual: terminar un punto no puede depender de esto.
  assert.match(saca, /begin\s+begin\s+update[\s\S]+exception when others then\s+null;\s+end;\s+return null;\s+end;/);
  assert.doesNotMatch(saca, /raise /);
  // No la llama nadie: la corre la base.
  assert.ok(migracion.includes("revoke all on function public.entrega_deja_de_esperar() from public, anon, authenticated;"));
  // Así vale también cuando la termina quien la arregla desde su enlace, que no pasa por la pantalla del equipo.
  assert.match(leer("../api/_entregaDelExterno.js"), /body: JSON\.stringify\(\{ estado: "resuelta", resuelta_at: cuando,/);
});

test("Duplicar la lista lleva la espera, y lo anotado de una lista borrada dice cuáles esperaban: las dos funciones son las de antes, con ese solo cambio", () => {
  // DUPLICAR: la de la 525, con las cuatro columnas de más en lo que se copia de cada punto (y su comentario al día).
  const duplicarAntes = laFuncion(leer(`${MIGRACIONES}525_punch_list_duplicar.sql`), "entrega_lista_duplicar"), duplicarAhora = laFuncion(migracion, "entrega_lista_duplicar");
  assert.notEqual(duplicarAntes, duplicarAhora);
  assert.equal(duplicarAhora
    .replace("    -- Su comentario, su horario, su realización, su categoría y si está en espera\n    -- de confirmación, con quién firmó cada cosa. De qué página salió no va: el\n    -- documento queda en la original.\n",
      "    -- Su comentario, su horario, su realización y su categoría, con quién firmó\n    -- cada cosa. De qué página salió no va: el documento queda en la original.\n")
    .replace("categoria_at,\n      espera_confirmacion, espera_confirmacion_por, espera_confirmacion_nombre, espera_confirmacion_at, created_at, updated_at)", "categoria_at, created_at, updated_at)")
    .replace("p.categoria_at,\n      p.espera_confirmacion, p.espera_confirmacion_por, p.espera_confirmacion_nombre, p.espera_confirmacion_at, p.created_at, p.updated_at", "p.categoria_at, p.created_at, p.updated_at"),
  duplicarAntes);
  // BORRAR: la de la 524 (la última que la definía), con un solo casillero de más en lo anotado.
  const borrarAntes = laFuncion(leer(`${MIGRACIONES}524_punch_list_categorias.sql`), "entrega_lista_borrar"), borrarAhora = laFuncion(migracion, "entrega_lista_borrar");
  assert.notEqual(borrarAntes, borrarAhora);
  assert.equal(borrarAhora.replace("p.acuerdo, p.categoria, p.espera_confirmacion, p.hora_ingreso,", "p.acuerdo, p.categoria, p.hora_ingreso,"), borrarAntes);
  assert.doesNotMatch(leer(`${MIGRACIONES}525_punch_list_duplicar.sql`), /create or replace function public\.entrega_lista_borrar\(/, "la 525 no la había vuelto a definir");
  // Siguen con sus permisos de siempre.
  for (const firma of ["entrega_lista_duplicar(bigint, text, text, bigint, text)", "entrega_lista_borrar(bigint, integer, bigint, text)"]) {
    assert.ok(migracion.includes(`revoke all on function public.${firma} from public, anon;`), firma);
    assert.ok(migracion.includes(`grant execute on function public.${firma} to authenticated, service_role;`), firma);
  }
  // Ninguna otra función se vuelve a definir, y se puede correr más de una vez.
  assert.deepEqual([...migracion.matchAll(/create or replace function public\.([a-z_]+)\(/g)].map(m => m[1]),
    ["entrega_espera_confirmacion", "entrega_deja_de_esperar", "entrega_lista_duplicar", "entrega_lista_borrar"]);
  assert.doesNotMatch(migracion, /add column (?!if not exists)|create trigger (?!observacion_deja_de_esperar)|create policy|drop table|drop column/);
  // Es la que sigue a la 525: las del CDE van en orden y ninguna se saltea.
  const delCde = readdirSync(new URL(MIGRACIONES, import.meta.url)).filter(f => /^5\d\d_/.test(f)).sort();
  assert.equal(delCde[delCde.indexOf("525_punch_list_duplicar.sql") + 1], "526_punch_list_espera_de_confirmacion.sql");
});

// ── Lo que ven el cliente y quien lo arregla ──

const respuesta = filas => ({ ok: true, json: async () => filas });

test("AL CLIENTE Y A QUIEN LO ARREGLA les llega: el servidor lo pide aparte, y si la 526 no está en esa base la página sale igual, sin nadie en espera", async () => {
  const pedidos = [];
  const enEspera = await enEsperaDe([106, 104, 106, "x"], async ruta => { pedidos.push(ruta); return respuesta([{ observacion_id: 106 }, null, {}]); });
  assert.deepEqual(pedidos, ["entrega_puntos?observacion_id=in.(106,104)&espera_confirmacion=is.true&select=observacion_id"]);
  assert.deepEqual(enEspera, { 106: true });
  // Sin la columna, sin red o sin puntos: nadie espera, y no se rompe nada.
  assert.deepEqual(await enEsperaDe([104], async () => ({ ok: false, json: async () => ({ message: "column entrega_puntos.espera_confirmacion does not exist" }) })), {});
  assert.deepEqual(await enEsperaDe([104], async () => { throw new Error("sin red"); }), {});
  assert.deepEqual(await enEsperaDe([], async () => { throw new Error("no se pide nada"); }), {});
  const servidor = leer("../api/_acuerdosDeEntrega.js");
  assert.match(servidor, /\} catch \{ \/\* sin la espera: la página sale igual \*\/ \}/);
  // Va en su propio pedido: que falte no se lleva ni los acuerdos ni los horarios, que ya estaban.
  assert.match(servidor, /&select=observacion_id,hora_ingreso,hora_salida`\)\);/);

  // EL CLIENTE: el punto le llega con el sí o el no en su fila, y su página lee el estado con las mismas reglas.
  const recorridas = [{ id: 3, tipo: "entrega" }, { id: 2, tipo: "cliente" }];
  const visibles = [{ id: 104, recorrida_id: 3, titulo: "Sello de la ventana", estado: "abierta" }, { id: 106, recorrida_id: 3, titulo: "Pintura manchada", estado: "abierta" }, { id: 10, recorrida_id: 2, titulo: "Fisura", estado: "abierta" }];
  const [a, b, visita] = conLoDelPunchList(visibles, recorridas, {}, {}, {}, {}, {}, { 106: true });
  assert.deepEqual([a.espera_confirmacion, b.espera_confirmacion, "espera_confirmacion" in visita], [false, true, false]);
  assert.deepEqual([estadoDelPunto(a, a), estadoDelPunto(b, b)], ["abierta", "confirmar"]);
  assert.match(leer("../src/portal/PortalCliente.jsx"), /const estado = esPunto \? estadoDelPunto\(o, o\) : null;/);
  // Leyendo de la base: si esa lectura falla, lo demás sale igual.
  const leerSinLa526 = async ruta => {
    if (ruta.includes("espera_confirmacion")) return { ok: false, json: async () => ({ message: "column does not exist" }) };
    if (ruta.startsWith("obra_observaciones")) return respuesta([{ id: 104, recorrida_id: 3 }, { id: 106, recorrida_id: 3 }]);
    if (ruta.includes("hora_ingreso")) return respuesta([{ observacion_id: 104, hora_ingreso: "22:00:00", hora_salida: null }]);
    if (ruta.includes("realizacion_fecha")) return respuesta([]);
    return respuesta([{ observacion_id: 104, acuerdo: "Se sella" }]);
  };
  const sinLa526 = await conSusAcuerdos(visibles, recorridas, leerSinLa526);
  assert.deepEqual(sinLa526.map(o => [o.id, o.acuerdo ?? null, o.hora_ingreso ?? null, o.espera_confirmacion ?? null]), [[104, "Se sella", "22:00", false], [106, "", "", false], [10, null, null, null]]);
  // En un punto sin terminar, «Cómo quedó» sigue diciendo que TODAVÍA no hay foto.
  assert.deepEqual([sinFotoDice("solucion", "confirmar"), sinFotoDice("problema", "confirmar"), sinFotoDice("solucion", "terminada")], ["Todavía sin foto", "Sin foto", "Sin foto"]);

  // QUIEN LO ARREGLA: el servidor le resuelve el estado, y en lo suyo le dice qué falta. Lo sigue pudiendo marcar terminado.
  const ruiz = { id: 31, lead_id: 15, nombre: "Carpintería Ruiz", empresa: "", token: "a".repeat(48) };
  const recorridos = [{ id: 7, tipo: "entrega", fecha: "2026-12-20" }];
  const observaciones = [
    { id: 1, recorrida_id: 7, titulo: "Puerta que roza", estado: "abierta", responsable_externo: "Carpintería Ruiz", visible_cliente: true, fecha_limite: "2026-12-28" },
    { id: 2, recorrida_id: 7, titulo: "Zócalo suelto", estado: "abierta", responsable_externo: "Carpintería Ruiz", visible_cliente: true },
  ];
  const [lista] = listasQueVe({ acceso: ruiz, recorridos, observaciones, horarios: { 1: { hora_ingreso: "08:00", hora_salida: "" } }, enEspera: { 1: true }, hoy: "2026-12-26" });
  assert.deepEqual(lista.puntos.map(p => [p.id, p.estadoDelPunto, p.queLeFalta, p.puedeMarcar, p.hora_ingreso]), [
    [1, "confirmar", "Falta la confirmación", true, "08:00"],
    [2, "abierta", "Falta la fecha y la hora", true, ""],
  ]);
  // La cuenta de su lista no cambia: los dos faltan.
  assert.deepEqual([lista.total, lista.faltan, lista.esperan], [2, 2, 0]);
  const delExterno = leer("../api/_entregaDelExterno.js");
  assert.match(delExterno, /import \{ acuerdosDe, horariosDe, realizadosDe, realizadoDe, enEsperaDe \} from "\.\/_acuerdosDeEntrega\.js";/);
  assert.match(delExterno, /\/\/ Y cuáles están en espera de confirmación\.\s+enEsperaDe\(ids\),/);
  // Su página pinta el sello con lo que le manda el servidor y las palabras de siempre: no hace falta tocarla.
  assert.deepEqual(estadoParaElExterno(lista.puntos[0]), { dice: "En espera de confirmación", tinta: "#7E22CE", pista: "Está esperando una confirmación para seguir." });
  assert.match(leer(`${ENTREGA}ListaDelExterno.jsx`), /const estado = estadoParaElExterno\(p\);/);

  // EL CORREO a cada responsable dice el mismo estado.
  assert.equal(estadoEnElCorreo({ id: 1, estado: "abierta", espera_confirmacion: true }), "En espera de confirmación");
  assert.equal(estadoEnElCorreo({ id: 1, estado: "abierta", fecha_limite: "2026-12-28", hora_ingreso: "08:00", espera_confirmacion: true }), "En espera de confirmación");
  assert.equal(estadoEnElCorreo({ id: 1, estado: "abierta" }), "Abierta");
  const aviso = leer("../api/_avisoDeEntrega.js");
  assert.match(aviso, /const conNumero = puntos => puntos\.map\(o => \(\{ \.\.\.o, numero: numeros\[o\.id\], hora_ingreso: horarios\[o\.id\]\?\.hora_ingreso \|\| "", espera_confirmacion: enEspera\[o\.id\] === true \}\)\);/);
});

// ── Lo que no cambia ──

test("EN EL SELLO el nombre va en dos renglones, «EN ESPERA DE» y «CONFIRMACIÓN»: entero en uno se salía de la columna de la matriz; los otros cinco quedan en uno", () => {
  assert.equal(enElSello(ESTADOS_DEL_PUNTO.confirmar.label), "EN ESPERA DE\nCONFIRMACIÓN");
  // Los otros cinco, como estaban: en mayúsculas y en un renglón.
  assert.deepEqual(ORDEN_DE_LOS_ESTADOS.filter(e => e !== "confirmar").map(e => enElSello(ESTADOS_DEL_PUNTO[e].label)), ["ABIERTA", "SE ESTÁ EJECUTANDO", "TERMINADA", "CERRADA", "CANCELADA"]);
  // Nunca más de dos renglones, no se pierde ninguna palabra, y lo que no tiene por dónde partirse queda entero.
  for (const nombre of ["En espera de confirmación", "Un nombre de estado que alguien escriba muy pero muy largo", "Verificada"]) {
    const partes = enElSello(nombre).split("\n");
    assert.ok(partes.length <= 2, nombre);
    assert.equal(partes.join(" "), nombre.toUpperCase());
  }
  assert.equal(enElSello("Supercalifragilisticoespialidoso"), "SUPERCALIFRAGILISTICOESPIALIDOSO");
  assert.equal(enElSello(null), "");
  // Los cuatro lugares que dibujan el sello respetan el salto de renglón: la ficha y la matriz, las tarjetas, el enlace del cliente y el del Externo.
  assert.match(casilleros, /whiteSpace: "pre", textAlign: "center" \}\}>\s+\{enElSello\(e\.label\)\}/);
  assert.match(modulo, /whiteSpace: "pre", textAlign: "center" \}\}>\{texto\}<\/span>/);
  assert.match(modulo, /\{chip\(enElSello\(e\.label\), e\.tinta \|\| e\.color, e\.pista\)\}/);
  assert.match(leer("../src/portal/PortalCliente.jsx"), /whiteSpace: "pre", textAlign: "center" \}\}>\s+\{enElSello\(delPunto\.label\)\}/);
  assert.match(leer(`${ENTREGA}ListaDelExterno.jsx`), /whiteSpace: "pre", textAlign: "center" \}\}>\{enElSello\(estado\.dice\)\}<\/span>/);
  // Y la ayuda de la matriz dice dónde se pone.
  assert.match(leer(`${ENTREGA}TablaParaCompletar.jsx`), /ponerla «En espera de confirmación», terminarla, darle el visto bueno o cancelarla se hace en la ficha\./);
});

test("Nada de esto agrega una función al servidor ni código a los archivos grandes, y la copia de las reglas en el servidor sigue igual", () => {
  const funciones = readdirSync(new URL("../api/", import.meta.url)).filter(f => f.endsWith(".js") && !f.startsWith("_"));
  assert.ok(funciones.length <= 12, `Vercel deja 12 funciones y hay ${funciones.length}`);
  // El enlace del cliente lo recibe por su archivo de apoyo: portal.js no cambió.
  assert.doesNotMatch(leer("../api/portal.js"), /espera_confirmacion|enEsperaDe/);
  assert.ok(modulo.split("\n").length < 1500, "la pantalla de Observaciones sigue por debajo de las 1.500 líneas");
  // La ficha, los casilleros y lo que se guarda siguen cargándose recién al abrir un punto.
  assert.doesNotMatch(modulo, /^import [^;]*(Casilleros|FichaDelPunto|datosDeEstados)/m);
  // Las reglas del servidor son la misma copia, y traen la regla nueva.
  assert.equal(leer("../api/_estadosDelPunto.js"), leer(`${ENTREGA}estadosDelPunto.js`), "si cambia uno, cambia el otro");
  assert.equal(delServidor.estadoDelPunto({ estado: "abierta" }, { espera_confirmacion: true }), "confirmar");
  assert.equal(typeof delServidor.estaEnEspera, "function");
  assert.ok(!/^\s*import\s/m.test(leer(`${ENTREGA}estadosDelPunto.js`)));
  // La cuenta de la lista sigue trayendo solo las reglas de los estados.
  assert.deepEqual([...leer(`${ENTREGA}listaDeEntrega.js`).matchAll(/^import [^;]* from "([^"]+)";/gm)].map(m => m[1]), ["./estadosDelPunto.js"]);
});
