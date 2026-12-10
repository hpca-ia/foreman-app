-- 512 · Observaciones con mark-up, sobre documentos y fotos, y revisiones con fecha.
--
-- Hernán, 9/12/2026, después de ver la 2a: «Planos y documentos son un módulo,
-- en donde solo se ven planos en su versión más actualizada y se comparte con
-- el equipo y externos. El otro módulo es Observaciones, en donde se ponen pins
-- o se hace mark up de planos y PDFs o fotos». Y: «los planos que tienen las
-- observaciones o pins se pueden copiar, con una nueva rev y nueva fecha, para
-- futuras revisiones»; eligió que sea una revisión nueva DENTRO de
-- Observaciones, no una versión nueva del documento.
--
-- 1. LAS REVISIONES DE UN DOCUMENTO EN OBSERVACIONES (`documento_rondas`): la
--    revisión 1, la 2…, cada una con su fecha y la versión del documento sobre
--    la que se hizo. Hay a lo sumo una abierta por documento. Al abrir la
--    siguiente, la abierta se cierra tal como está —cada marca guarda el estado
--    que tenía su observación ese día— y las marcas de lo pendiente se copian a
--    la nueva, sobre la versión más actual del documento. Lo verificado y lo
--    anulado se quedan en la anterior, como historia.
--
-- 2. LAS MARCAS (`observacion_marcas`): la tabla de pines de la 511, que pasa a
--    guardar cualquier marca de una observación —un pin o un dibujo: lápiz,
--    nube, flecha, rectángulo o texto— sobre la hoja de un documento o sobre
--    una foto de la observación. Una observación puede tener varias. `x, y` es
--    el ancla: donde va el pin, o el número del dibujo. El trazo va de 0 a 1,
--    como el punto, para que no dependa del zoom ni de la pantalla.
--
-- Un dibujo no se borra: se marca borrado. Lo de una revisión cerrada no se
-- toca. No toca ninguna tabla de ADMIN. Se puede correr más de una vez.

-- ── 1. Las revisiones de un documento en Observaciones ──────────────────────

create table if not exists public.documento_rondas (
  id              bigserial primary key,
  organizacion_id bigint not null default public.organizacion_actual() references public.organizaciones(id),
  documento_id    bigint not null references public.documentos(id) on delete cascade,
  revision_id     bigint not null references public.documento_revisiones(id),
  numero          integer not null check (numero >= 1),
  fecha           date not null default ((now() at time zone 'America/Guayaquil')::date),
  cerrada_at      timestamptz,
  creado_por      bigint,
  creado_nombre   text,
  created_at      timestamptz not null default now(),
  unique (documento_id, numero)
);
-- El día es el de Ecuador: el reloj de la base está en Londres, y a las ocho de
-- la noche en Quito allá ya es mañana.
alter table public.documento_rondas alter column fecha set default ((now() at time zone 'America/Guayaquil')::date);

-- ── 2. Las marcas: la tabla de pines de la 511, con lo que le falta ─────────

do $$
begin
  if to_regclass('public.observacion_marcas') is null and to_regclass('public.documento_pines') is not null then
    alter table public.documento_pines rename to observacion_marcas;
    alter sequence if exists public.documento_pines_id_seq rename to observacion_marcas_id_seq;
    alter index if exists public.documento_pines_de_la_revision rename to observacion_marcas_de_la_revision;
    alter index if exists public.documento_pines_de_la_observacion rename to observacion_marcas_de_la_observacion;
  end if;
end $$;

alter table public.observacion_marcas
  add column if not exists ronda_id         bigint references public.documento_rondas(id) on delete cascade,
  add column if not exists foto_id          bigint references public.observacion_fotos(id) on delete cascade,
  add column if not exists tipo             text not null default 'pin',
  add column if not exists trazo            jsonb,
  add column if not exists color            text,
  add column if not exists texto            text,
  add column if not exists estado_al_cerrar text,
  add column if not exists borrada_at       timestamptz,
  add column if not exists borrada_por      bigint;

-- Sobre una foto no hay documento ni revisión. Y una observación ya puede
-- tener varias marcas en la misma revisión (un pin y sus dibujos).
alter table public.observacion_marcas alter column documento_id drop not null;
alter table public.observacion_marcas alter column revision_id drop not null;
alter table public.observacion_marcas drop constraint if exists documento_pines_observacion_id_revision_id_key;

create index if not exists observacion_marcas_de_la_ronda on public.observacion_marcas (ronda_id);
create index if not exists observacion_marcas_de_la_foto on public.observacion_marcas (foto_id);

-- Los pines que ya había (la 2a, solo en la base de pruebas del CDE): cada
-- versión del documento que tiene pines pasa a ser una revisión de
-- Observaciones, en orden; la última queda abierta y las otras, cerradas.
insert into public.documento_rondas (organizacion_id, documento_id, revision_id, numero, fecha, cerrada_at, created_at)
select g.organizacion_id, g.documento_id, g.revision_id, g.numero, (g.desde at time zone 'America/Guayaquil')::date,
       case when g.numero < g.cuantas then now() end, g.desde
  from (select m.organizacion_id, m.documento_id, m.revision_id, m.desde,
               row_number() over (partition by m.documento_id order by r.created_at, r.id) as numero,
               count(*) over (partition by m.documento_id) as cuantas
          from (select organizacion_id, documento_id, revision_id, min(created_at) as desde
                  from public.observacion_marcas
                 where foto_id is null and ronda_id is null
                 group by organizacion_id, documento_id, revision_id) m
          join public.documento_revisiones r on r.id = m.revision_id) g
 where not exists (select 1 from public.documento_rondas x where x.documento_id = g.documento_id);

update public.observacion_marcas m set ronda_id = r.id
  from public.documento_rondas r
 where m.ronda_id is null and m.foto_id is null and r.documento_id = m.documento_id and r.revision_id = m.revision_id;

update public.observacion_marcas m set estado_al_cerrar = o.estado
  from public.documento_rondas r, public.obra_observaciones o
 where m.ronda_id = r.id and r.cerrada_at is not null and o.id = m.observacion_id and m.estado_al_cerrar is null;

-- A lo sumo una revisión abierta por documento.
create unique index if not exists documento_rondas_una_abierta on public.documento_rondas (documento_id) where cerrada_at is null;

-- Lo que una marca puede ser.
alter table public.observacion_marcas drop constraint if exists observacion_marcas_tipo;
alter table public.observacion_marcas add constraint observacion_marcas_tipo
  check (tipo in ('pin', 'lapiz', 'nube', 'flecha', 'rect', 'texto'));
alter table public.observacion_marcas drop constraint if exists observacion_marcas_sobre_que;
alter table public.observacion_marcas add constraint observacion_marcas_sobre_que check (
  (foto_id is null and documento_id is not null and revision_id is not null and ronda_id is not null)
  or (foto_id is not null and documento_id is null and revision_id is null and ronda_id is null));
alter table public.observacion_marcas drop constraint if exists observacion_marcas_trazo;
-- Con CASE, y no con OR: un trazo vacío (null) no tiene que dejar pasar un dibujo.
alter table public.observacion_marcas add constraint observacion_marcas_trazo check (
  case when tipo = 'pin' then true
       when jsonb_typeof(trazo) = 'array' then jsonb_array_length(trazo) between 1 and 2000
       else false end);
alter table public.observacion_marcas drop constraint if exists observacion_marcas_color;
alter table public.observacion_marcas add constraint observacion_marcas_color
  check (color is null or color ~ '^#[0-9A-Fa-f]{6}$');
alter table public.observacion_marcas drop constraint if exists observacion_marcas_texto;
alter table public.observacion_marcas add constraint observacion_marcas_texto
  check (texto is null or length(texto) <= 500);
alter table public.observacion_marcas drop constraint if exists observacion_marcas_estado_al_cerrar;
alter table public.observacion_marcas add constraint observacion_marcas_estado_al_cerrar
  check (estado_al_cerrar is null or estado_al_cerrar in ('abierta', 'en_proceso', 'resuelta', 'verificada', 'anulada'));

-- Que la marca diga la verdad. Sobre una foto: la foto es de esa observación.
-- Sobre un documento: la versión es de ese documento —y no está anulada, si es
-- una marca nueva—, la observación es de ese proyecto y la revisión de
-- Observaciones es de ese documento y de esa versión. Y lo de una revisión
-- cerrada no se toca: es cómo estaba ese día.
create or replace function public.observacion_marca_coherente() returns trigger
  language plpgsql as $$
declare
  ronda public.documento_rondas%rowtype;
begin
  if tg_op = 'UPDATE' and old.ronda_id is not null
     and exists (select 1 from public.documento_rondas r where r.id = old.ronda_id and r.cerrada_at is not null) then
    raise exception 'Esa revisión ya se cerró: queda como estaba.';
  end if;
  if new.foto_id is not null then
    if not exists (select 1 from public.observacion_fotos f where f.id = new.foto_id and f.observacion_id = new.observacion_id) then
      raise exception 'Esa foto no es de esa observación.';
    end if;
    return new;
  end if;
  if not exists (select 1 from public.documento_revisiones r
                  where r.id = new.revision_id and r.documento_id = new.documento_id
                    and (tg_op = 'UPDATE' or r.anulada_at is null)) then
    raise exception 'Esa versión no es de ese documento, o está anulada.';
  end if;
  if not exists (select 1 from public.obra_observaciones o
                   join public.documentos d on d.lead_id = o.lead_id
                  where o.id = new.observacion_id and d.id = new.documento_id) then
    raise exception 'Esa observación es de otro proyecto.';
  end if;
  select * into ronda from public.documento_rondas r where r.id = new.ronda_id;
  if not found or ronda.documento_id <> new.documento_id or ronda.revision_id <> new.revision_id then
    raise exception 'Esa revisión de Observaciones no es de ese documento.';
  end if;
  if tg_op = 'INSERT' and ronda.cerrada_at is not null then
    raise exception 'Esa revisión ya se cerró: se marca en la que está abierta.';
  end if;
  return new;
end;
$$;

drop trigger if exists documento_pin_coherente on public.observacion_marcas;
drop trigger if exists observacion_marca_coherente on public.observacion_marcas;
create trigger observacion_marca_coherente before insert or update on public.observacion_marcas
  for each row execute function public.observacion_marca_coherente();
drop function if exists public.documento_pin_coherente();

-- ── Las revisiones: la abierta, y la siguiente ──────────────────────────────

-- La revisión abierta de un documento en Observaciones. Si no tiene ninguna,
-- abre la siguiente sobre la versión vigente: la primera marca la crea sola.
-- La fecha la manda la pantalla; si no la manda, la de hoy en Ecuador.
drop function if exists public.documento_ronda_abierta(bigint, bigint, text);
create or replace function public.documento_ronda_abierta(p_documento bigint, p_fecha date default null, p_autor_id bigint default null, p_autor_nombre text default null)
returns public.documento_rondas
language plpgsql as $$
declare
  abierta public.documento_rondas%rowtype;
  vigente bigint;
begin
  perform pg_advisory_xact_lock(hashtext('documento_rondas'), p_documento::integer);
  select * into abierta from public.documento_rondas where documento_id = p_documento and cerrada_at is null;
  if found then return abierta; end if;
  -- La regla por cargo vale acá: si no lo ve, no hay vigente.
  select d.revision_vigente_id into vigente from public.documentos d where d.id = p_documento;
  if vigente is null then raise exception 'Ese documento no tiene una versión para marcar.'; end if;
  insert into public.documento_rondas (documento_id, revision_id, numero, fecha, creado_por, creado_nombre)
  values (p_documento, vigente,
          (select coalesce(max(numero), 0) + 1 from public.documento_rondas where documento_id = p_documento),
          coalesce(p_fecha, (now() at time zone 'America/Guayaquil')::date), p_autor_id, p_autor_nombre)
  returning * into abierta;
  return abierta;
end;
$$;

-- Una revisión nueva (Hernán, 9/12/2026, «la A»): la abierta se cierra tal
-- como está y lo pendiente se copia a la nueva, con la fecha que se diga y
-- sobre la versión más actual del documento. Cada copia dice de cuál viene y
-- conserva quién la dibujó.
create or replace function public.documento_nueva_ronda(p_documento bigint, p_fecha date default null, p_autor_id bigint default null, p_autor_nombre text default null)
returns public.documento_rondas
language plpgsql as $$
declare
  vieja public.documento_rondas%rowtype;
  nueva public.documento_rondas%rowtype;
  vigente bigint;
begin
  perform pg_advisory_xact_lock(hashtext('documento_rondas'), p_documento::integer);
  select d.revision_vigente_id into vigente from public.documentos d where d.id = p_documento;
  if vigente is null then raise exception 'Ese documento no tiene una versión para marcar.'; end if;
  select * into vieja from public.documento_rondas where documento_id = p_documento and cerrada_at is null;
  if found then
    update public.observacion_marcas m set estado_al_cerrar = o.estado
      from public.obra_observaciones o
     where m.ronda_id = vieja.id and o.id = m.observacion_id;
    update public.documento_rondas set cerrada_at = now() where id = vieja.id;
  end if;
  insert into public.documento_rondas (documento_id, revision_id, numero, fecha, creado_por, creado_nombre)
  values (p_documento, vigente,
          (select coalesce(max(numero), 0) + 1 from public.documento_rondas where documento_id = p_documento),
          coalesce(p_fecha, (now() at time zone 'America/Guayaquil')::date), p_autor_id, p_autor_nombre)
  returning * into nueva;
  if vieja.id is not null then
    insert into public.observacion_marcas
      (organizacion_id, observacion_id, documento_id, revision_id, ronda_id, hoja, x, y, tipo, trazo, color, texto, viene_de, creado_por, creado_nombre)
    select m.organizacion_id, m.observacion_id, p_documento, vigente, nueva.id, m.hoja, m.x, m.y, m.tipo, m.trazo, m.color, m.texto,
           m.id, m.creado_por, m.creado_nombre
      from public.observacion_marcas m
      join public.obra_observaciones o on o.id = m.observacion_id
     where m.ronda_id = vieja.id and m.borrada_at is null
       and o.estado in ('abierta', 'en_proceso', 'resuelta')
     order by m.id;
  end if;
  return nueva;
end;
$$;

-- ── Las reglas ───────────────────────────────────────────────────────────────
-- Las de los documentos (502): una revisión, o una marca sobre un documento, la
-- ve quien ve ese documento. Una marca sobre una foto, quien ve la observación.

alter table public.documento_rondas enable row level security;
drop policy if exists "por cargo lee" on public.documento_rondas;
drop policy if exists "por cargo abre" on public.documento_rondas;
drop policy if exists "por cargo cierra" on public.documento_rondas;
create policy "por cargo lee" on public.documento_rondas for select to authenticated
  using (exists (select 1 from public.documentos d where d.id = documento_id));
create policy "por cargo abre" on public.documento_rondas for insert to authenticated
  with check (exists (select 1 from public.documentos d where d.id = documento_id));
create policy "por cargo cierra" on public.documento_rondas for update to authenticated
  using (exists (select 1 from public.documentos d where d.id = documento_id))
  with check (exists (select 1 from public.documentos d where d.id = documento_id));

alter table public.observacion_marcas enable row level security;
drop policy if exists "por cargo lee" on public.observacion_marcas;
drop policy if exists "por cargo marca" on public.observacion_marcas;
drop policy if exists "por cargo corre" on public.observacion_marcas;
create policy "por cargo lee" on public.observacion_marcas for select to authenticated
  using ((documento_id is not null and exists (select 1 from public.documentos d where d.id = documento_id))
      or (documento_id is null and exists (select 1 from public.obra_observaciones o where o.id = observacion_id)));
create policy "por cargo marca" on public.observacion_marcas for insert to authenticated
  with check ((documento_id is not null and exists (select 1 from public.documentos d where d.id = documento_id))
           or (documento_id is null and exists (select 1 from public.obra_observaciones o where o.id = observacion_id)));
create policy "por cargo corre" on public.observacion_marcas for update to authenticated
  using ((documento_id is not null and exists (select 1 from public.documentos d where d.id = documento_id))
      or (documento_id is null and exists (select 1 from public.obra_observaciones o where o.id = observacion_id)))
  with check ((documento_id is not null and exists (select 1 from public.documentos d where d.id = documento_id))
           or (documento_id is null and exists (select 1 from public.obra_observaciones o where o.id = observacion_id)));

grant select, insert, update on public.documento_rondas to authenticated;
grant select, insert, update, delete on public.documento_rondas to service_role;
grant usage, select on sequence public.documento_rondas_id_seq to authenticated, service_role;
grant select, insert, update on public.observacion_marcas to authenticated;
grant select, insert, update, delete on public.observacion_marcas to service_role;
grant usage, select on sequence public.observacion_marcas_id_seq to authenticated, service_role;

revoke all on function public.documento_ronda_abierta(bigint, date, bigint, text) from public, anon;
grant execute on function public.documento_ronda_abierta(bigint, date, bigint, text) to authenticated, service_role;
revoke all on function public.documento_nueva_ronda(bigint, date, bigint, text) from public, anon;
grant execute on function public.documento_nueva_ronda(bigint, date, bigint, text) to authenticated, service_role;
