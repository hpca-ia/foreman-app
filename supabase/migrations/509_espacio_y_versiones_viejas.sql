-- 509 · Cuánto espacio ocupan los documentos, y cuáles son versiones viejas.
--
-- Hernán, 9/12/2026, al aprobar lo que faltaba del 1b: ver cuánto espacio usa
-- la empresa y cada proyecto, ponerle un tope (`organizaciones.cupo_bytes`, que
-- ya existe desde la 500), y marcar las versiones viejas. Sobre mudarlas a
-- Dropbox: «solo marcarlas», por ahora.
--
-- UNA VERSIÓN VIEJA es una revisión reemplazada —o anulada— hace más de
-- `meses_para_archivar` meses (6, y se cambia en Ajustes). No se guarda una
-- marca: se calcula cada vez, así nunca queda desactualizada. Nada se mueve ni
-- se borra.
--
-- `cde_espacio()` devuelve números, por proyecto: no entrega ningún nombre ni
-- ninguna ruta. Por eso corre con permiso propio (security definer): el total
-- tiene que ser el mismo lo pida quien lo pida, también quien por su cargo no
-- ve algún documento.
--
-- No cambia ningún dato. Se puede correr más de una vez.

alter table public.organizaciones add column if not exists meses_para_archivar integer not null default 6
  check (meses_para_archivar between 1 and 120);

create or replace function public.cde_espacio()
returns table (lead_id bigint, bytes bigint, viejas_bytes bigint, viejas integer, recibidos_bytes bigint)
language sql stable security definer set search_path = public
as $$
  with archivos as (
    -- Los archivos de Documentos se reconocen por dónde están guardados.
    select a.lead_id, a.id, coalesce(a.tamano, 0)::bigint as tamano
      from public.proyecto_archivos a
     where a.storage_path ~ '^proyecto-[0-9]+/documentos/'
  ), viejas as (
    select distinct f.id
      from public.documento_revisiones r
      join public.organizaciones o on o.id = r.organizacion_id
     cross join lateral (values (r.archivo_id), (r.vista_archivo_id)) as f(id)
     where f.id is not null and r.reemplazada_at is not null
       and r.reemplazada_at < now() - make_interval(months => o.meses_para_archivar)
  ), por_proyecto as (
    select a.lead_id,
           sum(a.tamano)::bigint as bytes,
           coalesce(sum(a.tamano) filter (where a.id in (select id from viejas)), 0)::bigint as viejas_bytes,
           count(*) filter (where a.id in (select id from viejas))::integer as viejas
      from archivos a group by a.lead_id
  ), recibidos as (
    -- Lo que subió un externo y todavía no es una revisión también ocupa.
    select r.lead_id, sum(coalesce(r.tamano, 0))::bigint as bytes
      from public.documento_recibidos r where r.estado <> 'aceptado' group by r.lead_id
  )
  select coalesce(p.lead_id, x.lead_id),
         coalesce(p.bytes, 0) + coalesce(x.bytes, 0),
         coalesce(p.viejas_bytes, 0),
         coalesce(p.viejas, 0),
         coalesce(x.bytes, 0)
    from por_proyecto p full join recibidos x on x.lead_id = p.lead_id;
$$;

revoke all on function public.cde_espacio() from public, anon;
grant execute on function public.cde_espacio() to authenticated, service_role;
