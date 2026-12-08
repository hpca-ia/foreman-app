import { buscarOCrear } from "../../lib/proveedores";
import { LECTURA, textoDeNova } from "../../lib/modelos";
// La suma del pie la hace el código, no NOVA: es la misma regla que en el
// control de obra, y vive una sola vez en el motor de lectura.
import { montoDe } from "../lectura/aritmetica.js";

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

  const res = await fetch("/api/nova", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: LECTURA, max_tokens: 700,
      system: `Eres NOVA. Lees proformas y cotizaciones de proveedores de construcción en Ecuador y devuelves SOLO JSON, sin markdown:
{"proveedor":"","ruc":"","subtotal":null,"iva":null,"total":null,"validez":"","detalle":"","es_factura":false}
"proveedor" es la razón social o el nombre comercial de QUIEN COTIZA, nunca el cliente.
Escríbelo tal como aparece en el membrete, completo, sin abreviar ni agregar nada.
"subtotal", "iva" y "total" son los tres números del pie, COPIADOS TAL COMO ESTÁN IMPRESOS.
No los calcules, no los completes y no los corrijas: el que no esté escrito va en null.
"validez" es hasta cuándo vale el precio, en YYYY-MM-DD, o "" si no lo dice.
"detalle" es en una línea qué se está cotizando.
"es_factura" es true solo si el papel NO es una cotización sino un documento ya emitido: dice FACTURA, NOTA DE VENTA o RECIBO y tiene su número de documento o su autorización del SRI. Una proforma, una cotización o un presupuesto es false. Si dudas, false.`,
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
  const data = await res.json();
  if (!res.ok || data.error) return { error: data.error?.message || "NOVA no pudo leerla." };
  try {
    const txt = (textoDeNova(data) || "{}").replace(/```json|```/g, "").trim();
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
      // Lo que NOVA cree que es el papel. No decide nada: quien sube elige
      // «cotización» o «factura», y esto solo sirve para avisarle.
      esFactura: p.es_factura === true,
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
 */
export async function leerDocumentoDeCompra(archivo) {
  const b64 = await new Promise(res => {
    const r = new FileReader();
    r.onload = () => res(r.result.split(",")[1]);
    r.readAsDataURL(archivo);
  });
  const esPdf = archivo.type === "application/pdf";

  const res = await fetch("/api/nova", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: LECTURA, max_tokens: 900,
      system: `Eres NOVA. Lees documentos de compra de proveedores de construcción en Ecuador
—facturas, notas de venta, recibos y proformas— y devuelves SOLO JSON, sin markdown:

{"clase":"factura","proveedor":"","ruc":"","numero":"","fecha":"","subtotal":null,"iva":null,"total":null,"detalle":""}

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

"fecha" es la fecha de emisión en YYYY-MM-DD. "" si no se lee.

"subtotal", "iva" y "total" son los tres números del pie, COPIADOS TAL COMO ESTÁN
IMPRESOS. No los calcules, no los completes y no los corrijas: el que no esté
escrito va en null. El total es el número más grande de abajo, no el subtotal.

"detalle" es en una línea qué se compró.

Lo que no puedas leer con seguridad, déjalo vacío. Un dato inventado es peor que
uno en blanco: el blanco se ve y se completa, el inventado se guarda y nadie lo revisa.`,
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
    const p = JSON.parse(txt.match(/\{[\s\S]*\}/)?.[0] || txt);
    const clases = ["factura", "nota_venta", "recibo", "proforma"];
    return {
      clase: clases.includes(p.clase) ? p.clase : "factura",
      proveedor: (p.proveedor || "").trim(),
      ruc: String(p.ruc || "").replace(/\D/g, "").slice(0, 13),
      numero: (p.numero || "").trim().slice(0, 40),
      // Solo si es una fecha de verdad: "15 de marzo" guardado como fecha
      // rompe la planilla, y vacío se completa a mano en dos segundos.
      fecha: /^\d{4}-\d{2}-\d{2}$/.test(p.fecha || "") ? p.fecha : "",
      // La suma la hace el código, no NOVA. Ver montoDe.
      monto: montoDe(p),
      subtotal: p.subtotal == null ? null : Number(p.subtotal) || null,
      iva: p.iva == null ? null : Number(p.iva) || null,
      detalle: (p.detalle || "").trim(),
      // Los renglones, para poder repartir la factura entre varios rubros:
      // una de ferretería trae cemento, varilla y alambre, y eso es
      // albañilería, estructura e instalaciones.
      items: (Array.isArray(p.items) ? p.items : [])
        .filter(x => x && (x.descripcion || Number(x.monto)))
        .map(x => ({
          descripcion: String(x.descripcion || "").trim().slice(0, 90),
          cantidad: Number(x.cantidad) || 0,
          unidad: String(x.unidad || "").trim().slice(0, 10),
          monto: Math.round((Number(x.monto) || 0) * 100) / 100,
        })),
    };
  } catch {
    return { error: "NOVA devolvió algo que no se entiende. Cargalo a mano." };
  }
}
