-- 220 · Los datos para transferirle al proveedor, en la orden de compra, y a
--       quién se le mandó cada comprobante de pago.
--
-- Hernán, 13/12/2026: «En las órdenes de compra, me gustaría un campo para
-- llenar datos de transferencia: banco, cuenta, RUC o cédula, contacto,
-- correo. Una vez [compras] o admin haga la transferencia y ponga pagado, sea
-- parcial o total, FOREMAN envía un correo con el comprobante al proveedor».
--
-- Van en su tabla y no en la orden: la orden se lee entera en listas, PDF y
-- correos del equipo, y un número de cuenta no tiene por qué viajar ahí.
--
-- `compras_avisos_de_pago` es la memoria de lo que salió: una fila por
-- comprobante. `papel` es único, y por eso el mismo comprobante no se le manda
-- dos veces al proveedor aunque se toque el botón dos veces. La escribe solo
-- el servidor, que es quien manda el correo; el equipo la lee.
--
-- No cambia ningún dato existente. Se puede correr más de una vez.

create table if not exists public.compras_transferencias (
  solicitud_id       bigint primary key references public.compras_solicitudes(id) on delete cascade,
  banco              text,
  cuenta             text,      -- tipo y número, como lo da el proveedor
  identificacion     text,      -- RUC o cédula del titular
  contacto           text,
  correo             text,      -- a dónde va el comprobante de cada pago
  actualizado_por    bigint,
  actualizado_nombre text,
  updated_at         timestamptz not null default now()
);

alter table public.compras_transferencias enable row level security;
do $$ begin
  create policy "equipo foreman" on public.compras_transferencias for all to authenticated using (true) with check (true);
exception when duplicate_object then null; end $$;

comment on table public.compras_transferencias is
  'Los datos para transferirle al proveedor de una orden de compra. El correo es a donde FOREMAN manda el comprobante de cada pago.';

create table if not exists public.compras_avisos_de_pago (
  id           bigserial primary key,
  solicitud_id bigint not null references public.compras_solicitudes(id) on delete cascade,
  papel        text   not null,               -- la ruta del comprobante en el depósito
  monto        numeric(14,2),
  correo       text   not null,
  estado       text   not null default 'enviando',
  motivo       text,                          -- por qué no salió
  intento_at   timestamptz not null default now(),
  enviado_at   timestamptz,
  por          bigint,
  por_nombre   text,
  resend_id    text,
  created_at   timestamptz not null default now(),
  constraint compras_avisos_de_pago_estado check (estado in ('enviando', 'enviado', 'fallo')),
  constraint compras_avisos_de_pago_uno_por_papel unique (papel)
);
create index if not exists compras_avisos_de_pago_de_la_orden on public.compras_avisos_de_pago (solicitud_id);

alter table public.compras_avisos_de_pago enable row level security;
do $$ begin
  create policy "el equipo lo lee" on public.compras_avisos_de_pago for select to authenticated using (true);
exception when duplicate_object then null; end $$;

comment on table public.compras_avisos_de_pago is
  'Cada comprobante de pago que se le mandó por correo a un proveedor: a quién, cuándo y si salió. La escribe solo el servidor (api/_aviso-pago.js).';
