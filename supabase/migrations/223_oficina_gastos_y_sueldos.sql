-- 223 · La oficina: sus gastos generales y sus sueldos.
--
-- Hernán, 12/12/2026: «No solo céntrate en sueldos. También hay gastos generales
-- que se debe aprobar», «Es otro módulo. No se mezcla con órdenes de compra de
-- proyectos» y, de los sueldos, «si debo aprobar y decir de qué cuenta pagarlos
-- o de qué proyecto». El 14/12/2026 pidió las dos tandas juntas. El diseño está
-- en docs/sueldos-y-prestamos.md.
--
-- DOS COSAS SEPARADAS, como las pidió: a quién le corresponde el costo
-- (`dedicacion`: el % de cada proyecto, y lo que falta para 100 es oficina) y de
-- dónde salió la plata (`origen`: cuentas de HCARQ o cajas de proyectos, con su
-- monto). Cuando no coinciden, la diferencia es un préstamo.
--
-- EL PAGO SE ANOTA TODO JUNTO O NO SE ANOTA. `oficina_pagar` deja, en un solo
-- paso, el gasto de personal en la caja de cada proyecto (proyecto_fondos), los
-- préstamos (prestamos) y lo que salió de la central (oficina_movimientos): las
-- mismas tablas que ya usan sus pantallas, sin un registro paralelo. Cada fila
-- lleva `oficina_pago_id`, y no se corrige ni se borra suelta: se anula el pago.
--
-- TABLAS PROPIAS, Y NO LA DE LAS ÓRDENES DE COMPRA: esas las lee todo el equipo,
-- y acá solo entra quien tiene «oficina.ver». Lo comprueba la base.
--
-- UN SUELDO NO SE VE DESDE UN PROYECTO. En su caja entra la suma del pago
-- («Sueldos de oficina · diciembre 2026»), nunca el nombre ni el monto de cada
-- persona.
--
-- No cambia ningún dato existente. Se puede correr más de una vez.

-- ── QUIÉN APRUEBA ───────────────────────────────────────────────────────────
-- El Director, y nadie más: es quien dice de dónde se paga.

create or replace function public.oficina_aprueba() returns boolean
  language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb -> 'app_metadata' ->> 'rol', '') = 'owner';
$$;
revoke all on function public.oficina_aprueba() from public, anon;
grant execute on function public.oficina_aprueba() to authenticated, service_role;

-- Lo que suman las partes de un `origen`.
create or replace function public.oficina_suma_del_origen(p_origen jsonb) returns numeric
  language sql immutable as $$
  select coalesce(sum((e ->> 'monto')::numeric), 0) from jsonb_array_elements(coalesce(p_origen, '[]'::jsonb)) e;
$$;

-- ── LAS TABLAS ──────────────────────────────────────────────────────────────

create table if not exists public.oficina_empleados (
  id             bigserial primary key,
  nombre         text not null,
  cargo          text,
  sueldo         numeric(14,2) not null default 0,
  dedicacion     jsonb not null default '[]'::jsonb,   -- [{ lead_id, pct }]; lo que falta para 100 es oficina
  activo         boolean not null default true,
  creado_por     bigint,
  creado_nombre  text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint oficina_empleados_nombre check (btrim(nombre) <> ''),
  constraint oficina_empleados_sueldo check (sueldo >= 0),
  constraint oficina_empleados_dedicacion check (jsonb_typeof(dedicacion) = 'array')
);

-- El rol de un mes: uno solo por mes.
create table if not exists public.oficina_roles (
  id              bigserial primary key,
  mes             date not null unique,
  estado          text not null default 'borrador',
  nota            text,                                -- por qué se devolvió
  pedido_por      bigint,
  pedido_nombre   text,
  pedido_at       timestamptz,
  aprobado_por    bigint,
  aprobado_nombre text,
  aprobado_at     timestamptz,
  creado_por      bigint,
  creado_nombre   text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint oficina_roles_mes check (extract(day from mes) = 1),
  constraint oficina_roles_estado check (estado in ('borrador', 'pedido', 'aprobado'))
);

-- Un gasto general: el arriendo, la luz, el contador.
create table if not exists public.oficina_gastos (
  id              bigserial primary key,
  concepto        text not null default '',              -- en borrador puede faltar: se guarda solo
  categoria       text,
  proveedor       text,
  ruc             text,
  numero          text,                                -- el de la factura
  fecha           date,
  monto           numeric(14,2),
  nota            text,
  papeles         jsonb not null default '[]'::jsonb,  -- [{ ruta, nombre }]
  estado          text not null default 'borrador',
  origen          jsonb not null default '[]'::jsonb,  -- [{ lead_id | cuenta_id, monto }]
  devuelto_nota   text,
  pedido_por      bigint,
  pedido_nombre   text,
  pedido_at       timestamptz,
  aprobado_por    bigint,
  aprobado_nombre text,
  aprobado_at     timestamptz,
  pago_id         bigint,
  creado_por      bigint,
  creado_nombre   text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint oficina_gastos_concepto check (estado in ('borrador', 'anulado') or btrim(concepto) <> ''),
  constraint oficina_gastos_monto check (monto is null or monto > 0),
  constraint oficina_gastos_estado check (estado in ('borrador', 'pedido', 'devuelto', 'aprobado', 'pagado', 'anulado')),
  constraint oficina_gastos_papeles check (jsonb_typeof(papeles) = 'array'),
  constraint oficina_gastos_origen check (jsonb_typeof(origen) = 'array')
);
create index if not exists oficina_gastos_estado_i on public.oficina_gastos (estado);

-- Cada pago que se hizo: de un gasto, o de uno o más sueldos de un mes. Anulado,
-- queda escrito quién y cuándo.
create table if not exists public.oficina_pagos (
  id             bigserial primary key,
  clase          text not null,
  rol_id         bigint references public.oficina_roles(id) on delete restrict,
  gasto_id       bigint references public.oficina_gastos(id) on delete restrict,
  concepto       text not null,
  fecha          date not null,
  monto          numeric(14,2) not null,
  forma_pago     text,
  documento      text,
  archivo_url    text,
  archivo_nombre text,
  creado_por     bigint,
  creado_nombre  text,
  created_at     timestamptz not null default now(),
  anulado_at     timestamptz,
  anulado_por    bigint,
  anulado_nombre text,
  constraint oficina_pagos_monto check (monto > 0),
  constraint oficina_pagos_de_que check (
    (clase = 'sueldos' and rol_id is not null and gasto_id is null) or (clase = 'gasto' and gasto_id is not null and rol_id is null))
);
create index if not exists oficina_pagos_rol on public.oficina_pagos (rol_id);
create index if not exists oficina_pagos_gasto on public.oficina_pagos (gasto_id);

alter table public.oficina_gastos drop constraint if exists oficina_gastos_pago;
alter table public.oficina_gastos add constraint oficina_gastos_pago
  foreign key (pago_id) references public.oficina_pagos(id) on delete restrict;

-- Cada persona en el rol de un mes, con lo que se le paga ese mes. El nombre, el
-- cargo y la dedicación se copian: corregir la ficha no cambia un mes cerrado.
create table if not exists public.oficina_rol_lineas (
  id           bigserial primary key,
  rol_id       bigint not null references public.oficina_roles(id) on delete cascade,
  empleado_id  bigint not null references public.oficina_empleados(id) on delete restrict,
  nombre       text not null,
  cargo        text,
  monto        numeric(14,2) not null default 0,
  dedicacion   jsonb not null default '[]'::jsonb,
  origen       jsonb not null default '[]'::jsonb,
  nota         text,
  pago_id      bigint references public.oficina_pagos(id) on delete restrict,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint oficina_rol_lineas_una unique (rol_id, empleado_id),
  constraint oficina_rol_lineas_monto check (monto >= 0),
  constraint oficina_rol_lineas_dedicacion check (jsonb_typeof(dedicacion) = 'array'),
  constraint oficina_rol_lineas_origen check (jsonb_typeof(origen) = 'array')
);
create index if not exists oficina_rol_lineas_pago on public.oficina_rol_lineas (pago_id);

do $$
declare t text;
begin
  foreach t in array array['oficina_empleados','oficina_roles','oficina_gastos','oficina_rol_lineas'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_tocar', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.compras_tocar()', t || '_tocar', t);
  end loop;
  foreach t in array array['oficina_empleados','oficina_roles','oficina_gastos','oficina_pagos','oficina_rol_lineas'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "la oficina" on public.%I', t);
    execute format('create policy "la oficina" on public.%I for all to authenticated using ((select public.oficina_puede())) with check ((select public.oficina_puede()))', t);
  end loop;
end $$;

-- Los papeles —facturas, comprobantes de sueldos— van en la carpeta «oficina/» del
-- depósito privado. Sus reglas de siempre dejan ver todo al equipo (020); esta se
-- suma y, para esa carpeta, pide lo mismo que las tablas.
drop policy if exists "papeles de la oficina" on storage.objects;
create policy "papeles de la oficina" on storage.objects as restrictive for all to authenticated
  using (name not like 'oficina/%' or (select public.oficina_puede()))
  with check (name not like 'oficina/%' or (select public.oficina_puede()));

-- ── LO QUE ANOTA UN PAGO ────────────────────────────────────────────────────
-- `oficina_mes`: de qué mes es el sueldo, para la vista de personal por proyecto.

alter table public.proyecto_fondos
  add column if not exists oficina_pago_id bigint references public.oficina_pagos(id) on delete restrict,
  add column if not exists oficina_mes     date;
alter table public.prestamos
  add column if not exists oficina_pago_id bigint references public.oficina_pagos(id) on delete restrict,
  add column if not exists oficina_mes     date;
alter table public.oficina_movimientos
  add column if not exists oficina_pago_id bigint references public.oficina_pagos(id) on delete restrict;
create index if not exists proyecto_fondos_oficina_pago on public.proyecto_fondos (oficina_pago_id) where oficina_pago_id is not null;
create index if not exists prestamos_oficina_pago on public.prestamos (oficina_pago_id) where oficina_pago_id is not null;
create index if not exists oficina_movimientos_oficina_pago on public.oficina_movimientos (oficina_pago_id) where oficina_pago_id is not null;

-- ── LOS CANDADOS ────────────────────────────────────────────────────────────
-- Valen para quien usa FOREMAN (el rol «authenticated»). El servidor y las
-- migraciones pasan: son los que restauran un respaldo o mudan un proyecto.
-- `foreman.oficina` lo prenden solo las funciones de pagar y de anular.

create or replace function public.oficina_cuida_lo_automatico() returns trigger
  language plpgsql set search_path = public as $$
declare fuera text[] := array['updated_at', 'lead_id', 'obra_id', 'presta_lead_id', 'recibe_lead_id'];
begin
  if current_user = 'authenticated' and old.oficina_pago_id is not null
     and coalesce(current_setting('foreman.oficina', true), '') <> 'si' then
    -- Al unir dos proyectos repetidos cambia el proyecto, y nada más.
    if tg_op = 'DELETE' or (to_jsonb(old) - fuera) is distinct from (to_jsonb(new) - fuera) then
      raise exception 'Esto lo anotó solo un pago de Oficina: para corregirlo, hay que anular ese pago en Oficina.';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['proyecto_fondos','prestamos','oficina_movimientos'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_de_oficina', t);
    execute format('create trigger %I before update or delete on public.%I for each row execute function public.oficina_cuida_lo_automatico()', t || '_de_oficina', t);
  end loop;
end $$;

create or replace function public.oficina_cuida_el_gasto() returns trigger
  language plpgsql set search_path = public as $$
begin
  if current_user <> 'authenticated' or coalesce(current_setting('foreman.oficina', true), '') = 'si' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if old.estado not in ('borrador', 'devuelto') then raise exception 'Un gasto que ya se pidió no se borra: se anula.'; end if;
    return old;
  end if;
  if tg_op = 'UPDATE' and old.estado in ('pagado', 'anulado') then
    raise exception 'Ese gasto ya está %: no se cambia.', old.estado;
  end if;
  if new.estado = 'pagado' or new.pago_id is not null then
    raise exception 'Un gasto se marca pagado al registrar su pago.';
  end if;
  if new.estado = 'aprobado' then
    if not public.oficina_aprueba() and (tg_op = 'INSERT' or old.estado <> 'aprobado'
       or (old.monto, old.origen, old.concepto) is distinct from (new.monto, new.origen, new.concepto)) then
      raise exception 'Un gasto de oficina lo aprueba el Director, y dice de dónde se paga.';
    end if;
    if coalesce(new.monto, 0) <= 0 or abs(public.oficina_suma_del_origen(new.origen) - new.monto) > 0.005 then
      raise exception 'Para aprobarlo hace falta el monto y decir de dónde se paga, entero.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists oficina_gastos_cuida on public.oficina_gastos;
create trigger oficina_gastos_cuida before insert or update or delete on public.oficina_gastos
  for each row execute function public.oficina_cuida_el_gasto();

create or replace function public.oficina_cuida_el_rol() returns trigger
  language plpgsql set search_path = public as $$
begin
  if current_user <> 'authenticated' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if old.estado = 'aprobado' then raise exception 'Un rol aprobado no se borra.'; end if;
    return old;
  end if;
  if new.estado = 'aprobado' and (tg_op = 'INSERT' or old.estado <> 'aprobado') then
    if not public.oficina_aprueba() then raise exception 'El rol lo aprueba el Director, y dice de dónde se paga cada sueldo.'; end if;
    if not exists (select 1 from public.oficina_rol_lineas l where l.rol_id = new.id and l.monto > 0)
       or exists (select 1 from public.oficina_rol_lineas l where l.rol_id = new.id and l.monto > 0
                  and abs(public.oficina_suma_del_origen(l.origen) - l.monto) > 0.005) then
      raise exception 'Falta decir de dónde se paga algún sueldo.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists oficina_roles_cuida on public.oficina_roles;
create trigger oficina_roles_cuida before insert or update or delete on public.oficina_roles
  for each row execute function public.oficina_cuida_el_rol();

create or replace function public.oficina_cuida_la_linea() returns trigger
  language plpgsql set search_path = public as $$
declare v_estado text;
begin
  if current_user <> 'authenticated' or coalesce(current_setting('foreman.oficina', true), '') = 'si' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op <> 'INSERT' and old.pago_id is not null then
    raise exception 'Ese sueldo ya está pagado: para corregirlo, primero se anula el pago.';
  end if;
  if tg_op <> 'DELETE' and new.pago_id is not null then
    raise exception 'Un sueldo se marca pagado al registrar su pago.';
  end if;
  select estado into v_estado from public.oficina_roles where id = case when tg_op = 'DELETE' then old.rol_id else new.rol_id end;
  -- Aprobado, no se toca: ni el monto ni de dónde sale. Para cambiarlo se vuelve
  -- a abrir, y se aprueba otra vez.
  if v_estado = 'aprobado' then
    raise exception 'El rol de ese mes ya está aprobado: para cambiarlo hay que volver a abrirlo.';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists oficina_rol_lineas_cuida on public.oficina_rol_lineas;
create trigger oficina_rol_lineas_cuida before insert or update or delete on public.oficina_rol_lineas
  for each row execute function public.oficina_cuida_la_linea();

-- ── PAGAR ───────────────────────────────────────────────────────────────────
-- Recibe { clase, gasto_id | rol_id + lineas, concepto, fecha, monto, forma_pago,
-- documento, archivo_url, archivo_nombre, quien_id, quien_nombre, fondos,
-- prestamos, movimientos }. Lo que hay que anotar lo calcula la pantalla, que es
-- la misma cuenta que muestra antes de pagar (src/modules/oficina/
-- repartoDeOficina.js); acá se comprueba que esté aprobado, que el monto sea el
-- de la base y que el costo repartido sume lo pagado.

create or replace function public.oficina_pagar(p jsonb) returns bigint
  language plpgsql security invoker set search_path = public as $$
declare
  v_pago bigint; v_total numeric; v_costo numeric; v_lineas bigint[]; v_cuantas int;
  v_gasto bigint; v_rol bigint; v_mes date; v_estado text;
begin
  if not oficina_puede() then raise exception 'Los pagos de Oficina los registra quien entra a Oficina.'; end if;
  if p ->> 'clase' = 'gasto' then
    select id, monto, estado into v_gasto, v_total, v_estado from oficina_gastos where id = (p ->> 'gasto_id')::bigint for update;
    if v_estado is distinct from 'aprobado' then raise exception 'Ese gasto no está aprobado, o ya se pagó.'; end if;
  elsif p ->> 'clase' = 'sueldos' then
    select id, mes, estado into v_rol, v_mes, v_estado from oficina_roles where id = (p ->> 'rol_id')::bigint for update;
    if v_estado is distinct from 'aprobado' then raise exception 'El rol de ese mes no está aprobado.'; end if;
    select array_agg(distinct x::bigint) into v_lineas from jsonb_array_elements_text(p -> 'lineas') x;
    perform 1 from oficina_rol_lineas where id = any(v_lineas) for update;
    select count(*), coalesce(sum(monto), 0) into v_cuantas, v_total
      from oficina_rol_lineas where id = any(v_lineas) and rol_id = v_rol and pago_id is null;
    if v_cuantas = 0 or v_cuantas is distinct from cardinality(v_lineas) then raise exception 'Alguno de esos sueldos ya se pagó.'; end if;
  else
    raise exception 'No se sabe qué se está pagando.';
  end if;

  if abs(v_total - (p ->> 'monto')::numeric) > 0.005 then
    raise exception 'El monto cambió mientras estaba abierto: volvé a entrar.';
  end if;
  select coalesce((select sum(-x.monto) from jsonb_to_recordset(p -> 'fondos') x(monto numeric)), 0)
       + coalesce((select sum(-x.monto) from jsonb_to_recordset(p -> 'movimientos') x(monto numeric)), 0) into v_costo;
  if abs(v_costo - v_total) > 0.005 then raise exception 'El costo repartido no suma lo que se paga.'; end if;

  perform set_config('foreman.oficina', 'si', true);
  insert into oficina_pagos (clase, rol_id, gasto_id, concepto, fecha, monto, forma_pago, documento, archivo_url, archivo_nombre, creado_por, creado_nombre)
  values (p ->> 'clase', v_rol, v_gasto, p ->> 'concepto', (p ->> 'fecha')::date, v_total, p ->> 'forma_pago', p ->> 'documento',
          p ->> 'archivo_url', p ->> 'archivo_nombre', (p ->> 'quien_id')::bigint, p ->> 'quien_nombre')
  returning id into v_pago;

  insert into proyecto_fondos (lead_id, fecha, clase, concepto, monto, forma_pago, documento, creado_por, creado_nombre, oficina_pago_id, oficina_mes)
  select x.lead_id, (p ->> 'fecha')::date, 'personal_oficina', p ->> 'concepto', x.monto, p ->> 'forma_pago', p ->> 'documento',
         (p ->> 'quien_id')::bigint, p ->> 'quien_nombre', v_pago, v_mes
    from jsonb_to_recordset(p -> 'fondos') x(lead_id bigint, monto numeric);

  insert into prestamos (fecha, monto, presta_lead_id, recibe_lead_id, presta_central, recibe_central, cuenta_salida_id,
                         concepto, forma_pago, documento, creado_por, creado_nombre, oficina_pago_id, oficina_mes)
  select (p ->> 'fecha')::date, x.monto, x.presta_lead_id, x.recibe_lead_id, x.presta_lead_id is null, x.recibe_lead_id is null,
         x.cuenta_salida_id, p ->> 'concepto', p ->> 'forma_pago', p ->> 'documento',
         (p ->> 'quien_id')::bigint, p ->> 'quien_nombre', v_pago, v_mes
    from jsonb_to_recordset(p -> 'prestamos') x(monto numeric, presta_lead_id bigint, recibe_lead_id bigint, cuenta_salida_id bigint);

  insert into oficina_movimientos (fecha, clase, concepto, monto, cuenta_id, forma_pago, documento, creado_por, creado_nombre, oficina_pago_id)
  select (p ->> 'fecha')::date, case when p ->> 'clase' = 'gasto' then 'gasto_oficina' else 'sueldos_oficina' end, p ->> 'concepto',
         x.monto, x.cuenta_id, p ->> 'forma_pago', p ->> 'documento', (p ->> 'quien_id')::bigint, p ->> 'quien_nombre', v_pago
    from jsonb_to_recordset(p -> 'movimientos') x(monto numeric, cuenta_id bigint);

  if v_gasto is not null then update oficina_gastos set estado = 'pagado', pago_id = v_pago where id = v_gasto;
  else update oficina_rol_lineas set pago_id = v_pago where id = any(v_lineas); end if;
  perform set_config('foreman.oficina', '', true);
  return v_pago;
end $$;

-- ── ANULAR UN PAGO ──────────────────────────────────────────────────────────
-- Salen su gasto en las cajas, sus préstamos y su movimiento de la central. Lo
-- pagado vuelve a quedar aprobado y sin pagar.

create or replace function public.oficina_anular_pago(p_pago bigint, p_quien bigint, p_nombre text) returns void
  language plpgsql security invoker set search_path = public as $$
begin
  if not oficina_puede() then raise exception 'Los pagos de Oficina los anula quien entra a Oficina.'; end if;
  perform 1 from oficina_pagos where id = p_pago and anulado_at is null for update;
  if not found then raise exception 'Ese pago ya está anulado.'; end if;
  if exists (select 1 from prestamo_devoluciones d join prestamos p on p.id = d.prestamo_id where p.oficina_pago_id = p_pago) then
    raise exception 'Un préstamo de este pago ya tiene abonos: borralos primero, en Préstamos.';
  end if;
  perform set_config('foreman.oficina', 'si', true);
  delete from proyecto_fondos where oficina_pago_id = p_pago;
  delete from prestamos where oficina_pago_id = p_pago;
  delete from oficina_movimientos where oficina_pago_id = p_pago;
  update oficina_gastos set estado = 'aprobado', pago_id = null where pago_id = p_pago;
  update oficina_rol_lineas set pago_id = null where pago_id = p_pago;
  update oficina_pagos set anulado_at = now(), anulado_por = p_quien, anulado_nombre = p_nombre where id = p_pago;
  perform set_config('foreman.oficina', '', true);
end $$;

revoke all on function public.oficina_pagar(jsonb), public.oficina_anular_pago(bigint, bigint, text) from public, anon;
grant execute on function public.oficina_pagar(jsonb), public.oficina_anular_pago(bigint, bigint, text) to authenticated, service_role;

-- ── AL UNIR DOS PROYECTOS REPETIDOS ─────────────────────────────────────────
-- El % de cada persona y de dónde se paga guardan el proyecto adentro de un
-- jsonb: esto los muda al que se queda (src/lib/fusionarLead.js, que lo llama
-- ANTES de mover nada). Corre como dueña de las tablas para poder ver si hay algo
-- que mudar; si lo hay y quien une no entra a Oficina, no une: lo dice.

create or replace function public.oficina_con_otro_lead(j jsonb, p_de bigint, p_a bigint) returns jsonb
  language sql immutable as $$
  select coalesce(jsonb_agg(case when (e ->> 'lead_id')::bigint = p_de then jsonb_set(e, '{lead_id}', to_jsonb(p_a)) else e end order by n), '[]'::jsonb)
    from jsonb_array_elements(j) with ordinality t(e, n);
$$;

create or replace function public.oficina_mudar_proyecto(p_de bigint, p_a bigint) returns void
  language plpgsql security definer set search_path = public as $$
declare v_que jsonb := jsonb_build_array(jsonb_build_object('lead_id', p_de));
begin
  if not exists (select 1 from oficina_empleados where dedicacion @> v_que)
     and not exists (select 1 from oficina_rol_lineas where dedicacion @> v_que or origen @> v_que)
     and not exists (select 1 from oficina_gastos where origen @> v_que) then
    return;
  end if;
  if not oficina_puede() then raise exception 'Ese proyecto tiene sueldos o gastos de Oficina: lo une quien entra a Oficina.'; end if;
  if not exists (select 1 from leads where id = p_a) then raise exception 'No existe el proyecto que se queda.'; end if;
  update oficina_empleados set dedicacion = oficina_con_otro_lead(dedicacion, p_de, p_a) where dedicacion @> v_que;
  update oficina_rol_lineas set dedicacion = oficina_con_otro_lead(dedicacion, p_de, p_a), origen = oficina_con_otro_lead(origen, p_de, p_a)
   where dedicacion @> v_que or origen @> v_que;
  update oficina_gastos set origen = oficina_con_otro_lead(origen, p_de, p_a) where origen @> v_que;
end $$;
revoke all on function public.oficina_mudar_proyecto(bigint, bigint) from public, anon;
grant execute on function public.oficina_mudar_proyecto(bigint, bigint) to authenticated, service_role;

comment on table public.oficina_empleados is 'La gente de la oficina: su sueldo y qué % de su tiempo va a cada proyecto. Lo que falta para 100 es oficina.';
comment on table public.oficina_roles is 'El rol de sueldos de oficina de cada mes. Lo aprueba el Director.';
comment on table public.oficina_rol_lineas is 'Cada persona en el rol de un mes: cuánto, a quién le corresponde el costo (dedicacion) y de dónde se paga (origen).';
comment on table public.oficina_gastos is 'Los gastos generales de la oficina. Los pide la administración; el Director los aprueba y dice de dónde se pagan. El costo es siempre de la oficina.';
comment on table public.oficina_pagos is 'Cada pago de un gasto o de sueldos. Sus filas en la caja de los proyectos, en los préstamos y en la central llevan su número.';
comment on column public.proyecto_fondos.oficina_pago_id is 'Lo anotó solo un pago de Oficina: no se corrige ni se borra suelto.';
comment on column public.prestamos.oficina_pago_id is 'Lo anotó solo un pago de Oficina: se abona como cualquiera, pero no se corrige ni se borra suelto.';
