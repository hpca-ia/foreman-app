import { pelado } from "../../lib/buscarRubros";
import { rolInfo } from "../../lib/roles";
import { colors } from "../../theme/colors";
import { inputStyle } from "../../components/ui/Input";
import { fechaPropuesta, fechaCorta, DIAS_PARA_REVISAR, TOPE_DE_ARCHIVO_MB } from "./reglas";
import { etiqueta, ArchivosPorSubir } from "./partes";

// LO QUE SE PRESENTA DE UN MATERIAL: la marca y el modelo, el proveedor, la
// ficha y las fotos, si hay una muestra física y dónde verla, una nota, quién
// lo revisa y para cuándo.
//
// Es el mismo formulario al presentar por primera vez y al presentar de nuevo.
// No guarda nada: lo escrito lo tiene quien lo usa (`b`, `poner`), que lo deja
// en el aparato hasta que se envía.
//
// QUIÉN LO REVISA es una sola persona: alguien del equipo con el CDE prendido,
// un Externo que ya tiene enlace en el proyecto, u otra por su nombre. A un
// Externo se le presenta por donde siempre; su respuesta la anota alguien del
// equipo cuando llega.

/**
 * @param b            lo escrito (reglas → BORRADOR_VACIO)
 * @param poner        cambio => void
 * @param equipo       a quién del equipo se le puede pedir
 * @param externos     los Externos con enlace vigente en el proyecto
 * @param proveedores  [{ id, nombre }]
 * @param correo       el correo de quien lo revisa, si es del equipo y tiene: con él se ofrece avisarle
 */
export default function Presentacion({ b, poner, equipo = [], externos = [], proveedores = [], hoy, archivos = [], onSumarArchivos, onQuitarArchivo, ocupado = false, correo = "", aQuienNombre = "", lista = "proveedores-de-materiales" }) {
  const propuesta = fechaPropuesta(hoy);
  // El proveedor se escribe; si lo escrito es uno de la lista, queda atado a él.
  const elProveedor = b.proveedorId ? proveedores.find(v => String(v.id) === String(b.proveedorId))?.nombre || b.proveedorNombre : b.proveedorNombre;
  const alEscribirProveedor = escrito => {
    const igual = proveedores.find(v => pelado(v.nombre) === pelado(escrito) && pelado(escrito));
    poner(igual ? { proveedorId: String(igual.id), proveedorNombre: igual.nombre } : { proveedorId: "", proveedorNombre: escrito });
  };

  return (
    <div className="presentacion">
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 9 }}>
        <label style={{ flex: "1 1 170px", minWidth: 0 }}><span style={etiqueta}>Marca</span>
          <input aria-label="Marca" value={b.marca} maxLength={200} onChange={e => poner({ marca: e.target.value })} style={inputStyle} /></label>
        <label style={{ flex: "1 1 170px", minWidth: 0 }}><span style={etiqueta}>Modelo</span>
          <input aria-label="Modelo" value={b.modelo} maxLength={200} onChange={e => poner({ modelo: e.target.value })} placeholder="Modelo, línea, color o referencia" style={inputStyle} /></label>
        <label style={{ flex: "1 1 170px", minWidth: 0 }}><span style={etiqueta}>Proveedor</span>
          <input aria-label="Proveedor" list={lista} value={elProveedor || ""} maxLength={200} onChange={e => alEscribirProveedor(e.target.value)} placeholder="De la lista, o escrito" style={inputStyle} />
          <datalist id={lista}>{proveedores.map(v => <option key={v.id} value={v.nombre} />)}</datalist></label>
      </div>

      <span style={etiqueta}>La ficha técnica, fotos u otros archivos <span style={{ fontWeight: 400, color: colors.muted }}>(hasta {TOPE_DE_ARCHIVO_MB} MB cada uno)</span></span>
      <div style={{ marginBottom: 9 }}>
        <ArchivosPorSubir nombre="La ficha técnica, fotos u otros archivos" archivos={archivos} disabled={ocupado} onSumar={onSumarArchivos} onQuitar={onQuitarArchivo} />
        {!!archivos.length && <div style={{ fontSize: 11, color: colors.muted, marginTop: 4 }}>Se suben al presentar. Si cerrás antes, hay que elegirlos de nuevo.</div>}
      </div>

      <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: colors.ink, marginBottom: b.muestra ? 6 : 9, cursor: "pointer" }}>
        <input type="checkbox" aria-label="Hay una muestra física" checked={b.muestra} onChange={e => poner({ muestra: e.target.checked })} />
        Hay una muestra física
      </label>
      {b.muestra && (
        <input aria-label="Dónde se puede ver la muestra" value={b.muestraDonde} maxLength={300} onChange={e => poner({ muestraDonde: e.target.value })}
          placeholder="Dónde se puede ver: en la bodega de la obra, en la oficina…" style={{ ...inputStyle, marginBottom: 9 }} />
      )}

      <label style={{ display: "block", marginBottom: 9 }}><span style={etiqueta}>Nota para quien lo revisa <span style={{ fontWeight: 400, color: colors.muted }}>(si aplica)</span></span>
        <textarea aria-label="Nota para quien lo revisa" rows={3} value={b.nota} onChange={e => poner({ nota: e.target.value })} style={{ ...inputStyle, resize: "vertical", lineHeight: 1.5 }} /></label>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 9 }}>
        <label style={{ flex: "1 1 240px", minWidth: 0 }}><span style={etiqueta}>¿Quién lo revisa?</span>
          <select aria-label="Quién lo revisa" value={b.para} onChange={e => poner({ para: e.target.value, avisar: false })} style={inputStyle}>
            <option value="">Elegí…</option>
            {!!equipo.length && <optgroup label="Del equipo">{equipo.map(u => <option key={u.id} value={`u:${u.id}`}>{u.name} · {rolInfo(u.role).label}</option>)}</optgroup>}
            {!!externos.length && <optgroup label="Externos con enlace en este proyecto">{externos.map(a => <option key={a.id} value={`x:${a.id}`}>{a.nombre}{a.empresa ? ` · ${a.empresa}` : ""}</option>)}</optgroup>}
            <option value="otra">Otra persona, por su nombre…</option>
          </select></label>
        <label style={{ width: 170 }}><span style={etiqueta}>¿Para cuándo?</span>
          <input type="date" aria-label="Para cuándo se necesita la respuesta" value={b.fecha} onChange={e => poner({ fecha: e.target.value, fechaTocada: !!e.target.value && e.target.value !== propuesta })} style={inputStyle} /></label>
      </div>
      {b.para === "otra" && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 9 }}>
          <input aria-label="Nombre de quien lo revisa" value={b.paraNombre} maxLength={200} placeholder="Nombre" onChange={e => poner({ paraNombre: e.target.value })} style={{ ...inputStyle, flex: "1 1 160px" }} />
          <input aria-label="Empresa de quien lo revisa" value={b.paraEmpresa} maxLength={200} placeholder="Empresa (opcional)" onChange={e => poner({ paraEmpresa: e.target.value })} style={{ ...inputStyle, flex: "1 1 160px" }} />
        </div>
      )}
      <div style={{ fontSize: 11, color: colors.muted, margin: "-4px 0 9px", lineHeight: 1.5 }}>
        {b.para === "otra" || String(b.para).startsWith("x:")
          ? "A un Externo se le presenta por donde siempre —WhatsApp, correo, en obra—; acá queda lo presentado, y su respuesta la anota alguien del equipo cuando llega."
          : "Del equipo aparece quien tiene prendido el CDE: es quien puede entrar a responder."}
        {" "}{b.fecha === propuesta ? `La fecha propuesta es a ${DIAS_PARA_REVISAR} días hábiles: ${fechaCorta(propuesta, hoy)}. Se puede cambiar.` : ""}
      </div>

      {!!correo && (
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: colors.inkSoft, marginBottom: 9, cursor: "pointer" }}>
          <input type="checkbox" aria-label="Avisarle por correo" checked={b.avisar} onChange={e => poner({ avisar: e.target.checked })} />
          Avisarle por correo a {aQuienNombre}
        </label>
      )}
    </div>
  );
}
