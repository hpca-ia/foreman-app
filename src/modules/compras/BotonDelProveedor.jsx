import { useState, useRef, useEffect } from "react";
import { FileText, Send, MessageCircle, Download, X } from "lucide-react";
import Button from "../../components/ui/Button";
import { colors } from "../../theme/colors";
import { esExpediente } from "./expedienteDelProveedor.js";
import { loQuePaso } from "./transferencia.js";

// EL EXPEDIENTE PARA EL PROVEEDOR, en la orden (Hernán, 14/12/2026): abrirlo
// para mandarlo por WhatsApp, o que FOREMAN se lo mande por correo para que
// despache. Con cada pago le llega solo, con su comprobante.
//
// POR WHATSAPP (Hernán, 17/12/2026: «un botón de enviar por WhatsApp que abre
// el WhatsApp y se escoge el chat a quién enviar, hasta configurar el API de
// WhatsApp, y que se envíe por correo también»). FOREMAN no lo manda por su
// cuenta: arma el PDF y abre «Compartir» del aparato; ahí se toca WhatsApp y
// se elige el chat. Apenas está armado se intenta abrir «Compartir»: donde el
// aparato todavía lo deja, es un solo toque. El iPad lo deja abrir solo justo
// después de un toque, y armar el PDF tarda más que eso: ahí el mismo botón
// queda verde, «Listo: elegir el chat de WhatsApp» (Hernán, 17/12/2026: «pongo
// enviar por WhatsApp y no abre el WhatsApp ni nada… arma el expediente y
// hasta ahí queda»: el segundo toque estaba en un cuadro aparte, abajo).
//
// EN LA COMPUTADORA, OTRO CAMINO (Hernán, 17/12/2026, en la Mac: «no
// funciona»: se abría «Compartir» con AirDrop, Mail, Mensajes y Notas, sin
// WhatsApp). La app de WhatsApp de la Mac no trae la extensión para aparecer
// en «Compartir» (solo una para Siri y otra para los avisos), así que ahí no
// se ofrece. Y tampoco acepta un archivo desde una página: solo texto («no
// adjunta nada, sale el texto, no el archivo»). Eligió «mensaje con enlace al
// PDF»: el PDF se guarda, y el botón verde abre la app de WhatsApp
// (whatsapp://) con el título y un enlace que vence a los 30 días. Se elige el
// chat y se manda. En un aparato que no deja compartir archivos, lo mismo con
// wa.me. Si el enlace no se pudo armar, el botón baja el PDF para arrastrarlo.

/** ¿Este aparato deja compartir un archivo con sus apps? El iPad y el teléfono, sí; muchas computadoras, no. */
function dejaCompartir(archivo) {
  try { return typeof navigator !== "undefined" && typeof navigator.share === "function" && typeof navigator.canShare === "function" && navigator.canShare({ files: [archivo] }); }
  catch { return false; }
}

/**
 * ¿Es una computadora? Sin pantalla táctil y sin nombre de teléfono. El iPad
 * se presenta como Mac, pero tiene pantalla táctil.
 */
function enComputadora() {
  if (typeof navigator === "undefined") return false;
  return !(Number(navigator.maxTouchPoints) > 0) && !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");
}

/** Abre WhatsApp con el texto escrito: la app de la computadora, o wa.me en un teléfono. */
const enlaceDeWhatsapp = (texto, computadora) => `${computadora ? "whatsapp://send?text=" : "https://wa.me/?text="}${encodeURIComponent(texto)}`;

/** Lo que va escrito en WhatsApp: el título y, si se pudo armar, el enlace al PDF. */
const textoParaWhatsapp = listo => (listo.url ? `${listo.titulo}\nPDF: ${listo.url}` : listo.titulo);

const fecha = d => d.toLocaleDateString("es-EC", { day: "numeric", month: "long", timeZone: "America/Guayaquil" });

const verde = { background: colors.success, color: "#fff", border: "none" };

const enlace = { display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 11px", borderRadius: 8, border: `1px solid ${colors.border}`, background: "#fff",
  color: colors.inkSoft, fontSize: 12, fontWeight: 600, textDecoration: "none", fontFamily: colors.font };

/**
 * @param ordenId  la orden, ya aprobada
 * @param correo   el del proveedor, o "" si no está puesto
 * @param manda    quien mira puede mandárselo
 * @param avisos   lo que ya se le mandó (compras_avisos_de_pago)
 * @param lleva    { tono, texto }: si lleva el comprobante de pago (avisoDePago.js)
 * @param antes    async () => guardar lo que esté escrito, para que valgan el correo y el lugar que se ven
 * @param despues  async () => volver a leer los avisos
 */
export default function BotonDelProveedor({ ordenId, correo = "", manda = false, avisos = [], lleva = null, antes = null, despues = null }) {
  const [estado, setEstado] = useState("");
  const [dicho, setDicho] = useState(null);
  // El PDF armado para WhatsApp, esperando el segundo toque.
  const [listo, setListo] = useState(null);
  const fila = useRef(null);
  // Que el botón verde quede a la vista, en el iPad con la ventana larga.
  useEffect(() => { if (listo) fila.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" }); }, [listo]);
  const ultimo = avisos.filter(a => a.estado === "enviado" && esExpediente(a.papel))
    .sort((a, b) => String(b.enviado_at || "").localeCompare(String(a.enviado_at || "")))[0];

  const hacer = async (alEmpezar, trabajo) => {
    if (estado) return;
    setDicho(null); setEstado(alEmpezar);
    try { setDicho(await trabajo()); } catch (e) { setDicho({ tono: "mal", texto: `No se pudo: ${e?.message || "error"}` }); }
    setEstado("");
  };
  const abrir = () => hacer("Armando…", async () => {
    const noGuardo = await antes?.();
    if (noGuardo) return { tono: "mal", texto: `No se guardaron los datos del proveedor: ${noGuardo}` };
    const { abrirExpedienteDelProveedor } = await import("./expedienteDelProveedorEnLaBase.js");
    const r = await abrirExpedienteDelProveedor(ordenId, { onProgreso: setEstado });
    return r.error ? { tono: "mal", texto: r.error } : r.aviso ? { tono: "ojo", texto: r.aviso } : null;
  });
  const mandar = () => hacer("Mandando…", async () => {
    setListo(null);
    const noGuardo = await antes?.();
    // El botón está siempre: sin el correo, dice qué falta.
    if (!correo) return { tono: "ojo", texto: "Falta su correo: escribilo arriba, en «CORREO», y volvé a tocar «Mandárselo por correo»." };
    if (noGuardo) return { tono: "mal", texto: `No se guardaron los datos del proveedor: ${noGuardo}` };
    const { mandarParaDespacho } = await import("./transferenciaEnLaBase.js");
    const r = loQuePaso(await mandarParaDespacho(ordenId));
    await despues?.();
    return r;
  });

  const armarParaWhatsapp = () => hacer("Armando el PDF…", async () => {
    setListo(null);
    const noGuardo = await antes?.();
    if (noGuardo) return { tono: "mal", texto: `No se guardaron los datos del proveedor: ${noGuardo}` };
    const { archivoDelExpedienteDelProveedor } = await import("./expedienteDelProveedorEnLaBase.js");
    const r = await archivoDelExpedienteDelProveedor(ordenId, { onProgreso: setEstado });
    if (r.error) return { tono: "mal", texto: `No se armó: ${r.error}.` };
    const aviso = r.aviso ? { tono: "ojo", texto: r.aviso } : null;
    const computadora = enComputadora();
    const preparado = { ...r, computadora, comparte: !computadora && dejaCompartir(r.archivo) };
    if (preparado.comparte) {
      setEstado("Abriendo WhatsApp…");
      try { await navigator.share({ files: [r.archivo], title: r.titulo }); return aviso; }
      catch { /* el aparato pide un toque nuevo, o se cerró «Compartir»: queda el botón verde */ }
    } else {
      // Sin «Compartir», el PDF va como enlace: WhatsApp no recibe archivos de una página.
      setEstado("Preparando el enlace…");
      const { enlaceDelExpediente } = await import("./expedienteDelProveedorEnLaBase.js");
      const e = await enlaceDelExpediente(ordenId, r.doc);
      if (e.error) preparado.sinEnlace = e.error; else Object.assign(preparado, { url: e.url, vence: e.vence });
    }
    setListo(preparado);
    return aviso;
  });
  const compartir = async () => {
    setDicho(null);
    try { await navigator.share({ files: [listo.archivo], title: listo.titulo }); setListo(null); }
    catch (e) { if (e?.name !== "AbortError") setDicho({ tono: "mal", texto: "No se pudo abrir «Compartir». Descargá el PDF y adjuntalo en WhatsApp." }); }
  };
  const descargar = () => { try { listo.doc.save(listo.nombre); } catch { setDicho({ tono: "mal", texto: "No se pudo descargar el PDF." }); } };

  return (
    <div className="boton-del-proveedor" style={{ display: "grid", gap: 5 }}>
      <div ref={fila} style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
        <Button variant="outline" size="md" className="expediente-del-proveedor" onClick={abrir} disabled={!!estado}>
          <FileText size={13} /> {estado || "Expediente del proveedor"}
        </Button>
        {/* EL SEGUNDO TOQUE, EN EL MISMO LUGAR: el PDF ya está armado. */}
        {!estado && (listo?.comparte ? (
          <Button size="md" className="elegir-el-chat" onClick={compartir} style={verde}>
            <MessageCircle size={13} /> Listo: elegir el chat de WhatsApp
          </Button>
        ) : listo ? (
          // Un enlace de verdad: abrir otra app sale del toque, sin que el navegador lo frene.
          <a className="elegir-el-chat abrir-whatsapp" href={enlaceDeWhatsapp(textoParaWhatsapp(listo), listo.computadora)}
            onClick={() => { if (!listo.url) descargar(); setListo(l => (l ? { ...l, abierto: true } : l)); }}
            {...(listo.computadora ? {} : { target: "_blank", rel: "noopener noreferrer" })}
            style={{ ...enlace, ...verde, padding: "7px 14px", borderRadius: colors.radiusMd }}>
            <MessageCircle size={13} /> {listo.url ? "Listo: abrir WhatsApp con el PDF" : "Listo: bajar el PDF y abrir WhatsApp"}
          </a>
        ) : (
          <Button variant="outline" size="md" className="por-whatsapp" onClick={armarParaWhatsapp} title="Arma el PDF y abre WhatsApp para elegir el chat">
            <MessageCircle size={13} /> Mandar por WhatsApp
          </Button>
        ))}
        {manda && !estado && (
          <Button size="md" className="mandar-para-despacho" onClick={mandar} title={correo ? `A ${correo}` : "Falta su correo"}>
            <Send size={13} /> {ultimo ? "Mandárselo de nuevo" : "Mandárselo por correo"}
          </Button>
        )}
      </div>
      {listo && (
        <div className="listo-para-whatsapp" style={{ display: "grid", gap: 6, padding: "8px 10px", borderRadius: 8, border: `1px solid ${colors.border}`, background: colors.surface }}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 6 }}>
            <div style={{ flex: 1, fontSize: 11.5, lineHeight: 1.45, color: colors.inkSoft }}>
              {listo.comparte
                ? "El PDF está armado. Tocá el botón verde, «Listo: elegir el chat de WhatsApp»: se abre «Compartir»; ahí tocá WhatsApp y elegí el chat del proveedor."
                : listo.url
                  ? (listo.abierto
                    ? `Se abrió WhatsApp con el título y el enlace al PDF. Elegí el chat del proveedor y mandalo: al tocar el enlace se abre el PDF, hasta el ${fecha(listo.vence)}.`
                    : `El PDF está guardado. El botón verde abre WhatsApp con el título y un enlace al PDF, que vence el ${fecha(listo.vence)}: elegí el chat del proveedor y mandalo.`)
                  : `${listo.sinEnlace ? `No se pudo armar el enlace (${listo.sinEnlace}). ` : ""}${listo.abierto
                    ? `Se bajó «${listo.nombre}» a Descargas. En WhatsApp elegí el chat del proveedor y arrastrá ahí el PDF (o tocá el clip → Documento y elegilo).`
                    : "El botón verde baja el PDF y abre WhatsApp: ahí elegís el chat y le adjuntás el PDF."}`}
            </div>
            <button type="button" aria-label="Cerrar" onClick={() => setListo(null)} style={{ background: "none", border: "none", cursor: "pointer", color: colors.muted, display: "flex", padding: 2 }}><X size={14} /></button>
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <Button variant="outline" size="md" className="descargar-el-pdf" onClick={descargar}><Download size={13} /> {listo.abierto ? "Bajarlo de nuevo" : "Solo bajar el PDF"}</Button>
            {listo.computadora && (
              <a className="whatsapp-web" href="https://web.whatsapp.com/" target="_blank" rel="noopener noreferrer" style={enlace}>
                <MessageCircle size={13} /> Sin la app: WhatsApp Web
              </a>
            )}
          </div>
        </div>
      )}
      {dicho ? (
        <div className="dicho-del-proveedor" style={{ fontSize: 11.5, lineHeight: 1.45, color: { bien: colors.success, mal: colors.danger, ojo: colors.warning }[dicho.tono] }}>{dicho.texto}</div>
      ) : ultimo ? (
        <div className="mandada-para-despacho" style={{ fontSize: 11.5, color: colors.success }}>
          Se le mandó el {new Date(ultimo.enviado_at).toLocaleDateString("es-EC", { day: "numeric", month: "short", timeZone: "America/Guayaquil" })} a {ultimo.correo}.
        </div>
      ) : (
        <div style={{ fontSize: 10.5, color: colors.muted, lineHeight: 1.45 }}>Lo aprobado, a dónde se entrega, su factura (o su cotización, si todavía no la mandó) y los comprobantes de pago. Nada más.</div>
      )}
      {/* SI LLEVA EL COMPROBANTE, ANTES DE ABRIRLO O MANDARLO. */}
      {lleva && <div className="lleva-el-comprobante" style={{ fontSize: 11.5, lineHeight: 1.45, color: { bien: colors.success, ojo: colors.warning }[lleva.tono] || colors.inkSoft }}>{lleva.texto}</div>}
    </div>
  );
}
