// Editar una orden de compra ya aprobada: la reabren el Director y el admin.
//
// Hernán, 25/12/2026: «En las órdenes de compra. Yo la aprobé pero quiero
// poder ingresar y volver a editarla, eso solo puedo hacer yo o admin. Editar
// valores o devolverla.» Corregida, vuelve a «Por aprobar»; solo sin pago; y
// quien la pidió ya no la reabre.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { laEscribeComoSuya, trabaParaEditar, puedeReabrirla, porQueNoSeEdita, puedeAbrirlaParaEditar,
  ANTES_DEL_VISTO, NOTA_AL_REABRIR, NOTA_AL_MANDARLA } from "../src/modules/compras/editarAprobada.js";

const codigoDe = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const modal = codigoDe("../src/modules/compras/ModalSolicitud.jsx");
const orden = (estado, mas = {}) => ({ id: 7, estado, solicitante_id: 3, ...mas });
const entre = (texto, desde, hasta) => {
  const a = texto.indexOf(desde), b = texto.indexOf(hasta, a + desde.length);
  assert.ok(a >= 0 && b > a, `no encuentro «${desde}» … «${hasta}»`);
  return texto.slice(a, b);
};

test("QUIEN LA PIDIÓ la escribe hasta el visto; aprobada, ya no", () => {
  for (const estado of ANTES_DEL_VISTO) assert.equal(laEscribeComoSuya({ esMia: true, estado }), true, estado);
  for (const estado of ["aprobada", "comprada", "recibida", "anulada"]) {
    assert.equal(laEscribeComoSuya({ esMia: true, estado }), false, estado);
  }
  // Una que se está escribiendo, todavía sin guardar, es de quien la escribe.
  assert.equal(laEscribeComoSuya({ editando: false }), true);
  // Otra persona, nunca por sí sola.
  assert.equal(laEscribeComoSuya({ esMia: false, estado: "pendiente_aprobacion" }), false);
});

test("EL DIRECTOR O EL ADMIN la escriben como suya solo después de tocar «Editar la orden», y mientras espera el visto", () => {
  const abierta = { esMia: false, reabre: true, abiertaParaEditar: true };
  assert.equal(laEscribeComoSuya({ ...abierta, estado: "pendiente_aprobacion" }), true);
  assert.equal(laEscribeComoSuya({ ...abierta, abiertaParaEditar: false, estado: "pendiente_aprobacion" }), false);
  // Si mientras tanto la aprobaron o la devolvieron, deja de estar abierta para ellos.
  for (const estado of ["aprobada", "requiere_info", "comprada"]) assert.equal(laEscribeComoSuya({ ...abierta, estado }), false, estado);
  // Abierta por alguien que no la reabre (un residente con la ventana vieja): nada.
  assert.equal(laEscribeComoSuya({ ...abierta, reabre: false, estado: "pendiente_aprobacion" }), false);
});

test("SOLO SIN PAGO: un pago o un documento en el control traban editarla, y se dice por qué", () => {
  assert.equal(trabaParaEditar(orden("aprobada")), "");
  assert.match(trabaParaEditar(orden("aprobada", { pagado_at: "2026-12-25T21:00:00Z", pagado_monto: 200 })), /Ya tiene un pago/);
  assert.match(trabaParaEditar(orden("aprobada", { pagado_monto: 50 })), /Ya tiene un pago/);
  assert.match(trabaParaEditar(orden("aprobada", { factura_id: 40 })), /documento en el control de obra/);
  // Lo que cambie va por donde decidió el 8/12.
  assert.match(trabaParaEditar(orden("aprobada", { pagado_monto: 50 })), /«Otro anticipo», por un «Alcance» o por el control de obra/);
});

test("«EDITAR LA ORDEN» en una aprobada: el Director o el admin, sin pago; nadie más, y en ningún otro paso", () => {
  assert.equal(puedeReabrirla({ solicitud: orden("aprobada"), reabre: true }), true);
  assert.equal(puedeReabrirla({ solicitud: orden("aprobada"), reabre: false }), false);
  assert.equal(puedeReabrirla({ solicitud: orden("aprobada", { pagado_monto: 10 }), reabre: true }), false);
  for (const estado of ["borrador", "requiere_info", "pendiente_aprobacion", "comprada", "recibida", "anulada"]) {
    assert.equal(puedeReabrirla({ solicitud: orden(estado), reabre: true }), false, estado);
  }
});

test("SIN EL BOTÓN, LA RAZÓN: aprobada con pago o ya comprada, a quien la podría reabrir", () => {
  assert.match(porQueNoSeEdita({ solicitud: orden("aprobada", { pagado_monto: 10 }), reabre: true }), /Ya tiene un pago/);
  assert.match(porQueNoSeEdita({ solicitud: orden("comprada"), reabre: true }), /Ya está comprada: no se puede editar/);
  assert.equal(porQueNoSeEdita({ solicitud: orden("aprobada"), reabre: true }), "");
  assert.equal(porQueNoSeEdita({ solicitud: orden("comprada"), reabre: false }), "");
  for (const estado of ["recibida", "anulada", "pendiente_aprobacion"]) assert.equal(porQueNoSeEdita({ solicitud: orden(estado), reabre: true }), "", estado);
});

test("MIENTRAS ESPERA EL VISTO, «Editar la orden» solo la abre: el Director o el admin, si no es suya y no la abrió ya", () => {
  assert.equal(puedeAbrirlaParaEditar({ estado: "pendiente_aprobacion", reabre: true }), true);
  assert.equal(puedeAbrirlaParaEditar({ estado: "pendiente_aprobacion", reabre: true, abiertaParaEditar: true }), false);
  assert.equal(puedeAbrirlaParaEditar({ estado: "pendiente_aprobacion", reabre: true, esMia: true }), false);
  assert.equal(puedeAbrirlaParaEditar({ estado: "pendiente_aprobacion", reabre: false }), false);
  assert.equal(puedeAbrirlaParaEditar({ estado: "aprobada", reabre: true }), false);
});

test("la ventana: quién reabre es el Director o el admin, y quien la pidió ya no tiene sus dos botones", () => {
  assert.match(modal, /const reabre = esAdmin\(currentUser\?\.role\);/);
  assert.match(modal, /const comoSuya = laEscribeComoSuya\(\{ editando, esMia, estado, reabre, abiertaParaEditar \}\);/);
  assert.match(modal, /const puedeEditarPedido = comoSuya && !congelada;/);
  assert.match(modal, /const soloMiro = editando && !esMia && !laAbriParaEditar;/);
  assert.match(modal, /const puedeEditarImputacion = \(comoSuya && !congelada\) \|\| apruebo \|\| gestionaCompras;/);
  // Borrar un papel y cambiar el anticipo: quien la escribe como suya, no quien la pidió.
  assert.match(modal, /\{comoSuya && \(\n\s*<button type="button" className="borrar-papel"/);
  assert.match(modal, /\(apruebo \|\| \(comoSuya && ANTES_DEL_VISTO\.includes\(estado\)\)\)/);
  assert.doesNotMatch(modal, /corregir-la-orden|Corregir la orden: vuelve a mí|puedeCorregirla/);
  assert.doesNotMatch(modal, /pedir-el-visto-de-nuevo|pedirElVistoDeNuevo/);
});

test("EDITARLA la vuelve a «Por aprobar» sin correo, mirando el pago como está ahora, y la deja abierta", () => {
  const editar = entre(modal, "const editarla = () => hacer(", "// Mientras espera el visto no se mueve");
  assert.match(editar, /trabaParaEditar\(\{ \.\.\.viva, \.\.\.\(\(await pagoDeLaOrdenAhora\(viva\.id\)\) \|\| \{\}\) \}\)/);
  assert.match(editar, /moverA\(viva, "pendiente_aprobacion"/);
  assert.match(editar, /comentario: comentario\.trim\(\) \|\| NOTA_AL_REABRIR/);
  assert.match(editar, /siguientes: \{ ok: personaDeCompras\(\), no: viva\.solicitante_id \}/);
  assert.match(editar, /sinCorreo: true/);
  assert.match(editar, /setAbiertaParaEditar\(true\)/);
  assert.match(editar, /return \{ cerrar: false \}/);
  assert.equal(NOTA_AL_REABRIR, "La abrió para editarla: vuelve a «Por aprobar».");
});

test("EL ADMIN LA MANDA AL VISTO cuando termina: guarda lo escrito, frena un papel sin monto, y ahí sí sale el correo", () => {
  assert.match(modal, /const laMandaAlVisto = laAbriParaEditar && !puedoDecidir;/);
  const mandar = entre(modal, "const mandarlaAlVisto = () => hacer(", "/**\n   * Compras devuelve el pedido");
  const [guarda, frena, mueve] = ["guardarSolicitud(viva.id, form)", "faltaParaElVisto(", 'moverA({ ...viva, ...form, estado: viva.estado, tarea_id: viva.tarea_id }, "pendiente_aprobacion"']
    .map(t => mandar.indexOf(t));
  assert.ok(guarda >= 0 && guarda < frena && frena < mueve, "guarda, mira el papel y recién ahí la manda");
  assert.match(mandar, /transferencia\.guardar\(viva\)/);
  assert.match(mandar, /comentario: comentario\.trim\(\) \|\| NOTA_AL_MANDARLA/);
  assert.match(mandar, /sinCorreo: String\(paraQuien\) === String\(currentUser\?\.id\)/);
  assert.equal(NOTA_AL_MANDARLA, "La corrigió y la manda a aprobar.");
});

test("los botones van en el renglón del paso, y «Devolver a quien la pidió» sigue pidiendo qué falta", () => {
  const paso = entre(modal, '<div className="pie-del-paso">', '<div className="pie-guardar-y-cerrar">');
  assert.match(paso, /\{puedeEditarla && \(\n\s*<Button className="editar-la-orden"[^>]*onClick=\{editarla\}/);
  assert.match(paso, /\{abreParaEditar && \(\n\s*<Button className="abrir-para-editar"[^>]*onClick=\{\(\) => setAbiertaParaEditar\(true\)\}/);
  assert.match(paso, /\{laMandaAlVisto && \(\n\s*<Button className="mandarla-al-visto"[^>]*onClick=\{mandarlaAlVisto\}/);
  assert.match(paso, /\{noSeEdita && \(\n\s*<span className="pie-nota no-se-edita">\{noSeEdita\}<\/span>/);
  assert.match(paso, /<Button className="devolver-la-aprobada" variant="outline" onClick=\{\(\) => devolverCompras\("pide"\)\}/);
  const devolver = entre(modal, "const devolverCompras = destino => hacer(", "// PAGAR UNA COMPRA DE OBRA");
  assert.match(devolver, /if \(!comentario\.trim\(\)\) return \{ error:/);
  assert.match(devolver, /aQuienPidio \? "requiere_info"/);
});

test("lo de la base al reabrirla: el paso, lo pagado y el documento, como están ahora", () => {
  const compras = codigoDe("../src/modules/compras/compras.js");
  const f = entre(compras, "export async function pagoDeLaOrdenAhora(id) {", "\n}\n");
  assert.match(f, /\.select\("id,estado,tarea_id,factura_id,pagado_at,pagado_monto"\)/);
  assert.doesNotMatch(f, /select\("\*"\)/);
});
