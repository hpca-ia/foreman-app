-- EL PUNCH LIST: DUPLICAR UNA LISTA, Y EL NOMBRE DE CADA LISTA (CDE)
--
-- Hernán, 22/12/2026: «Importante poder duplicar un punch list por si quieres
-- proponer dos opciones de gestión». Se le llevó dibujado el 23/12/2026, con la
-- copia como un borrador que solo veía el equipo, y eligió otra cosa: «ver el
-- cliente las dos op». La copia es entonces una lista más del proyecto: la ven
-- el equipo, el cliente y los Externos, cada una con su nombre.
--
--   · EL NOMBRE de una lista va en `obra_recorridas.nota`. Esa columna está
--     desde la 072 y un punch list no la usaba: no hace falta una nueva, y el
--     portal del cliente ya la pide. Lo cambia la app, como cambia la fecha.
--   · `entrega_lista_duplicar(...)`: arma otra lista igual, de una vez o nada,
--     y le pone nombre a las dos.
--
-- QUÉ LLEVA LA COPIA. Cada punto como está —lo solicitado, el lugar, el
-- estado, las fechas, los vistos buenos y lo que dijo el cliente—, con su
-- comentario, su horario, su realización y su categoría (`entrega_puntos`),
-- sus fotos, sus responsables y sus notas. En el mismo orden: cada punto queda
-- con el mismo número en las dos.
--
-- LAS FOTOS NO SE COPIAN EN EL DEPÓSITO: las dos listas apuntan al mismo
-- archivo. `entrega_lista_borrar` (522) ya no saca del depósito un archivo que
-- todavía use otro punto, así que borrar una de las dos no le rompe las fotos
-- a la otra. Quitar UNA foto lo cuida la app (observaciones.js →
-- borrarFotoObs): saca el archivo solo si ningún otro punto lo usa.
--
-- QUÉ NO LLEVA.
--   · Los documentos que leyó NOVA y su borrador: quedan en la original. Un
--     archivo del proyecto es de una sola lista (`entrega_documentos.archivo_id`
--     no se repite), y por eso los puntos de la copia no dicen de qué página
--     salieron. Sus fotos sí van: ya son fotos del punto.
--   · Los pines sobre los planos y los dibujos sobre las fotos.
--   · Lo que anota el permiso de subir de un Externo (`entrega_subidas`): la
--     foto que subió ya está entre las fotos del punto, y va.
--   · A quién se le mandó la lista (`entrega_avisos`): la copia no se le mandó
--     a nadie.
--
-- No cambia ninguna tabla ni ninguna otra función. Se puede correr más de una vez.

-- ── Duplicar ─────────────────────────────────────────────────────────────────

-- Arma otra lista igual a esta y les pone nombre a las dos. La copia nace
-- abierta, aunque la original esté cerrada: se duplica para seguir trabajando.
--   p_nombre:       cómo se llama esta desde ahora. Vacío, como se llamaba.
--   p_nombre_copia: cómo se llama la copia. Hace falta, y distinto.
-- Devuelve { recorrida, puntos, fotos, nombre, nombre_copia }.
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

    -- Su comentario, su horario, su realización y su categoría, con quién firmó
    -- cada cosa. De qué página salió no va: el documento queda en la original.
    insert into public.entrega_puntos (observacion_id, organizacion_id, acuerdo, acuerdo_por, acuerdo_nombre, acuerdo_at, fuentes,
      hora_ingreso, hora_salida, horario_por, horario_nombre, horario_at,
      realizacion_fecha, realizacion_hora, realizacion_por, realizacion_nombre, realizacion_at,
      culmino_fecha, culmino_hora, culmino_por, culmino_nombre, culmino_at,
      categoria, categoria_por, categoria_nombre, categoria_at, created_at, updated_at)
    select punto, p.organizacion_id, p.acuerdo, p.acuerdo_por, p.acuerdo_nombre, p.acuerdo_at, '[]'::jsonb,
      p.hora_ingreso, p.hora_salida, p.horario_por, p.horario_nombre, p.horario_at,
      p.realizacion_fecha, p.realizacion_hora, p.realizacion_por, p.realizacion_nombre, p.realizacion_at,
      p.culmino_fecha, p.culmino_hora, p.culmino_por, p.culmino_nombre, p.culmino_at,
      p.categoria, p.categoria_por, p.categoria_nombre, p.categoria_at, p.created_at, p.updated_at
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

-- ── Las reglas ───────────────────────────────────────────────────────────────
-- Como las demás funciones del punch list: el equipo, desde la app, y el servidor.

revoke all on function public.entrega_lista_duplicar(bigint, text, text, bigint, text) from public, anon;
grant execute on function public.entrega_lista_duplicar(bigint, text, text, bigint, text) to authenticated, service_role;

comment on function public.entrega_lista_duplicar(bigint, text, text, bigint, text) is
  'Duplica un punch list: otra lista igual, con sus puntos, fotos (el mismo archivo), responsables, notas, comentario, horario y categoría. Les pone nombre a las dos (obra_recorridas.nota). No lleva los documentos, los pines ni a quién se mandó.';
