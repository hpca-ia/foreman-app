import { useEffect, useRef, useState } from "react";
import { X, Plus } from "lucide-react";
import { colors } from "../../../theme/colors";
import { ESTADOS_OBS, responsablesDe } from "../observaciones";
import { COLOR_DEL_ESTADO, ESTADOS_DEL_CAMBIO, etiquetaDeCambio, etiquetaDeRonda } from "./marcas";

// LA LISTA DEL PLANO (Hernán, 9/12/2026: «que se vea como plano con sus pines
// o markups… pero también como listado»).
//
// Lo mismo que está en el plano, en lista: las observaciones de obra (los
// pines) y los cambios al plano (el mark-up) de la revisión que se mira, en
// todas sus hojas, con el mismo número y el mismo color. Tocar una fila lleva
// el plano a su lugar y la abre.
//
// Y acá se anotan las observaciones GENERALES, las que no son de un punto
// (Hernán, 10/12/2026: «pueden ser referentes a algo general como limpieza,
// estas se anotan en la parte de texto»): están en la lista con su número, y
// dicen «sin pin» en vez de la hoja.
//
// Al probarlo (10/12/2026): «tanto los markup como los pins quiero poder ver
// en la misma pantalla. Las observaciones hechas sin pin, que se vean en el
// listado lateral, no afuera». La lista está al costado del plano desde que se
// abre, y lo abierto se lee y se trabaja acá mismo: la tarjeta de una
// observación o de un cambio se abre en su fila, y lo nuevo se llena en su
// lugar. Así el plano no queda tapado, y una observación sin pin —que no está
// en ningún punto— tiene un solo lugar: este.

const titulo = { fontSize: 10.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, margin: "10px 0 5px" };
const vacio = { fontSize: 12, color: colors.muted, padding: "4px 2px" };
const caja = { background: "#fff", border: `1px solid ${colors.brand}`, borderRadius: 8, padding: "9px 10px", marginBottom: 5 };

function Fila({ elegida, insignia, redonda, color, arriba, abajo, deshabilitada, onClick, dice }) {
  return (
    <button className="fila-de-la-lista" aria-label={dice} aria-current={elegida || undefined} disabled={deshabilitada} onClick={onClick}
      style={{ display: "flex", gap: 8, alignItems: "flex-start", width: "100%", textAlign: "left", background: elegida ? colors.brandSoft : "#fff",
        border: `1px solid ${elegida ? colors.brand : colors.border}`, borderRadius: 8, padding: "7px 8px", marginBottom: 5,
        cursor: deshabilitada ? "default" : "pointer", fontFamily: colors.font }}>
      <span style={{ minWidth: redonda ? 22 : 28, height: 22, padding: redonda ? 0 : "0 4px", boxSizing: "border-box", borderRadius: redonda ? "50%" : 6, background: color,
        color: "#fff", fontSize: 10.5, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{insignia}</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ fontSize: 12.5, fontWeight: 600, color: colors.ink, lineHeight: 1.3, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>{arriba}</span>
        <span style={{ display: "block", fontSize: 10.5, color: colors.inkSoft, marginTop: 2 }}>{abajo}</span>
      </span>
    </button>
  );
}

/**
 * @param lista           { observaciones, cambios } de listaDeLaRevision
 * @param revisiones      las versiones del documento, para decir en cuál se incorporó un cambio
 * @param encima          en una pantalla angosta va encima del plano; si no, al costado
 * @param abajo           en una pantalla parada (el iPad vertical) va abajo del plano, a todo el ancho
 * @param deshabilitada   mientras se dibuja o se llena algo nuevo, no se elige
 * @param formulario      { tipo: "observacion" | "cambio", nodo }: lo nuevo que se está anotando, que se llena acá
 * @param tarjeta         { tipo: "observacion" | "cambio", id, nodo }: lo abierto, que se lee y se trabaja en su fila
 * @param onGeneral       anotar una observación general, sin pin; null si acá no se puede marcar
 * @param onElegir        ({ tipo: "observacion" | "cambio", id, hoja, x, y, general })
 */
export default function ListaDelPlano({ lista, ronda = null, cerrada = false, hojas = 1, soloPendientes = false, revisiones = [], elegida = null, cambioElegido = null,
  encima = false, abajo = false, deshabilitada = false, formulario = null, tarjeta = null, onGeneral = null, onElegir, onCerrar }) {
  const [responsables, setResponsables] = useState({});
  const clave = lista.observaciones.map(o => o.id).join(",");
  useEffect(() => {
    let sigue = true;
    if (!clave) { setResponsables({}); return undefined; }
    responsablesDe(clave.split(",").map(Number)).then(r => { if (sigue) setResponsables(r || {}); }).catch(() => {});
    return () => { sigue = false; };
  }, [clave]);

  // Lo que se abre queda a la vista: la lista puede ser larga, y se abre tocando el plano.
  const abierto = useRef(null);
  const queEsta = formulario ? `nuevo-${formulario.tipo}` : tarjeta ? `${tarjeta.tipo}-${tarjeta.id}` : "";
  useEffect(() => { if (queEsta) abierto.current?.scrollIntoView?.({ block: "nearest" }); }, [queEsta]);

  const enLaHoja = h => (hojas > 1 ? ` · hoja ${h}` : "");
  const nada = soloPendientes ? "Nada pendiente." : null;
  const abierta = tipo => (tarjeta?.tipo === tipo ? tarjeta : null);
  const nuevo = tipo => (formulario?.tipo === tipo ? formulario : null);
  // Lo abierto que no está entre las filas (con «Pendientes», lo que se acaba de cerrar): no desaparece mientras se lo mira.
  const sinFila = (tipo, filas) => !!abierta(tipo) && !filas.some(f => f.id === abierta(tipo).id);
  const enSuLugar = (clase, nodo, key) => <div key={key} ref={abierto} className={clase} style={caja}>{nodo}</div>;

  return (
    <div className="lista-del-plano" role="region" aria-label="Lista del plano"
      style={{ overflow: "auto", background: colors.surface, padding: "10px 12px", boxSizing: "border-box",
        ...(encima
          ? { position: "absolute", top: 8, right: 8, bottom: 8, left: 8, borderRadius: 12, boxShadow: "0 8px 28px rgba(0,0,0,.4)", zIndex: 2 }
          : abajo ? { height: "42%", flexShrink: 0, borderTop: `1px solid ${colors.border}` }
            : { width: 340, flexShrink: 0, borderLeft: `1px solid ${colors.border}` }) }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{ flex: 1, fontSize: 13, fontWeight: 700, color: colors.ink }}>
          Lista{ronda ? ` · ${etiquetaDeRonda(ronda)}` : ""}{cerrada ? " · cerrada" : ""}
        </div>
        <button aria-label="Cerrar la lista" onClick={onCerrar} style={{ background: "none", border: "none", cursor: "pointer", color: colors.muted, display: "flex", padding: 2 }}><X size={16} /></button>
      </div>

      <div style={titulo}>OBSERVACIONES DE OBRA · {lista.observaciones.length}</div>
      {!lista.observaciones.length && !nuevo("observacion") && !abierta("observacion") && <div style={vacio}>{nada || "Ninguna en esta revisión."}</div>}
      {lista.observaciones.map(o => {
        if (abierta("observacion")?.id === o.id) return enSuLugar("abierta-en-la-lista", tarjeta.nodo, `o${o.id}`);
        const quienes = [...(responsables[o.id] || []).map(r => r.nombre), o.observacion?.responsable_externo].filter(Boolean).join(", ");
        return (
          <Fila key={`o${o.id}`} elegida={elegida === o.id} insignia={o.numero || "·"} redonda color={COLOR_DEL_ESTADO[o.estado] || "#666666"}
            dice={`Observación ${o.numero || ""}: ${o.observacion?.titulo || ""}`} deshabilitada={deshabilitada}
            arriba={o.observacion?.titulo || "—"} abajo={`${ESTADOS_OBS[o.estado]?.label || o.estado}${quienes ? ` · ${quienes}` : ""}${o.general ? " · sin pin" : enLaHoja(o.hoja)}`}
            onClick={() => onElegir?.({ tipo: "observacion", ...o })} />
        );
      })}
      {sinFila("observacion", lista.observaciones) && enSuLugar("abierta-en-la-lista", tarjeta.nodo, "o-abierta")}
      {nuevo("observacion") && enSuLugar("nueva-en-la-lista", formulario.nodo, "o-nueva")}
      {!nuevo("observacion") && onGeneral && (
        <button className="anotar-general" onClick={onGeneral}
          style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 5, width: "100%", background: "#fff", border: `1px dashed ${colors.brand}`, borderRadius: 8,
            padding: "7px 8px", marginBottom: 5, color: colors.brand, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: colors.font }}>
          <Plus size={13} /> Observación general, sin pin
        </button>
      )}

      <div style={titulo}>MARK-UP · CAMBIOS AL PLANO · {lista.cambios.length}</div>
      {!lista.cambios.length && !nuevo("cambio") && !abierta("cambio") && <div style={vacio}>{nada || "Ningún cambio pedido en esta revisión."}</div>}
      {lista.cambios.map(c => {
        if (abierta("cambio")?.id === c.id) return enSuLugar("abierta-en-la-lista", tarjeta.nodo, `c${c.id}`);
        const e = ESTADOS_DEL_CAMBIO[c.estado] || ESTADOS_DEL_CAMBIO.pendiente;
        const version = revisiones.find(r => r.id === c.cambio?.incorporado_en);
        const estado = c.estado === "incorporado" && version ? `Incorporado en la rev. ${version.revision}` : e.label;
        return (
          <Fila key={`c${c.id}`} elegida={cambioElegido === c.id} insignia={etiquetaDeCambio(c.cambio)} color={e.color}
            dice={`Cambio ${etiquetaDeCambio(c.cambio)}: ${c.cambio?.texto || ""}`} deshabilitada={deshabilitada}
            arriba={c.cambio?.texto || "—"} abajo={`${estado}${c.cambio?.responsable_nombre ? ` · lo cambia ${c.cambio.responsable_nombre}` : ""}${enLaHoja(c.hoja)}`}
            onClick={() => onElegir?.({ tipo: "cambio", ...c })} />
        );
      })}
      {sinFila("cambio", lista.cambios) && enSuLugar("abierta-en-la-lista", tarjeta.nodo, "c-abierta")}
      {nuevo("cambio") && enSuLugar("nueva-en-la-lista", formulario.nodo, "c-nueva")}
    </div>
  );
}
