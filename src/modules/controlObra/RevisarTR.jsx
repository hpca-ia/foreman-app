// REVISAR LA TR, una por una, con su papel a la vista y reasignando ahí mismo
// (Hernán, 26/12/2026). Qué hace y por qué, en revisarTR.js.
import { useEffect, useMemo, useRef, useState } from "react";
import { X, ChevronLeft, ChevronRight, Trash2, PanelRight, Sparkles } from "lucide-react";
import { colors } from "../../theme/colors";
import { enlaceArchivo, abrirArchivo, tipoDelPapel } from "../../lib/archivos";
import { esBaseDePruebas } from "../../lib/supabase";
import HojasDelPdf from "../../components/HojasDelPdf";
import DestinoEnElPresupuesto from "../../components/DestinoEnElPresupuesto";
import BotonExpediente from "../../components/BotonExpediente";
import Traza from "../../components/Traza";
import Presupuesto from "./PanelPresupuesto";
import { recibeGasto } from "./calculos";
import { repartoDeLaTR, plata } from "../../lib/repartoDeLaTR.js";
import { sinTitulos, prorratearEntreRubros } from "./repartoDeFactura.js";
import { ordenesParaGastar, ivaDelControl, sinOrdenesEnteras, opcionesPorAprobar } from "./gastosPorAprobar.js";
import { opcionesDeDestino } from "../compras/destinoDelRenglon.js";
import { leerRenglones } from "./renglones";
import {
  porFactura, colaDeRevision, siguienteParaMirar, comoEstaRepartida, repartosDeAsignaciones, repartoPorRenglones,
  destinoVigente, loQueSeGuarda, asignacionEnPalabras, nombreDeLaClave, claveParaEditar,
} from "./revisarTR.js";
import { datosParaRevisar, papelDelGasto, guardarElReparto, renglonesDeLaFactura } from "./revisarTREnLaBase.js";

const n = v => Number(v) || 0;
const c2 = v => Math.round(n(v) * 100) / 100;
const SIN_RENGLONES = ["anticipo", "nota_credito", "pasaje"];
const fecha = f => (f ? String(f).slice(0, 10).split("-").reverse().join("/") : "");

const boton = (fondo, tinta, borde = fondo) => ({
  display: "inline-flex", alignItems: "center", gap: 5, padding: "6px 12px", borderRadius: 6, fontSize: 12, fontWeight: 600,
  cursor: "pointer", fontFamily: colors.font, background: fondo, color: tinta, border: `1px solid ${borde}`,
});
const enlace = { background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font, fontSize: 11.5, color: colors.brand, textDecoration: "underline" };
const caja = { background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 12, marginBottom: 12 };
const titulo = { fontSize: 12.5, fontWeight: 700, color: colors.ink, marginBottom: 8 };

/**
 * @param lista         las TR de la lista que se estaba viendo en Alertas
 * @param desdeFactura  el documento con que se abre; sin él, la primera para mirar
 * @param onCerrar      (huboCambios) => void
 */
export default function RevisarTR({ obra, lista = [], desdeFactura = null, facturas = [], asignaciones = [], solicitudes = [],
  rubros = [], actividades = [], porRubro = {}, currentUser = null, onCerrar }) {
  const [datos, setDatos] = useState(null);           // lo que trae la base, o { error }
  // Lo de la base, que la pantalla va cambiando al guardar. En una referencia:
  // un guardado que espera turno tiene que leer lo último, no lo de cuando se tocó.
  const base = useRef({ asigs: porFactura(asignaciones), its: new Map(), huellas: new Map() });
  const borr = useRef({ renglones: new Map(), repartos: new Map(), modo: new Map() });
  const [v, setV] = useState(0);
  const refrescar = () => setV(x => x + 1);
  const [pos, setPos] = useState(null);
  const [eligiendo, setEligiendo] = useState(null);   // { tipo: "renglon", id } | { tipo: "reparto" }
  const [busca, setBusca] = useState("");
  const [guardando, setGuardando] = useState(0);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [pregunta, setPregunta] = useState(false);    // pasar a renglones una factura repartida por montos
  const [leyendo, setLeyendo] = useState(false);
  const [papel, setPapel] = useState(null);           // { estado: "buscando" | "listo" | "sin" | "no_abre", url, tipo, ruta, nombre }
  const [ancho, setAncho] = useState(() => (typeof window === "undefined" ? 1280 : window.innerWidth));
  const turno = useRef(Promise.resolve(true));
  const hubo = useRef(false);
  // Un monto o un % escrito y sin salir del casillero todavía no se guardó.
  const pendiente = useRef(null);

  useEffect(() => {
    let vivo = true;
    datosParaRevisar({ obra, solicitudes }).then(d => {
      if (!vivo) return;
      if (!d.error) base.current.its = porFactura(d.renglones);
      setDatos(d);
    });
    return () => { vivo = false; };
  }, [obra?.id]);
  useEffect(() => {
    const alCambiar = () => setAncho(window.innerWidth);
    const alTeclear = e => { if (e.key === "Escape" && !eligiendo) cerrar(); };
    window.addEventListener("resize", alCambiar);
    window.addEventListener("keydown", alTeclear);
    return () => { window.removeEventListener("resize", alCambiar); window.removeEventListener("keydown", alTeclear); };
  });

  const nombres = useMemo(() => ({ rubros, actividades, lineasOC: datos?.lineasOC || [], ordenesOC: datos?.ordenesOC || [] }), [rubros, actividades, datos]);
  const porAprobar = useMemo(() => ordenesParaGastar(datos?.ordenesOC || [], datos?.lineasOC || [], ivaDelControl(rubros)), [datos, rubros]);
  const facturasHoy = useMemo(() => facturas.map(f => (base.current.huellas.has(Number(f.id)) ? { ...f, renglones_asignados: base.current.huellas.get(Number(f.id)) } : f)), [facturas, v]);
  const cola = useMemo(() => (!datos || datos.error ? [] : colaDeRevision({
    trs: lista, facturas: facturasHoy, asignaciones: [...base.current.asigs.values()].flat(), renglones: [...base.current.its.values()].flat(),
    ordenes: solicitudes, adjuntos: datos.adjuntos, comprasItems: datos.comprasItems, ...nombres,
  })), [datos, lista, facturasHoy, solicitudes, nombres, v]);
  const cuantasParaMirar = cola.filter(x => x.paraMirar).length;

  // Por dónde empieza: la que se tocó, o la primera para mirar.
  useEffect(() => {
    if (pos != null || !cola.length) return;
    const i = desdeFactura != null ? cola.findIndex(x => x.facturaId === Number(desdeFactura)) : -1;
    setPos(i >= 0 ? i : Math.max(siguienteParaMirar(cola, -1, 1), 0));
  }, [cola, pos, desdeFactura]);

  const actual = pos != null ? cola[pos] || null : null;
  const fid = actual?.facturaId ?? null;
  const factura = fid != null ? facturasHoy.find(f => Number(f.id) === fid) || null : null;
  const asig = fid != null ? base.current.asigs.get(fid) || [] : [];
  const its = fid != null ? base.current.its.get(fid) || [] : [];

  // EL PAPEL, el del control; si no tiene, el de su gasto de caja chica.
  useEffect(() => {
    if (!factura) return undefined;
    let vivo = true;
    setPapel({ estado: "buscando" });
    (async () => {
      let ruta = factura.archivo_url || "", nombre = factura.archivo_nombre || "";
      if (!ruta && factura.caja_gasto_id != null) {
        const g = await papelDelGasto(factura.caja_gasto_id);
        if (g) { ruta = g.archivo_url; nombre = g.archivo_nombre || ""; }
      }
      if (!vivo) return;
      if (!ruta) { setPapel({ estado: "sin" }); return; }
      const url = await enlaceArchivo(ruta, 3600).catch(() => null);
      if (!vivo) return;
      setPapel(url ? { estado: "listo", url, tipo: tipoDelPapel(nombre, ruta), ruta, nombre } : { estado: "no_abre", ruta, nombre });
    })();
    return () => { vivo = false; };
  }, [fid]);

  // CERRAR GUARDA, y pasar a otra también: lo escrito se guarda antes de irse.
  async function soltar() {
    const ok = await (pendiente.current != null ? guardar(pendiente.current) : turno.current);
    return ok !== false;
  }
  async function cerrar() {
    await soltar();
    onCerrar?.(hubo.current);
  }
  async function ir(i) {
    if (i < 0 || i >= cola.length) return;
    // Si lo escrito se pasa del total, no se guarda: se queda acá, con el aviso.
    if (!(await soltar())) return;
    setPos(i); setEligiendo(null); setBusca(""); setError(""); setAviso(""); setPregunta(false);
  }

  if (!datos || pos == null || datos.error || !actual || !factura) {
    return (
      <Pantalla onCerrar={cerrar}>
        <div style={{ padding: 24, fontSize: 13, color: datos?.error ? colors.danger : colors.inkSoft }}>
          {datos?.error || (datos && !cola.length ? "En esta lista no hay ningún documento del control para revisar." : "Juntando las TR, sus renglones y lo asignado…")}
        </div>
      </Pantalla>
    );
  }

  // ── CÓMO ESTÁ Y CÓMO SE VE ─────────────────────────────────────────────────
  const total = c2(factura.total);
  const reparto = repartoDeLaTR({ facturas: [factura], facturaItems: its, asignaciones: asig, ordenes: solicitudes,
    adjuntos: datos.adjuntos, comprasItems: datos.comprasItems, ...nombres });
  const estado = comoEstaRepartida({ factura, renglones: its, asignaciones: asig });
  const modo = borr.current.modo.get(fid) || estado.modo;
  const renglones = borr.current.renglones.get(fid) || (modo === "renglones" ? estado.renglones : its.map(r => ({ ...r, destino: null })));
  const repartos = borr.current.repartos.get(fid) || repartosDeAsignaciones(asig, rubros);
  const finalesDeRenglones = modo === "renglones" ? repartoPorRenglones({ renglones: conDestinoVigente(renglones), total, rubros, porAprobar }) : null;
  // Hasta que se cambia algo, se ve lo asignado de verdad; después, lo que se guarda.
  const lista_ = modo === "renglones" && borr.current.renglones.has(fid) ? finalesDeRenglones : repartos;
  const asignado = c2(lista_.reduce((t, r) => t + n(r.monto), 0));
  const falta = c2(total - asignado);
  const deLaOrden = !its.length && reparto?.de === "orden" ? reparto.renglones : [];
  const traeRenglones = factura.origen !== "rol" && !SIN_RENGLONES.includes(factura.clase);
  const noSuman = (reparto?.avisos || []).some(a => a.startsWith("Los renglones suman"));

  function conDestinoVigente(rs) {
    return rs.map(r => ({ ...r, destino: destinoVigente(r.destino, { porAprobar, rubros }) }));
  }

  // ── GUARDAR, de a uno por vez y con lo último ───────────────────────────────
  function guardar(facturaId) {
    turno.current = turno.current.then(() => guardarAhora(facturaId))
      .catch(e => { setError(e?.message || "No se guardó."); return false; });
    return turno.current;
  }
  async function guardarAhora(facturaId) {
    if (pendiente.current === facturaId) pendiente.current = null;
    const f = facturasHoy.find(x => Number(x.id) === facturaId);
    if (!f) return true;
    const antes = base.current.asigs.get(facturaId) || [];
    const m = borr.current.modo.get(facturaId) || comoEstaRepartida({ factura: f, renglones: base.current.its.get(facturaId) || [], asignaciones: antes }).modo;
    let finales, rs;
    if (m === "renglones") {
      rs = conDestinoVigente(borr.current.renglones.get(facturaId) || []);
      finales = repartoPorRenglones({ renglones: rs, total: f.total, rubros, porAprobar });
    } else {
      rs = base.current.its.get(facturaId) || [];
      finales = sinOrdenesEnteras(sinTitulos(borr.current.repartos.get(facturaId) || [], rubros), porAprobar);
    }
    const g = loQueSeGuarda({ factura: f, finales, modo: m, renglones: rs });
    if (g.sobra > 0) {
      setError(`Se pasa por ${plata(g.sobra)} del total de la factura: así no se guarda. Bajá algún monto.`);
      return false;
    }
    setGuardando(x => x + 1); setError(""); setAviso("");
    const r = await guardarElReparto({ factura: f, guardar: g, antes,
      texto: { antes: asignacionEnPalabras(antes, nombres), despues: asignacionEnPalabras(g.filas, nombres) }, quien: currentUser });
    setGuardando(x => x - 1);
    if (r.error) { setError(r.error); return false; }
    hubo.current = true;
    base.current.asigs.set(facturaId, r.asignaciones);
    if (g.renglones && r.renglones) {
      const destinos = new Map(g.renglones.map(x => [x.id, x.destino]));
      base.current.its.set(facturaId, (base.current.its.get(facturaId) || []).map(x => (destinos.has(x.id) ? { ...x, destino: destinos.get(x.id) } : x)));
    }
    if (r.huella) base.current.huellas.set(facturaId, g.huella);
    if (r.aviso) setAviso(r.aviso);
    refrescar();
    return true;
  }

  // ── POR RENGLONES ──────────────────────────────────────────────────────────
  function ponerDestino(id, destino) {
    const nuevos = renglones.map(r => (r.id === id ? { ...r, destino } : r));
    borr.current.modo.set(fid, "renglones");
    borr.current.renglones.set(fid, nuevos);
    refrescar();
    guardar(fid);
    return nuevos;
  }
  function elegirParaElRenglon(destino) {
    const id = eligiendo?.id;
    const nuevos = ponerDestino(id, destino);
    const i = nuevos.findIndex(r => r.id === id);
    const siguiente = nuevos.slice(i + 1).find(r => !r.destino) || nuevos.slice(0, Math.max(i, 0)).find(r => !r.destino);
    if (siguiente) { setBusca(""); setEligiendo({ tipo: "renglon", id: siguiente.id }); } else setEligiendo(null);
  }
  function aRenglones() {
    borr.current.modo.set(fid, "renglones");
    borr.current.renglones.set(fid, its.map(r => ({ ...r, destino: null })));
    setPregunta(false);
    refrescar();
  }
  function aMontos() {
    borr.current.modo.set(fid, "montos");
    borr.current.repartos.set(fid, repartosDeAsignaciones(asig, rubros));
    setEligiendo(null);
    refrescar();
  }

  // ── POR MONTOS ─────────────────────────────────────────────────────────────
  function ponerRepartos(nuevos, { ahora = true } = {}) {
    borr.current.modo.set(fid, "montos");
    borr.current.repartos.set(fid, nuevos);
    refrescar();
    if (ahora) guardar(fid); else pendiente.current = fid;
  }
  function agregar(tipo, id) {
    if (id == null || repartos.some(r => r.tipo === tipo && r.id === id)) return;
    const restante = Math.max(total - repartos.reduce((s, r) => s + n(r.monto), 0), 0);
    ponerRepartos(sinOrdenesEnteras(sinTitulos([...repartos, { tipo, id, monto: c2(restante) }], rubros), porAprobar));
  }
  const sacar = (tipo, id) => ponerRepartos(repartos.filter(x => !(x.tipo === tipo && x.id === id)));
  function partesIguales() {
    const cuantos = repartos.length;
    const parte = Math.floor((total / cuantos) * 100) / 100;
    ponerRepartos(repartos.map((x, j) => ({ ...x, monto: j === cuantos - 1 ? c2(total - parte * (cuantos - 1)) : parte })));
  }

  // ── EL PRESUPUESTO AL COSTADO ──────────────────────────────────────────────
  const rubrosDelPanel = rubros.slice()
    .sort((a, b) => (n(a.capitulo_orden) - n(b.capitulo_orden)) || (n(a.orden) - n(b.orden)))
    .filter(r => !r.oculto && recibeGasto(r));
  const agrupacionesDelPanel = [
    ...actividades.filter(a => !a.extra).map(a => ({ id: a.id, codigo: a.codigo, nombre: a.nombre, grupo: "AGRUPACIONES DEL CONTROL" })),
    ...actividades.filter(a => a.extra).map(a => ({ id: a.id, codigo: a.codigo, nombre: a.nombre, grupo: "FUERA DEL PRESUPUESTO" })),
  ];
  const enEsta = {};
  asig.forEach(a => { if (a.obra_rubro_id != null) enEsta[a.obra_rubro_id] = c2(n(enEsta[a.obra_rubro_id]) + n(a.monto)); });
  // Lo que le quedaba a cada rubro al abrir el control: lo que se guarda acá
  // se ve al cerrar, cuando el control vuelve a hacer la cuenta.
  const debajo = !eligiendo ? {} : Object.fromEntries(rubrosDelPanel.map(r => {
    const queda = porRubro[r.id] ? c2(n(porRubro[r.id].saldo)) : c2(n(r.total_base));
    return [r.id, { texto: `Con IVA, al abrir: quedan ${plata(queda)}${enEsta[r.id] ? ` · esta factura ${plata(enEsta[r.id])}` : ""}`, alerta: queda < 0 }];
  }));
  const marcas = {}, marcasPorAprobar = {};
  if (eligiendo?.tipo === "reparto") {
    repartos.forEach(r => {
      if (r.tipo === "rubro") marcas[r.id] = { texto: "en la factura" };
      if (r.tipo === "linea") marcasPorAprobar[r.id] = { texto: "en la factura" };
    });
  }
  const renglonEligiendo = eligiendo?.tipo === "renglon" ? renglones.find(r => r.id === eligiendo.id) || null : null;
  const textoDelPanel = eligiendo?.tipo === "reparto"
    ? { texto: "Tocá los rubros a los que va la factura; otro toque lo saca. Un capítulo o una agrupación entera se reparte entre sus rubros." }
    : renglonEligiendo ? { texto: `¿A dónde va «${String(renglonEligiendo.descripcion || "este renglón").slice(0, 60)}»?` } : null;
  const alTocarRubro = r => {
    if (eligiendo?.tipo === "renglon") return elegirParaElRenglon(`rubro:${r.id}`);
    if (repartos.some(x => x.tipo === "rubro" && x.id === r.id)) sacar("rubro", r.id); else agregar("rubro", r.id);
  };
  const alTocarCapitulo = c => (eligiendo?.tipo === "renglon" ? elegirParaElRenglon(`cap:${c}`) : agregar("capitulo", c));
  const alTocarAgrupacion = a => {
    if (eligiendo?.tipo === "renglon") return elegirParaElRenglon(`act:${a.id}`);
    if (repartos.some(x => x.tipo === "actividad" && x.id === a.id)) sacar("actividad", a.id); else agregar("actividad", a.id);
  };
  const alTocarPorAprobar = (tipo, id) => {
    if (eligiendo?.tipo === "renglon") return elegirParaElRenglon(`${tipo === "orden" ? "oc" : "ocl"}:${id}`);
    if (tipo === "linea" && repartos.some(x => x.tipo === "linea" && x.id === id)) sacar("linea", id); else agregar(tipo, id);
  };
  // Los destinos para el botón de cada renglón; y el nombre de los que el
  // buscador ya no ofrece (una adición de una orden que se aprobó).
  const opciones = [...opcionesDeDestino({ rubros: rubros.filter(r => r.capitulo && !r.oculto && recibeGasto(r)), actividades, conAgrupaciones: true }),
    ...opcionesPorAprobar(porAprobar)];
  renglones.forEach(r => {
    if (r.destino && !opciones.some(o => o.value === r.destino)) {
      opciones.push({ value: r.destino, texto: nombreDeLaClave(r.destino, asig, nombres) || r.destino, grupo: "", detalle: "", todo: true });
    }
  });

  const alPanel = !!eligiendo && rubrosDelPanel.length + agrupacionesDelPanel.length > 0;
  const tres = ancho >= 1250;
  const angosta = ancho < 760;

  // ── LO QUE SE VE ───────────────────────────────────────────────────────────
  const anterior = siguienteParaMirar(cola, pos, -1), siguiente = siguienteParaMirar(cola, pos, 1);
  const elPapel = (
    <div className="papel-de-la-tr-revisada" style={{ flex: "1 1 0", minWidth: 0, overflow: "auto", background: colors.neutralSoft, borderRight: angosta ? "none" : `1px solid ${colors.border}`, ...(angosta ? { maxHeight: "45vh" } : {}) }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 12px", background: colors.surface, borderBottom: `1px solid ${colors.border}`, position: "sticky", top: 0, zIndex: 1 }}>
        <span style={{ fontSize: 11.5, fontWeight: 600, color: colors.ink, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          El papel{papel?.nombre ? ` · ${papel.nombre}` : ""}
        </span>
        {papel?.ruta && !(papel.estado === "no_abre" && esBaseDePruebas) && <button onClick={() => abrirArchivo(papel.ruta, { nombre: papel.nombre, aparte: true })} style={enlace}>abrir aparte</button>}
      </div>
      {papel?.estado === "listo" && papel.tipo === "imagen" && (
        <img src={papel.url} alt="El papel de la TR" style={{ display: "block", width: "100%", objectFit: "contain", background: "#fff" }} />
      )}
      {papel?.estado === "listo" && papel.tipo === "pdf" && <HojasDelPdf url={papel.url} onAbrirAparte={() => abrirArchivo(papel.ruta, { nombre: papel.nombre, aparte: true })} />}
      {papel?.estado === "listo" && !["imagen", "pdf"].includes(papel.tipo) && <Nota>Este archivo no se puede mostrar acá: tocá «abrir aparte».</Nota>}
      {papel?.estado === "buscando" && <Nota>Buscando el papel…</Nota>}
      {papel?.estado === "sin" && <Nota>Este documento no tiene papel subido.</Nota>}
      {/* La base de pruebas es una copia sin los archivos: el papel existe, pero en el FOREMAN de verdad. */}
      {papel?.estado === "no_abre" && <Nota>{esBaseDePruebas
        ? "Este documento tiene papel, pero la base de pruebas no tiene los archivos: se ve en el FOREMAN de verdad."
        : "No se pudo abrir el papel. Probá con «abrir aparte»."}</Nota>}
    </div>
  );
  const elPanel = alPanel && (
    <div className="presupuesto-al-costado" style={{ display: "flex", flex: tres ? "0 0 330px" : "1 1 0", minWidth: 0, minHeight: 0, ...(angosta ? { maxHeight: "60vh" } : {}) }}>
      <Presupuesto rubros={rubrosDelPanel} busca={busca} onBusca={setBusca} marcas={marcas} debajo={debajo}
        eligiendo={textoDelPanel} elegido={renglonEligiendo ? renglonEligiendo.destino || null : null}
        onCerrar={() => setEligiendo(null)} onElegir={alTocarRubro} onElegirCapitulo={alTocarCapitulo}
        agrupaciones={agrupacionesDelPanel} onElegirAgrupacion={alTocarAgrupacion}
        porAprobar={porAprobar} onElegirPorAprobar={alTocarPorAprobar} marcasPorAprobar={marcasPorAprobar} />
    </div>
  );

  return (
    <Pantalla onCerrar={cerrar}
      arriba={<>
        <div style={{ minWidth: 0, flex: "1 1 260px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            {actual.traza ? <Traza t={actual.traza} estilo={{ fontSize: 12.5 }} /> : <b style={{ fontSize: 12.5 }}>TR{actual.tr}</b>}
            {actual.tr && <BotonExpediente tr={actual.tr} />}
          </div>
          <div style={{ fontSize: 12, color: colors.inkSoft, marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {[factura.razon_social, factura.numero_factura ? `Factura N° ${factura.numero_factura}` : "", fecha(factura.fecha)].filter(Boolean).join(" · ")}
          </div>
        </div>
        <span className="revisar-tr-cuenta" style={{ fontSize: 11.5, color: actual.paraMirar ? colors.warning : colors.success, fontWeight: 600 }}>
          {cuantasParaMirar ? `${cuantasParaMirar} para mirar en esta lista` : "Ninguna para mirar en esta lista"}
        </span>
        <button className="revisar-tr-anterior" disabled={anterior < 0} onClick={() => ir(anterior)}
          style={{ ...boton(colors.surface, anterior < 0 ? colors.muted : colors.brand, colors.border), opacity: anterior < 0 ? 0.6 : 1 }}>
          <ChevronLeft size={13} /> Anterior
        </button>
        <button className="revisar-tr-siguiente" disabled={siguiente < 0} onClick={() => ir(siguiente)}
          title={siguiente < 0 ? "No hay otra para mirar después de esta" : ""}
          style={{ ...boton(siguiente < 0 ? colors.neutralSoft : colors.brand, siguiente < 0 ? colors.muted : "#fff"), opacity: siguiente < 0 ? 0.8 : 1 }}>
          {siguiente < 0 ? "No hay otra para mirar" : "Siguiente para mirar"} <ChevronRight size={13} />
        </button>
      </>}>
      <div style={{ flex: 1, display: "flex", flexDirection: angosta ? "column" : "row", minHeight: 0 }}>
        {alPanel && !tres ? elPanel : elPapel}

        <div className="lo-asignado-de-la-tr" style={{ flex: "1 1 0", minWidth: 0, overflow: "auto", padding: 14 }}>
          {error && <div className="revisar-tr-error" style={{ background: colors.dangerSoft, color: colors.danger, borderRadius: colors.radiusSm, padding: "8px 10px", fontSize: 12, marginBottom: 10 }}>{error}</div>}
          {aviso && <div className="revisar-tr-aviso" style={{ background: colors.warningSoft, color: colors.warning, borderRadius: colors.radiusSm, padding: "8px 10px", fontSize: 12, marginBottom: 10 }}>{aviso}</div>}

          {/* LO QUE NO CUADRA, arriba. */}
          <div className="revisar-tr-estado" style={{ ...caja, background: reparto?.avisos?.length ? colors.warningSoft : colors.successSoft, borderColor: "transparent" }}>
            {reparto?.avisos?.length
              ? reparto.avisos.map(a => <div key={a} style={{ fontSize: 12, color: colors.warning, fontWeight: 600, marginBottom: 2 }}>{a}</div>)
              : <div style={{ fontSize: 12, color: colors.success, fontWeight: 600 }}>Cuadra: está asignada entera{its.length ? " y los renglones suman la base del papel" : ""}.</div>}
            <div style={{ fontSize: 11.5, color: colors.inkSoft, marginTop: 6 }}>
              Base sin IVA {plata(reparto?.cuenta.base)} · total con IVA {plata(total)} · asignado {plata(asignado)}
              {falta > 0.009 ? ` · falta ${plata(falta)}` : falta < -0.009 ? ` · de más ${plata(-falta)}` : ""}
              {guardando > 0 ? " · guardando…" : ""}
            </div>
          </div>

          {/* LO QUE DICE EL PAPEL, renglón por renglón. */}
          <div className="renglones-de-la-tr" style={caja}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
              <div style={{ ...titulo, marginBottom: 0, flex: 1 }}>Lo que dice el papel</div>
              {factura.archivo_url && traeRenglones && !its.length && (
                <button className="leer-renglones-con-nova" disabled={leyendo} onClick={async () => {
                  setLeyendo(true); setError("");
                  const r = await leerRenglones(factura);
                  if (r.error) { setLeyendo(false); setError("NOVA no pudo leer el papel: " + r.error); return; }
                  const nuevos = await renglonesDeLaFactura(factura.id);
                  setLeyendo(false);
                  if (nuevos.error) { setError(nuevos.error); return; }
                  base.current.its.set(fid, nuevos.renglones);
                  borr.current.renglones.delete(fid); borr.current.modo.delete(fid);
                  hubo.current = true;
                  if (!r.cuantos) setAviso("NOVA no sacó renglones que sumen lo que dice la factura.");
                  refrescar();
                }} style={boton(colors.surface, colors.brand, colors.brand)}>
                  <Sparkles size={12} /> {leyendo ? "NOVA está leyendo…" : "Leer los renglones con NOVA"}
                </button>
              )}
            </div>

            {!its.length && !deLaOrden.length && (
              <div style={{ fontSize: 12, color: colors.inkSoft }}>
                {traeRenglones ? "Este papel no tiene renglones leídos: se reparte por montos, abajo." : "Este documento no trae renglones: se reparte por montos, abajo."}
              </div>
            )}

            {/* De la orden de compra: se ven, y se reparte por montos. */}
            {deLaOrden.length > 0 && (
              <>
                <div style={{ fontSize: 11, color: colors.inkSoft, marginBottom: 6 }}>
                  Son los renglones de la orden de compra, con el destino que se les dio ahí. Para asignar renglón por renglón en el control, que NOVA lea el papel.
                </div>
                {deLaOrden.map((r, i) => (
                  <div key={i} className="renglon-de-la-orden" style={{ display: "grid", gridTemplateColumns: "60px 1fr 80px 1fr", gap: 8, fontSize: 11.5, padding: "4px 0", borderTop: i ? `1px solid ${colors.border}` : "none" }}>
                    <span style={{ color: colors.muted }}>{[r.cantidad, r.unidad].filter(Boolean).join(" ")}</span>
                    <span style={{ overflowWrap: "anywhere" }}>{r.descripcion}</span>
                    <span style={{ textAlign: "right" }}>{plata(r.total)}</span>
                    <span style={{ color: colors.inkSoft, overflowWrap: "anywhere" }}>{r.destino}</span>
                  </div>
                ))}
              </>
            )}

            {its.length > 0 && (
              <>
                {modo === "montos" && (
                  <div className="repartida-por-montos" style={{ background: colors.neutralSoft, borderRadius: colors.radiusSm, padding: "8px 10px", fontSize: 11.5, color: colors.inkSoft, marginBottom: 8 }}>
                    Está repartida por montos: los renglones no dicen a dónde fue cada uno.{" "}
                    {!pregunta ? (
                      <button className="asignar-renglon-por-renglon" onClick={() => setPregunta(true)} style={enlace}>Asignar renglón por renglón</button>
                    ) : (
                      <span style={{ display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 4 }}>
                        <span style={{ color: colors.warning, fontWeight: 600 }}>El reparto de abajo se arma con los renglones: lo que quede sin destino, falta asignar.</span>
                        <button className="si-por-renglones" onClick={aRenglones} style={boton(colors.brand, "#fff")}>Sí, por renglones</button>
                        <button onClick={() => setPregunta(false)} style={boton(colors.surface, colors.inkSoft, colors.border)}>No</button>
                      </span>
                    )}
                  </div>
                )}
                {modo === "renglones" && estado.derivados && !borr.current.renglones.has(fid) && (
                  <div style={{ fontSize: 11, color: colors.muted, marginBottom: 6 }}>Toda la factura va a un solo destino. Cambiá el de un renglón y el reparto se arma con los renglones.</div>
                )}
                {renglones.map((r, i) => (
                  <div key={r.id} className="renglon-de-la-tr" style={{ display: "grid", gridTemplateColumns: angosta ? "1fr 80px" : "60px 1fr 80px 1.1fr", gap: 8, alignItems: "center", padding: "5px 0", borderTop: i ? `1px solid ${colors.border}` : "none" }}>
                    {!angosta && <span style={{ fontSize: 11, color: colors.muted }}>{[r.cantidad != null && r.cantidad !== "" ? Number(r.cantidad).toLocaleString("es-EC", { maximumFractionDigits: 3 }) : "", r.unidad].filter(Boolean).join(" ")}</span>}
                    <span style={{ fontSize: 11.5, color: colors.ink, overflowWrap: "anywhere" }}>{r.descripcion}</span>
                    <span style={{ fontSize: 11.5, textAlign: "right" }}>{plata(r.total)}</span>
                    <div style={angosta ? { gridColumn: "1 / -1" } : undefined}>
                      <DestinoEnElPresupuesto destino={modo === "renglones" ? r.destino || null : null} opciones={opciones}
                        disabled={modo !== "renglones"}
                        placeholder={modo === "renglones" ? "¿a dónde va? Elegilo en el presupuesto" : "repartida por montos"}
                        eligiendo={eligiendo?.tipo === "renglon" && eligiendo.id === r.id}
                        onElegir={() => { setBusca(""); setEligiendo({ tipo: "renglon", id: r.id }); }}
                        onQuitar={() => ponerDestino(r.id, null)} />
                    </div>
                  </div>
                ))}
                <div style={{ fontSize: 11, color: noSuman ? colors.warning : colors.muted, marginTop: 6 }}>
                  Los renglones suman {plata(reparto?.cuenta.renglones)} sin IVA; la base del papel es {plata(reparto?.cuenta.base)}. Al asignar por renglones, el IVA se reparte en la misma proporción.
                </div>
              </>
            )}
          </div>

          {/* CÓMO SE REPARTE. */}
          <div className="reparto-de-la-tr" style={caja}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
              <div style={{ ...titulo, marginBottom: 0, flex: 1 }}>{modo === "renglones" ? "A dónde va, según los renglones" : "A dónde va, por montos"}</div>
              <span style={{ fontSize: 11.5, fontWeight: 600, color: falta < -0.009 ? colors.danger : Math.abs(falta) < 0.01 ? colors.success : colors.warning }}>
                {falta < -0.009 ? `Sobran ${plata(-falta)}` : Math.abs(falta) < 0.01 ? "Cuadrado" : `Faltan ${plata(falta)}`}
              </span>
            </div>

            {lista_.length === 0 && <div style={{ fontSize: 12, color: colors.muted, marginBottom: 6 }}>Sin asignar.</div>}
            {lista_.map((r, i) => {
              const nombre = nombreDeLaClave(claveParaEditar(filaDe(r)), asig, nombres) || (r.tipo === "orden" ? "Orden de cambio entera" : "—");
              const pct = total ? Math.round((n(r.monto) / total) * 10000) / 100 : 0;
              return (
                <div key={`${r.tipo}-${r.id}`} className={modo === "renglones" ? "por-renglones" : "por-montos"}
                  style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                  <div style={{ flex: 1, minWidth: 0, fontSize: 12, color: colors.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={nombre}>{nombre}</div>
                  {modo === "renglones" ? (
                    <>
                      <span style={{ fontSize: 11, color: colors.muted, width: 56, textAlign: "right" }}>{pct.toLocaleString("es-EC")}%</span>
                      <span style={{ fontSize: 12, width: 96, textAlign: "right" }}>{plata(r.monto)}</span>
                    </>
                  ) : (
                    <>
                      {/* EL PORCENTAJE al lado del monto: «mitad y mitad», «60 y 40». */}
                      <input type="number" step="0.01" aria-label="porcentaje" value={pct || ""}
                        onChange={e => ponerRepartos(repartos.map((x, j) => (j === i ? { ...x, monto: Math.round(total * (Number(e.target.value) || 0)) / 100 } : x)), { ahora: false })}
                        onBlur={() => guardar(fid)}
                        style={{ width: 62, padding: "5px 7px", fontSize: 12, textAlign: "right", border: `1px solid ${colors.border}`, borderRadius: 6, fontFamily: colors.font }} />
                      <span style={{ fontSize: 11, color: colors.muted }}>%</span>
                      <input type="number" step="0.01" aria-label="monto" value={r.monto}
                        onChange={e => ponerRepartos(repartos.map((x, j) => (j === i ? { ...x, monto: e.target.value } : x)), { ahora: false })}
                        onBlur={() => guardar(fid)}
                        style={{ width: 96, padding: "5px 7px", fontSize: 12, textAlign: "right", border: `1px solid ${colors.border}`, borderRadius: 6, fontFamily: colors.font }} />
                      <button aria-label="sacar" onClick={() => sacar(r.tipo, r.id)}
                        style={{ background: colors.dangerSoft, border: "none", borderRadius: 6, padding: "6px 8px", color: colors.danger, cursor: "pointer", display: "flex" }}>
                        <Trash2 size={12} />
                      </button>
                    </>
                  )}
                </div>
              );
            })}

            {modo === "montos" ? (
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 8 }}>
                <button className="elegir-reparto-en-el-presupuesto" aria-pressed={eligiendo?.tipo === "reparto"}
                  onClick={() => { setBusca(""); setEligiendo(eligiendo?.tipo === "reparto" ? null : { tipo: "reparto" }); }}
                  style={boton(eligiendo?.tipo === "reparto" ? colors.brandSoft : "#fff", colors.brand, colors.brand)}>
                  <PanelRight size={13} /> {eligiendo?.tipo === "reparto" ? "Listo: cerrar el presupuesto" : repartos.length ? "Agregar o sacar en el presupuesto" : "Elegir en el presupuesto"}
                </button>
                {repartos.length > 0 && total > 0 && (
                  <>
                    <button className="repartir-en-partes-iguales" onClick={partesIguales} style={boton(colors.brand, "#fff")}>
                      Repartir {plata(total)} entre {repartos.length}
                    </button>
                    <button className="repartir-a-prorrata" onClick={() => ponerRepartos(prorratearEntreRubros(repartos, rubros, total))}
                      style={boton(colors.surface, colors.inkSoft, colors.border)}>
                      …o a prorrata de lo que pesa cada uno
                    </button>
                  </>
                )}
                <span style={{ fontSize: 10.5, color: colors.muted, flexBasis: "100%" }}>
                  Un rubro se lleva lo que falta; un capítulo o una agrupación entera se reparte entre sus rubros por lo que presupuesta cada uno. O escribí el % de cada uno.
                </span>
              </div>
            ) : (
              <button className="repartir-por-montos" onClick={aMontos} style={{ ...enlace, marginTop: 6 }}>
                Repartir por montos o porcentajes, en vez de por renglones
              </button>
            )}
          </div>

          <div style={{ fontSize: 10.5, color: colors.muted }}>
            Se guarda sola. Si la TR viene de una orden de compra, esto cambia el control; la orden aprobada queda como está.
          </div>
        </div>

        {alPanel && tres && elPanel}
      </div>
    </Pantalla>
  );
}

/** Lo del reparto como una fila de obra_asignaciones, para nombrarlo. */
function filaDe(r) {
  if (r.tipo === "orden") return null;
  return {
    obra_rubro_id: r.tipo === "rubro" ? r.id : null, obra_actividad_id: r.tipo === "actividad" ? r.id : null,
    capitulo: r.tipo === "capitulo" ? r.id : null, orden_cambio_linea_id: r.tipo === "linea" ? r.id : null,
  };
}

function Nota({ children }) {
  return <div style={{ padding: 16, fontSize: 12, color: colors.inkSoft }}>{children}</div>;
}

function Pantalla({ arriba = null, onCerrar, children }) {
  return (
    <div className="revisar-tr" role="dialog" aria-label="Revisar la TR"
      style={{ position: "fixed", inset: 0, zIndex: 320, background: colors.bg, display: "flex", flexDirection: "column", fontFamily: colors.font }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "10px 14px", background: colors.surface, borderBottom: `1px solid ${colors.border}` }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: colors.ink }}>Revisar la TR</div>
        {arriba}
        <button className="revisar-tr-cerrar" onClick={onCerrar} aria-label="Cerrar"
          style={{ marginLeft: "auto", background: colors.neutralSoft, border: "none", borderRadius: 6, width: 30, height: 30, color: colors.inkSoft, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <X size={15} />
        </button>
      </div>
      {children}
    </div>
  );
}
