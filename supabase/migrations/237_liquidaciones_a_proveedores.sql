-- 237 · Liquidaciones a proveedores, fase 1a: el contrato y la planilla de
--       liquidación.
--
-- Hernán, 20/12/2026, aprobó el plan («Si») y sus decisiones: el contrato es
-- «un contrato aparte», el anticipo se amortiza con el «mismo % cada vez» y el
-- acceso del proveedor (fase 2) será por «enlace con vencimiento». El 21/12
-- mandó su formato y aprobó los dibujos hechos con él:
--   «Se llama planilla de liquidación. Las otras son planillas de control».
--   Los adicionales van «al final con IVA».
--   «Garantía es opcional así mismo no siempre se da anticipo».
--
-- LO QUE HAY ACÁ
--   liq_contratos         el contrato con un proveedor: anticipo %, garantía %
--                         e IVA %. Sin anticipo o sin garantía, queda vacío.
--   liq_contrato_rubros   sus rubros (y sus títulos, como «PLANTA BAJA»), cada
--                         uno contra un rubro del presupuesto de la obra.
--   liq_planillas         la planilla de liquidación N° x de un contrato y su
--                         recorrido: borrador → enviada → residente → oficina
--                         → (fiscalizador, fase 5) → lista para pago → pagada.
--   liq_planilla_lineas   lo que trae la planilla: la cantidad del período de
--                         cada rubro del contrato, los trabajos adicionales y
--                         los descuentos del período.
--   liq_archivos          el papel del proveedor y el respaldo de cada línea.
--   liq_historial         quién hizo qué y cuándo.
--
-- LAS CUENTAS LAS HACE LA BASE (liq_cuentas, liq_planilla, liq_contrato,
-- liq_resumen), como en su formato:
--   planilla sin IVA + IVA = valor
--   − fondo de garantía (el % de la planilla sin IVA)
--   − anticipo (el mismo % de la planilla sin IVA, hasta que no quede; la
--     planilla final descuenta todo lo que quede)
--   = total de la planilla
--   + trabajos adicionales con su IVA (sin garantía ni anticipo)
--   − descuentos del período
--   + devolución del fondo de garantía (solo en la planilla final)
--   + saldo de la planilla anterior (lo que no se pagó de ella)
--   = total a pagar
--
-- QUÉ ES SAGRADO: una planilla enviada no se cambia a mano. Se cambia
-- observándola, que la devuelve un paso. Y lo que ya entró en una planilla
-- enviada del contrato —el precio de un rubro, el anticipo, la garantía, el
-- IVA— tampoco, porque cambiaría lo que ya se aprobó o se pagó.
--
-- LO VE SOLO QUIEN TIENE «liquidaciones.ver» (el Director siempre). Nace
-- apagado para todos los cargos. Lo comprueba la base, no solo la pantalla.
--
-- No cambia ningún dato existente. Se puede correr más de una vez. Para
-- deshacerla: supabase/deshacer/237_liquidaciones_a_proveedores.sql.

-- ── 1. Quién entra y quién firma ────────────────────────────────────────────

-- El permiso de la persona manda sobre el de su cargo; sin ninguno, no entra.
create or replace function public.liquidaciones_puede(p_permiso text default 'liquidaciones.ver') returns boolean
  language sql stable as $$
  with yo as (
    select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb -> 'app_metadata' ->> 'rol', '') as cargo
  )
  select yo.cargo = 'owner'
      or coalesce(
           (select p.activo from public.usuario_permisos p where p.usuario_id = public.usuario_foreman() and p.permiso = p_permiso),
           (select p.activo from public.permisos_rol p where p.rol = yo.cargo and p.permiso = p_permiso),
           false)
  from yo;
$$;
revoke all on function public.liquidaciones_puede(text) from public, anon;
grant execute on function public.liquidaciones_puede(text) to authenticated, service_role;

-- El visto del residente lo da el residente; si no, el Director.
create or replace function public.liq_es_residente() returns boolean
  language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb -> 'app_metadata' ->> 'rol', '') in ('residente', 'owner');
$$;

-- Quién firma: la persona de la sesión, con su nombre de la lista del equipo.
create or replace function public.liq_firma(out id bigint, out nombre text)
  language sql stable security definer set search_path = public as $$
  select u.id, u.nombre from (select 1) uno left join public.usuarios u on u.id = public.usuario_foreman();
$$;

-- ── 2. Las tablas ───────────────────────────────────────────────────────────

create table if not exists public.liq_contratos (
  id                bigserial primary key,
  obra_id           bigint not null references public.obras(id) on delete cascade,
  proveedor_id      bigint references public.proveedores(id) on delete set null,
  proveedor_nombre  text   not null,
  proveedor_ruc     text,
  codigo            text   not null,
  objeto            text   not null default '',
  fecha             date,
  -- Vacío: sin anticipo. Vacío: sin fondo de garantía.
  anticipo_pct      numeric(7,3),
  garantia_pct      numeric(7,3),
  iva_pct           numeric(7,3) not null default 15,
  estado            text   not null default 'vigente',
  oferta_path       text,
  oferta_nombre     text,
  -- El pago del anticipo: cuánto, cuándo y con qué factura (TR) del control.
  anticipo_pagado      numeric(14,2),
  anticipo_fecha       date,
  anticipo_referencia  text,
  anticipo_factura_id  bigint references public.obra_facturas(id) on delete set null,
  anticipo_tr          bigint,
  creado_por        bigint,
  creado_nombre     text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint liq_contratos_codigo   unique (obra_id, codigo),
  constraint liq_contratos_estado   check (estado in ('vigente', 'terminado', 'anulado')),
  constraint liq_contratos_proveedor check (btrim(proveedor_nombre) <> ''),
  constraint liq_contratos_anticipo check (anticipo_pct is null or (anticipo_pct > 0 and anticipo_pct <= 100)),
  constraint liq_contratos_garantia check (garantia_pct is null or (garantia_pct > 0 and garantia_pct <= 100)),
  constraint liq_contratos_iva      check (iva_pct >= 0 and iva_pct <= 100)
);
create index if not exists liq_contratos_obra on public.liq_contratos (obra_id);

create table if not exists public.liq_contrato_rubros (
  id               bigserial primary key,
  contrato_id      bigint not null references public.liq_contratos(id) on delete cascade,
  orden            int    not null default 0,
  -- Un título agrupa los rubros que siguen («PLANTA BAJA»): no lleva números.
  es_titulo        boolean not null default false,
  descripcion      text   not null default '',
  unidad           text,
  cantidad         numeric(14,4) not null default 0,
  precio_unitario  numeric(14,4) not null default 0,
  obra_rubro_id    bigint references public.obra_rubros(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint liq_contrato_rubros_cantidad check (cantidad >= 0),
  constraint liq_contrato_rubros_precio   check (precio_unitario >= 0)
);
create index if not exists liq_contrato_rubros_contrato on public.liq_contrato_rubros (contrato_id);

create table if not exists public.liq_planillas (
  id                 bigserial primary key,
  contrato_id        bigint not null references public.liq_contratos(id) on delete cascade,
  numero             int    not null,
  desde              date,
  hasta              date,
  es_final           boolean not null default false,
  -- En la final: si devuelve el fondo de garantía acumulado.
  devuelve_garantia  boolean not null default true,
  actividades        text,
  observaciones      text,
  estado             text   not null default 'borrador',
  -- La última observación, a la vista hasta que la planilla vuelva a avanzar.
  observada_texto    text,
  observada_nombre   text,
  observada_at       timestamptz,
  -- Lo que se le pagó. Si es menos que el total a pagar, la diferencia pasa a
  -- la planilla siguiente como «saldo de planillas anteriores».
  pagado             numeric(14,2),
  -- Cómo se pagó: la fecha, la referencia de la transferencia y la factura
  -- del proveedor en el control (su TR se copia para mostrarla sin leer el control).
  pago_fecha         date,
  pago_referencia    text,
  pago_factura_id    bigint references public.obra_facturas(id) on delete set null,
  pago_tr            bigint,
  pagado_por         bigint,
  pagado_nombre      text,
  pagado_at          timestamptz,
  residente_id       bigint,
  residente_nombre   text,
  residente_at       timestamptz,
  oficina_id         bigint,
  oficina_nombre     text,
  oficina_at         timestamptz,
  creado_por         bigint,
  creado_nombre      text,
  -- Las tareas que dejó el último paso (una por persona). El paso siguiente las cierra.
  tareas             bigint[] not null default '{}',
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint liq_planillas_numero unique (contrato_id, numero),
  constraint liq_planillas_estado check (estado in ('borrador', 'enviada', 'aprobada_residente', 'revisada_oficina',
    'aprobada_fiscalizador', 'lista_para_pago', 'pagada', 'anulada')),
  constraint liq_planillas_periodo check (desde is null or hasta is null or desde <= hasta),
  constraint liq_planillas_pagado check (pagado is null or pagado >= 0)
);
create index if not exists liq_planillas_contrato on public.liq_planillas (contrato_id);

create table if not exists public.liq_planilla_lineas (
  id                      bigserial primary key,
  planilla_id             bigint not null references public.liq_planillas(id) on delete cascade,
  tipo                    text   not null,
  -- tipo 'rubro': la cantidad del período de ese rubro del contrato.
  contrato_rubro_id       bigint references public.liq_contrato_rubros(id) on delete restrict,
  orden                   int    not null default 0,
  -- tipo 'adicional' y 'descuento': lo que se escribe.
  descripcion             text,
  unidad                  text,
  cantidad                numeric(14,4) not null default 0,
  precio_unitario         numeric(14,4) not null default 0,
  -- tipo 'descuento': su valor.
  valor                   numeric(14,2),
  obra_rubro_id           bigint references public.obra_rubros(id) on delete set null,
  -- El precio de un adicional lo aprueba el residente o la oficina.
  precio_aprobado_por     bigint,
  precio_aprobado_nombre  text,
  precio_aprobado_at      timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  constraint liq_planilla_lineas_tipo check (tipo in ('rubro', 'adicional', 'descuento')),
  constraint liq_planilla_lineas_del_rubro check ((tipo = 'rubro') = (contrato_rubro_id is not null)),
  constraint liq_planilla_lineas_cantidad check (cantidad >= 0),
  constraint liq_planilla_lineas_precio check (precio_unitario >= 0),
  constraint liq_planilla_lineas_valor check (valor is null or valor >= 0)
);
create index if not exists liq_planilla_lineas_planilla on public.liq_planilla_lineas (planilla_id);
-- Un renglón por rubro del contrato en cada planilla. Los adicionales y los
-- descuentos no tienen rubro del contrato: son los que quieran.
do $$ begin
  alter table public.liq_planilla_lineas add constraint liq_planilla_lineas_un_rubro unique (planilla_id, contrato_rubro_id);
exception when duplicate_object or duplicate_table then null; end $$;

create table if not exists public.liq_archivos (
  id             bigserial primary key,
  contrato_id    bigint references public.liq_contratos(id) on delete cascade,
  planilla_id    bigint references public.liq_planillas(id) on delete cascade,
  -- El respaldo de una línea; vacío, es un anexo de la planilla entera.
  linea_id       bigint references public.liq_planilla_lineas(id) on delete cascade,
  storage_path   text not null,
  nombre         text not null,
  subido_por     bigint,
  subido_nombre  text,
  created_at     timestamptz not null default now(),
  constraint liq_archivos_de_algo check (contrato_id is not null or planilla_id is not null)
);
create index if not exists liq_archivos_planilla on public.liq_archivos (planilla_id);
create index if not exists liq_archivos_linea on public.liq_archivos (linea_id);

create table if not exists public.liq_historial (
  id            bigserial primary key,
  contrato_id   bigint references public.liq_contratos(id) on delete cascade,
  planilla_id   bigint references public.liq_planillas(id) on delete cascade,
  que           text not null,
  detalle       text,
  autor_id      bigint,
  autor_nombre  text,
  created_at    timestamptz not null default now()
);
create index if not exists liq_historial_planilla on public.liq_historial (planilla_id);
create index if not exists liq_historial_contrato on public.liq_historial (contrato_id);

do $$
declare t text;
begin
  foreach t in array array['liq_contratos','liq_contrato_rubros','liq_planillas','liq_planilla_lineas'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_tocar', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.compras_tocar()', t || '_tocar', t);
  end loop;
  foreach t in array array['liq_contratos','liq_contrato_rubros','liq_planillas','liq_planilla_lineas','liq_archivos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "liquidaciones" on public.%I', t);
    execute format('create policy "liquidaciones" on public.%I for all to authenticated using ((select public.liquidaciones_puede())) with check ((select public.liquidaciones_puede()))', t);
  end loop;
  -- El historial se lee; lo escriben solo las funciones.
  alter table public.liq_historial enable row level security;
  drop policy if exists "liquidaciones" on public.liq_historial;
  create policy "liquidaciones" on public.liq_historial for select to authenticated using ((select public.liquidaciones_puede()));
end $$;

-- ── 3. Lo que no se puede tocar a mano ──────────────────────────────────────
-- Las funciones de abajo avisan que son ellas con `liq.funcion`; el resto,
-- desde la app, pasa por estas reglas.

create or replace function public.liq_desde_funcion() returns boolean
  language sql stable as $$ select coalesce(current_setting('liq.funcion', true), '') = 'si' $$;

create or replace function public.liq_anota(p_contrato bigint, p_planilla bigint, p_que text, p_detalle text)
  returns void language sql security definer set search_path = public as $$
  insert into public.liq_historial (contrato_id, planilla_id, que, detalle, autor_id, autor_nombre)
  select p_contrato, p_planilla, p_que, p_detalle, f.id, f.nombre from public.liq_firma() f;
$$;

-- La plata escrita como en Ecuador, para el historial y las tareas: 1.234,56.
create or replace function public.liq_plata(v numeric) returns text
  language sql immutable as $$
  select translate(to_char(round(coalesce(v, 0), 2), 'FM999,999,999,990.00'), ',.', '.,');
$$;

-- ¿Hay alguna planilla de este contrato que ya salió del borrador?
create or replace function public.liq_contrato_en_uso(p_contrato bigint) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.liq_planillas p where p.contrato_id = p_contrato and p.estado not in ('borrador', 'anulada'));
$$;

create or replace function public.liq_planillas_reglas() returns trigger
  language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if not public.liq_desde_funcion() then raise exception 'Las planillas se crean con «Nueva planilla de liquidación».'; end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if old.estado <> 'borrador' then raise exception 'Una planilla enviada no se borra.'; end if;
    if exists (select 1 from public.liq_planillas p where p.contrato_id = old.contrato_id and p.numero > old.numero) then
      raise exception 'Solo se borra la última planilla del contrato.';
    end if;
    -- «Corregir la planilla…» ya no tiene qué corregir.
    update public.tasks t set status = 'listo' where t.id = any(old.tareas) and t.status <> 'listo';
    return old;
  end if;
  if public.liq_desde_funcion() then return new; end if;
  if new.estado is distinct from old.estado or new.pagado is distinct from old.pagado
     or new.residente_at is distinct from old.residente_at or new.oficina_at is distinct from old.oficina_at
     or new.observada_at is distinct from old.observada_at
     or new.pago_fecha is distinct from old.pago_fecha or new.pago_referencia is distinct from old.pago_referencia
     or new.pago_factura_id is distinct from old.pago_factura_id or new.pago_tr is distinct from old.pago_tr
     or new.pagado_at is distinct from old.pagado_at or new.tareas is distinct from old.tareas then
    raise exception 'El recorrido de la planilla se cambia con sus botones.';
  end if;
  if new.contrato_id <> old.contrato_id or new.numero <> old.numero then
    raise exception 'Una planilla no cambia de contrato ni de número.';
  end if;
  if old.estado <> 'borrador' then
    raise exception 'La planilla ya se envió: para cambiarla hay que observarla.';
  end if;
  if new.es_final and not old.es_final and exists (
      select 1 from public.liq_planillas p where p.contrato_id = new.contrato_id and p.numero > new.numero) then
    raise exception 'La final tiene que ser la última planilla del contrato.';
  end if;
  return new;
end $$;
drop trigger if exists liq_planillas_reglas on public.liq_planillas;
create trigger liq_planillas_reglas before insert or update or delete on public.liq_planillas
  for each row execute function public.liq_planillas_reglas();

-- Las líneas y los archivos de una planilla se tocan solo en borrador.
create or replace function public.liq_lineas_reglas() returns trigger
  language plpgsql as $$
declare
  v_estado text;
  v_planilla bigint := coalesce(new.planilla_id, old.planilla_id);
begin
  if v_planilla is null or public.liq_desde_funcion() then return coalesce(new, old); end if;
  select p.estado into v_estado from public.liq_planillas p where p.id = v_planilla;
  -- Sin planilla es que se está borrando entera (un borrador): sus líneas y
  -- archivos se van con ella.
  if v_estado is not null and v_estado <> 'borrador' then
    raise exception 'La planilla ya se envió: para cambiarla hay que observarla.';
  end if;
  if tg_table_name = 'liq_planilla_lineas' and tg_op = 'UPDATE' then
    if new.precio_aprobado_at is distinct from old.precio_aprobado_at or new.precio_aprobado_por is distinct from old.precio_aprobado_por then
      raise exception 'El precio de un adicional se aprueba con su botón.';
    end if;
    -- Si cambia el precio de un adicional ya aprobado, hay que volver a aprobarlo.
    if new.precio_unitario is distinct from old.precio_unitario then
      new.precio_aprobado_por := null; new.precio_aprobado_nombre := null; new.precio_aprobado_at := null;
    end if;
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists liq_lineas_reglas on public.liq_planilla_lineas;
create trigger liq_lineas_reglas before insert or update or delete on public.liq_planilla_lineas
  for each row execute function public.liq_lineas_reglas();
drop trigger if exists liq_archivos_reglas on public.liq_archivos;
create trigger liq_archivos_reglas before insert or update or delete on public.liq_archivos
  for each row execute function public.liq_lineas_reglas();

-- Lo que ya entró en una planilla enviada no cambia.
create or replace function public.liq_contrato_rubros_reglas() returns trigger
  language plpgsql as $$
begin
  if public.liq_desde_funcion() then return coalesce(new, old); end if;
  if tg_op = 'INSERT' then return new; end if;
  if exists (select 1 from public.liq_planilla_lineas l join public.liq_planillas p on p.id = l.planilla_id
              where l.contrato_rubro_id = old.id and p.estado not in ('borrador', 'anulada')) then
    if tg_op = 'DELETE' then raise exception 'Ese rubro ya está en una planilla enviada: no se borra.'; end if;
    if new.precio_unitario <> old.precio_unitario then
      raise exception 'Ese rubro ya está en una planilla enviada: su precio no cambia.';
    end if;
    if new.es_titulo <> old.es_titulo then raise exception 'Ese rubro ya está en una planilla enviada.'; end if;
  end if;
  if tg_op = 'DELETE' then
    delete from public.liq_planilla_lineas l where l.contrato_rubro_id = old.id;
    return old;
  end if;
  return new;
end $$;
drop trigger if exists liq_contrato_rubros_reglas on public.liq_contrato_rubros;
create trigger liq_contrato_rubros_reglas before insert or update or delete on public.liq_contrato_rubros
  for each row execute function public.liq_contrato_rubros_reglas();

create or replace function public.liq_contratos_reglas() returns trigger
  language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if not public.liq_desde_funcion() then raise exception 'Los contratos se crean con «Nuevo contrato».'; end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if exists (select 1 from public.liq_planillas p where p.contrato_id = old.id) then
      raise exception 'El contrato ya tiene planillas: no se borra.';
    end if;
    return old;
  end if;
  if new.obra_id <> old.obra_id then raise exception 'Un contrato no cambia de obra.'; end if;
  if not public.liq_desde_funcion() and (new.anticipo_pagado is distinct from old.anticipo_pagado
       or new.anticipo_fecha is distinct from old.anticipo_fecha or new.anticipo_referencia is distinct from old.anticipo_referencia
       or new.anticipo_factura_id is distinct from old.anticipo_factura_id or new.anticipo_tr is distinct from old.anticipo_tr) then
    raise exception 'El pago del anticipo se registra con su botón.';
  end if;
  if public.liq_contrato_en_uso(old.id) and (new.anticipo_pct is distinct from old.anticipo_pct
       or new.garantia_pct is distinct from old.garantia_pct or new.iva_pct is distinct from old.iva_pct) then
    raise exception 'El contrato ya tiene planillas enviadas: el anticipo, la garantía y el IVA no cambian.';
  end if;
  return new;
end $$;
drop trigger if exists liq_contratos_reglas on public.liq_contratos;
create trigger liq_contratos_reglas before insert or update or delete on public.liq_contratos
  for each row execute function public.liq_contratos_reglas();

-- Lo que se agrega a una planilla queda en su historial.
create or replace function public.liq_anotar_cambios() returns trigger
  language plpgsql security definer set search_path = public as $$
declare v_contrato bigint;
begin
  select p.contrato_id into v_contrato from public.liq_planillas p where p.id = new.planilla_id;
  if tg_table_name = 'liq_archivos' then
    if new.planilla_id is not null then
      perform public.liq_anota(v_contrato, new.planilla_id, 'archivo',
        case when new.linea_id is null then format('subió «%s»', new.nombre) else format('subió el respaldo «%s»', new.nombre) end);
    end if;
  elsif new.tipo = 'adicional' then
    perform public.liq_anota(v_contrato, new.planilla_id, 'adicional', 'agregó un trabajo adicional');
  elsif new.tipo = 'descuento' then
    perform public.liq_anota(v_contrato, new.planilla_id, 'descuento', 'agregó un descuento del período');
  end if;
  return new;
end $$;
drop trigger if exists liq_lineas_anotar on public.liq_planilla_lineas;
create trigger liq_lineas_anotar after insert on public.liq_planilla_lineas
  for each row when (new.tipo <> 'rubro') execute function public.liq_anotar_cambios();
drop trigger if exists liq_archivos_anotar on public.liq_archivos;
create trigger liq_archivos_anotar after insert on public.liq_archivos
  for each row execute function public.liq_anotar_cambios();

-- ── 4. Las cuentas ──────────────────────────────────────────────────────────
-- Corren con los permisos de quien llama: la base entrega solo lo que esa
-- persona ve.

create or replace function public.liq_contrato_total(p_contrato bigint) returns numeric
  language sql stable as $$
  select coalesce(sum(round(r.cantidad * r.precio_unitario, 2)), 0)
    from public.liq_contrato_rubros r where r.contrato_id = p_contrato and not r.es_titulo;
$$;

-- Las planillas aprobadas: con el visto de la oficina.
create or replace function public.liq_aprobada(p_estado text) returns boolean
  language sql immutable as $$
  select p_estado in ('revisada_oficina', 'aprobada_fiscalizador', 'lista_para_pago', 'pagada');
$$;

-- Las cuentas de cada planilla de un contrato, en orden: el anticipo y el
-- saldo de cada una dependen de las anteriores.
create or replace function public.liq_cuentas(p_contrato bigint)
returns table (planilla_id bigint, numero int, estado text, es_final boolean,
  base numeric, iva numeric, valor numeric, garantia numeric, anticipo numeric, total numeric,
  adicionales numeric, adicionales_iva numeric, descuentos numeric, devolucion numeric,
  saldo_anterior numeric, total_a_pagar numeric, pagado numeric)
language plpgsql stable as $$
#variable_conflict use_column
declare
  k public.liq_contratos;
  v_anticipo numeric := 0;
  v_amortizado numeric := 0;
  v_garantia numeric := 0;
  v_prev_total numeric;
  v_prev_pagado numeric;
  v_prev_estado text;
  p record;
  b numeric; ad numeric; adi numeric; de numeric;
begin
  select * into k from public.liq_contratos c where c.id = p_contrato;
  if not found then return; end if;
  if k.anticipo_pct is not null then
    v_anticipo := round(k.anticipo_pct / 100 * public.liq_contrato_total(k.id), 2);
  end if;
  for p in select x.* from public.liq_planillas x where x.contrato_id = k.id and x.estado <> 'anulada' order by x.numero loop
    select coalesce(sum(round(l.cantidad * r.precio_unitario, 2)), 0) into b
      from public.liq_planilla_lineas l join public.liq_contrato_rubros r on r.id = l.contrato_rubro_id
     where l.planilla_id = p.id and l.tipo = 'rubro';
    select coalesce(sum(round(l.cantidad * l.precio_unitario, 2)), 0),
           coalesce(sum(round(round(l.cantidad * l.precio_unitario, 2) * k.iva_pct / 100, 2)), 0)
      into ad, adi
      from public.liq_planilla_lineas l where l.planilla_id = p.id and l.tipo = 'adicional';
    select coalesce(sum(coalesce(l.valor, 0)), 0) into de
      from public.liq_planilla_lineas l where l.planilla_id = p.id and l.tipo = 'descuento';

    planilla_id := p.id; numero := p.numero; estado := p.estado; es_final := p.es_final;
    base := b;
    iva := round(b * k.iva_pct / 100, 2);
    valor := b + iva;
    garantia := case when k.garantia_pct is null then 0 else round(b * k.garantia_pct / 100, 2) end;
    if v_anticipo > 0 then
      anticipo := case when p.es_final then v_anticipo - v_amortizado
                       else least(round(b * k.anticipo_pct / 100, 2), v_anticipo - v_amortizado) end;
      anticipo := greatest(anticipo, 0);
    else
      anticipo := 0;
    end if;
    v_amortizado := v_amortizado + anticipo;
    total := valor - garantia - anticipo;
    adicionales := ad; adicionales_iva := adi; descuentos := de;
    v_garantia := v_garantia + garantia;
    devolucion := case when p.es_final and p.devuelve_garantia then v_garantia else 0 end;
    saldo_anterior := case when v_prev_estado = 'pagada' and v_prev_pagado is not null
                           then greatest(v_prev_total - v_prev_pagado, 0) else 0 end;
    total_a_pagar := total + ad + adi - de + devolucion + saldo_anterior;
    pagado := p.pagado;
    return next;
    v_prev_total := total_a_pagar; v_prev_pagado := p.pagado; v_prev_estado := p.estado;
  end loop;
end $$;

-- Lo que le falta a una planilla para enviarse. La pantalla lo muestra al lado
-- del botón, y liq_enviar no la deja pasar si falta algo.
create or replace function public.liq_que_falta(p_planilla bigint) returns text[]
  language plpgsql stable as $$
declare
  falta text[] := '{}';
  p public.liq_planillas;
  r record;
  hay boolean;
begin
  select * into p from public.liq_planillas x where x.id = p_planilla;
  if not found then return array['No se encontró la planilla.']; end if;
  select exists (select 1 from public.liq_planilla_lineas l where l.planilla_id = p.id
                  and ((l.tipo in ('rubro', 'adicional') and l.cantidad > 0) or (l.tipo = 'descuento' and coalesce(l.valor, 0) > 0))) into hay;
  if not hay then falta := falta || 'La planilla está vacía: falta la cantidad de algún rubro.'; end if;
  if p.desde is null or p.hasta is null then falta := falta || 'Falta el período.'; end if;
  for r in
    select cr.orden, cr.descripcion, cr.obra_rubro_id, cr.cantidad as contratado, l.id as linea,
           (select coalesce(sum(l2.cantidad), 0) from public.liq_planilla_lineas l2 join public.liq_planillas p2 on p2.id = l2.planilla_id
             where l2.contrato_rubro_id = cr.id and p2.contrato_id = p.contrato_id and p2.estado <> 'anulada' and p2.numero <= p.numero) as acumulado
      from public.liq_planilla_lineas l join public.liq_contrato_rubros cr on cr.id = l.contrato_rubro_id
     where l.planilla_id = p.id and l.tipo = 'rubro' and l.cantidad > 0
     order by cr.orden, cr.id
  loop
    if r.obra_rubro_id is null then
      falta := falta || format('Falta el rubro del presupuesto de «%s», en el contrato.', r.descripcion);
    end if;
    if r.acumulado > r.contratado and not exists (select 1 from public.liq_archivos a where a.linea_id = r.linea) then
      falta := falta || format('Falta el respaldo de «%s», que pasa lo contratado.', r.descripcion);
    end if;
  end loop;
  for r in select l.* from public.liq_planilla_lineas l where l.planilla_id = p.id and l.tipo = 'adicional' order by l.orden, l.id loop
    if btrim(coalesce(r.descripcion, '')) = '' then falta := falta || 'A un trabajo adicional le falta la descripción.'; continue; end if;
    if r.cantidad <= 0 or r.precio_unitario <= 0 then falta := falta || format('A «%s» le falta la cantidad o el precio.', r.descripcion); end if;
    if r.obra_rubro_id is null then falta := falta || format('Falta el rubro del presupuesto de «%s».', r.descripcion); end if;
    if not exists (select 1 from public.liq_archivos a where a.linea_id = r.id) then
      falta := falta || format('Falta el respaldo de «%s», que es un trabajo adicional.', r.descripcion);
    end if;
  end loop;
  for r in select l.* from public.liq_planilla_lineas l where l.planilla_id = p.id and l.tipo = 'descuento' order by l.orden, l.id loop
    if btrim(coalesce(r.descripcion, '')) = '' then falta := falta || 'A un descuento le falta la descripción.'; end if;
    if coalesce(r.valor, 0) <= 0 then falta := falta || format('Al descuento «%s» le falta el valor.', coalesce(nullif(btrim(r.descripcion), ''), 'sin nombre')); end if;
  end loop;
  return falta;
end $$;

-- Todo lo de una planilla, con sus cuentas: lo que lee su pantalla y su PDF.
create or replace function public.liq_planilla(p_planilla bigint) returns jsonb
  language plpgsql stable as $$
declare
  p public.liq_planillas;
  k public.liq_contratos;
  v_cuentas jsonb;
  v_rubros jsonb;
  v_otras jsonb;
begin
  select * into p from public.liq_planillas x where x.id = p_planilla;
  if not found then return null; end if;
  select * into k from public.liq_contratos c where c.id = p.contrato_id;

  select coalesce(jsonb_agg(to_jsonb(c) order by c.numero), '[]') into v_cuentas
    from public.liq_cuentas(k.id) c where c.numero <= p.numero;

  -- Cada rubro del contrato, con lo de cada planilla hasta esta.
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', cr.id, 'orden', cr.orden, 'es_titulo', cr.es_titulo, 'descripcion', cr.descripcion, 'unidad', cr.unidad,
      'contratado', cr.cantidad, 'precio_unitario', cr.precio_unitario, 'obra_rubro_id', cr.obra_rubro_id,
      'linea_id', (select l.id from public.liq_planilla_lineas l where l.planilla_id = p.id and l.contrato_rubro_id = cr.id),
      'por_planilla', coalesce(pp.por_planilla, '[]'::jsonb),
      'acumulado', coalesce(pp.acumulado, 0),
      'saldo', cr.cantidad - coalesce(pp.acumulado, 0),
      'esta', coalesce(pp.esta, 0),
      'valor_esta', round(coalesce(pp.esta, 0) * cr.precio_unitario, 2),
      'valor_acumulado', coalesce(pp.valor_acumulado, 0),
      'pasa', not cr.es_titulo and coalesce(pp.acumulado, 0) > cr.cantidad,
      'respaldos', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nombre', a.nombre, 'storage_path', a.storage_path) order by a.id), '[]')
                      from public.liq_archivos a join public.liq_planilla_lineas l on l.id = a.linea_id
                     where l.planilla_id = p.id and l.contrato_rubro_id = cr.id)
    ) order by cr.orden, cr.id), '[]') into v_rubros
    from public.liq_contrato_rubros cr
    left join lateral (
      select jsonb_agg(jsonb_build_object('numero', p2.numero, 'cantidad', coalesce(l.cantidad, 0),
                                          'valor', round(coalesce(l.cantidad, 0) * cr.precio_unitario, 2)) order by p2.numero) as por_planilla,
             sum(coalesce(l.cantidad, 0)) as acumulado,
             sum(round(coalesce(l.cantidad, 0) * cr.precio_unitario, 2)) as valor_acumulado,
             sum(case when p2.id = p.id then coalesce(l.cantidad, 0) else 0 end) as esta
        from public.liq_planillas p2
        left join public.liq_planilla_lineas l on l.planilla_id = p2.id and l.contrato_rubro_id = cr.id
       where p2.contrato_id = k.id and p2.estado <> 'anulada' and p2.numero <= p.numero
    ) pp on true
   where cr.contrato_id = k.id;

  -- Los adicionales y los descuentos de esta planilla.
  select coalesce(jsonb_agg(to_jsonb(l) || jsonb_build_object(
      'valor_calculado', case when l.tipo = 'adicional' then round(l.cantidad * l.precio_unitario, 2) else coalesce(l.valor, 0) end,
      'iva', case when l.tipo = 'adicional' then round(round(l.cantidad * l.precio_unitario, 2) * k.iva_pct / 100, 2) else 0 end,
      'respaldos', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nombre', a.nombre, 'storage_path', a.storage_path) order by a.id), '[]')
                      from public.liq_archivos a where a.linea_id = l.id)
    ) order by l.tipo, l.orden, l.id), '[]') into v_otras
    from public.liq_planilla_lineas l where l.planilla_id = p.id and l.tipo <> 'rubro';

  return jsonb_build_object(
    'planilla', to_jsonb(p),
    'contrato', to_jsonb(k),
    'cuentas', v_cuentas,
    'rubros', v_rubros,
    'otras', v_otras,
    'anexos', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nombre', a.nombre, 'storage_path', a.storage_path) order by a.id), '[]')
                 from public.liq_archivos a where a.planilla_id = p.id and a.linea_id is null),
    'historial', (select coalesce(jsonb_agg(to_jsonb(h) order by h.created_at, h.id), '[]') from public.liq_historial h where h.planilla_id = p.id),
    'falta', to_jsonb(public.liq_que_falta(p.id)),
    'anticipo_total', case when k.anticipo_pct is null then 0 else round(k.anticipo_pct / 100 * public.liq_contrato_total(k.id), 2) end,
    'contrato_total', public.liq_contrato_total(k.id)
  );
end $$;

-- Cómo va un contrato: lo liquidado y aprobado, el anticipo y la garantía.
create or replace function public.liq_contrato(p_contrato bigint) returns jsonb
  language plpgsql stable as $$
declare
  k public.liq_contratos;
  v_total numeric;
begin
  select * into k from public.liq_contratos c where c.id = p_contrato;
  if not found then return null; end if;
  v_total := public.liq_contrato_total(k.id);
  return jsonb_build_object(
    'contrato', to_jsonb(k),
    'total', v_total,
    'anticipo_total', case when k.anticipo_pct is null then 0 else round(k.anticipo_pct / 100 * v_total, 2) end,
    'planillas', (select coalesce(jsonb_agg(to_jsonb(c) order by c.numero), '[]') from public.liq_cuentas(k.id) c),
    'amortizado', (select coalesce(sum(c.anticipo), 0) from public.liq_cuentas(k.id) c where public.liq_aprobada(c.estado)),
    'garantia_retenida', (select coalesce(sum(c.garantia), 0) from public.liq_cuentas(k.id) c where public.liq_aprobada(c.estado)),
    'liquidado', (select coalesce(sum(c.base), 0) from public.liq_cuentas(k.id) c where public.liq_aprobada(c.estado)),
    'rubros', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', cr.id, 'orden', cr.orden, 'es_titulo', cr.es_titulo, 'descripcion', cr.descripcion, 'unidad', cr.unidad,
        'cantidad', cr.cantidad, 'precio_unitario', cr.precio_unitario, 'obra_rubro_id', cr.obra_rubro_id,
        'total', case when cr.es_titulo then 0 else round(cr.cantidad * cr.precio_unitario, 2) end,
        'liquidado', coalesce(q.liquidado, 0),
        'saldo', cr.cantidad - coalesce(q.liquidado, 0),
        'en_uso', public.liq_contrato_en_uso(k.id) and exists (
          select 1 from public.liq_planilla_lineas l join public.liq_planillas p on p.id = l.planilla_id
           where l.contrato_rubro_id = cr.id and p.estado not in ('borrador', 'anulada'))
      ) order by cr.orden, cr.id), '[]')
      from public.liq_contrato_rubros cr
      left join lateral (
        select sum(l.cantidad) as liquidado from public.liq_planilla_lineas l join public.liq_planillas p on p.id = l.planilla_id
         where l.contrato_rubro_id = cr.id and public.liq_aprobada(p.estado)
      ) q on true
     where cr.contrato_id = k.id),
    'en_uso', public.liq_contrato_en_uso(k.id)
  );
end $$;

-- La lista: cada planilla de estas obras con su total a pagar y sus marcas.
create or replace function public.liq_resumen(p_obras bigint[] default null)
returns table (planilla_id bigint, contrato_id bigint, obra_id bigint, codigo text, objeto text,
  proveedor_nombre text, sin_anticipo boolean, numero int, desde date, hasta date, estado text, es_final boolean,
  base numeric, total_a_pagar numeric, pagado numeric, saldo_paso numeric, observada_texto text,
  pasan int, adicionales int, pago_fecha date, pago_tr bigint, pago_referencia text, pago_factura_id bigint)
language sql stable as $$
  select c.planilla_id, k.id, k.obra_id, k.codigo, k.objeto, k.proveedor_nombre, k.anticipo_pct is null,
         c.numero, p.desde, p.hasta, c.estado, c.es_final, c.base, c.total_a_pagar, c.pagado,
         case when c.estado = 'pagada' and c.pagado is not null then greatest(c.total_a_pagar - c.pagado, 0) else 0 end,
         p.observada_texto,
         (select count(*)::int from public.liq_planilla_lineas l join public.liq_contrato_rubros cr on cr.id = l.contrato_rubro_id
           where l.planilla_id = p.id and l.cantidad > 0 and cr.cantidad < (
             select coalesce(sum(l2.cantidad), 0) from public.liq_planilla_lineas l2 join public.liq_planillas p2 on p2.id = l2.planilla_id
              where l2.contrato_rubro_id = cr.id and p2.estado <> 'anulada' and p2.numero <= p.numero)),
         (select count(*)::int from public.liq_planilla_lineas l where l.planilla_id = p.id and l.tipo = 'adicional'),
         p.pago_fecha, p.pago_tr, p.pago_referencia, p.pago_factura_id
    from public.liq_contratos k
    cross join lateral public.liq_cuentas(k.id) c
    join public.liq_planillas p on p.id = c.planilla_id
   where p_obras is null or k.obra_id = any(p_obras)
   order by p.updated_at desc;
$$;

-- ── 4b. Los avisos ──────────────────────────────────────────────────────────
-- Cada paso le deja una tarea a quien le toca el siguiente, y cierra la del
-- paso anterior. La tarea aparece en su tablero y en el resumen de la mañana,
-- y la pantalla pide el correo de cada una (api/_aviso-tarea.js). A quien dio
-- el paso no se le deja nada.
--   enviada              los residentes del proyecto (ficha → equipo); si no hay, el Director
--   aprobada_residente   quienes dan el visto de la oficina (liquidaciones.aprobar)
--   lista_para_pago      la oficina, para pagarla
--   borrador observada   quien la cargó, para corregirla
--   pagada               nadie: solo se cierra lo abierto

-- ¿Esa persona tiene el permiso? La misma cuenta que liquidaciones_puede(), para otro.
create or replace function public.liq_puede_el(p_usuario bigint, p_permiso text) returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce(u.activo, true) and (u.rol = 'owner' or coalesce(
           (select x.activo from public.usuario_permisos x where x.usuario_id = u.id and x.permiso = p_permiso),
           (select x.activo from public.permisos_rol x where x.rol = u.rol and x.permiso = p_permiso),
           false))
  from public.usuarios u where u.id = p_usuario;
$$;

create or replace function public.liq_avisar(p public.liq_planillas) returns bigint[]
language plpgsql security definer set search_path = public as $$
declare
  k public.liq_contratos;
  f record;
  v_lead bigint;
  v_para bigint[];
  v_titulo text;
  v_nota text;
  v_total numeric;
  v_ids bigint[] := '{}';
  v_id bigint;
  u bigint;
begin
  update public.tasks t set status = 'listo' where t.id = any(p.tareas) and t.status <> 'listo';
  select * into k from public.liq_contratos c where c.id = p.contrato_id;
  select * into f from public.liq_firma();
  select l.id into v_lead from public.leads l where l.obra_id = k.obra_id order by l.id limit 1;
  v_nota := format('Liquidaciones · %s%s · %s', k.codigo, coalesce(' ' || nullif(btrim(k.objeto), ''), ''), k.proveedor_nombre);
  if p.observada_texto is not null then
    v_nota := v_nota || E'\n' || format('La observó %s: «%s»', coalesce(p.observada_nombre, 'alguien'), p.observada_texto);
  end if;

  if p.estado = 'enviada' then
    select array_agg(distinct x.id) into v_para from public.lead_accesos a join public.usuarios x on x.id = a.usuario_id
     where a.lead_id = v_lead and x.rol = 'residente' and coalesce(x.activo, true);
    if v_para is null then
      select array_agg(x.id) into v_para from public.usuarios x where x.rol = 'owner' and coalesce(x.activo, true);
    end if;
    v_titulo := format('Aprobar la planilla de liquidación N° %s · %s', p.numero, k.proveedor_nombre);
  elsif p.estado = 'aprobada_residente' then
    select array_agg(x.id) into v_para from public.usuarios x where public.liq_puede_el(x.id, 'liquidaciones.aprobar');
    v_titulo := format('Visto de la oficina: planilla de liquidación N° %s · %s', p.numero, k.proveedor_nombre);
  elsif p.estado = 'lista_para_pago' then
    select array_agg(x.id) into v_para from public.usuarios x where public.liq_puede_el(x.id, 'liquidaciones.aprobar');
    select c.total_a_pagar into v_total from public.liq_cuentas(p.contrato_id) c where c.planilla_id = p.id;
    v_titulo := format('Pagar la planilla de liquidación N° %s · %s · $%s', p.numero, k.proveedor_nombre,
      public.liq_plata(v_total));
  elsif p.estado = 'borrador' and p.observada_texto is not null then
    v_para := array[p.creado_por];
    v_titulo := format('Corregir la planilla de liquidación N° %s · %s', p.numero, k.proveedor_nombre);
  end if;

  foreach u in array coalesce(v_para, '{}'::bigint[]) loop
    continue when u is null or u = f.id;
    insert into public.tasks (title, lead_id, assignee_id, created_by, type, priority, status, notes)
    values (v_titulo, v_lead, u, coalesce(f.id, u), 'Gestión', 'media', 'en-progreso', v_nota)
    returning id into v_id;
    v_ids := v_ids || v_id;
  end loop;

  perform set_config('liq.funcion', 'si', true);
  update public.liq_planillas x set tareas = v_ids where x.id = p.id;
  perform set_config('liq.funcion', '', true);
  return v_ids;
end $$;

-- ── 5. Lo que se hace con botones ───────────────────────────────────────────
-- Cada una comprueba el permiso y el paso, firma con la persona de la sesión
-- y anota en el historial, todo o nada.

create or replace function public.liq_contrato_nuevo(p_obra_id bigint, p_proveedor_id bigint, p_proveedor_nombre text,
  p_proveedor_ruc text, p_objeto text, p_fecha date)
returns public.liq_contratos
language plpgsql security definer set search_path = public as $$
declare
  k public.liq_contratos;
  f record;
  n int;
begin
  if not public.liquidaciones_puede() then raise exception 'Las liquidaciones las ve solo quien tiene el permiso.'; end if;
  if not exists (select 1 from public.obras o where o.id = p_obra_id) then raise exception 'No se encontró la obra.'; end if;
  if btrim(coalesce(p_proveedor_nombre, '')) = '' then raise exception 'Falta el proveedor.'; end if;
  perform pg_advisory_xact_lock(hashtext('liq_contrato'), p_obra_id::int);
  select coalesce(max(nullif(regexp_replace(c.codigo, '\D', '', 'g'), '')::int), 0) + 1 into n
    from public.liq_contratos c where c.obra_id = p_obra_id;
  select * into f from public.liq_firma();
  perform set_config('liq.funcion', 'si', true);
  insert into public.liq_contratos (obra_id, proveedor_id, proveedor_nombre, proveedor_ruc, codigo, objeto, fecha, creado_por, creado_nombre)
  values (p_obra_id, p_proveedor_id, btrim(p_proveedor_nombre), nullif(btrim(coalesce(p_proveedor_ruc, '')), ''),
          'CT-' || lpad(n::text, 2, '0'), btrim(coalesce(p_objeto, '')), p_fecha, f.id, f.nombre)
  returning * into k;
  perform set_config('liq.funcion', '', true);
  perform public.liq_anota(k.id, null, 'contrato', format('creó el contrato %s', k.codigo));
  return k;
end $$;

create or replace function public.liq_planilla_nueva(p_contrato bigint, p_desde date, p_hasta date)
returns public.liq_planillas
language plpgsql security definer set search_path = public as $$
declare
  k public.liq_contratos;
  p public.liq_planillas;
  f record;
  n int;
begin
  if not public.liquidaciones_puede() then raise exception 'Las liquidaciones las ve solo quien tiene el permiso.'; end if;
  select * into k from public.liq_contratos c where c.id = p_contrato for update;
  if not found then raise exception 'No se encontró el contrato.'; end if;
  if k.estado <> 'vigente' then raise exception 'El contrato no está vigente.'; end if;
  if exists (select 1 from public.liq_planillas x where x.contrato_id = k.id and x.estado = 'borrador') then
    raise exception 'Este contrato ya tiene una planilla en borrador: terminala o borrala antes de empezar otra.';
  end if;
  if exists (select 1 from public.liq_planillas x where x.contrato_id = k.id and x.es_final and x.estado <> 'anulada') then
    raise exception 'Este contrato ya tiene su planilla final.';
  end if;
  if not exists (select 1 from public.liq_contrato_rubros r where r.contrato_id = k.id and not r.es_titulo) then
    raise exception 'Primero hay que cargar los rubros del contrato.';
  end if;
  select coalesce(max(x.numero), 0) + 1 into n from public.liq_planillas x where x.contrato_id = k.id;
  select * into f from public.liq_firma();
  perform set_config('liq.funcion', 'si', true);
  insert into public.liq_planillas (contrato_id, numero, desde, hasta, creado_por, creado_nombre)
  values (k.id, n, p_desde, p_hasta, f.id, f.nombre) returning * into p;
  perform set_config('liq.funcion', '', true);
  perform public.liq_anota(k.id, p.id, 'creada', format('creó la planilla de liquidación N° %s', n));
  return p;
end $$;

-- Un paso de la planilla, tomado con candado.
create or replace function public.liq_tomar(p_planilla bigint) returns public.liq_planillas
  language plpgsql security definer set search_path = public as $$
declare p public.liq_planillas;
begin
  if not public.liquidaciones_puede() then raise exception 'Las liquidaciones las ve solo quien tiene el permiso.'; end if;
  select * into p from public.liq_planillas x where x.id = p_planilla for update;
  if not found then raise exception 'No se encontró la planilla.'; end if;
  return p;
end $$;

create or replace function public.liq_enviar(p_planilla bigint) returns public.liq_planillas
language plpgsql security definer set search_path = public as $$
declare
  p public.liq_planillas;
  v_falta text[];
begin
  p := public.liq_tomar(p_planilla);
  if p.estado <> 'borrador' then raise exception 'La planilla ya se envió.'; end if;
  v_falta := public.liq_que_falta(p.id);
  if coalesce(array_length(v_falta, 1), 0) > 0 then raise exception '%', array_to_string(v_falta, ' '); end if;
  perform set_config('liq.funcion', 'si', true);
  update public.liq_planillas x set estado = 'enviada', observada_texto = null, observada_nombre = null, observada_at = null
   where x.id = p.id returning * into p;
  perform set_config('liq.funcion', '', true);
  perform public.liq_anota(p.contrato_id, p.id, 'enviada', 'la envió a aprobación');
  p.tareas := public.liq_avisar(p);
  return p;
end $$;

create or replace function public.liq_aprobar(p_planilla bigint) returns public.liq_planillas
language plpgsql security definer set search_path = public as $$
declare
  p public.liq_planillas;
  f record;
begin
  p := public.liq_tomar(p_planilla);
  select * into f from public.liq_firma();
  perform set_config('liq.funcion', 'si', true);
  if p.estado = 'enviada' then
    if not public.liq_es_residente() then raise exception 'Este visto lo da el residente.'; end if;
    update public.liq_planillas x set estado = 'aprobada_residente', residente_id = f.id, residente_nombre = f.nombre, residente_at = now(),
           observada_texto = null, observada_nombre = null, observada_at = null
     where x.id = p.id returning * into p;
    perform public.liq_anota(p.contrato_id, p.id, 'aprobada_residente', 'la aprobó como residente y la pasó a la oficina');
  elsif p.estado = 'aprobada_residente' then
    if not public.liquidaciones_puede('liquidaciones.aprobar') then raise exception 'Este visto lo da la oficina.'; end if;
    if exists (select 1 from public.liq_planilla_lineas l where l.planilla_id = p.id and l.tipo = 'adicional' and l.precio_aprobado_at is null) then
      raise exception 'Falta aprobar el precio de los trabajos adicionales.';
    end if;
    -- Sin fiscalizador (fase 5), con el visto de la oficina queda lista para pago.
    update public.liq_planillas x set estado = 'lista_para_pago', oficina_id = f.id, oficina_nombre = f.nombre, oficina_at = now(),
           observada_texto = null, observada_nombre = null, observada_at = null
     where x.id = p.id returning * into p;
    perform public.liq_anota(p.contrato_id, p.id, 'lista_para_pago', 'le dio el visto de la oficina: queda lista para pago');
  else
    raise exception 'En este paso la planilla no se aprueba.';
  end if;
  perform set_config('liq.funcion', '', true);
  p.tareas := public.liq_avisar(p);
  return p;
end $$;

-- Observar la devuelve un paso, con el comentario a la vista.
create or replace function public.liq_observar(p_planilla bigint, p_texto text) returns public.liq_planillas
language plpgsql security definer set search_path = public as $$
declare
  p public.liq_planillas;
  f record;
  v_a text;
begin
  p := public.liq_tomar(p_planilla);
  if btrim(coalesce(p_texto, '')) = '' then raise exception 'Para observar hay que escribir qué hay que corregir.'; end if;
  if p.estado = 'enviada' then
    if not public.liq_es_residente() then raise exception 'En este paso la observa el residente.'; end if;
    v_a := 'borrador';
  elsif p.estado = 'aprobada_residente' then
    if not public.liquidaciones_puede('liquidaciones.aprobar') then raise exception 'En este paso la observa la oficina.'; end if;
    v_a := 'enviada';
  elsif p.estado = 'lista_para_pago' then
    if not public.liquidaciones_puede('liquidaciones.aprobar') then raise exception 'En este paso la observa la oficina.'; end if;
    v_a := 'aprobada_residente';
  else
    raise exception 'En este paso la planilla no se observa.';
  end if;
  select * into f from public.liq_firma();
  perform set_config('liq.funcion', 'si', true);
  update public.liq_planillas x set estado = v_a, observada_texto = btrim(p_texto), observada_nombre = f.nombre, observada_at = now()
   where x.id = p.id returning * into p;
  perform set_config('liq.funcion', '', true);
  perform public.liq_anota(p.contrato_id, p.id, 'observada', format('la observó: «%s»', btrim(p_texto)));
  p.tareas := public.liq_avisar(p);
  return p;
end $$;

-- El precio de un adicional: lo aprueba el residente o la oficina, tal como
-- está o con otro precio.
create or replace function public.liq_aprobar_precio(p_linea bigint, p_precio numeric default null) returns public.liq_planilla_lineas
language plpgsql security definer set search_path = public as $$
declare
  l public.liq_planilla_lineas;
  p public.liq_planillas;
  f record;
begin
  select * into l from public.liq_planilla_lineas x where x.id = p_linea for update;
  if not found or l.tipo <> 'adicional' then raise exception 'No se encontró el trabajo adicional.'; end if;
  p := public.liq_tomar(l.planilla_id);
  if p.estado = 'enviada' then
    if not public.liq_es_residente() and not public.liquidaciones_puede('liquidaciones.aprobar') then
      raise exception 'El precio lo aprueba el residente o la oficina.';
    end if;
  elsif p.estado = 'aprobada_residente' then
    if not public.liquidaciones_puede('liquidaciones.aprobar') then raise exception 'En este paso el precio lo aprueba la oficina.'; end if;
  else
    raise exception 'En este paso no se aprueba un precio.';
  end if;
  if p_precio is not null and p_precio <= 0 then raise exception 'El precio tiene que ser mayor que cero.'; end if;
  select * into f from public.liq_firma();
  perform set_config('liq.funcion', 'si', true);
  update public.liq_planilla_lineas x set precio_unitario = coalesce(p_precio, x.precio_unitario),
         precio_aprobado_por = f.id, precio_aprobado_nombre = f.nombre, precio_aprobado_at = now()
   where x.id = l.id returning * into l;
  perform set_config('liq.funcion', '', true);
  perform public.liq_anota(p.contrato_id, p.id, 'precio',
    format('aprobó el precio de «%s»: $%s', l.descripcion, public.liq_plata(l.precio_unitario)));
  return l;
end $$;

-- Las facturas del proveedor en el control de la obra, para ligar el pago. Las
-- lee la función y no la pantalla: quien da el visto de la oficina no siempre
-- entra al Control de Obra.
create or replace function public.liq_facturas_del_proveedor(p_contrato bigint)
returns table (id bigint, tr bigint, numero_factura text, fecha date, total numeric, pagado numeric, razon_social text)
language plpgsql stable security definer set search_path = public as $$
declare k public.liq_contratos;
begin
  if not public.liquidaciones_puede('liquidaciones.aprobar') then raise exception 'Esto lo ve la oficina.'; end if;
  select * into k from public.liq_contratos c where c.id = p_contrato;
  if not found then raise exception 'No se encontró el contrato.'; end if;
  return query
    select f.id, f.tr, f.numero_factura, f.fecha, f.total,
           (select coalesce(sum(pg.monto), 0) from public.obra_pagos pg where pg.factura_id = f.id),
           f.razon_social
      from public.obra_facturas f
     where f.obra_id = k.obra_id and f.anulada_at is null and coalesce(f.clase, '') <> 'proforma'
       and ((k.proveedor_id is not null and f.proveedor_id = k.proveedor_id)
            or (nullif(btrim(k.proveedor_ruc), '') is not null and btrim(f.ruc) = btrim(k.proveedor_ruc)))
     order by f.fecha desc nulls last, f.id desc
     limit 60;
end $$;

-- La factura de la obra que se usa para un pago: tiene que ser de esta obra.
create or replace function public.liq_factura_de_la_obra(p_factura bigint, p_obra bigint) returns bigint
language plpgsql stable security definer set search_path = public as $$
declare v_tr bigint;
begin
  if p_factura is null then return null; end if;
  select f.tr into v_tr from public.obra_facturas f where f.id = p_factura and f.obra_id = p_obra and f.anulada_at is null;
  if not found then raise exception 'Esa factura no es de esta obra, o está anulada.'; end if;
  return v_tr;
end $$;

-- Registrar el pago de una planilla lista para pago. Si se pagó menos que el
-- total a pagar, la diferencia pasa a la planilla siguiente como «saldo de
-- planillas anteriores». Se puede corregir mientras la siguiente siga en
-- borrador, porque después cambiaría una planilla ya enviada.
create or replace function public.liq_pagar(p_planilla bigint, p_monto numeric, p_fecha date,
  p_referencia text default null, p_factura bigint default null) returns public.liq_planillas
language plpgsql security definer set search_path = public as $$
declare
  p public.liq_planillas;
  k public.liq_contratos;
  f record;
  v_tr bigint;
  v_antes text;
begin
  p := public.liq_tomar(p_planilla);
  if not public.liquidaciones_puede('liquidaciones.aprobar') then raise exception 'El pago lo registra la oficina.'; end if;
  if p.estado not in ('lista_para_pago', 'pagada') then raise exception 'Primero tiene que quedar lista para pago.'; end if;
  if p_monto is null or p_monto <= 0 then raise exception 'Falta cuánto se pagó.'; end if;
  if p_fecha is null then raise exception 'Falta la fecha del pago.'; end if;
  if p.estado = 'pagada' and exists (select 1 from public.liq_planillas x where x.contrato_id = p.contrato_id
       and x.numero > p.numero and x.estado not in ('borrador', 'anulada')) then
    raise exception 'La planilla siguiente ya se envió: este pago ya no se corrige.';
  end if;
  select * into k from public.liq_contratos c where c.id = p.contrato_id;
  v_tr := public.liq_factura_de_la_obra(p_factura, k.obra_id);
  select * into f from public.liq_firma();
  v_antes := p.estado;
  perform set_config('liq.funcion', 'si', true);
  update public.liq_planillas x set estado = 'pagada', pagado = round(p_monto, 2), pago_fecha = p_fecha,
         pago_referencia = nullif(btrim(coalesce(p_referencia, '')), ''), pago_factura_id = p_factura, pago_tr = v_tr,
         pagado_por = f.id, pagado_nombre = f.nombre, pagado_at = now()
   where x.id = p.id returning * into p;
  perform set_config('liq.funcion', '', true);
  perform public.liq_anota(p.contrato_id, p.id, 'pagada',
    format('%s el pago: $%s el %s%s', case when v_antes = 'pagada' then 'corrigió' else 'registró' end,
      public.liq_plata(p.pagado), to_char(p_fecha, 'DD/MM/YYYY'),
      case when v_tr is not null then format(' · TR %s', v_tr) else '' end));
  p.tareas := public.liq_avisar(p);
  return p;
end $$;

-- Registrar el pago del anticipo del contrato.
create or replace function public.liq_pagar_anticipo(p_contrato bigint, p_monto numeric, p_fecha date,
  p_referencia text default null, p_factura bigint default null) returns public.liq_contratos
language plpgsql security definer set search_path = public as $$
declare
  k public.liq_contratos;
  v_tr bigint;
begin
  if not public.liquidaciones_puede('liquidaciones.aprobar') then raise exception 'El pago lo registra la oficina.'; end if;
  select * into k from public.liq_contratos c where c.id = p_contrato for update;
  if not found then raise exception 'No se encontró el contrato.'; end if;
  if k.anticipo_pct is null then raise exception 'Este contrato no tiene anticipo.'; end if;
  if p_monto is null or p_monto <= 0 then raise exception 'Falta cuánto se pagó.'; end if;
  if p_fecha is null then raise exception 'Falta la fecha del pago.'; end if;
  v_tr := public.liq_factura_de_la_obra(p_factura, k.obra_id);
  perform set_config('liq.funcion', 'si', true);
  update public.liq_contratos x set anticipo_pagado = round(p_monto, 2), anticipo_fecha = p_fecha,
         anticipo_referencia = nullif(btrim(coalesce(p_referencia, '')), ''), anticipo_factura_id = p_factura, anticipo_tr = v_tr
   where x.id = k.id returning * into k;
  perform set_config('liq.funcion', '', true);
  perform public.liq_anota(k.id, null, 'anticipo',
    format('registró el pago del anticipo: $%s el %s%s', public.liq_plata(k.anticipo_pagado), to_char(p_fecha, 'DD/MM/YYYY'),
      case when v_tr is not null then format(' · TR %s', v_tr) else '' end));
  return k;
end $$;

do $$
declare fn text;
begin
  foreach fn in array array[
    'liq_contrato_nuevo(bigint,bigint,text,text,text,date)', 'liq_planilla_nueva(bigint,date,date)',
    'liq_enviar(bigint)', 'liq_aprobar(bigint)', 'liq_observar(bigint,text)', 'liq_aprobar_precio(bigint,numeric)',
    'liq_contrato_en_uso(bigint)', 'liq_anotar_cambios()', 'liq_facturas_del_proveedor(bigint)',
    'liq_pagar(bigint,numeric,date,text,bigint)', 'liq_pagar_anticipo(bigint,numeric,date,text,bigint)'] loop
    execute format('revoke all on function public.%s from public, anon', fn);
  end loop;
  -- Estas escriben el historial, firman o dejan tareas: solo las usan las de arriba.
  -- Supabase le da permiso a «authenticated» sobre toda función nueva; acá se lo saca.
  foreach fn in array array[
    'liq_tomar(bigint)', 'liq_firma()', 'liq_anota(bigint,bigint,text,text)', 'liq_factura_de_la_obra(bigint,bigint)',
    'liq_puede_el(bigint,text)', 'liq_avisar(public.liq_planillas)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', fn);
  end loop;
  foreach fn in array array[
    'liq_contrato_nuevo(bigint,bigint,text,text,text,date)', 'liq_planilla_nueva(bigint,date,date)',
    'liq_enviar(bigint)', 'liq_aprobar(bigint)', 'liq_observar(bigint,text)', 'liq_aprobar_precio(bigint,numeric)',
    'liq_facturas_del_proveedor(bigint)', 'liq_pagar(bigint,numeric,date,text,bigint)',
    'liq_pagar_anticipo(bigint,numeric,date,text,bigint)'] loop
    execute format('grant execute on function public.%s to authenticated', fn);
  end loop;
end $$;

comment on table public.liq_contratos is
  'El contrato con un proveedor o subcontratista, para pagarle por planillas de liquidación (237). Anticipo y garantía opcionales.';
comment on table public.liq_planillas is
  'La planilla de liquidación N° x de un contrato y su recorrido hasta pagarse. Las cuentas las hace liq_cuentas (237).';
