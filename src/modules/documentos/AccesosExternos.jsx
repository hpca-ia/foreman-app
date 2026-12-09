import { useState, useEffect, useCallback } from "react";
import { Plus, Copy, Check, Ban, Power, Trash2 } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import Badge from "../../components/ui/Badge";
import { inputStyle } from "../../components/ui/Input";
import { estadoDelAcceso, fechaEn, porDisciplina, porCompartir, yaSalio, alcanceDice, cargosLimpios } from "./reglas";
import { cargarAccesos, crearAcceso, elegirDocumentos, activarAcceso, borrarAcceso, cambiarVencimiento, cambiarPuedeSubir, cambiarAlcance, enlaceDelExterno, cambiarEstado } from "./datos";

// LOS DE AFUERA: a quién se le dio un enlace en este proyecto, y qué ve.
//
// Hernán, 1/12/2026: «externos solo por enlace con caducidad» y «los externos
// solo ven archivos elegidos». Cada persona tiene su enlace —así queda anotado
// quién abrió y quién comentó—, con fecha de vencimiento, y se le eligen los
// documentos uno por uno. Ve la revisión vigente de cada uno, y recién cuando
// está compartida o aprobada.
//
// El enlace se desactiva y se vuelve a activar —es el mismo—, o se borra del
// todo. Lo que el externo comentó y subió queda en los documentos.

const etiqueta = { fontSize: 11, fontWeight: 600, color: colors.inkSoft, marginBottom: 4, display: "block" };
const TONO = { success: colors.success, warning: colors.warning, muted: colors.muted };
const enlace = { background: "none", border: "none", padding: 0, color: colors.brand, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font };
const fechaHora = f => (f ? new Date(f).toLocaleString("es-EC", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");

export default function AccesosExternos({ lead, documentos = [], disciplinas = [], quien, onCambio, onCerrar }) {
  const [accesos, setAccesos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [nuevo, setNuevo] = useState(null);
  const [abierto, setAbierto] = useState(null);
  const [marcados, setMarcados] = useState([]);
  // Si ve todo el proyecto o disciplinas enteras —también lo que se suba después—.
  const [alcance, setAlcance] = useState({ veTodo: false, disciplinas: [] });
  const [copiado, setCopiado] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");

  const leadId = lead.id;
  const cargar = useCallback(async () => {
    const d = await cargarAccesos(leadId);
    setAccesos(d.accesos);
    if (d.error) setAviso(d.sinTablas ? "Falta correr la migración 503 del CDE." : d.error);
    setCargando(false);
  }, [leadId]);
  useEffect(() => { cargar(); }, [cargar]);

  const hoy = fechaEn(0);
  const grupos = porDisciplina(documentos, disciplinas);

  async function hacer(tarea) {
    if (ocupado) return false;
    setOcupado(true); setAviso("");
    const e = await tarea();
    setOcupado(false);
    if (e) { setAviso(e); return false; }
    await cargar();
    return true;
  }

  // Elegirle un documento a un externo es compartírselo: las revisiones que
  // estaban «En curso» pasan a «Compartido», y queda en la historia de cada una.
  async function compartirLoElegido(ids, alc = { veTodo: false, disciplinas: [] }) {
    // Lo que entra por «todo» o por una disciplina entera también se comparte
    // ahora, salvo lo restringido a ciertos cargos, que no entra solo.
    const porAlcance = documentos.filter(d => (alc.veTodo || alc.disciplinas.includes(d.disciplina_id)) && !cargosLimpios(d.cargos).length).map(d => d.id);
    const pendientes = porCompartir(documentos, [...new Set([...ids, ...porAlcance])]);
    for (const r of pendientes) await cambiarEstado(r, "compartido", quien);
    if (pendientes.length) await onCambio?.();
  }

  async function crear() {
    if (ocupado) return;
    setOcupado(true); setAviso("");
    const r = await crearAcceso({ lead, ...nuevo, quien });
    if (r.acceso) await compartirLoElegido(nuevo.documentoIds, nuevo);
    setOcupado(false);
    if (r.error) setAviso(r.error);
    if (r.acceso) { setNuevo(null); await cargar(); abrir({ ...r.acceso, elegidos: r.acceso.elegidos || [] }); }
  }

  const abrir = a => { setAbierto(a.id); setMarcados(a.elegidos); setAlcance({ veTodo: !!a.ve_todo, disciplinas: a.disciplinas || [] }); };
  const guardarElegidos = async a => {
    if (await hacer(async () => {
      const e = (await elegirDocumentos(a.id, a.elegidos, marcados)) || (await cambiarAlcance(a.id, alcance));
      if (!e) await compartirLoElegido(marcados, alcance);
      return e;
    })) setAbierto(null);
  };

  async function copiar(a) {
    const enlace = enlaceDelExterno(a);
    try { await navigator.clipboard.writeText(enlace); setCopiado(a.id); setTimeout(() => setCopiado(null), 2500); }
    catch { window.prompt("Copiá el enlace:", enlace); }
  }

  // Desactivar no pregunta: se vuelve a activar con un toque y el enlace es el mismo.
  const activar = (a, activo) => hacer(() => activarAcceso(a.id, activo));
  // Borrar sí pregunta: el enlace deja de existir y no se recupera.
  const borrar = async a => {
    if (!window.confirm(`¿Borrar a ${a.nombre}? Su enlace deja de existir y no se puede recuperar. Lo que comentó y lo que subió queda en los documentos. Si solo querés que no entre por ahora, usá «Desactivar».`)) return;
    if (await hacer(() => borrarAcceso(a.id))) setAbierto(null);
  };

  const opcion = (activo, dice, alTocar) => (
    <button type="button" aria-pressed={activo} onClick={alTocar}
      style={{ flex: 1, border: `1px solid ${activo ? colors.brand : colors.border}`, background: activo ? colors.brandSoft : "#fff", color: activo ? colors.brand : colors.inkSoft,
        borderRadius: 8, padding: "7px 8px", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: colors.font }}>{dice}</button>
  );

  // Qué ve: todo el proyecto, o lo que se le elija (documentos sueltos y disciplinas enteras).
  const elegir = (lista, poner, alc, ponerAlc) => (
    <>
    <div style={{ display: "flex", gap: 6, marginBottom: 7 }}>
      {opcion(alc.veTodo, "Todo el proyecto", () => ponerAlc({ ...alc, veTodo: true }))}
      {opcion(!alc.veTodo, "Solo lo que elija", () => ponerAlc({ ...alc, veTodo: false }))}
    </div>
    {alc.veTodo && (
      <div className="ve-todo" style={{ fontSize: 12, color: colors.inkSoft, background: "#fff", border: `1px solid ${colors.border}`, borderRadius: 8, padding: "9px 11px", lineHeight: 1.55 }}>
        Ve todos los documentos del proyecto, también los que se suban después. Cada uno le aparece cuando tiene una revisión liberada.
        Los restringidos a ciertos cargos no entran: si querés que vea alguno, pasá a «Solo lo que elija» y tildalo.
      </div>
    )}
    {!alc.veTodo && (
    <div className="elegir-documentos" style={{ border: `1px solid ${colors.border}`, borderRadius: 8, maxHeight: 300, overflow: "auto", background: "#fff" }}>
      {!documentos.length && <div style={{ padding: 10, fontSize: 12, color: colors.muted }}>Este proyecto todavía no tiene documentos.</div>}
      {!!documentos.length && (
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "7px 10px", borderBottom: `1px solid ${colors.neutralSoft}`, position: "sticky", top: 0, background: "#fff", zIndex: 1 }}>
          <span style={{ fontSize: 11.5, color: colors.inkSoft, flex: 1 }}>{lista.length} de {documentos.length} elegidos</span>
          <button type="button" style={enlace} disabled={!lista.length && !alc.disciplinas.length} onClick={() => { poner([]); ponerAlc({ ...alc, disciplinas: [] }); }}>Ninguno</button>
        </div>
      )}
      {grupos.map(g => {
        const entera = !!g.disciplina && alc.disciplinas.includes(g.disciplina.id);
        return (
        <div key={g.disciplina?.id || "sin"}>
          <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.5, padding: "6px 10px 2px", background: colors.bg, display: "flex", alignItems: "center" }}>
            <span style={{ flex: 1 }}>{g.disciplina ? `${g.disciplina.codigo} · ${g.disciplina.nombre.toUpperCase()}` : "SIN DISCIPLINA"}</span>
            {g.disciplina && (
              <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 10.5, fontWeight: 600, letterSpacing: 0, color: entera ? colors.brand : colors.inkSoft, cursor: "pointer" }}>
                <input type="checkbox" aria-label={`Toda ${g.disciplina.codigo}`} checked={entera}
                  onChange={e => ponerAlc({ ...alc, disciplinas: e.target.checked ? [...alc.disciplinas, g.disciplina.id] : alc.disciplinas.filter(x => x !== g.disciplina.id) })} />
                Toda, también lo nuevo
              </label>
            )}
          </div>
          {g.documentos.map(d => {
            const sale = (d.revisiones || []).some(yaSalio);
            const sinArchivo = !d.vigente;
            const restringido = !!cargosLimpios(d.cargos).length;
            // Por la disciplina entera entra solo, salvo que esté restringido: ese hay que tildarlo.
            const porEntera = entera && !restringido;
            const tildado = lista.includes(d.id) || porEntera;
            return (
              <label key={d.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 10px", fontSize: 12.5, color: colors.ink, cursor: "pointer" }}>
                <input type="checkbox" aria-label={`Ve ${d.codigo}`} checked={tildado} disabled={porEntera && !lista.includes(d.id)} onChange={e => poner(e.target.checked ? [...lista, d.id] : lista.filter(x => x !== d.id))} />
                <b style={{ color: colors.brand, fontSize: 11.5 }}>{d.codigo}</b>
                <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.titulo}</span>
                {restringido && !lista.includes(d.id) && <span style={{ fontSize: 10.5, color: colors.warning, whiteSpace: "nowrap" }}>restringido: solo si lo tildás</span>}
                {!sale && !sinArchivo && tildado && <span style={{ fontSize: 10.5, color: colors.brand, whiteSpace: "nowrap" }}>se libera al guardar</span>}
              </label>
            );
          })}
        </div>
        );
      })}
    </div>
    )}
    </>
  );

  return (
    <div className="accesos-externos" style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 14, marginBottom: 14, fontFamily: colors.font }}>
      <div style={{ display: "flex", alignItems: "center", marginBottom: 4 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: colors.ink, flex: 1 }}>Externos · {lead.nombre}</div>
        <Button variant="secondary" size="sm" onClick={onCerrar}>Cerrar</Button>
      </div>
      <div style={{ fontSize: 11.5, color: colors.muted, marginBottom: 11, lineHeight: 1.5 }}>
        Cada externo entra con su enlace, sin cuenta: ve lo que le elijas, lo descarga y lo comenta.
      </div>

      {cargando && <div style={{ fontSize: 12, color: colors.muted, padding: "8px 0" }}>Cargando…</div>}

      {accesos.map(a => {
        const estado = estadoDelAcceso(a, hoy);
        return (
          <div key={a.id} className="fila-acceso" style={{ border: `1px solid ${colors.border}`, borderRadius: 8, padding: "9px 11px", marginBottom: 7, opacity: estado.vale ? 1 : 0.6 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div style={{ flex: 1, minWidth: 180 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: colors.ink }}>{a.nombre}{a.empresa ? <span style={{ fontWeight: 400, color: colors.inkSoft }}> · {a.empresa}</span> : null}</div>
                <div style={{ fontSize: 11, color: colors.muted, marginTop: 1 }}>
                  {alcanceDice(a, disciplinas)}
                  {a.ultima_apertura_at ? ` · lo abrió por última vez el ${fechaHora(a.ultima_apertura_at)}` : " · todavía no lo abrió"}
                  {a.descargas ? ` · ${a.descargas} ${a.descargas === 1 ? "descarga" : "descargas"}` : ""}
                  {a.puede_subir ? " · puede subir archivos" : ""}
                </div>
              </div>
              <Badge color={TONO[estado.tono]}>{estado.dice}</Badge>
              {estado.vale && <Button variant="outline" size="sm" onClick={() => copiar(a)}>{copiado === a.id ? <><Check size={12} /> Copiado</> : <><Copy size={12} /> Copiar el enlace</>}</Button>}
              {a.cortado_at && <Button variant="outline" size="sm" disabled={ocupado} onClick={() => activar(a, true)}><Power size={12} /> Activar</Button>}
              <Button variant="outline" size="sm" onClick={() => (abierto === a.id ? setAbierto(null) : abrir(a))}>{abierto === a.id ? "Cerrar" : "Editar"}</Button>
            </div>
            {abierto === a.id && (
              <div style={{ marginTop: 9 }}>
                {elegir(marcados, setMarcados, alcance, setAlcance)}
                <div style={{ display: "flex", gap: 8, alignItems: "flex-end", marginTop: 8, flexWrap: "wrap" }}>
                  <Button variant="primary" size="sm" disabled={ocupado} onClick={() => guardarElegidos(a)}>Guardar</Button>
                  <label style={{ fontSize: 11, color: colors.inkSoft }}>Vale hasta
                    <input aria-label={`Vencimiento de ${a.nombre}`} type="date" defaultValue={a.vence_el || ""} disabled={ocupado}
                      onChange={e => hacer(() => cambiarVencimiento(a.id, e.target.value))} style={{ ...inputStyle, width: 150, display: "block", marginTop: 3, padding: "5px 8px" }} />
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12, color: colors.ink, cursor: "pointer", paddingBottom: 6 }}>
                    <input type="checkbox" aria-label={`${a.nombre} puede subir`} checked={!!a.puede_subir} disabled={ocupado} onChange={e => hacer(() => cambiarPuedeSubir(a.id, e.target.checked))} />
                    Puede subir archivos
                  </label>
                  <span style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
                    {a.cortado_at
                      ? <Button variant="secondary" size="sm" disabled={ocupado} onClick={() => activar(a, true)}><Power size={12} /> Activar</Button>
                      : <Button variant="secondary" size="sm" disabled={ocupado} onClick={() => activar(a, false)}><Ban size={12} /> Desactivar</Button>}
                    <Button variant="secondary" size="sm" disabled={ocupado} onClick={() => borrar(a)}><Trash2 size={12} /> Borrar</Button>
                  </span>
                </div>
              </div>
            )}
          </div>
        );
      })}

      {!cargando && !accesos.length && !nuevo && <div style={{ fontSize: 12, color: colors.muted, padding: "4px 0 10px" }}>Ningún externo tiene acceso a este proyecto.</div>}

      {nuevo ? (
        <div className="acceso-nuevo" style={{ background: colors.bg, borderRadius: 8, padding: 11, marginTop: 6 }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
            <label style={{ flex: 1, minWidth: 160 }}><span style={etiqueta}>Nombre</span>
              <input aria-label="Nombre del externo" value={nuevo.nombre} placeholder="Ing. Pérez" onChange={e => setNuevo(v => ({ ...v, nombre: e.target.value }))} style={inputStyle} /></label>
            <label style={{ flex: 1, minWidth: 160 }}><span style={etiqueta}>Empresa (opcional)</span>
              <input aria-label="Empresa del externo" value={nuevo.empresa} placeholder="Estructuras S.A." onChange={e => setNuevo(v => ({ ...v, empresa: e.target.value }))} style={inputStyle} /></label>
            <label style={{ flex: 1, minWidth: 180 }}><span style={etiqueta}>Correo (opcional)</span>
              <input aria-label="Correo del externo" type="email" value={nuevo.email} placeholder="para avisarle de un envío" onChange={e => setNuevo(v => ({ ...v, email: e.target.value }))} style={inputStyle} /></label>
            <label style={{ width: 160 }}><span style={etiqueta}>Vale hasta</span>
              <input aria-label="Vencimiento" type="date" value={nuevo.venceEl} onChange={e => setNuevo(v => ({ ...v, venceEl: e.target.value }))} style={inputStyle} /></label>
          </div>
          <span style={etiqueta}>¿Qué ve?</span>
          {elegir(nuevo.documentoIds, ids => setNuevo(v => ({ ...v, documentoIds: ids })), nuevo, alc => setNuevo(v => ({ ...v, veTodo: alc.veTodo, disciplinas: alc.disciplinas })))}
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: colors.ink, cursor: "pointer", marginTop: 9 }}>
            <input type="checkbox" aria-label="Puede subir archivos" checked={!!nuevo.puedeSubir} onChange={e => setNuevo(v => ({ ...v, puedeSubir: e.target.checked }))} />
            Puede subir archivos (llegan a Recibidos; no reemplazan nada hasta que alguien los acepte)
          </label>
          <div style={{ display: "flex", gap: 6, marginTop: 9 }}>
            <Button variant="primary" size="md" disabled={ocupado || !nuevo.nombre.trim()} onClick={crear}>{ocupado ? "Creando…" : "Crear el enlace"}</Button>
            <Button variant="secondary" size="md" disabled={ocupado} onClick={() => setNuevo(null)}>Cancelar</Button>
          </div>
        </div>
      ) : (
        <Button variant="outline" size="md" onClick={() => { setAviso(""); setNuevo({ nombre: "", empresa: "", email: "", venceEl: fechaEn(30), documentoIds: [], puedeSubir: false, veTodo: false, disciplinas: [] }); }}><Plus size={13} /> Darle acceso a un externo</Button>
      )}

      {aviso && <div role="alert" style={{ fontSize: 11.5, color: colors.warning, marginTop: 9, lineHeight: 1.5 }}>{aviso}</div>}
    </div>
  );
}
