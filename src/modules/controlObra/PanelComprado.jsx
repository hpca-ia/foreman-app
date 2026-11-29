import { useEffect, useState, useCallback, useMemo } from "react";
import { AlertTriangle, ChevronDown, ChevronRight, HardHat } from "lucide-react";
import { colors } from "../../theme/colors";
import Traza from "../../components/Traza";
import { inputStyle } from "../../components/ui/Input";
import RevisionLectura from "./RevisionLectura";
import { fmt } from "./calculos";
import { agrupar, conIva, claveDe, dotacionContraPersonal, facturasPorLeer } from "./itemsComprados";
import { renglonesDeObra, personalDeObra } from "./renglones";
import { loQueSeBusco } from "./buscarComprado.js";

// Si la base no contesta, se dice: «Cargando…» para siempre no deja hacer nada
// (Hernán, 28/11/2026: «no abre, se queda pensando»).
const ESPERA_MAXIMA = 20000;
const conTope = p => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("La base no contestó en 20 segundos.")), ESPERA_MAXIMA))]);

// Qué se compró en la obra, sumado, y la dotación contra la gente.
//
// Es la primera pieza de la bodega: lo que se compró. Contesta "¿cuántos
// cascos llevamos?" sin abrir sesenta PDFs, y avisa cuando lo comprado no
// tiene que ver con la gente que hay: diez trabajadores y veintitrés cascos
// es una pregunta que alguien tiene que hacer.
//
// Lee las facturas de planilla y las de caja chica por igual: las dos son
// filas de obra_facturas. Las que ya estaban cargadas antes de que esto
// existiera se leen con el botón de arriba, una por una.

const dia = f => (f ? new Date(`${String(f).slice(0, 10)}T12:00:00`).toLocaleDateString("es-EC", { day: "numeric", month: "short", year: "2-digit" }) : "");
const num = v => (Math.round(v * 100) / 100).toLocaleString("es-EC");
const caja = { background: "#fff", border: `1px solid ${colors.border}`, borderRadius: 10, padding: "12px 14px", marginBottom: 12 };

export default function PanelComprado({ obra, facturas = [], onCambio , anuladas = []}) {
  // Los renglones como vienen de la base; los de un documento anulado no
  // cuentan (migración 204): lo que se anuló no se compró dos veces.
  const [renglonesLeidos, setRenglones] = useState([]);
  const idsAnuladas = anuladas.map(f => f.id).join(",");
  const renglones = useMemo(() => {
    if (!idsAnuladas) return renglonesLeidos;
    const fuera = new Set(idsAnuladas.split(",").map(Number));
    return renglonesLeidos.filter(r => !fuera.has(Number(r.factura_id)));
  }, [renglonesLeidos, idsAnuladas]);
  const [sinTablas, setSinTablas] = useState(false);
  const [gente, setGente] = useState({ total: 0, activos: 0 });
  const [cargando, setCargando] = useState(true);
  const [abierta, setAbierta] = useState(null);       // familia abierta
  const [buscar, setBuscar] = useState("");
  const [error, setError] = useState("");

  const cargar = useCallback(async () => {
    setError("");
    try {
      const [r, p] = await conTope(Promise.all([renglonesDeObra(obra.id), personalDeObra(obra.lead_id)]));
      setRenglones(r.renglones); setSinTablas(r.sinTablas); setGente(p);
    } catch (e) {
      setError(e?.message || "No se pudo leer lo comprado.");
    }
    setCargando(false);
  }, [obra.id, obra.lead_id]);
  useEffect(() => { cargar(); }, [cargar]);

  const porId = useMemo(() => new Map(facturas.map(f => [String(f.id), f])), [facturas]);
  // CON IVA, cada renglón con su tarifa: es como lo cuenta el control y lo
  // que salió de la caja. Sin IVA, esta pantalla y el control nunca cuadran.
  const valorados = useMemo(() => conIva(renglones, facturas), [renglones, facturas]);
  const grupos = useMemo(() => agrupar(valorados), [valorados]);
  const dotacion = useMemo(() => dotacionContraPersonal(grupos, gente.total), [grupos, gente.total]);
  const porLeer = facturasPorLeer(facturas);
  const buscado = useMemo(() => loQueSeBusco(valorados, buscar), [valorados, buscar]);
  const visibles = useMemo(() => {
    const q = claveDe(buscar);
    if (!q) return grupos;
    return grupos.filter(g => g.variantes.some(v => q.split(" ").every(p => v.clave.includes(p))));
  }, [grupos, buscar]);

  if (cargando) return <div style={{ textAlign: "center", color: colors.muted, padding: "30px 0", fontSize: 12.5 }}>Cargando…</div>;
  if (error) {
    return (
      <div style={{ ...caja, fontSize: 12.5, color: colors.danger }}>
        No se pudo abrir «Qué se compró»: {error}{" "}
        <button onClick={() => { setCargando(true); cargar(); }}
          style={{ background: "none", border: "none", padding: 0, color: colors.brand, cursor: "pointer", textDecoration: "underline", fontFamily: colors.font, fontSize: 12.5 }}>
          Volver a intentar
        </button>
      </div>
    );
  }
  if (sinTablas) return <div style={{ ...caja, color: colors.warning, fontSize: 12.5 }}>Falta correr la migración 127 para ver lo que se compró.</div>;

  return (
    <div style={{ maxWidth: 900 }}>
      {/* CUÁNTO ESTÁ LEÍDO. Una suma sobre la mitad de los documentos parece
          una suma completa; hay que decir sobre cuántos se hizo. */}
      <RevisionLectura facturas={facturas} onLeido={async () => { await cargar(); onCambio?.(); }} />

      {/* LA DOTACIÓN CONTRA LA GENTE. */}
      {dotacion.length > 0 && (
        <div style={caja}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 600, marginBottom: 8 }}>
            <HardHat size={14} /> Dotación contra la gente
            <span style={{ fontWeight: 400, color: colors.muted }}>
              · {gente.total
                ? `${gente.total} ${gente.total === 1 ? "persona pasó" : "personas pasaron"} por la obra (${gente.activos} hoy)`
                : "no hay trabajadores cargados en Mano de obra: no hay contra qué comparar"}
            </span>
          </div>
          {dotacion.map(d => {
            const alerta = d.de_mas > 0;
            return (
              <div key={d.nombre} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 8px", borderRadius: 6, fontSize: 12.5,
                background: alerta ? colors.dangerSoft : "transparent", marginBottom: 2 }}>
                {alerta ? <AlertTriangle size={13} color={colors.danger} /> : <span style={{ width: 13 }} />}
                <span style={{ width: 90, fontWeight: 600 }}>{d.nombre}</span>
                <span style={{ flex: 1 }}>
                  {num(d.cantidad)} comprados
                  {gente.total > 0 && <span style={{ color: colors.muted }}> · se esperan {d.esperado}{d.porPersona > 1 ? ` (${d.porPersona} por persona)` : ""}</span>}
                </span>
                {alerta && <strong style={{ color: colors.danger }}>{num(d.de_mas)} de más</strong>}
                <span style={{ width: 80, textAlign: "right", color: colors.inkSoft }}>${fmt(d.total)}</span>
              </div>
            );
          })}
          {dotacion.some(d => d.de_mas > 0) && (
            <div style={{ fontSize: 11, color: colors.muted, marginTop: 6, lineHeight: 1.5 }}>
              De más no quiere decir robado: puede ser reposición, o gente de un subcontratista que no está en la nómina.
              Es la pregunta que hay que hacerle al residente.
            </div>
          )}
        </div>
      )}

      {/* TODO LO COMPRADO, por familia. */}
      <div style={caja}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600, flex: 1 }}>
            Qué se compró <span style={{ fontWeight: 400, color: colors.muted, fontSize: 11.5 }}>· valores con IVA</span>
          </div>
          <input value={buscar} onChange={e => setBuscar(e.target.value)} placeholder="Buscar: casco, cemento, cuerda…"
            style={{ ...inputStyle, width: 220, fontSize: 12 }} />
        </div>
        {/* LO BUSCADO, SUMADO: solo los renglones que lo dicen, no la familia
            entera. «Pases impersonales» no suma los provisorios. */}
        {buscado && (
          <div className="lo-buscado" style={{ background: colors.brandSoft, borderRadius: 8, padding: "8px 10px", marginBottom: 8, fontSize: 12.5, color: colors.ink }}>
            {buscado.renglones.length ? (
              <>
                <strong>«{buscar.trim()}»</strong>: {num(buscado.cantidad)} {buscado.unidad} en {buscado.renglones.length}{" "}
                {buscado.renglones.length === 1 ? "renglón" : "renglones"} de {buscado.facturas} {buscado.facturas === 1 ? "factura" : "facturas"} ·{" "}
                <strong>${fmt(buscado.total)}</strong>
                <span style={{ color: colors.muted }}> · {buscado.renglones.filter(r => porId.get(String(r.factura_id))?.origen === "caja_chica").length} de caja chica</span>
              </>
            ) : (
              <>Ningún renglón leído dice «{buscar.trim()}». Busca lo que está escrito en las facturas (por ejemplo «almuerzo» o «alimentación»).</>
            )}
          </div>
        )}
        {!grupos.length && (
          <div style={{ fontSize: 12, color: colors.muted, padding: "10px 0" }}>
            Todavía no hay renglones leídos. {porLeer.length ? "Apretá “Leer los que faltan”." : ""}
          </div>
        )}
        {visibles.map(g => {
          const abierto = abierta === g.familia;
          return (
            <div key={g.familia} style={{ borderTop: `1px solid ${colors.border}` }}>
              <button onClick={() => setAbierta(abierto ? null : g.familia)}
                style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", padding: "8px 2px", border: "none",
                  background: "transparent", cursor: "pointer", fontFamily: colors.font, fontSize: 12.5, textAlign: "left", color: colors.ink }}>
                {abierto ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                <span style={{ flex: 1, fontWeight: 600, textTransform: "capitalize" }}>{g.familia}</span>
                <span style={{ width: 120, textAlign: "right" }}>{num(g.cantidad)} {g.unidad}</span>
                <span style={{ width: 90, textAlign: "right", color: colors.muted, fontSize: 11.5 }}>{g.facturas} {g.facturas === 1 ? "factura" : "facturas"}</span>
                <span style={{ width: 90, textAlign: "right", fontWeight: 600 }}>${fmt(g.total)}</span>
              </button>
              {abierto && g.variantes.map(v => (
                <div key={v.clave} style={{ padding: "2px 0 8px 22px" }}>
                  <div style={{ display: "flex", fontSize: 12, color: colors.inkSoft }}>
                    <span style={{ flex: 1 }}>{v.descripcion}</span>
                    <span style={{ width: 120, textAlign: "right" }}>{num(v.cantidad)} {v.unidad}</span>
                    <span style={{ width: 90 }} />
                    <span style={{ width: 90, textAlign: "right" }}>${fmt(v.total)}</span>
                  </div>
                  {valorados.filter(r => (r.clave || claveDe(r.descripcion)) === v.clave).map(r => {
                    const f = porId.get(String(r.factura_id));
                    return (
                      <div key={r.id} style={{ display: "flex", fontSize: 11, color: colors.muted, paddingLeft: 12 }}>
                        <span style={{ flex: 1 }}>
                          {dia(f?.fecha)} · {f?.razon_social || "Sin proveedor"} {f?.numero_factura ? `· ${f.numero_factura}` : ""}
                          {f?.origen === "caja_chica" && !f?._traza ? " · caja chica" : ""}
                          {f?._traza && <Traza t={f._traza} estilo={{ marginLeft: 6, verticalAlign: "middle" }} />}
                        </span>
                        <span style={{ width: 120, textAlign: "right" }}>{num(Number(r.cantidad))} {r.unidad}</span>
                        <span style={{ width: 90 }} />
                        <span style={{ width: 90, textAlign: "right" }}>${fmt(Number(r.total))}</span>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
