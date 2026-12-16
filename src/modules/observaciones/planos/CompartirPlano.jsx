import { useState } from "react";
import { X, Share2, Download, Mail, MessageCircle } from "lucide-react";
import { colors } from "../../../theme/colors";
import Button from "../../../components/ui/Button";

// MANDAR EL PLANO CON SUS OBSERVACIONES (Hernán, 10/12/2026: «esos comentarios
// tener la capacidad de exportar y enviar por correo o WP»).
//
// El PDF ya está armado (exportarPlano.js). Acá se elige cómo sale:
//  · «Compartir» abre lo del aparato —en el iPad y el teléfono: WhatsApp,
//    correo, AirDrop…— con el PDF adjunto. Es lo que sirve en obra.
//  · «Descargar» lo baja, para adjuntarlo a mano (en la computadora).
//  · WhatsApp o correo «con la lista escrita»: abren el mensaje con la lista en
//    texto. El PDF no va solo por ahí: un enlace no lleva adjuntos.
//
// FOREMAN no manda nada por su cuenta ni elige a quién: lo manda la persona,
// desde su WhatsApp o su correo, a quien ella ponga.

const enlace = { display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 11px", borderRadius: 8, border: `1px solid ${colors.border}`, background: "#fff",
  color: colors.inkSoft, fontSize: 12, fontWeight: 600, textDecoration: "none", fontFamily: colors.font, cursor: "pointer" };

/** ¿Este aparato deja compartir un archivo con sus apps? El iPad y el teléfono, sí; muchas computadoras, no. */
function dejaCompartir(archivo) {
  try { return typeof navigator !== "undefined" && typeof navigator.share === "function" && typeof navigator.canShare === "function" && navigator.canShare({ files: [archivo] }); }
  catch { return false; }
}

/**
 * @param armando  lo que se está haciendo mientras se arma («Dibujando la hoja 2 de 5…»)
 * @param pdf      { doc, archivo, nombre, paginas, titulo, resumen } de armarPdfDelPlano
 * @param error    por qué no se pudo armar
 * @param dice     el título de la ventana, y `trae`, qué trae el PDF: los de la lista de entrega son otros
 * @param fija     fuera del visor del plano, la ventana va sobre toda la pantalla
 */
export default function CompartirPlano({ armando = "", pdf = null, error = "", onCerrar,
  dice = "Mandar el plano con sus observaciones", trae = "Trae las hojas marcadas, con sus pines y su mark-up, y la lista.", fija = false }) {
  const [aviso, setAviso] = useState("");
  const conCompartir = !!pdf && dejaCompartir(pdf.archivo);

  async function compartir() {
    setAviso("");
    try { await navigator.share({ files: [pdf.archivo], title: pdf.titulo }); }
    catch (e) { if (e?.name !== "AbortError") setAviso("No se pudo abrir «Compartir». Descargá el PDF y adjuntalo."); }
  }
  function descargar() {
    setAviso("");
    try { pdf.doc.save(pdf.nombre); } catch { setAviso("No se pudo descargar el PDF."); }
  }
  const texto = pdf ? encodeURIComponent(pdf.resumen) : "";
  const peso = pdf ? (pdf.archivo.size >= 1048576 ? `${(pdf.archivo.size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(pdf.archivo.size / 1024))} KB`) : "";

  return (
    <div className="compartir-plano" role="dialog" aria-label={dice}
      style={{ position: fija ? "fixed" : "absolute", inset: 0, zIndex: fija ? 1000 : 6, background: "rgba(0,0,0,.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 12, fontFamily: colors.font }}>
      <div style={{ width: "100%", maxWidth: 470, maxHeight: "100%", overflow: "auto", background: colors.surface, borderRadius: 12, boxShadow: "0 8px 28px rgba(0,0,0,.4)", padding: 16 }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 8 }}>
          <div style={{ flex: 1, fontSize: 15, fontWeight: 700, color: colors.ink }}>{dice}</div>
          <button aria-label="Cerrar" onClick={onCerrar} style={{ background: "none", border: "none", cursor: "pointer", color: colors.muted, display: "flex", padding: 2 }}><X size={17} /></button>
        </div>

        {!pdf && !error && <div role="status" style={{ fontSize: 13, color: colors.inkSoft, padding: "14px 0" }}>{armando || "Armando el PDF…"}</div>}
        {error && <div role="alert" style={{ fontSize: 12.5, color: colors.warning, padding: "8px 0" }}>{error}</div>}

        {pdf && (
          <>
            <div style={{ fontSize: 12.5, color: colors.ink, marginBottom: 3, wordBreak: "break-word" }}><b>{pdf.nombre}</b></div>
            <div style={{ fontSize: 11.5, color: colors.muted, marginBottom: 12 }}>
              {pdf.paginas} {pdf.paginas === 1 ? "página" : "páginas"} · {peso}. {trae}
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
              {conCompartir && <Button variant="primary" size="md" onClick={compartir}><Share2 size={14} /> Compartir el PDF</Button>}
              <Button variant={conCompartir ? "secondary" : "primary"} size="md" onClick={descargar}><Download size={14} /> Descargar el PDF</Button>
            </div>
            <div style={{ fontSize: 11.5, color: colors.inkSoft, lineHeight: 1.45, marginBottom: 12 }}>
              {conCompartir
                ? "«Compartir» abre WhatsApp, el correo o la app que elijas, con el PDF adjunto."
                : "En este aparato no se puede compartir directo: descargá el PDF y adjuntalo al correo o a WhatsApp. En el iPad y el teléfono sale el botón «Compartir»."}
            </div>
            <div style={{ borderTop: `1px solid ${colors.neutralSoft}`, paddingTop: 10 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: colors.muted, marginBottom: 6 }}>O MANDAR SOLO LA LISTA, ESCRITA</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <a href={`https://wa.me/?text=${texto}`} target="_blank" rel="noopener noreferrer" style={enlace}><MessageCircle size={14} /> WhatsApp</a>
                <a href={`mailto:?subject=${encodeURIComponent(pdf.titulo)}&body=${texto}`} style={enlace}><Mail size={14} /> Correo</a>
              </div>
              <div style={{ fontSize: 10.5, color: colors.muted, marginTop: 6 }}>Abren el mensaje con la lista en texto; el PDF se adjunta a mano. A quién va lo elegís vos.</div>
            </div>
          </>
        )}
        {aviso && <div role="alert" style={{ fontSize: 11.5, color: colors.warning, marginTop: 10 }}>{aviso}</div>}
      </div>
    </div>
  );
}
