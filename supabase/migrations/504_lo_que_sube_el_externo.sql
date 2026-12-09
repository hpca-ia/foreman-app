-- 504 · Lo que sube un externo: la bandeja de Recibidos.
--
-- Hernán, 1/12/2026: «Ing. Pérez puede verlo, comentarlos y subir
-- actualizaciones»; y «se puede generar un link no solo para que vea archivos,
-- sino también para subir info».
--
-- Con su enlace, el externo que tiene permiso (`documento_accesos.puede_subir`,
-- ya está desde la 503) sube un archivo: una actualización de uno de sus
-- documentos, o uno nuevo que propone.
--
-- LO QUE SUBE NO ES UNA REVISIÓN. Queda acá, en Recibidos, hasta que alguien
-- del equipo lo acepta —y entonces entra como revisión nueva, con su letra o
-- su número— o lo devuelve con un motivo, que el externo ve en su enlace.
-- Nadie de afuera reemplaza un plano vigente por su cuenta.
--
-- El archivo va directo al depósito con un permiso de un solo uso que le da el
-- servidor; la fila la anota el servidor. Desde la app, el equipo solo lee y
-- resuelve. Sigue la regla por cargo de la 502 cuando es de un documento.
--
-- No toca ninguna tabla existente. Se puede correr más de una vez.

create table if not exists public.documento_recibidos (
  id              bigserial primary key,
  organizacion_id bigint not null default public.organizacion_actual() references public.organizaciones(id),
  lead_id         bigint not null references public.leads(id) on delete cascade,
  acceso_id       bigint references public.documento_accesos(id) on delete set null,
  -- De quién vino, copiado: si el enlace se borrara, se sigue sabiendo.
  de_nombre       text,
  -- Sobre qué documento. Vacío = propone uno nuevo, con este título.
  documento_id    bigint references public.documentos(id) on delete set null,
  titulo          text,
  nota            text,
  storage_path    text not null,
  nombre          text not null,
  tamano          bigint,
  estado          text not null default 'recibido' check (estado in ('recibido', 'aceptado', 'devuelto')),
  -- Por qué se devolvió: lo lee el externo.
  motivo          text,
  -- En qué revisión terminó, si se aceptó.
  revision_id     bigint references public.documento_revisiones(id) on delete set null,
  resuelto_por    bigint,
  resuelto_nombre text,
  resuelto_at     timestamptz,
  created_at      timestamptz not null default now(),
  check (estado <> 'devuelto' or length(trim(coalesce(motivo, ''))) > 0)
);
create index if not exists documento_recibidos_del_proyecto on public.documento_recibidos (lead_id, estado);
create index if not exists documento_recibidos_del_acceso on public.documento_recibidos (acceso_id, created_at desc);

alter table public.documento_recibidos enable row level security;
drop policy if exists "por cargo lee" on public.documento_recibidos;
drop policy if exists "por cargo resuelve" on public.documento_recibidos;
-- Lo que propone un documento nuevo lo ve todo el equipo; lo que actualiza uno
-- que ya está, quien ve ese documento.
create policy "por cargo lee" on public.documento_recibidos for select to authenticated
  using (documento_id is null or exists (select 1 from public.documentos d where d.id = documento_id));
create policy "por cargo resuelve" on public.documento_recibidos for update to authenticated
  using (documento_id is null or exists (select 1 from public.documentos d where d.id = documento_id))
  with check (true);

grant select, update on public.documento_recibidos to authenticated;
grant select, insert, update, delete on public.documento_recibidos to service_role;
grant usage, select on sequence public.documento_recibidos_id_seq to service_role;
