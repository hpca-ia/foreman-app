-- 229 · Un sueldo pendiente hasta su segunda aprobación.
--
-- Hernán, 15/12/2026: «En oficina hay sueldos que se quedan pendientes o no
-- aprobados aún hasta resolver cualquier situación. Esos tener la opción de
-- borrar o de poner pendiente hasta una segunda aprobación.» Lo puede hacer el
-- Director o quien arma el rol; la segunda aprobación la da el Director.
--
-- Hasta acá el rol de un mes se aprobaba entero: si faltaba decir de dónde se
-- pagaba un solo sueldo, no se aprobaba ninguno. Y aprobado, ningún sueldo se
-- podía sacar sin volver a abrir todo el rol.
--
-- AHORA:
--   · Un sueldo sin pagar se deja «pendiente», con lo que falta resolver. No
--     entra en la aprobación del rol ni se paga, y no necesita de dónde se paga.
--   · El rol se aprueba sin los pendientes.
--   · Con el rol aprobado, el pendiente se corrige, se borra, o el Director lo
--     aprueba solo él, con su de dónde se paga: la segunda aprobación.
--   · Un sueldo sin pagar se puede borrar también con el rol aprobado.
--   · Lo pagado sigue sin tocarse: primero se anula el pago.
--
-- Solo agrega columnas y cambia las reglas de dos funciones. No toca ninguna
-- fila. Se puede correr más de una vez.

alter table public.oficina_rol_lineas
  add column if not exists pendiente        boolean not null default false,
  add column if not exists pendiente_nota   text,
  add column if not exists pendiente_at     timestamptz,
  add column if not exists pendiente_nombre text,
  add column if not exists aprobado_at      timestamptz,
  add column if not exists aprobado_nombre  text;

comment on column public.oficina_rol_lineas.pendiente is
  'Espera una segunda aprobación: no entra en la del rol ni se paga (migración 229).';
comment on column public.oficina_rol_lineas.pendiente_nota is 'Qué falta resolver para aprobarlo (migración 229).';
comment on column public.oficina_rol_lineas.aprobado_at is 'Cuándo el Director aprobó este sueldo después del rol: su segunda aprobación (migración 229).';

-- ── EL ROL SE APRUEBA SIN LOS PENDIENTES ────────────────────────────────────
-- Igual que en la 223, salvo que los pendientes no cuentan.

create or replace function public.oficina_cuida_el_rol() returns trigger
  language plpgsql set search_path = public as $$
begin
  if current_user <> 'authenticated' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if old.estado = 'aprobado' then raise exception 'Un rol aprobado no se borra.'; end if;
    return old;
  end if;
  if new.estado = 'aprobado' and (tg_op = 'INSERT' or old.estado <> 'aprobado') then
    if not public.oficina_aprueba() then raise exception 'El rol lo aprueba el Director, y dice de dónde se paga cada sueldo.'; end if;
    if not exists (select 1 from public.oficina_rol_lineas l where l.rol_id = new.id and l.monto > 0 and not l.pendiente) then
      raise exception 'No queda ningún sueldo para aprobar: están todos pendientes o sin monto.';
    end if;
    if exists (select 1 from public.oficina_rol_lineas l where l.rol_id = new.id and l.monto > 0 and not l.pendiente
               and abs(public.oficina_suma_del_origen(l.origen) - l.monto) > 0.005) then
      raise exception 'Falta decir de dónde se paga algún sueldo.';
    end if;
  end if;
  return new;
end $$;

-- ── CADA SUELDO ─────────────────────────────────────────────────────────────

create or replace function public.oficina_cuida_la_linea() returns trigger
  language plpgsql set search_path = public as $$
declare v_estado text;
begin
  -- Un pendiente no se paga, tampoco desde oficina_pagar: el pago entero se cae.
  if tg_op = 'UPDATE' and new.pago_id is not null and old.pago_id is null and new.pendiente then
    raise exception 'Ese sueldo está pendiente: primero se aprueba.';
  end if;
  if current_user <> 'authenticated' or coalesce(current_setting('foreman.oficina', true), '') = 'si' then
    if tg_op = 'DELETE' then return old; end if;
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
