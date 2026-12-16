-- 232 · Los datos de la cuenta de cada proveedor, en su ficha.
--
-- Hernán, 16/12/2026: «es importante ir haciendo una base de datos de los
-- proveedores para que el llenado a futuro sea más rápido». Y sobre la orden
-- nueva de un proveedor que ya los tiene: «se llenan solos».
--
-- Hasta acá vivían solo en cada orden (compras_transferencias, 220–222), y la
-- orden nueva los buscaba en la última orden del mismo proveedor. Ahora cada
-- vez que se guardan en una orden quedan también acá, una fila por proveedor,
-- con lo último. La orden nueva los trae de acá.
--
-- Van en su tabla y no en `proveedores`: esa se lee entera en muchas listas, y
-- un número de cuenta no tiene por qué viajar ahí (la misma razón que en la 220).
--
-- No cambia ningún dato existente. Se puede correr más de una vez.

create table if not exists public.proveedores_cuentas (
  proveedor_id        bigint primary key references public.proveedores(id) on delete cascade,
  titular             text,      -- a nombre de quién está la cuenta
  identificacion      text,      -- su RUC o cédula, el número
  tipo_identificacion text,      -- ruc | cedula
  banco               text,
  tipo_cuenta         text,      -- ahorros | corriente
  cuenta              text,      -- el número
  correo              text,      -- a dónde va el comprobante de cada pago
  contacto            text,      -- su teléfono
  desde_solicitud_id  bigint,    -- la orden de donde salió lo último
  actualizado_por     bigint,
  actualizado_nombre  text,
  updated_at          timestamptz not null default now()
);

alter table public.proveedores_cuentas enable row level security;
do $$ begin
  create policy "equipo foreman" on public.proveedores_cuentas for all to authenticated using (true) with check (true);
exception when duplicate_object then null; end $$;

comment on table public.proveedores_cuentas is
  'Los datos para transferirle a cada proveedor: lo último que se guardó en una de sus órdenes. La orden nueva de ese proveedor los trae solos.';
