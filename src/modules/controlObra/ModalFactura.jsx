import { useState, useRef, useEffect, useMemo } from "react";
import { Upload, Trash2, Plus, Sparkles, Banknote, PanelRight } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { subirArchivo, enlaceArchivo, abrirArchivo, tipoDelPapel } from "../../lib/archivos";
import { colors } from "../../theme/colors";
import Modal from "../../components/ui/Modal";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import { fmt, TIPOS_GASTO, recibeGasto } from "./calculos";
import DestinoEnElPresupuesto from "../../components/DestinoEnElPresupuesto";
import Presupuesto from "./PanelPresupuesto";
import { plata } from "../compras/presupuestoDelDestino.js";
import { opcionesDeDestino } from "../compras/destinoDelRenglon.js";
import { CLASES_DOC, esNotaDeCredito } from "./pagos";
import { buscarDuplicados, hashArchivo } from "./duplicados";
import { comprimirImagen, noEntraElArchivo } from "../../lib/imagenes";
import AlertaDuplicado from "./AlertaDuplicado";
import CampoProveedor from "../../components/CampoProveedor";
import { pedidosParaEnganchar, engancharYPonerAlDia, papelesDeLaFactura, facturaSobreElPagoACuenta, olvidarLaRevisionDelPapel } from "../compras/compras";
// De qué pedido es la factura: se reconoce al cargarla, con la regla de la alerta.
import PedidoDelDocumento from "./PedidoDelDocumento";
import { pedidoDelDocumento, queHacerConElPedido } from "./contadoDosVeces.js";
import { LECTURA, textoDeNova } from "../../lib/modelos";
import { FORMAS_PAGO, registrarPago, valesDisponibles } from "./pagos";
import { guardarRenglones, leerRenglones } from "./renglones";
import { desdeLecturaDeFactura } from "./itemsComprados";
// La factura también se comprueba con su propia aritmética: suma de renglones
// = base imponible, y si no cierra, se vuelve a leer diciendo cuánto falta.
import { leerHastaQueCuadre } from "../lectura/insistir.js";
import HiloDeLaCompra from "../compras/HiloDeLaCompra";
import Traza from "../../components/Traza";
import HojasDelPdf from "../../components/HojasDelPdf";
import BotonExpediente from "../../components/BotonExpediente";
import { queCambio, enUnaLinea, asignacionEnTexto, CAMPOS_DEL_MONTO } from "../../lib/queCambio";
import { anotarCambio } from "../../lib/cambiosDeTR";
import AnexosDelGasto from "../../components/AnexosDelGasto";
import { loQueCambiaConLaFactura } from "../compras/facturaManda.js";
import { diferenciasConElGasto, loDelGasto } from "./papelDeCaja.js";
import { comoQuedo, DICHO } from "../lectura/aritmetica.js";
import { totalesDeLectura, renglonesDeLectura, revisionDeFactura, cuadraConIva } from "./cuadrarFactura.js";
// Lo repartido no puede sumar más que la factura: la regla vive ahí.
import { sobraDelReparto, avisoDeSobra, quedaParaLosRubros, prorratearEntreRubros, repartoDeRenglones, sinTitulos, filasDeAsignacion } from "./repartoDeFactura.js";
import { ordenesParaGastar, ivaDelControl, sinOrdenesEnteras, opcionesPorAprobar, laPartida } from "./gastosPorAprobar.js";
import FechaEnLetras from "../../components/FechaEnLetras";
import { diaDeEcuador, FECHA_DEL_PAPEL } from "./fechaDudosa.js";

const hoy = () => new Date().toISOString().split("T")[0];
const n = v => Number(v) || 0;
const c2 = v => Math.round(n(v) * 100) / 100;

const TIPO_PAPEL = { respaldo: "DOCUMENTO", cotizacion: "PROFORMA", pago: "COMPROBANTE DE PAGO" };

// `paraLaOrden`: la orden con pago a cuenta de la que se sube la factura, ya
// elegida (desde «Revisar la TR» → «Subir un papel» → «Es la factura», Hernán,
// 26/12/2026). Su pago a cuenta pasa a ser esta factura, como en «Llegó la factura».
export default function ModalFactura({ obra, rubros, actividades = [], planilla, factura, asignacionesFactura = [], control = {}, currentUser, onCerrar, onGuardado, paraLaOrden = null }) {
  const editando = !!factura;
  // Los pedidos de compra que todavía no tienen factura. Son los que están
  // pesando como "comprometido" en el control: engancharle uno a esta factura
  // es lo que hace que ese número baje. Sin esto la misma plata pesaba dos
  // veces —invertido por la factura, comprometido por el pedido— y el
  // comprometido no llegaba a cero nunca.
  const [pedidos, setPedidos] = useState([]);
  // Sus cotizaciones: ahí están el monto y el proveedor con los que se
  // reconoce de qué pedido es la factura.
  const [adjuntosDePedidos, setAdjuntosDePedidos] = useState([]);
  // LAS ÓRDENES CON UN PAGO A CUENTA (Hernán, 15/12/2026: «¿se puede
  // regularizar una orden de compra desde el control?»). Ya tienen un
  // documento acá —el anticipo, la proforma, un pago sin papel— y esperan su
  // factura. Si esta es la de una de ellas, ese documento pasa a ser esta
  // factura, y la orden se cierra.
  const [aCuenta, setACuenta] = useState([]);
  // Lo que contestó quien carga: nada todavía (undefined), «es un documento
  // suelto» (""), o un pedido. Mientras no conteste, decide la regla.
  const [pedidoElegido, setPedidoElegido] = useState(paraLaOrden ?? undefined);
  // Hasta que llegan las órdenes no se sabe cuál tiene el pago a cuenta.
  const [conLasOrdenes, setConLasOrdenes] = useState(false);
  const [form, setForm] = useState(factura ? { ...factura } : {
    fecha: hoy(), tipo_documento: "FACTURA", clase: "factura", numero_factura: "", ruc: "", razon_social: "",
    detalle: "", justificacion: "", numero_cheque: "", tipo: "material",
    subtotal_0: 0, subtotal_5: 0, subtotal_15: 0, iva: 0, total: 0,
  });
  // Una factura se reparte entre varias actividades, que pueden estar en
  // capítulos distintos. El rubro directo queda como salida para cuando sí se
  // sabe el rubro exacto y se quiere el monto sin prorratear.
  // EL PRESUPUESTO AL COSTADO, DONDE SE ELIGE (Hernán, 12/12/2026: «siempre
  // que se debe escoger algo del presupuesto que aparezca de esa manera, es
  // mejor que un drop-down»). Eran dos listas —capítulo, después rubro—, otra
  // para la agrupación entera y un buscador escondido para el rubro exacto.
  // Ahora se abre el presupuesto entero, con su buscador y la plata que le
  // queda a cada rubro, y se toca: un rubro, un capítulo entero o una
  // agrupación. Lo mismo para el rubro de cada renglón que leyó NOVA.
  // { tipo: "renglon", k } | { tipo: "reparto" }
  const [eligiendoEn, setEligiendoEn] = useState(null);
  const [buscaRubro, setBuscaRubro] = useState("");
  // La revisión en el SRI: qué contestó y si está corriendo.
  const [sri, setSri] = useState(factura?.sri_hallazgos
    ? { estado: factura.sri_estado, hallazgos: factura.sri_hallazgos, revisado_at: factura.sri_revisado_at }
    : null);
  const [revisandoSri, setRevisandoSri] = useState(false);
  // Lo que ya se pagó de esta factura, en el momento de cargarla: es cuando se
  // sabe, porque quien la carga tiene el comprobante en la mano.
  const [pagado, setPagado] = useState({ monto: "", forma: "transferencia", archivo: null });
  // LOS VALES DE ESTE PROVEEDOR, ACÁ MISMO.
  //
  // Una factura de $1.000 se paga $900 por transferencia y $100 con una nota
  // de crédito que el proveedor nos debía. Eso pasa al cargar la factura, con
  // el papel delante: mandarlo a otra pantalla es que no se registre, y el
  // vale se queda "a favor" para siempre mientras la factura figura impaga.
  const [vales, setVales] = useState([]);
  const [conVale, setConVale] = useState({ monto: "", nota_credito_id: "" });
  // Los renglones de la factura, leídos por NOVA. Cada uno puede ir a un rubro
  // distinto: una factura de ferretería sirve a tres capítulos.
  const [items, setItems] = useState([]);
  // Cómo quedó la lectura: en cuántas vueltas cerró y contra qué. La revisión
  // misma se calcula al pintar, porque cambia si alguien corrige un renglón a
  // mano o cuando el SRI contesta con el XML.
  const [lectura, setLectura] = useState(null);
  const [paso, setPaso] = useState("");
  // EL TÍTULO NO LLEVA EL PESO, SOLO SUS RUBROS (Hernán, 15/11/2026). Una
  // factura vieja cargada a una agrupación entera se abre ya repartida entre
  // sus rubros: lo que se ve es lo que se va a guardar.
  const [repartos, setRepartos] = useState(() => sinTitulos(
    asignacionesFactura.map(a => a.obra_actividad_id != null
      ? { tipo: "actividad", id: a.obra_actividad_id, monto: a.monto }
      : a.obra_rubro_id == null && a.capitulo
        ? { tipo: "capitulo", id: a.capitulo, monto: a.monto }
        : a.obra_rubro_id == null && a.orden_cambio_linea_id != null
          ? { tipo: "linea", id: Number(a.orden_cambio_linea_id), monto: a.monto }
          : { tipo: "rubro", id: a.obra_rubro_id, monto: a.monto }),
    rubros));
  const [nuevaActividad, setNuevaActividad] = useState("");
  const [archivo, setArchivo] = useState(null);
  // Los papeles que esta factura tiene en Compras, si entró desde un pedido.
  const [papelesCompra, setPapelesCompra] = useState([]);
  // El gasto de caja chica del que salió, para traer el papel si acá no llegó.
  const [gastoDeCaja, setGastoDeCaja] = useState(null);
  const [leyendo, setLeyendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [dups, setDups] = useState({ exactos: [], posibles: [] });
  const [justificacion, setJustificacion] = useState("");
  const [revisandoDups, setRevisandoDups] = useState(false);
  const [archivoHash, setArchivoHash] = useState(null);
  const fileRef = useRef(null);

  // La detección corre sobre los datos ya cargados, no sobre el criterio de NOVA.
  useEffect(() => {
    let vivo = true;
    pedidosParaEnganchar(obra?.id, obra?.lead_id)
      .then(r => { if (vivo) { setPedidos(r.pedidos); setAdjuntosDePedidos(r.adjuntos); setACuenta(r.aCuenta || []); setConLasOrdenes(true); } })
      .catch(() => { if (vivo) setConLasOrdenes(true); });
    return () => { vivo = false; };
  }, [obra?.id, obra?.lead_id]);

  // LOS PAPELES QUE YA ESTÁN EN COMPRAS. Una factura que entró desde un
  // pedido tiene su PDF adjunto allá, y acá figuraba "sin archivo": el mismo
  // documento, en el mismo depósito, a una pantalla de distancia.
  useEffect(() => {
    let vivo = true;
    papelesDeLaFactura(factura?.id).then(ps => { if (vivo) setPapelesCompra(ps); }).catch(() => {});
    return () => { vivo = false; };
  }, [factura?.id]);

  useEffect(() => {
    let vivo = true;
    if (!factura?.caja_gasto_id) return undefined;
    supabase.from("cajas_gastos").select("id,caja_id,archivo_url,archivo_nombre,proveedor,ruc,numero_factura")
      .eq("id", factura.caja_gasto_id).maybeSingle()
      .then(({ data }) => { if (vivo) setGastoDeCaja(data || null); }, () => {});
    return () => { vivo = false; };
  }, [factura?.caja_gasto_id]);
  const delGasto = diferenciasConElGasto(form, gastoDeCaja);

  // EL PAPEL A LA VISTA AL REABRIR (Hernán, 28/11/2026: «al abrir y corregir o
  // al reabrir una asignación salen solo los datos; es importante volver a ver
  // la factura para que NOVA lea nuevamente sus ítems y poder asignar mejor»).
  // Asignar mirando solo un proveedor y un monto es adivinar: el papel dice
  // qué se compró.
  const [papel, setPapel] = useState(null);       // { url, tipo }
  const [verPapel, setVerPapel] = useState(true);
  const rutaDelPapel = editando ? form.archivo_url || "" : "";
  const nombreDelPapel = form.archivo_nombre || "";
  useEffect(() => {
    if (!rutaDelPapel) { setPapel(null); return undefined; }
    let vivo = true;
    enlaceArchivo(rutaDelPapel, 3600)
      .then(url => { if (vivo) setPapel(url ? { url, tipo: tipoDelPapel(nombreDelPapel, rutaDelPapel) } : null); }, () => {});
    return () => { vivo = false; };
  }, [rutaDelPapel, nombreDelPapel]);

  // Y NOVA LEE SUS ÍTEMS SOLA cuando al documento le falta asignar: es para
  // eso que se lo abre. Una sola vez, y nunca pisa lo ya escrito (leerArchivo
  // con `esNuevo` en falso). Al que ya está todo asignado no se lo relee solo:
  // el botón queda ahí.
  const leerRef = useRef(null);
  const yaSeLeyo = useRef(false);
  const faltabaAsignar = editando && factura?.clase !== "anticipo"
    && Math.abs(Number(factura?.total) || 0) - Math.abs(asignacionesFactura.reduce((t, a) => t + (Number(a.monto) || 0), 0)) > 0.01;
  useEffect(() => {
    if (yaSeLeyo.current || !faltabaAsignar || !rutaDelPapel) return;
    yaSeLeyo.current = true;
    leerRef.current?.();
  }, [faltabaAsignar, rutaDelPapel]);

  async function revisarDuplicados(extra = {}) {
    const datos = { ...form, ...extra };
    if (!datos.numero_factura && !datos.razon_social && !archivoHash) { setDups({ exactos: [], posibles: [] }); return; }
    setRevisandoDups(true);
    const r = await buscarDuplicados({
      obraId: obra.id, ruc: datos.ruc, numeroFactura: datos.numero_factura,
      razonSocial: datos.razon_social, monto: datos.total, fecha: datos.fecha,
      archivoHash, excluirId: factura?.id || null,
    });
    setDups(r);
    setRevisandoDups(false);
  }

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));

  // Recalcula total desde los subtotales + IVA
  function recalcTotal(next) {
    const f = { ...form, ...next };
    const total = n(f.subtotal_0) + n(f.subtotal_5) + n(f.subtotal_15) + n(f.iva);
    setForm({ ...f, total: Math.round(total * 100) / 100 });
  }

  async function leerConNova(e) {
    const file = e.target.files[0];
    if (!file) return;
    await leerArchivo(file, true);
    // Vaciar el input: sin esto, volver a elegir el MISMO archivo no dispara
    // el evento y parece que el botón dejó de andar.
    e.target.value = "";
  }

  /**
   * LA FACTURA QUE YA ESTÁ CARGADA SE PUEDE LEER SIN VOLVER A SUBIRLA.
   *
   * Alguien la subió hace una semana: el papel está en el depósito y nadie
   * tiene por qué tenerlo otra vez en su computadora. Obligar a volver a
   * subirlo para que NOVA le saque los renglones es pedirle a la persona
   * equivocada un archivo que el sistema ya tiene — y en la mayoría de los
   * casos, el que asigna no es el que cargó.
   */
  leerRef.current = leerLaQueYaEstá;
  async function leerLaQueYaEstá() {
    if (!form.archivo_url) return;
    setLeyendo(true); setError("");
    try {
      const url = await enlaceArchivo(form.archivo_url, 600);
      if (!url) { setError("No se pudo abrir el archivo guardado de esta factura."); setLeyendo(false); return; }
      const r = await fetch(url);
      if (!r.ok) { setError("No se pudo bajar el archivo guardado de esta factura."); setLeyendo(false); return; }
      const blob = await r.blob();
      const nombre = form.archivo_nombre || "factura";
      await leerArchivo(new File([blob], nombre, { type: blob.type }), false);
    } catch (err) {
      setError("No se pudo leer el archivo guardado: " + err.message);
      setLeyendo(false);
    }
  }

  /**
   * @param esNuevo  si el archivo viene de la máquina —y entonces reemplaza al
   *   adjunto y se le calcula el hash para detectar duplicados— o si es el que
   *   ya estaba guardado, que no hay que volver a subir ni volver a revisar.
   */
  async function leerArchivo(entrada, esNuevo) {
    let file = entrada;
    setLeyendo(true); setError("");
    if (esNuevo) {
      const h = await hashArchivo(file); setArchivoHash(h);
      file = await comprimirImagen(file);
      setArchivo(file);
    }
    try {
      const b64 = await new Promise(res => {
        const r = new FileReader();
        r.onload = () => res(r.result.split(",")[1]);
        r.readAsDataURL(file);
      });
      const esPdf = file.type === "application/pdf";
      // El catch de abajo dice "NOVA no pudo leerla", que acá sería mentira:
      // el archivo no llegó a salir. Cuando sabemos qué pasó, se dice.
      const pesa = noEntraElArchivo(b64, file);
      if (pesa) { setError(pesa); setLeyendo(false); return; }
      // LA DESCRIPCIÓN ENTERA, no sesenta letras: tres rubros de "Punto de red
      // Categoría 6…" se distinguen recién al final, y cortados son el mismo.
      const listaRubros = rubros.slice(0, 220).map(r => `${r.id}:${r.descripcion}`).join(" | ");

      // UNA LECTURA DE LA FACTURA. El lazo de abajo la vuelve a pedir, con el
      // reclamo en la mano, si los renglones no suman la base impresa: "lo
      // leído suma $230 y el papel dice $250, faltan $20" es lo que el modelo
      // no sabía en la primera pasada. Tres vueltas; después se queda con la
      // mejor y lo dice en pantalla.
      async function unaLectura(reclamar) {
        const res = await fetch("/api/nova", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: LECTURA, max_tokens: 4000,
            system: `Eres NOVA. Lees comprobantes de gasto de una constructora de Ecuador —facturas, notas de venta, notas de crédito, recibos (también escritos a mano) y pasajes aéreos— y devuelves SOLO JSON, sin markdown:
  {"clase":"factura|nota_venta|nota_credito|recibo|pasaje","fecha":"YYYY-MM-DD","ruc":"","razon_social":"","numero_factura":"","clave_acceso":"","numero_cheque":"","detalle":"","subtotal_0":0,"subtotal_5":0,"subtotal_15":0,"iva":0,"total":0,"tipo":"material|mano_obra|maquinaria|contrato|honorarios|otro","rubro_id":null,
   "items":[{"descripcion":"","cantidad":0,"unidad":"","unitario":0,"monto":0,"iva":15,"rubro_id":null}]}

  subtotal_0/5/15 son las bases imponibles por tasa de IVA. Si no distingues la tasa, pon todo en subtotal_15.

  "fecha" es la de emisión. ${FECHA_DEL_PAPEL}

  "clase" es qué documento es: factura (dice FACTURA, con RUC y clave de
  acceso), nota_venta (dice NOTA DE VENTA: RIMPE o régimen simplificado),
  nota_credito (dice NOTA DE CRÉDITO: una devolución), recibo (un recibo simple,
  muchas veces escrito a mano) o pasaje (un boleto aéreo). Los montos van
  siempre como están impresos, positivos.

  "clave_acceso" son los 49 dígitos seguidos que aparecen como NÚMERO DE
  AUTORIZACIÓN o CLAVE DE ACCESO, normalmente debajo del código de barras.
  Cópialos tal cual, sin espacios ni guiones. Con eso se le pregunta al SRI si la
  factura está autorizada de verdad, así que un dígito mal copiado hace fallar la
  consulta: si no se leen con certeza, devuelve "". Un recibo de venta o una nota
  de venta no tienen clave: ahí va "".

  "items" ES LO MÁS IMPORTANTE: UNA LÍNEA POR CADA RENGLÓN DE LA FACTURA.

  Una factura de ferretería trae cemento, varilla y alambre, y cada cosa va a un
  capítulo distinto de la obra. Repartir el total a ojo entre capítulos es
  inventar; la factura ya dice qué trae y cuánto cuesta cada cosa. Copiá eso.

    "descripcion" el renglón como está impreso, corto.
    "cantidad" y "unidad" si están; si no, 0 y "".
    "unitario" el precio unitario impreso, sin IVA; 0 si el papel no lo trae.
    "monto" lo que suma ESE renglón, sin IVA —la base, igual que los subtotales—.
    "iva" la tarifa de ESE renglón: 0, 5 o 15. Una factura puede mezclar
    tarifas; si no se distingue cuál lleva el renglón, null.
    "rubro_id" el rubro de la lista al que corresponde ESE renglón, o null si no
    estás seguro. Null es una respuesta válida y es mejor que adivinar: quien
    carga la factura lo elige en dos segundos, y un rubro equivocado se
    descubre tres meses después.

  La suma de los "monto" tiene que dar los subtotales. Si la factura trae
  descuentos o un renglón de transporte, ponelos como un ítem más, con su signo.

  Si no podés leer los renglones —una foto borrosa, un recibo escrito a mano—
  mandá "items" vacío. Un ítem inventado es peor que ninguno.

  "rubro_id" de arriba, el de la factura entera, es el más probable de todos: se
  usa cuando no hay renglones.

  Rubros: ${listaRubros}`,
            messages: [{
              role: "user",
              content: [
                esPdf
                  ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: b64 } }
                  : { type: "image", source: { type: "base64", media_type: file.type || "image/jpeg", data: b64 } },
                { type: "text", text: `Extrae los datos de esta factura. Solo JSON.${reclamar ? `\n\n${reclamar}` : ""}` },
              ],
            }],
          }),
        });
        // Si el servidor se cortó, lo que vuelve es una página de error en HTML:
        // leerla como JSON da «Unexpected token 'A'...», que no le dice nada a
        // nadie y parece que se rompió el programa entero.
        const data = await res.json().catch(() => null);
        if (!data) {
          throw new Error(`El servidor se cortó leyendo la factura (${res.status}). Si el archivo es muy grande, mandá una foto en vez del PDF entero.`);
        }
        const txt = (textoDeNova(data) || "{}").replace(/```json|```/g, "").trim();
        const p = JSON.parse(txt);
        return { items: renglonesDeLectura(p), totales: totalesDeLectura(p), descuento: 0, p };
      }

      const leido = await leerHastaQueCuadre({ leer: unaLectura, vueltas: 3, onPaso: setPaso });
      setPaso("");
      const p = leido.p || {};
      setLectura({ quedo: leido.quedo, vuelta: leido.vuelta, vueltas: leido.vueltas, historia: leido.historia });
      // Al editar, lo que ya está escrito manda: alguien pudo haberlo
      // corregido a mano y volver a pisarlo con la lectura sería deshacer su
      // corrección. Lo que se vino a buscar son los renglones.
      const conservar = (viejo, nuevo) => (editando && String(viejo || "").trim() ? viejo : (nuevo || viejo));
      setForm(f => ({
        ...f,
        fecha: conservar(f.fecha, p.fecha),
        ruc: conservar(f.ruc, p.ruc),
        razon_social: conservar(f.razon_social, p.razon_social),
        numero_factura: conservar(f.numero_factura, p.numero_factura),
        clave_acceso: conservar(f.clave_acceso, String(p.clave_acceso || "").replace(/\D/g, "")),
        numero_cheque: conservar(f.numero_cheque, p.numero_cheque),
        detalle: conservar(f.detalle, p.detalle),
        // Los montos solo si la factura todavía no tiene total: cambiarle el
        // total a una factura ya guardada descuadraría sus asignaciones.
        subtotal_0: editando && n(f.total) ? f.subtotal_0 : n(p.subtotal_0),
        subtotal_5: editando && n(f.total) ? f.subtotal_5 : n(p.subtotal_5),
        subtotal_15: editando && n(f.total) ? f.subtotal_15 : n(p.subtotal_15),
        iva: editando && n(f.total) ? f.iva : n(p.iva),
        total: editando && n(f.total) ? f.total : n(p.total),
        tipo: conservar(f.tipo, p.tipo),
        // QUÉ DOCUMENTO ES, si NOVA lo reconoce y nadie lo eligió todavía.
        // Al editar manda lo guardado: cambiarle la clase a una factura ya
        // cargada cambia cómo cuenta (una nota de crédito resta).
        clase: !editando && ["factura", "nota_venta", "nota_credito", "recibo", "pasaje"].includes(p.clase)
          && (f.clase || "factura") === "factura" ? p.clase : f.clase,
      }));
      // LOS RENGLONES DE LA FACTURA.
      //
      // Una factura de ferretería trae cemento, varilla y alambre, y cada cosa
      // va a un capítulo distinto. Repartir el total a ojo entre capítulos es
      // inventar; la factura ya dice qué trae y cuánto cuesta cada cosa.
      //
      // Se guardan aparte y NO se asignan solos: NOVA propone el rubro de cada
      // renglón y quien carga la factura confirma. Un rubro equivocado puesto
      // automáticamente se descubre tres meses después.
      if (Array.isArray(p.items) && p.items.length) {
        setItems((leido.items || [])
          .map((x, k) => ({
            k,
            descripcion: x.descripcion,
            cantidad: x.cantidad,
            unidad: x.unidad,
            unitario: x.unitario,
            monto: x.monto,
            iva: x.iva ?? null,
            // Solo si el rubro existe de verdad: un id inventado asignaría
            // plata a un renglón que nadie puede encontrar.
            destino: rubros.some(r => r.id === Number(x.rubro_id)) ? `rubro:${Number(x.rubro_id)}` : null,
          })));
      }

      // SI NOVA ENCONTRÓ EL RUBRO EXACTO, SE USA EL RUBRO.
      //
      // Antes se lo cambiaba por su agrupación, y eso tiraba a la basura el
      // único dato preciso que había: el monto se repartía a prorrata entre
      // todos los rubros del capítulo, así que una factura de cemento sumaba
      // un poco a cada renglón y nada al que correspondía. Lo que se ve
      // después es un capítulo entero avanzando parejo, que no es lo que pasó.
      if (p.rubro_id && rubros.some(r => r.id === p.rubro_id) && repartos.length === 0) {
        setRepartos([{ tipo: "rubro", id: p.rubro_id, monto: n(p.total) }]);
      }
      await revisarDuplicados({ ruc: p.ruc, numero_factura: p.numero_factura, razon_social: p.razon_social, total: n(p.total), fecha: p.fecha });
      // Y SE LE PREGUNTA AL SRI, EN LA MISMA PASADA.
      //
      // Es el momento: quien la está cargando tiene la factura delante y
      // todavía puede devolvérsela al proveedor. Un día después, ya pagada, lo
      // único que queda es el problema.
      const clave = String(p.clave_acceso || "").replace(/\D/g, "");
      // Y SIN CLAVE, CON EL RUC: una nota de venta de papel no la trae, y es
      // justo donde aparece el negocio popular que cobra un IVA que no debe.
      const rucLeido = String(p.ruc || "").replace(/\D/g, "");
      if (clave.length === 49 || rucLeido.length === 13) await revisarEnSri(clave, p.ruc, { iva: n(p.iva) });
    } catch (e) {
      setPaso("");
      setError(/se cortó leyendo/.test(e?.message || "") ? e.message : "NOVA no pudo leer el archivo. Llena los datos a mano.");
    }
    setLeyendo(false);
  }

  /**
   * ¿Esta factura la va a aceptar el SRI?
   *
   * No es una pregunta de forma. Una factura no autorizada, emitida a nombre
   * de otro, o de un proveedor marcado como fantasma, no sustenta el gasto:
   * se paga igual pero el SRI desconoce el IVA y el costo, y eso se descubre
   * en una revisión, un año después, cuando ya no hay a quién reclamarle.
   */
  async function revisarEnSri(claveDada, rucDado, montosDados) {
    const clave = String(claveDada ?? form.clave_acceso ?? "").replace(/\D/g, "");
    const ruc = String(rucDado ?? form.ruc ?? "").replace(/\D/g, "");
    // CON EL RUC SOLO TAMBIÉN SE PREGUNTA. No se revisa el comprobante —para
    // eso hace falta la clave— pero sí quién es el proveedor, que es lo que
    // decide si su cuenta queda junta o partida en tres.
    if (clave.length !== 49 && ruc.length !== 13) {
      setSri({ estado: "sin_clave", hallazgos: [{ nivel: "aviso", regla: "clave",
        dice: "No se leyó la clave de acceso de 49 dígitos ni hay un RUC cargado, así que no se pudo consultar al SRI.",
        hacer: "La clave está impresa debajo del código de barras, como NÚMERO DE AUTORIZACIÓN. Con el RUC solo, el SRI igual dice quién es el proveedor." }] });
      return;
    }
    setRevisandoSri(true);
    try {
      const r = await fetch("/api/nova", {
        method: "POST", headers: { "Content-Type": "application/json" },
        // EL IVA CARGADO VIAJA CON LA CONSULTA: si el proveedor es negocio
        // popular y no hay XML que mirar, es lo único que dice si cobró IVA.
        body: JSON.stringify({ sri: { clave, ruc, montos: montosDados || { iva: n(form.iva) } } }),
      });
      const d = await r.json().catch(() => null);
      if (!r.ok || !d || d.error) {
        setSri({ estado: "sin_respuesta", hallazgos: [{ nivel: "aviso", regla: "sri",
          dice: d?.error || "El SRI no contestó la consulta.",
          hacer: "Probá de nuevo en un rato. Las páginas del SRI se caen seguido." }] });
      } else {
        setSri({ ...d, revisado_at: new Date().toISOString() });
        // Lo que el SRI tiene guardado manda sobre lo que se leyó del papel:
        // el XML autorizado es el documento, el papel es una copia impresa.
        if (d.comprobante?.ruc) {
          setForm(f => ({ ...f, ruc: d.comprobante.ruc,
            numero_factura: d.comprobante.numero || f.numero_factura, clave_acceso: clave }));
        }
        // EL NOMBRE DEL SRI MANDA.
        //
        // El del papel viene escrito de cuatro formas —"AVIANCA ECUADOR
        // S.A.", "Avianca Ecuador S.A.", "AVIANCA ECUADOR, S.A."— y cada
        // forma arma su propia cuenta de proveedor: la misma aerolínea
        // aparecía dos veces, con la deuda partida en dos. El catastro tiene
        // un solo nombre y es el legal. Antes solo se usaba cuando el campo
        // estaba vacío, que es justo cuando no hacía falta.
        if (d.proveedor?.razonSocial) {
          setForm(f => ({ ...f, ruc: d.proveedor.numeroRuc || f.ruc, razon_social: d.proveedor.razonSocial }));
        }
      }
    } catch (e) {
      setSri({ estado: "sin_respuesta", hallazgos: [{ nivel: "aviso", regla: "sri",
        dice: "No se pudo consultar al SRI: " + e.message, hacer: "Probá de nuevo en un rato." }] });
    }
    setRevisandoSri(false);
  }

  // Los vales que le quedan a este proveedor en esta obra. Se buscan por RUC
  // —que es lo que de verdad lo identifica— y si no hay, por nombre.
  const rucProveedor = String(form.ruc || "").replace(/\D/g, "");
  const nombreProveedor = String(form.razon_social || "").trim();
  useEffect(() => {
    let vivo = true;
    (async () => {
      if (editando || !obra?.id || (!rucProveedor && !nombreProveedor)) { setVales([]); return; }
      let q = supabase.from("obra_facturas")
        .select("id,total,clase,fecha,numero_factura,detalle,facturada_con_id,ruc,razon_social")
        .eq("obra_id", obra.id).lt("total", 0);
      q = rucProveedor ? q.eq("ruc", rucProveedor) : q.eq("razon_social", nombreProveedor);
      const { data: notas } = await q;
      if (!vivo || !notas?.length) { if (vivo) setVales([]); return; }
      const { data: pg } = await supabase.from("obra_pagos")
        .select("monto,nota_credito_id").in("nota_credito_id", notas.map(x => x.id));
      if (!vivo) return;
      setVales(valesDisponibles(notas, pg || []));
    })();
    return () => { vivo = false; };
  }, [editando, obra?.id, rucProveedor, nombreProveedor]);

  // LAS ÓRDENES DE CAMBIO DE LA OBRA (Hernán, 17/12/2026): a las que todavía
  // no se aprobaron también se les puede asignar el gasto, a una de sus
  // adiciones o a la orden entera. Todas, para poder decir también por qué
  // una partida ya no espera nada.
  const [ocs, setOcs] = useState({ ordenes: [], lineas: [] });
  useEffect(() => {
    let vivo = true;
    (async () => {
      const { data: os } = await supabase.from("ordenes_cambio")
        .select("id,codigo,numero,titulo,estado,anulada,reemplazada_at,revision_de").eq("obra_id", obra.id);
      if (!vivo || !os?.length) return;
      const { data: ls } = await supabase.from("orden_cambio_lineas")
        .select("id,orden_id,tipo,item,descripcion,unidad,cantidad,precio_unitario,orden").in("orden_id", os.map(o => o.id));
      if (vivo) setOcs({ ordenes: os, lineas: ls || [] });
    })();
    return () => { vivo = false; };
  }, [obra?.id]);
  const porAprobar = useMemo(() => ordenesParaGastar(ocs.ordenes, ocs.lineas, ivaDelControl(rubros)), [ocs, rubros]);

  function agregar(tipo, id) {
    if (id == null || repartos.some(r => r.tipo === tipo && r.id === id)) return;
    const restante = Math.max(n(form.total) - repartos.reduce((s, r) => s + n(r.monto), 0), 0);
    // Una agrupación o un capítulo con rubros entra ya repartido entre ellos, y
    // una orden por aprobar, entre sus adiciones.
    setRepartos(sinOrdenesEnteras(sinTitulos([...repartos, { tipo, id, monto: restante }], rubros), porAprobar));
  }

  // Crear la actividad sin salir de la factura: si el gasto no encaja en
  // ninguna, obligar a ir al otro panel es la forma de que no se cargue.
  async function crearYAsignar() {
    const nombre = nuevaActividad.trim();
    if (!nombre) return;
    const { data, error: e } = await supabase.from("obra_actividades")
      .insert({ obra_id: obra.id, nombre, codigo: String(actividades.length + 1).padStart(2, "0"), orden: actividades.length + 1 })
      .select().single();
    if (e) { setError("No se pudo crear la agrupación: " + e.message); return; }
    actividades.push(data);
    setNuevaActividad("");
    agregar("actividad", data.id);
  }

  const asignado = repartos.reduce((s, r) => s + n(r.monto), 0);
  const diferencia = Math.round((n(form.total) - asignado) * 100) / 100;
  // Repartir de menos se puede —el resto queda «por asignar»—; de más, no.
  const sobra = sobraDelReparto(repartos, form.total);

  // DE QUÉ PEDIDO ES, con la regla de la alerta y lo que haya contestado quien
  // carga. Solo al cargar una factura nueva: la que se edita ya pasó por acá.
  const delPedido = editando ? { pedidoId: null, solo: false, falta: false }
    : queHacerConElPedido(pedidoDelDocumento(
      { total: form.total, razon_social: form.razon_social, ruc: form.ruc, clase: form.clase },
      { solicitudes: pedidos, adjuntos: adjuntosDePedidos, aCuenta }), pedidoElegido);
  // Si es una orden con pago a cuenta, al guardar ese documento pasa a ser esta factura.
  const aCuentaElegido = !editando && delPedido.pedidoId != null
    ? aCuenta.find(x => String(x.pedido.id) === String(delPedido.pedidoId)) || null : null;

  async function guardar() {
    if (!form.total) { setError("Falta el total de la factura."); return; }
    // UNA PREGUNTA QUE SE PUEDE SALTEAR ES LA ALERTA DE DESPUÉS. Si hay un
    // pedido que puede ser el de esta factura y no es seguro cuál, no se
    // guarda hasta que alguien diga cuál es, o que no es de ninguno.
    if (delPedido.falta) {
      setError("Hay un pedido de Órdenes de compra que puede ser el de esta factura. Elegilo arriba, o marcá que es un documento suelto.");
      return;
    }
    // LA FACTURA DE LA ORDEN CON PAGO A CUENTA NO ENTRA COMO OTRO DOCUMENTO:
    // si su pago a cuenta no aparece, guardarla aparte la contaría dos veces.
    if (!editando && paraLaOrden != null && String(pedidoElegido) === String(paraLaOrden) && !aCuentaElegido) {
      setError(conLasOrdenes
        ? `No encontré el pago a cuenta de la ODC${paraLaOrden}: así no se guarda, porque quedaría contada dos veces. Cerrá esta ventana y abrí el documento para subirle ahí la factura.`
        : "Todavía estoy trayendo la orden y su pago a cuenta: esperá un momento y volvé a tocar Guardar.");
      return;
    }
    // Al guardar se revisa otra vez, con lo escrito ahora: la revisión del
    // campo puede no haber terminado cuando se toca Guardar.
    let d = dups;
    if (form.numero_factura || form.razon_social || archivoHash) {
      d = await buscarDuplicados({
        obraId: obra.id, ruc: form.ruc, numeroFactura: form.numero_factura,
        razonSocial: form.razon_social, monto: form.total, fecha: form.fecha,
        archivoHash, excluirId: factura?.id || null,
      });
      setDups(d);
    }
    if (d.exactos.length && !justificacion.trim()) {
      setError("Esta factura ya está cargada. Explica por qué no es un duplicado para poder guardarla.");
      return;
    }
    // NO SE GUARDA MÁS ASIGNADO QUE EL TOTAL.
    //
    // Pasó: una factura de $590,73 cargada a su agrupación entera y, además,
    // repartida entre cinco rubros de esa misma agrupación. $1.181,46 de
    // asignado. No se nota hasta que se le registra el pago, y ese día el
    // control cuenta el doble. Se frena acá, antes de escribir nada.
    // Y NINGÚN TÍTULO SE GUARDA CON PLATA si tiene rubros: va a ellos. La
    // pantalla ya los muestra repartidos; esto es la última palabra.
    const finales = sinOrdenesEnteras(sinTitulos(repartos, rubros), porAprobar);
    const pasado = avisoDeSobra(finales, form.total);
    if (pasado) { setError(pasado); return; }
    setGuardando(true); setError("");

    let archivo_url = form.archivo_url || null, archivo_nombre = form.archivo_nombre || null;
    if (archivo) {
      const safe = archivo.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `obra-${obra.id}/${Date.now()}-${safe}`;
      const { ruta, error: upErr } = await subirArchivo(path, archivo);
      if (!upErr) {
        archivo_url = ruta;
        archivo_nombre = archivo.name;
      }
    }

    // UNA NOTA DE CRÉDITO ENTRA EN NEGATIVO, Y NO SE LO PEDIMOS A NADIE.
    //
    // Es plata que vuelve: devolución de material, un cobro de más. Si entrara
    // en positivo sumaría a lo gastado justo cuando hay que restarlo. Quien la
    // carga escribe los montos como están impresos en el papel —positivos— y
    // el signo lo pone el sistema: pedirle que escriba un menos es garantizar
    // que algún día alguien lo olvide, y ese error no se ve en ningún total
    // hasta que no cuadra nada.
    const signo = esNotaDeCredito(form.clase) ? -1 : 1;
    const m = v => signo * Math.abs(n(v));

    const payload = {
      obra_id: obra.id,
      planilla_id: planilla?.id || null,
      fecha: form.fecha || hoy(),
      tipo_documento: esNotaDeCredito(form.clase) ? "NOTA DE CREDITO" : (form.tipo_documento || "FACTURA"),
      clase: form.clase || "factura",
      numero_factura: form.numero_factura || null,
      ruc: form.ruc || null,
      razon_social: form.razon_social || null,
      detalle: form.detalle || null,
      justificacion: form.justificacion || null,
      numero_cheque: form.numero_cheque || null,
      subtotal_0: m(form.subtotal_0), subtotal_5: m(form.subtotal_5), subtotal_15: m(form.subtotal_15),
      iva: m(form.iva), total: m(form.total),
      tipo: form.tipo || "material",
      archivo_url, archivo_nombre,
      origen: archivo ? "nova" : (form.origen || "manual"),
      archivo_hash: archivoHash || form.archivo_hash || null,
      duplicado_de: d.exactos[0]?.id || null,
      duplicado_justificacion: d.exactos.length ? justificacion.trim() : null,
      subido_por: currentUser.id, subido_por_nombre: currentUser.name,
      // La revisión viaja con la factura: la pregunta "¿esta se puede pagar?"
      // aparece después, cuando alguien la va a pagar, y para entonces nadie
      // se acuerda de lo que dijo la pantalla al cargarla.
      clave_acceso: String(form.clave_acceso || "").replace(/\D/g, "") || null,
      sri_estado: sri?.estado || null,
      sri_hallazgos: sri?.hallazgos?.length ? sri.hallazgos : null,
      sri_revisado_at: sri?.revisado_at || (sri ? new Date().toISOString() : null),
    };

    // Sin la migración 060 no existe `clase`: el documento entra igual, como
    // factura, que es lo único que se podía cargar antes.
    const sinClase = ({ clase, clave_acceso, sri_estado, sri_hallazgos, sri_revisado_at, ...resto }) => resto;
    let facturaId = factura?.id;
    // QUÉ CAMBIA, para dejarlo en la historia de la TR (migración 204), y para
    // no tocar el número de una planilla que ya se presentó.
    const cambios = editando ? queCambio(factura, payload) : [];
    if (editando && planilla?.estado === "cerrada" && cambios.some(c => CAMPOS_DEL_MONTO.includes(c.campo))) {
      setError(`Este documento está en ${planilla.nombre || `la planilla N° ${planilla.numero}`}, que está cerrada: no se le puede cambiar el monto (${enUnaLinea(cambios.filter(c => CAMPOS_DEL_MONTO.includes(c.campo)))}). `
        + "Lo demás —el papel, el número, el proveedor, a qué rubros va— sí se puede corregir. Para cambiar el monto hay que reabrir la planilla.");
      setGuardando(false); return;
    }
    if (editando) {
      // CON `select()`: un UPDATE que no tocó ninguna fila —porque el permiso
      // no deja, porque la factura ya no está— vuelve SIN error y con cero
      // filas. Sin mirarlo, la pantalla cerraba como si hubiera guardado y lo
      // escrito volvía al valor viejo en la siguiente carga.
      let { data: tocadas, error: e1 } = await supabase.from("obra_facturas")
        .update(payload).eq("id", factura.id).select("id");
      if (e1 && /column|schema cache/i.test(e1.message)) {
        ({ data: tocadas, error: e1 } = await supabase.from("obra_facturas")
          .update(sinClase(payload)).eq("id", factura.id).select("id"));
      }
      if (e1) { setError(e1.message); setGuardando(false); return; }
      if (!tocadas?.length) {
        setError("La base no dejó guardar esta factura y no dijo por qué. Puede ser el permiso, o que la factura ya no exista.");
        setGuardando(false); return;
      }
      // Otro papel, u otro número o clave: lo que NOVA dijo del papel de antes ya no vale (227).
      if ((factura.papel_revisado_at || factura.sin_factura_at)
        && (archivo || cambios.some(c => ["numero_factura", "clave_acceso", "archivo_url"].includes(c.campo)))) {
        await olvidarLaRevisionDelPapel(factura.id);
      }
      const { error: eDel } = await supabase.from("obra_asignaciones").delete().eq("factura_id", factura.id);
      if (eDel) { setError("No se pudieron reemplazar las asignaciones: " + eDel.message); setGuardando(false); return; }
    } else if (aCuentaElegido) {
      // NO ENTRA OTRO DOCUMENTO: el que la orden ya tenía —el anticipo, la
      // proforma, el pago sin papel— pasa a ser esta factura, con sus pagos y
      // sus rubros. Es lo mismo que «Llegó la factura» en la orden.
      const r = await facturaSobreElPagoACuenta(aCuentaElegido.pedido, payload, finales, currentUser);
      if (r.error) { setError(r.error); setGuardando(false); return; }
      facturaId = r.factura.id;
    } else {
      let { data, error: e1 } = await supabase.from("obra_facturas").insert(payload).select().single();
      if (e1 && /column|schema cache/i.test(e1.message)) {
        ({ data, error: e1 } = await supabase.from("obra_facturas").insert(sinClase(payload)).select().single());
      }
      if (e1 || !data) { setError(e1?.message || "No se pudo guardar"); setGuardando(false); return; }
      facturaId = data.id;
    }

    // Con una orden con pago a cuenta, sus rubros ya se pusieron al convertirlo.
    const filas = filasDeAsignacion(aCuentaElegido ? [] : finales, facturaId);
    if (filas.length) {
      const { data: puestas, error: e2 } = await supabase.from("obra_asignaciones").insert(filas).select("id");
      if (e2) { setError("La factura se guardó pero la asignación falló: " + e2.message); setGuardando(false); return; }
      // Lo mismo que arriba: un insert que la base no deja pasar vuelve sin
      // error y sin filas, y la factura queda "sin asignar" sin que nada lo
      // diga. Es el caso que se veía como "asigno y no se graba".
      if (!puestas?.length) {
        setError("La factura se guardó, pero la base no dejó grabar la asignación a los rubros.");
        setGuardando(false); return;
      }
    } else if (!aCuentaElegido && repartos.some(r => r.id)) {
      // ELEGISTE RUBROS PERO NINGUNO LLEVA PLATA. Pasa al prorratear sobre una
      // base en cero, o al elegir un rubro y dejar el monto vacío: no hay nada
      // que guardar y la factura quedaba sin asignar, callada. Desde afuera es
      // idéntico a que no haya guardado.
      setError("Elegiste rubros pero ninguno quedó con monto. Revisá los importes: una asignación en cero no se guarda.");
      setGuardando(false); return;
    }

    // LA HUELLA DEL CAMBIO (Hernán, 28/11/2026: «¿se puede editar la TR?»). Se
    // puede, y queda escrito qué se cambió, de qué a qué, y quién.
    if (editando) {
      const aQue = f_ => (f_.obra_rubro_id ? (() => { const r = rubros.find(x => Number(x.id) === Number(f_.obra_rubro_id)); return r ? `${r.numero || ""} ${r.descripcion || ""}`.trim() : "un rubro"; })()
        : f_.obra_actividad_id ? `agrupación ${actividades.find(x => Number(x.id) === Number(f_.obra_actividad_id))?.nombre || ""}`.trim()
          : f_.capitulo ? `capítulo ${f_.capitulo}`
            : f_.orden_cambio_linea_id != null ? (() => { const x = laPartida(f_.orden_cambio_linea_id, ocs.ordenes, ocs.lineas); return `${x.codigo} por aprobar · ${x.texto}`; })() : "");
      const antesA = asignacionEnTexto(asignacionesFactura, aQue), despuesA = asignacionEnTexto(filas, aQue);
      if (cambios.length) {
        await anotarCambio({ tr: factura.tr, facturaId, tabla: "obra_facturas", filaId: facturaId, que: "Se corrigió el documento", nota: enUnaLinea(cambios),
          antes: Object.fromEntries(cambios.map(c => [c.campo, factura[c.campo] ?? null])), despues: Object.fromEntries(cambios.map(c => [c.campo, payload[c.campo] ?? null])), quien: currentUser });
      }
      if (antesA !== despuesA) {
        await anotarCambio({ tr: factura.tr, facturaId, tabla: "obra_asignaciones", filaId: facturaId, que: "Se cambió la asignación a rubros", nota: `de ${antesA} a ${despuesA}`, quien: currentUser });
      }
    }

    // Y EL PAGO, si se pagó algo al cargarla. Va después de la factura
    // porque necesita su id, y si falla no se pierde la factura: se avisa y el
    // pago se registra desde Proveedores.
    if (!editando && n(pagado.monto) > 0) {
      const r = await registrarPago(
        { id: facturaId, obra_id: obra.id },
        { monto: n(pagado.monto), fecha: payload.fecha, forma: pagado.forma, archivo: pagado.archivo },
        currentUser);
      if (r?.error) {
        setGuardando(false);
        setError("La factura se guardó, pero el pago no: " + r.error);
        return;
      }
      // El pago entró y su comprobante no: se dice, y se le pone desde Proveedores.
      if (r?.aviso) window.alert(r.aviso + "\n\nSe le puede poner después, desde Proveedores.");
    }

    // LO QUE SE PAGÓ CON EL VALE. Es un pago más —la factura queda saldada—
    // pero no movió plata: descuenta del crédito a favor de este proveedor.
    if (!editando && n(conVale.monto) > 0 && (conVale.nota_credito_id || vales[0])) {
      const cual = conVale.nota_credito_id || vales[0].id;
      const r = await registrarPago(
        { id: facturaId, obra_id: obra.id },
        { monto: n(conVale.monto), fecha: payload.fecha, forma: "nota de crédito",
          nota_credito_id: cual, nota: "Pagada con nota de crédito" },
        currentUser);
      if (r?.error) {
        setGuardando(false);
        setError("La factura se guardó, pero el pago con la nota de crédito no: " + r.error);
        return;
      }
    }

    // ENGANCHAR EL PEDIDO. Es lo que hace que el comprometido baje: sin esto
    // el pedido sigue pesando como plata por gastar aunque la factura ya esté
    // cargada, y la misma plata cuenta dos veces sobre el mismo rubro.
    //
    // IGUAL QUE «ES ESTA» EN ALERTAS Y «ES ESTE» EN COMPRAS: el pedido pasa a
    // «comprada», el pago queda igual en los dos lados y se le avisa a quien
    // lo pidió. Antes desde acá solo se ataba la factura, y el pedido se
    // quedaba en «aprobada» con su tarea de comprar abierta.
    if (delPedido.pedidoId != null) {
      const pedido = pedidos.find(p => String(p.id) === String(delPedido.pedidoId));
      if (pedido) {
        const r = await engancharYPonerAlDia(pedido, { id: facturaId, obra_id: obra.id,
          numero_factura: payload.numero_factura, total: payload.total,
          razon_social: payload.razon_social, clase: payload.clase }, currentUser);
        // Si falla, la factura ya está guardada: se avisa y no se pierde nada.
        if (r?.error) {
          setGuardando(false);
          setError("La factura se guardó, pero no se pudo enganchar al pedido: "
            + (typeof r.error === "string" ? r.error : (r.error.message || "error")));
          return;
        }
      }
    }

    // LO QUE TRAE LA FACTURA, RENGLÓN POR RENGLÓN: es lo que cuenta la bodega.
    //
    // Si NOVA ya la leyó en esta pantalla, se guarda eso: volver a mandarle el
    // PDF sería pagar dos veces la misma lectura. Si se subió un papel y no
    // trajo renglones, se le piden aparte, sin hacer esperar a nadie. Si falla,
    // la factura ya está guardada y queda para "leer las que faltan".
    if (facturaId) {
      const laFactura = { id: facturaId, obra_id: obra.id, total: payload.total };
      if (items.length) guardarRenglones(laFactura, desdeLecturaDeFactura(items)).catch(() => {});
      else if (archivo && payload.clase !== "anticipo") leerRenglones(laFactura, archivo).catch(() => {});
    }

    // EL AVISO DE UNA FACTURA QUE EL SRI NO ACEPTA.
    //
    // La pantalla ya lo mostró, pero quien carga la factura no siempre es
    // quien paga, y una pantalla que se cerró no para un pago. Un correo sí.
    //
    // Solo las graves —no autorizada, a nombre de otro, proveedor fantasma—.
    // Si avisara por cada leyenda que falta, a la tercera semana nadie abriría
    // el correo. Y si el aviso falla, la factura ya está guardada: lo que no
    // se puede perder es el gasto, no el correo.
    if (sri?.estado === "grave" && facturaId) {
      fetch("/api/aviso?de=sri", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ factura_id: facturaId }),
      }).catch(() => {});
    }

    setGuardando(false);
    onGuardado();
  }

  // Los capítulos que de verdad tienen rubros vivos: los escondidos y los que
  // una orden de cambio anuló no son destinos posibles.
  // TODOS los capítulos de la obra, en su orden.
  //
  // Sin filtrar por rubros visibles: un capítulo cuyos rubros están todos
  // escondidos —los que se sacaron del control por estar en $0— desaparecía de
  // la lista y no se le podía asignar nada, ni siquiera al capítulo entero. Lo
  // que se esconde son RENGLONES que estorban, no el capítulo.
  // ── EL PRESUPUESTO AL COSTADO ──────────────────────────────────────────────
  // Los rubros que reciben gasto, en el orden del contrato.
  const rubrosDelPanel = rubros.slice()
    .sort((a, b) => (n(a.capitulo_orden) - n(b.capitulo_orden)) || (n(a.orden) - n(b.orden)))
    .filter(r => !r.oculto && recibeGasto(r));
  const alPresupuesto = !!eligiendoEn && rubrosDelPanel.length > 0;
  const abrirParaElegir = que => { setBuscaRubro(""); setEligiendoEn(que); };
  const itemEligiendo = eligiendoEn?.tipo === "renglon" ? items.find(x => x.k === eligiendoEn.k) || null : null;
  // Las agrupaciones van abajo del panel: las del control, que se reparten
  // entre sus rubros, y las de afuera —vivienda, logística—, que van enteras.
  const agrupacionesDelPanel = [
    ...actividades.filter(a => !a.extra).map(a => ({ id: a.id, codigo: a.codigo, nombre: a.nombre, grupo: "AGRUPACIONES DEL CONTROL" })),
    ...actividades.filter(a => a.extra).map(a => ({ id: a.id, codigo: a.codigo, nombre: a.nombre, grupo: "FUERA DEL PRESUPUESTO" })),
  ];
  // EN PLATA, DEBAJO DE CADA RUBRO: cuánto le queda y, si esta factura le
  // pone algo, cuánto le quedaría. Con IVA, como entra la factura. Al editar,
  // lo que le queda ya cuenta esta factura como estaba: no se resta otra vez.
  const enEstaFactura = {};
  repartos.forEach(r => { if (r.tipo === "rubro") enEstaFactura[r.id] = c2(n(enEstaFactura[r.id]) + n(r.monto)); });
  const debajoDeCadaRubro = !alPresupuesto ? {} : Object.fromEntries(rubrosDelPanel.map(r => {
    const queda = control[r.id] ? c2(n(control[r.id].saldo)) : c2(n(r.total_base));
    const esta = n(enEstaFactura[r.id]);
    if (!esta) return [r.id, { texto: `Con IVA: quedan ${plata(queda)}`, alerta: queda < 0 }];
    if (editando) return [r.id, { texto: `Con IVA: quedan ${plata(queda)} · esta factura ${plata(esta)}`, alerta: queda < 0 }];
    const quedaria = c2(queda - esta);
    return [r.id, { texto: `Con IVA: quedan ${plata(queda)} · esta factura −${plata(esta)} → quedarían ${plata(quedaria)}`, alerta: quedaria < 0 }];
  }));
  const marcasDeLaFactura = {};
  if (eligiendoEn?.tipo === "reparto") repartos.forEach(r => { if (r.tipo === "rubro") marcasDeLaFactura[r.id] = { texto: "en la factura" }; });
  const textoDelPanel = eligiendoEn?.tipo === "reparto"
    ? { texto: "Tocá los rubros a los que va la factura; otro toque lo saca. Un capítulo o una agrupación entera se reparte entre sus rubros." }
    : itemEligiendo ? { texto: `¿A dónde va «${String(itemEligiendo.descripcion || "este renglón").slice(0, 60)}»?` } : null;
  /** El renglón que se está eligiendo recibe su destino, y se pasa al siguiente sin destino. */
  const elegirParaElRenglon = destino => {
    const k = eligiendoEn?.k;
    const i = items.findIndex(x => x.k === k);
    setItems(xs => xs.map(x => (x.k === k ? { ...x, destino } : x)));
    const siguiente = items.slice(i + 1).find(x => !x.destino) || items.slice(0, Math.max(i, 0)).find(x => !x.destino);
    if (siguiente) abrirParaElegir({ tipo: "renglon", k: siguiente.k });
    else setEligiendoEn(null);
  };
  const sacarDelReparto = (tipo, id) => setRepartos(rs => rs.filter(x => !(x.tipo === tipo && x.id === id)));
  // Un rubro se lleva lo que falta; otro toque lo saca, como la lista de antes.
  const alTocarRubro = r => {
    if (eligiendoEn?.tipo === "renglon") { elegirParaElRenglon(`rubro:${r.id}`); return; }
    if (repartos.some(x => x.tipo === "rubro" && x.id === r.id)) sacarDelReparto("rubro", r.id);
    else agregar("rubro", r.id);
  };
  // El capítulo entero: lo que falta, repartido entre sus rubros por lo que presupuesta cada uno.
  const alTocarCapitulo = c => (eligiendoEn?.tipo === "renglon" ? elegirParaElRenglon(`cap:${c}`) : agregar("capitulo", c));
  // Una orden por aprobar: una de sus adiciones, o la orden entera a prorrata.
  const alTocarPorAprobar = (tipo, id) => {
    if (eligiendoEn?.tipo === "renglon") { elegirParaElRenglon(`${tipo === "orden" ? "oc" : "ocl"}:${id}`); return; }
    if (tipo === "linea" && repartos.some(x => x.tipo === "linea" && x.id === id)) sacarDelReparto("linea", id);
    else agregar(tipo, id);
  };
  const marcasPorAprobar = {};
  if (eligiendoEn?.tipo === "reparto") repartos.forEach(r => { if (r.tipo === "linea") marcasPorAprobar[r.id] = { texto: "en la factura" }; });
  const alTocarAgrupacion = a => {
    if (eligiendoEn?.tipo === "renglon") { elegirParaElRenglon(`act:${a.id}`); return; }
    if (repartos.some(x => x.tipo === "actividad" && x.id === a.id)) sacarDelReparto("actividad", a.id);
    else agregar("actividad", a.id);
  };

  const lbl = { fontSize: 10, color: colors.muted, fontWeight: 600, display: "block", marginBottom: 3 };
  const mini = { ...inputStyle, padding: "7px 9px", fontSize: 12 };
  // Los destinos de cada renglón, para el buscador: los mismos que tenía la
  // lista —rubros con lo que les queda, capítulos enteros, agrupaciones—.
  const opcionesDeRubros = [...opcionesDeDestino({
    rubros: rubros.filter(r => r.capitulo && !r.oculto && recibeGasto(r)), actividades, conAgrupaciones: true,
    detalleDe: r => { const acc = control[r.id]; return `queda $${fmt(acc ? acc.saldo : n(r.total_base))}`; },
  }), ...opcionesPorAprobar(porAprobar)];

  return (
    <Modal onClose={onCerrar} maxWidth={alPresupuesto ? 1000 : 640}>
      <div style={{ display: "flex", gap: 14, alignItems: "flex-start", flexWrap: "wrap" }}>
      <div style={{ flex: "1 1 420px", minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", marginBottom: 16 }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: colors.ink }}>{editando ? "Editar factura" : "Nueva factura"}</div>
        {/* De cuál se habla: su TR, de dónde vino y en qué planilla quedó. */}
        {factura?._traza && <Traza t={factura._traza} estilo={{ marginLeft: 10, fontSize: 11.5 }} />}
        {/* Toda su historia en un PDF, con los papeles detrás. */}
        {factura?.tr && <BotonExpediente tr={factura.tr} estilo={{ marginLeft: 10 }} />}
        <button onClick={onCerrar} style={{ marginLeft: "auto", background: colors.neutralSoft, border: "none", borderRadius: 6, width: 28, height: 28, color: colors.inkSoft, cursor: "pointer", fontSize: 15 }}>×</button>
      </div>

      {/* ¿DE QUÉ PEDIDO ES ESTA FACTURA?
          Mientras no se enganche, el pedido sigue contando como comprometido
          aunque la factura ya esté acá: la misma plata pesa dos veces sobre el
          mismo rubro y el comprometido no baja nunca. Enganchar también trae
          contra qué iba —lo eligió quien pidió, hace semanas— y evita que
          quien carga la factura tenga que adivinar de qué era la compra. */}
      {/* SE RECONOCE SOLO (Hernán, 24/11/2026: «no se deben duplicar»). La
          lista se quedaba en «No» y seis pedidos del Aeropuerto terminaron en
          Alertas, comprometidos y gastados a la vez. Ahora, con el proveedor y
          el total que leyó NOVA, el pedido que calza queda elegido; y si hay
          con qué dudar, se pregunta antes de guardar. */}
      {!editando && (
        <PedidoDelDocumento siempre que="esta factura"
          pedidos={pedidos} aCuenta={aCuenta} adjuntos={adjuntosDePedidos}
          doc={{ total: form.total, razon_social: form.razon_social, ruc: form.ruc, clase: form.clase }}
          elegido={pedidoElegido}
          onElegir={(valor, p) => {
            setPedidoElegido(valor);
            // Se trae lo que el pedido ya sabía, para no tipearlo de nuevo.
            if (p) setForm(f => ({
              ...f,
              razon_social: f.razon_social || p.proveedor || "",
              detalle: f.detalle || p.descripcion || "",
            }));
          }} />
      )}
      {/* LO QUE LE CAMBIA A LA ORDEN, antes de guardar (26/12/2026): la factura manda. */}
      {!editando && aCuentaElegido && Number(form.total) > 0 && (() => {
        const c = loQueCambiaConLaFactura({ solicitud: aCuentaElegido.pedido, total: Number(form.total) });
        return c.nota ? (
          <div className="lo-que-cambia-en-la-orden" style={{ background: colors.warningSoft, color: colors.warning, borderRadius: colors.radiusSm, padding: "8px 10px", fontSize: 12, marginBottom: 12 }}>
            {c.nota}
          </div>
        ) : null;
      })()}

      {/* De qué compra salió, si le falta algo y lo que se dijo
          (Hernán, 28/11/2026: «que lo vean en el thread de la factura»). */}
      {factura?.id && <HiloDeLaCompra facturaId={factura.id} currentUser={currentUser} />}

      {/* Para quién o para qué: lo mismo que se ve en caja chica y en la compra. */}
      {factura?.id && (
        <div style={{ marginBottom: 14 }}>
          <AnexosDelGasto facturaId={factura.id} gastoId={factura.caja_gasto_id || null}
            carpeta={gastoDeCaja ? `caja-${gastoDeCaja.caja_id}` : `obra-${obra?.id}`} currentUser={currentUser} />
        </div>
      )}

      {/* EL PAPEL, A LA VISTA. La foto se ve acá mismo; el PDF también, y los
          dos se abren grandes al tocarlos. */}
      {papel && (
        <div className="papel-de-la-factura" style={{ border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, marginBottom: 14, overflow: "hidden", background: colors.surface }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 10px", background: colors.neutralSoft, flexWrap: "wrap" }}>
            <span style={{ fontSize: 11.5, fontWeight: 600, color: colors.ink, flex: 1, minWidth: 120, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              El papel{nombreDelPapel ? ` · ${nombreDelPapel}` : ""}
            </span>
            <button onClick={() => abrirArchivo(rutaDelPapel, { nombre: nombreDelPapel })}
              style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font, fontSize: 11.5, color: colors.brand, textDecoration: "underline" }}>
              abrir grande
            </button>
            <button onClick={() => setVerPapel(v => !v)}
              style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font, fontSize: 11.5, color: colors.inkSoft, textDecoration: "underline" }}>
              {verPapel ? "ocultar" : "mostrar"}
            </button>
          </div>
          {verPapel && (papel.tipo === "imagen" ? (
            <img src={papel.url} alt="La factura" onClick={() => abrirArchivo(rutaDelPapel, { nombre: nombreDelPapel })}
              style={{ display: "block", width: "100%", maxHeight: 420, objectFit: "contain", background: "#fff", cursor: "zoom-in" }} />
          ) : papel.tipo === "pdf" ? (
            // LAS HOJAS DIBUJADAS, no el visor del navegador: en el iPad un
            // PDF adentro de la página no se ve, y acá hace falta verlo
            // mientras se asigna. Tocar una hoja la agranda.
            <HojasDelPdf url={papel.url} alto={460} onAbrirAparte={() => abrirArchivo(rutaDelPapel, { nombre: nombreDelPapel, aparte: true })} />
          ) : (
            <div style={{ padding: 12, fontSize: 12, color: colors.inkSoft }}>Este archivo no se puede mostrar acá: tocá «abrir grande».</div>
          ))}
        </div>
      )}

      {/* LEER CON NOVA TAMBIÉN AL EDITAR.
          Estaba solo al crear una factura, y eso deja afuera el caso normal:
          Johanna las carga a medida que llegan y quien conoce la obra las abre
          después para asignarlas. Al abrir una ya cargada no había forma de
          pedirle los renglones, que es justamente lo que hace falta para
          repartirla entre varios capítulos.

          Al editar NO pisa lo que ya está escrito salvo que esté vacío: lo que
          se busca en ese momento son los renglones, no volver a llenar el
          número de factura que alguien ya corrigió a mano. */}
      <div style={{ background: colors.brandSoft, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 12, marginBottom: 14, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <Sparkles size={16} color={colors.brand} />
          <div style={{ fontSize: 12, color: colors.brand, flex: 1, minWidth: 180 }}>
            {leyendo ? "NOVA está leyendo la factura..."
              : editando
                ? (form.archivo_url
                    ? "Esta factura ya tiene su papel cargado: NOVA puede leerlo y sacar los renglones para repartirla entre varios rubros."
                    : "Subí la foto o el PDF y NOVA saca los renglones, para repartirla entre varios rubros.")
                : "Sube una foto o PDF y NOVA llena los datos."}
          </div>
          {/* LEER LA QUE YA ESTÁ. El papel está en el depósito desde que
              alguien la cargó; quien viene a asignarla casi nunca lo tiene en
              su computadora. Pedirle que lo suba otra vez es pedirle a la
              persona equivocada un archivo que el sistema ya tiene. */}
          {form.archivo_url && (
            <Button variant="primary" size="sm" onClick={leerLaQueYaEstá} disabled={leyendo}>
              <Sparkles size={12} /> {leyendo ? "Leyendo…" : "Que NOVA lea la que ya está"}
            </Button>
          )}
          <Button variant={form.archivo_url ? "outline" : "primary"} size="sm"
            onClick={() => fileRef.current?.click()} disabled={leyendo}>
            <Upload size={12} /> {leyendo ? "Leyendo..." : form.archivo_url ? "Subir otra" : "Leer con NOVA"}
          </Button>
          <input ref={fileRef} type="file" accept="image/*,.pdf" onChange={leerConNova} style={{ display: "none" }} />
      </div>

      {/* EN CAJA CHICA SÍ ESTÁ EL PAPEL (Hernán, 28/11/2026). La copia en el
          control quedó sin él, o con el RUC del cliente como proveedor. */}
      {delGasto.length > 0 && (
        <div className="papel-de-caja-chica" style={{ background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: colors.radiusMd, padding: 12, marginBottom: 14 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: colors.ink, marginBottom: 4 }}>
            Su gasto de caja chica tiene {delGasto.map(d => d.etiqueta).join(", ")} que acá no {delGasto.length === 1 && delGasto[0].campo === "archivo_url" ? "está" : "coinciden"}.
          </div>
          {delGasto.filter(d => d.campo !== "archivo_url").map(d => (
            <div key={d.campo} style={{ fontSize: 11.5, color: colors.inkSoft }}>
              {d.etiqueta[0].toUpperCase() + d.etiqueta.slice(1)}: acá «{d.factura || "vacío"}», en caja chica «{d.gasto}»
            </div>
          ))}
          <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8, flexWrap: "wrap" }}>
            <Button variant="primary" size="sm" onClick={() => setForm(p => ({ ...p, ...loDelGasto(gastoDeCaja, delGasto) }))}>
              Traer de caja chica
            </Button>
            <span style={{ fontSize: 10.5, color: colors.muted }}>
              Después, «Que NOVA lea la que ya está» saca los renglones, y «Guardar cambios».
            </span>
          </div>
        </div>
      )}

      {!form.archivo_url && papelesCompra.length > 0 && (
        <div style={{ background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: colors.radiusMd, padding: 12, marginBottom: 14 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: colors.ink, marginBottom: 6 }}>
            Esta factura entró desde Órdenes de compra y allá tiene {papelesCompra.length === 1 ? "un papel" : `${papelesCompra.length} papeles`}. ¿Cuál es el documento?
          </div>
          <div style={{ display: "grid", gap: 5 }}>
            {papelesCompra.map(a => (
              <div key={a.id} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 11.5, flexWrap: "wrap" }}>
                <span style={{ fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.3, flexShrink: 0 }}>{TIPO_PAPEL[a.tipo] || String(a.tipo || "").toUpperCase()}</span>
                <span title={a.nombre} style={{ color: colors.ink, flex: 1, minWidth: 120, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.nombre}</span>
                <button onClick={() => setForm(p => ({ ...p, archivo_url: a.storage_path, archivo_nombre: a.nombre }))}
                  style={{ background: "none", border: `1px solid ${colors.brand}`, color: colors.brand, borderRadius: 14, padding: "2px 10px", fontSize: 11, cursor: "pointer", fontFamily: colors.font }}>
                  es este
                </button>
              </div>
            ))}
          </div>
          <div style={{ fontSize: 10.5, color: colors.muted, marginTop: 6 }}>Al guardar queda como el archivo de la factura, sin volver a subirlo.</div>
        </div>
      )}

      <AlertaDuplicado exactos={dups.exactos} posibles={dups.posibles} justificacion={justificacion} setJustificacion={setJustificacion} />
      {revisandoDups && <div style={{ fontSize: 11, color: colors.muted, marginBottom: 8 }}>Revisando si ya está cargada...</div>}

      {/* ── LO QUE DICE EL SRI ──────────────────────────────────────────────
          Acá y no en un informe aparte: quien carga la factura la tiene
          delante y todavía puede devolvérsela al proveedor. Un día después,
          ya pagada, lo único que queda es el problema.

          Y no bloquea nada. La factura existe, el gasto existe y la obra
          tiene que poder registrarlo: lo que cambia es que ahora se sabe, y
          queda escrito al lado de la factura para cuando alguien la vaya a
          pagar. */}
      {revisandoSri && (
        <div style={{ fontSize: 11.5, color: colors.muted, marginBottom: 8 }}>Preguntándole al SRI por esta factura…</div>
      )}
      {sri && !revisandoSri && (() => {
        const grave = sri.estado === "grave";
        const limpio = sri.estado === "ok";
        const tono = grave ? colors.danger : limpio ? colors.success : colors.warning;
        const fondo = grave ? colors.dangerSoft : limpio ? colors.successSoft : colors.warningSoft;
        return (
          <div style={{ background: fondo, border: `1px solid ${tono}33`, borderLeft: `3px solid ${tono}`,
            borderRadius: colors.radiusMd, padding: "9px 12px", marginBottom: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: tono, flex: 1 }}>
                {grave ? "⚠ Esta factura no sustenta el gasto"
                  : limpio ? "✓ Revisada en el SRI: todo en orden"
                    : sri.estado === "solo_ruc" ? `Proveedor confirmado en el SRI · el comprobante no se revisó`
                    : sri.estado === "sin_clave" ? "No se pudo revisar en el SRI"
                      : sri.estado === "sin_respuesta" ? "El SRI no contestó"
                        : `Revisada en el SRI · ${sri.hallazgos.length} ${sri.hallazgos.length === 1 ? "cosa para mirar" : "cosas para mirar"}`}
              </div>
              <button type="button" onClick={() => revisarEnSri()}
                style={{ background: "none", border: "none", cursor: "pointer", color: colors.muted,
                  fontSize: 11, fontFamily: colors.font, textDecoration: "underline" }}>
                volver a revisar
              </button>
            </div>
            {sri.proveedor && (
              <div style={{ fontSize: 11, color: colors.inkSoft, marginTop: 3, lineHeight: 1.45 }}>
                {sri.proveedor.razonSocial} · {sri.proveedor.regimen}
                {sri.proveedor.obligadoLlevarContabilidad === "SI" ? " · obligado a llevar contabilidad" : ""}
                {sri.autorizacion?.estado ? ` · ${sri.autorizacion.estado.toLowerCase()}` : ""}
              </div>
            )}
            {(sri.hallazgos || []).map((x, i) => (
              <div key={i} style={{ marginTop: 6, fontSize: 11.5, lineHeight: 1.45,
                color: x.nivel === "grave" ? colors.danger : colors.ink }}>
                <strong>{x.dice}</strong>
                {x.hacer && <div style={{ color: colors.inkSoft }}>{x.hacer}</div>}
              </div>
            ))}
          </div>
        );
      })()}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginBottom: 10 }}>
        <div><label style={lbl}>FECHA</label><input type="date" value={form.fecha || ""} onChange={e => set("fecha", e.target.value)} style={mini} />
          <FechaEnLetras fecha={form.fecha} desde={factura?.created_at ? diaDeEcuador(factura.created_at) : null} onCambiar={f => set("fecha", f)} /></div>
        <div><label style={lbl}>N° FACTURA</label><input value={form.numero_factura || ""} onChange={e => set("numero_factura", e.target.value)} onBlur={() => revisarDuplicados()} style={mini} /></div>
        <div><label style={lbl}>N° CHEQUE</label><input value={form.numero_cheque || ""} onChange={e => set("numero_cheque", e.target.value)} style={mini} /></div>
        {/* LA CLAVE DE ACCESO, A MANO SI HACE FALTA. NOVA la lee del papel,
            pero una foto borrosa o un dígito mal copiado dejan la factura sin
            revisar — y entonces se puede escribir y revisar igual. */}
        <div style={{ gridColumn: "span 2" }}>
          <label style={lbl}>CLAVE DE ACCESO (49 dígitos)</label>
          <input value={form.clave_acceso || ""} onChange={e => set("clave_acceso", e.target.value.replace(/\D/g, "").slice(0, 49))}
            placeholder="la de abajo del código de barras" style={mini} />
        </div>
        <div style={{ display: "flex", alignItems: "flex-end" }}>
          <Button variant="outline" size="sm" type="button" disabled={revisandoSri}
            onClick={() => revisarEnSri()}>
            {revisandoSri ? "Revisando…" : "Revisar en el SRI"}
          </Button>
        </div>
        <div><label style={lbl}>RUC</label><input value={form.ruc || ""} onChange={e => set("ruc", e.target.value)} style={mini} /></div>
        <div style={{ gridColumn: "span 2" }}><label style={lbl}>PROVEEDOR</label>
          <CampoProveedor valor={form.razon_social || ""} onChange={v => set("razon_social", v)}
            ruc={form.ruc} onRuc={v => set("ruc", v)} estilo={mini} /></div>
      </div>

      <div style={{ marginBottom: 10 }}>
        <label style={lbl}>DETALLE</label>
        <input value={form.detalle || ""} onChange={e => set("detalle", e.target.value)} style={mini} placeholder="Qué se compró / contrató" />
      </div>
      <div style={{ marginBottom: 10 }}>
        <label style={lbl}>JUSTIFICACIÓN</label>
        <input value={form.justificacion || ""} onChange={e => set("justificacion", e.target.value)} style={mini} placeholder="Para qué se usó en la obra" />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 8, marginBottom: 10 }}>
        <div><label style={lbl}>BASE 0%</label><input type="number" value={form.subtotal_0 ?? 0} onChange={e => recalcTotal({ subtotal_0: e.target.value })} style={mini} /></div>
        <div><label style={lbl}>BASE 5%</label><input type="number" value={form.subtotal_5 ?? 0} onChange={e => recalcTotal({ subtotal_5: e.target.value })} style={mini} /></div>
        <div><label style={lbl}>BASE 15%</label><input type="number" value={form.subtotal_15 ?? 0} onChange={e => recalcTotal({ subtotal_15: e.target.value })} style={mini} /></div>
        <div><label style={lbl}>IVA</label><input type="number" value={form.iva ?? 0} onChange={e => recalcTotal({ iva: e.target.value })} style={mini} /></div>
        <div><label style={lbl}>TOTAL</label><input type="number" value={form.total ?? 0} onChange={e => set("total", e.target.value)} style={{ ...mini, fontWeight: 700 }} /></div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 16 }}>
        <div>
          <label style={lbl}>TIPO DE GASTO</label>
          <select value={form.tipo || "material"} onChange={e => set("tipo", e.target.value)} style={mini}>
            {TIPOS_GASTO.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </div>
        {/* Qué es este papel. Una proforma no da crédito tributario y, sobre
            todo, alguien la tiene que convertir en factura: sin distinguirlas
            no se puede ni preguntar cuáles siguen pendientes. */}
        <div>
          <label style={lbl}>QUÉ ES ESTE DOCUMENTO</label>
          <select value={form.clase || "factura"} onChange={e => set("clase", e.target.value)} style={mini}>
            {Object.entries(CLASES_DOC).map(([id, c]) => <option key={id} value={id}>{c.label}</option>)}
          </select>
          <div style={{ fontSize: 10, color: colors.muted, marginTop: 3 }}>
            {(CLASES_DOC[form.clase || "factura"]).pista}
            {esNotaDeCredito(form.clase) && (
              <div style={{ color: colors.success, fontWeight: 600, marginTop: 3 }}>
                Escribí los montos como están en el papel, en positivo: entran restando solos.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* CUÁNTO SE PAGÓ YA, al cargar la factura.
          Una factura cargada sin esto entra al control como gasto y queda
          debiéndose entera, aunque se haya pagado en el acto. Así la pantalla
          de Proveedores muestra una deuda que no existe, y alguien paga dos
          veces o discute con un proveedor que ya cobró.

          Va acá y no en otra pantalla porque es el momento en que se sabe: el
          que carga la factura tiene el comprobante en la mano. Dejarlo para
          después es dejarlo para nunca.

          En blanco significa que no se pagó nada todavía, que es lo correcto
          para una factura a crédito. */}
      {!editando && (
        <div style={{ background: colors.bg, borderRadius: colors.radiusMd, padding: 12, marginBottom: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 7, flexWrap: "wrap" }}>
            <Banknote size={14} color={colors.muted} />
            <div style={{ fontSize: 12, fontWeight: 600, color: colors.ink }}>¿Cuánto de esta factura ya se pagó?</div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "140px 150px 1fr", gap: 8, alignItems: "center" }}>
            <input type="number" step="0.01" value={pagado.monto}
              onChange={e => setPagado(p => ({ ...p, monto: e.target.value }))}
              placeholder="0,00" style={{ ...mini, textAlign: "right" }} />
            <select value={pagado.forma} onChange={e => setPagado(p => ({ ...p, forma: e.target.value }))} style={mini}>
              {FORMAS_PAGO.map(f => <option key={f} value={f}>{f}</option>)}
            </select>
            <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
              {n(form.total) > 0 && (
                <button onClick={() => setPagado(p => ({ ...p, monto: n(form.total) }))}
                  style={{ background: "none", border: `1px solid ${colors.border}`, borderRadius: 6,
                    padding: "4px 9px", fontSize: 11, color: colors.inkSoft, cursor: "pointer",
                    fontFamily: colors.font }}>
                  se pagó todo
                </button>
              )}
              <span style={{ fontSize: 11, color: n(pagado.monto) > n(form.total) ? colors.danger : colors.muted }}>
                {n(pagado.monto) > n(form.total)
                  ? "Es más que el total de la factura."
                  : n(form.total) > 0
                    ? `Queda debiendo $${fmt(Math.max(0, n(form.total) - n(pagado.monto)))}`
                    : "En blanco: a crédito, se paga después."}
              </span>
            </div>
          </div>
          {/* EL COMPROBANTE DE ESE PAGO (Hernán, 28/11/2026: «sí, agrega
              subir»): la transferencia o la foto del cheque. Va detrás en el
              expediente de la TR. */}
          {n(pagado.monto) > 0 && pagado.forma !== "nota de crédito" && (
            <label className="adjuntar-comprobante" style={{ display: "inline-flex", alignItems: "center", gap: 5, cursor: "pointer", marginTop: 7,
              fontSize: 11.5, color: pagado.archivo ? colors.ink : colors.inkSoft, border: `1px dashed ${colors.border}`, borderRadius: 7, padding: "5px 9px", background: "#fff" }}>
              📎 {pagado.archivo ? pagado.archivo.name : "Adjuntar el comprobante del pago (opcional)"}
              <input type="file" accept="image/*,application/pdf" style={{ display: "none" }}
                onChange={e => { const archivo = e.target.files?.[0] || null; e.target.value = ""; setPagado(p => ({ ...p, archivo })); }} />
            </label>
          )}
          {/* Y SI UNA PARTE SE PAGÓ CON UN VALE. No salió del banco: salió del
              crédito que este proveedor nos debía, y ese crédito deja de estar
              disponible por ese monto. Los dos pagos saldan la factura. */}
          {vales.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: 8, alignItems: "center", marginTop: 7 }}>
              <input type="number" step="0.01" value={conVale.monto}
                onChange={e => setConVale(v => ({ ...v, monto: e.target.value, nota_credito_id: v.nota_credito_id || vales[0].id }))}
                placeholder="0,00" style={{ ...mini, textAlign: "right" }} />
              <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                <span style={{ fontSize: 11.5, color: colors.inkSoft }}>con la nota de crédito</span>
                <select value={conVale.nota_credito_id || vales[0].id}
                  onChange={e => setConVale(v => ({ ...v, nota_credito_id: e.target.value }))}
                  style={{ ...mini, width: "auto", maxWidth: 260 }}>
                  {vales.map(v => (
                    <option key={v.id} value={v.id}>
                      {v.numero_factura || v.detalle || "sin número"} · quedan ${fmt(v.disponible)}
                    </option>
                  ))}
                </select>
                <button type="button" onClick={() => {
                  const elegido = vales.find(v => String(v.id) === String(conVale.nota_credito_id)) || vales[0];
                  const falta = Math.max(0, n(form.total) - n(pagado.monto));
                  setConVale({ nota_credito_id: elegido.id, monto: Math.min(elegido.disponible, falta || elegido.disponible) });
                }}
                  style={{ background: "none", border: `1px solid ${colors.border}`, borderRadius: 6,
                    padding: "4px 9px", fontSize: 11, color: colors.inkSoft, cursor: "pointer", fontFamily: colors.font }}>
                  usar el vale
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ¿SE LEYÓ BIEN? Antes de repartir nada entre rubros: un renglón que
          falta no se ve faltar, se ve como un dato. Cuadra, no cuadra o no se
          pudo comprobar, contra el XML del SRI si contestó —viene firmado— y
          si no contra la base impresa. Se calcula al pintar: cambia si alguien
          corrige un renglón a mano. */}
      {(items.length > 0 || paso) && (() => {
        const rev = revisionDeFactura({ items, p: form, comprobante: sri?.comprobante || null });
        const quedo = comoQuedo(rev);
        const tono = quedo === "cuadra" ? colors.success : quedo === "no-cuadra" ? colors.danger : colors.warning;
        return (
          <div style={{ borderLeft: `3px solid ${tono}`, background: colors.surface, padding: "7px 10px",
            marginBottom: 8, fontSize: 11.5, lineHeight: 1.5, color: quedo === "cuadra" ? colors.inkSoft : tono }}>
            {paso ? <span>{paso}</span> : (
              <>
                <strong>{DICHO[quedo]}</strong>{" "}
                {rev.conclusion}
                {rev.contra === "sri" && " · contra la base del XML autorizado por el SRI"}
                {rev.contra === "papel" && " · contra la base impresa"}
                {rev.contra === "papel-con-iva" && " · contra el total del papel, con su IVA"}
                {lectura?.vuelta != null && (
                  <span style={{ marginLeft: 6, opacity: 0.75 }}>
                    · {lectura.vuelta === 1 ? "cerró a la primera" : `necesitó ${lectura.vuelta} de ${lectura.vueltas || 3} vueltas`}
                  </span>
                )}
                {/* LA BASE Y EL IVA, COMO DICE EL PAPEL. La factura estaba
                    cargada con la base igual al total y sin IVA —así la
                    guarda caja chica—. Un toque la deja bien; se guarda con
                    el resto, al guardar. */}
                {rev.corregirBase && (n(form.subtotal_15) !== rev.corregirBase.subtotal_15 || n(form.iva) !== rev.corregirBase.iva) && (
                  <div className="corregir-base-iva" style={{ marginTop: 4, color: colors.inkSoft }}>
                    Esta factura estaba cargada con la base igual al total y sin IVA.{" "}
                    <button onClick={() => setForm(f => ({ ...f, ...rev.corregirBase }))}
                      style={{ background: "none", border: `1px solid ${colors.border}`, borderRadius: 6, padding: "2px 8px",
                        fontSize: 11, color: colors.brand, fontWeight: 600, cursor: "pointer", fontFamily: colors.font }}>
                      Dejar base ${fmt(rev.corregirBase.subtotal_15 || rev.corregirBase.subtotal_5)} e IVA ${fmt(rev.corregirBase.iva)}
                    </button>
                  </div>
                )}
                {rev.malos.map((m, i) => (
                  <div key={i} style={{ fontSize: 10.5 }}>
                    · {String(m.descripcion || "").slice(0, 60)}: cantidad × unitario da ${fmt(m.dice)} y el papel dice ${fmt(m.pero)}
                  </div>
                ))}
              </>
            )}
          </div>
        );
      })()}

      {/* LOS RENGLONES DE LA FACTURA, cada uno a su rubro.
          UNA FACTURA SIRVE A VARIOS CAPÍTULOS: la de ferretería trae cemento,
          varilla y alambre, y eso es albañilería, estructura e instalaciones.
          Repartir el total a ojo entre capítulos es inventar un dato; la
          factura ya dice qué trae y cuánto cuesta cada cosa.

          NOVA propone el rubro de cada renglón y acá se confirma. Lo que deja
          en blanco se elige a mano, que son dos segundos; lo que pone mal se
          corrige antes de guardar, que es cuando todavía se puede. */}
      {items.length > 0 && (
        <div style={{ background: colors.bg, borderRadius: colors.radiusMd, padding: 12, marginBottom: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
            <Sparkles size={14} color={colors.brand} />
            <div style={{ fontSize: 12, fontWeight: 600, color: colors.ink }}>
              NOVA leyó {items.length} {items.length === 1 ? "renglón" : "renglones"} en la factura
            </div>
            <button onClick={() => setItems([])}
              style={{ marginLeft: "auto", background: "none", border: "none", color: colors.muted,
                fontSize: 11, cursor: "pointer", fontFamily: colors.font }}>descartar</button>
          </div>

          {items.map((it, i) => (
            <div key={it.k} style={{ display: "grid", gridTemplateColumns: "1fr 80px 1.1fr", gap: 7,
              alignItems: "center", marginBottom: 5 }}>
              <div style={{ minWidth: 0, fontSize: 11.5, color: colors.ink, overflow: "hidden",
                textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={it.descripcion}>
                {it.descripcion}
                {it.cantidad ? <span style={{ color: colors.muted }}> · {it.cantidad} {it.unidad}</span> : null}
              </div>
              <input type="number" step="0.01" value={it.monto}
                onChange={e => setItems(xs => xs.map((x, j) => j === i ? { ...x, monto: e.target.value } : x))}
                style={{ ...mini, padding: "5px 7px", fontSize: 11.5, textAlign: "right" }} />
              {/* TODOS LOS DESTINOS, no solo los rubros del presupuesto.
                  Media factura no va a un rubro: va a una agrupación del
                  control, a una de las de afuera —logística, vivienda, gastos
                  de oficina— o a un capítulo entero cuando no se sabe cuánto
                  fue de cada rubro. Ofrecer solo los rubros obliga a elegir
                  mal o a no asignar, y las dos cosas terminan en el mismo
                  lugar: plata que no está donde pasó.

                  Y CADA RUBRO DICE CUÁNTO LE QUEDA. Asignar sin ver eso es
                  cómo un rubro se pasa de su presupuesto sin que nadie lo note
                  hasta el cierre del mes. */}
              {/* EN EL PRESUPUESTO AL COSTADO (Hernán, 12/12/2026): se toca el
                  renglón y después el rubro, el capítulo entero o la
                  agrupación. Salta solo al siguiente renglón sin destino. */}
              <DestinoEnElPresupuesto destino={it.destino ?? null} opciones={opcionesDeRubros} mini={mini}
                placeholder="¿a dónde va? Elegilo en el presupuesto"
                eligiendo={eligiendoEn?.tipo === "renglon" && eligiendoEn.k === it.k}
                onElegir={() => abrirParaElegir({ tipo: "renglon", k: it.k })}
                onQuitar={() => setItems(xs => xs.map((x, j) => j === i ? { ...x, destino: null } : x))} />
            </div>
          ))}

          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 8 }}>
            <Button variant="primary" size="sm"
              disabled={!items.some(x => x.destino)}
              onClick={() => {
                // EL IVA SE REPARTE, NO QUEDA COLGANDO.
                //
                // NOVA lee los renglones como están en el papel: sin IVA. El
                // total de la factura lo lleva. Así que alguien asignaba los
                // doce renglones, veía que no cerraba, y se quedaba con un
                // saldo sin asignar que no entendía — porque no era un renglón
                // que faltara: era el impuesto.
                //
                // Y el IVA es costo de la obra: el rubro costó lo que costó
                // con impuesto. Se reparte entre los destinos en la misma
                // proporción en que se repartió la base.
                //
                // Exacto al centavo: redondeando cada destino por su cuenta,
                // tres destinos podían sumar un centavo más que la factura.
                // Un renglón a un capítulo o a una agrupación entera va a sus
                // rubros, repartido por lo que presupuesta cada uno.
                setRepartos(sinOrdenesEnteras(sinTitulos(repartoDeRenglones(items, form.total), rubros), porAprobar));
              }}>
              Asignar {items.filter(x => x.destino).length} de {items.length}
            </Button>
            {/* QUE LA SUMA CUADRE. Si los renglones no dan el total de la
                factura, falta uno o sobra: el descuento, el transporte, o una
                línea que la foto cortó. Decirlo acá evita descubrirlo cuando ya
                no se puede comparar con el papel. */}
            {(() => {
              const suma = items.reduce((t, x) => t + n(x.monto), 0);
              const base = n(form.subtotal_0) + n(form.subtotal_5) + n(form.subtotal_15);
              const dif = Math.round((suma - base) * 100) / 100;
              // La base cargada era el total: los renglones cuadran con el IVA.
              const conIva = cuadraConIva(items, form);
              if (conIva) {
                return (
                  <span style={{ fontSize: 11, color: colors.success }}>
                    {`Los renglones suman $${fmt(suma)}; con el IVA del ${conIva.tasa}% dan los $${fmt(conIva.total)} de la factura. Al asignar se les reparte el IVA.`}
                  </span>
                );
              }
              return (
                <span style={{ fontSize: 11, color: Math.abs(dif) < 0.02 ? colors.success : colors.warning }}>
                  {Math.abs(dif) < 0.02
                    ? `Los renglones suman los $${fmt(suma)} de la base. Al asignar se les reparte el IVA hasta los $${fmt(n(form.total))} de la factura.`
                    : `Los renglones suman $${fmt(suma)} y la base es $${fmt(base)} — ${dif > 0 ? "sobran" : "faltan"} $${fmt(Math.abs(dif))}.`}
                </span>
              );
            })()}
          </div>
        </div>
      )}

      {/* Reparto. Por actividad es el camino normal; el rubro es la excepción. */}
      <div style={{ background: colors.bg, borderRadius: colors.radiusMd, padding: 12, marginBottom: 14 }}>
        <div style={{ display: "flex", alignItems: "center", marginBottom: 8 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: colors.ink }}>¿A dónde va?</div>
          {/* SI SOBRA, SE DICE QUE SOBRA. Decía «Faltan $-590,73», que nadie
              lee como "asignaste el doble". */}
          <div style={{ marginLeft: "auto", fontSize: 11, fontWeight: 600,
            color: sobra > 0 ? colors.danger : diferencia === 0 ? colors.success : colors.warning }}>
            {sobra > 0 ? `Sobran $${fmt(sobra)}: hay más asignado que el total`
              : diferencia === 0 ? "Cuadrado" : `Faltan $${fmt(Math.abs(diferencia))}`}
          </div>
        </div>

        {repartos.map((r, i) => {
          const act = r.tipo === "actividad" ? actividades.find(a => a.id === r.id) : null;
          const rubro = r.tipo === "rubro" ? rubros.find(x => x.id === r.id) : null;
          const partida = r.tipo === "linea" ? laPartida(r.id, ocs.ordenes, ocs.lineas) : null;
          return (
            <div key={`${r.tipo}-${r.id}`} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <div className={partida ? "partida-por-aprobar" : undefined}
                title={partida ? (partida.espera ? "La orden todavía no se aprobó: el gasto queda en ella y entra al control cuando se apruebe" : partida.porque) : undefined}
                style={{ flex: 1, minWidth: 0, fontSize: 12, color: colors.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                  ...(partida ? { background: partida.espera ? colors.warningSoft : colors.dangerSoft, borderRadius: 6, padding: "3px 7px",
                    boxShadow: `inset 3px 0 0 ${partida.espera ? colors.warning : colors.danger}` } : {}) }}>
                {partida ? (
                  <><span style={{ color: partida.espera ? colors.warning : colors.danger, fontWeight: 700, marginRight: 5 }}>
                    {partida.codigo} {partida.espera ? "por aprobar" : "· reasignar"}</span>{partida.texto}</>
                ) : act ? (
                  <><span style={{ color: colors.muted, marginRight: 5 }}>{act.codigo}</span>{act.nombre}</>
                ) : r.tipo === "capitulo" ? (
                  <><span style={{ color: colors.muted, marginRight: 5 }}>capítulo</span>{r.id}
                    <span style={{ color: colors.muted, fontSize: 10.5 }}> · sin repartir</span></>
                ) : (
                  <><span style={{ color: colors.muted, marginRight: 5 }}>rubro {rubro?.numero}</span>{rubro?.descripcion || "Rubro"}</>
                )}
              </div>
              {/* EL PORCENTAJE, al lado del monto. Una factura de mano de obra
                  casi nunca se reparte en cifras redondas: se reparte "mitad y
                  mitad" o "60 y 40". Escribir el % y que calcule el monto es
                  como se piensa, y evita la cuenta a mano que después no cuadra
                  con el total por un centavo. */}
              <input type="number" step="0.01"
                value={n(form.total) > 0 ? Math.round((n(r.monto) / n(form.total)) * 10000) / 100 : ""}
                onChange={e => {
                  const pct = Number(e.target.value) || 0;
                  const monto = Math.round(n(form.total) * pct) / 100;
                  setRepartos(rs => rs.map((x, j) => j === i ? { ...x, monto } : x));
                }}
                title="Qué porcentaje de la factura va acá"
                style={{ ...mini, width: 64, textAlign: "right" }} />
              <span style={{ fontSize: 11, color: colors.muted }}>%</span>
              <input type="number" value={r.monto} onChange={e => setRepartos(rs => rs.map((x, j) => j === i ? { ...x, monto: e.target.value } : x))}
                style={{ ...mini, width: 100, textAlign: "right" }} />
              <button onClick={() => setRepartos(rs => rs.filter((_, j) => j !== i))}
                style={{ background: colors.dangerSoft, border: "none", borderRadius: 6, padding: "6px 8px", color: colors.danger, cursor: "pointer", display: "flex" }}>
                <Trash2 size={12} />
              </button>
            </div>
          );
        })}

        {/* EN EL PRESUPUESTO AL COSTADO (Hernán, 12/12/2026). Antes eran
            dos listas —capítulo, después rubro—, otra para la agrupación
            entera, una lista del capítulo para marcar varios y un buscador
            escondido. Ahora se abre el presupuesto y se toca: un rubro se lleva
            lo que falta de la factura, otro toque lo saca; el capítulo entero
            o una agrupación se reparten entre sus rubros por lo que presupuesta
            cada uno, y una agrupación sin rubros —vivienda, logística— va
            entera. Marcar varios y después «Repartir entre N» o «a prorrata»
            sigue igual. */}
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", margin: "4px 0 8px" }}>
          <button type="button" className="elegir-reparto-en-el-presupuesto" aria-pressed={eligiendoEn?.tipo === "reparto"}
            disabled={!rubrosDelPanel.length && !actividades.length}
            onClick={() => (eligiendoEn?.tipo === "reparto" ? setEligiendoEn(null) : abrirParaElegir({ tipo: "reparto" }))}
            style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 6,
              fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: colors.font,
              background: eligiendoEn?.tipo === "reparto" ? colors.brandSoft : "#fff",
              border: `1px solid ${colors.brand}`, color: colors.brand }}>
            <PanelRight size={13} />
            {eligiendoEn?.tipo === "reparto" ? "Listo: cerrar el presupuesto"
              : repartos.length ? "Agregar o sacar en el presupuesto" : "Elegir en el presupuesto"}
          </button>
          {eligiendoEn?.tipo === "reparto" && (
            <span style={{ fontSize: 10.5, color: colors.muted }}>Tocá en el presupuesto: un rubro, un capítulo entero o una agrupación.</span>
          )}
        </div>

        {/* EN PARTES IGUALES. Una factura de mano de obra que cubre cuatro
            rubros se reparte en cuatro, y hacer esa división a mano termina en
            un total que no cuadra por un centavo. El último se queda con el
            resto, para que la suma dé exacta. */}
        {/* QUE SE VEA QUE ES UN BOTÓN Y QUE DIGA QUÉ VA A HACER.
            Era un rectángulo con borde gris y sin color, que es exactamente
            como se dibuja un botón apagado: se lee "no se puede", no "tocá
            acá". Y decía "repartir en partes iguales" sin decir entre cuántos
            ni cuánta plata, así que apretarlo era una apuesta. */}
        {repartos.length > 0 && n(form.total) > 0 && (
          <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 2, marginBottom: 6, flexWrap: "wrap" }}>
            <button onClick={() => {
                const cuantos = repartos.length;
                const parte = Math.floor((n(form.total) / cuantos) * 100) / 100;
                setRepartos(rs => rs.map((x, j) => ({
                  ...x,
                  monto: j === cuantos - 1
                    ? Math.round((n(form.total) - parte * (cuantos - 1)) * 100) / 100
                    : parte,
                })));
              }}
              style={{ background: colors.brand, border: "none", borderRadius: 6,
                padding: "6px 12px", fontSize: 12, fontWeight: 600, color: "#fff", cursor: "pointer",
                fontFamily: colors.font }}>
              Repartir ${fmt(n(form.total))} entre {repartos.length}
            </button>
            {/* A PRORRATA DE LO QUE PESA CADA UNO, que es distinto de en
                partes iguales. Si el capítulo tiene un rubro de $10.000 y otro
                de $500, repartir una factura mitad y mitad entre los dos hace
                que el chico aparezca al 300% y el grande al 5%. A prorrata cada
                uno se lleva lo que le toca por tamaño: es la única repartición
                que no exige inventar un dato que nadie tiene. */}
            {/* LO QUE YA ESTÁ EN UNA AGRUPACIÓN ENTERA NO SE VUELVE A REPARTIR.
                Este botón repartía el total de la factura entre los rubros
                marcados sin mirar la línea de la agrupación, que ya se lo
                había llevado todo: la factura quedaba asignada dos veces.
                Entre los rubros va lo que queda, exacto al centavo. */}
            <button onClick={() => setRepartos(rs => prorratearEntreRubros(rs, rubros, form.total))}
              style={{ background: "none", border: `1px solid ${colors.border}`, borderRadius: 6,
                padding: "6px 11px", fontSize: 11.5, color: colors.inkSoft, cursor: "pointer",
                fontFamily: colors.font }}>
              …o a prorrata de lo que pesa cada uno
            </button>
            <span style={{ fontSize: 10.5, color: colors.muted, flexBasis: "100%" }}>
              …o escribí el % de cada uno y el monto se calcula solo
            </span>
            {(() => {
              // Solo cuando conviven las dos cosas: rubros marcados y plata
              // cargada entera a una agrupación o a un capítulo.
              if (!repartos.some(r => r.tipo === "rubro")) return null;
              const queda = quedaParaLosRubros(repartos, form.total);
              const entero = Math.round((n(form.total) - queda) * 100) / 100;
              if (!entero) return null;
              return (
                <span style={{ fontSize: 10.5, flexBasis: "100%", lineHeight: 1.45,
                  color: queda ? colors.muted : colors.warning }}>
                  {queda
                    ? `A prorrata entre los rubros van los $${fmt(queda)} que quedan: los $${fmt(entero)} cargados a una agrupación sin rubros no se vuelven a repartir.`
                    : `No queda nada para prorratear entre los rubros: los $${fmt(entero)} ya están cargados a una agrupación sin rubros. Para repartirlos por rubro, quitá esa línea.`}
                </span>
              );
            })()}
          </div>
        )}

        <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
          <input value={nuevaActividad} onChange={e => setNuevaActividad(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter" && nuevaActividad.trim()) crearYAsignar(); }}
            placeholder="…o crear una agrupación nueva" style={{ ...mini, flex: 1 }} />
          <Button variant="outline" size="sm" onClick={crearYAsignar} disabled={!nuevaActividad.trim()}>
            <Plus size={12} /> Crear
          </Button>
        </div>

        {actividades.length === 0 && (
          <div style={{ fontSize: 11, color: colors.warning, marginTop: 6 }}>
            Esta obra todavía no tiene agrupaciones. Créala acá arriba, o agrúpalas de una con NOVA en la pestaña Agrupaciones.
          </div>
        )}

        {repartos.length === 0 && (
          <div style={{ fontSize: 11, color: colors.muted, marginTop: 6 }}>
            Si no asignas nada ahora, la factura queda en "por asignar" y no se cuenta en el control hasta que la asignes.
          </div>
        )}
      </div>

      {error && <div style={{ color: colors.danger, fontSize: 12, marginBottom: 10 }}>{error}</div>}

      <Button variant="primary" size="lg" style={{ width: "100%" }} onClick={guardar} disabled={guardando}>
        {guardando ? "Guardando..." : editando ? "Guardar cambios" : "Agregar factura"}
      </Button>
      </div>
      {alPresupuesto && (
        // Pegado arriba: la que scrollea es la ventana de la factura, y el
        // presupuesto se queda a la vista mientras se baja.
        <div className="presupuesto-al-costado" style={{ position: "sticky", top: 0, display: "flex",
          height: "calc(90vh - 40px)", flex: "0 0 320px", maxWidth: "100%" }}>
          <Presupuesto rubros={rubrosDelPanel} busca={buscaRubro} onBusca={setBuscaRubro}
            marcas={marcasDeLaFactura} debajo={debajoDeCadaRubro}
            eligiendo={textoDelPanel}
            elegido={itemEligiendo ? itemEligiendo.destino || null : null}
            onCerrar={() => setEligiendoEn(null)}
            onElegir={alTocarRubro} onElegirCapitulo={alTocarCapitulo}
            agrupaciones={agrupacionesDelPanel} onElegirAgrupacion={alTocarAgrupacion}
            porAprobar={porAprobar} onElegirPorAprobar={alTocarPorAprobar} marcasPorAprobar={marcasPorAprobar} />
        </div>
      )}
      </div>
    </Modal>
  );
}
