// NOVA REVISA LOS PAPELES DE LAS TR: lo que va y viene de la base, de NOVA y
// del SRI. Lo que se decide con lo leído está en papelDeLaTR.js.

import { supabase } from "../../lib/supabase";
import { enlaceArchivo } from "../../lib/archivos";
import { comprimirImagen, noEntraElArchivo } from "../../lib/imagenes";
import { LECTURA, textoDeNova } from "../../lib/modelos";
import { anotarCambio } from "../../lib/cambiosDeTR";
import { preguntarAlSri } from "../compras/sriDelPapel.js";
import { PEDIDO_QUE_ES, loQueEs, queHacerConElPapel, QUE_ES,
  alConfirmarSinFactura, alDeshacerSinFactura, alDecirQueEsFactura } from "./papelDeLaTR.js";

const FALTA_LA_227 = "Falta la migración 227 en esta base: avisale a Claude.";
const porLaBase = e => (/papel_|sin_factura|column|schema cache/i.test(e?.message || "") ? FALTA_LA_227 : e?.message || "No se pudo guardar.");

const tipoPorNombre = nombre => (/\.pdf$/i.test(nombre) ? "application/pdf"
  : /\.png$/i.test(nombre) ? "image/png" : /\.webp$/i.test(nombre) ? "image/webp"
    : /\.(jpe?g|heic)$/i.test(nombre) ? "image/jpeg" : "");

const enBase64 = file => new Promise((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result).split(",")[1] || "");
  r.onerror = () => rej(new Error("No se pudo leer el archivo."));
  r.readAsDataURL(file);
});

/**
 * Revisa el papel de UN documento: NOVA dice qué es, el SRI lo confirma si
 * trae los 49 dígitos, y queda guardado. Si algo falla, no se marca como
 * revisado: la próxima vuelta lo intenta otra vez.
 *
 * @returns { papel, alDocumento, grave, distinto, leido } o { error, noSeLee }
 */
export async function revisarUnPapel(doc, { pedir = fetch } = {}) {
  const url = await enlaceArchivo(doc.archivo_url, 600);
  if (!url) return { error: "No se pudo abrir el papel guardado." };
  let bajado;
  try { bajado = await pedir(url); } catch { return { error: "No se pudo bajar el papel." }; }
  if (!bajado?.ok) return { error: "No se pudo bajar el papel." };
  const blob = await bajado.blob();
  const nombre = doc.archivo_nombre || String(doc.archivo_url).split("/").pop() || "papel";
  const tipo = /^(image\/|application\/pdf)/.test(blob.type || "") ? blob.type : tipoPorNombre(nombre);
  if (!tipo) return { error: "No es un PDF ni una foto: NOVA no lo puede leer.", noSeLee: true };
  const archivo = await comprimirImagen(new File([blob], nombre, { type: tipo }));
  const b64 = await enBase64(archivo);
  if (noEntraElArchivo(b64, archivo)) return { error: "El papel pesa demasiado para leerlo.", noSeLee: true };

  let p;
  try {
    const res = await pedir("/api/nova", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: LECTURA, max_tokens: 700, system: PEDIDO_QUE_ES,
        messages: [{ role: "user", content: [
          tipo === "application/pdf"
            ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: b64 } }
            : { type: "image", source: { type: "base64", media_type: archivo.type || tipo, data: b64 } },
          { type: "text", text: "¿Qué es este papel? Solo JSON." },
        ] }],
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) return { error: `NOVA no contestó (${res.status}).` };
    p = JSON.parse((textoDeNova(data) || "{}").replace(/```json|```/g, "").trim());
  } catch (e) {
    return { error: `NOVA no pudo leerlo: ${e.message}` };
  }

  const leido = loQueEs(p);
  const sri = leido.clave
    ? await preguntarAlSri({ clave: leido.clave, ruc: doc.ruc || leido.ruc, montos: { iva: Number(doc.iva) || 0 } }, { pedir })
    : null;
  const que = queHacerConElPapel(doc, leido, sri);
  const { error } = await supabase.from("obra_facturas").update({ ...que.papel, ...(que.alDocumento || {}) }).eq("id", doc.id);
  if (error) return { error: porLaBase(error) };

  if (que.alDocumento) {
    await anotarCambio({ tr: doc.tr ?? null, facturaId: doc.id, tabla: "obra_facturas", filaId: doc.id,
      que: "NOVA revisó el papel en el SRI", nota: que.papel.papel_lectura.sri?.texto || "",
      antes: { numero_factura: doc.numero_factura, ruc: doc.ruc, razon_social: doc.razon_social, clave_acceso: doc.clave_acceso, sri_estado: doc.sri_estado },
      despues: que.alDocumento, quien: { name: "NOVA" } });
  }
  // El mismo aviso del control: solo las graves.
  if (que.grave) {
    Promise.resolve(pedir("/api/aviso?de=sri", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ factura_id: doc.id }),
    })).catch(() => {});
  }
  return { ...que, leido };
}

/** «Sí, no tiene factura»: la TR pasa a Pendientes de factura con su proveedor. */
export async function confirmarSinFactura(doc, quien) {
  const cambio = alConfirmarSinFactura(quien);
  const { error } = await supabase.from("obra_facturas").update(cambio).eq("id", doc.id);
  if (error) return { error: porLaBase(error) };
  await anotarCambio({ tr: doc.tr ?? null, facturaId: doc.id, tabla: "obra_facturas", filaId: doc.id,
    que: "Pagada sin factura",
    nota: `El papel es ${String(QUE_ES[doc.papel_es] || "otro papel").toLowerCase()}, no una factura: queda sin factura hasta que el proveedor la mande.`,
    antes: { sin_factura_at: null }, despues: cambio, quien });
  return { ok: true };
}

/** «Deshacer»: vuelve a ser lo que NOVA propuso, sin confirmar. */
export async function deshacerSinFactura(doc, quien) {
  const { error } = await supabase.from("obra_facturas").update(alDeshacerSinFactura()).eq("id", doc.id);
  if (error) return { error: porLaBase(error) };
  await anotarCambio({ tr: doc.tr ?? null, facturaId: doc.id, tabla: "obra_facturas", filaId: doc.id,
    que: "Ya no figura sin factura", nota: "", antes: { sin_factura_at: doc.sin_factura_at }, despues: alDeshacerSinFactura(), quien });
  return { ok: true };
}

/** «No, es factura»: lo que dice la persona manda sobre lo que leyó NOVA. */
export async function decirQueEsFactura(doc, quien) {
  const { error } = await supabase.from("obra_facturas").update(alDecirQueEsFactura(doc, quien)).eq("id", doc.id);
  if (error) return { error: porLaBase(error) };
  return { ok: true };
}
