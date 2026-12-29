-- MATERIALES, PARTE 2: DÓNDE VA CADA MATERIAL Y CUÁNTO, SOBRE EL PLANO (CDE)
--
-- Hernán, 17/12/2026: «la aprobación de materiales debería tener un pdf plano
-- donde se pueda señalar en dónde va tal material? […] se puede ver en planta
-- y paredes? con metrajes?», y: «la del presupuesto no es siempre la final,
-- esta es la final y que se ejecuta, el presupuesto siempre es referencial».
-- A de dónde sale la final: «sale del pdf... sale de revit o sale de un
-- ingreso manual?? o las 3». La parte 1 (migración 519) trajo la escrita a
-- mano. El diseño de esta parte —tres dibujos, del 20/12— lo aprobó el
-- 28/12/2026: «Sí, programala».
--
--   · LA ESCALA SE DA UNA VEZ POR HOJA (`material_escalas`): las dos puntas de
--     una medida conocida y cuánto mide de verdad. Queda quién la puso y
--     cuándo. Si quedó mal se vuelve a dar, y lo ya marcado en esa hoja se
--     calcula de nuevo solo, en la misma operación.
--   · LO MARCADO (`material_marcas`): cada marca es de UN material, sobre una
--     hoja de una versión de un documento. Cuatro formas: zona (m²), pared
--     (una línea y su alto: m²), línea (m) y punto (una unidad). Los puntos
--     van de 0 a 1 sobre la hoja, como las marcas de Observaciones (512).
--   · PUERTAS, VENTANAS Y HUECOS NO SE DESCUENTAN SOLOS: se marcan aparte,
--     como un descuento de una pared o de una zona (`descuenta_de`).
--   · SIN ESCALA SE PUEDE MARCAR IGUAL: queda dónde va, y la marca sin medir
--     (`medida` vacía) hasta que la hoja tenga su escala. Un punto no la
--     necesita.
--   · LA CUENTA LA HACE LA BASE, no la pantalla: cada largo se redondea al
--     centímetro antes de multiplicarlo, y cada marca a dos decimales. Así lo
--     que se lee —«8,80 m × 2,40 m de alto = 21,12 m²»— da lo que dice.
--   · LA CANTIDAD MEDIDA DE UN MATERIAL (`materiales.medido`) es la suma de lo
--     marcado en todas sus hojas, menos sus descuentos. Un material se mide en
--     una sola unidad: no se le suma una línea (m) a una zona (m²).
--   · LA ESCRITA A MANO NO SE PISA. Las columnas `cantidad_*` de la 519 siguen
--     siendo la escrita a mano. Cuando hay las dos, `cantidad_vale` dice cuál
--     es la final, y lo elige una persona: hasta que elige, sigue valiendo la
--     que ya estaba. Con una sola, vale esa.
--   · NADA CAMBIA SOLO CON UNA VERSIÓN NUEVA DEL PLANO: lo marcado queda en la
--     versión donde se marcó, y un plano se marca sobre una sola versión.
--     (Pasarlo a la versión nueva es otra entrega.)
--
-- QUIÉN LO VE: quien ve el documento, por su cargo (502). QUIÉN ESCRIBE: el
-- equipo, solo por las funciones de abajo, que firman con la persona de la
-- sesión (como en la 519) y comprueban que su cargo vea ese plano.
--
-- EL PRESUPUESTO NO SE TOCA. No cambia ninguna tabla de ADMIN ni ninguna fila
-- que ya exista: a `materiales` le agrega cinco columnas vacías, y vuelve a
-- definir `material_cantidad` (519) igual que estaba, con un paso más al
-- final. Se puede correr más de una vez. Necesita la 519 (Materiales), la 501
-- y la 506 (documentos y sus versiones) y la 502 (quién ve cada documento).

-- ── 1. Las tablas ────────────────────────────────────────────────────────────

create table if not exists public.material_escalas (
  id               bigserial primary key,
  organizacion_id  bigint not null default public.organizacion_actual() references public.organizaciones(id),
  documento_id     bigint not null references public.documentos(id) on delete cascade,
  revision_id      bigint not null references public.documento_revisiones(id) on delete cascade,
  hoja             int not null check (hoja >= 1),
  -- Las dos puntas de la medida conocida, de 0 a 1 sobre la hoja.
  x1               numeric(8, 5) not null check (x1 between 0 and 1),
  y1               numeric(8, 5) not null check (y1 between 0 and 1),
  x2               numeric(8, 5) not null check (x2 between 0 and 1),
  y2               numeric(8, 5) not null check (y2 between 0 and 1),
  -- Cuánto mide de verdad esa línea, en metros.
  medida           numeric(12, 4) not null check (medida > 0),
  -- La hoja: su alto dividido por su ancho, y su ancho en puntos de PDF (un
  -- punto es 1/72 de pulgada). Sin ancho —una imagen— no se puede decir «1:50».
  proporcion       numeric(10, 6) not null check (proporcion > 0),
  ancho_pt         numeric(12, 3) check (ancho_pt is null or ancho_pt > 0),
  -- Cuántos metros de verdad son el ancho entero de la hoja. Lo calcula la base.
  metros_por_ancho numeric(18, 8) not null check (metros_por_ancho > 0),
  puesta_por       bigint,
  puesta_nombre    text,
  puesta_at        timestamptz not null default now(),
  unique (revision_id, hoja)
);
create index if not exists material_escalas_del_documento on public.material_escalas (documento_id);

create table if not exists public.material_marcas (
  id              bigserial primary key,
  organizacion_id bigint not null default public.organizacion_actual() references public.organizaciones(id),
  material_id     bigint not null references public.materiales(id) on delete cascade,
  documento_id    bigint not null references public.documentos(id) on delete cascade,
  revision_id     bigint not null references public.documento_revisiones(id) on delete cascade,
  hoja            int not null check (hoja >= 1),
  tipo            text not null check (tipo in ('zona', 'pared', 'linea', 'punto')),
  -- [[x, y], …] de 0 a 1 sobre la hoja: las esquinas de la zona, las puntas de
  -- la pared o de la línea, o el punto.
  puntos          jsonb not null check (jsonb_typeof(puntos) = 'array'),
  -- De una pared: su alto, en metros. Se escribe: no sale de un plano en planta.
  alto            numeric(8, 2) check (alto is null or (alto > 0 and tipo = 'pared')),
  -- Un descuento: la puerta de una pared, el hueco de un piso. Se va con ella.
  descuenta_de    bigint references public.material_marcas(id) on delete cascade,
  nombre          text check (nombre is null or length(nombre) <= 60),
  -- De una pared o de una línea: su largo en metros, ya redondeado al
  -- centímetro. Lo calcula la base; vacío si a la hoja le falta la escala.
  largo           numeric(14, 2) check (largo is null or largo >= 0),
  -- Lo que mide: m², m o una unidad. La calcula la base. Vacía = sin medir
  -- (a la hoja le falta la escala, o a la pared le falta el alto).
  medida          numeric(14, 2) check (medida is null or medida >= 0),
  creada_por      bigint,
  creada_nombre   text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists material_marcas_del_material on public.material_marcas (material_id);
create index if not exists material_marcas_de_la_hoja on public.material_marcas (revision_id, hoja);
create index if not exists material_marcas_del_documento on public.material_marcas (documento_id);
create index if not exists material_marcas_descuentos on public.material_marcas (descuenta_de) where descuenta_de is not null;

-- En el material: lo medido en el plano, y cuál de las dos vale.
alter table public.materiales add column if not exists medido           numeric(14, 2);
alter table public.materiales add column if not exists medido_unidad    text;
alter table public.materiales add column if not exists medido_sin_medir int not null default 0;
alter table public.materiales add column if not exists medido_at        timestamptz;
alter table public.materiales add column if not exists cantidad_vale    text;

alter table public.materiales drop constraint if exists materiales_medido;
alter table public.materiales add constraint materiales_medido check (
  (medido is null and medido_unidad is null)
  or (medido is not null and medido >= 0 and medido_unidad is not null and medido_unidad in ('m²', 'm', 'u')));
-- Se elige cuál vale solo cuando hay las dos.
alter table public.materiales drop constraint if exists materiales_cual_vale;
alter table public.materiales add constraint materiales_cual_vale check (
  cantidad_vale is null
  or (cantidad_vale in ('mano', 'plano') and cantidad_final is not null and medido is not null));

-- ── 2. Las cuentas ───────────────────────────────────────────────────────────

-- En qué se mide cada forma.
create or replace function public.material_unidad_de(p_tipo text) returns text
  language sql immutable as $$
  select case p_tipo when 'linea' then 'm' when 'punto' then 'u' else 'm²' end;
$$;

-- Los puntos que manda la pantalla, comprobados y redondeados: una lista de
-- pares de números, adentro de la hoja, y tantos como pide la forma.
create or replace function public.material_puntos(p_tipo text, p_puntos jsonb) returns jsonb
  language plpgsql immutable as $$
declare
  n      int;
  i      int;
  limpio jsonb := '[]'::jsonb;
begin
  if p_tipo is null or p_tipo not in ('zona', 'pared', 'linea', 'punto') then raise exception 'No se entiende qué forma es la marca.'; end if;
  if p_puntos is null or jsonb_typeof(p_puntos) <> 'array' then raise exception 'Falta dónde va la marca.'; end if;
  n := jsonb_array_length(p_puntos);
  if p_tipo = 'punto' and n <> 1 then raise exception 'Un punto es un solo toque.'; end if;
  if p_tipo in ('linea', 'pared') and n < 2 then raise exception 'Faltan puntas: una línea necesita al menos dos.'; end if;
  if p_tipo = 'zona' and n < 3 then raise exception 'Faltan esquinas: una zona necesita al menos tres.'; end if;
  if n > 300 then raise exception 'Son demasiadas puntas para una sola marca.'; end if;
  for i in 0 .. n - 1 loop
    if coalesce(jsonb_typeof(p_puntos -> i), '') <> 'array'
       or coalesce(jsonb_typeof(p_puntos -> i -> 0), '') <> 'number'
       or coalesce(jsonb_typeof(p_puntos -> i -> 1), '') <> 'number' then
      raise exception 'No se entiende dónde va la marca.';
    end if;
    limpio := limpio || jsonb_build_array(jsonb_build_array(
      round(least(greatest((p_puntos -> i ->> 0)::numeric, 0), 1), 5),
      round(least(greatest((p_puntos -> i ->> 1)::numeric, 0), 1), 5)));
  end loop;
  return limpio;
end;
$$;

-- El largo de una pared o de una línea, en metros y REDONDEADO AL CENTÍMETRO.
-- Los puntos van de 0 a 1; el alto de la hoja se lleva a «anchos de hoja» con
-- su proporción, y `p_metros_por_ancho` dice cuántos metros de verdad es un
-- ancho. Vacío si falta la escala, o si la forma no tiene largo.
create or replace function public.material_largo(p_tipo text, p_puntos jsonb, p_proporcion numeric, p_metros_por_ancho numeric)
  returns numeric language plpgsql immutable as $$
declare
  n    int := coalesce(jsonb_array_length(p_puntos), 0);
  i    int;
  x0   numeric; y0 numeric; x1 numeric; y1 numeric;
  suma numeric := 0;
begin
  if p_tipo is null or p_tipo not in ('pared', 'linea') or p_metros_por_ancho is null or p_proporcion is null or n < 2 then return null; end if;
  for i in 0 .. n - 2 loop
    x0 := (p_puntos -> i ->> 0)::numeric;       y0 := (p_puntos -> i ->> 1)::numeric * p_proporcion;
    x1 := (p_puntos -> (i + 1) ->> 0)::numeric; y1 := (p_puntos -> (i + 1) ->> 1)::numeric * p_proporcion;
    suma := suma + sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0));
  end loop;
  return round(suma * p_metros_por_ancho, 2);
end;
$$;

-- Lo que mide una marca: m², m o una unidad. EL LARGO YA VIENE REDONDEADO AL
-- CENTÍMETRO ANTES DE MULTIPLICARLO, y el resultado va a dos decimales: lo que
-- se lee —«8,80 m × 2,40 m de alto = 21,12 m²»— da lo que dice.
-- Vacío = sin medir: falta la escala, o el alto de la pared.
create or replace function public.material_medir(p_tipo text, p_puntos jsonb, p_alto numeric, p_proporcion numeric, p_metros_por_ancho numeric)
  returns numeric language plpgsql immutable as $$
declare
  n    int := coalesce(jsonb_array_length(p_puntos), 0);
  i    int;
  j    int;
  x0   numeric; y0 numeric; x1 numeric; y1 numeric;
  suma numeric := 0;
begin
  if p_tipo = 'punto' then return 1; end if;
  if p_metros_por_ancho is null or p_proporcion is null then return null; end if;
  if p_tipo = 'linea' then return public.material_largo(p_tipo, p_puntos, p_proporcion, p_metros_por_ancho); end if;
  if p_tipo = 'pared' then
    if p_alto is null then return null; end if;
    return round(public.material_largo(p_tipo, p_puntos, p_proporcion, p_metros_por_ancho) * p_alto, 2);
  end if;
  if n < 3 then return null; end if;
  for i in 0 .. n - 1 loop
    j := (i + 1) % n;
    x0 := (p_puntos -> i ->> 0)::numeric; y0 := (p_puntos -> i ->> 1)::numeric * p_proporcion;
    x1 := (p_puntos -> j ->> 0)::numeric; y1 := (p_puntos -> j ->> 1)::numeric * p_proporcion;
    suma := suma + (x0 * y1 - x1 * y0);
  end loop;
  return round(abs(suma) / 2 * p_metros_por_ancho * p_metros_por_ancho, 2);
end;
$$;

-- El material, con lo medido puesto al día y con cuál vale. La llama cada
-- función que cambia una marca, una escala o la escrita a mano.
--   · Lo medido: lo que suma cada marca menos sus descuentos (nunca menos de
--     cero), en todas las hojas. Vacío si no hay nada medido.
--   · Cuál vale: con una sola no se elige nada. La primera vez que hay las
--     dos, sigue valiendo la que ya estaba (`p_llego` dice cuál acaba de
--     llegar). Después manda lo que eligió la persona.
create or replace function public.material_cuadrar(p_material bigint, p_llego text default 'plano') returns public.materiales
  language plpgsql security definer set search_path = public as $$
declare
  m        public.materiales;
  suma     numeric;
  unidad   text;
  sin      int;
  vale     text;
begin
  select * into m from public.materiales x where x.id = p_material for update;
  if not found then return null; end if;
  -- (`greatest` saltea los vacíos: una marca sin medir daría cero, y no es cero, es «sin medir».)
  select round(sum(case when p.medida is null then null
                        else greatest(p.medida - coalesce((select sum(h.medida) from public.material_marcas h where h.descuenta_de = p.id), 0), 0) end), 2),
         max(public.material_unidad_de(p.tipo))
    into suma, unidad
    from public.material_marcas p
   where p.material_id = p_material and p.descuenta_de is null;
  select count(*) into sin from public.material_marcas p where p.material_id = p_material and p.medida is null;
  vale := m.cantidad_vale;
  if m.cantidad_final is null or suma is null then
    vale := null;
  elsif vale is null then
    vale := case when p_llego = 'mano' then 'plano' else 'mano' end;
  end if;
  update public.materiales
     set medido = suma,
         medido_unidad = case when suma is null then null else unidad end,
         medido_sin_medir = sin,
         medido_at = case when suma is distinct from m.medido then now() else medido_at end,
         cantidad_vale = vale
   where id = p_material returning * into m;
  return m;
end;
$$;

-- ── 3. El plano ──────────────────────────────────────────────────────────────

-- De a uno por hoja: quien pone la escala y quien marca en esa hoja no se
-- cruzan (si no, una marca podría quedar medida con la escala de antes).
create or replace function public.material_hoja_de_a_uno(p_revision bigint, p_hoja int) returns void
  language sql as $$
  select pg_advisory_xact_lock(hashtextextended('material_hoja:' || p_revision::text || ':' || p_hoja::text, 0));
$$;

-- El plano sobre el que se va a marcar, comprobado: existe, el cargo de quien
-- llama lo ve, la versión es suya y no está anulada, y lo marcado de ese plano
-- no está sobre otra versión.
create or replace function public.material_plano(p_documento bigint, p_revision bigint) returns public.documentos
  language plpgsql stable security definer set search_path = public as $$
declare
  d    public.documentos;
  r    public.documento_revisiones;
  otra text;
begin
  select * into d from public.documentos x where x.id = p_documento;
  if not found then raise exception 'No se encontró el plano.'; end if;
  if public.material_desde_la_app() and not public.cde_ve(d.cargos) then raise exception 'Tu cargo no ve este plano.'; end if;
  select * into r from public.documento_revisiones x where x.id = p_revision and x.documento_id = p_documento;
  if not found then raise exception 'Esa versión no es de este plano.'; end if;
  if r.anulada_at is not null then raise exception 'Esa versión del plano se anuló en Documentos.'; end if;
  select x.revision into otra
    from public.material_marcas mm join public.documento_revisiones x on x.id = mm.revision_id
   where mm.documento_id = p_documento and mm.revision_id <> p_revision
   limit 1;
  if otra is not null then raise exception 'Este plano ya está marcado sobre la rev. %: se sigue marcando ahí.', otra; end if;
  return d;
end;
$$;

-- ── 4. La escala de una hoja ─────────────────────────────────────────────────

-- Las dos puntas de una medida conocida y cuánto mide de verdad. Si la hoja ya
-- tenía escala, la reemplaza; y lo marcado en esa hoja se calcula de nuevo.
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
  perform public.material_hoja_de_a_uno(p_revision, p_hoja);
  perform public.material_plano(p_documento, p_revision);
  select * into firma from public.material_firma(p_autor_id, p_autor_nombre);
  insert into public.material_escalas (documento_id, revision_id, hoja, x1, y1, x2, y2, medida, proporcion, ancho_pt, metros_por_ancho, puesta_por, puesta_nombre)
  values (p_documento, p_revision, p_hoja, round(p_x1, 5), round(p_y1, 5), round(p_x2, 5), round(p_y2, 5), round(p_medida, 4), round(p_proporcion, 6),
          case when p_ancho_pt > 0 then round(p_ancho_pt, 3) end, round(k, 8), firma.id, firma.nombre)
  on conflict (revision_id, hoja) do update
    set x1 = excluded.x1, y1 = excluded.y1, x2 = excluded.x2, y2 = excluded.y2, medida = excluded.medida, proporcion = excluded.proporcion,
        ancho_pt = excluded.ancho_pt, metros_por_ancho = excluded.metros_por_ancho,
        puesta_por = excluded.puesta_por, puesta_nombre = excluded.puesta_nombre, puesta_at = now()
  returning * into e;
  -- Lo ya marcado en esa hoja se calcula de nuevo, y cada material queda al día.
  update public.material_marcas mm
     set largo = public.material_largo(mm.tipo, mm.puntos, e.proporcion, e.metros_por_ancho),
         medida = public.material_medir(mm.tipo, mm.puntos, mm.alto, e.proporcion, e.metros_por_ancho), updated_at = now()
   where mm.revision_id = p_revision and mm.hoja = p_hoja;
  for mat in select distinct mm.material_id from public.material_marcas mm where mm.revision_id = p_revision and mm.hoja = p_hoja order by 1 loop
    perform public.material_cuadrar(mat, 'plano');
  end loop;
  return e;
end;
$$;

-- ── 5. Marcar ────────────────────────────────────────────────────────────────

-- Una marca nueva de un material sobre una hoja. Con `p_descuenta_de`, es un
-- descuento de esa marca: un tramo de una pared, o un hueco de una zona.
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
  otra   text;
  fila   public.material_marcas;
begin
  if p_hoja is null or p_hoja < 1 then raise exception 'Falta decir en qué hoja va la marca.'; end if;
  if v_alto is not null and (v_alto < 0 or v_alto > 100) then raise exception 'Ese alto no puede ser: va en metros.'; end if;
  perform public.material_hoja_de_a_uno(p_revision, p_hoja);
  m := public.material_tomar(p_material);
  if m.estado = 'anulado' then raise exception '%', public.material_no_admite(m.estado); end if;
  d := public.material_plano(p_documento, p_revision);
  if d.lead_id is distinct from m.lead_id then raise exception 'Ese plano es de otro proyecto.'; end if;
  if p_descuenta_de is not null then
    select * into padre from public.material_marcas x where x.id = p_descuenta_de for update;
    if not found then raise exception 'No se encontró la marca de la que se descuenta. Puede que la hayan borrado.'; end if;
    if padre.material_id <> p_material or padre.revision_id <> p_revision or padre.hoja <> p_hoja then
      raise exception 'El descuento va sobre la misma marca, en su misma hoja.';
    end if;
    if padre.descuenta_de is not null then raise exception 'De un descuento no se descuenta.'; end if;
    if padre.tipo not in ('zona', 'pared') or p_tipo <> padre.tipo then
      raise exception 'De una zona se descuenta un hueco; de una pared, un tramo con su alto.';
    end if;
  else
    select public.material_unidad_de(x.tipo) into otra
      from public.material_marcas x
     where x.material_id = p_material and x.descuenta_de is null and public.material_unidad_de(x.tipo) <> public.material_unidad_de(p_tipo)
     limit 1;
    if otra is not null then
      raise exception 'Este material ya está marcado en %: con esta herramienta saldría en %, y no se pueden sumar.', otra, public.material_unidad_de(p_tipo);
    end if;
    v_nombre := null;
  end if;
  select * into e from public.material_escalas x where x.revision_id = p_revision and x.hoja = p_hoja;
  select * into firma from public.material_firma(p_autor_id, p_autor_nombre);
  insert into public.material_marcas (material_id, documento_id, revision_id, hoja, tipo, puntos, alto, descuenta_de, nombre, largo, medida, creada_por, creada_nombre)
  values (p_material, p_documento, p_revision, p_hoja, p_tipo, v_puntos, v_alto, p_descuenta_de, v_nombre,
          public.material_largo(p_tipo, v_puntos, e.proporcion, e.metros_por_ancho),
          public.material_medir(p_tipo, v_puntos, v_alto, e.proporcion, e.metros_por_ancho), firma.id, firma.nombre)
  returning * into fila;
  perform public.material_cuadrar(p_material, 'plano');
  return fila;
end;
$$;

-- La marca, tomada para cambiarla: su hoja de a uno, su material con candado y
-- sin anular, y el plano a la vista del cargo de quien llama.
create or replace function public.material_marca_tomar(p_marca bigint) returns public.material_marcas
  language plpgsql security definer set search_path = public as $$
declare
  fila public.material_marcas;
  m    public.materiales;
  d    public.documentos;
begin
  select * into fila from public.material_marcas x where x.id = p_marca;
  if not found then raise exception 'No se encontró la marca. Puede que la hayan borrado.'; end if;
  perform public.material_hoja_de_a_uno(fila.revision_id, fila.hoja);
  m := public.material_tomar(fila.material_id);
  if m.estado = 'anulado' then raise exception '%', public.material_no_admite(m.estado); end if;
  select * into d from public.documentos x where x.id = fila.documento_id;
  if public.material_desde_la_app() and not public.cde_ve(d.cargos) then raise exception 'Tu cargo no ve este plano.'; end if;
  select * into fila from public.material_marcas x where x.id = p_marca for update;
  if not found then raise exception 'No se encontró la marca. Puede que la hayan borrado.'; end if;
  return fila;
end;
$$;

-- Mover sus puntas, cambiarle el alto o el nombre. Va todo como queda: los
-- puntos vacíos dejan los que tenía.
create or replace function public.material_marca_cambiar(
  p_marca        bigint,
  p_puntos       jsonb default null,
  p_alto         numeric default null,
  p_nombre       text default null,
  p_autor_id     bigint default null,
  p_autor_nombre text default null
) returns public.material_marcas
language plpgsql security definer set search_path = public
as $$
declare
  fila     public.material_marcas := public.material_marca_tomar(p_marca);
  e        public.material_escalas;
  v_puntos jsonb;
  v_alto   numeric;
  v_nombre text := nullif(left(btrim(coalesce(p_nombre, '')), 60), '');
begin
  v_puntos := case when p_puntos is null then fila.puntos else public.material_puntos(fila.tipo, p_puntos) end;
  v_alto := case when fila.tipo = 'pared' then nullif(round(p_alto, 2), 0) end;
  if v_alto is not null and (v_alto < 0 or v_alto > 100) then raise exception 'Ese alto no puede ser: va en metros.'; end if;
  if fila.descuenta_de is null then v_nombre := null; end if;
  select * into e from public.material_escalas x where x.revision_id = fila.revision_id and x.hoja = fila.hoja;
  update public.material_marcas mm
     set puntos = v_puntos, alto = v_alto, nombre = v_nombre,
         largo = public.material_largo(fila.tipo, v_puntos, e.proporcion, e.metros_por_ancho),
         medida = public.material_medir(fila.tipo, v_puntos, v_alto, e.proporcion, e.metros_por_ancho), updated_at = now()
   where mm.id = fila.id returning mm.* into fila;
  perform public.material_cuadrar(fila.material_id, 'plano');
  return fila;
end;
$$;

-- Borrar una marca. Sus descuentos se van con ella. Devuelve el material, ya
-- con lo medido al día.
create or replace function public.material_marca_borrar(p_marca bigint, p_autor_id bigint default null, p_autor_nombre text default null)
  returns public.materiales
language plpgsql security definer set search_path = public
as $$
declare
  fila  public.material_marcas := public.material_marca_tomar(p_marca);
  firma record;
begin
  -- Firma aunque no se guarde: una sesión que no dice quién es no borra.
  select * into firma from public.material_firma(p_autor_id, p_autor_nombre);
  delete from public.material_marcas where id = fila.id;
  return public.material_cuadrar(fila.material_id, 'plano');
end;
$$;

-- ── 6. La cantidad final: cuál vale ──────────────────────────────────────────

-- La escrita a mano: IGUAL A LA DE LA 519, con dos cosas más. Si se la quita,
-- deja de haber qué elegir; y al final el material se cuadra, para que la
-- primera vez que hay las dos siga valiendo la que ya estaba.
create or replace function public.material_cantidad(
  p_material     bigint,
  p_cantidad     numeric,
  p_unidad       text   default null,
  p_nota         text   default null,
  p_autor_id     bigint default null,
  p_autor_nombre text   default null
) returns public.materiales
language plpgsql security definer set search_path = public
as $$
declare
  m      public.materiales;
  firma  record;
  cuanto numeric(14, 4) := nullif(round(p_cantidad, 4), 0);
  unidad text := nullif(left(btrim(coalesce(p_unidad, '')), 20), '');
  nota   text := nullif(left(btrim(coalesce(p_nota, '')), 500), '');
  antes  jsonb;
  ahora  jsonb;
  ultimo public.material_movimientos;
begin
  m := public.material_tomar(p_material);
  if m.estado = 'anulado' then raise exception '%', public.material_no_admite(m.estado); end if;
  if cuanto is not null and cuanto < 0 then raise exception 'La cantidad no puede ser negativa.'; end if;
  if cuanto is not null and unidad is null then raise exception 'Falta la unidad de la cantidad.'; end if;
  -- Sin número no queda nada: ni la unidad ni la nota.
  if cuanto is null then unidad := null; nota := null; end if;
  if m.cantidad_final is not distinct from cuanto and m.cantidad_unidad is not distinct from unidad and m.cantidad_nota is not distinct from nota
     and (cuanto is null or m.cantidad_origen = 'mano') then
    return m;
  end if;
  antes := jsonb_build_object('cantidad', m.cantidad_final, 'unidad', m.cantidad_unidad, 'origen', m.cantidad_origen);
  select * into firma from public.material_firma(p_autor_id, p_autor_nombre);
  update public.materiales
     set cantidad_final = cuanto, cantidad_unidad = unidad, cantidad_nota = nota,
         cantidad_origen = case when cuanto is null then null else 'mano' end,
         cantidad_por = case when cuanto is null then null else firma.id end,
         cantidad_nombre = case when cuanto is null then null else firma.nombre end,
         cantidad_at = case when cuanto is null then null else now() end,
         cantidad_vale = case when cuanto is null then null else cantidad_vale end
   where id = m.id returning * into m;
  ahora := jsonb_build_object('cantidad', m.cantidad_final, 'unidad', m.cantidad_unidad, 'origen', m.cantidad_origen);
  -- Se guarda sola, mientras se escribe: primero el número, después la unidad,
  -- después la nota. Lo que la misma persona cambia de seguido es UNA línea de
  -- la historia —de dónde partió y en qué quedó— y no una por paso.
  select * into ultimo from public.material_movimientos where material_id = m.id order by id desc limit 1;
  if ultimo.que = 'cantidad' and ultimo.autor_id is not distinct from firma.id and ultimo.created_at > now() - interval '10 minutes'
     and ultimo.detalle is distinct from 'Vale la medida en el plano' and ultimo.detalle is distinct from 'Vale la escrita a mano' then
    update public.material_movimientos set a = ahora::text, detalle = nota where id = ultimo.id;
  else
    perform public.material_anota(m.id, 'cantidad', antes::text, ahora::text, nota, firma.id, firma.nombre);
  end if;
  return public.material_cuadrar(m.id, 'mano');
end;
$$;

-- Cuando hay las dos —la escrita a mano y la medida en el plano—, cuál es la
-- final. La otra no se borra: queda a la vista. Queda en la historia.
create or replace function public.material_cantidad_vale(p_material bigint, p_vale text, p_autor_id bigint default null, p_autor_nombre text default null)
  returns public.materiales
language plpgsql security definer set search_path = public
as $$
declare
  m     public.materiales;
  firma record;
  antes jsonb;
  ahora jsonb;
begin
  if p_vale is null or p_vale not in ('mano', 'plano') then raise exception 'No se entiende cuál de las dos vale.'; end if;
  m := public.material_tomar(p_material);
  if m.estado = 'anulado' then raise exception '%', public.material_no_admite(m.estado); end if;
  if m.cantidad_final is null or m.medido is null then
    raise exception 'Para elegir hacen falta las dos: la escrita a mano y la medida en el plano.';
  end if;
  if m.cantidad_vale is not distinct from p_vale then return m; end if;
  select * into firma from public.material_firma(p_autor_id, p_autor_nombre);
  antes := case when m.cantidad_vale = 'plano'
    then jsonb_build_object('cantidad', m.medido, 'unidad', m.medido_unidad, 'origen', 'plano')
    else jsonb_build_object('cantidad', m.cantidad_final, 'unidad', m.cantidad_unidad, 'origen', 'mano') end;
  update public.materiales set cantidad_vale = p_vale where id = m.id returning * into m;
  ahora := case when p_vale = 'plano'
    then jsonb_build_object('cantidad', m.medido, 'unidad', m.medido_unidad, 'origen', 'plano')
    else jsonb_build_object('cantidad', m.cantidad_final, 'unidad', m.cantidad_unidad, 'origen', 'mano') end;
  perform public.material_anota(m.id, 'cantidad', antes::text, ahora::text,
    case when p_vale = 'plano' then 'Vale la medida en el plano' else 'Vale la escrita a mano' end, firma.id, firma.nombre);
  return m;
end;
$$;

-- ── 7. Lo marcado sobre una versión anterior del plano ───────────────────────

-- Nada cambia solo cuando llega una versión nueva: lo marcado sigue donde se
-- marcó. Esto dice qué materiales están marcados sobre una versión que ya no
-- es la vigente de su plano, para avisarlo en la lista («marcado sobre la
-- rev. 1; ya hay rev. 2»). Corre con los permisos de quien la llama: de un
-- plano que su cargo no ve, no dice nada.
create or replace function public.material_marcas_viejas(p_leads bigint[])
  returns table (material_id bigint, documento_id bigint, codigo text, marcada text, vigente text, es_nueva boolean)
  language sql stable set search_path = public as $$
  select distinct mm.material_id, d.id, d.codigo, r.revision, v.revision, v.id > r.id
    from public.material_marcas mm
    join public.documentos d on d.id = mm.documento_id
    join public.documento_revisiones r on r.id = mm.revision_id
    join public.documento_revisiones v on v.id = d.revision_vigente_id
   where d.lead_id = any (p_leads) and mm.revision_id <> d.revision_vigente_id;
$$;

-- ── Las reglas ───────────────────────────────────────────────────────────────

-- Las ve quien ve el documento (por su cargo, 502). Nadie las escribe a mano:
-- solo las funciones de arriba.
alter table public.material_escalas enable row level security;
drop policy if exists "quien ve el plano" on public.material_escalas;
create policy "quien ve el plano" on public.material_escalas for select to authenticated
  using (exists (select 1 from public.documentos d where d.id = documento_id));

alter table public.material_marcas enable row level security;
drop policy if exists "quien ve el plano" on public.material_marcas;
create policy "quien ve el plano" on public.material_marcas for select to authenticated
  using (exists (select 1 from public.documentos d where d.id = documento_id));

revoke all on public.material_escalas, public.material_marcas from public, anon, authenticated;
grant select on public.material_escalas, public.material_marcas to authenticated;
grant select, insert, update, delete on public.material_escalas, public.material_marcas to service_role;
revoke all on sequence public.material_escalas_id_seq, public.material_marcas_id_seq from public, anon, authenticated;
grant usage, select on sequence public.material_escalas_id_seq, public.material_marcas_id_seq to service_role;

-- Las de adentro: no las llama la pantalla.
revoke all on function public.material_unidad_de(text) from public, anon, authenticated;
revoke all on function public.material_puntos(text, jsonb) from public, anon, authenticated;
revoke all on function public.material_medir(text, jsonb, numeric, numeric, numeric) from public, anon, authenticated;
revoke all on function public.material_largo(text, jsonb, numeric, numeric) from public, anon, authenticated;
revoke all on function public.material_cuadrar(bigint, text) from public, anon, authenticated;
revoke all on function public.material_hoja_de_a_uno(bigint, int) from public, anon, authenticated;
revoke all on function public.material_plano(bigint, bigint) from public, anon, authenticated;
revoke all on function public.material_marca_tomar(bigint) from public, anon, authenticated;
grant execute on function public.material_unidad_de(text) to service_role;
grant execute on function public.material_puntos(text, jsonb) to service_role;
grant execute on function public.material_medir(text, jsonb, numeric, numeric, numeric) to service_role;
grant execute on function public.material_largo(text, jsonb, numeric, numeric) to service_role;
grant execute on function public.material_cuadrar(bigint, text) to service_role;
grant execute on function public.material_hoja_de_a_uno(bigint, int) to service_role;
grant execute on function public.material_plano(bigint, bigint) to service_role;
grant execute on function public.material_marca_tomar(bigint) to service_role;

-- Las que llama la pantalla.
revoke all on function public.material_escala_poner(bigint, bigint, int, numeric, numeric, numeric, numeric, numeric, numeric, numeric, bigint, text) from public, anon;
revoke all on function public.material_marcar(bigint, bigint, bigint, int, text, jsonb, numeric, bigint, text, bigint, text) from public, anon;
revoke all on function public.material_marca_cambiar(bigint, jsonb, numeric, text, bigint, text) from public, anon;
revoke all on function public.material_marca_borrar(bigint, bigint, text) from public, anon;
revoke all on function public.material_cantidad(bigint, numeric, text, text, bigint, text) from public, anon;
revoke all on function public.material_cantidad_vale(bigint, text, bigint, text) from public, anon;
revoke all on function public.material_marcas_viejas(bigint[]) from public, anon;
grant execute on function public.material_escala_poner(bigint, bigint, int, numeric, numeric, numeric, numeric, numeric, numeric, numeric, bigint, text) to authenticated, service_role;
grant execute on function public.material_marcar(bigint, bigint, bigint, int, text, jsonb, numeric, bigint, text, bigint, text) to authenticated, service_role;
grant execute on function public.material_marca_cambiar(bigint, jsonb, numeric, text, bigint, text) to authenticated, service_role;
grant execute on function public.material_marca_borrar(bigint, bigint, text) to authenticated, service_role;
grant execute on function public.material_cantidad(bigint, numeric, text, text, bigint, text) to authenticated, service_role;
grant execute on function public.material_cantidad_vale(bigint, text, bigint, text) to authenticated, service_role;
grant execute on function public.material_marcas_viejas(bigint[]) to authenticated, service_role;

comment on table public.material_escalas is
  'La escala de cada hoja de un plano, para medir sobre él: las dos puntas de una medida conocida y cuánto mide de verdad. Una por hoja y por versión del documento; queda quién la puso y cuándo.';
comment on table public.material_marcas is
  'Dónde va cada material sobre el plano: una zona (m²), una pared con su alto (m²), una línea (m) o un punto (una unidad), con los puntos de 0 a 1 sobre la hoja. `descuenta_de` es un descuento de otra marca: una puerta, una ventana, un hueco. `medida` la calcula la base; vacía es sin medir.';
comment on column public.materiales.medido is 'Lo medido en el plano: la suma de sus marcas menos sus descuentos, en la unidad de `medido_unidad`. Lo pone la base. No pisa la cantidad escrita a mano (`cantidad_final`).';
comment on column public.materiales.cantidad_vale is 'Cuando hay las dos —la escrita a mano y la medida en el plano—, cuál es la final: mano o plano. Lo elige una persona.';
