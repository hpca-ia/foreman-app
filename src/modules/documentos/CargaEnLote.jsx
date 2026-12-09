import { useState, useRef } from "react";
import { Upload, X, Check, AlertTriangle } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import { EMISIONES, siglaLimpia, pesoDice, revisionLimpia, proponerCodigo } from "./reglas";
import { armarLote, porQueNoVa, corregirFila, cuentaDelLote } from "./lote";
import { crearDocumento, subirRevision, guardarSigla, avisarAlEquipo } from "./datos";
import { miniaturaDe } from "./vistaPrevia";

// SUBIR VARIOS DOCUMENTOS DE UNA VEZ.
//
// Se eligen —o se arrastran— todos los archivos juntos. FOREMAN propone para
// cada uno su código, su título y su revisión, leyendo lo que puede del nombre
// del archivo (lote.js); la persona corrige en la tabla y guarda una sola vez.
// El archivo cuyo nombre trae el código de un documento que ya está entra como
// su revisión siguiente.
//
// Se suben de a uno, en orden, y cada fila dice cómo le fue: si una falla, las
// demás entran igual y la que falló queda en la tabla para corregirla.

const etiqueta = { fontSize: 11, fontWeight: 600, color: colors.inkSoft, marginBottom: 4, display: "block" };
const celda = { ...inputStyle, padding: "6px 8px", fontSize: 12.5 };

export default function CargaEnLote({ lead, documentos = [], disciplinas = [], sigla: siglaGuardada = "", siglaPropuesta = "", esquema, topeMb, quien, onListo, onCancelar }) {
  const activas = disciplinas.filter(d => d.activa !== false);
  const [sigla, setSigla] = useState(siglaGuardada || siglaPropuesta);
  const [emision, setEmision] = useState("revision");
  const [porDefecto, setPorDefecto] = useState(activas[0]?.codigo || "");
  const [filas, setFilas] = useState([]);
  // { [clave]: "subiendo" | "listo" | el error }
  const [como, setComo] = useState({});
  const [ocupado, setOcupado] = useState(false);
  // Cuánto va cada archivo pesado: { [clave]: 0–99 }.
  const [avance, setAvance] = useState({});
  const [aviso, setAviso] = useState("");
  const [encima, setEncima] = useState(false);
  const [avisar, setAvisar] = useState(true);
  const archivosRef = useRef(null);

  const con = { documentos, disciplinas: activas, emision, esquema };

  // Agrega archivos a los que ya están. Lo ya corregido a mano no se toca.
  function agregar(lista) {
    const nuevos = [...lista].filter(a => a && a.name && !filas.some(f => f.archivo.name === a.name && f.archivo.size === a.size));
    if (!nuevos.length) return;
    // Los códigos de las filas que ya están cuentan como usados, para no repetirlos.
    const yaPropuestos = filas.filter(f => f.tipo === "nuevo").map(f => ({ codigo: f.codigo, revisiones: [] }));
    const armadas = armarLote(nuevos, { ...con, sigla, disciplinaPorDefecto: porDefecto, documentos: [...documentos, ...yaPropuestos.map((d, i) => ({ ...d, id: `lote-${i}` }))] })
      .map(f => (String(f.documentoId).startsWith("lote-") ? { ...f, tipo: "nuevo", documentoId: null } : f))
      .map(f => ({ ...f, clave: `${Date.now()}-${f.clave}` }));
    setFilas(v => [...v, ...armadas]);
    setAviso("");
  }

  // Al cambiar la disciplina de un documento nuevo, el código se vuelve a
  // proponer —salvo que ya se lo haya escrito a mano—.
  const corregir = (clave, cambio) => setFilas(v => v.map(f => {
    if (f.clave !== clave) return f;
    if ("codigo" in cambio) return { ...corregirFila(f, cambio, con), codigoAMano: true };
    if ("disciplina" in cambio && f.tipo === "nuevo" && !f.codigoAMano) {
      const usados = [...documentos.map(d => d.codigo), ...v.filter(x => x.clave !== clave).map(x => x.codigo)];
      return { ...f, ...cambio, codigo: proponerCodigo({ sigla, disciplina: cambio.disciplina, codigos: usados }) };
    }
    return corregirFila(f, cambio, con);
  }));
  const quitar = clave => setFilas(v => v.filter(f => f.clave !== clave));

  const pendientes = filas.filter(f => como[f.clave] !== "listo");
  const motivos = Object.fromEntries(pendientes.map(f => [f.clave, porQueNoVa(f, pendientes, documentos, topeMb)]));
  const conProblema = pendientes.filter(f => motivos[f.clave]).length;
  const hayNuevos = pendientes.some(f => f.tipo === "nuevo");
  const faltaSigla = hayNuevos && siglaLimpia(sigla).length < 2;

  async function guardar() {
    if (ocupado || !pendientes.length || conProblema || faltaSigla) return;
    setOcupado(true); setAviso("");
    if (hayNuevos && siglaLimpia(sigla) !== siglaGuardada) {
      const e = await guardarSigla(lead.id, sigla);
      if (e) { setOcupado(false); setAviso(e); return; }
    }
    const subidos = [];
    let fallaron = 0;
    for (const f of pendientes) {
      setComo(c => ({ ...c, [f.clave]: "subiendo" }));
      const miniatura = await miniaturaDe(f.archivo);
      const comun = { lead, revision: f.revision, emision, archivo: f.archivo, miniatura, nota: "", quien, alAvanzar: p => setAvance(a => ({ ...a, [f.clave]: p })) };
      const r = f.tipo === "revision"
        ? await subirRevision({ ...comun, documento: documentos.find(d => d.id === f.documentoId) })
        : await crearDocumento({ ...comun, codigo: f.codigo, titulo: f.titulo, disciplinaId: activas.find(d => d.codigo === f.disciplina)?.id ?? null });
      if (r.error) fallaron += 1;
      else subidos.push({ codigo: f.codigo, titulo: f.titulo, revision: revisionLimpia(f.revision), nueva: f.tipo === "revision" });
      setComo(c => ({ ...c, [f.clave]: r.error || "listo" }));
    }
    // Un solo aviso por todo el lote, no uno por plano.
    if (avisar && subidos.length) await avisarAlEquipo(lead.id, subidos);
    setOcupado(false);
    if (fallaron) {
      setAviso(`${subidos.length ? `Entraron ${subidos.length}. ` : ""}${fallaron === 1 ? "Uno no entró" : `${fallaron} no entraron`}: corregilos acá abajo y volvé a guardar.`);
      await onListo?.(subidos, { seguir: true });
      return;
    }
    await onListo?.(subidos, { seguir: false });
  }

  const soltar = e => { e.preventDefault(); setEncima(false); if (!ocupado) agregar(e.dataTransfer?.files || []); };

  return (
    <div className="carga-en-lote" style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 14, marginBottom: 14, fontFamily: colors.font }}>
      <div style={{ fontSize: 14, fontWeight: 700, color: colors.ink, marginBottom: 3 }}>Subir varios documentos</div>
      <div style={{ fontSize: 11.5, color: colors.muted, marginBottom: 10 }}>FOREMAN propone el código, el título y la revisión de cada archivo a partir de su nombre. Corregí lo que haga falta.</div>

      <div style={{ display: "flex", gap: 8, marginBottom: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
        {!siglaGuardada && (
          <label style={{ width: 110 }}>
            <span style={etiqueta}>Sigla del proyecto</span>
            <input aria-label="Sigla del proyecto" value={sigla} disabled={!!filas.length} onChange={e => setSigla(siglaLimpia(e.target.value))} style={inputStyle} />
          </label>
        )}
        <label style={{ flex: 1, minWidth: 190 }}>
          <span style={etiqueta}>Disciplina, si el nombre no la dice</span>
          <select aria-label="Disciplina por defecto" value={porDefecto} onChange={e => setPorDefecto(e.target.value)} style={inputStyle}>
            {activas.map(d => <option key={d.id} value={d.codigo}>{d.codigo} · {d.nombre}</option>)}
          </select>
        </label>
        <div style={{ flex: 1, minWidth: 220 }}>
          <span style={etiqueta}>¿Para qué se emiten?</span>
          <div style={{ display: "flex", gap: 6 }}>
            {Object.entries(EMISIONES).map(([id, e]) => (
              <button key={id} disabled={!!filas.length} onClick={() => setEmision(id)} aria-pressed={emision === id}
                style={{ flex: 1, border: `1px solid ${emision === id ? colors.brand : colors.border}`, background: emision === id ? colors.brandSoft : "#fff",
                  color: emision === id ? colors.brand : colors.inkSoft, borderRadius: 8, padding: "8px 6px", fontSize: 12, fontWeight: 600,
                  cursor: filas.length ? "default" : "pointer", fontFamily: colors.font, opacity: filas.length && emision !== id ? 0.5 : 1 }}>
                {e.dice}
              </button>
            ))}
          </div>
        </div>
      </div>

      <button onClick={() => archivosRef.current?.click()} disabled={ocupado}
        onDragOver={e => { e.preventDefault(); setEncima(true); }} onDragLeave={() => setEncima(false)} onDrop={soltar}
        style={{ width: "100%", background: encima ? colors.brandSoft : "#fff", border: `1px dashed ${encima ? colors.brand : colors.border}`, borderRadius: 8, padding: filas.length ? "10px" : "22px 10px",
          color: colors.inkSoft, fontSize: 13, cursor: "pointer", fontFamily: colors.font, display: "flex", alignItems: "center", justifyContent: "center", gap: 7 }}>
        <Upload size={15} /> {filas.length ? "Agregar más archivos" : "Elegir los archivos, o arrastrarlos acá"}
      </button>
      <input ref={archivosRef} aria-label="Archivos" type="file" multiple style={{ display: "none" }}
        onChange={e => { const lista = [...(e.target.files || [])]; e.target.value = ""; agregar(lista); }} />
      <div style={{ fontSize: 10.5, color: colors.muted, margin: "5px 0 10px" }}>Hasta {topeMb} MB cada uno. Si el nombre trae el código de un documento que ya está, entra como su revisión siguiente.</div>

      {!!filas.length && (
        <div className="tabla-del-lote" style={{ border: `1px solid ${colors.border}`, borderRadius: 8, overflow: "hidden", marginBottom: 10 }}>
          {filas.map(f => {
            const estado = como[f.clave];
            const listo = estado === "listo";
            const error = estado && estado !== "listo" && estado !== "subiendo" ? estado : "";
            const motivo = listo ? "" : motivos[f.clave] || error;
            const esRevision = f.tipo === "revision";
            return (
              <div key={f.clave} className="fila-del-lote" style={{ padding: "9px 10px", borderTop: `1px solid ${colors.neutralSoft}`, background: listo ? colors.bg : "#fff", opacity: listo ? 0.7 : 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
                  {listo ? <Check size={14} color={colors.success} /> : motivo ? <AlertTriangle size={14} color={colors.warning} /> : null}
                  <span style={{ fontSize: 11.5, color: colors.inkSoft, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {f.archivo.name} · {pesoDice(f.archivo.size)}
                  </span>
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: esRevision ? colors.brand : colors.muted, whiteSpace: "nowrap" }}>
                    {listo ? "LISTO" : estado === "subiendo" ? `SUBIENDO…${avance[f.clave] ? ` ${avance[f.clave]} %` : ""}` : esRevision ? "REVISIÓN NUEVA" : "DOCUMENTO NUEVO"}
                  </span>
                  {!listo && !ocupado && (
                    <button aria-label={`Quitar ${f.archivo.name}`} onClick={() => quitar(f.clave)} style={{ background: "none", border: "none", cursor: "pointer", color: colors.muted, padding: 2, display: "flex" }}><X size={14} /></button>
                  )}
                </div>
                {!listo && (
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <select aria-label={`Disciplina de ${f.archivo.name}`} value={f.disciplina} disabled={ocupado || esRevision}
                      onChange={e => corregir(f.clave, { disciplina: e.target.value })} style={{ ...celda, width: 84 }}>
                      {!activas.some(d => d.codigo === f.disciplina) && <option value={f.disciplina}>{f.disciplina || "—"}</option>}
                      {activas.map(d => <option key={d.id} value={d.codigo}>{d.codigo}</option>)}
                    </select>
                    <input aria-label={`Código de ${f.archivo.name}`} value={f.codigo} disabled={ocupado}
                      onChange={e => corregir(f.clave, { codigo: e.target.value.toUpperCase() })} style={{ ...celda, width: 150, fontWeight: 600 }} />
                    <input aria-label={`Título de ${f.archivo.name}`} value={f.titulo} disabled={ocupado || esRevision}
                      onChange={e => corregir(f.clave, { titulo: e.target.value })} style={{ ...celda, flex: 1, minWidth: 160 }} />
                    <input aria-label={`Revisión de ${f.archivo.name}`} value={f.revision} disabled={ocupado}
                      onChange={e => corregir(f.clave, { revision: e.target.value.toUpperCase() })} style={{ ...celda, width: 58, fontWeight: 700, textAlign: "center" }} />
                  </div>
                )}
                {motivo && <div role="alert" style={{ fontSize: 11, color: colors.warning, marginTop: 5, lineHeight: 1.4 }}>{motivo}</div>}
              </div>
            );
          })}
        </div>
      )}

      {(aviso || (faltaSigla && !!filas.length)) && (
        <div role="status" style={{ fontSize: 11.5, color: colors.warning, marginBottom: 8, lineHeight: 1.5 }}>{aviso || "Falta la sigla del proyecto (dos letras o más)."}</div>
      )}

      {!!pendientes.length && (
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: colors.inkSoft, marginBottom: 9, cursor: "pointer" }}>
          <input type="checkbox" aria-label="Avisar al equipo" checked={avisar} disabled={ocupado} onChange={e => setAvisar(e.target.checked)} />
          Avisar por correo al equipo del proyecto
        </label>
      )}

      <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
        <Button variant="primary" size="md" disabled={ocupado || !pendientes.length || !!conProblema || faltaSigla} onClick={guardar}>
          {ocupado ? "Subiendo…" : pendientes.length ? `Guardar ${cuentaDelLote(pendientes)}` : "Guardar"}
        </Button>
        <Button variant="secondary" size="md" disabled={ocupado} onClick={onCancelar}>{filas.length && !pendientes.length ? "Cerrar" : "Cancelar"}</Button>
        {!!conProblema && !ocupado && <span style={{ fontSize: 11.5, color: colors.warning }}>{conProblema === 1 ? "Hay un archivo por corregir." : `Hay ${conProblema} archivos por corregir.`}</span>}
      </div>
    </div>
  );
}
