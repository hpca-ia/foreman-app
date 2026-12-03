-- 208 · Los renglones de cada cotización de una compra, para aprobar por renglón.
--
-- Hernán, 3/12/2026: «cuando NOVA lee un documento que el residente sube, que
-- lea los ítems, así se puede aprobar por ítem y no toda la cotización».
--
-- Hasta acá, de la cotización se guardaba de quién es y cuánto suma. Una
-- cotización con dos trabajos —unos dinteles y unas cajas de registro— se
-- aprobaba entera o se devolvía entera: si uno de los dos estaba caro, el otro
-- esperaba con él.
--
-- Cada renglón del papel queda acá tal como NOVA lo leyó: qué, cuántos, a
-- cuánto y cuánto suma, SIN IVA, que es como los escribe el proveedor. Quien da
-- el visto marca cuáles aprueba, y eso queda escrito en el renglón con su
-- nombre y la fecha. Mientras nadie decidió, `aprobado` está vacío: una compra
-- aprobada entera no escribe nada acá.
--
-- En el adjunto queda `lectura`: el pie del papel (subtotal, IVA, total,
-- descuento) y si los renglones leídos suman lo que el papel dice. Es lo que
-- permite decir en pantalla «cuadra» u «ojo con esta lectura» sin volver a
-- leer el archivo.
--
-- No cambia ningún dato existente. Se puede correr más de una vez.

create table if not exists public.compras_items (
  id              bigserial primary key,
  solicitud_id    bigint not null references public.compras_solicitudes(id) on delete cascade,
  adjunto_id      bigint not null references public.compras_adjuntos(id) on delete cascade,
  -- El lugar del renglón en el papel, de arriba abajo.
  orden           int    not null,
  -- El número que le pone el papel, si numera sus ítems.
  item            text,
  descripcion     text   not null,
  cantidad        numeric,
  unidad          text,
  -- El precio unitario que dice el papel; vacío si el renglón no lo trae.
  unitario        numeric,
  -- Lo que suma el renglón, sin IVA.
  monto           numeric(14,2) not null default 0,
  -- La decisión de quien da el visto. Vacío: todavía no se decidió por renglón.
  aprobado        boolean,
  decidido_por    bigint,
  decidido_nombre text,
  decidido_at     timestamptz,
  created_at      timestamptz not null default now(),
  constraint compras_items_descripcion check (btrim(descripcion) <> '')
);

-- Un renglón por lugar: si dos pantallas leen el mismo papel a la vez, la
-- segunda no lo duplica.
create unique index if not exists compras_items_lugar on public.compras_items (adjunto_id, orden);
create index if not exists compras_items_de_la_solicitud on public.compras_items (solicitud_id);

alter table public.compras_adjuntos add column if not exists lectura jsonb;

alter table public.compras_items enable row level security;
do $$ begin
  create policy "equipo foreman" on public.compras_items for all to authenticated using (true) with check (true);
exception when duplicate_object then null; end $$;

comment on table public.compras_items is
  'Los renglones de cada cotización de una compra, como NOVA los leyó del papel (sin IVA), y cuáles aprobó quien dio el visto.';
comment on column public.compras_adjuntos.lectura is
  'El pie del papel que leyó NOVA (subtotal, IVA, total, descuento) y cuándo se leyeron sus renglones.';
