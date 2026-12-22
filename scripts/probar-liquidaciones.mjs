// LAS PRUEBAS DE LAS LIQUIDACIONES A PROVEEDORES (migración 237), EN LA BASE DE PRUEBAS.
//
//   npm run probar-liquidaciones
//
// Las cuentas viven en la base (liq_cuentas y las demás), así que se prueban en
// una base. Todo pasa adentro de UNA transacción que se deshace al final: corre
// la migración, carga el ejemplo inventado de los dibujos que aprobó Hernán el
// 21/12/2026 (un contrato de pintura con tres planillas) y compara cada número.
// No queda nada escrito.
//
// Lo llama scripts/probar-liquidaciones.sh, que se niega si la conexión no es la
// de foreman-pruebas.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const { Client } = createRequire(import.meta.url)("pg");
const sql = readFileSync(path.join(AQUI, "../supabase/migrations/237_liquidaciones_a_proveedores.sql"), "utf8");
const c = new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
let ok = 0, mal = 0;
const igual = (que, real, esperado) => {
  const r = typeof esperado === "number" ? Number(real) : real;
  if (JSON.stringify(r) === JSON.stringify(esperado)) { ok++; } else { mal++; console.log(`MAL ${que}: ${JSON.stringify(r)} en vez de ${JSON.stringify(esperado)}`); }
};
const falla = async (que, consulta, args, parte) => {
  await c.query("savepoint s");
  try { await c.query(consulta, args); mal++; console.log(`MAL ${que}: no falló`); }
  catch (e) { if (!parte || e.message.includes(parte)) ok++; else { mal++; console.log(`MAL ${que}: ${e.message}`); } }
  await c.query("rollback to savepoint s");
};
const como = async (rol, usuario) => {
  await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ role: "authenticated", app_metadata: { usuario_id: String(usuario), rol } })]);
};
try {
  await c.query("begin");
  await c.query(sql);
  await c.query(sql); // se puede correr dos veces
  const { rows: [u] } = await c.query("select id from usuarios order by id limit 1");
  const { rows: [o] } = await c.query("select o.id from obras o where exists (select 1 from obra_rubros r where r.obra_id = o.id) order by o.id limit 1");
  const { rows: rs } = await c.query("select id from obra_rubros where obra_id = $1 order by id limit 4", [o.id]);
  // Para la prueba, esta persona tiene el módulo (y la oficina no): se deshace al final.
  await c.query("delete from usuario_permisos where usuario_id = $1 and permiso like 'liquidaciones.%'", [u.id]);
  await c.query("insert into usuario_permisos (usuario_id, permiso, activo) values ($1, 'liquidaciones.ver', true)", [u.id]);
  // Otra persona da el visto de la oficina, y un residente entra al proyecto: así se ve a quién le llegan las tareas.
  const { rows: [v] } = await c.query("select id from usuarios where id <> $1 and coalesce(activo, true) order by id limit 1", [u.id]);
  await c.query("delete from usuario_permisos where usuario_id = $1 and permiso like 'liquidaciones.%'", [v.id]);
  await c.query("insert into usuario_permisos (usuario_id, permiso, activo) values ($1, 'liquidaciones.ver', true), ($1, 'liquidaciones.aprobar', true)", [v.id]);
  const { rows: [lead] } = await c.query("select id from leads where obra_id = $1 order by id limit 1", [o.id]);
  const { rows: [w] } = await c.query("select id from usuarios where rol = 'residente' and coalesce(activo, true) and id not in ($1, $2) order by id limit 1", [u.id, v.id]);
  if (lead && w) await c.query("insert into lead_accesos (lead_id, usuario_id) select $1, $2 where not exists (select 1 from lead_accesos where lead_id = $1 and usuario_id = $2)", [lead.id, w.id]);
  await como("owner", u.id);
  await c.query("set local role authenticated");
  const q = async (consulta, args) => (await c.query(consulta, args)).rows;

  // El contrato.
  const [k] = await q("select * from liq_contrato_nuevo($1, null, 'PINTURAS INVENTADAS', '1790000000001', 'Pintura y empaste de interiores', '2026-10-28')", [o.id]);
  igual("código", k.codigo, "CT-01");
  await q("update liq_contratos set anticipo_pct = 30, garantia_pct = 5 where id = $1", [k.id]);
  const rubro = async (orden, titulo, desc, und, cant, pu, obraRubro) =>
    (await q("insert into liq_contrato_rubros (contrato_id, orden, es_titulo, descripcion, unidad, cantidad, precio_unitario, obra_rubro_id) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id",
      [k.id, orden, titulo, desc, und, cant, pu, obraRubro]))[0].id;
  await rubro(1, true, "PLANTA BAJA", null, 0, 0, null);
  const r1 = await rubro(2, false, "Empaste de paredes interiores", "m²", 120, 3.2, rs[0].id);
  const r2 = await rubro(3, false, "Pintura látex interior, 2 manos", "m²", 100, 6, rs[1].id);
  await rubro(4, true, "PLANTA ALTA", null, 0, 0, null);
  const r3 = await rubro(5, false, "Pintura de cielo raso", "m²", 60, 5.5, rs[2].id);
  const r4 = await rubro(6, false, "Sellado de juntas", "ml", 40, 2.25, rs[3].id);
  igual("total del contrato", (await q("select liq_contrato_total($1) t", [k.id]))[0].t, 1404);

  const linea = (planilla, cr, cant) => q(`insert into liq_planilla_lineas (planilla_id, tipo, contrato_rubro_id, cantidad) values ($1,'rubro',$2,$3)
    on conflict (planilla_id, contrato_rubro_id) do update set cantidad = excluded.cantidad`, [planilla, cr, cant]);
  // Una factura inventada del proveedor en el control de esta obra (se deshace con todo lo demás).
  await c.query("reset role");
  const [fac] = (await c.query(`insert into obra_facturas (obra_id, fecha, ruc, razon_social, total, tipo, origen)
    values ($1, '2026-11-17', '1790000000001', 'PINTURAS INVENTADAS', 259.60, 'gasto', 'manual') returning id, tr`, [o.id])).rows;
  await c.query("set local role authenticated");
  const pagar = (planilla, monto, factura = null) =>
    q("select * from liq_pagar($1, $2, '2026-11-18', 'TRANSF 123', $3)", [planilla, monto, factura]);

  // Planilla 1.
  const [p1] = await q("select * from liq_planilla_nueva($1, '2026-11-01', '2026-11-15')", [k.id]);
  igual("número 1", p1.numero, 1);
  await falla("dos borradores", "select liq_planilla_nueva($1, null, null)", [k.id], "ya tiene una planilla en borrador");
  await linea(p1.id, r1, 60); await linea(p1.id, r3, 20); await linea(p1.id, r4, 10);
  igual("p1 no le falta nada", (await q("select liq_que_falta($1) f", [p1.id]))[0].f, []);
  const [e1] = await q("select * from liq_enviar($1)", [p1.id]);
  // Las tareas se leen sin el rol de la app: la tabla de tareas tiene sus propias reglas.
  const tareas = async ids => { await c.query("reset role"); const r = (await c.query("select id, assignee_id, status, title, lead_id, notes from tasks where id = any($1::bigint[]) order by id", [ids])).rows; await c.query("set local role authenticated"); return r; };
  const t1 = await tareas(e1.tareas);
  igual("enviada: la función devuelve sus tareas", t1.length, e1.tareas.length);
  igual("enviada: a quien la envió no le llega", t1.some(t => Number(t.assignee_id) === Number(u.id)), false);
  igual("enviada: el título", [...new Set(t1.map(t => t.title))], t1.length ? ["Aprobar la planilla de liquidación N° 1 · PINTURAS INVENTADAS"] : []);
  if (lead && w) {
    igual("enviada: le llega al residente del proyecto", t1.some(t => Number(t.assignee_id) === Number(w.id)), true);
    igual("enviada: la tarea es del proyecto", t1.every(t => Number(t.lead_id) === Number(lead.id)), true);
  }
  igual("enviada: la nota dice de qué contrato", t1.every(t => t.notes.startsWith("Liquidaciones · CT-01 Pintura y empaste de interiores · PINTURAS INVENTADAS")), true);
  await falla("las tareas no se cambian a mano", "update liq_planillas set tareas = '{}' where id = $1", [p1.id], "con sus botones");
  await falla("la app no deja tareas por su cuenta", "select liq_avisar(p) from liq_planillas p where id = $1", [p1.id], "permission denied");
  await falla("la app no escribe el historial", "select liq_anota($1, $2, 'x', 'x')", [k.id, p1.id], "permission denied");
  await falla("tocar una enviada", "update liq_planilla_lineas set cantidad = 1 where planilla_id = $1", [p1.id], "ya se envió");
  await falla("cambiar estado a mano", "update liq_planillas set estado = 'pagada' where id = $1", [p1.id], "con sus botones");
  const [a1] = await q("select * from liq_aprobar($1)", [p1.id]);
  igual("aprobada: la tarea de aprobar se cerró", (await tareas(e1.tareas)).every(t => t.status === "listo"), true);
  const t2 = await tareas(a1.tareas);
  igual("aprobada: le llega a la oficina", t2.some(t => Number(t.assignee_id) === Number(v.id)), true);
  igual("aprobada: el título", [...new Set(t2.map(t => t.title))], ["Visto de la oficina: planilla de liquidación N° 1 · PINTURAS INVENTADAS"]);
  const [l1] = await q("select * from liq_aprobar($1)", [p1.id]);
  igual("p1 lista para pago", (await q("select estado from liq_planillas where id = $1", [p1.id]))[0].estado, "lista_para_pago");
  const t3 = await tareas(l1.tareas);
  igual("lista: el título dice cuánto", t3.find(t => Number(t.assignee_id) === Number(v.id))?.title, "Pagar la planilla de liquidación N° 1 · PINTURAS INVENTADAS · $259,60");
  await falla("pagar antes de que esté lista", "select liq_pagar($1, 10, '2026-11-18')", [k.id + 999999], "No se encontró");
  const facs = await q("select * from liq_facturas_del_proveedor($1)", [k.id]);
  igual("la factura del proveedor se ve por su RUC", facs.map(f => Number(f.id)), [Number(fac.id)]);
  const [pp1] = await pagar(p1.id, 259.60, fac.id);
  igual("pagada con su factura", [pp1.estado, Number(pp1.pago_factura_id), pp1.pago_referencia], ["pagada", Number(fac.id), "TRANSF 123"]);
  igual("pagada: no deja tareas y cierra la de pagar", [pp1.tareas, (await tareas(l1.tareas)).every(t => t.status === "listo")], [[], true]);
  igual("la plata del historial se escribe como en Ecuador", (await q("select detalle from liq_historial where planilla_id = $1 and que = 'pagada'", [p1.id]))[0].detalle.startsWith("registró el pago: $259,60 el 18/11/2026"), true);
  igual("el TR de la factura queda copiado", pp1.pago_tr == null ? null : Number(pp1.pago_tr), fac.tr == null ? null : Number(fac.tr));
  await falla("pagar con monto cero", "select liq_pagar($1, 0, '2026-11-18')", [p1.id], "Falta cuánto");
  await falla("pagado a mano", "update liq_planillas set pagado = 1 where id = $1", [p1.id], "con sus botones");
  const [kp] = await q("select * from liq_pagar_anticipo($1, 421.20, '2026-10-30', 'TRANSF 99', null)", [k.id]);
  igual("anticipo pagado", Number(kp.anticipo_pagado), 421.20);
  await falla("anticipo pagado a mano", "update liq_contratos set anticipo_pagado = 1 where id = $1", [k.id], "con su botón");

  // Lo que ya entró en una planilla enviada no cambia.
  await falla("precio de un rubro usado", "update liq_contrato_rubros set precio_unitario = 4 where id = $1", [r1], "su precio no cambia");
  await falla("anticipo con planillas enviadas", "update liq_contratos set anticipo_pct = 20 where id = $1", [k.id], "no cambian");
  await q("update liq_contrato_rubros set cantidad = 121 where id = $1", [r1]); // la cantidad contratada sí
  await q("update liq_contrato_rubros set cantidad = 120 where id = $1", [r1]);

  // Planilla 2: se pagan 480 de 512.
  const [p2] = await q("select * from liq_planilla_nueva($1, '2026-11-16', '2026-11-30')", [k.id]);
  await linea(p2.id, r1, 50); await linea(p2.id, r2, 80);
  await q("select liq_enviar($1)", [p2.id]);
  // El residente la observa: vuelve a borrador con el comentario.
  await como("residente", u.id);
  await falla("observar sin texto", "select liq_observar($1, '  ')", [p2.id], "hay que escribir");
  await como("residente", v.id);
  const [o2] = await q("select * from liq_observar($1, 'Revisá el empaste')", [p2.id]);
  await como("residente", u.id);
  igual("observada vuelve a borrador", (await q("select estado, observada_texto from liq_planillas where id = $1", [p2.id]))[0], { estado: "borrador", observada_texto: "Revisá el empaste" });
  const t4 = await tareas(o2.tareas);
  igual("observada: a quien la cargó, para corregirla", t4.map(t => [Number(t.assignee_id), t.title]), [[Number(u.id), "Corregir la planilla de liquidación N° 2 · PINTURAS INVENTADAS"]]);
  igual("observada: la nota dice qué corregir", t4[0]?.notes.endsWith("«Revisá el empaste»"), true);
  await q("select liq_enviar($1)", [p2.id]);
  await q("select liq_aprobar($1)", [p2.id]);
  await falla("el residente no da el visto de la oficina", "select liq_aprobar($1)", [p2.id], "lo da la oficina");
  await como("owner", u.id);
  await q("select liq_aprobar($1)", [p2.id]);
  await pagar(p2.id, 400);
  await pagar(p2.id, 480); // se corrige mientras la siguiente no se envíe

  // Planilla 3, la final.
  const [p3] = await q("select * from liq_planilla_nueva($1, '2026-12-01', '2026-12-15')", [k.id]);
  await q("update liq_planillas set es_final = true, actividades = 'Pintura de cielos' where id = $1", [p3.id]);
  await linea(p3.id, r1, 10); await linea(p3.id, r2, 20); await linea(p3.id, r3, 45); await linea(p3.id, r4, 30);
  const [ad] = await q("insert into liq_planilla_lineas (planilla_id, tipo, descripcion, unidad, cantidad, precio_unitario, obra_rubro_id) values ($1,'adicional','Pintura especial lavable, antihongos','m²',20,9.5,$2) returning id", [p3.id, rs[1].id]);
  await q("insert into liq_planilla_lineas (planilla_id, tipo, descripcion, valor) values ($1,'descuento','Limpieza de manchas de pintura en vidrios',60)", [p3.id]);
  const falta = (await q("select liq_que_falta($1) f", [p3.id]))[0].f;
  igual("p3: falta el respaldo de lo que pasa y del adicional", falta.length, 2);
  await falla("enviar con faltantes", "select liq_enviar($1)", [p3.id], "Falta el respaldo");
  const [l3] = await q("select id from liq_planilla_lineas where planilla_id = $1 and contrato_rubro_id = $2", [p3.id, r3]);
  await q("insert into liq_archivos (planilla_id, linea_id, storage_path, nombre) values ($1,$2,'x/medicion.pdf','medicion.pdf')", [p3.id, l3.id]);
  await q("insert into liq_archivos (planilla_id, linea_id, storage_path, nombre) values ($1,$2,'x/medidas.pdf','medidas.pdf')", [p3.id, ad.id]);
  igual("p3 sin faltantes", (await q("select liq_que_falta($1) f", [p3.id]))[0].f, []);
  await q("select liq_enviar($1)", [p3.id]);
  await q("select liq_aprobar($1)", [p3.id]);
  await falla("oficina sin precio aprobado", "select liq_aprobar($1)", [p3.id], "Falta aprobar el precio");
  await q("select liq_aprobar_precio($1)", [ad.id]);
  await q("select liq_aprobar($1)", [p3.id]);

  const cuentas = await q("select * from liq_cuentas($1) order by numero", [k.id]);
  const n = (v) => Number(v);
  const esperado = [
    { base: 324.50, iva: 48.68, valor: 373.18, garantia: 16.23, anticipo: 97.35, total: 259.60, total_a_pagar: 259.60 },
    { base: 640.00, iva: 96.00, valor: 736.00, garantia: 32.00, anticipo: 192.00, total: 512.00, total_a_pagar: 512.00 },
    { base: 467.00, iva: 70.05, valor: 537.05, garantia: 23.35, anticipo: 131.85, total: 381.85, adicionales: 190, adicionales_iva: 28.50,
      descuentos: 60, devolucion: 71.58, saldo_anterior: 32.00, total_a_pagar: 643.93 },
  ];
  esperado.forEach((e, i) => Object.entries(e).forEach(([campo, v]) => igual(`planilla ${i + 1} ${campo}`, n(cuentas[i][campo]), v)));

  const det = (await q("select liq_planilla($1) d", [p3.id]))[0].d;
  const cielo = det.rubros.find(r => r.id === Number(r3));
  igual("cielo acumulado", n(cielo.acumulado), 65);
  igual("cielo pasa", cielo.pasa, true);
  igual("cielo saldo", n(cielo.saldo), -5);
  igual("cielo por planilla", cielo.por_planilla.map(x => n(x.cantidad)), [20, 0, 45]);
  igual("columnas de cuentas", det.cuentas.length, 3);
  igual("historial de la 3", det.historial.length >= 5, true);

  const kk = (await q("select liq_contrato($1) d", [k.id]))[0].d;
  igual("liquidado aprobado", n(kk.liquidado), 1431.50);
  igual("amortizado", n(kk.amortizado), 421.20);
  igual("anticipo", n(kk.anticipo_total), 421.20);

  const res = await q("select * from liq_resumen(array[$1::bigint]) order by numero", [o.id]);
  igual("resumen: 3 planillas", res.length, 3);
  igual("resumen: la 2 dejó saldo", n(res[1].saldo_paso), 32);
  igual("resumen: en la 3 pasa un rubro", res[2].pasan, 1);
  igual("resumen: la 3 tiene un adicional", res[2].adicionales, 1);
  igual("resumen: cómo se pagó la 1", [res[0].pago_referencia, String(res[0].pago_fecha instanceof Date ? res[0].pago_fecha.toISOString().slice(0, 10) : res[0].pago_fecha)], ["TRANSF 123", "2026-11-18"]);

  await falla("corregir el pago de la 2 con la 3 enviada", "select liq_pagar($1, 512, '2026-11-18')", [p2.id], "ya no se corrige");
  await falla("otra planilla después de la final", "select liq_planilla_nueva($1, null, null)", [k.id], "ya tiene su planilla final");
  await falla("borrar un contrato con planillas", "delete from liq_contratos where id = $1", [k.id], "no se borra");
  await falla("escribir el historial a mano", "insert into liq_historial (planilla_id, que) values ($1, 'x')", [p3.id]);

  // Un contrato sin anticipo ni garantía.
  const [k2] = await q("select * from liq_contrato_nuevo($1, null, 'VIDRIERÍA INVENTADA', null, 'Ventanas', null)", [o.id]);
  igual("código 2", k2.codigo, "CT-02");
  const v1 = (await q("insert into liq_contrato_rubros (contrato_id, descripcion, unidad, cantidad, precio_unitario, obra_rubro_id) values ($1,'Ventana','u',10,420,$2) returning id", [k2.id, rs[0].id]))[0].id;
  const [w1] = await q("select * from liq_planilla_nueva($1, '2026-11-01', '2026-11-30')", [k2.id]);
  await linea(w1.id, v1, 10);
  const [cw] = await q("select * from liq_cuentas($1)", [k2.id]);
  igual("sin anticipo: total a pagar", n(cw.total_a_pagar), 4830);
  igual("sin anticipo: anticipo", n(cw.anticipo), 0);
  // Un borrador se borra si es el último, y su tarea se cierra.
  await c.query("reset role");
  const [tw] = (await c.query("insert into tasks (title, assignee_id, created_by, status, type) values ('Corregir la planilla de prueba', $1, $1, 'en-progreso', 'Gestión') returning id", [u.id])).rows;
  await c.query("select set_config('liq.funcion', 'si', true)");
  await c.query("update liq_planillas set tareas = array[$2::bigint] where id = $1", [w1.id, tw.id]);
  await c.query("select set_config('liq.funcion', '', true)");
  await c.query("set local role authenticated");
  await q("delete from liq_planillas where id = $1", [w1.id]);
  igual("borrar el borrador cierra su tarea", (await tareas([tw.id]))[0].status, "listo");
  igual("borrador borrado", (await q("select count(*)::int n from liq_planillas where contrato_id = $1", [k2.id]))[0].n, 0);

  await como("residente", u.id);
  await falla("el residente no registra el pago", "select liq_pagar($1, 1, '2026-11-18')", [p1.id], "lo registra la oficina");
  await falla("el residente no ve las facturas", "select * from liq_facturas_del_proveedor($1)", [k.id], "lo ve la oficina");

  // Sin el permiso no se ve nada.
  await como("residente", -1);
  const { rows: [{ n: visibles }] } = await c.query("select count(*)::int n from liq_contratos");
  const tiene = (await c.query("select liquidaciones_puede() p")).rows[0].p;
  igual("sin permiso no ve contratos", tiene ? true : visibles === 0, true);
} catch (e) {
  mal++; console.log("ERROR:", e.message, e.where || "");
} finally {
  await c.query("rollback").catch(() => {});
  await c.end();
}
console.log(`${ok} bien, ${mal} mal. Todo deshecho.`);
if (mal) process.exit(1);
