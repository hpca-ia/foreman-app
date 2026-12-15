-- 225 · Lo que se le debe a cada proveedor, con factura y sin factura: UN solo cálculo.
--
-- Hernán, 15/12/2026: «En Proveedores ya se ve lo que debemos, pero solo cuenta
-- a los que han facturado. Falta lo que debemos por órdenes de compra que solo
-- tienen anticipo o proforma». Y: «Un solo cálculo central en SQL o backend, con
-- tipos numéricos exactos, usado por todas las pantallas que muestren esta deuda».
--
-- Hasta acá la deuda se sacaba en la pantalla, papel por papel, y aparte se le
-- sumaba lo que una orden debía sin papel. Acá se saca ORDEN POR ORDEN: una orden
-- de compra se debe una sola vez, tenga un papel o varios.
--
--   deuda        = lo que vale la orden − lo pagado (anticipos y retenciones incluidos) − lo que pasó a Oficina
--   con factura  = lo facturado − lo pagado − lo que pasó a Oficina (nunca más que la deuda)
--   sin factura  = deuda − con factura
--
-- Ejemplo: una orden de $10.000 con un anticipo pagado de $4.000 y sin factura
-- debe $6.000, todo sin factura. Llega una factura de $7.000 y el anticipo se le
-- aplica: $3.000 con factura + $3.000 sin factura = los mismos $6.000.
--
-- LO QUE VALE LA ORDEN. Lo acordado; si no, la cotización elegida o la única; si
-- hay varias y ninguna elegida, nada; si no hay cotización, lo estimado. Es la
-- regla de montoDelVisto.js. Cuando su papel ya es la factura definitiva, vale lo
-- facturado: el total cambia solo si la factura difiere de la orden. Si lo
-- facturado pasa de la orden, vale lo facturado y sale el aviso `facturado_mayor`.
--
-- LOS PAPELES DE UNA ORDEN. El que tiene enganchado, el que lo liquidó o el que
-- él liquidó, y los que comparten su TR (así entran las facturas parciales). Cada
-- papel es de una sola orden.
--
-- A CUENTA. Un anticipo, una proforma, o lo cargado como factura sin número, sin
-- RUC y sin clave de acceso: después de eso todavía tiene que llegar la factura
-- (anticipos.js, esACuenta).
--
-- LAS APROBADAS QUE NADIE COMPRÓ no son deuda (Hernán, 15/12/2026): salen aparte,
-- en `sin_comprar`.
--
-- LA RETENCIÓN es un pago con la forma «Retención» (Hernán, 15/12/2026): baja la
-- deuda como cualquier pago, y se cuenta aparte en `retenido`.
--
-- PAGADO DE MÁS: sale en `a_favor` y no se resta de ninguna deuda. Los vales
-- (notas de crédito) sin usar, también.
--
-- LOS PAPELES SIN ORDEN se cuentan como antes, uno por uno, salvo el anticipo o
-- la proforma que se liquidó con una factura: lo pagado con él se le aplica a esa
-- factura, y no queda debiéndose dos veces.
--
-- Corre con los permisos de quien la llama (security invoker): cada uno ve la
-- deuda de lo que ya podía ver. No guarda nada y no cambia ningún dato. Se puede
-- correr más de una vez.

create or replace function public.deuda_con_proveedores(p_obras bigint[] default null)
returns table (
  tipo           text,      -- 'orden' | 'documento'
  solicitud_id   bigint,    -- la orden de compra, si es una orden
  factura_id     bigint,    -- el papel principal: el enganchado a la orden, o el papel suelto
  documentos     bigint[],  -- todos sus papeles vivos
  obra_id        bigint,
  lead_id        bigint,
  estado         text,      -- el de la orden, o la clase del papel
  origen         text,      -- 'compras', 'caja_chica', 'rol', 'nova', 'control'…
  ruc            text,
  proveedor      text,
  fecha          date,      -- desde cuándo: la compra, o la fecha del papel
  dias           integer,
  valor_orden    numeric,   -- lo que dice la orden, sin papeles
  facturado      numeric,   -- lo de las facturas definitivas
  valor          numeric,   -- lo que vale de verdad
  pagado         numeric,
  retenido       numeric,
  a_oficina      numeric,
  deuda          numeric,
  con_factura    numeric,
  sin_factura    numeric,
  a_favor        numeric,
  sin_comprar    numeric,   -- lo de una orden aprobada que nadie compró: no es deuda
  falta_facturar numeric,   -- lo que no tiene factura, esté pagado o no
  alerta         text       -- 'facturado_mayor' | 'pagado_de_mas' | 'sin_monto' | 'pagada_sin_documento'
)
language sql
stable
security invoker
set search_path = public
as $$
  with
  hoy as (
    select (now() at time zone 'America/Guayaquil')::date as dia
  ),
  las_obras as (
    select o.id, o.lead_id from obras o
    where p_obras is null or o.id = any(p_obras)
  ),
  los_pagos as (
    select p.factura_id,
           sum(p.monto) as pagado,
           coalesce(sum(p.monto) filter (where p.forma ilike 'retenc%'), 0) as retenido
    from obra_pagos p
    group by p.factura_id
  ),
  lo_usado as (
    select p.nota_credito_id as id, sum(p.monto) as usado
    from obra_pagos p
    where p.nota_credito_id is not null
    group by p.nota_credito_id
  ),
  docs as (
    select f.id, f.obra_id, f.clase, coalesce(f.total, 0) as total, f.ruc, f.razon_social, f.tr, f.fecha,
           f.facturada_con_id, coalesce(f.a_oficina, 0) as a_oficina,
           case when f.caja_gasto_id is not null then 'caja_chica' else coalesce(nullif(f.origen, ''), 'control') end as origen,
           coalesce(lp.pagado, 0) as pagado, coalesce(lp.retenido, 0) as retenido,
           coalesce(lu.usado, 0) as usado,
           (f.clase = 'nota_credito' or coalesce(f.total, 0) < 0) as es_vale,
           (f.facturada_con_id is null and (
              f.clase in ('anticipo', 'proforma')
              or (coalesce(nullif(f.clase, ''), 'factura') = 'factura'
                  and btrim(coalesce(f.numero_factura, '')) = ''
                  and btrim(coalesce(f.ruc, '')) = ''
                  and btrim(coalesce(f.clave_acceso, '')) = ''))) as a_cuenta
    from obra_facturas f
    left join los_pagos lp on lp.factura_id = f.id
    left join lo_usado lu on lu.id = f.id
    where f.anulada_at is null
      and f.obra_id in (select id from las_obras)
  ),
  docs2 as (
    -- Definitiva: la que cierra la compra. Ni a cuenta, ni vale, ni ya liquidada con otra.
    select d.*, (not d.a_cuenta and not d.es_vale and d.facturada_con_id is null and d.total > 0) as definitiva
    from docs d
  ),
  ordenes as (
    select s.id, s.lead_id, s.estado, s.factura_id, s.tr, s.proveedor, s.pagado_at,
           coalesce(s.pagado_monto, 0) as pagado_monto,
           (coalesce(s.comprado_at, s.aprobado_at, s.created_at) at time zone 'America/Guayaquil')::date as fecha,
           case
             when coalesce(s.monto, 0) > 0 then s.monto
             when cot.elegida is not null then cot.elegida
             when cot.cuantas = 1 then cot.unica
             when cot.cuantas > 1 then null
             when coalesce(s.monto_estimado, 0) > 0 then s.monto_estimado
           end as valor_orden
    from compras_solicitudes s
    left join lateral (
      select count(*) as cuantas,
             max(a.monto) as unica,
             max(a.monto) filter (where a.id = s.proforma_id) as elegida
      from compras_adjuntos a
      where a.solicitud_id = s.id
        and coalesce(nullif(a.tipo, ''), 'cotizacion') = 'cotizacion'
        and coalesce(a.monto, 0) > 0
    ) cot on true
    where s.estado in ('aprobada', 'comprada', 'recibida')
      and s.lead_id in (select lead_id from las_obras where lead_id is not null)
  ),
  de_la_orden as (
    -- Cada papel, de UNA sola orden comprada: primero el enganchado, después el
    -- que lo liquidó o el que él liquidó, después el de su TR.
    select distinct on (d.id) d.id as doc_id, o.id as solicitud_id
    from ordenes o
    left join obra_facturas principal on principal.id = o.factura_id
    join docs2 d on d.id = o.factura_id
                 or d.id = principal.facturada_con_id
                 or d.facturada_con_id = o.factura_id
                 or (o.tr is not null and d.tr = o.tr)
    where o.estado in ('comprada', 'recibida')
    order by d.id,
             coalesce(d.id = o.factura_id, false) desc,
             coalesce(d.id = principal.facturada_con_id or d.facturada_con_id = o.factura_id, false) desc,
             o.id
  ),
  por_orden as (
    select o.*, a.*
    from ordenes o
    left join lateral (
      select array_agg(d.id order by d.id) as documentos,
             count(d.id) as cuantos,
             coalesce(sum(d.total) filter (where d.definitiva), 0) as facturado,
             coalesce(sum(d.pagado), 0) as pagado_ctl,
             coalesce(sum(d.retenido), 0) as retenido,
             coalesce(sum(d.a_oficina), 0) as a_oficina,
             coalesce(bool_or(d.id = o.factura_id and d.definitiva), false) as facturada,
             (array_agg(d.ruc order by d.definitiva desc, d.id)
                filter (where btrim(coalesce(d.ruc, '')) <> ''))[1] as ruc_doc,
             (array_agg(d.razon_social order by d.definitiva desc, (btrim(coalesce(d.ruc, '')) <> '') desc, d.id)
                filter (where btrim(coalesce(d.razon_social, '')) <> ''))[1] as nombre_doc,
             min(d.obra_id) as obra_doc
      from de_la_orden x
      join docs2 d on d.id = x.doc_id
      where x.solicitud_id = o.id
    ) a on true
  ),
  orden_calc as (
    select p.*,
           p.estado in ('comprada', 'recibida') as comprada,
           case when p.cuantos > 0 then p.pagado_ctl
                when p.pagado_at is not null then p.pagado_monto
                else 0 end as pagado,
           case when p.estado in ('comprada', 'recibida') and p.facturada then p.facturado
                when p.valor_orden is null then nullif(p.facturado, 0)
                else greatest(p.valor_orden, p.facturado) end as valor
    from por_orden p
  ),
  -- Los papeles que no son de ninguna orden comprada. El anticipo o la proforma
  -- liquidada con una factura va con esa factura: lo pagado con él es de ella.
  sueltos as (
    select d.*,
           coalesce(m.pagado_de_los_suyos, 0) as pagado_de_los_suyos,
           coalesce(m.retenido_de_los_suyos, 0) as retenido_de_los_suyos,
           m.suyos
    from docs2 d
    left join lateral (
      select sum(x.pagado) as pagado_de_los_suyos, sum(x.retenido) as retenido_de_los_suyos,
             array_agg(x.id order by x.id) as suyos
      from docs2 x
      where x.facturada_con_id = d.id
        and x.id not in (select doc_id from de_la_orden)
    ) m on true
    where d.id not in (select doc_id from de_la_orden)
  ),
  suelto_calc as (
    select s.*,
           -- liquidado con una factura que también está suelta: su plata ya la cuenta ella
           (s.facturada_con_id is not null and not s.es_vale
              and exists (select 1 from sueltos f where f.id = s.facturada_con_id)) as va_con_su_factura,
           s.pagado + s.pagado_de_los_suyos as pagado_total,
           s.retenido + s.retenido_de_los_suyos as retenido_total
    from sueltos s
  )

  -- LAS ÓRDENES
  select 'orden'::text as tipo,
         c.id as solicitud_id,
         c.factura_id as factura_id,
         coalesce(c.documentos, '{}'::bigint[]) as documentos,
         coalesce(c.obra_doc, (select min(lo.id) from las_obras lo where lo.lead_id = c.lead_id)) as obra_id,
         c.lead_id as lead_id,
         c.estado as estado,
         'compras'::text as origen,
         coalesce(c.ruc_doc, '') as ruc,
         coalesce(nullif(btrim(c.nombre_doc), ''), nullif(btrim(c.proveedor), ''), 'Sin proveedor') as proveedor,
         c.fecha as fecha,
         (select dia from hoy) - c.fecha as dias,
         round(c.valor_orden, 2) as valor_orden,
         round(c.facturado, 2) as facturado,
         round(c.valor, 2) as valor,
         round(c.pagado, 2) as pagado,
         round(c.retenido, 2) as retenido,
         round(c.a_oficina, 2) as a_oficina,
         round(case when c.comprada then greatest(0, coalesce(c.valor, 0) - c.pagado - c.a_oficina) else 0 end, 2) as deuda,
         round(case when c.comprada then least(greatest(0, coalesce(c.valor, 0) - c.pagado - c.a_oficina),
                                               greatest(0, c.facturado - c.pagado - c.a_oficina)) else 0 end, 2) as con_factura,
         round(case when c.comprada then greatest(0, coalesce(c.valor, 0) - c.pagado - c.a_oficina)
                                        - least(greatest(0, coalesce(c.valor, 0) - c.pagado - c.a_oficina),
                                                greatest(0, c.facturado - c.pagado - c.a_oficina)) else 0 end, 2) as sin_factura,
         round(case when c.valor is null then 0 else greatest(0, c.pagado + c.a_oficina - c.valor) end, 2) as a_favor,
         round(case when c.comprada then 0 else greatest(0, coalesce(c.valor, 0) - c.pagado) end, 2) as sin_comprar,
         round(case when c.comprada then greatest(0, coalesce(c.valor, 0) - c.facturado)
                    when c.pagado > 0.005 then greatest(coalesce(c.valor, 0), c.pagado)
                    else 0 end, 2) as falta_facturar,
         case when c.valor is null then 'sin_monto'
              when c.comprada and c.valor_orden is not null and c.facturado > c.valor_orden + 0.005 then 'facturado_mayor'
              when c.pagado + c.a_oficina > c.valor + 0.005 then 'pagado_de_mas'
              when not c.comprada and c.pagado > 0.005 and c.cuantos = 0 then 'pagada_sin_documento'
         end as alerta
  from orden_calc c

  union all

  -- LOS PAPELES SIN ORDEN
  select 'documento'::text,
         null::bigint,
         s.id,
         array[s.id] || coalesce(s.suyos, '{}'::bigint[]),
         s.obra_id,
         (select lo.lead_id from las_obras lo where lo.id = s.obra_id),
         s.clase,
         s.origen,
         coalesce(s.ruc, ''),
         coalesce(nullif(btrim(s.razon_social), ''), 'Sin proveedor'),
         s.fecha,
         (select dia from hoy) - s.fecha,
         null::numeric,
         round(case when s.definitiva then s.total else 0 end, 2),
         round(case when s.es_vale or s.va_con_su_factura then 0 else s.total end, 2),
         round(case when s.va_con_su_factura then 0 else s.pagado_total end, 2),
         round(case when s.va_con_su_factura then 0 else s.retenido_total end, 2),
         round(s.a_oficina, 2),
         round(case when s.es_vale or s.clase = 'proforma' or s.va_con_su_factura then 0
                    else greatest(0, s.total - s.pagado_total - s.a_oficina) end, 2),
         round(case when s.es_vale or s.a_cuenta or s.clase = 'proforma' or s.va_con_su_factura then 0
                    else greatest(0, s.total - s.pagado_total - s.a_oficina) end, 2),
         round(case when s.a_cuenta and s.clase <> 'proforma'
                    then greatest(0, s.total - s.pagado_total - s.a_oficina) else 0 end, 2),
         round(case when s.es_vale then (case when s.facturada_con_id is not null then 0 else greatest(0, abs(s.total) - s.usado) end)
                    when s.clase = 'proforma' or s.va_con_su_factura then 0
                    else greatest(0, s.pagado_total + s.a_oficina - s.total) end, 2),
         0::numeric,
         round(case when s.es_vale or s.va_con_su_factura then 0
                    when s.clase = 'proforma' then (case when s.facturada_con_id is null then s.pagado else 0 end)
                    when s.a_cuenta then s.total
                    else 0 end, 2),
         case when not s.es_vale and s.clase <> 'proforma' and not s.va_con_su_factura
                   and s.pagado_total + s.a_oficina > s.total + 0.005 then 'pagado_de_mas' end
  from suelto_calc s
$$;

comment on function public.deuda_con_proveedores(bigint[]) is
  'Lo que se le debe a cada proveedor, orden por orden y papel por papel: deuda, con factura, sin factura, a favor, sin comprar y lo que falta facturar (migración 225). Con permisos de quien la llama.';

revoke all on function public.deuda_con_proveedores(bigint[]) from public, anon;
grant execute on function public.deuda_con_proveedores(bigint[]) to authenticated, service_role;
