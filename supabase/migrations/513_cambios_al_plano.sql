-- 513 · El pin es la observación de obra; el mark-up, un cambio que se le pide al plano.
--
-- Hernán, 9/12/2026, al recibir la entrega 1 de Observaciones: «Importante que
-- esto se vea como plano con sus pines o markups… pero también como listado» y
-- «los pines y observaciones escritas van de la mano. Markup puede ser
-- observaciones de un plano para generar cambios en plano o dibujo». Aprobó la
-- propuesta («Si»):
--
-- 1. LOS CAMBIOS AL PLANO (`documento_cambios`): qué hay que cambiar en el
--    dibujo y quién lo cambia, con su número en el documento (M1, M2…), que no
--    se corre. Queda pendiente, incorporado en una versión del documento, o
--    descartado con su motivo. No es una observación de obra: no va a la lista
--    de Observaciones ni al enlace del cliente.
-- 2. DE QUIÉN ES CADA MARCA: en el plano, un pin es de una observación de obra
--    y un dibujo es de un cambio. Sobre una foto se sigue dibujando para su
--    observación.
-- 3. LA REVISIÓN NUEVA: al empezarla sobre una versión nueva del documento, se
--    dice qué cambios incorporó; los pendientes pasan a la revisión nueva, como
--    las observaciones pendientes.
--
-- No toca ninguna tabla de ADMIN. No borra nada. Se puede correr más de una vez.

-- ── 1. Los cambios al plano ──────────────────────────────────────────────────

create table if not exists public.documento_cambios (
  id                 bigserial primary key,
  organizacion_id    bigint not null default public.organizacion_actual() references public.organizaciones(id),
  documento_id       bigint not null references public.documentos(id) on delete cascade,
  numero             integer not null check (numero >= 1),
  texto              text not null,
  estado             text not null default 'pendiente',
  responsable_id     bigint,
  responsable_nombre text,
  incorporado_en     bigint references public.documento_revisiones(id),
  motivo             text,
  cerrado_por        bigint,
  cerrado_nombre     text,
  cerrado_at         timestamptz,
  creado_por         bigint,
  creado_nombre      text,
  created_at         timestamptz not null default now(),
  unique (documento_id, numero)
);

alter table public.documento_cambios drop constraint if exists documento_cambios_texto;
alter table public.documento_cambios add constraint documento_cambios_texto
  check (length(btrim(texto)) between 1 and 2000);
alter table public.documento_cambios drop constraint if exists documento_cambios_motivo;
alter table public.documento_cambios add constraint documento_cambios_motivo
  check (motivo is null or length(motivo) <= 1000);
-- Incorporado dice en qué versión; descartado, por qué.
alter table public.documento_cambios drop constraint if exists documento_cambios_estado;
alter table public.documento_cambios add constraint documento_cambios_estado check (
  case estado when 'pendiente' then incorporado_en is null
              when 'incorporado' then incorporado_en is not null
              when 'descartado' then incorporado_en is null and length(btrim(coalesce(motivo, ''))) > 0
              else false end);

-- El número lo pone la base: el siguiente del documento, aunque dos lo pidan a
-- la vez. Un cambio no se pasa a otro documento ni cambia de número, y se
-- incorpora en una versión de su documento.
create or replace function public.documento_cambio_coherente() returns trigger
  language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtext('documento_cambios'), new.documento_id::integer);
    select coalesce(max(c.numero), 0) + 1 into new.numero from public.documento_cambios c where c.documento_id = new.documento_id;
  elsif new.documento_id <> old.documento_id or new.numero <> old.numero then
    raise exception 'Un cambio no se pasa a otro documento ni cambia de número.';
  end if;
  if new.incorporado_en is not null and not exists (
       select 1 from public.documento_revisiones r where r.id = new.incorporado_en and r.documento_id = new.documento_id) then
    raise exception 'Esa versión no es de ese documento.';
  end if;
  return new;
end;
$$;

drop trigger if exists documento_cambio_coherente on public.documento_cambios;
create trigger documento_cambio_coherente before insert or update on public.documento_cambios
  for each row execute function public.documento_cambio_coherente();

-- ── 2. De quién es cada marca ────────────────────────────────────────────────

alter table public.observacion_marcas
  add column if not exists cambio_id bigint references public.documento_cambios(id) on delete cascade;
alter table public.observacion_marcas alter column observacion_id drop not null;
create index if not exists observacion_marcas_del_cambio on public.observacion_marcas (cambio_id);

-- Los dibujos que ya había sobre un plano, de una observación (la entrega 1,
-- solo en la base de pruebas del CDE): cada observación con dibujos en un
-- documento pasa a ser un cambio de ese documento, con su mismo título, y sus
-- dibujos pasan a él. La observación sigue en la lista de Observaciones.
-- Lo de una revisión cerrada no se toca, salvo para esto: por eso el control
-- de las marcas se apaga mientras tanto.
alter table public.observacion_marcas disable trigger observacion_marca_coherente;
alter table public.observacion_marcas drop constraint if exists observacion_marcas_estado_al_cerrar;
do $$
declare
  g record;
  nuevo bigint;
begin
  for g in
    select m.organizacion_id, m.documento_id, m.observacion_id, min(m.created_at) as desde,
           (array_agg(m.creado_por order by m.id))[1] as creado_por,
           (array_agg(m.creado_nombre order by m.id))[1] as creado_nombre
      from public.observacion_marcas m
     where m.foto_id is null and m.tipo <> 'pin' and m.cambio_id is null and m.observacion_id is not null
     group by m.organizacion_id, m.documento_id, m.observacion_id
     order by min(m.created_at), m.observacion_id
  loop
    insert into public.documento_cambios (organizacion_id, documento_id, numero, texto, estado, motivo, creado_por, creado_nombre, created_at)
    select g.organizacion_id, g.documento_id, 1,
           left(coalesce(nullif(btrim(o.titulo), ''), 'Cambio al plano'), 2000),
           case when o.estado = 'anulada' then 'descartado' else 'pendiente' end,
           case when o.estado = 'anulada' then 'La observación estaba anulada.' end,
           g.creado_por, g.creado_nombre, g.desde
      from public.obra_observaciones o
     where o.id = g.observacion_id
    returning id into nuevo;
    update public.observacion_marcas m
       set cambio_id = nuevo, observacion_id = null,
           estado_al_cerrar = case when m.estado_al_cerrar is null then null
                                   when m.estado_al_cerrar = 'anulada' then 'descartado'
                                   else 'pendiente' end
     where m.foto_id is null and m.tipo <> 'pin' and m.cambio_id is null
       and m.observacion_id = g.observacion_id and m.documento_id = g.documento_id;
  end loop;
end $$;
alter table public.observacion_marcas enable trigger observacion_marca_coherente;

-- En el plano, un pin es de una observación y un dibujo es de un cambio; sobre
-- una foto, el dibujo es de su observación.
alter table public.observacion_marcas drop constraint if exists observacion_marcas_de_quien;
alter table public.observacion_marcas add constraint observacion_marcas_de_quien check (
  case when foto_id is not null then observacion_id is not null and cambio_id is null and tipo <> 'pin'
       when tipo = 'pin' then observacion_id is not null and cambio_id is null
       else cambio_id is not null and observacion_id is null end);
-- El estado de ese día: el de una observación, o el de un cambio.
alter table public.observacion_marcas add constraint observacion_marcas_estado_al_cerrar check (
  estado_al_cerrar is null
  or (cambio_id is null and estado_al_cerrar in ('abierta', 'en_proceso', 'resuelta', 'verificada', 'anulada'))
  or (cambio_id is not null and estado_al_cerrar in ('pendiente', 'incorporado', 'descartado')));

-- Que la marca diga la verdad (la de la 512, con los cambios). Sobre una foto:
-- la foto es de esa observación. Sobre un documento: la versión es de ese
-- documento —y no está anulada, si es una marca nueva—; la observación es de
-- ese proyecto, o el cambio es de ese documento y sigue pendiente; y la
-- revisión de Observaciones es de ese documento y de esa versión. Lo de una
-- revisión cerrada no se toca: es cómo estaba ese día.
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
  if new.observacion_id is not null and not exists (
       select 1 from public.obra_observaciones o
         join public.documentos d on d.lead_id = o.lead_id
        where o.id = new.observacion_id and d.id = new.documento_id) then
    raise exception 'Esa observación es de otro proyecto.';
  end if;
  if new.cambio_id is not null and not exists (
       select 1 from public.documento_cambios c
        where c.id = new.cambio_id and c.documento_id = new.documento_id
          and (tg_op = 'UPDATE' or c.estado = 'pendiente')) then
    raise exception 'Ese cambio no es de ese documento, o ya no está pendiente.';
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

drop trigger if exists observacion_marca_coherente on public.observacion_marcas;
create trigger observacion_marca_coherente before insert or update on public.observacion_marcas
  for each row execute function public.observacion_marca_coherente();

-- ── 3. La revisión nueva, con los cambios ────────────────────────────────────

-- La de la 512, más los cambios. Si la revisión nueva va sobre una versión
-- nueva del documento, primero se anota lo que esa versión incorporó
-- (`p_incorporados`). Después la abierta se cierra tal como está —cada marca
-- guarda el estado que tenía ese día su observación o su cambio— y se copian a
-- la nueva las marcas de lo pendiente: las observaciones abiertas, en proceso o
-- resueltas, y los cambios pendientes.
drop function if exists public.documento_nueva_ronda(bigint, date, bigint, text);
create or replace function public.documento_nueva_ronda(p_documento bigint, p_fecha date default null, p_autor_id bigint default null,
  p_autor_nombre text default null, p_incorporados bigint[] default null)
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
  if coalesce(array_length(p_incorporados, 1), 0) > 0 then
    if vieja.id is null or vieja.revision_id = vigente then
      raise exception 'Solo una versión nueva del plano incorpora cambios.';
    end if;
    update public.documento_cambios c
       set estado = 'incorporado', incorporado_en = vigente, motivo = null,
           cerrado_por = p_autor_id, cerrado_nombre = p_autor_nombre, cerrado_at = now()
     where c.documento_id = p_documento and c.estado = 'pendiente' and c.id = any (p_incorporados);
  end if;
  if vieja.id is not null then
    update public.observacion_marcas m set estado_al_cerrar = o.estado
      from public.obra_observaciones o
     where m.ronda_id = vieja.id and o.id = m.observacion_id;
    update public.observacion_marcas m set estado_al_cerrar = c.estado
      from public.documento_cambios c
     where m.ronda_id = vieja.id and c.id = m.cambio_id;
    update public.documento_rondas set cerrada_at = now() where id = vieja.id;
  end if;
  insert into public.documento_rondas (documento_id, revision_id, numero, fecha, creado_por, creado_nombre)
  values (p_documento, vigente,
          (select coalesce(max(numero), 0) + 1 from public.documento_rondas where documento_id = p_documento),
          coalesce(p_fecha, (now() at time zone 'America/Guayaquil')::date), p_autor_id, p_autor_nombre)
  returning * into nueva;
  if vieja.id is not null then
    insert into public.observacion_marcas
      (organizacion_id, observacion_id, cambio_id, documento_id, revision_id, ronda_id, hoja, x, y, tipo, trazo, color, texto, viene_de, creado_por, creado_nombre)
    select m.organizacion_id, m.observacion_id, m.cambio_id, p_documento, vigente, nueva.id, m.hoja, m.x, m.y, m.tipo, m.trazo, m.color, m.texto,
           m.id, m.creado_por, m.creado_nombre
      from public.observacion_marcas m
      left join public.obra_observaciones o on o.id = m.observacion_id
      left join public.documento_cambios c on c.id = m.cambio_id
     where m.ronda_id = vieja.id and m.borrada_at is null
       and (o.estado in ('abierta', 'en_proceso', 'resuelta') or c.estado = 'pendiente')
     order by m.id;
  end if;
  return nueva;
end;
$$;

-- ── Las reglas ───────────────────────────────────────────────────────────────
-- Las de los documentos (502): un cambio lo ve, lo pide y lo trabaja quien ve
-- ese documento. Nadie lo borra: se descarta, con su motivo.

alter table public.documento_cambios enable row level security;
drop policy if exists "por cargo lee" on public.documento_cambios;
drop policy if exists "por cargo pide" on public.documento_cambios;
drop policy if exists "por cargo trabaja" on public.documento_cambios;
create policy "por cargo lee" on public.documento_cambios for select to authenticated
  using (exists (select 1 from public.documentos d where d.id = documento_id));
create policy "por cargo pide" on public.documento_cambios for insert to authenticated
  with check (exists (select 1 from public.documentos d where d.id = documento_id));
create policy "por cargo trabaja" on public.documento_cambios for update to authenticated
  using (exists (select 1 from public.documentos d where d.id = documento_id))
  with check (exists (select 1 from public.documentos d where d.id = documento_id));

grant select, insert, update on public.documento_cambios to authenticated;
grant select, insert, update, delete on public.documento_cambios to service_role;
grant usage, select on sequence public.documento_cambios_id_seq to authenticated, service_role;

revoke all on function public.documento_nueva_ronda(bigint, date, bigint, text, bigint[]) from public, anon;
grant execute on function public.documento_nueva_ronda(bigint, date, bigint, text, bigint[]) to authenticated, service_role;
