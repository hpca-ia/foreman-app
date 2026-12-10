import { caminoDe, altoDeLaCapa, ANCHO_DE_LA_CAPA, LETRA } from "./marcas";

// LOS DIBUJOS SOBRE LA HOJA: una capa de SVG encima de la imagen.
//
// Mide 1000 de ancho y lo que toque de alto (marcas.js), y se estira con la
// hoja: un dibujo sigue en su lugar con cualquier zoom y nunca se borronea. El
// trazo tiene el mismo grueso en pantalla con cualquier zoom; el texto crece
// con la hoja, como si estuviera escrito en el papel.
//
// No recibe toques: el marco del visor sabe qué se tocó.

const LETRA_DE_LA_APP = "system-ui, -apple-system, 'Segoe UI', sans-serif";

function Dibujo({ marca, alto, resaltada = false }) {
  const color = marca.color || "#DC2626";
  if (marca.tipo === "texto") {
    const [x, y] = marca.trazo?.[0] || [0, 0];
    return (
      <text x={x * ANCHO_DE_LA_CAPA} y={y * alto} fontSize={LETRA} fontWeight={700} fill={color} fontFamily={LETRA_DE_LA_APP}
        stroke={resaltada ? "#FACC15" : "#fff"} strokeWidth={resaltada ? 7 : 4} paintOrder="stroke" strokeLinejoin="round">{marca.texto}</text>
    );
  }
  const d = caminoDe(marca, alto);
  if (!d) return null;
  return (
    <g>
      {resaltada && <path d={d} fill="none" stroke="#FACC15" strokeOpacity={0.7} strokeWidth={9} vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />}
      <path d={d} fill="none" stroke={color} strokeWidth={2.6} vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

/**
 * @param marcas        las guardadas que se ven (los pines no: son botones)
 * @param borrador      lo dibujado que todavía no se guardó
 * @param trazando      lo que se está dibujando ahora
 * @param proporcion    alto / ancho de la hoja
 * @param elegida       la observación abierta: sus dibujos se resaltan
 * @param marcaElegida  el dibujo tocado
 */
export default function CapaDeMarcas({ marcas = [], borrador = [], trazando = null, proporcion = 1, elegida = null, marcaElegida = null }) {
  const alto = altoDeLaCapa(proporcion);
  return (
    <svg className="capa-de-marcas" viewBox={`0 0 ${ANCHO_DE_LA_CAPA} ${alto}`} preserveAspectRatio="none" aria-hidden="true"
      style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", pointerEvents: "none", overflow: "visible" }}>
      {marcas.filter(m => m.tipo !== "pin").map(m => (
        <Dibujo key={`m${m.id}`} marca={m} alto={alto} resaltada={m.id === marcaElegida || (elegida != null && m.observacion_id === elegida)} />
      ))}
      {borrador.map((m, i) => <Dibujo key={`b${i}`} marca={m} alto={alto} />)}
      {trazando && <Dibujo marca={trazando} alto={alto} />}
    </svg>
  );
}
