// api/traer.js — Traer a FOREMAN un archivo desde su enlace de Dropbox, Drive u OneDrive.
//
// Hernán, 1/12/2026: «para que subir no sea complejo: de donde se trabaja
// activamente entrás a FOREMAN y descargás a FOREMAN».
//
// POST { enlace, leadId }  →  { ruta, nombre, tamano, huella, servicio }
//
// El servidor baja el archivo y lo deja en el depósito, en la carpeta del
// proyecto. No se lo devuelve a la pantalla —Vercel no deja contestar más de
// 4,5 MB—: le devuelve dónde quedó, y la pantalla lo anota como revisión igual
// que a uno elegido de la computadora.
//
// Queda UNA COPIA: si después cambian el archivo en la nube, la revisión sigue
// siendo la que se trajo. Para eso son las revisiones.
//
// A dónde puede ir el servidor, y por qué una lista cerrada: _enlaceDeNube.js.

import { createHash } from "node:crypto";
import { configurado, usuarioDeToken, rest, deposito } from "./_supabase.js";
import { conAviso } from "./_errores.js";
import { enlaceParaBajar, sePuedeIr, nombreDeLaRespuesta, rutaDeLoTraido, porQueNoEsArchivo, NOMBRE_DEL_SERVICIO } from "./_enlaceDeNube.js";

export const config = { maxDuration: 60 };

const DEPOSITO = "task-files";
const MB = 1024 * 1024;
const TOPE_DE_FABRICA_MB = 50;
const SALTOS = 6;
// Para dejarle tiempo a la subida al depósito antes de que Vercel corte a los 60 s.
const ESPERA_MS = 40000;

/**
 * Baja la dirección siguiendo las redirecciones a mano: en cada salto se
 * vuelve a preguntar si se puede ir ahí. `fetch` las seguiría solo, a donde
 * fuera.
 * @returns { respuesta, direccion } o { error }
 */
export async function bajar(direccion, { ir = fetch, puede = sePuedeIr, senal } = {}) {
  let actual = direccion;
  for (let salto = 0; salto < SALTOS; salto++) {
    if (!puede(actual)) return { error: "El enlace lleva a un sitio que no es Dropbox, Google Drive ni OneDrive." };
    const r = await ir(actual, { redirect: "manual", signal: senal, headers: { "User-Agent": "FOREMAN" } });
    if (r.status >= 300 && r.status < 400 && r.headers.get("location")) {
      try { actual = new URL(r.headers.get("location"), actual).toString(); } catch { return { error: "El enlace lleva a una dirección que no se entiende." }; }
      continue;
    }
    return { respuesta: r, direccion: actual };
  }
  return { error: "El enlace da demasiadas vueltas y no llega a ningún archivo." };
}

/**
 * Lee el cuerpo hasta el tope. Si se pasa, corta: no se termina de bajar un
 * archivo que igual no va a entrar.
 * @returns { bytes } o { pasado: true }
 */
export async function leerHasta(respuesta, tope) {
  const partes = [];
  let total = 0;
  const lector = respuesta.body.getReader();
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.byteLength;
    if (total > tope) { await lector.cancel().catch(() => {}); return { pasado: true }; }
    partes.push(Buffer.from(value));
  }
  return { bytes: Buffer.concat(partes, total) };
}

async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido" });
  if (!configurado()) return res.status(503).json({ error: "Falta SUPABASE_SECRET_KEY en Vercel" });
  if (!(await usuarioDeToken(req))) return res.status(401).json({ error: "Tu sesión venció. Volvé a entrar a FOREMAN." });

  const leadId = Number(req.body?.leadId);
  if (!Number.isInteger(leadId) || leadId <= 0) return res.status(400).json({ error: "Falta el proyecto." });
  const destino = enlaceParaBajar(req.body?.enlace);
  if (destino.error) return res.status(400).json({ error: destino.error });
  const quien = NOMBRE_DEL_SERVICIO[destino.servicio];

  try {
    const [proyecto, organizacion] = await Promise.all([
      rest(`leads?id=eq.${leadId}&select=id`).then(r => (r.ok ? r.json() : [])),
      rest("organizaciones?select=tope_archivo_mb&order=id&limit=1").then(r => (r.ok ? r.json() : [])),
    ]);
    if (!proyecto.length) return res.status(404).json({ error: "No se encontró el proyecto." });
    const topeMb = Number(organizacion[0]?.tope_archivo_mb) > 0 ? Number(organizacion[0].tope_archivo_mb) : TOPE_DE_FABRICA_MB;
    const noEntra = peso => `El archivo pesa${peso ? ` ${(peso / MB).toFixed(1).replace(".", ",")} MB` : " más de lo permitido"} y el tope es ${topeMb} MB.`;

    const corte = new AbortController();
    const reloj = setTimeout(() => corte.abort(), ESPERA_MS);
    let bajado;
    try {
      const b = await bajar(destino.url, { senal: corte.signal });
      if (b.error) return res.status(400).json({ error: b.error });
      const tipo = b.respuesta.headers.get("content-type") || "";
      const motivo = porQueNoEsArchivo({ estado: b.respuesta.status, tipo, servicio: destino.servicio });
      if (motivo) return res.status(400).json({ error: motivo });
      const anunciado = Number(b.respuesta.headers.get("content-length")) || 0;
      if (anunciado > topeMb * MB) return res.status(400).json({ error: noEntra(anunciado) });
      const leido = await leerHasta(b.respuesta, topeMb * MB);
      if (leido.pasado) return res.status(400).json({ error: noEntra(0) });
      if (!leido.bytes.length) return res.status(400).json({ error: `${quien} entregó un archivo vacío.` });
      bajado = { bytes: leido.bytes, tipo, nombre: nombreDeLaRespuesta(b.respuesta.headers.get("content-disposition"), b.direccion) };
    } catch (e) {
      if (e?.name === "AbortError") return res.status(400).json({ error: `${quien} tardó demasiado en entregar el archivo. Si es muy pesado, bajalo y subilo desde la computadora.` });
      return res.status(400).json({ error: `No se pudo llegar a ${quien}. Probá de nuevo.` });
    } finally {
      clearTimeout(reloj);
    }

    const nombre = bajado.nombre || "archivo";
    const ruta = rutaDeLoTraido(leadId, nombre);
    const subida = await deposito(`object/${DEPOSITO}/${ruta.split("/").map(encodeURIComponent).join("/")}`, {
      method: "POST",
      headers: { "Content-Type": bajado.tipo.split(";")[0] || "application/octet-stream", "x-upsert": "false" },
      body: bajado.bytes,
    });
    if (!subida.ok) return res.status(502).json({ error: "El archivo se bajó, pero no se pudo guardar en FOREMAN. Probá de nuevo." });

    return res.status(200).json({
      ruta, nombre, tamano: bajado.bytes.length,
      huella: createHash("sha256").update(bajado.bytes).digest("hex"),
      servicio: destino.servicio,
    });
  } catch (e) {
    res.causa = e;
    return res.status(500).json({ error: "No se pudo traer el archivo." });
  }
}

export default conAviso("traer", handler);
