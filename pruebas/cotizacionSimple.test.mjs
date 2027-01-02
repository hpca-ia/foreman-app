// La cotización simple del proyecto (migración 244): sus cuentas, sus reglas,
// el correo que le llega al cliente y cómo está puesta en la pantalla.
// Hernán, 29/12/2026: «hay veces que se debe mandar cotizaciones muy simples…
// algo de pocas líneas… Luego esa misma aprobada puede pasar a una orden de cambio».
// Todos los datos son inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

process.env.SUPABASE_SECRET_KEY = "sb_secret_de_prueba";
process.env.RESEND_API_KEY = "re_de_prueba";
delete process.env.VERCEL_ENV;
delete process.env.SUPABASE_URL;

const R = await import("../src/modules/controlObra/cotizacionSimple.js");
const { default: avisoDeCotizacion, correoDeLaCotizacion, totalesDeLaCotizacion, esRutaDelPdf: rutaDelServidor, TOPE_DEL_ADJUNTO } = await import("../api/_aviso-cotizacion.js");
const leer = ruta => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");

const cot = (mas = {}) => ({ id: 7, obra_id: 3, numero: 3, titulo: "Mesón adicional en la cocina", para_quien: "Cliente Inventado", para_correo: "cliente@prueba.invalid",
  fecha: "2026-12-29", validez_dias: 15, iva_pct: 15, nota: null, estado: "borrador", enviada_at: null, orden_cambio_id: null, ...mas });
const LINEAS = [
  { id: 1, cotizacion_id: 7, orden: 1, descripcion: "Mesón de granito", unidad: "m", cantidad: 2.5, precio_unitario: 120 },
  { id: 2, cotizacion_id: 7, orden: 2, descripcion: "Instalación", unidad: "glb", cantidad: 1, precio_unitario: 85.555 },
  { id: 3, cotizacion_id: 7, orden: 3, descripcion: "   ", unidad: "", cantidad: 4, precio_unitario: 1000 },   // a medio escribir: no cuenta
];

test("su número es propio: COT-01, COT-02… y el que sigue es el mayor más uno", () => {
  assert.equal(R.codigoDe({ numero: 3 }), "COT-03");
  assert.equal(R.codigoDe({ numero: 12 }), "COT-12");
  assert.equal(R.siguienteNumero([]), 1);
  assert.equal(R.siguienteNumero([{ numero: 1 }, { numero: 4 }, { numero: 2 }]), 5);
});

test("las cuentas: cada línea al centavo, el IVA sobre el subtotal, y una línea sin descripción no cuenta", () => {
  assert.equal(R.totalDeLinea(LINEAS[0]), 300);
  assert.equal(R.totalDeLinea(LINEAS[1]), 85.56);
  assert.deepEqual(R.totales(LINEAS, 15), { subtotal: 385.56, iva: 57.83, total: 443.39 });
  assert.deepEqual(R.totales(LINEAS, 0), { subtotal: 385.56, iva: 0, total: 385.56 });
  assert.deepEqual(R.totales([], 15), { subtotal: 0, iva: 0, total: 0 });
  assert.equal(R.lineasQueValen(LINEAS).length, 2);
});

test("el servidor hace las mismas cuentas que la pantalla", () => {
  for (const [lineas, iva] of [[LINEAS, 15], [LINEAS, 0], [LINEAS, 12], [[{ descripcion: "x", cantidad: 3, precio_unitario: 0.335 }], 15], [[], 15]]) {
    assert.deepEqual(totalesDeLaCotizacion(lineas, iva), R.totales(lineas, iva));
  }
});

test("hasta cuándo vale, y cuándo se dice que venció", () => {
  assert.equal(R.valeHasta(cot()), "2027-01-13");
  assert.equal(R.valeHasta(cot({ validez_dias: 0 })), "");
  assert.equal(R.vencida(cot({ estado: "enviada" }), "2027-01-13"), false);
  assert.equal(R.vencida(cot({ estado: "enviada" }), "2027-01-14"), true);
  // Solo la que espera respuesta: un borrador o una ya contestada no «vencen».
  assert.equal(R.vencida(cot({ estado: "borrador" }), "2027-02-01"), false);
  assert.equal(R.vencida(cot({ estado: "aprobada" }), "2027-02-01"), false);
});

test("el botón dice qué falta en vez de apagarse callado", () => {
  assert.equal(R.queFalta(cot(), LINEAS), "");
  assert.match(R.queFalta(cot({ titulo: " " }), LINEAS), /Falta el título/);
  assert.match(R.queFalta(cot(), []), /Falta al menos una línea/);
  assert.match(R.queFalta(cot(), [LINEAS[2]]), /Falta al menos una línea/);
  assert.match(R.queFalta(cot(), [LINEAS[0], { descripcion: "Sin precio", cantidad: 1, precio_unitario: 0 }]), /La línea 2 no tiene cantidad o precio/);
  assert.equal(R.queFaltaParaElCorreo(cot(), LINEAS), "");
  assert.match(R.queFaltaParaElCorreo(cot({ para_correo: "no es un correo" }), LINEAS), /Falta el correo del cliente/);
  // Primero lo de siempre: sin título, no se pregunta por el correo.
  assert.match(R.queFaltaParaElCorreo(cot({ titulo: "", para_correo: "" }), LINEAS), /Falta el título/);
});

test("qué se puede hacer en cada estado", () => {
  assert.deepEqual(R.quePuede(cot()), { editar: true, mandar: true, responder: true, deshacer: false, pasar: false, borrar: true });
  // Lo que el cliente ya vio no se borra, pero se corrige mientras no conteste.
  assert.deepEqual(R.quePuede(cot({ estado: "enviada", enviada_at: "2026-12-29T15:00:00Z" })), { editar: true, mandar: true, responder: true, deshacer: false, pasar: false, borrar: false });
  assert.deepEqual(R.quePuede(cot({ estado: "borrador", enviada_at: "2026-12-29T15:00:00Z" })).borrar, false);
  assert.deepEqual(R.quePuede(cot({ estado: "aprobada" })), { editar: false, mandar: false, responder: false, deshacer: true, pasar: true, borrar: false });
  assert.deepEqual(R.quePuede(cot({ estado: "no_aprobada" })), { editar: false, mandar: false, responder: false, deshacer: true, pasar: false, borrar: false });
  // Ya es una orden de cambio: no se pasa dos veces ni se deshace la respuesta.
  assert.deepEqual(R.quePuede(cot({ estado: "aprobada", orden_cambio_id: 9 })), { editar: false, mandar: false, responder: false, deshacer: false, pasar: false, borrar: false });
  // Quien no arma órdenes de cambio solo mira.
  assert.ok(Object.values(R.quePuede(cot(), false)).every(v => v === false));
});

test("aprobada, pasa a orden de cambio con las mismas líneas y dice de dónde sale", () => {
  const plan = R.paraLaOrdenDeCambio(cot({ estado: "aprobada", resuelta_at: "2026-12-30T15:00:00Z", resuelta_nota: "Lo confirmó por WhatsApp." }), LINEAS);
  assert.equal(plan.datos.titulo, "Mesón adicional en la cocina");
  assert.equal(plan.datos.tipo, "Requerimiento cliente");
  assert.equal(plan.datos.justificacion, "Sale de la cotización COT-03, que el cliente aprobó el 30 de diciembre de 2026. Lo confirmó por WhatsApp.");
  assert.deepEqual(plan.lineas, [
    { tipo: "aumenta", clase: "nuevo", descripcion: "Mesón de granito", unidad: "m", cantidad: 2.5, precio_unitario: 120, orden: 1 },
    { tipo: "aumenta", clase: "nuevo", descripcion: "Instalación", unidad: "glb", cantidad: 1, precio_unitario: 85.555, orden: 2 },
  ]);
});

test("lo que va escrito al mandarla, y el nombre del PDF", () => {
  assert.equal(R.tituloDelEnvio(cot(), "Casa Inventada"), "Cotización COT-03 · Casa Inventada · Mesón adicional en la cocina");
  assert.equal(R.mensajeDelEnvio(cot(), LINEAS, "Casa Inventada"),
    "Cliente Inventado: le enviamos la cotización COT-03 del proyecto Casa Inventada: Mesón adicional en la cocina.\nTotal: $443,39 (incluye IVA 15 %).\nVale hasta el 13 de enero de 2027.");
  assert.equal(R.mensajeDelEnvio(cot({ para_quien: "", iva_pct: 0, validez_dias: 0 }), LINEAS, ""),
    "Le enviamos la cotización COT-03: Mesón adicional en la cocina.\nTotal: $385,56.");
  assert.equal(R.nombreDelPdf(cot(), "Casa Ñandú / Norte"), "Cotizacion COT-03 - Casa Nandu Norte.pdf");
  assert.equal(R.nombreDelPdf(cot(), ""), "Cotizacion COT-03.pdf");
});

test("la lista: la más nueva arriba, cada una con sus líneas en orden, y de cuál salió una orden", () => {
  const lista = R.conSusLineas([cot({ id: 7, numero: 3 }), cot({ id: 8, numero: 4, orden_cambio_id: 21 })],
    [{ id: 5, cotizacion_id: 7, orden: 2 }, { id: 4, cotizacion_id: 7, orden: 1 }, { id: 6, cotizacion_id: 8, orden: 1 }]);
  assert.deepEqual(lista.map(c => c.numero), [4, 3]);
  assert.deepEqual(lista[1].lineas.map(l => l.id), [4, 5]);
  assert.equal(R.cotizacionDeLaOrden(21, lista).id, 8);
  assert.equal(R.cotizacionDeLaOrden(22, lista), null);
});

// ── El correo al cliente ──

test("el correo: las líneas, el total, hasta cuándo vale y a quién le llega la respuesta", () => {
  const { asunto, html } = correoDeLaCotizacion({ cotizacion: cot({ titulo: "Mesón <nuevo>", nota: "Entrega en 10 días." }), lineas: LINEAS, proyecto: "Casa Inventada", quien: { nombre: "Persona <Inventada>" } });
  assert.equal(asunto, "Cotización COT-03 · Casa Inventada · Mesón <nuevo>");
  const texto = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  assert.match(texto, /Cliente Inventado:/);
  assert.match(texto, /Mesón de granito 2,5 m \$120,00 \$300,00/);
  assert.match(texto, /Subtotal \$385,56 IVA 15 % \$57,83 TOTAL \$443,39/);
  assert.match(texto, /Esta cotización vale hasta el 13 de enero de 2027\./);
  assert.match(texto, /Entrega en 10 días\./);
  assert.match(texto, /El PDF va adjunto/);
  // Lo escrito a mano no rompe el correo.
  assert.ok(html.includes("Mesón &lt;nuevo&gt;") && html.includes("Persona &lt;Inventada&gt;") && !html.includes("<nuevo>"));
  // La línea a medio escribir no sale.
  assert.ok(!texto.includes("1.000,00"));
  const sinIva = correoDeLaCotizacion({ cotizacion: cot({ iva_pct: 0, validez_dias: 0, para_quien: "" }), lineas: LINEAS }).html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  assert.match(sinIva, /Buen día:/);
  assert.match(sinIva, /TOTAL \$385,56 Los precios no incluyen IVA\./);
  assert.ok(!sinIva.includes("Subtotal") && !sinIva.includes("vale hasta"));
});

const contesta = (status, cuerpo) => ({ ok: status < 300, status, json: async () => cuerpo, text: async () => JSON.stringify(cuerpo) });
let tablas, correos, quienEntra, cambios;
function base(mas = {}) {
  correos = []; cambios = [];
  tablas = {
    usuarios: [{ id: 2, nombre: "Admin de Prueba", email: "admin@prueba.invalid" }],
    cotizaciones_simples: [cot({ estado: "borrador", ...mas })],
    cotizacion_simple_lineas: LINEAS.map(l => ({ ...l })),
    obras: [{ id: 3, nombre: "Obra Inventada", lead_id: 28 }], leads: [{ id: 28, nombre: "Casa Inventada" }],
  };
}
globalThis.fetch = async (url, op = {}) => {
  const u = new URL(url);
  if (u.hostname === "api.resend.com") { correos.push(JSON.parse(op.body)); return contesta(200, { id: "re_1" }); }
  if (u.pathname === "/auth/v1/user") return quienEntra ? contesta(200, { app_metadata: { usuario_id: quienEntra } }) : contesta(401, {});
  const tabla = u.pathname.replace("/rest/v1/", "");
  let filas = tablas[tabla] || [];
  for (const [k, v] of u.searchParams) {
    if (["select", "order", "limit"].includes(k)) continue;
    if (v.startsWith("eq.")) filas = filas.filter(f => String(f[k]) === v.slice(3));
    else if (v.startsWith("in.(")) { const s = v.slice(4, -1).split(","); filas = filas.filter(f => s.includes(String(f[k]))); }
  }
  if (op.method === "PATCH") { const c = JSON.parse(op.body); cambios.push({ tabla, c, filas: filas.length }); filas.forEach(f => Object.assign(f, c)); }
  return contesta(200, filas.map(f => ({ ...f })));
};
const PDF = Buffer.from("%PDF-1.4 inventado").toString("base64");
async function pedir(body, quien = 2) {
  quienEntra = quien;
  const res = { status(c) { this.codigo = c; return this; }, json(d) { this.cuerpo = d; return this; } };
  await avisoDeCotizacion({ method: "POST", headers: { authorization: "Bearer x" }, body }, res);
  return res;
}

test("el servidor la manda solo al correo guardado, con el PDF adjunto, y la deja «enviada»", async () => {
  base();
  const r = await pedir({ cotizacionId: 7, pdf: PDF, nombre: "Cotizacion COT-03 - Casa Inventada.pdf", para: "otro@prueba.invalid" });
  assert.deepEqual(r.cuerpo, { ok: true, correo: "cliente@prueba.invalid", comoFue: "adjunto" });
  assert.equal(correos.length, 1);
  // De la pantalla no llega ninguna dirección: un «para» de más se ignora.
  assert.deepEqual(correos[0].to, ["cliente@prueba.invalid"]);
  assert.equal(correos[0].subject, "Cotización COT-03 · Casa Inventada · Mesón adicional en la cocina");
  assert.deepEqual(correos[0].attachments, [{ filename: "Cotizacion COT-03 - Casa Inventada.pdf", content: PDF }]);
  // La respuesta del cliente le llega a quien la mandó.
  assert.deepEqual(correos[0].reply_to, ["admin@prueba.invalid"]);
  assert.equal(tablas.cotizaciones_simples[0].estado, "enviada");
  assert.equal(tablas.cotizaciones_simples[0].enviada_a, "cliente@prueba.invalid");
  assert.ok(tablas.cotizaciones_simples[0].enviada_at);
});

test("el servidor no manda nada si falta algo, y dice qué", async () => {
  base();
  assert.equal((await pedir({ cotizacionId: 7, pdf: PDF }, null)).codigo, 401);
  assert.equal((await pedir({ cotizacionId: 7, pdf: "no es un pdf" })).codigo, 400);
  assert.equal((await pedir({ pdf: PDF })).codigo, 400);
  assert.equal((await pedir({ cotizacionId: 99, pdf: PDF })).codigo, 404);
  base({ para_correo: "" });
  assert.match((await pedir({ cotizacionId: 7, pdf: PDF })).cuerpo.error, /Falta el correo del cliente/);
  base({ estado: "aprobada" });
  assert.match((await pedir({ cotizacionId: 7, pdf: PDF })).cuerpo.error, /ya tiene la respuesta del cliente/);
  base(); tablas.cotizacion_simple_lineas = [];
  assert.match((await pedir({ cotizacionId: 7, pdf: PDF })).cuerpo.error, /no tiene líneas/);
  assert.equal(correos.length, 0);
});

test("en una vista previa no sale ningún correo y la cotización no queda «enviada»", async () => {
  base();
  process.env.VERCEL_ENV = "preview";
  const r = await pedir({ cotizacionId: 7, pdf: PDF });
  delete process.env.VERCEL_ENV;
  assert.equal(r.cuerpo.ok, false);
  assert.equal(r.cuerpo.vistaPrevia, true);
  assert.equal(correos.length, 0);
  assert.equal(tablas.cotizaciones_simples[0].estado, "borrador");
});

// ── Cómo está puesta ──

test("vive junto a las órdenes de cambio, y el correo entra por la puerta de los avisos", () => {
  const panel = leer("src/modules/controlObra/PanelOrdenesCambio.jsx");
  assert.match(panel, /import CotizacionesSimples from "\.\/CotizacionesSimples";/);
  assert.match(panel, /<CotizacionesSimples obra=\{obra\}[^>]*ordenes=\{ordenes\}/);
  // Al pasar a orden de cambio, la lista de órdenes vuelve a leerse y se abre la nueva.
  assert.match(panel, /onPasada=\{async orden => \{ await cargar\(\);[^}]*setAbierta\(orden\.id\)/);
  const puerta = leer("api/aviso.js");
  assert.match(puerta, /import cotizacion from "\.\/_aviso-cotizacion\.js";/);
  assert.match(puerta, /const AVISOS = \{ documento, [^}]*\bcotizacion\b/);
});

test("la pantalla: se guarda sola, no pregunta con ventanas y el PDF dice «Cotización»", () => {
  const pantalla = leer("src/modules/controlObra/CotizacionesSimples.jsx");
  assert.ok(!/window\.confirm|[^.]confirm\(|alert\(/.test(pantalla));
  assert.ok(!/<select/.test(pantalla));
  // La fecha va en una caja que corta: en el iPad la casilla se sale de su columna.
  assert.match(pantalla, /overflow: "hidden", maxWidth: 170[\s\S]{0,120}<CampoFecha/);
  assert.match(pantalla, /fechaLarga\(c\.fecha\)/);
  // Los botones dicen qué falta: se ven apagados, pero se pueden tocar.
  assert.match(pantalla, /apagado=\{!!queFaltaParaElCorreo\(c, lineas\)\} onClick=\{porCorreo\}/);
  assert.match(pantalla, /apagado=\{!!queFalta\(c, lineas\)\} onClick=\{porWhatsapp\}/);
  const pdf = leer("src/modules/controlObra/pdfCotizacionSimple.js");
  assert.match(pdf, /const tituloDoc = `Cotización \$\{codigoDe\(c\)\}`;/);
  // En el papel no se escribe «orden de cambio»: el cliente todavía no dijo que sí.
  assert.ok(!/doc\.text\([^)]*orden de cambio/i.test(pdf) && !/"[^"]*ORDEN DE CAMBIO[^"]*"/.test(pdf));
  const enLaBase = leer("src/modules/controlObra/cotizacionSimpleEnLaBase.js");
  // Sin «select *», y la orden a medias no queda si una línea no entra.
  assert.ok(!/select\("\*"\)|select\(\)/.test(enLaBase.replace(/\.select\(CAMPOS\)|\.select\(DE_LA_LINEA\)|\.select\("id"\)|\.select\("numero"\)/g, "")));
  assert.match(enLaBase, /if \(x\.error\) \{ await borrarOrden\(r\.orden\.id\);/);
});

// «No se puede llenar ni unidad ni cantidad» (Hernán, 29/12/2026): la fila nueva
// mostraba solo la descripción, y las demás casillas aparecían recién al salir.
test("la fila nueva trae todas sus casillas y la línea nace entera, al salir de la fila", () => {
  const pantalla = leer("src/modules/controlObra/CotizacionesSimples.jsx");
  const fila = pantalla.slice(pantalla.indexOf("function LineaNueva("), pantalla.indexOf("function Ficha("));
  for (const casilla of ["Descripción", "Unidad", "Cantidad", "Precio unitario"]) assert.match(fila, new RegExp(`ariaLabel="${casilla} de la línea nueva"`));
  // Ya no es una sola casilla que ocupa todo el ancho.
  assert.ok(!/colSpan=\{5\}/.test(fila));
  // Pasar de una casilla a otra de la misma fila no guarda nada: se guarda al salir de la fila.
  assert.match(fila, /if \(fila\.contains\(e\.relatedTarget\)\) return;/);
  assert.match(fila, /!fila\.contains\(document\.activeElement\)\) crear\(\)/);
  // Va todo junto a la base, no solo la descripción.
  assert.match(fila, /onAgregar\(\{ descripcion: x\.descripcion, unidad: [^}]*cantidad: x\.cantidad, precio_unitario: x\.precio_unitario,/);
  assert.match(pantalla, /<LineaNueva fila=\{lineas\.length\} conCosto=\{conCosto\} onAgregar=\{linea => guardar\(\(\) => agregarLineaDeCotizacion\(c\.id, linea, lineas\.length \+ 1\)\)\} \/>/);
  // Si no se pudo guardar, lo escrito vuelve a la fila.
  assert.match(fila, /if \(r\?\.error && vivo\.current && !algoEscrito\(escrito\.current\)\) vaciar\(x\);/);
  // Sin cantidad escrita vale 1, como siempre; y lo que se manda llega a la base.
  const enLaBase = leer("src/modules/controlObra/cotizacionSimpleEnLaBase.js");
  assert.match(enLaBase, /unidad: linea\.unidad \|\| null/);
  assert.match(enLaBase, /cantidad: linea\.cantidad == null \|\| linea\.cantidad === "" \? 1 : Number\(linea\.cantidad\) \|\| 0, precio_unitario: Number\(linea\.precio_unitario\) \|\| 0/);
});

test("los botones esperan a lo que se está guardando y trabajan con lo último", () => {
  const pantalla = leer("src/modules/controlObra/CotizacionesSimples.jsx");
  // Cada casilla guarda por el mismo camino, que se anota mientras dura.
  assert.ok(!/async v => hecho\(await /.test(pantalla));
  assert.match(pantalla, /while \(enCurso\.current\.size\) await Promise\.allSettled\(\[\.\.\.enCurso\.current\]\);/);
  for (const boton of ["verPdf", "porCorreo", "porWhatsapp"]) {
    const desde = pantalla.indexOf(`const ${boton} = () => hacer(`);
    assert.ok(desde > 0, boton);
    assert.match(pantalla.slice(desde, desde + 260), /const k = await alDia\(\);\s+const falta = queFalta/, boton);
  }
  assert.match(pantalla, /const k = await alDia\(\);\s+if \(aprobo\) \{ const falta = queFalta\(k, k\.lineas\)/);
  assert.match(pantalla, /pasarAOrdenDeCambio\(await alDia\(\), currentUser\)/);
  // El PDF y lo que se manda salen de esa cotización al día, no de la que había en pantalla al tocar.
  assert.ok(!/armar\(\)/.test(pantalla));
  assert.ok(!/queFalta(ParaElCorreo)?\(c, c\.lineas\)/.test(pantalla));
  // Dos lecturas cruzadas: vale la que se pidió última.
  assert.match(pantalla, /const yo = \+\+pedido\.current;[\s\S]{0,120}yo !== pedido\.current\) return null;/);
});

// «El formato de salida de la cotización, en el mismo estilo minimalista que se
// envían los presupuestos» (Hernán, 29/12/2026).
test("el PDF sale con el diseño minimalista de los presupuestos, sin rellenos de color", () => {
  const pdf = leer("src/modules/controlObra/pdfCotizacionSimple.js");
  // Los colores son los de la plantilla de Presupuestos, no una copia.
  assert.match(pdf, /import \{ PLANTILLAS \} from "\.\.\/presupuestos\/documentoPresupuesto";/);
  assert.match(pdf, /const t = PLANTILLAS\.minimalista;/);
  const presupuesto = leer("src/modules/presupuestos/documentoPresupuesto.js");
  assert.match(presupuesto, /minimalista: \{[\s\S]{0,500}cabeceraFondo: null[\s\S]{0,160}totalFondo: null/);
  // Sin franjas: ni en el encabezado del cuadro ni en el total.
  assert.ok(!/setFillColor|\.rect\(/.test(pdf));
  assert.match(pdf, /headStyles: \{ fillColor: false,/);
  assert.match(pdf, /d\.cell\.styles\.lineWidth = \{ top: 1 \}; d\.cell\.styles\.lineColor = t\.primario;/);
  // Las mismas columnas y los mismos nombres que el presupuesto detallado.
  assert.match(pdf, /head: \[\["N°", seguro\("Descripción"\), "Unidad", "Cantidad", "P\. unitario", "Total"\]\]/);
  assert.match(presupuesto, /\["N°", "Descripción", "Unidad", "Cantidad", "P\. unitario", "Total"\]/);
  // Notas numeradas, firmas y el pie de siempre.
  assert.match(pdf, /"NOTAS Y CONDICIONES"/);
  assert.match(pdf, /bloque\(M, "Elaborado por"/);
  assert.match(pdf, /if \(estilo\.aceptacion !== false\) \{\s+bloque\(W - M - 190, seguro\("Aceptación del cliente"\)/);
  assert.match(pdf, /pieDePdf\(doc, \{ elemento: tituloDoc, proyecto,/);
  // La pantalla le pasa el estilo de la oficina, leído donde lo guarda Presupuestos.
  const pantalla = leer("src/modules/controlObra/CotizacionesSimples.jsx");
  assert.match(pantalla, /Promise\.all\(\[import\("\.\/pdfCotizacionSimple\.js"\), estiloDeLaOficina\(\), enlacesDeAnexos\(k\.anexos \|\| \[\]\)\]\)/);
  assert.match(pantalla, /pdfDeCotizacionSimple\(\{ cotizacion: k, lineas: k\.lineas, proyecto, estilo,/);
  const enLaBase = leer("src/modules/controlObra/cotizacionSimpleEnLaBase.js");
  assert.match(enLaBase, /import \{ leerPredeterminados \} from "\.\.\/presupuestos\/datosExportacion";/);
  assert.match(enLaBase, /return estiloDelPdf\(pred, logos, loadFromStorage\("foreman_empresa", \{\}\) \|\| \{\}\);/);
});

test("el logo, el texto junto al logo y la firma son los que la oficina guardó para sus presupuestos", () => {
  const logos = [{ id: "empresa", url: "https://deposito.invalid/empresa.png" }, { id: "logos/socio.png", url: "https://deposito.invalid/socio.png" }];
  const guardado = { plantilla: "minimalista", logo: "logos/socio.png", membrete: ["  Estudio Inventado ", "", "Quito"], firma: { nombre: " Arq. Persona de Prueba ", cargo: "Dirección" }, aceptacion: true };
  assert.deepEqual(R.estiloDelPdf(guardado, logos, { ciudad: "Quito, Ecuador" }), {
    sinLogo: false, logoUrl: "https://deposito.invalid/socio.png", membrete: ["Estudio Inventado", "Quito"],
    firma: { nombre: "Arq. Persona de Prueba", cargo: "Dirección" }, aceptacion: true, ciudad: "Quito, Ecuador",
  });
  // Nunca guardó nada: el logo de la empresa, sin texto al lado y con lugar para las dos firmas.
  assert.deepEqual(R.estiloDelPdf(null, logos, {}), { sinLogo: false, logoUrl: "https://deposito.invalid/empresa.png", membrete: [], firma: { nombre: "", cargo: "" }, aceptacion: true, ciudad: "" });
  // «Sin logo» y sin lugar para la firma del cliente se respetan; un logo que ya no está cae en el de la empresa.
  assert.equal(R.estiloDelPdf({ logo: "ninguno", aceptacion: false }, logos).sinLogo, true);
  assert.equal(R.estiloDelPdf({ logo: "ninguno", aceptacion: false }, logos).logoUrl, null);
  assert.equal(R.estiloDelPdf({ logo: "ninguno", aceptacion: false }, logos).aceptacion, false);
  assert.equal(R.estiloDelPdf({ logo: "logos/borrado.png" }, logos).logoUrl, "https://deposito.invalid/empresa.png");
});

test("la migración 244: dos tablas nuevas, con la misma regla que las órdenes de cambio", () => {
  const sql = leer("supabase/migrations/244_cotizacion_simple.sql");
  assert.match(sql, /create table if not exists public\.cotizaciones_simples/);
  assert.match(sql, /create table if not exists public\.cotizacion_simple_lineas/);
  assert.match(sql, /unique \(obra_id, numero\)/);
  assert.match(sql, /check \(estado in \('borrador', 'enviada', 'aprobada', 'no_aprobada'\)\)/);
  assert.match(sql, /orden_cambio_id bigint references public\.ordenes_cambio\(id\) on delete set null/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on public\.%I from anon/);
  // No toca ninguna tabla que ya exista.
  assert.ok(!/alter table public\.(?!%I)|drop table|delete from|update public\./i.test(sql));
});

// ─────────── Hernán, 02/01/2027: anexos y costo en la cotización simple ───────────
// «Quiero en las cotizaciones simples poner anexos, eso para que envíe al
// cliente una foto referencial o un plano. En las mismas cotizaciones simples,
// agregar el costo para que en beneficios y pérdidas se registre esa ganancia.»

const CON_COSTO = [
  { id: 1, descripcion: "Mesón de granito", unidad: "m", cantidad: 2, precio_unitario: 50, costo_unitario: 30 },
  { id: 2, descripcion: "Instalación", unidad: "glb", cantidad: 1, precio_unitario: 20, costo_unitario: 0 },
];

test("el costo: la ganancia se dice solo cuando todas las líneas lo tienen, y cero es un costo", () => {
  assert.deepEqual(R.gananciaDe(CON_COSTO), { seSabe: true, lineas: 2, sinCosto: 0, conCosto: 2, cobrado: 120, costo: 60, ganancia: 60, pct: 50 });
  // Con una sin costo no se inventa una ganancia: se dice cuántas faltan.
  const falta = R.gananciaDe([CON_COSTO[0], { ...CON_COSTO[1], costo_unitario: null }]);
  assert.equal(falta.seSabe, false);
  assert.deepEqual([falta.sinCosto, falta.lineas, falta.costo, falta.ganancia, falta.pct], [1, 2, null, null, null]);
  assert.equal(R.gananciaDe([{ ...CON_COSTO[0], costo_unitario: "" }]).seSabe, false);
  // Una línea a medio escribir no cuenta, ni para cobrar ni para el costo.
  assert.equal(R.gananciaDe([...CON_COSTO, { descripcion: "  ", cantidad: 9, precio_unitario: 9 }]).lineas, 2);
  // Cuesta más de lo que se cobra: es una pérdida, y se dice.
  assert.equal(R.gananciaDe([{ descripcion: "a", cantidad: 1, precio_unitario: 10, costo_unitario: 12.5 }]).ganancia, -2.5);
  assert.equal(R.gananciaDe([]).seSabe, false);
  assert.equal(R.costoDeLinea({ cantidad: 3, costo_unitario: 1.115 }), 3.35);
  assert.equal(R.costoDeLinea({ cantidad: 3 }), null);
});

test("al pasar a orden de cambio el costo va a cada partida, y la que no lo tiene nace sin él", () => {
  const plan = R.paraLaOrdenDeCambio(cot({ estado: "aprobada" }), [CON_COSTO[0], { ...CON_COSTO[1], costo_unitario: null }]);
  assert.deepEqual(plan.lineas, [
    { tipo: "aumenta", clase: "nuevo", descripcion: "Mesón de granito", unidad: "m", cantidad: 2, precio_unitario: 50, orden: 1, costo_unitario: 30 },
    { tipo: "aumenta", clase: "nuevo", descripcion: "Instalación", unidad: "glb", cantidad: 1, precio_unitario: 20, orden: 2 },
  ]);
  // La orden de cambio ya guarda ese costo y con él anota lo que deja en Beneficios.
  const ordenes = leer("src/modules/controlObra/ordenesDeCambio.js");
  assert.match(ordenes, /costo_unitario/);
  assert.match(leer("src/modules/controlObra/cuentaOrdenCambio.js"), /origen: "orden_cambio"/);
});

test("el costo es de la oficina: no sale en el PDF ni en el correo, y sin la 249 la cotización sigue andando", () => {
  assert.ok(!/costo/i.test(leer("src/modules/controlObra/pdfCotizacionSimple.js")));
  const servidor = leer("api/_aviso-cotizacion.js");
  assert.ok(!/costo/i.test(servidor));
  // El correo no lo lleva aunque la línea lo traiga.
  const html = correoDeLaCotizacion({ cotizacion: cot(), lineas: [{ ...CON_COSTO[0], costo_unitario: 31.77 }] }).html;
  assert.ok(!html.includes("31,77") && !html.includes("31.77"));
  const pantalla = leer("src/modules/controlObra/CotizacionesSimples.jsx");
  // Lo ve quien arma las cotizaciones, y solo con la migración corrida.
  assert.match(pantalla, /const conCosto = puedeEditar && !sin249;/);
  assert.match(pantalla, /\{conCosto && <th [^>]*>COSTO U\.<\/th>\}/);
  assert.match(pantalla, /SOLO PARA LA OFICINA · no sale en el PDF/);
  // Vacío es «no se sabe»: la casilla deja borrar el costo.
  assert.match(pantalla, /<CampoNumero valor=\{l\.costo_unitario\} deshabilitado=\{!puede\.editar\} permitirVacio/);
  const enLaBase = leer("src/modules/controlObra/cotizacionSimpleEnLaBase.js");
  assert.match(enLaBase, /if \(e2 && sinCosto\(e2\)\) \{ sin249 = true; \(\{ data: lineas, error: e2 \} = await leer\(SIN_EL_COSTO\)\); \}/);
  assert.match(enLaBase, /limpio\.costo_unitario = tieneCosto\(limpio\) \? Math\.max\(0, Number\(limpio\.costo_unitario\) \|\| 0\) : null;/);
});

test("los anexos: fotos o PDF, con tope, y cada uno con su título en su hoja", () => {
  assert.equal(R.claseDeAnexo({ type: "image/jpeg", name: "foto.jpg" }), "foto");
  assert.equal(R.claseDeAnexo({ type: "image/png", name: "f.png" }), "foto");
  assert.equal(R.claseDeAnexo({ type: "application/pdf", name: "plano.pdf" }), "pdf");
  // Un aparato que no dice el tipo: vale el nombre.
  assert.equal(R.claseDeAnexo({ type: "", name: "Plano.PDF" }), "pdf");
  assert.equal(R.claseDeAnexo({ type: "video/mp4", name: "obra.mp4" }), "");
  assert.equal(R.claseDeAnexo({ type: "image/heic", name: "foto.heic" }), "");
  assert.equal(R.porQueNoVa({ type: "image/png", name: "f.png", size: 1000 }), "");
  assert.match(R.porQueNoVa({ type: "video/mp4", name: "obra.mp4", size: 10 }), /«obra\.mp4» no es una foto \(JPG o PNG\) ni un PDF/);
  assert.match(R.porQueNoVa({ type: "application/pdf", name: "p.pdf", size: 30 * 1024 * 1024 }), /pesa 30,0 MB: el tope de un anexo es 20,0 MB/);
  assert.match(R.porQueNoVa({ type: "image/png", name: "f.png", size: 0 }), /está vacío/);
  assert.match(R.porQueNoVa(null), /No llegó/);
  // Se guarda en la carpeta de su cotización, con un nombre que cualquier aparato acepta.
  assert.equal(R.rutaDelAnexo(cot(), { name: "Plano de la cocina (v2).PDF" }, 1700000000000), "cotizaciones/3/7/anexos/1700000000000-Plano_de_la_cocina_v2.pdf");
  assert.equal(R.rutaDelAnexo(cot(), { name: "" }, 1700000000000), "cotizaciones/3/7/anexos/1700000000000-anexo");
  assert.equal(R.esPdfGuardado({ nombre: "Plano.PDF" }), true);
  assert.equal(R.esPdfGuardado({ nombre: "foto.jpg" }), false);
  // En el PDF: en su orden, numerados, con lo que se le escribió o el nombre del archivo.
  const paraElPdf = R.anexosParaElPdf([{ id: 2, orden: 2, nombre: "foto-referencial.jpg" }, { id: 1, orden: 1, nombre: "plano.pdf", descripcion: "Plano de la cocina" }], { 1: "enlace-1" });
  assert.deepEqual(paraElPdf.map(a => [a.titulo, a.url]), [["Anexo 1 de 2 · Plano de la cocina", "enlace-1"], ["Anexo 2 de 2 · foto-referencial", null]]);
  assert.equal(R.anexosParaElPdf([{ id: 1, nombre: "plano.pdf" }], {})[0].titulo, "Anexo 1 · plano");
  assert.match(paraElPdf[1].siFalta, /no se pudo incluir/);
});

test("el PDF lleva los anexos detrás, los anuncia en la primera hoja, y se abre aunque lleve un plano", () => {
  const pdf = leer("src/modules/controlObra/pdfCotizacionSimple.js");
  assert.match(pdf, /import \{ cargarPDF, money, pegarSustentos, cerrarConSustentos \} from "\.\.\/\.\.\/lib\/exportar";/);
  // Después de las firmas y antes del pie: el pie se pone también en las hojas de los anexos.
  const orden = ["Aceptación del cliente", "await pegarSustentos(doc,", "pieDePdf(doc,", "return cerrarConSustentos(doc, porIncrustar);"].map(x => pdf.indexOf(x));
  assert.ok(orden.every(i => i > 0) && orden.every((i, k) => k === 0 || i > orden[k - 1]), String(orden));
  assert.match(pdf, /doc\.text\("ANEXOS", M, y,/);
  // Con el tamaño de cada hoja: un plano acostado no queda con la raya del pie fuera del papel.
  assert.match(pdf, /const w = doc\.internal\.pageSize\.getWidth\(\), h = doc\.internal\.pageSize\.getHeight\(\);/);
  // Con un anexo en PDF el documento no es un jsPDF: «Ver el PDF» lo abre igual.
  assert.match(leer("src/lib/adjuntosDelPdf.js"), /if \(tipo === "bloburl" \|\| tipo === "bloburi"\) return URL\.createObjectURL\(blob\(\)\);/);
  assert.match(leer("src/lib/abrirPdf.js"), /output\("bloburl"\)/);
  const pantalla = leer("src/modules/controlObra/CotizacionesSimples.jsx");
  // Un anexo que no abre no se le manda al cliente: se avisa y no sale.
  assert.match(pantalla, /if \(faltaron\.length\) \{ setDicho\(\{ tono: "ojo", texto: `\$\{noAbrieron\(faltaron\)\}: no se mandó\./);
  assert.match(pantalla, /if \(faltaron\.length\) \{ setDicho\(\{ tono: "ojo", texto: `\$\{noAbrieron\(faltaron\)\}: no se armó el envío\./);
});

test("la pieza de anexos: la foto entera, sin ventanas que pregunten, y se quita en dos toques", () => {
  const pieza = leer("src/modules/controlObra/AnexosDeCotizacion.jsx");
  assert.ok(!/window\.confirm|[^.]confirm\(|alert\(|window\.prompt/.test(pieza));
  assert.match(pieza, /objectFit: "contain"/);
  assert.ok(!/objectFit: "cover"/.test(pieza));
  assert.match(pieza, /accept=\{ANEXOS_QUE_VAN\} multiple/);
  assert.match(pieza, /<Boton tono="mal" chico onClick=\{async \(\) => \{ setPorQuitar\(null\); await guardar\(\(\) => quitarAnexoDeCotizacion\(a\)\); \}\}>Sí, quitar<\/Boton>/);
  // Qué es cada anexo se guarda al salir de la casilla.
  assert.match(pieza, /onGuardar=\{v => guardar\(\(\) => guardarAnexoDeCotizacion\(a\.id, v\)\)\}/);
  const pantalla = leer("src/modules/controlObra/CotizacionesSimples.jsx");
  // Se agregan y se quitan mientras el cliente no contestó: después quedan a la vista.
  assert.match(pantalla, /<AnexosDeCotizacion c=\{c\} editable=\{puede\.editar\} currentUser=\{currentUser\} guardar=\{guardar\} onAviso=\{setDicho\} \/>/);
  const enLaBase = leer("src/modules/controlObra/cotizacionSimpleEnLaBase.js");
  // Si no se pudo anotar, el archivo no queda suelto; y al borrar la cotización se van sus archivos.
  assert.match(enLaBase, /if \(e2\) \{ await deposito\.remove\(\[ruta\]\);/);
  assert.match(enLaBase, /if \(data\?\.length && rutas\.length\) await supabase\.storage\.from\("task-files"\)\.remove\(rutas\);/);
});

test("la ruta del PDF que se sube para mandar se revisa igual en la pantalla y en el servidor", () => {
  const c = cot();
  const buena = R.rutaDelPdf(c, 1700000000000);
  assert.equal(buena, "cotizaciones/3/7-1700000000000.pdf");
  const casos = [buena, "cotizaciones/3/8-1700000000000.pdf", "cotizaciones/4/7-1700000000000.pdf", "cotizaciones/3/7/anexos/1700000000000-plano.pdf",
    "cotizaciones/3/7-1700000000000.pdf/../../otra.pdf", "libros/3/7-1700000000000.pdf", "cotizaciones/3/7-abc.pdf", "", null];
  for (const ruta of casos) assert.equal(R.esRutaDelPdf(ruta, c), rutaDelServidor(ruta, c), String(ruta));
  assert.deepEqual(casos.map(r => R.esRutaDelPdf(r, c)), [true, false, false, false, false, false, false, false, false]);
  assert.equal(R.esRutaDelPdf(buena, { id: 7 }), false);
});

// El depósito de mentira: firma la ruta que le piden y entrega los bytes que se le cargaron.
let enElDeposito;
const fetchDeAntes = globalThis.fetch;
globalThis.fetch = async (url, op = {}) => {
  const u = new URL(url);
  if (u.pathname === "/storage/v1/object/sign/task-files" && op.method === "POST") {
    const { paths } = JSON.parse(op.body);
    return contesta(200, paths.map(p => (enElDeposito?.[p] ? { path: p, signedURL: `/object/sign/task-files/${p}?token=de-prueba` } : { path: p, error: "no está" })));
  }
  if (u.pathname.startsWith("/storage/v1/object/sign/task-files/")) {
    const bytes = enElDeposito?.[decodeURIComponent(u.pathname.replace("/storage/v1/object/sign/task-files/", ""))];
    if (!bytes) return contesta(404, {});
    return { ok: true, status: 200, headers: { get: k => (k === "content-length" ? String(bytes.anunciado ?? bytes.length) : null) }, arrayBuffer: async () => bytes };
  }
  return fetchDeAntes(url, op);
};

test("un PDF que pesa llega por el depósito: va adjunto si entra en un correo", async () => {
  base();
  const ruta = R.rutaDelPdf(cot(), 1700000000000);
  enElDeposito = { [ruta]: Buffer.from("%PDF-1.4 con un plano adentro") };
  const r = await pedir({ cotizacionId: 7, ruta, nombre: "Cotizacion COT-03.pdf" });
  assert.deepEqual(r.cuerpo, { ok: true, correo: "cliente@prueba.invalid", comoFue: "adjunto" });
  assert.deepEqual(correos[0].attachments, [{ filename: "Cotizacion COT-03.pdf", content: Buffer.from("%PDF-1.4 con un plano adentro").toString("base64") }]);
  assert.match(correos[0].html, /El PDF va adjunto a este correo\./);
  assert.equal(tablas.cotizaciones_simples[0].estado, "enviada");
});

test("si no entra como adjunto, el correo lleva el botón para descargarlo y lo dice", async () => {
  base();
  const ruta = R.rutaDelPdf(cot(), 1700000000000);
  const bytes = Buffer.from("%PDF-1.4 enorme"); bytes.anunciado = TOPE_DEL_ADJUNTO + 1024 * 1024;
  enElDeposito = { [ruta]: bytes };
  const r = await pedir({ cotizacionId: 7, ruta });
  assert.deepEqual(r.cuerpo, { ok: true, correo: "cliente@prueba.invalid", comoFue: "enlace" });
  assert.ok(!correos[0].attachments?.length);
  const texto = correos[0].html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  assert.match(texto, /pesa 16,0 MB y no entra como adjunto en un correo\. Se descarga desde acá: Descargar la cotización \(PDF\) El enlace vale 30 días\./);
  assert.match(correos[0].html, /href="[^"]*\/storage\/v1\/object\/sign\/task-files\/cotizaciones\/3\/7-1700000000000\.pdf\?token=de-prueba"/);
});

test("el servidor no manda un archivo que no sea el PDF de esa cotización", async () => {
  base();
  const ajena = "cotizaciones/3/8-1700000000000.pdf";
  enElDeposito = { [ajena]: Buffer.from("%PDF-1.4 de otra"), "libros/3/x.pdf": Buffer.from("%PDF-1.4 un libro") };
  assert.match((await pedir({ cotizacionId: 7, ruta: ajena })).cuerpo.error, /no es el PDF de esta cotización/);
  assert.match((await pedir({ cotizacionId: 7, ruta: "libros/3/x.pdf" })).cuerpo.error, /no es el PDF de esta cotización/);
  // La ruta está bien, pero no hay nada ahí; o lo que hay no es un PDF.
  const ruta = R.rutaDelPdf(cot(), 1700000000000);
  assert.match((await pedir({ cotizacionId: 7, ruta })).cuerpo.error, /No se encontró el PDF/);
  enElDeposito = { [ruta]: Buffer.from("<html>no soy un pdf</html>") };
  assert.match((await pedir({ cotizacionId: 7, ruta })).cuerpo.error, /no es un PDF/);
  assert.equal(correos.length, 0);
  assert.equal(tablas.cotizaciones_simples[0].estado, "borrador");
  // La pantalla lo sube solo cuando no entra en el pedido.
  const enLaBase = leer("src/modules/controlObra/cotizacionSimpleEnLaBase.js");
  assert.match(enLaBase, /if \(pdf\.length > TOPE_EN_EL_PEDIDO\) \{\s+const ruta = rutaDelPdf\(c\);/);
  assert.ok(R.TOPE_EN_EL_PEDIDO < 4.5 * 1024 * 1024 * 0.75);
});

test("la migración 249: una columna y dos tablas nuevas, sin tocar nada de lo que hay", () => {
  const sql = leer("supabase/migrations/249_cotizacion_anexos_costo_y_aceptacion.sql");
  assert.match(sql, /alter table public\.cotizacion_simple_lineas add column if not exists costo_unitario numeric;/);
  assert.match(sql, /check \(costo_unitario is null or costo_unitario >= 0\)/);
  assert.match(sql, /create table if not exists public\.cotizacion_simple_anexos/);
  assert.match(sql, /cotizacion_id bigint not null references public\.cotizaciones_simples\(id\) on delete cascade/);
  assert.match(sql, /create table if not exists public\.orden_cambio_aceptaciones/);
  assert.match(sql, /orden_id\s+bigint not null references public\.ordenes_cambio\(id\) on delete cascade/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on public\.%I from anon/);
  // No borra ni cambia ningún dato.
  assert.ok(!/drop table|drop column|delete from|update public\.|truncate/i.test(sql));
  // Es de ADMIN: nunca en el rango del CDE.
  assert.ok(!/\b5\d\d_/.test("249_cotizacion_anexos_costo_y_aceptacion.sql"));
});

