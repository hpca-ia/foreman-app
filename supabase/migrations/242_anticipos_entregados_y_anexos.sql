-- 242 · Liquidaciones: los anticipos que de verdad se entregaron, y los anexos
--       de la planilla.
--
-- Hernán, 28/12/2026: «en las planillas, cuando se pone el contratista quiero
-- poder también que se traigan los anticipos realizados: los pagos realizados
-- desde ODC o desde caja chica o que estén en el control. Ahora, puede que se
-- hayan hecho anticipos a otro nombre… poder también llenar manualmente de ser
-- necesario. También en las planillas incluir anexos, dibujos, facturas, etc.,
-- que justifiquen lo que se está cobrando o cualquier reducción».
-- Cómo se descuentan: «lo elijo en cada contrato».
--
-- HASTA ACÁ (237) el anticipo era una cuenta: el % del contrato, se hubiera
-- pagado o no, y un solo pago escrito a mano en el contrato.
--
-- AHORA el anticipo es lo que se le entregó: una lista (liq_anticipos) con los
-- pagos traídos del control de la obra, de la caja chica y de las órdenes de
-- compra, más los escritos a mano. Cada pago entra una sola vez, en un solo
-- contrato, y el que no es de ese contrato se quita con un toque (queda
-- anotado como quitado, para no volver a ofrecerlo).
--
-- CÓMO SE DESCUENTA lo dice cada contrato, con la casilla que ya tenía:
--   anticipo_pct vacío   todo lo entregado se resta en la planilla que sigue;
--                        si es más que la planilla, lo que sobra pasa a la otra.
--   anticipo_pct = N     cada planilla resta el N % de lo que liquida, hasta
--                        agotar lo entregado.
-- La planilla final resta todo lo que quede.
--
-- UNA PLANILLA ENVIADA NO CAMBIA: al enviarla, los anticipos que descuenta
-- quedan atados a ella (planilla_id). El que se carga después va a la siguiente.
--
-- LOS ANEXOS: cada archivo de la planilla lleva una nota que dice para qué es,
-- y puede ser un papel que ya está en el control (factura_id): no se sube de
-- nuevo ni se borra del control al quitarlo de la planilla.
--
-- Lo que devuelven liq_cuentas, liq_planilla y liq_contrato conserva sus
-- nombres: lo usa también el enlace del Externo (527). `anticipo_total` pasa a
-- ser lo entregado, y anticipo_pagado / anticipo_fecha del contrato se
-- mantienen al día con la lista.
--
-- Números menores a 500: es de ADMIN. Se puede correr más de una vez.

-- ── 1. Los anticipos entregados ─────────────────────────────────────────────

create table if not exists public.liq_anticipos (
  id                bigserial primary key,
  contrato_id       bigint not null references public.liq_contratos(id) on delete cascade,
  -- De dónde salió. Las referencias no llevan llave foránea a propósito: si el
  -- pago se borra allá, acá queda y se avisa (liq_anticipo_aviso).
  origen            text   not null default 'manual',
  pago_id           bigint,   -- obra_pagos
  factura_id        bigint,   -- obra_facturas: el papel de ese pago
  caja_gasto_id     bigint,   -- cajas_gastos, cuando todavía no está en el control
  solicitud_id      bigint,   -- compras_solicitudes, pagada sin papel en el control
  de_donde          text,     -- cómo se dice: «Control», «Caja chica», «ODC12»
  tr                bigint,
  fecha             date,
  monto             numeric(14,2) not null default 0,
  a_nombre_de       text,
  detalle           text,     -- lo que decía el pago
  nota              text,     -- lo que escribe la oficina
  archivo_path      text,     -- el papel de uno escrito a mano
  archivo_nombre    text,
  -- La planilla que lo descuenta: se pone al enviarla. Vacío: todavía en ninguna.
  planilla_id       bigint references public.liq_planillas(id) on delete set null,
  -- Quitado de este contrato: no cuenta y no se vuelve a ofrecer.
  descartado_at     timestamptz,
  descartado_nombre text,
  creado_por        bigint,
  creado_nombre     text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint liq_anticipos_origen check (origen in ('control', 'caja', 'orden', 'manual')),
  constraint liq_anticipos_monto  check (monto >= 0),
  constraint liq_anticipos_de_uno check (
    (origen = 'control') = (pago_id is not null)
    and (origen = 'caja') = (caja_gasto_id is not null)
    and (origen = 'orden') = (solicitud_id is not null))
);
create index if not exists liq_anticipos_contrato on public.liq_anticipos (contrato_id);
create index if not exists liq_anticipos_planilla on public.liq_anticipos (planilla_id);
-- En un contrato, cada pago una sola vez…
create unique index if not exists liq_anticipos_pago_del_contrato  on public.liq_anticipos (contrato_id, pago_id) where pago_id is not null;
create unique index if not exists liq_anticipos_gasto_del_contrato on public.liq_anticipos (contrato_id, caja_gasto_id) where caja_gasto_id is not null;
create unique index if not exists liq_anticipos_orden_del_contrato on public.liq_anticipos (contrato_id, solicitud_id) where solicitud_id is not null;
-- …y en un solo contrato.
create unique index if not exists liq_anticipos_un_pago  on public.liq_anticipos (pago_id) where pago_id is not null and descartado_at is null;
create unique index if not exists liq_anticipos_un_gasto on public.liq_anticipos (caja_gasto_id) where caja_gasto_id is not null and descartado_at is null;
create unique index if not exists liq_anticipos_una_orden on public.liq_anticipos (solicitud_id) where solicitud_id is not null and descartado_at is null;

-- Se leen con el permiso del módulo; los escriben solo las funciones de abajo.
alter table public.liq_anticipos enable row level security;
drop policy if exists "liquidaciones" on public.liq_anticipos;
create policy "liquidaciones" on public.liq_anticipos for select to authenticated using ((select public.liquidaciones_puede()));
drop trigger if exists liq_anticipos_tocar on public.liq_anticipos;
create trigger liq_anticipos_tocar before update on public.liq_anticipos
  for each row execute function public.compras_tocar();

comment on table public.liq_anticipos is
  'Los anticipos entregados a un contratista: pagos del control, de la caja chica o de una orden de compra, o escritos a mano (242). Las planillas los descuentan según anticipo_pct del contrato.';

-- ── 2. Los anexos ───────────────────────────────────────────────────────────

alter table public.liq_archivos add column if not exists nota text;
-- Un papel que ya está en el control: sin llave foránea, para que borrar una
-- TR no choque con las reglas de una planilla enviada.
alter table public.liq_archivos add column if not exists factura_id bigint;
alter table public.liq_archivos add column if not exists tr bigint;

-- El papel del control tiene que ser de la obra del contrato; su ruta la pone
-- la base, no la pantalla. Y el archivo de un anexo no se cambia por otro.
create or replace function public.liq_archivo_del_control() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  f record;
  v_obra bigint;
begin
  if tg_op = 'UPDATE' then
    if new.factura_id is distinct from old.factura_id or new.storage_path is distinct from old.storage_path
       or new.tr is distinct from old.tr then
      raise exception 'El archivo de un anexo no se cambia: quitá el anexo y poné el otro.';
    end if;
    return new;
  end if;
  if new.factura_id is null then new.tr := null; return new; end if;
  select k.obra_id into v_obra from public.liq_contratos k
   where k.id = coalesce(new.contrato_id, (select p.contrato_id from public.liq_planillas p where p.id = new.planilla_id));
  select x.tr, x.archivo_url, x.archivo_nombre into f
    from public.obra_facturas x where x.id = new.factura_id and x.obra_id = v_obra and x.anulada_at is null;
  if not found then raise exception 'Ese papel no es del control de esta obra, o está anulado.'; end if;
  if nullif(btrim(coalesce(f.archivo_url, '')), '') is null then raise exception 'Esa TR no tiene su papel cargado en el control.'; end if;
  new.storage_path := f.archivo_url;
  new.tr := f.tr;
  if nullif(btrim(coalesce(new.nombre, '')), '') is null then
    new.nombre := coalesce(nullif(btrim(f.archivo_nombre), ''), 'Papel del control');
  end if;
  return new;
end $$;
drop trigger if exists liq_archivos_del_control on public.liq_archivos;
create trigger liq_archivos_del_control before insert or update on public.liq_archivos
  for each row execute function public.liq_archivo_del_control();

-- Un archivo como lo lee la pantalla. El papel del control se abre por la ruta
-- que tiene hoy allá.
create or replace function public.liq_archivo_json(a public.liq_archivos) returns jsonb
  language sql stable as $$
  select jsonb_build_object('id', (a).id, 'nombre', (a).nombre, 'nota', (a).nota, 'factura_id', (a).factura_id, 'tr', (a).tr,
    'storage_path', coalesce((select nullif(btrim(f.archivo_url), '') from public.obra_facturas f where f.id = (a).factura_id), (a).storage_path));
$$;

create or replace function public.liq_anotar_cambios() returns trigger
  language plpgsql security definer set search_path = public as $$
declare v_contrato bigint;
begin
  select p.contrato_id into v_contrato from public.liq_planillas p where p.id = new.planilla_id;
  if tg_table_name = 'liq_archivos' then
    if new.planilla_id is not null then
      perform public.liq_anota(v_contrato, new.planilla_id, 'archivo',
        case when new.factura_id is not null then format('tomó del control «%s»%s', new.nombre, case when new.linea_id is null then '' else ', como respaldo' end)
             when new.linea_id is null then format('subió «%s»', new.nombre)
             else format('subió el respaldo «%s»', new.nombre) end);
    end if;
  elsif new.tipo = 'adicional' then
    perform public.liq_anota(v_contrato, new.planilla_id, 'adicional', 'agregó un trabajo adicional');
  elsif new.tipo = 'descuento' then
    perform public.liq_anota(v_contrato, new.planilla_id, 'descuento', 'agregó un descuento del período');
  end if;
  return new;
end $$;

-- ── 3. Los pagos del proyecto ───────────────────────────────────────────────

-- Un nombre sin tildes, signos ni espacios de más, para comparar.
create or replace function public.liq_nombre_limpio(p_texto text) returns text
  language sql immutable as $$
  select btrim(regexp_replace(translate(upper(coalesce(p_texto, '')), 'ÁÉÍÓÚÜÀÈÌÒÙ', 'AEIOUUAEIOU'), '[^A-Z0-9Ñ]+', ' ', 'g'));
$$;

-- ¿Es la misma persona? El RUC de una persona es su cédula más 001.
create or replace function public.liq_mismo_ruc(p_uno text, p_otro text) returns boolean
  language sql immutable as $$
  select length(x.uno) >= 10 and length(x.otro) >= 10
     and (x.uno = x.otro or x.uno = x.otro || '001' or x.otro = x.uno || '001')
    from (select regexp_replace(coalesce(p_uno, ''), '\D', '', 'g') as uno, regexp_replace(coalesce(p_otro, ''), '\D', '', 'g') as otro) x;
$$;

-- Todo lo pagado en una obra, cada pago una vez:
--   1. lo pagado en el control (ahí están también los pagos de las órdenes de
--      compra y la caja chica que ya entró), menos las notas de crédito y el
--      pago de una planilla de liquidación, que no es un anticipo;
--   2. los gastos de caja chica que todavía no están en el control;
--   3. las órdenes de compra pagadas sin papel en el control.
create or replace function public.liq_pagos_del_proyecto(p_obra bigint)
returns table (clave text, origen text, pago_id bigint, factura_id bigint, caja_gasto_id bigint, solicitud_id bigint,
  de_donde text, tr bigint, fecha date, monto numeric, a_nombre_de text, ruc text, detalle text)
language sql stable security definer set search_path = public as $$
  select 'pago:' || pg.id, 'control', pg.id, f.id, null::bigint, null::bigint,
         case when f.caja_gasto_id is not null then 'Caja chica'
              when s.id is not null then 'ODC' || s.id
              else 'Control' end,
         f.tr, coalesce(pg.fecha, f.fecha), round(pg.monto, 2), f.razon_social, f.ruc,
         nullif(concat_ws(' · ', nullif(btrim(f.numero_factura), ''), nullif(btrim(f.detalle), '')), '')
    from public.obra_pagos pg
    join public.obra_facturas f on f.id = pg.factura_id
    left join lateral (select o.id from public.compras_solicitudes o where o.factura_id = f.id order by o.id limit 1) s on true
   where f.obra_id = p_obra and f.anulada_at is null and coalesce(f.clase, '') <> 'nota_credito'
     and pg.nota_credito_id is null and coalesce(pg.forma, '') <> 'nota de crédito'
     and not exists (select 1 from public.liq_planillas lp where lp.pago_factura_id = f.id)
  union all
  select 'caja:' || g.id, 'caja', null, null, g.id, null, 'Caja chica', g.tr, g.fecha, round(g.monto, 2), g.proveedor, g.ruc,
         nullif(concat_ws(' · ', nullif(btrim(g.numero_factura), ''), nullif(btrim(g.descripcion), '')), '')
    from public.cajas_gastos g
    join public.cajas_chicas c on c.id = g.caja_id
   where c.obra_id = p_obra and g.obra_factura_id is null and g.devuelto_at is null
     and coalesce(g.estado, '') <> 'devuelto' and coalesce(g.monto, 0) > 0
  union all
  select 'orden:' || o.id, 'orden', null, null, null, o.id, 'ODC' || o.id, o.tr, o.pagado_at::date, round(o.pagado_monto, 2),
         o.proveedor, null, nullif(btrim(o.descripcion), '')
    from public.compras_solicitudes o
   where o.obra_id = p_obra and o.factura_id is null and coalesce(o.pagado_monto, 0) > 0;
$$;

-- Esos pagos, vistos desde un contrato: si son de su contratista, si ya están
-- en su lista, si los quitaron, o si los tiene otro contrato.
create or replace function public.liq_pagos_con_estado(p_contrato bigint)
returns table (clave text, origen text, pago_id bigint, factura_id bigint, caja_gasto_id bigint, solicitud_id bigint,
  de_donde text, tr bigint, fecha date, monto numeric, a_nombre_de text, ruc text, detalle text,
  coincide boolean, anticipo_id bigint, tomado boolean, descartado boolean, en_otro text)
language sql stable security definer set search_path = public as $$
  select x.clave, x.origen, x.pago_id, x.factura_id, x.caja_gasto_id, x.solicitud_id,
         x.de_donde, x.tr, x.fecha, x.monto, x.a_nombre_de, x.ruc, x.detalle,
         public.liq_mismo_ruc(x.ruc, k.proveedor_ruc)
           or (public.liq_nombre_limpio(x.a_nombre_de) <> '' and public.liq_nombre_limpio(x.a_nombre_de) = public.liq_nombre_limpio(k.proveedor_nombre)),
         mio.id, mio.id is not null and mio.descartado_at is null, mio.descartado_at is not null, otro.codigo
    from public.liq_contratos k
    cross join lateral public.liq_pagos_del_proyecto(k.obra_id) x
    -- El mismo pago puede haberse tomado antes de que su papel entrara al
    -- control: entonces figura por su gasto de caja o por su orden.
    left join lateral (
      select a.id, a.descartado_at from public.liq_anticipos a
       where a.contrato_id = k.id and (a.pago_id = x.pago_id or a.caja_gasto_id = x.caja_gasto_id or a.solicitud_id = x.solicitud_id
          or (x.factura_id is not null and a.caja_gasto_id = (select f.caja_gasto_id from public.obra_facturas f where f.id = x.factura_id))
          or (x.factura_id is not null and exists (select 1 from public.compras_solicitudes o where o.factura_id = x.factura_id and o.id = a.solicitud_id)))
       order by a.descartado_at nulls first, a.id limit 1) mio on true
    left join lateral (
      select k2.codigo from public.liq_anticipos a join public.liq_contratos k2 on k2.id = a.contrato_id
       where a.contrato_id <> k.id and a.descartado_at is null and (a.pago_id = x.pago_id or a.caja_gasto_id = x.caja_gasto_id or a.solicitud_id = x.solicitud_id
          or (x.factura_id is not null and a.caja_gasto_id = (select f.caja_gasto_id from public.obra_facturas f where f.id = x.factura_id))
          or (x.factura_id is not null and exists (select 1 from public.compras_solicitudes o where o.factura_id = x.factura_id and o.id = a.solicitud_id)))
       order by a.id limit 1) otro on true
   where k.id = p_contrato;
$$;

-- Lo que ve la oficina. Sin buscar nada: los pagos a nombre del contratista
-- (por su RUC o su nombre). Buscando: cualquier pago del proyecto, para los
-- anticipos que salieron a otro nombre.
create or replace function public.liq_pagos_del_contratista(p_contrato bigint, p_busca text default null)
returns table (clave text, origen text, de_donde text, tr bigint, fecha date, monto numeric, a_nombre_de text, ruc text, detalle text,
  coincide boolean, tomado boolean, descartado boolean, en_otro text)
language plpgsql stable security definer set search_path = public as $$
declare
  v_busca text := public.liq_nombre_limpio(p_busca);
  -- Un número solo se busca como TR, como monto o como RUC.
  v_numeros text := case when coalesce(p_busca, '') ~ '[[:alpha:]]' then '' else regexp_replace(coalesce(p_busca, ''), '\D', '', 'g') end;
begin
  if not public.liquidaciones_puede('liquidaciones.aprobar') then raise exception 'Los anticipos los carga la oficina.'; end if;
  if not exists (select 1 from public.liq_contratos c where c.id = p_contrato) then raise exception 'No se encontró el contrato.'; end if;
  return query
    select x.clave, x.origen, x.de_donde, x.tr, x.fecha, x.monto, x.a_nombre_de, x.ruc, x.detalle,
           x.coincide, x.tomado, x.descartado, x.en_otro
      from public.liq_pagos_con_estado(p_contrato) x
     where case when v_busca = '' and v_numeros = '' then x.coincide
                else (v_busca <> '' and public.liq_nombre_limpio(concat_ws(' ', x.a_nombre_de, x.ruc, x.de_donde, 'TR' || x.tr, x.detalle)) like '%' || v_busca || '%')
                  or (v_numeros <> '' and (x.tr::text = v_numeros or regexp_replace(x.monto::text, '\D', '', 'g') like v_numeros || '%'
                                           or regexp_replace(coalesce(x.ruc, ''), '\D', '', 'g') like v_numeros || '%')) end
     order by x.fecha desc nulls last, x.clave
     limit 200;
end $$;

-- ── 4. Las cuentas ──────────────────────────────────────────────────────────
-- La de la 237, con el anticipo que cambia: ya no es el % del contrato sino lo
-- entregado que esta planilla alcanza a ver, menos lo que restaron las de antes.

create or replace function public.liq_cuentas(p_contrato bigint)
returns table (planilla_id bigint, numero int, estado text, es_final boolean,
  base numeric, iva numeric, valor numeric, garantia numeric, anticipo numeric, total numeric,
  adicionales numeric, adicionales_iva numeric, descuentos numeric, devolucion numeric,
  saldo_anterior numeric, total_a_pagar numeric, pagado numeric)
language plpgsql stable as $$
#variable_conflict use_column
declare
  k public.liq_contratos;
  v_entregado numeric;
  v_queda numeric;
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
    adicionales := ad; adicionales_iva := adi; descuentos := de;
    v_garantia := v_garantia + garantia;
    devolucion := case when p.es_final and p.devuelve_garantia then v_garantia else 0 end;
    saldo_anterior := case when v_prev_estado = 'pagada' and v_prev_pagado is not null
                           then greatest(v_prev_total - v_prev_pagado, 0) else 0 end;

    -- Lo entregado que esta planilla alcanza a ver: lo atado a una planilla
    -- hasta esta y, si esta es un borrador, también lo que no entró en ninguna.
    select coalesce(sum(a.monto), 0) into v_entregado
      from public.liq_anticipos a left join public.liq_planillas x on x.id = a.planilla_id
     where a.contrato_id = k.id and a.descartado_at is null
       and (x.numero <= p.numero or (a.planilla_id is null and p.estado = 'borrador'));
    v_queda := greatest(v_entregado - v_amortizado, 0);
    anticipo := case
      -- La final resta todo lo que quede.
      when p.es_final then v_queda
      -- Todo en la planilla que sigue: hasta lo que la planilla tiene para pagar; lo que sobra pasa a la otra.
      when k.anticipo_pct is null then least(v_queda, greatest(valor - garantia + ad + adi - de + devolucion + saldo_anterior, 0))
      -- Un % de cada planilla, hasta agotar lo entregado.
      else least(round(b * k.anticipo_pct / 100, 2), v_queda) end;
    v_amortizado := v_amortizado + anticipo;

    total := valor - garantia - anticipo;
    total_a_pagar := total + ad + adi - de + devolucion + saldo_anterior;
    pagado := p.pagado;
    return next;
    v_prev_total := total_a_pagar; v_prev_pagado := p.pagado; v_prev_estado := p.estado;
  end loop;
end $$;

-- Lo que hay que mirar de un anticipo traído: que el pago siga donde estaba y
-- por el mismo valor.
create or replace function public.liq_anticipo_aviso(a public.liq_anticipos) returns text
  language plpgsql stable as $$
declare
  v_monto numeric;
  v_mal boolean;
begin
  if a.origen = 'control' then
    select pg.monto, f.anulada_at is not null into v_monto, v_mal
      from public.obra_pagos pg left join public.obra_facturas f on f.id = pg.factura_id where pg.id = a.pago_id;
    if not found then return 'Este pago ya no está en el control.'; end if;
    if v_mal then return 'La TR de este pago está anulada en el control.'; end if;
  elsif a.origen = 'caja' then
    select g.monto, (g.devuelto_at is not null or coalesce(g.estado, '') = 'devuelto') into v_monto, v_mal
      from public.cajas_gastos g where g.id = a.caja_gasto_id;
    if not found then return 'Este gasto ya no está en la caja chica.'; end if;
    if v_mal then return 'Este gasto se devolvió en la caja chica.'; end if;
  elsif a.origen = 'orden' then
    select o.pagado_monto into v_monto from public.compras_solicitudes o where o.id = a.solicitud_id;
    if not found then return 'Esta orden de compra ya no está.'; end if;
  else
    return null;
  end if;
  if round(coalesce(v_monto, 0), 2) <> a.monto then
    return format('Allá ahora dice $%s.', public.liq_plata(v_monto));
  end if;
  return null;
end $$;

create or replace function public.liq_planilla(p_planilla bigint) returns jsonb
  language plpgsql stable as $$
declare
  p public.liq_planillas;
  k public.liq_contratos;
  v_cuentas jsonb;
  v_rubros jsonb;
  v_otras jsonb;
  v_anticipos jsonb;
  v_entregado numeric;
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
      'respaldos', (select coalesce(jsonb_agg(public.liq_archivo_json(a) order by a.id), '[]')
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
      'respaldos', (select coalesce(jsonb_agg(public.liq_archivo_json(a) order by a.id), '[]')
                      from public.liq_archivos a where a.linea_id = l.id)
    ) order by l.tipo, l.orden, l.id), '[]') into v_otras
    from public.liq_planilla_lineas l where l.planilla_id = p.id and l.tipo <> 'rubro';

  -- Los anticipos entregados que esta planilla alcanza a ver: los que ya
  -- quedaron en una planilla enviada hasta esta y, si esta es un borrador,
  -- también los que todavía no entraron en ninguna.
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', a.id, 'origen', a.origen, 'de_donde', a.de_donde, 'tr', a.tr, 'fecha', a.fecha, 'monto', a.monto,
      'a_nombre_de', a.a_nombre_de, 'detalle', a.detalle, 'nota', a.nota, 'planilla', x.numero,
      'nuevo', a.planilla_id is null or a.planilla_id = p.id
    ) order by a.fecha nulls last, a.id), '[]'), coalesce(sum(a.monto), 0)
    into v_anticipos, v_entregado
    from public.liq_anticipos a left join public.liq_planillas x on x.id = a.planilla_id
   where a.contrato_id = k.id and a.descartado_at is null and a.monto > 0
     and (x.numero <= p.numero or (a.planilla_id is null and p.estado = 'borrador'));

  return jsonb_build_object(
    'planilla', to_jsonb(p),
    'contrato', to_jsonb(k),
    'cuentas', v_cuentas,
    'rubros', v_rubros,
    'otras', v_otras,
    'anexos', (select coalesce(jsonb_agg(public.liq_archivo_json(a) order by a.id), '[]')
                 from public.liq_archivos a where a.planilla_id = p.id and a.linea_id is null),
    'historial', (select coalesce(jsonb_agg(to_jsonb(h) order by h.created_at, h.id), '[]') from public.liq_historial h where h.planilla_id = p.id),
    'falta', to_jsonb(public.liq_que_falta(p.id)),
    -- Todos los archivos de la planilla, cada uno con el renglón al que respalda.
    'archivos', (select coalesce(jsonb_agg(public.liq_archivo_json(a) || jsonb_build_object(
                     'linea_id', a.linea_id, 'linea_tipo', l.tipo,
                     'linea', coalesce(nullif(btrim(l.descripcion), ''), cr.descripcion)) order by a.id), '[]')
                   from public.liq_archivos a
                   left join public.liq_planilla_lineas l on l.id = a.linea_id
                   left join public.liq_contrato_rubros cr on cr.id = l.contrato_rubro_id
                  where a.planilla_id = p.id),
    'anticipos', v_anticipos,
    -- Lo entregado hasta esta planilla. Lleva el nombre de antes, que era el % del contrato.
    'anticipo_total', v_entregado,
    'anticipos_antes', (select coalesce(sum((c ->> 'anticipo')::numeric), 0) from jsonb_array_elements(v_cuentas) c
                         where (c ->> 'numero')::int < p.numero),
    'contrato_total', public.liq_contrato_total(k.id)
  );
end $$;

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
    -- Lo entregado de verdad. Lleva el nombre de antes, que era el % del contrato.
    'anticipo_total', (select coalesce(sum(a.monto), 0) from public.liq_anticipos a where a.contrato_id = k.id and a.descartado_at is null),
    'anticipos', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', a.id, 'origen', a.origen, 'de_donde', a.de_donde, 'tr', a.tr, 'fecha', a.fecha, 'monto', a.monto,
        'a_nombre_de', a.a_nombre_de, 'detalle', a.detalle, 'nota', a.nota,
        'archivo_path', a.archivo_path, 'archivo_nombre', a.archivo_nombre,
        'planilla', x.numero, 'fijo', coalesce(x.estado, 'borrador') <> 'borrador',
        'descartado', a.descartado_at is not null, 'descartado_nombre', a.descartado_nombre,
        'aviso', case when a.descartado_at is null then public.liq_anticipo_aviso(a) end
      ) order by a.fecha nulls last, a.id), '[]')
      from public.liq_anticipos a left join public.liq_planillas x on x.id = a.planilla_id
     where a.contrato_id = k.id),
    -- Lo que ya restó cada planilla, también la que está en borrador.
    'anticipos_descontado', (select coalesce(sum(c.anticipo), 0) from public.liq_cuentas(k.id) c),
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

create or replace function public.liq_resumen(p_obras bigint[] default null)
returns table (planilla_id bigint, contrato_id bigint, obra_id bigint, codigo text, objeto text,
  proveedor_nombre text, sin_anticipo boolean, numero int, desde date, hasta date, estado text, es_final boolean,
  base numeric, total_a_pagar numeric, pagado numeric, saldo_paso numeric, observada_texto text,
  pasan int, adicionales int, pago_fecha date, pago_tr bigint, pago_referencia text, pago_factura_id bigint)
language sql stable as $$
  select c.planilla_id, k.id, k.obra_id, k.codigo, k.objeto, k.proveedor_nombre,
         not exists (select 1 from public.liq_anticipos a where a.contrato_id = k.id and a.descartado_at is null and a.monto > 0),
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

-- ── 5. Los pasos que cambian ────────────────────────────────────────────────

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
    v_titulo := case when coalesce(v_total, 0) <= 0
      then format('Cerrar la planilla de liquidación N° %s · %s · no queda nada por pagar', p.numero, k.proveedor_nombre)
      else format('Pagar la planilla de liquidación N° %s · %s · $%s', p.numero, k.proveedor_nombre, public.liq_plata(v_total)) end;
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
  -- Los anticipos que esta planilla descuenta quedan atados a ella: los que se
  -- carguen después van a la siguiente, y esta ya no cambia.
  update public.liq_anticipos a set planilla_id = p.id
   where a.contrato_id = p.contrato_id and a.planilla_id is null and a.descartado_at is null and a.monto > 0;
  perform set_config('liq.funcion', '', true);
  perform public.liq_anota(p.contrato_id, p.id, 'enviada', 'la envió a aprobación');
  p.tareas := public.liq_avisar(p);
  return p;
end $$;

create or replace function public.liq_pagar(p_planilla bigint, p_monto numeric, p_fecha date,
  p_referencia text default null, p_factura bigint default null) returns public.liq_planillas
language plpgsql security definer set search_path = public as $$
declare
  p public.liq_planillas;
  k public.liq_contratos;
  f record;
  v_tr bigint;
  v_antes text;
  v_total numeric;
begin
  p := public.liq_tomar(p_planilla);
  if not public.liquidaciones_puede('liquidaciones.aprobar') then raise exception 'El pago lo registra la oficina.'; end if;
  if p.estado not in ('lista_para_pago', 'pagada') then raise exception 'Primero tiene que quedar lista para pago.'; end if;
  -- Si los anticipos ya cubren la planilla no hay nada que pagar: se cierra en cero.
  select c.total_a_pagar into v_total from public.liq_cuentas(p.contrato_id) c where c.planilla_id = p.id;
  if p_monto is null or p_monto < 0 or (p_monto = 0 and coalesce(v_total, 0) > 0) then raise exception 'Falta cuánto se pagó.'; end if;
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
    case when p.pagado = 0 then 'la cerró sin pago: no quedaba nada por pagar'
         else format('%s el pago: $%s el %s%s', case when v_antes = 'pagada' then 'corrigió' else 'registró' end,
                public.liq_plata(p.pagado), to_char(p_fecha, 'DD/MM/YYYY'),
                case when v_tr is not null then format(' · TR %s', v_tr) else '' end) end);
  p.tareas := public.liq_avisar(p);
  return p;
end $$;

-- ── 6. Cargar los anticipos ─────────────────────────────────────────────────
-- Los carga la oficina (liquidaciones.aprobar). Lo que ya descontó una
-- planilla enviada no se toca.

-- anticipo_pagado y anticipo_fecha del contrato, al día con la lista: los lee
-- el enlace del Externo.
create or replace function public.liq_anticipos_al_contrato(p_contrato bigint) returns void
  language plpgsql security definer set search_path = public as $$
begin
  perform set_config('liq.funcion', 'si', true);
  update public.liq_contratos k set anticipo_pagado = s.total, anticipo_fecha = s.fecha
    from (select nullif(coalesce(sum(a.monto), 0), 0) as total, max(a.fecha) as fecha
            from public.liq_anticipos a where a.contrato_id = p_contrato and a.descartado_at is null and a.monto > 0) s
   where k.id = p_contrato and (k.anticipo_pagado is distinct from s.total or k.anticipo_fecha is distinct from s.fecha);
  perform set_config('liq.funcion', '', true);
end $$;

-- El anticipo, con candado, si todavía se puede tocar.
create or replace function public.liq_anticipo_para_tocar(p_anticipo bigint) returns public.liq_anticipos
  language plpgsql security definer set search_path = public as $$
declare
  a public.liq_anticipos;
  v_numero int;
begin
  if not public.liquidaciones_puede('liquidaciones.aprobar') then raise exception 'Los anticipos los carga la oficina.'; end if;
  select * into a from public.liq_anticipos x where x.id = p_anticipo for update;
  if not found then raise exception 'No se encontró el anticipo.'; end if;
  select p.numero into v_numero from public.liq_planillas p where p.id = a.planilla_id and p.estado <> 'borrador';
  if found then
    raise exception 'Este anticipo ya lo descontó la planilla N° %, que ya se envió: no cambia.', v_numero;
  end if;
  return a;
end $$;

-- Tomar pagos como anticipos de un contrato. Llegan solo las claves: el valor,
-- la fecha y el nombre los vuelve a leer la base. Con `p_no_es`, en vez de
-- tomarlos se anota que no son de este contrato, para no volver a ofrecerlos.
create or replace function public.liq_anticipo_tomar(p_contrato bigint, p_claves text[], p_no_es boolean default false) returns int
  language plpgsql security definer set search_path = public as $$
declare
  k public.liq_contratos;
  f record;
  x record;
  n int := 0;
  v_suma numeric := 0;
begin
  if not public.liquidaciones_puede('liquidaciones.aprobar') then raise exception 'Los anticipos los carga la oficina.'; end if;
  select * into k from public.liq_contratos c where c.id = p_contrato for update;
  if not found then raise exception 'No se encontró el contrato.'; end if;
  select * into f from public.liq_firma();
  for x in select c.* from public.liq_pagos_con_estado(k.id) c where c.clave = any(coalesce(p_claves, '{}'::text[])) order by c.fecha nulls last, c.clave loop
    continue when x.tomado;
    if coalesce(p_no_es, false) then
      continue when x.descartado;
      insert into public.liq_anticipos (contrato_id, origen, pago_id, factura_id, caja_gasto_id, solicitud_id, de_donde, tr,
                                        fecha, monto, a_nombre_de, detalle, creado_por, creado_nombre, descartado_at, descartado_nombre)
      values (k.id, x.origen, x.pago_id, case when x.origen = 'control' then x.factura_id end, x.caja_gasto_id, x.solicitud_id,
              x.de_donde, x.tr, x.fecha, x.monto, x.a_nombre_de, x.detalle, f.id, f.nombre, now(), f.nombre);
      n := n + 1; v_suma := v_suma + x.monto;
      continue;
    end if;
    if x.en_otro is not null then raise exception 'El pago de $% ya está en el contrato %.', public.liq_plata(x.monto), x.en_otro; end if;
    if x.descartado then
      -- Lo habían quitado: vuelve, con lo que el pago dice hoy.
      update public.liq_anticipos a set descartado_at = null, descartado_nombre = null, planilla_id = null,
             de_donde = x.de_donde, tr = x.tr, fecha = x.fecha, monto = x.monto, a_nombre_de = x.a_nombre_de, detalle = x.detalle
       where a.id = x.anticipo_id;
    else
      insert into public.liq_anticipos (contrato_id, origen, pago_id, factura_id, caja_gasto_id, solicitud_id, de_donde, tr,
                                        fecha, monto, a_nombre_de, detalle, creado_por, creado_nombre)
      values (k.id, x.origen, x.pago_id, case when x.origen = 'control' then x.factura_id end, x.caja_gasto_id, x.solicitud_id,
              x.de_donde, x.tr, x.fecha, x.monto, x.a_nombre_de, x.detalle, f.id, f.nombre);
    end if;
    n := n + 1; v_suma := v_suma + x.monto;
  end loop;
  if n > 0 and coalesce(p_no_es, false) then
    perform public.liq_anota(k.id, null, 'anticipo',
      format('dijo que %s de $%s no %s de este contrato', case when n = 1 then 'un pago' else n || ' pagos' end, public.liq_plata(v_suma),
             case when n = 1 then 'es' else 'son' end));
  elsif n > 0 then
    perform public.liq_anticipos_al_contrato(k.id);
    perform public.liq_anota(k.id, null, 'anticipo',
      format('puso %s en los anticipos entregados: $%s', case when n = 1 then 'un pago' else n || ' pagos' end, public.liq_plata(v_suma)));
  end if;
  return n;
end $$;

-- Traer de una vez los pagos a nombre del contratista que no están en la
-- lista, no se quitaron y no son de otro contrato.
create or replace function public.liq_anticipos_traer(p_contrato bigint) returns int
  language plpgsql security definer set search_path = public as $$
declare v_claves text[];
begin
  if not public.liquidaciones_puede('liquidaciones.aprobar') then raise exception 'Los anticipos los carga la oficina.'; end if;
  select array_agg(c.clave) into v_claves from public.liq_pagos_con_estado(p_contrato) c
   where c.coincide and not c.tomado and not c.descartado and c.en_otro is null;
  if v_claves is null then return 0; end if;
  return public.liq_anticipo_tomar(p_contrato, v_claves);
end $$;

-- Un anticipo escrito a mano: nace vacío y se llena en la lista.
create or replace function public.liq_anticipo_a_mano(p_contrato bigint) returns public.liq_anticipos
  language plpgsql security definer set search_path = public as $$
declare
  a public.liq_anticipos;
  f record;
begin
  if not public.liquidaciones_puede('liquidaciones.aprobar') then raise exception 'Los anticipos los carga la oficina.'; end if;
  if not exists (select 1 from public.liq_contratos c where c.id = p_contrato) then raise exception 'No se encontró el contrato.'; end if;
  select * into f from public.liq_firma();
  insert into public.liq_anticipos (contrato_id, origen, de_donde, creado_por, creado_nombre)
  values (p_contrato, 'manual', 'A mano', f.id, f.nombre) returning * into a;
  return a;
end $$;

-- Guardar una casilla. De un pago traído solo se escribe la nota: lo demás se
-- corrige donde está el pago.
create or replace function public.liq_anticipo_guardar(p_anticipo bigint, p_cambios jsonb) returns public.liq_anticipos
  language plpgsql security definer set search_path = public as $$
declare
  a public.liq_anticipos;
  v_antes numeric;
  v_monto numeric;
begin
  a := public.liq_anticipo_para_tocar(p_anticipo);
  if a.origen <> 'manual' and (p_cambios ?| array['fecha', 'monto', 'a_nombre_de', 'archivo_path', 'archivo_nombre']) then
    raise exception 'Este pago viene de %: se corrige allá.', coalesce(a.de_donde, 'otro lado');
  end if;
  v_antes := a.monto;
  if p_cambios ? 'monto' then
    v_monto := round(coalesce(nullif(p_cambios ->> 'monto', '')::numeric, 0), 2);
    if v_monto < 0 then raise exception 'El monto no puede ser negativo.'; end if;
  else
    v_monto := a.monto;
  end if;
  update public.liq_anticipos x set
         monto = v_monto,
         fecha = case when p_cambios ? 'fecha' then nullif(p_cambios ->> 'fecha', '')::date else x.fecha end,
         a_nombre_de = case when p_cambios ? 'a_nombre_de' then nullif(btrim(p_cambios ->> 'a_nombre_de'), '') else x.a_nombre_de end,
         nota = case when p_cambios ? 'nota' then nullif(btrim(p_cambios ->> 'nota'), '') else x.nota end,
         archivo_path = case when p_cambios ? 'archivo_path' then nullif(p_cambios ->> 'archivo_path', '') else x.archivo_path end,
         archivo_nombre = case when p_cambios ? 'archivo_nombre' then nullif(p_cambios ->> 'archivo_nombre', '') else x.archivo_nombre end
   where x.id = a.id returning * into a;
  if a.monto is distinct from v_antes then
    perform public.liq_anticipos_al_contrato(a.contrato_id);
    perform public.liq_anota(a.contrato_id, null, 'anticipo',
      case when v_antes = 0 then format('escribió a mano un anticipo de $%s', public.liq_plata(a.monto))
           else format('cambió un anticipo escrito a mano: de $%s a $%s', public.liq_plata(v_antes), public.liq_plata(a.monto)) end);
  elsif p_cambios ? 'fecha' then
    perform public.liq_anticipos_al_contrato(a.contrato_id);
  end if;
  return a;
end $$;

-- Quitarlo de este contrato, o volver a ponerlo. No se borra: queda anotado
-- como quitado, para que no se vuelva a ofrecer.
create or replace function public.liq_anticipo_quitar(p_anticipo bigint, p_quitar boolean default true) returns public.liq_anticipos
  language plpgsql security definer set search_path = public as $$
declare
  a public.liq_anticipos;
  f record;
  x record;
begin
  a := public.liq_anticipo_para_tocar(p_anticipo);
  select * into f from public.liq_firma();
  if coalesce(p_quitar, true) then
    if a.descartado_at is not null then return a; end if;
    update public.liq_anticipos y set descartado_at = now(), descartado_nombre = f.nombre, planilla_id = null
     where y.id = a.id returning * into a;
    perform public.liq_anota(a.contrato_id, null, 'anticipo', format('quitó de los anticipos entregados %s de $%s',
      case when a.origen = 'manual' then 'uno escrito a mano' else 'un pago' end, public.liq_plata(a.monto)));
  else
    if a.descartado_at is null then return a; end if;
    if a.origen = 'manual' then
      update public.liq_anticipos y set descartado_at = null, descartado_nombre = null where y.id = a.id returning * into a;
    else
      -- Vuelve con lo que el pago dice hoy, si sigue estando y no lo tomó otro contrato.
      select c.* into x from public.liq_pagos_con_estado(a.contrato_id) c where c.anticipo_id = a.id order by c.clave limit 1;
      if not found then raise exception 'Ese pago ya no está: no se puede volver a poner.'; end if;
      if x.en_otro is not null then raise exception 'Ese pago ya está en el contrato %.', x.en_otro; end if;
      update public.liq_anticipos y set descartado_at = null, descartado_nombre = null,
             de_donde = x.de_donde, tr = x.tr, fecha = x.fecha, monto = x.monto, a_nombre_de = x.a_nombre_de, detalle = x.detalle
       where y.id = a.id returning * into a;
    end if;
    perform public.liq_anota(a.contrato_id, null, 'anticipo', format('volvió a poner en los anticipos entregados %s de $%s',
      case when a.origen = 'manual' then 'uno escrito a mano' else 'un pago' end, public.liq_plata(a.monto)));
  end if;
  perform public.liq_anticipos_al_contrato(a.contrato_id);
  return a;
end $$;

-- El pago cambió allá: tomar lo que dice hoy.
create or replace function public.liq_anticipo_al_dia(p_anticipo bigint) returns public.liq_anticipos
  language plpgsql security definer set search_path = public as $$
declare
  a public.liq_anticipos;
  x record;
  v_antes numeric;
begin
  a := public.liq_anticipo_para_tocar(p_anticipo);
  if a.origen = 'manual' or a.descartado_at is not null then return a; end if;
  select c.* into x from public.liq_pagos_con_estado(a.contrato_id) c where c.anticipo_id = a.id order by c.clave limit 1;
  if not found then raise exception 'Ese pago ya no está: si no es de este contrato, quitalo de la lista.'; end if;
  v_antes := a.monto;
  update public.liq_anticipos y set de_donde = x.de_donde, tr = x.tr, fecha = x.fecha, monto = x.monto,
         a_nombre_de = x.a_nombre_de, detalle = x.detalle
   where y.id = a.id returning * into a;
  perform public.liq_anticipos_al_contrato(a.contrato_id);
  if a.monto is distinct from v_antes then
    perform public.liq_anota(a.contrato_id, null, 'anticipo',
      format('puso al día un anticipo: de $%s a $%s', public.liq_plata(v_antes), public.liq_plata(a.monto)));
  end if;
  return a;
end $$;

-- ── 7. Lo que ya estaba cargado ─────────────────────────────────────────────
-- El pago del anticipo que la 237 guardaba en el contrato pasa a la lista, una
-- sola vez, atado a la primera planilla enviada para que esa no cambie.
do $$
declare
  k record;
  v_planilla bigint;
begin
  for k in select c.* from public.liq_contratos c where coalesce(c.anticipo_pagado, 0) > 0
              and not exists (select 1 from public.liq_anticipos a where a.contrato_id = c.id) loop
    v_planilla := (select p.id from public.liq_planillas p
                    where p.contrato_id = k.id and p.estado not in ('borrador', 'anulada') order by p.numero limit 1);
    insert into public.liq_anticipos (contrato_id, origen, de_donde, tr, fecha, monto, a_nombre_de, detalle, nota, planilla_id)
    values (k.id, 'manual', 'A mano', k.anticipo_tr, k.anticipo_fecha, round(k.anticipo_pagado, 2), k.proveedor_nombre,
            'El pago del anticipo que estaba escrito en el contrato', k.anticipo_referencia, v_planilla);
  end loop;
end $$;

-- El pago único del anticipo ya no se usa: lo reemplaza la lista.
drop function if exists public.liq_pagar_anticipo(bigint, numeric, date, text, bigint);

-- ── 8. Quién puede llamar a qué ─────────────────────────────────────────────
do $$
declare fn text;
begin
  foreach fn in array array[
    'liq_pagos_del_contratista(bigint,text)', 'liq_anticipo_tomar(bigint,text[],boolean)', 'liq_anticipos_traer(bigint)',
    'liq_anticipo_a_mano(bigint)', 'liq_anticipo_guardar(bigint,jsonb)', 'liq_anticipo_quitar(bigint,boolean)',
    'liq_anticipo_al_dia(bigint)', 'liq_archivo_del_control()'] loop
    execute format('revoke all on function public.%s from public, anon', fn);
  end loop;
  -- Estas leen los pagos de toda la obra o escriben por su cuenta: solo las usan las de arriba.
  foreach fn in array array[
    'liq_pagos_del_proyecto(bigint)', 'liq_pagos_con_estado(bigint)', 'liq_anticipos_al_contrato(bigint)',
    'liq_anticipo_para_tocar(bigint)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', fn);
  end loop;
  foreach fn in array array[
    'liq_pagos_del_contratista(bigint,text)', 'liq_anticipo_tomar(bigint,text[],boolean)', 'liq_anticipos_traer(bigint)',
    'liq_anticipo_a_mano(bigint)', 'liq_anticipo_guardar(bigint,jsonb)', 'liq_anticipo_quitar(bigint,boolean)',
    'liq_anticipo_al_dia(bigint)'] loop
    execute format('grant execute on function public.%s to authenticated', fn);
  end loop;
end $$;
