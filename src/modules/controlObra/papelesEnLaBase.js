// NOVA REVISA LOS PAPELES DE LAS TR: lo que va y viene de la base, de NOVA y
// del SRI. Lo que se decide con lo leído está en papelDeLaTR.js.

import { supabase } from "../../lib/supabase";
import { enlaceArchivo } from "../../lib/archivos";
import { comprimirImagen, noEntraElArchivo } from "../../lib/imagenes";
import { LECTURA, textoDeNova } from "../../lib/modelos";
import { anotarCambio } from "../../lib/cambiosDeTR";
import { preguntarAlSri } from "../compras/sriDelPapel.js";
import { PEDIDO_QUE_ES, loQueEs, queHacerConElPapel, QUE_ES,
  alConfirmarSinFactura, alDeshacerSinFactura, alDecirQueEsFactura, alDescartar } from "./papelDeLaTR.js";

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
  // SIN CORREOS (Hernán, 16/12/2026: «no envíes este tipo de error al correo
  // cuando se haga la revisión; todo, un listado»). Lo que falla al leer no le
  // llega como aviso de error, y una factura vieja que el SRI no acepta no sale
  // como «no la pagues»: las dos quedan en la lista de la revisión.
  const sinAviso = (u, o) => pedir(String(u).startsWith("/api/") ? `${u}${String(u).includes("?") ? "&" : "?"}aviso=no` : u, o);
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

  // LA RESPUESTA ENTERA (Hernán, 16/12/2026: «sale un error»). Con 700 de
  // espacio, el modelo pensaba primero —en un PDF de varias hojas, bastante—
  // y la respuesta se cortaba a la mitad: «Unterminated string in JSON», en 15
  // de 65 papeles. Ahora tiene espacio de sobra y piensa poco (es leer, no
  // razonar); si igual se corta, se pide una vez más con el doble.
  const preguntar = async espacio => {
    const res = await sinAviso("/api/nova", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: LECTURA, max_tokens: espacio, system: PEDIDO_QUE_ES, output_config: { effort: "low" },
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
    try {
      return { p: JSON.parse((textoDeNova(data) || "{}").replace(/```json|```/g, "").trim()) };
    } catch {
      return { cortada: true };
    }
  };
  let p;
  try {
    let r = await preguntar(2000);
    if (r.cortada) r = await preguntar(4000);
    if (r.error) return { error: r.error };
    if (r.cortada) return { error: "NOVA no terminó de contestar: se vuelve a intentar en la próxima revisión." };
    p = r.p;
  } catch (e) {
    return { error: `NOVA no pudo leerlo: ${e.message}` };
  }

  const leido = loQueEs(p);
  const sri = leido.clave
    ? await preguntarAlSri({ clave: leido.clave, ruc: doc.ruc || leido.ruc, montos: { iva: Number(doc.iva) || 0 } }, { pedir: sinAviso })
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
  // Las graves quedan en la lista de la revisión y en la TR («El SRI no la
  // acepta»), sin correo: al cargar una factura nueva el aviso sigue saliendo.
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

/** «Descartar»: NOVA se equivocó. La TR queda como estaba y no se le pide nada más por su papel. */
export async function descartarLoDeNova(doc, quien) {
  const cambio = alDescartar(doc, quien);
  const { error } = await supabase.from("obra_facturas").update(cambio).eq("id", doc.id);
  if (error) return { error: porLaBase(error) };
  await anotarCambio({ tr: doc.tr ?? null, facturaId: doc.id, tabla: "obra_facturas", filaId: doc.id,
    que: "Se descartó lo que dijo NOVA del papel",
    nota: `NOVA había dicho: ${String(QUE_ES[doc.papel_es] || "otro papel").toLowerCase()}${doc.papel_lectura?.distinto ? ` · ${doc.papel_lectura.distinto}` : ""}.`,
    antes: { papel_es: doc.papel_es ?? null }, despues: { descartado_por: cambio.papel_lectura.descartado_por }, quien });
  return { ok: true };
}

/** «No, es factura»: lo que dice la persona manda sobre lo que leyó NOVA. */
export async function decirQueEsFactura(doc, quien) {
  const { error } = await supabase.from("obra_facturas").update(alDecirQueEsFactura(doc, quien)).eq("id", doc.id);
  if (error) return { error: porLaBase(error) };
  return { ok: true };
}
