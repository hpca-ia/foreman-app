-- EL PUNCH LIST: LAS FOTOS DEL DOCUMENTO Y EL HORARIO DE CADA ACTIVIDAD (CDE)
--
-- Hernán, 22/12/2026, después de usar «Desde un documento» en el FOREMAN de
-- verdad: «no se importaron las fotografías…», «se debe poder poner más de una
-- foto por cada observación» y «cada actividad debe tener hora de ingreso y de
-- salida… Debe ser una matriz».
--
-- Dos cosas nuevas, y ninguna tabla nueva:
--
-- 1. LAS FOTOS DEL DOCUMENTO. El PDF del cliente trae fotos al lado de cada
--    observación. La pantalla las recorta de la página y las sube; acá queda
--    anotado de qué punto es cada una:
--      · si el punto todavía está en el borrador, en `entrega_leidos.fotos`
--        —todas las que tenga, no una sola—, y al pasar a la lista quedan como
--        fotos de «cómo estaba» (`observacion_fotos`, 062), que es donde ya se
--        guardan las que se sacan con la cámara;
--      · si el punto ya está en la lista, directo como foto de «cómo estaba».
--    Cada documento recuerda en qué páginas ya se buscaron (`fotos_paginas`):
--    si se corta a la mitad, se sigue desde ahí y ninguna foto entra dos veces.
--
-- 2. EL HORARIO. Cada punto lleva la hora de ingreso y la de salida de quien va
--    a hacer el trabajo (`entrega_puntos.hora_ingreso` y `hora_salida`), al
--    lado de la fecha que la observación ya tenía. La salida puede ser más
--    temprano que el ingreso: es un trabajo de noche, que sale al otro día.
--
-- La 520 ya está corrida en producción y no se cambia: lo que acá se corrige
-- de sus funciones —pasar a la lista, juntar, separar, descartar— se vuelve a
-- definir entero, partiendo de como quedó en la 520, con LA MISMA FIRMA y la
-- misma respuesta: la versión publicada sigue andando mientras se publica la
-- nueva.
--
-- Se puede correr más de una vez.

-- ── 1. Las columnas ──────────────────────────────────────────────────────────

-- En qué páginas de cada documento ya se buscaron las fotos, cuándo se terminó
-- con todas y con qué modelo.
alter table public.entrega_documentos add column if not exists fotos_paginas integer[] not null default '{}';
alter table public.entrega_documentos add column if not exists fotos_at timestamptz;
alter table public.entrega_documentos add column if not exists fotos_con text;

-- Las fotos de un punto del borrador: [{ ruta, documento_id, pagina, aproximada }].
-- `aproximada`: la página era un escaneo y el recorte lo marcó NOVA a ojo.
alter table public.entrega_leidos add column if not exists fotos jsonb not null default '[]'::jsonb;
alter table public.entrega_leidos drop constraint if exists entrega_leidos_fotos;
alter table public.entrega_leidos add constraint entrega_leidos_fotos check (jsonb_typeof(fotos) = 'array' and jsonb_array_length(fotos) <= 30);

-- La hora de ingreso y la de salida de quien va a hacer el trabajo, con quién
-- las puso y cuándo.
alter table public.entrega_puntos add column if not exists hora_ingreso time;
alter table public.entrega_puntos add column if not exists hora_salida time;
alter table public.entrega_puntos add column if not exists horario_por bigint;
alter table public.entrega_puntos add column if not exists horario_nombre text;
alter table public.entrega_puntos add column if not exists horario_at timestamptz;

-- ── 2. Las fotos del documento ───────────────────────────────────────────────

-- Lo que dice al pie una foto que salió de un documento.
create or replace function public.entrega_foto_dice(p_documento bigint, p_pagina integer, p_aproximada boolean) returns text
  language sql stable security definer set search_path = public as $$
  select left('Del documento «' || coalesce((select d.nombre from public.entrega_documentos d where d.id = p_documento), 'documento') || '»'
    || case when p_pagina is null then '' else ', pág. ' || p_pagina end
    || case when coalesce(p_aproximada, false) then ' (recorte aproximado)' else '' end, 400);
$$;

-- Guarda las fotos que se recortaron de unas páginas de UN documento ya leído,
-- y anota que en esas páginas ya se buscó. Todo o nada.
--   p_fotos: [{ leido_id | observacion_id, ruta, pagina, aproximada }]
-- Cada foto tiene que estar subida en la carpeta de fotos de ESA lista, salir
-- de una de esas páginas y ser de un punto que salió de ESE documento. La que
-- ya estaba guardada no entra dos veces. La de un punto que ya no está —se
-- borró mientras tanto— no entra. Devuelve las rutas que guardó: con eso, quien
-- las subió borra las que sobraron.
create or replace function public.entrega_fotos_guardar(
  p_documento    bigint,
  p_paginas      integer[],
  p_fotos        jsonb     default '[]'::jsonb,
  p_modelo       text      default null,
  p_autor_id     bigint    default null,
  p_autor_nombre text      default null
) returns text[]
language plpgsql security definer set search_path = public
as $$
declare
  d        public.entrega_documentos;
  r        public.obra_recorridas;
  l        public.entrega_leidos;
  firma    record;
  foto     jsonb;
  lista    bigint;
  carpeta  text;
  ruta     text;
  pag      integer;
  aprox    boolean;
  o        bigint;
  todas    integer[];
  puestas  text[] := '{}';
begin
  -- Primero la lista y después el documento, siempre en ese orden (como en la 520).
  select x.recorrida_id into lista from public.entrega_documentos x where x.id = p_documento;
  if not found then raise exception 'Ese documento ya no está en la lista.'; end if;
  r := public.entrega_lista(lista, true);
  select * into d from public.entrega_documentos x where x.id = p_documento for update;
  if not found then raise exception 'Ese documento ya no está en la lista.'; end if;
  if d.leido_at is null then raise exception 'Ese documento todavía no está leído: primero lo lee NOVA.'; end if;
  if p_paginas is null or cardinality(p_paginas) = 0 then raise exception 'Falta decir en qué páginas se buscaron las fotos.'; end if;
  if exists (select 1 from unnest(p_paginas) s where s is null or s < 1 or s > d.paginas) then
    raise exception 'Una de esas páginas no existe en ese documento.';
  end if;
  if p_fotos is not null and jsonb_typeof(p_fotos) <> 'array' then raise exception 'Las fotos no vinieron como una lista.'; end if;
  if jsonb_array_length(coalesce(p_fotos, '[]'::jsonb)) > 80 then raise exception 'Son demasiadas fotos de una sola vez.'; end if;
  select * into firma from public.entrega_firma(p_autor_id, p_autor_nombre);
  carpeta := 'entrega/' || d.lead_id || '/' || d.recorrida_id || '/fotos/';

  for foto in select e.value from jsonb_array_elements(coalesce(p_fotos, '[]'::jsonb)) with ordinality e order by e.ordinality loop
    ruta  := nullif(btrim(coalesce(foto ->> 'ruta', '')), '');
    pag   := case when coalesce(foto ->> 'pagina', '') ~ '^[0-9]{1,4}$' then (foto ->> 'pagina')::integer end;
    aprox := coalesce(foto ->> 'aproximada', '') = 'true';
    if ruta is null or length(ruta) > 400 or left(ruta, length(carpeta)) <> carpeta or position('..' in ruta) > 0 then
      raise exception 'Una de las fotos no está en la carpeta de esta lista: no se guardó nada.';
    end if;
    if pag is null or not (pag = any (p_paginas)) then
      raise exception 'Una de las fotos no dice de qué página salió: no se guardó nada.';
    end if;
    -- La que ya estaba guardada (se cortó y se volvió a mandar) no entra dos veces.
    if exists (select 1 from public.observacion_fotos f where f.storage_path = ruta)
       or exists (select 1 from public.entrega_leidos x
                   where x.recorrida_id = d.recorrida_id and x.fotos @> jsonb_build_array(jsonb_build_object('ruta', ruta))) then
      puestas := puestas || ruta;
      continue;
    end if;

    o := null;
    if coalesce(foto ->> 'leido_id', '') ~ '^[0-9]{1,18}$' then
      select * into l from public.entrega_leidos x
       where x.id = (foto ->> 'leido_id')::bigint and x.recorrida_id = d.recorrida_id for update;
      if not found then continue; end if;
      if not exists (select 1 from jsonb_array_elements(l.fuentes) f where f ->> 'documento_id' = d.id::text) then continue; end if;
      if l.pasado_at is null then
        if jsonb_array_length(l.fotos) >= 30 then continue; end if;
        update public.entrega_leidos x
           set fotos = x.fotos || jsonb_build_array(jsonb_build_object('ruta', ruta, 'documento_id', d.id, 'pagina', pag, 'aproximada', aprox)),
               updated_at = now()
         where x.id = l.id;
        puestas := puestas || ruta;
        continue;
      end if;
      -- Pasó a la lista mientras tanto: la foto va al punto.
      o := l.observacion_id;
      if o is null then continue; end if;
    elsif coalesce(foto ->> 'observacion_id', '') ~ '^[0-9]{1,18}$' then
      o := (foto ->> 'observacion_id')::bigint;
      if not exists (select 1 from public.obra_observaciones x
                       join public.entrega_puntos p on p.observacion_id = x.id
                      cross join lateral jsonb_array_elements(p.fuentes) f
                      where x.id = o and x.recorrida_id = d.recorrida_id and f ->> 'documento_id' = d.id::text) then
        continue;
      end if;
    else
      raise exception 'Una de las fotos no dice de qué punto es: no se guardó nada.';
    end if;

    insert into public.observacion_fotos (observacion_id, momento, storage_path, descripcion, autor_id, autor_nombre)
    values (o, 'problema', ruta, public.entrega_foto_dice(d.id, pag, aprox), firma.id, firma.nombre);
    puestas := puestas || ruta;
  end loop;

  select coalesce(array_agg(distinct s order by s), '{}') into todas from unnest(d.fotos_paginas || p_paginas) s;
  update public.entrega_documentos x
     set fotos_paginas = todas,
         fotos_con = coalesce(left(nullif(btrim(coalesce(p_modelo, '')), ''), 80), x.fotos_con),
         fotos_at = case when cardinality(todas) >= x.paginas then coalesce(x.fotos_at, now()) else null end
   where x.id = d.id;
  return puestas;
end;
$$;

-- Saca una foto de un punto del borrador: no era de ese punto. Quien la saca
-- borra después el archivo.
create or replace function public.entrega_leido_foto_quitar(p_leido bigint, p_ruta text, p_autor_id bigint default null, p_autor_nombre text default null)
returns public.entrega_leidos
language plpgsql security definer set search_path = public
as $$
declare
  l     public.entrega_leidos;
  firma record;
begin
  l := public.entrega_leido_tomar(p_leido);
  select * into firma from public.entrega_firma(p_autor_id, p_autor_nombre);
  update public.entrega_leidos x
     set fotos = coalesce((select jsonb_agg(f.value order by f.ordinality)
                             from jsonb_array_elements(x.fotos) with ordinality f
                            where f.value ->> 'ruta' is distinct from p_ruta), '[]'::jsonb),
         updated_at = now()
   where x.id = l.id
  returning * into l;
  return l;
end;
$$;

-- ── 3. Lo de la 520 que ahora lleva las fotos ────────────────────────────────

-- Dos puntos del borrador que son el mismo, cada uno de un documento distinto:
-- queda uno solo, con las dos procedencias y las fotos de los dos.
create or replace function public.entrega_leido_juntar(p_queda bigint, p_se_va bigint, p_autor_id bigint default null, p_autor_nombre text default null)
returns public.entrega_leidos
language plpgsql security definer set search_path = public
as $$
declare
  a     public.entrega_leidos;
  b     public.entrega_leidos;
  firma record;
begin
  if p_queda is null or p_se_va is null or p_queda = p_se_va then raise exception 'Hacen falta dos puntos distintos.'; end if;
  -- Siempre en el mismo orden, para que dos personas a la vez no se traben.
  if p_queda < p_se_va then
    a := public.entrega_leido_tomar(p_queda); b := public.entrega_leido_tomar(p_se_va);
  else
    b := public.entrega_leido_tomar(p_se_va); a := public.entrega_leido_tomar(p_queda);
  end if;
  if a.recorrida_id <> b.recorrida_id then raise exception 'Esos dos puntos no son de la misma lista.'; end if;
  if exists (select 1 from jsonb_array_elements(a.fuentes) x, jsonb_array_elements(b.fuentes) y
              where x ->> 'documento_id' = y ->> 'documento_id') then
    raise exception 'Los dos salieron del mismo documento: quedan como dos puntos.';
  end if;
  if jsonb_array_length(a.fuentes) + jsonb_array_length(b.fuentes) > 20 then raise exception 'Ese punto ya junta demasiados.'; end if;
  select * into firma from public.entrega_firma(p_autor_id, p_autor_nombre);
  update public.entrega_leidos x
     set fuentes = a.fuentes || b.fuentes,
         fotos = coalesce((select jsonb_agg(f.value order by f.ordinality)
                             from jsonb_array_elements(a.fotos || b.fotos) with ordinality f
                            where f.ordinality <= 30), '[]'::jsonb),
         dudoso = a.dudoso or b.dudoso,
         duda = coalesce(a.duda, b.duda),
         incluido = a.incluido or b.incluido,
         orden = least(a.orden, b.orden),
         comparado = true,
         updated_at = now()
   where x.id = a.id
  returning * into a;
  delete from public.entrega_leidos where id = b.id;
  return a;
end;
$$;

-- Lo contrario: un punto que estaba en varios documentos vuelve a ser uno por
-- documento, cada uno con las palabras y las fotos de su documento. El que
-- queda conserva lo que se le haya corregido.
create or replace function public.entrega_leido_separar(p_leido bigint, p_autor_id bigint default null, p_autor_nombre text default null)
returns setof public.entrega_leidos
language plpgsql security definer set search_path = public
as $$
declare
  l      public.entrega_leidos;
  firma  record;
  fuente jsonb;
  i      integer;
  t      text;
begin
  l := public.entrega_leido_tomar(p_leido);
  if jsonb_array_length(l.fuentes) < 2 then raise exception 'Ese punto salió de un solo documento.'; end if;
  select * into firma from public.entrega_firma(p_autor_id, p_autor_nombre);
  for fuente, i in select e.value, e.ordinality::integer from jsonb_array_elements(l.fuentes) with ordinality e loop
    if i = 1 then continue; end if;
    t := coalesce(public.entrega_texto(fuente ->> 'titulo'), l.titulo);
    return query
      insert into public.entrega_leidos (lead_id, recorrida_id, orden, titulo, detalle, ubicacion, dudoso, duda, incluido, comparado, fuentes, fotos)
      values (l.lead_id, l.recorrida_id, l.orden, left(t, 500), nullif(btrim(coalesce(fuente ->> 'detalle', '')), ''),
        public.entrega_texto(fuente ->> 'ubicacion'), coalesce(fuente ->> 'dudoso', '') = 'true',
        case when coalesce(fuente ->> 'dudoso', '') = 'true' then public.entrega_texto(fuente ->> 'duda') end,
        l.incluido, true, jsonb_build_array(fuente),
        coalesce((select jsonb_agg(f.value order by f.ordinality) from jsonb_array_elements(l.fotos) with ordinality f
                   where f.value ->> 'documento_id' = fuente ->> 'documento_id'), '[]'::jsonb))
      returning *;
  end loop;
  -- Al que queda le quedan las fotos que no se fueron con ninguno de los otros.
  return query
    update public.entrega_leidos x
       set fuentes = jsonb_build_array(l.fuentes -> 0), comparado = true, updated_at = now(),
           fotos = coalesce((select jsonb_agg(f.value order by f.ordinality) from jsonb_array_elements(l.fotos) with ordinality f
                              where not exists (select 1 from jsonb_array_elements(l.fuentes) with ordinality e
                                                 where e.ordinality > 1 and e.value ->> 'documento_id' = f.value ->> 'documento_id')), '[]'::jsonb)
     where x.id = l.id
    returning *;
end;
$$;

-- Pasa a la lista lo marcado del borrador: cada uno queda como un punto, que
-- el cliente ve, con de qué documento y página salió y con sus fotos, como
-- fotos de «cómo estaba». Todo o nada, y cada uno una sola vez.
create or replace function public.entrega_leidos_pasar(p_recorrida bigint, p_autor_id bigint default null, p_autor_nombre text default null)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  r     public.obra_recorridas;
  l     public.entrega_leidos;
  firma record;
  o     bigint;
  obra  bigint;
  n     integer := 0;
begin
  r := public.entrega_lista(p_recorrida, true);
  select * into firma from public.entrega_firma(p_autor_id, p_autor_nombre);
  obra := coalesce(r.obra_id, (select x.obra_id from public.leads x where x.id = r.lead_id));
  for l in select * from public.entrega_leidos x
            where x.recorrida_id = r.id and x.pasado_at is null and x.incluido
            order by x.orden, x.id for update loop
    insert into public.obra_observaciones (lead_id, obra_id, recorrida_id, titulo, detalle, ubicacion, prioridad, origen, fecha_visto,
      visible_cliente, created_by, created_nombre)
    values (r.lead_id, obra, r.id, l.titulo, l.detalle, l.ubicacion, 'media', 'recorrida', r.fecha, true, firma.id, firma.nombre)
    returning id into o;
    insert into public.entrega_puntos (observacion_id, fuentes)
    values (o, (select coalesce(jsonb_agg(jsonb_build_object('documento_id', f -> 'documento_id', 'pagina', f -> 'pagina')), '[]'::jsonb)
                  from jsonb_array_elements(l.fuentes) f));
    -- Sus fotos, en el orden en que estaban. Una que ya es de otro punto no se repite.
    insert into public.observacion_fotos (observacion_id, momento, storage_path, descripcion, autor_id, autor_nombre)
    select o, 'problema', f.value ->> 'ruta',
           public.entrega_foto_dice(case when coalesce(f.value ->> 'documento_id', '') ~ '^[0-9]{1,18}$' then (f.value ->> 'documento_id')::bigint end,
             case when coalesce(f.value ->> 'pagina', '') ~ '^[0-9]{1,4}$' then (f.value ->> 'pagina')::integer end,
             coalesce(f.value ->> 'aproximada', '') = 'true'),
           firma.id, firma.nombre
      from jsonb_array_elements(l.fotos) with ordinality f
     where nullif(btrim(coalesce(f.value ->> 'ruta', '')), '') is not null
       and not exists (select 1 from public.observacion_fotos y where y.storage_path = f.value ->> 'ruta')
     order by f.ordinality;
    update public.entrega_leidos x
       set observacion_id = o, pasado_at = now(), pasado_por = firma.id, pasado_nombre = firma.nombre, updated_at = now()
     where x.id = l.id;
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'No hay ningún punto marcado para pasar.'; end if;
  return n;
end;
$$;

-- Descarta lo que quedó en el borrador sin pasar. Un documento del que no
-- queda ningún punto —ni en el borrador ni en la lista— vuelve a estar sin
-- leer, y sin sus fotos buscadas: se puede leer de nuevo, o sacar. Los archivos
-- de las fotos descartadas los borra quien descarta.
create or replace function public.entrega_leidos_descartar(p_recorrida bigint, p_autor_id bigint default null, p_autor_nombre text default null)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  r     public.obra_recorridas;
  firma record;
  n     integer;
begin
  r := public.entrega_lista(p_recorrida, false);
  select * into firma from public.entrega_firma(p_autor_id, p_autor_nombre);
  delete from public.entrega_leidos x where x.recorrida_id = r.id and x.pasado_at is null;
  get diagnostics n = row_count;
  update public.entrega_documentos d
     set leido_at = null, leido_con = null, paginas_sin_leer = '{}', fotos_paginas = '{}', fotos_at = null, fotos_con = null
   where d.recorrida_id = r.id and d.leido_at is not null
     and not exists (select 1 from public.entrega_leidos x, jsonb_array_elements(x.fuentes) f
                      where x.recorrida_id = r.id and f ->> 'documento_id' = d.id::text);
  return n;
end;
$$;

-- ── 4. El horario de cada punto ──────────────────────────────────────────────

-- La hora de ingreso y la de salida de quien va a hacer el trabajo. Cada una
-- por separado: lo que no se manda (null) queda como estaba, y '' la borra. Van
-- como 08:30. Si no cambió nada, no se vuelve a firmar.
create or replace function public.entrega_horario(p_observacion bigint, p_ingreso text default null, p_salida text default null,
  p_autor_id bigint default null, p_autor_nombre text default null)
returns public.entrega_puntos
language plpgsql security definer set search_path = public
as $$
declare
  p       public.entrega_puntos;
  firma   record;
  ing     text := btrim(coalesce(p_ingreso, ''));
  sal     text := btrim(coalesce(p_salida, ''));
  como    constant text := '^([01]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$';
  entra   time;
  sale    time;
begin
  if not exists (select 1 from public.obra_observaciones o join public.obra_recorridas r on r.id = o.recorrida_id
                  where o.id = p_observacion and r.tipo = 'entrega') then
    raise exception 'El horario es de los puntos de un punch list.';
  end if;
  if ing <> '' and ing !~ como then raise exception 'La hora de ingreso no se entiende: va como 08:30.'; end if;
  if sal <> '' and sal !~ como then raise exception 'La hora de salida no se entiende: va como 17:00.'; end if;
  select * into firma from public.entrega_firma(p_autor_id, p_autor_nombre);
  select * into p from public.entrega_puntos x where x.observacion_id = p_observacion for update;
  if not found then
    -- Borrar un horario que nunca se puso no deja nada anotado.
    if ing = '' and sal = '' then return null; end if;
    insert into public.entrega_puntos (observacion_id) values (p_observacion) on conflict (observacion_id) do nothing;
    select * into p from public.entrega_puntos x where x.observacion_id = p_observacion for update;
  end if;
  entra := case when p_ingreso is null then p.hora_ingreso when ing = '' then null else ing::time end;
  sale  := case when p_salida  is null then p.hora_salida  when sal = '' then null else sal::time end;
  if entra is distinct from p.hora_ingreso or sale is distinct from p.hora_salida then
    update public.entrega_puntos x
       set hora_ingreso = entra, hora_salida = sale, horario_por = firma.id, horario_nombre = firma.nombre, horario_at = now(), updated_at = now()
     where x.observacion_id = p_observacion
    returning * into p;
  end if;
  return p;
end;
$$;

-- ── Las reglas ───────────────────────────────────────────────────────────────
-- Las tablas siguen como en la 520: leer, el equipo; escribir, nadie desde la
-- app. Las funciones que se volvieron a definir conservan sus permisos.

revoke all on function public.entrega_foto_dice(bigint, integer, boolean) from public, anon, authenticated;
grant execute on function public.entrega_foto_dice(bigint, integer, boolean) to service_role;

revoke all on function public.entrega_fotos_guardar(bigint, integer[], jsonb, text, bigint, text) from public, anon;
revoke all on function public.entrega_leido_foto_quitar(bigint, text, bigint, text) from public, anon;
revoke all on function public.entrega_horario(bigint, text, text, bigint, text) from public, anon;
grant execute on function public.entrega_fotos_guardar(bigint, integer[], jsonb, text, bigint, text) to authenticated, service_role;
grant execute on function public.entrega_leido_foto_quitar(bigint, text, bigint, text) to authenticated, service_role;
grant execute on function public.entrega_horario(bigint, text, text, bigint, text) to authenticated, service_role;

comment on column public.entrega_documentos.fotos_paginas is
  'Las páginas de este documento en las que ya se buscaron las fotos de las observaciones. Cuando están todas, fotos_at dice cuándo se terminó.';
comment on column public.entrega_leidos.fotos is
  'Las fotos que se recortaron del documento para este punto del borrador: [{ ruta, documento_id, pagina, aproximada }]. Al pasar a la lista quedan como fotos de «cómo estaba» (observacion_fotos).';
comment on column public.entrega_puntos.hora_ingreso is
  'A qué hora ingresa quien va a hacer el trabajo de este punto. La fecha es la de la observación (fecha_limite).';
comment on column public.entrega_puntos.hora_salida is
  'A qué hora sale quien va a hacer el trabajo de este punto. Puede ser más temprano que el ingreso: un trabajo de noche, que sale al otro día.';
