import { useState, useEffect, useRef, useCallback } from "react";
import { X, ChevronLeft, ChevronRight, PencilRuler, Check } from "lucide-react";
import { colors } from "../../../theme/colors";
import Button from "../../../components/ui/Button";
import { abrirPlano } from "../../observaciones/planos/dibujoDePlano";
import { fechaYHora, finalDice } from "../reglas";
import CapaDeMateriales from "./CapaDeMateriales";
import { compararLoPasado, aplicarLoPasado, descartarLoPasado } from "./datosDelPlano";
import { colorDe } from "./medicion";
import { vale, esPasada, loQueCambio, cambiosDice, filasDeLaComparacion, cuantosCambianDice, faltanEscalasDice, hojasParaPasar, noPasanDice, hojasQueNoMidenIgual, enLasHojasDice } from "./versiones";

// CUANDO LLEGA UNA VERSIÓN NUEVA DEL PLANO: EL ANTES Y EL DESPUÉS.
//
// El dibujo 7, que Hernán aprobó el 28/12/2026: «Nada cambia solo: primero se
// ve cuánto cambia». Se llega acá después de «Pasar lo marcado a la rev. N»:
// las mismas formas ya están sobre la hoja nueva, pero todavía no cuentan.
//
//   · LADO A LADO: la versión donde está marcado hoy y la que llegó, hoja por
//     hoja, cada una con lo suyo. En la nueva, la forma que una persona ya
//     corrigió dice «cambió»; la que se marcó ahí, «nueva»; y en la anterior,
//     la que del otro lado ya no está.
//   · ANTES DE APLICAR: de cada material, lo que mide con una y con la otra, y
//     cuánto cambia. Lo calcula la base, con la cuenta que después aplica.
//   · «APLICAR LA REV. N» hace que la cantidad salga de la nueva. «SEGUIR CON
//     LA REV. ANTERIOR» no toca nada: lo pasado queda guardado.
//
// FOREMAN no adivina qué cambió en el dibujo: las formas que se movieron las
// corrige una persona, con «Corregir en la rev. N». El presupuesto no se toca.

/** A cuántos píxeles de ancho se dibuja cada hoja acá: van dos a la vez, y chicas. */
const ANCHO_LADO_A_LADO = 1400;
/** Más angosto que esto (el teléfono), las dos versiones van una debajo de la otra. */
const ANGOSTO = 760;
const mismo = (a, b) => a != null && b != null && String(a) === String(b);
const rev = r => String(r?.revision ?? "").trim();

const tarjeta = { background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd };
const chico = { fontSize: 11.5, color: colors.inkSoft, lineHeight: 1.5 };
const rotulo = { fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.6 };
const numero = { fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };

/** El color de «cuánto cambia»: lo que no se puede comparar avisa; lo que queda igual va apagado. */
const colorDelCambio = cambia => (cambia.signo == null ? colors.warning : cambia.signo === 0 ? colors.muted : colors.ink);

/** De qué material es el renglón, con lo que hay que saber de él antes de aplicar. */
function QueMaterial({ fila }) {
  const { material } = fila;
  return (
    <span style={{ display: "flex", gap: 7, alignItems: "flex-start" }}>
      <span style={{ width: 11, height: 11, borderRadius: "50%", background: colorDe(material), flexShrink: 0, marginTop: 3 }} />
      <span style={{ minWidth: 0, fontSize: 12.5, color: colors.ink }}>
        <b style={{ color: colors.brand, fontSize: 11 }}>{material?.codigo || "Material"}</b>{" "}
        <span style={{ overflowWrap: "anywhere" }}>{material?.nombre || ""}</span>
        {fila.laFinalNoCambia && <span className="la-final-no-cambia" style={{ display: "block", ...chico, fontSize: 11 }}>Su cantidad final es la escrita a mano ({finalDice(material)}): no cambia.</span>}
        {fila.enOtros && <span className="en-otros-planos" style={{ display: "block", ...chico, fontSize: 11, color: colors.muted }}>También está marcado en otros planos: va el total del material.</span>}
      </span>
    </span>
  );
}

/** Una versión del plano con lo marcado encima. La hoja va entera, sin recortar. */
function Lado({ titulo, bajada, dibujo, marcas, materiales, senales, codigo, hoja }) {
  const caja = useRef(null);
  const [ancho, setAncho] = useState(0);
  const [proporcion, setProporcion] = useState(0);
  const medir = useCallback(() => { if (caja.current) setAncho(caja.current.clientWidth || 0); }, []);
  useEffect(() => {
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, [medir]);
  useEffect(() => { setProporcion(0); }, [dibujo?.src]);

  return (
    <div className="lado-de-la-version" style={{ flex: "1 1 0", minWidth: 0 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap", marginBottom: 5 }}>
        <b style={{ fontSize: 13, color: colors.ink, letterSpacing: 0.3 }}>{titulo}</b>
        <span style={{ fontSize: 11.5, color: colors.inkSoft }}>{bajada}</span>
      </div>
      <div ref={caja} className="hoja-de-la-version" style={{ position: "relative", background: "#fff", border: `1px solid ${colors.border}`, borderRadius: 8, overflow: "hidden", minHeight: 120 }}>
        {dibujo?.src ? (
          <>
            <img src={dibujo.src} alt={`${codigo}, ${titulo.toLowerCase()}, hoja ${hoja}`} draggable={false}
              onLoad={e => { const im = e.currentTarget; if (im.naturalWidth > 0) setProporcion(im.naturalHeight / im.naturalWidth); medir(); }}
              style={{ width: "100%", display: "block" }} />
            {proporcion > 0 && <CapaDeMateriales marcas={marcas} materiales={materiales} proporcion={proporcion} ancho={ancho} senales={senales} />}
          </>
        ) : (
          <div className="sin-hoja" style={{ padding: "44px 16px", textAlign: "center", fontSize: 12.5, color: colors.inkSoft, lineHeight: 1.5 }}>{dibujo?.dice || "Dibujando…"}</div>
        )}
      </div>
    </div>
  );
}

/**
 * @param documento      el plano, con sus revisiones
 * @param versiones      lo que da `versionesDelPlano`: { origen, destino, vigente }
 * @param pasada         la pasada abierta: de qué versión a cuál, quién y cuándo
 * @param marcas         las del plano: las que valen (versión anterior) y las pasadas (versión nueva)
 * @param escalas        las del plano, de las dos versiones
 * @param materiales     { [id]: material }
 * @param puede          si esta persona puede marcar (entra al proyecto)
 * @param verAnteriores  si su cargo ve las versiones anteriores de un documento
 * @param hojaInicial    la hoja que se estaba viendo
 * @param onCorregir     (hoja, conLaEscala) => void: abre el plano para corregir lo pasado, sobre la versión nueva; `conLaEscala`, ya con la regla en la mano
 * @param onListo        ("aplicada" | "descartada") => Promise: se aplicó o se descartó
 * @param onCerrar       () => void: «Seguir con la rev. anterior»; no toca nada
 */
export default function VersionNueva({ documento, versiones, pasada, marcas = [], escalas = [], materiales = {}, quien, puede = false, verAnteriores = true, hojaInicial = 1, onCorregir, onListo, onCerrar }) {
  const { origen, destino, vigente } = versiones;
  const deRev = rev(origen), aRev = rev(destino);
  const valen = marcas.filter(vale), pasadas = marcas.filter(esPasada);
  const cambio = loQueCambio(marcas);

  const [comparacion, setComparacion] = useState(null);
  const [planos, setPlanos] = useState({ de: null, a: null });
  const [dibujos, setDibujos] = useState({ de: null, a: null });
  const [hoja, setHoja] = useState(() => (cambio.hojas.includes(Number(hojaInicial)) ? Number(hojaInicial) : cambio.hojas[0] || 1));
  const [confirma, setConfirma] = useState("");
  const [haciendo, setHaciendo] = useState("");
  const [aviso, setAviso] = useState("");
  const [angosto, setAngosto] = useState(() => window.innerWidth < ANGOSTO);

  useEffect(() => {
    const medir = () => setAngosto(window.innerWidth < ANGOSTO);
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, []);

  // El antes y el después de cada material: lo dice la base.
  const documentoId = documento.id;
  useEffect(() => {
    let sigue = true;
    compararLoPasado(documentoId).then(r => { if (sigue) setComparacion(r.error ? { error: r.error } : r.comparacion || { materiales: [], faltan_escalas: [] }); });
    return () => { sigue = false; };
  }, [documentoId]);

  // Las dos versiones se abren una vez; al irse de acá, se cierran.
  const origenRef = useRef(origen), destinoRef = useRef(destino);
  origenRef.current = origen; destinoRef.current = destino;
  const origenId = origen?.id ?? null, destinoId = destino?.id ?? null;
  // La nueva la ve cualquiera que vea el plano, salvo que ya tampoco sea la vigente (llegó otra mientras tanto).
  const veLaNueva = verAnteriores || mismo(destino?.id, vigente?.id);
  useEffect(() => {
    let sigue = true;
    const abiertos = [];
    const abrir = async (lado, revision, laVe) => {
      const p = !revision ? { error: "No se encontró esa versión del plano." }
        : !laVe ? { error: `Tu cargo no ve la rev. ${rev(revision)} en Documentos.` }
        : await abrirPlano(revision);
      if (!sigue) { p.cerrar?.(); return; }
      if (!p.error) abiertos.push(p);
      setPlanos(x => ({ ...x, [lado]: p }));
    };
    setPlanos({ de: null, a: null });
    abrir("de", origenRef.current, verAnteriores);
    abrir("a", destinoRef.current, veLaNueva);
    return () => { sigue = false; abiertos.forEach(p => p.cerrar?.()); };
  }, [origenId, destinoId, verAnteriores, veLaNueva]);

  // La hoja que se mira, de cada lado.
  useEffect(() => {
    let sigue = true;
    const dibujar = async (lado, plano, cual) => {
      if (!plano) return;
      if (plano.error) { setDibujos(x => ({ ...x, [lado]: { dice: plano.error } })); return; }
      if (hoja > (plano.hojas || 1)) { setDibujos(x => ({ ...x, [lado]: { dice: `La rev. ${cual} no tiene la hoja ${hoja}.` } })); return; }
      setDibujos(x => ({ ...x, [lado]: null }));
      try {
        const d = await plano.hoja(hoja, ANCHO_LADO_A_LADO);
        if (sigue) setDibujos(x => ({ ...x, [lado]: d }));
      } catch {
        if (sigue) setDibujos(x => ({ ...x, [lado]: { dice: "No se pudo dibujar esta hoja." } }));
      }
    };
    dibujar("de", planos.de, deRev);
    dibujar("a", planos.a, aRev);
    return () => { sigue = false; };
  }, [planos.de, planos.a, hoja, deRev, aRev]);

  const hojas = Math.max(planos.de?.hojas || 1, planos.a?.hojas || 1, ...cambio.hojas, 1);
  const anulada = !!destino?.anulada_at;
  const llegoOtra = !anulada && !!vigente && !!destino && !mismo(vigente.id, destino.id);
  const faltan = comparacion?.faltan_escalas || [];
  // Donde la escala no pasó sola, las formas pueden haber quedado corridas.
  const noMidenIgual = hojasQueNoMidenIgual(escalas, pasada, marcas);
  // Lo marcado en una hoja que la versión nueva no tiene: no tiene dónde ir.
  const noPasan = planos.a && !planos.a.error ? hojasParaPasar(valen, [], planos.a.hojas || 1).noPasan : [];
  const filas = comparacion && !comparacion.error ? filasDeLaComparacion(comparacion, materiales) : [];
  const sePuedeAplicar = puede && !!comparacion && !comparacion.error && !faltan.length && !anulada && !!destino;
  // Corregir es abrir la versión nueva: hace falta poder verla.
  const sePuedeCorregir = puede && !anulada && !!destino && veLaNueva;
  const ocupado = !!haciendo;

  // Del lado de la anterior se señala lo que ya no está en la nueva; del lado de la nueva, lo corregido y lo nuevo.
  const senalesDe = Object.fromEntries([...cambio.quitadas].map(id => [id, "ya no está"]));
  const senalesA = Object.fromEntries([...[...cambio.cambiaron].map(id => [id, "cambió"]), ...[...cambio.nuevas].map(id => [id, "nueva"])]);
  const sinAnulados = m => materiales[m.material_id]?.estado !== "anulado";
  const deLaHoja = lista => lista.filter(m => m.hoja === hoja && sinAnulados(m));

  async function hacer(que) {
    setConfirma(""); setAviso(""); setHaciendo(que);
    const r = que === "aplicar"
      ? await aplicarLoPasado({ documentoId: documento.id, revisionId: destino?.id ?? pasada?.a_revision_id }, quien)
      : await descartarLoPasado({ documentoId: documento.id, revisionId: destino?.id ?? pasada?.a_revision_id }, quien);
    if (r.error) { setAviso(r.error); setHaciendo(""); return; }
    // Queda «Aplicando…» hasta que el plano se vuelve a leer: no se toca dos veces.
    await onListo?.(que === "aplicar" ? "aplicada" : "descartada");
  }

  return (
    <div className="version-nueva-del-plano" role="dialog" aria-label={`Versión nueva del plano ${documento.codigo}: antes y después`}
      style={{ position: "fixed", inset: 0, zIndex: 1000, background: colors.bg, overflow: "auto", fontFamily: colors.font }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", background: colors.surface, borderBottom: `1px solid ${colors.border}`, position: "sticky", top: 0, zIndex: 2, flexWrap: "wrap" }}>
        <Button variant="secondary" size="sm" disabled={ocupado} onClick={onCerrar}><X size={13} /> Cerrar</Button>
        <div style={{ flex: 1, minWidth: 150 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: colors.brand }}>{documento.codigo} · versión nueva del plano</div>
          <div style={{ fontSize: 13, fontWeight: 600, color: colors.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{documento.titulo}</div>
        </div>
      </div>

      <div style={{ maxWidth: 1180, margin: "0 auto", padding: "12px 12px 40px" }}>
        <div className="se-paso-y-no-cuenta" role="status" style={{ background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: colors.radiusMd, padding: "10px 13px", color: colors.warning, fontSize: 12.5, lineHeight: 1.55 }}>
          <b>{documento.codigo}: lo marcado se pasó a la rev. {aRev}, y todavía no cuenta.</b>{" "}
          La cantidad final sigue saliendo de la rev. {deRev} hasta que alguien aplique la nueva.
          {pasada?.pasada_nombre && <span style={{ color: colors.inkSoft }}> Lo pasó {pasada.pasada_nombre}{pasada.pasada_at ? ` el ${fechaYHora(pasada.pasada_at)}` : ""}.</span>}
        </div>

        {anulada && (
          <div className="version-anulada" role="alert" style={{ ...tarjeta, borderColor: colors.dangerBorder, background: colors.dangerSoft, color: colors.danger, padding: "9px 13px", fontSize: 12.5, lineHeight: 1.5, marginTop: 8 }}>
            <b>La rev. {aRev} se anuló en Documentos:</b> lo pasado ya no se puede aplicar. Descartalo para seguir marcando sobre la rev. {deRev}.
          </div>
        )}
        {llegoOtra && (
          <div className="llego-otra" role="status" style={{ ...tarjeta, padding: "9px 13px", fontSize: 12.5, lineHeight: 1.5, color: colors.inkSoft, marginTop: 8 }}>
            <b style={{ color: colors.ink }}>Mientras tanto, la vigente pasó a ser la rev. {rev(vigente)}.</b> Podés aplicar la rev. {aRev} y después pasar lo marcado a la {rev(vigente)}, o descartar lo pasado y pasarlo directo.
          </div>
        )}
        {!!noPasan.length && (
          <div className="no-pasan" role="status" style={{ ...tarjeta, borderColor: colors.warningBorder, padding: "9px 13px", fontSize: 12.5, lineHeight: 1.5, color: colors.warning, marginTop: 8 }}>
            <b>La rev. {aRev} tiene {planos.a.hojas === 1 ? "una sola hoja" : `${planos.a.hojas} hojas`}:</b> {noPasanDice(noPasan)} no {noPasan.reduce((s, x) => s + x.marcas, 0) === 1 ? "tiene" : "tienen"} dónde ir. Si aplicás, {noPasan.reduce((s, x) => s + x.marcas, 0) === 1 ? "deja" : "dejan"} de contar.
          </div>
        )}

        {!!noMidenIgual.length && !anulada && (
          <div className="no-miden-igual" role="status" style={{ ...tarjeta, borderColor: colors.warningBorder, padding: "9px 13px", fontSize: 12.5, lineHeight: 1.5, color: colors.warning, marginTop: 8 }}>
            <b>{enLasHojasDice(noMidenIgual)}, la rev. {aRev} no mide igual que la rev. {deRev}</b> (o es una imagen, que no dice cuánto mide). Las formas se pusieron en el mismo lugar de la hoja y pueden haber quedado corridas: miralas y corregilas antes de aplicar.
          </div>
        )}

        {/* Las dos versiones, hoja por hoja. */}
        <div style={{ ...tarjeta, padding: 12, marginTop: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 9 }}>
            <span style={{ ...rotulo, flex: 1, minWidth: 120 }}>{angosto ? "LAS DOS VERSIONES" : "LAS DOS VERSIONES, LADO A LADO"}</span>
            {hojas > 1 && (
              <span className="hojas-de-la-comparacion" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                <button aria-label="Hoja anterior" disabled={hoja <= 1} onClick={() => setHoja(h => Math.max(1, h - 1))}
                  style={{ background: "#fff", border: `1px solid ${colors.border}`, borderRadius: 8, padding: "5px 7px", cursor: "pointer", display: "inline-flex", color: colors.inkSoft }}><ChevronLeft size={14} /></button>
                <span style={{ fontSize: 12, color: colors.inkSoft, whiteSpace: "nowrap" }}>Hoja {hoja} de {hojas}</span>
                <button aria-label="Hoja siguiente" disabled={hoja >= hojas} onClick={() => setHoja(h => Math.min(hojas, h + 1))}
                  style={{ background: "#fff", border: `1px solid ${colors.border}`, borderRadius: 8, padding: "5px 7px", cursor: "pointer", display: "inline-flex", color: colors.inkSoft }}><ChevronRight size={14} /></button>
              </span>
            )}
          </div>
          {hojas > 1 && cambio.hojas.length > 0 && (
            <div className="hojas-con-algo" style={{ ...chico, marginBottom: 8 }}>
              Hay algo marcado en {cambio.hojas.length === 1 ? "la hoja" : "las hojas"}{" "}
              {cambio.hojas.map((h, i) => (
                <span key={h}>
                  {i > 0 && (i === cambio.hojas.length - 1 ? " y " : ", ")}
                  <button onClick={() => setHoja(h)} aria-pressed={h === hoja}
                    style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font, fontSize: 11.5, fontWeight: 700, color: h === hoja ? colors.ink : colors.brand, textDecoration: h === hoja ? "none" : "underline" }}>{h}</button>
                </span>
              ))}.
            </div>
          )}
          <div className="lado-a-lado" style={{ display: "flex", gap: 12, flexDirection: angosto ? "column" : "row" }}>
            <Lado titulo={`REV. ${deRev}`} bajada="donde está marcado hoy" dibujo={dibujos.de} marcas={deLaHoja(valen)} materiales={materiales} senales={senalesDe} codigo={documento.codigo} hoja={hoja} />
            <Lado titulo={`REV. ${aRev}`} bajada="la que llegó" dibujo={dibujos.a} marcas={deLaHoja(pasadas)} materiales={materiales} senales={senalesA} codigo={documento.codigo} hoja={hoja} />
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 10 }}>
            <span className="que-cambio" style={{ ...chico, flex: "1 1 260px" }}>
              <b style={{ color: colors.ink }}>En todo el plano: {cambiosDice(cambio)}.</b>{" "}
              FOREMAN puso las mismas formas sobre la hoja nueva, con la misma escala donde la hoja mide igual. No adivina qué cambió en el dibujo: las que se movieron las corregís vos.
            </span>
            {sePuedeCorregir && (
              <Button variant="outline" size="md" disabled={ocupado} onClick={() => onCorregir?.(hoja)}><PencilRuler size={14} /> Corregir en la rev. {aRev}</Button>
            )}
          </div>
        </div>

        {/* Antes de aplicar: el antes y el después de cada material. */}
        <div className="antes-de-aplicar" style={{ ...tarjeta, padding: 12, marginTop: 10 }}>
          <div style={{ ...rotulo, marginBottom: 8 }}>ANTES DE APLICAR</div>
          {!comparacion && <div style={chico}>Calculando…</div>}
          {comparacion?.error && <div role="alert" style={{ ...chico, color: colors.danger }}>{comparacion.error}</div>}
          {comparacion && !comparacion.error && !filas.length && <div style={chico}>No hay ningún material marcado de un lado ni del otro.</div>}
          {!!filas.length && angosto && (
            // En el teléfono las cuatro columnas no entran: cada material va en su tarjeta, con sus tres números debajo.
            <div className="lista-antes-de-aplicar">
              {filas.map(f => (
                <div key={f.material_id} className="material-antes-y-despues" style={{ borderTop: `1px solid ${colors.neutralSoft}`, padding: "8px 0" }}>
                  <QueMaterial fila={f} />
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6, marginTop: 6, paddingLeft: 18, fontSize: 12.5, color: colors.ink }}>
                    <div><div style={rotulo}>CON LA REV. {deRev}</div><div style={{ ...numero, whiteSpace: "normal", color: f.antes.medido == null ? colors.muted : colors.ink }}>{f.antesDice}</div></div>
                    <div><div style={rotulo}>CON LA REV. {aRev}</div><div style={{ ...numero, whiteSpace: "normal", fontWeight: 700, color: f.despues.medido == null ? colors.warning : colors.ink }}>{f.despuesDice}</div></div>
                    <div><div style={rotulo}>CAMBIA</div><div className="cuanto-cambia" style={{ ...numero, whiteSpace: "normal", fontWeight: 700, color: colorDelCambio(f.cambia) }}>{f.cambia.dice}</div></div>
                  </div>
                </div>
              ))}
            </div>
          )}
          {!!filas.length && !angosto && (
            <div style={{ overflowX: "auto" }}>
              <table className="tabla-antes-de-aplicar" style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5, color: colors.ink }}>
                <thead>
                  <tr style={{ textAlign: "left" }}>
                    <th style={{ ...rotulo, padding: "0 8px 6px 0", fontWeight: 700 }}>MATERIAL</th>
                    <th style={{ ...rotulo, padding: "0 8px 6px", fontWeight: 700, textAlign: "right" }}>CON LA REV. {deRev}</th>
                    <th style={{ ...rotulo, padding: "0 8px 6px", fontWeight: 700, textAlign: "right" }}>CON LA REV. {aRev}</th>
                    <th style={{ ...rotulo, padding: "0 0 6px 8px", fontWeight: 700, textAlign: "right" }}>CAMBIA</th>
                  </tr>
                </thead>
                <tbody>
                  {filas.map(f => (
                    <tr key={f.material_id} className="material-antes-y-despues" style={{ borderTop: `1px solid ${colors.neutralSoft}`, verticalAlign: "top" }}>
                      <td style={{ padding: "7px 8px 7px 0", minWidth: 150 }}><QueMaterial fila={f} /></td>
                      <td style={{ ...numero, padding: "7px 8px", textAlign: "right", color: f.antes.medido == null ? colors.muted : colors.ink }}>{f.antesDice}</td>
                      <td style={{ ...numero, padding: "7px 8px", textAlign: "right", fontWeight: 700, color: f.despues.medido == null ? colors.warning : colors.ink }}>{f.despuesDice}</td>
                      <td className="cuanto-cambia" style={{ ...numero, padding: "7px 0 7px 8px", textAlign: "right", fontWeight: 700, whiteSpace: f.cambia.signo == null ? "normal" : "nowrap", color: colorDelCambio(f.cambia) }}>{f.cambia.dice}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!!filas.length && (
            <div className="cuantos-cambian" style={{ ...chico, marginTop: 7 }}>
              {cuantosCambianDice(filas)} El presupuesto no se toca: sigue de referencia.
            </div>
          )}

          {!!faltan.length && (
            <div className="falta-la-escala" role="status" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: 9, padding: "8px 11px", marginTop: 10, fontSize: 12.5, color: colors.warning, lineHeight: 1.5 }}>
              <span style={{ flex: "1 1 240px" }}>
                <b>{faltanEscalasDice(faltan)} en la rev. {aRev}.</b> La escala pasa sola únicamente si la hoja mide igual que en la rev. {deRev}. Sin escala, lo marcado ahí quedaría sin medida: dásela para poder aplicar.
              </span>
              {sePuedeCorregir && <Button variant="outline" size="sm" disabled={ocupado} onClick={() => onCorregir?.(faltan[0], true)}>Dar la escala de la hoja {faltan[0]}</Button>}
            </div>
          )}
          {aviso && <div className="aviso-de-la-version" role="alert" style={{ background: colors.dangerSoft, border: `1px solid ${colors.dangerBorder}`, borderRadius: 9, padding: "8px 11px", marginTop: 10, fontSize: 12.5, color: colors.danger, lineHeight: 1.5 }}>{aviso}</div>}

          {puede ? (
            <div style={{ marginTop: 12 }}>
              {confirma === "aplicar" ? (
                <div className="confirmar-aplicar" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 12.5, color: colors.ink, lineHeight: 1.5 }}>
                  <span style={{ flex: "1 1 260px" }}><b>¿Aplicar la rev. {aRev}?</b> Lo medido en el plano pasa a salir de ahí. Lo marcado sobre la rev. {deRev} queda guardado, pero ya no cuenta ni se cambia.</span>
                  <Button size="md" onClick={() => hacer("aplicar")}><Check size={14} /> Sí, aplicar</Button>
                  <Button variant="secondary" size="md" onClick={() => setConfirma("")}>No</Button>
                </div>
              ) : confirma === "descartar" ? (
                <div className="confirmar-descartar" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 12.5, color: colors.ink, lineHeight: 1.5 }}>
                  <span style={{ flex: "1 1 260px" }}><b>¿Descartar lo pasado?</b> Se borra lo que se pasó y lo que se corrigió en la rev. {aRev}. Lo marcado sobre la rev. {deRev} queda como está.</span>
                  <Button variant="danger" size="md" onClick={() => hacer("descartar")}>Sí, descartar</Button>
                  <Button variant="secondary" size="md" onClick={() => setConfirma("")}>No</Button>
                </div>
              ) : (
                <div className="aplicar-o-seguir" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <Button size="md" disabled={!sePuedeAplicar || ocupado} onClick={() => setConfirma("aplicar")}>{haciendo === "aplicar" ? "Aplicando…" : `Aplicar la rev. ${aRev}`}</Button>
                  <Button variant="outline" size="md" disabled={ocupado} onClick={onCerrar}>Seguir con la rev. {deRev}</Button>
                  <span style={{ flex: 1 }} />
                  <button className="descartar-lo-pasado" disabled={ocupado} onClick={() => setConfirma("descartar")}
                    style={{ background: "none", border: "none", padding: "4px 2px", cursor: ocupado ? "default" : "pointer", fontFamily: colors.font, fontSize: 12, color: colors.danger, textDecoration: "underline" }}>
                    {haciendo === "descartar" ? "Descartando…" : "Descartar lo pasado"}
                  </button>
                </div>
              )}
              <div className="que-hace-cada-uno" style={{ ...chico, marginTop: 8 }}>
                «Seguir con la rev. {deRev}» no borra nada: lo pasado queda guardado para seguir después. Mientras tanto, lo marcado sobre la rev. {deRev} no se cambia: se corrige en la rev. {aRev}, o se descarta lo pasado.
              </div>
            </div>
          ) : (
            <div style={{ ...chico, marginTop: 10 }}>Para corregir, aplicar o descartar hay que entrar al proyecto.</div>
          )}
        </div>
      </div>
    </div>
  );
}
