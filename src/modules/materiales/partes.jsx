import { useRef } from "react";
import { Paperclip, X } from "lucide-react";
import { abrirArchivo } from "../../lib/archivos";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { porQueNoSube } from "./reglas";

// LAS PIEZAS QUE COMPARTEN LAS PANTALLAS DE MATERIALES: los colores de cada
// situación, la insignia, los botones de una sola elección y los archivos.

export const titulo = { fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.5 };
export const etiqueta = { fontSize: 11, fontWeight: 600, color: colors.inkSoft, marginBottom: 4, display: "block" };
export const enlace = { background: "none", border: "none", padding: 0, color: colors.brand, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font };
export const caja = { background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 14, marginBottom: 10 };
export const alCostado = { position: "sticky", top: 0, display: "flex", height: "calc(90vh - 40px)", flex: "0 0 320px", maxWidth: "100%" };

const VIOLETA = { color: "#6D28D9", fondo: "#F1EAFE", borde: "#D9C8FB" };
const AZUL = { color: "#1D4ED8", fondo: "#E6EEFE", borde: "#C3D5FB" };
const VERDE = { color: colors.success, fondo: colors.successSoft, borde: colors.successBorder };
const ROJO = { color: colors.danger, fondo: colors.dangerSoft, borde: colors.dangerBorder };
const NARANJA = { color: colors.warning, fondo: colors.warningSoft, borde: colors.warningBorder };
const GRIS = { color: colors.inkSoft, fondo: colors.neutralSoft, borde: colors.border };

/** El color de cada situación de la lista (reglas → situacionDe). */
export const TONO = {
  en_revision: NARANJA, para_reenviar: VIOLETA, observado: VIOLETA, falta_pedir: AZUL, espera_al_cliente: AZUL,
  aprobado: VERDE, rechazado: ROJO, por_presentar: GRIS, anulado: { ...GRIS, color: colors.muted }, otro: GRIS,
};
/** El color de cada una de las cuatro respuestas. */
export const TONO_DE_LA_RESPUESTA = { aprobado: VERDE, aprobado_con_observaciones: VERDE, reenviar: VIOLETA, rechazado: ROJO };
export const TONO_DEL_CLIENTE = AZUL;

/** La palabra de la situación, en su color. */
export function Insignia({ tono = GRIS, children, style }) {
  return (
    <span className="insignia" style={{ display: "inline-block", fontSize: 10.5, fontWeight: 700, letterSpacing: 0.3, color: tono.color, background: tono.fondo,
      borderRadius: 20, padding: "3px 10px", textAlign: "center", lineHeight: 1.3, fontFamily: colors.font, ...style }}>
      {children}
    </span>
  );
}

/** Botones de una sola elección: el elegido queda pintado. */
export function Opciones({ nombre, valor, opciones, onElegir, disabled = false }) {
  return (
    <span role="radiogroup" aria-label={nombre} style={{ display: "inline-flex", gap: 4, flexWrap: "wrap" }}>
      {opciones.map(([id, dice]) => {
        const elegida = valor === id;
        return (
          <button key={id} type="button" role="radio" aria-checked={elegida} disabled={disabled} onClick={() => onElegir(id)}
            style={{ border: `1px solid ${elegida ? colors.brand : colors.border}`, background: elegida ? colors.brand : "#fff", color: elegida ? "#fff" : colors.inkSoft,
              borderRadius: 16, padding: "4px 11px", fontSize: 12, fontWeight: 600, cursor: disabled ? "default" : "pointer", fontFamily: colors.font, whiteSpace: "nowrap" }}>
            {dice}
          </button>
        );
      })}
    </span>
  );
}

/** Los archivos ya guardados: las fotos, a la vista; lo demás, por su nombre. Tocar abre. */
export function Archivos({ lista = [], enlaces = {} }) {
  if (!lista.length) return null;
  return (
    <div className="archivos" style={{ display: "flex", gap: 7, flexWrap: "wrap", alignItems: "center" }}>
      {lista.map(a => (enlaces[a.id] ? (
        <button key={a.id} type="button" title={a.nombre} aria-label={`Abrir ${a.nombre}`} onClick={() => abrirArchivo(a.storage_path, { nombre: a.nombre })}
          style={{ border: `1px solid ${colors.border}`, borderRadius: 8, padding: 0, overflow: "hidden", cursor: "pointer", width: 72, height: 72, background: colors.bg, display: "block" }}>
          <img src={enlaces[a.id]} alt={a.nombre} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
        </button>
      ) : (
        <button key={a.id} type="button" aria-label={`Abrir ${a.nombre}`} onClick={() => abrirArchivo(a.storage_path, { nombre: a.nombre })}
          style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, color: colors.brand, background: colors.brandSoft, border: "none", borderRadius: 14, padding: "4px 10px", cursor: "pointer", fontFamily: colors.font, maxWidth: "100%" }}>
          <Paperclip size={11} /><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 220 }}>{a.nombre}</span>
        </button>
      )))}
    </div>
  );
}

/** De lo elegido en el aparato, lo que entra y por qué no entra lo demás. @returns { buenos, rechazos } */
export function separarArchivos(lista = []) {
  const buenos = [], rechazos = [];
  for (const f of lista) { const no = porQueNoSube(f); if (no) rechazos.push(no); else buenos.push(f); }
  return { buenos, rechazos };
}

/**
 * Los archivos elegidos que todavía no se subieron: se suben al enviar.
 * @param onSumar   (archivos que entran, [por qué no entró cada uno de los demás]) => void
 * @param onQuitar  índice => void
 */
export function ArchivosPorSubir({ nombre, boton = "Agregar", archivos = [], disabled = false, onSumar, onQuitar }) {
  const elegir = useRef(null);
  return (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
      <input ref={elegir} type="file" multiple aria-label={nombre} style={{ display: "none" }}
        onChange={e => { const { buenos, rechazos } = separarArchivos([...e.target.files]); e.target.value = ""; onSumar(buenos, rechazos); }} />
      <Button variant="outline" size="sm" disabled={disabled} onClick={() => elegir.current?.click()}><Paperclip size={12} /> {boton}</Button>
      {archivos.map((f, i) => (
        <span key={`${f.name}-${i}`} className="archivo-elegido" style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11.5, color: colors.inkSoft, background: colors.neutralSoft, borderRadius: 14, padding: "3px 6px 3px 10px", maxWidth: "100%" }}>
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 190 }}>{f.name}</span>
          <button type="button" aria-label={`Quitar ${f.name}`} disabled={disabled} onClick={() => onQuitar(i)}
            style={{ background: "none", border: "none", cursor: "pointer", padding: 2, display: "flex", color: colors.muted }}><X size={12} /></button>
        </span>
      ))}
    </div>
  );
}
