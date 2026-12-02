-- 507 · Quién aprobó: el Director o el cliente.
--
-- Hernán, 1/12/2026: «lo puedo aprobar yo como director, o también un
-- cliente». Hasta acá una revisión decía «Aprobado» y nada más: no decía quién,
-- la podía marcar cualquiera que editara el proyecto, y cuando el cliente
-- aprobaba desde su enlace alguien tenía que acordarse de marcarla.
--
-- Desde acá son dos aprobaciones, y cada una queda con su firma:
--
--   · LA DE ADENTRO. `aprobada_por`, `aprobada_nombre`, `aprobada_at`. La da
--     quien tiene el permiso `cde.aprobar`: de fábrica, solo el Director; se le
--     prende a quien él quiera, como los demás permisos. La base lo comprueba:
--     no alcanza con esconder el botón.
--
--   · LA DEL CLIENTE. `cliente_aprobo_at`. Cuando el cliente dice que sí en su
--     enlace (aprobaciones_cliente), la revisión que se le pidió pasa SOLA a
--     «Aprobado» y queda anotado que fue él.
--
-- El paso del cliente cuelga de una tabla de ADMIN (aprobaciones_cliente) con
-- un disparador. Está hecho para no romperle nada: si algo de Documentos
-- fallara, la respuesta del cliente se guarda igual.
--
-- No cambia ninguna revisión existente: las que ya están aprobadas quedan
-- aprobadas, sin firma. Se puede correr más de una vez.

alter table public.documento_revisiones add column if not exists aprobada_por      bigint;
alter table public.documento_revisiones add column if not exists aprobada_nombre   text;
alter table public.documento_revisiones add column if not exists aprobada_at       timestamptz;
alter table public.documento_revisiones add column if not exists cliente_aprobo_at timestamptz;

-- La historia aprende a decir «el cliente aprobó».
alter table public.documento_movimientos drop constraint if exists documento_movimientos_que_check;
alter table public.documento_movimientos add constraint documento_movimientos_que_check
  check (que in ('creado', 'revision', 'estado', 'datos', 'aprobacion', 'anulada', 'cliente'));

-- ¿Quien pregunta puede aprobar una revisión? El Director siempre. Los demás,
-- según su permiso: el de la persona manda sobre el de su cargo; sin ninguno, no.
create or replace function public.cde_puede_aprobar() returns boolean
  language sql stable as $$
  select public.cde_cargo() = 'owner'
      or coalesce(
           (select p.activo from public.usuario_permisos p where p.usuario_id = public.usuario_foreman() and p.permiso = 'cde.aprobar'),
           (select p.activo from public.permisos_rol p where p.rol = public.cde_cargo() and p.permiso = 'cde.aprobar'),
           false);
$$;

-- Al pasar a «Aprobado»: se comprueba el permiso de quien lo hace desde la app
-- y se anota la hora. El servidor (la respuesta del cliente) pasa sin permiso
-- de persona: no es una persona.
create or replace function public.documento_al_aprobar() returns trigger
  language plpgsql as $$
begin
  if new.estado = 'aprobado' and old.estado is distinct from 'aprobado' then
    if current_user = 'authenticated' and not public.cde_puede_aprobar() then
      raise exception 'No tenés el permiso de aprobar revisiones. La aprueba el Director.';
    end if;
    if new.cliente_aprobo_at is null then
      new.aprobada_at := coalesce(new.aprobada_at, now());
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists documento_al_aprobar on public.documento_revisiones;
create trigger documento_al_aprobar before update on public.documento_revisiones
  for each row execute function public.documento_al_aprobar();

-- Cuando el cliente aprueba: la revisión que se le pidió —la vigente de ese
-- punto, cuyo archivo es uno de los que aprobó— pasa a «Aprobado».
create or replace function public.documento_lo_aprobo_el_cliente() returns trigger
  language plpgsql as $$
declare
  r public.documento_revisiones;
begin
  if new.respuesta is distinct from 'aprobado' or new.task_id is null then return new; end if;
  if tg_op = 'UPDATE' and old.respuesta is not distinct from new.respuesta then return new; end if;
  begin
    for r in
      select x.* from public.documento_revisiones x
       where x.aprobacion_task_id = new.task_id and x.anulada_at is null and x.reemplazada_at is null
         and x.estado in ('en_curso', 'compartido')
         and x.archivo_id in (select (a ->> 'id')::bigint from jsonb_array_elements(coalesce(new.archivos, '[]'::jsonb)) a where a ->> 'id' ~ '^\d+$')
    loop
      update public.documento_revisiones
         set estado = 'aprobado', estado_at = coalesce(new.respuesta_at, now()), cliente_aprobo_at = coalesce(new.respuesta_at, now())
       where id = r.id;
      insert into public.documento_movimientos (documento_id, revision_id, revision, que, de, a, detalle, autor_nombre)
      values (r.documento_id, r.id, r.revision, 'cliente', r.estado, 'aprobado', nullif(trim(coalesce(new.respuesta_nota, '')), ''), 'El cliente');
    end loop;
  exception when others then
    -- Lo de Documentos no puede dejar al cliente sin poder aprobar.
    null;
  end;
  return new;
end;
$$;

drop trigger if exists documento_lo_aprobo_el_cliente on public.aprobaciones_cliente;
create trigger documento_lo_aprobo_el_cliente after insert or update of respuesta on public.aprobaciones_cliente
  for each row execute function public.documento_lo_aprobo_el_cliente();

revoke all on function public.cde_puede_aprobar() from public, anon;
grant execute on function public.cde_puede_aprobar() to authenticated, service_role;
