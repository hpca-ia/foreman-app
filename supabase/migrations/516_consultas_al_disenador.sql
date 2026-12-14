-- 516 · Las consultas al diseñador (RFI).
--
-- Hernán, 12/12/2026: «Siguiente punto del prompt» —el 3: «Consultas al
-- diseñador (RFIs): pregunta, documento o rubro, responsable (puede ser
-- externo), plazo, respuesta oficial e impacto estimado en costo y plazo»—, y
-- «Ok» al diseño (docs/cde-diagnostico.md, punto 16).
--
-- Hoy la pregunta al diseñador sale por WhatsApp o por teléfono y la respuesta
-- se pierde. Acá cada pregunta tiene número, a quién se le hizo, para cuándo,
-- qué contestó y si cambia el costo o el plazo.
--
-- `consultas`             la consulta: su número corrido por proyecto
--                         (RBG-CON-001), el asunto y la pregunta, sobre qué
--                         documento o rubro, a quién, para cuándo, cómo está,
--                         la respuesta en vigencia y el impacto que anotó el
--                         equipo.
-- `consulta_mensajes`     lo que se dijo después de preguntar: el pedido de
--                         aclaración, la aclaración, la respuesta oficial y el
--                         volver a preguntar. Cada uno dice quién lo dijo, por
--                         dónde llegó y quién lo anotó.
-- `consulta_archivos`     las fotos y los archivos de la pregunta y de cada
--                         mensaje.
-- `consulta_movimientos`  la historia.
--
-- NADA SE CORRIGE NI SE BORRA. La pregunta queda como se envió: si falta algo,
-- se agrega una aclaración. La respuesta oficial tampoco se corrige: si cambia,
-- se da otra y la anterior queda a la vista. Una consulta que no va se anula,
-- con su motivo, y conserva su número.
--
-- LOS ESTADOS: abierta → respondida → cerrada. «Vencida» no es un estado: es
-- una abierta con la fecha pasada, y se calcula al mirar. Desde respondida se
-- puede volver a preguntar (vuelve a abierta, con fecha nueva); una cerrada se
-- reabre, con su motivo; una abierta o respondida se anula.
--
-- TODO SE ESCRIBE POR FUNCIONES, todo o nada: el equipo lee las cuatro tablas
-- pero no escribe en ellas. Así nadie corrige una pregunta ni una respuesta por
-- el costado, el número lo da la base contando TODAS las consultas del proyecto
-- —también las que quien pregunta no ve por su cargo—, y la historia la escribe
-- la misma función que hace el cambio. Por eso las funciones corren con permiso
-- propio (security definer), como `cde_espacio` (509), y cada una comprueba
-- primero que quien llama vea la consulta.
--
-- QUIÉN LA VE: la regla por cargo de la 502. La consulta sobre un documento la
-- ve quien ve ese documento; la que no nombra ninguno, todo el equipo. Quién
-- puede cerrar, anular o cambiar la fecha —quien preguntó o quien edita el
-- proyecto— lo cuida la pantalla, como en el resto del CDE.
--
-- QUIÉN FIRMA: desde la app, la persona de la sesión (`usuario_foreman`, 022),
-- no lo que diga la pantalla. Así «quién la anotó» es cierto.
--
-- EL IMPACTO lo escribe una persona: la base no calcula ni suma nada.
--
-- SIN DISPARADORES. Un respaldo que se restaura escribe las filas tal como
-- estaban (scripts/restaurar-respaldo.mjs): un control al insertar le cambiaría
-- el número o el estado a una consulta ya cerrada. Las formas que no pueden
-- darse quedan en los `check` de cada tabla.
--
-- El externo todavía no entra acá (eso es la entrega 2): no hay ninguna regla
-- para `anon`.
--
-- DE QUÉ OBSERVACIÓN SALIÓ (Hernán, 13/12/2026: «Consultas y observaciones son
-- distintos?? Podrían se rio mismo no?» —¿podrían ser lo mismo?—; y el 14/12,
-- de tres maneras dibujadas, «La A»). Consultas va adentro de Observaciones,
-- como una pestaña más de cada proyecto, y desde una observación se le
-- consulta al diseñador. La consulta guarda de cuál salió (`observacion_id`) y
-- su título copiado: así cada una muestra a la otra, y si la observación se
-- borra, la consulta sigue diciendo de dónde vino.
--
-- No cambia ninguna tabla de ADMIN: a `leads`, `usuarios` y `obra_rubros` solo
-- los lee, y del rubro guarda el número y el nombre copiados, sin atarlo. A
-- `obra_observaciones` la consulta queda unida, como ya lo están los planos
-- (migración 511): borrar una observación deja suelta a su consulta, y nada
-- más. No borra nada. Se puede correr más de una vez.

-- ── 1. Las tablas ────────────────────────────────────────────────────────────

create table if not exists public.consultas (
  id                   bigserial primary key,
  organizacion_id      bigint not null default public.organizacion_actual() references public.organizaciones(id),
  lead_id              bigint not null references public.leads(id) on delete cascade,
  numero               integer not null,
  codigo               text not null,
  asunto               text not null,
  pregunta             text not null,
  -- Sobre qué: un documento —con la revisión que estaba vigente ese día—, un
  -- rubro de la obra, los dos o ninguno. El código, el título, la revisión y el
  -- nombre del rubro se copian: la consulta sigue diciendo sobre qué se
  -- preguntó aunque después cambien.
  documento_id         bigint references public.documentos(id) on delete set null,
  revision_id          bigint references public.documento_revisiones(id) on delete set null,
  documento_codigo     text,
  documento_titulo     text,
  documento_revision   text,
  obra_rubro_id        bigint,
  rubro_numero         text,
  rubro_nombre         text,
  -- A quién: alguien del equipo, un externo con enlace en el proyecto, u otra
  -- persona, de la que queda el nombre.
  responsable_id       bigint,
  acceso_id            bigint references public.documento_accesos(id) on delete set null,
  responsable_nombre   text not null,
  responsable_empresa  text,
  -- Para cuándo.
  fecha_limite         date not null,
  -- Cómo está.
  estado               text not null default 'abierta',
  -- A quien se le preguntó pidió una aclaración y todavía no se la dieron:
  -- mientras tanto, la consulta la tiene quien preguntó.
  aclaracion_pendiente boolean not null default false,
  -- La respuesta en vigencia: un mensaje de esta consulta. Sin atar: un
  -- respaldo escribe tabla por tabla, y dos tablas atadas entre sí no entran.
  respuesta_id         bigint,
  -- Cuándo dejó de esperar respuesta: con eso se sabe si llegó a tiempo. Si
  -- después la respuesta se reemplaza por otra, no cambia; si se vuelve a
  -- preguntar, se vacía.
  respondida_at        timestamptz,
  -- El impacto, anotado por el equipo: no, sí o todavía no se sabe; con sí, el
  -- monto o los días estimados, de más (positivo) o de menos (negativo).
  costo                text not null default 'no_se_sabe',
  costo_monto          numeric(14, 2),
  plazo                text not null default 'no_se_sabe',
  plazo_dias           integer,
  impacto_nota         text,
  impacto_por          bigint,
  impacto_nombre       text,
  impacto_at           timestamptz,
  creado_por           bigint,
  creado_nombre        text,
  created_at           timestamptz not null default now(),
  cerrada_por          bigint,
  cerrada_nombre       text,
  cerrada_at           timestamptz,
  anulada_por          bigint,
  anulada_nombre       text,
  anulada_at           timestamptz,
  anulada_motivo       text,
  unique (lead_id, numero)
);
-- De qué observación de obra salió, si salió de una. Atada con «set null»:
-- una observación se puede borrar, y la consulta queda con el título copiado.
alter table public.consultas add column if not exists observacion_id bigint references public.obra_observaciones(id) on delete set null;
alter table public.consultas add column if not exists observacion_titulo text;

create index if not exists consultas_del_proyecto on public.consultas (lead_id, created_at desc);
create index if not exists consultas_de_la_observacion on public.consultas (observacion_id) where observacion_id is not null;
create index if not exists consultas_del_documento on public.consultas (documento_id) where documento_id is not null;
create index if not exists consultas_de_quien_responde on public.consultas (responsable_id) where estado = 'abierta';
create index if not exists consultas_de_quien_pregunto on public.consultas (creado_por) where estado in ('abierta', 'respondida');

alter table public.consultas drop constraint if exists consultas_numero;
alter table public.consultas add constraint consultas_numero check (numero > 0);
alter table public.consultas drop constraint if exists consultas_textos;
alter table public.consultas add constraint consultas_textos check (
  length(btrim(asunto)) between 1 and 200
  and length(btrim(pregunta)) between 1 and 6000
  and length(btrim(responsable_nombre)) between 1 and 200
  and (anulada_motivo is null or length(anulada_motivo) <= 1000)
  and (impacto_nota is null or length(impacto_nota) <= 1000)
  and (observacion_titulo is null or length(observacion_titulo) <= 300));
-- Una sola persona.
alter table public.consultas drop constraint if exists consultas_a_quien;
alter table public.consultas add constraint consultas_a_quien check (responsable_id is null or acceso_id is null);
-- Abierta no tiene respuesta en vigencia; respondida y cerrada, sí; anulada
-- dice por qué.
alter table public.consultas drop constraint if exists consultas_estado;
alter table public.consultas add constraint consultas_estado check (
  case estado when 'abierta'    then respuesta_id is null and cerrada_at is null and anulada_at is null
              when 'respondida' then respuesta_id is not null and cerrada_at is null and anulada_at is null and not aclaracion_pendiente
              when 'cerrada'    then respuesta_id is not null and cerrada_at is not null and anulada_at is null and not aclaracion_pendiente
              when 'anulada'    then anulada_at is not null and length(btrim(coalesce(anulada_motivo, ''))) > 0
              else false end);
-- Un monto o unos días solo acompañan a un «sí», y nunca son cero.
alter table public.consultas drop constraint if exists consultas_impacto;
alter table public.consultas add constraint consultas_impacto check (
  costo in ('no', 'si', 'no_se_sabe') and plazo in ('no', 'si', 'no_se_sabe')
  and (costo_monto is null or (costo = 'si' and costo_monto <> 0))
  and (plazo_dias is null or (plazo = 'si' and plazo_dias <> 0)));

create table if not exists public.consulta_mensajes (
  id              bigserial primary key,
  organizacion_id bigint not null default public.organizacion_actual() references public.organizaciones(id),
  consulta_id     bigint not null references public.consultas(id) on delete cascade,
  tipo            text not null,
  texto           text not null,
  -- Quién lo dijo y por dónde llegó. «foreman»: lo escribió acá la misma
  -- persona. Si llegó por otro lado, queda quién lo dijo y quién lo anotó.
  de_nombre       text not null,
  de_empresa      text,
  por_donde       text not null default 'foreman',
  anotado_por     bigint,
  anotado_nombre  text,
  created_at      timestamptz not null default now()
);
create index if not exists consulta_mensajes_de_la_consulta on public.consulta_mensajes (consulta_id, created_at);

alter table public.consulta_mensajes drop constraint if exists consulta_mensajes_forma;
alter table public.consulta_mensajes add constraint consulta_mensajes_forma check (
  tipo in ('pide_aclaracion', 'aclaracion', 'respuesta', 'repregunta')
  and por_donde in ('foreman', 'whatsapp', 'telefono', 'correo', 'obra', 'reunion', 'otro')
  and length(btrim(texto)) between 1 and 6000
  and length(btrim(de_nombre)) between 1 and 200);

create table if not exists public.consulta_archivos (
  id              bigserial primary key,
  organizacion_id bigint not null default public.organizacion_actual() references public.organizaciones(id),
  consulta_id     bigint not null references public.consultas(id) on delete cascade,
  -- De qué mensaje es; vacío: de la pregunta.
  mensaje_id      bigint references public.consulta_mensajes(id) on delete cascade,
  storage_path    text not null unique,
  nombre          text not null,
  tipo            text,
  tamano          bigint,
  subido_por      bigint,
  subido_nombre   text,
  created_at      timestamptz not null default now()
);
create index if not exists consulta_archivos_de_la_consulta on public.consulta_archivos (consulta_id);

create table if not exists public.consulta_movimientos (
  id              bigserial primary key,
  organizacion_id bigint not null default public.organizacion_actual() references public.organizaciones(id),
  consulta_id     bigint not null references public.consultas(id) on delete cascade,
  que             text not null,
  de              text,
  a               text,
  detalle         text,
  autor_id        bigint,
  autor_nombre    text,
  created_at      timestamptz not null default now()
);
create index if not exists consulta_movimientos_de_la_consulta on public.consulta_movimientos (consulta_id, created_at);

alter table public.consulta_movimientos drop constraint if exists consulta_movimientos_que;
alter table public.consulta_movimientos add constraint consulta_movimientos_que check (
  que in ('creada', 'pide_aclaracion', 'aclaracion', 'respuesta', 'repregunta', 'cerrada', 'reabierta', 'anulada',
          'fecha', 'responsable', 'impacto', 'aviso'));

-- ── 2. Quién llama, quién firma y qué ve ─────────────────────────────────────

-- ¿Quien llama es una persona del equipo, desde la app? El servidor —que en la
-- entrega 2 anota lo que responde un externo— no lo es.
create or replace function public.consulta_desde_la_app() returns boolean
  language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') = 'authenticated';
$$;

-- Quién firma: desde la app, la persona de la sesión, con su nombre de la
-- lista del equipo; si no, lo que diga quien llama.
create or replace function public.consulta_firma(p_autor_id bigint, p_autor_nombre text, out id bigint, out nombre text)
  language sql stable security definer set search_path = public as $$
  select coalesce(u.id, p_autor_id), coalesce(u.nombre, nullif(btrim(coalesce(p_autor_nombre, '')), ''))
    from (select 1) uno
    left join public.usuarios u on public.consulta_desde_la_app() and u.id = public.usuario_foreman();
$$;

-- ¿Quien llama ve una consulta sobre este documento? La regla por cargo de la
-- 502; sin documento, todo el equipo; el servidor, siempre.
create or replace function public.consulta_la_ve(p_documento bigint) returns boolean
  language sql stable security definer set search_path = public as $$
  select p_documento is null
      or not public.consulta_desde_la_app()
      or exists (select 1 from public.documentos d where d.id = p_documento and public.cde_ve(d.cargos));
$$;

-- La consulta, tomada para cambiarla: con candado —dos personas a la vez pasan
-- de a una— y solo si quien llama la ve. A quien no la ve se le dice lo mismo
-- que si no existiera.
create or replace function public.consulta_tomar(p_consulta bigint) returns public.consultas
  language plpgsql security definer set search_path = public as $$
declare
  c public.consultas;
begin
  select * into c from public.consultas x where x.id = p_consulta for update;
  if not found or not public.consulta_la_ve(c.documento_id) then
    raise exception 'No se encontró la consulta.';
  end if;
  return c;
end;
$$;

-- A quién se le pregunta, comprobado: alguien del equipo que sigue activo, un
-- externo con enlace en ese proyecto, u otra persona por su nombre.
create or replace function public.consulta_a_quien(p_lead_id bigint, p_responsable_id bigint, p_acceso_id bigint, p_nombre text, p_empresa text,
  out o_responsable_id bigint, out o_acceso_id bigint, out o_nombre text, out o_empresa text)
  language plpgsql stable security definer set search_path = public as $$
begin
  if p_responsable_id is not null and p_acceso_id is not null then
    raise exception 'La consulta se le hace a una sola persona.';
  end if;
  if p_responsable_id is not null then
    select u.id, u.nombre into o_responsable_id, o_nombre from public.usuarios u where u.id = p_responsable_id and u.activo is not false;
    if not found then raise exception 'Esa persona ya no está en el equipo.'; end if;
  elsif p_acceso_id is not null then
    select a.id, a.nombre, nullif(btrim(coalesce(a.empresa, '')), '') into o_acceso_id, o_nombre, o_empresa
      from public.documento_accesos a where a.id = p_acceso_id and a.lead_id = p_lead_id;
    if not found then raise exception 'Ese externo no tiene enlace en este proyecto.'; end if;
  else
    o_nombre := nullif(btrim(coalesce(p_nombre, '')), '');
    o_empresa := nullif(btrim(coalesce(p_empresa, '')), '');
  end if;
  if o_nombre is null then raise exception 'Falta a quién se le pregunta.'; end if;
end;
$$;

-- La historia: una línea por cada cosa que pasó.
create or replace function public.consulta_anota(p_consulta bigint, p_que text, p_de text, p_a text, p_detalle text, p_autor_id bigint, p_autor_nombre text)
  returns void language sql security definer set search_path = public as $$
  insert into public.consulta_movimientos (consulta_id, que, de, a, detalle, autor_id, autor_nombre)
  values (p_consulta, p_que, p_de, p_a, nullif(btrim(coalesce(p_detalle, '')), ''), p_autor_id, p_autor_nombre);
$$;

-- Por qué una consulta en ese estado no admite lo que se le pide.
create or replace function public.consulta_no_admite(p_estado text) returns text
  language sql immutable as $$
  select case p_estado
    when 'anulada'    then 'La consulta está anulada.'
    when 'cerrada'    then 'La consulta está cerrada: para seguir, primero se reabre.'
    when 'respondida' then 'La consulta ya tiene respuesta: si algo no quedó claro, se vuelve a preguntar.'
    else 'La consulta todavía no tiene respuesta.' end;
$$;

-- Un mensaje nuevo. Si llegó por otro lado, queda quién lo dijo —si no se
-- aclara, a quien se le preguntó—; si se escribió acá, lo dijo quien firma.
create or replace function public.consulta_mensaje_nuevo(c public.consultas, p_tipo text, p_texto text, p_de_nombre text, p_de_empresa text,
  p_por_donde text, p_firma_id bigint, p_firma_nombre text)
  returns public.consulta_mensajes language plpgsql security definer set search_path = public as $$
declare
  m     public.consulta_mensajes;
  por   text := coalesce(nullif(btrim(coalesce(p_por_donde, '')), ''), 'foreman');
  quien text := nullif(btrim(coalesce(p_de_nombre, '')), '');
  donde text := nullif(btrim(coalesce(p_de_empresa, '')), '');
begin
  if length(btrim(coalesce(p_texto, ''))) = 0 then raise exception 'Falta el texto.'; end if;
  if por = 'foreman' then
    quien := coalesce(p_firma_nombre, quien, 'Alguien del equipo');
    donde := null;
  elsif quien is null then
    quien := c.responsable_nombre;
    donde := c.responsable_empresa;
  end if;
  insert into public.consulta_mensajes (consulta_id, tipo, texto, de_nombre, de_empresa, por_donde, anotado_por, anotado_nombre)
  values (c.id, p_tipo, btrim(p_texto), quien, donde, por, p_firma_id, p_firma_nombre)
  returning * into m;
  return m;
end;
$$;

-- ── 3. Preguntar ─────────────────────────────────────────────────────────────

-- Antes de que la consulta supiera de qué observación salió, esta función tenía
-- un dato menos. Dos con el mismo nombre confunden a quien llama: la vieja se va.
drop function if exists public.consulta_nueva(bigint, text, text, date, bigint, bigint, bigint, bigint, text, text, bigint, text);

create or replace function public.consulta_nueva(
  p_lead_id             bigint,
  p_asunto              text,
  p_pregunta            text,
  p_fecha_limite        date,
  p_documento_id        bigint default null,
  p_obra_rubro_id       bigint default null,
  p_responsable_id      bigint default null,
  p_acceso_id           bigint default null,
  p_responsable_nombre  text   default null,
  p_responsable_empresa text   default null,
  p_autor_id            bigint default null,
  p_autor_nombre        text   default null,
  p_observacion_id      bigint default null
) returns public.consultas
language plpgsql security definer set search_path = public
as $$
declare
  c          public.consultas;
  firma      record;
  quien      record;
  la_sigla   text;
  n          integer;
  d_codigo   text;
  d_titulo   text;
  d_rev_id   bigint;
  d_revision text;
  r_numero   text;
  r_nombre   text;
  o_titulo   text;
begin
  if length(btrim(coalesce(p_asunto, ''))) = 0 then raise exception 'Falta el asunto de la consulta.'; end if;
  if length(btrim(coalesce(p_pregunta, ''))) = 0 then raise exception 'Falta la pregunta.'; end if;
  if p_fecha_limite is null then raise exception 'Falta para cuándo se necesita la respuesta.'; end if;
  if not exists (select 1 from public.leads l where l.id = p_lead_id) then raise exception 'No se encontró el proyecto.'; end if;
  select * into firma from public.consulta_firma(p_autor_id, p_autor_nombre);

  -- Sobre qué. Nadie pregunta sobre un documento que no ve.
  if p_documento_id is not null then
    select d.codigo, d.titulo, d.revision_vigente_id, r.revision into d_codigo, d_titulo, d_rev_id, d_revision
      from public.documentos d
      left join public.documento_revisiones r on r.id = d.revision_vigente_id
     where d.id = p_documento_id and d.lead_id = p_lead_id;
    if not found or not public.consulta_la_ve(p_documento_id) then
      raise exception 'Ese documento no es de este proyecto.';
    end if;
  end if;
  if p_obra_rubro_id is not null then
    select nullif(btrim(coalesce(r.numero::text, '')), ''), left(btrim(coalesce(r.descripcion, '')), 300) into r_numero, r_nombre
      from public.obra_rubros r
      join public.leads l on l.obra_id = r.obra_id
     where r.id = p_obra_rubro_id and l.id = p_lead_id;
    if not found then raise exception 'Ese rubro no es de la obra de este proyecto.'; end if;
  end if;
  -- De qué observación sale: tiene que ser de este mismo proyecto.
  if p_observacion_id is not null then
    select left(btrim(coalesce(o.titulo, '')), 300) into o_titulo
      from public.obra_observaciones o
     where o.id = p_observacion_id and o.lead_id = p_lead_id;
    if not found then raise exception 'Esa observación no es de este proyecto.'; end if;
  end if;

  select * into quien from public.consulta_a_quien(p_lead_id, p_responsable_id, p_acceso_id, p_responsable_nombre, p_responsable_empresa);

  -- Una consulta por vez en cada proyecto: así el número no se repite ni saltea.
  perform pg_advisory_xact_lock(hashtext('consultas'), p_lead_id::integer);
  select coalesce(max(x.numero), 0) + 1 into n from public.consultas x where x.lead_id = p_lead_id;
  select p.sigla into la_sigla from public.documento_proyectos p where p.lead_id = p_lead_id;

  insert into public.consultas
    (lead_id, numero, codigo, asunto, pregunta, documento_id, revision_id, documento_codigo, documento_titulo, documento_revision,
     obra_rubro_id, rubro_numero, rubro_nombre, observacion_id, observacion_titulo,
     responsable_id, acceso_id, responsable_nombre, responsable_empresa,
     fecha_limite, creado_por, creado_nombre)
  values
    (p_lead_id, n, coalesce(nullif(btrim(coalesce(la_sigla, '')), ''), 'PR' || p_lead_id) || '-CON-' || lpad(n::text, 3, '0'),
     btrim(p_asunto), btrim(p_pregunta), p_documento_id, d_rev_id, d_codigo, d_titulo, d_revision,
     p_obra_rubro_id, r_numero, r_nombre, p_observacion_id, nullif(o_titulo, ''),
     quien.o_responsable_id, quien.o_acceso_id, quien.o_nombre, quien.o_empresa,
     p_fecha_limite, firma.id, firma.nombre)
  returning * into c;

  perform public.consulta_anota(c.id, 'creada', null, c.responsable_nombre, to_char(c.fecha_limite, 'YYYY-MM-DD'), firma.id, firma.nombre);
  return c;
end;
$$;

-- ── 4. Aclarar, responder y volver a preguntar ───────────────────────────────

-- Antes de responder: a quien se le preguntó pide una aclaración (`p_pide`), o
-- quien preguntó la da. No cierra nada; solo dice quién tiene la consulta.
create or replace function public.consulta_aclarar(
  p_consulta     bigint,
  p_texto        text,
  p_pide         boolean default false,
  p_de_nombre    text    default null,
  p_de_empresa   text    default null,
  p_por_donde    text    default 'foreman',
  p_autor_id     bigint  default null,
  p_autor_nombre text    default null
) returns public.consulta_mensajes
language plpgsql security definer set search_path = public
as $$
declare
  c     public.consultas;
  m     public.consulta_mensajes;
  firma record;
begin
  c := public.consulta_tomar(p_consulta);
  if c.estado <> 'abierta' then raise exception '%', public.consulta_no_admite(c.estado); end if;
  select * into firma from public.consulta_firma(p_autor_id, p_autor_nombre);
  m := public.consulta_mensaje_nuevo(c, case when coalesce(p_pide, false) then 'pide_aclaracion' else 'aclaracion' end,
                                     p_texto, p_de_nombre, p_de_empresa, p_por_donde, firma.id, firma.nombre);
  update public.consultas set aclaracion_pendiente = coalesce(p_pide, false) where id = c.id;
  perform public.consulta_anota(c.id, m.tipo, null, m.de_nombre, m.por_donde, firma.id, firma.nombre);
  return m;
end;
$$;

-- La respuesta oficial. La da a quien se le preguntó, o la anota alguien del
-- proyecto cuando llegó por otro lado. Sobre una ya respondida, reemplaza a la
-- anterior, que queda a la vista.
create or replace function public.consulta_responder(
  p_consulta     bigint,
  p_texto        text,
  p_de_nombre    text   default null,
  p_de_empresa   text   default null,
  p_por_donde    text   default 'foreman',
  p_autor_id     bigint default null,
  p_autor_nombre text   default null
) returns public.consulta_mensajes
language plpgsql security definer set search_path = public
as $$
declare
  c     public.consultas;
  m     public.consulta_mensajes;
  firma record;
begin
  c := public.consulta_tomar(p_consulta);
  if c.estado not in ('abierta', 'respondida') then raise exception '%', public.consulta_no_admite(c.estado); end if;
  select * into firma from public.consulta_firma(p_autor_id, p_autor_nombre);
  m := public.consulta_mensaje_nuevo(c, 'respuesta', p_texto, p_de_nombre, p_de_empresa, p_por_donde, firma.id, firma.nombre);
  update public.consultas
     set estado = 'respondida', respuesta_id = m.id, respondida_at = coalesce(respondida_at, now()), aclaracion_pendiente = false
   where id = c.id;
  perform public.consulta_anota(c.id, 'respuesta', c.estado, m.de_nombre, m.por_donde, firma.id, firma.nombre);
  return m;
end;
$$;

-- La respuesta no alcanzó: vuelve a abierta, con lo que falta y fecha nueva.
create or replace function public.consulta_volver_a_preguntar(
  p_consulta     bigint,
  p_texto        text,
  p_fecha_limite date,
  p_autor_id     bigint default null,
  p_autor_nombre text   default null
) returns public.consulta_mensajes
language plpgsql security definer set search_path = public
as $$
declare
  c     public.consultas;
  m     public.consulta_mensajes;
  firma record;
begin
  c := public.consulta_tomar(p_consulta);
  if c.estado <> 'respondida' then raise exception '%', public.consulta_no_admite(c.estado); end if;
  if p_fecha_limite is null then raise exception 'Falta para cuándo se necesita la respuesta.'; end if;
  select * into firma from public.consulta_firma(p_autor_id, p_autor_nombre);
  m := public.consulta_mensaje_nuevo(c, 'repregunta', p_texto, null, null, 'foreman', firma.id, firma.nombre);
  update public.consultas
     set estado = 'abierta', respuesta_id = null, respondida_at = null, aclaracion_pendiente = false, fecha_limite = p_fecha_limite
   where id = c.id;
  perform public.consulta_anota(c.id, 'repregunta', to_char(c.fecha_limite, 'YYYY-MM-DD'), to_char(p_fecha_limite, 'YYYY-MM-DD'), null, firma.id, firma.nombre);
  return m;
end;
$$;

-- ── 5. Cerrar, reabrir y anular ──────────────────────────────────────────────

create or replace function public.consulta_cerrar(p_consulta bigint, p_autor_id bigint default null, p_autor_nombre text default null)
returns public.consultas
language plpgsql security definer set search_path = public
as $$
declare
  c     public.consultas;
  firma record;
begin
  c := public.consulta_tomar(p_consulta);
  if c.estado <> 'respondida' then raise exception '%', public.consulta_no_admite(c.estado); end if;
  select * into firma from public.consulta_firma(p_autor_id, p_autor_nombre);
  update public.consultas set estado = 'cerrada', cerrada_por = firma.id, cerrada_nombre = firma.nombre, cerrada_at = now()
   where id = c.id returning * into c;
  perform public.consulta_anota(c.id, 'cerrada', null, null, null, firma.id, firma.nombre);
  return c;
end;
$$;

create or replace function public.consulta_reabrir(p_consulta bigint, p_motivo text, p_autor_id bigint default null, p_autor_nombre text default null)
returns public.consultas
language plpgsql security definer set search_path = public
as $$
declare
  c     public.consultas;
  firma record;
begin
  c := public.consulta_tomar(p_consulta);
  if c.estado <> 'cerrada' then raise exception 'Solo se reabre una consulta cerrada.'; end if;
  if length(btrim(coalesce(p_motivo, ''))) = 0 then raise exception 'Falta por qué se reabre.'; end if;
  select * into firma from public.consulta_firma(p_autor_id, p_autor_nombre);
  update public.consultas set estado = 'respondida', cerrada_por = null, cerrada_nombre = null, cerrada_at = null
   where id = c.id returning * into c;
  perform public.consulta_anota(c.id, 'reabierta', null, null, left(btrim(p_motivo), 1000), firma.id, firma.nombre);
  return c;
end;
$$;

create or replace function public.consulta_anular(p_consulta bigint, p_motivo text, p_autor_id bigint default null, p_autor_nombre text default null)
returns public.consultas
language plpgsql security definer set search_path = public
as $$
declare
  c      public.consultas;
  firma  record;
  estaba text;
begin
  c := public.consulta_tomar(p_consulta);
  if c.estado not in ('abierta', 'respondida') then raise exception '%', public.consulta_no_admite(c.estado); end if;
  if length(btrim(coalesce(p_motivo, ''))) = 0 then raise exception 'Falta por qué se anula.'; end if;
  estaba := c.estado;
  select * into firma from public.consulta_firma(p_autor_id, p_autor_nombre);
  update public.consultas
     set estado = 'anulada', aclaracion_pendiente = false,
         anulada_por = firma.id, anulada_nombre = firma.nombre, anulada_at = now(), anulada_motivo = left(btrim(p_motivo), 1000)
   where id = c.id returning * into c;
  perform public.consulta_anota(c.id, 'anulada', estaba, null, c.anulada_motivo, firma.id, firma.nombre);
  return c;
end;
$$;

-- ── 6. La fecha, a quién y el impacto ────────────────────────────────────────

create or replace function public.consulta_cambiar_fecha(p_consulta bigint, p_fecha_limite date, p_autor_id bigint default null, p_autor_nombre text default null)
returns public.consultas
language plpgsql security definer set search_path = public
as $$
declare
  c      public.consultas;
  firma  record;
  estaba date;
begin
  c := public.consulta_tomar(p_consulta);
  if c.estado <> 'abierta' then raise exception 'La fecha se cambia mientras la consulta está abierta.'; end if;
  if p_fecha_limite is null then raise exception 'Falta para cuándo se necesita la respuesta.'; end if;
  if p_fecha_limite = c.fecha_limite then return c; end if;
  estaba := c.fecha_limite;
  select * into firma from public.consulta_firma(p_autor_id, p_autor_nombre);
  update public.consultas set fecha_limite = p_fecha_limite where id = c.id returning * into c;
  perform public.consulta_anota(c.id, 'fecha', to_char(estaba, 'YYYY-MM-DD'), to_char(p_fecha_limite, 'YYYY-MM-DD'), null, firma.id, firma.nombre);
  return c;
end;
$$;

create or replace function public.consulta_cambiar_responsable(
  p_consulta            bigint,
  p_responsable_id      bigint default null,
  p_acceso_id           bigint default null,
  p_responsable_nombre  text   default null,
  p_responsable_empresa text   default null,
  p_autor_id            bigint default null,
  p_autor_nombre        text   default null
) returns public.consultas
language plpgsql security definer set search_path = public
as $$
declare
  c      public.consultas;
  firma  record;
  quien  record;
  estaba text;
begin
  c := public.consulta_tomar(p_consulta);
  if c.estado <> 'abierta' then raise exception 'A quién se le pregunta se cambia mientras la consulta está abierta.'; end if;
  select * into quien from public.consulta_a_quien(c.lead_id, p_responsable_id, p_acceso_id, p_responsable_nombre, p_responsable_empresa);
  if quien.o_responsable_id is not distinct from c.responsable_id and quien.o_acceso_id is not distinct from c.acceso_id
     and quien.o_nombre = c.responsable_nombre and quien.o_empresa is not distinct from c.responsable_empresa then
    return c;
  end if;
  estaba := c.responsable_nombre;
  select * into firma from public.consulta_firma(p_autor_id, p_autor_nombre);
  -- La aclaración que había pedido el de antes ya no espera a nadie.
  update public.consultas
     set responsable_id = quien.o_responsable_id, acceso_id = quien.o_acceso_id, responsable_nombre = quien.o_nombre,
         responsable_empresa = quien.o_empresa, aclaracion_pendiente = false
   where id = c.id returning * into c;
  perform public.consulta_anota(c.id, 'responsable', estaba, c.responsable_nombre, null, firma.id, firma.nombre);
  return c;
end;
$$;

-- El impacto, tal como lo escribe una persona al leer la respuesta. En la
-- historia quedan el antes y el después, como datos: la pantalla los dice.
create or replace function public.consulta_impacto(
  p_consulta     bigint,
  p_costo        text,
  p_costo_monto  numeric default null,
  p_plazo        text    default 'no_se_sabe',
  p_plazo_dias   integer default null,
  p_nota         text    default null,
  p_autor_id     bigint  default null,
  p_autor_nombre text    default null
) returns public.consultas
language plpgsql security definer set search_path = public
as $$
declare
  c      public.consultas;
  firma  record;
  monto  numeric(14, 2) := case when p_costo = 'si' then nullif(round(p_costo_monto, 2), 0) end;
  dias   integer := case when p_plazo = 'si' then nullif(p_plazo_dias, 0) end;
  nota   text := nullif(left(btrim(coalesce(p_nota, '')), 1000), '');
  antes  jsonb;
  ahora  jsonb;
  ultimo public.consulta_movimientos;
begin
  c := public.consulta_tomar(p_consulta);
  if c.estado not in ('respondida', 'cerrada') then
    raise exception '%', case when c.estado = 'anulada' then public.consulta_no_admite(c.estado)
                              else 'El impacto se anota cuando la consulta ya tiene respuesta.' end;
  end if;
  if p_costo is null or p_costo not in ('no', 'si', 'no_se_sabe') or p_plazo is null or p_plazo not in ('no', 'si', 'no_se_sabe') then
    raise exception 'El impacto se anota con no, sí o todavía no se sabe.';
  end if;
  if c.costo = p_costo and c.costo_monto is not distinct from monto and c.plazo = p_plazo and c.plazo_dias is not distinct from dias
     and c.impacto_nota is not distinct from nota then
    return c;
  end if;
  antes := jsonb_build_object('costo', c.costo, 'monto', c.costo_monto, 'plazo', c.plazo, 'dias', c.plazo_dias);
  select * into firma from public.consulta_firma(p_autor_id, p_autor_nombre);
  update public.consultas
     set costo = p_costo, costo_monto = monto, plazo = p_plazo, plazo_dias = dias, impacto_nota = nota,
         impacto_por = firma.id, impacto_nombre = firma.nombre, impacto_at = now()
   where id = c.id returning * into c;
  ahora := jsonb_build_object('costo', c.costo, 'monto', c.costo_monto, 'plazo', c.plazo, 'dias', c.plazo_dias);
  -- El impacto se guarda solo, mientras se escribe: primero «sí», después el
  -- monto, después la nota. Lo que la misma persona cambia de seguido es UNA
  -- línea de la historia —de dónde partió y en qué quedó— y no una por paso.
  -- Si en el medio pasó otra cosa (se cerró, respondió otro), es una línea nueva.
  select * into ultimo from public.consulta_movimientos where consulta_id = c.id order by id desc limit 1;
  if ultimo.que = 'impacto' and ultimo.autor_id is not distinct from firma.id and ultimo.created_at > now() - interval '10 minutes' then
    update public.consulta_movimientos set a = ahora::text, detalle = nota where id = ultimo.id;
  else
    perform public.consulta_anota(c.id, 'impacto', antes::text, ahora::text, nota, firma.id, firma.nombre);
  end if;
  return c;
end;
$$;

-- ── 7. Los archivos ──────────────────────────────────────────────────────────

-- Anota un archivo que ya se subió al depósito, en la carpeta de esa consulta.
-- A la pregunta se le agregan mientras nadie respondió; después, lo que falte
-- va con una aclaración o al volver a preguntar. Ninguno se quita.
create or replace function public.consulta_adjuntar(
  p_consulta     bigint,
  p_storage_path text,
  p_nombre       text,
  p_mensaje      bigint default null,
  p_tipo         text   default null,
  p_tamano       bigint default null,
  p_autor_id     bigint default null,
  p_autor_nombre text   default null
) returns public.consulta_archivos
language plpgsql security definer set search_path = public
as $$
declare
  c       public.consultas;
  a       public.consulta_archivos;
  firma   record;
  carpeta text;
begin
  c := public.consulta_tomar(p_consulta);
  if c.estado in ('cerrada', 'anulada') then raise exception '%', public.consulta_no_admite(c.estado); end if;
  carpeta := 'consultas/' || c.lead_id || '/' || c.id || '/';
  if p_storage_path is null or left(p_storage_path, length(carpeta)) <> carpeta or length(p_storage_path) = length(carpeta) then
    raise exception 'Ese archivo no está en la carpeta de esta consulta.';
  end if;
  if p_mensaje is null then
    if exists (select 1 from public.consulta_mensajes m where m.consulta_id = c.id and m.tipo = 'respuesta') then
      raise exception 'La pregunta ya tuvo respuesta: lo que falte va con una aclaración o al volver a preguntar.';
    end if;
  elsif not exists (select 1 from public.consulta_mensajes m where m.id = p_mensaje and m.consulta_id = c.id) then
    raise exception 'Ese mensaje no es de esta consulta.';
  end if;
  select * into firma from public.consulta_firma(p_autor_id, p_autor_nombre);
  insert into public.consulta_archivos (consulta_id, mensaje_id, storage_path, nombre, tipo, tamano, subido_por, subido_nombre)
  values (c.id, p_mensaje, p_storage_path, coalesce(nullif(left(btrim(coalesce(p_nombre, '')), 200), ''), 'archivo'),
          nullif(left(btrim(coalesce(p_tipo, '')), 100), ''), p_tamano, firma.id, firma.nombre)
  returning * into a;
  return a;
end;
$$;

-- ── Las reglas ───────────────────────────────────────────────────────────────
-- Leer, por cargo: la consulta sobre un documento la ve quien ve ese documento
-- —adentro de la regla, la consulta a `documentos` ya pasa por la de la 502—;
-- lo demás sigue a su consulta. Escribir, nadie desde la app: todo pasa por
-- las funciones de arriba.

alter table public.consultas enable row level security;
drop policy if exists "por cargo lee" on public.consultas;
create policy "por cargo lee" on public.consultas for select to authenticated
  using (documento_id is null or exists (select 1 from public.documentos d where d.id = documento_id));

alter table public.consulta_mensajes enable row level security;
drop policy if exists "por cargo lee" on public.consulta_mensajes;
create policy "por cargo lee" on public.consulta_mensajes for select to authenticated
  using (exists (select 1 from public.consultas c where c.id = consulta_id));

alter table public.consulta_archivos enable row level security;
drop policy if exists "por cargo lee" on public.consulta_archivos;
create policy "por cargo lee" on public.consulta_archivos for select to authenticated
  using (exists (select 1 from public.consultas c where c.id = consulta_id));

alter table public.consulta_movimientos enable row level security;
drop policy if exists "por cargo lee" on public.consulta_movimientos;
create policy "por cargo lee" on public.consulta_movimientos for select to authenticated
  using (exists (select 1 from public.consultas c where c.id = consulta_id));

-- Supabase le da todo a todos al crear una tabla: acá se saca y se deja solo
-- lo que va.
revoke all on public.consultas, public.consulta_mensajes, public.consulta_archivos, public.consulta_movimientos from public, anon, authenticated;
grant select on public.consultas, public.consulta_mensajes, public.consulta_archivos, public.consulta_movimientos to authenticated;
grant select, insert, update, delete on public.consultas, public.consulta_mensajes, public.consulta_archivos, public.consulta_movimientos to service_role;
revoke all on sequence public.consultas_id_seq, public.consulta_mensajes_id_seq, public.consulta_archivos_id_seq, public.consulta_movimientos_id_seq from public, anon, authenticated;
grant usage, select on sequence public.consultas_id_seq, public.consulta_mensajes_id_seq, public.consulta_archivos_id_seq, public.consulta_movimientos_id_seq to service_role;

-- Las de adentro: las usan las demás, nadie las llama desde afuera.
revoke all on function public.consulta_desde_la_app() from public, anon;
revoke all on function public.consulta_no_admite(text) from public, anon;
revoke all on function public.consulta_la_ve(bigint) from public, anon;
grant execute on function public.consulta_desde_la_app() to authenticated, service_role;
grant execute on function public.consulta_no_admite(text) to authenticated, service_role;
grant execute on function public.consulta_la_ve(bigint) to authenticated, service_role;
revoke all on function public.consulta_firma(bigint, text) from public, anon, authenticated;
revoke all on function public.consulta_tomar(bigint) from public, anon, authenticated;
revoke all on function public.consulta_a_quien(bigint, bigint, bigint, text, text) from public, anon, authenticated;
revoke all on function public.consulta_anota(bigint, text, text, text, text, bigint, text) from public, anon, authenticated;
revoke all on function public.consulta_mensaje_nuevo(public.consultas, text, text, text, text, text, bigint, text) from public, anon, authenticated;
grant execute on function public.consulta_firma(bigint, text) to service_role;
grant execute on function public.consulta_tomar(bigint) to service_role;
grant execute on function public.consulta_a_quien(bigint, bigint, bigint, text, text) to service_role;
grant execute on function public.consulta_anota(bigint, text, text, text, text, bigint, text) to service_role;
grant execute on function public.consulta_mensaje_nuevo(public.consultas, text, text, text, text, text, bigint, text) to service_role;

-- Las que llama la pantalla.
revoke all on function public.consulta_nueva(bigint, text, text, date, bigint, bigint, bigint, bigint, text, text, bigint, text, bigint) from public, anon;
revoke all on function public.consulta_aclarar(bigint, text, boolean, text, text, text, bigint, text) from public, anon;
revoke all on function public.consulta_responder(bigint, text, text, text, text, bigint, text) from public, anon;
revoke all on function public.consulta_volver_a_preguntar(bigint, text, date, bigint, text) from public, anon;
revoke all on function public.consulta_cerrar(bigint, bigint, text) from public, anon;
revoke all on function public.consulta_reabrir(bigint, text, bigint, text) from public, anon;
revoke all on function public.consulta_anular(bigint, text, bigint, text) from public, anon;
revoke all on function public.consulta_cambiar_fecha(bigint, date, bigint, text) from public, anon;
revoke all on function public.consulta_cambiar_responsable(bigint, bigint, bigint, text, text, bigint, text) from public, anon;
revoke all on function public.consulta_impacto(bigint, text, numeric, text, integer, text, bigint, text) from public, anon;
revoke all on function public.consulta_adjuntar(bigint, text, text, bigint, text, bigint, bigint, text) from public, anon;
grant execute on function public.consulta_nueva(bigint, text, text, date, bigint, bigint, bigint, bigint, text, text, bigint, text, bigint) to authenticated, service_role;
grant execute on function public.consulta_aclarar(bigint, text, boolean, text, text, text, bigint, text) to authenticated, service_role;
grant execute on function public.consulta_responder(bigint, text, text, text, text, bigint, text) to authenticated, service_role;
grant execute on function public.consulta_volver_a_preguntar(bigint, text, date, bigint, text) to authenticated, service_role;
grant execute on function public.consulta_cerrar(bigint, bigint, text) to authenticated, service_role;
grant execute on function public.consulta_reabrir(bigint, text, bigint, text) to authenticated, service_role;
grant execute on function public.consulta_anular(bigint, text, bigint, text) to authenticated, service_role;
grant execute on function public.consulta_cambiar_fecha(bigint, date, bigint, text) to authenticated, service_role;
grant execute on function public.consulta_cambiar_responsable(bigint, bigint, bigint, text, text, bigint, text) to authenticated, service_role;
grant execute on function public.consulta_impacto(bigint, text, numeric, text, integer, text, bigint, text) to authenticated, service_role;
grant execute on function public.consulta_adjuntar(bigint, text, text, bigint, text, bigint, bigint, text) to authenticated, service_role;

comment on table public.consultas is
  'Las consultas al diseñador (RFI) de cada proyecto, con su número corrido, a quién, para cuándo, la respuesta en vigencia y el impacto anotado por el equipo.';
comment on table public.consulta_mensajes is
  'Lo que se dijo en una consulta después de preguntar: pedido de aclaración, aclaración, respuesta oficial y volver a preguntar. No se cambia.';
comment on table public.consulta_archivos is 'Las fotos y los archivos de la pregunta y de cada mensaje de una consulta.';
comment on table public.consulta_movimientos is 'La historia de cada consulta. No se corrige: solo el impacto que una misma persona va guardando de seguido (diez minutos) queda en una sola línea, con de dónde partió y en qué quedó.';
