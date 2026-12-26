import { useState, useEffect, useCallback, useRef } from "react";
import { MapPin, PenLine } from "lucide-react";
import { colors } from "../../../theme/colors";
import { FOTO_ENTERA } from "../entrega/fotoEntera";
import Button from "../../../components/ui/Button";
import { dondeEstaLaObservacion, documentoParaVer } from "./datosDePlanos";
import VisorDePlano from "./VisorDePlano";

// EN LA OBSERVACIÓN ABIERTA DE LA LISTA (CDE): dónde está en el plano, y
// dibujar sobre sus fotos.
//
// «Ver en el plano» abre el documento en la revisión donde está marcada, con
// ella elegida. «Dibujar sobre una foto» abre la foto para marcar encima con
// las mismas herramientas que un plano.

export default function EnElPlano({ observacion, fotos = [], enlaces = {}, lead, users = [], quien, entra = false, editable = false, verAnteriores = true, onCambio }) {
  const [donde, setDonde] = useState(null);
  const [abriendo, setAbriendo] = useState(false);
  const [plano, setPlano] = useState(null);
  const [eligiendo, setEligiendo] = useState(false);
  const [fotoAbierta, setFotoAbierta] = useState(null);
  const [aviso, setAviso] = useState("");
  const huboCambio = useRef(false);

  const obsId = observacion.id;
  const cargar = useCallback(async () => { setDonde(await dondeEstaLaObservacion(obsId)); }, [obsId]);
  useEffect(() => { cargar(); }, [cargar]);

  async function verEnElPlano() {
    setAbriendo(true); setAviso("");
    const doc = await documentoParaVer(lead.id, donde.documento.id);
    setAbriendo(false);
    if (!doc) { setAviso("No se pudo abrir el plano."); return; }
    setPlano({ documento: doc, rondaId: donde.rondaId });
  }

  function cerrar() {
    setPlano(null); setFotoAbierta(null);
    cargar();
    if (huboCambio.current) { huboCambio.current = false; onCambio?.(); }
  }
  const alCambiar = () => { huboCambio.current = true; };

  const conEnlace = fotos.filter(f => enlaces[f.id]);
  const conDibujos = conEnlace.filter(f => donde?.dibujosEnFotos?.[f.id] > 0).length;
  if (!donde || (!donde.documento && !conEnlace.length)) return null;

  return (
    <div className="en-el-plano" style={{ marginBottom: 8 }}>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        {donde.documento && (
          <Button variant="outline" size="sm" disabled={abriendo} onClick={verEnElPlano}>
            <MapPin size={12} /> {abriendo ? "Abriendo…" : `Ver en el plano ${donde.documento.codigo}${donde.numero ? ` · N° ${donde.numero}` : ""}`}
          </Button>
        )}
        {!!conEnlace.length && entra && (
          <Button variant="outline" size="sm" onClick={() => (conEnlace.length === 1 ? setFotoAbierta(conEnlace[0]) : setEligiendo(e => !e))}>
            <PenLine size={12} /> Dibujar sobre una foto{conDibujos ? ` · ${conDibujos} con dibujos` : ""}
          </Button>
        )}
        {aviso && <span role="alert" style={{ fontSize: 11.5, color: colors.warning }}>{aviso}</span>}
      </div>
      {eligiendo && conEnlace.length > 1 && (
        <div style={{ marginTop: 6 }}>
          <div style={{ fontSize: 11, color: colors.inkSoft, marginBottom: 4 }}>¿Sobre cuál?</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {conEnlace.map(f => (
              <button key={f.id} aria-label="Dibujar sobre esta foto" onClick={() => { setEligiendo(false); setFotoAbierta(f); }}
                style={{ position: "relative", padding: 0, border: "none", background: "none", cursor: "pointer" }}>
                <img src={enlaces[f.id]} alt="" style={{ width: 64, height: 64, ...FOTO_ENTERA, borderRadius: 6, border: `1px solid ${colors.border}`, display: "block" }} />
                {donde.dibujosEnFotos?.[f.id] > 0 && (
                  <span style={{ position: "absolute", right: 3, bottom: 3, background: colors.brand, color: "#fff", borderRadius: 8, padding: "1px 5px", fontSize: 9.5, fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 2 }}>
                    <PenLine size={9} /> {donde.dibujosEnFotos[f.id]}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {plano && (
        <VisorDePlano lead={lead} documento={plano.documento} users={users} quien={quien} entra={entra} editable={editable} verAnteriores={verAnteriores}
          observacionInicial={obsId} rondaInicial={plano.rondaId} onCerrar={cerrar} onCambio={alCambiar} />
      )}
      {fotoAbierta && (
        <VisorDePlano lead={lead} foto={fotoAbierta} observacionDeLaFoto={observacion} users={users} quien={quien} entra={entra} editable={editable}
          onCerrar={cerrar} onCambio={alCambiar} />
      )}
    </div>
  );
}
