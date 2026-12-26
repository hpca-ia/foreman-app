// La lista de entrega, o punch list (CDE).
//
// Hernán preguntó por el punch list el 9/12/2026 y aprobó la propuesta («Sí,
// con tus propuestas»); el 16/12/2026 volvió a preguntar —«Hay algo relacionado
// a punch list?»— y dijo «Sí punch list». Es un recorrido más, de tipo
// «Entrega»: lo que falta para entregar la obra. Cada punto es una observación
// de obra, con su foto de cómo estaba y de cómo quedó, quién la arregla y su
// estado. El tipo agrega cuánto falta —«faltan 7 de 32», y por responsable—,
// el PDF de la lista, que el cliente la vea por su enlace, y cerrarla.
//
// TIENE SU ENTRADA EN EL MENÚ (16/12/2026: «en pruebas cde no veo nada nuevo»,
// y después «quería decir que lo pongas en el menú principal… Digamos que las
// observaciones son internas o con el cliente en recorrido. Punch list tiene
// otro esquema distinto»). En la base sigue siendo un recorrido de tipo
// «entrega»; lo que cambió es dónde se ve y dónde se empieza. Va al final.
//
// Un número de la lista que se corre manda a arreglar otra cosa, y un «faltan»
// que cuenta mal entrega una obra con pendientes: estas reglas no se dejan a ojo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ENTREGA, esEntrega, estaCerrada, laVeElCliente, TIPOS_QUE_VE_EL_CLIENTE, esDeUnaEntrega,
  numerosDeLaLista, avanceDe, fraseDelAvance, detalleDelAvance, loQueDijoElClienteDeLaLista, quienesLaArreglan, avancePorResponsable, SIN_RESPONSABLE,
  loQueDijoElCliente, leFalta, pinesDeLaLista, hojasDeLaLista, avanceParaElCliente, aCadaResponsableDice,
  loQueVaEnCadaPantalla, listaQueSeAbre, elPunchListDeAcaDice, enLaListaDeProyectosDice, punchListPorProyecto, repartirLasMias,
  tieneElPunchList, PERMISO_DEL_CDE, PERMISO_DEL_PUNCH_LIST,
} from "../src/modules/observaciones/entrega/listaDeEntrega.js";
import { avisosDelTablero } from "../src/lib/avisos.js";
import { filasDeLaLista, nombreDelPdfDeLaLista, resumenDeLaLista, celdasDeLaFila, estadoDeLaFila, losColoresDicen, COLUMNAS_DE_LA_MATRIZ, COLUMNA } from "../src/modules/observaciones/entrega/filasDeEntrega.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const obs = (id, estado = "abierta", mas = {}) => ({ id, estado, titulo: `Observación ${id}`, ...mas });
// Un punto CERRADO: terminado, con nuestro visto bueno y con el del cliente, que lo dio después (estadosDelPunto.js).
const cerrada = (id, mas = {}) => obs(id, "verificada", { resuelta_at: "2026-12-16T15:00:00Z", verificada_at: "2026-12-16T18:00:00Z", cliente_visto_at: "2026-12-17T09:00:00Z", cliente_conforme: true, ...mas });

// ── Qué es ──

test("en la base, la lista de entrega es un recorrido de tipo «entrega», y al cliente le llega igual que uno «Con el cliente»", () => {
  assert.equal(ENTREGA, "entrega");
  assert.equal(esEntrega({ tipo: "entrega" }), true);
  assert.equal(esEntrega({ tipo: "cliente" }), false);
  assert.equal(esEntrega(null), false);
  assert.deepEqual([laVeElCliente("cliente"), laVeElCliente("entrega"), laVeElCliente("interna"), laVeElCliente(undefined)], [true, true, false, false]);
  // El servidor del enlace del cliente pide esos mismos tipos, y ninguno más.
  const portal = leer("../api/portal.js");
  assert.ok(portal.includes(`tipo=in.(${TIPOS_QUE_VE_EL_CLIENTE.join(",")})`), "el enlace del cliente trae los recorridos con el cliente y las listas de entrega");
  assert.ok(!/obra_recorridas\?[^`]*tipo=eq\.cliente/.test(portal), "ya no pide solo los «Con el cliente»");
});

test("no hay tablas nuevas: el tipo y el cierre van en columnas que el recorrido tiene desde la migración 072", () => {
  const m072 = leer("../supabase/migrations/072_recorridas_y_avance.sql");
  assert.match(m072, /tipo\s+text not null default 'interna'/);
  assert.match(m072, /cerrada_at\s+timestamptz/);
  assert.ok(!/check\s*\(\s*tipo/i.test(m072), "el tipo es texto libre: «entrega» entra sin cambiar la base");
  const datos = leer("../src/modules/observaciones/entrega/datosDeEntrega.js");
  assert.match(datos, /cerrarLaLista = recorrido => guardarRecorrida\(recorrido\.id, \{ cerrada_at: new Date\(\)\.toISOString\(\) \}\)/);
  assert.match(datos, /abrirLaLista = recorrido => guardarRecorrida\(recorrido\.id, \{ cerrada_at: null \}\)/);
  assert.equal(estaCerrada({ cerrada_at: "2026-12-16T15:00:00Z" }), true);
  assert.equal(estaCerrada({ cerrada_at: null }), false);
  assert.equal(estaCerrada(null), false);
});

test("en la base un punto sigue siendo una observación de obra; sus cinco estados se leen de lo que tiene (punchListEstados.test.mjs)", () => {
  const fuente = leer("../src/modules/observaciones/observaciones.js");
  assert.match(fuente, /entrega: \{ label: "Punch list"/, "el tipo tiene su nombre, para donde se lo nombra: la lista de un plano, y Observaciones para quien no tiene la entrada del menú");
  assert.match(fuente, /visible_cliente: datos\.visible_cliente \?\? laVeElCliente\(datos\.tipo_recorrida\)/, "anotada en una lista de entrega, la ve el cliente");
  // Las reglas de la lista no tienen nombres propios para los estados: usan los de estadosDelPunto.js.
  assert.ok(!/ESTADO_DE_LA_OBSERVACION/.test(leer("../src/modules/observaciones/entrega/listaDeEntrega.js")));
});

// ── Los números ──

test("cada observación tiene su número en la lista, en el orden en que se anotó; la anulada conserva el suyo", () => {
  const lista = [obs(40), obs(12), obs(31, "anulada"), obs(25, "verificada")];
  assert.deepEqual(numerosDeLaLista(lista), { 12: 1, 25: 2, 31: 3, 40: 4 });
  // Anular la 25 no le cambia el número a ninguna: el 4 de la hoja impresa sigue siendo el 4.
  assert.deepEqual(numerosDeLaLista(lista.map(o => (o.id === 25 ? { ...o, estado: "anulada" } : o))), { 12: 1, 25: 2, 31: 3, 40: 4 });
  assert.deepEqual(numerosDeLaLista([]), {});
  assert.deepEqual(numerosDeLaLista(null), {});
  assert.deepEqual(numerosDeLaLista([null, { titulo: "sin guardar" }, obs(3)]), { 3: 1 });
});

// ── Cuánto falta ──

test("FALTA lo que nadie marcó terminado; lo terminado que no está cerrado no falta: ESPERA EL VISTO BUENO; lo cancelado no cuenta", () => {
  const lista = [obs(1), obs(2, "abierta", { fecha_limite: "2026-12-27" }), obs(3, "en_proceso"), obs(4, "resuelta"), obs(5, "verificada"), cerrada(6), obs(7, "anulada")];
  // La 2 tiene su fecha y su hora de ingreso: se está ejecutando. La 3 no: sigue abierta, aunque alguien la haya tomado.
  const puntos = { 2: { hora_ingreso: "08:00:00" } };
  // Hernán, 25/12/2026: «dice 40 de 40, eso quiere decir que no se ha resuelto nada, lo que no es así». Faltan las
  // tres sin terminar; las dos terminadas esperan el visto bueno; y `sinCerrar` son las cinco, lo que antes era «faltan».
  assert.deepEqual(avanceDe(lista, puntos), { total: 6, abiertas: 2, porConfirmar: 0, ejecutando: 1, terminadas: 2, cerradas: 1, canceladas: 1, faltan: 3, esperan: 2, sinCerrar: 5, conformes: 1, noConformes: 0 });
  // Sin lo del punto no se sabe cuál está planificado: se cuentan abiertas. Lo que falta no cambia.
  assert.deepEqual([avanceDe(lista).abiertas, avanceDe(lista).ejecutando, avanceDe(lista).faltan, avanceDe(lista).esperan], [3, 0, 3, 2]);
  // SIN CERRAR (lo que se mira de entrada en la lista) sigue siendo todo lo que no está cerrado ni cancelado.
  assert.deepEqual([leFalta(obs(1)), leFalta(obs(1, "resuelta")), leFalta(obs(1, "verificada")), leFalta(cerrada(1)), leFalta(obs(1, "verificada", { visible_cliente: false })), leFalta(obs(1, "anulada")), leFalta(null)],
    [true, true, true, false, false, false, false]);
  assert.deepEqual(avanceDe([]), { total: 0, abiertas: 0, porConfirmar: 0, ejecutando: 0, terminadas: 0, cerradas: 0, canceladas: 0, faltan: 0, esperan: 0, sinCerrar: 0, conformes: 0, noConformes: 0 });
  assert.equal(avanceDe(undefined).total, 0);
});

test("«Faltan 5 de 32 · 2 esperan visto bueno»: cómo se dice cuánto falta y cuánto espera el visto bueno", () => {
  const de = (faltan, total, esperan = 0) => fraseDelAvance({ total, faltan, esperan });
  assert.equal(de(7, 32), "Faltan 7 de 32");
  assert.equal(de(1, 32), "Falta 1 de 32");
  assert.equal(de(25, 40, 15), "Faltan 25 de 40 · 15 esperan visto bueno");
  assert.equal(de(1, 40, 1), "Falta 1 de 40 · 1 espera visto bueno");
  // Con todo terminado ya no falta nada: queda el visto bueno. Hasta el 25/12/2026 decía «Faltan 40 de 40».
  assert.equal(de(0, 40, 40), "Todo terminado · 40 esperan visto bueno");
  assert.equal(de(0, 40, 3), "Todo terminado · 3 esperan visto bueno");
  assert.equal(de(0, 32), "Las 32 observaciones están cerradas.");
  assert.equal(de(0, 1), "La única observación está cerrada.");
  assert.equal(de(0, 0), "Todavía no hay nada anotado.");
  assert.equal(fraseDelAvance(null), "Todavía no hay nada anotado.");
  // Con la cuenta de verdad: 32 anotadas, 25 cerradas.
  const lista = Array.from({ length: 32 }, (_, i) => (i < 25 ? cerrada(i + 1) : obs(i + 1, i < 27 ? "resuelta" : "abierta", i < 29 ? { fecha_limite: "2026-12-27" } : {})));
  const puntos = { 28: { hora_ingreso: "08:00" }, 29: { hora_ingreso: "14:30" } };
  assert.equal(fraseDelAvance(avanceDe(lista, puntos)), "Faltan 5 de 32 · 2 esperan visto bueno");
  assert.equal(detalleDelAvance(avanceDe(lista, puntos)), "3 abiertas · 2 se están ejecutando · 2 terminadas · 25 cerradas");
});

test("el detalle del avance dice solo lo que hay, en singular cuando es una", () => {
  assert.equal(detalleDelAvance(avanceDe([obs(1), cerrada(2), obs(3, "anulada")])), "1 abierta · 1 cerrada · 1 cancelada");
  assert.equal(detalleDelAvance(avanceDe([obs(1, "resuelta")])), "1 terminada");
  assert.equal(detalleDelAvance(avanceDe([obs(1, "abierta", { fecha_limite: "2026-12-27" })], { 1: { hora_ingreso: "08:00" } })), "1 se está ejecutando");
  assert.equal(detalleDelAvance(avanceDe([])), "");
  assert.equal(detalleDelAvance(null), "");
});

test("lo que contestó el cliente por su enlace se cuenta aparte, y solo si contestó", () => {
  const lista = [
    obs(1, "verificada", { cliente_visto_at: "2026-12-16T10:00:00Z", cliente_conforme: true }),
    obs(2, "resuelta", { cliente_visto_at: "2026-12-16T10:05:00Z", cliente_conforme: true }),
    obs(3, "resuelta", { cliente_visto_at: "2026-12-16T10:06:00Z", cliente_conforme: false, cliente_nota: "Sigue goteando" }),
    obs(4, "resuelta", { cliente_conforme: null }),
    obs(5, "anulada", { cliente_visto_at: "2026-12-16T10:07:00Z", cliente_conforme: true }),
  ];
  const a = avanceDe(lista);
  assert.deepEqual([a.conformes, a.noConformes], [2, 1], "la anulada no cuenta, y la que no contestó tampoco");
  assert.equal(loQueDijoElClienteDeLaLista(a), "El cliente dio su visto bueno en 2 y dijo «todavía no» en 1");
  assert.equal(loQueDijoElClienteDeLaLista({ conformes: 1, noConformes: 0 }), "El cliente dio su visto bueno en 1");
  assert.equal(loQueDijoElClienteDeLaLista({ conformes: 0, noConformes: 3 }), "El cliente dijo «todavía no» en 3");
  assert.equal(loQueDijoElClienteDeLaLista(avanceDe([obs(1), obs(2, "resuelta")])), "", "si no contestó nada, no se dice nada");
  // En la carátula del PDF el renglón ya dice «Cliente».
  assert.equal(loQueDijoElClienteDeLaLista(a, { corto: true }), "Dio su visto bueno en 2 y dijo «todavía no» en 1");
  assert.equal(loQueDijoElClienteDeLaLista({ conformes: 0, noConformes: 2 }, { corto: true }), "Dijo «todavía no» en 2");
  assert.equal(loQueDijoElClienteDeLaLista({}, { corto: true }), "");
  assert.deepEqual(lista.map(loQueDijoElCliente), ["Dio el visto bueno", "Dio el visto bueno", "Todavía no", "", "Dio el visto bueno"]);
  // Lo que contestó ANTES de que el punto se terminara de nuevo ya no vale: no se cuenta, y se le vuelve a preguntar.
  const deAntes = obs(6, "resuelta", { cliente_visto_at: "2026-12-16T10:00:00Z", cliente_conforme: false, resuelta_at: "2026-12-17T10:00:00Z" });
  assert.equal(loQueDijoElCliente(deAntes), "");
  assert.deepEqual([avanceDe([deAntes]).conformes, avanceDe([deAntes]).noConformes], [0, 0]);
});

// ── Por responsable ──

test("quiénes la arreglan: los del equipo y el contratista por su nombre, sin repetir", () => {
  const responsables = { 1: [{ usuario_id: 7, nombre: "Johanna" }, { usuario_id: 9, nombre: "Pedro" }] };
  assert.deepEqual(quienesLaArreglan(obs(1, "abierta", { responsable_nombre: "Johanna", responsable_externo: " Gasfitero López " }), responsables), ["Johanna", "Pedro", "Gasfitero López"]);
  // Sin la lista de responsables, vale el que quedó anotado en la observación.
  assert.deepEqual(quienesLaArreglan(obs(2, "abierta", { responsable_nombre: "Pedro" }), responsables), ["Pedro"]);
  assert.deepEqual(quienesLaArreglan(obs(3, "abierta", { responsable_nombre: "Pedro", responsable_externo: "pedro" }), {}), ["Pedro"]);
  assert.deepEqual(quienesLaArreglan(obs(4), {}), []);
  assert.deepEqual(quienesLaArreglan(null, null), []);
});

test("por responsable: la de dos personas cuenta para las dos, el contratista escrito de dos maneras es uno, primero va a quien más le falta y al final lo que no tiene a nadie", () => {
  const responsables = { 1: [{ nombre: "Johanna" }, { nombre: "Pedro" }], 2: [{ nombre: "Pedro" }], 3: [{ nombre: "Pedro" }] };
  const lista = [
    obs(1), obs(2, "resuelta"), cerrada(3),
    obs(4, "abierta", { responsable_externo: "Gasfitero  López " }), obs(5, "en_proceso", { responsable_externo: "gasfitero  lopez" }), obs(6, "abierta", { responsable_externo: "GASFITERO LÓPEZ" }),
    obs(7), cerrada(8),
    obs(9, "anulada", { responsable_externo: "Pintor" }),
  ];
  assert.deepEqual(avancePorResponsable(lista, responsables), [
    { nombre: "Gasfitero López", total: 3, faltan: 3, esperan: 0, sinCerrar: 3 },
    { nombre: "Pedro", total: 3, faltan: 1, esperan: 1, sinCerrar: 2 },
    { nombre: "Johanna", total: 1, faltan: 1, esperan: 0, sinCerrar: 1 },
    { nombre: SIN_RESPONSABLE, total: 2, faltan: 1, esperan: 0, sinCerrar: 1 },
  ]);
  assert.equal(SIN_RESPONSABLE, "Sin responsable");
  assert.deepEqual(avancePorResponsable([], {}), []);
  assert.deepEqual(avancePorResponsable([obs(1, "anulada")], {}), [], "lo cancelado no es de nadie");
  // A quien ya terminó lo suyo no le falta: espera el visto bueno hasta que el punto se cierre. «Falta» es lo mismo en toda la lista.
  assert.deepEqual(avancePorResponsable([obs(1, "verificada", { responsable_externo: "Pintor" })], {}), [{ nombre: "Pintor", total: 1, faltan: 0, esperan: 1, sinCerrar: 1 }]);
  assert.deepEqual([{ total: 5, faltan: 2, esperan: 1 }, { total: 5, faltan: 2 }, { total: 5, faltan: 0, esperan: 3 }, { total: 5 }, { total: 1 }].map(aCadaResponsableDice),
    ["faltan 2 de 5 · 1 espera visto bueno", "faltan 2 de 5", "todo terminado · 3 esperan visto bueno", "sus 5 están cerradas", "la suya está cerrada"]);
});

// ── El PDF ──

test("las filas del PDF van en el orden de su número, cada una con su primera foto de cómo estaba y de cómo quedó", () => {
  const lista = [
    obs(30, "verificada", { titulo: "Zócalo suelto", ubicacion: "Dormitorio 2", cliente_visto_at: "2026-12-17T09:00:00Z", cliente_conforme: true }),
    obs(10, "abierta", { titulo: "Fisura en la losa", detalle: "Sobre el eje 3", ubicacion: "En el plano P2DC-ARQ-101 rev B · hoja 2", fecha_limite: "2026-12-20", responsable_externo: "Albañil Ruiz" }),
    obs(20, "anulada", { titulo: "Estaba repetida" }),
  ];
  const fotos = {
    10: [{ id: 1, momento: "problema" }, { id: 2, momento: "problema" }],
    30: [{ id: 5, momento: "solucion" }, { id: 4, momento: "problema" }, { id: 6, momento: "solucion" }],
  };
  const filas = filasDeLaLista(lista, { responsables: { 30: [{ nombre: "Johanna" }] }, fotos });
  assert.deepEqual(filas.map(f => [f.numero, f.que, f.estado]), [["1", "Fisura en la losa", "Abierta"], ["2", "Estaba repetida", "Cancelada"], ["3", "Zócalo suelto", "Cerrada"]]);
  assert.deepEqual(filas[0], {
    id: 10, numero: "1", falta: true, cancelada: false, que: "Fisura en la losa", detalle: "Sobre el eje 3", donde: "En el plano P2DC-ARQ-101 rev B · hoja 2", quien: "Albañil Ruiz",
    // Su categoría (migración 524): vacía mientras nadie se la ponga. Sus reglas están en punchListCategorias.test.mjs.
    categoria: "",
    cliente: "", notaDelCliente: "", antes: { id: 1, momento: "problema" }, despues: null,
    // Su estado es uno de los cinco, con el color con que se pinta su pin en el plano; tiene fecha y le falta la hora: sigue abierta.
    estado: "Abierta", cualEstado: "abierta", color: "#C0392B", leFalta: "Falta la hora de ingreso", motivo: "",
    // Los comentarios (el «acuerdo» de la migración 520): vacíos mientras nadie los escriba. Sus reglas están en
    // punchListDesdeUnDocumento.test.mjs y en punchListUnaSolaPagina.test.mjs.
    acuerdo: "",
    // LOS DOS MOMENTOS DEL PUNTO (Hernán, 23/12/2026: «Fecha de ingreso, fecha de terminación, con hora»): el ingreso —acá tiene
    // la fecha y le falta la hora— y la terminación, vacía mientras nadie la escriba y el punto no esté terminado. Sus reglas
    // están en punchListRealizacion.test.mjs y en punchListUnaSolaPagina.test.mjs.
    ingreso: "20/12/2026", terminacion: "", terminacionSupuesta: false,
  });
  assert.deepEqual([filas[2].antes.id, filas[2].despues.id, filas[2].cliente, filas[2].quien, filas[2].color], [4, 5, "Dio el visto bueno", "Johanna", "#15803D"]);
  assert.deepEqual([filas[1].color, filas[1].cancelada, filas[1].falta], ["#6B7280", true, false], "la cancelada, en gris");
  // En las hojas de plano el pin de una cancelada no se dibuja, como en el plano: sus marcas ni se piden.
  assert.match(leer("../src/modules/observaciones/entrega/datosDeEntrega.js"), /marcasDeLaLista\(filas\.filter\(f => !f\.cancelada\)\.map\(f => f\.id\)\)/);
});

test("con «solo lo que falta» salen sin las cerradas ni las canceladas, y cada una conserva su número", () => {
  const lista = [cerrada(1), obs(2, "abierta"), obs(3, "anulada"), obs(4, "resuelta"), obs(5, "en_proceso"), obs(6, "verificada")];
  // La 6 tiene nuestro visto bueno y le falta el del cliente: todavía falta.
  assert.deepEqual(filasDeLaLista(lista, { soloLoQueFalta: true }).map(f => f.numero), ["2", "4", "5", "6"]);
  assert.deepEqual(filasDeLaLista(lista).map(f => f.numero), ["1", "2", "3", "4", "5", "6"]);
  assert.deepEqual(filasDeLaLista([cerrada(1)], { soloLoQueFalta: true }), []);
});

test("EL PDF ES UNA MATRIZ, NO UN LISTADO: una columna por cada dato, con las mismas palabras que la matriz de la pantalla, y al final las dos fotos", () => {
  // Hernán, 22/12/2026: «El formato pdf de salida, hazlo tipo matriz.. no listado»; y el 23/12/2026, al pedir la ficha sencilla: «Que el PDF
  // resultante sea una matriz». Las columnas son las de esa ficha: el ingreso y la terminación, cada uno con su fecha y su hora.
  assert.deepEqual(COLUMNAS_DE_LA_MATRIZ, ["N°", "Lo solicitado", "Ingreso", "Terminación", "Asignación", "Comentarios", "Estado", "Cómo estaba", "Cómo quedó"]);
  assert.deepEqual([COLUMNAS_DE_LA_MATRIZ[COLUMNA.numero], COLUMNAS_DE_LA_MATRIZ[COLUMNA.estado], COLUMNAS_DE_LA_MATRIZ[COLUMNA.antes], COLUMNAS_DE_LA_MATRIZ[COLUMNA.despues]], ["N°", "Estado", "Cómo estaba", "Cómo quedó"]);
  // Son las columnas de la pantalla, en el mismo orden.
  const pantalla = leer("../src/modules/observaciones/entrega/TablaParaCompletar.jsx");
  const titulos = [...(pantalla.match(/<div className="fila encabezado"[^>]*>([\s\S]*?)\n {8}<\/div>/) || [])[1].matchAll(/>([A-ZÁÉÍÓÚÑ ]+)<\/div>/g)].map(m => m[1]);
  assert.deepEqual(titulos, ["LO SOLICITADO", "INGRESO", "TERMINACIÓN", "ASIGNACIÓN", "COMENTARIOS", "CÓMO QUEDÓ"]);
  assert.deepEqual(COLUMNAS_DE_LA_MATRIZ.slice(1, 6).map(t => t.toUpperCase()), titulos.slice(0, 5));
  assert.equal(titulos.at(-1), COLUMNAS_DE_LA_MATRIZ.at(-1).toUpperCase());

  const [f] = filasDeLaLista([obs(10, "resuelta", { titulo: "Fisura en la losa", detalle: "Sobre el eje 3", ubicacion: "Planta baja", fecha_limite: "2026-12-20", responsable_externo: "Albañil Ruiz",
    cliente_visto_at: "2026-12-21T09:00:00Z", cliente_conforme: false, cliente_nota: "Se sigue viendo" })], { puntos: { 10: { hora_ingreso: "08:00:00", hora_salida: "12:30:00", acuerdo: "Se inyecta" } } });
  // Cada dato en su columna: nada apilado en una sola. El ingreso, con la fecha arriba y la hora abajo; la hora de salida ya no se pide ni sale.
  assert.deepEqual(celdasDeLaFila(f), [
    "1", "Fisura en la losa\nSobre el eje 3\nDónde: Planta baja", "20/12/2026\n08:00", "", "Albañil Ruiz", "Se inyecta",
    "Terminada\nEl cliente dice que todavía no; falta también nuestro visto bueno\n\"Se sigue viendo\"", "", "",
  ]);
  assert.equal(celdasDeLaFila(f).length, COLUMNAS_DE_LA_MATRIZ.length);
  assert.equal(estadoDeLaFila(f), celdasDeLaFila(f)[COLUMNA.estado]);
  // A la que le falta y no tiene a nadie, se le dice; a una cerrada, no.
  const asignacion = COLUMNAS_DE_LA_MATRIZ.indexOf("Asignación");
  assert.equal(celdasDeLaFila(filasDeLaLista([obs(1, "abierta", { titulo: "Falta el sello" })])[0])[asignacion], "Sin responsable");
  assert.equal(celdasDeLaFila(filasDeLaLista([cerrada(1, { titulo: "Falta el sello" })])[0])[asignacion], "");
  // El estado, con lo que le falta para pasar al que sigue; la cerrada, sola; la cancelada, con su motivo.
  assert.equal(estadoDeLaFila(filasDeLaLista([obs(1)])[0]), "Abierta\nFalta la fecha y la hora");
  assert.equal(estadoDeLaFila(filasDeLaLista([obs(1, "abierta", { fecha_limite: "2026-12-27" })], { puntos: { 1: { hora_ingreso: "08:00" } } })[0]), "Se está ejecutando");
  assert.equal(estadoDeLaFila(filasDeLaLista([obs(1, "verificada")])[0]), "Terminada\nFalta el visto bueno del cliente");
  assert.equal(estadoDeLaFila(filasDeLaLista([cerrada(1)])[0]), "Cerrada");
  assert.equal(estadoDeLaFila(filasDeLaLista([obs(1, "anulada", { cierre_nota: " El cliente la deja como está " })])[0]), "Cancelada\nMotivo: El cliente la deja como está");
  assert.equal(estadoDeLaFila(filasDeLaLista([obs(1, "anulada")])[0]), "Cancelada");
  // Al pie, qué color es cada estado: solo los que hay en esas filas.
  assert.equal(losColoresDicen(filasDeLaLista([obs(1), cerrada(2), obs(3, "anulada")])), "El número lleva el color de su estado: rojo, abierta; verde, cerrada; gris, cancelada.");
  assert.equal(losColoresDicen([]), "");

  // El dibujo: la hoja acostada, los títulos y las celdas de acá, y el estado escrito con su color.
  const pdf = leer("../src/modules/observaciones/entrega/pdfDeEntrega.js");
  assert.match(pdf, /const HOJA_DE_LA_MATRIZ = "landscape";/);
  assert.match(pdf, /new jsPDF\(\{ unit: "mm", format: "a4", orientation: HOJA_DE_LA_MATRIZ \}\)/);
  assert.match(pdf, /head: \[COLUMNAS_DE_LA_MATRIZ\],\s+body: filas\.map\(f => celdasDeLaFila\(f\)\.map\(papel\)\),/);
  assert.match(pdf, /doc\.setTextColor\(\.\.\.rgb\(f\.color\)\);/);
  // Los anchos de las columnas entran en una A4 acostada (297 mm, con 10 de margen a cada lado) y le dejan lugar a «lo solicitado».
  const anchos = (pdf.match(/const ANCHOS = \{([^}]+)\}/) || [])[1].replace(/ANCHO_DE_LA_FOTO \+ 3/g, "21").split(",").map(x => Number(x.split(":")[1]));
  assert.equal(anchos.length, COLUMNAS_DE_LA_MATRIZ.length - 1);
  assert.ok(277 - anchos.reduce((a, b) => a + b, 0) >= 50, "a «lo solicitado» le quedan 50 mm o más");
});

test("el nombre del PDF no lleva signos que un teléfono o Windows no acepten", () => {
  assert.equal(nombreDelPdfDeLaLista({ proyecto: "Casa Pérez / Cumbayá: etapa 2", hoy: "2026-12-16" }), "Lista de entrega - Casa Perez - Cumbaya- etapa 2 - 2026-12-16.pdf");
  assert.equal(nombreDelPdfDeLaLista({ proyecto: "", hoy: "2026-12-16" }), "Lista de entrega - proyecto - 2026-12-16.pdf");
  assert.match(nombreDelPdfDeLaLista({ proyecto: "x".repeat(200), hoy: "2026-12-16" }), /^Lista de entrega - x{60} - 2026-12-16\.pdf$/);
});

test("el mensaje con la lista dice cuánto falta, y si es muy largo se corta en un renglón entero", () => {
  const lista = [obs(1, "abierta", { titulo: "Fisura en la losa", ubicacion: "Planta baja", responsable_externo: "Albañil Ruiz" }), cerrada(2, { titulo: "Zócalo suelto" })];
  const filas = filasDeLaLista(lista);
  assert.equal(resumenDeLaLista({ proyecto: "Casa Pérez", fecha: "2026-12-16", cerrada: true, avance: avanceDe(lista), filas }), [
    "Lista de entrega · Casa Pérez",
    "Recorrido del 16/12/2026 · lista cerrada",
    "Falta 1 de 2",
    "",
    "1. Fisura en la losa — Abierta — Albañil Ruiz — Planta baja",
    "2. Zócalo suelto — Cerrada",
  ].join("\n"));
  const loQueFalta = resumenDeLaLista({ proyecto: "Casa Pérez", fecha: "2026-12-16", avance: avanceDe(lista), filas: filasDeLaLista(lista, { soloLoQueFalta: true }), soloLoQueFalta: true });
  assert.ok(loQueFalta.includes("Recorrido del 16/12/2026 · solo sin cerrar") && !loQueFalta.includes("Zócalo"));
  const todoListo = [cerrada(1)];
  assert.ok(resumenDeLaLista({ avance: avanceDe(todoListo), filas: filasDeLaLista(todoListo, { soloLoQueFalta: true }), soloLoQueFalta: true }).endsWith("Está todo cerrado."));
  const muchas = Array.from({ length: 80 }, (_, i) => obs(i + 1, "abierta", { titulo: `Observación número ${i + 1} con un texto largo` }));
  const largo = resumenDeLaLista({ proyecto: "Casa Pérez", avance: avanceDe(muchas), filas: filasDeLaLista(muchas) });
  assert.ok(largo.length <= 1400 + 25 && largo.endsWith("\n… (sigue en el PDF)"));
  assert.match(largo.split("\n").at(-2), /^\d+\. Observación número \d+ con un texto largo — Abierta$/, "el último renglón está entero");
});

// ── Los pines ──

test("el pin que se dibuja es el de la revisión abierta de Observaciones; si ahí no tiene, el más nuevo; la observación general no tiene lugar", () => {
  const marca = (id, observacion_id, mas = {}) => ({ id, observacion_id, documento_id: 5, revision_id: 50, hoja: 1, x: 0.5, y: 0.5, tipo: "pin", borrada_at: null, ronda: { cerrada_at: null }, ...mas });
  const pines = pinesDeLaLista([
    // La 1 pasó de la revisión cerrada a la abierta, sobre una versión nueva del plano: vale la abierta.
    marca(10, 1, { revision_id: 50, x: 0.1, ronda: { cerrada_at: "2026-12-10T00:00:00Z" } }), marca(20, 1, { revision_id: 51, x: 0.2 }),
    // La 2 quedó en dos revisiones cerradas: la más nueva.
    marca(11, 2, { hoja: 2, x: 0.3, ronda: { cerrada_at: "2026-12-01T00:00:00Z" } }), marca(15, 2, { hoja: 3, x: 0.4, ronda: { cerrada_at: "2026-12-10T00:00:00Z" } }),
    // General, borrada, sin lugar, dibujo de un cambio o sobre una foto: no son un pin en un plano.
    marca(30, 3, { tipo: "general", x: null, y: null }), marca(31, 4, { borrada_at: "2026-12-11T00:00:00Z" }), marca(32, 5, { x: null }),
    marca(33, null, { cambio_id: 9, tipo: "nube" }), marca(34, 6, { documento_id: null, foto_id: 77, tipo: "flecha" }),
    null,
  ]);
  assert.deepEqual(pines, [
    { observacion_id: 1, documento_id: 5, revision_id: 51, hoja: 1, x: 0.2, y: 0.5 },
    { observacion_id: 2, documento_id: 5, revision_id: 50, hoja: 3, x: 0.4, y: 0.5 },
  ]);
  assert.deepEqual(pinesDeLaLista(null), []);
});

test("al PDF van las hojas de los planos que la persona ve, en la versión de cada pin; una anterior, solo si su cargo las ve", () => {
  const documentos = [
    { id: 5, codigo: "P2DC-ARQ-102", titulo: "Planta alta", revision_vigente_id: 51, revisiones: [{ id: 51, revision: "B" }, { id: 50, revision: "A" }] },
    { id: 4, codigo: "P2DC-ARQ-101", titulo: "Planta baja", revision_vigente_id: 40, revisiones: [{ id: 40, revision: "A", cad: true }] },
    { id: 9, codigo: "P2DC-ARQ-20", titulo: "Detalles", revision_vigente_id: 90, revisiones: [{ id: 90, revision: "0" }] },
  ];
  const pin = (observacion_id, documento_id, revision_id, hoja = 1) => ({ observacion_id, documento_id, revision_id, hoja, x: 0.5, y: 0.5 });
  const pines = [pin(1, 5, 51, 2), pin(2, 5, 51, 1), pin(3, 5, 51, 2), pin(4, 5, 50), pin(5, 9, 90), pin(6, 4, 40), pin(7, 77, 770), pin(8, 5, 999)];
  const quien = h => [h.documento.codigo, h.revision.revision, h.hoja, h.pines.map(p => p.observacion_id)];
  // En orden de código (el 20 antes que el 101) y de hoja; los de la misma hoja, juntos. El documento 77 no lo ve; la versión 999 no existe.
  assert.deepEqual(hojasDeLaLista(pines, documentos).map(quien), [
    ["P2DC-ARQ-20", "0", 1, [5]], ["P2DC-ARQ-101", "A", 1, [6]], ["P2DC-ARQ-102", "A", 1, [4]], ["P2DC-ARQ-102", "B", 1, [2]], ["P2DC-ARQ-102", "B", 2, [1, 3]],
  ]);
  // Su cargo no ve las versiones anteriores: la hoja del pin que quedó en la rev. A no sale.
  assert.deepEqual(hojasDeLaLista(pines, documentos, { verAnteriores: false }).map(quien).map(q => q.slice(0, 3)), [
    ["P2DC-ARQ-20", "0", 1], ["P2DC-ARQ-101", "A", 1], ["P2DC-ARQ-102", "B", 1], ["P2DC-ARQ-102", "B", 2],
  ]);
  // Un CAD solo no se puede dibujar: su hoja no sale (la observación queda igual en la tabla).
  assert.deepEqual(hojasDeLaLista(pines, documentos, { seDibuja: r => !r.cad }).map(h => h.documento.codigo), ["P2DC-ARQ-20", "P2DC-ARQ-102", "P2DC-ARQ-102", "P2DC-ARQ-102"]);
  assert.deepEqual(hojasDeLaLista([], documentos), []);
  assert.deepEqual(hojasDeLaLista(pines, []), []);
});

// ── El cliente ──

test("al cliente se le dice cuántos puntos son, cuántos ya se terminaron, cuántos tienen su visto bueno y cuántos lo esperan", () => {
  const visto = { cliente_visto_at: "2026-12-17T09:00:00Z" };
  assert.deepEqual(avanceParaElCliente([obs(1), obs(2, "en_proceso"), obs(3, "resuelta"), obs(4, "verificada", { ...visto, cliente_conforme: true }), obs(5, "resuelta", { ...visto, cliente_conforme: false }), obs(6, "anulada")]),
    { total: 5, arreglados: 3, conformes: 1, esperan: 2, cancelados: 1, frase: "5 puntos · 3 terminados · 1 con tu visto bueno · 2 esperan tu visto bueno · 1 cancelado" });
  assert.equal(avanceParaElCliente([obs(1, "resuelta", { ...visto, cliente_conforme: true }), obs(2, "verificada", { ...visto, cliente_conforme: true })]).frase, "2 puntos · todos terminados · 2 con tu visto bueno");
  assert.equal(avanceParaElCliente([obs(1)]).frase, "1 punto · 0 terminados");
  assert.equal(avanceParaElCliente([obs(1, "verificada")]).frase, "1 punto · ya terminado · 1 espera tu visto bueno");
  assert.equal(avanceParaElCliente([obs(1, "anulada")]).frase, "1 punto cancelado");
  assert.equal(avanceParaElCliente([]).frase, "");
  const portal = leer("../src/portal/PortalCliente.jsx");
  assert.match(portal, /const entrega = esEntrega\(rec\) \? avanceParaElCliente\(suyas\) : null;/, "la cuenta es de lo que él ve");
  assert.match(portal, /\{entrega \? "Lista de entrega" : "Visita"\} del \{dia\(rec\.fecha\)\}/);
});

// ── En la pantalla de Observaciones ──

test("la lista de entrega es del CDE: su panel se ve solo a quien tiene el punch list", () => {
  const modulo = leer("../src/modules/observaciones/ModuloObservaciones.jsx");
  assert.match(modulo, /const conPlanos = !!puede\?\.\("cde\.ver"\);/);
  assert.match(modulo, /const conPunchList = tieneElPunchList\(puede\);/);
  assert.match(modulo, /const entregaSel = conPunchList && esEntrega\(recorridoSel\) \? recorridoSel : null;/);
  assert.match(modulo, /const PanelDeEntrega = lazy\(\(\) => import\("\.\/entrega\/PanelDeEntrega"\)\);/, "el panel se carga recién cuando se usa");
  assert.match(modulo, /\{entregaSel && \(\s*<Suspense[\s\S]{0,200}?<PanelDeEntrega key=\{entregaSel\.id\}/);
  assert.match(modulo, /numeroEnLaLista = entregaSel \? numerosDeLaLista\(deLaEntrega\) : \{\}/, "cada observación de la lista lleva su número");
});

test("en una lista de entrega no falta ningún renglón: también se ven las anotadas en un plano sin pin, y cada punto lo ve el cliente", () => {
  const recorridos = [{ id: 1, tipo: "interna" }, { id: 2, tipo: "entrega" }, { id: 3, tipo: "cliente" }];
  assert.deepEqual([esDeUnaEntrega({ recorrida_id: 2 }, recorridos), esDeUnaEntrega({ recorrida_id: "2" }, recorridos), esDeUnaEntrega({ recorrida_id: 1 }, recorridos),
    esDeUnaEntrega({ recorrida_id: 3 }, recorridos), esDeUnaEntrega({ recorrida_id: null }, recorridos), esDeUnaEntrega({ recorrida_id: 2 }, null)], [true, true, false, false, false, false]);
  // El anotado en un plano sin pin: una observación común se ve solo en la lista de su plano; un punto del punch list, también en su lista.
  const sinPin = new Set([20, 21]);
  const anotadas = [{ id: 20, recorrida_id: 1 }, { id: 21, recorrida_id: 2 }];
  for (const conPunchList of [true, false]) {
    const enObservaciones = loQueVaEnCadaPantalla(anotadas, recorridos, { conPunchList, sinPin });
    assert.deepEqual(enObservaciones.enSuPlano.map(o => o.id), [20], "la común, solo en la lista de su plano");
    assert.ok(!enObservaciones.enSuPlano.some(o => o.id === 21), "el punto nunca queda solo en la lista de su plano");
  }
  assert.deepEqual(loQueVaEnCadaPantalla(anotadas, recorridos, { punchList: true, conPunchList: true, sinPin }).observaciones.map(o => o.id), [21], "en «Punch list» está");
  assert.deepEqual(loQueVaEnCadaPantalla(anotadas, recorridos, { conPunchList: false, sinPin }).observaciones.map(o => o.id), [21], "y sin esa entrada, en Observaciones");
  const modulo = leer("../src/modules/observaciones/ModuloObservaciones.jsx");
  assert.match(modulo, /\.\.\.\(esEntrega\(rec\) \? \{ visible_cliente: true \} : \{\}\)/, "anotada desde la lista, la ve el cliente");
});

test("una lista cerrada ya no recibe puntos nuevos ni pierde los que tiene: se siguen terminando, y cerrando con sus vistos buenos", () => {
  const modulo = leer("../src/modules/observaciones/ModuloObservaciones.jsx");
  assert.match(modulo, /\? !cerradoSel && <Button variant="primary" size="sm" className="anotar"\s+onClick=\{\(\) => \(conFicha \? abrirPuntoNuevo\(\) : setNueva\(\{ \.\.\.NUEVA, recorrida_id: recorridaSel \}\)\)\}>/, "sin el botón para anotar («Punto», o «Observación»)");
  // La página de un punto nuevo tampoco lo crea: si la lista se cerró mientras estaba abierta, lo dice.
  assert.match(modulo, /if \(!rec \|\| estaCerrada\(rec\)\) return fallo\("la lista está cerrada y ya no recibe puntos\."\);/);
  assert.match(modulo, /if \(estaCerrada\(rec\)\) \{ setAviso\("Ese recorrido está cerrado: ya no recibe observaciones\."\); return; \}/, "y si el formulario ya estaba abierto, no la guarda");
  assert.match(modulo, /\{editable && !enListaCerrada\(o\) && \(\s*<button onClick=\{\(\) => \{ if \(window\.confirm\(`¿Borrar/, "de una lista cerrada no se borra: los números no se corren");
  // Desde un plano, «De qué recorrida» no ofrece las cerradas.
  assert.match(leer("../src/modules/observaciones/planos/ObservacionNueva.jsx"), /setRecorridas\(\(r\.recorridas \|\| \[\]\)\.filter\(x => !x\.cerrada_at\)\)/);
  // Cerrar no toca el estado de ninguna observación: solo anota cuándo se cerró el recorrido.
  const datos = leer("../src/modules/observaciones/entrega/datosDeEntrega.js");
  assert.match(datos, /export const cerrarLaLista = recorrido => guardarRecorrida\(recorrido\.id, \{ cerrada_at: new Date\(\)\.toISOString\(\) \}\);/);
  assert.match(datos, /export const abrirLaLista = recorrido => guardarRecorrida\(recorrido\.id, \{ cerrada_at: null \}\);/);
  // De las observaciones, ese archivo solo cuenta cuántas tiene la lista (para decirlo antes de borrarla): no las cambia.
  assert.ok(!/from\("obra_observaciones"\)\s*\.(update|insert|upsert|delete)/.test(datos), "cerrar la lista no escribe en las observaciones");
});

test("la cierra y la vuelve a abrir quien edita el proyecto, y se pregunta en la pantalla, sin la ventana del navegador", () => {
  const panel = leer("../src/modules/observaciones/entrega/PanelDeEntrega.jsx");
  assert.match(panel, /\{editable && !cerrada && !preguntando && \(/);
  assert.match(panel, /\{editable && cerrada && \(/);
  assert.match(panel, /onClick=\{\(\) => cambiar\(cerrarLaLista\)\}/);
  assert.match(panel, /onClick=\{\(\) => cambiar\(abrirLaLista\)\}/);
  assert.ok(!/window\.(confirm|prompt|alert)/.test(panel));
  assert.match(panel, /role="alertdialog"/);
});

test("el PDF de la lista usa lo mismo que el del plano: sus hojas con los pines, la ventana para mandarlo y la letra que el papel sabe escribir", () => {
  const pdf = leer("../src/modules/observaciones/entrega/pdfDeEntrega.js");
  assert.match(pdf, /import \{ hojaConMarcas, cargarImagen, papel, rgb \} from "\.\.\/planos\/exportarPlano\.js";/);
  assert.match(pdf, /imagen = await hojaConMarcas\(await plano\.hoja\(h\.hoja\), \{ marcas, ronda: null, numeros \}\);/, "el pin lleva el número de la lista, con el color de su estado de hoy");
  assert.match(pdf, /finally \{\s*for \(const plano of abiertos\.values\(\)\)/, "los planos abiertos se cierran aunque algo falle: en un iPad se comen la memoria");
  const panel = leer("../src/modules/observaciones/entrega/PanelDeEntrega.jsx");
  // Mandando lo de una sola persona (23/12/2026) lo dice; si no, lo de siempre.
  assert.match(panel, /<CompartirPlano fija\s+dice=\{mandando\.deEl \? [^\n]* : "Mandar la lista de entrega"\}/);
  const compartir = leer("../src/modules/observaciones/planos/CompartirPlano.jsx");
  assert.match(compartir, /dice = "Mandar el plano con sus observaciones"/, "el del plano sigue diciendo lo suyo");
  assert.match(compartir, /position: fija \? "fixed" : "absolute"/);
});

test("las reglas que se cargan de entrada, con Observaciones y con el enlace del cliente, no traen nada de afuera: lo del PDF viene recién con el panel", () => {
  // `observaciones.js`, la pantalla de Observaciones y el enlace del cliente usan listaDeEntrega.js. Si ese archivo
  // trajera las reglas de los planos, cada cliente que abre su enlace desde el teléfono las bajaría sin usarlas.
  const reglas = leer("../src/modules/observaciones/entrega/listaDeEntrega.js");
  // Lo único que trae son las reglas de los cinco estados, que son puras y no traen nada.
  const loQueTrae = [...reglas.matchAll(/^\s*import\s[^;]*?from "([^"]+)";/gm)].map(m => m[1]);
  assert.deepEqual(loQueTrae, ["./estadosDelPunto.js"]);
  assert.ok(!/\bimport\(/.test(reglas) && !/\brequire\(/.test(reglas), "y nada se carga a escondidas");
  const estados = leer("../src/modules/observaciones/entrega/estadosDelPunto.js");
  assert.ok(!/^\s*import\s/m.test(estados) && !/\bimport\(/.test(estados) && !/\brequire\(/.test(estados), "estadosDelPunto.js no importa nada");
  // Lo que sí las necesita está aparte, y de entrada nadie lo pide: llega con el panel, que se carga cuando hace falta.
  const filas = leer("../src/modules/observaciones/entrega/filasDeEntrega.js");
  assert.match(filas, /from "\.\.\/planos\/marcas\.js";/);
  for (const ruta of ["../src/modules/observaciones/observaciones.js", "../src/modules/observaciones/ModuloObservaciones.jsx", "../src/portal/PortalCliente.jsx"]) {
    const fuente = leer(ruta);
    assert.ok(!/entrega\/(filasDeEntrega|pdfDeEntrega|datosDeEntrega)/.test(fuente), `${ruta} no trae lo del PDF`);
    assert.ok(!/from "[^"]*entrega\/PanelDeEntrega"/.test(fuente), `${ruta} no trae el panel de entrada`);
  }
  assert.match(leer("../src/modules/observaciones/ModuloObservaciones.jsx"), /const PanelDeEntrega = lazy\(\(\) => import\("\.\/entrega\/PanelDeEntrega"\)\);/);
});

// ── Su entrada en el menú (16/12/2026) ──

const MODULO = "../src/modules/observaciones/ModuloObservaciones.jsx";

test("el punch list tiene su entrada en el menú, en Gestión técnica y detrás del permiso del CDE", () => {
  const menu = leer("../src/components/Sidebar.jsx");
  const tecnica = menu.indexOf('["GESTIÓN TÉCNICA", ['), observaciones = menu.indexOf('item("observaciones"'), suya = menu.indexOf('item("punchList"');
  assert.ok(tecnica > 0 && observaciones > tecnica && suya > observaciones, "va en Gestión técnica, debajo de Observaciones");
  assert.match(menu, /tieneElPunchList\(puede\) && item\("punchList", "Punch list", ListChecks, "Punch"\),/);
  assert.equal(menu.split('item("punchList"').length, 2, "una sola vez");
  // El nombre de la vista es de solo letras: así un aviso de error dice en qué módulo fue (avisoDeErrores.js → anotarPantalla).
  assert.match("punchList", /^[A-Za-z]{2,30}$/);
  // Y donde se prenden los permisos, «Gestión técnica (CDE)» dice que también prende esto.
  assert.match(leer("../src/lib/permisos.js"), /id: "cde\.ver", label: "Gestión técnica \(CDE\)", nota: "[^"]*el punch list \(la lista de entrega\), con su entrada en el menú/);
  // El PDF de la lista dice de dónde sale.
  assert.match(leer("../src/modules/observaciones/entrega/pdfDeEntrega.js"), /doc\.text\("FOREMAN · PUNCH LIST", m, y\);/);

  // Es la pantalla de las observaciones, abierta con `punchList`: cada punto es una observación de obra, y
  // escribirla dos veces sería tener dos lugares donde arreglar lo mismo.
  const app = leer("../src/App.jsx");
  assert.match(app, /\{conElPunchList && vista === "punchList" && \(\s+<ModuloObservaciones key="punchList" punchList currentUser=\{usuario\} users=\{users\} puede=\{puede\} nivelProyecto=\{nivelObra\}\s+abrir=\{punchListPedido\} onAbierto=\{\(\) => setPunchListPedido\(null\)\} onCambio=\{alCambiarElPunchList\} \/>/);
  assert.equal((app.match(/vista === "punchList"/g) || []).length, 1);
  const modulo = leer(MODULO);
  assert.match(modulo, /const enPunchList = !!punchList && conPunchList;/, "y adentro vuelve a mirar el permiso");
  // Sin pestañas: es una sola lista. Las de Observaciones —Planos, Fotos de avance, Para aprobar, Consultas— no van.
  assert.match(modulo, /\{!enPunchList && <div className="obs-solapas">/);
  // En «Punch list» no hay casilla de «ver también…»: se elige qué estados mirar (punchListEstados.test.mjs).
  assert.match(modulo, /\? \{ volver: "Punch list", anotar: "Punto", empezar: "Empezar el punch list", verCerradas: "" \}/);
});

test("qué va en cada entrada: en «Punch list», las listas de entrega con todos sus puntos; en «Observaciones», lo demás", () => {
  const recorridos = [{ id: 3, tipo: "entrega" }, { id: 2, tipo: "cliente" }, { id: 1, tipo: "interna" }];
  const observaciones = [
    { id: 10, recorrida_id: 1 }, { id: 11, recorrida_id: 2 }, { id: 12, recorrida_id: 3 }, { id: 13, recorrida_id: 3 },
    { id: 14, recorrida_id: null }, { id: 15, recorrida_id: 1 },
  ];
  const sinPin = new Set([13, 15]);   // anotadas en un plano, sin pin
  const ids = lista => lista.map(x => x.id);

  // En «Punch list»: solo las listas y sus puntos. Ninguno falta: tampoco el anotado en un plano sin pin.
  const enPunchList = loQueVaEnCadaPantalla(observaciones, recorridos, { punchList: true, conPunchList: true, sinPin });
  assert.deepEqual(ids(enPunchList.recorridos), [3]);
  assert.deepEqual(ids(enPunchList.observaciones), [12, 13]);
  assert.deepEqual([enPunchList.enSuPlano, enPunchList.listasAparte, enPunchList.puntosAparte], [[], [], []]);

  // En «Observaciones», para quien tiene esa entrada: los recorridos internos y con el cliente, y lo suyo.
  const enObservaciones = loQueVaEnCadaPantalla(observaciones, recorridos, { conPunchList: true, sinPin });
  assert.deepEqual(ids(enObservaciones.recorridos), [2, 1]);
  assert.deepEqual(ids(enObservaciones.observaciones), [10, 11, 14]);
  assert.deepEqual(ids(enObservaciones.enSuPlano), [15], "la que no tiene pin sigue en la lista de su plano");
  assert.deepEqual(ids(enObservaciones.listasAparte), [3], "y se sabe que el proyecto tiene punch list, para decir dónde está");
  assert.deepEqual(ids(enObservaciones.puntosAparte), [12, 13]);

  // Quien NO tiene «Punch list» lo sigue viendo todo en Observaciones: si no, el responsable de un punto que no
  // tiene el permiso del CDE no tendría dónde subir su foto ni marcarlo resuelto.
  const sinLaEntrada = loQueVaEnCadaPantalla(observaciones, recorridos, { conPunchList: false });
  assert.deepEqual(ids(sinLaEntrada.recorridos), [3, 2, 1]);
  assert.deepEqual(ids(sinLaEntrada.observaciones), [10, 11, 12, 13, 14, 15]);
  assert.deepEqual([sinLaEntrada.listasAparte, sinLaEntrada.puntosAparte], [[], []]);

  // Nada se pierde: lo que no está en una pantalla está en la otra, o en la lista de su plano.
  const juntas = [...ids(enPunchList.observaciones), ...ids(enObservaciones.observaciones), ...ids(enObservaciones.enSuPlano)].sort();
  assert.deepEqual(juntas, ids(observaciones).sort());
  // Con datos rotos no se cae.
  assert.deepEqual(loQueVaEnCadaPantalla(null, undefined).observaciones, []);
  assert.deepEqual(loQueVaEnCadaPantalla([null, { id: 1 }], [null], { conPunchList: true, sinPin: "roto" }).observaciones, [{ id: 1 }]);

  // La pantalla lo decide con esa regla, y pide las fotos solo de lo que muestra.
  const modulo = leer(MODULO);
  assert.match(modulo, /const va = loQueVaEnCadaPantalla\(r\.observaciones, rec\.recorridas, \{ punchList: enPunchList, conPunchList, sinPin \}\);/);
  assert.match(modulo, /const susFotos = Object\.fromEntries\(deAca\.filter\(o => r\.fotos\[o\.id\]\?\.length\)\.map\(o => \[o\.id, r\.fotos\[o\.id\]\]\)\);/);
  // Las listas van como las reparte esa regla; una y su copia, del mismo día, por su nombre (migración 525).
  assert.match(modulo, /const enOrden = enOrdenDeNombre\(va\.recorridos\);\s+setRecorridas\(enOrden\);/);
});

test("al empezar un recorrido en Observaciones ya no se ofrece «Entrega»: es interno o con el cliente; el punch list se empieza desde su entrada", () => {
  const modulo = leer(MODULO);
  assert.match(modulo, /Object\.entries\(TIPOS_RECORRIDA\)\.filter\(\(\[id\]\) => id !== ENTREGA\)\.map\(/, "a nadie, tampoco con el permiso del CDE");
  assert.ok(!/id !== ENTREGA \|\|/.test(modulo));
  // En «Punch list» el tipo no se elige: es una lista de entrega, se escriba lo que se escriba en el formulario.
  assert.match(modulo, /\{!enPunchList && <div style=\{\{ display: "flex", gap: 6 \}\}>\s+\{Object\.entries\(TIPOS_RECORRIDA\)/);
  assert.match(modulo, /const res = await crearRecorrida\(lead, enPunchList \? \{ \.\.\.nuevaRec, tipo: ENTREGA \} : nuevaRec, currentUser\);/);
  assert.match(modulo, /\}\}>\{enPunchList \? "Empezar la lista" : "Empezar la recorrida"\}<\/Button>/);
  // Un proyecto sin punch list lo dice, y dice qué tocar (16/12/2026: «no veo nada nuevo»). Con el formulario
  // ya abierto ese cartel no va: el formulario dice lo mismo.
  assert.match(modulo, /<div>Este proyecto todavía no tiene punch list\.<\/div>/);
  assert.match(modulo, /\{!lista\.length && enPunchList && !\(nuevaRec && cargado && !recorridas\.length\) && \(\s+<div className="punch-list-vacio"/);
  // La casilla «Ver también las cerradas» es de Observaciones. En «Punch list», cuando la lista tiene algún punto, se elige qué estados mirar.
  assert.match(modulo, /\{!enPunchList && \(\s+<label/);
  assert.match(modulo, /\{enPunchList && deLaEntrega\.length > 0 && \(\(\) => \{/);
  assert.match(modulo, /<Button variant="primary" size="sm" onClick=\{empezarUna\}><Plus size=\{13\} \/> Empezar el punch list<\/Button>/);
});

test("en «Punch list» siempre hay una lista elegida —la más nueva que sigue abierta— y no hay «Todas»", () => {
  // Llegan del más nuevo al más viejo (observaciones.js → cargarRecorridas).
  assert.equal(listaQueSeAbre([{ id: 5, tipo: "entrega", cerrada_at: "2026-12-10T10:00:00Z" }, { id: 4, tipo: "cliente" }, { id: 3, tipo: "entrega" }, { id: 2, tipo: "entrega" }]).id, 3);
  assert.equal(listaQueSeAbre([{ id: 5, tipo: "entrega", cerrada_at: "x" }, { id: 3, tipo: "entrega", cerrada_at: "y" }]).id, 5, "todas cerradas: la más nueva");
  assert.equal(listaQueSeAbre([{ id: 4, tipo: "cliente" }, { id: 1, tipo: "interna" }]), null, "sin ninguna lista, ninguna");
  assert.equal(listaQueSeAbre(null), null);
  const modulo = leer(MODULO);
  // Al cargar: la que se estaba mirando, si sigue estando; si no, la que toca.
  assert.match(modulo, /if \(enPunchList\) setRecorridaSel\(sel => \(enOrden\.some\(x => x\.id === sel\) \? sel : listaQueSeAbre\(enOrden\)\?\.id \?\? null\)\);/);
  // Cuánto falta, el PDF, mandarla y cerrarla son de UNA lista: no hay «Todas», y tocar la elegida no la suelta.
  assert.match(modulo, /\{!enPunchList && \(\s+<button onClick=\{\(\) => setRecorridaSel\(null\)\}/);
  assert.match(modulo, /setRecorridaSel\(recorridaSel === rec\.id && !enPunchList \? null : rec\.id\); \}\}/);
  // Otra visita es otra lista: se empieza desde ahí mismo. Y su formulario se abre ARRIBA del panel de la lista
  // elegida: debajo no se veía, y el botón parecía no hacer nada.
  assert.match(modulo, /\{enPunchList && puedeAnotar && !nuevaRec && \(\s+<button onClick=\{empezarUna\} className="otra-lista"/);
  const formulario = modulo.indexOf("{nuevaRec && ("), panel = modulo.indexOf("<PanelDeEntrega key={entregaSel.id}"), fichas = modulo.indexOf('className="otra-lista"');
  assert.ok(fichas > 0 && formulario > fichas && panel > formulario, "las listas, el formulario y recién después el panel");
  assert.equal(modulo.split("{nuevaRec && (").length, 2, "el formulario está una sola vez");
  // Las cuentas de arriba son las de la lista que se mira; los números grandes los dice su panel.
  assert.match(modulo, /const r = resumenObservaciones\(enPunchList \? deLaEntrega : observaciones\);/);
  assert.match(modulo, /\{!enPunchList && <div style=\{\{ display: "flex", gap: 16, flexWrap: "wrap", background: colors\.bg/);
});

test("mientras carga el proyecto, «Punch list» no ofrece empezar una lista: tocarlo antes de que aparezca la que ya hay abriría otra", () => {
  const modulo = leer(MODULO);
  assert.match(modulo, /const cargado = cargadoDe != null && cargadoDe === lead\?\.id;/);
  assert.match(modulo, /\{!cargado \? "Cargando…" : !recorridas\.length \? \(/, "el botón del medio sale recién cuando se sabe que no hay ninguna");
  // Arriba no hay otro igual: en «Punch list» ese lugar es de «Punto», que anota en la lista elegida.
  assert.match(modulo, /: !enPunchList && <Button variant="primary" size="sm"\s+(?:\/\/[^\n]*\s+)*onClick=\{empezarUna\}>/);
  assert.equal((modulo.match(/Empezar el punch list<\/Button>/g) || []).length, 1, "un solo botón para empezarlo");
  // Al entrar a un proyecto, lo cargado deja de valer; y lo que llega tarde, de la obra de la que ya se salió, no pisa lo de esta.
  assert.match(modulo, /setAparte\(\{ listas: \[\], puntos: \[\] \}\); setCargadoDe\(null\);/);
  assert.match(modulo, /const sigue = \(\) => aLaVista\.current === lead\.id;/);
  assert.match(modulo, /const rec = await cargarRecorridas\(lead\.id\);\s+if \(!sigue\(\)\) return;/);
  assert.match(modulo, /setCargadoDe\(lead\.id\);/);
});

test("la lista de proyectos de «Punch list» dice cuáles tienen uno y cuánto les falta, sumando sus listas", () => {
  // Como llega de la base un punto cerrado: terminado, con nuestro visto bueno y con el del cliente.
  const CERRADO = { estado: "verificada", resuelta_at: "2026-12-16T15:00:00Z", visible_cliente: true, cliente_visto_at: "2026-12-17T09:00:00Z", cliente_conforme: true };
  const listas = [{ id: 1, lead_id: 7 }, { id: 2, lead_id: 7 }, { id: 3, lead_id: 9 }, { id: 4, lead_id: 11 }, { id: 5, lead_id: null }, null];
  const puntos = [
    { recorrida_id: 1, estado: "abierta" }, { recorrida_id: 1, ...CERRADO }, { recorrida_id: 2, estado: "resuelta" }, { recorrida_id: 2, estado: "anulada" },
    { recorrida_id: 3, ...CERRADO }, { recorrida_id: 99, estado: "abierta" }, { recorrida_id: null, estado: "abierta" }, null,
  ];
  const de = punchListPorProyecto(listas, puntos);
  assert.deepEqual(Object.keys(de).sort(), ["11", "7", "9"], "un proyecto sin lista no está");
  assert.deepEqual([de[7].listas, de[7].dice, de[7].completo], [2, "Falta 1 de 3 · 1 espera visto bueno", false], "sus dos listas juntas; lo terminado espera el visto bueno y lo cancelado no cuenta");
  // Con nuestro visto bueno y sin el del cliente no está completo: espera el visto bueno. Si el punto no se le muestra al cliente, alcanza con el nuestro.
  const sinElDelCliente = punchListPorProyecto([{ id: 1, lead_id: 7 }], [{ recorrida_id: 1, estado: "verificada", visible_cliente: true }])[7];
  assert.deepEqual([sinElDelCliente.dice, sinElDelCliente.completo], ["Todo terminado · 1 espera visto bueno", false]);
  assert.equal(punchListPorProyecto([{ id: 1, lead_id: 7 }], [{ recorrida_id: 1, estado: "verificada", visible_cliente: false }])[7].dice, "Completo · 1 punto");
  assert.deepEqual([de[9].dice, de[9].completo], ["Completo · 1 punto", true]);
  assert.deepEqual([de[11].dice, de[11].completo], ["Sin puntos todavía", false]);
  assert.deepEqual(punchListPorProyecto(null, null), {});
  // Si los puntos no se pudieron leer, se dice que tiene lista y nada más: un «faltan» a medias sería mentira.
  assert.deepEqual([punchListPorProyecto(listas, [], { sinPuntos: true })[7].dice, punchListPorProyecto(listas, puntos, { sinPuntos: true })[9].completo], ["Tiene punch list", false]);
  const dice = (faltan, total) => enLaListaDeProyectosDice({ total, faltan });
  assert.deepEqual([dice(7, 32), dice(1, 32), dice(0, 32), dice(0, 1), dice(0, 0), enLaListaDeProyectosDice(null)],
    ["Faltan 7 de 32", "Falta 1 de 32", "Completo · 32 puntos", "Completo · 1 punto", "Sin puntos todavía", "Sin puntos todavía"]);
  // Lo que vio Hernán el 25/12/2026: 40 actividades, 15 ya terminadas, y decía «Faltan 40 de 40».
  assert.equal(enLaListaDeProyectosDice({ total: 40, faltan: 25, esperan: 15 }), "Faltan 25 de 40 · 15 esperan visto bueno");
  assert.equal(enLaListaDeProyectosDice({ total: 40, faltan: 0, esperan: 40 }), "Todo terminado · 40 esperan visto bueno");

  const modulo = leer(MODULO);
  // Arriba van los que ya tienen punch list; y hasta que llega la cuenta no se dice que ninguno tiene.
  assert.match(modulo, /const conLista = enPunchList \? proyectos\.filter\(l => deCada\[l\.id\]\) : \[\];/);
  assert.match(modulo, /\{enPunchList && !conLista\.length && deCadaProyecto && \(/);
  assert.match(modulo, /const \[deCadaProyecto, setDeCadaProyecto\] = useState\(null\);/);
  // Se vuelve a pedir al salir de un proyecto: lo que se anotó o se verificó adentro cambia la cuenta.
  assert.match(modulo, /const enLaLista = enPunchList && !lead;/);
  assert.match(modulo, /\}, \[enLaLista\]\);/);
});

test("lo que «Punch list» lee de la base: solo lee, recorridos de tipo entrega, y se carga recién cuando se usa", () => {
  const datos = leer("../src/modules/observaciones/entrega/datosDelPunchList.js");
  assert.ok(!/\.(insert|update|delete|upsert|rpc)\(/.test(datos), "no escribe nada");
  assert.match(datos, /from\("obra_recorridas"\)\.select\("id,lead_id"\)\.eq\("tipo", ENTREGA\)/);
  // De cada punto, lo que hace falta para saber si está cerrado: su estado y lo que contestó el cliente.
  assert.match(datos, /from\("obra_observaciones"\)\.select\("id,recorrida_id,estado,resuelta_at,visible_cliente,cliente_visto_at,cliente_conforme"\)\.in\("recorrida_id", tanda\)/);
  assert.match(datos, /from\("obra_recorridas"\)\.select\("id"\)\.eq\("tipo", ENTREGA\)\.in\("id", tanda\)/);
  assert.match(datos, /\.range\(desde, desde \+ MIL - 1\)/, "de a mil: la base no entrega más por vez");
  assert.match(datos, /if \(p\.error\) return \{ listas: l\.filas, puntos: \[\], sinPuntos: true \};/);
  // No tiene tablas propias ni toca las del CDE: los recorridos y las observaciones están desde antes.
  assert.deepEqual([...new Set([...datos.matchAll(/from\("([a-z_]+)"\)/g)].map(m => m[1]))].sort(), ["obra_observaciones", "obra_recorridas"]);
  // Ninguna de las dos pantallas lo trae de entrada.
  const modulo = leer(MODULO), app = leer("../src/App.jsx");
  for (const fuente of [modulo, app]) assert.ok(!/^import [^;]*datosDelPunchList/m.test(fuente));
  assert.match(modulo, /import\("\.\/entrega\/datosDelPunchList"\)\s+\.then\(m => m\.punchListsDeTodos\(\)\)/);
  assert.match(app, /import\("\.\/modules\/observaciones\/entrega\/datosDelPunchList"\)\s+\.then\(m => m\.cualesSonListas\(enRecorrido\)\)/);
});

test("los puntos que alguien tiene a su cargo se cuentan en «Punch list» y no en Observaciones; sin esa entrada, siguen en Observaciones", () => {
  const mias = [{ id: 1, recorrida_id: 5, prioridad: "urgente" }, { id: 2, recorrida_id: 6 }, { id: 3, recorrida_id: null }, { id: 4, recorrida_id: 5 }];
  const ids = lista => lista.map(o => o.id);
  const con = repartirLasMias(mias, [5], true);
  assert.deepEqual([ids(con.observaciones), ids(con.puntos)], [[2, 3], [1, 4]]);
  assert.deepEqual(ids(repartirLasMias(mias, ["5"], true).puntos), [1, 4], "el número de la lista puede llegar como texto");
  const sin = repartirLasMias(mias, [5], false);
  assert.deepEqual([ids(sin.observaciones), sin.puntos], [[1, 2, 3, 4], []], "sin la entrada, todas donde las ve");
  assert.deepEqual(repartirLasMias(mias, [], true).puntos, [], "si no se pudo saber cuáles son de un punch list, quedan todas en Observaciones");
  assert.deepEqual(repartirLasMias(null, null, true), { observaciones: [], puntos: [] });

  // En el tablero son dos avisos, y cada uno lleva a donde se resuelve.
  // (Acá, sin saber cuántas hay entre todos: se dicen las suyas. Con el total, punchListCuantoFalta.test.mjs.)
  const avisos = avisosDelTablero({ observaciones: con.observaciones, punchList: con.puntos });
  const deObservaciones = avisos.find(a => a.clave === "observaciones"), delPunchList = avisos.find(a => a.clave === "punch-list");
  assert.deepEqual([deObservaciones.cuenta, deObservaciones.vista], [2, "observaciones"]);
  assert.deepEqual([delPunchList.cuenta, delPunchList.vista, delPunchList.modulo, delPunchList.tono, delPunchList.texto, delPunchList.detalle],
    [2, "punchList", "Punch list", "peligro", "actividades de punch list a tu cargo, por resolver", "1 urgente"]);
  assert.deepEqual(avisosDelTablero({ punchList: [{ prioridad: "media" }] }).map(a => [a.texto, a.tono, a.detalle]), [["actividad de punch list a tu cargo, por resolver", "atencion", ""]]);
  assert.ok(!avisosDelTablero({ observaciones: [{}] }).some(a => a.clave === "punch-list"), "sin puntos no hay aviso");

  const app = leer("../src/App.jsx");
  assert.match(app, /const mias = repartirLasMias\(misObs, listasMias, conElPunchList\);/);
  assert.match(app, /observaciones: puede\("observaciones\.ver"\) \? mias\.observaciones : \[\],\s+punchList: mias\.puntos,\s+punchListPorResolver,/);
  // El número al lado de «Punch list», en el menú: todas las que están por resolver; las suyas van al lado (25/12/2026).
  assert.match(app, /punchList: numeroDelPunchList\(punchListPorResolver, mias\.puntos\.length\),/);
  // Cuáles de sus recorridos son un punch list se pregunta SOLO para quien tiene esa entrada y tiene algo a su cargo
  // en un recorrido: para los demás no hay un pedido más al entrar. Y va antes de la pantalla de ingreso.
  assert.match(app, /const conElPunchList = tieneElPunchList\(crearPuede\(usuario, permisos, permisosUsuario\)\);/);
  assert.ok(app.indexOf("const conElPunchList =") < app.indexOf("if (!usuario) return <LoginScreen"), "se calcula antes de la pantalla de ingreso: lo usa un hook");
  assert.match(app, /const enRecorrido = conElPunchList \? misObs\.map\(o => o\.recorrida_id\)\.filter\(id => id != null\) : \[\];\s+if \(!enRecorrido\.length\) \{ setListasMias\(antes => \(antes\.length \? \[\] : antes\)\); return undefined; \}/);
  assert.equal((app.match(/cualesSonListas\(/g) || []).length, 1);
  assert.ok(app.indexOf("cualesSonListas(") < app.indexOf("if (!usuario) return <LoginScreen"), "los hooks van antes de la pantalla de ingreso");
  assert.match(leer("../src/modules/observaciones/observaciones.js"), /\.select\("id,titulo,estado,prioridad,lead_id,ubicacion,fecha_limite,recorrida_id"\)/, "las que tiene encima traen de qué recorrido son");
});

test("en Observaciones, a quien tiene «Punch list» se le dice que el del proyecto está en su entrada, y cómo ir", () => {
  // «cerrada» es un punto terminado, con nuestro visto bueno y con el del cliente.
  const p = (...estados) => estados.map((estado, i) => (estado === "cerrada" ? cerrada(i + 1) : { id: i + 1, estado }));
  assert.equal(elPunchListDeAcaDice([]), "Este proyecto tiene punch list, todavía sin puntos.");
  assert.equal(elPunchListDeAcaDice(p("abierta", "resuelta", "cerrada", "anulada")), "El punch list de este proyecto tiene 3 puntos: falta 1 y 1 espera visto bueno.");
  assert.equal(elPunchListDeAcaDice(p("abierta", "en_proceso", "resuelta", "resuelta")), "El punch list de este proyecto tiene 4 puntos: faltan 2 y 2 esperan visto bueno.");
  // Con todo terminado no falta nada por resolver: lo que queda es el visto bueno.
  assert.equal(elPunchListDeAcaDice(p("resuelta", "resuelta", "cerrada")), "El punch list de este proyecto tiene 3 puntos: están todos terminados y 2 esperan visto bueno.");
  assert.equal(elPunchListDeAcaDice(p("resuelta")), "El punch list de este proyecto tiene 1 punto: está terminado y espera visto bueno.");
  assert.equal(elPunchListDeAcaDice(p("abierta", "cerrada")), "El punch list de este proyecto tiene 2 puntos: falta 1.");
  assert.equal(elPunchListDeAcaDice(p("abierta")), "El punch list de este proyecto tiene 1 punto: falta 1.");
  assert.equal(elPunchListDeAcaDice(p("cerrada", "cerrada")), "El punch list de este proyecto está completo: sus 2 puntos están cerrados.");
  assert.equal(elPunchListDeAcaDice(p("cerrada")), "El punch list de este proyecto está completo: su punto está cerrado.");

  const modulo = leer(MODULO);
  assert.match(modulo, /\{!enPunchList && conPunchList && aparte\.listas\.length > 0 && \(\s+<div className="el-punch-list-esta-aparte"/, "solo si el proyecto tiene uno, y solo a quien tiene la entrada");
  assert.match(modulo, /<span>\{elPunchListDeAcaDice\(aparte\.puntos\)\} Se ve en «Punch list», en el menú\.<\/span>/);
  assert.match(modulo, /<button onClick=\{\(\) => onPunchList\(\{ leadId: lead\.id \}\)\}/);
  // Quien llega a un punto desde otro lado —su consulta— va a «Punch list», a la lista de ese punto.
  assert.match(modulo, /else if \(aparte\.puntos\.some\(es\) && onPunchList\) \{ setBuscada\(null\); onPunchList\(\{ leadId: lead\.id, observacionId: buscada \}\); \}/);
  assert.match(modulo, /setRecorridaSel\(enPunchList \? o\.recorrida_id : null\); setSolapa\("observaciones"\); setAbierta\(o\.id\); setBuscada\(null\);/);
  assert.match(modulo, /if \(!enPunchList \|\| !abrir \|\| cargando\) return;/);
  assert.match(leer("../src/App.jsx"), /onPunchList=\{conElPunchList \? pedido => \{ setPunchListPedido\(pedido\); setVista\("punchList"\); \} : null\} \/>/);
});

// ── Quién lo ve: el punch list tiene su interruptor (Hernán, 22/12/2026: «el punch list lo debe ver el
//    residente como opción en ajustes… ¿crees que deba ver todo el CDE?») ──

test("el punch list lo abre «Gestión técnica (CDE)» o su interruptor propio: alcanza con cualquiera de los dos", () => {
  const con = (...prendidos) => permiso => prendidos.includes(permiso);
  assert.equal(PERMISO_DEL_CDE, "cde.ver");
  assert.equal(PERMISO_DEL_PUNCH_LIST, "cde.punchList");
  assert.equal(tieneElPunchList(con()), false, "sin ninguno, no: de fábrica están los dos apagados");
  assert.equal(tieneElPunchList(con("cde.ver")), true, "«Gestión técnica (CDE)» lo sigue abriendo, como siempre");
  assert.equal(tieneElPunchList(con("cde.punchList")), true, "y su interruptor lo abre sin lo demás");
  assert.equal(tieneElPunchList(con("cde.ver", "cde.punchList")), true);
  assert.equal(tieneElPunchList(con("observaciones.ver", "cde.anteriores", "cde.aprobar")), false, "ver Observaciones no es tener el punch list");
  // El Director puede todo: `puede` le contesta que sí a cualquier permiso.
  assert.equal(tieneElPunchList(() => true), true);
  // Sin a quién preguntarle, no.
  assert.equal(tieneElPunchList(null), false);
  assert.equal(tieneElPunchList(undefined), false);
  // Y contesta sí o no, nada más.
  assert.equal(tieneElPunchList(permiso => (permiso === "cde.punchList" ? 1 : undefined)), true);
});

test("el interruptor del punch list está en Ajustes, debajo de «Gestión técnica (CDE)», y nace apagado para todos los cargos", () => {
  const permisos = leer("../src/lib/permisos.js");
  const delCde = permisos.indexOf('{ id: "cde.ver", label: "Gestión técnica (CDE)"'), suyo = permisos.indexOf('{ id: "cde.punchList", sangria: true, label: "…o solo el punch list"');
  const siguiente = permisos.indexOf('{ id: "cde.aprobar"');
  assert.ok(delCde > 0 && suyo > delCde && siguiente > suyo, "justo debajo, antes de los de Documentos");
  assert.match(permisos, /id: "cde\.punchList", sangria: true, label: "…o solo el punch list", nota: "La lista de entrega, con su entrada en el menú y el plano donde está marcado cada punto, sin lo demás de la gestión técnica\./);
  // No está en ningún POR_DEFECTO: lo que no está, es apagado. Se le prende a un cargo o a una persona.
  assert.equal(permisos.split('"cde.punchList"').length, 2, "nombrado una sola vez: en la lista de interruptores");
  assert.equal(permisos.split('"cde.ver"').length, 2, "igual que el del CDE entero");
  // «Gestión técnica (CDE)» sigue diciendo que también prende el punch list.
  assert.match(permisos, /id: "cde\.ver", label: "Gestión técnica \(CDE\)", nota: "[^"]*el punch list \(la lista de entrega\), con su entrada en el menú/);
});

test("con solo el punch list se ve su entrada y nada más del CDE: ni Documentos, ni Materiales, ni Consultas, ni la pestaña «Planos»", () => {
  const menu = leer("../src/components/Sidebar.jsx");
  assert.match(menu, /import \{ tieneElPunchList \} from "\.\.\/modules\/observaciones\/entrega\/listaDeEntrega";/);
  assert.match(menu, /tieneElPunchList\(puede\) && item\("punchList", "Punch list", ListChecks, "Punch"\),/);
  // Las demás entradas del CDE siguen detrás de «Gestión técnica (CDE)», y ninguna otra parte del menú mira el interruptor nuevo.
  assert.match(menu, /puede\("cde\.ver"\) && item\("documentos", "Documentos", FolderOpen, "Docs"\),/);
  assert.match(menu, /puede\("cde\.ver"\) && item\("materiales", "Materiales", PackageCheck, "Material\."\),/);
  assert.match(menu, /puede\("cde\.ver"\) && !puede\("observaciones\.ver"\) && item\("consultas", "Consultas", MessageCircleQuestion, "Consultas"\),/);
  assert.equal((menu.match(/tieneElPunchList\(/g) || []).length, 1);

  // En la app: la vista del punch list y el paso desde Observaciones, con la regla nueva; lo demás del CDE, con `cde.ver`.
  const app = leer("../src/App.jsx");
  assert.match(app, /import \{ repartirLasMias, tieneElPunchList, punchListPorProyecto, porResolverEnTotal, numeroDelPunchList \} from "\.\/modules\/observaciones\/entrega\/listaDeEntrega";/);
  assert.match(app, /\{conElPunchList && vista === "punchList" && \(/);
  assert.match(app, /\{puede\("cde\.ver"\) && vista === "materiales" && \(/);
  assert.match(app, /\{puede\("cde\.ver"\) && vista === "documentos" && \(/);
  assert.match(app, /consultas=\{puede\("cde\.ver"\) \? \{/, "las consultas al diseñador siguen siendo del CDE entero");
  assert.match(app, /const conElCde = crearPuede\(usuario, permisos, permisosUsuario\)\("cde\.ver"\);/, "y sus números del menú también");

  // En la pantalla: «tiene el punch list» y «tiene los planos» son dos preguntas distintas.
  const modulo = leer(MODULO);
  assert.match(modulo, /const conPlanos = !!puede\?\.\("cde\.ver"\);/);
  assert.match(modulo, /const conPunchList = tieneElPunchList\(puede\);/);
  assert.match(modulo, /const enPunchList = !!punchList && conPunchList;/);
  assert.match(modulo, /const conConsultas = conPlanos && !!consultas;/, "sin el CDE entero no hay consultas");
  assert.match(modulo, /\.\.\.\(conPlanos \? \[\["planos", "Planos"\]\] : \[\]\)/, "ni pestaña «Planos»");
  assert.match(modulo, /\{solapa === "planos" && conPlanos && \(/);
  assert.match(modulo, /if \(conPlanos && !enPunchList && r\.observaciones\.length\) \{/);
  // La regla que reparte lo de cada entrada recibe quién tiene la del punch list, no quién tiene los planos.
  assert.match(modulo, /\}, \[lead\?\.id, conPlanos, conPunchList, enPunchList, onCambio\]\);/);
});

test("quien tiene solo el punch list ve en cada punto el plano donde está marcado, y su panel no le nombra la pestaña «Planos»", () => {
  const modulo = leer(MODULO);
  assert.match(modulo, /\{\(conPlanos \|\| enPunchList\) && \(\s+<Suspense fallback=\{null\}>\s+<EnElPlano observacion=\{o\}/);
  assert.match(modulo, /verAnteriores=\{verAnteriores\} conPlanos=\{conPlanos\} puntos=\{deLosPuntos\.puntos\} onCambio=/, "el panel de la lista sabe si esta persona tiene la pestaña «Planos»");
  const panel = leer("../src/modules/observaciones/entrega/PanelDeEntrega.jsx");
  assert.match(panel, /verAnteriores = true, conPlanos = true,\s+deQuien = null, onDeQuien = null, onCambio, onBorrada, listas = \[\], onDuplicada \}\) \{/);
  assert.match(panel, /`Cada cosa que se anote acá es un punto de la lista\.\$\{conPlanos \? " También se puede anotar desde un plano —en Observaciones, pestaña «Planos»—, eligiendo esta lista en «De qué recorrida»\." : ""\}`/);
  // Una revisión reemplazada la sigue viendo solo quien tiene «Documentos: revisiones anteriores».
  assert.match(modulo, /const verAnteriores = currentUser\?\.role === "owner" \|\| !!puede\?\.\("cde\.anteriores"\);/);
});

test("quien tiene solo el punch list ve sus puntos en «Punch list», no en Observaciones; y quien no tiene ninguno de los dos, en Observaciones", () => {
  const recorridos = [{ id: 1, tipo: "interna" }, { id: 2, tipo: "entrega" }];
  const observaciones = [{ id: 10, recorrida_id: 1 }, { id: 11, recorrida_id: 2 }, { id: 12, recorrida_id: null }];
  const soloPunchList = permiso => permiso === "cde.punchList";
  const sinNada = () => false;
  // En Observaciones, con la entrada: el punto del punch list está aparte.
  const conEntrada = loQueVaEnCadaPantalla(observaciones, recorridos, { conPunchList: tieneElPunchList(soloPunchList) });
  assert.deepEqual(conEntrada.observaciones.map(o => o.id), [10, 12]);
  assert.deepEqual(conEntrada.recorridos.map(r => r.id), [1]);
  assert.deepEqual(conEntrada.puntosAparte.map(o => o.id), [11]);
  assert.deepEqual(conEntrada.listasAparte.map(r => r.id), [2]);
  // En «Punch list»: solo la lista y su punto.
  const enSuEntrada = loQueVaEnCadaPantalla(observaciones, recorridos, { punchList: true, conPunchList: tieneElPunchList(soloPunchList) });
  assert.deepEqual(enSuEntrada.observaciones.map(o => o.id), [11]);
  assert.deepEqual(enSuEntrada.recorridos.map(r => r.id), [2]);
  // Sin ninguno de los dos, todo en Observaciones, como un recorrido más.
  const sinEntrada = loQueVaEnCadaPantalla(observaciones, recorridos, { conPunchList: tieneElPunchList(sinNada) });
  assert.deepEqual(sinEntrada.observaciones.map(o => o.id), [10, 11, 12]);
  assert.deepEqual(sinEntrada.puntosAparte, []);
  // Y sus pendientes se cuentan donde los encuentra.
  const mias = [{ id: 10, recorrida_id: 1 }, { id: 11, recorrida_id: 2 }];
  assert.deepEqual(repartirLasMias(mias, [2], tieneElPunchList(soloPunchList)).puntos.map(o => o.id), [11]);
  assert.deepEqual(repartirLasMias(mias, [2], tieneElPunchList(sinNada)).puntos, []);
});
