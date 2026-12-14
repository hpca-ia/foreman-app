// EL CORREO DE UNA TAREA DE COMPRAS: qué se paga, a quién y cuánto.
//
// Hernán, 14/12/2026: «estoy recibiendo este correo de tarea; no es una tarea,
// esto debe ser un aviso a Johanna de pago». Decía «Tarea · Sin fecha ·
// Prioridad: Media» y no decía la plata. Acá se arma lo que hace falta para
// pagar; la cuenta del proveedor no viaja por correo: se dice que está en la orden.
//
// Sin base ni envío (pruebas/avisoDePago.test.mjs).

import { esc } from "./_correo.js";
import { anticipoDe, anticipoEnPalabras, plata } from "./_anticipo.js";

const limpio = v => String(v ?? "").replace(/\s+/g, " ").trim();

/** Lo que se lee de la orden: columnas por nombre. */
export const DE_LA_ORDEN = "id,tr,descripcion,proveedor,monto,anticipo_pct,anticipo_monto,estado,solicitante_nombre";

/** ¿Es un aviso de pago —«Pagar N° 84…», «Pagar anticipo N° 2…»— o la compra recién aprobada? */
export const queAvisa = titulo => (/^Pagar /.test(limpio(titulo)) ? "pago" : /^Comprar /.test(limpio(titulo)) ? "compra" : null);

/**
 * @param tarea      la de `tasks`
 * @param orden      la de `compras_solicitudes`, o null
 * @param conCuenta  la orden ya tiene la cuenta del proveedor
 * @returns null si no es de estas; si no { asunto, titulo, subtitulo, cuerpo }
 */
export function correoDeLaCompra({ tarea, orden, proyecto = "", conCuenta = false, app }) {
  const que = queAvisa(tarea?.title);
  if (!que || !orden) return null;
  const titulo = limpio(tarea.title);
  const anticipo = anticipoDe(orden, orden.monto);
  const total = Number(orden.monto) > 0 ? plata(orden.monto) : "";
  const filas = [
    ["Proveedor", limpio(orden.proveedor)],
    ["Qué es", limpio(orden.descripcion)],
    // En el aviso de pago, cuánto sale ahora ya está en el título; acá, sobre qué.
    [que === "pago" ? "Aprobado" : "Se paga al comprar", anticipo ? `Un anticipo: ${anticipoEnPalabras(anticipo)}` : total ? `${que === "pago" ? "El total" : "Todo"}: ${total}` : ""],
    ["Proyecto", limpio(proyecto)],
    ["La pidió", limpio(orden.solicitante_nombre)],
  ].filter(([, v]) => v);
  return {
    titulo, asunto: `${que === "pago" ? "Para pagar" : "Compra aprobada"}: ${titulo.replace(/^(Pagar|Comprar) /, "")}`,
    subtitulo: `${que === "pago" ? "Aviso de pago" : "Compra aprobada"}${proyecto ? ` · ${limpio(proyecto)}` : ""}`,
    cuerpo: `
        <table role="presentation" cellpadding="0" cellspacing="0" style="font-size:14px;color:#111827;margin:0 0 14px">
          ${filas.map(([k, v]) => `<tr><td style="padding:3px 14px 3px 0;color:#6B7280;vertical-align:top;white-space:nowrap">${esc(k)}</td><td style="padding:3px 0">${esc(v)}</td></tr>`).join("")}
        </table>
        <p style="font-size:13px;color:#4B5563;margin:0 0 12px">${que === "pago"
    ? `${conCuenta ? "La cuenta del proveedor está en la orden. " : "La orden todavía no tiene la cuenta del proveedor. "}Al registrar el pago con su comprobante, este aviso se cierra solo.`
    : conCuenta ? "La cuenta del proveedor está en la orden." : "La orden todavía no tiene la cuenta del proveedor."}</p>
        <a href="${app}" style="display:inline-block;background:#0F3D3E;color:#fff;padding:11px 22px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">Abrir FOREMAN →</a>`,
  };
}
