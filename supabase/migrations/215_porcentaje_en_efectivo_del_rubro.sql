-- 215 · El porcentaje en efectivo de cada rubro, y lo que va en efectivo del presupuesto.
--
-- Hernán, 9/12/2026: «¿en dónde en cada rubro pongo su monto en efectivo?», y
-- que «en el total de arriba y resumen fuera del presupuesto» se vea lo que
-- tiene IVA y lo que está en efectivo. Y después, el mismo día: «el campo de
-- cada rubro que es en efectivo, quiero poner en porcentaje no en monto».
--
-- 1. presupuesto_items.efectivo_pct: el porcentaje que se le escribe a un
--    rubro, de 0 a 100. Vacío (null), el rubro sigue el porcentaje en efectivo
--    de su capítulo. Con un porcentaje, ese rubro sale del reparto del
--    capítulo y lleva el suyo sobre su total. Entero en efectivo sigue siendo
--    también la marca de la 214 (en_efectivo).
--
-- 2. presupuestos.efectivo_monto: lo que va en efectivo del presupuesto,
--    guardado junto con el subtotal, el IVA y el total. Lo usa la lista de
--    presupuestos, que no lee los rubros.
--
-- La cuenta está en src/modules/presupuestos/efectivoYFactura.js. Ningún
-- presupuesto cambia al correr esto: los rubros quedan vacíos y el del
-- presupuesto en 0 hasta que se vuelva a guardar. Se puede correr más de una vez.

alter table presupuesto_items add column if not exists efectivo_pct numeric(5,2)
  check (efectivo_pct is null or (efectivo_pct >= 0 and efectivo_pct <= 100));

comment on column presupuesto_items.efectivo_pct is
  'Porcentaje de este rubro que va en efectivo, sin IVA, de 0 a 100, escrito a mano. Vacío: sigue el porcentaje en efectivo de su capítulo (presupuestos.capitulos[].efectivo_pct). Entero en efectivo es también en_efectivo.';

alter table presupuestos add column if not exists efectivo_monto numeric(14,2) not null default 0;

comment on column presupuestos.efectivo_monto is
  'Lo que va en efectivo, sin IVA, del presupuesto: la suma de lo de sus rubros. Se guarda con subtotal, iva_monto y total; el total es el gran total (con factura más efectivo).';
