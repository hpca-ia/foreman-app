import { useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { colors } from "../../theme/colors";
import { papelesPorRevisar, NO_ES_FACTURA } from "./papelDeLaTR.js";
import { revisarUnPapel } from "./papelesEnLaBase.js";

// «NOVA: REVISAR LOS PAPELES», arriba del resumen de las TR (Hernán,
// 15/12/2026: «NOVA en control revise y vea qué TR tienen factura y cuáles
// no»). Revisa de a dos, guarda cada uno apenas lo termina —se puede parar y
// seguir otro día— y al final dice cuántas eran facturas y cuántas no.

const DE_A = 2;
const CADA = 10; // cada cuántos se recarga la obra, para ver las TR al día

export default function RevisarLosPapeles({ facturas = [], onCambio = null }) {
  const pendientes = papelesPorRevisar(facturas);
  const [corriendo, setCorriendo] = useState(false);
  const [avance, setAvance] = useState(null);
  const parar = useRef(false);
  const vivo = useRef(true);
  useEffect(() => () => { vivo.current = false; parar.current = true; }, []);

  async function revisar() {
    const lista = pendientes;
    if (!lista.length) return;
    parar.current = false;
    setCorriendo(true);
    const a = { hechos: 0, total: lista.length, facturas: 0, sinFactura: 0, distintos: 0, otros: 0, fallaron: 0, ultimoError: "" };
    setAvance({ ...a });
    let i = 0;
    const uno = async () => {
      while (!parar.current && i < lista.length) {
        const doc = lista[i++];
        const r = await revisarUnPapel(doc).catch(e => ({ error: e.message }));
        if (r.error) { a.fallaron += 1; a.ultimoError = r.error; }
        else if (r.distinto) a.distintos += 1;
        else if (NO_ES_FACTURA.includes(r.papel.papel_es)) a.sinFactura += 1;
        else if (r.papel.papel_es === "otro") a.otros += 1;
        else a.facturas += 1;
        a.hechos += 1;
        if (!vivo.current) return;
        setAvance({ ...a });
        if (a.hechos % CADA === 0) onCambio?.();
      }
    };
    await Promise.all(Array.from({ length: Math.min(DE_A, lista.length) }, uno));
    if (!vivo.current) return;
    setCorriendo(false);
    onCambio?.();
  }

  if (!pendientes.length && !avance) {
    return <div className="papeles-revisados" style={{ fontSize: 11, color: colors.muted, marginBottom: 10 }}>NOVA ya revisó los papeles de todas las TR.</div>;
  }
  return (
    <div className="revisar-los-papeles" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", background: colors.bg,
      borderRadius: colors.radiusMd, padding: "8px 11px", marginBottom: 10 }}>
      {!corriendo ? (pendientes.length > 0 && (
        <button className="nova-revisar-papeles" onClick={revisar}
          style={{ display: "flex", alignItems: "center", gap: 6, border: `1px solid ${colors.brand}`, background: colors.surface, color: colors.brand,
            borderRadius: 14, padding: "5px 12px", cursor: "pointer", fontFamily: colors.font, fontSize: 12, fontWeight: 600 }}>
          <Sparkles size={13} /> NOVA: revisar los papeles
        </button>
      )) : (
        <button className="nova-parar" onClick={() => { parar.current = true; }}
          style={{ border: `1px solid ${colors.border}`, background: colors.surface, color: colors.inkSoft, borderRadius: 14,
            padding: "5px 12px", cursor: "pointer", fontFamily: colors.font, fontSize: 12, fontWeight: 600 }}>
          Parar
        </button>
      )}
      <div style={{ fontSize: 11.5, color: colors.inkSoft, flex: "1 1 240px" }}>
        {!avance ? (
          <>
            {pendientes.length} {pendientes.length === 1 ? "papel sin revisar" : "papeles sin revisar"}. NOVA mira qué es cada uno y, si es una
            factura electrónica, le pregunta al SRI. Lo que no sea factura queda propuesto: lo confirmás en cada TR.
          </>
        ) : (
          <span className="avance-de-la-revision">
            {corriendo ? `Revisando ${avance.hechos} de ${avance.total}…` : `NOVA revisó ${avance.hechos - avance.fallaron} de ${avance.total}.`}
            {` ${avance.facturas} ${avance.facturas === 1 ? "es factura" : "son facturas"} · ${avance.sinFactura} sin factura`}
            {avance.distintos ? ` · ${avance.distintos} no ${avance.distintos === 1 ? "coincide" : "coinciden"} con su documento` : ""}
            {avance.otros ? ` · ${avance.otros} sin saber qué ${avance.otros === 1 ? "es" : "son"}` : ""}
            {avance.fallaron ? ` · ${avance.fallaron} no se ${avance.fallaron === 1 ? "pudo" : "pudieron"} leer (${avance.ultimoError})` : ""}
            {!corriendo && pendientes.length ? ` Quedan ${pendientes.length}: se pueden revisar de nuevo.` : ""}
          </span>
        )}
      </div>
    </div>
  );
}
