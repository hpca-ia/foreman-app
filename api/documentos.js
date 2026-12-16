// api/documentos.js — La puerta del servidor para Documentos (CDE).
//
// Vercel cuenta cada archivo de /api como una función y el plan deja doce.
// Por eso lo de Documentos entra por una sola, igual que los avisos entran
// por api/aviso.js; cada cosa sigue en su archivo.
//
// POST /api/documentos?hace=traer     trae un archivo desde su enlace de la nube (alguien del equipo)
// POST /api/documentos?hace=externo   el enlace de alguien de afuera: ver, descargar, comentar, y su lista de entrega (sin sesión)
// POST /api/documentos?hace=entrega   le manda la lista de entrega (el punch list) a sus responsables, por correo (alguien del equipo)

import traer from "./_traer.js";
import externo from "./_externo.js";
import entrega from "./_avisoDeEntrega.js";
import { conAviso } from "./_errores.js";

// Traer un archivo pesado tarda: sesenta segundos, no los diez de fábrica.
export const config = { maxDuration: 60 };

const HACE = { traer, externo, entrega };

async function handler(req, res) {
  // Solo lo que está en la lista: «constructor» o «__proto__» también son nombres de un objeto, y no son nada de esto.
  const clave = String(req.query?.hace || "");
  const hace = Object.prototype.hasOwnProperty.call(HACE, clave) ? HACE[clave] : null;
  if (!hace) return res.status(400).json({ error: "No sé hacer eso." });
  return hace(req, res);
}

export default conAviso("documentos", handler);
