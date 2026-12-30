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
  assert.equal(meToca(planillas[2], asistente, conOficina), true, "la lista para pago espera a la oficina, que la paga");
  assert.equal(meToca(planillas[2], residente, sinOficina), false);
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

test("el deshacer de la 237 también borra las funciones del pago", () => {
  const deshacer = codigoDe("../supabase/deshacer/237_liquidaciones_a_proveedores.sql");
  for (const f of ["liq_pagar_anticipo", "liq_pagar", "liq_factura_de_la_obra", "liq_facturas_del_proveedor"]) {
    assert.match(deshacer, new RegExp(`drop function if exists public\\.${f}\\(`));
  }
});

// Una planilla N° 2 inventada, como la devuelve liq_planilla: dos rubros, la N° 1 ya pagada.
const planillaInventada = () => ({
  planilla: { id: 22, numero: 2, es_final: false, estado: "lista_para_pago", desde: "2026-11-16", hasta: "2026-11-30",
    actividades: "Empaste de la planta baja", observaciones: "", residente_nombre: "Residente inventado",
    residente_at: "2026-12-01T15:00:00Z", oficina_nombre: "Oficina inventada", oficina_at: "2026-12-02T16:30:00Z" },
  contrato: { codigo: "CT-09", objeto: "Pintura de prueba", fecha: "2026-10-28", proveedor_nombre: "PROVEEDOR INVENTADO",
    proveedor_ruc: "1790000000001", iva_pct: 15, garantia_pct: 5, anticipo_pct: 30 },
  anticipo_total: 300,
  cuentas: [
    { planilla_id: 21, numero: 1, estado: "pagada", base: 400, iva: 60, valor: 460, garantia: 20, anticipo: 120, total: 320,
      total_a_pagar: 320, pagado: 320 },
    { planilla_id: 22, numero: 2, estado: "lista_para_pago", base: 600, iva: 90, valor: 690, garantia: 30, anticipo: 180, total: 480,
      adicionales: 0, adicionales_iva: 0, descuentos: 0, devolucion: 0, saldo_anterior: 0, total_a_pagar: 480 },
  ],
  rubros: [
    { es_titulo: true, descripcion: "PLANTA BAJA" },
    { descripcion: "Empaste inventado", unidad: "m²", contratado: 100, precio_unitario: 4, esta: 50, acumulado: 100, saldo: 0,
      valor_esta: 200, valor_acumulado: 400, por_planilla: [{ numero: 1, cantidad: 50, valor: 200 }] },
    { descripcion: "Pintura inventada", unidad: "m²", contratado: 100, precio_unitario: 6, esta: 66.67, acumulado: 100, saldo: 0,
      valor_esta: 400, valor_acumulado: 600, por_planilla: [{ numero: 1, cantidad: 33.33, valor: 200 }] },
  ],
  otras: [],
});

test("la hoja impresa sigue su formato: una columna por planilla, el resumen y las firmas", async () => {
  const { hojaDeLiquidacion, dinero } = await import("../src/modules/liquidaciones/hoja.js");
  const h = hojaDeLiquidacion(planillaInventada(), { proyecto: "Proyecto inventado" });
  assert.equal(h.titulo, "PLANILLA DE LIQUIDACIÓN N° 2 · PINTURA DE PRUEBA");
  assert.deepEqual(h.columnas, ["PLANILLA 1"]);
  assert.equal(h.actual, "PLANILLA 2 ACTUAL");
  assert.deepEqual(h.cabecera[3], ["PERÍODO", "16 AL 30 DE NOVIEMBRE DE 2026"]);
  const empaste = h.filas.find(f => f.descripcion === "Empaste inventado");
  assert.deepEqual([empaste.cantidades, empaste.cantidadActual, empaste.valores, empaste.valorActual, empaste.valorTotal], [[50], 50, [200], 200, 400]);
  assert.deepEqual([h.totalValores, h.totalActual, h.totalAcumulado], [[400], 600, 1000]);
  assert.deepEqual(h.resumen.find(r => r.texto === "TOTAL").valores, [320, 480, 800]);
  assert.deepEqual(h.anticipo.at(-1), ["Por amortizar", 0]);
  assert.deepEqual(h.garantia[2], ["Total a esta fecha", 50]);
  assert.deepEqual(h.planillas, [["1", "$320,00", "$320,00", "Pagada"], ["2", "$480,00", "-", "Pendiente de pago"]]);
  assert.deepEqual(h.totalAPagar, { texto: "TOTAL A PAGAR PLANILLA 2", valor: 480 });
  // La hora de las firmas es la de Quito.
  assert.equal(h.firmas[0].cuando, "Aprobó en FOREMAN el 02/12/2026 11:30");
  assert.equal(h.firmas[1].nombre, "Residente inventado");
  assert.equal(dinero(-5), "-$5,00");
});

test("la hoja junta las planillas viejas cuando son muchas, para que entre en el papel", async () => {
  const { hojaDeLiquidacion } = await import("../src/modules/liquidaciones/hoja.js");
  const d = planillaInventada();
  d.planilla.numero = 7; d.planilla.id = 77; d.planilla.estado = "borrador";
  d.cuentas = [1, 2, 3, 4, 5, 6].map(n => ({ planilla_id: n, numero: n, estado: "pagada", base: 10, total_a_pagar: 10, pagado: 10 }))
    .concat([{ planilla_id: 77, numero: 7, estado: "borrador", base: 10, total_a_pagar: 10 }]);
  d.rubros = [{ descripcion: "Rubro inventado", contratado: 70, precio_unitario: 1, esta: 10, acumulado: 70, saldo: 0, valor_esta: 10,
    valor_acumulado: 70, por_planilla: [1, 2, 3, 4, 5, 6].map(n => ({ numero: n, cantidad: 10, valor: 10 })) }];
  const h = hojaDeLiquidacion(d);
  assert.deepEqual(h.columnas, ["PLANILLAS 1 A 3", "PLANILLA 4", "PLANILLA 5", "PLANILLA 6"]);
  assert.deepEqual(h.filas[0].cantidades, [30, 10, 10, 10]);
  assert.equal(h.borrador, true);
});

test("el Excel tiene los números como números", async () => {
  const { filasDeExcel } = await import("../src/modules/liquidaciones/excel.js");
  const { filas } = filasDeExcel(planillaInventada());
  const fila = filas.find(f => f[1] === "Pintura inventada");
  assert.deepEqual(fila.slice(0, 5), [2, "Pintura inventada", "m²", 100, 6]);
  assert.equal(filas.find(f => String(f[1]).startsWith("TOTAL A PAGAR")).at(-1), 480);
});

test("cada paso deja la tarea en la base y la pantalla pide su correo", () => {
  const sql = codigoDe("../supabase/migrations/237_liquidaciones_a_proveedores.sql");
  for (const f of ["liq_enviar", "liq_aprobar", "liq_observar", "liq_pagar"]) {
    const cuerpo = sql.slice(sql.indexOf(`create or replace function public.${f}(`), sql.indexOf("end $$;", sql.indexOf(`create or replace function public.${f}(`)));
    assert.match(cuerpo, /p\.tareas := public\.liq_avisar\(p\);\s+return p;/, f);
  }
  assert.match(sql, /'liq_puede_el\(bigint,text\)', 'liq_avisar\(public\.liq_planillas\)'\] loop\s+execute format\('revoke all on function public\.%s from public, anon, authenticated'/);
  const datos = codigoDe("../src/modules/liquidaciones/datos.js");
  assert.match(datos, /fetch\("\/api\/aviso\?de=tarea"/);
  for (const f of ["enviar", "aprobar", "observar", "pagar"]) assert.match(datos, new RegExp(`export const ${f} = .*conAvisos\\(llamar\\("liq_${f}"`));
});

test("248: la tarea de «Corregir» de una planilla que empezó el proveedor no se queda sin dueño", () => {
  const funcion = sql => { const a = sql.indexOf("create or replace function public.liq_avisar("); return sql.slice(a, sql.indexOf("end $$;", a)); };
  const renglones = t => t.split("\n").map(r => r.trim()).filter(Boolean);
  const antes = renglones(funcion(codigoDe("../supabase/migrations/242_anticipos_entregados_y_anexos.sql")));
  const sql = codigoDe("../supabase/migrations/248_liquidaciones_corregir_sin_quien_la_cargo.sql");
  const ahora = funcion(sql);
  // Es la función de la 242, entera y en su orden: no se pierde ningún renglón.
  let van = 0;
  const nuevos = [];
  for (const r of renglones(ahora)) { if (r === antes[van]) van++; else nuevos.push(r); }
  assert.equal(van, antes.length);
  assert.ok(antes.length > 40);
  // Lo único nuevo: sin quien la cargó, al residente del proyecto que no la observó y, si no hay otro, al Director.
  assert.equal(nuevos.filter(r => !r.startsWith("--")).length, 8);
  assert.match(ahora, /if p\.creado_por is not null then\s+v_para := array\[p\.creado_por\];\s+else\s/);
  assert.match(ahora, /a\.lead_id = v_lead and x\.rol = 'residente' and coalesce\(x\.activo, true\) and x\.id is distinct from f\.id;\s+if v_para is null then\s+select array_agg\(x\.id\) into v_para from public\.usuarios x where x\.rol = 'owner' and coalesce\(x\.activo, true\);\s+end if;\s+end if;\s+v_titulo := format\('Corregir la planilla/);
  // La app sigue sin poder llamarla, y fuera de la función no se toca ninguna tabla ni ningún dato.
  const loDemas = sql.replace(ahora, "").split("\n").filter(r => !r.startsWith("--")).join("\n");
  assert.match(loDemas, /revoke all on function public\.liq_avisar\(public\.liq_planillas\) from public, anon, authenticated;/);
  assert.doesNotMatch(loDemas, /\b(alter|create table|drop|insert|update|delete|grant)\b/i);
});

test("NOVA lee la oferta con el mismo lector de las cotizaciones, y nada entra sin revisarlo", () => {
  const c = codigoDe("../src/modules/liquidaciones/LeerOferta.jsx");
  assert.match(c, /import\("\.\.\/controlObra\/cotizacionesOrden"\)/);
  assert.match(c, /leerConNova\(/);
  // Se guarda solo con «Agregar», después de mirar la lectura.
  assert.equal((c.match(/datos\.agregarRubros\(/g) || []).length, 1);
  assert.match(c, /const agregar = async/);
});

test("a pantalla completa (22/12/2026): el contrato se crea solo y sus renglones se escriben en el vacío del final", () => {
  const k = codigoDe("../src/modules/liquidaciones/FichaContrato.jsx");
  const p = codigoDe("../src/modules/liquidaciones/FichaPlanilla.jsx");
  const m = codigoDe("../src/modules/liquidaciones/ModuloLiquidaciones.jsx");
  assert.match(k, /<PantallaCompleta/);
  assert.match(p, /<PantallaCompleta/);
  // Sin formulario ni botón de «Crear»: la hoja se abre y el contrato nace con el proveedor.
  assert.doesNotMatch(m, /Crear el contrato/);
  assert.match(m, /setAbierto\(\{ tipo: "contrato", id: null, obraId:/);
  // Nada de renglones en blanco: el vacío del final crea el renglón con lo escrito.
  assert.match(k, /Escribí aquí y se agrega otro renglón/);
  assert.doesNotMatch(k, />\+ Rubro</);
  assert.match(codigoDe("../src/modules/liquidaciones/datos.js"), /agregarRubro\(contratoId, \{ orden, esTitulo = false, valores = \{\} \}\)/);
  // Lo que se paga ya no va en una columna angosta.
  assert.doesNotMatch(p, /className="liq-dos"/);
  assert.match(p, /className="liq-paga"/);
});
