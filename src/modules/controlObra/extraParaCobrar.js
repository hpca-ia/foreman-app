// LO QUE LA PROFORMA TRAE Y EL PRESUPUESTO NO TIENE.
//
// Se cotizó X. Se va a la obra, se mide, y hace falta X, Y y T. Esa diferencia
// no es un error de la proforma: es alcance que apareció después de firmar, y
// es plata que sale de la obra. Si no se le cobra al cliente, la paga la
// utilidad — y nadie se entera hasta el cierre, cuando ya no hay con quién
// discutirlo.
//
// El problema no es decidir si se cobra: eso se decide en una conversación. El
// problema es ENCONTRARLO. La proforma tiene cuarenta renglones, el presupuesto
// ciento sesenta, y los tres que no están se ven a ojo solo si alguien se
// sienta a cruzarlos renglón por renglón, que no pasa nunca.
//
// Son dos cosas distintas y se cobran distinto:
//
//   · UN RENGLÓN QUE NO ESTÁ EN NINGÚN RUBRO (la Y, la T). Es trabajo nuevo.
//   · MÁS CANTIDAD DE LA PRESUPUESTADA (la X, que eran 8 y son 12). El rubro
//     existe y su precio ya está acordado: lo que se cobra son las 4 de más, al
//     precio que ya firmó el cliente. Discutir el precio de un rubro que ya
//     está en el contrato es abrir una negociación que no hacía falta.
//
// Sin base de datos: se le pasa lo que devolvió la comparación.

import { claseDelHallazgo } from "./clasesDePartida.js";

const n = v => Number(v) || 0;
const c2 = v => Math.round(n(v) * 100) / 100;

/**
 * @param comparacion lo que devuelve compararContraPresupuesto
 * @returns { nuevos, demas, costo, cuantos }
 */
/**
 * DOS RENGLONES SOBRE EL MISMO RUBRO SE MIRAN JUNTOS, no cada uno contra el
 * rubro entero. El contrato tiene 65 puntos de iluminación; la proforma trae
 * 111 en un renglón y 3 en otro que apunta al mismo rubro. Comparados de a
 * uno salían "46 de más" y "62 de menos" sobre los mismos 65: una orden que
 * cobra y devuelve el mismo rubro.
 *
 * Si los renglones cotizan al mismo precio son el mismo trabajo partido en
 * dos —"en piso" y normal a $33,42— y se suman. Si cotizan a precios
 * distintos casi seguro no son el mismo trabajo: se compara el que se parece
 * en precio al rubro, y el otro vuelve sin rubro, dicho así, para que alguien
 * le señale el suyo.
 */
export function agruparPorRubro(lineas = []) {
  const salida = [];
  const porRubro = new Map();
  for (const l of lineas) {
    // El renglón que va contra VARIOS rubros no se agrupa con nadie: ya es un
    // grupo, y se mide entero contra lo que suman (ver `contraVarios`, abajo).
    // Ni el que REEMPLAZA a su rubro: es otro trabajo, aunque haya dos en el
    // lugar del mismo. El rubro sale una sola vez, al armar la orden.
    if (!l.rubro || l.varios || l.opcion === "reemplaza") { salida.push(l); continue; }
    const k = String(l.rubro.id);
    if (!porRubro.has(k)) porRubro.set(k, []);
    porRubro.get(k).push(l);
  }
  for (const grupo of porRubro.values()) {
    if (grupo.length === 1) { salida.push(grupo[0]); continue; }
    const pus = grupo.map(l => n(l.puProforma));
    const parejos = pus.every(p => p > 0) && Math.max(...pus) <= Math.min(...pus) * 1.25;
    if (parejos) {
      const cantidad = c2(grupo.reduce((t, l) => t + n(l.cantidad), 0));
      const cotizado = c2(grupo.reduce((t, l) => t + n(l.cotizado), 0));
      salida.push({
        ...grupo[0], cantidad, cotizado, monto: cotizado,
        // Juntos valen una sola decisión, si en todos se eligió la misma.
        opcion: grupo.every(l => l.opcion === grupo[0].opcion) ? grupo[0].opcion : undefined,
        puProforma: cantidad ? Math.round((cotizado / cantidad) * 10000) / 10000 : grupo[0].puProforma,
        descripcion: grupo.map(l => l.descripcion).join(" + "),
        juntos: grupo.length,
        porJuntos: `${grupo.length} renglones de la proforma apuntan a este rubro y se suman: `
          + `${grupo.map(l => n(l.cantidad)).join(" + ")} = ${cantidad} ${grupo[0].unidadRubro || grupo[0].unidad || ""}`.trim(),
      });
    } else {
      const vara = n(grupo[0].puRubro);
      const [queda, ...otros] = [...grupo].sort((a, b) => Math.abs(n(a.puProforma) - vara) - Math.abs(n(b.puProforma) - vara));
      salida.push({ ...queda, dudoso: "otro renglón de la proforma apuntaba a este rubro a otro precio y se dejó aparte" });
      for (const o of otros) salida.push({
        ...o, rubro: null, rubroDudoso: queda.rubro,
        dudoso: `apuntaba al mismo rubro que «${String(queda.descripcion || "").slice(0, 50)}» pero a otro precio `
          + `($${c2(o.puProforma)} contra $${c2(queda.puProforma)}): casi seguro es otro trabajo. Señalale su rubro.`,
      });
    }
  }
  return salida;
}

export function loQueNoEstaPresupuestado(comparacion) {
  const lineas = agruparPorRubro(comparacion?.lineas || []);
  const juntos = l => (l.porJuntos ? `${l.porJuntos} · ` : "");
  // Lo que se eligió al mirar los emparejamientos (opcionesDeLaOrden.js) viaja
  // con su diferencia. UN REEMPLAZO ES UNA DIFERENCIA AUNQUE CUESTE LO MISMO:
  // sale un trabajo y entra otro.
  const suOpcion = l => (l.opcion ? { opcion: l.opcion } : {});
  const reemplaza = l => l.opcion === "reemplaza";

  // DE DÓNDE VIENE EL RUBRO CONTRA EL QUE SE COMPARA.
  //
  // Un rubro puede ser del contrato original o haber entrado por una orden de
  // cambio ya aprobada. La diferencia importa al discutirla: si la propuesta
  // nueva cambia una cantidad que YA se modificó en la OC-01, eso no es un
  // adicional nuevo, es la misma conversación por segunda vez — y hay que
  // decirlo antes de mandarle otra orden al cliente por lo mismo.
  const deDonde = r => (r?.origen === "orden_cambio"
    ? `ya venía de una orden de cambio${r.orden_cambio_id ? ` (la N° ${r.orden_cambio_id})` : ""}`
    : null);

  // Trabajo nuevo: la proforma lo cotiza y no hay rubro que lo contenga.
  const nuevos = lineas.filter(l => !l.rubro).map(l => ({
    descripcion: String(l.descripcion || "").slice(0, 400),
    unidad: l.unidad || "u",
    cantidad: n(l.cantidad) || 1,
    costo: c2(l.cotizado),
    costoUnitario: c2(n(l.cotizado) / (n(l.cantidad) || 1)),
    // No hay precio acordado: hay que ponerle uno.
    precioUnitario: null,
    por: l.dudoso || "no está en el presupuesto",
    // Acá los dos textos coinciden —no hay rubro con el cual confundirse— pero
    // se guarda igual: así todas las diferencias se miran del mismo modo.
    textoPapel: l.descripcion || null,
    unidadPapel: l.unidad || null,
    cantidadPapel: n(l.cantidad) || null,
    montoPapel: c2(l.cotizado ?? l.monto) || null,
    hallazgo: "nuevo",
    ...suOpcion(l),
  }));

  // ── EL PRECIO TAMBIÉN SE COMPARA, PERO CONTRA EL COSTO ────────────────────
  //
  // Cantidad y precio son dos diferencias distintas y se resuelven distinto. La
  // cantidad de más se le cobra al cliente al precio que él firmó; el precio es
  // otra conversación, y es con el proveedor.
  //
  // CONTRA EL COSTO, NO CONTRA EL PRECIO AL CLIENTE. El rubro del control tiene
  // el precio de venta: si se comparara el unitario del proveedor contra ese,
  // TODAS las líneas saldrían "más baratas" — y esa diferencia no es un error,
  // es nuestro margen. Lo que dice si el precio está bien es lo que costaba
  // antes, y eso es el costo cargado del rubro.
  //
  // Cuando el rubro no tiene costo cargado —que hoy es casi todo Diners, porque
  // el presupuesto vino de un Excel de precios— no se inventa una diferencia:
  // no se puede juzgar un precio contra algo que no se sabe. Esa propuesta es
  // la primera referencia, y cargarla es lo que hay que hacer.
  // Y CUANDO NO HAY COSTO CARGADO, CONTRA EL PRECIO QUE VIO EL CLIENTE.
  //
  // La vara buena es el costo: contra él se sabe si el proveedor subió. Pero
  // cuando el rubro no tiene costo —todo Diners, porque el presupuesto vino de
  // un Excel de precios— quedarse callado es perder la única comparación que sí
  // existe: el precio que el cliente ya aceptó. Si la proforma nueva viene por
  // debajo de ese precio, esa diferencia es plata del proyecto.
  //
  // No es lo mismo que la otra y por eso se dice contra qué se comparó: contra
  // el costo se mide si se compró MEJOR; contra el precio al cliente se mide la
  // utilidad, que estaba vendida desde el principio. Las dos son beneficio de
  // la casa; una se ganó comprando y la otra vendiendo.
  const varaDe = l => (l.puCosto != null ? l.puCosto : l.puRubro);
  // UN RENGLÓN DEL PAPEL ES UNA SOLA SITUACIÓN.
  //
  // Si trae otra cantidad, es una diferencia de CANTIDAD y nada más: va a la
  // orden de cambio como aumento o como reducción. Antes el mismo renglón
  // salía dos veces —una por la cantidad y otra por el precio de las que ya
  // estaban contratadas— y eso se leía como dos problemas, se decidía dos
  // veces y duplicaba lo que iba a la orden.
  //
  // El precio distinto no se pierde: lo dice la misma tarjeta de la cantidad,
  // y si es más barato llega a Beneficios como eficiencia. Lo que no hace es
  // aparecer como otra diferencia.
  const cambiaCantidad = l => n(l.cantidadRubro) > 0
    && (n(l.cantidad) > n(l.cantidadRubro) * 1.001
      || (n(l.cantidad) > 0 && n(l.cantidad) < n(l.cantidadRubro) * 0.999));
  // ── UN RENGLÓN DEL PAPEL CONTRA VARIOS RUBROS ────────────────────────────
  //
  // Hernán, 18/11/2026, de este módulo: «solo me permite escoger uno y a veces
  // la compra de material afecta a más de un rubro». Y cómo se compara, que lo
  // definió él: «total contra la suma» —el monto del renglón contra la suma
  // de esos rubros—, como diferencia de precio, a favor o en contra. No se
  // compara cantidad: los rubros de un grupo pueden tener unidades distintas.
  //
  // Sale UNA diferencia de precio para el grupo, con todos sus rubros. Contra
  // el costo cargado si lo tienen todos; si no, contra el precio que vio el
  // cliente, igual que con un rubro solo.
  const contraVarios = lineas.filter(l => l.varios).map(l => {
    const contraPrecio = l.costoCargado == null;
    const vara = contraPrecio ? n(l.presupuestado) : n(l.costoCargado);
    const dif = c2(n(l.cotizado) - vara);
    if (Math.abs(dif) <= Math.max(0.01, Math.abs(vara) * 0.001) && !reemplaza(l)) return null;
    const nombres = l.rubrosDelGrupo.map(r => `${r.numero ?? ""} ${String(r.descripcion || "").slice(0, 44)}`.trim());
    return {
      descripcion: `${nombres.join(" + ")} — ${dif > 0 ? "cuesta más" : "cuesta menos"} que lo que suman`.slice(0, 400),
      unidad: "glb",
      cantidad: 1,
      costo: Math.abs(dif),
      costoUnitario: Math.abs(dif),
      precioUnitario: null,
      contraPrecio,
      por: `va contra ${l.rubrosDelGrupo.length} rubros que ${contraPrecio ? "el cliente vio en" : "costaban"} $${c2(vara)} entre todos, `
        + `sin IVA, y el papel lo cotiza en $${c2(l.cotizado)} · se compara el total contra la suma, no la cantidad`,
      textoPapel: l.descripcion || null,
      unidadPapel: l.unidad || null,
      cantidadPapel: n(l.cantidad) || null,
      montoPapel: c2(l.cotizado ?? l.monto) || null,
      rubro_id: l.rubro.id,
      rubros: l.rubrosDelGrupo.map(r => r.id),
      rubro_codigo: l.rubrosDelGrupo.map(r => String(r.numero ?? r.codigo ?? "")).filter(Boolean).join("+"),
      deOrden: l.rubrosDelGrupo.map(deDonde).find(Boolean) || null,
      hallazgo: dif > 0 ? "subio_precio" : "bajo_precio",
      sube: dif > 0,
      varios: true,
      ...suOpcion(l),
    };
  }).filter(Boolean);

  const deUnRubro = lineas.filter(l => {
    const vara = varaDe(l);
    if (!l.rubro || l.varios || vara == null || l.puProforma == null) return false;
    if (cambiaCantidad(l)) return false;
    return reemplaza(l) || Math.abs(l.puProforma - vara) > Math.max(0.01, Math.abs(vara) * 0.001);
  }).map(l => {
    const vara = varaDe(l);
    const contraPrecio = l.puCosto == null;
    // LA DIFERENCIA DE PRECIO SE MIDE SOBRE LA CANTIDAD QUE LOS DOS TIENEN.
    //
    // El rubro son 120 varillas, la proforma cotiza 150 y además a otro precio.
    // Hay dos diferencias y no son la misma: 30 varillas de más —que se le
    // cobran al cliente al precio que firmó— y un precio distinto en las que ya
    // estaban. Si el precio se midiera sobre las 150, las 30 de más contarían
    // dos veces: una como cantidad y otra como precio.
    //
    // Sobre la cantidad común, entonces. Y la diferencia de precio aparece
    // IGUAL cuando la cantidad cambió: eran dos hallazgos que se tapaban uno al
    // otro, y el rubro con más cantidad Y peor precio salía como si solo
    // hubiera cambiado la cantidad.
    const comun = n(l.cantidadRubro) > 0 ? Math.min(n(l.cantidad), n(l.cantidadRubro)) : n(l.cantidad);
    const dif = c2((n(l.puProforma) - n(vara)) * comun);
    return {
      descripcion: `${l.rubro.descripcion || l.descripcion} — ${dif > 0 ? "subió" : "bajó"} de precio`.slice(0, 400),
      unidad: l.unidadRubro || l.unidad || "u",
      cantidad: comun,
      costo: Math.abs(dif),
      costoUnitario: c2(Math.abs(n(l.puProforma) - n(vara))),
      // NO SE LE PONE PRECIO AL CLIENTE: el del contrato está firmado. Si se
      // decide cobrárselo igual —porque aceptó una revisión— se le pone uno en
      // la orden, y esa es una decisión de alguien, no un automatismo.
      precioUnitario: null,
      contraPrecio,
      por: juntos(l) + `${contraPrecio ? "el cliente lo vio a" : "costaba"} $${c2(vara)} y ahora lo cotizan a $${c2(l.puProforma)}`
        + (n(l.cantidad) !== n(l.cantidadRubro) && n(l.cantidadRubro) > 0
          ? ` · sobre las ${comun} ${l.unidadRubro || l.unidad || "u"} que los dos tienen, la cantidad va aparte` : ""),
      // EL RENGLÓN TAL COMO LO ESCRIBIÓ EL PROVEEDOR. La descripción de arriba
      // usa el nombre del rubro del contrato —es lo correcto, lo que cambió es
      // su precio y no su nombre— y entonces el papel desaparece de la
      // pantalla: uno lee un texto, lo va a buscar a la cotización y no está.
      textoPapel: l.descripcion || null,
      unidadPapel: l.unidad || null,
      cantidadPapel: n(l.cantidad) || null,
    montoPapel: c2(l.cotizado ?? l.monto) || null,
      montoPapel: c2(l.cotizado ?? l.monto) || null,
      rubro_id: l.rubro.id,
      rubro_codigo: String(l.rubro.numero ?? l.rubro.codigo ?? ""),
      deOrden: deDonde(l.rubro),
      hallazgo: dif > 0 ? "subio_precio" : "bajo_precio",
      sube: dif > 0,
      ...suOpcion(l),
    };
  });
  // Las diferencias de precio: las de un rubro, y las de un renglón contra varios.
  const otroPrecio = [...deUnRubro, ...contraVarios];

  // Y LO QUE NO SE PUEDE JUZGAR, DICHO. Un rubro sin costo cargado no tiene
  // contra qué comparar el precio: esta propuesta es su primera referencia.
  const sinCostoConocido = lineas.filter(l => l.rubro && l.puCosto == null && l.puProforma != null).length;

  // Más cantidad de la que se presupuestó, del mismo rubro.
  const demas = lineas.filter(l => l.rubro && !l.varios && n(l.cantidad) > n(l.cantidadRubro) * 1.001).map(l => {
    const extra = c2(n(l.cantidad) - n(l.cantidadRubro));
    return {
      descripcion: `${l.rubro.descripcion || l.descripcion} — ${extra} ${l.unidadRubro || l.unidad || "u"} de más`.slice(0, 400),
      unidad: l.unidadRubro || l.unidad || "u",
      cantidad: extra,
      // SOLO LA CANTIDAD, al precio de la propuesta: lo que ese precio tenga de
      // distinto al del contrato se cuenta aparte, en su propia diferencia, y
      // no se le cobra al cliente.
      costo: c2(extra * (n(l.puProforma) || 0)),
      costoUnitario: c2(l.puProforma),
      // EL PRECIO YA ESTÁ ACORDADO: es el del rubro del contrato. Volver a
      // ponerle precio a un rubro que el cliente ya firmó es abrir una
      // negociación que no hacía falta.
      precioUnitario: l.puRubro != null ? c2(l.puRubro) : null,
      por: juntos(l) + `el rubro tiene ${n(l.cantidadRubro)} ${l.unidadRubro || ""} y la proforma trae ${n(l.cantidad)}`.trim(),
      // EL RENGLÓN TAL COMO LO ESCRIBIÓ EL PROVEEDOR. La descripción de arriba
      // usa el nombre del rubro del contrato —es lo correcto, lo que cambió es
      // su precio y no su nombre— y entonces el papel desaparece de la
      // pantalla: uno lee un texto, lo va a buscar a la cotización y no está.
      textoPapel: l.descripcion || null,
      unidadPapel: l.unidad || null,
      cantidadPapel: n(l.cantidad) || null,
    montoPapel: c2(l.cotizado ?? l.monto) || null,
      montoPapel: c2(l.cotizado ?? l.monto) || null,
      rubro_id: l.rubro.id,
      rubro_codigo: String(l.rubro.numero ?? l.rubro.codigo ?? ""),
      deOrden: deDonde(l.rubro),
      hallazgo: "mas_cantidad",
      ...suOpcion(l),
    };
  });

  // ── Y LO QUE FALTA, QUE TAMBIÉN ES UNA DIFERENCIA CON EL CLIENTE ──────────
  //
  // Una liquidación o una propuesta nueva también puede traer MENOS: el rubro
  // se contrató por 120 m² y la liquidación mide 95. Eso no es un ahorro
  // nuestro — es trabajo que no se hizo y que el cliente no tiene por qué
  // pagar. Va en la misma orden de cambio, pero como reducción.
  //
  // Decirlo importa tanto como lo otro: una obra que solo informa los
  // adicionales y se queda callada con las reducciones es una obra a la que el
  // cliente deja de creerle los adicionales.
  const menos = lineas.filter(l => l.rubro && !l.varios && n(l.cantidad) > 0 && n(l.cantidad) < n(l.cantidadRubro) * 0.999).map(l => {
    const falta = c2(n(l.cantidadRubro) - n(l.cantidad));
    return {
      descripcion: `${l.rubro.descripcion || l.descripcion} — ${falta} ${l.unidadRubro || l.unidad || "u"} de menos`.slice(0, 400),
      unidad: l.unidadRubro || l.unidad || "u",
      cantidad: falta,
      costo: c2(falta * (n(l.puProforma) || 0)),
      costoUnitario: c2(l.puProforma),
      precioUnitario: l.puRubro != null ? c2(l.puRubro) : null,
      por: juntos(l) + `el contrato tiene ${n(l.cantidadRubro)} ${l.unidadRubro || ""} y acá figuran ${n(l.cantidad)}`.trim(),
      // EL RENGLÓN TAL COMO LO ESCRIBIÓ EL PROVEEDOR. La descripción de arriba
      // usa el nombre del rubro del contrato —es lo correcto, lo que cambió es
      // su precio y no su nombre— y entonces el papel desaparece de la
      // pantalla: uno lee un texto, lo va a buscar a la cotización y no está.
      textoPapel: l.descripcion || null,
      unidadPapel: l.unidad || null,
      cantidadPapel: n(l.cantidad) || null,
    montoPapel: c2(l.cotizado ?? l.monto) || null,
      montoPapel: c2(l.cotizado ?? l.monto) || null,
      rubro_id: l.rubro.id,
      rubro_codigo: String(l.rubro.numero ?? l.rubro.codigo ?? ""),
      deOrden: deDonde(l.rubro),
      hallazgo: "menos_cantidad",
      quita: true,
      ...suOpcion(l),
    };
  });

  // TODO LO ENCONTRADO SE GUARDA —también lo que quedó a favor, que es lo que
  // nadie registra—, pero no todo se le cobra al cliente: una bajada de precio
  // no es un adicional. Por eso el total de lo que hay que cobrar se arma
  // aparte, y la orden de cambio se hace solo con eso.
  const todo = [...nuevos, ...demas, ...otroPrecio];
  // Las que tocan algo que ya movió una orden anterior: son las que hay que
  // mirar dos veces antes de volver a cobrarlas.
  const sobreOrdenes = [...demas, ...menos].filter(x => x.deOrden);
  // SUBIÓ Y BAJÓ NO SON LO MISMO, Y NO SE RESUELVEN EN EL MISMO LADO.
  //
  // Si el proveedor cotiza POR ENCIMA del costo cargado, eso se come el margen
  // y la conversación es con él. Si cotiza POR DEBAJO, es una EFICIENCIA: plata
  // que queda a favor de la obra porque se compró mejor de lo presupuestado, y
  // eso no es una diferencia con el cliente —no se le cobra ni se le devuelve
  // nada— es un beneficio, y vive en Beneficios.
  //
  // Mezclados en una sola lista, el ahorro se lee como un problema y se
  // descarta con los demás. Y los ahorros son justamente lo que nadie registra:
  // las malas noticias las busca todo el mundo, las buenas no.
  const subieron = otroPrecio.filter(x => x.sube);
  const bajaron = otroPrecio.filter(x => !x.sube);

  return {
    nuevos, demas, menos, otroPrecio, subieron, bajaron, todo, sobreOrdenes, sinCostoConocido,
    // Lo que las bajadas de precio dejan a favor de la obra.
    eficiencia: c2(bajaron.reduce((t, x) => t + x.costo, 0)),
    sobreprecio: c2(subieron.reduce((t, x) => t + x.costo, 0)),
    cuantos: nuevos.length + demas.length + subieron.length,
    // Lo que se le devuelve al cliente, al precio que él firmó.
    aDevolver: c2(menos.reduce((t, x) => t + n(x.precioUnitario) * x.cantidad, 0)),
    costo: c2([...nuevos, ...demas, ...subieron].reduce((t, x) => t + x.costo, 0)),
    // Lo que ya tiene precio acordado se cobra a ese precio; el resto todavía
    // no tiene ninguno y por eso no se puede sumar un total de venta sin
    // inventarlo.
    conPrecio: c2(demas.reduce((t, x) => t + n(x.precioUnitario) * x.cantidad, 0)),
    sinPrecio: nuevos.length,
  };
}

/**
 * Esos hallazgos, como partidas de una orden de cambio.
 *
 * El costo viaja: es lo que dice la proforma y es lo que después mide el margen
 * de la orden. El precio sale del costo más el porcentaje que ponga la oficina,
 * salvo en lo que ya tiene precio acordado en el contrato, que se respeta.
 *
 * @param pct  utilidad a aplicar sobre el costo de lo que no tiene precio
 */
export function partidasParaOrden(hallazgos, pct = 0) {
  const p = n(pct);
  // LO QUE BAJÓ DE PRECIO NO VA EN LA ORDEN. No hay nada que cobrarle al
  // cliente porque el proveedor cotizó más barato: esa plata es nuestra y su
  // lugar es Beneficios. Meterla acá sería mandarle al cliente un adicional por
  // haber comprado bien.
  return [...(hallazgos?.todo || []).filter(x => x.hallazgo !== "bajo_precio"),
    ...(hallazgos?.menos || [])].map(x => ({
    tipo: x.quita ? "quita" : "aumenta",
    // QUÉ CLASE DE CAMBIO ES, para que la orden lo diga: trabajo nuevo que no
    // estaba cotizado, o más o menos cantidad de un rubro del contrato. Acá se
    // sabe de entrada —es justo lo que la comparación encontró— y en la orden,
    // sin esto, lo nuevo sale mezclado con lo que solo cambió de medida.
    clase: x.quita ? "menos" : claseDelHallazgo(x.hallazgo),
    descripcion: x.descripcion,
    unidad: x.unidad,
    cantidad: x.cantidad,
    costo_unitario: x.costoUnitario,
    precio_unitario: x.precioUnitario != null ? x.precioUnitario : c2(x.costoUnitario * (1 + p / 100)),
    rubro_codigo: x.rubro_codigo || "",
    obra_rubro_id: x.rubro_id || "",
  }));
}

/** El titular, para no tener que armarlo en cada pantalla. */
export function comoSeDice(h) {
  if (!h.cuantos && !h.menos?.length && !h.otroPrecio?.length) return null;
  // Lo que quedó a favor se dice con sus propias palabras: no es algo que haya
  // que cobrar, y sumarlo al titular de los adicionales lo convertiría en uno.
  if (!h.cuantos && !h.menos?.length && h.bajaron?.length) {
    return `${h.bajaron.length} ${h.bajaron.length === 1 ? "rubro lo cotizan" : "rubros los cotizan"} por debajo `
      + `de lo que vale para la obra · $${h.eficiencia.toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} a favor`;
  }
  const partes = [];
  if (h.nuevos.length) partes.push(`${h.nuevos.length} ${h.nuevos.length === 1 ? "renglón que no está" : "renglones que no están"} en el presupuesto`);
  if (h.demas.length) partes.push(`${h.demas.length} ${h.demas.length === 1 ? "rubro con más cantidad" : "rubros con más cantidad"} de la presupuestada`);
  if (h.menos.length) partes.push(`${h.menos.length} ${h.menos.length === 1 ? "rubro con menos" : "rubros con menos"} de lo contratado`);
  if (h.subieron?.length) partes.push(`${h.subieron.length} ${h.subieron.length === 1 ? "rubro más caro" : "rubros más caros"} de lo que vale`);
  return `${partes.join(" y ")} · $${h.costo.toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} de costo`;
}
