import { useState } from "react";
import { FileText } from "lucide-react";
import { enlacesArchivos } from "../../lib/archivos";
import { compraDeLaOrden, cotizacionesOriginales, tituloDeLaCotizacion } from "./porRenglones.js";

// EL PAPEL DE LA ORDEN, A UN TOQUE.
//
// Hernán, 14/12/2026: «el PDF que genera la ODC debe tener itemizado lo que se
// va a comprar más la proforma original». Ese papel solo salía como adjunto
// del correo que pide el visto: una orden que nace aprobada —la que arma
// Diferencias cuando la manda el Director— no lo tenía nunca, y quien compra
// se quedaba con la cotización entera del proveedor para deducir qué comprar.
//
// Adelante: qué se compra, cuánto de cada cosa y el valor autorizado. Detrás:
// la cotización original, tal como llegó.

export default function BotonPdfDeLaOrden({ solicitud, obra, historial = [], adjuntos = [], items = [], estilo = null }) {
  const [estado, setEstado] = useState("");
  const [error, setError] = useState("");
  if (!solicitud?.id) return null;

  async function abrir(e) {
    e.stopPropagation();
    if (estado) return;
    setError(""); setEstado("Armando el PDF…");
    try {
      const { pdfSolicitud } = await import("./pdfSolicitud");
      const compra = compraDeLaOrden(solicitud, adjuntos, items);
      const originales = cotizacionesOriginales(solicitud, adjuntos).filter(a => a.storage_path);
      const urls = await enlacesArchivos(originales.map(a => a.storage_path));
      const elegida = a => solicitud.proforma_id != null && Number(a.id) === Number(solicitud.proforma_id);
      const detras = originales.map((a, i) => ({
        titulo: tituloDeLaCotizacion(a, elegida(a) ? compra : null), url: urls[i],
        siFalta: "La cotización original no se pudo incluir: no se pudo abrir el archivo. Está cargada en FOREMAN, en la orden.",
      }));
      await pdfSolicitud({ solicitud, obra, pidio: solicitud.solicitante_nombre, historial, adjuntos, items, detras }, "abrir");
    } catch (x) {
      setError("No se pudo armar el PDF de la orden: " + (x?.message || "error"));
    }
    setEstado("");
  }

  return (
    <span className="boton-pdf-de-la-orden" style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap", ...estilo }}>
      <button onClick={abrir} disabled={!!estado} title="Qué se compra, cuánto de cada cosa y el valor de la orden, con la cotización original detrás"
        style={{ display: "inline-flex", alignItems: "center", gap: 4, background: "none", border: "none", padding: 0,
          cursor: estado ? "default" : "pointer", fontFamily: "var(--font)", fontSize: 11, color: "var(--brand)", textDecoration: estado ? "none" : "underline" }}>
        <FileText size={11} /> {estado || "PDF de la orden"}
      </button>
      {error && <span style={{ fontSize: 10.5, color: "var(--danger)" }}>{error}</span>}
    </span>
  );
}
