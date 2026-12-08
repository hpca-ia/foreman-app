-- 212 · Los anticipos de una orden de compra, de a uno, y si el papel que se
--       subió es una cotización o ya es la factura.
--
-- Hernán, 8/12/2026: «Se debe poder manejar anticipos… ahora envió la factura
-- y vamos a dar otro anticipo… se debería manejar como segundo anticipo y debe
-- volver a aprobación, para que [compras] lo pueda ver y realizar el pago; si
-- no, la info subida queda rezagada en aprobados». Y: «importante escoger si se
-- sube cotización o ya factura».
--
-- HASTA ACÁ una orden tenía un solo anticipo, escrito en la orden misma
-- (migración 209). Darle otro era pisar el número: no quedaba quién aprobó el
-- segundo ni cuándo, y a nadie le llegaba que había algo nuevo por pagar.
--
-- AHORA el anticipo que se aprueba con el visto sigue donde estaba —es el
-- N° 1— y cada anticipo de después es una fila de esta tabla, con su propio
-- visto. Lo pagado no se guarda acá: sale de los pagos, como siempre.
--
-- `tipo = 'diferencia'` es lo otro que necesita un visto después del visto: la
-- factura que llegó por más de lo que se había aprobado.
--
-- No cambia ningún dato existente. Se puede correr más de una vez.

create table if not exists public.compras_anticipos (
  id              bigserial primary key,
  solicitud_id    bigint not null references public.compras_solicitudes(id) on delete cascade,
  tipo            text   not null default 'anticipo',
  -- El número del anticipo dentro de su orden: 2, 3… (el 1 es el de la orden,
  -- si lo tiene). Una diferencia no lleva número.
  numero          int,
  monto           numeric(14,2) not null,
  nota            text,
  estado          text   not null default 'por_aprobar',
  pedido_por      bigint,
  pedido_nombre   text,
  created_at      timestamptz not null default now(),
  -- Quién dio el visto, o dijo que no, y cuándo.
  resuelto_por    bigint,
  resuelto_nombre text,
  resuelto_at     timestamptz,
  resuelto_nota   text,
  -- La tarea que le quedó a alguien: aprobarlo, o pagarlo.
  tarea_id        bigint,
  constraint compras_anticipos_tipo   check (tipo in ('anticipo', 'diferencia')),
  constraint compras_anticipos_estado check (estado in ('por_aprobar', 'aprobado', 'no_aprobado')),
  constraint compras_anticipos_monto  check (monto > 0),
  constraint compras_anticipos_numero check ((tipo = 'anticipo') = (numero is not null))
);

create unique index if not exists compras_anticipos_uno_por_numero
  on public.compras_anticipos (solicitud_id, numero) where numero is not null;
create index if not exists compras_anticipos_de_la_orden
  on public.compras_anticipos (solicitud_id);

alter table public.compras_anticipos enable row level security;
do $$ begin
  create policy "equipo foreman" on public.compras_anticipos for all to authenticated using (true) with check (true);
exception when duplicate_object then null; end $$;

comment on table public.compras_anticipos is
  'Los anticipos que se le agregan a una orden de compra después del visto (el primero está en la orden, migración 209), y la diferencia de una factura que llegó por más de lo aprobado. Cada uno con su visto. Lo pagado sale de los pagos.';

-- EL PAPEL QUE SE SUBE: ¿cotización o factura? Lo dice quien lo sube. Una
-- factura subida antes de comprar sigue en la orden, con su marca; después de
-- comprar, entra directo al control de obra.
alter table public.compras_adjuntos
  add column if not exists es_factura boolean not null default false;

comment on column public.compras_adjuntos.es_factura is
  'Quien subió este papel dijo que ya es la factura (o nota de venta, o recibo), no una cotización.';
