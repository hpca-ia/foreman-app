-- 224 · Cuentas por pagar: lo que quedó debiéndose de proyectos que ya cerraron.
--
-- Hernán, 14/12/2026: «Hay pagos pendientes de proyectos antiguos que se quedan
-- rezagados o a crédito, ya están fuera de proyectos cerrados, pero se deben
-- llenar y poder saber esos saldos, ingresados manualmente o trasladados de
-- proyectos activos ya cerrando. Son gastos que poco a poco se van pagando».
--
-- QUIÉN LA ASUME: HCARQ. Se le preguntó si el proyecto le queda debiendo a HCARQ
-- lo que esta paga, y contestó que no. Por eso un abono es un gasto de la oficina
-- como cualquier otro (223): lo aprueba el Director, dice de dónde se paga, y se
-- anota con `oficina_pagar`. No hay un camino de pago nuevo.
--
-- EL SALDO NO SE GUARDA: es el monto menos los abonos pagados.
--
-- LO TRASLADADO SALE DEL PROYECTO SIN QUE PAREZCA PAGADO. El documento se queda en
-- el control con su total: la obra costó eso. `obra_facturas.a_oficina` dice cuánto
-- de lo que faltaba pagar pasó a Oficina, y el saldo del proyecto lo descuenta. No
-- se inventa un pago: de la caja del proyecto no salió plata.
--
-- No cambia ningún dato existente. Se puede correr más de una vez.

create table if not exists public.oficina_deudas (
  id              bigserial primary key,
  acreedor        text not null default '',            -- a quién se le debe; puede faltar mientras se llena
  ruc             text,
  proyecto        text,                                -- de qué proyecto quedó, como se lo nombre
  lead_id         bigint references public.leads(id) on delete set null,  -- si vino de uno de FOREMAN
  concepto        text,
  numero          text,                                -- el de la factura
  fecha           date,                                -- desde cuándo se debe
  vence           date,                                -- si hay un plazo acordado
  monto           numeric(14,2),                       -- lo que se debía al cargarla
  nota            text,
  papeles         jsonb not null default '[]'::jsonb,  -- [{ ruta, nombre }]
  factura_id      bigint references public.obra_facturas(id) on delete set null,  -- el documento del que se trasladó
  traido          numeric(14,2),                       -- cuánto se le descontó a ese documento
  creado_por      bigint,
  creado_nombre   text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  anulada_at      timestamptz,
  anulada_por     bigint,
  anulada_nombre  text,
  anulada_nota    text,
  constraint oficina_deudas_monto check (monto is null or monto > 0),
  constraint oficina_deudas_papeles check (jsonb_typeof(papeles) = 'array')
);
create index if not exists oficina_deudas_factura on public.oficina_deudas (factura_id) where factura_id is not null;
create index if not exists oficina_deudas_lead on public.oficina_deudas (lead_id) where lead_id is not null;

drop trigger if exists oficina_deudas_tocar on public.oficina_deudas;
create trigger oficina_deudas_tocar before update on public.oficina_deudas for each row execute function public.compras_tocar();
alter table public.oficina_deudas enable row level security;
drop policy if exists "la oficina" on public.oficina_deudas;
create policy "la oficina" on public.oficina_deudas for all to authenticated
  using ((select public.oficina_puede())) with check ((select public.oficina_puede()));

-- Un abono es un gasto de la oficina que dice de qué deuda es.
alter table public.oficina_gastos
  add column if not exists deuda_id bigint references public.oficina_deudas(id) on delete restrict;
create index if not exists oficina_gastos_deuda on public.oficina_gastos (deuda_id) where deuda_id is not null;

alter table public.obra_facturas add column if not exists a_oficina numeric(14,2) not null default 0;
do $$ begin
  alter table public.obra_facturas drop constraint if exists obra_facturas_a_oficina;
  alter table public.obra_facturas add constraint obra_facturas_a_oficina check (a_oficina >= 0);
end $$;

-- ── LOS CANDADOS ────────────────────────────────────────────────────────────
-- Como en la 223: valen para quien usa FOREMAN, y `foreman.oficina` lo prenden
-- solo las funciones que hacen las dos cosas juntas.

-- Lo que ya no se puede volver a pedir de una deuda: lo pedido, lo aprobado y lo pagado.
create or replace function public.oficina_abonado(p_deuda bigint, p_menos bigint default null) returns numeric
  language sql stable set search_path = public as $$
  select coalesce(sum(monto), 0) from oficina_gastos
   where deuda_id = p_deuda and estado in ('pedido', 'aprobado', 'pagado') and id is distinct from p_menos;
$$;

create or replace function public.oficina_cuida_la_deuda() returns trigger
  language plpgsql set search_path = public as $$
declare v_abonado numeric;
begin
  if current_user <> 'authenticated' or coalesce(current_setting('foreman.oficina', true), '') = 'si' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.factura_id is not null or new.traido is not null then
      raise exception 'Una deuda de un proyecto se trae con «Traer de un proyecto»: así sale de ahí al mismo tiempo.';
    end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if old.factura_id is not null and old.anulada_at is null then raise exception 'Esta deuda vino de un proyecto: no se borra, se devuelve al proyecto.'; end if;
    return old;
  end if;
  if (old.factura_id, old.traido) is distinct from (new.factura_id, new.traido) then
    raise exception 'De qué documento vino una deuda no se cambia.';
  end if;
  if new.anulada_at is not null and old.anulada_at is null and old.factura_id is not null then
    raise exception 'Esta deuda vino de un proyecto: se devuelve al proyecto, no se anula.';
  end if;
  v_abonado := oficina_abonado(old.id);
  if new.anulada_at is not null and old.anulada_at is null and v_abonado > 0 then
    raise exception 'Esta deuda tiene abonos: primero hay que anularlos.';
  end if;
  if v_abonado > 0 and coalesce(new.monto, 0) < v_abonado - 0.005 then
    raise exception 'De esta deuda ya hay $% entre pagado, aprobado y pedido: el monto no puede ser menor.', v_abonado;
  end if;
  return new;
end $$;
drop trigger if exists oficina_deudas_cuida on public.oficina_deudas;
create trigger oficina_deudas_cuida before insert or update or delete on public.oficina_deudas
  for each row execute function public.oficina_cuida_la_deuda();

-- No se abona más de lo que se debe, aunque se pida desde dos pantallas a la vez.
create or replace function public.oficina_cuida_el_abono() returns trigger
  language plpgsql set search_path = public as $$
declare v_monto numeric; v_anulada timestamptz; v_queda numeric;
begin
  if current_user <> 'authenticated' or coalesce(current_setting('foreman.oficina', true), '') = 'si' then return new; end if;
  if tg_op = 'UPDATE' and new.deuda_id is distinct from old.deuda_id then raise exception 'Un abono no se cambia de deuda.'; end if;
  if new.deuda_id is null or new.estado not in ('pedido', 'aprobado') then return new; end if;
  select monto, anulada_at into v_monto, v_anulada from oficina_deudas where id = new.deuda_id for update;
  if v_anulada is not null then raise exception 'Esa deuda ya no está en Cuentas por pagar.'; end if;
  if v_monto is null then raise exception 'Falta cuánto se debe: se completa antes de abonar.'; end if;
  v_queda := v_monto - oficina_abonado(new.deuda_id, new.id);
  if coalesce(new.monto, 0) > v_queda + 0.005 then
    raise exception 'De esa deuda quedan $% sin abonar ni pedir: no se puede abonar más que eso.', greatest(v_queda, 0);
  end if;
  return new;
end $$;
drop trigger if exists oficina_gastos_abono on public.oficina_gastos;
create trigger oficina_gastos_abono before insert or update on public.oficina_gastos
  for each row execute function public.oficina_cuida_el_abono();

-- Lo que pasó a Oficina lo mueven solo las dos funciones de abajo. Y un documento
-- con una parte allá no se borra ni se anula suelto: la deuda quedaría huérfana.
create or replace function public.oficina_cuida_lo_trasladado() returns trigger
  language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated' and coalesce(current_setting('foreman.oficina', true), '') <> 'si' then
    if tg_op = 'INSERT' then
      new.a_oficina := 0;
    elsif tg_op = 'DELETE' then
      if old.a_oficina > 0 then
        raise exception 'El saldo de este documento pasó a Oficina, a «Cuentas por pagar». Para borrarlo, primero hay que devolverlo al proyecto desde ahí.';
      end if;
    elsif new.a_oficina is distinct from old.a_oficina then
      raise exception 'Lo que pasó a Oficina se cambia desde Oficina, en «Cuentas por pagar».';
    elsif old.a_oficina > 0 and old.anulada_at is null and new.anulada_at is not null then
      raise exception 'El saldo de este documento pasó a Oficina, a «Cuentas por pagar». Para anularlo, primero hay que devolverlo al proyecto desde ahí.';
    elsif new.total < old.total and new.total < old.a_oficina - 0.005 then
      raise exception 'De este documento pasaron $% a Oficina, a «Cuentas por pagar»: el total no puede ser menor. Primero hay que devolverlo al proyecto desde ahí.', old.a_oficina;
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists obra_facturas_a_oficina_cuida on public.obra_facturas;
create trigger obra_facturas_a_oficina_cuida before insert or update or delete on public.obra_facturas
  for each row execute function public.oficina_cuida_lo_trasladado();

-- ── TRAER DE UN PROYECTO, Y DEVOLVER ────────────────────────────────────────
-- Recibe { docs: [{ factura_id, monto }], quien_id, quien_nombre }. El monto es el
-- saldo que la persona vio: si cambió mientras tanto, no se trae ninguno.

create or replace function public.oficina_traer_deudas(p jsonb) returns int
  language plpgsql security invoker set search_path = public as $$
declare x record; f record; v_saldo numeric; v_lead bigint; v_proyecto text; v_cuantas int := 0;
begin
  if not oficina_puede() then raise exception 'Las cuentas por pagar las lleva quien entra a Oficina.'; end if;
  perform set_config('foreman.oficina', 'si', true);
  for x in select * from jsonb_to_recordset(p -> 'docs') d(factura_id bigint, monto numeric) order by 1 loop
    select * into f from obra_facturas where id = x.factura_id for update;
    if not found or f.anulada_at is not null then raise exception 'Uno de esos documentos ya no está en el proyecto: volvé a entrar.'; end if;
    if f.clase in ('proforma', 'nota_credito') or f.total <= 0 then raise exception 'Una proforma o una nota de crédito no es una deuda.'; end if;
    select round(f.total - f.a_oficina - coalesce(sum(monto), 0), 2) into v_saldo from obra_pagos where factura_id = f.id;
    if v_saldo <= 0.005 or abs(v_saldo - coalesce(x.monto, 0)) > 0.005 then
      raise exception 'El saldo de % cambió mientras estaba abierto: volvé a entrar.', coalesce(nullif(btrim(f.razon_social), ''), 'un documento');
    end if;
    select o.lead_id, coalesce(nullif(btrim(l.nombre), ''), o.nombre) into v_lead, v_proyecto
      from obras o left join leads l on l.id = o.lead_id where o.id = f.obra_id;
    insert into oficina_deudas (acreedor, ruc, proyecto, lead_id, concepto, numero, fecha, monto, papeles, factura_id, traido, creado_por, creado_nombre)
    values (coalesce(btrim(f.razon_social), ''), nullif(btrim(f.ruc), ''), v_proyecto, v_lead, nullif(btrim(f.detalle), ''), nullif(btrim(f.numero_factura), ''),
            f.fecha, v_saldo,
            case when f.archivo_url is null then '[]'::jsonb
                 else jsonb_build_array(jsonb_build_object('ruta', f.archivo_url, 'nombre', coalesce(f.archivo_nombre, 'Documento'))) end,
            f.id, v_saldo, (p ->> 'quien_id')::bigint, p ->> 'quien_nombre');
    update obra_facturas set a_oficina = a_oficina + v_saldo where id = f.id;
    v_cuantas := v_cuantas + 1;
  end loop;
  perform set_config('foreman.oficina', '', true);
  if v_cuantas = 0 then raise exception 'No se eligió ninguna deuda.'; end if;
  return v_cuantas;
end $$;

create or replace function public.oficina_devolver_deuda(p_deuda bigint, p_quien bigint, p_nombre text) returns void
  language plpgsql security invoker set search_path = public as $$
declare d record;
begin
  if not oficina_puede() then raise exception 'Las cuentas por pagar las lleva quien entra a Oficina.'; end if;
  select * into d from oficina_deudas where id = p_deuda for update;
  if not found or d.anulada_at is not null then raise exception 'Esa deuda ya no está en Cuentas por pagar.'; end if;
  if d.factura_id is null then raise exception 'Esa deuda no vino de un proyecto de FOREMAN.'; end if;
  if oficina_abonado(p_deuda) > 0 then raise exception 'Esta deuda ya tiene abonos: primero hay que anularlos.'; end if;
  perform set_config('foreman.oficina', 'si', true);
  update obra_facturas set a_oficina = greatest(0, a_oficina - coalesce(d.traido, 0)) where id = d.factura_id;
  -- Un abono a medio llenar no puede quedar esperando por una deuda que ya no está.
  update oficina_gastos set estado = 'anulado' where deuda_id = p_deuda and estado in ('borrador', 'devuelto');
  update oficina_deudas set anulada_at = now(), anulada_por = p_quien, anulada_nombre = p_nombre, anulada_nota = 'Se devolvió al proyecto' where id = p_deuda;
  perform set_config('foreman.oficina', '', true);
end $$;

revoke all on function public.oficina_abonado(bigint, bigint), public.oficina_traer_deudas(jsonb), public.oficina_devolver_deuda(bigint, bigint, text) from public, anon;
grant execute on function public.oficina_abonado(bigint, bigint), public.oficina_traer_deudas(jsonb), public.oficina_devolver_deuda(bigint, bigint, text) to authenticated, service_role;

comment on table public.oficina_deudas is 'Cuentas por pagar: lo que quedó debiéndose de proyectos cerrados. La asume HCARQ. Su saldo es el monto menos los abonos pagados (oficina_gastos.deuda_id).';
comment on column public.obra_facturas.a_oficina is 'Cuánto del saldo de este documento pasó a Oficina (Cuentas por pagar). El proyecto deja de deberlo; no es un pago.';
