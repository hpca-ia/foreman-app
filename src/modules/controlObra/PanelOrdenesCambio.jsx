import { useState, useEffect, useCallback, useRef, Fragment } from "react";
import { Plus, Trash2, Mail, Check, X, FileText, RotateCcw, Camera, Download, ChevronDown, ChevronRight, Clock, Send, PencilLine, Sparkles } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import { fmt } from "./calculos";
import {
  CLASES, claseDePartida, adicionesPorClase, contratadoDe, contraLoPactado, fueraDeLoPactado, porcentajeSobreCosto,
  precioConPorcentaje,
} from "./clasesDePartida.js";
import { AFECTA, honorariosDe, pctQueCorresponde } from "./honorariosDeOrden.js";
import { impactoDelPlazo } from "./impactoDelPlazo.js";
import { comoSeDice as parentescoDe, codigoDeLaRevision, mandaEnElControl } from "./revisionesDeOrden.js";
import { cuadreDeOrdenes, comoSeDice as cuadreComoSeDice, capitulosPartidos } from "./cuadreDeOrdenes.js";
import { huecosQueSeCierran, numerosQueFaltan, codigoPrincipal } from "./numeracionDeOrdenes.js";
import { porConfirmar } from "./entregaDeOrdenes.js";
import { deDondeSale } from "./directorioDelProyecto.js";
import {
  ESTADOS_ORDEN, EJECUCION, codigoDe, subtotales, cargarOrdenes, crearOrden, guardarOrden,
  borrarOrden, agregarLinea, siguienteItem, borrarLinea, guardarLinea, aprobarOrden, desaprobarOrden, enviarOrden,
  anularOrden, desanularOrden, crearRevision, cerrarHuecos,
  pedirElVistoAlDirector, darVisto,
  subirSoporte, borrarSoporte, enlacesDeSoportes,
  guardarAprobador, borrarAprobador, aprobacionesDeOrdenes, confirmarEntregas, nombreDelArchivo, moverLinea, gentePara,
  insistirConLaOrden, genteDeOtrosProyectos, enviosDeOrdenes, facturasEnLasPartidas,
} from "./ordenesDeCambio";
import { esperaAprobacion } from "./gastosPorAprobar.js";
import { abrirArchivo } from "../../lib/archivos";
import { pdfDeOrden, pdfConsolidado, pdfLiquidacionInterna } from "./pdfOrdenCambio";
import {
  leerConNova, guardarCotizacion, cotizacionesDe, borrarCotizacion, guardarProveedor,
  enlacesDeCotizaciones, sincronizarBeneficios, guardarIva, gastosDe, guardarGasto, borrarGasto, releerCotizacion,
} from "./cotizacionesOrden";
import { margenDeOrden, partidasDeCotizacion, liquidacionInterna, tieneCosto, costoDeLinea, precioDeLinea, conMargen, emparejarCostos, costosConOtroIva } from "./cuentaOrdenCambio.js";
import { pendientes, resumenPendientes, comoSeDice, loAbrio, constanciaDeEnvios } from "./aprobacionesPendientes";
import { costoDeLaOrden, gastoLimpio, queFaltaSaber } from "./costoDeLaOrden.js";
import { loQueFaltaEnLaPartida } from "./seguirLaOrden.js";
import { vigenciaDe, plazosQueAvisan } from "./vigenciaDeOrden.js";
import ModalOrdenCambio from "./ModalOrdenCambio";
import { ordenarArgumento } from "./ordenarArgumento.js";
import PresupuestoFlotante from "../../components/PresupuestoFlotante";
import BotonDelPresupuesto from "./BotonDelPresupuesto";
import { rubrosParaLaOrden, conElRubro, loQueYaSeMovio, cantidadSinEstaOrden, conLaCantidad, lasQueYaLoMueven,
  enCuantoQueda } from "./elegirParaLaOrden.js";
import EnCuantoQueda from "./EnCuantoQueda";
import { baseSinIva } from "./contratoDeLaObra.js";
import CotizacionesSimples from "./CotizacionesSimples";
import AceptacionDelCliente from "./AceptacionDelCliente";

// Las órdenes de cambio de una obra.
//
// El documento se arma acá y se manda desde acá: quien lo hace no tiene que
// pasar por Word ni acordarse de adjuntar nada. Mientras está en borrador se
// le agregan y quitan líneas; al mandarlo queda "enviada" y ya se puede citar
// por su número; al aprobarse, y recién ahí, sus líneas entran al control.

const LINEA_VACIA = { descripcion: "", especificacion: "", rubro_codigo: "", unidad: "", cantidad: 1, precio_unitario: "", costo_unitario: "", tipo: "aumenta", capitulo: "", obra_rubro_id: "" };
// Los tipos que la oficina ya usa en sus órdenes. Se puede escribir otro.
const TIPOS = [
  "Requerimiento cliente",
  "Requerimiento contratista (vicio oculto)",
  "Cambio de especificación",
  "Mejora de diseño — aprobada por cliente",
  "Req. cliente — Rediseño",
  "Req. contratista — necesario para continuar los trabajos",
];

/** Día y hora cortos, para la constancia. */
const fechaHora = f => (f ? new Date(f).toLocaleString("es-EC", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");

export default function PanelOrdenesCambio({ obra, proyecto, rubros = [], currentUser, puede, onCambio }) {
  const [ordenes, setOrdenes] = useState([]);
  const [lineas, setLineas] = useState({});
  const [fotos, setFotos] = useState({});
  const [enlaces, setEnlaces] = useState({});
  const [subiendo, setSubiendo] = useState(false);
  const [bajando, setBajando] = useState(null);
  const [consolidando, setConsolidando] = useState(false);
  const camRef = useRef(null);
  const [sinTablas, setSinTablas] = useState(false);
  const [abierta, setAbierta] = useState(null);
  const [nueva, setNueva] = useState(null);       // { titulo, justificacion, solicitado_por }
  // La orden en borrador que se sigue llenando en la ventana con la que se creó.
  const [enVentana, setEnVentana] = useState(null);
  const [linea, setLinea] = useState(LINEA_VACIA);
  // Los dos campos que casi nunca se usan, plegados hasta que alguien los pida.
  const [verDetalle, setVerDetalle] = useState(false);
  // En qué orden está abierto el formulario de agregar línea. Cerrado, la
  // tabla de arriba es lo único que se ve.
  const [agregandoEn, setAgregandoEn] = useState(null);
  // Lo que le falta a esa línea, dicho al lado de su botón; se va al escribir.
  const [faltaLinea, setFaltaLinea] = useState("");
  useEffect(() => { setFaltaLinea(""); }, [linea]);
  // Qué se está eligiendo en el presupuesto al costado: "rubro" o "capitulo".
  const [eligiendo, setEligiendo] = useState(null);
  const [buscaRubro, setBuscaRubro] = useState("");
  const elegirEn = que => { setBuscaRubro(""); setEligiendo(x => (x === que ? null : que)); };
  const [mandando, setMandando] = useState(null);
  // El margen que se le pone de una vez a cada orden, por orden.
  const [pctMargen, setPctMargen] = useState({}); // { orden, correos, cuerpo }
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");
  const [invitados, setInvitados] = useState([]);
  // Quién firma cada orden, por orden_id. Es la lista del CAPÍTULO IV y es la
  // misma de la que sale el envío: no se escribe dos veces.
  const [aprobadores, setAprobadores] = useState({});
  // Los envíos de cada orden, por orden_id: la constancia de cuándo salió
  // cada correo, a quién y si fue una insistencia.
  const [envios, setEnvios] = useState({});
  // Las cotizaciones de cada orden, por orden_id, y sus enlaces para abrirlas.
  const [cotizaciones, setCotizaciones] = useState({});
  // Lo que cuesta la orden y no es una partida: fletes, mano de obra, alquileres.
  const [gastos, setGastos] = useState({});
  const [nuevoGasto, setNuevoGasto] = useState(null);
  const [plazoAbierto, setPlazoAbierto] = useState(null);
  const [enlacesCot, setEnlacesCot] = useState({});
  // Lo cargado a cada adición, por partida: { [lineaId]: [{ fecha, proveedor, monto, archivo, … }] }.
  const [facturasPartida, setFacturasPartida] = useState({});
  // Los beneficios que dejaron las órdenes: la liquidación interna los usa
  // para saber qué partidas ya se compraron y a cuánto.
  const [beneficiosOC, setBeneficiosOC] = useState([]);
  // Lo que falta para que el costo se guarde: la migración 125, casi siempre.
  const [avisoCosto, setAvisoCosto] = useState("");
  const [leyendoCot, setLeyendoCot] = useState(null);   // { ordenId, paso }
  const [verRenglones, setVerRenglones] = useState(null);
  const [verLiquidacion, setVerLiquidacion] = useState(false);
  const [insistiendo, setInsistiendo] = useState(null);   // id de la orden a la que se le está insistiendo
  // Lo que contesta "traer los de siempre", al lado del botón y no arriba de
  // la pantalla: un aviso que aparece a dos pantallas de distancia del botón
  // que se apretó se lee como que el botón no hizo nada.
  const [avisoGente, setAvisoGente] = useState(null);     // { ordenId, texto }
  const [traerDe, setTraerDe] = useState(null);           // { ordenId, gente, elegidos }
  const cotRef = useRef(null);
  const cotPara = useRef(null);

  const puedeEditar = puede?.("obras.crear") !== false;
  // UNA CELDA QUE SE PUEDE ESCRIBIR TIENE QUE PARECERLO.
  //
  // Las hice sin borde para que la tabla siguiera leyéndose como una tabla, y
  // el resultado fue peor que no poder editar: se podía, y no había manera de
  // saberlo. Un campo invisible que guarda al salir es un campo que nadie usa.
  // Borde tenue y fondo blanco: se lee igual y se ve que se toca.
  const celda = { border: `1px solid ${colors.border}`, borderRadius: 5, padding: "3px 6px",
    fontSize: 12, fontFamily: colors.font, color: colors.ink, background: "#fff", outline: "none" };
  // El visto es del Director y de nadie más: es el que responde por el precio
  // que sale de la oficina.
  const esDirector = currentUser?.role === "owner";

  // Los envíos por los que ya se preguntó si llegaron, para no repetir.
  const preguntados = useRef(new Set());
  const cargar = useCallback(async () => {
    const r = await cargarOrdenes(obra.id);
    setSinTablas(r.sinTablas);
    setOrdenes(r.ordenes);
    setLineas(r.lineas);
    setFotos(r.fotos || {});
    const todas = Object.values(r.fotos || {}).flat();
    if (todas.length) setEnlaces(await enlacesDeSoportes(todas));
    const firmantes = await aprobacionesDeOrdenes((r.ordenes || []).map(o => o.id));
    setAprobadores(firmantes);
    // ¿LES LLEGÓ? Al mandar queda "enviado", que solo dice que el pedido
    // entró; el rebote aparece minutos después. Acá se vuelve a preguntar por
    // los envíos de los que todavía no se sabe —una vez por envío, y sin
    // frenar la pantalla—, y si alguno cambió se vuelven a leer los firmantes:
    // el "no le llegó" y el "el correo rebotó" ya estaban dibujados, les
    // faltaba el dato.
    const falta = porConfirmar(firmantes, preguntados.current);
    if (falta.ordenes.length) {
      falta.claves.forEach(k => preguntados.current.add(k));
      confirmarEntregas(falta.ordenes).then(async e => {
        if (e.cambiaron) setAprobadores(await aprobacionesDeOrdenes((r.ordenes || []).map(o => o.id)));
      });
    }
    setEnvios(await enviosDeOrdenes((r.ordenes || []).map(o => o.id)));

    // LA COTIZACIÓN Y LO QUE DEJA. Se recalcula acá, al abrir, porque una
    // orden también se aprueba sola desde el portal cuando firman todos, y
    // ahí no pasa por la oficina: si el beneficio naciera solo al aprobar
    // desde acá, las que aprueba el cliente no llegarían nunca a la obra.
    const c = await cotizacionesDe((r.ordenes || []).map(o => o.id));
    setCotizaciones(c.porOrden);
    const g = await gastosDe((r.ordenes || []).map(o => o.id));
    setGastos(g.porOrden);
    setEnlacesCot(await enlacesDeCotizaciones(Object.values(c.porOrden).flat()));
    setFacturasPartida(await facturasEnLasPartidas(Object.values(r.lineas || {}).flat().map(l => l.id)));
    const sync = await sincronizarBeneficios(obra.id);
    setAvisoCosto(c.error || sync.error || "");
    const { data: bs } = await supabase.from("obra_beneficios").select("*")
      .eq("obra_id", obra.id).not("orden_cambio_id", "is", null);
    setBeneficiosOC(bs || []);
  }, [obra.id]);
  useEffect(() => { cargar(); }, [cargar]);

  // LAS ÓRDENES GUARDAN SU ORDEN, SOLAS.
  //
  // Si falta un número en la serie y la orden que le sigue todavía no salió
  // de la oficina —en borrador, sin haberse mandado ni pedido el visto—, baja
  // a ocupar el lugar en cuanto se abre la pantalla. Con un botón dependía de
  // que alguien lo viera y lo apretara, y mientras tanto el PDF salía con el
  // número equivocado. La que ya se mandó o se aprobó no se toca nunca.
  const acomodando = useRef(false);
  useEffect(() => {
    if (!puedeEditar || acomodando.current || !huecosQueSeCierran(ordenes).length) return;
    acomodando.current = true;
    (async () => {
      const h = await cerrarHuecos(obra.id);
      if (h.error) setAviso(h.error);
      else if (h.cambios.length) {
        await cargar(); onCambio?.();
        setAviso(`Se acomodó la numeración: ${h.cambios.map(p => `la ${p.codigoDe} ahora es la ${p.codigoA}`).join(", ")}.`);
      }
      acomodando.current = false;
    })();
  }, [ordenes, puedeEditar, obra?.id, cargar, onCambio]);

  // A quién se le manda: la gente del proyecto que ya está cargada, de las
  // dos listas donde vive —los convocados del acta y los invitados del
  // pipeline—. El que arma la orden no tiene por qué saber en cuál quedó cada
  // uno: lo que no aparece acá se termina tipeando de nuevo.
  useEffect(() => {
    if (!obra.lead_id) return;
    gentePara(obra.lead_id).then(setInvitados);
  }, [obra.lead_id]);

  // La base de la que se saca y sobre la que se agrega es el PRESUPUESTO
  // CONTRATADO. Lo que entró por órdenes anteriores no se ofrece: una orden no
  // se arma sobre otra orden, se arma sobre el contrato.
  const rubrosBase = rubros.filter(r => r.origen !== "orden_cambio");
  // Lo que otras órdenes ya le movieron a cada uno, para verlo al elegirlo.
  const yaMovido = loQueYaSeMovio(rubrosBase, { ordenes, lineas }, fmt);
  // SOLO CAMBIAR LA CANTIDAD de un rubro: se guarda como la adición o la
  // reducción que hace falta. Si la orden ya lo movía, se corrige esa partida
  // en vez de sumar otra por lo mismo.
  const guardarLaCantidad = async (o, suyas) => {
    const { hoy, nueva: _, ...partida } = linea;
    const ya = lasQueYaLoMueven(suyas, { id: linea.obra_rubro_id, numero: linea.rubro_codigo });
    if (ya.length > 1) return { error: `ese rubro está en ${ya.length} partidas de esta orden; corregí la cantidad en la tabla de arriba` };
    if (!ya.length) return agregarLinea(o.id, { ...partida, clase: "mas", orden: suyas.length }, suyas);
    const cambiaDeLado = ya[0].tipo !== partida.tipo;
    return guardarLinea(ya[0].id, { cantidad: partida.cantidad, ...(cambiaDeLado ? {
      tipo: partida.tipo, obra_rubro_id: partida.obra_rubro_id, precio_unitario: partida.precio_unitario,
      item: siguienteItem(suyas.filter(l => l.id !== ya[0].id), partida.tipo),
      ...(partida.tipo === "quita" ? { costo_unitario: null } : { clase: "mas" }),
    } : {}) });
  };
  // Contra qué se lee el número nuevo: la línea base y lo ya pactado después.
  const resumen = {
    base: rubros.filter(r => r.origen !== "orden_cambio").reduce((s, r) => s + (Number(r.total_base) || 0), 0),
    adicionales: rubros.filter(r => r.origen === "orden_cambio").reduce((s, r) => s + (Number(r.total_base) || 0), 0),
  };
  // Lo que de verdad cuenta contra el contrato: aprobado y no anulado. Una
  // orden enviada todavía se está discutiendo, y una anulada no pasó nunca.
  const totalVigente = ordenes
    .filter(mandaEnElControl)
    .reduce((t, o) => t + subtotales(lineas[o.id] || []).total, 0);

  // Las que esperan una firma, con el monto de sus partidas puesto: la plata
  // parada es lo que ordena la lista de a quién llamar primero.
  const porFirmar = pendientes(
    ordenes.map(o => ({ ...o, monto: subtotales(lineas[o.id] || []).total })),
    aprobadores,
  );
  const esperando = resumenPendientes(porFirmar);
  // Los alquileres que se pasan de plazo o están por pasarse.
  const avisanPlazo = plazosQueAvisan(ordenes);
  // EL IVA DE LA OBRA, que es el de sus rubros: la orden se cotiza sin IVA y
  // el documento lo suma al pie, para que su total sea el que entra al control.
  const ivaDeLaObra = Number(rubros.find(r => r.iva_pct != null)?.iva_pct) || 0;

  // ¿EL CONTROL DICE LO MISMO QUE LAS ÓRDENES?
  //
  // Se revisa solo, cada vez que se abre el panel. Hasta ahora, descubrir que
  // a una orden aprobada le faltaba un rubro en el control requería sentarse a
  // sumar a mano sus partidas contra su papel, y eso no lo hace nadie: lo que
  // se veía era un capítulo que sumaba raro, meses después.
  const cuadre = cuadreDeOrdenes({
    ordenes, lineasPorOrden: lineas,
    rubrosDeOrdenes: rubros.filter(r => r.orden_cambio_id),
    obra, iva: ivaDeLaObra,
  });
  // Un capítulo partido en dos no mueve ningún total, así que nada lo denuncia
  // solo: el rubro está, suma, y quien lo busca en su capítulo no lo encuentra.
  const partidos = capitulosPartidos(rubros);
  // El estado de firma de cada orden, para decirlo en su propia fila y no en
  // una lista aparte que repite las mismas órdenes.
  const firmaDe = new Map(porFirmar.map(p => [Number(p.orden.id), p]));

  // LOS DE SIEMPRE.
  //
  // La fiscalización y el cliente son los mismos todo el año. Volver a
  // escribir sus correos en cada orden es donde se cuela la letra cambiada que
  // después rebota —y un correo de aprobación que rebota no se nota: se
  // parece a un cliente que no contestó—. Trae la gente del proyecto que
  // recibe órdenes y no está ya en la lista.
  /** De dónde salió esta persona, dicho para quien elige. */
  const deDonde = deDondeSale;

  async function traerLosDeSiempre(o) {
    setAvisoGente(null);
    const ya = new Set((aprobadores[o.id] || []).map(a => String(a.email || "").toLowerCase()));
    let gente = invitados.filter(i => !ya.has(String(i.email).toLowerCase()))
      .map(g => ({ ...g, proyectos: [deDonde(g)] }));

    // UNA OBRA NUEVA NO TIENE A NADIE TODAVÍA, y decirle "ya están todos" es
    // mentirle: no hay ninguno. Lo que sí hay casi siempre es la misma gente
    // en otra obra del mismo cliente.
    if (!gente.length && !invitados.length) {
      gente = (await genteDeOtrosProyectos(obra.lead_id)).filter(g => !ya.has(g.email));
    }
    if (!gente.length) {
      setAvisoGente({ ordenId: o.id, texto: invitados.length
        ? `Ya están los ${invitados.length} del proyecto en esta lista.`
        : "Este proyecto todavía no tiene gente cargada, y no hay de dónde traerla. "
          + "Agregá quien firma a mano: desde la próxima orden ya los trae solos." });
      return;
    }
    // Vienen marcados los que ya recibieron una orden de este proyecto o son
    // de los de siempre: destildar uno es más rápido que tildar cuatro.
    setTraerDe({
      ordenId: o.id, gente,
      elegidos: new Set(gente.filter(g => g.deSiempre || g.recibe_ordenes || g.deOrdenes).map(g => g.email)),
    });
  }

  /**
   * PEGAR, ARRASTRAR O ELEGIR: las tres cosas terminan en el mismo soporte.
   *
   * La foto de lo que se encontró llega por WhatsApp y se mira en la pantalla.
   * Lo natural es recortarla y pegarla, no guardarla en Descargas con un
   * nombre que nadie va a volver a encontrar para después buscarla en un
   * diálogo de archivos. Y las fotos de un hallazgo nunca son una: son cuatro.
   */
  const soportar = useCallback(async (orden, archivos, descripcion = "") => {
    const lista = [...(archivos || [])].filter(f => /^image\//.test(f.type || ""));
    if (!lista.length) { setAviso("Eso no es una imagen: el soporte se ve en el PDF y en el correo."); return; }
    setSubiendo(true); setAviso("");
    let cuantas = (fotos[orden.id] || []).length;
    for (const f of lista) {
      const r = await subirSoporte(orden, f, descripcion, currentUser, cuantas++);
      if (r.error) { setAviso(r.error); break; }
    }
    setSubiendo(false);
    await cargar();
  }, [fotos, currentUser, cargar]);

  // Se pega en toda la ventana mientras hay una orden abierta: no hay dónde
  // "hacer foco" para pegar, y pedirle a alguien que haga clic en el lugar
  // correcto antes de pegar es pedirle que adivine. Con el modal de una orden
  // nueva abierto manda el modal, que tiene su propio pegado.
  useEffect(() => {
    if (!abierta || nueva || mandando) return;
    const alPegar = ev => {
      const items = [...(ev.clipboardData?.items || [])];
      const item = items.find(i => i.kind === "file" && /^image\//.test(i.type));
      if (!item) return;
      const archivo = item.getAsFile();
      const orden = ordenes.find(x => x.id === abierta);
      if (!archivo || !orden || !puedeEditar || orden.estado === "aprobada") return;
      ev.preventDefault();
      soportar(orden, [archivo]);
    };
    window.addEventListener("paste", alPegar);
    return () => window.removeEventListener("paste", alPegar);
  }, [abierta, nueva, mandando, ordenes, puedeEditar, soportar]);

  // NOVA ORDENA EL ARGUMENTO también al corregir la orden desde la lista, no solo
  // en la ventana donde se arma: es el mismo botón (Hernán, 14/12/2026). Lo que
  // estaba escrito queda a mano, por si lo ordenado no convence.
  const argumentos = useRef({});
  const [novaArgumento, setNovaArgumento] = useState({});   // { [ordenId]: { ocupado, previo, error } }
  async function ordenarElArgumento(o) {
    const original = String(argumentos.current[o.id]?.value ?? o.justificacion ?? "").trim();
    if (!original) { setNovaArgumento(v => ({ ...v, [o.id]: { error: "Primero escribí los argumentos: NOVA ordena lo escrito, no lo inventa." } })); return; }
    setNovaArgumento(v => ({ ...v, [o.id]: { ocupado: true } }));
    const r = await ordenarArgumento(original);
    if (r.error) { setNovaArgumento(v => ({ ...v, [o.id]: { error: r.error } })); return; }
    const ok = await hacer(() => guardarOrden(o.id, { justificacion: r.texto }));
    setNovaArgumento(v => ({ ...v, [o.id]: ok ? { previo: original } : {} }));
  }
  async function dejarComoLoEscribi(o) {
    const previo = novaArgumento[o.id]?.previo;
    if (previo == null) return;
    if (await hacer(() => guardarOrden(o.id, { justificacion: previo }))) setNovaArgumento(v => ({ ...v, [o.id]: {} }));
  }

  async function hacer(fn) {
    setOcupado(true); setAviso("");
    const err = await fn();
    setOcupado(false);
    if (typeof err === "string" && err) { setAviso(err); return false; }
    await cargar(); onCambio?.();
    return true;
  }

  // CAMBIAR QUIÉN APRUEBA DESPUÉS DE MANDARLA. La lista se cierra con el
  // envío —el nombre y el correo son los del documento que salió—, pero si
  // la firma de uno alcanza, el otro pasa a solo copia: no se le reclama una
  // firma que no hace falta. Y si con eso ya firmaron todos los que tenían
  // que firmar, la orden entra al presupuesto por el mismo camino que cuando
  // la aprueba la oficina.
  async function cambiarPapel(o, a2, aprueba) {
    if (a2.envio_at && !aprueba && !window.confirm(
      `${a2.nombre || a2.email} ya recibió la orden para firmarla. ¿Pasa a solo copia?\n\n`
      + "Su firma deja de hacer falta. Si los demás ya aprobaron, la orden queda aprobada y entra al presupuesto.")) return;
    await hacer(async () => {
      const r = await guardarAprobador({ id: a2.id, aprueba });
      if (r.error) return r.error;
      if (aprueba || o.estado === "aprobada") return null;
      // ¿Ya firmaron todos los que quedan? La misma cuenta que el portal: solo
      // los que recibieron su enlace y tienen que firmar, ninguno con una
      // objeción sin resolver.
      const quedan = (aprobadores[o.id] || []).filter(x => x.id !== a2.id && x.envio_at && x.aprueba !== false);
      const todos = quedan.length > 0 && quedan.every(x => x.aprobado_at && !String(x.observacion || "").trim());
      if (!todos) return null;
      const ra = await aprobarOrden(o, lineas[o.id] || [], currentUser,
        { aprobada_por: quedan.map(x => x.nombre || x.email).join(", ") });
      return typeof ra === "string" ? ra : ra?.error || null;
    });
  }

  /**
   * Subir la cotización de una orden que ya existe.
   *
   * La orden se escribe el día del problema y la cotización llega una semana
   * después; o es una orden vieja, aprobada antes de que esto existiera, y
   * hay que cargarle el costo para poder liquidarla. En un borrador sin
   * partidas, los renglones entran como partidas; en el resto se guarda el
   * papel y el costo se pone partida por partida.
   */
  async function subirCotizacion(o, original) {
    if (!original) return;
    setLeyendoCot({ ordenId: o.id, paso: "" }); setAviso("");
    try {
      const leida = await leerConNova(original, rubros, paso => setLeyendoCot({ ordenId: o.id, paso: paso || "" }));
      const rc = await guardarCotizacion(o.id, leida.archivo, leida, currentUser);
      if (rc.error) throw new Error(rc.error);
      const suyas = lineas[o.id] || [];
      const vacia = !suyas.some(l => l.tipo !== "quita");
      let hecho = "";
      if (puedeEditar && o.estado !== "aprobada" && vacia) {
        const err = await agregarPartidas(o, rc.cotizacion, suyas);
        if (err) throw new Error(err);
        hecho = `Entraron ${(rc.cotizacion.items || []).length} partidas con su costo.`;
      } else if (puedeEditar) {
        // EL COSTO BAJA SOLO A LAS PARTIDAS.
        //
        // Antes esto era un enlace gris que decía "tomar los costos en orden",
        // y si no se lo apretaba la cotización quedaba adentro de la orden con
        // el margen sin saberse. Pasó con la OC-01 de Plaza Lagos: cotizada en
        // $1.389,75 contra $1.726,64 cobrados, y el beneficio invisible.
        //
        // Quien sube una cotización ya dijo lo que quería decir —"esto es lo
        // que me cuesta"—. Lo que no se puede emparejar no se inventa: se dice.
        hecho = await ponerLosCostos(o, rc.cotizacion, suyas);
      }
      // ¿LO LEÍDO DA LO QUE DICE EL PAPEL? Si los renglones no suman el
      // subtotal de la proforma, algo se leyó mal y eso tiene que saberse antes
      // de que el número se convierta en un margen.
      const q = leida.cuadre;
      setAviso([
        q && !q.cuadra
          ? `Ojo: los renglones leídos suman $${fmt(q.suma)} y la proforma dice $${fmt(q.subtotal)} de subtotal`
            + `${q.parece ? ` — ${q.parece}` : ""}. Revisá contra el papel antes de usar este costo.`
          : "",
        hecho,
        leida.cortado ? "La cotización era larga y NOVA se quedó sin espacio: revisá el final contra el papel." : "",
      ].filter(Boolean).join(" "));
    } catch (e) {
      setAviso(e.message);
    }
    setLeyendoCot(null);
    await cargar(); onCambio?.();
  }

  /**
   * Los costos de la cotización, puestos en las partidas que les tocan.
   *
   * @returns el texto de qué hizo, para decirlo en la pantalla.
   */
  async function ponerLosCostos(o, cot, suyas) {
    const { pone, sinCosto, sinUsar } = emparejarCostos(suyas, cot.items || [], cot.iva, cot.neta !== false);
    for (const x of pone) {
      const r = await guardarLinea(x.id, { costo_unitario: x.costo_unitario, cotizacion_id: cot.id });
      if (r.error) return `No se pudo guardar el costo: ${r.error}`;
    }
    const porNombre = pone.filter(x => x.como === "por el nombre").length;
    return [
      pone.length
        ? `NOVA le puso el costo a ${pone.length} ${pone.length === 1 ? "partida" : "partidas"}`
          + `${porNombre === pone.length ? " emparejándolas por el nombre" : porNombre ? "" : " por su posición en la proforma"}.`
        : "NOVA leyó la cotización pero no pudo emparejar ningún renglón con las partidas.",
      sinCosto.length ? `Quedan sin costo: ${sinCosto.join(", ")} — ponéselo a mano en la columna COSTO U.` : "",
      sinUsar.length ? `Renglones de la proforma que no están en la orden: ${sinUsar.join(", ")}.` : "",
    ].filter(Boolean).join(" ");
  }

  /** Los renglones de una cotización, como partidas de la orden con su costo. */
  async function agregarPartidas(o, c, yaPuestas) {
    const puestas = [...yaPuestas];
    for (const p of partidasDeCotizacion(c.items || [], c.iva, c.neta !== false)) {
      const r = await agregarLinea(o.id, { ...p, orden: puestas.length, cotizacion_id: c.id }, puestas);
      if (r.error) return r.error;
      puestas.push(r.linea);
    }
    return null;
  }


  if (sinTablas) {
    return (
      <div style={{ fontSize: 12.5, color: colors.warning, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: colors.radiusMd, padding: 14 }}>
        Falta correr la migración 056 en Supabase para usar las órdenes de cambio.
      </div>
    );
  }

  // El cuadro de revisión de la orden que se está por mandar, sin los que ya
  // recibieron la suya: a esos no se les vuelve a mandar por error.
  const correoValido = e => /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(String(e || "").trim());
  const enElCuadro = mandando
    ? (aprobadores[mandando.orden.id] || []).filter(a => !a.envio_at && correoValido(a.email))
    : [];

  /**
   * LA GENTE DE LA ORDEN, EN UNA SOLA LISTA CON UNA SOLA DECISIÓN.
   *
   * Había cuatro listas y dos casillas por persona —"se le manda" y "aprueba"—
   * y eso presentaba como dos cosas lo que es una: el que firma es el que
   * aprueba, y el resto solo la ve. No existe un tercer estado.
   *
   * Entonces cada persona tiene un solo interruptor con dos posiciones:
   * APRUEBA —recibe su enlace, firma el cuadro del PDF y la orden no entra al
   * presupuesto hasta que conteste— o SOLO LA VE —le llega el documento, sin
   * botón—. Y afuera de la lista, nadie.
   */
  function genteDeLaOrden(orden) {
    const filas = [];
    const puesto = new Set();
    // Los que ya están en el cuadro de revisión de esta orden, con lo suyo.
    for (const a of (aprobadores[orden.id] || [])) {
      const email = String(a.email || "").trim().toLowerCase();
      if (!correoValido(email) || puesto.has(email)) continue;
      puesto.add(email);
      filas.push({
        id: a.id, nombre: a.nombre || "", empresa: a.empresa || "", rol: a.rol || "", email,
        // Al que ya le salió la suya no se le vuelve a mandar por error.
        ya: !!a.envio_at, firmo: !!a.aprobado_at, objeto: !!a.observacion,
        modo: a.envio_at ? "no" : (a.aprueba === false ? "ve" : "aprueba"),
      });
    }
    // Y el resto del directorio del proyecto, apagado: no todas las órdenes le
    // interesan a los quince, y mandársela a todos es como se consigue que
    // dejen de abrirlas.
    for (const i of invitados) {
      const email = String(i.email || "").trim().toLowerCase();
      if (!correoValido(email) || puesto.has(email)) continue;
      puesto.add(email);
      filas.push({ id: null, nombre: i.nombre || "", empresa: i.empresa || "", rol: i.rol || "", email,
        modo: i.recibe_ordenes ? "ve" : "no" });
    }
    return filas;
  }

  /**
   * QUIÉN FIRMA Y QUIÉN RECIBE COPIA, resuelto una sola vez.
   *
   * El cuadro de envío tiene cuatro listas que se parecen —la gente del
   * proyecto, los que ya están en el cuadro de revisión, los que se escriben a
   * mano y los "otros correos"— y cada una significa algo distinto. Antes esta
   * cuenta vivía adentro del botón Enviar, así que la pantalla no podía decir
   * qué iba a pasar: se apretaba y se averiguaba después, cuando el correo ya
   * había salido.
   *
   * Firmar no es un detalle de forma: el que firma recibe SU enlace y la orden
   * no entra al presupuesto hasta que él apruebe. Agregar a alguien de más en
   * esa lista es dejar la orden esperando una firma que nadie pidió.
   */
  function armarEnvio(m) {
    if (!m) return { firman: [], copias: [] };
    const gente = (m.gente || []).filter(g => correoValido(g.email));
    const firman = gente.filter(g => g.modo === "aprueba")
      .map(g => ({ id: g.id || undefined, nombre: g.nombre || "", empresa: g.empresa || "", rol: g.rol || "", email: g.email }));
    const queFirman = new Set(firman.map(a => a.email));
    const sueltos = String(m.sueltos || "").split(/[,;\s]+/).map(x => x.trim().toLowerCase()).filter(correoValido);
    const copias = [...new Set([...gente.filter(g => g.modo === "ve").map(g => g.email), ...sueltos])]
      .filter(c => !queFirman.has(c));
    return { firman, copias };
  }

  const chip = estado => {
    const e = ESTADOS_ORDEN[estado] || ESTADOS_ORDEN.borrador;
    const c = { muted: colors.muted, warning: colors.warning, success: colors.success, danger: colors.danger }[e.color];
    return <span title={e.pista} style={{ fontSize: 9.5, fontWeight: 700, color: "#fff", background: c, borderRadius: 10, padding: "2px 7px", letterSpacing: 0.3 }}>{e.label.toUpperCase()}</span>;
  };

  return (
    <div style={{ fontFamily: colors.font }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 200 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: colors.ink }}>Órdenes de cambio</div>
          <div style={{ fontSize: 11, color: colors.muted, lineHeight: 1.5 }}>
            Adicionales y disminuciones acordados después del contrato. No tocan el presupuesto aprobado: se
            aprueban aparte y entran al control como adicionales.
          </div>
        </div>
        {puedeEditar && (
          <Button variant="primary" size="sm" onClick={() => setNueva(true)}>
            <Plus size={13} /> Nueva orden de cambio
          </Button>
        )}
      </div>

      {/* LA COTIZACIÓN SIMPLE, ANTES DE LA ORDEN (Hernán, 29/12/2026): pocas
          líneas para mandarle al cliente. Aprobada, pasa a orden de cambio con
          las mismas líneas y aparece en la lista de abajo. */}
      <CotizacionesSimples obra={obra} proyecto={proyecto || obra?.nombre || ""} ivaDeLaObra={ivaDeLaObra} ordenes={ordenes}
        currentUser={currentUser} puedeEditar={puedeEditar} onVerOrden={id => setAbierta(id)}
        onPasada={async orden => { await cargar(); onCambio?.(); if (orden?.id) setAbierta(orden.id); }} />

      {/* LO QUE NO CUADRA, ARRIBA Y SIN QUE NADIE LO BUSQUE.
          Una orden aprobada y el control son dos lugares que pueden decir
          cosas distintas, y hasta ahora descubrirlo era sentarse a sumar a
          mano. Buscar errores a mano no es el trabajo de nadie. */}
      {partidos.length > 0 && (
        <div style={{ background: colors.warningSoft, border: `1px solid ${colors.warning}`,
          borderRadius: colors.radiusMd, padding: "9px 12px", margin: "8px 0", fontSize: 11.5,
          color: colors.inkSoft, lineHeight: 1.5 }}>
          <strong style={{ color: colors.warning }}>
            {partidos.length === 1 ? "Un capítulo está partido en dos" : `${partidos.length} capítulos están partidos`}
          </strong>{" "}
          — {partidos.map(p => p.capitulo).join(", ")}. Sus rubros aparecen en dos bloques distintos del control
          con el mismo nombre: están y suman, pero el que los busca en su capítulo no los encuentra.
        </div>
      )}

      {/* LAS ÓRDENES GUARDAN SU ORDEN. Si falta un número en la serie se dice
          acá, y si la que le sigue todavía no salió de la oficina, baja a
          ocupar el lugar con un clic. La que ya se mandó o se aprobó no se
          toca: su número está en un papel que alguien tiene. */}
      {(() => {
        const faltan = numerosQueFaltan(ordenes);
        if (!faltan.length) return null;
        const plan = huecosQueSeCierran(ordenes);
        return (
          <div style={{ background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: colors.radiusMd,
            padding: "9px 12px", margin: "8px 0", fontSize: 12, color: colors.ink, lineHeight: 1.5 }}>
            <strong style={{ color: colors.warning }}>
              La numeración tiene un hueco: {faltan.length === 1 ? "falta la" : "faltan las"} {faltan.map(codigoPrincipal).join(", ")}.
            </strong>{" "}
            {plan.length > 0 ? (
              <>
                {plan.map(p => `La ${p.codigoDe} pasa a ser la ${p.codigoA}`).join(". ")}:
                {" "}{plan.length === 1 ? "está en borrador y nunca se mandó" : "están en borrador y nunca se mandaron"}.
                {puedeEditar && (
                  <button disabled={ocupado} onClick={() => hacer(async () => (await cerrarHuecos(obra.id)).error || null)}
                    style={{ marginLeft: 8, background: colors.warning, color: "#fff", border: "none", borderRadius: 7,
                      padding: "4px 11px", fontSize: 11.5, fontWeight: 700, cursor: "pointer", fontFamily: colors.font }}>
                    Renumerar
                  </button>
                )}
              </>
            ) : (
              <>Las órdenes que siguen ya se mandaron o se aprobaron, y su número no se cambia. La próxima orden
                nueva va a tomar ese número.</>
            )}
          </div>
        );
      })()}

      {cuadre.mal.length > 0 && (
        <div style={{ background: "#FEF2F2", border: `1px solid ${colors.danger}`, borderRadius: colors.radiusMd,
          padding: "9px 12px", margin: "8px 0" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: colors.danger, marginBottom: 3 }}>
            {cuadreComoSeDice(cuadre)}
          </div>
          {cuadre.mal.map(f => (
            <div key={f.id} style={{ fontSize: 11.5, color: colors.inkSoft, lineHeight: 1.5 }}>
              <strong>{f.codigo}</strong>: {f.problema}
              {" · "}el papel dice ${fmt(f.esperado)} y el control tiene ${fmt(f.enControl)}
            </div>
          ))}
          <div style={{ fontSize: 10.5, color: colors.muted, marginTop: 3 }}>
            Desaprobar y volver a aprobar la orden rehace sus rubros con las reglas de hoy.
          </div>
        </div>
      )}

      {/* El consolidado, siempre a mano: es el documento que se entrega, y sus
          números son los que se citan en cualquier conversación de obra. */}
      {ordenes.length > 0 && (
        <div style={{ display: "flex", alignItems: "center", gap: 12, background: colors.bg, borderRadius: colors.radiusMd,
          padding: "9px 12px", margin: "8px 0", flexWrap: "wrap" }}>
          <div style={{ display: "flex", gap: 14, flexWrap: "wrap", flex: 1, minWidth: 200 }}>
            {[["Órdenes", ordenes.length],
              ["Aprobadas", ordenes.filter(mandaEnElControl).length],
              ["Ejecutadas", ordenes.filter(o => o.ejecucion === "ejecutado" && !o.anulada).length],
              ["Anuladas", ordenes.filter(o => o.anulada).length]].map(([k, v]) => (
              <div key={k}>
                <div style={{ fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.3 }}>{k.toUpperCase()}</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: colors.ink }}>{v}</div>
              </div>
            ))}
            <div>
              <div style={{ fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.3 }}>VIGENTE</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: totalVigente < 0 ? colors.danger : colors.brand }}>
                {totalVigente < 0 ? "−" : "+"}${fmt(Math.abs(totalVigente))}
              </div>
            </div>
            {/* LO QUE DEJAN, A LA VISTA. Era el número que había que ir a
                buscar detrás de un botón que decía "Liquidación interna", y es
                el que contesta la única pregunta que uno se hace mirando esta
                pantalla: de todo esto, cuánto queda. */}
            {(() => {
              const liq = liquidacionInterna({ ordenes, lineasPorOrden: lineas, beneficios: beneficiosOC,
                cotizaciones, gastosPorOrden: gastos, subtotalesDe: subtotales, codigoDe });
              if (!liq.total.cobradoConCosto && !liq.enCamino.cobradoConCosto) return null;
              const m = liq.total.margen;
              return (
                <div title="Lo cobrado menos lo que cuesta, en las órdenes aprobadas. Interno: no sale al cliente.">
                  <div style={{ fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.3 }}>DEJAN</div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: m < 0 ? colors.danger : colors.success }}>
                    {m < 0 ? "−" : ""}${fmt(Math.abs(m))}
                    {liq.total.pct != null && <span style={{ fontSize: 11, fontWeight: 600 }}> · {liq.total.pct}%</span>}
                  </div>
                </div>
              );
            })()}
          </div>
          <Button variant="primary" size="sm" disabled={consolidando}
            onClick={async () => {
              setConsolidando(true); setAviso("");
              try {
                const doc = await pdfConsolidado({
                  ordenes, lineasPorOrden: lineas, fotosPorOrden: fotos, enlaces,
                  obra, proyecto, resumenContrato: resumen, subtotalesDe: subtotales, codigoDe, rubros,
                  // El mismo IVA y los mismos firmantes que lleva el PDF de
                  // cada orden sola: la hoja del consolidado es esa orden.
                  iva: ivaDeLaObra, aprobadores,
                });
                doc.save(`Órdenes de cambio - ${proyecto || obra.nombre}.pdf`);
              } catch (e) { setAviso("No se pudo armar el consolidado: " + e.message); }
              setConsolidando(false);
            }}>
            <FileText size={13} /> {consolidando ? "Armando…" : "Consolidado en PDF"}
          </Button>
          {/* La liquidación interna, aparte del consolidado y nunca dentro de
              él: el consolidado lo firma el cliente, y lo que cuesta cada
              orden es de la oficina. */}
          <Button variant={verLiquidacion ? "primary" : "outline"} size="sm" onClick={() => setVerLiquidacion(v => !v)}>
            {verLiquidacion ? "Ocultar" : "Cuánto deja cada orden"}
          </Button>
        </div>
      )}

      {/* ── LO QUE SE ESTÁ PASANDO DE PLAZO ─────────────────────────────────
          El generador se alquiló por quince días y hoy es el diecisiete: sigue
          en la obra, el proveedor sigue facturando, y la orden que lo cubría se
          quedó en quince. Eso no se descubre solo — se descubre con la factura
          del mes siguiente, o no se descubre y se paga. */}
      {avisanPlazo.length > 0 && (
        <div style={{ background: colors.surface, border: `1px solid ${colors.dangerBorder}`,
          borderLeft: `3px solid ${colors.danger}`, borderRadius: colors.radiusMd, padding: "10px 12px", margin: "8px 0" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2 }}>
            <Clock size={14} color={colors.danger} />
            <div style={{ fontSize: 12, fontWeight: 700, color: colors.ink }}>
              {avisanPlazo.some(x => x.v.vencida) ? "Se pasó el plazo de lo alquilado" : "Está por vencer un plazo"}
            </div>
          </div>
          {avisanPlazo.map(({ orden: o2, v }) => (
            <div key={o2.id} style={{ display: "flex", gap: 9, alignItems: "flex-start", padding: "5px 0",
              borderTop: `1px solid ${colors.border}`, flexWrap: "wrap" }}>
              <div style={{ flex: 1, minWidth: 200 }}>
                <button onClick={() => setAbierta(o2.id)}
                  style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font,
                    fontSize: 12.5, fontWeight: 700, color: colors.brand, textAlign: "left" }}>
                  {codigoDe(o2)} · {o2.titulo || "sin título"}
                </button>
                <div style={{ fontSize: 11.5, color: v.vencida ? colors.danger : colors.warning, lineHeight: 1.5 }}>
                  {v.texto}.{" "}
                  {v.vencida
                    ? "Lo que siga costando no está en ninguna orden: extendela o devolvé el equipo."
                    : "Si va a seguir, conviene pedir la extensión ahora."}
                </div>
              </div>
              {puedeEditar && (
                <Button variant="outline" size="sm" disabled={ocupado}
                  title="Ya se devolvió o ya terminó: deja de avisar, y las fechas quedan"
                  onClick={() => hacer(() => guardarOrden(o2.id, { cubre_cerrado_at: new Date().toISOString() }))}>
                  Ya se devolvió
                </Button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ── LO QUE EL CLIENTE NO FIRMA ──────────────────────────────────────
          Una orden enviada y sin aprobar es trabajo que no se ejecuta, o peor:
          trabajo ya ejecutado que nadie se comprometió a pagar. El problema no
          es que falte la firma: es que no se sabe que falta. El residente la
          mandó hace tres semanas, el fiscalizador nunca la abrió, y nadie se
          enteró hasta que hubo que cobrarla.

          Acá está la lista para insistir, con cuántos días lleva cada una y
          cuánta plata hay parada. Y el botón que insiste, que hasta ahora era
          un WhatsApp del que no quedaba constancia. */}
      {/* ARRIBA, SOLO EL TITULAR. La lista de las que esperan firma repetía
          una por una las órdenes que están listadas abajo, con su mismo
          nombre y su mismo monto: dos veces lo mismo en la misma pantalla, y
          la de abajo —que es la que se abre y se trabaja— era la que menos
          contaba. Lo que esa lista tenía de propio —quién falta, si lo abrió
          y no contestó, si el correo rebotó, el botón de insistir— ahora vive
          en cada orden, que es donde se mira. */}
      {porFirmar.length > 0 && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap",
          background: colors.surface, border: `1px solid ${esperando.vencidas ? colors.dangerBorder : colors.warningBorder}`,
          borderLeft: `3px solid ${esperando.vencidas ? colors.danger : colors.warning}`,
          borderRadius: colors.radiusMd, padding: "8px 12px", margin: "8px 0" }}>
          <Clock size={14} color={esperando.vencidas ? colors.danger : colors.warning} />
          <div style={{ fontSize: 12, fontWeight: 700, color: colors.ink }}>
            Esperando firma · {esperando.cuantas} {esperando.cuantas === 1 ? "orden" : "órdenes"}
            <span style={{ fontWeight: 400, color: colors.muted }}>
              {" · "}${fmt(Math.abs(esperando.monto))} sin aprobar
              {esperando.dias ? ` · la más vieja hace ${esperando.dias} ${esperando.dias === 1 ? "día" : "días"}` : ""}
              {esperando.vencidas ? ` · ${esperando.vencidas} con el plazo vencido` : ""}
            </span>
          </div>
        </div>
      )}

      {avisoCosto && (
        <div style={{ fontSize: 12, color: colors.warning, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`,
          borderRadius: colors.radiusMd, padding: "8px 12px", margin: "8px 0" }}>
          {avisoCosto} Mientras tanto las órdenes funcionan igual, pero su cotización y su costo no se guardan y no llegan a Beneficios.
        </div>
      )}

      {verLiquidacion && (() => {
        const liq = liquidacionInterna({ ordenes, lineasPorOrden: lineas, beneficios: beneficiosOC,
          cotizaciones, gastosPorOrden: gastos, subtotalesDe: subtotales, codigoDe });
        const plata = v => `${Number(v) < 0 ? "−" : ""}$${fmt(Math.abs(Number(v) || 0))}`;
        const th = { textAlign: "right", padding: "5px 6px", fontSize: 9.5, color: colors.muted, letterSpacing: 0.3, fontWeight: 700 };
        const td = { textAlign: "right", padding: "5px 6px", whiteSpace: "nowrap" };
        return (
          <div style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: "11px 13px", margin: "8px 0" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 6 }}>
              <div style={{ flex: 1, minWidth: 200 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: colors.ink }}>Liquidación interna de las órdenes de cambio</div>
                <div style={{ fontSize: 11, color: colors.muted, lineHeight: 1.5 }}>
                  Lo cobrado en cada orden contra lo que cuesta. El costo es el real si la partida ya se compró y el
                  de la cotización si no. Las que todavía no aprobó el cliente van aparte: su margen ya existe
                  —es cuando sirve mirarlo, porque todavía se puede cambiar el precio— pero no es plata del
                  contrato hasta que firmen. <strong>No sale al cliente.</strong>
                </div>
              </div>
              <Button variant="outline" size="sm" disabled={!liq.filas.length}
                onClick={async () => {
                  try {
                    const doc = await pdfLiquidacionInterna({ liquidacion: liq, obra, proyecto });
                    doc.save(`Liquidación interna ODC - ${proyecto || obra.nombre}.pdf`);
                  } catch (e) { setAviso("No se pudo armar la liquidación: " + e.message); }
                }}>
                <Download size={13} /> PDF interno
              </Button>
            </div>
            {!liq.filas.length ? (
              <div style={{ fontSize: 12, color: colors.muted }}>Todavía no hay órdenes aprobadas.</div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, minWidth: 640 }}>
                  <thead>
                    <tr style={{ background: colors.bg }}>
                      <th style={{ ...th, textAlign: "left" }}>ORDEN</th>
                      <th style={th}>TOTAL ODC</th>
                      <th style={th}>COBRADO CON COSTO</th>
                      <th style={th}>COSTO COTIZADO</th>
                      <th style={th}>COSTO REAL</th>
                      <th style={th}>MARGEN</th>
                    </tr>
                  </thead>
                  <tbody>
                    {liq.filas.map(f => (
                      <tr key={f.id} style={{ borderTop: `1px solid ${colors.neutralSoft}`, opacity: f.aprobada ? 1 : 0.75 }}>
                        <td style={{ padding: "5px 6px" }}>
                          <span style={{ fontWeight: 700, color: colors.muted, fontSize: 11 }}>{f.codigo}</span> {f.titulo}
                          {!f.aprobada && (
                            <span style={{ fontSize: 9.5, fontWeight: 700, color: colors.warning, marginLeft: 5 }}>
                              {(ESTADOS_ORDEN[f.estado] || ESTADOS_ORDEN.borrador).label.toUpperCase()} · NO ES PLATA DEL CONTRATO TODAVÍA
                            </span>
                          )}
                          <div style={{ fontSize: 10.5, color: colors.muted }}>
                            {[f.proveedores.join(", "),
                              f.sinCosto ? `${f.sinCosto} partida${f.sinCosto === 1 ? "" : "s"} sin costo` : "",
                              f.comprados ? `${f.comprados} ya comprada${f.comprados === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ")}
                          </div>
                        </td>
                        <td style={td}>{plata(f.total)}</td>
                        <td style={td}>{f.conCosto ? plata(f.cobradoConCosto) : "—"}</td>
                        <td style={td}>{f.conCosto ? plata(f.costoCotizado) : "—"}</td>
                        <td style={td}>{f.costoReal != null ? plata(f.costoReal) : "—"}</td>
                        <td style={{ ...td, fontWeight: 700, color: !f.conCosto ? colors.muted : f.margen < 0 ? colors.danger : colors.success }}>
                          {f.conCosto ? `${plata(f.margen)}${f.pct != null ? ` · ${f.pct}%` : ""}` : "sin costo"}
                        </td>
                      </tr>
                    ))}
                    <tr style={{ borderTop: `2px solid ${colors.border}`, fontWeight: 700 }}>
                      <td style={{ padding: "6px" }}>Total</td>
                      <td style={td}>{plata(liq.total.total)}</td>
                      <td style={td}>{plata(liq.total.cobradoConCosto)}</td>
                      <td style={td}>{plata(liq.total.costoCotizado)}</td>
                      <td style={td} />
                      <td style={{ ...td, color: liq.total.margen < 0 ? colors.danger : colors.success }}>
                        {plata(liq.total.margen)}{liq.total.pct != null ? ` · ${liq.total.pct}%` : ""}
                      </td>
                    </tr>
                  </tbody>
                </table>
                {liq.enCamino.cuantas > 0 && (
                  <div style={{ fontSize: 11.5, color: colors.inkSoft, marginTop: 7, lineHeight: 1.5 }}>
                    <strong>{liq.enCamino.cuantas} {liq.enCamino.cuantas === 1 ? "orden todavía sin aprobar" : "órdenes todavía sin aprobar"}</strong>
                    {liq.enCamino.cobradoConCosto
                      ? `: dejarían ${plata(liq.enCamino.margen)}${liq.enCamino.pct != null ? ` · ${liq.enCamino.pct}%` : ""} sobre ${plata(liq.enCamino.cobradoConCosto)}.`
                      : " todavía sin costo cargado: no se sabe qué dejan."}
                    {" "}No entran en el total de arriba ni en Beneficios hasta que el cliente las apruebe.
                  </div>
                )}
                {liq.total.ordenesSinCosto > 0 && (
                  <div style={{ fontSize: 11, color: colors.warning, marginTop: 6 }}>
                    {liq.total.ordenesSinCosto} orden{liq.total.ordenesSinCosto === 1 ? "" : "es"} con partidas sin costo: su margen
                    no se sabe y no entra en el total. Subí la cotización o escribí el costo en cada partida.
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {aviso && <div style={{ fontSize: 12, color: colors.danger, margin: "8px 0" }}>{aviso}</div>}
      <input ref={cotRef} type="file" accept="image/*,.pdf,.xlsx,.xlsm,.xls" style={{ display: "none" }}
        onChange={e => { const f2 = e.target.files?.[0]; e.target.value = ""; if (f2 && cotPara.current) subirCotizacion(cotPara.current, f2); }} />

      {/* Una orden nueva: lo mínimo para poder empezar a listar qué cambia.

          `puedeAprobar` es quién decide que el precio SALGA, que no es lo mismo
          que quién puede editar la orden. Acá iba `puedeEditar`: cualquiera que
          pudiera escribirla podía también mandarla al cliente sin que nadie la
          mirara. */}
      {nueva === true && (
        /* `anuladas`: las que todavía no tienen reemplazo, que es lo que esta
            orden nueva puede venir a corregir. */
        <ModalOrdenCambio obra={obra} proyecto={proyecto} rubros={rubros} yaMovido={yaMovido} currentUser={currentUser}
          hoyDe={rb => cantidadSinEstaOrden(rb, { ordenes, lineas })} puedeAprobar={esDirector}
          anuladas={ordenes.filter(x => x.anulada
            && !ordenes.some(y => Number(y.reemplaza_a) === Number(x.id)))}
          onCerrar={() => setNueva(null)}
          onCreada={async (orden, avisoCot, opciones) => {
            setNueva(null); await cargar(); setAbierta(orden.id);
            if (avisoCot) setAviso(avisoCot);
            // "Guardar y enviar al cliente" abre el envío de una: guardar,
            // cerrar, buscarla en la lista y abrirla para recién ahí mandarla
            // son cuatro pasos para algo que ya se decidió al escribirla.
            if (opciones?.mandar) setMandando({ orden, cuerpo: "", sueltos: "", gente: genteDeLaOrden(orden) });
          }} />
      )}

      {/* SEGUIRLA EN LA MISMA VENTANA. Hernán, 10/12/2026: «Una vez abierta y
          guardada una orden de cambio poder abrir el mismo cuadro de diálogo
          con el que se inició». La fila sirve para corregir un número; para
          seguir escribiéndola hace falta tener todo delante, como al crearla. */}
      {enVentana && (() => {
        const o = ordenes.find(x => Number(x.id) === Number(enVentana));
        if (!o) return null;
        return (
          <ModalOrdenCambio obra={obra} proyecto={proyecto} rubros={rubros} yaMovido={yaMovido} currentUser={currentUser}
            hoyDe={rb => cantidadSinEstaOrden(rb, { ordenes, lineas }, o.id)} puedeAprobar={esDirector}
            orden={o} lineasGuardadas={lineas[o.id] || []} fotosGuardadas={(fotos[o.id] || []).length}
            anuladas={ordenes.filter(x => x.anulada
              && !ordenes.some(y => Number(y.reemplaza_a) === Number(x.id) && Number(y.id) !== Number(o.id)))}
            onCerrar={() => setEnVentana(null)}
            onCreada={async (orden, avisoCot, opciones) => {
              setEnVentana(null); await cargar(); onCambio?.(); setAbierta(orden.id);
              if (avisoCot) setAviso(avisoCot);
              if (opciones?.mandar) setMandando({ orden, cuerpo: "", sueltos: "", gente: genteDeLaOrden(orden) });
            }} />
        );
      })()}

      {nueva && nueva !== true && (
        <div style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 14, margin: "10px 0" }}>
          <div style={{ display: "grid", gap: 8 }}>
            <input value={nueva.titulo} onChange={e => setNueva(n => ({ ...n, titulo: e.target.value }))}
              placeholder="Qué cambia. Ej: Cambio de porcelanato en planta baja" style={inputStyle} autoFocus />
            <textarea value={nueva.justificacion} onChange={e => setNueva(n => ({ ...n, justificacion: e.target.value }))}
              rows={2} placeholder="Por qué se pide y qué pasa si no se hace" style={{ ...inputStyle, resize: "vertical" }} />
            <input list="tipos-oc" value={nueva.tipo} onChange={e => setNueva(n => ({ ...n, tipo: e.target.value }))}
              placeholder="Tipo: requerimiento cliente, vicio oculto, cambio de especificación…" style={inputStyle} />
            <datalist id="tipos-oc">{TIPOS.map(t => <option key={t} value={t} />)}</datalist>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <input type="date" value={nueva.fecha} onChange={e => setNueva(n => ({ ...n, fecha: e.target.value }))} style={inputStyle} />
              <input value={nueva.lugar} onChange={e => setNueva(n => ({ ...n, lugar: e.target.value }))} placeholder="Lugar" style={inputStyle} />
            </div>
          </div>
          <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
            <Button variant="primary" size="sm" disabled={ocupado || !nueva.titulo.trim()}
              onClick={async () => {
                const r = await crearOrden(obra.id, nueva, currentUser);
                if (r.error) { setAviso(r.error); return; }
                setNueva(null); setAbierta(r.orden.id); await cargar(); onCambio?.();
              }}>Crear</Button>
            <Button variant="secondary" size="sm" onClick={() => setNueva(null)}>Cancelar</Button>
          </div>
        </div>
      )}

      {!ordenes.length && !nueva && (
        <div style={{ textAlign: "center", color: colors.muted, padding: "40px 20px", fontSize: 13, background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, lineHeight: 1.6 }}>
          <FileText size={26} style={{ marginBottom: 8 }} />
          <div>Todavía no hay órdenes de cambio en esta obra.</div>
          <div style={{ fontSize: 12 }}>Cuando el cliente pida un adicional o se saque algo, se documenta acá.</div>
        </div>
      )}

      {ordenes.map(o => {
        const suyas = lineas[o.id] || [];
        const sub = subtotales(suyas);
        const total = sub.total;
        // El pie de la orden: neto, honorarios del contrato y total. Estaba
        // calculado en el papel y en el formulario de creación, pero no acá,
        // que es donde se mira la orden todos los días.
        const hon = honorariosDe({ lineas: suyas, pct: pctQueCorresponde(o, obra) });
        const suyasFotos = fotos[o.id] || [];
        const esta = abierta === o.id;
        // UNA ORDEN QUE YA SALIÓ DE LA OFICINA NO SE EDITA.
        //
        // Lo que el cliente tiene en la mano es lo que dice el sistema. Antes
        // una orden enviada seguía con todos sus campos abiertos: se le podía
        // cambiar un precio después de mandada y el papel firmado ya no era
        // el que estaba guardado. Se edita en borrador y nada más. Para
        // cambiar una enviada, una aprobada o una que se rechazó, se hace una
        // modificación —OC-04-A—, que nace en borrador con las mismas partidas.
        //
        // Lo que sigue pudiéndose tocar es lo interno, que no está en el papel:
        // el costo de cada partida, las cotizaciones, los gastos, quién firma.
        const editable = puedeEditar && o.estado === "borrador";
        return (
          <div key={o.id} style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: "11px 13px", marginBottom: 8 }}>
            {/* Una fila que se abre y no lo dice es una fila que nadie abre:
                todo lo de la orden —los soportes, el PDF, borrarla— vivía acá
                adentro y no había nada que invitara a tocarla. */}
            <div onClick={() => setAbierta(esta ? null : o.id)} style={{ display: "flex", alignItems: "center", gap: 9, cursor: "pointer", flexWrap: "wrap" }}>
              {esta ? <ChevronDown size={14} color={colors.muted} /> : <ChevronRight size={14} color={colors.muted} />}
              <span style={{ fontSize: 11, fontWeight: 700, color: colors.muted }}>{codigoDe(o)}</span>
              <span style={{ flex: 1, minWidth: 140, fontSize: 13.5, fontWeight: 600, color: colors.ink }}>{o.titulo}</span>
              {chip(o.estado)}
              {/* VENCIDA SIN FIRMA. Es el dato que no puede estar escondido
                  adentro de la fila: la obra está parada esperando esto. */}
              {o.fecha_limite_aprobacion && !o.aprobada_at && o.estado !== "aprobada"
                && (o.fecha_limite_aprobacion || "").slice(0, 10) < new Date().toISOString().slice(0, 10) && (
                <span title={`Había que aprobarla antes del ${o.fecha_limite_aprobacion}`}
                  style={{ fontSize: 9.5, fontWeight: 700, color: "#fff", background: colors.danger,
                    borderRadius: 9, padding: "1px 7px", whiteSpace: "nowrap" }}>
                  VENCIÓ EL PLAZO
                </span>
              )}
              <span style={{ fontSize: 14, fontWeight: 700, color: total < 0 ? colors.danger : colors.brand }}>
                {total < 0 ? "−" : "+"}${fmt(Math.abs(total))}
              </span>
              {hon.hay && (
                <span title={`Honorarios ${hon.pct}% sobre el neto, al pie: no encarecen los rubros`}
                  style={{ fontSize: 11, color: colors.muted, whiteSpace: "nowrap" }}>
                  +{hon.pct}% = <strong style={{ color: colors.ink }}>
                    {hon.subtotal < 0 ? "−" : ""}${fmt(Math.abs(hon.subtotal))}</strong>
                </span>
              )}
            </div>

            {/* QUÉ FALTA PARA QUE ESTA ORDEN QUEDE FIRMADA, en su propia fila.
                Vivía en una lista aparte que repetía las mismas órdenes: lo
                que hay que hacer con una orden tiene que estar donde está la
                orden. */}
            {(() => {
              const p = firmaDe.get(Number(o.id));
              if (!p) return null;
              const yoFirme = p.firmaron.some(f =>
                String(f.email || "").toLowerCase() === String(currentUser?.email || "").toLowerCase());
              return (
                <div style={{ display: "flex", gap: 9, alignItems: "center", flexWrap: "wrap", marginTop: 5,
                  paddingLeft: 22 }}>
                  <div style={{ flex: 1, minWidth: 200, fontSize: 11.5, lineHeight: 1.5,
                    color: p.vencida || p.trabada ? colors.danger : colors.muted }}>
                    {/* LO QUE YO YA HICE, PRIMERO: uno aprueba desde el correo
                        y después ve la orden esperando firma, y lo primero que
                        piensa es que su aprobación no se guardó. */}
                    {yoFirme && (
                      <span style={{ color: colors.success, fontWeight: 600 }}>
                        Vos ya la aprobaste
                        {p.faltan.length ? ` · falta ${p.faltan.map(f => f.nombre || f.email).join(" y ")}` : ""}
                        {!p.faltan.length && p.objetaron.length ? " · pero hay una objeción sin resolver" : ""}
                        {" · "}
                      </span>
                    )}
                    {comoSeDice(p)}
                    {p.firmaron.length ? ` · ya firmaron ${p.firmaron.length} de ${p.cuantos}` : ""}
                    {/* Abierto y sin contestar no es lo mismo que no abierto:
                        una es una decisión que no toman y la otra un correo
                        que no llegó, y se resuelven distinto. */}
                    {p.faltan.some(loAbrio) ? " · lo abrió y no contestó" : ""}
                    {p.faltan.some(f => ["bounced", "complained", "failed"].includes(String(f.envio_estado || "").toLowerCase()))
                      ? " · el correo rebotó: hay que corregir la dirección" : ""}
                    {p.sinFirmantes && (
                      <span style={{ color: colors.warning }}>
                        {" · "}nadie cargado para firmarla: esto no se le reclama al cliente, se arregla acá
                      </span>
                    )}
                  </div>
                  {puedeEditar && p.seMando && p.faltan.length > 0 && !o.reemplazada_at && (
                    <Button variant="outline" size="sm" disabled={insistiendo === o.id}
                      onClick={async e => {
                        e.stopPropagation();
                        setInsistiendo(o.id); setAviso("");
                        const r = await insistirConLaOrden(o, p.faltan, currentUser);
                        setInsistiendo(null);
                        if (r?.error) { setAviso(`No se pudo insistir: ${r.error}`); return; }
                        setAviso(`Se le insistió a ${r.insistidoA.join(", ")}. Queda en la constancia de envíos de la orden.`);
                        await cargar();
                      }}>
                      <Send size={12} /> {insistiendo === o.id ? "Mandando…" : "Insistir"}
                    </Button>
                  )}
                </div>
              );
            })()}

            {esta && (
              <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px solid ${colors.neutralSoft}` }}>
                {editable && !o.anulada && (
                  <div style={{ display: "flex", gap: 9, alignItems: "center", flexWrap: "wrap", marginBottom: 9 }}>
                    <Button variant="primary" size="sm" className="seguir-en-la-ventana"
                      onClick={() => setEnVentana(o.id)} disabled={ocupado}>
                      <FileText size={12} /> Seguir llenándola en la ventana
                    </Button>
                    <span style={{ fontSize: 10.5, color: colors.muted }}>
                      La misma con la que se creó: argumentos, cotización —subida o traída de una orden de compra—,
                      partidas y plazo, todo junto.
                    </span>
                  </div>
                )}
                {o.anulada && (
                  <div style={{ background: "#FEF2F2", color: colors.danger, fontSize: 11.5,
                    padding: "7px 10px", borderRadius: 6, marginBottom: 8, lineHeight: 1.5 }}>
                    <div style={{ fontWeight: 700, textAlign: "center" }}>
                      ORDEN DE CAMBIO ANULADA — NO EJECUTADA
                    </div>
                    {/* POR QUÉ, QUIÉN Y CUÁNDO. "Anulada" a secas, seis meses
                        después, no le explica nada a nadie: ni al cliente que
                        pregunta por qué recibió dos órdenes por lo mismo. */}
                    {(o.anulada_motivo || o.anulada_nombre) && (
                      <div style={{ textAlign: "center", fontWeight: 400, marginTop: 2 }}>
                        {o.anulada_motivo}
                        {o.anulada_nombre && <> · la anuló {o.anulada_nombre}</>}
                        {o.anulada_at && <> el {new Date(o.anulada_at).toLocaleDateString("es-EC")}</>}
                      </div>
                    )}
                    {/* Dónde terminó ese trabajo: es lo que se busca al abrir
                        una orden anulada. */}
                    {ordenes.filter(x => Number(x.reemplaza_a) === Number(o.id)).map(x => (
                      <div key={x.id} style={{ textAlign: "center", fontWeight: 700, marginTop: 2 }}>
                        La reemplaza la {codigoDe(x)}{x.titulo ? ` · ${x.titulo}` : ""}
                      </div>
                    ))}
                  </div>
                )}
                {/* QUÉ VERSIÓN ES ESTA, Y CUÁL MANDA. El cliente recibe
                    "OC-01.2" y tiene que reconocer el cambio que ya firmó; y
                    quien mira el control tiene que saber cuál de las versiones
                    es la que está contando. */}
                {parentescoDe(o, ordenes) && (
                  <div style={{ background: colors.neutralSoft || "#F9FAFB", color: colors.inkSoft, fontSize: 11.5,
                    padding: "6px 10px", borderRadius: 6, marginBottom: 8, textAlign: "center" }}>
                    {parentescoDe(o, ordenes)}
                  </div>
                )}

                {/* Y del otro lado: esta orden sale a corregir una anulada. */}
                {o.reemplaza_a && (
                  <div style={{ background: colors.neutralSoft || "#F9FAFB", color: colors.inkSoft, fontSize: 11.5,
                    padding: "6px 10px", borderRadius: 6, marginBottom: 8, textAlign: "center" }}>
                    Reemplaza a la{" "}
                    <strong>{codigoDe(ordenes.find(x => Number(x.id) === Number(o.reemplaza_a)) || {})}</strong>, anulada.
                  </div>
                )}
                {/* LA CABECERA TAMBIÉN SE CORRIGE. Un borrador se abre para
                    seguirlo: el título cambia cuando se entiende mejor el
                    problema, y la fecha es la del día en que se emite, no la
                    del día en que se empezó a escribir. */}
                {editable ? (
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 150px 120px 130px", gap: 6, marginBottom: 8 }}>
                    <input defaultValue={o.titulo || ""} key={`t${o.id}-${o.titulo}`} placeholder="Título"
                      onBlur={e => e.target.value.trim() && e.target.value !== (o.titulo || "")
                        && hacer(() => guardarOrden(o.id, { titulo: e.target.value.trim() }))}
                      style={{ ...inputStyle, padding: "5px 8px", fontSize: 12 }} />
                    <input defaultValue={o.tipo || ""} key={`ti${o.id}-${o.tipo}`} placeholder="Tipo"
                      onBlur={e => e.target.value !== (o.tipo || "")
                        && hacer(() => guardarOrden(o.id, { tipo: e.target.value.trim() || null }))}
                      style={{ ...inputStyle, padding: "5px 8px", fontSize: 12 }} />
                    <input defaultValue={o.lugar || ""} key={`lu${o.id}-${o.lugar}`} placeholder="Lugar"
                      onBlur={e => e.target.value !== (o.lugar || "")
                        && hacer(() => guardarOrden(o.id, { lugar: e.target.value.trim() || null }))}
                      style={{ ...inputStyle, padding: "5px 8px", fontSize: 12 }} />
                    <input type="date" defaultValue={(o.fecha || "").slice(0, 10)} key={`fe${o.id}-${o.fecha}`}
                      onBlur={e => e.target.value !== (o.fecha || "").slice(0, 10)
                        && hacer(() => guardarOrden(o.id, { fecha: e.target.value || null }))}
                      style={{ ...inputStyle, padding: "5px 8px", fontSize: 12 }} />
                  </div>
                ) : (
                  <div style={{ fontSize: 11, color: colors.muted, marginBottom: 6 }}>
                    {[o.tipo, o.lugar, o.fecha && new Date(`${o.fecha}T12:00:00`).toLocaleDateString("es-EC"),
                      o.emitido_por && `Emitida por ${o.emitido_por}`].filter(Boolean).join(" · ")}
                  </div>
                )}

                {/* DÓNDE QUEDÓ ESTA ORDEN EN EL CONTROL.
                    Sus líneas pueden caer en capítulos distintos —el desalojo
                    en PRELIMINARES, los honorarios en HONORARIOS, el resto en
                    ADICIONALES · OC-01— y entonces el capítulo que lleva el
                    nombre de la orden NO suma lo que la orden vale. Leerlo como
                    si lo fuera es de donde salen las diferencias que después
                    hay que buscar a mano. */}
                {(() => {
                  const c = cuadre.filas.find(x => Number(x.id) === Number(o.id));
                  if (!c) return null;
                  return (
                    <div style={{ fontSize: 11, color: c.cuadra ? colors.muted : colors.danger,
                      marginBottom: 8, lineHeight: 1.5 }}>
                      {c.cuadra ? "En el control: " : "NO CUADRA · "}
                      <strong>${fmt(c.enControl)}</strong> con IVA
                      {ivaDeLaObra > 0 && <> (el papel dice ${fmt(hon.subtotal)} sin IVA)</>}
                      {c.capitulos.length > 1 && (
                        <> repartidos en {c.capitulos.length} capítulos ({c.capitulos
                          .map(x => `${x.capitulo} $${fmt(x.total)}`).join(" · ")})</>
                      )}
                      {!c.cuadra && <> — {c.problema}. El papel dice ${fmt(c.esperado)}.</>}
                      {c.cuadra && <> · cada renglón calza, renglón por renglón.</>}
                    </div>
                  );
                })()}

                {/* EL PIE DE LA ORDEN, CON LOS HONORARIOS A LA VISTA.
                    Estaban calculados en el PDF y en el formulario de creación
                    pero no acá, que es donde se mira la orden todos los días:
                    un número que hay que ir a buscar a otra pantalla es un
                    número que no se revisa. */}
                {!!suyas.length && (
                  <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "baseline",
                    background: colors.neutralSoft || "#F9FAFB", borderRadius: colors.radiusSm,
                    padding: "7px 10px", marginBottom: 8 }}>
                    {[["NETO", hon.neto, hon.neto < 0 ? colors.success : colors.ink]].map(([k, v, c]) => (
                      <div key={k}>
                        <div style={{ fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.3 }}>{k}</div>
                        <div style={{ fontSize: 13.5, fontWeight: 700, color: c }}>
                          {v < 0 ? "−" : ""}${fmt(Math.abs(v))}
                        </div>
                      </div>
                    ))}
                    {hon.hay ? (
                      <>
                        <div>
                          <div style={{ fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.3 }}>
                            HONORARIOS {hon.pct}%
                          </div>
                          <div style={{ fontSize: 13.5, fontWeight: 700,
                            color: hon.devuelve ? colors.success : colors.brand }}>
                            {hon.devuelve ? "−" : "+"}${fmt(Math.abs(hon.honorarios))}
                          </div>
                        </div>
                        <div>
                          <div style={{ fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.3 }}>TOTAL</div>
                          <div style={{ fontSize: 13.5, fontWeight: 700, color: colors.ink }}>
                            {hon.subtotal < 0 ? "−" : ""}${fmt(Math.abs(hon.subtotal))}
                          </div>
                        </div>
                        <span style={{ fontSize: 10.5, color: colors.muted, flex: 1, minWidth: 160 }}>
                          Al aprobarse, los honorarios entran al control en el capítulo de HONORARIOS:
                          no encarecen los rubros de la orden.
                        </span>
                      </>
                    ) : (
                      <span style={{ fontSize: 10.5, color: editable ? colors.warning : colors.muted,
                        flex: 1, minWidth: 180, alignSelf: "center" }}>
                        {editable
                          ? "Sin honorarios: poné el porcentaje del contrato acá abajo y se calcula sobre el neto."
                          : "Esta orden se emitió sin honorarios sobre el neto."}
                      </span>
                    )}
                  </div>
                )}

                {/* QUÉ MUEVE ESTA ORDEN Y QUÉ HONORARIO LLEVA.
                    Lo primero es lo que el que la recibe quiere saber antes que
                    nada: si le cuesta plata, si le cambia lo que se construye o
                    si le corre la fecha. Lo segundo es plata nuestra que se
                    perdía por no estar escrita en ningún lado. */}
                <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginBottom: 8 }}>
                  {AFECTA.map(([clave, nombre, pista]) => {
                    const puesta = (o.afecta || []).includes(clave);
                    if (!editable) return puesta ? (
                      <span key={clave} style={{ fontSize: 10.5, fontWeight: 700, color: colors.brand,
                        border: `1px solid ${colors.brand}`, borderRadius: 20, padding: "2px 9px" }}>{nombre}</span>
                    ) : null;
                    return (
                      <button key={clave} type="button" title={pista} disabled={ocupado}
                        onClick={() => hacer(() => guardarOrden(o.id, { afecta: puesta
                          ? (o.afecta || []).filter(x => x !== clave)
                          : [...(o.afecta || []), clave] }))}
                        style={{ border: `1px solid ${puesta ? colors.brand : colors.border}`,
                          background: puesta ? colors.brand : "#fff", color: puesta ? "#fff" : colors.muted,
                          borderRadius: 20, padding: "3px 10px", fontSize: 11, cursor: "pointer",
                          fontFamily: colors.font, fontWeight: puesta ? 700 : 400 }}>
                        {nombre}
                      </button>
                    );
                  })}
                  {editable && (
                    <>
                      <span style={{ fontSize: 10.5, color: colors.muted, marginLeft: 6 }}>HONORARIOS</span>
                      <input type="number" step="0.01" defaultValue={o.honorarios_pct ?? ""}
                        key={`ho${o.id}-${o.honorarios_pct}`}
                        placeholder={obra?.honorarios_pct ? String(obra.honorarios_pct) : "10"}
                        onBlur={e => String(e.target.value) !== String(o.honorarios_pct ?? "")
                          && hacer(() => guardarOrden(o.id, { honorarios_pct: Number(e.target.value) > 0 ? Number(e.target.value) : null }))}
                        style={{ ...inputStyle, padding: "4px 7px", fontSize: 12, width: 64 }} />
                      <span style={{ fontSize: 10.5, color: colors.muted }}>
                        {o.honorarios_pct == null && obra?.honorarios_pct
                          ? `% — en blanco usa el ${obra.honorarios_pct}% del contrato. Al pie, no encarece los rubros.`
                          : "% sobre el neto, al pie: no encarece los rubros, entra al capítulo de honorarios"}
                      </span>
                    </>
                  )}
                  {!editable && o.honorarios_pct > 0 && (
                    <span style={{ fontSize: 10.5, color: colors.muted }}>
                      Honorarios {o.honorarios_pct}% sobre el neto
                    </span>
                  )}
                </div>

                {/* ¿CORRE EL PLAZO? Sin contestar, el papel lo dice así: no
                    afirma que no corre, que es lo que hacía antes. */}
                <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginBottom: 8 }}>
                  <span style={{ fontSize: 10.5, color: colors.muted, fontWeight: 700, letterSpacing: 0.3 }}>
                    ¿CORRE EL PLAZO?
                  </span>
                  {editable ? [[true, "Sí"], [false, "No"]].map(([valor, texto]) => {
                    const puesto = o.impacta_crono === valor;
                    return (
                      <button key={String(valor)} type="button" disabled={ocupado}
                        onClick={() => hacer(() => guardarOrden(o.id, { impacta_crono: puesto ? null : valor,
                          ...(valor === false ? { dias_impacto: null } : {}) }))}
                        style={{ border: `1px solid ${puesto ? (valor ? colors.warning : colors.success) : colors.border}`,
                          background: puesto ? (valor ? colors.warning : colors.success) : "#fff",
                          color: puesto ? "#fff" : colors.muted,
                          borderRadius: 20, padding: "3px 12px", fontSize: 11, cursor: "pointer",
                          fontFamily: colors.font, fontWeight: puesto ? 700 : 400 }}>
                        {texto}
                      </button>
                    );
                  }) : null}
                  {editable && o.impacta_crono === true && (
                    <input type="number" defaultValue={o.dias_impacto ?? ""} key={`di${o.id}-${o.dias_impacto}`}
                      placeholder="días"
                      onBlur={e => String(e.target.value) !== String(o.dias_impacto ?? "")
                        && hacer(() => guardarOrden(o.id, { dias_impacto: Number(e.target.value) || null }))}
                      style={{ ...inputStyle, padding: "4px 7px", fontSize: 12, width: 70 }} />
                  )}
                  {editable && (
                    <input defaultValue={o.impacto_cronograma || ""} key={`ic${o.id}-${o.impacto_cronograma}`}
                      placeholder={o.impacta_crono === false ? "Por qué no lo corre" : "Qué se atrasa y por qué"}
                      onBlur={e => e.target.value !== (o.impacto_cronograma || "")
                        && hacer(() => guardarOrden(o.id, { impacto_cronograma: e.target.value.trim() || null }))}
                      style={{ ...inputStyle, padding: "4px 7px", fontSize: 12, flex: 1, minWidth: 180 }} />
                  )}
                  <span style={{ fontSize: 10.5,
                    color: impactoDelPlazo(o).definido ? colors.inkSoft : colors.warning }}>
                    {impactoDelPlazo(o).frase}
                  </span>
                </div>

                {/* HASTA CUÁNDO HAY PARA APROBARLA. */}
                {editable ? (
                  <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 11, color: colors.muted, fontWeight: 700, letterSpacing: 0.3 }}>APROBAR ANTES DEL</span>
                    <input type="date" defaultValue={(o.fecha_limite_aprobacion || "").slice(0, 10)}
                      key={`fl${o.id}-${o.fecha_limite_aprobacion}`}
                      onBlur={e => e.target.value !== (o.fecha_limite_aprobacion || "").slice(0, 10)
                        && hacer(() => guardarOrden(o.id, { fecha_limite_aprobacion: e.target.value || null }))}
                      style={{ ...inputStyle, padding: "5px 8px", fontSize: 12, width: 150 }} />
                    <span style={{ fontSize: 10.5, color: colors.muted }}>
                      Mientras no se apruebe, el trabajo no se ejecuta y el plazo corre igual.
                    </span>
                  </div>
                ) : o.fecha_limite_aprobacion && (
                  <div style={{ fontSize: 11.5, color: colors.inkSoft, marginBottom: 6 }}>
                    Había que aprobarla antes del {new Date(`${o.fecha_limite_aprobacion}T12:00:00`).toLocaleDateString("es-EC", { day: "numeric", month: "long" })}
                  </div>
                )}
                {o.visto_at && (
                  <div style={{ fontSize: 11.5, color: colors.success, marginBottom: 6 }}>
                    Aprobada por {o.visto_nombre || "la dirección"} · {new Date(o.visto_at).toLocaleDateString("es-EC", { day: "numeric", month: "long" })}
                    {o.visto_comentario && <span style={{ color: colors.inkSoft }}> — {o.visto_comentario}</span>}
                  </div>
                )}
                {!o.visto_at && o.visto_pedido_at && (
                  <div style={{ fontSize: 11.5, color: colors.warning, marginBottom: 6 }}>
                    Esperando la aprobación del Director desde el {new Date(o.visto_pedido_at).toLocaleDateString("es-EC", { day: "numeric", month: "long" })}
                  </div>
                )}

                {/* QUE SE PUEDA EDITAR SE DICE. Una pantalla donde todo se
                    guarda solo al salir del campo no se distingue de una de
                    solo lectura hasta que uno se anima a tocar algo. */}
                {editable && (
                  <div style={{ fontSize: 11, color: colors.brand, background: colors.brandSoft,
                    border: `1px solid ${colors.border}`, borderRadius: colors.radiusSm,
                    padding: "5px 9px", marginBottom: 8, lineHeight: 1.45 }}>
                    Esta orden está en borrador: <strong>todos los campos se pueden corregir</strong> —el título,
                    los argumentos, y la descripción, cantidad y precio de cada partida—. Se guarda solo al salir
                    de cada campo.
                  </div>
                )}

                <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, marginBottom: 3 }}>
                  CAPÍTULO I · ARGUMENTOS
                </div>
                {/* La clave cambia con el texto guardado: lo que ordenó NOVA se ve sin cerrar la orden. */}
                <textarea key={`argumentos-${o.id}-${o.justificacion || ""}`} ref={el => { argumentos.current[o.id] = el; }}
                  aria-label="Argumentos de la orden" defaultValue={o.justificacion || ""} readOnly={!editable} rows={2}
                  onBlur={e => editable && e.target.value !== (o.justificacion || "") && hacer(() => guardarOrden(o.id, { justificacion: e.target.value }))}
                  placeholder="Por qué se pide y qué pasa si no se hace"
                  style={{ ...inputStyle, fontSize: 12.5, padding: "7px 9px", resize: "vertical", marginBottom: editable ? 4 : 8, width: "100%", boxSizing: "border-box" }} />
                {editable && (() => {
                  const nv = novaArgumento[o.id] || {};
                  return (
                    <div style={{ marginBottom: 8 }}>
                      <div style={{ display: "flex", gap: 9, alignItems: "center", flexWrap: "wrap" }}>
                        {/* Sin esperar a lo demás: al tocarlo se sale del campo y eso guarda, y un botón que se apaga entre que se aprieta y se suelta no hace nada. */}
                        <button onClick={() => ordenarElArgumento(o)} disabled={nv.ocupado}
                          style={{ display: "flex", alignItems: "center", gap: 5, background: "none",
                            border: `1px solid ${colors.border}`, borderRadius: colors.radiusSm, padding: "4px 9px",
                            fontSize: 11.5, fontWeight: 600, fontFamily: colors.font, color: colors.brand, cursor: "pointer" }}>
                          <Sparkles size={12} /> {nv.ocupado ? "NOVA está ordenándolo…" : "Que NOVA lo ordene"}
                        </button>
                        {nv.previo != null && (
                          <button onClick={() => dejarComoLoEscribi(o)} disabled={ocupado}
                            style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font,
                              fontSize: 11.5, color: colors.muted, textDecoration: "underline" }}>
                            dejarlo como lo escribí
                          </button>
                        )}
                        <span style={{ fontSize: 10.5, color: colors.muted }}>Ordena y corrige lo que escribiste. No agrega razones ni hechos.</span>
                      </div>
                      {nv.error && <div style={{ fontSize: 11.5, color: colors.danger, marginTop: 4 }}>{nv.error}</div>}
                    </div>
                  );
                })()}

                {/* Los soportes: la foto de lo que se encontró y el plano con
                    la solución. Quien aprueba deja de tener que creerle a la
                    palabra escrita. Viajan adjuntos en el correo y en el PDF. */}
                <div style={{ marginBottom: 9 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, marginBottom: 4 }}>
                    SOPORTES GRÁFICOS{suyasFotos.length ? ` · ${suyasFotos.length}` : ""}
                  </div>
                  {suyasFotos.length > 0 && (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))", gap: 6, marginBottom: 6 }}>
                      {suyasFotos.map(f => (
                        <div key={f.id} style={{ position: "relative" }}>
                          {enlaces[f.id]
                            ? <a href={enlaces[f.id]} target="_blank" rel="noreferrer">
                                <img src={enlaces[f.id]} alt={f.descripcion || "Soporte"}
                                  style={{ width: "100%", height: 76, objectFit: "cover", borderRadius: 6, border: `1px solid ${colors.border}`, display: "block" }} />
                              </a>
                            : <div style={{ width: "100%", height: 76, borderRadius: 6, background: colors.neutralSoft }} />}
                          {editable && (
                            <button onClick={() => { if (window.confirm("¿Quitar este soporte?")) hacer(() => borrarSoporte(f)); }}
                              style={{ position: "absolute", top: 3, right: 3, background: "rgba(17,24,39,0.7)", border: "none", borderRadius: 5, color: "#fff", cursor: "pointer", display: "flex", padding: 2 }}>
                              <X size={10} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  {editable && (
                    <>
                      <button onClick={() => { setAbierta(o.id); camRef.current?.click(); }} disabled={subiendo}
                        onDragOver={ev => { ev.preventDefault(); ev.dataTransfer.dropEffect = "copy"; }}
                        onDrop={ev => { ev.preventDefault(); soportar(o, ev.dataTransfer?.files || []); }}
                        style={{ width: "100%", background: colors.bg, border: `1px dashed ${colors.border}`, borderRadius: 8, padding: "9px",
                          color: colors.inkSoft, fontSize: 12, cursor: "pointer", fontFamily: colors.font, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                        <Camera size={13} /> {subiendo ? "Subiendo…" : "Agregar foto o plano"}
                      </button>
                      <div style={{ fontSize: 10.5, color: colors.muted, textAlign: "center", marginTop: 3 }}>
                        o pegá una captura con {navigator.platform?.includes("Mac") ? "⌘V" : "Ctrl+V"}, o arrastrala acá
                      </div>
                      <input ref={camRef} type="file" accept="image/*" multiple style={{ display: "none" }}
                        onChange={async ev => {
                          const elegidos = [...(ev.target.files || [])];
                          ev.target.value = "";
                          if (!elegidos.length) return;
                          // La descripción se pregunta cuando es UNA. Con
                          // cuatro, un prompt por imagen es un interrogatorio
                          // y se termina cancelando la carga por el medio.
                          const descripcion = elegidos.length === 1
                            ? (window.prompt("¿Qué se ve en esta imagen? (opcional)", "") || "")
                            : "";
                          await soportar(o, elegidos, descripcion);
                        }} />
                    </>
                  )}
                </div>

                {/* LA ACEPTACIÓN DEL CLIENTE, GUARDADA CON LA ORDEN (Hernán,
                    02/01/2027). El correo, la captura o el papel firmado con
                    que dijo que sí. Se adjunta en cualquier estado: hace falta
                    justo cuando la orden ya está aprobada. Es de la oficina. */}
                <AceptacionDelCliente orden={o} puedeEditar={puedeEditar} currentUser={currentUser} />

                {/* LA COTIZACIÓN DEL PROVEEDOR, GUARDADA CON LA ORDEN.
                    Es el papel que dice cuánto cuesta lo que se cobra: con él
                    se liquida la obra y se discute con el proveedor. Se puede
                    subir también a una orden aprobada, para cargarle el costo
                    a las que se aprobaron antes de que esto existiera. No sale
                    en el documento ni en el correo: es de la oficina. */}
                {(() => {
                  const cots = cotizaciones[o.id] || [];
                  const adiciones = suyas.filter(l => l.tipo !== "quita");
                  const leyendoEsta = leyendoCot?.ordenId === o.id;
                  if (!cots.length && !puedeEditar) return null;
                  return (
                    <div style={{ marginBottom: 9 }}>
                      <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, marginBottom: 4 }}>
                        COTIZACIÓN DEL PROVEEDOR{cots.length ? ` · ${cots.length}` : ""} <span style={{ fontWeight: 600 }}>· INTERNA, NO SALE AL CLIENTE</span>
                      </div>
                      {cots.map(c => (
                        <div key={c.id} style={{ background: colors.bg, borderRadius: 7, padding: "6px 9px", marginBottom: 5, fontSize: 11.5 }}>
                          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                            {/* EN LA MISMA PANTALLA, con el visor de FOREMAN, y no en
                                otra pestaña (Hernán, 25/12/2026: «por verlas en pantalla»). */}
                            {enlacesCot[c.id]
                              ? <button type="button" className="ver-cotizacion-de-la-orden"
                                  onClick={() => abrirArchivo(c.archivo_path, { nombre: c.archivo_nombre || "cotizacion" })}
                                  style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font,
                                    fontSize: 11.5, color: colors.brand, fontWeight: 600, textAlign: "left" }}>
                                  <FileText size={11} style={{ verticalAlign: -1 }} /> {c.archivo_nombre || "Ver la cotización"}
                                </button>
                              : <span style={{ color: colors.muted }}>{c.archivo_nombre || "Sin archivo"}</span>}
                            {puedeEditar ? (
                              <input defaultValue={c.proveedor || ""} key={`pv${c.id}-${c.proveedor}`} placeholder="Proveedor"
                                onBlur={e => e.target.value.trim() !== (c.proveedor || "") && hacer(() => guardarProveedor(c.id, e.target.value))}
                                style={{ ...celda, width: 170 }} />
                            ) : <span style={{ color: colors.ink }}>{c.proveedor || "Proveedor sin nombre"}</span>}
                            {/* VOLVER A LEERLA, EN VEZ DE PEDIR UN PORCENTAJE.
                                Las proformas leídas antes de la 139 vinieron
                                con el IVA adentro. Arreglarlo pidiendo que
                                alguien escriba "15" es hacerle adivinar un dato
                                que está impreso en el papel —y que no siempre
                                es 15: en Ecuador era 12 hasta hace poco y hay
                                proformas exentas—. El archivo está guardado:
                                se vuelve a leer y el costo sale del papel. */}
                            {puedeEditar && c.neta === false && c.archivo_path && (
                              <Button variant="primary" size="sm" disabled={!!leyendoCot}
                                title="Esta proforma se leyó con el IVA adentro. Volver a leerla toma el subtotal del papel y recalcula el costo de las partidas."
                                onClick={async () => {
                                  setLeyendoCot({ ordenId: o.id, paso: "" }); setAviso("");
                                  const r = await releerCotizacion(c, rubros, paso => setLeyendoCot({ ordenId: o.id, paso: paso || "" }));
                                  if (r.error) { setLeyendoCot(null); setAviso(r.error); return; }
                                  // Y los costos se vuelven a poner, si no el
                                  // número de la pantalla queda de la lectura
                                  // vieja.
                                  const texto = await ponerLosCostos(o, r.cotizacion, suyas);
                                  setLeyendoCot(null);
                                  await cargar(); onCambio?.();
                                  const q = r.cuadre;
                                  setAviso(`Releída sin IVA: $${fmt(r.cotizacion.total)}`
                                    + `${Number(r.cotizacion.iva) > 0 ? ` (la proforma tiene IVA ${fmt(r.cotizacion.iva)}%, que va aparte)` : ""}. `
                                    + `${q && !q.cuadra
                                      ? `Ojo: no cuadra con el subtotal del papel, que dice $${fmt(q.subtotal)}${q.parece ? ` — ${q.parece}` : ""}. `
                                      : q ? "Cuadra con el subtotal del papel. " : ""}${texto}`);
                                }}>
                                {leyendoCot?.ordenId === o.id ? `Leyendo… ${leyendoCot.paso || ""}` : "Volver a leerla sin IVA"}
                              </Button>
                            )}
                            {/* El porcentaje, solo informativo y solo cuando se
                                sabe: es para cuadrar contra el papel. */}
                            {puedeEditar && c.neta !== false && (
                              <label style={{ display: "flex", alignItems: "center", gap: 3, fontSize: 11,
                                color: colors.muted }}
                                title={c.neta === false
                                  ? "Esta proforma se leyó con el IVA adentro. Poné el porcentaje y se descuenta: el costo de la orden va sin IVA."
                                  : "Informativo: los montos ya se leyeron sin IVA. Sirve para cuadrar contra el papel del proveedor."}>
                                IVA
                                <input type="number" step="0.5" min="0" max="30"
                                  defaultValue={Number(c.iva) || 0} key={`iva${c.id}-${c.iva}`}
                                  title="El IVA que está incluido en los montos. La orden cobra sin IVA, así que su costo se calcula sacándolo."
                                  onBlur={async e => {
                                    const v = Number(e.target.value) || 0;
                                    if (v === (Number(c.iva) || 0)) return;
                                    setOcupado(true);
                                    let err = await guardarIva(c.id, v);
                                    let dicho = "";
                                    if (!err) {
                                      // El margen cambia con el IVA: los costos
                                      // que salieron de esta proforma se
                                      // reescalan, si no el número de la
                                      // pantalla queda del porcentaje viejo.
                                      // Y lo que pasó se dice: un cambio de IVA
                                      // que no movió nada tiene que verse.
                                      const cambios = costosConOtroIva(suyas, c.id, c.iva, v);
                                      for (const x of cambios) {
                                        const r = await guardarLinea(x.id, { costo_unitario: x.costo_unitario });
                                        if (r.error) { err = `El IVA se guardó, pero no el costo de una partida: ${r.error}`; break; }
                                      }
                                      if (!err) {
                                        dicho = cambios.length
                                          ? `Con el IVA en ${v}%, se recalculó el costo de ${cambios.length} ${cambios.length === 1 ? "partida" : "partidas"} de esta proforma.`
                                          : "El IVA se guardó, pero ninguna partida tiene su costo atado a esta proforma: revisá la columna COSTO U.";
                                      }
                                    }
                                    setOcupado(false);
                                    await cargar(); onCambio?.();
                                    setAviso(err || dicho);
                                  }}
                                  style={{ ...celda, width: 52, textAlign: "right" }} />
                                %
                              </label>
                            )}
                            {/* EL IVA, DICHO. La orden cobra sin IVA y el costo
                                que usa es sin IVA: si la pantalla mostrara solo
                                el total de la proforma, los dos números no
                                cuadrarían contra el papel del proveedor. */}
                            {/* EL IVA VA SIEMPRE AFUERA: no es del proveedor ni
                                nuestro, es del fisco, y el presupuesto está
                                cargado sin él. Lo que se lee hoy ya viene sin
                                IVA; lo que se leyó antes vino con el IVA
                                adentro y hay que decirlo, porque si no el
                                margen de esa orden está 15 puntos abajo y nada
                                lo dice. */}
                            <span style={{ color: c.neta === false ? colors.warning : colors.muted }}>
                              {(c.items || []).length} renglones · ${fmt(c.total)}
                              {c.neta === false
                                ? " · se leyó con el IVA adentro, cuando el lector lo pedía así. El margen de esta orden está abajo de lo real."
                                : " · sin IVA"}
                            </span>
                            <button onClick={() => setVerRenglones(v => v === c.id ? null : c.id)}
                              style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font, fontSize: 11, color: colors.brand, textDecoration: "underline" }}>
                              {verRenglones === c.id ? "ocultar lo leído" : "ver lo leído"}
                            </button>
                            {editable && (c.items || []).length > 0 && (
                              <button onClick={() => hacer(() => agregarPartidas(o, c, suyas))} disabled={ocupado}
                                style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font, fontSize: 11, color: colors.brand, textDecoration: "underline" }}>
                                agregar sus renglones como partidas
                              </button>
                            )}
                            {/* VISIBLE SOLO CUANDO FALTA, Y COMO BOTÓN. Al
                                subir la cotización los costos bajan solos; esto
                                es para la cotización que ya estaba cargada de
                                antes, o para volver a intentarlo después de
                                corregir el nombre de una partida. */}
                            {puedeEditar && adiciones.some(l => !tieneCosto(l)) && (c.items || []).length > 0 && (
                              <Button variant="outline" size="sm" disabled={ocupado}
                                onClick={async () => {
                                  setOcupado(true);
                                  const texto = await ponerLosCostos(o, c, suyas);
                                  setOcupado(false);
                                  await cargar(); onCambio?.();
                                  setAviso(texto);
                                }}>
                                Poner los costos en las partidas
                              </Button>
                            )}
                            {puedeEditar && (
                              <button onClick={() => { if (window.confirm("¿Quitar esta cotización? Se borra el archivo. Los costos que ya se pusieron en las partidas se quedan.")) hacer(() => borrarCotizacion(c)); }}
                                title="Quitar la cotización"
                                style={{ background: "none", border: "none", color: colors.border, cursor: "pointer", display: "flex", padding: 0, marginLeft: "auto" }}>
                                <Trash2 size={12} />
                              </button>
                            )}
                          </div>
                          {verRenglones === c.id && (
                            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11, marginTop: 5 }}>
                              <tbody>
                                {(c.items || []).map((x, k) => (
                                  <tr key={k} style={{ borderTop: `1px solid ${colors.neutralSoft}` }}>
                                    <td style={{ padding: "3px 4px", color: colors.ink }}>{x.descripcion}</td>
                                    <td style={{ padding: "3px 4px", textAlign: "right", color: colors.muted, whiteSpace: "nowrap" }}>{fmt(x.cantidad)} {x.unidad}</td>
                                    <td style={{ padding: "3px 4px", textAlign: "right", fontWeight: 600, whiteSpace: "nowrap" }}>${fmt(x.monto)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                        </div>
                      ))}
                      {puedeEditar && (
                        <button onClick={() => { cotPara.current = o; cotRef.current?.click(); }} disabled={!!leyendoCot}
                          onDragOver={ev => { ev.preventDefault(); ev.dataTransfer.dropEffect = "copy"; }}
                          onDrop={ev => { ev.preventDefault(); const f2 = [...(ev.dataTransfer?.files || [])][0]; if (f2) subirCotizacion(o, f2); }}
                          style={{ width: "100%", background: colors.bg, border: `1px dashed ${colors.border}`, borderRadius: 8, padding: "8px",
                            color: colors.inkSoft, fontSize: 12, cursor: leyendoCot ? "wait" : "pointer", fontFamily: colors.font,
                            display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                          <FileText size={13} />
                          {leyendoEsta ? `NOVA está leyendo… ${leyendoCot.paso || ""}`
                            : cots.length ? "Subir otra cotización" : "Subir la cotización del proveedor (PDF, foto o Excel)"}
                        </button>
                      )}
                    </div>
                  );
                })()}

                <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, marginBottom: 3 }}>
                  CAPÍTULO II · ADICIONES Y REDUCCIONES
                </div>

                {/* UN PRECIO YA FIRMADO NO SE MUEVE EN UNA ORDEN DE CAMBIO.
                    Si alguna partida sobre un rubro del contrato no está al
                    precio pactado, se dice arriba de todo y se corrige de una
                    vez: es lo primero que va a mirar quien la aprueba. */}
                {(() => {
                  const fuera = fueraDeLoPactado(suyas, rubros);
                  if (!fuera.length) return null;
                  const arriba = fuera.filter(x => x.diferencia > 0).length;
                  return (
                    <div style={{ background: colors.dangerSoft, border: `1px solid ${colors.dangerBorder}`,
                      borderRadius: 8, padding: "8px 10px", marginBottom: 8, fontSize: 11.5, color: colors.ink, lineHeight: 1.5 }}>
                      <strong style={{ color: colors.danger }}>
                        {fuera.length} {fuera.length === 1 ? "partida no está" : "partidas no están"} al precio pactado en el contrato
                      </strong>
                      {arriba > 0 && <> · {arriba === fuera.length ? "todas" : arriba} por encima</>}.
                      {" "}Lo que es más o menos cantidad de un rubro del contrato va al precio que el cliente firmó, sin IVA:
                      el impuesto se suma al pie.
                      {editable && (
                        <div style={{ marginTop: 6 }}>
                          <button disabled={ocupado}
                            onClick={() => hacer(async () => {
                              for (const x of fuera) {
                                const r = await guardarLinea(x.linea.id, { precio_unitario: x.pactado });
                                if (r.error) return r.error;
                              }
                              return null;
                            })}
                            style={{ background: colors.danger, color: "#fff", border: "none", borderRadius: 7,
                              padding: "5px 11px", fontSize: 11.5, fontWeight: 700, cursor: "pointer", fontFamily: colors.font }}>
                            Poner el precio del contrato en {fuera.length === 1 ? "esa partida" : `las ${fuera.length}`}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Lo que cambia, línea por línea. */}
                {suyas.length > 0 && (
                  <div style={{ overflowX: "auto", marginBottom: 8 }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, minWidth: 520 }}>
                      <thead>
                        <tr style={{ background: colors.bg }}>
                          {["", "Item", "Rubro", "Descripción", "Unid", "Cant", "P. unit", "Total", "Costo u.", ""].map((h, i) => (
                            <th key={h + i} title={i === 8 ? "Lo que cuesta según la cotización del proveedor. Interno: no sale en el documento." : undefined}
                              style={{ textAlign: i >= 5 && i <= 8 ? "right" : i === 4 ? "center" : "left",
                              padding: "5px 6px", fontSize: 9.5, color: colors.muted, letterSpacing: 0.3, fontWeight: 700 }}>{h.toUpperCase()}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {[["aumenta", "ADICIONES", sub.adiciones], ["quita", "REDUCCIONES", sub.reducciones]].map(([tipo, titulo, monto]) => (
                          <Fragment key={tipo}>
                            <tr><td colSpan={10} style={{ background: colors.neutralSoft, padding: "3px 6px", fontSize: 9.5, fontWeight: 700, letterSpacing: 0.4, color: colors.inkSoft }}>{titulo}</td></tr>
                            {suyas.filter(l => (tipo === "quita" ? l.tipo === "quita" : l.tipo !== "quita")).map((l, i, grupo) => (
                              <Fragment key={l.id}>
                              <tr style={{ borderTop: `1px solid ${colors.neutralSoft}` }}>
                                {/* SUBIRLA Y BAJARLA. El que aprueba la orden
                                    la lee en el orden del trabajo: primero lo
                                    que se demuele, después lo que se
                                    construye. Las partidas entran en el orden
                                    en que venían en la proforma, que es el del
                                    proveedor. */}
                                <td style={{ padding: "3px 2px", width: 14 }}>
                                  {editable && grupo.length > 1 && (
                                    <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                                      <button onClick={() => hacer(() => moverLinea(suyas, l.id, -1))}
                                        disabled={i === 0 || ocupado} title="Subirla"
                                        style={{ background: "none", border: "none", padding: 0, lineHeight: 1, fontSize: 8,
                                          cursor: i === 0 ? "default" : "pointer", color: i === 0 ? colors.border : colors.muted }}>▲</button>
                                      <button onClick={() => hacer(() => moverLinea(suyas, l.id, 1))}
                                        disabled={i === grupo.length - 1 || ocupado} title="Bajarla"
                                        style={{ background: "none", border: "none", padding: 0, lineHeight: 1, fontSize: 8,
                                          cursor: i === grupo.length - 1 ? "default" : "pointer",
                                          color: i === grupo.length - 1 ? colors.border : colors.muted }}>▼</button>
                                    </div>
                                  )}
                                </td>
                                <td style={{ padding: "5px 6px", color: colors.muted, fontSize: 11, whiteSpace: "nowrap" }}>{l.item || ""}</td>
                                <td style={{ padding: "5px 6px", color: colors.muted, fontSize: 11, whiteSpace: "nowrap" }}>{l.rubro_codigo || ""}</td>
                                {/* LAS PARTIDAS SE CORRIGEN DONDE SE LEEN.
                                    Una orden se arma de a poco y el precio
                                    cambia una vez más antes de mandarla. Sin
                                    esto, corregir una cantidad obligaba a
                                    borrar la línea y escribirla de nuevo
                                    entera, que es como se pierde la
                                    descripción que alguien ya había redactado
                                    bien. Se guarda al salir del campo. */}
                                <td style={{ padding: "5px 6px", color: colors.ink }}>
                                  {editable ? (
                                    <input defaultValue={l.descripcion || ""} key={`d${l.id}-${l.descripcion}`}
                                      onBlur={e => e.target.value.trim() !== (l.descripcion || "")
                                        && hacer(() => guardarLinea(l.id, { descripcion: e.target.value }))}
                                      style={{ ...celda, width: "100%" }} />
                                  ) : l.descripcion}
                                  {l.especificacion && <div style={{ fontSize: 10, color: colors.muted }}>{l.especificacion}</div>}
                                  {l.capitulo && <div style={{ fontSize: 10, color: colors.muted }}>{l.capitulo}</div>}
                                  {/* QUÉ CLASE DE CAMBIO ES. Trabajo nuevo
                                      que no estaba cotizado, o más o menos
                                      cantidad de un rubro del contrato: son
                                      conversaciones distintas con el cliente,
                                      y el documento las separa en bloques.
                                      Acá va en cada partida, para no desarmar
                                      el orden en que se acomodaron. */}
                                  {(l.tipo === "quita" || adicionesPorClase(suyas).separar) && (() => {
                                    const clase = claseDePartida(l);
                                    const contratado = contratadoDe(l, rubros, fmt);
                                    return (
                                      <div style={{ fontSize: 9.5, marginTop: 1, color: colors.muted }}>
                                        <strong style={{ letterSpacing: 0.3,
                                          color: clase === "nuevo" ? colors.brand : clase === "mas" ? colors.inkSoft : colors.danger }}>
                                          {CLASES[clase].corto.toUpperCase()}
                                        </strong>
                                        {clase === "nuevo" ? " · no estaba cotizado" : contratado ? ` · ${contratado.toLowerCase()}` : ""}
                                      </div>
                                    );
                                  })()}
                                </td>
                                <td style={{ padding: "5px 6px", textAlign: "center", color: colors.muted }}>
                                  {editable ? (
                                    <input defaultValue={l.unidad || ""} key={`u${l.id}-${l.unidad}`}
                                      onBlur={e => e.target.value.trim() !== (l.unidad || "")
                                        && hacer(() => guardarLinea(l.id, { unidad: e.target.value }))}
                                      style={{ ...celda, width: 46, textAlign: "center" }} />
                                  ) : (l.unidad || "")}
                                </td>
                                <td style={{ padding: "5px 6px", textAlign: "right" }}>
                                  {editable ? (
                                    <input type="number" step="0.01" defaultValue={l.cantidad ?? ""} key={`c${l.id}-${l.cantidad}`}
                                      onBlur={e => Number(e.target.value) !== Number(l.cantidad)
                                        && hacer(() => guardarLinea(l.id, { cantidad: e.target.value }))}
                                      style={{ ...celda, width: 66, textAlign: "right" }} />
                                  ) : fmt(l.cantidad)}
                                </td>
                                <td style={{ padding: "5px 6px", textAlign: "right" }}>
                                  {editable ? (
                                    <input type="number" step="0.01" defaultValue={l.precio_unitario ?? ""} key={`p${l.id}-${l.precio_unitario}`}
                                      onBlur={e => Number(e.target.value) !== Number(l.precio_unitario)
                                        && hacer(() => guardarLinea(l.id, { precio_unitario: e.target.value }))}
                                      style={{ ...celda, width: 82, textAlign: "right" }} />
                                  ) : fmt(l.precio_unitario)}
                                  {/* CONTRA EL PRECIO PACTADO. Lo que es más o
                                      menos cantidad de un rubro del contrato
                                      va al precio que el cliente firmó, y acá
                                      se ve si esta partida lo respeta. */}
                                  {(() => {
                                    const p = contraLoPactado(l, rubros);
                                    if (!p) return null;
                                    return p.fuera ? (
                                      <div style={{ fontSize: 9.5, color: colors.danger, whiteSpace: "nowrap" }}>
                                        pactado ${fmt(p.pactado)} · {p.diferencia > 0 ? "+" : "−"}{fmt(Math.abs(p.pct))}%
                                      </div>
                                    ) : (
                                      <div style={{ fontSize: 9.5, color: colors.muted, whiteSpace: "nowrap" }}>precio pactado</div>
                                    );
                                  })()}
                                </td>
                                <td style={{ padding: "5px 6px", textAlign: "right", fontWeight: 600 }}>${fmt((Number(l.cantidad) || 0) * (Number(l.precio_unitario) || 0))}</td>
                                {/* EL COSTO SE PUEDE CORREGIR AUNQUE ESTÉ APROBADA:
                                    no cambia nada de lo que se firmó —es lo
                                    que cuesta, no lo que se cobra— y es justo
                                    lo que hay que cargarle a una orden vieja
                                    para poder liquidarla. */}
                                <td style={{ padding: "5px 6px", textAlign: "right", whiteSpace: "nowrap" }}>
                                  {l.tipo === "quita" ? null : puedeEditar ? (
                                    <input type="number" step="0.01" defaultValue={l.costo_unitario ?? ""} key={`k${l.id}-${l.costo_unitario}`}
                                      placeholder="—"
                                      onBlur={e => {
                                        const v = e.target.value;
                                        const antes = l.costo_unitario ?? "";
                                        if (v === "" ? antes === "" : Number(v) === Number(antes) && antes !== "") return;
                                        hacer(async () => (await guardarLinea(l.id, { costo_unitario: v })).error || null);
                                      }}
                                      style={{ ...celda, width: 76, textAlign: "right" }} />
                                  ) : (tieneCosto(l) ? fmt(l.costo_unitario) : "—")}
                                  {/* CUÁNTO SE LE SUBE AL COSTO, en plata y en
                                      porcentaje: es la pregunta con la que se
                                      mira cada partida antes de mandarla. */}
                                  {tieneCosto(l) && (() => {
                                    const m = precioDeLinea(l) - costoDeLinea(l);
                                    const pct = porcentajeSobreCosto(l);
                                    // EL PORCENTAJE SE MUEVE A MANO, PARTIDA POR
                                    // PARTIDA. La orden nace con el mismo margen
                                    // para todo lo nuevo, y casi nunca es el que
                                    // corresponde a cada cosa: un desmontaje y
                                    // un patch cord no llevan el mismo. Al
                                    // cambiarlo se recalcula el precio desde el
                                    // costo. Lo que tiene precio pactado en el
                                    // contrato no se mueve: ahí el porcentaje
                                    // solo se muestra.
                                    const seMueve = editable && pct != null && claseDePartida(l) !== "mas";
                                    return (
                                      <div style={{ fontSize: 9.5, whiteSpace: "nowrap", marginTop: seMueve ? 2 : 0,
                                        color: m < 0 ? colors.danger : m > 0 ? colors.success : colors.muted }}>
                                        {m < 0 ? "−" : "+"}${fmt(Math.abs(m))}
                                        {pct != null && (seMueve ? (
                                          <>
                                            {" · "}
                                            <input type="number" step="0.5" defaultValue={pct}
                                              key={`m${l.id}-${l.precio_unitario}-${l.costo_unitario}`}
                                              title="Porcentaje sobre el costo. Al cambiarlo se recalcula el precio, redondeado al centavo."
                                              onKeyDown={e => { if (e.key === "Enter") e.target.blur(); }}
                                              onBlur={e => {
                                                const v = e.target.value;
                                                if (v === "" || Number(v) === pct) return;
                                                hacer(async () => (await guardarLinea(l.id, {
                                                  precio_unitario: precioConPorcentaje(l.costo_unitario, v) })).error || null);
                                              }}
                                              style={{ ...celda, width: 52, padding: "1px 4px", fontSize: 10.5,
                                                textAlign: "right", fontWeight: 700 }} />
                                            {" %"}
                                          </>
                                        ) : <strong> · {pct > 0 ? "+" : pct < 0 ? "−" : ""}{fmt(Math.abs(pct))}%</strong>)}
                                      </div>
                                    );
                                  })()}
                                </td>
                                <td style={{ padding: "5px 6px", textAlign: "right" }}>
                                  {editable && (
                                    <button onClick={() => hacer(() => borrarLinea(l.id))} disabled={ocupado} title="Quitar esta línea"
                                      style={{ background: "none", border: "none", color: colors.border, cursor: "pointer", display: "flex", padding: 0 }}>
                                      <Trash2 size={12} />
                                    </button>
                                  )}
                                </td>
                              </tr>
                              {/* LO QUE YA SE CARGÓ A ESTA ADICIÓN, con su papel para verlo
                                  en pantalla (Hernán, 25/12/2026). Hasta acá se veía solo
                                  en el control. Al aprobarse la orden, la base lo pasa al
                                  rubro (236) y deja de estar acá. */}
                              {tipo !== "quita" && (facturasPartida[l.id] || []).length > 0 && (
                                <tr className="facturas-de-la-partida">
                                  <td />
                                  <td colSpan={9} style={{ padding: "0 6px 6px" }}>
                                    <div style={{ background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: 6,
                                      padding: "5px 8px", display: "grid", gap: 3, fontSize: 11 }}>
                                      <div style={{ fontSize: 9.5, fontWeight: 700, color: colors.warning, letterSpacing: 0.3 }}>
                                        {esperaAprobacion(o) ? "CARGADO A ESTA ADICIÓN · ESPERA QUE SE APRUEBE LA ORDEN"
                                          : "CARGADO A ESTA ADICIÓN · LA ORDEN YA NO ESPERA: HAY QUE REASIGNARLO EN EL CONTROL"}
                                      </div>
                                      {facturasPartida[l.id].map(f => (
                                        <div key={f.id} className="factura-de-la-partida" style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
                                          <span style={{ color: colors.muted }}>{f.fecha}</span>
                                          <span style={{ color: colors.ink, fontWeight: 500 }}>{f.proveedor}</span>
                                          <span style={{ color: colors.muted }}>{f.numero}</span>
                                          {f.de && <span style={{ color: colors.inkSoft }}>{f.de}</span>}
                                          <span style={{ marginLeft: "auto", fontWeight: 700 }}>${fmt(f.monto)}</span>
                                          {f.archivo
                                            ? <button type="button" className="ver-factura-de-la-partida"
                                                onClick={() => abrirArchivo(f.archivo, { nombre: f.nombre || "factura" })}
                                                style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font,
                                                  fontSize: 11, color: colors.brand, fontWeight: 600 }}>
                                                <FileText size={11} style={{ verticalAlign: -1 }} /> Ver
                                              </button>
                                            : <span style={{ color: colors.muted, fontSize: 10.5 }}>sin papel</span>}
                                        </div>
                                      ))}
                                    </div>
                                  </td>
                                </tr>
                              )}
                              </Fragment>
                            ))}
                            <tr>
                              <td colSpan={7} style={{ padding: "4px 6px", textAlign: "right", fontSize: 11, fontWeight: 700, color: colors.inkSoft }}>SUBTOTAL {titulo}</td>
                              <td style={{ padding: "4px 6px", textAlign: "right", fontWeight: 700 }}>${fmt(monto)}</td>
                              <td />
                              <td />
                            </tr>
                          </Fragment>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Agregar una línea: lo que se saca va con "Quita", y el signo
                    lo pone el sistema. Escribir montos en negativo a mano es de
                    donde salen las órdenes que no cuadran. */}
                {/* El formulario estaba siempre abierto, debajo de la tabla de
                    adiciones y reducciones. Un formulario con los mismos
                    encabezados que la tabla de arriba se lee como una copia de
                    lo que ya está, no como la forma de agregar algo. Una acción
                    no debería parecerse al contenido. */}
                {/* UN BOTÓN PARA CADA COSA, Y CADA UNO ABRE LO SUYO.
                    Había uno solo, «Agregar una adición o una reducción», y
                    adentro dos pastillas para elegir. «Adición» ya venía
                    marcada: al tocarla no pasaba nada, y parecía rota
                    (Hernán, 14/12/2026). Con las mismas palabras que la tabla
                    de arriba y que el PDF que firma el cliente. */}
                {editable && (agregandoEn !== o.id ? (
                  <div className="agregar-a-la-orden" style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
                    {[["aumenta", "Adición", colors.brand], ["quita", "Reducción", colors.danger], ["cantidad", "Cambiar cantidad", colors.inkSoft]].map(([tipo, label, c]) => (
                      <button key={tipo} onClick={() => {
                        setAgregandoEn(o.id);
                        setLinea(tipo === "cantidad" ? { ...LINEA_VACIA, nueva: "" } : { ...LINEA_VACIA, tipo });
                        // Reducir y cambiar la cantidad empiezan por elegir qué: el presupuesto se abre solo.
                        setBuscaRubro(""); setEligiendo(tipo === "aumenta" ? null : "rubro");
                      }}
                        style={{ background: "#fff", border: `1px solid ${c}`, borderRadius: 8,
                          padding: "8px 14px", color: c, fontSize: 12, fontWeight: 600, cursor: "pointer",
                          fontFamily: colors.font, display: "inline-flex", alignItems: "center", gap: 6 }}>
                        {tipo === "cantidad" ? <PencilLine size={12} /> : <Plus size={12} />} {label}
                      </button>
                    ))}
                  </div>
                  ) : (
                  <div className="nueva-partida" style={{ background: colors.bg, borderRadius: 8, padding: 9, marginBottom: 8 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 7,
                      color: linea.nueva !== undefined ? colors.ink : linea.tipo === "quita" ? colors.danger : colors.brand }}>
                      {linea.nueva !== undefined ? "Cambiar la cantidad de un rubro" : linea.tipo === "quita" ? "Nueva reducción" : "Nueva adición"}
                    </div>
                    {/* Cada modo pide lo suyo y nada más. Antes se mostraban
                        los ocho campos siempre: con "Agrega" aparecía un
                        desplegable para elegir un rubro del presupuesto, y con
                        "Saca" aparecían capítulo, especificación y precio para
                        escribir a mano. La mitad de la pantalla no aplicaba
                        nunca, y eso obliga a decidir campo por campo cuál
                        ignorar. */}
                    <div style={{ display: "grid", gap: 6 }}>
                      {linea.nueva !== undefined ? (
                        <>
                          <BotonDelPresupuesto nombre="Rubro al que le cambia la cantidad" abierto={eligiendo === "rubro"}
                            vacio="¿A qué rubro le cambia la cantidad?"
                            elegido={linea.obra_rubro_id ? `${linea.rubro_codigo ? `${linea.rubro_codigo}. ` : ""}${linea.descripcion}` : ""}
                            onClick={() => elegirEn("rubro")} />
                          {linea.obra_rubro_id && (
                            <EnCuantoQueda partida={linea} onCambio={v =>
                              setLinea(l => conLaCantidad(l, rubrosBase.find(x => String(x.id) === String(l.obra_rubro_id)), l.hoy, v))} />
                          )}
                        </>
                      ) : linea.tipo === "quita" ? (
                        <>
                          {/* Sacar es sacar algo que está: se elige, no se
                              escribe. Con la descripción tipeada a mano el
                              monto no coincide con lo contratado y la resta no
                              cuadra contra el presupuesto. */}
                          <BotonDelPresupuesto nombre="Rubro que se reduce" abierto={eligiendo === "rubro"}
                            vacio="¿Qué rubro del presupuesto se reduce?"
                            elegido={linea.obra_rubro_id ? `${linea.rubro_codigo ? `${linea.rubro_codigo}. ` : ""}${linea.descripcion}` : ""}
                            onClick={() => elegirEn("rubro")} />
                          {linea.obra_rubro_id && (
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 110px 120px", gap: 6, alignItems: "center" }}>
                              <span style={{ fontSize: 11, color: colors.muted }}>
                                Se reduce {linea.unidad ? `en ${linea.unidad}` : ""} a ${fmt(linea.precio_unitario)} cada uno
                              </span>
                              <input type="number" step="0.01" value={linea.cantidad}
                                onChange={e => setLinea(l => ({ ...l, cantidad: e.target.value }))}
                                placeholder="Cuánto" style={{ ...inputStyle, padding: "7px 9px", fontSize: 12 }} />
                              <span style={{ fontSize: 13, fontWeight: 700, color: colors.danger, textAlign: "right" }}>
                                −${fmt((Number(linea.cantidad) || 0) * (Number(linea.precio_unitario) || 0))}
                              </span>
                            </div>
                          )}
                        </>
                      ) : (
                        <>
                          {/* ADICIONAR ALGO QUE YA ESTÁ CONTRATADO.
                              Más metros del mismo piso, dos puertas más de las
                              mismas. No toca el rubro original —el contrato no
                              se modifica, la adición vive en la orden— pero se
                              lleva su descripción, su unidad y su PRECIO
                              CONTRACTUAL, que es el que ya se negoció.
                              Tipearlo de nuevo es como aparece un adicional
                              del mismo trabajo a otro precio, y esa diferencia
                              la encuentra justo el que lo paga. */}
                          <BotonDelPresupuesto nombre="Tomar un rubro del presupuesto" abierto={eligiendo === "rubro"}
                            vacio="Tomar un rubro del presupuesto (opcional): se copia su precio"
                            onClick={() => elegirEn("rubro")} />
                          <input value={linea.descripcion} onChange={e => setLinea(l => ({ ...l, descripcion: e.target.value }))}
                            placeholder="Qué se adiciona al contrato" style={{ ...inputStyle, padding: "7px 9px", fontSize: 12.5 }} />
                          {linea.rubro_codigo && (
                            <div style={{ fontSize: 10.5, color: colors.muted, marginTop: -2 }}>
                              Precio tomado del rubro {linea.rubro_codigo} del contrato. El rubro original no se toca.
                            </div>
                          )}
                          <BotonDelPresupuesto nombre="Capítulo de la adición" abierto={eligiendo === "capitulo"}
                            vacio="¿A qué capítulo va?" elegido={linea.capitulo ? `Va a ${linea.capitulo}` : ""}
                            onClick={() => elegirEn("capitulo")} />
                          {/* Con su nombre encima y no adentro: «P.U.» y
                              «Costo u.» en gris desaparecían al escribir, y
                              se llenaba el costo creyendo que era el precio. */}
                          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(96px, 1fr))", gap: 6 }}>
                            {[["unidad", "UNIDAD", "u, m2"], ["cantidad", "CANTIDAD", ""], ["precio_unitario", "PRECIO AL CLIENTE", "0.00"], ["costo_unitario", "COSTO (INTERNO)", "si se sabe"]].map(([k, nombre, pista]) => (
                              <label key={k} style={{ display: "block", fontSize: 9.5, fontWeight: 700, letterSpacing: 0.3, color: colors.muted }}>
                                {nombre}
                                <input {...(k === "unidad" ? {} : { type: "number", step: "0.01", inputMode: "decimal" })} value={linea[k]} placeholder={pista}
                                  title={k === "costo_unitario" ? "Lo que cuesta cada unidad según el proveedor. No sale en el documento. Vacío si no se sabe." : undefined}
                                  onChange={e => { const v = e.target.value; setLinea(l => ({ ...l, [k]: v })); }}
                                  style={{ ...inputStyle, padding: "7px 9px", fontSize: 12, marginTop: 3 }} />
                              </label>
                            ))}
                          </div>
                          {/* Lo que casi nunca hace falta, fuera del camino.
                              La especificación la usa una obra de cada diez y
                              el número de rubro lo pone el control: tenerlos
                              siempre a la vista hacía que el formulario
                              pareciera pedir ocho cosas para agregar una. */}
                          {verDetalle ? (
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                              <input value={linea.especificacion} onChange={e => setLinea(l => ({ ...l, especificacion: e.target.value }))}
                                placeholder="Especificación técnica" style={{ ...inputStyle, padding: "7px 9px", fontSize: 12 }} />
                              <input value={linea.rubro_codigo} onChange={e => setLinea(l => ({ ...l, rubro_codigo: e.target.value }))}
                                placeholder="N° de rubro" style={{ ...inputStyle, padding: "7px 9px", fontSize: 12 }} />
                            </div>
                          ) : (
                            <button onClick={() => setVerDetalle(true)}
                              style={{ background: "none", border: "none", padding: 0, color: colors.muted, fontSize: 11,
                                cursor: "pointer", fontFamily: colors.font, textAlign: "left" }}>
                              + especificación y número de rubro
                            </button>
                          )}
                        </>
                      )}
                    </div>
                    {linea.obra_rubro_id && (() => {
                      const r = rubrosBase.find(x => String(x.id) === String(linea.obra_rubro_id));
                      if (!r) return null;
                      const monto = (Number(linea.cantidad) || 0) * (Number(linea.precio_unitario) || 0);
                      // SIN IVA, como la orden y como el panel: con el IVA adentro
                      // decía otro número que el que se acababa de tocar, y dejaba
                      // sacar un 15% más de lo que había sin avisar.
                      const sePasa = linea.nueva === undefined && linea.tipo === "quita" && monto > baseSinIva(r) + 0.005;
                      return (
                        <div style={{ fontSize: 10.5, color: sePasa ? colors.warning : colors.muted, marginTop: 5, lineHeight: 1.5 }}>
                          Ese rubro tiene ${fmt(baseSinIva(r))} sin IVA en el presupuesto ({fmt(r.cantidad)} {r.unidad || ""}).
                          {yaMovido[r.id] && ` ${yaMovido[r.id].texto}.`}
                          {sePasa && " Estás sacando más de lo que había: revisá la cantidad."}
                        </div>
                      );
                    })()}

                    {/* Siempre responde: si falta algo, dice qué, acá mismo.
                        Y queda abierto en lo que se estaba agregando, que casi
                        nunca es uno solo. */}
                    <Button size="sm" style={{ marginTop: 8 }} disabled={ocupado}
                      onClick={async () => {
                        const falta = loQueFaltaEnLaPartida(linea);
                        setFaltaLinea(falta);
                        if (falta) return;
                        setOcupado(true);
                        const r = linea.nueva !== undefined ? await guardarLaCantidad(o, suyas)
                          : await agregarLinea(o.id, { ...linea, orden: suyas.length }, suyas);
                        setOcupado(false);
                        if (r.error) { setFaltaLinea(`No se pudo ${linea.nueva !== undefined ? "cambiar" : "agregar"}: ${r.error}`); return; }
                        setLinea(linea.nueva !== undefined ? { ...LINEA_VACIA, nueva: "" } : { ...LINEA_VACIA, tipo: linea.tipo }); setVerDetalle(false); setEligiendo(null); await cargar(); onCambio?.();
                      }}>
                      {linea.nueva !== undefined ? <Check size={12} /> : <Plus size={12} />}{" "}
                      {linea.nueva !== undefined ? "Cambiar la cantidad" : linea.tipo === "quita" ? "Agregar la reducción" : "Agregar la adición"}
                    </Button>
                    <button onClick={() => { setAgregandoEn(null); setVerDetalle(false); setEligiendo(null); }}
                      style={{ background: "none", border: "none", marginLeft: 10, color: colors.muted,
                        fontSize: 11.5, cursor: "pointer", fontFamily: colors.font }}>
                      Cerrar
                    </button>
                    {faltaLinea && <div role="alert" className="falta-en-la-partida" style={{ fontSize: 12, color: colors.danger, marginTop: 6 }}>{faltaLinea}</div>}
                    {/* EL PRESUPUESTO A LA DERECHA, CON SU BUSCADOR, como en las
                        otras pantallas (Hernán, 14/12/2026). Eran tres listas
                        desplegables de ciento y pico de rubros. */}
                    {eligiendo && (
                      <PresupuestoFlotante rubros={rubrosParaLaOrden(rubrosBase)} busca={buscaRubro} onBusca={setBuscaRubro}
                        debajo={yaMovido} onCerrar={() => setEligiendo(null)}
                        elegido={eligiendo === "capitulo" ? `cap:${linea.capitulo}` : linea.obra_rubro_id ? `rubro:${linea.obra_rubro_id}` : null}
                        eligiendo={{ texto: eligiendo === "capitulo" ? "Tocá a qué capítulo va la adición, o un rubro que esté en él"
                          : linea.nueva !== undefined ? "Tocá el rubro al que le cambia la cantidad"
                          : linea.tipo === "quita" ? "Tocá el rubro que se reduce"
                          : "Tocá el rubro del que se copia el precio" }}
                        textoDelCapitulo="va a este capítulo"
                        onElegirCapitulo={eligiendo === "capitulo" ? c => { setLinea(l => ({ ...l, capitulo: c })); setEligiendo(null); } : null}
                        onElegir={rb => {
                          if (linea.nueva !== undefined) {
                            // Si la orden ya lo movía, se muestra en cuánto lo dejó.
                            const hoy = cantidadSinEstaOrden(rb, { ordenes, lineas }, o.id), ya = lasQueYaLoMueven(suyas, rb);
                            setLinea(l => conLaCantidad(l, rb, hoy, ya.length === 1 ? enCuantoQueda(hoy, ya[0]) : ""));
                          } else setLinea(l => (eligiendo === "capitulo" ? { ...l, capitulo: rb.capitulo || "" } : conElRubro(l, rb)));
                          setEligiendo(null);
                        }} />
                    )}
                  </div>
                ))}

                {/* EL RESULTADO, COMO CIERRA UN DOCUMENTO COMERCIAL.
                    La orden se cotiza sin IVA —el precio de cada partida, el
                    margen y lo que se discute con el proveedor— pero el cliente
                    paga el total con IVA, y ese total con IVA es el que entra al
                    control de obra. Sin el pie, el papel firmado y el control
                    dicen dos números distintos y nadie puede atar los dos. */}
                {/* EL IVA VA DESPUÉS DE LOS HONORARIOS, Y CADA COSA CON EL SUYO.
                    El pie sumaba el IVA sobre el neto y se olvidaba del
                    honorario: decía que al control entraban $331,44 cuando
                    entran $364,58. Y no entran juntos: el trabajo va a los
                    rubros de la orden y el honorario al capítulo de
                    HONORARIOS, cada uno con su IVA, que es como se factura y
                    como se descuenta después. */}
                {(() => {
                  const ivaDe = v => Math.round(v * ivaDeLaObra) / 100;
                  const signo = v => (v < 0 ? "−" : "+");
                  const color = v => (v < 0 ? colors.success : colors.danger);
                  const renglon = (texto, valor, chico, nota) => (
                    <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: chico ? 2 : 3 }}>
                      <span style={{ flex: 1, fontSize: chico ? 11.5 : 12,
                        color: chico ? colors.muted : colors.inkSoft, fontWeight: chico ? 400 : 600 }}>
                        {texto}{nota && <span style={{ color: colors.muted, fontWeight: 400 }}> · {nota}</span>}
                      </span>
                      <span style={{ fontSize: chico ? 12.5 : 13.5, fontWeight: chico ? 400 : 700,
                        color: chico ? colors.muted : color(valor) }}>
                        {signo(valor)}${fmt(Math.abs(valor))}
                      </span>
                    </div>
                  );
                  return (
                    <div style={{ padding: "7px 0", borderTop: `1px solid ${colors.neutralSoft}`, marginBottom: 8 }}>
                      {renglon("Trabajo", total, false, "va a los rubros de la orden")}
                      {ivaDeLaObra > 0 && renglon(`IVA ${fmt(ivaDeLaObra).replace(/[.,]00$/, "")}%`, ivaDe(total), true)}
                      {hon.hay && renglon(`Honorarios ${hon.pct}%`, hon.honorarios, false, "van al capítulo de HONORARIOS")}
                      {hon.hay && ivaDeLaObra > 0 && renglon(`IVA ${fmt(ivaDeLaObra).replace(/[.,]00$/, "")}%`, ivaDe(hon.honorarios), true)}
                      <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 4,
                        paddingTop: 4, borderTop: `1px solid ${colors.neutralSoft}` }}>
                        <span style={{ flex: 1, fontSize: 12, color: colors.ink, fontWeight: 700 }}>
                          Total · es el que entra al control
                        </span>
                        <span style={{ fontSize: 16, fontWeight: 700, color: color(hon.subtotal) }}>
                          {signo(hon.subtotal)}${fmt(Math.abs(hon.subtotal + ivaDe(hon.subtotal)))}
                        </span>
                      </div>
                    </div>
                  );
                })()}
                {/* ── LO QUE DEJA ESTA ORDEN ───────────────────────────────
                    Cobrado contra costado, en un cuadro y no en un renglón de
                    texto. Es el número con el que se pone el precio de la
                    próxima orden, y estaba escrito como una nota al pie.

                    El costo son dos cosas: lo que cuestan las partidas, que
                    sale de la proforma, y los gastos que no son partidas —el
                    flete, la mano de obra propia, el andamio—, que antes no
                    tenían dónde ir y hacían que el margen se viera más alto
                    que el de verdad. */}
                {(() => {
                  const suyosGastos = gastos[o.id] || [];
                  const cuenta = costoDeLaOrden({ lineas: suyas, gastos: suyosGastos });
                  if (!cuenta.cobrado && !cuenta.costo && !suyas.length) return null;
                  const falta = queFaltaSaber(cuenta);
                  const linea = (k, v, extra = {}) => (
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "2px 0", ...extra }}>
                      <span>{k}</span><span style={{ whiteSpace: "nowrap" }}>{v}</span>
                    </div>
                  );
                  return (
                    <div style={{ background: colors.bg, border: `1px solid ${colors.border}`,
                      borderRadius: colors.radiusSm, padding: "9px 11px", marginBottom: 9 }}>
                      <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, marginBottom: 5 }}>
                        LO QUE DEJA ESTA ORDEN · INTERNO, NO SALE AL CLIENTE
                      </div>
                      {/* EN DOS PARTES QUE SE SUMAN SOLAS (Hernán, 14/12/2026: «las
                          matemáticas no dan»). Decía «se le cobra» de la orden
                          entera y «cuesta» de solo las partidas con costo, uno
                          debajo del otro: parecían restarse, y la resta no daba
                          el margen. Ahora cada total sale de lo que tiene encima:
                          primero lo que paga el cliente, después lo que se gana
                          en las partidas que tienen costo. Las cuentas son las
                          mismas; si todo tiene costo y no hay reducciones, las
                          dos partes son una sola. */}
                      {(() => {
                        const dos = Math.abs(cuenta.cobradoConCosto - cuenta.cobrado) > 0.004;
                        const titulo = t => <div style={{ fontSize: 10, fontWeight: 700, color: colors.inkSoft, letterSpacing: 0.3, margin: "7px 0 2px" }}>{t}</div>;
                        const conTotal = (k, v, extra) => linea(k, <strong>{v}</strong>, { borderTop: `1px solid ${colors.border}`, marginTop: 3, paddingTop: 4, fontWeight: 700, ...extra });
                        const menos = v => `−$${fmt(Math.abs(v))}`;
                        const hayCosto = cuenta.conCosto > 0 || cuenta.sueltos > 0;
                        const ganancia = (
                          <strong style={{ color: cuenta.margen < 0 ? colors.danger : colors.success }}>
                            {cuenta.margen < 0 ? "−" : ""}${fmt(Math.abs(cuenta.margen))}{cuenta.pct != null ? ` · ${cuenta.pct}%` : ""}
                          </strong>
                        );
                        return (
                          <div className="lo-que-deja" style={{ fontSize: 12, color: colors.ink, maxWidth: 440 }}>
                            {dos && <>
                              {titulo("LO QUE PAGA EL CLIENTE")}
                              {linea(`Lo que se agrega (${cuenta.adiciones} ${cuenta.adiciones === 1 ? "partida" : "partidas"})`, `$${fmt(cuenta.agregado)}`)}
                              {cuenta.reducciones > 0 && linea(`Lo que se quita (${cuenta.reducciones} ${cuenta.reducciones === 1 ? "reducción" : "reducciones"})`, menos(cuenta.quitado))}
                              {conTotal("Trabajo, sin IVA ni honorarios", `${cuenta.cobrado < 0 ? "−" : ""}$${fmt(Math.abs(cuenta.cobrado))}`)}
                            </>}
                            {hayCosto && <>
                              {titulo(dos && cuenta.sinCosto
                                ? `LO QUE GANÁS · EN LAS ${cuenta.conCosto} ${cuenta.conCosto === 1 ? "PARTIDA" : "PARTIDAS"} CON COSTO`
                                : "LO QUE GANÁS")}
                              {linea(dos ? (cuenta.sinCosto ? "Le cobrás por ellas" : "Le cobrás por lo que se agrega") : "Le cobrás (trabajo, sin IVA ni honorarios)", `$${fmt(cuenta.cobradoConCosto)}`)}
                              {linea("Te cuestan (lo que se paga al proveedor)", menos(cuenta.dePartidas))}
                              {cuenta.cuantosGastos > 0 && linea(`Otros gastos (${cuenta.cuantosGastos})`, menos(cuenta.sueltos))}
                              {conTotal("Te quedan", ganancia)}
                              {cuenta.reducciones > 0 && (
                                <div style={{ fontSize: 10.5, color: colors.muted, marginTop: 2 }}>
                                  Lo que se quita no entra acá: es trabajo que no se hace.
                                </div>
                              )}
                            </>}
                          </div>
                        );
                      })()}
                      {falta && (
                        <div style={{ fontSize: 11, color: cuenta.sinCosto ? colors.warning : colors.muted, marginTop: 5, lineHeight: 1.45 }}>
                          {falta}
                        </div>
                      )}

                      {/* LOS GASTOS, UNO POR UNO. */}
                      {suyosGastos.length > 0 && (
                        <div style={{ marginTop: 7 }}>
                          {suyosGastos.map(g => (
                            <div key={g.id} style={{ display: "flex", gap: 7, alignItems: "center",
                              padding: "3px 0", borderTop: `1px solid ${colors.neutralSoft}`, fontSize: 11.5 }}>
                              <span style={{ flex: 1, minWidth: 0, color: colors.ink }}>
                                {g.descripcion}
                                {g.proveedor ? <span style={{ color: colors.muted }}> · {g.proveedor}</span> : null}
                                {Number(g.iva) > 0 ? <span style={{ color: colors.muted }}> · se le sacó el IVA {fmt(g.iva)}%</span> : null}
                              </span>
                              {/* COTIZADO Y PAGADO NO SON LO MISMO: una
                                  liquidación hecha solo de cotizaciones es una
                                  liquidación de antes de la obra. */}
                              {puedeEditar ? (
                                <button onClick={() => hacer(async () => (await guardarGasto(o.id, { id: g.id, estado: g.estado === "real" ? "cotizado" : "real" }))?.error || null)}
                                  title={g.estado === "real" ? "Ya se pagó. Tocá para volverlo a cotizado." : "Todavía es una cotización. Tocá cuando se pague."}
                                  style={{ border: "none", borderRadius: 20, padding: "1px 8px", fontSize: 9.5, fontWeight: 700,
                                    cursor: "pointer", fontFamily: colors.font,
                                    background: g.estado === "real" ? colors.successSoft : colors.neutralSoft,
                                    color: g.estado === "real" ? colors.success : colors.muted }}>
                                  {g.estado === "real" ? "PAGADO" : "COTIZADO"}
                                </button>
                              ) : null}
                              <span style={{ fontWeight: 600, whiteSpace: "nowrap" }}>${fmt(g.monto)}</span>
                              {puedeEditar && (
                                <button onClick={() => hacer(() => borrarGasto(g.id))}
                                  style={{ background: "none", border: "none", color: colors.border, cursor: "pointer", padding: 0, display: "flex" }}>
                                  <Trash2 size={11} />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {puedeEditar && (nuevoGasto?.ordenId === o.id ? (
                        <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr 80px 62px", gap: 5, marginTop: 7 }}>
                          <input autoFocus value={nuevoGasto.descripcion} placeholder="Qué se gastó"
                            onChange={e => setNuevoGasto(g => ({ ...g, descripcion: e.target.value }))}
                            style={{ ...inputStyle, padding: "6px 8px", fontSize: 12 }} />
                          <input value={nuevoGasto.proveedor} placeholder="A quién"
                            onChange={e => setNuevoGasto(g => ({ ...g, proveedor: e.target.value }))}
                            style={{ ...inputStyle, padding: "6px 8px", fontSize: 12 }} />
                          <input type="number" step="0.01" value={nuevoGasto.monto} placeholder="Monto"
                            onChange={e => setNuevoGasto(g => ({ ...g, monto: e.target.value }))}
                            style={{ ...inputStyle, padding: "6px 8px", fontSize: 12, textAlign: "right" }} />
                          <input type="number" step="0.5" value={nuevoGasto.iva} placeholder="IVA %"
                            title="Si el monto que escribiste tiene IVA adentro, poné el porcentaje: se guarda sin IVA, porque la orden cobra sin IVA."
                            onChange={e => setNuevoGasto(g => ({ ...g, iva: e.target.value }))}
                            style={{ ...inputStyle, padding: "6px 8px", fontSize: 12, textAlign: "right" }} />
                          <div style={{ gridColumn: "1 / -1", display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                            <Button variant="primary" size="sm" disabled={ocupado || !nuevoGasto.descripcion.trim() || !Number(nuevoGasto.monto)}
                              onClick={async () => {
                                const limpio = gastoLimpio(nuevoGasto);
                                setNuevoGasto(null);
                                await hacer(async () => (await guardarGasto(o.id, limpio, currentUser))?.error || null);
                              }}>
                              Agregar el gasto
                            </Button>
                            <Button variant="secondary" size="sm" onClick={() => setNuevoGasto(null)}>Cancelar</Button>
                            <span style={{ fontSize: 10.5, color: colors.muted }}>
                              Si el monto tiene IVA adentro, poné el porcentaje: se guarda sin IVA, como el precio.
                            </span>
                          </div>
                        </div>
                      ) : (
                        <button onClick={() => setNuevoGasto({ ordenId: o.id, descripcion: "", proveedor: "", monto: "", iva: "" })}
                          style={{ background: "none", border: `1px dashed ${colors.border}`, borderRadius: 7, padding: "4px 9px",
                            color: colors.inkSoft, fontSize: 11.5, cursor: "pointer", fontFamily: colors.font, marginTop: 7 }}>
                          + Agregar un gasto (flete, mano de obra, alquiler…)
                        </button>
                      ))}

                      {/* EL PRECIO SALE DEL COSTO MÁS EL MARGEN, DE UNA VEZ.
                          Lo que NOVA leyó de la cotización es lo que cuesta; el
                          precio lo pone la oficina, y casi siempre es el mismo
                          porcentaje para toda la orden. Renglón por renglón es
                          donde se cuela la partida cobrada al costo entre
                          veinte. */}
                      {editable && cuenta.conCosto > 0 && (
                        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginTop: 8,
                          fontSize: 11.5, color: colors.inkSoft }}>
                          <span>A todas las nuevas: precio = costo +</span>
                          <input type="number" step="1" value={pctMargen[o.id] ?? ""}
                            onChange={e => setPctMargen(v => ({ ...v, [o.id]: e.target.value }))}
                            placeholder="15" style={{ ...inputStyle, padding: "3px 6px", fontSize: 11.5, width: 64, textAlign: "right" }} />
                          <span>%</span>
                          <button disabled={(pctMargen[o.id] ?? "") === "" || ocupado}
                            onClick={() => hacer(async () => {
                              for (const l of conMargen(suyas, pctMargen[o.id])) {
                                const antes = suyas.find(x => x.id === l.id);
                                if (Number(antes.precio_unitario) === Number(l.precio_unitario)) continue;
                                const r = await guardarLinea(l.id, { precio_unitario: l.precio_unitario });
                                if (r.error) return r.error;
                              }
                              return null;
                            })}
                            style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: 7,
                              padding: "3px 9px", fontSize: 11, fontWeight: 600, color: colors.brand,
                              cursor: "pointer", fontFamily: colors.font }}>
                            Aplicar a las {suyas.filter(l => l.tipo !== "quita" && tieneCosto(l) && claseDePartida(l) !== "mas").length} nuevas con costo
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* ── ¿ESTA ORDEN TIENE PLAZO? ─────────────────────────────
                    Un alquiler no es un trabajo que se hace y se termina: el
                    día dieciséis el generador sigue en la obra y el proveedor
                    sigue facturando. Decir hasta cuándo cubre lo cotizado es lo
                    único que convierte eso en un aviso en vez de en una factura
                    sorpresa dos meses después. */}
                {(() => {
                  const v = vigenciaDe(o);
                  const abierto = plazoAbierto === o.id || !!o.cubre_hasta;
                  if (!editable && !v) return null;
                  return (
                    <div style={{ marginBottom: 9 }}>
                      <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, marginBottom: 3 }}>
                        PLAZO DE LO COTIZADO
                      </div>
                      {!abierto ? (
                        <button onClick={() => setPlazoAbierto(o.id)}
                          style={{ background: "none", border: `1px dashed ${colors.border}`, borderRadius: 7, padding: "4px 9px",
                            color: colors.inkSoft, fontSize: 11.5, cursor: "pointer", fontFamily: colors.font }}>
                          + Esta orden cubre un período (alquiler, arriendo de equipo…)
                        </button>
                      ) : (
                        <>
                          <div style={{ display: "grid", gridTemplateColumns: "1.6fr 1fr 1fr", gap: 6 }}>
                            <input defaultValue={o.cubre_que || ""} readOnly={!editable} placeholder="Qué se alquila: generador 20KVA"
                              onBlur={e => editable && e.target.value !== (o.cubre_que || "")
                                && hacer(() => guardarOrden(o.id, { cubre_que: e.target.value.trim() || null }))}
                              style={{ ...inputStyle, padding: "6px 8px", fontSize: 12 }} />
                            <label style={{ fontSize: 10, color: colors.muted }}>
                              Desde
                              <input type="date" defaultValue={String(o.cubre_desde || "").slice(0, 10)} readOnly={!editable}
                                onBlur={e => editable && e.target.value !== String(o.cubre_desde || "").slice(0, 10)
                                  && hacer(() => guardarOrden(o.id, { cubre_desde: e.target.value || null }))}
                                style={{ ...inputStyle, padding: "6px 8px", fontSize: 12 }} />
                            </label>
                            <label style={{ fontSize: 10, color: colors.muted }}>
                              Hasta
                              <input type="date" defaultValue={String(o.cubre_hasta || "").slice(0, 10)} readOnly={!editable}
                                onBlur={e => editable && e.target.value !== String(o.cubre_hasta || "").slice(0, 10)
                                  && hacer(() => guardarOrden(o.id, { cubre_hasta: e.target.value || null, cubre_cerrado_at: null }))}
                                style={{ ...inputStyle, padding: "6px 8px", fontSize: 12 }} />
                            </label>
                          </div>
                          <div style={{ fontSize: 11, marginTop: 4, lineHeight: 1.5,
                            color: v?.vencida ? colors.danger : v?.porVencer ? colors.warning : colors.muted }}>
                            {v
                              ? `${v.texto}${v.cuantos ? ` · son ${v.cuantos} días` : ""}.`
                              : o.cubre_cerrado_at
                                ? "Ya se devolvió: no avisa más. Las fechas quedan, que son las que explican el cobro."
                                : "Pasado ese día, lo que siga costando no está en ninguna orden. FOREMAN avisa tres días antes y todos los días después."}
                          </div>
                          {editable && o.cubre_hasta && !o.cubre_cerrado_at && (
                            <button onClick={() => hacer(() => guardarOrden(o.id, { cubre_cerrado_at: new Date().toISOString() }))}
                              style={{ background: "none", border: "none", padding: "4px 0 0", cursor: "pointer", fontFamily: colors.font,
                                fontSize: 11, color: colors.brand, textDecoration: "underline" }}>
                              ya se devolvió
                            </button>
                          )}
                          {editable && o.cubre_cerrado_at && (
                            <button onClick={() => hacer(() => guardarOrden(o.id, { cubre_cerrado_at: null }))}
                              style={{ background: "none", border: "none", padding: "4px 0 0", cursor: "pointer", fontFamily: colors.font,
                                fontSize: 11, color: colors.brand, textDecoration: "underline" }}>
                              sigue alquilado
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  );
                })()}

                <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, marginBottom: 3 }}>
                  CAPÍTULO III · IMPACTO EN CRONOGRAMA
                </div>
                <textarea defaultValue={o.impacto_cronograma || ""} readOnly={!editable} rows={2}
                  onBlur={e => editable && e.target.value !== (o.impacto_cronograma || "") && hacer(() => guardarOrden(o.id, { impacto_cronograma: e.target.value }))}
                  placeholder="Ej: impacto estimado de 4 días por detención de trabajos"
                  style={{ ...inputStyle, fontSize: 12.5, padding: "7px 9px", resize: "vertical", marginBottom: 8, width: "100%", boxSizing: "border-box" }} />

                {/* CAPÍTULO IV · quién revisa. El contratista somos nosotros; la
                    fiscalización y el contratante responden al correo, y lo que
                    digan se escribe acá para que el papel quede completo. */}
                <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, marginBottom: 3 }}>
                  CAPÍTULO IV · REVISIÓN Y APROBACIÓN
                </div>
                {/* CÓMO VA LA FIRMA, EN UN RENGLÓN.
                    La lista de abajo lo dice persona por persona, pero la
                    pregunta que uno se hace al abrir una orden es una sola: ¿ya
                    está, o falta alguien? Y si uno ya aprobó desde el correo,
                    verla todavía sin aprobar hace dudar de que se haya
                    guardado. */}
                {(() => {
                  const firman = (aprobadores[o.id] || []).filter(a2 => a2.aprueba !== false);
                  if (!firman.length || o.estado === "aprobada") return null;
                  const yaEstan = firman.filter(a2 => a2.aprobado_at);
                  const faltan = firman.filter(a2 => !a2.aprobado_at && !a2.observacion);
                  const objetaron = firman.filter(a2 => !a2.aprobado_at && a2.observacion);
                  const mio = yaEstan.some(a2 => String(a2.email || "").toLowerCase() === String(currentUser?.email || "").toLowerCase());
                  if (!yaEstan.length && !objetaron.length) return null;
                  return (
                    <div style={{ fontSize: 11.5, lineHeight: 1.5, marginBottom: 5,
                      color: objetaron.length ? colors.danger : colors.success }}>
                      {mio ? <strong>Vos ya la aprobaste. </strong> : null}
                      Firmaron {yaEstan.length} de {firman.length}
                      {faltan.length ? ` · falta ${faltan.map(a2 => a2.nombre || a2.email).join(" y ")}` : ""}
                      {objetaron.length
                        ? ` · ${objetaron.map(a2 => a2.nombre || a2.email).join(" y ")} objetó: la orden no entra al presupuesto hasta resolverlo`
                        : faltan.length ? "" : " · entra sola al presupuesto"}
                    </div>
                  );
                })()}
                {/* QUIÉN FIRMA, CON SU CORREO: ES LA MISMA LISTA QUE SE MANDA.
                    Antes eran tres nombres sueltos que alguien tecleaba después
                    de que el otro dijera que sí por teléfono. Eso no es una
                    aprobación, es una anotación —y además obligaba a volver a
                    escribir los mismos datos en el diálogo de envío—.
                    Acá se llena una vez: nombre, empresa y correo. De esta lista
                    sale el envío, y en esta lista aparece quién aprobó. */}
                <div style={{ display: "grid", gap: 4, marginBottom: 9 }}>
                  {(aprobadores[o.id] || []).map(a2 => {
                    const estado = a2.aprueba === false ? (a2.envio_at ? "copia enviada" : "solo copia")
                      : a2.aprobado_at ? "aprobó" : a2.observacion ? "objetó"
                      : ["bounced", "failed", "complained"].includes(String(a2.envio_estado || "").toLowerCase()) ? "no le llegó"
                        : a2.envio_at ? (loAbrio(a2) ? "lo abrió" : "enviado") : "sin enviar";
                    const color = a2.aprobado_at ? colors.success : a2.observacion ? colors.warning
                      : estado === "no le llegó" ? colors.danger : colors.muted;
                    const cerrado = !!a2.envio_at;
                    return (
                      <div key={a2.id} style={{ display: "grid", gridTemplateColumns: "66px 96px 1fr 1fr 1.2fr 86px 20px", gap: 5, alignItems: "center" }}>
                        {/* QUIÉN APRUEBA Y QUIÉN SOLO SE ENTERA. No es lo
                            mismo: el que aprueba recibe su enlace y la orden
                            no entra al presupuesto hasta que él firma; el
                            otro recibe una copia. Mandarle el botón de
                            aprobar a quien no tiene que aprobar es pedirle
                            que decida algo que no le toca, y alguien lo va a
                            apretar. */}
                        {/* EL PAPEL SE PUEDE CAMBIAR AUNQUE YA SE HAYA MANDADO,
                            mientras esa persona no haya decidido: si la firma
                            de uno alcanza, el otro pasa a solo copia. Lo que no
                            se toca después del envío es quién es y su correo. */}
                        <label title={a2.aprobado_at || a2.observacion ? "Ya decidió: su papel no se cambia"
                            : a2.aprueba ? "Su firma es necesaria" : "Solo recibe copia"}
                          style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 10.5,
                            cursor: editable && !a2.aprobado_at && !a2.observacion ? "pointer" : "default",
                            color: a2.aprueba ? colors.brand : colors.muted, fontWeight: a2.aprueba ? 700 : 400 }}>
                          <input type="checkbox" checked={a2.aprueba !== false}
                            disabled={!editable || !!a2.aprobado_at || !!a2.observacion}
                            onChange={e => cambiarPapel(o, a2, e.target.checked)} />
                          aprueba
                        </label>
                        <input defaultValue={a2.rol || ""} readOnly={!editable || cerrado} placeholder="Papel"
                          onBlur={e => e.target.value !== (a2.rol || "") && hacer(() => guardarAprobador({ id: a2.id, rol: e.target.value || null }).then(r => r.error || null))}
                          style={{ ...inputStyle, fontSize: 11, padding: "5px 7px" }} />
                        <input defaultValue={a2.nombre || ""} readOnly={!editable || cerrado} placeholder="Nombre"
                          onBlur={e => e.target.value !== (a2.nombre || "") && hacer(() => guardarAprobador({ id: a2.id, nombre: e.target.value || null }).then(r => r.error || null))}
                          style={{ ...inputStyle, fontSize: 11.5, padding: "5px 7px" }} />
                        <input defaultValue={a2.empresa || ""} readOnly={!editable || cerrado} placeholder="Empresa"
                          onBlur={e => e.target.value !== (a2.empresa || "") && hacer(() => guardarAprobador({ id: a2.id, empresa: e.target.value || null }).then(r => r.error || null))}
                          style={{ ...inputStyle, fontSize: 11.5, padding: "5px 7px" }} />
                        <input defaultValue={a2.email || ""} readOnly={!editable || cerrado} placeholder="correo@empresa.com"
                          onBlur={e => e.target.value !== (a2.email || "") && hacer(() => guardarAprobador({ id: a2.id, email: e.target.value }).then(r => r.error || null))}
                          style={{ ...inputStyle, fontSize: 11.5, padding: "5px 7px" }} />
                        <span style={{ fontSize: 10.5, color, fontWeight: 700, textAlign: "right" }}>{estado}</span>
                        {editable && !cerrado ? (
                          <button onClick={() => hacer(() => borrarAprobador(a2.id))} title="Quitarlo de la lista"
                            style={{ background: "none", border: "none", color: colors.border, cursor: "pointer", padding: 0 }}>
                            <Trash2 size={12} />
                          </button>
                        ) : <span />}
                      </div>
                    );
                  })}
                  {(aprobadores[o.id] || []).filter(x => x.observacion).map((x, k) => (
                    <div key={`obs${k}`} style={{ fontSize: 11.5, color: colors.ink, background: colors.warningSoft,
                      border: `1px solid ${colors.warningBorder}`, borderRadius: 6, padding: "5px 8px", lineHeight: 1.45 }}>
                      <strong>{x.nombre || x.email}:</strong> {x.observacion}
                    </div>
                  ))}
                  {editable && (
                    <div style={{ display: "flex", gap: 9, alignItems: "center", flexWrap: "wrap", marginTop: 2 }}>
                      <button onClick={() => hacer(() => guardarAprobador({ orden_id: o.id, rol: "", nombre: "", email: "" }).then(r => r.error || null))}
                        style={{ background: "none", border: `1px dashed ${colors.border}`, borderRadius: 7, padding: "4px 9px",
                          color: colors.inkSoft, fontSize: 11.5, cursor: "pointer", fontFamily: colors.font }}>
                        + Agregar quien firma
                      </button>
                      {/* LOS DE SIEMPRE, igual que en el acta. La fiscalización
                          y el cliente son los mismos todo el año: volver a
                          escribir sus correos en cada orden es donde se cuela
                          la letra cambiada que después rebota. */}
                      <button onClick={() => traerLosDeSiempre(o)}
                        style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font,
                          fontSize: 11.5, color: colors.brand, textDecoration: "underline" }}>
                        traer los de siempre
                      </button>
                      <span style={{ fontSize: 10.5, color: colors.muted }}>
                        De esta lista sale el envío <strong>y el cuadro de firmas del PDF</strong>, con el nombre y la
                        empresa de cada uno. Tildá <strong>aprueba</strong> a los que la firman: firmar y aprobar son lo
                        mismo, y la orden entra al presupuesto cuando aprueban todos ellos. Los demás solo la ven.
                        {" "}Pueden ser del proyecto o de afuera — el que firma en papel no tiene por qué estar cargado
                        en ningún lado.
                      </span>
                    </div>
                  )}

                  {/* LA CONSTANCIA DE LOS ENVÍOS. Cuándo salió cada correo, a
                      quién y quién lo mandó, con las insistencias. Es lo que se
                      muestra cuando el cliente dice "a mí nunca me llegó", y lo
                      que antes decía "queda registrado" sin que se pudiera ver
                      en ningún lado. */}
                  {(envios[o.id] || []).length > 0 && (
                    <div style={{ marginTop: 8, background: colors.bg, border: `1px solid ${colors.border}`,
                      borderRadius: colors.radiusSm, padding: "8px 11px" }}>
                      <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, marginBottom: 4 }}>
                        CONSTANCIA DE ENVÍOS · {(envios[o.id] || []).length}
                      </div>
                      {constanciaDeEnvios(envios[o.id], aprobadores[o.id]).map(c => (
                        <div key={c.id} style={{ fontSize: 11.5, color: colors.inkSoft, lineHeight: 1.5, display: "flex", gap: 8, flexWrap: "wrap" }}>
                          <span style={{ color: colors.muted, whiteSpace: "nowrap", minWidth: 110 }}>{fechaHora(c.cuando)}</span>
                          <span style={{ fontWeight: 700, color: c.motivo === "insistencia" ? colors.warning : colors.ink, minWidth: 78 }}>
                            {c.motivo === "insistencia" ? "Insistencia" : "Envío"}
                          </span>
                          <span style={{ flex: 1, minWidth: 160 }}>
                            {c.sinDestinatarios ? "a quien faltaba firmar (no quedó anotado a quién)" : `a ${c.aQuien.join(", ")}`}
                            {c.porQuien ? ` · lo mandó ${c.porQuien}` : ""}
                          </span>
                        </div>
                      ))}
                      {(aprobadores[o.id] || []).some(a2 => a2.envio_at) && (
                        <div style={{ fontSize: 10.5, color: colors.muted, marginTop: 5, lineHeight: 1.5 }}>
                          {(aprobadores[o.id] || []).filter(a2 => a2.envio_at).map(a2 => {
                            const rebote = ["bounced", "failed", "complained"].includes(String(a2.envio_estado || "").toLowerCase());
                            const dice = rebote ? "el correo rebotó"
                              : loAbrio(a2) ? `lo abrió el ${fechaHora(a2.visto_at)}`
                              : a2.visto_at ? "lo abrió el filtro de correo a los segundos, no una persona"
                              : "sin abrir";
                            return `${a2.nombre || a2.email}: ${dice}`;
                          }).join(" · ")}
                        </div>
                      )}
                    </div>
                  )}

                  {/* LA RESPUESTA DEL BOTÓN, AL LADO DEL BOTÓN. */}
                  {avisoGente?.ordenId === o.id && (
                    <div style={{ fontSize: 11.5, color: colors.warning, marginTop: 6, lineHeight: 1.5 }}>
                      {avisoGente.texto}
                    </div>
                  )}

                  {/* DE DÓNDE TRAERLOS CUANDO EL PROYECTO TODAVÍA NO TIENE.
                      No se traen solos: son correos que van a recibir un precio,
                      y meter a doce personas de otra obra sin mirar es la manera
                      de mandarle una orden de cambio a quien no le toca. */}
                  {traerDe?.ordenId === o.id && (
                    <div style={{ marginTop: 8, background: colors.bg, border: `1px solid ${colors.border}`,
                      borderRadius: colors.radiusSm, padding: "9px 11px" }}>
                      <div style={{ fontSize: 11.5, color: colors.ink, fontWeight: 700, marginBottom: 2 }}>
                        Este proyecto todavía no tiene su gente cargada
                      </div>
                      <div style={{ fontSize: 11, color: colors.muted, marginBottom: 7, lineHeight: 1.5 }}>
                        Estos ya firmaron o recibieron otras órdenes. Elegí a quién va ésta: los que vienen de la
                        orden anterior de esta obra ya están marcados.
                      </div>
                      {traerDe.gente.map(g => (
                        <label key={g.email} style={{ display: "flex", gap: 7, alignItems: "flex-start",
                          padding: "3px 0", fontSize: 12, color: colors.ink, cursor: "pointer" }}>
                          <input type="checkbox" checked={traerDe.elegidos.has(g.email)} style={{ marginTop: 3 }}
                            onChange={() => setTraerDe(t => {
                              const e = new Set(t.elegidos);
                              if (e.has(g.email)) e.delete(g.email); else e.add(g.email);
                              return { ...t, elegidos: e };
                            })} />
                          <span style={{ minWidth: 0 }}>
                            {g.nombre || g.email}
                            {g.empresa ? <span style={{ color: colors.muted }}> · {g.empresa}</span> : null}
                            <div style={{ fontSize: 10.5, color: colors.muted }}>
                              {g.email}{g.proyectos?.length ? ` · de ${g.proyectos.join(", ")}` : ""}
                            </div>
                          </span>
                        </label>
                      ))}
                      <div style={{ display: "flex", gap: 7, marginTop: 8, flexWrap: "wrap" }}>
                        <Button variant="primary" size="sm" disabled={ocupado || !traerDe.elegidos.size}
                          onClick={async () => {
                            const van = traerDe.gente.filter(g => traerDe.elegidos.has(g.email));
                            setTraerDe(null);
                            await hacer(async () => {
                              for (const g of van) {
                                const r = await guardarAprobador({
                                  orden_id: o.id, nombre: g.nombre || "", empresa: g.empresa || null,
                                  rol: g.rol || "", email: g.email,
                                  // Sin marcar: de acá salen los que reciben, y
                                  // quién FIRMA se tilda aparte. Una orden que
                                  // espera seis firmas que nadie pidió no entra
                                  // nunca al presupuesto.
                                  aprueba: false,
                                });
                                if (r.error) return r.error;
                              }
                              return null;
                            });
                            setAvisoGente({ ordenId: o.id, texto: `${van.length} ${van.length === 1 ? "persona agregada" : "personas agregadas"}. `
                              + "Tildá 'aprueba' a los que tienen que firmar." });
                          }}>
                          Traer {traerDe.elegidos.size || ""}
                        </Button>
                        <Button variant="secondary" size="sm" onClick={() => setTraerDe(null)}>Cancelar</Button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Qué pasó con ella en obra, que no es lo mismo que en qué paso
                    va el papel: una orden aprobada puede no ejecutarse nunca. */}
                {puedeEditar && (
                  <div style={{ display: "flex", gap: 5, alignItems: "center", marginBottom: 9, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.3 }}>EN OBRA</span>
                    {Object.entries(EJECUCION).map(([v, e]) => {
                      const activo = (o.ejecucion || "por_definir") === v;
                      const c = { success: colors.success, muted: colors.muted, warning: colors.warning }[e.color];
                      return (
                        <button key={v} onClick={() => hacer(() => guardarOrden(o.id, { ejecucion: v }))} disabled={ocupado}
                          style={{ border: `1px solid ${activo ? c : colors.border}`, background: activo ? c : "#fff",
                            color: activo ? "#fff" : colors.inkSoft, borderRadius: 12, padding: "2px 9px", fontSize: 10.5,
                            fontWeight: 600, cursor: "pointer", fontFamily: colors.font }}>{e.label}</button>
                      );
                    })}
                    {/* ANULAR SACA SUS RUBROS DEL CONTROL. Antes solo marcaba
                        la casilla y lo que esa orden había metido al aprobarse
                        seguía sumando al contrato vigente. */}
                    <button onClick={() => {
                      if (o.anulada) {
                        if (!window.confirm(o.estado === "aprobada"
                          ? `¿Quitarle la anulación a la ${codigoDe(o)}?\n\nVuelve a quedar en revisión: `
                            + "para que sus rubros entren otra vez al control hay que aprobarla de nuevo."
                          : `¿Quitarle la anulación a la ${codigoDe(o)}?`)) return;
                        return hacer(() => desanularOrden(o));
                      }
                      const motivo = window.prompt(
                        `¿Por qué se anula la ${codigoDe(o)}?\n\n`
                        + (o.estado === "aprobada"
                          ? "Sus rubros salen del control de presupuesto y el contrato vigente vuelve a lo que era.\n\n"
                          : "")
                        + "Queda escrito en el papel y en la orden que la reemplace.", "");
                      if (motivo === null) return;
                      return hacer(() => anularOrden(o, currentUser, motivo));
                    }} disabled={ocupado}
                      style={{ border: `1px solid ${o.anulada ? colors.danger : colors.border}`, background: o.anulada ? colors.danger : "#fff",
                        color: o.anulada ? "#fff" : colors.inkSoft, borderRadius: 12, padding: "2px 9px", fontSize: 10.5,
                        fontWeight: 600, cursor: "pointer", fontFamily: colors.font }}>Anulada</button>
                  </div>
                )}

                {/* MODIFICAR UNA ORDEN QUE YA SALIÓ. No es anularla —esa no
                    existió— ni mandar otra nueva por el mismo trabajo: es la
                    misma orden con otro alcance, y el código lo dice. La
                    OC-04 pasa a OC-04-A, después OC-04-B. No consume número:
                    la orden que sigue es la OC-05. */}
                {puedeEditar && o.estado !== "borrador" && !o.anulada && !o.reemplazada_at && (() => {
                  // Una sola modificación abierta por orden: la siguiente se
                  // hace sobre la última, no dos veces sobre la misma.
                  const hija = ordenes.find(x => Number(x.revision_de) === Number(o.id) && !x.anulada);
                  const aprobada = o.estado === "aprobada";
                  return (
                    <div style={{ marginBottom: 8, background: colors.bg, borderRadius: 8, padding: "8px 10px",
                      fontSize: 11.5, color: colors.inkSoft, lineHeight: 1.5 }}>
                      <strong style={{ color: colors.ink }}>
                        {aprobada ? "Esta orden está aprobada" : o.estado === "rechazada" ? "Esta orden se rechazó" : "Esta orden ya se envió"}:
                        su contenido no se edita.
                      </strong>{" "}
                      {hija ? (
                        <>Ya tiene su modificación, la <strong>{codigoDe(hija)}</strong>
                          {hija.estado === "borrador" ? ", en borrador: editala y mandala." : "."}</>
                      ) : (
                        <>
                          Para cambiarla se hace una modificación, que lleva el mismo número con una letra.
                          <div style={{ marginTop: 6 }}>
                            <Button variant="outline" size="sm" disabled={ocupado}
                              onClick={async () => {
                                const nueva = codigoDeLaRevision(o, ordenes);
                                if (!window.confirm(`¿Hacer la modificación ${nueva} de la ${codigoDe(o)}?\n\n`
                                  + "Nace en borrador con las mismas partidas, para editarlas. "
                                  + (aprobada
                                    ? `La ${codigoDe(o)} sigue siendo la que manda hasta que el cliente apruebe la ${nueva}.`
                                    : `Cuando mandes la ${nueva}, la ${codigoDe(o)} deja de valer: su enlace de aprobación se cierra y dice que fue reemplazada.`))) return;
                                setOcupado(true);
                                const r = await crearRevision(o, ordenes, currentUser);
                                setOcupado(false);
                                if (r.error) { setAviso(r.error); return; }
                                await cargar();
                                setAbierta(r.orden.id);
                                setAviso(`Quedó la ${codigoDe(r.orden)} en borrador con ${r.cuantas} `
                                  + `${r.cuantas === 1 ? "partida" : "partidas"} copiadas. Editala y mandala a aprobar.`);
                              }}>
                              Hacer la modificación · {codigoDeLaRevision(o, ordenes)}
                            </Button>
                            <span style={{ fontSize: 10.5, color: colors.muted, marginLeft: 8 }}>
                              {aprobada
                                ? "Cuando se apruebe, sus rubros reemplazan a los de esta en el control."
                                : "Al mandarla, esta deja de valer."}
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })()}

                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {/* El PDF, con líneas o sin ellas: es el formato de la orden,
                      y uno quiere verlo antes de terminar de llenarla —no
                      después. Escondiéndolo hasta que hubiera líneas, el
                      formato parecía no existir. */}
                  {(
                    <Button variant="outline" size="sm" disabled={bajando === o.id}
                      onClick={async () => {
                        setBajando(o.id); setAviso("");
                        try {
                          const doc = await pdfDeOrden({
                            // La anulada que esta reemplaza viaja con la orden:
                            // la carátula la menciona para que el cliente sepa
                            // cuál de los dos papeles vale.
                            orden: { ...o, reemplazada: ordenes.find(x => Number(x.id) === Number(o.reemplaza_a)) || null },
                            lineas: suyas, fotos: suyasFotos, enlaces, obra, proyecto, rubros,
                            codigo: codigoDe(o), subtotales: sub,
                            // A cuánto asciende el contrato va solo si alguien
                            // lo decidió para ESTA orden.
                            resumenContrato: o.mostrar_contrato ? resumen : null,
                            aprobadores: aprobadores[o.id] || [], iva: ivaDeLaObra,
                          });
                          // EL ARCHIVO SE LLAMA COMO LA ORDEN. Quien lo
                          // recibe lo guarda en la carpeta del proyecto, y
                          // "OC-03 - Edificio" no dice de qué era: el título
                          // es lo único que lo distingue de las otras ocho.
                          doc.save(`${nombreDelArchivo(o)}.pdf`);
                          // EL CUADRO DE FIRMAS SALE DE ESA LISTA. Sin nadie
                          // cargado el PDF no sale mal —quedan los tres
                          // renglones genéricos para llenar a mano— pero eso se
                          // descubre con el papel impreso delante del cliente.
                          if (!(aprobadores[o.id] || []).length) {
                            setAviso("El PDF salió con el cuadro de firmas en blanco: esta orden no tiene a nadie en "
                              + "CAPÍTULO IV. Cargalos ahí —'traer los de siempre' o 'Agregar quien firma'— y el cuadro "
                              + "sale con el nombre y la empresa de cada uno, listo para firmar.");
                          }
                        } catch (e) { setAviso("No se pudo armar el PDF: " + e.message); }
                        setBajando(null);
                      }}>
                      <Download size={12} /> {bajando === o.id ? "Armando…" : "PDF"}
                    </Button>
                  )}
                  {/* Tres caminos distintos y por eso tres botones. Algunos
                      clientes quieren el papel por su canal; otras órdenes
                      necesitan el visto antes de que el precio salga de la
                      oficina —una vez que el cliente lo vio, bajarlo es una
                      negociación y subirlo es imposible. */}
                  {puedeEditar && suyas.length > 0 && !o.visto_at && !esDirector && (
                    <Button variant="outline" size="sm" disabled={ocupado}
                      onClick={async () => {
                        // CON LA ORDEN ADJUNTA. Marcar una fecha no es pedir
                        // nada: el Director se enteraba si alguien se acordaba
                        // de escribirle. Ahora le llega el PDF y lo contesta
                        // desde el teléfono.
                        setOcupado(true); setAviso("");
                        let pdf = null;
                        try {
                          const doc = await pdfDeOrden({
                            // La anulada que esta reemplaza viaja con la orden:
                            // la carátula la menciona para que el cliente sepa
                            // cuál de los dos papeles vale.
                            orden: { ...o, reemplazada: ordenes.find(x => Number(x.id) === Number(o.reemplaza_a)) || null },
                            lineas: suyas, fotos: suyasFotos, enlaces, obra, proyecto, rubros,
                            codigo: codigoDe(o), subtotales: sub,
                            resumenContrato: o.mostrar_contrato ? resumen : null,
                            aprobadores: aprobadores[o.id] || [], iva: ivaDeLaObra,
                          });
                          pdf = { nombre: `${nombreDelArchivo(o)}.pdf`, contenido: doc.output("datauristring").split(",")[1] };
                        } catch { /* sin PDF el pedido sale igual */ }
                        const r = await pedirElVistoAlDirector({ ...o, lead_id: obra?.lead_id ?? null }, currentUser, pdf);
                        setOcupado(false);
                        await cargar();
                        setAviso(r?.error ? `No se pudo pedir el visto: ${r.error}`
                          : r?.aviso || `Le pediste el visto a ${r?.pedidoA || "el Director"}: le llegó la orden en PDF y la aprueba desde el correo.`);
                      }}>
                      {o.visto_pedido_at ? "Volver a pedir el visto" : "Pedir el visto al Director"}
                    </Button>
                  )}
                  {puedeEditar && suyas.length > 0 && !o.reemplazada_at && (
                    <Button variant={o.visto_at || esDirector ? "outline" : "secondary"} size="sm"
                      title={o.visto_at || esDirector ? "" : "Todavía no la aprobó el Director"}
                      onClick={() => {
                        if (!o.visto_at && !esDirector &&
                          !window.confirm("Esta orden todavía no la aprobó el Director.\n\nUna vez que el cliente ve el precio, bajarlo es una negociación y subirlo es imposible. ¿Mandarla igual?")) return;
                        // Se abre con los que tienen que firmar ya marcados.
                        // El resto del cuadro de revisión es la gente del
                        // proyecto: no todos tienen que recibir TODAS las
                        // órdenes, y mandarle quince correos a quien no le
                        // toca es como se consigue que dejen de abrirlos.
                        setMandando({ orden: o, cuerpo: "", sueltos: "", gente: genteDeLaOrden(o) });
                      }}>
                      <Mail size={12} /> Enviar al cliente
                    </Button>
                  )}
                  {/* REGISTRAR QUE EL CLIENTE YA LA APROBÓ, que no es lo mismo
                      que aprobarla uno. Si firmaron por el enlace del correo,
                      esto pasa solo. Esto es para cuando la aprobaron por fuera
                      —en una reunión, por WhatsApp, con una firma en el papel—
                      y hay que dejarlo escrito: por eso pregunta QUIÉN la
                      aprobó. Poner ahí el nombre del que aprieta el botón deja
                      en el documento que el contratante que la aceptó sos vos. */}
                  {/* DISCRETO, PORQUE ES LA EXCEPCIÓN. Puesto como botón
                      principal al lado de "Enviar al cliente", parecía el
                      camino normal: se lee "ya la aprobaron" en una orden que
                      todavía no salió y uno se pregunta quién la aprobó. El
                      camino normal es mandarla y que firmen por su enlace —eso
                      la aprueba solo—; esto es para cuando la aceptaron en una
                      reunión o por WhatsApp y hay que dejarlo escrito. */}
                  {puedeEditar && o.estado !== "aprobada" && suyas.length > 0 && !o.reemplazada_at && (
                    <button disabled={ocupado}
                      title="Solo si la aprobaron por fuera de FOREMAN. Si firman por el enlace del correo, la orden se aprueba sola."
                      style={{ background: "none", border: "none", padding: "0 4px", cursor: "pointer",
                        fontFamily: colors.font, fontSize: 11.5, color: colors.muted, textDecoration: "underline" }}
                      onClick={() => {
                        const quien = window.prompt(
                          `¿Quién aprobó la ${codigoDe(o)}?\n\nEl nombre de quien la aceptó del lado del cliente. `
                          + "Queda escrito en el documento y en el control de obra.",
                          o.contratante_nombre || "");
                        if (quien === null) return;
                        if (!String(quien).trim()) { setAviso("Sin el nombre de quien la aprobó no se puede registrar: el documento tiene que decir quién aceptó."); return; }
                        hacer(() => aprobarOrden(o, suyas, currentUser, { aprobada_por: String(quien).trim() }));
                      }}>
                      ya la aprobaron por fuera
                    </button>
                  )}
                  {puedeEditar && o.estado === "aprobada" && (
                    <Button variant="secondary" size="sm" disabled={ocupado}
                      onClick={() => { if (window.confirm("¿Deshacer la aprobación? Sus líneas salen del control de obra y la orden vuelve a revisión.")) hacer(() => desaprobarOrden(o)); }}>
                      <RotateCcw size={12} /> Deshacer aprobación
                    </Button>
                  )}
                  {puedeEditar && o.estado !== "aprobada" && o.estado !== "rechazada" && (
                    <Button variant="secondary" size="sm" disabled={ocupado}
                      onClick={() => hacer(() => guardarOrden(o.id, { estado: "rechazada" }))}>
                      <X size={12} /> No se hace
                    </Button>
                  )}
                  {/* Borrar, aunque esté aprobada: una orden cargada con un
                      error hay que poder sacarla, y antes había que acordarse
                      de deshacer la aprobación primero. Se lleva sus rubros
                      del control, que es lo que corresponde: sin el papel que
                      los justifica, esa plata no puede quedar en el total. */}
                  {puedeEditar && (
                    <button onClick={() => {
                      const aviso = o.estado === "aprobada"
                        ? `¿Borrar la ${codigoDe(o)}?\n\nEstá aprobada: sus rubros salen del control de obra y el presupuesto vuelve a lo de antes. Se van también sus líneas y sus soportes.`
                        : `¿Borrar la ${codigoDe(o)}? Se van también sus líneas y sus soportes.`;
                      if (window.confirm(aviso)) hacer(() => borrarOrden(o.id));
                    }}
                      disabled={ocupado} style={{ marginLeft: "auto", background: "none", border: "none", color: colors.danger, fontSize: 11.5, cursor: "pointer", fontFamily: colors.font }}>
                      Borrar
                    </button>
                  )}
                </div>

                {/* Una orden que baja el contrato es una buena noticia, y el
                    cliente la lee como tal cuando ve la diferencia sola.
                    Puesto el acumulado al lado, la conversación deja de ser
                    sobre este cambio y pasa a ser sobre cuánto lleva gastado
                    —otra discusión, y casi nunca la que uno quería tener. */}
                {puedeEditar && (
                  <label style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 11.5,
                    color: colors.inkSoft, cursor: "pointer", margin: "8px 0" }}>
                    <input type="checkbox" checked={!!o.mostrar_contrato}
                      onChange={e => hacer(() => guardarOrden(o.id, { mostrar_contrato: e.target.checked }))} />
                    Mostrarle al cliente a cuánto asciende el contrato con esta orden
                  </label>
                )}

                {o.estado === "aprobada" && (
                  <div style={{ fontSize: 11, color: colors.success, marginTop: 7 }}>
                    Aprobada{o.contratante_nombre ? ` por ${o.contratante_nombre}` : ""}{o.aprobada_at ? ` el ${new Date(o.aprobada_at).toLocaleDateString("es-EC")}` : ""}.
                    Sus líneas ya están en el control como adicionales.
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {/* Mandarla: a la gente del proyecto que ya está cargada, o a quien se
          escriba. El documento lo arma el servidor con lo que dice la base.
          El fondo no cierra: acá se eligen destinatarios y se escribe el
          cuerpo del correo, y se sale por Cancelar. */}
      {mandando && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(17,24,39,0.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 60, padding: 16 }}>
          <div onClick={e => e.stopPropagation()}
            style={{ background: "#fff", borderRadius: colors.radiusMd, padding: 18, width: "min(460px, 100%)", maxHeight: "85vh", overflowY: "auto" }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: colors.ink, marginBottom: 3 }}>
              Enviar la {codigoDe(mandando.orden)}
            </div>
            <div style={{ fontSize: 11.5, color: colors.muted, marginBottom: 10, lineHeight: 1.5 }}>
              Va el documento completo: las líneas, la diferencia y el nuevo valor del contrato.
              A cada uno, una de dos: <strong>aprueba</strong> —recibe su propio enlace, firma, y la orden entra sola
              al presupuesto cuando aprueban todos— o <strong>solo la ve</strong>, que recibe el documento y nada más.
            </div>

            {/* UNA LISTA Y UNA DECISIÓN POR PERSONA.
                Eran cuatro listas y dos casillas —"se le manda" y "aprueba"—
                para algo que tiene dos estados: el que firma es el que aprueba,
                y el resto solo la ve. No hay un tercero. */}
            <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, marginBottom: 4 }}>
              A QUIÉN SE LA MANDO
            </div>
            {(mandando.gente || []).map((g, i) => {
              const cambiar = campos => setMandando(m => ({ ...m, gente: m.gente.map((x, k) => (k === i ? { ...x, ...campos } : x)) }));
              const nuevoEnLaLista = !g.id && !invitados.some(v => v.email === g.email);
              return (
                <div key={g.email || i} style={{ display: "flex", gap: 7, alignItems: "center", padding: "4px 0",
                  borderTop: i ? `1px solid ${colors.neutralSoft}` : "none", flexWrap: "wrap" }}>
                  <div style={{ flex: 1, minWidth: 170 }}>
                    {nuevoEnLaLista ? (
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
                        <input value={g.nombre} placeholder="Nombre" onChange={e => cambiar({ nombre: e.target.value })}
                          style={{ ...inputStyle, padding: "5px 7px", fontSize: 12 }} />
                        <input value={g.empresa} placeholder="Empresa o cargo" onChange={e => cambiar({ empresa: e.target.value })}
                          style={{ ...inputStyle, padding: "5px 7px", fontSize: 12 }} />
                        <input value={g.email} placeholder="correo@empresa.com" type="email"
                          onChange={e => cambiar({ email: e.target.value.trim().toLowerCase() })}
                          style={{ ...inputStyle, padding: "5px 7px", fontSize: 12, gridColumn: "1 / -1" }} />
                      </div>
                    ) : (
                      <>
                        <div style={{ fontSize: 12.5, color: g.modo === "no" ? colors.muted : colors.ink }}>
                          {g.nombre || g.email}{g.empresa ? <span style={{ color: colors.muted }}> · {g.empresa}</span> : null}
                        </div>
                        {/* EL CORREO ENTERO Y NO CORTADO: es lo único que hay
                            para darse cuenta de que está mal escrito, y un
                            correo de aprobación que rebota se parece a un
                            cliente que no contestó. */}
                        <div style={{ fontSize: 10.5, color: colors.muted, wordBreak: "break-all" }}>
                          {g.email}
                          {g.ya ? ` · ya se le mandó${g.firmo ? " y aprobó" : g.objeto ? " y objetó" : ""}` : ""}
                        </div>
                      </>
                    )}
                  </div>
                  {g.ya ? (
                    <span style={{ fontSize: 10.5, color: colors.muted }}>no se le vuelve a mandar</span>
                  ) : (
                    <div style={{ display: "flex", gap: 3 }}>
                      {[["aprueba", "aprueba"], ["ve", "solo la ve"], ["no", "no le llega"]].map(([val, texto]) => (
                        <button key={val} onClick={() => cambiar({ modo: val })}
                          style={{ border: `1px solid ${g.modo === val ? colors.brand : colors.border}`,
                            background: g.modo === val ? colors.brand : "#fff",
                            color: g.modo === val ? "#fff" : colors.muted,
                            borderRadius: 20, padding: "3px 9px", fontSize: 10.5, cursor: "pointer",
                            fontFamily: colors.font, fontWeight: g.modo === val ? 700 : 400, whiteSpace: "nowrap" }}>
                          {texto}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            <button onClick={() => setMandando(m => ({ ...m,
              gente: [...(m.gente || []), { id: null, nombre: "", empresa: "", rol: "", email: "", modo: "aprueba" }] }))}
              style={{ background: "none", border: `1px dashed ${colors.border}`, borderRadius: 7, padding: "5px 10px",
                color: colors.inkSoft, fontSize: 11.5, cursor: "pointer", fontFamily: colors.font, margin: "7px 0 8px" }}>
              + Agregar a alguien que no está en la lista
            </button>

            <label style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4 }}>OTROS CORREOS, SOLO PARA QUE LA VEAN</label>
            <input placeholder="cliente@empresa.com, gerente@…"
              onChange={e => setMandando(m => ({ ...m, sueltos: e.target.value }))}
              style={{ ...inputStyle, marginTop: 4, marginBottom: 8 }} />

            {/* QUÉ VA A PASAR AL APRETAR ENVIAR.
                Este cuadro tiene cuatro listas que se parecen —la gente del
                proyecto, los que ya están en el cuadro de revisión, los que se
                escriben a mano y los "otros correos"— y cada una significa algo
                distinto. Sin esto había que apretar para averiguar qué se había
                armado, y para entonces el correo ya salió. */}
            {(() => {
              const { firman, copias } = armarEnvio(mandando);
              if (!firman.length && !copias.length) return null;
              return (
                <div style={{ margin: "4px 0 10px", padding: "8px 10px", borderRadius: 7,
                  background: firman.length ? colors.brandSoft : colors.warningSoft,
                  border: `1px solid ${firman.length ? colors.border : colors.warningBorder}` }}>
                  <div style={{ fontSize: 11.5, color: colors.ink, lineHeight: 1.55 }}>
                    {firman.length > 0 ? (
                      <>
                        <strong>Firman {firman.length}:</strong> {firman.map(a => a.nombre || a.email).join(", ")}.
                        {" "}Cada uno recibe su propio enlace y la orden entra al presupuesto cuando aprueban todos.
                      </>
                    ) : (
                      <strong>Nadie la firma: va solo como información y no se va a poder aprobar.</strong>
                    )}
                  </div>
                  {copias.length > 0 && (
                    <div style={{ fontSize: 11.5, color: colors.muted, marginTop: 3, lineHeight: 1.5 }}>
                      Copia para {copias.length}: {copias.join(", ")} — la reciben sin botón de aprobar.
                    </div>
                  )}
                </div>
              );
            })()}

            <label style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4 }}>NOTA (OPCIONAL)</label>
            <textarea rows={2} value={mandando.cuerpo} onChange={e => setMandando(m => ({ ...m, cuerpo: e.target.value }))}
              placeholder="Lo que quieras decirles antes del cuadro" style={{ ...inputStyle, marginTop: 4, resize: "vertical" }} />

            <div style={{ display: "flex", gap: 6, marginTop: 12 }}>
              <Button variant="primary" size="sm" disabled={ocupado}
                onClick={async () => {
                  const { firman: quienesFirman, copias: soloCopia } = armarEnvio(mandando);
                  if (!quienesFirman.length && !soloCopia.length) { setAviso("Elegí a quién mandársela."); return; }
                  // UNA ORDEN SIN NADIE QUE LA FIRME NO SE APRUEBA NUNCA: sale
                  // de puro informativa y se queda esperando para siempre, sin
                  // que nada lo diga. Si es a propósito, se dice que sí.
                  if (!quienesFirman.length && !window.confirm(
                    "Nadie está marcado para firmarla.\n\nVa a salir solo como información: nadie va a recibir el enlace "
                    + "para aprobarla, y la orden no va a entrar nunca al presupuesto.\n\n¿Mandarla igual?")) return;
                  setOcupado(true);
                  const r = await enviarOrden(mandando.orden, soloCopia, mandando.cuerpo, currentUser, quienesFirman);
                  setOcupado(false);
                  if (r.error) { setAviso(r.error); return; }
                  setMandando(null); setAviso(""); await cargar(); onCambio?.();
                }}>
                <Mail size={12} /> Enviar
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setMandando(null)}>Cancelar</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
