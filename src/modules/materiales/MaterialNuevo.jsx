import { useState, useEffect, useRef, lazy, Suspense } from "react";
import { Send, Plus } from "lucide-react";
import { loadFromStorage, saveToStorage } from "../../lib/storage";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import { estadoDelAcceso, siglaDe, siglaLimpia } from "../documentos/reglas";
import { guardarSigla } from "../documentos/datos";
import { BORRADOR_VACIO, claveDelBorrador, claveDeLaPresentacion, borradorLimpio, hayBorrador, hayPresentacion, aQuienDe, porQueNoSeAnota, porQueNoSePresenta, avisosAlPresentar, correoDelAviso, paraPresentar,
  fechaPropuesta, hoyEn, cantidadDice } from "./reglas";
import { cargarParaMateriales, nuevoMaterial, presentar, adjuntarVarios, avisarElMaterial } from "./datos";
import { etiqueta, enlace, alCostado } from "./partes";
import Presentacion from "./Presentacion";

// El presupuesto al costado, el mismo de Órdenes de compra: se carga al abrirlo.
const Presupuesto = lazy(() => import("../controlObra/PanelPresupuesto"));

// UN MATERIAL NUEVO.
//
// CON EL NOMBRE SOLO YA SE PUEDE ANOTAR: queda «por presentar». Sirve para
// armar al empezar la obra la lista de lo que habrá que aprobar, y completar
// cada uno cuando llega su ficha. Si ya se tiene lo que se presenta —la marca,
// la ficha, la muestra—, se presenta acá mismo y queda «en revisión».
//
// SE GUARDA SOLO MIENTRAS SE ESCRIBE (Hernán: lo que se escribe no se pierde
// por cerrar). Lo escrito queda en este aparato hasta que se envía; cerrar el
// formulario no lo borra. Los archivos elegidos no: se suben al presentar.
// Si el material se anota y no se puede presentar, lo que se iba a presentar
// pasa a su ficha —queda en este aparato—: no hay que escribirlo de nuevo.
//
// LOS RUBROS SE ELIGEN EN EL PRESUPUESTO, AL COSTADO, y no en una lista
// desplegable (Hernán, 12/12/2026). Pueden ser varios, o ninguno: un proyecto
// sin presupuesto cargado no tiene de dónde elegir. Va sin precios; debajo de
// cada rubro va su cantidad del presupuesto, que es la referencia.

/** Lo que hay al abrir: lo que quedó escrito en el aparato, acomodado al proyecto en que se está. */
function alAbrir(usuarioId, pedida, proyectos, hoy) {
  const guardado = loadFromStorage(claveDelBorrador(usuarioId), null);
  const b = { ...BORRADOR_VACIO, ...borradorLimpio(guardado) };
  const recuperado = hayBorrador(b);
  const unico = proyectos.length === 1 ? String(proyectos[0].id) : "";
  if (pedida?.leadId && (pedida.fijo || !b.leadId)) b.leadId = String(pedida.leadId);
  if (!b.leadId) b.leadId = unico;
  // La fecha propuesta se calcula hoy: la de un borrador de la semana pasada ya no sirve.
  if (!b.fechaTocada) b.fecha = fechaPropuesta(hoy);
  return { b, recuperado };
}

export default function MaterialNuevo({ proyectos = [], pedida = null, usuarios = [], quien, onCancelar, onLista }) {
  const hoy = hoyEn();
  const [inicio] = useState(() => alAbrir(quien.id, pedida, proyectos, hoy));
  const [b, setB] = useState(inicio.b);
  const [recuperado, setRecuperado] = useState(inicio.recuperado);
  const [datos, setDatos] = useState(null);
  const [sigla, setSigla] = useState("");
  const [archivos, setArchivos] = useState([]);
  const [costado, setCostado] = useState(false);
  const [buscaRubro, setBuscaRubro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");
  const enviado = useRef(false);

  const poner = cambio => setB(x => ({ ...x, ...cambio }));

  // Lo escrito queda en el aparato en cada cambio.
  useEffect(() => {
    if (enviado.current) return;
    const clave = claveDelBorrador(quien.id);
    if (hayBorrador(b)) saveToStorage(clave, b);
    else try { localStorage.removeItem(clave); } catch { /* sin lugar donde guardar: se sigue igual */ }
  }, [b, quien.id]);

  // Lo del proyecto elegido: sus rubros, sus externos, su sigla y los proveedores.
  const leadId = b.leadId;
  useEffect(() => {
    let sigue = true;
    setDatos(null); setCostado(false);
    const elegido = proyectos.find(p => String(p.id) === String(leadId));
    if (!elegido) return undefined;
    cargarParaMateriales(elegido).then(d => {
      if (!sigue) return;
      setDatos(d);
      setSigla(d.sigla || siglaDe(elegido.nombre));
      if (d.error) setAviso(d.error);
      // Lo elegido antes que no es de este proyecto se suelta.
      setB(x => ({
        ...x,
        // Si el presupuesto no se pudo leer, los rubros elegidos se dejan: no hay contra qué mirarlos, y la base los comprueba al guardar.
        rubros: d.sinPresupuesto ? x.rubros : x.rubros.filter(id => d.rubros.some(r => String(r.id) === String(id))),
        para: x.para.startsWith("x:") && !d.accesos.some(a => `x:${a.id}` === x.para) ? "" : x.para,
      }));
    });
    return () => { sigue = false; };
  }, [leadId]);

  const lead = proyectos.find(p => String(p.id) === String(leadId)) || null;
  // Adentro de un proyecto no se elige otro.
  const fijo = !!pedida?.fijo && !!lead;
  const rubros = datos?.rubros || [];
  const externos = (datos?.accesos || []).filter(a => estadoDelAcceso(a, hoy).vale);
  const opciones = { usuarios, accesos: externos };
  const aQuien = aQuienDe(b, opciones);
  const elegidos = b.rubros.map(id => rubros.find(r => String(r.id) === String(id))).filter(Boolean);
  const faltaSigla = !!datos && !datos.sigla;
  const faltaAnotar = porQueNoSeAnota(b) || (faltaSigla && siglaLimpia(sigla).length < 2 ? "Falta la sigla del proyecto (dos letras o más)." : "");
  const faltaPresentar = faltaAnotar || porQueNoSePresenta(b, opciones);
  const avisos = hayPresentacion(b) ? avisosAlPresentar(b, { archivos: archivos.length, hoy }) : [];
  const correo = correoDelAviso(aQuien, quien.id);
  const marcas = Object.fromEntries(b.rubros.map(id => [id, { texto: "elegido" }]));
  const debajo = Object.fromEntries(rubros.filter(r => Number(r.cantidad) > 0).map(r => [r.id, { texto: `${cantidadDice(r.cantidad, r.unidad)} en el presupuesto` }]));

  const tocarRubro = r => poner({ rubros: b.rubros.includes(String(r.id)) ? b.rubros.filter(id => id !== String(r.id)) : [...b.rubros, String(r.id)] });

  function descartar() {
    if (!window.confirm("¿Descartar lo escrito? No se puede recuperar.")) return;
    setB({ ...BORRADOR_VACIO, leadId: b.leadId, fecha: fechaPropuesta(hoy) });
    setArchivos([]); setRecuperado(false); setAviso("");
  }

  /**
   * Anota el material y, con `ahora`, lo presenta. Si se anotó y no se pudo
   * presentar, queda «por presentar» y se dice; lo que se iba a presentar no se
   * pierde: pasa a ser lo que su ficha propone al tocar «Presentar».
   */
  async function guardar(ahora) {
    if (ocupado || (ahora ? faltaPresentar : faltaAnotar)) return;
    setOcupado(true); setAviso("");
    let material = null;
    let nota = "";
    try {
      if (faltaSigla) {
        const e = await guardarSigla(lead.id, sigla);
        if (e) { setAviso(e); return; }
      }
      const r = await nuevoMaterial({ leadId: lead.id, nombre: b.nombre, rubros: b.rubros, conCliente: b.conCliente, quien });
      if (r.error) { setAviso(r.error); return; }
      // Ya está anotado: lo escrito deja de ser un borrador.
      enviado.current = true;
      try { localStorage.removeItem(claveDelBorrador(quien.id)); } catch { /* nada que borrar */ }
      material = r.material;
      if (ahora) {
        let p;
        try { p = await presentar(material, paraPresentar(b, aQuien), quien); } catch { p = { error: "se cortó a mitad de camino" }; }
        if (p.error) {
          // Lo que se iba a presentar pasa a la ficha del material: ahí se retoma, sin escribirlo de nuevo.
          saveToStorage(claveDeLaPresentacion(material.id, quien.id), b);
          nota = ` Quedó «por presentar»: no se pudo presentar (${p.error}). Lo que escribiste quedó guardado en este aparato: abrí su ficha y tocá «Presentar».${archivos.length ? " Los archivos hay que elegirlos de nuevo ahí." : ""}`;
        } else {
          material = { ...material, estado: "en_revision", presentacion_id: p.presentacion.id, presentacion_numero: p.presentacion.numero };
          if (archivos.length) {
            const s = await adjuntarVarios(material, archivos, { quien });
            if (s.fallas.length) nota += ` ${s.fallas.join(" ")} Se puede volver a subir desde su ficha.`;
          }
          if (b.avisar && correo) {
            const a = await avisarElMaterial(material.id);
            // En PRUEBAS no sale ningún correo: se dice, para que nadie se quede esperándolo.
            if (!a.ok) nota += ` El correo de aviso no salió${a.motivo ? `: ${a.motivo}` : "."}`; else if (a.motivo) nota += ` ${a.motivo}`;
          }
        }
      }
    } catch {
      // Si ya quedó anotado, no se lo anota dos veces: se sale a la lista y se dice qué mirar.
      if (!material) { setAviso("Algo falló a mitad de camino. Probá de nuevo."); return; }
      nota += " Algo falló a mitad de camino: abrí su ficha y mirá cómo quedó.";
    } finally { setOcupado(false); }
    onLista?.(material, nota);
  }

  return (
    <div style={{ display: "flex", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
      <div className="material-nuevo" style={{ flex: "1 1 420px", minWidth: 0, background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 14, fontFamily: colors.font }}>
        <div style={{ display: "flex", alignItems: "center", marginBottom: 3 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: colors.ink, flex: 1 }}>Material nuevo</div>
          <Button variant="secondary" size="sm" disabled={ocupado} onClick={onCancelar}>Cerrar</Button>
        </div>
        <div style={{ fontSize: 11.5, color: colors.muted, marginBottom: 11, lineHeight: 1.5 }}>
          Lo que escribís queda guardado en este aparato hasta que lo anotes: cerrar no lo borra.
          {recuperado && <> <b style={{ color: colors.inkSoft }}>Recuperé lo que habías escrito.</b></>}
          {hayBorrador(b) && <> <button type="button" style={enlace} onClick={descartar}>Descartar lo escrito</button></>}
        </div>

        {(!fijo || faltaSigla) && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 9 }}>
            {!fijo && (
              <label style={{ flex: "1 1 240px", minWidth: 0 }}><span style={etiqueta}>Proyecto</span>
                {/* Con otro proyecto se suelta lo que era de aquel: los rubros y el externo. */}
                <select aria-label="Proyecto del material" value={b.leadId}
                  onChange={e => poner({ leadId: e.target.value, rubros: [], para: b.para.startsWith("x:") ? "" : b.para })} style={inputStyle}>
                  <option value="">Elegí…</option>
                  {proyectos.map(l => <option key={l.id} value={l.id}>{l.nombre}</option>)}
                </select></label>
            )}
            {/* La sigla se pide una sola vez por proyecto: con ella se numera (RBG-MAT-001). */}
            {faltaSigla && (
              <label style={{ width: 150 }}><span style={etiqueta}>Sigla del proyecto</span>
                <input aria-label="Sigla del proyecto" value={sigla} onChange={e => setSigla(siglaLimpia(e.target.value))} style={inputStyle} /></label>
            )}
          </div>
        )}
        {faltaSigla && <div style={{ fontSize: 11, color: colors.muted, margin: "-4px 0 9px", lineHeight: 1.5 }}>Con la sigla se numera: {siglaLimpia(sigla) || "…"}-MAT-001. Se pide una sola vez por proyecto y sirve también para sus documentos.</div>}

        <label style={{ display: "block", marginBottom: 9 }}><span style={etiqueta}>¿Qué material es?</span>
          <input aria-label="Nombre del material" value={b.nombre} maxLength={200} onChange={e => poner({ nombre: e.target.value })} placeholder="Un nombre corto: «Porcelanato 60×60 gris mate»" style={inputStyle} /></label>

        <span style={etiqueta}>¿De qué rubro es? <span style={{ fontWeight: 400, color: colors.muted }}>(uno o varios; puede quedar sin rubro)</span></span>
        <div className="rubros-del-material" style={{ border: `1px solid ${colors.border}`, borderRadius: 8, marginBottom: 9, background: colors.bg, padding: "8px 10px" }}>
          {elegidos.map(r => (
            <div key={r.id} className="rubro-elegido" style={{ display: "flex", alignItems: "baseline", gap: 8, fontSize: 12.5, color: colors.ink, lineHeight: 1.5 }}>
              <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}><b style={{ color: colors.brand }}>{r.numero}</b> · {r.descripcion}</span>
              <button type="button" style={{ ...enlace, color: colors.muted }} aria-label={`Quitar el rubro ${r.numero}`} onClick={() => tocarRubro(r)}>quitar</button>
            </div>
          ))}
          {!lead ? <span style={{ fontSize: 12, color: colors.muted }}>Elegí primero el proyecto.</span>
            : !datos ? <span style={{ fontSize: 12, color: colors.muted }}>Cargando…</span>
            : datos.sinPresupuesto ? <span role="status" style={{ fontSize: 12, color: colors.warning }}>No se pudo leer el presupuesto de este proyecto. El material se puede anotar igual{b.rubros.length ? `, con ${b.rubros.length === 1 ? "el rubro que habías elegido" : `los ${b.rubros.length} rubros que habías elegido`}` : ": el rubro se le pone después, desde su ficha"}.</span>
            : !rubros.length ? <span style={{ fontSize: 12, color: colors.muted }}>Este proyecto todavía no tiene presupuesto de obra: el material se anota sin rubro.</span>
            : <button type="button" style={{ ...enlace, marginTop: elegidos.length ? 5 : 0 }} onClick={() => setCostado(c => !c)}>{costado ? "Cerrar el presupuesto" : elegidos.length ? "Elegir otro rubro en el presupuesto" : "Elegir en el presupuesto"}</button>}
        </div>

        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: colors.ink, marginBottom: 3, cursor: "pointer" }}>
          <input type="checkbox" aria-label="También lo aprueba el cliente" checked={b.conCliente} onChange={e => poner({ conCliente: e.target.checked })} />
          También lo aprueba el cliente
        </label>
        <div style={{ fontSize: 11, color: colors.muted, marginBottom: 12, lineHeight: 1.5 }}>Al cliente se le pide después de la aprobación de quien lo revisa, con el pedido de aprobación de siempre.</div>

        <div style={{ borderTop: `1px solid ${colors.border}`, paddingTop: 11, marginBottom: 3 }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: colors.ink }}>Lo que se presenta</div>
          <div style={{ fontSize: 11.5, color: colors.muted, lineHeight: 1.5, marginBottom: 9 }}>Si todavía no tenés la ficha o la muestra, dejá esta parte vacía y tocá «Anotar sin presentar»: queda «por presentar» y se completa después.</div>
        </div>
        <Presentacion b={b} poner={poner} equipo={usuarios} externos={externos} proveedores={datos?.proveedores || []} hoy={hoy}
          archivos={archivos} ocupado={ocupado} correo={correo} aQuienNombre={aQuien.nombre}
          onSumarArchivos={(buenos, rechazos) => { if (buenos.length) setArchivos(a => [...a, ...buenos]); setAviso(rechazos.join(" ")); }}
          onQuitarArchivo={i => setArchivos(a => a.filter((_, j) => j !== i))} />

        {avisos.map(a => <div key={a} role="note" style={{ fontSize: 11.5, color: colors.warning, background: colors.warningSoft, borderRadius: 7, padding: "6px 9px", marginBottom: 7, lineHeight: 1.5 }}>{a}</div>)}
        {aviso && <div role="alert" style={{ fontSize: 11.5, color: colors.danger, marginBottom: 8, lineHeight: 1.5 }}>{aviso}</div>}
        {faltaAnotar && hayBorrador(b) && <div role="status" style={{ fontSize: 11.5, color: colors.warning, marginBottom: 8 }}>{faltaAnotar}</div>}
        {!faltaAnotar && faltaPresentar && hayPresentacion(b) && <div role="status" style={{ fontSize: 11.5, color: colors.warning, marginBottom: 8 }}>Para presentarlo: {faltaPresentar.charAt(0).toLowerCase() + faltaPresentar.slice(1)}</div>}

        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          <Button variant="primary" size="md" disabled={ocupado || !!faltaPresentar} onClick={() => guardar(true)}><Send size={13} /> {ocupado ? "Guardando…" : "Presentar"}</Button>
          <Button variant="outline" size="md" disabled={ocupado || !!faltaAnotar} onClick={() => guardar(false)}><Plus size={13} /> Anotar sin presentar</Button>
          <span style={{ fontSize: 11, color: colors.muted, lineHeight: 1.4, flex: "1 1 200px" }}>Lo presentado no se corrige: si cambia algo, se presenta de nuevo y lo anterior queda a la vista.</span>
        </div>
      </div>

      {costado && (
        <div className="presupuesto-al-costado" style={alCostado}>
          <Suspense fallback={<div style={{ fontSize: 12, color: colors.muted, padding: 12 }}>Cargando el presupuesto…</div>}>
            <Presupuesto rubros={rubros} busca={buscaRubro} onBusca={setBuscaRubro} sinPrecios marcas={marcas} debajo={debajo}
              eligiendo={{ texto: "Tocá los rubros de este material. Se pueden elegir varios; tocar uno elegido lo quita." }}
              onElegir={tocarRubro} onCerrar={() => setCostado(false)} />
          </Suspense>
        </div>
      )}
    </div>
  );
}
