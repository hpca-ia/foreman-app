-- 515 · El tamaño de la letra del mark-up.
--
-- Hernán, 11/12/2026, al probar el mark-up en el iPad: «Dependiendo del tamaño
-- del plano, escoger el tipo de letra». Lo escrito sobre el plano —el texto y el
-- cuadro de texto— va sobre el papel y crece con la hoja: en un plano grande,
-- que se mira de cerca, la letra de siempre tapa el dibujo.
--
-- 1. LA LETRA DE CADA MARCA ESCRITA: `letra`, cuántas veces la mediana (la de
--    siempre). Vacía es la mediana: lo escrito hasta hoy queda igual.
-- 2. LA REVISIÓN NUEVA copia también la letra: lo que pasa a la revisión
--    siguiente se ve del mismo tamaño.
--
-- No toca ninguna tabla de ADMIN. No borra nada. Se puede correr más de una vez.

-- ── 1. La letra de lo escrito ────────────────────────────────────────────────

alter table public.observacion_marcas add column if not exists letra numeric(3,2);

-- Solo lo escrito tiene tamaño de letra, y dentro de lo que se puede leer.
alter table public.observacion_marcas drop constraint if exists observacion_marcas_letra;
alter table public.observacion_marcas add constraint observacion_marcas_letra check (
  letra is null or (tipo in ('texto', 'cuadro') and letra >= 0.2 and letra <= 4));

-- ── 2. La revisión nueva, con la letra ───────────────────────────────────────

-- La de la 513, tal cual, copiando además la letra de cada marca.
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
      (organizacion_id, observacion_id, cambio_id, documento_id, revision_id, ronda_id, hoja, x, y, tipo, trazo, color, texto, letra, viene_de, creado_por, creado_nombre)
    select m.organizacion_id, m.observacion_id, m.cambio_id, p_documento, vigente, nueva.id, m.hoja, m.x, m.y, m.tipo, m.trazo, m.color, m.texto, m.letra,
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

revoke all on function public.documento_nueva_ronda(bigint, date, bigint, text, bigint[]) from public, anon;
grant execute on function public.documento_nueva_ronda(bigint, date, bigint, text, bigint[]) to authenticated, service_role;
