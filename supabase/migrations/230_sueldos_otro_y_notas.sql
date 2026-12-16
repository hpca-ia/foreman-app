-- 230 · De dónde se paga un sueldo, escrito a mano, y una nota en cada sueldo.
--
-- Hernán, 15/12/2026: «hay otros métodos de pago de los sueldos... tal vez de
-- proyectos pasados que no están activos en FOREMAN, permite ingresar
-- manualmente de dónde se pagaría». Y lo que había pedido antes: notas con los
-- comentarios de cada trabajador, en su sueldo.
--
-- «OTRO», ESCRITO A MANO. En `origen` va { otro: "…", monto }. Eligió «Fuera de
-- FOREMAN»: lo que paga no baja ninguna caja, ni la central, ni arma préstamo;
-- queda escrito de dónde salió. Al pagar, en las cajas se anota lo demás
-- (src/modules/oficina/repartoDeOficina.js), así que el costo repartido ahora
-- suma lo pagado menos lo de «Otro». Lo de «Otro» se lee de lo aprobado.
--
-- LA NOTA de cada sueldo del mes ya existía (`oficina_rol_lineas.nota`, 223) y
-- ninguna pantalla la usaba. Ahora se escribe también con el rol aprobado o con
-- el sueldo pagado, porque no cambia ni el monto ni de dónde sale.
--
-- Cambia dos funciones, desde su última versión (oficina_pagar, 223;
-- oficina_cuida_la_linea, 229). No toca ninguna fila. Se puede correr más de una
-- vez.

-- ── PAGAR ───────────────────────────────────────────────────────────────────
-- Igual que en la 223, salvo lo de «Otro».

create or replace function public.oficina_pagar(p jsonb) returns bigint
  language plpgsql security invoker set search_path = public as $$
declare
  v_pago bigint; v_total numeric; v_costo numeric; v_lineas bigint[]; v_cuantas int;
  v_gasto bigint; v_rol bigint; v_mes date; v_estado text; v_afuera numeric;
begin
  if not oficina_puede() then raise exception 'Los pagos de Oficina los registra quien entra a Oficina.'; end if;
  if p ->> 'clase' = 'gasto' then
    select id, monto, estado into v_gasto, v_total, v_estado from oficina_gastos where id = (p ->> 'gasto_id')::bigint for update;
    if v_estado is distinct from 'aprobado' then raise exception 'Ese gasto no está aprobado, o ya se pagó.'; end if;
  elsif p ->> 'clase' = 'sueldos' then
    select id, mes, estado into v_rol, v_mes, v_estado from oficina_roles where id = (p ->> 'rol_id')::bigint for update;
    if v_estado is distinct from 'aprobado' then raise exception 'El rol de ese mes no está aprobado.'; end if;
    select array_agg(distinct x::bigint) into v_lineas from jsonb_array_elements_text(p -> 'lineas') x;
    perform 1 from oficina_rol_lineas where id = any(v_lineas) for update;
    select count(*), coalesce(sum(monto), 0) into v_cuantas, v_total
      from oficina_rol_lineas where id = any(v_lineas) and rol_id = v_rol and pago_id is null;
    if v_cuantas = 0 or v_cuantas is distinct from cardinality(v_lineas) then raise exception 'Alguno de esos sueldos ya se pagó.'; end if;
  else
    raise exception 'No se sabe qué se está pagando.';
  end if;

  if abs(v_total - (p ->> 'monto')::numeric) > 0.005 then
    raise exception 'El monto cambió mientras estaba abierto: volvé a entrar.';
  end if;
  select coalesce((select sum(-x.monto) from jsonb_to_recordset(p -> 'fondos') x(monto numeric)), 0)
       + coalesce((select sum(-x.monto) from jsonb_to_recordset(p -> 'movimientos') x(monto numeric)), 0) into v_costo;
  -- Lo que paga «Otro» queda fuera de las cajas: se lee de lo aprobado, no de lo
  -- que manda la pantalla.
  if v_gasto is not null then
    select coalesce(sum((e ->> 'monto')::numeric), 0) into v_afuera
      from oficina_gastos g, jsonb_array_elements(g.origen) e where g.id = v_gasto and e ? 'otro';
  else
    select coalesce(sum((e ->> 'monto')::numeric), 0) into v_afuera
      from oficina_rol_lineas l, jsonb_array_elements(l.origen) e where l.id = any(v_lineas) and e ? 'otro';
  end if;
  if abs(v_costo + v_afuera - v_total) > 0.005 then raise exception 'El costo repartido no suma lo que se paga.'; end if;

  perform set_config('foreman.oficina', 'si', true);
  insert into oficina_pagos (clase, rol_id, gasto_id, concepto, fecha, monto, forma_pago, documento, archivo_url, archivo_nombre, creado_por, creado_nombre)
  values (p ->> 'clase', v_rol, v_gasto, p ->> 'concepto', (p ->> 'fecha')::date, v_total, p ->> 'forma_pago', p ->> 'documento',
          p ->> 'archivo_url', p ->> 'archivo_nombre', (p ->> 'quien_id')::bigint, p ->> 'quien_nombre')
  returning id into v_pago;

  insert into proyecto_fondos (lead_id, fecha, clase, concepto, monto, forma_pago, documento, creado_por, creado_nombre, oficina_pago_id, oficina_mes)
  select x.lead_id, (p ->> 'fecha')::date, 'personal_oficina', p ->> 'concepto', x.monto, p ->> 'forma_pago', p ->> 'documento',
         (p ->> 'quien_id')::bigint, p ->> 'quien_nombre', v_pago, v_mes
    from jsonb_to_recordset(p -> 'fondos') x(lead_id bigint, monto numeric);

  insert into prestamos (fecha, monto, presta_lead_id, recibe_lead_id, presta_central, recibe_central, cuenta_salida_id,
                         concepto, forma_pago, documento, creado_por, creado_nombre, oficina_pago_id, oficina_mes)
  select (p ->> 'fecha')::date, x.monto, x.presta_lead_id, x.recibe_lead_id, x.presta_lead_id is null, x.recibe_lead_id is null,
         x.cuenta_salida_id, p ->> 'concepto', p ->> 'forma_pago', p ->> 'documento',
         (p ->> 'quien_id')::bigint, p ->> 'quien_nombre', v_pago, v_mes
    from jsonb_to_recordset(p -> 'prestamos') x(monto numeric, presta_lead_id bigint, recibe_lead_id bigint, cuenta_salida_id bigint);

  insert into oficina_movimientos (fecha, clase, concepto, monto, cuenta_id, forma_pago, documento, creado_por, creado_nombre, oficina_pago_id)
  select (p ->> 'fecha')::date, case when p ->> 'clase' = 'gasto' then 'gasto_oficina' else 'sueldos_oficina' end, p ->> 'concepto',
         x.monto, x.cuenta_id, p ->> 'forma_pago', p ->> 'documento', (p ->> 'quien_id')::bigint, p ->> 'quien_nombre', v_pago
    from jsonb_to_recordset(p -> 'movimientos') x(monto numeric, cuenta_id bigint);

  if v_gasto is not null then update oficina_gastos set estado = 'pagado', pago_id = v_pago where id = v_gasto;
  else update oficina_rol_lineas set pago_id = v_pago where id = any(v_lineas); end if;
  perform set_config('foreman.oficina', '', true);
  return v_pago;
end $$;

-- ── CADA SUELDO ─────────────────────────────────────────────────────────────
-- Igual que en la 229, salvo la nota.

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
  -- La nota se escribe siempre, también con el rol aprobado o el sueldo pagado:
  -- no cambia ni el monto ni de dónde sale.
  if tg_op = 'UPDATE' and (to_jsonb(new) - 'nota' - 'updated_at') = (to_jsonb(old) - 'nota' - 'updated_at') then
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

comment on column public.oficina_rol_lineas.nota is
  'La nota de ese sueldo en el mes: la ven quien arma el rol y el Director; se escribe también aprobado o pagado (migración 230).';
comment on column public.oficina_rol_lineas.origen is
  'De dónde se paga: [{ lead_id | cuenta_id | otro, monto }]. «otro» es plata fuera de FOREMAN, escrita a mano: no se anota en ninguna caja (migración 230).';
