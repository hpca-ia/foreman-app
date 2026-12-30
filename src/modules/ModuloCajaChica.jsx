import { useState, useRef, useEffect } from "react";
import { proponerCierre, cerrarCaja, cargarCierres, reabrirCierre } from "./cajaChica/cierres";
import { ultimoCorte } from "./cajaChica/vuelta.js";
import { resumenDeLaCaja } from "./cajaChica/resumen.js";
import { efectivoGastado, valesPorUsar } from "./cajaChica/efectivo";
import { porFecha, deLaVuelta, partesDeLaVuelta, dondeEsta, NOMBRE_DE_PARTE } from "./cajaChica/lista";
import { inputStyle } from "../components/ui/Input";
import { Trash2, X, PanelRight } from "lucide-react";
import { supabase } from "../lib/supabase";
import { subirArchivo, abrirArchivo } from "../lib/archivos";
import { esAdmin, puedeControlObra, rolInfo } from "../lib/roles";
import { buscarDuplicados, hashArchivo } from "./controlObra/duplicados";
import { anularFactura, reactivarFactura } from "./controlObra/anular";
import { valesDisponibles } from "./controlObra/cuentasProveedor";
import AlertaDuplicado from "./controlObra/AlertaDuplicado";
// De qué pedido de Compras es el gasto: la misma regla y el mismo recuadro que la factura del control.
import PedidoDelDocumento from "./controlObra/PedidoDelDocumento";
import { pedidoDelDocumento, queHacerConElPedido } from "./controlObra/contadoDosVeces.js";
import { pedidosParaEnganchar, engancharYPonerAlDia } from "./compras/compras";
import ReporteCaja from "./cajaChica/ReporteCaja";
import SelectorActividad from "./cajaChica/SelectorActividad";
import PresupuestoFlotante from "../components/PresupuestoFlotante";
import ConfirmarBorrado from "../components/ui/ConfirmarBorrado";
import { construirPDF } from "../lib/exportar";
import { comprimirImagen, pesoLegible } from "../lib/imagenes";
import BuscadorDeGastos from "../components/BuscadorDeGastos";
import BuscarEnCajas from "./cajaChica/BuscarEnCajas";
import AnexosDelGasto from "../components/AnexosDelGasto";
import { cuantosPorGasto } from "../lib/anexos";
import { filtrarGastos, sumar } from "../lib/filtrarGastos";
import CampoProveedor from "../components/CampoProveedor";
import { LECTURA, textoDeNova } from "../lib/modelos";
import { leerRenglones } from "./controlObra/renglones";
import { basesDelPapel, basesAlGuardar, basesAlCorregir, lineaDeBases } from "./cajaChica/basesDelPapel";
import { CLASES_DOC, CLASES_CAJA, claseDeGasto } from "./controlObra/pagos";
import { repartoDelGasto } from "./cajaChica/repartoDelGasto.js";
import { laPartida } from "./controlObra/gastosPorAprobar.js";
import { avisoDeSobra, agrupacionesDeCaja } from "./controlObra/repartoDeFactura.js";
import { recibeGasto } from "./controlObra/calculos";
import { rubrosParaGastarDe } from "./controlObra/quitasDeOrdenes.js";
import Traza from "../components/Traza";
import BotonExpediente from "../components/BotonExpediente";
import { queCambio, enUnaLinea, CAMPOS_DE_GASTO } from "../lib/queCambio";
import { anotarCambio } from "../lib/cambiosDeTR";
import { trazasDeGastos, trUnidas } from "../lib/origenes";
import { codigosEnLaBusqueda, esLaBuscada } from "../lib/trazabilidad";
import FechaEnLetras from "../components/FechaEnLetras";
import { FECHA_DEL_PAPEL } from "./controlObra/fechaDudosa.js";

export default function ModuloCajaChica({ currentUser, puede, users, nivelObra = () => null, entraATodo = false }) {
  const [subVista, setSubVista] = useState("lista");
  const [borrarCaja, setBorrarCaja] = useState(null);
  const [cajas, setCajas] = useState([]);
  const [cajaActiva, setCajaActiva] = useState(null);
  const [gastos, setGastos] = useState([]);
  // Para cada gasto: a qué rubro de la obra fue a parar, y cuánto quedó sin
  // asignar. Se lee aparte porque vive en el control de la obra, no en la caja.
  const [destinos, setDestinos] = useState({});
  // Buscar por proveedor y por monto dentro de la caja: "¿cuánto gastó el
  // chofer en esa gasolinera?" se contesta filtrando y sumando, y la suma es
  // la mitad de la respuesta.
  const [buscaGasto, setBuscaGasto] = useState({ texto: "", min: "", max: "" });
  // Cuántos anexos —para quién, para qué— tiene cada gasto (migración 201).
  const [anexosCuenta, setAnexosCuenta] = useState({});
  // La traza de cada gasto (su TR, la orden de compra, la planilla de su
  // factura) y las TR que resultaron ser otra.
  const [trazas, setTrazas] = useState({});
  const [trUnidasMapa, setTrUnidasMapa] = useState({});
  // Qué parte de la vuelta abierta se está mirando: los por rendir, los
  // devueltos, los sin aprobar… (Hernán, 28/11/2026: «quiero hacer clic y ver
  // cuáles son»). null: todos los abiertos.
  const [parte, setParte] = useState(null);
  const listaRef = useRef(null);
  const [anticipos, setAnticipos] = useState([]);
  // Los pagos que el control tiene de las facturas de esta caja. Sirven para
  // una sola cosa: saber cuánto queda de cada nota de crédito, porque un vale
  // se puede repartir entre dos compras.
  const [pagosObra, setPagosObra] = useState([]);
  // Con qué vale se paga el gasto que se está cargando: { [notaFacturaId]: monto }.
  const [conVale, setConVale] = useState({});
  // LOS VALES SON DE LA OBRA, NO DE LA CAJA.
  //
  // Una nota de crédito la tiene el proveedor a favor de la obra: da igual
  // qué caja hizo la devolución y cuál hace la compra siguiente. Mirando solo
  // los de esta caja, el vale quedaba invisible para el que podía usarlo.
  const [valesDeLaObra, setValesDeLaObra] = useState([]);
  // Las vueltas ya rendidas de esta caja. Una caja chica no es una cuenta que
  // corre para siempre: va por vueltas, y el abono nuevo es el acuse de que la
  // anterior se rindió.
  const [cierres, setCierres] = useState([]);
  const [sinCierres, setSinCierres] = useState(false);
  const [cerrando, setCerrando] = useState(null);
  // Qué vuelta se está mirando: null es la que está por rendir. Una caja
  // rendida ya se revisó y se firmó; dejarla en la lista obliga a bajar
  // sesenta renglones para llegar a lo de esta semana.
  const [viendoCierre, setViendoCierre] = useState(null);
  // El cierre desde el que se abrió el reporte, si se abrió desde uno.
  const [reporteDeCierre, setReporteDeCierre] = useState(null);
  // El reporte abierto desde la lista de devueltos arranca en «Devueltos».
  const [reporteDeDevueltos, setReporteDeDevueltos] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [novaLeyendo, setNovaLeyendo] = useState(false);
  const [gastoForm, setGastoForm] = useState({ descripcion:"", proveedor:"", ruc:"", numero_factura:"", monto:"", fecha:new Date().toISOString().split("T")[0], tipo:"factura", notas:"", presupuesto_id:"" });
  const [novaError, setNovaError] = useState("");
  const [dupsGasto, setDupsGasto] = useState({exactos:[],posibles:[]});
  const [dupJustificacion, setDupJustificacion] = useState("");
  // DE QUÉ PEDIDO DE COMPRAS ES EL GASTO (Hernán, 24/11/2026: «no se deben
  // duplicar»). Lo que se pidió en Compras y se terminó pagando con la caja
  // entraba al control como gasto y el pedido seguía comprometido: caja chica
  // no tenía cómo engancharlos. Los pedidos sin documento de la obra de la
  // caja, con sus cotizaciones, y lo que contestó quien carga.
  const [pedidosObra, setPedidosObra] = useState({ pedidos: [], adjuntos: [] });
  const [pedidoElegido, setPedidoElegido] = useState(undefined);
  const [archivoHash, setArchivoHash] = useState(null);
  const [pesoOriginal, setPesoOriginal] = useState("");
  const [anticipoForm, setAnticipoForm] = useState({ monto:"", descripcion:"", fecha:new Date().toISOString().split("T")[0] });
  const [nuevaCajaForm, setNuevaCajaForm] = useState({ obra_id:"", proyecto_nombre:"", responsable_id:"", responsable_nombre:"", limite_alerta:50, capitulo:"", obra_actividad_id:"" });
  const [obras, setObras] = useState([]);
  // Qué gasto se está corrigiendo. Un gasto mal cargado —el monto con un cero
  // de más, el proveedor equivocado— hoy había que borrarlo y volver a
  // cargarlo con su foto: corregirlo es lo que cualquiera espera poder hacer.
  const [gastoEditando, setGastoEditando] = useState(null);
  const [archivoGasto, setArchivoGasto] = useState(null);
  const [archivoPreview, setArchivoPreview] = useState(null);
  const [rubrosGasto, setRubrosGasto] = useState([]);   // [{obra_actividad_id, monto}]
  const fileRef = useRef(null);
  const admin = esAdmin(currentUser.role);
  // ADMINISTRAR LA CAJA es otra cosa que usarla: corregir el proyecto de una
  // mal creada, arreglar un anticipo mal cargado, borrarla entera. Estaba
  // detrás de "borrar.definitivo", que es el permiso de borrar cualquier cosa
  // en toda la app y está apagado para administración con razón —no se le da a
  // alguien el poder de borrar un presupuesto para que pueda arreglar una caja.
  const administra = puede?.("cajaChica.administrar") || admin;
  // Corregir los datos de una caja ya creada: el proyecto que se eligió mal,
  // el responsable, el límite de aviso.
  const [editandoCaja, setEditandoCaja] = useState(null);
  const [anticipoEditando, setAnticipoEditando] = useState(null);
  // Se vuelven a filtrar al pintar: los accesos llegan después que las cajas,
  // y si no la primera vuelta deja la pantalla vacía.
  const cajasVisibles = cajas.filter(c => c.responsable_id === currentUser.id || admin || entraATodo
    || (c.lead_id ? !!nivelObra(c.lead_id) : gerente));
  const gerente = puedeControlObra(currentUser.role);
  const fmt = n => (Number(n)||0).toLocaleString("es-EC",{minimumFractionDigits:2,maximumFractionDigits:2});
  const iS = {width:"100%",background:"var(--bg)",border:"1px solid var(--border)",borderRadius:8,color:"var(--ink)",padding:"9px 12px",fontSize:13,fontFamily:"var(--font)",boxSizing:"border-box",outline:"none"};

  // Los capítulos de la obra que se está eligiendo, para poder fijar el de la
  // caja al abrirla.
  // Un gasto se asigna a una AGRUPACIÓN, no a un capítulo: si la caja fijara
  // un capítulo, el gasto seguiría sin saber a cuál de sus agrupaciones va y
  // no se habría ahorrado nada. Se ofrecen las agrupaciones de la obra, y los
  // capítulos solo cuando la obra todavía no tiene ninguna armada.
  const [agrupacionesDeObra, setAgrupacionesDeObra] = useState([]);
  const [capitulosDeObra, setCapitulosDeObra] = useState([]);
  // Y sus rubros, para elegir en el presupuesto al costado (12/12/2026).
  const [rubrosDeLaCajaNueva, setRubrosDeLaCajaNueva] = useState([]);
  const [eligiendoCaja, setEligiendoCaja] = useState(false);
  const [buscaCaja, setBuscaCaja] = useState("");
  useEffect(() => {
    const id = Number(nuevaCajaForm.obra_id);
    setEligiendoCaja(false);
    if (!id) { setAgrupacionesDeObra([]); setCapitulosDeObra([]); setRubrosDeLaCajaNueva([]); return; }
    let vivo = true;
    Promise.all([
      supabase.from("obra_actividades").select("id,codigo,nombre").eq("obra_id", id).order("orden"),
      supabase.from("obra_rubros").select("id,numero,descripcion,capitulo,capitulo_orden,orden,actividad_id,oculto,anulado_por_oc,total_base,origen,orden_cambio_id")
        .eq("obra_id", id).order("capitulo_orden").order("orden"),
    ]).then(([{ data: acts }, { data: rs }]) => {
      if (!vivo) return;
      setAgrupacionesDeObra(acts || []);
      setCapitulosDeObra([...new Set((rs || []).map(r => r.capitulo).filter(Boolean))]);
      setRubrosDeLaCajaNueva((rs || []).filter(r => !r.oculto && recibeGasto(r)));
    });
    return () => { vivo = false; };
  }, [nuevaCajaForm.obra_id]);

  // Y al cargar un gasto, la caja ya trae puesto contra qué va. Se puede
  // cambiar: es el punto de partida, no un candado.
  useEffect(() => {
    if (subVista !== "gasto" || rubrosGasto.length || !cajaActiva?.obra_actividad_id) return;
    setRubrosGasto([{ obra_actividad_id: cajaActiva.obra_actividad_id, monto: Number(gastoForm.monto) || 0 }]);
  }, [subVista, cajaActiva?.obra_actividad_id]);  // eslint-disable-line

  useEffect(() => { fetchCajas(); fetchObras(); }, []);
  // Otra caja: se vuelve a ver todo lo abierto.
  useEffect(() => { setParte(null); }, [cajaActiva?.id]);
  async function fetchObras() {
    // Con su proyecto: la caja cuelga del mismo, y así el gasto sabe de dónde
    // viene sin depender del nombre escrito a mano.
    let { data, error } = await supabase.from("obras").select("id,nombre,lead_id").eq("estado","activa").order("created_at",{ascending:false});
    if (error) ({ data } = await supabase.from("obras").select("id,nombre").eq("estado","activa").order("created_at",{ascending:false}));
    setObras(data||[]);
  }
  // Qué cajas ve esta persona.
  //
  // Antes era una regla propia de esta pantalla —admin o gerente ven todas, el
  // resto solo la suya— y por eso la caja de un proyecto no le aparecía a
  // alguien que sí entraba al proyecto. Ahora es la misma regla que el resto
  // de FOREMAN: la caja cuelga de un proyecto y se ve si entrás a su control
  // de obra. La tuya, siempre: sos quien rinde cuentas de esa plata.
  async function fetchCajas() {
    const { data } = await supabase.from("cajas_chicas").select("*").order("created_at",{ascending:false});
    setCajas((data||[]).filter(c => c.responsable_id === currentUser.id || admin || entraATodo
      || (c.lead_id ? !!nivelObra(c.lead_id) : gerente)));
  }
  async function fetchGastos(id) {
    const { data } = await supabase.from("cajas_gastos").select("*").eq("caja_id",id).order("fecha",{ascending:false});
    setGastos(data||[]);
    cuantosPorGasto(data||[]).then(setAnexosCuenta, ()=>{});
    trazasDeGastos(data||[], cajas).then(setTrazas, ()=>{});
    trUnidas().then(setTrUnidasMapa, ()=>{});
    await fetchDestinos(data||[]);
    // Los pagos de esas facturas: de ahí sale cuánto queda de cada vale.
    const ids = (data||[]).map(g=>g.obra_factura_id).filter(Boolean);
    if (ids.length) {
      const { data: ps } = await supabase.from("obra_pagos").select("factura_id,monto,nota_credito_id").in("factura_id", ids);
      setPagosObra(ps||[]);
    } else setPagosObra([]);
  }

  /**
   * EN QUÉ TERMINÓ CADA GASTO DE LA CAJA.
   *
   * Un gasto de caja chica no termina en la caja: entra al control de la obra
   * como una factura y después alguien le pone a qué rubro va. Esas dos cosas
   * pasan en otra pantalla y a veces no pasan — y entonces la caja dice que
   * está todo cargado mientras la obra no sabe nada de esa plata.
   *
   * Desde acá no se veía ninguna de las dos. Ahora cada renglón dice si llegó
   * al control y a qué rubro fue, que es la pregunta que uno se hace mirando
   * la caja: "este cemento, ¿a dónde se cargó?".
   */
  async function fetchDestinos(lista) {
    const ids = [...new Set(lista.map(g => g.obra_factura_id).filter(Boolean))];
    if (!ids.length) { setDestinos({}); return; }
    // Con la adición de una orden por aprobar, si fue ahí (236). Sin la 236
    // en la base, se lee como antes.
    let { data: asigs, error: eAsigs } = await supabase.from("obra_asignaciones")
      .select("factura_id,obra_rubro_id,obra_actividad_id,orden_cambio_linea_id,capitulo,monto").in("factura_id", ids);
    if (eAsigs) ({ data: asigs } = await supabase.from("obra_asignaciones")
      .select("factura_id,obra_rubro_id,obra_actividad_id,capitulo,monto").in("factura_id", ids));
    const rubroIds = [...new Set((asigs||[]).map(a => a.obra_rubro_id).filter(Boolean))];
    const actIds = [...new Set((asigs||[]).map(a => a.obra_actividad_id).filter(Boolean))];
    const lineaIds = [...new Set((asigs||[]).filter(a => !a.obra_rubro_id && !a.obra_actividad_id).map(a => a.orden_cambio_linea_id).filter(Boolean))];
    const [{ data: rubros }, { data: actividades }, { data: lineas }] = await Promise.all([
      rubroIds.length ? supabase.from("obra_rubros").select("id,numero,descripcion").in("id", rubroIds) : { data: [] },
      actIds.length ? supabase.from("obra_actividades").select("id,codigo,nombre").in("id", actIds) : { data: [] },
      lineaIds.length ? supabase.from("orden_cambio_lineas").select("id,orden_id,item,descripcion").in("id", lineaIds) : { data: [] },
    ]);
    const ordenIds = [...new Set((lineas||[]).map(l => l.orden_id).filter(Boolean))];
    const { data: ordenes } = ordenIds.length
      ? await supabase.from("ordenes_cambio").select("id,codigo,numero,titulo,estado,anulada,reemplazada_at,revision_de").in("id", ordenIds)
      : { data: [] };
    const nombreRubro = Object.fromEntries((rubros||[]).map(r => [r.id, `${r.numero||""} ${r.descripcion||""}`.trim()]));
    const nombreAct = Object.fromEntries((actividades||[]).map(a => [a.id, `${a.codigo||""} ${a.nombre||""}`.trim()]));
    // «OC-04-A por aprobar · ADIC-01 …», o por qué hay que reasignarlo.
    const nombrePartida = id => {
      const x = laPartida(id, ordenes || [], lineas || []);
      return x.espera ? `${x.codigo} por aprobar · ${x.texto}` : `${x.codigo || "Orden de cambio"}: reasignar (${x.porque.replace(/\.$/, "")})`;
    };
    const mapa = {};
    lista.forEach(g => {
      if (!g.obra_factura_id) return;
      const suyas = (asigs||[]).filter(a => String(a.factura_id) === String(g.obra_factura_id));
      const asignado = suyas.reduce((x, a) => x + (Number(a.monto)||0), 0);
      mapa[g.id] = {
        destinos: suyas.map(a => a.obra_rubro_id ? nombreRubro[a.obra_rubro_id]
          : a.obra_actividad_id ? nombreAct[a.obra_actividad_id]
            : a.orden_cambio_linea_id ? nombrePartida(a.orden_cambio_linea_id)
              : a.capitulo ? `capítulo ${a.capitulo}` : "sin destino").filter(Boolean),
        sinAsignar: Math.round(((Number(g.monto)||0) - asignado) * 100) / 100,
      };
    });
    setDestinos(mapa);
  }
  async function fetchAnticipos(id) { const { data } = await supabase.from("cajas_anticipos").select("*").eq("caja_id",id).order("fecha",{ascending:false}); setAnticipos(data||[]); }
  async function fetchCierres(id) { const r = await cargarCierres(id); setCierres(r.cierres); setSinCierres(r.sinTabla); }

  // Una caja que ya alimentó un control de obra no se borra: sus gastos son
  // facturas dentro de una planilla, y borrarlas por esta puerta dejaría el
  // avance de la obra cuadrando con nada. Si la obra se borró antes, el
  // vínculo ya quedó suelto y la caja sí se puede borrar.
  async function revisarCaja(caja) {
    const { data: gs } = await supabase.from("cajas_gastos")
      .select("id,obra_factura_id,monto").eq("caja_id", caja.id);
    const gastos = gs || [];
    const atados = gastos.filter(g => g.obra_factura_id).map(g => g.obra_factura_id);
    if (atados.length) {
      const { data: fs } = await supabase.from("obra_facturas").select("id,obra_id").in("id", atados);
      const vivas = fs || [];
      if (vivas.length) {
        const { data: obras } = await supabase.from("obras").select("nombre").in("id", [...new Set(vivas.map(f => f.obra_id))]);
        const nombres = (obras || []).map(o => o.nombre).join(", ") || "una obra";
        return { bloqueo: `No se puede borrar: ${vivas.length} de sus gastos están cargados como facturas en ${nombres}. Si borras la caja, el control de esa obra quedaría cuadrando contra nada.\n\nPara borrarla, primero hay que sacar esas facturas del control, o borrar la obra.` };
      }
    }
    const { data: ants } = await supabase.from("cajas_anticipos").select("id").eq("caja_id", caja.id);
    return { bloqueo: null, detalle: [
      `${gastos.length} gasto${gastos.length === 1 ? "" : "s"} por $${fmt(gastos.reduce((x, g) => x + (Number(g.monto) || 0), 0))}`,
      `${(ants || []).length} anticipo${(ants || []).length === 1 ? "" : "s"}`,
      "Las facturas escaneadas de esos gastos",
    ] };
  }

  async function ejecutarBorradoCaja(caja) {
    await supabase.from("cajas_gastos").delete().eq("caja_id", caja.id);
    await supabase.from("cajas_anticipos").delete().eq("caja_id", caja.id);
    const { error } = await supabase.from("cajas_chicas").delete().eq("id", caja.id);
    return error;
  }

  async function crearCaja() {
    const resUser = users.find(u=>u.id===Number(nuevaCajaForm.responsable_id));
    const obra = obras.find(o => o.id === Number(nuevaCajaForm.obra_id));
    const fila = {
      proyecto_nombre:nuevaCajaForm.proyecto_nombre, obra_id:Number(nuevaCajaForm.obra_id)||null, responsable_id:Number(nuevaCajaForm.responsable_id),
      responsable_nombre:resUser?.name||"", limite_alerta:Number(nuevaCajaForm.limite_alerta)||50, created_by:currentUser.id,
      ...(obra?.lead_id ? { lead_id: obra.lead_id } : {}),
      ...(nuevaCajaForm.capitulo ? { capitulo: nuevaCajaForm.capitulo } : {}),
      ...(nuevaCajaForm.obra_actividad_id ? { obra_actividad_id: Number(nuevaCajaForm.obra_actividad_id) } : {}),
    };
    let { data, error } = await supabase.from("cajas_chicas").insert(fila).select().single();
    // Sin las migraciones 046 y 058 la caja se crea igual, atada solo a su obra.
    if (error && /column|schema cache/i.test(error.message)) {
      const { lead_id, capitulo, obra_actividad_id, ...resto } = fila;
      ({ data, error } = await supabase.from("cajas_chicas").insert(resto).select().single());
    }
    if (!error && data) { setCajaActiva(data); setGastos([]); setAnticipos([]); setCierres([]); setSubVista("detalle"); fetchCajas(); }
  }

  /**
   * Corregir una caja ya creada.
   *
   * Se elige el proyecto de una lista larga y a veces se elige el de al lado;
   * hasta ahora la única salida era borrarla y rehacerla, perdiendo los gastos
   * ya cargados. No toca saldos: lo que cambia es a qué obra pertenece, quién
   * responde y cuándo avisar — no cuánta plata tiene.
   */
  async function guardarCaja() {
    if (!editandoCaja) return;
    const obra = obras.find(o => o.id === Number(editandoCaja.obra_id));
    const resp = users.find(u => u.id === Number(editandoCaja.responsable_id));
    const campos = {
      obra_id: Number(editandoCaja.obra_id) || null,
      proyecto_nombre: editandoCaja.proyecto_nombre?.trim() || obra?.nombre || "",
      responsable_id: Number(editandoCaja.responsable_id) || null,
      responsable_nombre: resp?.name || editandoCaja.responsable_nombre || "",
      limite_alerta: Number(editandoCaja.limite_alerta) || 0,
    };
    const { data, error } = await supabase.from("cajas_chicas")
      .update(campos).eq("id", editandoCaja.id).select();
    if (error) { alert("No se pudo guardar: " + error.message); return; }
    if (!data?.length) { alert("No se pudo guardar: la base no dejó tocar esta caja."); return; }
    setCajaActiva(c => (c && c.id === editandoCaja.id ? { ...c, ...campos } : c));
    setEditandoCaja(null);
    fetchCajas();
  }

  /**
   * Corregir o borrar un anticipo.
   *
   * Un anticipo mal cargado —un cero de más, la fecha del mes pasado— deja la
   * caja con un saldo que no existe, y el responsable rinde contra un número
   * equivocado. EL SALDO SE RECALCULA desde los anticipos y los gastos, no se
   * ajusta a mano: sumar o restar la diferencia funciona hasta que alguien
   * edita dos veces seguidas y ahí el saldo se despega para siempre.
   */
  // Los gastos como vienen, para poder sumar el efectivo. Es una función
  // aparte nada más para que las dos cuentas —la caja y el cierre— usen la
  // misma lectura y no se separen nunca.
  async function traerGastosParaSumar(consulta) {
    const { data } = await consulta;
    return { data: data || [] };
  }

  // Lo que se está pagando con vales en el formulario, y con cuáles.
  const valeRenglones = () => Object.entries(conVale)
    .map(([id, m]) => ({ nota_credito_id: Number(id), monto: Math.round((Number(m) || 0) * 100) / 100 }))
    .filter(x => x.monto > 0.004);
  const totalConVale = () => Math.round(valeRenglones().reduce((t, x) => t + x.monto, 0) * 100) / 100;
  const conValeCampos = () => {
    const filas = valeRenglones();
    if (!filas.length) return {};
    return { pagado_con_nota: totalConVale(), nota_credito_id: filas[0].nota_credito_id };
  };

  /**
   * Los pagos de una factura de caja chica: lo que salió del bolsillo y lo
   * que salió de un vale.
   *
   * La factura queda saldada por los dos juntos, y solo el primero mueve la
   * plata de la caja. Sin esto, pagar con un vale se veía como si el vale
   * hubiera vuelto en billetes y la compra se hubiera pagado entera en
   * efectivo: el total daba igual y ninguna de las dos líneas era cierta.
   */
  async function registrarPagos(facturaId, monto) {
    const filas = valeRenglones();
    const conVales = Math.min(totalConVale(), Math.abs(monto));
    const base = {
      obra_id: cajaActiva.obra_id, factura_id: facturaId, fecha: gastoForm.fecha,
      registrado_por: currentUser.id, registrado_nombre: currentUser.name,
    };
    const pagos = [];
    const efectivo = Math.round((Math.abs(monto) - conVales) * 100) / 100;
    if (efectivo > 0.004) pagos.push({ ...base, monto: efectivo,
      nota: `Pagado de caja chica${cajaActiva.nombre ? ` «${cajaActiva.nombre}»` : ""}`,
      referencia: `CAJA-${cajaActiva.id}` });
    filas.forEach(f => pagos.push({ ...base, monto: f.monto, forma: "nota de crédito",
      nota_credito_id: f.nota_credito_id, nota: "Pagado con nota de crédito" }));
    if (!pagos.length) return null;
    const { error } = await supabase.from("obra_pagos").insert(pagos);
    if (error && /column|schema cache/i.test(error.message)) return "Falta correr la migración 126 (pagos con nota de crédito).";
    return error ? error.message : null;
  }

  // Los vales que este proveedor le debe a la obra, con lo que les queda.
  const rucGasto = String(gastoForm?.ruc || "").replace(/\D/g, "");
  const nombreGasto = String(gastoForm?.proveedor || "").trim();
  useEffect(() => {
    let vivo = true;
    (async () => {
      const obraId = cajaActiva?.obra_id;
      if (subVista !== "gasto" || !obraId || (!rucGasto && !nombreGasto)) { setValesDeLaObra([]); return; }
      let q = supabase.from("obra_facturas")
        .select("id,total,clase,fecha,numero_factura,detalle,facturada_con_id,ruc,razon_social")
        .eq("obra_id", obraId).lt("total", 0);
      q = rucGasto ? q.eq("ruc", rucGasto) : q.eq("razon_social", nombreGasto);
      const { data: notas } = await q;
      if (!vivo) return;
      if (!notas?.length) { setValesDeLaObra([]); return; }
      const { data: ps } = await supabase.from("obra_pagos")
        .select("monto,nota_credito_id").in("nota_credito_id", notas.map(x => x.id));
      if (!vivo) return;
      setValesDeLaObra(valesDisponibles(notas, ps || []));
    })();
    return () => { vivo = false; };
  }, [subVista, cajaActiva?.obra_id, rucGasto, nombreGasto]);

  // Los pedidos de Compras sin documento de la obra de esta caja. Se piden al
  // abrir el formulario de un gasto NUEVO: corregir uno no vuelve a preguntar.
  const corrigiendoId = gastoEditando?.id ?? null;
  const obraDeLaCaja = cajaActiva?.obra_id ?? null;
  const leadDeLaCaja = cajaActiva?.lead_id ?? undefined;
  useEffect(() => {
    let vivo = true;
    setPedidoElegido(undefined);
    if (subVista !== "gasto" || !obraDeLaCaja || corrigiendoId) { setPedidosObra({ pedidos: [], adjuntos: [] }); return; }
    pedidosParaEnganchar(obraDeLaCaja, leadDeLaCaja)
      .then(r => { if (vivo) setPedidosObra(r); }).catch(() => {});
    return () => { vivo = false; };
  }, [subVista, obraDeLaCaja, leadDeLaCaja, corrigiendoId]);
  // Lo que se está cargando, como lo ve la regla. Una devolución no es la
  // compra de ningún pedido.
  const docDelGasto = {
    total: gastoForm.tipo === "nota_credito" || Number(gastoForm.monto) < 0 ? 0 : Number(gastoForm.monto) || 0,
    razon_social: gastoForm.proveedor, clase: claseDeGasto(gastoForm.tipo),
  };

  async function recalcularSaldos(cajaId) {
    const [{ data: ants }, { data: gs }] = await Promise.all([
      supabase.from("cajas_anticipos").select("monto").eq("caja_id", cajaId),
      traerGastosParaSumar(supabase.from("cajas_gastos").select("*").eq("caja_id", cajaId)),
    ]);
    const total = (ants || []).reduce((t, x) => t + (Number(x.monto) || 0), 0);
    // LO QUE SALIÓ DE LA CAJA, NO LO QUE SE GASTÓ.
    //
    // Un vale no devuelve billetes y lo pagado con un vale no los saca: las
    // dos cosas se compensaban en el total —por eso nunca saltó un
    // descuadre— pero el disponible decía que el responsable tiene plata que
    // no tiene.
    const gastado = efectivoGastado(gs || []);
    const campos = {
      saldo_total: Math.round(total * 100) / 100,
      saldo_gastado: Math.round(gastado * 100) / 100,
      saldo_disponible: Math.round((total - gastado) * 100) / 100,
    };
    await supabase.from("cajas_chicas").update(campos).eq("id", cajaId);
    setCajaActiva(c => (c && c.id === cajaId ? { ...c, ...campos } : c));
    fetchCajas();
    // Lo devuelve para que quien lo llamó no tenga que volver a leerlo: el
    // aviso de reposición se decide con el saldo nuevo, no con el de antes.
    return campos;
  }

  async function guardarAnticipo() {
    if (!anticipoEditando) return;
    const monto = Number(anticipoEditando.monto);
    if (!(monto > 0)) { alert("El anticipo tiene que ser un monto mayor que cero."); return; }
    const { data, error } = await supabase.from("cajas_anticipos").update({
      monto, descripcion: anticipoEditando.descripcion || null, fecha: anticipoEditando.fecha,
    }).eq("id", anticipoEditando.id).select();
    if (error) { alert("No se pudo guardar: " + error.message); return; }
    if (!data?.length) { alert("No se pudo guardar: la base no dejó tocar ese anticipo."); return; }
    setAnticipos(xs => xs.map(x => (x.id === anticipoEditando.id ? data[0] : x)));
    setAnticipoEditando(null);
    await recalcularSaldos(cajaActiva.id);
  }

  /**
   * Borrar un gasto, y con él la factura que generó en el control.
   *
   * Un gasto de caja chica que entró al control de obra son DOS cosas con el
   * mismo papel: el gasto que rinde la caja y la factura que carga el rubro.
   * Borrar una y dejar la otra es lo peor de todos los mundos —la caja cuadra
   * y el control cobra de más, o al revés— así que se van las dos. Es lo que
   * uno quiere cuando una factura se cargó mal: que desaparezca de todos lados.
   *
   * Si ya está dentro de una planilla se avisa ANTES, con el nombre: esa
   * planilla ya se presentó, y cambiarle una factura por atrás es la clase de
   * cosa que se descubre en una reunión.
   */
  async function borrarGasto(g) {
    let aviso = `¿Borrar el gasto "${g.descripcion || "sin descripción"}" de $${fmt(g.monto)}?`;
    let factura = null;
    if (g.obra_factura_id) {
      const { data } = await supabase.from("obra_facturas")
        .select("id,numero_factura,razon_social,planilla_id,obra_id").eq("id", g.obra_factura_id).maybeSingle();
      factura = data || null;
      if (factura) {
        aviso += `\n\nTambién se borra del control de obra la factura ${factura.numero_factura || ""} de ${factura.razon_social || "ese proveedor"}, con lo que tenía asignado a los rubros.`;
        if (factura.planilla_id) {
          const { data: pl } = await supabase.from("planillas")
            .select("numero,estado").eq("id", factura.planilla_id).maybeSingle();
          aviso += `\n\nOJO: esa factura está dentro de la planilla N° ${pl?.numero ?? factura.planilla_id}`
            + `${pl?.estado ? ` (${pl.estado})` : ""}. Si esa planilla ya se presentó, su monto va a cambiar.`;
        }
      }
    }
    aviso += "\n\nEsto no se deshace.";
    if (!window.confirm(aviso)) return;

    if (factura) {
      // Primero lo que cuelga de la factura, después la factura: al revés
      // quedarían asignaciones apuntando a una factura que ya no existe.
      await supabase.from("obra_asignaciones").delete().eq("factura_id", factura.id);
      await supabase.from("obra_factura_rubros").delete().eq("factura_id", factura.id);
      await supabase.from("obra_pagos").delete().eq("factura_id", factura.id);
      const { error: eF } = await supabase.from("obra_facturas").delete().eq("id", factura.id);
      if (eF) { alert("No se pudo borrar la factura del control: " + eF.message); return; }
    }
    const { error } = await supabase.from("cajas_gastos").delete().eq("id", g.id);
    if (error) { alert("No se pudo borrar el gasto: " + error.message); return; }
    // UN CIERRE GUARDA SUS TOTALES CONGELADOS, Y HAY QUE DESCONGELARLOS.
    //
    // El cierre no se calcula al mirarlo: se grabó el día que se cerró la caja
    // —cuántos gastos, cuánto se gastó, qué saldo quedó—. Si después se borra o
    // se corrige uno de esos gastos, el cierre sigue mostrando el total viejo y
    // la caja dice una cifra que no sale de ninguna suma que se pueda hacer.
    // Pasó: un cierre de $1.216,43 sobre gastos que suman $1.116,46.
    if (g.cierre_id) await recalcularCierre(g.cierre_id);
    setGastos(gs => gs.filter(x => x.id !== g.id));
    // Y EL SALDO DE LA CAJA. Borrar sacaba el gasto de la lista pero no de la
    // suma: la caja seguía contando una plata que ya no estaba gastada.
    if (cajaActiva?.id) { await recalcularSaldos(cajaActiva.id); await fetchGastos(cajaActiva.id); }
  }

  /**
   * Volver a sumar un cierre desde sus propias filas.
   *
   * Lo que se grabó el día que se cerró deja de ser cierto en cuanto alguien
   * corrige un gasto que estaba adentro. El número que vale es el que sale de
   * sumar lo que hay, y es el único que alguien puede verificar.
   */
  async function recalcularCierre(cierreId) {
    const [{ data: gs }, { data: ants }] = await Promise.all([
      traerGastosParaSumar(supabase.from("cajas_gastos").select("*").eq("cierre_id", cierreId)),
      supabase.from("cajas_anticipos").select("monto").eq("cierre_id", cierreId),
    ]);
    const gastado = efectivoGastado(gs || []);
    const abonado = (ants || []).reduce((t, x) => t + (Number(x.monto) || 0), 0);
    const r2 = v => Math.round(v * 100) / 100;
    await supabase.from("cajas_cierres").update({
      gastos: (gs || []).length,
      total_gastado: r2(gastado),
      total_abonado: r2(abonado),
      saldo: r2(abonado - gastado),
    }).eq("id", cierreId);
  }

  async function borrarAnticipo(a) {
    if (!window.confirm(`¿Borrar el anticipo de $${fmt(a.monto)}?\n\nEl saldo de la caja se recalcula.`)) return;
    const { error } = await supabase.from("cajas_anticipos").delete().eq("id", a.id);
    if (error) { alert("No se pudo borrar: " + error.message); return; }
    setAnticipos(xs => xs.filter(x => x.id !== a.id));
    await recalcularSaldos(cajaActiva.id);
  }

  async function agregarAnticipo() {
    if (!cajaActiva||!anticipoForm.monto) return;
    const { data } = await supabase.from("cajas_anticipos").insert({
      caja_id:cajaActiva.id, monto:Number(anticipoForm.monto), descripcion:anticipoForm.descripcion,
      entregado_por:currentUser.id, entregado_por_nombre:currentUser.name, fecha:anticipoForm.fecha
    }).select().single();
    if (data) {
      const nuevoTotal=(cajaActiva.saldo_total||0)+Number(anticipoForm.monto);
      const nuevoDisp=nuevoTotal-(cajaActiva.saldo_gastado||0);
      await supabase.from("cajas_chicas").update({saldo_total:nuevoTotal,saldo_disponible:nuevoDisp}).eq("id",cajaActiva.id);
      setCajaActiva(prev=>({...prev,saldo_total:nuevoTotal,saldo_disponible:nuevoDisp}));
      setAnticipos(prev=>[data,...prev]);
      setAnticipoForm({monto:"",descripcion:"",fecha:new Date().toISOString().split("T")[0]});
      fetchCajas();
    }
  }

  // Cuando la caja baja del límite, avisa a quien la repone (Admin / Gerente)
  // y le manda el reporte, para que no tenga que ir a buscarlo.
  async function avisarReposicion(saldoActual) {
    const emails = users.filter(u => ["assistant","gerente"].includes(u.role) && u.email).map(u => u.email);
    if (!emails.length) {
      setNovaError("La caja quedó baja pero nadie con rol Admin o Gerente tiene correo configurado para avisarle.");
      return;
    }
    try {
      let pdfBase64 = null, pdfUrl = null;
      try {
        const doc = await construirPDF({
          titulo: `Caja Chica — ${cajaActiva.proyecto_nombre}`,
          pie: { elemento: "Caja chica", proyecto: cajaActiva.proyecto_nombre },
          subtitulo: `Responsable: ${cajaActiva.responsable_nombre} · Saldo $${fmt(saldoActual)}`,
          resumen: [
            { label: "Recibido", valor: `$${fmt(cajaActiva.saldo_total)}` },
            { label: "Gastado", valor: `$${fmt((cajaActiva.saldo_gastado||0)+Number(gastoForm.monto||0))}` },
            { label: "Saldo", valor: `$${fmt(saldoActual)}` },
          ],
          bloques: [{
            titulo: "Gastos de la caja",
            columnas: ["Fecha","Proveedor","Descripción","Monto"],
            filas: [{fecha:gastoForm.fecha,proveedor:gastoForm.proveedor,descripcion:gastoForm.descripcion,monto:gastoForm.monto}, ...gastos]
              .map(g=>[g.fecha,g.proveedor||"—",g.descripcion||"",fmt(g.monto)]),
            anchos: { 3: { halign: "right" } },
          }],
        });
        const b64 = doc.output("datauristring").split(",")[1];
        if ((b64.length*0.75)/(1024*1024) < 8) pdfBase64 = b64;
      } catch { /* si el PDF falla, el aviso igual sale */ }

      await fetch("/api/email",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({tipo:"alerta_saldo_bajo",datos:{
          nombre:cajaActiva.responsable_nombre, proyecto:cajaActiva.proyecto_nombre,
          saldo:saldoActual, recibido:cajaActiva.saldo_total,
          gastado:(cajaActiva.saldo_gastado||0)+Number(gastoForm.monto||0),
          limite:cajaActiva.limite_alerta||50, emailsReposicion:emails,
          pdfBase64, pdfUrl, pdfNombre:`Caja Chica - ${cajaActiva.proyecto_nombre}.pdf`,
        }})});
    } catch (e) { console.error("aviso de reposición:", e); }
  }

  // Los rubros de la obra, para que NOVA pueda proponer contra cuál va.
  const [rubrosObra, setRubrosObra] = useState([]);
  useEffect(() => {
    const id = cajaActiva?.obra_id;
    if (!id) { setRubrosObra([]); return; }
    let vivo = true;
    // Los que NOVA puede proponer: tampoco lo que una orden de cambio quitó.
    // Con su agrupación: una agrupación con un solo rubro va a ese rubro.
    supabase.from("obra_rubros").select("id,numero,descripcion,capitulo,actividad_id,oculto,anulado_por_oc,total_base,origen,orden_cambio_id,iva_pct").eq("obra_id", id)
      .then(async ({ data }) => {
        const vivos = await rubrosParaGastarDe(id, data || []);
        if (vivo) setRubrosObra(vivos.filter(r => !r.oculto && recibeGasto(r)));
      });
    return () => { vivo = false; };
  }, [cajaActiva?.obra_id]);

  async function leerFacturaNOVA(file, hash=null) {
    setNovaLeyendo(true); setNovaError("");
    try {
      const esImagen = file.type.startsWith("image/");
      const esPDF = file.type==="application/pdf";
      if (!esImagen && !esPDF) {
        setNovaError("NOVA lee fotos y PDFs. Para otros archivos, llena los datos a mano.");
        setNovaLeyendo(false); return;
      }
      const base64=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result.split(",")[1]);r.onerror=rej;r.readAsDataURL(file);});
      const adjunto = esPDF
        ? {type:"document",source:{type:"base64",media_type:"application/pdf",data:base64}}
        : {type:"image",source:{type:"base64",media_type:file.type,data:base64}};
      // Y QUE PROPONGA EL RUBRO. Un gasto de caja chica es una compra ya
      // aprobada que descuenta del control igual que una factura, y el papel
      // dice qué se compró: pedirle a quien lo carga que además busque el rubro
      // en una lista de ciento sesenta es trabajo que el modelo puede hacer.
      // Propone; quien carga confirma.
      const paraNova = rubrosObra.slice(0, 220).map(r => `${r.id}:${r.descripcion.slice(0, 60)}`).join(" | ");
      const content=[adjunto,{type:"text",text:'Lee esta factura de Ecuador. SOLO JSON, sin markdown: {"descripcion":"","proveedor":"","ruc":"","numero_factura":"","monto":0,"subtotal_0":0,"subtotal_5":0,"subtotal_15":0,"iva":0,"fecha":"YYYY-MM-DD","tipo":"factura|nota_venta|recibo|pasaje|nota_credito","rubro_id":null}. "tipo" es qué documento es: factura (electrónica o impresa, con RUC y clave de acceso), nota_venta (régimen simplificado o RIMPE, dice NOTA DE VENTA), recibo (un recibo simple o escrito a mano), pasaje (boleto aéreo) o nota_credito (devolución). "numero_factura" es el número impreso del documento (formato 001-001-000000123), si lo tiene. "monto" es el TOTAL a pagar. "fecha" es la de emisión. ' + FECHA_DEL_PAPEL + ' "subtotal_0", "subtotal_5" y "subtotal_15" son las bases sin IVA que el papel imprime para la tarifa 0%, 5% y 15%, ya con el descuento restado; "iva" es el IVA que imprime. Si el documento no cobra IVA (nota de venta, recibo), todo va en "subtotal_0" e "iva" es 0. "rubro_id" es el id del rubro de esta lista al que corresponde el gasto, o null si no estás seguro: null es una respuesta válida y es mejor que adivinar, porque un gasto cargado al rubro equivocado se descubre meses después. Rubros: ' + paraNova}];
      const res=await fetch("/api/nova",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:LECTURA,max_tokens:900,messages:[{role:"user",content}]})});
      if (!res.ok) { setNovaError(`NOVA no respondió (error ${res.status}). Llena los datos a mano.`); setNovaLeyendo(false); return; }
      const d=await res.json();
      if (d.error) { setNovaError("NOVA: "+(d.error.message||JSON.stringify(d.error))); setNovaLeyendo(false); return; }
      const texto=(textoDeNova(d)||"").replace(/```json|```/g,"").trim();
      let parsed=null;
      try { parsed=JSON.parse(texto); } catch { const m=texto.match(/\{[\s\S]*\}/); if(m) try{parsed=JSON.parse(m[0]);}catch{} }
      if (!parsed) { setNovaError("NOVA no pudo leer esta factura. Llena los datos a mano."); setNovaLeyendo(false); return; }
      setGastoForm(prev=>({...prev,
        descripcion:parsed.descripcion||prev.descripcion, proveedor:parsed.proveedor||prev.proveedor,
        ruc:parsed.ruc||prev.ruc, numero_factura:parsed.numero_factura||prev.numero_factura,
        monto:parsed.monto||prev.monto, fecha:parsed.fecha||prev.fecha, tipo:parsed.tipo||prev.tipo,
        // La base y el IVA del papel: si cuadran con el monto, van así al
        // control (basesDelPapel.js decide).
        desglose:{subtotal_0:parsed.subtotal_0, subtotal_5:parsed.subtotal_5, subtotal_15:parsed.subtotal_15, iva:parsed.iva}}));
      // EL RUBRO QUE PROPUSO, si existe de verdad y todavía no se eligió nada.
      // No pisa una elección hecha a mano: quien cargó el gasto sabe más que
      // el papel sobre para qué era.
      if (parsed.rubro_id && rubrosObra.some(r => r.id === Number(parsed.rubro_id))) {
        setRubrosGasto(prev => (prev.length ? prev : [{
          obra_rubro_id: Number(parsed.rubro_id), monto: Number(parsed.monto) || 0,
        }]));
      }
      await revisarDuplicadosGasto({ruc:parsed.ruc,numero_factura:parsed.numero_factura,proveedor:parsed.proveedor,monto:parsed.monto,fecha:parsed.fecha}, hash);
    } catch(e) { setNovaError("Error leyendo el archivo: "+e.message); }
    setNovaLeyendo(false);
  }

  async function handleFileSelect(e) {
    const original=e.target.files[0]; if(!original) return;
    // El hash va sobre el archivo original: es la identidad del documento.
    const h = await hashArchivo(original); setArchivoHash(h);
    const file = await comprimirImagen(original);
    setArchivoGasto(file);
    setPesoOriginal(original.size!==file.size ? `${pesoLegible(original.size)} → ${pesoLegible(file.size)}` : "");
    if(file.type.startsWith("image/")){setArchivoPreview(URL.createObjectURL(file));}else{setArchivoPreview(null);}
    await leerFacturaNOVA(file, h); e.target.value="";
  }

  // Misma detección que en Control de Obra: exacta, no interpretativa.
  async function revisarDuplicadosGasto(extra={}, hash=archivoHash) {
    if (!cajaActiva?.obra_id) return;
    const d = {...gastoForm, ...extra};
    if (!d.numero_factura && !d.proveedor && !hash) { setDupsGasto({exactos:[],posibles:[]}); return; }
    const r = await buscarDuplicados({ obraId:cajaActiva.obra_id, ruc:d.ruc, numeroFactura:d.numero_factura,
      razonSocial:d.proveedor, monto:d.monto, fecha:d.fecha, archivoHash:hash,
      // Al corregir un gasto, su propio documento en el control no es su duplicado.
      excluirId:gastoEditando?.obra_factura_id ?? null, excluirGastoId:gastoEditando?.id ?? null });
    setDupsGasto(r);
  }

  // UN SOLO GUARDADO A LA VEZ (Hernán, 16/12/2026: «en control salen dos
  // iguales»). Dos toques seguidos en «Guardar» pasaban los dos la revisión de
  // repetidas antes de que el primero terminara de grabar: así entraron cuatro
  // facturas dos veces, con un segundo de diferencia.
  const guardandoGasto = useRef(false);
  async function agregarGasto() {
    if (guardandoGasto.current) return false;
    guardandoGasto.current = true;
    try { return await agregarGastoUnaVez(); } finally { guardandoGasto.current = false; }
  }

  async function agregarGastoUnaVez() {
    if (!cajaActiva) return;
    if (!gastoForm.descripcion?.trim() || !Number(gastoForm.monto)) {
      setNovaError("Falta la descripción o el monto del gasto.");
      return false;
    }
    // LOS DUPLICADOS SE REVISAN AL GUARDAR, con lo que está escrito ahora.
    //
    // Antes se revisaban al leer el papel con NOVA o al salir del campo del
    // número. Un gasto cargado a mano —sin archivo— y guardado con un clic
    // entraba antes de que esa revisión terminara: así entró dos veces la
    // factura 753-003-000015663 de Tuti en la caja de Lizeth, con 50 minutos
    // de diferencia. Ahora la última palabra la tiene esta revisión.
    let dups = dupsGasto;
    if (cajaActiva.obra_id && (gastoForm.numero_factura || gastoForm.proveedor || archivoHash)) {
      dups = await buscarDuplicados({ obraId:cajaActiva.obra_id, ruc:gastoForm.ruc, numeroFactura:gastoForm.numero_factura,
        razonSocial:gastoForm.proveedor, monto:gastoForm.monto, fecha:gastoForm.fecha, archivoHash,
        excluirId:gastoEditando?.obra_factura_id ?? null, excluirGastoId:gastoEditando?.id ?? null });
      setDupsGasto(dups);
    }
    // UNA FACTURA NO SE CARGA DOS VECES (Hernán, 16/12/2026: «no se puede
    // ingresar facturas duplicadas desde caja chica, debería dar un error»).
    // Antes se guardaba igual explicando por qué; ahora no se guarda.
    if (dups.exactos.length) {
      const ya = dups.exactos[0];
      setNovaError(`Esta factura ya está cargada en la obra${ya.numero_factura ? ` (N° ${ya.numero_factura}` : " ("}`
        + `${ya.subido_por_nombre ? `, la cargó ${ya.subido_por_nombre}` : ""}${ya.fecha ? `, del ${ya.fecha}` : ""}). No se puede cargar dos veces.`
        + " Si es otra factura, revisá el número.");
      return false;
    }
    // DE QUÉ PEDIDO DE COMPRAS ES. Con uno solo del mismo proveedor y el mismo
    // monto, es ese. Si hay con qué dudar, no se guarda hasta que alguien
    // conteste: una pregunta que se puede saltear es la alerta de después.
    const delPedido = gastoEditando ? { pedidoId: null, falta: false }
      : queHacerConElPedido(pedidoDelDocumento(docDelGasto,
        { solicitudes: pedidosObra.pedidos, adjuntos: pedidosObra.adjuntos }), pedidoElegido);
    if (delPedido.falta) {
      setNovaError("Hay un pedido de Órdenes de compra que puede ser el de este gasto. Elegilo abajo, o marcá que es un documento suelto.");
      return false;
    }
    // LO REPARTIDO ENTRE RUBROS NO PUEDE SUMAR MÁS QUE EL GASTO. Un gasto de
    // $89,85 con $60 a un rubro y $60 a otro entraba al control con $120
    // asignados. Se mira acá, antes de subir la foto y de escribir nada.
    //
    // Y EL TÍTULO NO LLEVA EL PESO, SOLO SUS RUBROS (Hernán, 15/11/2026): una
    // agrupación con un solo rubro va a ese rubro; una con varios no se guarda
    // hasta que se elija a cuál va. Acá no se ven presupuestos, así que no se
    // reparte por lo que pesa cada uno.
    const { seleccion: elegidos, faltaElegir } = agrupacionesDeCaja(rubrosGasto, rubrosObra);
    if (faltaElegir.length) {
      setNovaError(`La agrupación elegida tiene ${faltaElegir[0].cuantos} rubros: elegí a cuál va el gasto, en «¿Contra qué va este gasto?».`);
      return false;
    }
    const pasado = avisoDeSobra(repartoDelGasto(elegidos, gastoForm.monto), gastoForm.monto, "el gasto");
    if (pasado) { setNovaError(pasado); return false; }
    setUploading(true);
    let archivoUrl=null, archivoNombre=null;
    if (archivoGasto) {
      const safeName=archivoGasto.name.replace(/[^a-zA-Z0-9._-]/g,"_");
      const path=`caja-${cajaActiva.id}/${Date.now()}-${safeName}`;
      const{ruta,error}=await subirArchivo(path,archivoGasto);
      if(!error){archivoUrl=ruta;archivoNombre=archivoGasto.name;}
      else setNovaError("No se pudo subir la foto (el gasto igual se guarda): "+error.message);
    }
    // UNA NOTA DE CRÉDITO RESTA, Y EL SIGNO NO SE LO PEDIMOS A NADIE.
    //
    // Quien la carga escribe el monto como está impreso en el papel —positivo—
    // y el sistema le pone el menos. Pedirle que escriba un signo es garantizar
    // que algún día alguien lo olvide, y ese error no se ve: la caja queda
    // cuadrando al revés y recién se descubre al cerrarla.
    //
    // Y UN MONTO NEGATIVO YA ES UNA DEVOLUCIÓN, aunque el tipo diga otra cosa.
    // NOVA lee la nota de crédito del proveedor y devuelve el monto en
    // negativo, que es lo correcto; el `Math.abs` lo daba vuelta y el gasto
    // entraba sumando. Pasó: una nota de crédito de $99,97 cargada como
    // gasto de $99,97 —200 dólares de diferencia contra la realidad—, y el
    // menos sobrevivía solo en el rubro, así que la factura quedó mostrando
    // "$199,94 sin asignar", un número que no existe en ningún papel.
    const devuelve = gastoForm.tipo === "nota_credito" || Number(gastoForm.monto) < 0;
    const monto = (devuelve ? -1 : 1) * Math.abs(Number(gastoForm.monto));
    // El tipo tiene que decir lo que el monto hace: si no, el renglón no
    // muestra DEVOLUCIÓN y nadie entiende por qué esa compra resta.
    const tipoGasto = devuelve ? "nota_credito" : gastoForm.tipo;
    // Lo que apunta a algo: un rubro exacto o una agrupación entera. Antes
    // solo se miraba la agrupación, así que elegir el rubro exacto no servía
    // de nada —se guardaba en la pantalla y se perdía al grabar.
    //
    // Y CUÁNTO VA A CADA UNO SE DECIDE ACÁ, AL GRABAR. El renglón guardaba el
    // monto que el documento tenía en el momento de elegir el rubro: cero, si
    // todavía no estaba leído. Lo que vale cero no se guardaba, y el gasto
    // entraba al control sin rubro y sin un solo aviso. La regla vive en
    // repartoDelGasto.js: un solo rubro se lleva el documento entero.
    const conRubros = repartoDelGasto(elegidos, gastoForm.monto);
    let errorDeRubro = null;
    let errorDePedido = null;
    // LO QUE SE CARGA AL RUBRO TIENE EL SIGNO DEL DOCUMENTO, SIEMPRE.
    //
    // Se guardaba tal como estaba escrito en el renglón. Si el documento era
    // una devolución y el renglón no, la factura decía una cosa y los rubros
    // otra, y la resta "monto − asignado" daba el doble. El signo lo manda el
    // documento: una nota de crédito descarga el rubro, una factura lo carga.
    //
    // Y UNA ADICIÓN DE UNA ORDEN DE CAMBIO POR APROBAR (Hernán, 23/12/2026):
    // sin rubro ni agrupación hasta que se apruebe (migración 236). La columna
    // va solo si hay una: todas las filas de un lote llevan las mismas
    // columnas, y así lo demás se guarda igual que antes.
    const esPartida = r => !r.obra_rubro_id && r.obra_actividad_id == null && !!r.orden_cambio_linea_id;
    const conPartida = conRubros.some(esPartida);
    const aAsignacion = (facturaId, r) => ({
      factura_id: facturaId,
      obra_rubro_id: r.obra_rubro_id ?? null,
      obra_actividad_id: r.obra_rubro_id ? null : (r.obra_actividad_id ?? null),
      ...(conPartida ? { orden_cambio_linea_id: esPartida(r) ? Number(r.orden_cambio_linea_id) : null } : {}),
      monto: (devuelve ? -1 : 1) * Math.abs(Number(r.monto) || 0),
    });

    // ── Corregir uno que ya estaba ───────────────────────────────────────
    if (gastoEditando) {
      const campos = {
        descripcion:gastoForm.descripcion, proveedor:gastoForm.proveedor,
        ruc:gastoForm.ruc||null, numero_factura:gastoForm.numero_factura||null, monto,
        fecha:gastoForm.fecha, tipo:tipoGasto, notas:gastoForm.notas,
        ...(archivoUrl?{archivo_url:archivoUrl, archivo_nombre:archivoNombre}:{}),
        // CORREGIDO VUELVE A LA FILA, no queda devuelto para siempre. El que
        // lo devolvió tiene que volver a mirarlo: para eso vuelve a quedar
        // pendiente, con el motivo ya borrado.
        ...(gastoEditando.estado === "devuelto"
          ? { estado: "pendiente", devuelto_motivo: null }
          : {}),
        // Lo pagado con vales se vuelve a escribir entero: si se sacó, queda
        // en cero y el gasto vuelve a salir todo de la caja.
        pagado_con_nota: totalConVale() || null,
        nota_credito_id: valeRenglones()[0]?.nota_credito_id ?? null,
      };
      const {error:errEdit}=await supabase.from("cajas_gastos").update(campos).eq("id",gastoEditando.id);
      // Corregir el monto de un gasto que ya está dentro de un cierre mueve el
      // total de ese cierre: si no se vuelve a sumar, queda diciendo el viejo.
      if (!errEdit && gastoEditando.cierre_id) await recalcularCierre(gastoEditando.cierre_id);
      if (errEdit) { setNovaError("No se pudo guardar la corrección: "+errEdit.message); setUploading(false); return false; }
      // LA HUELLA DEL CAMBIO, en la historia de la TR (migración 204): qué se
      // corrigió, de qué a qué, y quién.
      const cambiosDelGasto = queCambio(gastoEditando, campos, CAMPOS_DE_GASTO);
      if (cambiosDelGasto.length) {
        await anotarCambio({ tr: gastoEditando.tr, facturaId: gastoEditando.obra_factura_id, tabla: "cajas_gastos", filaId: gastoEditando.id,
          que: "Se corrigió el gasto de caja chica", nota: enUnaLinea(cambiosDelGasto), quien: currentUser });
      }

      // Corregido, lo devuelto vuelve al control; sus pagos se rehacen abajo.
      if (gastoEditando.estado === "devuelto") {
        const quedo = await volverAlControl(gastoEditando);
        if (quedo) setNovaError(quedo);
      }
      // Su copia en el control de obra tiene que decir lo mismo: si no, la
      // planilla sigue con el monto viejo y nadie entiende por qué no cuadra.
      if (gastoEditando.obra_factura_id) {
        await supabase.from("obra_facturas").update({
          fecha:gastoForm.fecha, razon_social:gastoForm.proveedor||null, ruc:gastoForm.ruc||null,
          numero_factura:gastoForm.numero_factura||null, detalle:gastoForm.descripcion,
          justificacion:gastoForm.notas||null, total:monto,
          ...basesAlCorregir(gastoForm.desglose, monto, gastoEditando.monto),
          clase:claseDeGasto(tipoGasto),
          ...(archivoUrl?{archivo_url:archivoUrl, archivo_nombre:archivoNombre}:{}),
        }).eq("id",gastoEditando.obra_factura_id);
        const filasNuevas = conRubros
          .map(r=>aAsignacion(gastoEditando.obra_factura_id, r))
          .filter(f=>f.monto!==0);
        if (filasNuevas.length) {
          // SE GUARDA Y SE COMPRUEBA. Nadie miraba si esto había entrado: si
          // fallaba, el rubro anterior ya estaba borrado y el nuevo no existía.
          const {error:eBorrar} = await supabase.from("obra_asignaciones").delete().eq("factura_id",gastoEditando.obra_factura_id);
          const {error:eRubro} = eBorrar ? {error:eBorrar}
            : await supabase.from("obra_asignaciones").insert(filasNuevas);
          if (eRubro) errorDeRubro = eRubro.message;
        } else {
          // SI NO SE TOCARON LOS RUBROS, AL MENOS QUE NO CONTRADIGAN AL
          // DOCUMENTO. Corregir un gasto a devolución dejaba las asignaciones
          // con el signo viejo: la factura restando y el rubro sumando, que
          // es exactamente el descuadre que apareció.
          const {data:ya} = await supabase.from("obra_asignaciones")
            .select("id,monto").eq("factura_id",gastoEditando.obra_factura_id);
          // Y SI CAMBIÓ EL MONTO, TAMBIÉN. Corregir $4,90 a $3,90 dejaba el
          // rubro cargado con los $4,90 viejos: el control contaba un dólar
          // que la factura no dice, y "asignado" pasaba a ser más grande que
          // el documento. Con una sola asignación se sabe cuánto va —todo—;
          // repartido entre varios rubros no se sabe a cuál sacarle, y eso lo
          // decide quien revisa, con el aviso de "sin asignar" delante.
          if ((ya||[]).length === 1 && Number(ya[0].monto) !== monto) {
            await supabase.from("obra_asignaciones").update({monto}).eq("id",ya[0].id);
          } else {
            for (const a of ya||[]) {
              const m = (devuelve?-1:1) * Math.abs(Number(a.monto)||0);
              if (m !== Number(a.monto)) await supabase.from("obra_asignaciones").update({monto:m}).eq("id",a.id);
            }
          }
        }
        // El pago de caja chica vale lo que vale el documento. Sin esto, la
        // factura quedaba corregida y el pago seguía diciendo el monto viejo:
        // Proveedores mostraba una diferencia que no existía.
        //
        // SE BUSCA POR FACTURA, NO POR LA REFERENCIA. La referencia cambió de
        // forma con el tiempo —las viejas dicen "CAJA" y las nuevas
        // "CAJA-9"—, así que exigirla hacía que la corrección no encontrara
        // el pago y lo dejara diciendo el monto viejo. Una factura de caja
        // chica tiene un pago y es el suyo.
        if (devuelve) {
          // Si se corrige a devolución, el pago que se había registrado deja
          // de existir: no salió plata, volvió.
          await supabase.from("obra_pagos").delete()
            .eq("factura_id",gastoEditando.obra_factura_id);
        } else {
          // SE REHACEN LOS DOS. Cambiar con qué vale se pagó no es corregir
          // un monto: es otra forma de pago, y dejar el pago viejo al lado
          // del nuevo deja la factura pagada dos veces.
          await supabase.from("obra_pagos").delete().eq("factura_id",gastoEditando.obra_factura_id);
          const errPagos = await registrarPagos(gastoEditando.obra_factura_id, monto);
          if (errPagos) setNovaError("La corrección se guardó, pero los pagos no: " + errPagos);
        }
      }

      // El saldo se vuelve a sumar de las filas que hay en la base, no de lo
      // que esta pantalla tiene en memoria: es la única cifra que cualquiera
      // puede verificar contando los papeles.
      // LA LISTA SE VUELVE A LEER DE LA BASE, CON SUS RUBROS. Se actualizaba
      // solo el gasto en memoria y el rubro no se volvía a leer: recién
      // grabado, el renglón seguía diciendo "sin rubro todavía", y quien lo
      // había asignado lo asignaba de nuevo creyendo que no había entrado.
      await fetchGastos(cajaActiva.id);
      await recalcularSaldos(cajaActiva.id);
      if (errorDeRubro) window.alert("El gasto se corrigió, pero el rubro no se pudo guardar: " + errorDeRubro);
      setGastoEditando(null);
      setGastoForm({descripcion:"",proveedor:"",ruc:"",numero_factura:"",monto:"",fecha:new Date().toISOString().split("T")[0],tipo:"factura",notas:"",presupuesto_id:""});
      setDupsGasto({exactos:[],posibles:[]}); setDupJustificacion(""); setArchivoHash(null); setNovaError("");
      setRubrosGasto([]); setArchivoGasto(null); setArchivoPreview(null); fetchCajas();
      setUploading(false);
      return true;
    }

    const{data,error:errGasto}=await supabase.from("cajas_gastos").insert({
      caja_id:cajaActiva.id,descripcion:gastoForm.descripcion,proveedor:gastoForm.proveedor,ruc:gastoForm.ruc||null,numero_factura:gastoForm.numero_factura||null,monto,
      ...conValeCampos(),
      proyecto_nombre:cajaActiva.proyecto_nombre,fecha:gastoForm.fecha,
      tipo:tipoGasto,archivo_url:archivoUrl,archivo_nombre:archivoNombre,notas:gastoForm.notas,
      subido_por:currentUser.id,subido_por_nombre:currentUser.name
    }).select().single();

    if (errGasto || !data) {
      setNovaError("No se pudo guardar el gasto: " + (errGasto?.message || "respuesta vacía de la base de datos"));
      setUploading(false);
      return false;
    }

    {
      // El gasto entra al control de la obra como factura "por asignar":
      // nadie le pone rubro desde el celular, se asigna después en Control de Obra.
      if (cajaActiva.obra_id) {
        const {data:planillaAbierta} = await supabase.from("planillas")
          .select("id").eq("obra_id",cajaActiva.obra_id).eq("estado","abierta")
          .order("numero",{ascending:false}).limit(1).maybeSingle();
        const {data:facturaObra, error:errObra} = await supabase.from("obra_facturas").insert({
          obra_id:cajaActiva.obra_id, planilla_id:planillaAbierta?.id||null,
          fecha:gastoForm.fecha, tipo_documento:devuelve ? "NOTA DE CREDITO" : (gastoForm.tipo||"factura").toUpperCase(),
          // QUÉ DOCUMENTO ES, con la misma palabra que usa Control de Obra.
          // Sin esto todo gasto de caja chica entraba como "factura", aunque
          // fuera un recibo o un pasaje.
          clase:devuelve ? "nota_credito" : claseDeGasto(gastoForm.tipo),
          razon_social:gastoForm.proveedor||null, ruc:gastoForm.ruc||null,
          numero_factura:gastoForm.numero_factura||null, archivo_hash:archivoHash||null,
          duplicado_de:dups.exactos[0]?.id||null,
          duplicado_justificacion:dups.exactos.length?dupJustificacion.trim():null,
          detalle:gastoForm.descripcion,
          justificacion:gastoForm.notas||null, total:monto,
          // LA BASE Y EL IVA, LOS DEL PAPEL. Antes todo el monto entraba como
          // base 15% con el IVA en cero.
          ...basesAlGuardar(gastoForm.desglose, monto),
          tipo:"material", archivo_url:archivoUrl, archivo_nombre:archivoNombre,
          origen:"caja_chica", caja_gasto_id:data.id,
          subido_por:currentUser.id, subido_por_nombre:currentUser.name
        }).select().single();
        if (facturaObra) {
          await supabase.from("cajas_gastos").update({obra_factura_id:facturaObra.id}).eq("id",data.id);
          // QUÉ SE COMPRÓ, para la bodega. La lectura de arriba saca solo el
          // total; los renglones se piden aparte y sin esperar: quien carga
          // está en la obra con el celular y no tiene por qué quedarse mirando.
          // Si falla, queda para "leer las que faltan" en Control de Obra.
          if (archivoGasto) leerRenglones(facturaObra, archivoGasto).catch(()=>{});
          // UN GASTO DE CAJA CHICA YA ESTÁ PAGADO, Y HAY QUE DECIRLO.
          //
          // Esto es lo que es una caja chica: alguien compró y pagó en el
          // momento, de su plata o de la plata de la caja. El proveedor cobró
          // y se fue. Pero al control entraba como una factura más —sin ningún
          // pago registrado— y entonces Proveedores la mostraba "Sin pagar" y
          // la sumaba a lo que le debemos a ese proveedor. Una deuda que no
          // existe, que se arrastra hasta que alguien la ve, y que en el peor
          // caso se paga dos veces.
          //
          // El pago se registra acá y no al aprobar: la plata salió cuando se
          // compró, no cuando administración lo revisó. Aprobar es controlar
          // que el gasto corresponda, no pagarlo.
          // UNA NOTA DE CRÉDITO NO ES UN PAGO. Es plata que vuelve: no hay
          // salida que registrar, y la base ni siquiera acepta un pago en
          // negativo. Lo que la devolución hace es bajar el gasto, y eso ya
          // lo hace la factura con su monto negativo.
          //
          // Y LO PAGADO CON UN VALE SE REGISTRA CONTRA EL VALE, no contra la
          // caja: esa plata no salió del bolsillo del responsable, salió de
          // un crédito que el proveedor nos debía. Son dos pagos y la factura
          // queda saldada igual.
          const errPago = devuelve ? null : await registrarPagos(facturaObra.id, monto);
          if (errPago) setNovaError("El gasto entró al control, pero no quedó marcado como pagado: " + errPago);
          // Lo que eligió quien cargó el gasto entra como asignación real.
          const filas = conRubros
            .map(r=>aAsignacion(facturaObra.id, r))
            .filter(f=>f.monto!==0);
          if (filas.length) {
            const {error:eRubro} = await supabase.from("obra_asignaciones").insert(filas);
            if (eRubro) errorDeRubro = eRubro.message;
          }
          // ENGANCHAR EL PEDIDO, igual que «Es esta» en Alertas: deja de
          // contar como comprometido, pasa a «comprada» y se le avisa a quien
          // lo pidió. Va después de los rubros: si quien cargó no eligió
          // ninguno, el gasto toma el del pedido.
          if (delPedido.pedidoId != null && !devuelve) {
            const pedido = pedidosObra.pedidos.find(p => String(p.id) === String(delPedido.pedidoId));
            const r = pedido ? await engancharYPonerAlDia(pedido, { id:facturaObra.id, obra_id:cajaActiva.obra_id, total:monto,
              numero_factura:gastoForm.numero_factura||null, razon_social:gastoForm.proveedor||null,
              clase:claseDeGasto(gastoForm.tipo) }, currentUser) : null;
            if (r?.error) errorDePedido = typeof r.error === "string" ? r.error : (r.error.message || "error");
          }
        }
        else if (errObra) setNovaError("El gasto se guardó, pero no entró al control de la obra: " + errObra.message);
      }
      // SE VUELVE A LEER LA CAJA ENTERA. Poniendo en la lista la fila recién
      // insertada, el gasto aparecía sin su factura del control —se la ata un
      // paso después— y decía "No está en Control de Obra" y "sin rubro" de un
      // gasto que tenía las dos cosas.
      await fetchGastos(cajaActiva.id);
      if (errorDeRubro) window.alert("El gasto entró al control, pero el rubro no se pudo guardar: " + errorDeRubro);
      if (errorDePedido) window.alert("El gasto entró al control, pero no se pudo enganchar al pedido de Órdenes de compra: " + errorDePedido
        + "\n\nQueda para engancharlo desde Alertas, en Control de Obra.");
      // El pedido que se enganchó ya no está entre los que esperan documento.
      setPedidoElegido(undefined);
      if (cajaActiva.obra_id) pedidosParaEnganchar(cajaActiva.obra_id, cajaActiva.lead_id ?? undefined).then(setPedidosObra).catch(() => {});
      // Sumando de a uno sobre el saldo anterior, cualquier gasto que después
      // se borre queda adentro para siempre: la caja decía $1.325,40 sobre
      // gastos que sumaban $1.225,43. Se vuelve a sumar lo que hay.
      const saldos = await recalcularSaldos(cajaActiva.id);
      setGastoForm({descripcion:"",proveedor:"",ruc:"",numero_factura:"",monto:"",fecha:new Date().toISOString().split("T")[0],tipo:"factura",notas:"",presupuesto_id:""});
      setDupsGasto({exactos:[],posibles:[]}); setDupJustificacion(""); setArchivoHash(null); setNovaError("");
      setRubrosGasto([]); setConVale({});
      setArchivoGasto(null);setArchivoPreview(null);fetchCajas();
      const disponible = saldos?.saldo_disponible ?? 0;
      if(disponible<=(cajaActiva.limite_alerta||50)) await avisarReposicion(disponible);
    }
    setUploading(false);
    return true;
  }

  /**
   * DEVOLVER UN GASTO MAL CARGADO.
   *
   * Administración tenía dos salidas y las dos eran malas: aprobar algo que
   * está mal —la foto ilegible, el proveedor equivocado, el monto que no es
   * el del papel— o dejarlo pendiente para siempre, sin que quien lo cargó se
   * entere de por qué. Devolverlo es la tercera, y es la que se usa en la
   * obra: vuelve con el motivo escrito y no se da por bueno hasta que lo
   * corrijan.
   *
   * El gasto no desaparece mientras tanto: la plata salió igual. Lo que queda
   * en duda es el documento, no la salida.
   */
  async function devolverGasto(g) {
    const motivo = window.prompt(
      `¿Por qué se devuelve este gasto?\n\n${g.descripcion || ""} · $${fmt(g.monto)}\n\n`
      + "Lo va a leer quien lo cargó, y es lo único que va a tener para arreglarlo.");
    if (motivo === null) return;
    if (!motivo.trim()) { alert("Sin motivo no se devuelve: quien lo cargó no sabría qué corregir."); return; }
    const { error } = await supabase.from("cajas_gastos").update({
      estado: "devuelto", devuelto_motivo: motivo.trim(),
      devuelto_por: currentUser.id, devuelto_nombre: currentUser.name,
      devuelto_at: new Date().toISOString(),
    }).eq("id", g.id);
    if (error) {
      alert(/column|schema cache/i.test(error.message)
        ? "Falta correr la migración 127 en Supabase para poder devolver gastos."
        : "No se pudo devolver: " + error.message);
      return;
    }
    setGastos(prev => prev.map(x => x.id === g.id
      ? { ...x, estado: "devuelto", devuelto_motivo: motivo.trim(), devuelto_nombre: currentUser.name }
      : x));
    const quedo = await sacarDelControl(g, motivo.trim());
    if (quedo) alert(quedo);
  }

  /**
   * LO DEVUELTO SALE DEL CONTROL (Hernán, 16/12/2026: «cuando se devuelva una
   * factura ingresada desde caja chica, se debe borrar también del control»).
   * Se anula —deja de sumar en todos lados, y queda tachada con su motivo— y
   * se le quita su pago de caja chica. No se borra: cuando se corrige y vuelve,
   * o se aprueba así, vuelve a contar con su pago (volverAlControl).
   * En una planilla cerrada no se toca. @returns null o lo que hay que avisar
   */
  async function sacarDelControl(g, motivo) {
    if (!g.obra_factura_id) return null;
    const { data: f } = await supabase.from("obra_facturas")
      .select("id,tr,total,numero_factura,razon_social,planilla_id,anulada_at").eq("id", g.obra_factura_id).maybeSingle();
    if (!f || f.anulada_at) return null;
    if (f.planilla_id) {
      const { data: pl } = await supabase.from("planillas").select("numero,estado").eq("id", f.planilla_id).maybeSingle();
      if (pl?.estado === "cerrada") return `El gasto quedó devuelto, pero su factura está en la planilla N° ${pl.numero ?? ""}, que está cerrada: sigue en el control. Para sacarla hay que reabrir la planilla.`;
    }
    const r = await anularFactura(f, `Devuelto en caja chica: ${motivo}`, currentUser);
    if (r.error) return `El gasto quedó devuelto, pero su factura sigue en el control: ${r.error}`;
    await supabase.from("obra_pagos").delete().eq("factura_id", f.id);
    return null;
  }

  /**
   * El gasto devuelto que vuelve —corregido, o aprobado así—: su factura
   * vuelve a contar en el control. Con `conPago`, también su pago de caja
   * chica, sacado del gasto como quedó guardado (al corregir, los pagos se
   * rehacen con lo corregido).
   */
  async function volverAlControl(g, { conPago = false } = {}) {
    if (!g?.obra_factura_id) return null;
    const { data: f } = await supabase.from("obra_facturas")
      .select("id,tr,obra_id,anulada_at,anulada_motivo").eq("id", g.obra_factura_id).maybeSingle();
    if (!f?.anulada_at || !/^Devuelto en caja chica/.test(f.anulada_motivo || "")) return null;
    const r = await reactivarFactura(f, currentUser);
    if (r.error) return `Su factura no volvió al control: ${r.error}`;
    const total = Number(g.monto) || 0;
    if (!conPago || total <= 0) return null;
    const conVale = g.nota_credito_id ? Math.min(Number(g.pagado_con_nota) || 0, total) : 0;
    const efectivo = Math.round((total - conVale) * 100) / 100;
    const base = { obra_id: f.obra_id, factura_id: f.id, fecha: g.fecha, registrado_por: currentUser.id, registrado_nombre: currentUser.name };
    const pagos = [];
    if (efectivo > 0.004) pagos.push({ ...base, monto: efectivo,
      nota: `Pagado de caja chica${cajaActiva?.nombre ? ` «${cajaActiva.nombre}»` : ""}`, referencia: `CAJA-${g.caja_id}` });
    if (conVale > 0.004) pagos.push({ ...base, monto: conVale, forma: "nota de crédito", nota_credito_id: g.nota_credito_id, nota: "Pagado con nota de crédito" });
    if (!pagos.length) return null;
    const { error } = await supabase.from("obra_pagos").insert(pagos);
    return error ? `Su factura volvió al control, pero su pago no: ${error.message}` : null;
  }

  async function aprobarGasto(id) {
    const antes = gastos.find(g => g.id === id);
    await supabase.from("cajas_gastos").update({estado:"aprobado",aprobado_por:currentUser.id,aprobado_por_nombre:currentUser.name,devuelto_motivo:null}).eq("id",id);
    setGastos(prev=>prev.map(g=>g.id===id?{...g,estado:"aprobado",devuelto_motivo:null}:g));
    // Aprobado tal como estaba: lo devuelto vuelve al control, con su pago.
    if (antes?.estado === "devuelto") {
      const quedo = await volverAlControl(antes, { conPago: true });
      if (quedo) alert(quedo);
    }
  }

  const cajaValida = !!nuevaCajaForm.responsable_id && (!!nuevaCajaForm.obra_id || !!nuevaCajaForm.proyecto_nombre?.trim());
  const saldoColor=c=>c>(cajaActiva?.limite_alerta||50)*2?"var(--success)":c>(cajaActiva?.limite_alerta||50)?"var(--warning)":"var(--danger)";

  // Lo que se ve: la vuelta abierta —o la cerrada que se esté mirando—, por
  // fecha, el más nuevo arriba.
  const partes = partesDeLaVuelta(gastos, sinCierres ? null
    : proponerCierre({ anticipos, gastos, cierres, hasta: cerrando?.hasta || null }));
  const enParte = !viendoCierre && parte && partes[parte] ? new Set(partes[parte].map(g => g.id)) : null;
  // Los devueltos se buscan en toda la caja: el que se devolvió después de
  // cerrada su vuelta quedó adentro de ese cierre.
  const deDonde = !viendoCierre && parte === "devueltos" ? gastos : deLaVuelta(gastos, viendoCierre);
  const gastosALaVista = porFecha(deDonde.filter(g => !enParte || enParte.has(g.id)));
  // Tocar un número del aviso: la lista muestra esos, y se baja hasta ella.
  const mostrar = k => {
    setViendoCierre(null); setParte(k);
    setTimeout(() => listaRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };
  const chipParte = (k, n, color, activo) => (
    <button key={k} onClick={() => (activo ? setParte(null) : mostrar(k))}
      style={{border:`1px solid ${activo ? color : "var(--border)"}`, background: activo ? color : "#fff", color: activo ? "#fff" : color,
        borderRadius:14, padding:"3px 10px", fontSize:11.5, fontWeight:600, cursor:"pointer", fontFamily:"inherit", whiteSpace:"nowrap"}}>
      {NOMBRE_DE_PARTE[k]} {n}
    </button>
  );
  const COLOR_PARTE = { porRendir:"var(--ink)", sinAprobar:"var(--warning)", devueltos:"var(--danger)", entran:"var(--brand)", quedan:"var(--muted)" };
  const cierreMirado = viendoCierre ? cierres.find(c => String(c.id) === String(viendoCierre)) : null;
  // También por código: «TR52», «ODC6», «PL2».
  const codigosBuscados = codigosEnLaBusqueda(buscaGasto?.texto);
  const gastosFiltrados = codigosBuscados
    ? filtrarGastos(gastosALaVista.filter(g => esLaBuscada(trazas[g.id], codigosBuscados, trUnidasMapa)), { ...buscaGasto, texto: codigosBuscados.resto }, ["proveedor", "descripcion", "numero_factura", "ruc", "notas"])
    : filtrarGastos(gastosALaVista, buscaGasto, ["proveedor", "descripcion", "numero_factura", "ruc", "notas"]);

  return(
    <div style={{fontFamily:"var(--font)"}}>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:16,flexWrap:"wrap",gap:8}}>
        <div style={{fontSize:17,fontWeight:700,color:"var(--ink)"}}>
          {subVista==="lista"?"Caja Chica":subVista==="nueva"?"Nueva caja":subVista==="gasto"?(gastoEditando?"Corregir gasto":"Nuevo gasto"):subVista==="anticipo"?"Anticipo":subVista==="reporte"?"Reporte":`${cajaActiva?.proyecto_nombre} — ${cajaActiva?.responsable_nombre}`}
        </div>
        <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
          {subVista!=="lista"&&<button onClick={()=>{setGastoEditando(null);setSubVista(subVista==="reporte"?"detalle":"lista");}} style={{background:"var(--neutral-soft)",border:"none",borderRadius:8,padding:"7px 12px",color:"var(--ink-soft)",fontSize:12,cursor:"pointer"}}>← Volver</button>}
          {subVista==="lista"&&admin&&<button onClick={()=>setSubVista("nueva")} style={{background:"var(--brand)",border:"none",borderRadius:8,padding:"7px 12px",color:"#fff",fontSize:12,fontWeight:600,cursor:"pointer"}}>+ Nueva caja</button>}
          {subVista==="detalle"&&administra&&cajaActiva&&(
            <button onClick={()=>setEditandoCaja({...cajaActiva})} title="Corregir el proyecto, el responsable o el límite"
              style={{background:"transparent",border:"1px solid var(--border)",borderRadius:8,padding:"7px 10px",color:"var(--ink-soft)",fontSize:12,cursor:"pointer",display:"flex",alignItems:"center",gap:5}}>
              ✎ Corregir caja
            </button>
          )}
          {subVista==="detalle"&&administra&&cajaActiva&&(
            <button onClick={()=>setBorrarCaja(cajaActiva)} title="Borrar esta caja chica"
              style={{background:"transparent",border:"1px solid var(--border)",borderRadius:8,padding:"7px 10px",color:"var(--danger)",fontSize:12,cursor:"pointer",display:"flex",alignItems:"center",gap:5}}>
              <Trash2 size={13}/> Borrar caja
            </button>
          )}
          {subVista==="detalle"&&<>
            {admin&&<button onClick={()=>setSubVista("anticipo")} style={{background:"#7C3AED",border:"none",borderRadius:8,padding:"7px 12px",color:"#fff",fontSize:12,fontWeight:600,cursor:"pointer"}}>+ Anticipo</button>}
            <button onClick={()=>setSubVista("gasto")} style={{background:"var(--brand)",border:"none",borderRadius:8,padding:"7px 12px",color:"#fff",fontSize:12,fontWeight:600,cursor:"pointer"}}>+ Gasto</button>
            <button onClick={()=>{setReporteDeCierre(null);setReporteDeDevueltos(false);setSubVista("reporte");}} style={{background:"var(--neutral-soft)",border:"none",borderRadius:8,padding:"7px 12px",color:"var(--ink-soft)",fontSize:12,fontWeight:600,cursor:"pointer"}}>Reporte</button>
          </>}
        </div>
      </div>

      {subVista==="reporte"&&cajaActiva&&(
        <ReporteCaja key={reporteDeCierre||(reporteDeDevueltos?"devueltos":"periodo")} caja={cajaActiva} gastos={gastos} anticipos={anticipos} cierres={cierres} usuarios={users} trazas={trazas}
          cierreInicial={reporteDeCierre} modoInicial={reporteDeDevueltos?"devueltos":null}/>
      )}

      {borrarCaja&&(
        <ConfirmarBorrado
          titulo="Borrar esta caja chica"
          nombre={borrarCaja.proyecto_nombre}
          revisar={()=>revisarCaja(borrarCaja)}
          borrar={()=>ejecutarBorradoCaja(borrarCaja)}
          onCancelar={()=>setBorrarCaja(null)}
          onBorrado={()=>{setBorrarCaja(null);setCajaActiva(null);setSubVista("lista");fetchCajas();}}
        />
      )}

      {subVista==="lista"&&(
        <div>
          {/* En todas las cajas a la vez: RUC, factura, local (Hernán, 28/11/2026). */}
          {cajasVisibles.length>0&&<BuscarEnCajas cajas={cajasVisibles}
            onAbrir={c=>{setCajaActiva(c);fetchGastos(c.id);fetchAnticipos(c.id);fetchCierres(c.id);setSubVista("detalle");}} />}
          {cajasVisibles.length===0?<div style={{textAlign:"center",padding:"60px 0",color:"var(--muted)",fontSize:13,lineHeight:1.6}}>
            <div style={{fontSize:40,marginBottom:12}}>💰</div>
            {cajas.length>0
              ? <>Hay cajas chicas, pero ninguna es tuya ni de tus proyectos.<br/>
                  <span style={{fontSize:12}}>En Ajustes → Proyectos, “¿Qué ve esta persona?” dice por qué.</span></>
              : "Sin cajas chicas."}
          </div>
          :cajasVisibles.map(c=>(
            <div key={c.id} onClick={()=>{setCajaActiva(c);fetchGastos(c.id);fetchAnticipos(c.id);fetchCierres(c.id);setSubVista("detalle");}}
              style={{background:"#fff",border:"1px solid var(--border)",borderRadius:10,padding:"14px 16px",marginBottom:8,cursor:"pointer"}}
              onMouseEnter={e=>e.currentTarget.style.borderColor="var(--brand)"} onMouseLeave={e=>e.currentTarget.style.borderColor="var(--border)"}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                <div><div style={{fontWeight:600,color:"var(--ink)",fontSize:14}}>{c.proyecto_nombre}</div>
                  <div style={{fontSize:12,color:"var(--ink-soft)",marginTop:2}}>🏗 {c.responsable_nombre}</div></div>
                <div style={{display:"flex",alignItems:"center",gap:12}}>
                  <div style={{textAlign:"right"}}>
                    <div style={{fontSize:10,color:"var(--ink-soft)"}}>Saldo disponible</div>
                    <div style={{fontWeight:700,fontSize:18,color:saldoColor(c.saldo_disponible)}}>${fmt(c.saldo_disponible)}</div>
                    <div style={{fontSize:10,color:"var(--muted)"}}>de ${fmt(c.saldo_total)}</div>
                  </div>
                  {administra&&(
                    <button onClick={e=>{e.stopPropagation();setBorrarCaja(c);}} title="Borrar esta caja"
                      style={{background:"transparent",border:"1px solid var(--border)",borderRadius:8,padding:"6px 7px",color:"var(--muted)",cursor:"pointer",display:"flex"}}>
                      <Trash2 size={13}/>
                    </button>
                  )}
                </div>
              </div>
              <div style={{marginTop:8,background:"var(--neutral-soft)",borderRadius:4,height:5}}>
                <div style={{background:saldoColor(c.saldo_disponible),height:5,borderRadius:4,width:`${Math.min(100,(c.saldo_disponible/(c.saldo_total||1))*100)}%`}}/>
              </div>
            </div>
          ))}
        </div>
      )}

      {subVista==="nueva"&&(
        <div style={{background:"#fff",borderRadius:12,padding:20,border:"1px solid var(--border)"}}>
          <div style={{display:"grid",gap:14}}>
            <div><label style={{fontSize:11,color:"var(--ink-soft)",fontWeight:500,display:"block",marginBottom:4}}>Obra</label>
              <select value={nuevaCajaForm.obra_id} onChange={e=>{const o=obras.find(x=>x.id===Number(e.target.value));setNuevaCajaForm(p=>({...p,obra_id:e.target.value,capitulo:"",proyecto_nombre:o?.nombre||p.proyecto_nombre}));}} style={iS}>
                <option value="">Sin obra — gastos generales</option>
                {obras.map(o=><option key={o.id} value={o.id}>{o.nombre}</option>)}
              </select>
              <div style={{fontSize:10,color:"var(--muted)",marginTop:4}}>
                {nuevaCajaForm.obra_id
                  ? "Los gastos entran al control de esa obra y se asignan a sus rubros."
                  : "Para gastos que no son de una obra (movilización, oficina, etc.). No entran al control de obra."}
              </div>
            </div>

            {/* Una caja se abre para algo: la del conductor que compra
                albañilería, la del residente para acabados. Decirlo una vez acá
                es que los treinta gastos del mes nazcan ya clasificados, en vez
                de clasificarlos de a uno y descubrir a fin de mes que faltan. */}
            {nuevaCajaForm.obra_id && (
              <div>
                <label style={{fontSize:11,color:"var(--ink-soft)",fontWeight:500,display:"block",marginBottom:4}}>¿Contra qué se gasta?</label>
                {/* EN EL PRESUPUESTO AL COSTADO (Hernán, 12/12/2026). Se toca
                    un rubro y la caja va a su agrupación, o abajo una
                    agrupación entera. Sin agrupaciones armadas, el capítulo. */}
                {(() => {
                  const conAgrupaciones = agrupacionesDeObra.length > 0;
                  const elegida = conAgrupaciones
                    ? agrupacionesDeObra.find(x => String(x.id) === String(nuevaCajaForm.obra_actividad_id)) : null;
                  const dicho = elegida ? `${elegida.codigo ? `${elegida.codigo} · ` : ""}${elegida.nombre}`
                    : !conAgrupaciones && nuevaCajaForm.capitulo ? nuevaCajaForm.capitulo : "";
                  const ponerAgrupacion = a2 => { setNuevaCajaForm(p => ({ ...p, obra_actividad_id: String(a2.id), capitulo: a2.nombre || "" })); setEligiendoCaja(false); };
                  const ponerCapitulo = c => { setNuevaCajaForm(p => ({ ...p, capitulo: c })); setEligiendoCaja(false); };
                  const marcas = {};
                  rubrosDeLaCajaNueva.forEach(r => {
                    if (conAgrupaciones && r.actividad_id == null) marcas[r.id] = { texto: "sin agrupación", bloquea: true };
                    else if (elegida && Number(r.actividad_id) === Number(elegida.id)) marcas[r.id] = { texto: "la caja" };
                    else if (!conAgrupaciones && nuevaCajaForm.capitulo && r.capitulo === nuevaCajaForm.capitulo) marcas[r.id] = { texto: "la caja" };
                  });
                  return (
                    <>
                      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        <button type="button" className="elegir-caja-en-el-presupuesto" aria-pressed={eligiendoCaja}
                          disabled={!rubrosDeLaCajaNueva.length && !conAgrupaciones && !capitulosDeObra.length}
                          onClick={() => { setBuscaCaja(""); setEligiendoCaja(v => !v); }}
                          style={{ ...iS, flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 6, cursor: "pointer", textAlign: "left",
                            color: dicho ? "var(--ink)" : "var(--brand)", fontWeight: dicho ? 400 : 600,
                            background: eligiendoCaja ? "var(--brand-soft)" : "#fff" }}>
                          <PanelRight size={14} style={{ flexShrink: 0, color: "var(--brand)" }} />
                          <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {eligiendoCaja ? "Tocá en el presupuesto →" : dicho || "Sin fijar: se elige en cada gasto · Elegir en el presupuesto"}
                          </span>
                        </button>
                        {dicho && (
                          <button type="button" className="quitar-destino-de-la-caja" aria-label="Sin fijar" title="Sin fijar: se elige en cada gasto"
                            onClick={() => setNuevaCajaForm(p => ({ ...p, obra_actividad_id: "", capitulo: "" }))}
                            style={{ background: "none", border: "none", cursor: "pointer", color: "var(--muted)", display: "flex", padding: 4 }}>
                            <X size={14} />
                          </button>
                        )}
                      </div>
                      {eligiendoCaja && (
                        <PresupuestoFlotante rubros={rubrosDeLaCajaNueva} busca={buscaCaja} onBusca={setBuscaCaja} sinPrecios
                          eligiendo={{ texto: conAgrupaciones ? "Tocá un rubro y la caja va a su agrupación, o abajo una agrupación entera"
                            : "Tocá el capítulo de la caja" }}
                          marcas={marcas} onCerrar={() => setEligiendoCaja(false)}
                          onElegir={r => {
                            if (!conAgrupaciones) { if (r.capitulo) ponerCapitulo(r.capitulo); return; }
                            const a2 = agrupacionesDeObra.find(x => Number(x.id) === Number(r.actividad_id));
                            if (a2) ponerAgrupacion(a2);
                          }}
                          onElegirCapitulo={conAgrupaciones ? null : ponerCapitulo} textoDelCapitulo="este capítulo"
                          agrupaciones={agrupacionesDeObra.map(a2 => ({ id: a2.id, codigo: a2.codigo, nombre: a2.nombre, grupo: "AGRUPACIONES" }))}
                          onElegirAgrupacion={ponerAgrupacion} />
                      )}
                    </>
                  );
                })()}
                <div style={{fontSize:10.5,color:"var(--muted)",marginTop:3,lineHeight:1.5}}>
                  {agrupacionesDeObra.length > 0
                    ? "Cada gasto de esta caja nace apuntado acá, y se puede cambiar gasto por gasto."
                    : "Esta obra todavía no tiene agrupaciones armadas, así que esto queda de referencia: el gasto se asigna a mano."}
                </div>
              </div>
            )}

            {!nuevaCajaForm.obra_id&&(
              <div><label style={{fontSize:11,color:"var(--ink-soft)",fontWeight:500,display:"block",marginBottom:4}}>Nombre de la caja *</label>
                <input value={nuevaCajaForm.proyecto_nombre} onChange={e=>setNuevaCajaForm(p=>({...p,proyecto_nombre:e.target.value}))} placeholder="Ej: Gastos generales — conductor" style={iS}/></div>
            )}
            <div><label style={{fontSize:11,color:"var(--ink-soft)",fontWeight:500,display:"block",marginBottom:4}}>Responsable *</label>
              <select value={nuevaCajaForm.responsable_id} onChange={e=>{const u=users.find(x=>x.id===Number(e.target.value));setNuevaCajaForm(p=>({...p,responsable_id:e.target.value,responsable_nombre:u?.name||""}));}} style={iS}>
                <option value="">Selecciona...</option>
                {users.map(u=><option key={u.id} value={u.id}>{u.name} — {rolInfo(u.role).label}</option>)}
              </select></div>
            <div><label style={{fontSize:11,color:"var(--ink-soft)",fontWeight:500,display:"block",marginBottom:4}}>Alerta cuando saldo baje de ($)</label>
              <input type="number" value={nuevaCajaForm.limite_alerta} onChange={e=>setNuevaCajaForm(p=>({...p,limite_alerta:e.target.value}))} style={iS}/></div>
          </div>
          <button onClick={crearCaja} disabled={!cajaValida}
            style={{width:"100%",marginTop:16,background:cajaValida?"var(--brand)":"var(--neutral-soft)",border:"none",borderRadius:10,padding:12,color:cajaValida?"#fff":"var(--muted)",fontSize:14,fontWeight:600,cursor:"pointer"}}>
            Crear caja chica →
          </button>
        </div>
      )}

      {subVista==="anticipo"&&(
        <div style={{background:"#fff",borderRadius:12,padding:20,border:"1.5px solid #7C3AED"}}>
          <div style={{fontSize:14,fontWeight:600,color:"#7C3AED",marginBottom:14}}>Registrar anticipo para {cajaActiva?.responsable_nombre}</div>
          <div style={{display:"grid",gap:14}}>
            <div><label style={{fontSize:11,color:"var(--ink-soft)",fontWeight:500,display:"block",marginBottom:4}}>Monto *</label>
              <input type="number" value={anticipoForm.monto} onChange={e=>setAnticipoForm(p=>({...p,monto:e.target.value}))} placeholder="$0.00" style={iS}/></div>
            <div><label style={{fontSize:11,color:"var(--ink-soft)",fontWeight:500,display:"block",marginBottom:4}}>Descripción</label>
              <input value={anticipoForm.descripcion} onChange={e=>setAnticipoForm(p=>({...p,descripcion:e.target.value}))} placeholder="Anticipo semana, etc." style={iS}/></div>
            <div><label style={{fontSize:11,color:"var(--ink-soft)",fontWeight:500,display:"block",marginBottom:4}}>Fecha</label>
              <input type="date" value={anticipoForm.fecha} onChange={e=>setAnticipoForm(p=>({...p,fecha:e.target.value}))} style={iS}/></div>
          </div>
          <button onClick={()=>{agregarAnticipo();setSubVista("detalle");}} disabled={!anticipoForm.monto}
            style={{width:"100%",marginTop:16,background:anticipoForm.monto?"#7C3AED":"var(--neutral-soft)",border:"none",borderRadius:10,padding:12,color:anticipoForm.monto?"#fff":"var(--muted)",fontSize:14,fontWeight:600,cursor:"pointer"}}>
            Registrar anticipo
          </button>
        </div>
      )}

      {subVista==="gasto"&&(
        <div style={{background:"#fff",borderRadius:12,padding:20,border:"1px solid var(--border)"}}>
          <div style={{fontSize:14,fontWeight:600,color:"var(--ink)",marginBottom:4}}>
            {gastoEditando?"Corregir gasto":"Nuevo gasto"} — {cajaActiva?.proyecto_nombre}
          </div>
          {gastoEditando&&(
            <div style={{fontSize:11.5,color:"var(--ink-soft)",background:"var(--bg)",borderRadius:8,padding:"7px 10px",marginBottom:12,lineHeight:1.5}}>
              Estás corrigiendo un gasto ya cargado. Si cambia el monto, se recalcula el saldo de la caja y se
              actualiza su factura en Control de Obra. La foto solo se reemplaza si subís otra.
            </div>
          )}
          <div style={{background:"var(--brand-soft)",border:"1.5px solid var(--border)",borderRadius:10,padding:12,marginBottom:14}}>
            <div style={{fontSize:12,fontWeight:600,color:"var(--brand)",marginBottom:6}}>🤖 NOVA lee tu factura</div>
            <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
              <button onClick={()=>fileRef.current?.click()} style={{background:"var(--brand)",border:"none",borderRadius:8,padding:"8px 14px",color:"#fff",fontSize:12,fontWeight:600,cursor:"pointer"}}>📷 Subir factura</button>
              <input ref={fileRef} type="file" accept="image/*,.pdf" onChange={handleFileSelect} style={{display:"none"}}/>
              {novaLeyendo&&<span style={{fontSize:12,color:"var(--brand)"}}>🤖 Leyendo...</span>}
              {archivoGasto&&!novaLeyendo&&<span style={{fontSize:11,color:"var(--success)"}}>✓ {archivoGasto.name}{pesoOriginal&&<span style={{color:"var(--muted)"}}> · {pesoOriginal}</span>}</span>}
            </div>
            {archivoPreview&&<img src={archivoPreview} alt="preview" style={{width:"100%",maxHeight:140,objectFit:"contain",borderRadius:8,marginTop:8,border:"1px solid var(--border)"}}/>}
            {novaError&&<div style={{background:"var(--danger-soft)",border:"1px solid var(--danger-border)",borderRadius:8,padding:"8px 10px",marginTop:8,fontSize:12,color:"var(--danger)"}}>{novaError}</div>}
          </div>

          <AlertaDuplicado exactos={dupsGasto.exactos} posibles={dupsGasto.posibles} justificacion={dupJustificacion} setJustificacion={setDupJustificacion} sinExcusa/>
          {/* ¿ES DE UN PEDIDO DE COMPRAS? Solo aparece cuando hay un pedido de
              la obra que se le parece: casi ningún gasto de caja lo es. */}
          {!gastoEditando && (
            <PedidoDelDocumento que="este gasto" pedidos={pedidosObra.pedidos} adjuntos={pedidosObra.adjuntos}
              doc={docDelGasto} elegido={pedidoElegido} onElegir={v => setPedidoElegido(v)} />
          )}
          <div style={{display:"grid",gap:12}}>
            <div><label style={{fontSize:11,color:"var(--ink-soft)",fontWeight:500,display:"block",marginBottom:4}}>Descripción *</label>
              <input value={gastoForm.descripcion} onChange={e=>setGastoForm(p=>({...p,descripcion:e.target.value}))} placeholder="¿Qué se compró?" style={iS}/></div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
              <div><label style={{fontSize:11,color:"var(--ink-soft)",fontWeight:500,display:"block",marginBottom:4}}>Proveedor</label>
                <CampoProveedor valor={gastoForm.proveedor} onChange={v=>setGastoForm(p=>({...p,proveedor:v}))}
                  ruc={gastoForm.ruc} onRuc={v=>setGastoForm(p=>({...p,ruc:v}))} placeholder="Proveedor" estilo={iS}/></div>
              <div><label style={{fontSize:11,color:"var(--ink-soft)",fontWeight:500,display:"block",marginBottom:4}}>Monto *</label>
                <input type="number" value={gastoForm.monto} onChange={e=>setGastoForm(p=>({...p,monto:e.target.value}))} placeholder="$0.00" style={iS}/>
                {(()=>{ const b = basesDelPapel(gastoForm.desglose, gastoForm.monto);
                  return b ? <div className="bases-del-papel" style={{fontSize:11,color:"var(--muted)",marginTop:4}}>{lineaDeBases(b, fmt)}</div> : null; })()}
              </div>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
              <div><label style={{fontSize:11,color:"var(--ink-soft)",fontWeight:500,display:"block",marginBottom:4}}>RUC</label>
                <input value={gastoForm.ruc} onChange={e=>setGastoForm(p=>({...p,ruc:e.target.value}))} onBlur={()=>revisarDuplicadosGasto()} placeholder="RUC del proveedor" style={iS}/></div>
              <div><label style={{fontSize:11,color:"var(--ink-soft)",fontWeight:500,display:"block",marginBottom:4}}>N° de factura</label>
                <input value={gastoForm.numero_factura} onChange={e=>setGastoForm(p=>({...p,numero_factura:e.target.value}))} onBlur={()=>revisarDuplicadosGasto()} placeholder="001-001-000000123" style={iS}/></div>
            </div>
            {cajaActiva?.obra_id ? (
              <SelectorActividad obraId={cajaActiva.obra_id} seleccion={rubrosGasto}
                onChange={setRubrosGasto} montoTotal={gastoForm.monto} />
            ) : (
              <div style={{fontSize:11,color:"var(--muted)",background:"var(--bg)",borderRadius:8,padding:"8px 10px"}}>
                Caja de gastos generales: no se asigna a rubros de obra.
              </div>
            )}
            {/* ¿SE PAGÓ ALGO CON UN VALE?
                Una nota de crédito del mismo proveedor es plata que él nos
                debía: lo que se paga con ella NO sale del efectivo de la
                caja. Solo aparecen los vales de este proveedor —un vale de
                KYWI no paga una factura de otro— y solo cuando quedan. */}
            {(() => {
              // También en un gasto ya rendido: los vales de KYWI se usaron en
              // compras que están adentro del cierre 1, y marcarlo es
              // justamente lo que hace que esa vuelta cuente el efectivo que
              // de verdad salió. El total del cierre se vuelve a sumar solo.
              //
              // Y se buscan en TODA LA OBRA: el vale lo tiene el proveedor a
              // favor de la obra, no de una caja. Da igual qué caja hizo la
              // devolución y cuál hace la compra.
              const suyos = valesDeLaObra;
              if (!suyos.length || Number(gastoForm.monto) <= 0) return null;
              const usado = totalConVale();
              const efectivo = Math.max(0, Math.round((Number(gastoForm.monto) - usado) * 100) / 100);
              return (
                <div style={{background:"var(--success-soft)",border:"1px solid var(--success-border)",borderRadius:10,padding:"10px 12px"}}>
                  <div style={{fontSize:12,fontWeight:700,color:"var(--success)",marginBottom:3}}>
                    Este proveedor nos debe {suyos.length===1?"una nota de crédito":`${suyos.length} notas de crédito`}
                  </div>
                  <div style={{fontSize:11,color:"var(--ink-soft)",marginBottom:7,lineHeight:1.45}}>
                    Lo que se pague con el vale no sale del efectivo de la caja. Poné cuánto se usó de cada uno.
                  </div>
                  {suyos.map(v => (
                    <div key={v.id} style={{display:"flex",alignItems:"center",gap:8,marginBottom:5,flexWrap:"wrap"}}>
                      <input type="number" step="0.01" value={conVale[v.id] ?? ""}
                        onChange={e=>setConVale(c=>({...c,[v.id]:e.target.value}))}
                        placeholder="0,00" style={{...iS,width:100,padding:"5px 8px",fontSize:12,textAlign:"right"}}/>
                      <span style={{fontSize:11.5,color:"var(--ink-soft)",flex:1,minWidth:150}}>
                        de <strong>${fmt(v.disponible)}</strong> que quedan · {v.detalle?String(v.detalle).slice(0,40):v.numero_factura||"nota de crédito"}
                      </span>
                      <button type="button" onClick={()=>setConVale(c=>({...c,[v.id]:Math.min(v.disponible, Math.max(0, Number(gastoForm.monto) - (totalConVale() - (Number(conVale[v.id])||0))))}))}
                        style={{background:"#fff",border:"1px solid var(--border)",borderRadius:6,padding:"3px 9px",fontSize:11,color:"var(--brand)",fontWeight:600,cursor:"pointer",fontFamily:"var(--font)"}}>
                        usar
                      </button>
                    </div>
                  ))}
                  {usado > 0 && (
                    <div style={{fontSize:11.5,color:"var(--ink)",borderTop:"1px solid var(--success-border)",paddingTop:6,marginTop:4}}>
                      Con vale <strong>${fmt(usado)}</strong> · en efectivo <strong>${fmt(efectivo)}</strong>
                      {usado > Number(gastoForm.monto) + 0.004 && (
                        <span style={{color:"var(--danger)"}}> — es más que el gasto</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
              <div><label style={{fontSize:11,color:"var(--ink-soft)",fontWeight:500,display:"block",marginBottom:4}}>Tipo</label>
                <select value={gastoForm.tipo} onChange={e=>setGastoForm(p=>({...p,tipo:e.target.value}))} style={iS}>
                  {/* Los mismos documentos que en Control de Obra, con el mismo
                      nombre: el gasto entra allá como ese documento. Una nota
                      de crédito es plata que vuelve a la caja: entra restando. */}
                  {CLASES_CAJA.map(id => <option key={id} value={id}>{CLASES_DOC[id].label}</option>)}
                  {/* "Otro" queda solo para los gastos viejos que lo tienen. */}
                  {gastoForm.tipo === "otro" && <option value="otro">Otro</option>}
                </select></div>
              <div><label style={{fontSize:11,color:"var(--ink-soft)",fontWeight:500,display:"block",marginBottom:4}}>Fecha</label>
                <input type="date" value={gastoForm.fecha} onChange={e=>setGastoForm(p=>({...p,fecha:e.target.value}))} style={iS}/>
                {/* El mes en letras: 01/12 es el 1 de diciembre (Hernán, 15/12/2026). */}
                <FechaEnLetras fecha={gastoForm.fecha} onCambiar={f=>setGastoForm(p=>({...p,fecha:f}))}/></div>
            </div>
            <div><label style={{fontSize:11,color:"var(--ink-soft)",fontWeight:500,display:"block",marginBottom:4}}>Notas</label>
              <textarea value={gastoForm.notas} onChange={e=>setGastoForm(p=>({...p,notas:e.target.value}))} style={{...iS,minHeight:50,resize:"vertical"}} placeholder="Observaciones..."/></div>
          </div>
          {novaError&&<div style={{background:"var(--danger-soft)",border:"1px solid var(--danger-border)",borderRadius:8,padding:"10px 12px",marginTop:14,fontSize:12,color:"var(--danger)"}}>{novaError}</div>}
          <button onClick={async()=>{ if(await agregarGasto()) setSubVista("detalle"); }} disabled={!gastoForm.descripcion||!gastoForm.monto||uploading}
            style={{width:"100%",marginTop:16,background:gastoForm.descripcion&&gastoForm.monto&&!uploading?"var(--brand)":"var(--neutral-soft)",border:"none",borderRadius:10,padding:12,color:gastoForm.descripcion&&gastoForm.monto&&!uploading?"#fff":"var(--muted)",fontSize:14,fontWeight:600,cursor:"pointer"}}>
            {uploading?"Guardando...":"Registrar gasto →"}
          </button>
        </div>
      )}

      {subVista==="detalle"&&cajaActiva&&(
        <div>
          <div style={{display:"flex",gap:10,marginBottom:14,flexWrap:"wrap"}}>
            {[{l:"Total entregado",v:cajaActiva.saldo_total,c:"var(--ink-soft)",bg:"var(--neutral-soft)"},{l:"Gastado",v:cajaActiva.saldo_gastado,c:"var(--danger)",bg:"var(--danger-soft)"},{l:"Disponible",v:cajaActiva.saldo_disponible,c:saldoColor(cajaActiva.saldo_disponible),bg:"var(--success-soft)"}].map(s=>(
              <div key={s.l} style={{background:s.bg,borderRadius:10,padding:"10px 14px",flex:1,minWidth:100}}>
                <div style={{fontSize:10,color:"var(--ink-soft)",fontWeight:600,marginBottom:2}}>{s.l}</div>
                <div style={{fontSize:18,fontWeight:700,color:s.c}}>${fmt(s.v)}</div>
              </div>
            ))}
          </div>
          {/* LOS VALES, AL LADO DEL EFECTIVO Y SIN MEZCLARSE.
              Una nota de crédito es plata nuestra, pero no son billetes: se
              gasta en la próxima compra con ESE proveedor y no sirve para
              pagarle a otro. Sumada al disponible, el responsable rinde
              contra un número que no tiene en el bolsillo. */}
          {(() => {
            const { vales, total } = valesPorUsar(gastos, pagosObra);
            if (total <= 0.005) return null;
            return (
              <div style={{background:"var(--success-soft)",border:"1px solid var(--success-border)",borderRadius:10,
                padding:"9px 13px",marginBottom:12,fontSize:12,color:"var(--ink-soft)",lineHeight:1.5}}>
                Además del efectivo, esta caja tiene <strong style={{color:"var(--success)"}}>${fmt(total)}</strong> en{" "}
                {vales.length===1?"una nota de crédito":`${vales.length} notas de crédito`} sin usar:{" "}
                {vales.map(v=>`${v.proveedor||"proveedor"} $${fmt(v.disponible)}`).join(" · ")}.
                {" "}No son billetes: se usan en la próxima compra con ese proveedor —desde esta caja o desde cualquier otra
                de la obra—, marcándolas al cargar el gasto.
              </div>
            );
          })()}
          {cajaActiva.saldo_disponible<=cajaActiva.limite_alerta&&(
            <div style={{background:"var(--danger-soft)",border:"1.5px solid var(--danger-border)",borderRadius:10,padding:"10px 14px",marginBottom:12,display:"flex",gap:8,alignItems:"center"}}>
              <span style={{fontSize:18}}>⚠️</span>
              <div><div style={{fontSize:13,fontWeight:600,color:"var(--danger)"}}>Saldo bajo — requiere reposición</div>
                <div style={{fontSize:11,color:"var(--danger)"}}>Johanna debe revisar y entregar más dinero</div></div>
            </div>
          )}
          {/* CERRAR LA CAJA POR FECHAS.
              Al 31 de octubre, a una quincena: entra todo lo que tiene fecha
              hasta ese día y lo de después queda para la planilla siguiente.
              La fecha la elige quien cierra, y antes de apretar el botón se
              ve exactamente qué entra, qué queda y qué está devuelto.
              Sin cierres la caja es una lista que crece sin fin: al mes
              cuatro nadie sabe qué gastos ya se revisaron, el responsable no
              tiene con qué probar que rindió, y una diferencia de hace tres
              meses se discute con el listado entero abierto. */}
          {(() => {
            if (sinCierres) return null;
            const base = proponerCierre({ anticipos, gastos, cierres });
            if (!base.puede) return null;
            const prop = cerrando ? proponerCierre({ anticipos, gastos, cierres, hasta: cerrando.hasta }) : base;
            const hoy = new Date().toISOString().slice(0, 10);
            const c1 = ultimoCorte(hoy);
            const antes = new Date(`${c1}T12:00:00`); antes.setDate(antes.getDate() - 1);
            const cortes = [...new Set([c1, ultimoCorte(antes.toISOString().slice(0, 10)), hoy])]
              .filter(c => !prop.desde || c > prop.desde);
            const s = (k, uno, varios) => `${k} ${k === 1 ? uno : varios}`;
            const totalDevuelto = prop.devueltos.reduce((t, g) => t + (Number(g.monto) || 0), 0);
            return (
              <div style={{background:"var(--warning-soft)",border:"1.5px solid var(--warning-border)",borderRadius:10,
                padding:"11px 14px",marginBottom:12}}>
                <button onClick={()=>mostrar("porRendir")} title="Ver cuáles son"
                  style={{fontSize:13,fontWeight:700,color:"var(--ink)",marginBottom:3,background:"none",border:"none",padding:0,
                    cursor:"pointer",fontFamily:"inherit",textDecoration:"underline",textDecorationStyle:"dotted",textAlign:"left"}}>
                  Hay {s(base.gastos.length + base.quedan.length, "gasto por rendir", "gastos por rendir")}
                </button>
                {/* CADA NÚMERO SE TOCA Y MUESTRA LOS SUYOS. */}
                <div style={{display:"flex",gap:5,flexWrap:"wrap",margin:"4px 0 8px"}}>
                  {["porRendir","sinAprobar","devueltos","entran","quedan"]
                    .filter(k => partes[k].length > 0)
                    .map(k => chipParte(k, partes[k].length, COLOR_PARTE[k], parte === k))}
                </div>
                <div style={{fontSize:11.5,color:"var(--ink-soft)",lineHeight:1.55,marginBottom:9}}>
                  Hasta el <strong>{prop.hasta}</strong> entran <strong>{s(prop.gastos.length, "gasto", "gastos")}</strong> por{" "}
                  <strong>${fmt(prop.totalGastado)}</strong>, contra <strong>${fmt(prop.totalAbonado)}</strong> entregados
                  {prop.abonos.length ? ` en ${s(prop.abonos.length, "abono", "abonos")}` : ""}: queda un saldo de{" "}
                  <strong style={{color: prop.saldo < 0 ? "var(--danger)" : "var(--ink)"}}>${fmt(prop.saldo)}</strong>.
                  {prop.desde ? ` El cierre anterior llegó hasta el ${prop.desde}.` : ""}
                  {prop.quedan.length > 0 && (
                    <><br/>{s(prop.quedan.length, "gasto", "gastos")} con fecha posterior {prop.quedan.length === 1 ? "queda" : "quedan"} para la planilla siguiente.</>
                  )}
                  {prop.abonosQueQuedan.length > 0 && (
                    <><br/>{s(prop.abonosQueQuedan.length, "abono", "abonos")} con fecha posterior {prop.abonosQueQuedan.length === 1 ? "queda" : "quedan"} para la siguiente.</>
                  )}
                  {prop.devueltos.length > 0 && (
                    <><br/><span style={{color:"var(--danger)"}}>
                      {s(prop.devueltos.length, "gasto devuelto al residente", "gastos devueltos al residente")} por ${fmt(totalDevuelto)}{" "}
                      {prop.devueltos.length === 1 ? "queda" : "quedan"} fuera hasta que se {prop.devueltos.length === 1 ? "corrija" : "corrijan"}.
                    </span></>
                  )}
                </div>
                {cerrando ? (
                  <div style={{display:"grid",gap:7}}>
                    <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"flex-end"}}>
                      <div>
                        <label style={{fontSize:10,color:"var(--muted)",fontWeight:600,display:"block",marginBottom:3}}>HASTA QUÉ DÍA ENTRA</label>
                        <input type="date" value={cerrando.hasta}
                          onChange={e=>setCerrando(c=>({...c,hasta:e.target.value}))}
                          style={{...inputStyle,width:160,padding:"6px 9px",fontSize:12}}/>
                      </div>
                      <div style={{display:"flex",gap:5,flexWrap:"wrap",paddingBottom:2}}>
                        {cortes.map(c => (
                          <button key={c} onClick={()=>setCerrando(x=>({...x,hasta:c}))}
                            style={{background:c===cerrando.hasta?"var(--brand-soft)":"#fff",border:"1px solid var(--border)",borderRadius:14,
                              padding:"4px 10px",fontSize:11,color:c===cerrando.hasta?"var(--brand)":"var(--ink-soft)",cursor:"pointer",fontFamily:"inherit"}}>
                            {c === hoy ? "hoy" : `${c.slice(8, 10)}/${c.slice(5, 7)}`}
                          </button>
                        ))}
                      </div>
                      <div style={{flex:1,minWidth:180}}>
                        <label style={{fontSize:10,color:"var(--muted)",fontWeight:600,display:"block",marginBottom:3}}>NOTA (OPCIONAL)</label>
                        <input value={cerrando.nota} placeholder="ej: devolvió $18 en efectivo"
                          onChange={e=>setCerrando(c=>({...c,nota:e.target.value}))}
                          style={{...inputStyle,padding:"6px 9px",fontSize:12}}/>
                      </div>
                    </div>
                    <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
                      <button disabled={!prop.gastos.length} onClick={async()=>{
                        const r = await cerrarCaja({ caja:cajaActiva, hasta:cerrando.hasta, nota:cerrando.nota,
                          quien:currentUser, anticipos, gastos, cierres });
                        if (r.error) { alert(r.error); return; }
                        setCerrando(null);
                        await fetchCierres(cajaActiva.id); await fetchGastos(cajaActiva.id); await fetchAnticipos(cajaActiva.id);
                      }} style={{background:"var(--brand)",color:"#fff",border:"none",borderRadius:8,padding:"7px 14px",
                        fontSize:12.5,fontWeight:600,cursor:prop.gastos.length?"pointer":"default",fontFamily:"inherit",
                        opacity:prop.gastos.length?1:0.5}}>
                        Cerrar hasta el {cerrando.hasta || "…"}
                      </button>
                      <button onClick={()=>setCerrando(null)} style={{background:"none",border:"1px solid var(--border)",
                        borderRadius:8,padding:"7px 14px",fontSize:12.5,cursor:"pointer",fontFamily:"inherit"}}>Cancelar</button>
                    </div>
                  </div>
                ) : (
                  <button onClick={()=>setCerrando({hasta:base.hasta,nota:""})}
                    style={{background:"var(--brand)",color:"#fff",border:"none",borderRadius:8,padding:"7px 14px",
                      fontSize:12.5,fontWeight:600,cursor:"pointer",fontFamily:"inherit"}}>
                    Cerrar hasta el {base.hasta}
                  </button>
                )}
              </div>
            );
          })()}

          {/* EL RESUMEN DE LA CAJA: anticipos y cierres en una sola lista,
              cada uno diciendo qué es. Un anticipo que llega después de un
              cierre es la reposición de ese cierre, aunque quien lo cargó lo
              haya llamado "cierre caja 1". La foto de cada cierre se guarda:
              si mañana alguien corrige un gasto viejo, la rendición firmada
              no cambia. */}
          {(cierres.length>0||anticipos.length>0)&&<div style={{marginBottom:14}}>
            <div style={{fontSize:12,fontWeight:600,color:"var(--ink-soft)",marginBottom:6}}>
              Resumen de la caja · {anticipos.length} {anticipos.length===1?"anticipo":"anticipos"} · {cierres.length} {cierres.length===1?"cierre":"cierres"}
            </div>
            {resumenDeLaCaja({ anticipos, cierres }).map(f => f.tipo === "cierre" ? (
              <div key={`c${f.cierre.id}`} style={{background:"var(--neutral-soft)",borderRadius:8,padding:"8px 12px",marginBottom:5,
                display:"flex",justifyContent:"space-between",alignItems:"center",gap:8,flexWrap:"wrap"}}>
                <div style={{minWidth:0,display:"flex",gap:8,alignItems:"center"}}>
                  <span style={{fontSize:9.5,fontWeight:700,letterSpacing:0.3,color:"var(--ink-soft)",background:"#fff",
                    border:"1px solid var(--border)",borderRadius:6,padding:"2px 6px",flexShrink:0}}>CIERRE {f.cierre.numero}</span>
                  <div style={{minWidth:0}}>
                    <div style={{fontSize:12,color:"var(--ink)"}}>{f.dice}</div>
                    <div style={{fontSize:10,color:"var(--muted)"}}>
                      entregado ${fmt(f.cierre.total_abonado)} · gastado ${fmt(f.cierre.total_gastado)} · saldo ${fmt(f.cierre.saldo)}
                      {f.cierre.cerrado_nombre?` · ${f.cierre.cerrado_nombre}`:""}{f.cierre.nota?` · ${f.cierre.nota}`:""}
                    </div>
                  </div>
                </div>
                <div style={{display:"flex",alignItems:"center",gap:8}}>
                  <button onClick={()=>setViendoCierre(String(f.cierre.id)===String(viendoCierre)?null:String(f.cierre.id))}
                    style={{background:"none",border:"none",color:"var(--brand)",fontSize:11,cursor:"pointer",fontFamily:"inherit"}}>
                    {String(f.cierre.id)===String(viendoCierre)?"ocultar":"ver sus gastos"}
                  </button>
                  {/* EL REPORTE DE ESTE CIERRE, desde el cierre: su Excel, su
                      PDF con las facturas y el correo. */}
                  <button onClick={()=>{setReporteDeCierre(String(f.cierre.id));setReporteDeDevueltos(false);setSubVista("reporte");}}
                    style={{background:"none",border:"none",color:"var(--brand)",fontSize:11,cursor:"pointer",fontFamily:"inherit"}}>
                    reporte
                  </button>
                  {/* REABRIR CUALQUIERA, no solo el último: deshacerlos en
                      orden obliga a tocar el bueno para llegar al malo. */}
                  {puede?.("borrar.definitivo")&&(
                    <button onClick={async()=>{
                      if(!window.confirm(`¿Reabrir el cierre ${f.cierre.numero}?\n\nSus gastos vuelven a quedar por rendir.`))return;
                      const e = await reabrirCierre(f.cierre);
                      if (e) { alert(e); return; }
                      await fetchCierres(cajaActiva.id); await fetchGastos(cajaActiva.id); await fetchAnticipos(cajaActiva.id);
                    }} style={{background:"none",border:"none",color:"var(--muted)",fontSize:11,cursor:"pointer",fontFamily:"inherit"}}>reabrir</button>
                  )}
                </div>
              </div>
            ) : (
              <div key={`a${f.anticipo.id}`} style={{background:"#F5F3FF",border:"1px solid #DDD6FE",borderRadius:8,padding:"8px 12px",marginBottom:5,
                display:"flex",justifyContent:"space-between",alignItems:"center",gap:8,flexWrap:"wrap"}}>
                <div style={{minWidth:0,display:"flex",gap:8,alignItems:"center"}}>
                  <span style={{fontSize:9.5,fontWeight:700,letterSpacing:0.3,color:"#7C3AED",background:"#fff",
                    border:"1px solid #DDD6FE",borderRadius:6,padding:"2px 6px",flexShrink:0}}>
                    {f.tipo==="reposicion"?"REPOSICIÓN":"ANTICIPO"}
                  </span>
                  <div style={{minWidth:0}}>
                    <div style={{fontSize:12,color:"var(--ink)"}}>{f.dice}{f.anticipo.descripcion?` · ${f.anticipo.descripcion}`:""}</div>
                    <div style={{fontSize:10,color:"var(--muted)"}}>{f.fecha} · {f.anticipo.entregado_por_nombre}</div>
                  </div>
                </div>
                <div style={{display:"flex",alignItems:"center",gap:8}}>
                  <div style={{fontWeight:700,color:"#7C3AED",fontSize:13}}>${fmt(f.monto)}</div>
                  {/* CORREGIRLO O BORRARLO. Un anticipo mal cargado deja la
                      caja con un saldo que no existe. El saldo se recalcula
                      desde los anticipos y los gastos, no se ajusta sumando la
                      diferencia. */}
                  {administra&&(
                    <>
                      <button onClick={()=>setAnticipoEditando({...f.anticipo})} title="Corregir este anticipo"
                        style={{background:"none",border:"none",color:"var(--muted)",cursor:"pointer",fontSize:12,padding:0}}>✎</button>
                      <button onClick={()=>borrarAnticipo(f.anticipo)} title="Borrar este anticipo"
                        style={{background:"none",border:"none",color:"var(--danger)",cursor:"pointer",fontSize:12,padding:0}}>✕</button>
                    </>
                  )}
                </div>
              </div>
            ))}
            {anticipoEditando&&(
              <div style={{background:"#fff",border:"1px solid #DDD6FE",borderRadius:8,padding:"10px 12px",marginBottom:5,display:"grid",gap:7}}>
                <div style={{fontSize:11.5,fontWeight:700,color:"#7C3AED"}}>Corregir el anticipo</div>
                <div style={{display:"grid",gridTemplateColumns:"110px 140px 1fr",gap:7}}>
                  <input type="number" step="0.01" value={anticipoEditando.monto} style={iS}
                    onChange={e=>setAnticipoEditando(p=>({...p,monto:e.target.value}))}/>
                  <input type="date" value={String(anticipoEditando.fecha||"").slice(0,10)} style={iS}
                    onChange={e=>setAnticipoEditando(p=>({...p,fecha:e.target.value}))}/>
                  <input value={anticipoEditando.descripcion||""} placeholder="Descripción" style={iS}
                    onChange={e=>setAnticipoEditando(p=>({...p,descripcion:e.target.value}))}/>
                </div>
                <div style={{display:"flex",gap:6}}>
                  <button onClick={guardarAnticipo} style={{background:"#7C3AED",border:"none",borderRadius:8,padding:"6px 13px",color:"#fff",fontSize:12,fontWeight:600,cursor:"pointer",fontFamily:"var(--font)"}}>Guardar</button>
                  <button onClick={()=>setAnticipoEditando(null)} style={{background:"var(--neutral-soft)",border:"none",borderRadius:8,padding:"6px 13px",color:"var(--ink-soft)",fontSize:12,cursor:"pointer",fontFamily:"var(--font)"}}>Cancelar</button>
                </div>
              </div>
            )}
          </div>}

          {/* CORREGIR LA CAJA. El proyecto se elige de una lista larga y a
              veces se elige el de al lado; hasta acá la única salida era
              borrarla y rehacerla, perdiendo los gastos ya cargados. No toca
              saldos: cambia a qué obra pertenece, quién responde y cuándo
              avisar — no cuánta plata tiene. */}
          {editandoCaja&&(
            <div style={{background:"var(--bg)",border:"1px solid var(--border)",borderRadius:10,padding:"12px 14px",marginBottom:14,display:"grid",gap:8}}>
              <div style={{fontSize:12,fontWeight:700,color:"var(--ink)"}}>Corregir esta caja</div>
              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:8}}>
                <div>
                  <label style={{fontSize:10,color:"var(--muted)",fontWeight:600,display:"block",marginBottom:3}}>OBRA</label>
                  <select value={editandoCaja.obra_id||""} style={iS}
                    onChange={e=>{const o=obras.find(x=>x.id===Number(e.target.value));
                      setEditandoCaja(p=>({...p,obra_id:e.target.value,proyecto_nombre:o?.nombre||p.proyecto_nombre}));}}>
                    <option value="">Sin obra</option>
                    {obras.map(o=><option key={o.id} value={o.id}>{o.nombre}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{fontSize:10,color:"var(--muted)",fontWeight:600,display:"block",marginBottom:3}}>NOMBRE</label>
                  <input value={editandoCaja.proyecto_nombre||""} style={iS}
                    onChange={e=>setEditandoCaja(p=>({...p,proyecto_nombre:e.target.value}))}/>
                </div>
                <div>
                  <label style={{fontSize:10,color:"var(--muted)",fontWeight:600,display:"block",marginBottom:3}}>RESPONSABLE</label>
                  <select value={editandoCaja.responsable_id||""} style={iS}
                    onChange={e=>setEditandoCaja(p=>({...p,responsable_id:e.target.value}))}>
                    <option value="">—</option>
                    {users.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{fontSize:10,color:"var(--muted)",fontWeight:600,display:"block",marginBottom:3}}>AVISAR BAJO</label>
                  <input type="number" value={editandoCaja.limite_alerta??""} style={iS}
                    onChange={e=>setEditandoCaja(p=>({...p,limite_alerta:e.target.value}))}/>
                </div>
              </div>
              <div style={{display:"flex",gap:6}}>
                <button onClick={guardarCaja} style={{background:"var(--brand)",border:"none",borderRadius:8,padding:"7px 14px",color:"#fff",fontSize:12,fontWeight:600,cursor:"pointer",fontFamily:"var(--font)"}}>Guardar</button>
                <button onClick={()=>setEditandoCaja(null)} style={{background:"var(--neutral-soft)",border:"none",borderRadius:8,padding:"7px 14px",color:"var(--ink-soft)",fontSize:12,cursor:"pointer",fontFamily:"var(--font)"}}>Cancelar</button>
              </div>
            </div>
          )}

          <div ref={listaRef} style={{fontSize:12,fontWeight:600,color:"var(--ink-soft)",marginBottom:8,display:"flex",gap:8,alignItems:"center",flexWrap:"wrap",scrollMarginTop:12}}>
            <span>📋 {cierreMirado ? `Gastos del cierre ${cierreMirado.numero}`
              : parte ? NOMBRE_DE_PARTE[parte]
              : partes.devueltosAbiertos.length ? "Gastos abiertos" : "Gastos por rendir"} ({gastosALaVista.length})</span>
            {/* LO QUE NO COINCIDÍA: la lista abierta trae también los devueltos,
                que no se rinden. Se dice la cuenta entera. */}
            {!cierreMirado && !parte && partes.devueltosAbiertos.length > 0 && (
              <span style={{fontWeight:400,color:"var(--muted)"}}>
                = {partes.porRendir.length} por rendir + <span style={{color:"var(--danger)"}}>{partes.devueltosAbiertos.length} {partes.devueltosAbiertos.length===1?"devuelto":"devueltos"}</span>
              </span>
            )}
            {/* LOS QUE NO SE VEÍAN: devueltos después de cerrada su vuelta. */}
            {!cierreMirado && parte !== "devueltos" && partes.devueltosDeCierres.length > 0 && (
              <button className="devueltos-de-cierres" onClick={()=>mostrar("devueltos")}
                style={{background:"none",border:"none",color:"var(--danger)",fontSize:11.5,fontWeight:600,cursor:"pointer",
                  fontFamily:"inherit",textDecoration:"underline",padding:0}}>
                {partes.devueltosDeCierres.length===1
                  ? "1 devuelto está en un cierre ya hecho: ver"
                  : `${partes.devueltosDeCierres.length} devueltos están en cierres ya hechos: ver`}
              </button>
            )}
            {!cierreMirado && parte === "devueltos" && (
              <button className="reporte-de-devueltos" onClick={()=>{setReporteDeCierre(null);setReporteDeDevueltos(true);setSubVista("reporte");}}
                style={{background:"none",border:"1px solid var(--border)",borderRadius:6,color:"var(--ink-soft)",fontSize:11.5,fontWeight:600,cursor:"pointer",
                  fontFamily:"inherit",padding:"2px 8px"}}>
                Reporte de devueltos
              </button>
            )}
            {!cierreMirado && parte && (
              <button onClick={()=>setParte(null)}
                style={{background:"none",border:"none",color:"var(--brand)",fontSize:11.5,cursor:"pointer",
                  fontFamily:"inherit",textDecoration:"underline",padding:0}}>
                ver todos los abiertos ({partes.abiertos.length})
              </button>
            )}
            {cierreMirado && (
              <button onClick={()=>setViendoCierre(null)}
                style={{background:"none",border:"none",color:"var(--brand)",fontSize:11.5,cursor:"pointer",
                  fontFamily:"inherit",textDecoration:"underline",padding:0}}>
                volver a la vuelta abierta
              </button>
            )}
            {!cierreMirado && cierres.length>0 && gastos.length>partes.abiertos.length && (
              <span style={{color:"var(--muted)",fontWeight:400}}>
                · {gastos.length-partes.abiertos.length} ya rendidos, en sus cierres
              </span>
            )}
          </div>
          {!cierreMirado && (partes.abiertos.length > 0 || partes.devueltos.length > 0) && (
            <div style={{display:"flex",gap:5,flexWrap:"wrap",marginBottom:8}}>
              {["porRendir","sinAprobar","devueltos","entran","quedan"]
                .filter(k => partes[k].length > 0)
                .map(k => chipParte(k, partes[k].length, COLOR_PARTE[k], parte === k))}
            </div>
          )}
          {gastosALaVista.length>0 && (
            <BuscadorDeGastos filas={gastos} filtro={buscaGasto} setFiltro={setBuscaGasto}
              total={sumar(gastosFiltrados)} cuantos={gastosFiltrados.length} etiqueta="gastos" />
          )}
          {gastosALaVista.length===0?<div style={{textAlign:"center",padding:"20px 0",color:"var(--muted)",fontSize:13}}>
            {cierreMirado ? "Ese cierre no tiene gastos." : parte ? `Ninguno en «${NOMBRE_DE_PARTE[parte]}».` : cierres.length ? "Todo rendido: no hay gastos nuevos en esta vuelta." : "Sin gastos aún."}
          </div>
          :gastosFiltrados.length===0?<div style={{textAlign:"center",padding:"20px 0",color:"var(--muted)",fontSize:13}}>Ningún gasto con ese proveedor o ese monto.</div>
          :gastosFiltrados.map(g=>(
            <div key={g.id} style={{background:"#fff",border:`1px solid ${g.estado==="devuelto"?"var(--danger)":g.estado==="aprobado"?"var(--success-border)":"var(--border)"}`,borderRadius:10,padding:"10px 14px",marginBottom:6}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:8}}>
                <div style={{flex:1}}>
                  <div style={{fontSize:13,fontWeight:500,color:"var(--ink)"}}>{g.descripcion}</div>
                  <div style={{fontSize:11,color:"var(--muted)",marginTop:2}}>{g.fecha} {g.proveedor?`· ${g.proveedor}`:""} {g.capitulo?`· ${g.capitulo}`:""} · {g.tipo}</div>
                  {/* De cuál se habla: la misma TR que lleva su factura en el control, y en qué planilla quedó. */}
                  {trazas[g.id]&&<div style={{marginTop:2,display:"flex",gap:10,alignItems:"center",flexWrap:"wrap"}}><Traza t={trazas[g.id]} /><BotonExpediente tr={g.tr} /></div>}
                  {g.archivo_url&&<button onClick={()=>abrirArchivo(g.archivo_url,{nombre:g.archivo_nombre})} style={{fontSize:11,color:"var(--brand)",background:"none",border:"none",padding:0,cursor:"pointer",display:"block",marginTop:3,fontFamily:"var(--font)"}}>Ver archivo</button>}
                  {/* PARA QUIÉN O PARA QUÉ: la factura dice qué se pagó; el
                      anexo, de quién eran los pases (Hernán, 28/11/2026). */}
                  <AnexosDelGasto key={`${g.id}-${anexosCuenta[g.id]||0}`} gastoId={g.id} facturaId={g.obra_factura_id||null} carpeta={`caja-${g.caja_id}`}
                    currentUser={currentUser} cuantos={anexosCuenta[g.id]||0}
                    onCambio={()=>cuantosPorGasto(gastos).then(setAnexosCuenta, ()=>{})} />
                  {/* ¿DÓNDE TERMINÓ ESTE GASTO?
                      Un gasto de caja chica no termina en la caja: entra al
                      control de la obra como factura y después alguien le pone
                      el rubro. Las dos cosas pasan en otra pantalla y a veces
                      no pasan —y entonces la caja dice que está todo cargado
                      mientras la obra no sabe nada de esa plata—. Acá se ve,
                      que es donde uno se hace la pregunta. */}
                  {/* EL MOTIVO, DONDE SE VE EL GASTO. Devolver sin decir por
                      qué es mandar a alguien a adivinar. */}
                  {g.estado==="devuelto"&&(
                    <div style={{fontSize:11,color:"var(--danger)",background:"var(--danger-soft)",border:"1px solid var(--danger-border)",borderRadius:8,padding:"6px 9px",marginTop:5,lineHeight:1.45}}>
                      <strong>Devuelto{g.devuelto_nombre?` por ${g.devuelto_nombre}`:""}:</strong> {g.devuelto_motivo||"sin motivo"}
                      <div style={{color:"var(--ink-soft)",marginTop:2}}>Corregilo y vuelve a quedar pendiente de aprobación.</div>
                      {g.cierre_id&&!cierreMirado&&(
                        <div style={{color:"var(--ink-soft)",marginTop:2}}>Se devolvió después de cerrar su vuelta: sigue en el {dondeEsta(g, cierres).replace(/^C/, "c").replace(/^Un/, "un")}.</div>
                      )}
                    </div>
                  )}
                  {cajaActiva?.obra_id&&(
                    !g.obra_factura_id
                      ? <div style={{fontSize:10.5,color:"var(--danger)",fontWeight:700,marginTop:3}}>
                          ⚠ No está en Control de Obra
                          <span style={{fontWeight:400,color:"var(--muted)"}}> · esta plata no cuenta en el avance de la obra</span>
                        </div>
                      : destinos[g.id]?.destinos?.length
                        ? <div style={{fontSize:10.5,color:"var(--ink-soft)",marginTop:3}}>
                            En obra · <strong>{destinos[g.id].destinos.join(" · ")}</strong>
                            {destinos[g.id].sinAsignar>0.009&&(
                              <span style={{color:"var(--warning)",fontWeight:700}}> · ${fmt(destinos[g.id].sinAsignar)} sin asignar</span>
                            )}
                          </div>
                        : <div style={{fontSize:10.5,color:"var(--warning)",fontWeight:600,marginTop:3}}>
                            En obra, sin rubro todavía
                            <span style={{fontWeight:400,color:"var(--muted)"}}> · se asigna en Control de Obra</span>
                          </div>
                  )}
                </div>
                <div style={{textAlign:"right",flexShrink:0}}>
                  {/* UNA DEVOLUCIÓN NO SE LEE COMO UN GASTO. En rojo y con el
                      mismo formato, un −99,97 al lado de un 99,97 se confunde
                      a la velocidad a la que se mira una lista. */}
                  <div style={{fontWeight:700,color:Number(g.monto) < 0 ? "var(--success)" : "var(--danger)",fontSize:14}}>
                    {Number(g.monto) < 0 ? `+$${fmt(Math.abs(g.monto))}` : `$${fmt(g.monto)}`}
                  </div>
                  {Number(g.monto) < 0 && (
                    <div style={{fontSize:9.5,color:"var(--success)",fontWeight:700,letterSpacing:0.3}}>DEVOLUCIÓN</div>
                  )}
                  <div style={{fontSize:10,color:g.estado==="devuelto"?"var(--danger)":g.estado==="aprobado"?"var(--success)":"var(--warning)",fontWeight:600,marginTop:2}}>{g.estado}</div>
                  {admin&&g.estado!=="aprobado"&&<button onClick={()=>aprobarGasto(g.id)} style={{background:"var(--success)",border:"none",borderRadius:6,padding:"3px 8px",color:"#fff",fontSize:10,cursor:"pointer",marginTop:4,fontWeight:600,display:"block"}}>✓ Aprobar</button>}
                  {/* DEVOLVER: está mal cargado y vuelve a quien lo cargó, con
                      el motivo escrito. Se puede devolver uno ya aprobado —el
                      error aparece después, al revisar la planilla— y eso lo
                      saca de "rendido" hasta que se arregle. */}
                  {admin&&g.estado!=="devuelto"&&(
                    <button onClick={()=>devolverGasto(g)}
                      style={{background:"none",border:"1px solid var(--danger)",borderRadius:6,padding:"3px 8px",color:"var(--danger)",fontSize:10,cursor:"pointer",marginTop:4,fontWeight:600,display:"block",fontFamily:"var(--font)"}}>
                      ↩ Devolver
                    </button>
                  )}
                  {(admin||g.subido_por===currentUser.id)&&(
                    <button onClick={()=>{
                      setGastoEditando(g);
                      setGastoForm({descripcion:g.descripcion||"",proveedor:g.proveedor||"",ruc:g.ruc||"",
                        numero_factura:g.numero_factura||"",monto:g.monto||"",fecha:(g.fecha||"").slice(0,10),
                        tipo:g.tipo||"factura",notas:g.notas||"",presupuesto_id:""});
                      setRubrosGasto([]); setArchivoGasto(null); setArchivoPreview(null);
                      // EL RUBRO QUE YA TIENE, A LA VISTA. El formulario abría
                      // vacío aunque el gasto estuviera asignado: no había
                      // forma de saber, desde acá, a qué rubro estaba yendo.
                      if (g.obra_factura_id) {
                        // Y la adición de una orden por aprobar, si fue ahí (236).
                        // Sin la 236 en la base, se lee como antes.
                        supabase.from("obra_asignaciones").select("obra_rubro_id,obra_actividad_id,orden_cambio_linea_id,monto")
                          .eq("factura_id", g.obra_factura_id)
                          .then(r => (r.error ? supabase.from("obra_asignaciones").select("obra_rubro_id,obra_actividad_id,monto").eq("factura_id", g.obra_factura_id) : r))
                          .then(({ data: ya }) => {
                            const suyas = (ya || []).filter(a => a.obra_rubro_id || a.obra_actividad_id || a.orden_cambio_linea_id);
                            if (suyas.length) setRubrosGasto(suyas.map(a => ({
                              ...(a.obra_rubro_id ? { obra_rubro_id: a.obra_rubro_id }
                                : a.obra_actividad_id ? { obra_actividad_id: a.obra_actividad_id }
                                  : { orden_cambio_linea_id: a.orden_cambio_linea_id }),
                              monto: Math.abs(Number(a.monto) || 0),
                            })));
                          });
                      }
                      setDupsGasto({exactos:[],posibles:[]}); setNovaError("");
                      // Lo que ya se había pagado con vales vuelve al
                      // formulario: si no, corregir la fecha de un gasto le
                      // borraría el vale y lo pasaría todo a efectivo.
                      setConVale(Object.fromEntries(pagosObra
                        .filter(x => x.factura_id === g.obra_factura_id && x.nota_credito_id != null)
                        .map(x => [x.nota_credito_id, x.monto])));
                      setSubVista("gasto");
                    }}
                      style={{background:"none",border:"1px solid var(--border)",borderRadius:6,padding:"3px 8px",color:"var(--ink-soft)",fontSize:10,cursor:"pointer",marginTop:4,fontWeight:600,display:"block",fontFamily:"var(--font)"}}>
                      Corregir
                    </button>
                  )}
                  {/* BORRAR UN GASTO MAL CARGADO.
                      Corregir alcanza casi siempre; a veces no: la factura es
                      de otra caja, se cargó dos veces, no era de esta obra. Lo
                      que no puede pasar es que la única salida sea borrar la
                      caja entera. */}
                  {administra && (
                    <button onClick={() => borrarGasto(g)}
                      style={{background:"none",border:"1px solid var(--danger-border, #F3C6C6)",borderRadius:6,padding:"3px 8px",color:"var(--danger)",fontSize:10,cursor:"pointer",marginTop:4,fontWeight:600,display:"block",fontFamily:"var(--font)"}}>
                      Borrar
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── MÓDULO CONTROL DE OBRA ────────────────────────────────────────────────
