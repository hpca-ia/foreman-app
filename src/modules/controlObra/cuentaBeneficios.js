import { baseSinIva } from "./contratoDeLaObra.js";
import { rubrosDe, grupoDe } from "./variosRubros.js";
import { unidadesDistintas, globalMultiplicado } from "./desconfiarDeNova.js";

// Las cuentas de los beneficios de la obra.
//
// Aparte del resto porque es lo único que se puede probar sin un navegador —y
// porque es lo que no puede estar mal: estos números son los que dicen si la
// obra dejó plata.

const n = v => Number(v) || 0;
const c2 = v => Math.round(n(v) * 100) / 100;

/**
 * Cuánto se ganó y cuánto se perdió, por separado.
 *
 * NUNCA solo el neto: un neto de "+$300" puede esconder $4.000 de ahorro y
 * $3.700 de sobreprecio, y esas son dos obras muy distintas. La primera compra
 * bien y tiene un problema puntual; la segunda no sabe lo que le está pasando.
 */
export function totales(beneficios = []) {
  let presupuestado = 0, real = 0, ahorro = 0, sobreprecio = 0, previsto = 0, cuantosPrevistos = 0;
  beneficios.forEach(b => {
    const d = n(b.presupuestado) - n(b.real);
    // LO PREVISTO NO SUMA CON LO COBRADO.
    //
    // Una proforma dice lo que va a costar, no lo que costó: entre que el
    // proveedor cotiza y la factura llega se cae la mitad. Sumarlo al total es
    // contar plata que todavía no existe, y es el error que hace que una obra
    // parezca rentable hasta el último mes. Se cuenta aparte, que es distinto
    // de no contarlo: adelantar el beneficio de un rubro es lo que deja
    // decidir con tiempo dónde se puede gastar más.
    if (esPrevisto(b)) { previsto += d; cuantosPrevistos += 1; return; }
    presupuestado += n(b.presupuestado); real += n(b.real);
    if (d > 0) ahorro += d; else sobreprecio += -d;
  });
  return {
    presupuestado: c2(presupuestado), real: c2(real),
    ahorro: c2(ahorro), sobreprecio: c2(sobreprecio), neto: c2(ahorro - sobreprecio),
    previsto: c2(previsto), cuantosPrevistos,
    cuantos: beneficios.length - cuantosPrevistos,
  };
}

/** ¿Todavía es una promesa? Lo que vino de una proforma lo es hasta que se compra. */
export const esPrevisto = b => String(b?.estado || "confirmado") === "previsto";

/**
 * Lo que de verdad dejó cada rubro: solo lo ya comprado.
 *
 * Un beneficio contra varios rubros se reparte entre ellos según lo que pesa
 * cada uno en la suma; para eso hacen falta los `rubros`. Sin ellos va entero
 * al primero, que es lo que se hacía.
 */
export function netoPorRubro(beneficios = [], rubros = []) {
  const mapa = {};
  beneficios.forEach(b => {
    if (!b.obra_rubro_id || esPrevisto(b)) return;
    const neto = n(b.presupuestado) - n(b.real);
    const ids = rubrosDe(b);
    const { pesos, rubros: suyos } = ids.length > 1 ? grupoDe(ids, rubros) : { pesos: {}, rubros: [] };
    if (suyos.length > 1) suyos.forEach(r => { mapa[r.id] = c2((mapa[r.id] || 0) + neto * pesos[r.id]); });
    else mapa[b.obra_rubro_id] = c2((mapa[b.obra_rubro_id] || 0) + neto);
  });
  return mapa;
}

/** ¿Sale de una orden de cambio? Ese beneficio es de cobrar, no de comprar. */
export const esDeOrden = b => b?.origen === "orden_cambio" || !!b?.orden_cambio_id;

/**
 * Los totales, separados por de dónde sale la plata.
 *
 * COMPRAR MEJOR Y COBRAR UN ADICIONAL NO SON LO MISMO. El beneficio de una
 * compra es comprar abajo de lo presupuestado; el de una orden de cambio es lo
 * que se le cobra al cliente arriba de lo que cuesta. Sumados en un solo
 * número, una obra que compra mal puede parecer sana porque cobró bien los
 * adicionales, y eso es justo lo que este panel tiene que dejar ver.
 */
export function totalesPorOrigen(beneficios = []) {
  return {
    compras: totales(beneficios.filter(b => !esDeOrden(b))),
    ordenes: totales(beneficios.filter(esDeOrden)),
    obra: totales(beneficios),
  };
}

/**
 * LAS ÓRDENES APROBADAS QUE NO ESTÁN SUMANDO EN BENEFICIOS, Y POR QUÉ.
 *
 * El margen de una orden de cambio es beneficio de la obra igual que comprar
 * mejor. Para contarlo hacen falta dos cosas, y cuando falta una la orden
 * desaparece de Beneficios sin decir nada: queda cobrándose en el contrato y
 * sin aparecer en la utilidad, que es la peor de las dos mitades.
 *
 *   · QUE SE HAYA EJECUTADO. Una orden marcada "no ejecutada" no deja margen, y
 *     está bien — pero si ya metió sus rubros al presupuesto de la obra, las dos
 *     cosas no pueden ser ciertas a la vez. Eso es lo que pasa hoy con las dos
 *     OC-01: aprobadas, cobrándose, y marcadas como no ejecutadas.
 *   · QUE SE SEPA LO QUE CUESTA. Sin costo en las partidas no hay margen que
 *     calcular. No es cero: es que no se sabe.
 *
 * @param ordenes  las de la obra
 * @param lineasPorOrden { [orden_id]: [lineas] }
 */
export function ordenesMudas(ordenes = [], lineasPorOrden = {}) {
  const tiene = l => l?.costo_unitario !== null && l?.costo_unitario !== undefined && l?.costo_unitario !== "";
  return (ordenes || [])
    .filter(o => o?.estado === "aprobada" && !o.anulada)
    .map(o => {
      const adiciones = (lineasPorOrden[o.id] || []).filter(l => l.tipo !== "quita");
      const sinCosto = adiciones.filter(l => !tiene(l)).length;
      const noEjecutada = o.ejecucion === "no_ejecutado";
      if (!noEjecutada && !sinCosto) return null;
      const por = [
        noEjecutada ? "está marcada como NO EJECUTADA, pero sus rubros ya están en el presupuesto de la obra" : "",
        sinCosto ? `${sinCosto} ${sinCosto === 1 ? "partida" : "partidas"} sin costo: no se sabe qué deja` : "",
      ].filter(Boolean).join(" · ");
      return { orden: o, noEjecutada, sinCosto, por };
    })
    .filter(Boolean);
}

/**
 * CONTRA QUÉ SE MIDE EL MARGEN DE UNA ORDEN DE CAMBIO.
 *
 * Son dos cosas distintas y se leen igual en la pantalla, así que hay que
 * decirlo:
 *
 *   · LA PARTIDA QUE CAE SOBRE UN RUBRO QUE YA EXISTÍA se mide contra el
 *     presupuesto: el rubro estaba contratado y lo que la orden agrega se
 *     compara con lo que ese rubro tenía cargado.
 *   · LA PARTIDA NUEVA NO TIENE CONTRA QUÉ COMPARARSE. Ese rubro no existía ni
 *     en el presupuesto ni en el control: entra el rato que el cliente aprueba
 *     la orden, y desde entonces el presupuesto de ese trabajo ES el precio de
 *     la orden. Su beneficio es el precio aprobado menos lo que costó, y nada
 *     más —buscarle un rubro del presupuesto es buscar algo que nunca existió—.
 *
 * Sin esto, el que mira el margen de una orden hecha toda de rubros nuevos
 * busca la base en el presupuesto, no la encuentra, y concluye que el número
 * está mal.
 */
export function contraQueSeMide(ordenes = [], lineasPorOrden = {}) {
  let nuevas = 0, sobreRubros = 0;
  (ordenes || []).filter(o => o?.estado === "aprobada" && !o.anulada).forEach(o => {
    (lineasPorOrden[o.id] || []).filter(l => l.tipo !== "quita").forEach(l => {
      if (l.obra_rubro_id) sobreRubros += 1; else nuevas += 1;
    });
  });
  if (!nuevas && !sobreRubros) return null;
  const partes = [];
  if (sobreRubros) {
    partes.push(`${sobreRubros} ${sobreRubros === 1 ? "partida cae" : "partidas caen"} sobre rubros que ya `
      + `${sobreRubros === 1 ? "estaba" : "estaban"} en el contrato: ahí el margen se mide contra el presupuesto`);
  }
  if (nuevas) {
    partes.push(`${nuevas} ${nuevas === 1 ? "es un rubro nuevo" : "son rubros nuevos"} que no `
      + `${nuevas === 1 ? "existía" : "existían"} ni en el presupuesto ni en el control —`
      + `${nuevas === 1 ? "entró" : "entraron"} al aprobarse la orden—: su base es el precio que el cliente `
      + "aprobó, y el margen es ese precio menos lo que costó");
  }
  return { nuevas, sobreRubros, frase: `${partes.join(" · ")}.` };
}

/**
 * Una diferencia de precio a la baja, vuelta fila de Beneficios.
 *
 * Lo presupuestado es el costo que la obra tenía cargado para esa cantidad, y
 * lo real es lo que ahora lo cotizan. La diferencia —el monto del hallazgo— es
 * el beneficio, y queda escrito contra qué rubro se midió: un ahorro sin el
 * rubro al lado no se puede defender en una reunión.
 */
export function eficienciaDeLaDiferencia(linea, rubro, analisis, contra = "costo") {
  const n = v => Number(v) || 0;
  const c2 = v => Math.round(n(v) * 100) / 100;

  // LO QUE PAGAMOS NOSOTROS SALE DE UN RUBRO QUE YA ESTÁ VENDIDO.
  //
  // Cuando una diferencia se decide "la pagamos nosotros", no es que la obra
  // la regale: es que ese trabajo está cubierto por un rubro del contrato —el
  // que se señala al lado— y entonces se ejecuta contra su plata. El cliente no
  // tiene nada que aprobar, porque ya lo pagó cuando firmó ese rubro.
  //
  // Lo que queda a favor es la distancia entre lo que ese rubro se vendió y lo
  // que de verdad costó hacerlo, y eso es beneficio del proyecto. La base, en
  // ese caso, es el PRECIO del rubro sin IVA —no su costo cargado— porque es
  // contra el precio que se está midiendo lo que la obra se ahorró de pagar
  // aparte.
  const precioSinIva = rubro && n(rubro.cantidad)
    ? c2((baseSinIva(rubro) / n(rubro.cantidad)) * n(linea.cantidad)) : null;
  const porCosto = rubro && rubro.costo_unitario != null
    ? c2(n(rubro.costo_unitario) * n(linea.cantidad)) : c2(n(linea.monto));

  const porPrecio = contra === "precio" && precioSinIva != null;
  const presupuestado = porPrecio ? precioSinIva : porCosto;

  // QUÉ ES `monto` EN CADA CASO, que es donde esto se equivocaba.
  //
  // En una diferencia de precio, el monto guardado ES LA DIFERENCIA —lo que
  // cambió el unitario por la cantidad— así que lo que de verdad va a costar
  // es el presupuestado menos esa diferencia. En una que se paga con la plata
  // de un rubro propio, el monto es EL COSTO ENTERO del renglón.
  //
  // Restarlo igual que al otro daba la cuenta al revés: el tablero de $380
  // contra un rubro vendido en $1.008 entraba como "$1.008 → $628", o sea
  // $380 de beneficio cuando el beneficio son $628. El error se lleva la
  // mitad justo en el renglón donde más plata hay.
  const real = porPrecio ? c2(n(linea.monto)) : c2(presupuestado - n(linea.monto));
  return {
    obra_rubro_id: linea.obra_rubro_id || null,
    descripcion: String(linea.descripcion || "").slice(0, 200),
    cantidad: n(linea.cantidad) || null,
    unidad: linea.unidad || null,
    presupuestado,
    real,
    proveedor: analisis?.proveedor || null,
    nota: (contra === "precio"
      ? `Se hace con la plata de un rubro ya contratado${rubro?.numero != null ? ` (rubro ${rubro.numero})` : ""}`
      : "Lo cotizan por debajo del costo cargado")
      + (analisis?.titulo ? ` · ${analisis.titulo}` : ""),
  };
}

/**
 * Una diferencia que salió de un renglón del papel CONTRA VARIOS RUBROS,
 * vuelta fila de Beneficios.
 *
 * Hernán, 18/11/2026: «a veces la compra de material afecta a más de un
 * rubro». Lo presupuestado es lo que suman esos rubros, sin IVA; lo real, lo
 * que cotiza el papel por todo. La fila lleva todos sus rubros: es un solo
 * beneficio para el grupo, que es como él definió que se compara.
 *
 * @returns la fila, o null si la línea no va contra varios rubros o no se
 *          sabe lo que cotiza el papel
 */
export function eficienciaContraVarios(linea, rubros = [], analisis = null) {
  const g = grupoDe(rubrosDe(linea), rubros);
  if (g.rubros.length < 2 || linea?.monto_papel == null) return null;
  return {
    obra_rubro_id: g.rubros[0].id,
    rubros: g.rubros.map(r => r.id),
    descripcion: String(linea.texto_papel || linea.descripcion || "").slice(0, 200),
    // Sin cantidad: son rubros con unidades distintas.
    cantidad: null,
    unidad: null,
    presupuestado: g.presupuestado,
    real: c2(linea.monto_papel),
    proveedor: analisis?.proveedor || null,
    nota: `Contra la suma de ${g.rubros.length} rubros (${g.rubros.map(r => r.numero ?? "").filter(x => x !== "").join(", ")})`
      + (analisis?.titulo ? ` · ${analisis.titulo}` : ""),
  };
}

/**
 * QUÉ CAMBIA EN BENEFICIOS AL VOLVER A PASAR UN ANÁLISIS DE DIFERENCIAS.
 *
 * Las filas de un análisis se borraban todas y se escribían de nuevo, como
 * previstas, cada vez que el análisis se abría o se le cambiaba una decisión.
 * Con eso, lo que alguien había hecho sobre esas filas en Beneficios se perdía
 * con solo abrir el análisis: el «Confirmar» de cuando llegó la factura, el
 * precio real corregido a mano, la fecha. El 24/11/2026 pasó con el
 * Aeropuerto: el descuento de $1.049,41 y los $892,44 del tablero, que estaban
 * confirmados, volvieron a previstos por abrir la proforma para leerla.
 *
 * La fila que hoy saldría igual SE QUEDA COMO ESTÁ, con lo que tenga encima.
 * Es la misma cuando va contra los mismos rubros, dice lo mismo, se midió
 * contra el mismo presupuestado y el papel cotiza lo mismo —lo que decía la
 * cotización, si después se le corrigió el precio real a mano—. Solo se borra
 * la que el análisis ya no sostiene y solo entra la que no estaba.
 *
 * @param viejas  las filas que ese análisis ya tiene en Beneficios
 * @param filas   las que hoy le corresponden
 * @returns { quedan, sobran, nuevas }
 */
export function conciliarEficiencias(viejas = [], filas = []) {
  const igual = (a, b) => Math.abs(n(a) - n(b)) <= 0.005;
  const dice = x => String(x?.descripcion || "").trim();
  const contra = x => rubrosDe(x).join(",");
  const laMisma = (v, f) => contra(v) === contra(f) && dice(v) === dice(f)
    && igual(v.presupuestado, f.presupuestado) && igual(v.cotizado ?? v.real, f.real);
  const sobran = [...(viejas || [])];
  const quedan = [], nuevas = [];
  (filas || []).forEach(f => {
    const i = sobran.findIndex(v => laMisma(v, f));
    if (i >= 0) quedan.push(sobran.splice(i, 1)[0]); else nuevas.push(f);
  });
  return { quedan, sobran, nuevas };
}

/**
 * SE MANTIENE EL RUBRO Y EL PAPEL TRAE OTRA CANTIDAD: el contrato entero contra
 * el papel entero.
 *
 * Se medía solo la diferencia: 20 luces de más, a $40 de venta y $25 de costo,
 * dejaban «$300 a favor». Pero esas 20 no se las paga nadie: el cliente sigue
 * pagando 10 (son $400) y hay que comprar 30 (son $750). Son $350 en contra.
 *
 * Si trae MENOS, este papel cubre una parte y el resto se compra aparte: la
 * parte contra la parte. Si miden cosas distintas, total contra total.
 *
 * @returns { cantidad, presupuestado, real }, o null si se mide como siempre
 */
function elRubroEnteroContraElPapel(linea, rubro) {
  const deCantidad = linea.hallazgo === "mas_cantidad" || linea.hallazgo === "menos_cantidad";
  const firmadas = n(rubro?.cantidad), enElPapel = n(linea.cantidad_papel), aumento = n(rubro?._aumento);
  if ((!deCantidad && !aumento) || !(firmadas > 0) || !(enElPapel > 0) || linea.monto_papel == null) return null;
  const papel = { unidad: linea.unidad_papel, cantidad: enElPapel };
  // Lo que sigue aprobado: lo firmado menos lo que ya quitaron otras órdenes.
  const enPie = rubro._queda ?? firmadas, precio = baseSinIva(rubro) / firmadas;
  if (unidadesDistintas(papel, rubro) || globalMultiplicado(papel, rubro)) {
    return { cantidad: enPie, presupuestado: c2(precio * enPie), real: c2(linea.monto_papel) };
  }
  const cubre = Math.min(enElPapel, enPie);
  // Lo que otra orden le suma al rubro deja su margen por su lado: ni se vende ni se cuesta acá.
  const compradas = Math.max(cubre, enElPapel - aumento);
  return { cantidad: cubre, presupuestado: c2(precio * cubre), real: c2((n(linea.monto_papel) / enElPapel) * compradas) };
}

/**
 * LO QUE SE DECIDIÓ «LO PAGAMOS NOSOTROS», vuelto fila de Beneficios: de qué
 * rubro —o de qué rubros— sale la plata, en cuánto se vendieron y cuánto
 * cuesta.
 *
 * Es UNA sola cuenta para los dos lugares que la dicen: la fila que llega a
 * Beneficios y la frase que se lee en la tarjeta de Diferencias. Estaban
 * hechas por separado y se contradecían: el tablero del Aeropuerto, cotizado
 * en $115,56 y pagado con un rubro vendido en $1.008, quedó en Beneficios como
 * $892,44 a favor —que es lo correcto— y en la tarjeta decía «cuesta $892,44:
 * quedan $115,56».
 *
 * LO QUE CUESTA ES LO QUE COBRA EL PAPEL. En una diferencia de precio el monto
 * guardado es cuánto cambió el precio, no lo que cuesta el renglón.
 *
 * @returns la fila, o null si no hay contra qué rubro medirla
 */
export function loQuePagamosNosotros(linea, rubros = [], analisis = null) {
  if (!linea?.obra_rubro_id) return null;
  if (rubrosDe(linea).length > 1) return eficienciaContraVarios(linea, rubros, analisis);
  const dePrecio = linea.hallazgo === "bajo_precio" || linea.hallazgo === "subio_precio";
  const conSuCosto = dePrecio && linea.monto_papel != null ? { ...linea, monto: linea.monto_papel } : linea;
  const rubro = (rubros || []).find(r => Number(r.id) === Number(linea.obra_rubro_id));
  const fila = eficienciaDeLaDiferencia(conSuCosto, rubro, analisis, "precio");
  return { ...fila, ...(elRubroEnteroContraElPapel(linea, rubro) || {}) };
}

/**
 * Esa misma cuenta, como se dice en la tarjeta: de qué rubro —o de qué
 * rubros— sale la plata, en cuánto se vendieron, cuánto cuesta y qué queda.
 *
 * Lo que queda puede ser en contra: un papel que cuesta más que lo que suman
 * los rubros con los que se paga no deja nada a favor, se come el margen, y
 * decir «quedan −$500 a favor» sería decirlo al revés.
 *
 * @returns { deDonde, varios, vendido, cuesta, queda }, o null si no hay un
 *          rubro con precio contra el que medirlo
 */
export function deDondeSaleLoNuestro(linea, rubros = []) {
  const fila = loQuePagamosNosotros(linea, rubros);
  if (!fila || !(fila.presupuestado > 0)) return null;
  const suyos = grupoDe(rubrosDe(linea), rubros).rubros;
  // Un rubro sin cantidad no tiene precio unitario contra el que medir.
  if (!suyos.length || (suyos.length === 1 && !n(suyos[0].cantidad))) return null;
  const numeros = suyos.map(r => String(r.numero ?? "").trim()).filter(Boolean);
  const dichos = numeros.length > 1
    ? `${numeros.slice(0, -1).join(", ")} y ${numeros[numeros.length - 1]}` : numeros[0] || "";
  return {
    varios: suyos.length > 1,
    deDonde: `${suyos.length > 1 ? "de los rubros" : "del rubro"} ${dichos}`.trim(),
    vendido: fila.presupuestado,
    cuesta: fila.real,
    queda: c2(fila.presupuestado - fila.real),
  };
}

/**
 * Los beneficios agrupados por proveedor, con lo que se negoció con cada uno.
 *
 * Es la memoria de la obra: a quién se le sacó qué —el flete, el descuento por
 * volumen, el cambio de marca— para volver a pedirlo la próxima vez, y para
 * seguir si lo prometido se cumplió. Los totales de cada grupo son los mismos
 * de siempre: lo previsto aparte, el ahorro y el sobreprecio por separado.
 */
export function porProveedor(beneficios = []) {
  const grupos = new Map();
  beneficios.forEach(b => {
    const nombre = String(b?.proveedor || "").trim();
    const clave = nombre.toLocaleLowerCase("es");
    if (!grupos.has(clave)) grupos.set(clave, { proveedor: nombre || "Sin proveedor", filas: [] });
    grupos.get(clave).filas.push(b);
  });
  const limpia = s => String(s || "").replace(/\s*·?\s*\[dif:\d+\]/g, "").trim();
  return [...grupos.values()].map(g => ({
    ...g,
    ...totales(g.filas),
    // Qué se negoció, dicho una vez por proveedor: las notas, sin repetir.
    negociado: [...new Set(g.filas.map(b => limpia(b.nota)).filter(Boolean))],
  })).sort((a, b) => Math.abs(b.neto) - Math.abs(a.neto) || a.proveedor.localeCompare(b.proveedor));
}
