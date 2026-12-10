-- 216 · Pagos autorizados: lo que se le autoriza pagar a un proveedor sobre
--       una factura que ya está en el control y tiene saldo.
--
-- Hernán, 10/12/2026: «también quiero poder autorizar un anticipo a una cuenta
-- por pagar facturada, de lo que se les debe a proveedores». Eligió que vaya
-- en Proveedores, al lado de cada factura con saldo.
--
-- NO ES UNA ORDEN DE COMPRA NI UNA TR NUEVA. La factura ya está en el control
-- y ya tiene su TR; una orden nueva contaría la misma deuda dos veces. Esto es
-- el visto para pagar una parte de esa factura: quien da el visto lo autoriza
-- (o lo aprueba, si lo pidió otra persona) y a compras le llega la tarea de
-- pagarlo.
--
-- LO PAGADO NO SE GUARDA ACÁ. Sale de los pagos de esa factura (obra_pagos):
-- cada pago registrado DESPUÉS del visto se descuenta del primer pago
-- autorizado que tenga algo por pagar. Lo que ya estaba pagado antes del visto
-- no cuenta: el visto es para plata que todavía no salió.
--
-- No cambia ningún dato existente. Se puede correr más de una vez.

create table if not exists public.obra_pagos_autorizados (
  id              bigserial primary key,
  factura_id      bigint not null references public.obra_facturas(id) on delete cascade,
  obra_id         bigint references public.obras(id) on delete cascade,
  monto           numeric(14,2) not null,
  nota            text,
  estado          text   not null default 'por_aprobar',
  pedido_por      bigint,
  pedido_nombre   text,
  created_at      timestamptz not null default now(),
  -- Quién dio el visto, o dijo que no, y cuándo. Desde ese momento cuentan los pagos.
  resuelto_por    bigint,
  resuelto_nombre text,
  resuelto_at     timestamptz,
  resuelto_nota   text,
  -- La tarea que le quedó a alguien: aprobarlo, o pagarlo.
  tarea_id        bigint,
  constraint obra_pagos_autorizados_estado check (estado in ('por_aprobar', 'aprobado', 'no_aprobado')),
  constraint obra_pagos_autorizados_monto  check (monto > 0)
);

create index if not exists obra_pagos_autorizados_de_la_factura
  on public.obra_pagos_autorizados (factura_id);
create index if not exists obra_pagos_autorizados_de_la_obra
  on public.obra_pagos_autorizados (obra_id);

alter table public.obra_pagos_autorizados enable row level security;
do $$ begin
  create policy "equipo foreman" on public.obra_pagos_autorizados for all to authenticated using (true) with check (true);
exception when duplicate_object then null; end $$;

comment on table public.obra_pagos_autorizados is
  'Lo que se autoriza pagar de una factura del control que tiene saldo (Proveedores). Cada uno con su visto; a compras le llega la tarea de pagarlo. Lo pagado sale de obra_pagos: los pagos registrados después del visto.';
