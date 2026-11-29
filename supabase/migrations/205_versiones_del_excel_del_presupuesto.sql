-- 205 · Las versiones de un Excel que alimenta un presupuesto.
--
-- Hernán, 28/11/2026: «Me prepararon un presupuesto en Excel... eventualmente
-- me van a actualizar el mismo. Quiero poder hacer que vuelva a leer otra
-- versión y se actualicen rubros, cantidades y precios e ingresen nuevos
-- rubros... verificar diferencias, aceptarlas y así ir construyendo el
-- presupuesto». Vio la maqueta con sus Excel de Casa Machala y dijo «dale».
--
-- Tres cosas:
--
--   1. presupuesto_fuentes: cada Excel que alimenta un presupuesto, y si sus
--      precios son costo (FOREMAN les suma la utilidad) o precio final. Se
--      pregunta con la primera versión y las siguientes lo recuerdan.
--   2. presupuesto_fuente_versiones: cada versión que se subió, con lo que se
--      aceptó y lo que no. Lo que se dijo que no queda acá para no volver a
--      preguntarlo mientras el Excel lo traiga igual.
--   3. En cada rubro: de qué Excel vino, cómo se lo reconoce (capítulo y
--      descripción, nunca el número, que cambia entre versiones), lo último que
--      dijo el Excel de él, y la nota de cuál valor se eligió cuando el Excel y
--      FOREMAN no coincidían. Esa nota es interna: no sale en el PDF del cliente.
--
-- Solo agrega: no cambia ni borra nada de lo que hay. Se puede correr dos veces.

create table if not exists public.presupuesto_fuentes (
  id              bigserial   primary key,
  presupuesto_id  bigint      not null references public.presupuestos(id) on delete cascade,
  nombre          text        not null,
  trae            text        not null default 'final' check (trae in ('costo', 'final')),
  created_by      bigint,
  created_at      timestamptz not null default now()
);
create index if not exists presupuesto_fuentes_presupuesto on public.presupuesto_fuentes (presupuesto_id);

create table if not exists public.presupuesto_fuente_versiones (
  id              bigserial   primary key,
  fuente_id       bigint      not null references public.presupuesto_fuentes(id) on delete cascade,
  numero          integer     not null,
  archivo         text        not null,
  archivo_id      bigint      references public.presupuesto_archivos(id) on delete set null,
  leida_por       bigint,
  leida_por_nombre text,
  resumen         jsonb,
  no_aceptados    jsonb       not null default '[]'::jsonb,
  created_at      timestamptz not null default now(),
  unique (fuente_id, numero)
);

alter table public.presupuesto_items add column if not exists fuente_id      bigint references public.presupuesto_fuentes(id) on delete set null;
alter table public.presupuesto_items add column if not exists fuente_llave   text;
alter table public.presupuesto_items add column if not exists fuente_valores jsonb;
alter table public.presupuesto_items add column if not exists fuente_nota    text;
create index if not exists presupuesto_items_fuente on public.presupuesto_items (fuente_id) where fuente_id is not null;

comment on column public.presupuesto_items.fuente_llave   is 'Cómo se reconoce el rubro en el Excel: capítulo | descripción | vez. No el número, que cambia entre versiones.';
comment on column public.presupuesto_items.fuente_valores is 'Lo último que dijo el Excel de este rubro (capítulo, descripción, unidad, cantidad, precio), se haya aceptado o no.';
comment on column public.presupuesto_items.fuente_nota    is 'Cuál valor quedó cuando el Excel y FOREMAN no coincidían. Interna: no sale en el PDF del cliente.';

alter table public.presupuesto_fuentes enable row level security;
drop policy if exists "equipo foreman" on public.presupuesto_fuentes;
create policy "equipo foreman" on public.presupuesto_fuentes for all to authenticated using (true) with check (true);

alter table public.presupuesto_fuente_versiones enable row level security;
drop policy if exists "equipo foreman" on public.presupuesto_fuente_versiones;
create policy "equipo foreman" on public.presupuesto_fuente_versiones for all to authenticated using (true) with check (true);
