-- 206 · Se deshace la REV de Casa Machala que entró por error a RESIDENCIA
-- BANDERAS GRANJA.
--
-- El 30/11/2026, probando en la vista previa de Vercel —que trabaja sobre los
-- datos reales— el arreglo de «Actualizar desde Excel», se subió
-- «Presupuesto base Casa Machala REV.xlsx» al presupuesto 33 (RESIDENCIA
-- BANDERAS GRANJA) y se aceptó. Entraron 261 rubros de Casa Machala por
-- $7.258.227,47 y 39 capítulos suyos; los 380 rubros del presupuesto no se
-- tocaron. Hernán: «deshacelo».
--
--   1. Salen de la lista de capítulos los que trajo ese Excel y no usa ningún
--      otro rubro. Los 23 del presupuesto quedan con su orden.
--   2. Se borran los 261 rubros: los únicos que vienen de ese Excel.
--   3. Los totales vuelven a ser los de los 380 rubros, con su IVA.
--   4. Se borra el registro de ese Excel y de su versión 1.
--
-- El archivo que quedó en Archivos se borra desde la pantalla, con el tachito:
-- así se va también del depósito.
--
-- Solo si sigue como quedó el 30/11. Si el Excel ya no está, no hace nada;
-- si sus rubros no son los 261, se detiene sin tocar nada.

do $$
declare
  n integer;
  sub numeric;
begin
  if not exists (select 1 from public.presupuesto_fuentes
                  where id = 1 and presupuesto_id = 33 and nombre = 'Presupuesto base Casa Machala REV') then
    raise notice '206: la REV de Casa Machala ya no está en el presupuesto 33; no hay nada que deshacer.';
    return;
  end if;

  select count(*) into n from public.presupuesto_items where presupuesto_id = 33 and fuente_id = 1;
  if n <> 261 then
    raise exception '206: se esperaban los 261 rubros de la REV y hay %; no se toca nada.', n;
  end if;

  -- 1. Los capítulos que trajo ese Excel y nadie más usa.
  update public.presupuestos p
     set capitulos = (
       select coalesce(jsonb_agg(c order by (c->>'orden')::numeric), '[]'::jsonb)
         from jsonb_array_elements(coalesce(p.capitulos, '[]'::jsonb)) c
        where not (
          c->>'nombre' in (select distinct capitulo from public.presupuesto_items
                            where presupuesto_id = 33 and fuente_id = 1)
          and c->>'nombre' not in (select distinct capitulo from public.presupuesto_items
                                    where presupuesto_id = 33 and fuente_id is distinct from 1 and capitulo is not null)))
   where p.id = 33;

  -- 2. Los 261 rubros.
  delete from public.presupuesto_items where presupuesto_id = 33 and fuente_id = 1;

  -- 3. Los totales, como los calcula FOREMAN (honorarios.js): subtotal,
  --    honorarios —en este presupuesto, ninguno— e IVA.
  select coalesce(sum(total), 0) into sub from public.presupuesto_items where presupuesto_id = 33;
  update public.presupuestos
     set subtotal = round(sub, 2),
         iva_monto = round((round(sub, 2) + coalesce(honorarios_monto, 0)) * coalesce(iva_pct, 15) / 100, 2),
         total = round(sub, 2) + coalesce(honorarios_monto, 0)
               + round((round(sub, 2) + coalesce(honorarios_monto, 0)) * coalesce(iva_pct, 15) / 100, 2)
   where id = 33;

  -- 4. El registro de ese Excel y de su versión.
  delete from public.presupuesto_fuente_versiones where fuente_id = 1;
  delete from public.presupuesto_fuentes where id = 1;
end $$;
