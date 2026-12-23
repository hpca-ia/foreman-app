-- EL PUNCH LIST: BORRAR UNA LISTA ENTERA, PARA EMPEZAR DE NUEVO (CDE)
--
-- Hernán, 22/12/2026, con una lista de 52 puntos leída de dos PDF: «Quiero
-- poder borrar la lista realizada, para empezar de nuevo».
--
-- Hasta acá un punto se borraba de a uno, y una lista no se borraba: se podía
-- cerrar, o empezar otra al lado, y la vieja seguía contando lo que falta y
-- viéndose en el enlace del cliente.
--
-- BORRAR LA LISTA se lleva TODO lo de esa lista, de una sola vez o nada:
--   · sus puntos, con sus fotos, notas, responsables, comentarios, horarios,
--     pines en los planos y lo que contestó el cliente;
--   · sus documentos y lo que NOVA leyó de ellos (el borrador);
--   · a quién se le había mandado.
-- Una consulta que salió de uno de sus puntos se queda en Consultas, sin el
-- punto. Un archivo que además use otra parte del proyecto se queda en los
-- archivos.
--
-- NO SE PUEDE DESHACER. Por eso:
--   · una lista CERRADA no se borra: cerrarla es decir que esa visita terminó.
--     Para borrarla, primero se vuelve a abrir;
--   · quien la borra dice cuántos puntos vio: si mientras tanto alguien le
--     sumó o le sacó uno, no se borra a ciegas;
--   · queda anotado quién la borró, cuándo y qué tenía (`entrega_borradas`):
--     el texto de cada punto, como estaba. Las fotos y los PDF no se guardan.
--
-- Los archivos (fotos y PDF) los borra del depósito quien borra la lista,
-- después: la función le devuelve cuáles son.
--
-- No cambia ninguna función de la 520 ni de la 521. Se puede correr más de
-- una vez.

-- ── 1. Lo que queda anotado de una lista borrada ─────────────────────────────

create table if not exists public.entrega_borradas (
  id              bigserial primary key,
  organizacion_id bigint not null default public.organizacion_actual() references public.organizaciones(id),
  lead_id         bigint not null references public.leads(id) on delete cascade,
  -- La lista que se borró. Ya no existe: queda su número, para reconocerla.
  recorrida_id    bigint not null,
  fecha           date,
  participantes   text,
  cerrada_at      timestamptz,
  creada_at       timestamptz,
  creada_nombre   text,
  puntos          integer not null check (puntos >= 0),
  documentos      integer not null check (documentos >= 0),
  -- Los puntos, como estaban: [{ numero, titulo, detalle, ubicacion, estado, fecha_limite, responsables, acuerdo, … }].
  contenido       jsonb not null default '[]'::jsonb,
  -- Los documentos que tenía: [{ nombre, paginas, leido_at }].
  papeles         jsonb not null default '[]'::jsonb,
  borrada_por     bigint,
  borrada_nombre  text,
  borrada_at      timestamptz not null default now()
);
create index if not exists entrega_borradas_del_proyecto on public.entrega_borradas (lead_id, borrada_at desc);

-- ── 2. Borrar la lista ───────────────────────────────────────────────────────

-- Borra un punch list entero. Todo o nada. Tiene que estar abierto.
--   p_puntos: cuántos puntos tenía la lista en la pantalla de quien la borra.
-- Devuelve { puntos, documentos, rutas }: `rutas` son los archivos que
-- quedaron sueltos en el depósito, para que quien la borró los saque.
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
           p.acuerdo, p.hora_ingreso, p.hora_salida, o.resuelta_at, o.verificada_at, o.cliente_conforme, o.cliente_nota,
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
-- Lo anotado de una lista borrada: lo lee el equipo; escribir, nadie desde la
-- app. Lo escribe solo la función de arriba.

alter table public.entrega_borradas enable row level security;
drop policy if exists "equipo foreman lee" on public.entrega_borradas;
create policy "equipo foreman lee" on public.entrega_borradas for select to authenticated using (true);

-- Supabase le da todo a todos al crear una tabla: acá se saca y se deja solo
-- lo que va.
revoke all on public.entrega_borradas from public, anon, authenticated;
grant select on public.entrega_borradas to authenticated;
grant select, insert, update, delete on public.entrega_borradas to service_role;
revoke all on sequence public.entrega_borradas_id_seq from public, anon, authenticated;
grant usage, select on sequence public.entrega_borradas_id_seq to service_role;

revoke all on function public.entrega_lista_borrar(bigint, integer, bigint, text) from public, anon;
grant execute on function public.entrega_lista_borrar(bigint, integer, bigint, text) to authenticated, service_role;

comment on table public.entrega_borradas is
  'Los punch list que se borraron enteros: quién, cuándo y qué tenían (el texto de cada punto). Las fotos y los PDF no se guardan.';
