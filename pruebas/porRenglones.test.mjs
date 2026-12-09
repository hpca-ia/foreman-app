// Aprobar una cotización por renglones (Hernán, 3/12/2026: «que lea los
// ítems, así se puede aprobar por ítem y no toda la cotización»).
//
//   node --test pruebas/

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renglonesParaGuardar, pieParaGuardar, comprobar, dichoDeLaComprobacion, ivaDelPapel, cuentaDeLoAprobado,
  dichoDeLaCuenta, faltaParaAprobar, notaDeLaAprobacion, fueraDeAntes, comoSeDecidio, cotizacionEnJuego, plata, tipoDelPapel,
} from "../src/modules/compras/porRenglones.js";

const codigoDe = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");

// Un papel de mentira: dos trabajos, IVA del 15 % sobre todo.
const ITEMS = [
  { id: 1, orden: 1, descripcion: "Trabajo de prueba A, con material", cantidad: 4, unidad: "u", unitario: 30, monto: 120, aprobado: null },
  { id: 2, orden: 2, descripcion: "Trabajo de prueba B", cantidad: 8, unidad: "u", unitario: 10, monto: 80, aprobado: null },
];
const PIE = { subtotal: 200, iva: 30, total: 230, descuento: null };

test("lo que leyó NOVA se guarda renglón por renglón, en el orden del papel", () => {
  const filas = renglonesParaGuardar([
    { item: 1, descripcion: "  Trabajo A  ", cantidad: 4, unidad: "u", unitario: 30, monto: 120.004, rubro_id: 7 },
    { descripcion: "Trabajo B", cantidad: 0, unidad: "", unitario: null, monto: 80 },
    { descripcion: "", cantidad: 3, monto: 9 },
    { descripcion: "Un título sin números", cantidad: 0, monto: 0 },
  ]);
  assert.deepEqual(filas, [
    { orden: 1, item: "1", descripcion: "Trabajo A", cantidad: 4, unidad: "u", unitario: 30, monto: 120 },
    { orden: 2, item: null, descripcion: "Trabajo B", cantidad: null, unidad: null, unitario: null, monto: 80 },
  ]);
});

test("del pie se guardan los números del papel, tal como se leyeron", () => {
  const pie = pieParaGuardar({ items: ITEMS, totales: { subtotal: 200, iva: 30, total: 230 }, descuento: 0, iva: 15 }, "2026-12-03T10:00:00Z");
  assert.deepEqual(pie, { leida_at: "2026-12-03T10:00:00Z", renglones: 2, subtotal: 200, iva: 30, total: 230, descuento: null });
  // Lo que el papel no trae queda vacío, no en cero.
  assert.deepEqual(pieParaGuardar({ items: [], totales: null }, null), { leida_at: null, renglones: 0, subtotal: null, iva: null, total: null, descuento: null });
  assert.equal(pieParaGuardar({ items: ITEMS, totales: { subtotal: 200 }, cortado: true }, null).cortado, true);
});

test("los renglones que suman el subtotal del papel cuadran", () => {
  const c = comprobar(ITEMS, PIE);
  assert.equal(c.quedo, "cuadra");
  assert.equal(c.contra, "subtotal");
  assert.match(dichoDeLaComprobacion(c, 2), /^Los 2 renglones suman \$200,00, lo mismo que el subtotal del papel\.$/);
});

test("un papel sin IVA aparte se comprueba contra su total", () => {
  const c = comprobar(ITEMS, { subtotal: null, iva: null, total: 200 });
  assert.equal(c.quedo, "cuadra");
  assert.equal(c.contra, "total");
  // Con IVA aparte y sin subtotal no hay contra qué: el total lleva el impuesto.
  assert.equal(comprobar(ITEMS, { subtotal: null, iva: 30, total: 230 }).quedo, "sin-comprobar");
});

test("si lo leído no suma lo del papel se dice con los números, y no se calla", () => {
  const c = comprobar(ITEMS, { subtotal: 260, iva: 39, total: 299 });
  assert.equal(c.quedo, "no-cuadra");
  const dicho = dichoDeLaComprobacion(c, 2);
  assert.match(dicho, /suman \$200,00 y el subtotal del papel dice \$260,00: faltan \$60,00/);
  assert.match(dicho, /Mirá el papel antes de aprobar por renglón/);
  // Y si un renglón no multiplica, también.
  const malo = comprobar([{ ...ITEMS[0], unitario: 35 }, ITEMS[1]], PIE);
  assert.equal(malo.quedo, "no-cuadra");
  assert.match(dichoDeLaComprobacion(malo, 2), /en 1 renglón cantidad por precio no da su total/);
});

test("sin pie no se puede comprobar, y sin renglones se dice que no hay", () => {
  assert.equal(comprobar(ITEMS, null).quedo, "sin-comprobar");
  assert.match(dichoDeLaComprobacion(comprobar(ITEMS, null), 2), /No se pudo comprobar contra el papel/);
  assert.equal(comprobar([], PIE).quedo, "sin-renglones");
  assert.match(dichoDeLaComprobacion(comprobar([], PIE), 0), /no encontró renglones/);
});

test("el IVA se saca por renglón solo si el papel lo cobra parejo", () => {
  assert.deepEqual(ivaDelPapel(PIE), { tipo: "parejo", pct: 15 });
  assert.deepEqual(ivaDelPapel({ subtotal: 200, iva: 10, total: 210 }), { tipo: "parejo", pct: 5 });
  // Solo las tarifas que existen (5 % y 15 %). Un papel con renglones al 15 % y otros al 0 % puede
  // dar justo un 9 % o un 10 % del subtotal: no es parejo, y tomarlo así le cobraba IVA al que no lo lleva.
  assert.deepEqual(ivaDelPapel({ subtotal: 1000, iva: 90, total: 1090 }), { tipo: "no-se-reparte", porque: "iva" });
  assert.deepEqual(ivaDelPapel({ subtotal: 1000, iva: 100, total: 1100 }), { tipo: "no-se-reparte", porque: "iva" });
  assert.deepEqual(ivaDelPapel({ subtotal: 200, iva: 24, total: 224 }), { tipo: "no-se-reparte", porque: "iva" });
  // Un papel con renglones gravados y exentos: el IVA no es un porcentaje entero del subtotal.
  assert.deepEqual(ivaDelPapel({ subtotal: 200, iva: 18.75, total: 218.75 }), { tipo: "no-se-reparte", porque: "iva" });
  assert.deepEqual(ivaDelPapel({ subtotal: 200, iva: null, total: 200 }), { tipo: "sin-iva" });
  assert.deepEqual(ivaDelPapel({ subtotal: null, iva: null, total: 200 }), { tipo: "sin-iva" });
  // El total es más que el subtotal y no se leyó de qué.
  assert.deepEqual(ivaDelPapel({ subtotal: 200, iva: null, total: 230 }), { tipo: "no-se-reparte", porque: "iva" });
  assert.deepEqual(ivaDelPapel({ subtotal: 180, iva: 27, total: 207, descuento: 20 }), { tipo: "no-se-reparte", porque: "descuento", descuento: 20 });
  assert.deepEqual(ivaDelPapel(null), { tipo: "sin-pie" });
});

test("con todo marcado es la cotización entera, por el monto de su papel: no se calcula nada", () => {
  const c = cuentaDeLoAprobado({ items: ITEMS, fuera: new Set(), pie: PIE, montoDelPapel: 230 });
  assert.equal(c.parcial, false);
  assert.equal(c.total, 230);
  assert.equal(dichoDeLaCuenta(c), "");
  assert.equal(faltaParaAprobar(c, ""), null);
});

test("con un renglón afuera se aprueba la suma de los marcados, con el IVA del papel", () => {
  const c = cuentaDeLoAprobado({ items: ITEMS, fuera: new Set([1]), pie: PIE, montoDelPapel: 230 });
  assert.equal(c.parcial, true);
  assert.deepEqual([c.subtotal, c.iva, c.pct, c.total], [80, 12, 15, 92]);
  assert.deepEqual(c.si.map(x => x.id), [2]);
  assert.deepEqual(c.no.map(x => x.id), [1]);
  assert.equal(dichoDeLaCuenta(c), "Se aprueba 1 de 2 renglones: $80,00 + IVA 15 % $12,00 = $92,00.");
});

test("lo aprobado y lo no aprobado, con su IVA, suman el total del papel", () => {
  const a = cuentaDeLoAprobado({ items: ITEMS, fuera: new Set([1]), pie: PIE });
  const b = cuentaDeLoAprobado({ items: ITEMS, fuera: new Set([2]), pie: PIE });
  assert.equal(Math.round((a.total + b.total) * 100) / 100, 230);
});

test("si el IVA no es parejo, o hay descuento, lo aprobado queda en la suma de sus renglones y se dice", () => {
  const mixto = cuentaDeLoAprobado({ items: ITEMS, fuera: new Set([1]), pie: { subtotal: 200, iva: 18.75, total: 218.75 } });
  assert.deepEqual([mixto.total, mixto.iva, mixto.comoVa], [80, null, "sin-repartir-iva"]);
  assert.match(dichoDeLaCuenta(mixto), /\$80,00, sin IVA\. El IVA de este papel no es parejo/);
  const conDescuento = cuentaDeLoAprobado({ items: ITEMS, fuera: new Set([1]), pie: { subtotal: 180, iva: 27, total: 207, descuento: 20 } });
  assert.deepEqual([conDescuento.total, conDescuento.comoVa], [80, "sin-repartir-descuento"]);
  assert.match(dichoDeLaCuenta(conDescuento), /descuento de \$20,00 sobre el total, que no se reparte/);
  const sinIva = cuentaDeLoAprobado({ items: ITEMS, fuera: new Set([1]), pie: { subtotal: null, iva: null, total: 200 } });
  assert.deepEqual([sinIva.total, sinIva.comoVa], [80, "sin-iva"]);
  assert.equal(dichoDeLaCuenta(sinIva), "Se aprueba 1 de 2 renglones: $80,00.");
  const sinPie = cuentaDeLoAprobado({ items: ITEMS, fuera: new Set([1]), pie: null });
  assert.match(dichoDeLaCuenta(sinPie), /\$80,00, la suma de esos renglones\./);
});

test("para dejar renglones afuera hay que decir por qué; y con ninguno marcado no se aprueba", () => {
  const c = cuentaDeLoAprobado({ items: ITEMS, fuera: new Set([1]), pie: PIE });
  assert.match(faltaParaAprobar(c, "  "), /por qué no se aprueba lo que queda afuera/);
  assert.equal(faltaParaAprobar(c, "El trabajo A está caro"), null);
  const nada = cuentaDeLoAprobado({ items: ITEMS, fuera: new Set([1, 2]), pie: PIE });
  assert.match(faltaParaAprobar(nada, "no"), /si no se aprueba nada, devolvela/);
  assert.match(dichoDeLaCuenta(nada), /si no se aprueba nada, devolvela/);
});

test("en el historial queda qué se aprobó, qué no y por cuánto", () => {
  const c = cuentaDeLoAprobado({ items: ITEMS, fuera: new Set([1]), pie: PIE });
  assert.equal(notaDeLaAprobacion({ cuenta: c, proveedor: "Proveedor de prueba", comentario: "El trabajo A está caro." }),
    "Aprobada por renglones: 1 de 2 de la cotización de Proveedor de prueba, por $92,00 ($80,00 + IVA 15 %). "
    + "Se aprueba: «Trabajo de prueba B» ($80,00). No se aprueba: «Trabajo de prueba A, con material» ($120,00). El trabajo A está caro.");
});

test("con muchos renglones la nota nombra los primeros y cuenta el resto", () => {
  const muchos = Array.from({ length: 12 }, (_, k) => ({ id: k + 1, descripcion: `Renglón ${k + 1}`, monto: 10 }));
  const c = cuentaDeLoAprobado({ items: muchos, fuera: new Set([12]), pie: null });
  const nota = notaDeLaAprobacion({ cuenta: c, comentario: "x" });
  assert.match(nota, /«Renglón 8» \(\$10,00\); y 3 más\. No se aprueba: «Renglón 12»/);
});

test("al volver a abrir, quedan desmarcados los que no se aprobaron la vez anterior", () => {
  const decididos = [{ ...ITEMS[0], aprobado: false }, { ...ITEMS[1], aprobado: true }];
  assert.deepEqual([...fueraDeAntes(decididos)], [1]);
  assert.deepEqual(comoSeDecidio(decididos), { porRenglones: true, si: 1, no: 1 });
  // Aprobada entera no escribe nada en los renglones.
  assert.deepEqual(comoSeDecidio(ITEMS), { porRenglones: false, si: 0, no: 0 });
  assert.equal(fueraDeAntes(ITEMS).size, 0);
});

test("se marcan los renglones de la cotización elegida, o de la única", () => {
  const dos = [{ id: 10 }, { id: 11 }];
  assert.equal(cotizacionEnJuego(dos, { proforma_id: 11 }).id, 11);
  assert.equal(cotizacionEnJuego(dos, { proforma_id: null }), null);
  assert.equal(cotizacionEnJuego([{ id: 10 }], { proforma_id: null }).id, 10);
  assert.equal(cotizacionEnJuego([], null), null);
});

test("la plata se escribe como en el resto de FOREMAN", () => {
  assert.equal(plata(1234.5), "$1.234,50");
  assert.equal(plata(-3), "−$3,00");
});

test("la tabla de renglones no deja duplicar un papel leído dos veces a la vez, y se va con su cotización", () => {
  const sql = codigoDe("../supabase/migrations/208_renglones_de_la_cotizacion.sql").split("\n").filter(l => !l.trim().startsWith("--")).join("\n");
  assert.match(sql, /create unique index if not exists compras_items_lugar on public\.compras_items \(adjunto_id, orden\)/);
  assert.match(sql, /adjunto_id\s+bigint not null references public\.compras_adjuntos\(id\) on delete cascade/);
  assert.match(sql, /alter table public\.compras_adjuntos add column if not exists lectura jsonb/);
  assert.match(sql, /enable row level security/);
});

test("un papel que el depósito devuelve sin tipo se reconoce por su nombre", () => {
  assert.equal(tipoDelPapel("cotizacion.PDF", ""), "application/pdf");
  assert.equal(tipoDelPapel("foto de la proforma.jpeg", "application/octet-stream"), "image/jpeg");
  assert.equal(tipoDelPapel("planilla.xlsx", ""), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  // Si el depósito sí dice qué es, vale eso.
  assert.equal(tipoDelPapel("sin-extension", "image/png"), "image/png");
});

// ── La pantalla y el servidor, por su texto ─────────────────────────────

test("la sección se llama «Órdenes de compra» en el menú, en su título y en los permisos", () => {
  assert.match(codigoDe("../src/components/Sidebar.jsx"), /item\("compras", "Órdenes de compra", ShoppingCart, "O\. compra"\)/);
  assert.match(codigoDe("../src/modules/compras/ModuloCompras.jsx"), />Órdenes de compra<\/div>/);
  assert.doesNotMatch(codigoDe("../src/modules/compras/ModuloCompras.jsx"), />Compras<\/div>/);
  assert.match(codigoDe("../src/lib/permisos.js"), /\{ id: "compras\.ver", label: "Órdenes de compra",/);
});

test("al subir la cotización NOVA lee sus renglones aparte, sin frenar el pedido; y sin la 208 no se le pide nada", () => {
  const p = codigoDe("../src/modules/compras/ModalSolicitud.jsx");
  // No se espera: quien sube tiene que poder pedir el visto ya.
  assert.match(p, /if \(r\.adjunto && seLeeSola\(archivo\)\) \{ yaSeIntento\.current\.add\(r\.adjunto\.id\); leerRenglones\(r\.adjunto, \{ archivo \}\); \}/);
  assert.doesNotMatch(p, /await leerRenglones\(r\.adjunto/);
  // Antes de llamar a NOVA se mira si hay dónde guardar.
  assert.match(p, /const hay = await renglonesDe\(adjunto\.solicitud_id\);\s+if \(hay\.sinTabla\) \{ setRenglones\(hay\); return; \}[\s\S]{0,400}await leerYGuardar\(adjunto,/);
  // Y la lista solo se dibuja con la tabla.
  assert.match(p, /\{renglones\.sinTabla === false && \(\s+<RenglonesDeCotizacion cotizacion=\{a\}/);
});

test("la lectura que arranca sola no pisa la que otra pantalla ya guardó; «Leer de nuevo» sí reemplaza", () => {
  const d = codigoDe("../src/modules/compras/renglones.js");
  assert.match(d, /if \(!forzar\) \{[\s\S]{0,300}if \(ahora\?\.lectura\) return \{ yaEstaba: true \};/);
  // El lector es el mismo de las órdenes de cambio y Beneficios, traído recién al leer.
  assert.match(d, /const \{ leerConNova \} = await import\("\.\.\/controlObra\/cotizacionesOrden"\);/);
  // Dos pantallas leyendo a la vez no duplican.
  assert.match(d, /if \(e2 && e2\.code !== "23505"\) return \{ error: e2\.message \};/);
});

test("aprobar por renglones: primero el motivo, después la marca en cada renglón, y el pedido pasa por lo aprobado", () => {
  const p = codigoDe("../src/modules/compras/ModalSolicitud.jsx");
  const aprobar = p.slice(p.indexOf("const aprobar = () => hacer(async () => {"), p.indexOf("const devolver = () => hacer(async () => {"));
  assert.ok(aprobar.indexOf("faltaParaAprobar(cuenta, comentario)") < aprobar.indexOf("guardarSolicitud(viva.id, form)"));
  assert.ok(aprobar.indexOf("guardarDecisiones(renglonesEnJuego, fuera, currentUser)") < aprobar.indexOf(`moverA(viva, "aprobada"`));
  // Con el anticipo que se haya decidido al aprobar (migración 209), en el mismo movimiento.
  assert.match(aprobar, /extra: \{ proforma_id: enJuego\.id, proveedor: enJuego\.proveedor \|\| viva\.proveedor \|\| null, monto: cuenta\.total, \.\.\.\(ant\?\.campos \|\| \{\}\) \}/);
  // Si aprobar falla, la marca no queda sobre un pedido que sigue esperando.
  assert.match(aprobar, /if \(m\.error\) \{ await borrarDecisiones\(viva\.id\); await cargarRenglones\(\); return m; \}/);
  assert.match(aprobar, /avisarAprobacionPorRenglones\(viva\.id, nota, currentUser\);/);
  // Solo decide quien da el visto, sobre un pedido que lo espera.
  assert.match(p, /const puedoDecidir = editando && estado === "pendiente_aprobacion" && apruebo && \(!esMia \|\| currentUser\?\.role === "owner"\);/);
  assert.match(p, /const decidePorRenglon = puedoDecidir && renglones\.sinTabla === false && renglonesEnJuego\.length > 0;/);
});

test("si los renglones cambiaron mientras se marcaban, no se aprueba a ciegas", () => {
  const d = codigoDe("../src/modules/compras/renglones.js");
  assert.match(d, /if \(tocadas !== items\.length\) \{\s+return "Los renglones de esta cotización cambiaron mientras los mirabas/);
});

test("el aviso de la aprobación por renglones no dice que la compra «sigue donde estaba»", () => {
  const a = codigoDe("../api/_aviso-compra.js");
  assert.match(a, /const \{ solicitudId, texto, autorId, pendiente, porRenglones \} = req\.body \|\| \{\};/);
  assert.match(a, /: porRenglones\s+\? "Lo aprobado ya pasó a compras\. Lo que no se aprobó queda marcado en el mismo pedido, con el motivo\."/);
  assert.match(codigoDe("../src/modules/compras/renglones.js"), /autorId: quien\?\.id \?\? null, porRenglones: true \}/);
});

test("desde el correo se ven los renglones, y se dice que por renglón se aprueba en FOREMAN", () => {
  const s = codigoDe("../api/portal.js");
  assert.match(s, /compras_items\?solicitud_id=eq\.\$\{compra\.id\}&select=id,adjunto_id,orden,descripcion,cantidad,unidad,unitario,monto,aprobado&order=adjunto_id,orden/);
  assert.match(s, /renglones: Array\.isArray\(renglones\) \? renglones : \[\],/);
  const p = codigoDe("../src/portal/AprobarCompra.jsx");
  assert.match(p, /para aprobar solo algunos renglones, abrila en FOREMAN\./);
});
