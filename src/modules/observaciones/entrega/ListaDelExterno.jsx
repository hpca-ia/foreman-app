import { useState, useEffect, useRef } from "react";
import { Camera, Check, Lock } from "lucide-react";
import { supabase } from "../../../lib/supabase";
import { colors } from "../../../theme/colors";
import { FOTO_ENTERA } from "./fotoEntera";
import { comprimirImagen } from "../../../lib/imagenes";
import { paraCuandoDice } from "./horario";
import { loQuePasoDice } from "./realizacion";
import { enOrdenDeNombre } from "./nombreDeLaLista";
import { enElSello } from "./estadosDelPunto";
import { estadoParaElExterno, cuantoFaltaDeLaLista, estaCompleta, loSuyoDice, enQueQuedo, devueltoDice, faltaLaFotoDice, diaCorto, diaLargo, nombreParaSubir } from "./responsablesDeEntrega";

// LA LISTA DE ENTREGA (EL PUNCH LIST), EN LA PÁGINA DE UN EXTERNO.
//
// Hernán, 16/12/2026: «El punch list llega a todos los responsables mediante un
// link, así todos tienen la misma info hecha en el recorrido?». Eligió la «A»:
// cada uno ve la lista ENTERA, con lo suyo arriba.
//
// Se abre con el mismo enlace de sus documentos (…/?docs=LLAVE), sin cuenta ni
// PIN. Todo lo que aparece acá lo entrega el servidor después de comprobar la
// llave (api/_entregaDelExterno.js), y es el servidor el que decide qué puntos
// son suyos: esta página no puede marcar el de otro aunque quisiera.
//
// En lo suyo sube la foto de cómo quedó y lo marca «terminado». «Ya lo arreglé»
// sin foto es una promesa; con foto es algo a lo que el equipo le da el visto bueno.
// Por eso primero va la foto, y el botón dice qué falta en vez de apagarse.
// Si el equipo le devolvió un punto, lo ve ahí mismo, con el motivo, y para
// volver a marcarlo hace falta una foto nueva.

const TONO = { danger: colors.danger, warning: colors.warning, brand: colors.brand, success: colors.success, muted: colors.muted };
const rotulo = { fontSize: 10.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.5 };
const boton = { background: "#fff", border: `1px solid ${colors.border}`, borderRadius: 8, padding: "8px 12px", fontSize: 13, fontWeight: 600, color: colors.ink, cursor: "pointer", fontFamily: colors.font, display: "inline-flex", alignItems: "center", gap: 6 };
const principal = { ...boton, background: colors.brand, color: "#fff", border: `1px solid ${colors.brand}` };

/** El sello del estado de un punto: el mismo, con el mismo color, que ve el equipo. */
const sello = estado => (
  <span className="estado-del-punto" title={estado.pista} style={{ fontSize: 9.5, fontWeight: 700, letterSpacing: 0.3, color: "#fff", background: estado.tinta, borderRadius: 10, padding: "2px 7px", whiteSpace: "pre", textAlign: "center" }}>{enElSello(estado.dice)}</span>
);
const chip = (dice, tono) => (
  <span style={{ fontSize: 9.5, fontWeight: 700, letterSpacing: 0.3, color: TONO[tono] || colors.inkSoft, border: `1px solid ${TONO[tono] || colors.border}`, borderRadius: 20, padding: "2px 7px", whiteSpace: "nowrap" }}>{dice.toUpperCase()}</span>
);

/** Las fotos de un momento —cómo estaba, cómo quedó—; cada una se abre grande en otra pestaña. */
function Fotos({ titulo, fotos = [], lado = 78, vacio = "" }) {
  if (!fotos.length && !vacio) return null;
  return (
    <div className="fotos-del-punto">
      <div style={{ ...rotulo, fontSize: 9.5, marginBottom: 4 }}>{titulo}</div>
      {fotos.length ? (
        <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
          {fotos.map(f => (
            <a key={f.id} href={f.url} target="_blank" rel="noreferrer" style={{ display: "block", lineHeight: 0 }}>
              <img src={f.url} alt={titulo.toLowerCase()} loading="lazy" style={{ width: lado, height: lado, ...FOTO_ENTERA, borderRadius: 7, border: `1px solid ${colors.border}` }} />
            </a>
          ))}
        </div>
      ) : <div style={{ fontSize: 11.5, color: colors.muted }}>{vacio}</div>}
    </div>
  );
}

/**
 * @param entregas  las listas, como las arma el servidor (api/_entregaDelExterno.js → listasQueVe)
 * @param pedir     (cuerpo) → lo que contesta el servidor, o { error }: ya lleva la llave del enlace
 */
export default function ListaDelExterno({ entregas = [], pedir }) {
  const [listas, setListas] = useState(entregas);
  useEffect(() => { setListas(entregas); }, [entregas]);
  // Qué se está haciendo y en cuál: { id, que: "foto" | "marcar" }.
  const [ocupado, setOcupado] = useState(null);
  const [avisos, setAvisos] = useState({});
  // El punto que está por marcar, con lo que quiera decir: { id, nota }.
  const [marcando, setMarcando] = useState(null);
  const archivoRef = useRef(null);
  const paraCual = useRef(null);

  const avisar = (punto, texto) => setAvisos(v => ({ ...v, [punto.id]: texto }));
  const enEste = (punto, que) => ocupado?.id === punto.id && ocupado.que === que;

  async function recargar() {
    const d = await pedir({ que: "entregas" });
    if (!d.error) setListas(d.entregas || []);
  }

  // La foto va directo al depósito con un permiso de un solo uso que da el
  // servidor; después se le avisa que terminó, y recién ahí queda en el punto.
  async function subirFoto(punto, archivo) {
    if (!archivo || ocupado) return;
    avisar(punto, ""); setOcupado({ id: punto.id, que: "foto" });
    try {
      const foto = await comprimirImagen(archivo);
      const permiso = await pedir({ que: "punto-foto-permiso", observacionId: punto.id, nombre: nombreParaSubir(foto.name, foto.type), tamano: foto.size });
      if (permiso.error) { avisar(punto, permiso.error); return; }
      const { error } = await supabase.storage.from("task-files").uploadToSignedUrl(permiso.ruta, permiso.token, foto);
      if (error) { avisar(punto, "La foto no terminó de subir. Revisá la conexión y probá de nuevo."); return; }
      const lista = await pedir({ que: "punto-foto-lista", observacionId: punto.id, ruta: permiso.ruta });
      if (lista.error) { avisar(punto, lista.error); return; }
      await recargar();
    } catch {
      avisar(punto, "La foto no terminó de subir. Revisá la conexión y probá de nuevo.");
    } finally {
      // Pase lo que pase, la página no se queda con los botones apagados.
      setOcupado(null);
    }
  }

  async function marcar(punto) {
    if (ocupado) return;
    avisar(punto, ""); setOcupado({ id: punto.id, que: "marcar" });
    try {
      const d = await pedir({ que: "punto-resuelto", observacionId: punto.id, nota: marcando?.id === punto.id ? marcando.nota : "" });
      if (d.error) { avisar(punto, d.error); return; }
      setMarcando(null);
      await recargar();
    } finally {
      setOcupado(null);
    }
  }

  const elegirFoto = punto => { paraCual.current = punto; archivoRef.current?.click(); };

  const aviso = punto => avisos[punto.id] && (
    <div role="alert" style={{ fontSize: 12.5, color: colors.warning, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: 8, padding: "8px 11px", marginTop: 9, lineHeight: 1.5 }}>{avisos[punto.id]}</div>
  );

  // Un punto suyo: entero, con lo que puede hacer.
  const elMio = p => {
    const estado = estadoParaElExterno(p);
    const quedo = enQueQuedo(p);
    const preguntando = marcando?.id === p.id;
    return (
      <div key={p.id} className="punto-mio" data-punto={p.id}
        style={{ border: `1px solid ${p.vencido ? colors.warningBorder : colors.border}`, borderRadius: 10, padding: "11px 12px", marginBottom: 9, opacity: p.estado === "anulada" ? 0.6 : 1 }}>
        <div style={{ display: "flex", gap: 9, alignItems: "flex-start" }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 14.5, fontWeight: 700, color: colors.ink, lineHeight: 1.3, overflowWrap: "anywhere" }}>
              <span style={{ color: colors.muted }}>{p.numero}. </span>{p.titulo}
            </div>
            <div style={{ fontSize: 11.5, color: colors.muted, marginTop: 2 }}>
              {[p.ubicacion, paraCuandoDice(p.limite ? diaCorto(p.limite) : "", p)].filter(Boolean).join(" · ")}
            </div>
            {loQuePasoDice(p, p, diaCorto) && <div className="lo-que-paso" style={{ fontSize: 11.5, color: colors.muted, marginTop: 2 }}>{loQuePasoDice(p, p, diaCorto)}</div>}
            {p.acuerdo && <div className="acuerdo-del-punto" style={{ fontSize: 12.5, color: colors.ink, marginTop: 4, lineHeight: 1.45, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}><strong>Acuerdo con el cliente:</strong> {p.acuerdo}</div>}
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 3, flexShrink: 0 }}>
            {sello(estado)}
            {p.urgente && chip("Urgente", "danger")}
            {p.vencido && chip("Atrasado", "warning")}
          </div>
        </div>
        {p.detalle && <div style={{ fontSize: 12.5, color: colors.inkSoft, marginTop: 6, lineHeight: 1.5, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{p.detalle}</div>}
        {p.quienes.length > 1 && <div style={{ fontSize: 11.5, color: colors.muted, marginTop: 4 }}>Lo arreglan: {p.quienes.join(", ")}</div>}

        <div style={{ display: "flex", gap: "10px 16px", flexWrap: "wrap", marginTop: 10 }}>
          <Fotos titulo="CÓMO ESTABA" fotos={p.antes} />
          <Fotos titulo="CÓMO QUEDÓ" fotos={p.despues} vacio={p.puedeSubir ? "Todavía no hay foto." : ""} />
        </div>

        {p.devuelto && (
          <div className="devuelto" style={{ fontSize: 12.5, color: colors.warning, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: 8, padding: "8px 11px", marginTop: 9, lineHeight: 1.5, overflowWrap: "anywhere" }}>
            {devueltoDice(p.devuelto)}
          </div>
        )}
        {quedo && <div className="en-que-quedo" style={{ fontSize: 12, color: p.estadoDelPunto === "cerrada" ? colors.success : colors.inkSoft, marginTop: 8, lineHeight: 1.5 }}>{quedo}</div>}
        {p.cliente && (
          <div className="lo-que-dijo-el-cliente" style={{ fontSize: 12, color: p.cliente.conforme ? colors.success : colors.warning, marginTop: 4, lineHeight: 1.5 }}>
            {p.cliente.conforme ? "El cliente dio su visto bueno." : `El cliente dijo que todavía no${p.cliente.nota ? `: «${p.cliente.nota}»` : "."}`}
          </div>
        )}

        {(p.puedeSubir || p.puedeMarcar) && !preguntando && (
          <div style={{ display: "flex", gap: 7, flexWrap: "wrap", marginTop: 10 }}>
            {p.puedeSubir && (
              <button style={p.faltaLaFoto ? principal : boton} disabled={!!ocupado} onClick={() => elegirFoto(p)}>
                <Camera size={14} /> {enEste(p, "foto") ? "Subiendo…" : !p.despues.length ? "Subir la foto de cómo quedó" : p.devuelto && p.faltaLaFoto ? "Subir una foto nueva" : "Subir otra foto"}
              </button>
            )}
            {p.puedeMarcar && (
              <button style={p.faltaLaFoto ? boton : principal} disabled={!!ocupado}
                onClick={() => (p.faltaLaFoto ? avisar(p, faltaLaFotoDice(p)) : (avisar(p, ""), setMarcando({ id: p.id, nota: "" })))}>
                <Check size={14} /> Ya lo arreglé
              </button>
            )}
          </div>
        )}

        {preguntando && (
          <div className="marcar-resuelto" style={{ background: colors.bg, borderRadius: 8, padding: 10, marginTop: 10 }}>
            <textarea aria-label={`Nota del punto ${p.numero}`} rows={2} value={marcando.nota} maxLength={1000} onChange={e => setMarcando({ id: p.id, nota: e.target.value })}
              placeholder="¿Algo que decirle al equipo? (opcional)"
              style={{ width: "100%", boxSizing: "border-box", border: `1px solid ${colors.border}`, borderRadius: 8, padding: "8px 10px", fontSize: 13, fontFamily: colors.font, resize: "vertical", background: "#fff", color: colors.ink }} />
            <div style={{ display: "flex", gap: 6, marginTop: 7, flexWrap: "wrap" }}>
              <button style={principal} disabled={!!ocupado} onClick={() => marcar(p)}><Check size={14} /> {enEste(p, "marcar") ? "Marcando…" : "Marcar como terminado"}</button>
              <button style={boton} disabled={!!ocupado} onClick={() => setMarcando(null)}>Cancelar</button>
            </div>
            <div style={{ fontSize: 11, color: colors.muted, marginTop: 6, lineHeight: 1.5 }}>Después el equipo lo va a ver a la obra y le da el visto bueno.</div>
          </div>
        )}

        {aviso(p)}
      </div>
    );
  };

  // Un punto de otro: lo mismo que se anotó en el recorrido, sin nada para tocar.
  const elDeOtro = p => {
    const estado = estadoParaElExterno(p);
    return (
      <div key={p.id} className="punto-de-otro" data-punto={p.id} style={{ padding: "9px 0", borderTop: `1px solid ${colors.neutralSoft}` }}>
        <div style={{ display: "flex", gap: 9, alignItems: "flex-start" }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: colors.ink, lineHeight: 1.3, overflowWrap: "anywhere" }}>
              <span style={{ color: colors.muted }}>{p.numero}. </span>{p.titulo}
            </div>
            <div style={{ fontSize: 11, color: colors.muted, marginTop: 1 }}>
              {[p.ubicacion, p.quienes.join(", "), paraCuandoDice(p.limite ? diaCorto(p.limite) : "", p)].filter(Boolean).join(" · ")}
            </div>
            {loQuePasoDice(p, p, diaCorto) && <div className="lo-que-paso" style={{ fontSize: 11, color: colors.muted, marginTop: 1 }}>{loQuePasoDice(p, p, diaCorto)}</div>}
            {p.acuerdo && <div className="acuerdo-del-punto" style={{ fontSize: 11.5, color: colors.inkSoft, marginTop: 2, lineHeight: 1.45, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>Acuerdo con el cliente: {p.acuerdo}</div>}
          </div>
          {sello(estado)}
        </div>
        {p.detalle && <div style={{ fontSize: 12, color: colors.inkSoft, marginTop: 4, lineHeight: 1.5, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{p.detalle}</div>}
        {(p.antes.length > 0 || p.despues.length > 0) && (
          <div style={{ display: "flex", gap: "8px 14px", flexWrap: "wrap", marginTop: 6 }}>
            <Fotos titulo="CÓMO ESTABA" fotos={p.antes} lado={52} />
            <Fotos titulo="CÓMO QUEDÓ" fotos={p.despues} lado={52} />
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="listas-de-entrega-del-externo">
      {enOrdenDeNombre(listas, l => l.nombre).map(l => {
        const mios = l.puntos.filter(p => p.mio);
        const otros = l.puntos.filter(p => !p.mio);
        // La barra: lo que ya se terminó. Falta lo que nadie marcó terminado; lo terminado espera el visto bueno (25/12/2026).
        const hecho = l.total ? Math.round(((l.total - l.faltan) / l.total) * 100) : 0;
        return (
          <div key={l.id} className="lista-de-entrega-del-externo" style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 14, marginBottom: 14 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: "2px 8px", flexWrap: "wrap", marginBottom: 3 }}>
              <span style={{ ...rotulo, color: colors.brand }}>LISTA DE ENTREGA · PUNCH LIST</span>
              <span style={{ fontSize: 11.5, color: colors.muted }}>{l.nombre ? <strong className="nombre-de-la-lista" style={{ color: colors.ink }}>{l.nombre} · </strong> : null}Recorrido del {diaLargo(l.fecha)}</span>
              {l.cerrada && (
                <span className="lista-cerrada" style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 700, color: colors.inkSoft, whiteSpace: "nowrap" }}>
                  <Lock size={11} /> Cerrada: no se le agregan puntos
                </span>
              )}
            </div>
            <div className="cuanto-falta" style={{ fontSize: 19, fontWeight: 700, color: estaCompleta(l) ? colors.success : colors.ink, lineHeight: 1.25 }}>{cuantoFaltaDeLaLista(l)}</div>
            <div role="progressbar" aria-label="Avance de la lista" aria-valuemin={0} aria-valuemax={100} aria-valuenow={hecho}
              style={{ height: 7, background: colors.neutralSoft, borderRadius: 4, overflow: "hidden", margin: "7px 0 7px" }}>
              <div style={{ width: `${hecho}%`, height: "100%", background: colors.success }} />
            </div>
            <div className="lo-tuyo" style={{ fontSize: 13, fontWeight: 600, color: colors.ink, lineHeight: 1.45 }}>{loSuyoDice(l)}</div>

            <div style={{ ...rotulo, margin: "14px 0 7px" }}>TUS PUNTOS · {l.mios}</div>
            {mios.map(elMio)}

            {otros.length > 0 && (
              <>
                <div style={{ ...rotulo, margin: "16px 0 2px" }}>LOS DEMÁS PUNTOS DE LA LISTA · {otros.length}</div>
                {otros.map(elDeOtro)}
              </>
            )}

            <div style={{ fontSize: 11, color: colors.muted, marginTop: 12, lineHeight: 1.55 }}>
              Es la misma lista para todos los que tienen puntos a cargo. Falta lo que nadie marcó terminado. Lo terminado espera el visto bueno: un punto se cierra con el del equipo y el del cliente.
              En tus puntos, subí la foto de cómo quedó y marcalo terminado.
            </div>
          </div>
        );
      })}

      {/* Una sola entrada para todas las fotos: en el teléfono deja sacarla en el momento o elegirla de la galería. */}
      <input ref={archivoRef} type="file" accept="image/*" aria-label="Foto de cómo quedó" style={{ display: "none" }}
        onChange={e => { const archivo = e.target.files?.[0] || null; e.target.value = ""; const punto = paraCual.current; paraCual.current = null; if (archivo && punto) subirFoto(punto, archivo); }} />
    </div>
  );
}
