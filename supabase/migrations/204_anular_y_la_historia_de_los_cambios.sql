-- 204 · Anular en vez de borrar, y la historia de cada cambio.
--
-- Hernán, 28/11/2026: «no veo por qué se debería borrar una carga... se puede
-- editar, eso sí». Y sobre editar: «¿qué pasa si tienes toda la TR y te
-- equivocaste en la asignación, o en algo? ¿Se puede editar la TR?».
--
-- Dos cosas, y las dos son lo mismo: nada desaparece sin dejar rastro.
--
-- 1. ANULAR. Un documento del control que sobra —el mismo papel cargado dos
--    veces— ya no se borra: se anula. Queda a la vista, con su TR, con quién
--    lo anuló, cuándo y por qué; deja de sumar; y se puede volver a contar.
--
-- 2. LA HISTORIA DE LOS CAMBIOS. Solo las órdenes de compra guardaban cada
--    paso. Cambiar una factura de rubro, corregirle el monto o quitarle un
--    pago no dejaba huella: el expediente de la TR mostraba el dato nuevo como
--    si siempre hubiera sido así. `tr_cambios` guarda quién, cuándo, qué
--    cambió, de qué a qué. Se escribe y se lee; no se edita ni se borra.
--
-- No cambia ningún dato existente. Se puede correr más de una vez.

alter table public.obra_facturas add column if not exists anulada_at     timestamptz;
alter table public.obra_facturas add column if not exists anulada_por    bigint;
alter table public.obra_facturas add column if not exists anulada_nombre text;
alter table public.obra_facturas add column if not exists anulada_motivo text;

do $$ begin
  alter table public.obra_facturas add constraint obra_facturas_anulada_con_motivo
    check (anulada_at is null or btrim(coalesce(anulada_motivo, '')) <> '');
exception when duplicate_object then null; end $$;

create index if not exists obra_facturas_anuladas on public.obra_facturas (obra_id) where anulada_at is not null;

create table if not exists public.tr_cambios (
  id             bigserial primary key,
  tr             bigint,
  tabla          text not null,
  fila_id        bigint,
  que            text not null,
  antes          jsonb,
  despues        jsonb,
  nota           text,
  usuario_id     bigint,
  usuario_nombre text,
  created_at     timestamptz not null default now(),
  constraint tr_cambios_que check (btrim(que) <> '')
);
create index if not exists tr_cambios_tr   on public.tr_cambios (tr, created_at);
create index if not exists tr_cambios_fila on public.tr_cambios (tabla, fila_id);

alter table public.tr_cambios enable row level security;
do $$ begin
  create policy "equipo foreman lee" on public.tr_cambios for select to authenticated using (true);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy "equipo foreman anota" on public.tr_cambios for insert to authenticated with check (true);
exception when duplicate_object then null; end $$;

comment on table public.tr_cambios is
  'La historia de los cambios de cada TR: quién, cuándo, qué cambió, de qué a qué. Solo se agrega: no hay permiso para editar ni borrar.';
comment on column public.obra_facturas.anulada_at is
  'Anulada: sigue a la vista con su TR, pero no suma en la obra, la planilla ni proveedores. Se puede volver a contar.';

-- Cuando dos TR resultan ser la misma, su historia también se junta. Es la
-- función de la 202, con ese renglón más.
create or replace function public.foreman_tr_unir(uno bigint, otro bigint)
returns void language plpgsql security definer set search_path = public as $$
declare
  queda bigint := least(uno, otro);
  sale  bigint := greatest(uno, otro);
begin
  if uno is null or otro is null or uno = otro then return; end if;
  update public.compras_solicitudes set tr = queda where tr = sale;
  update public.cajas_gastos        set tr = queda where tr = sale;
  update public.obra_facturas       set tr = queda where tr = sale;
  update public.tr_cambios          set tr = queda where tr = sale;
  update public.foreman_tr_unidas   set a  = queda where a  = sale;
  insert into public.foreman_tr_unidas (de, a) values (sale, queda)
    on conflict (de) do update set a = excluded.a;
end $$;
revoke all on function public.foreman_tr_unir(bigint, bigint) from public, anon, authenticated;
