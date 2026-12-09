-- 213 · La liquidación de un proveedor, renglón por renglón, contra el
--       presupuesto con órdenes.
--
-- Hernán, 8/12/2026: «Quiero agregar acá una opción que es subir una
-- liquidación de un proveedor y que se actualicen las cantidades de los rubros
-- exactamente iguales. Las que tengan diferencias en precio o descripción se
-- aumentan como nuevos rubros para que sean considerados. Los valores nuevos
-- pueden ser variados en porcentaje para tener un beneficio.» Y, de lo que no
-- es igual: «ingresa como nuevo rubro, pero con otro color, de tal manera de
-- poder tomar la alerta y decidir si se cambia o se anula, dependiendo de la
-- decisión de negociación con el cliente. También para verificar errores.»
--
-- HASTA ACÁ el presupuesto con órdenes se ajustaba de dos maneras: con las
-- órdenes de cambio aprobadas y a mano (lo ejecutado de cada rubro, migración
-- 179, y la proyección, migración 169). Las dos siguen igual. Esta es la
-- tercera: el papel del proveedor.
--
--   obra_liquidaciones_proveedor   el papel: de quién es, el archivo y con qué
--                                  porcentaje de beneficio se cobra lo nuevo.
--   obra_liquidacion_lineas        cada renglón del papel y qué se hizo con él:
--       clase   'igual'        mismo rubro y mismo precio: su cantidad pasa a
--                              lo ejecutado del rubro.
--               'otro_precio'  el rubro está, pero el proveedor lo liquida a
--                              otro precio: entra como rubro nuevo.
--               'nuevo'        no está en el contrato: entra como rubro nuevo.
--       estado  'aplicada'     la cantidad ya está en lo ejecutado.
--               'por_decidir'  rubro nuevo en alerta: todavía no se cobra.
--               'se_cobra'     se decidió cobrarlo, al costo más su porcentaje.
--               'anulada'      no se cobra como rubro nuevo.
--
-- `origen` dice por dónde entró el papel: hoy 'archivo', subido desde la
-- oficina. Cuando el proveedor cargue su planilla por su propio enlace y el
-- residente la apruebe, entra por la misma tabla como 'portal'.
--
-- No cambia ningún dato existente. Se puede correr más de una vez.

create table if not exists public.obra_liquidaciones_proveedor (
  id              bigserial primary key,
  obra_id         bigint not null references public.obras(id) on delete cascade,
  proveedor       text,
  titulo          text,
  origen          text   not null default 'archivo',
  archivo_path    text,
  archivo_nombre  text,
  -- La fecha que trae el papel, si la trae.
  fecha           date,
  -- El porcentaje de beneficio de los rubros nuevos que no tienen uno propio.
  pct             numeric(7,3) not null default 0,
  -- El pie del papel, tal como está escrito: contra eso se comprueba la lectura.
  totales         jsonb,
  -- Una liquidación subida por error no se borra: se anula, y sus renglones
  -- dejan de contar.
  anulada         boolean not null default false,
  anulada_por     bigint,
  anulada_nombre  text,
  anulada_at      timestamptz,
  subido_por      bigint,
  subido_nombre   text,
  created_at      timestamptz not null default now(),
  constraint obra_liquidaciones_proveedor_origen check (origen in ('archivo', 'portal')),
  constraint obra_liquidaciones_proveedor_pct    check (pct >= 0)
);

create index if not exists obra_liquidaciones_proveedor_de_la_obra
  on public.obra_liquidaciones_proveedor (obra_id);

create table if not exists public.obra_liquidacion_lineas (
  id               bigserial primary key,
  liquidacion_id   bigint not null references public.obra_liquidaciones_proveedor(id) on delete cascade,
  obra_id          bigint not null references public.obras(id) on delete cascade,
  orden            int    not null default 0,
  descripcion      text   not null default '',
  unidad           text,
  cantidad         numeric(14,4) not null default 0,
  -- Lo que cobra el proveedor por unidad, sin IVA.
  costo_unitario   numeric(14,4) not null default 0,
  -- El renglón del presupuesto con órdenes contra el que va, escrito como en
  -- obra_ejecutado: el id del rubro del contrato, o «o{orden}-{partida}» si lo
  -- agregó una orden de cambio aprobada. Sin él, es trabajo nuevo.
  clave            text,
  -- El rubro del control de ese renglón, cuando se lo conoce.
  obra_rubro_id    bigint references public.obra_rubros(id) on delete set null,
  clase            text   not null,
  estado           text   not null default 'por_decidir',
  -- El porcentaje propio de este renglón; vacío, vale el de la liquidación.
  pct              numeric(7,3),
  -- Lo ejecutado que tenía el rubro antes de esta liquidación (vacío: no se
  -- había medido), y si la cantidad del papel se suma a eso o lo reemplaza.
  ejecutado_antes  numeric(14,4),
  se_suma          boolean not null default false,
  decidido_por     bigint,
  decidido_nombre  text,
  decidido_at      timestamptz,
  nota             text,
  constraint obra_liquidacion_lineas_clase    check (clase in ('igual', 'otro_precio', 'nuevo')),
  constraint obra_liquidacion_lineas_estado   check (estado in ('aplicada', 'por_decidir', 'se_cobra', 'anulada')),
  constraint obra_liquidacion_lineas_cantidad check (cantidad >= 0),
  constraint obra_liquidacion_lineas_costo    check (costo_unitario >= 0),
  constraint obra_liquidacion_lineas_pct      check (pct is null or pct >= 0)
);

create index if not exists obra_liquidacion_lineas_de_la_liquidacion
  on public.obra_liquidacion_lineas (liquidacion_id);
create index if not exists obra_liquidacion_lineas_de_la_obra
  on public.obra_liquidacion_lineas (obra_id);

alter table public.obra_liquidaciones_proveedor enable row level security;
alter table public.obra_liquidacion_lineas enable row level security;
do $$ begin
  create policy "equipo foreman" on public.obra_liquidaciones_proveedor for all to authenticated using (true) with check (true);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy "equipo foreman" on public.obra_liquidacion_lineas for all to authenticated using (true) with check (true);
exception when duplicate_object then null; end $$;

comment on table public.obra_liquidaciones_proveedor is
  'La liquidación que entrega un proveedor de la obra: el papel, de quién es y el porcentaje de beneficio de lo nuevo. Sus renglones están en obra_liquidacion_lineas.';
comment on table public.obra_liquidacion_lineas is
  'Cada renglón de la liquidación de un proveedor: si es igual a un rubro del contrato (su cantidad pasa a lo ejecutado) o si entra como rubro nuevo, por decidir, que se cobra al costo más su porcentaje.';
