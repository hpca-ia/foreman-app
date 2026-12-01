-- 503 · El enlace del externo, lo que se le eligió para ver, y los comentarios.
--
-- Hernán, 1/12/2026: «externos solo por enlace con caducidad»; «los externos
-- solo ven archivos elegidos»; «Ing. Pérez puede verlo, comentarlos y subir
-- actualizaciones»; «los externos que suban documentos deben poder ver
-- comentarios de planos».
--
-- `documento_accesos`       el enlace de una persona de afuera en un proyecto:
--                           quién es, hasta cuándo vale y si se lo cortó.
-- `documento_acceso_items`  los documentos que esa persona ve. Uno por uno.
-- `documento_comentarios`   lo que se comenta de un documento. Lo escribe
--                           alguien del equipo o alguien de afuera; `interno`
--                           es el que no sale por ningún enlace.
-- `documento_aperturas`     cuándo abrió el enlace y qué descargó.
--
-- EL EXTERNO NO TIENE USUARIO NI SESIÓN. No toca ninguna de estas tablas: todo
-- lo que ve y escribe pasa por el servidor (api/documentos.js), que comprueba
-- su enlace en cada pedido. Por eso acá no hay ninguna regla para `anon`.
--
-- Los comentarios y lo elegido siguen la regla por cargo de la 502: quien no
-- ve el documento no ve sus comentarios ni puede dárselo a nadie de afuera.
-- Un comentario no se corrige ni se borra, como la historia.
--
-- No toca ninguna tabla existente. Se puede correr más de una vez.

create table if not exists public.documento_accesos (
  id                 bigserial primary key,
  organizacion_id    bigint not null default public.organizacion_actual() references public.organizaciones(id),
  lead_id            bigint not null references public.leads(id) on delete cascade,
  nombre             text not null check (length(trim(nombre)) > 0),
  empresa            text,
  email              text,
  -- La llave del enlace. La arma la app al azar; es larga para
  -- que no se pueda adivinar.
  token              text not null unique check (length(token) >= 40),
  vence_el           date,
  cortado_at         timestamptz,
  -- Para la entrega siguiente (1b-3): si además puede subir actualizaciones.
  puede_subir        boolean not null default false,
  ultima_apertura_at timestamptz,
  creado_por         bigint,
  creado_nombre      text,
  created_at         timestamptz not null default now()
);
create index if not exists documento_accesos_del_proyecto on public.documento_accesos (lead_id);

create table if not exists public.documento_acceso_items (
  acceso_id    bigint not null references public.documento_accesos(id) on delete cascade,
  documento_id bigint not null references public.documentos(id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (acceso_id, documento_id)
);
create index if not exists documento_acceso_items_del_documento on public.documento_acceso_items (documento_id);

create table if not exists public.documento_comentarios (
  id              bigserial primary key,
  organizacion_id bigint not null default public.organizacion_actual() references public.organizaciones(id),
  documento_id    bigint not null references public.documentos(id) on delete cascade,
  -- Sobre qué revisión se comentó: «en la B, el eje 3 está corrido».
  revision        text,
  texto           text not null check (length(trim(texto)) > 0 and length(texto) <= 4000),
  -- Uno de los dos: alguien del equipo o alguien de afuera.
  autor_id        bigint,
  acceso_id       bigint references public.documento_accesos(id) on delete set null,
  autor_nombre    text,
  interno         boolean not null default false,
  created_at      timestamptz not null default now(),
  -- Lo de afuera nunca es «solo para el equipo».
  check (not (interno and acceso_id is not null))
);
create index if not exists documento_comentarios_del_documento on public.documento_comentarios (documento_id, created_at);

create table if not exists public.documento_aperturas (
  id           bigserial primary key,
  acceso_id    bigint not null references public.documento_accesos(id) on delete cascade,
  que          text not null check (que in ('abrio', 'descargo')),
  documento_id bigint references public.documentos(id) on delete set null,
  revision     text,
  created_at   timestamptz not null default now()
);
create index if not exists documento_aperturas_del_acceso on public.documento_aperturas (acceso_id, created_at desc);

-- Todas las tablas del CDE llevan su organización, también estas dos que
-- cuelgan de otra: es lo que va a separar a una empresa de otra.
alter table public.documento_acceso_items add column if not exists organizacion_id bigint not null default public.organizacion_actual() references public.organizaciones(id);
alter table public.documento_aperturas    add column if not exists organizacion_id bigint not null default public.organizacion_actual() references public.organizaciones(id);

-- ── Las reglas ───────────────────────────────────────────────────────────────

alter table public.documento_accesos enable row level security;
drop policy if exists "equipo foreman" on public.documento_accesos;
create policy "equipo foreman" on public.documento_accesos for all to authenticated using (true) with check (true);

-- Lo elegido: se ve y se cambia solo si uno ve el documento.
alter table public.documento_acceso_items enable row level security;
drop policy if exists "por cargo" on public.documento_acceso_items;
create policy "por cargo" on public.documento_acceso_items for all to authenticated
  using (exists (select 1 from public.documentos d where d.id = documento_id))
  with check (exists (select 1 from public.documentos d where d.id = documento_id));

-- Los comentarios: se leen y se escriben si uno ve el documento. Desde la app
-- solo se escribe como equipo: lo de afuera lo anota el servidor.
alter table public.documento_comentarios enable row level security;
drop policy if exists "por cargo lee" on public.documento_comentarios;
drop policy if exists "por cargo comenta" on public.documento_comentarios;
create policy "por cargo lee" on public.documento_comentarios for select to authenticated
  using (exists (select 1 from public.documentos d where d.id = documento_id));
create policy "por cargo comenta" on public.documento_comentarios for insert to authenticated
  with check (acceso_id is null and exists (select 1 from public.documentos d where d.id = documento_id));

-- Las aperturas las anota el servidor; el equipo solo las lee.
alter table public.documento_aperturas enable row level security;
drop policy if exists "equipo foreman lee" on public.documento_aperturas;
create policy "equipo foreman lee" on public.documento_aperturas for select to authenticated using (true);

grant select, insert, update, delete on public.documento_accesos, public.documento_acceso_items to authenticated, service_role;
grant select, insert on public.documento_comentarios to authenticated;
grant select on public.documento_aperturas to authenticated;
grant select, insert, update, delete on public.documento_comentarios, public.documento_aperturas to service_role;
grant usage, select on sequence public.documento_accesos_id_seq, public.documento_comentarios_id_seq to authenticated, service_role;
grant usage, select on sequence public.documento_aperturas_id_seq to service_role;
