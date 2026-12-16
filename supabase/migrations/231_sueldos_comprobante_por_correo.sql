-- 231 · El comprobante de cada sueldo, por correo a esa persona.
--
-- Hernán, 15/12/2026: «¿También subir el comprobante de pago? Ponerle el correo
-- de cada uno de ellos y FOREMAN envía un correo». Eligió un comprobante por
-- persona: a cada uno le llega solo el suyo, y nadie ve el sueldo de otro.
--
--   · En la ficha de cada persona, su correo.
--   · En cada sueldo pagado, su comprobante. Al subirlo, FOREMAN se lo manda a
--     esa persona (api/_aviso-oficina.js), una vez por comprobante: lo anota en
--     correo_estado antes de mandarlo. Si se cambia el papel, se manda de nuevo.
--   · El comprobante y la nota se escriben también con el sueldo pagado.
--
-- Cambia una función desde su última versión (oficina_cuida_la_linea, 230).
-- Agrega columnas y no toca ninguna fila. Se puede correr más de una vez.

alter table public.oficina_empleados add column if not exists email text;
comment on column public.oficina_empleados.email is 'Su correo: ahí le llega el comprobante de su sueldo (migración 231).';

alter table public.oficina_rol_lineas
  add column if not exists comprobante_url    text,
  add column if not exists comprobante_nombre text,
  add column if not exists comprobante_por    text,
  add column if not exists comprobante_at     timestamptz,
  add column if not exists correo_estado      text,
  add column if not exists correo_a           text,
  add column if not exists correo_at          timestamptz,
  add column if not exists correo_motivo      text;

do $$ begin
  alter table public.oficina_rol_lineas add constraint oficina_rol_lineas_correo_estado
    check (correo_estado is null or correo_estado in ('enviando', 'enviado', 'fallo'));
exception when duplicate_object then null; end $$;

comment on column public.oficina_rol_lineas.comprobante_url is 'El comprobante de ese sueldo, ya pagado: le llega por correo a esa persona (migración 231).';
comment on column public.oficina_rol_lineas.correo_estado is 'El correo con el comprobante: enviando, enviado o fallo. Lo escribe el servidor (migración 231).';

-- ── CADA SUELDO ─────────────────────────────────────────────────────────────
-- Igual que en la 230, salvo el comprobante.

create or replace function public.oficina_cuida_la_linea() returns trigger
  language plpgsql set search_path = public as $$
declare
  v_estado text;
  v_al_costado text[] := array['nota', 'updated_at', 'comprobante_url', 'comprobante_nombre', 'comprobante_por', 'comprobante_at',
                               'correo_estado', 'correo_a', 'correo_at', 'correo_motivo'];
begin
  -- Un pendiente no se paga, tampoco desde oficina_pagar: el pago entero se cae.
  if tg_op = 'UPDATE' and new.pago_id is not null and old.pago_id is null and new.pendiente then
    raise exception 'Ese sueldo está pendiente: primero se aprueba.';
  end if;
  if current_user <> 'authenticated' or coalesce(current_setting('foreman.oficina', true), '') = 'si' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  -- La nota y el comprobante se escriben también con el rol aprobado o el sueldo
  -- pagado: no cambian ni el monto ni de dónde sale. El comprobante, recién
  -- pagado el sueldo; y uno nuevo se vuelve a mandar por correo.
  if tg_op = 'UPDATE' and (to_jsonb(new) - v_al_costado) = (to_jsonb(old) - v_al_costado) then
    if new.comprobante_url is distinct from old.comprobante_url then
      if new.comprobante_url is not null and new.pago_id is null then
        raise exception 'El comprobante de un sueldo se sube después de pagarlo.';
      end if;
      new.comprobante_at := case when new.comprobante_url is null then null else now() end;
      new.correo_estado := null; new.correo_a := null; new.correo_at := null; new.correo_motivo := null;
    end if;
    return new;
  end if;
  if tg_op <> 'INSERT' and old.pago_id is not null then
    raise exception 'Ese sueldo ya está pagado: para corregirlo, primero se anula el pago.';
  end if;
  if tg_op <> 'DELETE' and new.pago_id is not null then
    raise exception 'Un sueldo se marca pagado al registrar su pago.';
  end if;
  if tg_op <> 'DELETE' and new.pendiente and (tg_op = 'INSERT' or not old.pendiente) then
    new.pendiente_at := now();
  end if;
  select estado into v_estado from public.oficina_roles where id = case when tg_op = 'DELETE' then old.rol_id else new.rol_id end;
  if v_estado = 'aprobado' then
    -- Sin pagar, se borra.
    if tg_op = 'DELETE' then return old; end if;
    if tg_op = 'INSERT' then
      raise exception 'El rol de ese mes ya está aprobado: para agregar a alguien hay que volver a abrirlo.';
    end if;
    if tg_op = 'UPDATE' and new.rol_id = old.rol_id then
      -- Pendiente, o se deja pendiente: se corrige, porque no está aprobado.
      if new.pendiente then return new; end if;
      -- La segunda aprobación.
      if old.pendiente then
        if not public.oficina_aprueba() then raise exception 'Ese sueldo lo aprueba el Director, y dice de dónde se paga.'; end if;
        if new.monto <= 0 then raise exception 'Falta el monto de ese sueldo.'; end if;
        if abs(public.oficina_suma_del_origen(new.origen) - new.monto) > 0.005 then
          raise exception 'Falta decir de dónde se paga ese sueldo.';
        end if;
        new.aprobado_at := now();
        return new;
      end if;
    end if;
    -- Aprobado, no se toca: ni el monto ni de dónde sale. Para cambiarlo se
    -- deja pendiente, o se vuelve a abrir el rol.
    raise exception 'Ese sueldo ya está aprobado: para cambiarlo, dejalo pendiente o volvé a abrir el rol.';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
