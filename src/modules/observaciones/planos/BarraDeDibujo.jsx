import { Cloud, ArrowUpRight, PenLine, Square, Type, Undo2, Check, X, Hand } from "lucide-react";
import { colors } from "../../../theme/colors";
import Button from "../../../components/ui/Button";
import { HERRAMIENTAS, COLORES } from "./marcas";

// LO QUE SE USA PARA DIBUJAR: nube, flecha, lápiz, rectángulo y texto; cuatro
// colores; deshacer; y si el dedo dibuja o mueve el plano. Con el Apple Pencil
// no hace falta elegir: el lápiz dibuja y el dedo mueve.

const ICONOS = { nube: Cloud, flecha: ArrowUpRight, lapiz: PenLine, rect: Square, texto: Type };
const boton = activo => ({
  border: `1px solid ${activo ? colors.brand : colors.border}`, background: activo ? colors.brand : "#fff", color: activo ? "#fff" : colors.inkSoft,
  borderRadius: 8, padding: "6px 8px", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11.5, fontWeight: 600, fontFamily: colors.font,
});

export default function BarraDeDibujo({ herramienta, color, dedoDibuja, cuantos = 0, ocupado = false, paraQue = "", onHerramienta, onColor, onDedo, onDeshacer, onListo, onCancelar }) {
  return (
    <div className="barra-de-dibujo" role="toolbar" aria-label="Dibujar"
      style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", padding: "7px 10px", background: colors.brandSoft, borderBottom: `1px solid ${colors.border}` }}>
      {HERRAMIENTAS.map(h => {
        const Icono = ICONOS[h.id];
        return (
          <button key={h.id} aria-label={h.dice} title={h.dice} aria-pressed={herramienta === h.id} onClick={() => onHerramienta?.(h.id)} style={boton(herramienta === h.id)}>
            <Icono size={15} />
          </button>
        );
      })}
      <span style={{ width: 1, height: 22, background: colors.border, margin: "0 2px" }} />
      {COLORES.map(c => (
        <button key={c.id} aria-label={c.dice} title={c.dice} aria-pressed={color === c.id} onClick={() => onColor?.(c.id)}
          style={{ width: 24, height: 24, borderRadius: "50%", background: c.id, cursor: "pointer", padding: 0,
            border: color === c.id ? "3px solid #fff" : "2px solid #fff", boxShadow: color === c.id ? `0 0 0 2px ${c.id}` : "0 0 0 1px rgba(0,0,0,.2)" }} />
      ))}
      <span style={{ width: 1, height: 22, background: colors.border, margin: "0 2px" }} />
      <button onClick={onDedo} aria-pressed={!dedoDibuja} title="Con el Apple Pencil no hace falta: el lápiz dibuja y el dedo mueve" style={boton(false)}>
        <Hand size={14} /> {dedoDibuja ? "El dedo dibuja" : "El dedo mueve"}
      </button>
      <span style={{ flex: 1 }} />
      {paraQue && <span style={{ fontSize: 11.5, color: colors.brand, fontWeight: 600 }}>{paraQue}</span>}
      <button onClick={onDeshacer} disabled={!cuantos} style={{ ...boton(false), opacity: cuantos ? 1 : 0.5 }}><Undo2 size={14} /> Deshacer</button>
      <Button variant="primary" size="sm" disabled={ocupado} onClick={onListo}><Check size={13} /> {cuantos ? "Listo" : "Terminar"}</Button>
      <Button variant="secondary" size="sm" disabled={ocupado} onClick={onCancelar}><X size={13} /> Cancelar</Button>
    </div>
  );
}
