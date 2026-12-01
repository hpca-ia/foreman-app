import { useState, useRef } from "react";
import { Upload, FileText, Link2 } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import {
  EMISIONES, siguienteRevision, emisionQueSigue, revisionRepetida, revisionLimpia,
  proponerCodigo, codigoRepetido, codigoLimpio, siglaLimpia, claseDeArchivo, porQueNoEntra, pesoDice, cargosLimpios, quienLoVeDice,
} from "./reglas";
import { ETIQUETAS } from "./QuienLoVe";
import { crearDocumento, subirRevision, guardarSigla, traerDeLaNube, soltarLoTraido, avisarAlEquipo } from "./datos";
import { miniaturaDe } from "./vistaPrevia";

// SUBIR UN DOCUMENTO NUEVO, O UNA REVISIÓN NUEVA DE UNO QUE YA ESTÁ.
//
// Es la misma ventana para las dos cosas, porque se llena igual: el archivo,
// qué revisión es y qué cambió. Al documento nuevo se le suma lo que lo
// identifica —disciplina, código, título—.
//
// FOREMAN propone y la persona corrige: el código (RBG-ARQ-101) y la revisión
// (A, B, C… o 0, 1, 2…) salen ya escritos, y se pueden cambiar. Lo que se
// corrige a mano no se pisa cuando cambia otra cosa de la ventana.

const etiqueta = { fontSize: 11, fontWeight: 600, color: colors.inkSoft, marginBottom: 4, display: "block" };

export default function FormularioRevision({ lead, documento = null, documentos = [], disciplinas = [], sigla: siglaGuardada = "", siglaPropuesta = "",
  esquema, topeMb, quien, onListo, onCancelar }) {
  const esNuevo = !documento;
  const yaTiene = documento?.revisiones || [];
  const activas = disciplinas.filter(d => d.activa !== false);

  const [sigla, setSigla] = useState(siglaGuardada || siglaPropuesta);
  const [disciplinaId, setDisciplinaId] = useState(activas[0]?.id ?? "");
  const [titulo, setTitulo] = useState("");
  // null = todavía lo propone FOREMAN. Un texto = lo escribió la persona.
  const [codigoAMano, setCodigoAMano] = useState(null);
  const [emision, setEmision] = useState(emisionQueSigue(yaTiene));
  const [revisionAMano, setRevisionAMano] = useState(null);
  const [archivo, setArchivo] = useState(null);
  const [pdfParaVer, setPdfParaVer] = useState(null);
  const [nota, setNota] = useState("");
  const [ocupado, setOcupado] = useState("");
  const [aviso, setAviso] = useState("");
  // Traerlo de la nube, pegando su enlace de compartir (Hernán, 1/12/2026).
  const [enlace, setEnlace] = useState("");
  const [trayendo, setTrayendo] = useState(false);
  const [avisar, setAvisar] = useState(true);
  const archivoRef = useRef(null);
  const pdfRef = useRef(null);

  const disciplina = activas.find(d => String(d.id) === String(disciplinaId)) || null;
  const codigoPropuesto = proponerCodigo({ sigla, disciplina: disciplina?.codigo, codigos: documentos.map(d => d.codigo) });
  const codigo = codigoAMano ?? codigoPropuesto;
  const revisionPropuesta = siguienteRevision(yaTiene, emision, esquema);
  const revision = revisionAMano ?? revisionPropuesta;
  const esCad = !!archivo && claseDeArchivo(archivo.name) === "cad";

  // Qué falta, en el orden en que se llena. Vacío = se puede guardar.
  const falta = (() => {
    if (esNuevo && siglaLimpia(sigla).length < 2) return "Falta la sigla del proyecto (dos letras o más).";
    if (esNuevo && !codigoLimpio(codigo)) return "Falta el código.";
    if (esNuevo && codigoRepetido(documentos, codigo)) return `Ya hay un documento con el código ${codigoLimpio(codigo)} en este proyecto.`;
    if (esNuevo && !titulo.trim()) return "Falta el título: «Planta baja», «Detalle de escalera»…";
    if (!revisionLimpia(revision)) return "Falta la revisión.";
    if (revisionRepetida(yaTiene, revision)) return `Este documento ya tiene una revisión ${revisionLimpia(revision)}.`;
    if (!archivo) return "Falta elegir el archivo.";
    return porQueNoEntra(archivo, topeMb) || (pdfParaVer ? porQueNoEntra(pdfParaVer, topeMb) : "");
  })();

  async function guardar() {
    if (falta || ocupado) return;
    setAviso("");
    setOcupado("Preparando la vista previa…");
    const miniatura = await miniaturaDe(pdfParaVer || archivo);
    setOcupado("Subiendo…");
    if (esNuevo && siglaLimpia(sigla) !== siglaGuardada) {
      const e = await guardarSigla(lead.id, sigla);
      if (e) { setOcupado(""); setAviso(e); return; }
    }
    const comun = { lead, revision, emision, archivo, pdfParaVer, miniatura, nota, quien };
    const r = esNuevo
      ? await crearDocumento({ ...comun, codigo, titulo, disciplinaId: disciplina?.id ?? null })
      : await subirRevision({ ...comun, documento });
    if (!r.error && avisar) {
      await avisarAlEquipo(lead.id, [{ codigo: esNuevo ? codigoLimpio(codigo) : documento.codigo, titulo: esNuevo ? titulo.trim() : documento.titulo,
        revision: revisionLimpia(revision), nota: nota.trim(), nueva: !esNuevo }]);
    }
    setOcupado("");
    if (r.error) { setAviso(r.error); return; }
    onListo?.(esNuevo ? r.documento.id : documento.id);
  }

  // El archivo cambia por otro: si el anterior se había traído de la nube y no
  // se llegó a usar, se saca del depósito, donde no lo vería nadie.
  const ponerArchivo = nuevo => { soltarLoTraido(archivo); setArchivo(nuevo); setPdfParaVer(null); };

  async function traer() {
    if (!enlace.trim() || trayendo || ocupado) return;
    setAviso(""); setTrayendo(true);
    const r = await traerDeLaNube(lead.id, enlace.trim());
    setTrayendo(false);
    if (r.error) { setAviso(r.error); return; }
    ponerArchivo(r.archivo); setEnlace("");
  }

  const cancelar = () => { soltarLoTraido(archivo); onCancelar?.(); };

  const elegir = (e, poner) => { const f = e.target.files?.[0] || null; e.target.value = ""; if (f) poner(f); };
  const botonArchivo = { width: "100%", background: "#fff", border: `1px dashed ${colors.border}`, borderRadius: 8, padding: "11px",
    color: colors.inkSoft, fontSize: 13, cursor: "pointer", fontFamily: colors.font, display: "flex", alignItems: "center", justifyContent: "center", gap: 7 };

  return (
    <div className="formulario-revision" style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 14, marginBottom: 14, fontFamily: colors.font }}>
      <div style={{ fontSize: 14, fontWeight: 700, color: colors.ink, marginBottom: 10 }}>
        {esNuevo ? "Documento nuevo" : `Revisión nueva de ${documento.codigo}`}
      </div>

      {esNuevo && (
        <>
          <div style={{ display: "flex", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
            <label style={{ width: 110 }}>
              <span style={etiqueta}>Sigla del proyecto</span>
              <input aria-label="Sigla del proyecto" value={sigla} onChange={e => setSigla(siglaLimpia(e.target.value))} style={inputStyle} />
            </label>
            <label style={{ flex: 1, minWidth: 180 }}>
              <span style={etiqueta}>Disciplina</span>
              <select aria-label="Disciplina" value={disciplinaId} onChange={e => setDisciplinaId(e.target.value)} style={inputStyle}>
                {activas.map(d => <option key={d.id} value={d.id}>{d.codigo} · {d.nombre}</option>)}
              </select>
            </label>
            <label style={{ flex: 1, minWidth: 160 }}>
              <span style={etiqueta}>Código {codigoAMano === null ? "(propuesto)" : "(escrito a mano)"}</span>
              <input aria-label="Código" value={codigo} onChange={e => setCodigoAMano(e.target.value.toUpperCase())} style={inputStyle} />
            </label>
          </div>
          {codigoAMano !== null && codigoAMano !== codigoPropuesto && (
            <div style={{ fontSize: 11, color: colors.muted, marginTop: -6, marginBottom: 10 }}>
              FOREMAN proponía {codigoPropuesto || "—"}.{" "}
              <button onClick={() => setCodigoAMano(null)} style={{ background: "none", border: "none", color: colors.brand, cursor: "pointer", fontSize: 11, padding: 0, fontFamily: colors.font }}>Volver al propuesto</button>
            </div>
          )}
          {!!cargosLimpios(disciplina?.cargos).length && (
            <div className="nace-restringido" style={{ fontSize: 11.5, color: colors.warning, marginTop: -4, marginBottom: 10, lineHeight: 1.5 }}>
              Los documentos de {disciplina.codigo} nacen restringidos: {quienLoVeDice(disciplina.cargos, ETIQUETAS).toLowerCase()} (y el Director). Se cambia después, en «Corregir».
            </div>
          )}
          <label style={{ display: "block", marginBottom: 10 }}>
            <span style={etiqueta}>Título</span>
            <input aria-label="Título" value={titulo} onChange={e => setTitulo(e.target.value)} placeholder="Planta baja, Detalle de escalera, Memoria estructural…" style={inputStyle} />
          </label>
        </>
      )}

      <div style={{ display: "flex", gap: 8, marginBottom: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
        <div style={{ flex: 1, minWidth: 220 }}>
          <span style={etiqueta}>¿Para qué se emite?</span>
          <div style={{ display: "flex", gap: 6 }}>
            {Object.entries(EMISIONES).map(([id, e]) => (
              <button key={id} onClick={() => { setEmision(id); setRevisionAMano(null); }} aria-pressed={emision === id}
                style={{ flex: 1, border: `1px solid ${emision === id ? colors.brand : colors.border}`, background: emision === id ? colors.brandSoft : "#fff",
                  color: emision === id ? colors.brand : colors.inkSoft, borderRadius: 8, padding: "8px 6px", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: colors.font }}>
                {e.dice}
              </button>
            ))}
          </div>
        </div>
        <label style={{ width: 120 }}>
          <span style={etiqueta}>Revisión {revisionAMano === null ? "(propuesta)" : ""}</span>
          <input aria-label="Revisión" value={revision} onChange={e => setRevisionAMano(e.target.value.toUpperCase())} style={{ ...inputStyle, fontWeight: 700 }} />
        </label>
      </div>

      <button onClick={() => archivoRef.current?.click()} style={botonArchivo}>
        <Upload size={15} /> {archivo ? `${archivo.name} · ${pesoDice(archivo.size)}` : "Elegir el archivo"}
      </button>
      <input ref={archivoRef} aria-label="Archivo" type="file" style={{ display: "none" }} onChange={e => elegir(e, ponerArchivo)} />
      <div className="traer-de-la-nube" style={{ display: "flex", gap: 6, marginTop: 6 }}>
        <input aria-label="Enlace del archivo" value={enlace} onChange={e => setEnlace(e.target.value)} onKeyDown={e => { if (e.key === "Enter") traer(); }}
          placeholder="…o pegá su enlace de Dropbox, Drive u OneDrive" inputMode="url" autoCapitalize="off" autoCorrect="off" style={{ ...inputStyle, flex: 1 }} />
        <Button variant="outline" size="md" disabled={!enlace.trim() || trayendo || !!ocupado} onClick={traer}><Link2 size={13} /> {trayendo ? "Trayendo…" : "Traer"}</Button>
      </div>
      {archivo?.traido && (
        <div style={{ fontSize: 10.5, color: colors.inkSoft, marginTop: 5, lineHeight: 1.5 }}>
          Traído de la nube. FOREMAN guarda una copia: si el archivo cambia allá, esta revisión sigue igual.
        </div>
      )}
      <div style={{ fontSize: 10.5, color: colors.muted, margin: "5px 0 10px", lineHeight: 1.5 }}>
        PDF, CAD, modelos, imágenes, Word o Excel. Hasta {topeMb} MB. El enlace tiene que ser de los que abre cualquiera que lo tenga. Acá va lo publicado: lo que se comparte, se aprueba o se manda a obra.
      </div>

      {esCad && (
        <div style={{ background: colors.bg, borderRadius: 8, padding: 10, marginBottom: 10 }}>
          <div style={{ fontSize: 11.5, color: colors.inkSoft, marginBottom: 6, lineHeight: 1.5 }}>
            Un CAD o un modelo no se puede ver sin su programa. Si subís también su PDF, cualquiera lo abre desde FOREMAN.
          </div>
          <button onClick={() => pdfRef.current?.click()} style={{ ...botonArchivo, padding: "8px" }}>
            <FileText size={14} /> {pdfParaVer ? `${pdfParaVer.name} · ${pesoDice(pdfParaVer.size)}` : "Agregar el PDF para verlo (opcional)"}
          </button>
          <input ref={pdfRef} aria-label="PDF para verlo" type="file" accept="application/pdf,.pdf" style={{ display: "none" }} onChange={e => elegir(e, setPdfParaVer)} />
        </div>
      )}

      <label style={{ display: "block", marginBottom: 10 }}>
        <span style={etiqueta}>{yaTiene.length ? "¿Qué cambió en esta revisión?" : "Nota (opcional)"}</span>
        <textarea aria-label="Nota" value={nota} onChange={e => setNota(e.target.value)} rows={2}
          placeholder={yaTiene.length ? "Se movió el baño de servicio, se corrigieron las cotas del eje 3…" : ""} style={{ ...inputStyle, resize: "vertical" }} />
      </label>

      <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: colors.inkSoft, marginBottom: 9, cursor: "pointer" }}>
        <input type="checkbox" aria-label="Avisar al equipo" checked={avisar} disabled={!!ocupado} onChange={e => setAvisar(e.target.checked)} />
        Avisar por correo al equipo del proyecto
      </label>

      {(aviso || (falta && archivo)) && (
        <div role="alert" style={{ fontSize: 11.5, color: colors.warning, marginBottom: 8, lineHeight: 1.5 }}>{aviso || falta}</div>
      )}

      <div style={{ display: "flex", gap: 6 }}>
        <Button variant="primary" size="md" disabled={!!falta || !!ocupado || trayendo} onClick={guardar}>
          {ocupado || (esNuevo ? "Guardar el documento" : `Subir la revisión ${revisionLimpia(revision) || ""}`)}
        </Button>
        <Button variant="secondary" size="md" disabled={!!ocupado || trayendo} onClick={cancelar}>Cancelar</Button>
      </div>
    </div>
  );
}
