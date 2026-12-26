-- EL PUNCH LIST: «EN ESPERA DE CONFIRMACIÓN» (CDE)
--
-- Hernán, 26/12/2026: «En punch list ponme un botón de estado que sea en espera
-- de confirmación».
--
-- Los cinco estados de un punto no se guardan: se leen de lo que el punto ya
-- tiene (su fecha y su hora, si se terminó, los vistos buenos, si se canceló).
-- Este es el primero que se pone A MANO, con un botón, y por eso necesita su
-- casillero: nada de lo que el punto tiene dice que está esperando una
-- confirmación.
--
--   · EL CASILLERO va en `entrega_puntos`, al lado del horario y de la
--     categoría, con quién lo puso y cuándo. Se escribe solo por la función de
--     abajo, que firma con la persona de la sesión.
--   · SE PONE en un punto sin terminar: uno terminado o cancelado no espera
--     ninguna confirmación.
--   · SE SACA a mano («Ya se confirmó»), y SE SACA SOLO cuando el punto se
--     marca terminado o se cancela, lo marque quien lo marque: el equipo en la
--     app o quien lo arregla desde su enlace. Así, si después se dice «No quedó
--     bien» o el punto se vuelve a abrir, no reaparece esperando una
--     confirmación que ya pasó. Eso lo hace un disparador en la tabla de las
--     observaciones: mira solo el cambio de estado, toca solo `entrega_puntos`
--     y NUNCA frena ese cambio.
--   · NO ES un estado nuevo de la observación: `obra_observaciones.estado`
--     sigue con los cinco de siempre, y los recorridos internos y con el
--     cliente no cambian.
--
-- Además se vuelven a definir, IGUAL QUE ESTABAN y con un solo cambio cada una:
--   · `entrega_lista_duplicar` (525): la copia lleva también si el punto está
--     en espera de confirmación;
--   · `entrega_lista_borrar` (524): lo que queda anotado de una lista borrada
--     dice también cuáles estaban en espera de confirmación.
--
-- No cambia ninguna otra tabla ni ninguna otra función. Se puede correr más de
-- una vez.

-- ── 1. El casillero ──────────────────────────────────────────────────────────

alter table public.entrega_puntos add column if not exists espera_confirmacion boolean not null default false;
alter table public.entrega_puntos add column if not exists espera_confirmacion_por bigint;
alter table public.entrega_puntos add column if not exists espera_confirmacion_nombre text;
alter table public.entrega_puntos add column if not exists espera_confirmacion_at timestamptz;

-- ── 2. Ponerla en espera de confirmación, o sacarla ──────────────────────────

-- p_espera: true la pone en espera; false la saca («Ya se confirmó»).
-- La observación se toma con candado antes de mirar su estado: así, si en ese
-- mismo momento alguien la marca terminada, pasan de a uno y no queda en espera
-- un punto terminado. Queda quién lo hizo y cuándo; si no cambió nada, no se
-- vuelve a firmar.
create or replace function public.entrega_espera_confirmacion(p_observacion bigint, p_espera boolean, p_autor_id bigint default null, p_autor_nombre text default null)
returns public.entrega_puntos
language plpgsql security definer set search_path = public
as $$
declare
  p      public.entrega_puntos;
  firma  record;
  como   text;
  pone   boolean := coalesce(p_espera, false);
begin
  select o.estado into como
    from public.obra_observaciones o join public.obra_recorridas r on r.id = o.recorrida_id
   where o.id = p_observacion and r.tipo = 'entrega'
     for update of o;
  if not found then
    raise exception 'En espera de confirmación se ponen las actividades de un punch list.';
  end if;
  if pone and como in ('resuelta', 'verificada') then
    raise exception 'Esa actividad ya está terminada: no espera ninguna confirmación.';
  end if;
  if pone and como = 'anulada' then
    raise exception 'Esa actividad está cancelada: no espera ninguna confirmación.';
  end if;
  select * into firma from public.entrega_firma(p_autor_id, p_autor_nombre);
  select * into p from public.entrega_puntos x where x.observacion_id = p_observacion for update;
  if not found then
    -- Sacar de la espera lo que nunca se puso no deja nada anotado.
    if not pone then return null; end if;
    insert into public.entrega_puntos (observacion_id) values (p_observacion) on conflict (observacion_id) do nothing;
    select * into p from public.entrega_puntos x where x.observacion_id = p_observacion for update;
  end if;
  if p.espera_confirmacion is distinct from pone then
    update public.entrega_puntos x
       set espera_confirmacion = pone, espera_confirmacion_por = firma.id, espera_confirmacion_nombre = firma.nombre,
           espera_confirmacion_at = now(), updated_at = now()
     where x.observacion_id = p_observacion
    returning * into p;
  end if;
  return p;
end;
$$;

-- ── 3. Terminada o cancelada, deja de esperar ────────────────────────────────

-- Corre cuando una observación pasa a resuelta, verificada o anulada. En las
-- que no son de un punch list, o no estaban en espera, no encuentra nada que
-- cambiar. Quién la había puesto en espera y cuándo queda como estaba.
-- Lo que haga falla o no, el cambio de estado de la observación se guarda
-- igual: una actividad terminada o cancelada no se muestra en espera aunque el
-- casillero quedara puesto (estadosDelPunto.js).
create or replace function public.entrega_deja_de_esperar() returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  begin
    update public.entrega_puntos x
       set espera_confirmacion = false, updated_at = now()
     where x.observacion_id = new.id and x.espera_confirmacion;
  exception when others then
    null;
  end;
  return null;
end;
$$;

drop trigger if exists observacion_deja_de_esperar on public.obra_observaciones;
create trigger observacion_deja_de_esperar
  after update of estado on public.obra_observaciones
  for each row
  when (new.estado in ('resuelta', 'verificada', 'anulada') and old.estado is distinct from new.estado)
  execute function public.entrega_deja_de_esperar();

-- ── 4. Duplicar la lista: la copia lleva también la espera ───────────────────

-- La de la 525, igual, con un solo cambio: cada punto de la copia lleva además
-- si está en espera de confirmación, con quién lo puso y cuándo.
create or replace function public.entrega_lista_duplicar(
  p_recorrida    bigint,
  p_nombre       text,
  p_nombre_copia text,
  p_autor_id     bigint default null,
  p_autor_nombre text   default null
) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  r      public.obra_recorridas;
  o      public.obra_observaciones;
  firma  record;
  suyo   text;
  copia  text;
  nueva  bigint;
  punto  bigint;
  puntos integer := 0;
  fotos  integer := 0;
  n      integer;
begin
  r := public.entrega_lista(p_recorrida, false);
  select * into firma from public.entrega_firma(p_autor_id, p_autor_nombre);

  suyo  := coalesce(public.entrega_texto(p_nombre), public.entrega_texto(r.nota));
  copia := public.entrega_texto(p_nombre_copia);
  if suyo is null then
    raise exception 'Poné cómo se llama esta lista, para no confundirla con su copia.';
  end if;
  if copia is null then
    raise exception 'Poné cómo se llama la copia, para no confundirla con esta.';
  end if;
  if length(suyo) > 40 or length(copia) > 40 then
    raise exception 'El nombre es demasiado largo (40 letras como mucho).';
  end if;
  if lower(suyo) = lower(copia) then
    raise exception 'Las dos listas no se pueden llamar igual.';
  end if;
  if exists (select 1 from public.obra_recorridas x
              where x.lead_id = r.lead_id and x.tipo = 'entrega' and x.id <> r.id
                and lower(public.entrega_texto(x.nota)) in (lower(suyo), lower(copia))) then
    raise exception 'En este proyecto ya hay otra lista con ese nombre: poné uno distinto.';
  end if;
  if not exists (select 1 from public.obra_observaciones x where x.recorrida_id = r.id) then
    raise exception 'La lista no tiene ningún punto: no hay qué duplicar.';
  end if;

  update public.obra_recorridas x set nota = suyo where x.id = r.id and x.nota is distinct from suyo;

  insert into public.obra_recorridas (lead_id, obra_id, fecha, tipo, nota, participantes, created_by, created_nombre)
  values (r.lead_id, r.obra_id, r.fecha, r.tipo, copia, r.participantes, firma.id, firma.nombre)
  returning id into nueva;

  -- De a un punto, en su orden: el número de cada uno es su lugar en la lista.
  for o in select * from public.obra_observaciones x where x.recorrida_id = r.id order by x.id loop
    insert into public.obra_observaciones (lead_id, obra_id, recorrida_id, titulo, detalle, ubicacion, estado, prioridad, origen,
      fecha_visto, fecha_limite, responsable_id, responsable_nombre, responsable_externo,
      resuelta_at, resuelta_por, resuelta_nombre, verificada_at, verificada_por, verificada_nombre, cierre_nota,
      visible_cliente, cliente_visto_at, cliente_conforme, cliente_nota,
      created_by, created_nombre, created_at, updated_at)
    values (o.lead_id, o.obra_id, nueva, o.titulo, o.detalle, o.ubicacion, o.estado, o.prioridad, o.origen,
      o.fecha_visto, o.fecha_limite, o.responsable_id, o.responsable_nombre, o.responsable_externo,
      o.resuelta_at, o.resuelta_por, o.resuelta_nombre, o.verificada_at, o.verificada_por, o.verificada_nombre, o.cierre_nota,
      o.visible_cliente, o.cliente_visto_at, o.cliente_conforme, o.cliente_nota,
      o.created_by, o.created_nombre, o.created_at, o.updated_at)
    returning id into punto;

    -- Su comentario, su horario, su realización, su categoría y si está en espera
    -- de confirmación, con quién firmó cada cosa. De qué página salió no va: el
    -- documento queda en la original.
    insert into public.entrega_puntos (observacion_id, organizacion_id, acuerdo, acuerdo_por, acuerdo_nombre, acuerdo_at, fuentes,
      hora_ingreso, hora_salida, horario_por, horario_nombre, horario_at,
      realizacion_fecha, realizacion_hora, realizacion_por, realizacion_nombre, realizacion_at,
      culmino_fecha, culmino_hora, culmino_por, culmino_nombre, culmino_at,
      categoria, categoria_por, categoria_nombre, categoria_at,
      espera_confirmacion, espera_confirmacion_por, espera_confirmacion_nombre, espera_confirmacion_at, created_at, updated_at)
    select punto, p.organizacion_id, p.acuerdo, p.acuerdo_por, p.acuerdo_nombre, p.acuerdo_at, '[]'::jsonb,
      p.hora_ingreso, p.hora_salida, p.horario_por, p.horario_nombre, p.horario_at,
      p.realizacion_fecha, p.realizacion_hora, p.realizacion_por, p.realizacion_nombre, p.realizacion_at,
      p.culmino_fecha, p.culmino_hora, p.culmino_por, p.culmino_nombre, p.culmino_at,
      p.categoria, p.categoria_por, p.categoria_nombre, p.categoria_at,
      p.espera_confirmacion, p.espera_confirmacion_por, p.espera_confirmacion_nombre, p.espera_confirmacion_at, p.created_at, p.updated_at
      from public.entrega_puntos p where p.observacion_id = o.id;

    -- Sus fotos: la misma dirección en el depósito, sin copiar el archivo.
    insert into public.observacion_fotos (observacion_id, momento, storage_path, descripcion, autor_id, autor_nombre, created_at)
    select punto, f.momento, f.storage_path, f.descripcion, f.autor_id, f.autor_nombre, f.created_at
      from public.observacion_fotos f where f.observacion_id = o.id order by f.id;
    get diagnostics n = row_count;
    fotos := fotos + n;

    insert into public.observacion_responsables (observacion_id, usuario_id, nombre, created_at)
    select punto, q.usuario_id, q.nombre, q.created_at
      from public.observacion_responsables q where q.observacion_id = o.id order by q.id;

    insert into public.observacion_notas (observacion_id, texto, autor_id, autor_nombre, de_cliente, created_at)
    select punto, t.texto, t.autor_id, t.autor_nombre, t.de_cliente, t.created_at
      from public.observacion_notas t where t.observacion_id = o.id order by t.id;

    puntos := puntos + 1;
  end loop;

  return jsonb_build_object('recorrida', nueva, 'puntos', puntos, 'fotos', fotos, 'nombre', suyo, 'nombre_copia', copia);
end;
$$;

-- ── 5. Borrar la lista: lo anotado dice también cuáles esperaban ─────────────

-- La de la 524, igual, con un solo cambio: en `contenido` va además si cada
-- punto estaba en espera de confirmación.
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
           p.acuerdo, p.categoria, p.espera_confirmacion, p.hora_ingreso, p.hora_salida, p.realizacion_fecha, p.realizacion_hora, p.culmino_fecha, p.culmino_hora,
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
-- Como las demás funciones del punch list: el equipo, desde la app, y el
-- servidor. La del disparador no la llama nadie: la corre la base.

revoke all on function public.entrega_espera_confirmacion(bigint, boolean, bigint, text) from public, anon;
grant execute on function public.entrega_espera_confirmacion(bigint, boolean, bigint, text) to authenticated, service_role;
revoke all on function public.entrega_deja_de_esperar() from public, anon, authenticated;
revoke all on function public.entrega_lista_duplicar(bigint, text, text, bigint, text) from public, anon;
grant execute on function public.entrega_lista_duplicar(bigint, text, text, bigint, text) to authenticated, service_role;
revoke all on function public.entrega_lista_borrar(bigint, integer, bigint, text) from public, anon;
grant execute on function public.entrega_lista_borrar(bigint, integer, bigint, text) to authenticated, service_role;

-- ── Para quien mire la base ──────────────────────────────────────────────────

comment on column public.entrega_puntos.espera_confirmacion is
  'Este punto del punch list está EN ESPERA DE CONFIRMACIÓN: lo puso alguien a mano, con su botón. Vale mientras el punto está sin terminar; al marcarlo terminado o cancelarlo, la base lo saca (disparador observacion_deja_de_esperar).';
comment on column public.entrega_puntos.espera_confirmacion_at is
  'Cuándo se puso en espera de confirmación, o cuándo se sacó a mano. Con espera_confirmacion_por y espera_confirmacion_nombre: quién.';
comment on function public.entrega_espera_confirmacion(bigint, boolean, bigint, text) is
  'Pone un punto del punch list en espera de confirmación (true) o lo saca (false). Solo en un punto sin terminar. Firma con la persona de la sesión.';
comment on function public.entrega_deja_de_esperar() is
  'Disparador de obra_observaciones: cuando una observación pasa a resuelta, verificada o anulada, su punto del punch list deja de estar en espera de confirmación. Nunca frena el cambio de estado.';
comment on function public.entrega_lista_duplicar(bigint, text, text, bigint, text) is
  'Duplica un punch list: otra lista igual, con sus puntos, fotos (el mismo archivo), responsables, notas, comentario, horario, categoría y si está en espera de confirmación. Les pone nombre a las dos (obra_recorridas.nota). No lleva los documentos, los pines ni a quién se mandó.';
