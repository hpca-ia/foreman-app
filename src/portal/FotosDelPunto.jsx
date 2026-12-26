import { colors } from "../theme/colors";
import { FOTO_ENTERA } from "../modules/observaciones/entrega/fotoEntera";
import { mitadesDelPunto, paraVerEnGrande, sinFotoDice } from "../modules/observaciones/entrega/punchListDelCliente";

// LAS FOTOS DE UN PUNTO DEL PUNCH LIST, COMO LAS VE EL CLIENTE: GRANDES Y LADO A LADO.
//
// Hernán, 23/12/2026: «para que vean los avances y fotos grandes». Antes eran
// miniaturas de 72 puntos, las de antes y las de después juntas y sin nombre, y
// cada una se abría en otra pestaña.
//
// Ahora van como en la ficha del equipo: a la izquierda CÓMO ESTABA y a la
// derecha CÓMO QUEDÓ, la primera foto de cada lado grande y las demás chicas
// debajo. Tocar cualquiera las abre en grande sin salir de la página, y se pasa
// de una a otra: primero cómo estaba, después cómo quedó.
//
// El lado que no tiene foto lo dice —«Todavía sin foto»—: en un punto que no se
// terminó, eso es parte del avance. Un punto sin ninguna foto no dibuja nada.

const borde = `1px solid ${colors.border}`;
const sinMarco = { display: "block", width: "100%", padding: 0, border: "none", background: "none", cursor: "zoom-in", fontFamily: "inherit" };

/**
 * @param fotos   las del punto, como llegan al enlace: [{ id, url, momento }]
 * @param estado  el del punto (estadosDelPunto.js), para decir qué falta
 * @param punto   su número y su nombre: va al lado de la foto abierta en grande
 * @param onFoto  (fotos, indice) abre el visor de la página
 */
export default function FotosDelPunto({ fotos = [], estado = null, punto = "", onFoto }) {
  const mitades = mitadesDelPunto(fotos);
  if (!mitades.some(m => m.fotos.length)) return null;
  const todas = paraVerEnGrande(fotos, punto);
  const abrir = f => onFoto?.(todas, Math.max(0, todas.findIndex(x => x.id === f.id)));

  return (
    <div className="fotos-del-punto" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 8, marginTop: 9 }}>
      {mitades.map(m => (
        <div key={m.momento} className={m.clase} style={{ minWidth: 0 }}>
          <div style={{ fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, marginBottom: 4 }}>{m.dice.toUpperCase()}</div>
          {m.fotos.length > 0 ? (
            <>
              <button type="button" className="foto-grande" aria-label={`${m.dice}: ver la foto en grande`} onClick={() => abrir(m.fotos[0])} style={sinMarco}>
                <img src={m.fotos[0].url} alt={m.dice} loading="lazy"
                  style={{ display: "block", width: "100%", aspectRatio: "4 / 3", ...FOTO_ENTERA, borderRadius: 9, border: borde }} />
              </button>
              {m.fotos.length > 1 && (
                <div className="las-demas" style={{ display: "flex", gap: 5, flexWrap: "wrap", marginTop: 5 }}>
                  {m.fotos.slice(1).map((f, i) => (
                    <button key={f.id} type="button" aria-label={`${m.dice}: ver la foto ${i + 2} en grande`} onClick={() => abrir(f)} style={{ ...sinMarco, width: "auto" }}>
                      <img src={f.url} alt="" loading="lazy" style={{ display: "block", width: 54, height: 54, ...FOTO_ENTERA, borderRadius: 7, border: borde }} />
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="sin-foto" style={{ aspectRatio: "4 / 3", display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", padding: 6, boxSizing: "border-box",
              border: `1px dashed ${colors.border}`, borderRadius: 9, fontSize: 11.5, color: colors.muted, background: colors.bg }}>
              {sinFotoDice(m.momento, estado)}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
