import { useState, useRef, useEffect, Fragment } from "react";
import { esNoCotiza, motivoNoCotiza, porBloques, tramoDe, bloqueDe, SEPARADOR_BLOQUE } from "./presupuestos/estructura";
// Los títulos generales: cambiarles el nombre, crear más, pasarles capítulos.
import { cambiarTitulo, capituloNuevoEn, pasarATitulo, cambiarNombre, loQueQuedo, planInverso, sinTitulo, titulosDe } from "./presupuestos/titulos";
import { esOpcional, hayOpcionales, losQueSuman, losOpcionales, estaPartida, partirOpcionales, conOpcional, valorDeOpcionales, pagoDeOpcionales } from "./presupuestos/opcionales";
import { useAvisoAbajo } from "../components/AvisoAbajo";
import FijarPrecios from "./presupuestos/FijarPrecios";
import { alCambiarElPrecio, alCopiarElRubro, alFijarElPrecio, baseEsCosto, margenSobre, paraFijar } from "./presupuestos/precioYUtilidad";
import TraerDeOtro from "./presupuestos/TraerDeOtro";
import { cuentaDeLaSuma, cantidadLeida, avisoDeLaSuma } from "./presupuestos/sumarCantidades";
import { lugarDelRubroNuevo, alFinalDelCapitulo, sinElCapitulo, correrMarcados, llevarMarcados, juntarPorHoja, correrEnSuHoja, llevarEnSuHoja, moverHoja, mismaHoja, hojasEnOrden } from "./presupuestos/moverEnGrupo";
import { subDe, subcapitulosDe, partesDelCapitulo, juntosPorSubcapitulo, mismoGrupo, conSubcapitulos, porQueNoEseNombre, subcapituloCorrido } from "./presupuestos/subcapitulos";
import { loQueSeArrastra, terminarArrastre } from "./presupuestos/arrastre";
import { copiaDelRubro, filaConCopias, avisoDeCopias, ETIQUETA_DE_RECIEN, recienDe, elToqueSacaLaMarca } from "./presupuestos/duplicarRubro";
import { Trash2, Copy, Database, Archive, ArchiveRestore, Search, GanttChartSquare } from "lucide-react";
import ConfirmarBorrado from "../components/ui/ConfirmarBorrado";
import ElegirProyecto from "../components/ElegirProyecto";
import ElegirCliente from "./presupuestos/ElegirCliente";
import { filaDelCliente } from "./presupuestos/clienteDelPresupuesto.js";
import { engancharAlProyecto } from "../lib/cadena";
import { supabase } from "../lib/supabase";
import { alimentarBase, resumenAlimentacion, preciosDeLaBase } from "../lib/baseRubros";
import AdminBD from "./AdminBD";
import BaseRubros from "./presupuestos/BaseRubros";
import { useProyectoALaVista } from "../lib/useProyectoALaVista";
import PreguntasNova from "../components/PreguntasNova";
import { reconocerExcel, recordarFormato } from "../lib/leerExcelPresupuesto";
import { interpretarPresupuesto, interpretarVariasHojas, ivaMetidoEnTotales } from "./controlObra/leerPresupuesto";
import { RESPUESTAS_VACIAS, faltanRespuestas, unidadParaBase } from "../lib/preguntasNova";
import CotizacionPanel from "./CotizacionPanel";
// La matriz para comparar las cotizaciones de varias empresas antes de que entren.
import MatrizCotizaciones from "./presupuestos/MatrizCotizaciones";
import ActualizarDesdeExcel from "./presupuestos/ActualizarDesdeExcel";
import { rubrosDeLaBase, pedidoDeEmparejar, emparejar } from "./presupuestos/llenarBase";
import { cantidadCotizada, PEDIDO_DE_CANTIDAD } from "./presupuestos/cantidadCotizada";
import { planDeSueltos, PEDIDO_DE_CAPITULO } from "./presupuestos/sueltosEnSuCapitulo";
import { libroComoTexto, noEntraElTexto, NO_SON_RUBROS, leerEnPartes, avisoDeIncompleta } from "./presupuestos/leerCotizacionEntera";
import { PEDIDO_DE_TITULOS, planDeEntrada } from "./presupuestos/cotizacionDividida";
import ExportarPresupuesto from "./presupuestos/ExportarPresupuesto";
import ImportarObra from "./controlObra/ImportarObra";
import PreciosDeRubro from "./presupuestos/PreciosDeRubro";
import PasarABase from "./presupuestos/PasarABase";
import ArchivosPresupuesto from "./presupuestos/ArchivosPresupuesto";
import EstadoPresupuesto from "./presupuestos/EstadoPresupuesto";
import { esAdmin } from "../lib/roles";
import { congelado, anotarPresencia, soltarPresencia, quienTrabaja, tomarControl } from "./presupuestos/cicloPresupuesto";
import { guardarOriginal } from "../lib/archivosPresupuesto";
import EditorHonorarios from "./presupuestos/EditorHonorarios";
import RevisarPresupuesto from "./presupuestos/RevisarPresupuesto";
import PanelEtapas from "./presupuestos/PanelEtapas";
import { CampoPrecio, CampoTexto, SelectorUnidad } from "./presupuestos/camposRubro";
import { loQueEstaEnCero, avisoDeCero, cuantosEnCero } from "./presupuestos/rubroEnCero";
import { notaDelProveedor, renglonDelProveedor } from "./presupuestos/proveedorDelRubro";
import ResultadosBase from "./presupuestos/ResultadosBase";
import { puntaje } from "../lib/buscarRubros";
import { lineasHonorarios, totalesPresupuesto, etiquetaHonorario } from "./presupuestos/honorarios";
import { ivaPorRubro, ivaEnRubros } from "./presupuestos/ivaPorRubro";
import { pctEfectivo, parteEnEfectivo, conPorcentaje, renglonesDePago, porcentajeDice, esEnEfectivo, comoSePaga, pctPropio, leerPctDelRubro, NOTA_REFERENCIAL, usaEfectivo, segunElEfectivo, conLaEleccion, tieneAlgoEnEfectivo } from "./presupuestos/efectivoYFactura";
import { guardarEleccion } from "./presupuestos/datosExportacion";
import { CONTRATO, textoDeNova } from "../lib/modelos";
import { subtotalesPorEtapa, etapasUsadas, tieneEtapas, SIN_ETAPA,
  etiquetaDeEtapa, colorDeEtapa } from "./presupuestos/etapas";

// Los precios y totales van siempre a dos decimales: 0,75 con 10 % de
// utilidad es 0,83, no 0,825. Un presupuesto no cobra fracciones de centavo.
const centavos = v => Math.round((Number(v) || 0) * 100) / 100;

// En la lista de «Llevar a», el destino es un capítulo o «capítulo + este
// separador + subcapítulo». Un carácter que no se puede escribir en un nombre.
const SEP_DESTINO = "\u001f";

export default function ModuloPresupuestos({ currentUser, puede, nivelProyecto = () => null, entraATodo = false, onArmarCronograma }) {
  const [subVista, setSubVista] = useState("lista");
  const [presupuestos, setPresupuestos] = useState([]);
  const [borrarPre, setBorrarPre] = useState(null);
  const [duplicando, setDuplicando] = useState(null);
  const [presupuestoActivo, setPresupuestoActivo] = useState(null);
  const [clientes, setClientes] = useState([]);
  const [capitulosDB, setCapitulosDB] = useState([]);
  // capitulosActivos: [{nombre, orden, subcapitulos?: [nombres]}] ordenados
  const [capitulosActivos, setCapitulosActivos] = useState([]);
  // El panel para traer rubros y capítulos de otro presupuesto, y el capítulo
  // sobre el que se está soltando algo (para iluminarlo).
  const [verTraer, setVerTraer] = useState(false);
  const [sobreCap, setSobreCap] = useState(null);
  const [items, setItems] = useState([]);
  // Lo último de los rubros, para cambios seguidos (aplicar varias correcciones
  // de NOVA de una vez): cada uno parte del anterior, no de una copia vieja.
  const itemsRef = useRef(items); itemsRef.current = items;
  const [exportar, setExportar] = useState(false);
  // El rubro cuyo precio base se está eligiendo de la base de rubros, y la
  // base leída (se vuelve a leer si pasó más de un minuto: una cotización
  // recién guardada tiene que aparecer).
  const [eligiendoPrecio, setEligiendoPrecio] = useState(null);
  const [pasarABase, setPasarABase] = useState(false);
  // La ventana de «Fijar precios»: los rubros con un Util% que es un ajuste.
  const [fijando, setFijando] = useState(false);
  // El precio que tenía cada rubro al entrar a su casilla, para saber al
  // salir si de verdad se lo cambió.
  const precioAlEntrar = useRef({});
  // Armar: capítulos y rubros en su orden. Revisar: la misma información en
  // una tabla que se ordena por precio, cantidad o total, con alertas y NOVA.
  const [modoDetalle, setModoDetalle] = useState("armar");
  // La lista: los que se trabajan y los históricos, que quedan de referencia.
  const [pestanaLista, setPestanaLista] = useState("activos");
  const [busquedaLista, setBusquedaLista] = useState("");
  const [baseRubros, setBaseRubros] = useState(null);
  const [uploadingCotizacion, setUploadingCotizacion] = useState(false);
  // Por dónde va la lectura de una cotización larga, que se lee por partes.
  const [pasoCotizacion, setPasoCotizacion] = useState("");
  const [cotizacionResult, setCotizacionResult] = useState(null);
  const [uploadingBD, setUploadingBD] = useState(false);
  const [bdResult, setBdResult] = useState(null);
  const [bdRubros, setBdRubros] = useState([]); // editable rubros list
  const [bdMeta, setBdMeta] = useState({ proveedor:"", cliente:"", fecha:new Date().getFullYear().toString() });
  // Quedarse con el armado del Excel, no solo con sus precios.
  const [guardarReferencia, setGuardarReferencia] = useState(true);
  // Lo que NOVA pregunta antes de guardar (origen de los precios, unidades) y
  // lo leído del Excel, para recordar su formato.
  const [bdPreguntas, setBdPreguntas] = useState(RESPUESTAS_VACIAS);
  const [bdSugerencia, setBdSugerencia] = useState({});
  const [bdLectura, setBdLectura] = useState(null);
  const [guardandoBD, setGuardandoBD] = useState(false);
  const [proveedores, setProveedores] = useState([]);
  const [modalRubro, setModalRubro] = useState(null);
  const [busquedaRubro, setBusquedaRubro] = useState("");
  // Dónde busca el buscador de arriba. Arranca en el presupuesto: al abrir uno
  // —sobre todo uno histórico— lo que se busca es lo que ese presupuesto tiene,
  // no los 955 rubros de la oficina.
  const [dondeBuscar, setDondeBuscar] = useState("presupuesto");
  // Buscar un rubro por nombre dentro del presupuesto y, a la vez, en la base
  // de rubros para agregarlo sin salir de la tabla.
  const [buscaArmar, setBuscaArmar] = useState("");
  const [archivosVersion, setArchivosVersion] = useState(0);
  // Quién más está en este presupuesto ahora, y si decidí trabajarlo igual.
  const [otros, setOtros] = useState([]);
  // Quién tiene el control del presupuesto abierto: el primero que llegó.
  const [manda, setManda] = useState(null);
  const [capDestino, setCapDestino] = useState("");
  const [nuevoCapitulo, setNuevoCapitulo] = useState("");
  // De qué presupuesto son los capítulos que hay en pantalla: al cambiar de
  // uno a otro, los vacíos no se arrastran.
  const pidCargado = useRef(null);
  const [showAddCap, setShowAddCap] = useState(false);
  // LOS TÍTULOS GENERALES (presupuestos/titulos.js). En qué título entra el
  // capítulo que se está por agregar: null es «donde entraba siempre», "" sin
  // título, el nombre de uno que ya hay, o TITULO_NUEVO, y entonces vale lo
  // escrito en `tituloEscrito`.
  const [tituloDelNuevo, setTituloDelNuevo] = useState(null);
  const [tituloEscrito, setTituloEscrito] = useState("");
  // Lo que no se pudo hacer con un título o un capítulo, dicho en el lugar
  // donde se intentó: { pid, donde, texto }.
  const [avisoTitulo, setAvisoTitulo] = useState(null);
  // Los capítulos de ahora, para lo que termina de guardarse un rato después
  // de pedido, o se deshace: que no parta de una lista vieja.
  const capsRef = useRef(capitulosActivos); capsRef.current = capitulosActivos;
  // EXTRAS OPCIONALES (presupuestos/opcionales.js): capítulos que van debajo
  // del total y no suman. Todo lo que suma en esta pantalla mira `itemsQueSuman`.
  // Sin capítulos opcionales es la misma lista de rubros de siempre.
  const conOpcionales = hayOpcionales(capitulosActivos);
  const itemsQueSuman = losQueSuman(items, capitulosActivos);
  const [nuevoOpcional, setNuevoOpcional] = useState("");
  const titulosEnCurso = useRef(false);
  const [showAdminBD, setShowAdminBD] = useState(false);
  // Comparando cotizaciones: la matriz ocupa el lugar del presupuesto.
  const [comparando, setComparando] = useState(false);
  // Una versión nueva del Excel que alimenta el presupuesto (versionesDelExcel.js).
  const [actualizandoExcel, setActualizandoExcel] = useState(false);
  const [form, setForm] = useState({ nombre:"", cliente_id:"", cliente_nombre:"", lead_id:"", honorarios_pct:0, iva_pct:12, notas:"" });
  // Si no se pudo guardar dónde va el IVA, se dice al lado del selector.
  const [avisoIva, setAvisoIva] = useState("");
  const [avisoEfectivo, setAvisoEfectivo] = useState("");
  // Los proyectos, para que el presupuesto cuelgue de uno y se vea desde ahí.
  const [proyectos, setProyectos] = useState([]);
  // Ver y editar son dos cosas distintas y el módulo las trataba como una:
  // quien entraba, tocaba. Con "Crear y editar presupuestos" apagado se ve
  // todo —los rubros, los precios, el total— y se puede exportar, pero no se
  // cambia nada. Es lo que hace falta para que un residente o una arquitecta
  // consulten el presupuesto de su obra sin poder moverlo.
  // Editar se decide por proyecto, no con una llave que abre todos: a Camila se
  // le da ESTE presupuesto para trabajarlo y ese otro solo para mirarlo. Si el
  // presupuesto no cuelga de ningún proyecto, manda el permiso general.
  const nivelDelActivo = presupuestoActivo?.lead_id ? nivelProyecto(presupuestoActivo.lead_id) : null;
  // Quién puede tocar un presupuesto.
  //
  // Antes esto arrancaba con esAdmin(), que salteaba todo lo demás: un Admin
  // editaba cualquier presupuesto aunque en Permisos estuviera apagado y
  // aunque en el proyecto se le hubiera puesto "Presupuesto: Ver". El permiso
  // existía pero no servía para nada contra un Admin, que es justamente de
  // quien a veces hay que poder limitarlo.
  //
  // Ahora son dos llaves, y hacen falta las dos:
  //
  //   1. "Crear y editar presupuestos" en Ajustes → Permisos. Apagado, esa
  //      persona los lee y no los toca, sea Admin o residente.
  //   2. En el proyecto, "Presupuesto: Editar". En "Ver" solo lee ese.
  //
  // El Director queda afuera a propósito: si se pudiera dejar sin permiso al
  // dueño de la app, un error de edición lo encerraría fuera de su propio
  // presupuesto y nadie podría devolvérselo.
  const esDirector = currentUser.role === "owner";
  const puedeEditarPresupuestos = esDirector || (puede ? puede("presupuestos.crear") : true);
  const puedeEditar = puedeEditarPresupuestos
    && (presupuestoActivo?.lead_id ? nivelDelActivo === "editar" : true);
  const sinAcceso = !!presupuestoActivo?.lead_id && !nivelDelActivo;
  // La base de rubros es el activo de la oficina: los precios con los que se
  // cotiza todo. Entra quien puede editar presupuestos —el que solo los lee no
  // tiene nada que hacer ahí, y lo que toque ahí sale en todos los que vengan.
  const puedeBD = puedeEditarPresupuestos;
  const [cambiandoProyecto, setCambiandoProyecto] = useState(false);
  // El cliente también se puede cambiar: ver clienteDelPresupuesto.js.
  const [cambiandoCliente, setCambiandoCliente] = useState(false);
  const [guardandoCliente, setGuardandoCliente] = useState(false);
  const [avisoCliente, setAvisoCliente] = useState("");
  const idDelActivo = presupuestoActivo?.id ?? null;
  useEffect(() => { setCambiandoCliente(false); setAvisoCliente(""); }, [idDelActivo]);
  const proyectoDelActivo = proyectos.find(x => x.id === presupuestoActivo?.lead_id) || null;
  // Para el bloc de notas: con un presupuesto abierto, la hoja es la de su proyecto.
  useProyectoALaVista("presupuestos", presupuestoActivo?.lead_id || null);

  /** Mover este presupuesto a otro proyecto (o dejarlo sin ninguno). */
  /**
   * Mover este presupuesto a otro proyecto —o corregir el que se eligió mal—.
   *
   * Se lleva la cadena entera: su obra y la caja chica de esa obra. Mover solo
   * el presupuesto dejaba la obra colgando del proyecto equivocado, que es
   * peor que el error original: ahí el control de obra deja de cuadrar con su
   * presupuesto y nadie entiende por qué.
   */
  async function asignarProyecto(leadId) {
    if (!presupuestoActivo) return;
    const valor = leadId ? Number(leadId) : null;
    await engancharAlProyecto({ tipo: "presupuesto", id: presupuestoActivo.id }, valor);
    setPresupuestoActivo(p => ({ ...p, lead_id: valor }));
    setPresupuestos(ps => ps.map(p => p.id === presupuestoActivo.id ? { ...p, lead_id: valor } : p));
    setCambiandoProyecto(false);
    fetchProyectos();
  }

  const [manualRubro, setManualRubro] = useState({ descripcion:"", unidad:"", cantidad:1, precio_unitario:0 });
  const cotizRef = useRef(null);
  const fileBDRef = useRef(null);

  useEffect(() => { fetchPresupuestos(); fetchClientes(); fetchProveedores(); fetchCapitulosDB(); fetchProyectos(); }, []);

  // Mientras el presupuesto está abierto se anota que alguien lo trabaja, y se
  // mira quién más lo tiene abierto. Es un aviso, no un candado: la marca se
  // vence sola a los diez minutos.
  useEffect(() => {
    const p = subVista === "detalle" ? presupuestoActivo : null;
    if (!p?.id) { setOtros([]); return; }
    let vivo = true;
    const latir = async () => {
      await anotarPresencia(p.id, currentUser);
      const { manda: quien, otros: o } = await quienTrabaja(p.id, currentUser);
      if (vivo) { setManda(quien); setOtros(o); }
    };
    latir();
    // Cada veinte segundos: si el que tenía el control se fue, el que queda
    // tiene que enterarse rápido, no dentro de un minuto.
    const reloj = setInterval(latir, 20000);
    return () => { vivo = false; clearInterval(reloj); soltarPresencia(p.id, currentUser); };
    // eslint-disable-next-line
  }, [presupuestoActivo?.id, subVista]);

  // Trabajando de a dos, lo que cargó el otro tiene que aparecer solo. Se
  // refresca cada diez segundos, pero NUNCA mientras alguien está escribiendo:
  // recargar la lista con el cursor dentro de una casilla le borraría lo que
  // está tecleando, que es peor que ver el cambio diez segundos más tarde.
  useEffect(() => {
    if (subVista !== "detalle" || !presupuestoActivo?.id || !otros.length) return;
    const id = presupuestoActivo.id;
    const reloj = setInterval(() => {
      const foco = document.activeElement?.tagName;
      if (foco === "INPUT" || foco === "TEXTAREA" || foco === "SELECT") return;
      fetchItems(id);
    }, 10000);
    return () => clearInterval(reloj);
    // eslint-disable-next-line
  }, [presupuestoActivo?.id, subVista, otros.length]);

  // Si el total guardado quedó atrás de sus rubros —un cambio que no alcanzó a
  // recalcular—, se corrige al abrirlo. Solo con los rubros de este mismo
  // presupuesto: al cambiar de uno a otro, un instante se ven los del anterior,
  // y recalcular ahí le escribiría a uno los totales del otro.
  useEffect(() => {
    if (subVista !== "detalle" || !presupuestoActivo || !items.length) return;
    if (!items.every(i => i.presupuesto_id === presupuestoActivo.id)) return;
    // Con los capítulos de OTRO presupuesto todavía en pantalla no se sabe cuáles son opcionales: se espera.
    if (pidCargado.current !== presupuestoActivo.id) return;
    const suma = Math.round(losQueSuman(items, capitulosActivos).reduce((s, i) => s + (Number(i.total) || 0), 0) * 100) / 100;
    if (Math.abs((Number(presupuestoActivo.subtotal) || 0) - suma) > 0.01) recalcTotales(items);
  }, [items, capitulosActivos, presupuestoActivo?.id, presupuestoActivo?.subtotal, subVista]); // eslint-disable-line

  // LOS OPCIONALES, EN SU LUGAR: al final, debajo del total. Un capítulo nuevo
  // entra al final de la lista —debajo de los opcionales—. En vez de
  // enseñárselo a cada camino que agrega capítulos, se endereza acá, un
  // momento después. Sin capítulos opcionales no hace nada.
  useEffect(() => {
    const pid = presupuestoActivo?.id;
    if (subVista !== "detalle" || !pid || pidCargado.current !== pid || !puedeEditar || congelado(presupuestoActivo)) return;
    if (estaPartida(capitulosActivos)) return;
    const espera = setTimeout(async () => {
      if (pidCargado.current !== pid || titulosEnCurso.current) return;
      const caps = capsRef.current;
      if (estaPartida(caps)) return;
      const lista = partirOpcionales(caps);
      setCapitulosActivos(lista);
      await guardarOrden(numerar(lista, itemsRef.current));
      await guardarCapitulos(lista, pid);
    }, 400);
    return () => clearTimeout(espera);
  }, [capitulosActivos, presupuestoActivo?.id, subVista, puedeEditar]); // eslint-disable-line

  async function fetchPresupuestos() {
    const { data } = await supabase.from("presupuestos").select("*").order("created_at",{ascending:false});
    setPresupuestos(data||[]);
  }
  async function fetchProyectos() {
    const { data } = await supabase.from("leads").select("id,nombre,resultado").order("nombre");
    setProyectos((data || []).filter(l => l.resultado !== "perdido"));
  }
  async function fetchClientes() {
    const { data } = await supabase.from("clientes").select("*").order("nombre");
    setClientes(data||[]);
  }
  async function fetchProveedores() {
    const { data } = await supabase.from("proveedores").select("id,nombre").order("nombre");
    setProveedores(data||[]);
  }
  async function fetchCapitulosDB() {
    const { data } = await supabase.from("capitulos").select("*").order("nombre");
    setCapitulosDB((data||[]).map(c=>c.nombre));
  }
  // Un presupuesto del que ya se activó una obra no se borra: la obra copió
  // sus rubros pero lo sigue apuntando como origen, y sin él se pierde de
  // dónde salió la línea base que se está controlando.
  // Casi ningún presupuesto arranca en blanco: se parte de uno parecido y se
  // ajustan cantidades y precios. Duplicar copia los rubros pero no el estado
  // ni los totales del original — el nuevo nace en borrador, como si se
  // hubiera creado a mano.
  // "Casa Fowler" → "Casa Fowler (v2)", y la siguiente "(v3)": el número sale de
  // las versiones que ya existen, no de contar clics.
  function siguienteVersion(nombre) {
    const base = nombre.replace(/\s*\(v\d+\)\s*$/i, "").trim();
    const esc = base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`^${esc}(?:\\s*\\(v(\\d+)\\))?$`, "i");
    const nums = presupuestos.map(p => (p.nombre || "").trim().match(re)).filter(Boolean).map(m => Number(m[1] || 1));
    return `${base} (v${Math.max(1, ...nums) + 1})`;
  }

  async function duplicarPresupuesto(pre, nombreNuevo) {
    setDuplicando(pre.id);
    // LA COPIA LLEVA SU LISTA DE CAPÍTULOS, que es donde dice cuáles son
    // opcionales (y los subcapítulos, y los que todavía están vacíos). Sin
    // ella, los extras opcionales de la v1 pasaban a sumar en la v2. Se lee de
    // la base: la de la lista de presupuestos puede ser de antes de un cambio.
    const { data: deLaBase } = await supabase.from("presupuestos").select("capitulos").eq("id", pre.id).maybeSingle();
    const listaDeCapitulos = Array.isArray(deLaBase?.capitulos) ? deLaBase.capitulos : Array.isArray(pre.capitulos) ? pre.capitulos : null;
    const { data: nuevo, error } = await supabase.from("presupuestos").insert({
      nombre: nombreNuevo || `${pre.nombre} (copia)`,
      ...(listaDeCapitulos?.length ? { capitulos: listaDeCapitulos } : {}),
      cliente_id: pre.cliente_id, cliente_nombre: pre.cliente_nombre,
      honorarios_pct: pre.honorarios_pct, iva_pct: pre.iva_pct,
      ...(Array.isArray(pre.honorarios) ? { honorarios: pre.honorarios } : {}),
      // Las notas del documento del cliente son parte del presupuesto, no de
      // un envío: la v2 de un presupuesto del cliente se sigue pudiendo
      // exportar en su formato.
      // Y dónde va el IVA también: la v2 se presenta igual que la v1.
      // Y si la parte en efectivo va prendida o apagada, también.
      ...(pre.exportacion?.notasCliente != null || pre.exportacion?.ivaEnRubros || typeof pre.exportacion?.conEfectivo === "boolean"
        ? { exportacion: {
            ...(pre.exportacion.notasCliente != null ? { notasCliente: pre.exportacion.notasCliente, origenNotas: pre.exportacion.origenNotas || "cliente" } : {}),
            ...(pre.exportacion.ivaEnRubros ? { ivaEnRubros: true } : {}),
            ...(typeof pre.exportacion.conEfectivo === "boolean" ? { conEfectivo: pre.exportacion.conEfectivo } : {}) } } : {}),
      estado: "borrador", created_by: currentUser.id,
      subtotal: pre.subtotal, honorarios_monto: pre.honorarios_monto,
      iva_monto: pre.iva_monto, total: pre.total,
      // Lo que va en efectivo, si lo tiene (migración 215): la copia vale lo mismo.
      ...(Number(pre.efectivo_monto) ? { efectivo_monto: pre.efectivo_monto } : {}),
    }).select().single();
    if (error || !nuevo) { alert("No se pudo duplicar: " + (error?.message || "")); setDuplicando(null); return; }

    const { data: orig } = await supabase.from("presupuesto_items").select("*").eq("presupuesto_id", pre.id).order("orden");
    const copias = (orig || []).map(({ id, presupuesto_id, created_at, ...resto }) => ({ ...resto, presupuesto_id: nuevo.id }));
    for (let i = 0; i < copias.length; i += 100) {
      const { error: e } = await supabase.from("presupuesto_items").insert(copias.slice(i, i + 100));
      if (e) { alert("Se creó la copia pero fallaron algunos rubros: " + e.message); break; }
    }
    setDuplicando(null);
    await fetchPresupuestos();
    setPresupuestoActivo(nuevo); fetchItems(nuevo.id); setSubVista("detalle");
  }

  // Un precio elegido de la base de rubros reemplaza el precio base: la
  // utilidad del rubro se conserva y el precio final se recalcula con ella.
  /**
   * FIJAR EL PRECIO de los rubros elegidos (Hernán, 2/12/2026: el Util% que
   * traen de otros presupuestos «no es una utilidad, es un ajuste de precio»).
   * El precio final queda igual, pasa a ser la base, y Util% queda en 0. No
   * cambia ningún total, así que no hay nada que recalcular.
   *
   * Se puede deshacer unos segundos: la base vieja se pierde al fijar, y es
   * el único dato de este cambio que no vuelve solo.
   * @returns true si se guardó todo
   */
  async function fijarPrecios(ids) {
    const elegidos = new Set(ids);
    const antes = new Map(), despues = new Map();
    for (const i of itemsRef.current) {
      const c = elegidos.has(i.id) ? alFijarElPrecio(i) : null;
      if (!c) continue;
      antes.set(i.id, { precio_base: i.precio_base ?? null, utilidad_pct: i.utilidad_pct ?? 0 });
      despues.set(i.id, c);
    }
    if (!despues.size) return true;
    const guardar = async campos => {
      const lista = [...campos.keys()];
      const res = await Promise.all(lista.map(id => supabase.from("presupuesto_items").update(campos.get(id)).eq("id", id)));
      const hechos = new Set(lista.filter((id, k) => !res[k].error));
      const quedan = itemsRef.current.map(i => (hechos.has(i.id) ? { ...i, ...campos.get(i.id) } : i));
      itemsRef.current = quedan; setItems(quedan);
      return { hechos, fallo: res.find(r => r.error) };
    };
    const { hechos, fallo } = await guardar(despues);
    if (fallo) { alert(`No se pudieron fijar todos los precios (quedaron ${hechos.size} de ${despues.size}): ${fallo.error.message}`); return false; }
    const n = hechos.size;
    avisarAbajo(n === 1 ? "Se fijó el precio de 1 rubro. El total no cambió." : `Se fijó el precio de ${n} rubros. El total no cambió.`, async () => {
      const vuelta = await guardar(new Map([...hechos].map(id => [id, antes.get(id)])));
      if (vuelta.fallo) alert("No se pudo deshacer del todo: " + vuelta.fallo.error.message);
      else avisarAbajo("Quedó como estaba.");
    });
    return true;
  }

  async function aplicarPreciosBase(cambios) {
    const porId = new Map(cambios.map(c => [c.id, Number(c.precio_base)]));
    const nuevos = items.map(i => {
      if (!porId.has(i.id)) return i;
      const base = porId.get(i.id);
      const pct = Number(i.utilidad_pct) || 0;
      const precio = centavos(base * (1 + pct / 100));
      return { ...i, precio_base: base, precio_unitario: precio, total: centavos((Number(i.cantidad) || 0) * precio) };
    });
    const cambiados = nuevos.filter(i => porId.has(i.id));
    const res = await Promise.all(cambiados.map(i => supabase.from("presupuesto_items")
      .update({ precio_base: i.precio_base, precio_unitario: i.precio_unitario, total: i.total }).eq("id", i.id)));
    const fallo = res.find(r => r.error);
    if (fallo) { alert("No se pudieron actualizar todos los precios: " + fallo.error.message); return; }
    setItems(nuevos); recalcTotales(nuevos); setEligiendoPrecio(null);
  }

  // UNA VERSIÓN NUEVA DEL EXCEL QUE ALIMENTA EL PRESUPUESTO (Hernán,
  // 28/11/2026: «que vuelva a leer otra versión y se actualicen rubros,
  // cantidades y precios e ingresen nuevos rubros»). Qué cambia lo decidió
  // planDeLaVersion() con lo que se marcó; acá solo se escribe.
  //
  //   actualizar  [{ id, campos, mover }]  rubros que ya estaban; `mover`: pasa a otro capítulo
  //   entran      [{ capitulo, campos }]   al final de su capítulo; uno nuevo va al final
  //   quitar      [id]
  // @returns el error, o null si entró todo.
  async function aplicarVersionDelExcel({ actualizar = [], entran = [], quitar = [] } = {}) {
    if (!presupuestoActivo) return "No hay un presupuesto abierto.";
    const pid = presupuestoActivo.id;
    const sin205 = e => (/fuente_/.test(e?.message || "") ? "Para actualizar desde Excel falta correr la migración 205 en Supabase." : null);
    const fallo = e => { fetchItems(pid); return sin205(e) || "No se pudo escribir todo en el presupuesto: " + e.message; };
    let lista = itemsRef.current;
    let caps = [...capitulosActivos];
    const capituloDe = nombre => {
      let c = caps.find(x => x.nombre === nombre);
      if (!c) { c = { nombre, orden: Math.max(0, ...caps.map(x => Number(x.orden) || 0)) + 1 }; caps = [...caps, c]; }
      return c;
    };
    const ultimoDe = (nombre, capOrden) => Math.max(capOrden * 1000 - 1, ...lista.filter(i => i.capitulo === nombre).map(i => Number(i.orden) || 0));

    // 1. Lo que ya estaba. Si pasa a otro capítulo, va al final de ese.
    const cambios = actualizar.map(u => {
      if (!u.mover) return u;
      const c = capituloDe(u.mover);
      const orden = ultimoDe(u.mover, c.orden) + 1;
      lista = lista.map(i => (i.id === u.id ? { ...i, capitulo: u.mover, orden } : i));
      return { ...u, campos: { ...u.campos, orden } };
    });
    for (let k = 0; k < cambios.length; k += 40) {
      const res = await Promise.all(cambios.slice(k, k + 40).map(u => supabase.from("presupuesto_items").update(u.campos).eq("id", u.id)));
      const mal = res.find(r => r.error);
      if (mal) return fallo(mal.error);
    }
    // 2. Lo que ya no viene y se quitó.
    if (quitar.length) {
      const { error } = await supabase.from("presupuesto_items").delete().in("id", quitar);
      if (error) return fallo(error);
    }
    // 3. Lo que entra, al final de su capítulo. TODO JUNTO Y AL FINAL: entra
    // todo o no entra nada. Antes se escribía capítulo por capítulo; si uno
    // fallaba, los anteriores ya estaban adentro, y cada «Aceptar» de nuevo los
    // volvía a meter (Hernán, 29/12/2026: doce rubros quedaron siete veces).
    // Así, si algo falla, repetir no duplica: lo de arriba da lo mismo dos veces.
    const nuevos = [];
    for (const capN of [...new Set(entran.map(x => x.capitulo))]) {
      const c = capituloDe(capN);
      const ultimo = ultimoDe(capN, c.orden);
      entran.filter(x => x.capitulo === capN).forEach((x, k) => nuevos.push({ presupuesto_id: pid, ...x.campos, extra: !!x.campos.extra, orden: ultimo + 1 + k }));
    }
    if (nuevos.length) {
      const { error } = await supabase.from("presupuesto_items").insert(nuevos);
      if (error) return fallo(error);
    }
    // Los capítulos nuevos, guardados: si no, al recargar reaparecen al final.
    if (caps.length !== capitulosActivos.length) { setCapitulosActivos(caps); await guardarCapitulos(caps, pid); }
    await fetchItems(pid);
    const { data: frescos } = await supabase.from("presupuesto_items").select("id,total").eq("presupuesto_id", pid);
    if (frescos) await recalcTotales(frescos);
    return null;
  }

  // LO ELEGIDO EN LA MATRIZ DE COTIZACIONES ALIMENTA EL PRESUPUESTO (Hernán,
  // 26/11/2026: «una vez escogida una, los rubros de la proforma alimentarían
  // el capítulo del presupuesto... o se empareja con los rubros»). Qué entra,
  // qué cambia y qué se quita lo decide planDeAplicar(); acá solo se escribe.
  //
  //   entran   renglones de la proforma que entran como rubros nuevos, al final de su capítulo
  //   cambian  rubros que ya estaban: se actualizan (otra versión, otra empresa, o se emparejan)
  //   quitan   ids de rubros que se quitan (salieron de la comparativa y ya no están elegidos,
  //            o los que se tildaron como reemplazados)
  //   sueltan  ids de rubros emparejados que dejan de estar elegidos: quedan, sin la marca
  //
  // Cada rubro queda marcado con la fila de la comparativa de la que salió
  // (migración 197) y con de qué papel (migración 138).
  // @returns el error, o null si entró todo.
  async function aplicarElegidos({ entran = [], cambian = [], quitan = [], sueltan = [] } = {}) {
    if (!presupuestoActivo) return null;
    const ahora = new Date().toISOString();
    const sin197 = e => (/comparativa_fila/.test(e?.message || "") ? "Para pasar lo elegido al presupuesto falta correr la migración 197 en Supabase." : null);
    const delPapel = c => ({
      comparativa_fila: c.comparativa_fila, cotizacion_archivo_id: c.cotizacion_archivo_id, cotizacion_proveedor: c.cotizacion_proveedor,
      cotizacion_renglon: c.cotizacion_renglon, cotizacion_cantidad: c.cotizacion_cantidad, cotizacion_at: ahora,
    });
    const valores = c => ({ descripcion: c.descripcion, unidad: c.unidad, cantidad: c.cantidad, precio_base: c.precio_base, precio_unitario: c.precio_unitario, total: c.total });
    const fallo = e => { fetchItems(presupuestoActivo.id); return sin197(e) || "No se pudo escribir todo en el presupuesto: " + e.message; };
    let lista = itemsRef.current;

    // 1. Lo que ya estaba y cambia.
    const res = await Promise.all(cambian.map(c => supabase.from("presupuesto_items").update({ ...valores(c), ...delPapel(c) }).eq("id", c.id)));
    const mal = res.find(r => r.error);
    if (mal) return fallo(mal.error);
    const porId = new Map(cambian.map(c => [String(c.id), c]));
    lista = lista.map(i => { const c = porId.get(String(i.id)); return c ? { ...i, ...valores(c), ...delPapel(c) } : i; });

    // 2. Lo que entra, al final de su capítulo: después del último rubro que tenga.
    for (const capN of [...new Set(entran.map(c => c.capitulo))]) {
      const suyos = entran.filter(c => c.capitulo === capN);
      const existente = capitulosActivos.find(c => c.nombre === capN);
      const capOrden = existente ? existente.orden : Math.max(0, ...capitulosActivos.map(c => c.orden)) + 1;
      if (!existente) { const conNuevo = [...capitulosActivos, { nombre: capN, orden: capOrden }]; setCapitulosActivos(conNuevo); guardarCapitulos(conNuevo); }
      const ultimo = Math.max(capOrden * 1000 - 1, ...lista.filter(i => i.capitulo === capN).map(i => Number(i.orden) || 0));
      const { data, error } = await supabase.from("presupuesto_items").insert(suyos.map((c, k) => ({
        presupuesto_id: presupuestoActivo.id, capitulo: capN, orden: ultimo + 1 + k, utilidad_pct: 0, ...valores(c), ...delPapel(c),
      }))).select();
      if (error) return fallo(error);
      lista = [...lista, ...(data || [])];
    }

    // 3. Lo que se quita.
    if (quitan.length) {
      const { error } = await supabase.from("presupuesto_items").delete().in("id", quitan);
      if (error) return fallo(error);
      const fuera = new Set(quitan.map(String));
      lista = lista.filter(i => !fuera.has(String(i.id)));
    }

    // 4. Lo emparejado que deja de estar elegido: el rubro queda, sin la marca.
    if (sueltan.length) {
      const { error } = await supabase.from("presupuesto_items").update({ comparativa_fila: null }).in("id", sueltan);
      if (error) return fallo(error);
      const sueltos = new Set(sueltan.map(String));
      lista = lista.map(i => (sueltos.has(String(i.id)) ? { ...i, comparativa_fila: null } : i));
    }

    lista = [...lista].sort((a, b) => (Number(a.orden) || 0) - (Number(b.orden) || 0));
    itemsRef.current = lista; setItems(lista); recalcTotales(lista);
    return null;
  }

  // La base de rubros se lee entera una vez y se busca en memoria: son unos
  // cientos de rubros y así la búsqueda responde tecla por tecla. Se vuelve a
  // leer al minuto: una cotización recién guardada tiene que aparecer.
  function cargarBase(forzar) {
    if (!forzar && baseRubros && Date.now() - baseRubros.leida < 60000) return;
    if (baseRubros?.leyendo) return;
    setBaseRubros({ leyendo: true, leida: Date.now(), buscar: () => null, todos: [] });
    preciosDeLaBase()
      .then(b => setBaseRubros({ ...b, leida: Date.now() }))
      .catch(e => setBaseRubros({ buscar: () => null, todos: [], error: e.message || String(e), leida: Date.now() }));
  }

  // Un rubro del presupuesto responde a la búsqueda igual que uno de la base:
  // por partes del nombre, sin tildes y en cualquier orden.
  const coincideBusqueda = i => puntaje(i.descripcion, buscaArmar) > 0 || puntaje(i.capitulo, buscaArmar) > 0;
  const itemsFiltrados = buscaArmar ? items.filter(coincideBusqueda) : items;

  function abrirPreciosDeRubro(item) {
    setEligiendoPrecio(item);
    cargarBase();
  }

  // Honorarios: ninguno, de administración, de diseño arquitectónico, los dos
  // u otros, en % del costo directo o monto fijo. Sin la migración 028 solo
  // se puede guardar la suma de los porcentajes, y se avisa.
  async function guardarHonorarios(lista) {
    const limpia = lista.map(h => ({ nombre: String(h.nombre || "").trim(), tipo: h.tipo === "monto" ? "monto" : "pct", valor: Number(h.valor) || 0 }));
    const sumaPct = limpia.filter(h => h.tipo === "pct").reduce((s, h) => s + h.valor, 0);
    const { error } = await supabase.from("presupuestos").update({ honorarios: limpia, honorarios_pct: sumaPct }).eq("id", presupuestoActivo.id);
    if (error && /column|schema cache/i.test(error.message)) {
      alert("Falta correr la migración 028 en Supabase para guardar varios honorarios con su nombre. Por ahora se guarda solo la suma de los porcentajes.");
      await supabase.from("presupuestos").update({ honorarios_pct: sumaPct }).eq("id", presupuestoActivo.id);
    } else if (error) { alert("No se pudieron guardar los honorarios: " + error.message); return; }
    recalcTotales(items, { honorarios: limpia, honorarios_pct: sumaPct });
  }

  /**
   * Los honorarios, convertidos en un capítulo del presupuesto.
   *
   * Al pie no viajan a la obra: a la obra van los RUBROS. El contrato de Diners
   * Aéreo entró al control por $172.127,27 cuando el presupuesto, con su 10% de
   * administración, son $189.340,00 — faltaban $17.212,73 que sí se le cobran
   * al cliente y que ningún número de la obra conocía.
   *
   * Como capítulo son renglones: se planillan, se controlan y llevan IVA como
   * todo lo demás. Y se sacan del pie en el mismo gesto, porque si no se
   * cobrarían dos veces.
   */
  async function honorariosACapitulo(nuevos) {
    if (!presupuestoActivo || !nuevos.length) return;
    const capOrden = (capitulosActivos.length || 0) + 1;
    const filas = nuevos.map((x, i) => ({
      presupuesto_id: presupuestoActivo.id,
      capitulo: x.capitulo,
      descripcion: x.descripcion,
      unidad: x.unidad,
      cantidad: x.cantidad,
      precio_unitario: x.precio_unitario,
      total: x.total,
      orden: capOrden * 1000 + i,
    }));
    const { data, error } = await supabase.from("presupuesto_items").insert(filas).select();
    if (error) { alert("No se pudo crear el capítulo de honorarios: " + error.message); return; }

    // Y se van del pie: el mismo monto en dos lugares se cobra dos veces.
    const { error: e2 } = await supabase.from("presupuestos")
      .update({ honorarios: [], honorarios_pct: 0 }).eq("id", presupuestoActivo.id);
    if (e2) { alert("El capítulo se creó, pero los honorarios siguen sumándose al pie: " + e2.message); return; }

    const juntos = [...items, ...(data || [])];
    setItems(juntos);
    await recalcTotales(juntos, { honorarios: [], honorarios_pct: 0 });
  }

  // El área la escribe quien arma el presupuesto: no sale de los rubros.
  async function guardarArea(valor) {
    const area = Number(valor) > 0 ? Number(valor) : null;
    if ((presupuestoActivo.area_m2 ?? null) === area) return;
    setPresupuestoActivo(p => ({ ...p, area_m2: area }));
    const { error } = await supabase.from("presupuestos").update({ area_m2: area }).eq("id", presupuestoActivo.id);
    if (error && /column|schema cache/i.test(error.message)) alert("Falta correr la migración 029 en Supabase para guardar el área. Por ahora el valor por m² se ve, pero no queda guardado.");
    else if (error) alert("No se pudo guardar el área: " + error.message);
  }

  // Pasar a históricos no borra ni cambia nada del presupuesto: deja de estar
  // entre los que se trabajan y queda de referencia, de solo lectura.
  async function archivarPresupuesto(pre, archivar) {
    const archivado_at = archivar ? new Date().toISOString() : null;
    const { error } = await supabase.from("presupuestos").update({ archivado_at }).eq("id", pre.id);
    if (error) {
      alert(/column|schema cache/i.test(error.message) ? "Falta correr la migración 030 en Supabase para separar activos y pasados." : "No se pudo mover: " + error.message);
      return;
    }
    setPresupuestos(ps => ps.map(p => p.id === pre.id ? { ...p, archivado_at } : p));
    if (presupuestoActivo?.id === pre.id) setPresupuestoActivo(p => ({ ...p, archivado_at }));
  }

  /**
   * Cambiar el cliente de este presupuesto: el que sale en el PDF y en el Excel.
   *
   * Un presupuesto armado como copia de otro se queda con el cliente del
   * original, y no había dónde cambiarlo. Se cambia solo en un borrador: el que
   * ya se envió le llegó a ese cliente con ese nombre.
   */
  async function cambiarCliente({ id, nombre, nuevo }) {
    if (!presupuestoActivo || guardandoCliente || !puedeEditar || congelado(presupuestoActivo)) return;
    if (!nuevo && String(id) === String(presupuestoActivo.cliente_id ?? "")) { setCambiandoCliente(false); return; }
    setAvisoCliente(""); setGuardandoCliente(true);
    try {
      let cliente = { id, nombre };
      if (nuevo) {
        const { data, error } = await supabase.from("clientes").insert({ nombre }).select().single();
        if (error || !data) { setAvisoCliente("No se pudo crear el cliente: " + (error?.message || "la base no contestó") + "."); return; }
        cliente = data;
        setClientes(prev => [...prev, data].sort((x, y) => String(x.nombre || "").localeCompare(String(y.nombre || ""), "es")));
      }
      const fila = filaDelCliente(cliente);
      const { data: escrito, error } = await supabase.from("presupuestos").update(fila).eq("id", presupuestoActivo.id).select("id");
      if (error || !(escrito || []).length) { setAvisoCliente("No se pudo cambiar el cliente: " + (error?.message || "la base no lo dejó guardar") + "."); return; }
      setPresupuestoActivo(p => ({ ...p, ...fila }));
      setPresupuestos(ps => ps.map(p => p.id === presupuestoActivo.id ? { ...p, ...fila } : p));
      setCambiandoCliente(false);
    } finally { setGuardandoCliente(false); }
  }

  async function renombrarPresupuesto(nombre) {
    const limpio = String(nombre || "").trim();
    if (!presupuestoActivo || !limpio || limpio === presupuestoActivo.nombre) return;
    const { error } = await supabase.from("presupuestos").update({ nombre: limpio }).eq("id", presupuestoActivo.id);
    if (error) { alert("No se pudo cambiar el nombre: " + error.message); return; }
    setPresupuestoActivo(p => ({ ...p, nombre: limpio }));
    setPresupuestos(ps => ps.map(p => p.id === presupuestoActivo.id ? { ...p, nombre: limpio } : p));
  }

  async function revisarPresupuesto(pre) {
    const { data: obras } = await supabase.from("obras").select("nombre").eq("presupuesto_id", pre.id);
    if ((obras || []).length) {
      return { bloqueo: `No se puede borrar: de este presupuesto se activó ${obras.length === 1 ? "la obra" : "las obras"} ${obras.map(o => o.nombre).join(", ")}. Es la línea base contra la que se mide ese control.\n\nPara borrarlo, primero hay que borrar esa obra.` };
    }
    const { data: items } = await supabase.from("presupuesto_items").select("id").eq("presupuesto_id", pre.id);
    return { bloqueo: null, detalle: [
      `${(items || []).length} rubros del presupuesto`,
      `El documento por $${fmt(pre.total)}`,
      "Los capítulos y rubros de tu base de datos NO se tocan",
    ] };
  }

  async function ejecutarBorradoPresupuesto(pre) {
    await supabase.from("presupuesto_items").delete().eq("presupuesto_id", pre.id);
    const { error } = await supabase.from("presupuestos").delete().eq("id", pre.id);
    return error;
  }

  async function fetchItems(pid) {
    const { data } = await supabase.from("presupuesto_items").select("*").eq("presupuesto_id",pid).order("orden");
    setItems(data||[]);
    // Los capítulos se reconstruyen desde los rubros, que es de donde sale su
    // orden. Pero un capítulo recién creado todavía no tiene ninguno: si solo
    // se mira los rubros, desaparece en el primer refresco —y encima deja los
    // números corridos—. Los vacíos se conservan hasta que alguien les cargue
    // algo o los borre.
    const caps = [];
    (data||[]).forEach(i => {
      if (i.capitulo && !caps.find(c=>c.nombre===i.capitulo)) {
        caps.push({ nombre: i.capitulo, orden: Math.floor(i.orden/1000)||caps.length+1 });
      }
    });
    pidCargado.current = pid;

    // De dónde salen los capítulos: de la lista guardada con el presupuesto si
    // la hay —ahí están también los que todavía no tienen rubros, que de los
    // rubros no se pueden deducir— y si no, de los rubros, como siempre.
    const { data: pre } = await supabase.from("presupuestos").select("capitulos").eq("id", pid).maybeSingle();
    const guardados = Array.isArray(pre?.capitulos) ? pre.capitulos : null;

    let lista;
    if (guardados?.length) {
      // Un capítulo que aparece en los rubros y no en la lista —importado, o
      // cargado antes de que esto existiera— se suma al final en vez de perderse.
      const faltan = caps.filter(c => !guardados.some(g => g.nombre === c.nombre));
      const tope = Math.max(0, ...guardados.map(g => Number(g.orden) || 0));
      lista = [...guardados, ...faltan.map((c, k) => ({ ...c, orden: tope + k + 1 }))];
    } else {
      lista = caps;
    }
    lista = [...lista].sort((a, b) => (a.orden || 0) - (b.orden || 0));

    // Y se endereza la numeración: 1, 2, 3… sin huecos. Agregar un capítulo le
    // sumaba uno al orden de los de abajo sin que nadie ocupara el lugar que
    // se liberaba arriba, así que con dos agregados la lista quedaba 1, 8, 9.
    // Un hueco obliga a quien mira el presupuesto a preguntarse si falta un
    // capítulo, y eso en un documento que se le manda al cliente no va.
    // CADA HOJA JUNTA. Un presupuesto que vino de un libro de varias hojas
    // tiene sus capítulos agrupados por hoja; si quedaron mezclados —se
    // importaba ordenando solo por número de fila, y cada hoja empieza en la
    // 1—, se juntan acá, en el orden en que aparece cada hoja.
    let juntadas = false;
    if (porBloques(lista.map(c => ({ nombre: c.nombre, subtotal: 0 })))) {
      // Cada grupo por su lado: los que suman, y los opcionales, que van al final.
      const juntos = [...juntarPorHoja(lista.filter(c => !esOpcional(c)).map(c => c.nombre)), ...juntarPorHoja(lista.filter(esOpcional).map(c => c.nombre))];
      if (juntos.some((n, i) => n !== lista[i].nombre)) {
        lista = juntos.map((n, i) => ({ ...lista.find(c => c.nombre === n), orden: i + 1 }));
        juntadas = true;
      }
    }
    // Si se juntaron, hay que guardar aunque la numeración ya sea 1, 2, 3…: los
    // rubros llevan el número viejo de su capítulo.
    // LOS OPCIONALES, AL FINAL: debajo del total.
    if (!estaPartida(lista)) { lista = partirOpcionales(lista); juntadas = true; }
    const consecutivos = !juntadas && lista.every((c, i) => Number(c.orden) === i + 1);
    // Cada capítulo conserva la lista de sus subcapítulos (migración 207).
    const enderezada = consecutivos ? lista : lista.map((c, i) => ({ nombre: c.nombre, orden: i + 1, ...(c.subcapitulos?.length ? { subcapitulos: c.subcapitulos } : {}), ...(pctEfectivo(c) > 0 ? { efectivo_pct: pctEfectivo(c) } : {}), ...(c.opcional ? { opcional: true } : {}) }));
    setCapitulosActivos(enderezada);

    if (!consecutivos) {
      // Los rubros llevan su capítulo codificado en el orden: si se renumeran
      // los capítulos y ellos no, quedan apuntando a otro.
      const corregidos = numerar(enderezada, data || []);
      const cambiados = corregidos.filter((x, k) => x.orden !== (data || [])[k]?.orden);
      if (cambiados.length) {
        setItems(corregidos);
        await Promise.all(cambiados.map(x =>
          supabase.from("presupuesto_items").update({ orden: x.orden }).eq("id", x.id)));
      }
      await guardarCapitulos(enderezada, pid);
    }
  }

  /**
   * Guardar la lista de capítulos del presupuesto.
   *
   * Es lo que hace que un capítulo exista aunque no tenga rubros todavía.
   * Sin la migración 064 no pasa nada: se sigue trabajando como antes, con los
   * capítulos deducidos de los rubros.
   */
  /**
   * Guardar la lista de capítulos y su orden.
   *
   * ES LO QUE HACE QUE EL ORDEN SOBREVIVA A SALIR Y VOLVER. Al abrir un
   * presupuesto la lista sale de esta columna; lo que no esté acá se deduce de
   * los rubros y SE AGREGA AL FINAL. Así que una pantalla que reordena, agrega
   * o renombra un capítulo sin llamar a esto deja un orden que se ve bien
   * hasta que alguien recarga, y entonces el capítulo reaparece último — o dos
   * veces, con el nombre viejo y el nuevo.
   *
   * El error se avisa: un guardado que falla en silencio es indistinguible de
   * uno que funcionó, y el que lo ordenó se entera recién al día siguiente.
   */
  async function guardarCapitulos(lista, pid = presupuestoActivo?.id, { callado = false } = {}) {
    if (!pid || !Array.isArray(lista)) return null;
    // Con sus subcapítulos, en su orden: es donde viven los que todavía no
    // tienen rubros, igual que los capítulos vacíos.
    // Y con la marca de los opcionales (presupuestos/opcionales.js), que se guardan siempre al final.
    // Y con su parte en efectivo, si la tiene (presupuestos/efectivoYFactura.js).
    const limpia = partirOpcionales(lista).map((c, k) => ({ nombre: c.nombre, orden: c.orden ?? k + 1, ...(c.subcapitulos?.length ? { subcapitulos: c.subcapitulos } : {}), ...(pctEfectivo(c) > 0 ? { efectivo_pct: pctEfectivo(c) } : {}), ...(c.opcional ? { opcional: true } : {}) }));
    const { error } = await supabase.from("presupuestos").update({ capitulos: limpia }).eq("id", pid);
    if (error && !callado) alert("No se pudo guardar el orden de los capítulos: " + error.message);
    return error || null;
  }
  async function saveCapituloToDB(nombre) {
    if (!capitulosDB.includes(nombre)) {
      await supabase.from("capitulos").insert({ nombre, orden: capitulosDB.length+1 });
      setCapitulosDB(prev=>[...prev, nombre]);
    }
  }

  // Get item number within capitulo: capIdx.itemIdx (e.g. 2.3)
  function getItemNum(capOrden, itemsEnCap, itemIdx) {
    return `${capOrden}.${itemIdx+1}`;
  }

  async function crearPresupuesto() {
    if (!form.nombre || !form.cliente_nombre) return;
    let cliente_id = form.cliente_id;
    if (form.cliente_id === "nuevo" && form.cliente_nombre) {
      const { data: nc } = await supabase.from("clientes").insert({ nombre:form.cliente_nombre }).select().single();
      if (nc) { cliente_id = nc.id; setClientes(prev=>[...prev,nc]); }
    }
    const fila = {
      nombre:form.nombre, cliente_id:cliente_id||null,
      cliente_nombre:form.cliente_nombre,
      honorarios_pct:Number(form.honorarios_pct),
      iva_pct:Number(form.iva_pct),
      notas:form.notas, created_by:currentUser.id,
      ...(form.lead_id ? { lead_id: Number(form.lead_id) } : {}),
    };
    let { data, error } = await supabase.from("presupuestos").insert(fila).select().single();
    // Sin la migración 046 el presupuesto se crea igual, sin su proyecto.
    if (error && /column|schema cache/i.test(error.message)) {
      const { lead_id, ...resto } = fila;
      ({ data, error } = await supabase.from("presupuestos").insert(resto).select().single());
    }
    if (!error && data) {
      setPresupuestoActivo(data); setItems([]); setCapitulosActivos([]);
      setSubVista("detalle"); fetchPresupuestos();
    }
  }

  // El orden de los rubros es lo único que se guarda del orden: al volver a
  // abrir el presupuesto, los capítulos se reconstruyen desde ese número
  // (capítulo × 1000 + posición). Mover un capítulo solo en pantalla, como
  // antes, se perdía al recargar.
  //
  // CADA SUBCAPÍTULO, JUNTO. La fila de un capítulo se guarda con sus rubros
  // sueltos primero y después cada subcapítulo con los suyos, que es como se
  // ve: así la obra y todo lo que lee los rubros por su orden los recibe igual
  // que el presupuesto. Sin subcapítulos la fila queda como venía.
  function numerar(caps, lista, secuencias = {}) {
    const porId = new Map(lista.map(i => [i.id, { ...i }]));
    caps.forEach(c => {
      const delCap = lista.filter(i => i.capitulo === c.nombre);
      const ids = secuencias[c.nombre] || [...delCap].sort((a, b) => a.orden - b.orden).map(i => i.id);
      const enFila = ids.map(id => porId.get(id)).filter(Boolean);
      juntosPorSubcapitulo(enFila, subcapitulosDe(c, delCap)).forEach((x, k) => { x.orden = c.orden * 1000 + k; });
    });
    return lista.map(i => porId.get(i.id));
  }
  async function guardarOrden(nuevos) {
    const antes = new Map(items.map(i => [i.id, i.orden]));
    setItems(nuevos);
    const cambios = nuevos.filter(i => antes.get(i.id) !== i.orden);
    const res = await Promise.all(cambios.map(i => supabase.from("presupuesto_items").update({ orden: i.orden }).eq("id", i.id)));
    const fallo = res.find(r => r.error);
    if (fallo) alert("No se pudo guardar el orden: " + fallo.error.message);
    return !fallo;
  }
  // Los rubros marcados para mover. Varios, y de cualquier capítulo: casi
  // nunca se mueve uno solo —un presupuesto importado trae cinco rubros de
  // carpintería metidos en albañilería— y moverlos de a uno son cinco idas y
  // vueltas para un solo error del Excel.
  const [moviendo, setMoviendo] = useState([]);
  // La etapa que se les va a poner a los rubros marcados. Se queda puesta
  // entre asignaciones: casi siempre van varios grupos seguidos a la misma.
  const [etapaNueva, setEtapaNueva] = useState("");
  const marcado = id => moviendo.some(x => x.id === id);
  const marcar = item => setMoviendo(ms =>
    ms.some(x => x.id === item.id) ? ms.filter(x => x.id !== item.id) : [...ms, item]);
  // Un capítulo entero, de un toque: se suman todos sus rubros a la selección,
  // o se sacan. Lo que ya estaba marcado en otros capítulos no se toca.
  const marcarVarios = (lista, poner) => setMoviendo(ms => {
    const suyos = new Set(lista.map(i => i.id));
    const otros = ms.filter(x => !suyos.has(x.id));
    return poner ? [...otros, ...lista] : otros;
  });
  // El capítulo elegido en la barra de abajo para llevar los marcados. Vuelve
  // a quedar sin elegir después de cada movida: uno que quedara puesto manda
  // el grupo siguiente al capítulo anterior con un solo toque.
  const [destinoDeMarcados, setDestinoDeMarcados] = useState("");
  const [avisoAbajo, avisarAbajo] = useAvisoAbajo();

  // CON LOS MARCADOS SE MUEVE O SE DUPLICA (Hernán, 2/12/2026: «duplicar un
  // rubro pero que no se vaya al final: duplicar y asignar dónde va», y «abajo
  // al pie la opción de duplicar o mover»). Se elige en la barra de abajo; los
  // mismos destinos —«acá» en una fila, el título de un capítulo, la lista de
  // la barra— reciben los rubros o sus copias. Sin nada marcado vuelve a
  // «mover»: que quedara en «duplicar» de la vez anterior copiaría sin querer.
  const [copiando, setCopiando] = useState(false);
  // O SE SUMAN SUS CANTIDADES A OTRO RUBRO (Hernán, 02/01/2027: «sumar
  // cantidades de rubros para sumarlas a otro rubro»). Es el tercer modo de la
  // barra: los marcados no se mueven ni cambian, y «sumar acá» en una fila
  // elige el rubro que las recibe. La cuenta se muestra antes de hacerla.
  const [sumando, setSumando] = useState(false);
  const [sumarEn, setSumarEn] = useState(null);   // { id, numero }
  useEffect(() => { if (!moviendo.length) { setCopiando(false); setSumando(false); setSumarEn(null); } }, [moviendo.length]);
  // LA CALCULADORA ya no vive acá: está en toda la app (App.jsx). Lo único
  // que este módulo le avisa es que suba mientras está la barra de los rubros
  // marcados, para no quedar una encima de la otra.
  const hayMarcados = moviendo.length > 0;
  useEffect(() => {
    document.body.classList.toggle("con-barra-de-marcados", hayMarcados);
    return () => document.body.classList.remove("con-barra-de-marcados");
  }, [hayMarcados]);

  // LO RECIÉN AGREGADO, MOVIDO O DUPLICADO QUEDA MARCADO (Hernán, 2/12/2026:
  // «rubro nuevo que se ingresa o se mueve que quede marcado, porque es
  // difícil encontrarlo»). La fila queda pintada, con su etiqueta. No se
  // guarda: es de esta pantalla y de este momento.
  const [recien, setRecien] = useState({});
  // LA MARCA SE VA CON EL SIGUIENTE TOQUE (Hernán, 2/12/2026: «ya se copió, se
  // movió… se queda marcada: desmarcar después del siguiente clic»). Quedaba
  // hasta lo próximo que se agregara o se moviera, y seguía pintada cuando ya
  // se estaba en otra cosa. Vale cualquier toque en la pantalla, menos el
  // botón del aviso de abajo: «Ver» lleva hasta el rubro, y llegar a una fila
  // sin su marca no sirve. Deslizar la lista no es un toque: se puede ir a
  // buscarlo y sigue marcado.
  // Se empieza a escuchar un instante después de marcar, para que no la saque
  // el mismo toque que la puso.
  useEffect(() => {
    if (!Object.keys(recien).length) return undefined;
    const quitar = e => { if (elToqueSacaLaMarca(e.target)) setRecien({}); };
    const reloj = setTimeout(() => document.addEventListener("click", quitar, true), 0);
    return () => { clearTimeout(reloj); document.removeEventListener("click", quitar, true); };
  }, [recien]);
  // Lleva la pantalla hasta un rubro. Si ya se ve, no la mueve: que la lista
  // salte debajo del dedo es peor que no encontrarlo.
  const irAlRubro = (id, siempre = false) => setTimeout(() => {
    const fila = document.getElementById(`rubro-${id}`);
    if (!fila) return;
    const r = fila.getBoundingClientRect();
    const alto = window.innerHeight || document.documentElement.clientHeight || 0;
    if (siempre || r.top < 90 || r.bottom > alto - 130) fila.scrollIntoView({ behavior: "smooth", block: "center" });
  }, 120);
  function marcarRecien(ids, tipo, { ir = true } = {}) {
    const lista = (ids || []).filter(id => id != null);
    if (!lista.length) return;
    setRecien(recienDe(lista, tipo));
    if (ir) irAlRubro(lista[0]);
  }

  // Un lugar para arriba o para abajo, entre los que se ven con él: los
  // sueltos del capítulo, los de su subcapítulo o los extras. Cambia de lugar
  // con su vecino de pantalla, no con uno de otro grupo.
  async function moverRubro(item, direccion) {
    const delCap = items.filter(i => i.capitulo === item.capitulo).sort((a, b) => a.orden - b.orden);
    const ids = delCap.map(i => i.id);
    const suyos = delCap.filter(i => mismoGrupo(i, item)).map(i => i.id);
    const k = suyos.indexOf(item.id), j = k + direccion;
    if (k < 0 || j < 0 || j >= suyos.length) return;
    const a = ids.indexOf(suyos[k]), b = ids.indexOf(suyos[j]);
    [ids[a], ids[b]] = [ids[b], ids[a]];
    await guardarOrden(numerar(capitulosActivos, items, { [item.capitulo]: ids }));
    // Con las flechas el rubro queda a un lugar: se marca, pero la pantalla no se mueve.
    marcarRecien([item.id], "movido", { ir: false });
  }

  /**
   * Qué se escribe en un rubro que cambia de lugar: su capítulo y, si hay
   * subcapítulos en juego, su subcapítulo. El subcapítulo va solo cuando hace
   * falta —el destino es uno, o el rubro venía de uno—: sin la migración 207
   * todo lo demás sigue andando como antes.
   */
  const lugarNuevo = (movidos, capitulo, sub) => ({
    capitulo, ...(sub || movidos.some(i => subDe(i)) ? { subcapitulo: sub || null } : {}),
  });
  const avisoDeSubcapitulos = error => (/column|schema cache/i.test(error?.message || "")
    ? "Para usar subcapítulos falta correr en Supabase la migración 207 (subcapítulos del presupuesto)."
    : null);

  /**
   * Mover un rubro a cualquier lugar de su capítulo, en dos toques.
   *
   * Con las flechas, bajar un rubro veinte lugares son veinte clics, y en un
   * capítulo de 38 rubros eso no se hace: se deja mal ordenado. Acá se marca
   * el que se quiere mover y se toca dónde va; la distancia da igual y la
   * lista puede desplazarse en el medio, que es justo lo que una pantalla
   * larga necesita y lo que arrastrar no soporta bien.
   *
   * Es el mismo gesto del eslabón del cronograma —marcar uno, tocar el otro—
   * para no inventar un segundo idioma dentro de la misma app.
   */
  async function moverRubrosJuntoA(marcados, destino) {
    const mover = (marcados || []).filter(m => m.id !== destino?.id);
    if (!mover.length || !destino) return;
    const capDestino = destino.capitulo;

    // Los que vienen de otro capítulo cambian de capítulo primero. Es la
    // misma operación que antes vivía en un selector aparte: moverlo de lugar
    // y moverlo de capítulo son la misma acción para quien ordena un
    // presupuesto, y tener dos controles al lado solo obligaba a elegir cuál.
    // Y quedan en el subcapítulo de la fila que se tocó: van a su lado.
    const subDestino = subDe(destino);
    const deAhora = mover.map(m => items.find(i => i.id === m.id) || m);
    const deOtroCap = deAhora.filter(m => m.capitulo !== capDestino || subDe(m) !== subDestino);
    const lugar = lugarNuevo(deOtroCap, capDestino, subDestino);
    if (deOtroCap.length) {
      const { error } = await supabase.from("presupuesto_items")
        .update(lugar).in("id", deOtroCap.map(m => m.id));
      if (error) { alert(avisoDeSubcapitulos(error) || "No se pudo mover de capítulo: " + error.message); return; }
    }

    const movidos = new Set(mover.map(m => m.id));
    const cambiados = new Set(deOtroCap.map(m => m.id));
    const conCapitulo = items.map(i => (cambiados.has(i.id) ? { ...i, ...lugar } : i));
    const ids = conCapitulo.filter(i => i.capitulo === capDestino)
      .sort((a, b) => a.orden - b.orden).map(i => i.id)
      .filter(id => !movidos.has(id));
    const j = ids.indexOf(destino.id);
    if (j < 0) return;
    // Quedan ENCIMA del que se tocó, y en el orden en que estaban: uno mira la
    // fila donde quiere que estén y la toca. Dejarlos debajo obliga a pensar
    // "toco el de arriba del lugar", que es una traducción de más en cada
    // movimiento.
    const enOrden = conCapitulo.filter(i => movidos.has(i.id)).sort((a, b) => a.orden - b.orden).map(i => i.id);
    ids.splice(j, 0, ...enOrden);
    const guardado = await guardarOrden(numerar(capitulosActivos, conCapitulo, { [capDestino]: ids }));
    if (guardado) marcarRecien(enOrden, "movido");
  }

  /**
   * Llevar los rubros marcados a un capítulo, todos de una (Hernán, 1/12/2026:
   * «seleccionar rubros de otros capítulos para mover a otros capítulos…
   * varias selecciones, no de una en una»).
   *
   * Con «acá» hay que tocar una fila del capítulo de destino, y un capítulo
   * vacío no tiene filas: los capítulos del formato de un cliente, recién
   * agregados, no se podían llenar con los rubros que ya estaban. Acá el
   * destino es el capítulo, no una fila: entran al final, en el orden que
   * tenían, y los que ya estaban ahí no se mueven.
   */
  //
  // CON SUBCAPÍTULOS (Hernán, 2/12/2026) el destino puede ser uno de ellos:
  // `sub` es su nombre, y entran al final de ese subcapítulo. Sin `sub` —el
  // «Mover acá» del título del capítulo— quedan sueltos en el capítulo, que
  // es también la forma de sacar un rubro de su subcapítulo.
  async function llevarRubrosAlCapitulo(marcados, destino, sub = "") {
    const ids = (marcados || []).map(m => m.id);
    if (!ids.length || !capitulosActivos.some(c => c.nombre === destino)) return;
    const { fila } = alFinalDelCapitulo(items, ids, destino);
    const van = new Set(ids);
    const cambian = items.filter(i => van.has(i.id) && (i.capitulo !== destino || subDe(i) !== sub));
    const lugar = lugarNuevo(cambian, destino, sub);
    if (cambian.length) {
      const { error } = await supabase.from("presupuesto_items")
        .update(lugar).in("id", cambian.map(i => i.id));
      if (error) { alert(avisoDeSubcapitulos(error) || "No se pudo mover de capítulo: " + error.message); return; }
    }
    const cambiados = new Set(cambian.map(i => i.id));
    const conCapitulo = items.map(i => (cambiados.has(i.id) ? { ...i, ...lugar } : i));
    const guardado = await guardarOrden(numerar(capitulosActivos, conCapitulo, { [destino]: fila }));
    // Se dice a dónde fueron: el capítulo de destino casi nunca está a la vista.
    const n = conCapitulo.filter(i => van.has(i.id)).length;
    const donde = sub ? `«${sub}», en ${destino}` : `«${destino}»`;
    if (!guardado) return;
    // Quedan marcados allá, y el aviso lleva hasta ellos: desde la barra de
    // abajo se sigue marcando donde uno está, así que la pantalla no se mueve sola.
    const primero = fila.find(id => van.has(id));
    marcarRecien(fila.filter(id => van.has(id)), "movido", { ir: false });
    avisarAbajo(n === 1 ? `1 rubro pasó a ${donde}.` : `${n} rubros pasaron a ${donde}.`, () => irAlRubro(primero, true), "Ver");
  }

  /**
   * DUPLICAR RUBROS de este presupuesto (Hernán, 2/12/2026: «copiar un rubro
   * ya existente inmediatamente abajo» y «duplicar y asignar dónde va»).
   *
   * @param marcados los rubros a copiar
   * @param lugar    { debajoDe: rubro } la copia justo debajo de ese ·
   *                 { encimaDe: rubro } las copias donde se tocó, como al mover ·
   *                 { capitulo: nombre, sub?: nombre } al final de ese capítulo
   *                 o, con `sub`, al final de ese subcapítulo
   *
   * CON SUBCAPÍTULOS la copia queda en el de la fila que se tocó —o en el de
   * su original, si va justo debajo—; al título de un subcapítulo, en ese; y
   * al título del capítulo, suelta. No arrastra el subcapítulo del original a
   * otro lado: iría a parar lejos de donde se la puso.
   *
   * Las copias se escriben al final del capítulo y enseguida se guarda el
   * orden con ellas en su lugar: si eso segundo fallara, quedan al final y se
   * avisa, pero no se pierde nada. Los originales no se tocan.
   */
  async function duplicarRubros(marcados, lugar = {}) {
    if (!presupuestoActivo) return;
    const base = itemsRef.current;
    const pedidos = new Set((marcados || []).map(m => m.id));
    const originales = base.filter(i => pedidos.has(i.id)).sort((a, b) => a.orden - b.orden);
    const ancla = lugar.debajoDe || lugar.encimaDe || null;
    const capitulo = ancla ? ancla.capitulo : lugar.capitulo;
    const cap = capitulosActivos.find(c => c.nombre === capitulo);
    if (!originales.length || !cap) return;
    const delCap = base.filter(i => i.capitulo === capitulo).sort((a, b) => a.orden - b.orden);
    const desde = lugarDelRubroNuevo(delCap);
    const sub = ancla ? subDe(base.find(i => i.id === ancla.id) || ancla) : String(lugar.sub || "").trim();
    let filas = originales.map((r, k) => ({
      ...copiaDelRubro(r, { presupuestoId: presupuestoActivo.id, capitulo, orden: cap.orden * 1000 + desde + k }),
      ...(sub ? { subcapitulo: sub } : {}) }));
    let { data, error } = await supabase.from("presupuesto_items").insert(filas).select();
    // Sin las columnas de nota, de extra o de etapa, entran sin eso.
    if (error && /column|schema cache/i.test(error.message)) {
      filas = filas.map(({ nota: _n, extra: _e, etapa: _t, ...x }) => x);
      ({ data, error } = await supabase.from("presupuesto_items").insert(filas).select());
    }
    if (error) { alert((sub && avisoDeSubcapitulos(error)) || "No se pudo duplicar: " + error.message); return; }
    const copias = [...(data || [])].sort((a, b) => a.orden - b.orden);
    if (!copias.length) return;
    const idsCopias = copias.map(c => c.id);
    // La lista se vuelve a leer: mientras se escribían las copias pudo cambiar
    // una casilla, y armar el orden con la lista de antes pisaría ese cambio.
    const sonCopias = new Set(idsCopias);
    const ahora = itemsRef.current.filter(i => !sonCopias.has(i.id));
    const conCopias = [...ahora, ...copias];
    const filaDelCap = ahora.filter(i => i.capitulo === capitulo).sort((a, b) => a.orden - b.orden).map(i => i.id);
    const enSuLugar = filaConCopias(filaDelCap, idsCopias,
      lugar.debajoDe ? { debajoDe: ancla.id } : lugar.encimaDe ? { encimaDe: ancla.id } : {});
    const ordenados = numerar(capitulosActivos, conCopias, { [capitulo]: enSuLugar });
    itemsRef.current = ordenados;
    await guardarOrden(ordenados);
    recalcTotales(ordenados);
    marcarRecien(idsCopias, "copia");
    avisarAbajo(avisoDeCopias(originales, lugar.debajoDe ? { debajoDe: true } : { capitulo, subcapitulo: sub }), () => deshacerCopias(idsCopias));
  }

  /** «Deshacer» del aviso de duplicar: se van las copias recién hechas, y nada más. */
  async function deshacerCopias(ids) {
    const { error } = await supabase.from("presupuesto_items").delete().in("id", ids);
    if (error) { alert("No se pudieron quitar las copias: " + error.message); return; }
    const fuera = new Set(ids);
    const quedan = itemsRef.current.filter(i => !fuera.has(i.id));
    itemsRef.current = quedan;
    setItems(quedan);
    setMoviendo(ms => ms.filter(x => !fuera.has(x.id)));
    setRecien({});
    recalcTotales(quedan);
  }

  // ── LOS SUBCAPÍTULOS DE UN CAPÍTULO (Hernán, 2/12/2026) ──
  //
  // «Siempre en presupuestos hay capítulos y subcapítulos antes de los
  // rubros». El subcapítulo es un nombre en el rubro; su orden, y los que
  // todavía no tienen rubros, van en la lista de capítulos del presupuesto.
  // La cuenta —4, 4.1, 4.1.1— está en presupuestos/subcapitulos.js.

  // El capítulo al que se le está agregando un subcapítulo, y lo que se escribe.
  const [subNuevo, setSubNuevo] = useState(null);
  const subsDelCapitulo = (capNombre, lista = itemsRef.current) =>
    subcapitulosDe(capitulosActivos.find(c => c.nombre === capNombre), lista.filter(i => i.capitulo === capNombre));

  /** Guarda la lista de subcapítulos de un capítulo y deja los rubros en ese orden. */
  async function guardarSubcapitulos(capNombre, lista, rubros = itemsRef.current) {
    const caps = conSubcapitulos(capitulosActivos, capNombre, lista);
    setCapitulosActivos(caps);
    await guardarCapitulos(caps);
    await guardarOrden(numerar(caps, rubros));
  }

  /** Un subcapítulo nuevo entra al final de su capítulo, vacío. */
  async function agregarSubcapitulo(capNombre, nombre) {
    const subs = subsDelCapitulo(capNombre);
    const no = porQueNoEseNombre(subs, nombre);
    if (no) { avisarAbajo(no); return; }
    setSubNuevo(null);
    await guardarSubcapitulos(capNombre, [...subs, nombre.trim()]);
  }

  /** Cambiarle el nombre: en la lista del capítulo y en cada rubro suyo. */
  async function renombrarSubcapitulo(capNombre, viejo, escrito) {
    const nuevo = String(escrito ?? "").trim();
    if (!nuevo || nuevo === viejo) return false;
    const subs = subsDelCapitulo(capNombre);
    const no = porQueNoEseNombre(subs, nuevo, viejo);
    if (no) { avisarAbajo(no); return false; }
    const suyos = itemsRef.current.filter(i => i.capitulo === capNombre && subDe(i) === viejo);
    if (suyos.length) {
      const { error } = await supabase.from("presupuesto_items").update({ subcapitulo: nuevo }).in("id", suyos.map(i => i.id));
      if (error) { alert(avisoDeSubcapitulos(error) || "No se pudo cambiar el nombre: " + error.message); return false; }
    }
    const ids = new Set(suyos.map(i => i.id));
    const rubros = itemsRef.current.map(i => (ids.has(i.id) ? { ...i, subcapitulo: nuevo } : i));
    itemsRef.current = rubros; setItems(rubros);
    await guardarSubcapitulos(capNombre, subs.map(s => (s === viejo ? nuevo : s)), rubros);
    return true;
  }

  /**
   * Sacar un subcapítulo: se va el título y sus rubros quedan sueltos en el
   * capítulo. NO BORRA RUBROS: borrar se hace con la ✕ de cada rubro o con la
   * del capítulo entero, que pide confirmación.
   */
  async function quitarSubcapitulo(capNombre, nombre) {
    const subs = subsDelCapitulo(capNombre);
    const suyos = itemsRef.current.filter(i => i.capitulo === capNombre && subDe(i) === nombre);
    if (suyos.length) {
      const { error } = await supabase.from("presupuesto_items").update({ subcapitulo: null }).in("id", suyos.map(i => i.id));
      if (error) { alert(avisoDeSubcapitulos(error) || "No se pudo sacar el subcapítulo: " + error.message); return; }
    }
    const ids = new Set(suyos.map(i => i.id));
    const rubros = itemsRef.current.map(i => (ids.has(i.id) ? { ...i, subcapitulo: null } : i));
    itemsRef.current = rubros; setItems(rubros);
    await guardarSubcapitulos(capNombre, subs.filter(s => s !== nombre), rubros);
    const n = suyos.length;
    avisarAbajo(n === 0 ? `Se sacó el subcapítulo «${nombre}».`
      : `Se sacó el subcapítulo «${nombre}»: ${n === 1 ? "su rubro quedó suelto" : `sus ${n} rubros quedaron sueltos`} en ${capNombre}.`);
  }

  /** Un subcapítulo, con sus rubros, un lugar para arriba o para abajo en su capítulo. */
  async function moverSubcapitulo(capNombre, nombre, dir) {
    const subs = subsDelCapitulo(capNombre);
    const corrida = subcapituloCorrido(subs, nombre, dir);
    if (corrida.every((s, i) => s === subs[i])) return;
    await guardarSubcapitulos(capNombre, corrida);
  }

  /**
   * Un capítulo nuevo entra AL FINAL, en el orden en que se agregan (Hernán,
   * 1/12/2026). Entraba arriba, y cargar una lista de a uno la dejaba al
   * revés. Queda justo encima del cuadro «Agregar capítulo», a la vista; a
   * otro lugar se lo lleva con las flechas o desde el resumen.
   */
  async function agregarCapitulo(nombre) {
    const pid = presupuestoActivo?.id;
    // EN QUÉ TÍTULO NACE (presupuestos/titulos.js): después del último capítulo
    // del título elegido en el cuadro. Sin títulos, o si el título es nuevo,
    // al final como siempre. Lo que no se puede —sin nombre, repetido— se dice
    // en el cuadro en vez de no hacer nada.
    if (tituloElegido === TITULO_NUEVO && !tituloEscrito.trim()) { setAvisoTitulo({ pid, donde: "nuevo", texto: "Escribí el nombre del título nuevo." }); return; }
    const plan = capituloNuevoEn(capitulosActivos.map(c => c.nombre), tituloElegido === TITULO_NUEVO ? tituloEscrito : tituloElegido, nombre);
    if (plan.error) { setAvisoTitulo({ pid, donde: "nuevo", texto: plan.error }); return; }
    setAvisoTitulo(null);
    // Se vuelve a numerar la lista entera desde 1, sin huecos.
    const porNombre = new Map(capitulosActivos.map(c => [c.nombre, c]));
    const reordenados = plan.orden.map((n, i) => ({ ...(porNombre.get(n) ?? { nombre: n }), orden: i + 1 }));
    setCapitulosActivos(reordenados);
    // Los rubros llevan su capítulo codificado en el orden: si el capítulo se
    // mueve y ellos no, quedan en otro lado.
    await guardarOrden(numerar(reordenados, items));
    await guardarCapitulos(reordenados);
    // A la lista de capítulos de la oficina va su nombre solo, sin el título.
    saveCapituloToDB(sinTitulo(plan.nuevo));
    setNuevoCapitulo(""); setShowAddCap(false); setTituloDelNuevo(null); setTituloEscrito("");
    // Si no quedó último —entró en un título de más arriba—, se lo trae a la vista.
    const lugar = plan.orden.indexOf(plan.nuevo) + 1;
    if (lugar < plan.orden.length) setTimeout(() => document.getElementById(`capitulo-${lugar}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 80);
  }

  async function eliminarCapitulo(nombre) {
    if (items.some(i=>i.capitulo===nombre)) { alert(`Elimina primero los rubros de "${nombre}".`); return; }
    const updated = capitulosActivos.filter(c=>c.nombre!==nombre)
      .map((c,i)=>({...c, orden:i+1}));
    setCapitulosActivos(updated);
    await guardarOrden(numerar(updated, items));
    await guardarCapitulos(updated);
  }

  // El capítulo con rubros que se pidió borrar y espera su confirmación. Uno
  // por vez: el aviso sale adentro de ese capítulo, con el botón para confirmar.
  const [capPorBorrar, setCapPorBorrar] = useState(null);

  /**
   * Borrar un capítulo ENTERO, con sus rubros (Hernán, 1/12/2026: «borrar un
   * capítulo entero sin tener que borrar los rubros antes… con un botón de
   * confirmación»). Había que borrar los rubros de a uno para poder borrar el
   * capítulo.
   *
   * Solo se llama desde el botón de confirmar: borrar treinta rubros con un
   * toque equivocado no tiene vuelta. Se borran los rubros que se ven en ese
   * momento; si la base no los borra todos, el capítulo se queda con los que
   * siguen ahí y se dice.
   */
  async function borrarCapituloEntero(nombre) {
    setCapPorBorrar(null);
    const { seBorran, capitulos: quedanCaps, rubros: quedan } = sinElCapitulo(capitulosActivos, itemsRef.current, nombre);
    if (seBorran.length) {
      const { data, error } = await supabase.from("presupuesto_items").delete().in("id", seBorran).select("id");
      if (error) { alert("No se pudo borrar el capítulo: " + error.message); return; }
      const idos = new Set((data || []).map(r => r.id));
      setMoviendo(ms => ms.filter(x => !idos.has(x.id)));
      if (idos.size < seBorran.length) {
        const siguen = itemsRef.current.filter(i => !idos.has(i.id));
        itemsRef.current = siguen; setItems(siguen); await recalcTotales(siguen);
        alert(`No se pudieron borrar todos los rubros de "${nombre}": quedan ${seBorran.length - idos.size}. El capítulo no se borró.`);
        return;
      }
    }
    setCapitulosActivos(quedanCaps);
    // Los capítulos de abajo suben un lugar, y sus rubros con ellos.
    const renumerados = numerar(quedanCaps, quedan);
    await guardarOrden(renumerados);
    await guardarCapitulos(quedanCaps);
    await recalcTotales(renumerados);
    const n = seBorran.length;
    avisarAbajo(n === 0 ? `Se borró «${nombre}».` : `Se borró «${nombre}» con ${n === 1 ? "su rubro" : `sus ${n} rubros`}.`);
  }

  async function moverCapitulo(nombre, direccion) {
    const idx = capitulosActivos.findIndex(c=>c.nombre===nombre);
    if (idx<0) return;
    const newIdx = idx+direccion;
    if (newIdx<0||newIdx>=capitulosActivos.length) return;
    const updated = [...capitulosActivos];
    [updated[idx], updated[newIdx]] = [updated[newIdx], updated[idx]];
    const reordered = updated.map((c,i)=>({...c,orden:i+1}));
    setCapitulosActivos(reordered);
    // Con await: sin él, salir del presupuesto apenas se mueve un capítulo
    // deja los dos guardados a mitad de camino.
    await guardarOrden(numerar(reordered, items));
    await guardarCapitulos(reordered);
  }

  /**
   * Poner un capítulo en otro lugar de la lista: desde el resumen, con las
   * flechas o arrastrándolo. Mismo cuidado que moverCapitulo: los rubros
   * llevan su capítulo en el orden y se renumeran con él.
   */
  async function ubicarCapitulo(nombre, destino) {
    const idx = capitulosActivos.findIndex(c => c.nombre === nombre);
    if (idx < 0) return;
    const d = Math.max(0, Math.min(capitulosActivos.length - 1, destino));
    if (d === idx) return;
    const lista = [...capitulosActivos];
    const [cap] = lista.splice(idx, 1);
    lista.splice(d, 0, cap);
    const reordenados = lista.map((c, i) => ({ ...c, orden: i + 1 }));
    setCapitulosActivos(reordenados);
    await guardarOrden(numerar(reordenados, items));
    await guardarCapitulos(reordenados);
  }

  /**
   * QUITAR EL IVA METIDO EN LOS RUBROS.
   *
   * Presupuestos importados antes de que se reconociera el IVA metido en el
   * total de cada fila quedaron con el precio sin IVA y el total con IVA: no
   * multiplican, y al sumarse el IVA al final se cobra dos veces. Esto deja
   * cada total en cantidad × precio y, si el presupuesto no tenía IVA, le pone
   * la tasa que traían las filas: el total final no cambia, el IVA queda una
   * sola vez y donde va.
   */
  async function quitarIvaMetido(tasa) {
    const f = 1 + tasa / 100;
    const afectados = items.filter(i => {
      const sin = (Number(i.cantidad) || 0) * (Number(i.precio_unitario) || 0);
      return sin > 0 && Math.abs(sin * f - (Number(i.total) || 0)) <= Math.max(0.02, Math.abs(Number(i.total) || 0) * 0.005);
    });
    if (!afectados.length) return;
    const ponerIva = !(Number(presupuestoActivo.iva_pct) > 0);
    if (!window.confirm(`${afectados.length} rubros tienen el IVA del ${tasa} % metido en su total.\n\n`
      + `Se deja cada total en cantidad × precio, sin IVA${ponerIva ? `, y el presupuesto pasa a sumar IVA del ${tasa} % al final (hoy no suma IVA)` : `. El presupuesto ya suma IVA del ${presupuestoActivo.iva_pct} % al final`}.\n\n¿Corregirlo?`)) return;
    const ids = new Set(afectados.map(i => i.id));
    const nuevos = items.map(i => (ids.has(i.id) ? { ...i, total: centavos((Number(i.cantidad) || 0) * (Number(i.precio_unitario) || 0)) } : i));
    itemsRef.current = nuevos;
    setItems(nuevos);
    const res = await Promise.all(nuevos.filter(i => ids.has(i.id)).map(i => supabase.from("presupuesto_items").update({ total: i.total }).eq("id", i.id)));
    const fallo = res.find(r => r.error);
    if (fallo) { alert("No se pudieron corregir todos los rubros: " + fallo.error.message); return; }
    if (ponerIva) await supabase.from("presupuestos").update({ iva_pct: tasa }).eq("id", presupuestoActivo.id);
    await recalcTotales(nuevos, ponerIva ? { iva_pct: tasa } : {});
  }

  /** Guardar la lista de capítulos en un orden nuevo (por nombre). */
  async function reordenarCapitulos(nombres) {
    const porNombre = new Map(capitulosActivos.map(c => [c.nombre, c]));
    if (nombres.length !== capitulosActivos.length || nombres.some(n => !porNombre.has(n))) return;
    if (nombres.every((n, i) => capitulosActivos[i].nombre === n)) return;
    const reordenados = nombres.map((n, i) => ({ ...porNombre.get(n), orden: i + 1 }));
    setCapitulosActivos(reordenados);
    await guardarOrden(numerar(reordenados, items));
    await guardarCapitulos(reordenados);
  }

  // ── EXTRAS OPCIONALES ──
  //
  // LA PARTE EN EFECTIVO DE UN CAPÍTULO (Hernán, 9/12/2026: «no se escoge
  // rubro a rubro sino entre capítulos un porcentaje del capítulo, por ejemplo
  // en estructura se podrá pagar en efectivo el 30 % del valor»). Vive en la
  // lista de capítulos, como la marca de los opcionales: primero se guarda, y
  // si no se guarda no cambia nada en la pantalla. Después se rehacen los
  // totales, porque esa parte no lleva IVA.
  async function ponerEfectivo(nombre, texto) {
    const pid = presupuestoActivo?.id;
    if (!pid || !puedeEditar || bloqueado || pidCargado.current !== pid || titulosEnCurso.current) return false;
    const lista = conPorcentaje(capsRef.current, nombre, texto);
    if (lista === capsRef.current) return false;
    const error = await guardarCapitulos(lista, pid, { callado: true });
    if (error) { setAvisoTitulo({ pid, donde: `capitulo:${nombre}`, texto: "No se pudo guardar la parte en efectivo: " + error.message }); return false; }
    if (pidCargado.current !== pid) return false;
    setAvisoTitulo(null);
    setCapitulosActivos(lista);
    await recalcTotales(itemsRef.current, {}, lista);
    return true;
  }

  // PASAR UN CAPÍTULO A OPCIONAL, O INCLUIRLO EN EL PRESUPUESTO. Qué capítulo
  // es opcional lo dice la lista de capítulos del presupuesto y nada más: es
  // lo primero que se guarda, y si no se guarda no cambia nada en la pantalla.
  async function ponerOpcional(nombre, si) {
    const pid = presupuestoActivo?.id;
    if (!pid || !puedeEditar || bloqueado || pidCargado.current !== pid || titulosEnCurso.current) return false;
    const lista = conOpcional(capsRef.current, nombre, si);
    if (lista === capsRef.current) return false;
    const error = await guardarCapitulos(lista, pid, { callado: true });
    if (error) { setAvisoTitulo({ pid, donde: `capitulo:${nombre}`, texto: "No se pudo cambiar: " + error.message }); return false; }
    if (pidCargado.current !== pid) return false;
    setAvisoTitulo(null);
    const numerados = numerar(lista, itemsRef.current);
    setCapitulosActivos(lista);
    await guardarOrden(numerados);
    await recalcTotales(numerados, {}, lista);
    return true;
  }
  /** Un capítulo nuevo que nace opcional: debajo del total, al final. */
  async function agregarCapituloOpcional(nombre) {
    const pid = presupuestoActivo?.id, limpio = String(nombre || "").replace(/\s+/g, " ").trim();
    if (!pid || !limpio || !puedeEditar || bloqueado || pidCargado.current !== pid) return false;
    const caps = capsRef.current;
    if (caps.some(c => String(c.nombre).toLowerCase() === limpio.toLowerCase())) { setAvisoTitulo({ pid, donde: "opcional", texto: `Ya hay un capítulo «${limpio}».` }); return false; }
    const lista = [...caps, { nombre: limpio, orden: caps.length + 1, opcional: true }];
    const error = await guardarCapitulos(lista, pid, { callado: true });
    if (error) { setAvisoTitulo({ pid, donde: "opcional", texto: "No se pudo agregar: " + error.message }); return false; }
    if (pidCargado.current !== pid) return false;
    setAvisoTitulo(null); setNuevoOpcional("");
    setCapitulosActivos(lista);
    saveCapituloToDB(sinTitulo(limpio));
    return true;
  }

  // ── LOS TÍTULOS GENERALES ──
  //
  // Hernán, 7/12/2026: «el presupuesto tiene capítulos y unos títulos
  // generales... esos también se deben poder arreglar, esos serían los títulos
  // que pueden variarse o crear más, de ahí nacen los capítulos y
  // subcapítulos». Un título es lo que va antes de « · » en el nombre de sus
  // capítulos. Qué capítulos cambian de nombre y en qué orden queda todo lo
  // decide presupuestos/titulos.js; acá se guarda y se muestra.
  const titulosQueHay = titulosDe(capitulosActivos.map(c => c.nombre)).filter(Boolean);
  // Donde entra un capítulo nuevo si no se elige otra cosa: en el título del
  // último capítulo. Es donde entraba siempre: al final.
  const tituloPorDefecto = bloqueDe(capitulosActivos[capitulosActivos.length - 1]?.nombre);
  const tituloElegido = tituloDelNuevo === TITULO_NUEVO || tituloDelNuevo === "" || titulosQueHay.includes(tituloDelNuevo)
    ? tituloDelNuevo : tituloPorDefecto;
  const avisoDe = lugar => (avisoTitulo && avisoTitulo.pid === presupuestoActivo?.id && avisoTitulo.donde === lugar ? avisoTitulo.texto : null);
  /** Lo que no se pudo hacer, en el lugar donde se intentó. Ocupa todo el ancho, debajo. */
  const cartelDeTitulo = lugar => {
    const texto = avisoDe(lugar);
    return texto ? (
      <div role="alert" className="aviso-de-titulo"
        style={{order:9,flex:"1 1 100%",display:"flex",alignItems:"center",gap:8,background:"#fff",border:"1px solid var(--danger-border)",borderRadius:7,padding:"6px 10px",fontSize:12,fontWeight:600,color:"var(--danger)"}}>
        <span style={{flex:1}}>{texto}</span>
        <button onClick={()=>setAvisoTitulo(null)} style={{background:"none",border:"none",color:"var(--ink-soft)",fontSize:11.5,fontWeight:600,cursor:"pointer",fontFamily:"var(--font)"}}>Entendido</button>
      </div>
    ) : null;
  };
  /** Abrir el cuadro de «Agregar capítulo» ya parado en un título (o en TITULO_NUEVO). */
  function abrirAgregarCapitulo(titulo = null) {
    setTituloDelNuevo(titulo); setTituloEscrito(""); setAvisoTitulo(null);
    setShowAddCap(true); fetchCapitulosDB();
    setTimeout(() => document.getElementById("agregar-capitulo")?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
  }

  // El cronograma que salió de este presupuesto guarda de qué capítulo vino
  // cada barra, por su nombre. Si el nombre cambia acá y allá no, la barra
  // pierde su capítulo y deja de saber cuánta plata lleva. Van las barras del
  // cronograma del presupuesto y las del proyecto que se armó con él.
  async function renombrarEnElCronograma(pid, renombres) {
    const { data: suyos, error } = await supabase.from("leads").select("id").eq("crono_presupuesto_id", pid);
    const deProyectos = (suyos || []).map(l => l.id);
    const res = await Promise.all(renombres.flatMap(([viejo, nuevo]) => [
      supabase.from("cronograma_actividades").update({ presupuesto_capitulo: nuevo }).eq("presupuesto_id", pid).eq("presupuesto_capitulo", viejo),
      ...(deProyectos.length ? [supabase.from("cronograma_actividades").update({ presupuesto_capitulo: nuevo }).in("lead_id", deProyectos).eq("presupuesto_capitulo", viejo)] : []),
    ]));
    return error || res.find(r => r.error)?.error || null;
  }

  /**
   * GUARDAR UN CAMBIO DE TÍTULOS: los capítulos que cambian de nombre y el
   * orden en que quedan todos (un plan de presupuestos/titulos.js).
   *
   * El nombre del capítulo está escrito en cada rubro, así que renombrar un
   * título es un guardado por capítulo. Si alguno falla, la pantalla y la lista
   * guardada quedan con lo que DE VERDAD se guardó —unos capítulos con el
   * título nuevo y otros con el viejo— y se avisa: volver a escribir el título
   * termina el trabajo. Nunca se muestra un nombre que no se guardó.
   *
   * Parte de `capsRef` e `itemsRef`, no de lo que había al dibujar: también lo
   * llama «Deshacer», unos segundos después.
   *
   * @returns true si se guardó todo
   */
  async function aplicarTitulos(plan, pid = presupuestoActivo?.id) {
    if (!pid || !plan || plan.error || pidCargado.current !== pid || titulosEnCurso.current) return false;
    const caps = capsRef.current, nombres = caps.map(c => c.nombre), rubros = itemsRef.current;
    // El plan tiene que ser de ESTA lista. Si mientras tanto se agregó, se
    // borró o se renombró un capítulo, no se aplica encima de otra cosa.
    const suyo = new Map(plan.renombres);
    const esperados = nombres.map(n => suyo.get(n) ?? n).sort(), pedidos = [...plan.orden].sort();
    if (plan.renombres.some(([viejo]) => !nombres.includes(viejo)) || pedidos.length !== esperados.length || pedidos.some((n, i) => n !== esperados[i])) return false;
    if (!plan.renombres.length && plan.orden.every((n, i) => n === nombres[i])) return true;
    titulosEnCurso.current = true;
    try {
      const res = await Promise.all(plan.renombres.map(([viejo, nuevo]) =>
        supabase.from("presupuesto_items").update({ capitulo: nuevo }).eq("presupuesto_id", pid).eq("capitulo", viejo)));
      const hechos = plan.renombres.filter((_, k) => !res[k].error);
      const fallo = res.find(r => r.error);
      const mapa = new Map(hechos), nombre = n => mapa.get(n) ?? n;
      // La lista, con lo que se guardó. Si mientras se guardaba se movió un
      // capítulo, vale ese orden; si se abrió otro presupuesto, se termina de
      // guardar este con lo que tenía y la pantalla no se toca.
      const aLaVista = pidCargado.current === pid;
      const frescos = aLaVista ? capsRef.current : caps;
      const orden = frescos === caps ? loQueQuedo(nombres, plan, hechos) : juntarPorHoja(frescos.map(c => nombre(c.nombre)));
      const porNombre = new Map(frescos.map(c => [nombre(c.nombre), { ...c, nombre: nombre(c.nombre) }]));
      const lista = orden.filter(n => porNombre.has(n)).map((n, i) => ({ ...porNombre.get(n), orden: i + 1 }));
      // Los rubros: con el nombre nuevo de su capítulo y su número, que lo
      // llevan en el orden.
      const deAhora = aLaVista ? itemsRef.current : rubros;
      const ordenDeAntes = new Map(deAhora.map(i => [i.id, i.orden]));
      const numerados = numerar(lista, deAhora.map(i => (mapa.has(i.capitulo) ? { ...i, capitulo: mapa.get(i.capitulo) } : i)));
      if (aLaVista) {
        // Los dos juntos: capítulos con el nombre nuevo y rubros con el viejo
        // se verían, un instante, como capítulos vacíos.
        setCapitulosActivos(lista); itemsRef.current = numerados; setItems(numerados);
        // Y lo que tenía anotado el nombre de un capítulo.
        setCapDestino(d => nombre(d));
        setMoviendo(ms => ms.map(x => (mapa.has(x.capitulo) ? { ...x, capitulo: mapa.get(x.capitulo) } : x)));
      }
      const guardados = await Promise.all([
        guardarCapitulos(lista, pid),
        ...numerados.filter(i => ordenDeAntes.get(i.id) !== i.orden).map(i => supabase.from("presupuesto_items").update({ orden: i.orden }).eq("id", i.id)),
      ]);
      const sinOrden = guardados.find(r => r?.error);
      const crono = hechos.length ? await renombrarEnElCronograma(pid, hechos) : null;
      if (fallo) alert(`No se pudieron cambiar todos los capítulos: ${fallo.error.message}\n\nLos que faltan siguen como estaban. Volvé a intentarlo.`);
      else if (sinOrden) alert("No se pudo guardar el orden: " + sinOrden.error.message);
      else if (crono) alert("Los nombres se cambiaron, pero el cronograma de este presupuesto no se pudo poner al día: " + crono.message);
      return !fallo && !sinOrden;
    } finally { titulosEnCurso.current = false; }
  }

  // «Deshacer» de un cambio de títulos. Vale mientras la lista siga como la
  // dejó ese cambio: si después se tocó otra cosa, deshacer pisaría eso.
  const deshacerTitulos = (antes, plan, pid) => async () => {
    const ahora = capsRef.current.map(c => c.nombre);
    if (pidCargado.current !== pid || ahora.length !== plan.orden.length || ahora.some((n, i) => n !== plan.orden[i])) {
      avisarAbajo("Ya cambió algo más: no se puede deshacer."); return;
    }
    if (await aplicarTitulos(planInverso(antes, plan), pid)) avisarAbajo("Quedó como estaba.");
  };

  /**
   * Cambiarle el nombre a un título, ponérselo a los capítulos que no tienen
   * (los de «Otros»), o quitarlo (`nuevo` vacío: los capítulos quedan).
   * `suyos` son los capítulos que la banda tiene debajo.
   */
  async function renombrarTitulo(suyos, nuevo, lugar) {
    const pid = presupuestoActivo?.id, antes = capitulosActivos.map(c => c.nombre);
    const plan = cambiarTitulo(antes, suyos, nuevo);
    if (plan.error) { setAvisoTitulo({ pid, donde: lugar, texto: plan.error }); return false; }
    setAvisoTitulo(null);
    if (!plan.renombres.length) return true;
    if (!(await aplicarTitulos(plan, pid))) return false;
    const de = bloqueDe(suyos[0]), a = bloqueDe(plan.renombres[0][1]), n = plan.renombres.length;
    avisarAbajo(
      !a ? `Se quitó el título «${de}»: ${n === 1 ? "su capítulo sigue ahí" : `sus ${n} capítulos siguen ahí`}, sin título.`
        : !de ? `«${a}» es ahora el título de ${n === 1 ? "1 capítulo" : `${n} capítulos`}.`
        : titulosDe(antes).includes(a) ? `Los capítulos de «${de}» pasaron al título «${a}».`
        : `El título «${de}» ahora es «${a}».`,
      deshacerTitulos(antes, plan, pid));
    return true;
  }

  /** Cambiarle el nombre a un capítulo. Lo que se escribe es su nombre solo: el título se le conserva. */
  async function renombrarCapitulo(viejo, nuevo) {
    const pid = presupuestoActivo?.id;
    const plan = cambiarNombre(capitulosActivos.map(c => c.nombre), viejo, nuevo);
    if (plan.error) { setAvisoTitulo({ pid, donde: `capitulo:${viejo}`, texto: plan.error }); return false; }
    setAvisoTitulo(null);
    return plan.renombres.length ? aplicarTitulos(plan, pid) : true;
  }

  /**
   * Pasar capítulos —los marcados en el resumen— a otro título, a uno nuevo o
   * dejarlos sin título (""). Devuelve el texto de lo que no se pudo, o null.
   */
  async function pasarCapitulosATitulo(marcados, titulo) {
    const pid = presupuestoActivo?.id, antes = capitulosActivos.map(c => c.nombre);
    const plan = pasarATitulo(antes, marcados, titulo);
    if (plan.error) return plan.error;
    if (!plan.renombres.length || !(await aplicarTitulos(plan, pid))) return null;
    const n = plan.renombres.length, a = bloqueDe(plan.renombres[0][1]);
    avisarAbajo(a ? `${n === 1 ? "1 capítulo pasó" : `${n} capítulos pasaron`} al título «${a}».`
      : `${n === 1 ? "1 capítulo quedó" : `${n} capítulos quedaron`} sin título.`, deshacerTitulos(antes, plan, pid));
    return null;
  }
  // ── TRAER DE OTRO PRESUPUESTO ──
  //
  // Un presupuesto nuevo casi nunca empieza de cero: la carpintería de la obra
  // anterior, el capítulo de instalaciones de la que se parece. Se copiaba a
  // mano, rubro por rubro. Ahora se arrastran —o se traen con un botón— un
  // rubro, varios o un capítulo entero, con sus cantidades, precios y notas.
  // Es una COPIA: el otro presupuesto no se toca.
  //
  // LLEGAN CON EL PRECIO FIJADO (Hernán, 2/12/2026): el mismo precio final,
  // ese precio como base y Util% en 0. Antes traían la base y el % del otro
  // presupuesto, y poner Util% en 0 acá los devolvía a un precio viejo.
  //
  // Un capítulo que se trae entero llega con sus subcapítulos (`conSub`); los
  // rubros traídos de a uno entran sueltos al capítulo donde se sueltan.
  const filaCopiada = (r, capitulo, orden, conSub = false) => ({
    ...(conSub && subDe(r) ? { subcapitulo: subDe(r) } : {}),
    presupuesto_id: presupuestoActivo.id, capitulo, rubro_id: r.rubro_id ?? null,
    descripcion: r.descripcion, unidad: r.unidad || "", cantidad: Number(r.cantidad) || 0,
    ...alCopiarElRubro(r),
    total: centavos((Number(r.cantidad) || 0) * centavos(r.precio_unitario)),
    orden,
    ...(r.nota ? { nota: r.nota } : {}),
    ...(r.extra ? { extra: true } : {}),
  });

  /** Copia rubros al final de un capítulo de este presupuesto. */
  async function traerRubros(capitulo, rubros, caps = capitulosActivos, base = itemsRef.current, conSub = false) {
    if (!presupuestoActivo || !rubros?.length) return;
    const capOrden = caps.find(c => c.nombre === capitulo)?.orden;
    if (!capOrden) return;
    const delCap = base.filter(i => i.capitulo === capitulo);
    const desde = delCap.length ? Math.max(...delCap.map(i => (Number(i.orden) || 0) % 1000)) + 1 : 0;
    let filas = rubros.map((r, k) => filaCopiada(r, capitulo, capOrden * 1000 + desde + k, conSub));
    let { data, error } = await supabase.from("presupuesto_items").insert(filas).select();
    // Sin las columnas de nota, de extra o de subcapítulo (migraciones 033,
    // 122 y 207), entran sin eso.
    if (error && /column|schema cache/i.test(error.message)) {
      filas = filas.map(({ nota: _n, extra: _e, subcapitulo: _s, ...x }) => x);
      ({ data, error } = await supabase.from("presupuesto_items").insert(filas).select());
    }
    if (error) { alert("No se pudieron traer los rubros: " + error.message); return; }
    const ni = [...base, ...(data || [])];
    itemsRef.current = ni;
    setItems(ni);
    recalcTotales(ni);
    // Con subcapítulos, cada uno junto: los que llegan quedan al final del suyo.
    if (subcapitulosDe(caps.find(c => c.nombre === capitulo), ni.filter(i => i.capitulo === capitulo)).length) await guardarOrden(numerar(caps, ni));
    marcarRecien((data || []).map(d => d.id), "nuevo");
  }

  /**
   * Copia un capítulo entero. Si ya hay uno con ese nombre, sus rubros se
   * suman a ese; si no, el capítulo se crea después de `despuesDe` (o al final).
   */
  async function traerCapitulo(nombre, rubros, despuesDe = null) {
    if (capitulosActivos.some(c => c.nombre === nombre)) return traerRubros(nombre, rubros, capitulosActivos, itemsRef.current, true);
    const lista = [...capitulosActivos];
    const pos = despuesDe != null && lista.some(c => c.nombre === despuesDe)
      ? lista.findIndex(c => c.nombre === despuesDe) + 1 : lista.length;
    lista.splice(pos, 0, { nombre });
    const reordenados = lista.map((c, i) => ({ ...c, orden: i + 1 }));
    setCapitulosActivos(reordenados);
    const renumerados = numerar(reordenados, itemsRef.current);
    await guardarOrden(renumerados);
    await guardarCapitulos(reordenados);
    await traerRubros(nombre, rubros, reordenados, renumerados, true);
  }

  async function agregarItem(capitulo, rubro) {
    if (!presupuestoActivo) return;
    const capOrden = capitulosActivos.find(c=>c.nombre===capitulo)?.orden || 1;
    // Entra AL FINAL de su capítulo, en el orden en que se agregan (Hernán,
    // 1/12/2026: igual que los capítulos). Entraba primero, y cargar una lista
    // de a uno la dejaba al revés. Los que ya estaban no se mueven; a otro
    // lugar se lo lleva marcándolo con su casilla y tocando «acá».
    const delCap = items.filter(i=>i.capitulo===capitulo);
    const orden = capOrden * 1000 + lugarDelRubroNuevo(delCap);
    const { data, error: eIns } = await supabase.from("presupuesto_items").insert({
      presupuesto_id:presupuestoActivo.id,
      capitulo, rubro_id:rubro.id||null,
      descripcion:rubro.descripcion,
      unidad:rubro.unidad||"",
      cantidad:Number(rubro.cantidad)||1,
      precio_unitario:centavos(rubro.precio_unitario||rubro.precio_referencia),
      // El precio con que entra es su base: desde ahí se mide la utilidad.
      precio_base:centavos(rubro.precio_unitario||rubro.precio_referencia),
      utilidad_pct:0,
      total:centavos((Number(rubro.cantidad)||1)*centavos(rubro.precio_unitario||rubro.precio_referencia)),
      orden,
      // Solo si lo es: sin la migración 122 un rubro normal entra igual.
      ...(rubro.extra?{extra:true}:{}),
      // Y su subcapítulo, solo si se agregó desde uno (migración 207).
      ...(rubro.subcapitulo?{subcapitulo:rubro.subcapitulo}:{}),
    }).select().single();
    if (eIns && rubro.subcapitulo && avisoDeSubcapitulos(eIns)) { alert(avisoDeSubcapitulos(eIns)); return; }
    if (eIns && rubro.extra) {
      alert(/column|schema cache/i.test(eIns.message)
        ? "Para agregar extras falta correr en Supabase la migración 122 (extras del capítulo)."
        : "No se pudo agregar el extra: " + eIns.message);
      return;
    }
    if (data) {
      const ni = items.concat(data);
      setItems(ni); recalcTotales(ni);
      // En un capítulo con subcapítulos la fila se vuelve a guardar: el nuevo
      // queda al final de su grupo, no al final del capítulo.
      if (subsDelCapitulo(capitulo, ni).length) await guardarOrden(numerar(capitulosActivos, ni));
      // Entra al final de su capítulo, que puede no estar a la vista.
      marcarRecien([data.id], "nuevo");
    }
    setModalRubro(null); setBusquedaRubro("");
    setManualRubro({descripcion:"",unidad:"",cantidad:1,precio_unitario:0});
  }

  async function actualizarItem(id, campo, valor) {
    const updated = items.map(i => {
      if (i.id!==id) return i;
      const u={...i,[campo]:valor};
      u.total=centavos((Number(u.cantidad)||0)*(Number(u.precio_unitario)||0));
      return u;
    });
    setItems(updated);
    const item=updated.find(i=>i.id===id);
    await supabase.from("presupuesto_items").update({[campo]:valor,total:item.total}).eq("id",id);
    recalcTotales(updated);
  }

  async function actualizarItemMulti(id, campos) {
    const updated = itemsRef.current.map(i => {
      if (i.id!==id) return i;
      const u={...i,...campos};
      u.total=centavos((Number(u.cantidad)||0)*(Number(u.precio_unitario)||0));
      return u;
    });
    itemsRef.current = updated;
    setItems(updated);
    await supabase.from("presupuesto_items").update({...campos,total:updated.find(i=>i.id===id)?.total}).eq("id",id);
    recalcTotales(updated);
  }

  /**
   * Sumar las cantidades de los marcados a otro rubro. Los marcados no cambian.
   * `soloLaSuma`: la cantidad del rubro pasa a SER la suma, en vez de sumársele.
   * Se puede deshacer desde el aviso de abajo.
   */
  async function sumarCantidadesA(marcados, destinoId, numero = "", soloLaSuma = false) {
    if (!puedeEditar || bloqueado) return;
    const ahoraEstan = itemsRef.current;
    const destino = ahoraEstan.find(i => i.id === destinoId);
    if (!destino) return;
    // Con las cantidades de ahora, no con las de cuando se marcaron.
    const c = cuentaDeLaSuma(marcados.map(m => ahoraEstan.find(i => i.id === m.id)).filter(Boolean), destino);
    if (!c.cuantos) return;
    const antes = destino.cantidad, cantidad = soloLaSuma ? c.suma : c.queda;
    setMoviendo([]);
    await actualizarItemMulti(destino.id, { cantidad });
    avisarAbajo(avisoDeLaSuma({ cuantos: c.cuantos, antes, ahora: cantidad, numero }), async () => {
      await actualizarItemMulti(destino.id, { cantidad: antes });
      avisarAbajo("Quedó como estaba.");
    });
  }

  /**
   * Pasar rubros a los extras de su capítulo, o devolverlos a lo pedido.
   *
   * Un rubro que el cliente no había pedido puede estar ya cargado entre los
   * demás —se importó así, o se agregó antes de que hubiera extras—. Borrarlo
   * y volver a cargarlo como extra es perder su precio y su nota.
   * No cambia el total: los extras también suman, solo se muestran aparte.
   */
  async function ponerEnExtras(ids, extra) {
    if (!ids.length) return;
    const antes = itemsRef.current;
    const updated = antes.map(i => (ids.includes(i.id) ? { ...i, extra } : i));
    itemsRef.current = updated;
    setItems(updated);
    setMoviendo([]);
    const { error } = await supabase.from("presupuesto_items").update({ extra }).in("id", ids);
    if (error) {
      itemsRef.current = antes; setItems(antes);
      alert(/column|schema cache/i.test(error.message)
        ? "Para pasar rubros a extras falta correr en Supabase la migración 122 (extras del capítulo)."
        : "No se pudo cambiar: " + error.message);
      return;
    }
    // Pasan a la zona de extras del capítulo, o vuelven de ella: cambian de lugar.
    marcarRecien(ids, "movido", { ir: false });
  }

  /**
   * UN RUBRO ENTERO EN EFECTIVO, o de vuelta con factura (Hernán, 9/12/2026:
   * «sí se necesita marcar o bien todo el capítulo o también rubros sueltos»).
   * El rubro marcado no lleva IVA, y el porcentaje de su capítulo pasa a
   * aplicarse sobre los demás. Cambia el IVA: se rehacen los totales.
   */
  async function ponerRubroEnEfectivo(id, si) {
    // Entero o nada: un porcentaje escrito antes deja de valer.
    const conPct = itemsRef.current.find(i => i.id === id)?.efectivo_pct != null;
    await guardarEfectivoDelRubro(id, { en_efectivo: !!si, ...(conPct ? { efectivo_pct: null } : {}) });
  }

  /**
   * EL PORCENTAJE EN EFECTIVO DE UN RUBRO, escrito en su casilla (Hernán,
   * 9/12/2026: «quiero poner en porcentaje no en monto»). Con un porcentaje,
   * el rubro sale del reparto del de su capítulo y lleva el suyo sobre su
   * total; vacía, vuelve al del capítulo. El del capítulo se ve en gris, sin
   * ser del rubro: si la casilla queda vacía, no se guarda nada.
   */
  async function ponerPctEnEfectivo(item, texto) {
    const v = leerPctDelRubro(texto);
    const propio = pctPropio(item);
    if (v === propio) return;
    await guardarEfectivoDelRubro(item.id, { efectivo_pct: v, ...(esEnEfectivo(item) ? { en_efectivo: false } : {}) });
  }

  async function guardarEfectivoDelRubro(id, cambios) {
    if (!puedeEditar || bloqueado) return;
    const antes = itemsRef.current;
    const updated = antes.map(i => (i.id === id ? { ...i, ...cambios } : i));
    itemsRef.current = updated;
    setItems(updated);
    const { error } = await supabase.from("presupuesto_items").update(cambios).eq("id", id);
    if (error) {
      itemsRef.current = antes; setItems(antes);
      alert(/column|schema cache/i.test(error.message)
        ? `Para ${"efectivo_pct" in cambios ? "poner el porcentaje en efectivo de un rubro" : "marcar un rubro en efectivo"} falta correr en Supabase la migración ${"efectivo_pct" in cambios ? "215 (porcentaje en efectivo del rubro)" : "214 (rubros en efectivo)"}.`
        : "No se pudo cambiar: " + error.message);
      return;
    }
    await recalcTotales(updated);
  }

  /**
   * Marcar como NO COTIZA los rubros seleccionados. La nota que ya tuvieran
   * queda como su motivo —casi siempre es justo eso: "lo provee el cliente"—
   * y se corrige abajo, en el cuadro de los que no se cotizan.
   */
  async function marcarNoCotiza() {
    const marcados = moviendo.map(x => itemsRef.current.find(i => i.id === x.id)).filter(Boolean).filter(i => !esNoCotiza(i));
    setMoviendo([]);
    for (const i of marcados) {
      const previa = String(i.nota || "").trim();
      await actualizarItemMulti(i.id, { nota: previa ? `NO COTIZA - ${previa}` : "NO COTIZA" });
    }
    if (marcados.length) setTimeout(() => document.getElementById("no-se-cotizan")?.scrollIntoView({ behavior: "smooth", block: "center" }), 80);
  }

  /**
   * Poner los rubros marcados en una etapa, o sacarles la que tenían.
   *
   * Aprovecha la misma selección que mover de capítulo: se marcan con su casilla y se
   * etiquetan de una. Etiquetar de a uno en un presupuesto de ciento sesenta
   * renglones es lo que hace que una función así no se use nunca.
   *
   * No toca precios ni totales: una etapa es una etiqueta de COBRO, no un
   * cambio al presupuesto. El total de la obra es el mismo con etapas o sin
   * ellas, y lo único que cambia es cómo se lee.
   */
  async function ponerEnEtapa(valor) {
    const etapa = valor === null ? null : etapaNueva.trim();
    if (valor !== null && !etapa) return;
    const ids = moviendo.map(x => x.id);
    if (!ids.length) return;
    const updated = itemsRef.current.map(i => (ids.includes(i.id) ? { ...i, etapa } : i));
    itemsRef.current = updated;
    setItems(updated);
    setMoviendo([]);
    const { error } = await supabase.from("presupuesto_items").update({ etapa }).in("id", ids).select();
    if (error) {
      alert(/column|schema cache/i.test(error.message)
        ? "Falta correr la migración 096 para cobrar por etapas."
        : "No se pudo guardar la etapa: " + error.message);
      return;
    }
    if (valor !== null) setEtapaNueva(etapa);   // se queda puesta: casi siempre van varios seguidos
  }

  /**
   * Poner una etapa a un montón de rubros de una, en UNA sola escritura.
   *
   * De a uno, un presupuesto de ciento sesenta renglones son ciento sesenta
   * viajes a la base: medio minuto mirando una pantalla que no responde, y la
   * mitad de las veces alguien se va antes de que termine.
   */
  async function etapaEnLote(ids, etapa) {
    if (!ids.length) return;
    const updated = itemsRef.current.map(i => (ids.includes(i.id) ? { ...i, etapa: etapa || null } : i));
    itemsRef.current = updated;
    setItems(updated);
    const { error } = await supabase.from("presupuesto_items").update({ etapa: etapa || null }).in("id", ids);
    if (error) {
      alert(/column|schema cache/i.test(error.message)
        ? "Falta correr la migración 096 para cobrar por etapas."
        : "No se pudo guardar la etapa: " + error.message);
    }
  }

  async function aplicarUtilidadCapitulo(capNombre, pct) {
    const capItems = items.filter(i=>i.capitulo===capNombre);
    const updated = items.map(i => {
      if (i.capitulo!==capNombre) return i;
      const base = i.precio_base||i.precio_unitario;
      const nuevo = centavos(Number(base)*(1+pct/100));
      const u={...i,utilidad_pct:pct,precio_base:base,precio_unitario:nuevo};
      u.total=centavos((Number(u.cantidad)||0)*nuevo);
      return u;
    });
    setItems(updated);
    for (const i of capItems) {
      const base=i.precio_base||i.precio_unitario;
      const nuevo=centavos(Number(base)*(1+pct/100));
      await supabase.from("presupuesto_items").update({utilidad_pct:pct,precio_base:base,precio_unitario:nuevo,total:centavos((Number(i.cantidad)||0)*nuevo)}).eq("id",i.id);
    }
    recalcTotales(updated);
  }

  async function eliminarItem(id) {
    await supabase.from("presupuesto_items").delete().eq("id",id);
    const u=items.filter(i=>i.id!==id); setItems(u); recalcTotales(u);
  }

  // Unificar rubros repetidos: queda uno con la descripción, la unidad, la
  // cantidad y el precio que se aprobaron, y los demás se borran. Todo en una
  // pasada: borrar de a uno dejaba los totales a medio recalcular.
  async function unificarRubros(idConservar, idsQuitar, campos) {
    const total = centavos((Number(campos.cantidad)||0)*(Number(campos.precio_unitario)||0));
    const { error } = await supabase.from("presupuesto_items").update({...campos,total}).eq("id",idConservar);
    if (error) { alert("No se pudo unificar: "+error.message); return; }
    if (idsQuitar.length) {
      const { error: e2 } = await supabase.from("presupuesto_items").delete().in("id",idsQuitar);
      if (e2) alert("El rubro quedó unificado, pero no se pudieron borrar los repetidos: "+e2.message);
    }
    const quitar = new Set(idsQuitar);
    const nuevos = itemsRef.current.filter(i=>!quitar.has(i.id)).map(i=>i.id===idConservar?{...i,...campos,total}:i);
    itemsRef.current = nuevos; setItems(nuevos); recalcTotales(nuevos);
  }

  // Los grupos de repetidos que se decidió dejar separados viven con el
  // presupuesto. Sin la migración 031 la base no los acepta: ahí se avisa y
  // quedan guardados solo en este equipo.
  async function guardarSeparados(claves) {
    const { error } = await supabase.from("presupuestos").update({ separados: claves }).eq("id", presupuestoActivo.id);
    if (error) return error.message;
    setPresupuestoActivo(p=>({...p,separados:claves}));
    setPresupuestos(ps=>ps.map(p=>p.id===presupuestoActivo.id?{...p,separados:claves}:p));
    return null;
  }

  async function recalcTotales(itemsList, overrides={}, caps=capsRef.current) {
    if (!presupuestoActivo) return;
    // La misma cuenta que el PDF y el Excel (honorarios.js), a centavos:
    // guardar 353,265 de IVA hacía que la pantalla y el documento redondearan
    // distinto.
    const conCambios={...presupuestoActivo,...overrides};
    // Los capítulos opcionales van debajo del total: no entran en él.
    // Y la parte en efectivo de cada capítulo no lleva IVA (efectivoYFactura.js),
    // salvo que esté apagada en este presupuesto: ahí todo va con factura.
    const cuenta=segunElEfectivo(conCambios,itemsList,caps);
    const suman=losQueSuman(cuenta.items,cuenta.capitulos);
    const t=totalesPresupuesto(suman.reduce((s,i)=>s+(Number(i.total)||0),0),{...conCambios,iva_pct:conCambios.iva_pct??12},true,parteEnEfectivo(suman,cuenta.capitulos).efectivo);
    const subtotal=t.subtotal, honorarios_monto=t.honorarios_monto, iva_monto=t.iva, total=t.total;
    // Lo que va en efectivo, para la lista de presupuestos (migración 215). Si
    // la columna todavía no está, no se manda: los totales se guardan igual.
    const efectivo=("efectivo_monto" in presupuestoActivo)?{efectivo_monto:t.efectivo}:{};
    const upd={...conCambios,subtotal,honorarios_monto,iva_monto,total,...efectivo};
    setPresupuestoActivo(upd);
    setPresupuestos(ps=>ps.map(p=>(p.id===upd.id?{...p,subtotal,honorarios_monto,iva_monto,total,...efectivo}:p)));
    await supabase.from("presupuestos").update({subtotal,honorarios_monto,iva_monto,total,...efectivo}).eq("id",presupuestoActivo.id);
  }

  async function leerCotizacion(e) {
    const file=e.target.files[0]; if(!file) return;
    setUploadingCotizacion(true); setPasoCotizacion(""); setCotizacionResult(null);
    // La proforma se guarda tal como llegó, aunque después se aplique o no.
    if (presupuestoActivo) guardarOriginal(presupuestoActivo.id, file, "cotizacion", currentUser).then(g => { if (g.archivo) setArchivosVersion(v => v + 1); });
    // Los totales escritos en la cotización vienen aparte: son la prueba de que
    // se leyeron todos los rubros, y se muestran antes de aplicarla.
    // Muchas proformas traen dos precios por rubro (P.V.P. y con descuento) o
    // un descuento general al final: NOVA trae los dos y quien importa elige.
    const prompt = 'Extrae todos los rubros. Responde UNICAMENTE con JSON valido, sin texto adicional, sin markdown: {"proveedor":"nombre o vacio","rubros":[{"descripcion":"texto","unidad":"m2 o u o glb etc","cantidad":1,"precio_unitario":0.00,"precio_pvp":null,"precio_descuento":null,"hoja":null,"seccion":null}],"subtotal":null,"iva":null,"total":null,"descuento_pct":null,"descuento_monto":null}. Si cada rubro trae DOS precios unitarios (por ejemplo P.V.P. o precio de lista, y precio con descuento o precio neto), pon ambos en precio_pvp y precio_descuento, y en precio_unitario el con descuento; si hay un solo precio, deja precio_pvp y precio_descuento en null. Si al final hay un descuento general, pon su porcentaje en descuento_pct y su monto en descuento_monto. En subtotal, iva y total pon los valores TAL COMO ESTAN ESCRITOS en el documento (subtotal sin IVA, el IVA, y el total a pagar), o null si no aparecen. No los calcules.';
    // Si el presupuesto ya tiene rubros, NOVA dice además a cuál corresponde
    // cada renglón de la cotización: así el precio puede ir a su rubro en vez
    // de a un capítulo aparte.
    const base = presupuestoActivo ? rubrosDeLaBase({ capitulos: capitulosActivos, items: itemsRef.current }) : [];
    // Y de qué hoja y de qué sección es cada rubro, para que entre con sus
    // capítulos y subcapítulos (Hernán, 2/12/2026): cotizacionDividida.js.
    // Y bajo qué título está cada renglón en el papel: los que no estén en el presupuesto
    // entran en ese capítulo, no todos mezclados en uno (sueltosEnSuCapitulo.js).
    const pedido = prompt + PEDIDO_DE_CANTIDAD + PEDIDO_DE_CAPITULO + NO_SON_RUBROS + PEDIDO_DE_TITULOS + pedidoDeEmparejar(base);
    try {
      // EL PAPEL VA ENTERO, Y SE LEE HASTA EL FINAL (Hernán, 2/12/2026, con una
      // cotización de noventa rubros en tres hojas). El Excel se cortaba a
      // 15.000 letras sin avisar y la respuesta de NOVA, si no entraba en su
      // techo, llegaba como un JSON a medio escribir que no se podía leer. La
      // lectura por partes está en presupuestos/leerCotizacionEntera.js.
      let papel;
      if (file.type.startsWith("image/")||file.type==="application/pdf") {
        const base64=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result.split(",")[1]);r.onerror=rej;r.readAsDataURL(file);});
        papel=file.type==="application/pdf"
          ? {type:"document",source:{type:"base64",media_type:"application/pdf",data:base64}}
          : {type:"image",source:{type:"base64",media_type:file.type,data:base64}};
      } else {
        let texto;
        if (file.name.match(/\.(xlsx|xls|csv)$/i)) {
          const XLSX = await import("xlsx");
          texto="Excel (cada hoja con su nombre):\n\n"+libroComoTexto(XLSX, XLSX.read(await file.arrayBuffer(), {type:"array"}));
        } else {
          texto="Archivo:\n\n"+await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsText(file);});
        }
        const noEntra=noEntraElTexto(texto);
        if (noEntra) { setCotizacionResult({error:noEntra}); setUploadingCotizacion(false); e.target.value=""; return; }
        papel={type:"text",text:texto};
      }
      const r=await leerEnPartes({
        modelo:CONTRATO, maxTokens:8000, onPaso:setPasoCotizacion,
        contenidoPara:sigue=>[papel,{type:"text",text:pedido+sigue}],
        // Los rubros de la BASE que ya emparejó no se repiten en lo que falta.
        usados:rs=>({de:"de la BASE",numeros:rs.map(x=>x.base).filter(x=>x!=null)}),
      });
      if (r.error) setCotizacionResult({error:r.error});
      else {
        const rubros=emparejar((r.leido.rubros||[]).filter(x=>x&&String(x.descripcion??"").trim()), base);
        if (!rubros.length) setCotizacionResult({error:"NOVA no encontró rubros en ese archivo. Probá con una imagen más clara o con el PDF original."});
        else setCotizacionResult({...r.leido,rubros,...(r.incompleta?{aviso:avisoDeIncompleta(rubros.length)}:{})});
      }
    } catch(err) { setCotizacionResult({error:"No se pudo leer la cotización: "+(err?.message||err)}); }
    setUploadingCotizacion(false); e.target.value="";
  }

  /**
   * Aplicar la cotización revisada. Dos caminos, que se eligen en el panel:
   *  - `llenado` vacío: todos los rubros a un capítulo, como siempre.
   *  - `llenado`: cada precio a su rubro del presupuesto (`cambios`), y solo
   *    los `sueltos` que se pidió agregar van al capítulo.
   */
  //  - `division`: la cotización entra con sus capítulos y subcapítulos; cada
  //    hoja va al capítulo que se eligió en el panel (`division.destinos`).
  async function aplicarCotizacion(rubros, capNombre, utilidad, guardarBD, proveedor, clienteNombre, fecha, llenado, division) {
    const rubrosValidos=rubros.filter(r=>r.descripcion&&r.descripcion.trim());
    const alCapitulo = llenado ? llenado.sueltos : rubrosValidos;
    let lista = itemsRef.current;
    if (llenado?.cambios.length) {
      const resp = await Promise.all(llenado.cambios.map(c => supabase.from("presupuesto_items").update({
        precio_unitario: c.precio_unitario, total: c.total,
        ...(c.ponerCantidad ? { cantidad: c.cantidad } : {}), ...(c.ponerUnidad ? { unidad: c.unidad } : {}),
      }).eq("id", c.id)));
      const fallo = resp.find(r => r.error);
      if (fallo) { setCotizacionResult(p => ({ ...p, error: "No se pudo escribir en el presupuesto: " + fallo.error.message })); fetchItems(presupuestoActivo.id); return; }
      const porId = new Map(llenado.cambios.map(c => [c.id, c]));
      lista = itemsRef.current.map(i => {
        const c = porId.get(i.id);
        return c ? { ...i, precio_unitario: c.precio_unitario, total: c.total, cantidad: c.cantidad, unidad: c.unidad } : i;
      });
    }
    if (alCapitulo.length && division && !llenado) {
      // CON SUS CAPÍTULOS Y SUBCAPÍTULOS (Hernán, 2/12/2026). Qué va a dónde
      // lo decide planDeEntrada; acá se escribe. Primero los rubros: si la
      // base no los recibe, no queda ningún capítulo ni subcapítulo a medias.
      const plan = planDeEntrada({ rubros: alCapitulo, destinos: division.destinos, capitulos: capitulosActivos, items: lista });
      const { data, error } = await supabase.from("presupuesto_items").insert(plan.filas.map(({ rubro: r, capitulo, subcapitulo, orden }) => ({
        presupuesto_id: presupuestoActivo.id, capitulo,
        ...(subcapitulo ? { subcapitulo } : {}),
        descripcion: r.descripcion, unidad: r.unidad || "", cantidad: cantidadCotizada(r.cantidad),
        precio_unitario: centavos(r.precio_unitario_final || r.precio_unitario),
        total: centavos(cantidadCotizada(r.cantidad) * centavos(r.precio_unitario_final || r.precio_unitario)),
        orden,
      }))).select();
      if (error) {
        // Si lo que falta es la columna, la lectura no se pierde: queda en
        // pantalla y puede entrar «Todo junto», como hasta hoy.
        const falta = avisoDeSubcapitulos(error);
        setCotizacionResult(p => (falta
          ? { ...p, noEntro: falta + " Mientras tanto, la cotización puede entrar «Todo junto»." }
          : { ...p, error: "No se pudo escribir en el presupuesto: " + error.message }));
        return;
      }
      setCapitulosActivos(plan.capitulos);
      await guardarCapitulos(plan.capitulos);
      // Cada subcapítulo junto: lo que entró a uno que ya estaba queda al
      // final de ese, y solo se vuelve a guardar el orden de lo que se corrió.
      const conNuevos = [...lista, ...(data || [])];
      const enFila = numerar(plan.capitulos, conNuevos);
      const conOtroLugar = enFila.filter((x, k) => x.orden !== conNuevos[k].orden);
      if (conOtroLugar.length) await Promise.all(conOtroLugar.map(x => supabase.from("presupuesto_items").update({ orden: x.orden }).eq("id", x.id)));
      lista = enFila;
    } else if (alCapitulo.length && llenado) {
      // LO QUE NO ESTABA EN EL PRESUPUESTO ENTRA EN SU CAPÍTULO, como viene en el papel
      // (Hernán, 7/12/2026: «los ingresa como un capítulo de rubros mezclados»). Al que ya
      // existe con ese nombre, al final de sus rubros; si no, a uno nuevo, que entra al
      // final. Primero los rubros: si la base no los recibe, no queda ningún capítulo vacío.
      const sueltos = planDeSueltos({ sueltos: alCapitulo, capitulos: capitulosActivos, items: lista, resto: capNombre });
      const { data, error } = await supabase.from("presupuesto_items").insert(sueltos.filas.map(({ rubro: r, capitulo, orden }) => ({
        presupuesto_id: presupuestoActivo.id, capitulo,
        descripcion: r.descripcion, unidad: r.unidad || "", cantidad: cantidadCotizada(r.cantidad),
        precio_unitario: centavos(r.precio_unitario_final || r.precio_unitario),
        total: centavos(cantidadCotizada(r.cantidad) * centavos(r.precio_unitario_final || r.precio_unitario)),
        orden,
      }))).select();
      if (error) {
        itemsRef.current = lista; setItems(lista); recalcTotales(lista);
        setCotizacionResult(p => ({ ...p, error: "Los precios entraron a sus rubros, pero los renglones que no estaban no se pudieron agregar: " + error.message }));
        return;
      }
      if (sueltos.nuevos.length) { setCapitulosActivos(sueltos.capitulos); await guardarCapitulos(sueltos.capitulos); }
      if (data) lista = [...lista, ...data];
    } else if (alCapitulo.length) {
      const capN = capNombre||"COTIZACIÓN PROVEEDOR";
      // Al capítulo que ya existe, a continuación de sus rubros; si es
      // nuevo, después del último. Antes el orden salía de contar los
      // capítulos y un capítulo nuevo podía caer en el rango de otro.
      const existente = capitulosActivos.find(c=>c.nombre===capN);
      const capOrden = existente ? existente.orden : Math.max(0,...capitulosActivos.map(c=>c.orden))+1;
      const yaEnCap = lista.filter(i=>i.capitulo===capN).length;
      if (!existente) {
        const conNuevo=[...capitulosActivos,{nombre:capN,orden:capOrden}];
        setCapitulosActivos(conNuevo);
        guardarCapitulos(conNuevo);
      }
      const {data}=await supabase.from("presupuesto_items").insert(alCapitulo.map((r,idx)=>({
        presupuesto_id:presupuestoActivo.id,
        capitulo:capN,
        descripcion:r.descripcion,
        unidad:r.unidad||"",
        // La cantidad que dice el papel: sin cantidad es un global (1); un 0 escrito es 0.
        cantidad:cantidadCotizada(r.cantidad),
        precio_unitario:centavos(r.precio_unitario_final||r.precio_unitario),
        total:centavos(cantidadCotizada(r.cantidad)*centavos(r.precio_unitario_final||r.precio_unitario)),
        orden:capOrden*1000+yaEnCap+idx
      }))).select();
      if (data) lista=[...lista,...data];
    }
    itemsRef.current = lista; setItems(lista); recalcTotales(lista);
    // A la base solo si se marcó: hay cotizaciones de prueba, o de un
    // proveedor que no se quiere tener de referencia. Lo que cotiza un
    // proveedor es costo para HCA: la utilidad se suma en el presupuesto.
    if (guardarBD) {
      alimentarBase(rubrosValidos, { tipo: "proveedor", proveedor, cliente: clienteNombre, proyecto: presupuestoActivo?.nombre || proveedor, fecha, fuente: "cotizacion", utilidad: { estado: "costo" } })
        .then(r => { if (r.rubrosNuevos || r.capitulosNuevos) fetchCapitulosDB(); });
    }
    setCotizacionResult(null);
  }

  async function importarCotizacion() {
    if (!cotizacionResult?.rubros||!presupuestoActivo) return;
    const capNombre = "COTIZACIÓN PROVEEDOR";
    if (!capitulosActivos.find(c=>c.nombre===capNombre)) {
      // Guardada, no solo en pantalla: si no, al volver a abrir el capítulo
      // importado reaparece al final, donde nadie lo puso.
      const conNuevo=[...capitulosActivos,{nombre:capNombre,orden:capitulosActivos.length+1}];
      setCapitulosActivos(conNuevo);
      await guardarCapitulos(conNuevo);
    }
    const newItems=[];
    // Filter out empty rubros
    const rubrosValidos = cotizacionResult.rubros.filter(r=>r.descripcion&&r.descripcion.trim()&&(r.precio_unitario||r.cantidad));
    for (const r of rubrosValidos) {
      const capOrden = capitulosActivos.length + 1;
      const {data}=await supabase.from("presupuesto_items").insert({
        presupuesto_id:presupuestoActivo.id, capitulo:capNombre,
        descripcion:r.descripcion, unidad:r.unidad||"",
        cantidad:r.cantidad||1, precio_unitario:centavos(r.precio_unitario),
        total:centavos((r.cantidad||1)*centavos(r.precio_unitario)),
        orden:capOrden*1000+newItems.length
      }).select().single();
      if (data) newItems.push(data);
    }
    const all=[...items,...newItems]; setItems(all); setCotizacionResult(null); recalcTotales(all);
  }

  async function leerParaBD(e) {
    const file=e.target.files[0]; if(!file) return;
    setUploadingBD(true); setBdResult(null); setBdLectura(null);
    const prompt='Extrae rubros del presupuesto. SOLO JSON compacto sin espacios extra: {"proveedor":"","cliente":"","capitulos":["cap1"],"rubros":[{"c":"capitulo","d":"descripcion breve max 60 chars","u":"unidad","q":1,"p":0.00}]}. "proveedor" es la empresa que hizo el documento y "cliente" a quién va dirigido; si no aparecen, vacíos. Abrevia descripciones largas. Incluye TODOS los rubros.';
    try {
      let msgContent;
      const isImage = file.type.startsWith("image/");
      const isPDF = file.type==="application/pdf";
      const isExcel = file.name.match(/\.(xlsx|xls|csv)$/i);

      if (isImage) {
        const base64=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result.split(",")[1]);r.onerror=rej;r.readAsDataURL(file);});
        msgContent=[{type:"image",source:{type:"base64",media_type:file.type,data:base64}},{type:"text",text:prompt}];
      } else if (isPDF) {
        const base64=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result.split(",")[1]);r.onerror=rej;r.readAsDataURL(file);});
        msgContent=[{type:"document",source:{type:"base64",media_type:"application/pdf",data:base64}},{type:"text",text:prompt}];
      } else if (isExcel) {
        // La misma lectura que al importar una obra: formato aprendido o NOVA
        // reconoce las columnas, y las filas se recorren sin IA.
        const lectura = await reconocerExcel(file);
        // VARIAS HOJAS SE LEEN DE A UNA Y SE SUMAN. Un presupuesto repartido
        // en bloques —casa, wellness, servicios— entraba con una sola hoja:
        // el total parecía bien y le faltaban dos tercios.
        const r = (lectura.hojas || []).length > 1
          ? interpretarVariasHojas(lectura.hojas)
          : interpretarPresupuesto(lectura.filas, lectura.mapa);
        if (r.rubros.length >= 3) {
          setBdResult({ capitulos: [...new Set(r.rubros.map(x => x.capitulo))], rubros: r.rubros, cargos: r.cargos, corregido: r.corregido });
          setBdRubros(r.rubros.map(x => ({ fila: x.fila, capitulo: x.capitulo, descripcion: x.descripcion, unidad: x.unidad, cantidad: x.cantidad, precio_unitario: x.precio_unitario })));
          setBdLectura({ filas: lectura.filas, mapa: r.mapa, archivo: file.name, origen: lectura.origen });
          setBdSugerencia({ emisor: lectura.datos.emisor || "", cliente: lectura.datos.cliente || "" });
          setBdPreguntas({ ...RESPUESTAS_VACIAS, cliente: lectura.datos.cliente || "" });
          setBdMeta({ proveedor: lectura.datos.nombre || file.name.replace(/\.(xlsx|xls|csv)$/i, ""), cliente: "", fecha: new Date().getFullYear().toString() });
          setUploadingBD(false); e.target.value = ""; return;
        }
        // Si no salieron rubros, NOVA lee el Excel entero.
        const XLSX = await import("xlsx");
        const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
        const csv = workbook.SheetNames.map(h => XLSX.utils.sheet_to_csv(workbook.Sheets[h])).join("\n");
        msgContent=[{type:"text",text:`Excel:\n\n${csv.slice(0,12000)}\n\n${prompt}`}];
      } else {
        const text=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsText(file);});
        msgContent=[{type:"text",text:`Contenido:\n\n${text.slice(0,10000)}\n\n${prompt}`}];
      }

      const res=await fetch("/api/nova",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({model:CONTRATO,max_tokens:16000,messages:[{role:"user",content:msgContent}]})});
      const data=await res.json();
      let rawText = (textoDeNova(data)||"").trim();
      let parsed = null;
      try { parsed=JSON.parse(rawText.replace(/```json|```/g,"").trim()); } catch {
        const m=rawText.match(/\{[\s\S]*\}/);
        if(m) try{parsed=JSON.parse(m[0]);}catch{}
      }
      if(!parsed) {
        // Try to recover truncated JSON
        try {
          let partial = rawText.replace(/```json|```/g,"").trim();
          const start = partial.indexOf("{");
          if (start >= 0) {
            partial = partial.slice(start);
            let opens=0, openSq=0;
            for(const c of partial){if(c==="{")opens++;if(c==="}")opens--;if(c==="[")openSq++;if(c==="]")openSq--;}
            for(let i=0;i<openSq;i++) partial+="]";
            for(let i=0;i<opens;i++) partial+="}";
            parsed=JSON.parse(partial);
          }
        } catch {}
      }
      // Normalize compact format {c,d,u,q,p} to full format
      if(parsed?.rubros) {
        parsed.rubros = parsed.rubros.map(r=>({
          capitulo: r.capitulo||r.c||"",
          descripcion: r.descripcion||r.d||"",
          unidad: r.unidad||r.u||"",
          cantidad: r.cantidad||r.q||1,
          precio_unitario: r.precio_unitario||r.p||0
        })).filter(r=>r.descripcion);
      }
      if(!parsed||!parsed.rubros?.length) { setBdResult({error:"NOVA no pudo extraer rubros. El presupuesto puede ser muy grande — intenta subir por capítulos. Respuesta: "+rawText.slice(0,200)}); setUploadingBD(false); e.target.value=""; return; }
      setBdResult(parsed);
      setBdRubros((parsed.rubros||[]).map((r, i) => ({ ...r, fila: i })));
      setBdSugerencia({ emisor: parsed.proveedor || "", cliente: parsed.cliente || "" });
      setBdPreguntas({ ...RESPUESTAS_VACIAS, cliente: parsed.cliente || "" });
      setBdMeta({ proveedor:file.name.replace(/\.[^.]+$/, ""), cliente:"", fecha:new Date().getFullYear().toString() });
    } catch(err) { setBdResult({error:"Error: "+err.message}); }
    setUploadingBD(false); e.target.value="";
  }

  /**
   * Guardar el Excel también como presupuesto de referencia.
   *
   * Alimentar la base se queda con los precios y tira el resto: el armado —qué
   * rubros, en qué capítulos, con qué cantidades— es medio día de trabajo de
   * alguien y se perdía en cada carga. Guardado como referencia, el próximo
   * presupuesto parecido arranca duplicándolo en vez de desde una hoja vacía.
   *
   * Nace archivado y sin proyecto: es material de consulta, no un presupuesto
   * vivo que alguien tenga que seguir. Se duplica desde la lista de Pasados.
   *
   * Y se guarda en el formato de FOREMAN, no como una lista de filas sueltas:
   * el orden de cada ítem lleva codificado su capítulo —`capOrden * 1000 +
   * posición`, que es de donde la app reconstruye los capítulos al abrirlo— y
   * los totales quedan calculados. Guardado de cualquier otra forma se abre
   * con todos los rubros en un solo capítulo y sin monto, y entonces no sirve
   * de punto de partida de nada.
   */
  async function guardarComoReferencia() {
    const nombre = (bdMeta.proveedor || "").trim() || `Referencia ${bdMeta.fecha || new Date().getFullYear()}`;

    // Los capítulos en el orden en que vienen del Excel: ese orden es una
    // decisión de quien lo armó y es parte de lo que se quiere conservar.
    const capitulos = [];
    bdRubros.forEach(r => {
      const c = r.capitulo || "SIN CAPÍTULO";
      if (!capitulos.includes(c)) capitulos.push(c);
    });

    const filas = [];
    capitulos.forEach((cap, ci) => {
      bdRubros.filter(r => (r.capitulo || "SIN CAPÍTULO") === cap).forEach((r, i) => {
        const cantidad = Number(r.cantidad) || 0;
        const precio = Number(r.precio_unitario) || 0;
        filas.push({
          capitulo: cap,
          descripcion: r.descripcion,
          unidad: unidadParaBase(r, bdPreguntas) || r.unidad || "",
          cantidad, precio_unitario: precio,
          total: Math.round(cantidad * precio * 100) / 100,
          orden: (ci + 1) * 1000 + i + 1,
        });
      });
    });

    const costoDirecto = filas.reduce((t, f) => t + f.total, 0);
    const t = totalesPresupuesto(costoDirecto, { honorarios_pct: 0, iva_pct: 0 });

    const { data: pre, error } = await supabase.from("presupuestos").insert({
      nombre: `${nombre} · referencia`,
      cliente_nombre: bdPreguntas.cliente || bdPreguntas.proveedor || null,
      notas: `Cargado desde Excel el ${new Date().toLocaleDateString("es-EC")} para alimentar la base. Guardado como punto de partida.`,
      created_by: currentUser.id,
      archivado_at: new Date().toISOString(),
      estado: "borrador",
      honorarios_pct: 0, iva_pct: 0,
      subtotal: t.subtotal, honorarios_monto: t.honorarios_monto, iva_monto: t.iva, total: t.total,
    }).select().single();
    if (error || !pre) return error?.message || "No se pudo guardar la referencia";

    if (filas.length) {
      await supabase.from("presupuesto_items")
        .insert(filas.map(f => ({ ...f, presupuesto_id: pre.id })));
    }

    // Los capítulos nuevos entran al catálogo: si no, al duplicar la
    // referencia aparecen como capítulos desconocidos.
    const faltantes = capitulos.filter(c => c !== "SIN CAPÍTULO" && !capitulosDB.includes(c));
    for (const [i, nombreCap] of faltantes.entries()) {
      await supabase.from("capitulos").insert({ nombre: nombreCap, orden: capitulosDB.length + i + 1 });
    }
    return null;
  }

  /**
   * Las columnas del Excel con un ejemplo de lo que traen.
   *
   * Sin el ejemplo, elegir "columna C" es adivinar. Se muestra el primer valor
   * con texto que aparezca debajo del encabezado, que es lo que deja
   * reconocerla de un vistazo.
   */
  function columnasDelExcel(lectura) {
    const filas = lectura?.filas || [];
    const desde = (lectura?.mapa?.fila_encabezado ?? 0) + 1;
    const cuantas = Math.max(0, ...filas.slice(0, 40).map(f => (f || []).length));
    const letra = i => String.fromCharCode(65 + (i % 26));
    return Array.from({ length: cuantas }, (_, i) => {
      const muestra = filas.slice(desde, desde + 60)
        .map(f => String((f || [])[i] ?? "").trim())
        .filter(Boolean).slice(0, 2).join(" · ");
      return { i, letra: letra(i), ejemplo: muestra ? muestra.slice(0, 48) : "(vacía)" };
    }).filter(c => c.ejemplo !== "(vacía)");
  }

  /** Volver a leer el mismo Excel diciendo de qué columna sale el capítulo. */
  function releerConCapitulo(indice) {
    if (!bdLectura?.filas) return;
    const col = indice === "" ? null : Number(indice);
    // Se fuerza a mano: el saneo automático es el que la descartó, y acá el
    // que sabe es quien está mirando su propio Excel.
    const mapa = { ...bdLectura.mapa, col_capitulo: col };
    const r = interpretarPresupuesto(bdLectura.filas, mapa, { respetarMapa: true });
    if (!r.rubros.length) return;
    setBdResult(b => ({ ...(b || {}), capitulos: [...new Set(r.rubros.map(x => x.capitulo))], rubros: r.rubros, cargos: r.cargos }));
    setBdRubros(r.rubros.map(x => ({ fila: x.fila, capitulo: x.capitulo, descripcion: x.descripcion, unidad: x.unidad, cantidad: x.cantidad, precio_unitario: x.precio_unitario })));
    setBdLectura(l => ({ ...l, mapa: { ...r.mapa, col_capitulo: col } }));
  }

  async function guardarEnBD() {
    if (!bdRubros.length || faltanRespuestas(bdPreguntas, bdRubros).length) return;
    setGuardandoBD(true);
    const res = await alimentarBase(
      bdRubros.map(r => ({ descripcion: r.descripcion, unidad: unidadParaBase(r, bdPreguntas), precio_unitario: r.precio_unitario, capitulo: r.capitulo, cantidad: r.cantidad })),
      { tipo: bdPreguntas.tipo, cliente: bdPreguntas.cliente, proveedor: bdPreguntas.proveedor, proyecto: bdMeta.proveedor, fecha: bdMeta.fecha, fuente: "alimentar", utilidad: bdPreguntas.utilidad }
    );
    // Se guardó bien: el formato del Excel queda aprendido.
    if (bdLectura && !res.error) await recordarFormato({ filas: bdLectura.filas, mapa: bdLectura.mapa, archivo: bdLectura.archivo, usuarioId: currentUser?.id });
    let comoReferencia = null;
    if (guardarReferencia && !res.error) comoReferencia = await guardarComoReferencia();

    fetchCapitulosDB(); fetchClientes(); fetchProveedores(); fetchPresupuestos();
    setGuardandoBD(false);
    alert(res.error ? "⚠️ " + res.error
      : "✅ " + (resumenAlimentacion(res) || "No había nada nuevo que guardar.")
        + (guardarReferencia ? (comoReferencia ? `\n⚠️ No se pudo guardar la referencia: ${comoReferencia}` : "\n📄 También quedó guardado como presupuesto de referencia, en Pasados.") : ""));
    setBdResult(null); setBdLectura(null);
  }

  const fmt=n=>(Number(n)||0).toLocaleString("es-EC",{minimumFractionDigits:2,maximumFractionDigits:2});
  // El costo directo de lo que está en pantalla: la suma de los rubros, no el
  // subtotal guardado, que puede haber quedado atrás si algo cambió sin
  // recalcular.
  const costoDirecto=itemsQueSuman.reduce((s,i)=>s+(Number(i.total)||0),0);
  // Cada capítulo se dibuja con esta función, que se arma más abajo: los que suman en su lugar de
  // siempre, y los opcionales debajo del total.
  let dibujarCapitulo = null;

  // EL IVA, AL FINAL O EN CADA RUBRO (Hernán, 7/12/2026: «una columna al
  // lado, tener la opción de agregar en los rubros o al final»). Es cómo se
  // presenta: el total del presupuesto no cambia. La elección queda con el
  // presupuesto, junto a lo demás que decide cómo sale el documento, así que
  // el PDF y el Excel salen igual que la pantalla.
  //
  // CON UNA PARTE EN EFECTIVO, EL IVA TAMBIÉN PUEDE IR EN CADA RUBRO (Hernán,
  // 9/12/2026: «¿se perdió la opción de poner IVA en cada rubro y no
  // totalizarlo al final?»). Cada rubro dice cuánto de él va en efectivo —lo
  // que le toca del porcentaje de su capítulo, o lo que se le escribió— y su
  // IVA es el de lo que le queda con factura (ivaPorRubro.js).
  //
  // PRENDIDA O APAGADA (Hernán, 9/12/2026: «quiero poder prender y apagar esta
  // opción del efectivo y factura con IVA, no es una práctica común como para
  // verla siempre»). Se elige arriba, al lado del IVA. Apagada, no se ven sus
  // casillas ni sus botones y todo va con factura; lo que ya se había puesto
  // queda guardado y vuelve al prenderla (efectivoYFactura.js).
  const conEfectivo = !!presupuestoActivo && usaEfectivo(presupuestoActivo, items, capitulosActivos);
  const cuentaEf = presupuestoActivo ? segunElEfectivo(presupuestoActivo, items, capitulosActivos) : { items, capitulos: capitulosActivos };
  const guardadoSinUsar = !conEfectivo && tieneAlgoEnEfectivo(items, capitulosActivos);
  const pago = parteEnEfectivo(losQueSuman(cuentaEf.items, cuentaEf.capitulos), cuentaEf.capitulos);
  const totPago = presupuestoActivo && pago.hay
    ? totalesPresupuesto(pago.subtotal, { ...presupuestoActivo, iva_pct: presupuestoActivo.iva_pct ?? 12 }, true, pago.efectivo) : null;
  // LOS EXTRAS OPCIONALES TAMBIÉN (Hernán, 9/12/2026: «también tienen la
  // condición de pago con IVA y en efectivo, son parte del análisis de
  // pagos»): su parte en efectivo se cuenta aparte, y no suma en el total.
  const pagoO = pagoDeOpcionales(cuentaEf.items, cuentaEf.capitulos);
  const pagoDelCapitulo = nombre => pago.capitulos.find(c => c.nombre === nombre) || pagoO.capitulos.find(c => c.nombre === nombre) || null;
  const ivaRubros = presupuestoActivo && ivaEnRubros(presupuestoActivo)
    ? ivaPorRubro(itemsQueSuman, { ...presupuestoActivo, iva_pct: presupuestoActivo.iva_pct ?? 12 }, pago.hay ? pago : null) : null;
  // Los opcionales llevan su IVA por rubro aparte: no entran en el cuadre del total.
  const ivaOpcionales = ivaRubros && conOpcionales
    ? ivaPorRubro(losOpcionales(items, capitulosActivos), { ...presupuestoActivo, iva_pct: presupuestoActivo.iva_pct ?? 12 }, pagoO.hay ? pagoO : null) : null;
  const ivaDelGrupo = opcional => (opcional ? ivaOpcionales : ivaRubros);
  async function elegirDondeVaElIva(enRubros) {
    if (!presupuestoActivo || enRubros === !!ivaRubros) return;
    const id = presupuestoActivo.id, antes = presupuestoActivo.exportacion || null;
    const e = { ...(antes || {}) };
    if (enRubros) e.ivaEnRubros = true; else delete e.ivaEnRubros;
    const poner = x => {
      setPresupuestoActivo(p => (p && p.id === id ? { ...p, exportacion: x } : p));
      setPresupuestos(ps => ps.map(p => (p.id === id ? { ...p, exportacion: x } : p)));
    };
    setAvisoIva(""); poner(e);
    const err = await guardarEleccion(id, e);
    if (err) { poner(antes); setAvisoIva("No se pudo guardar: " + err); }
  }
  // El mismo par de botones va en dos lugares. Arriba, junto al total, que es donde
  // se busca: al pie de un presupuesto largo no se encontraba (Hernán, 7/12/2026:
  // «no veo el IVA»). Y al pie, al lado del %, donde estuvo siempre.
  const selectorDeIva = lugar => (
    <div className="donde-va-el-iva" data-lugar={lugar} role="group" aria-label="Dónde se muestra el IVA"
      style={{display:"inline-flex",gap:3,background:"var(--neutral-soft)",borderRadius:7,padding:3,marginLeft:lugar==="pie"?8:0}}>
      {[[false,"al final"],[true,"en cada rubro"]].map(([v,l])=>(
        <button key={l} aria-pressed={!!ivaRubros===v} onClick={()=>elegirDondeVaElIva(v)}
          style={{padding:"3px 10px",borderRadius:5,border:"none",cursor:"pointer",fontFamily:"var(--font)",fontSize:11.5,fontWeight:600,
            background:!!ivaRubros===v?"#fff":"transparent",color:!!ivaRubros===v?"var(--ink)":"var(--ink-soft)"}}>{l}</button>
      ))}
    </div>
  );
  // PRENDER O APAGAR LA PARTE EN EFECTIVO: queda con el presupuesto, como dónde
  // va el IVA, y el total se rehace con lo elegido.
  async function elegirEfectivo(si) {
    if (!presupuestoActivo || si === conEfectivo || bloqueado || !puedeEditar) return;
    const id = presupuestoActivo.id, antes = presupuestoActivo.exportacion || null;
    const e = conLaEleccion(antes, si);
    const poner = x => {
      setPresupuestoActivo(p => (p && p.id === id ? { ...p, exportacion: x } : p));
      setPresupuestos(ps => ps.map(p => (p.id === id ? { ...p, exportacion: x } : p)));
    };
    setAvisoEfectivo(""); poner(e);
    const err = await guardarEleccion(id, e);
    if (err) { poner(antes); setAvisoEfectivo("No se pudo guardar: " + err); return; }
    recalcTotales(itemsRef.current, { exportacion: e });
  }
  // Es una función, como la del IVA: `bloqueado` se calcula más abajo.
  const selectorDeEfectivo = () => (
    <div className="efectivo-prendido-o-apagado" role="group" aria-label="Forma de pago del presupuesto"
      style={{display:"inline-flex",gap:3,background:"var(--neutral-soft)",borderRadius:7,padding:3}}>
      {[[false,"solo con factura","Todo va con factura y con IVA."+(guardadoSinUsar?" Los porcentajes en efectivo que ya pusiste quedan guardados y vuelven si elegís «factura y efectivo».":"")],
        [true,"factura y efectivo","Una parte se paga en efectivo, sin IVA: por capítulo, en porcentaje, o por rubro."]].map(([v,l,t])=>(
        <button key={l} aria-pressed={conEfectivo===v} onClick={()=>elegirEfectivo(v)} title={t} disabled={bloqueado||!puedeEditar}
          style={{padding:"3px 10px",borderRadius:5,border:"none",cursor:bloqueado||!puedeEditar?"default":"pointer",fontFamily:"var(--font)",fontSize:11.5,fontWeight:600,
            background:conEfectivo===v?"#fff":"transparent",color:conEfectivo===v?(v?"var(--success)":"var(--ink)"):"var(--ink-soft)"}}>{l}</button>
      ))}
    </div>
  );

  // Dos o más personas pueden trabajar el mismo presupuesto a la vez.
  //
  // El candado de "manda el que llegó primero" era una precaución de más: cada
  // rubro es su propia fila, así que dos personas en capítulos distintos nunca
  // se pisan. Lo único que de verdad choca es que dos editen EL MISMO rubro, y
  // para eso alcanza con que cada uno vea lo que hace el otro: la lista se
  // refresca sola cada diez segundos.
  //
  // Lo que sigue bloqueando es lo que debe: un presupuesto archivado o uno que
  // ya salió al cliente. Eso no es un candado entre personas, es el estado del
  // documento.
  const mando = true;
  const bloqueado = !!presupuestoActivo && congelado(presupuestoActivo);
  // ¿Este presupuesto se cobra por etapas? Lo dicen los rubros, no una opción:
  // con dos etapas puestas, la pantalla de armado tiene que decir en cuál está
  // cada uno. Con una sola —o ninguna— sería una columna de guiones.
  const hayEtapas = tieneEtapas(items);
  const motivoBloqueo = presupuestoActivo?.archivado_at
    ? "Es un presupuesto histórico: reactívalo o haz una nueva versión para cambiarlo."
    : "Este presupuesto ya salió al cliente. Para cambiarlo, crea la versión siguiente.";
  const iS={width:"100%",background:"var(--bg)",border:"1px solid var(--border)",borderRadius:8,color:"var(--ink)",padding:"9px 12px",fontSize:13,fontFamily:"var(--font)",boxSizing:"border-box",outline:"none"};

  return (
    <div style={{fontFamily:"var(--font)"}}>
      {/* Header */}
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:16,flexWrap:"wrap",gap:8}}>
        <div>
          {subVista==="detalle"&&presupuestoActivo ? (
            // El nombre se cambia ahí mismo: al volver a trabajar uno terminado,
            // lo primero es que no se confunda con el que ya se mandó.
            <input key={presupuestoActivo.id} defaultValue={presupuestoActivo.nombre} title="Toca para cambiar el nombre" disabled={!!presupuestoActivo.archivado_at}
              onBlur={e=>renombrarPresupuesto(e.target.value)} onKeyDown={e=>{ if(e.key==="Enter") e.currentTarget.blur(); }}
              style={{fontSize:17,fontWeight:700,color:"var(--ink)",background:"transparent",border:"none",borderBottom:"1.5px dashed var(--border)",outline:"none",padding:"0 0 1px",fontFamily:"var(--font)",width:"min(520px, 70vw)"}}/>
          ) : (
          <div style={{fontSize:17,fontWeight:700,color:"var(--ink)"}}>
            {subVista==="lista"?"Presupuestos":subVista==="nuevo"?"Nuevo presupuesto":subVista==="importar"?"Nuevo presupuesto desde Excel":subVista==="baseDatos"?"Base de rubros":"Alimentar BD"}
          </div>
          )}
          {/* De qué proyecto es. Un presupuesto con nombre propio —"Implementación
              tal"— se lee como si fuera otro proyecto; decir de cuál es lo
              cierra. Y si no cuelga de ninguno, se asigna acá mismo. */}
          {subVista==="detalle"&&presupuestoActivo&&(
            <div style={{fontSize:12,color:"var(--ink-soft)",marginTop:3,display:"flex",alignItems:"center",gap:6,flexWrap:"wrap"}}>
              <span style={{fontSize:10,fontWeight:700,color:"var(--muted)",letterSpacing:0.4}}>PROYECTO</span>
              {proyectoDelActivo
                ? <strong style={{color:"var(--ink)"}}>{proyectoDelActivo.nombre}</strong>
                : <span style={{color:"var(--warning)"}}>sin proyecto — nadie lo ve salvo los admins</span>}
              {puedeEditar && (
                <button onClick={()=>setCambiandoProyecto(v=>!v)}
                  style={{background:"none",border:"1px solid var(--border)",borderRadius:12,padding:"1px 8px",fontSize:10,color:"var(--ink-soft)",cursor:"pointer",fontFamily:"var(--font)"}}>
                  {cambiandoProyecto?"cancelar":proyectoDelActivo?"cambiar":"asignar"}
                </button>
              )}
              <span style={{color:"var(--muted)"}}>· <span className="cliente-del-presupuesto">{presupuestoActivo.cliente_nombre}</span>
                {puedeEditar&&!bloqueado&&(
                  <button className="cambiar-cliente" onClick={()=>{setAvisoCliente("");setCambiandoCliente(v=>!v);}}
                    style={{background:"none",border:"1px solid var(--border)",borderRadius:12,padding:"1px 8px",marginLeft:5,fontSize:10,color:"var(--ink-soft)",cursor:"pointer",fontFamily:"var(--font)"}}>
                    {cambiandoCliente?"cancelar":"cambiar cliente"}
                  </button>
                )} · {totPago
                ? <span className="totales-de-arriba">Con factura (con IVA): <strong style={{color:"var(--ink)"}}>${fmt(totPago.total_factura)}</strong> · En efectivo: <strong style={{color:"var(--success)"}}>${fmt(totPago.efectivo)}</strong> · Gran total: <strong style={{color:"var(--brand)"}}>${fmt(presupuestoActivo.total)}</strong></span>
                : <>Total: ${fmt(presupuestoActivo.total)}</>}</span>
              {/* DÓNDE SE VE EL IVA, a la vista: al lado del total. */}
              {items.length>0&&!comparando&&(
                <span className="iva-a-la-vista" style={{display:"inline-flex",alignItems:"center",gap:6,color:"var(--muted)",flexWrap:"wrap"}}>
                  · IVA {selectorDeIva("arriba")}
                  {avisoIva&&<span role="alert" style={{fontSize:11.5,color:"var(--danger)"}}>{avisoIva}</span>}
                </span>
              )}
              {/* LA PARTE EN EFECTIVO, PRENDIDA O APAGADA: al lado del IVA. Quien no
                  puede cambiar el presupuesto la ve solo si está prendida. */}
              {items.length>0&&!comparando&&(puedeEditar||conEfectivo)&&(
                <span className="pago-a-la-vista" style={{display:"inline-flex",alignItems:"center",gap:6,color:"var(--muted)",flexWrap:"wrap"}}>
                  · Pago {selectorDeEfectivo()}
                  {guardadoSinUsar&&<span className="efectivo-guardado" style={{fontSize:11}}>los % en efectivo quedan guardados</span>}
                  {avisoEfectivo&&<span role="alert" style={{fontSize:11.5,color:"var(--danger)"}}>{avisoEfectivo}</span>}
                </span>
              )}
            </div>
          )}
          {subVista==="detalle"&&presupuestoActivo&&cambiandoProyecto&&(
            <div style={{maxWidth:420,marginTop:6}}>
              <ElegirProyecto value={presupuestoActivo.lead_id||""} creador={currentUser}
                onElegir={({id})=>asignarProyecto(id)} />
              <div style={{fontSize:10.5,color:"var(--muted)",marginTop:4,lineHeight:1.5}}>
                Se mueve la cadena entera: este presupuesto, su obra en Control de Obra y la caja chica de esa obra.
              </div>
            </div>
          )}
          {subVista==="detalle"&&presupuestoActivo&&cambiandoCliente&&puedeEditar&&!bloqueado&&(
            <div className="elegir-cliente-caja" style={{maxWidth:420,marginTop:6}}>
              <ElegirCliente clientes={clientes} value={presupuestoActivo.cliente_id} ocupado={guardandoCliente} onElegir={cambiarCliente} />
              <div style={{fontSize:10.5,color:"var(--muted)",marginTop:4,lineHeight:1.5}}>
                Es el cliente que sale en el PDF y en el Excel. Cambia solo en este presupuesto: los demás no se tocan.
              </div>
              {avisoCliente&&<div role="alert" style={{fontSize:11.5,color:"var(--danger)",marginTop:4}}>{avisoCliente}</div>}
            </div>
          )}
        </div>
        <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
          {subVista!=="lista"&&<button onClick={()=>setSubVista("lista")} style={{background:"var(--neutral-soft)",border:"none",borderRadius:8,padding:"7px 12px",color:"var(--ink-soft)",fontSize:12,cursor:"pointer"}}>← Volver</button>}
          {subVista==="lista"&&<>
            {puedeBD&&<button onClick={()=>setSubVista("baseDatos")} style={{background:"var(--neutral-soft)",border:"none",borderRadius:8,padding:"7px 12px",color:"var(--ink-soft)",fontSize:12,cursor:"pointer"}}>Base de rubros</button>}
            {puedeBD&&<button onClick={()=>setSubVista("alimentarBD")} style={{background:"var(--neutral-soft)",border:"none",borderRadius:8,padding:"7px 12px",color:"var(--ink-soft)",fontSize:12,cursor:"pointer"}}>Alimentar BD</button>}
            {puedeBD&&<button onClick={()=>setShowAdminBD(true)} style={{background:"var(--neutral-soft)",border:"none",borderRadius:8,padding:"7px 12px",color:"var(--ink-soft)",fontSize:12,cursor:"pointer"}}>Admin BD</button>}
            {puedeEditar&&<button onClick={()=>setSubVista("importar")} style={{background:"var(--brand-soft)",border:"1.5px solid var(--border)",borderRadius:8,padding:"7px 12px",color:"var(--brand)",fontSize:12,fontWeight:600,cursor:"pointer"}}>Desde Excel</button>}
            {puedeEditar&&<button onClick={()=>setSubVista("nuevo")} style={{background:"var(--brand)",border:"none",borderRadius:8,padding:"7px 12px",color:"#fff",fontSize:12,fontWeight:600,cursor:"pointer"}}>+ Nuevo presupuesto</button>}
          </>}
          {subVista==="detalle"&&<>
            {/* EL CRONOGRAMA DE ESTE PRESUPUESTO. Cada presupuesto tiene el
                suyo y se arma mientras se trabaja, sin obra y sin proyecto: es
                lo que se le muestra al cliente para decirle en cuánto tiempo
                se le hace lo que está cotizado. */}
            {onArmarCronograma&&presupuestoActivo&&!presupuestoActivo.archivado_at&&(
              <button
                onClick={()=>onArmarCronograma({presupuestoId:presupuestoActivo.id})}
                title="El cronograma de obra de este presupuesto: NOVA lo arma con sus cantidades"
                style={{background:"#fff",border:"1.5px solid var(--border)",borderRadius:8,padding:"7px 12px",color:"var(--brand)",fontSize:12,fontWeight:600,cursor:"pointer",display:"inline-flex",alignItems:"center",gap:5}}>
                <GanttChartSquare size={13}/> Armar cronograma
              </button>
            )}
            {/* Archivar desde adentro: acá es donde uno termina de trabajarlo y
                decide que ya está. En la lista había un iconito que nadie
                encontraba, y quedaba todo mezclado entre los activos. */}
            {puedeEditar&&presupuestoActivo&&(
              <button onClick={()=>archivarPresupuesto(presupuestoActivo,!presupuestoActivo.archivado_at)}
                title={presupuestoActivo.archivado_at
                  ? "Volver a los que se trabajan: se puede volver a editar"
                  : "Pasar a Pasados: queda de referencia y deja de editarse. Se puede revertir."}
                style={{background:"#fff",border:"1.5px solid var(--border)",borderRadius:8,padding:"7px 12px",color:"var(--ink-soft)",fontSize:12,fontWeight:600,cursor:"pointer",display:"inline-flex",alignItems:"center",gap:5}}>
                {presupuestoActivo.archivado_at?<><ArchiveRestore size={13}/> Reactivar</>:<><Archive size={13}/> Archivar</>}
              </button>
            )}
            {puedeEditar&&<button onClick={()=>duplicarPresupuesto(presupuestoActivo, siguienteVersion(presupuestoActivo.nombre))} disabled={duplicando===presupuestoActivo?.id}
              title="Copia este presupuesto para volver a trabajarlo. El original queda tal cual."
              style={{background:"#fff",border:"1.5px solid var(--border)",borderRadius:8,padding:"7px 12px",color:"var(--ink-soft)",fontSize:12,fontWeight:600,cursor:"pointer"}}>{duplicando===presupuestoActivo?.id?"Copiando…":"Nueva versión"}</button>}
            {presupuestoActivo&&items.length>0&&<button className="comparar-cotizaciones" onClick={()=>setComparando(v=>!v)}
              title="Subir las cotizaciones de varias empresas, verlas en una matriz y elegir cuál entra al presupuesto"
              style={{background:comparando?"var(--brand)":"#fff",border:"1.5px solid var(--border)",borderRadius:8,padding:"7px 12px",color:comparando?"#fff":"var(--ink-soft)",fontSize:12,fontWeight:600,cursor:"pointer"}}>
              {comparando?"← Volver al presupuesto":"Comparar cotizaciones"}</button>}
            {!bloqueado&&puedeEditar&&!comparando&&<button onClick={()=>document.getElementById("cotiz-input").click()} style={{background:"var(--brand-soft)",border:"1.5px solid var(--border)",borderRadius:8,padding:"7px 12px",color:"var(--brand)",fontSize:12,fontWeight:600,cursor:"pointer"}}>🤖 Subir cotización</button>}
            {!bloqueado&&puedeEditar&&!comparando&&presupuestoActivo&&<button className="abrir-actualizar-desde-excel" onClick={()=>setActualizandoExcel(true)}
              title="Subir una versión nueva del Excel: FOREMAN muestra qué cambia, qué entra y qué ya no viene, y elegís qué se acepta"
              style={{background:"#fff",border:"1.5px solid var(--border)",borderRadius:8,padding:"7px 12px",color:"var(--ink-soft)",fontSize:12,fontWeight:600,cursor:"pointer"}}>Actualizar desde Excel</button>}
            {/* FIJAR PRECIOS. Solo está cuando hay algún rubro para fijar. */}
            {!bloqueado&&puedeEditar&&!comparando&&presupuestoActivo&&paraFijar(items).seFijan.length>0&&<button className="abrir-fijar-precios" onClick={()=>setFijando(true)}
              title="Rubros con un Util% que es un ajuste de precio y no una utilidad: el precio queda, pasa a ser la base, y Util% queda en 0"
              style={{background:"#fff",border:"1.5px solid var(--border)",borderRadius:8,padding:"7px 12px",color:"var(--ink-soft)",fontSize:12,fontWeight:600,cursor:"pointer"}}>Fijar precios</button>}
            {puedeEditar&&<button onClick={()=>setPasarABase(true)} disabled={items.length===0}
              title={presupuestoActivo?.en_base_at?`Pasado a la base el ${new Date(presupuestoActivo.en_base_at).toLocaleDateString("es-EC")}`:"Cuando lo des por bueno: sus precios entran a la base de rubros"}
              style={{background:"#fff",border:"1.5px solid var(--border)",borderRadius:8,padding:"7px 12px",color:"var(--ink-soft)",fontSize:12,fontWeight:600,cursor:"pointer"}}>
              {presupuestoActivo?.en_base_at?"✓ En la base":"Pasar a la base"}
            </button>}

            <button onClick={()=>setExportar(true)} disabled={items.length===0} style={{background:"var(--brand)",border:"none",borderRadius:8,padding:"7px 12px",color:"#fff",fontSize:12,fontWeight:600,cursor:items.length?"pointer":"default",opacity:items.length?1:0.5}}>Exportar</button>
          </>}
        </div>
      </div>

      {showAdminBD&&puedeBD&&<AdminBD onVolver={()=>setShowAdminBD(false)} currentUser={currentUser}/>}
      {fijando&&presupuestoActivo&&<FijarPrecios items={items} capitulos={capitulosActivos} onCerrar={()=>setFijando(false)} onFijar={fijarPrecios}/>}
      {pasarABase&&presupuestoActivo&&<PasarABase presupuesto={presupuestoActivo} items={items} onCerrar={()=>setPasarABase(false)}
        onHecho={t=>{setPresupuestoActivo(p=>({...p,en_base_at:t}));setPresupuestos(ps=>ps.map(p=>p.id===presupuestoActivo.id?{...p,en_base_at:t}:p));}}/>}
      {eligiendoPrecio&&<PreciosDeRubro item={items.find(i=>i.id===eligiendoPrecio.id)||eligiendoPrecio} base={baseRubros}
        onCerrar={()=>setEligiendoPrecio(null)} onElegir={v=>aplicarPreciosBase([{id:eligiendoPrecio.id,precio_base:v}])}/>}
      {exportar&&presupuestoActivo&&<ExportarPresupuesto presupuesto={presupuestoActivo} capitulos={capitulosActivos} items={items} currentUser={currentUser}
        onCerrar={()=>setExportar(false)}
        onGuardado={e=>{setPresupuestoActivo(p=>({...p,exportacion:e}));setPresupuestos(ps=>ps.map(p=>p.id===presupuestoActivo.id?{...p,exportacion:e}:p));}}/>}
      {actualizandoExcel&&presupuestoActivo&&<ActualizarDesdeExcel presupuesto={presupuestoActivo} items={items} currentUser={currentUser}
        onCerrar={()=>{setActualizandoExcel(false);setArchivosVersion(v=>v+1);}} onAplicar={aplicarVersionDelExcel}/>}
      <input id="cotiz-input" type="file" accept="image/*,.pdf,.xlsx,.xls" onChange={leerCotizacion} style={{display:"none"}}/>

      {comparando&&presupuestoActivo&&!showAdminBD&&(
        <MatrizCotizaciones presupuesto={presupuestoActivo} capitulos={capitulosActivos} items={items} currentUser={currentUser}
          puedeEditar={!bloqueado&&puedeEditar} onCerrar={()=>setComparando(false)} onAplicar={aplicarElegidos}
          onArchivo={()=>setArchivosVersion(v=>v+1)}/>
      )}
      {!showAdminBD&&!(comparando&&presupuestoActivo)&&<>
      {/* COTIZACIÓN LEÍDA */}
      {uploadingCotizacion&&<div style={{background:"var(--brand-soft)",border:"1.5px solid var(--border)",borderRadius:10,padding:12,marginBottom:12,fontSize:13,color:"var(--brand)"}}>🤖 NOVA leyendo cotización...{pasoCotizacion&&<div className="paso-de-la-cotizacion" style={{marginTop:4,fontSize:12}}>{pasoCotizacion}</div>}</div>}
      {cotizacionResult?.error&&<div style={{background:"var(--danger-soft)",border:"1.5px solid var(--danger-border)",borderRadius:10,padding:12,marginBottom:12,fontSize:12,color:"var(--danger)"}}>{cotizacionResult.error} <button onClick={()=>setCotizacionResult(null)} style={{background:"none",border:"none",color:"var(--danger)",cursor:"pointer",fontSize:14,marginLeft:8}}>×</button></div>}
      {cotizacionResult&&!cotizacionResult.error&&cotizacionResult.aviso&&<div className="cotizacion-incompleta" style={{background:"var(--danger-soft)",border:"1.5px solid var(--danger-border)",borderRadius:10,padding:12,marginBottom:12,fontSize:13,fontWeight:600,color:"var(--danger)"}}>{cotizacionResult.aviso}</div>}
      {cotizacionResult&&!cotizacionResult.error&&cotizacionResult.noEntro&&<div className="cotizacion-no-entro" style={{background:"var(--danger-soft)",border:"1.5px solid var(--danger-border)",borderRadius:10,padding:12,marginBottom:12,fontSize:13,fontWeight:600,color:"var(--danger)"}}>{cotizacionResult.noEntro}</div>}
      {cotizacionResult&&!cotizacionResult.error&&(
        <CotizacionPanel
          result={cotizacionResult}
          presupuesto={presupuestoActivo}
          clientes={clientes}
          capitulosActivos={capitulosActivos}
          onCancelar={()=>setCotizacionResult(null)}
          base={rubrosDeLaBase({ capitulos: capitulosActivos, items })}
          onImportar={aplicarCotizacion}
          fmt={fmt}
        />
      )}

      {/* LISTA */}
      {borrarPre&&(
        <ConfirmarBorrado
          titulo="Borrar este presupuesto"
          nombre={borrarPre.nombre}
          revisar={()=>revisarPresupuesto(borrarPre)}
          borrar={()=>ejecutarBorradoPresupuesto(borrarPre)}
          onCancelar={()=>setBorrarPre(null)}
          onBorrado={()=>{setBorrarPre(null);fetchPresupuestos();}}
        />
      )}

      {subVista==="lista"&&(()=>{
        const q=busquedaLista.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
        const coincide=p=>!q||`${p.nombre} ${p.cliente_nombre||""}`.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").includes(q);
        // El permiso "ver presupuestos" abre la pantalla; cuáles salen acá lo
        // decide el proyecto de cada uno. Un presupuesto suelto —sin proyecto—
        // es de la casa: lo ven quienes entran a todos los proyectos.
        const alcanza = p => entraATodo || esAdmin(currentUser.role) || (p.lead_id ? !!nivelProyecto(p.lead_id) : false);
        const alcance = presupuestos.filter(alcanza);
        const activos=alcance.filter(p=>!p.archivado_at), pasados=alcance.filter(p=>p.archivado_at);
        const lista=(pestanaLista==="activos"?activos:pasados).filter(coincide);
        return (
        <div>
          <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap",marginBottom:12}}>
            <div style={{display:"inline-flex",gap:3,background:"var(--neutral-soft)",borderRadius:8,padding:3}}>
              {[["activos",`Activos (${activos.length})`],["pasados",`Pasados (${pasados.length})`]].map(([k,l])=>(
                <button key={k} onClick={()=>setPestanaLista(k)}
                  style={{padding:"6px 14px",borderRadius:6,border:"none",cursor:"pointer",fontFamily:"var(--font)",fontSize:12,fontWeight:600,
                    background:pestanaLista===k?"#fff":"transparent",color:pestanaLista===k?"var(--ink)":"var(--ink-soft)"}}>{l}</button>
              ))}
            </div>
            <div style={{display:"flex",alignItems:"center",gap:6,background:"#fff",border:"1px solid var(--border)",borderRadius:8,padding:"6px 10px",flex:"1 1 220px",maxWidth:360}}>
              <Search size={13} color="var(--muted)"/>
              <input value={busquedaLista} onChange={e=>setBusquedaLista(e.target.value)} placeholder="Buscar por nombre o cliente"
                style={{border:"none",outline:"none",background:"transparent",fontSize:12,fontFamily:"var(--font)",color:"var(--ink)",flex:1,minWidth:0}}/>
            </div>
          </div>
          {pestanaLista==="pasados"&&<div style={{fontSize:11,color:"var(--muted)",marginBottom:10}}>Presupuestos que ya no se trabajan y quedan de referencia: se abren, se exportan y se copian, pero no se editan.</div>}
          {lista.length===0?<div style={{textAlign:"center",padding:"50px 0",color:"var(--muted)",fontSize:13}}>
            {q?"Ningún presupuesto coincide con la búsqueda."
              /* Una pantalla vacía sin explicación hace pensar que la app está
                 rota. Si hay presupuestos y ninguno es de sus proyectos, se
                 dice: casi siempre es un presupuesto sin proyecto enlazado. */
              :presupuestos.length>0?<>
                <div style={{fontSize:40,marginBottom:12}}>🔒</div>
                Ningún presupuesto es de tus proyectos.<br/>
                <span style={{fontSize:12}}>Si esperabas ver alguno, pedile al Director que lo enlace con tu proyecto en Ajustes → Proyectos.</span>
              </>
              :pestanaLista==="activos"?<><div style={{fontSize:40,marginBottom:12}}>💼</div>Sin presupuestos activos.</>:"Todavía no hay presupuestos pasados."}
          </div>
          :lista.map(p=>(
            <div key={p.id} onClick={()=>{setPresupuestoActivo(p);fetchItems(p.id);setSubVista("detalle");setModoDetalle("armar");}}
              style={{background:"#fff",border:"1px solid var(--border)",borderRadius:10,padding:"14px 16px",marginBottom:8,cursor:"pointer",display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,opacity:p.archivado_at?0.85:1}}
              onMouseEnter={e=>e.currentTarget.style.borderColor="var(--brand)"} onMouseLeave={e=>e.currentTarget.style.borderColor="var(--border)"}>
              <div style={{minWidth:0}}>
                <div style={{fontWeight:600,color:"var(--ink)",fontSize:14}}>{p.nombre}</div>
                <div style={{fontSize:12,color:"var(--ink-soft)",marginTop:2}}>
                  {proyectos.find(x=>x.id===p.lead_id)?.nombre || <span style={{color:"var(--warning)"}}>sin proyecto</span>}
                  {" · "}{p.cliente_nombre} · {new Date(p.created_at).toLocaleDateString("es-EC")}{p.archivado_at&&<> · histórico desde el {new Date(p.archivado_at).toLocaleDateString("es-EC")}</>}
                </div>
              </div>
              <div style={{display:"flex",alignItems:"center",gap:10,flexShrink:0}}>
                <div style={{textAlign:"right"}}>
                  <div style={{fontWeight:700,color:"var(--brand)",fontSize:16}}>${fmt(p.total)}</div>
                  {Number(p.efectivo_monto)>0&&(
                    <div className="lista-con-efectivo" style={{fontSize:10.5,color:"var(--ink-soft)",marginTop:1,whiteSpace:"nowrap"}}>
                      con factura ${fmt((Number(p.total)||0)-(Number(p.efectivo_monto)||0))} · <span style={{color:"var(--success)"}}>efectivo ${fmt(p.efectivo_monto)}</span>
                    </div>
                  )}
                  <div style={{fontSize:10,color:"var(--muted)",background:"var(--neutral-soft)",borderRadius:20,padding:"1px 8px",display:"inline-block",marginTop:2}}>{p.estado}</div>
                </div>
                <button onClick={e=>{e.stopPropagation();duplicarPresupuesto(p);}} disabled={duplicando===p.id}
                  title="Duplicar para partir de este"
                  style={{background:"transparent",border:"1px solid var(--border)",borderRadius:8,padding:"6px 7px",color:"var(--muted)",cursor:"pointer",display:"flex"}}>
                  <Copy size={13}/>
                </button>
                <button onClick={e=>{e.stopPropagation();archivarPresupuesto(p,!p.archivado_at);}}
                  title={p.archivado_at?"Reactivar: volver a los que se trabajan":"Pasar a históricos: queda de referencia, sin editarse"}
                  style={{background:"transparent",border:"1px solid var(--border)",borderRadius:8,padding:"6px 7px",color:"var(--muted)",cursor:"pointer",display:"flex"}}>
                  {p.archivado_at?<ArchiveRestore size={13}/>:<Archive size={13}/>}
                </button>
                {puede?.("borrar.definitivo")&&(
                  <button onClick={e=>{e.stopPropagation();setBorrarPre(p);}} title="Borrar este presupuesto"
                    style={{background:"transparent",border:"1px solid var(--border)",borderRadius:8,padding:"6px 7px",color:"var(--muted)",cursor:"pointer",display:"flex"}}>
                    <Trash2 size={13}/>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        );
      })()}

      {/* DESDE EXCEL: el presupuesto inicial, leído con sus capítulos */}
      {subVista==="importar"&&(
        <ImportarObra destino="presupuesto" currentUser={currentUser}
          onVolver={()=>setSubVista("lista")}
          onCreada={pre=>{fetchPresupuestos();fetchClientes();setPresupuestoActivo(pre);fetchItems(pre.id);setSubVista("detalle");}}/>
      )}

      {/* NUEVO */}
      {subVista==="nuevo"&&(
        <div style={{background:"#fff",borderRadius:12,padding:20,border:"1px solid var(--border)"}}>
          <div style={{fontSize:12,color:"var(--ink-soft)",background:"var(--bg)",borderRadius:8,padding:"8px 10px",marginBottom:14}}>
            ¿Ya lo tienes en Excel? <button onClick={()=>setSubVista("importar")} style={{background:"none",border:"none",color:"var(--brand)",fontWeight:600,cursor:"pointer",padding:0,fontSize:12,fontFamily:"var(--font)"}}>Súbelo y NOVA lo lee con sus capítulos →</button>
          </div>
          <div style={{display:"grid",gap:14}}>
            <div><label style={{fontSize:11,color:"var(--ink-soft)",fontWeight:500,display:"block",marginBottom:4}}>Nombre *</label>
              <input value={form.nombre} onChange={e=>setForm(p=>({...p,nombre:e.target.value}))} placeholder="Ej: Remodelación BdP Condado" style={iS}/></div>
            {/* De qué proyecto es. Antes el presupuesto colgaba solo de un
                cliente, así que no había manera de verlo desde su proyecto ni
                de saber cuántos presupuestos tenía una obra. */}
            <div><label style={{fontSize:11,color:"var(--ink-soft)",fontWeight:500,display:"block",marginBottom:4}}>Proyecto</label>
              <select value={form.lead_id} onChange={e=>{
                const l = proyectos.find(x=>String(x.id)===e.target.value);
                setForm(p=>({...p, lead_id:e.target.value, nombre: p.nombre || l?.nombre || ""}));
              }} style={iS}>
                <option value="">Sin proyecto todavía</option>
                {proyectos.map(l=><option key={l.id} value={l.id}>{l.nombre}</option>)}
              </select>
              <div style={{fontSize:10.5,color:"var(--muted)",marginTop:3}}>Se abre desde el proyecto y su total se ve ahí.</div>
            </div>
            <div><label style={{fontSize:11,color:"var(--ink-soft)",fontWeight:500,display:"block",marginBottom:4}}>Cliente *</label>
              <select value={form.cliente_id} onChange={e=>{const cl=clientes.find(c=>c.id===Number(e.target.value));setForm(p=>({...p,cliente_id:e.target.value,cliente_nombre:cl?.nombre||""}));}} style={iS}>
                <option value="">Selecciona cliente...</option>
                {clientes.map(c=><option key={c.id} value={c.id}>{c.nombre}</option>)}
                <option value="nuevo">+ Nuevo cliente</option>
              </select></div>
            {form.cliente_id==="nuevo"&&<div><label style={{fontSize:11,color:"var(--ink-soft)",fontWeight:500,display:"block",marginBottom:4}}>Nombre del nuevo cliente</label>
              <input value={form.cliente_nombre} onChange={e=>setForm(p=>({...p,cliente_nombre:e.target.value}))} placeholder="Nombre del cliente" style={iS}/></div>}
            <div style={{fontSize:11,color:"var(--muted)",marginTop:-6}}>Los honorarios —de administración, de diseño arquitectónico, otros o ninguno— se ponen después, en el recuadro de totales del presupuesto.</div>
            <div style={{display:"grid",gridTemplateColumns:"minmax(0,160px)",gap:12}}>

              <div><label style={{fontSize:11,color:"var(--ink-soft)",fontWeight:500,display:"block",marginBottom:4}}>IVA (%)</label>
                <input type="number" value={form.iva_pct} onChange={e=>setForm(p=>({...p,iva_pct:e.target.value}))} style={iS}/></div>
            </div>
            <div><label style={{fontSize:11,color:"var(--ink-soft)",fontWeight:500,display:"block",marginBottom:4}}>Notas</label>
              <textarea value={form.notas} onChange={e=>setForm(p=>({...p,notas:e.target.value}))} style={{...iS,minHeight:60,resize:"vertical"}} placeholder="Observaciones..."/></div>
          </div>
          <button onClick={crearPresupuesto} disabled={!form.nombre||!form.cliente_nombre}
            style={{width:"100%",marginTop:16,background:form.nombre&&form.cliente_nombre?"var(--brand)":"var(--neutral-soft)",border:"none",borderRadius:10,padding:12,color:form.nombre&&form.cliente_nombre?"#fff":"var(--muted)",fontSize:14,fontWeight:600,cursor:form.nombre&&form.cliente_nombre?"pointer":"default"}}>
            Crear presupuesto →
          </button>
        </div>
      )}

      {/* DETALLE */}
      {subVista==="detalle"&&presupuestoActivo&&(
        <div>
          <div style={{display:"inline-flex",gap:3,background:"var(--neutral-soft)",borderRadius:8,padding:3,marginBottom:12}}>
            {[["armar","Armar"],["etapas","Etapas"],["revisar","Revisar"]].map(([m,l])=>(
              <button key={m} onClick={()=>setModoDetalle(m)}
                style={{padding:"6px 16px",borderRadius:6,border:"none",cursor:"pointer",fontFamily:"var(--font)",fontSize:12,fontWeight:600,
                  background:modoDetalle===m?"#fff":"transparent",color:modoDetalle===m?"var(--ink)":"var(--ink-soft)"}}>{l}</button>
            ))}
          </div>

          <EstadoPresupuesto presupuesto={presupuestoActivo} currentUser={currentUser} otros={otros}
            manda={manda} mando={mando}
            soloLectura={!!presupuestoActivo.archivado_at}
            onTomar={esAdmin(currentUser.role) ? async ()=>{
              await tomarControl(presupuestoActivo.id, currentUser);
              const r = await quienTrabaja(presupuestoActivo.id, currentUser);
              setManda(r.manda); setOtros(r.otros);
            } : null}
            onNuevaVersion={()=>duplicarPresupuesto(presupuestoActivo, siguienteVersion(presupuestoActivo.nombre))}
            onCambiado={campos=>{
              setPresupuestoActivo(p=>({...p,...campos}));
              setPresupuestos(ps=>ps.map(p=>p.id===presupuestoActivo.id?{...p,...campos}:p));
              // El momento natural de archivar es cuando el cliente contestó:
              // a partir de ahí el presupuesto no se trabaja más, se consulta.
              // Se ofrece, no se hace solo: un aprobado puede seguir activo
              // mientras la obra arranca.
              if ((campos.estado==="aprobado"||campos.estado==="no_aprobado") && !presupuestoActivo.archivado_at) {
                setTimeout(()=>{
                  if (window.confirm(`El cliente ya respondió. ¿Pasarlo a Pasados?\n\nQueda de referencia —se abre, se busca dentro y se duplica— y deja de editarse. Se puede revertir cuando quieras.`)) {
                    archivarPresupuesto({...presupuestoActivo,...campos}, true);
                  }
                }, 300);
              }
            }}/>

          {presupuestoActivo.archivado_at&&(
            <div style={{display:"flex",alignItems:"center",gap:10,flexWrap:"wrap",background:"var(--neutral-soft)",border:"1px solid var(--border)",borderRadius:8,padding:"8px 12px",marginBottom:12,fontSize:12,color:"var(--ink-soft)"}}>
              <Archive size={14}/>
              <span style={{flex:1,minWidth:200}}><strong style={{color:"var(--ink)"}}>Presupuesto histórico, de solo lectura.</strong> Para trabajarlo, reactívalo o haz una nueva versión.</span>
              <button onClick={()=>archivarPresupuesto(presupuestoActivo,false)}
                style={{background:"#fff",border:"1px solid var(--border)",borderRadius:6,padding:"5px 10px",fontSize:12,fontWeight:600,cursor:"pointer",color:"var(--ink)",fontFamily:"var(--font)"}}>Reactivar</button>
            </div>
          )}

          {/* EL PRESUPUESTO POR ETAPAS. Una obra grande casi nunca se contrata
              entera: se cierra la etapa uno y la dos queda para cuando el
              cliente consiga la plata. Eso se venía resolviendo con DOS
              presupuestos —rubros duplicados, precios que se desfasan entre
              archivos, y nadie puede ver el total de la obra sin sumar a
              mano—. Acá el presupuesto es uno y se lee de las dos maneras. */}
          {modoDetalle==="etapas"&&(
            <PanelEtapas items={itemsQueSuman} capitulos={capitulosActivos.filter(c=>!esOpcional(c))} soloLectura={bloqueado} iva={ivaRubros}
              onEtapaEnLote={(ids,etapa)=>bloqueado?alert(motivoBloqueo):etapaEnLote(ids,etapa)}/>
          )}

          {modoDetalle==="revisar"&&(
            <div style={{marginBottom:14}}>
              <RevisarPresupuesto items={items} capitulos={capitulosActivos} presupuesto={presupuestoActivo} soloLectura={bloqueado}
                onActualizar={(id,campos)=>bloqueado?alert(motivoBloqueo):actualizarItemMulti(id,campos)}
                onUnificar={unificarRubros} onSeparados={guardarSeparados}/>
            </div>
          )}

          {/* Quien no puede editar igual entra y lee: el presupuesto de su obra
              le hace falta. Lo que no puede es moverlo. */}
          {sinAcceso&&(
            <div style={{fontSize:12.5,color:"var(--danger)",background:"var(--danger-soft)",border:"1px solid var(--danger-border)",borderRadius:8,padding:"10px 12px",marginBottom:12}}>
              Este presupuesto es de un proyecto al que no tenés acceso. Pedíselo al Director.
            </div>
          )}
          {!sinAcceso&&!puedeEditar&&(
            <div style={{fontSize:12,color:"var(--ink-soft)",background:"var(--bg)",border:"1px solid var(--border)",borderRadius:8,padding:"9px 12px",marginBottom:12}}>
              Estás viendo este presupuesto, no editándolo. Podés leerlo entero, buscar dentro y exportarlo.
              {!puedeEditarPresupuestos
                ? <> Para cambiarlo hace falta el permiso <strong>Crear y editar presupuestos</strong>, que da el Director en Ajustes → Permisos.</>
                : <> En este proyecto tenés el presupuesto en <strong>Ver</strong>; el Director lo cambia en Ajustes → Proyectos.</>}
            </div>
          )}

          {/* Un histórico se mira, no se toca —y quien solo mira, tampoco—: el
              fieldset deshabilita cada casilla y cada botón de adentro de una
              vez, sin tener que acordarse de uno por uno. */}
          {/* El buscador va FUERA del fieldset: buscar es leer, no editar. Un
              presupuesto de referencia se abre justamente para buscar algo en
              él —"¿a cómo habíamos puesto el gypsum?"— y adentro del fieldset
              ni se podía escribir en la casilla. Lo que sí se bloquea es
              agregar rubros desde la base, que eso sí es editar. */}
          {modoDetalle==="armar"&&(() => {
          // Un presupuesto archivado solo se busca a sí mismo: la base existe
          // para agregar rubros, y acá no se agrega nada.
          const soloEsteP = bloqueado||!puedeEditar;
          const buscaEnLaBase = !soloEsteP && dondeBuscar==="base";
          return (
          <div style={{background:"#fff",border:"1px solid var(--border)",borderRadius:10,padding:"10px 12px",marginBottom:10}}>
            <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
              <Search size={15} color="var(--muted)"/>
              <input value={buscaArmar} onChange={e=>{setBuscaArmar(e.target.value);if(buscaEnLaBase)cargarBase();}}
                placeholder={buscaEnLaBase?"Buscar un rubro en la base de la oficina":"Buscar un rubro dentro de este presupuesto"}
                style={{flex:"1 1 240px",minWidth:0,background:"var(--bg)",border:"1px solid var(--border)",borderRadius:8,padding:"8px 10px",fontSize:13,fontFamily:"var(--font)",color:"var(--ink)",outline:"none"}}/>
              {/* Dónde buscar. Antes buscaba en los dos lados a la vez: abrir un
                  presupuesto histórico para ver qué tenía terminaba mostrando
                  955 rubros de la base debajo de los suyos.
                  En uno archivado el interruptor ni aparece: la base sirve para
                  agregar rubros, y ahí no se agrega nada. Ofrecerla sería
                  ofrecer algo que no lleva a ninguna parte. */}
              {!soloEsteP&&(
                <div style={{display:"inline-flex",gap:3,background:"var(--neutral-soft)",borderRadius:8,padding:3,flexShrink:0}}>
                  {[["presupuesto","En este presupuesto"],["base","En la base"]].map(([k,l])=>(
                    <button key={k} onClick={()=>{setDondeBuscar(k);if(k==="base")cargarBase();}}
                      style={{padding:"5px 11px",borderRadius:6,border:"none",cursor:"pointer",fontFamily:"var(--font)",fontSize:11.5,fontWeight:600,
                        background:dondeBuscar===k?"#fff":"transparent",color:dondeBuscar===k?"var(--ink)":"var(--ink-soft)",whiteSpace:"nowrap"}}>{l}</button>
                  ))}
                </div>
              )}
              {buscaArmar&&(
                <>
                  <span style={{fontSize:12,color:"var(--ink-soft)"}}>{itemsFiltrados.length} {itemsFiltrados.length===1?"rubro":"rubros"} acá</span>
                  <button onClick={()=>setBuscaArmar("")} style={{background:"var(--neutral-soft)",border:"none",borderRadius:8,padding:"7px 12px",fontSize:12,color:"var(--ink-soft)",cursor:"pointer",fontFamily:"var(--font)"}}>Ver todo</button>
                </>
              )}
              {/* Agregar capítulo también desde arriba: el de abajo está
                  después de todos los capítulos, y en uno de diecinueve hay que
                  bajar media pantalla para encontrarlo. */}
              {!soloEsteP&&(
                <button onClick={()=>abrirAgregarCapitulo()}
                  style={{background:"var(--brand-soft)",border:"1px solid var(--border)",borderRadius:8,padding:"7px 12px",fontSize:12,fontWeight:600,color:"var(--brand)",cursor:"pointer",fontFamily:"var(--font)",whiteSpace:"nowrap"}}>
                  + Capítulo
                </button>
              )}
              {/* Un título general nuevo. Nace con su primer capítulo: un título
                  existe mientras tenga alguno. */}
              {!soloEsteP&&(
                <button className="agregar-titulo" onClick={()=>abrirAgregarCapitulo(TITULO_NUEVO)}
                  title="Crear un título general nuevo, con su primer capítulo"
                  style={{background:"#fff",border:"1px solid var(--border)",borderRadius:8,padding:"7px 12px",fontSize:12,fontWeight:600,color:"var(--brand)",cursor:"pointer",fontFamily:"var(--font)",whiteSpace:"nowrap"}}>
                  + Título
                </button>
              )}
            </div>
            {buscaArmar&&buscaEnLaBase&&(
              <div style={{marginTop:10}}>
                <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap",marginBottom:6}}>
                  <span style={{fontSize:12,fontWeight:700,color:"var(--ink)"}}>En la base de rubros</span>
                  {!(bloqueado||!puedeEditar)&&<span style={{fontSize:11,color:"var(--muted)"}}>Agregar a</span>}
                  {!(bloqueado||!puedeEditar)&&(
                    <select value={capDestino||capitulosActivos[0]?.nombre||""} onChange={e=>setCapDestino(e.target.value)}
                      style={{background:"var(--bg)",border:"1px solid var(--border)",borderRadius:8,padding:"5px 8px",fontSize:12,color:"var(--ink)",fontFamily:"var(--font)",maxWidth:280}}>
                      {capitulosActivos.map(c=><option key={c.nombre} value={c.nombre}>{c.orden}. {c.nombre}</option>)}
                    </select>
                  )}
                </div>
                {capitulosActivos.length===0
                  ?<div style={{fontSize:12,color:"var(--muted)",padding:"8px 0"}}>Primero crea un capítulo para poder agregar rubros.</div>
                  :<ResultadosBase base={baseRubros} texto={buscaArmar} alto={300}
                     soloLectura={bloqueado||!puedeEditar}
                     onAgregar={(r,precio)=>agregarItem(capDestino||capitulosActivos[0].nombre,{...r,precio_unitario:precio})}/>}
              </div>
            )}
          </div>
          );
          })()}

          <fieldset disabled={bloqueado||!puedeEditar} style={{border:0,padding:0,margin:0,minWidth:0}}>
          {modoDetalle==="armar"&&<>
          <ArchivosPresupuesto presupuestoId={presupuestoActivo.id} currentUser={currentUser}
            soloLectura={bloqueado} version={archivosVersion}/>

          {capitulosActivos.length===0&&(
            <div style={{textAlign:"center",padding:"30px 0",color:"var(--muted)",fontSize:13}}>
              <div style={{fontSize:28,marginBottom:8}}>📋</div>Sin capítulos aún. Agrega el primero abajo.
            </div>
          )}

          {/* IVA METIDO EN LOS TOTALES: se avisa y se arregla con un botón. */}
          {(() => {
            if (!puedeEditar || bloqueado || buscaArmar) return null;
            const tasa = ivaMetidoEnTotales(items.map(i => ({ cantidad: i.cantidad, precio: i.precio_unitario, total: i.total })));
            if (tasa == null) return null;
            return (
              <div style={{display:"flex",alignItems:"center",gap:10,flexWrap:"wrap",background:"var(--warning-soft)",border:"1px solid var(--warning-border)",borderRadius:10,padding:"10px 14px",marginBottom:12,fontSize:12.5,color:"var(--ink)"}}>
                <span style={{flex:"1 1 320px",lineHeight:1.5}}>
                  <strong>Los totales de los rubros traen IVA del {tasa} % adentro:</strong> cantidad × precio no da el total.
                  Como el IVA se suma al final del presupuesto, así se cobra dos veces.
                </span>
                <button onClick={()=>quitarIvaMetido(tasa)}
                  style={{background:"var(--brand)",border:"none",borderRadius:8,padding:"7px 13px",color:"#fff",fontSize:12,fontWeight:600,cursor:"pointer",fontFamily:"var(--font)"}}>
                  Quitar el IVA de los rubros
                </button>
              </div>
            );
          })()}

          {/* El resumen de los capítulos, como el que abre el documento. */}
          {puedeEditar&&!bloqueado&&!buscaArmar&&(
            <div style={{display:"flex",justifyContent:"flex-end",marginBottom:8}}>
              <button onClick={()=>setVerTraer(v=>!v)}
                title="Copiar rubros o capítulos enteros de otro presupuesto, arrastrándolos"
                style={{background:verTraer?"var(--brand)":"#fff",border:"1px solid var(--brand)",borderRadius:8,padding:"6px 12px",
                  color:verTraer?"#fff":"var(--brand)",fontSize:12,fontWeight:600,cursor:"pointer",fontFamily:"var(--font)"}}>
                ⇄ Traer de otro presupuesto
              </button>
            </div>
          )}
          {capitulosActivos.filter(c=>!esOpcional(c)).length>1&&!buscaArmar&&(
            <ResumenCapitulos capitulos={capitulosActivos.filter(c=>!esOpcional(c))} items={itemsQueSuman} iva={ivaRubros} pago={pago.hay?pago:null}
              editable={puedeEditar&&!bloqueado} onUbicar={ubicarCapitulo} onReordenar={ns=>reordenarCapitulos([...ns,...capitulosActivos.filter(esOpcional).map(c=>c.nombre)])}
              onSoltarCapitulo={(p,despuesDe)=>traerCapitulo(p.nombre,p.rubros,despuesDe)} onPasarATitulo={pasarCapitulosATitulo}/>
          )}

          {/* LOS MARCADOS, SIEMPRE A LA VISTA. En un presupuesto de ciento
              setenta rubros el capítulo de destino queda a varias pantallas
              del de origen: ir, soltar y volver por cada grupo no se hace.
              Acá se elige el capítulo de una lista y se sigue marcando donde
              uno está. */}
          {moviendo.length>0&&(()=>{
            // El destino puede ser un capítulo o uno de sus subcapítulos.
            const destinos=capitulosActivos.map(c=>({cap:c,subs:partesDelCapitulo(c.orden,c,items.filter(i=>i.capitulo===c.nombre)).subcapitulos}));
            const [capDestino,subDestino=""]=String(destinoDeMarcados).split(SEP_DESTINO);
            const destino=destinos.some(d=>d.cap.nombre===capDestino&&(!subDestino||d.subs.some(s=>s.nombre===subDestino)))?destinoDeMarcados:"";
            return(
              <div className="barra-de-marcados" style={{position:"fixed",left:0,right:0,zIndex:240,display:"flex",justifyContent:"center",padding:"0 12px",pointerEvents:"none"}}>
                <div role="status" style={{pointerEvents:"auto",display:"flex",alignItems:"center",gap:8,flexWrap:"wrap",justifyContent:"center",maxWidth:"100%",
                  background:"#fff",border:"1.5px solid var(--brand)",borderRadius:12,padding:"9px 12px",boxShadow:"0 10px 30px rgba(15,23,42,.22)",fontSize:12.5,color:"var(--ink)"}}>
                  <strong>{moviendo.length===1?"1 rubro marcado":`${moviendo.length} rubros marcados`}</strong>
                  {/* QUÉ SE HACE CON ELLOS: moverlos o duplicarlos. Va acá, al
                      pie, que es lo único que está siempre a la vista. */}
                  <span className="mover-o-duplicar" role="group" aria-label="Qué hacer con los rubros marcados"
                    style={{display:"inline-flex",border:"1.5px solid var(--brand)",borderRadius:8,overflow:"hidden"}}>
                    {[["mover","Mover","modo-mover"],["duplicar","Duplicar","modo-duplicar"],["sumar","Sumar cantidades","modo-sumar"]].map(([vale,dice,clase])=>{
                      const puesto=(sumando?"sumar":copiando?"duplicar":"mover")===vale;
                      return (
                      <button key={clase} className={clase} aria-pressed={puesto} onClick={()=>{ setCopiando(vale==="duplicar"); setSumando(vale==="sumar"); setSumarEn(null); }}
                        style={{background:puesto?"var(--brand)":"#fff",color:puesto?"#fff":"var(--brand)",border:"none",
                          padding:"6px 12px",fontSize:12.5,fontWeight:700,cursor:"pointer",fontFamily:"var(--font)"}}>
                        {dice}
                      </button>
                      );
                    })}
                  </span>
                  {/* SUMAR CANTIDADES: la cuenta a la vista antes de hacerla.
                      Los marcados no cambian; el rubro que las recibe se elige
                      con «sumar acá» en su fila. */}
                  {sumando&&(()=>{
                    const hoy=moviendo.map(m=>items.find(i=>i.id===m.id)).filter(Boolean);
                    const recibe=sumarEn?items.find(i=>i.id===sumarEn.id):null;
                    const c=cuentaDeLaSuma(hoy,recibe);
                    const und=c.unidades.length===1?` ${c.unidades[0]}`:"";
                    const boton={border:"none",borderRadius:8,padding:"7px 12px",fontSize:12.5,fontWeight:700,cursor:"pointer",fontFamily:"var(--font)"};
                    return (
                      <span className="cuenta-de-la-suma" style={{display:"inline-flex",alignItems:"center",gap:8,flexWrap:"wrap",justifyContent:"center"}}>
                        <span>Suman <strong>{cantidadLeida(c.suma)}{und}</strong>.</span>
                        {!recibe
                          ? <span style={{color:"var(--ink-soft)"}}>Tocá <strong>sumar acá</strong> en el rubro que las recibe.</span>
                          : <>
                            <span>El rubro <strong>{sumarEn.numero}</strong> tiene {cantidadLeida(c.tiene)}{recibe.unidad?` ${recibe.unidad}`:""}.</span>
                            <button className="sumarle-las-cantidades" onClick={()=>sumarCantidadesA(moviendo,recibe.id,sumarEn.numero,false)}
                              style={{...boton,background:"var(--brand)",color:"#fff"}}>Sumarle: queda en {cantidadLeida(c.queda)}</button>
                            {c.tiene!==0&&<button className="que-sea-la-suma" onClick={()=>sumarCantidadesA(moviendo,recibe.id,sumarEn.numero,true)}
                              style={{...boton,background:"#fff",color:"var(--brand)",border:"1.5px solid var(--brand)"}}>Que sea la suma: {cantidadLeida(c.suma)}</button>}
                            <button onClick={()=>setSumarEn(null)} style={{background:"none",border:"none",color:"var(--brand)",cursor:"pointer",fontFamily:"inherit",fontSize:12,textDecoration:"underline"}}>otro rubro</button>
                          </>}
                        {c.distintas&&<span className="unidades-distintas" style={{color:"var(--danger)",fontWeight:600}}>Ojo: no todos tienen la misma unidad.</span>}
                      </span>
                    );
                  })()}
                  {!sumando&&<><span style={{color:"var(--ink-soft)"}}>{copiando?"Copiar a":"Llevar a"}</span>
                  <select className="destino-de-marcados" value={destino} onChange={e=>setDestinoDeMarcados(e.target.value)}
                    style={{...iS,width:"auto",maxWidth:"min(320px, 70vw)",padding:"6px 9px",fontSize:12.5}}>
                    <option value="">Elegí el capítulo…</option>
                    {destinos.map(({cap:c,subs})=>(
                      <Fragment key={c.nombre}>
                        <option value={c.nombre}>{c.orden}. {c.nombre}</option>
                        {subs.map(s=><option key={s.nombre} value={c.nombre+SEP_DESTINO+s.nombre}>{"   "}{s.numero} {s.nombre}</option>)}
                      </Fragment>
                    ))}
                  </select>
                  <button className="llevar-marcados" disabled={!destino}
                    onClick={async()=>{ const ms=moviendo, copia=copiando; setMoviendo([]); setDestinoDeMarcados("");
                      if(copia) await duplicarRubros(ms,{capitulo:capDestino,sub:subDestino}); else await llevarRubrosAlCapitulo(ms,capDestino,subDestino); }}
                    style={{background:destino?"var(--brand)":"var(--neutral-soft)",border:"none",borderRadius:8,padding:"7px 14px",
                      color:destino?"#fff":"var(--muted)",fontSize:12.5,fontWeight:700,cursor:destino?"pointer":"default",fontFamily:"var(--font)"}}>
                    {copiando?"Duplicar ahí":"Mover ahí"}
                  </button></>}
                  <button onClick={()=>setMoviendo([])} style={{background:"none",border:"none",color:"var(--muted)",cursor:"pointer",fontFamily:"inherit",fontSize:12}}>cancelar</button>
                </div>
              </div>
            );
          })()}
          {avisoAbajo}

          {capitulosActivos.filter(c=>!esOpcional(c)).map(dibujarCapitulo=cap=>{
            // LOS OPCIONALES SE DIBUJAN APARTE, debajo del total, con esta misma función:
            // cada grupo con sus bandas, sus topes y su IVA por rubro.
            const delGrupo = capitulosActivos.filter(c=>esOpcional(c)===esOpcional(cap)), capIdx = delGrupo.indexOf(cap);
            const ivaRubros = ivaDelGrupo(esOpcional(cap));
            // CON UNA PARTE EN EFECTIVO, cada rubro dice cuánto de él va en
            // efectivo, en su casilla. Los opcionales también (Hernán,
            // 9/12/2026), con su propia cuenta: la llevan si ellos o el
            // presupuesto tienen una parte en efectivo.
            const pagoG = esOpcional(cap) ? pagoO : pago;
            const colEf = esOpcional(cap) ? (pagoO.hay || pago.hay) : pago.hay;
            const efectivoDe = lista => lista.reduce((s, i) => s + (Number(pagoG.de(i)) || 0), 0);
            // LA HOJA DEL EXCEL, como una sección del presupuesto: su banda va
            // antes de su primer capítulo, con lo que suma y para moverla entera.
            const capsEd = delGrupo.map(c=>({ nombre:c.nombre, subtotal: items.filter(i=>i.capitulo===c.nombre).reduce((s,i)=>s+(Number(i.total)||0),0) }));
            const hojasEd = porBloques(capsEd);
            const abreHoja = hojasEd && !buscaArmar && (capIdx===0 || bloqueDe(delGrupo[capIdx-1].nombre)!==bloqueDe(cap.nombre));
            // La banda dice lo que suman los capítulos que tiene debajo: su tramo (estructura.js).
            const hojaAca = abreHoja ? tramoDe(capsEd, capIdx) : null;
            const ordenHojas = abreHoja ? hojasEnOrden(delGrupo.map(c=>c.nombre)) : [];
            const jHoja = ordenHojas.indexOf(bloqueDe(cap.nombre));
            // Con títulos, un capítulo sube y baja dentro del suyo: el tope es
            // el borde de su título, no el de la lista. A otro título se lo
            // pasa desde el resumen, con «Pasar al título…».
            const topeArriba = capIdx===0 || (!!hojasEd && bloqueDe(delGrupo[capIdx-1].nombre)!==bloqueDe(cap.nombre));
            const topeAbajo = capIdx===delGrupo.length-1 || (!!hojasEd && bloqueDe(delGrupo[capIdx+1].nombre)!==bloqueDe(cap.nombre));
            const banda = abreHoja && hojaAca && (
              <div style={{display:"flex",alignItems:"center",gap:10,flexWrap:"wrap",margin:capIdx===0?"0 0 8px":"18px 0 8px",padding:"10px 14px",
                background:"var(--brand)",color:"#fff",borderRadius:10}}>
                {puedeEditar&&!bloqueado&&(
                  <span style={{display:"flex",flexDirection:"column",gap:1}}>
                    <button disabled={jHoja<=0} onClick={()=>reordenarCapitulos(moverHoja(capitulosActivos.map(c=>c.nombre),bloqueDe(cap.nombre),-1))} title="Subir el título entero"
                      style={{background:"none",border:"none",padding:0,lineHeight:1,fontSize:10,color:jHoja<=0?"rgba(255,255,255,.35)":"#fff",cursor:jHoja<=0?"default":"pointer"}}>▲</button>
                    <button disabled={jHoja>=ordenHojas.length-1} onClick={()=>reordenarCapitulos(moverHoja(capitulosActivos.map(c=>c.nombre),bloqueDe(cap.nombre),1))} title="Bajar el título entero"
                      style={{background:"none",border:"none",padding:0,lineHeight:1,fontSize:10,color:jHoja>=ordenHojas.length-1?"rgba(255,255,255,.35)":"#fff",cursor:jHoja>=ordenHojas.length-1?"default":"pointer"}}>▼</button>
                  </span>
                )}
                {/* EL TÍTULO GENERAL se cambia acá mismo (presupuestos/titulos.js).
                    Los capítulos sin título se ven como «Otros»: escribirles
                    uno se lo pone a todos los de esta banda. */}
                {puedeEditar&&!bloqueado?(
                  <input className="titulo-general" key={bloqueDe(cap.nombre)} defaultValue={bloqueDe(cap.nombre)}
                    placeholder="Otros (sin título): escribí uno"
                    aria-label={bloqueDe(cap.nombre)?"Nombre del título general":"Título para los capítulos que no tienen"}
                    title={bloqueDe(cap.nombre)?"Cambiarle el nombre a este título general":"Estos capítulos no tienen título: escribí uno y queda para todos"}
                    onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur();if(e.key==="Escape"){e.currentTarget.value=bloqueDe(cap.nombre);e.currentTarget.blur();}}}
                    onBlur={async e=>{
                      const campo=e.currentTarget, antes=bloqueDe(cap.nombre), v=campo.value.trim();
                      // Vacío no lo quita: para eso está «Quitar título».
                      if(!v||v===antes){campo.value=antes;return;}
                      if(!(await renombrarTitulo(hojaAca.capitulos,v,`titulo:${cap.nombre}`))) campo.value=antes;
                    }}
                    style={{flex:"1 1 180px",minWidth:0,background:"transparent",border:"none",borderBottom:"1.5px dashed rgba(255,255,255,.45)",outline:"none",color:"#fff",fontSize:14,fontWeight:800,letterSpacing:.4,fontFamily:"var(--font)",padding:"1px 0"}}/>
                ):(
                  <span style={{fontSize:14,fontWeight:800,letterSpacing:.4,flex:1,minWidth:0}}>{hojaAca.nombre}</span>
                )}
                {puedeEditar&&!bloqueado&&(
                  <button className="capitulo-en-titulo" onClick={()=>abrirAgregarCapitulo(bloqueDe(cap.nombre))}
                    title={bloqueDe(cap.nombre)?`Agregar un capítulo a «${bloqueDe(cap.nombre)}»`:"Agregar un capítulo sin título"}
                    style={{background:"rgba(255,255,255,.14)",border:"1px solid rgba(255,255,255,.45)",borderRadius:6,padding:"3px 9px",color:"#fff",fontSize:11.5,fontWeight:600,cursor:"pointer",fontFamily:"var(--font)",whiteSpace:"nowrap"}}>+ Capítulo</button>
                )}
                {puedeEditar&&!bloqueado&&bloqueDe(cap.nombre)&&(
                  <button className="quitar-titulo" onClick={()=>renombrarTitulo(hojaAca.capitulos,"",`titulo:${cap.nombre}`)}
                    title="Quitar este título: sus capítulos quedan, sin título"
                    style={{background:"none",border:"1px solid rgba(255,255,255,.3)",borderRadius:6,padding:"3px 9px",color:"rgba(255,255,255,.85)",fontSize:11.5,cursor:"pointer",fontFamily:"var(--font)",whiteSpace:"nowrap"}}>Quitar título</button>
                )}
                {cartelDeTitulo(`titulo:${cap.nombre}`)}
                <span style={{fontSize:11.5,opacity:.8}}>{hojaAca.capitulos.length} capítulos</span>
                <span className="hoja-total" style={{fontSize:14,fontWeight:700}}>${fmt(ivaRubros?ivaRubros.suma(items.filter(i=>hojaAca.capitulos.includes(i.capitulo))).conIva:hojaAca.subtotal)}{ivaRubros&&<span style={{fontSize:10.5,fontWeight:400,opacity:.8}}> con IVA</span>}</span>
              </div>
            );
            // Lo pedido primero y los extras al final, como sale impreso. Con
            // subcapítulos: los rubros sueltos, cada subcapítulo con los suyos,
            // y los extras (la cuenta está en presupuestos/subcapitulos.js).
            const partes=partesDelCapitulo(cap.orden,cap,items.filter(i=>i.capitulo===cap.nombre));
            const todosDelCap=partes.enOrden;
            const capExtras=todosDelCap.filter(i=>i.extra).reduce((s,i)=>s+(Number(i.total)||0),0);
            const hayExtras=todosDelCap.some(i=>i.extra);
            const capTotal=todosDelCap.reduce((s,i)=>s+(Number(i.total)||0),0);
            // Cuántos quedaron con la cantidad o el precio en 0: se ve en la cabeza del capítulo.
            const capEnCero=cuantosEnCero(todosDelCap);
            // Buscando se ven solo los que calzan, pero el número y las flechas
            // siguen siendo los de su sitio real en el capítulo.
            const capItems=buscaArmar?todosDelCap.filter(i=>coincideBusqueda(i)):todosDelCap;
            if(buscaArmar&&capItems.length===0) return null;
            // Las filas que se ven: los rubros y el título de cada subcapítulo.
            // Buscando, un subcapítulo sale solo si tiene algún rubro a la vista.
            const aLaVista=new Set(capItems.map(i=>i.id));
            const filasDelCap=partes.filas.filter(f=>f.tipo==="rubro"?aLaVista.has(f.item.id)
              :f.tipo==="sub"&&(!buscaArmar||capItems.some(i=>!i.extra&&subDe(i)===f.nombre)));
            const primerExtra=filasDelCap.find(f=>f.tipo==="rubro"&&f.extra)?.item.id;
            return(
              <Fragment key={cap.nombre}>
              {banda}
              <div id={`capitulo-${cap.orden}`}
                // SOLTAR ACÁ LO QUE VIENE DE OTRO PRESUPUESTO. Rubros sueltos
                // entran a este capítulo; un capítulo entero queda justo
                // después de este (o se suma a uno que se llame igual).
                onDragOver={e=>{ if(!loQueSeArrastra()||bloqueado||!puedeEditar) return; e.preventDefault(); e.dataTransfer.dropEffect="copy"; if(sobreCap!==cap.nombre) setSobreCap(cap.nombre); }}
                onDragLeave={e=>{ if(!e.currentTarget.contains(e.relatedTarget)) setSobreCap(null); }}
                onDrop={e=>{ const p=loQueSeArrastra(); setSobreCap(null); if(!p) return; e.preventDefault(); terminarArrastre();
                  if(p.tipo==="rubros") traerRubros(cap.nombre,p.rubros); else traerCapitulo(p.nombre,p.rubros,cap.nombre); }}
                style={{marginBottom:10,background:"#fff",border:sobreCap===cap.nombre?"2px dashed var(--brand)":"1px solid var(--border)",borderRadius:10,overflow:"hidden",scrollMarginTop:70}}>
                {sobreCap===cap.nombre&&(
                  <div style={{background:"var(--brand)",color:"#fff",fontSize:11.5,fontWeight:600,padding:"5px 14px"}}>
                    {loQueSeArrastra()?.tipo==="capitulo"
                      ? (capitulosActivos.some(c=>c.nombre===loQueSeArrastra()?.nombre) ? `Soltá: sus rubros se suman a ${loQueSeArrastra()?.nombre}` : `Soltá: el capítulo queda después de ${cap.nombre}`)
                      : `Soltá: ${loQueSeArrastra()?.rubros?.length===1?"el rubro entra":`los ${loQueSeArrastra()?.rubros?.length} rubros entran`} a ${cap.nombre}`}
                  </div>
                )}
                {/* Capítulo header */}
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:8,padding:"8px 14px",background:"var(--brand-soft)"}}>
                  <div style={{display:"flex",alignItems:"center",gap:8,flex:"1 1 320px",minWidth:0}}>
                    {/* Orden buttons */}
                    <div style={{display:"flex",flexDirection:"column",gap:1}}>
                      <button onClick={()=>moverCapitulo(cap.nombre,-1)} disabled={topeArriba}
                        style={{background:"none",border:"none",color:topeArriba?"var(--border)":"var(--muted)",cursor:topeArriba?"default":"pointer",fontSize:10,padding:"0 2px",lineHeight:1}}>▲</button>
                      <button onClick={()=>moverCapitulo(cap.nombre,1)} disabled={topeAbajo}
                        style={{background:"none",border:"none",color:topeAbajo?"var(--border)":"var(--muted)",cursor:topeAbajo?"default":"pointer",fontSize:10,padding:"0 2px",lineHeight:1}}>▼</button>
                    </div>
                    <span style={{fontSize:12,fontWeight:700,color:"var(--brand)",marginRight:2}}>{cap.orden}.</span>
                    {buscaArmar&&bloqueDe(cap.nombre)&&(
                      <span className="titulo-del-capitulo" style={{fontSize:11.5,fontWeight:600,color:"var(--ink-soft)",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",maxWidth:"40%"}}>{bloqueDe(cap.nombre)} ·</span>
                    )}
                    <input
                      // Su nombre solo: el título ya está en la banda de arriba, y se
                      // le conserva al cambiarlo (presupuestos/titulos.js).
                      defaultValue={sinTitulo(cap.nombre)}
                      onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur();if(e.key==="Escape"){e.currentTarget.value=sinTitulo(cap.nombre);e.currentTarget.blur();}}}
                      onBlur={async e=>{
                        const campo=e.currentTarget, antes=sinTitulo(cap.nombre), v=campo.value.trim();
                        if(!v||v===antes){campo.value=antes;return;}
                        // Cambia el nombre en sus rubros, en la lista guardada —si
                        // no, al volver a abrir el capítulo aparecía al final como
                        // nuevo y el nombre viejo seguía ahí, vacío— y en el
                        // cronograma. Uno repetido no entra: se dice abajo.
                        if(!(await renombrarCapitulo(cap.nombre,v))) campo.value=antes;
                      }}
                      title={cap.nombre}
                      style={{fontSize:13,fontWeight:700,color:"var(--brand)",background:"transparent",border:"none",borderBottom:"1.5px dashed var(--border)",outline:"none",flex:1,minWidth:0,width:"100%",fontFamily:"var(--font)"}}
                    />
                  </div>
                  {cartelDeTitulo(`capitulo:${cap.nombre}`)}
                  <div style={{display:"flex",alignItems:"center",gap:8,flexShrink:0,marginLeft:"auto"}}>
                    {capEnCero>0&&(
                      <span className="capitulo-con-ceros" title={`${capEnCero} ${capEnCero===1?"rubro":"rubros"} con la cantidad o el precio en 0`}
                        style={{display:"inline-flex",alignItems:"center",gap:4,fontSize:11,fontWeight:700,color:"var(--danger)",background:"#fff",border:"1px solid var(--danger-border)",borderRadius:10,padding:"1px 7px",whiteSpace:"nowrap"}}>
                        <span style={{width:7,height:7,borderRadius:"50%",background:"var(--danger)"}}/>{capEnCero} {capEnCero===1?"rubro":"rubros"} en 0
                      </span>
                    )}
                    {/* OPCIONAL: va debajo del total y no suma. Acá se lo incluye, o se pasa a opcional uno que suma. */}
                    {esOpcional(cap)&&<span className="capitulo-opcional" style={{fontSize:10.5,fontWeight:700,letterSpacing:.3,color:"var(--warning)",background:"var(--warning-soft)",border:"1px solid var(--warning-border)",borderRadius:10,padding:"1px 8px",whiteSpace:"nowrap"}}>OPCIONAL · no suma</span>}
                    {puedeEditar&&!bloqueado&&!buscaArmar&&(
                      <button className={esOpcional(cap)?"incluir-en-el-presupuesto":"pasar-a-opcionales"} onClick={()=>ponerOpcional(cap.nombre,!esOpcional(cap))}
                        title={esOpcional(cap)?"Sube al presupuesto y empieza a sumar en el total":"Va debajo del total, como extra opcional: deja de sumar"}
                        style={{background:"none",border:"none",padding:0,cursor:"pointer",fontFamily:"var(--font)",fontSize:11,color:"var(--brand)",textDecoration:"underline",whiteSpace:"nowrap"}}>
                        {esOpcional(cap)?"incluir en el presupuesto":"pasar a opcionales"}
                      </button>
                    )}
                    {/* LA PARTE EN EFECTIVO DEL CAPÍTULO, en porcentaje (Hernán, 9/12/2026).
                        Se guarda sola al salir de la casilla. Al lado, cuánta plata es.
                        Los opcionales también: cuenta en lo que costarían, no en el total. */}
                    {conEfectivo&&(puedeEditar&&!bloqueado&&!buscaArmar?(
                      <label className="efectivo-del-capitulo" title="Qué parte de este capítulo se paga en efectivo, sin IVA. Para todo el capítulo, 100. Si hay rubros marcados en efectivo, el porcentaje va sobre los demás. Es una referencia: lo real se ve en el control de obra."
                        style={{display:"inline-flex",alignItems:"center",gap:4,fontSize:11,color:pctEfectivo(cap)>0?"var(--ink)":"var(--muted)",whiteSpace:"nowrap"}}>
                        <span>efectivo</span>
                        <input key={`efectivo-${presupuestoActivo.id}-${cap.nombre}-${pctEfectivo(cap)}`} defaultValue={pctEfectivo(cap)||""} placeholder="0"
                          inputMode="decimal" aria-label={`Porcentaje en efectivo de ${cap.nombre}`}
                          onBlur={e=>ponerEfectivo(cap.nombre,e.target.value)} onKeyDown={e=>{if(e.key==="Enter")e.target.blur();}}
                          className="num-limpio" style={{width:42,background:"#fff",border:"1px solid var(--border)",borderRadius:6,padding:"1px 5px",fontSize:11.5,textAlign:"right",fontFamily:"var(--font)"}}/>
                        <span>%</span>
                      </label>
                    ):pctEfectivo(cap)>0&&(
                      <span className="efectivo-del-capitulo" style={{fontSize:11,color:"var(--ink-soft)",whiteSpace:"nowrap"}}>efectivo {porcentajeDice(pctEfectivo(cap))}</span>
                    ))}
                    {pagoDelCapitulo(cap.nombre)&&(
                      <span className="efectivo-en-plata" title={`En efectivo, sin IVA: ${comoSePaga(pagoDelCapitulo(cap.nombre))}`}
                        style={{fontSize:11.5,fontWeight:600,color:"var(--success)",whiteSpace:"nowrap",marginLeft:-4}}>= ${fmt(pagoDelCapitulo(cap.nombre).efectivo)}</span>
                    )}
                    {/* CON EL IVA EN CADA RUBRO, EL TOTAL DEL CAPÍTULO ES CON IVA (Hernán,
                        7/12/2026: «los valores totales y de resumen deben tener IVA»). */}
                    {capTotal>0&&!ivaRubros&&<span style={{fontSize:12,fontWeight:600,color:"var(--ink-soft)",whiteSpace:"nowrap"}}>${fmt(capTotal)}</span>}
                    {ivaRubros&&capTotal>0&&(
                      <span className="capitulo-con-iva" title="Lo que suma el capítulo, con el IVA de sus rubros"
                        style={{fontSize:12,fontWeight:600,color:"var(--ink-soft)",whiteSpace:"nowrap"}}>${fmt(ivaRubros.suma(todosDelCap).conIva)}<span style={{fontSize:10.5,fontWeight:400,color:"var(--muted)"}}> con IVA</span></span>
                    )}
                    {/* Cuánto pesa el capítulo en el costo directo (sin honorarios ni IVA). */}
                    {capTotal>0&&costoDirecto>0&&!esOpcional(cap)&&(
                      <span title="Peso del capítulo en el costo directo, sin honorarios ni IVA"
                        style={{fontSize:11,fontWeight:700,color:"var(--ink)",background:"#fff",border:"1px solid var(--border)",borderRadius:10,padding:"1px 7px",whiteSpace:"nowrap"}}>
                        {(capTotal/costoDirecto*100).toLocaleString("es-EC",{maximumFractionDigits:1})} %
                      </span>
                    )}
                    <div style={{display:"flex",alignItems:"center",gap:4,background:"var(--brand-soft)",border:"1px solid var(--border)",borderRadius:6,padding:"2px 6px"}}>
                      <span style={{fontSize:10,color:"var(--brand)"}}>Util%</span>
                      <input type="number" placeholder="0" min="0" max="100"
                        style={{width:40,background:"transparent",border:"none",outline:"none",fontSize:11,color:"var(--brand)",textAlign:"right"}}
                        onKeyDown={e=>{if(e.key==="Enter")aplicarUtilidadCapitulo(cap.nombre,Number(e.target.value));}}
                        onBlur={e=>{if(e.target.value)aplicarUtilidadCapitulo(cap.nombre,Number(e.target.value));}}/>
                    </div>
                    {/* MARCAR EL CAPÍTULO ENTERO. Pasar un capítulo viejo a uno
                        nuevo eran tantos toques como rubros tuviera. Buscando,
                        marca solo los que se ven. */}
                    {capItems.length>0&&(()=>{
                      const todos=capItems.every(i=>marcado(i.id));
                      return(
                        <button className="marcar-capitulo" onClick={()=>marcarVarios(capItems,!todos)}
                          title={todos?"Sacar de la selección los rubros de este capítulo":"Marcar todos los rubros de este capítulo, para moverlos juntos"}
                          style={{background:todos?"var(--brand)":"#fff",border:"1px solid var(--brand)",borderRadius:6,padding:"2px 8px",color:todos?"#fff":"var(--brand)",fontSize:11,cursor:"pointer",fontWeight:600,fontFamily:"inherit"}}>
                          <span aria-hidden="true" style={{display:"inline-block",width:9,height:9,boxSizing:"border-box",borderRadius:2,marginRight:5,verticalAlign:"-1px",
                            border:`1.5px solid ${todos?"#fff":"var(--brand)"}`,background:todos?"#fff":"transparent"}}/>
                          {todos?"Desmarcar":"Marcar todos"}
                        </button>
                      );
                    })()}
                    {/* LOS MARCADOS, A ESTE CAPÍTULO. Está en la cabeza y no en
                        una fila, así que sirve también en un capítulo vacío. */}
                    {moviendo.length>0&&!sumando&&(
                      <button className="mover-aca" onClick={async()=>{ const ms=moviendo, copia=copiando; setMoviendo([]);
                          if(copia) await duplicarRubros(ms,{capitulo:cap.nombre}); else await llevarRubrosAlCapitulo(ms,cap.nombre); }}
                        title={copiando
                          ? (moviendo.length===1?"Poner una copia del rubro marcado al final de este capítulo":`Poner una copia de los ${moviendo.length} rubros marcados al final de este capítulo`)
                          : (moviendo.length===1?"Poner el rubro marcado al final de este capítulo":`Poner los ${moviendo.length} rubros marcados al final de este capítulo`)}
                        style={{background:"var(--brand)",border:"none",borderRadius:6,padding:"3px 10px",color:"#fff",fontSize:11,cursor:"pointer",fontWeight:700,fontFamily:"inherit"}}>
                        {copiando?`Duplicar acá (${moviendo.length})`:`⇣ Mover acá (${moviendo.length})`}
                      </button>
                    )}
                    <button onClick={()=>{setModalRubro({capitulo:cap.nombre,modo:"bd"});setBusquedaRubro("");cargarBase();fetchCapitulosDB();}} style={{background:"var(--brand)",border:"none",borderRadius:6,padding:"3px 10px",color:"#fff",fontSize:11,cursor:"pointer",fontWeight:500}}>+ BD</button>
                    <button onClick={()=>{setModalRubro({capitulo:cap.nombre,modo:"manual"});setManualRubro({descripcion:"",unidad:"",cantidad:1,precio_unitario:0});}} style={{background:"var(--neutral-soft)",border:"1px solid var(--border)",borderRadius:6,padding:"3px 10px",color:"var(--ink-soft)",fontSize:11,cursor:"pointer"}}>+ Manual</button>
                    {/* UN SUBCAPÍTULO NUEVO (Hernán, 2/12/2026). Abre un renglón
                        acá abajo para escribirle el nombre; entra al final. */}
                    <button className="agregar-subcapitulo" onClick={()=>setSubNuevo(p=>p?.cap===cap.nombre?null:{cap:cap.nombre,nombre:""})}
                      title="Agregar un subcapítulo a este capítulo: sus rubros se numeran 1.1.1 y suman aparte"
                      style={{background:"#fff",border:"1px solid var(--brand)",borderRadius:6,padding:"3px 10px",color:"var(--brand)",fontSize:11,cursor:"pointer",fontWeight:600,fontFamily:"inherit"}}>+ Subcapítulo</button>
                    <button className="borrar-capitulo" title={todosDelCap.length?"Borrar el capítulo con sus rubros (pide confirmación)":"Borrar el capítulo"}
                      onClick={()=>todosDelCap.length?setCapPorBorrar(p=>p===cap.nombre?null:cap.nombre):eliminarCapitulo(cap.nombre)}
                      style={{background:"none",border:"none",color:"var(--danger)",fontSize:14,cursor:"pointer",padding:"0 2px"}}>✕</button>
                  </div>
                </div>
                {/* BORRAR EL CAPÍTULO ENTERO, CON CONFIRMACIÓN. El ✕ de un
                    capítulo con rubros no borra: abre este aviso, acá mismo,
                    con cuántos rubros se van y cuánto suman. Se cuentan TODOS
                    los del capítulo, también los que una búsqueda esconde. */}
                {capPorBorrar===cap.nombre&&todosDelCap.length>0&&(
                  <div className="confirmar-borrar-capitulo" role="alert"
                    style={{display:"flex",alignItems:"center",gap:10,flexWrap:"wrap",padding:"10px 14px",background:"var(--danger-soft)",
                      borderTop:"1px solid var(--danger-border)",borderBottom:"1px solid var(--danger-border)",fontSize:12.5,color:"var(--ink)"}}>
                    <span style={{flex:"1 1 280px",lineHeight:1.5}}>
                      ¿Borrar el capítulo <strong>{cap.nombre}</strong> con {todosDelCap.length===1?<strong>su rubro</strong>:<>sus <strong>{todosDelCap.length} rubros</strong></>}
                      {capTotal>0&&<> (${fmt(ivaRubros?ivaRubros.suma(todosDelCap).conIva:capTotal)}{ivaRubros?" con IVA":""})</>}? No se puede deshacer.
                    </span>
                    <button className="si-borrar-capitulo" onClick={()=>borrarCapituloEntero(cap.nombre)}
                      style={{background:"var(--danger)",border:"none",borderRadius:8,padding:"7px 14px",color:"#fff",fontSize:12.5,fontWeight:700,cursor:"pointer",fontFamily:"var(--font)"}}>
                      Sí, borrar el capítulo
                    </button>
                    <button className="no-borrar-capitulo" onClick={()=>setCapPorBorrar(null)}
                      style={{background:"#fff",border:"1px solid var(--border)",borderRadius:8,padding:"7px 14px",color:"var(--ink-soft)",fontSize:12.5,fontWeight:600,cursor:"pointer",fontFamily:"var(--font)"}}>
                      No, dejarlo
                    </button>
                  </div>
                )}
                {subNuevo?.cap===cap.nombre&&(
                  <div className="nombre-del-subcapitulo"
                    style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap",padding:"8px 14px",background:"var(--bg)",borderTop:"1px solid var(--border)",borderBottom:"1px solid var(--border)"}}>
                    <span style={{fontSize:12,color:"var(--ink-soft)"}}>Subcapítulo nuevo:</span>
                    <input autoFocus value={subNuevo.nombre} onChange={e=>setSubNuevo(p=>({...p,nombre:e.target.value}))}
                      onKeyDown={e=>{ if(e.key==="Enter") agregarSubcapitulo(cap.nombre,subNuevo.nombre); if(e.key==="Escape") setSubNuevo(null); }}
                      placeholder="Nombre del subcapítulo" style={{...iS,width:"auto",flex:"1 1 220px",padding:"6px 9px",fontSize:12.5}}/>
                    <button className="si-agregar-subcapitulo" disabled={!subNuevo.nombre.trim()} onClick={()=>agregarSubcapitulo(cap.nombre,subNuevo.nombre)}
                      style={{background:subNuevo.nombre.trim()?"var(--brand)":"var(--neutral-soft)",border:"none",borderRadius:8,padding:"7px 14px",
                        color:subNuevo.nombre.trim()?"#fff":"var(--muted)",fontSize:12.5,fontWeight:700,cursor:subNuevo.nombre.trim()?"pointer":"default",fontFamily:"var(--font)"}}>
                      Agregar
                    </button>
                    <button onClick={()=>setSubNuevo(null)} style={{background:"none",border:"none",color:"var(--muted)",cursor:"pointer",fontFamily:"inherit",fontSize:12}}>cancelar</button>
                  </div>
                )}
                {filasDelCap.length>0&&(
                  <div className="pres-tabla">
                  {/* Qué está pasando, mientras pasa. Un modo invisible —en el
                      que los botones de las filas hacen otra cosa— se nota
                      apretando el equivocado.
                      Va en TODOS los capítulos, no solo en el de origen: los
                      marcados pueden ir a cualquier otro, y el aviso tiene que
                      estar donde uno va a soltarlos. */}
                  {moviendo.length > 0 && (
                    <div style={{fontSize:11.5,color:"var(--brand)",background:"var(--brand-soft)",borderRadius:7,
                      padding:"6px 10px",marginBottom:6,display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
                      {sumando ? <span>
                        Sumando las cantidades de <strong>{moviendo.length===1 ? moviendo[0].descripcion?.slice(0,50) : `${moviendo.length} rubros`}</strong>.
                        {" "}Tocá <strong>sumar acá</strong> en la fila del rubro que las recibe: abajo, al pie, sale la cuenta antes de hacerla. Los marcados no cambian.
                      </span> : <span>
                        {copiando?"Duplicando":"Moviendo"} <strong>{moviendo.length===1
                          ? moviendo[0].descripcion?.slice(0,50)
                          : `${moviendo.length} rubros`}</strong>. Tocá <strong>acá</strong> en la fila donde {copiando?(moviendo.length===1?"va la copia":"van las copias"):"van"}, o{" "}
                        <strong>{copiando?"Duplicar acá":"Mover acá"}</strong> en el título del capítulo o de un subcapítulo —puede ser otro, y puede estar vacío—.
                        {" "}Abajo, al pie, se elige si se mueven o se duplican.
                      </span>}
                      <button onClick={()=>setMoviendo([])} style={{background:"none",border:"none",color:"var(--muted)",
                        cursor:"pointer",fontFamily:"inherit",fontSize:11}}>cancelar</button>
                    </div>
                  )}

                  {/* PONER LOS MARCADOS EN UNA ETAPA.
                      Aprovecha la misma selección que mover: se marcan los
                      rubros con su casilla y se les pone etapa de una. Etiquetarlos de a
                      uno en un presupuesto de ciento sesenta renglones es lo
                      que hace que nadie use la función. */}
                  {moviendo.length > 0 && (
                    <div style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap",marginBottom:6}}>
                      <span style={{fontSize:11.5,color:"var(--ink-soft)"}}>…o ponelos en una etapa:</span>
                      <input list="etapas-del-presupuesto" value={etapaNueva}
                        onChange={e=>setEtapaNueva(e.target.value)}
                        onKeyDown={e=>{ if(e.key==="Enter") ponerEnEtapa(); }}
                        placeholder="Ej: Etapa 1 - obra gris"
                        style={{...iS,width:230,padding:"5px 9px",fontSize:11.5}}/>
                      <datalist id="etapas-del-presupuesto">
                        {etapasUsadas(items).map(e=><option key={e} value={e}/>)}
                      </datalist>
                      <button onClick={ponerEnEtapa} disabled={!etapaNueva.trim()}
                        style={{background:etapaNueva.trim()?"var(--brand)":"var(--neutral-soft)",border:"none",borderRadius:7,
                          padding:"5px 11px",color:etapaNueva.trim()?"#fff":"var(--muted)",fontSize:11.5,fontWeight:600,
                          cursor:etapaNueva.trim()?"pointer":"default",fontFamily:"var(--font)"}}>
                        Poner en etapa
                      </button>
                      <button onClick={()=>ponerEnEtapa(null)}
                        style={{background:"none",border:"none",color:"var(--muted)",cursor:"pointer",
                          fontFamily:"inherit",fontSize:11}}>sacarles la etapa</button>
                      <span style={{fontSize:11.5,color:"var(--ink-soft)",marginLeft:6}}>…o</span>
                      <button onClick={()=>ponerEnExtras(moviendo.map(x=>x.id),true)}
                        style={{background:"#fff",border:"1px solid var(--brand)",borderRadius:7,padding:"4px 10px",
                          color:"var(--brand)",fontSize:11.5,fontWeight:600,cursor:"pointer",fontFamily:"var(--font)"}}>
                        Pasar a extras
                      </button>
                      <button onClick={()=>ponerEnExtras(moviendo.map(x=>x.id),false)}
                        style={{background:"none",border:"none",color:"var(--muted)",cursor:"pointer",
                          fontFamily:"inherit",fontSize:11}}>sacarlos de extras</button>
                      <span style={{fontSize:11.5,color:"var(--ink-soft)",marginLeft:6}}>…o</span>
                      <button onClick={marcarNoCotiza}
                        style={{background:"#fff",border:"1px solid var(--border)",borderRadius:7,padding:"4px 10px",
                          color:"var(--ink-soft)",fontSize:11.5,fontWeight:600,cursor:"pointer",fontFamily:"var(--font)"}}>
                        No se cotizan
                      </button>
                    </div>
                  )}
                  {/* LA TABLA SCROLLEA DE LADO, NO SE APRIETA. Las columnas de números son
      fijas (732 px entre todas) y la descripción se llevaba lo que sobraba:
      a 860 de ancho eran 128 px, y los rubros se leían cortados. Ahora la
      tabla pide 1060 y en una pantalla angosta se desplaza, que es lo que
      hace cualquier planilla. */}
                  <div style={{overflowX:"auto"}}>
                  <table style={{width:"100%",minWidth:(ivaRubros?1274:1060)+(colEf?108:0),borderCollapse:"collapse",fontSize:12,tableLayout:"fixed"}}>
                    <colgroup>
                      {/* 70 no alcanzaba, y 112 tampoco: con un número de
                          cinco dígitos —11.15— y el "acá" visible el contenido
                          pide 109, y se montaba sobre la descripción. Medido
                          en el navegador con el peor caso, no estimado. */}
                      <col style={{width:134}}/><col/><col style={{width:64}}/><col style={{width:104}}/>
                      <col style={{width:96}}/><col style={{width:70}}/><col style={{width:112}}/><col style={{width:118}}/>
                      {/* Lo que va en efectivo, y el IVA en cada rubro: al lado del total. */}
                      {colEf&&<col style={{width:108}}/>}
                      {ivaRubros&&<><col style={{width:96}}/><col style={{width:118}}/></>}
                      <col style={{width:74}}/>
                    </colgroup>
                    <thead><tr style={{background:"var(--bg)"}}>
                      {[["N°","left"],["Descripción","left"],["Unidad","left"],["Cantidad","right"],["P.Base","right"],["Util%","right"],["P.Final","right"],["Total","right"],
                        ...(colEf?[["En efectivo","right"]]:[]),
                        ...(ivaRubros?[[`IVA ${ivaRubros.tasa.toLocaleString("es-EC",{maximumFractionDigits:2})} %`,"right"],["Total con IVA","right"]]:[]),["",""]].map(([h,al])=>(
                        <th key={h||"x"} style={{padding:"6px 8px",textAlign:al||"left",fontSize:10,color:"var(--ink-soft)",fontWeight:600,borderBottom:"1px solid var(--border)"}}>{h}</th>
                      ))}
                    </tr></thead>
                    <tbody>
                      {filasDelCap.map(f=>{
                      // EL TÍTULO DE UN SUBCAPÍTULO (Hernán, 2/12/2026): su
                      // número, su nombre —se cambia acá mismo—, lo que suma, y
                      // desde dónde se le agregan rubros o se le traen los
                      // marcados. Las flechas lo mueven con todos sus rubros.
                      if(f.tipo==="sub") return(
                        <tr key={`sub-${f.nombre}`} className="fila-subcapitulo" style={{background:"var(--bg)",borderTop:"1.5px solid var(--border)",borderBottom:"1px solid var(--border)"}}>
                          <td style={{padding:"5px 6px",whiteSpace:"nowrap"}}>
                            <div style={{display:"flex",alignItems:"center",gap:4}}>
                              <div style={{display:"flex",flexDirection:"column",flexShrink:0}}>
                                <button onClick={()=>moverSubcapitulo(cap.nombre,f.nombre,-1)} disabled={f.primero||!!buscaArmar} title="Subir el subcapítulo con sus rubros"
                                  style={{background:"none",border:"none",padding:"0 2px",lineHeight:1,fontSize:9,cursor:f.primero?"default":"pointer",color:f.primero?"var(--border)":"var(--brand)"}}>▲</button>
                                <button onClick={()=>moverSubcapitulo(cap.nombre,f.nombre,1)} disabled={f.ultimo||!!buscaArmar} title="Bajar el subcapítulo con sus rubros"
                                  style={{background:"none",border:"none",padding:"0 2px",lineHeight:1,fontSize:9,cursor:f.ultimo?"default":"pointer",color:f.ultimo?"var(--border)":"var(--brand)"}}>▼</button>
                              </div>
                              <span className="numero-del-subcapitulo" style={{fontSize:12,fontWeight:700,color:"var(--brand)"}}>{f.numero}</span>
                            </div>
                          </td>
                          <td colSpan={6} style={{padding:"4px 4px"}}>
                            <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
                              <input key={f.nombre} defaultValue={f.nombre} title={f.nombre}
                                onKeyDown={e=>{ if(e.key==="Enter") e.target.blur(); }}
                                onBlur={async e=>{ const campo=e.target; if(campo.value.trim()===f.nombre) return; const ok=await renombrarSubcapitulo(cap.nombre,f.nombre,campo.value); if(!ok) campo.value=f.nombre; }}
                                style={{flex:"1 1 200px",minWidth:0,fontSize:12.5,fontWeight:700,color:"var(--brand)",background:"transparent",border:"none",borderBottom:"1.5px dashed var(--border)",outline:"none",fontFamily:"var(--font)"}}/>
                              {f.rubros===0&&<span style={{fontSize:11,color:"var(--muted)"}}>sin rubros</span>}
                              {moviendo.length>0&&!sumando&&(
                                <button className="mover-al-subcapitulo" onClick={async()=>{ const ms=moviendo, copia=copiando; setMoviendo([]);
                                    if(copia) await duplicarRubros(ms,{capitulo:cap.nombre,sub:f.nombre}); else await llevarRubrosAlCapitulo(ms,cap.nombre,f.nombre); }}
                                  title={copiando
                                    ? (moviendo.length===1?"Poner una copia del rubro marcado al final de este subcapítulo":`Poner una copia de los ${moviendo.length} rubros marcados al final de este subcapítulo`)
                                    : (moviendo.length===1?"Poner el rubro marcado al final de este subcapítulo":`Poner los ${moviendo.length} rubros marcados al final de este subcapítulo`)}
                                  style={{background:"var(--brand)",border:"none",borderRadius:6,padding:"3px 10px",color:"#fff",fontSize:11,cursor:"pointer",fontWeight:700,fontFamily:"inherit"}}>
                                  {copiando?`Duplicar acá (${moviendo.length})`:`⇣ Mover acá (${moviendo.length})`}
                                </button>
                              )}
                              <button className="rubro-al-subcapitulo" onClick={()=>{setModalRubro({capitulo:cap.nombre,modo:"bd",subcapitulo:f.nombre});setBusquedaRubro("");cargarBase();fetchCapitulosDB();}}
                                style={{background:"var(--brand)",border:"none",borderRadius:6,padding:"3px 10px",color:"#fff",fontSize:11,cursor:"pointer",fontWeight:500}}>+ BD</button>
                              <button className="rubro-a-mano-al-subcapitulo" onClick={()=>{setModalRubro({capitulo:cap.nombre,modo:"manual",subcapitulo:f.nombre});setManualRubro({descripcion:"",unidad:"",cantidad:1,precio_unitario:0});}}
                                style={{background:"var(--neutral-soft)",border:"1px solid var(--border)",borderRadius:6,padding:"3px 10px",color:"var(--ink-soft)",fontSize:11,cursor:"pointer"}}>+ Manual</button>
                            </div>
                          </td>
                          <td className="subtotal-del-subcapitulo" style={{padding:"5px 8px",fontSize:12,fontWeight:700,color:"var(--brand)",textAlign:"right",whiteSpace:"nowrap"}}>{f.rubros>0?`$${fmt(f.subtotal)}`:"—"}</td>
                          {colEf&&<td className="efectivo-del-subcapitulo" style={{padding:"5px 8px",fontSize:12,fontWeight:700,color:"var(--success)",textAlign:"right",whiteSpace:"nowrap"}}>{f.rubros>0?`$${fmt(efectivoDe(todosDelCap.filter(i=>!i.extra&&subDe(i)===f.nombre)))}`:"—"}</td>}
                          {/* Con el IVA en cada rubro, el subcapítulo dice también lo suyo. */}
                          {ivaRubros&&(()=>{const x=ivaRubros.suma(todosDelCap.filter(i=>!i.extra&&subDe(i)===f.nombre));return(<>
                            <td style={{padding:"5px 8px",fontSize:12,fontWeight:700,color:"var(--brand)",textAlign:"right",whiteSpace:"nowrap"}}>{f.rubros>0?`$${fmt(x.iva)}`:"—"}</td>
                            <td style={{padding:"5px 8px",fontSize:12,fontWeight:700,color:"var(--brand)",textAlign:"right",whiteSpace:"nowrap"}}>{f.rubros>0?`$${fmt(x.conIva)}`:"—"}</td>
                          </>);})()}
                          <td style={{padding:"5px 4px",textAlign:"center"}}>
                            {/* Saca el título, no los rubros: quedan sueltos en el capítulo. */}
                            <button className="quitar-subcapitulo" onClick={()=>quitarSubcapitulo(cap.nombre,f.nombre)}
                              title="Sacar el subcapítulo. Sus rubros no se borran: quedan sueltos en el capítulo."
                              style={{background:"none",border:"none",color:"var(--muted)",cursor:"pointer",fontSize:14,padding:0}}>✕</button>
                          </td>
                        </tr>
                      );
                      const item=f.item;
                      // El subcapítulo de extras empieza en el primero que lo es.
                      const abreExtras=item.id===primerExtra;
                      const enCero=loQueEstaEnCero(item);
                      return(
                        <Fragment key={item.id}>
                        {abreExtras&&(
                          <tr style={{background:"var(--bg)",borderTop:"1.5px solid var(--border)"}}>
                            <td colSpan={7} style={{padding:"6px 8px",fontSize:11,fontWeight:700,color:"var(--brand)",letterSpacing:.3}}>EXTRAS <span style={{fontWeight:400,color:"var(--muted)",letterSpacing:0}}>· suman aparte de lo pedido</span></td>
                            <td style={{padding:"6px 8px",fontSize:12,fontWeight:700,color:"var(--brand)",textAlign:"right",whiteSpace:"nowrap"}}>${fmt(capExtras)}</td>
                            {colEf&&<td style={{padding:"6px 8px",fontSize:12,fontWeight:700,color:"var(--success)",textAlign:"right",whiteSpace:"nowrap"}}>${fmt(efectivoDe(todosDelCap.filter(i=>i.extra)))}</td>}
                            {ivaRubros&&(()=>{const x=ivaRubros.suma(todosDelCap.filter(i=>i.extra));return(<>
                              <td style={{padding:"6px 8px",fontSize:12,fontWeight:700,color:"var(--brand)",textAlign:"right",whiteSpace:"nowrap"}}>${fmt(x.iva)}</td>
                              <td style={{padding:"6px 8px",fontSize:12,fontWeight:700,color:"var(--brand)",textAlign:"right",whiteSpace:"nowrap"}}>${fmt(x.conIva)}</td>
                            </>);})()}
                            <td/>
                          </tr>
                        )}
                        <tr id={`rubro-${item.id}`} className={recien[item.id]?"rubro-recien":undefined} data-recien={recien[item.id]||undefined}
                          style={{borderBottom:"1px solid var(--neutral-soft)",
                          // Marcado para mover o duplicar, en verde; recién
                          // agregado, movido o duplicado, en ámbar.
                          background: marcado(item.id) ? "var(--brand-soft)" : recien[item.id] ? "var(--warning-soft)" : undefined}}>
                          <td style={{padding:"5px 6px",color:"var(--muted)",fontSize:11,whiteSpace:"nowrap",fontWeight:500,overflow:"hidden",
                            boxShadow:recien[item.id]?"inset 4px 0 0 var(--warning)":undefined}}>
                            <div style={{display:"flex",alignItems:"center",gap:3,minWidth:0}}>
                              <div style={{display:"flex",flexDirection:"column",flexShrink:0}}>
                                {/* Hasta el borde de su grupo: los sueltos, su subcapítulo o los extras. */}
                                <button onClick={()=>moverRubro(item,-1)} disabled={f.primero} title="Subir uno"
                                  style={{background:"none",border:"none",padding:"0 2px",lineHeight:1,fontSize:9,cursor:f.primero?"default":"pointer",color:f.primero?"var(--border)":"var(--muted)"}}>▲</button>
                                <button onClick={()=>moverRubro(item,1)} disabled={f.ultimo} title="Bajar uno"
                                  style={{background:"none",border:"none",padding:"0 2px",lineHeight:1,fontSize:9,cursor:f.ultimo?"default":"pointer",color:f.ultimo?"var(--border)":"var(--muted)"}}>▼</button>
                              </div>
                              {/* MARCAR Y SOLTAR, Y SE PUEDEN MARCAR VARIOS.
                                  La casilla está SIEMPRE: antes, apenas se marcaba
                                  uno, las demás filas la cambiaban por "acá"
                                  y ya no había cómo marcar un segundo. Por eso
                                  solo dejaba mover de a uno.
                                  Ahora marcar y soltar son dos cosas distintas
                                  y conviven: la casilla suma o saca de la selección,
                                  y "acá" —que solo aparece mientras hay algo
                                  marcado— es el destino. */}
                              {/* UN CUADRADO, COMO UNA CASILLA (Hernán,
                                  2/12/2026: «que sea de un cuadrado tipo
                                  checkbox sin check»). Vacío, sin marcar;
                                  lleno, marcado. Sin el ✓ adentro: al lado
                                  está el ✓ de «listo», y dos se confunden. */}
                              <button className="marcar-rubro" onClick={()=>marcar(item)} aria-pressed={marcado(item.id)}
                                aria-label={marcado(item.id)?"Sacarlo de la selección":"Marcar el rubro"}
                                title={marcado(item.id)?"Sacarlo de la selección":"Marcarlo para moverlo o duplicarlo. Podés marcar varios, de cualquier capítulo."}
                                // El cuadrado mide 15. Alrededor lleva 3 más
                                // que no se ven y también se tocan: con el
                                // dedo, en el iPad, uno de 15 solo se erra.
                                style={{background:"none",border:"none",padding:3,margin:-3,flexShrink:0,cursor:"pointer",display:"inline-flex",lineHeight:0}}>
                                <span aria-hidden="true" style={{display:"block",width:15,height:15,boxSizing:"border-box",borderRadius:3,
                                  border:`1.5px solid ${marcado(item.id)?"var(--brand)":"var(--ink-soft)"}`,
                                  background:marcado(item.id)?"var(--brand)":"#fff"}}/>
                              </button>
                              {/* Al duplicar, «acá» está también en las filas
                                  marcadas: la copia puede ir junto a su original. */}
                              {sumando && moviendo.length > 0 && !marcado(item.id) && (
                                <button className="sumar-aca" aria-pressed={sumarEn?.id===item.id} onClick={()=>setSumarEn({id:item.id,numero:f.numero})}
                                  title="Sumarle a este rubro las cantidades de los marcados. Abajo sale la cuenta antes de hacerla."
                                  style={{background:sumarEn?.id===item.id?"var(--brand)":"#fff",color:sumarEn?.id===item.id?"#fff":"var(--brand)",border:"1.5px solid var(--brand)",borderRadius:5,
                                    padding:"0 5px",fontSize:9.5,fontWeight:700,cursor:"pointer",fontFamily:"inherit",flexShrink:0,whiteSpace:"nowrap"}}>
                                  sumar acá
                                </button>
                              )}
                              {!sumando && moviendo.length > 0 && (copiando || !marcado(item.id)) && (
                                <button className="soltar-aca" onClick={async()=>{ const ms=moviendo, copia=copiando; setMoviendo([]);
                                    if(copia) await duplicarRubros(ms,{encimaDe:item}); else await moverRubrosJuntoA(ms,item); }}
                                  title={copiando
                                    ? (moviendo.length===1 ? `Poner una copia de «${moviendo[0].descripcion?.slice(0,40)}» acá` : `Poner una copia de los ${moviendo.length} marcados acá`)
                                    : moviendo.length===1
                                    ? `Poner «${moviendo[0].descripcion?.slice(0,40)}» acá`
                                    : `Poner los ${moviendo.length} marcados acá`}
                                  style={{background:"var(--brand)",color:"#fff",border:"none",borderRadius:5,
                                    padding:"1px 5px",fontSize:9.5,fontWeight:700,cursor:"pointer",fontFamily:"inherit",flexShrink:0}}>
                                  acá
                                </button>
                              )}
                              <span className="numero-del-rubro" style={{flexShrink:0}}>{f.numero}</span>
                              {/* LISTO O NO, CON UNA MARCA QUE SE LEE.
                                  Era una casilla del navegador: vacía no dice
                                  "falta", dice nada —y en una lista de cuarenta
                                  filas, cuarenta casillas vacías no se
                                  distinguen de cuarenta sin revisar—. Un ✓ y
                                  una ✗ se leen de corrido. */}
                              <button onClick={()=>actualizarItemMulti(item.id,{listo:!item.listo})}
                                title={item.listo?"Listo. Tocá para volver a marcarlo en proceso.":"Todavía en proceso. Tocá cuando esté listo."}
                                style={{background:"none",border:"none",padding:"0 2px",cursor:"pointer",fontFamily:"inherit",
                                  fontSize:12,fontWeight:700,lineHeight:1,flexShrink:0,
                                  // La cruz en rojo: lo que falta tiene que
                                  // saltar en una lista de cuarenta renglones.
                                  color:item.listo?"var(--success)":"var(--danger)"}}>
                                {item.listo?"✓":"✗"}
                              </button>
                            </div>
                          </td>
                          <td style={{padding:"3px 4px"}}>
                            <div style={{display:"flex",alignItems:"flex-start",gap:5,minWidth:0}}>
                              {/* EL PUNTO ROJO: la cantidad o el precio está en 0, y el
                                  rubro no suma. El campo que falta queda en rojo también. */}
                              {enCero.length>0&&(
                                <span className="rubro-en-cero" role="img" title={avisoDeCero(enCero)} aria-label={avisoDeCero(enCero)}
                                  style={{flexShrink:0,width:8,height:8,borderRadius:"50%",background:"var(--danger)",marginTop:5}}/>
                              )}
                              {/* EN QUÉ ETAPA QUEDÓ ESTE RUBRO.
                                  Solo si el presupuesto se cobra por etapas: en
                                  uno normal sería una columna de guiones.
                                  Marca el que NO tiene etapa también —y en
                                  gris, que se lee como "falta"—: un rubro sin
                                  etapa en un presupuesto por etapas no se
                                  cobra en ninguna, y es el error que recién se
                                  descubre cuando el cliente suma. */}
                              {hayEtapas&&(
                                <span title={item.etapa?`${item.etapa} · se cambia en la pestaña Etapas`:"Sin etapa: no entra en ningún subtotal. Se pone en la pestaña Etapas."}
                                  style={{flexShrink:0,marginTop:1,fontSize:9.5,fontWeight:700,letterSpacing:.2,
                                    padding:"1px 5px",borderRadius:5,lineHeight:1.5,
                                    color:colorDeEtapa(item.etapa).texto,background:colorDeEtapa(item.etapa).fondo,
                                    border:item.etapa?"none":"1px dashed var(--border)"}}>
                                  {etiquetaDeEtapa(item.etapa)||"sin"}
                                </span>
                              )}
                              {/* RECIÉN LLEGADO: nuevo, movido o copia. La
                                  marca se va con el siguiente toque en
                                  cualquier lado de la pantalla. */}
                              {recien[item.id]&&(
                                <span className="recien-llegado"
                                  title="Lo último que se agregó, se movió o se duplicó. La marca se va con el siguiente toque."
                                  style={{flexShrink:0,marginTop:1,fontSize:9.5,fontWeight:700,letterSpacing:.3,padding:"1px 6px",borderRadius:5,lineHeight:1.5,
                                    color:"#fff",background:"var(--warning)",fontFamily:"var(--font)"}}>
                                  {ETIQUETA_DE_RECIEN[recien[item.id]]}
                                </span>
                              )}
                              <div style={{flex:1,minWidth:0}}>
                            <CampoTexto valor={item.descripcion} multilinea titulo="Toca para editar la descripción"
                              onGuardar={v=>actualizarItemMulti(item.id,{descripcion:v})}
                              style={{color:"var(--ink)",fontSize:12,lineHeight:1.35}}/>
                            {/* DE QUÉ PROVEEDOR ES EL COSTO (Hernán, 28/11/2026: «que en
                                notas se diga cuál es el proveedor»). Debajo del rubro,
                                pero aparte de su nota: la nota sale en el PDF del
                                cliente y esto no (proveedorDelRubro.js). */}
                            {notaDelProveedor(item)&&(
                              <div className="de-quien-es-el-costo" title={renglonDelProveedor(item)}
                                style={{display:"inline-flex",alignItems:"center",gap:4,margin:"3px 4px 1px",padding:"2px 7px",borderRadius:6,
                                  background:"var(--brand-soft)",border:"1px solid var(--border)",fontSize:11,color:"var(--brand)",lineHeight:1.35,maxWidth:"100%"}}>
                                <span style={{overflowWrap:"anywhere"}}>{notaDelProveedor(item)}</span>
                              </div>
                            )}
                            {/* CUÁL QUEDÓ cuando el Excel y FOREMAN no coincidían (Hernán,
                                28/11/2026: «siempre con una nota de cuál se eligió abajo
                                del rubro»). Interna, como la del proveedor. */}
                            {item.fuente_nota&&(
                              <div className="nota-de-la-version" title="Solo lo ve el equipo: no sale en el PDF del cliente."
                                style={{display:"flex",alignItems:"flex-start",gap:4,margin:"3px 4px 1px",padding:"2px 7px",borderRadius:6,
                                  background:"var(--neutral-soft)",border:"1px solid var(--border)",fontSize:11,color:"var(--ink-soft)",lineHeight:1.35}}>
                                <span style={{flexShrink:0}}>↻</span><span style={{overflowWrap:"anywhere"}}>{item.fuente_nota}</span>
                              </div>
                            )}
                            {/* Lo que hay que advertir de este rubro: que es
                                aproximado, que falta el estudio, que la cotización
                                no llegó. Se escribe a mano, no hay lista. */}
                            <div style={{display:"flex",alignItems:"flex-start",gap:4,flexWrap:"wrap"}}>
                              <NotaDeRubro item={item} onGuardar={v=>actualizarItemMulti(item.id,{nota:v})}/>
                              {/* Pasarlo a los extras del capítulo, o devolverlo. */}
                              <button onClick={()=>ponerEnExtras([item.id],!item.extra)}
                                title={item.extra?"Devolverlo a lo pedido":"Pasarlo a los extras de este capítulo"}
                                style={{background:"none",border:"none",padding:"1px 4px",fontSize:10,color:item.extra?"var(--brand)":"var(--muted)",cursor:"pointer",fontFamily:"var(--font)"}}>
                                {item.extra?"← sacar de extras":"→ extras"}
                              </button>
                              {/* EL RUBRO ENTERO EN EFECTIVO, sin IVA (Hernán, 9/12/2026). También
                                  en los opcionales. Solo con la parte en efectivo prendida. */}
                              {conEfectivo&&<button className="rubro-en-efectivo" aria-pressed={esEnEfectivo(item)} onClick={()=>ponerRubroEnEfectivo(item.id,!esEnEfectivo(item))}
                                title={esEnEfectivo(item)?"Este rubro se paga entero en efectivo, sin IVA. Tocá para volverlo a factura.":"Marcar este rubro para pagarlo entero en efectivo, sin IVA"}
                                style={esEnEfectivo(item)
                                  ?{background:"var(--success)",border:"1px solid var(--success)",borderRadius:20,padding:"0 7px",fontSize:10,fontWeight:700,color:"#fff",cursor:"pointer",fontFamily:"var(--font)"}
                                  :{background:"none",border:"none",padding:"1px 4px",fontSize:10,color:"var(--muted)",cursor:"pointer",fontFamily:"var(--font)"}}>
                                {esEnEfectivo(item)?"✓ en efectivo":"$ efectivo"}
                              </button>}
                            </div>
                              </div>
                            </div>
                          </td>
                          <td style={{padding:"3px 4px"}}>
                            <SelectorUnidad valor={item.unidad} onCambiar={v=>actualizarItemMulti(item.id,{unidad:v})}/>
                          </td>
                          <td style={{padding:"5px 8px"}}>
                            <input type="number" className={`num-limpio${enCero.includes("cantidad")?" cantidad-en-cero":""}`} value={item.cantidad} onChange={e=>actualizarItem(item.id,"cantidad",e.target.value)}
                              style={{width:"100%",boxSizing:"border-box",background:enCero.includes("cantidad")?"var(--danger-soft)":"var(--bg)",border:`1px solid ${enCero.includes("cantidad")?"var(--danger-border)":"var(--border)"}`,borderRadius:6,padding:"4px 6px",fontSize:12,textAlign:"right"}}/>
                          </td>
                          <td style={{padding:"5px 6px"}}>
                            {/* La base es la referencia —el costo o el precio original— y no se
                                escribe a mano: queda fija hasta que se elige un precio de la
                                base de rubros. Cambiar el precio final no la mueve. */}
                            <div style={{display:"flex",alignItems:"center",justifyContent:"flex-end",gap:4}}>
                              <span style={{color:"var(--muted)",fontSize:11,whiteSpace:"nowrap"}}
                                title={item.cotizacion_proveedor?`Costo de ${item.cotizacion_proveedor}${item.cotizacion_renglon?` · «${item.cotizacion_renglon}»`:""}`:undefined}>
                                {Number(item.precio_base)>0||Number(item.precio_unitario)>0?`$${fmt(Number(item.precio_base)>0?item.precio_base:item.precio_unitario)}`:"—"}
                              </span>
                              <button onClick={()=>abrirPreciosDeRubro(item)} title="Elegir un precio de la base de rubros"
                                style={{background:"none",border:"1px solid var(--border)",borderRadius:5,padding:"2px 3px",cursor:"pointer",color:"var(--ink-soft)",display:"flex",flexShrink:0}}>
                                <Database size={11}/>
                              </button>
                            </div>
                            {/* De quién es este costo se dice debajo de la descripción
                                del rubro (proveedorDelRubro.js). */}
                          </td>
                          <td style={{padding:"5px 8px"}}>
                            <input type="number" className="num-limpio" value={Math.round((Number(item.utilidad_pct)||0)*100)/100}
                              onChange={e=>{
                                const pct=Number(e.target.value);
                                const base=item.precio_base||item.precio_unitario;
                                const nuevo=centavos(Number(base)*(1+pct/100));
                                actualizarItemMulti(item.id,{utilidad_pct:pct,precio_unitario:nuevo,precio_base:base});
                              }}
                              style={{width:"100%",boxSizing:"border-box",background:"var(--brand-soft)",border:"1px solid var(--border)",borderRadius:6,padding:"4px 6px",fontSize:12,textAlign:"right"}}/>
                          </td>
                          <td style={{padding:"5px 8px"}}>
                            {/* CAMBIAR EL PRECIO A MANO ES UN AJUSTE, NO UNA UTILIDAD
                                (Hernán, 2/12/2026; la regla está en precioYUtilidad.js).
                                Antes, el precio viejo quedaba de base y la diferencia
                                se anotaba en Util%: de ahí salían los «342 %» que
                                después viajaban a otros presupuestos. Ahora la base se
                                mueve con el precio y Util% queda como estaba. Solo
                                sobre el costo de una cotización la diferencia es
                                margen, y ahí se ve mientras se escribe. */}
                            <CampoPrecio valor={item.precio_unitario}
                              onFoco={()=>{ precioAlEntrar.current[item.id]=centavos(item.precio_unitario); }}
                              onCambio={v=>{
                                const base=Number(item.precio_base);
                                if(baseEsCosto(item)&&base>0) actualizarItemMulti(item.id,{precio_unitario:v,utilidad_pct:margenSobre(v,base)});
                                else actualizarItemMulti(item.id,{precio_unitario:v});
                              }}
                              onSalir={v=>{
                                // La base se acomoda al salir, no tecla por tecla: si no, el
                                // "5" de "50" quedaba como base. Y solo si el precio cambió:
                                // entrar y salir de la casilla no toca nada.
                                const antes=precioAlEntrar.current[item.id];
                                delete precioAlEntrar.current[item.id];
                                const actual=itemsRef.current.find(i=>i.id===item.id)||item;
                                if(antes!==undefined&&v!==antes) actualizarItemMulti(item.id,alCambiarElPrecio(actual,v));
                                else if(v!==Number(actual.precio_unitario)) actualizarItemMulti(item.id,baseEsCosto(actual)&&Number(actual.precio_base)>0?alCambiarElPrecio(actual,v):{precio_unitario:v});
                              }}
                              style={{width:"100%",boxSizing:"border-box",background:enCero.includes("precio")?"var(--danger-soft)":"var(--bg)",border:`1px solid ${enCero.includes("precio")?"var(--danger-border)":"var(--border)"}`,borderRadius:6,padding:"4px 6px",fontSize:12,textAlign:"right"}}/>
                          </td>
                          <td style={{padding:"5px 8px",fontWeight:600,color:"var(--ink)",whiteSpace:"nowrap",textAlign:"right"}}>${fmt(item.total)}</td>
                          {colEf&&(()=>{
                            // EL PORCENTAJE EN EFECTIVO DEL RUBRO (Hernán, 9/12/2026:
                            // «quiero poner en porcentaje no en monto»). En gris, el
                            // del capítulo; en verde, el que se le escribió (100 si
                            // va entero, con «✓ en efectivo»). Se borra y vuelve al
                            // del capítulo. Debajo, lo que da en plata.
                            const ef=Math.round((Number(pagoG.de(item))||0)*100)/100, propio=pctPropio(item), delCap=pctEfectivo(cap);
                            return(
                              <td className="efectivo-del-rubro" style={{padding:"5px 8px",textAlign:"right"}}>
                                <span style={{display:"inline-flex",alignItems:"center",gap:3}}>
                                  <input key={`ef-${item.id}-${propio??"cap"}-${delCap}`} type="text" inputMode="decimal"
                                    className="num-limpio" defaultValue={propio!=null?porcentajeDice(propio).replace(" %",""):""} placeholder={delCap>0?porcentajeDice(delCap).replace(" %",""):"0"}
                                    aria-label={`Porcentaje en efectivo: ${item.descripcion||"rubro"}`}
                                    disabled={!puedeEditar||bloqueado}
                                    title={propio!=null
                                      ?"Porcentaje en efectivo de este rubro, escrito a mano. Borralo para que siga el del capítulo."
                                      :delCap>0?"Sigue el porcentaje en efectivo del capítulo. Escribí otro para este rubro.":"Escribí qué porcentaje de este rubro se paga en efectivo, sin IVA."}
                                    onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur();}}
                                    onBlur={e=>ponerPctEnEfectivo(item,e.target.value)}
                                    style={{width:52,boxSizing:"border-box",background:propio!=null?"var(--success-soft)":"var(--bg)",
                                      border:`1px solid ${propio!=null?"var(--success)":"var(--border)"}`,borderRadius:6,padding:"4px 6px",fontSize:12,textAlign:"right",
                                      color:propio!=null?"var(--ink)":"var(--muted)",fontWeight:propio!=null?600:400,fontFamily:"var(--font)"}}/>
                                  <span style={{fontSize:11,color:"var(--muted)"}}>%</span>
                                </span>
                                <div className="efectivo-del-rubro-monto" style={{fontSize:10.5,color:ef?"var(--ink-soft)":"var(--muted)",marginTop:2,whiteSpace:"nowrap"}}>{ef?`$${fmt(ef)}`:"—"}</div>
                              </td>
                            );
                          })()}
                          {ivaRubros&&<>
                            <td className="iva-del-rubro" style={{padding:"5px 8px",color:"var(--ink-soft)",whiteSpace:"nowrap",textAlign:"right"}}>${fmt(ivaRubros.de(item).iva)}</td>
                            <td className="total-con-iva" style={{padding:"5px 8px",fontWeight:600,color:"var(--ink)",whiteSpace:"nowrap",textAlign:"right"}}>${fmt(ivaRubros.de(item).conIva)}</td>
                          </>}
                          <td style={{padding:"5px 4px",textAlign:"center",whiteSpace:"nowrap"}}>
                            {/* DUPLICAR: la copia queda justo debajo (Hernán,
                                2/12/2026). Para ponerla en otro lado, se marca
                                el rubro y se elige «Duplicar» al pie.
                                Va SEPARADO del ✕: el ✕ borra sin preguntar, y
                                dos botones chicos pegados, con el dedo, son
                                un rubro borrado por querer copiarlo. */}
                            <button className="duplicar-rubro" onClick={()=>duplicarRubros([item],{debajoDe:item})}
                              title="Duplicar este rubro: la copia queda justo debajo" aria-label="Duplicar este rubro"
                              style={{background:"none",border:"none",color:"var(--ink-soft)",cursor:"pointer",padding:"4px 5px",marginRight:12,verticalAlign:"middle",display:"inline-flex"}}>
                              <Copy size={14}/>
                            </button>
                            <button onClick={()=>eliminarItem(item.id)} style={{background:"none",border:"none",color:"var(--danger)",cursor:"pointer",fontSize:14,padding:0,verticalAlign:"middle"}}>✕</button>
                          </td>
                        </tr>
                        </Fragment>
                      );})}
                    </tbody>
                  </table>
                  </div>
                  </div>
                )}
                {/* LOS EXTRAS DEL CAPÍTULO. Rubros que no estaban en lo pedido:
                    van debajo, con su propio subtotal, y suman aparte. El botón
                    está en todos los capítulos, tengan extras o no. */}
                {!buscaArmar&&(
                  <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,flexWrap:"wrap",padding:"7px 14px",borderTop:"1px dashed var(--border)"}}>
                    <span style={{fontSize:11,color:"var(--muted)"}}>
                      {hayExtras?<>Extras del capítulo: <strong className="extras-del-capitulo" style={{color:"var(--ink-soft)"}}>${fmt(ivaRubros?ivaRubros.suma(todosDelCap.filter(i=>i.extra)).conIva:capExtras)}</strong>{ivaRubros?" con IVA":""}, aparte de lo pedido.</>:"Sin extras en este capítulo."}
                    </span>
                    <button onClick={()=>{setModalRubro({capitulo:cap.nombre,modo:"manual",extra:true});setManualRubro({descripcion:"",unidad:"",cantidad:1,precio_unitario:0});}}
                      style={{background:"#fff",border:"1px solid var(--brand)",borderRadius:6,padding:"4px 11px",color:"var(--brand)",fontSize:11.5,fontWeight:600,cursor:"pointer",fontFamily:"var(--font)"}}>
                      + Agregar extra
                    </button>
                  </div>
                )}
              </div>
              </Fragment>
            );
          })}

          {/* Agregar capítulo */}
          <div id="agregar-capitulo" style={{marginBottom:16}}>
            {!showAddCap?(
              <button onClick={()=>abrirAgregarCapitulo()} style={{width:"100%",background:"#fff",border:"1.5px dashed var(--border)",borderRadius:10,padding:"10px",color:"var(--muted)",fontSize:13,cursor:"pointer"}}>
                + Agregar capítulo
              </button>
            ):(
              <div style={{background:"#fff",border:"1.5px solid var(--brand)",borderRadius:10,padding:14}}>
                {/* EN QUÉ TÍTULO GENERAL NACE. Sale si el presupuesto tiene títulos o
                    si se está creando uno: sin títulos, el cuadro es el de siempre. */}
                {(titulosQueHay.length>0||tituloElegido===TITULO_NUEVO)&&(
                  <div className="titulo-del-capitulo-nuevo" style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap",marginBottom:10}}>
                    <span style={{fontSize:12,fontWeight:600,color:"var(--ink-soft)"}}>Título general:</span>
                    <select value={tituloElegido} onChange={e=>{setTituloDelNuevo(e.target.value);setAvisoTitulo(null);}}
                      aria-label="Título general del capítulo nuevo" style={{...iS,width:"auto",flex:"0 1 260px"}}>
                      {titulosQueHay.map(t=><option key={t} value={t}>{t}</option>)}
                      <option value="">Sin título (Otros)</option>
                      <option value={TITULO_NUEVO}>+ Título nuevo…</option>
                    </select>
                    {tituloElegido===TITULO_NUEVO&&(
                      <input className="titulo-nuevo" autoFocus value={tituloEscrito} onChange={e=>setTituloEscrito(e.target.value)}
                        placeholder="Nombre del título nuevo (ej: Obras exteriores)" style={{...iS,width:"auto",flex:"1 1 220px"}}/>
                    )}
                    {tituloElegido===TITULO_NUEVO&&(
                      <span style={{flex:"1 1 100%",fontSize:11.5,color:"var(--muted)"}}>Un título nace con su primer capítulo: elegilo o escribilo acá abajo.</span>
                    )}
                  </div>
                )}
                <div style={{fontSize:12,fontWeight:600,color:"var(--ink-soft)",marginBottom:8}}>Selecciona de la base de datos o escribe uno nuevo:</div>
                <div style={{display:"flex",flexWrap:"wrap",gap:5,marginBottom:12,maxHeight:120,overflowY:"auto"}}>
                  {capitulosDB.filter(c=>!capitulosActivos.find(ca=>ca.nombre===c)).map(c=>(
                    <button key={c} onClick={()=>agregarCapitulo(c)}
                      style={{background:"var(--bg)",border:"1px solid var(--border)",borderRadius:20,padding:"4px 12px",fontSize:11,color:"var(--ink-soft)",cursor:"pointer"}}
                      onMouseEnter={e=>{e.currentTarget.style.background="var(--brand-soft)";e.currentTarget.style.borderColor="var(--brand)";e.currentTarget.style.color="var(--brand)";}}
                      onMouseLeave={e=>{e.currentTarget.style.background="var(--bg)";e.currentTarget.style.borderColor="var(--border)";e.currentTarget.style.color="var(--ink-soft)";}}>
                      {c}
                    </button>
                  ))}
                </div>
                <div style={{display:"flex",gap:8}}>
                  <input value={nuevoCapitulo} onChange={e=>setNuevoCapitulo(e.target.value)}
                    onKeyDown={e=>e.key==="Enter"&&agregarCapitulo(nuevoCapitulo)}
                    placeholder="O escribe capítulo nuevo (ej: Piscina, Generador...)" style={{...iS,flex:1}}/>
                  <button onClick={()=>agregarCapitulo(nuevoCapitulo)} disabled={!nuevoCapitulo.trim()}
                    style={{background:nuevoCapitulo.trim()?"var(--brand)":"var(--neutral-soft)",border:"none",borderRadius:8,padding:"9px 14px",color:nuevoCapitulo.trim()?"#fff":"var(--muted)",fontSize:12,fontWeight:600,cursor:nuevoCapitulo.trim()?"pointer":"default",whiteSpace:"nowrap"}}>Agregar</button>
                  <button onClick={()=>{setShowAddCap(false);setNuevoCapitulo("");setTituloDelNuevo(null);setTituloEscrito("");setAvisoTitulo(null);}} style={{background:"var(--neutral-soft)",border:"none",borderRadius:8,padding:"9px 10px",color:"var(--ink-soft)",fontSize:12,cursor:"pointer"}}>×</button>
                </div>
                {avisoDe("nuevo")&&<div style={{display:"flex",marginTop:8}}>{cartelDeTitulo("nuevo")}</div>}
              </div>
            )}
          </div>

          {/* LOS QUE NO SE COTIZAN, JUNTOS. Se marcan con la nota "NO
              COTIZA" en su fila; acá se ven todos y se escribe el porqué de
              cada uno, que es lo que sale al pie del documento. */}
          <NoSeCotizan
            items={items.filter(esNoCotiza).sort((a,b)=>
              ((capitulosActivos.find(c=>c.nombre===a.capitulo)?.orden||999)-(capitulosActivos.find(c=>c.nombre===b.capitulo)?.orden||999))||(a.orden-b.orden))}
            onMotivo={(item,motivo)=>actualizarItemMulti(item.id,{nota:motivo?`NO COTIZA - ${motivo}`:"NO COTIZA"})}
            onQuitar={item=>actualizarItemMulti(item.id,{nota:motivoNoCotiza(item.nota)||null})}
            onPrecioCero={item=>actualizarItemMulti(item.id,{precio_unitario:0})}/>

          </>}

          {/* Totales */}
          {items.length>0&&(
            <div style={{background:"#fff",border:"1px solid var(--border)",borderRadius:10,padding:16}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"6px 0",borderBottom:"1px solid var(--neutral-soft)",fontSize:13,color:"var(--ink-soft)"}}>
                {/* Con el IVA en cada rubro, al pie no se suma nada: cada línea ya lo trae. */}
                <span>Subtotal <span style={{fontSize:11,color:"var(--muted)"}}>· {ivaRubros?"rubros con IVA":"costo directo"}</span></span><span className="subtotal-del-pie">${fmt(ivaRubros?ivaRubros.conIva:presupuestoActivo.subtotal)}</span>
              </div>
              <EditorHonorarios lista={lineasHonorarios(presupuestoActivo)} subtotal={presupuestoActivo.subtotal}
                onCambiar={guardarHonorarios} onPasarACapitulo={honorariosACapitulo}
                conIva={ivaRubros?{tasa:ivaRubros.tasa,lineas:ivaRubros.honorarios}:null}/>
              {/* CON UNA PARTE EN EFECTIVO (Hernán, 9/12/2026: «dos totales, uno de los
                  valores más IVA y otro de los valores sin IVA… y un gran total»).
                  Antes del IVA se dice sobre cuánto se calcula: lo que va con factura. */}
              {totPago&&!ivaRubros&&(
                <div className="pie-con-factura" style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"6px 0",borderBottom:"1px solid var(--neutral-soft)",fontSize:13,color:"var(--ink-soft)"}}>
                  <span>Con factura <span style={{fontSize:11,color:"var(--muted)"}}>· sin la parte en efectivo</span></span><span>${fmt(totPago.facturado)}</span>
                </div>
              )}
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"6px 0",borderBottom:"1px solid var(--neutral-soft)",fontSize:13,color:"var(--ink-soft)"}}>
                <div style={{display:"flex",alignItems:"center",gap:6}}>
                  <span>IVA</span>
                  <input type="number" defaultValue={presupuestoActivo.iva_pct||12}
                    key={`iva-${presupuestoActivo.id}`}
                    onBlur={async e=>{
                      const pct=Number(e.target.value);
                      await supabase.from("presupuestos").update({iva_pct:pct}).eq("id",presupuestoActivo.id);
                      recalcTotales(items, {iva_pct:pct});
                    }}
                    className="num-limpio" style={{width:64,background:"var(--bg)",border:"1px solid var(--border)",borderRadius:6,padding:"2px 6px",fontSize:12,textAlign:"right"}}/>
                  <span style={{fontSize:11}}>%</span>
                  {/* DÓNDE SE VE EL IVA. Al final, como siempre, o en cada
                      rubro: dos columnas al lado del total. El número de la
                      derecha no cambia con esto. */}
                  {selectorDeIva("pie")}
                </div>
                {ivaRubros
                  ? <span className="iva-ya-incluido" style={{fontSize:11.5,color:"var(--muted)"}}>ya está en cada rubro</span>
                  : <span>${fmt(presupuestoActivo.iva_monto)}</span>}
              </div>
              {avisoIva&&<div role="alert" style={{fontSize:11.5,color:"var(--danger)",padding:"4px 0"}}>{avisoIva}</div>}
              {totPago&&renglonesDePago(totPago).filter(r=>r.k==="totalFactura"||r.k==="efectivo").map(r=>(
                <div key={r.k} className={`pie-${r.k==="efectivo"?"en-efectivo":"total-con-factura"}`}
                  style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"6px 0",borderBottom:"1px solid var(--neutral-soft)",fontSize:13,fontWeight:600,color:"var(--ink)"}}>
                  <span>{r.etiqueta}</span><span>${fmt(r.monto)}</span>
                </div>
              ))}
              <div className="pie-total" style={{display:"flex",justifyContent:"space-between",padding:"10px 0 0",fontSize:16,fontWeight:700,color:"var(--ink)"}}>
                <span>{totPago?"GRAN TOTAL":"TOTAL"}</span><span style={{color:"var(--brand)"}}>${fmt(presupuestoActivo.total)}</span>
              </div>
              {totPago&&<div className="nota-del-efectivo" style={{fontSize:11,color:"var(--muted)",lineHeight:1.45,paddingTop:6}}>{NOTA_REFERENCIAL}</div>}

              {/* POR ETAPAS, si el presupuesto se cobra así.
                  Una obra grande casi nunca se contrata entera: se cierra la
                  etapa uno y la dos queda para cuando el cliente decida
                  seguir. Hoy eso se resolvía haciendo DOS presupuestos, y ahí
                  los rubros se duplican y los precios se desfasan entre los
                  dos archivos. Con una etiqueta por rubro es uno solo, leído
                  de las dos maneras.

                  Solo aparece con dos o más etapas: con una, un desglose no
                  dice nada que el total no diga. */}
              {tieneEtapas(items)&&(
                <div style={{marginTop:12,paddingTop:10,borderTop:"1px dashed var(--border)"}}>
                  <div style={{fontSize:10,fontWeight:700,letterSpacing:0.4,color:"var(--muted)",marginBottom:6}}>
                    POR ETAPAS · {ivaRubros?"con IVA":"costo directo"}
                  </div>
                  {subtotalesPorEtapa(items, ivaRubros?(i=>ivaRubros.de(i).conIva):undefined).map(e=>(
                    <div key={e.etapa} style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",
                      gap:10,padding:"3px 0",fontSize:12.5,
                      color:e.sinEtapa?"var(--warning)":"var(--ink)"}}>
                      <span style={{minWidth:0,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>
                        {e.etapa}
                        <span style={{color:"var(--muted)",fontSize:11}}> · {e.rubros} {e.rubros===1?"rubro":"rubros"}</span>
                      </span>
                      <span style={{fontWeight:600,whiteSpace:"nowrap"}}>${fmt(e.total)}</span>
                    </div>
                  ))}
                  {subtotalesPorEtapa(items).some(e=>e.sinEtapa)&&(
                    <div style={{fontSize:10.5,color:"var(--muted)",marginTop:4,lineHeight:1.45}}>
                      Lo que está <strong>{SIN_ETAPA.toLowerCase()}</strong> todavía no se asignó a ninguna.
                      Marcá los rubros con su casilla y ponelos en una.
                    </div>
                  )}
                </div>
              )}
              {/* Información general: el costo directo por m², para vender. */}
              <div style={{marginTop:12,paddingTop:10,borderTop:"1px dashed var(--border)",display:"flex",alignItems:"center",gap:10,flexWrap:"wrap",fontSize:12,color:"var(--ink-soft)"}}>
                <span style={{fontSize:10,fontWeight:700,letterSpacing:0.4,color:"var(--muted)"}}>INFORMACIÓN GENERAL</span>
                <label style={{display:"flex",alignItems:"center",gap:6}}>
                  Área
                  <input type="number" className="num-limpio" key={`area-${presupuestoActivo.id}`} defaultValue={presupuestoActivo.area_m2||""} placeholder="0"
                    onBlur={e=>guardarArea(e.target.value)}
                    style={{width:80,background:"var(--bg)",border:"1px solid var(--border)",borderRadius:6,padding:"3px 6px",fontSize:12,textAlign:"right"}}/>
                  m²
                </label>
                {Number(presupuestoActivo.area_m2)>0&&costoDirecto>0?(
                  <span style={{marginLeft:"auto"}}>Costo directo por m² <span style={{fontSize:11,color:"var(--muted)"}}>(sin honorarios ni IVA)</span> <strong style={{color:"var(--ink)",fontSize:14}}>${fmt(costoDirecto/Number(presupuestoActivo.area_m2))}/m²</strong></span>
                ):(
                  <span style={{marginLeft:"auto",fontSize:11,color:"var(--muted)"}}>Pon los m² del proyecto para ver el costo directo por m².</span>
                )}
              </div>
            </div>
          )}
          {/* EXTRAS OPCIONALES (Hernán, 7 y 8/12/2026): capítulos debajo del total, que no suman
              «por si el cliente desea agregar esos extras». Funcionan igual que los demás.
              Solo en la vista de armar, que es donde se dibujan los capítulos: en Etapas y
              en Revisar no hay con qué dibujarlos (`dibujarCapitulo` nace con la lista de arriba). */}
          {modoDetalle==="armar"&&dibujarCapitulo&&<>
          {conOpcionales&&(
            <div className="extras-opcionales" style={{margin:"22px 0 8px",padding:"10px 14px",background:"var(--warning-soft)",border:"1px solid var(--warning-border)",borderRadius:10}}>
              <div style={{fontSize:12.5,fontWeight:700,letterSpacing:.3,color:"var(--warning)"}}>EXTRAS OPCIONALES <span style={{fontWeight:600,letterSpacing:0}}>· no suman al total</span></div>
              <div style={{fontSize:11.5,color:"var(--ink-soft)",marginTop:2}}>Capítulos que el cliente puede agregar. No entran al total ni bajan a la obra hasta que toques «incluir en el presupuesto». Al exportar elegís si salen.</div>
            </div>
          )}
          {capitulosActivos.filter(esOpcional).map(dibujarCapitulo)}
          {conOpcionales&&!buscaArmar&&(()=>{
            // CUÁNTO SERÍAN SI EL CLIENTE LOS AGREGA: con los mismos honorarios e IVA del presupuesto.
            const v=valorDeOpcionales(items,capitulosActivos,{...presupuestoActivo,iva_pct:presupuestoActivo.iva_pct??12});
            const linea={display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,padding:"5px 0",fontSize:13,color:"var(--ink-soft)"};
            return (
              <div className="valor-de-opcionales" style={{background:"#fff",border:"1px dashed var(--warning-border)",borderRadius:10,padding:"10px 16px",marginBottom:12}}>
                <div style={linea}><span>Extras opcionales <span style={{fontSize:11,color:"var(--muted)"}}>· {v.rubros} {v.rubros===1?"rubro":"rubros"}, costo directo</span></span><span className="subtotal-de-opcionales">${fmt(v.subtotal)}</span></div>
                {v.honorarios.map((h,k)=><div key={k} style={linea}><span>{etiquetaHonorario(h)}</span><span>${fmt(h.monto)}</span></div>)}
                {/* CON UNA PARTE EN EFECTIVO, partido como el presupuesto (Hernán, 9/12/2026). */}
                {v.pago.hay?renglonesDePago(v).filter(r=>r.k!=="total").map(r=>(
                  <div key={r.k} className={`opcionales-${r.k==="efectivo"?"en-efectivo":r.k==="totalFactura"?"total-con-factura":r.k}`}
                    style={{...linea,...(r.k==="efectivo"?{color:"var(--success)",fontWeight:600}:r.k==="totalFactura"?{color:"var(--ink)",fontWeight:600}:{})}}>
                    <span>{r.k==="factura"?<>Con factura <span style={{fontSize:11,color:"var(--muted)"}}>· sin la parte en efectivo</span></>:r.etiqueta}</span><span>${fmt(r.monto)}</span>
                  </div>
                )):<div style={linea}><span>IVA {v.iva_pct} %</span><span>${fmt(v.iva)}</span></div>}
                <div style={{...linea,borderTop:"1px solid var(--neutral-soft)",fontWeight:700,color:"var(--ink)"}}><span>Si el cliente los agrega todos</span><span className="total-de-opcionales">${fmt(v.total)}</span></div>
                <div style={{fontSize:11,color:"var(--muted)"}}>No está sumado en el total del presupuesto.</div>
              </div>
            );
          })()}
          {puedeEditar&&!bloqueado&&!buscaArmar&&(
            <div className="agregar-capitulo-opcional" style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap",margin:conOpcionales?"0 0 16px":"14px 0 16px"}}>
              <input className="nombre-del-opcional" value={nuevoOpcional} onChange={e=>setNuevoOpcional(e.target.value)} placeholder="Capítulo de extras opcionales: va debajo del total y no suma"
                onKeyDown={e=>{ if(e.key==="Enter"){ e.preventDefault(); agregarCapituloOpcional(nuevoOpcional); } }}
                style={{flex:"1 1 260px",minWidth:0,background:"#fff",border:"1px solid var(--border)",borderRadius:7,padding:"7px 10px",fontSize:12.5,fontFamily:"var(--font)"}}/>
              <button type="button" className="mas-capitulo-opcional" onClick={()=>agregarCapituloOpcional(nuevoOpcional)} disabled={!nuevoOpcional.trim()}
                style={{background:"#fff",border:"1px solid var(--brand)",borderRadius:7,padding:"7px 12px",color:"var(--brand)",fontSize:12,fontWeight:600,cursor:nuevoOpcional.trim()?"pointer":"default",opacity:nuevoOpcional.trim()?1:.5,fontFamily:"var(--font)"}}>
                + Capítulo opcional
              </button>
              {cartelDeTitulo("opcional")}
            </div>
          )}
          </>}
          </fieldset>
        </div>
      )}

      {/* BASE DE RUBROS */}
      {subVista==="baseDatos"&&puedeBD&&<BaseRubros puede={puede}/>}

      {/* ALIMENTAR BD */}
      {subVista==="alimentarBD"&&puedeBD&&(
        <div>
          <div style={{background:"#fff",border:"1.5px solid var(--border)",borderRadius:12,padding:18,marginBottom:16}}>
            <div style={{fontSize:14,fontWeight:600,color:"var(--brand)",marginBottom:6}}>🤖 NOVA — Alimentar base de datos</div>
            <div style={{fontSize:12,color:"var(--ink-soft)",marginBottom:14}}>Sube presupuestos anteriores o cotizaciones. NOVA extrae capítulos y rubros. Los capítulos nuevos quedan disponibles para futuros presupuestos.</div>
            <button onClick={()=>fileBDRef.current?.click()} disabled={uploadingBD}
              style={{background:"var(--brand)",border:"none",borderRadius:8,padding:"10px 18px",color:"#fff",fontSize:13,fontWeight:600,cursor:"pointer"}}>
              {uploadingBD?"🤖 NOVA analizando...":"📤 Subir archivo"}
            </button>
            <input ref={fileBDRef} type="file" accept="image/*,.pdf,.xlsx,.xls" onChange={leerParaBD} style={{display:"none"}}/>
          </div>
          {bdResult&&!bdResult.error&&(
            <div style={{background:"#fff",border:"1px solid var(--border)",borderRadius:12,padding:18}}>
              <div style={{fontSize:14,fontWeight:600,color:"var(--ink)",marginBottom:12}}>✓ NOVA analizó el archivo — revisa y edita antes de guardar</div>

              {/* Metadata */}
              <div style={{display:"grid",gridTemplateColumns:"2fr 1fr",gap:10,marginBottom:12}}>
                <div><label style={{fontSize:11,color:"var(--ink-soft)",display:"block",marginBottom:4}}>Proyecto o referencia</label>
                  <input value={bdMeta.proveedor} onChange={e=>setBdMeta(p=>({...p,proveedor:e.target.value}))} placeholder="Ej. Casa Fowler, proforma de pisos" style={iS}/></div>
                <div><label style={{fontSize:11,color:"var(--ink-soft)",display:"block",marginBottom:4}}>Año del presupuesto</label>
                  <input value={bdMeta.fecha} onChange={e=>setBdMeta(p=>({...p,fecha:e.target.value}))} placeholder="2025" style={iS}/></div>
              </div>
              {bdLectura?.origen?.tipo==="recordado"&&<div style={{fontSize:11,color:"var(--success)",marginBottom:10}}>Formato reconocido: se leyó igual que "{bdLectura.origen.archivo}".</div>}

              {/* Cuando el mapa de columnas no reproducía los totales del
                  Excel, se corrigió solo. Decirlo es parte de poder confiar:
                  una corrección silenciosa es indistinguible de un error. */}
              {bdResult.corregido && (
                <div style={{fontSize:11,color:"var(--success)",background:"var(--brand-soft)",borderRadius:8,padding:"7px 10px",marginBottom:10,lineHeight:1.5}}>
                  Las columnas no cuadraban y se corrigieron solas: {bdResult.corregido.cambios.join(" · ")}.
                  Ahora cantidad × precio da el total en {bdResult.corregido.cuadran} de {bdResult.corregido.de} filas.
                </div>
              )}

              {/* Cuando la lectura no encontró los capítulos, todos los rubros
                  salen en "SIN CAPÍTULO". Pasa cuando el Excel los trae en una
                  columna que no se reconoció —o que se confundió con la de
                  códigos—. En vez de obligar a corregir cien filas a mano, se
                  elige la columna y se vuelve a leer. */}
              {bdLectura && bdRubros.length > 0 && bdRubros.filter(r => !r.capitulo || r.capitulo === "SIN CAPÍTULO").length > bdRubros.length * 0.5 && (
                <div style={{background:"var(--warning-soft)",border:"1px solid var(--warning-border)",borderRadius:8,padding:"10px 12px",marginBottom:12}}>
                  <div style={{fontSize:12,fontWeight:700,color:"var(--warning)",marginBottom:4}}>
                    Los rubros salieron sin capítulo
                  </div>
                  <div style={{fontSize:11.5,color:"var(--ink-soft)",lineHeight:1.5,marginBottom:7}}>
                    Si el Excel trae el capítulo en una columna, decí cuál y se vuelve a leer. Si los trae como títulos
                    entre los rubros, dejalo en "ninguna" y corregilos abajo.
                  </div>
                  <select value={bdLectura.mapa?.col_capitulo ?? ""} onChange={e => releerConCapitulo(e.target.value)}
                    style={{...iS, background:"#fff"}}>
                    <option value="">El capítulo no está en una columna</option>
                    {columnasDelExcel(bdLectura).map(c => (
                      <option key={c.i} value={c.i}>Columna {c.letra} — {c.ejemplo}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Alimentar la base se queda con los precios y tira el resto. El
                  armado —qué rubros, en qué capítulos, con qué cantidades— es
                  medio día de trabajo de alguien, y guardado sirve de punto de
                  partida para el próximo presupuesto parecido. */}
              <label style={{display:"flex",alignItems:"flex-start",gap:8,background:"var(--bg)",borderRadius:8,padding:"9px 11px",marginBottom:12,cursor:"pointer"}}>
                <input type="checkbox" checked={guardarReferencia} onChange={e=>setGuardarReferencia(e.target.checked)} style={{marginTop:2}}/>
                <span style={{fontSize:12,color:"var(--ink-soft)",lineHeight:1.5}}>
                  <strong style={{color:"var(--ink)"}}>Guardar también como presupuesto de referencia</strong><br/>
                  Queda archivado en <strong>Pasados</strong> en formato FOREMAN —con sus {bdRubros.length} rubros,
                  sus capítulos en orden y sus totales—, así que se abre, se exporta y se duplica como cualquier otro.
                  El próximo presupuesto parecido arranca de ahí en vez de una hoja vacía.
                </span>
              </label>
              <PreguntasNova rubros={bdRubros} respuestas={bdPreguntas} onCambiar={setBdPreguntas} sugerencia={bdSugerencia} clientes={clientes} proveedores={proveedores} cargos={bdResult.cargos||[]}/>

              {/* Capítulos detectados */}
              {bdResult.capitulos?.length>0&&(
                <div style={{marginBottom:12}}>
                  <div style={{fontSize:11,fontWeight:600,color:"var(--ink-soft)",marginBottom:6}}>Capítulos detectados:</div>
                  <div style={{display:"flex",flexWrap:"wrap",gap:5}}>
                    {bdResult.capitulos.map((c,i)=>(
                      <span key={i} style={{background:capitulosDB.includes(c)?"var(--neutral-soft)":"var(--brand-soft)",border:`1px solid ${capitulosDB.includes(c)?"var(--border)":"var(--border)"}`,borderRadius:20,padding:"2px 10px",fontSize:11,color:capitulosDB.includes(c)?"var(--ink-soft)":"var(--brand)"}}>
                        {c}{!capitulosDB.includes(c)&&" ✨ nuevo"}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Rubros editables */}
              <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:6,flexWrap:"wrap"}}>
                <div style={{fontSize:11,fontWeight:600,color:"var(--ink-soft)",flex:1,minWidth:180}}>
                  {bdRubros.length} rubros — edita o elimina antes de guardar:
                </div>
                {/* El capítulo casi siempre está escrito una sola vez, arriba de
                    su bloque: lo de abajo hereda. Un clic hace lo que en Excel
                    se hace arrastrando, en vez de escribirlo cien veces. */}
                {bdRubros.some(r=>!r.capitulo||r.capitulo==="SIN CAPÍTULO") && (
                  <button onClick={()=>{
                    let ultimo="";
                    setBdRubros(prev=>prev.map(r=>{
                      const suyo=(r.capitulo||"").trim();
                      if (suyo && suyo!=="SIN CAPÍTULO") { ultimo=suyo; return r; }
                      return ultimo ? {...r,capitulo:ultimo} : r;
                    }));
                  }}
                    style={{border:"1px solid var(--border)",background:"#fff",borderRadius:14,padding:"3px 10px",fontSize:11,fontWeight:600,color:"var(--ink-soft)",cursor:"pointer",fontFamily:"var(--font)",whiteSpace:"nowrap"}}>
                    ↓ Rellenar capítulos hacia abajo
                  </button>
                )}
              </div>
              <div style={{maxHeight:300,overflowY:"auto",marginBottom:12,border:"1px solid var(--neutral-soft)",borderRadius:8}}>
                {bdRubros.map((r,i)=>(
                  <div key={i} style={{display:"grid",gridTemplateColumns:"2fr 1.5fr 0.7fr 0.8fr auto",gap:6,padding:"6px 8px",borderBottom:"1px solid var(--bg)",alignItems:"center"}}>
                    <input value={r.descripcion} onChange={e=>setBdRubros(prev=>prev.map((x,j)=>j===i?{...x,descripcion:e.target.value}:x))}
                      style={{fontSize:11,border:"1px solid var(--border)",borderRadius:4,padding:"3px 6px",color:"var(--ink)",background:"var(--bg)",outline:"none"}}/>
                    <input value={r.capitulo||""} onChange={e=>setBdRubros(prev=>prev.map((x,j)=>j===i?{...x,capitulo:e.target.value}:x))}
                      style={{fontSize:11,border:"1px solid var(--border)",borderRadius:4,padding:"3px 6px",color:"var(--ink-soft)",background:"var(--bg)",outline:"none"}} placeholder="Capítulo"/>
                    <input value={r.unidad||""} onChange={e=>setBdRubros(prev=>prev.map((x,j)=>j===i?{...x,unidad:e.target.value}:x))}
                      style={{fontSize:11,border:"1px solid var(--border)",borderRadius:4,padding:"3px 6px",color:"var(--ink-soft)",background:"var(--bg)",outline:"none"}} placeholder="m²"/>
                    <input type="number" value={r.precio_unitario||""} onChange={e=>setBdRubros(prev=>prev.map((x,j)=>j===i?{...x,precio_unitario:e.target.value}:x))}
                      style={{fontSize:11,border:"1px solid var(--border)",borderRadius:4,padding:"3px 6px",color:"var(--brand)",fontWeight:600,background:"var(--bg)",outline:"none",textAlign:"right"}}/>
                    <button onClick={()=>setBdRubros(prev=>prev.filter((_,j)=>j!==i))}
                      style={{background:"none",border:"none",color:"var(--danger)",cursor:"pointer",fontSize:14,padding:"0 4px"}}>✕</button>
                  </div>
                ))}
              </div>

              <div style={{fontSize:11,color:"var(--muted)",marginBottom:12}}>
                Columnas: Descripción · Capítulo · Unidad · Precio unitario · Eliminar
              </div>

              <div style={{display:"flex",gap:8}}>
                <button onClick={()=>{setBdResult(null);setBdRubros([]);}} style={{flex:1,background:"var(--neutral-soft)",border:"none",borderRadius:8,padding:10,color:"var(--ink-soft)",fontSize:12,cursor:"pointer"}}>Cancelar</button>
                {(()=>{ const falta=faltanRespuestas(bdPreguntas,bdRubros); const listo=bdRubros.length&&!falta.length&&!guardandoBD; return (
                <button onClick={guardarEnBD} disabled={!listo}
                  style={{flex:2,background:listo?"var(--brand)":"var(--neutral-soft)",border:"none",borderRadius:8,padding:10,color:listo?"#fff":"var(--muted)",fontSize:13,fontWeight:600,cursor:listo?"pointer":"default"}}>
                  {guardandoBD?"Guardando...":falta.length?"Responde las preguntas de NOVA para guardar":`✓ Guardar ${bdRubros.length} rubros en base de datos`}
                </button>); })()}
              </div>
            </div>
          )}
          {bdResult?.error&&<div style={{color:"var(--danger)",fontSize:13,padding:12,background:"var(--danger-soft)",borderRadius:8}}>{bdResult.error}</div>}
        </div>
      )}

      {verTraer&&presupuestoActivo&&(
        <TraerDeOtro actualId={presupuestoActivo.id} presupuestos={presupuestos}
          capitulosDestino={capitulosActivos}
          onTraerRubros={traerRubros} onTraerCapitulo={(n,r)=>traerCapitulo(n,r)}
          onCerrar={()=>setVerTraer(false)}/>
      )}

      {/* MODAL AGREGAR RUBRO. El fondo no cierra: se sale por la ×. */}
      {!showAdminBD&&modalRubro&&(
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.3)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:300,padding:20}}>
          <div style={{background:"#fff",borderRadius:16,padding:20,maxWidth:520,width:"100%",maxHeight:"80vh",display:"flex",flexDirection:"column",boxShadow:"0 20px 60px rgba(0,0,0,0.15)"}} onClick={e=>e.stopPropagation()}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
              <div>
                <div style={{fontSize:14,fontWeight:700,color:"var(--ink)"}}>{modalRubro.extra?"Agregar extra":"Agregar rubro"}</div>
                <div style={{fontSize:12,color:"var(--brand)",marginTop:2}}>{capitulosActivos.find(c=>c.nombre===modalRubro.capitulo)?.orden}. {modalRubro.capitulo}{modalRubro.subcapitulo?` › ${modalRubro.subcapitulo}`:""}{modalRubro.extra?" · Extras: suma aparte de lo pedido":""}</div>
              </div>
              <button onClick={()=>setModalRubro(null)} style={{background:"var(--neutral-soft)",border:"none",borderRadius:6,width:28,height:28,color:"var(--ink-soft)",cursor:"pointer",fontSize:15}}>×</button>
            </div>
            <div style={{display:"flex",gap:4,marginBottom:12,background:"var(--neutral-soft)",borderRadius:8,padding:4}}>
              <button onClick={()=>{setModalRubro(p=>({...p,modo:"bd"}));setBusquedaRubro("");cargarBase();fetchCapitulosDB();}} style={{flex:1,background:modalRubro.modo==="bd"?"var(--brand)":"transparent",border:"none",borderRadius:6,padding:"6px",color:modalRubro.modo==="bd"?"#fff":"var(--ink-soft)",fontSize:12,fontWeight:600,cursor:"pointer"}}>De la BD</button>
              <button onClick={()=>setModalRubro(p=>({...p,modo:"manual"}))} style={{flex:1,background:modalRubro.modo==="manual"?"var(--brand)":"transparent",border:"none",borderRadius:6,padding:"6px",color:modalRubro.modo==="manual"?"#fff":"var(--ink-soft)",fontSize:12,fontWeight:600,cursor:"pointer"}}>Manual</button>
            </div>
            {modalRubro.modo==="bd"&&(
              <div style={{display:"flex",flexDirection:"column",flex:1,overflow:"hidden",gap:10}}>
                <input value={busquedaRubro} onChange={e=>setBusquedaRubro(e.target.value)} autoFocus
                  placeholder="Buscar por nombre o parte del nombre" style={iS}/>
                <div style={{overflowY:"auto",flex:1}}>
                  <ResultadosBase base={baseRubros} texto={busquedaRubro} alto={9999}
                    onAgregar={(r,precio)=>agregarItem(modalRubro.capitulo,{...r,precio_unitario:precio,extra:!!modalRubro.extra,subcapitulo:modalRubro.subcapitulo||""})}/>
                </div>
              </div>
            )}
            {modalRubro.modo==="manual"&&(
              <div style={{display:"grid",gap:12}}>
                <div><label style={{fontSize:11,color:"var(--ink-soft)",display:"block",marginBottom:4}}>Descripción *</label>
                  <input value={manualRubro.descripcion} onChange={e=>setManualRubro(p=>({...p,descripcion:e.target.value}))} placeholder="Descripción del rubro" style={iS}/></div>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10}}>
                  <div><label style={{fontSize:11,color:"var(--ink-soft)",display:"block",marginBottom:4}}>Unidad</label>
                    <SelectorUnidad valor={manualRubro.unidad} onCambiar={v=>setManualRubro(p=>({...p,unidad:v}))} grande/></div>
                  <div><label style={{fontSize:11,color:"var(--ink-soft)",display:"block",marginBottom:4}}>Cantidad</label>
                    <input type="number" value={manualRubro.cantidad} onChange={e=>setManualRubro(p=>({...p,cantidad:e.target.value}))} style={iS}/></div>
                  <div><label style={{fontSize:11,color:"var(--ink-soft)",display:"block",marginBottom:4}}>Precio unit.</label>
                    <input type="number" value={manualRubro.precio_unitario} onChange={e=>setManualRubro(p=>({...p,precio_unitario:e.target.value}))} style={iS}/></div>
                </div>
                <div style={{background:"var(--bg)",borderRadius:8,padding:"8px 12px",fontSize:12,color:"var(--ink-soft)",display:"flex",justifyContent:"space-between"}}>
                  <span>Total:</span><span style={{fontWeight:700,color:"var(--brand)"}}>${fmt((Number(manualRubro.cantidad)||0)*(Number(manualRubro.precio_unitario)||0))}</span>
                </div>
                <button onClick={()=>agregarItem(modalRubro.capitulo,{...manualRubro,precio_referencia:manualRubro.precio_unitario,extra:!!modalRubro.extra,subcapitulo:modalRubro.subcapitulo||""})} disabled={!manualRubro.descripcion}
                  style={{background:manualRubro.descripcion?"var(--brand)":"var(--neutral-soft)",border:"none",borderRadius:8,padding:"10px",color:manualRubro.descripcion?"#fff":"var(--muted)",fontSize:13,fontWeight:600,cursor:manualRubro.descripcion?"pointer":"default"}}>
                  + Agregar al presupuesto
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      </>}
    </div>
  );
}

// La nota de un rubro: una advertencia escrita a mano que tiene que verse.
//
// Cuando la hay, se muestra destacada debajo de la descripción; cuando no, un
// enlace chiquito para ponerla, que no estorbe en los rubros que no la
// necesitan —que son casi todos—.
function NotaDeRubro({ item, onGuardar }) {
  const [abierta, setAbierta] = useState(false);
  const hay = !!String(item.nota || "").trim();
  if (!abierta && !hay) {
    return (
      <button onClick={()=>setAbierta(true)} title="Agregar una nota a este rubro"
        style={{background:"none",border:"none",padding:"1px 4px",fontSize:10,color:"var(--muted)",cursor:"pointer",fontFamily:"var(--font)"}}>+ nota</button>
    );
  }
  if (!abierta) {
    return (
      <div onClick={()=>setAbierta(true)} title="Toca para cambiar la nota"
        style={{display:"flex",gap:4,alignItems:"flex-start",cursor:"pointer",background:"var(--warning-soft)",border:"1px solid var(--warning-border)",
          borderRadius:6,padding:"3px 6px",margin:"3px 4px 1px",fontSize:11,color:"var(--warning)",lineHeight:1.35}}>
        <span style={{flexShrink:0}}>⚠</span><span style={{overflowWrap:"anywhere"}}>{item.nota}</span>
      </div>
    );
  }
  return (
    <textarea autoFocus defaultValue={item.nota || ""} rows={2} placeholder="Rubro aproximado, falta estudio, sin cotización…"
      onBlur={e=>{ const v=e.target.value.trim(); setAbierta(false); if(v!==String(item.nota||"").trim()) onGuardar(v||null); }}
      onKeyDown={e=>{ if(e.key==="Escape"){ e.currentTarget.value=item.nota||""; e.currentTarget.blur(); } }}
      style={{width:"100%",boxSizing:"border-box",margin:"3px 0 1px",background:"var(--warning-soft)",border:"1px solid var(--warning-border)",
        borderRadius:6,padding:"4px 6px",fontSize:11,color:"var(--ink)",fontFamily:"var(--font)",outline:"none",resize:"vertical",lineHeight:1.35}}/>
  );
}

// LOS RUBROS QUE NO SE COTIZAN, CON SU PORQUÉ.
//
// Se marcan con la nota "NO COTIZA" en su fila. Acá se juntan y se escribe el
// motivo de cada uno: el documento los saca del cuadro de precios y los lista
// al pie con ese porqué. El motivo se guarda en la misma nota —"NO COTIZA -
// lo provee el cliente"—, así no hay dos lugares que se contradigan.
function NoSeCotizan({ items, onMotivo, onQuitar, onPrecioCero }) {
  if (!items.length) return null;
  const sinMotivo = items.filter(i => !motivoNoCotiza(i.nota)).length;
  return (
    <div id="no-se-cotizan" style={{marginBottom:16,background:"#fff",border:"1px solid var(--border)",borderRadius:10,overflow:"hidden"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",gap:8,flexWrap:"wrap",padding:"9px 14px",background:"var(--bg)",borderBottom:"1px solid var(--border)"}}>
        <span style={{fontSize:13,fontWeight:700,color:"var(--ink)"}}>Rubros que no se cotizan <span style={{fontWeight:400,color:"var(--muted)"}}>({items.length})</span></span>
        <span style={{fontSize:11,color:sinMotivo?"var(--warning)":"var(--muted)"}}>
          {sinMotivo?`${sinMotivo} sin motivo: escríbelo, es lo que sale al pie del documento`:"Salen al pie del documento, con su motivo"}
        </span>
      </div>
      {items.map(item=>{
        const motivo=motivoNoCotiza(item.nota);
        return(
          <div key={item.id} style={{display:"flex",flexWrap:"wrap",gap:"6px 10px",alignItems:"center",padding:"8px 14px",borderBottom:"1px solid var(--neutral-soft)"}}>
            <div style={{minWidth:0,flex:"1 1 180px"}}>
              <div style={{fontSize:10,color:"var(--muted)",textTransform:"uppercase"}}>{item.capitulo}</div>
              <div style={{fontSize:12,color:"var(--ink)",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}} title={item.descripcion}>{item.descripcion}</div>
              {Number(item.total)>0&&(
                <div style={{fontSize:10.5,color:"var(--warning)"}}>
                  Tiene precio y suma al total.{" "}
                  <button onClick={()=>onPrecioCero(item)} style={{background:"none",border:"none",padding:0,color:"var(--brand)",fontSize:10.5,cursor:"pointer",textDecoration:"underline",fontFamily:"var(--font)"}}>Ponerlo en $0</button>
                </div>
              )}
            </div>
            {/* key con el motivo: si cambia desde la fila, el campo se entera. */}
            <input key={motivo} defaultValue={motivo} placeholder="¿Por qué no se cotiza? Ej: lo provee el cliente"
              onBlur={e=>{const v=e.target.value.trim(); if(v!==motivo) onMotivo(item,v);}}
              onKeyDown={e=>{if(e.key==="Enter") e.currentTarget.blur(); if(e.key==="Escape"){e.currentTarget.value=motivo;e.currentTarget.blur();}}}
              style={{flex:"2 1 220px",minWidth:0,boxSizing:"border-box",background:motivo?"var(--bg)":"var(--warning-soft, #fff7e6)",border:`1px solid ${motivo?"var(--border)":"var(--warning-border, #f0c36d)"}`,borderRadius:7,padding:"7px 10px",fontSize:12,color:"var(--ink)",fontFamily:"var(--font)",outline:"none"}}/>
            <button onClick={()=>onQuitar(item)} title="Que vuelva al cuadro de precios. Si tenía motivo, queda como nota."
              style={{flex:"none",background:"none",border:"none",color:"var(--muted)",fontSize:11,cursor:"pointer",whiteSpace:"nowrap",fontFamily:"var(--font)"}}>
              sí se cotiza
            </button>
          </div>
        );
      })}
    </div>
  );
}

// Lo que se elige en una lista de títulos cuando no es ninguno de los que hay.
const TITULO_NUEVO = "__titulo_nuevo__";
const SIN_TITULO = "__sin_titulo__";
// EL RESUMEN DE LOS CAPÍTULOS, ARRIBA DEL DETALLE.
//
// Es lo primero que se mira de un presupuesto: cuánto es cada capítulo y cuánto
// pesa. Con extras, lo pedido y lo extra por separado. Tocar un capítulo lleva
// hasta él, que en un presupuesto de quince capítulos es medio minuto de
// scroll. Se puede plegar y queda así para la próxima.
function ResumenCapitulos({ capitulos, items, editable = false, onUbicar, onReordenar, onSoltarCapitulo, onPasarATitulo, iva = null, pago = null }) {
  // Arrastrar una fila la cambia de lugar; soltar un capítulo traído de otro
  // presupuesto lo pone después de la fila donde se suelta.
  const [arrastrada, setArrastrada] = useState(null);
  const [sobre, setSobre] = useState(null);
  // VARIOS A LA VEZ. Se marcan y se mueven juntos —con los botones de la barra
  // o arrastrando cualquiera de ellos— sin cambiar su orden entre ellos.
  const [marcados, setMarcados] = useState([]);
  const nombres = [...capitulos].sort((a, b) => a.orden - b.orden).map(c => c.nombre);
  const vigentes = marcados.filter(n => nombres.includes(n));
  const marcar = n => setMarcados(m => (m.includes(n) ? m.filter(x => x !== n) : [...m, n]));
  const mover = lista => onReordenar?.(lista);
  // PASAR LOS MARCADOS A OTRO TÍTULO GENERAL (presupuestos/titulos.js), o a uno
  // nuevo: `tituloNuevo` es lo que se va escribiendo, null si no se está creando.
  const [tituloNuevo, setTituloNuevo] = useState(null);
  const [errorTitulo, setErrorTitulo] = useState(null);
  const titulos = titulosDe(nombres).filter(Boolean);
  const pasar = async titulo => {
    const error = await onPasarATitulo?.(vigentes, titulo);
    setErrorTitulo(error || null);
    if (!error) setTituloNuevo(null);
  };
  const [abierto, setAbierto] = useState(() => { try { return localStorage.getItem("foreman_resumen_caps") !== "0"; } catch { return true; } });
  const alternar = () => setAbierto(a => { try { localStorage.setItem("foreman_resumen_caps", a ? "0" : "1"); } catch {} return !a; });
  const fmt = v => (Number(v) || 0).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const filas = [...capitulos].sort((a, b) => a.orden - b.orden).map(c => {
    const suyos = items.filter(i => i.capitulo === c.nombre);
    // Con el IVA en cada rubro (`iva`), lo que suma cada capítulo se lee con IVA.
    const suma = l => (iva ? iva.suma(l).conIva : l.reduce((s, i) => s + (Number(i.total) || 0), 0));
    const base = suma(suyos.filter(i => !i.extra));
    const extras = suma(suyos.filter(i => i.extra));
    // Sus subcapítulos, con el número y lo que suma cada uno (lo pedido): con
    // el IVA en cada rubro, también con IVA.
    // CON UNA PARTE EN EFECTIVO (Hernán, 9/12/2026: «en el total de arriba y
    // resumen… lo que tiene IVA y lo que está en efectivo»), lo de cada uno.
    const enEfectivo = l => (pago ? l.reduce((s, i) => s + (Number(pago.de(i)) || 0), 0) : 0);
    const subs = partesDelCapitulo(c.orden, c, suyos).subcapitulos
      .map(s => ({ ...(iva ? { ...s, subtotal: iva.suma(suyos.filter(i => !i.extra && subDe(i) === s.nombre)).conIva } : s),
        efectivo: enEfectivo(suyos.filter(i => !i.extra && subDe(i) === s.nombre)) }));
    return { ...c, base, extras, total: base + extras, rubros: suyos.length, subs, efectivo: enEfectivo(suyos) };
  });
  const conEf = !!pago?.hay;
  const efectivoDeHoja = h => filas.filter(f => h?.capitulos?.includes(f.nombre)).reduce((s, f) => s + f.efectivo, 0);
  const total = filas.reduce((s, f) => s + f.total, 0);
  const conX = filas.some(f => f.extras);
  // Las hojas del Excel original (si vino de varias): cuánto suma cada una.
  const capsDeHojas = filas.map(f => ({ nombre: f.nombre, subtotal: f.total, subtotalBase: f.base, subtotalExtras: f.extras }));
  const hojas = porBloques(capsDeHojas);
  const th = { padding: "5px 8px", fontSize: 10, color: "var(--ink-soft)", fontWeight: 600, borderBottom: "1px solid var(--border)", textAlign: "right", whiteSpace: "nowrap" };
  const td = { padding: "5px 8px", fontSize: 12, textAlign: "right", whiteSpace: "nowrap", borderBottom: "1px solid var(--neutral-soft)" };
  return (
    <div style={{ marginBottom: 12, background: "#fff", border: "1px solid var(--border)", borderRadius: 10, overflow: "hidden" }}>
      <button onClick={alternar} style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, padding: "9px 14px", background: "var(--bg)", border: "none", cursor: "pointer", fontFamily: "var(--font)" }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: "var(--ink)" }}>Resumen de capítulos <span style={{ fontWeight: 400, color: "var(--muted)" }}>({filas.length})</span>{iva && <span className="resumen-con-iva" style={{ fontWeight: 400, color: "var(--muted)", fontSize: 11 }}> · valores con IVA</span>}</span>
        <span style={{ fontSize: 12, color: "var(--ink-soft)" }}>{!abierto && <strong>${fmt(total)} · </strong>}{abierto ? "ocultar ▴" : "ver ▾"}</span>
      </button>
      {abierto && editable && vigentes.length > 0 && (
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", padding: "7px 14px", background: "var(--brand-soft)", borderBottom: "1px solid var(--border)", fontSize: 12 }}>
          <span style={{ flex: "1 1 180px", color: "var(--brand)" }}>
            <strong>{vigentes.length}</strong> {vigentes.length === 1 ? "capítulo marcado" : "capítulos marcados"} — se mueven juntos
          </span>
          {[
            // Con títulos, cada capítulo se mueve dentro del suyo.
            [hojas ? "⤒ Al principio de su título" : "⤒ Al principio", () => mover(hojas ? llevarEnSuHoja(nombres, vigentes, "inicio") : llevarMarcados(nombres, vigentes, nombres.find(n => !vigentes.includes(n)) ?? null))],
            ["▲ Subir", () => mover(hojas ? correrEnSuHoja(nombres, vigentes, -1) : correrMarcados(nombres, vigentes, -1))],
            ["▼ Bajar", () => mover(hojas ? correrEnSuHoja(nombres, vigentes, 1) : correrMarcados(nombres, vigentes, 1))],
            [hojas ? "⤓ Al final de su título" : "⤓ Al final", () => mover(hojas ? llevarEnSuHoja(nombres, vigentes, "final") : llevarMarcados(nombres, vigentes, null))],
          ].map(([t, fn]) => (
            <button key={t} onClick={fn} style={{ background: "#fff", border: "1px solid var(--brand)", borderRadius: 6, padding: "3px 9px", color: "var(--brand)", fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: "var(--font)" }}>{t}</button>
          ))}
          {/* A OTRO TÍTULO, o a uno nuevo: así se arma un título con capítulos
              que ya están, y así nace el primero de un presupuesto sin títulos. */}
          {onPasarATitulo && (tituloNuevo === null ? (
            <select className="pasar-a-titulo" value="" aria-label="Pasar los capítulos marcados a un título general"
              onChange={e => { const v = e.target.value; setErrorTitulo(null); if (v === TITULO_NUEVO) setTituloNuevo(""); else pasar(v === SIN_TITULO ? "" : v); }}
              style={{ background: "#fff", border: "1px solid var(--brand)", borderRadius: 6, padding: "3px 6px", color: "var(--brand)", fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: "var(--font)", maxWidth: 220 }}>
              <option value="" disabled>Pasar al título…</option>
              {titulos.map(t => <option key={t} value={t}>{t}</option>)}
              {titulos.length > 0 && <option value={SIN_TITULO}>Sin título (Otros)</option>}
              <option value={TITULO_NUEVO}>+ Título nuevo…</option>
            </select>
          ) : (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
              <input className="titulo-nuevo-de-marcados" autoFocus value={tituloNuevo} onChange={e => setTituloNuevo(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter" && tituloNuevo.trim()) pasar(tituloNuevo); if (e.key === "Escape") { setTituloNuevo(null); setErrorTitulo(null); } }}
                placeholder="Nombre del título nuevo" aria-label="Nombre del título nuevo"
                style={{ background: "#fff", border: "1px solid var(--brand)", borderRadius: 6, padding: "3px 8px", color: "var(--ink)", fontSize: 12, fontFamily: "var(--font)", outline: "none", width: 190 }} />
              <button onClick={() => pasar(tituloNuevo)} disabled={!tituloNuevo.trim()}
                style={{ background: tituloNuevo.trim() ? "var(--brand)" : "var(--neutral-soft)", border: "none", borderRadius: 6, padding: "4px 10px", color: tituloNuevo.trim() ? "#fff" : "var(--muted)", fontSize: 11.5, fontWeight: 600, cursor: tituloNuevo.trim() ? "pointer" : "default", fontFamily: "var(--font)" }}>Pasar</button>
              <button onClick={() => { setTituloNuevo(null); setErrorTitulo(null); }} style={{ background: "none", border: "none", color: "var(--muted)", fontSize: 11.5, cursor: "pointer", fontFamily: "var(--font)" }}>cancelar</button>
            </span>
          ))}
          <button onClick={() => setMarcados([])} style={{ background: "none", border: "none", color: "var(--muted)", fontSize: 11.5, cursor: "pointer", fontFamily: "var(--font)" }}>desmarcar</button>
          {errorTitulo && (
            <div role="alert" className="aviso-de-titulo" style={{ flex: "1 1 100%", background: "#fff", border: "1px solid var(--danger-border)", borderRadius: 7, padding: "6px 10px", fontSize: 12, fontWeight: 600, color: "var(--danger)" }}>{errorTitulo}</div>
          )}
        </div>
      )}
      {abierto && (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: (conX ? 560 : 420) + (conEf ? 110 : 0) }}>
            <thead><tr>
              {editable && <th style={{ ...th, width: 64 }} />}
              <th style={{ ...th, textAlign: "left", width: 34 }}>N°</th>
              <th style={{ ...th, textAlign: "left" }}>Capítulo</th>
              {conX && <th style={th}>Presupuesto</th>}
              {conX && <th style={th}>Extras</th>}
              <th style={th}>Total</th>
              {conEf && <th className="resumen-efectivo" style={th}>En efectivo</th>}
              <th style={{ ...th, width: 56 }}>Peso</th>
            </tr></thead>
            <tbody>
              {filas.map((f, k) => (
                <Fragment key={f.nombre}>
                {/* La hoja del Excel original, con lo que suma, antes de sus capítulos. */}
                {hojas && (k === 0 || bloqueDe(filas[k - 1].nombre) !== bloqueDe(f.nombre)) && (() => {
                  const h = tramoDe(capsDeHojas, k);
                  return (
                    <tr style={{ background: "var(--bg)" }}>
                      {editable && (() => {
                        // La hoja entera, para arriba o para abajo.
                        const orden = hojasEnOrden(nombres), clave = bloqueDe(f.nombre), j = orden.indexOf(clave);
                        return (
                          <td style={{ ...td, textAlign: "left", padding: "3px 4px", borderBottom: "1px solid var(--border)" }}>
                            <button disabled={j <= 0} onClick={() => mover(moverHoja(nombres, clave, -1))} title="Subir el título entero"
                              style={{ background: "none", border: "none", padding: "0 3px", cursor: j <= 0 ? "default" : "pointer", color: j <= 0 ? "var(--border)" : "var(--brand)", fontSize: 11, fontWeight: 700 }}>▲</button>
                            <button disabled={j >= orden.length - 1} onClick={() => mover(moverHoja(nombres, clave, 1))} title="Bajar el título entero"
                              style={{ background: "none", border: "none", padding: "0 3px", cursor: j >= orden.length - 1 ? "default" : "pointer", color: j >= orden.length - 1 ? "var(--border)" : "var(--brand)", fontSize: 11, fontWeight: 700 }}>▼</button>
                          </td>
                        );
                      })()}
                      <td colSpan={2} style={{ ...td, textAlign: "left", fontWeight: 700, color: "var(--ink)", letterSpacing: 0.2, borderBottom: "1px solid var(--border)" }}>
                        {h?.nombre} <span style={{ fontWeight: 400, color: "var(--muted)", fontSize: 11 }}>· {h?.capitulos.length} capítulos</span>
                      </td>
                      {conX && <td style={{ ...td, fontWeight: 700, borderBottom: "1px solid var(--border)" }}>${fmt(h?.subtotalBase)}</td>}
                      {conX && <td style={{ ...td, fontWeight: 700, borderBottom: "1px solid var(--border)" }}>{h?.subtotalExtras ? `$${fmt(h.subtotalExtras)}` : "—"}</td>}
                      <td style={{ ...td, fontWeight: 700, borderBottom: "1px solid var(--border)" }}>${fmt(h?.subtotal)}</td>
                      {conEf && <td style={{ ...td, fontWeight: 700, color: "var(--success)", borderBottom: "1px solid var(--border)" }}>{efectivoDeHoja(h) ? `$${fmt(efectivoDeHoja(h))}` : "—"}</td>}
                      <td style={{ ...td, color: "var(--muted)", fontSize: 11, borderBottom: "1px solid var(--border)" }}>{total > 0 && h ? `${(h.subtotal / total * 100).toLocaleString("es-EC", { maximumFractionDigits: 1 })} %` : ""}</td>
                    </tr>
                  );
                })()}
                <tr onClick={() => document.getElementById(`capitulo-${f.orden}`)?.scrollIntoView({ behavior: "smooth", block: "start" })}
                  draggable={editable}
                  onDragStart={e => { setArrastrada(f.nombre); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", f.nombre); }}
                  onDragEnd={() => { setArrastrada(null); setSobre(null); }}
                  onDragOver={e => { if (!editable || (!arrastrada && !loQueSeArrastra())) return; if (arrastrada && hojas && !mismaHoja(arrastrada, f.nombre)) return; e.preventDefault(); if (sobre !== f.nombre) setSobre(f.nombre); }}
                  onDrop={e => {
                    e.preventDefault(); setSobre(null);
                    const externo = loQueSeArrastra();
                    // Con hojas, un capítulo no se suelta entre los de otra hoja.
                    if (arrastrada && hojas && !mismaHoja(arrastrada, f.nombre)) { setArrastrada(null); return; }
                    if (arrastrada && vigentes.includes(arrastrada) && vigentes.length > 1) {
                      // Se arrastró uno de los marcados: van todos. Si se suelta
                      // más abajo de donde estaban, quedan después de esa fila;
                      // más arriba, antes.
                      const primero = Math.min(...vigentes.map(n => nombres.indexOf(n)));
                      const baja = k > primero;
                      const siguiente = nombres.slice(k + 1).find(n => !vigentes.includes(n)) ?? null;
                      const lista = llevarMarcados(nombres, vigentes, baja ? siguiente : f.nombre);
                      mover(hojas ? juntarPorHoja(lista, hojasEnOrden(nombres)) : lista);
                      setArrastrada(null);
                    }
                    else if (arrastrada) { onUbicar?.(arrastrada, k); setArrastrada(null); }   // ocupa el lugar de la fila donde se suelta
                    else if (externo?.tipo === "capitulo") { terminarArrastre(); onSoltarCapitulo?.(externo, f.nombre); }
                  }}
                  style={{ cursor: editable ? "grab" : "pointer", opacity: arrastrada === f.nombre ? 0.4 : 1,
                    boxShadow: sobre === f.nombre && arrastrada !== f.nombre ? "inset 0 -2px 0 var(--brand)" : "none" }}
                  title={editable ? "Arrastrala para cambiarla de lugar · tocala para ir al capítulo" : "Ir al capítulo"}>
                  {editable && (
                    <td style={{ ...td, textAlign: "left", padding: "3px 4px" }} onClick={e => e.stopPropagation()}>
                      <input type="checkbox" checked={vigentes.includes(f.nombre)} onChange={() => marcar(f.nombre)}
                        title="Marcar para mover varios juntos" style={{ margin: "0 3px 0 0", verticalAlign: "middle" }} />
                      <span style={{ color: "var(--muted)", marginRight: 2 }}>⠿</span>
                      {(() => {
                        // Con hojas, el tope es el borde de su hoja, no el de la lista.
                        const arriba = k === 0 || (hojas && !mismaHoja(filas[k - 1].nombre, f.nombre));
                        const abajo = k === filas.length - 1 || (hojas && !mismaHoja(filas[k + 1].nombre, f.nombre));
                        const correr = dir => (hojas ? mover(correrEnSuHoja(nombres, [f.nombre], dir)) : onUbicar?.(f.nombre, k + dir));
                        return (<>
                          <button disabled={arriba} onClick={() => correr(-1)} title="Subir"
                            style={{ background: "none", border: "none", padding: "0 2px", cursor: arriba ? "default" : "pointer", color: arriba ? "var(--border)" : "var(--ink-soft)", fontSize: 10 }}>▲</button>
                          <button disabled={abajo} onClick={() => correr(1)} title="Bajar"
                            style={{ background: "none", border: "none", padding: "0 2px", cursor: abajo ? "default" : "pointer", color: abajo ? "var(--border)" : "var(--ink-soft)", fontSize: 10 }}>▼</button>
                        </>);
                      })()}
                    </td>
                  )}
                  <td style={{ ...td, textAlign: "left", color: "var(--muted)" }}>{f.orden}</td>
                  <td style={{ ...td, textAlign: "left", whiteSpace: "normal", color: "var(--brand)", fontWeight: 600 }}>
                    {hojas && bloqueDe(f.nombre) ? f.nombre.slice(f.nombre.indexOf(SEPARADOR_BLOQUE) + SEPARADOR_BLOQUE.length) : f.nombre} {!f.rubros && <span style={{ fontWeight: 400, color: "var(--muted)", fontSize: 11 }}>· sin rubros</span>}
                  </td>
                  {conX && <td style={td}>${fmt(f.base)}</td>}
                  {conX && <td style={{ ...td, color: f.extras ? "var(--ink)" : "var(--muted)" }}>{f.extras ? `$${fmt(f.extras)}` : "—"}</td>}
                  <td style={{ ...td, fontWeight: 600 }}>${fmt(f.total)}</td>
                  {conEf && <td className="efectivo-del-capitulo-en-el-resumen" style={{ ...td, fontWeight: 600, color: f.efectivo ? "var(--success)" : "var(--muted)" }}>{f.efectivo ? `$${fmt(f.efectivo)}` : "—"}</td>}
                  <td style={{ ...td, color: "var(--muted)", fontSize: 11 }}>{total > 0 ? `${(f.total / total * 100).toLocaleString("es-EC", { maximumFractionDigits: 1 })} %` : ""}</td>
                </tr>
                {/* SUS SUBCAPÍTULOS, debajo y más claros: el capítulo ya los suma. */}
                {f.subs.map(s => (
                  <tr key={`${f.nombre}›${s.nombre}`} className="resumen-subcapitulo">
                    {editable && <td style={td} />}
                    <td style={{ ...td, textAlign: "left", color: "var(--muted)", fontSize: 11 }}>{s.numero}</td>
                    <td style={{ ...td, textAlign: "left", whiteSpace: "normal", color: "var(--ink-soft)", fontSize: 11.5, paddingLeft: 20 }}>
                      {s.nombre} {!s.rubros && <span style={{ color: "var(--muted)", fontSize: 11 }}>· sin rubros</span>}
                    </td>
                    {conX && <td style={{ ...td, color: "var(--ink-soft)", fontSize: 11.5 }}>{s.rubros ? `$${fmt(s.subtotal)}` : "—"}</td>}
                    {conX && <td style={td} />}
                    <td style={{ ...td, color: "var(--ink-soft)", fontSize: 11.5 }}>{s.rubros ? `$${fmt(s.subtotal)}` : "—"}</td>
                    {conEf && <td style={{ ...td, color: "var(--ink-soft)", fontSize: 11.5 }}>{s.efectivo ? `$${fmt(s.efectivo)}` : "—"}</td>}
                    <td style={td} />
                  </tr>
                ))}
                </Fragment>
              ))}
              <tr>
                {editable && <td style={{ ...td, borderBottom: "none" }} />}
                <td style={{ ...td, borderBottom: "none" }} />
                <td style={{ ...td, textAlign: "left", fontWeight: 700, borderBottom: "none" }}>TOTAL <span style={{ fontWeight: 400, color: "var(--muted)", fontSize: 11 }}>· {iva ? "rubros con IVA, sin honorarios" : "costo directo, sin honorarios ni IVA"}</span></td>
                {conX && <td style={{ ...td, fontWeight: 700, borderBottom: "none" }}>${fmt(filas.reduce((s, f) => s + f.base, 0))}</td>}
                {conX && <td style={{ ...td, fontWeight: 700, borderBottom: "none" }}>${fmt(filas.reduce((s, f) => s + f.extras, 0))}</td>}
                <td style={{ ...td, fontWeight: 700, borderBottom: "none" }}>${fmt(total)}</td>
                {conEf && <td className="efectivo-total-del-resumen" style={{ ...td, fontWeight: 700, color: "var(--success)", borderBottom: "none" }}>${fmt(filas.reduce((s, f) => s + f.efectivo, 0))}</td>}
                <td style={{ ...td, borderBottom: "none" }} />
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
