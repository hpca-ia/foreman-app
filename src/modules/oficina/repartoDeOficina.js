// LA REGLA DE LA PLATA de la oficina. Sin pantalla ni base.
//
// Hernán, 12/12/2026: «Si el costo es de oficina pero lo pagó un proyecto (o al
// revés), se genera automáticamente un préstamo interno entre esos fondos».
//
// Son dos preguntas distintas, y nunca se mezclan:
//   a) A QUIÉN LE CORRESPONDE el costo: la dedicación, en % de cada proyecto. Lo
//      que falta para 100 es oficina. Un gasto general es todo oficina.
//   b) DE DÓNDE SALIÓ la plata: cuentas de HCARQ o cajas de proyectos.
//
// Cada proyecto se queda con el gasto de SU parte. La diferencia entre eso y lo
// que pagó es un préstamo: le deben lo que puso de más, o debe lo que le pusieron.
//
// Un sueldo de $1.000, 60 % del Proyecto X y 40 % oficina:
//   lo paga HCARQ       → X: gasto $600 y préstamo central → X $600
//   lo paga todo X      → X: gasto $600 y préstamo X → central $400
//   X $600, HCARQ $400  → X: gasto $600, sin préstamo
//
// SE CUENTA EN CENTAVOS: tres partes de 33,33 % de $100 tienen que sumar $100.
//
// «OTRO», ESCRITO A MANO (Hernán, 15/12/2026): plata que no está en FOREMAN,
// como lo que quedó de un proyecto viejo. Lo que paga no baja ninguna caja, ni
// la central, ni arma préstamo: queda escrito de dónde salió, y esa parte no es
// gasto de personal de ningún proyecto. Si se reparte con una cuenta o con un
// proyecto, en las cajas se anota lo demás, con la misma dedicación.

const n = v => Number(v) || 0;
const cent = v => Math.round(n(v) * 100);
const plata = c => c / 100;
const limpio = t => String(t ?? "").trim().replace(/\s+/g, " ");

/** Una parte de «de dónde se paga» que se escribió a mano: { otro: "…", monto }. */
export const esOtro = o => o?.otro != null;

/** Lo que sale de «Otro», fuera de FOREMAN, en dólares. */
export const deAfuera = (origen = []) => plata((origen || []).filter(esOtro).reduce((t, o) => t + cent(o.monto), 0));

/** Lo que sí se anota en las cajas: el monto menos lo que pagó «Otro». */
export const montoEnCajas = (monto, origen = []) => plata(Math.max(0, cent(monto) - cent(deAfuera(origen))));

/** El saldo de todos los proyectos va por su número; la central es "central". */
const CENTRAL = "central";

/** Lo que suma la dedicación, en %. */
export const sumaDelPct = (dedicacion = []) => Math.round((dedicacion || []).reduce((t, d) => t + n(d?.pct), 0) * 100) / 100;

/** Lo que suman las partes de un origen, en dólares. */
export const sumaDelOrigen = (origen = []) => plata((origen || []).reduce((t, o) => t + cent(o?.monto), 0));

/**
 * A quién le corresponde un monto.
 *
 * El centavo que sobra de redondear se lo lleva la oficina, o el último proyecto
 * si entre todos hacen 100 %.
 *
 * @returns { proyectos: [{ lead_id, monto }], oficina }  en dólares
 */
export function costoDe(monto, dedicacion = []) {
  const total = cent(monto);
  const partes = new Map();
  (dedicacion || []).forEach(d => {
    if (d?.lead_id && n(d.pct) > 0) partes.set(Number(d.lead_id), (partes.get(Number(d.lead_id)) || 0) + n(d.pct));
  });
  const ids = [...partes.keys()];
  const proyectos = ids.map(id => ({ lead_id: id, c: Math.round(total * partes.get(id) / 100) }));
  const oficina = total - proyectos.reduce((t, p) => t + p.c, 0);
  const todoDeProyectos = ids.length > 0 && sumaDelPct(dedicacion) >= 100 - 0.001;
  if (todoDeProyectos) proyectos[proyectos.length - 1].c += oficina;
  return {
    proyectos: proyectos.filter(p => p.c !== 0).map(p => ({ lead_id: p.lead_id, monto: plata(p.c) })),
    oficina: todoDeProyectos ? 0 : plata(oficina),
  };
}

/**
 * Todo lo que hay que anotar al pagar uno o varios (los sueldos de un mes, o un
 * gasto). Es lo mismo que se muestra antes de pagar y lo que se manda a la base.
 *
 * @param partidas  [{ monto, dedicacion, origen }]
 * @returns {
 *   total,
 *   fondos: [{ lead_id, monto }]            el gasto de personal de cada proyecto (en negativo)
 *   prestamos: [{ presta_lead_id, recibe_lead_id, monto, cuenta_salida_id }]   null = la central
 *   movimientos: [{ cuenta_id, monto }]     lo que le cuesta a la oficina (en negativo)
 *   porProyecto: [{ lead_id, costo, pago, presta, recibe }]
 *   central: { costo, pago }
 *   afuera: [{ texto, monto }]              lo que pagó «Otro»: no se anota en ninguna caja
 * }
 */
export function asientosDelPago(partidas = []) {
  const costo = new Map(), pago = new Map(), cuentas = new Map(), afuera = new Map();
  const sumar = (m, k, c) => { if (c) m.set(k, (m.get(k) || 0) + c); };
  (partidas || []).forEach(p => {
    (p.origen || []).filter(esOtro).forEach(o => sumar(afuera, limpio(o.otro) || "Otro", cent(o.monto)));
    const c = costoDe(montoEnCajas(p.monto, p.origen), p.dedicacion);
    c.proyectos.forEach(x => sumar(costo, x.lead_id, cent(x.monto)));
    sumar(costo, CENTRAL, cent(c.oficina));
    (p.origen || []).forEach(o => {
      if (esOtro(o)) return;
      if (o?.lead_id) { sumar(pago, Number(o.lead_id), cent(o.monto)); return; }
      sumar(pago, CENTRAL, cent(o?.monto));
      sumar(cuentas, n(o?.cuenta_id) || null, cent(o?.monto));
    });
  });

  // Los proyectos en su orden y la central al final: así, lo que un proyecto puso
  // de más va primero a otro proyecto que le falta, y lo último a la central.
  const quienes = [...new Set([...costo.keys(), ...pago.keys()])].filter(k => k !== CENTRAL).sort((a, b) => a - b);
  quienes.push(CENTRAL);
  const de = k => ({ k, dif: (pago.get(k) || 0) - (costo.get(k) || 0) });
  const puso = quienes.map(de).filter(x => x.dif > 0);
  const falta = quienes.map(de).filter(x => x.dif < 0).map(x => ({ ...x, dif: -x.dif }));

  const pares = [];
  for (const a of puso) {
    for (const b of falta) {
      const c = Math.min(a.dif, b.dif);
      if (c <= 0) continue;
      pares.push({ de: a.k, a: b.k, c });
      a.dif -= c; b.dif -= c;
    }
  }

  // DE QUÉ CUENTA SALIÓ. Lo de cada cuenta cubre primero lo que le toca a la
  // oficina y después lo que le prestó a cada proyecto. Lo que un proyecto pagó
  // por la oficina no salió de ninguna cuenta: va sin cuenta, y su préstamo lo
  // compensa.
  const bolsas = [...cuentas.entries()].map(([cuenta_id, c]) => ({ cuenta_id, c }));
  const sacar = c => {
    const partes = [];
    for (const b of bolsas) {
      const x = Math.min(b.c, c);
      if (x > 0) { partes.push({ cuenta_id: b.cuenta_id, c: x }); b.c -= x; c -= x; }
    }
    if (c > 0) {
      const sin = partes.find(p => p.cuenta_id === null);
      if (sin) sin.c += c; else partes.push({ cuenta_id: null, c });
    }
    return partes;
  };
  const movimientos = sacar(costo.get(CENTRAL) || 0).map(p => ({ cuenta_id: p.cuenta_id, monto: -plata(p.c) }));
  const id = k => (k === CENTRAL ? null : k);
  const prestamos = pares.flatMap(p => (p.de === CENTRAL
    ? sacar(p.c).map(x => ({ presta_lead_id: null, recibe_lead_id: id(p.a), monto: plata(x.c), cuenta_salida_id: x.cuenta_id }))
    : [{ presta_lead_id: id(p.de), recibe_lead_id: id(p.a), monto: plata(p.c), cuenta_salida_id: null }]));

  const proyectos = quienes.filter(k => k !== CENTRAL);
  const suma = (k, lado) => plata(pares.filter(p => p[lado] === k).reduce((t, p) => t + p.c, 0));
  return {
    total: plata([...costo.values(), ...afuera.values()].reduce((t, c) => t + c, 0)),
    afuera: [...afuera].map(([texto, c]) => ({ texto, monto: plata(c) })),
    fondos: proyectos.filter(k => costo.get(k)).map(k => ({ lead_id: k, monto: -plata(costo.get(k)) })),
    prestamos,
    movimientos,
    porProyecto: proyectos.map(k => ({ lead_id: k, costo: plata(costo.get(k) || 0), pago: plata(pago.get(k) || 0), presta: suma(k, "de"), recibe: suma(k, "a") })),
    central: { costo: plata(costo.get(CENTRAL) || 0), pago: plata(pago.get(CENTRAL) || 0) },
  };
}

// ── DE DÓNDE SE PAGA ────────────────────────────────────────────────────────
//
// En la pantalla cada origen es un texto: «central» (la cuenta de HCARQ, sin
// decir cuál), «cuenta:3», «proyecto:12» u «otro» (con lo escrito a mano).

export const claveDelOrigen = o => (esOtro(o) ? "otro" : o?.lead_id ? `proyecto:${Number(o.lead_id)}` : n(o?.cuenta_id) ? `cuenta:${n(o.cuenta_id)}` : CENTRAL);

export function origenDeLaClave(clave, monto, otro = "") {
  const [que, id] = String(clave || "").split(":");
  if (que === "otro") return { otro: limpio(otro), monto };
  if (que === "proyecto") return { lead_id: Number(id), monto };
  if (que === "cuenta") return { cuenta_id: Number(id), monto };
  return { monto };
}

/**
 * Lo mismo que se usó antes, para otro monto: si era uno solo, todo; si estaba
 * repartido, en la misma proporción, y el centavo que sobra en el último.
 */
export function origenParaOtroMonto(origen = [], monto) {
  const total = cent(monto), antes = (origen || []).reduce((t, o) => t + cent(o?.monto), 0);
  if (!origen?.length) return [];
  let van = 0;
  return origen.map((o, i) => {
    const c = i === origen.length - 1 ? total - van : antes ? Math.round(total * cent(o.monto) / antes) : 0;
    van += c;
    return { ...o, monto: plata(c) };
  });
}

/** Lo que está mal en la dedicación, en palabras, o null. */
export function problemaDeLaDedicacion(dedicacion = []) {
  if ((dedicacion || []).some(d => !d?.lead_id)) return "Falta elegir un proyecto.";
  if ((dedicacion || []).some(d => !(n(d.pct) > 0))) return "Falta el % de un proyecto.";
  if (sumaDelPct(dedicacion) > 100.001) return `Los proyectos suman ${sumaDelPct(dedicacion)} %: no puede pasar de 100.`;
  return null;
}

const fmt2 = v => n(v).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Lo que está mal en de dónde se paga, o null. */
export function problemaDelOrigen(origen = [], monto) {
  if (!(n(monto) > 0)) return "Falta el monto.";
  if (!origen?.length) return "Falta de dónde se paga.";
  if (origen.some(o => esOtro(o) && !limpio(o.otro))) return "Falta escribir de dónde sale lo de «Otro».";
  if (origen.some(o => !(n(o?.monto) > 0))) return "Falta cuánto sale de cada lugar.";
  const dif = cent(monto) - cent(sumaDelOrigen(origen));
  if (dif > 0) return `Faltan $${fmt2(plata(dif))} por decir de dónde salen.`;
  if (dif < 0) return `Sobran $${fmt2(plata(-dif))}: entre todos suman más que el monto.`;
  return null;
}
