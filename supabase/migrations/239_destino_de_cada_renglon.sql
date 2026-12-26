-- 239 · A dónde va cada renglón de la factura.
--
-- Hernán, 26/12/2026: «abro el PDF, si algo está mal me toca cerrarlo y
-- regresar a asignar. ¿Puedo de alguna manera en una pantalla ver el PDF pero
-- también tener la posibilidad de reasignar ahí? Por rubro, por capítulo,
-- prorrateado o con porcentajes». Aprobó el diseño el mismo día: desde Alertas,
-- cada TR en una pantalla entera, su papel a un lado y sus renglones al otro,
-- cada renglón con su destino.
--
-- Hasta acá lo guardado era cuánto de la factura va a cada rubro
-- (obra_asignaciones, con IVA). Qué renglón fue a dónde se elegía al cargar la
-- factura y se perdía al guardarla: una factura repartida entre tres rubros
-- se veía «repartida», sin saber qué cosa fue a cuál.
--
-- `destino` es la misma clave que usa la pantalla: «rubro:12», «cap:NOMBRE»
-- (el capítulo entero, a prorrata entre sus rubros), «act:7» (una agrupación),
-- «ocl:9» (una adición de una orden de cambio por aprobar) u «oc:3» (la orden
-- entera). Vacío: el renglón no tiene destino propio.
--
-- `renglones_asignados` es la huella de lo que esos destinos asignaron. Lo
-- asignado se puede cambiar por otros caminos —la ventana de la factura, caja
-- chica, la orden de compra—, y entonces lo que dice cada renglón ya no es
-- verdad. Mientras la asignación sea la misma que dejaron los renglones, la
-- huella coincide y se muestran; si alguien la cambió por otro lado, no
-- coincide y vale lo asignado.
--
-- No cambia ningún monto ni ningún dato existente. Se puede correr más de una vez.

alter table public.obra_factura_items add column if not exists destino text;

comment on column public.obra_factura_items.destino is
  'A dónde va este renglón: rubro:ID, cap:NOMBRE, act:ID, ocl:ID u oc:ID. Vale mientras obra_facturas.renglones_asignados coincida con lo asignado.';

alter table public.obra_facturas add column if not exists renglones_asignados text;

comment on column public.obra_facturas.renglones_asignados is
  'La huella de la asignación que salió de los destinos de sus renglones. Si lo asignado cambia por otro camino, deja de coincidir y los destinos de los renglones no se muestran.';
