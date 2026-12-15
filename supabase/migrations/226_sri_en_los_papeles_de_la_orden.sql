-- 226 · Lo que dijo el SRI de un papel de la orden de compra.
--
-- Hernán, 15/12/2026: «En órdenes de compra, al subir un documento puede ser
-- proforma o cotización: revisa qué es. Primero, si es factura dice FACTURA y
-- puedes revisar en el SRI qué es, ya que tiene un número».
--
-- En el control de obra la factura ya se revisa en el SRI al cargarla (113). En
-- la orden no: quien sube elige «cotización» o «factura» y nadie le pregunta al
-- SRI. De 39 facturas que entraron al control desde una orden, 6 se revisaron.
--
-- Ahora NOVA lee los 49 dígitos de la autorización y FOREMAN le pregunta al SRI
-- en el momento en que se sube el papel. Lo que contestó se guarda con el papel,
-- con los mismos cuatro datos que la factura del control: así se ve en la fila
-- del papel, y la factura entra al control ya revisada.
--
-- Cuatro columnas nuevas en una tabla que ya existe. No se toca ninguna fila: los
-- papeles que ya están quedan sin revisión, como hasta hoy.

alter table public.compras_adjuntos
  -- Los 49 dígitos impresos debajo del código de barras, como NÚMERO DE
  -- AUTORIZACIÓN. Una proforma no los tiene: una factura electrónica, siempre.
  add column if not exists clave_acceso    text;
alter table public.compras_adjuntos
  -- ok · aviso · grave · solo_ruc · sin_respuesta: lo mismo que obra_facturas.
  add column if not exists sri_estado      text;
alter table public.compras_adjuntos
  -- Qué encontró, con el texto listo para leer, y lo que el SRI tiene guardado
  -- del comprobante: su tipo, su número, de quién es y por cuánto.
  add column if not exists sri_hallazgos   jsonb;
alter table public.compras_adjuntos
  add column if not exists sri_revisado_at timestamptz;

comment on column public.compras_adjuntos.clave_acceso is
  'Los 49 dígitos del comprobante electrónico, leídos del papel. Con esto el SRI devuelve el XML autorizado.';
comment on column public.compras_adjuntos.sri_estado is
  'Lo que contestó el SRI al subir el papel: ok, aviso, grave, solo_ruc o sin_respuesta.';
comment on column public.compras_adjuntos.sri_hallazgos is
  'Lo que encontró el SRI ({ hallazgos, comprobante }), para mostrarlo en la fila del papel y pasarlo al control.';
