import { useState, useEffect, useCallback, useMemo } from "react";
import { Send, Copy, Check, MessageCircle, Link2 } from "lucide-react";
import { colors } from "../../../theme/colors";
import Button from "../../../components/ui/Button";
import { inputStyle } from "../../../components/ui/Input";
import { hoyLocal } from "../planos/marcas";
import { aQuienesMandar, porQueNoPorCorreo, vaMarcado, cuantoLeFalta, enlaceDe, mensajeConElEnlace, esCorreo, diaConBarras } from "./responsablesDeEntrega";
import { cargarParaMandar, darleUnEnlace, ponerSuCorreo, extenderSuEnlace, esEsteExterno, mandarLaLista, hastaCuando, DIAS_DEL_ENLACE } from "./datosDeResponsables";

// MANDARLE LA LISTA DE ENTREGA (EL PUNCH LIST) A SUS RESPONSABLES.
//
// Hernán, 16/12/2026: «El punch list llega a todos los responsables mediante un
// link, así todos tienen la misma info hecha en el recorrido?». Eligió la «A»:
// cada uno ve la lista ENTERA, con lo suyo arriba.
//
// Acá se ve a quién le toca algo y por dónde le llega:
//  · a alguien del EQUIPO, un correo con sus puntos y la puerta de FOREMAN;
//  · a un EXTERNO del proyecto, un correo con SU enlace —el mismo de sus
//    documentos—, o el enlace copiado para mandárselo por WhatsApp;
//  · al que está ESCRITO A MANO y no es ningún externo, primero hay que darle
//    un enlace: con eso sus puntos ya quedan a su cargo.
//
// A quién se le manda de verdad lo vuelve a comprobar el servidor. En la base
// de pruebas no sale ningún correo: lo dice, y el enlace se puede copiar igual.
//
// Nada se pregunta con la ventana del navegador, y cada aviso sale al lado de
// la persona que se estaba tocando: la lista puede ser larga.

const chico = { fontSize: 11.5, color: colors.muted, lineHeight: 1.5 };
const rotulo = { fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.4 };
const enlaceBoton = { background: "none", border: "none", padding: 0, color: colors.brand, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: colors.font, display: "inline-flex", alignItems: "center", gap: 4, textDecoration: "none" };
const campo = { ...inputStyle, padding: "6px 9px", fontSize: 12.5 };
const renglon = { padding: "8px 0", borderTop: `1px solid ${colors.neutralSoft}` };
// Lo que va debajo del nombre, alineado con él (pasando la casilla).
const SANGRIA = 24;
// A cuántos se les manda por pedido (el servidor acepta hasta 40).
const DE_A_CUANTOS = 20;
const fechaHora = f => (f ? new Date(f).toLocaleString("es-EC", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
const clave = fila => (fila.tipo === "suelto" ? `suelto:${fila.nombre}` : `${fila.tipo}:${fila.id}`);

/**
 * @param observaciones  las de la lista, todas; `responsables`, { [observacion_id]: [{ usuario_id, nombre }] }
 * @param users          los del equipo, como los tiene la app: [{ id, name, email }]
 * @param onCambio       vuelve a leer las observaciones (cambió quién está escrito en alguna)
 */
export default function MandarALosResponsables({ lead, recorrido, observaciones = [], responsables = {}, users = [], quien = null, onCambio, onCerrar }) {
  const [datos, setDatos] = useState(null);
  // A quién se le manda: lo que corresponde (vaMarcado), más lo que se tildó a mano, menos lo que se destildó.
  const [tildados, setTildados] = useState(() => new Set());
  const [destildados, setDestildados] = useState(() => new Set());
  const [resultados, setResultados] = useState({});
  const [enPruebas, setEnPruebas] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  // Los avisos, cada uno al lado de su persona; el de todos ("") va junto al botón de mandar.
  const [avisos, setAvisos] = useState({});
  const [copiado, setCopiado] = useState(null);
  const [aLaVista, setALaVista] = useState(null);   // el externo cuyo enlace no se pudo copiar solo: queda a la vista, para copiarlo a mano
  // Lo que se está escribiendo: el correo de un externo, o el enlace nuevo de uno escrito a mano.
  const [correos, setCorreos] = useState({});
  const [dando, setDando] = useState(null);         // { nombre, email, venceEl }
  const [eligiendo, setEligiendo] = useState(null); // el nombre escrito a mano al que se le busca su externo

  const avisar = (donde, texto) => setAvisos(v => ({ ...v, [donde]: texto }));
  const leadId = lead.id, recorridaId = recorrido.id;
  const cargar = useCallback(async () => {
    const d = await cargarParaMandar({ leadId, recorridaId });
    setDatos(d);
    if (d.error) setAvisos(v => ({ ...v, "": d.error }));
  }, [leadId, recorridaId]);
  useEffect(() => { cargar(); }, [cargar]);

  const quienes = useMemo(() => aQuienesMandar({
    observaciones, responsables, accesos: datos?.accesos || [], avisos: datos?.avisos || [], hoy: hoyLocal(),
    usuarios: users.map(u => ({ id: u.id, nombre: u.name, email: u.email, activo: true })),
  }), [observaciones, responsables, users, datos]);

  const conCorreo = [...quienes.equipo, ...quienes.externos];
  const estaTildado = f => !porQueNoPorCorreo(f) && !destildados.has(clave(f)) && (tildados.has(clave(f)) || vaMarcado(f));
  const aMandar = conCorreo.filter(estaTildado);
  const nadie = !conCorreo.length && !quienes.sueltos.length;

  const tildar = (f, si) => {
    const k = clave(f);
    setTildados(v => { const n = new Set(v); if (si) n.add(k); else n.delete(k); return n; });
    setDestildados(v => { const n = new Set(v); if (si) n.delete(k); else n.add(k); return n; });
  };

  // Lo que cambia algo en la base: de a una cosa, y después se vuelve a leer.
  async function hacer(donde, tarea, { tambienLasObservaciones = false } = {}) {
    if (ocupado) return false;
    setOcupado(true); avisar(donde, "");
    let error = null;
    try {
      error = await tarea();
      if (!error) { await cargar(); if (tambienLasObservaciones) await onCambio?.(); }
    } catch {
      error = "no hay conexión. Probá de nuevo.";
    }
    setOcupado(false);
    if (error) { avisar(donde, `No se pudo: ${error}`); return false; }
    return true;
  }

  async function mandar() {
    if (ocupado || !aMandar.length) return;
    setOcupado(true); avisar("", ""); setResultados({});
    const porPersona = {};
    let fallo = "", pruebas = false;
    // De a 20: los correos salen de a uno y con una pausa, y el servidor tiene un minuto por pedido.
    for (let i = 0; i < aMandar.length; i += DE_A_CUANTOS) {
      const tanda = aMandar.slice(i, i + DE_A_CUANTOS);
      const r = await mandarLaLista({ recorridaId, usuarios: tanda.filter(f => f.tipo === "equipo").map(f => f.id), accesos: tanda.filter(f => f.tipo === "externo").map(f => f.id) });
      if (r.error) { fallo = r.error; break; }
      (r.resultados || []).forEach(x => { porPersona[`${x.tipo}:${x.id}`] = x; });
      pruebas = pruebas || !!r.enPruebas;
    }
    setResultados(porPersona);
    setEnPruebas(pruebas);
    // A quien ya le salió no se le deja la casilla puesta, haya quedado anotado o no: un segundo toque no le manda otro.
    const salieron = Object.keys(porPersona).filter(k => porPersona[k].ok);
    setTildados(v => { const n = new Set(v); salieron.forEach(k => n.delete(k)); return n; });
    setDestildados(v => { const n = new Set(v); salieron.forEach(k => n.add(k)); return n; });
    // Aunque una tanda haya fallado, se vuelve a leer: lo que ya salió queda dicho.
    await cargar();
    setOcupado(false);
    if (fallo) avisar("", fallo);
  }

  async function copiar(f) {
    const enlace = enlaceDe(f.acceso, window.location.origin);
    try {
      await navigator.clipboard.writeText(enlace);
      setALaVista(null); setCopiado(f.id); setTimeout(() => setCopiado(null), 2500);
    } catch {
      // El navegador no dejó copiar solo: el enlace queda a la vista, para copiarlo a mano.
      setALaVista(f.id);
    }
  }

  async function crearElEnlace(f) {
    if (!dando || ocupado) return;
    if (dando.email.trim() && !esCorreo(dando.email)) { avisar(clave(f), "Ese correo no parece un correo. Corregilo o dejalo vacío."); return; }
    const hecho = await hacer(clave(f), async () => (await darleUnEnlace({ lead, nombre: dando.nombre, email: dando.email, venceEl: dando.venceEl, quien })).error || null);
    if (hecho) setDando(null);
  }

  async function guardarElCorreo(f) {
    const email = (correos[f.id] || "").trim();
    if (!esCorreo(email)) { avisar(clave(f), "Ese correo no parece un correo."); return; }
    if (await hacer(clave(f), () => ponerSuCorreo(f.id, email))) setCorreos(v => ({ ...v, [f.id]: "" }));
  }

  const avisoDe = donde => avisos[donde] && <div role="alert" style={{ fontSize: 11.5, color: colors.warning, marginTop: 5, lineHeight: 1.45 }}>{avisos[donde]}</div>;

  const loQuePaso = f => {
    const r = resultados[clave(f)];
    if (!r) return null;
    // «Enviado» va en verde solo si salió de verdad: en pruebas no salió nada.
    const color = !r.ok ? colors.warning : r.motivo ? colors.inkSoft : colors.success;
    return <div className="resultado-del-envio" role="status" style={{ fontSize: 11.5, fontWeight: 600, color, marginTop: 3 }}>{r.ok ? (r.motivo || "Enviado.") : (r.motivo || "No salió.")}</div>;
  };

  // Alguien a quien se le puede mandar por correo: del equipo o un externo.
  const unaFila = f => {
    const noSePuede = porQueNoPorCorreo(f);
    const externo = f.tipo === "externo";
    const enlace = externo && f.enlace.vale ? enlaceDe(f.acceso, window.location.origin) : "";
    const detalle = [
      f.email || "",
      enlace ? f.enlace.dice : "",
      enlace ? (f.abrioEl ? `lo abrió el ${fechaHora(f.abrioEl)}` : "todavía no lo abrió") : "",
      f.mandadoEl ? `se le mandó el ${fechaHora(f.mandadoEl)}` : "",
    ].filter(Boolean).join(" · ");
    return (
      <div key={clave(f)} className="fila-de-responsable" data-tipo={f.tipo} style={renglon}>
        <label style={{ display: "flex", gap: 8, alignItems: "flex-start", cursor: noSePuede ? "default" : "pointer" }}>
          <input type="checkbox" aria-label={`Mandarle a ${f.nombre}`} checked={estaTildado(f)} disabled={!!noSePuede || ocupado}
            onChange={e => tildar(f, e.target.checked)} style={{ marginTop: 3, width: 16, flexShrink: 0 }} />
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: colors.ink, overflowWrap: "anywhere" }}>{f.nombre}</span>
            {f.empresa && <span style={{ fontSize: 12.5, color: colors.inkSoft }}> · {f.empresa}</span>}
            <span style={{ fontSize: 10.5, color: colors.muted }}> · {externo ? "externo" : "equipo"}</span>
            {detalle && <span style={{ ...chico, display: "block", overflowWrap: "anywhere" }}>{detalle}</span>}
          </span>
          <span className="cuanto-le-falta" style={{ fontSize: 12, textAlign: "right", color: f.sinCerrar ? colors.inkSoft : colors.success }}>{cuantoLeFalta(f)}</span>
        </label>
        <div style={{ paddingLeft: SANGRIA }}>
          {noSePuede && <div style={{ fontSize: 11.5, color: colors.warning, marginTop: 2, lineHeight: 1.45 }}>{noSePuede}</div>}
          {enlace && (
            <div style={{ display: "flex", gap: "4px 14px", flexWrap: "wrap", marginTop: 5 }}>
              <button type="button" style={enlaceBoton} onClick={() => copiar(f)}>{copiado === f.id ? <><Check size={12} /> Copiado</> : <><Copy size={12} /> Copiar su enlace</>}</button>
              <a style={enlaceBoton} target="_blank" rel="noopener noreferrer"
                href={`https://wa.me/?text=${encodeURIComponent(mensajeConElEnlace({ nombre: f.nombre, proyecto: lead?.nombre, puntos: f.puntos, enlace }))}`}>
                <MessageCircle size={12} /> WhatsApp
              </a>
            </div>
          )}
          {enlace && aLaVista === f.id && (
            <div className="enlace-a-la-vista" style={{ marginTop: 6 }}>
              <div style={{ ...chico, fontSize: 11 }}>No se pudo copiar solo. Copialo de acá:</div>
              <input aria-label={`Enlace de ${f.nombre}`} readOnly value={enlace} onFocus={e => e.target.select()} style={{ ...campo, marginTop: 3, fontSize: 11.5 }} />
            </div>
          )}
          {externo && f.enlace.vencido && (
            <div style={{ marginTop: 5 }}><Button variant="outline" size="sm" disabled={ocupado} onClick={() => hacer(clave(f), () => extenderSuEnlace(f.id))}>Extender su enlace {DIAS_DEL_ENLACE} días</Button></div>
          )}
          {enlace && !esCorreo(f.email) && (
            <div style={{ display: "flex", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
              <input aria-label={`Correo de ${f.nombre}`} type="email" value={correos[f.id] || ""} placeholder="su correo" disabled={ocupado}
                onChange={e => setCorreos(v => ({ ...v, [f.id]: e.target.value }))} style={{ ...campo, flex: 1, minWidth: 170 }} />
              <Button variant="outline" size="sm" disabled={ocupado || !(correos[f.id] || "").trim()} onClick={() => guardarElCorreo(f)}>Guardar el correo</Button>
            </div>
          )}
          {avisoDe(clave(f))}
          {loQuePaso(f)}
        </div>
      </div>
    );
  };

  // Un contratista escrito a mano que no es ningún externo del proyecto.
  const unSuelto = f => {
    const dandole = dando?.nombre === f.nombre;
    const buscandole = eligiendo === f.nombre;
    return (
      <div key={clave(f)} className="fila-de-responsable" data-tipo="suelto" style={{ ...renglon, paddingLeft: SANGRIA }}>
        <div style={{ display: "flex", gap: 8, alignItems: "baseline" }}>
          <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 700, color: colors.ink, overflowWrap: "anywhere" }}>{f.nombre}</span>
          <span className="cuanto-le-falta" style={{ fontSize: 12, textAlign: "right", color: f.sinCerrar ? colors.inkSoft : colors.success }}>{cuantoLeFalta(f)}</span>
        </div>
        <div style={{ fontSize: 11.5, color: colors.warning, lineHeight: 1.45, marginTop: 1 }}>Está escrito a mano y todavía no tiene enlace: no tiene por dónde ver la lista.</div>
        {!dandole && !buscandole && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
            <Button variant="outline" size="sm" disabled={ocupado} onClick={() => { avisar(clave(f), ""); setEligiendo(null); setDando({ nombre: f.nombre, email: "", venceEl: hastaCuando() }); }}><Link2 size={12} /> Darle un enlace</Button>
            {quienes.libres.length > 0 && <Button variant="secondary" size="sm" disabled={ocupado} onClick={() => { avisar(clave(f), ""); setDando(null); setEligiendo(f.nombre); }}>Es un externo que ya está</Button>}
          </div>
        )}
        {dandole && (
          <div className="darle-un-enlace" style={{ background: colors.bg, borderRadius: 8, padding: 10, marginTop: 7 }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <label style={{ flex: 1, minWidth: 180, fontSize: 11, fontWeight: 600, color: colors.inkSoft }}>Su correo (opcional)
                <input aria-label={`Correo para ${f.nombre}`} type="email" value={dando.email} placeholder="para mandársela por correo" disabled={ocupado}
                  onChange={e => setDando(v => ({ ...v, email: e.target.value }))} style={{ ...campo, display: "block", marginTop: 3 }} />
              </label>
              <label style={{ width: 150, fontSize: 11, fontWeight: 600, color: colors.inkSoft }}>Vale hasta
                <input aria-label={`Vencimiento del enlace de ${f.nombre}`} type="date" value={dando.venceEl} disabled={ocupado}
                  onChange={e => setDando(v => ({ ...v, venceEl: e.target.value }))} style={{ ...campo, display: "block", marginTop: 3 }} />
              </label>
            </div>
            <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
              <Button variant="primary" size="sm" disabled={ocupado} onClick={() => crearElEnlace(f)}>{ocupado ? "Creando…" : "Crear su enlace"}</Button>
              <Button variant="secondary" size="sm" disabled={ocupado} onClick={() => setDando(null)}>Cancelar</Button>
            </div>
            <div style={{ ...chico, fontSize: 11, marginTop: 6 }}>Queda como un externo del proyecto, con el nombre «{f.nombre}». Por su enlace ve esta lista; documentos, solo los que se le elijan en Documentos → Externos.</div>
          </div>
        )}
        {buscandole && (
          <div className="es-un-externo" style={{ background: colors.bg, borderRadius: 8, padding: 10, marginTop: 7 }}>
            <div style={{ fontSize: 11.5, color: colors.inkSoft, marginBottom: 6, lineHeight: 1.45 }}>¿Cuál es? En {f.puntos === 1 ? "su punto" : `sus ${f.puntos} puntos`} va a quedar escrito su nombre.</div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {quienes.libres.map(a => (
                <Button key={a.id} variant="outline" size="sm" disabled={ocupado}
                  onClick={async () => { if (await hacer(clave(f), () => esEsteExterno(f.ids, a), { tambienLasObservaciones: true })) setEligiendo(null); }}>
                  {a.nombre}{a.empresa ? ` · ${a.empresa}` : ""}
                </Button>
              ))}
              <Button variant="secondary" size="sm" disabled={ocupado} onClick={() => setEligiendo(null)}>Cancelar</Button>
            </div>
          </div>
        )}
        {avisoDe(clave(f))}
      </div>
    );
  };

  return (
    <div className="mandar-a-los-responsables" role="region" aria-label="Mandar la lista a los responsables"
      style={{ marginTop: 11, border: `1px solid ${colors.border}`, borderRadius: 10, padding: "11px 12px", background: "#fff" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ ...rotulo, color: colors.brand, flex: 1 }}>MANDAR LA LISTA A LOS RESPONSABLES</span>
        <Button variant="secondary" size="sm" onClick={onCerrar}>Cerrar</Button>
      </div>
      <div style={{ ...chico, margin: "4px 0 6px" }}>
        Cada uno ve la lista entera, con lo suyo arriba. Los del equipo la ven en FOREMAN. Los externos, con su enlace y sin cuenta:
        ahí suben la foto de cómo quedó y marcan lo suyo como terminado; después el equipo le da el visto bueno.
      </div>

      {!datos && <div style={{ ...chico, padding: "8px 0" }}>Cargando…</div>}
      {datos && nadie && <div style={{ ...chico, padding: "8px 0", color: colors.inkSoft }}>Todavía no hay a quién mandársela: ningún punto tiene un responsable.</div>}

      {datos && (
        <>
          {quienes.equipo.map(unaFila)}
          {quienes.externos.map(unaFila)}
          {quienes.sueltos.map(unSuelto)}
          {quienes.sinNadie > 0 && (
            <div className="sin-responsable" style={{ ...chico, ...renglon, color: colors.warning, paddingLeft: SANGRIA }}>
              {quienes.sinNadie === 1 ? "1 punto no tiene responsable: no le llega a nadie." : `${quienes.sinNadie} puntos no tienen responsable: no le llegan a nadie.`}
            </div>
          )}

          {conCorreo.length > 0 && (
            <div style={{ display: "flex", gap: "6px 10px", alignItems: "center", flexWrap: "wrap", marginTop: 9 }}>
              <Button variant="primary" size="sm" disabled={ocupado || !aMandar.length} onClick={mandar}>
                <Send size={12} /> {ocupado ? "Un momento…" : aMandar.length ? `Mandar por correo a ${aMandar.length === 1 ? "1 persona" : `${aMandar.length} personas`}` : "Mandar por correo"}
              </Button>
              {!aMandar.length && !ocupado && <span style={chico}>Tildá a quién mandársela.</span>}
            </div>
          )}
          {enPruebas && (
            <div className="en-pruebas" style={{ fontSize: 11.5, color: colors.inkSoft, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: 8, padding: "7px 10px", marginTop: 8, lineHeight: 1.45 }}>
              Estás en la base de pruebas: no salió ningún correo. El enlace de cada externo sí se puede copiar y abrir.
            </div>
          )}
          {datos.sinAvisos && <div style={{ ...chico, marginTop: 8 }}>Falta correr la migración 517 del CDE: se puede mandar, pero no queda a la vista a quién ya se le mandó.</div>}
        </>
      )}

      {avisoDe("")}

      <div style={{ ...chico, fontSize: 10.5, marginTop: 9 }}>
        El enlace de un externo es personal y es el mismo de sus documentos; vale hasta su fecha ({diaConBarras(hastaCuando())} para uno nuevo) y se desactiva en Documentos → Externos.
        De los demás ve lo que también ve el cliente; lo que es solo para adentro no sale.
      </div>
    </div>
  );
}
