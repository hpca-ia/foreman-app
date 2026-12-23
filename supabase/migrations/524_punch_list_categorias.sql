-- EL PUNCH LIST: LA CATEGORÍA DE CADA PUNTO (CDE)
--
-- Hernán, 23/12/2026, mientras se hacía la ficha sencilla: «Tal vez categorías
-- escritas y guardadas. Baños, accesorios, acabados, pinturas, etc».
--
-- Cada punto del punch list puede tener UNA categoría. Se escribe una vez y
-- queda guardada, para elegirla en los demás puntos y en los demás proyectos:
--
--   · `entrega_categorias`: la lista guardada, de cada oficina. Nace con las
--     cuatro que él nombró. La que se escribe nueva en un punto se suma sola.
--   · `entrega_puntos.categoria`: la categoría del punto —su nombre—, o nada.
--   · `entrega_categoria(...)`: se la pone a un punto. Si ya hay una guardada
--     que se escribe igual salvo mayúsculas y tildes, vale esa: «baños» queda
--     «Baños», como se escribió la primera vez.
--   · `entrega_categoria_quitar(...)`: saca una de la lista guardada —una mal
--     escrita, o que ya no se usa—. Los puntos que la tienen la conservan.
--
-- En el punto se guarda el nombre y no un número, como con el Externo: así lo
-- lee igual el PDF, la matriz y lo que queda anotado de una lista borrada.
--
-- Además se vuelve a definir `entrega_lista_borrar` (523), IGUAL QUE ESTABA,
-- con un solo cambio: lo que queda anotado de una lista borrada lleva también
-- la categoría de cada punto.
--
-- No cambia ninguna otra función. Se puede correr más de una vez.

-- ── 1. La lista guardada ─────────────────────────────────────────────────────

-- Cómo se compara una categoría: sin mayúsculas, sin tildes y sin signos.
-- «Baños», «baños» y «BANOS.» son la misma.
create or replace function public.entrega_categoria_clave(p_texto text) returns text
  language sql immutable as $$
  select regexp_replace(
    translate(lower(coalesce(p_texto, '')),
      'áéíóúüñàèìòùâêîôûäëïöçÁÉÍÓÚÜÑÀÈÌÒÙÂÊÎÔÛÄËÏÖÇ',
      'aeiouunaeiouaeiouaeiocaeiouunaeiouaeiouaeioc'),
    '[^a-z0-9]+', '', 'g');
$$;

create table if not exists public.entrega_categorias (
  id              bigserial primary key,
  organizacion_id bigint not null default public.organizacion_actual() references public.organizaciones(id),
  -- Como se escribió la primera vez.
  nombre          text not null,
  -- Como se compara (entrega_categoria_clave): no hay dos iguales en una oficina.
  clave           text not null,
  creada_por      bigint,
  creada_nombre   text,
  created_at      timestamptz not null default now(),
  unique (organizacion_id, clave)
);

alter table public.entrega_categorias drop constraint if exists entrega_categorias_nombre;
alter table public.entrega_categorias add constraint entrega_categorias_nombre
  check (nombre = btrim(nombre) and length(nombre) between 1 and 30 and clave <> '');

-- Las que él nombró, solo si la oficina todavía no tiene ninguna: al volver a
-- correr esto no vuelve la que se haya sacado.
insert into public.entrega_categorias (nombre, clave)
select v.nombre, public.entrega_categoria_clave(v.nombre)
  from (values ('Baños'), ('Accesorios'), ('Acabados'), ('Pinturas')) as v(nombre)
 where not exists (select 1 from public.entrega_categorias c where c.organizacion_id = public.organizacion_actual());

-- ── 2. La categoría de cada punto ────────────────────────────────────────────

alter table public.entrega_puntos add column if not exists categoria text;
alter table public.entrega_puntos add column if not exists categoria_por bigint;
alter table public.entrega_puntos add column if not exists categoria_nombre text;
alter table public.entrega_puntos add column if not exists categoria_at timestamptz;

alter table public.entrega_puntos drop constraint if exists entrega_puntos_categoria;
alter table public.entrega_puntos add constraint entrega_puntos_categoria
  check (categoria is null or (categoria = btrim(categoria) and length(categoria) between 1 and 30));

-- La categoría de un punto del punch list. Vacía se la saca. Si es nueva,
-- queda guardada en la lista; si ya estaba, vale como está guardada. Queda
-- quién la puso y cuándo; si no cambió, no se vuelve a firmar.
create or replace function public.entrega_categoria(p_observacion bigint, p_categoria text, p_autor_id bigint default null, p_autor_nombre text default null)
returns public.entrega_puntos
language plpgsql security definer set search_path = public
as $$
declare
  p        public.entrega_puntos;
  firma    record;
  texto    text := public.entrega_texto(p_categoria);
  la_clave text := public.entrega_categoria_clave(p_categoria);
  oficina  bigint;
  guardada text;
begin
  if not exists (select 1 from public.obra_observaciones o join public.obra_recorridas r on r.id = o.recorrida_id
                  where o.id = p_observacion and r.tipo = 'entrega') then
    raise exception 'La categoría es de los puntos de un punch list.';
  end if;
  if texto is not null and la_clave = '' then raise exception 'Esa categoría no se entiende: escribila con letras.'; end if;
  if length(coalesce(texto, '')) > 30 then raise exception 'La categoría es demasiado larga (30 letras como mucho).'; end if;
  select * into firma from public.entrega_firma(p_autor_id, p_autor_nombre);
  -- Sacar una categoría que nunca se puso no deja nada anotado.
  if texto is null and not exists (select 1 from public.entrega_puntos x where x.observacion_id = p_observacion) then
    return null;
  end if;
  if texto is not null then
    -- La oficina: la del punto, si ya tiene lo suyo anotado; si no, la de quien entra.
    select coalesce((select x.organizacion_id from public.entrega_puntos x where x.observacion_id = p_observacion), public.organizacion_actual())
      into oficina;
    insert into public.entrega_categorias (organizacion_id, nombre, clave, creada_por, creada_nombre)
    values (oficina, texto, la_clave, firma.id, firma.nombre)
    on conflict (organizacion_id, clave) do nothing;
    select c.nombre into guardada from public.entrega_categorias c where c.organizacion_id = oficina and c.clave = la_clave;
    texto := coalesce(guardada, texto);
  end if;
  insert into public.entrega_puntos (observacion_id, categoria, categoria_por, categoria_nombre, categoria_at)
  values (p_observacion, texto, firma.id, firma.nombre, now())
  on conflict (observacion_id) do update
     set categoria = excluded.categoria, categoria_por = excluded.categoria_por, categoria_nombre = excluded.categoria_nombre,
         categoria_at = excluded.categoria_at, updated_at = now()
   where public.entrega_puntos.categoria is distinct from excluded.categoria;
  select * into p from public.entrega_puntos x where x.observacion_id = p_observacion;
  return p;
end;
$$;

-- Saca una categoría de la lista guardada. Los puntos que la tienen la
-- conservan: deja de ofrecerse, nada más. Dice si estaba.
create or replace function public.entrega_categoria_quitar(p_categoria text, p_autor_id bigint default null, p_autor_nombre text default null)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  firma    record;
  la_clave text := public.entrega_categoria_clave(p_categoria);
  cuantas  integer;
begin
  -- Desde la app, solo con una sesión de alguien del equipo.
  select * into firma from public.entrega_firma(p_autor_id, p_autor_nombre);
  if la_clave = '' then return false; end if;
  delete from public.entrega_categorias c where c.organizacion_id = public.organizacion_actual() and c.clave = la_clave;
  get diagnostics cuantas = row_count;
  return cuantas > 0;
end;
$$;

-- ── 3. Borrar la lista: lo anotado lleva también la categoría ────────────────

-- La de la 523, igual, con un solo cambio: en `contenido` va además la
-- categoría de cada punto.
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
           p.acuerdo, p.categoria, p.hora_ingreso, p.hora_salida, p.realizacion_fecha, p.realizacion_hora, p.culmino_fecha, p.culmino_hora,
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
-- La lista de categorías: leer, el equipo; escribir, nadie desde la app: todo
-- pasa por las funciones de arriba. `entrega_puntos` sigue como en la 520.

alter table public.entrega_categorias enable row level security;
drop policy if exists "equipo foreman lee" on public.entrega_categorias;
create policy "equipo foreman lee" on public.entrega_categorias for select to authenticated using (true);

revoke all on public.entrega_categorias from public, anon, authenticated;
grant select on public.entrega_categorias to authenticated;
grant select, insert, update, delete on public.entrega_categorias to service_role;

revoke all on function public.entrega_categoria_clave(text) from public, anon;
grant execute on function public.entrega_categoria_clave(text) to authenticated, service_role;
revoke all on function public.entrega_categoria(bigint, text, bigint, text) from public, anon;
grant execute on function public.entrega_categoria(bigint, text, bigint, text) to authenticated, service_role;
revoke all on function public.entrega_categoria_quitar(text, bigint, text) from public, anon;
grant execute on function public.entrega_categoria_quitar(text, bigint, text) to authenticated, service_role;
revoke all on function public.entrega_lista_borrar(bigint, integer, bigint, text) from public, anon;
grant execute on function public.entrega_lista_borrar(bigint, integer, bigint, text) to authenticated, service_role;

comment on table public.entrega_categorias is
  'Las categorías del punch list, escritas y guardadas (Baños, Acabados…). De cada oficina. En el punto se guarda el nombre (entrega_puntos.categoria).';
comment on column public.entrega_puntos.categoria is
  'La categoría de este punto del punch list: su nombre, como está en entrega_categorias. Vacía, sin categoría.';
