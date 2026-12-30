import { useState, useEffect, useRef, useMemo } from "react";
import { FileText, FileSpreadsheet, Plus, X, Check, Loader2 } from "lucide-react";
import Modal from "../../components/ui/Modal";
import Button from "../../components/ui/Button";
import { colors } from "../../theme/colors";
import { loadFromStorage } from "../../lib/storage";
import { listarLogos, subirLogo, borrarLogo, logoParaPDF } from "../../lib/logos";
import { money } from "../../lib/exportar";
import { FORMATOS, PLANTILLAS, NOTAS_COTIZAR, estructura, noCotizados, totalesDe, versionDe, pdfPresupuesto, excelPresupuesto } from "./documentoPresupuesto";
import { renglonesDe } from "./estructura.js";
import { leerCatalogo, guardarNota, retirarNota, leerPredeterminados, guardarPredeterminados, guardarEleccion } from "./datosExportacion";
import { ivaPorRubro } from "./ivaPorRubro";
import { parteEnEfectivo, renglonesDePago, marcaDelRubro, segunElEfectivo, efectivoApagado } from "./efectivoYFactura";
import { esOpcional, losQueSuman, losOpcionales, valorDeOpcionales, opcionalesDelDocumento } from "./opcionales";
import { segundoLogo, alElegirElPrimero } from "./logosDelMembrete";
import NotasExportacion from "./NotasExportacion";
import AnexoDeFotos from "./AnexoDeFotos";
import { compararVersiones, renglonesDeCambios, PROMPT_MEMORIA } from "./compararVersiones";
import { supabase } from "../../lib/supabase";
import { LECTURA, textoDeNova } from "../../lib/modelos";

// Sacar el presupuesto terminado: con qué plantilla, qué formato, qué logo,
// qué notas y quién firma.
//
// Todo eso vive en la base, no en el navegador: el catálogo de notas lo llena
// la oficina, lo predeterminado es de la oficina, y cada presupuesto guarda lo
// que eligió al exportarse —al volver a sacarlo sale igual, y la versión 2
// tiene su propia firma y sus propias notas—. La vista de la derecha muestra
// cómo va a salir antes de bajarlo.

const rgb = c => `rgb(${c.join(",")})`;

// Lo que vale cuando ni la oficina ni el presupuesto dijeron nada.
const DE_FABRICA = {
  plantilla: "minimalista", formato: "detallado", logo: "empresa", validez: "30 días", conIva: true,
  membrete: ["", "", ""], firma: { nombre: "", cargo: "" }, aceptacion: true,
};

export default function ExportarPresupuesto({ presupuesto, capitulos: capitulosDados, items: itemsDados, currentUser, onCerrar, onGuardado }) {
  // CON LA PARTE EN EFECTIVO APAGADA en el presupuesto, el documento sale todo
  // con factura, también en la vista previa (efectivoYFactura.js).
  const apagado = efectivoApagado(presupuesto);
  const segun = useMemo(() => (apagado
    ? segunElEfectivo({ exportacion: { conEfectivo: false } }, itemsDados || [], capitulosDados || [])
    : { items: itemsDados, capitulos: capitulosDados }), [apagado, itemsDados, capitulosDados]);
  const todosLosCapitulos = segun.capitulos, todosLosItems = segun.items;
  // LOS EXTRAS OPCIONALES NO SON DEL PRESUPUESTO (Hernán, 8/12/2026): son
  // capítulos que se le ofrecen al cliente, debajo del total y sin sumar. De
  // acá para abajo `capitulos` e `items` son solo los que suman: el documento,
  // sus totales, el resumen y las notas salen de ellos. Los opcionales van
  // aparte, y solo si se marca la casilla.
  const capitulos = useMemo(() => (todosLosCapitulos || []).filter(c => !esOpcional(c)), [todosLosCapitulos]);
  const items = useMemo(() => losQueSuman(todosLosItems, todosLosCapitulos), [todosLosItems, todosLosCapitulos]);
  const capitulosOpcionales = useMemo(() => (todosLosCapitulos || []).filter(esOpcional), [todosLosCapitulos]);
  const itemsOpcionales = useMemo(() => losOpcionales(todosLosItems, todosLosCapitulos), [todosLosItems, todosLosCapitulos]);
  // Sin marcar no salen: el cliente no los ve. Queda con el presupuesto, como
  // lo demás que se elige acá.
  const [conOpcionales, setConOpcionales] = useState(false);
  // El anexo con las fotos de lo cotizado (Hernán, 30/12/2026): de qué documentos salen —se guarda con el
  // presupuesto—, y las fotos ya emparejadas con sus rubros, que no se guardan: se sacan cada vez.
  const [anexoDe, setAnexoDe] = useState([]);
  const [fotos, setFotos] = useState(null);
  const [leyendoFotos, setLeyendoFotos] = useState(false);
  const empresa = loadFromStorage("foreman_empresa", {}) || {};
  const [cargado, setCargado] = useState(false);
  const [catalogo, setCatalogo] = useState([]);
  const [sinBase, setSinBase] = useState(false);
  const [plantilla, setPlantilla] = useState(DE_FABRICA.plantilla);
  const [formato, setFormato] = useState(DE_FABRICA.formato);
  const [logos, setLogos] = useState([]);
  const [logoSel, setLogoSel] = useState(DE_FABRICA.logo);
  // EL SEGUNDO LOGO, el de una colaboración (Hernán, 2/12/2026). "" es que no
  // hay. Es de este presupuesto y de ningún otro: no va con lo predeterminado
  // de la oficina, porque la colaboración es de una obra.
  const [logo2Sel, setLogo2Sel] = useState("");
  const [titulo, setTitulo] = useState(FORMATOS.detallado.titulo);
  const [tituloTocado, setTituloTocado] = useState(false);
  const [validez, setValidez] = useState(DE_FABRICA.validez);
  const [conIva, setConIva] = useState(true);
  // El IVA al final, como siempre, o en cada rubro: una columna con el IVA y
  // otra con el total con IVA. Es de este presupuesto, no de la oficina.
  const [ivaRubros, setIvaRubros] = useState(false);
  const [firma, setFirma] = useState(DE_FABRICA.firma);
  const [membrete, setMembrete] = useState(DE_FABRICA.membrete);
  const [aceptacion, setAceptacion] = useState(true);
  const [marcadas, setMarcadas] = useState([]);
  // Textos cambiados solo para este presupuesto, por id de nota.
  const [textos, setTextos] = useState({});
  const [particulares, setParticulares] = useState(presupuesto.notas || "");
  // El costo directo por m² va en las notas si hay área; se puede sacar para
  // un cliente al que no se le quiere mostrar.
  const [conM2, setConM2] = useState(true);
  // Las advertencias propias de cada rubro ("rubro aproximado", "falta estudio").
  const [notasRubro, setNotasRubro] = useState(true);
  // SI LAS NOTAS VAN O NO VAN.
  //
  // Un presupuesto que se manda al cliente lleva sus condiciones; el mismo
  // presupuesto que se imprime para la reunión interna, o el que se le pasa a
  // un contratista para que cotice un capítulo, no las necesita —y a veces no
  // las tiene que ver—. Destildar quince notas de a una para sacarlas, y
  // volver a tildarlas la vez siguiente, es trabajo que se hace mal.
  const [conNotas, setConNotas] = useState(true);
  // Las notas de rubro que NO salen en este documento. Se guardan las
  // excluidas y no las incluidas: una nota que se escribe mañana sale, que es
  // lo que uno espera al escribirla.
  const [notasFuera, setNotasFuera] = useState([]);
  // NUESTRO FORMATO O EL DEL CLIENTE.
  // Un presupuesto que llegó en el documento de un cliente trae sus propias
  // condiciones e instrucciones. Se le puede devolver con las suyas o con las
  // de la oficina: mismo cuadro y mismo diseño, cambian las notas.
  // notasCliente es null cuando el presupuesto no vino de un cliente.
  const [notasCliente, setNotasCliente] = useState(null);
  const [origenNotas, setOrigenNotas] = useState("nuestras");
  // EL RESUMEN GENERAL al inicio: cuánto suma cada capítulo. Va de entrada
  // en los dos formatos; null es "no lo tocaron", y se puede apagar.
  const [conResumen, setConResumen] = useState(null);
  // LA MEMORIA DE CAMBIOS, adelante del presupuesto.
  const [carta, setCarta] = useState("");
  const [conCarta, setConCarta] = useState(false);
  const [desdeId, setDesdeId] = useState("");
  const [otrasVersiones, setOtrasVersiones] = useState([]);
  const [redactando, setRedactando] = useState("");
  const [paraCotizar, setParaCotizar] = useState(NOTAS_COTIZAR.join("\n"));
  const [generando, setGenerando] = useState("");
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const archivoRef = useRef(null);
  const archivo2Ref = useRef(null);
  // El nombre del proyecto, para el pie de cada hoja: el presupuesto solo
  // guarda de cuál es.
  const [proyectoNombre, setProyectoNombre] = useState("");
  useEffect(() => {
    if (!presupuesto.lead_id) { setProyectoNombre(""); return; }
    supabase.from("leads").select("nombre").eq("id", presupuesto.lead_id).maybeSingle()
      .then(({ data }) => setProyectoNombre(data?.nombre || ""));
  }, [presupuesto.lead_id]);

  // Primero lo de fábrica, encima lo de la oficina, encima lo de este presupuesto.
  useEffect(() => {
    let vivo = true;
    (async () => {
      const [cat, pred, ls] = await Promise.all([leerCatalogo(), leerPredeterminados(), listarLogos()]);
      if (!vivo) return;
      const e = { ...DE_FABRICA, ...(pred || {}), ...(presupuesto.exportacion || {}) };
      setCatalogo(cat.notas); setSinBase(cat.sinBase); setLogos(ls);
      setPlantilla(PLANTILLAS[e.plantilla] ? e.plantilla : DE_FABRICA.plantilla);
      setFormato(FORMATOS[e.formato] ? e.formato : DE_FABRICA.formato);
      setLogoSel(e.logo || "empresa");
      if (e.titulo) { setTitulo(e.titulo); setTituloTocado(true); } else setTitulo(FORMATOS[FORMATOS[e.formato] ? e.formato : "detallado"].titulo);
      setValidez(e.validez ?? DE_FABRICA.validez);
      setConIva(e.conIva !== false);
      setFirma({ ...DE_FABRICA.firma, ...(e.firma || {}) });
      setMembrete([0, 1, 2].map(i => (e.membrete || [])[i] || ""));
      setAceptacion(e.aceptacion !== false);
      const propia = presupuesto.exportacion || {};
      setLogo2Sel(typeof propia.logo2 === "string" ? propia.logo2 : "");
      setIvaRubros(propia.ivaEnRubros === true);
      setConOpcionales(propia.conOpcionales === true);
      setAnexoDe(Array.isArray(propia.anexoDe) ? propia.anexoDe : []);
      setMarcadas(Array.isArray(propia.notas) ? propia.notas : cat.notas.filter(x => x.marcada && x.activa !== false).map(x => x.id));
      setTextos(propia.textos || {});
      if (propia.particulares != null) setParticulares(propia.particulares);
      if (propia.paraCotizar != null) setParaCotizar(propia.paraCotizar);
      if (propia.conM2 != null) setConM2(propia.conM2 !== false);
      if (propia.notasRubro != null) setNotasRubro(propia.notasRubro !== false);
      if (propia.conNotas != null) setConNotas(propia.conNotas !== false);
      if (Array.isArray(propia.notasFuera)) setNotasFuera(propia.notasFuera.map(String));
      if (propia.conResumen != null) setConResumen(propia.conResumen === true);
      if (propia.notasCliente != null) {
        setNotasCliente(String(propia.notasCliente));
        setOrigenNotas(propia.origenNotas === "cliente" ? "cliente" : "nuestras");
      }
      if (propia.carta != null) setCarta(propia.carta);
      if (propia.conCarta != null) setConCarta(propia.conCarta === true);
      if (propia.desdeId != null) setDesdeId(String(propia.desdeId || ""));
      setCargado(true);
    })();
    return () => { vivo = false; };
  }, [presupuesto.id]);

  const logo = logoSel === "ninguno" ? null : logos.find(l => l.id === logoSel) || logos[0] || null;
  const logo2 = segundoLogo(logo2Sel, logo, logos);
  // Los que salen en el documento, en orden. «Sin logo» arriba y uno elegido
  // de segundo es un logo solo: sale donde va siempre.
  const [logoA = null, logoB = null] = [logo, logo2].filter(Boolean);
  function elegirPrimero(id) {
    const n = alElegirElPrimero(id, { primero: logo?.id || "ninguno", segundo: logo2?.id || "" });
    setLogoSel(n.primero); setLogo2Sel(n.segundo);
  }
  const { version } = versionDe(presupuesto.nombre);

  function elegirFormato(f) {
    setFormato(f);
    if (!tituloTocado) setTitulo(FORMATOS[f].titulo);
  }
  function cambiarFirma(campo, valor) { setFirma(f => ({ ...f, [campo]: valor })); }
  function cambiarMembrete(i, valor) { setMembrete(m => m.map((x, k) => (k === i ? valor : x))); }
  function alternarNota(id) { setMarcadas(m => (m.includes(id) ? m.filter(x => x !== id) : [...m, id])); }
  function textoDoc(id, valor) {
    setTextos(t => { const n = { ...t }; if (valor == null) delete n[id]; else n[id] = valor; return n; });
  }

  // ── El catálogo, para toda la oficina ──
  async function guardarEnCatalogo(nota) {
    const r = await guardarNota(nota, currentUser?.id);
    if (r.error) return "No se pudo guardar la nota: " + r.error;
    setCatalogo(c => c.map(x => (x.id === nota.id ? r : x)));
    return null;
  }
  async function retirar(id) {
    const e = await retirarNota(id);
    if (e) return "No se pudo retirar: " + e;
    setCatalogo(c => c.map(x => (x.id === id ? { ...x, activa: false } : x)));
    setMarcadas(m => m.filter(x => x !== id));
    return null;
  }
  async function agregarNota({ grupo, texto, marcada }) {
    const orden = 10 + Math.max(0, ...catalogo.filter(x => x.grupo === grupo).map(x => x.orden || 0));
    const r = await guardarNota({ grupo, texto, marcada, orden }, currentUser?.id);
    if (r.error) return "No se pudo agregar la nota: " + r.error;
    setCatalogo(c => [...c, r]);
    setMarcadas(m => [...m, r.id]);          // la que se agrega, va en este presupuesto
    return null;
  }

  // Lo que se guarda como predeterminado de la oficina: cómo sale un
  // presupuesto, no qué dice uno en particular.
  async function guardarComoPredeterminado() {
    setError(""); setAviso("");
    const e = await guardarPredeterminados({ plantilla, formato, logo: logoSel, validez, conIva, membrete, firma, aceptacion }, currentUser?.id);
    if (e) setError(/relation|schema cache|does not exist/i.test(e) ? "Falta correr la migración 026 en Supabase para guardar lo predeterminado." : "No se pudo guardar: " + e);
    else setAviso("Guardado: así saldrán los presupuestos nuevos de la oficina.");
  }

  const eleccion = () => ({
    plantilla, formato, logo: logoSel, titulo: tituloTocado ? titulo : null, validez, conIva, membrete, firma, aceptacion,
    notas: marcadas, textos, particulares, paraCotizar, conM2, notasRubro, conNotas, notasFuera,
    carta, conCarta, desdeId,
    ...(logo2Sel ? { logo2: logo2Sel } : {}),
    ...(ivaRubros ? { ivaEnRubros: true } : {}),
    // Si la parte en efectivo está prendida o apagada se elige en el
    // presupuesto, no acá: se guarda como venía.
    ...(typeof presupuesto.exportacion?.conEfectivo === "boolean" ? { conEfectivo: presupuesto.exportacion.conEfectivo } : {}),
    ...(conOpcionales ? { conOpcionales: true } : {}),
    ...(anexoDe.length ? { anexoDe } : {}),
    ...(notasCliente != null ? { notasCliente, origenNotas } : {}),
    ...(conResumen != null ? { conResumen } : {}),
  });
  // Lo que salió en el documento queda con el presupuesto.
  async function recordarEleccion() {
    const e = eleccion();
    const err = await guardarEleccion(presupuesto.id, e);
    if (!err) onGuardado?.(e);
    return err;
  }

  // Lo que se llena acá se guarda solo, sin botón: se llenaba el título, las
  // notas y el pie de firma, se cerraba la pantalla y volvía todo atrás porque
  // solo se guardaba al generar el documento.
  const [guardado, setGuardado] = useState("");
  const loGuardado = useRef(null);
  useEffect(() => {
    if (!cargado) return;
    const e = eleccion();
    const texto = JSON.stringify(e);
    if (loGuardado.current === null) { loGuardado.current = texto; return; }   // lo recién leído no se reescribe
    if (loGuardado.current === texto) return;
    setGuardado("guardando");
    const t = setTimeout(async () => {
      const err = await guardarEleccion(presupuesto.id, e);
      if (err) {
        setGuardado("error");
        setError(/column|schema cache|does not exist/i.test(err)
          ? "Falta correr la migración 026 en Supabase: por ahora esto no se guarda y se pierde al cerrar."
          : "No se pudo guardar: " + err);
        return;
      }
      loGuardado.current = texto;
      onGuardado?.(e);
      setGuardado("guardado");
    }, 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line
  }, [cargado, plantilla, formato, logoSel, logo2Sel, titulo, tituloTocado, validez, conIva, ivaRubros, conOpcionales, anexoDe, membrete, firma, aceptacion, marcadas, textos, particulares, paraCotizar, conM2, notasRubro, conNotas, notasFuera, carta, conCarta, desdeId, notasCliente, origenNotas, conResumen]);

  async function nuevoLogo(e, cual = "primero") {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const nombre = window.prompt("¿De quién es este logo?", file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "));
    if (nombre === null) return;
    setSubiendo(true); setError("");
    const r = await subirLogo(file, nombre);
    setSubiendo(false);
    if (r.error) { setError(r.error); return; }
    setLogos(await listarLogos());
    if (cual === "segundo") setLogo2Sel(r.id); else setLogoSel(r.id);
  }

  async function quitarLogo(l) {
    if (!window.confirm(`¿Quitar el logo "${l.nombre}"? Los documentos que ya se bajaron no cambian.`)) return;
    const e = await borrarLogo(l.ruta);
    if (e) { setError(e.message); return; }
    if (logoSel === l.id) setLogoSel("empresa");
    if (logo2Sel === l.id) setLogo2Sel("");
    setLogos(await listarLogos());
  }

  // LAS OTRAS VERSIONES DE ESTE MISMO PRESUPUESTO.
  //
  // Se reconocen por el nombre: "Tababela (TCC)" y "Tababela (TCC) (v2)" son
  // el mismo presupuesto. Es con lo que ya se las numera en toda la app.
  useEffect(() => {
    const { base } = versionDe(presupuesto.nombre);
    supabase.from("presupuestos").select("id,nombre,total,created_at").order("id")
      .then(({ data }) => {
        setOtrasVersiones((data || [])
          .filter(p => p.id !== presupuesto.id && versionDe(p.nombre).base === base)
          .map(p => ({ ...p, version: versionDe(p.nombre).version })));
      });
  }, [presupuesto.id, presupuesto.nombre]);

  async function redactarCarta() {
    if (!desdeId) return;
    setRedactando("Buscando los cambios…");
    const { data: antes } = await supabase.from("presupuesto_items")
      .select("id,rubro_id,capitulo,descripcion,unidad,cantidad,precio_unitario,total")
      .eq("presupuesto_id", desdeId);
    const dif = compararVersiones(antes || [], items);
    if (dif.sinCambios) {
      setRedactando("");
      setCarta("Esta versión no tiene cambios de rubros ni de precios contra la anterior.");
      return;
    }
    const cuentas = renglonesDeCambios(dif, v => `$${money(v)}`);
    setRedactando("NOVA está redactando…");
    try {
      const r = await fetch("/api/nova", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: LECTURA, max_tokens: 1200, system: PROMPT_MEMORIA,
          messages: [{ role: "user", content: `Presupuesto: ${versionDe(presupuesto.nombre).base}\nCliente: ${presupuesto.cliente_nombre || ""}\n\n${cuentas}` }] }),
      });
      const d = await r.json();
      const texto = (textoDeNova(d) || "").trim();
      // SI NOVA NO CONTESTA, LA CUENTA YA ESTÁ HECHA. Una carta que no sale
      // porque el modelo no respondió es una carta que se termina escribiendo
      // a mano a las once de la noche.
      setCarta(texto || cuentas);
    } catch {
      setCarta(cuentas);
    }
    setConCarta(true);
    setRedactando("");
  }

  // Las notas en el orden del catálogo, y después las de este presupuesto.
  const lineas = t => String(t || "").split(/\n+/).map(x => x.trim()).filter(Boolean);
  const area = Number(presupuesto.area_m2) || 0;
  const costoDirecto = totalesDe(items, presupuesto).subtotal;
  // ¿Hay una parte en efectivo? Con ella el IVA no puede ir en cada rubro.
  const conEfectivo = parteEnEfectivo(items, capitulos).hay;
  const porM2 = area > 0 && costoDirecto > 0 ? costoDirecto / area : 0;
  const fmtM = v => (Number(v) || 0).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const notaM2 = porM2 ? `Valor referencial del costo directo: $${fmtM(porM2)} por m², sobre un área de ${area.toLocaleString("es-EC", { maximumFractionDigits: 2 })} m², antes de honorarios e IVA.` : null;
  const delCliente = notasCliente != null && origenNotas === "cliente";
  const resumen = conResumen ?? true;
  const notas = formato === "cotizar"
    ? lineas(paraCotizar)
    : !conNotas
        ? []
        // En el formato del cliente salen sus notas y nada más: ni las de la
        // oficina ni el costo por m², que su documento no traía.
        : delCliente ? lineas(notasCliente)
        : [...catalogo.filter(x => marcadas.includes(x.id)).map(x => textos[x.id] ?? x.texto), ...lineas(particulares), ...(conM2 && notaM2 ? [notaM2] : [])];

  // Los extras opcionales que salen en el documento: ninguno si no se marcó.
  const opcionales = conOpcionales && itemsOpcionales.length ? { capitulos: capitulosOpcionales, items: itemsOpcionales } : null;
  const valorOpcionales = itemsOpcionales.length ? valorDeOpcionales(itemsOpcionales, capitulosOpcionales, presupuesto, conIva) : null;
  const opciones = { presupuesto, capitulos, items, formato, plantilla, empresa, titulo, validez, conIva, ivaEnRubros: ivaRubros, notas, firma, aceptacion, membrete, notasRubro, notasFuera, resumen, proyecto: proyectoNombre,
    // Al que cotiza no se le cuenta qué negoció el cliente en la versión
    // anterior: es información de la otra mesa.
    carta: conCarta && formato !== "cotizar" ? carta : "",
    opcionales };
  // Los rubros que tienen nota propia, para elegir una por una cuáles salen.
  // Los de "NO COTIZA" no: su nota no va debajo del rubro, va al pie con el porqué.
  const sinCotizar = noCotizados({ capitulos, items });
  const idsSinCotizar = new Set(sinCotizar.map(r => r.id));
  const conNota = items.filter(i => String(i.nota || "").trim() && !idsSinCotizar.has(i.id));
  const conNotaPropia = conNota.length;
  const notaSale = i => notasRubro && !notasFuera.includes(String(i.id));
  const notasQueSalen = conNota.filter(notaSale).length;
  const nombreArchivo = ext => {
    const { base } = versionDe(presupuesto.nombre);
    return `${(base || "Presupuesto").replace(/[^\w\sáéíóúñÁÉÍÓÚÑ-]/g, "").trim()} - ${FORMATOS[formato].label} v${version}.${ext}`;
  };

  // Los logos listos para el documento. Si uno no carga, el documento sale
  // con lo que haya antes que no salir, y se dice cuál faltó.
  async function imagenesDeLosLogos(documento) {
    const [imagen, imagen2] = await Promise.all([logoA, logoB].map(l => (l ? logoParaPDF(l.url) : null)));
    if (!logoB) { if (logoA && !imagen) setError(`El logo no cargó: el ${documento} salió sin logo.`); }
    else if (!imagen && !imagen2) setError(`Los logos no cargaron: el ${documento} salió sin logo.`);
    else if (!imagen) setError(`El primer logo no cargó: el ${documento} salió solo con el segundo.`);
    else if (!imagen2) setError(`El segundo logo no cargó: el ${documento} salió solo con el primero.`);
    return { logo: imagen, logo2: imagen2 };
  }

  async function bajarPDF() {
    setGenerando("pdf"); setError("");
    try {
      const doc = await pdfPresupuesto({ ...opciones, fotos, ...(await imagenesDeLosLogos("PDF")) });
      doc.save(nombreArchivo("pdf"));
      recordarEleccion();
    } catch (e) {
      setError("No se pudo armar el PDF: " + e.message);
    } finally { setGenerando(""); }
  }

  async function bajarExcel() {
    setGenerando("excel"); setError("");
    try {
      const blob = await excelPresupuesto({ ...opciones, ...(await imagenesDeLosLogos("Excel")) });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = nombreArchivo("xlsx"); a.click();
      recordarEleccion();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (e) {
      setError("No se pudo armar el Excel: " + e.message);
    } finally { setGenerando(""); }
  }

  const campo = { width: "100%", boxSizing: "border-box", background: colors.bg, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: "8px 10px", fontSize: 12, fontFamily: colors.font, color: colors.ink, outline: "none" };
  const etiqueta = { fontSize: 10, color: colors.muted, fontWeight: 600, letterSpacing: 0.4, marginBottom: 6 };
  const tarjeta = activa => ({ textAlign: "left", cursor: "pointer", fontFamily: colors.font, borderRadius: colors.radiusMd, padding: "8px 10px",
    border: `1.5px solid ${activa ? colors.ink : colors.border}`, background: activa ? colors.neutralSoft : colors.surface });
  const seccion = { paddingTop: 14, borderTop: `1px solid ${colors.border}` };

  return (
    <Modal onClose={onCerrar} maxWidth={960}>
      <div style={{ display: "flex", alignItems: "center", marginBottom: 14 }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 700, color: colors.ink }}>Exportar presupuesto</div>
          <div style={{ fontSize: 12, color: colors.muted }}>{presupuesto.nombre} · {presupuesto.cliente_nombre} · Versión {version}</div>
        </div>
        {/* Se guarda solo: acá se ve cuándo. */}
        <span style={{ marginLeft: 14, fontSize: 11, color: guardado === "error" ? colors.danger : colors.muted, whiteSpace: "nowrap" }}>
          {guardado === "guardando" ? "Guardando…" : guardado === "guardado" ? "✓ Guardado en este presupuesto" : guardado === "error" ? "No se guardó" : ""}
        </span>
        <button onClick={onCerrar} style={{ marginLeft: "auto", background: "none", border: "none", color: colors.muted, cursor: "pointer", display: "flex" }}><X size={18} /></button>
      </div>

      {!cargado ? (
        <div style={{ padding: "40px 0", textAlign: "center", color: colors.muted, fontSize: 13 }}><Loader2 size={16} /> Cargando notas y datos de la oficina…</div>
      ) : (
      <div className="exportar-pres">
        <div style={{ display: "grid", gap: 14, alignContent: "start", minWidth: 0 }}>
          {/* ── Diseño ── */}
          <div>
            <div style={etiqueta}>PLANTILLA</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 6 }}>
              {Object.entries(PLANTILLAS).map(([id, p]) => (
                <button key={id} onClick={() => setPlantilla(id)} style={tarjeta(plantilla === id)} title={p.ayuda}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ width: 14, height: 14, borderRadius: 3, background: rgb(p.cabeceraFondo || p.primario), border: `2px solid ${rgb(p.acento)}` }} />
                    <span style={{ fontSize: 13, fontWeight: 600, color: colors.ink, fontFamily: p.fuenteTitulo === "times" ? "Georgia, 'Times New Roman', serif" : colors.font }}>{p.label}</span>
                  </div>
                  <div style={{ fontSize: 10.5, color: colors.muted, marginTop: 3, lineHeight: 1.35 }}>{p.ayuda}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div style={etiqueta}>FORMATO</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 6 }}>
              {Object.entries(FORMATOS).map(([id, f]) => (
                <button key={id} onClick={() => elegirFormato(id)} style={tarjeta(formato === id)} title={f.ayuda}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: colors.ink }}>{f.label}</div>
                  <div style={{ fontSize: 10.5, color: colors.muted, marginTop: 2, lineHeight: 1.35 }}>{f.ayuda}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div style={etiqueta}>LOGO</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(104px, 1fr))", gap: 6 }}>
              {logos.map(l => (
                <div key={l.id} style={{ position: "relative" }}>
                  <button className="primer-logo" onClick={() => elegirPrimero(l.id)} title={l.nombre}
                    style={{ width: "100%", height: 62, cursor: "pointer", borderRadius: colors.radiusMd, padding: 6, background: "#fff",
                      border: `1.5px solid ${logo?.id === l.id ? colors.ink : colors.border}`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4 }}>
                    <img src={l.url} alt={l.nombre} style={{ maxWidth: "100%", maxHeight: 30, objectFit: "contain" }} />
                    <span style={{ fontSize: 9, color: colors.muted, maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l.nombre}</span>
                  </button>
                  {logo?.id === l.id && <span style={{ position: "absolute", top: 4, left: 4, background: colors.ink, color: "#fff", borderRadius: 10, width: 16, height: 16, display: "flex", alignItems: "center", justifyContent: "center" }}><Check size={10} /></span>}
                  {l.ruta && (
                    <button onClick={() => quitarLogo(l)} title="Quitar este logo"
                      style={{ position: "absolute", top: 3, right: 3, background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: 10, width: 18, height: 18, cursor: "pointer", color: colors.muted, display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}>
                      <X size={10} />
                    </button>
                  )}
                </div>
              ))}
              <button onClick={() => setLogoSel("ninguno")}
                style={{ height: 62, cursor: "pointer", borderRadius: colors.radiusMd, fontFamily: colors.font, fontSize: 11, color: colors.inkSoft, background: colors.surface,
                  border: `1.5px solid ${logoSel === "ninguno" ? colors.ink : colors.border}` }}>
                Sin logo
              </button>
              <button onClick={() => archivoRef.current?.click()} disabled={subiendo}
                style={{ height: 62, cursor: "pointer", borderRadius: colors.radiusMd, fontFamily: colors.font, fontSize: 11, color: colors.inkSoft, background: colors.surface,
                  border: `1.5px dashed ${colors.border}`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3 }}>
                {subiendo ? <Loader2 size={14} /> : <Plus size={14} />} {subiendo ? "Subiendo…" : "Subir otro"}
              </button>
              <input ref={archivoRef} type="file" accept="image/*" onChange={nuevoLogo} style={{ display: "none" }} />
            </div>
          </div>

          <div>
            <div style={etiqueta}>SEGUNDO LOGO <span style={{ fontWeight: 400 }}>· opcional, para una colaboración</span></div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(104px, 1fr))", gap: 6 }}>
              <button className="sin-segundo-logo" onClick={() => setLogo2Sel("")}
                style={{ height: 62, cursor: "pointer", borderRadius: colors.radiusMd, fontFamily: colors.font, fontSize: 11, color: colors.inkSoft, background: colors.surface,
                  border: `1.5px solid ${!logo2 ? colors.ink : colors.border}` }}>
                Ninguno
              </button>
              {logos.filter(l => l.id !== logo?.id).map(l => (
                <div key={l.id} style={{ position: "relative" }}>
                  <button className="segundo-logo" onClick={() => setLogo2Sel(l.id)} title={l.nombre}
                    style={{ width: "100%", height: 62, cursor: "pointer", borderRadius: colors.radiusMd, padding: 6, background: "#fff",
                      border: `1.5px solid ${logo2?.id === l.id ? colors.ink : colors.border}`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4 }}>
                    <img src={l.url} alt={l.nombre} style={{ maxWidth: "100%", maxHeight: 30, objectFit: "contain" }} />
                    <span style={{ fontSize: 9, color: colors.muted, maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l.nombre}</span>
                  </button>
                  {logo2?.id === l.id && <span style={{ position: "absolute", top: 4, left: 4, background: colors.ink, color: "#fff", borderRadius: 10, width: 16, height: 16, display: "flex", alignItems: "center", justifyContent: "center" }}><Check size={10} /></span>}
                </div>
              ))}
              <button className="subir-segundo-logo" onClick={() => archivo2Ref.current?.click()} disabled={subiendo}
                style={{ height: 62, cursor: "pointer", borderRadius: colors.radiusMd, fontFamily: colors.font, fontSize: 11, color: colors.inkSoft, background: colors.surface,
                  border: `1.5px dashed ${colors.border}`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3 }}>
                {subiendo ? <Loader2 size={14} /> : <Plus size={14} />} {subiendo ? "Subiendo…" : "Subir otro"}
              </button>
              <input ref={archivo2Ref} type="file" accept="image/*" onChange={e => nuevoLogo(e, "segundo")} style={{ display: "none" }} />
            </div>
            <div style={{ fontSize: 10.5, color: colors.muted, marginTop: 6, lineHeight: 1.4 }}>
              Va al lado del primero, en el PDF y en el Excel. Vale solo para este presupuesto.
            </div>
          </div>

          <div>
            <div style={etiqueta}>TEXTO JUNTO AL LOGO <span style={{ fontWeight: 400 }}>· opcional</span></div>
            <div style={{ display: "grid", gap: 6 }}>
              {[["Nombre (ej. HCA Studio)", true], ["Dirección o ciudad", false], ["Teléfono, correo o web", false]].map(([ph, fuerte], i) => (
                <input key={i} value={membrete[i] || ""} onChange={e => cambiarMembrete(i, e.target.value)} placeholder={ph}
                  style={{ ...campo, fontWeight: fuerte ? 600 : 400 }} />
              ))}
            </div>
          </div>

          {/* ── Datos ── */}
          <div style={{ ...seccion, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10 }}>
            <div>
              <div style={etiqueta}>TÍTULO DEL DOCUMENTO</div>
              <input value={titulo} onChange={e => { setTitulo(e.target.value); setTituloTocado(true); }} style={campo} />
            </div>
            {formato !== "cotizar" && (
              <div>
                <div style={etiqueta}>VALIDEZ DE LA OFERTA</div>
                <input value={validez} onChange={e => setValidez(e.target.value)} placeholder="30 días" style={campo} />
              </div>
            )}
            <div>
              <div style={etiqueta}>IVA</div>
              <div style={{ display: "inline-flex", gap: 3, background: colors.neutralSoft, borderRadius: colors.radiusSm, padding: 3 }}>
                {/* Tres maneras de presentarlo. El total del presupuesto es
                    el mismo con el IVA al final o en cada rubro. */}
                {/* CON UNA PARTE EN EFECTIVO TAMBIÉN (Hernán, 9/12/2026: «¿se perdió la
                    opción de poner IVA en cada rubro?»): cada rubro dice lo suyo en
                    efectivo y su IVA es el de lo que le queda con factura. */}
                {[["final", "IVA al final"], ["rubros", "IVA en cada rubro"], ["sin", "Sin IVA"]].map(([v, l]) => {
                  const elegido = (!conIva ? "sin" : ivaRubros ? "rubros" : "final") === v;
                  return (
                    <button key={v} aria-pressed={elegido} onClick={() => { setConIva(v !== "sin"); if (v !== "sin") setIvaRubros(v === "rubros"); }}
                      style={{ padding: "5px 12px", borderRadius: 6, border: "none", cursor: "pointer", fontFamily: colors.font, fontSize: 12, fontWeight: 600,
                        background: elegido ? colors.surface : "transparent", color: elegido ? colors.ink : colors.inkSoft }}>{l}</button>
                  );
                })}
              </div>
              {conEfectivo && conIva && formato !== "cotizar" && (
                <div className="iva-con-efectivo" style={{ fontSize: 11, color: colors.inkSoft, marginTop: 5 }}>
                  {ivaRubros
                    ? "Este presupuesto tiene una parte en efectivo: cada rubro dice cuánto va en efectivo, y su IVA es solo el de lo que va con factura."
                    : "Este presupuesto tiene una parte en efectivo, sin IVA: el IVA va solo sobre lo que va con factura."}
                </div>
              )}
              {conIva && ivaRubros && !conEfectivo && formato !== "cotizar" && (
                <div style={{ fontSize: 11, color: colors.inkSoft, marginTop: 5 }}>
                  Cada rubro lleva su IVA y su total con IVA. El total es el mismo.
                </div>
              )}
            </div>
          </div>

          {/* ── Extras opcionales: salen debajo del total solo si se marca ── */}
          {valorOpcionales && (
            <div style={seccion} className="exportar-opcionales">
              <div style={etiqueta}>EXTRAS OPCIONALES</div>
              <label style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 12,
                color: conOpcionales ? colors.ink : colors.muted, background: colors.bg, borderRadius: colors.radiusSm,
                padding: "7px 9px", cursor: "pointer", lineHeight: 1.4 }}>
                <input type="checkbox" className="incluir-opcionales" checked={conOpcionales} onChange={e => setConOpcionales(e.target.checked)} style={{ marginTop: 2 }} />
                <span>
                  <strong>Incluir los extras opcionales</strong> — {capitulosOpcionales.filter(c => itemsOpcionales.some(i => i.capitulo === c.nombre)).length === 1 ? "1 capítulo" : `${capitulosOpcionales.filter(c => itemsOpcionales.some(i => i.capitulo === c.nombre)).length} capítulos`}
                  {formato !== "cotizar" && <>, que sumarían $ {money(valorOpcionales.total)}{conIva ? "" : " sin IVA"}</>}.{" "}
                  {conOpcionales
                    ? "Salen debajo del total, con su valor aparte: el total del presupuesto no los cuenta."
                    : "Sin marcar, el documento no los muestra."}
                </span>
              </label>
            </div>
          )}

          {/* ── Anexo: las fotos de la cotización, sin precios ── */}
          <AnexoDeFotos presupuestoId={presupuesto.id} items={todosLosItems} elegidos={anexoDe} onElegir={setAnexoDe}
            onFotos={setFotos} onLeyendo={setLeyendoFotos} noSale={formato === "cotizar"} seccion={seccion} etiqueta={etiqueta} />

          {/* ── Firma ── */}
          <div style={seccion}>
            <div style={etiqueta}>PIE DE FIRMA</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 8 }}>
              <input value={firma.nombre || ""} onChange={e => cambiarFirma("nombre", e.target.value)} placeholder="Nombre de quien firma (Arq. …)" style={campo} />
              <input value={firma.cargo || ""} onChange={e => cambiarFirma("cargo", e.target.value)} placeholder="Cargo (Director, Gerente de proyecto…)" style={campo} />
            </div>
            {formato !== "cotizar" && (
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: colors.inkSoft, marginTop: 8, cursor: "pointer" }}>
                <input type="checkbox" checked={aceptacion} onChange={e => setAceptacion(e.target.checked)} />
                Espacio para la firma de aceptación del cliente
              </label>
            )}
          </div>

          {/* ── Notas ── */}
          <div style={seccion}>
            {formato === "cotizar" ? (
              <>
                <div style={etiqueta}>INDICACIONES PARA QUIEN COTIZA</div>
                <textarea value={paraCotizar} onChange={e => setParaCotizar(e.target.value)} rows={3} style={{ ...campo, resize: "vertical", lineHeight: 1.5 }} />
                <div style={{ fontSize: 11, color: colors.muted, marginTop: 4 }}>Una por línea: cada línea sale numerada.</div>
              </>
            ) : (
              <>
                {/* LA MEMORIA DE CAMBIOS.
                    Una versión nueva se manda con una frase —"ajustamos
                    algunos rubros"— y el cliente se pasa la tarde cruzando dos
                    PDF de ciento ochenta renglones. Lo que encuentra así es el
                    precio que subió, no por qué subió, y la conversación
                    empieza mal. */}
                {otrasVersiones.length > 0 && (
                  <>
                    <div style={{ ...etiqueta, display: "flex", justifyContent: "space-between" }}>
                      <span>MEMORIA DE CAMBIOS</span>
                      <span style={{ fontWeight: 400 }}>{conCarta && carta.trim() ? "va adelante del cuadro" : "no va"}</span>
                    </div>
                    <div style={{ background: colors.bg, borderRadius: colors.radiusSm, padding: "8px 9px", marginBottom: 12 }}>
                      <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginBottom: 7 }}>
                        <span style={{ fontSize: 11.5, color: colors.inkSoft }}>Contra la versión</span>
                        <select value={desdeId} onChange={e => setDesdeId(e.target.value)}
                          style={{ ...campo, width: "auto", flex: 1, minWidth: 150, padding: "5px 7px", fontSize: 12 }}>
                          <option value="">Elegir…</option>
                          {otrasVersiones.map(v => (
                            <option key={v.id} value={v.id}>v{v.version} · {money(v.total)}</option>
                          ))}
                        </select>
                        <Button variant="outline" size="sm" disabled={!desdeId || !!redactando} onClick={redactarCarta}>
                          {redactando ? <Loader2 size={12} /> : null} {redactando || (carta.trim() ? "Rehacer" : "Redactar con NOVA")}
                        </Button>
                      </div>
                      <textarea value={carta} onChange={e => setCarta(e.target.value)} rows={carta ? 9 : 3}
                        placeholder="NOVA lista los cambios entre las dos versiones. Se puede corregir y agregarle lo que haga falta: lo que sale es esto."
                        style={{ ...campo, resize: "vertical", lineHeight: 1.5, fontSize: 12 }} />
                      <label style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 12,
                        color: conCarta ? colors.ink : colors.muted, cursor: "pointer", lineHeight: 1.4, marginTop: 7 }}>
                        <input type="checkbox" checked={conCarta} onChange={e => setConCarta(e.target.checked)} style={{ marginTop: 2 }} />
                        <span><strong>Que vaya adelante del presupuesto</strong> — antes del cuadro de rubros, que es donde se lee antes que el número.</span>
                      </label>
                      <div style={{ fontSize: 10.5, color: colors.muted, marginTop: 5, lineHeight: 1.45 }}>
                        Sale como lista: un renglón por cambio. Los títulos EN MAYÚSCULAS separan, los renglones que
                        empiezan con guión son los cambios y la línea que empieza con TOTAL va resaltada.
                        Los montos los calcula FOREMAN de los dos presupuestos; NOVA solo los pone en palabras.
                        {formato === "cotizar" ? " En el formato para cotizar no sale: al que cotiza no se le cuenta qué negoció el cliente." : ""}
                      </div>
                    </div>
                  </>
                )}

                {notasCliente != null && (
                  <>
                    <div style={etiqueta}>FORMATO</div>
                    <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
                      {[["nuestras", "Nuestro formato"], ["cliente", "Formato del cliente"]].map(([v, t]) => (
                        <button key={v} onClick={() => setOrigenNotas(v)}
                          style={{ flex: 1, padding: "7px 10px", borderRadius: colors.radiusSm, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: colors.font,
                            border: `1.5px solid ${origenNotas === v ? colors.brand : colors.border}`,
                            background: origenNotas === v ? colors.brand : colors.surface, color: origenNotas === v ? "#fff" : colors.inkSoft }}>
                          {t}
                        </button>
                      ))}
                    </div>
                    <div style={{ fontSize: 11, color: colors.muted, marginBottom: 12, lineHeight: 1.45 }}>
                      {delCliente
                        ? "Sale con las notas e instrucciones que traía el documento del cliente. El cuadro de rubros y el diseño son los de siempre."
                        : "Sale con las notas y condiciones de la oficina. Las del cliente quedan guardadas para cuando las necesites."}
                    </div>
                  </>
                )}

                {formato !== "capitulos" && (
                  <label style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 12,
                    color: resumen ? colors.ink : colors.muted, background: colors.bg, borderRadius: colors.radiusSm,
                    padding: "7px 9px", marginBottom: 12, cursor: "pointer", lineHeight: 1.4 }}>
                    <input type="checkbox" checked={resumen} onChange={e => setConResumen(e.target.checked)} style={{ marginTop: 2 }} />
                    <span><strong>Resumen general al inicio</strong> — antes del detalle, cuánto suma cada capítulo{items.some(i => i.extra) ? ", con lo pedido y los extras por separado" : ""}.</span>
                  </label>
                )}

                <div style={{ ...etiqueta, display: "flex", justifyContent: "space-between" }}>
                  <span>{delCliente ? "NOTAS DEL CLIENTE" : "NOTAS Y CONDICIONES"}</span><span style={{ fontWeight: 400 }}>{notas.length} en el documento</span>
                </div>
                {/* El interruptor de todo el capítulo. Lo que se elige abajo
                    queda guardado: se apaga para este envío y se vuelve a
                    prender sin tener que acordarse de cuáles estaban. */}
                <label style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 12,
                  color: conNotas ? colors.ink : colors.muted, background: colors.bg, borderRadius: colors.radiusSm,
                  padding: "7px 9px", marginBottom: 10, cursor: "pointer", lineHeight: 1.4 }}>
                  <input type="checkbox" checked={conNotas} onChange={e => setConNotas(e.target.checked)} style={{ marginTop: 2 }} />
                  <span><strong>Que el documento lleve las notas</strong> — si se apaga, no sale el capítulo de notas
                    y condiciones. Lo marcado acá abajo se guarda igual para la próxima.</span>
                </label>
                {!conNotas && (
                  <div style={{ fontSize: 11.5, color: colors.warning, background: colors.warningSoft,
                    border: `1px solid ${colors.warningBorder}`, borderRadius: colors.radiusSm, padding: "6px 9px", marginBottom: 10 }}>
                    Este documento sale <strong>sin notas ni condiciones</strong>: sin validez de la oferta, sin forma de
                    pago y sin lo que no está incluido.
                  </div>
                )}
                {/* LAS NOTAS DE LOS RUBROS, UNA POR UNA.
                    En el mismo presupuesto conviven "Precio incluye
                    aislamiento acústico" —que el cliente tiene que leer— y
                    "Rubro nuevo omitido por error" o "PENDIENTE REVISAR", que
                    son de la oficina. Era todo o nada, así que salían las dos.
                    Se ven enteras acá: la que no se lee antes de mandar es la
                    que después hay que explicar. */}
                {conNotaPropia > 0 && (
                  <div style={{ background: colors.bg, borderRadius: colors.radiusSm, padding: "7px 9px", marginBottom: 10 }}>
                    <label style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 12, color: notasRubro ? colors.ink : colors.muted, cursor: "pointer", lineHeight: 1.4 }}>
                      <input type="checkbox" checked={notasRubro} onChange={e => setNotasRubro(e.target.checked)} style={{ marginTop: 2 }} />
                      <span><strong>Las notas de los rubros</strong> — {notasQueSalen} de {conNotaPropia} {conNotaPropia === 1 ? "nota sale" : "salen"} debajo de la descripción de su rubro.</span>
                    </label>
                    {notasRubro && (
                      <div style={{ marginTop: 7, display: "grid", gap: 4 }}>
                        {conNota.map(i => {
                          const sale = !notasFuera.includes(String(i.id));
                          return (
                            <label key={i.id} style={{ display: "flex", alignItems: "flex-start", gap: 7, fontSize: 11.5,
                              lineHeight: 1.4, cursor: "pointer", color: sale ? colors.ink : colors.muted,
                              background: colors.surface, border: `1px solid ${colors.border}`,
                              borderRadius: colors.radiusSm, padding: "5px 7px" }}>
                              <input type="checkbox" checked={sale} style={{ marginTop: 2 }}
                                onChange={() => setNotasFuera(f => sale
                                  ? [...f, String(i.id)]
                                  : f.filter(x => x !== String(i.id)))} />
                              <span style={{ minWidth: 0 }}>
                                <span style={{ color: colors.muted }}>{i.numero ? `${i.numero} · ` : ""}{String(i.descripcion || "").slice(0, 46)}{String(i.descripcion || "").length > 46 ? "…" : ""}</span>
                                <span style={{ display: "block", textDecoration: sale ? "none" : "line-through" }}>⚠ {i.nota}</span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
                {delCliente ? (
                  <div style={{ opacity: conNotas ? 1 : 0.5 }}>
                    <textarea value={notasCliente} onChange={e => setNotasCliente(e.target.value)}
                      rows={Math.min(14, Math.max(4, lineas(notasCliente).length + 1))}
                      placeholder="Las notas del documento del cliente, una por línea."
                      style={{ ...campo, resize: "vertical", lineHeight: 1.5, fontSize: 12 }} />
                    <div style={{ fontSize: 11, color: colors.muted, marginTop: 4 }}>Una por línea: cada línea sale numerada. Lo que cambies acá queda solo para este presupuesto.</div>
                  </div>
                ) : <>
                {/* LOS QUE NO SE COTIZAN. Salen del cuadro y van al pie con el
                    porqué. Si la nota no lo dice, la lista sale con un guión,
                    y eso es lo primero que el cliente va a preguntar. */}
                {sinCotizar.length > 0 && formato !== "cotizar" && (
                  <div style={{ background: colors.bg, borderRadius: colors.radiusSm, padding: "7px 9px", marginBottom: 10, fontSize: 12, lineHeight: 1.4 }}>
                    <strong>{sinCotizar.length} {sinCotizar.length === 1 ? "rubro no se cotiza" : "rubros no se cotizan"}</strong>
                    <span style={{ color: colors.inkSoft }}> — tienen la nota «NO COTIZA»: salen del cuadro y van al pie, con el porqué.</span>
                    <div style={{ marginTop: 6, display: "grid", gap: 4 }}>
                      {sinCotizar.map(r => (
                        <div key={r.id} style={{ fontSize: 11.5, background: colors.surface, border: `1px solid ${r.motivo && !r.total ? colors.border : colors.warningBorder}`, borderRadius: colors.radiusSm, padding: "5px 7px" }}>
                          <span style={{ color: colors.muted }}>{r.capitulo} · </span>{r.descripcion.slice(0, 60)}{r.descripcion.length > 60 ? "…" : ""}
                          <span style={{ display: "block", color: r.motivo ? colors.inkSoft : colors.warning }}>
                            {r.motivo ? `Por qué: ${r.motivo}` : "Falta el porqué: escríbelo en la nota del rubro, después de «NO COTIZA»."}
                          </span>
                          {r.total > 0 && <span style={{ display: "block", color: colors.warning }}>Tiene precio (${money(r.total)}) y suma al total aunque no se cotice: ponlo en $0.</span>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {notaM2 ? (
                  <label style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 12, color: conM2 ? colors.ink : colors.muted, background: colors.bg, borderRadius: colors.radiusSm, padding: "7px 9px", marginBottom: 10, cursor: "pointer", lineHeight: 1.4 }}>
                    <input type="checkbox" checked={conM2} onChange={e => setConM2(e.target.checked)} style={{ marginTop: 2 }} />
                    <span><strong>Costo directo por m²: ${fmtM(porM2)}</strong> — sale como nota al final.</span>
                  </label>
                ) : (
                  <div style={{ fontSize: 11, color: colors.muted, marginBottom: 10 }}>Para incluir el costo directo por m², pon el área en el presupuesto (abajo, en Información general).</div>
                )}
                {/* Apagadas se siguen viendo y se siguen pudiendo elegir:
                    lo que se marque queda listo para el documento que SÍ las
                    lleva. Atenuadas, para que nadie crea que van a salir. */}
                <div style={{ opacity: conNotas ? 1 : 0.5 }}>
                <NotasExportacion
                  catalogo={catalogo.filter(x => x.activa !== false || marcadas.includes(x.id))} sinBase={sinBase}
                  marcadas={marcadas} onAlternar={alternarNota}
                  textos={textos} onTextoDoc={textoDoc}
                  onGuardarEnCatalogo={guardarEnCatalogo} onRetirar={retirar} onAgregar={agregarNota}
                  particulares={particulares} onParticulares={setParticulares} />
                </div>
                </>}
              </>
            )}
          </div>
        </div>

        <Vista presupuesto={presupuesto} capitulos={capitulos} items={items} formato={formato} plantilla={plantilla} logo={logoA} logo2={logoB}
          empresa={empresa} titulo={titulo} validez={validez} conIva={conIva} ivaEnRubros={ivaRubros} notas={notas} firma={firma} aceptacion={aceptacion} membrete={membrete}
          resumen={resumen && formato !== "cotizar" && formato !== "capitulos"} opcionales={opcionales} />
      </div>
      )}

      {error && <div style={{ background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: colors.radiusMd, padding: 10, fontSize: 12, color: colors.warning, marginTop: 12 }}>{error}</div>}
      {aviso && <div style={{ background: colors.successSoft, border: `1px solid ${colors.successBorder}`, borderRadius: colors.radiusMd, padding: 10, fontSize: 12, color: colors.success, marginTop: 12 }}>{aviso}</div>}

      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 16, flexWrap: "wrap", alignItems: "center" }}>
        <button onClick={guardarComoPredeterminado} disabled={!cargado}
          title="Plantilla, formato, logo, texto junto al logo, firma, validez e IVA: así saldrán los presupuestos nuevos"
          style={{ marginRight: "auto", background: "none", border: "none", color: colors.inkSoft, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: colors.font, textDecoration: "underline", textUnderlineOffset: 3 }}>
          Guardar como predeterminado de la oficina
        </button>
        <Button variant="outline" onClick={bajarExcel} disabled={!cargado || !items.length || !!generando}>
          {generando === "excel" ? <Loader2 size={14} /> : <FileSpreadsheet size={14} />} {generando === "excel" ? "Armando…" : "Descargar Excel"}
        </Button>
        <Button variant="primary" onClick={bajarPDF} disabled={!cargado || !items.length || !!generando || leyendoFotos} style={{ background: colors.ink }}>
          {generando === "pdf" || leyendoFotos ? <Loader2 size={14} /> : <FileText size={14} />} {generando === "pdf" ? "Armando…" : leyendoFotos ? "Sacando las fotos…" : fotos?.size ? `Descargar PDF con ${fotos.size === 1 ? "1 foto" : `${fotos.size} fotos`}` : "Descargar PDF"}
        </Button>
      </div>
    </Modal>
  );
}

/** Cómo va a salir la primera hoja, con los colores de la plantilla. */
function Vista({ presupuesto, capitulos, items, formato, plantilla, logo, logo2 = null, empresa, titulo, validez, conIva, ivaEnRubros = false, notas, firma, aceptacion, membrete = [], resumen = false, opcionales = null }) {
  const lineasMembrete = membrete.map(x => String(x || "").trim()).filter(Boolean);
  const t = PLANTILLAS[plantilla] || PLANTILLAS.clasica;
  const caps = estructura({ capitulos, items });
  // La parte en efectivo no lleva IVA (como en el documento).
  const pago = parteEnEfectivo(items, capitulos);
  const tot = totalesDe(items, presupuesto, conIva, capitulos);
  const { base, version } = versionDe(presupuesto.nombre);
  const conPrecio = formato !== "cotizar";
  // Los extras opcionales, como salen: debajo del total y con su valor aparte.
  const O = opcionalesDelDocumento(opcionales, presupuesto, { conIva, ivaEnRubros, conPrecio, desde: caps.length });
  // El IVA en cada rubro: las mismas dos columnas que salen en el documento.
  // Con una parte en efectivo —del presupuesto o de sus extras— y el IVA en
  // cada rubro, una columna más: lo que va en efectivo.
  const lleveIva = ivaEnRubros && conIva && conPrecio;
  const conEf = lleveIva && (pago.hay || !!O?.pago.hay);
  const iva = lleveIva ? ivaPorRubro(items, presupuesto, conEf ? pago : null) : null;
  const serif = "Georgia, 'Times New Roman', serif";
  const fTitulo = t.fuenteTitulo === "times" ? serif : "Helvetica, Arial, sans-serif";
  const filas = [];
  caps.slice(0, 2).forEach(c => {
    const delCap = iva ? iva.suma(c.rubros) : null;
    if (formato === "capitulos") { filas.push({ cap: false, n: c.numero, d: c.nombre, t: money(c.subtotal), iva: delCap }); return; }
    filas.push({ cap: true, n: c.numero, d: c.nombre.toUpperCase(), t: conPrecio ? money(c.subtotal) : "", iva: delCap });
    // Los tres primeros rubros, con el título de su subcapítulo si lo tienen.
    let vistos = 0;
    renglonesDe(c).forEach(x => {
      if (vistos >= 3 || x.tipo === "extras") return;
      if (x.tipo === "sub") {
        filas.push({ sub: true, n: x.numero, d: x.nombre, t: conPrecio ? money(x.subtotal) : "",
          iva: iva ? iva.suma(c.rubros.filter(r => !r.extra && r.subcapitulo === x.nombre)) : null });
        return;
      }
      const r = x.r;
      vistos++;
      // El rubro que se paga entero en efectivo lo dice, como en el documento (no al que cotiza).
      const marca = conPrecio && !conEf ? marcaDelRubro(r) : "";
      filas.push({ cap: false, n: r.numero, d: marca ? `${r.descripcion} ${marca}` : r.descripcion, u: r.unidad, c: r.cantidad, pu: conPrecio ? money(r.precio_unitario) : "", t: conPrecio ? money(r.total) : "",
        iva: iva && !r.noCotiza ? iva.de(r) : null });
    });
  });
  const celda = { padding: "3px 4px", borderBottom: `1px solid ${rgb(t.linea)}`, fontSize: 7, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };
  const cab = { ...celda, background: t.cabeceraFondo ? rgb(t.cabeceraFondo) : "transparent", color: rgb(t.cabeceraTexto), fontWeight: 700,
    borderTop: t.cabeceraFondo ? "none" : `1px solid ${rgb(t.primario)}`, borderBottom: t.cabeceraFondo ? "none" : `1px solid ${rgb(t.primario)}` };
  const tituloTxt = titulo || FORMATOS[formato].titulo;
  const fecha = `${empresa.ciudad ? empresa.ciudad.split(",")[0] + ", " : ""}${new Date().toLocaleDateString("es-EC", { day: "numeric", month: "long", year: "numeric" })}`;

  return (
    <div style={{ background: colors.neutralSoft, borderRadius: colors.radiusMd, padding: 12, minWidth: 0, alignSelf: "start", position: "sticky", top: 0 }}>
      <div style={{ fontSize: 10, color: colors.muted, fontWeight: 600, letterSpacing: 0.4, marginBottom: 8 }}>ASÍ VA A SALIR · {t.label.toUpperCase()}</div>
      <div style={{ background: "#fff", boxShadow: "0 2px 10px rgba(0,0,0,0.08)", borderRadius: 2, padding: "16px 16px 12px", fontFamily: "Helvetica, Arial, sans-serif", color: rgb(t.texto), minHeight: 420 }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
          {logo && logo2 ? (
            <div className="vista-dos-logos" style={{ display: "flex", alignItems: "center", gap: 7, minWidth: 0 }}>
              <img src={logo.url} alt="" style={{ maxWidth: 85, maxHeight: 30, objectFit: "contain", minWidth: 0 }} />
              <div style={{ width: 1, alignSelf: "stretch", background: rgb(t.linea), flexShrink: 0 }} />
              <img src={logo2.url} alt="" style={{ maxWidth: 85, maxHeight: 30, objectFit: "contain", minWidth: 0 }} />
            </div>
          ) : logo ? <img src={logo.url} alt="" style={{ maxWidth: 92, maxHeight: 32, objectFit: "contain" }} /> : <div style={{ height: 20 }} />}
          {lineasMembrete.length > 0 && (
            <div style={{ marginLeft: "auto", textAlign: "right" }}>
              <div style={{ fontSize: 8.5, fontWeight: 700, fontFamily: fTitulo, color: rgb(t.primario) }}>{lineasMembrete[0]}</div>
              {lineasMembrete.slice(1).map((l, i) => <div key={i} style={{ fontSize: 6, color: rgb(t.gris) }}>{l}</div>)}
            </div>
          )}
        </div>

        {t.encabezado === "doble" && (
          <>
            <div style={{ borderTop: `2px solid ${rgb(t.primario)}`, borderBottom: `0.5px solid ${rgb(t.primario)}`, height: 2, margin: "8px 0 10px" }} />
            <div style={{ textAlign: "center", fontFamily: serif, fontWeight: 700, fontSize: 9.5, letterSpacing: 1.5 }}>{tituloTxt.toUpperCase()}</div>
            <div style={{ textAlign: "center", fontFamily: serif, fontStyle: "italic", fontSize: 7, color: rgb(t.gris), marginBottom: 8 }}>{fecha}</div>
          </>
        )}
        {t.encabezado === "banda" && (
          <div style={{ background: rgb(t.primario), color: "#fff", display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 8px", margin: "10px 0" }}>
            <span style={{ fontWeight: 700, fontSize: 8, letterSpacing: 1 }}>{tituloTxt.toUpperCase()}</span><span style={{ fontSize: 6.5 }}>{fecha}</span>
          </div>
        )}
        {t.encabezado === "limpio" && (
          <div style={{ margin: "14px 0 8px" }}>
            <div style={{ fontSize: 12, color: rgb(t.primario) }}>{tituloTxt}</div>
            <div style={{ fontSize: 7, color: rgb(t.gris) }}>{fecha}</div>
          </div>
        )}
        {t.encabezado === "acento" && (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", margin: "14px 0 8px" }}>
            <div>
              <div style={{ fontFamily: serif, fontWeight: 700, fontSize: 9.5, letterSpacing: 1.5, color: rgb(t.primario) }}>{tituloTxt.toUpperCase()}</div>
              <div style={{ width: 36, borderTop: `1.5px solid ${rgb(t.acento)}`, marginTop: 3 }} />
            </div>
            <span style={{ fontSize: 6.5, color: rgb(t.gris) }}>{fecha}</span>
          </div>
        )}

        <div style={{ fontSize: 7, lineHeight: 1.7, marginBottom: 8, border: t.encabezado === "doble" ? `0.5px solid ${rgb(t.linea)}` : "none", padding: t.encabezado === "doble" ? "3px 8px" : 0 }}>
          <div><span style={{ color: rgb(t.gris), display: "inline-block", width: 76 }}>Proyecto</span><b>{base}</b></div>
          {conPrecio && <div><span style={{ color: rgb(t.gris), display: "inline-block", width: 76 }}>Cliente</span><b>{presupuesto.cliente_nombre}</b></div>}
          <div><span style={{ color: rgb(t.gris), display: "inline-block", width: 76 }}>Versión</span><b>{version}</b></div>
          {conPrecio && validez && <div><span style={{ color: rgb(t.gris), display: "inline-block", width: 76 }}>Validez de la oferta</span><b>{validez}</b></div>}
        </div>

        {/* El resumen general, como sale: un capítulo por renglón. Con el IVA
            en cada rubro, lo de cada capítulo va con IVA, como en el documento. */}
        {resumen && caps.length > 0 && (
          <div className="vista-resumen" style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 7, fontWeight: 700, letterSpacing: 1, color: rgb(t.acento), marginBottom: 3 }}>RESUMEN GENERAL{iva && <span style={{ fontWeight: 400, letterSpacing: 0, color: rgb(t.gris) }}> · total con IVA</span>}</div>
            {caps.slice(0, 4).map(c => (
              <div key={c.numero} style={{ display: "flex", gap: 6, fontSize: 7, padding: "2px 0", borderBottom: `1px solid ${rgb(t.linea)}` }}>
                <span style={{ width: 16 }}>{c.numero}</span>
                <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.nombre.toUpperCase()}</span>
                {c.hayExtras && <span style={{ color: rgb(t.gris) }}>+ extras {money(iva ? iva.suma(c.rubros.filter(r => r.extra)).conIva : c.subtotalExtras)}</span>}
                <span style={{ width: 52, textAlign: "right" }}>{money(iva ? iva.suma(c.rubros).conIva : c.subtotal)}</span>
              </div>
            ))}
            {caps.length > 4 && <div style={{ fontSize: 6.5, color: rgb(t.gris), padding: "2px 0" }}>… y {caps.length - 4} capítulos más</div>}
            <div style={{ display: "flex", fontSize: 7, fontWeight: 700, color: rgb(t.capTexto), borderTop: `1px solid ${rgb(t.primario)}`, padding: "2px 0" }}>
              <span style={{ flex: 1, paddingLeft: 22 }}>TOTAL</span><span>{money(iva ? iva.conIva : caps.reduce((x, c) => x + c.subtotal, 0))}</span>
            </div>
          </div>
        )}

        <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
          <thead>
            <tr>
              <th style={{ ...cab, width: caps.some(c => c.subcapitulos?.length) ? 30 : 22, textAlign: "left" }}>N°</th>
              <th style={{ ...cab, textAlign: "left" }}>{formato === "capitulos" ? "Capítulo" : "Descripción"}</th>
              {formato !== "capitulos" && <th style={{ ...cab, width: 24 }}>Und</th>}
              {formato !== "capitulos" && <th style={{ ...cab, width: 30, textAlign: "right" }}>Cant</th>}
              {formato !== "capitulos" && <th style={{ ...cab, width: 40, textAlign: "right" }}>P.U.</th>}
              <th style={{ ...cab, width: 48, textAlign: "right" }}>Total</th>
              {conEf && <th style={{ ...cab, width: 44, textAlign: "right" }}>En efectivo</th>}
              {iva && <th style={{ ...cab, width: 38, textAlign: "right" }}>IVA</th>}
              {iva && <th style={{ ...cab, width: 50, textAlign: "right" }}>Total con IVA</th>}
            </tr>
          </thead>
          <tbody>
            {filas.map((f, i) => {
              const est = f.cap ? { background: t.capFondo ? rgb(t.capFondo) : "transparent", color: rgb(t.capTexto), fontWeight: 700, borderTop: t.capFondo ? undefined : `1px solid ${rgb(t.primario)}` }
                : f.sub ? { color: rgb(t.capTexto), fontWeight: 700 } : null;
              return (
                <tr key={i} style={est}>
                  <td style={celda}>{f.n}</td>
                  <td style={celda}>{f.d}</td>
                  {formato !== "capitulos" && <td style={{ ...celda, textAlign: "center" }}>{f.u || ""}</td>}
                  {formato !== "capitulos" && <td style={{ ...celda, textAlign: "right" }}>{f.c ?? ""}</td>}
                  {formato !== "capitulos" && <td style={{ ...celda, textAlign: "right" }}>{f.pu || ""}</td>}
                  <td style={{ ...celda, textAlign: "right" }}>{f.t}</td>
                  {conEf && <td style={{ ...celda, textAlign: "right" }}>{f.iva ? money(f.iva.efectivo) : ""}</td>}
                  {iva && <td style={{ ...celda, textAlign: "right" }}>{f.iva ? money(f.iva.iva) : ""}</td>}
                  {iva && <td style={{ ...celda, textAlign: "right" }}>{f.iva ? money(f.iva.conIva) : ""}</td>}
                </tr>
              );
            })}
            <tr><td colSpan={(iva ? 8 : 6) + (conEf ? 1 : 0)} style={{ ...celda, color: rgb(t.gris), textAlign: "center" }}>…</td></tr>
          </tbody>
        </table>

        {/* Con una parte en efectivo: lo facturado, su IVA, el total con factura y el
            total en efectivo, antes del gran total. Los mismos renglones del documento. */}
        {conPrecio && pago.hay && (
          <div className="vista-forma-de-pago" style={{ display: "flex", justifyContent: "flex-end", marginTop: 8 }}>
            <div style={{ fontSize: 7, color: rgb(t.gris), minWidth: 170 }}>
              {renglonesDePago(tot, { ivaAdentro: !!iva }).filter(r => r.k !== "total").map(r => (
                <div key={r.k} style={{ display: "flex", gap: 10, padding: "1px 8px" }}>
                  <span style={{ flex: 1, textAlign: "right" }}>{r.etiqueta}</span><span style={{ color: rgb(t.texto) }}>{money(r.monto)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        {conPrecio && (
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: pago.hay ? 3 : 8 }}>
            <div style={{ fontSize: 8, fontWeight: 700, padding: "4px 8px", minWidth: 120, textAlign: "right",
              background: t.totalFondo ? rgb(t.totalFondo) : "transparent", color: rgb(t.totalTexto), borderTop: t.totalFondo ? "none" : `1px solid ${rgb(t.primario)}` }}>
              {pago.hay ? "GRAN TOTAL" : "TOTAL"} $ {money(tot.total)}{!conIva && <span style={{ fontWeight: 400, fontStyle: "italic" }}> · sin IVA</span>}
            </div>
          </div>
        )}

        {O && (
          <div className="vista-opcionales" style={{ marginTop: 10 }}>
            <div style={{ fontFamily: fTitulo, fontWeight: 700, fontSize: 7.5, letterSpacing: 1, color: rgb(t.acento) }}>EXTRAS OPCIONALES</div>
            <div style={{ fontSize: 6.5, fontStyle: "italic", color: rgb(t.gris), marginBottom: 3 }}>{conPrecio ? "No están incluidos en el total del presupuesto." : "Se cotizan aparte."}</div>
            {O.caps.slice(0, 3).map(c => (
              <div key={c.numero} style={{ display: "flex", gap: 6, fontSize: 7, padding: "2px 0", borderBottom: `1px solid ${rgb(t.linea)}` }}>
                <span style={{ width: 16 }}>{c.numero}</span>
                <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.nombre.toUpperCase()}</span>
                {conPrecio && <span style={{ width: 52, textAlign: "right" }}>{money(O.iva ? O.iva.suma(c.rubros).conIva : c.subtotal)}</span>}
              </div>
            ))}
            {O.caps.length > 3 && <div style={{ fontSize: 6.5, color: rgb(t.gris), padding: "2px 0" }}>… y {O.caps.length - 3} capítulos más</div>}
            {/* Con una parte en efectivo, lo con factura y lo en efectivo, como el presupuesto. */}
            {conPrecio && O.pago.hay && (
              <div className="vista-pago-de-opcionales" style={{ display: "flex", justifyContent: "flex-end", marginTop: 4 }}>
                <div style={{ fontSize: 7, color: rgb(t.gris), minWidth: 170 }}>
                  {renglonesDePago(O.tot, { ivaAdentro: !!O.iva }).filter(r => r.k !== "total").map(r => (
                    <div key={r.k} style={{ display: "flex", gap: 10, padding: "1px 8px" }}>
                      <span style={{ flex: 1, textAlign: "right" }}>{r.etiqueta}</span><span style={{ color: rgb(t.texto) }}>{money(r.monto)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {conPrecio && (
              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: O.pago.hay ? 2 : 4 }}>
                <div className="vista-total-opcionales" style={{ fontSize: 7.5, fontWeight: 700, padding: "3px 8px", textAlign: "right", color: rgb(t.totalTexto), borderTop: `1px solid ${rgb(t.primario)}` }}>
                  TOTAL DE LOS EXTRAS OPCIONALES $ {money(O.tot.total)}{!conIva && <span style={{ fontWeight: 400, fontStyle: "italic" }}> · sin IVA</span>}
                </div>
              </div>
            )}
          </div>
        )}

        {notas.length > 0 && (
          <div style={{ marginTop: 10 }}>
            <div style={{ fontFamily: fTitulo, fontWeight: 700, fontSize: 7.5, letterSpacing: 1, color: rgb(t.acento), marginBottom: 3 }}>NOTAS Y CONDICIONES</div>
            {notas.slice(0, 3).map((x, i) => <div key={i} style={{ fontSize: 6.5, lineHeight: 1.4, display: "flex", gap: 4 }}><span style={{ color: rgb(t.gris) }}>{i + 1}.</span><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x}</span></div>)}
            {notas.length > 3 && <div style={{ fontSize: 6.5, color: rgb(t.gris) }}>… y {notas.length - 3} más</div>}
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 18, gap: 12 }}>
          <div style={{ width: "44%" }}>
            <div style={{ borderTop: `0.5px solid ${rgb(t.gris)}`, paddingTop: 2, fontSize: 7, fontWeight: 700 }}>{(firma.nombre || "").trim() || "Nombre de quien firma"}</div>
            {(firma.cargo || "").trim() && <div style={{ fontSize: 6.5, color: rgb(t.gris) }}>{firma.cargo}</div>}
          </div>
          {aceptacion && conPrecio && (
            <div style={{ width: "44%" }}>
              <div style={{ borderTop: `0.5px solid ${rgb(t.gris)}`, paddingTop: 2, fontSize: 7, fontWeight: 700 }}>{presupuesto.cliente_nombre || "Cliente"}</div>
              <div style={{ fontSize: 6.5, color: rgb(t.gris) }}>Aceptación del cliente</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
