-- 248 · LIQUIDACIONES: LA TAREA DE «CORREGIR» CUANDO LA PLANILLA LA EMPEZÓ EL PROVEEDOR
--
-- Cuando el residente observa una planilla enviada, vuelve a borrador y a quien
-- la cargó le queda la tarea «Corregir la planilla…» (`liq_avisar`, 237 y 242).
-- Desde la 530 el proveedor puede empezar su planilla por su enlace: esa no
-- tiene a nadie del equipo como quien la cargó (`creado_por` vacío), y la tarea
-- no le quedaba a nadie.
--
-- Ahora, si la planilla no tiene quien la cargó, la tarea le queda al residente
-- del proyecto que no sea quien la observó; si no hay otro, al Director. Es la
-- misma gente que revisa lo que llena el proveedor (530): la corrige o se la
-- devuelve. La planilla que cargó alguien del equipo sigue igual que antes.
--
-- Es la función de la 242, entera, con ese solo cambio. No cambia ninguna tabla
-- ni ningún dato. Se puede correr más de una vez. Necesita la 237 y la 242.

create or replace function public.liq_avisar(p public.liq_planillas) returns bigint[]
language plpgsql security definer set search_path = public as $$
declare
  k public.liq_contratos;
  f record;
  v_lead bigint;
  v_para bigint[];
  v_titulo text;
  v_nota text;
  v_total numeric;
  v_ids bigint[] := '{}';
  v_id bigint;
  u bigint;
begin
  update public.tasks t set status = 'listo' where t.id = any(p.tareas) and t.status <> 'listo';
  select * into k from public.liq_contratos c where c.id = p.contrato_id;
  select * into f from public.liq_firma();
  select l.id into v_lead from public.leads l where l.obra_id = k.obra_id order by l.id limit 1;
  v_nota := format('Liquidaciones · %s%s · %s', k.codigo, coalesce(' ' || nullif(btrim(k.objeto), ''), ''), k.proveedor_nombre);
  if p.observada_texto is not null then
    v_nota := v_nota || E'\n' || format('La observó %s: «%s»', coalesce(p.observada_nombre, 'alguien'), p.observada_texto);
  end if;

  if p.estado = 'enviada' then
    select array_agg(distinct x.id) into v_para from public.lead_accesos a join public.usuarios x on x.id = a.usuario_id
     where a.lead_id = v_lead and x.rol = 'residente' and coalesce(x.activo, true);
    if v_para is null then
      select array_agg(x.id) into v_para from public.usuarios x where x.rol = 'owner' and coalesce(x.activo, true);
    end if;
    v_titulo := format('Aprobar la planilla de liquidación N° %s · %s', p.numero, k.proveedor_nombre);
  elsif p.estado = 'aprobada_residente' then
    select array_agg(x.id) into v_para from public.usuarios x where public.liq_puede_el(x.id, 'liquidaciones.aprobar');
    v_titulo := format('Visto de la oficina: planilla de liquidación N° %s · %s', p.numero, k.proveedor_nombre);
  elsif p.estado = 'lista_para_pago' then
    select array_agg(x.id) into v_para from public.usuarios x where public.liq_puede_el(x.id, 'liquidaciones.aprobar');
    select c.total_a_pagar into v_total from public.liq_cuentas(p.contrato_id) c where c.planilla_id = p.id;
    v_titulo := case when coalesce(v_total, 0) <= 0
      then format('Cerrar la planilla de liquidación N° %s · %s · no queda nada por pagar', p.numero, k.proveedor_nombre)
      else format('Pagar la planilla de liquidación N° %s · %s · $%s', p.numero, k.proveedor_nombre, public.liq_plata(v_total)) end;
  elsif p.estado = 'borrador' and p.observada_texto is not null then
    if p.creado_por is not null then
      v_para := array[p.creado_por];
    else
      -- La empezó el proveedor: le toca al residente del proyecto que no sea
      -- quien la observó y, si no hay otro, al Director.
      select array_agg(distinct x.id) into v_para from public.lead_accesos a join public.usuarios x on x.id = a.usuario_id
       where a.lead_id = v_lead and x.rol = 'residente' and coalesce(x.activo, true) and x.id is distinct from f.id;
      if v_para is null then
        select array_agg(x.id) into v_para from public.usuarios x where x.rol = 'owner' and coalesce(x.activo, true);
      end if;
    end if;
    v_titulo := format('Corregir la planilla de liquidación N° %s · %s', p.numero, k.proveedor_nombre);
  end if;

  foreach u in array coalesce(v_para, '{}'::bigint[]) loop
    continue when u is null or u = f.id;
    insert into public.tasks (title, lead_id, assignee_id, created_by, type, priority, status, notes)
    values (v_titulo, v_lead, u, coalesce(f.id, u), 'Gestión', 'media', 'en-progreso', v_nota)
    returning id into v_id;
    v_ids := v_ids || v_id;
  end loop;

  perform set_config('liq.funcion', 'si', true);
  update public.liq_planillas x set tareas = v_ids where x.id = p.id;
  perform set_config('liq.funcion', '', true);
  return v_ids;
end $$;

-- Sigue siendo de uso interno: la llaman solo los pasos de la planilla.
revoke all on function public.liq_avisar(public.liq_planillas) from public, anon, authenticated;
