-- EL PUNCH LIST: LA REALIZACIÓN DE CADA PUNTO Y CUÁNDO CULMINÓ (CDE)
--
-- Hernán, 22/12/2026: «Hay que poner fecha de realización y hora de
-- realización. TAMBIÉN puede suponer cuándo y hora que se culminó». Se le
-- preguntó con tres ejemplos y eligió la C: dos momentos, y «culminó» lo pone
-- FOREMAN solo cuando el punto se marca resuelto, y se puede corregir.
--
-- Lo que ya había —la fecha del punto y la hora de ingreso y de salida de
-- quien va a hacer el trabajo (521)— es lo PLANIFICADO. Esto es lo que PASÓ:
--
--   · LA REALIZACIÓN: la fecha y la hora en que se hizo el trabajo. Se escribe
--     a mano.
--   · CULMINÓ: la fecha y la hora en que se terminó. Acá se guarda SOLO lo que
--     alguien escribió a mano. Mientras nadie escribió nada, FOREMAN supone que
--     culminó cuando el punto se marcó resuelto: ese momento ya está en la
--     observación (`obra_observaciones.resuelta_at`), y se lee de ahí cada vez;
--     no se copia ni se guarda. Por eso esta migración no toca la tabla de las
--     observaciones ni le pone un disparador, lo supuesto vale también para los
--     puntos que ya estaban resueltos y, si un punto vuelve a «en proceso», lo
--     supuesto se va solo.
--
-- Los cuatro casilleros viven en `entrega_puntos`, al lado del horario, y se
-- escriben solo por la función de abajo, que firma con la persona de la sesión.
--
-- Además se vuelve a definir `entrega_lista_borrar` (522), IGUAL QUE ESTABA,
-- con un solo cambio: lo que queda anotado de una lista borrada lleva también
-- la realización y cuándo culminó de cada punto.
--
-- No cambia ninguna función de la 520 ni de la 521. Se puede correr más de
-- una vez.

-- ── 1. Los casilleros ────────────────────────────────────────────────────────

alter table public.entrega_puntos add column if not exists realizacion_fecha date;
alter table public.entrega_puntos add column if not exists realizacion_hora time;
alter table public.entrega_puntos add column if not exists realizacion_por bigint;
alter table public.entrega_puntos add column if not exists realizacion_nombre text;
alter table public.entrega_puntos add column if not exists realizacion_at timestamptz;
alter table public.entrega_puntos add column if not exists culmino_fecha date;
alter table public.entrega_puntos add column if not exists culmino_hora time;
alter table public.entrega_puntos add column if not exists culmino_por bigint;
alter table public.entrega_puntos add column if not exists culmino_nombre text;
alter table public.entrega_puntos add column if not exists culmino_at timestamptz;

-- Un año mal tecleado (0026, 20226) no entra.
alter table public.entrega_puntos drop constraint if exists entrega_puntos_realizacion_fecha;
alter table public.entrega_puntos add constraint entrega_puntos_realizacion_fecha
  check (realizacion_fecha is null or realizacion_fecha between date '2000-01-01' and date '2100-12-31');
alter table public.entrega_puntos drop constraint if exists entrega_puntos_culmino_fecha;
alter table public.entrega_puntos add constraint entrega_puntos_culmino_fecha
  check (culmino_fecha is null or culmino_fecha between date '2000-01-01' and date '2100-12-31');

-- ── 2. Escribir la realización o cuándo culminó ──────────────────────────────

-- La fecha y la hora de uno de los dos momentos de un punto.
--   p_cual: 'realizacion' o 'culmino'.
-- Cada casillero por separado: lo que no se manda (null) queda como estaba, y
-- '' lo borra. La fecha va como 2026-12-26 y la hora como 22:10. Si no cambió
-- nada, no se vuelve a firmar.
create or replace function public.entrega_realizado(p_observacion bigint, p_cual text, p_fecha text default null, p_hora text default null,
  p_autor_id bigint default null, p_autor_nombre text default null)
returns public.entrega_puntos
language plpgsql security definer set search_path = public
as $$
declare
  p        public.entrega_puntos;
  firma    record;
  cual     text := btrim(coalesce(p_cual, ''));
  f        text := btrim(coalesce(p_fecha, ''));
  h        text := btrim(coalesce(p_hora, ''));
  como     constant text := '^([01]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$';
  dia      date;
  la_fecha date;
  la_hora  time;
begin
  if cual not in ('realizacion', 'culmino') then
    raise exception 'No se entiende qué se quiere guardar: va la realización o cuándo culminó.';
  end if;
  if not exists (select 1 from public.obra_observaciones o join public.obra_recorridas r on r.id = o.recorrida_id
                  where o.id = p_observacion and r.tipo = 'entrega') then
    raise exception 'La realización es de los puntos de un punch list.';
  end if;
  if f <> '' then
    if f !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'La fecha no se entiende: va como 2026-12-26.'; end if;
    begin
      dia := f::date;
    exception when others then
      raise exception 'Esa fecha no existe: %.', f;
    end;
    if dia < date '2000-01-01' or dia > date '2100-12-31' then raise exception 'Revisá el año de la fecha: %.', f; end if;
  end if;
  if h <> '' and h !~ como then raise exception 'La hora no se entiende: va como 22:10.'; end if;
  select * into firma from public.entrega_firma(p_autor_id, p_autor_nombre);
  select * into p from public.entrega_puntos x where x.observacion_id = p_observacion for update;
  if not found then
    -- Borrar lo que nunca se puso no deja nada anotado.
    if f = '' and h = '' then return null; end if;
    insert into public.entrega_puntos (observacion_id) values (p_observacion) on conflict (observacion_id) do nothing;
    select * into p from public.entrega_puntos x where x.observacion_id = p_observacion for update;
  end if;
  if cual = 'realizacion' then
    la_fecha := case when p_fecha is null then p.realizacion_fecha when f = '' then null else dia end;
    la_hora  := case when p_hora  is null then p.realizacion_hora  when h = '' then null else h::time end;
    if la_fecha is distinct from p.realizacion_fecha or la_hora is distinct from p.realizacion_hora then
      update public.entrega_puntos x
         set realizacion_fecha = la_fecha, realizacion_hora = la_hora,
             realizacion_por = firma.id, realizacion_nombre = firma.nombre, realizacion_at = now(), updated_at = now()
       where x.observacion_id = p_observacion
      returning * into p;
    end if;
  else
    la_fecha := case when p_fecha is null then p.culmino_fecha when f = '' then null else dia end;
    la_hora  := case when p_hora  is null then p.culmino_hora  when h = '' then null else h::time end;
    if la_fecha is distinct from p.culmino_fecha or la_hora is distinct from p.culmino_hora then
      update public.entrega_puntos x
         set culmino_fecha = la_fecha, culmino_hora = la_hora,
             culmino_por = firma.id, culmino_nombre = firma.nombre, culmino_at = now(), updated_at = now()
       where x.observacion_id = p_observacion
      returning * into p;
    end if;
  end if;
  return p;
end;
$$;

-- ── 3. Borrar la lista: lo anotado lleva también la realización ──────────────

-- La de la 522, igual, con un solo cambio: en `contenido` van además
-- realizacion_fecha, realizacion_hora, culmino_fecha y culmino_hora.
create or replace function public.entrega_lista_borrar(p_recorrida bigint, p_puntos integer, p_autor_id bigint default null, p_autor_nombre text default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  r         public.obra_recorridas;
  firma     record;
  ids       bigint[];
  cuantos   integer;
  archivos  bigint[];
  rutas     text[];
  ruta      text;
  archivo   bigint;
  contenido jsonb;
  papeles   jsonb;
begin
  r := public.entrega_lista(p_recorrida, false);
  if r.cerrada_at is not null then
    raise exception 'La lista está cerrada. Para borrarla, primero volvé a abrirla.';
  end if;
  select * into firma from public.entrega_firma(p_autor_id, p_autor_nombre);
  select coalesce(array_agg(o.id order by o.id), '{}') into ids from public.obra_observaciones o where o.recorrida_id = r.id;
  cuantos := coalesce(array_length(ids, 1), 0);
  if p_puntos is distinct from cuantos then
    raise exception 'La lista cambió mientras la mirabas: ahora tiene %. Si igual la querés borrar, tocá «Borrar la lista» otra vez.',
      case when cuantos = 1 then '1 punto' else cuantos || ' puntos' end;
  end if;

  select coalesce(array_agg(d.archivo_id order by d.id), '{}'),
         coalesce(jsonb_agg(jsonb_build_object('nombre', d.nombre, 'paginas', d.paginas, 'leido_at', d.leido_at) order by d.id), '[]'::jsonb)
    into archivos, papeles
    from public.entrega_documentos d where d.recorrida_id = r.id;

  -- Los archivos de las fotos: las de cada punto, las que subió un externo y las del borrador.
  select coalesce(array_agg(distinct x.ruta), '{}') into rutas from (
    select f.storage_path as ruta from public.observacion_fotos f where f.observacion_id = any(ids)
    union all
    select s.ruta from public.entrega_subidas s where s.observacion_id = any(ids)
    union all
    select foto ->> 'ruta' from public.entrega_leidos l cross join lateral jsonb_array_elements(l.fotos) foto where l.recorrida_id = r.id
  ) x where nullif(btrim(coalesce(x.ruta, '')), '') is not null;

  -- Lo que tenía, como estaba.
  select coalesce(jsonb_agg(to_jsonb(t) order by t.numero), '[]'::jsonb) into contenido from (
    select row_number() over (order by o.id) as numero, o.titulo, o.detalle, o.ubicacion, o.estado, o.fecha_limite, o.responsable_externo,
           (select string_agg(q.nombre, ', ' order by q.id) from public.observacion_responsables q where q.observacion_id = o.id) as responsables,
           p.acuerdo, p.hora_ingreso, p.hora_salida, p.realizacion_fecha, p.realizacion_hora, p.culmino_fecha, p.culmino_hora,
           o.resuelta_at, o.verificada_at, o.cliente_conforme, o.cliente_nota,
           (select count(*) from public.observacion_fotos f where f.observacion_id = o.id) as fotos
      from public.obra_observaciones o left join public.entrega_puntos p on p.observacion_id = o.id
     where o.recorrida_id = r.id
  ) t;

  insert into public.entrega_borradas (lead_id, recorrida_id, fecha, participantes, cerrada_at, creada_at, creada_nombre, puntos, documentos, contenido, papeles, borrada_por, borrada_nombre)
  values (r.lead_id, r.id, r.fecha, r.participantes, r.cerrada_at, r.created_at, r.created_nombre, cuantos, coalesce(array_length(archivos, 1), 0), contenido, papeles, firma.id, firma.nombre);

  -- Los puntos se llevan lo suyo: fotos, notas, responsables, comentario, horario y pines.
  delete from public.obra_observaciones o where o.recorrida_id = r.id;
  -- La lista se lleva sus documentos, su borrador y a quién se le mandó.
  delete from public.obra_recorridas x where x.id = r.id;

  -- Los PDF, de los archivos del proyecto. El que además use otra parte del
  -- proyecto no se borra: se comprueba en el momento, de a uno, y ese se queda.
  -- (Hay ataduras que se comprueban recién al terminar el cambio: acá se piden
  -- ya, para que una que no deja borrar el archivo no tire abajo todo al final.)
  set constraints all immediate;
  foreach archivo in array archivos loop
    begin
      delete from public.proyecto_archivos a where a.id = archivo returning a.storage_path into ruta;
      if nullif(btrim(coalesce(ruta, '')), '') is not null then rutas := rutas || ruta; end if;
    exception when foreign_key_violation then
      null;
    end;
  end loop;

  -- Un archivo que todavía use otra cosa —otro punto, otra lista, los archivos
  -- del proyecto— no se manda a sacar del depósito.
  select coalesce(array_agg(distinct x.ruta), '{}') into rutas
    from unnest(rutas) as x(ruta)
   where not exists (select 1 from public.observacion_fotos f where f.storage_path = x.ruta)
     and not exists (select 1 from public.proyecto_archivos a where a.storage_path = x.ruta)
     and not exists (select 1 from public.entrega_subidas s where s.ruta = x.ruta)
     and not exists (select 1 from public.entrega_leidos l cross join lateral jsonb_array_elements(l.fotos) foto where foto ->> 'ruta' = x.ruta);

  return jsonb_build_object('puntos', cuantos, 'documentos', coalesce(array_length(archivos, 1), 0), 'rutas', to_jsonb(rutas));
end;
$$;

-- ── Las reglas ───────────────────────────────────────────────────────────────
-- `entrega_puntos` sigue como en la 520: leer, el equipo; escribir, nadie desde
-- la app.

revoke all on function public.entrega_realizado(bigint, text, text, text, bigint, text) from public, anon;
grant execute on function public.entrega_realizado(bigint, text, text, text, bigint, text) to authenticated, service_role;
revoke all on function public.entrega_lista_borrar(bigint, integer, bigint, text) from public, anon;
grant execute on function public.entrega_lista_borrar(bigint, integer, bigint, text) to authenticated, service_role;

comment on column public.entrega_puntos.realizacion_fecha is
  'La fecha en que se hizo el trabajo de este punto. A mano. La fecha planificada es la de la observación (fecha_limite).';
comment on column public.entrega_puntos.realizacion_hora is
  'La hora en que se hizo el trabajo de este punto. A mano.';
comment on column public.entrega_puntos.culmino_fecha is
  'La fecha en que culminó, SOLO si alguien la escribió a mano. Vacía, FOREMAN supone la del momento en que el punto se marcó resuelto (obra_observaciones.resuelta_at, en hora de Ecuador).';
comment on column public.entrega_puntos.culmino_hora is
  'La hora en que culminó, SOLO si alguien la escribió a mano. Vacía, y sin fecha a mano, FOREMAN supone la del momento en que el punto se marcó resuelto.';
