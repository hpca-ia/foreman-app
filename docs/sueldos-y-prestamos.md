# La oficina: gastos generales, sueldos, cuentas por pagar y préstamos. Diseño

Este diseño sale de lo que pidió Hernán el 12/12/2026 («PRECISIONES IMPORTANTES») y de sus respuestas de ese día:

- Salarios: **«Solo sueldos de oficina»**. El rol de obreros de Mano de obra queda como está.
- Préstamos: **«Director o externos pueden hacer préstamos a HCARQ, o los mismos proyectos a la cuenta central»**.
- **«No involucres a Cueva y Cueva»**.
- **«No solo céntrate en sueldos. También hay gastos generales que se debe aprobar.»**
- Dónde se piden los gastos: **«Órdenes compra de oficina. Es otro módulo. No se mezcla con órdenes de compra de proyectos. O si?»**
- Gastos fijos: **«Uno por uno»**.
- Sueldos: **«Si debo aprobar y decir de qué cuenta pagarlos o de qué proyecto.»**

**Aprobado por Hernán el 13/12/2026 («Si»).** Va por tandas; cada una pasa por PRUEBAS y espera su «publicá».

- Tanda 1 (Oficina, cuentas y préstamos): publicada el 14/12/2026, con la migración 219.
- Tandas 2 (gastos generales) y 3 (sueldos): publicadas juntas el 14/12/2026 («haz las dos»), con la migración 223.
- Cuentas por pagar: pedido el 14/12/2026, con la migración 224. Es la parte 5.

## Lo que ya existe y se reusa

- **La caja del proyecto** (`proyecto_fondos`, `cajaDelProyecto.js`, `PanelFondos.jsx`). Ahí entra la plata y ahí sale lo que no es una factura de obra. Su «libre» ya resta lo que el proyecto debe.
- **Los préstamos** (`prestamos` y `prestamo_devoluciones`, migración 211). Hoy son entre proyectos o entre un proyecto y una persona escrita a mano, con abonos y devoluciones.
- **Las órdenes de compra.** Ya aceptan un pedido sin proyecto, «Oficina» (migración 066), con el mismo camino de aprobación. En producción nunca se usó: hay 0 pedidos así.
- **Caja chica.** Hay 2 cajas sin obra, de gastos generales, con 76 gastos. Siguen como están.
- **No existen** la cuenta central, las cuentas bancarias ni los empleados de oficina.

## 1 · Un módulo nuevo: Oficina

Lo ven solo el director y la administración, con un permiso nuevo. Tiene cinco partes: **Gastos**, **Sueldos**, **Cuentas por pagar**, **Préstamos** y **Cuentas**.

**La cuenta central es HCARQ**, y es «la oficina». Sus cuentas bancarias se cargan en **Cuentas**: banco, un nombre corto («Pichincha corriente») y solo los últimos 4 dígitos. El número entero no se guarda.

## 2 · Gastos generales: las órdenes de oficina

Por ejemplo: arriendo, luz, internet, contador, compras de oficina o movilización.

- **Es otro módulo y no se mezcla.** Las órdenes de oficina se piden, se aprueban y se ven en Oficina → Gastos. **No aparecen en Órdenes de compra**, y las órdenes de los proyectos no aparecen acá.
- **Por dentro, tabla propia** (`oficina_gastos`). El diseño decía usar la de las órdenes de compra, pero esa la lee todo el equipo, y un gasto de la oficina lo ven solo el director y la administración. La lectura de NOVA es la misma.
- **Una orden de compra nueva ya no ofrece «Sin proyecto · gasto de oficina»**: eso va en Oficina → Gastos.
- **El camino:**
  1. Alguien pide el gasto: concepto, categoría, proveedor, monto y la cotización o factura.
  2. **Vos lo aprobás y decís de dónde se paga.** Puede ser una cuenta de HCARQ o un proyecto, o repartido entre varios.
  3. Se paga y se sube el comprobante.
- **Los fijos, uno por uno:** cada mes se pide el arriendo como cualquier otro gasto.
- **El costo es de la oficina.** Si lo pagó un proyecto, se anota solo un **préstamo del proyecto a la cuenta central**.

## 3 · Sueldos de oficina

- **El empleado:** nombre, cargo y sueldo.
- **Su dedicación:** qué % de su tiempo va a cada proyecto. Lo que falta para el 100 % es oficina. Puede ser un proyecto que todavía no tiene obra; pagar, solo paga uno que ya tiene caja.
- **El sueldo es lo que se le paga al mes**, escrito a mano. FOREMAN no calcula IESS, décimos ni retenciones.
- **El rol del mes:**
  1. La administración lo arma.
  2. **Vos lo aprobás y decís de qué cuenta o de qué proyecto se paga cada sueldo.** Puede ser repartido entre varios.
  3. Se marca pagado.
- **Dos cosas separadas:**
  - **a) a quién le corresponde el costo**, que sale de la dedicación y se puede corregir en ese mes;
  - **b) de dónde salió la plata.**

### La regla de la plata

Un sueldo de **$1.000**, con 60 % al Proyecto X y 40 % oficina:

| De dónde salió | Qué se anota solo |
|---|---|
| Cuenta de HCARQ | X: gasto de personal $600, y un préstamo **central → X de $600**. La caja de X no se mueve, pero X debe $600. |
| Todo de X | X: gasto de personal $600, y un préstamo **X → central de $400**. La caja de X baja $1.000 y le deben $400. |
| $600 de X y $400 de HCARQ | X: gasto de personal $600. No hay préstamo. |

Cada proyecto se queda con el gasto de su parte, y la diferencia con lo que pagó es un préstamo.

- **El gasto entra a la caja del proyecto**, en la tabla que ya usan sus salidas (`proyecto_fondos`), como «sueldo de oficina». **No entra al Control de obra.**
- **En la caja de cada proyecto se ve «Personal: costo asignado vs. pagado desde el proyecto»**, por mes.
- **Si se anula el pago, se anulan su gasto y sus préstamos automáticos.** Si alguno ya tiene abonos, primero se borran los abonos.
- **Lo que se anota solo no se corrige a mano** en la caja, en Préstamos ni en Cuentas: se anula el pago.
- **En la caja de un proyecto entra la suma del mes, sin nombres.** Cuánto gana cada uno se ve solo en Oficina. Si en un proyecto trabaja una sola persona, esa suma es su parte.
- **Aprueba solo el Director**, y la base lo comprueba. Lo aprobado no se puede cambiar sin volver a aprobarlo.
- **Un sueldo pendiente** (Hernán, 15/12/2026: «poner pendiente hasta una segunda aprobación»; migración 229):
  - El Director o quien arma el rol deja un sueldo sin pagar «pendiente», con lo que falta resolver. No entra en la aprobación del rol ni se paga, y no necesita de dónde se paga.
  - El rol se aprueba sin los pendientes. Después, el Director aprueba cada pendiente solo, con su de dónde se paga: la segunda aprobación.
  - Un sueldo sin pagar se borra del mes también con el rol aprobado. La ficha de la persona queda igual.
  - El mes con pendientes dice «Con pendientes», no «Pagado», y desde cualquier otro mes se avisa.
- **«Otro», escrito a mano, en de dónde se paga un sueldo** (Hernán, 15/12/2026: «tal vez de proyectos pasados que no están activos en FOREMAN, permite ingresar manualmente de dónde se pagaría»; eligió «Fuera de FOREMAN»; migración 230):
  - Es plata que no está en FOREMAN. Lo que paga no baja ninguna caja, ni la central, ni arma préstamo: queda escrito de dónde salió.
  - Esa parte no es gasto de personal de ningún proyecto. En el total del rol se ve aparte, «Fuera de FOREMAN».
  - Si se reparte con una cuenta o con un proyecto, en las cajas se anota lo demás, con la misma dedicación. Ejemplo: $1.000 con 60 % de X, $400 de «Otro» y $600 de la central → X gasta $360 y se los debe a la central.
  - Solo en Sueldos. La base lo lee de lo aprobado al pagar.
- **Una nota en cada sueldo del mes** (Hernán, 15/12/2026: notas con los comentarios de cada trabajador): la ven quien arma el rol y el Director, se guarda sola y se escribe también con el rol aprobado o el sueldo pagado (migración 230).
- **El comprobante de cada sueldo, por correo a esa persona** (Hernán, 15/12/2026: «ponerle el correo de cada uno de ellos y FOREMAN envía un correo»; eligió uno por persona; migración 231):
  - El correo va en la ficha de cada persona.
  - Al marcar pagado ya no se pide un comprobante para todos: cada sueldo pagado tiene su «Subir su comprobante».
  - Al subirlo, a esa persona le llega un correo con su mes, su monto, la fecha del pago y el papel adjunto. La respuesta le llega a quien lo subió. Nadie ve el sueldo de otro.
  - Sale una vez por comprobante. Si falló, o la ficha no tenía correo, se manda después con un toque. Si se cambia el papel, se manda de nuevo.
- **Pagar de uno en uno** (Hernán, 16/12/2026: «botón de marcar pagado de uno en uno y subir comprobante»): con el rol aprobado, cada sueldo listo tiene su «Marcar pagado». Ahí mismo se sube su comprobante, y al marcarlo le sale el correo a esa persona. El papel se sube antes de pagar: si no sube, no se paga nada. Las casillas y «Marcar pagados» para varios a la vez siguen igual.
- **Avisos por correo:** al Director, lo que hay que aprobar; a la administración, lo que hay que pagar; a quien lo pidió, lo devuelto. El de los sueldos dice el mes y el total, nunca lo de cada uno.

## 4 · Préstamos

- **Las partes:** la cuenta central de HCARQ, cualquier proyecto y una persona escrita a mano, como el director o un externo.
- **Lo que guarda cada préstamo:** monto, fecha, la cuenta de salida y la de entrada (opcionales), motivo, un papel de respaldo (opcional) e interés en dólares (opcional, como hoy).
- **Abonos parciales y devoluciones.**
- **Estado, que se pone solo:** vigente, abonado parcialmente o cancelado.
- **Panel en Oficina → Préstamos:**
  - matriz de saldos netos, quién le debe a quién;
  - antigüedad de cada saldo, contada desde el último abono;
  - alerta cuando pasan **más de 90 días sin abono**.
- **En la caja de cada proyecto**, el disponible muestra por separado **lo prestado a otros** y **lo recibido en préstamo**.

## 5 · Cuentas por pagar

Hernán, 14/12/2026: «Hay pagos pendientes de proyectos antiguos que se quedan rezagados o a crédito… se deben llenar y poder saber esos saldos, ingresados manualmente o trasladados de proyectos activos ya cerrando. Son gastos que poco a poco se van pagando». Y sobre quién la paga: **la asume HCARQ**.

- **Dos maneras de que entre una deuda** (`oficina_deudas`):
  - **A mano**, para los proyectos antiguos que no están en FOREMAN: a quién se le debe, cuánto se debe hoy y de qué proyecto quedó. NOVA lee la factura, si la hay, pero no llena cuánto se debe: el papel dice cuánto fue, no cuánto falta.
  - **Traída de un proyecto que cierra:** se eligen sus documentos con saldo. Pasa el saldo entero de cada uno, todas las elegidas o ninguna.
- **Al pasar, el proyecto deja de deberla.** El documento sigue en el control, como costo de la obra, y su saldo figura como «pasó a Oficina» (`obra_facturas.a_oficina`), nunca como pagado. No se anota ningún pago ni ningún préstamo: de la caja del proyecto no salió plata.
- **Lo que estaba autorizado pagar desde la obra** queda sin efecto, y sus tareas se cierran. Si la deuda vuelve al proyecto, revive.
- **Una orden de compra sin su factura en el control no puede pasar:** se avisa cuál es, se carga la factura y después se pasa.
- **Cada abono es un gasto de la oficina** (`oficina_gastos.deuda_id`): se pide, el Director lo aprueba y dice de dónde se paga, y se marca pagado. Si lo paga un proyecto, queda el préstamo de siempre. No se ve en Gastos, sino en su solapa.
- **El saldo no se guarda:** es el monto menos los abonos pagados. Un abono no puede pasar de lo que falta, contando lo que ya está pedido o aprobado.
- **Se puede devolver al proyecto** mientras no tenga abonos. Lo cargado a mano se anula, y queda en «las que se sacaron».
- **Lo que pasó lo cuida la base:** un documento con saldo en Oficina no se borra, ni se anula, ni se le baja el total por debajo de eso.

## 6 · Por tandas, cada una por PRUEBAS

1. **Oficina, cuentas y préstamos:** el módulo, las cuentas de HCARQ, el préstamo ampliado, el panel y la caja del proyecto con lo prestado y lo recibido.
2. **Gastos generales:** las órdenes de oficina, con aprobación y de dónde se paga.
3. **Sueldos de oficina:** el rol del mes, con aprobación, de dónde se paga y los préstamos automáticos.

Las migraciones son de ADMIN (219 en adelante). Primero se corren en foreman-pruebas; en producción, solo con su sí.

## Lo que decido yo, salvo que diga otra cosa

- **El sueldo de oficina no entra al Control de obra**, porque no es un rubro del presupuesto.
- **Lo que entra a la cuenta central se anota a mano**, como en la caja del proyecto (por ejemplo, honorarios o un aporte del director). Sin eso, la central no tiene un disponible.
- **La caja chica de gastos generales sigue como está**, aparte.
- **El préstamo que ya existe** (id 1, de un proyecto a otro) queda como está.
