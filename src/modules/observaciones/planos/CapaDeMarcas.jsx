import { caminoDe, cajaDelCuadro, esGeneral, altoDeLaCapa, letraDe, ANCHO_DE_LA_CAPA, LETRA, LETRA_DEL_CUADRO, RENGLON_DEL_CUADRO, MARGEN_DEL_CUADRO } from "./marcas";
import { LETRA_DE_LA_APP, medirEnPantalla } from "./medidaDeTexto";

// LOS DIBUJOS SOBRE LA HOJA: una capa de SVG encima de la imagen.
//
// Mide 1000 de ancho y lo que toque de alto (marcas.js), y se estira con la
// hoja: un dibujo sigue en su lugar con cualquier zoom y nunca se borronea. El
// trazo tiene el mismo grueso en pantalla con cualquier zoom; el texto y el
// cuadro de texto crecen con la hoja, como si estuvieran escritos en el papel,
// cada uno con el tamaño de letra que se le eligió (marcas.js → LETRAS).
//
// No recibe toques: el marco del visor sabe qué se tocó.

const AMARILLO = "#FACC15";

function Dibujo({ marca, alto, resaltada = false, apagada = false }) {
  const color = marca.color || "#DC2626";
  if (marca.tipo === "texto") {
    const [x, y] = marca.trazo?.[0] || [0, 0];
    const letra = letraDe(marca);
    return (
      <text x={x * ANCHO_DE_LA_CAPA} y={y * alto} fontSize={LETRA * letra} fontWeight={700} fill={color} fontFamily={LETRA_DE_LA_APP} opacity={apagada ? 0.4 : 1}
        stroke={resaltada ? AMARILLO : "#fff"} strokeWidth={(resaltada ? 7 : 4) * letra} paintOrder="stroke" strokeLinejoin="round">{marca.texto}</text>
    );
  }
  if (marca.tipo === "cuadro") {
    const c = cajaDelCuadro(marca, alto, medirEnPantalla);
    if (!c) return null;
    return (
      <g className="cuadro-de-texto" opacity={apagada ? 0.4 : 1}>
        {resaltada && <rect x={c.izq} y={c.arr} width={c.ancho} height={c.alto} rx={4} fill="none" stroke={AMARILLO} strokeOpacity={0.7} strokeWidth={9} vectorEffect="non-scaling-stroke" />}
        <rect x={c.izq} y={c.arr} width={c.ancho} height={c.alto} rx={4} fill="#fff" fillOpacity={0.92} stroke={color} strokeWidth={2.2} vectorEffect="non-scaling-stroke" />
        <text fontSize={LETRA_DEL_CUADRO * c.letra} fontWeight={600} fill={color} fontFamily={LETRA_DE_LA_APP}>
          {c.renglones.map((renglon, i) => (
            <tspan key={i} x={c.izq + MARGEN_DEL_CUADRO * c.letra} y={c.arr + (MARGEN_DEL_CUADRO + LETRA_DEL_CUADRO * 0.9 + i * RENGLON_DEL_CUADRO) * c.letra}>{renglon}</tspan>
          ))}
        </text>
      </g>
    );
  }
  const d = caminoDe(marca, alto);
  if (!d) return null;
  return (
    <g opacity={apagada ? 0.4 : 1}>
      {resaltada && <path d={d} fill="none" stroke={AMARILLO} strokeOpacity={0.7} strokeWidth={9} vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />}
      <path d={d} fill="none" stroke={color} strokeWidth={2.6} vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

const seDibuja = m => m && m.tipo !== "pin" && !esGeneral(m);

/**
 * @param marcas         las guardadas que se ven (los pines no: son botones)
 * @param borrador       lo que se está dibujando o cambiando y todavía no se guardó
 * @param formaElegida   la clave de la forma elegida del borrador, para moverla o cambiarla
 * @param trazando       lo que se está dibujando ahora
 * @param proporcion     alto / ancho de la hoja
 * @param cambioElegido  el cambio abierto: sus dibujos se resaltan
 * @param marcaElegida   el dibujo tocado
 * @param apagadas       las que ya no están pendientes (un cambio descartado): se ven más claras
 */
export default function CapaDeMarcas({ marcas = [], borrador = [], formaElegida = null, trazando = null, proporcion = 1, cambioElegido = null, marcaElegida = null, apagadas = null }) {
  const alto = altoDeLaCapa(proporcion);
  return (
    <svg className="capa-de-marcas" viewBox={`0 0 ${ANCHO_DE_LA_CAPA} ${alto}`} preserveAspectRatio="none" aria-hidden="true"
      style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", pointerEvents: "none", overflow: "visible" }}>
      {marcas.filter(seDibuja).map(m => (
        <Dibujo key={`m${m.id}`} marca={m} alto={alto} apagada={!!apagadas?.(m)}
          resaltada={m.id === marcaElegida || (cambioElegido != null && m.cambio_id === cambioElegido)} />
      ))}
      {borrador.filter(seDibuja).map((m, i) => <Dibujo key={m.clave || `b${i}`} marca={m} alto={alto} resaltada={!!m.clave && m.clave === formaElegida} />)}
      {trazando && <Dibujo marca={trazando} alto={alto} />}
    </svg>
  );
}
