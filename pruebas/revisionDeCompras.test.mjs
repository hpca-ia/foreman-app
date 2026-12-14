// Lo que encontró la revisión del módulo de órdenes de compra (Hernán,
// 3/12/2026: «revisame el módulo de ODC completo») y quedó arreglado.
//
//   node --test pruebas/

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { avisoDeCopiaVieja, yaTieneOtroDocumento, leadDeLaTarea, AVISO_YA_TIENE_DOCUMENTO } from "../src/modules/compras/copiaAlDia.js";
import { montoDelVisto } from "../src/modules/compras/montoDelVisto.js";
import { montoAlAprobarEntera, ivaDelPapel, TARIFAS_DE_IVA } from "../src/modules/compras/porRenglones.js";
import { vistoVigente } from "../api/_vistoVigente.js";

const codigoDe = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const ETIQUETAS = { aprobada: { label: "Aprobada" }, comprada: { label: "Comprada" }, requiere_info: { label: "Devuelta" } };

// ── El enlace del correo ────────────────────────────────────────────────

test("la llave del correo vale solo mientras el pedido espera ESE visto", () => {
  const tarea = { id: 70 };
  assert.equal(vistoVigente({ estado: "pendiente_aprobacion", tarea_id: 70 }, tarea), true);
  // Ya se decidió en FOREMAN: aprobada, comprada, devuelta… la llave no mueve nada.
  for (const estado of ["aprobada", "comprada", "recibida", "requiere_info", "anulada", "borrador"]) {
    assert.equal(vistoVigente({ estado, tarea_id: 71 }, tarea), false, estado);
  }
  // Se devolvió y se reenvió: hay un pedido de visto más nuevo, con otra tarea.
  assert.equal(vistoVigente({ estado: "pendiente_aprobacion", tarea_id: 88 }, tarea), false);
  // Los números llegan como texto o como número.
  assert.equal(vistoVigente({ estado: "pendiente_aprobacion", tarea_id: "70" }, tarea), true);
  // Sin pedido —una aprobación que no es de compras— no hay con qué comparar.
  assert.equal(vistoVigente(null, tarea), true);
});

test("el servidor mira la llave antes de escribir nada, y la página lo dice en vez de ofrecer los botones", () => {
  const s = codigoDe("../api/portal.js");
  const decidir = s.slice(s.indexOf("async function decidirAprobacion"));
  const mira = decidir.indexOf("if (!vistoVigente(compra, tarea)) return res.status(200).json({ ok: true, ya: \"en_foreman\", estado: compra.estado });");
  const escribe = decidir.indexOf("method: \"PATCH\"");
  assert.ok(mira > 0 && mira < escribe, "se comprueba antes del primer PATCH");
  assert.match(s, /vigente: vistoVigente\(compra, tarea\),/);
  const p = codigoDe("../src/portal/AprobarCompra.jsx");
  assert.match(p, /\|\| \(datos\.vigente === false \? "en_foreman" : null\);/);
  assert.match(p, /if \(d\?\.ya === "en_foreman"\) \{/);
  assert.match(p, /Esta compra ya se decidió en FOREMAN\./);
  assert.match(p, /Hay un pedido de visto más nuevo para esta compra\./);
});

test("el botón del correo dice lo que queda comprometido, no el estimado de quien pidió", () => {
  // Estimado 500 y una cotización de 1.200: lo que se aprueba es 1.200.
  assert.deepEqual(montoDelVisto({ id: 1, monto: null, monto_estimado: 500 }, [{ id: 9, tipo: "cotizacion", monto: 1200 }]), { monto: 1200, de: "cotizacion" });
  // Lo acordado —la cotización elegida, o la parte aprobada— manda.
  assert.deepEqual(montoDelVisto({ id: 1, monto: 300, proforma_id: 9, monto_estimado: 500 }, [{ id: 9, tipo: "cotizacion", monto: 1200 }]), { monto: 300, de: "acordado" });
  assert.deepEqual(montoDelVisto({ id: 1, proforma_id: 8 }, [{ id: 8, tipo: "cotizacion", monto: 900 }, { id: 9, tipo: "cotizacion", monto: 1200 }]), { monto: 900, de: "cotizacion" });
  // Varias y ninguna elegida: no se sabe con cuál se compra. Ningún número.
  assert.equal(montoDelVisto({ id: 1, monto_estimado: 500 }, [{ id: 8, tipo: "cotizacion", monto: 900 }, { id: 9, tipo: "cotizacion", monto: 1200 }]), null);
  // Solo el estimado: se dice como estimado.
  assert.deepEqual(montoDelVisto({ id: 1, monto_estimado: 500 }, []), { monto: 500, de: "estimado" });
  // Un comprobante o un respaldo no son una cotización.
  assert.deepEqual(montoDelVisto({ id: 1, monto_estimado: 500 }, [{ id: 3, tipo: "pago", monto: 80 }]), { monto: 500, de: "estimado" });
  assert.equal(montoDelVisto({ id: 1 }, []), null);
  const p = codigoDe("../src/portal/AprobarCompra.jsx");
  assert.match(p, /seAprueba\.de === "estimado" \? `Apruebo esta compra · estimado \$\{plata\(seAprueba\.monto\)\}`/);
  assert.doesNotMatch(p, /Apruebo esta compra · \$\{plata\(compra\.monto_estimado\)\}/);
  const pdf = codigoDe("../src/modules/compras/pdfSolicitud.js");
  assert.match(pdf, /seAprueba\.de === "estimado" \? "ESTIMADO DE QUIEN PIDE" : autorizada \? "VALOR AUTORIZADO" : "LO QUE SE APRUEBA"/);
});

// ── La copia de la ventana ──────────────────────────────────────────────

test("si el pedido ya no está como lo tiene la ventana, no se mueve y se dice", () => {
  assert.equal(avisoDeCopiaVieja({ estado: "aprobada" }, { estado: "aprobada" }, ETIQUETAS), "");
  assert.equal(avisoDeCopiaVieja({ estado: "pendiente_aprobacion" }, { estado: "aprobada" }, ETIQUETAS),
    "Este pedido cambió mientras lo tenías abierto: ahora está en «Aprobada». Cerrá esta ventana y volvé a abrirlo.");
  // Si no se pudo leer la base, no frena nada.
  assert.equal(avisoDeCopiaVieja({ estado: "aprobada" }, null, ETIQUETAS), "");
  assert.equal(avisoDeCopiaVieja({}, { estado: "aprobada" }, ETIQUETAS), "");
  const c = codigoDe("../src/modules/compras/compras.js");
  const mover = c.slice(c.indexOf("export async function moverA"), c.indexOf("async function pedirElVistoPorCorreo"));
  assert.ok(mover.indexOf("if (vieja) return { error: vieja, cambio: true };") < mover.indexOf("supabase.from(\"tasks\")"), "se comprueba antes de tocar ninguna tarea");
  // La tarea que se cierra es la que el pedido tiene hoy.
  assert.match(mover, /const tareaDeAntes = ahora \? ahora\.tarea_id : solicitud\.tarea_id;/);
  // Y al aprobar por renglones se mira ANTES de escribir la decisión.
  const v = codigoDe("../src/modules/compras/ModalSolicitud.jsx");
  const aprobar = v.slice(v.indexOf("const aprobar = () => hacer("), v.indexOf("const devolver = () => hacer("));
  assert.ok(aprobar.indexOf("await siCambioElPedido(viva)") < aprobar.indexOf("await guardarDecisiones("), "primero se mira, después se escribe");
});

test("el mismo pedido no entra dos veces al control", () => {
  assert.equal(yaTieneOtroDocumento({ factura_id: null }, { factura_id: 90 }), true);
  assert.equal(yaTieneOtroDocumento({ factura_id: 90 }, { factura_id: 90 }), false);
  assert.equal(yaTieneOtroDocumento({ factura_id: "90" }, { factura_id: 90 }), false);
  assert.equal(yaTieneOtroDocumento({ factura_id: null }, { factura_id: null }), false);
  assert.equal(yaTieneOtroDocumento({ factura_id: null }, null), false);
  assert.match(AVISO_YA_TIENE_DOCUMENTO, /no se cargó de nuevo/);
  const c = codigoDe("../src/modules/compras/compras.js");
  const facturar = c.slice(c.indexOf("export async function facturarCompra"));
  assert.ok(facturar.indexOf("if (yaTieneOtroDocumento(solicitud, await pedidoAhora(solicitud.id))) return { error: AVISO_YA_TIENE_DOCUMENTO };")
    < facturar.indexOf("supabase.from(\"obras\")"), "antes de leer o escribir nada del control");
  // Después de cada paso que salió, la ventana lo sabe: apretar de nuevo no repite lo hecho.
  const v = codigoDe("../src/modules/compras/ModalSolicitud.jsx");
  assert.match(v, /s = \{ \.\.\.viva, \.\.\.r\.campos \};\s+setViva\(s\);/);
  assert.match(v, /setViva\(v => \(\{ \.\.\.v, factura_id: f\.factura\.id \}\)\);/);
  // Y «subir otro papel» mira la factura que el pedido tiene hoy.
  assert.match(codigoDe("../src/modules/compras/datosDePendientes.js"), /const hoy = await pedidoAhora\(solicitud\.id\);\s+if \(hoy\?\.factura_id != null\) solicitud = \{ \.\.\.solicitud, factura_id: hoy\.factura_id \};/);
});

test("un gasto de oficina sí genera su tarea: «oficina» no es un proyecto", () => {
  assert.equal(leadDeLaTarea("oficina"), null);
  assert.equal(leadDeLaTarea(""), null);
  assert.equal(leadDeLaTarea(null), null);
  assert.equal(leadDeLaTarea("15"), 15);
  assert.equal(leadDeLaTarea(15), 15);
  assert.match(codigoDe("../src/modules/compras/compras.js"), /title: titulo, lead_id: leadDeLaTarea\(solicitud\.lead_id\), assignee_id: paraQuien,/);
  // Y al mandar, el estado y la tarea son los de hoy, no los del formulario.
  assert.match(codigoDe("../src/modules/compras/ModalSolicitud.jsx"), /s = \{ \.\.\.s, \.\.\.form, estado: s\.estado, tarea_id: s\.tarea_id \};/);
});

// ── Aprobar por renglones ───────────────────────────────────────────────

test("aprobar entera después de una parte devuelve el monto al de su papel, aunque los renglones ya no lo recuerden", () => {
  const cot = [{ id: 5, monto: 1000 }];
  // Parte de 300 sobre una cotización de 1.000; se volvió a leer y los renglones quedaron sin marca.
  assert.deepEqual(montoAlAprobarEntera({ solicitud: { monto: 300, proforma_id: 5 }, cotizaciones: cot, enJuego: cot[0] }), { monto: 1000 });
  // Se borró aquella cotización y se subió otra: el monto era de un papel que ya no está.
  assert.deepEqual(montoAlAprobarEntera({ solicitud: { monto: 300, proforma_id: 5 }, cotizaciones: [{ id: 9, monto: 800 }], enJuego: { id: 9, monto: 800 } }), { monto: null, proforma_id: null });
  // Con los renglones todavía marcados, como antes.
  assert.deepEqual(montoAlAprobarEntera({ solicitud: { monto: 300, proforma_id: 5 }, cotizaciones: cot, enJuego: cot[0], habiaDecision: true }), { monto: 1000 });
  assert.deepEqual(montoAlAprobarEntera({ solicitud: { monto: null, proforma_id: null }, cotizaciones: cot, enJuego: cot[0], habiaDecision: true }), { monto: 1000 });
  // Lo de siempre no se toca: elegida con su mismo monto, o nadie eligió nada.
  assert.equal(montoAlAprobarEntera({ solicitud: { monto: 1000, proforma_id: 5 }, cotizaciones: cot, enJuego: cot[0] }), null);
  assert.equal(montoAlAprobarEntera({ solicitud: { monto: null, proforma_id: null }, cotizaciones: cot, enJuego: cot[0] }), null);
  assert.equal(montoAlAprobarEntera({ solicitud: { monto: null, proforma_id: 5 }, cotizaciones: [{ id: 5, monto: null }], enJuego: null }), null);
});

test("una lectura que termina después de la decisión no pisa los renglones decididos", () => {
  const r = codigoDe("../src/modules/compras/renglones.js");
  const leer = r.slice(r.indexOf("export async function leerYGuardar"), r.indexOf("export async function guardarDecisiones"));
  const mira = leer.indexOf("if (pedido?.estado && !SE_PUEDE_LEER.includes(pedido.estado)) return { yaSeDecidio: true };");
  assert.ok(mira > 0 && mira < leer.indexOf(".delete().eq(\"adjunto_id\", adjunto.id)"), "se mira el pedido antes de borrar los renglones");
  // Y mientras NOVA lee, no se aprueba sobre los renglones que están por cambiar.
  assert.match(codigoDe("../src/modules/compras/ModalSolicitud.jsx"), /if \(enJuego && enJuego\.id in leyendoRenglones\) return \{ error: "NOVA está leyendo los renglones de esta cotización\./);
});

test("el IVA parejo es una tarifa que existe", () => {
  assert.deepEqual(TARIFAS_DE_IVA, [5, 15]);
  // 600 al 15 % y 400 al 0 %: 90 de IVA es el 9 % del subtotal, y no es parejo.
  assert.equal(ivaDelPapel({ subtotal: 1000, iva: 90, total: 1090 }).tipo, "no-se-reparte");
  assert.deepEqual(ivaDelPapel({ subtotal: 1000, iva: 150, total: 1150 }), { tipo: "parejo", pct: 15 });
});

// ── El pago y la lista ──────────────────────────────────────────────────

test("subir el comprobante registra lo que se escribió al lado, no siempre todo el saldo", () => {
  const v = codigoDe("../src/modules/compras/ModalSolicitud.jsx");
  // Desde el 13/12/2026 «Se pagó» y «Subir comprobante de pago» son la misma función.
  assert.match(v, /const escrito = String\(pago\.monto \?\? ""\)\.trim\(\) !== "" \? pago\.monto : porPagarHoy \? String\(porPagarHoy\.monto\) : pago\.monto;/);
  assert.match(v, /const err = await registrarPago\(viva, \{ monto: escrito,/);
  assert.match(v, /: await registrarElPago\(archivo, "Registrado al subir el comprobante"\);/);
  // Y el papel de un pago que ya está registrado no registra otro.
  assert.match(v, /deUnPagoHecho\.current\s*\? await subirElComprobante\(/);
});

test("el total de la lista es la suma de lo que muestra cada fila", () => {
  const p = codigoDe("../src/modules/compras/ModuloCompras.jsx");
  assert.match(p, /const montoDe = s => montoDeSolicitud\(s, adjuntos\)\.monto \|\| 0;/);
  assert.match(p, /const sumaListas = listas\.reduce\(\(t, s\) => t \+ montoDe\(s\), 0\);/);
  assert.match(p, /<BuscadorDeGastos filas=\{conSuMonto\(base\)\}/);
});
