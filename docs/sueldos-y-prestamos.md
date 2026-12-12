# Sueldos de oficina y préstamos internos: diseño

Hernán, 12/12/2026. Lo que sigue es lo que pidió («PRECISIONES IMPORTANTES»), con sus respuestas:

- Salarios: **«Solo sueldos de oficina»**. El rol de obreros de Mano de obra queda como está.
- Oficina: **«Director o externos pueden hacer préstamos a HCARQ, o los mismos proyectos a la cuenta central»**.

Nada de esto está programado: espera su aprobación. El texto de antes, el que estas precisiones reemplazan, no está en este chat. Si dice algo distinto, manda lo de acá.

## Lo que ya existe y se reusa

- **La caja del proyecto** (`proyecto_fondos`, `cajaDelProyecto.js`, `PanelFondos.jsx`). Ahí entra la plata del proyecto y ahí sale lo que no es una factura de obra (una devolución, un traspaso). Su saldo y su «libre» ya restan lo que el proyecto debe.
- **Los préstamos** (`prestamos` y `prestamo_devoluciones`, migración 211). Hoy son entre dos proyectos, o entre un proyecto y una persona escrita a mano. Ya tienen abonos y devoluciones.
- **No existen**: la empresa de cada proyecto, las empresas, las cuentas bancarias, la cuenta central y los empleados de oficina.

## 1 · Las partes

Un préstamo va de una parte a otra. Las partes son:

- **HCARQ S.A., cuenta central.** Es «la oficina».
- **Cueva y Cueva Ingenieros S.A., cuenta central.**
- **Cualquier proyecto de FOREMAN.**
- **Una persona.** El director o un externo, escrito a mano, como hoy.

Cada proyecto dice qué empresa lo ejecuta. Es un dato nuevo: **hoy no existe**.

Un préstamo es **«entre empresas»** cuando sus dos puntas son de empresas distintas, contando como de su empresa a cada proyecto. Por ejemplo:

- HCARQ → Cueva y Cueva.
- Un proyecto de Cueva y Cueva → HCARQ.

No se guarda aparte: se lee de las dos puntas. Una persona no es de ninguna empresa.

## 2 · Cuentas bancarias

Cada empresa tiene sus cuentas: banco, un nombre corto («Pichincha corriente») y **solo los últimos 4 dígitos**. El número entero no se guarda.

Un préstamo puede decir de qué cuenta salió y a cuál entró. Es opcional.

## 3 · El préstamo

Lleva: quién presta, quién recibe, monto, fecha, cuenta de salida, cuenta de entrada, motivo y un papel de respaldo, que es opcional. El interés, como hoy, es opcional y en dólares.

- **Abonos parciales y devoluciones:** como hoy.
- **Estado:** sale solo de los abonos.
  - **Vigente**, sin abonos.
  - **Abonado parcialmente.**
  - **Cancelado**, cuando lo abonado llega al monto.
- **Antigüedad:** días desde el último abono o, si no tiene ninguno, desde la fecha del préstamo.
- **Alerta:** más de **90 días sin abono** y todavía con saldo.

## 4 · Panel de préstamos

Es una pantalla nueva, **Finanzas → Préstamos**:

- **Matriz de saldos netos: quién le debe a quién.** Si A le prestó $1.000 a B y B le prestó $300 a A, la matriz dice «B le debe $700 a A».
- **La lista de préstamos.** Cada uno con su estado, su antigüedad, la marca «entre empresas» y la alerta de 90 días.
- **Filtros:** por parte, por estado y solo «entre empresas».

En la caja de cada proyecto, el disponible muestra por separado:

- **lo prestado a otros**, que le deben;
- **lo recibido en préstamo**, que el proyecto debe.

Las cuentas centrales no llevan caja en FOREMAN, así que de ellas se ven solo sus préstamos.

## 5 · Sueldos de oficina

Es otra pantalla nueva, **Finanzas → Sueldos**. **Solo la ven el director y la administración**, con un permiso nuevo.

- **El empleado:** nombre, cargo, la empresa que lo contrata y su sueldo.
- **Su dedicación:** qué % de su tiempo va a cada proyecto. Lo que falta para llegar al 100 % es oficina. Por ejemplo, 60 % al Proyecto X y 40 % oficina.
- **El pago del mes** registra dos cosas, que van separadas:
  - **a) A quién le corresponde el costo.** Sale de la dedicación y se puede corregir en ese pago.
  - **b) De dónde salió la plata.** La cuenta central de HCARQ, la de Cueva y Cueva o un proyecto. Si salió de varios lados, se reparte el monto entre ellos.

### Qué pasa al guardar el pago, en plata

Un sueldo de **$1.000**, con 60 % al Proyecto X y 40 % de oficina:

| De dónde salió la plata | Qué se anota solo |
|---|---|
| Todo de la cuenta central | Proyecto X: gasto de personal $600, y un préstamo **cuenta central → X de $600**. La caja de X no se mueve, pero X debe $600. |
| Todo del Proyecto X | Proyecto X: gasto de personal $600, y un préstamo **X → cuenta central de $400**. La caja de X baja $1.000 y le deben $400. |
| $600 de X y $400 de la central | Proyecto X: gasto de personal $600. No hay préstamo. |

La cuenta es siempre la misma: cada proyecto se queda con el gasto de su parte del costo, y la diferencia con lo que pagó es un préstamo.

- **Ese gasto entra a la caja del proyecto**, en la misma tabla que ya usan sus salidas (`proyecto_fondos`), como «sueldo de oficina». No es un registro aparte.
- **No entra al Control de obra.** No es un rubro del presupuesto.
- **Si se borra el pago**, se borran con él su gasto y sus préstamos automáticos.

En la caja de cada proyecto aparece **«Personal: costo asignado vs. pagado desde el proyecto»**, por mes.

## 6 · Por tandas, por PRUEBAS

1. **Empresas y préstamos.** Las empresas, la empresa de cada proyecto, las cuentas bancarias, el préstamo ampliado, el panel de préstamos y la caja del proyecto con lo prestado y lo recibido.
2. **Sueldos de oficina.** Los empleados, su dedicación, el pago con sus orígenes, los préstamos automáticos y la vista de costo contra pagado.

Las migraciones son de ADMIN (219 en adelante). Se corren primero en foreman-pruebas, y en producción solo con su sí.

## Lo que decido yo, salvo que diga otra cosa

- Los proyectos que ya existen empiezan como **HCARQ**, y él marca los de Cueva y Cueva.
- El sueldo de oficina **no entra al Control de obra**.
- De las cuentas se guardan solo los **últimos 4 dígitos**.
- **Ven los sueldos solo el director y la administración.** Los préstamos los ve quien hoy ve la caja del proyecto.
- El préstamo que ya existe (id 1, de un proyecto a otro) queda como está.
