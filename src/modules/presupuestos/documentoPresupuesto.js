// El presupuesto como documento: lo que se le entrega al cliente, o lo que se
// le manda a un contratista para que ponga sus precios.
//
// Tres formatos, porque no es lo mismo presentar que pedir:
//   detallado  — cada rubro con cantidad, precio unitario y total
//   capitulos  — solo el total de cada capítulo, para el cliente que quiere
//                ver el número y no discutir el precio del bloque
//   cotizar    — rubros y cantidades sin precios: se manda a un proveedor
//
// Y cuatro plantillas de diseño. Ninguna usa el verde de la app: un documento
// que se firma se presenta sobrio, y el verde se veía informal.
//
// Todo sale de los rubros, no de los totales guardados: si alguien cambió una
// cantidad y el total del encabezado no alcanzó a recalcularse, el documento
// igual cuadra consigo mismo.

// jsPDF y su tabla pesan ~124 KB comprimidos y solo hacen falta cuando
// alguien exporta. Estaban importados arriba, así que los bajaba TODO el que
// abría Presupuestos —incluido quien solo entra a mirar un precio—, y además
// `PasarABase` los arrastraba por usar un helper de tres líneas de este mismo
// archivo. Ahora se piden cuando se usan. Se guardan en estas dos variables
// para que los tres `autoTable(doc, …)` de abajo sigan escritos igual.
let jsPDF, autoTable;
async function cargarPDF() {
  if (jsPDF) return;
  const [pdf, tabla] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  jsPDF = pdf.jsPDF;
  autoTable = tabla.default;
}
import { money } from "../../lib/exportar";
import { pieDePdf, momentoDeEmision } from "../../lib/piePdf";
import { medible } from "../../lib/textoDelPdf.js";
import { totalesPresupuesto, etiquetaHonorario } from "./honorarios";
import { ivaPorRubro } from "./ivaPorRubro.js";
import { opcionalesDelDocumento } from "./opcionales.js";
import { parteEnEfectivo, renglonesDePago, porcentajeDice, cuadroDePago, marcaDelRubro, montoPropio, pctPropio, NOTA_REFERENCIAL, segunElEfectivo } from "./efectivoYFactura.js";
import { subtotalesPorEtapa, tieneEtapas, SIN_ETAPA } from "./etapas";
import { etiquetaUnidad } from "../../lib/unidades";
import { dosLogosEnElPdf, dosLogosEnElExcel } from "./logosDelMembrete.js";
import { gruposDelAnexo, dibujarAnexo } from "./anexoEnElPdf.js";
// La estructura vive aparte porque es lo único de este archivo que se puede
// probar sin un navegador: acá adentro hay jsPDF y ExcelJS, que no corren en
// una prueba. Y había que poder probarla —se le escaparon la etapa y la nota
// de cada rubro, y el PDF salió con la columna ETAPA en blanco sin que nada
// avisara—.
import { estructura, renglonesDe, noCotizados, porBloques, tramoDe, bloqueDe, SEPARADOR_BLOQUE } from "./estructura.js";

// El nombre del capítulo sin la hoja adelante, para mostrarlo debajo de su hoja.
const sinHoja = (nombre, hojas) => (hojas && bloqueDe(nombre) ? nombre.slice(nombre.indexOf(SEPARADOR_BLOQUE) + SEPARADOR_BLOQUE.length) : nombre);
export { estructura, noCotizados };

export const FORMATOS = {
  detallado: { label: "Detallado", titulo: "Presupuesto", ayuda: "Cada rubro con cantidad, precio unitario y total, agrupado por capítulo." },
  capitulos: { label: "Por capítulos", titulo: "Presupuesto", ayuda: "Solo el total de cada capítulo. Para el cliente que quiere ver el número, no el detalle." },
  cotizar: { label: "Para cotizar", titulo: "Solicitud de cotización", ayuda: "Rubros y cantidades, sin precios, para que un contratista o proveedor ponga los suyos." },
};

export const NOTAS_COTIZAR = [
  "Indicar precios unitarios sin IVA, tiempo de entrega y forma de pago.",
  "Las cantidades son referenciales: se pagará lo efectivamente ejecutado.",
];

// Colores en RGB. null = sin relleno: la plantilla se apoya en líneas.
export const PLANTILLAS = {
  clasica: {
    label: "Clásica", ayuda: "Blanco y negro, doble línea, títulos con serifa. La más formal.",
    fuenteTitulo: "times", encabezado: "doble",
    primario: [20, 20, 20], acento: [20, 20, 20], texto: [25, 25, 25], gris: [105, 105, 105], linea: [200, 200, 200],
    cabeceraFondo: [232, 232, 232], cabeceraTexto: [20, 20, 20], capFondo: [245, 245, 245], capTexto: [20, 20, 20],
    totalFondo: [20, 20, 20], totalTexto: [255, 255, 255],
  },
  ejecutiva: {
    label: "Ejecutiva", ayuda: "Azul marino sobrio, con una franja para el título.",
    fuenteTitulo: "helvetica", encabezado: "banda",
    primario: [31, 42, 68], acento: [31, 42, 68], texto: [28, 32, 42], gris: [105, 112, 125], linea: [214, 218, 226],
    cabeceraFondo: [31, 42, 68], cabeceraTexto: [255, 255, 255], capFondo: [233, 237, 244], capTexto: [31, 42, 68],
    totalFondo: [31, 42, 68], totalTexto: [255, 255, 255],
  },
  minimalista: {
    label: "Minimalista", ayuda: "Grises, mucho aire y líneas finas. Sin rellenos de color.",
    fuenteTitulo: "helvetica", encabezado: "limpio",
    primario: [30, 30, 30], acento: [30, 30, 30], texto: [30, 30, 30], gris: [125, 125, 125], linea: [222, 222, 222],
    cabeceraFondo: null, cabeceraTexto: [30, 30, 30], capFondo: null, capTexto: [30, 30, 30],
    totalFondo: null, totalTexto: [30, 30, 30],
  },
  estudio: {
    label: "Estudio", ayuda: "Grafito con un acento bronce. Para presentar como estudio de arquitectura.",
    fuenteTitulo: "times", encabezado: "acento",
    primario: [45, 45, 45], acento: [150, 118, 72], texto: [35, 35, 35], gris: [112, 112, 112], linea: [226, 221, 212],
    cabeceraFondo: [45, 45, 45], cabeceraTexto: [255, 255, 255], capFondo: [248, 245, 239], capTexto: [120, 90, 48],
    totalFondo: [45, 45, 45], totalTexto: [255, 255, 255],
  },
};

const n = v => Number(v) || 0;
const r2 = v => Math.round(v * 100) / 100;

/** "Casa Fowler (v3)" → { base: "Casa Fowler", version: 3 }. Sin "(vN)" es la versión 1. */
export function versionDe(nombre) {
  const m = String(nombre || "").match(/^(.*?)\s*\(v(\d+)\)\s*$/i);
  return m ? { base: m[1].trim(), version: Number(m[2]) } : { base: String(nombre || "").trim(), version: 1 };
}


/**
 * Misma cuenta que la pantalla: honorarios sobre el subtotal, IVA sobre
 * subtotal más honorarios. Sin IVA es una decisión de presentación —hay
 * clientes a los que se les presenta sin—, no del presupuesto: su tasa no se
 * toca.
 */
export function totalesDe(items, presupuesto = {}, conIva = true, capitulos = []) {
  // La parte en efectivo de cada capítulo no lleva IVA (efectivoYFactura.js).
  // Apagada en este presupuesto, todo va con factura.
  const c = segunElEfectivo(presupuesto, items, capitulos);
  return totalesPresupuesto(items.reduce((s, i) => s + n(i.total), 0), presupuesto, conIva, parteEnEfectivo(c.items, c.capitulos).efectivo);
}

// CON LA PARTE EN EFECTIVO APAGADA en el presupuesto, el documento sale todo
// con factura: sin marcas, sin columna y sin cuadro de forma de pago, también
// en los extras. Lo guardado no se toca (efectivoYFactura.js).
function comoSeCuenta(presupuesto, items, capitulos, opcionales) {
  const c = segunElEfectivo(presupuesto, items, capitulos);
  const o = opcionales ? segunElEfectivo(presupuesto, opcionales.items || [], opcionales.capitulos || []) : null;
  return { items: c.items, capitulos: c.capitulos, opcionales: o ? { ...opcionales, items: o.items, capitulos: o.capitulos } : opcionales };
}

/** El título del cuadro que dice, capítulo por capítulo, la parte en efectivo. Sus columnas: cuadroDePago(). */
export const TITULO_DE_PAGO = "FORMA DE PAGO POR CAPÍTULO";

// AL QUE COTIZA NO SE LE CUENTA CÓMO PAGA EL CLIENTE: en ese formato los
// rubros salen sin la marca de «en efectivo».
const sinMarcaDePago = caps => caps.map(c => ({ ...c, rubros: c.rubros.map(({ en_efectivo, efectivo_pct, ...r }) => r) }));

const fechaLarga = () => new Date().toLocaleDateString("es-EC", { day: "numeric", month: "long", year: "numeric" });
const contacto = e => [e?.ciudad, e?.telefono, e?.email, e?.web].filter(Boolean);
const cantidad = v => (Number(v) || 0).toLocaleString("es-EC", { maximumFractionDigits: 2 });
const lugarYFecha = e => `${e?.ciudad ? e.ciudad.split(",")[0] + ", " : ""}${fechaLarga()}`;

/** Las filas de la tabla principal según el formato: [celdas], y cuáles son de capítulo. */
// La nota de un rubro va con su descripción, no en una columna aparte: es una
// advertencia sobre ese rubro y tiene que leerse pegada a él.
// Y el rubro que tiene su propio porcentaje en efectivo lo dice al lado de su
// nombre: entero, o qué porcentaje. Con la columna «En efectivo» no hace falta.
const conNota = (r, incluir, marca = "⚠", conMarca = true) => {
  const delPago = conMarca ? marcaDelRubro(r) : "";
  const descripcion = delPago ? `${r.descripcion} ${delPago}` : r.descripcion;
  return incluir && String(r.nota || "").trim() ? `${descripcion}\n${marca} ${String(r.nota).trim()}` : descripcion;
};
// En el PDF, "Nota:". La letra del PDF no tiene el ⚠: salía un "&" y el resto
// de la nota con las letras separadas, ilegible.
const MARCA_PDF = "Nota:";

/**
 * ¿Sale la nota de ESTE rubro?
 *
 * No es todo o nada. En un mismo presupuesto conviven "Precio incluye
 * aislamiento acústico" —que el cliente tiene que leer— y "Rubro nuevo omitido
 * por error" o "PENDIENTE REVISAR", que son de la oficina y no pueden salir.
 * Hasta ahora salían las dos o ninguna, y entonces salían las dos.
 */
const muestraNota = (notasRubro, fuera) => r =>
  notasRubro && !fuera.has(String(r.id ?? r.numero ?? ""));

// EL IVA EN CADA RUBRO (Hernán, 7/12/2026): dos columnas más a la derecha del
// total, el IVA y el total con IVA. Lo que dice un capítulo, sus extras o una
// hoja sale de sumar sus rubros, para que cada columna cuadre con las filas
// que tiene debajo. `iva` es lo que devuelve `ivaPorRubro`, o null si el IVA
// va al final como siempre.
const TITULOS_IVA = ["IVA", "Total con IVA"];
// CON UNA PARTE EN EFECTIVO, una columna más antes del IVA: lo que va en
// efectivo de cada rubro. Su IVA es el de lo que le queda con factura
// (Hernán, 9/12/2026: que vuelva el IVA en cada rubro).
const titulosIva = conEf => (conEf ? ["En efectivo", ...TITULOS_IVA] : TITULOS_IVA);

// CON EL IVA EN CADA RUBRO, TODO TOTAL VA CON IVA Y AL PIE NO SE SUMA NADA
// (Hernán, 7/12/2026: «los valores totales y de resumen deben tener IVA... no
// la suma al final»). Esto arma lo que escriben el resumen y el cuadro de
// totales: los capítulos, las hojas y los honorarios con su IVA adentro. Sin
// el IVA en cada rubro devuelve lo de siempre.
function conIvaAdentro(caps, tot, iva) {
  if (!iva) return { adentro: false, caps, hojas: porBloques(caps), tot };
  const de = rubros => iva.suma(rubros).conIva;
  const con = caps.map(c => ({ ...c, subtotal: de(c.rubros), subtotalBase: de(c.rubros.filter(r => !r.extra)), subtotalExtras: de(c.rubros.filter(r => r.extra)) }));
  return {
    adentro: true, caps: con, hojas: porBloques(con),
    tot: { ...tot, subtotal: iva.conIva, honorarios: iva.honorarios.map(h => ({ ...h, monto: h.conIva })), honorarios_monto: iva.honorariosConIva, iva: 0, total: iva.total },
  };
}

function tabla(caps, formato, incluirNota = () => true, conEtapas = false, hojas = null, iva = null, conEf = !!iva?.efectivo) {
  // `conEf`: la columna «En efectivo». Los opcionales la llevan vacía si la
  // lleva el presupuesto, para que sus columnas sean las mismas.
  const masIva = rubros => {
    const s = iva.suma(rubros);
    return [...(conEf ? [iva.efectivo ? money(s.efectivo) : "—"] : []), money(s.iva), money(s.conIva)];
  };
  const nIva = iva ? titulosIva(conEf).length : 0;
  if (formato === "capitulos") {
    // Un capítulo repartido entre etapas no se puede rotular con una sola: se
    // dice que está repartido, que es la verdad y además es el aviso de que
    // hay que mirarlo rubro por rubro.
    const etapaDe = c => {
      const e = [...new Set(c.rubros.map(r => String(r.etapa || "").trim() || SIN_ETAPA))];
      return e.length === 1 ? (e[0] === SIN_ETAPA ? "" : e[0]) : "varias";
    };
    const mas = c => (iva ? masIva(c.rubros) : []);
    const titulos = iva ? titulosIva(conEf) : [];
    return conEtapas
      ? { columnas: ["N°", "Capítulo", "Etapa", "Total", ...titulos], colTotal: 3,
          filas: caps.map(c => [c.numero, c.nombre, etapaDe(c), money(c.subtotal), ...mas(c)]), deCapitulo: [] }
      : { columnas: ["N°", "Capítulo", "Total", ...titulos], colTotal: 2,
          filas: caps.map(c => [c.numero, c.nombre, money(c.subtotal), ...mas(c)]), deCapitulo: [] };
  }
  const conPrecio = formato !== "cotizar";
  const filas = [], deCapitulo = [], deExtras = [], deNoCotiza = [], deSubcapitulo = [];
  // LA ETAPA, PEGADA AL RUBRO. Un presupuesto por etapas que no dice cuál es
  // la de cada renglón obliga a quien lo lee a creerle al subtotal sin poder
  // comprobarlo — y lo primero que hace un cliente con una cotización por
  // partes es justamente comprobar qué le están cobrando en la primera.
  const fila = (num, desc, unidad, cant, pu, total, etapa, mas = Array(nIva).fill("")) => [
    ...(conEtapas ? [num, desc, etapa, unidad, cant, pu, total] : [num, desc, unidad, cant, pu, total]),
    ...(iva ? mas : [])];
  // CADA HOJA DEL EXCEL, COMO UNA SECCIÓN: su nombre arriba de sus
  // capítulos y su subtotal abajo. Los capítulos van sin repetir la hoja.
  const deHoja = [], deSubHoja = [];
  // Lo suyo es lo de su tramo: los capítulos que la hoja tiene debajo (estructura.js).
  const hojaDe = c => (hojas ? tramoDe(caps, caps.indexOf(c)) : undefined);
  caps.forEach((c, k) => {
    if (hojas && (k === 0 || bloqueDe(caps[k - 1].nombre) !== bloqueDe(c.nombre))) {
      deHoja.push(filas.length);
      // Una sola celda a lo ancho: con una por columna el fondo quedaba con
      // rayas blancas en las uniones.
      filas.push([{ content: hojaDe(c)?.nombre.toUpperCase() || "", colSpan: (conEtapas ? 7 : 6) + nIva }]);
    }
    deCapitulo.push(filas.length);
    // Con extras, el capítulo dice lo pedido y los extras dicen lo suyo.
    filas.push(fila(c.numero, sinHoja(c.nombre, hojas).toUpperCase(), "", "", "", conPrecio ? money(c.hayExtras ? c.subtotalBase : c.subtotal) : "", "",
      iva ? masIva(c.hayExtras ? c.rubros.filter(r => !r.extra) : c.rubros) : undefined));
    renglonesDe(c).forEach(x => {
      if (x.tipo === "extras") {
        deExtras.push(filas.length);
        filas.push(fila("", "EXTRAS", "", "", "", conPrecio ? money(c.subtotalExtras) : "", "",
          iva ? masIva(c.rubros.filter(r => r.extra)) : undefined));
        return;
      }
      // EL SUBCAPÍTULO (Hernán, 2/12/2026): su número, su nombre y lo que
      // suma, antes de sus rubros. El capítulo ya lo tiene sumado.
      if (x.tipo === "sub") {
        deSubcapitulo.push(filas.length);
        filas.push(fila(x.numero, x.nombre, "", "", "", conPrecio ? money(x.subtotal) : "", "",
          iva ? masIva(c.rubros.filter(r => !r.extra && r.subcapitulo === x.nombre)) : undefined));
        return;
      }
      const r = x.r;
      // NO COTIZA: el renglón queda en su lugar, sin precio. Su porqué va al
      // pie, así que la nota no se repite acá.
      if (r.noCotiza) {
        deNoCotiza.push(filas.length);
        filas.push(fila(r.numero, r.descripcion, r.unidad, cantidad(r.cantidad), "", "NO COTIZA", String(r.etapa || "").trim()));
        return;
      }
      filas.push(fila(r.numero, conNota(r, incluirNota(r), MARCA_PDF, !(iva && conEf)), r.unidad, cantidad(r.cantidad),
        conPrecio ? money(r.precio_unitario) : "", conPrecio ? money(r.total) : "",
        String(r.etapa || "").trim(),
        iva ? masIva([r]) : undefined));
    });
    if (hojas && (k === caps.length - 1 || bloqueDe(caps[k + 1].nombre) !== bloqueDe(c.nombre))) {
      const h = hojaDe(c);
      deSubHoja.push(filas.length);
      filas.push(fila("", `SUBTOTAL ${h?.nombre.toUpperCase() || ""}`, "", "", "", conPrecio ? money(h?.subtotal) : "", "",
        iva ? masIva(caps.filter(x => h?.capitulos?.includes(x.nombre)).flatMap(x => x.rubros)) : undefined));
    }
  });
  return {
    columnas: [
      ...(conEtapas
        ? ["N°", "Descripción", "Etapa", "Unidad", "Cantidad", "P. unitario", "Total"]
        : ["N°", "Descripción", "Unidad", "Cantidad", "P. unitario", "Total"]),
      ...(iva ? titulosIva(conEf) : [])],
    // Dónde está el total sin IVA: ya no es siempre la última columna.
    colTotal: conEtapas ? 6 : 5,
    filas, deCapitulo, deExtras, deNoCotiza, deHoja, deSubHoja, deSubcapitulo,
  };
}

/**
 * @param notas  textos de las notas y condiciones, en orden
 * @param firma  { nombre, cargo }: quién firma, escrito a mano
 * @param aceptacion  espacio para que firme el cliente
 * @param logo2  el logo de una colaboración: va al lado del primero
 */
export async function pdfPresupuesto({ presupuesto, capitulos: losCapitulos, items: losItems, formato = "detallado", plantilla = "minimalista", logo, logo2, empresa = {},
  titulo, validez, conIva = true, ivaEnRubros = false, notas = [], firma = {}, aceptacion = false, membrete, notasRubro = true, notasFuera = [], carta = "", resumen = false, proyecto = "", opcionales: losExtras = null, fotos = null }) {
  const { items, capitulos, opcionales } = comoSeCuenta(presupuesto, losItems, losCapitulos, losExtras);
  await cargarPDF();
  const t = PLANTILLAS[plantilla] || PLANTILLAS.minimalista;
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  const M = 48;
  const caps = formato === "cotizar" ? sinMarcaDePago(estructura({ capitulos, items })) : estructura({ capitulos, items });
  // Las hojas del Excel original, si vino de varias: cuánto cuesta cada una.
  const hojasDoc = porBloques(caps);
  // LA PARTE EN EFECTIVO (Hernán, 9/12/2026): no lleva IVA. Con el IVA en
  // cada rubro, cada uno dice lo suyo en efectivo y su IVA es el del resto.
  const pago = parteEnEfectivo(items, capitulos);
  const tot = totalesDe(items, presupuesto, conIva, capitulos);
  // El texto junto al logo lo escribe quien exporta, o no va: el logo ya dice
  // quién es. Sin membrete explícito, los datos de la empresa.
  const lineasMembrete = (membrete ?? [empresa.nombre || "HCA Studio", ...contacto(empresa)]).map(x => String(x || "").trim()).filter(Boolean);
  const nombreEmpresa = lineasMembrete[0] || "";
  const { base, version } = versionDe(presupuesto.nombre);
  const cotizar = formato === "cotizar";
  // LOS EXTRAS OPCIONALES (Hernán, 8/12/2026), si se marcó que salgan: van
  // debajo del total, sin sumar. `opcionales` es { capitulos, items }, o null.
  const O = opcionalesDelDocumento(opcionales, presupuesto, { conIva, ivaEnRubros, conPrecio: !cotizar, desde: caps.length });
  // El IVA en cada rubro: solo si el documento lleva IVA y lleva precios. La
  // columna «En efectivo» va si el presupuesto o sus extras tienen una parte
  // en efectivo: las dos tablas tienen las mismas columnas.
  const lleveIva = ivaEnRubros && conIva && !cotizar;
  const conEf = lleveIva && (pago.hay || !!O?.pago.hay);
  const ivaRubros = lleveIva ? ivaPorRubro(items, presupuesto, conEf ? pago : null) : null;
  const V = conIvaAdentro(caps, tot, ivaRubros);
  const VO = O && conIvaAdentro(O.caps, O.tot, O.iva);
  const tituloDoc = titulo || FORMATOS[formato].titulo;

  // Texto con espacio entre letras, centrado o a la izquierda. jsPDF no suma
  // el espaciado al centrar, así que se mide aparte.
  const espaciado = (txt, x, y, { centro = false, espacio = 0 } = {}) => {
    const ancho = doc.getTextWidth(txt) + espacio * Math.max(0, txt.length - 1);
    doc.text(txt, centro ? (W - ancho) / 2 : x, y, { charSpace: espacio });
  };

  // ── Membrete: logo a la izquierda, la empresa a la derecha ──
  let altoLogo = 0;
  if (logo && logo2) {
    // DOS LOGOS, por una colaboración: uno al lado del otro, con una raya fina
    // en el medio. Cada uno del tamaño del logo solo; se achican los dos por
    // igual únicamente si el texto del membrete no les deja lugar.
    doc.setFont(t.fuenteTitulo, "bold"); doc.setFontSize(10.5);
    const anchoNombre = nombreEmpresa ? doc.getTextWidth(nombreEmpresa) : 0;
    doc.setFont("helvetica", "normal"); doc.setFontSize(7.5);
    const anchoTexto = Math.max(anchoNombre, ...lineasMembrete.slice(1).map(l => doc.getTextWidth(l)));
    const lugar = dosLogosEnElPdf([logo, logo2], { izquierda: M, arriba: 40, ancho: W - 2 * M, anchoTexto });
    [logo, logo2].forEach((l, k) => { const p = lugar.piezas[k]; doc.addImage(l.dataUrl, "PNG", p.x, p.y, p.w, p.h); });
    doc.setDrawColor(...t.linea); doc.setLineWidth(0.6);
    doc.line(lugar.raya.x, lugar.raya.desde, lugar.raya.x, lugar.raya.hasta);
    altoLogo = lugar.alto;
  } else if (logo || logo2) {
    // Uno solo, sea cual sea: sale como siempre.
    const uno = logo || logo2;
    const esc = Math.min(140 / uno.width, 50 / uno.height);
    doc.addImage(uno.dataUrl, "PNG", M, 40, uno.width * esc, uno.height * esc);
    altoLogo = uno.height * esc;
  }
  if (nombreEmpresa) {
    doc.setFont(t.fuenteTitulo, "bold"); doc.setFontSize(10.5); doc.setTextColor(...t.primario);
    doc.text(nombreEmpresa, W - M, 50, { align: "right" });
  }
  doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...t.gris);
  const lineas = lineasMembrete.slice(1);
  lineas.forEach((l, i) => doc.text(l, W - M, 62 + i * 10, { align: "right" }));
  const finMembrete = Math.max(40 + altoLogo, nombreEmpresa ? 62 + lineas.length * 10 : 40);
  const subtitulo = lugarYFecha(empresa);
  let y;

  // ── Título, según la plantilla ──
  if (t.encabezado === "doble") {
    y = finMembrete + 10;
    doc.setDrawColor(...t.primario); doc.setLineWidth(1.2); doc.line(M, y, W - M, y);
    doc.setLineWidth(0.4); doc.line(M, y + 3, W - M, y + 3);
    y += 32;
    doc.setFont("times", "bold"); doc.setFontSize(12.5); doc.setTextColor(...t.primario);
    espaciado(tituloDoc.toUpperCase(), 0, y, { centro: true, espacio: 1.8 });
    y += 13;
    doc.setFont("times", "italic"); doc.setFontSize(9); doc.setTextColor(...t.gris);
    espaciado(subtitulo, 0, y, { centro: true });
    y += 18;
  } else if (t.encabezado === "banda") {
    y = finMembrete + 16;
    doc.setFillColor(...t.primario); doc.rect(M, y, W - 2 * M, 26, "F");
    doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(255, 255, 255);
    espaciado(tituloDoc.toUpperCase(), M + 12, y + 16.5, { espacio: 1.2 });
    doc.setFont("helvetica", "normal"); doc.setFontSize(8);
    doc.text(subtitulo, W - M - 12, y + 16.5, { align: "right" });
    y += 26 + 18;
  } else if (t.encabezado === "limpio") {
    y = finMembrete + 36;
    doc.setFont("helvetica", "normal"); doc.setFontSize(16); doc.setTextColor(...t.primario);
    doc.text(tituloDoc, M, y);
    y += 14;
    doc.setFontSize(8.5); doc.setTextColor(...t.gris);
    doc.text(subtitulo, M, y);
    y += 20;
  } else {
    y = finMembrete + 40;
    doc.setFont("times", "bold"); doc.setFontSize(12.5); doc.setTextColor(...t.primario);
    espaciado(tituloDoc.toUpperCase(), M, y, { espacio: 1.8 });
    doc.setDrawColor(...t.acento); doc.setLineWidth(1.4); doc.line(M, y + 8, M + 46, y + 8);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(...t.gris);
    doc.text(subtitulo, W - M, y, { align: "right" });
    y += 28;
  }

  // ── Para quién y qué ──
  // Al contratista que cotiza no se le dice para quién es la obra: con el
  // nombre del cliente en la mano, puede ir directo a ofrecerle.
  const datos = [
    ["Proyecto", base],
    !cotizar && ["Cliente", presupuesto.cliente_nombre || ""],
    ["Versión", String(version)],
    !cotizar && validez && ["Validez de la oferta", validez],
  ].filter(d => d && d[1]);
  const conCaja = t.encabezado === "doble";
  autoTable(doc, {
    startY: y, body: datos, theme: "plain", margin: { left: M, right: M },
    tableLineColor: t.linea, tableLineWidth: conCaja ? 0.6 : 0,
    styles: { fontSize: 9, cellPadding: conCaja ? { top: 4, bottom: 4, left: 10, right: 6 } : { top: 2.5, bottom: 2.5, left: 0, right: 6 }, textColor: t.texto },
    columnStyles: { 0: { cellWidth: 120, textColor: t.gris }, 1: { fontStyle: "bold" } },
  });
  y = doc.lastAutoTable.finalY + 18;
  if (t.encabezado === "limpio") { doc.setDrawColor(...t.linea); doc.setLineWidth(0.6); doc.line(M, y - 8, W - M, y - 8); y += 6; }

  // ── LA CARTA, ANTES DEL CUADRO ──
  //
  // Una versión nueva se manda con una frase —"ajustamos algunos rubros"— y el
  // cliente se pasa la tarde cruzando dos PDF de ciento ochenta renglones para
  // encontrar los seis que se movieron. Lo que encuentra así no es lo que uno
  // quería explicarle: encuentra el precio que subió, no por qué subió, y la
  // conversación empieza mal. La memoria de cambios va primero, donde se lee
  // antes que el número.
  // SE DIBUJA COMO LISTA, PORQUE SE ESCRIBIÓ COMO LISTA.
  //
  // En párrafos no se entiende: el que la lee no sabe leer un presupuesto y
  // necesita recorrer los cambios con el dedo. Los títulos en mayúsculas
  // separan, los renglones que empiezan con guión son los cambios —con
  // sangría francesa, para que la segunda línea no parezca otro cambio— y el
  // TOTAL del final va resaltado, que es lo primero que se busca.
  // Sin tabuladores, que llegan al pegar desde Word o Excel: jsPDF los mide
  // como un signo y los escribe como ocho espacios, y el renglón se pasa del
  // margen (lib/textoDelPdf.js). La letra ya está puesta antes de cada partir.
  const renglonesCarta = medible(carta || "").split("\n").map(x => x.trimEnd());
  if (renglonesCarta.some(x => x.trim())) {
    doc.setFont("times", "bold"); doc.setFontSize(10.5); doc.setTextColor(...t.primario);
    espaciado("MEMORIA DE CAMBIOS", M, y, { espacio: 1.4 });
    y += 16;
    const salto = (alto = 12) => { if (y + alto > H - 80) { doc.addPage(); y = 56; } };
    for (const crudo of renglonesCarta) {
      const linea = crudo.trim();
      if (!linea) { y += 5; continue; }
      const esTitulo = /^[A-ZÁÉÍÓÚÑ0-9 ·/]+$/.test(linea) && linea.length < 42;
      const esTotal = /^TOTAL\b/i.test(linea);
      const esItem = /^[-•*]\s+/.test(linea);

      if (esTotal) {
        y += 6; salto(16);
        doc.setFont("helvetica", "bold"); doc.setFontSize(9.5); doc.setTextColor(...t.primario);
        for (const l of doc.splitTextToSize(linea, W - M * 2)) { doc.text(l, M, y); y += 12; }
        continue;
      }
      if (esTitulo) {
        y += 7; salto(14);
        doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); doc.setTextColor(...t.gris);
        espaciado(linea, M, y, { espacio: 0.8 });
        y += 12;
        continue;
      }
      doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...t.texto);
      if (esItem) {
        const cuerpo = linea.replace(/^[-•*]\s+/, "");
        const sangria = 12;
        const partes = doc.splitTextToSize(cuerpo, W - M * 2 - sangria);
        partes.forEach((l, i) => {
          salto();
          if (i === 0) doc.text("•", M, y);
          doc.text(l, M + sangria, y);
          y += 11.5;
        });
      } else {
        for (const l of doc.splitTextToSize(linea, W - M * 2)) { salto(); doc.text(l, M, y); y += 12; }
      }
    }
    // LA MEMORIA SE QUEDA SOLA EN SU HOJA.
    //
    // Abajo del último renglón empezaba el cuadro de rubros, y entonces la
    // lista de cambios pasaba a ser el encabezado del presupuesto: se la
    // saltea para llegar a los números. Es un documento aparte —es lo que uno
    // querría que leyeran primero— y ocupa su hoja, con el membrete y los
    // datos del proyecto arriba. El presupuesto empieza en la siguiente.
    doc.addPage();
    y = 56;
    // Y LA HOJA DEL PRESUPUESTO SE PRESENTA SOLA. La portada con el membrete
    // quedó atrás: una hoja que arranca con la fila de títulos de una tabla no
    // dice de qué presupuesto es, y esa es la hoja que se imprime suelta, se
    // reenvía y se discute en la reunión.
    doc.setFont("times", "bold"); doc.setFontSize(11); doc.setTextColor(...t.primario);
    espaciado(tituloDoc.toUpperCase(), M, y, { espacio: 1.4 });
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...t.gris);
    doc.text([base, cotizar ? "" : presupuesto.cliente_nombre, `v${version}`].filter(Boolean).join("  ·  "),
      W - M, y, { align: "right" });
    y += 10;
    doc.setDrawColor(...t.linea); doc.setLineWidth(0.6); doc.line(M, y, W - M, y);
    y += 16;
  }

  // ── Resumen general: cuánto suma cada capítulo, antes del detalle ──
  //
  // Es como empiezan los presupuestos de algunos clientes: la primera mirada
  // es a los capítulos, y el detalle se lee después para ver de dónde sale
  // cada número. Con extras, cada capítulo dice lo pedido y lo extra.
  if (resumen && !cotizar && formato !== "capitulos" && caps.length) {
    // Con el IVA en cada rubro, el resumen dice lo de cada capítulo con IVA: acá
    // adentro, `caps` y `hojasDoc` son los de conIvaAdentro.
    const { caps, hojas: hojasDoc } = V;
    const conX = caps.some(c => c.hayExtras);
    if (y > H - 160) { doc.addPage(); y = 56; }
    doc.setFont(t.fuenteTitulo, "bold"); doc.setFontSize(9.5); doc.setTextColor(...t.acento);
    espaciado("RESUMEN GENERAL", M, y, { espacio: 1.2 });
    y += 8;
    const sum = k => r2(caps.reduce((s, c) => s + (c[k] || 0), 0));
    // Con varias hojas, cada una con lo que suma y debajo sus capítulos.
    const cuerpo = [], deHoja = [];
    caps.forEach((c, k) => {
      if (hojasDoc && (k === 0 || bloqueDe(caps[k - 1].nombre) !== bloqueDe(c.nombre))) {
        const h = tramoDe(caps, caps.indexOf(c));
        deHoja.push(cuerpo.length);
        cuerpo.push(conX
          ? ["", h.nombre.toUpperCase(), money(h.subtotalBase), h.subtotalExtras ? money(h.subtotalExtras) : "—", money(h.subtotal)]
          : ["", h.nombre.toUpperCase(), money(h.subtotal)]);
      }
      const nom = sinHoja(c.nombre, hojasDoc).toUpperCase();
      cuerpo.push(conX
        ? [c.numero, nom, money(c.subtotalBase), c.hayExtras ? money(c.subtotalExtras) : "—", money(c.subtotal)]
        : [c.numero, nom, money(c.subtotal)]);
    });
    cuerpo.push(conX
      ? ["", "TOTAL", money(sum("subtotalBase")), money(sum("subtotalExtras")), money(sum("subtotal"))]
      : ["", "TOTAL", money(sum("subtotal"))]);
    autoTable(doc, {
      startY: y, margin: { left: M, right: M },
      head: [conX ? ["N°", "Capítulo", "Presupuesto", "Extras", V.adentro ? "Total con IVA" : "Total"] : ["N°", "Capítulo", V.adentro ? "Total con IVA" : "Total"]],
      body: cuerpo, theme: "plain",
      styles: { font: "helvetica", fontSize: 8.5, cellPadding: { top: 4, bottom: 4, left: 5, right: 5 }, textColor: t.texto,
        lineColor: t.linea, lineWidth: { bottom: 0.4 } },
      headStyles: { fontSize: 7.5, fontStyle: "bold", textColor: t.gris, lineColor: t.primario, lineWidth: { bottom: 0.8 } },
      columnStyles: conX
        ? { 0: { cellWidth: 36 }, 2: { cellWidth: 84, halign: "right" }, 3: { cellWidth: 76, halign: "right" }, 4: { cellWidth: 90, halign: "right" } }
        : { 0: { cellWidth: 36 }, 2: { cellWidth: 100, halign: "right" } },
      didParseCell: d => {
        if (d.section === "head" && d.column.index >= 2) d.cell.styles.halign = "right";
        if (d.section === "body" && deHoja.includes(d.row.index)) {
          d.cell.styles.fontStyle = "bold"; d.cell.styles.textColor = t.capTexto;
          d.cell.styles.fillColor = t.capFondo || [244, 246, 245];
        }
        if (d.section === "body" && d.row.index === cuerpo.length - 1) {
          d.cell.styles.fontStyle = "bold"; d.cell.styles.textColor = t.capTexto;
          d.cell.styles.lineWidth = { top: 0.8 }; d.cell.styles.lineColor = t.primario;
        }
      },
    });
    y = doc.lastAutoTable.finalY + 22;
  }

  // ── Los rubros ──
  // ¿Este presupuesto se cobra por etapas? Lo dicen los rubros, no una opción:
  // si hay dos etapas puestas, el documento tiene que decirlo.
  const conEtapas = tieneEtapas(items);
  const tb = tabla(caps, formato, muestraNota(notasRubro, new Set((notasFuera || []).map(String))), conEtapas, hojasDoc, ivaRubros, conEf);
  const soloCaps = formato === "capitulos";
  // CON LA COLUMNA DE ETAPA, TODO SE CORRE UNO. La descripción es la única que
  // se estira; las demás tienen su ancho porque son números y una columna de
  // números que baila se lee mal.
  // Con subcapítulos el número tiene tres partes (12.10.12) y en 36 se parte
  // en dos renglones: la columna se ensancha, y la descripción cede ese lugar.
  const anchoN = [...caps, ...(O?.caps || [])].some(c => c.subcapitulos?.length) ? 46 : 36;
  //
  // CON EL IVA EN CADA RUBRO SON DOS COLUMNAS MÁS en la misma hoja: las de
  // números se angostan y la letra baja medio punto, para que la descripción
  // no quede en una tira. Los anchos alcanzan para un millón con centavos.
  const anchosConIva = soloCaps
    ? (conEtapas
      ? { 0: { cellWidth: 36 }, 2: { cellWidth: 58, halign: "center" }, 3: { cellWidth: 84, halign: "right" },
          4: { cellWidth: 70, halign: "right" }, 5: { cellWidth: 90, halign: "right" } }
      : { 0: { cellWidth: 36 }, 2: { cellWidth: 90, halign: "right" }, 3: { cellWidth: 74, halign: "right" }, 4: { cellWidth: 94, halign: "right" } })
    : (conEtapas
      ? { 0: { cellWidth: anchoN - 4 }, 2: { cellWidth: 44, halign: "center" }, 3: { cellWidth: 36, halign: "center" },
          4: { cellWidth: 44, halign: "right" }, 5: { cellWidth: 52, halign: "right" }, 6: { cellWidth: 60, halign: "right" },
          7: { cellWidth: 50, halign: "right" }, 8: { cellWidth: 64, halign: "right" } }
      : { 0: { cellWidth: anchoN - 2 }, 2: { cellWidth: 38, halign: "center" }, 3: { cellWidth: 46, halign: "right" },
          4: { cellWidth: 54, halign: "right" }, 5: { cellWidth: 62, halign: "right" },
          6: { cellWidth: 52, halign: "right" }, 7: { cellWidth: 66, halign: "right" } });
  // Y CON LA COLUMNA «EN EFECTIVO», una más: los números se angostan otro poco.
  const anchosConEfectivo = soloCaps
    ? (conEtapas
      ? { 0: { cellWidth: 36 }, 2: { cellWidth: 54, halign: "center" }, 3: { cellWidth: 76, halign: "right" },
          4: { cellWidth: 70, halign: "right" }, 5: { cellWidth: 60, halign: "right" }, 6: { cellWidth: 84, halign: "right" } }
      : { 0: { cellWidth: 36 }, 2: { cellWidth: 84, halign: "right" }, 3: { cellWidth: 76, halign: "right" }, 4: { cellWidth: 66, halign: "right" }, 5: { cellWidth: 88, halign: "right" } })
    : (conEtapas
      ? { 0: { cellWidth: anchoN - 4 }, 2: { cellWidth: 40, halign: "center" }, 3: { cellWidth: 32, halign: "center" },
          4: { cellWidth: 40, halign: "right" }, 5: { cellWidth: 48, halign: "right" }, 6: { cellWidth: 54, halign: "right" },
          7: { cellWidth: 52, halign: "right" }, 8: { cellWidth: 44, halign: "right" }, 9: { cellWidth: 58, halign: "right" } }
      : { 0: { cellWidth: anchoN - 2 }, 2: { cellWidth: 34, halign: "center" }, 3: { cellWidth: 42, halign: "right" },
          4: { cellWidth: 50, halign: "right" }, 5: { cellWidth: 58, halign: "right" }, 6: { cellWidth: 56, halign: "right" },
          7: { cellWidth: 48, halign: "right" }, 8: { cellWidth: 62, halign: "right" } });
  const apretada = !!ivaRubros && !soloCaps;
  const anchos = ivaRubros ? (conEf ? anchosConEfectivo : anchosConIva) : soloCaps
    ? (conEtapas
      ? { 0: { cellWidth: 36 }, 2: { cellWidth: 58, halign: "center" }, 3: { cellWidth: 100, halign: "right" } }
      : { 0: { cellWidth: 36 }, 2: { cellWidth: 100, halign: "right" } })
    : (conEtapas
      ? { 0: { cellWidth: anchoN }, 2: { cellWidth: 52, halign: "center" }, 3: { cellWidth: 44, halign: "center" },
          4: { cellWidth: 56, halign: "right" }, 5: { cellWidth: 62, halign: "right" }, 6: { cellWidth: 72, halign: "right" } }
      : { 0: { cellWidth: anchoN }, 2: { cellWidth: 44, halign: "center" }, 3: { cellWidth: 56, halign: "right" },
          4: { cellWidth: 66, halign: "right" }, 5: { cellWidth: 76, halign: "right" } });
  // El cuadro de rubros es una función porque se dibuja dos veces cuando
  // salen los extras opcionales: el del presupuesto y, debajo del total, el
  // de ellos, con las mismas columnas.
  const dibujarRubros = tb => autoTable(doc, {
    startY: y, head: [tb.columnas], body: tb.filas, margin: { left: M, right: M, bottom: 56 },
    styles: { font: "helvetica", fontSize: apretada ? 7.5 : 8,
      cellPadding: { top: 4.5, bottom: 4.5, left: apretada ? 4 : 5, right: apretada ? 4 : 5 }, textColor: t.texto,
      lineColor: t.linea, lineWidth: { bottom: 0.4 }, valign: "middle" },
    headStyles: { fillColor: t.cabeceraFondo || false, textColor: t.cabeceraTexto, fontStyle: "bold", fontSize: apretada ? 7 : 7.5,
      lineColor: t.primario, lineWidth: t.cabeceraFondo ? 0 : { top: 0.8, bottom: 0.8 } },
    alternateRowStyles: { fillColor: t.cabeceraFondo ? [250, 250, 250] : false },
    columnStyles: anchos,
    didParseCell: d => {
      if (d.section === "head") {
        const desde = soloCaps ? (conEtapas ? 3 : 2) : (conEtapas ? 4 : 3);
        if (d.column.index >= desde) d.cell.styles.halign = "right";
        if (!soloCaps && d.column.index === 2) d.cell.styles.halign = "center";
      }
      // La hoja: banda del color de la plantilla, letra blanca. Su subtotal:
      // en negrita, con raya arriba, cerrando la sección.
      if (d.section === "body" && tb.deHoja?.includes(d.row.index)) {
        d.cell.styles.fillColor = t.primario; d.cell.styles.textColor = [255, 255, 255];
        d.cell.styles.fontStyle = "bold"; d.cell.styles.fontSize = 9;
        d.cell.styles.lineWidth = 0;   // una banda entera, sin rayas entre celdas
      }
      if (d.section === "body" && tb.deSubHoja?.includes(d.row.index)) {
        d.cell.styles.fontStyle = "bold"; d.cell.styles.textColor = t.capTexto;
        d.cell.styles.lineWidth = { top: 0.8, bottom: 0.4 }; d.cell.styles.lineColor = t.primario;
      }
      if (d.section === "body" && tb.deCapitulo.includes(d.row.index)) {
        d.cell.styles.fillColor = t.capFondo || false;
        d.cell.styles.fontStyle = "bold";
        d.cell.styles.textColor = t.capTexto;
        if (!t.capFondo) d.cell.styles.lineWidth = { top: 0.6, bottom: 0.4 };
        if (!t.capFondo) d.cell.styles.lineColor = t.primario;
      }
      // El subtítulo de los extras: en negrita y sin el fondo del capítulo,
      // para que se lea como parte de él y no como uno nuevo.
      // "NO COTIZA" en gris y en la columna del total, que es donde se busca.
      if (d.section === "body" && tb.deNoCotiza?.includes(d.row.index)) {
        d.cell.styles.textColor = t.gris;
        if (d.column.index === tb.colTotal) {
          d.cell.styles.fontStyle = "bold"; d.cell.styles.fontSize = 7;
        }
      }
      if (d.section === "body" && tb.deExtras?.includes(d.row.index)) {
        d.cell.styles.fontStyle = "bold";
        d.cell.styles.textColor = t.capTexto;
        d.cell.styles.fillColor = false;
        d.cell.styles.lineWidth = { top: 0.4, bottom: 0.4 };
        d.cell.styles.lineColor = t.primario;
      }
      // El título de un subcapítulo: en negrita y sin el fondo del capítulo,
      // igual que el de los extras, para que se lea como parte de él.
      if (d.section === "body" && tb.deSubcapitulo?.includes(d.row.index)) {
        d.cell.styles.fontStyle = "bold";
        d.cell.styles.textColor = t.capTexto;
        d.cell.styles.fillColor = false;
        d.cell.styles.lineWidth = { top: 0.4, bottom: 0.4 };
        d.cell.styles.lineColor = t.primario;
      }
    },
  });
  dibujarRubros(tb);
  y = doc.lastAutoTable.finalY + 12;

  // ── Los rubros que no se cotizan, al pie del cuadro, con el porqué ──
  const sinCotizar = cotizar ? [] : noCotizados({ capitulos, items });
  if (sinCotizar.length) {
    if (y > H - 120) { doc.addPage(); y = 56; }
    y += 6;
    doc.setFont(t.fuenteTitulo, "bold"); doc.setFontSize(9.5); doc.setTextColor(...t.acento);
    espaciado("RUBROS QUE NO SE COTIZAN", M, y, { espacio: 1.2 });
    y += 8;
    autoTable(doc, {
      startY: y, margin: { left: M, right: M, bottom: 56 }, theme: "plain",
      head: [["Capítulo", "Rubro", "Por qué no se cotiza"]],
      body: sinCotizar.map(r => [r.capitulo.toUpperCase(), r.descripcion, r.motivo || "—"]),
      styles: { font: "helvetica", fontSize: 8, cellPadding: { top: 4, bottom: 4, left: 5, right: 5 }, textColor: t.texto,
        lineColor: t.linea, lineWidth: { bottom: 0.4 }, valign: "top" },
      headStyles: { fontSize: 7.5, fontStyle: "bold", textColor: t.gris, lineColor: t.primario, lineWidth: { bottom: 0.8 } },
      columnStyles: { 0: { cellWidth: 110, textColor: t.gris }, 2: { cellWidth: 170 } },
    });
    y = doc.lastAutoTable.finalY + 12;
  }

  // ── Lo que cuesta cada etapa ──
  //
  // Es la pregunta que trae un presupuesto por etapas: "¿cuánto es la primera?".
  // Va ANTES del total de la obra y no mezclado con él: son dos números que se
  // leen en momentos distintos —uno para decidir qué se contrata ahora, el otro
  // para saber a cuánto se va la obra entera— y juntos en la misma columna se
  // confunden.
  const porEtapa = conEtapas ? subtotalesPorEtapa(items, ivaRubros ? i => ivaRubros.de(i).conIva : undefined) : [];
  if (!cotizar && porEtapa.length > 1) {
    if (y > H - 150) { doc.addPage(); y = 56; }
    autoTable(doc, {
      startY: y, margin: { left: M, right: M },
      head: [["POR ETAPAS", "Rubros", ivaRubros ? "Con IVA" : "Costo directo"]],
      body: porEtapa.map(e => [e.etapa, String(e.rubros), money(e.total)]),
      theme: "plain",
      styles: { fontSize: 9, cellPadding: { top: 4, bottom: 4, left: 8, right: 8 }, textColor: t.texto },
      headStyles: { fontSize: 7.5, fontStyle: "bold", textColor: t.gris },
      columnStyles: { 1: { halign: "right", cellWidth: 70 }, 2: { halign: "right", cellWidth: 120 } },
      didParseCell: d => {
        if (d.section !== "body") return;
        // Lo que todavía no tiene etapa, dicho: es plata cotizada que no está
        // en ninguna, y callarla haría que las etapas no sumen el total sin
        // que nadie sepa por qué.
        if (porEtapa[d.row.index]?.sinEtapa) d.cell.styles.textColor = t.gris;
      },
    });
    y = doc.lastAutoTable.finalY + 12;
  }

  // El cuadro de totales, a la derecha. Lo usan el total del presupuesto y el
  // de los extras opcionales. La última línea es la del total.
  const cuadroDeTotales = filas => {
    // No se parte: el TOTAL solo en la hoja siguiente no se encuentra. Se
    // mide con sus renglones, que ahora pueden ser más.
    if (y > H - 70 - filas.length * 21) { doc.addPage(); y = 56; }
    autoTable(doc, {
      // Ancho para "Honorarios de diseño arquitectónico" en una sola línea.
      startY: y, body: filas, theme: "plain", margin: { left: W - M - 340, right: M },
      styles: { fontSize: 9, cellPadding: { top: 4, bottom: 4, left: 8, right: 5 }, textColor: t.texto },
      columnStyles: { 0: { halign: "right", textColor: t.gris }, 1: { halign: "right", cellWidth: 110 } },
      didParseCell: d => {
        if (d.row.index !== filas.length - 1) return;
        d.cell.styles.fontStyle = "bold"; d.cell.styles.fontSize = 10.5;
        d.cell.styles.textColor = t.totalTexto;
        if (t.totalFondo) d.cell.styles.fillColor = t.totalFondo;
        else { d.cell.styles.lineWidth = { top: 1 }; d.cell.styles.lineColor = t.primario; }
      },
    });
    y = doc.lastAutoTable.finalY + 8;
  };

  // ── LA FORMA DE PAGO, capítulo por capítulo ──
  // Qué parte de cada capítulo va en efectivo. Solo los capítulos que la
  // tienen: los demás van enteros con factura. Lo usan el presupuesto y, si
  // la tienen, sus extras opcionales. La nota de que es referencial va una vez.
  const formaDePago = (pago, titulo, conNota) => {
    if (y > H - 100 - pago.capitulos.length * 17) { doc.addPage(); y = 56; }
    doc.setFont(t.fuenteTitulo, "bold"); doc.setFontSize(9.5); doc.setTextColor(...t.acento);
    espaciado(titulo, M, y, { espacio: 1.2 });
    y += 8;
    const cuadro = cuadroDePago(pago);
    autoTable(doc, {
      startY: y, head: [cuadro.columnas], margin: { left: M, right: M, bottom: 56 },
      // Con rubros marcados: lo que suman y el porcentaje sobre lo demás.
      body: cuadro.filas.map(c => (cuadro.conRubros
        ? [c.nombre, c.rubros > 0 ? money(c.marcados) : "", c.pct > 0 ? porcentajeDice(c.pct) : "", money(c.efectivo), money(c.factura)]
        : [c.nombre, porcentajeDice(c.pct), money(c.subtotal), money(c.efectivo), money(c.factura)])),
      styles: { font: "helvetica", fontSize: 8, cellPadding: { top: 4, bottom: 4, left: 5, right: 5 }, textColor: t.texto,
        lineColor: t.linea, lineWidth: { bottom: 0.4 }, valign: "middle" },
      headStyles: { fillColor: t.cabeceraFondo || false, textColor: t.cabeceraTexto, fontStyle: "bold", fontSize: 7.5,
        lineColor: t.primario, lineWidth: t.cabeceraFondo ? 0 : { top: 0.8, bottom: 0.8 } },
      columnStyles: { 1: { halign: "right", cellWidth: cuadro.conRubros ? 92 : 70 }, 2: { halign: "right", cellWidth: cuadro.conRubros ? 70 : 82 }, 3: { halign: "right", cellWidth: 82 }, 4: { halign: "right", cellWidth: 82 } },
      didParseCell: d => { if (d.section === "head" && d.column.index >= 1) d.cell.styles.halign = "right"; },
    });
    y = doc.lastAutoTable.finalY + 12;
    if (conNota) {
      doc.setFont("helvetica", "italic"); doc.setFontSize(7.5); doc.setTextColor(...t.gris);
      doc.text(doc.splitTextToSize(NOTA_REFERENCIAL, W - 2 * M), M, y);
      y += 20;
    } else {
      y += 6;
    }
  };

  // ── Totales, a la derecha ──
  if (!cotizar) {
    // Con el IVA en cada rubro cada línea del cuadro ya lo trae, y al pie no se
    // suma: acá adentro, `caps`, `tot` y `hojasDoc` son los de conIvaAdentro.
    const { caps, tot, hojas: hojasDoc } = V;
    // Los extras suman aparte: se dice cuánto es lo pedido y cuánto lo extra
    // antes del subtotal, que es la suma de los dos.
    const extras = r2(caps.reduce((s, c) => s + (c.subtotalExtras || 0), 0));
    const filas = [
      // Lo que cuesta cada hoja del Excel original, antes de sumarlas.
      ...(hojasDoc ? hojasDoc.map(h => [h.nombre, money(h.subtotal)]) : []),
      ...(extras ? [["Presupuesto", money(r2(tot.subtotal - extras))], ["Extras", money(extras)]] : []),
      ["Subtotal", money(tot.subtotal)],
      ...tot.honorarios.map(h => [etiquetaHonorario(h), money(h.monto)]),
      // Con una parte en efectivo: lo facturado, su IVA, el total con factura,
      // el total en efectivo y el gran total (Hernán, 9/12/2026).
      // Con el IVA en cada rubro, lo de arriba ya lo trae: solo las dos partes y el gran total.
      ...(pago.hay
        ? renglonesDePago(tot, { ivaAdentro: V.adentro }).map(r => [r.etiqueta, r.k === "total" ? `$ ${money(r.monto)}` : money(r.monto)])
        : [conIva && !V.adentro && [`IVA (${cantidad(tot.iva_pct)} %)`, money(tot.iva)], ["TOTAL", `$ ${money(tot.total)}`]]),
    ].filter(Boolean);
    cuadroDeTotales(filas);
    const notaDelIva = !conIva ? "Los valores no incluyen IVA." : V.adentro ? `Los valores incluyen IVA (${cantidad(tot.iva_pct)} %).` : "";
    if (notaDelIva) {
      doc.setFont("helvetica", "italic"); doc.setFontSize(7.5); doc.setTextColor(...t.gris);
      doc.text(notaDelIva, W - M, y + 4, { align: "right" });
      y += 10;
    }
    y += 16;
    if (pago.hay) formaDePago(pago, TITULO_DE_PAGO, true);
  } else {
    y += 10;
  }

  // ── EXTRAS OPCIONALES: debajo del total, sin sumar ──
  //
  // Hernán, 8/12/2026. Capítulos que se le ofrecen al cliente por si los quiere
  // agregar. Van después del TOTAL, que no los cuenta, con el mismo cuadro de
  // rubros y su valor aparte: lo que serían con los mismos honorarios e IVA
  // del presupuesto. Solo salen si se marcó al exportar.
  if (O) {
    if (y > H - 190) { doc.addPage(); y = 56; }
    y += 4;
    doc.setFont(t.fuenteTitulo, "bold"); doc.setFontSize(9.5); doc.setTextColor(...t.acento);
    espaciado("EXTRAS OPCIONALES", M, y, { espacio: 1.2 });
    y += 11;
    doc.setFont("helvetica", "italic"); doc.setFontSize(7.5); doc.setTextColor(...t.gris);
    doc.text(cotizar ? "Se cotizan aparte." : "No están incluidos en el total del presupuesto.", M, y);
    y += 8;
    dibujarRubros(tabla(O.caps, formato, muestraNota(notasRubro, new Set((notasFuera || []).map(String))), conEtapas, porBloques(O.caps), O.iva, conEf));
    y = doc.lastAutoTable.finalY + 12;
    if (!cotizar) {
      // Con una parte en efectivo, como el presupuesto: lo con factura y su IVA,
      // lo en efectivo, y el total de los extras (Hernán, 9/12/2026).
      cuadroDeTotales([
        ["Subtotal de los extras opcionales", money(VO.tot.subtotal)],
        ...VO.tot.honorarios.map(h => [etiquetaHonorario(h), money(h.monto)]),
        ...(O.pago.hay
          ? renglonesDePago(VO.tot, { ivaAdentro: VO.adentro }).map(r => (r.k === "total"
            ? ["TOTAL DE LOS EXTRAS OPCIONALES", `$ ${money(r.monto)}`] : [r.etiqueta, money(r.monto)]))
          : [conIva && !VO.adentro && [`IVA (${cantidad(VO.tot.iva_pct)} %)`, money(VO.tot.iva)],
            ["TOTAL DE LOS EXTRAS OPCIONALES", `$ ${money(VO.tot.total)}`]]),
      ].filter(Boolean));
      doc.setFont("helvetica", "italic"); doc.setFontSize(7.5); doc.setTextColor(...t.gris);
      doc.text("Este valor no está sumado en el total del presupuesto.", W - M, y + 4, { align: "right" });
      y += 26;
      if (O.pago.hay) formaDePago(O.pago, "FORMA DE PAGO DE LOS EXTRAS OPCIONALES", !pago.hay);
    } else {
      y += 10;
    }
  }

  // ── Notas y condiciones, numeradas ──
  const lista = notas.map(x => medible(x || "").trim()).filter(Boolean);   // sin tabuladores, como la carta
  if (lista.length) {
    if (y > H - 110) { doc.addPage(); y = 56; }
    doc.setFont(t.fuenteTitulo, "bold"); doc.setFontSize(9.5); doc.setTextColor(...t.acento);
    espaciado("NOTAS Y CONDICIONES", M, y, { espacio: 1.2 });
    y += 14;
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.3); doc.setTextColor(...t.texto);
    lista.forEach((texto, i) => {
      const partes = doc.splitTextToSize(texto, W - 2 * M - 18);
      if (y + partes.length * 10.5 > H - 64) { doc.addPage(); y = 56; }
      doc.setTextColor(...t.gris); doc.text(`${i + 1}.`, M, y);
      doc.setTextColor(...t.texto); doc.text(partes, M + 18, y);
      y += partes.length * 10.5 + 4;
    });
    y += 10;
  }

  // ── Firmas ──
  const hayFirma = (firma.nombre || "").trim() || !cotizar;
  const conCliente = aceptacion && !cotizar;
  if (hayFirma || conCliente) {
    if (y + 86 > H - 50) { doc.addPage(); y = 70; }
    const yLinea = y + 42;
    doc.setDrawColor(...t.gris); doc.setLineWidth(0.5);
    const bloque = (x, rotulo, lineas) => {
      doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...t.gris);
      doc.text(rotulo.toUpperCase(), x, y);
      doc.line(x, yLinea, x + 190, yLinea);
      lineas.forEach(([txt, fuerte], k) => {
        doc.setFont("helvetica", fuerte ? "bold" : "normal"); doc.setFontSize(fuerte ? 9 : 8);
        doc.setTextColor(...(fuerte ? t.texto : t.gris));
        doc.text(txt, x, yLinea + 13 + k * 11);
      });
    };
    if (hayFirma) {
      bloque(M, "Elaborado por", [
        [(firma.nombre || "").trim() || " ", true],
        (firma.cargo || "").trim() && [firma.cargo.trim(), false],
        nombreEmpresa && [nombreEmpresa, false],
      ].filter(Boolean));
    }
    if (conCliente) {
      bloque(W - M - 190, "Aceptación del cliente", [
        [presupuesto.cliente_nombre || "Nombre:", true],
        ["Fecha:", false],
      ]);
    }
  }

  // ── Anexo: las fotos de lo cotizado, sin precios (Hernán, 30/12/2026) ──
  // Al final, en hojas aparte, y solo de los rubros que salen en este
  // documento. El que se manda a cotizar no lo lleva: es para el cliente.
  if (fotos?.size && !cotizar) dibujarAnexo(doc, { grupos: gruposDelAnexo([...caps, ...(O?.caps || [])], fotos), t, M, W, H });

  // ── Pie en cada página: qué es, de qué proyecto y cuándo se emitió ──
  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    doc.setDrawColor(...t.linea); doc.setLineWidth(0.4); doc.line(M, H - 38, W - M, H - 38);
  }
  pieDePdf(doc, { elemento: `${tituloDoc} · ${base} · versión ${version}`, proyecto, margen: M * 25.4 / 72, abajo: 26 * 25.4 / 72, color: t.gris });
  return doc;
}

const argb = c => "FF" + c.map(v => v.toString(16).padStart(2, "0")).join("").toUpperCase();

/**
 * El mismo documento en Excel, para el cliente que lo pide así: con el logo,
 * los colores de la plantilla y las cuentas vivas. Cada total es una fórmula
 * —si el cliente mueve una cantidad para ver qué pasa, el Excel se recalcula
 * en vez de quedar con un número que ya no cuadra—. En "Para cotizar" los
 * precios unitarios vienen vacíos y marcados: el contratista los llena y el
 * total sale solo.
 *
 * ExcelJS se carga recién al exportar: pesa, y el resto de la app no lo usa.
 */
export async function excelPresupuesto({ presupuesto, capitulos: losCapitulos, items: losItems, formato = "detallado", plantilla = "minimalista", logo, logo2, empresa = {},
  titulo, validez, conIva = true, ivaEnRubros = false, notas = [], firma = {}, aceptacion = false, membrete, notasRubro = true, notasFuera = [], resumen = false, proyecto = "", opcionales: losExtras = null }) {
  const { items, capitulos, opcionales } = comoSeCuenta(presupuesto, losItems, losCapitulos, losExtras);
  const ExcelJS = (await import("exceljs")).default;
  const t = PLANTILLAS[plantilla] || PLANTILLAS.minimalista;
  const caps = formato === "cotizar" ? sinMarcaDePago(estructura({ capitulos, items })) : estructura({ capitulos, items });
  // Las hojas del Excel original, si vino de varias: cuánto cuesta cada una.
  const hojasDoc = porBloques(caps);
  // La parte en efectivo: no lleva IVA (como en el PDF).
  const pago = parteEnEfectivo(items, capitulos);
  const tot = totalesDe(items, presupuesto, conIva, capitulos);
  const cotizar = formato === "cotizar";
  const soloCapitulos = formato === "capitulos";
  // EL IVA EN CADA RUBRO: dos columnas más, G (IVA) y H (total con IVA), con
  // fórmula sobre el total del renglón. Solo si el documento lleva IVA y
  // precios. Con una parte en efectivo son tres: G lo que va en efectivo, H
  // el IVA de lo demás e I el total con IVA. N es la última columna de la tabla.
  // LOS EXTRAS OPCIONALES (Hernán, 8/12/2026), si se marcó que salgan: van
  // debajo del total, sin sumar. `opcionales` es { capitulos, items }, o null.
  // La columna del efectivo va si el presupuesto o sus extras tienen esa parte.
  const O = opcionalesDelDocumento(opcionales, presupuesto, { conIva, ivaEnRubros, conPrecio: !cotizar, desde: caps.length });
  const lleveIva = ivaEnRubros && conIva && !cotizar;
  const conEf = lleveIva && (pago.hay || !!O?.pago.hay);
  const ivaRubros = lleveIva ? ivaPorRubro(items, presupuesto, conEf ? pago : null) : null;
  const COLS_IVA = !ivaRubros ? [] : conEf ? [["G", "efectivo"], ["H", "iva"], ["I", "conIva"]] : [["G", "iva"], ["H", "conIva"]];
  const N = 6 + COLS_IVA.length;
  const colDe = letra => letra.charCodeAt(0) - 64;
  const letraIva = conEf ? "H" : "G", letraConIva = conEf ? "I" : "H";
  // Lo que suma una columna para un grupo de celdas del total (F12 → G12).
  const enLetra = (celdas, letra) => celdas.map(x => x.replace("F", letra)).join("+");
  const V = conIvaAdentro(caps, tot, ivaRubros);
  const VO = O && conIvaAdentro(O.caps, O.tot, O.iva);
  const numero = (f, c) => { const x = ws.getCell(f, c); x.numFmt = "#,##0.00"; x.alignment = { horizontal: "right" }; };
  // Las notas de rubro que se dejan afuera de ESTE documento.
  const fuera = new Set((notasFuera || []).map(String));
  const lineasMembrete = (membrete ?? [empresa.nombre || "HCA Studio", ...contacto(empresa)]).map(x => String(x || "").trim()).filter(Boolean);
  const nombreEmpresa = lineasMembrete[0] || "";
  const { base, version } = versionDe(presupuesto.nombre);
  const tituloDoc = titulo || FORMATOS[formato].titulo;
  const PRIMARIO = argb(t.primario), TEXTO = argb(t.texto), GRIS = argb(t.gris), LINEA = argb(t.linea), ACENTO = argb(t.acento);
  const LLENAR = "FFFFF8E1";
  const letraTitulo = t.fuenteTitulo === "times" ? "Times New Roman" : "Calibri";

  const wb = new ExcelJS.Workbook();
  wb.creator = nombreEmpresa || "FOREMAN";
  const ws = wb.addWorksheet(FORMATOS[formato].label, {
    views: [{ showGridLines: false }],
    pageSetup: { paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      margins: { left: 0.6, right: 0.6, top: 0.6, bottom: 0.7, header: 0.3, footer: 0.3 } },
    // En el pie de Excel el "&" es un código: el de un nombre se escribe doble.
    headerFooter: { oddFooter: `&L&8${[tituloDoc, String(base || ""), `versión ${version}`, proyecto && !String(base || "").toLowerCase().includes(String(proyecto).toLowerCase()) ? proyecto : ""].filter(Boolean).join(" · ").replace(/&/g, "&&")}&R&8Emitido el ${momentoDeEmision()} · Página &P de &N` },
  });
  ws.columns = [{ width: 7 }, { width: 58 }, { width: 9 }, { width: 11 }, { width: 13 }, { width: 16 },
    ...(ivaRubros ? [...(conEf ? [{ width: 13 }] : []), { width: 13 }, { width: 16 }] : [])];
  const fuente = (extra = {}) => ({ name: "Calibri", size: 10, color: { argb: TEXTO }, ...extra });
  const relleno = c => ({ type: "pattern", pattern: "solid", fgColor: { argb: typeof c === "string" ? c : argb(c) } });
  const linea = (c, style = "thin") => ({ style, color: { argb: c } });

  // ── Membrete ──
  if (logo && logo2) {
    // Dos logos: el primero donde va siempre y el segundo al lado.
    dosLogosEnElExcel([logo, logo2]).forEach((lugar, k) => {
      const id = wb.addImage({ base64: [logo, logo2][k].dataUrl, extension: "png" });
      ws.addImage(id, lugar);
    });
  } else if (logo || logo2) {
    const uno = logo || logo2;
    const id = wb.addImage({ base64: uno.dataUrl, extension: "png" });
    const esc = Math.min(190 / uno.width, 60 / uno.height);
    ws.addImage(id, { tl: { col: 0.15, row: 0.4 }, ext: { width: uno.width * esc, height: uno.height * esc } });
  }
  lineasMembrete.slice(0, 5).forEach((txt, i) => {
    ws.mergeCells(i + 1, 3, i + 1, N);
    const c = ws.getCell(i + 1, 3);
    c.value = txt;
    c.alignment = { horizontal: "right", vertical: "middle" };
    c.font = i === 0 ? fuente({ name: letraTitulo, size: 12, bold: true, color: { argb: PRIMARIO } }) : fuente({ size: 9, color: { argb: GRIS } });
  });
  for (let r = 1; r <= 5; r++) ws.getRow(r).height = 16;
  for (let c = 1; c <= N; c++) ws.getCell(6, c).border = { bottom: linea(PRIMARIO, t.encabezado === "doble" ? "double" : "medium") };
  ws.getRow(6).height = 8;

  // ── Título ──
  ws.mergeCells(8, 1, 8, N);
  const celdaTitulo = ws.getCell(8, 1);
  celdaTitulo.value = t.encabezado === "limpio" ? tituloDoc : tituloDoc.toUpperCase();
  celdaTitulo.font = fuente({ name: letraTitulo, size: 13, bold: t.encabezado !== "limpio", color: { argb: t.encabezado === "banda" ? "FFFFFFFF" : PRIMARIO } });
  celdaTitulo.alignment = { horizontal: t.encabezado === "doble" ? "center" : "left", vertical: "middle", indent: t.encabezado === "banda" ? 1 : 0 };
  if (t.encabezado === "banda") celdaTitulo.fill = relleno(t.primario);
  ws.getRow(8).height = 24;
  ws.mergeCells(9, 1, 9, N);
  ws.getCell(9, 1).value = lugarYFecha(empresa);
  ws.getCell(9, 1).font = fuente({ size: 9, italic: t.encabezado === "doble", color: { argb: GRIS } });
  ws.getCell(9, 1).alignment = { horizontal: t.encabezado === "doble" ? "center" : "left" };

  let fila = 11;
  const datos = [
    ["Proyecto", base],
    !cotizar && ["Cliente", presupuesto.cliente_nombre],
    ["Versión", String(version)],
    !cotizar && validez && ["Validez de la oferta", validez],
  ].filter(d => d && d[1]);
  datos.forEach(([k, v]) => {
    ws.mergeCells(fila, 1, fila, 6);
    ws.getCell(fila, 1).value = { richText: [{ text: `${k}:  `, font: fuente({ color: { argb: GRIS } }) }, { text: String(v), font: fuente({ bold: true }) }] };
    fila++;
  });
  fila++;

  // ── Resumen general: cuánto suma cada capítulo, antes del detalle ──
  if (resumen && !cotizar && !soloCapitulos && caps.length) {
    // Con el IVA en cada rubro, el resumen dice lo de cada capítulo con IVA: acá
    // adentro, `caps` y `hojasDoc` son los de conIvaAdentro.
    const { caps, hojas: hojasDoc } = V;
    const conX = caps.some(c => c.hayExtras);
    ws.mergeCells(fila, 1, fila, 6);
    ws.getCell(fila, 1).value = "RESUMEN GENERAL";
    ws.getCell(fila, 1).font = fuente({ bold: true, color: { argb: PRIMARIO } });
    fila++;
    const tituloTotal = V.adentro ? "Total con IVA" : "Total";
    const cols = conX ? ["N°", "Capítulo", "", "Presupuesto", "Extras", tituloTotal] : ["N°", "Capítulo", "", "", "", tituloTotal];
    const filaResumen = (valores, { cabeza = false, total = false } = {}) => {
      valores.forEach((v, i) => {
        const x = ws.getCell(fila, i + 1);
        x.value = v;
        x.font = fuente(cabeza ? { bold: true, size: 9, color: { argb: GRIS } } : total ? { bold: true } : {});
        x.border = cabeza ? { bottom: linea(PRIMARIO) } : total ? { top: linea(PRIMARIO) } : { bottom: linea(LINEA) };
        if (i >= 3) { x.alignment = { horizontal: "right" }; if (!cabeza) x.numFmt = "#,##0.00"; }
      });
      fila++;
    };
    filaResumen(cols, { cabeza: true });
    caps.forEach((c, k) => {
      if (hojasDoc && (k === 0 || bloqueDe(caps[k - 1].nombre) !== bloqueDe(c.nombre))) {
        const h = tramoDe(caps, caps.indexOf(c));
        filaResumen(conX
          ? [null, h.nombre.toUpperCase(), null, h.subtotalBase, h.subtotalExtras || null, h.subtotal]
          : [null, h.nombre.toUpperCase(), null, null, null, h.subtotal], { total: true });
      }
      const nom = sinHoja(c.nombre, hojasDoc).toUpperCase();
      filaResumen(conX
        ? [c.numero, nom, null, c.subtotalBase, c.hayExtras ? c.subtotalExtras : null, c.subtotal]
        : [c.numero, nom, null, null, null, c.subtotal]);
    });
    const sum = k => r2(caps.reduce((s, c) => s + (c[k] || 0), 0));
    filaResumen(conX
      ? [null, "TOTAL", null, sum("subtotalBase"), sum("subtotalExtras"), sum("subtotal")]
      : [null, "TOTAL", null, null, null, sum("subtotal")], { total: true });
    fila++;
  }

  // ── La tabla ──
  const cabecera = [
    ...(soloCapitulos ? ["N°", "Capítulo", "", "", "", "Total"] : ["N°", "Descripción", "Unidad", "Cantidad", "P. unitario", "Total"]),
    ...(ivaRubros ? titulosIva(conEf) : [])];
  cabecera.forEach((txt, i) => {
    const c = ws.getCell(fila, i + 1);
    c.value = txt;
    c.font = fuente({ bold: true, size: 9, color: { argb: t.cabeceraFondo ? argb(t.cabeceraTexto) : PRIMARIO } });
    if (t.cabeceraFondo) c.fill = relleno(t.cabeceraFondo);
    else c.border = { top: linea(PRIMARIO), bottom: linea(PRIMARIO) };
    c.alignment = { horizontal: i >= 3 ? "right" : i === 2 ? "center" : "left", vertical: "middle" };
  });
  if (soloCapitulos) ws.mergeCells(fila, 2, fila, 5);
  ws.getRow(fila).height = 20;
  ws.pageSetup.printTitlesRow = `${fila}:${fila}`;          // se repite en cada hoja impresa
  fila++;

  const celdasSubtotal = [], celdasExtras = [];
  const celdasDeCap = new Map();   // las celdas que suman cada capítulo (lo pedido y sus extras)
  const celdasEnEfectivo = new Map();   // por capítulo, los rubros con su propio monto en efectivo: { valores, totales }
  // LOS CAPÍTULOS CON SUS RUBROS. Es una función porque se escriben dos veces
  // cuando salen los extras opcionales: los del presupuesto y, debajo del
  // total, los de ellos, con sus propias celdas para sumar.
  const escribirCapitulos = (caps, hojasDoc, ivaRubros, celdasSubtotal, celdasExtras, celdasDeCap) => caps.forEach((c, kCap) => {
    // LA HOJA DEL EXCEL ORIGINAL abre su sección.
    if (hojasDoc && !soloCapitulos && (kCap === 0 || bloqueDe(caps[kCap - 1].nombre) !== bloqueDe(c.nombre))) {
      const h = tramoDe(caps, caps.indexOf(c));
      ws.mergeCells(fila, 1, fila, N);
      const x = ws.getCell(fila, 1);
      x.value = (h?.nombre || "").toUpperCase();
      x.font = fuente({ bold: true, color: { argb: "FFFFFFFF" } });
      x.fill = relleno(t.primario);
      ws.getRow(fila).height = 18;
      fila++;
    }
    const filaCap = fila;
    // Con extras, la fórmula del capítulo suma solo lo pedido: los extras
    // tienen su fila con su propia suma, y contarlos en las dos duplicaría.
    const nBase = c.rubros.filter(r => !r.extra).length;
    const rubroIni = fila + 1, rubroFin = fila + (c.hayExtras ? nBase : c.rubros.length);
    // CON SUBCAPÍTULOS (Hernán, 2/12/2026) cada uno tiene su fila con su suma,
    // y el capítulo suma sus rubros sueltos más las celdas de sus
    // subcapítulos: un rango de corrido contaría dos veces lo de cada uno.
    const renglones = renglonesDe(c);
    const conSubs = !soloCapitulos && (c.subcapitulos || []).length > 0;
    const nSueltos = c.rubros.filter(r => !r.extra && !r.subcapitulo).length;
    const formulaConSubs = [
      nSueltos ? `SUM(F${filaCap + 1}:F${filaCap + nSueltos})` : null,
      ...renglones.map((x, i) => (x.tipo === "sub" ? `F${filaCap + 1 + i}` : null)),
    ].filter(Boolean).join("+");
    ws.getCell(fila, 1).value = c.numero;
    ws.getCell(fila, 2).value = soloCapitulos ? c.nombre : sinHoja(c.nombre, hojasDoc).toUpperCase();
    if (soloCapitulos) {
      ws.mergeCells(fila, 2, fila, 5);
      ws.getCell(fila, 6).value = c.subtotal;
    } else {
      ws.getCell(fila, 6).value = conSubs
        ? { formula: formulaConSubs, result: cotizar ? 0 : c.subtotalBase }
        : nBase || !c.hayExtras
          ? { formula: `SUM(F${rubroIni}:F${rubroFin})`, result: cotizar ? 0 : (c.hayExtras ? c.subtotalBase : c.subtotal) }
          : 0;
    }
    if (ivaRubros) {
      // Lo mismo que el total del capítulo: con extras, solo lo pedido.
      const s = ivaRubros.suma(c.hayExtras && !soloCapitulos ? c.rubros.filter(r => !r.extra) : c.rubros);
      const conFormula = !soloCapitulos && (nBase || !c.hayExtras);
      // Con subcapítulos, las mismas celdas que suma el total, en G y en H.
      const enCol = col => (conSubs ? formulaConSubs.replace(/F(\d+)/g, `${col}$1`) : `SUM(${col}${rubroIni}:${col}${rubroFin})`);
      COLS_IVA.forEach(([L, k]) => { ws.getCell(fila, colDe(L)).value = conSubs || conFormula ? { formula: enCol(L), result: s[k] } : s[k]; });
    }
    for (let k = 1; k <= N; k++) {
      const x = ws.getCell(fila, k);
      if (!soloCapitulos) {
        if (t.capFondo) x.fill = relleno(t.capFondo);
        x.font = fuente({ bold: true, color: { argb: argb(t.capTexto) } });
        x.border = t.capFondo ? { bottom: linea(LINEA) } : { top: linea(PRIMARIO), bottom: linea(LINEA) };
      } else {
        x.font = fuente();
        x.border = { bottom: linea(LINEA) };
      }
    }
    for (let k = 6; k <= N; k++) numero(fila, k);
    celdasSubtotal.push(`F${filaCap}`);
    celdasDeCap.set(c.nombre, [`F${filaCap}`]);
    fila++;
    if (soloCapitulos) return;

    renglones.forEach(ren => {
      // El título de un subcapítulo, con la suma de sus rubros, que vienen
      // debajo. No entra en el subtotal general: el capítulo ya lo suma.
      if (ren.tipo === "sub") {
        ws.getCell(fila, 1).value = ren.numero;
        ws.getCell(fila, 2).value = ren.nombre;
        ws.getCell(fila, 6).value = ren.rubros
          ? { formula: `SUM(F${fila + 1}:F${fila + ren.rubros})`, result: cotizar ? 0 : ren.subtotal }
          : 0;
        if (ivaRubros) {
          const s = ivaRubros.suma(c.rubros.filter(r => !r.extra && r.subcapitulo === ren.nombre));
          COLS_IVA.forEach(([L, k]) => { ws.getCell(fila, colDe(L)).value = ren.rubros ? { formula: `SUM(${L}${fila + 1}:${L}${fila + ren.rubros})`, result: s[k] } : 0; });
        }
        for (let j = 1; j <= N; j++) {
          const y = ws.getCell(fila, j);
          y.font = fuente({ bold: true, color: { argb: argb(t.capTexto) } });
          y.border = { top: linea(LINEA), bottom: linea(LINEA) };
        }
        for (let j = 6; j <= N; j++) numero(fila, j);
        fila++;
        return;
      }
      // El subtítulo de los extras, con la suma de los que vienen debajo.
      if (ren.tipo === "extras") {
        const desde = fila + 1, hasta = fila + ren.rubros;
        ws.getCell(fila, 2).value = "EXTRAS";
        ws.getCell(fila, 6).value = { formula: `SUM(F${desde}:F${hasta})`, result: cotizar ? 0 : c.subtotalExtras };
        if (ivaRubros) {
          const s = ivaRubros.suma(c.rubros.filter(x => x.extra));
          COLS_IVA.forEach(([L, k]) => { ws.getCell(fila, colDe(L)).value = { formula: `SUM(${L}${desde}:${L}${hasta})`, result: s[k] }; });
        }
        for (let j = 1; j <= N; j++) {
          const x = ws.getCell(fila, j);
          x.font = fuente({ bold: true, color: { argb: argb(t.capTexto) } });
          x.border = { top: linea(PRIMARIO), bottom: linea(LINEA) };
        }
        for (let j = 6; j <= N; j++) numero(fila, j);
        celdasSubtotal.push(`F${fila}`);
        celdasDeCap.get(c.nombre)?.push(`F${fila}`);
        celdasExtras.push(`F${fila}`);
        fila++;
        return;
      }
      const r = ren.r;
      // Los rubros con su propio porcentaje en efectivo: con una fórmula sobre
      // su celda, para que lo siga si cambia la cantidad.
      const propio = r.noCotiza ? null : montoPropio(r);
      const deSuPct = propio == null ? null : pctPropio(r) === 100 ? `F${fila}` : `ROUND(F${fila}*${pctPropio(r)}/100,2)`;
      if (propio != null) {
        const suyo = celdasEnEfectivo.get(c.nombre) || { valores: [], totales: [] };
        suyo.valores.push(deSuPct);
        suyo.totales.push(`F${fila}`);
        celdasEnEfectivo.set(c.nombre, suyo);
      }
      // NO COTIZA: en su lugar, sin precio, y el texto donde iría el total
      // (la suma del capítulo no cuenta un texto).
      const valores = r.noCotiza
        ? [r.numero, r.descripcion, r.unidad, r.cantidad, null, "NO COTIZA", ...COLS_IVA.map(() => null)]
        : [r.numero, conNota(r, notasRubro && !fuera.has(String(r.id ?? r.numero ?? "")), undefined, !conEf), r.unidad, r.cantidad, cotizar ? null : r.precio_unitario,
          { formula: `D${fila}*E${fila}`, result: cotizar ? 0 : r2(r.cantidad * r.precio_unitario) },
          // Lo que va en efectivo (con una parte en efectivo), el IVA del
          // renglón y su total con IVA: fórmulas, para que sigan cuadrando si
          // alguien cambia una cantidad en el Excel. El IVA va sobre lo que no
          // está en efectivo.
          ...(conEf ? [deSuPct ? { formula: deSuPct, result: ivaRubros.de(r).efectivo } : ivaRubros.de(r).efectivo] : []),
          ...(ivaRubros ? [
            { formula: conEf ? `(F${fila}-G${fila})*${ivaRubros.tasa}/100` : `F${fila}*${ivaRubros.tasa}/100`, result: ivaRubros.de(r).iva },
            { formula: `F${fila}+${letraIva}${fila}`, result: ivaRubros.de(r).conIva }] : [])];
      valores.forEach((v, i) => {
        const x = ws.getCell(fila, i + 1);
        x.value = v;
        x.font = fuente();
        x.border = { bottom: linea(LINEA) };
        x.alignment = { vertical: "top", wrapText: i === 1, horizontal: i === 2 ? "center" : i >= 3 ? "right" : "left" };
        if (i === 3) x.numFmt = "#,##0.##";
        if (i >= 4) x.numFmt = "#,##0.00";
      });
      // Lo que el contratista tiene que llenar se ve distinto.
      if (cotizar && !r.noCotiza) ws.getCell(fila, 5).fill = relleno(LLENAR);
      if (r.noCotiza) for (let k = 1; k <= N; k++) ws.getCell(fila, k).font = fuente({ color: { argb: GRIS }, bold: k === 6 });
      if (r.descripcion.length > 62) ws.getRow(fila).height = 15 * Math.ceil(r.descripcion.length / 62);
      fila++;
    });
    // Y la cierra con su subtotal: la suma de las celdas de sus capítulos.
    if (hojasDoc && !soloCapitulos && (kCap === caps.length - 1 || bloqueDe(caps[kCap + 1].nombre) !== bloqueDe(c.nombre))) {
      const h = tramoDe(caps, caps.indexOf(c));
      const celdas = (h?.capitulos || []).flatMap(n => celdasDeCap.get(n) || []);
      ws.getCell(fila, 2).value = `SUBTOTAL ${(h?.nombre || "").toUpperCase()}`;
      ws.getCell(fila, 6).value = { formula: celdas.length ? celdas.join("+") : "0", result: cotizar ? 0 : (h?.subtotal || 0) };
      if (ivaRubros) {
        const s = ivaRubros.suma(caps.filter(x => h?.capitulos?.includes(x.nombre)).flatMap(x => x.rubros));
        COLS_IVA.forEach(([L, k]) => { ws.getCell(fila, colDe(L)).value = { formula: celdas.length ? enLetra(celdas, L) : "0", result: s[k] }; });
      }
      for (let j = 1; j <= N; j++) {
        const x = ws.getCell(fila, j);
        x.font = fuente({ bold: true, color: { argb: argb(t.capTexto) } });
        x.border = { top: linea(PRIMARIO, "medium"), bottom: linea(LINEA) };
      }
      for (let j = 6; j <= N; j++) numero(fila, j);
      fila += 2;
    }
  });
  escribirCapitulos(caps, hojasDoc, ivaRubros, celdasSubtotal, celdasExtras, celdasDeCap);

  // ── Los rubros que no se cotizan, al pie del cuadro, con el porqué ──
  const sinCotizar = cotizar ? [] : noCotizados({ capitulos, items });
  if (sinCotizar.length) {
    fila++;
    ws.mergeCells(fila, 1, fila, 6);
    ws.getCell(fila, 1).value = "RUBROS QUE NO SE COTIZAN";
    ws.getCell(fila, 1).font = fuente({ bold: true, color: { argb: PRIMARIO } });
    fila++;
    const filaNo = (cap, rubro, motivo, cabeza = false) => {
      ws.getCell(fila, 1).value = cap;
      ws.getCell(fila, 2).value = rubro;
      ws.mergeCells(fila, 3, fila, 6);
      ws.getCell(fila, 3).value = motivo;
      [1, 2, 3].forEach(k => {
        const x = ws.getCell(fila, k);
        x.font = fuente(cabeza ? { bold: true, size: 9, color: { argb: GRIS } } : k === 1 ? { color: { argb: GRIS } } : {});
        x.border = { bottom: linea(cabeza ? PRIMARIO : LINEA) };
        x.alignment = { vertical: "top", wrapText: true };
      });
      const largo = Math.max(String(rubro).length / 62, String(motivo).length / 40);
      if (largo > 1) ws.getRow(fila).height = 15 * Math.ceil(largo);
      fila++;
    };
    filaNo("Capítulo", "Rubro", "Por qué no se cotiza", true);
    sinCotizar.forEach(r => filaNo(r.capitulo.toUpperCase(), r.descripcion, r.motivo || "—"));
  }

  // ── Totales: fórmulas, para que el Excel siga cuadrando si lo tocan ──
  fila++;
  // Con el IVA en cada rubro el cuadro va debajo de la columna «Total con IVA»
  // (la H, o la I con la columna del efectivo), no de la del total sin IVA, y
  // suma las celdas de esa columna.
  const colT = V.adentro ? colDe(letraConIva) : 6, letraT = V.adentro ? letraConIva : "F";
  const enT = celdas => (V.adentro ? enLetra(celdas, letraConIva) : celdas.join("+"));
  const lineaTotal = (etiqueta, formula, result, { fuerte = false } = {}) => {
    ws.mergeCells(fila, colT - 3, fila, colT - 1);
    const e = ws.getCell(fila, colT - 3), v = ws.getCell(fila, colT);
    e.value = etiqueta;
    e.alignment = { horizontal: "right", vertical: "middle" };
    v.value = { formula, result };
    v.numFmt = fuerte ? '"$ "#,##0.00' : "#,##0.00";
    v.alignment = { horizontal: "right", vertical: "middle" };
    e.font = fuente(fuerte ? { bold: true, size: 11, color: { argb: argb(t.totalTexto) } } : { color: { argb: GRIS } });
    v.font = fuente(fuerte ? { bold: true, size: 11, color: { argb: argb(t.totalTexto) } } : {});
    if (fuerte) {
      [e, v].forEach(x => { if (t.totalFondo) x.fill = relleno(t.totalFondo); else x.border = { top: linea(PRIMARIO, "medium") }; });
      ws.getRow(fila).height = 22;
    }
    return `${letraT}${fila++}`;
  };
  // Lo que cuesta cada hoja del Excel original: la suma de sus capítulos.
  if (hojasDoc && !cotizar) {
    V.hojas.forEach(h => {
      const celdas = h.capitulos.flatMap(n => celdasDeCap.get(n) || []);
      lineaTotal(h.nombre, celdas.length ? enT(celdas) : "0", h.subtotal);
    });
  }
  // Lo pedido y los extras, aparte, antes del subtotal que los suma.
  if (celdasExtras.length && !cotizar) {
    const extras = r2(V.caps.reduce((s, c) => s + (c.subtotalExtras || 0), 0));
    const base = celdasSubtotal.filter(x => !celdasExtras.includes(x));
    lineaTotal("Presupuesto", base.length ? enT(base) : "0", r2(V.tot.subtotal - extras));
    lineaTotal("Extras", enT(celdasExtras), extras);
  }
  const sub = lineaTotal("Subtotal", celdasSubtotal.length ? enT(celdasSubtotal) : "0", cotizar ? 0 : V.tot.subtotal);
  // Un honorario en porcentaje es fórmula sobre el subtotal; uno fijo, su monto.
  // Con el IVA adentro, el porcentaje del subtotal con IVA ya es el honorario
  // con IVA, y al fijo se le suma el suyo.
  // Con una parte en efectivo, el subtotal con IVA no es el costo directo
  // más su IVA (lo en efectivo no lo lleva): el honorario se calcula sobre el
  // costo directo, la columna F, redondeado a centavos como en la pantalla,
  // y se le suma su IVA.
  // Lo usan el presupuesto y sus extras opcionales, cada uno con sus celdas.
  const honorarioEnPct = (h, subCelda, celdasF) => (V.adentro && conEf && celdasF.length
    ? `ROUND((${celdasF.join("+")})*${Number(h.valor) || 0}/100,2)*(1+${tot.iva_pct}/100)`
    : `${subCelda}*${Number(h.valor) || 0}/100`);
  const hon = cotizar ? [] : V.tot.honorarios.map(h => lineaTotal(etiquetaHonorario(h),
    h.tipo === "monto" ? `${Number(h.valor) || 0}${V.adentro ? `*(1+${tot.iva_pct}/100)` : ""}` : honorarioEnPct(h, sub, celdasSubtotal), h.monto));
  const baseIva = hon.length ? `(${[sub, ...hon].join("+")})` : sub;
  // EL PIE CON UNA PARTE EN EFECTIVO (Hernán, 9/12/2026). Lo usan el
  // presupuesto y sus extras opcionales. Devuelve la celda del total en
  // efectivo: su fórmula se termina de escribir más abajo, cuando ya existe
  // el cuadro por capítulo que ella suma.
  const pieConEfectivo = (baseIva, tot, adentro, etiquetaTotal) => {
    if (adentro) {
      // CON EL IVA EN CADA RUBRO lo de arriba ya lo trae: el total con factura es
      // todo menos lo que va en efectivo, que es la suma de su columna (por el
      // cuadro de abajo).
      const celdaEfectivo = `${letraT}${fila + 1}`;
      const de = Object.fromEntries(renglonesDePago(tot, { ivaAdentro: true }).map(r => [r.k, r]));
      // Redondeado a centavos, como en la pantalla: el IVA de cada rubro va sin
      // redondear y el total no puede bailar un centavo.
      const totalF = lineaTotal(de.totalFactura.etiqueta, `ROUND(${baseIva}-${celdaEfectivo},2)`, de.totalFactura.monto);
      const efectivo = lineaTotal(de.efectivo.etiqueta, "0", de.efectivo.monto);
      lineaTotal(etiquetaTotal || de.total.etiqueta, `${totalF}+${efectivo}`, de.total.monto, { fuerte: true });
      return efectivo;
    }
    // Lo facturado, su IVA, el total con factura, el total en efectivo y el
    // gran total. Todo con fórmula: el efectivo es el porcentaje de cada
    // capítulo sobre sus celdas, redondeado como en la pantalla, así que si
    // tocan un precio o un porcentaje el Excel sigue cuadrando. La celda del
    // efectivo está más abajo que las que la usan; se sabe cuál es porque los
    // renglones van seguidos.
    const lleva = conIva && Number(tot.iva_pct) > 0;
    const celdaEfectivo = `${letraT}${fila + (lleva ? 3 : 1)}`;
    const de = Object.fromEntries(renglonesDePago(tot).map(r => [r.k, r]));
    const factura = lineaTotal(de.factura.etiqueta, `${baseIva}-${celdaEfectivo}`, de.factura.monto);
    // El IVA, redondeado a centavos como en la pantalla: así cada celda del pie
    // es un número exacto y la suma no puede bailar un centavo.
    const ivaF = lleva ? lineaTotal(de.iva.etiqueta, `ROUND(${factura}*${tot.iva_pct}/100,2)`, de.iva.monto) : null;
    const totalF = lleva ? lineaTotal(de.totalFactura.etiqueta, `${factura}+${ivaF}`, de.totalFactura.monto) : factura;
    // Su fórmula es la suma del cuadro por capítulo, que se escribe más abajo.
    const efectivo = lineaTotal(de.efectivo.etiqueta, "0", de.efectivo.monto);
    lineaTotal(etiquetaTotal || de.total.etiqueta, `${totalF}+${efectivo}`, de.total.monto, { fuerte: true });
    return efectivo;
  };
  let celdaDelEfectivo = null;
  if (pago.hay && !cotizar) {
    celdaDelEfectivo = pieConEfectivo(baseIva, tot, V.adentro);
  } else {
    // El IVA al pie, solo si no va ya en cada rubro.
    const iva = conIva && !V.adentro ? lineaTotal(`IVA (${cantidad(tot.iva_pct)} %)`, `${baseIva}*${tot.iva_pct}/100`, cotizar ? 0 : tot.iva) : null;
    lineaTotal("TOTAL", [sub, ...hon, iva].filter(Boolean).join("+"), cotizar ? 0 : tot.total, { fuerte: true });
  }
  const notaDelIva = !conIva ? "Los valores no incluyen IVA." : V.adentro ? `Los valores incluyen IVA (${cantidad(tot.iva_pct)} %).` : "";
  if (notaDelIva) {
    ws.mergeCells(fila, colT - 3, fila, colT);
    ws.getCell(fila, colT - 3).value = notaDelIva;
    ws.getCell(fila, colT - 3).font = fuente({ size: 9, italic: true, color: { argb: GRIS } });
    ws.getCell(fila, colT - 3).alignment = { horizontal: "right" };
    fila++;
  }

  // ── LA FORMA DE PAGO, capítulo por capítulo ──
  // Solo los capítulos con una parte en efectivo; los demás van enteros con
  // factura. El valor y las dos partes, con fórmula sobre las celdas del capítulo.
  // Lo usan el presupuesto y, si la tienen, sus extras opcionales, cada uno
  // con sus celdas. La nota de que es referencial va una vez.
  const formaDePago = (pago, celdasDeCap, celdaDelEfectivo, titulo, conNota) => {
    fila++;
    ws.mergeCells(fila, 1, fila, N);
    const tituloPago = ws.getCell(fila, 1);
    tituloPago.value = titulo;
    tituloPago.font = fuente({ name: letraTitulo, bold: true, color: { argb: ACENTO } });
    fila++;
    // El nombre ocupa A y B; el porcentaje va en C, el valor en D, el efectivo
    // en E y lo facturado en F, debajo de la columna del total. Con rubros
    // marcados, C es lo que suman ellos y D el porcentaje sobre lo demás.
    const cuadro = cuadroDePago(pago);
    const colPct = cuadro.conRubros ? 2 : 1;
    const renglonDePago = (celdas, { cabecera = false } = {}) => {
      ws.mergeCells(fila, 1, fila, 2);
      [1, 3, 4, 5, 6].forEach((col, k) => {
        const x = ws.getCell(fila, col);
        x.value = celdas[k];
        x.font = fuente(cabecera ? { bold: true, size: 9, color: { argb: GRIS } } : {});
        // Un valor más ancho que su columna se achica: no sale como «####».
        x.alignment = { horizontal: k === 0 ? "left" : "right", vertical: "middle", wrapText: cabecera || k === 0, shrinkToFit: !cabecera && k > 0 };
        if (!cabecera && k > 0) x.numFmt = k === colPct ? '0.##" %"' : "#,##0.00";
        x.border = { bottom: linea(cabecera ? PRIMARIO : LINEA) };
      });
      if (cabecera) ws.getRow(fila).height = 28;
      fila++;
    };
    renglonDePago(cuadro.columnas, { cabecera: true });
    const enEfectivo = [];
    cuadro.filas.forEach(c => {
      const deCap = celdasDeCap.get(c.nombre) || [];
      const suma = deCap.join("+") || "0";
      const f = fila;
      enEfectivo.push(`E${f}`);
      // Con la columna «En efectivo», lo del capítulo es la suma de esa columna.
      const efectivoDeCap = conEf ? { formula: enLetra(deCap, "G") || "0", result: c.efectivo } : null;
      if (cuadro.conRubros) {
        const suyas = celdasEnEfectivo.get(c.nombre) || { valores: [], totales: [] };
        renglonDePago([c.nombre, suyas.valores.length ? { formula: suyas.valores.join("+"), result: c.marcados } : null, c.pct > 0 ? c.pct : null,
          efectivoDeCap || { formula: `ROUND(C${f}+((${suma})-(${suyas.totales.join("+") || "0"}))*D${f}/100,2)`, result: c.efectivo },
          { formula: `(${suma})-E${f}`, result: c.factura }]);
        return;
      }
      renglonDePago([c.nombre, c.pct, { formula: suma, result: c.subtotal },
        efectivoDeCap || { formula: `ROUND(D${f}*C${f}/100,2)`, result: c.efectivo }, { formula: `D${f}-E${f}`, result: c.factura }]);
    });
    // El total en efectivo del pie suma este cuadro: el porcentaje se escribe
    // en un solo lugar, y si lo cambian en el Excel el pie lo sigue.
    if (celdaDelEfectivo && enEfectivo.length) ws.getCell(celdaDelEfectivo).value = { formula: enEfectivo.join("+"), result: pago.efectivo };
    if (!conNota) return;
    ws.mergeCells(fila, 1, fila, N);
    ws.getCell(fila, 1).value = NOTA_REFERENCIAL;
    ws.getCell(fila, 1).font = fuente({ size: 9, italic: true, color: { argb: GRIS } });
    ws.getCell(fila, 1).alignment = { wrapText: true, vertical: "top" };
    fila++;
  };
  if (pago.hay && !cotizar) formaDePago(pago, celdasDeCap, celdaDelEfectivo, TITULO_DE_PAGO, true);

  // ── EXTRAS OPCIONALES: debajo del total, sin sumar ──
  // Los mismos renglones y las mismas fórmulas, con sus propias celdas: el
  // TOTAL de arriba no las cuenta.
  if (O) {
    fila++;
    ws.mergeCells(fila, 1, fila, N);
    const titulo = ws.getCell(fila, 1);
    titulo.value = cotizar ? "EXTRAS OPCIONALES · se cotizan aparte" : "EXTRAS OPCIONALES · no incluidos en el total del presupuesto";
    titulo.font = fuente({ name: letraTitulo, bold: true, color: { argb: ACENTO } });
    fila++;
    const celdasO = [], celdasDeCapO = new Map();
    escribirCapitulos(O.caps, porBloques(O.caps), O.iva, celdasO, [], celdasDeCapO);
    if (!cotizar) {
      fila++;
      const subO = lineaTotal("Subtotal de opcionales", celdasO.length ? enT(celdasO) : "0", VO.tot.subtotal);
      const honO = VO.tot.honorarios.map(h => lineaTotal(etiquetaHonorario(h), honorarioEnPct(h, subO, celdasO), h.monto));
      const baseO = honO.length ? `(${[subO, ...honO].join("+")})` : subO;
      // CON UNA PARTE EN EFECTIVO, como el presupuesto (Hernán, 9/12/2026): lo
      // con factura, lo en efectivo y el total de los extras.
      let celdaEfO = null;
      if (O.pago.hay) celdaEfO = pieConEfectivo(baseO, O.tot, VO.adentro, "TOTAL DE OPCIONALES");
      else {
        const ivaO = conIva && !VO.adentro ? lineaTotal(`IVA (${cantidad(VO.tot.iva_pct)} %)`, `${baseO}*${VO.tot.iva_pct}/100`, VO.tot.iva) : null;
        lineaTotal("TOTAL DE OPCIONALES", [subO, ...honO, ivaO].filter(Boolean).join("+"), VO.tot.total, { fuerte: true });
      }
      ws.mergeCells(fila, colT - 3, fila, colT);
      ws.getCell(fila, colT - 3).value = "No está sumado en el total del presupuesto.";
      ws.getCell(fila, colT - 3).font = fuente({ size: 9, italic: true, color: { argb: GRIS } });
      ws.getCell(fila, colT - 3).alignment = { horizontal: "right" };
      fila++;
      if (O.pago.hay) formaDePago(O.pago, celdasDeCapO, celdaEfO, "FORMA DE PAGO DE LOS EXTRAS OPCIONALES", !(pago.hay && !cotizar));
    }
  }

  // ── Notas y condiciones ──
  const lista = notas.map(x => String(x || "").trim()).filter(Boolean);
  if (lista.length) {
    fila++;
    ws.mergeCells(fila, 1, fila, 6);
    ws.getCell(fila, 1).value = "NOTAS Y CONDICIONES";
    ws.getCell(fila, 1).font = fuente({ name: letraTitulo, bold: true, color: { argb: ACENTO } });
    fila++;
    lista.forEach((txt, i) => {
      ws.getCell(fila, 1).value = `${i + 1}.`;
      ws.getCell(fila, 1).font = fuente({ size: 9.5, color: { argb: GRIS } });
      ws.getCell(fila, 1).alignment = { vertical: "top", horizontal: "right" };
      ws.mergeCells(fila, 2, fila, 6);
      const x = ws.getCell(fila, 2);
      x.value = txt;
      x.font = fuente({ size: 9.5 });
      x.alignment = { wrapText: true, vertical: "top" };
      ws.getRow(fila).height = 14 * Math.max(1, Math.ceil(txt.length / 100));
      fila++;
    });
  }

  // ── Firmas ──
  const hayFirma = (firma.nombre || "").trim() || !cotizar;
  const conCliente = aceptacion && !cotizar;
  if (hayFirma || conCliente) {
    fila += 3;
    const bloque = (col, lineas) => lineas.forEach(([txt, fuerte], k) => {
      const x = ws.getCell(fila + k, col);
      x.value = txt;
      x.font = fuente(fuerte ? { bold: true } : { size: 9, color: { argb: GRIS } });
      if (k === 0) x.border = { top: linea(GRIS) };
    });
    if (hayFirma) bloque(2, [[(firma.nombre || "").trim() || "Elaborado por", true], ...((firma.cargo || "").trim() ? [[firma.cargo.trim(), false]] : []), ...(nombreEmpresa ? [[nombreEmpresa, false]] : [])]);
    if (conCliente) {
      for (let k = 0; k < 3; k++) ws.mergeCells(fila + k, 4, fila + k, 6);
      bloque(4, [["Aceptación del cliente", true], [presupuesto.cliente_nombre || "Nombre:", false], ["Fecha:", false]]);
    }
    fila += 3;
  }
  ws.pageSetup.printArea = `A1:${String.fromCharCode(64 + N)}${fila}`;

  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
