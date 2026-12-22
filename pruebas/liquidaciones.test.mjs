// Liquidaciones a proveedores, fase 1a (plan aprobado por Hernán el 20/12/2026;
// dibujos, el 22/12/2026).
//
//   node --test pruebas/
//
// Acá van las reglas de la pantalla. Las cuentas las hace la base (migración
// 237) y se prueban en la base de pruebas con `npm run probar-liquidaciones`,
// dentro de una transacción que se deshace.
//
// Todos los nombres y números son inventados.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  plata, cantidad, pct, periodoCorto, periodoLargo, fechaLarga, estadoDe, leTocaA, queMeToca, meToca, pagadaEnParte,
  GRUPOS, estaEn, contarGrupos, grupoInicial, leerNumero, rutaDelArchivo, esResidente,
} from "../src/modules/liquidaciones/reglas.js";

const codigoDe = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const liso = t => String(t).replace(/ | /g, " ");

const director = { id: 1, role: "owner" };
const residente = { id: 2, role: "residente" };
const asistente = { id: 3, role: "assistant" };
const permisos = lista => p => lista.includes(p);
const conOficina = permisos(["liquidaciones.ver", "liquidaciones.aprobar"]);
const sinOficina = permisos(["liquidaciones.ver"]);

test("la plata y las cantidades se escriben como en su formato", () => {
  assert.equal(liso(plata(1404)), "$1.404,00");
  assert.equal(liso(plata(-60)), "−$60,00");
  assert.equal(liso(plata("643.93")), "$643,93");
  assert.equal(liso(cantidad(65)), "65,00");
  assert.equal(liso(cantidad(-5)), "−5,00");
  assert.equal(pct(30), "30 %");
  assert.equal(pct(null), "");
});

test("el período se dice corto en la lista y largo en la planilla", () => {
  assert.equal(periodoCorto("2026-12-01", "2026-12-15"), "1 al 15 dic");
  assert.equal(periodoCorto("2026-11-28", "2026-12-05"), "28 nov al 5 dic");
  assert.equal(periodoCorto("2026-12-28", "2027-01-03"), "28 dic 2026 al 3 ene 2027");
  assert.equal(periodoCorto(null, null), "sin período");
  assert.equal(periodoLargo("2026-12-01", "2026-12-15"), "1 al 15 de diciembre de 2026");
  assert.equal(periodoLargo("2026-11-16", "2026-12-15"), "16 de noviembre al 15 de diciembre de 2026");
  assert.equal(fechaLarga("2026-10-28"), "28 de octubre de 2026");
});

test("cada estado se dice con palabras, y una observada no es un borrador más", () => {
  assert.equal(estadoDe({ estado: "borrador" }).texto, "Borrador");
  assert.equal(estadoDe({ estado: "borrador", observada_texto: "Son 4, no 5" }).texto, "Observada");
  assert.equal(estadoDe({ estado: "enviada" }).texto, "Enviada");
  assert.equal(estadoDe({ estado: "aprobada_residente" }).texto, "Aprobada por el residente");
  assert.equal(estadoDe({ estado: "lista_para_pago" }).texto, "Lista para pago");
  assert.equal(estadoDe({ estado: "pagada", pagado: 512, total_a_pagar: 512 }).texto, "Pagada");
  assert.equal(estadoDe({ estado: "pagada", pagado: 480, total_a_pagar: 512 }).texto, "Pagada en parte");
});

test("pagada en parte: solo si se pagó menos de lo que había que pagar", () => {
  assert.equal(pagadaEnParte({ estado: "pagada", pagado: 480, total_a_pagar: 512 }), true);
  assert.equal(pagadaEnParte({ estado: "pagada", pagado: 512, total_a_pagar: 512 }), false);
  assert.equal(pagadaEnParte({ estado: "pagada", pagado: null, total_a_pagar: 512 }), false);
  assert.equal(pagadaEnParte({ estado: "lista_para_pago", pagado: 1, total_a_pagar: 512 }), false);
});

test("el visto del residente lo da el residente (o el Director); el de la oficina, quien tiene el permiso", () => {
  assert.equal(esResidente(residente), true);
  assert.equal(esResidente(director), true);
  assert.equal(esResidente(asistente), false);

  const enviada = { estado: "enviada" };
  assert.equal(queMeToca(enviada, residente, sinOficina).aprobar, true);
  assert.equal(queMeToca(enviada, asistente, conOficina).aprobar, false, "la oficina no se salta al residente");
  assert.equal(queMeToca(enviada, asistente, conOficina).aprobarPrecio, true, "pero sí puede aprobar el precio de un adicional");

  const delResidente = { estado: "aprobada_residente" };
  assert.equal(queMeToca(delResidente, residente, sinOficina).aprobar, false);
  assert.equal(queMeToca(delResidente, residente, sinOficina).aprobarPrecio, false);
  assert.equal(queMeToca(delResidente, asistente, conOficina).aprobar, true);
  assert.equal(queMeToca(delResidente, asistente, conOficina).observar, true);

  assert.equal(queMeToca({ estado: "lista_para_pago" }, asistente, conOficina).observar, true, "la oficina la puede devolver un paso");
  assert.equal(queMeToca({ estado: "pagada" }, director, conOficina).observar, false, "una pagada ya no se observa");
  assert.equal(queMeToca({ estado: "borrador" }, asistente, sinOficina).editar, true);
  assert.equal(queMeToca({ estado: "enviada" }, asistente, sinOficina).editar, false);
});

test("a quién le toca el paso que sigue", () => {
  assert.equal(leTocaA({ estado: "borrador" }), "Quien la carga");
  assert.equal(leTocaA({ estado: "borrador", observada_texto: "x" }), "Quien la cargó");
  assert.equal(leTocaA({ estado: "enviada" }), "Residente");
  assert.equal(leTocaA({ estado: "aprobada_residente" }), "Oficina");
  assert.equal(leTocaA({ estado: "pagada" }), "");
});

test("los grupos de la lista: cada planilla cae donde se la busca", () => {
  const planillas = [
    { planilla_id: 1, estado: "enviada" },
    { planilla_id: 2, estado: "borrador", observada_texto: "Son 4, no 5" },
    { planilla_id: 3, estado: "lista_para_pago" },
    { planilla_id: 4, estado: "pagada", pagado: 480, total_a_pagar: 512 },
    { planilla_id: 5, estado: "pagada", pagado: 259.6, total_a_pagar: 259.6 },
    { planilla_id: 6, estado: "borrador" },
    { planilla_id: 7, estado: "anulada" },
  ];
  const c = contarGrupos(planillas, residente, sinOficina);
  assert.deepEqual(c, { mias: 2, por_aprobar: 1, observadas: 1, para_pago: 1, pagadas: 2, borradores: 1, todas: 6 });
  assert.deepEqual(GRUPOS.map(g => g.id), ["mias", "por_aprobar", "observadas", "para_pago", "pagadas", "borradores", "todas"]);
  assert.equal(estaEn("todas", planillas[6], residente, sinOficina), false, "una anulada no se cuenta");
  assert.equal(meToca(planillas[0], asistente, conOficina), false, "la enviada espera al residente, no a la oficina");
});

test("la lista abre en lo que me toca, y si no hay nada, en todas", () => {
  assert.equal(grupoInicial([{ estado: "enviada" }], residente, sinOficina), "mias");
  assert.equal(grupoInicial([{ estado: "enviada" }], asistente, sinOficina), "todas");
  assert.equal(grupoInicial([], director, conOficina), "todas");
});

test("los números se escriben como sea: con coma, con punto o con miles", () => {
  assert.equal(leerNumero("1.234,5"), 1234.5);
  assert.equal(leerNumero("1,234.5"), 1234.5);
  assert.equal(leerNumero("12,5"), 12.5);
  assert.equal(leerNumero("$ 9.50"), 9.5);
  assert.equal(leerNumero("45"), 45);
  assert.equal(leerNumero(""), null);
  assert.equal(leerNumero("abc"), null);
});

test("cada archivo va en la carpeta de su contrato y su planilla, sin tildes ni espacios", () => {
  assert.equal(rutaDelArchivo({ contratoId: 7, nombre: "Oferta del proveedor.pdf" }, 1000), "liquidaciones/7/1000-Oferta-del-proveedor.pdf");
  assert.equal(rutaDelArchivo({ contratoId: 7, planillaId: 31, nombre: "Medición cielos ñ.jpg" }, 1000), "liquidaciones/7/planilla-31/1000-Medicion-cielos-n.jpg");
});

// ── Lo que tiene que seguir siendo así en el código ──

test("las cuentas no se hacen en la pantalla: vienen de la base", () => {
  const datos = codigoDe("../src/modules/liquidaciones/datos.js");
  for (const f of ["liq_resumen", "liq_contrato", "liq_planilla", "liq_contrato_nuevo", "liq_planilla_nueva", "liq_enviar", "liq_aprobar", "liq_observar", "liq_aprobar_precio"]) {
    assert.ok(datos.includes(`"${f}"`), `falta la llamada a ${f}`);
  }
  // El recorrido no se escribe a mano: el estado, el pago y las firmas solo los cambian las funciones.
  assert.doesNotMatch(datos, /estado:\s*"(enviada|aprobada|lista_para_pago|pagada)/);
  const ficha = codigoDe("../src/modules/liquidaciones/FichaPlanilla.jsx");
  assert.doesNotMatch(ficha, /\.reduce\([^)]*total_a_pagar/);
});

test("el módulo nace apagado: no está en ningún rol por defecto, y entra por su permiso", () => {
  const permisosJs = codigoDe("../src/lib/permisos.js");
  assert.match(permisosJs, /id: "liquidaciones\.ver"/);
  assert.match(permisosJs, /id: "liquidaciones\.aprobar"/);
  const porDefecto = permisosJs.slice(permisosJs.indexOf("export const POR_DEFECTO"));
  assert.doesNotMatch(porDefecto, /liquidaciones\./);
  const app = codigoDe("../src/App.jsx");
  assert.match(app, /lazy\(\(\) => import\("\.\/modules\/liquidaciones\/ModuloLiquidaciones"\)\)/);
  assert.match(app, /puede\("liquidaciones\.ver"\) && vista === "liquidaciones"/);
  const menu = codigoDe("../src/components/Sidebar.jsx");
  assert.match(menu, /puede\("liquidaciones\.ver"\) && item\("liquidaciones"/);
});

test("el rubro del presupuesto se elige en el panel del costado, nunca en una lista desplegable", () => {
  for (const f of ["FichaContrato.jsx", "FichaPlanilla.jsx"]) {
    const c = codigoDe(`../src/modules/liquidaciones/${f}`);
    assert.match(c, /<PresupuestoFlotante/);
    assert.doesNotMatch(c, /<select/);
  }
});

test("no hay window.confirm: borrar pide el sí adentro de la pantalla", () => {
  for (const f of ["ModuloLiquidaciones.jsx", "FichaContrato.jsx", "FichaPlanilla.jsx"]) {
    assert.doesNotMatch(codigoDe(`../src/modules/liquidaciones/${f}`), /window\.confirm|[^.\w]confirm\(/);
  }
});

test("la migración 237: sin datos reales, con su deshacer, y el historial solo lo escriben las funciones", () => {
  const sql = codigoDe("../supabase/migrations/237_liquidaciones_a_proveedores.sql");
  assert.match(sql, /create policy "liquidaciones" on public\.liq_historial for select/);
  assert.match(sql, /array\['liq_contratos','liq_contrato_rubros','liq_planillas','liq_planilla_lineas','liq_archivos'\] loop\s+execute format\('alter table public\.%I enable row level security'/);
  assert.doesNotMatch(sql, /insert into public\.(obras|proveedores|usuarios)/);
  const deshacer = codigoDe("../supabase/deshacer/237_liquidaciones_a_proveedores.sql");
  for (const t of ["liq_historial", "liq_archivos", "liq_planilla_lineas", "liq_planillas", "liq_contrato_rubros", "liq_contratos"]) {
    assert.match(deshacer, new RegExp(`drop table if exists public\\.${t};`));
  }
});
