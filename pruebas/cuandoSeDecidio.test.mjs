// Cuándo se aprobó, se devolvió o se anuló cada orden, dicho en la lista.
//
// Hernán, 3/12/2026: «sería interesante ver en las aprobadas o negadas, etc.,
// en qué fecha se aprobó, devolvió o negó».
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  DEL_HISTORIAL, fechaCorta, ultimoPasoA, decisionDeLaOrden, decisionesDeLasOrdenes, decisionEnPalabras,
} from "../src/modules/compras/cuandoSeDecidio.js";

const codigoDe = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
// Al mediodía, para que el día sea el mismo en cualquier huso.
const dia = (d, mes = 12, anio = 2026) => new Date(anio, mes - 1, d, 12, 0, 0).toISOString();
const HOY = new Date(2026, 11, 3, 12, 0, 0);

test("la fecha corta: día y mes, y el año solo cuando no es el de hoy", () => {
  assert.equal(fechaCorta(dia(1), HOY), "1 dic");
  assert.equal(fechaCorta(dia(26, 11), HOY), "26 nov");
  assert.equal(fechaCorta(dia(15, 12, 2025), HOY), "15 dic 2025");
  assert.equal(fechaCorta(null, HOY), "");
  assert.equal(fechaCorta("no es una fecha", HOY), "");
});

test("CON EL VISTO: la fecha y el nombre del visto, que están en la orden; valga el paso en que valga", () => {
  for (const estado of ["aprobada", "comprada", "recibida"]) {
    const d = decisionDeLaOrden({ id: 1, estado, aprobado_at: dia(1), aprobador_nombre: "Ana Pérez" });
    assert.deepEqual(d, { verbo: "aprobada", cuando: dia(1), quien: "Ana Pérez" }, estado);
    assert.equal(decisionEnPalabras(d, HOY), "aprobada el 1 dic · Ana");
  }
});

test("SIN LA FECHA ESCRITA NO SE DICE NADA: no se inventa con la de creación ni con la de hoy", () => {
  assert.equal(decisionDeLaOrden({ id: 1, estado: "aprobada", aprobado_at: null, created_at: dia(1) }), null);
  assert.equal(decisionDeLaOrden({ id: 2, estado: "requiere_info", created_at: dia(1) }, []), null);
  assert.equal(decisionDeLaOrden({ id: 3, estado: "anulada", aprobado_at: dia(1) }, []), null);
  assert.equal(decisionDeLaOrden({ id: 4, estado: "borrador", created_at: dia(1) }), null);
  assert.equal(decisionEnPalabras(null, HOY), "");
  assert.equal(decisionEnPalabras({ verbo: "aprobada", cuando: null, quien: "Ana" }, HOY), "");
});

test("DEVUELTA: el último paso que la devolvió, con quién; un comentario no es una devolución", () => {
  const historial = [
    { solicitud_id: 5, estado_anterior: "pendiente_aprobacion", estado_nuevo: "requiere_info", usuario_nombre: "Ana Pérez", created_at: dia(20, 11) },
    { solicitud_id: 5, estado_anterior: "requiere_info", estado_nuevo: "pendiente_aprobacion", usuario_nombre: "Luis", created_at: dia(22, 11) },
    { solicitud_id: 5, estado_anterior: "pendiente_aprobacion", estado_nuevo: "requiere_info", usuario_nombre: "Beto Ruiz", created_at: dia(26, 11) },
    { solicitud_id: 5, estado_anterior: "requiere_info", estado_nuevo: "requiere_info", usuario_nombre: "Luis", created_at: dia(27, 11) },
  ];
  const d = decisionDeLaOrden({ id: 5, estado: "requiere_info" }, historial);
  assert.deepEqual(d, { verbo: "devuelta", cuando: dia(26, 11), quien: "Beto Ruiz" });
  assert.equal(decisionEnPalabras(d, HOY), "devuelta el 26 nov · Beto");
});

test("ANULADA: el último paso que la anuló, con quién", () => {
  const historial = [
    { solicitud_id: 6, estado_anterior: "aprobada", estado_nuevo: "anulada", usuario_nombre: "Ana Pérez", created_at: dia(3) },
    { solicitud_id: 6, estado_anterior: "anulada", estado_nuevo: "anulada", usuario_nombre: "Luis", created_at: dia(4) },
  ];
  const d = decisionDeLaOrden({ id: 6, estado: "anulada", aprobado_at: dia(1), aprobador_nombre: "Beto" }, historial);
  assert.deepEqual(d, { verbo: "anulada", cuando: dia(3), quien: "Ana Pérez" });
  assert.equal(decisionEnPalabras(d, HOY), "anulada el 3 dic · Ana");
});

test("POR APROBAR: desde cuándo espera el visto; la reenviada, desde que volvió", () => {
  const historial = [
    { solicitud_id: 7, estado_anterior: "borrador", estado_nuevo: "pendiente_aprobacion", usuario_nombre: "Luis", created_at: dia(20, 11) },
    { solicitud_id: 7, estado_anterior: "pendiente_aprobacion", estado_nuevo: "requiere_info", usuario_nombre: "Ana", created_at: dia(22, 11) },
    { solicitud_id: 7, estado_anterior: "requiere_info", estado_nuevo: "pendiente_aprobacion", usuario_nombre: "Luis", created_at: dia(2) },
  ];
  const s = { id: 7, estado: "pendiente_aprobacion", enviado_at: dia(20, 11) };
  assert.equal(decisionEnPalabras(decisionDeLaOrden(s, historial), HOY), "espera el visto desde el 2 dic");
  // Sin su historial a mano, la fecha del primer pedido de visto.
  assert.equal(decisionEnPalabras(decisionDeLaOrden(s, []), HOY), "espera el visto desde el 20 nov");
  assert.equal(decisionDeLaOrden({ id: 8, estado: "pendiente_aprobacion" }, []), null);
});

test("ultimoPasoA: no cuenta los comentarios ni los pasos sin fecha", () => {
  assert.equal(ultimoPasoA([{ estado_anterior: "anulada", estado_nuevo: "anulada", created_at: dia(1) }], "anulada"), null);
  assert.equal(ultimoPasoA([{ estado_anterior: "aprobada", estado_nuevo: "anulada", created_at: null }], "anulada"), null);
  assert.equal(ultimoPasoA(null, "anulada"), null);
});

test("toda la lista de una vez: a cada orden, lo suyo; la que no tiene fecha no aparece", () => {
  const ordenes = [
    { id: 1, estado: "recibida", aprobado_at: dia(1), aprobador_nombre: "Ana Pérez" },
    { id: 2, estado: "requiere_info" },
    { id: 3, estado: "anulada" },
    { id: 4, estado: "borrador" },
    { id: 5, estado: "requiere_info" },
  ];
  const pasos = [
    { solicitud_id: 2, estado_anterior: "pendiente_aprobacion", estado_nuevo: "requiere_info", usuario_nombre: "Beto", created_at: dia(26, 11) },
    { solicitud_id: 3, estado_anterior: "aprobada", estado_nuevo: "anulada", usuario_nombre: "Ana", created_at: dia(3) },
  ];
  const d = decisionesDeLasOrdenes(ordenes, pasos);
  assert.deepEqual(Object.keys(d).sort(), ["1", "2", "3"]);
  assert.equal(d[1].verbo, "aprobada");
  assert.equal(d[2].quien, "Beto");
  assert.equal(d[3].verbo, "anulada");
  assert.deepEqual(decisionesDeLasOrdenes([], []), {});
  assert.deepEqual(decisionesDeLasOrdenes(null, null), {});
});

test("la lista lo pide una vez para todas y lo pone debajo del estado", () => {
  const compras = codigoDe("../src/modules/compras/compras.js");
  const carga = compras.slice(compras.indexOf("export async function decisionesDeLasCompras"), compras.indexOf("* Guardar SOLO contra qué va la compra."));
  // Columnas por su nombre, y solo de las órdenes cuya fecha vive en el historial.
  assert.match(carga, /\.select\("solicitud_id,estado_anterior,estado_nuevo,usuario_nombre,created_at"\)/);
  assert.match(carga, /DEL_HISTORIAL\.includes\(s\.estado\)/);
  assert.deepEqual(DEL_HISTORIAL, ["pendiente_aprobacion", "requiere_info", "anulada"]);
  const lista = codigoDe("../src/modules/compras/ModuloCompras.jsx");
  assert.match(lista, /decisionesDeLasCompras\(s \|\| \[\]\)\.then\(setDecisiones, \(\) => \{\}\)/);
  assert.match(lista, /className="cuando-se-decidio"/);
});
