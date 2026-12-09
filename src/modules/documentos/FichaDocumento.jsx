import { useState, useEffect, useCallback, lazy, Suspense } from "react";
import { ChevronLeft, Download, Upload, Eye, Pencil, History, FileText, Box, Image as Foto, UserCheck, Lock, Ban, MapPin } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import Badge from "../../components/ui/Badge";
import { inputStyle } from "../../components/ui/Input";
import { abrirArchivo, descargarArchivo } from "../../lib/archivos";
import { ESTADOS, EMISIONES, pasosDesde, enOrden, movimientoDice, aprobacionDe, pesoDice, codigoRepetido, nombreDeDescarga, cargosLimpios, quienLoVeDice, porQueNoAnula, aprobacionesDe, pasosPara, seVe, esVersionVieja } from "./reglas";
import QuienLoVe, { ETIQUETAS } from "./QuienLoVe";
import Comentarios from "./Comentarios";
import { cambiarEstado, corregirDatos, cargarHistoria, pedirAprobacionDelCliente, anularRevision, cargarPines, pasarPines } from "./datos";
import { pinesQueSeVen, revisionAnterior, porPasar } from "./pines";
import FormularioRevision from "./FormularioRevision";

// El plano con sus observaciones (módulo 2a): se carga recién cuando se abre.
const VisorDePlano = lazy(() => import("./VisorDePlano"));

// «Dejarlas en la rev. B»: no se vuelve a preguntar por esa revisión, en este aparato.
const CLAVE_NO_PASAR = id => `cde-no-pasar-pines-${id}`;
function yaDijoQueNo(documentoId, revisionId) {
  try { return localStorage.getItem(CLAVE_NO_PASAR(documentoId)) === String(revisionId); } catch { return false; }
}

// UN DOCUMENTO, CON TODA SU HISTORIA.
//
// Arriba, la revisión que vale hoy: qué archivo es, en qué estado está y qué
// se puede hacer con ella. Abajo, todas las anteriores —ninguna se borra ni se
// pisa— y la historia de quién hizo qué.
//
// LO QUE SE HACE, SE HACE SOBRE UNA REVISIÓN. Compartir, aprobar, pedirle al
// cliente: todo es de la B o de la C, nunca «del documento». Es lo que deja
// contestar, meses después, qué plano exacto fue el que se aprobó.

const TONO = { muted: colors.muted, warning: colors.warning, success: colors.success, inkSoft: colors.inkSoft, danger: colors.danger };
const fecha = f => (f ? new Date(f).toLocaleDateString("es-EC", { day: "numeric", month: "short", year: "numeric" }) : "");
const fechaHora = f => (f ? new Date(f).toLocaleString("es-EC", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
const ICONO = { cad: Box, imagen: Foto };

export function EstadoDeRevision({ estado }) {
  const e = ESTADOS[estado] || { dice: estado, tono: "muted" };
  return <Badge color={TONO[e.tono] || colors.muted}>{e.dice}</Badge>;
}

const APROBACION = {
  pendiente: { dice: "El cliente todavía no contestó", tono: "warning" },
  aprobado: { dice: "El cliente la aprobó", tono: "success" },
  observado: { dice: "El cliente la observó", tono: "danger" },
  retirado: { dice: "Se le dejó de pedir al cliente", tono: "muted" },
};

export default function FichaDocumento({ lead, documento, documentos = [], disciplinas = [], aprobaciones = [], miniaturas = {},
  esquema, topeMb, sigla, editable, quien, verAnteriores: puedeVerAnteriores = true, puedeAprobar = false, mesesParaVieja = 6, volverDice = "Todos los documentos", users = [], entra = false, onVolver, onCambio }) {
  const [historia, setHistoria] = useState([]);
  const [subiendo, setSubiendo] = useState(false);
  const [corrigiendo, setCorrigiendo] = useState(null);
  const [pidiendo, setPidiendo] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");
  const [verAnteriores, setVerAnteriores] = useState(false);
  // Anular la vigente, subida por error: { motivo } mientras se escribe por qué.
  const [anulando, setAnulando] = useState(null);
  // Las observaciones marcadas en sus planos, y qué revisión se está mirando con ellas.
  const [pines, setPines] = useState([]);
  const [enPlano, setEnPlano] = useState(null);
  const [dejadas, setDejadas] = useState(false);

  const documentoId = documento.id;
  useEffect(() => { setVerAnteriores(false); setAnulando(null); setEnPlano(null); setDejadas(false); }, [documentoId]);
  const leerPines = useCallback(async () => { setPines((await cargarPines(documentoId))?.pines || []); }, [documentoId]);
  useEffect(() => { leerPines(); }, [leerPines, documento.updated_at, documento.revisiones.length]);
  const leerHistoria = useCallback(async () => { setHistoria(await cargarHistoria(documentoId)); }, [documentoId]);
  useEffect(() => { leerHistoria(); }, [leerHistoria, documento.updated_at, documento.revisiones.length, documento.vigente?.estado]);

  const vigente = documento.vigente;
  const anteriores = enOrden(documento.revisiones).filter(r => r.id !== vigente?.id);
  const disciplina = disciplinas.find(d => d.id === documento.disciplina_id);
  const delCliente = vigente ? aprobacionDe(aprobaciones, vigente) : null;
  const pendientesEn = revisionId => pinesQueSeVen(pines, { revisionId, soloPendientes: true }).length;
  const marcadasEn = revisionId => pinesQueSeVen(pines, { revisionId }).length;
  // Al subir una revisión, las pendientes de la anterior se ofrecen pasar (Hernán, 9/12/2026: que pregunte).
  const anterior = revisionAnterior(documento.revisiones, vigente);
  const aPasar = porPasar(pines, anterior, vigente);
  const preguntarSiPasar = editable && !!vigente && aPasar.length > 0 && !dejadas && !yaDijoQueNo(documentoId, vigente.id);

  async function pasarLasPendientes() {
    setOcupado(true); setAviso("");
    const e = await pasarPines(aPasar, documento, vigente, quien);
    setOcupado(false);
    if (e) setAviso(e);
    await leerPines();
    await onCambio?.();
  }
  function dejarlas() {
    try { localStorage.setItem(CLAVE_NO_PASAR(documentoId), String(vigente.id)); } catch { /* sin memoria del aparato, se vuelve a preguntar */ }
    setDejadas(true);
  }

  async function pasar(revision, paso) {
    const pregunta = paso.a === "archivado"
      ? `¿Archivar la revisión ${revision.revision} de ${documento.codigo}? Queda guardada, pero ya no se puede volver a usar: habría que subir otra.`
      : paso.a === "aprobado" ? `¿Marcar como aprobada la revisión ${revision.revision} de ${documento.codigo}? Lo aprobado no vuelve atrás: si cambia, se sube una revisión nueva.` : "";
    if (pregunta && !window.confirm(pregunta)) return;
    setOcupado(true); setAviso("");
    const e = await cambiarEstado(revision, paso.a, quien);
    setOcupado(false);
    if (e) setAviso(e);
    await onCambio?.();
  }

  async function anular() {
    if (ocupado || !anulando?.motivo.trim()) return;
    setOcupado(true); setAviso("");
    const e = await anularRevision(vigente, anulando.motivo, quien);
    setOcupado(false);
    if (e) { setAviso(e); return; }
    setAnulando(null);
    await onCambio?.();
  }

  async function guardarCorreccion() {
    if (codigoRepetido(documentos, corrigiendo.codigo, documento.id)) { setAviso(`Ya hay un documento con el código ${corrigiendo.codigo} en este proyecto.`); return; }
    setOcupado(true); setAviso("");
    const e = await corregirDatos(documento, corrigiendo, quien, disciplinas, ETIQUETAS);
    setOcupado(false);
    if (e) { setAviso(e); return; }
    setCorrigiendo(null);
    await onCambio?.();
  }

  async function pedir() {
    setOcupado(true); setAviso("");
    const r = await pedirAprobacionDelCliente({ lead, documento, revision: vigente, quien, hasta: pidiendo.hasta || null, descripcion: pidiendo.descripcion });
    setOcupado(false);
    if (r.error) { setAviso(r.error); return; }
    setPidiendo(null);
    setAviso(r.aviso || "Quedó pedido. El cliente lo ve en su enlace; para avisarle por correo o WhatsApp, andá a la pestaña Aprobaciones del proyecto.");
    await onCambio?.();
  }

  const abrir = a => a && abrirArchivo(a.storage_path, { nombre: a.nombre });
  // Lo descargado lleva el código y la revisión adelante: en la carpeta de quien
  // lo baja se sigue sabiendo qué plano es y cuál de sus revisiones.
  const descargar = (r, a) => a && descargarArchivo(a.storage_path, nombreDeDescarga(documento.codigo, r.revision, a.nombre));

  // Una función y no un componente: definido acá adentro, React lo desmontaría
  // en cada cambio y la miniatura parpadearía.
  const renglon = (r, esVigente = false) => {
    const Icono = ICONO[r.archivo?.tipo] || FileText;
    return (
      <div key={r.id} className={esVigente ? "revision-vigente" : "revision-anterior"} style={{ display: "flex", gap: 11, padding: esVigente ? 0 : "9px 12px", borderTop: esVigente ? "none" : `1px solid ${colors.neutralSoft}`, alignItems: "flex-start" }}>
        {esVigente && (miniaturas[r.id]
          ? <img src={miniaturas[r.id]} alt={`Vista previa de la revisión ${r.revision}`} onClick={() => abrir(r.vista || r.archivo)}
              style={{ width: 132, height: 132, objectFit: "cover", objectPosition: "top", borderRadius: 8, border: `1px solid ${colors.border}`, cursor: "pointer", flexShrink: 0 }} />
          : <div style={{ width: 132, height: 132, borderRadius: 8, background: colors.neutralSoft, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <Icono size={30} color={colors.muted} />
            </div>)}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
            <span style={{ fontSize: esVigente ? 15 : 13, fontWeight: 700, color: colors.ink, textDecoration: r.anulada_at ? "line-through" : "none" }}>Rev. {r.revision}</span>
            {r.anulada_at ? <Badge color={colors.danger}>Anulada</Badge> : <EstadoDeRevision estado={r.estado} />}
            <span style={{ fontSize: 11, color: colors.muted }}>{EMISIONES[r.emision]?.corto}</span>
            {!esVigente && !r.anulada_at && <Badge color={colors.muted}>Reemplazada{r.reemplazada_at ? ` el ${fecha(r.reemplazada_at)}` : ""}</Badge>}
            {!esVigente && esVersionVieja(r, mesesParaVieja) && <span className="version-vieja" title="Reemplazada o anulada hace más del tiempo que fijan los Ajustes. Sigue guardada." style={{ fontSize: 10.5, color: colors.muted, border: `1px dashed ${colors.border}`, borderRadius: 10, padding: "1px 7px" }}>Versión vieja</span>}
          </div>
          <div style={{ fontSize: 11.5, color: colors.inkSoft, marginTop: 3 }}>
            {r.archivo?.nombre || "Archivo"}{r.archivo?.tamano ? ` · ${pesoDice(r.archivo.tamano)}` : ""} · {r.subida_nombre || "—"} · {fecha(r.created_at)}
          </div>
          {r.nota && <div style={{ fontSize: 12, color: colors.ink, marginTop: 5, lineHeight: 1.5 }}>{r.nota}</div>}
          {esVigente && r.archivo?.tipo === "cad" && !r.vista && <div className="sin-pdf" style={{ fontSize: 11.5, color: colors.muted, marginTop: 5, lineHeight: 1.5 }}>Es un archivo de CAD: se descarga. Para verlo acá, subí una revisión con su PDF al lado.</div>}
          {aprobacionesDe(r).map(f => (
            <div key={f.quien} className="firma" style={{ fontSize: 12, color: colors.success, marginTop: 4, display: "flex", alignItems: "center", gap: 5 }}>
              <UserCheck size={12} /> <b>{f.dice}</b> · {fecha(f.cuando)}
            </div>
          ))}
          {r.anulada_at && <div className="motivo-de-anulacion" style={{ fontSize: 12, color: colors.danger, marginTop: 5, lineHeight: 1.5 }}>Anulada por {r.anulada_nombre || "—"} el {fecha(r.anulada_at)}: {r.anulada_motivo}</div>}
          <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
            {seVe(r) && <Button variant="outline" size="sm" onClick={() => abrir(r.vista || r.archivo)}><Eye size={12} /> Ver</Button>}
            {esVigente && seVe(r) && (
              <Button variant="outline" size="sm" onClick={() => setEnPlano(r.id)}><MapPin size={12} /> Observaciones en el plano{pendientesEn(r.id) ? ` · ${pendientesEn(r.id)}` : ""}</Button>
            )}
            {!esVigente && seVe(r) && marcadasEn(r.id) > 0 && (
              <Button variant="outline" size="sm" onClick={() => setEnPlano(r.id)}><MapPin size={12} /> Sus observaciones · {marcadasEn(r.id)}</Button>
            )}
            {r.archivo && <Button variant="outline" size="sm" onClick={() => descargar(r, r.archivo)}><Download size={12} /> {r.vista ? "Descargar el original" : "Descargar"}</Button>}
            {r.vista && <Button variant="outline" size="sm" onClick={() => descargar(r, r.vista)}><Download size={12} /> Descargar el PDF</Button>}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="ficha-documento" style={{ fontFamily: colors.font }}>
      <button onClick={onVolver} style={{ background: "none", border: "none", color: colors.inkSoft, cursor: "pointer", fontSize: 12.5, padding: 0, marginBottom: 10, display: "flex", alignItems: "center", gap: 3, fontFamily: colors.font }}>
        <ChevronLeft size={15} /> {volverDice}
      </button>

      {!corrigiendo ? (
        <div style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 12 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: colors.brand, letterSpacing: 0.3 }}>{documento.codigo}</div>
            <div style={{ fontSize: 18, fontWeight: 700, color: colors.ink, lineHeight: 1.3 }}>{documento.titulo}</div>
            <div style={{ fontSize: 11.5, color: colors.muted, marginTop: 2 }}>{disciplina ? `${disciplina.codigo} · ${disciplina.nombre}` : "Sin disciplina"} · {lead.nombre}</div>
            {!!cargosLimpios(documento.cargos).length && (
              <div className="restringido" style={{ fontSize: 11.5, color: colors.warning, marginTop: 4, display: "flex", alignItems: "center", gap: 5 }}>
                <Lock size={12} /> Restringido · {quienLoVeDice(documento.cargos, ETIQUETAS)} (y el Director)
              </div>
            )}
          </div>
          {editable && (
            <Button variant="outline" size="sm" onClick={() => { setAviso(""); setCorrigiendo({ codigo: documento.codigo, titulo: documento.titulo, disciplina_id: documento.disciplina_id || "", cargos: cargosLimpios(documento.cargos) }); }}>
              <Pencil size={12} /> Corregir
            </Button>
          )}
        </div>
      ) : (
        <div style={{ background: colors.bg, borderRadius: colors.radiusMd, padding: 12, marginBottom: 12 }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
            <input aria-label="Código" value={corrigiendo.codigo} onChange={e => setCorrigiendo(c => ({ ...c, codigo: e.target.value.toUpperCase() }))} style={{ ...inputStyle, width: 170 }} />
            <select aria-label="Disciplina" value={corrigiendo.disciplina_id} onChange={e => setCorrigiendo(c => ({ ...c, disciplina_id: e.target.value ? Number(e.target.value) : "" }))} style={{ ...inputStyle, flex: 1, minWidth: 170 }}>
              <option value="">Sin disciplina</option>
              {disciplinas.map(d => <option key={d.id} value={d.id}>{d.codigo} · {d.nombre}</option>)}
            </select>
          </div>
          <input aria-label="Título" value={corrigiendo.titulo} onChange={e => setCorrigiendo(c => ({ ...c, titulo: e.target.value }))} style={{ ...inputStyle, marginBottom: 8 }} />
          <div style={{ marginBottom: 10 }}>
            <QuienLoVe cargos={corrigiendo.cargos} miCargo={quien?.role} disabled={ocupado} onChange={cargos => setCorrigiendo(c => ({ ...c, cargos }))} />
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <Button variant="primary" size="sm" disabled={ocupado} onClick={guardarCorreccion}>Guardar</Button>
            <Button variant="secondary" size="sm" onClick={() => setCorrigiendo(null)}>Cancelar</Button>
          </div>
        </div>
      )}

      {aviso && <div role="status" style={{ fontSize: 12, color: colors.warning, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: 8, padding: "8px 11px", marginBottom: 12, lineHeight: 1.5 }}>{aviso}</div>}

      {subiendo && (
        <FormularioRevision lead={lead} documento={documento} documentos={documentos} disciplinas={disciplinas} sigla={sigla}
          esquema={esquema} topeMb={topeMb} quien={quien} onCancelar={() => setSubiendo(false)}
          onListo={async () => { setSubiendo(false); await onCambio?.(); }} />
      )}

      {!vigente && !subiendo && (
        <div className="sin-vigente" style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 14, marginBottom: 14, fontSize: 12.5, color: colors.inkSoft, lineHeight: 1.5 }}>
          Este documento no tiene ninguna revisión vigente: {documento.revisiones.length ? "las que tenía se anularon" : "todavía no se le subió ninguna"}.
          {editable && <div style={{ marginTop: 9 }}><Button size="sm" variant="outline" onClick={() => { setAviso(""); setSubiendo(true); }}><Upload size={12} /> Subir una revisión</Button></div>}
        </div>
      )}

      {preguntarSiPasar && (
        <div className="pasar-pines" role="status" style={{ background: colors.brandSoft, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: "10px 12px", marginBottom: 12, fontSize: 12.5, color: colors.ink, lineHeight: 1.5 }}>
          <b>La rev. {anterior.revision} tiene {aPasar.length === 1 ? "1 observación pendiente" : `${aPasar.length} observaciones pendientes`} en el plano.</b>{" "}
          ¿Pasarlas a la rev. {vigente.revision}? Quedan en el mismo punto y después se pueden correr. Las cerradas se quedan en la {anterior.revision}.
          <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
            <Button variant="primary" size="sm" disabled={ocupado} onClick={pasarLasPendientes}>Pasarlas a la rev. {vigente.revision}</Button>
            <Button variant="secondary" size="sm" disabled={ocupado} onClick={dejarlas}>Dejarlas en la rev. {anterior.revision}</Button>
          </div>
        </div>
      )}

      {vigente && (
        <div style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 14, marginBottom: 14 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.5, marginBottom: 9 }}>LA REVISIÓN VIGENTE</div>
          {renglon(vigente, true)}

          {delCliente && (
            <div className="aprobacion-del-cliente" style={{ display: "flex", alignItems: "flex-start", gap: 7, marginTop: 12, paddingTop: 11, borderTop: `1px solid ${colors.neutralSoft}`, fontSize: 12, color: TONO[APROBACION[delCliente.estado].tono], lineHeight: 1.5 }}>
              <UserCheck size={14} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <b>{APROBACION[delCliente.estado].dice}</b>
                {delCliente.cuando ? ` el ${fecha(delCliente.cuando)}` : delCliente.pedida_at ? ` · se le pidió el ${fecha(delCliente.pedida_at)}` : ""}
                {delCliente.estado === "pendiente" && delCliente.vence_el ? ` · tiene hasta el ${fecha(`${delCliente.vence_el}T12:00:00`)}` : ""}
                {delCliente.nota && <div style={{ color: colors.ink }}>«{delCliente.nota}»</div>}
              </div>
            </div>
          )}

          {editable && (
            <div style={{ display: "flex", gap: 6, marginTop: 12, paddingTop: 11, borderTop: `1px solid ${colors.neutralSoft}`, flexWrap: "wrap" }}>
              {pasosPara(vigente.estado, puedeAprobar).map(p => (
                <Button key={p.a} size="sm" disabled={ocupado} variant={p.a === "archivado" ? "secondary" : p.a === "en_curso" ? "outline" : "primary"} onClick={() => pasar(vigente, p)}>{p.dice}</Button>
              ))}
              {!puedeAprobar && pasosDesde(vigente.estado).some(p => p.a === "aprobado") && (
                <span className="quien-aprueba" style={{ fontSize: 11.5, color: colors.muted, alignSelf: "center" }}>La aprueba el Director, o el cliente desde su enlace.</span>
              )}
              {["en_curso", "compartido"].includes(vigente.estado) && (!delCliente || ["observado", "retirado"].includes(delCliente.estado)) && (
                <Button size="sm" variant="outline" disabled={ocupado} onClick={() => { setAviso(""); setPidiendo({ hasta: "", descripcion: "" }); }}><UserCheck size={12} /> Pedirle al cliente que la apruebe</Button>
              )}
              <span style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
                {!porQueNoAnula(vigente, { esVigente: true, editable, cargo: quien?.role }) && !anulando && (
                  <Button size="sm" variant="secondary" disabled={ocupado} onClick={() => { setAviso(""); setAnulando({ motivo: "" }); }}><Ban size={12} /> Anular</Button>
                )}
                <Button size="sm" variant="outline" disabled={ocupado || subiendo} onClick={() => { setAviso(""); setSubiendo(true); }}><Upload size={12} /> Subir una revisión nueva</Button>
              </span>
            </div>
          )}

          {anulando && (
            <div className="anular-revision" style={{ background: colors.dangerSoft, borderRadius: 8, padding: 11, marginTop: 11 }}>
              <div style={{ fontSize: 12, color: colors.ink, lineHeight: 1.5, marginBottom: 7 }}>
                <b>Anular la revisión {vigente.revision}</b>, subida por error. {anteriores.some(r => !r.anulada_at) ? "La anterior vuelve a ser la vigente." : "El documento queda sin revisión, y sale de la lista."} No se borra: queda acá, tachada, con el motivo.
              </div>
              <textarea aria-label="Motivo de la anulación" rows={2} value={anulando.motivo} onChange={e => setAnulando({ motivo: e.target.value })}
                placeholder="Subí el plano de otra obra, era un borrador…" style={{ ...inputStyle, resize: "vertical", marginBottom: 7 }} />
              <div style={{ display: "flex", gap: 6 }}>
                <Button variant="primary" size="sm" disabled={ocupado || !anulando.motivo.trim()} onClick={anular}>{ocupado ? "Anulando…" : `Anular la revisión ${vigente.revision}`}</Button>
                <Button variant="secondary" size="sm" disabled={ocupado} onClick={() => setAnulando(null)}>Cancelar</Button>
              </div>
            </div>
          )}

          {pidiendo && (
            <div style={{ background: colors.bg, borderRadius: 8, padding: 11, marginTop: 11 }}>
              <div style={{ fontSize: 12, color: colors.inkSoft, lineHeight: 1.5, marginBottom: 8 }}>
                El cliente va a ver en su enlace <b>solo esta revisión</b> ({documento.codigo} rev. {vigente.revision}) con los botones para aprobarla u observarla.
                Queda en el registro de aprobaciones del proyecto.
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
                <label style={{ fontSize: 11, color: colors.inkSoft }}>Tiene hasta (opcional)
                  <input aria-label="Fecha límite" type="date" value={pidiendo.hasta} onChange={e => setPidiendo(p => ({ ...p, hasta: e.target.value }))} style={{ ...inputStyle, width: 160, display: "block", marginTop: 3 }} />
                </label>
                <label style={{ fontSize: 11, color: colors.inkSoft, flex: 1, minWidth: 200 }}>Unas palabras para él (opcional)
                  <input aria-label="Mensaje al cliente" value={pidiendo.descripcion} onChange={e => setPidiendo(p => ({ ...p, descripcion: e.target.value }))} style={{ ...inputStyle, display: "block", marginTop: 3 }} />
                </label>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <Button variant="primary" size="sm" disabled={ocupado} onClick={pedir}>{ocupado ? "Pidiendo…" : "Pedir la aprobación"}</Button>
                <Button variant="secondary" size="sm" disabled={ocupado} onClick={() => setPidiendo(null)}>Cancelar</Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Hernán, 1/12/2026: «que el equipo siempre vea solo la más actual, y a un
          lado las previas como referencia». Las anteriores están cerradas hasta
          que alguien las pide, y abiertas dicen que no son para trabajar. */}
      {!!anteriores.length && !puedeVerAnteriores && (
        <div className="revisiones-anteriores" style={{ marginBottom: 14, background: colors.bg, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: "9px 12px", fontSize: 12, color: colors.inkSoft }}>
          Este documento tuvo {anteriores.length === 1 ? "una revisión anterior" : `${anteriores.length} revisiones anteriores`}. {vigente ? `Para trabajar se usa la vigente: la rev. ${vigente.revision}.` : ""}
        </div>
      )}
      {!!anteriores.length && puedeVerAnteriores && (
        <div className="revisiones-anteriores" style={{ marginBottom: 14 }}>
          <button onClick={() => setVerAnteriores(v => !v)} aria-expanded={verAnteriores}
            style={{ width: "100%", background: colors.bg, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: "9px 12px", cursor: "pointer",
              fontFamily: colors.font, display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: colors.inkSoft, textAlign: "left" }}>
            <ChevronLeft size={14} style={{ transform: verAnteriores ? "rotate(90deg)" : "rotate(-90deg)", flexShrink: 0 }} />
            <span><b>{anteriores.length === 1 ? "1 revisión anterior" : `${anteriores.length} revisiones anteriores`}</b> · solo como referencia</span>
            <span style={{ marginLeft: "auto", color: colors.brand, fontWeight: 600 }}>{verAnteriores ? "Esconder" : "Ver"}</span>
          </button>
          {verAnteriores && (
            <div style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, overflow: "hidden", marginTop: 6, opacity: 0.92 }}>
              <div role="note" style={{ fontSize: 11.5, color: colors.warning, background: colors.warningSoft, padding: "7px 12px", lineHeight: 1.5 }}>
                Estas revisiones ya fueron reemplazadas o anuladas.{vigente ? ` Para trabajar se usa la vigente: la rev. ${vigente.revision}.` : ""}
              </div>
              {anteriores.map(r => renglon(r))}
            </div>
          )}
        </div>
      )}

      <Comentarios documento={documento} quien={quien} onCambio={onCambio} />

      <div>
        <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.5, marginBottom: 5, display: "flex", alignItems: "center", gap: 5 }}><History size={11} /> HISTORIA</div>
        <div className="historia-del-documento" style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: "4px 12px" }}>
          {historia.map(m => (
            <div key={m.id} style={{ padding: "7px 0", borderTop: `1px solid ${colors.neutralSoft}`, fontSize: 12, color: colors.ink, lineHeight: 1.5 }}>
              {movimientoDice(m)}
              {m.que === "revision" && m.detalle ? <span style={{ color: colors.inkSoft }}> — {m.detalle}</span> : null}
              <div style={{ fontSize: 10.5, color: colors.muted }}>{m.autor_nombre || "—"} · {fechaHora(m.created_at)}</div>
            </div>
          ))}
          {!historia.length && <div style={{ padding: "9px 0", fontSize: 12, color: colors.muted }}>Sin movimientos todavía.</div>}
        </div>
      </div>

      {enPlano && (
        <Suspense fallback={null}>
          <VisorDePlano lead={lead} documento={documento} revision={documento.revisiones.find(r => r.id === enPlano) || vigente} esVigente={enPlano === vigente?.id}
            users={users} quien={quien} entra={entra} editable={editable}
            onCerrar={() => { setEnPlano(null); leerPines(); }} onCambio={async () => { await leerPines(); await onCambio?.(); }} />
        </Suspense>
      )}
    </div>
  );
}
