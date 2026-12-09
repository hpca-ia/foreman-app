import { FileText, Box, Image as Foto, Lock, UserCheck, MessageSquare, Download, MapPin } from "lucide-react";
import { colors } from "../../theme/colors";
import { descargarArchivo } from "../../lib/archivos";
import { EMISIONES, nombreDeDescarga, sinNada, aprobacionesDe } from "./reglas";
import { EstadoDeRevision } from "./FichaDocumento";

// UN RENGLÓN DE LA LISTA DE DOCUMENTOS: la revisión vigente de un documento,
// su estado y quién lo aprobó, y el botón para bajarla sin abrirlo.
//
// Lo usan la lista de un proyecto y la de todos los proyectos (ListaDeTodos),
// para que un plano se vea igual en las dos.

const ICONO = { cad: Box, imagen: Foto };
const fecha = f => (f ? new Date(f).toLocaleDateString("es-EC", { day: "numeric", month: "short" }) : "");

/**
 * @param miniatura    el enlace de la miniatura de la vigente, o null
 * @param delCliente   lo que contestó el cliente (reglas.js → aprobacionDe), o null
 * @param comentarios  cuántos comentarios tiene
 * @param observaciones  cuántas observaciones pendientes tiene marcadas en su revisión vigente
 */
export default function FilaDocumento({ documento: d, miniatura = null, delCliente = null, comentarios = 0, observaciones = 0, onAbrir }) {
  const v = d.vigente;
  const Icono = ICONO[v?.archivo?.tipo] || FileText;
  return (
      <div style={{ display: "flex", alignItems: "center", borderTop: `1px solid ${colors.neutralSoft}` }}>
      <button className="fila-documento" onClick={onAbrir}
        style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 12px", flex: 1, minWidth: 0, background: "none",
          border: "none", cursor: "pointer", textAlign: "left", fontFamily: colors.font }}>
        {v && miniatura
          ? <img src={miniatura} alt="" style={{ width: 40, height: 40, objectFit: "cover", objectPosition: "top", borderRadius: 6, border: `1px solid ${colors.border}`, flexShrink: 0 }} />
          : <div style={{ width: 40, height: 40, borderRadius: 6, background: colors.neutralSoft, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Icono size={16} color={colors.muted} /></div>}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: colors.brand, display: "flex", alignItems: "center", gap: 5 }}>
            {d.codigo}
            {!!(d.cargos || []).length && <span className="candado" title="Restringido: no lo ve todo el equipo" style={{ color: colors.warning, display: "flex" }}><Lock size={11} /></span>}
          </div>
          <div style={{ fontSize: 13, fontWeight: 600, color: colors.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.titulo}</div>
          <div style={{ fontSize: 10.5, color: colors.muted }}>
            {v ? `${EMISIONES[v.emision]?.corto} · ${v.subida_nombre || "—"} · ${fecha(v.created_at)}` : "Sin revisión"}
            {aprobacionesDe(v).map(f => ` · ${f.dice.toLowerCase()}`).join("")}
            {d.revisiones.filter(r => !r.anulada_at).length > 1 ? ` · ${d.revisiones.filter(r => !r.anulada_at).length} revisiones` : ""}
          </div>
        </div>
        {delCliente && ["pendiente", "aprobado", "observado"].includes(delCliente.estado) && (
          <span title={delCliente.estado === "aprobado" ? "El cliente la aprobó" : delCliente.estado === "observado" ? "El cliente la observó" : "Esperando al cliente"}
            style={{ color: delCliente.estado === "aprobado" ? colors.success : delCliente.estado === "observado" ? colors.danger : colors.warning, display: "flex" }}>
            <UserCheck size={15} />
          </span>
        )}
        {!!observaciones && (
          <span className="pendientes-en-el-plano" title={observaciones === 1 ? "1 observación pendiente en el plano" : `${observaciones} observaciones pendientes en el plano`}
            style={{ color: colors.danger, display: "flex", alignItems: "center", gap: 3, fontSize: 11, fontWeight: 600 }}>
            <MapPin size={13} /> {observaciones}
          </span>
        )}
        {!!comentarios && (
          <span className="comentados" title={comentarios === 1 ? "1 comentario" : `${comentarios} comentarios`} style={{ color: colors.inkSoft, display: "flex", alignItems: "center", gap: 3, fontSize: 11 }}>
            <MessageSquare size={13} /> {comentarios}
          </span>
        )}
        {v && <span style={{ fontSize: 13, fontWeight: 700, color: colors.ink, minWidth: 44, textAlign: "right" }}>Rev. {v.revision}</span>}
        {v && <EstadoDeRevision estado={v.estado} />}
        {sinNada(d) && <span className="anulado" style={{ fontSize: 11, fontWeight: 600, color: colors.danger }}>Anulado</span>}
      </button>
      {v?.archivo && (
        <button className="descargar-vigente" aria-label={`Descargar ${d.codigo} rev. ${v.revision}`} title={`Descargar la rev. ${v.revision}`}
          onClick={() => descargarArchivo(v.archivo.storage_path, nombreDeDescarga(d.codigo, v.revision, v.archivo.nombre))}
          style={{ background: "none", border: "none", cursor: "pointer", color: colors.inkSoft, padding: "10px 12px 10px 4px", display: "flex" }}>
          <Download size={16} />
        </button>
      )}
      </div>
  );
}
