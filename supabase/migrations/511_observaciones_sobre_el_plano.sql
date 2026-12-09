-- 511 · Las observaciones sobre el plano (módulo 2a del CDE).
--
-- Hernán, 9/12/2026, al aprobar el diseño del módulo 2 («Sí, con tus
-- propuestas»): una observación de obra se marca tocando el plano, en el punto
-- exacto de una revisión.
--
-- CADA PIN ES UNA OBSERVACIÓN DE OBRA, la del módulo de ADMIN
-- (`obra_observaciones`, migraciones 062, 071 y 072): la misma foto del
-- problema y de cómo quedó, los mismos responsables, los mismos estados y el
-- mismo enlace del cliente. Esta tabla solo dice DÓNDE está: en qué documento,
-- en qué revisión, en qué hoja y en qué punto. La tabla de observaciones de
-- ADMIN no se toca.
--
-- EL PUNTO VA DE 0 A 1 sobre la hoja (x de izquierda a derecha, y de arriba
-- abajo): así no depende del zoom, de la pantalla ni de la resolución con que
-- se dibujó el PDF.
--
-- UNA REVISIÓN NUEVA NO SE LLEVA LOS PINES SOLA: el de la B queda en la B. Al
-- pasarlo a la C se crea otro pin, que dice de cuál viene (`viene_de`), y la
-- B queda como historia. Una observación tiene a lo sumo un pin por revisión.
--
-- Un pin no se borra: se corre. Si la observación se borra en ADMIN, su pin
-- se va con ella. Sigue la regla por cargo de los documentos (502).
--
-- No toca ninguna tabla existente. Se puede correr más de una vez.

create table if not exists public.documento_pines (
  id              bigserial primary key,
  organizacion_id bigint not null default public.organizacion_actual() references public.organizaciones(id),
  observacion_id  bigint not null references public.obra_observaciones(id) on delete cascade,
  documento_id    bigint not null references public.documentos(id) on delete cascade,
  revision_id     bigint not null references public.documento_revisiones(id) on delete cascade,
  hoja            integer not null default 1 check (hoja >= 1),
  x               numeric(6,5) not null check (x >= 0 and x <= 1),
  y               numeric(6,5) not null check (y >= 0 and y <= 1),
  viene_de        bigint references public.documento_pines(id) on delete set null,
  creado_por      bigint,
  creado_nombre   text,
  created_at      timestamptz not null default now(),
  unique (observacion_id, revision_id)
);
create index if not exists documento_pines_de_la_revision on public.documento_pines (documento_id, revision_id);
create index if not exists documento_pines_de_la_observacion on public.documento_pines (observacion_id);

-- Que el pin diga la verdad: la revisión es de ese documento —y no está
-- anulada, si es un pin nuevo—, y la observación es de ese mismo proyecto.
create or replace function public.documento_pin_coherente() returns trigger
  language plpgsql as $$
begin
  if not exists (select 1 from public.documento_revisiones r
                  where r.id = new.revision_id and r.documento_id = new.documento_id
                    and (tg_op = 'UPDATE' or r.anulada_at is null)) then
    raise exception 'Esa revisión no es de ese documento, o está anulada.';
  end if;
  if not exists (select 1 from public.obra_observaciones o
                   join public.documentos d on d.lead_id = o.lead_id
                  where o.id = new.observacion_id and d.id = new.documento_id) then
    raise exception 'Esa observación es de otro proyecto.';
  end if;
  return new;
end;
$$;

drop trigger if exists documento_pin_coherente on public.documento_pines;
create trigger documento_pin_coherente before insert or update on public.documento_pines
  for each row execute function public.documento_pin_coherente();

-- ── Las reglas ───────────────────────────────────────────────────────────────

alter table public.documento_pines enable row level security;
drop policy if exists "por cargo lee" on public.documento_pines;
drop policy if exists "por cargo marca" on public.documento_pines;
drop policy if exists "por cargo corre" on public.documento_pines;
create policy "por cargo lee" on public.documento_pines for select to authenticated
  using (exists (select 1 from public.documentos d where d.id = documento_id));
create policy "por cargo marca" on public.documento_pines for insert to authenticated
  with check (exists (select 1 from public.documentos d where d.id = documento_id));
create policy "por cargo corre" on public.documento_pines for update to authenticated
  using (exists (select 1 from public.documentos d where d.id = documento_id))
  with check (exists (select 1 from public.documentos d where d.id = documento_id));

grant select, insert, update on public.documento_pines to authenticated;
grant select, insert, update, delete on public.documento_pines to service_role;
grant usage, select on sequence public.documento_pines_id_seq to authenticated, service_role;
