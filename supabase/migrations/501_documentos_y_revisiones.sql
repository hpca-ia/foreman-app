-- 501 · Los documentos del proyecto, con sus revisiones y su historia.
--
-- Hernán, 1/12/2026: «gestión documental con versiones… código de documento,
-- disciplina, revisión, estados En curso → Compartido → Aprobado → Archivado,
-- reemplazo de versión que conserva el historial». Y qué entra: «a FOREMAN
-- entra lo PUBLICADO: la revisión que se comparte, se aprueba o se manda a
-- obra»; el trabajo en curso sigue en el Dropbox de la oficina.
--
-- NO ES OTRO CAJÓN DE ARCHIVOS. El archivo de cada revisión es una fila de
-- `proyecto_archivos` (migración 061), que es donde FOREMAN ya guarda los
-- archivos del proyecto. Por eso lo que ya funciona con ella sigue igual: se
-- abre en el mismo visor, se le puede mostrar al cliente, y se le puede pedir
-- que apruebe ESE archivo (migración 191) —que, al ser de una sola revisión,
-- es aprobar esa revisión—.
--
-- `documento_proyectos` — la sigla del proyecto para armar los códigos
--   («RBG» en RBG-ARQ-101). FOREMAN la propone del nombre y se corrige.
--
-- `documentos` — el documento: de qué proyecto, su código (que no se repite
--   dentro del proyecto), título, disciplina y cuál es su revisión vigente.
--
-- `documento_revisiones` — cada revisión:
--     · `revision`  — la letra o el número: A, B, C… o 0, 1, 2…
--     · `emision`   — 'revision' mientras se revisa, 'construccion' desde que
--                     se emite para construir. De ahí sale si lleva letra o
--                     número (organizaciones.revisiones).
--     · `estado`    — en_curso → compartido → aprobado → archivado.
--     · `archivo_id`        — el archivo, en `proyecto_archivos`.
--     · `vista_archivo_id`  — el PDF que acompaña a un CAD o a un modelo, para
--                             poder verlo sin el programa. Opcional.
--     · `vista_previa`      — la primera hoja, como imagen liviana.
--     · `huella`    — el SHA-256 del archivo: prueba de que lo aprobado no
--                     cambió.
--     · `reemplaza_a` / `reemplazada_at` — el mismo patrón de las cotizaciones
--                     (195) y las órdenes de cambio (151): la revisión
--                     anterior no se borra ni se pisa, queda marcada.
--     · `aprobacion_task_id` — el punto del checklist con que se le pidió al
--                     cliente aprobarla, si se le pidió.
--
-- `documento_movimientos` — la historia: quién hizo qué y cuándo. Solo se
--   agrega: no hay regla que deje corregirla ni borrarla.
--
-- `documento_nueva_revision(...)` — sube una revisión de una sola vez: entra
--   la nueva, la anterior queda reemplazada, el documento apunta a la nueva y
--   queda anotado. Todo o nada: no puede quedar un documento con dos vigentes.
--
-- UN ARCHIVO QUE ES UNA REVISIÓN NO SE BORRA desde los archivos del proyecto:
-- la base no deja borrar su fila mientras la revisión exista.
--
-- No cambia ni borra ningún dato existente. Se puede correr más de una vez.

create table if not exists public.documento_proyectos (
  lead_id         bigint primary key references public.leads(id) on delete cascade,
  organizacion_id bigint not null default public.organizacion_actual() references public.organizaciones(id),
  sigla           text not null check (sigla = upper(sigla) and sigla ~ '^[A-Z0-9]{2,8}$'),
  created_at      timestamptz not null default now()
);

create table if not exists public.documentos (
  id                  bigserial primary key,
  organizacion_id     bigint not null default public.organizacion_actual() references public.organizaciones(id),
  lead_id             bigint not null references public.leads(id) on delete cascade,
  codigo              text not null check (length(trim(codigo)) > 0),
  titulo              text not null check (length(trim(titulo)) > 0),
  disciplina_id       bigint references public.documento_disciplinas(id),
  revision_vigente_id bigint,
  creado_por          bigint,
  creado_nombre       text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
-- El código no se repite en el proyecto, se escriba como se escriba.
create unique index if not exists documentos_codigo_del_proyecto on public.documentos (lead_id, upper(trim(codigo)));
create index if not exists documentos_del_proyecto on public.documentos (lead_id, disciplina_id);

create table if not exists public.documento_revisiones (
  id                 bigserial primary key,
  organizacion_id    bigint not null default public.organizacion_actual() references public.organizaciones(id),
  documento_id       bigint not null references public.documentos(id) on delete cascade,
  revision           text not null check (length(trim(revision)) > 0),
  emision            text not null default 'revision' check (emision in ('revision', 'construccion')),
  estado             text not null default 'en_curso' check (estado in ('en_curso', 'compartido', 'aprobado', 'archivado')),
  estado_at          timestamptz not null default now(),
  archivo_id         bigint not null references public.proyecto_archivos(id) on delete restrict,
  vista_archivo_id   bigint references public.proyecto_archivos(id) on delete restrict,
  vista_previa       text,
  huella             text,
  nota               text,
  reemplaza_a        bigint references public.documento_revisiones(id) on delete set null,
  reemplazada_at     timestamptz,
  aprobacion_task_id bigint references public.tasks(id) on delete set null,
  subida_por         bigint,
  subida_nombre      text,
  created_at         timestamptz not null default now(),
  unique (documento_id, revision)
);
create index if not exists documento_revisiones_del_documento on public.documento_revisiones (documento_id, created_at);
create index if not exists documento_revisiones_por_archivo on public.documento_revisiones (archivo_id);
create index if not exists documento_revisiones_por_vista on public.documento_revisiones (vista_archivo_id) where vista_archivo_id is not null;
-- Una sola vigente por documento: la que nadie reemplazó.
create unique index if not exists documento_revisiones_una_vigente on public.documento_revisiones (documento_id) where reemplazada_at is null;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'documentos_revision_vigente_fk') then
    alter table public.documentos add constraint documentos_revision_vigente_fk
      foreign key (revision_vigente_id) references public.documento_revisiones(id) on delete set null;
  end if;
end $$;

create table if not exists public.documento_movimientos (
  id              bigserial primary key,
  organizacion_id bigint not null default public.organizacion_actual() references public.organizaciones(id),
  documento_id    bigint not null references public.documentos(id) on delete cascade,
  revision_id     bigint references public.documento_revisiones(id) on delete set null,
  revision        text,
  que             text not null check (que in ('creado', 'revision', 'estado', 'datos', 'aprobacion')),
  de              text,
  a               text,
  detalle         text,
  autor_id        bigint,
  autor_nombre    text,
  created_at      timestamptz not null default now()
);
create index if not exists documento_movimientos_del_documento on public.documento_movimientos (documento_id, created_at);

create or replace function public.documento_nueva_revision(
  p_documento_id     bigint,
  p_revision         text,
  p_emision          text,
  p_archivo_id       bigint,
  p_vista_archivo_id bigint default null,
  p_vista_previa     text default null,
  p_huella           text default null,
  p_nota             text default null,
  p_autor_id         bigint default null,
  p_autor_nombre     text default null
) returns public.documento_revisiones
language plpgsql
set search_path = public
as $$
declare
  anterior public.documento_revisiones;
  nueva    public.documento_revisiones;
  ahora    timestamptz := now();
begin
  -- El documento se toma primero: dos personas subiendo a la vez entran de a una.
  perform 1 from public.documentos where id = p_documento_id for update;
  if not found then raise exception 'Ese documento ya no existe.'; end if;

  select * into anterior from public.documento_revisiones
   where documento_id = p_documento_id and reemplazada_at is null;

  if anterior.id is not null then
    update public.documento_revisiones set reemplazada_at = ahora where id = anterior.id;
  end if;

  insert into public.documento_revisiones
    (documento_id, revision, emision, archivo_id, vista_archivo_id, vista_previa, huella, nota, reemplaza_a, subida_por, subida_nombre, created_at, estado_at)
  values
    (p_documento_id, trim(p_revision), coalesce(p_emision, 'revision'), p_archivo_id, p_vista_archivo_id, p_vista_previa, p_huella,
     nullif(trim(coalesce(p_nota, '')), ''), anterior.id, p_autor_id, p_autor_nombre, ahora, ahora)
  returning * into nueva;

  update public.documentos set revision_vigente_id = nueva.id, updated_at = ahora where id = p_documento_id;

  insert into public.documento_movimientos (documento_id, revision_id, revision, que, de, a, detalle, autor_id, autor_nombre, created_at)
  values (p_documento_id, nueva.id, nueva.revision, case when anterior.id is null then 'creado' else 'revision' end,
          anterior.revision, nueva.revision, nueva.nota, p_autor_id, p_autor_nombre, ahora);

  return nueva;
end $$;

alter table public.documento_proyectos enable row level security;
drop policy if exists "equipo foreman" on public.documento_proyectos;
create policy "equipo foreman" on public.documento_proyectos for all to authenticated using (true) with check (true);

alter table public.documentos enable row level security;
drop policy if exists "equipo foreman" on public.documentos;
create policy "equipo foreman" on public.documentos for all to authenticated using (true) with check (true);

alter table public.documento_revisiones enable row level security;
drop policy if exists "equipo foreman" on public.documento_revisiones;
create policy "equipo foreman" on public.documento_revisiones for all to authenticated using (true) with check (true);

-- La historia se lee y se agrega. No hay regla para corregirla ni borrarla.
alter table public.documento_movimientos enable row level security;
drop policy if exists "equipo foreman" on public.documento_movimientos;
drop policy if exists "equipo foreman lee" on public.documento_movimientos;
drop policy if exists "equipo foreman anota" on public.documento_movimientos;
create policy "equipo foreman lee" on public.documento_movimientos for select to authenticated using (true);
create policy "equipo foreman anota" on public.documento_movimientos for insert to authenticated with check (true);

grant select, insert, update, delete on public.documento_proyectos, public.documentos, public.documento_revisiones to authenticated, service_role;
grant select, insert on public.documento_movimientos to authenticated;
grant select, insert, update, delete on public.documento_movimientos to service_role;
grant usage, select on sequence public.documentos_id_seq, public.documento_revisiones_id_seq, public.documento_movimientos_id_seq to authenticated, service_role;
revoke all on function public.documento_nueva_revision(bigint, text, text, bigint, bigint, text, text, text, bigint, text) from public, anon;
grant execute on function public.documento_nueva_revision(bigint, text, text, bigint, bigint, text, text, text, bigint, text) to authenticated, service_role;

comment on table public.documentos is
  'Los documentos publicados de un proyecto (planos, memorias, especificaciones), con su código y su revisión vigente.';
comment on table public.documento_revisiones is
  'Cada revisión de un documento. Su archivo es una fila de proyecto_archivos. La vigente es la que tiene reemplazada_at vacío.';
comment on column public.documento_revisiones.huella is
  'SHA-256 del archivo, en hexadecimal: prueba de que lo que se compartió o aprobó no cambió.';
comment on table public.documento_movimientos is
  'La historia de cada documento: creación, revisiones nuevas, cambios de estado y de datos. Solo se agrega.';
