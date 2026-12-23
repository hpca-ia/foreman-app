// El punch list: la realización de cada punto y cuándo culminó (CDE, migración 523).
//
// Hernán, 22/12/2026, con la matriz ya publicada: «Hay que poner fecha de
// realización y hora de realización. TAMBIÉN puede suponer cuándo y hora que
// se culminó». Se le preguntó con tres ejemplos (A: un solo momento; B: dos, a
// mano; C: dos, y «culminó» lo pone FOREMAN solo cuando se marca el punto
// resuelto, y se puede corregir) y contestó «C».
//
// La fecha, el ingreso y la salida de la matriz son lo PLANIFICADO. Esto es lo
// que PASÓ. «Culminó» no se guarda cuando lo supone FOREMAN: se lee del
// momento en que el punto se marcó resuelto. Así no hay nada que se pueda
// quedar viejo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import {
  SIN_523, diaLimpio, enEcuador, realizacionDe, seMarcoResuelto, culminoDe, loQuePusoForemanDice, deDondeSalioCulminoDice,
  culminoAntesDeLaRealizacion, sinRealizacion, momentoDice, loQuePasoDice,
} from "../src/modules/observaciones/entrega/realizacion.js";
import { filasDeLaLista, celdasDeLaFila, loSupuestoDice, COLUMNAS_DE_LA_MATRIZ } from "../src/modules/observaciones/entrega/filasDeEntrega.js";
import { realizadosDe, realizadoDe, conLoDelPunchList } from "../api/_acuerdosDeEntrega.js";
import { listasQueVe } from "../api/_entregaDelExterno.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const CARPETA_DE_ENTREGA = "../src/modules/observaciones/entrega/";
const sql = leer("../supabase/migrations/523_punch_list_realizacion.sql");
const casilleros = leer(`${CARPETA_DE_ENTREGA}Casilleros.jsx`);
const matriz = leer(`${CARPETA_DE_ENTREGA}TablaParaCompletar.jsx`);
const ficha = leer(`${CARPETA_DE_ENTREGA}FichaDelPunto.jsx`);
const datos = leer(`${CARPETA_DE_ENTREGA}datosDeDocumentos.js`);
const corta = dia => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

// Marcado resuelto el 27/12/2026 a las 09:00 de Ecuador (las 14:00 de Londres).
const RESUELTO = { estado: "resuelta", resuelta_at: "2026-12-27T14:00:00.000Z", resuelta_nombre: "Johanna" };

// ── Las reglas ──

test("LA REALIZACIÓN se escribe a mano: su fecha y su hora, cada una por separado", () => {
  assert.deepEqual(realizacionDe({ realizacion_fecha: "2026-12-26", realizacion_hora: "22:10:00" }), { fecha: "2026-12-26", hora: "22:10" });
  assert.deepEqual(realizacionDe({ realizacion_hora: "7:05" }), { fecha: "", hora: "07:05" });
  assert.deepEqual(realizacionDe({ realizacion_fecha: "2026-12-26T00:00:00" }), { fecha: "2026-12-26", hora: "" });
  // Sin nada, o con algo que no es una fecha ni una hora, queda vacía: nunca se supone.
  assert.deepEqual(realizacionDe(null), { fecha: "", hora: "" });
  assert.deepEqual(realizacionDe({ realizacion_fecha: "26/12/2026", realizacion_hora: "25:00" }), { fecha: "", hora: "" });
  assert.deepEqual(realizacionDe({ ...RESUELTO }), { fecha: "", hora: "" }, "que el punto esté resuelto no le pone una realización");
  assert.equal(diaLimpio(" 2026-12-26 "), "2026-12-26");
  assert.equal(diaLimpio("ayer"), "");
});

test("El momento en que se marcó resuelto se lee en la fecha y la hora de Ecuador, también si allá todavía era el día anterior", () => {
  assert.deepEqual(enEcuador("2026-12-27T14:00:00.000Z"), { fecha: "2026-12-27", hora: "09:00" });
  // Las 03:10 de Londres del 27 son las 22:10 del 26 en Ecuador.
  assert.deepEqual(enEcuador("2026-12-27T03:10:00Z"), { fecha: "2026-12-26", hora: "22:10" });
  // Como lo manda la base, con su zona escrita.
  assert.deepEqual(enEcuador("2026-12-27T01:40:00-05:00"), { fecha: "2026-12-27", hora: "01:40" });
  assert.deepEqual(enEcuador("2026-12-31T23:30:00-05:00"), { fecha: "2026-12-31", hora: "23:30" });
  assert.deepEqual(enEcuador(new Date("2027-01-01T04:59:00Z")), { fecha: "2026-12-31", hora: "23:59" });
  for (const nada of [null, undefined, "", "mañana"]) assert.equal(enEcuador(nada), null);
});

test("CULMINÓ lo pone FOREMAN cuando el punto se marca terminado: es ese momento, y vale también una vez que tiene el visto bueno", () => {
  const supuesto = { fecha: "2026-12-27", hora: "09:00", aMano: { fecha: false, hora: false }, loPusoForeman: { fecha: true, hora: true } };
  assert.deepEqual(culminoDe(null, RESUELTO), supuesto);
  assert.deepEqual(culminoDe({}, { ...RESUELTO, estado: "verificada", verificada_at: "2026-12-28T15:00:00Z" }), supuesto);
  assert.equal(loQuePusoForemanDice(supuesto), "lo puso FOREMAN");
  // En el enlace del cliente y en la página del externo, el punto y la observación son el mismo objeto.
  assert.deepEqual(culminoDe({ ...RESUELTO, culmino_fecha: "", culmino_hora: "" }), supuesto);
});

test("Mientras el punto no esté resuelto, FOREMAN no supone nada: ni abierto, ni en proceso, ni anulado, ni devuelto", () => {
  const nada = { fecha: "", hora: "", aMano: { fecha: false, hora: false }, loPusoForeman: { fecha: false, hora: false } };
  for (const estado of ["abierta", "en_proceso", "anulada"]) assert.deepEqual(culminoDe({}, { estado, resuelta_at: null }), nada, estado);
  // «No quedó bien» lo devuelve a «en proceso» y le saca el momento: lo supuesto se va solo.
  assert.deepEqual(culminoDe({}, { estado: "en_proceso", resuelta_at: null }), nada);
  // Y si quedara el momento sin el estado, o el estado sin el momento, tampoco.
  assert.deepEqual(culminoDe({}, { estado: "en_proceso", resuelta_at: RESUELTO.resuelta_at }), nada);
  assert.deepEqual(culminoDe({}, { estado: "resuelta", resuelta_at: null }), nada);
  assert.equal(seMarcoResuelto({ estado: "abierta", resuelta_at: RESUELTO.resuelta_at }), null);
  assert.equal(loQuePusoForemanDice(nada), "");
});

test("SE PUEDE CORREGIR, y lo escrito a mano manda, casillero por casillero", () => {
  // Las dos a mano: FOREMAN no pone nada.
  const aMano = culminoDe({ culmino_fecha: "2026-12-27", culmino_hora: "01:40:00" }, RESUELTO);
  assert.deepEqual(aMano, { fecha: "2026-12-27", hora: "01:40", aMano: { fecha: true, hora: true }, loPusoForeman: { fecha: false, hora: false } });
  assert.equal(loQuePusoForemanDice(aMano), "");
  // Solo la hora: la fecha sigue siendo la del día en que se marcó resuelto.
  const soloLaHora = culminoDe({ culmino_hora: "01:40" }, RESUELTO);
  assert.deepEqual([soloLaHora.fecha, soloLaHora.hora, soloLaHora.loPusoForeman], ["2026-12-27", "01:40", { fecha: true, hora: false }]);
  assert.equal(loQuePusoForemanDice(soloLaHora), "la fecha la puso FOREMAN");
  // Solo la fecha, la misma del día en que se marcó: la hora supuesta sigue valiendo.
  const mismaFecha = culminoDe({ culmino_fecha: "2026-12-27" }, RESUELTO);
  assert.deepEqual([mismaFecha.fecha, mismaFecha.hora, mismaFecha.loPusoForeman], ["2026-12-27", "09:00", { fecha: false, hora: true }]);
  assert.equal(loQuePusoForemanDice(mismaFecha), "la hora la puso FOREMAN");
  // Solo la fecha, y es OTRO día: la hora en que se marcó resuelto ya no dice nada. Queda vacía, para que la escriban.
  const otroDia = culminoDe({ culmino_fecha: "2026-12-26" }, RESUELTO);
  assert.deepEqual([otroDia.fecha, otroDia.hora, otroDia.loPusoForeman], ["2026-12-26", "", { fecha: false, hora: false }]);
  // Escrito antes de marcarlo resuelto: se ve desde entonces, y al marcarlo no lo pisa.
  assert.deepEqual(culminoDe({ culmino_fecha: "2026-12-26", culmino_hora: "23:50" }, { estado: "en_proceso", resuelta_at: null }),
    { fecha: "2026-12-26", hora: "23:50", aMano: { fecha: true, hora: true }, loPusoForeman: { fecha: false, hora: false } });
  assert.equal(culminoDe({ culmino_fecha: "2026-12-26", culmino_hora: "23:50" }, RESUELTO).hora, "23:50");
});

test("Si culminó antes de la realización, se avisa: casi seguro hay una fecha mal puesta. No frena nada", () => {
  const punto = (rf, rh, cf, ch) => ({ realizacion_fecha: rf, realizacion_hora: rh, culmino_fecha: cf, culmino_hora: ch });
  assert.equal(culminoAntesDeLaRealizacion(punto("2026-12-26", "22:10", "2026-12-27", "01:40"), {}), false, "de noche, culmina al otro día");
  assert.equal(culminoAntesDeLaRealizacion(punto("2026-12-27", "22:10", "2026-12-26", "23:00"), {}), true);
  assert.equal(culminoAntesDeLaRealizacion(punto("2026-12-26", "22:10", "2026-12-26", "01:40"), {}), true, "el mismo día y una hora más temprana");
  assert.equal(culminoAntesDeLaRealizacion(punto("2026-12-26", "22:10", "2026-12-26", "22:10"), {}), false);
  // Con lo que supone FOREMAN también: una realización con fecha de mañana y el punto marcado resuelto hoy.
  assert.equal(culminoAntesDeLaRealizacion({ realizacion_fecha: "2026-12-28" }, RESUELTO), true);
  // Sin las dos fechas no se puede decir nada; el mismo día, sin las dos horas, tampoco.
  assert.equal(culminoAntesDeLaRealizacion(punto("", "22:10", "2026-12-26", "01:40"), {}), false);
  assert.equal(culminoAntesDeLaRealizacion(punto("2026-12-26", "", "2026-12-26", "01:40"), {}), false);
  assert.equal(culminoAntesDeLaRealizacion(punto("2026-12-26", "22:10", "", ""), { estado: "abierta" }), false);
  assert.match(matriz, /\{alReves && <div role="note" className="culmino-antes"[^>]*>Culminó antes de la realización: revisá las fechas\.<\/div>\}/);
  assert.match(ficha, /\{culminoAntesDeLaRealizacion\(punto, o\) && <div role="note" className="culmino-antes"[^>]*>Culminó antes de la realización: revisá las fechas\.<\/div>\}/);
  // La base no compara los dos momentos: se guarda igual.
  assert.doesNotMatch(sql, /culmino_fecha\s*[<>]=?\s*realizacion_fecha|realizacion_fecha\s*[<>]=?\s*culmino_fecha/);
});

test("Cómo se dice: a quien lo lee de afuera, con las palabras de Hernán", () => {
  assert.equal(momentoDice({ fecha: "2026-12-26", hora: "22:10" }, corta), "26/12 · 22:10");
  assert.equal(momentoDice({ fecha: "2026-12-26", hora: "" }, corta), "26/12");
  assert.equal(momentoDice({ fecha: "", hora: "22:10" }, corta), "22:10");
  assert.equal(momentoDice({ fecha: "", hora: "" }, corta), "");
  assert.equal(momentoDice(null), "");
  const punto = { realizacion_fecha: "2026-12-26", realizacion_hora: "22:10:00" };
  assert.equal(loQuePasoDice(punto, RESUELTO, corta), "Realización: 26/12 · 22:10 · Culminó: 27/12 · 09:00");
  assert.equal(loQuePasoDice(punto, { estado: "en_proceso" }, corta), "Realización: 26/12 · 22:10");
  assert.equal(loQuePasoDice({}, RESUELTO, corta), "Culminó: 27/12 · 09:00");
  assert.equal(loQuePasoDice({}, { estado: "abierta" }, corta), "");
  assert.equal(sinRealizacion(punto), false);
  assert.equal(sinRealizacion({ realizacion_hora: "22:10" }), false);
  assert.equal(sinRealizacion({ culmino_fecha: "2026-12-27" }), true);
  assert.equal(sinRealizacion(undefined), true);
});

test("En la ficha se dice de dónde salió «culminó»: lo puso FOREMAN, lo escribió alguien, o todavía no hay nada", () => {
  assert.equal(deDondeSalioCulminoDice(culminoDe({}, RESUELTO), { quienLoMarco: "Johanna" }),
    "La fecha y la hora las puso FOREMAN: es cuando Johanna lo marcó terminado. Si no fue entonces, corregilo acá.");
  assert.equal(deDondeSalioCulminoDice(culminoDe({ culmino_hora: "01:40" }, RESUELTO), {}),
    "La fecha la puso FOREMAN: es cuando alguien lo marcó terminado. Si no fue entonces, corregilo acá.");
  assert.equal(deDondeSalioCulminoDice(culminoDe({ culmino_fecha: "2026-12-27" }, RESUELTO), { quienLoMarco: "Johanna" }),
    "La hora la puso FOREMAN: es cuando Johanna lo marcó terminado. Si no fue entonces, corregilo acá.");
  assert.equal(deDondeSalioCulminoDice(culminoDe({ culmino_fecha: "2026-12-27", culmino_hora: "01:40" }, RESUELTO), { quienLoMarco: "Johanna", quienLoEscribio: "Hernán", cuando: "28/12/2026" }),
    "Lo escribió Hernán el 28/12/2026.");
  assert.equal(deDondeSalioCulminoDice(culminoDe({ culmino_fecha: "2026-12-27", culmino_hora: "01:40" }, RESUELTO), {}), "");
  assert.equal(deDondeSalioCulminoDice(culminoDe({}, { estado: "abierta" })), "Cuando el punto se marque terminado, FOREMAN pone acá esa fecha y esa hora, y se puede corregir.");
  // El día en que lo escribió va en la fecha de Ecuador: de noche, la de Londres ya es la de mañana.
  assert.match(ficha, /deDondeSalioCulminoDice\(culmino, \{ quienLoMarco: o\.resuelta_nombre, quienLoEscribio: punto\?\.culmino_nombre, cuando: punto\?\.culmino_at \? fechaCorta\(enEcuador\(punto\.culmino_at\)\?\.fecha\) : "", corrige: editable \}\)/);
  // A quien no edita el proyecto no se le dice que lo corrija.
  assert.equal(deDondeSalioCulminoDice(culminoDe({}, RESUELTO), { quienLoMarco: "Johanna", corrige: false }), "La fecha y la hora las puso FOREMAN: es cuando Johanna lo marcó terminado.");
  assert.equal(deDondeSalioCulminoDice(culminoDe({}, { estado: "abierta" }), { corrige: false }), "Cuando el punto se marque terminado, FOREMAN pone acá esa fecha y esa hora.");
});

// ── La matriz y la ficha ──

test("EN LA MATRIZ van dos columnas más, antes de «cómo quedó»: REALIZACIÓN y CULMINÓ, cada una con su fecha y su hora", () => {
  const titulos = [...(matriz.match(/<div className="fila encabezado"[^>]*>([\s\S]*?)\n {8}<\/div>/) || [])[1].matchAll(/>([A-ZÁÉÍÓÚÑ ]+)<\/div>/g)].map(m => m[1]);
  assert.deepEqual(titulos, ["LO SOLICITADO", "FECHA", "INGRESO", "SALIDA", "ASIGNACIÓN", "COMENTARIO", "REALIZACIÓN", "CULMINÓ", "CÓMO QUEDÓ"]);
  // Lo planificado no cambió de nombre ni de lugar.
  assert.match(matriz, /<Casillero tipo="fecha" valor=\{o\.fecha_limite \|\| ""\}/);
  assert.match(matriz, /<Casillero tipo="hora" valor=\{entra\}/);
  // Cada momento son dos casilleros —la fecha arriba y la hora abajo— que se guardan solos, como los demás.
  assert.match(matriz, /const realizacion = realizacionDe\(puntos\[o\.id\]\), culmino = culminoDe\(puntos\[o\.id\], o\);/);
  assert.match(matriz, /<Momento momento=\{realizacion\} onGuardar=\{campos => guardar\.realizado\(o, "realizacion", campos\)\} de=\{`realización del punto \$\{n\}`\} \/>/);
  assert.match(matriz, /<Momento momento=\{culmino\} onGuardar=\{campos => guardar\.realizado\(o, "culmino", campos\)\} de=\{`cuando culminó el punto \$\{n\}`\} \/>/);
  assert.match(casilleros, /const fecha = <Casillero tipo="fecha" valor=\{momento\?\.fecha \|\| ""\} onGuardar=\{guardar\("fecha"\)\} dice=\{`Fecha de \$\{de\}`\} \/>;/);
  assert.match(casilleros, /const hora = <Casillero tipo="hora" valor=\{momento\?\.hora \|\| ""\} onGuardar=\{guardar\("hora"\)\} dice=\{`Hora de \$\{de\}`\} \/>;/);
  // Son los mismos casilleros de fecha y de hora, los que en el iPad van adentro de su caja.
  assert.doesNotMatch(matriz, /type="(date|time)"/);
  // Quien no edita el proyecto las lee, y lo que puso FOREMAN se dice igual.
  assert.match(matriz, /: quieto\(realizacion\)\}/);
  assert.match(matriz, /: quieto\(culmino, loQuePusoForemanDice\(culmino\)\)\}/);
  // Al pie se dice de dónde sale «culminó» y que el cliente lo ve.
  assert.match(matriz, /«Culminó» lo pone FOREMAN cuando el punto se marca terminado: si no fue a esa hora, corregilo\./);
  assert.equal((matriz.match(/la realización y cuándo culminó los ve el cliente en su enlace\./g) || []).length, 2);
});

test("Lo que puso FOREMAN se ve en el mismo casillero y se dice abajo; vaciarlo no cambia nada y vuelve a mostrarse", () => {
  assert.match(casilleros, /const supuso = momento\?\.loPusoForeman \|\| \{\};/);
  // Cada casillero guarda lo suyo y nada más: corregir la hora no toca la fecha.
  assert.match(casilleros, /const guardar = cual => valor => \(supuso\[cual\] && !String\(valor \?\? ""\)\.trim\(\) \? DESHACER : onGuardar\(\{ \[cual\]: valor \}\)\);/);
  assert.match(casilleros, /\{nota && <span className="lo-puso-foreman" title="Es el momento en que el punto se marcó terminado\. Si no fue entonces, corregilo acá\."/);
  assert.match(casilleros, /const nota = loQuePusoForemanDice\(momento\);/);
  // DESHACER: lo escrito no se guarda y el casillero vuelve a lo que tenía, sin marcarse en rojo.
  assert.match(casilleros, /export const DESHACER = "deshacer";/);
  assert.match(casilleros, /if \(pudo === DESHACER\) \{ if \(e\.guardado === ahora\) \{ e\.guardado = antes; if \(e\.actual === ahora\) setTexto\(antes\); \} setFallo\(false\); \}/);
  // Una fecha o una hora que cambia afuera —FOREMAN acaba de suponerla, o dejó de hacerlo— se ve aunque el casillero esté abierto.
  assert.match(casilleros, /if \(\(e\.enfocado && !deTiempo\) \|\| String\(e\.actual\)\.trim\(\) !== String\(e\.guardado\)\.trim\(\)\) return;/);
});

test("EN LA FICHA, la realización y cuándo culminó tienen su bloque, entre el comentario y cómo quedó, con sus nombres enteros", () => {
  const bloques = [...ficha.matchAll(/<div style=\{titulo\}>([^<]+)<\/div>/g)].map(m => m[1]);
  assert.deepEqual(bloques.slice(-3), ["COMENTARIO", "REALIZACIÓN", "CÓMO QUEDÓ"]);
  assert.match(ficha, /<div style=\{\{ \.\.\.titulo, marginTop: 12 \}\}>CULMINÓ<\/div>/);
  assert.match(ficha, /<Momento momento=\{realizacion\} de="realización" rotulos=\{\{ fecha: "FECHA DE REALIZACIÓN", hora: "HORA DE REALIZACIÓN" \}\} onGuardar=\{campos => guardar\.realizado\(o, "realizacion", campos\)\} \/>/);
  assert.match(ficha, /<Momento momento=\{culmino\} de="cuando culminó" rotulos=\{\{ fecha: "FECHA EN QUE CULMINÓ", hora: "HORA EN QUE CULMINÓ" \}\} onGuardar=\{campos => guardar\.realizado\(o, "culmino", campos\)\} \/>/);
  assert.match(ficha, /const realizacion = realizacionDe\(punto\), culmino = culminoDe\(punto, o\);/);
  assert.match(ficha, /"La realización y cuándo culminó los ve el cliente en su enlace\."/);
  assert.doesNotMatch(ficha, /type="(date|time)"/);
});

test("«No quedó bien»: el punto vuelve a «en proceso» y ya no culminó. Lo supuesto se va solo, y lo escrito a mano se vacía", () => {
  // Lo supuesto no está guardado en ningún lado: sale del momento en que se marcó resuelto, que al devolverlo se borra.
  assert.match(leer("../src/modules/observaciones/observaciones.js"), /estado: "en_proceso", resuelta_at: null, verificada_at: null/);
  assert.match(ficha, /const devolver = async motivo => \{\s+const volvio = await onReabrir\?\.\(motivo\);\s+if \(volvio && \(punto\?\.culmino_fecha \|\| punto\?\.culmino_hora\)\) await guardar\.realizado\(o, "culmino", \{ fecha: "", hora: "" \}\);\s+\};/);
  assert.match(ficha, /if \(m !== null\) devolver\(m\); \}\}>/);
  // La realización —cuándo se hizo el trabajo— no se toca.
  assert.doesNotMatch(ficha, /guardar\.realizado\(o, "realizacion", \{ fecha: "", hora: "" \}\)/);
});

test("Se guarda por la función de la base, que firma con quien entró; lo que no se manda queda como estaba", () => {
  assert.match(datos, /export async function ponerRealizado\(observacionId, cual, \{ fecha, hora \} = \{\}, quien = null\) \{/);
  assert.match(datos, /llamar\("entrega_realizado", \{\s+p_observacion: observacionId, p_cual: cual, p_fecha: fecha === undefined \? null : String\(fecha \?\? ""\), p_hora: hora === undefined \? null : String\(hora \?\? ""\), \.\.\.firma\(quien\),/);
  // Si la 523 no está en esa base, se dice cuál falta.
  assert.equal(SIN_523, "Falta la migración 523 del CDE en esta base.");
  assert.match(datos, /const con523 = r => \(r\.error === SIN_520 \? \{ error: SIN_523 \} : r\);/);
  assert.match(casilleros, /const realizado = async \(o, cual, campos\) => \{\s+const r = await ponerRealizado\(o\.id, cual, campos, quien\);\s+if \(r\.error\) \{ setAviso\(`No se pudo guardar \$\{cual === "culmino" \? "cuándo culminó" : "la realización"\} \$\{de\(o\)\}: \$\{r\.error\}`\); return false; \}/);
  // Lo guardado se ve enseguida, sin volver a cargar la lista.
  assert.match(casilleros, /if \(r\.punto\?\.observacion_id != null\) onPunto\?\.\(r\.punto\);\s+return true;\s+\};\s+const enLaObservacion/);
  // La app no escribe esos casilleros a mano.
  for (const fuente of [datos, casilleros, matriz, ficha]) assert.doesNotMatch(fuente, /\.from\("entrega_puntos"\)[^;]*\.(insert|update|upsert|delete)\(/);
});

// ── La base ──

test("La migración 523 guarda solo lo escrito a mano, al lado del horario, y no toca las observaciones", () => {
  for (const columna of ["realizacion_fecha date", "realizacion_hora time", "realizacion_por bigint", "realizacion_nombre text", "realizacion_at timestamptz",
    "culmino_fecha date", "culmino_hora time", "culmino_por bigint", "culmino_nombre text", "culmino_at timestamptz"]) {
    assert.ok(sql.includes(`alter table public.entrega_puntos add column if not exists ${columna};`), columna);
  }
  // Lo que FOREMAN supone no se copia: ni una columna en las observaciones, ni un disparador, ni un cambio en sus filas.
  assert.doesNotMatch(sql, /alter table public\.obra_observaciones|create (or replace )?trigger|update public\.obra_observaciones|insert into public\.obra_observaciones/i);
  assert.doesNotMatch(sql, /alter table public\.(?!entrega_puntos\b)/);
  // Se puede correr más de una vez.
  assert.doesNotMatch(sql, /add column (?!if not exists)/);
  for (const atadura of ["entrega_puntos_realizacion_fecha", "entrega_puntos_culmino_fecha"]) {
    assert.ok(sql.includes(`alter table public.entrega_puntos drop constraint if exists ${atadura};`), atadura);
    assert.match(sql, new RegExp(`add constraint ${atadura}\\s+check \\(\\w+ is null or \\w+ between date '2000-01-01' and date '2100-12-31'\\);`));
  }
  assert.doesNotMatch(sql, /create function|create table (?!if not exists)/);
});

test("En la base: solo los puntos de un punch list, una fecha y una hora que existan, y la firma de quien entró", () => {
  const f = (sql.match(/create or replace function public\.entrega_realizado\([\s\S]*?\n\$\$;/) || [""])[0];
  assert.match(f, /^create or replace function public\.entrega_realizado\(p_observacion bigint, p_cual text, p_fecha text default null, p_hora text default null,\s+p_autor_id bigint default null, p_autor_nombre text default null\)\s+returns public\.entrega_puntos\s+language plpgsql security definer set search_path = public/);
  assert.match(f, /if cual not in \('realizacion', 'culmino'\) then\s+raise exception/);
  assert.match(f, /where o\.id = p_observacion and r\.tipo = 'entrega'\) then\s+raise exception 'La realización es de los puntos de un punch list\.';/);
  assert.match(f, /raise exception 'La fecha no se entiende: va como 2026-12-26\.';/);
  assert.match(f, /raise exception 'Esa fecha no existe: %\.', f;/);
  assert.match(f, /if dia < date '2000-01-01' or dia > date '2100-12-31' then raise exception 'Revisá el año de la fecha: %\.', f; end if;/);
  assert.match(f, /raise exception 'La hora no se entiende: va como 22:10\.';/);
  assert.match(f, /select \* into firma from public\.entrega_firma\(p_autor_id, p_autor_nombre\);/);
  // Cada casillero por separado: null lo deja como estaba y '' lo borra. Sin cambios no se vuelve a firmar.
  assert.match(f, /la_fecha := case when p_fecha is null then p\.realizacion_fecha when f = '' then null else dia end;/);
  assert.match(f, /la_hora  := case when p_hora  is null then p\.culmino_hora  when h = '' then null else h::time end;/);
  assert.match(f, /if la_fecha is distinct from p\.culmino_fecha or la_hora is distinct from p\.culmino_hora then/);
  assert.match(f, /realizacion_por = firma\.id, realizacion_nombre = firma\.nombre, realizacion_at = now\(\)/);
  assert.match(f, /culmino_por = firma\.id, culmino_nombre = firma\.nombre, culmino_at = now\(\)/);
  // Borrar lo que nunca se puso no deja una fila.
  assert.match(f, /if f = '' and h = '' then return null; end if;/);
  // La llama el equipo con su sesión; sin sesión, nadie.
  assert.ok(sql.includes("revoke all on function public.entrega_realizado(bigint, text, text, text, bigint, text) from public, anon;"));
  assert.ok(sql.includes("grant execute on function public.entrega_realizado(bigint, text, text, text, bigint, text) to authenticated, service_role;"));
});

test("Borrar la lista sigue igual que en la 522, y lo que queda anotado lleva además la realización y cuándo culminó", () => {
  const cuerpo = texto => (texto.match(/create or replace function public\.entrega_lista_borrar\([\s\S]*?\n\$\$;/) || [""])[0];
  const de522 = cuerpo(leer("../supabase/migrations/522_punch_list_borrar_la_lista.sql")), de523 = cuerpo(sql);
  assert.ok(de522.length > 2000 && de523.length > de522.length);
  const agregado = "p.realizacion_fecha, p.realizacion_hora, p.culmino_fecha, p.culmino_hora,\n           ";
  assert.equal(de523.split(agregado).length, 2, "lo agregado está una sola vez");
  assert.equal(de523.replace(agregado, ""), de522, "sacando eso, la función es la misma letra por letra");
  assert.ok(sql.includes("revoke all on function public.entrega_lista_borrar(bigint, integer, bigint, text) from public, anon;"));
  assert.ok(sql.includes("grant execute on function public.entrega_lista_borrar(bigint, integer, bigint, text) to authenticated, service_role;"));
});

// ── Lo que se ve de afuera ──

const respuesta = filas => ({ ok: true, json: async () => filas });

test("El cliente y el responsable externo ven la realización y cuándo culminó de cada punto: lo que dice la matriz", async () => {
  const pedidos = [];
  const leerDeLaBase = async ruta => {
    pedidos.push(ruta);
    return respuesta([
      { observacion_id: 104, realizacion_fecha: "2026-12-26", realizacion_hora: "22:10:00", culmino_fecha: null, culmino_hora: "01:40:00" },
      { observacion_id: 106, realizacion_fecha: null, realizacion_hora: null, culmino_fecha: null, culmino_hora: null },
    ]);
  };
  const realizados = await realizadosDe([104, 106, 104, "x"], leerDeLaBase);
  assert.deepEqual(pedidos, ["entrega_puntos?observacion_id=in.(104,106)&select=observacion_id,realizacion_fecha,realizacion_hora,culmino_fecha,culmino_hora"]);
  assert.deepEqual(realizados, { 104: { realizacion_fecha: "2026-12-26", realizacion_hora: "22:10", culmino_fecha: "", culmino_hora: "01:40" } });
  assert.deepEqual(realizadoDe(realizados, 106), { realizacion_fecha: "", realizacion_hora: "", culmino_fecha: "", culmino_hora: "" });

  // El cliente: solo en los puntos de un punch list. La observación de una visita no los lleva.
  const recorridas = [{ id: 3, tipo: "entrega" }, { id: 2, tipo: "cliente" }];
  const [punto, sinNada, visita] = conLoDelPunchList([
    { id: 104, recorrida_id: 3, titulo: "Sello de la ventana", fecha_limite: null, ...RESUELTO },
    { id: 106, recorrida_id: 3, titulo: "Pintura manchada", fecha_limite: null, estado: "abierta", resuelta_at: null },
    { id: 10, recorrida_id: 2, titulo: "Fisura en la losa", fecha_limite: null, ...RESUELTO },
  ], recorridas, {}, { 104: 1, 106: 2 }, {}, realizados);
  assert.equal(loQuePasoDice(punto, punto, corta), "Realización: 26/12 · 22:10 · Culminó: 27/12 · 01:40");
  assert.equal(loQuePasoDice(sinNada, sinNada, corta), "");
  assert.equal(visita.culmino_fecha, undefined);
  const portal = leer("../src/portal/PortalCliente.jsx");
  assert.match(portal, /\{o\.culmino_fecha !== undefined && loQuePasoDice\(o, o, dia\) && \(\s+<div className="lo-que-paso"[^>]*>\{loQuePasoDice\(o, o, dia\)\}<\/div>\s+\)\}/);

  // El responsable externo: en lo suyo y en lo de los demás, con el momento en que se marcó resuelto para lo que FOREMAN supone.
  const [lista] = listasQueVe({
    acceso: { id: 40, nombre: "Albañil Ruiz" }, recorridos: [{ id: 3, tipo: "entrega", fecha: "2026-12-21" }],
    observaciones: [
      { id: 104, recorrida_id: 3, titulo: "Sello de la ventana", responsable_externo: "Albañil Ruiz", visible_cliente: true, ...RESUELTO },
      { id: 106, recorrida_id: 3, titulo: "Pintura manchada", responsable_externo: "Pintor Gómez", visible_cliente: true, ...RESUELTO },
    ],
    realizados, hoy: "2026-12-28",
  });
  const suyo = lista.puntos.find(p => p.id === 104), ajeno = lista.puntos.find(p => p.id === 106);
  assert.deepEqual([suyo.mio, ajeno.mio], [true, false]);
  assert.equal(loQuePasoDice(suyo, suyo, corta), "Realización: 26/12 · 22:10 · Culminó: 27/12 · 01:40");
  assert.equal(loQuePasoDice(ajeno, ajeno, corta), "Culminó: 27/12 · 09:00");
  const externo = leer(`${CARPETA_DE_ENTREGA}ListaDelExterno.jsx`);
  assert.equal((externo.match(/\{loQuePasoDice\(p, p, diaCorto\) && <div className="lo-que-paso"/g) || []).length, 2);
});

test("Si la 523 no está en esa base, los enlaces salen igual: sin la realización, con todo lo demás", async () => {
  assert.deepEqual(await realizadosDe([104], async () => ({ ok: false, json: async () => ({ message: "column entrega_puntos.realizacion_fecha does not exist" }) })), {});
  assert.deepEqual(await realizadosDe([104], async () => { throw new Error("sin red"); }), {});
  assert.deepEqual(await realizadosDe([], async () => { throw new Error("no se pide nada"); }), {});
  // Se pide aparte del acuerdo y del horario: una falla acá no se lleva lo otro.
  const servidor = leer("../api/_acuerdosDeEntrega.js");
  assert.match(servidor, /\} catch \{ \/\* sin la realización: la página sale igual \*\/ \}/);
  assert.match(servidor, /horariosDe\(suyas\.map\(o => o\.id\), leer\), realizadosDe\(suyas\.map\(o => o\.id\), leer\)\]\);/);
  // Y la pantalla de FOREMAN pide todas las columnas del punto: anda con la 523 o sin ella.
  assert.match(leer(`${CARPETA_DE_ENTREGA}datosDePuntos.js`), /supabase\.from\("entrega_puntos"\)\.select\("\*"\)/);
});

test("En el PDF, que es una matriz, la realización y «culminó» van cada una en su columna, con la fecha arriba y la hora abajo", () => {
  const observaciones = [
    { id: 1, titulo: "Sello de la ventana", estado: "resuelta", resuelta_at: RESUELTO.resuelta_at, fecha_limite: "2026-12-26" },
    { id: 2, titulo: "Pintura manchada", estado: "abierta" },
    { id: 3, titulo: "Zócalo", estado: "resuelta", resuelta_at: RESUELTO.resuelta_at },
  ];
  const puntos = {
    1: { hora_ingreso: "22:00:00", hora_salida: "05:30:00", realizacion_fecha: "2026-12-26", realizacion_hora: "22:10:00" },
    3: { culmino_fecha: "2026-12-27", culmino_hora: "08:15:00" },
  };
  const [conTodo, sinNada, aMano] = filasDeLaLista(observaciones, { puntos });
  assert.deepEqual([conTodo.realizacion, conTodo.culmino], ["26/12/2026\n22:10", "27/12/2026\n09:00"]);
  assert.deepEqual([sinNada.realizacion, sinNada.culmino], ["", ""]);
  const columna = nombre => COLUMNAS_DE_LA_MATRIZ.indexOf(nombre);
  const celdas = celdasDeLaFila(conTodo);
  assert.equal(celdas[columna("Realización")], "26/12/2026\n22:10");
  // LO QUE SUPUSO FOREMAN SE MARCA: nadie escribió esa fecha ni esa hora.
  assert.equal(conTodo.culminoSupuesto, true);
  assert.equal(celdas[columna("Culminó")], "27/12/2026\n09:00 *");
  assert.match(loSupuestoDice([conTodo, sinNada]), /^\* En «Culminó», lo puso FOREMAN: es el momento en que el punto se marcó terminado\.$/);
  // Lo escrito a mano va sin marca, y si en esas filas no hay nada supuesto, no se explica ninguna marca.
  assert.equal(aMano.culminoSupuesto, false);
  assert.equal(celdasDeLaFila(aMano)[columna("Culminó")], "27/12/2026\n08:15");
  assert.equal(loSupuestoDice([aMano, sinNada]), "");
  assert.deepEqual([celdasDeLaFila(sinNada)[columna("Realización")], celdasDeLaFila(sinNada)[columna("Culminó")]], ["", ""]);
});

test("Nada de esto agrega una función al servidor, ni código a los archivos grandes, ni entra con la pantalla de Observaciones", () => {
  const funciones = readdirSync(new URL("../api/", import.meta.url)).filter(n => /\.js$/.test(n) && !n.startsWith("_"));
  assert.equal(funciones.length, 11, "Vercel deja 12 funciones: no se suma ninguna");
  assert.doesNotMatch(leer("../api/portal.js"), /realizacion|culmino|realizadosDe/);
  const modulo = leer("../src/modules/observaciones/ModuloObservaciones.jsx");
  assert.doesNotMatch(modulo, /^import [^;]*(realizacion|Casilleros|datosDeDocumentos)/m);
  assert.ok(modulo.split("\n").length < 1500);
  for (const archivo of ["Casilleros.jsx", "TablaParaCompletar.jsx", "FichaDelPunto.jsx", "realizacion.js"]) {
    assert.ok(leer(`${CARPETA_DE_ENTREGA}${archivo}`).split("\n").length < 1500, archivo);
  }
  // Las reglas no dependen de la pantalla ni de la base: se prueban solas, y las usan también los enlaces.
  assert.doesNotMatch(leer(`${CARPETA_DE_ENTREGA}realizacion.js`), /from "react"|supabase/);
});
