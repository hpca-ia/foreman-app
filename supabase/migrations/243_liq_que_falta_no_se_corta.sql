-- 243 · «QUÉ LE FALTA A LA PLANILLA» SE CORTABA CON UNA PLANILLA VACÍA
--
-- 29/12/2026. Una planilla de liquidación recién creada no se podía abrir: la
-- base cortaba con «malformed array literal». Tampoco una sin período, ni una
-- con un trabajo adicional o un descuento sin descripción.
--
-- Por qué: liq_que_falta (migración 237) arma la lista de lo que falta sumando
-- frases a una lista de textos. Cuatro de esas frases estaban escritas sueltas,
-- sin decir que eran texto, y Postgres las tomaba por otra lista: al no poder
-- leerlas como lista, cortaba. Las que se arman con format() andaban bien, y
-- por eso una planilla ya llena abría sin problema.
--
-- Como liq_planilla llama siempre a liq_que_falta, la pantalla no podía abrir
-- esas planillas, y liq_enviar cortaba con ese error en vez de decir qué
-- falta. No le pasó a ninguna planilla real: todavía no hay ninguna.
--
-- El arreglo: las cuatro frases dicen que son texto (::text). La función es la
-- misma de la 237, que es la única que la define; no cambia nada más, ni
-- ningún dato. Se puede correr más de una vez.

create or replace function public.liq_que_falta(p_planilla bigint) returns text[]
  language plpgsql stable as $$
declare
  falta text[] := '{}';
  p public.liq_planillas;
  r record;
  hay boolean;
begin
  select * into p from public.liq_planillas x where x.id = p_planilla;
  if not found then return array['No se encontró la planilla.']; end if;
  select exists (select 1 from public.liq_planilla_lineas l where l.planilla_id = p.id
                  and ((l.tipo in ('rubro', 'adicional') and l.cantidad > 0) or (l.tipo = 'descuento' and coalesce(l.valor, 0) > 0))) into hay;
  if not hay then falta := falta || 'La planilla está vacía: falta la cantidad de algún rubro.'::text; end if;
  if p.desde is null or p.hasta is null then falta := falta || 'Falta el período.'::text; end if;
  for r in
    select cr.orden, cr.descripcion, cr.obra_rubro_id, cr.cantidad as contratado, l.id as linea,
           (select coalesce(sum(l2.cantidad), 0) from public.liq_planilla_lineas l2 join public.liq_planillas p2 on p2.id = l2.planilla_id
             where l2.contrato_rubro_id = cr.id and p2.contrato_id = p.contrato_id and p2.estado <> 'anulada' and p2.numero <= p.numero) as acumulado
      from public.liq_planilla_lineas l join public.liq_contrato_rubros cr on cr.id = l.contrato_rubro_id
     where l.planilla_id = p.id and l.tipo = 'rubro' and l.cantidad > 0
     order by cr.orden, cr.id
  loop
    if r.obra_rubro_id is null then
      falta := falta || format('Falta el rubro del presupuesto de «%s», en el contrato.', r.descripcion);
    end if;
    if r.acumulado > r.contratado and not exists (select 1 from public.liq_archivos a where a.linea_id = r.linea) then
      falta := falta || format('Falta el respaldo de «%s», que pasa lo contratado.', r.descripcion);
    end if;
  end loop;
  for r in select l.* from public.liq_planilla_lineas l where l.planilla_id = p.id and l.tipo = 'adicional' order by l.orden, l.id loop
    if btrim(coalesce(r.descripcion, '')) = '' then falta := falta || 'A un trabajo adicional le falta la descripción.'::text; continue; end if;
    if r.cantidad <= 0 or r.precio_unitario <= 0 then falta := falta || format('A «%s» le falta la cantidad o el precio.', r.descripcion); end if;
    if r.obra_rubro_id is null then falta := falta || format('Falta el rubro del presupuesto de «%s».', r.descripcion); end if;
    if not exists (select 1 from public.liq_archivos a where a.linea_id = r.id) then
      falta := falta || format('Falta el respaldo de «%s», que es un trabajo adicional.', r.descripcion);
    end if;
  end loop;
  for r in select l.* from public.liq_planilla_lineas l where l.planilla_id = p.id and l.tipo = 'descuento' order by l.orden, l.id loop
    if btrim(coalesce(r.descripcion, '')) = '' then falta := falta || 'A un descuento le falta la descripción.'::text; end if;
    if coalesce(r.valor, 0) <= 0 then falta := falta || format('Al descuento «%s» le falta el valor.', coalesce(nullif(btrim(r.descripcion), ''), 'sin nombre')); end if;
  end loop;
  return falta;
end $$;
