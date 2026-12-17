import { buscarOCrear } from "../../lib/proveedores";
import { LECTURA, textoDeNova } from "../../lib/modelos";
// La suma del pie la hace el código, no NOVA: es la misma regla que en el
// control de obra, y vive una sola vez en el motor de lectura.
import { montoDe } from "../lectura/aritmetica.js";
import { datosDelDocumento, listaDeRubros, claveLeida } from "./datosDelDocumento.js";
import { FECHA_DEL_PAPEL } from "../controlObra/fechaDudosa.js";
import { papelLeido, esDeVenta } from "./quePapelEs.js";

// NOVA lee la proforma que acaban de subir.
//
// La misma idea que con las facturas de Control de Obra, en el momento en que
// más sirve: el residente saca la foto de la cotización en la obra y el
// proveedor, el RUC y el monto se llenan solos. Escribirlos a mano desde el
// teléfono es de donde salen "Ferretería Kiwy", "kiwy" y "FERRETERIA KYWI"
// como tres proveedores distintos — NOVA lee el membrete, que es uno solo.
//
// Devuelve lo que entendió; no guarda nada. Quien subió el papel lo revisa
// antes, porque una cotización mal leída se vuelve una compra mal aprobada.

export async function leerProforma(archivo) {
  const b64 = await new Promise(res => {
    const r = new FileReader();
    r.onload = () => res(r.result.split(",")[1]);
    r.readAsDataURL(archivo);
  });
  const esPdf = archivo.type === "application/pdf";

  // EL LUGAR PARA CONTESTAR (Hernán, 17/12/2026: «Subo la factura. Ni la lee
  // ni llena el valor»). El modelo de LECTURA piensa antes de escribir, y lo
  // que piensa cuenta dentro de `max_tokens`. Con 700, una factura —que trae
  // los 49 dígitos de la autorización para copiar con cuidado— podía gastarse
  // todo pensando y devolver la respuesta vacía: el papel quedaba sin
  // proveedor y sin monto, y la orden salía a aprobar así. Ahora piensa poco
  // (copiar es copiar) y le sobra lugar para escribir.
  const res = await fetch("/api/nova", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: LECTURA, max_tokens: 3000, output_config: { effort: "low" },
      system: `Eres NOVA. Lees proformas y cotizaciones de proveedores de construcción en Ecuador y devuelves SOLO JSON, sin markdown:
{"proveedor":"","ruc":"","subtotal":null,"iva":null,"total":null,"validez":"","detalle":"","papel":"cotizacion","clave_acceso":""}
"proveedor" es la razón social o el nombre comercial de QUIEN COTIZA, nunca el cliente.
Escríbelo tal como aparece en el membrete, completo, sin abreviar ni agregar nada.
"subtotal", "iva" y "total" son los tres números del pie, COPIADOS TAL COMO ESTÁN IMPRESOS.
No los calcules, no los completes y no los corrijas: el que no esté escrito va en null.
"validez" es hasta cuándo vale el precio, en YYYY-MM-DD, o "" si no lo dice. ${FECHA_DEL_PAPEL}
"detalle" es en una línea qué se está cotizando.
"papel" dice qué es el papel, con una de estas cuatro palabras:
"cotizacion": una proforma, una cotización o un presupuesto, todavía sin vender;
"factura": dice FACTURA y trae su número de documento (como 001-001-000012345) o su autorización del SRI;
"nota_venta": dice NOTA DE VENTA y trae su número de documento;
"recibo": dice RECIBO y trae su número.
Un papel que dice PROFORMA o COTIZACIÓN es "cotizacion" aunque traiga un número. Si dudas, "cotizacion".
"clave_acceso" son los 49 dígitos seguidos que aparecen como NÚMERO DE AUTORIZACIÓN o CLAVE
DE ACCESO, normalmente debajo del código de barras. Cópialos tal cual, sin espacios ni
guiones. Con eso se le pregunta al SRI qué es el papel, así que un dígito mal copiado hace
fallar la consulta: si no se leen con certeza, devuelve "". Una proforma, una cotización,
un recibo o una nota de venta de papel no la tienen: ahí va "".`,
      messages: [{
        role: "user",
        content: [
          esPdf
            ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: b64 } }
            : { type: "image", source: { type: "base64", media_type: archivo.type || "image/jpeg", data: b64 } },
          { type: "text", text: "Extrae los datos de esta proforma. Solo JSON." },
        ],
      }],
    }),
  });
  // Un corte del servidor no devuelve JSON: es una página de error.
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || data.error) {
    return { error: data?.error?.message || (res.status === 504 ? "NOVA se demoró más de lo que espera el servidor." : "NOVA no pudo leerla.") };
  }
  // SIN UNA LETRA ESCRITA NO SE LEYÓ NADA. Antes se tomaba como «{}»: un papel
  // leído sin proveedor ni monto, y nadie sabía que NOVA no había contestado.
  if (!textoDeNova(data).trim()) {
    return { error: data.stop_reason === "max_tokens" ? "NOVA se quedó sin lugar antes de escribir." : "NOVA no devolvió nada." };
  }
  try {
    const txt = textoDeNova(data).replace(/```json|```/g, "").trim();
    const p = JSON.parse(txt);
    return {
      proveedor: (p.proveedor || "").trim(),
      ruc: (p.ruc || "").trim(),
      // EL IVA LO SUMA EL CÓDIGO, NO NOVA.
      //
      // El pedido anterior decía "si solo hay subtotal, suma el IVA", y eso es
      // pedirle una cuenta a un lector. Una cuenta mal hecha en el monto de una
      // solicitud de compra no se nota: es un número plausible al lado del
      // nombre del proveedor, y nadie vuelve al PDF a comprobarlo.
      //
      // Ahora copia los tres números del pie tal como están impresos y la suma
      // se hace acá. Si el papel trae el total, manda el total: es lo que el
      // proveedor va a cobrar, esté bien sumado o no.
      monto: montoDe(p),
      validez: p.validez || null,
      detalle: (p.detalle || "").trim(),
      // QUÉ ES EL PAPEL (Hernán, 16/12/2026: «NOVA debe saber que es una
      // cotización y que es una factura o nota de venta»). Queda dicho en su
      // fila al subirlo, y quien lo ve lo cambia si NOVA se equivocó.
      papel: papelLeido(p),
      esFactura: esDeVenta(papelLeido(p)),
      // LOS 49 DÍGITOS DE LA AUTORIZACIÓN (Hernán, 15/12/2026: «si es factura
      // dice FACTURA y puedes revisar en el SRI qué es, ya que tiene un
      // número»). Con ellos se le pregunta al SRI: es él el que decide.
      clave: claveLeida(p.clave_acceso),
      iva: p.iva == null ? null : Number(p.iva) || 0,
    };
  } catch {
    return { error: "NOVA devolvió algo que no se entiende. Cargalo a mano." };
  }
}

/**
 * Lo que leyó NOVA pasa por la lista de proveedores antes de guardarse.
 *
 * Si ese RUC ya está, se usa el nombre con el que está guardado y no el del
 * membrete de hoy: así una misma empresa no entra dos veces porque en una
 * factura dice "CIA. LTDA." y en otra "Cía Ltda". El RUC decide, que es lo
 * único que no cambia.
 */
export async function proveedorCanonico({ proveedor, ruc }) {
  if (!proveedor) return { proveedor, ruc };
  const fila = await buscarOCrear({ nombre: proveedor, ruc });
  return { proveedor: fila?.nombre || proveedor, ruc: fila?.ruc || ruc };
}

/**
 * Leer el documento con el que se concreta la compra: factura, nota de venta o
 * recibo.
 *
 * Hermano de `leerProforma`, y hacía falta. Hasta acá NOVA leía el papel UNA
 * sola vez en toda la vida de una compra —la cotización, para aprobarla— y
 * después, cuando llega el documento de verdad, alguien tecleaba a mano el
 * proveedor, el RUC, el número y el total. Justo los datos que más cuesta
 * tipear y donde más caro sale equivocarse: un número de factura mal copiado
 * es una factura que después nadie encuentra, y un RUC mal puesto es un gasto
 * que no cuadra con la contabilidad.
 *
 * Pide además NÚMERO y FECHA, que la proforma no necesita y el documento
 * definitivo sí. Y la CLASE, porque en obra llegan los cuatro y quien carga no
 * tiene por qué saber distinguir una nota de venta de una factura: el papel lo
 * dice y NOVA lo lee.
 *
 * Y LOS RENGLONES, CADA UNO CON SU RUBRO (Hernán, 11/12/2026: «subo la
 * factura que está itemizada y debería poder leer… los ítems y cada uno de
 * los ítems ponerlos en diferentes capítulos y rubros del control»). La
 * ventana de la orden ya tenía dónde mostrarlos y repartirlos, pero a NOVA
 * nunca se le pedían: la factura entraba entera a un solo destino. Se le
 * piden como en el control de obra, con la lista de rubros de la obra para
 * que proponga el de cada renglón; quien carga la factura lo confirma.
 *
 * @param rubros  los rubros de la obra [{ id, capitulo, numero, descripcion }]
 */
export async function leerDocumentoDeCompra(archivo, { rubros = [] } = {}) {
  const b64 = await new Promise(res => {
    const r = new FileReader();
    r.onload = () => res(r.result.split(",")[1]);
    r.readAsDataURL(archivo);
  });
  const esPdf = archivo.type === "application/pdf";

  const res = await fetch("/api/nova", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: LECTURA, max_tokens: 4000,
      system: `Eres NOVA. Lees documentos de compra de proveedores de construcción en Ecuador
—facturas, notas de venta, recibos y proformas— y devuelves SOLO JSON, sin markdown:

{"clase":"factura","proveedor":"","ruc":"","numero":"","fecha":"","subtotal":null,"iva":null,"total":null,"detalle":"","clave_acceso":"",
 "items":[{"descripcion":"","cantidad":0,"unidad":"","unitario":0,"monto":0,"rubro_id":null}]}

"clase" es qué documento es, mirando lo que dice el papel:
  "factura"    dice FACTURA y trae número de autorización del SRI.
  "nota_venta" dice NOTA DE VENTA. Es del régimen simplificado y NO lleva IVA desglosado.
  "recibo"     dice RECIBO, o es un respaldo simple sin formato del SRI.
  "proforma"   dice PROFORMA, COTIZACIÓN o PRESUPUESTO: todavía no es un gasto.
Si no estás seguro, pon "factura" solo si ves número de autorización; si no, "recibo".

"proveedor" es la razón social o el nombre comercial de QUIEN VENDE, nunca el cliente
—el cliente es la constructora—. Escríbelo tal como aparece en el membrete, completo,
sin abreviar ni agregar nada.

"ruc" son los 13 dígitos del que vende, sin espacios ni guiones. "" si no está.

"numero" es el número del documento tal como está impreso, con sus ceros y guiones:
"001-002-000012345". NO el número de autorización, que es largo y va aparte.

"clave_acceso" son los 49 dígitos seguidos que aparecen como NÚMERO DE AUTORIZACIÓN o CLAVE
DE ACCESO, normalmente debajo del código de barras. Cópialos tal cual, sin espacios ni
guiones. Con eso se le pregunta al SRI qué es el papel, así que un dígito mal copiado hace
fallar la consulta: si no se leen con certeza, devuelve "". Una proforma, una cotización,
un recibo o una nota de venta de papel no la tienen: ahí va "".

"fecha" es la fecha de emisión en YYYY-MM-DD. ${FECHA_DEL_PAPEL} "" si no se lee.

"subtotal", "iva" y "total" son los tres números del pie, COPIADOS TAL COMO ESTÁN
IMPRESOS. No los calcules, no los completes y no los corrijas: el que no esté
escrito va en null. El total es el número más grande de abajo, no el subtotal.

"detalle" es en una línea qué se compró.

"items": UNA LÍNEA POR CADA RENGLÓN DEL DOCUMENTO, en el orden en que están impresos.
Una factura de carpintería trae muebles de cocina, closets y puertas, y cada cosa va
a un capítulo distinto de la obra: copiá lo que dice el papel.
  "descripcion" el renglón como está impreso, corto.
  "cantidad" y "unidad" si están; si no, 0 y "".
  "unitario" el precio unitario impreso, sin IVA; 0 si el papel no lo trae.
  "monto" lo que suma ESE renglón, sin IVA, como está impreso.
  "rubro_id" el número del rubro de la lista al que corresponde ESE renglón, o null si
  no estás seguro. Null es mejor que adivinar: quien carga la factura lo elige.
Si la factura trae descuentos o un renglón de transporte, ponelos como un ítem más,
con su signo. Si el documento tiene un solo renglón, va uno solo. Si no podés leer
los renglones, "items" vacío: un ítem inventado es peor que ninguno.

Lo que no puedas leer con seguridad, déjalo vacío. Un dato inventado es peor que
uno en blanco: el blanco se ve y se completa, el inventado se guarda y nadie lo revisa.${listaDeRubros(rubros)}`,
      messages: [{
        role: "user",
        content: [
          esPdf
            ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: b64 } }
            : { type: "image", source: { type: "base64", media_type: archivo.type || "image/jpeg", data: b64 } },
          { type: "text", text: "Extrae los datos de este documento. Solo JSON." },
        ],
      }],
    }),
  });
  const data = await res.json();
  if (!res.ok || data?.error) return { error: data?.error?.message || "NOVA no pudo leerlo." };
  try {
    const txt = (textoDeNova(data) || "{}").replace(/```json|```/g, "").trim();
    return datosDelDocumento(JSON.parse(txt.match(/\{[\s\S]*\}/)?.[0] || txt), rubros);
  } catch {
    return { error: "NOVA devolvió algo que no se entiende. Cargalo a mano." };
  }
}
