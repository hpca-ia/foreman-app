-- 517 · Al unir dos proyectos repetidos, lo de Gestión técnica pasa al que queda.
--
-- Hernán, 15/12/2026. Se le contó lo que pasaba y se le preguntó: «¿Preparo el
-- arreglo para que «Unir» pase las consultas y los documentos al proyecto que
-- queda (primero en PRUEBAS CDE, sin publicar nada)?». Contestó «SI PUBLICA» y,
-- al pedirle que aclarara, «PRUEBAS CDE». Se leyó como el sí a prepararlo en
-- PRUEBAS CDE (docs/cde-diagnostico.md, punto 17).
--
-- QUÉ PASABA. «Unir» (Ajustes → Proyectos; `src/lib/fusionarLead.js`) muda al
-- proyecto que queda lo de una lista de tablas y después borra el repetido. Las
-- tablas del CDE no estaban en esa lista, y cuelgan del proyecto con «on delete
-- cascade»:
--   · un proyecto SIN documentos se borraba, y con él sus consultas, sus
--     observaciones, sus recorridas y sus fotos de avance;
--   · un proyecto CON documentos no se llegaba a borrar —cada revisión sujeta su
--     archivo— y quedaba unido a medias: «Se movió todo, pero no se pudo borrar…».
-- Desde la app no se podía arreglar: el equipo no escribe `consultas` ni
-- `documento_envios`, y de `documentos` cada uno ve solo los de su cargo.
--
-- QUÉ HACE `cde_mudar_proyecto(p_de, p_a, p_solo_mirar)`. Pasa del proyecto que
-- se va (`p_de`) al que queda (`p_a`), todo junto o nada:
--   · los documentos, con sus revisiones, su historia, sus comentarios, sus
--     rondas, sus marcas y sus cambios —que cuelgan del documento y viajan con
--     él— y los archivos de cada revisión;
--   · los enlaces de los externos, lo que mandaron y los envíos;
--   · las consultas al diseñador, con sus mensajes, archivos e historia;
--   · las observaciones, con sus fotos, notas y responsables; las recorridas y
--     las fotos de avance. Tienen que viajar con los documentos: una marca
--     sobre un plano une una observación con un documento.
-- Nada cambia de número ni de código: cada cosa queda como se emitió.
--
-- CON `p_solo_mirar` NO MUEVE NADA: comprueba si se puede y devuelve lo que
-- mudaría. «Unir» pregunta primero así, antes de tocar ninguna otra tabla: si
-- no se puede, no se une nada, en vez de dejarlo a medias.
--
-- LO QUE NO SE UNE SOLO. Se frena, diciendo por qué, cuando unir obligaría a
-- cambiarle el código o el número a algo que ya se emitió:
--   · los dos proyectos tienen un documento con el mismo código;
--   · los dos tienen consultas al diseñador (cada uno las numera desde el 1);
--   · los dos tienen envíos (lo mismo).
-- Lo primero se arregla desde la app, corrigiendo un código. Lo otro, no: se
-- resuelve cuando pase, sabiendo cuál de los dos cambia de número.
--
-- LA SIGLA. Queda la del proyecto que queda; si no tenía, hereda la del que se
-- va. Los códigos ya emitidos no se tocan.
--
-- LOS EXTERNOS. Un enlace que ve «todo» o por disciplinas pasa a alcanzar
-- también los documentos del otro proyecto. Solo importa si los dos tenían
-- documentos, y en ese caso se avisa, enlace por enlace, al terminar de unir.
--
-- QUIÉN. El Director o un admin, que son quienes llegan a Ajustes. A cualquier
-- otro se le dice que no, antes de mover nada. Corre con permiso propio
-- (security definer), como las de Consultas (516): tiene que mudar también lo
-- que quien une no ve.
--
-- No cambia ningún dato al correrla: solo agrega la función. Se puede correr
-- más de una vez.

create or replace function public.cde_mudar_proyecto(p_de bigint, p_a bigint, p_solo_mirar boolean default false)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  n_documentos     integer;
  n_accesos        integer;
  n_recibidos      integer;
  n_envios         integer;
  n_consultas      integer;
  n_observaciones  integer;
  n_recorridas     integer;
  n_fotos          integer;
  tiene_sigla      boolean;
  repetidos        text;
  movido           jsonb;
  avisos           jsonb := '[]'::jsonb;
begin
  if p_de is null or p_a is null or p_de = p_a then
    raise exception 'Hay que elegir dos proyectos distintos.';
  end if;

  select count(*) into n_documentos    from documentos          where lead_id = p_de;
  select count(*) into n_accesos       from documento_accesos   where lead_id = p_de;
  select count(*) into n_recibidos     from documento_recibidos where lead_id = p_de;
  select count(*) into n_envios        from documento_envios    where lead_id = p_de;
  select count(*) into n_consultas     from consultas           where lead_id = p_de;
  select count(*) into n_observaciones from obra_observaciones  where lead_id = p_de;
  select count(*) into n_recorridas    from obra_recorridas     where lead_id = p_de;
  select count(*) into n_fotos         from obra_avance_fotos   where lead_id = p_de;
  tiene_sigla := exists (select 1 from documento_proyectos where lead_id = p_de);

  -- Con el nombre de cada tabla, como lo cuenta «Unir» para las demás.
  movido := jsonb_strip_nulls(jsonb_build_object(
    'documentos',          nullif(n_documentos, 0),
    'documento_accesos',   nullif(n_accesos, 0),
    'documento_recibidos', nullif(n_recibidos, 0),
    'documento_envios',    nullif(n_envios, 0),
    'consultas',           nullif(n_consultas, 0),
    'obra_observaciones',  nullif(n_observaciones, 0),
    'obra_recorridas',     nullif(n_recorridas, 0),
    'obra_avance_fotos',   nullif(n_fotos, 0)));

  -- Nada de Gestión técnica: no hay qué mudar ni qué comprobar.
  if movido = '{}'::jsonb and not tiene_sigla then
    return jsonb_build_object('movido', movido, 'avisos', avisos);
  end if;

  -- Quién. Una sigla sola, sin nada emitido con ella, no frena a nadie: se va
  -- con el proyecto.
  if public.consulta_desde_la_app() and not public.es_admin_foreman() then
    if movido = '{}'::jsonb then
      return jsonb_build_object('movido', movido, 'avisos', avisos);
    end if;
    raise exception 'No se unió nada: ese proyecto tiene documentos, consultas u observaciones, y lo une el Director o un admin.';
  end if;

  if not exists (select 1 from leads where id = p_a) then
    raise exception 'No existe el proyecto que se queda.';
  end if;

  -- Lo que no se une solo.
  select string_agg(s.codigo, ', ') into repetidos
    from (select btrim(d.codigo) as codigo
            from documentos d
           where d.lead_id = p_de
             and exists (select 1 from documentos x
                          where x.lead_id = p_a and upper(btrim(x.codigo)) = upper(btrim(d.codigo)))
           order by 1
           limit 5) s;
  if repetidos is not null then
    raise exception 'No se unió nada: los dos proyectos tienen un documento con el mismo código (%). Cambiale el código a uno de los dos —en su ficha, «Corregir»— y volvé a unirlos.', repetidos;
  end if;

  if n_consultas > 0 and exists (select 1 from consultas where lead_id = p_a) then
    raise exception 'No se unió nada: los dos proyectos tienen consultas al diseñador, y cada uno las numera por su cuenta. Dos proyectos así todavía no se pueden unir.';
  end if;

  if n_envios > 0 and exists (select 1 from documento_envios where lead_id = p_a) then
    raise exception 'No se unió nada: los dos proyectos tienen envíos de documentos, y cada uno los numera por su cuenta. Dos proyectos así todavía no se pueden unir.';
  end if;

  -- Los enlaces que pasan a alcanzar más de lo que alcanzaban. Solo cuando los
  -- dos proyectos tenían documentos.
  if n_documentos > 0 and exists (select 1 from documentos where lead_id = p_a) then
    select coalesce(jsonb_agg(
             'El enlace de ' || x.nombre || coalesce(' (' || nullif(btrim(x.empresa), '') || ')', '')
             || ' ahora alcanza también los documentos que tenía el otro proyecto. Si no corresponde, cortalo o cambiá qué ve, en Documentos.'
             order by x.nombre, x.id), '[]'::jsonb)
      into avisos
      from documento_accesos x
     where x.lead_id in (p_de, p_a)
       and x.cortado_at is null
       and (x.vence_el is null or x.vence_el >= current_date)
       and (x.ve_todo or cardinality(x.disciplinas) > 0);
  end if;

  if p_solo_mirar then
    return jsonb_build_object('movido', movido, 'avisos', avisos);
  end if;

  -- La sigla: la del que queda; si no tenía, la del que se va.
  if exists (select 1 from documento_proyectos where lead_id = p_a) then
    delete from documento_proyectos where lead_id = p_de;
  else
    update documento_proyectos set lead_id = p_a where lead_id = p_de;
  end if;

  -- Los archivos de las revisiones, antes que los documentos: se buscan por el
  -- proyecto del que todavía son.
  update proyecto_archivos pa set lead_id = p_a
   where pa.lead_id = p_de
     and exists (select 1
                   from documento_revisiones r
                   join documentos d on d.id = r.documento_id
                  where d.lead_id = p_de and pa.id in (r.archivo_id, r.vista_archivo_id));

  update documentos          set lead_id = p_a where lead_id = p_de;
  update documento_accesos   set lead_id = p_a where lead_id = p_de;
  update documento_recibidos set lead_id = p_a where lead_id = p_de;
  update documento_envios    set lead_id = p_a where lead_id = p_de;
  update consultas           set lead_id = p_a where lead_id = p_de;
  update obra_recorridas     set lead_id = p_a where lead_id = p_de;
  update obra_observaciones  set lead_id = p_a where lead_id = p_de;
  update obra_avance_fotos   set lead_id = p_a where lead_id = p_de;

  return jsonb_build_object('movido', movido, 'avisos', avisos);
end;
$$;

revoke all on function public.cde_mudar_proyecto(bigint, bigint, boolean) from public, anon;
grant execute on function public.cde_mudar_proyecto(bigint, bigint, boolean) to authenticated, service_role;

comment on function public.cde_mudar_proyecto(bigint, bigint, boolean) is
  'Al unir dos proyectos repetidos: pasa al que queda los documentos, las consultas y las observaciones del que se va, todo o nada. Con p_solo_mirar solo dice si se puede.';
