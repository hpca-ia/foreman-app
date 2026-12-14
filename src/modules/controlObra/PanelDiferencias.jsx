import { useState, useEffect, useCallback, useMemo, useRef, Fragment } from "react";
import { FileText, Check, Trash2, Download } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import { fmt } from "./calculos";
import { leerConNova } from "./cotizacionesOrden";
import { compararContraPresupuesto } from "./compararProforma";
import { loQueNoEstaPresupuestado, comoSeDice } from "./extraParaCobrar";
import { crearOrden, agregarLinea } from "./ordenesDeCambio";
import { pdfDiferencias } from "./pdfDiferencias";
import {
  analisisDe, lineasDe, guardarAnalisis, decidir, cerrarAnalisis, borrarAnalisis,
  enlacesDeAnalisis, DECISIONES, decisionesPara, comoSeLlama, comoVa, marcarRevisada, anotar, reEmparejar,
  queNoSePaga,
  recalcularContra, ponerPrecio, marcarEnOrden,
  fueraDelEmparejamiento, sacarDelRubro, lineasDeVarios, decidirVarias, vaALaOrden,
} from "./analisisDeDiferencias";
import { reemplazoDe, reemplazosPendientes } from "./reemplazoEnLaOrden.js";
// Lo aprobado hoy de cada rubro, y las cuatro cosas que se pueden hacer con un renglón.
import { contratoVigente, yaSalio, paraMedirBeneficios, precioFirmado, porQueEsaCantidad } from "./rubrosVigentes.js";
import { laProximaOrden, segunLaOpcion, decisionDe, cambioDesdeQueSeLeyo } from "./opcionesDeLaOrden.js";
import ContratoContraCotizacion from "./ContratoContraCotizacion";
import AsiQuedaLaOrden from "./AsiQuedaLaOrden";
import { sincronizarEficiencias, eficienciaContraVarios, loQuePagamosNosotros, deDondeSaleLoNuestro, cargarCostosDeRubros } from "./beneficios";
// Un renglón del papel puede ir contra varios rubros: el total contra la suma.
import { rubrosDe, paraGuardar, grupoDe, comoSeLlaman } from "./variosRubros.js";
import { globalMultiplicado, unidadesDistintas, precioNoSeParece, mismoRubroQueOtro } from "./desconfiarDeNova.js";
import { comoQuedo, DICHO } from "../lectura/aritmetica.js";
// NOVA redacta la orden —justificación, soportes, una especificación por
// partida— con los hechos ya decididos. Los números los pone el código.
import { insumosDeOrden, redactarOrden } from "./redactarOrden.js";
import { textoDeNova, pedidorDeDiferencias, quienLeyo } from "../../lib/modelos";
import { candidatosPara } from "./emparejarRubros.js";
import { compararCotizaciones, comoSeDice as comoSeDiceLaComparacion } from "./compararCotizaciones.js";
import { baseSinIva } from "./contratoDeLaObra";
import { costosDelAnalisis, beneficioDeLoContratado, loYaAprobado } from "./costoDelRubro.js";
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

const COLOR_DECISION = {
  pendiente: colors.muted, cobrar: colors.brand, reemplaza: colors.brand, incluido: colors.inkSoft, nuestro: colors.danger,
  no_se_paga: colors.warning, eficiencia: colors.success,
};

// LAS TRES COSAS QUE PUEDE ENCONTRAR, Y QUE SE RESUELVEN DISTINTO. Juntas en
// una lista plana no se pueden decidir: cincuenta y una tarjetas iguales.
const GRUPOS = [
  ["nuevo", "NO ESTÁ EN EL CONTRATO",
    "Trabajo que el presupuesto no cubre. Si se cobra, hay que ponerle precio: costo más el margen."],
  ["mas_cantidad", "MÁS CANTIDAD QUE LA CONTRATADA",
    "El rubro ya existe y su precio está acordado: se cobra solo la diferencia, al precio que el cliente firmó."],
  ["menos_cantidad", "MENOS CANTIDAD QUE LA CONTRATADA",
    "Trabajo contratado que no se hizo. No es un ahorro nuestro: se le devuelve al cliente, como reducción."],
  // SUBIR Y BAJAR DE PRECIO NO SE RESUELVEN EN EL MISMO LADO, y mezclados en
  // un solo grupo el ahorro se lee como un problema y se descarta junto con el
  // resto. Los sobreprecios los busca todo el mundo; las eficiencias no las
  // registra nadie, y son las que dicen si la obra compra bien.
  ["subio_precio", "ALERTA: EL MISMO RUBRO, MÁS CARO DE LO QUE VALE PARA LA OBRA",
    "Cambió el costo, no la cantidad. Dos caminos: que se mantenga el rubro del contrato y lo paguemos nosotros, o "
    + "que lo reemplace en la orden de cambio y salga el rubro contra el que se comparó. Y lo que no se le reconozca al "
    + "proveedor, «No se paga», con su porqué."],
  ["bajo_precio", "EL MISMO RUBRO, MÁS BARATO: ES BENEFICIO",
    "Lo cotizan por debajo de lo que vale para la obra. Al cliente no se le cobra ni se le devuelve nada "
    + "—paga el precio que firmó—: esta plata queda a favor del proyecto y se registra en Beneficios."],
];


// CANTIDAD × UNITARIO = TOTAL, QUE ES COMO SE LEE UN RENGLÓN DE OBRA.
//
// El panel mostraba solo el total de cada diferencia, y con un total no se
// puede discutir nada: $660 puede ser un precio malo con la cantidad bien o un
// precio bien con la cantidad inflada, y son dos reclamos distintos —uno es con
// el proveedor y el otro con quien midió—. Los tres números juntos contestan
// cuál de las dos cosas pasó, y la columna alineada deja comparar las filas de
// un vistazo en vez de dividir de cabeza.
//
// Y CADA FILA DICE EN QUÉ BASE ESTÁ. El unitario del contrato es un PRECIO al
// cliente y el de la propuesta es un COSTO nuestro: puestos en la misma columna
// sin decirlo, la diferencia entre los dos parece un hallazgo cuando es el
// margen. Esa confusión ya costó una vez.
function Cuenta({ que, cantidad, unidad, unitario, total, color, base, fuerte }) {
  const col = { fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", textAlign: "right" };
  return (
    <div style={{ display: "flex", gap: 6, alignItems: "baseline", fontSize: 11,
      color: color || colors.inkSoft, lineHeight: 1.7 }}>
      <span style={{ width: 86, fontSize: 9.5, letterSpacing: 0.3, color: colors.muted,
        textTransform: "uppercase", flexShrink: 0 }}>{que}</span>
      <span style={{ ...col, width: 82 }}>
        {cantidad != null ? `${fmt(cantidad)} ${unidad || ""}`.trim() : "—"}
      </span>
      <span style={{ ...col, width: 88, color: colors.muted }}>
        {unitario != null ? `× $${fmt(unitario)}` : ""}
      </span>
      <span style={{ ...col, width: 96, fontWeight: fuerte ? 700 : 400, color: color || colors.ink }}>
        {total != null ? `$${fmt(total)}` : ""}
      </span>
      {base && <span style={{ fontSize: 9.5, color: colors.muted }}>{base}</span>}
    </div>
  );
}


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
// El unitario del rubro SIN IVA, que es la base en la que cotiza el proveedor:
// el del control lleva el impuesto adentro y compararlos de frente se lleva
// quince puntos.
const unitario = r => (Number(r.cantidad) ? baseSinIva(r) / Number(r.cantidad) : 0);

export default function PanelDiferencias({ obra, rubros = [], currentUser, onCambio, modalidad = null, apruebaCompras = false, quitas = null }) {
  const [lista, setLista] = useState([]);
  const [enlaces, setEnlaces] = useState({});
  const [avance, setAvance] = useState({});
  const [abierto, setAbierto] = useState(null);     // el análisis abierto
  const [lineas, setLineas] = useState([]);
  const [leyendo, setLeyendo] = useState("");
  // Las cotizaciones de los pedidos de compra de la obra, cuando se pide verlas.
  const [deCompras, setDeCompras] = useState(null);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [pct, setPct] = useState("20");
  // Qué se está mirando: todas, las que nadie abrió, las sin decidir, las anotadas.
  const [filtro, setFiltro] = useState("todas");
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
  // El renglón que ya salió en una orden se lee contra lo que había antes de ella.
  const antesDeCadaOrden = new Map();
  const contratoDe = l => {
    if (!l.orden_cambio_id) return todos;
    if (!antesDeCadaOrden.has(l.orden_cambio_id)) {
      antesDeCadaOrden.set(l.orden_cambio_id, contratoVigente(delContrato, quitas, { antesDe: l.orden_cambio_id }));
    }
    return antesDeCadaOrden.get(l.orden_cambio_id);
  };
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
    setAbierto(a); setAviso(""); setError("");
    // Dos o tres cotizaciones lado a lado: no tiene diferencias contra el contrato, ni eficiencias.
    if (a.modo === "proformas") { setLineas([]); return; }
    const r = await lineasDe(a.id);
    if (r.error) { setError(r.error); return; }
    setLineas(r.lineas);
    // Cuántos de los que calzaron no tienen costo contra el cual juzgar su
    // precio: se vuelve a calcular contra los rubros de hoy, que pueden haber
    // cambiado desde que se leyó la propuesta.
    // El descuento ofrecido y lo ya decidido se sincronizan al abrir: si solo
    // se escribieran al cambiar una decisión, un análisis que se lee y se
    // cierra dejaría su descuento sin llegar nunca a Beneficios.
    pasarLasEficiencias(r.lineas || [], a);
    // (Una diferencia contra varios rubros no le da su costo a ninguno: no cuenta acá.)
    const rs = (r.lineas || []).filter(l => rubrosDe(l).length <= 1 && l.decision !== "reemplaza").map(l => l.obra_rubro_id).filter(Boolean);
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

  async function traerDeCompras(c) {
    setLeyendo("trayendo el archivo del pedido"); setError(""); setAviso("");
    const r = await bajarCotizacion(c);
    if (r.error) { setLeyendo(""); setError(r.error); return; }
    setDeCompras(null);
    // Para comparar cotizaciones, de qué pedido vino: al mandar lo elegido, esa orden se usa.
    await leerArchivo(r.file, modo, { adjunto_id: c.id, solicitud_id: c.pedidoId }, c.proveedor);
  }

  async function leerArchivo(file, comoModo = modo, origen = {}, nombreDeCompras = "") {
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
      setRevisando({ ...r, file, quienLeyo: quienLeyo(pedirPaso.estado), items: r.items.map(x => ({ ...x, visto: false })) });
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
      const g = await guardarAnalisis({
        obraId: obra.id, titulo: file.name, proveedor: r.proveedor || "",
        archivo: r.archivo || file, items: elegidos.map(({ opcion, ...x }) => x), iva: r.iva, descuento: r.descuento, fecha: r.fecha,
        totales: r.totales,
        lineas: [...h.todo, ...h.menos].map(x => ({
          descripcion: x.descripcion, unidad: x.unidad, cantidad: x.cantidad,
          monto: x.costo, obra_rubro_id: x.rubro_id || null, rubros: x.rubros || null, hallazgo: x.hallazgo,
          textoPapel: x.textoPapel, unidadPapel: x.unidadPapel, cantidadPapel: x.cantidadPapel,
          montoPapel: x.montoPapel, decision: decisionDe(x.opcion, x.hallazgo),
        })),
        quien: currentUser,
      });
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
      setAviso((hayAlgo
        ? `${comoSeDice(h)}. Quedó guardado: podés salir y volver.`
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
      if (l.decision === "reemplaza") return false;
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
   * Esta diferencia se compara contra otro rubro del contrato. Con
   * `reemplazarlo`, además queda decidido que ese rubro sale y esto entra.
   */
  async function usarRubro(linea, rubro, { reemplazarlo = false } = {}) {
    // Y SE REHACE LA CUENTA CONTRA EL RUBRO NUEVO. Mismo rubro a otro precio es
    // una diferencia de precio —y si bajó, un beneficio—; otra cantidad vuelve
    // a ser una diferencia de cantidad, que es lo que va a la orden de cambio.
    const re = recalcularContra(linea, rubro, (rubro && precioFirmado(rubro)) || 0)
      // Un reemplazo es una diferencia aunque cueste y traiga lo mismo.
      || (reemplazarlo ? { hallazgo: "bajo_precio", cantidad: Number(linea.cantidad_papel ?? linea.cantidad) || 1, monto: 0 } : null);
    // Señalarle un rubro la deja contra ese solo, aunque viniera contra varios.
    const campos = re
      ? { obra_rubro_id: rubro?.id || null, rubros: null, hallazgo: re.hallazgo, cantidad: re.cantidad, monto: re.monto }
      : { obra_rubro_id: rubro?.id || null, rubros: null };
    // Si lo que se había decidido no existe para lo que el renglón es ahora
    // —cobrar un precio que bajó—, se vuelve a tomar.
    const otra = reemplazarlo ? "reemplaza"
      : re && linea.decision !== "pendiente" && !decisionesPara(re.hallazgo).includes(linea.decision) ? "pendiente" : null;
    if (otra) Object.assign(campos, { decision: otra, ...(otra === "pendiente" ? {} : { decidido_nombre: currentUser?.name || null }) });
    const frescas = lineas.map(x => (x.id === linea.id ? { ...x, ...campos } : x));
    setLineas(frescas);
    setEligiendo(null);
    let err = await reEmparejar(linea.id, rubro?.id || null, re);
    if (!err && otra) err = await decidir(linea.id, otra, undefined, currentUser);
    if (err) { setError(err); return; }
    if (!re && rubro) {
      setAviso(`Contra el rubro ${rubro.numero ?? ""} ese renglón calza: misma cantidad y mismo precio. `
        + "No es una diferencia.");
    }
    await pasarLasEficiencias(frescas);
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
    setEligiendo(null);
    setAviso(`«${como.descripcion.slice(0, 60)}» salió del emparejamiento`
      + (rubro ? ` con el rubro ${rubro.numero ?? ""} ${String(rubro.descripcion || "").slice(0, 40)}`.trimEnd() : "")
      + `: ahora es trabajo que no está en el contrato, por $${fmt(como.monto)}, y va sola a la orden de cambio. `
      + "Si no hay que cobrarla, cambiale la decisión ahí mismo.");
    // Lo que ese rubro había dejado en Beneficios por este renglón ya no va.
    await pasarLasEficiencias(frescas);
  }

  /** Ya la miré, aunque todavía no la decida. */
  async function revisar(l) {
    const revisada = !l.revisado_at;
    setLineas(xs => xs.map(x => (x.id === l.id
      ? { ...x, revisado_at: revisada ? new Date().toISOString() : null,
        revisado_nombre: revisada ? (currentUser?.name || null) : null }
      : x)));
    const err = await marcarRevisada(l.id, revisada, currentUser);
    if (err) setError(err);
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
        && x.decision !== "reemplaza").map(x => {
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
          + "Si alguna ya estaba contratada, se la estarías cobrando dos veces. "
          + "Abajo de cada una están los candidatos a un clic.\n\n"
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
      setError(`No se armó la orden: «${String(sinArmar[0].texto_papel || sinArmar[0].descripcion).slice(0, 60)}» iba a reemplazar a `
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
    const insumos = insumosDeOrden({ analisis: abierto, lineas: van, rubros: todos, obra, pct: Number(pct) || 0 });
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
      titulo: `Diferencias contra el presupuesto${abierto.proveedor ? ` · ${abierto.proveedor}` : ""}`,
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
  const otraOpcion = activa => ({ border: `1px solid ${activa ? colors.brand : colors.border}`, background: "#fff",
    color: activa ? colors.brand : colors.muted, borderRadius: 20, padding: "3px 10px", fontSize: 11, cursor: ocupado ? "wait" : "pointer",
    fontFamily: colors.font, fontWeight: activa ? 700 : 400 });

  // ── LOS EMPAREJAMIENTOS, ANTES DE COMPARAR NADA ──────────────────────────
  //
  // Lo que NOVA leyó del papel, renglón por renglón, con el rubro que propone
  // al lado. Se acepta o se cambia, y recién entonces se compara: de esta
  // decisión cuelga todo lo demás, y es la única que la máquina no puede
  // garantizar sola.
  if (revisando) {
    const items = revisando.items || [];
    const conRubro = items.filter(x => x.rubro_id).length;
    const sinVer = items.filter(x => x.rubro_id && !x.visto).length;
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
            Qué está emparejando NOVA{revisando.proveedor ? ` · ${revisando.proveedor}` : ""}
          </div>
          {/* QUIÉN LEYÓ: Fable, o el de antes si Fable no pudo. Sin esto, que
              el modelo nuevo no esté trabajando no se notaría nunca. */}
          {revisando.quienLeyo && (
            <div className="quien-leyo" style={{ fontSize: 11, color: /no pudo/.test(revisando.quienLeyo) ? colors.warning : colors.muted, marginBottom: 2 }}>
              {revisando.quienLeyo}
            </div>
          )}
          <div style={{ fontSize: 11.5, color: colors.muted, marginBottom: 10, lineHeight: 1.5, maxWidth: 760 }}>
            {items.length} renglones leídos del papel ·{" "}
            {items.filter(x => x.porTexto).length > 0 && (
              <><strong>{items.filter(x => x.porTexto).length}</strong> calzaron por texto exacto —esos no
              pueden estar mal—, </>
            )}
            {items.filter(x => x.porParecido).length > 0 && (
              <><strong>{items.filter(x => x.porParecido).length}</strong> se parecen mucho y conviene
              mirarlos, y </>
            )}
            <strong>{items.filter(x => x.rubro_id && !x.porTexto && !x.porParecido).length}</strong>{" "}
            {items.filter(x => x.rubro_id && !x.porTexto && !x.porParecido).length === 1
              ? "lo propuso" : "los propuso"} NOVA entre los cinco rubros más parecidos.
            {" "}<strong>Nada se compara hasta que mires esto.</strong> De qué rubro es cada renglón es la
            decisión de la que cuelga todo lo demás, y un emparejamiento equivocado produce números con la
            misma cara que los buenos. Lo que quede sin rubro se trata como trabajo nuevo, que es lo correcto
            cuando el contrato no lo cubre.
          </div>
          <div className="que-se-hace-con-cada-uno" style={{ fontSize: 11.5, color: colors.inkSoft, marginBottom: 10, lineHeight: 1.5, maxWidth: 760 }}>
            En cada renglón elegí <strong>qué se hace</strong>: al lado dice lo que le cambia al cliente, sin IVA. Lo que
            elijas queda decidido; lo que no, queda por decidir. Lo que no tiene precio en el contrato va a costo +{" "}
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
            <Button variant="primary" size="sm" disabled={!!leyendo}
              onClick={() => comparar({ ...revisando, items: items.map(({ visto, ...x }) => x) })}>
              <Check size={13} /> {leyendo ? "Comparando…" : "Aceptar y comparar con el contrato"}
            </Button>
            {sinVer > 0 && (
              <span style={{ fontSize: 11, color: colors.warning }}>
                {sinVer} {sinVer === 1 ? "emparejamiento sin mirar" : "emparejamientos sin mirar"}
              </span>
            )}
          </div>
          {/* SI NO SE PUDO COMPARAR O GUARDAR, SE DICE ACÁ. Esta pantalla no
              mostraba el error: «Aceptar y comparar» fallaba y no pasaba nada. */}
          {error && <div className="no-se-pudo-comparar" role="alert" style={{ fontSize: 12, color: colors.danger, marginBottom: 8 }}>{error}</div>}

          {items.map((x, i) => {
            const r = vivos.find(v => Number(v.id) === Number(x.rubro_id));
            // CONTRA VARIOS RUBROS (Hernán, 18/11/2026: «solo me permite
            // escoger uno y a veces la compra de material afecta a más de un
            // rubro»). El renglón se mide entero contra lo que suman: ahí no
            // hay unidad ni precio unitario de un rubro contra los que dudar.
            const grupo = rubrosDe(x).length > 1 ? grupoDe(rubrosDe(x), vivos) : null;
            const sonVarios = !!grupo && grupo.rubros.length > 1;
            const raro = r && !sonVarios && x.opcion !== "reemplaza" && x.opcion !== "nuevo" && (unidadesDistintas(x, r) || globalMultiplicado(x, r)
              || !!precioNoSeParece(x, r) || !!mismoRubroQueOtro(x, items));
            const contraLaSuma = sonVarios ? Math.round((Number(x.monto) - grupo.presupuestado) * 100) / 100 : 0;
            return (
              <div key={i} className="renglon-del-papel" style={{ ...caja, marginBottom: 6, padding: "8px 10px",
                borderLeft: `3px solid ${raro ? colors.danger : x.visto ? colors.success
                  : r ? colors.border : colors.neutralSoft}` }}>
                <div style={{ display: "flex", gap: 8, alignItems: "flex-start", flexWrap: "wrap" }}>
                  <div style={{ flex: 1, minWidth: 240 }}>
                    <div style={{ fontSize: 12, color: colors.ink, lineHeight: 1.4 }}>{x.descripcion}</div>
                    {/* EL RUBRO PROPUESTO, CON SUS PROPIOS NÚMEROS: es contra
                        esto que se va a comparar, y la unidad sola ya dice si
                        están hablando de lo mismo. */}
                    {r ? (
                      <div style={{ fontSize: 11, color: raro ? colors.danger : colors.inkSoft, marginTop: 3,
                        lineHeight: 1.45 }}>
                        <span style={{ color: x.porTexto ? colors.success
                          : x.porParecido ? colors.warning : colors.muted }}>
                          {x.porTexto ? "mismo texto que el rubro "
                            : x.porParecido ? "se parece al rubro " : "contra el rubro "}
                        </span>
                        <strong>{r.numero ?? ""} {String(r.descripcion || "").slice(0, 70)}</strong>
                        {/* LOS OTROS RUBROS DEL RENGLÓN, cada uno con su × para sacarlo. */}
                        {sonVarios && grupo.rubros.slice(1).map(otro => (
                          <div key={otro.id} className="otro-rubro-del-renglon">
                            <span style={{ color: colors.muted }}>y el rubro </span>
                            <strong>{otro.numero ?? ""} {String(otro.descripcion || "").slice(0, 70)}</strong>{" "}
                            <button title="Sacar este rubro del renglón" aria-label={`Sacar el rubro ${otro.numero ?? ""}`}
                              onClick={() => cambiar(i, paraGuardar(rubrosDe(x).filter(k => k !== Number(otro.id)), "rubro_id"))}
                              style={{ background: "none", border: "none", cursor: "pointer", color: colors.danger, fontFamily: colors.font,
                                fontSize: 11, padding: "0 3px", textDecoration: "underline" }}>sacar</button>
                          </div>
                        ))}
                        {/* Contra varios: el total del papel contra lo que suman. */}
                        {sonVarios && (
                          <div className="contra-la-suma" style={{ fontWeight: 600, color: colors.ink, marginTop: 1 }}>
                            Los {grupo.rubros.length} rubros suman ${fmt(grupo.presupuestado)} sin IVA · el papel ${fmt(x.monto)} →{" "}
                            {Math.abs(contraLaSuma) <= 0.01 ? "lo mismo: no sale ninguna diferencia"
                              : contraLaSuma > 0 ? `cuesta $${fmt(contraLaSuma)} más que lo que suman`
                                : `cuesta $${fmt(-contraLaSuma)} menos que lo que suman: queda a favor`}
                            <span style={{ fontWeight: 400, color: colors.muted }}> · se compara el total, no la cantidad</span>
                          </div>
                        )}
                        {raro && <div style={{ fontWeight: 700 }}>
                          {unidadesDistintas(x, r)
                            ? `El papel lo cobra por ${x.unidad} y el rubro está contratado por ${r.unidad}.`
                            : globalMultiplicado(x, r)
                              ? `El rubro es un global de ${fmt(r.cantidad)} ${r.unidad || ""} y el renglón trae ${fmt(x.cantidad)}.`
                              : precioNoSeParece(x, r) || mismoRubroQueOtro(x, items)}
                        </div>}
                      </div>
                    ) : (
                      <div style={{ fontSize: 11, color: colors.muted, marginTop: 3 }}>
                        sin rubro · va a entrar como trabajo nuevo
                      </div>
                    )}
                    {/* LOS DOS LADOS EN COLUMNAS Y LO QUE SE PUEDE HACER. Emparejar
                        no es solo decir "es ese rubro": es decidir qué va a la
                        orden, y eso tiene que verse acá, no tres pantallas después. */}
                    <ContratoContraCotizacion papel={x} rubros={sonVarios ? grupo.rubros : r ? [r] : []} pct={Number(pct) || 0}
                      onElegir={opcion => {
                        // «Reemplaza a un rubro» sin rubro todavía: se señala en el presupuesto.
                        if (opcion === "reemplaza" && !r) {
                          setVerPresupuesto(true);
                          setEligiendo({ indice: i, descripcion: x.descripcion, reemplaza: true, cerrarDespues: !verPresupuesto,
                            texto: `Elegí el rubro que sale del contrato: en su lugar entra «${String(x.descripcion || "").slice(0, 40)}»` });
                          return;
                        }
                        cambiar(i, { opcion, ...(opcion && r ? { visto: true } : {}) });
                      }} />
                  </div>
                  <div style={{ display: "flex", gap: 5, flexWrap: "wrap", alignItems: "center" }}>
                    {r && (
                      <button onClick={() => cambiar(i, { visto: !x.visto })}
                        style={{ border: `1px solid ${x.visto ? colors.success : colors.border}`,
                          background: x.visto ? colors.success : "#fff", color: x.visto ? "#fff" : colors.muted,
                          borderRadius: 20, padding: "3px 11px", fontSize: 11, cursor: "pointer",
                          fontFamily: colors.font, fontWeight: x.visto ? 700 : 400 }}>
                        {x.visto ? "✓ aceptado" : "aceptar"}
                      </button>
                    )}
                    {r && (
                      <button onClick={() => { cambiar(i, { rubro_id: null, rubros: null, visto: false }); cambiar(i, { opcion: null }); }}
                        style={{ background: "none", border: "none", cursor: "pointer", fontFamily: colors.font,
                          fontSize: 11, color: colors.danger, textDecoration: "underline" }}>
                        quitar
                      </button>
                    )}
                    <button onClick={() => { setVerPresupuesto(true); setEligiendo({ indice: i, descripcion: x.descripcion }); }}
                      style={{ background: "none", border: "none", cursor: "pointer", fontFamily: colors.font,
                        fontSize: 11, color: eligiendo?.indice === i && !eligiendo?.sumar ? colors.brand : colors.muted,
                        fontWeight: eligiendo?.indice === i && !eligiendo?.sumar ? 700 : 400, textDecoration: "underline" }}>
                      {eligiendo?.indice === i && !eligiendo?.sumar ? "elegí el rubro →" : r ? "otro rubro" : "buscarle rubro"}
                    </button>
                    {/* SUMARLE OTRO RUBRO: la compra sirve a más de uno. */}
                    {r && (
                      <button className="sumar-otro-rubro"
                        onClick={() => { setVerPresupuesto(true); setEligiendo({ indice: i, descripcion: x.descripcion, sumar: true,
                          texto: `Elegí el rubro que se suma a «${String(x.descripcion || "").slice(0, 40)}»: se compara el total contra lo que sumen` }); }}
                        style={{ background: "none", border: "none", cursor: "pointer", fontFamily: colors.font,
                          fontSize: 11, color: eligiendo?.indice === i && eligiendo?.sumar ? colors.brand : colors.muted,
                          fontWeight: eligiendo?.indice === i && eligiendo?.sumar ? 700 : 400, textDecoration: "underline" }}>
                        {eligiendo?.indice === i && eligiendo?.sumar ? "elegí el que se suma →" : "+ sumar otro rubro"}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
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
                ? { ...paraGuardar([...rubrosDe(suyo), rb.id], "rubro_id"), visto: true }
                : { rubro_id: rb.id, rubros: null, visto: true });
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

  // ── UN ANÁLISIS ABIERTO ───────────────────────────────────────────────────
  if (abierto) {
    const porDecidir = lineas.filter(l => l.decision === "pendiente").length;
    const aCobrar = lineas.filter(vaALaOrden);
    const reemplazos = reemplazosPendientes(lineas, todos, { pct: Number(pct) || 0 });
    const proxima = laProximaOrden(lineas, { rubros: todos, pct });
    const va = comoVa(lineas);
    // POR DÓNDE VOY. Cincuenta renglones no se miran de una sentada, y lo que
    // hace falta al volver es saber dónde se quedó uno, no cuántos faltan.
    const pasa = l => (filtro === "todas" ? true
      : filtro === "sinMirar" ? !l.revisado_at && l.decision === "pendiente"
      : filtro === "pendientes" ? l.decision === "pendiente"
      : filtro === "anotadas" ? !!String(l.nota || "").trim()
      : filtro === "noSePagan" ? l.decision === "no_se_paga"
      : true);
    const FILTROS = [
      ["todas", `Todas · ${lineas.length}`],
      ["sinMirar", `Sin mirar · ${va.sinMirar}`],
      ["pendientes", `Sin decidir · ${va.sinDecidir}`],
      ["anotadas", `Con nota · ${va.anotadas}`],
      // Solo cuando hay alguna: un filtro que siempre da cero es ruido.
      ...(va.noSePagan > 0 ? [["noSePagan", `No se pagan · ${va.noSePagan}`]] : []),
    ];
    return (
      <div ref={cajaRef} style={{ fontFamily: colors.font, display: "flex", gap: 12,
        alignItems: verPresupuesto ? "stretch" : "flex-start",
        ...(verPresupuesto && alto ? { height: alto, overflow: "hidden" } : {}) }}>
      <div style={{ flex: 1, minWidth: 0, ...(verPresupuesto
        ? { overflowY: "auto", paddingRight: 4 } : {}) }}>
        <button onClick={() => { setAbierto(null); cargar(); }}
          style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font,
            fontSize: 12, color: colors.brand, marginBottom: 8 }}>
          ← Diferencias
        </button>
        <div style={{ fontSize: 13, fontWeight: 700, color: colors.ink }}>
          {abierto.titulo || "Propuesta"}{abierto.proveedor ? ` · ${abierto.proveedor}` : ""}
        </div>
        <div style={{ fontSize: 11.5, color: colors.muted, marginBottom: 10 }}>
          {lineas.length} {lineas.length === 1 ? "diferencia" : "diferencias"} · {va.revisadas} revisadas
          {va.miradasSinDecidir > 0 && <> · {va.miradasSinDecidir} miradas y dejadas pendientes</>}
          {porDecidir > 0 && <> · {porDecidir} sin decidir</>}
          {va.noSePagan > 0 && (
            <> · <strong style={{ color: colors.warning }}>
              {va.noSePagan} no se {va.noSePagan === 1 ? "paga" : "pagan"}, ${fmt(va.montoNoSePaga)}</strong></>
          )}
          {Number(abierto.descuento) > 0 && (
            <> · <strong style={{ color: colors.success }}>
              ${fmt(abierto.descuento)} de descuento ofrecido</strong>, hay que pedirlo al facturar</>
          )}
          {enlaces[abierto.id] && <> · <a href={enlaces[abierto.id]} target="_blank" rel="noreferrer"
            style={{ color: colors.brand }}>ver el papel</a></>}
          {abierto.estado === "resuelto" && <> · <strong style={{ color: colors.success }}>ya se armó su orden</strong></>}
        </div>

        {/* EL PAPEL. Cincuenta y un renglones no se deciden en una pantalla:
            se imprimen, se miran en el escritorio con el presupuesto al lado,
            se marcan a mano y se discuten en una reunión — o se le mandan al
            residente para que diga cuáles ya estaban incluidas. */}
        <div style={{ display: "flex", gap: 7, marginBottom: 10, flexWrap: "wrap" }}>
          {/* EL PRESUPUESTO, A MANO MIENTRAS SE DECIDE. La pregunta de cada
              renglón es "¿esto no estará cubierto por otro rubro?", y hasta
              ahora contestarla era cambiar de pestaña con la decisión a medio
              tomar. Nadie lo hace cincuenta veces: se decide sin mirar. */}
          {!verPresupuesto && (
            <Button variant="outline" size="sm" onClick={() => setVerPresupuesto(true)}>
              Ver el presupuesto al lado
            </Button>
          )}
          <Button variant="outline" size="sm" disabled={ocupado || !lineas.length}
            onClick={async () => {
              setOcupado(true); setError("");
              try {
                await pdfDiferencias({ analisis: abierto, lineas, rubros: todos, obra, proyecto: obra?.nombre }, "bajar");
              } catch (e) { setError("No se pudo armar el PDF: " + e.message); }
              setOcupado(false);
            }}>
            <Download size={13} /> Bajar el análisis en PDF
          </Button>
        </div>

        {error && <div style={{ fontSize: 12, color: colors.danger, marginBottom: 8 }}>{error}</div>}
        {aviso && <div style={{ fontSize: 12, color: colors.success, marginBottom: 8, lineHeight: 1.5 }}>{aviso}</div>}

        {/* ── AGRUPADAS POR LO QUE SON ─────────────────────────────────
            Cincuenta y un tarjetas iguales en una lista no se pueden decidir:
            son tres hallazgos distintos y cada uno se resuelve distinto. Lo que
            no está en el contrato hay que ponerle precio; lo que trae más
            cantidad ya tiene precio acordado y se cobra la diferencia; lo que
            trae menos es trabajo que no se hizo y se devuelve.

            Y CONTRA QUÉ SE COMPARÓ, a la vista: sin ver la cantidad contratada
            y su precio no se puede decidir nada, y mirarlo en otra pestaña con
            cincuenta renglones abiertos no lo hace nadie. */}
        {/* LA BARRA DE LO REVISADO. Es la respuesta a "¿dónde me quedé?", que
            es la pregunta con la que uno vuelve a un análisis de cincuenta
            renglones al día siguiente. */}
        {lineas.length > 0 && (
          <div style={{ marginBottom: 10 }}>
            <div style={{ height: 5, background: colors.neutralSoft, borderRadius: 3, overflow: "hidden" }}>
              <div style={{ width: `${Math.round((va.revisadas / lineas.length) * 100)}%`, height: "100%",
                background: va.revisadas === lineas.length ? colors.success : colors.brand }} />
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 7 }}>
              {FILTROS.map(([k, texto]) => (
                <button key={k} onClick={() => setFiltro(k)}
                  style={{ border: `1px solid ${filtro === k ? colors.brand : colors.border}`,
                    background: filtro === k ? colors.brand : "#fff",
                    color: filtro === k ? "#fff" : colors.muted,
                    borderRadius: 20, padding: "3px 11px", fontSize: 11, cursor: "pointer",
                    fontFamily: colors.font, fontWeight: filtro === k ? 700 : 400 }}>
                  {texto}
                </button>
              ))}
              {va.sinMirar > 0 && filtro !== "sinMirar" && (
                <span style={{ fontSize: 10.5, color: colors.muted, alignSelf: "center" }}>
                  Tildá cada renglón a medida que lo mirás: lo revisado no se pierde al salir.
                </span>
              )}
            </div>
          </div>
        )}

        {GRUPOS.map(([clave, titulo, pista]) => {
          // EL TOTAL DEL GRUPO ES EL DEL GRUPO, no el de lo que se está
          // mirando: un filtro que además cambia los montos deja de ser un
          // filtro y pasa a ser otra cuenta.
          const delGrupo = lineas.filter(l => l.hallazgo === clave);
          if (!delGrupo.length) return null;
          const suyas = delGrupo.filter(pasa);
          const suma = delGrupo.reduce((t, l) => t + (Number(l.monto) || 0), 0);
          const sinDecidir = suyas.filter(l => l.decision === "pendiente");
          return (
            <div key={clave} style={{ marginBottom: 14 }}>
              <div style={{ display: "flex", gap: 9, alignItems: "baseline", flexWrap: "wrap", marginBottom: 2 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: colors.ink, letterSpacing: 0.3 }}>
                  {titulo} · {delGrupo.length} · ${fmt(suma)}
                  {suyas.length !== delGrupo.length && (
                    <span style={{ fontWeight: 400, color: colors.muted }}>
                      {" "}· se muestran {suyas.length}
                    </span>
                  )}
                </div>
                {/* CINCUENTA DECISIONES DE A UNA NO LAS TOMA NADIE. Casi
                    siempre el grupo entero va para el mismo lado, y lo que se
                    revisa son las tres excepciones. */}
                {sinDecidir.length > 1 && clave !== "subio_precio" && (
                  <button onClick={() => marcarTodas(sinDecidir, clave === "bajo_precio" ? "eficiencia" : "cobrar")}
                    disabled={ocupado}
                    style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font,
                      fontSize: 11, color: colors.brand, textDecoration: "underline" }}>
                    {clave === "bajo_precio" ? "son eficiencia" : clave === "menos_cantidad" ? "se descuentan" : "se cobran"}{" "}
                    {sinDecidir.length === delGrupo.length ? "todas" : `las ${sinDecidir.length} sin decidir`}
                  </button>
                )}
              </div>
              {/* La pista genérica sobra donde ya hay una frase con la plata y
                  con quién hay que hablar: dos textos que dicen lo mismo se
                  dejan de leer los dos. */}
              {clave !== "subio_precio" && clave !== "bajo_precio" && (
                <div style={{ fontSize: 10.5, color: colors.muted, marginBottom: 6 }}>{pista}</div>
              )}
              {/* CON QUIÉN ES LA CONVERSACIÓN, Y CUÁNTA PLATA HAY EN JUEGO.
                  Un sobreprecio sin el nombre del proveedor y sin el total no
                  se reclama: se mira, se cierra la pantalla y se paga. */}
              {clave === "subio_precio" && (
                <div style={{ fontSize: 11, color: colors.danger, marginBottom: 6, fontWeight: 600 }}>
                  Hay ${fmt(suma)} en juego y la conversación es con
                  {" "}{abierto.proveedor || "el proveedor"}. Si no baja, hay dos caminos: se mantiene el rubro del
                  contrato y sale de nuestro margen, o lo reemplaza en la orden de cambio y sale el rubro contra el
                  que se comparó.
                </div>
              )}
              {clave === "bajo_precio" && (
                <div style={{ fontSize: 11, color: colors.success, marginBottom: 6, fontWeight: 600 }}>
                  ${fmt(suma)} quedan a favor del proyecto y <strong>ya están en Beneficios</strong> como
                  previsto: sobre la cantidad que el cliente ya tiene contratada, el beneficio existe desde
                  que se sabe el costo. Se confirman cuando llegue la factura. No van en la orden de cambio:
                  al cliente no se le cobra un adicional por haber comprado bien.
                </div>
              )}

              {suyas.map(l => {
                const suContrato = contratoDe(l);
                const rubro = suContrato.find(r => r.id === l.obra_rubro_id);
                // Otra orden movió ese rubro después de leer esta cotización.
                const cambio = cambioDesdeQueSeLeyo(l, rubro);
                // La diferencia que salió de un renglón contra VARIOS rubros:
                // se midió el total del papel contra lo que suman.
                const grupo = rubrosDe(l).length > 1 ? grupoDe(rubrosDe(l), suContrato) : null;
                const deVarios = !!grupo && grupo.rubros.length > 1;
                // Contra varios, alcanza con que uno haya venido de una orden.
                const deOrden = (deVarios ? grupo.rubros : rubro ? [rubro] : []).some(r => r.origen === "orden_cambio");
                // EL CONTRATO SE MUESTRA SIN IVA, porque el costo de la
                // propuesta viene sin IVA. El rubro del control lo tiene
                // adentro —$16,70 son $14,52 más IVA— y puestos los dos
                // unitarios en la misma columna, la distancia entre ellos se
                // lee como margen cuando quince de esos puntos son del fisco.
                const base = rubro ? baseSinIva(rubro) : null;
                const puRubro = rubro ? precioFirmado(rubro) : null;
                // Lo que dejaría esta diferencia si el cliente la aprueba: se
                // cobra al precio del contrato y cuesta lo que dice la
                // propuesta. Es MARGEN —se vendió así el día que se firmó—, no
                // una eficiencia, y todavía es previsto: sin orden aprobada no
                // se cobra nada.
                const puPropuesta = Number(l.cantidad) ? Number(l.monto) / Number(l.cantidad) : null;
                const dejaria = (l.hallazgo === "mas_cantidad" || l.hallazgo === "nuevo")
                  && puRubro != null && puPropuesta != null && puRubro > puPropuesta
                  ? (puRubro - puPropuesta) * Number(l.cantidad) : null;
                const revisada = !!l.revisado_at;
                // LO QUE QUEDÓ GUARDADO MAL TAMBIÉN SE DENUNCIA. El análisis
                // se leyó una vez y vive en la base: si el emparejamiento no
                // se sostiene, no alcanza con haberlo arreglado para las
                // próximas lecturas —hay que decirlo acá, que es donde alguien
                // está por decidir contra ese número.
                // Se mira el texto DEL PAPEL, no el de la tarjeta: la tarjeta
                // usa el nombre del rubro a propósito en las diferencias de
                // precio y de cantidad, así que compararla con el rubro daría
                // siempre que sí.
                // Se miran los NÚMEROS, no las palabras: en una obra cuyo
                // presupuesto se armó con la cotización vieja de este mismo
                // proveedor, el texto idéntico es la firma de un acierto.
                const papel = { unidad: l.unidad_papel, cantidad: l.cantidad_papel, monto: l.monto_papel };
                // Contra varios rubros no se duda de la unidad ni del precio de
                // uno: el papel no cotiza ese rubro, cotiza el grupo.
                const dudaDePrecio = rubro && !deVarios && !!l.texto_papel ? precioNoSeParece(papel, rubro) : null;
                const dudaDeRubro = rubro && !deVarios ? mismoRubroQueOtro(l, suyas) : null;
                // En un reemplazo son dos trabajos distintos a propósito.
                const dudoso = rubro && !deVarios && l.decision !== "reemplaza" && !!l.texto_papel
                  && (unidadesDistintas({ unidad: l.unidad_papel }, rubro)
                    || globalMultiplicado({ cantidad: l.cantidad_papel }, rubro)
                    || !!dudaDePrecio || !!dudaDeRubro);
                return (
                  <div key={l.id} style={{ ...caja, marginBottom: 6, padding: "9px 11px",
                    opacity: revisada && l.decision === "pendiente" ? 0.85 : 1,
                    borderLeft: `3px solid ${COLOR_DECISION[l.decision] || colors.border}` }}>
                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-start" }}>
                      {/* EL CHECK DE "YA LA MIRÉ", lo primero del renglón.
                          Revisar y decidir no son lo mismo: hay renglones que
                          se miran, se entienden y se dejan pendientes a
                          propósito, y hasta ahora se veían igual que los que
                          nadie abrió. Volver al día siguiente obligaba a
                          empezar desde arriba. */}
                      <button onClick={() => revisar(l)} disabled={ocupado}
                        title={revisada
                          ? `Revisada${l.revisado_nombre ? ` por ${l.revisado_nombre}` : ""} · marcar como sin revisar`
                          : "Marcar como ya revisada"}
                        style={{ width: 20, height: 20, flexShrink: 0, marginTop: 1, cursor: "pointer",
                          borderRadius: 5, fontFamily: colors.font, fontSize: 12, lineHeight: 1,
                          border: `1.5px solid ${revisada ? colors.success : colors.border}`,
                          background: revisada ? colors.success : "#fff", color: "#fff" }}>
                        {revisada ? "✓" : ""}
                      </button>
                      <div style={{ flex: 1, minWidth: 220 }}>
                        <div style={{ fontSize: 12.5, color: colors.ink }}>
                          {/* Lo que reemplaza a un rubro no es «4 u de más» de ese rubro. */}
                          {l.decision === "reemplaza" && l.texto_papel ? `${l.texto_papel} — reemplaza ${rubrosDe(l).length > 1 ? "a esos rubros" : "a ese rubro"}` : l.descripcion}
                        </div>
                        {/* EL RUBRO DEL CONTRATO, CON SUS NÚMEROS. Es contra
                            esto que se está comparando, y es lo que contesta si
                            la diferencia es real. */}
                        {/* LO QUE DICE LA COTIZACIÓN, con sus palabras.
                            La descripción de arriba usa el nombre del rubro del
                            contrato —es lo correcto: lo que cambió es su precio
                            y no su nombre— y entonces el papel desaparecía de
                            la pantalla: uno leía un texto, lo iba a buscar a la
                            cotización y no estaba. Con los dos a la vista, un
                            emparejamiento equivocado se ve solo: "1 Mes de
                            alquiler" contra "1 glb de instalación" no necesita
                            que nadie explique que ahí hay algo que no cierra. */}
                        {l.texto_papel && l.texto_papel !== l.descripcion && l.decision !== "reemplaza" && (
                          <div style={{ fontSize: 10.5, color: colors.inkSoft, marginTop: 1, lineHeight: 1.45 }}>
                            <span style={{ color: colors.muted }}>en la cotización: </span>
                            “{l.texto_papel}”
                            {l.cantidad_papel != null && (
                              <span style={{ color: colors.muted }}>
                                {" "}· {fmt(l.cantidad_papel)} {l.unidad_papel || ""}
                              </span>
                            )}
                          </div>
                        )}
                        {deVarios ? (
                          <div className="contra-varios-rubros" style={{ fontSize: 10.5, color: colors.muted, marginTop: 1, marginBottom: 3 }}>
                            contra la suma de {grupo.rubros.length} rubros:{" "}
                            <strong style={{ color: colors.inkSoft }}>{comoSeLlaman(rubrosDe(l), suContrato, { tope: 4, largo: 44 })}</strong>
                          </div>
                        ) : rubro ? (
                          <div style={{ fontSize: 10.5, color: colors.muted, marginTop: 1, marginBottom: 3 }}>
                            contra <strong style={{ color: colors.inkSoft }}>{rubro.numero || ""}{" "}
                            {String(rubro.descripcion || "").slice(0, 50)}</strong>
                            {deOrden && <span style={{ color: colors.warning }}> · vino de una orden de cambio</span>}
                          </div>
                        ) : (
                          <div style={{ fontSize: 10.5, color: colors.muted, marginTop: 1, marginBottom: 3 }}>
                            no hay rubro del contrato que lo cubra
                          </div>
                        )}

                        {/* LOS TRES NÚMEROS DE CADA LADO, uno debajo del otro y
                            en columna: así se ve de dónde sale la diferencia sin
                            dividir nada de cabeza. */}
                        {/* LOS TRES RENGLONES SE LEEN IGUAL: cantidad por
                            unitario igual total, en los tres.
                            Antes el del medio mostraba la cantidad DE MÁS y el
                            monto de la diferencia, así que las dos filas de
                            arriba hablaban del trabajo entero y la de abajo de
                            un pedazo: puestas una debajo de otra parecían
                            comparables y no lo eran. Ahora el contrato y el
                            papel se comparan enteros, y la diferencia tiene su
                            propia fila al pie, que es lo que se decide. */}
                        {deVarios && (
                          <Cuenta que="aprobado" cantidad={null} unitario={null} total={grupo.presupuestado}
                            base={`lo que suman los ${grupo.rubros.length} rubros, sin IVA`} />
                        )}
                        {rubro && !deVarios && (
                          <Cuenta que="aprobado" cantidad={rubro.cantidad} unidad={rubro.unidad}
                            unitario={puRubro} total={base} base="precio al cliente, sin IVA" />
                        )}
                        {rubro?._movido && !deVarios && (
                          <div className="lo-movio-una-orden" style={{ fontSize: 10.5, color: colors.muted, lineHeight: 1.5 }}>{porQueEsaCantidad(rubro, fmt)}</div>
                        )}
                        {rubro && !deVarios && Number(rubro.costo_unitario) > 0 && (
                          <Cuenta que="costo cargado" cantidad={rubro.cantidad} unidad={rubro.unidad}
                            unitario={rubro.costo_unitario}
                            total={Number(rubro.costo_unitario) * Number(rubro.cantidad)} base="nuestro costo" />
                        )}
                        {/* EL PAPEL, ENTERO: su cantidad y su unitario, no un pedazo. */}
                        <Cuenta que="la propuesta"
                          cantidad={l.cantidad_papel ?? l.cantidad} unidad={l.unidad_papel || l.unidad}
                          unitario={Number(l.cantidad_papel ?? l.cantidad)
                            ? Number(l.monto_papel ?? l.monto) / Number(l.cantidad_papel ?? l.cantidad) : null}
                          total={l.monto_papel ?? l.monto}
                          base={l.monto_papel == null ? "" : "lo que cotiza el proveedor"} />
                        {/* Y LA DIFERENCIA, que es lo único que se decide. En un
                            reemplazo no hay «de más»: entra entero y sale el
                            rubro, con su cuenta al lado de la decisión. */}
                        {l.decision !== "reemplaza" && <Cuenta
                          que={l.hallazgo === "menos_cantidad" ? "de menos"
                            : l.hallazgo === "mas_cantidad" ? "de más"
                              : l.hallazgo === "nuevo" ? "no está contratado" : "la diferencia"}
                          cantidad={l.cantidad} unidad={l.unidad}
                          unitario={Number(l.cantidad) ? Number(l.monto) / Number(l.cantidad) : null}
                          total={l.monto} fuerte
                          color={l.hallazgo === "bajo_precio" ? colors.success
                            : l.hallazgo === "subio_precio" ? colors.danger : colors.ink}
                          base={deVarios ? "el total del papel contra lo que suman los rubros"
                            : l.hallazgo === "subio_precio" || l.hallazgo === "bajo_precio"
                            ? "de precio, sobre la cantidad que los dos tienen"
                            : l.hallazgo === "mas_cantidad"
                              ? `a costo · al cliente se le cobra al precio del contrato${puRubro != null
                                ? `: $${fmt(puRubro * Number(l.cantidad))}` : ""}`
                              : l.hallazgo === "menos_cantidad"
                                ? `al precio del contrato${puRubro != null
                                  ? `: $${fmt(puRubro * Number(l.cantidad))}` : ""}`
                                : "a costo: todavía no tiene precio"} />}
                        {/* LO YA APROBADO DEJA BENEFICIO DESDE YA, Y SE DICE
                            ACÁ. El renglón es uno solo y es de cantidad: eso es
                            lo que va a la orden. Pero lo que ya estaba aprobado
                            —la cantidad del contrato si el papel trae más, la
                            que queda si trae menos— ya tiene su beneficio, y
                            no espera a ninguna orden. */}
                        {(() => {
                          const a = !dudoso && (l.hallazgo === "mas_cantidad" || l.hallazgo === "menos_cantidad")
                            && l.decision !== "reemplaza" && l.decision !== "nuestro"
                            ? loYaAprobado(l, rubro) : null;
                          if (!a || Math.abs(a.beneficio) <= 0.005) return null;
                          return (
                            <div style={{ fontSize: 10.5, marginTop: 3, lineHeight: 1.5,
                              color: a.beneficio < 0 ? colors.danger : colors.success }}>
                              {a.beneficio < 0 ? (
                                <><strong>Alerta de precio, para conversar con {abierto.proveedor || "el proveedor"}:</strong>{" "}
                                  lo ya aprobado se cobra a ${fmt(a.precio)} y cuesta ${fmt(a.costo)}. Sobre
                                  {" "}{fmt(a.cantidad)} {a.unidad} son <strong>${fmt(Math.abs(a.beneficio))}</strong> en contra.</>
                              ) : (
                                <>Lo ya aprobado deja beneficio desde ya: {fmt(a.cantidad)} {a.unidad} a ${fmt(a.precio)}, que
                                  cuestan ${fmt(a.costo)}. Son <strong>${fmt(a.beneficio)}</strong> y están en Beneficios.
                                  {l.hallazgo === "mas_cantidad"
                                    ? " Lo de más entra cuando se apruebe la orden de cambio."
                                    : " Lo que se reduce sale; lo que queda conserva su beneficio."}</>
                              )}
                            </div>
                          );
                        })()}
                        {deOrden && (
                          <div style={{ fontSize: 10.5, color: colors.warning, marginTop: 2 }}>
                            Mirá que no se esté cobrando dos veces lo mismo.
                          </div>
                        )}
                        {/* NO SE CAMBIA SOLA: la cotización puede ser más vieja
                            que esa orden, y entonces la que vale es la orden. */}
                        {cambio && (
                          <div className="cambio-desde-que-se-leyo" style={{ fontSize: 11, color: colors.warning, marginTop: 3, lineHeight: 1.5 }}>
                            <strong>Otra orden movió este rubro.</strong>{" "}
                            {cambio.hoy ? <>Esta diferencia se midió antes: contra lo aprobado hoy serían{" "}
                              <strong>{fmt(cambio.hoy.cantidad)} {rubro.unidad || ""}{" "}
                                {cambio.hoy.hallazgo === "mas_cantidad" ? "de más" : cambio.hoy.hallazgo === "menos_cantidad" ? "de menos" : "a otro precio"}</strong>.{" "}
                              <button onClick={() => usarRubro(l, rubro)} disabled={ocupado} style={{ background: "none", border: "none", padding: 0,
                                cursor: "pointer", fontFamily: colors.font, fontSize: 11, color: colors.brand, textDecoration: "underline" }}>usar esa cuenta</button></>
                              : "Contra lo aprobado hoy ya no hay diferencia: si va a la orden, se cuenta dos veces."}
                          </div>
                        )}
                        {dudoso && (
                          <div style={{ fontSize: 10.5, color: colors.danger, marginTop: 2, lineHeight: 1.45 }}>
                            <strong>Este emparejamiento no se sostiene.</strong>{" "}
                            {unidadesDistintas({ unidad: l.unidad_papel }, rubro)
                              ? `El papel lo cobra por ${l.unidad_papel} y el rubro está contratado por ${rubro.unidad}.`
                              : globalMultiplicado({ cantidad: l.cantidad_papel }, rubro)
                                ? `El rubro es un global de ${fmt(rubro.cantidad)} ${rubro.unidad || ""} y el renglón `
                                  + `trae ${fmt(l.cantidad_papel)}.`
                                : dudaDePrecio || dudaDeRubro}
                            {" "}No decidas contra estos números: señalá el rubro correcto, o volvé a leer la
                            proforma —desde hoy NOVA transcribe el papel sin ver la lista de rubros—.
                          </div>
                        )}
                        {/* EL PRECIO DE LO QUE NO ESTÁ EN EL CONTRATO.
                            Lo que ya tiene rubro se cobra al precio que el
                            cliente firmó y no hay nada que elegir. Lo nuevo no
                            tiene precio acordado, y "costo más veinte por
                            ciento" casi nunca es lo que uno cobraría: un
                            andamio y una instalación eléctrica no llevan el
                            mismo margen. */}
                        {l.hallazgo === "nuevo" && !l.orden_cambio_id && (
                          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap",
                            marginTop: 4, fontSize: 10.5, color: colors.muted }}>
                            <span>precio al cliente</span>
                            <input type="number" step="0.01" defaultValue={l.precio_unitario ?? ""}
                              key={`p${l.id}-${l.precio_unitario ?? ""}`}
                              placeholder="costo + %"
                              onClick={e => e.stopPropagation()}
                              onBlur={e => String(e.target.value) !== String(l.precio_unitario ?? "")
                                && fijarPrecio(l, e.target.value, null)}
                              style={{ ...inputStyle, padding: "2px 6px", fontSize: 11, width: 86, textAlign: "right" }} />
                            <span>por {l.unidad || "u"}</span>
                            <button onClick={() => { setVerPresupuesto(true); setEligiendo({ ...l, paraPrecio: true }); }}
                              style={{ background: "none", border: "none", padding: 0, cursor: "pointer",
                                fontFamily: colors.font, fontSize: 10.5, textDecoration: "underline",
                                color: eligiendo?.id === l.id && eligiendo?.paraPrecio ? colors.brand : colors.muted,
                                fontWeight: eligiendo?.id === l.id && eligiendo?.paraPrecio ? 700 : 400 }}>
                              {eligiendo?.id === l.id && eligiendo?.paraPrecio
                                ? "elegí el rubro cuyo precio querés usar →"
                                : "usar el precio de un rubro del contrato"}
                            </button>
                            {l.precio_de_rubro && (
                              <span style={{ color: colors.success }}>
                                · es el precio del rubro{" "}
                                {todos.find(r => r.id === l.precio_de_rubro)?.numero ?? l.precio_de_rubro}, que el
                                cliente ya aceptó
                              </span>
                            )}
                            {Number(l.precio_unitario) > 0 && Number(l.cantidad) > 0 && (
                              <span style={{ color: colors.inkSoft }}>
                                · se cobra ${fmt(Number(l.precio_unitario) * Number(l.cantidad))}
                              </span>
                            )}
                          </div>
                        )}
                        {/* LOS CANDIDATOS, A UN CLIC.
                            Un renglón sin rubro está en "no está en el
                            contrato" justamente porque no calzó, y marcar el
                            grupo entero como "se cobra" cobraría dos veces lo
                            que sí estaba contratado y nadie emparejó. Buscar
                            cada uno a mano en una lista de ciento setenta es lo
                            que hace que nadie lo haga: acá están los tres que
                            más se le parecen, con su cantidad y su precio, y
                            aceptarlos es apretar uno. */}
                        {!l.obra_rubro_id && !l.orden_cambio_id && (() => {
                          const cands = candidatosPara(
                            { descripcion: l.texto_papel || l.descripcion, unidad: l.unidad_papel || l.unidad },
                            vivos, 3);
                          if (!cands.length) return null;
                          return (
                            <div style={{ fontSize: 10.5, color: colors.muted, marginTop: 4, lineHeight: 1.7 }}>
                              ¿será alguno de estos?{" "}
                              {cands.map(r => (
                                <button key={r.id} onClick={() => usarRubro(l, r)} disabled={ocupado}
                                  title={`${r.descripcion} · ${fmt(r.cantidad)} ${r.unidad || ""} × $${fmt(unitario(r))}`}
                                  style={{ border: `1px solid ${colors.border}`, background: "#fff",
                                    color: colors.inkSoft, borderRadius: 20, padding: "2px 9px", fontSize: 10.5,
                                    cursor: "pointer", fontFamily: colors.font, marginRight: 4 }}>
                                  {r.numero ?? ""} {String(r.descripcion || "").slice(0, 30)}
                                  {" · "}{fmt(r.cantidad)} {r.unidad || ""} contratadas vs{" "}
                                  {fmt(l.cantidad_papel ?? l.cantidad)} del papel
                                </button>
                              ))}
                            </div>
                          );
                        })()}
                        {/* EL EMPAREJAMIENTO SE CORRIGE A MANO. NOVA acierta
                            casi siempre, pero "pintura de fibrocemento" calza
                            con tres rubros parecidos, y cuando elige el que no
                            es sale mal todo lo que sigue: la cantidad
                            contratada, el precio contra el que se compara y la
                            decisión de si ya estaba incluido. */}
                        {!l.orden_cambio_id && (
                          <button onClick={() => { setVerPresupuesto(true); setEligiendo(l); }}
                            style={{ background: "none", border: "none", padding: 0, marginTop: 2,
                              cursor: "pointer", fontFamily: colors.font, fontSize: 10.5,
                              color: eligiendo?.id === l.id ? colors.brand : colors.muted,
                              fontWeight: eligiendo?.id === l.id ? 700 : 400, textDecoration: "underline" }}>
                            {eligiendo?.id === l.id ? "elegí el rubro en el presupuesto →"
                              : rubro ? "comparar contra otro rubro" : "buscarle un rubro en el presupuesto"}
                          </button>
                        )}
                        {/* ANOTAR, EN CUALQUIER MOMENTO Y CON CUALQUIER
                            DECISIÓN. "El proveedor dice que subió por el
                            dólar", "preguntar si incluye el andamio": eso es
                            lo que convierte una lista de números en una
                            conversación que se puede retomar, y es lo que se
                            lee en la reunión. Se guarda al salir del campo. */}
                        {/* EN "NO SE PAGA" LA NOTA ES LA DECISIÓN. Por eso deja
                            de ser un renglón finito al pie y pasa a ser un
                            campo con lugar para escribir: la razón de no pagar
                            algo no suele entrar en seis palabras, y es lo que
                            sale en el PDF cuando el proveedor lo reclame. */}
                        {l.decision === "no_se_paga" ? (
                          <>
                            <textarea id={`nota-dif-${l.id}`} rows={2}
                              defaultValue={l.nota || ""} key={`n${l.id}-${l.nota || ""}`}
                              placeholder="Por qué no se paga… (sale en el PDF como respaldo)"
                              onClick={e => e.stopPropagation()}
                              onBlur={e => guardarNota(l, e.target.value)}
                              style={{ width: "100%", marginTop: 4, padding: "5px 7px", fontSize: 11.5,
                                fontFamily: colors.font, color: colors.ink, lineHeight: 1.45, resize: "vertical",
                                border: `1px solid ${String(l.nota || "").trim() ? colors.border : colors.warning}`,
                                background: "#fff", borderRadius: colors.radiusSm, outline: "none",
                                boxSizing: "border-box" }} />
                            <div style={{ fontSize: 10.5, marginTop: 2, lineHeight: 1.5,
                              color: String(l.nota || "").trim() ? colors.inkSoft : colors.warning }}>
                              No se le paga{abierto.proveedor ? ` a ${abierto.proveedor}` : " al proveedor"}:{" "}
                              <strong>${fmt(l.monto)}</strong>, {queNoSePaga(l)}.{" "}
                              {String(l.nota || "").trim()
                                ? "Sale en el PDF, en la hoja de lo que no se paga, con esta nota, tu nombre y la fecha."
                                : <strong>Falta escribir por qué: sin la nota, el PDF no respalda nada.</strong>}
                            </div>
                          </>
                        ) : (
                        <input id={`nota-dif-${l.id}`} defaultValue={l.nota || ""} key={`n${l.id}-${l.nota || ""}`}
                          placeholder="Anotar algo sobre este renglón…"
                          onClick={e => e.stopPropagation()}
                          onBlur={e => guardarNota(l, e.target.value)}
                          onKeyDown={e => { if (e.key === "Enter") e.target.blur(); }}
                          style={{ width: "100%", marginTop: 4, padding: "3px 7px", fontSize: 11,
                            fontFamily: colors.font, color: colors.inkSoft,
                            border: `1px solid ${l.nota ? colors.border : "transparent"}`,
                            background: l.nota ? "#fff" : colors.bg,
                            borderRadius: colors.radiusSm, outline: "none" }} />
                        )}
                        {dejaria != null && !dudoso && (l.decision === "pendiente" || l.decision === "cobrar") && (
                          <div style={{ fontSize: 10.5, color: colors.inkSoft, marginTop: 3 }}>
                            Si el cliente la aprueba deja <strong style={{ color: colors.success }}>${fmt(dejaria)}</strong>:
                            se cobra a ${fmt(puRubro)} y cuesta ${fmt(puPropuesta)}. Es el margen con el que se vendió
                            el rubro, no una eficiencia — entra a Beneficios como previsto el día que se apruebe la orden.
                          </div>
                        )}
                        {/* LO QUE PASA CON LA PLATA, DICHO EN EL RENGLÓN.
                            "Lo pagamos nosotros" sin decir de dónde sale es
                            una decisión a medias: sale de un rubro del
                            contrato, y lo que ese rubro tenga de más entre su
                            precio y lo que costó queda a favor del proyecto. */}
                        {/* LA MISMA CUENTA QUE LLEGA A BENEFICIOS. La frase se
                            armaba acá con el monto de la diferencia, que en una
                            de precio es cuánto cambió y no cuánto cuesta: el
                            tablero de $115,56 pagado con un rubro vendido en
                            $1.008 decía «cuesta $892,44: quedan $115,56», al
                            revés de lo que Beneficios tenía guardado. Y contra
                            varios rubros nombraba solo al primero. */}
                        {l.decision === "nuestro" && (() => {
                          const sale = deDondeSaleLoNuestro(l, paraBeneficios);
                          const faltan = sale && rubro && !deVarios && !dudoso && l.hallazgo === "menos_cantidad" && l.cantidad_papel != null
                            ? Number(rubro.cantidad) - Number(l.cantidad_papel) : 0;
                          return (
                            <div className="lo-pagamos-nosotros" style={{ fontSize: 10.5, marginTop: 3, lineHeight: 1.5,
                              color: !sale ? colors.warning : sale.queda < 0 ? colors.danger : colors.success }}>
                              {!sale
                                ? "Falta señalar de qué rubro del contrato sale: sin eso no se sabe contra qué "
                                  + "medirlo y no entra a Beneficios."
                                : faltan > 0
                                  ? <>El contrato queda como está. Esta cotización cubre {fmt(l.cantidad_papel)} de {fmt(rubro.cantidad)} {rubro.unidad || ""},
                                    que se cobran a ${fmt(sale.vendido)} y cuestan ${fmt(sale.cuesta)}. Falta comprar <strong>{fmt(faltan)}</strong>.</>
                                : sale.queda < 0
                                  ? <>Se hace con la plata {sale.deDonde}, que se {sale.varios ? "vendieron" : "vendió"} en
                                    {" "}${fmt(sale.vendido)} y cuesta ${fmt(sale.cuesta)}: son
                                    {" "}<strong>${fmt(-sale.queda)}</strong> más de lo que se vendió, que salen del
                                    margen del proyecto y ya están en Beneficios, en contra. El cliente no aprueba nada.</>
                                  : <>Se hace con la plata {sale.deDonde}, que se {sale.varios ? "vendieron" : "vendió"} en
                                    {" "}${fmt(sale.vendido)} y cuesta ${fmt(sale.cuesta)}: quedan
                                    {" "}<strong>${fmt(sale.queda)}</strong> a favor del proyecto, y ya están en
                                    Beneficios. El cliente no aprueba nada.</>}
                            </div>
                          );
                        })()}
                        {/* QUÉ ENTRA Y QUÉ SALE, con los dos números a la vista
                            (Hernán, 14/12/2026). El precio del que entra se
                            puede escribir: si no, es costo más el porcentaje. */}
                        {l.decision === "reemplaza" && !l.orden_cambio_id && (() => {
                          const x = reemplazos.get(l.id);
                          if (!x) return (
                            <div className="reemplazo" style={{ fontSize: 10.5, marginTop: 3, color: colors.warning, lineHeight: 1.5 }}>
                              Ese rubro ya no está en el contrato o no tiene precio: no se sabe cuánto sale. Cambiale la decisión.
                            </div>
                          );
                          return (
                            <div className="reemplazo" style={{ fontSize: 11, marginTop: 5, lineHeight: 1.6, color: colors.ink,
                              background: colors.bg, borderRadius: colors.radiusSm, padding: "6px 9px" }}>
                              <div className="lo-que-entra">
                                <strong>Entra</strong> {fmt(x.entra.cantidad)} {x.entra.unidad} a{" "}
                                <input type="number" step="0.01" aria-label="precio al cliente de lo que entra"
                                  defaultValue={l.precio_unitario ?? ""} key={`r${l.id}-${l.precio_unitario ?? ""}-${pct}`}
                                  placeholder={String(x.entra.precioUnitario)}
                                  onClick={e => e.stopPropagation()}
                                  onBlur={e => String(e.target.value) !== String(l.precio_unitario ?? "") && fijarPrecio(l, e.target.value, null)}
                                  style={{ ...inputStyle, padding: "2px 6px", fontSize: 11, width: 86, textAlign: "right" }} />
                                {" "}= <strong>${fmt(x.entra.precio)}</strong>{" "}
                                <span style={{ color: colors.muted }}>
                                  (cuesta ${fmt(x.entra.costo)}{x.entra.precioAMano ? ", precio puesto a mano" : ` + ${Number(pct) || 0} %`})
                                </span>
                              </div>
                              {x.sale.map(s => (
                                <div key={s.rubro.id} className="lo-que-sale">
                                  <strong>Sale</strong> del contrato {s.rubro.numero ?? ""} {String(s.rubro.descripcion || "").slice(0, 60)}
                                  {" "}= <strong>−${fmt(s.precio)}</strong>
                                  {s.porque && <span style={{ color: colors.warning }}> · {s.porque}</span>}
                                </div>
                              ))}
                              <div className="lo-que-paga-el-cliente">
                                {x.diferencia < 0 ? "Al cliente se le descuentan " : "El cliente paga de más "}
                                <strong>${fmt(Math.abs(x.diferencia))}</strong>
                                <span style={{ color: colors.muted }}>, sin IVA ni honorarios</span>
                              </div>
                            </div>
                          );
                        })()}
                        {l.orden_cambio_id && (
                          <div style={{ fontSize: 10.5, color: colors.success, marginTop: 2, fontWeight: 600 }}>
                            Ya salió en una orden de cambio: no vuelve a entrar en la próxima.
                          </div>
                        )}
                        {l.decidido_nombre && (
                          <div style={{ fontSize: 10, color: COLOR_DECISION[l.decision], marginTop: 2, fontWeight: 600 }}>
                            {comoSeLlama(l.decision, l.hallazgo)} · {l.decidido_nombre}
                          </div>
                        )}
                      </div>
                    </div>
                    {!l.orden_cambio_id && (
                      <div style={{ display: "flex", gap: 4, marginTop: 7, flexWrap: "wrap" }}>
                        {decisionesPara(l.hallazgo)
                          // Reemplazar, solo si se sabe qué entra y qué sale.
                          .filter(k => k !== "reemplaza" || l.decision === k || reemplazoDe(l, todos))
                          .map(k => DECISIONES[k] && [k, DECISIONES[k]]).filter(Boolean).map(([k, d]) => (
                          <button key={k} onClick={() => marcar(l, k)} disabled={ocupado} title={d.pista}
                            style={{ border: `1px solid ${l.decision === k ? COLOR_DECISION[k] : colors.border}`,
                              background: l.decision === k ? COLOR_DECISION[k] : "#fff",
                              color: l.decision === k ? "#fff" : colors.muted,
                              borderRadius: 20, padding: "3px 10px", fontSize: 11, cursor: "pointer",
                              fontFamily: colors.font, fontWeight: l.decision === k ? 700 : 400 }}>
                            {comoSeLlama(k, l.hallazgo)}
                          </button>
                        ))}
                        {/* LAS DOS QUE FALTABAN PARA TENER LAS CUATRO: el que está
                            emparejado pero es otra cosa, y el nuevo que viene en
                            lugar de un rubro que hay que señalar. Solo con lo que
                            dice el papel guardado: sin eso no hay número. */}
                        {fueraDelEmparejamiento(l) && (
                          <button className="sacar-del-emparejamiento" onClick={() => sacarDelEmparejamiento(l)} disabled={ocupado}
                            title={`Ese rubro no es: queda como trabajo que no está en el contrato, con lo que cotiza el papel `
                              + `(${fmt(l.cantidad_papel ?? 1)} ${l.unidad_papel || ""} · $${fmt(l.monto_papel)}), y va sola a la orden de cambio. El rubro queda como está`}
                            style={otraOpcion(false)}>
                            Es un rubro nuevo
                          </button>
                        )}
                        {l.hallazgo === "nuevo" && l.texto_papel && Number(l.monto_papel) > 0 && (
                          <button className="reemplaza-a-un-rubro" disabled={ocupado}
                            title="Señalá en el presupuesto qué rubro sale del contrato: esto entra en su lugar y el cliente paga la diferencia"
                            onClick={() => { setVerPresupuesto(true); setEligiendo({ ...l, paraReemplazar: true, cerrarDespues: !verPresupuesto,
                              texto: `Elegí el rubro que sale del contrato: en su lugar entra «${String(l.texto_papel).slice(0, 40)}»` }); }}
                            style={otraOpcion(eligiendo?.id === l.id && eligiendo?.paraReemplazar)}>
                            {eligiendo?.id === l.id && eligiendo?.paraReemplazar ? "elegí el rubro que sale →" : "Reemplaza a un rubro del contrato…"}
                          </button>
                        )}
                        {l.decision !== "pendiente" && (
                          <button onClick={() => marcar(l, "pendiente")} disabled={ocupado}
                            style={{ background: "none", border: "none", cursor: "pointer", fontFamily: colors.font,
                              fontSize: 11, color: colors.muted, textDecoration: "underline" }}>
                            deshacer
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}

        {/* LO QUE NO SE PUEDE JUZGAR, DICHO. Un rubro sin costo cargado no
            tiene contra qué comparar el precio: el del rubro es el de VENTA, y
            contra ese todo proveedor parece barato —esa diferencia es el
            margen, no un hallazgo—. Esta propuesta es su primera referencia. */}
        {sinCosto > 0 && (
          <div style={{ ...caja, borderLeft: `3px solid ${colors.warning}`, fontSize: 11.5,
            color: colors.inkSoft, lineHeight: 1.55 }}>
            De los renglones que calzaron con un rubro, <strong>{sinCosto}</strong> no tienen costo cargado:
            esos se compararon contra <strong>el precio que vio el cliente</strong>, que es la única vara que
            existe. Ahí lo que se ve es la utilidad —que estaba vendida desde el principio—, no si se compró
            mejor que lo presupuestado. Cargándoles el costo, la próxima propuesta dice las dos cosas.
            {/* Y EL COSTO SE CARGA DE ACÁ, que es donde está el dato.
                Pedirle a alguien que después abra el presupuesto y escriba a
                mano ciento setenta costos es pedirle que no lo haga nunca: el
                número lo acabamos de leer y el rubro ya está emparejado. Con
                eso cargado, Beneficios puede medir solo si la obra compra
                mejor o peor que lo presupuestado. */}
            <div style={{ marginTop: 7 }}>
              <button onClick={cargarLosCostos} disabled={ocupado}
                style={{ background: colors.brand, color: "#fff", border: "none", borderRadius: colors.radiusSm,
                  padding: "6px 11px", fontSize: 11.5, fontWeight: 700, cursor: "pointer", fontFamily: colors.font }}>
                Cargar esos costos a los rubros
              </button>
              <span style={{ fontSize: 10.5, color: colors.muted, marginLeft: 8 }}>
                Toma el precio de esta propuesta como costo del rubro. Desde ahí Beneficios mide solo.
              </span>
            </div>
          </div>
        )}

        {!lineas.length && (
          <div style={{ ...caja, fontSize: 12.5, color: colors.success }}>
            Esta propuesta no trae diferencias contra el contrato vigente.
          </div>
        )}

        {/* LO QUE NO SE PAGA, JUNTO Y CON SU PAPEL. Decidirlo renglón por
            renglón no alcanza: lo que hace falta el día que el proveedor
            reclama es la hoja con todos, el monto y el porqué de cada uno. */}
        {va.noSePagan > 0 && (
          <div style={{ ...caja, borderLeft: `3px solid ${colors.warning}` }}>
            <div style={{ fontSize: 12.5, color: colors.ink, marginBottom: 5 }}>
              <strong>{va.noSePagan} {va.noSePagan === 1 ? "renglón no se paga" : "renglones no se pagan"}</strong>
              {" "}· ${fmt(va.montoNoSePaga)} de costo, sin IVA
            </div>
            <div style={{ fontSize: 11.5, color: colors.inkSoft, lineHeight: 1.5, marginBottom: 7 }}>
              No van a la orden de cambio ni a Beneficios. En el PDF salen en una hoja aparte —lo que cobra la
              propuesta, qué parte no se paga, cuánto, por qué, y quién lo decidió y cuándo—, para entregarla
              sola como respaldo.
              {va.noSePaganSinNota > 0 && (
                <strong style={{ color: colors.warning }}>
                  {" "}A {va.noSePaganSinNota === 1 ? "uno le" : `${va.noSePaganSinNota} les`} falta escribir por qué.
                </strong>
              )}
            </div>
            <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
              <Button variant="outline" size="sm" disabled={ocupado}
                onClick={async () => {
                  setOcupado(true); setError("");
                  try {
                    await pdfDiferencias({ analisis: abierto, lineas, rubros: todos, obra, proyecto: obra?.nombre }, "bajar");
                  } catch (e) { setError("No se pudo armar el PDF: " + e.message); }
                  setOcupado(false);
                }}>
                <Download size={13} /> Bajar el PDF con el respaldo
              </Button>
              {filtro !== "noSePagan" && (
                <Button variant="outline" size="sm" onClick={() => setFiltro("noSePagan")}>Ver solo esos</Button>
              )}
            </div>
          </div>
        )}

        {aCobrar.filter(l => !l.orden_cambio_id).length > 0 && (
          <div style={{ ...caja, borderLeft: `3px solid ${colors.brand}` }}>
            <div style={{ fontSize: 12.5, color: colors.ink, marginBottom: 4 }}>
              <strong>{proxima.elegidas.length} {proxima.elegidas.length === 1 ? "diferencia" : "diferencias"} para la próxima orden</strong>
              {porDecidir > 0 && <span style={{ color: colors.warning }}> · faltan {porDecidir} por decidir</span>}
            </div>
            <AsiQuedaLaOrden orden={proxima} />
            {proxima.sinArmar.map(l => (
              <div key={l.id} style={{ fontSize: 11.5, color: colors.warning, marginBottom: 6 }}>
                «{String(l.texto_papel || l.descripcion).slice(0, 60)}» iba a reemplazar a un rubro que ya no está en el contrato o no
                tiene precio: cambiale la decisión para poder armar la orden.
              </div>
            ))}
            {(() => {
              const viejas = proxima.elegidas.filter(l => cambioDesdeQueSeLeyo(l, todos.find(r => r.id === l.obra_rubro_id)));
              return viejas.length > 0 && (
                <div className="midieron-antes" style={{ fontSize: 11.5, color: colors.warning, marginBottom: 6, lineHeight: 1.5 }}>
                  Ojo: {viejas.length === 1 ? "una se midió" : `${viejas.length} se midieron`} antes de que otra orden moviera su rubro
                  ({viejas.map(l => todos.find(r => r.id === l.obra_rubro_id)?.numero).filter(Boolean).join(", ")}). Miralas arriba antes de armarla.
                </div>
              );
            })()}
            <div style={{ display: "flex", gap: 7, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ fontSize: 11.5, color: colors.inkSoft }}>Precio = costo +</span>
              <input type="number" step="1" value={pct} onChange={e => setPct(e.target.value)}
                style={{ ...inputStyle, padding: "3px 6px", fontSize: 11.5, width: 60, textAlign: "right" }} />
              <span style={{ fontSize: 11.5, color: colors.inkSoft }}>% para lo que no tiene precio en el contrato</span>
              <Button variant="primary" size="sm" disabled={ocupado} onClick={armarLaOrden}>
                <Check size={13} /> {ocupado ? "Armando…" : "Armar la orden de cambio"}
              </Button>
            </div>
          </div>
        )}
      </div>
      {verPresupuesto && (
        <Presupuesto rubros={todos} busca={buscaRubro} onBusca={setBuscaRubro} marcas={losQueSalieron} debajo={loQueMovieron}
          eligiendo={eligiendo}
          onElegir={r => (eligiendo?.paraPrecio
            ? fijarPrecio(eligiendo, Number(r.cantidad) ? baseSinIva(r) / Number(r.cantidad) : 0, r.id)
            : usarRubro(eligiendo, r, { reemplazarlo: !!eligiendo?.paraReemplazar }))}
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
        El contrato vigente contra una <strong>propuesta nueva</strong> o una <strong>liquidación</strong>.
        Lo que sale de acá es un <strong>ejercicio</strong>: sirve para ver si la obra va para arriba o para
        abajo y para armar la orden de cambio. La realidad la dice el control de obra, cuando las facturas
        entran.
        Lo que aparece y el contrato no cubre se le cobra al cliente; lo contratado que no se hizo se le devuelve.
        Cada diferencia se decide una por una y <strong>el análisis queda guardado</strong>: se puede salir y
        volver mañana. No es lo mismo que Beneficios —esas son eficiencias nuestras sobre lo ya contratado.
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
        {deCompras && (deCompras.length ? (
          <div style={{ marginTop: 6, background: colors.surface, border: `1px solid ${colors.border}`,
            borderRadius: colors.radiusMd, overflow: "hidden" }}>
            {deCompras.map(c => (
              <button key={c.id} onClick={() => traerDeCompras(c)} disabled={!!leyendo}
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
        ))}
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
              {a.titulo || "Propuesta"}{a.proveedor && !cot ? ` · ${a.proveedor}` : ""}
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
                    // POR DÓNDE VA, no solo cuánto falta: con "faltan 48 por
                    // decidir" en los dos análisis no se sabe en cuál se
                    // avanzó ayer ni cuál conviene retomar.
                    ? `${v.revisadas} de ${v.total} revisadas · faltan ${v.sinDecidir} por decidir`
                      + (v.aFavor ? ` · $${fmt(v.aFavor)} a favor` : "")
                    : `Listo para armar la orden · ${v.aCobrar} a cobrar, $${fmt(v.monto)}`}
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
