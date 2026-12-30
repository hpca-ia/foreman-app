// LAS PRUEBAS DE LAS LIQUIDACIONES A PROVEEDORES (migraciones 237, 242 y 248), EN LA BASE DE PRUEBAS.
//
//   npm run probar-liquidaciones
//
// Las cuentas viven en la base (liq_cuentas y las demás), así que se prueban en
// una base. Todo pasa adentro de UNA transacción que se deshace al final: corre
// las migraciones, carga el ejemplo inventado de los dibujos que aprobó Hernán el
// 21/12/2026 (un contrato de pintura con tres planillas) y compara cada número.
// Desde la 242 el anticipo es lo que de verdad se entregó: los pagos del
// ejemplo se inventan acá mismo, en el control, la caja chica y una orden.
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
const sql242 = readFileSync(path.join(AQUI, "../supabase/migrations/242_anticipos_entregados_y_anexos.sql"), "utf8");
const sql248 = readFileSync(path.join(AQUI, "../supabase/migrations/248_liquidaciones_corregir_sin_quien_la_cargo.sql"), "utf8");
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
  await c.query(sql242);
  await c.query(sql242); // esta también
  await c.query(sql248);
  await c.query(sql248); // y esta
  const { rows: [u] } = await c.query("select id from usuarios order by id limit 1");
  const { rows: [o] } = await c.query("select o.id from obras o where exists (select 1 from obra_rubros r where r.obra_id = o.id) order by o.id limit 1");
  // La obra puede tener ya contratos cargados para probar a mano: los códigos siguen desde ahí.
  const { rows: [{ n: yaHay }] } = await c.query("select coalesce(max(nullif(regexp_replace(codigo, '\\D', '', 'g'), '')::int), 0)::int n from liq_contratos where obra_id = $1", [o.id]);
  const codigo = i => `CT-${String(yaHay + i).padStart(2, "0")}`;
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
  const [k] = await q("select * from liq_contrato_nuevo($1, null, 'PINTURAS INVENTADAS', '1791234560001', 'Pintura y empaste de interiores', '2026-10-28')", [o.id]);
  igual("código", k.codigo, codigo(1));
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
    values ($1, '2026-11-17', '1791234560001', 'PINTURAS INVENTADAS', 259.60, 'gasto', 'manual') returning id, tr`, [o.id])).rows;
  await c.query("set local role authenticated");
  const pagar = (planilla, monto, factura = null) =>
    q("select * from liq_pagar($1, $2, '2026-11-18', 'TRANSF 123', $3)", [planilla, monto, factura]);

  // ── Los anticipos entregados (242) ──
  // Pagos inventados en esta obra. Como superusuario: se deshacen con todo lo demás.
  const sinRol = async (consulta, args) => { await c.query("reset role"); const r = (await c.query(consulta, args)).rows; await c.query("set local role authenticated"); return r; };
  const papel = async (ruc, nombre, total, mas = {}) => (await sinRol(`insert into obra_facturas (obra_id, fecha, ruc, razon_social, total, tipo, origen, clase, archivo_url, archivo_nombre)
    values ($1, '2026-10-29', $2, $3, $4, 'gasto', 'manual', $5, $6, $7) returning id, tr`, [o.id, ruc, nombre, total, mas.clase || "anticipo", mas.archivo || null, mas.archivo ? "anticipo.pdf" : null]))[0];
  const pago = async (factura, monto, forma = "transferencia") => (await sinRol("insert into obra_pagos (factura_id, obra_id, fecha, monto, forma) values ($1, $2, '2026-10-30', $3, $4) returning id", [factura, o.id, monto, forma]))[0].id;
  const fa1 = await papel("1791234560001", "PINTURAS INVENTADAS", 300, { archivo: "obra-facturas/inventado/anticipo.pdf" });
  const pg1 = await pago(fa1.id, 200), pg2 = await pago(fa1.id, 100, "cheque");
  const fa2 = await papel(null, "Pinturas  Inventadas.", 50);          // sin RUC: coincide por el nombre
  const pg3 = await pago(fa2.id, 50);
  const fa3 = await papel("1700000019", "ZUTANO DE PRUEBA INVENTADO", 80); // a otro nombre
  const pg4 = await pago(fa3.id, 80);
  const fa4 = await papel("1791234560001", "PINTURAS INVENTADAS", 40); // pagada con una nota de crédito: no es plata entregada
  await pago(fa4.id, 40, "nota de crédito");
  const [caja] = await sinRol("insert into cajas_chicas (obra_id) values ($1) returning id", [o.id]);
  const [gasto] = await sinRol("insert into cajas_gastos (caja_id, descripcion, proveedor, ruc, monto, fecha, estado) values ($1, 'Adelanto en efectivo', 'PINTURAS INVENTADAS', '1791234560001', 30, '2026-10-31', 'aprobado') returning id", [caja.id]);
  await sinRol("insert into cajas_gastos (caja_id, descripcion, proveedor, ruc, monto, fecha, estado, devuelto_at) values ($1, 'Uno devuelto', 'PINTURAS INVENTADAS', '1791234560001', 99, '2026-10-31', 'devuelto', now())", [caja.id]);
  const [orden] = await sinRol("insert into compras_solicitudes (obra_id, descripcion, proveedor, estado, pagado_monto, pagado_at) values ($1, 'Pintura de prueba', 'Pinturas Inventadas', 'aprobada', 25, '2026-10-31') returning id", [o.id]);
  const claves = lista => lista.map(x => x.clave).sort();
  const deEste = await q("select * from liq_pagos_del_contratista($1)", [k.id]);
  igual("pagos al contratista: por RUC, por nombre, de la caja y de la orden", claves(deEste), [`caja:${gasto.id}`, `orden:${orden.id}`, `pago:${pg1}`, `pago:${pg2}`, `pago:${pg3}`].sort());
  igual("pagos al contratista: de dónde sale cada uno", [...new Set(deEste.map(x => x.de_donde))].sort(), ["Caja chica", "Control", `ODC${orden.id}`].sort());
  igual("pagos al contratista: ninguno tomado todavía", deEste.some(x => x.tomado || x.descartado || x.en_otro), false);
  igual("buscar por otro nombre", claves(await q("select * from liq_pagos_del_contratista($1, 'zutano de prueba')", [k.id])), [`pago:${pg4}`]);
  igual("buscar por otro nombre: no es del contratista", (await q("select * from liq_pagos_del_contratista($1, 'zutano de prueba')", [k.id]))[0].coincide, false);
  // En la obra puede haber otros pagos de verdad: alcanza con que el inventado esté.
  igual("buscar por el monto", claves(await q("select * from liq_pagos_del_contratista($1, '80')", [k.id])).includes(`pago:${pg4}`), true);
  igual("buscar algo que no está", (await q("select * from liq_pagos_del_contratista($1, 'zzqq no existe')", [k.id])).length, 0);
  igual("buscar por la TR", fa3.tr == null ? true : claves(await q("select * from liq_pagos_del_contratista($1, $2)", [k.id, `TR${fa3.tr}`])).includes(`pago:${pg4}`), true);
  await falla("la app no escribe los anticipos por su cuenta", "insert into liq_anticipos (contrato_id, monto) values ($1, 5)", [k.id], "row-level security");
  await falla("la app no lee los pagos de toda la obra", "select * from liq_pagos_del_proyecto($1)", [o.id], "permission denied");
  // Se traen los que son del contratista; el que no es de este contrato se quita y no se vuelve a ofrecer.
  igual("traer los del contratista", (await q("select liq_anticipos_traer($1) n", [k.id]))[0].n, 5);
  igual("traer de nuevo no repite", (await q("select liq_anticipos_traer($1) n", [k.id]))[0].n, 0);
  const lista = async () => (await q("select liq_contrato($1) d", [k.id]))[0].d;
  const anticipoDe = async clave => { const [tipo, id] = clave.split(":"); const campo = { pago: "pago_id", caja: "caja_gasto_id", orden: "solicitud_id" }[tipo];
    return (await q(`select * from liq_anticipos where contrato_id = $1 and ${campo} = $2`, [k.id, id]))[0]; };
  igual("entregado: todo lo traído", Number((await lista()).anticipo_total), 405);
  igual("el contrato queda al día para el enlace del Externo", Number((await q("select anticipo_pagado from liq_contratos where id = $1", [k.id]))[0].anticipo_pagado), 405);
  for (const clave of [`pago:${pg3}`, `caja:${gasto.id}`, `orden:${orden.id}`]) await q("select liq_anticipo_quitar($1)", [(await anticipoDe(clave)).id]);
  igual("quitados: ya no cuentan", Number((await lista()).anticipo_total), 300);
  igual("quitados: quedan en la lista, marcados", (await lista()).anticipos.filter(a => a.descartado).length, 3);
  igual("quitados: no se vuelven a traer", (await q("select liq_anticipos_traer($1) n", [k.id]))[0].n, 0);
  igual("quitados: la búsqueda los marca", (await q("select * from liq_pagos_del_contratista($1)", [k.id])).filter(x => x.descartado).length, 3);
  await q("select liq_anticipo_quitar($1, false)", [(await anticipoDe(`pago:${pg3}`)).id]);
  igual("volver a poner uno", Number((await lista()).anticipo_total), 350);
  await q("select liq_anticipo_quitar($1)", [(await anticipoDe(`pago:${pg3}`)).id]);
  // El gasto de caja entra al control: su pago es el mismo gasto, no uno nuevo.
  const fa5 = (await sinRol("insert into obra_facturas (obra_id, fecha, ruc, razon_social, total, tipo, origen, clase, caja_gasto_id) values ($1, '2026-10-31', '1791234560001', 'PINTURAS INVENTADAS', 30, 'gasto', 'caja_chica', 'recibo', $2) returning id", [o.id, gasto.id]))[0];
  await sinRol("update cajas_gastos set obra_factura_id = $1 where id = $2", [fa5.id, gasto.id]);
  const pg5 = await pago(fa5.id, 30);
  igual("el gasto que entró al control sigue siendo el mismo", (await q("select * from liq_pagos_del_contratista($1)", [k.id])).find(x => x.clave === `pago:${pg5}`)?.descartado, true);
  await falla("un pago traído no se corrige acá", "select liq_anticipo_guardar($1, '{\"monto\": 1}')", [(await anticipoDe(`pago:${pg1}`)).id], "se corrige allá");
  const conNota = (await q("select * from liq_anticipo_guardar($1, '{\"nota\": \" Primer anticipo \"}')", [(await anticipoDe(`pago:${pg1}`)).id]))[0];
  igual("la nota de un pago traído sí se escribe", conNota.nota, "Primer anticipo");
  await como("residente", u.id);
  await falla("el residente no carga anticipos", "select liq_anticipos_traer($1)", [k.id], "los carga la oficina");
  await falla("el residente no busca pagos", "select * from liq_pagos_del_contratista($1)", [k.id], "los carga la oficina");
  igual("el residente sí ve la lista", (await lista()).anticipos.length, 5);
  await como("owner", u.id);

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
  igual("enviada: la nota dice de qué contrato", t1.every(t => t.notes.startsWith(`Liquidaciones · ${codigo(1)} Pintura y empaste de interiores · PINTURAS INVENTADAS`)), true);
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
  igual("las facturas del proveedor se ven por su RUC", facs.map(f => Number(f.id)).sort((a, b) => a - b), [fac.id, fa1.id, fa4.id, fa5.id].map(Number).sort((a, b) => a - b));
  const [pp1] = await pagar(p1.id, 259.60, fac.id);
  igual("pagada con su factura", [pp1.estado, Number(pp1.pago_factura_id), pp1.pago_referencia], ["pagada", Number(fac.id), "TRANSF 123"]);
  igual("pagada: no deja tareas y cierra la de pagar", [pp1.tareas, (await tareas(l1.tareas)).every(t => t.status === "listo")], [[], true]);
  igual("la plata del historial se escribe como en Ecuador", (await q("select detalle from liq_historial where planilla_id = $1 and que = 'pagada'", [p1.id]))[0].detalle.startsWith("registró el pago: $259,60 el 18/11/2026"), true);
  igual("el TR de la factura queda copiado", pp1.pago_tr == null ? null : Number(pp1.pago_tr), fac.tr == null ? null : Number(fac.tr));
  await falla("pagar con monto cero", "select liq_pagar($1, 0, '2026-11-18')", [p1.id], "Falta cuánto");
  await falla("pagado a mano", "update liq_planillas set pagado = 1 where id = $1", [p1.id], "con sus botones");
  await falla("el pago único del anticipo ya no existe", "select liq_pagar_anticipo($1, 1, '2026-10-30', null, null)", [k.id], "does not exist");
  await falla("anticipo pagado a mano", "update liq_contratos set anticipo_pagado = 1 where id = $1", [k.id], "con su botón");
  // La planilla 1 ya se envió: lo que descontó quedó atado a ella y no cambia.
  igual("los anticipos de la 1 quedaron atados a ella", (await q("select count(*)::int n from liq_anticipos where planilla_id = $1", [p1.id]))[0].n, 2);
  await falla("quitar uno ya descontado", "select liq_anticipo_quitar($1)", [(await anticipoDe(`pago:${pg1}`)).id], "ya lo descontó la planilla N° 1");
  await falla("anotar en uno ya descontado", "select liq_anticipo_guardar($1, '{\"nota\": \"x\"}')", [(await anticipoDe(`pago:${pg2}`)).id], "no cambia");
  await sinRol("update obra_pagos set monto = 110 where id = $1", [pg2]);
  igual("si el pago cambia allá, se avisa", (await lista()).anticipos.find(a => a.fijo && a.aviso)?.aviso, "Allá ahora dice $110,00.");
  await falla("y uno ya descontado no se pone al día", "select liq_anticipo_al_dia($1)", [(await anticipoDe(`pago:${pg2}`)).id], "ya lo descontó");
  await sinRol("update obra_pagos set monto = 100 where id = $1", [pg2]);
  // El pago de la planilla 1 está en el control con su factura: no es un anticipo.
  await pago(fac.id, 259.60);
  igual("el pago de una planilla no se ofrece como anticipo", (await q("select * from liq_pagos_del_contratista($1)", [k.id])).some(x => Number(x.monto) === 259.60), false);
  // Uno escrito a mano, a otro nombre, después de enviada la 1: va a la que sigue.
  const [mano] = await q("select * from liq_anticipo_a_mano($1)", [k.id]);
  igual("a mano: nace vacío", [mano.origen, Number(mano.monto)], ["manual", 0]);
  const [mano2] = await q("select * from liq_anticipo_guardar($1, $2)", [mano.id, JSON.stringify({ monto: "121.20", fecha: "2026-11-10", a_nombre_de: "Otra Persona de Prueba", nota: "Efectivo en obra" })]);
  igual("a mano: guarda lo escrito", [Number(mano2.monto), mano2.a_nombre_de, mano2.nota], [121.20, "Otra Persona de Prueba", "Efectivo en obra"]);
  await falla("a mano: no acepta un monto negativo", "select liq_anticipo_guardar($1, '{\"monto\": -1}')", [mano.id], "negativo");
  igual("entregado: lo traído más lo escrito a mano", Number((await lista()).anticipo_total), 421.20);
  igual("la 1, ya enviada, no cambia", Number((await q("select anticipo from liq_cuentas($1) where numero = 1", [k.id]))[0].anticipo), 97.35);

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

  // 248 · La planilla que empezó el proveedor por su enlace no tiene a nadie del equipo como quien la cargó.
  // Va en un tramo aparte que se deshace: lo que sigue no cambia.
  await c.query("savepoint sin_quien_la_cargo");
  await sinRol("update liq_planillas set creado_por = null where id = $1", [p2.id]);
  await q("select liq_enviar($1)", [p2.id]);
  const corregir = "Corregir la planilla de liquidación N° 2 · PINTURAS INVENTADAS";
  if (lead && w) {
    // La observa un residente y en el proyecto hay otro: le queda a ese otro.
    await c.query("savepoint hay_otro");
    await como("residente", v.id);
    const [o3] = await q("select * from liq_observar($1, 'Revisá las cantidades')", [p2.id]);
    const t5 = await tareas(o3.tareas);
    igual("sin quien la cargó: le queda al residente del proyecto", t5.some(t => Number(t.assignee_id) === Number(w.id)), true);
    igual("sin quien la cargó: a quien la observó no le llega", t5.some(t => Number(t.assignee_id) === Number(v.id)), false);
    igual("sin quien la cargó: el título y el proyecto", [...new Set(t5.map(t => `${t.title} · ${Number(t.lead_id)}`))], [`${corregir} · ${Number(lead.id)}`]);
    igual("sin quien la cargó: la nota dice qué corregir", t5.every(t => t.notes.endsWith("«Revisá las cantidades»")), true);
    await c.query("rollback to savepoint hay_otro");
    // La observa el único residente del proyecto: le queda al Director.
    await sinRol("delete from lead_accesos a using usuarios x where x.id = a.usuario_id and a.lead_id = $1 and x.rol = 'residente' and x.id <> $2", [lead.id, w.id]);
    await sinRol("delete from usuario_permisos where usuario_id = $1 and permiso like 'liquidaciones.%'", [w.id]);
    await sinRol("insert into usuario_permisos (usuario_id, permiso, activo) values ($1, 'liquidaciones.ver', true)", [w.id]);
    const directores = (await sinRol("select id from usuarios where rol = 'owner' and coalesce(activo, true) order by id")).map(x => Number(x.id));
    await como("residente", w.id);
    const [o4] = await q("select * from liq_observar($1, 'Revisá las cantidades')", [p2.id]);
    const t6 = await tareas(o4.tareas);
    igual("sin quien la cargó y sin otro residente: hay a quién dejársela", directores.length > 0, true);
    igual("sin quien la cargó y sin otro residente: le queda al Director", t6.map(t => Number(t.assignee_id)).sort((a, b) => a - b), directores);
    igual("sin quien la cargó y sin otro residente: el título", [...new Set(t6.map(t => t.title))], [corregir]);
  } else {
    await como("residente", v.id);
    const [o3] = await q("select * from liq_observar($1, 'Revisá las cantidades')", [p2.id]);
    const t5 = await tareas(o3.tareas);
    igual("sin quien la cargó: la tarea tiene dueño", t5.every(t => t.assignee_id != null && t.title === corregir), true);
  }
  await c.query("rollback to savepoint sin_quien_la_cargo");
  await como("residente", u.id);
  await c.query("set local role authenticated");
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
  // Los anexos (242): un papel que ya está en el control, con su nota, y uno para el descuento.
  const [anexo] = await q("insert into liq_archivos (planilla_id, factura_id, storage_path, nombre) values ($1, $2, 'lo-que-mande-la-pantalla', '') returning *", [p3.id, fa1.id]);
  igual("anexo del control: la ruta y la TR las pone la base", [anexo.storage_path, anexo.nombre, anexo.tr == null ? null : Number(anexo.tr)], ["obra-facturas/inventado/anticipo.pdf", "anticipo.pdf", fa1.tr == null ? null : Number(fa1.tr)]);
  await falla("anexo del control: sin papel allá", "insert into liq_archivos (planilla_id, factura_id, storage_path, nombre) values ($1, $2, 'x', 'x')", [p3.id, fa2.id], "no tiene su papel");
  const [otraObra] = await sinRol("select f.id from obra_facturas f where f.obra_id <> $1 order by f.id limit 1", [o.id]);
  if (otraObra) await falla("anexo del control: de otra obra", "insert into liq_archivos (planilla_id, factura_id, storage_path, nombre) values ($1, $2, 'x', 'x')", [p3.id, otraObra.id], "no es del control de esta obra");
  await q("update liq_archivos set nota = 'El anticipo que se descuenta' where id = $1", [anexo.id]);
  await falla("el archivo de un anexo no se cambia", "update liq_archivos set storage_path = 'otro.pdf' where id = $1", [anexo.id], "no se cambia");
  const [desc] = await q("select id from liq_planilla_lineas where planilla_id = $1 and tipo = 'descuento'", [p3.id]);
  await q("insert into liq_archivos (planilla_id, linea_id, storage_path, nombre, nota) values ($1, $2, 'x/vidrios.jpg', 'vidrios.jpg', 'Las manchas en los vidrios')", [p3.id, desc.id]);
  const d3 = (await q("select liq_planilla($1) d", [p3.id]))[0].d;
  igual("anexos: todos los archivos, con su renglón", d3.archivos.map(a => [a.nombre, a.linea_tipo || "planilla"]), [["medicion.pdf", "rubro"], ["medidas.pdf", "adicional"], ["anticipo.pdf", "planilla"], ["vidrios.jpg", "descuento"]]);
  igual("anexos: el del control dice su nota y su TR", d3.anexos.map(a => [a.nota, a.factura_id == null ? null : Number(a.factura_id)]), [["El anticipo que se descuenta", Number(fa1.id)]]);
  igual("anexos: el respaldo del descuento", d3.otras.find(l => l.tipo === "descuento").respaldos.map(a => a.nota), ["Las manchas en los vidrios"]);
  igual("la planilla dice qué anticipos descuenta", d3.anticipos.map(a => [a.de_donde, Number(a.monto), a.planilla]), [["Control", 200, 1], ["Control", 100, 1], ["A mano", 121.20, 2]]);
  igual("la planilla dice lo entregado y lo descontado antes", [Number(d3.anticipo_total), Number(d3.anticipos_antes)], [421.20, 289.35]);
  await q("select liq_enviar($1)", [p3.id]);
  await falla("la nota de un anexo no se cambia en una enviada", "update liq_archivos set nota = 'otra' where id = $1", [anexo.id], "ya se envió");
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
  igual("lo que ya restaron las planillas", n(kk.anticipos_descontado), 421.20);
  igual("el contrato sigue al día para el enlace del Externo", n((await q("select anticipo_pagado from liq_contratos where id = $1", [k.id]))[0].anticipo_pagado), 421.20);

  const res = (await q("select * from liq_resumen(array[$1::bigint]) order by numero", [o.id])).filter(x => Number(x.contrato_id) === Number(k.id));
  igual("resumen: 3 planillas", res.length, 3);
  igual("resumen: este contrato tiene anticipos", res[0].sin_anticipo, false);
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
  igual("código 2", k2.codigo, codigo(2));
  const v1 = (await q("insert into liq_contrato_rubros (contrato_id, descripcion, unidad, cantidad, precio_unitario, obra_rubro_id) values ($1,'Ventana','u',10,420,$2) returning id", [k2.id, rs[0].id]))[0].id;
  const [w1] = await q("select * from liq_planilla_nueva($1, '2026-11-01', '2026-11-30')", [k2.id]);
  await linea(w1.id, v1, 10);
  const [cw] = await q("select * from liq_cuentas($1)", [k2.id]);
  igual("sin anticipo: total a pagar", n(cw.total_a_pagar), 4830);
  igual("sin anticipo: anticipo", n(cw.anticipo), 0);
  igual("resumen: el contrato 2 no tiene anticipos", (await q("select * from liq_resumen(array[$1::bigint])", [o.id])).find(x => Number(x.contrato_id) === Number(k2.id)).sin_anticipo, true);
  await falla("un pago no entra en dos contratos", "select liq_anticipo_tomar($1, $2)", [k2.id, [`pago:${pg1}`]], `ya está en el contrato ${codigo(1)}`);
  igual("pero sí el que el otro contrato quitó", (await q("select liq_anticipo_tomar($1, $2) n", [k2.id, [`pago:${pg3}`]]))[0].n, 1);
  await falla("y entonces el primero ya no lo vuelve a poner", "select liq_anticipo_quitar($1, false)", [(await anticipoDe(`pago:${pg3}`)).id], `ya está en el contrato ${codigo(2)}`);
  await q("select liq_anticipo_quitar(a.id) from liq_anticipos a where a.contrato_id = $1", [k2.id]);
  // «No es de este contrato»: se anota sin tomarlo, y no se vuelve a ofrecer.
  igual("decir que un pago no es de este contrato", (await q("select liq_anticipo_tomar($1, $2, true) n", [k2.id, [`pago:${pg4}`]]))[0].n, 1);
  igual("no cuenta y queda marcado", (await q("select * from liq_pagos_del_contratista($1, 'zutano de prueba')", [k2.id])).map(x => [x.tomado, x.descartado]), [[false, true]]);
  igual("y no suma en el contrato", Number((await q("select liq_contrato($1) d", [k2.id]))[0].d.anticipo_total), 0);

  // Un contrato que descuenta TODO lo entregado en la planilla que sigue (anticipo_pct vacío).
  const [k3] = await q("select * from liq_contrato_nuevo($1, null, 'CARPINTERÍA INVENTADA', null, 'Puertas', null)", [o.id]);
  const m1 = (await q("insert into liq_contrato_rubros (contrato_id, descripcion, unidad, cantidad, precio_unitario, obra_rubro_id) values ($1,'Puerta','u',10,420,$2) returning id", [k3.id, rs[0].id]))[0].id;
  const [x1] = await q("select * from liq_planilla_nueva($1, '2026-11-01', '2026-11-30')", [k3.id]);
  await linea(x1.id, m1, 5); // 2.100 + IVA 315 = 2.415
  const aMano = async monto => { const [a] = await q("select * from liq_anticipo_a_mano($1)", [k3.id]); return (await q("select * from liq_anticipo_guardar($1, $2)", [a.id, JSON.stringify({ monto, fecha: "2026-10-20" })]))[0]; };
  const uno = await aMano(1000);
  const cuentas3 = async () => (await q("select * from liq_cuentas($1) order by numero", [k3.id])).map(x => [n(x.anticipo), n(x.total_a_pagar)]);
  igual("todo en la que sigue: resta lo entregado", await cuentas3(), [[1000, 1415]]);
  await aMano(2000);
  igual("todo en la que sigue: no baja de cero, lo que sobra pasa", await cuentas3(), [[2415, 0]]);
  await q("select liq_anticipo_quitar($1)", [uno.id]);
  igual("uno escrito a mano también se quita", await cuentas3(), [[2000, 415]]);
  await q("select liq_anticipo_quitar($1, false)", [uno.id]);
  await q("select liq_enviar($1)", [x1.id]);
  await q("select liq_aprobar($1)", [x1.id]);
  const [lx] = await q("select * from liq_aprobar($1)", [x1.id]);
  igual("cubierta por los anticipos: la tarea es cerrarla", (await tareas(lx.tareas)).find(t => Number(t.assignee_id) === Number(v.id))?.title, "Cerrar la planilla de liquidación N° 1 · CARPINTERÍA INVENTADA · no queda nada por pagar");
  const [px] = await q("select * from liq_pagar($1, 0, '2026-12-01')", [x1.id]);
  igual("cubierta por los anticipos: se cierra sin pago", [px.estado, n(px.pagado)], ["pagada", 0]);
  igual("y queda dicho en el historial", (await q("select detalle from liq_historial where planilla_id = $1 and que = 'pagada'", [x1.id]))[0].detalle, "la cerró sin pago: no quedaba nada por pagar");
  const [x2] = await q("select * from liq_planilla_nueva($1, '2026-12-01', '2026-12-15')", [k3.id]);
  await linea(x2.id, m1, 5);
  igual("lo que sobró pasa a la siguiente", await cuentas3(), [[2415, 0], [585, 1830]]);
  // Un pago del control tomado en este contrato: si cambia allá, se pone al día; si se borra, se avisa.
  igual("tomar un pago a otro nombre", (await q("select liq_anticipo_tomar($1, $2) n", [k3.id, [`pago:${pg4}`]]))[0].n, 1);
  igual("la enviada no cambia; la que sigue lo resta", await cuentas3(), [[2415, 0], [665, 1750]]);
  await sinRol("update obra_pagos set monto = 90 where id = $1", [pg4]);
  const [tomado] = await q("select * from liq_anticipos where contrato_id = $1 and pago_id = $2", [k3.id, pg4]);
  igual("aviso: allá cambió", (await q("select liq_anticipo_aviso(a) v from liq_anticipos a where a.id = $1", [tomado.id]))[0].v, "Allá ahora dice $90,00.");
  igual("ponerlo al día", n((await q("select * from liq_anticipo_al_dia($1)", [tomado.id]))[0].monto), 90);
  await sinRol("delete from obra_pagos where id = $1", [pg4]);
  igual("aviso: ya no está", (await q("select liq_anticipo_aviso(a) v from liq_anticipos a where a.id = $1", [tomado.id]))[0].v, "Este pago ya no está en el control.");
  await falla("y no se pone al día lo que no está", "select liq_anticipo_al_dia($1)", [tomado.id], "ya no está");
  // Borrar el borrador suelta sus anticipos: no se pierden.
  await q("delete from liq_planillas where id = $1", [x2.id]);
  igual("borrar el borrador no borra los anticipos", (await q("select count(*)::int n from liq_anticipos where contrato_id = $1 and descartado_at is null", [k3.id]))[0].n, 3);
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
