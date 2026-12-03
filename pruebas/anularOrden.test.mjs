// Anular una orden de compra y volver a ponerla a esperar el visto.
//
// Hernán, 3/12/2026: «¿Quién tiene potestad de anular una ODC… quien la crea?
// ¿o admin? Quien crea la ODC debe poder reactivar la ODC en caso de que deba
// Admin volver a revisar para aprobación». Y qué reactiva quien la creó —una
// anulada, una ya aprobada que cambió, o las dos—: «las dos».
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  SE_PUEDEN_ANULAR, puedeAnular, trabaParaAnular, avisoAlAnular, puedeReactivarAnulada, puedePedirElVistoDeNuevo,
  ultimaAnulacion, AL_REACTIVAR_UNA_ANULADA,
} from "../src/modules/compras/anulacion.js";
import { CATEGORIAS, YA_APROBADAS } from "../src/modules/compras/categorias.js";

const codigoDe = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const orden = (estado, mas = {}) => ({ id: 7, estado, solicitante_id: 10, descripcion: "Pintura", ...mas });
const QUIEN_LA_PIDIO = { esMia: true }, COMPRAS = { gestiona: true }, GERENCIA = { aprueba: true }, OTRA_PERSONA = {};

test("QUIÉN ANULA: quien la pidió mientras no se haya comprado", () => {
  for (const estado of ["pendiente_aprobacion", "requiere_info", "aprobada"]) {
    assert.equal(puedeAnular({ solicitud: orden(estado), ...QUIEN_LA_PIDIO }), true, estado);
  }
  for (const estado of ["comprada", "recibida"]) {
    assert.equal(puedeAnular({ solicitud: orden(estado), ...QUIEN_LA_PIDIO }), false, estado);
  }
});

test("QUIÉN ANULA: compras y gerencia, siempre", () => {
  for (const estado of SE_PUEDEN_ANULAR) {
    assert.equal(puedeAnular({ solicitud: orden(estado), ...COMPRAS }), true, `compras · ${estado}`);
    assert.equal(puedeAnular({ solicitud: orden(estado), ...GERENCIA }), true, `gerencia · ${estado}`);
  }
});

test("nadie más anula: ver una orden no es poder anularla", () => {
  for (const estado of SE_PUEDEN_ANULAR) {
    assert.equal(puedeAnular({ solicitud: orden(estado), ...OTRA_PERSONA }), false, estado);
  }
});

test("un borrador no se anula (se borra: nadie más lo vio) y una anulada no se anula dos veces", () => {
  for (const quien of [QUIEN_LA_PIDIO, COMPRAS, GERENCIA]) {
    assert.equal(puedeAnular({ solicitud: orden("borrador"), ...quien }), false);
    assert.equal(puedeAnular({ solicitud: orden("anulada"), ...quien }), false);
  }
  assert.equal(puedeAnular({}), false);
  assert.equal(puedeAnular(), false);
});

test("con su documento en el control no se anula: primero el documento, allá", () => {
  const traba = trabaParaAnular(orden("recibida", { factura_id: 91 }));
  assert.match(traba, /documento en el control de obra/);
  assert.match(traba, /Anulá primero ese documento/);
  assert.equal(trabaParaAnular(orden("recibida", { factura_id: null })), "");
  assert.equal(trabaParaAnular(orden("aprobada")), "");
});

test("un pago anotado no frena, pero se avisa antes: anular no lo borra", () => {
  const conPago = orden("aprobada", { pagado_at: "2026-12-01T15:00:00Z", pagado_monto: 100 });
  assert.equal(trabaParaAnular(conPago), "");
  assert.match(avisoAlAnular(conPago), /pago anotado/);
  assert.match(avisoAlAnular(conPago), /no lo borra/);
  assert.equal(avisoAlAnular(orden("aprobada")), "");
});

test("REACTIVAR UNA ANULADA: quien la pidió, compras y gerencia; nadie más, y solo si está anulada", () => {
  for (const quien of [QUIEN_LA_PIDIO, COMPRAS, GERENCIA]) {
    assert.equal(puedeReactivarAnulada({ solicitud: orden("anulada"), ...quien }), true);
    assert.equal(puedeReactivarAnulada({ solicitud: orden("aprobada"), ...quien }), false);
  }
  assert.equal(puedeReactivarAnulada({ solicitud: orden("anulada"), ...OTRA_PERSONA }), false);
});

test("UNA APROBADA QUE CAMBIÓ: quien la pidió pide el visto de nuevo, mientras no se haya comprado", () => {
  assert.equal(puedePedirElVistoDeNuevo({ solicitud: orden("aprobada"), esMia: true }), true);
  assert.equal(puedePedirElVistoDeNuevo({ solicitud: orden("aprobada"), esMia: false }), false);
  for (const estado of ["borrador", "pendiente_aprobacion", "requiere_info", "comprada", "recibida", "anulada"]) {
    assert.equal(puedePedirElVistoDeNuevo({ solicitud: orden(estado), esMia: true }), false, estado);
  }
});

test("quién la anuló, cuándo y por qué sale del historial; vale la última, y un comentario sobre una anulada no es otra anulación", () => {
  const historial = [
    { estado_anterior: "borrador", estado_nuevo: "pendiente_aprobacion", usuario_nombre: "Residente", created_at: "2026-12-01T10:00:00Z" },
    { estado_anterior: "pendiente_aprobacion", estado_nuevo: "anulada", usuario_nombre: "Residente", comentario: "se pidió dos veces", created_at: "2026-12-01T11:00:00Z" },
    { estado_anterior: "anulada", estado_nuevo: "pendiente_aprobacion", usuario_nombre: "Residente", created_at: "2026-12-02T09:00:00Z" },
    { estado_anterior: "pendiente_aprobacion", estado_nuevo: "anulada", usuario_nombre: "Gerencia", comentario: " ya no hace falta ", created_at: "2026-12-03T09:00:00Z" },
    { estado_anterior: "anulada", estado_nuevo: "anulada", usuario_nombre: "Otra", comentario: "un comentario", created_at: "2026-12-03T10:00:00Z" },
  ];
  assert.deepEqual(ultimaAnulacion(historial), { cuando: "2026-12-03T09:00:00Z", quien: "Gerencia", comentario: "ya no hace falta" });
  assert.equal(ultimaAnulacion([]), null);
  assert.equal(ultimaAnulacion(null), null);
});

test("al reactivar una anulada se limpian las marcas de comprada y recibida, y nada más", () => {
  assert.deepEqual(Object.keys(AL_REACTIVAR_UNA_ANULADA).sort(),
    ["comprado_at", "comprado_nombre", "comprado_por", "recibido_at", "recibido_nombre", "recibido_por"]);
  assert.ok(Object.values(AL_REACTIVAR_UNA_ANULADA).every(v => v === null));
});

test("UNA ANULADA NO CUENTA: tiene su ficha, y no es ni «aprobada» ni «abierta»", () => {
  const anuladas = CATEGORIAS.find(c => c.id === "anuladas");
  assert.equal(anuladas.filtra(orden("anulada")), true);
  for (const c of CATEGORIAS.filter(c => !["anuladas", "todas"].includes(c.id))) {
    assert.equal(c.filtra(orden("anulada")), false, c.id);
  }
  assert.equal(YA_APROBADAS.includes("anulada"), false);
  const compras = codigoDe("../src/modules/compras/compras.js");
  const abiertas = compras.match(/export const ABIERTAS = \[([^\]]*)\]/)[1];
  assert.doesNotMatch(abiertas, /anulada/);
  // El círculo del menú pide por su nombre los estados que esperan a alguien.
  const app = codigoDe("../src/App.jsx");
  assert.match(app, /\.in\("estado", \["pendiente_aprobacion", "requiere_info", "aprobada"\]\)/);
});

test("ANULAR NO BORRA: pasa por el mismo paso que los demás (cierra la tarea, deja el historial) y pide el motivo", () => {
  const compras = codigoDe("../src/modules/compras/compras.js");
  const anular = compras.slice(compras.indexOf("export async function anularSolicitud"), compras.indexOf("export async function borrarSolicitud"));
  assert.match(anular, /if \(!porQue\) return \{ error: FALTA_EL_MOTIVO \}/);
  assert.match(anular, /trabaParaAnular\(/);
  assert.match(anular, /moverA\(solicitud, "anulada"/);
  assert.doesNotMatch(anular, /\.delete\(\)/);
  assert.doesNotMatch(anular, /storage/);
});

test("la ventana: el motivo va en su cuadro y son dos toques, sin ventanas del navegador", () => {
  const modal = codigoDe("../src/modules/compras/ModalSolicitud.jsx");
  assert.match(modal, /className="motivo-de-la-anulacion"/);
  assert.match(modal, /className="confirmar-la-anulacion"[^>]*disabled=\{ocupado \|\| !motivoDeAnular\.trim\(\)\}/);
  const cuadro = modal.slice(modal.indexOf("{anulando && puedeAnularla"), modal.indexOf("{/* Solo el botón que le toca a quien está mirando. */}"));
  assert.doesNotMatch(cuadro, /window\.(confirm|prompt)/);
  // Reactivar una anulada siempre vuelve a esperar el visto.
  const reactivar = modal.slice(modal.indexOf("const reactivarAnulada"), modal.indexOf("const pedirElVistoDeNuevo"));
  assert.match(reactivar, /moverA\(viva, "pendiente_aprobacion"/);
  assert.match(reactivar, /extra: AL_REACTIVAR_UNA_ANULADA/);
  // Y pedir el visto de nuevo exige decir qué cambió.
  const deNuevo = modal.slice(modal.indexOf("const pedirElVistoDeNuevo"), modal.indexOf("* Compras devuelve el pedido"));
  assert.match(deNuevo, /if \(!comentario\.trim\(\)\) return \{ error: FALTA_QUE_CAMBIO \}/);
  assert.match(deNuevo, /"pendiente_aprobacion"/);
});

test("el correo de una anulada dice que se anuló, no que es un comentario", () => {
  const aviso = codigoDe("../api/_aviso-compra.js");
  assert.match(aviso, /anulada \? `Orden anulada · /);
  assert.match(aviso, /No se borró: queda en «Anuladas»/);
});
