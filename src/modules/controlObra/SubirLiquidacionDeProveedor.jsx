import { useState, useMemo, useRef, useEffect } from "react";
import { Upload, Check } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import { fmt } from "./calculos";
import { leerConNova } from "./cotizacionesOrden";
import { comoQuedo, DICHO } from "../lectura/aritmetica.js";
import { candidatosPara } from "./emparejarRubros.js";
import {
  IGUAL, OTRO_PRECIO, renglonDelPapel, clasificar, pctDelPresupuesto, pctInicial, pctEscrito, precioAlCliente, loQueVaAHacer,
  noVienen, renglonesSinEjecutar, delMismoPrecio, clavesDeLaCotizacion, marcadosPara,
} from "./liquidacionDeProveedor.js";
import { guardarLiquidacion, cotizacionesGuardadas, bajarCotizacion, quienCotizo } from "./liquidacionesDeProveedor.js";
import RubrosQueNoVienen from "./RubrosQueNoVienen";
import DestinoEnElPresupuesto from "../../components/DestinoEnElPresupuesto";
import PresupuestoFlotante from "../../components/PresupuestoFlotante";

// SUBIR LA LIQUIDACIÓN DE UN PROVEEDOR, Y MIRARLA ANTES DE APLICARLA.
//
// Hernán, 8/12/2026: «subir una liquidación de un proveedor y que se
// actualicen las cantidades de los rubros exactamente iguales. Las que tengan
// diferencias en precio o descripción se aumentan como nuevos rubros… con otro
// color, de tal manera de poder tomar la alerta… También para verificar
// errores.»
//
// La lee NOVA, con el mismo lector de Diferencias, y la empareja con los
// renglones del presupuesto con órdenes. NADA SE APLICA ANTES DE QUE ALGUIEN
// LO MIRE: de qué rubro es cada renglón es lo único que la máquina no puede
// garantizar, y un emparejamiento equivocado produce números con la misma
// cara que los buenos. Acá se ve qué va a pasar con cada renglón —cuál
// actualiza una cantidad y a cuánto la deja, cuál entra como rubro nuevo y a
// qué precio— y se corrige lo que esté mal: la cantidad, el precio, el rubro o
// el porcentaje.
//
// Y LO QUE NO VIENE (Hernán, 8/12/2026): lo que el proveedor cotizó y no trae
// en su liquidación no se ejecutó, y tiene que quedar en 0. Debajo de los
// renglones van los rubros del presupuesto que la liquidación no nombra, para
// marcar cuáles son esos; la cotización del proveedor los deja marcados
// (RubrosQueNoVienen).
//
// «Cuando suba una liquidación nueva se puede comparar con el presupuesto y con
// la cotización ingresada en el presupuesto; de esa manera se ven los rubros
// adicionales, y los no ejecutados también» (Hernán, 8/12/2026). Las dos
// comparaciones salen solas: contra el presupuesto al leer la liquidación, y
// contra la cotización guardada con ese presupuesto apenas se abre la revisión.
// Si hay varias guardadas no se adivina cuál es la de este proveedor: se elige.

const VERDE = "#0F766E";
const AMBAR = "#B45309";
const plata = v => `$${fmt(Number(v) || 0)}`;
const numero = v => Number(String(v ?? "").replace(",", ".")) || 0;
const campo = { ...inputStyle, padding: "3px 6px", fontSize: 12, width: 78, textAlign: "right" };

/**
 * @param destinos       los renglones del presupuesto que se miden (destinosDe)
 * @param claveDelRubro  a qué renglón va cada rubro del control
 * @param ejecutado      lo medido hasta hoy, por renglón
 * @param bloqueado      el motivo por el que no se puede subir, si lo hay
 * @param onGuardada     ({ liquidacion, cambios }) al aplicar
 */
export default function SubirLiquidacionDeProveedor({ obra, rubros = [], destinos = [], claveDelRubro = {}, ejecutado = {},
  currentUser, bloqueado = "", onGuardada }) {
  const [leyendo, setLeyendo] = useState("");
  const [error, setError] = useState("");
  const [rev, setRev] = useState(null);
  const [seSuma, setSeSuma] = useState({});
  const [guardando, setGuardando] = useState(false);
  // Lo que no viene en la liquidación y queda en 0: lo que se marcó o se sacó a
  // mano, y con qué cotización se lo comparó.
  const [aMano, setAMano] = useState({});
  const [comparacion, setComparacion] = useState({});
  const yaComparo = useRef(false);
  const [guardadas, setGuardadas] = useState([]);
  const [cotizoElRubro, setCotizoElRubro] = useState({});
  const elegir = useRef(null);
  // EL PRESUPUESTO AL COSTADO (Hernán, 12/12/2026: «siempre que se debe
  // escoger algo del presupuesto que aparezca de esa manera, es mejor que un
  // drop-down»). Contra qué rubro va cada renglón se elige ahí: se toca el
  // renglón, se busca y se toca el rubro. Los que más se parecen están
  // marcados. Sin rubro, entra como rubro nuevo.
  const [eligiendoK, setEligiendoK] = useState(null);
  const [buscaRubro, setBuscaRubro] = useState("");
  // Los renglones del presupuesto, como los lee el panel: su clave es su id.
  const delPanel = useMemo(() => destinos.map(d => ({ id: d.clave, numero: d.numero, descripcion: d.descripcion,
    capitulo: d.capitulo || "SIN CAPÍTULO", unidad: d.unidad, cantidad: d.cantidad,
    total_base: Math.round(numero(d.cantidad) * numero(d.precio) * 100) / 100, iva_pct: 0 })), [destinos]);
  const opcionesDelPanel = useMemo(() => destinos.map(d => ({ value: `rubro:${d.clave}`, grupo: d.capitulo || "", todo: !d.capitulo,
    texto: `${d.numero} · ${String(d.descripcion).slice(0, 70)}` })), [destinos]);

  const vivos = useMemo(() => rubros.filter(r => !r.oculto && !r.anulado_por_oc), [rubros]);
  const pctGeneral = rev ? pctEscrito(rev.pct) : null;
  const clasificadas = useMemo(() => (rev
    ? clasificar(rev.lineas.map(l => ({ ...l, cantidad: numero(l.cantidad), costo: numero(l.costo) })), destinos) : []),
  [rev, destinos]);
  const plan = useMemo(() => loQueVaAHacer(clasificadas, ejecutado, seSuma), [clasificadas, ejecutado, seSuma]);
  const faltan = useMemo(() => (rev ? noVienen(clasificadas, destinos) : []), [rev, clasificadas, destinos]);
  const marcados = useMemo(() => marcadosPara(faltan, aMano, comparacion.claves || null), [faltan, aMano, comparacion.claves]);
  const sinEjecutar = useMemo(() => renglonesSinEjecutar(marcados, faltan), [marcados, faltan]);
  const tocados = useMemo(() => new Set(clasificadas.filter(l => l.destino).map(l => l.destino.capitulo || "")), [clasificadas]);
  // Quién cotizó cada renglón, si el presupuesto lo tiene anotado.
  const cotizo = useMemo(() => Object.fromEntries(Object.entries(cotizoElRubro)
    .map(([rubroId, p]) => [claveDelRubro[String(rubroId)], p]).filter(([clave]) => clave != null)), [cotizoElRubro, claveDelRubro]);

  // Lo último de la pantalla, para cuando contesta la base: cuántos rubros no
  // vienen y cómo se compara.
  const ahora = useRef({});
  ahora.current = { faltan: faltan.length, comparar };

  // Al abrir la revisión se busca con qué comparar: las cotizaciones guardadas
  // con el presupuesto y lo que este tiene anotado de cada rubro. Si hay una
  // sola cotización guardada, es la del presupuesto: se la lee sin que nadie lo
  // pida, una vez por liquidación. Si no se puede, la revisión sigue igual: se
  // marca a mano.
  const revisando = !!rev;
  useEffect(() => {
    if (!revisando) return undefined;
    let vivo = true;
    cotizacionesGuardadas(obra?.presupuesto_id).then(l => {
      if (!vivo) return;
      setGuardadas(l || []);
      if ((l || []).length === 1 && !yaComparo.current && ahora.current.faltan > 0) ahora.current.comparar(l[0]);
    }, () => {});
    quienCotizo(rubros).then(m => { if (vivo) setCotizoElRubro(m || {}); }, () => {});
    return () => { vivo = false; };
  }, [revisando, obra?.presupuesto_id, rubros]);

  const marcar = (claves, si) => setAMano(m => {
    const y = { ...m };
    for (const k of claves) y[String(k)] = !!si;
    return y;
  });

  // LA COTIZACIÓN DEL PROVEEDOR, VUELTA A LEER: los rubros del presupuesto que
  // trae son los suyos, y los que no vienen en la liquidación quedan marcados.
  // Marca, no aplica: quien revisa los ve antes de que nada se guarde.
  async function comparar(origen) {
    const nombre = origen?.nombre || origen?.name || "la cotización";
    yaComparo.current = true;
    setComparacion({ leyendo: "leyendo", nombre });
    try {
      let file = origen;
      if (!(origen instanceof Blob)) {
        const b = await bajarCotizacion(origen);
        if (b.error) throw new Error(b.error);
        file = b.file;
      }
      const r = await leerConNova(file, vivos, p => setComparacion({ leyendo: p || "leyendo", nombre }));
      if (!r.items?.length) throw new Error(`NOVA no encontró renglones con precios en «${nombre}».`);
      const claves = clavesDeLaCotizacion(r.items, claveDelRubro);
      setComparacion({ claves, nombre, enElPresupuesto: claves.size });
    } catch (err) { setComparacion({ error: `No se pudo comparar con «${nombre}»: ${err.message}` }); }
  }

  async function leer(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setLeyendo("leyendo"); setError("");
    try {
      const r = await leerConNova(file, vivos, p => setLeyendo(p || "leyendo"));
      if (!r.items?.length) {
        throw new Error("NOVA no encontró renglones con precios en el archivo."
          + (r.crudo ? ` Esto fue lo que contestó: «${String(r.crudo).slice(0, 300)}»` : " No contestó nada."));
      }
      const general = pctDelPresupuesto(vivos);
      setSeSuma({}); setAMano({}); setComparacion({}); yaComparo.current = false;
      setRev({
        file, archivo: r.archivo || file, proveedor: r.proveedor || "", fecha: r.fecha || null, totales: r.totales || null,
        revision: r.revision || null, porQueDudosos: r.porQueDudosos || "",
        // El porcentaje con que está armado el presupuesto; sin costos cargados no hay de dónde sacarlo.
        pct: general == null ? "" : String(general), sinPctDelPresupuesto: general == null,
        lineas: r.items.map((it, i) => {
          // Un renglón que NOVA puso contra varios rubros no tiene un renglón solo donde ir.
          const uno = Array.isArray(it.rubros) && it.rubros.length > 1 ? null : it.rubro_id;
          const l = renglonDelPapel({ ...it, clave: uno != null ? claveDelRubro[String(uno)] ?? null : null });
          return { ...l, k: i, cantidad: String(l.cantidad), costo: String(l.costo), pct: "" };
        }),
      });
    } catch (err) { setError(err.message); }
    setLeyendo("");
  }

  const cambiar = (k, campos) => setRev(v => ({ ...v, lineas: v.lineas.map(l => (l.k === k ? { ...l, ...campos } : l)) }));

  async function aplicar() {
    setGuardando(true); setError("");
    const r = await guardarLiquidacion({
      obra, proveedor: rev.proveedor, titulo: rev.file?.name || "", archivo: rev.archivo, fecha: rev.fecha,
      pct: pctGeneral ?? 0, totales: rev.totales, ejecutado, seSuma, quien: currentUser,
      lineas: [...clasificadas.map(l => {
        // El porcentaje propio: el que se escribió, o el de su rubro si no es el general.
        const inicial = pctInicial(l, pctGeneral);
        const propio = pctEscrito(l.pct) ?? (inicial != null && inicial !== (pctGeneral ?? 0) ? inicial : null);
        return { ...l, pct: propio };
      }),
      // Y lo que no vino en la liquidación y se marcó: queda con 0 ejecutado.
      ...sinEjecutar],
    });
    setGuardando(false);
    if (!r.liquidacion) { setError(r.error || "No se pudo guardar la liquidación."); return; }
    setRev(null);
    onGuardada?.({ liquidacion: r.liquidacion, cambios: r.cambios || {}, aviso: r.error || "" });
  }

  if (!rev) {
    return (
      <div className="subir-liquidacion" style={{ marginTop: 9, paddingTop: 9, borderTop: `1px dashed ${colors.border}`, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <input ref={elegir} type="file" accept=".pdf,.xlsx,.xlsm,.xls,image/*" onChange={leer} style={{ display: "none" }}
          aria-label="Archivo de la liquidación del proveedor" />
        <Button variant="outline" size="sm" disabled={!!leyendo || !!bloqueado} onClick={() => elegir.current?.click()}>
          <Upload size={13} /> {leyendo ? "NOVA está leyendo…" : "Subir la liquidación de un proveedor"}
        </Button>
        <span style={{ fontSize: 11.5, color: bloqueado ? colors.warning : colors.muted, flex: 1, minWidth: 240, lineHeight: 1.5 }}>
          {bloqueado || (leyendo
            ? (leyendo === "leyendo" ? "Leyendo el archivo. Puede tardar un minuto." : leyendo)
            : "PDF, foto o Excel. Lo que sea igual al presupuesto actualiza la cantidad ejecutada; lo que venga a otro precio o no esté entra abajo, como rubro nuevo en otro color, para decidir. No pasa por una orden de cambio.")}
        </span>
        {error && <div role="alert" style={{ flexBasis: "100%", fontSize: 12, color: colors.danger, lineHeight: 1.5 }}>{error}</div>}
      </div>
    );
  }

  const quedo = comoQuedo(rev.revision);
  const tono = quedo === "cuadra" ? colors.success : quedo === "no-cuadra" ? colors.danger : colors.warning;
  const porMirar = clasificadas.filter(l => l.clase === IGUAL && (l.textoDistinto || l.sinCosto)).length;
  const sinPct = clasificadas.some(l => l.clase !== IGUAL && (pctEscrito(l.pct) ?? pctInicial(l, pctGeneral)) == null);

  return (
    <div className="revisar-liquidacion" style={{ marginTop: 10, paddingTop: 10, borderTop: `2px solid ${VERDE}` }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <strong style={{ fontSize: 13, color: colors.ink }}>Liquidación del proveedor · mirala antes de aplicarla</strong>
        <button onClick={() => { setRev(null); setError(""); setAMano({}); setComparacion({}); }}
          style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font, fontSize: 12, color: colors.brand, textDecoration: "underline" }}>
          Descartar esta lectura
        </button>
      </div>
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginTop: 8 }}>
        <label style={{ fontSize: 11.5, color: colors.inkSoft, display: "inline-flex", alignItems: "center", gap: 6 }}>
          Proveedor
          <input value={rev.proveedor} onChange={e => setRev(v => ({ ...v, proveedor: e.target.value }))}
            placeholder="De quién es la liquidación" style={{ ...inputStyle, padding: "4px 8px", fontSize: 12, width: 240 }} />
        </label>
        <label style={{ fontSize: 11.5, color: colors.inkSoft, display: "inline-flex", alignItems: "center", gap: 6 }}>
          Beneficio de los rubros nuevos
          <input aria-label="Porcentaje de beneficio de los rubros nuevos" type="number" min="0" step="any" value={rev.pct}
            onChange={e => setRev(v => ({ ...v, pct: e.target.value }))} placeholder="%" style={{ ...campo, width: 64 }} /> %
        </label>
        <span style={{ fontSize: 11, color: rev.sinPctDelPresupuesto ? AMBAR : colors.muted }}>
          {rev.sinPctDelPresupuesto
            ? "El presupuesto no tiene costos cargados: escribí el porcentaje. Sin él, lo nuevo se cobra a lo que cuesta."
            : "Es el del presupuesto. Cada rubro nuevo se cobra a lo del proveedor más este porcentaje, y se puede cambiar uno por uno."}
        </span>
      </div>

      {/* ¿SE LEYÓ BIEN? Antes de mirar los emparejamientos: un renglón que
          falta no se ve faltar. Se comprueba contra el pie del papel. */}
      <div className="como-quedo-la-lectura" style={{ fontSize: 11.5, lineHeight: 1.5, marginTop: 8, padding: "7px 10px", borderLeft: `3px solid ${tono}`,
        background: colors.bg, color: quedo === "cuadra" ? colors.inkSoft : tono }}>
        <strong>{DICHO[quedo]}</strong> {rev.revision?.conclusion || ""}
        {(rev.revision?.malos || []).map((m, i) => (
          <div key={i} style={{ fontSize: 10.5 }}>
            · {String(m.descripcion || "").slice(0, 60)}: cantidad × unitario da ${fmt(m.dice)} y el papel dice ${fmt(m.pero)}
          </div>
        ))}
        {rev.porQueDudosos ? <div style={{ fontSize: 10.5 }}>· {rev.porQueDudosos}</div> : null}
      </div>

      <div className="que-va-a-pasar" style={{ fontSize: 12, color: colors.ink, marginTop: 8, lineHeight: 1.55 }}>
        {clasificadas.length} renglones, {plata(plan.totalDelPapel)} sin IVA:{" "}
        <strong style={{ color: VERDE }}>{plan.iguales} {plan.iguales === 1 ? "actualiza una cantidad" : "actualizan cantidades"}</strong>
        {" · "}<strong style={{ color: AMBAR }}>{plan.otroPrecio} a otro precio</strong>
        {" · "}<strong style={{ color: AMBAR }}>{plan.nuevos} que no {plan.nuevos === 1 ? "está" : "están"} en el presupuesto</strong>.
        {porMirar > 0 && <span style={{ color: AMBAR }}> Hay {porMirar} {porMirar === 1 ? "emparejamiento marcado" : "emparejamientos marcados"} para mirar.</span>}
        {faltan.length > 0 && (
          <span> Y del presupuesto, <strong style={{ color: sinEjecutar.length ? VERDE : colors.ink }}>
            {sinEjecutar.length} de {faltan.length} {faltan.length === 1 ? "rubro que no viene" : "rubros que no vienen"} {sinEjecutar.length === 1 ? "queda" : "quedan"} en 0</strong>: están abajo.</span>
        )}
        {comparacion.leyendo && (
          <span className="comparando" style={{ color: VERDE }}> NOVA está comparando con la cotización «{comparacion.nombre}» para marcar lo que no se ejecutó.</span>
        )}
      </div>

      {eligiendoK != null && (() => {
        const l = clasificadas.find(x => x.k === eligiendoK);
        if (!l) return null;
        const marcas = {};
        candidatosPara(l, destinos, 5).forEach(c => { marcas[c.clave] = { texto: "se parece" }; });
        return (
          <PresupuestoFlotante rubros={delPanel} busca={buscaRubro} onBusca={setBuscaRubro}
            eligiendo={{ texto: `¿Contra qué rubro va «${String(l.descripcion).slice(0, 60)}»?` }}
            elegido={l.clave != null ? `rubro:${l.clave}` : null} marcas={marcas}
            onElegir={r => { cambiar(l.k, { clave: r.id }); setEligiendoK(null); }}
            onCerrar={() => setEligiendoK(null)} />
        );
      })()}
      {clasificadas.map(l => {
        const igual = l.clase === IGUAL;
        const d = l.destino;
        const p = igual ? plan.porRubro[String(l.clave)] : null;
        const escrita = rev.lineas.find(x => x.k === l.k);
        const pct = pctEscrito(escrita.pct) ?? pctInicial(l, pctGeneral);
        const precio = precioAlCliente(l.costo, pct ?? 0);
        const ojo = igual && (l.textoDistinto || l.sinCosto);
        // Una pista, no un emparejamiento: el único rubro libre que cuesta lo mismo.
        const pista = delMismoPrecio(l, destinos, clasificadas);
        return (
          <div key={l.k} className={`renglon-de-la-liquidacion ${l.clase}`} style={{ marginTop: 6, padding: "8px 10px", borderRadius: colors.radiusMd,
            border: `1px solid ${colors.border}`, borderLeft: `3px solid ${igual ? (ojo ? AMBAR : VERDE) : AMBAR}`, background: igual ? colors.surface : "#FFFBEB" }}>
            <div style={{ fontSize: 12.5, color: colors.ink, lineHeight: 1.4 }}>{l.descripcion}</div>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 4, fontSize: 11.5, color: colors.inkSoft }}>
              <input aria-label={`Cantidad de ${l.descripcion}`} type="number" min="0" step="any" value={escrita.cantidad}
                onChange={e => cambiar(l.k, { cantidad: e.target.value })} style={campo} />
              <span>{l.unidad}</span>
              <span>× $</span>
              <input aria-label={`Precio del proveedor de ${l.descripcion}`} type="number" min="0" step="any" value={escrita.costo}
                onChange={e => cambiar(l.k, { costo: e.target.value })} style={campo} />
              <span>= <strong style={{ color: colors.ink }}>{plata(l.monto)}</strong> del proveedor, sin IVA</span>
            </div>
            <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 5, fontSize: 11.5, color: colors.inkSoft }}>
              <span>Va contra</span>
              <div style={{ flex: "1 1 260px", minWidth: 0, maxWidth: 420 }}>
                <DestinoEnElPresupuesto destino={l.clave != null ? `rubro:${l.clave}` : null} opciones={opcionesDelPanel}
                  placeholder="No está en el presupuesto: entra como rubro nuevo · Elegir en el presupuesto"
                  eligiendo={eligiendoK === l.k}
                  onElegir={() => { setBuscaRubro(""); setEligiendoK(k => (k === l.k ? null : l.k)); }}
                  onQuitar={() => cambiar(l.k, { clave: null })} />
              </div>
            </div>
            {pista && (
              <div className="mismo-precio" style={{ fontSize: 11.5, marginTop: 5, lineHeight: 1.5, color: AMBAR }}>
                Cuesta lo mismo que el rubro {pista.numero} · {String(pista.descripcion).slice(0, 70)}, que no viene en la liquidación.{" "}
                <button onClick={() => cambiar(l.k, { clave: pista.clave })}
                  style={{ cursor: "pointer", fontFamily: colors.font, fontSize: 11.5, fontWeight: 600, borderRadius: 6, padding: "2px 9px",
                    border: `1px solid ${AMBAR}`, background: "#fff", color: AMBAR }}>Es ese rubro</button>
              </div>
            )}
            {igual ? (
              <div className="que-hace" style={{ fontSize: 11.5, marginTop: 5, lineHeight: 1.5, color: colors.inkSoft }}>
                <strong style={{ color: VERDE }}>Igual al presupuesto: actualiza la cantidad.</strong>{" "}
                Contratado {fmt(d.cantidad)} {d.unidad}
                {l.sinCosto ? "" : ` · mismo precio del proveedor (${plata(d.costo)})`}
                {" · "}ejecutado {p.antes == null ? "sin medir" : fmt(p.antes)} → <strong style={{ color: colors.ink }}>queda {fmt(p.queda)}</strong>
                {Math.abs(p.delPapel - numero(escrita.cantidad)) > 0.00005 && <> (este rubro suma {fmt(p.delPapel)} entre varios renglones del papel)</>}
                {p.antes != null && (
                  <label style={{ marginLeft: 8, display: "inline-flex", alignItems: "center", gap: 4, color: colors.ink, cursor: "pointer" }}>
                    <input type="checkbox" checked={!!seSuma[String(l.clave)]}
                      onChange={e => setSeSuma(s => ({ ...s, [String(l.clave)]: e.target.checked }))} />
                    sumar a lo que ya estaba ({fmt(p.antes)}), en vez de reemplazarlo
                  </label>
                )}
                {l.textoDistinto && (
                  <div style={{ color: AMBAR }}>
                    Mirá: el texto no es el mismo que el del rubro («{String(d.descripcion).slice(0, 90)}»). Si es otro trabajo, elegí arriba
                    «No está en el presupuesto».
                  </div>
                )}
                {l.sinCosto && <div style={{ color: AMBAR }}>Este rubro no tiene costo cargado: no se pudo comparar el precio del proveedor.</div>}
              </div>
            ) : (
              <div className="que-hace" style={{ fontSize: 11.5, marginTop: 5, lineHeight: 1.5, color: colors.inkSoft }}>
                <strong style={{ color: AMBAR }}>
                  {l.clase === OTRO_PRECIO ? "Está en el presupuesto, a otro precio: entra como rubro nuevo, por decidir." : "No está en el presupuesto: entra como rubro nuevo, por decidir."}
                </strong>{" "}
                {l.clase === OTRO_PRECIO && <>El proveedor lo tenía a {plata(d.costo)} y lo liquida a {plata(l.costo)}. </>}
                Beneficio{" "}
                <input aria-label={`Porcentaje de beneficio de ${l.descripcion}`} type="number" min="0" step="any" value={escrita.pct}
                  placeholder={pctInicial(l, pctGeneral) == null ? "%" : String(pctInicial(l, pctGeneral))}
                  onChange={e => cambiar(l.k, { pct: e.target.value })} style={{ ...campo, width: 58 }} /> %{" "}
                {pct == null
                  ? <span style={{ color: AMBAR }}>falta el porcentaje: se cobraría a lo que cuesta, {plata(l.monto)}</span>
                  : <>→ al cliente {plata(precio)} × {fmt(l.cantidad)} = <strong style={{ color: colors.ink }}>{plata(Math.round(l.cantidad * precio * 100) / 100)}</strong> sin IVA</>}
              </div>
            )}
          </div>
        );
      })}

      <RubrosQueNoVienen faltan={faltan} marcados={marcados} onMarcar={marcar} ejecutado={ejecutado} tocados={tocados} cotizo={cotizo}
        guardadas={guardadas} comparacion={comparacion} onComparar={comparar} />

      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 10 }}>
        <Button variant="primary" size="sm" disabled={guardando || !!comparacion.leyendo} onClick={aplicar}>
          <Check size={13} /> {guardando ? "Aplicando…" : "Aplicar la liquidación"}
        </Button>
        <span style={{ fontSize: 11.5, color: colors.muted, flex: 1, minWidth: 240, lineHeight: 1.5 }}>
          Se guardan el papel y sus renglones. Los rubros nuevos quedan en otro color, sin cobrarse, hasta que decidas cada uno.
          {sinPct && <span style={{ color: AMBAR }}> Hay rubros nuevos sin porcentaje.</span>}
          {comparacion.leyendo && <span style={{ color: VERDE }}> Se puede aplicar cuando NOVA termine de leer la cotización.</span>}
        </span>
        {error && <div role="alert" style={{ flexBasis: "100%", fontSize: 12, color: colors.danger, lineHeight: 1.5 }}>{error}</div>}
      </div>
    </div>
  );
}
