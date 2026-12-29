-- MATERIALES, PARTE 2, SEGUNDA ENTREGA: CUANDO LLEGA UNA VERSIÓN NUEVA DEL PLANO (CDE)
--
-- El dibujo 7 —«Cuando llega una revisión nueva del plano. Nada cambia solo:
-- primero se ve cuánto cambia»— lo aprobó Hernán el 28/12/2026 junto con los
-- otros dos («Sí, programala»), y esta entrega la pidió ese mismo día: «Sí,
-- arrancá». La primera entrega (migración 528) dejó lo marcado quieto en la
-- versión donde se marcó, y avisa que hay otra. Esta lo pasa a la nueva:
--
--   · PASAR NO ES APLICAR. «Pasar lo marcado a la rev. 2» pone las mismas
--     formas sobre la hoja nueva, pero todavía NO cuentan: la cantidad sigue
--     saliendo de la versión donde se marcó hasta que una persona aplica la
--     nueva. Por eso cada marca tiene un `estado`:
--       vale      cuenta para la cantidad (todas las que ya había);
--       pasada    se pasó a la versión nueva y todavía no se aplicó;
--       anterior  era de una versión que ya se reemplazó: queda guardada, no
--                 cuenta y no se cambia más.
--   · LA MISMA ESCALA SI LA HOJA MIDE IGUAL. Un PDF dice cuánto mide su papel:
--     si la hoja nueva mide lo mismo, se copia la escala y las formas quedan
--     medidas. Si mide distinto —o es una imagen, que no dice cuánto mide—, la
--     escala NO se copia: las formas pasan sin medir y hay que dársela.
--   · FOREMAN NO ADIVINA QUÉ CAMBIÓ EN EL DIBUJO. Las formas que se movieron
--     las corrige una persona, sobre la versión nueva y con las mismas
--     herramientas. `copia_de` dice de qué marca salió cada una: así se ve
--     cuál cambió.
--   · MIENTRAS HAY ALGO PASADO SIN APLICAR, LO DE LA VERSIÓN ANTERIOR NO SE
--     TOCA: se corrige en la nueva, o se descarta lo pasado. Si no, lo pasado
--     quedaría distinto de lo que se pasó sin que nadie lo vea.
--   · ANTES DE APLICAR SE VE EL ANTES Y EL DESPUÉS DE CADA MATERIAL
--     (`material_pasada_comparar`), calculado por la base con la MISMA cuenta
--     que después aplica (`material_suma`): lo que se lee es lo que queda.
--   · APLICAR NO DEJA A UN MATERIAL SIN MEDIDA POR UN OLVIDO: si a una hoja
--     que tenía escala le falta en la versión nueva, no se aplica hasta
--     dársela.
--   · QUEDA QUIÉN Y CUÁNDO (`material_pasadas`): quién pasó, quién aplicó o
--     descartó. Y en la historia de cada material cuya medida cambió al
--     aplicar, una línea con el antes y el después.
--   · DESCARTAR borra solo lo pasado: lo marcado en la versión anterior queda
--     como estaba.
--
-- EL PRESUPUESTO NO SE TOCA. No cambia ninguna tabla de ADMIN ni ninguna fila
-- que ya exista: a `material_marcas` le agrega dos columnas (todo lo que ya
-- estaba marcado queda en «vale»), a `material_escalas` una, y vuelve a
-- definir, partiendo de la 528, las funciones que tienen que saber de esto.
-- Se puede correr más de una vez. Necesita la 528 y la 519.

-- ── 1. Las tablas ────────────────────────────────────────────────────────────

alter table public.material_marcas add column if not exists estado   text not null default 'vale';
alter table public.material_marcas add column if not exists copia_de bigint references public.material_marcas(id) on delete set null;
alter table public.material_marcas drop constraint if exists material_marcas_estado;
alter table public.material_marcas add constraint material_marcas_estado check (estado in ('vale', 'pasada', 'anterior'));
create index if not exists material_marcas_copias on public.material_marcas (copia_de) where copia_de is not null;

-- La escala que llegó copiada de la versión anterior (la hoja mide igual). Si
-- una persona la vuelve a dar, deja de ser una copia.
alter table public.material_escalas add column if not exists copiada_de bigint references public.material_escalas(id) on delete set null;

-- Cada vez que lo marcado de un plano se pasa a una versión nueva. Abierta
-- mientras no se aplica ni se descarta; de un plano, una sola abierta.
create table if not exists public.material_pasadas (
  id              bigserial primary key,
  organizacion_id bigint not null default public.organizacion_actual() references public.organizaciones(id),
  documento_id    bigint not null references public.documentos(id) on delete cascade,
  de_revision_id  bigint not null references public.documento_revisiones(id) on delete cascade,
  a_revision_id   bigint not null references public.documento_revisiones(id) on delete cascade,
  estado          text not null default 'abierta' check (estado in ('abierta', 'aplicada', 'descartada')),
  pasada_por      bigint,
  pasada_nombre   text,
  pasada_at       timestamptz not null default now(),
  cerrada_por     bigint,
  cerrada_nombre  text,
  cerrada_at      timestamptz,
  check (de_revision_id <> a_revision_id),
  check ((estado = 'abierta') = (cerrada_at is null))
);
create unique index if not exists material_pasadas_una_abierta on public.material_pasadas (documento_id) where estado = 'abierta';
create index if not exists material_pasadas_del_documento on public.material_pasadas (documento_id);

-- En la historia del material: «medido» es que cambió lo medido en el plano al
-- aplicar una versión nueva. (La lista es la de la 519, con esa más.)
alter table public.material_movimientos drop constraint if exists material_movimientos_que;
alter table public.material_movimientos add constraint material_movimientos_que check (
  que in ('creado', 'nombre', 'rubros', 'presentado', 'respuesta', 'revisor', 'fecha', 'con_cliente', 'pedido_al_cliente',
          'cantidad', 'anulado', 'aviso', 'medido'));

-- ── 2. Las cuentas ───────────────────────────────────────────────────────────

-- De a uno por plano: pasar, aplicar, descartar, marcar y dar la escala de un
-- mismo plano no se cruzan. Va SIEMPRE primero, antes que el candado de la
-- hoja y que el del material.
create or replace function public.material_documento_de_a_uno(p_documento bigint) returns void
  language sql as $$
  select pg_advisory_xact_lock(hashtextextended('material_documento:' || p_documento::text, 0));
$$;

-- Lo que suma un material en el plano: cada marca menos sus descuentos (nunca
-- menos de cero), en todas sus hojas; y cuántas marcas tiene sin medir.
--   · Sin `p_aplicando`: lo que vale hoy.
--   · Con `p_aplicando` (un documento): lo que valdría si se aplicara lo
--     pasado de ESE plano: de ese plano, lo pasado; de los demás, lo que vale.
-- La usan `material_cuadrar` y `material_pasada_comparar`: una sola cuenta.
create or replace function public.material_suma(p_material bigint, p_aplicando bigint default null, out suma numeric, out unidad text, out sin int)
  language sql stable set search_path = public as $$
  with cuentan as (
    select mm.id, mm.tipo, mm.medida, mm.descuenta_de
      from public.material_marcas mm
     where mm.material_id = p_material
       and mm.estado = case when p_aplicando is not null and mm.documento_id = p_aplicando then 'pasada' else 'vale' end
  )
  -- (`greatest` saltea los vacíos: una marca sin medir daría cero, y no es cero, es «sin medir».)
  select round(sum(case when p.medida is null then null
                        else greatest(p.medida - coalesce((select sum(h.medida) from cuentan h where h.descuenta_de = p.id), 0), 0) end)
               filter (where p.descuenta_de is null), 2),
         max(public.material_unidad_de(p.tipo)) filter (where p.descuenta_de is null),
         (count(*) filter (where p.medida is null))::int
    from cuentan p;
$$;

-- El material, con lo medido puesto al día y con cuál vale. IGUAL A LA DE LA
-- 528, salvo que suma solo las marcas que valen (`material_suma`).
create or replace function public.material_cuadrar(p_material bigint, p_llego text default 'plano') returns public.materiales
  language plpgsql security definer set search_path = public as $$
declare
  m        public.materiales;
  v_suma   numeric;
  v_unidad text;
  v_sin    int;
  vale     text;
begin
  select * into m from public.materiales x where x.id = p_material for update;
  if not found then return null; end if;
  select s.suma, s.unidad, s.sin into v_suma, v_unidad, v_sin from public.material_suma(p_material) s;
  vale := m.cantidad_vale;
  if m.cantidad_final is null or v_suma is null then
    vale := null;
  elsif vale is null then
    vale := case when p_llego = 'mano' then 'plano' else 'mano' end;
  end if;
  update public.materiales
     set medido = v_suma,
         medido_unidad = case when v_suma is null then null else v_unidad end,
         medido_sin_medir = coalesce(v_sin, 0),
         medido_at = case when v_suma is distinct from m.medido then now() else medido_at end,
         cantidad_vale = vale
   where id = p_material returning * into m;
  return m;
end;
$$;

-- ── 3. El plano ──────────────────────────────────────────────────────────────

-- El plano sobre el que se va a marcar, comprobado. COMO EN LA 528, y además:
--   · si lo marcado de ese plano se está pasando a una versión nueva, se
--     escribe solo ahí;
--   · «ya está marcado sobre otra versión» mira solo lo que vale: lo de una
--     versión ya reemplazada no ata.
create or replace function public.material_plano(p_documento bigint, p_revision bigint) returns public.documentos
  language plpgsql stable security definer set search_path = public as $$
declare
  d    public.documentos;
  r    public.documento_revisiones;
  pas  public.material_pasadas;
  otra text;
begin
  select * into d from public.documentos x where x.id = p_documento;
  if not found then raise exception 'No se encontró el plano.'; end if;
  if public.material_desde_la_app() and not public.cde_ve(d.cargos) then raise exception 'Tu cargo no ve este plano.'; end if;
  select * into r from public.documento_revisiones x where x.id = p_revision and x.documento_id = p_documento;
  if not found then raise exception 'Esa versión no es de este plano.'; end if;
  if r.anulada_at is not null then raise exception 'Esa versión del plano se anuló en Documentos.'; end if;
  select * into pas from public.material_pasadas x where x.documento_id = p_documento and x.estado = 'abierta';
  if found then
    if pas.a_revision_id <> p_revision then
      select x.revision into otra from public.documento_revisiones x where x.id = pas.a_revision_id;
      raise exception 'Lo marcado de este plano se está pasando a la rev. %: se corrige ahí, o se descarta lo pasado.', otra;
    end if;
    return d;
  end if;
  select x.revision into otra
    from public.material_marcas mm join public.documento_revisiones x on x.id = mm.revision_id
   where mm.documento_id = p_documento and mm.estado = 'vale' and mm.revision_id <> p_revision
   limit 1;
  if otra is not null then raise exception 'Este plano ya está marcado sobre la rev. %: se sigue marcando ahí.', otra; end if;
  return d;
end;
$$;

-- ── 4. La escala de una hoja ─────────────────────────────────────────────────

-- IGUAL A LA DE LA 528, con tres cosas más: primero el candado del plano; la
-- escala que se da a mano deja de ser una copia; y lo de una versión ya
-- reemplazada no se vuelve a calcular.
create or replace function public.material_escala_poner(
  p_documento    bigint,
  p_revision     bigint,
  p_hoja         int,
  p_x1           numeric,
  p_y1           numeric,
  p_x2           numeric,
  p_y2           numeric,
  p_medida       numeric,
  p_proporcion   numeric,
  p_ancho_pt     numeric default null,
  p_autor_id     bigint default null,
  p_autor_nombre text default null
) returns public.material_escalas
language plpgsql security definer set search_path = public
as $$
declare
  firma record;
  largo numeric;
  k     numeric;
  e     public.material_escalas;
  mat   bigint;
begin
  if p_hoja is null or p_hoja < 1 then raise exception 'Falta decir de qué hoja es la escala.'; end if;
  if p_x1 is null or p_y1 is null or p_x2 is null or p_y2 is null
     or least(p_x1, p_y1, p_x2, p_y2) < 0 or greatest(p_x1, p_y1, p_x2, p_y2) > 1 then
    raise exception 'Faltan las dos puntas de la medida.';
  end if;
  if p_medida is null or p_medida <= 0 then raise exception 'Falta cuánto mide de verdad esa línea.'; end if;
  if p_medida > 100000 then raise exception 'Esa medida es demasiado grande: va en metros.'; end if;
  if p_proporcion is null or p_proporcion < 0.02 or p_proporcion > 50 then raise exception 'No se pudo saber la forma de la hoja. Cerrá el plano y volvé a abrirlo.'; end if;
  largo := sqrt((p_x2 - p_x1) * (p_x2 - p_x1) + (p_y2 - p_y1) * p_proporcion * (p_y2 - p_y1) * p_proporcion);
  if largo < 0.005 then raise exception 'Las dos puntas están casi en el mismo lugar: tocá los dos extremos de una cota.'; end if;
  k := round(p_medida, 4) / largo;
  perform public.material_documento_de_a_uno(p_documento);
  perform public.material_hoja_de_a_uno(p_revision, p_hoja);
  perform public.material_plano(p_documento, p_revision);
  select * into firma from public.material_firma(p_autor_id, p_autor_nombre);
  insert into public.material_escalas (documento_id, revision_id, hoja, x1, y1, x2, y2, medida, proporcion, ancho_pt, metros_por_ancho, puesta_por, puesta_nombre)
  values (p_documento, p_revision, p_hoja, round(p_x1, 5), round(p_y1, 5), round(p_x2, 5), round(p_y2, 5), round(p_medida, 4), round(p_proporcion, 6),
          case when p_ancho_pt > 0 then round(p_ancho_pt, 3) end, round(k, 8), firma.id, firma.nombre)
  on conflict (revision_id, hoja) do update
    set x1 = excluded.x1, y1 = excluded.y1, x2 = excluded.x2, y2 = excluded.y2, medida = excluded.medida, proporcion = excluded.proporcion,
        ancho_pt = excluded.ancho_pt, metros_por_ancho = excluded.metros_por_ancho,
        puesta_por = excluded.puesta_por, puesta_nombre = excluded.puesta_nombre, puesta_at = now(), copiada_de = null
  returning * into e;
  -- Lo ya marcado en esa hoja se calcula de nuevo, y cada material queda al día.
  update public.material_marcas mm
     set largo = public.material_largo(mm.tipo, mm.puntos, e.proporcion, e.metros_por_ancho),
         medida = public.material_medir(mm.tipo, mm.puntos, mm.alto, e.proporcion, e.metros_por_ancho), updated_at = now()
   where mm.revision_id = p_revision and mm.hoja = p_hoja and mm.estado <> 'anterior';
  for mat in select distinct mm.material_id from public.material_marcas mm where mm.revision_id = p_revision and mm.hoja = p_hoja and mm.estado <> 'anterior' order by 1 loop
    perform public.material_cuadrar(mat, 'plano');
  end loop;
  return e;
end;
$$;

-- ── 5. Marcar ────────────────────────────────────────────────────────────────

-- IGUAL A LA DE LA 528, con tres cosas más: primero el candado del plano; si
-- lo marcado de ese plano se está pasando, la marca nueva nace «pasada» (no
-- cuenta hasta aplicar); y «un material, una sola unidad» no mira lo de una
-- versión ya reemplazada.
create or replace function public.material_marcar(
  p_material     bigint,
  p_documento    bigint,
  p_revision     bigint,
  p_hoja         int,
  p_tipo         text,
  p_puntos       jsonb,
  p_alto         numeric default null,
  p_descuenta_de bigint default null,
  p_nombre       text default null,
  p_autor_id     bigint default null,
  p_autor_nombre text default null
) returns public.material_marcas
language plpgsql security definer set search_path = public
as $$
declare
  m      public.materiales;
  d      public.documentos;
  padre  public.material_marcas;
  e      public.material_escalas;
  firma  record;
  v_puntos jsonb := public.material_puntos(p_tipo, p_puntos);
  v_alto   numeric := case when p_tipo = 'pared' then nullif(round(p_alto, 2), 0) end;
  v_nombre text := nullif(left(btrim(coalesce(p_nombre, '')), 60), '');
  v_estado text := 'vale';
  otra   text;
  fila   public.material_marcas;
begin
  if p_hoja is null or p_hoja < 1 then raise exception 'Falta decir en qué hoja va la marca.'; end if;
  if v_alto is not null and (v_alto < 0 or v_alto > 100) then raise exception 'Ese alto no puede ser: va en metros.'; end if;
  perform public.material_documento_de_a_uno(p_documento);
  perform public.material_hoja_de_a_uno(p_revision, p_hoja);
  m := public.material_tomar(p_material);
  if m.estado = 'anulado' then raise exception '%', public.material_no_admite(m.estado); end if;
  d := public.material_plano(p_documento, p_revision);
  if d.lead_id is distinct from m.lead_id then raise exception 'Ese plano es de otro proyecto.'; end if;
  -- `material_plano` ya comprobó que, si hay algo pasado sin aplicar, esta es la versión a la que se pasó.
  if exists (select 1 from public.material_pasadas x where x.documento_id = p_documento and x.estado = 'abierta') then v_estado := 'pasada'; end if;
  if p_descuenta_de is not null then
    select * into padre from public.material_marcas x where x.id = p_descuenta_de for update;
    if not found then raise exception 'No se encontró la marca de la que se descuenta. Puede que la hayan borrado.'; end if;
    if padre.material_id <> p_material or padre.revision_id <> p_revision or padre.hoja <> p_hoja then
      raise exception 'El descuento va sobre la misma marca, en su misma hoja.';
    end if;
    if padre.estado <> v_estado then raise exception 'Esa marca es de una versión anterior del plano: ya no se cambia.'; end if;
    if padre.descuenta_de is not null then raise exception 'De un descuento no se descuenta.'; end if;
    if padre.tipo not in ('zona', 'pared') or p_tipo <> padre.tipo then
      raise exception 'De una zona se descuenta un hueco; de una pared, un tramo con su alto.';
    end if;
  else
    select public.material_unidad_de(x.tipo) into otra
      from public.material_marcas x
     where x.material_id = p_material and x.descuenta_de is null and x.estado <> 'anterior'
       and public.material_unidad_de(x.tipo) <> public.material_unidad_de(p_tipo)
     limit 1;
    if otra is not null then
      raise exception 'Este material ya está marcado en %: con esta herramienta saldría en %, y no se pueden sumar.', otra, public.material_unidad_de(p_tipo);
    end if;
    v_nombre := null;
  end if;
  select * into e from public.material_escalas x where x.revision_id = p_revision and x.hoja = p_hoja;
  select * into firma from public.material_firma(p_autor_id, p_autor_nombre);
  insert into public.material_marcas (material_id, documento_id, revision_id, hoja, tipo, puntos, alto, descuenta_de, nombre, largo, medida, creada_por, creada_nombre, estado)
  values (p_material, p_documento, p_revision, p_hoja, p_tipo, v_puntos, v_alto, p_descuenta_de, v_nombre,
          public.material_largo(p_tipo, v_puntos, e.proporcion, e.metros_por_ancho),
          public.material_medir(p_tipo, v_puntos, v_alto, e.proporcion, e.metros_por_ancho), firma.id, firma.nombre, v_estado)
  returning * into fila;
  perform public.material_cuadrar(p_material, 'plano');
  return fila;
end;
$$;

-- La marca, tomada para cambiarla. COMO EN LA 528, y además: primero el
-- candado del plano; lo de una versión ya reemplazada no se cambia; y mientras
-- lo marcado se está pasando a una versión nueva, lo de la anterior tampoco.
create or replace function public.material_marca_tomar(p_marca bigint) returns public.material_marcas
  language plpgsql security definer set search_path = public as $$
declare
  fila public.material_marcas;
  m    public.materiales;
  d    public.documentos;
  otra text;
begin
  select * into fila from public.material_marcas x where x.id = p_marca;
  if not found then raise exception 'No se encontró la marca. Puede que la hayan borrado.'; end if;
  perform public.material_documento_de_a_uno(fila.documento_id);
  perform public.material_hoja_de_a_uno(fila.revision_id, fila.hoja);
  m := public.material_tomar(fila.material_id);
  if m.estado = 'anulado' then raise exception '%', public.material_no_admite(m.estado); end if;
  select * into d from public.documentos x where x.id = fila.documento_id;
  if public.material_desde_la_app() and not public.cde_ve(d.cargos) then raise exception 'Tu cargo no ve este plano.'; end if;
  select * into fila from public.material_marcas x where x.id = p_marca for update;
  if not found then raise exception 'No se encontró la marca. Puede que la hayan borrado.'; end if;
  if fila.estado = 'anterior' then raise exception 'Esa marca es de una versión anterior del plano: ya no se cambia.'; end if;
  if fila.estado = 'vale' then
    select x.revision into otra
      from public.material_pasadas q join public.documento_revisiones x on x.id = q.a_revision_id
     where q.documento_id = fila.documento_id and q.estado = 'abierta';
    if found then raise exception 'Lo marcado de este plano se está pasando a la rev. %: se corrige ahí, o se descarta lo pasado.', otra; end if;
  end if;
  return fila;
end;
$$;

-- ── 6. Pasar lo marcado a la versión nueva ───────────────────────────────────

-- Las hojas de lo pasado a las que les falta la escala en la versión nueva,
-- teniéndola en la anterior: ahí lo marcado se quedaría sin medida.
create or replace function public.material_pasada_sin_escala(p_pasada bigint) returns int[]
  language sql stable set search_path = public as $$
  select coalesce(array_agg(h.hoja order by h.hoja), '{}'::int[])
    from (select distinct mm.hoja
            from public.material_pasadas q
            join public.material_marcas mm on mm.documento_id = q.documento_id and mm.revision_id = q.a_revision_id and mm.estado = 'pasada'
           where q.id = p_pasada and mm.tipo <> 'punto'
             and not exists (select 1 from public.material_escalas e where e.revision_id = q.a_revision_id and e.hoja = mm.hoja)
             and exists (select 1 from public.material_escalas e where e.revision_id = q.de_revision_id and e.hoja = mm.hoja)) h;
$$;

-- «Pasar lo marcado a la rev. N»: pone las mismas formas sobre la versión
-- vigente del plano. Todavía no cuentan. `p_hojas` son las hojas de la
-- versión nueva donde hay algo para poner, como las ve la pantalla al abrir
-- el PDF: [{ hoja, proporcion, ancho_pt }]. Lo marcado en una hoja que la
-- versión nueva no tiene no pasa: la pantalla lo dice.
create or replace function public.material_pasar(
  p_documento    bigint,
  p_revision     bigint,
  p_hojas        jsonb,
  p_autor_id     bigint default null,
  p_autor_nombre text default null
) returns public.material_pasadas
language plpgsql security definer set search_path = public
as $$
declare
  d       public.documentos;
  r       public.documento_revisiones;
  firma   record;
  desde   bigint;
  cuantas int;
  otra    text;
  pas     public.material_pasadas;
begin
  -- (De a una comprobación: si no es una lista, no se le puede preguntar cuántas tiene.)
  if p_hojas is null or jsonb_typeof(p_hojas) <> 'array' then
    raise exception 'No se pudo saber cómo son las hojas de la versión nueva. Cerrá el plano y volvé a abrirlo.';
  end if;
  if jsonb_array_length(p_hojas) > 2000 then raise exception 'Son demasiadas hojas para pasar de una vez.'; end if;
  if exists (select 1 from jsonb_array_elements(p_hojas) x
              where jsonb_typeof(x) <> 'object' or coalesce(jsonb_typeof(x -> 'hoja'), '') <> 'number'
                 or coalesce(jsonb_typeof(x -> 'proporcion'), 'null') not in ('number', 'null')
                 or coalesce(jsonb_typeof(x -> 'ancho_pt'), 'null') not in ('number', 'null')) then
    raise exception 'No se pudo saber cómo son las hojas de la versión nueva. Cerrá el plano y volvé a abrirlo.';
  end if;
  perform public.material_documento_de_a_uno(p_documento);
  select * into d from public.documentos x where x.id = p_documento;
  if not found then raise exception 'No se encontró el plano.'; end if;
  if public.material_desde_la_app() and not public.cde_ve(d.cargos) then raise exception 'Tu cargo no ve este plano.'; end if;
  select * into r from public.documento_revisiones x where x.id = p_revision and x.documento_id = p_documento;
  if not found then raise exception 'Esa versión no es de este plano.'; end if;
  if r.anulada_at is not null then raise exception 'Esa versión del plano se anuló en Documentos.'; end if;
  if d.revision_vigente_id is distinct from p_revision then
    raise exception 'La versión vigente de este plano ya es otra. Cerrá el plano y volvé a abrirlo.';
  end if;
  select x.revision into otra
    from public.material_pasadas q join public.documento_revisiones x on x.id = q.a_revision_id
   where q.documento_id = p_documento and q.estado = 'abierta';
  if found then raise exception 'Lo marcado de este plano ya se está pasando a la rev. %.', otra; end if;
  select count(distinct mm.revision_id), min(mm.revision_id) into cuantas, desde
    from public.material_marcas mm where mm.documento_id = p_documento and mm.estado = 'vale';
  if cuantas = 0 then raise exception 'Este plano no tiene nada marcado para pasar.'; end if;
  if cuantas > 1 then raise exception 'Lo marcado de este plano está sobre más de una versión: no se puede pasar.'; end if;
  if desde = p_revision then raise exception 'Lo marcado de este plano ya está sobre la rev. %.', r.revision; end if;
  select * into firma from public.material_firma(p_autor_id, p_autor_nombre);
  insert into public.material_pasadas (documento_id, de_revision_id, a_revision_id, pasada_por, pasada_nombre)
  values (p_documento, desde, p_revision, firma.id, firma.nombre)
  returning * into pas;

  -- La misma escala, solo donde la hoja mide igual: el mismo ancho de papel y
  -- la misma forma. Una imagen no dice cuánto mide: no se copia. Si la hoja
  -- nueva ya tenía una escala dada por una persona, queda esa.
  insert into public.material_escalas (documento_id, revision_id, hoja, x1, y1, x2, y2, medida, proporcion, ancho_pt, metros_por_ancho, puesta_por, puesta_nombre, puesta_at, copiada_de)
  select e.documento_id, p_revision, e.hoja, e.x1, e.y1, e.x2, e.y2, e.medida, e.proporcion, e.ancho_pt, e.metros_por_ancho, e.puesta_por, e.puesta_nombre, e.puesta_at, e.id
    from public.material_escalas e
    join (select distinct on (x.hoja) x.hoja, x.proporcion, x.ancho_pt
            from jsonb_to_recordset(p_hojas) as x(hoja numeric, proporcion numeric, ancho_pt numeric)
           where x.hoja >= 1 order by x.hoja) h on h.hoja = e.hoja
   where e.revision_id = desde
     and e.ancho_pt is not null and h.ancho_pt > 0 and h.proporcion > 0
     and abs(h.ancho_pt - e.ancho_pt) <= e.ancho_pt * 0.001
     and abs(h.proporcion - e.proporcion) <= e.proporcion * 0.001
  on conflict (revision_id, hoja) do nothing;

  -- Las mismas formas: primero las marcas, después sus descuentos, cada uno
  -- colgado de la copia de su marca. Se miden con la escala de la hoja nueva;
  -- sin ella quedan sin medir (un punto no la necesita).
  insert into public.material_marcas (material_id, documento_id, revision_id, hoja, tipo, puntos, alto, descuenta_de, nombre, largo, medida, creada_por, creada_nombre, created_at, estado, copia_de)
  select mm.material_id, mm.documento_id, p_revision, mm.hoja, mm.tipo, mm.puntos, mm.alto, null, mm.nombre,
         public.material_largo(mm.tipo, mm.puntos, e.proporcion, e.metros_por_ancho),
         public.material_medir(mm.tipo, mm.puntos, mm.alto, e.proporcion, e.metros_por_ancho),
         mm.creada_por, mm.creada_nombre, mm.created_at, 'pasada', mm.id
    from public.material_marcas mm
    left join public.material_escalas e on e.revision_id = p_revision and e.hoja = mm.hoja
   where mm.documento_id = p_documento and mm.estado = 'vale' and mm.descuenta_de is null
     and mm.hoja in (select x.hoja from jsonb_to_recordset(p_hojas) as x(hoja numeric))
   order by mm.id;
  insert into public.material_marcas (material_id, documento_id, revision_id, hoja, tipo, puntos, alto, descuenta_de, nombre, largo, medida, creada_por, creada_nombre, created_at, estado, copia_de)
  select mm.material_id, mm.documento_id, p_revision, mm.hoja, mm.tipo, mm.puntos, mm.alto, c.id, mm.nombre,
         public.material_largo(mm.tipo, mm.puntos, e.proporcion, e.metros_por_ancho),
         public.material_medir(mm.tipo, mm.puntos, mm.alto, e.proporcion, e.metros_por_ancho),
         mm.creada_por, mm.creada_nombre, mm.created_at, 'pasada', mm.id
    from public.material_marcas mm
    join public.material_marcas c on c.copia_de = mm.descuenta_de and c.documento_id = p_documento and c.estado = 'pasada'
    left join public.material_escalas e on e.revision_id = p_revision and e.hoja = mm.hoja
   where mm.documento_id = p_documento and mm.estado = 'vale' and mm.descuenta_de is not null
   order by mm.id;
  return pas;
end;
$$;

-- ANTES DE APLICAR: de cada material de lo pasado, lo que mide hoy y lo que
-- mediría con la versión nueva, con la misma cuenta que después aplica. Y las
-- hojas a las que les falta la escala. Vacío si el plano no tiene nada pasado.
-- Mira todo lo marcado del material, también en planos que el cargo de quien
-- llama no ve: es el total que ya está a la vista en la lista de materiales.
create or replace function public.material_pasada_comparar(p_documento bigint) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare
  d     public.documentos;
  pas   public.material_pasadas;
  filas jsonb;
begin
  select * into d from public.documentos x where x.id = p_documento;
  if not found then raise exception 'No se encontró el plano.'; end if;
  if public.material_desde_la_app() and not public.cde_ve(d.cargos) then raise exception 'Tu cargo no ve este plano.'; end if;
  select * into pas from public.material_pasadas x where x.documento_id = p_documento and x.estado = 'abierta';
  if not found then return null; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'material_id', t.material_id,
           'antes',   jsonb_build_object('medido', a.suma, 'unidad', a.unidad, 'sin_medir', coalesce(a.sin, 0)),
           'despues', jsonb_build_object('medido', b.suma, 'unidad', b.unidad, 'sin_medir', coalesce(b.sin, 0)),
           'en_otros', exists (select 1 from public.material_marcas o
                                where o.material_id = t.material_id and o.documento_id <> p_documento and o.estado = 'vale'))
         order by t.material_id), '[]'::jsonb)
    into filas
    from (select distinct mm.material_id from public.material_marcas mm
           where mm.documento_id = p_documento and mm.estado in ('vale', 'pasada')) t
    cross join lateral public.material_suma(t.material_id) a
    cross join lateral public.material_suma(t.material_id, p_documento) b;
  return jsonb_build_object('pasada_id', pas.id, 'de_revision_id', pas.de_revision_id, 'a_revision_id', pas.a_revision_id,
                            'materiales', filas, 'faltan_escalas', to_jsonb(public.material_pasada_sin_escala(pas.id)));
end;
$$;

-- «Aplicar la rev. N»: lo pasado empieza a contar, y lo de la versión anterior
-- queda guardado como anterior. `p_revision` es la versión que la persona
-- tenía a la vista. En la historia de cada material cuya medida cambió queda
-- una línea, con el antes y el después.
create or replace function public.material_pasada_aplicar(p_documento bigint, p_revision bigint, p_autor_id bigint default null, p_autor_nombre text default null)
  returns public.material_pasadas
language plpgsql security definer set search_path = public
as $$
declare
  d      public.documentos;
  pas    public.material_pasadas;
  r_de   public.documento_revisiones;
  r_a    public.documento_revisiones;
  firma  record;
  sin_escala int[];
  mats   bigint[];
  mat    bigint;
  antes  public.materiales;
  ahora  public.materiales;
begin
  perform public.material_documento_de_a_uno(p_documento);
  select * into d from public.documentos x where x.id = p_documento;
  if not found then raise exception 'No se encontró el plano.'; end if;
  if public.material_desde_la_app() and not public.cde_ve(d.cargos) then raise exception 'Tu cargo no ve este plano.'; end if;
  select * into pas from public.material_pasadas x where x.documento_id = p_documento and x.estado = 'abierta' for update;
  if not found then raise exception 'Este plano no tiene nada pasado para aplicar. Puede que otra persona ya lo haya aplicado o descartado.'; end if;
  if pas.a_revision_id is distinct from p_revision then raise exception 'Lo pasado de este plano ya es otro. Cerrá el plano y volvé a abrirlo.'; end if;
  select * into r_de from public.documento_revisiones x where x.id = pas.de_revision_id;
  select * into r_a from public.documento_revisiones x where x.id = pas.a_revision_id;
  if r_a.anulada_at is not null then raise exception 'La rev. % se anuló en Documentos: lo pasado no se puede aplicar. Descartalo.', r_a.revision; end if;
  sin_escala := public.material_pasada_sin_escala(pas.id);
  if array_length(sin_escala, 1) > 0 then
    raise exception 'Falta la escala de la hoja % en la rev. %: dásela antes de aplicar. Sin ella, lo marcado ahí se quedaría sin medida.', sin_escala[1], r_a.revision;
  end if;
  select * into firma from public.material_firma(p_autor_id, p_autor_nombre);
  -- Los materiales de lo que vale y de lo pasado, tomados en orden: dos personas a la vez pasan de a una.
  select coalesce(array_agg(t.material_id order by t.material_id), '{}'::bigint[]) into mats
    from (select distinct mm.material_id from public.material_marcas mm
           where mm.documento_id = p_documento and mm.estado in ('vale', 'pasada')) t;
  foreach mat in array mats loop
    perform public.material_tomar(mat);
  end loop;
  update public.material_marcas set estado = 'anterior', updated_at = now() where documento_id = p_documento and estado = 'vale';
  update public.material_marcas set estado = 'vale', updated_at = now() where documento_id = p_documento and estado = 'pasada';
  foreach mat in array mats loop
    select * into antes from public.materiales x where x.id = mat;
    ahora := public.material_cuadrar(mat, 'plano');
    if antes.medido is distinct from ahora.medido or antes.medido_unidad is distinct from ahora.medido_unidad then
      perform public.material_anota(mat, 'medido',
        jsonb_build_object('cantidad', antes.medido, 'unidad', antes.medido_unidad, 'origen', 'plano')::text,
        jsonb_build_object('cantidad', ahora.medido, 'unidad', ahora.medido_unidad, 'origen', 'plano')::text,
        r_de.revision || '|' || r_a.revision || '|' || coalesce(d.codigo, ''), firma.id, firma.nombre);
    end if;
  end loop;
  update public.material_pasadas
     set estado = 'aplicada', cerrada_por = firma.id, cerrada_nombre = firma.nombre, cerrada_at = now()
   where id = pas.id returning * into pas;
  return pas;
end;
$$;

-- «Descartar lo pasado»: borra las formas que se pasaron (y lo que se corrigió
-- o agregó ahí) y las escalas que se copiaron. Lo marcado en la versión
-- anterior queda como estaba, y se puede volver a marcar ahí. Una escala que
-- una persona dio a mano en la versión nueva no se borra.
create or replace function public.material_pasada_descartar(p_documento bigint, p_revision bigint, p_autor_id bigint default null, p_autor_nombre text default null)
  returns public.material_pasadas
language plpgsql security definer set search_path = public
as $$
declare
  d     public.documentos;
  pas   public.material_pasadas;
  firma record;
begin
  perform public.material_documento_de_a_uno(p_documento);
  select * into d from public.documentos x where x.id = p_documento;
  if not found then raise exception 'No se encontró el plano.'; end if;
  if public.material_desde_la_app() and not public.cde_ve(d.cargos) then raise exception 'Tu cargo no ve este plano.'; end if;
  select * into pas from public.material_pasadas x where x.documento_id = p_documento and x.estado = 'abierta' for update;
  if not found then raise exception 'Este plano no tiene nada pasado para descartar. Puede que otra persona ya lo haya aplicado o descartado.'; end if;
  if pas.a_revision_id is distinct from p_revision then raise exception 'Lo pasado de este plano ya es otro. Cerrá el plano y volvé a abrirlo.'; end if;
  select * into firma from public.material_firma(p_autor_id, p_autor_nombre);
  delete from public.material_marcas where documento_id = p_documento and estado = 'pasada';
  delete from public.material_escalas where revision_id = pas.a_revision_id and copiada_de is not null;
  update public.material_pasadas
     set estado = 'descartada', cerrada_por = firma.id, cerrada_nombre = firma.nombre, cerrada_at = now()
   where id = pas.id returning * into pas;
  return pas;
end;
$$;

-- ── 7. Lo marcado sobre una versión anterior del plano ───────────────────────

-- IGUAL A LA DE LA 528, mirando solo lo que vale: lo de una versión ya
-- reemplazada y lo pasado sin aplicar no avisan.
create or replace function public.material_marcas_viejas(p_leads bigint[])
  returns table (material_id bigint, documento_id bigint, codigo text, marcada text, vigente text, es_nueva boolean)
  language sql stable set search_path = public as $$
  select distinct mm.material_id, d.id, d.codigo, r.revision, v.revision, v.id > r.id
    from public.material_marcas mm
    join public.documentos d on d.id = mm.documento_id
    join public.documento_revisiones r on r.id = mm.revision_id
    join public.documento_revisiones v on v.id = d.revision_vigente_id
   where d.lead_id = any (p_leads) and mm.estado = 'vale' and mm.revision_id <> d.revision_vigente_id;
$$;

-- ── Las reglas ───────────────────────────────────────────────────────────────

-- Las ve quien ve el documento (por su cargo, 502). Nadie las escribe a mano:
-- solo las funciones de arriba.
alter table public.material_pasadas enable row level security;
drop policy if exists "quien ve el plano" on public.material_pasadas;
create policy "quien ve el plano" on public.material_pasadas for select to authenticated
  using (exists (select 1 from public.documentos d where d.id = documento_id));

revoke all on public.material_pasadas from public, anon, authenticated;
grant select on public.material_pasadas to authenticated;
grant select, insert, update, delete on public.material_pasadas to service_role;
revoke all on sequence public.material_pasadas_id_seq from public, anon, authenticated;
grant usage, select on sequence public.material_pasadas_id_seq to service_role;

-- Las de adentro: no las llama la pantalla.
revoke all on function public.material_documento_de_a_uno(bigint) from public, anon, authenticated;
revoke all on function public.material_suma(bigint, bigint) from public, anon, authenticated;
revoke all on function public.material_pasada_sin_escala(bigint) from public, anon, authenticated;
grant execute on function public.material_documento_de_a_uno(bigint) to service_role;
grant execute on function public.material_suma(bigint, bigint) to service_role;
grant execute on function public.material_pasada_sin_escala(bigint) to service_role;

-- Las que llama la pantalla.
revoke all on function public.material_pasar(bigint, bigint, jsonb, bigint, text) from public, anon;
revoke all on function public.material_pasada_comparar(bigint) from public, anon;
revoke all on function public.material_pasada_aplicar(bigint, bigint, bigint, text) from public, anon;
revoke all on function public.material_pasada_descartar(bigint, bigint, bigint, text) from public, anon;
grant execute on function public.material_pasar(bigint, bigint, jsonb, bigint, text) to authenticated, service_role;
grant execute on function public.material_pasada_comparar(bigint) to authenticated, service_role;
grant execute on function public.material_pasada_aplicar(bigint, bigint, bigint, text) to authenticated, service_role;
grant execute on function public.material_pasada_descartar(bigint, bigint, bigint, text) to authenticated, service_role;

comment on table public.material_pasadas is
  'Cada vez que lo marcado de un plano se pasó a una versión nueva: de qué versión a cuál, quién lo pasó y quién lo aplicó o lo descartó. Abierta mientras no se aplica ni se descarta; de un plano, una sola abierta.';
comment on column public.material_marcas.estado is
  'vale: cuenta para la cantidad. pasada: se pasó a una versión nueva del plano y todavía no se aplicó (no cuenta). anterior: era de una versión ya reemplazada; queda guardada, no cuenta y no se cambia.';
comment on column public.material_marcas.copia_de is 'La marca de la versión anterior de la que salió esta, al pasar lo marcado a una versión nueva del plano.';
comment on column public.material_escalas.copiada_de is 'La escala de la versión anterior de la que se copió esta, porque la hoja mide igual. Vacía si la dio una persona.';
