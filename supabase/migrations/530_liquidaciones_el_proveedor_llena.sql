-- LIQUIDACIONES: EL PROVEEDOR LLENA SU PLANILLA POR SU ENLACE (CDE)
--
-- Hernán, 29/12/2026, en el chat de ADMIN: «Aceso de porveedores a la planilla
-- para su llenado, no pueden topar botones unicamente los delllenado de
-- planilla.» Y en el de CDE: «Creo que aca debes porgramar el link de
-- invitacion a proveedores externos para que ingresen a liquidaciones verdad?»
-- Al dibujo («Planilla de liquidación N° 2 · para llenar») contestó «Si
-- programalo....».
--
-- Desde la 527 un Externo ya VE, por su enlace, el contrato que le mostraron y
-- sus planillas enviadas. Con esto, si además se le deja, las LLENA:
--
--   · QUÉ ESCRIBE: el período, la cantidad de cada renglón del contrato en este
--     período, los trabajos adicionales (qué, cuánto y su precio, que queda por
--     aprobar), las actividades y sus archivos. Nada más.
--   · QUÉ NO TOCA: los precios y las cantidades del contrato, los descuentos y
--     los anticipos. No aprueba, no observa, no paga y no borra la planilla.
--   · «ENVIAR A REVISIÓN» NO ES `liq_enviar`. Esa función pide cosas que el
--     proveedor no puede poner (el rubro del presupuesto de cada adicional), y
--     las líneas solo se tocan en borrador. Acá el proveedor ENTREGA la
--     planilla: sigue en borrador, él ya no la cambia, y al equipo le queda una
--     tarea para revisarla. El equipo completa lo suyo (los descuentos, el
--     rubro y el precio de cada adicional) y la envía a aprobación con el botón
--     de siempre, o se la DEVUELVE al proveedor con una nota.
--   · QUIÉN LE DEJA LLENAR: el Director o quien da el visto de la oficina
--     («liquidaciones.aprobar»), contrato por contrato y enlace por enlace. Un
--     enlace que ya veía un contrato NO empieza a llenar solo: nace apagado.
--   · EL EXTERNO NO TIENE SESIÓN. Lo que escribe pasa por el servidor
--     (api/_llenarLaPlanilla.js), que ya comprobó la llave del enlace. Las
--     funciones de acá vuelven a comprobar todo lo demás en la base: que el
--     enlace siga activo, que ese contrato se le haya mostrado, que se le deje
--     llenar y que la planilla siga siendo suya para cambiar. Solo las puede
--     llamar el servidor (`service_role`); nadie con sesión, y nadie sin ella.
--   · EL HISTORIAL LLEVA SU NOMBRE: «Nombre · Empresa (por su enlace)».
--   · SUS ARCHIVOS van a una carpeta propia de su enlace, adentro de la de la
--     planilla. Por esa carpeta se sabe cuáles subió él: son los únicos que su
--     página le muestra y los únicos que puede quitar.
--
-- Las tablas y las funciones de Liquidaciones (237 y 242, de ADMIN) no cambian.
-- No cambia ningún dato existente. Se puede correr más de una vez. Necesita la
-- 237 (las tablas `liq_*`), la 503 (`documento_accesos`) y la 527.

-- ── 1. Quién puede llenar ────────────────────────────────────────────────────

alter table public.liq_contrato_accesos add column if not exists llena boolean not null default false;
alter table public.liq_contrato_accesos add column if not exists llena_nombre text;
alter table public.liq_contrato_accesos add column if not exists llena_at timestamptz;

-- p_llena: true le deja llenar las planillas de ese contrato; false, solo verlas.
create or replace function public.liq_enlace_llena(p_contrato bigint, p_acceso bigint, p_llena boolean)
returns public.liq_contrato_accesos
language plpgsql security definer set search_path = public
as $$
declare
  fila  public.liq_contrato_accesos;
  a     public.documento_accesos;
  f     record;
  v_si  boolean := coalesce(p_llena, false);
begin
  if not public.liquidaciones_puede('liquidaciones.aprobar') then
    raise exception 'Solo el Director o quien da el visto de la oficina puede dejar que un Externo llene las planillas.' using errcode = '42501';
  end if;
  select * into fila from public.liq_contrato_accesos x where x.contrato_id = p_contrato and x.acceso_id = p_acceso for update;
  if not found then raise exception 'Primero hay que mostrarle el contrato a ese Externo.'; end if;
  if fila.llena = v_si then return fila; end if;
  select * into a from public.documento_accesos x where x.id = p_acceso;
  select * into f from public.liq_firma();
  update public.liq_contrato_accesos x
     set llena = v_si,
         llena_nombre = case when v_si then f.nombre end,
         llena_at = case when v_si then now() end
   where x.id = fila.id
  returning * into fila;
  perform public.liq_anota(p_contrato, null, 'enlace', case when v_si
    then format('dejó que %s llene las planillas por su enlace', a.nombre)
    else format('ya no deja que %s llene las planillas por su enlace', a.nombre) end);
  return fila;
end;
$$;

-- ── 2. En qué está la planilla que llena el proveedor ────────────────────────

-- Una fila por planilla que un proveedor tocó por su enlace.
--   llenando:  la puede cambiar.
--   entregada: tocó «Enviar a revisión». Ya no la cambia; la revisa el equipo.
--   devuelta:  el equipo se la devolvió con una nota. La puede cambiar de nuevo.
-- La planilla sigue en borrador en los tres: cuando el equipo la envía a
-- aprobación, lo que manda es su estado de siempre (`liq_planillas.estado`).
create table if not exists public.liq_planilla_entregas (
  planilla_id      bigint primary key references public.liq_planillas(id) on delete cascade,
  organizacion_id  bigint not null default public.organizacion_actual() references public.organizaciones(id),
  acceso_id        bigint references public.documento_accesos(id) on delete set null,
  externo_nombre   text,
  estado           text not null default 'llenando',
  empezada_por_el  boolean not null default false,
  entregada_at     timestamptz,
  devuelta_at      timestamptz,
  devuelta_texto   text,
  devuelta_nombre  text,
  -- Las tareas «Revisar la planilla…» que dejó la entrega. Se cierran al devolverla
  -- o cuando la planilla da su paso siguiente.
  tareas           bigint[] not null default '{}',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint liq_planilla_entregas_estado check (estado in ('llenando', 'entregada', 'devuelta'))
);

-- ── 3. Lo de adentro: no lo llama ninguna pantalla ───────────────────────────

-- Cómo firma un Externo en el historial: «Nombre · Empresa (por su enlace)».
create or replace function public.liq_externo_firma(p_acceso bigint) returns text
  language sql stable security definer set search_path = public as $$
  select concat_ws(' · ', nullif(btrim(a.nombre), ''), nullif(btrim(coalesce(a.empresa, '')), '')) || ' (por su enlace)'
    from public.documento_accesos a where a.id = p_acceso;
$$;

-- La carpeta de los archivos que un enlace sube a una planilla.
create or replace function public.liq_externo_carpeta(p_contrato bigint, p_planilla bigint, p_acceso bigint) returns text
  language sql immutable as $$
  select format('liquidaciones/%s/planilla-%s/externo-%s/', p_contrato, p_planilla, p_acceso);
$$;

-- El contrato, si este enlace lo puede ver (p_para_llenar false) o llenar (true).
-- Si no, corta con el motivo dicho para el Externo.
create or replace function public.liq_externo_contrato(p_acceso bigint, p_contrato bigint, p_para_llenar boolean default true)
returns public.liq_contratos
language plpgsql stable security definer set search_path = public
as $$
declare
  a        public.documento_accesos;
  k        public.liq_contratos;
  v_llena  boolean;
begin
  select * into a from public.documento_accesos x where x.id = p_acceso;
  if not found or a.cortado_at is not null
     or (a.vence_el is not null and a.vence_el < (now() at time zone 'America/Guayaquil')::date) then
    raise exception 'Este enlace ya no está activo. Pedile uno nuevo a quien te lo mandó.';
  end if;
  select * into k from public.liq_contratos c where c.id = p_contrato;
  select x.llena into v_llena from public.liq_contrato_accesos x where x.contrato_id = p_contrato and x.acceso_id = a.id;
  if k.id is null or v_llena is null or k.estado = 'anulado'
     or not exists (select 1 from public.leads l where l.id = a.lead_id and l.obra_id = k.obra_id) then
    raise exception 'Ese contrato no está entre los tuyos.';
  end if;
  if coalesce(p_para_llenar, true) then
    if not v_llena then raise exception 'Este enlace es solo para ver: no puede llenar la planilla.'; end if;
    if k.estado <> 'vigente' then raise exception 'El contrato ya no está vigente: sus planillas no se llenan.'; end if;
  end if;
  return k;
end;
$$;

-- La planilla, tomada con candado, si este enlace la puede cambiar AHORA. Deja
-- anotado qué enlace la está llenando.
create or replace function public.liq_externo_tomar(p_acceso bigint, p_planilla bigint) returns public.liq_planillas
language plpgsql security definer set search_path = public
as $$
declare
  p  public.liq_planillas;
  a  public.documento_accesos;
  e  public.liq_planilla_entregas;
begin
  select * into p from public.liq_planillas x where x.id = p_planilla for update;
  if not found then raise exception 'Esa planilla no está entre las tuyas.'; end if;
  perform public.liq_externo_contrato(p_acceso, p.contrato_id, true);
  if p.estado <> 'borrador' then raise exception 'Esa planilla ya pasó a aprobación: ya no se cambia.'; end if;
  select * into e from public.liq_planilla_entregas x where x.planilla_id = p.id for update;
  if found and e.estado = 'entregada' then
    raise exception 'Ya la enviaste a revisión: ya no se cambia. Si hay algo que corregir, te la devuelven con una nota.';
  end if;
  select * into a from public.documento_accesos x where x.id = p_acceso;
  insert into public.liq_planilla_entregas (planilla_id, organizacion_id, acceso_id, externo_nombre)
  values (p.id, a.organizacion_id, a.id, public.liq_externo_firma(a.id))
  on conflict (planilla_id) do update
     set acceso_id = excluded.acceso_id, externo_nombre = excluded.externo_nombre, updated_at = now();
  return p;
end;
$$;

-- Lo que el historial anotó solo en este mismo paso (un archivo, un adicional)
-- queda sin autor, porque el Externo no tiene sesión: se firma con su nombre.
create or replace function public.liq_externo_firmar(p_planilla bigint, p_acceso bigint) returns void
  language sql security definer set search_path = public as $$
  update public.liq_historial h set autor_nombre = public.liq_externo_firma(p_acceso)
   where h.planilla_id = p_planilla and h.autor_id is null and h.autor_nombre is null and h.created_at >= now();
$$;

-- Lo que le falta a la planilla para que el PROVEEDOR la envíe a revisión. Es lo
-- mismo que pide `liq_que_falta` (237), sin lo que pone el equipo: el rubro del
-- presupuesto de cada renglón y los descuentos.
create or replace function public.liq_externo_que_falta(p_planilla bigint) returns text[]
language plpgsql stable security definer set search_path = public
as $$
declare
  pide  text[] := '{}';
  p     public.liq_planillas;
  r     record;
begin
  select * into p from public.liq_planillas x where x.id = p_planilla;
  if not found then return array['No se encontró la planilla.']; end if;
  if p.desde is null or p.hasta is null then
    pide := pide || 'Falta el período: desde qué día y hasta qué día.'::text;
  end if;
  if not exists (select 1 from public.liq_planilla_lineas l
                  where l.planilla_id = p.id and l.tipo in ('rubro', 'adicional') and l.cantidad > 0) then
    pide := pide || 'La planilla está vacía: falta la cantidad de algún renglón.'::text;
  end if;
  for r in
    select cr.descripcion, cr.cantidad as contratado, l.id as linea,
           (select coalesce(sum(l2.cantidad), 0)
              from public.liq_planilla_lineas l2 join public.liq_planillas p2 on p2.id = l2.planilla_id
             where l2.contrato_rubro_id = cr.id and p2.contrato_id = p.contrato_id
               and p2.estado <> 'anulada' and p2.numero <= p.numero) as acumulado
      from public.liq_planilla_lineas l join public.liq_contrato_rubros cr on cr.id = l.contrato_rubro_id
     where l.planilla_id = p.id and l.tipo = 'rubro' and l.cantidad > 0
     order by cr.orden, cr.id
  loop
    if r.acumulado > r.contratado and not exists (select 1 from public.liq_archivos a where a.linea_id = r.linea) then
      pide := pide || format('Falta el respaldo de «%s», que pasa lo contratado.', r.descripcion);
    end if;
  end loop;
  for r in select l.* from public.liq_planilla_lineas l where l.planilla_id = p.id and l.tipo = 'adicional' order by l.orden, l.id loop
    if btrim(coalesce(r.descripcion, '')) = '' then
      pide := pide || 'A un trabajo adicional le falta la descripción.'::text;
      continue;
    end if;
    if r.cantidad <= 0 or r.precio_unitario <= 0 then
      pide := pide || format('A «%s» le falta la cantidad o el precio.', r.descripcion);
    end if;
    if not exists (select 1 from public.liq_archivos a where a.linea_id = r.id) then
      pide := pide || format('Falta el respaldo de «%s», que es un trabajo adicional.', r.descripcion);
    end if;
  end loop;
  return pide;
end;
$$;

-- ── 4. Lo que lee la página del Externo ──────────────────────────────────────

-- Una planilla de un contrato que este enlace ve, con todo lo que la base sabe
-- de ella: qué sale de acá lo decide el servidor, que deja pasar solo una lista
-- de campos (api/_llenarLaPlanilla.js y api/_liquidacionDelExterno.js).
--   d:       lo que devuelve `liq_planilla`, como está.
--   llena:   si este enlace puede llenar las planillas de ese contrato.
--   entrega: en qué está, si un proveedor la tocó.
--   pide:    lo que le falta para enviarla a revisión.
--   mios:    los archivos que subió este enlace, y a qué renglón respaldan.
--   carpeta: dónde sube este enlace los archivos de esta planilla.
-- La carpeta y la ruta de cada archivo son para el servidor, que arma con ellas
-- el permiso de subida y el enlace de descarga: a la página no le llegan.
create or replace function public.liq_externo_ver(p_acceso bigint, p_planilla bigint) returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  p          public.liq_planillas;
  k          public.liq_contratos;
  e          public.liq_planilla_entregas;
  v_llena    boolean;
  v_carpeta  text;
begin
  select * into p from public.liq_planillas x where x.id = p_planilla;
  if not found then raise exception 'Esa planilla no está entre las tuyas.'; end if;
  k := public.liq_externo_contrato(p_acceso, p.contrato_id, false);
  select x.llena into v_llena from public.liq_contrato_accesos x where x.contrato_id = k.id and x.acceso_id = p_acceso;
  select * into e from public.liq_planilla_entregas x where x.planilla_id = p.id;
  v_carpeta := public.liq_externo_carpeta(k.id, p.id, p_acceso);
  return jsonb_build_object(
    'd', public.liq_planilla(p.id),
    'llena', coalesce(v_llena, false) and k.estado = 'vigente',
    'entrega', case when e.planilla_id is null then null else jsonb_build_object(
        'estado', e.estado, 'entregada_at', e.entregada_at, 'devuelta_at', e.devuelta_at,
        'devuelta_texto', e.devuelta_texto, 'devuelta_nombre', e.devuelta_nombre) end,
    'pide', to_jsonb(public.liq_externo_que_falta(p.id)),
    'carpeta', v_carpeta,
    'mios', (select coalesce(jsonb_agg(jsonb_build_object(
                 'id', a.id, 'nombre', a.nombre, 'linea_id', a.linea_id, 'rubro_id', l.contrato_rubro_id, 'ruta', a.storage_path) order by a.id), '[]'::jsonb)
               from public.liq_archivos a left join public.liq_planilla_lineas l on l.id = a.linea_id
              where a.planilla_id = p.id and left(a.storage_path, length(v_carpeta)) = v_carpeta)
  );
end;
$$;

-- ── 5. Lo que escribe el proveedor ───────────────────────────────────────────
-- Cada una devuelve la planilla como queda (`liq_externo_ver`): las cuentas las
-- hace la base, y la página muestra lo que la base calculó.

-- Empezar la planilla que sigue. Las mismas reglas de «Nueva planilla de
-- liquidación» (`liq_planilla_nueva`, 237): contrato vigente y con renglones,
-- ninguna otra en borrador, y ninguna final.
create or replace function public.liq_externo_empezar(p_acceso bigint, p_contrato bigint) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  a        public.documento_accesos;
  k        public.liq_contratos;
  p        public.liq_planillas;
  n        int;
  v_firma  text;
begin
  perform public.liq_externo_contrato(p_acceso, p_contrato, true);
  select * into k from public.liq_contratos c where c.id = p_contrato for update;
  if k.estado <> 'vigente' then raise exception 'El contrato ya no está vigente: sus planillas no se llenan.'; end if;
  if exists (select 1 from public.liq_planillas x where x.contrato_id = k.id and x.estado = 'borrador') then
    raise exception 'Este contrato ya tiene una planilla abierta: llená esa.';
  end if;
  if exists (select 1 from public.liq_planillas x where x.contrato_id = k.id and x.es_final and x.estado <> 'anulada') then
    raise exception 'Este contrato ya tiene su planilla final.';
  end if;
  if not exists (select 1 from public.liq_contrato_rubros r where r.contrato_id = k.id and not r.es_titulo) then
    raise exception 'El contrato todavía no tiene sus renglones cargados. Avisale a quien te mandó el enlace.';
  end if;
  select * into a from public.documento_accesos x where x.id = p_acceso;
  v_firma := public.liq_externo_firma(a.id);
  select coalesce(max(x.numero), 0) + 1 into n from public.liq_planillas x where x.contrato_id = k.id;
  perform set_config('liq.funcion', 'si', true);
  insert into public.liq_planillas (contrato_id, numero, creado_nombre) values (k.id, n, v_firma) returning * into p;
  perform set_config('liq.funcion', '', true);
  insert into public.liq_historial (contrato_id, planilla_id, que, detalle, autor_nombre)
  values (k.id, p.id, 'creada', format('empezó la planilla de liquidación N° %s', n), v_firma);
  insert into public.liq_planilla_entregas (planilla_id, organizacion_id, acceso_id, externo_nombre, empezada_por_el)
  values (p.id, a.organizacion_id, a.id, v_firma, true);
  return public.liq_externo_ver(p_acceso, p.id);
end;
$$;

-- El período de la planilla. Una fecha vacía se guarda vacía.
create or replace function public.liq_externo_periodo(p_acceso bigint, p_planilla bigint, p_desde date, p_hasta date) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare p public.liq_planillas;
begin
  p := public.liq_externo_tomar(p_acceso, p_planilla);
  if p_desde is not null and p_hasta is not null and p_desde > p_hasta then
    raise exception 'El período termina antes de empezar: revisá las dos fechas.';
  end if;
  update public.liq_planillas x set desde = p_desde, hasta = p_hasta where x.id = p.id;
  return public.liq_externo_ver(p_acceso, p.id);
end;
$$;

-- Las actividades ejecutadas.
create or replace function public.liq_externo_actividades(p_acceso bigint, p_planilla bigint, p_texto text) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare p public.liq_planillas;
begin
  p := public.liq_externo_tomar(p_acceso, p_planilla);
  update public.liq_planillas x set actividades = nullif(left(btrim(coalesce(p_texto, '')), 4000), '') where x.id = p.id;
  return public.liq_externo_ver(p_acceso, p.id);
end;
$$;

-- La cantidad de este período de un renglón del contrato.
create or replace function public.liq_externo_cantidad(p_acceso bigint, p_planilla bigint, p_rubro bigint, p_cantidad numeric) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  p  public.liq_planillas;
  v  numeric := round(coalesce(p_cantidad, 0), 4);
begin
  p := public.liq_externo_tomar(p_acceso, p_planilla);
  if not exists (select 1 from public.liq_contrato_rubros r where r.id = p_rubro and r.contrato_id = p.contrato_id and not r.es_titulo) then
    raise exception 'Ese renglón no es de este contrato.';
  end if;
  if v < 0 then raise exception 'La cantidad no puede ser negativa.'; end if;
  if v > 9999999 then raise exception 'Esa cantidad es demasiado grande: revisala.'; end if;
  insert into public.liq_planilla_lineas (planilla_id, tipo, contrato_rubro_id, cantidad)
  values (p.id, 'rubro', p_rubro, v)
  on conflict (planilla_id, contrato_rubro_id) do update set cantidad = excluded.cantidad;
  return public.liq_externo_ver(p_acceso, p.id);
end;
$$;

-- Un trabajo adicional: nuevo (p_linea vacío) o corregido. El precio es el que
-- propone el proveedor: queda por aprobar hasta que la obra lo acepte, y si lo
-- cambia después de aprobado, hay que aprobarlo de nuevo (regla de la 237).
create or replace function public.liq_externo_adicional(p_acceso bigint, p_planilla bigint, p_linea bigint,
  p_descripcion text, p_unidad text, p_cantidad numeric, p_precio numeric) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  p         public.liq_planillas;
  v_que     text := left(btrim(coalesce(p_descripcion, '')), 300);
  v_unidad  text := nullif(left(btrim(coalesce(p_unidad, '')), 20), '');
  v_cuanto  numeric := round(coalesce(p_cantidad, 0), 4);
  v_precio  numeric := round(coalesce(p_precio, 0), 4);
begin
  p := public.liq_externo_tomar(p_acceso, p_planilla);
  if v_cuanto < 0 or v_precio < 0 then raise exception 'La cantidad y el precio no pueden ser negativos.'; end if;
  if v_cuanto > 9999999 or v_precio > 9999999 then raise exception 'Ese número es demasiado grande: revisalo.'; end if;
  if p_linea is null then
    if (select count(*) from public.liq_planilla_lineas l where l.planilla_id = p.id and l.tipo = 'adicional') >= 40 then
      raise exception 'Son demasiados trabajos adicionales para una sola planilla.';
    end if;
    insert into public.liq_planilla_lineas (planilla_id, tipo, orden, descripcion, unidad, cantidad, precio_unitario)
    values (p.id, 'adicional',
            coalesce((select max(l.orden) from public.liq_planilla_lineas l where l.planilla_id = p.id and l.tipo = 'adicional'), 0) + 1,
            v_que, v_unidad, v_cuanto, v_precio);
    perform public.liq_externo_firmar(p.id, p_acceso);
  else
    update public.liq_planilla_lineas l
       set descripcion = v_que, unidad = v_unidad, cantidad = v_cuanto, precio_unitario = v_precio
     where l.id = p_linea and l.planilla_id = p.id and l.tipo = 'adicional';
    if not found then raise exception 'Ese trabajo adicional no es de esta planilla.'; end if;
  end if;
  return public.liq_externo_ver(p_acceso, p.id);
end;
$$;

-- Quitar un trabajo adicional. Sus respaldos se van con él; de vuelta van las
-- rutas de los que había subido este enlace, para que el servidor borre los archivos.
create or replace function public.liq_externo_adicional_quitar(p_acceso bigint, p_planilla bigint, p_linea bigint) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  p          public.liq_planillas;
  v_carpeta  text;
  v_rutas    jsonb;
begin
  p := public.liq_externo_tomar(p_acceso, p_planilla);
  if not exists (select 1 from public.liq_planilla_lineas l where l.id = p_linea and l.planilla_id = p.id and l.tipo = 'adicional') then
    raise exception 'Ese trabajo adicional no es de esta planilla.';
  end if;
  v_carpeta := public.liq_externo_carpeta(p.contrato_id, p.id, p_acceso);
  select coalesce(jsonb_agg(a.storage_path), '[]'::jsonb) into v_rutas from public.liq_archivos a
   where a.linea_id = p_linea and left(a.storage_path, length(v_carpeta)) = v_carpeta;
  delete from public.liq_planilla_lineas l where l.id = p_linea;
  return public.liq_externo_ver(p_acceso, p.id) || jsonb_build_object('quitados', v_rutas);
end;
$$;

-- Un archivo que el proveedor ya subió a su carpeta: un anexo de la planilla
-- (sin renglón) o el respaldo de un renglón. Con p_rubro, el renglón es el de
-- ese rubro del contrato; si todavía no existe, se crea en cero (como hace la
-- pantalla del equipo).
create or replace function public.liq_externo_archivo(p_acceso bigint, p_planilla bigint, p_ruta text, p_nombre text,
  p_linea bigint default null, p_rubro bigint default null) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  p          public.liq_planillas;
  v_carpeta  text;
  v_linea    bigint;
  v_nombre   text := left(btrim(coalesce(p_nombre, '')), 200);
begin
  p := public.liq_externo_tomar(p_acceso, p_planilla);
  v_carpeta := public.liq_externo_carpeta(p.contrato_id, p.id, p_acceso);
  if p_ruta is null or left(p_ruta, length(v_carpeta)) <> v_carpeta or position('..' in p_ruta) > 0
     or substr(p_ruta, length(v_carpeta) + 1) !~ '^[0-9]{10,}-[A-Za-z0-9_.-]{1,80}$' then
    raise exception 'Ese archivo no es de este enlace.';
  end if;
  -- Se tocó dos veces: ya estaba anotado.
  if exists (select 1 from public.liq_archivos a where a.storage_path = p_ruta) then
    return public.liq_externo_ver(p_acceso, p.id);
  end if;
  if v_nombre = '' then raise exception 'Falta el nombre del archivo.'; end if;
  if (select count(*) from public.liq_archivos a where a.planilla_id = p.id and left(a.storage_path, length(v_carpeta)) = v_carpeta) >= 40 then
    raise exception 'Ya subiste muchos archivos en esta planilla. Quitá alguno antes de subir otro.';
  end if;
  if p_linea is not null then
    select l.id into v_linea from public.liq_planilla_lineas l
     where l.id = p_linea and l.planilla_id = p.id and l.tipo in ('rubro', 'adicional');
    if v_linea is null then raise exception 'Ese renglón no es de esta planilla.'; end if;
  elsif p_rubro is not null then
    if not exists (select 1 from public.liq_contrato_rubros r where r.id = p_rubro and r.contrato_id = p.contrato_id and not r.es_titulo) then
      raise exception 'Ese renglón no es de este contrato.';
    end if;
    insert into public.liq_planilla_lineas (planilla_id, tipo, contrato_rubro_id, cantidad)
    values (p.id, 'rubro', p_rubro, 0)
    on conflict (planilla_id, contrato_rubro_id) do update set cantidad = public.liq_planilla_lineas.cantidad
    returning id into v_linea;
  end if;
  insert into public.liq_archivos (contrato_id, planilla_id, linea_id, storage_path, nombre, subido_nombre)
  values (p.contrato_id, p.id, v_linea, p_ruta, v_nombre, public.liq_externo_firma(p_acceso));
  perform public.liq_externo_firmar(p.id, p_acceso);
  return public.liq_externo_ver(p_acceso, p.id);
end;
$$;

-- Quitar un archivo de los que subió este enlace. Los del equipo y los papeles
-- del control no son suyos: no los ve y no los quita.
create or replace function public.liq_externo_archivo_quitar(p_acceso bigint, p_planilla bigint, p_archivo bigint) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  p          public.liq_planillas;
  v_carpeta  text;
  v_ruta     text;
begin
  p := public.liq_externo_tomar(p_acceso, p_planilla);
  v_carpeta := public.liq_externo_carpeta(p.contrato_id, p.id, p_acceso);
  delete from public.liq_archivos a
   where a.id = p_archivo and a.planilla_id = p.id and left(a.storage_path, length(v_carpeta)) = v_carpeta
  returning a.storage_path into v_ruta;
  if v_ruta is null then raise exception 'Ese archivo no es de los que subiste.'; end if;
  return public.liq_externo_ver(p_acceso, p.id) || jsonb_build_object('quitados', jsonb_build_array(v_ruta));
end;
$$;

-- «Enviar a revisión»: el proveedor entrega la planilla. Sigue en borrador, él
-- ya no la cambia, y al residente del proyecto (si no hay, al Director) le queda
-- una tarea para revisarla. Esas tareas se anotan también en la planilla, que
-- es donde su paso siguiente las cierra sola (`liq_avisar`, 237).
create or replace function public.liq_externo_entregar(p_acceso bigint, p_planilla bigint) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  p        public.liq_planillas;
  k        public.liq_contratos;
  a        public.documento_accesos;
  pide     text[];
  v_para   bigint[];
  v_ids    bigint[] := '{}';
  v_id     bigint;
  v_nota   text;
  u        bigint;
begin
  p := public.liq_externo_tomar(p_acceso, p_planilla);
  pide := public.liq_externo_que_falta(p.id);
  if coalesce(array_length(pide, 1), 0) > 0 then raise exception '%', array_to_string(pide, ' '); end if;
  select * into k from public.liq_contratos c where c.id = p.contrato_id;
  select * into a from public.documento_accesos x where x.id = p_acceso;

  select array_agg(distinct x.id) into v_para from public.lead_accesos la join public.usuarios x on x.id = la.usuario_id
   where la.lead_id = a.lead_id and x.rol = 'residente' and coalesce(x.activo, true);
  if v_para is null then
    select array_agg(x.id) into v_para from public.usuarios x where x.rol = 'owner' and coalesce(x.activo, true);
  end if;
  v_nota := format('Liquidaciones · %s%s · %s', k.codigo, coalesce(' ' || nullif(btrim(k.objeto), ''), ''), k.proveedor_nombre)
    || E'\n' || format('La llenó %s. Revisá las cantidades y enviala a aprobación, o devolvésela con una nota.', public.liq_externo_firma(a.id));
  foreach u in array coalesce(v_para, '{}'::bigint[]) loop
    continue when u is null;
    insert into public.tasks (title, lead_id, assignee_id, created_by, type, priority, status, notes)
    values (format('Revisar la planilla de liquidación N° %s que llenó %s', p.numero, k.proveedor_nombre),
            a.lead_id, u, u, 'Gestión', 'media', 'en-progreso', v_nota)
    returning id into v_id;
    v_ids := v_ids || v_id;
  end loop;

  update public.liq_planilla_entregas x
     set estado = 'entregada', entregada_at = now(), tareas = v_ids, updated_at = now()
   where x.planilla_id = p.id;
  perform set_config('liq.funcion', 'si', true);
  update public.liq_planillas x set tareas = x.tareas || v_ids where x.id = p.id;
  perform set_config('liq.funcion', '', true);
  insert into public.liq_historial (contrato_id, planilla_id, que, detalle, autor_nombre)
  values (p.contrato_id, p.id, 'entregada', 'la llenó y la envió a revisión', public.liq_externo_firma(a.id));
  return public.liq_externo_ver(p_acceso, p.id) || jsonb_build_object('tareas', to_jsonb(v_ids));
end;
$$;

-- ── 6. Lo que hace el equipo ─────────────────────────────────────────────────

-- Devolverle la planilla al proveedor, con lo que tiene que corregir. La puede
-- devolver quien ve Liquidaciones (el residente incluido): es quien la revisa.
create or replace function public.liq_externo_devolver(p_planilla bigint, p_texto text) returns public.liq_planilla_entregas
language plpgsql security definer set search_path = public
as $$
declare
  p  public.liq_planillas;
  e  public.liq_planilla_entregas;
  f  record;
begin
  if not public.liquidaciones_puede() then
    raise exception 'Las liquidaciones las ve solo quien tiene el permiso.' using errcode = '42501';
  end if;
  if btrim(coalesce(p_texto, '')) = '' then raise exception 'Para devolverla hay que escribir qué tiene que corregir.'; end if;
  select * into p from public.liq_planillas x where x.id = p_planilla for update;
  if not found then raise exception 'No se encontró la planilla.'; end if;
  if p.estado <> 'borrador' then raise exception 'La planilla ya se envió a aprobación: para cambiarla hay que observarla.'; end if;
  select * into e from public.liq_planilla_entregas x where x.planilla_id = p.id for update;
  if not found or e.estado <> 'entregada' then
    raise exception 'El proveedor todavía no la envió a revisión: la puede seguir llenando.';
  end if;
  select * into f from public.liq_firma();
  update public.tasks t set status = 'listo' where t.id = any(e.tareas) and t.status <> 'listo';
  update public.liq_planilla_entregas x
     set estado = 'devuelta', devuelta_at = now(), devuelta_texto = left(btrim(p_texto), 2000), devuelta_nombre = f.nombre,
         tareas = '{}', updated_at = now()
   where x.planilla_id = p.id
  returning * into e;
  perform public.liq_anota(p.contrato_id, p.id, 'devuelta', format('se la devolvió al proveedor: «%s»', left(btrim(p_texto), 2000)));
  return e;
end;
$$;

-- ── 7. Las reglas ────────────────────────────────────────────────────────────

-- La lee quien ve Liquidaciones. Nadie la escribe a mano: solo las funciones.
alter table public.liq_planilla_entregas enable row level security;
drop policy if exists "liquidaciones lee" on public.liq_planilla_entregas;
create policy "liquidaciones lee" on public.liq_planilla_entregas for select to authenticated
  using ((select public.liquidaciones_puede()));

revoke all on public.liq_planilla_entregas from public, anon, authenticated;
grant select on public.liq_planilla_entregas to authenticated;
grant select, insert, update, delete on public.liq_planilla_entregas to service_role;

-- Las del Externo y las de adentro: solo el servidor.
do $$
declare fn text;
begin
  foreach fn in array array[
    'liq_externo_firma(bigint)', 'liq_externo_carpeta(bigint,bigint,bigint)', 'liq_externo_contrato(bigint,bigint,boolean)',
    'liq_externo_tomar(bigint,bigint)', 'liq_externo_firmar(bigint,bigint)', 'liq_externo_que_falta(bigint)',
    'liq_externo_ver(bigint,bigint)', 'liq_externo_empezar(bigint,bigint)', 'liq_externo_periodo(bigint,bigint,date,date)',
    'liq_externo_actividades(bigint,bigint,text)', 'liq_externo_cantidad(bigint,bigint,bigint,numeric)',
    'liq_externo_adicional(bigint,bigint,bigint,text,text,numeric,numeric)', 'liq_externo_adicional_quitar(bigint,bigint,bigint)',
    'liq_externo_archivo(bigint,bigint,text,text,bigint,bigint)', 'liq_externo_archivo_quitar(bigint,bigint,bigint)',
    'liq_externo_entregar(bigint,bigint)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', fn);
    execute format('grant execute on function public.%s to service_role', fn);
  end loop;
end $$;

-- Las del equipo: con sesión. Cada una comprueba adentro quién puede.
revoke all on function public.liq_enlace_llena(bigint, bigint, boolean) from public, anon;
revoke all on function public.liq_externo_devolver(bigint, text) from public, anon;
grant execute on function public.liq_enlace_llena(bigint, bigint, boolean) to authenticated, service_role;
grant execute on function public.liq_externo_devolver(bigint, text) to authenticated, service_role;

comment on column public.liq_contrato_accesos.llena is
  'CDE: este enlace, además de ver el contrato, puede llenar sus planillas. Se cambia solo con liq_enlace_llena.';
comment on table public.liq_planilla_entregas is
  'CDE: en qué está una planilla que un proveedor llena por su enlace: llenando, entregada (la envió a revisión y ya no la cambia) o devuelta (el equipo se la devolvió con una nota). La planilla sigue en borrador. Se escribe solo con las funciones liq_externo_*.';
comment on function public.liq_enlace_llena(bigint, bigint, boolean) is
  'CDE: deja que un Externo llene, por su enlace, las planillas de un contrato que ya ve, o deja de dejarlo. Solo el Director o quien da el visto de la oficina.';
comment on function public.liq_externo_devolver(bigint, text) is
  'CDE: le devuelve al proveedor la planilla que envió a revisión, con lo que tiene que corregir. Quien ve Liquidaciones.';
