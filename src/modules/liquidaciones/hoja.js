// LA HOJA IMPRESA DE LA PLANILLA DE LIQUIDACIÓN: qué va escrito y dónde.
//
// Sigue el formato de Hernán (21/12/2026): la tabla de rubros con una columna
// por planilla, en cantidad y en valor, más lo contratado y el saldo («Una por
// planilla + contratado y saldo»); los trabajos adicionales «al final con IVA»;
// los descuentos del período; el saldo de planillas anteriores; el resumen del
// fondo de garantía y del anticipo; el resumen por planilla; las actividades,
// las observaciones y las firmas del superintendente y del residente.
//
// Acá no se dibuja nada y no se suma nada que la base no haya sumado: los
// números vienen de liq_planilla (migración 237). El PDF (pdf.js) y el Excel
// (excel.js) salen de lo mismo.
//
// LOS ANTICIPOS Y LOS ANEXOS (Hernán, 28/12/2026): el anticipo es lo que se le
// entregó de verdad al contratista, pago por pago, y la hoja los lista para
// que se vea qué se está restando; y lleva la lista de los anexos (dibujos,
// fotos, facturas) «que justifiquen lo que se está cobrando o cualquier
// reducción», cada uno con su nota y el renglón al que respalda.

const n = v => (v == null || v === "" || Number.isNaN(Number(v)) ? 0 : Number(v));
const c2 = v => Math.round(n(v) * 100) / 100;

/** $1.234,56 con un guion común para lo negativo: las letras del PDF no traen el signo menos. */
export const dinero = v => `${c2(v) < 0 ? "-" : ""}$${Math.abs(c2(v)).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const cant = v => `${n(v) < 0 ? "-" : ""}${Math.abs(n(v)).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = v => `${n(v).toLocaleString("es-EC", { maximumFractionDigits: 3 })} %`;

/** Solo letras que el PDF sabe escribir. */
export const limpio = t => String(t ?? "")
  .replace(/[\u2212\u2013\u2014]/g, "-")
  .replace(/[\u2018\u2019]/g, "'")
  .replace(/[\u201C\u201D]/g, '"')
  .replace(/\u2026/g, "...")
  .replace(/\u00a0/g, " ")
  .replace(/[^\x00-\xFF]/g, "");

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const partes = f => { const m = String(f || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? { a: +m[1], m: +m[2] - 1, d: +m[3] } : null; };
const fechaLarga = f => { const x = partes(f); return x ? `${x.d} de ${MESES[x.m]} de ${x.a}` : ""; };
const fechaCorta = f => { const x = partes(f); return x ? `${String(x.d).padStart(2, "0")}/${String(x.m + 1).padStart(2, "0")}/${x.a}` : ""; };

/** A qué respalda un archivo de la planilla: «Toda la planilla», «Rubro: …», «Adicional: …», «Descuento: …» o «Anticipo: …». */
export function paraQueEs(a) {
  // El comprobante de un anticipo, que la planilla anexa sola (reglas.js, anexosDeLosAnticipos).
  if (a?.de_anticipo) return a.para || "Anticipo";
  if (!a?.linea_id) return "Toda la planilla";
  const que = a.linea_tipo === "adicional" ? "Adicional" : a.linea_tipo === "descuento" ? "Descuento" : "Rubro";
  return a.linea ? `${que}: ${a.linea}` : que;
}
function periodo(desde, hasta) {
  const a = partes(desde), b = partes(hasta);
  if (!a || !b) return "";
  const fin = `${b.d} de ${MESES[b.m]} de ${b.a}`;
  if (a.a !== b.a) return `${a.d} de ${MESES[a.m]} de ${a.a} al ${fin}`;
  if (a.m !== b.m) return `${a.d} de ${MESES[a.m]} al ${fin}`;
  return `${a.d} al ${fin}`;
}
/** «18/12/2026 10:20», en la hora de Quito. */
function momento(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  const q = new Date(d.getTime() - 5 * 3600 * 1000); // Ecuador continental: UTC-5, sin horario de verano
  const dd = String(q.getUTCDate()).padStart(2, "0"), mm = String(q.getUTCMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${q.getUTCFullYear()} ${String(q.getUTCHours()).padStart(2, "0")}:${String(q.getUTCMinutes()).padStart(2, "0")}`;
}

const MAX_ANTERIORES = 4; // más planillas anteriores que estas se juntan en una columna, para que la hoja entre

/**
 * @param d          lo que devuelve liq_planilla
 * @param proyecto   el nombre del proyecto
 */
export function hojaDeLiquidacion(d, { proyecto = "" } = {}) {
  const p = d.planilla, k = d.contrato;
  const cuentas = d.cuentas || [];
  const esta = cuentas.find(c => Number(c.planilla_id) === Number(p.id)) || {};
  const anteriores = cuentas.filter(c => c.numero < p.numero);
  const final = p.es_final ? " (FINAL)" : "";
  const titulo = `PLANILLA DE LIQUIDACIÓN N° ${p.numero}${final}${k.objeto ? ` · ${String(k.objeto).toUpperCase()}` : ""}`;

  // Las columnas de las planillas anteriores. Si son muchas, las más viejas van juntas.
  const juntas = anteriores.length > MAX_ANTERIORES ? anteriores.slice(0, anteriores.length - MAX_ANTERIORES + 1) : [];
  const sueltas = anteriores.slice(juntas.length);
  const columnas = [
    ...(juntas.length ? [{ texto: `PLANILLAS 1 A ${juntas[juntas.length - 1].numero}`, numeros: juntas.map(c => c.numero) }] : []),
    ...sueltas.map(c => ({ texto: `PLANILLA ${c.numero}`, numeros: [c.numero] })),
  ];
  const actual = `PLANILLA ${p.numero} ACTUAL`;

  const de = (r, col, campo) => (r.por_planilla || []).filter(x => col.numeros.includes(x.numero)).reduce((s, x) => s + n(x[campo]), 0);
  let i = 0;
  const filas = (d.rubros || []).map(r => {
    if (r.es_titulo) return { titulo: r.descripcion };
    i += 1;
    return {
      numero: i, descripcion: r.descripcion, unidad: r.unidad || "", contratado: n(r.contratado), precio: n(r.precio_unitario),
      cantidades: columnas.map(col => de(r, col, "cantidad")), cantidadActual: n(r.esta), cantidadTotal: n(r.acumulado),
      saldo: n(r.saldo), pasa: !!r.pasa,
      valores: columnas.map(col => de(r, col, "valor")), valorActual: n(r.valor_esta), valorTotal: n(r.valor_acumulado),
    };
  });
  const totalValores = columnas.map(col => anteriores.filter(c => col.numeros.includes(c.numero)).reduce((s, c) => s + n(c.base), 0));
  const totalAcumulado = anteriores.reduce((s, c) => s + n(c.base), 0) + n(esta.base);

  const adicionales = (d.otras || []).filter(l => l.tipo === "adicional").map((l, j) => ({
    numero: j + 1,
    descripcion: `${l.descripcion || ""}${l.precio_aprobado_at ? ` · precio aprobado${l.precio_aprobado_nombre ? ` por ${l.precio_aprobado_nombre}` : ""} el ${momento(l.precio_aprobado_at).slice(0, 5)}` : ""}`,
    unidad: l.unidad || "", cantidad: n(l.cantidad), precio: n(l.precio_unitario), valor: n(l.valor_calculado), iva: n(l.iva),
    total: n(l.valor_calculado) + n(l.iva),
  }));
  const descuentos = (d.otras || []).filter(l => l.tipo === "descuento").map((l, j) => ({ numero: j + 1, descripcion: l.descripcion || "", valor: n(l.valor_calculado) }));
  const anterior = anteriores[anteriores.length - 1];
  const saldos = n(esta.saldo_anterior) > 0 && anterior
    ? [{ numero: 1, descripcion: `Saldo de la planilla ${anterior.numero}: se pagaron ${dinero(anterior.pagado)} de ${dinero(anterior.total_a_pagar)}`, valor: n(esta.saldo_anterior) }]
    : [];

  const garantiaAntes = anteriores.reduce((s, c) => s + n(c.garantia), 0);
  const garantia = k.garantia_pct == null ? null : [
    ["Total retenido anterior", c2(garantiaAntes)],
    ["Retenido en esta planilla", c2(esta.garantia)],
    ["Total a esta fecha", c2(garantiaAntes + n(esta.garantia))],
    ...(n(esta.devolucion) > 0 ? [["Devuelto en esta planilla", c2(esta.devolucion)]] : []),
  ];
  // El anticipo es lo entregado, no un % del contrato. Sale cuando hay algo
  // entregado o algo amortizado, tenga o no un % el contrato.
  const amortizadoAntes = anteriores.reduce((s, c) => s + n(c.anticipo), 0);
  const hayAnticipo = n(d.anticipo_total) > 0 || amortizadoAntes > 0 || n(esta.anticipo) > 0;
  const anticipo = !hayAnticipo ? null : [
    ["Anticipos entregados", c2(d.anticipo_total)],
    ["Amortizado antes", c2(amortizadoAntes)],
    ["Amortizado en esta planilla", c2(esta.anticipo)],
    ["Por amortizar", c2(n(d.anticipo_total) - amortizadoAntes - n(esta.anticipo))],
  ];
  const comoSeAmortiza = !hayAnticipo ? ""
    : k.anticipo_pct == null ? "Todo lo entregado se amortiza en la planilla que sigue; lo que sobra pasa a la siguiente."
      : `Cada planilla amortiza el ${pct(k.anticipo_pct)} de lo que liquida, hasta agotar lo entregado.`;
  // Pago por pago: de dónde salió, a nombre de quién y cuánto.
  const anticipos = (d.anticipos || []).map((a, j) => ({
    numero: j + 1, fecha: fechaCorta(a.fecha),
    deDonde: [a.de_donde || "A mano", a.tr ? `TR${a.tr}` : null].filter(Boolean).join(" · "),
    aNombreDe: a.a_nombre_de || "",
    detalle: [a.detalle, a.nota].filter(Boolean).join(" · "),
    monto: n(a.monto),
  }));
  // Los anexos: todos los archivos de la planilla, cada uno con su nota y a qué respalda.
  const anexos = (d.archivos || []).map((a, j) => ({
    // El papel del control ya suele llevar su TR en el nombre: no se repite.
    numero: j + 1, nombre: a.nombre || `Anexo ${j + 1}`, tr: a.tr && !String(a.nombre || "").includes(`TR${a.tr}`) ? `TR${a.tr}` : "",
    para: paraQueEs(a), nota: a.nota || "",
    ruta: a.storage_path || null,
  }));

  const planillas = [...anteriores, esta].map(c => {
    const pagado = c.estado === "pagada" && c.pagado != null ? n(c.pagado) : null;
    const siguiente = c.numero + 1;
    const estado = c.numero === p.numero
      ? (c.estado === "pagada" ? "Pagada" : "Pendiente de pago")
      : pagado == null ? "Pendiente de pago"
        : pagado < c2(c.total_a_pagar) ? `Saldo de ${dinero(c2(c.total_a_pagar) - pagado)} sumado a la planilla ${siguiente}` : "Pagada";
    return [String(c.numero), dinero(c.total_a_pagar), pagado == null ? "-" : dinero(pagado), estado];
  });

  // El resumen por planilla, como al pie de su formato.
  const resCols = [...columnas.map(c => c.texto), actual, "TOTAL ACUMULADO"];
  const porColumna = campo => [
    ...columnas.map(col => anteriores.filter(c => col.numeros.includes(c.numero)).reduce((s, c) => s + n(c[campo]), 0)),
    n(esta[campo]),
    anteriores.reduce((s, c) => s + n(c[campo]), 0) + n(esta[campo]),
  ];
  const resumen = [
    { texto: "PLANILLA A PAGAR", valores: porColumna("base") },
    { texto: `IVA ${pct(k.iva_pct)}`, valores: porColumna("iva") },
    { texto: "VALOR", valores: porColumna("valor"), fuerte: true },
    ...(k.garantia_pct != null ? [{ texto: `DESCUENTO POR FONDO DE GARANTÍA (${pct(k.garantia_pct)})`, valores: porColumna("garantia") }] : []),
    ...(hayAnticipo ? [{ texto: "AMORTIZACIÓN DEL ANTICIPO", valores: porColumna("anticipo") }] : []),
    { texto: "TOTAL", valores: porColumna("total"), fuerte: true },
  ];
  const finales = [
    ...(n(esta.adicionales) > 0 ? [["TRABAJOS ADICIONALES CON IVA (+)", n(esta.adicionales) + n(esta.adicionales_iva)]] : []),
    ...(n(esta.descuentos) > 0 ? [["DESCUENTOS DEL PERÍODO (-)", n(esta.descuentos)]] : []),
    ...(n(esta.devolucion) > 0 ? [["DEVOLUCIÓN DEL FONDO DE GARANTÍA (+)", n(esta.devolucion)]] : []),
    ...(n(esta.saldo_anterior) > 0 ? [["SALDO DE PAGO DE PLANILLAS ANTERIORES (+)", n(esta.saldo_anterior)]] : []),
  ];

  const firmas = [
    { rol: "SUPERINTENDENTE", nombre: p.oficina_nombre || "", cuando: p.oficina_at ? `Aprobó en FOREMAN el ${momento(p.oficina_at)}` : "Sin el visto de la oficina todavía" },
    { rol: "RESIDENTE", nombre: p.residente_nombre || "", cuando: p.residente_at ? `Aprobó en FOREMAN el ${momento(p.residente_at)}` : "Sin el visto del residente todavía" },
  ];

  const archivo = `Planilla de liquidacion ${p.numero} ${k.codigo} ${k.proveedor_nombre}`.replace(/[^\w\s.-]/g, "").replace(/\s+/g, " ").trim().slice(0, 80);
  return {
    titulo, archivo, borrador: p.estado === "borrador",
    cabecera: [
      ["PROYECTO", proyecto || ""],
      ["CONTRATO", [k.codigo, k.fecha ? fechaLarga(k.fecha) : null].filter(Boolean).join(" · ")],
      ["CONTRATISTA", [k.proveedor_nombre, k.proveedor_ruc ? `RUC ${k.proveedor_ruc}` : null].filter(Boolean).join(" · ")],
      ["PERÍODO", periodo(p.desde, p.hasta).toUpperCase()],
    ],
    columnas: columnas.map(c => c.texto), actual, filas, totalValores, totalActual: n(esta.base), totalAcumulado,
    adicionales, descuentos, saldos, iva: pct(k.iva_pct),
    garantia, anticipo, comoSeAmortiza, anticipos, entregado: c2(d.anticipo_total), anexos, planillas, resumenColumnas: resCols, resumen, finales,
    totalAPagar: { texto: `TOTAL A PAGAR PLANILLA ${p.numero}${final}`, valor: n(esta.total_a_pagar) },
    actividades: p.actividades || "", observaciones: p.observaciones || "",
    firmas,
    nota: "Las retenciones del SRI se descuentan al pagar, contra la factura del proveedor.",
  };
}
