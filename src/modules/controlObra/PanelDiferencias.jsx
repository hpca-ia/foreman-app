import { useState, useEffect, useCallback, useMemo, useRef, Fragment } from "react";
import { FileText, Check, Trash2, Minus } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import { fmt } from "./calculos";
import { leerConNova } from "./cotizacionesOrden";
import { compararContraPresupuesto } from "./compararProforma";
import { loQueNoEstaPresupuestado } from "./extraParaCobrar";
import { crearOrden, agregarLinea } from "./ordenesDeCambio";
import { pdfDiferencias } from "./pdfDiferencias";
import {
  analisisDe, lineasDe, guardarAnalisis, decidir, borrarAnalisis,
  enlacesDeAnalisis, decisionesPara, comoSeLlama, comoVa, anotar, reEmparejar,
  recalcularContra, ponerPrecio, marcarEnOrden,
  fueraDelEmparejamiento, sacarDelRubro, lineasDeVarios, decidirVarias, vaALaOrden,
  agregarBaja, cambiarBaja, sacarBaja, agregarCotizacion, enlacesDeCotizaciones,
} from "./analisisDeDiferencias";
import { cotizacionesDelAnalisis, papelDeLaLinea, laProxima, marcaDe, sumaDe, proveedoresDe, comoUnoSolo } from "./variasEnElContrato.js";
// Lo del contrato que no se va a instalar, elegido acá mismo.
import { esBaja, bajaDe } from "./bajasDelContrato.js";
// Lo aprobado hoy de cada rubro, y las cuatro cosas que se pueden hacer con un renglón.
import { contratoVigente, yaSalio, paraMedirBeneficios, precioFirmado, porQueEsaCantidad } from "./rubrosVigentes.js";
import { laProximaOrden, segunLaOpcion, decisionDe, cambioDesdeQueSeLeyo, noHayDiferencia } from "./opcionesDeLaOrden.js";
import RenglonParaDecidir from "./RenglonParaDecidir";
import RenglonGuardado, { comoQuedo as comoQuedoElRenglon, dudaDeLaLinea } from "./RenglonGuardado";
import { porQueNoEsEseRubro } from "./desconfiarDeNova.js";
import AsiQuedaLaOrden from "./AsiQuedaLaOrden";
import { sincronizarEficiencias, eficienciaContraVarios, loQuePagamosNosotros, cargarCostosDeRubros } from "./beneficios";
// Un renglón del papel puede ir contra varios rubros: el total contra la suma.
import { rubrosDe, paraGuardar, grupoDe } from "./variosRubros.js";
import { comoQuedo, DICHO } from "../lectura/aritmetica.js";
// NOVA redacta la orden —justificación, soportes, una especificación por
// partida— con los hechos ya decididos. Los números los pone el código.
import { insumosDeOrden, redactarOrden } from "./redactarOrden.js";
import { textoDeNova, pedidorDeDiferencias, quienLeyo } from "../../lib/modelos";
import { candidatosPara } from "./emparejarRubros.js";
import { compararCotizaciones, comoSeDice as comoSeDiceLaComparacion } from "./compararCotizaciones.js";
import { costosDelAnalisis, beneficioDeLoContratado } from "./costoDelRubro.js";
import { cotizacionesDeCompras, bajarCotizacion } from "./cotizacionesDeCompras.js";
import VariasCotizaciones from "./VariasCotizaciones";
import { comoVaLaComparacion } from "./cotizacionesLadoALado.js";
import { leerParaComparar, crearComparacion } from "./variasCotizacionesEnLaBase.js";
import { plata } from "../compras/porRenglones.js";
// El presupuesto completo al costado, para mirarlo mientras se decide. Era de
// esta pantalla; ahora lo usa también Beneficios, y es el mismo.
import Presupuesto from "./PanelPresupuesto";
import DiferenciasDeCantidad from "./DiferenciasDeCantidad";

// DIFERENCIAS CON EL CLIENTE: el presupuesto contra lo que de verdad hace falta.
//
// No es lo mismo que Beneficios y mezclarlas pierde las dos. Beneficios son
// utilidades nuestras sobre lo YA CONTRATADO —se presupuestó en 1.000 y se
// compró en 800—. Acá se compara el presupuesto contra una PROPUESTA NUEVA o
// una LIQUIDACIÓN, y lo que sale es del cliente: trabajo que el contrato no
// cubre y hay que cobrarle, o trabajo contratado que no se hizo y hay que
// devolverle.
//
// ── Y ES UNA CONVERSACIÓN, NO UN CÁLCULO ───────────────────────────────────
//
// Cada diferencia hay que mirarla y discutirla, y algunas se van a caer: "eso
// ya estaba incluido", "esa cantidad la medimos mal nosotros". Eso lleva días.
// Antes todo vivía en la pantalla y salir del módulo borraba la lectura entera
// —la proforma, el emparejamiento, las decisiones—. Nadie va a discutir un
// adicional de quince mil dólares contra algo que se pierde al cambiar de
// pestaña. Ahora se guarda y se vuelve mañana.
//
// Y SE COMPARA CONTRA TODO EL CONTRATO VIGENTE, incluidos los rubros que
// entraron por una orden de cambio aprobada: si la propuesta nueva mueve una
// cantidad que ya se modificó en la OC-01, eso no es un adicional nuevo, es la
// misma conversación por segunda vez.

// SE DECIDE UNA SOLA VEZ (Hernán, 14/12/2026: «primero sale un cuadro de
// diálogo entendible en donde se ven las diferencias, luego pasa a otro en donde
// hay más opciones que complica más»).
//
//   1. LA LECTURA: cada renglón al lado de lo aprobado, y qué se hace con él.
//   2. LA ORDEN: lo decidido, ya como orden de cambio. No vuelve a preguntar;
//      «cambiar» abre la misma tarjeta de la lectura.
//
// Lo que falte decidir aparece arriba de la orden, con esa misma tarjeta.

// EN BLOQUE, SOLO LO QUE FALTA DECIDIR: cincuenta decisiones de a una no las
// toma nadie, y casi siempre el grupo entero va para el mismo lado. Un precio
// que subió no está: ese se conversa uno por uno.
const EN_BLOQUE = [
  ["nuevo", "cobrar", n => `los ${n} que no están en el contrato son rubros nuevos`],
  ["mas_cantidad", "cobrar", n => `los ${n} con más cantidad solo la actualizan`],
  ["menos_cantidad", "cobrar", n => `los ${n} con menos cantidad solo la actualizan`],
  ["bajo_precio", "eficiencia", n => `los ${n} más baratos mantienen el rubro`],
];

// EL PRESUPUESTO AL LADO, QUE ES CONTRA LO QUE SE DECIDE.
//
// Cada diferencia ya mostraba el rubro con el que calzó, y eso alcanza para
// mirar un renglón pero no para decidirlo. La pregunta que se hace uno en cada
// línea es la otra: "¿esto no estará cubierto por algún otro rubro del
// contrato?" —y para contestarla hay que leer el capítulo entero, que vive en
// otra pestaña, con cincuenta renglones abiertos y la decisión a medio tomar.
// Nadie cambia de pestaña cincuenta veces: lo que se hace es decidir sin mirar,
// y así es como se le cobra al cliente algo que ya había pagado.
//
// Entonces el presupuesto se abre acá, con buscador, y sirve para dos cosas:
// leerlo mientras se decide, y señalar el rubro correcto cuando NOVA emparejó
// mal o cuando hay que decir EN CUÁL rubro ya estaba incluido.
export default function PanelDiferencias({ obra, rubros = [], currentUser, onCambio, modalidad = null, apruebaCompras = false, quitas = null }) {
  const [lista, setLista] = useState([]);
  const [enlaces, setEnlaces] = useState({});
  const [avance, setAvance] = useState({});
  const [abierto, setAbierto] = useState(null);     // el análisis abierto
  const [lineas, setLineas] = useState([]);
  const [leyendo, setLeyendo] = useState("");
  // Las cotizaciones de los pedidos de compra de la obra, cuando se pide verlas.
  const [deCompras, setDeCompras] = useState(null);
  // Los enlaces a las cotizaciones agregadas del análisis abierto: { n: url }.
  const [enlacesC, setEnlacesC] = useState({});
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [pct, setPct] = useState("20");
  // El renglón ya decidido que se está cambiando, y si se ven los que ya salieron.
  const [cambiando, setCambiando] = useState(null);
  const [verLosQueSalieron, setVerLosQueSalieron] = useState(false);
  // EL PRESUPUESTO AL LADO, que es contra lo que se decide cada diferencia.
  // `eligiendo` es la línea que está buscando otro rubro.
  const [verPresupuesto, setVerPresupuesto] = useState(false);
  const [buscaRubro, setBuscaRubro] = useState("");
  const [eligiendo, setEligiendo] = useState(null);
  // Lo que NOVA leyó, esperando que alguien mire los emparejamientos.
  const [revisando, setRevisando] = useState(null);
  // Contra qué se compara: el contrato de la obra, o dos o tres cotizaciones entre sí.
  const [modo, setModo] = useState("contrato");
  // Lo que se leyó de la primera cotización, para decirlo al abrir la comparación.
  const [avisoDeLaComparacion, setAvisoDeLaComparacion] = useState("");
  // EL ALTO SE MIDE, NO SE ADIVINA.
  //
  // "100vh menos ciento cincuenta" es una cuenta que depende de cuánto hay
  // arriba —el encabezado, las pestañas, el título del análisis, los avisos— y
  // eso cambia con cada obra y con cada aviso que aparece. Cuando sobra, el
  // panel queda cortado abajo; cuando falta, la página entera vuelve a
  // scrollear y el presupuesto se va para arriba.
  //
  // Se mide dónde empieza la columna y se usa lo que queda hasta el borde de
  // la pantalla. Al cambiar el tamaño de la ventana se vuelve a medir.
  const cajaRef = useRef(null);
  const [alto, setAlto] = useState(0);
  useEffect(() => {
    if (!verPresupuesto) { setAlto(0); return undefined; }
    const medir = () => {
      const t = cajaRef.current?.getBoundingClientRect().top ?? 0;
      setAlto(Math.max(320, Math.round(window.innerHeight - t - 14)));
    };
    medir();
    window.addEventListener("resize", medir);
    const t = setTimeout(medir, 120);   // después de que se dibuje lo de arriba
    return () => { window.removeEventListener("resize", medir); clearTimeout(t); };
  }, [verPresupuesto, abierto, lineas.length, aviso, error]);

  // TODO EL CONTRATO VIGENTE, no solo el original: una propuesta nueva puede
  // mover un rubro que ya cambió una orden anterior. Cada uno con la cantidad
  // que le dejaron sus órdenes, para no pedir ni descontar dos veces lo mismo.
  const delContrato = useMemo(() => rubros.filter(r => !r.oculto && !r.anulado_por_oc), [rubros]);
  const todos = useMemo(() => contratoVigente(delContrato, quitas), [delContrato, quitas]);
  // Contra el que otra orden ya sacó entero no hay qué comparar.
  const vivos = useMemo(() => todos.filter(r => !yaSalio(r)), [todos]);
  // Beneficios sigue midiendo contra lo que se firmó: lo que mueve una orden sin
  // aprobar todavía no cuenta ahí.
  const paraBeneficios = useMemo(() => paraMedirBeneficios(delContrato, quitas), [delContrato, quitas]);
  // Lo que le hicieron las órdenes a cada rubro, dicho en el presupuesto del costado.
  const movidos = todos.filter(r => r._movido);
  const loQueMovieron = Object.fromEntries(movidos.map(r => [r.id, { texto: porQueEsaCantidad(r, fmt) }]));
  const losQueSalieron = Object.fromEntries(movidos.filter(yaSalio).map(r => [r.id, { texto: "ya salió", bloquea: true }]));

  const cargar = useCallback(async () => {
    const r = await analisisDe(obra.id);
    if (r.error) { setError(r.error); return; }
    setLista(r.analisis);
    setEnlaces(await enlacesDeAnalisis(r.analisis));
    // Cómo va cada uno: con varios abiertos a la vez, lo que importa de la
    // lista es cuál está esperando una decisión y cuál ya se puede cerrar.
    // La comparación de cotizaciones no tiene diferencias: dice cómo va con lo suyo.
    // Las líneas de todos los demás, de un solo viaje: antes era una consulta
    // por análisis, una detrás de otra, antes de poder mostrar la lista.
    const contraContrato = r.analisis.filter(a => a.modo !== "proformas");
    const todas = await lineasDeVarios(contraContrato.map(a => a.id));
    const m = {};
    for (const a of contraContrato) m[a.id] = comoVa(todas.porAnalisis[a.id] || []);
    setAvance(m);
  }, [obra?.id]);
  useEffect(() => { cargar(); }, [cargar]);

  const [sinCosto, setSinCosto] = useState(0);

  const abrir = useCallback(async a => {
    setAbierto(a); setAviso(""); setError(""); setCambiando(null); setVerLosQueSalieron(false);
    // Dos o tres cotizaciones lado a lado: no tiene diferencias contra el contrato, ni eficiencias.
    if (a.modo === "proformas") { setLineas([]); return; }
    const r = await lineasDe(a.id);
    if (r.error) { setError(r.error); return; }
    setLineas(r.lineas);
    setEnlacesC(await enlacesDeCotizaciones(a));
    // Cuántos de los que calzaron no tienen costo contra el cual juzgar su
    // precio: se vuelve a calcular contra los rubros de hoy, que pueden haber
    // cambiado desde que se leyó la propuesta.
    // El descuento ofrecido y lo ya decidido se sincronizan al abrir: si solo
    // se escribieran al cambiar una decisión, un análisis que se lee y se
    // cierra dejaría su descuento sin llegar nunca a Beneficios.
    pasarLasEficiencias(r.lineas || [], a);
    // (Una diferencia contra varios rubros no le da su costo a ninguno: no cuenta acá.)
    const rs = (r.lineas || []).filter(l => rubrosDe(l).length <= 1 && l.decision !== "reemplaza" && !esBaja(l)).map(l => l.obra_rubro_id).filter(Boolean);
    setSinCosto(rs.filter(id => {
      const rub = vivos.find(x => x.id === id);
      return rub && (rub.costo_unitario === null || rub.costo_unitario === undefined || rub.costo_unitario === "");
    }).length);
  }, [vivos]);

  async function leer(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await leerArchivo(file);
  }

  // LA COTIZACIÓN DE UN PEDIDO DE COMPRA, SIN BAJARLA NI VOLVER A SUBIRLA.
  // El papel ya está en FOREMAN, adjunto a su pedido: se trae de ahí y se lee
  // igual que uno elegido a mano.
  async function verLasDeCompras() {
    if (deCompras) { setDeCompras(null); return; }
    setError("");
    const r = await cotizacionesDeCompras(obra);
    if (r.error) { setError(r.error); return; }
    setDeCompras(r.cotizaciones);
  }

  async function traerDeCompras(c, agregarA = null) {
    setLeyendo("trayendo el archivo del pedido"); setError(""); setAviso("");
    const r = await bajarCotizacion(c);
    if (r.error) { setLeyendo(""); setError(r.error); return; }
    setDeCompras(null);
    // Para comparar cotizaciones, de qué pedido vino: al mandar lo elegido, esa orden se usa.
    await leerArchivo(r.file, agregarA ? "contrato" : modo, { adjunto_id: c.id, solicitud_id: c.pedidoId }, c.proveedor, agregarA);
  }

  /** Otra cotización para la comparación abierta: otros ítems del mismo capítulo. */
  async function leerOtra(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !abierto) return;
    await leerArchivo(file, "contrato", {}, "", abierto.id);
  }

  async function leerArchivo(file, comoModo = modo, origen = {}, nombreDeCompras = "", agregarA = null) {
    if (comoModo === "cotizaciones") { await empezarComparacion(file, origen, nombreDeCompras); return; }
    setLeyendo("leyendo"); setError(""); setAviso("");
    try {
      // DIFERENCIAS LEE CON FABLE (Hernán, 13/12/2026: «que use Fable para su
      // proceso»), y si Fable no puede, con el que leía hasta ahora. Quién leyó
      // se dice arriba de los emparejamientos. Ver lib/modelos.js.
      const pedirPaso = pedidorDeDiferencias();
      const r = await leerConNova(file, vivos, p => setLeyendo(p || "leyendo"), { pedirPaso });
      // UN VACÍO TIENE QUE DECIR QUÉ PASÓ. "No encontró renglones" de un papel
      // que tiene sesenta no se arregla sin saber qué contestó el modelo.
      if (!r.items?.length) {
        throw new Error("NOVA no encontró renglones con precios en el archivo."
          + (r.crudo ? ` Esto fue lo que contestó: «${String(r.crudo).slice(0, 300)}»` : " No contestó nada."));
      }
      // NADA SE COMPARA ANTES DE QUE ALGUIEN MIRE LOS EMPAREJAMIENTOS.
      //
      // De qué rubro es cada renglón es la decisión de la que cuelga todo lo
      // demás, y es la única que la máquina no puede garantizar: un
      // emparejamiento equivocado produce números con la misma cara que los
      // buenos. Antes se guardaba de una y el error aparecía tres pantallas
      // después, convertido en "este renglón deja veintinueve mil dólares".
      //
      // Se muestran los dos textos —el del papel y el del contrato— y se
      // aceptan uno por uno. Es un minuto de trabajo contra una orden de
      // cambio mal cobrada.
      setLeyendo("");
      setRevisando({ ...r, file, quienLeyo: quienLeyo(pedirPaso.estado),
        // Se agrega a la comparación abierta, como C2, C3…
        ...(agregarA ? { agregarA, proveedor: r.proveedor || String(nombreDeCompras || "").trim() } : {}) });
      return;
    } catch (err) { setError(err.message); }
    setLeyendo("");
  }

  /**
   * DOS O TRES COTIZACIONES, LADO A LADO (Hernán, 11/12/2026: «Puedo comparar
   * las dos… o tres, escoger ítems de cada una y enviar eso a orden de
   * compra»).
   *
   * La primera crea la comparación y queda guardada; la segunda y la tercera
   * se agregan adentro, y NOVA pone cada renglón suyo en la fila de lo mismo.
   * Lee el mismo lector de la matriz de Presupuestos: no pasa por el
   * emparejamiento con rubros, son renglones contra renglones.
   */
  async function empezarComparacion(file, origen = {}, nombreDeCompras = "") {
    setLeyendo("leyendo"); setError(""); setAviso("");
    try {
      const leida = await leerParaComparar(file, { capitulos: [], filas: [] }, p => setLeyendo(String(p || "leyendo").replace(/…$/, "")));
      if (leida.error) throw new Error(leida.error);
      const papel = {
        id: 1, proveedor: String(nombreDeCompras || "").trim() || leida.proveedor || file.name.replace(/\.[a-z0-9]+$/i, ""),
        // La columna necesita un nombre; la orden, no: sin proveedor leído, se escribe allá.
        ...(String(nombreDeCompras || "").trim() || leida.proveedor ? {} : { sinProveedor: true }),
        renglones: leida.renglones, totales: leida.totales, ...(leida.incompleta ? { incompleta: true } : {}), ...origen,
      };
      const g = await crearComparacion({ obraId: obra.id, papel, archivo: file, quien: currentUser });
      if (g.error) throw new Error(g.error);
      const n = papel.renglones.length;
      const suma = papel.renglones.reduce((t, r) => t + (Number(r.total) || 0), 0);
      setAvisoDeLaComparacion(`${papel.proveedor}: ${n} ${n === 1 ? "renglón leído" : "renglones leídos"}, ${plata(suma)}.`
        + (leida.incompleta ? " OJO: la cotización es muy larga y NOVA no llegó al final: revisá el final contra el papel." : "")
        + " Agregá abajo la segunda cotización."
        + (leida.quienLeyo ? ` ${leida.quienLeyo}` : ""));
      await cargar();
      await abrir(g.analisis);
    } catch (err) { setError(err.message); }
    setLeyendo("");
  }

  /** Ya miré los emparejamientos: ahora sí, comparar y guardar. */
  async function comparar(rev) {
    setLeyendo("comparando"); setError(""); setAviso("");
    try {
      const r = rev;
      const file = rev.file;
      // Lo que se eligió en cada renglón va con su diferencia, ya decidido.
      const elegidos = r.items.map(segunLaOpcion);
      const h = loQueNoEstaPresupuestado(compararContraPresupuesto(elegidos, vivos));
      const lineasNuevas = [...h.todo, ...h.menos].map(x => ({
        descripcion: x.descripcion, unidad: x.unidad, cantidad: x.cantidad,
        monto: x.costo, obra_rubro_id: x.rubro_id || null, rubros: x.rubros || null, hallazgo: x.hallazgo,
        textoPapel: x.textoPapel, unidadPapel: x.unidadPapel, cantidadPapel: x.cantidadPapel,
        montoPapel: x.montoPapel, decision: decisionDe(x.opcion, x.hallazgo),
      }));
      const leido = { archivo: r.archivo || file, items: elegidos.map(({ opcion, ...x }) => x), iva: r.iva, descuento: r.descuento,
        fecha: r.fecha, totales: r.totales, lineas: lineasNuevas, quien: currentUser };
      // OTRA COTIZACIÓN EN LA MISMA COMPARACIÓN: sus diferencias entran marcadas con su número.
      const agregada = rev.agregarA && abierto?.id === rev.agregarA ? laProxima(abierto) : null;
      const g = agregada
        ? await agregarCotizacion({ ...leido, analisis: abierto, n: agregada, proveedor: r.proveedor || "",
          desde: Math.max(-1, ...lineas.map(l => Number(l.orden) || 0)) + 1 })
        : await guardarAnalisis({ ...leido, obraId: obra.id, titulo: file.name, proveedor: r.proveedor || "" });
      if (g.error) throw new Error(g.error);
      setRevisando(null);
      await cargar();
      await abrir(g.analisis);
      // EL DESCUENTO DEL PIE, DICHO. Es plata nuestra y es de lo primero que
      // hay que saber de una proforma: va entero a Beneficios, sin repartir,
      // porque lo que hace falta es acordarse de pedirlo cuando llegue la
      // factura a precio de lista.
      const dto = Number(r.descuento) || 0;
      // UNA PROFORMA QUE SOLO TRAE PRECIOS MÁS BAJOS NO ES "sin diferencias".
      // `cuantos` cuenta lo que hay que COBRARLE al cliente, y una baja de
      // precio no se le cobra: decir que no hay nada sería tapar justo las
      // eficiencias, que son las que nadie registra.
      const hayAlgo = h.cuantos || h.menos.length || h.bajaron?.length;
      setAviso((agregada ? `Quedó agregada como ${marcaDe({ n: agregada, proveedor: r.proveedor, archivo_nombre: file.name })}. ` : "")
        + (hayAlgo ? "Quedó guardado: podés salir y volver."
          : "Todo lo que trae está en el contrato, con las mismas cantidades y a los mismos precios.")
        + (dto ? ` · La proforma ofrece $${fmt(dto)} de descuento especial: está anotado aparte, `
          + "para acordarse de pedirlo cuando llegue la factura." : "")
        + (r.porQueDudosos ? ` · ${r.porQueDudosos}` : ""));
    } catch (err) { setError(err.message); }
    setLeyendo("");
  }

  /**
   * EL COSTO DEL RUBRO SE CARGA DESDE ACÁ.
   *
   * Un rubro sin costo no se puede juzgar —el precio que tiene es el de VENTA,
   * y contra ese todo proveedor parece barato— y hasta ahora la única forma de
   * cargarlo era abrir el presupuesto y escribirlo a mano, rubro por rubro.
   * Nadie hace eso ciento setenta veces, y por eso Beneficios estaba vacío.
   *
   * El dato está acá: NOVA acaba de leerlo y el renglón ya está emparejado con
   * su rubro. Se carga el unitario de la propuesta, y solo en los que NO tienen
   * costo: el que ya tenía uno no se toca, porque ese es justamente el que
   * sirve para comparar.
   */
  async function cargarLosCostos() {
    const candidatos = lineas.filter(l => {
      if (!l.obra_rubro_id || !Number(l.cantidad)) return false;
      // Ni la que reemplaza a su rubro: ese rubro está por salir del contrato.
      if (l.decision === "reemplaza" || esBaja(l)) return false;
      // Una diferencia contra varios rubros no le da su costo a ninguno: el
      // papel cotiza el grupo entero, no cuánto es de cada rubro.
      if (rubrosDe(l).length > 1) return false;
      const rub = vivos.find(x => x.id === l.obra_rubro_id);
      return rub && (rub.costo_unitario === null || rub.costo_unitario === undefined || rub.costo_unitario === "");
    });
    if (!candidatos.length) { setAviso("Todos los rubros emparejados ya tienen costo cargado."); return; }
    // EL COSTO ES LO QUE COTIZA EL PAPEL, EN LA UNIDAD DEL RUBRO.
    //
    // Antes salía del monto de la diferencia sobre su cantidad, y eso solo es
    // el precio del papel cuando la diferencia es de cantidad: en una de
    // precio es lo que el precio CAMBIÓ. Quedaron tableros de $224 con $22 de
    // costo y un global de $1.350 con el precio de uno de sus veinticinco
    // tramos, y Beneficios los mostró pasados de su presupuesto con la primera
    // factura. La cuenta vive en costoDelRubro.js.
    const { cargar, saltados } = costosDelAnalisis(candidatos, vivos);
    const noSePudo = saltados.length
      ? `${saltados.length} ${saltados.length === 1 ? "queda" : "quedan"} sin cargar, porque lo que cotiza el papel `
        + "no se puede tomar como costo del rubro:\n"
        + saltados.slice(0, 8).map(s => `· ${s.rubro.numero ?? ""} ${String(s.rubro.descripcion || "").slice(0, 44)}: ${s.porQue}`).join("\n")
      : "";
    if (!cargar.length) { setAviso(`De esta propuesta no hay ningún costo que se pueda cargar. ${noSePudo}`); return; }
    if (!window.confirm(`¿Cargar el costo de ${cargar.length} `
      + `${cargar.length === 1 ? "rubro" : "rubros"} con el precio unitario de esta propuesta?\n\n`
      + "A los que ya tienen costo no se los toca. Después se puede corregir rubro por rubro."
      + (noSePudo ? `\n\n${noSePudo}` : ""))) return;
    setOcupado(true);
    const r = await cargarCostosDeRubros(cargar);
    setOcupado(false);
    if (r.error) { setError(r.error); return; }
    setAviso(`Quedó cargado el costo de ${r.cuantos} ${r.cuantos === 1 ? "rubro" : "rubros"}. `
      + "Beneficios ya puede medir si se compró mejor o peor que lo presupuestado."
      + (noSePudo ? ` ${noSePudo}` : ""));
    setSinCosto(0);
    onCambio?.();
  }

  /**
   * EL PRECIO DE LO NUEVO. A mano, o el de un rubro parecido del contrato.
   *
   * Si el cliente aceptó $12 el metro de resane, el resane del otro ambiente va
   * a $12 —no a costo más veinte— y la orden se defiende sola: ese precio ya lo
   * había aceptado.
   */
  async function fijarPrecio(linea, precio, deRubro = null) {
    setLineas(xs => xs.map(x => (x.id === linea.id
      ? { ...x, precio_unitario: Number(precio) > 0 ? Number(precio) : null, precio_de_rubro: deRubro }
      : x)));
    setEligiendo(null);
    const err = await ponerPrecio(linea.id, precio, deRubro);
    if (err) setError(err);
  }

  /**
   * Esta diferencia se compara contra otro rubro del contrato.
   *
   * @param opcion  una de las cuatro, si además queda decidido («reemplaza»: ese
   *                rubro sale y esto entra en su lugar)
   */
  async function usarRubro(linea, rubro, { opcion = null } = {}) {
    // Y SE REHACE LA CUENTA CONTRA EL RUBRO NUEVO. Mismo rubro a otro precio es
    // una diferencia de precio —y si bajó, un beneficio—; otra cantidad vuelve
    // a ser una diferencia de cantidad, que es lo que va a la orden de cambio.
    const mide = recalcularContra(linea, rubro, (rubro && precioFirmado(rubro)) || 0);
    // Misma cantidad y mismo precio: se guarda igual contra ese rubro, en cero.
    const re = mide || { hallazgo: "bajo_precio", cantidad: Number(linea.cantidad_papel ?? linea.cantidad) || 1, monto: 0 };
    // QUÉ PASA CON LO QUE YA ESTABA DECIDIDO. Lo que reemplaza sigue
    // reemplazando, ahora a este. Lo que se cobraba contra otro rubro se vuelve
    // a decidir: «rubro nuevo» no puede convertirse solo en «más cantidad».
    const mismo = rubrosDe(linea).length === 1 && Number(linea.obra_rubro_id) === Number(rubro?.id);
    const quiere = opcion || (linea.decision === "reemplaza" ? "reemplaza" : null);
    const decision = quiere ? decisionDe(quiere, re.hallazgo) || "pendiente"
      : !mide ? (linea.decision === "incluido" ? "incluido" : "eficiencia")
        : linea.decision === "cobrar" && !mismo ? "pendiente"
          : decisionesPara(re.hallazgo).includes(linea.decision) ? linea.decision : "pendiente";
    const otra = decision !== linea.decision;
    // Señalarle un rubro la deja contra ese solo, aunque viniera contra varios.
    const campos = { obra_rubro_id: rubro?.id || null, rubros: null, hallazgo: re.hallazgo, cantidad: re.cantidad, monto: re.monto,
      ...(otra ? { decision, decidido_nombre: currentUser?.name || null } : {}) };
    const frescas = lineas.map(x => (x.id === linea.id ? { ...x, ...campos } : x));
    setLineas(frescas);
    setEligiendo(null);
    if (opcion) setCambiando(null);
    let err = await reEmparejar(linea.id, rubro?.id || null, re);
    if (!err && otra) err = await decidir(linea.id, decision, undefined, currentUser);
    if (err) { setError(err); return; }
    if (!mide && rubro && !quiere) {
      setAviso(`Contra el rubro ${rubro.numero ?? ""} ese renglón calza: misma cantidad y mismo precio. `
        + "No es una diferencia, así que no va a la orden.");
    }
    await pasarLasEficiencias(frescas);
  }

  // ── LO QUE NO SE VA A INSTALAR ──
  // Se elige en el presupuesto, al costado, uno atrás de otro: el panel queda
  // abierto. Sale entero, y en la tabla se escribe cuánto queda si es una parte.
  const quitando = !!eligiendo?.quitar;
  const guardandoBaja = useRef(new Set());
  function elegirLoQueNoVa() {
    setAviso(""); setError("");
    if (quitando) { setEligiendo(null); if (eligiendo.cerrarDespues) setVerPresupuesto(false); return; }
    setEligiendo({ quitar: true, cerrarDespues: !verPresupuesto,
      texto: "Elegí lo que no se va a instalar. Sale entero; si queda una parte, escribís cuánto queda." });
    setVerPresupuesto(true);
  }
  async function bajarRubro(rubro) {
    const b = bajaDe(rubro);
    if (b.error) { setError(b.error); return; }
    // Dos toques seguidos sobre el mismo rubro son uno solo.
    if (guardandoBaja.current.has(rubro.id)) return;
    guardandoBaja.current.add(rubro.id);
    setError("");
    const r = await agregarBaja(abierto.id, b.campos, Math.max(-1, ...lineas.map(l => Number(l.orden) || 0)) + 1, currentUser);
    guardandoBaja.current.delete(rubro.id);
    if (r.error) { setError(r.error); return; }
    setLineas(xs => [...xs, r.linea]);
  }
  /** @returns true si quedó guardado */
  async function cuantoQueda(id, queda) {
    const l = lineas.find(x => x.id === id), b = bajaDe(todos.find(r => Number(r.id) === Number(l?.obra_rubro_id)), queda);
    const err = b.error || await cambiarBaja(id, b.campos);
    setError(err || "");
    if (err) return false;
    setLineas(xs => xs.map(x => (x.id === id ? { ...x, cantidad: b.campos.cantidad, monto: b.campos.monto } : x)));
    return true;
  }
  async function dejarEnElContrato(id) {
    const err = await sacarBaja(id);
    setError(err || "");
    if (!err) setLineas(xs => xs.filter(x => x.id !== id));
  }

  /** Señalar en el presupuesto, al costado, el rubro de un renglón guardado. */
  function senalarRubro(l, como = {}) {
    setEligiendo({ ...l, cerrarDespues: !verPresupuesto, ...como });
    setVerPresupuesto(true);
  }

  /**
   * UNA DE LAS CUATRO, en un renglón guardado. Es lo mismo que elegirla al leer
   * la cotización, y los números que se guardan son los que muestra la tarjeta:
   * contra lo aprobado hoy, aunque otra orden haya movido ese rubro.
   */
  async function elegir(l, opcion) {
    setAviso(""); setError("");
    const suyos = rubrosDe(l);
    if (!opcion) { await marcar(l, "pendiente"); return; }
    if (opcion === "nuevo" && suyos.length) { await sacarDelEmparejamiento(l); return; }
    if (opcion === "reemplaza" && !suyos.length) {
      senalarRubro(l, { opcion: "reemplaza",
        texto: `Elegí el rubro que sale del contrato: en su lugar entra «${String(l.texto_papel || l.descripcion).slice(0, 40)}»` });
      return;
    }
    const rubro = suyos.length === 1 ? todos.find(r => Number(r.id) === suyos[0]) : null;
    if (rubro && cambioDesdeQueSeLeyo(l, rubro)) { await usarRubro(l, rubro, { opcion }); return; }
    await marcar(l, decisionDe(opcion, l.hallazgo) || "pendiente");
  }

  /**
   * ESE RUBRO NO ERA: el renglón sale del emparejamiento y va solo a la orden
   * de cambio (Hernán, 13/12/2026).
   *
   * Vuelve a ser lo que cotiza el papel, entero, como trabajo que no está en
   * el contrato, y queda marcado «se le cobra al cliente»: es lo que pidió
   * —«que vayan por sí solos a la orden de cambio»—, y es una decisión como
   * cualquier otra, que se cambia ahí mismo.
   */
  async function sacarDelEmparejamiento(linea) {
    const como = fueraDelEmparejamiento(linea);
    if (!como) return;
    const rubro = todos.find(r => r.id === linea.obra_rubro_id);
    setOcupado(true); setError(""); setAviso("");
    let err = await sacarDelRubro(linea.id, como);
    if (!err) err = await decidir(linea.id, "cobrar", undefined, currentUser);
    setOcupado(false);
    // Si falló a mitad de camino, se vuelve a traer lo que quedó en la base
    // antes de decirlo: abrir limpia el cartel, así que el error va después.
    if (err) { await abrir(abierto); setError(err); return; }
    const ahora = new Date().toISOString();
    const frescas = lineas.map(x => (x.id === linea.id
      ? { ...x, ...como, decision: "cobrar", decidido_nombre: currentUser?.name || null, decidido_at: ahora,
        revisado_at: x.revisado_at || ahora }
      : x));
    setLineas(frescas);
    setEligiendo(null); setCambiando(null);
    setAviso(`«${como.descripcion.slice(0, 60)}» va a la orden como rubro nuevo`
      + (rubro ? `. El rubro ${rubro.numero ?? ""} queda como está.` : "."));
    // Lo que ese rubro había dejado en Beneficios por este renglón ya no va.
    await pasarLasEficiencias(frescas);
  }

  /**
   * LO QUE SE ANOTA SE GUARDA SOLO, al salir del campo.
   *
   * Un botón de guardar por renglón son cincuenta botones, y una nota que se
   * pierde al cambiar de pestaña no la escribe nadie dos veces.
   */
  async function guardarNota(l, texto) {
    if (String(texto || "").trim() === String(l.nota || "").trim()) return;
    setLineas(xs => xs.map(x => (x.id === l.id ? { ...x, nota: texto } : x)));
    const err = await anotar(l.id, texto);
    if (err) setError(err);
  }

  async function marcar(l, decision) {
    // LA NOTA YA NO SE PIDE EN UNA VENTANITA. Se escribe en el renglón, en
    // cualquier momento y con cualquier decisión: un prompt que aparece al
    // marcar se contesta con un enter para sacárselo de encima, y lo que
    // quedaba escrito era "x". El campo está abajo, a la vista, y se guarda
    // solo.
    const nota = undefined;
    setOcupado(true);
    const err = await decidir(l.id, decision, nota, currentUser);
    setOcupado(false);
    if (err) { setError(err); return; }
    const frescas = lineas.map(x => (x.id === l.id
      ? { ...x, decision, decidido_nombre: currentUser?.name || null,
        decidido_at: new Date().toISOString(), revisado_at: x.revisado_at || new Date().toISOString() }
      : x));
    setLineas(frescas);
    // Decidido: la tarjeta se cierra y el renglón se ve donde quedó. «No se
    // paga» sigue abierta, porque falta escribir por qué.
    setCambiando(decision === "no_se_paga" ? l.id : null);
    // "NO SE PAGA" SIN PORQUÉ NO RESPALDA NADA. La nota no se pide en una
    // ventanita —esa se contesta con una "x"—, pero el cursor queda puesto en
    // el campo: lo que sigue a esa decisión es escribir la razón, y es lo que
    // va a salir en el PDF cuando el proveedor vuelva a reclamarlo.
    if (decision === "no_se_paga" && !String(l.nota || "").trim()) {
      setTimeout(() => document.getElementById(`nota-dif-${l.id}`)?.focus(), 60);
    }
    await pasarLasEficiencias(frescas);
  }

  /**
   * LO QUE QUEDÓ A FAVOR SE VA A BENEFICIOS, no se queda marcado acá.
   *
   * Marcar un ahorro en este panel y que no llegue a Beneficios es igual que no
   * marcarlo: Beneficios es lo que se mira para decidir dónde se puede gastar
   * más. Se reescriben todas las de este análisis cada vez —no se agregan—, así
   * cambiar o deshacer una decisión no deja un beneficio fantasma sumando.
   */
  async function pasarLasEficiencias(frescas, cual = null) {
    const an = cual || abierto;
    if (!an) return;
    // LO QUE LLEGA A BENEFICIOS SON DOS COSAS, medidas contra varas distintas:
    //
    //   · la eficiencia de precio, contra el COSTO cargado del rubro;
    //   · lo que se paga con la plata de un rubro ya contratado, contra el
    //     PRECIO de ese rubro sin IVA —el cliente ya lo pagó al firmarlo, así
    //     que lo que sobre entre ese precio y lo que costó es del proyecto.
    //
    // Lo segundo necesita saber de qué rubro sale: sin rubro señalado no hay
    // base contra la cual medir, y entonces no se inventa un beneficio.
    // LO QUE CUESTA MENOS DE LO QUE SE COBRA YA ES BENEFICIO, sin que nadie lo
    // marque.
    //
    // Sobre la cantidad que el cliente YA tiene contratada, el beneficio existe
    // desde que se sabe el costo: no depende de ninguna orden ni de ninguna
    // aprobación —esa plata ya está vendida y ya se sabe lo que cuesta—. Pedir
    // un clic para registrarlo es garantizar que la mitad no se registre, y las
    // eficiencias son justamente las que nadie anota.
    //
    // Entra como PREVISTO, porque hasta que llegue la factura sigue siendo una
    // cotización. Y lo de las cantidades de MÁS no entra acá: eso va a la orden
    // de cambio y su margen llega a Beneficios el día que el cliente la aprueba.
    const filas = [
      // EL DESCUENTO OFRECIDO, COMO BENEFICIO Y ENTERO. No se reparte entre los
      // renglones: es un trato con el proveedor y se mira entero, porque lo que
      // hace falta es acordarse de pedirlo cuando llegue la factura a precio de
      // lista. Entra como previsto hasta que esa factura lo traiga.
      ...(Number(an.descuento) > 0 ? [{
        descripcion: `Descuento especial ofrecido${an.proveedor ? ` por ${an.proveedor}` : ""}`,
        cantidad: 1, unidad: "glb",
        presupuestado: Number(an.descuento), real: 0,
        proveedor: an.proveedor || null, obra_rubro_id: null,
        nota: `Lo ofrece la proforma al pie${an.titulo ? ` · ${an.titulo}` : ""}`
          + " · hay que pedirlo cuando llegue la factura",
      }] : []),
      // LO YA APROBADO DEJA BENEFICIO DESDE YA.
      //
      // Un rubro que el cliente ya aprobó a un precio deja beneficio por la
      // diferencia con lo que cuesta, sobre la cantidad aprobada: no depende
      // de ninguna orden ni de ninguna decisión. Si el papel trae MÁS, lo de
      // más espera a que se apruebe su orden de cambio y lo ya aprobado cuenta
      // igual; si trae MENOS, lo que queda conserva su beneficio.
      //
      // Entra aunque el renglón esté marcado "ya estaba incluido": estar en el
      // contrato es justamente lo que lo hace beneficio. Lo único que no entra
      // es lo que se paga con la plata de otro rubro —va más abajo, con su
      // cuenta— y lo que no se sostiene: unidades que miden otra cosa, o un
      // precio que no se parece al del rubro.
      //
      // Contra el costo cargado cuando el rubro lo tiene: ahí lo que se anota
      // es lo que esta propuesta MEJORA ese costo, porque el margen entre el
      // precio y el costo Beneficios ya lo cuenta desde el rubro. Contra el
      // precio aprobado cuando no lo tiene.
      // Y tampoco lo que reemplaza a su rubro: ese rubro sale del contrato, y lo
      // que entra deja su margen cuando se aprueba la orden.
      ...frescas.filter(x => x.obra_rubro_id && x.hallazgo !== "nuevo" && x.decision !== "nuestro"
        && x.decision !== "reemplaza" && !esBaja(x)).map(x => {
        // CONTRA VARIOS RUBROS: lo que cotiza el papel contra lo que suman.
        // Si queda a favor, es un beneficio del grupo, con todos sus rubros.
        if (rubrosDe(x).length > 1) {
          const v = eficienciaContraVarios(x, paraBeneficios, an);
          return v && v.presupuestado - v.real > 0.005 ? v : null;
        }
        const r = paraBeneficios.find(v => v.id === x.obra_rubro_id);
        const b = r ? beneficioDeLoContratado(x, r) : null;
        if (!b || !(b.aFavor > 0.005)) return null;
        return {
          obra_rubro_id: r.id,
          descripcion: String(r.descripcion || x.texto_papel || x.descripcion || "").slice(0, 200),
          cantidad: b.cantidad, unidad: b.unidad || null,
          presupuestado: b.presupuestado, real: b.real,
          proveedor: an.proveedor || null,
          nota: (b.contra === "costo"
            ? `Lo cotizan a $${b.costoPapel}, por debajo del costo cargado de $${b.vara}`
            : `Ya aprobado a $${b.vara} y lo cotizan a $${b.costoPapel}`)
            + (an.titulo ? ` · ${an.titulo}` : ""),
        };
      }).filter(Boolean),
      // LO QUE CUESTA ES LO QUE COBRA EL PAPEL. En una diferencia de precio el
      // monto guardado es cuánto cambió el precio, no lo que cuesta el renglón:
      // el alquiler de $115,56 pagado con un rubro vendido en $1.008 entraba
      // como "$1.008 que cuestan $892,44", la cuenta al revés.
      // La misma cuenta que dice la tarjeta al lado de la decisión.
      ...frescas.filter(x => x.decision === "nuestro" && x.obra_rubro_id)
        .map(x => loQuePagamosNosotros(x, paraBeneficios, an))
        .filter(x => x && x.presupuestado > 0),
    ];
    const r = await sincronizarEficiencias(an.obra_id, an.id, filas);
    if (r.error) { setError(r.error); return; }
    if (filas.length) onCambio?.();
  }

  /** El grupo entero para el mismo lado: casi siempre lo es, y lo que se revisa son las excepciones. */
  async function marcarTodas(cuales, decision) {
    // COBRAR EN BLOQUE LO QUE NO CALZÓ ES COBRAR DOS VECES.
    //
    // En "no está en el contrato" caen los renglones que no encontraron rubro,
    // y algunos no lo encontraron porque nadie los buscó. Marcarlos todos como
    // "se cobra" le factura al cliente trabajo que ya había pagado, y eso no se
    // descubre hasta que lo descubre él.
    const conCandidato = decision === "cobrar"
      ? cuales.filter(l => !l.obra_rubro_id && candidatosPara(
        { descripcion: l.texto_papel || l.descripcion, unidad: l.unidad_papel || l.unidad }, vivos, 1).length)
      : [];
    if (!window.confirm(`¿Marcar ${cuales.length} diferencias como «${comoSeLlama(decision, cuales[0]?.hallazgo)}»?\n\n`
      + (conCandidato.length
        ? `OJO: ${conCandidato.length} de esas no tienen rubro y hay rubros parecidos en el presupuesto. `
          + "Si alguna ya estaba contratada, se la estarías cobrando dos veces.\n\n"
        : "")
      + "Cada una se puede cambiar después, una por una.")) return;
    setOcupado(true);
    // Todas de un solo viaje: o quedan todas marcadas, o ninguna.
    const err = await decidirVarias(cuales.map(l => l.id), decision, null, currentUser);
    setOcupado(false);
    if (err) { setError(err); return; }
    const ids = new Set(cuales.map(x => x.id));
    const frescas = lineas.map(x => (ids.has(x.id)
      ? { ...x, decision, decidido_nombre: currentUser?.name || null,
        decidido_at: new Date().toISOString(), revisado_at: x.revisado_at || new Date().toISOString() }
      : x));
    setLineas(frescas);
    await pasarLasEficiencias(frescas);
  }

  async function armarLaOrden() {
    // LO QUE YA SALIÓ NO VUELVE A SALIR, y lo que queda sigue vivo.
    //
    // Una proforma de treinta renglones no se resuelve en una sola orden: se
    // manda lo eléctrico porque el cliente lo necesita el lunes, y la
    // albañilería sale la semana que viene. Antes armar la orden cerraba el
    // análisis entero y los que quedaban se volvían de lectura.
    //
    // Lo que reemplaza a su rubro son dos partidas: entra entero y sale el del
    // contrato. Es la misma cuenta que se ve en la tabla, arriba del botón.
    const { elegidas, van, sinArmar, partidas } = laProximaOrden(lineas, { rubros: todos, pct });
    if (!elegidas.length) { setError("Marcá primero qué diferencias van a la orden de cambio."); return; }
    if (sinArmar.length) {
      setError(esBaja(sinArmar[0]) ? `No se armó la orden: del rubro «${sinArmar[0].descripcion.slice(0, 60)}» ya no queda nada en el contrato. Sacalo de la lista.`
        : `No se armó la orden: «${String(sinArmar[0].texto_papel || sinArmar[0].descripcion).slice(0, 60)}» iba a reemplazar a `
        + "un rubro que ya no está en el contrato o no tiene precio, y sin ese número no se sabe cuánto se le quita. Cambiale la decisión.");
      return;
    }
    setOcupado(true); setError("");

    // NOVA REDACTA; EL CÓDIGO PONE LOS NÚMEROS. Los hechos de cada partida
    // —qué pasó, lo contratado contra lo necesario, el costo del proveedor—
    // salen de las líneas ya decididas y de los rubros, y con eso el modelo
    // escribe lo que un fiscalizador lee: la justificación, los soportes, una
    // especificación por partida. Toda cifra que escriba tiene que estar en
    // esos hechos; si no está, se le dice y redacta de nuevo. Y si no
    // contesta, la orden sale igual con el borrador de siempre: redactar es
    // una ayuda, no una condición.
    const insumos = insumosDeOrden({ analisis: comoUnoSolo(abierto), lineas: van, rubros: todos, obra, pct: Number(pct) || 0 });
    // También redacta Fable, con el mismo respaldo que la lectura.
    const pedirPaso = pedidorDeDiferencias();
    const { borrador, avisos: avisosDeNova } = await redactarOrden({
      insumos, onPaso: setAviso,
      pedir: async (system, usuario) => {
        const { res, data } = await pedirPaso({ max_tokens: 2500, system,
          messages: [{ role: "user", content: usuario }] }, "redactar");
        if (!res.ok || data?.error) throw new Error(data?.error?.message || "NOVA no contestó");
        return textoDeNova(data) || "";
      },
    });

    const r = await crearOrden(obra.id, {
      titulo: `Diferencias contra el presupuesto${proveedoresDe(abierto) ? ` · ${proveedoresDe(abierto)}` : ""}`,
      justificacion: borrador.justificacion,
      tipo: "Requerimiento cliente",
    }, currentUser);
    if (r.error) { setOcupado(false); setError(r.error); return; }

    const puestas = [];
    for (const linea of partidas) {
      // La especificación N es de la partida N: insumosDeOrden y
      // partidasParaOrden ordenan igual —primero lo que suma, después lo que
      // se descuenta—, y de eso depende que el texto caiga en su renglón.
      const rl = await agregarLinea(r.orden.id, { ...linea, orden: puestas.length,
        especificacion: borrador.partidas[puestas.length]?.especificacion || null }, puestas);
      if (rl.error) { setOcupado(false); setError(rl.error); return; }
      puestas.push(rl.linea);
    }
    const err = await marcarEnOrden(elegidas.map(l => l.id), r.orden.id);
    if (err) { setOcupado(false); setError(err); return; }
    setLineas(xs => xs.map(x => (elegidas.some(v => v.id === x.id) ? { ...x, orden_cambio_id: r.orden.id } : x)));
    setOcupado(false);
    await cargar();
    const quedan = lineas.filter(l => l.decision === "pendiente").length;
    setAviso(`Quedó armada la ${r.orden.codigo || `OC-${r.orden.numero}`} con ${puestas.length} `
      + `${puestas.length === 1 ? "partida" : "partidas"}, en borrador${borrador.deRespaldo ? "" : ", redactada por NOVA"}. `
      + "Revisá los precios y el texto antes de mandarla."
      + (borrador.deRespaldo ? "" : ` ${quienLeyo(pedirPaso.estado, { hecho: "Redactada", seHizo: "se redactó" })}`.trimEnd())
      + (avisosDeNova.length ? ` ${avisosDeNova.join(" ")}` : "")
      + (quedan ? ` El análisis sigue abierto: quedan ${quedan} renglones por decidir, y con esos se arma `
        + "la orden siguiente." : ""));
    onCambio?.();
  }

  const caja = { background: colors.surface, border: `1px solid ${colors.border}`,
    borderRadius: colors.radiusMd, padding: "11px 13px", marginBottom: 10 };
  const enlace = { background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font, fontSize: 11,
    color: colors.brand, textDecoration: "underline" };

  /** Las cotizaciones de los pedidos de compra de la obra, para leer una (o agregarla al análisis abierto). */
  const listaDeCompras = (agregarA = null) => (deCompras.length ? (
      <div style={{ marginTop: 6, background: colors.surface, border: `1px solid ${colors.border}`,
        borderRadius: colors.radiusMd, overflow: "hidden" }}>
        {deCompras.map(c => (
          <button key={c.id} onClick={() => traerDeCompras(c, agregarA)} disabled={!!leyendo}
            style={{ display: "flex", gap: 10, alignItems: "baseline", width: "100%", textAlign: "left",
              background: "none", border: "none", borderTop: `1px solid ${colors.neutralSoft}`, padding: "7px 12px",
              cursor: leyendo ? "wait" : "pointer", fontFamily: colors.font, flexWrap: "wrap" }}>
            <span style={{ flex: 1, minWidth: 200, fontSize: 12.5, color: colors.ink }}>{c.pedido || "Pedido sin descripción"}</span>
            <span style={{ fontSize: 10.5, color: colors.muted }}>
              {c.fecha}{c.proveedor ? ` · ${c.proveedor}` : ""} · {c.nombre}
            </span>
            <span style={{ fontSize: 11, color: colors.brand, fontWeight: 700, whiteSpace: "nowrap" }}>leer esta →</span>
          </button>
        ))}
      </div>
    ) : (
      <div style={{ marginTop: 6, fontSize: 11.5, color: colors.muted }}>
        Ningún pedido de compra de esta obra tiene una cotización adjunta.
      </div>
    ));

  // ── LOS EMPAREJAMIENTOS, ANTES DE COMPARAR NADA ──────────────────────────
  //
  // Lo que NOVA leyó del papel, renglón por renglón, con el rubro que propone al
  // lado y qué se hace con él. Es la única vez que se decide: lo que sigue es la
  // orden. De qué rubro es cada renglón es de lo que cuelga todo lo demás, y es
  // lo que la máquina no puede garantizar sola.
  if (revisando) {
    const items = revisando.items || [];
    const losDe = x => (rubrosDe(x).length > 1 ? grupoDe(rubrosDe(x), vivos).rubros : vivos.filter(v => Number(v.id) === Number(x.rubro_id)));
    const sinElegir = items.filter(x => !x.opcion && !noHayDiferencia(x, losDe(x))).length;
    const faltan = sinElegir > 0 && (
      <span className="falta-elegir" style={{ fontSize: 11.5, color: colors.warning }}>
        {sinElegir === 1 ? "Falta elegir en 1 renglón" : `Falta elegir en ${sinElegir} renglones`}
      </span>
    );
    const seguir = (
      <Button variant="primary" size="sm" disabled={!!leyendo} onClick={() => comparar({ ...revisando, items })}>
        <Check size={13} /> {leyendo ? "Armando…" : "Ver cómo queda la orden"}
      </Button>
    );
    const cambiar = (i, campos) => setRevisando(v => ({
      ...v, items: v.items.map((x, k) => (k === i ? { ...x, ...campos } : x)),
    }));
    return (
      <div ref={cajaRef} style={{ fontFamily: colors.font, display: "flex", gap: 12,
        alignItems: verPresupuesto ? "stretch" : "flex-start",
        ...(verPresupuesto && alto ? { height: alto, overflow: "hidden" } : {}) }}>
        <div style={{ flex: 1, minWidth: 0, ...(verPresupuesto ? { overflowY: "auto", paddingRight: 4 } : {}) }}>
          <button onClick={() => { setRevisando(null); setEligiendo(null); }}
            style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font,
              fontSize: 12, color: colors.brand, marginBottom: 8 }}>
            ← Descartar esta lectura
          </button>
          <div style={{ fontSize: 13, fontWeight: 700, color: colors.ink }}>
            1 de 2 · Qué se hace con cada renglón{revisando.proveedor ? ` · ${revisando.proveedor}` : ""}
          </div>
          {revisando.agregarA && abierto?.id === revisando.agregarA && (
            <div className="se-agrega" style={{ fontSize: 11.5, color: colors.brand, marginBottom: 2 }}>
              Se agrega a la comparación de {marcaDe(cotizacionesDelAnalisis(abierto)[0])} como C{laProxima(abierto)}.
            </div>
          )}
          {/* QUIÉN LEYÓ: Fable, o el de antes si Fable no pudo. Sin esto, que
              el modelo nuevo no esté trabajando no se notaría nunca. */}
          {revisando.quienLeyo && (
            <div className="quien-leyo" style={{ fontSize: 11, color: /no pudo/.test(revisando.quienLeyo) ? colors.warning : colors.muted, marginBottom: 2 }}>
              {revisando.quienLeyo}
            </div>
          )}
          <div className="que-se-hace-con-cada-uno" style={{ fontSize: 11.5, color: colors.inkSoft, marginBottom: 10, lineHeight: 1.5, maxWidth: 760 }}>
            {items.length} {items.length === 1 ? "renglón" : "renglones"} de la cotización. Mirá que el rubro sea el correcto y elegí
            qué se hace: a la derecha dice lo que le cambia al cliente, sin IVA. Lo que no tiene precio en el contrato va a costo +{" "}
            <input type="number" step="1" value={pct} aria-label="porcentaje sobre el costo" onChange={e => setPct(e.target.value)}
              style={{ ...inputStyle, padding: "2px 6px", fontSize: 11.5, width: 56, textAlign: "right" }} /> %.
          </div>

          {/* ¿SE LEYÓ BIEN? Es lo primero que hay que saber, antes de
              emparejar nada: un renglón que falta no se ve faltar, se ve como
              un dato, y todo lo que sigue se decide sobre una lista incompleta. */}
          {/* Cuadra, no cuadra, o no se pudo comprobar: son tres cosas. Un papel
              sin subtotal al pie no deja comprobar nada, y decía "La lectura
              cuadra" en verde, que es justo lo que no se sabe. */}
          {revisando.revision && (() => {
            const quedo = comoQuedo(revisando.revision);
            const tono = quedo === "cuadra" ? colors.success : quedo === "no-cuadra" ? colors.danger : colors.warning;
            return (
            <div style={{ ...caja, padding: "8px 11px", fontSize: 11.5, lineHeight: 1.5,
              borderLeft: `3px solid ${tono}`,
              color: quedo === "cuadra" ? colors.inkSoft : tono }}>
              <strong>{DICHO[quedo]}</strong>{" "}
              {revisando.revision.conclusion}
              {/* En cuántas vueltas cerró. Un modelo mejor cierra a la primera
                  más seguido; uno más barato necesita que se le diga qué faltó
                  y lea de nuevo. Los dos terminan en el mismo número: este es
                  el que dice cuánto costó llegar, y con una semana de lecturas
                  decide solo si el modelo del contrato vale lo que cuesta. */}
              {/* Qué hizo el motor con la planilla: si reconoció el formato,
                  si la aritmética corrigió una columna, si encontró el IVA en
                  columna aparte. Lo que se corrigió solo se dice, porque es lo
                  que alguien querría comprobar contra el papel. */}
              {revisando.hoja?.recordado && (
                <div style={{ fontSize: 10.5, opacity: 0.8 }}>
                  · formato de planilla ya conocido ({revisando.hoja.recordado.veces} {revisando.hoja.recordado.veces === 1 ? "vez" : "veces"}): las columnas no se adivinaron
                </div>
              )}
              {(revisando.hoja?.cambios || []).map((c, i) => (
                <div key={i} style={{ fontSize: 10.5 }}>· la aritmética corrigió el mapa — {c}</div>
              ))}
              {revisando.hoja?.iva && (
                <div style={{ fontSize: 10.5 }}>· el unitario con IVA ({revisando.hoja.iva.pct}%) estaba en columna aparte: se tomó el precio sin IVA</div>
              )}
              {revisando.hoja?.miles && (
                <div style={{ fontSize: 10.5, opacity: 0.8 }}>· la planilla agrupa los miles con «{revisando.hoja.miles}»: así se leyeron sus cifras</div>
              )}
              {revisando.vuelta != null && (
                <span style={{ marginLeft: 6, opacity: 0.75 }}>
                  · {revisando.vuelta === 1
                    ? "cerró a la primera"
                    : `necesitó ${revisando.vuelta} de ${revisando.vueltas || 3} vueltas`}
                </span>
              )}
              {revisando.revision.malos.map((m, i) => (
                <div key={i} style={{ fontSize: 10.5 }}>
                  · {String(m.descripcion || "").slice(0, 60)}: cantidad × unitario da ${fmt(m.dice)} y el
                  papel dice ${fmt(m.pero)}
                </div>
              ))}
            </div>
            );
          })()}

          <div style={{ display: "flex", gap: 7, marginBottom: 10, flexWrap: "wrap", alignItems: "center" }}>
            {!verPresupuesto && (
              <Button variant="outline" size="sm" onClick={() => setVerPresupuesto(true)}>
                Ver el presupuesto al lado
              </Button>
            )}
            {seguir}
            {faltan}
          </div>
          {/* SI NO SE PUDO COMPARAR O GUARDAR, SE DICE ACÁ. Esta pantalla no
              mostraba el error: «Aceptar y comparar» fallaba y no pasaba nada. */}
          {error && <div className="no-se-pudo-comparar" role="alert" style={{ fontSize: 12, color: colors.danger, marginBottom: 8 }}>{error}</div>}

          {items.map((x, i) => {
            // CONTRA VARIOS RUBROS (Hernán, 18/11/2026: «solo me permite
            // escoger uno y a veces la compra de material afecta a más de un
            // rubro»). El renglón se mide entero contra lo que suman: ahí no
            // hay unidad ni precio unitario de un rubro contra los que dudar.
            const suyos = losDe(x), r = suyos[0];
            const duda = suyos.length === 1 && x.opcion !== "reemplaza" && x.opcion !== "nuevo"
              ? porQueNoEsEseRubro(x, r, items.filter((o, k) => k !== i && o.opcion !== "nuevo" && o.opcion !== "reemplaza")) : null;
            const senalar = como => { setVerPresupuesto(true); setEligiendo({ indice: i, descripcion: x.descripcion, ...como }); };
            const buscando = eligiendo?.indice === i ? (eligiendo.sumar ? "sumar" : eligiendo.reemplaza ? null : "otro") : null;
            return (
              <RenglonParaDecidir key={i} papel={x} rubros={suyos} duda={duda} pct={Number(pct) || 0} buscando={buscando}
                borde={x.opcion ? colors.success : colors.border}
                comoCalzo={x.porTexto ? { texto: "mismo texto que el rubro", color: colors.success }
                  : x.porParecido ? { texto: "se parece al rubro", color: colors.warning } : null}
                onElegir={opcion => {
                  // «Reemplaza a un rubro» sin rubro todavía: se señala en el presupuesto.
                  if (opcion === "reemplaza" && !r) {
                    senalar({ reemplaza: true, cerrarDespues: !verPresupuesto,
                      texto: `Elegí el rubro que sale del contrato: en su lugar entra «${String(x.descripcion || "").slice(0, 40)}»` });
                    return;
                  }
                  cambiar(i, { opcion });
                }}
                onBuscarRubro={() => senalar()}
                onSumarRubro={() => senalar({ sumar: true,
                  texto: `Elegí el rubro que se suma a «${String(x.descripcion || "").slice(0, 40)}»: se compara el total contra lo que sumen` })}
                onSacarRubro={otro => cambiar(i, paraGuardar(rubrosDe(x).filter(k => k !== Number(otro.id)), "rubro_id"))} />
            );
          })}
          {items.length > 3 && <div style={{ display: "flex", gap: 9, alignItems: "center", flexWrap: "wrap", margin: "10px 0" }}>{seguir}{faltan}</div>}
        </div>
        {verPresupuesto && (
          <Presupuesto rubros={todos} busca={buscaRubro} onBusca={setBuscaRubro} debajo={loQueMovieron}
            eligiendo={eligiendo} onCerrar={() => { setVerPresupuesto(false); setEligiendo(null); }}
            marcas={{ ...losQueSalieron, ...(eligiendo?.sumar ? Object.fromEntries(rubrosDe(items[eligiendo.indice] || {}).map(id => [String(id),
              { texto: "ya está en este renglón", bloquea: true }])) : {}) }}
            onElegir={rb => {
              // «Otro rubro» lo cambia por ese solo; «+ sumar otro rubro» lo agrega a los que ya tiene.
              const suyo = items[eligiendo.indice] || {};
              cambiar(eligiendo.indice, eligiendo.sumar
                ? paraGuardar([...rubrosDe(suyo), rb.id], "rubro_id")
                : { rubro_id: rb.id, rubros: null });
              // Lo elegido contra el rubro de antes no vale contra este, salvo que se lo haya buscado para reemplazarlo.
              cambiar(eligiendo.indice, { opcion: eligiendo.reemplaza ? "reemplaza" : null });
              if (eligiendo.cerrarDespues) setVerPresupuesto(false);
              setEligiendo(null);
            }} />
        )}
      </div>
    );
  }

  // ── DOS O TRES COTIZACIONES: ELEGIR DE CADA UNA Y A ÓRDENES DE COMPRA ────
  //
  // Lo elegido se compara con el presupuesto por el mismo camino que una
  // propuesta: se arma como planilla y entra contra el contrato de la obra.
  if (abierto && abierto.modo === "proformas") {
    return (
      <VariasCotizaciones analisis={abierto} obra={obra} currentUser={currentUser}
        // Si la manda el Director con permiso de dar el visto, nace aprobada: es la regla de Compras.
        nacenAprobadas={!!apruebaCompras && currentUser?.role === "owner"}
        avisoInicial={avisoDeLaComparacion}
        onCambio={cargar}
        onVolver={() => { setAbierto(null); setAvisoDeLaComparacion(""); cargar(); }}
        onCompararConPresupuesto={file => {
          setAbierto(null); setAvisoDeLaComparacion(""); setModo("contrato");
          leerArchivo(file, "contrato");
        }} />
    );
  }

  // ── DOS COTIZACIONES, UNA AL LADO DE LA OTRA ─────────────────────────────
  //
  // Las comparaciones de dos papeles guardadas antes de las de dos o tres.
  //
  // Lado a lado y renglón por renglón: cantidad, precio unitario y total de
  // cada uno, con el mismo trabajo en la misma fila. Elegir por el total es
  // casi siempre elegir mal —el más barato suele serlo por no cotizar algo— y
  // comparar totales cuando las cantidades no coinciden es directamente otra
  // cuenta.
  if (abierto && abierto.modo === "cotizaciones") {
    const c = compararCotizaciones(
      { proveedor: abierto.proveedor, items: abierto.items || [], descuento: abierto.descuento },
      { proveedor: abierto.proveedor_b, items: abierto.items_b || [], descuento: abierto.descuento_b });

    // DOS DEL MISMO PROVEEDOR SE DISTINGUEN POR LA FECHA DEL PAPEL. "SOLEK"
    // contra "SOLEK" no es una comparación: no se sabe cuál es cuál.
    const dia = f => (f ? new Date(`${String(f).slice(0, 10)}T12:00:00`)
      .toLocaleDateString("es-EC", { day: "numeric", month: "short", year: "numeric" }) : null);
    // DOS COLUMNAS QUE SE LLAMAN IGUAL NO SE PUEDEN COMPARAR. Con el mismo
    // proveedor en las dos, lo que distingue es la fecha del papel; y si
    // tampoco está, lo que el nombre del archivo tenga de distinto —"OCTUBRE"
    // contra "NOVIEMBRE"—, no el principio, que es idéntico.
    const mismo = String(c.proveedorA).trim().toLowerCase() === String(c.proveedorB).trim().toLowerCase();
    const loDistinto = (uno, otro) => {
      const a = String(uno || "").replace(/\.[a-z0-9]+$/i, "").trim();
      const b = String(otro || "").replace(/\.[a-z0-9]+$/i, "").trim();
      let i = 0;
      while (i < a.length && i < b.length && a[i].toLowerCase() === b[i].toLowerCase()) i += 1;
      return (a.slice(i).trim() || a).slice(0, 26);
    };
    const marca = (prov, fecha, archivo, otroArchivo) => {
      const sello = dia(fecha) || loDistinto(archivo, otroArchivo);
      return mismo || !prov ? [prov, sello].filter(Boolean).join(" · ") : prov;
    };
    const tituloA = marca(c.proveedorA, abierto.fecha_cotizacion, abierto.archivo_nombre, abierto.archivo_b_nombre);
    const tituloB = marca(c.proveedorB, abierto.fecha_cotizacion_b, abierto.archivo_b_nombre, abierto.archivo_nombre);
    // Y UN NÚMERO, SIEMPRE. El proveedor puede ser el mismo, la fecha puede no
    // estar en el papel y los nombres de archivo pueden parecerse: lo único
    // que no falla es "1" y "2". Las columnas se llaman así y el detalle va
    // debajo, que es donde se lo mira una vez y no en cada renglón.
    const chapa = (n, t) => `COTIZACIÓN ${n}${t ? ` · ${t}` : ""}`;

    const col = { fontVariantNumeric: "tabular-nums", textAlign: "right", whiteSpace: "nowrap" };
    const COLS = "minmax(180px,2.2fr) 58px 74px 84px 58px 74px 84px 84px";
    const Fila = ({ f, i }) => (
      <div key={i} style={{ display: "grid", gridTemplateColumns: COLS, gap: 6, alignItems: "baseline",
        fontSize: 11.5, padding: "5px 9px", borderBottom: `1px solid ${colors.neutralSoft}`,
        background: f.solo ? colors.warningSoft : colors.surface }}>
        <span style={{ color: colors.ink, lineHeight: 1.35 }}>
          {f.descripcion}
          {f.engana ? (
            <span style={{ color: colors.danger, fontSize: 10, fontWeight: 700 }}>
              {" "}· {f.engana === "a" ? tituloA : tituloB} es más barato pero cotiza{" "}
              {fmt(Math.abs(f.cantidadA - f.cantidadB))} {f.unidad} menos
            </span>
          ) : f.distintaCantidad ? (
            <span style={{ color: colors.warning, fontSize: 10 }}> · cotizan cantidades distintas</span>
          ) : null}
          {f.solo && (
            <span style={{ color: colors.warning, fontSize: 10, fontWeight: 700 }}>
              {" "}· solo lo cotiza {f.solo === "a" ? tituloA : tituloB}
            </span>
          )}
        </span>
        {/* EL MÁS ALTO EN ROJO, EL MÁS BAJO EN VERDE, en precio y en cantidad.
            Las dos cosas se leen de un vistazo y por separado: un renglón
            puede ser más barato por unidad y traer más metros, y eso es una
            conversación distinta de ser más caro. Si son iguales, ninguno se
            pinta: el color se gasta cuando se usa para todo. */}
        {[["a", f.cantidadA, f.unitarioA, f.montoA],
          ["b", f.cantidadB, f.unitarioB, f.montoB]].map(([k, cant, uni, tot]) => {
          const otroUni = k === "a" ? f.unitarioB : f.unitarioA;
          const otraCant = k === "a" ? f.cantidadB : f.cantidadA;
          const tonoUni = uni == null || otroUni == null || uni === otroUni ? colors.inkSoft
            : uni > otroUni ? colors.danger : colors.success;
          const tonoCant = cant == null || otraCant == null || cant === otraCant ? colors.muted
            : cant > otraCant ? colors.danger : colors.success;
          const pesa = v => (v === colors.danger || v === colors.success ? 700 : 400);
          return (
            <Fragment key={k}>
              <span style={{ ...col, color: tonoCant, fontWeight: pesa(tonoCant) }}>
                {cant == null ? "—" : fmt(cant)}
              </span>
              <span style={{ ...col, color: tonoUni, fontWeight: pesa(tonoUni) }}>
                {uni == null ? "—" : `$${fmt(uni)}`}
              </span>
              <span style={{ ...col, color: tonoUni === colors.inkSoft ? colors.ink : tonoUni,
                fontWeight: pesa(tonoUni) }}>
                {tot == null ? "—" : `$${fmt(tot)}`}
              </span>
            </Fragment>
          );
        })}
        <span style={{ ...col, fontWeight: 700,
          color: f.aFavorDeB > 0 ? colors.success : f.aFavorDeB < 0 ? colors.danger : colors.muted }}>
          {f.aFavorDeB ? `${f.aFavorDeB > 0 ? "+" : "−"}$${fmt(Math.abs(f.aFavorDeB))}` : f.solo ? "—" : "="}
        </span>
      </div>
    );

    const juntos = c.filas.filter(f => !f.solo);
    const sueltos = c.filas.filter(f => f.solo);
    return (
      <div style={{ fontFamily: colors.font }}>
        <button onClick={() => { setAbierto(null); cargar(); }}
          style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font,
            fontSize: 12, color: colors.brand, marginBottom: 8 }}>
          ← Diferencias
        </button>
        <div style={{ fontSize: 13, fontWeight: 700, color: colors.ink }}>
          <span style={{ color: colors.brand }}>1</span> {tituloA}{" "}
          <span style={{ color: colors.muted, fontWeight: 400 }}>contra</span>{" "}
          <span style={{ color: colors.brand }}>2</span> {tituloB}
        </div>
        <div style={{ fontSize: 11.5, color: colors.inkSoft, marginBottom: 10, lineHeight: 1.5, maxWidth: 820 }}>
          {comoSeDiceLaComparacion(c)}
        </div>

        {/* DOS JUEGOS DE NÚMEROS, Y NO SE MEZCLAN.
            Arriba lo que dice cada PAPEL, con su descuento, que es lo que se
            firma. Abajo lo COMPARABLE: los mismos renglones en los dos, que es
            lo único que habla de precios. Antes estaban juntos y "lo mejor de
            cada uno" sumaba además lo que cotiza uno solo, así que daba más que
            cualquiera de los dos totales y no se entendía de dónde salía. */}
        <div style={{ ...caja, marginBottom: 8, padding: "9px 11px" }}>
          <div style={{ fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.3, marginBottom: 5 }}>
            LO QUE DICE CADA PAPEL · alcances distintos, no se comparan entre sí
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            {[[1, tituloA, c.totalA, (abierto.items || []).length, c.descuentoA, abierto.totales],
              [2, tituloB, c.totalB, (abierto.items_b || []).length, c.descuentoB, abierto.totales_b]]
              .map(([n, t, leido, cuantos, dto, pie]) => {
              // LO QUE DICE EL PAPEL Y LO QUE SE LEYÓ, uno al lado del otro.
              // Si no coinciden, la lectura se comió algo y todo lo de abajo
              // está decidido sobre una lista incompleta.
              const sub = Number(pie?.subtotal) || 0;
              const esperado = sub ? Math.round((sub - (Number(dto) || 0)) * 100) / 100 : null;
              const calza = esperado == null ? null : Math.abs(esperado - leido) <= Math.max(0.05, cuantos * 0.01);
              return (
                <div key={n}>
                  <div style={{ fontSize: 9.5, fontWeight: 700, color: colors.brand, letterSpacing: 0.3 }}>
                    COTIZACIÓN {n}
                  </div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: colors.ink, lineHeight: 1.3 }}>{t}</div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: colors.ink }}>${fmt(leido)}</div>
                  <div style={{ fontSize: 10, color: colors.muted }}>
                    {cuantos} renglones leídos
                    {dto > 0 ? ` · menos $${fmt(dto)} de descuento` : ""}
                  </div>
                  {/* El pie del papel, tal como está escrito. */}
                  {sub ? (
                    <div style={{ fontSize: 10, marginTop: 3, lineHeight: 1.45,
                      color: calza === false ? colors.danger : colors.muted }}>
                      el papel dice: subtotal ${fmt(sub)}
                      {Number(pie?.iva) ? ` · IVA $${fmt(pie.iva)}` : ""}
                      {Number(pie?.total) ? ` · total $${fmt(pie.total)}` : ""}
                      {dto > 0 ? ` · descuento $${fmt(dto)}` : " · sin descuento"}
                      {calza === false && (
                        <div style={{ fontWeight: 700 }}>
                          No cuadra: el papel da ${fmt(esperado)} y lo leído ${fmt(leido)}.
                          Faltan o sobran ${fmt(Math.abs(esperado - leido))}.
                        </div>
                      )}
                    </div>
                  ) : (
                    <div style={{ fontSize: 10, color: colors.muted, marginTop: 3 }}>
                      el papel no trae subtotal: no hay con qué comprobar la lectura
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div style={{ ...caja, marginBottom: 10, padding: "9px 11px",
          borderLeft: `3px solid ${colors.brand}` }}>
          <div style={{ fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.3, marginBottom: 5 }}>
            LO COMPARABLE · LOS {c.emparejados} RENGLONES QUE COTIZAN LOS DOS
          </div>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "flex-end" }}>
            {[[tituloA, c.comunA, c.cuantosGanaA], [tituloB, c.comunB, c.cuantosGanaB]].map(([t, v, gana]) => (
              <div key={t}>
                <div style={{ fontSize: 10, color: colors.muted }}>
                  <strong style={{ color: colors.brand }}>{t === tituloA ? "1" : "2"}</strong>{" "}
                  {String(t).slice(0, 28)}
                </div>
                <div style={{ fontSize: 16, fontWeight: 700,
                  color: (t === tituloA ? c.difComun < 0 : c.difComun > 0) ? colors.success : colors.ink }}>
                  ${fmt(v)}
                </div>
                <div style={{ fontSize: 10, color: colors.muted }}>más barato en {gana}</div>
              </div>
            ))}
            <div>
              <div style={{ fontSize: 10, color: colors.muted }}>comprándole a cada uno lo suyo</div>
              <div style={{ fontSize: 16, fontWeight: 700, color: colors.success }}>${fmt(c.loMejor)}</div>
              <div style={{ fontSize: 10, color: colors.muted }}>la vara para negociar</div>
            </div>
          </div>
        </div>

        {/* Y EL ALCANCE, QUE ES LA OTRA CONVERSACIÓN. */}
        {(c.soloA.length > 0 || c.soloB.length > 0) && (
          <div style={{ ...caja, marginBottom: 10, padding: "8px 11px", fontSize: 11.5,
            borderLeft: `3px solid ${colors.warning}`, color: colors.inkSoft, lineHeight: 1.5 }}>
            <strong>Y no cotizan lo mismo.</strong>{" "}
            {c.soloB.length > 0 && <>{tituloB} cotiza <strong>{c.soloB.length}</strong> renglones que el otro
              no, por ${fmt(c.montoSoloB)}. </>}
            {c.soloA.length > 0 && <>{tituloA} cotiza <strong>{c.soloA.length}</strong> que el otro no, por
              ${fmt(c.montoSoloA)}. </>}
            Eso no es precio, es alcance: lo que falte en el papel va a aparecer igual en la obra.
          </div>
        )}

        {/* LA TABLA, con los dos lados en columnas y la misma lectura en los
            dos: cantidad, unitario y total. */}
        <div style={{ display: "grid", gridTemplateColumns: COLS, gap: 6, fontSize: 9,
          fontWeight: 700, color: colors.muted, letterSpacing: 0.2, padding: "0 9px 3px", textAlign: "right" }}>
          <span style={{ textAlign: "left" }}>QUÉ SE COTIZA</span>
          <span>CANT</span><span>P. UNIT</span><span>TOTAL</span>
          <span>CANT</span><span>P. UNIT</span><span>TOTAL</span>
          <span>A FAVOR</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: COLS, gap: 6, fontSize: 10,
          fontWeight: 700, color: colors.inkSoft, padding: "0 9px 4px", textAlign: "center" }}>
          <span />
          <span style={{ gridColumn: "span 3", borderBottom: `2px solid ${colors.border}` }}>
            {chapa(1, String(tituloA).slice(0, 22))}
          </span>
          <span style={{ gridColumn: "span 3", borderBottom: `2px solid ${colors.border}` }}>
            {chapa(2, String(tituloB).slice(0, 22))}
          </span>
          <span />
        </div>

        <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.3, margin: "6px 0 2px" }}>
          LO QUE COTIZAN LOS DOS · {juntos.length}
        </div>
        {juntos.map((f, i) => <Fila key={`j${i}`} f={f} i={i} />)}

        {sueltos.length > 0 && (
          <>
            {/* Los renglones sueltos, uno por uno y en las mismas columnas: el
                resumen de arriba dice cuántos son, acá se ve cuáles. */}
            <div style={{ fontSize: 10, fontWeight: 700, color: colors.warning, letterSpacing: 0.3,
              margin: "10px 0 2px" }}>
              LO QUE COTIZA UNO SOLO · {sueltos.length} · ${fmt(c.montoSoloA + c.montoSoloB)} · no entra en la
              comparación de precios
            </div>
            {sueltos.map((f, i) => <Fila key={`s${i}`} f={f} i={i} />)}
          </>
        )}

        <div style={{ fontSize: 10.5, color: colors.muted, marginTop: 8, lineHeight: 1.5, maxWidth: 860 }}>
          En <strong style={{ color: colors.danger }}>rojo</strong> el más alto y en{" "}
          <strong style={{ color: colors.success }}>verde</strong> el más bajo, tanto en precio unitario como
          en cantidad: son dos lecturas distintas y un renglón puede ser más barato por unidad y traer más
          metros.
          {c.cuantosEnganan > 0 && (
            <strong> Mirá los {c.cuantosEnganan} donde uno es más barato Y cotiza menos: lo que falta hay
              que hacerlo igual.</strong>
          )}
          {" "}La columna <strong>A FAVOR</strong> es por UNITARIO y sobre la cantidad que los dos cotizan: si uno
          cotiza 100 metros y el otro 120, los totales no se pueden comparar y el barato parece caro. En verde,
          quién es más barato en ese renglón. Esto no elige por vos —quién cumple, quién tiene el material y
          quién factura no está en el papel—: dice en qué se diferencian.
        </div>
      </div>
    );
  }

  // ── LA ORDEN: LO DECIDIDO, YA ARMADO ──────────────────────────────────────
  if (abierto) {
    const pctN = Number(pct) || 0;
    const proxima = laProximaOrden(lineas, { rubros: todos, pct });
    const va = comoVa(lineas);
    const porDecidir = lineas.filter(l => l.decision === "pendiente" && !l.orden_cambio_id);
    const yaSalieron = lineas.filter(l => l.orden_cambio_id);
    const noVan = lineas.filter(l => l.decision !== "pendiente" && !vaALaOrden(l) && !l.orden_cambio_id);
    const bloques = EN_BLOQUE.map(([hallazgo, decision, dice]) => ({ decision, dice, cuales: porDecidir.filter(l => l.hallazgo === hallazgo) }))
      .filter(b => b.cuales.length > 1);
    const porId = id => lineas.find(l => l.id === id);
    const bajarDelPresupuesto = (
      <Button className="bajar-del-presupuesto" variant="secondary" size="sm" disabled={ocupado} onClick={elegirLoQueNoVa}>
        {quitando ? <><Check size={13} /> Listo</> : <><Minus size={13} /> Quitar algo del presupuesto que no se va a instalar</>}
      </Button>
    );
    // Lo que ya está en esta orden no se elige de nuevo: se cambia en su renglón.
    const yaEnLaOrden = quitando ? Object.fromEntries(proxima.filas.filter(f => f.rubro).map(f => [f.rubro.id, { texto: "ya está en la orden", bloquea: true }])) : {};
    // VARIAS COTIZACIONES: cada renglón dice de cuál salió.
    const cotizaciones = cotizacionesDelAnalisis(abierto);
    const varias = cotizaciones.length > 1;
    const tarjeta = l => l && (
      <Fragment key={l.id}>
      {varias && (
        <div className="marca-cotizacion" style={{ fontSize: 10.5, fontWeight: 700, color: colors.brand, margin: "6px 0 2px" }}>
          {marcaDe(cotizaciones.find(c => c.n === papelDeLaLinea(l))) || `C${papelDeLaLinea(l)}`}
        </div>
      )}
      <RenglonGuardado linea={l} lineas={lineas} rubros={todos} pct={pctN} ocupado={ocupado}
        buscando={eligiendo?.id !== l.id ? null : eligiendo.paraPrecio ? "precio" : eligiendo.opcion ? null : "otro"}
        acciones={{
          elegir: opcion => elegir(l, opcion), marcar: decision => marcar(l, decision),
          buscarRubro: () => senalarRubro(l), usarLoDeHoy: () => usarRubro(l, todos.find(r => Number(r.id) === Number(l.obra_rubro_id))),
          precio: valor => fijarPrecio(l, valor, null), precioDeOtroRubro: () => senalarRubro(l, { paraPrecio: true }),
          nota: texto => guardarNota(l, texto),
        }} />
      </Fragment>
    );
    // Lo que hay que mirar antes de mandarla, en el renglón de la tabla.
    const avisoDe = id => {
      const l = porId(id);
      if (!l) return null;
      const c = cambioDesdeQueSeLeyo(l, todos.find(r => Number(r.id) === Number(l.obra_rubro_id)));
      return c ? (c.hoy ? "Otra orden movió este rubro después de leer la cotización." : "Otra orden ya movió este rubro: se contaría dos veces.")
        : dudaDeLaLinea(l, todos, lineas);
    };
    const bajarElPdf = async () => {
      setOcupado(true); setError("");
      try {
        await pdfDiferencias({ analisis: comoUnoSolo(abierto),
          lineas: varias ? lineas.map(l => ({ ...l, descripcion: `[C${papelDeLaLinea(l)}] ${l.descripcion || ""}` })) : lineas,
          rubros: todos, obra, proyecto: obra?.nombre }, "bajar");
      } catch (e) { setError("No se pudo armar el PDF: " + e.message); }
      setOcupado(false);
    };
    const titulo = { fontSize: 12.5, fontWeight: 700, color: colors.ink };
    const fila = { display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap", padding: "6px 0", borderTop: `1px solid ${colors.neutralSoft}` };
    return (
      <div ref={cajaRef} style={{ fontFamily: colors.font, display: "flex", gap: 12,
        alignItems: verPresupuesto ? "stretch" : "flex-start",
        ...(verPresupuesto && alto ? { height: alto, overflow: "hidden" } : {}) }}>
      <div style={{ flex: 1, minWidth: 0, ...(verPresupuesto
        ? { overflowY: "auto", paddingRight: 4 } : {}) }}>
        <button onClick={() => { setAbierto(null); setEligiendo(null); cargar(); }} style={{ ...enlace, fontSize: 12, textDecoration: "none", marginBottom: 8 }}>
          ← Diferencias
        </button>
        <div style={{ fontSize: 13, fontWeight: 700, color: colors.ink }}>
          2 de 2 · La orden de cambio{proveedoresDe(abierto) ? ` · ${proveedoresDe(abierto)}` : ""}
        </div>
        <div className="como-va" style={{ fontSize: 11.5, color: colors.muted, marginBottom: 8, lineHeight: 1.6 }}>
          {abierto.titulo || "Propuesta"}
          {enlaces[abierto.id] && <> · <a href={enlaces[abierto.id]} target="_blank" rel="noreferrer" style={{ color: colors.brand }}>ver el papel</a></>}
          {" · "}<button onClick={bajarElPdf} disabled={ocupado || !lineas.length} style={enlace}>bajar en PDF</button>
          {!verPresupuesto && <>{" · "}<button onClick={() => setVerPresupuesto(true)} style={enlace}>ver el presupuesto al lado</button></>}
          {!varias && Number(abierto.descuento) > 0 && (
            <div style={{ color: colors.success }}>La cotización ofrece ${fmt(abierto.descuento)} de descuento: hay que pedirlo al facturar.</div>
          )}
        </div>

        {/* LAS COTIZACIONES DE ESTA COMPARACIÓN (Hernán, 16/12/2026: «varias
            cotizaciones de distintos ítems y mismo capítulo»), y agregar otra. */}
        <div className="cotizaciones-del-analisis" style={{ fontSize: 11.5, marginBottom: 10, lineHeight: 1.7 }}>
          {varias && cotizaciones.map(c => {
            const suyas = lineas.filter(l => papelDeLaLinea(l) === c.n).length;
            const url = c.n === 1 ? enlaces[abierto.id] : enlacesC[c.n];
            return (
              <div key={c.n} className={`cotizacion-c${c.n}`} style={{ color: colors.inkSoft }}>
                <strong style={{ color: colors.ink }}>{marcaDe(c)}</strong>
                {` · ${c.items.length} ${c.items.length === 1 ? "renglón" : "renglones"} · $${fmt(sumaDe(c))}`}
                {` · ${suyas} ${suyas === 1 ? "diferencia" : "diferencias"}`}
                {url && <> · <a href={url} target="_blank" rel="noreferrer" style={{ color: colors.brand }}>ver el papel</a></>}
                {c.descuento > 0 && <span style={{ color: colors.success }}> · ofrece ${fmt(c.descuento)} de descuento: pedirlo al facturar</span>}
              </div>
            );
          })}
          <label className="agregar-cotizacion" style={{ ...enlace, fontSize: 11.5, cursor: leyendo ? "wait" : "pointer" }}>
            <input type="file" accept="image/*,.pdf,.xlsx,.xlsm,.xls,.csv" style={{ display: "none" }} disabled={!!leyendo} onChange={leerOtra} />
            {leyendo ? `NOVA está leyendo… ${leyendo === "leyendo" ? "" : leyendo}`
              : "+ Agregar otra cotización a esta comparación (otros ítems del mismo capítulo)"}
          </label>
          {!leyendo && <>{" · "}
            <button className="agregar-de-compras" onClick={verLasDeCompras} style={{ ...enlace, fontSize: 11.5 }}>
              {deCompras ? "ocultar las de Órdenes de compra" : "o traerla de Órdenes de compra"}
            </button></>}
          {deCompras && listaDeCompras(abierto.id)}
        </div>

        {error && <div style={{ fontSize: 12, color: colors.danger, marginBottom: 8 }}>{error}</div>}
        {aviso && <div style={{ fontSize: 12, color: colors.success, marginBottom: 8, lineHeight: 1.5 }}>{aviso}</div>}

        {!lineas.length && (
          <div style={{ ...caja, fontSize: 12.5, color: colors.success }}>
            Esta cotización no trae diferencias contra lo aprobado: no hace falta una orden de cambio.
            <div style={{ marginTop: 8 }}>{bajarDelPresupuesto}</div>
          </div>
        )}

        {/* LO QUE FALTA, ARRIBA Y CON LA MISMA TARJETA DE LA LECTURA. Es también
            la respuesta a «¿dónde me quedé?» al volver otro día. */}
        {porDecidir.length > 0 && (
          <div className="falta-decidir" style={{ marginBottom: 14 }}>
            <div style={{ ...titulo, color: colors.warning, marginBottom: 4 }}>Falta decidir · {porDecidir.length}</div>
            {bloques.length > 0 && (
              <div style={{ fontSize: 11, color: colors.muted, marginBottom: 6, lineHeight: 1.7 }}>
                De una vez:{" "}
                {bloques.map((b, i) => (
                  <span key={i}>{i > 0 && " · "}
                    <button className="en-bloque" disabled={ocupado} onClick={() => marcarTodas(b.cuales, b.decision)} style={enlace}>{b.dice(b.cuales.length)}</button>
                  </span>
                ))}
              </div>
            )}
            {porDecidir.map(tarjeta)}
          </div>
        )}

        {/* LA ORDEN. */}
        {lineas.length > 0 && (
          <div className="la-orden" style={{ ...caja, borderLeft: `3px solid ${colors.brand}` }}>
            {!proxima.elegidas.length ? (
              <div style={{ fontSize: 12, color: colors.muted }}>
                {porDecidir.length ? "Todavía no hay nada para la orden de cambio." : yaSalieron.length ? "No queda nada para otra orden de cambio."
                  : "Con lo que elegiste no hace falta una orden de cambio: al cliente no le cambia nada."}
                <div style={{ marginTop: 8 }}>{bajarDelPresupuesto}</div>
              </div>
            ) : (
              <>
                <AsiQuedaLaOrden orden={proxima} abierta={cambiando} onCambiar={setCambiando} detalle={id => tarjeta(porId(id))} avisoDe={avisoDe}
                  marcaDe={varias ? id => { const l = porId(id); return l ? marcaDe(cotizaciones.find(c => c.n === papelDeLaLinea(l))) : null; } : null}
                  onQueda={cuantoQueda} onDejar={dejarEnElContrato} ocupado={ocupado} />
                <div style={{ marginBottom: 12 }}>{bajarDelPresupuesto}</div>
                {proxima.sinArmar.map(l => (esBaja(l) ? (
                  <div key={l.id} style={{ fontSize: 11.5, color: colors.warning, marginBottom: 8 }}>
                    De «{l.descripcion}» ya no queda nada en el contrato: otra orden lo sacó.{" "}
                    <button onClick={() => dejarEnElContrato(l.id)} disabled={ocupado} style={enlace}>sacarlo de la lista</button>
                  </div>
                ) : (
                  <div key={l.id} style={{ marginBottom: 6 }}>
                    <div style={{ fontSize: 11.5, color: colors.warning, marginBottom: 4 }}>
                      Este iba a reemplazar a un rubro que ya no está en el contrato o no tiene precio. Elegí otra opción para poder armar la orden.
                    </div>
                    {tarjeta(l)}
                  </div>
                )))}
                <div style={{ display: "flex", gap: 9, alignItems: "center", flexWrap: "wrap" }}>
                  <Button variant="primary" size="sm" disabled={ocupado} onClick={armarLaOrden}>
                    <Check size={13} /> {ocupado ? "Armando…" : "Armar la orden de cambio"}
                  </Button>
                  {porDecidir.length > 0 && (
                    <span style={{ fontSize: 11.5, color: colors.warning }}>
                      {porDecidir.length === 1 ? "El que falta decidir no va" : `Los ${porDecidir.length} que faltan decidir no van`} en esta orden
                    </span>
                  )}
                  <span style={{ fontSize: 11, color: colors.muted }}>
                    Lo que no tiene precio en el contrato va a costo +{" "}
                    <input type="number" step="1" value={pct} aria-label="porcentaje sobre el costo" onChange={e => setPct(e.target.value)}
                      style={{ ...inputStyle, padding: "2px 6px", fontSize: 11, width: 52, textAlign: "right" }} /> %
                  </span>
                </div>
              </>
            )}
          </div>
        )}

        {/* LO QUE NO VA, en una línea cada uno: qué se decidió y qué plata es. */}
        {noVan.length > 0 && (
          <div className="no-van-a-la-orden" style={caja}>
            <div style={{ ...titulo, marginBottom: 4 }}>No van a la orden · {noVan.length}</div>
            {noVan.map(l => {
              const q = comoQuedoElRenglon(l, todos, pctN);
              return (
                <div key={l.id}>
                  <div style={fila}>
                    <div style={{ flex: 1, minWidth: 220 }}>
                      <div style={{ fontSize: 11.5, color: colors.ink }}>{l.texto_papel || l.descripcion}</div>
                      <div style={{ fontSize: 10.5, color: colors.muted, lineHeight: 1.45 }}>
                        {varias && <span className="marca-cotizacion" style={{ color: colors.brand, fontWeight: 700 }}>
                          {marcaDe(cotizaciones.find(c => c.n === papelDeLaLinea(l)))} · </span>}
                        <strong style={{ color: colors.inkSoft, fontWeight: 600 }}>{q.que}.</strong> {q.porque}
                        {String(l.nota || "").trim() && <> «{String(l.nota).trim()}»</>}
                        {q.falta && <strong style={{ color: colors.warning }}> {q.falta}</strong>}
                      </div>
                    </div>
                    <button className="cambiar-renglon" aria-expanded={cambiando === l.id} onClick={() => setCambiando(v => (v === l.id ? null : l.id))} style={enlace}>
                      {cambiando === l.id ? "cerrar" : "cambiar"}
                    </button>
                  </div>
                  {cambiando === l.id && tarjeta(l)}
                </div>
              );
            })}
            {va.noSePagan > 0 && (
              <div style={{ fontSize: 10.5, color: colors.muted, marginTop: 6, lineHeight: 1.5 }}>
                Lo que no se paga (${fmt(va.montoNoSePaga)}) sale en una hoja aparte del PDF, para mostrársela al proveedor.
              </div>
            )}
          </div>
        )}

        {yaSalieron.length > 0 && (
          <div className="ya-salieron" style={caja}>
            <div style={{ display: "flex", gap: 10, alignItems: "baseline" }}>
              <div style={{ ...titulo, flex: 1 }}>Ya salieron en una orden de cambio · {yaSalieron.length}</div>
              <button onClick={() => setVerLosQueSalieron(v => !v)} style={enlace}>{verLosQueSalieron ? "ocultar" : "ver"}</button>
            </div>
            {verLosQueSalieron && yaSalieron.map(l => (
              <div key={l.id} style={fila}>
                <div style={{ flex: 1, minWidth: 220, fontSize: 11.5, color: colors.ink }}>{l.texto_papel || l.descripcion}</div>
                <div style={{ fontSize: 10.5, color: colors.muted }}>
                  {comoSeLlama(l.decision, l.hallazgo)}
                  {(() => { const o = (quitas?.ordenes || []).find(x => Number(x.id) === Number(l.orden_cambio_id)); return o?.codigo ? ` · ${o.codigo}` : ""; })()}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* EL COSTO SE CARGA DE ACÁ, que es donde está el dato: el número se
            acaba de leer y el rubro ya está emparejado. */}
        {sinCosto > 0 && (
          <div className="sin-costo" style={{ fontSize: 11, color: colors.muted, lineHeight: 1.5, margin: "2px 0 10px" }}>
            {sinCosto === 1 ? "Un rubro de estos no tiene costo cargado." : `${sinCosto} rubros de estos no tienen costo cargado.`}{" "}
            <button onClick={cargarLosCostos} disabled={ocupado} style={enlace}>Cargarles el de esta cotización</button>, para que Beneficios los mida.
          </div>
        )}
      </div>
      {verPresupuesto && (
        <Presupuesto rubros={todos} busca={buscaRubro} onBusca={setBuscaRubro} marcas={{ ...losQueSalieron, ...yaEnLaOrden }} debajo={loQueMovieron}
          eligiendo={eligiendo}
          onElegir={r => {
            const cual = eligiendo;
            if (cual.quitar) { bajarRubro(r); return; }
            if (cual.cerrarDespues) setVerPresupuesto(false);
            if (cual.paraPrecio) fijarPrecio(cual, precioFirmado(r) || 0, r.id);
            else usarRubro(porId(cual.id) || cual, r, { opcion: cual.opcion || null });
          }}
          onCerrar={() => { setVerPresupuesto(false); setEligiendo(null); }} />
      )}
      </div>
    );
  }

  // ── LA LISTA ──────────────────────────────────────────────────────────────
  return (
    <div style={{ fontFamily: colors.font }}>
      {/* LAS DE CANTIDAD: lo ejecutado contra lo contratado, que se carga en el
          presupuesto actualizado. Solo aparece si ya hay alguna. */}
      <DiferenciasDeCantidad obra={obra} rubros={rubros} modalidad={modalidad} titulo="Diferencias de cantidad · lo ejecutado contra lo contratado" />
      <div style={{ fontSize: 13, fontWeight: 700, color: colors.ink }}>Diferencias con el cliente</div>
      <div style={{ fontSize: 11.5, color: colors.muted, lineHeight: 1.5, marginBottom: 10, maxWidth: 760 }}>
        Subí una cotización o una liquidación: FOREMAN la pone al lado de lo aprobado, elegís qué se hace con cada renglón y de ahí
        sale la orden de cambio. <strong>Queda guardado</strong>: podés salir y volver.
      </div>

      {/* CONTRA QUÉ SE COMPARA. Son dos preguntas distintas con la misma
          maquinaria: contra el contrato, para saber qué se le cobra al cliente;
          entre dos o tres cotizaciones, para decidir a quién se le compra qué. */}
      <div style={{ display: "flex", gap: 6, marginBottom: 8, flexWrap: "wrap", alignItems: "center" }}>
        {[["contrato", "Contra el contrato de la obra", "qué se le cobra al cliente y qué queda a favor"],
          ["cotizaciones", "Entre cotizaciones", "dos o tres lado a lado: se elige de cada una y va a Órdenes de compra"]].map(([k, t, p]) => (
          <button key={k} className={`modo-${k}`} onClick={() => setModo(k)} title={p}
            style={{ border: `1px solid ${modo === k ? colors.brand : colors.border}`,
              background: modo === k ? colors.brand : "#fff", color: modo === k ? "#fff" : colors.muted,
              borderRadius: 20, padding: "4px 13px", fontSize: 11.5, cursor: "pointer",
              fontFamily: colors.font, fontWeight: modo === k ? 700 : 400 }}>
            {t}
          </button>
        ))}
        <span style={{ fontSize: 10.5, color: colors.muted }}>
          {modo === "contrato"
            ? "qué se le cobra al cliente y qué queda a favor"
            : "dos o tres lado a lado: elegís qué le comprás a cada uno y va a Órdenes de compra"}
        </span>
      </div>

      <label style={{ ...caja, display: "flex", alignItems: "center", justifyContent: "center", gap: 7,
        cursor: leyendo ? "wait" : "pointer", borderStyle: "dashed", color: colors.inkSoft, fontSize: 12.5 }}>
        <input type="file" accept="image/*,.pdf,.xlsx,.xlsm,.xls,.csv" style={{ display: "none" }}
          disabled={!!leyendo} onChange={leer} />
        <FileText size={14} />
        {leyendo ? `NOVA está leyendo… ${leyendo === "leyendo" ? "" : leyendo}`
          : modo === "cotizaciones"
            ? "Subir la PRIMERA cotización (PDF, foto o Excel): adentro se agregan la segunda y la tercera"
            : "Subir una propuesta nueva o una liquidación (PDF, foto o Excel)"}
      </label>

      {/* O TRAERLA DE COMPRAS. Un pedido de compra nace con su cotización
          adjunta: el papel ya está en FOREMAN, y bajarlo a la computadora para
          volver a subirlo acá es el mismo archivo yendo y viniendo. */}
      <div style={{ marginTop: -4, marginBottom: 10 }}>
        <button onClick={verLasDeCompras} disabled={!!leyendo}
          style={{ background: "none", border: "none", padding: 0, cursor: leyendo ? "wait" : "pointer", fontFamily: colors.font,
            fontSize: 11.5, color: colors.brand, textDecoration: "underline" }}>
          {deCompras ? "ocultar las cotizaciones de Órdenes de compra" : "o traer la cotización de un pedido de Órdenes de compra"}
        </button>
        {deCompras && listaDeCompras()}
      </div>

      {error && <div style={{ fontSize: 12, color: colors.danger, marginBottom: 10 }}>{error}</div>}
      {aviso && <div style={{ fontSize: 12, color: colors.success, marginBottom: 10, lineHeight: 1.5 }}>{aviso}</div>}

      {/* VARIOS ABIERTOS A LA VEZ, cada uno con su papel y con cómo va.
          Un análisis de cincuenta renglones no se termina de una sentada, y
          mientras tanto llega la propuesta del siguiente proveedor. Cada uno
          queda acá con lo que le falta decidir, para poder ir y venir. */}
      {lista.map(a => {
        // Las cotizaciones lado a lado dicen cuánto se eligió y cuánto ya está en Órdenes de compra.
        const cot = a.modo === "proformas" ? comoVaLaComparacion(a) : null;
        const v = cot ? null : avance[a.id];
        return (
        <div key={a.id} className={cot ? "comparacion-de-cotizaciones" : undefined} style={{ ...caja, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap",
          borderLeft: `3px solid ${cot ? (cot.mandadas ? colors.success : cot.elegidas ? colors.brand : colors.border)
            : a.estado === "resuelto" ? colors.success : v?.sinDecidir ? colors.warning : colors.border}` }}>
          <button onClick={() => abrir(a)}
            style={{ flex: 1, minWidth: 200, textAlign: "left", background: "none", border: "none", padding: 0,
              cursor: "pointer", fontFamily: colors.font }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: colors.brand }}>
              {a.titulo || "Propuesta"}{a.proveedor && !cot ? ` · ${proveedoresDe(a)}` : ""}
              {!cot && cotizacionesDelAnalisis(a).length > 1 ? ` · ${cotizacionesDelAnalisis(a).length} cotizaciones` : ""}
            </div>
            <div style={{ fontSize: 10.5, color: colors.muted }}>
              {String(a.created_at || "").slice(0, 10)} · {a.creado_nombre || ""}
              {v ? ` · ${v.total} ${v.total === 1 ? "diferencia" : "diferencias"}` : ""}
            </div>
            {cot && (
              <div style={{ fontSize: 10.5, marginTop: 2, color: cot.mandadas ? colors.success : colors.inkSoft }}>
                {cot.cotizaciones === 0 ? "Sin cotizaciones: falta agregar la primera" : cot.cotizaciones === 1 ? "1 cotización: falta agregar la segunda" : `${cot.cotizaciones} cotizaciones lado a lado`}
                {cot.filas ? ` · ${cot.elegidas} de ${cot.filas} filas elegidas` : ""}
                {cot.mandadas ? ` · ${cot.mandadas === 1 ? "1 orden" : `${cot.mandadas} órdenes`} en Órdenes de compra` : ""}
              </div>
            )}
            {v && (
              <div style={{ fontSize: 10.5, marginTop: 2,
                color: a.estado === "resuelto" ? colors.success : v.sinDecidir ? colors.warning : colors.inkSoft }}>
                {a.estado === "resuelto"
                  ? "Ya se armó su orden de cambio"
                  : v.sinDecidir
                    ? `Faltan ${v.sinDecidir} de ${v.total} por decidir`
                    : v.enLaOrden ? "Todo decidido: lista para armar la orden" : "Todo decidido: no hace falta una orden"}
                {v.noSePagan > 0 && ` · ${v.noSePagan} no se ${v.noSePagan === 1 ? "paga" : "pagan"}, $${fmt(v.montoNoSePaga)}`}
              </div>
            )}
          </button>
          {enlaces[a.id] && (
            <a href={enlaces[a.id]} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()}
              title="El papel que mandó el proveedor, tal como llegó"
              style={{ fontSize: 11, color: colors.brand, whiteSpace: "nowrap" }}>ver el papel</a>
          )}
          <button onClick={async () => {
            if (!window.confirm(`¿Borrar el análisis de ${a.titulo || "esta propuesta"}?\n\nSe va con sus decisiones.`)) return;
            await borrarAnalisis(a); cargar();
          }}
            style={{ background: "none", border: "none", color: colors.border, cursor: "pointer", display: "flex" }}>
            <Trash2 size={13} />
          </button>
        </div>
        );
      })}

      {!lista.length && !leyendo && (
        <div style={{ fontSize: 11.5, color: colors.muted, lineHeight: 1.5 }}>
          Todavía no se comparó ninguna propuesta contra este contrato.
        </div>
      )}
    </div>
  );
}
