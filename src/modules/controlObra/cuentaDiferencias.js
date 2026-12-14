// QUÉ SE DECIDIÓ CON CADA DIFERENCIA, Y CÓMO VA EL ANÁLISIS.
//
// Vive aparte de la base porque es lo único de todo esto que se puede probar
// sin un navegador — y es lo que decide qué se le cobra a un cliente.

/** Lo que se decidió con cada diferencia, y qué significa. */
export const DECISIONES = {
  pendiente: { label: "Sin decidir", pista: "Todavía se está discutiendo" },
  cobrar: {
    label: "Se le cobra al cliente",
    pista: "Entra en la orden de cambio que el cliente firma y paga",
  },
  // UN RUBRO NUEVO EN LUGAR DE OTRO (Hernán, 14/12/2026): «se suma y la ODC
  // resta el del contrato». La cuenta vive en reemplazoEnLaOrden.js.
  reemplaza: {
    label: "Reemplaza al rubro del contrato",
    pista: "Entra por su valor total y sale el rubro del contrato contra el que se comparó: el cliente paga la diferencia, o se le descuenta",
  },
  // LAS DOS QUE NO SE LE COBRAN AL CLIENTE, Y QUE NO SON LO MISMO.
  //
  //   · YA ESTABA INCLUIDO es una respuesta AL PROVEEDOR: eso que está
  //     cotizando aparte ya forma parte de lo que se le contrató, así que no se
  //     le paga. No sale plata de ningún lado; la conversación es con él, y lo
  //     que hay que poder señalar es en qué rubro estaba, porque es lo que va a
  //     pedir cuando vuelva a reclamarlo.
  //
  //   · LO PAGAMOS NOSOTROS es una decisión SOBRE NUESTRA PLATA: el trabajo es
  //     real y hay que hacerlo, el cliente no lo va a pagar aparte, y sale de
  //     un rubro del contrato que ya está vendido. El cliente no aprueba nada
  //     —ya lo pagó cuando firmó ese rubro— y lo que ese rubro tenga de más
  //     entre su precio y lo que de verdad costó queda a favor del proyecto.
  //
  // Dicho de una: en la primera no se gasta, en la segunda se gasta de un
  // rubro propio. Por eso la segunda llega a Beneficios y la primera no.
  incluido: {
    label: "Ya estaba incluido",
    pista: "Ya es parte de lo que se le contrató al proveedor: no se le paga aparte. Señalá en qué rubro estaba",
  },
  nuestro: {
    label: "Lo pagamos nosotros",
    pista: "Se hace con la plata de un rubro ya contratado: el cliente no aprueba nada y lo que sobre de ese rubro queda a favor",
  },
  // EL "NO" AL PROVEEDOR QUE NO CABE EN UNA ETIQUETA.
  //
  // "Ya estaba incluido" trae su razón puesta: el contrato ya lo cubre. Pero
  // hay renglones que no se pagan por otra cosa —no se hizo, se hizo mal, nadie
  // lo autorizó, viene cobrado dos veces—, y marcarlos como "ya estaba" deja en
  // el papel una razón que no es la verdadera.
  //
  // Acá la razón va ESCRITA, y es lo único que importa: el proveedor va a
  // volver a reclamarlo, y lo que se le pone delante es el PDF con el renglón,
  // el monto, el porqué y el nombre de quien lo decidió. Un "no se paga" sin
  // nota es una decisión que no se puede defender.
  //
  // No sale plata de ningún lado: no va a la orden de cambio y no llega a
  // Beneficios.
  no_se_paga: {
    label: "No se paga",
    pista: "No se le paga al proveedor: no se hizo, no se autorizó o no corresponde. Escribí por qué: la nota sale en el PDF como respaldo",
  },
  // UN AHORRO NO ES UNA DIFERENCIA CON EL CLIENTE.
  //
  // Si el proveedor cotiza por debajo del costo cargado, no hay nada que
  // cobrar ni que devolver: el cliente paga el precio que firmó y nosotros
  // compramos mejor. Eso es una eficiencia, y vive en Beneficios.
  eficiencia: {
    label: "Es eficiencia nuestra",
    pista: "Se compró por debajo de lo presupuestado: no se le cobra al cliente, se registra en Beneficios",
  },
};

/**
 * CÓMO SE LLAMA LA DECISIÓN EN ESE RENGLÓN. «Se le cobra al cliente» en un
 * rubro que vino de menos decía lo contrario de lo que hace, que es
 * descontárselo. Los nombres son los mismos que se eligen al mirar los
 * emparejamientos (opcionesDeLaOrden.js).
 */
export function comoSeLlama(decision, hallazgo) {
  const deCantidad = hallazgo === "mas_cantidad" || hallazgo === "menos_cantidad";
  if (decision === "cobrar" && deCantidad) return "Solo actualizar la cantidad";
  if (decision === "cobrar" && hallazgo === "nuevo") return "Es un rubro nuevo: se le cobra al cliente";
  if (decision === "nuestro" && (deCantidad || hallazgo === "subio_precio")) return "Se mantiene el rubro del contrato";
  return DECISIONES[decision]?.label || "";
}

/**
 * QUÉ SE PUEDE DECIDIR CON CADA HALLAZGO.
 *
 * Ofrecer las cuatro siempre deja elegir las dos que no son: cobrarle al
 * cliente porque compramos más barato, o anotar como eficiencia nuestra un
 * trabajo que no está en el contrato. Un botón que no corresponde no es una
 * opción de más: es la respuesta equivocada al alcance de un clic.
 */
export function decisionesPara(hallazgo) {
  // REEMPLAZAR ES PARA LO QUE TIENE RUBRO, cueste más o cueste menos: lo nuevo
  // no tiene qué sacar hasta que alguien señale cuál.
  const reemplazable = !!hallazgo && hallazgo !== "nuevo";
  const todas = Object.keys(DECISIONES).filter(k => k !== "pendiente" && (k !== "reemplaza" || reemplazable));
  // "NO SE PAGA" ES UN NO A PLATA QUE EL PROVEEDOR PIDE DE MÁS. Donde la
  // diferencia ya es a favor —lo cotiza más barato, o trae menos cantidad— no
  // hay nada que negarle, y el botón ahí solo serviría para equivocarse.
  if (hallazgo === "bajo_precio") return todas.filter(k => k !== "cobrar" && k !== "no_se_paga");
  if (hallazgo === "menos_cantidad") return todas.filter(k => k !== "eficiencia" && k !== "no_se_paga");
  // UNA SUBIDA DE PRECIO NO SE COBRA SUELTA. «Subió $400» no es un trabajo que
  // el cliente pueda aprobar, y el precio que firmó no se mueve porque el
  // proveedor haya subido el suyo. Se conversa con él y no se le paga; o lo
  // paga el contrato, con la plata de ese rubro; o va entero a la orden de
  // cambio y sale el rubro contra el que se comparó.
  if (hallazgo === "subio_precio") return todas.filter(k => k !== "eficiencia" && k !== "cobrar");
  return todas.filter(k => k !== "eficiencia");
}

/** ¿Este renglón va a la orden de cambio? Cobrado, o reemplazando a su rubro. */
export const vaALaOrden = l => l?.decision === "cobrar" || l?.decision === "reemplaza";

/** Cómo va un análisis, para poder tener varios abiertos sin perderse. */
export function comoVa(lineas = []) {
  const sinDecidir = lineas.filter(l => l.decision === "pendiente").length;
  const aCobrar = lineas.filter(vaALaOrden);
  // LO QUE SE DEVUELVE NO SE SUMA CON LO QUE SE COBRA.
  //
  // Un renglón con menos cantidad decidido "se cobra" quiere decir que entra en
  // la orden —como reducción—, no que le sumamos plata al cliente. Contarlo en
  // el mismo total deja el titular diciendo que se le cobran $500 cuando se le
  // cobran $300 y se le devuelven $200, que es otra conversación.
  // Lo que reemplaza a su rubro entra por lo que cotiza el papel, no por la diferencia.
  const loQueEntra = l => Number(l.decision === "reemplaza" ? l.monto_papel ?? l.monto : l.monto) || 0;
  const suma = ls => Math.round(ls.reduce((t, l) => t + loQueEntra(l), 0) * 100) / 100;
  const seCobran = aCobrar.filter(l => l.hallazgo !== "menos_cantidad");
  const seDevuelven = aCobrar.filter(l => l.hallazgo === "menos_cantidad");
  // Lo que quedó a favor nuestro se cuenta aparte de lo que se le cobra al
  // cliente: son dos plata distintas y van a dos lados distintos.
  const eficiencias = lineas.filter(l => l.decision === "eficiencia");
  // Lo que se le niega al proveedor, aparte de todo lo demás: no es plata del
  // cliente ni nuestra, y lo que hay que saber es cuánto es y si cada uno
  // tiene escrito por qué.
  const noSePagan = lineas.filter(l => l.decision === "no_se_paga");
  // REVISADO NO ES DECIDIDO. Un renglón mirado y dejado a propósito para
  // hablarlo el lunes no es lo mismo que uno que nadie abrió, y sin
  // distinguirlos volver al análisis obliga a empezar desde arriba.
  const revisadas = lineas.filter(l => !!l.revisado_at || l.decision !== "pendiente");
  const anotadas = lineas.filter(l => String(l.nota || "").trim());
  const miradasSinDecidir = lineas.filter(l => !!l.revisado_at && l.decision === "pendiente");
  return {
    total: lineas.length,
    sinDecidir,
    aCobrar: seCobran.length,
    monto: suma(seCobran),
    aDevolver: seDevuelven.length,
    montoDevuelto: suma(seDevuelven),
    enLaOrden: aCobrar.length,
    reemplazos: aCobrar.filter(l => l.decision === "reemplaza").length,
    eficiencias: eficiencias.length,
    noSePagan: noSePagan.length,
    montoNoSePaga: suma(noSePagan),
    noSePaganSinNota: noSePagan.filter(l => !String(l.nota || "").trim()).length,
    revisadas: revisadas.length,
    sinMirar: lineas.length - revisadas.length,
    // Las que alguien ya miró y dejó pendientes a propósito: son las que hay
    // que volver a tocar, y no se mezclan con las que nadie abrió.
    miradasSinDecidir: miradasSinDecidir.length,
    anotadas: anotadas.length,
    aFavor: Math.round(eficiencias.reduce((t, l) => t + (Number(l.monto) || 0), 0) * 100) / 100,
    listo: lineas.length > 0 && sinDecidir === 0,
  };
}

const esDePrecio = h => h === "subio_precio" || h === "bajo_precio";
const esDeCantidad = h => h === "mas_cantidad" || h === "menos_cantidad";

/**
 * LO QUE QUEDÓ GUARDADO REPETIDO, FUERA.
 *
 * Los análisis leídos antes de este arreglo tienen el mismo renglón del papel
 * dos veces: una como cantidad y otra como precio. La de precio se saca de la
 * vista —la de cantidad ya lo cuenta, y lo que haya de eficiencia lo dice
 * ella—. Es el mismo renglón cuando apunta al mismo rubro y el papel trae la
 * misma cantidad y el mismo total.
 *
 * No se borra nada de la base y no se toca ninguna decisión: se deja de
 * mostrar. La que ya salió en una orden de cambio se queda, porque esa orden
 * existe.
 */
export function sinRepetidas(lineas = []) {
  const n = v => Number(v) || 0;
  const clave = l => `${l.obra_rubro_id}|${n(l.cantidad_papel)}|${Math.round(n(l.monto_papel) * 100)}`;
  const conPapel = l => !!l?.obra_rubro_id && l.cantidad_papel != null && l.monto_papel != null;
  const deCantidad = new Set(lineas.filter(l => esDeCantidad(l?.hallazgo) && conPapel(l)).map(clave));
  const quedan = lineas.filter(l => !(esDePrecio(l?.hallazgo) && conPapel(l) && !l.orden_cambio_id
    && deCantidad.has(clave(l))));
  return { lineas: quedan, repetidas: lineas.length - quedan.length };
}

/**
 * QUÉ PARTE DEL RENGLÓN ES LA QUE NO SE PAGA.
 *
 * El monto de una diferencia no siempre es el renglón entero: si el contrato
 * tiene 65 puntos y la propuesta trae 111, lo que se discute son los 46 de
 * más, y si la cantidad es la misma lo que se discute es el sobreprecio. Decir
 * "no se paga" sin decir cuál de las tres cosas deja al proveedor creyendo que
 * se le niega todo el trabajo, o a nosotros creyendo que se negó más de lo que
 * se negó.
 */
export function queNoSePaga(linea) {
  const n = v => Number(v) || 0;
  const c = Math.round(n(linea?.cantidad) * 100) / 100;
  if (linea?.hallazgo === "mas_cantidad") {
    return `${c} ${linea.unidad || ""}`.trim() + " de más sobre lo contratado";
  }
  if (linea?.hallazgo === "subio_precio") return "el sobreprecio sobre lo presupuestado";
  return "el renglón entero";
}

/**
 * EL RESPALDO DE LO QUE NO SE PAGA: lo que va a la hoja que se le muestra al
 * proveedor.
 *
 * Cada renglón lleva lo que DICE SU PAPEL —con sus palabras, su cantidad y su
 * total, que es lo que él va a reconocer—, qué parte de eso no se paga, cuánto
 * es, por qué, y quién lo decidió y cuándo. La nota va entera: es la razón, y
 * una razón cortada a la mitad no respalda nada.
 */
export function respaldoDeLoQueNoSePaga(lineas = []) {
  const n = v => Number(v) || 0;
  const c2 = v => Math.round(n(v) * 100) / 100;
  const renglones = lineas.filter(l => l.decision === "no_se_paga").map(l => {
    const cantidad = n(l.cantidad_papel ?? l.cantidad);
    const total = c2(l.monto_papel ?? l.monto);
    return {
      id: l.id,
      descripcion: String(l.texto_papel || l.descripcion || "").trim(),
      cantidad, unidad: l.unidad_papel || l.unidad || "",
      unitario: cantidad ? c2(total / cantidad) : null,
      total,
      que: queNoSePaga(l),
      monto: c2(l.monto),
      porque: String(l.nota || "").trim(),
      quien: l.decidido_nombre || "",
      cuando: l.decidido_at || null,
    };
  });
  return {
    renglones,
    total: c2(renglones.reduce((t, r) => t + r.monto, 0)),
    sinNota: renglones.filter(r => !r.porque).length,
  };
}

/**
 * QUÉ VA A SALIR DE ESTE EMPAREJAMIENTO, DICHO ANTES DE ACEPTARLO.
 *
 * Emparejar no es solo decir "este renglón es ese rubro": es decidir si la
 * orden de cambio va a ser de más o de menos. El contrato tiene 65 puntos de
 * iluminación y la proforma trae 111: aceptar ese emparejamiento son 46 que se
 * le cobran al cliente. Si trae 40, son 25 que se le devuelven.
 *
 * Eso tiene que verse en el momento de aceptar, no tres pantallas después,
 * porque es lo que uno está decidiendo de verdad.
 */
export function queSaleDe(linea, rubro, unitarioSinIva) {
  const re = recalcularContra(linea, rubro, unitarioSinIva);
  if (!rubro) return "entra como trabajo nuevo";
  if (!re) return "calza: misma cantidad y mismo precio, no es una diferencia";
  const n = v => Number(v) || 0;
  const u = rubro.unidad || "";
  if (re.hallazgo === "mas_cantidad") {
    return `${n(re.cantidad)} ${u} de MÁS: van a la orden de cambio, al precio del contrato`;
  }
  if (re.hallazgo === "menos_cantidad") {
    return `${n(re.cantidad)} ${u} de MENOS: van a la orden como reducción, al precio del contrato`;
  }
  if (re.hallazgo === "bajo_precio") return `misma cantidad y más barato: $${re.monto} a favor`;
  return `misma cantidad y más caro: $${re.monto} contra nuestro margen`;
}

/**
 * QUÉ ES ESTE RENGLÓN AHORA QUE SE LE SEÑALÓ OTRO RUBRO.
 *
 * Un renglón sin rubro entra como trabajo nuevo, y está bien: sin un rubro que
 * lo cubra, eso es alcance que apareció después. Pero en el momento en que
 * alguien le señala el rubro a mano, deja de ser trabajo nuevo —el contrato SÍ
 * lo cubre— y pasa a ser una de otras dos cosas: el mismo trabajo con otra
 * cantidad, o el mismo trabajo al mismo volumen y a otro precio.
 *
 * Sin rehacer la cuenta, la tarjeta sigue diciendo "no está en el contrato" al
 * lado del rubro que lo contiene, con el monto entero como si hubiera que
 * cobrarlo todo. Lo que corresponde cobrar —o lo que queda a favor— es la
 * diferencia contra lo contratado, y el beneficio no aparecía en ningún lado.
 *
 * LA VARA ES EL COSTO CARGADO SI EXISTE, y si no el precio que vio el cliente:
 * es la misma regla con la que se leyó la proforma, y tiene que ser la misma
 * acá o el mismo renglón diría dos cosas distintas según cómo llegó.
 *
 * @param linea  la diferencia guardada, con lo que decía el papel
 * @param rubro  el rubro que se le señaló, ya sin IVA en su unitario
 * @returns { hallazgo, cantidad, monto, por } o null si contra ese rubro calza
 */
export function recalcularContra(linea, rubro, unitarioSinIva) {
  const n = v => Number(v) || 0;
  const c2 = v => Math.round(n(v) * 100) / 100;
  const cantPapel = n(linea?.cantidad_papel ?? linea?.cantidad);
  const montoPapel = n(linea?.monto_papel ?? linea?.monto);
  if (!rubro) {
    return { hallazgo: "nuevo", cantidad: cantPapel || 1, monto: montoPapel,
      por: "no está en el presupuesto" };
  }
  const cantRubro = n(rubro.cantidad);
  const puPapel = cantPapel ? montoPapel / cantPapel : 0;
  const puRubro = n(unitarioSinIva);
  const puCosto = n(rubro.costo_unitario) > 0 ? n(rubro.costo_unitario) : null;
  const vara = puCosto != null ? puCosto : puRubro;

  // Otra orden ya lo sacó entero: todo lo que trae el papel es de más.
  if (!cantRubro && rubro._movido && cantPapel) {
    return { hallazgo: "mas_cantidad", cantidad: c2(cantPapel), monto: c2(montoPapel), por: "otra orden de cambio ya sacó ese rubro" };
  }
  if (cantRubro && cantPapel > cantRubro * 1.001) {
    const extra = c2(cantPapel - cantRubro);
    return { hallazgo: "mas_cantidad", cantidad: extra, monto: c2(extra * puPapel),
      por: `el rubro tiene ${cantRubro} ${rubro.unidad || ""} y la proforma trae ${cantPapel}`.trim() };
  }
  if (cantRubro && cantPapel > 0 && cantPapel < cantRubro * 0.999) {
    const falta = c2(cantRubro - cantPapel);
    return { hallazgo: "menos_cantidad", cantidad: falta, monto: c2(falta * puPapel),
      por: `el contrato tiene ${cantRubro} ${rubro.unidad || ""} y acá figuran ${cantPapel}`.trim() };
  }
  // Misma cantidad: lo único que puede haber cambiado es el precio.
  const dif = c2((puPapel - vara) * (cantPapel || cantRubro || 1));
  if (!vara || Math.abs(dif) <= Math.max(0.01, Math.abs(vara) * 0.001)) return null;
  return {
    hallazgo: dif > 0 ? "subio_precio" : "bajo_precio",
    cantidad: cantPapel || cantRubro || 1,
    monto: Math.abs(dif),
    por: `${puCosto != null ? "costaba" : "el cliente lo vio a"} $${c2(vara)} y ahora lo cotizan a $${c2(puPapel)}`,
  };
}

/**
 * EL RENGLÓN, FUERA DEL RUBRO CON EL QUE SE LO EMPAREJÓ.
 *
 * Hernán, 13/12/2026: «emparejás rubros y puede que no estén bien, por lo que
 * quiero poder sacar del emparejamiento y que vayan por sí solos a la orden de
 * cambio».
 *
 * Emparejado, el renglón guarda solo la DIFERENCIA con su rubro: «3 u de más»,
 * o cuánto subió el precio. Si ese rubro no era, esa diferencia no es nada: lo
 * que vale es lo que cotiza el papel, entero. Así que vuelve a ser lo que el
 * proveedor escribió —su texto, su unidad, su cantidad y su monto— y queda
 * como trabajo que no está en el contrato.
 *
 * Solo con lo que dice el papel a la vista. Un análisis leído antes de que se
 * guardara el renglón del papel no lo tiene, y desde la diferencia sola no se
 * puede reconstruir sin inventar un número: ahí devuelve null.
 *
 * @returns { obra_rubro_id, rubros, hallazgo, descripcion, unidad, cantidad, monto } o null
 */
export function fueraDelEmparejamiento(linea) {
  const n = v => Number(v) || 0;
  const texto = String(linea?.texto_papel || "").trim();
  if (!linea || !texto || linea.monto_papel == null || !(n(linea.monto_papel) > 0)) return null;
  const varios = Array.isArray(linea.rubros) && linea.rubros.length > 0;
  if (!linea.obra_rubro_id && !varios) return null;   // ya está sola
  return {
    obra_rubro_id: null, rubros: null, hallazgo: "nuevo",
    descripcion: texto.slice(0, 400),
    unidad: String(linea.unidad_papel || "").trim() || linea.unidad || "u",
    cantidad: n(linea.cantidad_papel) || 1,
    monto: Math.round(n(linea.monto_papel) * 100) / 100,
  };
}
