-- 520 · El punch list desde un documento, con NOVA, y el acuerdo de cada punto.
--
-- Hernán, 22/12/2026: «me envió un cliente unas observaciones del proyecto en
-- un pdf, yo tengo otro con las mías… me gustaría subir documentos, que NOVA
-- los organice y de ahí fechas y acuerdos las organizo manualmente… es para no
-- ingresar todo de manera manual». Y decidió: va en el punch list; es UNA sola
-- lista, sin dividir de quién es cada punto («los dos listados se pueden unir,
-- no es necesario que los dividas, igual son pedidos del cliente»); y el
-- cliente la ve entera («las dos debe ver el cliente»).
--
-- `entrega_documentos`  los documentos —PDF o fotos— que se subieron a una
--                       lista de entrega para que NOVA los lea. Cada uno es un
--                       archivo del proyecto (`proyecto_archivos`), con cuántas
--                       páginas tiene, cuándo lo leyó NOVA y qué páginas no
--                       pudo leer.
-- `entrega_leidos`      lo que NOVA leyó y todavía no es un punto: el borrador
--                       que se revisa. Cada fila dice de qué documento y de
--                       qué página salió; si estaba en dos documentos, queda
--                       una sola vez y guarda las dos procedencias, con las
--                       palabras de cada una, para poder separarlas. Al pasar
--                       a la lista queda anotado qué punto fue.
-- `entrega_puntos`      lo que un punto del punch list tiene además de la
--                       observación: el ACUERDO —lo que se quedó con el
--                       cliente sobre ese punto—, con quién lo escribió y
--                       cuándo, y de qué documento y página salió.
--
-- Los puntos siguen siendo observaciones (`obra_observaciones`, 062): la
-- fecha («para cuándo») y quién lo arregla son los que esa tabla ya tiene. Acá
-- no se le agrega ninguna columna.
--
-- Leer, el equipo. Escribir, nadie desde la app: todo pasa por las funciones
-- de abajo, que firman con la persona de la sesión (como en la 519).
--
-- No toca ninguna tabla existente. Se puede correr más de una vez.

-- ── 1. Las tablas ────────────────────────────────────────────────────────────

create table if not exists public.entrega_documentos (
  id               bigserial primary key,
  organizacion_id  bigint not null default public.organizacion_actual() references public.organizaciones(id),
  lead_id          bigint not null references public.leads(id) on delete cascade,
  recorrida_id     bigint not null references public.obra_recorridas(id) on delete cascade,
  -- El archivo, en `proyecto_archivos`. Mientras una lista lo use, no se borra
  -- desde los archivos del proyecto: cada punto dice de qué página salió. Se
  -- comprueba al terminar todo el cambio y no en el momento (como en la 519):
  -- así, si un día se borra el proyecto entero, se van juntos.
  archivo_id       bigint not null unique references public.proyecto_archivos(id) on delete no action deferrable initially deferred,
  nombre           text not null,
  paginas          integer not null,
  -- Cuándo lo leyó NOVA, con qué modelo y qué páginas no pudo leer.
  leido_at         timestamptz,
  leido_con        text,
  paginas_sin_leer integer[] not null default '{}',
  subido_por       bigint,
  subido_nombre    text,
  created_at       timestamptz not null default now()
);
create index if not exists entrega_documentos_de_la_lista on public.entrega_documentos (recorrida_id, id);

alter table public.entrega_documentos drop constraint if exists entrega_documentos_nombre;
alter table public.entrega_documentos add constraint entrega_documentos_nombre check (length(btrim(nombre)) between 1 and 300);
alter table public.entrega_documentos drop constraint if exists entrega_documentos_paginas;
alter table public.entrega_documentos add constraint entrega_documentos_paginas check (paginas between 1 and 500);

create table if not exists public.entrega_leidos (
  id              bigserial primary key,
  organizacion_id bigint not null default public.organizacion_actual() references public.organizaciones(id),
  lead_id         bigint not null references public.leads(id) on delete cascade,
  recorrida_id    bigint not null references public.obra_recorridas(id) on delete cascade,
  -- El orden del documento: así los puntos entran a la lista como venían.
  orden           integer not null default 0,
  titulo          text not null,
  detalle         text,
  -- El lugar, con las palabras del documento. Vacío si el documento no lo dice.
  ubicacion       text,
  -- De dónde salió: [{ documento_id, pagina, titulo, detalle, ubicacion, dudoso, duda }].
  -- Más de una procedencia si estaba en más de un documento.
  fuentes         jsonb not null,
  -- NOVA no está segura de haberlo leído bien, y por qué.
  dudoso          boolean not null default false,
  duda            text,
  -- Si pasa a la lista. Se desmarca lo que no es un punto.
  incluido        boolean not null default true,
  -- Si ya se comparó con los demás para no repetir uno que está en dos documentos.
  comparado       boolean not null default false,
  -- Cuando pasó a la lista: qué punto quedó, y quién lo pasó.
  observacion_id  bigint references public.obra_observaciones(id) on delete set null,
  pasado_at       timestamptz,
  pasado_por      bigint,
  pasado_nombre   text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists entrega_leidos_de_la_lista on public.entrega_leidos (recorrida_id, orden, id);

alter table public.entrega_leidos drop constraint if exists entrega_leidos_textos;
alter table public.entrega_leidos add constraint entrega_leidos_textos check (
  length(btrim(titulo)) between 1 and 500
  and (detalle is null or length(detalle) <= 4000)
  and (ubicacion is null or length(ubicacion) <= 200)
  and (duda is null or length(duda) <= 500));
alter table public.entrega_leidos drop constraint if exists entrega_leidos_fuentes;
alter table public.entrega_leidos add constraint entrega_leidos_fuentes check (
  jsonb_typeof(fuentes) = 'array' and jsonb_array_length(fuentes) between 1 and 20);

create table if not exists public.entrega_puntos (
  observacion_id  bigint primary key references public.obra_observaciones(id) on delete cascade,
  organizacion_id bigint not null default public.organizacion_actual() references public.organizaciones(id),
  -- Lo que se quedó con el cliente sobre este punto. Lo ve el cliente.
  acuerdo         text,
  acuerdo_por     bigint,
  acuerdo_nombre  text,
  acuerdo_at      timestamptz,
  -- De qué documento y de qué página salió: [{ documento_id, pagina }]. Vacío si se anotó a mano.
  fuentes         jsonb not null default '[]'::jsonb,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

alter table public.entrega_puntos drop constraint if exists entrega_puntos_acuerdo;
alter table public.entrega_puntos add constraint entrega_puntos_acuerdo check (acuerdo is null or length(btrim(acuerdo)) between 1 and 2000);
alter table public.entrega_puntos drop constraint if exists entrega_puntos_fuentes;
alter table public.entrega_puntos add constraint entrega_puntos_fuentes check (jsonb_typeof(fuentes) = 'array' and jsonb_array_length(fuentes) <= 20);

-- ── 2. Quién llama, quién firma y qué lista es ───────────────────────────────

-- ¿Quien llama es una persona del equipo, desde la app?
create or replace function public.entrega_desde_la_app() returns boolean
  language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') = 'authenticated';
$$;

-- Quién firma: desde la app, la persona de la sesión, con su nombre de la
-- lista del equipo, y NUNCA lo que diga la pantalla. Fuera de la app —el
-- servidor, una conexión directa—, lo que diga quien llama.
create or replace function public.entrega_firma(p_autor_id bigint, p_autor_nombre text, out id bigint, out nombre text)
  language plpgsql stable security definer set search_path = public as $$
declare
  yo bigint;
begin
  if public.entrega_desde_la_app() then
    yo := public.usuario_foreman();
    select u.id, u.nombre into id, nombre from public.usuarios u where u.id = yo and u.activo is not false;
    if not found then
      raise exception 'No se pudo saber quién sos por tu sesión: salí y volvé a entrar con tu PIN.';
    end if;
  else
    id := p_autor_id;
    nombre := nullif(btrim(coalesce(p_autor_nombre, '')), '');
  end if;
end;
$$;

-- La lista, tomada para cambiarla: con candado, así dos personas a la vez
-- pasan de a una. Tiene que ser una lista de entrega; y si se le van a sumar
-- puntos o documentos, tiene que estar abierta.
create or replace function public.entrega_lista(p_recorrida bigint, p_abierta boolean default false) returns public.obra_recorridas
  language plpgsql security definer set search_path = public as $$
declare
  r public.obra_recorridas;
begin
  select * into r from public.obra_recorridas x where x.id = p_recorrida for update;
  if not found then raise exception 'No se encontró esa lista.'; end if;
  if r.tipo is distinct from 'entrega' then raise exception 'Eso no es un punch list.'; end if;
  if p_abierta and r.cerrada_at is not null then
    raise exception 'La lista está cerrada: ya no recibe puntos. Para sumarle más, volvé a abrirla.';
  end if;
  return r;
end;
$$;

-- Lo leído, tomado para cambiarlo: solo mientras no pasó a la lista.
create or replace function public.entrega_leido_tomar(p_leido bigint) returns public.entrega_leidos
  language plpgsql security definer set search_path = public as $$
declare
  l public.entrega_leidos;
begin
  select * into l from public.entrega_leidos x where x.id = p_leido for update;
  if not found then raise exception 'Ese punto ya no está en el borrador.'; end if;
  if l.pasado_at is not null then raise exception 'Ese punto ya pasó a la lista: se cambia ahí.'; end if;
  return l;
end;
$$;

-- Un texto de lo leído: sin espacios de más, o nada.
create or replace function public.entrega_texto(p_texto text) returns text
  language sql immutable as $$
  select nullif(btrim(regexp_replace(coalesce(p_texto, ''), '\s+', ' ', 'g')), '');
$$;

-- ── 3. Los documentos ────────────────────────────────────────────────────────

-- Suma a la lista un archivo del proyecto —ya subido y anotado en
-- `proyecto_archivos`— para que NOVA lo lea.
create or replace function public.entrega_documento_sumar(
  p_recorrida    bigint,
  p_archivo_id   bigint,
  p_paginas      integer,
  p_autor_id     bigint default null,
  p_autor_nombre text   default null
) returns public.entrega_documentos
language plpgsql security definer set search_path = public
as $$
declare
  r     public.obra_recorridas;
  d     public.entrega_documentos;
  firma record;
  suyo  text;
begin
  r := public.entrega_lista(p_recorrida, true);
  select f.nombre into suyo from public.proyecto_archivos f where f.id = p_archivo_id and f.lead_id = r.lead_id;
  if not found then raise exception 'Ese archivo no es de este proyecto.'; end if;
  if exists (select 1 from public.entrega_documentos x where x.archivo_id = p_archivo_id) then
    raise exception 'Ese archivo ya está en una lista.';
  end if;
  if p_paginas is null or p_paginas < 1 then raise exception 'No se pudo contar las páginas del documento.'; end if;
  if p_paginas > 500 then raise exception 'El documento tiene más de 500 páginas: subilo en partes.'; end if;
  select * into firma from public.entrega_firma(p_autor_id, p_autor_nombre);
  insert into public.entrega_documentos (lead_id, recorrida_id, archivo_id, nombre, paginas, subido_por, subido_nombre)
  values (r.lead_id, r.id, p_archivo_id, left(coalesce(nullif(btrim(suyo), ''), 'documento'), 300), p_paginas, firma.id, firma.nombre)
  returning * into d;
  return d;
end;
$$;

-- Saca de la lista un documento que NOVA todavía no leyó (se subió el que no
-- era). Uno ya leído no se saca: sus puntos dicen de qué página salieron.
-- Devuelve el archivo, para que quien lo subió lo borre de los archivos.
create or replace function public.entrega_documento_quitar(p_documento bigint, p_autor_id bigint default null, p_autor_nombre text default null)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  d     public.entrega_documentos;
  r     public.obra_recorridas;
  firma record;
  lista bigint;
begin
  select x.recorrida_id into lista from public.entrega_documentos x where x.id = p_documento;
  if not found then raise exception 'Ese documento ya no está en la lista.'; end if;
  r := public.entrega_lista(lista, false);
  select * into d from public.entrega_documentos x where x.id = p_documento for update;
  if not found then raise exception 'Ese documento ya no está en la lista.'; end if;
  if d.leido_at is not null then
    raise exception 'NOVA ya leyó ese documento y sus puntos dicen de qué página salieron: no se quita.';
  end if;
  select * into firma from public.entrega_firma(p_autor_id, p_autor_nombre);
  delete from public.entrega_documentos where id = d.id;
  return d.archivo_id;
end;
$$;

-- ── 4. Lo que leyó NOVA ──────────────────────────────────────────────────────

-- Guarda lo que NOVA leyó de UN documento: cada observación, con su página, y
-- el documento queda leído. Todo o nada. La página tiene que existir en ese
-- documento: una que no existe no entra.
--   p_puntos: [{ titulo, detalle, ubicacion, pagina, dudoso, duda }]
create or replace function public.entrega_leido_guardar(
  p_documento    bigint,
  p_puntos       jsonb,
  p_modelo       text      default null,
  p_sin_leer     integer[] default null,
  p_autor_id     bigint    default null,
  p_autor_nombre text      default null
) returns integer
language plpgsql security definer set search_path = public
as $$
declare
  d      public.entrega_documentos;
  r      public.obra_recorridas;
  firma  record;
  punto  jsonb;
  i      integer;
  base   integer;
  n      integer := 0;
  t      text;
  det    text;
  lugar  text;
  duda_t text;
  pag    integer;
  dud    boolean;
  lista  bigint;
begin
  -- Primero la lista y después el documento, siempre en ese orden: así dos
  -- personas a la vez pasan de a una y no se traban.
  select x.recorrida_id into lista from public.entrega_documentos x where x.id = p_documento;
  if not found then raise exception 'Ese documento ya no está en la lista.'; end if;
  r := public.entrega_lista(lista, true);
  select * into d from public.entrega_documentos x where x.id = p_documento for update;
  if not found then raise exception 'Ese documento ya no está en la lista.'; end if;
  if d.leido_at is not null then raise exception 'Ese documento ya está leído.'; end if;
  if p_puntos is null or jsonb_typeof(p_puntos) <> 'array' or jsonb_array_length(p_puntos) = 0 then
    raise exception 'No hay nada leído para guardar.';
  end if;
  if jsonb_array_length(p_puntos) > 400 then raise exception 'Son demasiados puntos para un solo documento: subilo en partes.'; end if;
  if exists (select 1 from unnest(coalesce(p_sin_leer, '{}')) s where s is null or s < 1 or s > d.paginas) then
    raise exception 'Una de las páginas sin leer no existe en ese documento.';
  end if;
  select * into firma from public.entrega_firma(p_autor_id, p_autor_nombre);
  select coalesce(max(x.orden), 0) into base from public.entrega_leidos x where x.recorrida_id = d.recorrida_id;

  for punto, i in select e.value, e.ordinality::integer from jsonb_array_elements(p_puntos) with ordinality e loop
    t      := public.entrega_texto(punto ->> 'titulo');
    det    := nullif(btrim(coalesce(punto ->> 'detalle', '')), '');
    lugar  := public.entrega_texto(punto ->> 'ubicacion');
    duda_t := public.entrega_texto(punto ->> 'duda');
    dud    := coalesce(punto ->> 'dudoso', '') = 'true';
    pag    := case when coalesce(punto ->> 'pagina', '') ~ '^[0-9]{1,4}$' then (punto ->> 'pagina')::integer end;
    if t is null then raise exception 'Hay un punto sin texto: no se guardó nada.'; end if;
    if length(t) > 500 or length(coalesce(det, '')) > 4000 or length(coalesce(lugar, '')) > 200 or length(coalesce(duda_t, '')) > 500 then
      raise exception 'El texto de un punto es demasiado largo: no se guardó nada.';
    end if;
    if pag is not null and (pag < 1 or pag > d.paginas) then
      raise exception 'La página % no existe en «%»: no se guardó nada.', pag, d.nombre;
    end if;
    insert into public.entrega_leidos (lead_id, recorrida_id, orden, titulo, detalle, ubicacion, dudoso, duda, fuentes)
    values (d.lead_id, d.recorrida_id, base + i, t, det, lugar, dud, case when dud then duda_t end,
      jsonb_build_array(jsonb_build_object('documento_id', d.id, 'pagina', pag, 'titulo', t, 'detalle', det, 'ubicacion', lugar,
        'dudoso', dud, 'duda', case when dud then duda_t end)));
    n := n + 1;
  end loop;

  update public.entrega_documentos
     set leido_at = now(), leido_con = left(nullif(btrim(coalesce(p_modelo, '')), ''), 80),
         paginas_sin_leer = coalesce((select array_agg(distinct s order by s) from unnest(coalesce(p_sin_leer, '{}')) s), '{}')
   where id = d.id;
  return n;
end;
$$;

-- Corregir un punto del borrador: su texto, su lugar, si pasa a la lista.
-- Lo que no se manda (null) queda como estaba; el lugar y el detalle se vacían
-- con ''. Corregirlo, o decir que está bien (`p_revisado`), le saca la duda.
create or replace function public.entrega_leido_cambiar(
  p_leido        bigint,
  p_titulo       text    default null,
  p_ubicacion    text    default null,
  p_detalle      text    default null,
  p_incluido     boolean default null,
  p_revisado     boolean default null,
  p_autor_id     bigint  default null,
  p_autor_nombre text    default null
) returns public.entrega_leidos
language plpgsql security definer set search_path = public
as $$
declare
  l     public.entrega_leidos;
  firma record;
  t     text;
  toca  boolean := p_titulo is not null or p_ubicacion is not null or p_detalle is not null;
begin
  l := public.entrega_leido_tomar(p_leido);
  select * into firma from public.entrega_firma(p_autor_id, p_autor_nombre);
  if p_titulo is not null then
    t := public.entrega_texto(p_titulo);
    if t is null then raise exception 'El punto no puede quedar sin texto. Si no va, sacale la marca.'; end if;
    if length(t) > 500 then raise exception 'El texto es demasiado largo (500 letras como mucho): lo demás va en el detalle.'; end if;
  end if;
  if length(coalesce(p_ubicacion, '')) > 200 then raise exception 'El lugar es demasiado largo (200 letras como mucho).'; end if;
  if length(coalesce(p_detalle, '')) > 4000 then raise exception 'El detalle es demasiado largo (4.000 letras como mucho).'; end if;
  update public.entrega_leidos x
     set titulo     = coalesce(t, x.titulo),
         ubicacion  = case when p_ubicacion is null then x.ubicacion else public.entrega_texto(p_ubicacion) end,
         detalle    = case when p_detalle is null then x.detalle else nullif(btrim(p_detalle), '') end,
         incluido   = coalesce(p_incluido, x.incluido),
         dudoso     = case when toca or coalesce(p_revisado, false) then false else x.dudoso end,
         duda       = case when toca or coalesce(p_revisado, false) then null else x.duda end,
         updated_at = now()
   where x.id = l.id
  returning * into l;
  return l;
end;
$$;

-- Dos puntos del borrador que son el mismo, cada uno de un documento distinto:
-- queda uno solo, con las dos procedencias. Dos del MISMO documento no se
-- juntan: quien lo escribió los puso dos veces.
create or replace function public.entrega_leido_juntar(p_queda bigint, p_se_va bigint, p_autor_id bigint default null, p_autor_nombre text default null)
returns public.entrega_leidos
language plpgsql security definer set search_path = public
as $$
declare
  a     public.entrega_leidos;
  b     public.entrega_leidos;
  firma record;
begin
  if p_queda is null or p_se_va is null or p_queda = p_se_va then raise exception 'Hacen falta dos puntos distintos.'; end if;
  -- Siempre en el mismo orden, para que dos personas a la vez no se traben.
  if p_queda < p_se_va then
    a := public.entrega_leido_tomar(p_queda); b := public.entrega_leido_tomar(p_se_va);
  else
    b := public.entrega_leido_tomar(p_se_va); a := public.entrega_leido_tomar(p_queda);
  end if;
  if a.recorrida_id <> b.recorrida_id then raise exception 'Esos dos puntos no son de la misma lista.'; end if;
  if exists (select 1 from jsonb_array_elements(a.fuentes) x, jsonb_array_elements(b.fuentes) y
              where x ->> 'documento_id' = y ->> 'documento_id') then
    raise exception 'Los dos salieron del mismo documento: quedan como dos puntos.';
  end if;
  if jsonb_array_length(a.fuentes) + jsonb_array_length(b.fuentes) > 20 then raise exception 'Ese punto ya junta demasiados.'; end if;
  select * into firma from public.entrega_firma(p_autor_id, p_autor_nombre);
  update public.entrega_leidos x
     set fuentes = a.fuentes || b.fuentes,
         dudoso = a.dudoso or b.dudoso,
         duda = coalesce(a.duda, b.duda),
         incluido = a.incluido or b.incluido,
         orden = least(a.orden, b.orden),
         comparado = true,
         updated_at = now()
   where x.id = a.id
  returning * into a;
  delete from public.entrega_leidos where id = b.id;
  return a;
end;
$$;

-- Lo contrario: un punto que estaba en varios documentos vuelve a ser uno por
-- documento, cada uno con las palabras de su documento. El que queda conserva
-- lo que se le haya corregido.
create or replace function public.entrega_leido_separar(p_leido bigint, p_autor_id bigint default null, p_autor_nombre text default null)
returns setof public.entrega_leidos
language plpgsql security definer set search_path = public
as $$
declare
  l      public.entrega_leidos;
  firma  record;
  fuente jsonb;
  i      integer;
  t      text;
begin
  l := public.entrega_leido_tomar(p_leido);
  if jsonb_array_length(l.fuentes) < 2 then raise exception 'Ese punto salió de un solo documento.'; end if;
  select * into firma from public.entrega_firma(p_autor_id, p_autor_nombre);
  for fuente, i in select e.value, e.ordinality::integer from jsonb_array_elements(l.fuentes) with ordinality e loop
    if i = 1 then continue; end if;
    t := coalesce(public.entrega_texto(fuente ->> 'titulo'), l.titulo);
    return query
      insert into public.entrega_leidos (lead_id, recorrida_id, orden, titulo, detalle, ubicacion, dudoso, duda, incluido, comparado, fuentes)
      values (l.lead_id, l.recorrida_id, l.orden, left(t, 500), nullif(btrim(coalesce(fuente ->> 'detalle', '')), ''),
        public.entrega_texto(fuente ->> 'ubicacion'), coalesce(fuente ->> 'dudoso', '') = 'true',
        case when coalesce(fuente ->> 'dudoso', '') = 'true' then public.entrega_texto(fuente ->> 'duda') end,
        l.incluido, true, jsonb_build_array(fuente))
      returning *;
  end loop;
  return query
    update public.entrega_leidos x
       set fuentes = jsonb_build_array(l.fuentes -> 0), comparado = true, updated_at = now()
     where x.id = l.id
    returning *;
end;
$$;

-- Lo que quedó del borrador ya se comparó entre sí.
create or replace function public.entrega_leidos_comparados(p_recorrida bigint, p_autor_id bigint default null, p_autor_nombre text default null)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  r     public.obra_recorridas;
  firma record;
  n     integer;
begin
  r := public.entrega_lista(p_recorrida, false);
  select * into firma from public.entrega_firma(p_autor_id, p_autor_nombre);
  update public.entrega_leidos x set comparado = true where x.recorrida_id = r.id and x.pasado_at is null and not x.comparado;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Pasa a la lista lo marcado del borrador: cada uno queda como un punto, que
-- el cliente ve, con de qué documento y página salió. Todo o nada, y cada uno
-- una sola vez.
create or replace function public.entrega_leidos_pasar(p_recorrida bigint, p_autor_id bigint default null, p_autor_nombre text default null)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  r     public.obra_recorridas;
  l     public.entrega_leidos;
  firma record;
  o     bigint;
  obra  bigint;
  n     integer := 0;
begin
  r := public.entrega_lista(p_recorrida, true);
  select * into firma from public.entrega_firma(p_autor_id, p_autor_nombre);
  obra := coalesce(r.obra_id, (select x.obra_id from public.leads x where x.id = r.lead_id));
  for l in select * from public.entrega_leidos x
            where x.recorrida_id = r.id and x.pasado_at is null and x.incluido
            order by x.orden, x.id for update loop
    insert into public.obra_observaciones (lead_id, obra_id, recorrida_id, titulo, detalle, ubicacion, prioridad, origen, fecha_visto,
      visible_cliente, created_by, created_nombre)
    values (r.lead_id, obra, r.id, l.titulo, l.detalle, l.ubicacion, 'media', 'recorrida', r.fecha, true, firma.id, firma.nombre)
    returning id into o;
    insert into public.entrega_puntos (observacion_id, fuentes)
    values (o, (select coalesce(jsonb_agg(jsonb_build_object('documento_id', f -> 'documento_id', 'pagina', f -> 'pagina')), '[]'::jsonb)
                  from jsonb_array_elements(l.fuentes) f));
    update public.entrega_leidos x
       set observacion_id = o, pasado_at = now(), pasado_por = firma.id, pasado_nombre = firma.nombre, updated_at = now()
     where x.id = l.id;
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'No hay ningún punto marcado para pasar.'; end if;
  return n;
end;
$$;

-- Descarta lo que quedó en el borrador sin pasar. Un documento del que no
-- queda ningún punto —ni en el borrador ni en la lista— vuelve a estar sin
-- leer: se puede leer de nuevo, o sacar.
create or replace function public.entrega_leidos_descartar(p_recorrida bigint, p_autor_id bigint default null, p_autor_nombre text default null)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  r     public.obra_recorridas;
  firma record;
  n     integer;
begin
  r := public.entrega_lista(p_recorrida, false);
  select * into firma from public.entrega_firma(p_autor_id, p_autor_nombre);
  delete from public.entrega_leidos x where x.recorrida_id = r.id and x.pasado_at is null;
  get diagnostics n = row_count;
  update public.entrega_documentos d
     set leido_at = null, leido_con = null, paginas_sin_leer = '{}'
   where d.recorrida_id = r.id and d.leido_at is not null
     and not exists (select 1 from public.entrega_leidos x, jsonb_array_elements(x.fuentes) f
                      where x.recorrida_id = r.id and f ->> 'documento_id' = d.id::text);
  return n;
end;
$$;

-- ── 5. El acuerdo de cada punto ──────────────────────────────────────────────

-- Lo que se quedó con el cliente sobre un punto del punch list. Vacío lo
-- borra. Queda quién lo escribió y cuándo; si no cambió, no se vuelve a firmar.
create or replace function public.entrega_acordar(p_observacion bigint, p_acuerdo text, p_autor_id bigint default null, p_autor_nombre text default null)
returns public.entrega_puntos
language plpgsql security definer set search_path = public
as $$
declare
  p     public.entrega_puntos;
  firma record;
  texto text := nullif(btrim(coalesce(p_acuerdo, '')), '');
begin
  if not exists (select 1 from public.obra_observaciones o join public.obra_recorridas r on r.id = o.recorrida_id
                  where o.id = p_observacion and r.tipo = 'entrega') then
    raise exception 'El acuerdo es de los puntos de un punch list.';
  end if;
  if length(coalesce(texto, '')) > 2000 then raise exception 'El acuerdo es demasiado largo (2.000 letras como mucho).'; end if;
  select * into firma from public.entrega_firma(p_autor_id, p_autor_nombre);
  -- Borrar un acuerdo que nunca se escribió no deja nada anotado.
  if texto is null and not exists (select 1 from public.entrega_puntos x where x.observacion_id = p_observacion) then
    return null;
  end if;
  insert into public.entrega_puntos (observacion_id, acuerdo, acuerdo_por, acuerdo_nombre, acuerdo_at)
  values (p_observacion, texto, firma.id, firma.nombre, now())
  on conflict (observacion_id) do update
     set acuerdo = excluded.acuerdo, acuerdo_por = excluded.acuerdo_por, acuerdo_nombre = excluded.acuerdo_nombre,
         acuerdo_at = excluded.acuerdo_at, updated_at = now()
   where public.entrega_puntos.acuerdo is distinct from excluded.acuerdo;
  select * into p from public.entrega_puntos x where x.observacion_id = p_observacion;
  return p;
end;
$$;

-- ── Las reglas ───────────────────────────────────────────────────────────────
-- Leer, el equipo. Escribir, nadie desde la app: todo pasa por las funciones
-- de arriba.

alter table public.entrega_documentos enable row level security;
drop policy if exists "equipo foreman lee" on public.entrega_documentos;
create policy "equipo foreman lee" on public.entrega_documentos for select to authenticated using (true);

alter table public.entrega_leidos enable row level security;
drop policy if exists "equipo foreman lee" on public.entrega_leidos;
create policy "equipo foreman lee" on public.entrega_leidos for select to authenticated using (true);

alter table public.entrega_puntos enable row level security;
drop policy if exists "equipo foreman lee" on public.entrega_puntos;
create policy "equipo foreman lee" on public.entrega_puntos for select to authenticated using (true);

-- Supabase le da todo a todos al crear una tabla: acá se saca y se deja solo
-- lo que va.
revoke all on public.entrega_documentos, public.entrega_leidos, public.entrega_puntos from public, anon, authenticated;
grant select on public.entrega_documentos, public.entrega_leidos, public.entrega_puntos to authenticated;
grant select, insert, update, delete on public.entrega_documentos, public.entrega_leidos, public.entrega_puntos to service_role;
revoke all on sequence public.entrega_documentos_id_seq, public.entrega_leidos_id_seq from public, anon, authenticated;
grant usage, select on sequence public.entrega_documentos_id_seq, public.entrega_leidos_id_seq to service_role;

-- Las de adentro: las usan las demás, nadie las llama desde afuera.
revoke all on function public.entrega_desde_la_app() from public, anon;
revoke all on function public.entrega_texto(text) from public, anon;
grant execute on function public.entrega_desde_la_app() to authenticated, service_role;
grant execute on function public.entrega_texto(text) to authenticated, service_role;
revoke all on function public.entrega_firma(bigint, text) from public, anon, authenticated;
revoke all on function public.entrega_lista(bigint, boolean) from public, anon, authenticated;
revoke all on function public.entrega_leido_tomar(bigint) from public, anon, authenticated;
grant execute on function public.entrega_firma(bigint, text) to service_role;
grant execute on function public.entrega_lista(bigint, boolean) to service_role;
grant execute on function public.entrega_leido_tomar(bigint) to service_role;

-- Las que llama la pantalla.
revoke all on function public.entrega_documento_sumar(bigint, bigint, integer, bigint, text) from public, anon;
revoke all on function public.entrega_documento_quitar(bigint, bigint, text) from public, anon;
revoke all on function public.entrega_leido_guardar(bigint, jsonb, text, integer[], bigint, text) from public, anon;
revoke all on function public.entrega_leido_cambiar(bigint, text, text, text, boolean, boolean, bigint, text) from public, anon;
revoke all on function public.entrega_leido_juntar(bigint, bigint, bigint, text) from public, anon;
revoke all on function public.entrega_leido_separar(bigint, bigint, text) from public, anon;
revoke all on function public.entrega_leidos_comparados(bigint, bigint, text) from public, anon;
revoke all on function public.entrega_leidos_pasar(bigint, bigint, text) from public, anon;
revoke all on function public.entrega_leidos_descartar(bigint, bigint, text) from public, anon;
revoke all on function public.entrega_acordar(bigint, text, bigint, text) from public, anon;
grant execute on function public.entrega_documento_sumar(bigint, bigint, integer, bigint, text) to authenticated, service_role;
grant execute on function public.entrega_documento_quitar(bigint, bigint, text) to authenticated, service_role;
grant execute on function public.entrega_leido_guardar(bigint, jsonb, text, integer[], bigint, text) to authenticated, service_role;
grant execute on function public.entrega_leido_cambiar(bigint, text, text, text, boolean, boolean, bigint, text) to authenticated, service_role;
grant execute on function public.entrega_leido_juntar(bigint, bigint, bigint, text) to authenticated, service_role;
grant execute on function public.entrega_leido_separar(bigint, bigint, text) to authenticated, service_role;
grant execute on function public.entrega_leidos_comparados(bigint, bigint, text) to authenticated, service_role;
grant execute on function public.entrega_leidos_pasar(bigint, bigint, text) to authenticated, service_role;
grant execute on function public.entrega_leidos_descartar(bigint, bigint, text) to authenticated, service_role;
grant execute on function public.entrega_acordar(bigint, text, bigint, text) to authenticated, service_role;

comment on table public.entrega_documentos is
  'Los documentos —PDF o fotos— que se subieron a una lista de entrega (punch list) para que NOVA los lea. Cada uno es una fila de proyecto_archivos, con sus páginas, cuándo lo leyó NOVA y qué páginas no pudo leer.';
comment on table public.entrega_leidos is
  'Lo que NOVA leyó de los documentos de una lista de entrega y todavía no es un punto: el borrador que se revisa. Cada fila dice de qué documento y página salió; lo que estaba en dos documentos queda una sola vez, con las dos procedencias.';
comment on table public.entrega_puntos is
  'Lo que un punto del punch list tiene además de la observación: el acuerdo con el cliente (con quién lo escribió y cuándo) y de qué documento y página salió.';
