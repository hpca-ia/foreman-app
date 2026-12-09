-- 207 · Subcapítulos del presupuesto.
--
-- Hernán, 2/12/2026: «siempre en presupuestos hay capítulos y subcapítulos
-- antes de los rubros». Hasta acá un presupuesto tenía capítulos y rubros, y
-- los títulos de adentro de un capítulo no tenían dónde quedar: una cotización
-- que viene con sus secciones entraba toda junta.
--
-- El subcapítulo es un nombre en el rubro. Vacío (null) quiere decir que el
-- rubro está suelto en su capítulo, que es como están todos los de hoy: ningún
-- presupuesto cambia al correr esto.
--
-- El orden de los subcapítulos de cada capítulo, y los que todavía no tienen
-- rubros, van en la lista que ya guarda el presupuesto (presupuestos.capitulos,
-- migración 064), en un campo nuevo de cada capítulo: "subcapitulos". Esa
-- columna es jsonb y no hace falta tocarla.
--
-- Se puede correr más de una vez.

alter table presupuesto_items add column if not exists subcapitulo text;

comment on column presupuesto_items.subcapitulo is
  'Subcapítulo del rubro dentro de su capítulo. Null = suelto en el capítulo. El orden de los subcapítulos está en presupuestos.capitulos[].subcapitulos.';
