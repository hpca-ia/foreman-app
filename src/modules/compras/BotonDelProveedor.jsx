import { useState } from "react";
import { Send } from "lucide-react";
import { esExpediente } from "./expedienteDelProveedor.js";
import { loQuePaso } from "./transferencia.js";

// EL EXPEDIENTE PARA EL PROVEEDOR, en la orden (Hernán, 14/12/2026): abrirlo
// para mandarlo por WhatsApp, o que FOREMAN se lo mande por correo para que
// despache. Con cada pago le llega solo, con su comprobante.

const enlace = ocupado => ({ display: "inline-flex", alignItems: "center", gap: 4, background: "none", border: "none", padding: 0,
  cursor: ocupado ? "default" : "pointer", fontFamily: "var(--font)", fontSize: 11, color: "var(--brand)", textDecoration: ocupado ? "none" : "underline" });

/**
 * @param ordenId  la orden, ya aprobada
 * @param correo   el del proveedor, o "" si no está puesto
 * @param manda    quien mira puede mandárselo
 * @param avisos   lo que ya se le mandó (compras_avisos_de_pago)
 * @param antes    async () => guardar lo que esté escrito, para que valga el correo que se ve
 * @param despues  async () => volver a leer los avisos
 */
export default function BotonDelProveedor({ ordenId, correo = "", manda = false, avisos = [], antes = null, despues = null }) {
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
    <span className="boton-del-proveedor" style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
      <button className="expediente-del-proveedor" onClick={abrir} disabled={!!estado} style={enlace(!!estado)}
        title="Solo su cotización, lo aprobado y los comprobantes de pago. Es el que se le manda al proveedor.">
        <Send size={11} /> {estado || "Para el proveedor"}
      </button>
      {manda && correo && !estado && (
        <button className="mandar-para-despacho" onClick={mandar} title={`A ${correo}`} style={enlace(false)}>
          {ultimo ? "mandárselo de nuevo" : "mandárselo"}
        </button>
      )}
      {dicho ? (
        <span className="dicho-del-proveedor" style={{ fontSize: 10.5, color: { bien: "var(--success)", mal: "var(--danger)", ojo: "var(--warning)" }[dicho.tono] }}>{dicho.texto}</span>
      ) : ultimo ? (
        <span className="mandada-para-despacho" style={{ fontSize: 10.5, color: "var(--success)" }}>
          Se le mandó el {new Date(ultimo.enviado_at).toLocaleDateString("es-EC", { day: "numeric", month: "short", timeZone: "America/Guayaquil" })}
        </span>
      ) : null}
    </span>
  );
}
