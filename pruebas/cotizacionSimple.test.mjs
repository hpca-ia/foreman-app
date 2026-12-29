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
const { default: avisoDeCotizacion, correoDeLaCotizacion, totalesDeLaCotizacion } = await import("../api/_aviso-cotizacion.js");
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
  assert.deepEqual(r.cuerpo, { ok: true, correo: "cliente@prueba.invalid" });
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
  assert.match(fila, /onAgregar\(\{ descripcion: x\.descripcion, unidad: [^}]*cantidad: x\.cantidad, precio_unitario: x\.precio_unitario \}\)/);
  assert.match(pantalla, /<LineaNueva fila=\{lineas\.length\} onAgregar=\{linea => guardar\(\(\) => agregarLineaDeCotizacion\(c\.id, linea, lineas\.length \+ 1\)\)\} \/>/);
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
  assert.match(pantalla, /Promise\.all\(\[import\("\.\/pdfCotizacionSimple\.js"\), estiloDeLaOficina\(\)\]\)/);
  assert.match(pantalla, /pdfDeCotizacionSimple\(\{ cotizacion: k, lineas: k\.lineas, proyecto, estilo \}\)/);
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
