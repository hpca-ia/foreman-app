// ENVIARLE LA LIQUIDACIÓN AL CLIENTE, desde «Presupuesto con órdenes».
//
// Hernán, 9/12/2026: «agregá el botón enviar liquidación al cliente». Sale por
// el camino de siempre de lo que el cliente aprueba —el punto del checklist,
// su enlace, el registro de aprobaciones—, con copia al correo de quien la
// manda y el PDF pegado en el correo. Los datos son inventados.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  diaEnPalabras, porQueNoSeEnvia, queEs, tituloDelEnvio, palabrasDelEnvio, nombreDelPdf, deEntradaDelEnvio, loQuePaso, descripcionDeLoTrabajado,
} from "../src/modules/controlObra/envioDeLaLiquidacion.js";
import { copiaPara, queAdjuntar, TOPE_DE_ADJUNTOS } from "../api/_aviso-pedido.js";
import { correoDelPedido } from "../api/_listaDelCliente.js";
import { registroDeAprobaciones, avisoDice } from "../src/modules/leads/aprobaciones.js";

const codigoDe = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const HOY = "2026-12-09";

// ── Lo que viene ya escrito ────────────────────────────────────────────────

test("el día se dice en palabras, y lo que no es una fecha no se inventa", () => {
  assert.equal(diaEnPalabras("2026-12-09"), "9 de diciembre de 2026");
  assert.equal(diaEnPalabras("2027-01-31T10:00:00Z"), "31 de enero de 2027");
  assert.equal(diaEnPalabras(""), "");
  assert.equal(diaEnPalabras("ayer"), "");
  assert.equal(diaEnPalabras("2026-13-01"), "");
});

test("con algo medido es una liquidación; sin eso, el presupuesto actualizado", () => {
  assert.equal(queEs(true), "Liquidación");
  assert.equal(queEs(false), "Presupuesto actualizado");
  assert.equal(tituloDelEnvio({ conLiquidacion: true, hoy: HOY }), "Liquidación al 9 de diciembre de 2026");
  assert.equal(tituloDelEnvio({ conLiquidacion: false, hoy: HOY }), "Presupuesto actualizado al 9 de diciembre de 2026");
  // Sin fecha, el título sigue diciendo qué es.
  assert.equal(tituloDelEnvio({ conLiquidacion: true }), "Liquidación");
});

test("las palabras para el cliente dicen qué es y no llevan montos", () => {
  for (const conLiquidacion of [true, false]) {
    const t = palabrasDelEnvio({ conLiquidacion });
    assert.ok(t.length > 20);
    assert.doesNotMatch(t, /\$|\d/, "los montos están en el papel, no en la frase");
  }
  assert.match(palabrasDelEnvio({ conLiquidacion: true }), /cantidades ejecutadas/);
  assert.doesNotMatch(palabrasDelEnvio({ conLiquidacion: false }), /ejecutad/);
});

test("el PDF se llama por lo que es, su proyecto y el día, sin letras que un archivo no admite", () => {
  assert.equal(nombreDelPdf({ proyecto: "Casa Laguna", conLiquidacion: true, hoy: HOY }), "Liquidación - Casa Laguna - 2026-12-09.pdf");
  assert.equal(nombreDelPdf({ proyecto: "Local 3/4: «Norte»", conLiquidacion: false, hoy: HOY }), "Presupuesto actualizado - Local 3 4 «Norte» - 2026-12-09.pdf");
  assert.equal(nombreDelPdf({ conLiquidacion: true, hoy: HOY }), "Liquidación - 2026-12-09.pdf");
});

test("una obra sin proyecto no tiene a quién mandarle: se dice por qué", () => {
  assert.match(porQueNoSeEnvia({ id: 7, lead_id: null }), /no está ligada a ningún proyecto/);
  assert.match(porQueNoSeEnvia({ id: 7 }), /no está ligada a ningún proyecto/);
  assert.equal(porQueNoSeEnvia({ id: 7, lead_id: 40 }), null);
});

test("la ventana llega con el título, las palabras y el PDF ya elegido, con copia y con adjunto", () => {
  const archivo = { name: "Liquidación - Casa Laguna - 2026-12-09.pdf", size: 48000 };
  const d = deEntradaDelEnvio({ archivo, conLiquidacion: true, hoy: HOY });
  assert.equal(d.encabezado, "Enviarle la liquidación al cliente");
  assert.equal(d.titulo, "Liquidación al 9 de diciembre de 2026");
  assert.deepEqual(d.archivos, [archivo]);
  assert.equal(d.copia, true);
  assert.equal(d.adjuntar, true);
  assert.equal(deEntradaDelEnvio({ archivo, conLiquidacion: false, hoy: HOY }).encabezado, "Enviarle el presupuesto actualizado al cliente");
  assert.deepEqual(deEntradaDelEnvio({ conLiquidacion: true, hoy: HOY }).archivos, []);
});

test("después de enviar se dice solo lo que pasó", () => {
  const conAviso = loQuePaso({ titulo: "Liquidación al 9 de diciembre de 2026", enviadoA: ["cliente@ejemplo.test"] });
  assert.match(conAviso, /«Liquidación al 9 de diciembre de 2026» quedó en el enlace del cliente/);
  assert.match(conAviso, /se le avisó por correo a cliente@ejemplo\.test/);
  const sinAviso = loQuePaso({ titulo: "Liquidación", enviadoA: [] });
  assert.match(sinAviso, /No se le avisó por correo/);
  assert.doesNotMatch(sinAviso, /se le avisó por correo a/);
});

// ── La descripción de lo trabajado ─────────────────────────────────────────
// Hernán, 9/12/2026: «en ese correo que va al cliente se puede poner una
// descripción de lo trabajado en ese presupuesto, para que el cliente lo considere».

const fila = i => ({ clave: String(i) });
const MATRIZ = {
  capitulos: [{ nombre: "OBRA GRIS", filas: [fila(1), fila(2)] }, { nombre: "ACABADOS", filas: [fila(3)] }, { nombre: "VACÍO", filas: [] }],
  ordenes: [
    { codigo: "OC-01", titulo: "Cielo raso de la sala", columna: "aprobado" },
    { codigo: "OC-02", titulo: "Cambio de luminarias", columna: "porAprobar" },
  ],
  totales: { vigente: 1376.49 }, totalesConIva: { vigente: 1582.96 },
};
const LIQ = { totales: { liquidacion: 1513.63, conIva: 1740.67, medidos: 1 } };
const NUEVOS = [{ estado: "se_cobra" }, { estado: "por_decidir" }, { estado: "anulada" }];

test("el borrador dice lo que el papel tiene: contrato, órdenes aprobadas, lo medido, los adicionales y el total", () => {
  const t = descripcionDeLoTrabajado({ matriz: MATRIZ, liq: LIQ, deProveedor: NUEVOS, conLiquidacion: true });
  assert.deepEqual(t.split("\n"), [
    "Qué incluye esta liquidación:",
    "- El contrato: 3 rubros en 2 capítulos.",
    "- 1 orden de cambio aprobada: OC-01 Cielo raso de la sala.",
    "- Las cantidades ejecutadas, medidas en 1 rubro. Lo que no se midió se liquida por lo contratado.",
    "- 1 adicional (ADC): un trabajo que se hizo y no estaba en el presupuesto.",
    "Total de la liquidación: $1.513,63 sin IVA ($1.740,67 con IVA).",
  ]);
  // La orden que espera aprobación y el rubro por decidir no se le cuentan como hechos.
  assert.doesNotMatch(t, /OC-02|luminarias|por decidir/);
});

test("sin nada medido es el presupuesto actualizado, con el contrato vigente y sin hablar de liquidación", () => {
  const t = descripcionDeLoTrabajado({ matriz: MATRIZ, liq: { totales: { liquidacion: 1376.49, conIva: 1582.96, medidos: 0 } }, deProveedor: [], conLiquidacion: false });
  assert.deepEqual(t.split("\n"), [
    "Qué incluye este presupuesto actualizado:",
    "- El contrato: 3 rubros en 2 capítulos.",
    "- 1 orden de cambio aprobada: OC-01 Cielo raso de la sala.",
    "Contrato vigente: $1.376,49 sin IVA ($1.582,96 con IVA).",
  ]);
});

test("el borrador no inventa: sin órdenes no las nombra, y con muchas pone solo sus códigos", () => {
  const sin = descripcionDeLoTrabajado({ matriz: { ...MATRIZ, ordenes: [] }, liq: LIQ, deProveedor: [], conLiquidacion: true });
  assert.doesNotMatch(sin, /orden/);
  assert.doesNotMatch(sin, /adicional/);
  const muchas = Array.from({ length: 9 }, (_, i) => ({ codigo: `OC-0${i + 1}`, titulo: `Cambio ${i + 1}`, columna: "aprobado" }));
  const con = descripcionDeLoTrabajado({ matriz: { ...MATRIZ, ordenes: muchas }, liq: LIQ, deProveedor: [], conLiquidacion: true });
  assert.match(con, /- 9 órdenes de cambio aprobadas: OC-01, OC-02, OC-03, OC-04, OC-05, OC-06, OC-07, OC-08, OC-09\./);
  assert.doesNotMatch(con, /Cambio 1/);
  // Sin datos no se cae.
  assert.match(descripcionDeLoTrabajado(), /^Qué incluye este presupuesto actualizado:\nContrato vigente: \$0,00 sin IVA/);
});

test("la descripción llega a la ventana como borrador, y sale con sus renglones en el correo, el enlace y el registro", () => {
  const d = deEntradaDelEnvio({ conLiquidacion: true, hoy: HOY, descripcion: "Qué incluye esta liquidación:\n- El contrato." });
  assert.equal(d.palabras, "Qué incluye esta liquidación:\n- El contrato.");
  assert.equal(d.descripcionLarga, true);
  // Sin borrador queda la frase corta de siempre.
  assert.equal(deEntradaDelEnvio({ conLiquidacion: true, hoy: HOY }).palabras, palabrasDelEnvio({ conLiquidacion: true }));
  const panel = codigoDe("../src/modules/controlObra/PanelPresupuestoActualizado.jsx");
  assert.match(panel, /const descripcion = descripcionDeLoTrabajado\(\{ matriz, liq: datos\.liq, deProveedor: datos\.deProveedor, conLiquidacion \}\);/);
  const ventana = codigoDe("../src/modules/leads/PedirAprobacion.jsx");
  assert.match(ventana, /<textarea value=\{paraEl\} aria-label="Descripción de lo trabajado"/);
  // Los renglones se ven como renglones, y lo escrito sigue escapado.
  const correo = correoDelPedido({ proyecto: "Casa Laguna", punto: "Liquidación", descripcion: "Uno <b>\n- Dos", enlace: "https://ejemplo.test/?cliente=abc" });
  assert.match(correo.cuerpo, /white-space:pre-line">Uno &lt;b&gt;\n- Dos<\/p>/);
  assert.match(codigoDe("../src/portal/PortalCliente.jsx"), /overflowWrap: "anywhere", whiteSpace: "pre-line" \}\}>\{t\.descripcion\}/);
  assert.match(codigoDe("../src/modules/leads/AprobacionesDelProyecto.jsx"), /whiteSpace: "pre-line" \}\}>\{p\.descripcion\}/);
  // En el checklist se corrige en un cuadro que conserva los renglones.
  assert.match(codigoDe("../src/modules/leads/ListaDeTareas.jsx"), /paraEl\.descripcion\.includes\("\\n"\) && \(\s+<textarea value=\{paraEl\.descripcion\}/);
});

// ── La copia y el adjunto, en el servidor ──────────────────────────────────

test("la copia va a quien lo pide, solo si la pidió y tiene correo", () => {
  const quien = { id: 1, name: "Ana", email: "Ana@Oficina.Test " };
  assert.deepEqual(copiaPara(quien, ["cliente@ejemplo.test"], true), ["ana@oficina.test"]);
  assert.deepEqual(copiaPara(quien, ["cliente@ejemplo.test"], false), [], "sin pedirla no hay copia");
  assert.deepEqual(copiaPara({ id: 1, name: "Ana" }, ["cliente@ejemplo.test"], true), [], "sin correo no hay a quién");
  assert.deepEqual(copiaPara({ email: "no es un correo" }, [], true), []);
  // Si ya está entre los destinatarios, no se le manda dos veces.
  assert.deepEqual(copiaPara(quien, ["ana@oficina.test", "cliente@ejemplo.test"], true), []);
});

test("entra adjunto lo que no pasa del tope, en su orden", () => {
  const mb = n => n * 1024 * 1024;
  const pdf = { id: 1, nombre: "Liquidación.pdf", tamano: 60000, storage_path: "proyecto-9/cliente/1-Liquidacion.pdf" };
  assert.deepEqual(queAdjuntar([pdf]), { van: [pdf], noVan: [] });
  // Un plano grande no viaja; el chico que viene después, sí.
  const plano = { id: 2, nombre: "Plano.dwg", tamano: mb(30), storage_path: "proyecto-9/cliente/2-Plano.dwg" };
  const nota = { id: 3, nombre: "Nota.pdf", tamano: mb(1), storage_path: "proyecto-9/cliente/3-Nota.pdf" };
  const r = queAdjuntar([pdf, plano, nota]);
  assert.deepEqual(r.van.map(a => a.id), [1, 3]);
  assert.deepEqual(r.noVan.map(a => a.id), [2]);
  // Entre todos tampoco se pasan.
  const mitad = i => ({ id: i, nombre: `m${i}.pdf`, tamano: mb(5), storage_path: `p/${i}.pdf` });
  assert.deepEqual(queAdjuntar([mitad(1), mitad(2)]).van.map(a => a.id), [1]);
  // El que no dice cuánto pesa, o no tiene dónde bajarse, no se arriesga.
  assert.deepEqual(queAdjuntar([{ id: 4, nombre: "x.pdf", storage_path: "p/x.pdf" }, { id: 5, nombre: "y.pdf", tamano: 10 }]).van, []);
  assert.deepEqual(queAdjuntar(null), { van: [], noVan: [] });
  assert.equal(TOPE_DE_ADJUNTOS, mb(8));
});

test("el correo dice que el archivo también va adjunto, y sin adjunto queda como siempre", () => {
  const base = { proyecto: "Casa Laguna", punto: "Liquidación al 9 de diciembre de 2026", archivos: ["Liquidación.pdf"], enlace: "https://ejemplo.test/?cliente=abc" };
  const sin = correoDelPedido(base);
  assert.doesNotMatch(sin.cuerpo, /adjunt/i);
  const con = correoDelPedido({ ...base, adjuntos: ["Liquidación.pdf"] });
  assert.match(con.cuerpo, /También va adjunto en este correo\./);
  assert.equal(con.asunto, sin.asunto, "el asunto no cambia");
  assert.match(correoDelPedido({ ...base, archivos: ["a.pdf", "b.pdf"], adjuntos: ["a.pdf", "b.pdf"] }).cuerpo, /También van adjuntos en este correo\./);
  // Si solo viaja uno de varios, se dice cuál.
  const parte = correoDelPedido({ ...base, archivos: ["a.pdf", "Plano <1>.dwg"], adjuntos: ["a.pdf"] });
  assert.match(parte.cuerpo, /Adjunto en este correo: a\.pdf\. Lo demás lo abrís en tu página\./);
  assert.doesNotMatch(parte.cuerpo, /<1>/, "lo escrito va escapado");
});

test("el aviso manda la copia y el adjunto, y deja anotado el correo que salió", () => {
  const aviso = codigoDe("../api/_aviso-pedido.js");
  assert.match(aviso, /copia = false, adjuntar = false \} = req\.body/);
  assert.match(aviso, /copiaPara\(quien, para, copia === true\)/);
  assert.match(aviso, /adjuntar === true && para\.length \? await bajarAdjuntos\(queAdjuntar\(/);
  assert.match(aviso, /to: para, subject: asunto, copia: conCopia,/);
  // Solo se anota lo que de verdad salió.
  assert.match(aviso, /if \(r\.ok\) \{ enviadoA = para; copiaA = conCopia\[0\] \|\| ""; correoId = r\.id \|\| null; \}/);
  assert.match(aviso, /\.\.\.\(copiaA \? \{ copia: copiaA \} : \{\}\)/);
  assert.match(aviso, /\.\.\.\(correoId \? \{ correo_id: correoId \} : \{\}\)/);
  // La respuesta del cliente al correo le llega a quien lo pidió.
  assert.match(aviso, /responderA: esCorreo\(quien\?\.email\) \? \[quien\.email\] : null/);
  const correo = codigoDe("../api/_correo.js");
  assert.match(correo, /\.\.\.\(conCopia\.length \? \{ cc: conCopia \} : \{\}\)/);
  // En una vista previa o sobre la base de pruebas sigue sin salir nada, con copia o sin ella.
  assert.ok(correo.indexOf("if (noSaleNada())") < correo.indexOf("const conCopia"));
});

// ── El registro ────────────────────────────────────────────────────────────

test("el registro dice a quién se le avisó y con copia a quién", () => {
  const filas = [{
    id: 1, lead_id: 9, task_id: 70, titulo: "Liquidación al 9 de diciembre de 2026", pedida_at: "2026-12-09T15:00:00Z", pedida_nombre: "Ana",
    avisos: [{ correos: ["cliente@ejemplo.test"], cuando: "2026-12-09T15:00:05Z", quien: "Ana", copia: "ana@oficina.test", correo_id: "abc", adjuntos: ["Liquidación.pdf"] }],
  }];
  const [p] = registroDeAprobaciones(filas, {}, HOY);
  assert.equal(p.avisos[0].copia, "ana@oficina.test");
  assert.equal(avisoDice(p.avisos[0]), "Avisado a cliente@ejemplo.test (con copia a ana@oficina.test)");
  // Sin copia, la línea queda como antes.
  assert.equal(avisoDice({ correos: ["cliente@ejemplo.test"] }), "Avisado a cliente@ejemplo.test");
  const [sin] = registroDeAprobaciones([{ ...filas[0], avisos: [{ correos: ["cliente@ejemplo.test"], cuando: "2026-12-09T15:00:05Z", quien: "Ana" }] }], {}, HOY);
  assert.ok(!("copia" in sin.avisos[0]));
});

// ── La pantalla ────────────────────────────────────────────────────────────

test("el botón arma el mismo PDF que se baja y abre la ventana de siempre, ya escrita", () => {
  const panel = codigoDe("../src/modules/controlObra/PanelPresupuestoActualizado.jsx");
  assert.match(panel, /className="enviar-al-cliente"/);
  assert.match(panel, /onClick=\{enviarAlCliente\}/);
  // El papel es uno solo: el que se baja y el que se manda salen de lo mismo.
  assert.match(panel, /await pdfDelPresupuesto\(datosDelPapel\(\)\);/);
  assert.match(panel, /const datos = datosDelPapel\(\);[\s\S]{0,400}await pdfDelPresupuesto\(datos, "archivo"\)/);
  assert.match(panel, /<PedirAprobacion lead=\{envio\.lead\} modo="enviar" deEntrada=\{envio\.deEntrada\}/);
  // Del proyecto y del equipo se piden las columnas por su nombre: nunca todas.
  assert.match(panel, /from\("leads"\)\.select\("id,nombre,contacto,created_by"\)/);
  assert.match(panel, /from\("usuarios"\)\.select\("email"\)/);
  assert.doesNotMatch(panel, /from\("(leads|usuarios)"\)\.select\("\*"\)/);
  // Sin proyecto no se arma nada: se dice por qué.
  assert.match(panel, /const no = porQueNoSeEnvia\(obra\);\s+if \(no\) \{ setError\(no\); return; \}/);

  const exportar = codigoDe("../src/modules/controlObra/exportarPresupuestoActualizado.js");
  assert.match(exportar, /if \(modo === "archivo"\) return new File\(\[doc\.output\("blob"\)\], nombre, \{ type: "application\/pdf" \}\);/);
});

test("la ventana ofrece la copia a quien lo manda y avisa con lo que trae de entrada", () => {
  const ventana = codigoDe("../src/modules/leads/PedirAprobacion.jsx");
  assert.match(ventana, /className="con-copia-a-mi"/);
  assert.match(ventana, /useState\(!!deEntrada\?\.copia\)/, "sin `deEntrada` la copia nace sin tildar: lo de siempre no cambia");
  assert.match(ventana, /copia: copia && !!miCorreo, adjuntar: !!deEntrada\?\.adjuntar/);
  assert.match(ventana, /useState\(deEntrada\?\.titulo \|\| ""\)/);
  assert.match(ventana, /useState\(\(\) => \[\.\.\.\(deEntrada\?\.archivos \|\| \[\]\)\]\)/);
  // Solo se avisa a la pantalla que la abrió cuando el pedido quedó hecho.
  assert.match(ventana, /if \(pedido\) onEnviado\?\.\(\{ titulo: el\?\.texto \|\| que, enviadoA \}\);/);
  // Con el enlace del cliente apagado no hay callejón sin salida: se prende ahí mismo y la ventana sigue.
  assert.match(ventana, /<EnlaceDelCliente lead=\{lead\} onCambio=\{async \(\) => setEnlace\(await enlaceDelClienteDe\(lead\.id\)\)\} \/>/);
  const proyecto = codigoDe("../src/modules/leads/proyecto.js");
  assert.match(proyecto, /\.\.\.\(copia \? \{ copia: true \} : \{\}\),\s+\.\.\.\(adjuntar \? \{ adjuntar: true \} : \{\}\),/);
});
