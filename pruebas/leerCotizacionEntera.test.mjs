import test from "node:test";
import assert from "node:assert/strict";
import {
  libroComoTexto, noEntraElTexto, LIMITE_DE_LETRAS, conComillasEscapadas, jsonDeRubros,
  empalmar, pedidoDeSeguir, pedirLectura, leerEnPartes, avisoDeIncompleta,
} from "../src/modules/presupuestos/leerCotizacionEntera.js";

// LEER UNA COTIZACIÓN ENTERA, AUNQUE SEA LARGA.
//
// Hernán, 2/12/2026: «Subir cotización» falló con la cotización eléctrica y
// electrónica de un proveedor —un Excel de tres hojas y noventa rubros— y la
// pantalla mostró «Error parseando respuesta de NOVA» con un JSON a medio
// escribir. Medido con su archivo: el Excel se cortaba a 15.000 letras (medía
// 18.128, quedaban 43 renglones afuera) y nadie miraba si la respuesta se
// había cortado. Estas pruebas son para que una cotización larga no vuelva a
// leerse a medias sin que se note.

// ── El papel, como texto ──────────────────────────────────────────────────

// Un Excel de mentira: solo lo que libroComoTexto le pide a la librería.
const XLSX = { utils: { sheet_to_csv: hoja => hoja } };
const libro = hojas => ({ SheetNames: Object.keys(hojas), Sheets: hojas });

test("el Excel va entero: lo que pasa de 15.000 letras también llega", () => {
  const renglon = i => `${i},Punto de tomacorriente doble polarizado 110V con tubería EMT,u,${i},12.50,${(i * 12.5).toFixed(2)}`;
  const electricas = Array.from({ length: 200 }, (_, i) => renglon(i + 1)).join("\n");
  const electronicas = Array.from({ length: 200 }, (_, i) => renglon(i + 201)).join("\n") + "\n,TOTAL ELECTRONICAS,,,,12345.60";
  const texto = libroComoTexto(XLSX, libro({ ELECTRICAS: electricas, ELECTRONICAS: electronicas }));
  assert.ok(texto.length > 15000, "el caso tiene que pasar el tope viejo");
  assert.ok(texto.includes(renglon(400)), "el último rubro de la última hoja");
  assert.ok(texto.includes("TOTAL ELECTRONICAS,,,,12345.60"), "y su total, que estaba al final");
});

test("cada hoja va con su nombre, para que un resumen no se confunda con el detalle", () => {
  const texto = libroComoTexto(XLSX, libro({ RESUMEN: "A,Red de bajo voltaje,100", "INSTALACIONES ELECTRICAS": "1,Acometida,ml,70,10,700" }));
  assert.equal(texto, "--- hoja: RESUMEN ---\nA,Red de bajo voltaje,100\n\n--- hoja: INSTALACIONES ELECTRICAS ---\n1,Acometida,ml,70,10,700");
});

test("los renglones vacíos y las comas de relleno del final no se mandan; las de adentro sí", () => {
  const hoja = ",,,,,,\n1,Acometida,,ml,70,,,,\n   ,  ,\n\n2,Tablero,,u,1,350.00,";
  assert.equal(libroComoTexto(XLSX, libro({ H: hoja })), "--- hoja: H ---\n1,Acometida,,ml,70\n2,Tablero,,u,1,350.00");
});

test("una hoja vacía no ocupa lugar", () => {
  assert.equal(libroComoTexto(XLSX, libro({ Hoja1: "1,a", Hoja2: ",,,\n,," })), "--- hoja: Hoja1 ---\n1,a");
});

test("un texto que no entra no se corta: se dice y no se lee", () => {
  assert.equal(noEntraElTexto("x".repeat(LIMITE_DE_LETRAS)), null);
  const aviso = noEntraElTexto("x".repeat(LIMITE_DE_LETRAS + 1));
  assert.match(aviso, /No se leyó nada/);
  assert.match(aviso, /en partes/);
});

// ── La respuesta ──────────────────────────────────────────────────────────

test("una respuesta entera y bien escrita se lee tal cual", () => {
  const r = jsonDeRubros('```json\n{"proveedor":"A","rubros":[{"descripcion":"Cable","cantidad":2,"precio_unitario":3.5}],"subtotal":7}\n```');
  assert.equal(r.cortado, false);
  assert.equal(r.datos.rubros.length, 1);
  assert.equal(r.datos.subtotal, 7);
});

test("las pulgadas sin escapar no tiran la lectura, y el texto queda como estaba", () => {
  const mal = '{"proveedor":"A","rubros":['
    + '{"descripcion":"Monitor 42" LED con soporte","unidad":"u","cantidad":2,"precio_unitario":450.5,"base":null},'
    + '{"descripcion":"Tubería EMT de 3/4"","unidad":"ml","cantidad":120,"precio_unitario":3.2,"base":7},'
    + '{"descripcion":"Rack de 19": incluye bandeja, 2" de separación","unidad":"u","cantidad":1,"precio_unitario":980,"base":null}'
    + '],"subtotal":2265,"iva":null,"total":null}';
  assert.throws(() => JSON.parse(mal), "el caso tiene que ser un JSON inválido");
  const r = jsonDeRubros(mal);
  assert.equal(r.cortado, false, "llegó entera: no hay que pedir más");
  assert.deepEqual(r.datos.rubros.map(x => x.descripcion), [
    'Monitor 42" LED con soporte', 'Tubería EMT de 3/4"', 'Rack de 19": incluye bandeja, 2" de separación',
  ]);
  assert.equal(r.datos.rubros[1].base, 7);
  assert.equal(r.datos.subtotal, 2265);
});

test("las comillas que ya venían escapadas no se tocan", () => {
  const bien = '{"rubros":[{"descripcion":"Tubo de 1\\" y codo","cantidad":1}]}';
  assert.equal(conComillasEscapadas(bien), bien);
  assert.equal(jsonDeRubros(bien).datos.rubros[0].descripcion, 'Tubo de 1" y codo');
});

test("un salto de línea adentro de una descripción tampoco la tira", () => {
  const r = jsonDeRubros('{"rubros":[{"descripcion":"Tablero\nde distribución","cantidad":1,"precio_unitario":10}]}');
  assert.equal(r.datos.rubros[0].descripcion, "Tablero\nde distribución");
});

test("cortada a la mitad: quedan los rubros que llegaron completos y se sabe que falta", () => {
  const r = jsonDeRubros('{"proveedor":"A","rubros":[{"descripcion":"Uno","cantidad":1,"precio_unitario":10},{"descripcion":"Dos","cantidad":2,"precio_unitario":20},{"descripcion":"Tres","cant');
  assert.equal(r.cortado, true);
  assert.deepEqual(r.datos.rubros.map(x => x.descripcion), ["Uno", "Dos"]);
  assert.equal(r.datos.proveedor, "A");
});

test("cortada y con pulgadas: igual se conserva todo lo que llegó completo", () => {
  const r = jsonDeRubros('{"rubros":[{"descripcion":"Tubo 1" EMT","cantidad":1,"precio_unitario":10},{"descripcion":"Codo 1" EMT","cantidad":2,"precio_unitario":2},{"descripcion":"Caja 4" x 4"');
  assert.equal(r.cortado, true);
  assert.deepEqual(r.datos.rubros.map(x => x.descripcion), ['Tubo 1" EMT', 'Codo 1" EMT']);
});

test("lo que no es una lectura de rubros no se inventa", () => {
  assert.deepEqual(jsonDeRubros("No pude leer el documento."), { datos: null, cortado: false });
  assert.deepEqual(jsonDeRubros(""), { datos: null, cortado: false });
  assert.deepEqual(jsonDeRubros('{"mensaje":"sin rubros"}'), { datos: null, cortado: false });
});

// ── El empalme ────────────────────────────────────────────────────────────

const rubro = (i, extra = {}) => ({ descripcion: `Rubro ${i}`, unidad: "u", cantidad: i, precio_unitario: 10 + i, ...extra });
const serie = (desde, hasta) => Array.from({ length: hasta - desde + 1 }, (_, k) => rubro(desde + k));

test("la parte nueva que empieza repitiendo los últimos: esos no entran dos veces", () => {
  assert.deepEqual(empalmar(serie(1, 10), serie(9, 15)), serie(11, 15));
  assert.deepEqual(empalmar(serie(1, 10), serie(10, 12)), serie(11, 12));
});

test("la parte nueva que sigue justo donde quedó entra entera", () => {
  assert.deepEqual(empalmar(serie(1, 10), serie(11, 20)), serie(11, 20));
});

test("si NOVA volvió a empezar desde el primero, entra solo lo que faltaba", () => {
  assert.deepEqual(empalmar(serie(1, 10), serie(1, 25)), serie(11, 25));
  assert.deepEqual(empalmar(serie(1, 10), serie(1, 10)), []);
});

test("si volvió a empezar y no repitió lo mismo, no se sabe dónde empalma: no entra nada", () => {
  const otra = [rubro(1), rubro(2), rubro(3, { precio_unitario: 999 }), rubro(4), rubro(11)];
  assert.deepEqual(empalmar(serie(1, 10), otra), []);
});

test("el mismo material cotizado en dos capítulos son dos rubros: no se saca por repetido", () => {
  const tubo = { descripcion: "Tubería EMT 3/4\"", unidad: "ml", cantidad: 50, precio_unitario: 3.2 };
  const viejos = [rubro(1), tubo, rubro(3), rubro(4)];
  const nuevos = [rubro(5), tubo, rubro(7)];
  assert.deepEqual(empalmar(viejos, nuevos), nuevos);
});

test("el pedido de seguir nombra los últimos rubros y los números que ya se usaron", () => {
  const texto = pedidoDeSeguir([rubro(1), rubro(2), rubro(3), rubro(4)], { de: "de la BASE", numeros: [5, 5, null, 12, "x"].filter(x => x != null) });
  assert.match(texto, /Ya tengo los primeros 4 rubros/);
  assert.ok(!texto.includes("- Rubro 1 |"), "el primero ya no hace falta");
  assert.match(texto, /- Rubro 2 \| cantidad 2 \| precio unitario 12\n- Rubro 3 .*\n- Rubro 4 /);
  assert.match(texto, /numeros de la BASE ya los usaste.*: 5, 12\./);
  assert.equal(pedidoDeSeguir([]), "");
  assert.ok(!pedidoDeSeguir([rubro(1)], { de: "de FILA", numeros: [] }).includes("de FILA"));
});

// ── La lectura por partes ─────────────────────────────────────────────────

/**
 * Una NOVA de mentira con un papel de `total` rubros. Contesta el JSON de
 * siempre y, como la de verdad, lo corta donde se le acaba el techo.
 */
function novaDeMentira(total, { letrasPorToken = 3, repite = 0, pulgadas = false, sorda = false } = {}) {
  const todos = Array.from({ length: total }, (_, i) => ({
    descripcion: pulgadas && i % 7 === 3 ? `Tubería EMT de 3/4" tramo ${i + 1}` : `Rubro número ${i + 1} de la cotización del proveedor`,
    unidad: "u", cantidad: i + 1, precio_unitario: 10 + i, precio_pvp: null, precio_descuento: null, base: i % 5 === 0 ? i + 1 : null,
  }));
  const pedidos = [];
  const pedir = async cuerpo => {
    pedidos.push(cuerpo);
    const texto = cuerpo.messages[0].content.map(b => b.text || "").join("\n");
    const ya = sorda ? 0 : Number((texto.match(/Ya tengo los primeros (\d+) rubros/) || [])[1] || 0);
    let json = JSON.stringify({ proveedor: "Eléctricos S.A.", rubros: todos.slice(Math.max(0, ya - repite)), subtotal: 1000, iva: 150, total: 1150 });
    if (pulgadas) json = json.replace(/\\"/g, '"');
    const caben = cuerpo.max_tokens * letrasPorToken;
    return json.length > caben ? { texto: json.slice(0, caben), cortado: true } : { texto: json, cortado: false };
  };
  return { pedir, pedidos, todos };
}
const papel = { type: "text", text: "Excel (cada hoja con su nombre):\n\n--- hoja: ELECTRICAS ---\n1,Acometida" };
const contenidoPara = sigue => [papel, { type: "text", text: "Extrae todos los rubros." + sigue }];
const usados = rs => ({ de: "de la BASE", numeros: rs.map(x => x.base).filter(x => x != null) });

test("una cotización corta se lee en un solo pedido, como siempre", async () => {
  const nova = novaDeMentira(12);
  const r = await leerEnPartes({ contenidoPara, modelo: "el-modelo", maxTokens: 8000, pedir: nova.pedir, usados });
  assert.equal(nova.pedidos.length, 1);
  assert.equal(nova.pedidos[0].model, "el-modelo");
  assert.equal(nova.pedidos[0].max_tokens, 8000);
  // El papel va marcado para que Anthropic lo guarde; lo demás, igual.
  assert.deepEqual(nova.pedidos[0].messages[0].content, [{ ...papel, cache_control: { type: "ephemeral" } }, contenidoPara("")[1]]);
  // Y se le pide al servidor que corte a tiempo (api/_novaATiempo.js).
  assert.equal(nova.pedidos[0].porPartes, true);
  assert.equal(r.incompleta, false);
  assert.equal(r.partes, 1);
  assert.deepEqual(r.leido.rubros, nova.todos);
  assert.equal(r.leido.proveedor, "Eléctricos S.A.");
  assert.equal(r.leido.subtotal, 1000);
});

test("noventa rubros que no entran en una respuesta: se leen los noventa, en orden y sin repetir", async () => {
  const nova = novaDeMentira(90);
  const pasos = [];
  const r = await leerEnPartes({ contenidoPara, modelo: "m", maxTokens: 1500, pedir: nova.pedir, usados, onPaso: p => pasos.push(p) });
  assert.ok(r.partes > 1, "tiene que haber pedido la continuación");
  assert.equal(r.incompleta, false);
  assert.deepEqual(r.leido.rubros, nova.todos);
  assert.equal(r.leido.proveedor, "Eléctricos S.A.");
  assert.deepEqual([r.leido.subtotal, r.leido.iva, r.leido.total], [1000, 150, 1150], "los totales llegan con la última parte");
  assert.match(pasos[0], /van \d+ rubros leídos, sigo con lo que falta \(parte 2\)/);
  // Cada pedido manda el papel entero otra vez, y dice desde dónde seguir.
  nova.pedidos.forEach(p => assert.deepEqual(p.messages[0].content[0], { ...papel, cache_control: { type: "ephemeral" } }));
  assert.match(nova.pedidos[1].messages[0].content[1].text, /CONTINUACION/);
  assert.match(nova.pedidos[1].messages[0].content[1].text, /numeros de la BASE ya los usaste.*: 1, 6, 11/);
});

test("si al seguir repite los últimos que ya había dado, no quedan dos veces", async () => {
  const nova = novaDeMentira(90, { repite: 2 });
  const r = await leerEnPartes({ contenidoPara, modelo: "m", maxTokens: 1500, pedir: nova.pedir, usados });
  assert.deepEqual(r.leido.rubros, nova.todos);
});

test("con pulgadas sin escapar y cortada: igual se leen todos", async () => {
  const nova = novaDeMentira(60, { pulgadas: true });
  const r = await leerEnPartes({ contenidoPara, modelo: "m", maxTokens: 1500, pedir: nova.pedir, usados });
  assert.equal(r.incompleta, false);
  assert.deepEqual(r.leido.rubros, nova.todos);
});

test("si NOVA no avanza, se frena: queda lo leído y se avisa que el papel seguía", async () => {
  // Una NOVA que no hace caso y contesta siempre lo mismo, cortado en el mismo lugar.
  const nova = novaDeMentira(90, { sorda: true });
  const r = await leerEnPartes({ contenidoPara, modelo: "m", maxTokens: 1500, pedir: nova.pedir, usados });
  assert.equal(nova.pedidos.length, 2, "una vuelta sin nada nuevo alcanza para frenar");
  assert.equal(r.incompleta, true);
  assert.ok(r.leido.rubros.length > 0 && r.leido.rubros.length < 90);
  assert.deepEqual(r.leido.rubros, nova.todos.slice(0, r.leido.rubros.length));
  assert.match(avisoDeIncompleta(r.leido.rubros.length), /no llegó al final/);
});

test("hay un máximo de partes, y lo que no se alcanzó a leer se dice", async () => {
  const nova = novaDeMentira(300);
  const r = await leerEnPartes({ contenidoPara, modelo: "m", maxTokens: 1500, pedir: nova.pedir, usados, partes: 3 });
  assert.equal(nova.pedidos.length, 3);
  assert.equal(r.incompleta, true);
  assert.deepEqual(r.leido.rubros, nova.todos.slice(0, r.leido.rubros.length));
});

test("si el techo no alcanza ni para el primer rubro, no se carga nada y se dice", async () => {
  const pedir = async () => ({ texto: '{"proveedor":"A","rubros":[{"descripcion":"Acometida prin', cortado: true });
  const r = await leerEnPartes({ contenidoPara, modelo: "m", pedir });
  assert.match(r.error, /sin espacio/);
  assert.equal(r.leido, undefined);
});

test("si el servidor corta por tiempo, se pide de a partes más chicas y se sigue", async () => {
  const nova = novaDeMentira(40);
  const techos = [];
  const pedir = async cuerpo => {
    techos.push(cuerpo.max_tokens);
    if (cuerpo.max_tokens > 4000) return { porTiempo: true };
    return nova.pedir({ ...cuerpo, max_tokens: 900 });
  };
  const pasos = [];
  const r = await leerEnPartes({ contenidoPara, modelo: "m", maxTokens: 16000, pedir, usados, onPaso: p => pasos.push(p) });
  assert.deepEqual(techos.slice(0, 3), [16000, 8000, 4000]);
  assert.ok(techos.slice(3).every(t => t === 4000), "el techo que funcionó se queda para las partes que siguen");
  assert.deepEqual(r.leido.rubros, nova.todos);
  assert.match(pasos[0], /cortó la lectura por tiempo/);
});

test("si el servidor corta por tiempo también con el techo más chico, se dice y no se carga nada", async () => {
  let veces = 0;
  const r = await leerEnPartes({ contenidoPara, modelo: "m", maxTokens: 8000, pedir: async () => { veces++; return { porTiempo: true }; } });
  assert.equal(veces, 2, "8000 y 4000: no se insiste más");
  assert.match(r.error, /tardó más de un minuto/);
});

test("una respuesta que no se puede leer se pide otra vez; a la segunda entra", async () => {
  const respuestas = ["Claro, acá va la cotización que pediste.", '{"proveedor":"A","rubros":[{"descripcion":"Uno","cantidad":1,"precio_unitario":5}]}'];
  const pedidos = [];
  const pasos = [];
  const pedir = async cuerpo => { pedidos.push(cuerpo); return { texto: respuestas[pedidos.length - 1], cortado: false }; };
  const r = await leerEnPartes({ contenidoPara, modelo: "m", pedir, onPaso: p => pasos.push(p) });
  assert.equal(r.leido.rubros.length, 1);
  assert.match(pedidos[1].messages[0].content[1].text, /no fue un JSON valido/);
  assert.match(pasos[0], /se lo pido otra vez/);
});

test("dos respuestas que no se pueden leer: un error en palabras, no el JSON crudo", async () => {
  const r = await leerEnPartes({ contenidoPara, modelo: "m", pedir: async () => ({ texto: "No puedo ayudar con eso.", cortado: false }) });
  assert.match(r.error, /dos veces algo que no se pudo leer/);
  assert.ok(!r.error.includes("{"));
});

test("un JSON mal escrito que NOVA dio por terminado no se toma por cortado sin volver a pedirlo", async () => {
  // Terminó de escribir (no la cortó el techo) y el JSON no cierra: la segunda
  // vez lo escribe bien, y no hace falta pedir ninguna continuación.
  const mal = '{"proveedor":"A","rubros":[{"descripcion":"Uno","cantidad":1,"precio_unitario":5},{"descripcion":"Dos", "cantidad": 2 "precio_unitario": 7}]}';
  const bien = '{"proveedor":"A","rubros":[{"descripcion":"Uno","cantidad":1,"precio_unitario":5},{"descripcion":"Dos","cantidad":2,"precio_unitario":7}]}';
  let veces = 0;
  const r = await leerEnPartes({ contenidoPara, modelo: "m", pedir: async () => ({ texto: veces++ ? bien : mal, cortado: false }) });
  assert.equal(veces, 2);
  assert.equal(r.incompleta, false);
  assert.equal(r.leido.rubros.length, 2);
});

test("un error de NOVA se devuelve tal cual, sin más pedidos", async () => {
  let veces = 0;
  const r = await leerEnPartes({ contenidoPara, modelo: "m", pedir: async () => { veces++; return { error: "Tu sesión venció. Volvé a entrar a FOREMAN." }; } });
  assert.equal(veces, 1);
  assert.equal(r.error, "Tu sesión venció. Volvé a entrar a FOREMAN.");
});

// ── Hablar con NOVA ───────────────────────────────────────────────────────

const respuesta = (status, data) => async () => ({ res: { ok: status < 400, status }, data });

test("la respuesta que cortó el techo se reconoce, y el texto se busca después del razonamiento", async () => {
  const data = { stop_reason: "max_tokens", content: [{ type: "thinking", thinking: "…" }, { type: "text", text: '{"rubros":[' }] };
  assert.deepEqual(await pedirLectura({}, respuesta(200, data)), { texto: '{"rubros":[', cortado: true });
  const entera = { stop_reason: "end_turn", content: [{ type: "text", text: "{}" }] };
  assert.deepEqual(await pedirLectura({}, respuesta(200, entera)), { texto: "{}", cortado: false });
});

test("el corte del servidor por tiempo no es un error: es para pedir de a menos", async () => {
  for (const estado of [504, 408, 524, 502]) assert.deepEqual(await pedirLectura({}, respuesta(estado, null)), { porTiempo: true });
});

test("los errores llegan en palabras", async () => {
  assert.match((await pedirLectura({}, respuesta(401, { error: "Tu sesión venció. Vuelve a entrar a FOREMAN." }))).error, /sesión venció/);
  assert.match((await pedirLectura({}, respuesta(413, null))).error, /pesa demasiado/);
  assert.match((await pedirLectura({}, respuesta(429, { error: { message: "rate limit" } }))).error, /límite de pedidos/);
  assert.match((await pedirLectura({}, respuesta(400, { type: "error", error: { message: "prompt is too long" } }))).error, /NOVA no pudo leerla: prompt is too long/);
  assert.match((await pedirLectura({}, respuesta(500, null))).error, /El servidor falló leyendo el archivo \(500\)/);
  assert.match((await pedirLectura({}, async () => { throw new Error("Failed to fetch"); })).error, /No se pudo hablar con NOVA: Failed to fetch/);
  // Lo que dice el iPad (Hernán, 9/12/2026): se explica qué hacer.
  assert.match((await pedirLectura({}, async () => { throw new TypeError("Load failed"); })).error, /Load failed\. Se cortó la conexión mientras leía\. .*sin bloquear el iPad/);
});
