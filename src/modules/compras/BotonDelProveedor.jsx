import { useState } from "react";
import { FileText, Send } from "lucide-react";
import Button from "../../components/ui/Button";
import { colors } from "../../theme/colors";
import { esExpediente } from "./expedienteDelProveedor.js";
import { loQuePaso } from "./transferencia.js";

// EL EXPEDIENTE PARA EL PROVEEDOR, en la orden (Hernán, 14/12/2026): abrirlo
// para mandarlo por WhatsApp, o que FOREMAN se lo mande por correo para que
// despache. Con cada pago le llega solo, con su comprobante.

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
    const noGuardo = await antes?.();
    if (noGuardo) return { tono: "mal", texto: `No se guardaron los datos del proveedor: ${noGuardo}` };
    const { mandarParaDespacho } = await import("./transferenciaEnLaBase.js");
    const r = loQuePaso(await mandarParaDespacho(ordenId));
    await despues?.();
    return r;
  });

  return (
    <div className="boton-del-proveedor" style={{ display: "grid", gap: 5 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
        <Button variant="outline" size="md" className="expediente-del-proveedor" onClick={abrir} disabled={!!estado}>
          <FileText size={13} /> {estado || "Expediente del proveedor"}
        </Button>
        {manda && correo && !estado && (
          <Button size="md" className="mandar-para-despacho" onClick={mandar} title={`A ${correo}`}>
            <Send size={13} /> {ultimo ? "Mandárselo de nuevo" : "Mandárselo por correo"}
          </Button>
        )}
      </div>
      {dicho ? (
        <div className="dicho-del-proveedor" style={{ fontSize: 11.5, lineHeight: 1.45, color: { bien: colors.success, mal: colors.danger, ojo: colors.warning }[dicho.tono] }}>{dicho.texto}</div>
      ) : ultimo ? (
        <div className="mandada-para-despacho" style={{ fontSize: 11.5, color: colors.success }}>
          Se le mandó el {new Date(ultimo.enviado_at).toLocaleDateString("es-EC", { day: "numeric", month: "short", timeZone: "America/Guayaquil" })} a {ultimo.correo}.
        </div>
      ) : (
        <div style={{ fontSize: 10.5, color: colors.muted, lineHeight: 1.45 }}>Lo aprobado, a dónde se entrega, su cotización original y los comprobantes de pago. Nada más.</div>
      )}
      {/* SI LLEVA EL COMPROBANTE, ANTES DE ABRIRLO O MANDARLO. */}
      {lleva && <div className="lleva-el-comprobante" style={{ fontSize: 11.5, lineHeight: 1.45, color: { bien: colors.success, ojo: colors.warning }[lleva.tono] || colors.inkSoft }}>{lleva.texto}</div>}
    </div>
  );
}
