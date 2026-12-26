import { useState, useEffect, useCallback, useRef, useMemo, lazy, Suspense } from "react";
import { creditoDisponible } from "./cuentasProveedor";
import { ArrowLeft } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { conTraza } from "../../lib/origenes";
import { vivas } from "../../lib/queCambio";
import { colors } from "../../theme/colors";
import { sincronizarCapitulos } from "./sincronizarCapitulos";
import { agruparOrdenesAprobadas } from "./agruparOrdenes.js";
import Button from "../../components/ui/Button";
import { fmt, calcularControl, agrupar, totalesObra, repartirSolicitudes } from "./calculos";
import TablaControl from "./TablaControl";
// CON OTRO NOMBRE, Y NO ES UN CAPRICHO.
//
// Acá abajo hay un `const totales = totalesObra(grupos)` —los totales de la
// obra, un objeto— y esta importación se llamaba igual. La línea que suma los
// beneficios decía `totales(beneficios)` creyendo llamar a la función, y lo que
// encontraba era el objeto: "totales is not a function", y la obra entera en
// blanco.
//
// No se notó durante meses porque ese renglón solo se dibuja cuando la obra
// TIENE beneficios cargados, y hasta hoy no había ninguno en toda la base. El
// día que apareció el primero —el margen de la OC-01 de Plaza Lagos— se llevó
// la pantalla puesta.
import { resultadoDeLaObra } from "./resultadoDeLaObra.js";
import { cargarEjecutado } from "./ejecutado.js";
import { cargarOrdenes } from "./ordenesDeCambio";
import { liquidacionDeLaObra, modalidadDe } from "./liquidacion.js";
import { medidosPorRubro } from "./medidosDelControl.js";
import { cuadreConElPresupuesto, comoSeDice as comoSeDiceElCuadre } from "./cuadreConElPresupuesto.js";
import PanelFacturas from "./PanelFacturas";
import PanelPlanillas from "./PanelPlanillas";
import LibroFacturas from "./LibroFacturas";
import PanelAlertas from "./PanelAlertas";
import { alertasDeLaObra } from "./contadoDosVeces.js";
import PanelActividades from "./PanelActividades";
import PresupuestoOriginal from "./PresupuestoOriginal";
import PanelPresupuestoActualizado from "./PanelPresupuestoActualizado";
import PanelCurar from "./PanelCurar";
import PanelBeneficios from "./PanelBeneficios";
import PanelDiferencias from "./PanelDiferencias";
import SiSeRompe from "../../components/SiSeRompe";
import ExportarPlanilla from "./ExportarPlanilla";
import PanelOrdenesCambio from "./PanelOrdenesCambio";
import { comprometidoPorGrupo } from "./calculos";
import { renglonesConDestino } from "../compras/compras";
import { ordenesPorRenglones } from "../compras/repartoDeLaCompra";
import { rubrosParaGastar } from "./presupuestoParaGastar.js";
import { quitasDeLaObra } from "./quitasDeOrdenes.js";
import { beneficiosSobreLoQueQueda } from "./beneficiosConOrdenes.js";
import { bloqueDeOrdenesPorAprobar, ivaDelControl } from "./gastosPorAprobar.js";
import ModalFactura from "./ModalFactura";
import { abrirArchivo } from "../../lib/archivos";

// Las dos pantallas de plata bajan aparte. No es solo peso: quien no tiene el
// permiso no descarga el código, así que no hay forma de llegar a esa pantalla
// escribiendo una URL o tocando un estado desde la consola. Esconder un botón
// es cortesía; no mandar el código es la cerradura.
const PanelFondos = lazy(() => import("./PanelFondos"));
const PanelProveedores = lazy(() => import("./PanelProveedores"));
const PanelComprado = lazy(() => import("./PanelComprado"));
const Cargando = () => <div style={{ textAlign: "center", color: colors.muted, padding: "30px 0", fontSize: 12.5 }}>Cargando…</div>;

export default function VistaObra({ obra, currentUser, puede, onVolver, entrarEn = null }) {
  // La obra no tiene nombre propio: se llama como su proyecto, y el
  // presupuesto del que salió va de detalle. Se leen ahora y no se copian, así
  // renombrar cualquiera de los dos se ve acá sin tocar nada más.
  const [cadena, setCadena] = useState({ proyecto: null, presupuesto: null });
  // El presupuesto que se firmó y sus renglones, para revisar que el control
  // siga diciendo lo mismo.
  const [firmado, setFirmado] = useState(null);
  // Las solicitudes de compra vivas de esta obra: lo que piden gastar y
  // todavía no es factura. Se muestra al lado del invertido, no sumado: una
  // cosa es lo que salió y otra lo que está por salir.
  const [solicitudes, setSolicitudes] = useState([]);
  const [solicitudesFuera, setSolicitudesFuera] = useState([]);
  const [adjuntos, setAdjuntos] = useState([]);
  // Los renglones de esas cotizaciones con su rubro: una orden le resta a cada
  // rubro su parte (Hernán, 12/12/2026).
  const [renglonesDeCompras, setRenglonesDeCompras] = useState([]);
  // Se sube al enganchar un pedido desde Alertas: vuelve a leer los pedidos.
  const [releerPedidos, setReleerPedidos] = useState(0);
  useEffect(() => {
    if (!obra.lead_id && !obra.id) return;
    let vivo = true;
    // LAS DOS CONSULTAS, Y DESPUÉS SE UNEN.
    //
    // Antes iban en cadena con un `return` en el medio: se pedían las de la
    // obra y, SOLO si no había ninguna, las del proyecto. Con que un pedido
    // tuviera `obra_id`, los que colgaban solo del proyecto no se buscaban
    // nunca —y son la mayoría, porque una compra se pide contra el proyecto y
    // el `obra_id` recién se escribe al facturarla—.
    //
    // Así el control mostraba 1 pedido comprometido de $330 donde Compras
    // tenía 3 aprobados: los otros dos se habían pedido antes de que la obra
    // existiera y desaparecían sin dejar rastro. `solicitudesDeLaObra` decide
    // cuál es de quién.
    (async () => {
      const [a, b] = await Promise.all([
        obra.id ? supabase.from("compras_solicitudes").select("*").eq("obra_id", obra.id)
          : Promise.resolve({ data: [] }),
        obra.lead_id ? supabase.from("compras_solicitudes").select("*").eq("lead_id", obra.lead_id)
          : Promise.resolve({ data: [] }),
      ]);
      if (!vivo) return;
      // Con los dos campos sueltos y no con `obra`: el objeto cambia de
      // identidad en cada dibujo y tenerlo de dependencia dispararía las dos
      // consultas sin parar.
      const r = repartirSolicitudes(
        [...(a.data || []), ...(b.data || [])], { id: obra.id, lead_id: obra.lead_id });
      setSolicitudes(r.dentro);
      // Y las proformas de esos pedidos: ahí está la plata de verdad cuando
      // nadie llegó a elegir una, que es casi siempre.
      const ids = r.dentro.map(x => x.id);
      if (ids.length) {
        const [{ data: ad }, rg] = await Promise.all([
          supabase.from("compras_adjuntos").select("id,solicitud_id,monto,proveedor,tipo").in("solicitud_id", ids),
          renglonesConDestino(ids),
        ]);
        if (vivo) { setAdjuntos(ad || []); setRenglonesDeCompras(rg); }
      } else if (vivo) { setAdjuntos([]); setRenglonesDeCompras([]); }
      // Lo que quedó afuera, para poder decirlo en pantalla. Un pedido que no
      // entra al control es plata que alguien pidió y que no está en ningún
      // número: desaparecer en silencio no es una opción.
      setSolicitudesFuera(r.fuera);
    })();
    return () => { vivo = false; };
  }, [obra.id, obra.lead_id, releerPedidos]);
  useEffect(() => {
    let vivo = true;
    (async () => {
      const [{ data: l }, { data: p }] = await Promise.all([
        obra.lead_id ? supabase.from("leads").select("nombre").eq("id", obra.lead_id).maybeSingle() : Promise.resolve({ data: null }),
        obra.presupuesto_id ? supabase.from("presupuestos").select("*").eq("id", obra.presupuesto_id).maybeSingle() : Promise.resolve({ data: null }),
      ]);
      if (vivo) setCadena({ proyecto: l?.nombre || null, presupuesto: p?.nombre || null });
      // EL PAPEL CONTRA EL QUE SE REVISA EL CONTROL: el presupuesto y sus
      // renglones. La línea base es una copia, y una copia puede dejar de
      // decir lo mismo que el original sin que nadie lo vea.
      if (!p) { if (vivo) setFirmado(null); return; }
      const { data: its } = await supabase.from("presupuesto_items")
        .select("id,total,descripcion,capitulo").eq("presupuesto_id", obra.presupuesto_id);
      if (vivo) setFirmado({ presupuesto: p, items: its || [] });
    })();
    return () => { vivo = false; };
  }, [obra.lead_id, obra.presupuesto_id]);

  // Dónde se abre. Casi siempre en el control; cuando se entra desde un aviso
  // de la lista, en lo que ese aviso señalaba.
  const [tab, setTab] = useState(entrarEn?.tab || "control");
  // Un número del encabezado lleva a sus documentos, ya filtrados.
  const [verClase, setVerClase] = useState(null);
  // Desde el resumen de TR de Alertas se entra a Facturas ya buscando esa TR.
  // Y desde «Pendientes de factura», buscando el papel que falta liquidar.
  const [verTexto, setVerTexto] = useState(entrarEn?.texto || "");
  const [rubros, setRubros] = useState([]);
  // Lo que se ganó o se perdió comprando, rubro por rubro. Se lee acá y se baja
  // a la tabla: el beneficio nace en su propia pestaña, pero la pregunta
  // "¿cómo vamos en este rubro?" se hace mirando el control.
  const [beneficios, setBeneficios] = useState([]);
  const [vistaPresupuesto, setVistaPresupuesto] = useState("original");
  const [ordenesDeCambio, setOrdenesDeCambio] = useState({ ordenes: [], lineas: {} });
  // Lo que las órdenes quitan: para que el control mida el gasto contra lo que
  // de verdad se va a hacer (presupuestoParaGastar.js).
  const [quitas, setQuitas] = useState({ ordenes: [], lineas: [] });
  // La factura abierta desde el desglose de un rubro, para corregirla ahí.
  const [facturaAbierta, setFacturaAbierta] = useState(null);
  // LO EJECUTADO Y CÓMO SE COBRA LA OBRA (liquidacion.js). Lo que ya se midió
  // mueve el beneficio de lo aprobado; para saber cuánto hace falta el
  // presupuesto actualizado entero, así que las órdenes completas se piden
  // solo cuando hay algo medido.
  const [ejecutado, setEjecutado] = useState({});
  const [ordenesEnteras, setOrdenesEnteras] = useState(null);
  const [modalidad, setModalidad] = useState(modalidadDe(obra));
  // La liquidación entera: `deltas` mueve el beneficio de lo aprobado y
  // `porFila` dice contra qué cantidad se mide cada rubro —manda la ejecutada—.
  const liqDeLoEjecutado = useMemo(() => (Object.keys(ejecutado).length && ordenesEnteras
    ? liquidacionDeLaObra({ obra: { ...obra, modalidad }, rubros, ordenes: ordenesEnteras.ordenes, lineasDeOrdenes: ordenesEnteras.lineas, ejecutado })
    : null), [ejecutado, ordenesEnteras, obra, modalidad, rubros]);
  // Lo que esa liquidación dice de cada rubro del control, los de las órdenes incluidos.
  const medidosDeLoEjecutado = useMemo(() => (liqDeLoEjecutado && ordenesEnteras
    ? medidosPorRubro({ liq: liqDeLoEjecutado, rubros, ordenes: ordenesEnteras.ordenes, lineasDeOrdenes: ordenesEnteras.lineas })
    : {}), [liqDeLoEjecutado, ordenesEnteras, rubros]);
  // Los rubros que se siguen en Beneficios: suman siempre al resultado, y la
  // tarjeta de esta pantalla tiene que decir lo mismo que esa pestaña.
  const [seguidos, setSeguidos] = useState([]);
  const alCambiarLoEjecutado = useCallback(async mapa => {
    setEjecutado(mapa);
    if (Object.keys(mapa).length) { const oc = await cargarOrdenes(obra.id); setOrdenesEnteras({ ordenes: oc.ordenes || [], lineas: oc.lineas || {} }); }
  }, [obra?.id]);
  const [planillas, setPlanillas] = useState([]);
  const [facturas, setFacturas] = useState([]);
  const [anuladas, setAnuladas] = useState([]);
  const [asignaciones, setAsignaciones] = useState([]);
  const [pagos, setPagos] = useState([]);
  const [planillaSel, setPlanillaSel] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [actividades, setActividades] = useState([]);
  const [agruparPor, setAgruparPor] = useState("capitulo");   // capitulo | actividad
  const [abierta, setAbierta] = useState(null);               // la planilla que se está mirando por dentro

  // RECARGAR NO ES ENTRAR.
  //
  // Cada vez que algo se guardaba —una línea de una orden de cambio, una
  // factura, un avance— se volvía a cargar la obra entera y la pantalla se
  // reemplazaba por "Cargando…". Eso DESMONTA todo lo que hay adentro: la
  // orden de cambio que estabas escribiendo se cierra, la pestaña vuelve al
  // principio, y la sensación es que guardar te echó de donde estabas.
  //
  // La pantalla en blanco es para entrar, cuando todavía no hay nada que
  // mostrar. Después se actualiza en su lugar, sin perder dónde estaba cada uno.
  const yaEntro = useRef(false);
  const cargar = useCallback(async () => {
    if (!yaEntro.current) setCargando(true);
    // Los capítulos de la obra son los del presupuesto, siempre: si allá se
    // renombró o se reorganizó, acá se dice lo mismo. Mueve nombre y orden de
    // capítulo y ningún monto — la línea base no se toca.
    await sincronizarCapitulos(obra);
    // Y los rubros de las órdenes aprobadas, con su agrupación: una orden que
    // el cliente firmó por su enlace entra al control sin pasar por acá.
    await agruparOrdenesAprobadas(obra.id).catch(() => 0);
    const [{ data: r }, { data: p }, { data: f }, { data: act }] = await Promise.all([
      supabase.from("obra_rubros").select("*").eq("obra_id", obra.id).order("capitulo_orden").order("orden"),
      supabase.from("planillas").select("*").eq("obra_id", obra.id).order("numero"),
      supabase.from("obra_facturas").select("*").eq("obra_id", obra.id).order("fecha", { ascending: false }),
      supabase.from("obra_actividades").select("*").eq("obra_id", obra.id).order("orden"),
    ]);
    // Lo pagado de cada factura: hace falta para poder preguntar en voz alta
    // cuánto de lo "invertido" es en realidad plata adelantada por algo que
    // todavía no llegó.
    // `nota_credito_id` viene porque un pago hecho con un vale no movió plata:
    // la caja del proyecto no lo cuenta como salida.
    const { data: pg } = await supabase.from("obra_pagos").select("factura_id,monto,nota_credito_id").eq("obra_id", obra.id);
    setPagos(pg || []);
    const { data: ben } = await supabase.from("obra_beneficios")
      .select("*").eq("obra_id", obra.id);
    setBeneficios(ben || []);
    // Sin la migración 167 no hay seguimiento: la consulta vuelve vacía y no suma nada.
    const { data: seg } = await supabase.from("obra_beneficios_seguimiento")
      .select("id,obra_rubro_id").eq("obra_id", obra.id);
    setSeguidos(seg || []);
    // Las órdenes y lo que quitan: lo ya aprobado deja beneficio sobre la
    // cantidad que SIGUE aprobada, y para eso hay que saber cuánto le sacó
    // cada orden aprobada a cada rubro.
    const { data: ocs } = await supabase.from("ordenes_cambio")
      .select("id,codigo,numero,titulo,estado,anulada,reemplazada_at,revision_de").eq("obra_id", obra.id);
    const quitan = {}, mueven = {};
    if ((ocs || []).length) {
      const { data: ls } = await supabase.from("orden_cambio_lineas")
        .select("id,orden_id,tipo,clase,item,rubro_codigo,obra_rubro_id,unidad,cantidad,precio_unitario,descripcion,orden").in("orden_id", ocs.map(o => o.id));
      (ls || []).forEach(l => {
        (mueven[l.orden_id] = mueven[l.orden_id] || []).push(l);
        if (l.tipo === "quita") (quitan[l.orden_id] = quitan[l.orden_id] || []).push(l);
      });
    }
    // `todas` es para Diferencias, que compara contra lo aprobado hoy: ahí
    // cuenta lo que una orden quita y también lo que suma.
    setOrdenesDeCambio({ ordenes: ocs || [], lineas: quitan, todas: { ordenes: ocs || [], lineas: mueven } });
    const ej = await cargarEjecutado(obra.id);
    setEjecutado(ej.ejecutado || {});
    if (Object.keys(ej.ejecutado || {}).length) {
      const oc = await cargarOrdenes(obra.id);
      setOrdenesEnteras({ ordenes: oc.ordenes || [], lineas: oc.lineas || {} });
    }
    const numeroDePlanilla = {};
    (p || []).forEach(pl => { numeroDePlanilla[pl.id] = pl.numero; });
    // Cada factura con su traza: la TR, la orden de compra o la caja chica de
    // donde vino, y su planilla. Si falla, quedan como estaban.
    const todasLasFacturas = await conTraza(
      (f || []).map(x => ({ ...x, _planillaNumero: x.planilla_id ? numeroDePlanilla[x.planilla_id] ?? null : null })),
      obra, p || []).catch(() => (f || []).map(x => ({ ...x, _planillaNumero: x.planilla_id ? numeroDePlanilla[x.planilla_id] ?? null : null })));
    // LAS ANULADAS NO SUMAN (migración 204). Se apartan acá, en el único lugar
    // donde el control carga sus documentos: todo lo que se calcula después
    // —invertido, planillas, proveedores, alertas— parte de las que cuentan.
    // Las anuladas se guardan aparte para mostrarlas tachadas en Facturas.
    const facturasConNumero = vivas(todasLasFacturas);
    setAnuladas(todasLasFacturas.filter(x => x.anulada_at));

    let asig = [];
    if (facturasConNumero.length) {
      const { data } = await supabase.from("obra_asignaciones").select("*").in("factura_id", facturasConNumero.map(x => x.id));
      asig = data || [];
    }

    setRubros(r || []);
    setQuitas(await quitasDeLaObra(obra.id).catch(() => ({ ordenes: [], lineas: [] })));
    setActividades(act || []);
    setPlanillas(p || []);
    setFacturas(facturasConNumero);
    setAsignaciones(asig);
    setPlanillaSel(prev => {
      if (prev && (p || []).some(x => x.id === prev)) return prev;
      const abierta = (p || []).find(x => x.estado === "abierta");
      return abierta?.id || (p || [])[(p || []).length - 1]?.id || null;
    });
    yaEntro.current = true;
    setCargando(false);
  }, [obra.id]);

  useEffect(() => { cargar(); }, [cargar]);

  const planillaActual = planillas.find(p => p.id === planillaSel) || null;
  // EL CONTROL DEL GASTO MIDE CONTRA LO QUE SE VA A HACER. Lo que una orden
  // quita y su renglón negativo se cancelan, y la agrupación de la orden queda
  // con sus adiciones enteras. Solo acá: el contrato, las órdenes, el
  // presupuesto actualizado y Beneficios siguen leyendo `rubros` tal cual.
  const rubrosControl = useMemo(() => rubrosParaGastar(rubros, quitas).rubros, [rubros, quitas]);
  // Y el beneficio, sobre lo que queda: si una orden le quitó cantidad al
  // rubro, el beneficio de comprarlo barato se cuenta sobre lo que sigue.
  const beneficiosVivos = useMemo(() => beneficiosSobreLoQueQueda(beneficios, {
    rubros, ordenes: ordenesDeCambio.ordenes, lineasDeOrdenes: ordenesDeCambio.lineas,
  }), [beneficios, rubros, ordenesDeCambio]);
  const porRubro = calcularControl({ rubros: rubrosControl, facturas, asignaciones, pagos, planillaNumero: planillaActual?.numero ?? null });
  // LAS ÓRDENES DE CAMBIO QUE ESPERAN SU APROBACIÓN y lo gastado en ellas: van
  // debajo del total, en ámbar, y no suman (gastosPorAprobar.js, migración 236).
  const porAprobar = bloqueDeOrdenesPorAprobar({
    ordenes: ordenesDeCambio.todas?.ordenes || [], lineas: ordenesDeCambio.todas?.lineas || {},
    iva: ivaDelControl(rubros), porLinea: porRubro._porLineaDeOrden, asignaciones, facturas,
  });
  // El comprometido PRIMERO: los grupos lo necesitan para poder dibujar el
  // bloque de gasto fuera del presupuesto cuando lo único que hay ahí todavía
  // es una compra aprobada sin factura.
  const comprometido = comprometidoPorGrupo(ordenesPorRenglones(solicitudes, adjuntos, renglonesDeCompras, rubrosControl), rubrosControl, adjuntos, facturas);
  const grupos = agrupar(rubrosControl, porRubro, agruparPor, actividades, comprometido);
  /**
   * Cuánto de un rubro está ejecutado en obra.
   *
   * Lo dice quien está parado en la obra, y no tiene nada que ver con lo
   * pagado: un rubro puede estar al 80% sin una sola factura —el proveedor
   * factura al final— o al 0% con el anticipo ya pagado.
   *
   * Queda con nombre y fecha: un avance es una afirmación sobre la obra, y
   * "dijeron que estaba al 80" sin dueño no sirve para discutir una planilla.
   */
  async function guardarAvance(rubro, pct) {
    const fila = {
      avance_pct: pct,
      avance_at: new Date().toISOString(),
      avance_por: currentUser?.id ?? null,
      avance_nombre: currentUser?.name || null,
    };
    let { data, error } = await supabase.from("obra_rubros").update(fila).eq("id", rubro.id).select("id");
    if (error && /column|schema cache/i.test(error.message)) {
      ({ data, error } = await supabase.from("obra_rubros").update({ avance_pct: pct }).eq("id", rubro.id).select("id"));
    }
    if (error) { window.alert(/column|schema cache/i.test(error.message) ? "Falta correr la migración 105." : error.message); return; }
    if (!data?.length) { window.alert("La base no dejó guardar el avance de este rubro."); return; }
    setRubros(rs => rs.map(r => (r.id === rubro.id ? { ...r, ...fila } : r)));
  }

  const totales = totalesObra(grupos);
  // ¿El control sigue diciendo lo mismo que el presupuesto que se firmó?
  const noCuadra = firmado
    ? comoSeDiceElCuadre(cuadreConElPresupuesto({ rubros, presupuesto: firmado.presupuesto, items: firmado.items }))
    : null;
  // EL AVANCE DE OBRA: lo que cada rubro dice que tiene ejecutado, pesado por
  // lo que vale. Un rubro de cien mil al 50% pesa cincuenta veces más que uno
  // de mil al 100%, y un promedio simple diría cualquier cosa.
  const avanceObra = (() => {
    const vivos = rubros.filter(r => !r.anulado_por_oc && !r.oculto && Number(r.total_base) > 0);
    const base = vivos.reduce((t, r) => t + Number(r.total_base), 0);
    if (!base) return 0;
    const hecho = vivos.reduce((t, r) => t + Number(r.total_base) * (Number(r.avance_pct) || 0) / 100, 0);
    return hecho / base;
  })();

  // Las dos pantallas de plata. El Director siempre; los demás, si se lo
  // prendieron. `puede` ya devuelve true para el Director por código.
  const vePlata = puede ? puede("proveedores.ver") : true;
  const veCaja = puede ? puede("fondos.ver") : true;

  const cuantasAlertas = useMemo(
    () => alertasDeLaObra({ solicitudes, facturas, asignaciones, adjuntos, pagos, rubros: rubrosControl }).cuantas,
    [solicitudes, facturas, asignaciones, adjuntos, pagos, rubrosControl]);
  const tabS = a => ({ padding: "7px 14px", border: "none", borderBottom: a ? `2px solid ${colors.brand}` : "2px solid transparent", background: "transparent", color: a ? colors.brand : colors.inkSoft, fontSize: 12, fontWeight: a ? 600 : 400, cursor: "pointer", fontFamily: colors.font });

  return (
    <div style={{ fontFamily: colors.font }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12, flexWrap: "wrap" }}>
        <Button variant="secondary" size="sm" onClick={onVolver}><ArrowLeft size={13} /> Obras</Button>
        <div>
          <div style={{ fontSize: 16, fontWeight: 700, color: colors.ink }}>{cadena.proyecto || obra.nombre}</div>
          <div style={{ fontSize: 11, color: colors.muted }}>
            {!obra.lead_id && <span style={{ color: colors.warning }}>sin proyecto · </span>}
            {cadena.presupuesto && cadena.presupuesto !== (cadena.proyecto || obra.nombre) && <>{cadena.presupuesto} · </>}
            {obra.cliente_nombre || "Sin cliente"} · {rubros.length} rubros
          </div>
        </div>
        {planillas.length > 0 && (
          <select value={planillaSel || ""} onChange={e => { const id = Number(e.target.value); setPlanillaSel(id); setAbierta(a => (a ? id : a)); }}
            style={{ marginLeft: "auto", background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: "7px 12px", fontSize: 12, fontFamily: colors.font, color: colors.ink, cursor: "pointer" }}>
            {planillas.map(p => <option key={p.id} value={p.id}>{p.nombre || `Planilla N°${p.numero}`}{p.estado === "cerrada" ? " (cerrada)" : ""}</option>)}
          </select>
        )}
      </div>

      {/* EL CONTROL NO DICE LO MISMO QUE EL PRESUPUESTO. Va arriba de todo y en
          rojo, en cualquier pestaña: es la línea base contra la que se mide
          la obra y el número que el cliente tiene en su papel. Si no cuadra,
          todo lo que está abajo —el saldo, el avance, el presupuesto
          actualizado, el "Contrato original" de cada orden— está corrido. */}
      {noCuadra && (
        <div style={{ background: colors.dangerSoft, border: `1px solid ${colors.danger}`, borderLeft: `4px solid ${colors.danger}`,
          borderRadius: colors.radiusMd, padding: "10px 13px", marginBottom: 12, fontSize: 12.5, color: colors.ink, lineHeight: 1.55 }}>
          <div style={{ fontWeight: 700, color: colors.danger }}>{noCuadra.titulo}</div>
          {noCuadra.lineas.map((l, i) => <div key={i} style={{ marginTop: 3 }}>· {l}</div>)}
          <div style={{ marginTop: 5, fontSize: 11.5, color: colors.inkSoft }}>
            Hasta que se corrija, el presupuesto actualizado y el «Contrato original» de las órdenes de cambio salen con esa diferencia.
          </div>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: 10, marginBottom: 14 }}>
        <Tarjeta label="Presupuesto" valor={totales.base} />
        <Tarjeta label="Acum. anterior" valor={totales.anterior} />
        <Tarjeta label="Este período" valor={totales.periodo} color={colors.brand} />
        <Tarjeta label="Invertido" valor={totales.acumulado} color={colors.ink} />
        {/* ANTICIPADO: plata que ya salió y obra que todavía no está.
            No es invertido —el material no llegó— y no es saldo. Esconderlo
            haría que la obra parezca que tiene más plata disponible de la que
            tiene; sumarlo a invertido, que parezca más adelantada. */}
        {porRubro._anticipado > 0 && (
          <Tarjeta label="Falta la factura" valor={porRubro._anticipado} color={colors.warning}
            onClick={() => { setVerClase("anticipo"); setTab("facturas"); }}
            nota={"Plata que ya salió de la caja y ya cuenta como gasto del rubro: lo que falta es el papel.\n\n"
              + facturas.filter(f => f.clase === "anticipo" && !f.facturada_con_id)
                .map(f => `· ${f.razon_social || "sin proveedor"} — ${f.detalle || f.numero_factura || "sin detalle"} — $${fmt(f.total)}`)
                .join("\n")
              + "\n\nUn gasto sin comprobante es un gasto que no se puede justificar. Cuando llegue la factura"
              + " se liquida contra ella y pasa a contar por el documento. Clic para verlos."} />
        )}
        {/* LAS NOTAS DE CRÉDITO, ARRIBA CON LO DEMÁS.
            Un vale del proveedor es plata nuestra que está en su casa: no es
            una deuda menos ni un gasto menos, es efectivo guardado afuera, y
            vale hasta que se use en una compra. Escondido en la lista de un
            proveedor, nadie se acuerda de usarlo —que es exactamente lo que
            el proveedor espera—. */}
        {(() => {
          // LO QUE QUEDA, NO LO QUE DECÍA EL PAPEL.
          //
          // Este número sumaba el monto de todas las notas, usadas o no. Las
          // dos de KYWI —$105,06— se aplicaron a dos compras y seguían acá
          // como crédito a favor. Un crédito que ya se gastó se lee como plata
          // disponible, y se usa dos veces.
          const vales = facturas
            .filter(f => (f.clase === "nota_credito" || Number(f.total) < 0) && !f.facturada_con_id)
            .map(f => ({ f, queda: creditoDisponible(f, pagos), total: Math.abs(Number(f.total) || 0) }));
          // SI HUBO NOTAS, LA TARJETA SE QUEDA aunque no quede crédito. Que
          // desaparezca contesta mal la pregunta que uno trae: "¿y las notas de
          // crédito?" — y la respuesta no es "no hay", es "las hubo y se
          // usaron, acá está dónde".
          if (!vales.length) return null;
          const suma = vales.reduce((t, v) => t + v.queda, 0);
          const usado = vales.reduce((t, v) => t + (v.total - v.queda), 0);
          const cuantasVivas = vales.filter(v => v.queda > 0.005).length;
          return (
            <Tarjeta label="Notas de crédito" valor={suma}
              color={suma > 0.005 ? colors.success : colors.muted}
              pie={suma > 0.005
                ? `disponibles de ${vales.length} ${vales.length === 1 ? "nota" : "notas"}${usado > 0.005 ? ` · $${fmt(usado)} ya usadas` : ""}`
                : `sin usar · las ${vales.length} se aplicaron: $${fmt(usado)}`}
              onClick={() => { setVerClase("nota_credito"); setTab("facturas"); }}
              nota={(suma > 0.005
                ? `Hay $${fmt(suma)} de crédito SIN USAR en ${cuantasVivas} ${cuantasVivas === 1 ? "nota" : "notas"}: plata nuestra que está en la casa del proveedor y se usa en la próxima compra.`
                : "No queda crédito sin usar: todas las notas ya se aplicaron a una compra.")
                + "\n\n"
                + vales.map(({ f, queda, total }) => `· ${f.razon_social || "sin proveedor"} — $${fmt(total)} — `
                  + (queda <= 0.005 ? "usada entera" : queda < total ? `quedan $${fmt(queda)}` : "sin usar")).join("\n")
                + "\n\nClic para ver las notas y en qué factura se usó cada una."} />
          );
        })()}
        <Tarjeta label="Saldo" valor={totales.saldo} color={totales.saldo < 0 ? colors.danger : colors.success} />
        {/* EL BENEFICIO, ARRIBA CON LO DEMÁS.
            Es la plata que de verdad queda, y es la única de estas cifras que
            no sale de facturar: sale de comprar mejor que lo presupuestado.
            Una obra puede ir perfecta en avance y en plazo y haber perdido la
            utilidad entera comprando mal — y hasta ahora eso no se veía en
            ningún número de esta pantalla. */}
        {(() => {
          // Lo ya comprado, lo que deja lo ya aprobado, y las pérdidas de los
          // rubros pasados adentro: un beneficio de $5.000 en una obra que ya
          // va perdiendo en tres rubros no es un beneficio. Lo previsto sale
          // de una proforma y todavía puede no pasar: no entra.
          // Y lo que van dejando los rubros en seguimiento, que suman siempre
          // (Hernán, 24/11/2026): el mismo número que la pestaña Beneficios.
          const res = resultadoDeLaObra({ beneficios: beneficiosVivos, rubros, porRubro, seguidos,
            ordenes: ordenesDeCambio.ordenes, lineasDeOrdenes: ordenesDeCambio.lineas,
            deltas: liqDeLoEjecutado?.deltas || {}, medidos: medidosDeLoEjecutado, modalidad });
          if (!res.cuantosConPapel && !res.perdidas.length && !res.aprobados.cuantos && !res.ganadoEnSeguidos) return null;
          return <Tarjeta label={res.neto >= 0 ? "Beneficio" : "Pérdida"} valor={Math.abs(res.neto)}
            color={res.neto >= 0 ? colors.success : colors.danger} />;
        })()}
        {/* LOS DOS AVANCES, SEPARADOS.
            El económico es invertido sobre presupuesto: dice cuánta plata se
            consumió. El de obra sale de lo que cada rubro dice que tiene
            ejecutado, pesado por lo que vale: dice cuánta obra hay hecha. Son
            dos preguntas distintas y la respuesta casi nunca es la misma.
            Cuando se despegan, esa distancia ES el dato: o se está gastando
            más rápido de lo que se construye, o al revés. */}
        <Tarjeta label="Avance de obra" valor={avanceObra * 100} sufijo="%" moneda={false}
          color={colors.brand} />
        <Tarjeta label="Avance económico" valor={totales.pct * 100} sufijo="%" moneda={false}
          color={colors.inkSoft} />
      </div>

      {/* LO ASIGNADO QUE TODAVÍA NO SE PAGÓ.
          Invertido es la plata que se puso en la obra. Una factura de diez mil
          de la que se anticiparon dos puso dos mil; los ocho que faltan son
          deuda con el proveedor y van a ser obra cuando se paguen. Ese número
          tiene que verse —es lo que va a entrar al control— pero aparte, para
          que no infle el acumulado de la planilla ni achique el saldo. */}
      {porRubro._porPagar > 0 && (
        <div style={{ fontSize: 12, color: colors.ink, background: colors.warningSoft,
          border: `1px solid ${colors.warningBorder}`, borderRadius: colors.radiusMd,
          padding: "9px 12px", marginBottom: 14, lineHeight: 1.5 }}>
          Hay <strong>${fmt(porRubro._porPagar)}</strong> asignados a rubros que todavía no se pagaron: van a
          entrar al control cuando se paguen. <strong>Invertido cuenta la plata puesta</strong>, no lo
          facturado — una factura de la que se anticipó una parte entra por esa parte.
          <Button variant="outline" size="sm" style={{ marginTop: 7 }} onClick={() => setTab("proveedores")}>
            Ver a quién se le debe
          </Button>
        </div>
      )}

      {avanceObra > 0 && Math.abs(totales.pct - avanceObra) > 0.08 && (
        <div style={{ fontSize: 12, color: colors.ink, background: colors.warningSoft,
          border: `1px solid ${colors.warningBorder}`, borderRadius: colors.radiusMd,
          padding: "9px 12px", marginBottom: 14, lineHeight: 1.5 }}>
          {totales.pct > avanceObra ? (
            <>La obra consumió <strong>{(totales.pct * 100).toFixed(1)}%</strong> del presupuesto y tiene{" "}
            <strong>{(avanceObra * 100).toFixed(1)}%</strong> ejecutado: se está gastando más rápido de lo que
            se construye.</>
          ) : (
            <>La obra tiene <strong>{(avanceObra * 100).toFixed(1)}%</strong> ejecutado y consumió{" "}
            <strong>{(totales.pct * 100).toFixed(1)}%</strong> del presupuesto: va mejor que el gasto, o falta
            cargar facturas.</>
          )}
        </div>
      )}

      <div className="obra-tabs">
        <button onClick={() => setTab("control")} style={tabS(tab === "control")}>Control</button>
        <button onClick={() => setTab("original")} style={tabS(tab === "original")}>Presupuesto</button>
        <button onClick={() => { setTab("planillas"); setAbierta(null); }} style={tabS(tab === "planillas")}>Planillas</button>
        <button onClick={() => { setVerTexto(""); setTab("facturas"); }} style={tabS(tab === "facturas")}>Facturas</button>
        <button onClick={() => setTab("comprado")} style={tabS(tab === "comprado")}>Qué se compró</button>
        {/* Entrar a la obra no es lo mismo que ver con qué plata se hace: un
            residente controla el avance sin tener por qué saber cuánto
            anticipó el cliente ni cuánto se le debe a cada proveedor. */}
        {vePlata && <button onClick={() => setTab("proveedores")} style={tabS(tab === "proveedores")}>Proveedores</button>}
        {veCaja && <button onClick={() => setTab("fondos")} style={tabS(tab === "fondos")}>Caja del proyecto</button>}
        <button onClick={() => setTab("beneficios")} style={tabS(tab === "beneficios")}>Beneficios y pérdidas</button>
        {/* OTRA COSA QUE BENEFICIOS, Y POR ESO OTRA PESTAÑA. Beneficios son
            utilidades nuestras sobre lo ya contratado; esto es el presupuesto
            contra una propuesta nueva o una liquidación, y lo que sale son
            diferencias del cliente: lo que hay que cobrarle y lo que hay que
            devolverle. */}
        <button onClick={() => setTab("diferencias")} style={tabS(tab === "diferencias")}>Diferencias</button>
        <button onClick={() => setTab("ordenes")} style={tabS(tab === "ordenes")}>Órdenes de cambio</button>
        <button onClick={() => setTab("actividades")} style={tabS(tab === "actividades")}>Agrupaciones</button>
        <button onClick={() => setTab("alertas")} style={tabS(tab === "alertas")}>
          Alertas{cuantasAlertas > 0 && <span style={{ marginLeft: 5, background: colors.danger, color: "#fff", borderRadius: 10, padding: "1px 6px", fontSize: 10, fontWeight: 700 }}>{cuantasAlertas}</span>}
        </button>
        <button onClick={() => setTab("exportar")} style={tabS(tab === "exportar")}>Exportar</button>
      </div>

      {cargando ? <div style={{ textAlign: "center", color: colors.muted, padding: "40px 0", fontSize: 13 }}>Cargando...</div> : (
        <>
          {tab === "control" && (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
                <span style={{ fontSize: 11, color: colors.muted, fontWeight: 600, letterSpacing: 0.3 }}>AGRUPAR POR</span>
                <div style={{ display: "inline-flex", gap: 3, background: colors.neutralSoft, borderRadius: colors.radiusSm, padding: 3 }}>
                  {[["capitulo", "Capítulos"], ["actividad", "Agrupaciones"]].map(([v, l]) => (
                    <button key={v} onClick={() => setAgruparPor(v)}
                      style={{ padding: "5px 12px", borderRadius: 6, border: "none", cursor: "pointer", fontFamily: colors.font, fontSize: 12, fontWeight: 600,
                        background: agruparPor === v ? colors.surface : "transparent", color: agruparPor === v ? colors.brand : colors.inkSoft }}>{l}</button>
                  ))}
                </div>
                {/* El rubro guarda `actividad_id`; `actividad` no existe en la
                    fila, así que el aviso salía siempre —incluso con las
                    agrupaciones armadas y a la vista debajo—. */}
                {agruparPor === "actividad" && !rubros.some(r => r.actividad_id) && (
                  <span style={{ fontSize: 11, color: colors.warning }}>
                    Todavía no hay agrupaciones — créalas en la pestaña Agrupaciones.
                  </span>
                )}
              </div>
              <TablaControl grupos={grupos} porRubro={porRubro} totales={totales} modo={agruparPor} beneficios={beneficiosVivos}
                comprometido={comprometido} fuera={solicitudesFuera} obra={obra}
                facturas={facturas} asignaciones={asignaciones} rubros={rubrosControl} actividades={actividades} pagos={pagos}
                onAbrirFactura={!puede || puede("facturas.registrar")
                  ? f => setFacturaAbierta(f)
                  : f => (f.archivo_url ? abrirArchivo(f.archivo_url) : null)}
                onAvance={puede && !puede("facturas.registrar") ? null : guardarAvance}
                porAprobar={porAprobar} />

              {/* Acomodar el control: sacar el ruido en $0 y armar capítulos.
                  Debajo de la tabla porque es mantenimiento, no lectura: uno
                  viene a mirar los números y de vez en cuando a ordenar. */}
              {/* Sin guardia propia, igual que Agrupaciones: en este módulo
                  quien entra al control lo edita. `puede` es una función —no
                  un booleano— así que ponerla acá habría sido una guardia que
                  siempre deja pasar, que es peor que ninguna. */}
              <PanelCurar obra={obra} rubros={rubros} porRubro={porRubro} onCambio={cargar} />

              {/* La factura abierta desde el desglose: se corrige y se vuelve a la tabla. */}
              {facturaAbierta && (
                <ModalFactura actividades={actividades} control={porRubro}
                  obra={obra} rubros={rubrosControl} planilla={planillas.find(p => p.id === facturaAbierta.planilla_id) || null}
                  factura={facturaAbierta}
                  asignacionesFactura={asignaciones.filter(a => a.factura_id === facturaAbierta.id)}
                  currentUser={currentUser}
                  onCerrar={() => setFacturaAbierta(null)}
                  onGuardado={() => { setFacturaAbierta(null); cargar(); }} />
              )}

              {/* Lo que el Excel tenía en dos hojas y uno cruzaba a mano: arriba
                  en qué va cada rubro, abajo las facturas que lo movieron. */}
              <div style={{ marginTop: 22, paddingTop: 16, borderTop: `1px solid ${colors.border}` }}>
                <PanelFacturas puede={puede}
                  obra={obra} rubros={rubrosControl} actividades={actividades} planillas={planillas} planillaActual={planillaActual}
                  facturas={facturas} asignaciones={asignaciones} pagos={pagos} porRubro={porRubro}
                  currentUser={currentUser} onCambio={cargar}
                />
              </div>
            </>
          )}
          {tab === "planillas" && (
            <PanelPlanillas puede={puede} obra={obra} planillas={planillas} facturas={facturas} asignaciones={asignaciones} pagos={pagos}
              planillaSel={planillaSel} onCambio={cargar}
              abierta={planillas.find(p => p.id === abierta) || null}
              onAbrir={p => { setPlanillaSel(p.id); setAbierta(p.id); }}
              onVolver={() => setAbierta(null)}>
              <PanelFacturas puede={puede}
                obra={obra} rubros={rubrosControl} actividades={actividades} planillas={planillas}
                planillaActual={planillas.find(p => p.id === abierta) || null}
                facturas={facturas} asignaciones={asignaciones} pagos={pagos} porRubro={porRubro}
                currentUser={currentUser} onCambio={cargar} mostrarTitulo={false}
              />
            </PanelPlanillas>
          )}
          {tab === "facturas" && (
            <LibroFacturas obra={obra} rubros={rubrosControl} actividades={actividades} planillas={planillas}
              facturas={facturas} asignaciones={asignaciones} pagos={pagos} currentUser={currentUser} onCambio={cargar}
              sueltasAlEntrar={!!entrarEn?.sueltas} claseAlEntrar={verTexto ? null : verClase} textoAlEntrar={verTexto}
              anuladas={anuladas}
              porRubro={porRubro} />
          )}
          {tab === "comprado" && (
            <Suspense fallback={<Cargando />}>
              <PanelComprado obra={obra} facturas={facturas} anuladas={anuladas} onCambio={cargar} />
            </Suspense>
          )}
          {tab === "proveedores" && vePlata && (
            <Suspense fallback={<Cargando />}>
              <PanelProveedores obra={obra} facturas={facturas} solicitudes={solicitudes} adjuntos={adjuntos} currentUser={currentUser} puede={puede} onCambio={cargar} />
            </Suspense>
          )}
          {tab === "ordenes" && (
            <SiSeRompe que="Órdenes de cambio">
              <PanelOrdenesCambio obra={obra} proyecto={cadena.proyecto} rubros={rubros}
                currentUser={currentUser} puede={puede} onCambio={cargar} />
            </SiSeRompe>
          )}
          {/* EL PRESUPUESTO, DE DOS MANERAS. El original es el papel que se
              firmó y no cambia. El actualizado es ese mismo presupuesto con lo
              que le hicieron las órdenes de cambio: lo que el cliente pide
              cuando dice "mandame el presupuesto actualizado". */}
          {tab === "original" && (
            <>
              <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
                {[["original", "Original, como se firmó"], ["actualizado", "Actualizado, con las órdenes de cambio"]].map(([k, txt]) => (
                  <button key={k} onClick={() => setVistaPresupuesto(k)}
                    style={{ border: `1px solid ${vistaPresupuesto === k ? colors.brand : colors.border}`,
                      background: vistaPresupuesto === k ? colors.brand : "#fff", color: vistaPresupuesto === k ? "#fff" : colors.inkSoft,
                      borderRadius: 20, padding: "4px 13px", fontSize: 12, cursor: "pointer", fontFamily: colors.font,
                      fontWeight: vistaPresupuesto === k ? 700 : 400 }}>
                    {txt}
                  </button>
                ))}
              </div>
              {vistaPresupuesto === "actualizado"
                ? <PanelPresupuestoActualizado obra={obra} rubros={rubros} currentUser={currentUser}
                    modalidad={modalidad} onModalidad={setModalidad} onEjecutado={alCambiarLoEjecutado} />
                : <PresupuestoOriginal obra={obra} rubros={rubros} currentUser={currentUser} />}
            </>
          )}

          {tab === "fondos" && veCaja && (
            <Suspense fallback={<Cargando />}>
              <PanelFondos obra={obra} planillas={planillas} facturas={facturas} currentUser={currentUser} puede={puede} />
            </Suspense>
          )}

          {tab === "beneficios" && (
            <SiSeRompe que="Beneficios"><PanelBeneficios obra={obra} rubros={rubros} porRubro={porRubro} currentUser={currentUser} modalidad={modalidad}
              onSeguidos={setSeguidos} /></SiSeRompe>
          )}
          {tab === "diferencias" && (
            <SiSeRompe que="Diferencias"><PanelDiferencias obra={obra} rubros={rubros} currentUser={currentUser} onCambio={cargar} modalidad={modalidad} quitas={ordenesDeCambio.todas}
              apruebaCompras={puede ? puede("compras.aprobar") : false} /></SiSeRompe>
          )}
          {tab === "actividades" && <PanelActividades obra={obra} rubros={rubros} actividades={actividades} onCambio={cargar} />}
          {tab === "alertas" && (
            <SiSeRompe que="Alertas">
              <PanelAlertas obra={obra} planillas={planillas} facturas={facturas} asignaciones={asignaciones} pagos={pagos} rubros={rubrosControl}
                solicitudes={solicitudes} adjuntos={adjuntos} currentUser={currentUser}
                onCambio={cargar} onCambioPedidos={() => setReleerPedidos(v => v + 1)}
                onVerTR={codigo => { setVerTexto(codigo); setTab("facturas"); }}
                anuladas={anuladas} actividades={actividades} porRubro={porRubro} renglones={renglonesDeCompras} />
            </SiSeRompe>
          )}
          {tab === "exportar" && (
            <ExportarPlanilla obra={obra} planilla={planillaActual} planillas={planillas} grupos={grupos} porRubro={porRubro}
              totales={totales} facturas={facturas} asignaciones={asignaciones} pagos={pagos} rubros={rubrosControl} />
          )}
        </>
      )}
    </div>
  );
}

// `nota` es lo que dice la tarjeta cuando se le deja el puntero encima: de
// qué documentos está hecho el número. Un número del que no se puede
// averiguar el origen sin preguntarle a alguien no se puede usar para decidir.
function Tarjeta({ label, valor, color, sufijo = "", moneda = true, nota = "", onClick = null, pie = null }) {
  return (
    <div title={nota || undefined} onClick={onClick || undefined}
      style={{ background: colors.surface, border: `1px solid ${onClick ? colors.warningBorder : colors.border}`,
        borderRadius: colors.radiusMd, padding: "10px 12px",
        cursor: onClick ? "pointer" : nota ? "help" : "default" }}>
      <div style={{ fontSize: 9, color: colors.muted, fontWeight: 600, letterSpacing: 0.4 }}>
        {label.toUpperCase()}{onClick && <span style={{ color: colors.warning }}> ›</span>}
      </div>
      <div style={{ fontSize: 15, fontWeight: 700, color: color || colors.inkSoft, marginTop: 3 }}>
        {moneda ? `$${fmt(valor)}` : `${Number(valor || 0).toFixed(1)}${sufijo}`}
      </div>
      {/* UN CERO QUE SE EXPLICA VALE MÁS QUE UNA TARJETA QUE DESAPARECE. Si
          hubo notas de crédito y ya se usaron, esconder el número deja la
          pregunta "¿y las notas?" sin respuesta en ningún lado. */}
      {pie && <div style={{ fontSize: 10, color: colors.muted, marginTop: 2 }}>{pie}</div>}
    </div>
  );
}
