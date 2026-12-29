import { colorDe, numeroCorto, anclaDe, metrosDice } from "./medicion";

// LO MARCADO, DIBUJADO SOBRE LA HOJA.
//
// Una capa transparente encima del plano, del mismo tamaño que la hoja: lo
// que se marca queda pegado al dibujo con cualquier zoom. No atiende toques:
// de eso se ocupa el visor, que sabe qué herramienta está puesta.
//
// Cada material, con su color. Una ZONA es una mancha con su borde; una PARED,
// una línea gruesa; una LÍNEA, una fina con sus puntas; un PUNTO, un redondel.
// Lo que DESCUENTA (una puerta, un hueco) va en naranja y a rayas. Los
// gruesos, las letras y las puntas miden lo mismo en la pantalla con cualquier
// zoom: por eso se calculan con el ancho que tiene la hoja en ese momento.

const ANCHO = 1000;
const DESCUENTO = "#C2410C";
const ROJO = "#DC2626";

/**
 * @param marcas     las de esta hoja
 * @param materiales { [id]: material }
 * @param proporcion alto ÷ ancho de la hoja
 * @param ancho      cuánto mide la hoja en la pantalla, en píxeles
 * @param elegida    el id de la marca elegida
 * @param movida     { id, puntos }: la marca que se está estirando, con sus puntas como van quedando
 * @param trazo      lo que se está dibujando: { tipo, puntos, color, descuento }
 * @param regla      la herramienta Escala: { a, b, dice } (las dos puntas y lo que mide la línea)
 * @param senales    { [id de marca]: "cambió" | "nueva" | … }: al comparar dos versiones del plano, las marcas que se señalan con un recuadro
 */
export default function CapaDeMateriales({ marcas = [], materiales = {}, proporcion = 1, ancho = 0, elegida = null, movida = null, trazo = null, regla = null, senales = null }) {
  const alto = ANCHO * (proporcion > 0 ? proporcion : 1);
  // Cuántas unidades de la capa son un píxel de la pantalla.
  const px = ancho > 0 ? ANCHO / ancho : 1;
  const xy = p => `${p[0] * ANCHO},${p[1] * alto}`;
  const camino = puntos => puntos.map(xy).join(" ");
  const fino = { vectorEffect: "non-scaling-stroke", strokeLinejoin: "round", strokeLinecap: "round" };

  const etiqueta = (texto, p, color, clave) => {
    const w = (String(texto).length * 6.6 + 10) * px, h = 16 * px;
    return (
      <g key={clave} className="etiqueta">
        <rect x={p[0] * ANCHO - w / 2} y={p[1] * alto - h / 2} width={w} height={h} rx={h / 2} fill={color} stroke="#fff" strokeWidth={1.2 * px} />
        <text x={p[0] * ANCHO} y={p[1] * alto + 3.7 * px} textAnchor="middle" fontSize={10.5 * px} fontWeight="700" fill="#fff" fontFamily="inherit">{texto}</text>
      </g>
    );
  };

  const dibujar = m => {
    const material = materiales[m.material_id];
    const color = colorDe(material);
    const esLaElegida = elegida != null && m.id === elegida;
    const puntos = movida && movida.id === m.id ? movida.puntos : m.puntos;
    const descuenta = m.descuenta_de != null;
    // La forma, lo escrito y las manijas van en capas aparte: lo escrito de una marca no queda debajo del borde de otra.
    const partes = [], letras = [], manijas = [];
    if (m.tipo === "zona") {
      partes.push(descuenta
        ? <polygon key="f" points={camino(puntos)} fill="#fff" fillOpacity={0.6} stroke={DESCUENTO} strokeWidth={esLaElegida ? 3 : 2} strokeDasharray="6 4" {...fino} />
        : <polygon key="f" points={camino(puntos)} fill={color} fillOpacity={esLaElegida ? 0.34 : 0.2} stroke={color} strokeWidth={esLaElegida ? 3.5 : 2} {...fino} />);
    } else if (m.tipo === "pared" || m.tipo === "linea") {
      const grueso = m.tipo === "pared" ? 6 : 3;
      if (descuenta) {
        partes.push(<polyline key="b" points={camino(puntos)} fill="none" stroke="#fff" strokeWidth={grueso + 3} {...fino} />);
        partes.push(<polyline key="f" points={camino(puntos)} fill="none" stroke={DESCUENTO} strokeWidth={grueso - 1} strokeDasharray="5 5" {...fino} strokeLinecap="butt" />);
      } else {
        if (esLaElegida) partes.push(<polyline key="h" points={camino(puntos)} fill="none" stroke="#fff" strokeWidth={grueso + 5} strokeOpacity={0.9} {...fino} />);
        partes.push(<polyline key="f" points={camino(puntos)} fill="none" stroke={color} strokeWidth={grueso} strokeOpacity={m.medida == null ? 0.55 : 0.9} {...fino} />);
        if (m.tipo === "linea") [puntos[0], puntos[puntos.length - 1]].forEach((p, i) => partes.push(<circle key={`e${i}`} cx={p[0] * ANCHO} cy={p[1] * alto} r={3.4 * px} fill={color} />));
      }
    } else {
      const p = puntos[0];
      partes.push(<circle key="f" cx={p[0] * ANCHO} cy={p[1] * alto} r={(esLaElegida ? 9 : 6.5) * px} fill={color} stroke="#fff" strokeWidth={(esLaElegida ? 2.6 : 1.8) * px} />);
      letras.push(
        <text key="t" x={p[0] * ANCHO + 10 * px} y={p[1] * alto + 3.5 * px} fontSize={10 * px} fontWeight="700" fill={color} stroke="#fff" strokeWidth={2.6 * px} paintOrder="stroke" fontFamily="inherit">
          {numeroCorto(material)}
        </text>,
      );
    }
    // La etiqueta: el número del material; en un descuento, su nombre y lo que mide de largo.
    if (m.tipo !== "punto") {
      const dice = descuenta ? [String(m.nombre || "").trim() || "descuento", m.tipo === "pared" && m.largo != null ? metrosDice(m.largo) : ""].filter(Boolean).join(" ") : numeroCorto(material);
      // Dónde va la etiqueta: en el medio de la marca. Pero en una pared o una línea elegida sube un poco, y en una zona chica
      // (un hueco, un ducto) va arriba: si no, taparía la marca o quedaría debajo de las manijas.
      let donde = anclaDe({ ...m, puntos }, proporcion);
      if (m.tipo === "zona") {
        const xs = puntos.map(p => p[0]), ys = puntos.map(p => p[1]);
        const izq = Math.min(...xs), der = Math.max(...xs), arriba = Math.min(...ys), abajo = Math.max(...ys);
        const entra = ((der - izq) * ANCHO) / px >= String(dice).length * 6.6 + 36 && ((abajo - arriba) * alto) / px >= 44;
        if (!entra) donde = [(izq + der) / 2, arriba - (14 * px) / alto];
      } else if (esLaElegida) donde = [donde[0], donde[1] - (17 * px) / alto];
      letras.push(etiqueta(dice, donde, descuenta ? DESCUENTO : color, "n"));
    }
    // De dónde se estira la elegida: una manija en cada punta.
    if (esLaElegida && m.tipo !== "punto") {
      puntos.forEach((p, i) => manijas.push(<circle key={`m${i}`} className="manija" cx={p[0] * ANCHO} cy={p[1] * alto} r={6 * px} fill="#fff" stroke={descuenta ? DESCUENTO : color} strokeWidth={2.2 * px} />));
    }
    return { id: m.id, clase: `marca-${m.tipo}${descuenta ? " descuento" : ""}${esLaElegida ? " elegida" : ""}`, partes, letras, manijas };
  };

  // Las zonas van abajo; encima, sus huecos, las paredes y las líneas; y arriba de todo, los puntos y la elegida.
  const orden = m => (m.id === elegida ? 9 : m.tipo === "punto" ? 4 : m.tipo === "zona" ? (m.descuenta_de != null ? 1 : 0) : m.descuenta_de != null ? 3 : 2);
  const dibujadas = marcas.slice().sort((a, b) => orden(a) - orden(b) || Number(a.id) - Number(b.id)).map(dibujar);

  return (
    <svg className="capa-de-materiales" viewBox={`0 0 ${ANCHO} ${alto}`} preserveAspectRatio="none" aria-hidden="true"
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", overflow: "visible", fontFamily: "inherit" }}>
      {dibujadas.map(d => <g key={d.id} className={`marca ${d.clase}`}>{d.partes}</g>)}
      {/* Lo escrito, arriba de todas las formas: el borde de la marca elegida no tapa el número de la de al lado. */}
      {dibujadas.map(d => d.letras.length > 0 && <g key={d.id} className={`letras-de-marca ${d.clase}`}>{d.letras}</g>)}
      {dibujadas.map(d => d.manijas.length > 0 && <g key={d.id} className="manijas-de-marca">{d.manijas}</g>)}

      {/* Dos versiones lado a lado (migración 529): la forma que cambió, la nueva y la que ya no está van en un recuadro rojo, con su cartel. */}
      {senales && marcas.filter(m => senales[m.id] && m.puntos?.length).map(m => {
        const xs = m.puntos.map(p => p[0]), ys = m.puntos.map(p => p[1]);
        const margen = 9 * px, altoDelCartel = 15 * px;
        const x = Math.min(...xs) * ANCHO - margen, y = Math.min(...ys) * alto - margen;
        const w = (Math.max(...xs) - Math.min(...xs)) * ANCHO + margen * 2, h = (Math.max(...ys) - Math.min(...ys)) * alto + margen * 2;
        const dice = String(senales[m.id]);
        // El cartel va arriba del recuadro; si no entra en la hoja, abajo.
        const yCartel = y - altoDelCartel >= 0 ? y - altoDelCartel : y + h;
        return (
          <g key={`s${m.id}`} className="senal-de-marca">
            <rect x={x} y={y} width={w} height={h} rx={4 * px} fill="none" stroke={ROJO} strokeWidth={1.6 * px} strokeDasharray={`${5 * px} ${4 * px}`} />
            <rect x={x} y={yCartel} width={(dice.length * 6.2 + 10) * px} height={altoDelCartel} rx={3 * px} fill={ROJO} />
            <text x={x + 5 * px} y={yCartel + 11 * px} fontSize={10 * px} fontWeight="700" fill="#fff" fontFamily="inherit">{dice}</text>
          </g>
        );
      })}

      {trazo && trazo.puntos.length > 0 && (
        <g className="trazo">
          {trazo.tipo === "zona" && trazo.puntos.length >= 3 && <polygon points={camino(trazo.puntos)} fill={trazo.color} fillOpacity={0.16} stroke="none" />}
          {trazo.puntos.length >= 2 && <polyline points={camino(trazo.puntos)} fill="none" stroke={trazo.color} strokeWidth={trazo.tipo === "pared" ? 6 : 3} strokeOpacity={0.9} {...fino} />}
          {trazo.tipo === "zona" && trazo.puntos.length >= 3 && (
            <polyline points={camino([trazo.puntos[trazo.puntos.length - 1], trazo.puntos[0]])} fill="none" stroke={trazo.color} strokeWidth={2} strokeDasharray="5 5" {...fino} />
          )}
          {trazo.puntos.map((p, i) => (
            <circle key={i} cx={p[0] * ANCHO} cy={p[1] * alto} r={(i === 0 && trazo.tipo === "zona" && trazo.puntos.length >= 3 ? 8 : 5) * px}
              fill={i === 0 && trazo.tipo === "zona" && trazo.puntos.length >= 3 ? trazo.color : "#fff"} stroke={trazo.color} strokeWidth={2.2 * px} />
          ))}
        </g>
      )}

      {regla && regla.a && (
        <g className="regla">
          {regla.b && <polyline points={camino([regla.a, regla.b])} fill="none" stroke="#fff" strokeWidth={5} {...fino} />}
          {regla.b && <polyline points={camino([regla.a, regla.b])} fill="none" stroke={ROJO} strokeWidth={2.4} {...fino} />}
          {[regla.a, regla.b].filter(Boolean).map((p, i) => (
            <g key={i}>
              <circle cx={p[0] * ANCHO} cy={p[1] * alto} r={10 * px} fill={ROJO} stroke="#fff" strokeWidth={2 * px} />
              <text x={p[0] * ANCHO} y={p[1] * alto + 3.8 * px} textAnchor="middle" fontSize={11 * px} fontWeight="700" fill="#fff" fontFamily="inherit">{i + 1}</text>
            </g>
          ))}
          {regla.b && regla.dice && etiqueta(regla.dice, [(regla.a[0] + regla.b[0]) / 2, (regla.a[1] + regla.b[1]) / 2 - (18 * px) / alto], "#111827", "d")}
        </g>
      )}
    </svg>
  );
}
