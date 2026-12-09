import { useState, useEffect, useMemo, useCallback, useRef, Fragment, lazy, Suspense } from "react";
import { Download, FileSpreadsheet, Trash2, Plus, X, Send } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import { fmt } from "./calculos";
import { cargarOrdenes } from "./ordenesDeCambio";
import {
  presupuestoActualizado, renglonesDeLaMatriz, columnasQueSeVen, sinLoPendiente, ajustesLimpios, nuevosLimpios, nuevosDe, faltaGuardar, nombrePorDefecto,
} from "./presupuestoActualizado.js";
import { excelDelPresupuesto, pdfDelPresupuesto } from "./exportarPresupuestoActualizado.js";
import { simulacionesDe, guardarSimulacion, borrarSimulacion } from "./simulacionesDePresupuesto.js";
import { liquidacion, proyectadoReal, subtotalesDeLiquidacion, modalidadDe, MODALIDADES, claveDe, seMide, costosDe, cantidadEscrita } from "./liquidacion.js";
import { cargarEjecutado, anotarEjecutado, guardarModalidad } from "./ejecutado.js";
import DiferenciasDeCantidad from "./DiferenciasDeCantidad";
import SubirLiquidacionDeProveedor from "./SubirLiquidacionDeProveedor";
import {
  POR_DECIDIR, SE_COBRA, ANULADA, OTRO_PRECIO, destinosDe, rubrosDeLasLiquidaciones, sumaDeNuevos, rubrosEnDiscusion, rubrosCambiados, rubrosSinEjecutar, resumenDe,
} from "./liquidacionDeProveedor.js";
import {
  cargarLiquidaciones, papelesDe, decidirRenglon, guardarPctDelRenglon, guardarPctDeLaLiquidacion, anularLiquidacion,
} from "./liquidacionesDeProveedor.js";
import { useArrastrarParaRecorrer } from "../../lib/arrastrarParaRecorrer.js";
import { hayLiquidacion } from "./papelDelPresupuesto.js";
import { porQueNoSeEnvia, nombreDelPdf, deEntradaDelEnvio, descripcionDeLoTrabajado, loQuePaso } from "./envioDeLaLiquidacion.js";
import { hoyISO } from "../leads/pipeline.js";

// La ventana de enviarle algo al cliente es la del proyecto: se trae recién cuando se la pide.
const PedirAprobacion = lazy(() => import("../leads/PedirAprobacion"));

// EL PRESUPUESTO ACTUALIZADO, EN PANTALLA.
//
// El contrato rubro por rubro, y al lado lo que le hicieron las órdenes de
// cambio aprobadas, lo que le harían las que esperan firma, y lo que se quiera
// proyectar a mano. Las tres primeras cosas se arman solas con lo que ya está
// —los rubros y las órdenes— y no se guardan: abrirlo mañana con una orden más
// aprobada da otra matriz, y eso es lo que tiene que pasar.
//
// Lo único que se guarda es el ajuste a mano —las cantidades que se mueven y
// los rubros que todavía no existen—, como una proyección con nombre.
//
// SE GUARDA SOLA. Antes había que ponerle nombre y apretar "Guardar", y si
// faltaba el nombre el aviso salía arriba de todo, lejos del botón: se
// escribían los ajustes, se salía de la pantalla, y al volver no había nada.
// En la base no quedó ni una. Ahora cada cambio se guarda un segundo después
// de escribirlo, al entrar se abre la última, y al lado dice si quedó guardado.
// El presupuesto original, al lado, no cambia: es el papel que se firmó.
//
// SE VE SOLO LO QUE TIENE ALGO QUE DECIR, Y LA LIQUIDACIÓN TIENE SU TOTAL.
// Hernán, 8/12/2026, mirando una obra sin órdenes de cambio: «vigente… no
// entiendo para qué existe», «no está claro cuál es la liquidación total»,
// «el formato es confuso». La matriz mostraba siempre los siete grupos de
// columnas —en esa obra, cinco vacíos o repetidos—, la caja de proyectar a
// mano estaba siempre abierta, y lo que se liquida estaba escrito adentro de
// un párrafo. Proyectar a mano se abre cuando se lo pide, y «A liquidar hoy»
// es una tarjeta, la más visible.
//
// EL FORMATO, COMO LO DEJÓ EL 9/12/2026 (columnasQueSeVen): base, órdenes
// aprobadas, contrato vigente y liquidación se ven siempre, aunque la obra no
// tenga órdenes; lo por aprobar y el proyectado se prenden con un botón,
// arriba de la tabla, y el PDF y el Excel salen como esté la pantalla.
//
// Y ACÁ SE CARGA LO EJECUTADO. «Las cantidades ejecutadas se ponen en
// presupuesto actualizado con órdenes de cambio… ese es a la final la
// liquidación.» Al lado del vigente de cada rubro va lo que de verdad se
// ejecutó, y con eso sale lo que se liquida, según cómo se contrató la obra
// (liquidacion.js). Eso sí es real y se guarda al salir de la casilla: no es
// parte de ninguna proyección.
//
// Y LA LIQUIDACIÓN DE UN PROVEEDOR (Hernán, 8/12/2026). Además de las órdenes
// de cambio y de lo que se escribe a mano, se sube el papel del proveedor: lo
// que es igual al presupuesto actualiza lo ejecutado, y lo que viene a otro
// precio o no está entra en la matriz como rubro nuevo, en otro color, hasta
// que se decide si se cobra o se anula (liquidacionDeProveedor.js). No pasa
// por una orden de cambio.

const th = { padding: "5px 6px", fontSize: 9.5, color: colors.muted, letterSpacing: 0.3, fontWeight: 700, whiteSpace: "nowrap" };
const td = { padding: "5px 6px", fontSize: 11.5, verticalAlign: "top" };
const num = { textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };
// La raya que separa un grupo de columnas del siguiente.
const borde = { borderLeft: `1px solid ${colors.border}` };
const VIOLETA = "#6D28D9";
// Dónde queda anotado, en este aparato, si se ven lo por aprobar y el proyectado.
const LLAVE_DE_PROYECCION = "foreman_presupuesto_con_ordenes_proyeccion";
const VERDE = "#0F766E";
// El color de lo que espera una decisión: los rubros nuevos de una liquidación.
const AMBAR = "#B45309";
const FONDO_AMBAR = "#FEF3C7";

const Mov = ({ v, color }) => (!v ? null : (
  <span style={{ color: v < 0 ? colors.danger : (color || colors.ink) }}>{v > 0 ? "+" : "−"}{fmt(Math.abs(v))}</span>
));
const plata = v => `${v < 0 ? "−" : ""}$${fmt(Math.abs(v))}`;

export default function PanelPresupuestoActualizado({ obra, rubros, currentUser, modalidad: modalidadDeAfuera = null, onModalidad, onEjecutado }) {
  const [ordenes, setOrdenes] = useState([]);
  const [lineas, setLineas] = useState({});
  const [cargando, setCargando] = useState(true);
  const [conBorradores, setConBorradores] = useState(false);
  const [ocupado, setOcupado] = useState("");
  const [error, setError] = useState("");
  // Cómo va el guardado de la proyección, para decirlo donde se escribe.
  const [guardado, setGuardado] = useState({ estado: "", error: "", hora: null });
  const [intento, setIntento] = useState(0);
  const enVuelo = useRef(false);      // hay un guardado viajando
  const pendiente = useRef(false);    // hay algo escrito que todavía no salió
  const ultimo = useRef(null);        // lo que se guardaría ahora mismo
  const montado = useRef(true);

  // LO QUE SE PROYECTA A MANO. Se guarda tal como se escribe —"-", "-5"— para
  // que el campo no pelee con quien está tipeando; la cuenta lo lee como número.
  const [ajustes, setAjustes] = useState({});
  // LOS RUBROS QUE TODAVÍA NO SON DE NADIE: algo que viene, sin cotizar y sin
  // orden de cambio, escrito a mano con una estimación. Van al final.
  const [nuevos, setNuevos] = useState([]);
  const [recien, setRecien] = useState(null);
  // Proyectar a mano se abre cuando se lo pide; con algo escrito está abierto solo.
  const [proyectando, setProyectando] = useState(false);
  // LO POR APROBAR Y EL PROYECTADO, CON UN BOTÓN (Hernán, 9/12/2026: «que se
  // vean con un botón. No es necesario verlas siempre»). Queda como se dejó,
  // en este aparato.
  const [verProyeccion, setVerProyeccion] = useState(() => { try { return localStorage.getItem(LLAVE_DE_PROYECCION) === "1"; } catch { return false; } });
  const alternarProyeccion = () => setVerProyeccion(v => { try { localStorage.setItem(LLAVE_DE_PROYECCION, v ? "0" : "1"); } catch {} return !v; });
  const [simulaciones, setSimulaciones] = useState([]);
  const [simulacion, setSimulacion] = useState(null);   // la guardada que está abierta
  const [nombre, setNombre] = useState("");
  const [sinTabla, setSinTabla] = useState(false);
  // Lo ejecutado de cada renglón, lo que se está escribiendo en una casilla, y
  // cómo se cobra la obra.
  const [ejecutado, setEjecutado] = useState({});
  const [escritoEj, setEscritoEj] = useState({});
  const [sinEjecutado, setSinEjecutado] = useState(false);
  const [modalidad, setModalidad] = useState(modalidadDeAfuera || modalidadDe(obra));
  const [guardadoEj, setGuardadoEj] = useState({ estado: "", error: "", hora: null });
  // Las liquidaciones de los proveedores, el enlace a cada papel, lo que se
  // está escribiendo en una casilla de porcentaje y lo último que pasó.
  const [liquidaciones, setLiquidaciones] = useState([]);
  const [sinLiquidaciones, setSinLiquidaciones] = useState("");
  const [papeles, setPapeles] = useState({});
  const [escritoPct, setEscritoPct] = useState({});
  const [avisoLiq, setAvisoLiq] = useState({ texto: "", error: false });
  const [porAnular, setPorAnular] = useState(null);
  // Lo que se le está por enviar al cliente —la ventana abierta— y lo que ya salió.
  const [envio, setEnvio] = useState(null);
  const [enviada, setEnviada] = useState("");
  // SE RECORRE AGARRÁNDOLO, COMO EL CRONOGRAMA. Hernán, 18/11/2026: «en el
  // presupuesto actualizado quiero poder panear para navegar todo el archivo,
  // así como los cronogramas». La matriz tiene quince columnas y no entra en
  // ninguna pantalla; para moverla había que bajar hasta su barra, al final de
  // todos los rubros. Las dos tablas anchas —las órdenes y la matriz— se
  // agarran del fondo y se arrastran. De un casillero o de un botón no.
  const paneoDeOrdenes = useArrastrarParaRecorrer();
  const paneoDeLaMatriz = useArrastrarParaRecorrer();

  const cargarSimulaciones = useCallback(async () => {
    const r = await simulacionesDe(obra.id);
    setSimulaciones(r.simulaciones || []);
    setSinTabla(!!r.sinTabla);
    if (r.error && !r.sinTabla) setError(r.error);
    return r.simulaciones || [];
  }, [obra?.id]);

  useEffect(() => {
    let vivo = true;
    (async () => {
      setCargando(true);
      // LAS DOS COSAS ANTES DE DEJAR ESCRIBIR: las órdenes y la proyección
      // guardada. Si la matriz se abriera antes de que llegue la proyección,
      // lo que se escribiera en ese rato lo pisaría la guardada al llegar —o
      // nacería una segunda proyección al lado de la primera—.
      const [r, lista, ej, lq] = await Promise.all([cargarOrdenes(obra.id), cargarSimulaciones(), cargarEjecutado(obra.id), cargarLiquidaciones(obra.id)]);
      if (!vivo) return;
      setOrdenes(r.ordenes || []); setLineas(r.lineas || {});
      setEjecutado(ej.ejecutado || {}); setSinEjecutado(!!ej.sinTabla); setEscritoEj({});
      setLiquidaciones(lq.liquidaciones || []); setSinLiquidaciones(lq.error || ""); setEscritoPct({});
      setAvisoLiq({ texto: "", error: false }); setPorAnular(null);
      papelesDe(lq.liquidaciones || []).then(m => { if (vivo) setPapeles(m || {}); }, () => {});
      // AL ENTRAR SE ABRE LA ÚLTIMA PROYECCIÓN. Arrancar en blanco y dejar la
      // guardada escondida en una lista es lo mismo que no haberla guardado.
      const s = lista[0] || null;
      setSimulacion(s); setNombre(s?.nombre || "");
      setAjustes(s ? ajustesLimpios(s.ajustes) : {}); setNuevos(s ? nuevosDe(s.ajustes) : []);
      setGuardado({ estado: "", error: "", hora: null });
      setCargando(false);
    })();
    return () => { vivo = false; };
  }, [obra?.id, cargarSimulaciones]);

  const numeros = useMemo(() => ajustesLimpios(ajustes), [ajustes]);
  const escritos = useMemo(() => nuevosLimpios(nuevos), [nuevos]);
  const matriz = useMemo(
    () => presupuestoActualizado({ rubros, ordenes, lineasDeOrdenes: lineas, obra, conBorradores, ajustes: numeros, nuevos: escritos }),
    [rubros, ordenes, lineas, obra, conBorradores, numeros, escritos]);
  const renglones = useMemo(() => renglonesDeLaMatriz(matriz), [matriz]);
  const hayAjustes = Object.keys(numeros).length > 0 || escritos.length > 0;
  const proyecta = proyectando || hayAjustes;
  // Los grupos de columnas que se ven: lo por aprobar y el proyectado, con su
  // botón o mientras se proyecta a mano.
  const ve = useMemo(() => columnasQueSeVen(matriz, { proyectando: proyecta, proyeccion: verProyeccion }), [matriz, proyecta, verProyeccion]);
  // Cuántas órdenes esperan aprobación: se avisa al lado del botón, para que
  // esconder sus columnas no las haga olvidar.
  const pendientes = matriz.porAprobar?.length || 0;
  // LO PROYECTADO A MANO SE ESCRIBE EN LA MISMA MATRIZ, AL FINAL, que es donde
  // se lo busca: después de los bloques de las órdenes y antes del pie. Esos
  // renglones se dibujan aparte —son campos para escribir, no una lectura—,
  // así que acá se sacan los de la matriz y se deja la marca de dónde van.
  // Los rubros nuevos de las liquidaciones van antes, después de los bloques
  // de las órdenes: son reales, no una proyección.
  const filasDeLaTabla = useMemo(() => {
    // Con la proyección apagada, los bloques de las órdenes que esperan
    // aprobación no van: sus columnas no se ven y quedarían en blanco.
    const sin = (ve.porAprobar ? renglones : sinLoPendiente(renglones)).filter(r => !(r.tipo === "bloque" && r.manual) && !r.proyectada);
    const pie = sin.findIndex(r => r.tipo === "pie");
    const propios = [{ tipo: "deProveedor" }, { tipo: "proyectados" }];
    return pie < 0 ? [...sin, ...propios] : [...sin.slice(0, pie), ...propios, ...sin.slice(pie)];
  }, [renglones, ve.porAprobar]);
  const t = matriz.totales;
  // LO QUE DEJARON LAS LIQUIDACIONES DE LOS PROVEEDORES: contra qué renglones
  // se puede liquidar, los rubros nuevos que entraron y los del contrato que
  // tienen uno de otro precio esperando decisión.
  const { destinos, claveDelRubro } = useMemo(
    () => destinosDe({ matriz, rubros, ordenes, lineasDeOrdenes: lineas }), [matriz, rubros, ordenes, lineas]);
  const nuevosDeProveedor = useMemo(() => rubrosDeLasLiquidaciones(liquidaciones), [liquidaciones]);
  const sumaNuevos = useMemo(() => sumaDeNuevos(nuevosDeProveedor), [nuevosDeProveedor]);
  const enDiscusion = useMemo(() => rubrosEnDiscusion(liquidaciones), [liquidaciones]);
  // Los que una liquidación dejó en cero porque el proveedor no los trae.
  const noVinieron = useMemo(() => rubrosSinEjecutar(liquidaciones), [liquidaciones]);
  // Los del contrato que se cambiaron por un rubro nuevo: dejan de cobrarse acá.
  const cambiados = useMemo(() => rubrosCambiados(liquidaciones), [liquidaciones]);
  // LA LIQUIDACIÓN: lo vigente con lo ejecutado, más lo nuevo de los
  // proveedores que ya se decidió cobrar. No mira el ajuste a mano, que es una
  // proyección; mira lo que ya es contrato.
  const liq = useMemo(() => liquidacion({ matriz, ejecutado, modalidad, costos: costosDe(rubros), deProveedor: nuevosDeProveedor, cambiados }),
    [matriz, ejecutado, modalidad, rubros, nuevosDeProveedor, cambiados]);
  const subsLiq = useMemo(() => subtotalesDeLiquidacion(filasDeLaTabla, liq), [filasDeLaTabla, liq]);
  // El pie de la liquidación, en el orden de los renglones del pie: sin IVA, el IVA y el total.
  const piesLiq = matriz.iva > 0 ? [liq.totales.liquidacion, liq.totales.iva, liq.totales.conIva] : [liq.totales.liquidacion];
  // EL PROYECTADO, CON LAS CANTIDADES REALES (Hernán, 9/12/2026): en cuánto
  // termina la obra si se aprueba lo pendiente. Es la liquidación que saldría
  // con las órdenes por aprobar y el ajuste a mano ya dentro del contrato.
  const proy = useMemo(() => proyectadoReal({ matriz, ejecutado, modalidad, costos: costosDe(rubros), deProveedor: nuevosDeProveedor, cambiados }),
    [matriz, ejecutado, modalidad, rubros, nuevosDeProveedor, cambiados]);
  const subsProy = useMemo(() => subtotalesDeLiquidacion(filasDeLaTabla, proy.liq, "proyectado"), [filasDeLaTabla, proy]);
  const piesProy = matriz.iva > 0 ? [proy.totales.sinIva, proy.totales.iva, proy.totales.conIva] : [proy.totales.sinIva];
  const indiceDelPie = i => filasDeLaTabla.slice(0, i).filter(x => x.tipo === "pie").length;

  // Lo ejecutado se guarda al salir de la casilla, y dice al lado si quedó.
  async function anotar(r, valor) {
    const clave = claveDe(r);
    const antes = ejecutado[clave] ?? null;
    const ahora = cantidadEscrita(valor);
    const vacio = valor === "" || valor == null;
    if (ahora === antes && (ahora != null || vacio)) { setEscritoEj(x => { const y = { ...x }; delete y[clave]; return y; }); return; }
    setGuardadoEj({ estado: "guardando", error: "", hora: null });
    const e = await anotarEjecutado({ obra, clave, rubroId: r.deOrden ? null : r.id, valor, quien: currentUser });
    if (e) { setGuardadoEj({ estado: "error", error: e, hora: null }); return; }
    const mapa = { ...ejecutado };
    if (ahora == null) delete mapa[clave]; else mapa[clave] = ahora;
    setEjecutado(mapa);
    setEscritoEj(x => { const y = { ...x }; delete y[clave]; return y; });
    setGuardadoEj({ estado: "guardado", error: "", hora: new Date() });
    onEjecutado?.(mapa);
  }

  // ── LA LIQUIDACIÓN DE UN PROVEEDOR ──────────────────────────────────────
  // Lo ejecutado que cambió una liquidación, puesto en pantalla y avisado.
  const ponerCambios = cambios => {
    if (!cambios || !Object.keys(cambios).length) return;
    const mapa = { ...ejecutado };
    for (const [clave, cantidad] of Object.entries(cambios)) { if (cantidad == null) delete mapa[clave]; else mapa[clave] = cantidad; }
    setEjecutado(mapa);
    setEscritoEj(x => { const y = { ...x }; for (const clave of Object.keys(cambios)) delete y[clave]; return y; });
    onEjecutado?.(mapa);
  };
  const destinoDe = clave => destinos.find(d => String(d.clave) === String(clave)) || null;
  const comoQuedoElRubro = (clave, cambios) => {
    const d = destinoDe(clave);
    if (!d || !(String(clave) in (cambios || {}))) return "";
    const q = cambios[String(clave)];
    return ` El rubro ${d.numero} del presupuesto quedó ${q == null ? "sin medir, como estaba" : `con ${fmt(q)} ${d.unidad} ejecutados`}.`;
  };

  function liquidacionGuardada({ liquidacion: q, cambios, aviso }) {
    setLiquidaciones(l => [...l, q]);
    ponerCambios(cambios);
    papelesDe([q]).then(m => setPapeles(x => ({ ...x, ...(m || {}) })), () => {});
    const r = resumenDe(q);
    setAvisoLiq({ error: !!aviso, texto: aviso || `Liquidación aplicada: ${r.aplicadas} ${r.aplicadas === 1 ? "renglón actualizó" : "renglones actualizaron"} lo ejecutado`
      + (r.sinEjecutar ? `, ${r.sinEjecutar} ${r.sinEjecutar === 1 ? "rubro que no vino quedó" : "rubros que no vinieron quedaron"} en 0` : "")
      + (r.porDecidir ? ` y ${r.porDecidir} ${r.porDecidir === 1 ? "entró como rubro nuevo" : "entraron como rubros nuevos"}, por decidir: ${r.porDecidir === 1 ? "está" : "están"} en otro color, al final de la matriz.` : ".") });
  }

  async function decidir(x, estado) {
    const q = liquidaciones.find(l => l.id === x.liquidacionId);
    if (!q) return;
    setAvisoLiq({ texto: "Guardando…", error: false });
    const r = await decidirRenglon({ obra, liquidacion: q, linea: x.linea, estado, quien: currentUser });
    if (!r.lineas) { setAvisoLiq({ texto: `No se guardó: ${r.error}`, error: true }); return; }
    setLiquidaciones(l => l.map(k => (k.id === q.id ? { ...k, lineas: r.lineas } : k)));
    ponerCambios(r.cambios);
    // Qué pasó, también con el rubro del contrato cuando el nuevo es ese mismo a otro precio.
    const d = x.clase === OTRO_PRECIO ? destinoDe(x.clave) : null;
    const que = estado === SE_COBRA ? (d ? `Se cambia: se cobra el rubro nuevo ${x.numero}, y el rubro ${d.numero} del contrato deja de cobrarse.` : `Se cobra el rubro nuevo ${x.numero}.`)
      : estado === ANULADA ? `El rubro nuevo ${x.numero} quedó anulado: no se cobra.`
      : `${x.numero} volvió a quedar por decidir.${d && x.estado === SE_COBRA ? ` El rubro ${d.numero} del contrato vuelve a cobrarse.` : ""}`;
    setAvisoLiq({ error: !!r.error, texto: r.error ? `${que} Pero no se pudo anotar lo ejecutado: ${r.error}` : que + comoQuedoElRubro(x.clave, r.cambios) });
  }

  // El porcentaje propio de un rubro nuevo, al salir de su casilla. Sin
  // tocarla no se guarda nada; vacía, vuelve a valer el de la liquidación.
  async function guardarPct(x, valor) {
    if (valor === undefined) return;
    const limpiar = () => setEscritoPct(e => { const y = { ...e }; delete y[x.id]; return y; });
    if (String(valor) === (x.pctPropio ? String(x.pct) : "")) { limpiar(); return; }
    const e = await guardarPctDelRenglon(x.linea, valor);
    if (e) { setAvisoLiq({ texto: `No se guardó el porcentaje: ${e}`, error: true }); return; }
    const pct = valor === "" ? null : Number(String(valor).replace(",", "."));
    setLiquidaciones(l => l.map(k => (k.id === x.liquidacionId ? { ...k, lineas: k.lineas.map(f => (f.id === x.id ? { ...f, pct } : f)) } : k)));
    limpiar();
    setAvisoLiq({ texto: `Porcentaje de ${x.numero} guardado.`, error: false });
  }

  async function guardarPctGeneral(q, valor) {
    if (valor === "" || Number(valor) === Number(q.pct)) { setEscritoPct(e => { const y = { ...e }; delete y[`q${q.id}`]; return y; }); return; }
    const e = await guardarPctDeLaLiquidacion(q, valor);
    if (e) { setAvisoLiq({ texto: `No se guardó el porcentaje: ${e}`, error: true }); return; }
    setLiquidaciones(l => l.map(k => (k.id === q.id ? { ...k, pct: Number(String(valor).replace(",", ".")) } : k)));
    setEscritoPct(e2 => { const y = { ...e2 }; delete y[`q${q.id}`]; return y; });
    setAvisoLiq({ texto: "Porcentaje de la liquidación guardado: vale para sus rubros nuevos que no tienen uno propio.", error: false });
  }

  // Una liquidación subida por error no se borra: se anula, y se puede volver a poner.
  async function anular(q, si = true) {
    setPorAnular(null); setAvisoLiq({ texto: "Guardando…", error: false });
    const r = await anularLiquidacion({ obra, liquidacion: q, anular: si, quien: currentUser });
    if (r.error && !r.cambios) { setAvisoLiq({ texto: `No se guardó: ${r.error}`, error: true }); return; }
    setLiquidaciones(l => l.map(k => (k.id === q.id ? { ...k, anulada: si, anulada_nombre: si ? currentUser?.name || null : null } : k)));
    ponerCambios(r.cambios);
    setAvisoLiq({ error: !!r.error, texto: r.error ? `Quedó ${si ? "anulada" : "puesta de nuevo"}, pero no se pudo anotar lo ejecutado: ${r.error}`
      : si ? "Liquidación anulada: sus rubros nuevos ya no cuentan y lo ejecutado volvió a como estaba antes de ella."
        : "La liquidación volvió a contar, con las decisiones que tenía." });
  }

  async function cambiarModalidad(m) {
    const antes = modalidad;
    setModalidad(m); setGuardadoEj({ estado: "guardando", error: "", hora: null });
    const e = await guardarModalidad(obra, m);
    if (e) { setModalidad(antes); setGuardadoEj({ estado: "error", error: e, hora: null }); return; }
    setGuardadoEj({ estado: "guardado", error: "", hora: new Date() });
    onModalidad?.(m);
  }
  const borradores = ordenes.filter(o => o.estado === "borrador" && !o.anulada && (lineas[o.id] || []).length).length;
  // Cuánto ocupan los grupos de columnas que se ven.
  // N°, descripción y unidad; después la base —cantidad, precio unitario y
  // total, en el orden de un presupuesto (Hernán, 9/12/2026)— y lo demás.
  const FIJAS = 3;
  const antesDeLiquidar = 3 + (ve.aprobadas ? 5 : 0);
  // Lo que va entre la liquidación y el proyectado: por aprobar y el ajuste.
  const entreLiquidarYProyectar = (ve.porAprobar ? 3 : 0) + (ve.ajuste ? 2 : 0);
  const todasLasColumnas = FIJAS + antesDeLiquidar + 2 + entreLiquidarYProyectar + (ve.proyectado ? 2 : 0);
  // ── SE GUARDA SOLA ──────────────────────────────────────────────────────
  // Lo que se guardaría ahora mismo va en una referencia: el guardado sale un
  // segundo después del último cambio, y tiene que llevarse lo último escrito,
  // no lo que había cuando se armó el reloj.
  const idAbierta = simulacion?.id ?? null;
  const sinGuardar = faltaGuardar({ abierta: simulacion, ajustes: numeros, nuevos: escritos, nombre });
  const hayQueGuardar = !cargando && !sinTabla && sinGuardar;
  const firma = JSON.stringify([numeros, escritos, nombre.trim()]);
  ultimo.current = {
    id: idAbierta, obraId: obra.id, ajustes: numeros, nuevos: escritos, quien: currentUser,
    nombre: nombre.trim() || simulacion?.nombre || nombrePorDefecto(simulaciones),
  };

  const guardarAhora = useCallback(async () => {
    const que = ultimo.current;
    if (!que || enVuelo.current) return;
    enVuelo.current = true; pendiente.current = false;
    setGuardado({ estado: "guardando", error: "", hora: null });
    const r = await guardarSimulacion(que);
    enVuelo.current = false;
    if (!montado.current) return;
    if (r.error) { setGuardado({ estado: "error", error: r.error, hora: null }); return; }
    // Al quedar guardada pasa a ser la abierta: si mientras viajaba se escribió
    // algo más, deja de coincidir con lo guardado y sale otro guardado solo.
    setSimulacion(r.simulacion);
    setSimulaciones(l => [r.simulacion, ...l.filter(x => String(x.id) !== String(r.simulacion.id))]);
    setNombre(n => (n.trim() ? n : r.simulacion.nombre || ""));
    setGuardado({ estado: "guardado", error: "", hora: new Date() });
  }, []);

  useEffect(() => {
    if (!hayQueGuardar) { pendiente.current = false; return undefined; }
    pendiente.current = true;
    // Con uno viajando no sale otro: cuando vuelva, esto corre de nuevo.
    if (enVuelo.current) return undefined;
    const reloj = setTimeout(guardarAhora, 900);
    return () => clearTimeout(reloj);
  }, [hayQueGuardar, firma, idAbierta, intento, guardarAhora]);

  // AL SALIR DE LA PANTALLA, LO QUE QUEDÓ ESCRITO SE VA GUARDADO. Sin esto, lo
  // tipeado en el último segundo antes de cambiar de pestaña se perdía.
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      const que = ultimo.current;
      if (pendiente.current && que && (que.id || !enVuelo.current)) guardarSimulacion(que);
    };
  }, []);

  async function duplicar() {
    if (!simulacion) return;
    setOcupado("duplicar");
    const r = await guardarSimulacion({ ...ultimo.current, id: null, nombre: `${ultimo.current.nombre} (copia)` });
    setOcupado("");
    if (r.error) { setGuardado({ estado: "error", error: r.error, hora: null }); return; }
    setSimulaciones(l => [r.simulacion, ...l]);
    setSimulacion(r.simulacion); setNombre(r.simulacion.nombre || "");
    setGuardado({ estado: "guardado", error: "", hora: new Date() });
  }

  // Cómo quedó, dicho al lado de donde se escribe.
  const estadoDelGuardado = sinTabla ? null
    : guardado.estado === "error" ? (
      <span style={{ fontSize: 11.5, color: colors.danger, fontWeight: 600 }}>
        No se guardó: {guardado.error}{" "}
        <button onClick={() => setIntento(k => k + 1)}
          style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font, fontSize: 11.5,
            color: colors.danger, textDecoration: "underline" }}>reintentar</button>
      </span>
    ) : (hayQueGuardar || guardado.estado === "guardando") ? (
      <span style={{ fontSize: 11.5, color: colors.warning }}>Guardando…</span>
    ) : simulacion ? (
      <span style={{ fontSize: 11.5, color: colors.success, fontWeight: 600 }}>
        Guardado ✓{guardado.hora ? ` ${guardado.hora.toLocaleTimeString("es-EC", { hour: "2-digit", minute: "2-digit" })}` : ""}
      </span>
    ) : (
      <span style={{ fontSize: 11.5, color: colors.muted }}>Se guarda sola apenas escribas algo</span>
    );

  // El papel lleva lo mismo que la pantalla: la matriz, lo que se liquida y
  // los rubros nuevos de proveedores que ya se cobran.
  const datosDelPapel = () => ({ matriz, obra, simulacion: hayAjustes ? (nombre.trim() || simulacion?.nombre || "Proyección") : null,
    liq: sinEjecutado ? null : liq, deProveedor: nuevosDeProveedor, proyectado: proy, proyeccion: ve.proyectado });

  async function bajar(que) {
    setOcupado(que); setError("");
    try {
      if (que === "excel") await excelDelPresupuesto(datosDelPapel());
      else await pdfDelPresupuesto(datosDelPapel());
    } catch (e) { setError("No se pudo armar el archivo: " + e.message); }
    setOcupado("");
  }

  // ENVIÁRSELA AL CLIENTE (Hernán, 9/12/2026). El mismo PDF que se baja, tal
  // como está la pantalla, sale por el camino de siempre de lo que el cliente
  // aprueba: queda en el checklist de su proyecto, lo ve en su enlace y lo que
  // contesta entra al registro de aprobaciones (envioDeLaLiquidacion.js).
  async function enviarAlCliente() {
    setError(""); setEnviada("");
    const no = porQueNoSeEnvia(obra);
    if (no) { setError(no); return; }
    setOcupado("enviar");
    try {
      // Del proyecto, solo lo que hace falta: nunca todas sus columnas.
      const [{ data: lead, error: e1 }, equipo] = await Promise.all([
        supabase.from("leads").select("id,nombre,contacto,created_by").eq("id", obra.lead_id).maybeSingle(),
        supabase.from("usuarios").select("email").then(r => r.data || [], () => []),
      ]);
      if (e1 || !lead) { setError(`No se pudo leer el proyecto de esta obra${e1?.message ? `: ${e1.message}` : "."}`); return; }
      const datos = datosDelPapel();
      const conLiquidacion = hayLiquidacion(datos.liq, datos.deProveedor);
      const hoy = hoyISO();
      const pdf = await pdfDelPresupuesto(datos, "archivo");
      const archivo = new File([pdf], nombreDelPdf({ proyecto: lead.nombre, conLiquidacion, hoy }), { type: "application/pdf" });
      const descripcion = descripcionDeLoTrabajado({ matriz, liq: datos.liq, deProveedor: datos.deProveedor, conLiquidacion });
      setEnvio({ lead, equipo, deEntrada: deEntradaDelEnvio({ archivo, conLiquidacion, hoy, descripcion }) });
    } catch (e) { setError("No se pudo armar el PDF para enviarlo: " + e.message); }
    finally { setOcupado(""); }
  }

  function abrir(id) {
    const s = simulaciones.find(x => String(x.id) === String(id)) || null;
    setSimulacion(s); setNombre(s?.nombre || ""); setGuardado({ estado: "", error: "", hora: null });
    setAjustes(s ? ajustesLimpios(s.ajustes) : {});
    setNuevos(s ? nuevosDe(s.ajustes) : []);
  }

  async function borrar() {
    if (!simulacion || !window.confirm(`¿Borrar la proyección «${simulacion.nombre}»? Se pierden sus ajustes y sus rubros proyectados.`)) return;
    const err = await borrarSimulacion(simulacion.id);
    if (err) { setError(err); return; }
    setSimulacion(null); setNombre(""); setAjustes({}); setNuevos([]); setGuardado({ estado: "", error: "", hora: null });
    await cargarSimulaciones();
  }

  // Un rubro nuevo, vacío, para llenar. El id es solo para reconocerlo acá.
  const agregarNuevo = () => {
    const id = `n${Date.now().toString(36)}${Math.round(Math.random() * 1e4)}`;
    setProyectando(true);
    setNuevos(l => [...l, { id, descripcion: "", unidad: "", cantidad: "1", precio: "" }]);
    // El cursor queda en la descripción del renglón nuevo, y la pantalla baja
    // hasta él: está al final de la matriz, lejos del botón de arriba.
    setRecien(id);
  };
  const cambiarNuevo = (id, campo, valor) => setNuevos(l => l.map(x => (x.id === id ? { ...x, [campo]: valor } : x)));
  const quitarNuevo = id => setNuevos(l => l.filter(x => x.id !== id));

  const poner = (id, valor) => setAjustes(a => {
    const b = { ...a };
    if (valor === "" || valor == null) delete b[id]; else b[id] = valor;
    return b;
  });

  if (cargando) return <div style={{ textAlign: "center", color: colors.muted, padding: "30px 0", fontSize: 13 }}>Armando el presupuesto actualizado…</div>;

  const tarjeta = (label, valor, color, nota) => (
    <div style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: "9px 12px", minWidth: 150 }}>
      <div style={{ fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.4 }}>{label}</div>
      <div style={{ fontSize: 17, fontWeight: 700, color, fontVariantNumeric: "tabular-nums" }}>{plata(valor)}</div>
      <div style={{ fontSize: 10, color: colors.muted }}>{nota}</div>
    </div>
  );
  // Con IVA, el número del pie: el mismo que el del presupuesto y el de cada orden.
  const con = k => (matriz.iva > 0 ? `${plata(matriz.totalesConIva[k])} con IVA` : "");
  const caja = { background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 14, marginBottom: 12 };

  // ── LOS RUBROS PROYECTADOS, AL FINAL DE LA MATRIZ ───────────────────────
  // El bloque está siempre, aunque esté vacío: es la única forma de que se
  // encuentre dónde se agregan. Cada renglón se escribe en las mismas
  // columnas de la matriz —descripción, unidad y precio a la izquierda, la
  // cantidad en AJUSTE A MANO— y su total cae en PROYECTADO.
  const campoDeMatriz = { width: "100%", boxSizing: "border-box", padding: "3px 6px", fontSize: 11.5, fontFamily: colors.font,
    border: `1px solid ${VIOLETA}`, borderRadius: 5, outline: "none", background: "#fff", color: colors.ink };
  const subProyectados = matriz.proyectados.sub;
  const numeroDe = id => {
    const k = escritos.findIndex(x => x.id === id);
    return k < 0 ? "" : `P-${String(k + 1).padStart(2, "0")}`;
  };
  const seccionProyectados = (
    <Fragment key="proyectados">
      <tr style={{ background: "#EDE9FE", borderTop: `2px solid ${VIOLETA}` }}>
        <td colSpan={FIJAS} style={{ ...td, fontWeight: 700, fontSize: 11, color: colors.ink, letterSpacing: 0.2 }}>
          RUBROS PROYECTADOS · sin cotizar y sin orden de cambio
          <span style={{ marginLeft: 8, fontSize: 9.5, fontWeight: 700, borderRadius: 9, padding: "1px 6px", color: VIOLETA, background: "#fff" }}>ESTIMADO</span>
          <div style={{ fontWeight: 400, fontSize: 10.5, color: colors.inkSoft, marginTop: 2, lineHeight: 1.45, maxWidth: 560 }}>
            Lo que todavía no está en el contrato ni en ninguna orden de cambio, pero ya se sabe que viene. Escribí acá qué es,
            cuánto y a cuánto lo estimás, sin IVA: suma solo al proyectado
            {matriz.honorariosPct > 0 ? `, con su ${matriz.honorariosPct} % de honorarios en el rubro de honorarios` : ""}.
          </div>
        </td>
        <td colSpan={antesDeLiquidar + 2 + (ve.porAprobar ? 3 : 0)} style={{ ...td, ...borde }} />
        <td style={{ ...td, ...borde }} />
        <td style={{ ...td, ...num, fontWeight: 700, fontSize: 11 }}><Mov v={subProyectados.manual} color={VIOLETA} /></td>
        <td style={{ ...td, ...borde }} />
        <td style={{ ...td, ...num, fontWeight: 700, fontSize: 11, color: colors.inkSoft }}>{subProyectados.proyectado ? fmt(subProyectados.proyectado) : ""}</td>
      </tr>
      {nuevos.map(x => {
        const cantidad = Number(x.cantidad) || 0;
        const total = Math.round(cantidad * (Number(x.precio) || 0) * 100) / 100;
        return (
          <tr key={x.id} style={{ borderTop: `1px solid ${colors.neutralSoft}`, background: "#F5F3FF" }}>
            <td style={{ ...td, color: colors.muted, whiteSpace: "nowrap" }}>{numeroDe(x.id)}</td>
            <td style={{ ...td, minWidth: 220 }}>
              <div style={{ display: "flex", gap: 5, alignItems: "center" }}>
                <input value={x.descripcion} autoFocus={x.id === recien}
                  onChange={e => cambiarNuevo(x.id, "descripcion", e.target.value)}
                  placeholder="Qué es: letrero de fachada, cortinas, señalética…" style={campoDeMatriz} />
                <button onClick={() => quitarNuevo(x.id)} title="Quitar este rubro"
                  style={{ background: "none", border: "none", cursor: "pointer", color: colors.muted, display: "flex", padding: 0 }}>
                  <X size={14} />
                </button>
              </div>
            </td>
            <td style={td}>
              <input value={x.unidad} onChange={e => cambiarNuevo(x.id, "unidad", e.target.value)} placeholder="und"
                title="Unidad: u, m2, glb…" style={{ ...campoDeMatriz, width: 48, textAlign: "center" }} />
            </td>
            <td style={{ ...td, ...borde }} />
            <td style={{ ...td, ...num }}>
              <input type="number" step="any" value={x.precio} onChange={e => cambiarNuevo(x.id, "precio", e.target.value)}
                placeholder="precio" title="Precio unitario estimado, sin IVA" style={{ ...campoDeMatriz, width: 78, textAlign: "right" }} />
            </td>
            <td style={td} />
            <td colSpan={antesDeLiquidar - 3 + 2 + (ve.porAprobar ? 3 : 0)} style={{ ...td, ...borde }} />
            <td style={{ ...td, ...num, ...borde }}>
              <input type="number" step="any" value={x.cantidad} onChange={e => cambiarNuevo(x.id, "cantidad", e.target.value)}
                placeholder="cant" title="Cantidad" style={{ ...campoDeMatriz, width: 62, textAlign: "right" }} />
            </td>
            <td style={{ ...td, ...num }}>
              {total ? <Mov v={total} color={VIOLETA} /> : <span style={{ fontSize: 10, color: colors.warning }}>falta el precio</span>}
            </td>
            <td style={{ ...td, ...num, ...borde }}>{cantidad ? fmt(cantidad) : ""}</td>
            <td style={{ ...td, ...num, fontWeight: 600 }}>{total ? fmt(total) : ""}</td>
          </tr>
        );
      })}
      <tr style={{ background: "#F5F3FF" }}>
        <td colSpan={todasLasColumnas} style={{ ...td, padding: "8px 6px" }}>
          <button onClick={agregarNuevo}
            style={{ display: "inline-flex", alignItems: "center", gap: 5, cursor: "pointer", background: VIOLETA, color: "#fff",
              border: "none", borderRadius: 6, padding: "5px 12px", fontFamily: colors.font, fontSize: 12, fontWeight: 600 }}>
            <Plus size={13} /> Agregar un rubro
          </button>
          <span style={{ marginLeft: 10, fontSize: 11, color: colors.inkSoft }}>
            {nuevos.length
              ? "Se guardan solos y salen en el PDF y el Excel. Cuando uno pase a una orden de cambio o al presupuesto, quitalo de acá con la ✕ para que no se cuente dos veces."
              : "Todavía no agregaste ninguno."}
          </span>
          <span style={{ marginLeft: 10 }}>{estadoDelGuardado}</span>
        </td>
      </tr>
    </Fragment>
  );

  // ── LOS RUBROS NUEVOS DE LOS PROVEEDORES, EN LA MATRIZ ──────────────────
  // Van como rubros, donde se los busca, y en otro color mientras esperan una
  // decisión: «de tal manera de poder tomar la alerta y decidir si se cambia o
  // se anula». Solo tienen cantidad y monto en EJECUTADO · LIQUIDACIÓN: no
  // son del contrato ni de ninguna orden.
  const enlace = { background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font, fontSize: 11, textDecoration: "underline" };
  const botonDeDecidir = color => ({ cursor: "pointer", fontFamily: colors.font, fontSize: 11.5, fontWeight: 600, borderRadius: 6,
    padding: "3px 10px", border: `1px solid ${color}`, background: "#fff", color });
  const pastilla = (texto, color, fondo) => (
    <span style={{ marginLeft: 8, fontSize: 9.5, fontWeight: 700, borderRadius: 9, padding: "1px 6px", color, background: fondo, whiteSpace: "nowrap" }}>{texto}</span>
  );
  const avisoDeLiquidacion = avisoLiq.texto ? (
    <div role="status" className="aviso-de-liquidacion" style={{ fontSize: 11.5, fontWeight: 600, marginTop: 4, lineHeight: 1.5,
      color: avisoLiq.error ? colors.danger : VERDE }}>{avisoLiq.texto}</div>
  ) : null;
  const seccionDeProveedor = nuevosDeProveedor.length === 0 ? null : (
    <Fragment key="deProveedor">
      <tr className="bloque-de-proveedores" style={{ background: FONDO_AMBAR, borderTop: `2px solid ${AMBAR}` }}>
        <td colSpan={FIJAS} style={{ ...td, fontWeight: 700, fontSize: 11, color: colors.ink, letterSpacing: 0.2 }}>
          ADICIONALES · rubros nuevos de la liquidación de proveedores, sin orden de cambio
          {sumaNuevos.cuantosPorDecidir > 0 && pastilla(`${sumaNuevos.cuantosPorDecidir} POR DECIDIR`, AMBAR, "#fff")}
          <div style={{ fontWeight: 400, fontSize: 10.5, color: colors.inkSoft, marginTop: 2, lineHeight: 1.45, maxWidth: 560 }}>
            Lo que un proveedor liquidó a otro precio, o que no estaba en el presupuesto. Cada uno se cobra a lo del proveedor más
            su porcentaje, sin IVA. Mientras está por decidir no suma a la liquidación.
          </div>
          {avisoDeLiquidacion}
        </td>
        <td colSpan={antesDeLiquidar} style={{ ...td, ...borde }} />
        <td style={{ ...td, ...borde }} />
        <td style={{ ...td, ...num, fontWeight: 700, fontSize: 11, color: VERDE }}>{sumaNuevos.seCobra ? fmt(sumaNuevos.seCobra) : ""}</td>
        {entreLiquidarYProyectar > 0 && <td colSpan={entreLiquidarYProyectar} style={{ ...td, ...borde }} />}
        {/* Lo que ya se cobra está en la liquidación, y por eso también en el proyectado. */}
        {ve.proyectado && (
          <>
            <td style={{ ...td, ...borde }} />
            <td style={{ ...td, ...num, fontWeight: 700, fontSize: 11, color: colors.inkSoft }}>{sumaNuevos.seCobra ? fmt(sumaNuevos.seCobra) : ""}</td>
          </>
        )}
      </tr>
      {nuevosDeProveedor.map(x => {
        const porDecidir = x.estado === POR_DECIDIR;
        const anulado = x.estado === ANULADA;
        const d = x.clave != null ? destinoDe(x.clave) : null;
        const deOtroPrecio = x.clase === OTRO_PRECIO;
        return (
          <tr key={`lp${x.id}`} className={`rubro-de-proveedor ${x.estado}`}
            style={{ borderTop: `1px solid ${colors.neutralSoft}`, background: porDecidir ? "#FFFBEB" : anulado ? "transparent" : "#F0FDFA" }}>
            <td style={{ ...td, color: colors.muted, whiteSpace: "nowrap", borderLeft: `3px solid ${porDecidir ? AMBAR : anulado ? colors.border : VERDE}` }}>{x.numero}</td>
            <td style={{ ...td, minWidth: 220, color: anulado ? colors.muted : colors.ink }}>
              <span style={{ textDecoration: anulado ? "line-through" : "none" }}>{x.descripcion}</span>
              {porDecidir ? pastilla("POR DECIDIR", AMBAR, FONDO_AMBAR) : anulado ? pastilla("ANULADO", colors.muted, colors.neutralSoft) : pastilla("SE COBRA", VERDE, "#CCFBF1")}
              <div style={{ fontSize: 10.5, color: anulado ? colors.muted : colors.inkSoft, marginTop: 2, lineHeight: 1.6 }}>
                {x.proveedor || "Proveedor"} ·{" "}
                {deOtroPrecio && d
                  ? <>es el rubro {d.numero}{d.costo != null ? `, que tenía a $${fmt(d.costo)}` : ""}: lo liquida a ${fmt(x.costo)}</>
                  : <>no estaba en el presupuesto: lo liquida a ${fmt(x.costo)}</>}
                {!anulado && (
                  <>
                    {" "}+{" "}
                    <input type="number" min="0" step="any" aria-label={`Porcentaje de beneficio de ${x.descripcion}`}
                      value={escritoPct[x.id] ?? (x.pctPropio ? x.pct : "")} placeholder={String(x.pct)}
                      onChange={e => setEscritoPct(v => ({ ...v, [x.id]: e.target.value }))}
                      onBlur={() => guardarPct(x, escritoPct[x.id])}
                      title="Porcentaje de beneficio de este rubro. Vacío: vale el de su liquidación."
                      style={{ width: 52, padding: "1px 4px", fontSize: 11, textAlign: "right", fontFamily: colors.font,
                        border: `1px solid ${x.pctPropio ? AMBAR : colors.border}`, borderRadius: 5, outline: "none", background: "#fff" }} /> %
                  </>
                )}
              </div>
              <div style={{ display: "flex", gap: 7, alignItems: "center", flexWrap: "wrap", marginTop: 4 }}>
                {porDecidir ? (
                  <>
                    <button onClick={() => decidir(x, SE_COBRA)} style={botonDeDecidir(VERDE)}>{deOtroPrecio ? "Se cambia" : "Se cobra"}</button>
                    <button onClick={() => decidir(x, ANULADA)} style={botonDeDecidir(colors.danger)}>Se anula</button>
                    <span style={{ fontSize: 10.5, color: colors.inkSoft, lineHeight: 1.45 }}>
                      {deOtroPrecio
                        ? "Se cambia: se cobra este, y el del contrato deja de cobrarse. Se anula: vale el del contrato, por esta cantidad."
                        : "Se cobra: entra a la liquidación. Se anula: no se cobra."}
                    </span>
                  </>
                ) : (
                  <>
                    <span style={{ fontSize: 10.5, color: colors.muted }}>
                      {anulado ? "No se cobra como rubro nuevo" : "Entra a la liquidación"}{x.decididoNombre ? ` · lo decidió ${x.decididoNombre}` : ""}
                    </span>
                    <button onClick={() => decidir(x, POR_DECIDIR)} style={{ ...enlace, color: colors.muted }}>volver a dejarlo por decidir</button>
                  </>
                )}
              </div>
            </td>
            <td style={{ ...td, textAlign: "center", color: colors.muted }}>{x.unidad}</td>
            <td style={{ ...td, ...borde }} />
            <td style={{ ...td, ...num, color: colors.muted }}>{anulado ? "" : fmt(x.precio)}</td>
            <td style={td} />
            {antesDeLiquidar > 3 && <td colSpan={antesDeLiquidar - 3} style={{ ...td, ...borde }} />}
            <td style={{ ...td, ...num, ...borde, color: anulado ? colors.muted : colors.ink }}>{fmt(x.cantidad)}</td>
            <td className="se-liquida" style={{ ...td, ...num, fontWeight: 700, color: porDecidir ? AMBAR : VERDE }}>
              {anulado ? "" : fmt(x.total)}
              {porDecidir && <div style={{ fontSize: 9.5, fontWeight: 600 }}>por decidir: no suma</div>}
            </td>
            {entreLiquidarYProyectar > 0 && <td colSpan={entreLiquidarYProyectar} style={{ ...td, ...borde }} />}
            {ve.proyectado && (
              <>
                <td style={{ ...td, ...num, ...borde }}>{x.estado === SE_COBRA ? fmt(x.cantidad) : ""}</td>
                <td style={{ ...td, ...num, fontWeight: 600 }}>{x.estado === SE_COBRA ? fmt(x.total) : ""}</td>
              </>
            )}
          </tr>
        );
      })}
    </Fragment>
  );

  return (
    <div style={{ fontFamily: colors.font }}>
      {envio && (
        <Suspense fallback={null}>
          <PedirAprobacion lead={envio.lead} modo="enviar" deEntrada={envio.deEntrada} users={envio.equipo} currentUser={currentUser}
            onEnviado={r => setEnviada(loQuePaso(r))} onCerrar={() => setEnvio(null)} />
        </Suspense>
      )}
      <div style={caja}>
        <div style={{ display: "flex", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 260, fontSize: 12, color: colors.inkSoft, lineHeight: 1.55 }}>
            <div style={{ fontWeight: 700, color: colors.ink, fontSize: 13 }}>Presupuesto actualizado</div>
            El contrato rubro por rubro. <strong>A liquidar hoy</strong> es lo que se cobra con las cantidades ejecutadas.
            {ve.aprobadas && <> <strong>Contrato vigente</strong> es la base más las órdenes de cambio aprobadas.</>}
            {ve.porAprobar && <> <strong>Por aprobar</strong> va aparte: no suma hasta que el cliente apruebe.</>}
            {ve.proyectado && <> <strong>Proyectado</strong> es en cuánto termina la obra si se aprueba lo pendiente
              {ve.ajuste ? " y con el ajuste a mano" : ""}, con las cantidades reales.</>}
            {" "}Todo sin IVA; el impuesto se suma al pie.
          </div>
          <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
            <Button variant="outline" size="sm" disabled={!!ocupado} onClick={() => bajar("excel")}>
              <FileSpreadsheet size={13} /> {ocupado === "excel" ? "Armando…" : "Bajar en Excel"}
            </Button>
            <Button variant="primary" size="sm" disabled={!!ocupado} onClick={() => bajar("pdf")}>
              <Download size={13} /> {ocupado === "pdf" ? "Armando…" : "Bajar en PDF"}
            </Button>
            <Button variant="outline" size="sm" className="enviar-al-cliente" disabled={!!ocupado} onClick={enviarAlCliente}
              title="Le manda este PDF al cliente para que lo apruebe o lo comente desde su enlace, con copia a tu correo">
              <Send size={13} /> {ocupado === "enviar" ? "Armando…" : "Enviar al cliente"}
            </Button>
          </div>
        </div>
        {enviada && (
          <div className="enviada-al-cliente" role="status" style={{ fontSize: 12, color: colors.success, marginTop: 8, lineHeight: 1.5 }}>
            {enviada}
          </div>
        )}
        {/* LO QUE TODAVÍA NO SALIÓ DE LA OFICINA NO VA EN UN PAPEL PARA EL
            CLIENTE, salvo que alguien lo decida: un borrador es un precio que
            todavía puede cambiar. */}
        {borradores > 0 && (
          <label style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 11.5, color: colors.inkSoft, marginTop: 9, cursor: "pointer" }}>
            <input type="checkbox" checked={conBorradores} onChange={e => setConBorradores(e.target.checked)} />
            Incluir en «por aprobar» {borradores === 1 ? "la orden que está" : `las ${borradores} órdenes que están`} en borrador,
            que todavía no se {borradores === 1 ? "mandó" : "mandaron"} al cliente
          </label>
        )}
        {/* Lo que el papel no lleva se dice antes de bajarlo. */}
        {sumaNuevos.cuantosPorDecidir > 0 && (
          <div className="no-sale-en-el-papel" style={{ fontSize: 11.5, color: AMBAR, marginTop: 8, lineHeight: 1.5 }}>
            {sumaNuevos.cuantosPorDecidir === 1 ? "El rubro nuevo que está por decidir no sale" : `Los ${sumaNuevos.cuantosPorDecidir} rubros nuevos que están por decidir no salen`} en
            el PDF ni en el Excel: entran cuando decidas si se cobran.
          </div>
        )}
        {error && <div style={{ fontSize: 12, color: colors.danger, marginTop: 8, lineHeight: 1.5 }}>{error}</div>}
      </div>

      {/* LOS TOTALES, EN EL ORDEN EN QUE SE SUMAN: la película de la obra, con
          los mismos pasos siempre. La liquidación es la que más se ve: es la
          que se cobra. Lo por aprobar y el proyectado —que parte de la
          liquidación, no del contrato— van cuando se prende su botón. */}
      <div className="totales-del-presupuesto" style={{ display: "flex", gap: 9, flexWrap: "wrap", marginBottom: 12, alignItems: "stretch" }}>
        {tarjeta("PRESUPUESTO BASE", t.base, colors.ink, <>el contrato firmado{matriz.iva > 0 ? <><br />{con("base")}</> : null}</>)}
        {ve.aprobadas && tarjeta(`ÓRDENES APROBADAS · ${matriz.ordenesAprobadas.cuantas}`, t.aprobado, t.aprobado < 0 ? colors.danger : colors.ink, con("aprobado"))}
        {ve.aprobadas && tarjeta("CONTRATO VIGENTE", t.vigente, colors.brand, <>base + órdenes aprobadas{matriz.iva > 0 ? <><br />{con("vigente")}</> : null}</>)}
        {!sinEjecutado && (
          <div className="tarjeta-de-liquidacion" style={{ background: "#F0FDFA", border: `2px solid ${VERDE}`, borderRadius: colors.radiusMd,
            padding: "9px 14px", minWidth: 210 }}>
            <div style={{ fontSize: 9.5, fontWeight: 700, color: VERDE, letterSpacing: 0.4 }}>A LIQUIDAR HOY · TOTAL DE LA LIQUIDACIÓN</div>
            <div style={{ fontSize: 21, fontWeight: 700, color: VERDE, fontVariantNumeric: "tabular-nums" }}>{plata(liq.totales.liquidacion)}</div>
            <div style={{ fontSize: 10.5, color: colors.inkSoft, lineHeight: 1.5 }}>
              {matriz.iva > 0 ? <><strong style={{ color: colors.ink }}>{plata(liq.totales.conIva)} con IVA</strong><br /></> : null}
              {liq.totales.contraElVigente !== 0
                ? <>{liq.totales.contraElVigente > 0 ? "+" : "−"}{plata(Math.abs(liq.totales.contraElVigente))} contra {ve.aprobadas ? "el contrato vigente" : "el presupuesto base"}</>
                : <>igual {ve.aprobadas ? "al contrato vigente" : "al presupuesto base"}</>}
              {" · "}{liq.totales.medidos} de {liq.totales.medidos + liq.totales.sinMedir} rubros medidos
              {sumaNuevos.cuantosPorDecidir > 0 && (
                <div style={{ color: AMBAR, fontWeight: 600 }}>
                  + {plata(liq.totales.porDecidir)} por decidir, que todavía no suma
                </div>
              )}
            </div>
          </div>
        )}
        {ve.porAprobar && tarjeta(`POR APROBAR · ${matriz.porAprobar.length}`, t.porAprobar, colors.warning, <>no suma hasta que se apruebe{matriz.iva > 0 ? <><br />{con("porAprobar")}</> : null}</>)}
        {matriz.ajuste.hay && tarjeta("AJUSTE A MANO", t.manual, VIOLETA, <>una proyección: no se cobra{matriz.iva > 0 ? <><br />{con("manual")}</> : null}</>)}
        {ve.proyectado && tarjeta("PROYECTADO", proy.totales.sinIva, colors.inkSoft,
          <>lo que se liquida + por aprobar{ve.ajuste ? " + ajuste" : ""}{matriz.iva > 0 ? <><br />{plata(proy.totales.conIva)} con IVA</> : null}</>)}
      </div>

      {/* ── CADA ORDEN, ENTERA ────────────────────────────────────────
          En la matriz una orden queda repartida: sus cambios de cantidad en
          el rubro de cada uno, su honorario en el rubro de honorarios, y lo
          nuevo en su bloque. Acá va lo que vale cada una, con los mismos
          números del documento que el cliente firma. */}
      {matriz.ordenes.length > 0 && (
        <div ref={paneoDeOrdenes.cajaRef} onMouseDown={paneoDeOrdenes.agarrar} className="se-recorre"
          style={{ ...caja, padding: 0, overflowX: "auto", ...paneoDeOrdenes.estilo }}>
          <div style={{ padding: "9px 12px 5px", fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4 }}>
            LAS ÓRDENES DE CAMBIO, CADA UNA CON SU VALOR
          </div>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 860 }}>
            <thead>
              <tr style={{ background: colors.bg }}>
                {["ORDEN", "TÍTULO", "ESTADO", "ADICIONES", "REDUCCIONES", "NETO", "HONORARIOS", "SUBTOTAL SIN IVA", "IVA", "TOTAL"].map((h, i) => (
                  <th key={h} style={{ ...th, textAlign: i >= 3 ? "right" : "left" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matriz.ordenes.map(o => (
                <tr key={o.id} style={{ borderTop: `1px solid ${colors.neutralSoft}` }}>
                  <td style={{ ...td, fontWeight: 700, whiteSpace: "nowrap" }}>{o.codigo}</td>
                  <td style={td}>{o.titulo}</td>
                  <td style={{ ...td, fontSize: 10, fontWeight: 700, whiteSpace: "nowrap",
                    color: o.estado === "APROBADA" ? colors.success : colors.warning }}>{o.estado}</td>
                  <td style={{ ...td, ...num }}>{fmt(o.adiciones)}</td>
                  <td style={{ ...td, ...num, color: o.reducciones ? colors.danger : colors.muted }}>{o.reducciones ? `−${fmt(Math.abs(o.reducciones))}` : ""}</td>
                  <td style={{ ...td, ...num }}>{plata(o.neto)}</td>
                  <td style={{ ...td, ...num }}>{plata(o.honorarios)}</td>
                  <td style={{ ...td, ...num, fontWeight: 600 }}>{plata(o.subtotal)}</td>
                  <td style={{ ...td, ...num, color: colors.muted }}>{plata(o.iva)}</td>
                  <td style={{ ...td, ...num, fontWeight: 700 }}>{plata(o.total)}</td>
                </tr>
              ))}
              {[["TOTAL DE LAS APROBADAS", matriz.ordenesAprobadas, colors.success], ["TOTAL DE LAS QUE ESPERAN APROBACIÓN", matriz.ordenesPorAprobar, colors.warning]]
                .filter(([, x]) => x.cuantas > 0).map(([texto, x, color]) => (
                  <tr key={texto} style={{ background: colors.bg, borderTop: `1px solid ${colors.border}` }}>
                    <td colSpan={5} style={{ ...td, textAlign: "right", fontWeight: 700, fontSize: 10.5, color }}>{texto}</td>
                    <td style={{ ...td, ...num, fontWeight: 700 }}>{plata(x.neto)}</td>
                    <td style={{ ...td, ...num, fontWeight: 700 }}>{plata(x.honorarios)}</td>
                    <td style={{ ...td, ...num, fontWeight: 700 }}>{plata(x.subtotal)}</td>
                    <td style={{ ...td, ...num, color: colors.muted }}>{plata(x.iva)}</td>
                    <td style={{ ...td, ...num, fontWeight: 700 }}>{plata(x.total)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ── PROYECTAR A MANO ──────────────────────────────────────────
          "Si sacamos esto y bajamos aquello, ¿en cuánto queda?". Se escribe
          la cantidad que se suma o se resta en la columna AJUSTE de cada
          rubro, y los honorarios se mueven solos. No toca el contrato ni el
          control: es una proyección, y se guarda sola. */}
      {!proyecta && (
        <div className="proyectar-cerrado" style={{ ...caja, borderLeft: `3px solid ${VIOLETA}`, padding: "9px 12px", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 240, fontSize: 12, color: colors.inkSoft, lineHeight: 1.5 }}>
            <strong style={{ color: colors.ink }}>Proyectar a mano.</strong> Para probar «si sacamos esto y sumamos aquello, ¿en cuánto queda?».
            Es una estimación: no se cobra y no toca el contrato ni lo ejecutado.
            {simulaciones.length > 0 && <> Hay {simulaciones.length === 1 ? "una proyección guardada" : `${simulaciones.length} proyecciones guardadas`}.</>}
          </div>
          <Button variant="outline" size="sm" onClick={() => setProyectando(true)}>Proyectar a mano</Button>
        </div>
      )}
      {proyecta && (
      <div className="proyectar-abierto" style={{ ...caja, borderLeft: `3px solid ${VIOLETA}` }}>
        <div style={{ fontSize: 12, color: colors.inkSoft, lineHeight: 1.55 }}>
          {!hayAjustes && (
            <button onClick={() => setProyectando(false)}
              style={{ float: "right", background: "none", border: "none", cursor: "pointer", fontFamily: colors.font, fontSize: 11.5,
                color: colors.muted, textDecoration: "underline" }}>cerrar</button>
          )}
          <strong style={{ color: colors.ink }}>Proyectar a mano.</strong> En la columna <strong style={{ color: VIOLETA }}>AJUSTE</strong> de
          cada rubro escribí cuánta cantidad sumás o restás: <strong>5</strong> para aumentar, <strong>−5</strong> para reducir, o
          «quitar» para sacar el rubro entero. Va al precio del contrato. Y lo que todavía no está en ninguna orden ni se
          cotizó se agrega abajo, como rubro nuevo, con una estimación.
          {matriz.honorariosPct > 0
            ? <> Los honorarios se ajustan solos, con el {matriz.honorariosPct} % del contrato, en su rubro.</>
            : <> Esta obra no tiene honorarios cargados en el contrato, así que el ajuste no mueve ninguno.</>}
          {" "}No toca el contrato ni el control de obra.
        </div>
        {matriz.ajuste.hay && (
          <div style={{ fontSize: 12, color: colors.ink, marginTop: 6 }}>
            El ajuste suma <strong style={{ color: matriz.ajuste.neto < 0 ? colors.danger : VIOLETA }}>{plata(matriz.ajuste.neto)}</strong> en rubros
            {matriz.ajuste.cuantosNuevos > 0 && matriz.ajuste.enNuevos !== 0 && (
              <> ({plata(matriz.ajuste.enNuevos)} {matriz.ajuste.cuantosNuevos === 1 ? "del rubro nuevo" : `de los ${matriz.ajuste.cuantosNuevos} rubros nuevos`}
                {matriz.ajuste.enRubros !== 0 && <> y {plata(matriz.ajuste.enRubros)} de cantidades del contrato</>})</>
            )}
            {matriz.ajuste.honorarios !== 0 && <> y <strong style={{ color: matriz.ajuste.honorarios < 0 ? colors.danger : VIOLETA }}>{plata(matriz.ajuste.honorarios)}</strong> en honorarios</>}
            : <strong>{plata(matriz.ajuste.total)}</strong> sin IVA, {plata(matriz.totalesConIva.manual)} con IVA.
          </div>
        )}
        {/* ── LO QUE TODAVÍA NO ES NI UNA ORDEN ──────────────────────────
            Un trabajo que se sabe que viene: no está en el contrato, no se
            cotizó y no tiene orden de cambio, pero ya mueve el número que el
            cliente quiere ver. Se escribe AL FINAL DE LA MATRIZ, en su bloque;
            este botón agrega el renglón y lleva hasta ahí. */}
        <div style={{ marginTop: 10, paddingTop: 9, borderTop: `1px dashed ${colors.border}`, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 260, fontSize: 12, color: colors.inkSoft, lineHeight: 1.55 }}>
            <strong style={{ color: colors.ink }}>Rubros nuevos, todavía sin cotizar.</strong> Lo que no está en el contrato ni en
            ninguna orden de cambio pero ya se sabe que viene se escribe <strong>al final de la matriz</strong>, en el bloque
            violeta «Rubros proyectados»: qué es, cuánto y a cuánto lo estimás.
            {nuevos.length > 0 && <> Hay {nuevos.length === 1 ? "uno escrito" : `${nuevos.length} escritos`}.</>}
          </div>
          <button onClick={agregarNuevo}
            style={{ display: "inline-flex", alignItems: "center", gap: 5, cursor: "pointer", background: VIOLETA, color: "#fff",
              border: "none", borderRadius: 6, padding: "6px 12px", fontFamily: colors.font, fontSize: 12, fontWeight: 600 }}>
            <Plus size={13} /> Agregar un rubro nuevo
          </button>
        </div>

        <div style={{ display: "flex", gap: 7, alignItems: "center", flexWrap: "wrap", marginTop: 9 }}>
          {simulaciones.length > 0 && (
            <select value={simulacion?.id || ""} onChange={e => abrir(e.target.value)} title="Qué proyección está abierta"
              style={{ ...inputStyle, padding: "5px 8px", fontSize: 12, width: "auto", maxWidth: 260 }}>
              {simulaciones.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}
              <option value="">＋ Otra proyección, en blanco</option>
            </select>
          )}
          <input value={nombre} onChange={e => setNombre(e.target.value)} placeholder="Nombre de la proyección (opcional)"
            style={{ ...inputStyle, padding: "5px 8px", fontSize: 12, width: 230 }} />
          {estadoDelGuardado}
          {simulacion && (
            <Button variant="outline" size="sm" disabled={!!ocupado || hayQueGuardar} onClick={duplicar}>
              {ocupado === "duplicar" ? "Copiando…" : "Hacer una copia"}
            </Button>
          )}
          {hayAjustes && (
            <button onClick={() => { if (window.confirm("¿Sacar todos los ajustes y los rubros proyectados de esta proyección?")) { setAjustes({}); setNuevos([]); } }}
              style={{ background: "none", border: "none", cursor: "pointer", fontFamily: colors.font, fontSize: 11.5,
                color: colors.muted, textDecoration: "underline" }}>
              limpiar los ajustes
            </button>
          )}
          {simulacion && (
            <button onClick={borrar} title="Borrar esta proyección"
              style={{ background: "none", border: "none", cursor: "pointer", color: colors.danger, display: "flex" }}>
              <Trash2 size={13} />
            </button>
          )}
        </div>
        {sinTabla && (
          <div style={{ fontSize: 11.5, color: colors.warning, marginTop: 7, lineHeight: 1.5 }}>
            Para guardar la proyección falta correr la migración 169. Mientras tanto podés ajustar y bajar el PDF o el
            Excel, pero al salir de esta pantalla los ajustes se pierden.
          </div>
        )}
      </div>
      )}

      {/* LA LIQUIDACIÓN. Cómo se cobra la obra, cuánto va medido y cuánto se
          liquida hoy. Lo ejecutado se escribe abajo, en la matriz, al lado del
          vigente de cada rubro. */}
      <div className="barra-de-liquidacion" style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd,
        padding: "10px 12px", marginBottom: 10 }}>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <strong style={{ fontSize: 12.5, color: VERDE }}>Liquidación</strong>
          <label style={{ fontSize: 11.5, color: colors.inkSoft, display: "inline-flex", alignItems: "center", gap: 6 }}>
            El contrato es
            <select aria-label="Cómo se cobra el contrato" value={modalidad} disabled={sinEjecutado}
              onChange={e => cambiarModalidad(e.target.value)} style={{ ...inputStyle, padding: "4px 8px", fontSize: 12, width: "auto" }}>
              {Object.entries(MODALIDADES).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
            </select>
          </label>
          <span style={{ fontSize: 11.5, color: colors.muted }}>{MODALIDADES[modalidad].dice}</span>
          <span role="status" className="guardado-de-ejecutado"
            style={{ fontSize: 11, marginLeft: "auto", color: guardadoEj.estado === "error" ? colors.danger : colors.muted }}>
            {guardadoEj.estado === "guardando" ? "Guardando…"
              : guardadoEj.estado === "guardado" ? `Guardado ${guardadoEj.hora?.toLocaleTimeString("es-EC", { hour: "2-digit", minute: "2-digit" }) || ""}`
              : guardadoEj.estado === "error" ? guardadoEj.error : ""}
          </span>
        </div>
        {sinEjecutado ? (
          <div style={{ fontSize: 11.5, color: colors.warning, marginTop: 6, lineHeight: 1.5 }}>
            Para cargar lo ejecutado y armar la liquidación falta correr la migración 179 en Supabase.
          </div>
        ) : (
          <div style={{ fontSize: 12, color: colors.inkSoft, marginTop: 6, lineHeight: 1.55 }}>
            Escribí la cantidad ejecutada de cada rubro en la columna <strong style={{ color: VERDE }}>LIQUIDACIÓN</strong> de la tabla.
            El que no tenga cantidad todavía no se midió y se liquida por lo contratado.
            {/* El total ya está arriba, en su tarjeta: acá va solo lo que lo explica. */}
            {liq.totales.honorarios + liq.totales.honorariosDeNuevos !== 0
              && <> De la diferencia, {plata(liq.totales.honorarios + liq.totales.honorariosDeNuevos)} son honorarios.</>}
            {sumaNuevos.cuantosSeCobran > 0 && (
              <> Incluye <strong style={{ color: VERDE }}>{plata(liq.totales.nuevos)}</strong> de{" "}
                {sumaNuevos.cuantosSeCobran === 1 ? "un rubro nuevo" : `${sumaNuevos.cuantosSeCobran} rubros nuevos`} de proveedores
                {liq.totales.reemplazado > 0 && <>, que {sumaNuevos.cuantosSeCobran === 1 ? "reemplaza" : "reemplazan"} {plata(liq.totales.reemplazado)} del contrato</>}.</>
            )}
            {sumaNuevos.cuantosPorDecidir > 0 && (
              <div className="por-decidir" style={{ color: AMBAR, fontWeight: 600 }}>
                Por decidir: {plata(liq.totales.porDecidir)} sin IVA{matriz.iva > 0 ? `, ${plata(liq.totales.porDecidirConIva)} con IVA` : ""}, en{" "}
                {sumaNuevos.cuantosPorDecidir === 1 ? "un rubro nuevo" : `${sumaNuevos.cuantosPorDecidir} rubros nuevos`} de proveedores.
                No está en el total de la liquidación: se suma cuando decidas cada uno, al final de la tabla.
              </div>
            )}
          </div>
        )}
        {/* LA LIQUIDACIÓN DE UN PROVEEDOR: subirla, mirarla y aplicarla. Y la
            lista de las que ya se subieron, cada una con su papel. */}
        {!sinEjecutado && (
          <SubirLiquidacionDeProveedor obra={obra} rubros={rubros} destinos={destinos} claveDelRubro={claveDelRubro}
            ejecutado={ejecutado} currentUser={currentUser} bloqueado={sinLiquidaciones} onGuardada={liquidacionGuardada} />
        )}
        {liquidaciones.length > 0 && (
          <div className="liquidaciones-de-proveedores" style={{ marginTop: 9, paddingTop: 7, borderTop: `1px dashed ${colors.border}` }}>
            {liquidaciones.map(q => {
              const r = resumenDe(q);
              return (
                <div key={q.id} className="liquidacion-de-proveedor" style={{ display: "flex", gap: 9, alignItems: "center", flexWrap: "wrap",
                  fontSize: 11.5, color: q.anulada ? colors.muted : colors.inkSoft, padding: "3px 0" }}>
                  <strong style={{ color: q.anulada ? colors.muted : colors.ink, textDecoration: q.anulada ? "line-through" : "none" }}>
                    {q.proveedor || q.titulo || "Liquidación"}
                  </strong>
                  {papeles[q.id] && <a href={papeles[q.id]} target="_blank" rel="noreferrer" style={{ color: colors.brand }}>ver el papel</a>}
                  {q.anulada ? (
                    <span>anulada{q.anulada_nombre ? ` por ${q.anulada_nombre}` : ""}: no cuenta</span>
                  ) : (
                    <>
                      <span>
                        {r.renglones} renglones · {r.aplicadas} {r.aplicadas === 1 ? "actualizó" : "actualizaron"} lo ejecutado
                        {r.sinEjecutar > 0 && <> · {r.sinEjecutar} {r.sinEjecutar === 1 ? "rubro en 0 por no venir" : "rubros en 0 por no venir"}</>}
                        {r.porDecidir > 0 && <> · <strong style={{ color: AMBAR }}>{r.porDecidir} por decidir</strong></>}
                        {r.seCobran > 0 && <> · {r.seCobran} {r.seCobran === 1 ? "se cobra" : "se cobran"}</>}
                        {r.anuladas > 0 && <> · {r.anuladas} {r.anuladas === 1 ? "anulado" : "anulados"}</>}
                      </span>
                      <label style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                        beneficio
                        <input type="number" min="0" step="any" aria-label={`Porcentaje de beneficio de la liquidación de ${q.proveedor || "proveedor"}`}
                          value={escritoPct[`q${q.id}`] ?? Number(q.pct)}
                          onChange={e => setEscritoPct(v => ({ ...v, [`q${q.id}`]: e.target.value }))}
                          onBlur={e => guardarPctGeneral(q, e.target.value)}
                          title="El porcentaje de sus rubros nuevos que no tienen uno propio"
                          style={{ ...inputStyle, padding: "2px 5px", fontSize: 11.5, width: 56, textAlign: "right" }} /> %
                      </label>
                    </>
                  )}
                  {porAnular === q.id ? (
                    <>
                      <span style={{ color: colors.danger }}>¿Anularla? Sus rubros nuevos dejan de contar y lo ejecutado vuelve a como estaba.</span>
                      <button onClick={() => anular(q, true)} style={{ ...enlace, color: colors.danger, fontWeight: 700 }}>Sí, anular</button>
                      <button onClick={() => setPorAnular(null)} style={{ ...enlace, color: colors.muted }}>No</button>
                    </>
                  ) : q.anulada ? (
                    <button onClick={() => anular(q, false)} style={{ ...enlace, color: colors.muted }}>volver a ponerla</button>
                  ) : (
                    <button onClick={() => setPorAnular(q.id)} style={{ ...enlace, color: colors.muted }}>anular</button>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {avisoDeLiquidacion}
      </div>

      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", margin: "0 2px 5px" }}>
        <div className="como-se-recorre" style={{ flex: 1, minWidth: 240, fontSize: 10.5, color: colors.muted }}>
          Para recorrerlo, agarralo con el mouse y arrastrá: a los costados corre la tabla; arriba y abajo, la página.
        </div>
        {/* LO POR APROBAR Y EL PROYECTADO SE PRENDEN ACÁ. El PDF y el Excel
            salen como esté la pantalla. Mientras se proyecta a mano se ven
            siempre: ahí es donde se lee en cuánto queda. */}
        {proyecta ? (
          <span className="proyeccion-a-la-vista" style={{ fontSize: 10.5, color: colors.muted }}>
            Por aprobar y proyectado se ven mientras haya una proyección a mano.
          </span>
        ) : (
          <>
            {!verProyeccion && pendientes > 0 && (
              <span className="hay-por-aprobar" style={{ fontSize: 11, color: colors.warning, fontWeight: 600 }}>
                {pendientes === 1 ? "Hay 1 orden por aprobar" : `Hay ${pendientes} órdenes por aprobar`}: {plata(t.porAprobar)} sin IVA.
              </span>
            )}
            <Button className="boton-de-proyeccion" variant={verProyeccion ? "secondary" : "outline"} size="sm" onClick={alternarProyeccion}
              title="Muestra u oculta las órdenes por aprobar y el proyectado, en la pantalla, el PDF y el Excel">
              {verProyeccion ? "Ocultar por aprobar y proyectado" : "Ver por aprobar y proyectado"}
            </Button>
          </>
        )}
      </div>
      <div ref={paneoDeLaMatriz.cajaRef} onMouseDown={paneoDeLaMatriz.agarrar} className="se-recorre matriz-del-presupuesto"
        style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, overflowX: "auto", ...paneoDeLaMatriz.estilo }}>
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: Math.max(760, 75 * todasLasColumnas) }}>
          <thead>
            <tr className="grupos-de-columnas" style={{ background: colors.bg }}>
              <th colSpan={FIJAS} style={th} />
              <th colSpan={3} style={{ ...th, ...borde, textAlign: "center", color: colors.ink }}>PRESUPUESTO BASE</th>
              {ve.aprobadas && <th colSpan={3} style={{ ...th, ...borde, textAlign: "center", color: colors.ink }}>ÓRDENES APROBADAS</th>}
              {ve.aprobadas && <th colSpan={2} style={{ ...th, ...borde, textAlign: "center", color: colors.brand }}>CONTRATO VIGENTE</th>}
              <th colSpan={2} style={{ ...th, ...borde, textAlign: "center", color: VERDE }}>LIQUIDACIÓN</th>
              {ve.porAprobar && <th colSpan={3} style={{ ...th, ...borde, textAlign: "center", color: colors.warning }}>ÓRDENES POR APROBAR</th>}
              {ve.ajuste && <th colSpan={2} style={{ ...th, ...borde, textAlign: "center", color: VIOLETA }}>AJUSTE A MANO</th>}
              {ve.proyectado && <th colSpan={2} style={{ ...th, ...borde, textAlign: "center", color: colors.ink }}>PROYECTADO</th>}
            </tr>
            <tr style={{ background: colors.bg, borderBottom: `1px solid ${colors.border}` }}>
              <th style={{ ...th, textAlign: "left" }}>N°</th>
              <th style={{ ...th, textAlign: "left" }}>DESCRIPCIÓN</th>
              <th style={th}>UND</th>
              <th style={{ ...th, ...num, ...borde }}>CANT</th><th style={{ ...th, ...num }}>P. UNIT</th><th style={{ ...th, ...num }}>TOTAL</th>
              {ve.aprobadas && <><th style={{ ...th, ...num, ...borde }}>± CANT</th><th style={{ ...th, ...num }}>± TOTAL</th><th style={th}>ORDEN</th></>}
              {ve.aprobadas && <><th style={{ ...th, ...num, ...borde }}>CANT</th><th style={{ ...th, ...num }}>TOTAL</th></>}
              <th style={{ ...th, ...num, ...borde, color: VERDE }}>EJECUTADO</th><th style={{ ...th, ...num, color: VERDE }}>SE LIQUIDA</th>
              {ve.porAprobar && <><th style={{ ...th, ...num, ...borde }}>± CANT</th><th style={{ ...th, ...num }}>± TOTAL</th><th style={th}>ORDEN</th></>}
              {ve.ajuste && <><th style={{ ...th, ...num, ...borde }}>± CANT</th><th style={{ ...th, ...num }}>± TOTAL</th></>}
              {ve.proyectado && <><th style={{ ...th, ...num, ...borde }}>CANT</th><th style={{ ...th, ...num }}>TOTAL</th></>}
            </tr>
          </thead>
          <tbody>
            {filasDeLaTabla.map((r, i) => {
              if (r.tipo === "proyectados") return ve.ajuste ? seccionProyectados : null;
              if (r.tipo === "deProveedor") return seccionDeProveedor;
              if (r.tipo === "capitulo" || r.tipo === "bloque") {
                const e = { ...td, ...num, fontWeight: 700, fontSize: 11, color: colors.inkSoft };
                return (
                  <tr key={`c${i}`} style={{ background: colors.neutralSoft }}>
                    <td colSpan={FIJAS} style={{ ...td, fontWeight: 700, fontSize: 11, color: colors.ink, letterSpacing: 0.2 }}>
                      {r.nombre}
                      {r.tipo === "bloque" && (
                        <span style={{ marginLeft: 8, fontSize: 9.5, fontWeight: 700, borderRadius: 9, padding: "1px 6px",
                          color: r.manual ? VIOLETA : r.estado === "APROBADA" ? colors.success : colors.warning,
                          background: r.manual ? "#EDE9FE" : r.estado === "APROBADA" ? colors.successSoft : colors.warningSoft }}>{r.estado}</span>
                      )}
                      {/* EL SUBTOTAL DE ESTE BLOQUE NO ES LA ORDEN ENTERA: lo dice acá. */}
                      {r.tipo === "bloque" && r.aclaracion && (
                        <div style={{ fontWeight: 400, fontSize: 10.5, color: colors.inkSoft, marginTop: 2, lineHeight: 1.45, maxWidth: 560 }}>
                          {r.aclaracion}
                        </div>
                      )}
                    </td>
                    <td style={{ ...e, ...borde }} /><td style={e} /><td style={e}>{r.sub.base ? fmt(r.sub.base) : ""}</td>
                    {ve.aprobadas && <><td style={{ ...e, ...borde }} /><td style={e}><Mov v={r.sub.aprobado} /></td><td style={e} /></>}
                    {ve.aprobadas && <><td style={{ ...e, ...borde }} /><td style={e}>{r.sub.vigente ? fmt(r.sub.vigente) : ""}</td></>}
                    <td style={{ ...e, ...borde }} /><td style={{ ...e, color: VERDE }}>{subsLiq[i] ? fmt(subsLiq[i]) : ""}</td>
                    {ve.porAprobar && <><td style={{ ...e, ...borde }} /><td style={e}><Mov v={r.sub.porAprobar} /></td><td style={e} /></>}
                    {ve.ajuste && <><td style={{ ...e, ...borde }} /><td style={e}><Mov v={r.sub.manual} color={VIOLETA} /></td></>}
                    {ve.proyectado && <><td style={{ ...e, ...borde }} /><td style={e}>{subsProy[i] ? fmt(subsProy[i]) : ""}</td></>}
                  </tr>
                );
              }
              if (r.tipo === "pie") {
                const e = { ...td, ...num, fontWeight: r.fuerte ? 700 : 400, fontSize: r.fuerte ? 12.5 : 11.5,
                  color: r.fuerte ? colors.ink : colors.muted };
                const v = r.valores;
                return (
                  <tr key={`p${i}`} style={{ background: colors.bg, borderTop: `1px solid ${colors.border}` }}>
                    <td colSpan={FIJAS} style={{ ...e, textAlign: "right" }}>{r.etiqueta}</td>
                    <td style={{ ...e, ...borde }} /><td style={e} /><td style={e}>{plata(v.base)}</td>
                    {ve.aprobadas && <><td style={{ ...e, ...borde }} /><td style={e}>{plata(v.aprobado)}</td><td style={e} /></>}
                    {ve.aprobadas && <><td style={{ ...e, ...borde }} /><td style={{ ...e, color: r.fuerte ? colors.brand : e.color }}>{plata(v.vigente)}</td></>}
                    <td style={{ ...e, ...borde }} /><td className="pie-de-liquidacion" style={{ ...e, color: r.fuerte ? VERDE : e.color }}>{plata(piesLiq[indiceDelPie(i)] ?? 0)}</td>
                    {ve.porAprobar && <><td style={{ ...e, ...borde }} /><td style={e}>{plata(v.porAprobar)}</td><td style={e} /></>}
                    {ve.ajuste && <><td style={{ ...e, ...borde }} /><td style={{ ...e, color: v.manual ? VIOLETA : e.color }}>{v.manual ? plata(v.manual) : ""}</td></>}
                    {ve.proyectado && <><td style={{ ...e, ...borde }} /><td className="pie-del-proyectado" style={e}>{plata(piesProy[indiceDelPie(i)] ?? v.proyectado)}</td></>}
                  </tr>
                );
              }
              // Un rubro al que algo le pasó se tiene que ver de un vistazo
              // entre ciento veinte que no cambiaron.
              const movido = r.aprobado.total || r.aprobado.ordenes.length || r.manual.total
                || (ve.porAprobar && (r.porAprobar.total || r.porAprobar.ordenes.length));
              const ajustable = !r.deOrden && !r.honorario;
              // Lo que este rubro tendría sin el ajuste: es lo que "quitar" saca.
              const sinAjuste = Math.round((r.vigente.cantidad + r.porAprobar.cantidad) * 10000) / 10000;
              const escrito = ajustes[r.id];
              // Lo ejecutado y lo que se liquida de este renglón.
              const clave = claveDe(r);
              const l = liq.porFila[clave];
              const medible = seMide(r) && !sinEjecutado;
              // Su proyectado, con las cantidades reales.
              const py = proy.porFila[clave] || r.proyectado;
              return (
                <tr key={r.id} style={{ borderTop: `1px solid ${colors.neutralSoft}`,
                  background: r.manual.total || r.proyectada ? "#F5F3FF" : movido && !r.deOrden ? "#FFFBEB" : "transparent" }}>
                  <td style={{ ...td, color: colors.muted, whiteSpace: "nowrap" }}>{r.numero}</td>
                  <td style={{ ...td, color: colors.ink, minWidth: 220 }}>
                    {r.descripcion}
                    {noVinieron[clave] && Number(ejecutado[clave]) === 0 && (
                      <div className="no-vino" style={{ fontSize: 10, color: colors.muted, fontWeight: 600 }}>
                        no vino en la liquidación de {noVinieron[clave]}: 0 ejecutado.
                      </div>
                    )}
                    {cambiados[clave] && (
                      <div className="lo-reemplaza" style={{ fontSize: 10, color: VERDE, fontWeight: 600 }}>
                        {l?.reemplazado
                          ? `se cambió por ${cambiados[clave].numeros.join(", ")}: se cobra el rubro nuevo, abajo, y este no.`
                          : `una parte se cambió por ${cambiados[clave].numeros.join(", ")}, abajo: acá queda lo que el proveedor liquidó al precio del contrato.`}
                      </div>
                    )}
                    {enDiscusion[clave] && (
                      <div className="en-discusion" style={{ fontSize: 10, color: AMBAR, fontWeight: 600 }}>
                        en discusión: {enDiscusion[clave]} lo liquidó a otro precio. Se decide abajo, en la liquidación de proveedores.
                      </div>
                    )}
                    {r.proyectada && !r.manual.total && (
                      <div style={{ fontSize: 10, color: colors.warning }}>falta el precio: todavía no suma</div>
                    )}
                    {r.honorario && !r.deOrden && (
                      <div style={{ fontSize: 10, color: colors.muted }}>se mueve con las órdenes y con el ajuste a mano</div>
                    )}
                    {ve.proyectado && py.mandaLoMedido && (
                      <div className="manda-lo-medido" style={{ fontSize: 10, color: colors.muted, fontWeight: 600 }}>
                        ya está medido: en el proyectado vale lo ejecutado, y lo pendiente de este rubro no se suma otra vez.
                      </div>
                    )}
                  </td>
                  <td style={{ ...td, textAlign: "center", color: colors.muted }}>{r.unidad}</td>
                  <td style={{ ...td, ...num, ...borde }}>{r.base.cantidad ? fmt(r.base.cantidad) : ""}</td>
                  <td style={{ ...td, ...num, color: colors.muted }}>{r.precio ? fmt(r.precio) : ""}</td>
                  <td style={{ ...td, ...num }}>{r.base.total ? fmt(r.base.total) : ""}</td>
                  {ve.aprobadas && (
                    <>
                      <td style={{ ...td, ...num, ...borde }}><Mov v={r.aprobado.cantidad} /></td>
                      <td style={{ ...td, ...num }}><Mov v={r.aprobado.total} /></td>
                      <td style={{ ...td, textAlign: "center", fontSize: 10, color: colors.success, whiteSpace: "nowrap" }}>{r.aprobado.ordenes.join(", ")}</td>
                      <td style={{ ...td, ...num, ...borde }}>{r.vigente.cantidad ? fmt(r.vigente.cantidad) : ""}</td>
                      <td style={{ ...td, ...num, fontWeight: 600 }}>{r.vigente.total ? fmt(r.vigente.total) : ""}</td>
                    </>
                  )}
                  <td style={{ ...td, ...num, ...borde }}>
                    {/* El que se cambió por un rubro nuevo no se escribe a mano: manda la liquidación del proveedor. */}
                    {medible && cambiados[clave] && <span style={{ color: colors.muted }}>{fmt(l?.ejecutada || 0)}</span>}
                    {medible && !cambiados[clave] && (
                      <input type="number" min="0" step="any" aria-label={`Ejecutado de ${r.descripcion}`}
                        value={escritoEj[clave] ?? (ejecutado[clave] ?? "")} placeholder={fmt(r.vigente.cantidad)}
                        onChange={e => setEscritoEj(x => ({ ...x, [clave]: e.target.value }))}
                        onBlur={e => anotar(r, e.target.value)}
                        title="Cantidad ejecutada. Vacío: todavía no se midió y se liquida por lo contratado."
                        style={{ width: 66, padding: "2px 5px", fontSize: 11.5, textAlign: "right", fontFamily: colors.font,
                          border: `1px solid ${ejecutado[clave] != null ? VERDE : colors.border}`, borderRadius: 5, outline: "none", background: "#fff" }} />
                    )}
                  </td>
                  <td className="se-liquida" style={{ ...td, ...num, fontWeight: l?.medida || l?.deltaCobro ? 700 : 400,
                    color: !l ? colors.muted : l.deltaCobro < 0 ? colors.danger : l.deltaCobro > 0 ? VERDE : l.medida ? colors.ink : colors.muted }}>
                    {l && (l.cobra || l.medida) ? fmt(l.cobra) : ""}
                  </td>
                  {ve.porAprobar && (
                    <>
                      <td style={{ ...td, ...num, ...borde }}><Mov v={r.porAprobar.cantidad} /></td>
                      <td style={{ ...td, ...num }}><Mov v={r.porAprobar.total} /></td>
                      <td style={{ ...td, textAlign: "center", fontSize: 10, color: colors.warning, whiteSpace: "nowrap" }}>{r.porAprobar.ordenes.join(", ")}</td>
                    </>
                  )}
                  {ve.ajuste && (
                  <td style={{ ...td, ...num, ...borde }}>
                    {ajustable ? (
                      <>
                        <input type="number" step="any" value={escrito ?? ""} placeholder="±"
                          onChange={e => poner(r.id, e.target.value)}
                          title="Cantidad que se suma, o se resta si es negativa"
                          style={{ width: 62, padding: "2px 5px", fontSize: 11.5, textAlign: "right", fontFamily: colors.font,
                            border: `1px solid ${escrito ? VIOLETA : colors.border}`, borderRadius: 5, outline: "none",
                            color: Number(escrito) < 0 ? colors.danger : colors.ink, background: "#fff" }} />
                        {sinAjuste > 0 && (
                          <div>
                            <button onClick={() => poner(r.id, r.manual.cantidad === -sinAjuste ? "" : String(-sinAjuste))}
                              style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font,
                                fontSize: 9.5, color: colors.muted, textDecoration: "underline" }}>
                              {r.manual.cantidad === -sinAjuste ? "volver a poner" : "quitar"}
                            </button>
                          </div>
                        )}
                      </>
                    ) : r.proyectada ? <Mov v={r.manual.cantidad} color={VIOLETA} /> : null}
                  </td>
                  )}
                  {ve.ajuste && <td style={{ ...td, ...num }}><Mov v={r.manual.total} color={VIOLETA} /></td>}
                  {ve.proyectado && (
                    <>
                      <td style={{ ...td, ...num, ...borde }}>{py.cantidad ? fmt(py.cantidad) : ""}</td>
                      <td className="proyectado-del-rubro" style={{ ...td, ...num, fontWeight: 600 }}>{py.total ? fmt(py.total) : (movido || l?.medida ? "0,00" : "")}</td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* LAS DIFERENCIAS DE CANTIDAD que salen de lo ejecutado: qué le hace
          cada una a lo que se cobra y al beneficio. Las mismas se ven en
          Diferencias. */}
      <DiferenciasDeCantidad liq={liq} />
    </div>
  );
}
