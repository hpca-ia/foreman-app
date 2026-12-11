import { Cloud, ArrowUpRight, Slash, PenLine, Square, Type, MessageSquareText, MousePointer2, Eraser, Undo2, Check, X, Hand, Trash2, Pencil } from "lucide-react";
import { colors } from "../../../theme/colors";
import Button from "../../../components/ui/Button";
import { HERRAMIENTAS, COLORES, LETRAS, ELEGIR, GOMA } from "./marcas";

// LO QUE SE USA PARA DIBUJAR. Primero «Elegir» —tocar una forma para moverla,
// estirarla de sus manijas, cambiarle el color o lo escrito, o borrarla—;
// después las formas: nube, flecha, línea recta, lápiz, rectángulo, texto y
// cuadro de texto; y el borrador. Cuatro colores, deshacer, y si el dedo
// dibuja o mueve el plano. Con el Apple Pencil no hace falta elegir: el lápiz
// dibuja y el dedo mueve.
//
// Abajo, un renglón que está siempre: dice para qué es lo que se dibuja o qué
// hacer con la herramienta, y ahí aparecen los botones de la forma elegida. Así
// la barra mide lo mismo con o sin una forma elegida, y el plano no salta
// justo cuando se la está tocando. En ese renglón va también el tamaño de la
// letra, cuando se va a escribir o hay algo escrito elegido (Hernán,
// 11/12/2026: «dependiendo del tamaño del plano, escoger el tipo de letra»).
//
// «Guardar» guarda lo dibujado, sin pedir nada más (Hernán, 10/12/2026: «no se
// queda grabado el mark up»). «Cancelar» es la única salida que no guarda, y
// pregunta antes.

const ICONOS = { nube: Cloud, flecha: ArrowUpRight, linea: Slash, lapiz: PenLine, rect: Square, texto: Type, cuadro: MessageSquareText };
const boton = activo => ({
  border: `1px solid ${activo ? colors.brand : colors.border}`, background: activo ? colors.brand : "#fff", color: activo ? "#fff" : colors.inkSoft,
  borderRadius: 8, padding: "6px 8px", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11.5, fontWeight: 600, fontFamily: colors.font,
});
const raya = <span style={{ width: 1, height: 22, background: colors.border, margin: "0 2px" }} />;

/**
 * @param formaElegida  la forma elegida, o null: con una elegida, el color se le cambia a ella
 * @param letra         el tamaño de letra elegido (marcas.js → LETRAS); con un texto elegido, es el suyo y se le cambia
 * @param conLetra      si se ofrece el tamaño de la letra: se va a escribir, o hay algo escrito elegido
 * @param pasos         cuántos pasos se pueden deshacer
 * @param cambio        si hay algo para guardar
 */
export default function BarraDeDibujo({ herramienta, color, dedoDibuja, formaElegida = null, hayFormas = false, pasos = 0, cambio = false, ocupado = false, paraQue = "",
  letra = 1, conLetra = false, onHerramienta, onColor, onLetra, onDedo, onDeshacer, onBorrar, onTexto, onListo, onCancelar }) {
  const conTexto = formaElegida && (formaElegida.tipo === "texto" || formaElegida.tipo === "cuadro");
  const colorActivo = formaElegida?.color || color;
  return (
    <div className="barra-de-dibujo" role="toolbar" aria-label="Dibujar"
      style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", padding: "7px 10px", background: colors.brandSoft, borderBottom: `1px solid ${colors.border}` }}>
      <button aria-label="Elegir una forma" title="Elegir una forma: moverla, estirarla, cambiarla o borrarla" aria-pressed={herramienta === ELEGIR} disabled={!hayFormas}
        onClick={() => onHerramienta?.(ELEGIR)} style={{ ...boton(herramienta === ELEGIR), opacity: hayFormas ? 1 : 0.5 }}>
        <MousePointer2 size={15} />
      </button>
      {raya}
      {HERRAMIENTAS.map(h => {
        const Icono = ICONOS[h.id];
        return (
          <button key={h.id} aria-label={h.dice} title={h.dice} aria-pressed={herramienta === h.id} onClick={() => onHerramienta?.(h.id)} style={boton(herramienta === h.id)}>
            <Icono size={15} />
          </button>
        );
      })}
      {raya}
      <button aria-label="Borrador" title="Borrador: pasalo por lo que querés borrar" aria-pressed={herramienta === GOMA} disabled={!hayFormas}
        onClick={() => onHerramienta?.(GOMA)} style={{ ...boton(herramienta === GOMA), opacity: hayFormas ? 1 : 0.5 }}>
        <Eraser size={15} />
      </button>
      {raya}
      {COLORES.map(c => (
        <button key={c.id} aria-label={c.dice} title={formaElegida ? `${c.dice}: cambiarle el color` : c.dice} aria-pressed={colorActivo === c.id} onClick={() => onColor?.(c.id)}
          style={{ width: 24, height: 24, borderRadius: "50%", background: c.id, cursor: "pointer", padding: 0,
            border: colorActivo === c.id ? "3px solid #fff" : "2px solid #fff", boxShadow: colorActivo === c.id ? `0 0 0 2px ${c.id}` : "0 0 0 1px rgba(0,0,0,.2)" }} />
      ))}
      {raya}
      <button onClick={onDedo} aria-pressed={!dedoDibuja} title="Con el Apple Pencil no hace falta: el lápiz dibuja y el dedo mueve" style={boton(false)}>
        <Hand size={14} /> {dedoDibuja ? "El dedo dibuja" : "El dedo mueve"}
      </button>
      <span style={{ flex: 1 }} />
      <button onClick={onDeshacer} disabled={!pasos} style={{ ...boton(false), opacity: pasos ? 1 : 0.5 }}><Undo2 size={14} /> Deshacer</button>
      <Button variant="primary" size="sm" disabled={ocupado} onClick={onListo} title={cambio ? "Guardar lo dibujado. También se guarda al cerrar el plano." : undefined}>
        <Check size={13} /> {ocupado ? "Guardando…" : cambio ? "Guardar" : "Terminar"}
      </Button>
      <Button variant="secondary" size="sm" disabled={ocupado} onClick={onCancelar} title={cambio ? "Salir sin guardar lo que dibujaste o cambiaste" : undefined}><X size={13} /> Cancelar</Button>
      <div className="renglon-de-la-forma" style={{ flexBasis: "100%", display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", minHeight: 30 }}>
        <span style={{ flex: 1, minWidth: 160, fontSize: 11.5, color: colors.brand, fontWeight: 600 }}>{paraQue}</span>
        {conLetra && (
          <span className="tamano-de-la-letra" role="group" aria-label="Tamaño de la letra" style={{ display: "inline-flex", gap: 4, alignItems: "center" }}>
            <span style={{ fontSize: 11.5, color: colors.inkSoft, fontWeight: 600 }}>Letra</span>
            {LETRAS.map((l, i) => (
              <button key={l.id} aria-label={`Letra ${l.dice.toLowerCase()}`} title={`Letra ${l.dice.toLowerCase()}`} aria-pressed={letra === l.id} onClick={() => onLetra?.(l.id)}
                style={{ ...boton(letra === l.id), minWidth: 30, height: 30, padding: "0 7px", justifyContent: "center", fontSize: 10 + i * 3, lineHeight: 1 }}>A</button>
            ))}
          </span>
        )}
        {conTexto && <button onClick={onTexto} style={boton(false)}><Pencil size={14} /> Cambiar el texto</button>}
        {formaElegida && <button onClick={onBorrar} style={boton(false)}><Trash2 size={14} /> Borrar la forma</button>}
      </div>
    </div>
  );
}
