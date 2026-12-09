-- 508 · El envío formal (transmittal).
--
-- Hernán, 9/12/2026, al aprobar el diseño: dejar constancia de que tal día se
-- le mandaron tales planos, en tal revisión, a tal persona, y para qué.
--
-- `documento_envios`       el envío: su número corrido por proyecto
--                          (RBG-ENV-001), a quién va, para qué y quién lo mandó.
-- `documento_envio_items`  lo que llevó, CONGELADO: el código, el título y la
--                          revisión se copian acá. Aunque después cambie el
--                          título o salga una revisión nueva, el envío sigue
--                          diciendo qué se mandó ese día.
--
-- UN ENVÍO NO SE CORRIGE NI SE BORRA: es una constancia. Si salió mal, se hace
-- otro. Por eso no hay regla para cambiarlo.
--
-- Todo de una vez, en la base (documento_nuevo_envio): el número no se repite
-- aunque dos personas manden a la vez; las revisiones que estaban «En curso»
-- se liberan —mandarle un plano a alguien de afuera es liberarlo—; y si va a
-- un externo con enlace, esos documentos pasan a estar entre los que ve.
--
-- Sigue la regla por cargo de la 502: nadie manda un documento que no ve.
--
-- No toca ninguna tabla existente, salvo la lista de lo que sabe decir la
-- historia. Se puede correr más de una vez.

create table if not exists public.documento_envios (
  id              bigserial primary key,
  organizacion_id bigint not null default public.organizacion_actual() references public.organizaciones(id),
  lead_id         bigint not null references public.leads(id) on delete cascade,
  numero          integer not null check (numero > 0),
  codigo          text not null,
  -- A quién: un externo con enlace (y entonces se sabe si lo abrió), o
  -- cualquier otra persona, de la que queda el nombre.
  acceso_id       bigint references public.documento_accesos(id) on delete set null,
  para_nombre     text not null check (length(trim(para_nombre)) > 0),
  para_empresa    text,
  para_email      text,
  proposito       text not null check (proposito in ('informacion', 'revision', 'aprobacion', 'construccion')),
  nota            text,
  enviado_por     bigint,
  enviado_nombre  text,
  created_at      timestamptz not null default now(),
  unique (lead_id, numero)
);
create index if not exists documento_envios_del_proyecto on public.documento_envios (lead_id, created_at desc);

create table if not exists public.documento_envio_items (
  id              bigserial primary key,
  organizacion_id bigint not null default public.organizacion_actual() references public.organizaciones(id),
  envio_id        bigint not null references public.documento_envios(id) on delete cascade,
  documento_id    bigint references public.documentos(id) on delete set null,
  revision_id     bigint references public.documento_revisiones(id) on delete set null,
  codigo          text not null,
  titulo          text not null,
  revision        text not null,
  emision         text,
  unique (envio_id, revision_id)
);
create index if not exists documento_envio_items_del_envio on public.documento_envio_items (envio_id);
create index if not exists documento_envio_items_del_documento on public.documento_envio_items (documento_id);

-- La historia aprende a decir «se envió».
alter table public.documento_movimientos drop constraint if exists documento_movimientos_que_check;
alter table public.documento_movimientos add constraint documento_movimientos_que_check
  check (que in ('creado', 'revision', 'estado', 'datos', 'aprobacion', 'anulada', 'cliente', 'envio'));

create or replace function public.documento_nuevo_envio(
  p_lead_id      bigint,
  p_revisiones   bigint[],
  p_proposito    text,
  p_para_nombre  text,
  p_para_empresa text   default null,
  p_para_email   text   default null,
  p_acceso_id    bigint default null,
  p_nota         text   default null,
  p_autor_id     bigint default null,
  p_autor_nombre text   default null
) returns public.documento_envios
language plpgsql
as $$
declare
  envio   public.documento_envios;
  acceso  public.documento_accesos;
  r       record;
  sigla   text;
  n       integer;
  cuantas integer := 0;
begin
  if coalesce(cardinality(p_revisiones), 0) = 0 then raise exception 'Falta elegir qué se manda.'; end if;
  if length(trim(coalesce(p_para_nombre, ''))) = 0 then raise exception 'Falta a quién se le manda.'; end if;
  if p_acceso_id is not null then
    select * into acceso from public.documento_accesos where id = p_acceso_id and lead_id = p_lead_id;
    if not found then raise exception 'Ese externo no es de este proyecto.'; end if;
  end if;

  -- Un envío por vez en cada proyecto: así el número no se repite ni saltea.
  perform pg_advisory_xact_lock(hashtext('documento_envios'), p_lead_id::integer);
  select coalesce(max(numero), 0) + 1 into n from public.documento_envios where lead_id = p_lead_id;
  select p.sigla into sigla from public.documento_proyectos p where p.lead_id = p_lead_id;

  insert into public.documento_envios
    (lead_id, numero, codigo, acceso_id, para_nombre, para_empresa, para_email, proposito, nota, enviado_por, enviado_nombre)
  values
    (p_lead_id, n, coalesce(sigla, 'PR' || p_lead_id) || '-ENV-' || lpad(n::text, 3, '0'), p_acceso_id, trim(p_para_nombre),
     nullif(trim(coalesce(p_para_empresa, '')), ''), nullif(trim(coalesce(p_para_email, '')), ''), p_proposito,
     nullif(trim(coalesce(p_nota, '')), ''), p_autor_id, p_autor_nombre)
  returning * into envio;

  -- Solo lo que quien manda ve (la regla por cargo ya filtra acá), de este
  -- proyecto, y que no esté anulado.
  for r in
    select x.id as revision_id, x.revision, x.emision, x.estado, d.id as documento_id, d.codigo, d.titulo
      from public.documento_revisiones x
      join public.documentos d on d.id = x.documento_id
     where x.id = any(p_revisiones) and d.lead_id = p_lead_id and x.anulada_at is null
     order by d.codigo
  loop
    insert into public.documento_envio_items (envio_id, documento_id, revision_id, codigo, titulo, revision, emision)
    values (envio.id, r.documento_id, r.revision_id, r.codigo, r.titulo, r.revision, r.emision);
    -- Mandarlo es liberarlo.
    if r.estado = 'en_curso' then
      update public.documento_revisiones set estado = 'compartido', estado_at = now() where id = r.revision_id;
    end if;
    insert into public.documento_movimientos (documento_id, revision_id, revision, que, a, detalle, autor_id, autor_nombre)
    values (r.documento_id, r.revision_id, r.revision, 'envio', envio.codigo, trim(p_para_nombre), p_autor_id, p_autor_nombre);
    -- Si va a un externo con enlace, desde ahora lo tiene entre lo que ve.
    if p_acceso_id is not null then
      insert into public.documento_acceso_items (acceso_id, documento_id) values (p_acceso_id, r.documento_id)
      on conflict do nothing;
    end if;
    cuantas := cuantas + 1;
  end loop;

  if cuantas <> cardinality(p_revisiones) then
    raise exception 'Algo de lo elegido ya no se puede mandar: se anuló, no es de este proyecto o no lo ves. Volvé a elegir.';
  end if;
  return envio;
end;
$$;

-- ── Las reglas ───────────────────────────────────────────────────────────────

-- El envío lo ve todo el equipo: dice a quién se le mandó algo y cuándo. Lo
-- que llevó, cada uno lo ve según su cargo (abajo). Se crea; no se cambia.
alter table public.documento_envios enable row level security;
drop policy if exists "equipo foreman lee" on public.documento_envios;
drop policy if exists "equipo foreman envía" on public.documento_envios;
create policy "equipo foreman lee" on public.documento_envios for select to authenticated using (true);
create policy "equipo foreman envía" on public.documento_envios for insert to authenticated with check (true);

alter table public.documento_envio_items enable row level security;
drop policy if exists "por cargo lee" on public.documento_envio_items;
drop policy if exists "por cargo envía" on public.documento_envio_items;
create policy "por cargo lee" on public.documento_envio_items for select to authenticated
  using (documento_id is null or exists (select 1 from public.documentos d where d.id = documento_id));
create policy "por cargo envía" on public.documento_envio_items for insert to authenticated
  with check (exists (select 1 from public.documentos d where d.id = documento_id));

grant select, insert on public.documento_envios, public.documento_envio_items to authenticated;
grant select, insert, update, delete on public.documento_envios, public.documento_envio_items to service_role;
grant usage, select on sequence public.documento_envios_id_seq, public.documento_envio_items_id_seq to authenticated, service_role;
revoke all on function public.documento_nuevo_envio(bigint, bigint[], text, text, text, text, bigint, text, bigint, text) from public, anon;
grant execute on function public.documento_nuevo_envio(bigint, bigint[], text, text, text, text, bigint, text, bigint, text) to authenticated, service_role;
