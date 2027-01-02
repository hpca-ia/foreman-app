# FOREMAN CDE · diagnóstico y plan del módulo 1

1/12/2026. Leído el código y las 206 migraciones. Nada de esto está construido: es la propuesta para que la apruebes o la corrijas.

## 1. Lo que ya existe y se reutiliza tal cual

| Qué | Dónde está | Para qué lo uso |
|---|---|---|
| Archivos del proyecto | tabla `proyecto_archivos` (061, 184), depósito privado `task-files`, `src/lib/archivos.js` | Cada revisión de un documento guarda su archivo acá. No se crea otro cajón. |
| Aprobaciones del cliente | `aprobaciones_cliente` (187, 188, 191), `PedirAprobacion.jsx`, `api/portal.js` | Ya se puede pedir aprobar un archivo puntual (`pide_archivos`). Como cada revisión tiene su propio archivo, la aprobación queda atada a esa revisión. |
| Enlace del cliente | `leads.portal_token`, `api/portal.js`, `PortalCliente.jsx` | El mismo mecanismo sirve para los enlaces con caducidad de los envíos. |
| Permisos por persona | tabla `usuario_permisos` (049), `src/lib/permisos.js`, `PermisosDeUsuario.jsx` | Es el interruptor por usuario que pediste. Ya existe. |
| Módulos que cargan al abrirse | `React.lazy` en `src/App.jsx` | El CDE entra como un módulo más, sin pesar en lo demás. |
| Dibujo de PDF | `HojasDelPdf.jsx`, `src/lib/hojasDePdf.js` (pdfjs-dist) | Vista previa liviana del módulo 1, y base de los pines (módulo 2) y la medición (módulo 5). |
| Versiones | patrón `version` / `reemplaza_a` / `reemplazada_at` (cotizaciones 195, órdenes de cambio 151) | Lo imito para las revisiones, así se parece a lo que ya conocés. |
| Respaldo a Dropbox | `api/_respaldo.js` | Las tablas y los archivos nuevos entran solos al respaldo. |
| Observaciones, actas, libro, compras, órdenes de cambio, presupuesto | sus módulos | No se tocan en el módulo 1. Los módulos 2 a 6 se enganchan a ellos. |

## 2. Lo que se extiende

- **`proyecto_archivos`**: no cambia de forma. Las revisiones apuntan a sus filas.
- **Registro de aprobaciones**: al mostrar una aprobación se agrega el código y la revisión del documento («ARQ-001 rev. B»). Es un cambio chico en `aprobaciones.js` y `PedirAprobacion.jsx`.
- **Permisos**: un permiso nuevo, `cde.ver`, apagado para todos los roles.
- **`App.jsx` y `Sidebar.jsx`**: una entrada «Documentos», visible solo con el permiso.
- **`api/portal.js`**: una entrada más para abrir un envío por enlace. No se crea una función nueva porque el plan de Vercel permite 12 y ya hay 10.
- **`scripts/migrar.mjs`**: una opción `--desde` (ver punto 5).

No toco `src/modules/cronograma`, las tablas `cronograma_*`, ni modalidades, liquidación, órdenes de cambio y planillas. Tampoco agrego código a ningún archivo de más de 1.500 líneas.

## 3. Tablas nuevas que propongo (módulo 1)

Todas nacen con `organizacion_id`.

| Tabla | Qué guarda |
|---|---|
| `organizaciones` | Una fila hoy: la oficina. Tiene el cupo de espacio. Es la base de multiempresa. |
| `documento_disciplinas` | Lista editable: ARQ, EST, HID, ELE, MEC… con su nombre. |
| `documentos` | El documento: proyecto, código, título, disciplina, estado y cuál es su revisión vigente. El código no se repite dentro de un proyecto. |
| `documento_revisiones` | Cada revisión: letra o número, su archivo (`proyecto_archivos`), su vista previa, quién la subió, nota de cambios, a cuál reemplaza y cuándo fue reemplazada. Guarda la huella del archivo, para probar que lo aprobado no cambió. |
| `documento_movimientos` | El historial: quién pasó qué de un estado a otro y cuándo. Solo se agrega, nunca se edita. |
| `documento_envios` | El envío (transmittal): número, proyecto, a quién, motivo (para revisión, para construcción, para información), nota, quién y cuándo, y el enlace con su fecha de caducidad. |
| `documento_envio_items` | Qué revisiones fueron en cada envío, y cuándo las abrió el destinatario. |

**Los estados** son los que pediste: En curso → Compartido → Aprobado → Archivado. Los lleva cada revisión. Al subir una revisión nueva, la anterior queda marcada como reemplazada y sigue a la vista en el historial, con sus aprobaciones y sus envíos.

**Por qué tablas nuevas y no más columnas en `proyecto_archivos`:** un documento tiene muchas revisiones, y un envío lleva muchas revisiones. Eso no entra en una sola tabla sin repetir datos. Pero el archivo en sí sigue siendo una fila de `proyecto_archivos`, así que lo que ya funciona con ella (el visor, mostrar al cliente, pedir aprobación, el candado que no deja borrar lo aprobado) sigue funcionando sin cambios.

## 4. Plan del módulo 1

Propongo entregarlo en dos vistas previas, porque son dos cosas que se prueban distinto. Si preferís una sola, se hace igual.

**Entrega 1a · documentos y revisiones**
1. Migración 500: organizaciones y disciplinas. Migración 501: documentos, revisiones e historial.
2. Permiso `cde.ver`, apagado para todos y prendido para vos.
3. Módulo «Documentos»: se elige el proyecto, y aparece la lista por disciplina con código, título, revisión vigente y estado.
4. Subir un documento nuevo, subir una revisión nueva (la anterior queda en el historial), cambiar de estado, ver el historial completo.
5. Pedir la aprobación del cliente sobre una revisión concreta, con lo que ya existe.
6. Vista previa liviana: de un PDF se saca sola la primera hoja como imagen. De un CAD no se puede sacar, así que se sube junto con su PDF.
7. Pruebas para lo que es cálculo: qué letra sigue, qué pasos de estado se permiten, cuál es la vigente, el cupo.

**Entrega 1b · envíos y archivos pesados**
1. Migración 502: envíos y sus ítems.
2. Armar un envío eligiendo revisiones, con su PDF de constancia y su número.
3. Enlace con caducidad para quien no tiene usuario: ve solo lo de ese envío y queda anotado cuándo lo abrió.
4. Subida que se reanuda si se corta la conexión.
5. Cupo de espacio por organización, con aviso antes de llegar al tope.
6. Marca de «pasar a almacenamiento barato» en las revisiones reemplazadas. En esta etapa solo se marca; mover los archivos queda para después.

## 5. Las migraciones desde el 500

`npm run migrar` ya funciona con números salteados: anota cada migración por su número y corre las que faltan, sin importar el orden. Necesita dos ajustes:

- **Una opción `--desde 500`**, para correr solo las mías. Sin eso, en la base de pruebas correría también las de ADMIN que todavía no aprobaste.
- **`npm run cde-en-pruebas`**: comprueba que la base sea la de pruebas, y corre las migraciones 500 en adelante. Hay que correrlo después de cada refresco, porque el refresco deja la base igual a producción y borra lo del CDE.

En ADMIN no cambia nada: las 500+ no existen en `main` hasta tu «publicá». Cuando publiques un módulo del CDE, sus migraciones se corren en producción desde ADMIN, como siempre.

**De la 511 a la 515, en producción (11/12/2026).** El chat de ADMIN avisó que las corrió en producción, a pedido de Hernán, desde los archivos de `cde` (aa919e7), antes de que el código se publique: las tablas están y están vacías. Desde esta carpeta no se puede comprobar, porque no tiene la conexión a producción. Esas cinco ya no se cambian: lo que siga va en la 516. El código que las usa se publicó el 12/12/2026 (§15, «Publicado el 12/12/2026»).

**La 516 (consultas), solo en foreman-cde (12/12/2026).** Está corrida en la base de pruebas del CDE y **no en producción**: la corre ADMIN cuando Hernán diga «publicá» para la entrega 1 de Consultas (§16). Mientras no se publique se puede seguir corrigiendo; una vez corrida en producción no se cambia más, y lo que siga va en la 517.

**Las migraciones de ADMIN no se corren desde esta carpeta.** Al traer `main` llegan sus archivos —la 216 el 10/12, la 217 el 11/12, la 218 el 12/12—, pero `cde-en-pruebas` corre solo las del 500 en adelante: en foreman-cde no están hasta el próximo refresco, que copia la base de verdad y lo decide Hernán. El código de ADMIN lo aguanta: sin la 217, en PRUEBAS CDE los renglones de una cotización se ven igual, y lo que no deja es guardar a qué rubro va cada uno; sin la 218, comparar varias cotizaciones en Diferencias dice que falta esa migración. Eso se prueba en PRUEBAS ADMIN.

**El 14/12/2026 llegaron la 219 a la 223** (Oficina: cuentas, préstamos, gastos y sueldos; y los datos para transferirle al proveedor en la orden de compra). Tampoco están en foreman-cde. La aplicación abre igual: el número de Oficina en el menú lo cuenta `pendientesDeOficina`, que devuelve cero si la base no contesta. Lo que en PRUEBAS CDE no tiene de dónde leer es la sección Oficina (`oficina_*`) y, en una orden de compra, los datos de transferencia y los avisos de pago (`compras_transferencias`, `compras_avisos_de_pago`); tampoco están las columnas nuevas de `prestamos` y `proyecto_fondos`. Todo eso se prueba en PRUEBAS ADMIN, o acá después de un refresco. No lo abrí en PRUEBAS CDE: lo digo por lo que lee el código.

Dos avisos:
- **Hay un solo PRUEBAS.** Mientras el otro chat prueba el cronograma ahí, yo no puedo mostrar lo mío, y cada publicación lo reinicia. Te aviso antes de usarlo.
- **El refresco no toca los archivos**, solo las tablas. Mis migraciones se escriben para poder correrse muchas veces sin romper nada.

## 6. Cosas que encontré y tenés que saber

1. **Hoy cualquier usuario con PIN ve todo.** Las reglas de la base dicen «cualquiera que entró puede leer y escribir todas las tablas y todos los archivos». Para la oficina alcanza. Para un diseñador o un subcontratista externo, no: vería presupuestos, facturas y hasta las claves cifradas de los demás. **Por eso en el módulo 1 los externos entran solo por enlace con caducidad.** Darles usuario propio depende del plan de multiempresa (punto 7).
2. **El Director ve todos los módulos siempre**, por código, sin importar los interruptores. Hoy sos el único Director, así que el interruptor funciona como pediste. Si mañana hay otro Director, también verá el CDE.
3. **El tope de 50 MB por archivo** está puesto en la pantalla, y además el plan gratis de Supabase (el de pruebas) no deja pasar más que eso. En pruebas no voy a poder probar un archivo más grande. Necesito saber qué plan tiene producción.
4. **El respaldo a Dropbox copia 25 archivos por noche y se salta los de más de 60 MB.** Con planos y modelos, se va a atrasar y los pesados no van a quedar respaldados. Hay que rediseñarlo antes de cargar CAD en serio. Lo dejo previsto, no lo toco en el módulo 1.
5. **El visor de PDF en la computadora usa el del navegador**, que no permite dibujar encima. Los pines y la medición (módulos 2 y 5) necesitan un visor propio con zoom de verdad. El actual dibuja hasta 12 hojas, con zoom de dos pasos.
6. **`proyecto_archivos` tiene 2 archivos en total.** No hay nada viejo que convertir en documentos.

## 7. Bases para comercializar (diseño, no se aplica todavía)

**Multiempresa, por etapas**
1. Ahora: `organizaciones` con una fila, y las tablas del CDE con `organizacion_id`.
2. Agregar `organizacion_id` a las tablas actuales, de a grupos, rellenado con la única organización. No rompe nada porque todos son de la misma.
3. Tabla `organizacion_miembros` (usuario, organización, rol): un usuario puede estar en varias. Al entrar, la organización activa viaja en la sesión.
4. Cambiar las reglas de la base tabla por tabla: de «cualquiera que entró» a «solo los de mi organización». Hay que borrar la regla vieja de cada tabla, porque mientras exista, la nueva no restringe nada. Ya pasó con `leads`: tiene una regla por usuario que quedó sin efecto.
5. Reglas por proyecto para los externos, usando `lead_accesos`, que ya existe.
6. Las funciones del servidor usan una llave que se salta las reglas: cada una tiene que filtrar por organización a mano.

**IA intercambiable**
- Hoy hay 35 llamadas a `/api/nova`, que reenvía todo a Anthropic tal cual llega, y 2 llamadas directas en el servidor. No queda registro de qué se manda.
- Propuesta: una sola puerta en el servidor que reciba «qué tarea es» (leer, razonar, corto) y no «qué modelo». Detrás, un adaptador por proveedor: Claude, un modelo abierto autoalojado, y uno reservado para el proveedor ecuatoriano. La organización elige cuál usa para cada tarea.
- Una tabla `ia_envios`: quién, cuándo, qué tarea, qué proveedor, qué tipo de datos y de qué proyecto. Sin guardar el contenido.
- Las 35 llamadas ya pasan casi todas por una función (`pedirANova`), así que el cambio se concentra en dos archivos.

**Supabase en un servidor en Ecuador**
- Lo que usa FOREMAN (base, ingreso, archivos, subida reanudable) existe en Supabase autoalojado.
- La dirección de producción está escrita en `src/lib/supabase.js`, pero se puede cambiar con una variable. Habría que sacarla del código.
- Lo que no es Supabase: las funciones y las tareas programadas corren en Vercel. Para un servidor propio hay que poder correrlas fuera de Vercel. Lo tengo en cuenta: nada nuevo del CDE depende de algo exclusivo de Vercel.

**Licencias de lo nuevo**

| Librería | Para qué | Licencia | Cuándo |
|---|---|---|---|
| `tus-js-client` | Subida que se reanuda | MIT | Entrega 1b |
| `web-ifc` | Leer archivos IFC | MPL-2.0 | Módulo 6 |

Las dos permiten uso comercial. La MPL-2.0 pide publicar los cambios que se le hagan a la propia librería, no al resto de FOREMAN. Lo demás (pdfjs-dist, pdf-lib, exceljs, jsPDF) ya está en el proyecto, con licencias Apache-2.0 y MIT.

## 8. Los módulos siguientes, en una línea

2. **Pines sobre el plano**: `obra_observaciones` gana revisión, hoja y posición. Visor nuevo.
3. **Consultas al diseñador**: tabla nueva, ligada a una revisión o a un rubro (`obra_rubros`).
4. **Aprobación de materiales**: tabla nueva con su ciclo técnico, y al final la aprobación del cliente que ya existe.
5. **Medición sobre PDF**: las cantidades entran al presupuesto como una «fuente» más, por el mismo camino que hoy usa «Actualizar desde Excel» (migración 205), que ya compara y muestra el impacto antes de aplicar. En una obra en marcha no se escribe sobre el contrato: se propone como orden de cambio.
6. **BIM**: otra fuente por el mismo camino, con su tabla de mapeo.

Los pendientes (licitación, inspecciones, posventa, permisos, mediciones por IA, restricciones del lookahead) cuelgan todos de `documentos` y `documento_revisiones`, así que quedan previstos.

## 9. Lo que decidió Hernán (1/12/2026)

1. **Módulo 1 en dos entregas:** primero 1a (documentos y revisiones), después 1b (envíos y archivos pesados).
2. **Externos solo por enlace con caducidad** en el módulo 1.
3. **Plan de Supabase de producción:** lo revisa y avisa. Mientras tanto se prueba con archivos de menos de 50 MB y el tope queda configurable (`organizaciones.tope_archivo_mb`).
4. **Revisiones:** letras mientras está en revisión (A, B, C) y números desde que se emite para construcción (0, 1, 2). Configurable por organización (`organizaciones.revisiones`).
5. **Código:** lo propone FOREMAN con el formato proyecto-disciplina-número (ej. RBG-ARQ-101) y se puede corregir.
6. **Respaldo de archivos pesados y visor para dibujar encima** (hallazgos 4 y 5): previstos para después.
7. **Todos ven todo** (hallazgo 1): no se arregla en CDE. Hernán lo pasa al chat de ADMIN. Mientras no esté resuelto, ningún externo recibe usuario propio, y las tablas del CDE usan la misma regla abierta que el resto.

## 10. Pendientes que no son del CDE

- **ADMIN · reglas de la base:** cualquier usuario con PIN lee y escribe todas las tablas y todos los archivos, incluida `usuarios.pin_hash`. La regla por usuario de `leads` (022) quedó sin efecto desde la 057. Detalle en el punto 6.1 y en el plan de multiempresa del punto 7.
- **ADMIN · el proyecto con letras:** Hernán, 1/12/2026: «me gusta todo con letras, incluso en admin». Hoy ADMIN nombra el proyecto con su número (`PR40`, `codigoPR` en `src/lib/trazabilidad.js`) y el CDE con una sigla (`RBG`), que guarda en `documento_proyectos.sigla` (migración 501, todavía sin publicar). Para que sea una sola en todo FOREMAN, ADMIN tiene que leer esa sigla —o llevarla a la ficha del proyecto— y mostrarla donde hoy muestra el PR. Eso toca pantallas de ADMIN: lo hace ese chat. El número de la TR no cambia.

## 11. Plan del 1b: quién ve cada documento, y los externos (1/12/2026, espera el visto de Hernán)

Lo que definió Hernán el 1/12/2026:

- **Los externos ven solo los archivos elegidos**, uno por uno, no toda su disciplina.
- **El externo puede ver, comentar y subir actualizaciones** («Ing. Pérez puede verlo, comentarlos y subir actualizaciones»).
- **Los internos tampoco ven todo:** «el residente no tiene que ver un presupuesto que sí puede ver un PM». Se marca **por cargo**.

Va en tres entregas, cada una probada en PRUEBAS antes de la siguiente.

### 1b-1 · Quién ve cada documento (internos)

- Cada documento tiene «¿Quién lo ve?»: **todo el equipo del proyecto** (lo normal) o **restringido a ciertos cargos**. El Director lo ve siempre.
- La disciplina puede nacer restringida (ej. «PRE · Presupuestos»): lo que se suba ahí ya queda oculto para los cargos que no estén marcados. Se cambia en los Ajustes de Documentos.
- Lo restringido no aparece en la lista, ni en la búsqueda, ni en el aviso por correo de quien no puede verlo.
- **Migración 502:** `documentos.cargos` y `documento_disciplinas.cargos` (lista de cargos; vacía = todo el equipo), y **reglas de la base por cargo** en las tablas del CDE: la base misma no entrega la fila a quien no tiene el cargo (el cargo viaja en la sesión, como en la migración 022). Es el primer candado de verdad del CDE.
- **Lo que no cubre:** el archivo está en el depósito compartido, cuyas reglas son de ADMIN (punto 10). Hasta que ADMIN las cierre, quien tenga PIN y sepa la ruta exacta podría bajar el archivo. La ruta no se muestra a quien no ve el documento.

### 1b-2 · El enlace del externo: ver y comentar

- Desde un proyecto se crea un **acceso externo**: nombre, empresa, correo, fecha de vencimiento. Da un enlace propio, que se puede cortar en cualquier momento.
- A ese acceso se le **eligen los documentos**, uno por uno (o varios marcados de la lista). Ve la revisión vigente de cada uno, solo si está Compartida o Aprobada, y la puede descargar.
- **Comentarios** por documento: el externo escribe, el equipo contesta desde la ficha del documento. **Quien tiene acceso a un plano ve sus comentarios**, también los de otros (Hernán, 1/12/2026: «los externos que suban documentos deben poder ver comentarios de planos»). El equipo puede marcar un comentario como «solo para el equipo», que no sale por ningún enlace. Son de texto; marcar sobre el plano es el módulo 2.
- Queda anotado cuándo abrió el enlace y qué descargó.
- **Migración 503:** `documento_accesos` (el enlace: a quién, hasta cuándo, cortado o no), `documento_acceso_items` (qué documentos ve), `documento_comentarios`, `documento_aperturas`.
- **Servidor:** una función nueva del lado del externo. `api/portal.js` tiene más de 1.500 líneas y no se le agrega código. Para no pasar de las 12 funciones de Vercel, `api/traer.js` pasa a ser `api/documentos.js`, que atiende las dos cosas: traer de la nube y el enlace del externo. Siguen siendo 11.
- El externo no tiene usuario ni sesión: todo lo que ve pasa por el servidor, que comprueba el enlace en cada pedido.

### 1b-3 · El externo sube actualizaciones

- En su enlace, el externo sube un archivo **sobre uno de sus documentos** (una actualización) o **propone uno nuevo**, con una nota.
- Lo que sube queda en una bandeja de **Recibidos** del proyecto. No es una revisión hasta que alguien del equipo lo **acepta** (y entonces entra como revisión nueva, con su letra o número) o lo **devuelve** con un motivo, que el externo ve en su enlace.
- Tope por archivo: el mismo de la organización. Por la función del servidor no pasan archivos grandes: el servidor le da al externo un permiso de un solo uso para subir directo al depósito.
- **Migración 504:** `documento_recibidos`.
- Aviso por correo al equipo cuando llega algo a Recibidos, y al externo cuando se acepta o se devuelve.

### Lo que queda para después del 1b

Lo que el plan original ponía en el 1b y ahora pasa a una entrega 1c: el envío formal con su número y su PDF de constancia (transmittal), la subida que se reanuda, el cupo de espacio y la marca de almacenamiento barato.

### Lo que hay que saber

- **Un externo no puede abrir PRUEBAS** (pide la cuenta de Vercel). El enlace del externo lo prueba Hernán; el externo de verdad lo usa recién cuando esté publicado.
- En PRUEBAS no sale ningún correo.
- Hernán, 1/12/2026: «el equipo tiene acceso a todo excepto lo que se le restrinja». Es como quedó en el 1b-1: sin marcar nada, lo ve todo el equipo.
- Decidido por Claude, sin confirmar: la bandeja de Recibidos; el comentario «solo para el equipo»; que el externo vea solo revisiones Compartidas o Aprobadas.

## 12. Estado al 9/12/2026, contra el prompt del CDE

Hernán pegó el 9/12 el prompt completo del CDE (el que se usaría para empezar un chat de cero). Dice lo mismo que este plan; acá queda en qué está cada cosa.

**Módulo 1 · Documentos.** Hecho y en PRUEBAS CDE (foreman-cde.vercel.app), sin publicar. Migraciones 500 a 507. *(Así estaba al escribir esto: se publicó ese mismo 9/12, con las migraciones 500 a 510 corridas en producción desde ADMIN.)*

- **1a, documentos y revisiones:** hecho. Además: subir varios de una vez, traer por enlace de Dropbox/Drive/OneDrive, aviso por correo al equipo, ajustes de disciplinas y revisiones, anular una revisión, quién aprobó (Director o cliente).
- **Lo que se hizo como «1b», a pedido de Hernán durante las pruebas:** quién ve cada documento por cargo; externos por enlace con caducidad, que ven lo elegido o todo el proyecto, comentan y suben a Recibidos.
- **Lo que el prompt llama 1b y NO está hecho:** el envío formal (transmittal) con su número y su constancia; la subida que se reanuda si se corta; pasar las versiones viejas a almacenamiento barato; el cupo por organización. La vista previa liviana sí está (miniatura de la primera hoja del PDF).
- **Sin probar de verdad** (dependen del servidor, las prueba Hernán): el enlace del externo —ver, descargar, comentar, subir— y traer un archivo por enlace.

**Módulos 2 a 6:** sin empezar. Del prompt, lo que este plan no decía con detalle:

- **2 · Observaciones sobre el plano:** al salir una revisión nueva, el pin queda en la original y se puede pasar a la nueva.
- **3 · Consultas (RFI):** el responsable puede ser un externo; llevan plazo, respuesta oficial e impacto estimado en costo y plazo.
- **4 · Materiales (submittals):** ciclo técnico de cuatro salidas —aprobado, con observaciones, rechazado, reenviar—.
- **5 · Medición sobre PDF:** calibrar escala; longitudes, áreas y conteos.
- **6 · BIM:** tablas de Revit en Excel/CSV e IFC; preparado para Autodesk Platform Services.

**Punch list.** Hernán preguntó el 9/12 si había algo. Con ese nombre no está en el prompt ni en este plan. Lo que más se le parece: el módulo «Observaciones de obra» de ADMIN (se anota con foto, se cierra con foto), que el módulo 2 lleva al plano con un pin; y, entre los pendientes, «inspecciones de calidad y seguridad» y «cierre y posventa». Falta que Hernán diga si quiere una lista de entrega aparte —que vean y cierren los externos, en PDF, firmada con el cliente— o si alcanza con las observaciones sobre el plano.

**Forma de trabajo que fija el prompt:** `npm run refrescar-cde` solo cuando Hernán lo pida, o una vez al día como máximo; mientras se trabaja, solo las pruebas de lo que se tocó, y `npm run revisar` completo antes de pedir el «publicá»; un paso a la vez: diseño → su aprobación → código y pruebas → vista previa → «publicá».

## 13. Lo que faltaba del 1b (9/12/2026)

Hernán aprobó el diseño el 9/12: tope por archivo de 500 MB («probemos»), 6 meses para una versión vieja, y este orden. Las tres piezas están en PRUEBAS CDE.

1. **Envío formal** (migración 508). Pestaña «Envíos» en Externos: a quién, para qué y qué documentos; número corrido por proyecto (RBG-ENV-001); lo que llevó queda congelado; constancia en PDF; no se corrige ni se borra. Si va a un externo con enlace, se sabe si lo abrió y qué descargó.
2. **Subida que se reanuda.** Lo que pesa más de 6 MB sube en pedazos (tus-js-client, MIT): si se corta, sigue desde donde quedó, con su porcentaje. **El tope de 500 MB tiene dos llaves:** el de FOREMAN, en Ajustes de Documentos, y el del depósito de Supabase (Storage → Settings → límite de tamaño de archivo), que de fábrica es 50 MB. Un proyecto gratis de Supabase no pasa de 50 MB: en la base de pruebas del CDE no se puede probar con archivos más pesados. Lo que sube un externo por su enlace todavía va de una, sin reanudar.
3. **Espacio y versiones viejas** (migración 509). En Ajustes de Documentos: cuánto ocupa la empresa y cada proyecto, el tope en GB (avisa al 80 %, no deja subir al llenarse, también al externo), y cuántas versiones viejas hay. Una versión vieja es una revisión reemplazada o anulada hace más de `meses_para_archivar` meses; se calcula, no se guarda. **Solo se marcan** (Hernán, 9/12): nada se mueve ni se borra. Su idea de mudarlas a Dropbox queda para después: FOREMAN ya tiene esa conexión por los respaldos.

Con esto, del 1b del prompt queda hecho todo salvo mudar de verdad las versiones viejas. Producción tiene que correr las migraciones 500 a 509.

## 14. Diseño del módulo 2: observaciones sobre el plano y lista de entrega (9/12/2026, aprobado: «Sí, con tus propuestas»)

**Qué resuelve.** Hoy una observación de obra dice dónde está con un texto («Planta baja, eje 3»). Con el módulo 2 se marca tocando el plano: un pin en el punto exacto de una revisión. Y la lista de entrega (el *punch list* que preguntó Hernán el 9/12) es esa misma lista, recorrida con el cliente al final de la obra, con su PDF y su conformidad.

**No es una lista nueva.** Cada pin es una observación del módulo «Observaciones de obra» de ADMIN (`obra_observaciones`, migraciones 062, 071 y 072): la misma foto del problema y de cómo quedó, los mismos responsables —del equipo o un contratista por nombre—, los mismos estados (abierta, en proceso, resuelta, verificada, anulada), las mismas recorridas y el mismo enlace del cliente. Se ve en el plano y en la lista de Observaciones: es la misma cosa vista de dos formas.

### 2a · El pin sobre el plano (el equipo)

- **El visor del plano.** Una revisión se abre en grande —su PDF, el PDF que acompaña a un CAD, o una imagen— con zoom con los dedos en el iPad, y se elige la hoja si tiene varias. Se dibuja con el mismo lector de PDF que ya usa FOREMAN (`lib/hojasDePdf.js`).
- **Marcar.** Se toca el punto y se llena lo de siempre: qué se observó, foto (opcional), prioridad, quiénes lo arreglan, para cuándo y de qué recorrida. Se guarda como una observación de obra (`crearObservacion` de ADMIN), con la ubicación escrita sola: «RBG-ARQ-101 rev B · hoja 2».
- **Ver.** Cada pin con el color de su estado: rojo abierta, naranja en proceso, azul resuelta, verde verificada; las anuladas no se ven. Tocar un pin muestra la observación y deja hacer lo de siempre —marcarla resuelta con su foto, verificarla, comentarla— y «Abrir en Observaciones» lleva a su ficha completa.
- **En la lista de Documentos**, cada plano dice cuántas observaciones abiertas tiene.
- **Revisión nueva.** El pin queda en la revisión donde se marcó. Al subir la C, si la B tiene observaciones abiertas, FOREMAN pregunta «¿Pasar las 5 abiertas a la rev. C?»: con un toque pasan al mismo punto, y cada una se puede correr. Las cerradas quedan en la B, como historia.
- **Base (migración 511).** Tabla nueva `documento_pines`: la observación, el documento, la revisión, la hoja y la posición, guardada de 0 a 1 para que el punto no dependa del zoom ni del tamaño de pantalla. Sigue la regla por cargo de los documentos (502). **La tabla de observaciones de ADMIN no se toca**: todo lo del plano vive en la tabla nueva.
- **Pantallas de ADMIN:** solo un renglón en la ficha de una observación que tiene pin, «Ver en el plano RBG-ARQ-101», detrás de `cde.ver`.

### 2b · La lista de entrega (punch list)

- **Un tipo de recorrida más, «Entrega»,** además de «Interna» y «Con el cliente». Se camina la obra al final con el cliente o el fiscalizador, y cada pendiente se marca en el plano.
- **El PDF de la lista de entrega:** cada hoja del plano con sus pines numerados, y la tabla de pendientes con la foto de antes y la de después, el responsable y el estado.
- **El avance:** «faltan 7 de 32», también por responsable.
- **El cliente** ve la lista en su enlace —lo que ya existe— y da conformidad punto por punto.
- **El contratista (a decidir):** con su enlace de externo ve solo los pendientes que tiene a cargo, sube la foto de cómo quedó y los marca resueltos; el equipo los verifica.

### Para después

- **Dibujar sobre el plano:** nubes de revisión, flechas, texto, cotas. Es el markup completo; va como entrega aparte si hace falta.
- **El pin desde las consultas (RFI, módulo 3).**

### Lo que tiene que decidir Hernán

1. Dos entregas en este orden: 2a (pines) y 2b (lista de entrega).
2. En la lista de entrega, si el contratista ve y marca sus pendientes por su enlace, o lo hace solo el equipo.
3. Al salir una revisión nueva, si FOREMAN pregunta y se pasan con un toque (propuesta), o si pasan solas.
4. Dibujar sobre el plano (nubes, flechas, texto): después (propuesta), o ya en el módulo 2.

### Decidido por Claude, sin confirmar

- Los pines en una tabla nueva, sin tocar la de observaciones de ADMIN.
- Las observaciones anuladas no se ven en el plano.
- Una observación marcada sobre un plano restringido igual aparece en la lista de Observaciones, que hoy ve todo el equipo (pendiente de ADMIN, punto 10).

**Las decisiones de Hernán (9/12/2026, «Sí, con tus propuestas»):** dos entregas, 2a y después 2b; en la lista de entrega el contratista ve sus pendientes por su enlace, sube la foto de cómo quedó y los marca resueltos, y el equipo los verifica; con una revisión nueva FOREMAN pregunta y se pasan con un toque; dibujar sobre el plano queda para después.

**2a, hecha y en PRUEBAS CDE (9/12/2026).** Migración 511 (`documento_pines`). En la ficha de cada documento, «Observaciones en el plano»: el visor a pantalla completa, con zoom con dos dedos o con botones, hojas, filtros «Todas / Pendientes», marcar tocando el punto, la tarjeta de cada pin con las acciones de Observaciones de obra, y correr un pin. Al subir una revisión, el aviso para pasar las pendientes de la anterior («Dejarlas» no vuelve a preguntar por esa revisión, en ese aparato). La lista de Documentos cuenta las pendientes de la vigente. En ADMIN no se tocó ninguna pantalla: la observación dice dónde está en su ubicación («En el plano RBG-ARQ-101 rev C · hoja 2»), sin enlace al plano; App.jsx solo le pasa el equipo a Documentos. Los pines se dibujan sobre una hoja de 2.800 píxeles de ancho: con mucho zoom se ve borroso.

## 15. Observaciones con mark-up, y revisiones con fecha (9/12/2026, entrega 1)

**Estado al 12/12/2026: publicado.** Lo de este apartado está en el FOREMAN de verdad desde el 12/12, salvo «Todo el proyecto», que es una propuesta, y «Lo que sigue». Donde más abajo dice «en PRUEBAS CDE» o «sin publicar», es de cuando se escribió. El detalle está en «Publicado el 12/12/2026».

**Lo que definió Hernán después de ver la 2a (9/12/2026).** «Planos y documentos son un módulo, en donde solo se ven planos en su versión más actualizada y se comparte con el equipo y externos. El otro módulo es Observaciones, en donde se ponen pins o se hace mark up de planos y PDFs o fotos. Aquí estos planos se pueden compartir en el equipo o externos, también asignando responsables.» «Planos = documentos»: el módulo sigue llamándose Documentos. Y: «los planos que tienen las observaciones o pins se pueden copiar, con una nueva rev y nueva fecha, para futuras revisiones». Eligió **la A**: la revisión nueva es de Observaciones, no una versión nueva del documento.

**Qué cambia respecto del §14.** Lo de la 2a sale de Documentos y pasa al módulo Observaciones de ADMIN, detrás de `cde.ver`. El dibujo sobre el plano, que el §14 dejaba «para después», entra ahora. La pregunta «¿pasar las pendientes a la rev. C?» se reemplaza por la revisión con fecha.

### Entrega 1 (el equipo), en PRUEBAS CDE

- **Dónde está.** Observaciones → un proyecto → pestaña **«Planos»**: los documentos que tienen un PDF o una imagen, por disciplina, con su revisión de Observaciones («Revisión 2 · 9/12/2026») y cuántas observaciones siguen pendientes. Un CAD sin su PDF no aparece. En cada observación de la lista, **«Ver en el plano RBG-ARQ-101»** y **«Dibujar sobre una foto»**. Documentos quedó como antes de la 2a.
- **Marcar.** «Observación» pone un pin; antes de guardarla, tocar otro punto lo corre, sin perder lo escrito. «Dibujar» abre la barra: nube de revisión, flecha, lápiz, rectángulo y texto; rojo, azul, verde o negro; deshacer. Lo dibujado se guarda como una observación nueva, o se le suma a una que ya está («Dibujar en esta»). Una observación puede tener varias marcas; lleva un solo número en la hoja: en su pin, o en su primer dibujo. *(Cambió con el ajuste de abajo: en el plano, el dibujo pide un cambio al plano.)*
- **Apple Pencil.** El lápiz dibuja y el dedo mueve el plano. Sin lápiz, el dedo dibuja y se mueve con dos dedos. Al usar el lápiz por primera vez, FOREMAN pasa solo a «el dedo mueve», y lo recuerda en ese aparato.
- **Fotos.** Sobre una foto de la observación se dibuja con las mismas herramientas. Sobre una foto no hay revisiones.
- **Revisiones con fecha (la A).** Cada documento tiene en Observaciones su revisión 1, 2…, con su fecha y la versión del documento sobre la que se hizo. La primera marca abre la 1 sola. «Nueva revisión» (quien edita el proyecto) cierra la abierta tal como está —cada marca guarda el estado que tenía su observación ese día— y copia las marcas de lo pendiente (abierta, en proceso, resuelta) a la nueva, sobre la versión más actual del documento. Lo verificado, lo anulado y lo borrado se quedan en la anterior. Si el documento tiene una versión más nueva que la de la revisión abierta, el plano lo avisa y ofrece empezar la siguiente. Las cerradas se miran como estaban, y no se tocan.
- **Los números no se corren.** Cada observación tiene su número en el documento, en el orden en que se marcó por primera vez: el 7 de la revisión 1 es el 7 de la revisión 3.
- **Nítido con zoom.** La hoja entera se dibuja a 2.800 píxeles; con zoom, se vuelve a dibujar solo el pedazo que se ve, a la resolución de la pantalla.
- **Base (migración 512).** `documento_rondas` (las revisiones de Observaciones; a lo sumo una abierta por documento) y `observacion_marcas`, que es la tabla de pines de la 511 con lo que le faltaba: tipo, trazo de 0 a 1, color, texto, sobre un documento o sobre una foto, el estado al cerrar y el borrado (un dibujo no se borra: se marca borrado). Los pines de la 2a pasan solos a la revisión 1. Las reglas son las de los documentos (por cargo); una marca sobre una foto la ve quien ve la observación. No toca ninguna tabla de ADMIN.

### Ajuste antes de publicar: el pin es la observación, el mark-up es un cambio al plano (9/12/2026, migración 513)

**Lo que dijo Hernán al ver la entrega 1.** «Importante que esto se vea como plano con sus pines o markups… pero también como listado los pines u observaciones.» «Los pines y observaciones escritas van de la mano. Markup puede ser observaciones de un plano para generar cambios en plano o dibujo.» A la propuesta (pin = observación de obra; mark-up = cambio al plano, con su lista y su estado; las dos vistas; hacerlo antes de publicar, con la 513) contestó **«Si»**.

- **En el plano hay dos cosas.** «Observación» pone un pin: es una observación de obra, la de siempre, con su número y el color de su estado. **«Mark-up»** dibuja (nube, flecha, lápiz, rectángulo, texto) y pide un **cambio al plano**: qué hay que cambiar y quién lo cambia (alguien del equipo; el proyectista externo llega con la entrega 2). Cada cambio tiene su número en el documento, **M1, M2…**, en un cuadrado violeta sobre su primer dibujo. Una observación en el plano es solo su pin: para mostrar un área, se dibuja sobre su foto.
- **El estado de un cambio.** Pendiente (violeta), **incorporado en la rev. X** (verde) o **descartado** con su motivo (gris; su dibujo se ve más claro). Quien lo pidió o quien edita el proyecto lo corrige, le dibuja más o lo descarta; uno descartado vuelve a pendiente. Lo incorporado no se toca. El último dibujo de un cambio no se borra: se descarta el cambio.
- **La versión nueva del plano.** Al empezar la revisión siguiente sobre una versión nueva, FOREMAN pregunta **«¿Qué cambios pedidos trae la rev. D?»**, con una casilla por cambio y «Todos». Los marcados quedan incorporados en esa versión y no pasan; los otros pasan como pendientes. La pregunta reemplaza al cartel de confirmar; si no se puede, lo dice ahí mismo.
- **La lista.** El botón **«Lista»** muestra lo mismo que el plano, de la revisión que se mira y en todas sus hojas: las observaciones de obra (número, qué, quién la arregla, estado, hoja) y el mark-up (M, qué cambiar, quién lo cambia, estado, hoja). Tocar una fila abre esa observación o ese cambio, pasa a su hoja, acerca el plano al doble y lo deja en el medio. En el iPad va al costado del plano; en el teléfono, encima, y se cierra al elegir. «Ver en el plano» también deja el pin en el medio.
- **Dónde no aparecen los cambios.** No son observaciones de obra: no van a la lista de Observaciones ni al enlace del cliente. En la lista de Observaciones, la observación dice **«Ver en el plano RBG-ARQ-101 · N° 3»**, con el mismo número que en el plano. En la pestaña Planos, cada documento muestra sus observaciones pendientes (pin rojo) y sus cambios pendientes (lápiz violeta).
- **Base (migración 513).** Tabla `documento_cambios` (número por documento, que pone la base; texto; estado; responsable; en qué versión se incorporó; motivo; quién lo cerró). Una marca es de una observación **o** de un cambio: en el plano, el pin es de una observación y el dibujo de un cambio; sobre una foto, el dibujo es de su observación. `documento_nueva_ronda` recibe los cambios incorporados: los marca, guarda cómo quedó cada marca y recién ahí cierra la revisión; copia solo lo pendiente. Un cambio no se borra (no hay regla para borrar). No toca ninguna tabla de ADMIN. Los dibujos que hubiera sobre planos de la entrega 1 pasan solos a ser cambios (en foreman-cde no había ninguno).

### Lo que pidió al probarla (10/12/2026, migración 514)

**Lo que dijo Hernán.** «1. Bajá las observaciones al módulo CDE de gestión. Es parte de CDE, no de Admin. 2. Las observaciones escritas no necesariamente son referentes a un pin. Pueden ser referentes a algo general como limpieza, estas se anotan en la parte de texto. 3. El mark-up no permite editar las formas dibujadas, quiero poder hacer líneas rectas, borrar con borrador y editar sus formas, cuadros de texto aparte del texto normal. Esos comentarios, tener la capacidad de exportar y enviar por correo o WP, aparte de que el equipo las vea.»

- **Dónde está el módulo.** «Observaciones» pasó en el menú a **GESTIÓN TÉCNICA**, al lado de Documentos. Sigue con su permiso de siempre (`observaciones.ver`), que en la lista de permisos también bajó a ese grupo. Desde acá, `src/modules/observaciones` lo trabaja el chat de CDE.
- **La observación general, sin pin.** En el plano, «Lista» → **«Observación general, sin pin»**, o desde «Observación» → **«Es general: sin pin»**. Es una observación de obra como las demás (número, estado, quién la arregla, foto): está en la lista del plano con «general, sin pin», cuenta en «Todas» y «Pendientes», y pasa a la revisión siguiente mientras siga pendiente. En el plano no se dibuja. Después se le puede **«Ponerle un pin»**. Su ubicación dice «Del plano RBG-ARQ-101 rev C · general».
- **Más para dibujar.** A la nube, la flecha, el lápiz, el rectángulo y el texto se suman la **línea recta** y el **cuadro de texto**: se arrastra su ancho y el texto se acomoda solo, en varios renglones. El texto ya no se pide con un cartel del navegador: se escribe en su ventana.
- **Editar lo dibujado.** **«Elegir una forma»**: se toca una forma y se la arrastra para moverla; de sus puntas o sus esquinas se estira; con una elegida, un color se lo cambia, «Cambiar el texto» (o dos toques) lo corrige y «Borrar la forma» la saca. **«Borrador»**: se pasa por encima; a un trazo de lápiz le borra solo lo que toca, y a las demás formas las saca enteras. **«Deshacer»** vuelve un paso por vez. En un cambio ya guardado, **«Editar el dibujo»** abre sus formas y empieza eligiendo; lo guardado se corrige en su lugar. Se toca solo lo propio, o todo si se edita el proyecto, y solo en la revisión abierta. Un cambio no queda sin dibujo: se descarta.
- **Mandar.** El botón **«Mandar»** arma un PDF de lo que se está mirando (esa revisión, con «Todas» o «Pendientes»): cada hoja que tiene algo marcado, con sus pines y su mark-up, y al final la lista de observaciones y la de cambios. En el iPad y el teléfono, **«Compartir el PDF»** abre WhatsApp, el correo o la app que se elija, con el PDF adjunto; en la computadora se descarga y se adjunta. Aparte, dos enlaces mandan **solo la lista, escrita**, por WhatsApp o por correo. Lo manda la persona, desde su aparato: FOREMAN no manda nada por su cuenta, no elige a quién y no guarda a quién se mandó.
- **Base (migración 514).** En `observacion_marcas`: el tipo `general` (de una observación, sin lugar: `x` e `y` vacíos; una sola por observación en cada revisión), y los tipos `linea` y `cuadro`. Solo la general no tiene lugar. El texto de una marca llega a 2.000 letras, y un texto o un cuadro vacío no es una marca. Mover, estirar o corregir una forma ya lo dejaban las reglas de la 512. No toca ninguna tabla de ADMIN y no borra nada.

### La misma pantalla: el plano con su lista (10/12/2026, sin migración)

**Lo que dijo Hernán al probar lo anterior.** «Tanto los markup como los pins quiero poder ver en la misma pantalla. Las observaciones hechas sin pin, que se vean en el listado lateral, no afuera. En el menú solo se verían las observaciones. Ahora. En recorridos de obra hay observaciones no relacionadas a un plano, solo fotos con comentarios y responsables de resolver.»

- **La lista está siempre a la vista.** Al abrir un plano, la lista ya está al costado: el plano con sus pines y su mark-up, y al lado las observaciones de obra y los cambios al plano. Con la pantalla parada (el iPad vertical) va **abajo** del plano, a todo el ancho, porque los planos son apaisados. En el teléfono taparía el plano: ahí se abre con el botón «Lista», como antes. Si se la cierra, ese aparato se acuerda.
- **Lo que se abre, se abre en la lista.** Tocar un pin, un dibujo o una fila abre su tarjeta **en su fila**, no en un cartel encima del plano. Lo nuevo —un pin, una observación sin pin, un cambio— también se llena en la lista, en su lugar. Si se cierra la lista con algo abierto o a medio llenar, pasa abajo del plano **sin perder lo escrito** (se dibuja una sola vez y lo que cambia de lugar es su caja: `Hueco`, en `VisorDePlano.jsx`).
- **Sin pin: solo en la lista del plano.** Una observación sin pin se anota y se lee en la lista de su plano; abrirla trae la lista aunque estuviera cerrada, y en la fila dice «sin pin». **Ya no aparece en la lista de Observaciones del proyecto** para quien ve los planos (`cde.ver`): ahí una línea dice cuántas hay y lleva a «Planos». Quien no tiene `cde.ver` no puede abrir planos, y las sigue viendo en la lista de siempre: nada queda escondido. Las que tienen pin siguen en las dos, en su plano y en la lista del proyecto: Hernán lo confirmó el 10/12 («sí, en la lista también»).
- **El texto del dibujo no se escribe dos veces.** Al terminar un mark-up, lo que se escribió en el dibujo (texto o cuadro de texto) viene propuesto como «qué hay que cambiar», y se puede corregir.
- **Recorridos de obra.** Las observaciones que no son de un plano son las de siempre: en el proyecto, **«Empezar una recorrida»** y después **«+ Observación»**: la foto, qué se vio y quién la resuelve. No piden plano. En una obra sin observaciones, la pantalla ahora dice cómo se anota la primera.
- **Base.** No hay migración: se lee `observacion_marcas`, que ya estaba.

### Con el mouse: la rueda acerca y arrastrando se mueve el plano (10/12/2026, sin migración)

**Lo que dijo Hernán.** «En plano no puedo panear con la mano, y sería bueno, aparte de tener botones, hacer zoom in y out con el mouse… también panear con mouse.»

- **La rueda acerca y aleja**, hacia donde está el puntero: el punto que se mira se queda quieto. Dos dedos en el panel táctil hacen lo mismo que la rueda, y el pellizco también acerca. De costado (la rueda inclinada, o dos dedos hacia el lado), el plano se corre.
- **Arrastrando se mueve el plano**, con la mano de puntero cuando la hoja no entra entera. Un clic sigue marcando o abriendo; desde un pin no se arrastra: se abre. Mientras se dibuja, el botón de siempre dibuja; el plano se mueve con el botón del medio, y la rueda sigue acercando.
- **En el iPad no cambia nada:** un dedo mueve, dos dedos acercan, el lápiz dibuja. (Eso se daba por bueno sin haberlo probado con toques de verdad, y no andaba: ver «Los dedos en el iPad», más abajo.)
- **Cómo está hecho.** `factorDeLaRueda` (`marcas.js`) dice cuánto cambia cada movimiento: una muesca se nota siempre (en la Mac una muesca lenta llega como 4 píxeles), los movimientos chicos se suman y ninguno pasa del doble. La rueda se escucha fuera de React (`passive: false`), que no deja frenarla. El desplazamiento se pone cuando la hoja ya cambió de tamaño (`useLayoutEffect`) y el marco reserva el lugar de su barra (`scrollbar-gutter`): así el punto bajo el puntero no se corre.
- **Sin probar en un aparato de verdad:** con un mouse en la Mac de Hernán y en Safari. El pellizco del panel táctil en Safari usa eventos propios de Safari (`gesturechange`), probados solo con eventos simulados.

### El mark-up se guarda solo (10/12/2026, sin migración)

**Lo que dijo Hernán.** «No se queda grabado el mark up, se lo hace, se cierra, al abrir ya no está.»

**Lo que pasaba.** En la base de pruebas no había ni un cambio al plano, y sus contadores decían que desde la pantalla nunca había salido un intento de guardar uno. La base lo aceptaba (probado como una persona del equipo, con tres cargos, deshaciendo todo). El dibujo se perdía en la pantalla: «Listo» abría un formulario que **pedía escribir** qué había que cambiar, y recién su botón guardaba; mientras tanto el dibujo seguía a la vista, como si ya estuviera. Y **«Cerrar» cerraba el plano sin guardar ni avisar**.

- **«Guardar» guarda de una**, sin formulario. El cambio queda con su número (M1, M2…) y dice lo que se escribió en el dibujo; si no se escribió nada, dice «Cambio marcado en el plano» y su tarjeta ofrece **«Decir qué hay que cambiar»**, donde también se anota quién lo cambia.
- **«Cerrar» guarda lo dibujado antes de cerrar.** Si no se pudo guardar, el plano queda abierto, con el dibujo, y dice por qué.
- **«Cancelar» es la única salida que no guarda**, y pregunta antes. Escape, dibujando, es «Cancelar».
- **Lo que salió bien se dice en verde** («Guardado: es el cambio M4») y se va solo; lo que salió mal, en naranja, hasta que se lo cierra. Sin señal dice «No hay conexión».
- **Si la página se va sola** (se recarga, el iPad la saca de la memoria), el dibujo de un cambio nuevo vuelve al abrir el plano, en su hoja, para guardarlo. Queda anotado en ese aparato (`borradorLocal.js`), por persona y por documento, hasta una semana; se borra al guardar o al cancelar, y no se pone sobre otra versión del plano. Al recargar con algo sin guardar, el navegador pregunta.
- **Mientras dice «Guardando…» no se dibuja**: ese trazo no entraría en lo guardado.
- **Lo que no cubre.** Lo anotado en el aparato es solo para un cambio nuevo: al editar el dibujo de un cambio que ya estaba, o al dibujar sobre una foto, se guarda con «Guardar» o al cerrar. No se guarda trazo por trazo en la base: cada guardado a medias gastaría un número de cambio.
- **Los mark-up que Hernán dibujó antes no se recuperan:** nunca llegaron a la base.
- **Cómo se probó.** Las reglas, en `pruebas/observacionesEnPlanos.test.mjs`. La pantalla, simulada (jsdom) y en un navegador de verdad con datos inventados: dibujar, cerrar y volver a abrir; sin conexión; recargar a mitad del dibujo. La forma de cada pedido de guardar, contra la API de la base de pruebas, sin usuario y sin escribir nada. **Sin probar:** en el iPad con el lápiz, en Safari, y un guardado real con la sesión de Hernán.

### Los dedos en el iPad: uno mueve, dos acercan (10/12/2026, sin migración)

**Lo que dijo Hernán.** «En el iPad el pinch in out no funciona, tampoco el mover con el dedo.»

**Lo que pasaba.** Los dedos sobre el plano nunca se habían probado con toques de verdad: solo con el mouse y con eventos simulados. Había dos fallas.

- **Mirando el plano**, se le dejaba al navegador desplazarlo con el dedo (`touch-action: pan-x pan-y`). Cuando el navegador se queda con el gesto, deja de avisarle a la pantalla dónde están los dedos (`pointercancel`), y el pellizco se cortaba. Con la hoja entera a la vista no había adónde desplazarla: un dedo no movía nada.
- **Dibujando con el dedo** (lo normal sin lápiz), el pellizco se contaba de a pasitos y cada pasito se redondeaba al centésimo: a velocidad normal cada paso era más chico que el redondeo y se perdía entero. Con dos dedos el plano casi no se movía.

**Lo que cambió.**

- **Sobre el plano el navegador ya no mueve ni acerca nada** (`touch-action: none`, y además se frena el `touchmove`): los gestos los atiende la pantalla (`gestos.js`), igual en el iPad, en el teléfono y en la computadora.
- **Un dedo mueve el plano. Dos dedos lo acercan, lo alejan y lo mueven a la vez:** el punto de la hoja que está entre los dos dedos se queda entre los dos. Se cuenta desde donde se apoyaron, sin sumar redondeos. Al levantar uno, el otro sigue moviendo, sin salto.
- **Soltado con impulso, el plano sigue un poco** y frena solo. Un toque lo frena, y ese toque no marca ni abre nada.
- **Un toque sigue marcando o abriendo.** Arrastrar no pone un pin.
- **En Mark-up**, con «El dedo dibuja», un dedo dibuja y el plano se mueve y se acerca con dos; lo dice el renglón de ayuda en las pantallas que se tocan. Si se apoya el segundo dedo a mitad de un trazo, ese trazo se descarta. Con «El dedo mueve», un dedo mueve y dibuja el lápiz. El lápiz dibuja aunque la mano ya esté apoyada.
- **El mouse no cambia.**

**Lo que no cubre.** Con la hoja entera a la vista no hay adónde moverla: primero se acerca. Un aparato tan viejo que no avisa de los punteros (un iPad con iOS 12 o anterior) sigue como antes: lo desplaza el navegador, y el pellizco usa los eventos propios de Safari.

**Cómo se probó.** Las reglas, en `pruebas/observacionesEnPlanos.test.mjs` (el pellizco lento, el impulso, los bordes). La pantalla, simulada (jsdom). Y con **toques de verdad** —no de mouse— en un Chrome sin ventana, con datos inventados, sobre la versión de antes y sobre la nueva: de 11 comprobaciones, la de antes falla en 4 (un dedo mueve el plano solo de costado; en Mark-up el pellizco lento no acerca y dos dedos casi no lo mueven; el toque que frena el plano abre una tarjeta) y la nueva pasa las 11. **Sin probar: en un iPad de verdad, en Safari —su motor no es el de Chrome— y con el Apple Pencil.** Que las dos fallas sean las que vio Hernán es lo más probable, no algo visto en su iPad: lo confirma él.

### Al probarlo en el iPad: la letra, el trazo a mano, el pin y la recorrida (11/12/2026, migración 515)

**Lo que dijo Hernán** (con las palabras ordenadas). «Dependiendo del tamaño del plano, escoger el tipo de letra. Free hand drawing: la opción de escoger el elemento del freehand para editar no funciona. El pin, apenas lo ponés, aparece con una forma extraña, sin forma, antes de que sea un pin. El recorrido de obra no funciona. ¿El recorrido entra como un ítem más de observaciones? El RO cerrado, ¿lo ve el cliente o no?» La última línea llegó cortada: se leyó así, y se le pidió que lo confirme.

**Lo que se vio en la base de pruebas.** Desde el 10/12 a las 21:54 no había nada nuevo: probó sobre la versión anterior al arreglo de los dedos. Nunca se guardó un trazo a mano ni un texto. No creó ninguna recorrida (las dos que hay son de octubre). La base acepta crear una recorrida y anotarle una observación (probado con el cargo de la app, deshaciendo todo): lo que fallaba era la pantalla.

**Lo que cambió.**

- **La letra del mark-up se elige** («tipo de letra» se leyó como tamaño): **Muy chica, Chica, Mediana y Grande**, en el renglón de la barra, con las herramientas «Texto» y «Cuadro de texto». Es de cada texto: con «Elegir» se le cambia a uno ya escrito. La última usada queda recordada en ese aparato. Sale igual en la pantalla, en el PDF y en el dibujo sin guardar. En la base es `observacion_marcas.letra` (515): cuántas veces la mediana, y vacía cuando es la mediana, así que lo ya dibujado no cambia. La revisión nueva la copia (`documento_nueva_ronda`, igual a la de la 513 salvo esa columna).
- **Lo escrito en un cuadro se mide con el tamaño con que se escribe.** La letra de la app no crece pareja: más chica, cada letra ocupa en proporción más. Medir con la mediana y multiplicar dejaba lo escrito fuera del cuadro (visto con toques de verdad, con «Chica»).
- **Elegir con el dedo perdona más:** 26 píxeles alrededor de la tinta (14 con el mouse y con el lápiz), y 22 en los puntos de donde se estira. Cerca de una línea que está adentro de una nube se elige la línea, no la nube.
- **El trazo a mano elegido se ve y se agarra:** un marco punteado con cuatro esquinas. Arrastrando se mueve; de una esquina se estira. Antes solo tenía un borde amarillo fino, y nada de donde agarrarlo.
- **Con «El dedo mueve»** (lo que queda puesto, y recordado, después de usar el lápiz), un toque del dedo en «Elegir» ya elige; arrastrando sobre lo elegido se lo mueve o se lo estira, y en cualquier otro lado se mueve el plano. Antes el dedo no elegía nada.
- **El pin recién puesto ya es un pin:** redondo, del color de una observación abierta, con el número que va a tener. Antes era un círculo de borde punteado, que Safari dibuja desparejo.
- **«Empezar una recorrida» lleva a la solapa «Observaciones».** El formulario se abre solo ahí: desde «Planos», «Fotos de avance» o «Para aprobar» el botón parecía no hacer nada. **Esta pantalla es de todos, no solo del CDE** (`ModuloObservaciones.jsx`): es el único cambio de esta tanda fuera de `planos/`.

**Lo que se le contestó.**

- **Una recorrida es la visita** (el día, si fue interna o con el cliente, y quiénes fueron). **Cada cosa que se ve en esa visita es una observación más** de la lista, anotada en esa recorrida. Arriba de la lista se filtra por recorrida; al marcar un pin en un plano se elige «De qué recorrida».
- **El cliente ve, por su enlace, solo las recorridas «Con el cliente», y de esas solo las observaciones marcadas «La ve el cliente»**, abiertas o cerradas; en las cerradas puede decir si quedó conforme. Las de una recorrida interna no le llegan nunca.

**Lo que se encontró y no se tocó** (se le avisó).

- **Hoy una recorrida no se puede cerrar:** la base tiene dónde anotarlo (`cerrada_at`) y ningún botón lo hace. Lo que se cierra es cada observación. Se le ofreció el botón. Preguntó qué beneficio tenía y si sería cerrar al final; se le dijo que sí, al terminar la visita, y que hoy el beneficio es chico (en «De qué recorrida» saldrían solo las abiertas, y queda fijo lo que se vio ese día). Contestó **«Después»** (11/12/2026): se hace con la lista de entrega, donde cerrar la visita es firmar el acta.
- **Anotada desde la lista, una observación de una recorrida «Con el cliente» queda oculta al cliente** hasta tildar «La ve el cliente». Anotada desde el plano, en la misma recorrida, queda visible de entrada.
- **Cada trazo a mano es una forma aparte:** una palabra escrita a mano son varias, y se eligen de a una.
- La app dice «recorrida» y él dice «recorrido».

**Cómo se probó.** Las reglas, en `pruebas/observacionesEnPlanos.test.mjs`. La pantalla, simulada (jsdom). Con **toques de verdad** en un Chrome sin ventana, con datos inventados: de 14 comprobaciones la nueva pasa las 14; la de antes falla en 5 de las 10 que le tocan (el toque a 20 píxeles del trazo no lo elige; no hay de dónde estirarlo; con «El dedo mueve» el dedo ni elige ni mueve lo elegido; y adentro de una nube no se elige la línea). La 515, en una transacción deshecha y después aplicada en foreman-cde: las 11 marcas quedaron igual. **Sin probar: en un iPad de verdad, en Safari y con el Apple Pencil.** Cuál de las causas fue la que vio Hernán no se sabe: lo confirma él.

### En el teléfono: las pestañas y lo que se abre sobre el plano (11/12/2026, sin migración)

**Lo que dijo Hernán.** «En móvil no se ve completo el menú de opciones de observaciones, revisá.» No dijo cuál menú, así que se miró la pantalla entera antes de tocar nada: Observaciones con datos inventados, en un Chrome sin ventana, en tamaño de teléfono (320, 360, 375, 390 y 430 de ancho, y acostado), midiendo en cada paso qué se salía de la pantalla, qué quedaba recortado y a qué botón se le partía el nombre.

**Lo que mostró la pantalla.**

- **Las pestañas** (Observaciones · Planos · Fotos de avance · Para aprobar). Con «Planos», que la agregó el CDE, piden unos 420 píxeles en una fila, y un teléfono de 375 tiene 343. «Fotos de avance» quedaba en tres renglones y «Para aprobar» en dos; en un teléfono de 360, «Para aprobar» llegaba al borde de la pantalla; y en uno de 320 se salía: se leía «Pa / apro» y la pantalla entera se podía correr de costado. Con tres pestañas (sin el permiso del CDE) no se salían, pero los nombres también se partían.
- **Lo que se abre sobre el plano** —la tarjeta de una observación, o la que se está anotando— tenía de tope la mitad del alto del plano. En un teléfono de 375 × 667 la barra de arriba ocupa 190, y la mitad de lo que queda son 248: de la observación nueva, que mide 573, se veía menos de la mitad, con «Guardar» escondido abajo.
- **El cajón «Más» del menú de la app** (no es de Observaciones). Mide 722 de alto y en un teléfono se ven entre 450 y 680. «Gestión técnica», con Documentos y Observaciones, es el último grupo: para verlo hay que deslizar el cajón, y nada avisa que sigue.

**Lo que cambió.**

- **Las pestañas, en el teléfono, van de a dos por fila**, cada una con su nombre entero y 40 de alto; con tres, la última ocupa su fila. Es así hasta 480 de ancho. En la computadora y en el iPad siguen en una fila con la elegida subrayada, y si alguna vez no entran, la que sobra baja entera. No se deslizan de lado, como las de la obra: una fila que se desliza deja la última cortada. Las reglas están en `src/theme/tokens.css` (`.obs-solapas`); la elegida se marca con `aria-current`, porque un estilo puesto en el botón le gana a la regla del teléfono.
- **Lo abierto sobre el plano, en una pantalla chica, ocupa lo que necesite**, hasta la pantalla entera menos 10 de cada lado, y va también sobre la barra de arriba. Chica es menos de 760 de ancho o menos de 600 de alto: el teléfono, parado o acostado; el iPad no. Una tarjeta corta queda como estaba, con el plano a la vista. En 375 × 667 la observación nueva se ve entera (573 de 573).

**Lo que se encontró y no se tocó.**

- **El cajón «Más».** Es el menú de toda la app (`src/components/Sidebar.jsx`), para todos los cargos: se le mostró a Hernán y se le preguntó. Contestó que sí: está en la sección que sigue.
- **La barra de arriba del plano ocupa cinco o seis renglones en el teléfono** (de 190 a 224 de alto). Se ve completa, pero le saca lugar al plano.
- En un teléfono de 320, el botón «Fotos de cómo va la obra» parte su nombre en dos renglones. Se ve entero.

**Cómo se probó.** Las reglas, en `pruebas/observacionesEnPlanos.test.mjs`. La pantalla entera, recorrida de nuevo en los mismos tamaños: las cuatro pestañas (y las tres) entran enteras en 320, 360, 375, 390 y 430; acostado, en el iPad y en la computadora la fila es la de antes. Con **toques de verdad** en tamaño de teléfono (320 × 568, 375 × 667, 390 × 844 y 667 × 375): la observación nueva ocupa lo que necesita, lo que no entra se desliza con el dedo, se escribe, «Guardar» queda a la vista y la observación se guarda. Las pruebas con toques en tamaño iPad siguen pasando (14 y 11). **Sin probar: en un teléfono de verdad ni en Safari.** Cuál era el menú que él decía no se sabe: lo confirma él.

### En el teléfono: el cajón «Más» del menú (11/12/2026, sin migración)

**Lo que dijo Hernán.** Al mostrarle el cajón cortado y preguntarle si también lo cambiaba: «Sí, mostrame cómo». Se le dibujaron dos salidas, con el menú de verdad y datos inventados, y eligió: «Sí, la A».

**Lo que mostró la pantalla.** Con el menú del Director (13 secciones) el cajón medía 722 y tenía de tope el 80% del alto. Enteras se veían 8 secciones en un teléfono de 320 × 568, 9 en uno de 375 × 667 y 12 en uno de 390 × 844, donde lo único cortado era, justo, Observaciones. Recién entraba entero desde 412 × 915.

**Las dos que se le dibujaron.**

- **A · De a dos por fila** (la elegida). Las 13 a la vista en todos los tamaños medidos.
- **B · La lista de siempre, más alta y con los renglones de 40.** Entraba entera recién desde 740 de alto; en 375 × 667 seguía faltando Observaciones, con un cartel que lo avisaba.

**Lo que cambió** (`src/components/Sidebar.jsx`, solo el cajón).

- **Cada grupo va en dos columnas.** Los grupos, los nombres y el orden son los mismos. Con las 13 secciones mide 500 y entra entero desde el teléfono más chico (320 × 568).
- **El tope es la pantalla menos una franja de 24 arriba**, que queda para tocar afuera y cerrarlo. Va en `%` del fondo y no en `vh`, que en el Safari del iPhone cuenta también lo que tapa su barra.
- **Cada botón tiene el alto de siempre (44), pero como mínimo.** Un nombre que no entra en media fila —«Órdenes de compra» en un teléfono de 360 o menos— baja a un segundo renglón dentro del mismo alto: la fila no crece. En 320 de ancho la letra es de 13, para que entre «Observaciones» en negrita.
- **El número de lo que espera va sobre el dibujito**, como en el botón «Más» de la barra. Al lado del nombre no entra: «Observaciones» con su número pide más que media fila. A quien le leen la pantalla se le dice «Observaciones, 2 pendientes».
- **Si no entra entero, lo dice.** Con el teléfono acostado quedan 351 de alto para 500: abajo aparece «Hay más abajo», hasta que se desliza al final.

**A quién le cambia.** Es el menú de toda la app: a todos los que entran desde un teléfono o desde un iPad parado (hasta 768 de ancho, que es donde la barra va abajo), con cualquier cargo. **No queda detrás del permiso del CDE: hay que decírselo en el «publicá».** En la computadora y en el iPad acostado no cambia nada. `Sidebar.jsx` también lo cambia ADMIN.

**Cómo se probó.** La cuenta, en `pruebas/cajonMasDelTelefono.test.mjs`: con las secciones que haya, el cajón tiene que entrar en 320 × 568; si un día no entra, la prueba se cae y dice qué hay que decidir. El menú de verdad, en un Chrome sin ventana: las 13 enteras en 320 × 568, 360 × 640, 360 × 740, 375 × 553, 375 × 667, 390 × 664, 390 × 844, 412 × 915, 430 × 932 y 768 × 1024. Con el menú que trae cada cargo de entrada: gerente 11, admin 12, arquitecto 10, arquitecto jr. 6 y residente 10, todas enteras; conductor y EHS no tienen «Más», porque lo suyo entra en la barra. Y con **toques de verdad**, 28 comprobaciones: abrir, elegir, cerrar con la X y tocando afuera, girar el teléfono con el cajón abierto, deslizar con el teléfono acostado, y que en la computadora el menú sea la columna de siempre. **Sin probar: en un teléfono de verdad ni en Safari.**

### La pantalla del proyecto: «Todo el proyecto» (10/12/2026, propuesta; espera el visto de Hernán)

**Lo que dijo Hernán.** «Este menú está extraño porque sale un pendiente… debería salir todo lo cargado referente al proyecto… planos cargados, imágenes, pines… ¿o cómo lo harías?»

Se le mostró dibujada, con datos de ejemplo; **no está programada**. Una pestaña nueva, la primera, **«Todo el proyecto»**, con tres bloques: los **planos cargados** (miniatura, revisión, y cuántos pines, sin pin y cambios tiene cada uno); **todas las observaciones** en filas cortas (las de un plano con su número de pin, las de recorrida con su foto; abiertas y cerradas, con quién las resuelve y su estado); y las **fotos** (las de las observaciones y las de avance). Las pestañas de hoy quedan para entrar al detalle.

### Publicado el 12/12/2026 (Hernán: «Publica»)

**Lo que dijo Hernán.** «Publica», al recibir el cajón «Más» en PRUEBAS CDE (BETA · 5e84800) con el aviso de que ese cambio es de toda la app y no queda detrás del permiso del CDE.

**Qué se publicó.** Todo lo de este apartado que estaba en PRUEBAS CDE: la entrega 1 con sus ajustes (migraciones 511 a 515), la misma pantalla, el mouse, el mark-up que se guarda solo, los dedos en el iPad, la letra y el trazo a mano, y lo del teléfono (las pestañas, lo abierto sobre el plano y el cajón «Más»). `main` quedó en **565e3ba**: es 7c98eb5 —`cde` con lo último de ADMIN traído ese día, `main` 2756ec5— más un commit sin cambios, porque Vercel no arma para producción un número que ya armó como vista previa. Las migraciones 511 a 515 ya estaban corridas en producción desde el 11/12: no hubo que correr nada.

**Qué se nota sin el permiso del CDE** (`cde.ver`), con cualquier cargo:
- «Observaciones» está en el menú en GESTIÓN TÉCNICA, con su permiso de siempre.
- En el teléfono y en el iPad parado, el cajón «Más» va de a dos por fila.
- En el teléfono, las pestañas de Observaciones van de a dos por fila.
- En Observaciones, «Empezar una recorrida» lleva a la pestaña donde se ve el formulario, y la lista vacía dice cómo se anota la primera.
- En la lista de permisos, «Documentos (CDE)» pasó a llamarse «Gestión técnica (CDE)», y «Observaciones de obra» está en ese grupo.

Lo demás —la pestaña «Planos», los pines, el mark-up y los cambios al plano— lo abre `cde.ver`.

**Cómo se comprobó.** `npm run revisar` sobre 7c98eb5: 2514 pruebas, ninguna falla. PRUEBAS CDE armó 7c98eb5 antes de publicar. Después, leyendo el programa público de producción: sirve 565e3ba, trae el cajón de a dos, las pestañas del teléfono y el permiso con su nombre nuevo, y se conecta a la base de producción. PRUEBAS ADMIN no tenía ningún cambio a medio probar: quedó igual a lo publicado.

**Sin comprobar.** Nadie entró todavía a «Planos» en el FOREMAN de verdad: Claude no entra con el PIN, y desde esta carpeta no se ve la base de producción. Que las 511 a 515 están corridas lo avisó el chat de ADMIN; si faltaran, «Planos» lo dice y no se rompe nada. Tampoco se probó en un teléfono de verdad ni en Safari.

**Qué no se publicó**, porque no está hecho: «Todo el proyecto» (espera el visto de Hernán), cerrar una recorrida, y las entregas 2 y 3.

### Lo que sigue

- **Entrega 2:** externos como responsables —de una observación o de un cambio al plano—, y que vean lo suyo por su enlace.
- **Entrega 3:** la lista de entrega (el §14, 2b): la recorrida «Entrega», su PDF, el avance, la conformidad del cliente, y el contratista que marca lo suyo por su enlace y el equipo lo verifica. Y **cerrar una recorrida** al terminar la visita: ya no recibe observaciones y queda como el acta de ese día (Hernán, 11/12/2026: «Después»). **Hecha el 16/12/2026, salvo la parte del contratista, que espera a la entrega 2: ver el §17.**
- **Después:** que los externos vean las marcas; y, si Hernán lo quiere, que FOREMAN mande el PDF por correo desde el servidor, con registro de a quién.

### Decidido por Claude, sin confirmar

- «Nueva revisión» la puede empezar quien edita el proyecto; marcar y pedir cambios, cualquiera que entra al proyecto, igual que anotar en Observaciones.
- Un pin lo corre, y un dibujo lo borra, quien lo hizo o quien edita el proyecto, y solo en la revisión abierta.
- En una revisión cerrada, la observación se ve con su estado de ese día y no se trabaja desde ahí; se trabaja en la abierta o en la lista.
- A quien no ve versiones anteriores (`cde.anteriores`), una revisión hecha sobre una versión vieja no le muestra el plano: le dice por qué.
- La fecha de una revisión es la del aparato (Quito), no la del servidor.
- Un cambio al plano tiene una sola persona que lo cambia (opcional). Lo corrige, le dibuja o lo descarta quien lo pidió o quien edita el proyecto; quien lo cambia todavía no tiene acciones propias.
- Lo incorporado se marca solo al empezar la revisión sobre una versión nueva; no hay un botón suelto de «incorporado».
- Las fichas «Todas» y «Pendientes» cuentan observaciones y cambios juntos.
- Los colores de los cambios (violeta, verde, gris) y la letra M.
- **Del 10/12, la misma pantalla.** La lista abierta de entrada y recordada por aparato; abajo del plano con la pantalla parada. Las tarjetas y los formularios, dentro de la lista. Las observaciones sin pin salen de la lista del proyecto solo para quien tiene `cde.ver`. El texto del dibujo es el texto del cambio. Escape no cierra la lista del costado: cierra el plano.
- **Del 10/12, el mark-up se guarda solo.** Un cambio se puede guardar sin decir qué hay que cambiar: dice «Cambio marcado en el plano» hasta que se lo diga. «Cerrar» guarda sin preguntar; con una observación a medio anotar, pregunta. Cada «Guardar» de un mark-up nuevo es un cambio (un número): para sumarle a uno que ya está, «Editar el dibujo». El dibujo sin guardar se anota en el aparato una semana. Las palabras de los botones y de los avisos.
- **Del 10/12, los dedos.** Que el plano siga con impulso al soltarlo, y cuánto. En Mark-up el dedo dibuja de entrada y el plano se mueve con dos (ya era así); el segundo dedo descarta el trazo empezado. El renglón «Con dos dedos se mueve y se acerca el plano.». Fuera de Mark-up, el lápiz mueve el plano como un dedo.
- **Del 10/12, el mouse.** La rueda siempre acerca, también con dos dedos en el panel táctil (como en los mapas), y no desplaza la hoja. Desde un pin no se arrastra. Dibujando, el plano se mueve con el botón del medio. La mano de puntero aparece solo cuando la hoja no entra entera.
- **Del 11/12 (515).** «Tipo de letra» leído como tamaño. Que se elija a mano entre cuatro tamaños —y cuáles—, en vez de calcularlo solo según el papel o según cuánto se acercó el plano; que sea de cada texto y que el aparato recuerde el último. Cuánto perdona el dedo (26 y 22 píxeles). El marco punteado y las esquinas del trazo a mano, y que se estire libre, sin guardar la proporción. Que con «El dedo mueve» el dedo elija con un toque y agarre lo elegido. Cómo se ve el pin recién puesto. Que «Empezar una recorrida» cambie de solapa, en una pantalla que también usa ADMIN.
- **Del 11/12, el cajón «Más».** Hernán vio el dibujo y eligió: de a dos por fila, el número sobre el dibujito y «Órdenes de compra» en dos renglones en un teléfono angosto. Sin confirmar: la franja de 24 arriba; el cartel «Hay más abajo» y su aspecto; la letra de 13 en el teléfono de 320; lo que se le dice a quien le leen la pantalla («…, 2 pendientes»); y que la prueba se caiga el día que el cajón deje de entrar en 320 × 568.
- **Del 11/12, el teléfono.** Las pestañas de a dos por fila, en vez de deslizarse o de acortarles el nombre, y su aspecto (un bloque gris con la elegida en blanco). Que el cambio sea hasta 480 de ancho. Que lo abierto sobre el plano tape la barra de arriba, y que «pantalla chica» sea menos de 760 de ancho o de 600 de alto.
- **Del 10/12 (514).** «Observaciones» conserva su permiso propio: solo cambió de grupo en el menú y en la lista de permisos. La observación general cuelga de la revisión abierta de ese plano (se anota desde un plano, no suelta). El borrador saca enteras las formas que toca, salvo el lápiz; adentro de una nube no hay nada que borrar. El tamaño de la letra del mark-up era fijo (desde la 515 se elige). Cancelar un dibujo con cambios pregunta antes. El PDF trae lo que se está mirando, sin elegir hojas. Mandar es compartir desde el aparato: sin envío desde el servidor y sin registro de destinatarios. Los enlaces de WhatsApp y de correo llevan solo la lista en texto, sin destinatario.

## 16. Módulo 3: consultas al diseñador (entrega 1 publicada el 15/12/2026, adentro de Observaciones)

**Dónde está.** Hernán aprobó el diseño el 12/12/2026: a «¿Programo la entrega 1 de Consultas con estas propuestas?» contestó «Ok». La **entrega 1 está programada y mandada a PRUEBAS CDE** (foreman-cde.vercel.app) ese mismo día, y el 14/12 se volvió a mandar **con Consultas adentro de Observaciones** (la A, abajo). **Está publicada desde el 15/12/2026** (abajo, «Publicada»): donde más abajo dice «en PRUEBAS CDE» o «sin publicar», así estaba al escribirlo. La migración 516 está corrida en foreman-cde y en producción. La entrega 2 no está empezada.

**Lo que quedó abierto (13/12/2026).** En vez de probarla, Hernán preguntó: «Consultas y observaciones son distintos?? Podrían se rio mismo no?» (se leyó: «¿podrían ser lo mismo?»). Se le contestó con tres ejemplos (una observación espera que alguien arregle algo en la obra y se cierra con la foto de cómo quedó; un cambio marcado sobre el plano espera que el diseñador corrija el dibujo; una consulta espera una respuesta escrita, que no se corrige y lleva su impacto) y con tres maneras de juntarlas: **A**, «Consultas» como una pestaña más adentro de Observaciones, sin entrada propia en el menú, y desde una observación «Consultar al diseñador»; **B**, una sola lista con las dos; **C**, como está, dos entradas en el menú. Se le recomendó la A. El 14/12 escribió «retomamos esto?», se le mandaron las tres dibujadas y contestó: **«La A y lleva lo pendiente a admin»**.

**La A, programada (14/12/2026).**

- **«Consultas» es una pestaña más de cada proyecto de Observaciones**, la última: Observaciones · Planos · Fotos de avance · Para aprobar · Consultas, con el número de las que esperan algo de quien mira en ese proyecto. Adentro, la misma lista y la misma ficha de antes, sin el título ni el selector de proyecto; «Nueva consulta» ya sabe de qué proyecto es.
- **Salió del menú.** El número de «Observaciones» en el menú suma las observaciones que tiene encima la persona y las consultas que le esperan. El cajón «Más» del teléfono vuelve a tener catorce secciones (mide 500; al teléfono más chico le sobra una fila).
- **En la primera pantalla de Observaciones**, cada proyecto dice cuántas consultas le esperan a quien mira («3 consultas te esperan»).
- **«Consultar al diseñador», en cada observación abierta.** Arma la consulta con la observación puesta, el asunto con su título y, si la observación está marcada en un plano, sobre ese plano. La pregunta la escribe la persona.
- **Cada una muestra a la otra.** La observación lista sus consultas (número, asunto, a quién, plazo y estado) y, sin abrirla, dice «CONSULTADA» mientras espera respuesta y «CON RESPUESTA» cuando el diseñador contestó y falta cerrarla. La consulta dice «Salió de la observación», con su estado de hoy y las fotos de cómo estaba, y «Ver la observación» lleva a ella (aunque esté cerrada).
- **Lo que pidieron desde Documentos** («Consultar sobre este documento», o abrir una consulta de la ficha) cae en la pestaña «Consultas» de ese proyecto.
- **En la base (516, corregida antes de correrla en producción):** `consultas.observacion_id`, unida a `obra_observaciones` con `on delete set null`, y `observacion_titulo`, el título copiado al nacer. Borrar la observación deja la consulta, que sigue diciendo de dónde vino. `consulta_nueva` recibe la observación y comprueba que sea de ese proyecto.

**«Llevá lo pendiente a admin».** Se leyó así: cuando la A esté en PRUEBAS CDE, pasarle al chat de ADMIN la migración 516 para correrla en producción y preguntarle a Hernán por publicar Consultas. **No es un «publicá»**: nada va a `main` sin que lo diga después de verla. Si quería decir otra cosa, lo aclara él.

**La 516, corrida en producción (14/12/2026).** Con la A ya en PRUEBAS CDE (cde = b524adc) se le pasó el aviso al chat de ADMIN. Hernán le dio el sí en ese chat, y ADMIN corrió solo la 516, con el archivo de `origin/cde` b524adc. Lo que ADMIN comprobó después, solo leyendo: las cuatro tablas con su protección, una regla de lectura cada una y vacías; las 19 funciones `consulta_*`, que no se pueden usar sin sesión; y la 516 anotada. **Ese sí fue para la migración, no para el código**, que siguió esperando su «publicá» en el chat de CDE. Desde CDE no se miró producción: es lo que informó ADMIN.

**Publicada (15/12/2026).** A «¿Publico Consultas (con la A) en el FOREMAN de verdad, o lo probás antes en PRUEBAS CDE?» Hernán contestó **«PUBLICA»**. `main` se había movido dos veces desde lo que estaba en PRUEBAS CDE (b524adc): primero a 8e34ab2 (cuentas por pagar de Oficina y un ajuste de la orden de cambio) y, mientras se publicaba, a 3e0f676 (la deuda con proveedores y «Lo que deja esta orden»). Las dos veces se trajo con `npm run traer-admin`, sin choques (coincidían `src/lib/permisos.js` y `src/App.jsx`, en renglones distintos), se corrió la revisión completa (2.805 y 2.825 pruebas, sin fallas) y se esperó a que PRUEBAS CDE la armara (ddc79d4 y 8b5f0fc). Se publicó con un commit vacío encima, **022295c**, mandado primero a `main` y después a `cde`. Comprobado: Vercel lo armó para Production, y la dirección del FOREMAN de verdad sirve 022295c con las pantallas de Consultas adentro. Lo publicado es, en los archivos del CDE, **lo mismo que estuvo en PRUEBAS CDE como b524adc** (sin una sola diferencia en `src/modules/consultas`, `observaciones`, `documentos`, el menú, los estilos, el aviso ni la 516). **No comprobado:** entrar al FOREMAN de verdad (pide su PIN) y el correo de aviso saliendo de verdad; ahí sí sale, cuando quien pregunta tilda «Avisarle por correo» y la consulta es para alguien del equipo.

**Con lo de ADMIN al día (14/12/2026).** Se trajo `main` (ddff49c, veinticinco cambios) a `cde`. Chocaban cuatro archivos y quedó lo de los dos: `api/aviso.js` (la puerta reparte también `pago`, `oficina` y `consulta`), `Sidebar.jsx`, `App.jsx` (el menú recibe el número de Oficina y el de Consultas) y la prueba del cajón «Más». El cajón del teléfono quedó con quince secciones (2, 3, 7 y 3): Oficina fue al lado de Tablero sin abrir fila, y con Consultas medía 544, **justo** lo que deja el teléfono más chico (320 × 568). Con la A, Consultas salió del menú: se ven catorce a la vez (2, 3, 7 y 2), mide 500 y vuelve a sobrar una fila.

**Al publicar, primero la 516 y después el código.** (Se hizo así: la 516 el 14/12 y el código el 15/12.) La 516 solo agrega tablas y funciones: correrla antes no cambia nada de lo que ya anda. Al revés sí se nota: con el código publicado y sin la 516, cada vez que alguien con el CDE abre FOREMAN se pide el número del menú a una tabla que no existe, y en el FOREMAN de verdad eso es un aviso de error («falta una tabla») para Hernán. Por lo mismo, el número del menú se pide solo para quien tiene `cde.ver` (`conElCde` en `App.jsx`), no para todo el equipo. Con la A pasa lo mismo al entrar a un proyecto de Observaciones: quien tiene el CDE pide ahí las consultas de sus observaciones. Quien no lo tiene no pide nada de Consultas (comprobado en el navegador).

**Lo que dijo Hernán.** «Siguiente punto del prompt», el 12/12, con el módulo 2 recién publicado. El punto que sigue en su prompt: «3. Consultas al diseñador (RFIs): pregunta, documento o rubro, responsable (puede ser externo), plazo, respuesta oficial e impacto estimado en costo y plazo». En el encargo del 1/12 agregaba: «Más adelante podrá generar una orden de cambio con el flujo de ADMIN».

**Para qué sirve.** Hoy la pregunta al diseñador sale por WhatsApp o por teléfono, y la respuesta se pierde. Con esto cada pregunta tiene número, a quién se le hizo, para cuándo, qué contestó y si cambia el costo o el plazo. Se le mostraron dos pantallas dibujadas, con datos de ejemplo: la lista y una consulta respondida.

### Qué ya existe y se reutiliza

- **El número corrido por proyecto**, como el de los envíos (`documento_nuevo_envio`, 508): `RBG-CON-001`, dado en la base para que no se repita.
- **Los externos y su enlace** (`documento_accesos`, 503, y `api/_externo.js`): el externo no tiene cuenta; todo pasa por el servidor, que comprueba su enlace en cada pedido.
- **El aviso por correo** (`api/aviso.js`, `_aviso-envio.js`): sale solo si quien pregunta lo tilda, y nunca desde PRUEBAS.
- **La constancia en PDF** (`constanciaPdf.js`, con jsPDF) y **la historia que no se corrige** (`documento_movimientos`).
- **Los documentos y sus revisiones** (501) y **los rubros de la obra** (`obra_rubros`, de ADMIN: se leen, no se tocan).
- **Las fotos y los archivos**, en el depósito de siempre, como los de una observación.
- No hay nada parecido hecho: ni en ADMIN ni en el CDE existe una tabla de consultas.

### Qué es una consulta

- **La pregunta:** un asunto corto y el texto, con fotos o archivos.
- **Sobre qué:** un documento —queda anotada la revisión vigente ese día—, un rubro de la obra, los dos, o ninguno.
- **A quién:** una sola persona. Alguien del equipo, un externo que ya tiene enlace en el proyecto, u otra persona por su nombre.
- **Para cuándo:** una fecha. Al crearla se propone a 3 días hábiles y se puede cambiar. Pasada la fecha sin respuesta, se ve en rojo: «Vencida hace 2 días».
- **La respuesta oficial:** una sola en vigencia. No se corrige ni se borra: si cambia, se da otra y la anterior queda a la vista. Antes de responder se puede **pedir una aclaración**, que no cierra nada.
- **El impacto:** «¿Cambia el costo?» y «¿Cambia el plazo?», cada una con No, Sí o «Todavía no se sabe»; con Sí, el monto o los días estimados, de más o de menos. Lo escribe una persona: FOREMAN no calcula nada.

### Los estados

Abierta → Respondida → Cerrada. «Vencida» no es un estado: es una abierta con la fecha pasada. Desde Respondida se puede **volver a preguntar**, y vuelve a Abierta con fecha nueva. **Anulada**, con motivo: nada se borra, y conserva su número.

### Quién hace qué

| Qué | Quién |
|---|---|
| Preguntar | Cualquiera que entra al proyecto y tiene el permiso del CDE |
| Responder | A quien se le preguntó. Si contestó por WhatsApp, por teléfono o en obra, cualquiera del proyecto anota su respuesta, y queda dicho quién la dio, por dónde y quién la anotó |
| Anotar el impacto, cerrar, volver a preguntar | Quien preguntó, o quien edita el proyecto |
| Cambiar la fecha o a quién se le pregunta | Quien preguntó, o quien edita el proyecto. Queda en la historia |
| Anular, reabrir una cerrada | Quien preguntó, o quien edita el proyecto, con motivo |

### Dónde se ve

- **Adentro de Observaciones (la A, 14/12/2026):** en cada proyecto, la pestaña **«Consultas»**, detrás de `cde.ver`. Ya no tiene entrada propia en el menú. (Hasta el 14/12 era una sección más de GESTIÓN TÉCNICA, que abría con las de todos los proyectos.)
- Arriba, fichas con su cuenta: Todas, Esperan respuesta (con cuántas vencidas), Respondidas por cerrar, Cerradas; y «Solo las mías».
- **Las de todos los proyectos juntas:** un renglón al pie de la primera pantalla de Observaciones, «Consultas de todos los proyectos». Es la pantalla de antes, con su selector de proyecto.
- **El número:** las que esperan algo de quien mira (las que tiene que responder y las que preguntó y ya le respondieron). Va en la pestaña, en cada proyecto de la primera pantalla y sumado al número de «Observaciones» del menú.
- En cada observación: sus consultas, y «Consultar al diseñador».
- En la ficha de un documento: sus consultas, y «Consultar sobre este documento».
- **Se guarda solo:** lo que se escribe en una consulta nueva queda anotado en el aparato si se cierra a medio llenar; el impacto se guarda al tocarlo, sin botón.

### En dos entregas

1. **El equipo.** Preguntar, con documento, rubro y fotos; a alguien del equipo, a un externo o a otra persona por su nombre; la fecha; pedir una aclaración; la respuesta oficial, que da el responsable del equipo o que alguien anota cuando llegó por otro lado; el impacto; cerrar, volver a preguntar, anular; la lista de todos los proyectos; el número del menú; la constancia en PDF de cada consulta; y el aviso por correo al responsable del equipo, si se lo tilda. Migración 516.
2. **El externo responde solo.** En su mismo enlace de Documentos ve «Te consultaron», lee, pide una aclaración y responde, con archivos. Se le avisa por correo si se tilda «Avisarle», o se le manda el enlace por WhatsApp desde el aparato. Queda anotado cuándo la abrió. El documento de la consulta pasa a estar entre los que ve; si todavía estaba «En curso», queda «Liberado», igual que con un envío, y se avisa antes de mandar. Y **la lista de consultas en PDF**, para las reuniones de obra.

### Para después

- **Pasar una consulta con impacto a orden de cambio**, con el flujo de ADMIN: cuando se pueda tocar órdenes de cambio.
- Marcar el lugar exacto en el plano, con un pin de la consulta.
- Recordatorios automáticos al vencer, y las consultas en el resumen diario.
- Que el cliente vea alguna.

### Las tablas (migración 516, todas con `organizacion_id` y sus reglas)

- `consultas`: el proyecto, el número y el código, el asunto y la pregunta; el documento y su revisión, con el código y la revisión copiados; el rubro, con su número y su nombre copiados; **la observación de la que salió, con su título copiado** (14/12); a quién (usuario, externo con enlace o nombre); la fecha; el estado; la respuesta en vigencia; el impacto; quién preguntó, quién cerró y, si se anuló, por qué.
- `consulta_mensajes`: las aclaraciones y las respuestas, con quién la dio, por dónde y quién la anotó. Se agregan; no se cambian.
- `consulta_archivos`: las fotos y los archivos de la pregunta y de cada respuesta.
- `consulta_movimientos`: la historia.
- **El equipo solo lee las tablas; todo lo que se escribe pasa por funciones de la base**, todo o nada, que firman con la persona de la sesión y comprueban que quien llama vea la consulta: `consulta_nueva`, `consulta_aclarar`, `consulta_responder`, `consulta_volver_a_preguntar`, `consulta_cerrar`, `consulta_reabrir`, `consulta_anular`, `consulta_cambiar_fecha`, `consulta_cambiar_responsable`, `consulta_impacto` y `consulta_adjuntar`. No hay disparadores: una copia de respaldo se puede volver a cargar tal cual.
- No cambia ninguna tabla de ADMIN ni las del cronograma. A `obra_rubros` solo la lee, y del rubro guarda el número y el nombre copiados. A `obra_observaciones` la consulta queda unida, como ya lo están los pines de los planos (511): borrar una observación deja suelta a su consulta, y nada más.
- **La 516 ya está corrida en producción (14/12/2026): no se cambia más.** Lo que siga va en la **517** (la usó después el §18, junto con la 518; la próxima libre es la 519). Antes de eso se corrigió una vez, para sumar lo de la observación; en foreman-cde hubo que volver a aplicarla a mano, porque el programa de migraciones anota cada archivo una sola vez.
- El código: `src/modules/consultas/` (`reglas.js` las reglas, `datos.js` la base, `ModuloConsultas.jsx` la lista, `ConsultaNueva.jsx`, `FichaDeConsulta.jsx`, `ConsultasDelDocumento.jsx`, `ConsultasDeLaObservacion.jsx`, `DeLaObservacion.jsx` y `constanciaPdf.js`), la pestaña y el botón en `src/modules/observaciones/ModuloObservaciones.jsx`, `api/_aviso-consulta.js` (el correo, por `api/aviso.js?de=consulta`) y `pruebas/consultas.test.mjs`.

### Lo que decidió Hernán (12/12/2026, «Ok» a las cuatro propuestas)

1. **El nombre y las letras:** «Consultas», y el número `RBG-CON-001`. Las letras quedan en las constancias: después no conviene cambiarlas.
2. **La fecha que se propone:** a 3 días hábiles, sin contar sábado ni domingo.
3. **Quién anota el impacto:** el equipo, al leer la respuesta; no el diseñador.
4. **El cliente no ve las consultas.**

**Y el 14/12/2026:** de las tres maneras dibujadas de juntar Consultas con Observaciones, **«La A»**.

### Decidido por Claude, sin confirmar

- Una sola persona responsable por consulta; si hace falta otra opinión, se pregunta de nuevo o se cambia a quién.
- Los estados y sus palabras; que «Vencida» se calcule y no sea un estado.
- Que la respuesta que llegó por WhatsApp o por teléfono la pueda anotar cualquiera del proyecto, diciendo quién la dio.
- Que cerrar no obligue a anotar el impacto: lo pregunta en el mismo paso y acepta «Todavía no se sabe».
- No se muestra ninguna suma de los impactos: cada uno es una estimación de alguien.
- A quien no ve un documento por su cargo, la consulta le dice que es sobre un documento que no ve.
- En la entrega 1, un externo con enlace todavía no responde solo: su respuesta la anota el equipo.
- El borrador de una consulta nueva se guarda en el aparato, no en la base; el número se da recién al enviarla.

**Al programar la entrega 1 (12/12/2026), también sin confirmar:**

- **Quién la ve.** Una consulta sobre un documento la ve quien ve ese documento por su cargo (la regla de la 502), y eso vale también para quien preguntó y para a quien se le pregunta: antes de enviar, la pantalla avisa si la persona elegida no lo ve. En la pantalla, quien no entra a un proyecto no ve sus consultas, salvo las que preguntó o le preguntaron. (Reemplaza a «la consulta le dice que es sobre un documento que no ve».)
- **«Del equipo»** es quien tiene prendido el permiso del CDE: es quien puede entrar a responder. Se le puede preguntar aunque no entre a ese proyecto.
- **La aclaración.** Pedir una aclaración no cambia el estado: la consulta sigue abierta y pasa a tenerla quien preguntó, hasta que aclare. A quien se le preguntó no se le ofrece «Agregar una aclaración»: le toca responder o pedir que le aclaren.
- **Nada se corrige.** La pregunta queda como se envió (si salió mal, se anula y se hace otra); se le suman aclaraciones y archivos. Los archivos no se quitan. A una respuesta que ya no está en vigencia no se le agregan archivos.
- **Lo que llegó por otro lado.** Quien no es la persona a la que se le preguntó solo anota lo que esa persona dijo por otro medio, y tiene que decir por dónde (WhatsApp, teléfono, correo, en obra, en una reunión o por otro medio).
- **De «otra persona, por su nombre»** se guarda el nombre y la empresa; no su correo ni su teléfono.
- **El impacto** se anota recién cuando hay respuesta; se puede anotar también en una cerrada, y queda al volver a preguntar. El monto se escribe como lo escribe una persona («1.250,50»), con «Sube» o «Baja» y «Suma» o «Resta», y la pantalla repite lo que entendió. Se guarda solo; lo que la misma persona cambia de seguido (diez minutos) es **una** línea de la historia, con de dónde partió y en qué quedó.
- **La fecha** es lo único que lleva botón («Cambiar la fecha»): escrita con el teclado pasa por fechas a medio poner.
- **Cambiar a quién:** se ofrece a cualquiera menos a quien preguntó y a quien ya la tiene. Quien edita el proyecto se la puede quedar.
- **Cerrar y anular.** Se cierra solo una respondida. Una anulada no vuelve. Una cerrada se reabre con motivo y vuelve a «Respondida».
- **«Respondida el…»** es el día en que la consulta dejó de esperar: si la respuesta se reemplaza, no cambia; si se vuelve a preguntar, se vacía. Con ese día se dice «a tiempo» o «2 días tarde».
- **Lo que se está escribiendo** —una respuesta, una aclaración— queda en el aparato hasta enviarlo. Si la base rechaza algo, el texto no se pierde.
- **El aviso por correo** lo pide solo quien preguntó, una vez, mientras la consulta está abierta y a alguien del equipo. Desde PRUEBAS no sale.
- **La constancia en PDF** sale en cualquier estado, con la pregunta, todo lo que se dijo después y el impacto.
- **El rubro** se elige en el presupuesto al costado, con buscador y sin precios (la regla de Hernán del 12/12: nunca en una lista desplegable). **El documento,** en un panel al costado con buscador.
- **La sigla del proyecto:** si falta, el formulario la propone y la guarda; es la misma de Documentos.
- **La lista:** «Todas» va de la más nueva a la más vieja; «Esperan respuesta», por fecha, la más atrasada primero. Va en columnas o en tarjetas según el lugar que tenga (840 px). Una anulada queda en la lista, tachada, para que no parezca que falta un número.
- **El proyecto del borrador** manda sobre el proyecto que se está mirando; «Consultar sobre este documento» pone el proyecto y el documento.
- **Los archivos:** hasta 25 MB cada uno; una foto HEIC se reconoce por el nombre.

**Al programar la A (14/12/2026), también sin confirmar:**

- **«Consultas de todos los proyectos»**, un renglón al pie de la primera pantalla de Observaciones. La lista de la A es de un proyecto por vez, y sin esto quedaban sin lugar las consultas de un proyecto que todavía no está en esa lista (un lead con documentos) y las que le hicieron a alguien en un proyecto a cuya obra no entra: tendría el número en el menú y nada que abrir.
- **Quien tiene el CDE y no ve Observaciones** conserva «Consultas» en el menú, con la pantalla de antes: si no, no tendría por dónde entrar. Nunca salen las dos entradas juntas.
- **El número de «Observaciones» en el menú** suma las observaciones que la persona tiene encima y las consultas que le esperan.
- **«CONSULTADA» y «CON RESPUESTA»** en la observación sin abrir. Con la consulta cerrada o anulada no dice nada.
- **«Consultar al diseñador» lo ve quien puede anotar en esa obra**, también en una observación ya cerrada, y se puede consultar más de una vez («Hacer otra consulta al diseñador»).
- **El asunto sale con el título de la observación; la pregunta no se llena sola.**
- **Las fotos de la observación no se copian a la consulta:** la consulta muestra las de «cómo estaba», como estén hoy. Un externo todavía no las ve (su entrada es de la entrega 2).
- **Si se borra la observación,** la consulta queda y dice «esa observación ya no está en la lista».
- **El correo de aviso** dice que está en Observaciones, en la pestaña «Consultas» de su proyecto o, si ese proyecto no le aparece, en «Consultas de todos los proyectos».
- **De paso se corrigió un error que ya estaba:** la recorrida elegida en un proyecto seguía elegida al entrar a otro, y «+ Observación» podía anotar la observación de un proyecto en la recorrida de otro. Ahora, al entrar a otro proyecto no queda nada del anterior; al volver al mismo —si se salió sin querer— lo que se estaba anotando sigue ahí, como antes.

**Al unir dos proyectos repetidos se pierden las consultas del que se va (encontrado el 15/12/2026, sin arreglar).** «Unir», del Pipeline (`src/lib/fusionarLead.js`, de ADMIN), muda al proyecto que queda lo de una lista de tablas y después borra el otro. En foreman-cde, 36 columnas apuntan a un proyecto y la lista tiene 8 de ellas; de las otras 28, 27 se borran con el proyecto. Entre ellas están las del CDE (`consultas`, `documentos`, `documento_accesos`, `documento_envios`, `documento_recibidos`, `documento_proyectos`) y varias de ADMIN (`obra_observaciones`, `obra_recorridas`, `obra_avance_fotos`, `obra_asistencia`, `obra_actas`, `cronograma_*`, `proyecto_archivos`, `aprobaciones_cliente`). Probado en foreman-cde, dentro de una transacción que se deshace, haciendo lo mismo que el código: un proyecto **sin documentos** se borra, y su consulta, su aprobación del cliente y sus 2 archivos desaparecen sin pasar al otro; un proyecto **con documentos** no se llega a borrar (la base lo impide, porque cada revisión sujeta su archivo), así que no se pierde nada, pero queda unido a medias, con el aviso «Se movió todo, pero no se pudo borrar…». No lo trajo esta publicación: con Documentos y con lo de ADMIN ya pasaba. No se tocó: «Unir» es de ADMIN, y se le pasó el dato a ese chat. Para mudar lo del CDE hace falta una función en la base, porque el equipo no escribe esas tablas directo.

**El arreglo se programó por una respuesta mal leída, y se sacó (15/12/2026).** Al final del mensaje de la publicación se le preguntó a Hernán si se preparaba el arreglo. Escribió un pedido sobre Sueldos (que es de ADMIN, y se le pasó a ese chat), después «SI PUBLICA» y, al pedirle que aclarara, «PRUEBAS CDE». Claude leyó las dos como un sí y lo programó: una función que mudaba juntos documentos, consultas y observaciones, con «Unir» preguntándole antes de tocar nada (migración 517, en PRUEBAS CDE como 5cbdd02). Al verlo, Hernán escribió: **«PORQUE HICISTE ESO DE UNIR? NO ENTIENDO PORQUE QUISIERA UNIR?»**. No lo había pedido. Se le explicó qué es «Unir» y se le dio a elegir; contestó **«SACALO»**.

- **Se sacó de `cde`** ese mismo día, deshaciendo el cambio: el código volvió a ser el publicado. Nunca llegó a `main`.
- **Quedó guardado** en el commit 5cbdd02 (rama `cde-unir`, solo en la computadora; el commit también está en la historia de `cde`), con la función, sus pruebas y su diseño, por si un día lo pide.
- **La 517 se quitó de foreman-cde** (la función y su anotación): el número 517 quedó libre, y después lo usó el §18.
- **No se publica ni se le insiste.** «Unir» sigue como estaba: lo de arriba sigue siendo cierto, y ADMIN lo sabe.
- **La regla que deja:** una respuesta que no nombra lo preguntado no es un sí. Se vuelve a preguntar, corto, y mientras tanto no se empieza. Y una pregunta sobre algo que Hernán no pidió no va al final de un mensaje largo sobre otra cosa.

**Lo que la A todavía no hace.** «Consultar al diseñador» está en la observación de la lista, no en la ficha que se abre sobre el plano: una observación sin pin que vive solo en la lista de su plano todavía no se puede consultar desde ahí. Y salir de la pestaña «Consultas» cierra el formulario o la ficha abierta: lo escrito queda guardado en el aparato, pero los archivos elegidos hay que volver a elegirlos.

**Probado antes de mandar la A (14/12/2026).** La 516 corregida, en foreman-cde, dentro de una transacción que se deshace: una sola `consulta_nueva`; la observación de otro proyecto o inexistente se rechaza; borrar la observación —como dueño y como alguien del equipo— deja la consulta con el título. Las pantallas, en un navegador con una base simulada: ir de la observación a su consulta y volver (también a una observación cerrada y desde la lista de todos los proyectos), pedir desde Documentos, borrar la observación, cambiar de proyecto, en computadora y en teléfono (375 de ancho), como dueño, como quien no entra a un proyecto, como quien solo mira, sin el CDE (no pide nada de Consultas) y con el CDE sin Observaciones. **Sin probar:** en un teléfono o un iPad de verdad, y con las fotos de verdad de una observación (en la prueba eran dibujos).

**Probado antes de mandarlo (12/12/2026).** La 516, en foreman-cde, dentro de una transacción que se deshace (quién puede y quién no, los estados que no pueden darse, la historia). Las pantallas, en un navegador de verdad con una base simulada: como dueño, como quien preguntó, como a quien se le preguntó sin entrar al proyecto y como quien solo mira; en computadora y en teléfono (también el de 320 × 568, donde el menú «Más» entra entero con la sección nueva). **Sin probar:** en un teléfono o un iPad de verdad, y el correo de aviso saliendo de verdad (desde PRUEBAS no sale).

**Hallazgo para después, sin tocar.** Los disparadores que ya tiene el CDE (por ejemplo `observacion_marca_coherente` y `documento_cambio_coherente`, de la 512 y la 513) rechazarían o renumerarían filas escritas por `scripts/restaurar-respaldo.mjs`. Consultas no tiene disparadores, así que no suma a ese problema; lo de las tablas anteriores queda por revisar cuando se pruebe una restauración.

## 17. Módulo 2, entrega 3: la lista de entrega, o punch list (publicada el 17/12/2026)

**Publicada el 17/12/2026**, junto con el §18 y el §19 (cómo se publicó está al final del §19). Donde más abajo dice «en PRUEBAS CDE» o «sin publicar», así estaba al escribirlo.

Hernán, 16/12/2026: «Hay algo relacionado a punch list?» y, a la pregunta de si se seguía con eso, «Sí punch list». Él le dice **punch list**; en las pantallas dice «Lista de entrega · punch list». Es el 2b del §14, aprobado el 9/12. Se hizo antes que la entrega 2 (Externos): lo del contratista por su enlace queda para esa entrega.

**Sin migración y sin tablas nuevas.** El tipo va en `obra_recorridas.tipo` (texto libre desde la 072: «entrega» entra sin tocar la base) y el cierre en `obra_recorridas.cerrada_at`, que existía desde la 072 y ninguna pantalla usaba. (La 517 y la 518 las usa el §18.)

**Dónde está.** Todo en `src/modules/observaciones/entrega/`: `listaDeEntrega.js` (las reglas; no trae nada de afuera, porque lo usan la pantalla de Observaciones y el enlace del cliente, que se cargan de entrada), `filasDeEntrega.js` (lo que va escrito en el PDF y en el mensaje), `pdfDeEntrega.js`, `datosDeEntrega.js` y `PanelDeEntrega.jsx`, que se carga recién al entrar a una lista de entrega.

### Qué hace

- **Un tipo de recorrido más, «Entrega».** Se ofrecía al empezar un recorrido a quien tiene `cde.ver`; **desde el mismo 16/12 ya no se ofrece ahí: el punch list tiene su entrada en el menú y se empieza desde ella (§19).** Cada punto de la lista es una observación de obra de las de siempre: su foto de cómo estaba y de cómo quedó, quién la arregla, su estado, y su pin si se anotó desde un plano.
- **El panel de la lista**, arriba de sus observaciones (`entrega/PanelDeEntrega.jsx`): «Faltan 7 de 32» con su barra, el detalle por estado, lo que contestó el cliente, y **por responsable** («faltan 2 de 3»; al final, «Sin responsable»).
- **Cada observación con su número en la lista**, antes del título.
- **«PDF de la lista»**, entera o «solo lo que falta»: la carátula con el avance, la tabla por responsable, la tabla N° · Observación · Cómo estaba · Cómo quedó · Estado (el número con el color de su estado, las fotos en su casillero y lo que dijo el cliente) y, después, cada hoja de plano que tiene pines de la lista, con el mismo número. Se manda con la ventana de «Compartir» del plano: compartir, descargar, o la lista escrita por WhatsApp o por correo.
- **El cliente la ve por su enlace**, en «Recorridas», como «Lista de entrega del…» con cuántos puntos son, cuántos se arreglaron y cuántos dio por buenos; y da por bueno cada punto ya arreglado, igual que en un recorrido «Con el cliente» (`api/portal.js` pide los dos tipos).
- **«Cerrar la lista»** al terminar la visita: ya no recibe observaciones (ni desde la lista ni desde un plano), no se borran las que tiene, y se siguen resolviendo y verificando. La cierra y la vuelve a abrir quien edita el proyecto. Queda con un candado en su ficha.

### Lo que NO hace todavía

- **El contratista por su enlace** (ver los suyos, subir la foto de cómo quedó, marcar resuelto): al 16/12 a la mañana esperaba a la entrega 2. **Hecho el mismo 16/12, ver §18:** Hernán preguntó si la lista les llegaba a los responsables y eligió que cada uno la vea entera.
- **Cerrar un recorrido «Interno» o «Con el cliente».** El cierre se ofrece solo en la lista de entrega.
- **En el enlace del cliente no sale el número de cada punto** ni el PDF.

### Decidido por Claude, sin confirmar

- **«Falta» es todo lo que no está verificado.** «Resuelta» es que dicen que está: en una entrega vale que alguien fue a verlo. Lo anulado no cuenta ni en el total.
- **El número de la lista** va por orden de anotación y no cambia: la anulada conserva el suyo. **No es el mismo número que el del pin en el visor del plano**, que cuenta por documento: en el PDF de la lista los pines llevan el número de la lista, y en la observación abierta se ven los dos («5.» y «Ver en el plano … · N° 2»).
- **Todo punto de una lista de entrega lo ve el cliente de entrada** (se le puede sacar la marca a cada uno, como siempre).
- **En una lista de entrega se ven también las observaciones anotadas en un plano sin pin.** Es una excepción a la regla del 10/12 («que se vean en el listado lateral, no afuera»), solo para las entregas: un punch list al que le faltan renglones no sirve.
- **La lista sigue en el orden de Observaciones** (lo más urgente arriba), no por número; en el PDF va por número.
- **El pin que se dibuja** es el de la revisión abierta de Observaciones de ese plano; si ahí no tiene, el más nuevo. De una anulada no se dibuja. Una hoja sale solo si la persona ve ese documento, en la versión del pin (una anterior, solo con `cde.anteriores`) y si se puede dibujar: un CAD sin su PDF al lado no sale, y la observación queda igual en la tabla.
- **De cada observación van al PDF la primera foto de cómo estaba y la primera de cómo quedó**, achicadas a 640 píxeles.
- **Cerrar no guarda quién cerró**, solo cuándo. Y lo cuida la pantalla, no la base: no hay un disparador que rechace una observación en una lista cerrada.
- **Quien no tiene `cde.ver`** ve ese recorrido como uno más en Observaciones, con su nombre «Punch list» (hasta el §19 decía «Entrega»), sin el panel ni los números; si está cerrado, tampoco le deja anotar.
- **Lo que ve el cliente** dice «puntos» («11 puntos · 5 arreglados · 2 que diste por buenos»); adentro de FOREMAN dice «observaciones».

### Encontrado de paso, sin tocar (es de ADMIN)

- **En un recorrido «Con el cliente», lo que se anota desde la lista no queda visible para el cliente** hasta que alguien le marca «La ve el cliente» en la observación: el formulario manda siempre «no», y eso le gana al tipo del recorrido (`ModuloObservaciones.jsx`, `NUEVA.visible_cliente`). El comentario de `crearObservacion` dice lo contrario. En la lista de entrega se manda «sí» a propósito. Lo de «Con el cliente» no se cambió: decide qué ve un cliente.

**Probado antes de mandarlo (16/12/2026).** Las reglas, con 24 pruebas (`pruebas/listaDeEntrega.test.mjs`). En foreman-cde, solo leyendo: las columnas de `observacion_marcas`, que `obra_recorridas.tipo` no tiene regla que rechace «entrega», y sus permisos. Las pantallas, en un navegador de verdad con una base simulada y planos inventados: el panel en la computadora y en un teléfono, cerrar y volver a abrir (una sola escritura, `cerrada_at`), anotar una observación (queda en la lista y visible para el cliente), la lista vacía, sin `cde.ver`, alguien que entra solo a mirar, el enlace del cliente, y el PDF entero y de «solo lo que falta», hoja por hoja (fotos acostadas y paradas, una foto que no carga, un plano de dos hojas, uno que es una imagen, un CAD solo y una anulada con pin). **No se probó** con fotos y planos de verdad, ni en el iPad, ni el botón «Compartir» del aparato.

## 18. La lista de entrega les llega a sus responsables, por un enlace (publicado el 17/12/2026)

**Publicado el 17/12/2026**, junto con el §17 y el §19 (cómo se publicó está al final del §19). Donde más abajo dice «en PRUEBAS CDE» o «sin publicar», así estaba al escribirlo.

Hernán, 16/12/2026, al ver el punch list: «El punch list llega a todos los responsables mediante un link, así todos tienen la misma info hecha en el recorrido?». Se le contestó que todavía no —FOREMAN no le mandaba la lista a nadie: el equipo la veía adentro, el cliente por su enlace, y el contratista era un nombre escrito a mano— y se le preguntó: «A» (cada uno ve la lista entera), «B» (cada uno ve solo lo suyo) o «después». Contestó **«A»**. El 9/12 había aprobado, en el §14, que el contratista suba la foto de cómo quedó y marque lo suyo, y que el equipo lo verifique.

**Migraciones 517 y 518**, corridas en foreman-cde el 16/12/2026 y **en producción el 17/12/2026** (desde ADMIN, a pedido de Hernán): desde ese día no se cambian, y una corrección va en una migración nueva. La **517** (`entrega_avisos`) guarda a quién se le mandó cada lista. La **518** (`entrega_subidas`) lleva la cuenta de los permisos de subida que se le dan a un Externo; no tiene ninguna regla de lectura: la escribe y la lee solo el servidor. **En producción se corrieron las dos desde ADMIN antes de publicar el código:** sin la 518, un Externo no puede subir fotos (el servidor contesta «Todavía no se pueden subir fotos por acá»). La próxima libre del CDE es la **519**.

**Dónde está.** En el servidor, `api/_entregaDelExterno.js` (lo que ve y hace un Externo) y `api/_avisoDeEntrega.js` (el correo), enganchados en `api/_externo.js` y en `api/documentos.js` (`?hace=entrega`): siguen siendo once funciones de Vercel. En las pantallas, todo en `src/modules/observaciones/entrega/`: `responsablesDeEntrega.js` (las reglas, sin traer nada de afuera), `datosDeResponsables.js`, `MandarALosResponsables.jsx` (en el panel de la lista; se carga al abrirlo) y `ListaDelExterno.jsx` (en la página del Externo, `documentos/PortalExterno.jsx`; se carga solo si tiene alguna lista).

### Qué hace

- **El equipo** la ve en FOREMAN, como antes (desde el §19, en «Punch list», en el menú). Ahora además se le puede mandar un correo a cada uno con sus puntos y el botón «Abrir FOREMAN».
- **Un Externo la ve por su enlace de siempre**, el de sus documentos (`…/?docs=LLAVE`), sin cuenta ni PIN. Ve **la lista entera**: «Faltan 9 de 12», lo suyo arriba («Tenés 3 puntos a tu cargo: 2 por arreglar») y después los demás puntos, cada uno con su número —el mismo de la pantalla y del PDF—, dónde es, para cuándo, quién lo arregla, en qué está y sus fotos de cómo estaba y cómo quedó.
- **En lo suyo, y solo en lo suyo,** sube la foto de cómo quedó y lo marca resuelto, con una nota si quiere. La observación pasa a «Resuelta» con su nombre, la foto queda en «Cómo quedó» y en la conversación de la observación queda escrito «Lo marcó resuelto desde su enlace… Falta verificarlo». Verificar lo sigue haciendo el equipo.
- **Si el equipo le devuelve un punto («No quedó bien»), lo ve ahí mismo:** «El equipo lo revisó el 16 dic y no quedó bien: «dos tornillos quedaron flojos»». Para volver a marcarlo hace falta una foto nueva: la de antes ya la vio el equipo.
- **«Mandar a los responsables»**, en el panel de la lista, para quien edita el proyecto. Muestra a cada uno con cuánto le falta: los del equipo, los Externos y los nombres escritos a mano que todavía no son de ningún Externo; y dice cuántos puntos no tienen responsable. De cada Externo: su correo, hasta cuándo vale su enlace, si ya lo abrió y cuándo se le mandó. Desde ahí se le copia el enlace, se le abre WhatsApp con el mensaje escrito, se le pone el correo, se le extiende el enlace vencido, o se manda el correo a los tildados.
- **Al que está escrito a mano** se le da un enlace ahí mismo («Darle un enlace»: queda como un Externo del proyecto con ese nombre) o se dice cuál de los Externos que ya están es («Es un externo que ya está»: en sus puntos queda escrito ese nombre).
- **En la base de pruebas no sale ningún correo:** lo dice, y el enlace se puede copiar y abrir igual.

### Lo que NO hace

- **No le avisa al equipo cuando un Externo marca un punto.** Queda en la observación (estado, foto y nota); hay que entrar a verla.
- ~~Al anotar una observación, el contratista se sigue escribiendo a mano.~~ Desde el 23/12/2026 el Externo se elige de una lista, y lo que se escribe nuevo queda guardado (§28). El punto sigue siendo suyo por el nombre.
- **El Externo no ve los planos con los pines ni el PDF**; no borra una foto que subió ni desmarca lo que marcó. De lo que se conversó en un punto ve una sola cosa: por qué se lo devolvieron.
- **El WhatsApp no lo manda FOREMAN:** abre WhatsApp con el mensaje y el enlace escritos, y lo manda la persona.

### Decidido por Claude, sin confirmar

- **El enlace es el mismo de sus documentos**, no uno por lista: vale hasta su fecha y se desactiva en Documentos → Externos.
- **Un punto es de un Externo cuando lo escrito a mano es su nombre o el de su empresa**, sin mirar tildes, mayúsculas, espacios ni signos. No hay una tabla que lo diga. Si dos Externos son de la misma empresa y el punto dice la empresa, es de los dos.
- **De los demás, un Externo ve lo que también ve el cliente.** Lo que el equipo dejó solo para adentro no sale por ningún enlace, y lo anulado de otros tampoco. Lo suyo lo ve siempre. Por eso su «faltan 9 de 12» puede ser menor que el del equipo, y su correo dice el mismo número que su página.
- **Para marcar resuelto hace falta la foto de cómo quedó.** Adentro de FOREMAN el equipo puede marcar sin foto (pregunta antes); el Externo, no.
- **No ve** quiénes caminaron la obra, quién anotó cada punto ni lo que contestó el cliente de un punto ajeno. De los suyos sí ve si el cliente lo dio por bueno o dijo que todavía no.
- **Una lista cerrada** se sigue viendo y marcando: cerrada quiere decir que no recibe puntos nuevos.
- **«Darle un enlace»** lo crea por 30 días (se puede cambiar la fecha ahí mismo), sin ningún documento elegido y sin dejarle subir documentos.
- **El correo** sale al que está guardado —en la ficha del equipo o en el enlace—, nunca a uno escrito en el momento. Al Externo se le habla de usted, como en el correo de envío de documentos; su página lo trata de vos, como ya lo hacía. Queda tildado quien tiene algo por arreglar y todavía no recibió esta lista; volver a mandársela se tilda a mano. A la misma persona no se le manda dos veces en 90 segundos, ni a más de 40 de una vez.
- **A alguien del equipo sin correo en su ficha** no se le manda nada: la ve al entrar a FOREMAN.
- **Hasta 10 fotos de cómo quedó por punto**, de hasta 20 MB (se achican solas antes de salir).
- **Lo que sube un Externo tiene tope por día:** 20 permisos de subida por punto y 300 por enlace (cada permiso deja subir un archivo, se anote después o no). Al llegar dice «Hoy ya subiste muchas fotos por este enlace. Probá mañana…».
- **Si el equipo le devuelve un punto, ve el motivo que escribió el equipo** en «¿Qué sigue mal?», tal cual, y necesita una foto nueva para volver a marcarlo.
- **Mandar la lista por correo es de quien tiene prendido «Gestión técnica (CDE)»** (el Director, siempre): lo comprueba también el servidor. A la misma persona, hasta 5 veces por día y por lista.

### Lo que encontró una revisión aparte, antes de mandarlo (16/12/2026)

Con el código ya escrito, lo leyó entero un revisor que no lo había hecho, buscando por dónde un Externo podía ver o tocar algo ajeno. **No encontró ninguna forma:** ni el punto de otro, ni otro proyecto, ni lo que es solo para adentro, ni con un enlace vencido o desactivado. Encontró otras cosas, y se corrigieron:

- **Lo que se sube no tenía tope de verdad.** El peso y el tipo se miraban en lo que el pedido decía que iba a subir, y los permisos se daban sin fin. Ahora los permisos se cuentan (la 518) —el pedido se anota y después se mira en qué lugar quedó, así muchos pedidos a la vez no sacan más que el tope— y, al anotar la foto, se mira lo que quedó de verdad en el depósito: si no es una foto (JPG, PNG, WEBP o HEIC; un SVG no) o pesa más de 20 MB, se saca. El tope de 10 fotos por punto se vuelve a contar al anotarla, y dos avisos a la vez de la misma foto dejan un solo renglón.
- **Después de un «No quedó bien», la foto vieja seguía alcanzando** para volver a marcarlo. Ahora hace falta una de después, y se le dice por qué se lo devolvieron.
- **Hasta 40 correos seguidos chocaban con el tope del servicio de correo** (dos por segundo). Ahora salen de a uno, con una pausa y un reintento, y la pantalla los pide de a 20.
- **Un segundo toque podía volver a mandar** si la constancia no se había podido guardar. Ahora a quien ya le salió se le saca la casilla siempre.
- **Cualquiera con sesión podía pedirle al servidor que la mande.** Ahora hace falta tener prendido el CDE, y hay tope por día.
- **Con más de 1.000 fotos en las listas de un proyecto, las más nuevas no salían** (la base corta en 1.000 sin avisar). Ahora se piden por tandas, y solo las de las listas que ese Externo ve.
- **Una foto con dos puntos seguidos en el nombre** («Captura… p. m..png», como las llama la Mac) no se podía adjuntar nunca. Corregido acá y también en lo que sube un Externo a Documentos (`api/_externo.js`), que tenía el mismo defecto y ya estaba publicado.
- **El correo decía «ya están resueltos, falta que el equipo los verifique»** aunque estuvieran todos verificados o fuera uno solo. Ahora lo dice bien en cada caso.
- **`/api/documentos?hace=constructor`** se quedaba colgado un minuto: la puerta buscaba el nombre en un objeto común. Ahora solo conoce los tres que están en su lista.

**Queda así, a sabiendas:**

- **El enlace a cada foto dura 4 horas**, como en el resto de FOREMAN: quien lo copió puede seguir abriendo esa foto ese rato, aunque se le desactive el enlace.
- **El enlace a cada foto lleva adentro la carpeta y el nombre del archivo:** así los arma el depósito. No es una llave.
- **Que alguien edite o solo mire UN proyecto lo decide la pantalla**, como en el resto de FOREMAN: el servidor comprueba que tenga el CDE, no su nivel en ese proyecto.
- **Lo que se sube con un permiso y nunca se anota queda en el depósito** sin que nadie lo vea: por eso el tope de permisos. No hay todavía una limpieza de esos archivos.
- **Mirar lo que quedó en el depósito depende de que el depósito lo informe.** Si no contesta, la foto se anota igual: nadie se queda sin subir su foto por eso, y el tope de permisos sigue valiendo.

### Encontrado de paso, sin tocar (es de ADMIN)

- **`api/aviso.js` elige qué aviso mandar igual que lo hacía la puerta de Documentos:** `/api/aviso?de=constructor` se queda colgado un minuto y `?de=__proto__` da un error que le llega a Sentry. No expone ningún dato. El arreglo es una línea, y le toca al chat de ADMIN.

**Probado antes de mandarlo (16/12/2026).** Las reglas, con 27 pruebas (`pruebas/enlaceDeLaEntrega.test.mjs`), entre ellas que la regla de los nombres es la misma en el servidor y en la pantalla, y que la frase con que FOREMAN anota una devolución es la que busca el servidor. En foreman-cde: las columnas de verdad de `observacion_fotos`, `observacion_notas` y `obra_observaciones` (solo leyendo), y los permisos de la 517 y de la 518 adentro de una transacción que se deshizo: en la 517 el servidor guarda y lee, el equipo solo lee, y sin sesión no se ve nada; en la 518 solo el servidor, y al borrar un enlace se van sus permisos. El servidor de verdad (`api/documentos.js`) contra una base inventada en la memoria: 64 comprobaciones de lo que un Externo ve, lo que no puede (marcar el punto de otro, uno de un recorrido que no es una lista de entrega, sin foto, con la ruta de la foto de otro punto, con el enlace vencido, el Externo del mismo nombre en otro proyecto) los topes de subida (el archivo que no es una foto o pesa de más se saca, cinco pedidos a la vez con dos permisos libres dan dos, y sin la tabla de los permisos no se da ninguno), la devolución (con la foto de antes no se puede volver a marcar) y a quién le sale el correo (la pausa y el reintento, las cinco veces por día, y alguien con sesión pero sin el CDE). Y las dos pantallas en un navegador de verdad, contra ese mismo servidor: el bloque «Mandar a los responsables» entero (guardar un correo, extender un enlace, darle un enlace, «es un externo que ya está», copiar, mandar, mandar en la base de pruebas, con la sesión vencida, y alguien que entra solo a mirar, que no lo ve), los dos correos, y la página del Externo en tamaño de teléfono (subir una foto, marcar con una nota, ver que el equipo lo encuentra «Resuelta» con la foto y la nota, un Externo emparejado por su empresa, uno sin puntos y un enlace vencido). Después de los arreglos de la revisión se volvió a pasar en el navegador lo principal: subir la foto y marcar, devolverlo desde FOREMAN con el botón de verdad («No quedó bien»), ver el cartel con el motivo en la página del Externo, que sin una foto nueva no deje marcar, subir una con dos puntos seguidos en el nombre y volver a marcar; mandar los correos, y que a alguien sin el CDE le diga «No tenés permiso para mandar esta lista». **No se probó** con el depósito de archivos de verdad (la subida de la foto con su permiso, lo que el depósito informa de un archivo y sacarlo), ni un correo de verdad (en pruebas no salen), ni la cámara de un teléfono de verdad, ni un enlace que tenga documentos y lista a la vez.

## 19. El punch list tiene su entrada en el menú (publicado el 17/12/2026)

**Publicado el 17/12/2026**, junto con el §17 y el §18 (abajo, «Publicado»). Donde más abajo dice «en PRUEBAS CDE» o «sin publicar», así estaba al escribirlo.

Hernán, 16/12/2026, con el §17 y el §18 ya en PRUEBAS CDE: «en pruebas cde no veo nada nuevo». La versión era la correcta. Lo que pasaba: en foreman-cde no había ninguna lista de tipo «Entrega», y todo lo nuevo aparecía recién adentro de una, que había que empezar desde Observaciones eligiendo el tercer tipo de recorrido. A la pregunta de cómo dejarlo más a la vista contestó «Creo que punch list puede estar afuera» —se leyó mal, como «una pestaña del proyecto», y no se programó nada— y lo aclaró: **«quería decir que lo pongas en el menú principal… Digamos que las observaciones son internas o con el cliente en recorrido. Punch list tiene otro esquema distinto»**.

**Sin migración y sin tablas nuevas.** En la base no cambia nada: un punch list sigue siendo un `obra_recorridas` de tipo «entrega» y cada punto una `obra_observaciones` con su `recorrida_id`. Cambió dónde se ve y dónde se empieza. (La 517 y la 518 siguen siendo las del §18; la próxima libre del CDE es la **519**.)

**Dónde está.** El renglón del menú, en `src/components/Sidebar.jsx`. La pantalla es **la misma de Observaciones** (`ModuloObservaciones.jsx`) abierta con `punchList`: cada punto es una observación de obra —su foto de cómo estaba y de cómo quedó, quién lo arregla, su estado—, y escribirla dos veces sería tener dos lugares donde arreglar lo mismo. Qué va en cada entrada lo dicen las reglas de `entrega/listaDeEntrega.js` (`loQueVaEnCadaPantalla`, `listaQueSeAbre`, `punchListPorProyecto`, `repartirLasMias`); lo que lee de la base, `entrega/datosDelPunchList.js`, que se carga recién cuando se usa. En `src/App.jsx`: la vista `punchList`, el reparto de los pendientes y lo que Observaciones le pide a «Punch list».

### Qué hace

- **«Punch list» en el menú**, en Gestión técnica, debajo de Observaciones. Es del CDE: sale detrás de `cde.ver`. En el teléfono está en «Más».
- **Su lista de proyectos** pone arriba los que ya tienen punch list, con cuánto les falta («Faltan 7 de 32», «Completo · 32 puntos», «Sin puntos todavía»), y abajo los demás.
- **Adentro de un proyecto, solo el punch list:** sin pestañas y sin los recorridos internos ni con el cliente. Siempre hay una lista elegida —la más nueva que sigue abierta—, con su panel (cuánto falta, por responsable, el PDF, mandarla y cerrarla) y sus puntos. El botón de arriba dice «Punto». Otra visita es otra lista: «+ Otra lista».
- **Un proyecto sin punch list lo dice**, explica qué es y tiene en el medio el botón «Empezar el punch list». Una lista sin puntos dice «Tocá «Punto»…».
- **En Observaciones, un recorrido es interno o con el cliente.** «Entrega» ya no se ofrece, a nadie. A quien tiene la entrada «Punch list» no se le muestran ahí las listas ni sus puntos; si el proyecto tiene punch list, una línea lo dice con cuánto le falta —«El punch list de este proyecto tiene 13 puntos: faltan 10. Se ve en «Punch list», en el menú.»— y el botón «Ir al punch list» lleva a ese proyecto.
- **Los pendientes de cada uno se cuentan donde se resuelven:** los puntos de punch list que alguien tiene a su cargo van en el número de «Punch list» del menú y en un aviso aparte del Tablero («2 puntos de punch list para arreglar»), no en el de Observaciones.
- **El correo al equipo** («Mandar a los responsables») dice que la lista está en el menú, en «Punch list», y —para quien no tiene esa entrada— en Observaciones, como el recorrido «Punch list».

### Lo que NO hace

- **Desde un punto del punch list no se le consulta al diseñador.** En Observaciones sí.
- **No se anota un punto con pin desde «Punch list».** Desde un plano se sigue haciendo en Observaciones → «Planos», eligiendo la lista en «De qué recorrida» (ahí se llama «… · Punch list»). El punto anotado así aparece en «Punch list».
- **Las fotos de avance y «Para aprobar» siguen en Observaciones.**
- **Dos listas del mismo proyecto con la misma fecha se llaman igual** («Lista del 16 dic»): se distinguen por la cantidad de puntos.

### Decidido por Claude, sin confirmar

- **El lugar y el nombre:** «Punch list» (en la barra del teléfono, «Punch»), en Gestión técnica, justo debajo de Observaciones.
- **Quien NO tiene `cde.ver` lo sigue viendo en Observaciones**, como un recorrido más que ahora se llama «Punch list»: si no, el responsable de un punto que no tiene el permiso del CDE no tendría dónde subir su foto ni marcarlo resuelto. Sus pendientes se le siguen contando en Observaciones.
- **En «Punch list» no hay «Todas»:** se mira de a una lista, porque cuánto falta, el PDF, mandarla y cerrarla son de una.
- **Los puntos anotados en un plano sin pin se ven en «Punch list»** (la excepción del §17 sigue valiendo); una observación común sin pin sigue viéndose solo en la lista de su plano.
- **La lista de proyectos de «Punch list» cuenta juntas todas las listas del proyecto.** Si los puntos no se pueden leer, dice «Tiene punch list» y nada más.
- **El aviso del Tablero y el número del menú llevan a la lista de proyectos** de «Punch list», no directo al punto, igual que los de Observaciones.
- **Cuáles de los recorridos de una persona son un punch list se pregunta solo para quien tiene el CDE y tiene algo a su cargo en un recorrido.** Para los demás no hay un pedido más al entrar. Si no se puede saber, sus pendientes quedan todos en Observaciones.
- **El cajón «Más» del teléfono mide una fila más, 544,** que es justo lo que deja el teléfono más chico (320 × 568): ya había medido eso entre el 12/12 y el 14/12, con «Consultas» en el menú. No queda lugar para otra fila; la prueba del cajón se cae si se agrega.
- **Las frases del avance no cambiaron:** adentro de FOREMAN el panel sigue diciendo «6 abiertas · 2 por verificar».

**A quién le cambia.** Solo a quien tiene `cde.ver`. Para los demás cambia una palabra respecto de lo que estuvo en PRUEBAS CDE: el recorrido que decía «Entrega» dice «Punch list». En producción ese tipo no existía antes de publicar esto (un recorrido era «Interna» o «Con el cliente»), así que ahí no hay nada viejo que cambie de nombre.

**Probado antes de mandarlo (16/12/2026).** Las reglas nuevas y cómo está enganchado, con 9 pruebas más en `pruebas/listaDeEntrega.test.mjs` (33 en total), y las del cajón, de consultas, de los planos y del correo puestas al día. En un navegador de verdad, con los módulos de verdad sobre una base simulada (ninguna base de verdad): la entrada del menú; la lista de proyectos con y sin punch list; un proyecto sin lista, empezarla, anotarle un punto y verlo; «Otra lista»; Observaciones sin «Entrega» y con «Ir al punch list»; llegar a un punto de la lista más vieja de un proyecto con dos; los números del menú y los dos avisos del Tablero; alguien sin `cde.ver`; y en un teléfono de 320 × 568, la pantalla y el cajón «Más» (mide 544 y no hay que deslizar). **No se pudo probar desde acá:** PRUEBAS CDE con la sesión de Hernán, el iPad y un teléfono de verdad.

### Publicado el 17/12/2026 (Hernán: «Publica»)

**Lo que dijo Hernán.** «Publica», a la pregunta «¿Publico el punch list en el FOREMAN de verdad, con su entrada en el menú y el enlace para los responsables?», con todo en PRUEBAS CDE (BETA · 72916b5).

**Qué se publicó.** Los §17, §18 y §19 enteros: la lista de entrega, el enlace para los responsables y la entrada «Punch list» del menú. `main` quedó en **5489ae4**: es a2cac71 —`cde` con lo último de ADMIN traído ese día, `main` ec48c11, sin choques: ADMIN no había tocado ninguno de los archivos compartidos— más un commit sin cambios, para que Vercel lo arme como producción. Contra `main` son 35 archivos, todos del CDE.

**Las migraciones fueron primero.** La 517 y la 518 las corrió el chat de ADMIN en producción ese mismo día, tomándolas de `origin/cde`, cuando Hernán se lo pidió allá (según avisó ADMIN: «corre»). Lo que comprobó ADMIN, solo mirando: `entrega_avisos` con RLS, 0 filas, su única política (leer, para el equipo), anon sin permisos y el equipo solo con lectura; `entrega_subidas` con RLS, 0 filas, ninguna política, y anon y el equipo sin permisos; el registro de migraciones sin ninguna pendiente hasta la 518. Recién después se subió el código. **Desde ahora la 517 y la 518 no se cambian;** la próxima libre del CDE es la **519**.

**Qué se nota sin el permiso del CDE** (`cde.ver`):
- Nada de lo que ya se usaba cambia: en Observaciones un recorrido sigue siendo «Interna» o «Con el cliente».
- Si alguien con el CDE arma un punch list en un proyecto, quien no tiene el permiso lo ve en Observaciones como un recorrido llamado «Punch list», con sus puntos: ahí sube su foto y marca lo suyo.
- Una lista cerrada no recibe puntos nuevos.
- El cliente, por su enlace, ve las listas de entrega de su proyecto y da por bueno cada punto. Un Externo, por el suyo, ve las listas donde figura.

**Cómo se comprobó.** `npm run revisar` sobre a2cac71: 2.983 pruebas, ninguna falla. PRUEBAS CDE armó a2cac71 antes de publicar. Después, leyendo el programa público de producción: Vercel lo armó como Production, la dirección real sirve 5489ae4 y trae la entrada «Punch list».

**Sin comprobar.** Nadie entró todavía a «Punch list» en el FOREMAN de verdad: Claude no entra con el PIN, y desde esta carpeta no se ve la base de producción (que las dos migraciones están corridas lo avisó el chat de ADMIN). Tampoco se vio salir un correo de verdad —en producción «Mandar a los responsables» sí manda—, ni una foto subida por un Externo al depósito de verdad, ni un teléfono o un iPad de verdad.

**Qué no se publicó**, porque no está hecho: el resto de Externos (la entrega 2 del módulo 2), cerrar un recorrido interno o con el cliente, «Todo el proyecto» y la entrega 2 de Consultas.

## 20. Módulo 4: aprobación de materiales (la parte 1, publicada el 22/12/2026; la parte 2, en diseño)

**La parte 1 se publicó el 22/12/2026**, junto con el §21 y el §22 (cómo se publicó está al final del §22). Donde más abajo dice «en PRUEBAS CDE», «sin publicar» o «falta producción», así estaba al escribirlo.

**Dónde está.**

- **La parte 1 —la aprobación, con la cantidad final escrita a mano— está en PRUEBAS CDE desde el 22/12/2026,** con la 519 corrida ese día en foreman-cde (y solo ahí). Antes pasó por dos revisiones aparte (abajo, «Lo que encontraron dos revisiones aparte»). **No está publicada:** falta que Hernán la pruebe y diga «publicá»; para publicarla, antes hay que correr la 519 en producción, desde ADMIN y con su sí. En foreman-cde la lista empieza vacía; el proyecto para probar es «PISO 2 DINERS CLUB» (tiene obra, rubros y el enlace del cliente prendido).
- **La parte 2 —«dónde va y cuánto», sobre el plano— está en diseño.** El 20/12 se le mandaron tres dibujos más (abajo, en «La parte 2, dibujada»). **No se programa antes de su visto.** *(Su visto llegó el 28/12/2026 —«Sí, programala»— y se programó: está en el §41.)*

**Cómo se llegó.** El 17/12 se le mandaron cuatro pantallas dibujadas, con datos de ejemplo —la lista de un proyecto, un material esperando la revisión, uno aprobado por la revisión técnica y por el cliente y, por su pregunta de ese mismo día, dónde va cada material sobre el plano—, cuatro propuestas, y la pregunta de en qué orden programarlo. Ese mismo día dio una definición que manda sobre el diseño: **la cantidad final de un material, la que se ejecuta, no es la del presupuesto, que es siempre referencial** (abajo, en «Dónde va»). A la pregunta del orden (A, primero la aprobación; B, primero el plano) contestó el 20/12: **«Las d»**, cortado. Se leyó **«las dos»** —las dos partes—, se le dijo así, y se empezó por la aprobación, que no depende del plano. **El 21/12 lo confirmó: «Las do», «Dos», «Continua»; y el 22/12, «Contina».** Falta que confirme la lectura de «esta» (abajo). Sobre las cuatro propuestas no dijo nada: la parte 1 se programó con ellas, y están en «Decidido por Claude, sin confirmar».

**Lo que dijo Hernán.** «siguiente tema de el prompt CDE?», el 17/12/2026, con el punch list recién publicado. El punto que sigue en su prompt: «4. Aprobación de materiales (submittals): ficha técnica o muestra ligada a un rubro, ciclo técnico (aprobado, con observaciones, rechazado, reenviar) y luego, si corresponde, la aprobación del cliente con el mecanismo actual». El encargo del 1/12 decía además quién revisa: «ciclo de revisión técnica (…) por diseñador o fiscalizador». El 15/12, cuando preguntó qué quedaba del prompt, se le dijo que este era el punto siguiente y que se empezaba por el diseño.

**Para qué sirve.** Que antes de comprar o instalar un material se sepa si está aprobado, por quién, cuándo y con qué observaciones; y que eso no quede en un chat. Cada material tiene su número, su rubro, lo que se presentó, lo que contestó quien lo revisa y, si corresponde, lo que contestó el cliente.

### Qué ya existe y se reutiliza

- **El pedido de aprobación al cliente** (`aprobaciones_cliente`, migraciones 187, 188 y 191; `agregarTarea`, `mostrarAlCliente`, `pedirAprobacion` y `enlaceDelClienteDe`, en `src/modules/leads/proyecto.js`): un punto del checklist del proyecto con sus archivos, su fecha límite, el aviso por correo o WhatsApp y el registro de lo que el cliente contestó. Es el mecanismo que nombra el prompt, y el que ya usa Documentos para una revisión (`pedirAprobacionDelCliente`, en `src/modules/documentos/datos.js`).
- **«Para aprobar», en Observaciones** (`proyecto_entregas`, `PanelEntregas.jsx`): mandarle al cliente un plano, un cambio o un documento («una especificación, una muestra»). No tiene revisión técnica, rubro, número ni fecha límite. **Queda como está:** no se toca ni se usa para esto.
- **El número corrido por proyecto**, dado por la base, como `RBG-ENV-001` (508) y `RBG-CON-001` (516).
- **Los rubros de la obra** (`obra_rubros`, de ADMIN: se leen, no se tocan), elegidos al costado con el buscador del presupuesto, como en `ConsultaNueva.jsx` (regla del 12/12: nunca en una lista desplegable).
- **Los proveedores** (`proveedores`, de ADMIN: se leen el nombre y el número).
- **Los Externos y su enlace** (`documento_accesos`, `api/_externo.js`, `PortalExterno.jsx`), para la segunda entrega.
- **El aviso por correo** (`api/aviso.js?de=…`): se le suma `material`, sin función nueva en `/api` (van 11 de 12). Desde PRUEBAS no sale.
- **La constancia en PDF** (jsPDF, como `constanciaPdf.js` de Consultas) y la historia que no se corrige.
- **Los archivos:** cada uno, una fila de `proyecto_archivos` (carpeta «Materiales»), igual que cada revisión de Documentos. Así el visor, el enlace del cliente y su aprobación sirven sin cambios.
- **No hay nada parecido hecho:** ninguna tabla ni función lleva «material» en el nombre, y `MAT` no es la sigla de ninguna disciplina de fábrica.

### Qué es un material para aprobar

- **Qué es:** un nombre corto («Porcelanato 60×60 gris mate»). Con eso solo ya se puede anotar, y queda **«por presentar»**: sirve para armar al empezar la obra la lista de lo que habrá que aprobar. Se guarda solo, como una consulta: lo escrito a medias queda en el aparato.
- **De qué rubro:** uno o varios rubros de la obra. Se puede guardar sin rubro —un proyecto sin presupuesto cargado no tiene de dónde elegir— y la lista lo dice.
- **Lo que se presenta** (una presentación): la marca y el modelo, el proveedor (de la lista o escrito), la ficha técnica y otros archivos, fotos, si hay una muestra física y dónde verla, y una nota.
- **Quién lo revisa:** una sola persona. Alguien del equipo, un Externo que ya tiene enlace en el proyecto, u otra persona por su nombre. El prompt dice «diseñador o fiscalizador»: en FOREMAN no hay un cargo con esos nombres, así que se elige a la persona.
- **Para cuándo:** una fecha. Se propone a 5 días hábiles y se puede cambiar. Pasada sin respuesta, se ve en rojo.
- **Si también lo aprueba el cliente:** sí o no, en cada material.

### El ciclo técnico: cuatro respuestas

| Respuesta | Qué quiere decir | Qué pasa después |
|---|---|---|
| **Aprobado** | Va tal como se presentó | Si también lo aprueba el cliente, falta pedírselo. Si no, queda aprobado |
| **Aprobado con observaciones** | Va, respetando lo que se anote | Lo mismo que aprobado; la observación queda a la vista |
| **Reenviar** | Falta algo, o hay que corregir | Vuelve a quien lo presentó: «para reenviar». Se presenta de nuevo con el mismo número (2ª presentación) |
| **Rechazado** | Ese material no va | Queda rechazado. Si se propone otro, es una presentación nueva del mismo número |

Toda respuesta lleva su texto —obligatorio salvo en «Aprobado»—, puede llevar archivos, y **no se corrige ni se borra**: si cambia algo, se presenta de nuevo y lo anterior queda a la vista, con su fecha y su firma.

### Los estados

Por presentar → En revisión → Aprobado, Aprobado con observaciones, Para reenviar o Rechazado. Si también lo aprueba el cliente, después de la aprobación técnica: Falta pedirle al cliente → Espera al cliente → Aprobado, o Lo observó el cliente (vuelve a «para reenviar», con lo que escribió). «Vencida» no es un estado: es una en revisión con la fecha pasada. **Anulado**, con motivo: nada se borra, y conserva su número.

En la lista, «Aprobado» en verde quiere decir que tiene todas las aprobaciones que le tocan: la técnica y, si corresponde, la del cliente.

### Quién hace qué

| Qué | Quién |
|---|---|
| Anotar un material y presentarlo | Cualquiera que entra al proyecto y tiene el permiso del CDE |
| Dar la respuesta | Quien lo revisa, si es del equipo. Si contestó por WhatsApp, por teléfono o mirando la muestra en la obra, cualquiera del proyecto anota su respuesta, y queda dicho quién la dio, por dónde y quién la anotó |
| Presentar de nuevo, pedirle al cliente, cambiar la fecha, quién revisa o los rubros | Quien lo presentó, o quien edita el proyecto. Queda en la historia |
| Anular | Quien lo presentó, o quien edita el proyecto, con motivo |

### El cliente

Solo en los materiales marcados «También lo aprueba el cliente», y recién después de la aprobación técnica: ahí aparece «Pedirle la aprobación al cliente». Hace lo mismo que Documentos con una revisión: entra un punto al checklist del proyecto con el número y el nombre del material, se le muestran los archivos de la presentación aprobada, y sale el pedido de siempre, con su fecha límite y su aviso. El cliente contesta en su enlace: «Lo apruebo» o con observaciones. La ficha del material lee esa respuesta del registro (`aprobaciones_cliente`): no se copia ni se agrega ningún disparador a esa tabla, que es de ADMIN.

### Dónde va: el material sobre el plano (Hernán, 17/12/2026)

**Lo que dijo,** mientras se armaba este diseño: «la aporbacion de materiales deberia tener un pdf plano dodne se pueda senalar en dodne va tal material? Bueno eso tb viene del REVIT...., en esta seleccion de materiales se puede ver en planta y paredes? con metrajes?».

**Lo que se le contestó,** con un cuarto dibujo:

| Lo que preguntó | La respuesta |
|---|---|
| ¿Un plano donde señalar dónde va cada material? | Sí. Se marca sobre el plano que ya está en Documentos, con el visor de planos de Observaciones, al que se le suman dos herramientas |
| ¿En planta y en paredes? | Sí. Un piso o un cielo raso es una **zona**, con el color del material. Una **pared**, en una planta, es una línea: se marca la línea sobre la pared y se escribe el alto; o se marca como zona en una hoja de alzados o cortes |
| ¿Con metrajes? | Todavía no. Para dar m², FOREMAN necesita la escala de cada hoja, y eso es el módulo 5 (medición sobre PDF), que no está hecho. Lo que se marque ahora sirve igual: se guarda la forma, y los m² salen de esas mismas zonas el día que la hoja tenga su escala |
| ¿Y Revit? | Es el módulo 6. Si el proyecto tiene modelo, los metrajes por material pueden venir de sus tablas, sin dibujar nada. Sin modelo, queda el plano en PDF, que siempre hay |

**Y enseguida preguntó:** «el plano es un pdf mio.. la medicion es mia? o la sacamos de foreman». Se le contestó que el plano es su PDF, el que sube a Documentos, y que la cantidad puede salir de tres lados. El cuarto dibujo se rehízo para mostrar las dos primeras lado a lado:

| De dónde sale la cantidad | Qué hace él | ¿Está hoy? |
|---|---|---|
| **La suya:** la que ya está cargada en el rubro del presupuesto (`obra_rubros.cantidad`, con su unidad) | Nada: FOREMAN la muestra al lado del material | El dato, sí. Mostrarlo va con «dónde va» |
| **La que mide FOREMAN,** sobre su PDF | Le da la escala una vez por hoja, señalando una medida conocida, y marca cada zona. FOREMAN hace la cuenta y la compara con la del presupuesto antes de cambiar nada | No: es el módulo 5 |
| **La de Revit,** de las tablas del modelo | Sube la tabla | No: es el módulo 6 |

FOREMAN no reconoce solo los ambientes de un PDF: alguien marca la zona, y FOREMAN mide. Que los proponga la IA está en su prompt entre los pendientes («mediciones propuestas por IA»).

**Su definición, al ver eso (17/12/2026):** «la del presupuesto no es siempre la final, esta es la final y que se ejecuta, el presupuesto siempre es referencial». Y enseguida: «pero la consulta es... sale del pdf... sale de revot o sale de in ingreso manual?? o las 3». Se le contestó **«las tres»**, y el cuarto dibujo se rehízo otra vez. «Esta» se leyó como la cantidad de la selección de materiales, la que acompaña a cada material sobre el plano: se le dijo así, y falta que lo confirme. **Esta definición manda sobre las dos tablas de arriba**, que quedan como se le contestó antes:

- **Cada material tiene su cantidad final,** con su unidad: la que se ejecuta. La del presupuesto se muestra al lado, como **referencia**, con la diferencia. **Ninguna pisa a la otra:** FOREMAN no cambia el presupuesto por lo medido, ni la final por lo presupuestado.
- **La final puede salir de tres partes, y cada material dice de cuál:**
  - **Del plano:** se marca la zona o la pared sobre el PDF y FOREMAN hace la cuenta. La escala se le da una vez por hoja, señalando una medida conocida.
  - **A mano:** la escribe quien ya la tiene medida. Queda quién la escribió y cuándo.
  - **De Revit:** de las tablas del modelo. Es el módulo 6, sin hacer.
- **Por eso la medición sobre el plano deja de esperar al módulo 5 y entra con «dónde va»:** la escala de la hoja, el área de una zona y el largo de una pared por su alto. Del módulo 5 quedarían los conteos, comparar cuando llega una revisión nueva del plano, y qué se hace con el presupuesto.
- **Corrige lo que decía el prompt del módulo 5** («cada medición … alimenta el presupuesto de ADMIN»): con esta definición, lo medido no reemplaza al presupuesto; es la cantidad final, y el presupuesto queda de referencia. Cómo llega esa cantidad final a lo que se compra o se planilla es de ADMIN, y no está definido.

**Cómo sería.** Desde un material, «Dónde va»: se elige un plano del proyecto —la revisión vigente— y se marcan sus zonas y sus paredes. Y al revés, cada plano muestra todos los materiales marcados en él, cada uno con su color, con una lista al costado que dice cuál es cada uno, en qué está su aprobación, su cantidad final con de dónde salió y, al lado, la del presupuesto. Un material sin cantidad final no muestra ninguna: FOREMAN no pone al lado de datos reales un número que nadie dio.

### Dónde se ve

- **«Materiales», con su entrada en el menú:** en GESTIÓN TÉCNICA, debajo de «Punch list», detrás de `cde.ver`. En el cajón «Más» del teléfono va al lado de «Punch list», en la media fila que queda libre: el cajón sigue midiendo 544 y entra en el teléfono más chico (lo cuida `pruebas/cajonMasDelTelefono.test.mjs`).
- **La primera pantalla:** los proyectos, cada uno con cuántos esperan revisión, cuántos hay que reenviar y cuántos esperan al cliente.
- **Adentro de un proyecto:** la lista, con las cuentas arriba y las fichas Todos, En revisión (con cuántas vencidas), Para reenviar, Esperan al cliente, Aprobados y Por presentar; y «Solo los míos».
- **El número del menú:** los que esperan algo de quien mira —los que le toca revisar y los que le devolvieron para reenviar—. Se pide solo para quien tiene `cde.ver`.
- **En PDF:** la constancia de cada material, con todas sus presentaciones y respuestas, y **la lista entera del proyecto**, para la reunión de obra.
- En las pantallas de ADMIN (el presupuesto, la orden de compra) no cambia nada.

### Por partes

1. **La aprobación (el equipo).** Anotar y presentar un material, con sus rubros, sus archivos, sus fotos y su muestra; quién lo revisa y para cuándo; las cuatro respuestas, que da quien revisa o que alguien anota cuando llegaron por otro lado; presentar de nuevo; pedirle al cliente con el mecanismo de siempre y ver qué contestó; anular; la lista de cada proyecto y la entrada del menú con su número; la constancia y la lista en PDF; y el aviso por correo a quien revisa, si es del equipo y se lo tilda. **Y la cantidad final de cada material, escrita a mano,** con su unidad y con la del presupuesto al lado como referencia: es la primera de las tres partes de donde puede salir, y no necesita el plano. Migración 519.
2. **Dónde va y cuánto, sobre el plano** (pedido y definición del 17/12/2026, arriba). La escala de cada hoja; las zonas y las paredes de cada material sobre un plano de Documentos; la cantidad final de cada material —medida en el plano o escrita a mano, con de dónde salió— y la del presupuesto al lado, como referencia; el plano con todos sus materiales y su lista; y el plano marcado, en PDF. Migración aparte. **Antes de programarla le toca su propio diseño y su visto:** cómo se da la escala, cómo se descuentan puertas y ventanas en una pared, y qué pasa con lo marcado cuando llega una revisión nueva del plano.
3. **Los Externos.** El diseñador o el fiscalizador Externo ve «Te pidieron revisar» en su mismo enlace, abre la ficha y las fotos y contesta él con una de las cuatro respuestas. Se le avisa por correo o se le manda el enlace por WhatsApp; queda anotado cuándo lo abrió. Y que un contratista presente un material desde su enlace.

**La cantidad final desde Revit llega con el módulo 6.** Del módulo 5 quedan los conteos, comparar revisiones del plano y qué se hace con el presupuesto.

### Para después

- Que en el presupuesto y en la orden de compra se vea si el material del rubro ya está aprobado, y que avise al comprar algo que no lo está. Son pantallas de ADMIN: se ve con ese chat.
- Armar la lista de una vez desde el presupuesto: elegir varios rubros y que nazca un material «por presentar» por cada uno.
- Consultarle al diseñador desde un material.
- Que la ficha aprobada quede también en Documentos.
- Recordatorios al vencer, y los materiales en el resumen diario.

### La parte 2, dibujada (20/12/2026; espera su visto)

Tres dibujos, con datos de ejemplo:

- **La escala de la hoja,** una vez por hoja: se tocan dos puntos de una medida conocida —una cota, un vano de puerta— y se escribe cuánto mide. Desde ahí FOREMAN sabe cuánto es cada cosa en esa hoja.
- **Cuatro herramientas** para marcar un material: **Zona** (un piso o un cielo raso: da m²), **Pared** (una línea sobre la pared y el alto escrito: da m²), **Línea** (una barredera o una cornisa: da m) y **Punto** (una grifería o una luminaria: da unidades).
- **La cuenta:** la cantidad final del material es la suma de lo marcado para él en todas las hojas, y dice de dónde salió. La del presupuesto queda al lado, como referencia.

Lo que se propuso con ellos, y que también espera su visto: que **las puertas y ventanas de una pared no se descuenten solas** —se marca lo que lleva el material, o se descuenta a mano—; que si un material ya tenía una cantidad escrita a mano, **la persona elija cuál es la final**; que al llegar **una revisión nueva del plano nada cambie solo** —lo marcado queda en la revisión donde se marcó y se avisa que hay una nueva—; y que **el presupuesto no se toque**.

### Las tablas (migración 519; corrida en foreman-cde y en producción el 22/12/2026: no se cambia más)

- `materiales`: el proyecto, el número y el código, el nombre, quién lo revisa (usuario, Externo con enlace o nombre), la fecha, si también lo aprueba el cliente y con qué punto del checklist se le pidió, el estado, la presentación en vigencia, quién lo anotó y, si se anuló, por qué.
- `material_rubros`: los rubros de cada material, con el número y el nombre copiados, sin atarlos.
- `material_presentaciones`: cada presentación, con su número de orden, la marca y el modelo, el proveedor, la muestra, la nota y quién la presentó; y su respuesta: cuál de las cuatro, el texto, quién la dio, por dónde y quién la anotó.
- `material_archivos`: los archivos y las fotos de cada presentación y de cada respuesta, apuntando a `proyecto_archivos`. **Mientras un material lo use, ese archivo no se borra desde los archivos del proyecto;** la base lo comprueba al terminar el cambio entero (`deferrable initially deferred`) y no en el momento: comprobado en el momento —así está la de Documentos, 501—, borrar el proyecto entero fallaba, porque sus archivos se van antes que sus materiales (probado en seco el 22/12/2026).
- `material_movimientos`: la historia.
- Como en Consultas (516): todas con `organizacion_id`; **el equipo solo lee, y todo lo que se escribe pasa por funciones de la base**, que firman con la persona de la sesión; sin disparadores; ninguna regla para `anon` hasta la segunda entrega. No cambia ninguna tabla de ADMIN.
- **A diferencia de Consultas, una sesión de la app que no dice quién es no firma** con lo que mande la pantalla: se le pide salir y volver a entrar con el PIN. Y **responder, sumar un archivo y anotar el pedido al cliente dicen sobre qué presentación son** (`p_presentacion`): si mientras tanto se presentó de nuevo, la base no lo acepta y la pantalla vuelve a cargar el material.
- **Y en `materiales`, la cantidad final:** el número (hasta cuatro decimales), su unidad, de dónde salió (`mano`, y para después `plano` y `revit`), la nota, quién la escribió y cuándo. La del presupuesto no se copia: se lee del rubro cada vez.
- Las pantallas llaman a doce funciones: `material_nuevo`, `_renombrar`, `_poner_rubros`, `_con_cliente`, `_presentar`, `_responder`, `_cambiar_revisor`, `_cambiar_fecha`, `_pedido_al_cliente`, `_cantidad`, `_adjuntar` y `_anular`. No hay ninguna que borre un material, una presentación ni un archivo.
- El código está en `src/modules/materiales/`, cargado con `React.lazy`, más la entrada del menú (`Sidebar.jsx`, `App.jsx`) y `api/_aviso-material.js`. Sus reglas las cuida `pruebas/materiales.test.mjs`.
- **Para «dónde va» (la parte 2, en otra migración):** `material_zonas`, con el material, el documento y su revisión, la hoja, si es una zona o una pared, la forma —sus puntos, en medidas de la hoja y no de la pantalla, para que después se puedan medir— y, en una pared, el alto. Tabla propia: no entra en `observacion_marcas`, que es de las observaciones y de los cambios al plano y va por revisiones con fecha. Además: la escala de cada hoja de cada revisión de un documento (cuánto mide en el papel una medida conocida), y en el material su cantidad final, con su unidad, de dónde salió —del plano, a mano o de Revit—, quién la dio y cuándo. La cantidad del presupuesto no se copia: se lee del rubro cada vez. El visor (`VisorDePlano.jsx`) tiene 1.293 renglones: las dos herramientas van en componentes nuevos, sobre lo que ya dibuja la hoja y atiende los dedos.

### Lo que encontraron dos revisiones aparte, antes de mandarlo (22/12/2026)

Una leyó la migración y la otra las pantallas. Todo esto quedó corregido antes de subir a PRUEBAS CDE, y cada punto tiene su prueba en `pruebas/materiales.test.mjs`:

- **Responder lo que no se vio.** Si alguien presentaba de nuevo mientras otro tenía la ficha abierta, la respuesta de este entraba a la presentación nueva, que no había visto. Ahora la respuesta, el archivo y el pedido al cliente dicen sobre qué presentación son, y la base rechaza los que llegan tarde. El borrador de la respuesta queda atado a su presentación: si cambió, la respuesta elegida se suelta y el texto se conserva, con un aviso.
- **Lo que se le escribe al cliente no le llegaba.** El texto se guardaba en el registro de aprobaciones, pero el enlace del cliente lee el del punto del checklist (`tasks.cliente_descripcion`). Ahora se escribe ahí, como hace ADMIN. **Lo mismo pasaba en Documentos (módulo 1, ya publicado) y se corrigió con este cambio.**
- **Al pedirle de nuevo, el cliente seguía viendo los archivos de la presentación anterior** en el mismo punto. Ahora esos dejan de mostrársele (no se borran) y se le muestran los de la presentación aprobada.
- **Pedidos a medias.** Antes de pedirle al cliente se vuelve a leer el material: si cambió mientras tanto, no se pide nada. Si un intento anterior dejó el punto creado y sin anotar, se usa ese en vez de crear otro.
- **«También lo aprueba el cliente» se podía sacar** después de presentar de nuevo, aunque al cliente ya se le hubiera pedido antes. Ya no.
- **Quién firma.** Una sesión de la app sin persona firmaba con el nombre que mandara la pantalla. Ya no entra.
- **Borrar un archivo de un material desde los archivos del proyecto** borraba primero el archivo de verdad y después fallaba la base: quedaba el renglón sin archivo. Ahora la pantalla de archivos avisa antes y no toca nada. Y la regla de la base se comprueba al terminar el cambio, para no trabar el borrado de un proyecto entero.
- **Lo escrito no se pierde:** si se anota un material y falla el paso de presentarlo, lo escrito queda guardado para su ficha; «Todavía no» cierra el panel de presentar sin borrar nada; si falla guardar los rubros, la selección queda en pantalla.
- **El presupuesto que no se pudo leer** se dice («No se pudo leer el presupuesto»), en vez de mostrar el material como si su rubro ya no existiera. Un rubro oculto en el control (`oculto`) sigue dando su cantidad de referencia.
- **Menores:** el verde de «Aprobado» no sale sin saber qué dijo el cliente; el orden de los pedidos al cliente es el de la base; una nota sin cantidad no se guarda y se dice; el código de un material no se corta después del 999; las formas a medias (cantidad sin origen, respuesta sin por dónde) no entran a la base.

**Queda como está, a propósito:** cualquiera del proyecto puede ponerse como quien revisa y responder. Es el diseño (quién revisa lo elige quien presenta, y se puede cambiar); queda escrito en la historia quién lo cambió.

### Lo que tiene que decidir Hernán

**Lo que espera hoy:** su visto a la parte 2, dibujada; y que diga si «esta» era la cantidad de cada material. (La parte 1 se publicó el 22/12/2026 sin que la probara antes en PRUEBAS CDE: falta verla con él en el FOREMAN de verdad.) («Las d» era «las dos»: lo confirmó el 21/12.)

**Las cuatro propuestas** (no las contestó; la parte 1 se programó así):

1. **El nombre y el lugar:** «Materiales», con su entrada en el menú debajo de «Punch list», y el número `RBG-MAT-001`.
2. **Las cuatro respuestas,** con esas palabras: Aprobado, Aprobado con observaciones, Reenviar y Rechazado.
3. **Quién da la respuesta:** quien revisa, si es del equipo; si la dio por WhatsApp o mirando la muestra en la obra, la anota cualquiera del proyecto, y queda dicho quién la dio y quién la anotó.
4. **El cliente:** se marca en cada material si también lo aprueba, y se le pide recién después de la aprobación técnica, con el pedido de aprobación de siempre.

**Y en qué orden se programa** (contestó «Las d» el 20/12: se leyó «las dos», y se empezó por la aprobación; el 21/12 lo confirmó: «Dos»). La primera vez se le dieron tres órdenes (A, por partes; B, todo junto; C, primero la medición) y no eligió: contestó con su definición de la cantidad final. Con ella se le volvió a preguntar, más corto (se le recomendó la A, una vez):

- **A.** Primero la aprobación —las cuatro respuestas y el cliente—, con las cuatro propuestas y con la cantidad final escrita a mano; después «dónde va y cuánto» sobre el plano, con la cantidad medida.
- **B.** Primero «dónde va y cuánto» sobre el plano; después la aprobación.

**Y que confirme la lectura de «esta»:** que la cantidad final es la de la selección de materiales, la de cada material sobre el plano.

### Decidido por Claude, sin confirmar

- Entrada propia en el menú y no una pestaña de Observaciones: una aprobación de material no sale de un recorrido ni se cierra con una foto. (Va en la propuesta 1: lo decide él.)
- Que el cliente apruebe con el registro de aprobaciones (`aprobaciones_cliente`), que es lo que nombra el prompt, y no con «Para aprobar» de Observaciones.
- El estado «por presentar», y que un material se pueda guardar solo con el nombre.
- Varios rubros por material, y que se pueda guardar sin ninguno.
- Una sola persona que revisa; la fecha propuesta, a 5 días hábiles (Consultas usa 3).
- Que tanto «Reenviar» como «Rechazado» sigan en el mismo número, con una presentación nueva.
- Que la marca, el modelo y el proveedor sean de cada presentación, no del material: así, si se rechaza una marca, la siguiente presentación propone otra y la historia dice cuál fue cada una.
- Que la respuesta lleve texto obligatorio salvo en «Aprobado».
- Que en la primera entrega un Externo elegido para revisar no conteste solo: alguien del equipo anota lo que dijo.
- La lista en PDF, en la primera entrega (en Consultas quedó para la segunda).
- Las palabras de los estados, y que «Aprobado» en la lista quiera decir «con todas las aprobaciones que le tocan».
- En «dónde va»: las dos herramientas y sus nombres, «Zona» y «Pared»; que la pared se marque con una línea y su alto escrito; que cada material tenga su color; que se marque sobre la revisión vigente del plano; y que la forma se guarde desde ahora para medirla después, sin mostrar ninguna medida del plano mientras no haya medición.
- Que la cantidad del presupuesto se muestre rubro por rubro, con su unidad, y se sume solo cuando la unidad es la misma. Es la cantidad del rubro, no del material: si dos materiales comparten un rubro, los dos muestran la misma.
- Que la cantidad final pueda salir de las tres partes: él lo preguntó («¿o las 3?») y se le contestó que sí; no lo confirmó. Una sola cantidad final por material, con una unidad. Si un material tiene zonas marcadas y además una cantidad escrita a mano, la persona elige cuál es la final y la otra queda a la vista.
- Que la medición sobre el plano (escala, área y largo por alto) entre con «dónde va» y no espere al módulo 5: sale de su definición, pero el cambio de orden es una lectura de Claude.

**Al programar la parte 1 (20/12/2026):**

- **Lo del cliente no se guarda en el material: se lee cada vez del registro** (`aprobaciones_cliente`). Lo que el cliente contestó queda con la presentación por la que se le pidió, y **nunca se le cuenta a una presentación nueva**: a cuál le toca un pedido se decide con la hora de la base, no con la del aparato de quien pidió. Si el registro no se puede leer, la pantalla lo dice en vez de mostrar «todavía no contestó» como si lo supiera.
- Un punto del checklist por material: el mismo sirve para las presentaciones que siguen, salvo que ya se haya dado por hecho. Al cliente van solo los archivos de la presentación aprobada, no los de la respuesta de quien revisa. Un material sin archivos se le puede pedir igual.
- Antes de presentar de nuevo o de anular, el pedido que el cliente tenía abierto se retira: era por lo de antes. Lo que ya contestó no se toca.
- «Presentar de nuevo» se puede desde cualquier estado con respuesta —también desde aprobado y desde rechazado—, y mientras está en revisión.
- En FOREMAN la respuesta la escribe quien lo revisa; cualquier otro del proyecto anota la que llegó por otro lado y dice por dónde. La base no deja que otro escriba «acá» por quien lo revisa.
- El nombre se corrige solo mientras está «por presentar». Los rubros se cambian siempre, salvo anulado. «También lo aprueba el cliente» no se cambia una vez que se le pidió.
- Quien solo ve el proyecto puede anotar una respuesta que llegó por otro lado y la cantidad final; no puede presentar de nuevo, cambiar la fecha ni anular. Quien lo revisa entra a su material aunque no entre al proyecto.
- Los archivos se suman a la presentación mientras nadie respondió; a la respuesta, solo quien la anotó. No hay cómo quitar un archivo.
- **La cantidad final:** se guarda sola, sin botón; lleva unidad (sin unidad no se guarda) y una nota que no es obligatoria; hasta cuatro decimales; la escribe cualquiera que entra al proyecto. **Un solo punto o una sola coma es el decimal** («1.250» es 1,25: mil doscientos cincuenta se escribe «1250»), como en la calculadora y en los casilleros del presupuesto. En el casillero va solo el número. **Un error de tipeo no borra la que estaba:** se quita solo dejando el casillero vacío. Lo que la misma persona cambia de seguido, en diez minutos, es una sola línea de la historia.
- La diferencia con el presupuesto se dice solo si el presupuesto suma una sola unidad y es la misma de la final. Si no, no se dice nada.
- El número del menú: los que están en revisión y reviso yo, más los que me devolvieron para reenviar. Se pide solo para quien tiene `cde.ver`.
- La lista va primero con lo que espera algo: en revisión (lo que vence antes, arriba), para reenviar, falta pedirle o espera al cliente, aprobados, rechazados, por presentar y, al final, anulados.
- El correo de aviso: una sola vez por presentación, solo a quien revisa si es del equipo y no es uno mismo, y lo manda quien presentó. Desde PRUEBAS no sale, y la pantalla lo dice.
- Quién puede revisar: el equipo con el permiso del CDE —también uno mismo—, los Externos con un enlace que sirva en ese proyecto, u otra persona por su nombre. El proveedor se escribe, y propone los de la lista.
- «Materiales» en el menú con el nombre corto «Material.» y el ícono de la caja con el visto.

**Al corregir lo de las revisiones (22/12/2026):**

- «También lo aprueba el cliente» ya no se puede sacar si al cliente se le pidió por cualquier presentación, aunque después se haya presentado de nuevo.
- Al pedirle de nuevo al cliente, los archivos de las presentaciones anteriores dejan de mostrársele en ese punto (quedan guardados).
- El borrador de una respuesta vale para una sola presentación: si se presentó de nuevo, la respuesta elegida se suelta y el texto queda, con un aviso y «Descartar el texto».
- Una sesión sin persona no puede escribir nada en Materiales.
- Un archivo de un material no se borra desde los archivos del proyecto: se avisa y no se toca.
- El «Mensaje al cliente» de Documentos (módulo 1) ahora llega a su enlace: es un arreglo de algo publicado, y viaja con este cambio.

**En los dibujos de la parte 2 (20/12/2026):** las cuatro herramientas y sus nombres (Zona, Pared, Línea y Punto); la escala por dos puntos y una medida conocida, una vez por hoja; que los vanos no se descuenten solos; que la final sea la suma de lo marcado en todas las hojas; que con una cantidad a mano ya escrita elija la persona; y que con una revisión nueva del plano nada cambie solo.

## 21. El punch list desde un documento, con NOVA (publicado el 22/12/2026)

**Publicado el 22/12/2026**, junto con la parte 1 del §20 y el §22 (cómo se publicó está al final del §22). Donde más abajo dice «en PRUEBAS CDE», «sin publicar» o «falta producción», así estaba al escribirlo.

**Lo que cambia el §23** (pedido por Hernán el mismo 22/12, al probarlo; publicado ese mismo día): la «Tabla para completar» pasa a ser **la matriz**, con hora de ingreso y de salida; lo que acá se llama «acuerdo», adentro de FOREMAN se llama **«comentario»**; cada punto tiene **su ficha**, y `LoDelPunto.jsx` ya no existe; y **las fotos del documento sí se traen** a cada punto. Lo que sigue describe lo publicado el 22/12.

**Dónde está.** Programado y en PRUEBAS CDE, con la migración 520 corrida **solo en foreman-cde**. **Sin publicar: falta que lo pruebe y su «publicá»**, y antes la 520 en producción, desde ADMIN, con su sí.

**Lo que dijo Hernán (22/12/2026).** «me envió un cliente unas observaciones del proyecto en un PDF, yo tengo otro con las mías. ¿Dónde crees que las debemos gestionar, en punch list o en observaciones? Sugiere; en ambos casos me gustaría subir documentos, que NOVA los organice y de ahí fechas y acuerdos las organizo manualmente… es para no ingresar todo de manera manual». Y después, por partes: «los dos listados son para cerrar la obra, uno del cliente y otro interno… pienso que sería mejor punch list»; «las dos debe ver el cliente»; «los dos listados se pueden unir, no es necesario que los dividas, igual son pedidos del cliente»; «No todas las observaciones del punch tienen foto… pero sí tal vez cierre con foto»; «¿se puede comentar en cada punto del punch list?». A la pregunta «¿Con cuál sigo: programo el interruptor del punch list para el residente, programo lo de los PDF con NOVA, o los dos?» contestó **«Las dos»**.

**Lo decidido por él:**

- Va en **Punch list**, no en Observaciones (la primera sugerencia de Claude había sido Observaciones: quedó descartada).
- **Una sola lista,** sin dividir ni marcar de quién es cada documento o cada punto.
- **El cliente ve todos los puntos.**
- **Las fechas y los acuerdos los pone él, a mano.** NOVA no los escribe.

### Qué hace

1. **Subir los documentos.** En el punch list del proyecto, con una lista abierta, el botón **«Desde un documento»**. Se suben uno o más PDF o fotos; salen como «PDF 1», «PDF 2», «Foto 3», en el orden en que se subieron. Un Word o un Excel no entra: se pide guardarlo como PDF. El archivo queda entre los archivos del proyecto, en la carpeta «Punch list», y es interno: el cliente ve los puntos, no el documento.
2. **«Leer con NOVA».** Separa cada observación, con el lugar que diga el documento y la página de donde salió. Si la misma observación está en dos documentos, queda una sola vez, marcada «Estaba en los dos documentos», y «separar» lo deshace. **NOVA no inventa fechas, responsables, acuerdos ni lugares:** el pedido se lo prohíbe y, además, el código no guarda nada de eso aunque lo conteste.
3. **El borrador.** Se guarda solo. Agrupado por lugar, con filtros (Todos, Repetidos, Para revisar, Sin lugar). En cada renglón: «corregir» (el texto, el lugar, el detalle), «quitar» y «volver a poner», y la página de donde salió, que se abre ahí mismo. «Pasar los N puntos al punch list» los crea; «Seguir después» lo deja para otro momento; «Descartar el borrador» borra lo que no pasó. **Hasta que se pasan, el cliente no ve nada.**
4. **La tabla para completar.** El punch list se ve de dos maneras: «Tarjetas», como siempre, o «Tabla para completar»: número, punto, **acuerdo**, para cuándo y quién lo arregla, con filtros «Sin acuerdo», «Sin fecha» y «Sin responsable». Cada casillero se guarda solo. Sirve para todos los puntos de la lista, no solo para los que salieron de un documento.
5. **El acuerdo es un dato nuevo de cada punto.** Sale en la tarjeta del punto, en el PDF de la lista, en el enlace del cliente y en la página del responsable Externo.

**Las fotos y los comentarios quedan como estaban** (comprobado en el código el 22/12):

- La foto de antes no es obligatoria. La de cómo quedó: el responsable Externo tiene que subirla para marcar «ya lo arreglé» desde su enlace; al equipo, FOREMAN le avisa que falta y lo deja cerrar igual. Las fotos que haya adentro del PDF no se recortan solas: cada punto abre su página del documento.
- El equipo anota en cada punto («Anotar algo…»); el responsable deja una nota al marcarlo arreglado; el cliente escribe qué falta cuando contesta «Todavía no». El cliente no ve las notas del equipo.

### Quién hace qué

| | Quién |
|---|---|
| Subir documentos, leerlos con NOVA, corregir el borrador y pasarlo a la lista | quien puede anotar puntos en ese proyecto |
| Completar la tabla (acuerdo, fecha, quién lo arregla) | quien edita el proyecto; los demás la ven sin poder escribir |
| Ver el acuerdo, la fecha y el número del punto | el cliente, por su enlace, y el responsable Externo, en su página |

Todo sigue detrás del permiso del punch list («Gestión técnica (CDE)» o «…o solo el punch list»).

### Cómo lee NOVA

- **Cada página se manda como una imagen,** dibujada en el navegador, con su número adelante. Van **de a 3 páginas por pedido**, con el modelo de lectura; el servidor corta a los 45 segundos y devuelve lo que alcanzó.
- **Si un pedido no entra, se corta o no se entiende, se parte por la mitad** y se vuelve a pedir, hasta llegar a una página sola. Una página que no se pudo leer ni sola queda anotada en el documento —«no se pudo leer la página 3»— para mirarla a mano; lo demás se guarda igual.
- **Lee NOVA, juzga el código.** El código acepta de cada observación solo el qué, el lugar, el detalle, la página y si quedó dudosa. Una página que no se le mandó no vale; un punto sin texto no entra; una respuesta cortada se sabe que está cortada.
- **Lo repetido se busca con un segundo pedido,** con el modelo de juicio, sobre el borrador. El código junta solo observaciones de **documentos distintos**: dos del mismo documento no se juntan nunca, y un punto que NOVA nombra y no existe se ignora. Si ese pedido falla, el borrador queda sin comparar y lo dice, con el botón «Comparar ahora».
- **«Parar»** corta la lectura: no sale ni un pedido más, y de ese documento no se guarda nada a medias.
- **Topes:** 25 MB por archivo y 60 páginas por documento. Uno más largo se sube en partes.

### Dónde está

- **La pantalla:** `src/modules/observaciones/ModuloObservaciones.jsx` (el botón, la tabla en lugar de las tarjetas, el acuerdo en la tarjeta), y en `src/modules/observaciones/entrega/`: `DesdeUnDocumento.jsx` (subir, leer y el borrador), `TablaParaCompletar.jsx`, `LoDelPunto.jsx` (el acuerdo y de dónde salió, en la tarjeta) y `PaginaDelDocumento.jsx` (la página del documento, en grande). Los cuatro se cargan recién cuando se usan.
- **Las reglas, sin pantalla ni base:** `reglasDeDocumentos.js` (qué entra, cómo se arma cada pedido, qué se acepta de lo que contesta NOVA, las cuentas del borrador y de la tabla).
- **La base:** `datosDeDocumentos.js` y `datosDePuntos.js`. La pantalla no escribe en las tablas nuevas: todo pasa por funciones de la 520.
- **NOVA entra por la puerta de siempre** (`pedirANova` → `api/nova.js`). No hay ninguna función nueva en `/api` y `api/nova.js` no se tocó.
- **El enlace del cliente:** `api/_acuerdosDeEntrega.js`, que `api/portal.js` llama con una línea; y `src/portal/PortalCliente.jsx`. **La página del Externo:** `api/_entregaDelExterno.js` y `ListaDelExterno.jsx`. **El PDF:** `filasDeEntrega.js`.

### Las tablas (migración 520; corrida en foreman-cde y en producción el 22/12/2026: no se cambia más)

- `entrega_documentos`: los documentos de una lista, cada uno atado a su archivo del proyecto, con cuántas páginas tiene, cuándo se leyó y qué páginas no se pudieron leer.
- `entrega_leidos`: el borrador. Cada renglón con su texto, su lugar, de qué documentos y páginas salió, si está marcado para pasar, si NOVA dudó y, cuando pasó, a qué punto.
- `entrega_puntos`: lo nuevo de cada punto de la lista: el **acuerdo** (con quién lo escribió y cuándo) y de qué documentos salió. No se le agregó ninguna columna a `obra_observaciones`, que es de ADMIN.
- Las tres nacen con su organización, con sus reglas de lectura y **sin escritura directa:** se escribe solo por funciones que firman con la persona que entró. Probada en seco antes de correrla: 75 comprobaciones, todo deshecho al final.
- **Desde el 22/12/2026 la 520 ya está corrida en foreman-cde: no se cambia más.** Una corrección va en una migración nueva. La próxima libre del CDE era la 521: la usó el §23.

### Decidido por Claude, sin confirmar

- **El cliente ve el acuerdo y la fecha de cada punto,** además del punto. Se le dijo como supuesto el 22/12 y no lo objetó; no lo confirmó.
- **En el enlace del cliente, cada punto del punch list lleva su número** —el mismo de la pantalla y del PDF— y van en ese orden.
- **El responsable Externo también ve el acuerdo** en su página: es lo que tiene que cumplir.
- **Las páginas se leen como imágenes, de a 3 por pedido,** con tope de 60 páginas y 25 MB.
- **Los documentos se nombran por su lugar:** «PDF 1», «Foto 2».
- **Lo que el documento marca como ya resuelto no se descarta:** llega al borrador marcado «para revisar».
- **Se junta solo entre documentos distintos,** y lo que ya se comparó o se separó a mano no se vuelve a juntar.
- **La comparación mira solo el borrador,** no los puntos que ya están en la lista. Si un documento repite algo que ya se pasó, sale de nuevo.
- **«quitar» en el borrador solo desmarca:** el renglón queda ahí, sin pasar. Lo que borra de verdad es «Descartar el borrador».
- **Un documento ya leído no se puede quitar;** uno sin leer, sí, y su archivo se borra de los archivos del proyecto.
- **Del acuerdo se guarda el último texto,** con quién y cuándo. No hay historial.
- **La tabla la completa quien edita el proyecto;** subir, leer y pasar, quien puede anotar puntos.
- **Los casilleros se guardan al salir, al dejar de escribir un segundo y medio, y al cerrar.**
- **En la tarjeta de un punto del punch list sale «para el …»** cuando tiene fecha y todavía no venció.
- **Los puntos que salen de un documento nacen con la fecha de la lista,** prioridad media y a la vista del cliente.

### Lo que NO hace

- No recorta las fotos que haya adentro del PDF ni las pone en el punto. (Eso lo hace el §23.)
- No lee Word ni Excel.
- No propone fechas, responsables ni acuerdos.
- No compara contra lo que ya está en la lista.

### Probado antes de mandarlo (22/12/2026)

- **56 pruebas nuevas** (`pruebas/punchListDesdeUnDocumento.test.mjs`): qué archivos entran, cómo se arma cada pedido, qué se acepta de lo que contesta NOVA, lo repetido, las cuentas del borrador, la tabla, el PDF, el enlace del cliente, la página del Externo, el enganche y la migración.
- **En un navegador, con los módulos de verdad sobre una base inventada y una NOVA inventada** (el lector de PDF sí es el de verdad): subir dos PDF, leerlos, comparar, corregir, quitar, separar, pasar los puntos, completar la tabla, la tarjeta, el PDF de la lista y el enlace del cliente, también al ancho de un teléfono. Y los casos malos: NOVA que no contesta a tiempo, que corta la respuesta, que contesta cualquier cosa, que está saturada, la sesión vencida, «Parar», un Word, una foto, alguien que solo mira, una lista cerrada y una base sin la 520.
- **No se pudo probar desde acá:** una lectura de NOVA de verdad —cuánto tarda y qué tan bien lee un documento real—, PRUEBAS CDE con una sesión de verdad, ni un teléfono.

**Para probarlo en PRUEBAS CDE** (mirado el 22/12, solo leyendo): el único punch list es el de «Diners Aereo GYE», lista del 16/12, sin puntos. Ese proyecto no tiene enlace del cliente en esa base.

## 22. El punch list para el residente, como opción en Ajustes (publicado el 22/12/2026)

**Publicado el 22/12/2026**, junto con la parte 1 del §20 y el §21 (abajo, «Publicado»). Donde más abajo dice «en PRUEBAS CDE», «sin publicar» o «falta producción», así estaba al escribirlo.

**Dónde está.** Programado y en PRUEBAS CDE. **Sin publicar: falta que lo pruebe y su «publicá».** Sin migración.

**Lo que dijo Hernán (22/12/2026).** «el punch list lo debe ver el residente como opción en ajustes… ¿crees que deba ver todo el CDE?». Se le recomendó que no vea todo el CDE por ahora y darle al punch list su propio interruptor; a la pregunta «¿Con cuál sigo: programo el interruptor del punch list para el residente, programo lo de los PDF con NOVA, o los dos?» contestó **«Las dos»**.

**Cómo estaba.** Un solo interruptor, «Gestión técnica (CDE)» (`cde.ver`), abría todo junto: Documentos, Consultas, Punch list, Materiales y, dentro de Observaciones, los planos con sus pines y su mark-up. Nace apagado para todos los cargos (Hernán, 1/12: «al inicio solo para mí»). El residente ya tiene «Observaciones de obra» de fábrica; sin el CDE no le salía «Punch list» en el menú.

### Qué hace

- **Un interruptor nuevo, «…o solo el punch list»** (`cde.punchList`), en Ajustes → Permisos, justo debajo de «Gestión técnica (CDE)». **Apagado para todos los cargos de fábrica** (no está en ningún `POR_DEFECTO`). Se prende para un cargo entero —Residente— o para una persona (Ajustes → Usuarios → esa persona: «Como su rol», «Sí», «No»).
- **A quien lo tiene le sale «Punch list» en el menú, y nada más del CDE:** ni Documentos, ni Materiales, ni Consultas, ni la pestaña «Planos» de Observaciones.
- **Adentro, el punch list entero:** la lista de proyectos con cuánto falta, las listas, su panel (cuánto falta, por responsable, el PDF), anotar puntos, las fotos, «Anotar algo…» y marcar lo suyo. Lo que pide nivel de editar el proyecto —verificar, cerrar la lista, «Mandar a los responsables», borrar— lo sigue pidiendo: eso se da en Ajustes → Proyectos.
- **«Gestión técnica (CDE)» lo sigue abriendo,** como siempre: alcanza con cualquiera de los dos. El «No» puesto a una persona en uno no le saca lo que le da el otro.
- **En Observaciones,** a quien tiene esta entrada no se le muestran ahí las listas ni sus puntos: la línea de siempre le dice cuánto falta y «Ir al punch list». Sus puntos pendientes se cuentan en «Punch list», en el menú y en el Tablero.

### Dónde está

- La regla, en `src/modules/observaciones/entrega/listaDeEntrega.js` → `tieneElPunchList(puede)`: la usan el menú (`Sidebar.jsx`), la app (`App.jsx`: la vista, el paso desde Observaciones, los pendientes) y la pantalla (`ModuloObservaciones.jsx`, donde «tiene el punch list» y «tiene los planos» pasaron a ser dos preguntas).
- El interruptor, en `src/lib/permisos.js`.
- En el servidor, `api/_avisoDeEntrega.js` → `tieneElPunchList(usuario, delCargo, deLaPersona)`: mandar la lista por correo lo puede quien tiene el punch list.

### Decidido por Claude, sin confirmar

- **El nombre:** «…o solo el punch list», con la sangría de los que cuelgan de otro. En el mensaje del 22/12 se le había dicho «Punch list».
- **Quien tiene solo el punch list ve, en cada punto, el plano donde está marcado** («Ver en el plano…», que abre ese plano en esa revisión, con las herramientas de dibujo) y «Dibujar sobre una foto». Así se le había propuesto en la tabla del 22/12. No puede elegir un plano para marcar un punto nuevo: eso se hace en la pestaña «Planos», que es del CDE entero. Una revisión reemplazada la ve solo con «Documentos: revisiones anteriores», como todos.
- **El PDF de la lista le sale igual que a los demás,** con las hojas de plano que tienen pines.
- **«Mandar a los responsables» también es suyo** si edita el proyecto: desde ahí se copia el enlace de un Externo, se le da uno o se le extiende, aunque no tenga la pantalla de Documentos → Externos.
- **No se cambió a dónde entra quien no tiene el Tablero:** alguien con solo «Punch list» y sin ningún otro módulo quedaría en una pantalla vacía hasta tocar el menú. Pasa lo mismo hoy con quien tiene solo el CDE.

### Encontrado de paso, y corregido

- **El servidor miraba solo el cargo.** Para mandar la lista por correo comprobaba «Gestión técnica (CDE)» en `permisos_rol` y no en `usuario_permisos`: a quien se le había prendido el CDE **a él solo** (el «Sí» de Ajustes → Usuarios) el botón «Mandar» le contestaba «No tenés permiso para mandar esta lista». Estaba publicado así desde el 17/12. Ahora mira las dos cosas, igual que la pantalla. En la base de pruebas nadie tenía el CDE puesto a mano (el cargo Arquitecto lo tiene entero), así que no se había notado.

### Probado antes de mandarlo (22/12/2026)

- Las reglas y el enganche, con 7 pruebas nuevas (`pruebas/listaDeEntrega.test.mjs`, `pruebas/enlaceDeLaEntrega.test.mjs`): entre ellas, que el servidor y la pantalla contestan lo mismo en las 81 combinaciones de los dos interruptores, por cargo y por persona.
- En un navegador, con los módulos de verdad sobre una base inventada y el servidor de verdad (`api/documentos.js`) contra esa base: una residente con solo el interruptor, puesto a ella sola. Ve «Punch list» con su punto pendiente contado; no ve Documentos, Materiales ni Consultas; en Observaciones no tiene la pestaña «Planos» y la línea la lleva al punch list; adentro ve el panel y los puntos, y en un punto, «Dibujar sobre una foto»; manda la lista a dos responsables y el servidor la acepta. A alguien sin ninguno de los dos, el servidor le sigue contestando que no.
- **No se pudo probar desde acá:** PRUEBAS CDE con una sesión de verdad, ni un teléfono.

**Para probarlo en PRUEBAS CDE** (mirado el 22/12, solo leyendo): hay cuatro residentes; el único punch list es el de «Diners Aereo GYE», todavía sin puntos; Lizeth DLC y Estefania Reyes entran a ese proyecto solo a mirar; «RESIDENTE DE PRUEBA» no tiene ningún proyecto asignado.

### Publicado el 22/12/2026 (Hernán: «publica»)

**Lo que dijo Hernán.** «publica», apenas se le avisó que lo de los PDF estaba mandado a PRUEBAS CDE. Se le contestó qué iba junto y qué faltaba antes, y a la pregunta «¿Publico al FOREMAN de verdad las tres cosas juntas (Materiales parte 1, el interruptor del residente y el punch list desde un documento) apenas ADMIN corra la 519 y la 520?» volvió a contestar **«publica»**; después, «ya pedí…». **No lo probó antes en PRUEBAS CDE.** Se le dijo una vez que la lectura con la NOVA de verdad no estaba probada.

**Qué se publicó.** La parte 1 del §20, el §21 y el §22. `main` quedó en **9196bf8**: es f710f2b —`cde`, con `main` f5c96a3 adentro; ADMIN no había publicado nada nuevo que traer— más un commit sin cambios, para que Vercel lo arme como producción. Contra `main` son 45 archivos.

**Las migraciones fueron primero.** A la pregunta de CDE, el chat de ADMIN contestó primero que no estaban (la más alta del CDE en producción era la 518). Después las corrió en producción, tomándolas de `origin/cde` (f710f2b), cuando Hernán se lo pidió allá (según avisó ADMIN: «publica 519 y 520»), solas, de la 519 a la 520. Lo que comprobó ADMIN, solo leyendo: las dos anotadas en `foreman_migraciones`, y sus ocho tablas (`materiales`, `material_*`, `entrega_*`) con la seguridad por filas puesta.

**Qué se nota sin el permiso del CDE:**
- Para el equipo, nada de lo que ya se usaba cambia. En Ajustes → Permisos aparece «…o solo el punch list», apagado.
- **El cliente, por su enlace,** ve en cada punto de un punch list su número, «Para el …» si el punto tiene fecha, y el acuerdo si alguien lo escribió. Los puntos van en el orden de su número. **Las fechas que ya estuvieran cargadas en un punch list de verdad pasan a verse:** se le avisó antes de publicar.
- **El responsable Externo,** en su página, ve además el acuerdo de cada punto.
- Mandar la lista por correo lo puede ahora también quien tiene el CDE o el punch list puesto a él solo, y no solo por su cargo.

**Cómo se comprobó.** `npm run revisar` sobre f710f2b: 3.116 pruebas, ninguna falla, y el armado con `CI=true` sin avisos. PRUEBAS CDE armó f710f2b antes de publicar. Después: Vercel armó 9196bf8 como Production y, leyendo el programa público, la dirección real sirve 9196bf8 y trae el interruptor «…o solo el punch list» y la entrada «Materiales».

**Sin comprobar.** Nadie leyó todavía un documento con la NOVA de verdad: no se sabe cuánto tarda ni qué tan bien lee un documento real. Nadie entró a «Materiales» ni a «Desde un documento» en el FOREMAN de verdad: Claude no entra con el PIN, y desde esta carpeta no se ve la base de producción (que las dos migraciones están corridas lo avisó el chat de ADMIN). Tampoco un teléfono ni un iPad de verdad.

**PRUEBAS ADMIN volvió a quedar igual a `main`,** como en cada publicación: lo de Liquidaciones que estaba ahí (45b5c92) salió. No se perdió, está en su rama; volver a mandarlo es de ADMIN, y se le avisó.

**Qué no se publicó**, porque no está hecho: la parte 2 de Materiales («dónde va y cuánto», sobre el plano, que espera su visto), el resto de Externos, cerrar un recorrido interno o con el cliente, «Todo el proyecto» y la entrega 2 de Consultas.

---

## 23. El punch list como matriz, la ficha de cada pendiente y las fotos del documento (publicado el 22/12/2026)

**Publicado el 22/12/2026** (abajo, «Publicado»). Donde más abajo dice «en PRUEBAS CDE», «sin publicar» o «solo en foreman-cde», así estaba al escribirlo.

**Dónde está.** Programado y en PRUEBAS CDE, con la migración 521 corrida **solo en foreman-cde**. **Sin publicar: falta que lo pruebe y su «publicá»**, y antes la 521 en producción, desde ADMIN, con su pedido allá.

**Lo que dijo Hernán (22/12/2026),** al probar lo del §21, recién publicado: «no se importaron las fotografías...»; «tampoco veo dónde subir fotos de cada actividad pendiente, etc»; «sí... traé las fotos. Lo que creo que se debe hacer es que está el listado, abrís el listado y se abre una ficha de cada pendiente, en donde está lo solicitado, fecha, asignación, comentario y cómo quedó...»; «y mejorar bajo tu criterio»; «se debe poder poner más de una foto por cada observación»; «cada actividad debe tener hora de ingreso y de salida... Debe ser una matriz».

**Lo decidido por él:**

- **Las fotos del documento se traen** a cada punto.
- **El punch list es una matriz.**
- **Cada actividad tiene hora de ingreso y hora de salida.**
- **Cada pendiente tiene su ficha,** con lo solicitado, la fecha, la asignación, el comentario y cómo quedó.
- **Más de una foto por observación.**
- Lo demás, «bajo tu criterio»: está más abajo, en «Decidido por Claude, sin confirmar».

**Cómo se le dijo que se entendió la matriz** (no lo corrigió; tampoco lo confirmó): «el punch list se ve como una matriz (una fila por actividad, con sus columnas: lo solicitado, fecha, hora de ingreso, hora de salida, asignación, comentario y cómo quedó), y al tocar una fila se abre su ficha. La hora de ingreso y la de salida son las de quien va a hacer el trabajo en el sitio.»

### Qué hace

1. **La matriz.** El punch list se abre como una matriz: una fila por punto y siete columnas —lo solicitado, fecha, ingreso, salida, asignación, comentario y cómo quedó—. Cada casillero se guarda solo. Arriba están los filtros «Todos», «Sin fecha», «Sin horario», «Sin responsable» y «Sin comentario», cada uno con su cuenta, y «Ver también lo ya verificado». Al lado sigue «Tarjetas», la vista de siempre. Reemplaza a la «Tabla para completar» del §21. En una pantalla angosta no se apila: se corre de costado y la primera columna queda quieta.
2. **La ficha de cada pendiente.** Tocar un punto, en la matriz o en las tarjetas, abre su ficha a pantalla completa, con cinco bloques en el orden en que él los dijo: **lo solicitado** (qué falta, dónde, de qué documento y página salió, y las fotos de cómo estaba), **fecha y horario**, **asignación**, **comentario** (y las notas de lo que se conversó) y **cómo quedó** (las fotos del después y los pasos para cerrarlo). Abajo siguen el plano, las consultas, «La ve el cliente» y «Borrar el punto». Con las flechas se pasa al punto anterior o al siguiente sin volver a la lista. No tiene botón de guardar ni nada obligatorio: cada casillero se guarda al salir de él, al dejar de escribir, y al cerrar la ficha o cambiar de punto.
3. **Varias fotos por punto.** En la ficha, «Sacar una foto» y «Elegir fotos» están a la vista, en «cómo estaba» y en «cómo quedó». Con «Elegir fotos» entran varias de una vez («Subiendo la foto 2 de 5…»); si alguna no sube, se dice cuántas, y las demás quedan.
4. **Las fotos del documento.** Después de leer un documento, NOVA busca sus fotos y pone cada una en la observación que tiene al lado. Quedan en el borrador, debajo de cada renglón; al pasar los puntos a la lista van con ellos, como fotos de «cómo estaba», con su pie: «Del documento «…», pág. 3». Una observación puede tener varias. La que no era de ese punto se saca con la ✕. **A un documento leído antes —también los que ya están en el FOREMAN de verdad, con sus puntos pasados a la lista— se le traen con «Traer las fotos»,** en el renglón del documento: van directo a cada punto.
5. **El horario lo ven el cliente y el responsable Externo,** junto con la fecha: «Para el 25 de diciembre de 2026 · 22:00 a 05:30»; si el punto no tiene fecha, «Horario: ingreso 08:00». También sale en el PDF de la lista.

### Cómo se traen las fotos

- **Dónde está cada foto lo dice el PDF, no NOVA.** El lector de PDF da la caja exacta de cada imagen de la página. Las tiras en que algunos programas parten una misma imagen, una debajo de la otra, se juntan. Lo muy chico (un ícono, un logo), lo que ocupa casi toda la hoja (un fondo) y lo repetido no cuentan; hasta 12 por página, y si hay más quedan las más grandes.
- **De qué observación es cada foto lo dice NOVA.** Se le manda la página con un recuadro rojo y un número sobre cada imagen, y la lista de las observaciones leídas de esas páginas —con el texto tal como salió de ese documento—, cada una con su clave. Por cada número contesta la clave de su observación, o nada si es un logo, una firma, un sello o no se puede saber. Van de a 3 páginas por pedido, con el modelo de lectura.
- **Lee NOVA, juzga el código.** Un número que no se le mandó, una clave que no existe y una foto contestada dos veces se descartan. Una foto solo va a un punto que salió de ese documento, y de esa página, la anterior o la siguiente. El recorte se saca de la página, con más definición y sin el recuadro. La base vuelve a comprobarlo: no guarda una foto de otra lista, de otra página ni de un punto que no salió de ese documento.
- **Una página escaneada, o la foto de una hoja, no tiene imágenes sueltas.** Ahí la caja la marca NOVA, y la foto queda señalada **«recorte aproximado»**, en el borrador y en su pie, para mirarla.
- **Todo o nada por pedido.** Si un recorte no sube o la base no lo acepta, de esas páginas no queda ninguna foto, y lo que se había subido se borra. El documento recuerda en qué páginas ya se buscó: «Traer las fotos» sigue desde ahí y no trae ninguna dos veces.
- **Si NOVA falla, no contesta o contesta cualquier cosa, lo leído no se pierde:** los puntos quedan en el borrador y el aviso dice en qué páginas no se pudieron buscar las fotos.
- **Tope:** 30 fotos del documento por renglón del borrador.

### Quién hace qué

| | Quién |
|---|---|
| Traer las fotos de un documento, y sacar del borrador la que no es | quien puede anotar puntos en ese proyecto |
| Completar la matriz y la ficha (fecha, horario, asignación, comentario, el texto) | quien edita el proyecto; los demás las ven sin poder escribir |
| Subir fotos a un punto y anotar | quien entra al proyecto, y a quien le toca arreglarlo |
| Quitar una foto, verificar, borrar el punto | quien edita el proyecto |
| Ver la fecha, el horario y el comentario de cada punto | el cliente, por su enlace, y el responsable Externo, en su página (ahí se llama «Acuerdo») |

Todo sigue detrás del permiso del punch list («Gestión técnica (CDE)» o «…o solo el punch list»).

### Dónde está

- **La pantalla:** `src/modules/observaciones/ModuloObservaciones.jsx` (la matriz en lugar de las tarjetas, abrir la ficha, elegir varias fotos), y en `src/modules/observaciones/entrega/`: `TablaParaCompletar.jsx` (la matriz), `FichaDelPunto.jsx`, `Casilleros.jsx` (los casilleros que se guardan solos, compartidos por las dos) y `DesdeUnDocumento.jsx` (las fotos en el borrador y «Traer las fotos»). `LoDelPunto.jsx` se sacó: lo reemplaza la ficha.
- **Las reglas, sin pantalla ni base:** `reglasDeFotos.js` (qué cuenta como foto, cómo se arma el pedido, qué se acepta de lo que contesta NOVA) y `horario.js` (cómo se dice el horario).
- **La base:** `datosDeFotos.js` y `datosDePuntos.js`, por funciones de la 521. `paginasDelDocumento.js` dibuja la página, con y sin recuadros, y saca los recortes.
- **NOVA entra por la puerta de siempre** (`pedirANova` → `api/nova.js`). No hay ninguna función nueva en `/api`, y `api/nova.js` y `api/portal.js` no se tocaron.
- **El horario para afuera:** `api/_acuerdosDeEntrega.js` (el enlace del cliente) y `api/_entregaDelExterno.js`; `src/portal/PortalCliente.jsx`, `ListaDelExterno.jsx` y `filasDeEntrega.js` (el PDF). El servidor lee el horario en un pedido aparte: si la base todavía no tiene la 521, el enlace del cliente sigue andando, sin horario.
- **Los estilos de la matriz:** al final de `src/theme/tokens.css`.

### Las tablas (migración 521; corrida en foreman-cde y en producción el 22/12/2026: no se cambia más)

- **No crea ninguna tabla: agrega columnas a las tres de la 520.** A `entrega_documentos`, en qué páginas ya se buscaron las fotos, cuándo se terminó y con qué modelo. A `entrega_leidos`, las fotos de cada renglón del borrador. A `entrega_puntos`, la hora de ingreso y la de salida, con quién las puso y cuándo.
- **Funciones nuevas:** guardar las fotos de unas páginas (`entrega_fotos_guardar`), sacar una foto del borrador (`entrega_leido_foto_quitar`) y poner el horario (`entrega_horario`).
- **Cuatro funciones de la 520 se vuelven a definir, con la misma firma,** para que las fotos acompañen al renglón: juntar, separar, pasar a la lista y descartar. Como la 521 corre en producción antes de que se publique la pantalla nueva, la pantalla publicada el 22/12 sigue andando con ella.
- **Las fotos de un punto no son una tabla nueva:** van a `observacion_fotos`, la de siempre, como «cómo estaba».
- Sigue sin escritura directa: todo pasa por funciones que firman con la persona que entró. Probada en seco antes de correrla, dos veces seguidas en una transacción: 44 comprobaciones, todo deshecho al final.
- **Desde el 22/12/2026 la 521 está corrida en foreman-cde y en producción: no se cambia más.** Una corrección va en una migración nueva. La próxima libre del CDE era la 522: la usó el §24. La que sigue es la **523**.

### Decidido por Claude, sin confirmar

- **Adentro de FOREMAN el campo se llama «comentario»,** como lo dijo él. Es el mismo dato que el «acuerdo» del §21: no hay dos campos. **Afuera —el enlace del cliente, la página del Externo y el PDF— sigue diciendo «Acuerdo».**
- **El cliente y el responsable Externo ven el horario,** junto con la fecha.
- **Un solo horario por punto:** una hora de ingreso y una de salida. Si el trabajo lleva varios días o varias visitas, no hay dónde anotarlo.
- **La hora de ingreso y la de salida son las de quien va a hacer el trabajo.** No son un registro de cuándo entró y salió de verdad: no hay un «marcar ingreso».
- **La salida puede ser más temprano que el ingreso:** un trabajo de noche, de 22:00 a 05:30.
- **La matriz es la vista con la que abre el punch list;** «Tarjetas» queda al lado.
- **Las fotos del documento van a «cómo estaba»,** nunca a «cómo quedó».
- **En una página escaneada se le cree a NOVA dónde está la foto,** y se señala «recorte aproximado».
- **Ante la duda, la foto no se pone:** el pedido le dice a NOVA que es mejor dejar una foto sin poner que ponerla en la observación equivocada.
- **«Traer las fotos» no borra ni cambia las fotos que el punto ya tenía.**
- **En el teléfono, la matriz no muestra la foto chica de cada fila:** la primera columna queda quieta y es angosta. Las fotos están en la ficha.
- **Con una foto, una página o el plano abiertos encima de la ficha, el teclado es de eso:** Escape cierra primero lo de arriba.
- **En una lista cerrada, los puntos se siguen completando** (como ya pasaba con las tarjetas): lo único que no se puede es borrar un punto ni sumarle documentos.

### Lo que NO hace

- **No se vio todavía con la NOVA de verdad** qué tan bien acierta de qué observación es cada foto. El código frena lo imposible; una foto puesta en la observación de al lado no la puede detectar: se saca a mano.
- No trae fotos de un Word ni de un Excel: no entran (como en el §21).
- No arma una foto que el PDF trae partida en mosaico, con pedazos uno al lado del otro: solo junta las tiras, una debajo de la otra.
- Una imagen que ocupa casi toda la hoja no se trae como foto: si es la única de la página, la página se toma por escaneada (y la caja la marca NOVA); si hay otras, se toma por el fondo.
- No guarda más de un horario por punto, ni un historial del horario.
- No avisa a nadie del horario: ni correo ni WhatsApp. Se ve en el enlace del cliente, en la página del Externo y en el PDF.
- No ordena ni filtra la matriz por hora.
- No compara las fotos entre sí: si dos documentos traen la misma foto del mismo punto, queda dos veces.

### Probado antes de mandarlo (22/12/2026)

- **32 pruebas nuevas** (`pruebas/punchListFotosYHorario.test.mjs`), una de ellas con un PDF de verdad armado ahí mismo y leído con el lector de verdad: dónde está cada imagen, qué cuenta como foto, el pedido a NOVA, qué se acepta de lo que contesta, las páginas escaneadas, dónde se guarda cada recorte, el horario, la matriz, la ficha, las varias fotos y la migración. Y se pusieron al día las del §21 (`punchListDesdeUnDocumento.test.mjs`, `listaDeEntrega.test.mjs`).
- **La 521, en seco, sobre foreman-cde:** corrida dos veces seguidas adentro de una transacción, 44 comprobaciones, y todo deshecho. Después se corrió de verdad, solo en esa base, y se miró, solo leyendo, que estén las columnas y las funciones con sus permisos.
- **En un navegador, con los módulos de verdad sobre una base inventada y una NOVA inventada** (el lector de PDF sí es el de verdad): leer un PDF con fotos y ver cada una en su observación, dos en la misma, el sello y el logo afuera; pasar los puntos y verlas en la matriz y en la ficha; «Traer las fotos» a un documento ya leído y con los puntos ya pasados; una hoja escaneada; completar la matriz y la ficha; elegir tres fotos de una vez; el horario en el enlace del cliente; alguien que solo mira; el ancho de un teléfono; el teclado con una foto abierta encima. Y los casos malos: NOVA saturada, NOVA que contesta cualquier cosa (un número que no existe, una clave que no existe, la misma foto dos veces), NOVA que no contesta nada que se entienda, un recorte que no sube, y la base sin la 521.
- **No se pudo probar desde acá:** la NOVA de verdad con un documento de verdad —cuánto tarda y cuánto acierta—, PRUEBAS CDE con una sesión de verdad, un teléfono ni un iPad de verdad, y la página del Externo en un navegador (tiene sus pruebas).

**Para probarlo en PRUEBAS CDE** (mirado el 22/12, solo leyendo): el único punch list es el de «Diners Aereo GYE», lista del 16/12, **sin puntos y sin documentos**. Para ver algo hay que subir ahí un PDF con fotos, con «Desde un documento», o anotar puntos a mano.

### Publicado el 22/12/2026 (Hernán: «Pública...»)

**Lo que dijo Hernán.** A la pregunta «¿Publico al FOREMAN de verdad la matriz del punch list, la ficha de cada pendiente y las fotos del documento, o lo probás antes en PRUEBAS CDE?» contestó: «Pública... las actividades deben tener hora de ejecución. Importante poder duplicar un punch list por si quieres proponer dos opciones de gestión... me explico?». **No lo probó antes en PRUEBAS CDE.** Las dos cosas nuevas de ese mensaje no van en esta publicación: están más abajo, en «Lo que pidió en el mismo mensaje».

**Qué se publicó.** Este §23 entero. `main` quedó en **50e2739**: es 0f97296 —`cde`, con `main` dbfee20 (Liquidaciones, de ADMIN) adentro— más un commit sin cambios, para que Vercel lo arme como producción. Contra el `main` anterior son 24 archivos.

**La migración fue primero.** Al chat de ADMIN se le avisó qué hace la 521 y dónde está, sin pedirle que la corriera; a Hernán se le dio la línea para pedírsela allá. ADMIN la corrió en producción con el «Si» de Hernán en ese chat (según avisó ADMIN), tomándola de `origin/cde` (0f97296), sola, de la 521 a la 521. Lo que comprobó ADMIN, solo leyendo: quedó anotada en `foreman_migraciones`, y están las 9 columnas nuevas y las 4 funciones nuevas.

**Qué se nota sin el permiso del CDE:**
- Para el equipo, nada: la matriz, la ficha y las fotos están en el punch list, detrás de su permiso.
- **El cliente, por su enlace,** ve el horario de un punto al lado de su fecha. Hasta que alguien cargue una hora, no cambia nada.
- **El responsable Externo,** en su página, lo mismo. También sale en el PDF de la lista.
- **Las fotos que se traen de un documento son fotos del punto, como cualquier otra:** las ven también el cliente, por su enlace, en los puntos que él ve, y el responsable Externo en su página.

**Cómo se comprobó.** `npm run revisar` sobre 0f97296: 3.170 pruebas, ninguna falla, y el armado con `CI=true` sin avisos. PRUEBAS CDE armó 0f97296 antes de publicar, y `main` no se había movido (dbfee20). Después: Vercel armó 50e2739 como Production y, leyendo el programa público, la dirección real sirve 50e2739 y trae la matriz (con su filtro «Sin horario»), la ficha, «Traer las fotos» y las llamadas a las funciones de la 521.

**Sin comprobar.** Nadie usó esto antes de publicarlo, ni en PRUEBAS CDE ni en el FOREMAN de verdad: Claude no entra con el PIN. Nadie trajo todavía las fotos de un documento con la NOVA de verdad: no se sabe cuánto tarda ni cuánto acierta de qué observación es cada foto. Desde esta carpeta no se ve la base de producción: que la 521 está corrida lo avisó el chat de ADMIN (si faltara, todo anda menos el horario y las fotos, que avisan «Falta la migración 521 del CDE en esta base.»). Tampoco un teléfono ni un iPad de verdad.

**PRUEBAS ADMIN siguió a `main`,** como en cada publicación. Esta vez no reemplazó nada: antes de publicar ya estaba igual a `main` (dbfee20). Se le avisó a ADMIN.

**Lo que pidió en el mismo mensaje (sin programar: las dos esperan su palabra):**
- **«Las actividades deben tener hora de ejecución».** No quedó claro qué es. Se le preguntó con tres ejemplos: **A**, lo que ya está (la hora de ingreso y la de salida); **B**, cuánto demora la actividad; **C**, cuándo se hizo de verdad. Contestó «A es la recomendada ?» y después lo aclaró: «Sería la hora planificada y la c cuando se hizo ? Lo mismo fecha». O sea: lo que hay es lo PLANIFICADO, y quiere además cuándo SE HIZO, con fecha y hora. Se le mandó un dibujo con dos grupos («Planificado» y «Ejecutado», cada uno con fecha, ingreso y salida) y contestó «Como recomiendas». **Antes de que se programara lo volvió a decir con otras palabras** (22/12, con una foto de su iPad): «Hay que poner fecha de realización y hora de realización. TAMBIEN puede suponer cuando y hora que se culminó». Son sus palabras y mandan: el dibujo de «Ejecutado» con ingreso y salida queda de lado. Se le preguntó una sola cosa, con ejemplos: **A**, un solo momento (Realización: fecha y hora); **B**, dos, a mano (Realización, y Culminó); **C**, dos, y «Culminó» lo pone FOREMAN solo cuando alguien marca el punto resuelto, y se puede corregir. Se le recomendó la C. **Contestó «C.» esa misma noche:** está hecho en §25, con la migración 523 (la 522 es la de borrar la lista, §24).
- **«Duplicar un punch list por si quieres proponer dos opciones de gestión».** Cómo se le dijo que se entendió (no lo corrigió; tampoco lo confirmó): del mismo punch list se saca una copia, con los mismos puntos y fotos; en una se arma un plan y en la otra, otro, cambiando fechas, horas, quién lo hace y el comentario; se proponen las dos, se elige una y la otra se descarta. **Se le lleva dibujado antes de programarlo.** Para pensarlo: los puntos son observaciones de verdad (`obra_observaciones`), así que una copia entera duplica los pendientes, las cuentas y lo que ven el cliente y el Externo, y las fotos compartirían los archivos; hay que pesar una copia entera contra dos planes sobre la misma lista.

**Qué no se publicó**, porque no está hecho: lo de arriba, la parte 2 de Materiales («dónde va y cuánto», sobre el plano, que espera su visto), el resto de Externos, cerrar un recorrido interno o con el cliente, «Todo el proyecto» y la entrega 2 de Consultas.

---

## 24. Borrar la lista entera, y la fecha y la hora que se salían de su columna en el iPad (publicado el 22/12/2026)

**Publicado el 22/12/2026**, junto con el §25 (cómo se publicó está al final del §25). Donde más abajo dice «en PRUEBAS CDE», «sin publicar» o «solo en foreman-cde», así estaba al escribirlo.

Hernán, 22/12/2026, a la noche, con la matriz ya publicada y una lista de 52 puntos leída de dos PDF en el FOREMAN de verdad. Mandó una foto de su iPad y escribió: «Quiero poder borrar la lista realizada, para empezar de nuevo. La matriz se ve rara. Hay que poner fecha de realización y hora de realización. TAMBIEN puede suponer cuando y hora que se culminó».

Son tres cosas. Acá están las dos primeras. La tercera está en §25: eligió la «C» esa misma noche.

**Hernán dijo «Arregla y publica» el 22/12/2026, a la noche,** a la pregunta expresa de publicar estas dos. Se publican en cuanto ADMIN corra la 522 en producción, que se la pide Hernán en ese chat. Ese «publica» vale para esto, que es lo que se le había mostrado (commit 33791e5): la realización (§25) va con su propio «publicá».

### 1. Borrar la lista entera

Hasta acá un punto se borraba de a uno y una lista no se borraba: se podía cerrar, o empezar otra al lado, y la vieja seguía contando lo que falta y viéndose en el enlace del cliente.

**Qué hace.** En «Punch list», en el panel de la lista, al lado de «Cerrar la lista», hay un botón rojo **«Borrar la lista»**. Al tocarlo se pregunta ahí mismo, sin la ventana del navegador (en el iPad tapa la pantalla):

- dice qué se va, con los números que la lista tiene **en la base en ese momento**: «Se borran sus 52 puntos, con sus fechas, horarios, asignación, comentarios y fotos. También sus 2 documentos, con lo que NOVA leyó de ellos. El cliente y los responsables dejan de verla. No se puede deshacer»;
- si ya hay puntos verificados o resueltos, o el cliente ya contestó alguno, lo nombra aparte;
- el botón que borra **no se prende hasta marcar** «Sí, quiero borrarla. Sé que no se puede deshacer».

Borrada, la pantalla lo dice («Se borró la lista del 21/12/2026, con sus 52 puntos y sus 2 documentos») y pasa a la lista que quede o a «Empezar el punch list».

**Qué se lleva.** Los puntos de esa lista, con sus fotos, notas, quién los arregla, comentario, horario, pines en los planos y lo que contestó el cliente; sus documentos y lo que NOVA leyó de ellos (también el borrador sin pasar); a quién se le había mandado. Después se sacan del depósito los archivos de las fotos y de los PDF.

**Qué se queda.** Una consulta que salió de uno de sus puntos sigue en Consultas, sin el punto. Un PDF que además use otra parte del proyecto (un documento del CDE, un material) sigue en los archivos. Un archivo que todavía use otro punto u otra lista no se saca del depósito. Las otras listas y los recorridos del proyecto no se tocan.

**Quién.** Quien edita el proyecto, como para cerrarla. **Una lista cerrada no se borra**: cerrarla es decir que esa visita terminó; primero se vuelve a abrir.

**Cómo se cuida.**
- **El número que se le dice es el que se borra.** Se cuenta en la base al preguntar, viaja con el pedido, y la base lo compara con la lista tomada con candado: si mientras tanto alguien le sumó o le sacó un punto, no se borra, se dice cuántos tiene ahora y la pantalla se vuelve a leer.
- **Entera o nada.** Lo hace una función de la base (`entrega_lista_borrar`), en un solo cambio.
- **Queda anotado** quién la borró —la persona de la sesión, no lo que mande la pantalla—, cuándo y qué tenía: el texto de cada punto con su estado, fecha, horario, comentario y quién lo arreglaba, y el nombre de sus documentos (tabla `entrega_borradas`). **Las fotos y los PDF no se guardan.** No hay pantalla para verlo ni forma de devolver la lista desde ahí: es para saber qué pasó.

**La migración 522** (`522_punch_list_borrar_la_lista.sql`; corrida en foreman-cde el 22/12/2026: no se cambia más; **falta en producción**, y la corre ADMIN cuando Hernán lo pida). Una tabla nueva, `entrega_borradas` —la lee el equipo, no la escribe nadie desde la app—, y una función nueva. No cambia ninguna tabla ni función que ya existiera. Se puede correr más de una vez. Sin ella, el botón está y al borrar dice «Falta la migración 522 del CDE en esta base»: no se borra nada.

**Dónde está.** `entrega/PanelDeEntrega.jsx` (el botón y la pregunta), `entrega/datosDeEntrega.js` (`loQueTieneLaLista`, `borrarLaLista`), `entrega/listaDeEntrega.js` (`alBorrarLaListaDice`, `seBorroLaListaDice`) y cuatro renglones en `ModuloObservaciones.jsx` (el aviso de que se borró). Nada en el servidor. Pruebas: `pruebas/punchListBorrarLaLista.test.mjs`.

### 2. La fecha y la hora en el iPad

En su iPad los casilleros de FECHA, INGRESO y SALIDA de la matriz salían unos 10 puntos más anchos que su columna: se tocaban entre sí y pisaban la ASIGNACIÓN. En la Mac no pasaba. Safari, en el iPad y el iPhone, les da a los casilleros de fecha y de hora un ancho propio.

**El arreglo.** La fecha y la hora van adentro de una caja (`casillero-de-tiempo`): el borde, el ancho de la columna y el rojo de «no se pudo guardar» son de la caja, que corta lo que se pase; el casillero de adentro queda sin su apariencia de fábrica, sin borde, sin ancho propio y con un alto fijo. Es el mismo casillero en la matriz y en la ficha del punto (`entrega/Casilleros.jsx` y el final de `src/theme/tokens.css`), así que se arregla en los dos. El ancho de las columnas no cambió.

**No se pudo ver en un iPad.** Desde acá no hay uno ni un simulador. Lo que se comprobó, en el simulador de la Mac: que la caja ocupa justo su columna; que, forzando al casillero de adentro a ser más ancho (como hace Safari), la caja no se sale ni pisa a la de al lado; y que la fecha y las horas se siguen guardando solas. **Lo confirma Hernán en su iPad.** Si adentro de la caja la fecha se viera cortada, se ensancha la columna.

### Decidido por Claude, sin confirmar

- Que una lista cerrada no se borre sin volver a abrirla.
- La marca «Sí, quiero borrarla» antes del botón.
- Que quede anotado qué tenía la lista (solo el texto), sin pantalla para verlo.
- Que la borre quien edita el proyecto. La base, como en el resto del punch list, deja llamar a la función a cualquiera del equipo con su sesión: la seguridad general se hace en ADMIN.

### Lo que NO hace

- No se puede deshacer, ni recuperar las fotos o los PDF.
- No borra un recorrido interno ni uno con el cliente: solo un punch list.
- No avisa a nadie (ni al cliente ni a los responsables) de que la lista se borró: dejan de verla.
- Si la conexión se corta justo después de borrar, los archivos pueden quedar en el depósito: nadie los ve, pero ocupan lugar.
- «Fecha y hora de realización» y «culminó»: van aparte, en §25, y no entran en esta publicación. «Duplicar un punch list»: no está (se le lleva dibujado).

### Probado antes de mandarlo (22/12/2026)

- **La migración, en seco contra foreman-cde** (corrida dos veces adentro de un cambio que al final se deshizo, sin dejar nada): 26 comprobaciones. Entre ellas: no borra un recorrido interno, ni una lista cerrada, ni una cuya cuenta de puntos no coincide; borra los puntos con todo lo suyo, la lista, sus documentos, el borrador y sus PDF; no toca otra lista ni otro recorrido; firma con la persona de la sesión aunque la pantalla mande otro nombre; un PDF que usa otra parte del proyecto se queda; una foto que también es de otra lista no se manda a sacar del depósito; el equipo lee lo anotado y no lo escribe; nadie sin sesión la llama.
- **En el simulador** (datos inventados, ninguna base): la pregunta con sus números, el botón apagado hasta marcar, el borrado y el aviso; sin la 522; con la lista cambiada en el medio; sin permiso de editar (no hay botón); una lista vacía; y lo del iPad, arriba.
- **Pruebas:** 14 nuevas en `punchListBorrarLaLista.test.mjs`, una nueva en `punchListFotosYHorario.test.mjs` (la caja de la fecha y la hora) y dos de `listaDeEntrega.test.mjs` puestas al día.
- **En PRUEBAS CDE** quedó cargada una lista de ejemplo en «Diners Aereo GYE» (6 puntos, «EJEMPLO PARA PROBAR (lo cargó Claude)»), para que haya una matriz que mirar y una lista que borrar. La lista vacía que Hernán había empezado ahí el 16/12 no se tocó.

---

## 25. La realización de cada punto y cuándo culminó (publicado el 22/12/2026)

**Publicado el 22/12/2026**, junto con el §24 (abajo, «Publicado»). Donde más abajo dice «en PRUEBAS CDE», «sin publicar» o «solo en foreman-cde», así estaba al escribirlo.

Hernán, 22/12/2026: «Hay que poner fecha de realización y hora de realización. TAMBIEN puede suponer cuando y hora que se culminó». Se le preguntó una sola cosa, con ejemplos (§23), y contestó **«C.»**: dos momentos, y «culminó» lo pone FOREMAN solo cuando el punto se marca resuelto, y se puede corregir.

**Qué es cada cosa.** Lo que ya había —FECHA, INGRESO y SALIDA— es lo **planificado**, y no cambió de nombre. Lo nuevo es lo que **pasó**:

- **REALIZACIÓN:** la fecha y la hora en que se hizo el trabajo. Se escribe a mano.
- **CULMINÓ:** la fecha y la hora en que se terminó. La pone FOREMAN: es el momento en que el punto se marcó resuelto —en la app, o el Externo desde su enlace—, en hora de Ecuador. Se corrige a mano, cada casillero por su lado.

**Dónde se ve.**

- **En la matriz:** dos columnas nuevas, REALIZACIÓN y CULMINÓ, antes de «Cómo quedó», cada una con la fecha arriba y la hora abajo. Debajo de «Culminó» dice «lo puso FOREMAN»; si se corrigió uno solo de los dos casilleros, «la fecha la puso FOREMAN» o «la hora la puso FOREMAN». La matriz pasó a nueve columnas y a 1.262 puntos de ancho como mínimo: en una pantalla más angosta (también el iPad) se desliza hacia el costado, con «Lo solicitado» fijo.
- **En la ficha del punto:** un bloque «REALIZACIÓN», entre el comentario y «Cómo quedó», con los cuatro casilleros y un renglón que dice de dónde salió «culminó» («La fecha y la hora las puso FOREMAN: es cuando Johanna lo marcó resuelto. Si no fue entonces, corregilo acá»).
- **Un filtro nuevo:** «Sin realización».
- **El cliente en su enlace, el Externo en su página y el PDF:** un renglón por punto, «Realización: 22 dic · 14:00 · Culminó: 22 dic · 19:40», con lo mismo que la matriz y sin decir qué puso FOREMAN. El Externo lo ve; no lo escribe.

**Las reglas de «Culminó»**, con ejemplos:

| Qué pasa | Qué muestra «Culminó» |
|---|---|
| El punto se marca resuelto el 22/12 a las 19:40 | 22/12 · 19:40, «lo puso FOREMAN» |
| Se corrige solo la hora, a las 18:00 | 22/12 · 18:00, «la fecha la puso FOREMAN» |
| Se corrige la fecha al 21/12 | 21/12 y la hora vacía: la hora supuesta era de otro día |
| Se vacía un casillero que puso FOREMAN | lo vuelve a mostrar: lo supuesto no se borra |
| Se vacía un casillero escrito a mano | vuelve lo que supone FOREMAN |
| «No quedó bien» (el punto vuelve a «en proceso») | vacío, también lo escrito a mano; la realización se queda |
| Se escribe a mano antes de marcar el punto resuelto | queda lo escrito a mano |
| Culminó antes que la realización | avisa «Culminó antes de la realización: revisá las fechas», sin frenar |

**Cómo está hecho.** Lo supuesto **no se guarda**: se lee cada vez del momento en que el punto se marcó resuelto, que ya estaba en la observación (`obra_observaciones.resuelta_at`). Por eso vale también para los puntos que ya estaban resueltos antes de este cambio, se va solo si el punto vuelve a «en proceso», y no hizo falta un disparador ni tocar la tabla de las observaciones. **Solo se guarda lo escrito a mano**, en `entrega_puntos`, con quién lo escribió y cuándo.

**La migración 523** (`523_punch_list_realizacion.sql`; corrida en foreman-cde el 22/12/2026: no se cambia más; **falta en producción**, y va después de la 522). Diez columnas en `entrega_puntos` (fecha, hora, quién, nombre y cuándo, de cada momento); la función `entrega_realizado`, que firma con la persona de la sesión; y `entrega_lista_borrar` vuelta a definir igual que en la 522, con un solo cambio: lo que queda anotado de una lista borrada lleva también estos cuatro datos. Se puede correr más de una vez. **Sin la 523,** las columnas se ven, «Culminó» ya muestra lo supuesto, y al escribir dice «Falta la migración 523 del CDE en esta base»; el enlace del cliente y la página del Externo siguen andando.

**Dónde está.** `entrega/realizacion.js` (las reglas, sin pantalla), `entrega/Casilleros.jsx` (`Momento`), `entrega/TablaParaCompletar.jsx`, `entrega/FichaDelPunto.jsx`, `entrega/datosDeDocumentos.js` (`ponerRealizado`), `entrega/reglasDeDocumentos.js` (el filtro), `entrega/filasDeEntrega.js` (el PDF), `api/_acuerdosDeEntrega.js` y `api/_entregaDelExterno.js` (lo que ven el cliente y el Externo), `portal/PortalCliente.jsx`, `entrega/ListaDelExterno.jsx` y el final de `src/theme/tokens.css`. Ninguna función nueva en el servidor. Pruebas: `pruebas/punchListRealizacion.test.mjs`.

### Decidido por Claude, sin confirmar

- Que lo supuesto sea el momento en que el punto se marcó **resuelto**, y no cuando el equipo lo verificó.
- Las reglas de la tabla de arriba: que lo escrito a mano mande casillero por casillero, que lo supuesto no se pueda borrar y que «No quedó bien» borre el «culminó» escrito a mano.
- Que el cliente y el Externo vean la realización y cuándo culminó, como ya ven la fecha y el horario.
- Que haya filtro de «Sin realización» y no de «Sin culminó».
- La hora de Ecuador, fija (cinco horas menos que la de Londres).
- Que la realización sea una fecha y una hora, sin hora de salida.

### Lo que NO hace

- No lleva hora de salida de lo realizado: son dos momentos, cuándo se hizo y cuándo culminó.
- No calcula cuánto demoró ni compara lo planificado con lo que pasó.
- No deja «Culminó» vacío en un punto resuelto: si nadie lo corrige, vale el momento en que se marcó.
- No avisa a nadie cuando se escribe o se corrige.
- El Externo no lo escribe desde su página.
- **No se pudo ver en un iPad.** Los casilleros son los de §24, adentro de su caja; las dos columnas nuevas hacen la matriz más ancha y ahí se desliza.
- El PDF no se miró impreso: lleva los dos datos como un renglón más del texto del punto.
- «Duplicar un punch list»: no está (se le lleva dibujado).

### Probado antes de mandarlo (22/12/2026)

- **La migración, en seco contra foreman-cde** (corrida dos veces adentro de un cambio que al final se deshizo): 25 comprobaciones. Entre ellas: no acepta un recorrido interno, ni una fecha que no existe o con el año mal tecleado, ni una hora mal escrita; guarda cada momento con la firma de la sesión; lo que no se manda queda como estaba y lo vacío borra; sin cambio, no vuelve a firmar; el equipo no escribe la tabla a mano y nadie sin sesión llama a la función. Y la de borrar la lista, con la 523 encima: 26 de 26.
- **En el simulador** (datos inventados, ninguna base): en la matriz, guardar la realización, lo que pone FOREMAN, corregir la hora, vaciar lo supuesto, poner otra fecha y el aviso; en la ficha, el bloque, «No quedó bien» y volver a marcar resuelto; sin la 523; quien solo mira; el enlace del cliente; y la página del Externo, con el servidor de verdad sobre una base de mentira.
- **Pruebas:** 20 nuevas en `punchListRealizacion.test.mjs`, y las de `listaDeEntrega`, `punchListDesdeUnDocumento` y `punchListFotosYHorario` puestas al día (la matriz de nueve columnas, el filtro nuevo, lo que viaja al cliente).
- **En PRUEBAS CDE,** en la lista de ejemplo de «Diners Aereo GYE»: el punto 1 quedó resuelto (22/12, 19:40) con su realización (14:00), y el 2 con su realización (09:30), para que las dos columnas tengan algo que mostrar.

### Publicado el 22/12/2026 (Hernán: «Arregla y publica» y «Publica»)

**Lo que dijo Hernán.** Por el §24: «Arregla y publica». Por este §25, a la pregunta «¿Publico también la realización y «culminó» en el FOREMAN de verdad, o primero lo mirás en PRUEBAS CDE?» contestó: «Publica».

**Qué se publicó.** El §24 y este §25, enteros. `main` quedó en **45fdd22**: es 91c1efc —el commit de `cde` que se le mostró— más un commit sin cambios, para que Vercel lo arme como producción. Contra el `main` anterior (50e2739) son 24 archivos.

**No se publicó la hora elegida de una lista (§26, eb4c8fa),** que ya estaba en `cde`: su «Publica» fue anterior y vale para lo que se le había mostrado. Por eso el commit de publicación se armó con el contenido exacto de 91c1efc y no con la punta de `cde`; después se trajo a `cde` con `npm run traer-admin` (df71c1d), que quedó igual que estaba.

**Las migraciones fueron primero.** La 522 y la 523 las corrió ADMIN en producción el 22/12/2026, con el «Si» de Hernán en ese chat, y las comprobó (según avisó ADMIN): las dos anotadas; `entrega_borradas` con su regla de solo lectura y vacía; `entrega_puntos` con las diez columnas nuevas y los dos controles de fecha; las dos funciones con sus permisos, y `entrega_lista_borrar` ya en la versión de la 523. Un «Si» escrito en el chat de CDE no sirvió para esto: ADMIN corre en producción solo lo que Hernán le pide allá.

**Cómo se comprobó.** `npm run revisar` sobre 91c1efc: 3.205 pruebas, ninguna falla, y el armado con `CI=true` sin avisos. `main` no se había movido (50e2739). Después: Vercel armó 45fdd22 como Production y, leyendo el programa público, la dirección real sirve 45fdd22 y trae `entrega_lista_borrar` y `entrega_realizado`.

**Sin comprobar.** Nadie usó esto antes de publicarlo, ni en PRUEBAS CDE ni en el FOREMAN de verdad: Claude no entra con el PIN. La matriz no se vio en un iPad. Según ADMIN, Hernán estaba usando el punch list en producción esa noche (dos listas, de 52 y 41 puntos).

**PRUEBAS ADMIN siguió a `main`,** como en cada publicación: reemplazó lo que ADMIN tenía en prueba (13785dd), que ADMIN vuelve a mandar. ADMIN lo sabía y avisó «Podés publicar».

---

## 26. La hora se elige de una lista de horas marcadas (publicado el 23/12/2026)

**Publicado el 23/12/2026**, junto con los §26 a §29 (cómo se publicó está al final del §29). Donde más abajo dice «en PRUEBAS CDE», «sin publicar» o «SIN PUBLICAR», así estaba al escribirlo.

Hernán, 22/12/2026, casi a medianoche, usando el punch list: «Escoger la hora es difícil pues el contador de horas y minutos arranca en minutos random, debe tener horas marcadas como 14:00 a 15:30. No tan exacto como está».

**Qué pasaba.** La hora era el reloj del aparato: en el iPad abre una rueda que arranca en la hora del momento (las 23:17, por ejemplo) y hay que girar los minutos de a uno.

**Qué hace ahora.** La hora se elige de una lista de **horas marcadas, de media en media hora**: 06:00, 06:30, 07:00… La lista arranca a las 06:00, cuando empieza el día de una obra, y da la vuelta hasta las 05:30, así un trabajo de noche (22:00 a 05:30) se elige sin volver al principio. Primero va «—», sin hora. Elegida, se guarda sin esperar. Es el mismo casillero en la matriz y en la ficha, así que vale para el INGRESO, la SALIDA, la hora de realización y la de cuándo culminó.

**Lo que ya estaba guardado no se pierde.** Una hora que no es de las marcadas —las 19:43 que puso FOREMAN al marcarse resuelto el punto, un 22:10 escrito antes— sigue en la lista de ese casillero, en su lugar, y no se redondea.

**Dónde está.** `entrega/horario.js` (`HORAS_MARCADAS`, `horasParaElegir`), `entrega/Casilleros.jsx` (el casillero de la hora) y el final de `src/theme/tokens.css`. Sin migración. Pruebas: una nueva en `pruebas/punchListFotosYHorario.test.mjs`.

**Decidido por Claude, sin confirmar:** cada 30 minutos; que la lista arranque a las 06:00; que la hora que puso FOREMAN quede exacta.

**Lo que NO hace:** ya no se puede escribir una hora que no sea en punto o y media (un 14:10). La fecha sigue siendo el calendario del aparato. **No se pudo ver en un iPad.**

### Lo demás que dijo en ese mensaje

- **«En punch list hay otras opciones: 1. Iniciado el trabajo, queda en proceso. 2. Sigue abierto pero tiene fecha y hora de solución. 3. No se realiza... por algún motivo.»** Lo que hay hoy: la 1 está (en la ficha, «Cómo quedó» → «La están arreglando» pasa el punto a EN PROCESO); la 2 está (un punto abierto con su fecha y su horario); **la 3 no está**: el estado «anulada» existe en la base y se cuenta bien en todos lados, pero ninguna pantalla deja ponerlo.
- **«Hay actividades que inician un día y demoran dos días, ahora solo hay la opción de terminarla en el mismo día.»** Lo planificado tiene una sola fecha, con su ingreso y su salida. Lo que pasó (§25) sí admite dos días: la realización y cuándo culminó llevan cada uno su fecha.
- **«¿El cliente puede comentar?»** Se le contestó: solo en los puntos ya resueltos; ahí dice «Sí, quedó bien» o «Todavía no» y escribe qué falta. Eso no cambia el estado del punto: queda anotado y lo decide el equipo.
- **«¿Cómo comparto el link al cliente a que vaya verificando?»** Se le contestó: Observaciones → el proyecto → «Para aprobar» → «Enlace del cliente» → «Copiar». Desde «Punch list» hoy no se llega a ese botón (ahí no están las pestañas).

**Se le propuso, y espera su palabra (no programar antes):** el botón «No se realiza», con su motivo; que la SALIDA planificada tenga su propia fecha; y el enlace del cliente también adentro de «Punch list».

## 27. Los cinco estados de un punto, y el PDF como matriz (publicado el 23/12/2026)

**Publicado el 23/12/2026**, junto con los §26 a §29 (cómo se publicó está al final del §29). Donde más abajo dice «en PRUEBAS CDE», «sin publicar» o «SIN PUBLICAR», así estaba al escribirlo.

Hernán, 22/12/2026, a medianoche, después de leer lo que había (§26, «Lo demás que dijo»):

> «Diferencia bien. Abierta es que existe, pero aún no está coordinada, no tiene fecha ni hora. Se está ejecutando quiere decir que ya está planificada con su fecha y hora. Cancelada, no se hace. Terminada, se terminó y falta el visto bueno. Cerrada ya está con visto bueno del cliente y Admin nuestro.»

Y enseguida: «El formato pdf de salida, hazlo tipo matriz.. no listado».

### Los cinco estados

**El estado no se guarda: se lee de lo que el punto ya tiene.** Así nunca dice una cosa mientras sus casilleros dicen otra. No hay migración.

| Estado | Cuándo | Color |
|---|---|---|
| **Abierta** | No tiene su fecha o no tiene su hora de ingreso. Se dice cuál falta. | rojo |
| **Se está ejecutando** | Tiene su fecha y su hora de ingreso. Pasa sola. | naranja |
| **Terminada** | Se marcó terminada y le falta un visto bueno. Se dice cuál: el nuestro, el del cliente o los dos. | azul |
| **Cerrada** | Tiene nuestro visto bueno y el del cliente. | verde |
| **Cancelada** | No se hace. Lleva su motivo. | gris |

- **«La están arreglando» ya no está en la ficha.** El punto pasa a «Se está ejecutando» al tener su fecha y su hora; sacarle una de las dos lo devuelve a «Abierta».
- **Nuestro visto bueno** se da en la ficha: «La fui a ver: doy el visto bueno». Queda quién lo dio y cuándo.
- **El visto bueno del cliente** lo da él en su enlace, cuando el punto ya está terminado: «Sí, doy mi visto bueno» o «Todavía no» (y escribe qué falta). Un «todavía no» lo puede cambiar después por el visto bueno. Si el punto se devuelve y se termina de nuevo, lo que había contestado antes ya no vale: se le vuelve a preguntar.
- **Un punto que no se le muestra al cliente** (se le sacó «La ve el cliente») se cierra con nuestro visto bueno solo.
- **Cancelar:** en la ficha, «No se hace: cancelarla». Pregunta el motivo ahí mismo (no es obligatorio; se puede completar después). El punto queda en la lista, apagado y tachado, y deja de contar en lo que falta. Se puede volver a abrir («Volver a abrirla: sí se hace»). Quién canceló y quién volvió a abrir queda en las notas del punto. El motivo lo ven el cliente y quien lo arregla.
- **«Falta» es todo lo que no está cerrado ni cancelado**, en todas las cuentas: la del panel, la de la lista de proyectos, la de cada responsable, la del correo y la de la página del Externo.
- **Arriba de la lista**, en vez de la casilla «Ver también lo ya verificado», se elige qué mirar: «Lo que falta» (así abre), cada uno de los cinco estados con cuántos tiene, o «Todos».
- **Los mismos nombres y colores en todos lados:** la matriz (el sello va en la primera columna, que queda quieta, y en la última con lo que le falta), las tarjetas, la ficha, el panel (la barra del avance tiene un tramo por estado), el enlace del cliente, la página del Externo, el correo a los responsables y el PDF.
- **Las flechas de la ficha** siguen andando después de cancelar o cerrar un punto mirando «lo que falta»: van a sus vecinos por número.

**Dónde está.** Las reglas, en `entrega/estadosDelPunto.js` (no trae nada), copiadas igual en `api/_estadosDelPunto.js` para el servidor: si cambia una, cambia la otra (lo comprueba una prueba). Cancelar y volver a abrir, en `entrega/datosDeEstados.js`: usa el estado `anulada` y la nota de cierre que las observaciones tienen desde la migración 062. El motivo le llega al cliente por `api/_acuerdosDeEntrega.js`; en `api/portal.js` no entró código. Pruebas: `pruebas/punchListEstados.test.mjs` (nueva) y las del punch list, puestas al día.

**Decidido por Claude, sin confirmar:**

- Para «Se está ejecutando» cuentan la **fecha** y la **hora de ingreso**; la de salida no.
- Nuestro visto bueno lo da **cualquiera que pueda editar el proyecto**, no solo quien tiene el cargo de administrador.
- El visto bueno del cliente **solo lo da él, desde su enlace**: el equipo no lo puede anotar. **Consecuencia: los puntos que ya estaban «verificados» en las listas de verdad pasan a leerse «Terminada · Falta el visto bueno del cliente»** hasta que el cliente lo dé (o se les saque «La ve el cliente»). Se le preguntó si el equipo también lo puede anotar cuando el cliente lo da en persona.
- El motivo de una cancelación lo ven el cliente y el Externo.
- Los colores.

**Lo que NO hace:**

- No hay un estado «iniciado» aparte de «Se está ejecutando»: que alguien empezó el trabajo se lee de la realización (§25).
- La SALIDA no tiene su propia fecha, y el enlace del cliente sigue sin estar adentro de «Punch list»: se le propusieron y no dijo (§26).
- Quien no tiene la entrada «Punch list» y ve la lista en «Observaciones» la ve como un recorrido más, con los nombres y los botones de Observaciones (ahí, terminado se marca con «Resuelta»; el correo se lo dice).
- **No se pudo ver en un iPad.**

### El PDF de la lista es una matriz

Antes era un listado: un bloque por punto. Ahora es **una tabla, con la hoja apaisada**, y las mismas columnas que la matriz de la pantalla:

`N° · Lo solicitado · Fecha · Ingreso · Salida · Asignación · Comentario · Realización · Culminó · Estado · Cómo estaba · Cómo quedó`

- El **número** va sobre el color de su estado. En «Estado» va el nombre, en su color, y abajo lo que le falta (o el motivo, si está cancelada). Lo cancelado va en gris.
- En «Cómo estaba» y «Cómo quedó» va **una foto** de cada momento, la primera.
- El encabezado de la tabla se repite en cada hoja. Arriba, en la primera, los datos de la lista a la izquierda y la tabla «Por responsable» a la derecha.
- Al pie de la tabla, qué quiere decir cada color y, si hay alguno, el asterisco de «Culminó» (lo puso FOREMAN).
- **Después siguen las hojas de los planos** con sus pines, como antes; cada pin lleva el color del estado de su punto.

**Dónde está.** `entrega/filasDeEntrega.js` (las columnas y lo que va en cada celda) y `entrega/pdfDeEntrega.js`. Probado con 12 puntos inventados: 2 hojas de matriz con fotos y 4 de planos.

**Lo que NO hace:** si un punto tiene varias fotos de un mismo momento, en el PDF va la primera (en la pantalla y en los enlaces se ven todas). Con fotos entran unos 4 puntos en la primera hoja y unos 8 en las siguientes: una lista de 52 puntos da unas 7 hojas.

### Lo que también pidió y sigue

«Cuando se incluyan proveedores externos se vayan grabando y estén en un dropdown. TAMBIEN elegido la lista por responsables para poder enviar solo a cada quien sus responsabilidades.» Hecho en la entrega siguiente: §28.

## 28. Los Externos en una lista para elegir, y la lista por responsable (publicado el 23/12/2026)

**Publicado el 23/12/2026**, junto con los §26 a §29 (cómo se publicó está al final del §29). Donde más abajo dice «en PRUEBAS CDE», «sin publicar» o «SIN PUBLICAR», así estaba al escribirlo.

Hernán, 23/12/2026:

> «Cuando se incluyan proveedores externos se vayan grabando y estén en un dropdown. TAMBIEN elegido la lista por responsables para poder enviar solo a cada quien sus responsabilidades.»

Sin migración: no hay tabla nueva.

### 1. El Externo se elige de una lista, y lo nuevo queda guardado

Hasta ese día el Externo de un punto se escribía a mano cada vez, y lo escrito no quedaba en ningún lado para la próxima.

- En «¿Quién lo arregla?», el casillero del Externo muestra al que está puesto. **Al tocarlo se abre la lista, debajo:**
  1. **DE ESTE PROYECTO:** los que ya están escritos en algún punto del proyecto —primero el que más puntos tiene, con «en N puntos»— y sus Externos con enlace (Documentos → Externos; dicen «con enlace» y su empresa). El desactivado no se ofrece.
  2. **PROVEEDORES:** la lista de proveedores de FOREMAN, la misma de Caja chica y de las órdenes de compra, por orden alfabético.
- **Elegir uno lo guarda.** Al elegir a un Externo con enlace se escribe su nombre tal como está en su enlace: es lo que hace que el punto sea suyo.
- **En el renglón de arriba de la lista se escribe para buscar** —todas las palabras, en cualquier orden, sin mirar tildes ni mayúsculas, en el nombre o en la empresa—, **o un nombre nuevo.** Lo que no está se usa igual: con «Usar «…»», con Enter o tocando afuera.
- **Lo nuevo queda guardado en la lista de proveedores de FOREMAN** —no hay otra lista aparte—, por la misma puerta que Caja chica (`lib/proveedores.js` → `buscarOCrear`), que no repite al que ya está ni al que se le parece. Así, el que se escribe en un proyecto está para elegir en los demás. Dice «quedó guardado en la lista de proveedores» solo cuando de verdad se guardó uno nuevo.
- **En el punto se sigue guardando el nombre** (`responsable_externo`), como siempre.
- **Se guarda solo:** al elegir y, si hay algo escrito, al tocar afuera, con Enter y al cerrarse. Con el renglón vacío, cerrar no cambia nada. El que solo estaba buscando tiene «Cerrar sin cambiar nada» (o Escape). Si no se pudo guardar, lo dice ahí mismo, con «Probar de nuevo».
- **En el iPad se elige sin teclado:** el casillero es un botón, y el teclado sale recién al tocar el renglón de buscar.
- **Está en:** la matriz y la ficha del punch list, el formulario de un punto nuevo (el mismo de Observaciones) y la observación nueva marcada en un plano.

**Dónde está.** Las reglas, en `entrega/externosParaElegir.js` (solo trae cómo se compara un nombre). Los datos, en `entrega/datosDeExternos.js`: lee los puntos del proyecto, sus Externos —sin la llave del enlace— y `proveedores`; lo leído vale un minuto. El casillero, `entrega/ElegirExterno.jsx`. Pruebas: `pruebas/punchListExternosParaElegir.test.mjs`.

**Decidido por Claude, sin confirmar:**

- Lo nuevo se guarda **en la lista de proveedores de FOREMAN** (la de ADMIN, que el equipo ya puede leer y completar), y no en una lista propia del CDE.
- A esa lista va **solo lo que se escribe nuevo**: un nombre de tres letras o más que no encuentra a nadie, o lo que se manda con «Usar «…»». Elegir uno de la lista no agrega nada —los nombres viejos de los puntos y los Externos con enlace quedan en su proyecto—, y lo escrito que todavía encuentra nombres (una búsqueda a medias, «vid») queda en el punto pero no va a la lista.
- **Lo escrito y dejado sin elegir queda puesto tal cual** al tocar afuera, como en el casillero de proveedor de Caja chica.
- **La lista va debajo del casillero, en el renglón, y no flotando:** adentro de la matriz, que se corre de costado, una flotante se corta. Por eso se cierra con el toque ya hecho (`click`) y no cuando empieza: al cerrarse, lo de abajo sube, y cerrándola antes «Guardar» perdía su toque (pasó al probarlo). Recién abierta, por un instante no toma un toque: un doble toque elegía un nombre sin querer (también pasó).
- El mismo casillero en los formularios de Observaciones, que comparten el formulario.

**Lo que NO hace:**

- No ofrece los Externos con enlace ni los nombres escritos en **otros** proyectos, salvo que estén en la lista de proveedores.
- No corrige lo ya escrito de dos maneras: «Gasfitero López» y «gasfitero lopez» se ofrecen como uno solo, pero cada punto conserva lo que tiene.
- No le da un enlace al Externo que se elige: eso sigue en «Mandar a los responsables».
- Desde acá no se cambia ni se borra un proveedor.
- Si la pantalla se cierra sola con un nombre a medio escribir (el iPad, al pasar mucho tiempo en otra aplicación), ese nombre se pierde: lo escrito a medias no se guarda mientras se escribe, para que una búsqueda no termine de Externo.
- **No se pudo ver en un iPad.** En tamaño de tableta y con dedo simulado, sí: el teclado no sale al abrir la lista. Falta ver, con el teclado de verdad, los últimos puntos de una lista larga.

### 2. La lista por responsable, para mandarle a cada uno lo suyo

En el panel, en «Por responsable», cada persona tiene dos botones:

- **«Ver lo suyo»:** la lista de abajo queda solo con sus puntos. Arriba dice «Solo lo de {nombre} · Ver todos», y las cuentas de los estados pasan a ser las suyas. Se sale con «Ver todos» o tocando «Viendo lo suyo ✕».
- **«PDF de lo suyo»:** arma el PDF con **solo sus puntos**, con los números de la lista entera, y abre «Mandar lo de {nombre}»: «Compartir» (iPad y teléfono) o «Descargar», y WhatsApp o correo con la lista escrita, también solo con lo suyo.
- En «Sin responsable»: «Verlos» y «PDF de esos».

**El PDF de una persona** lleva su nombre en el título y en el nombre del archivo, «A cargo de», «Lo suyo» (su avance) y «SUS PUNTOS · n» (con «Solo lo que falta», «LO QUE LE FALTA · n»). De los planos, solo las hojas donde están sus pines. No lleva la tabla «Por responsable» ni la línea de lo que contestó el cliente en toda la lista.

**Dónde está.** `entrega/listaDeEntrega.js` (`esDe`, `losDe`), `entrega/filasDeEntrega.js`, `entrega/pdfDeEntrega.js`, `entrega/PanelDeEntrega.jsx` y `ModuloObservaciones.jsx`. Pruebas: `pruebas/punchListPorResponsable.test.mjs`.

**Decidido por Claude, sin confirmar:**

- Un punto con dos responsables sale en lo de los dos.
- Un punto cancelado sigue en lo de quien lo tenía, para que vea que no se hace, y no cuenta.
- «Ver lo suyo» vale para la lista donde se eligió: al pasar a otra lista se ve toda.

**Lo que NO hace:**

- **No cambia lo que ve el Externo en su enlace:** sigue viendo la lista entera, con lo suyo arriba (la «A» que Hernán eligió el 16/12/2026). Se le pregunta si ahí también debe ver solo lo suyo; no programarlo antes.
- No manda el PDF solo: lo comparte o lo adjunta la persona. El correo de «Mandar a los responsables» sigue igual: ya traía solo los puntos de cada uno, con el enlace a la lista entera.
- No arma de una vez un PDF por cada responsable: se hace de a uno.

### Probado antes de mandarlo (23/12/2026)

En el simulador, con datos inventados y los módulos de verdad:

- **El casillero:** abrir la lista (los dos grupos, con el puesto resaltado), elegir uno (se guarda en el punto y no agrega proveedores), buscar a medias y tocar afuera (queda en el punto, no va a la lista), «Cerrar sin cambiar nada», un nombre nuevo con Enter (queda en el punto y en `proveedores`, y aparece arriba en la lista), Escape, quitar al Externo, y un guardado que falla (lo dice, sigue valiendo lo anterior, y «Probar de nuevo» lo guarda).
- **El formulario de punto nuevo:** con el Externo todavía escrito en el renglón de buscar, un solo toque en «Guardar» anota el punto con ese Externo.
- **Con dedo simulado, en tamaño de tableta:** al abrir la lista el cursor no va al renglón de buscar (no sale el teclado).
- **Por responsable:** «Ver lo suyo» (el aviso, las cuentas y la matriz con sus 2 puntos), «PDF de lo suyo» (3 hojas: la matriz con sus 2 puntos y sus números de la lista, y los 2 planos con sus pines) y el mensaje escrito para WhatsApp.

## 29. Agregar un punto en una sola página, y la ficha sencilla (publicado el 23/12/2026)

**Publicado el 23/12/2026**, junto con los §26 a §29 (cómo se publicó está al final del §29). Donde más abajo dice «en PRUEBAS CDE», «sin publicar» o «SIN PUBLICAR», así estaba al escribirlo.

Hernán, 23/12/2026:

> «Reo que le camino de agregar un item del punch list es muy largo, dos paginas distintas, la primera e=informacion preliminar y posterior otras pagina con mas datos, revisa»

Tenía razón. «+ Punto» abría un formulario corto (qué falta, dónde, prioridad, quién, foto) y, al guardar, se abría sola la ficha, que volvía a pedir la foto y quién lo arregla. Se le llevó dibujada una sola página, con la pregunta «¿La hago así, en una sola página?», y contestó:

> «Si. Hazlo sencillo. Fotos como estaba como quedó side by side. Fecha de ingreso fecha de terminación con hora. Comentarios solo 1 campo. Se pueden adicionar. Estado.»

Y mientras se hacía:

> «Tal vez categorías escritas y guardadas. Baños, accesorios, acabados, pinturas, etc»
>
> «Que el PDF resultante sea una matriz»

Sin migración: todo se guarda donde ya se guardaba. Las categorías van aparte, en la sección 30.

### 1. «+ Punto» abre la página directamente

- **Una sola página.** «+ Punto» abre la ficha del punto, vacía, con el cursor en «¿Qué falta?». Ya no hay un formulario antes.
- **El punto se crea solo** apenas se escribe qué falta: al salir del casillero, con Enter, al dejar de escribir un momento, o al cerrar. No hay botón de guardar ni nada obligatorio. Arriba pasa a decir «Punto 13 ✓ Guardado».
- **Mientras no existe, lo demás está a la vista y apagado:** todavía no tiene dónde guardarse. Al crearse se habilita, sin perder el cursor ni lo escrito.
- **Se crea una sola vez.** Lo que se sigue escribiendo mientras se crea espera, y va al punto ya creado. El «¿dónde?» escrito antes que el «¿qué falta?» va con él.
- **«+ Otro punto»** deja este guardado y abre uno en blanco. **«Listo»** vuelve a la lista. De un punto nuevo no se pasa al de al lado con las flechas.
- **Cerrar guarda.** Lo escrito y no guardado se guarda al cerrar o al pasar a otro punto. Ese punto no se vuelve a abrir: queda en la lista.
- **Si no se pudo guardar,** lo dice arriba, en rojo, con lo que se había escrito, y el casillero queda en rojo: al salir de él otra vez, prueba de nuevo. Si la página ya se cerró, lo dice la pantalla de la lista.
- **Con la señal lenta** la página se abre igual: la ficha está puesta desde que se entra al punch list y no dibuja nada hasta que hay un punto abierto. Por eso, además, el teclado del iPad debería salir solo al tocar «+ Punto».
- El formulario corto de antes queda para Observaciones, que no tiene ficha, y para una base sin las tablas del punch list.

### 2. La ficha, sencilla: la misma para un punto nuevo y para uno que ya estaba

En este orden, y nada más:

1. **LO SOLICITADO:** qué falta y dónde. Un botón **«Urgente»**, de un toque. En un punto que ya estaba, «corregir el texto» (ahí también está el detalle).
2. **FOTOS: «cómo estaba» y «cómo quedó», una al lado de la otra,** también en el teléfono. Una sola foto ocupa su mitad entera; varias van en cuadritos.
3. **INGRESO y TERMINACIÓN,** uno al lado del otro, cada uno con su **fecha** y su **hora** (la hora se elige de la lista de horas marcadas, sección 26).
4. **ASIGNACIÓN:** quién lo arregla, del equipo o un Externo de la lista (sección 28).
5. **COMENTARIOS: un solo casillero.** Cada comentario que se agrega —con «Agregar», con Enter, al salir del casillero o al cerrar— queda en la lista, debajo de los anteriores, con el día y quién lo escribió: «23/12 Hernán: el cliente pide silicona blanca». «corregir» muestra el texto entero, para arreglar o sacar uno.
6. **ESTADO:** el de los cinco estados (sección 27), con sus botones y los dos vistos buenos. No cambió.

Al pie siguen «La ve el cliente» y «Borrar el punto», y lo del plano y las consultas.

**Dónde se guarda cada cosa** (nada nuevo en la base):

| En la ficha | Se guarda en |
|---|---|
| Ingreso: fecha | `obra_observaciones.fecha_limite` (lo que la matriz llamaba «Fecha») |
| Ingreso: hora | `entrega_puntos.hora_ingreso` (521) |
| Terminación: fecha y hora | `entrega_puntos.culmino_fecha` y `culmino_hora` (523): **es lo que se llamaba «culminó»** |
| Comentarios | `entrega_puntos.acuerdo` (520), todos juntos, **uno por renglón** |
| Urgente | `obra_observaciones.prioridad`: `urgente` o `media` |

- **La terminación la sigue suponiendo FOREMAN** si nadie la escribe: es el momento en que el punto se marcó terminado (sección 25). Y se puede escribir antes, para decir cuándo va a terminar.
- **Si la terminación es anterior al ingreso, se avisa.** No frena nada.
- **Los comentarios son el mismo texto** que la matriz muestra en «Comentarios» y que el cliente ve en su enlace. Lo que ya estaba escrito sigue ahí: cada renglón es un comentario. Entre todos entran 2.000 letras (lo dice la base); si uno más no entra, se avisa antes de mandarlo.
- **Dos comentarios agregados seguidos no se pisan,** aunque la señal esté lenta: van de a uno, y cada uno se suma al anterior.

### 3. La matriz y el PDF, con las mismas columnas

- **En la pantalla:** LO SOLICITADO · INGRESO · TERMINACIÓN · ASIGNACIÓN · COMENTARIOS · CÓMO QUEDÓ. Eran nueve columnas y son seis: entra en el iPad sin correrla de costado.
- **El PDF de la lista es la matriz** (ya lo era desde la sección 27; él lo volvió a pedir): N° · Lo solicitado · Ingreso · Terminación · Asignación · Comentarios · Estado · Cómo estaba · Cómo quedó. La terminación que supuso FOREMAN lleva un asterisco, con su nota al pie.
- **Los filtros de «lo que falta»:** Sin fecha · Sin hora · Sin responsable · Sin comentario. Se fue «Sin realización».
- En el enlace del cliente y en el del Externo, lo único que cambió es una palabra: «Culminó:» ahora dice «Terminación:».

### Lo que ya estaba cargado no se borró

**La hora de salida** (521) **y la realización** (523) **ya no se piden.** Lo que un punto tenía ahí sigue en la base y se dice en chico: «Anotado antes: salida 12:30 · realización 26 dic · 22:10» en la ficha, y «Antes: …» en la matriz, debajo de la terminación. En el PDF no sale. En los enlaces del cliente y del Externo, la realización cargada se sigue diciendo, como antes.

Las «notas» de la ficha de antes (`observacion_notas`) ya no tienen casillero: quedan para leer, en «historial (n)».

### Dónde está

`entrega/FichaDelPunto.jsx` (la página), `entrega/comentarios.js` (las reglas de los comentarios; no trae nada), `entrega/realizacion.js` (`ingresoDe`, `terminacionDe`, `terminaAntesDeIngresar`, `anotadoAntesDice`), `entrega/TablaParaCompletar.jsx`, `entrega/filasDeEntrega.js` y `entrega/pdfDeEntrega.js` (las columnas), `entrega/reglasDeDocumentos.js` (los filtros), `ModuloObservaciones.jsx` (`crearElPunto`, `abrirPuntoNuevo`, `cerrarLaFicha`) y `theme/tokens.css` (los anchos de la matriz). Pruebas: `pruebas/punchListUnaSolaPagina.test.mjs` y `pruebas/punchListRealizacion.test.mjs`.

### Decidido por Claude, sin confirmar

- **«Terminación» es lo que se llamaba «culminó»,** con el nombre que él usó. Se guarda en el mismo lugar.
- **La hora de salida y la realización ya no se piden.** Él pidió dos momentos, ingreso y terminación; cuatro era lo que hacía larga la matriz. No se borró nada.
- **Cada comentario lleva el día y el primer nombre** de quien lo escribió, y **todos los ve el cliente.**
- **Un comentario es un renglón:** lo que se pega con saltos de renglón queda en uno solo.
- **«Urgente» es un solo toque,** en vez de las cuatro prioridades. Lo que tenía «alta» o «baja» lo conserva hasta que se toque.
- **Quien anota un punto nuevo también dice si es urgente y quién lo arregla,** como dejaba el formulario de antes. El ingreso y la terminación los escribe quien edita el proyecto, como antes.
- **La asignación se quedó,** aunque no estaba en su lista: sin ella no hay «lo suyo» de cada responsable.
- **El detalle no está en un punto nuevo.** Se escribe con «corregir el texto», o va como comentario.
- **La página de un punto nuevo no tiene flechas.**

### Lo que NO hace

- **No tiene categorías:** llegaron enseguida, aparte, en la sección 30.
- No cambia el enlace del Externo ni el del cliente, salvo la palabra «Terminación».
- No borra ni pasa a otro lado la hora de salida ni la realización ya cargadas.
- No avisa a nadie cuando se agrega un comentario.
- No deja editar un comentario de a uno: «corregir» abre el texto entero.
- **No se pudo ver en un iPad.** En tamaño de tableta y de teléfono, sí. Falta ver con el teclado de verdad si sale solo al tocar «+ Punto»; si no sale, se toca el casillero.

### Probado antes de mandarlo (23/12/2026)

En el simulador, con datos inventados y los módulos de verdad:

- **Un punto nuevo:** «+ Punto» abre la página con el cursor en «¿Qué falta?» y lo demás apagado. Al escribir y esperar, o con Enter enseguida, se crea **un solo** punto, en su lista, con la fecha del recorrido y a la vista del cliente; el cursor y lo escrito no se pierden. Seguir escribiendo y poner el lugar va al mismo punto.
- **«+ Otro punto» y «Listo»:** escribir y tocar «Listo» enseguida guarda ese punto y cierra, sin repetirlo.
- **Los comentarios:** con Enter y con «Agregar», uno por renglón, con el día y el nombre. **Con cada pedido tardando 1,2 segundos, tres agregados en menos de medio segundo quedaron los tres, en orden.**
- **El ingreso** con fecha y hora pasa el punto a «Se está ejecutando». **«Terminada»** llena la terminación con lo que supone FOREMAN, y lo dice.
- **Un guardado que falla:** con la página abierta, el aviso arriba, el casillero en rojo, lo escrito sigue ahí y no se creó nada. Tocando «Listo» enseguida, el aviso sale en la pantalla de la lista, con lo escrito.
- **Un punto que ya estaba:** los bloques en orden, las dos fotos lado a lado (también a 390 de ancho), y «Anotado antes: salida 12:30».
- **La matriz** entra a 1.024 de ancho. **El PDF:** 6 hojas, la matriz con las nueve columnas y sus notas al pie.

### Publicado el 23/12/2026 (Hernán: «Si. Publica»)

**Lo que dijo Hernán.** Se le pasaron las categorías (§30) con la lista de todo lo que seguía en PRUEBAS CDE sin publicar —las horas marcadas, los cinco estados, el PDF como matriz, los Externos en lista, la lista por responsable, la página única y las categorías— y la pregunta «¿Publico todo eso en el FOREMAN de verdad, o primero lo mirás en PRUEBAS CDE?». Contestó: «Si. Publica».

**Qué se publicó.** Los §26 a §29, enteros. `main` quedó en **cdc5995**: es `cde` 05e9db1 —lo que se le había mostrado— unido a lo que ADMIN había publicado minutos antes (8d75e46: los gastos en órdenes de cambio por aprobar, con la 236). No había ningún archivo en común.

**No se publicaron las categorías (§30, 795bca5),** aunque su «Publica» las incluye: necesitan la migración 524 corrida en producción, y eso lo hace ADMIN cuando Hernán se lo pide en ese chat. Si el código llegara antes, cada lectura de la tabla que falta le mandaría un aviso a Sentry. Por eso el commit de publicación se armó sin ellas, y van en una segunda publicación (hecha el mismo día: final del §30).

**`main` se movió mientras se preparaba.** El primer commit de publicación se armó sobre 45fdd22, sin saber que ADMIN acababa de publicar. No se empujó: la comprobación «¿`main` es parte de este commit?» dio que no —las dos carpetas comparten lo que saben del remoto, así que se vio enseguida— y ADMIN lo avisó. Se rehízo saliendo de 8d75e46. El empuje a `main` va siempre sin `--force`: de haberse intentado, GitHub lo habría rechazado.

**Cómo se comprobó.** `npm run revisar` sobre cdc5995: 3.280 pruebas (las 3.267 de 05e9db1 y las 13 que sumó ADMIN), ninguna falla, y el armado con `CI=true` bien. Después: Vercel armó cdc5995 como Production y, leyendo el programa público, la dirección real sirve cdc5995. Se trajo a `cde` con `npm run traer-admin` (94a680e).

**Sin comprobar.** Nadie usó esto antes de publicarlo, ni en PRUEBAS CDE ni en el FOREMAN de verdad: Claude no entra con el PIN. No se vio en un iPad: falta ver si el teclado sale solo al tocar «+ Punto».

**PRUEBAS ADMIN siguió a `main`,** como en cada publicación. ADMIN estaba avisado.

## 30. La categoría de cada punto del punch list (publicado el 23/12/2026)

**Publicado el 23/12/2026** con el «Si. Publica» de Hernán (final del §29), después de que la 524 corrió en producción. `main` quedó en 1cd4586. Cómo se hizo, al final de esta sección.

Hernán, 23/12/2026, mientras se hacía la ficha sencilla (sección 29):

> «Tal vez categorías escritas y guardadas. Baños, accesorios, acabados, pinturas, etc»

**Migración 524** (`524_punch_list_categorias.sql`), corrida en foreman-cde el 23/12/2026 y, ese mismo día, **en producción por ADMIN**, con el pedido de Hernán en ese chat («Corre 524 del CDE»). No se cambia más: una corrección va en una migración nueva. La próxima libre del CDE es la **525**.

### Qué hace

- **Cada punto puede tener una categoría.** Se elige en su ficha, debajo de lo solicitado: las guardadas son botones, y un toque la pone. Otro toque en la que está puesta se la saca.
- **Escritas y guardadas.** «+ Otra» abre un renglón para escribir una nueva. Queda guardada en la lista de la oficina, y desde ahí se elige de un toque en los demás puntos y en los demás proyectos. Se guarda sola: con Enter, al salir del renglón y al cerrar la ficha.
- **La lista nace con las cuatro que él nombró:** Baños, Accesorios, Acabados y Pinturas.
- **«Baños», «baños» y «BANOS» son la misma.** Vale como se escribió la primera vez. Una nueva queda con la primera letra en mayúscula, como las demás.
- **«corregir la lista»** deja sacar una guardada —una mal escrita, o que ya no se usa—, preguntando antes. Los puntos que la tienen la conservan: deja de ofrecerse, nada más. Solo quien edita el proyecto.
- **En la matriz,** cada punto muestra su categoría en una etiqueta gris, al lado del estado. En las tarjetas va en el renglón chico.
- **Arriba de la lista se elige qué categoría mirar:** «CATEGORÍA · Todas · Baños 2 · Pinturas 1 · Sin categoría 7». El renglón aparece cuando algún punto de la lista tiene categoría. Mirando una, las cuentas de cada estado son las de esa. Se combina con «Ver lo suyo» de un responsable.
- **En el PDF** —que es la matriz— va en la celda «Lo solicitado», debajo del lugar: «Categoría: Baños». No hay columnas nuevas.
- **«Borrar la lista»** (sección 24) anota también la categoría de cada punto borrado. La lista guardada de categorías no se borra con ninguna lista.

### En la base (524)

- **`entrega_categorias`:** la lista guardada, una por oficina (`organizacion_id`). El nombre, hasta 30 letras, y su `clave` para comparar (minúsculas, sin tildes, sin signos: `entrega_categoria_clave`), que no se repite en la oficina. Quién la escribió y cuándo. El equipo la lee; nadie la escribe desde la app.
- **`entrega_puntos.categoria`:** el nombre, como el Externo de un punto. Con quién la puso y cuándo (`categoria_por`, `categoria_nombre`, `categoria_at`).
- **`entrega_categoria(punto, categoría, autor)`:** se la pone a un punto de un punch list. Una nueva entra a la lista; la que ya estaba va como está guardada; vacía se la saca. Firma con la persona de la sesión, como las demás (`entrega_firma`).
- **`entrega_categoria_quitar(categoría, autor)`:** saca una de la lista guardada. No toca los puntos.
- **`entrega_lista_borrar`:** es la de la 523, con un solo cambio: lo que queda anotado lleva `p.categoria`.

### Sin la 524

La pantalla no muestra nada de categorías y nada se rompe: la lista guardada no se puede leer (`sinTabla`) y ningún punto trae categoría.

**Ojo al publicar:** en el FOREMAN de verdad, leer una tabla que no existe le manda un aviso a Sentry (`fallaDeLaBase`), y Sentry un correo a Hernán. Por eso la 524 se corre en producción **antes** de que el código llegue a `main`, como dice la hoja.

### Dónde está

`entrega/categorias.js` (las reglas; no trae nada), `entrega/datosDeCategorias.js` (leer y guardar; la lista se pide una vez y la comparten todas las fichas), `entrega/ElegirCategoria.jsx` (el renglón de la ficha), `entrega/Casilleros.jsx` (`guardar.categoria`), `entrega/FichaDelPunto.jsx`, `entrega/TablaParaCompletar.jsx` (la etiqueta), `entrega/filasDeEntrega.js` (el PDF) y `ModuloObservaciones.jsx` (el renglón de arriba de la lista). Pruebas: `pruebas/punchListCategorias.test.mjs`.

### Decidido por Claude, sin confirmar

- **La lista guardada es una sola para toda la oficina,** no una por proyecto: «guardadas» para no escribirlas de nuevo en cada obra.
- **Una categoría por punto,** no varias.
- **Se elige en la ficha,** no en la matriz: la matriz ya tiene seis columnas.
- **Hasta 30 letras.**
- **Una nueva queda con la primera letra en mayúscula;** el resto, como se escribió («PVC» sigue «PVC»).
- **Sacar una de la lista no se la saca a los puntos,** y lo hace solo quien edita el proyecto.
- **«Sin categoría» no se puede guardar como nombre:** así se llaman, arriba de la lista, los puntos que no tienen ninguna.
- **No es obligatoria,** y no cambia el estado de un punto.

### Lo que NO hace

- **El cliente y el Externo no la ven** en sus enlaces.
- **NOVA no la pone** al armar un punch list desde un documento.
- **No hay «PDF de una categoría»** ni se manda por categoría. El mensaje escrito para los responsables no la nombra.
- **No se puede cambiarle el nombre a una categoría:** se saca de la lista y se escribe de nuevo; los puntos que tenían la vieja siguen con la vieja.
- **No se pudo ver en un iPad.** En tamaño de tableta, sí.

### Probado antes de mandarlo (23/12/2026)

- **En foreman-cde, adentro de una transacción que se deshizo** (no quedó nada escrito): la lista nace con las cuatro; «  baños » queda «Baños», firmada; una nueva se guarda; la misma escrita distinto en otro punto queda como la primera; sin cambio no se vuelve a firmar; vacía se la saca; los tres errores saltan; sacar una de la lista deja al punto con la suya; y lo que anota «Borrar la lista» lleva la categoría.
- **En el simulador, con datos inventados y los módulos de verdad:** un toque pone «Baños» y se ve en la ficha, en la matriz y en el renglón de arriba; «+ Otra» con Enter guarda «carpintería» como «Carpintería»; escrita y cerrando la ficha sin Enter, se guarda igual, en ese punto; «CARPINTERIA» en otro punto queda como la guardada; otro toque se la saca; mirando «Sin categoría», ponerle una a un punto y pasar al siguiente con la flecha; «corregir la lista» saca una y los puntos la conservan; en un punto nuevo el renglón aparece recién cuando el punto existe; con un guardado que falla, el aviso arriba y lo escrito vuelve al renglón; con la base sin la 524, ni renglón ni filtro ni errores; y en el PDF, «Categoría: Baños» en su celda.

### Publicado el 23/12/2026 (Hernán: «Si. Publica»)

**Lo que dijo Hernán.** Su «Si. Publica» (final del §29) nombraba las categorías. Quedaron esperando la 524 en producción; se le explicó que eso lo corre ADMIN y solo si él se lo pide en ese chat. Lo pidió ahí: «Corre 524 del CDE».

**La 524 en producción.** La corrió y la comprobó ADMIN, que avisó: quedó anotada en `foreman_migraciones`; `entrega_categorias` tiene sus reglas (el equipo lee, `anon` nada) y las cuatro categorías de la oficina; `entrega_puntos` tiene las cuatro columnas nuevas y sus 93 puntos están sin categoría; y las funciones las ejecuta el equipo y no `anon`, con `entrega_lista_borrar` ya en la versión de la 524. Desde esta carpeta no se entra a producción: eso es lo que informó ADMIN, no algo que se haya mirado desde acá.

**Qué se publicó.** Este §30, entero: 14 archivos. `main` quedó en **1cd4586**, un commit nuevo con el mismo contenido que `cde` 1e1fdb8. `main` no se había movido desde cdc5995 (se miró el remoto justo antes de subir) y el empuje fue sin `--force`.

**Cómo se comprobó.** `npm run revisar` había pasado sobre ese mismo contenido (1e1fdb8): 3.293 pruebas, ninguna falla, y el armado con `CI=true` bien. Después: Vercel armó 1cd4586 como Production y, leyendo el programa público, la dirección real sirve 1cd4586 y los pedazos que carga aparte ya nombran `entrega_categorias`. `cde` avanzó a 1cd4586 con `npm run traer-admin`.

**Sin comprobar.** Nadie usó las categorías antes de publicarlas, ni en PRUEBAS CDE ni en el FOREMAN de verdad: Claude no entra con el PIN. No se vieron en un iPad.

## 31. Pegar una captura y arrastrar fotos a un punto del punch list (subido directo el 23/12/2026)

Hernán, 23/12/2026, uno detrás del otro:

> «en punch list a parte de subir o elegior fotos. poder hacer compy paste de una pantalla.»
>
> «o arrastrar fotos»
>
> «no pases or pruebas solo sube al main»

**Sin migración.** Por su tercer mensaje no pasó por PRUEBAS CDE: es el «publicá directo» de la hoja. Cómo se subió, al final de esta sección.

### Qué hace

En la ficha de un punto, una foto entra ahora de cuatro maneras: la cámara, la galería, **pegada** y **arrastrada**.

- **El botón «Pegar».** Cada mitad de «FOTOS» —cómo estaba y cómo quedó— tiene el suyo, al lado de «Sacar una foto» y «Elegir fotos». Sube la captura de pantalla que está copiada, a esa mitad.
- **Con el teclado:** ⌘V en la Mac, Ctrl+V en Windows, con la ficha abierta. Va a la mitad sobre la que está el cursor.
- **Arrastrando:** una o varias fotos, desde otra ventana, soltadas sobre una mitad. Mientras se arrastra, esa mitad se marca con una línea punteada.
- **Lo que llega sin decir a qué mitad va, se pregunta:** «Pegaste 1 captura. ¿Dónde va? · Cómo estaba · Cómo quedó · No pegarla». Pasa al pegar con el cursor en otra parte, y al soltar fuera de las dos mitades. No sube nada hasta que se elige.
- **Suben como las demás,** de a una y por el mismo lugar que las de la galería. Ahora se avisa «Subiendo la foto…» también cuando es una sola: lo pegado y lo arrastrado no abren ninguna ventana, y sin eso no se vería que algo está pasando.
- **Lo que no es una imagen** —un PDF, un Excel— no sube, y se dice.
- **En un casillero de escribir, pegar texto sigue pegando texto.**
- **Un punto nuevo que todavía no dice qué falta no recibe fotos:** se avisa que primero se escriba eso.
- **Mientras sube lo anterior, lo nuevo no entra:** se avisa que espere.
- **Una foto soltada en cualquier parte de la ficha ya no hace que el navegador abra la foto en lugar de FOREMAN.**

### Decidido por Claude, sin confirmar

- **⌘V va a la mitad donde está el cursor; si el cursor está en otro lado, se pregunta.** Nunca se adivina si una foto es de cómo estaba o de cómo quedó.
- **En un casillero de escribir, si lo copiado trae texto, gana el texto:** lo copiado de una planilla trae el texto y también su dibujo.
- **Una foto de la misma ficha no se puede arrastrar:** soltarla en la otra mitad la subiría de nuevo. No hay «mover de una mitad a la otra».
- **La captura pegada con el botón se llama «captura-AAAAMMDD-HHMMSS.png».** La pegada con el teclado, como la entrega el navegador.
- **No se achican ni se convierten:** suben como llegan, igual que las de la galería.

### Lo que NO hace

- **No está en el enlace del Externo ni en el del cliente.**
- **No está en Observaciones** (recorridos internos o con el cliente): ahí las fotos siguen entrando por la cámara y la galería.
- **No está en «Desde un documento»,** donde se suben los PDF que lee NOVA.
- **El botón «Pegar» depende del navegador.** Safari, en la Mac y en el iPad, antes de dejar leer lo copiado muestra un cartelito «Pegar» que hay que tocar. Donde no se puede, se dice cómo pegar con el teclado.
- **No se probó con un portapapeles de verdad, ni arrastrando con la mano, ni en un iPad.** En el simulador se le dio a la pantalla lo mismo que le da el navegador: el aviso de «pegaron esto» y el de «soltaron esto», con sus archivos.

### Dónde está

`entrega/fotosPegadas.js` (las reglas; no trae nada), `entrega/FichaDelPunto.jsx` (el botón, lo pegado, lo soltado y la pregunta) y `ModuloObservaciones.jsx` (`subirFotos`: la subida de varias fotos quedó en un solo lugar, que usan la galería, lo pegado y lo arrastrado). Pruebas: `pruebas/punchListPegarYArrastrar.test.mjs`. Dos pruebas viejas que miraban el texto de la subida se pusieron al día: la regla que cuidan es la misma.

### Probado antes de subirlo (23/12/2026)

- **En el simulador, con datos inventados y los módulos de verdad:** dos fotos soltadas sobre «cómo quedó» suben a «cómo quedó», y la mitad se marca mientras se arrastra; una captura pegada con el cursor en otro lado pregunta dónde va, no sube antes de elegir, y sube a la mitad elegida; con el cursor sobre «cómo quedó», va directo ahí; el botón «Pegar» sube lo copiado con su nombre de captura; si lo copiado es solo texto, o el navegador no deja leer, lo dice; un PDF soltado no sube y lo dice; tres fotos soltadas fuera de las mitades preguntan dónde van; en un casillero, lo copiado con texto se pega como texto; en un punto nuevo sin escribir, avisa y no sube nada; «No pegarla» no sube nada. En el ancho del teléfono nada se sale de su lugar.
- **Pruebas de lo tocado:** 427, ninguna falla.

### Subido directo el 23/12/2026 (Hernán: «no pases or pruebas solo sube al main»)

**Qué se subió.** Esta sección entera: 7 archivos (3 del programa, 3 de pruebas y este documento). `main` quedó en **3294180**, un commit nuevo con el mismo contenido que `cde` 1cc6485. `main` no se había movido desde 1cd4586 (se miró el remoto justo antes de subir) y el empuje fue sin `--force`.

**Cómo se comprobó.** `npm run revisar` sobre 1cc6485: 3.319 pruebas, ninguna falla, y el armado con `CI=true` bien. Después: Vercel armó 3294180 como Production y, leyendo el programa público, la dirección real sirve 3294180 y el pedazo de la ficha ya trae el botón «Pegar» y la pregunta «¿Dónde va?». `cde` lo trajo con `npm run traer-admin`.

**Sin comprobar.** No pasó antes por PRUEBAS CDE: llegó a `cde` al mismo tiempo. Nadie lo usó adentro del FOREMAN de verdad: Claude no entra con el PIN. No se probó con un portapapeles de verdad, ni arrastrando con la mano, ni en un iPad.

## 32. Las canceladas, también en el listado (23/12/2026)

**Publicado el 23/12/2026**, junto con los §33 y §34 (cómo se publicó está al final del §34). Donde más abajo dice «en PRUEBAS CDE», «sin publicar» o «no publicado», así estaba al escribirlo.

**Desde el 26/12/2026 cada cancelada va en el lugar de su número, y ya no al final y aparte** (§39: «Poner el listado en el mismo orden siempre»). Lo demás de esta sección sigue igual.

Hernán, 23/12/2026, mientras se subía lo de la sección 31:

> «mostrar las actividades canceladas tambien en el listado»

**Sin migración.** Claude entendió que el «no pases or pruebas solo sube al main» de la sección 31 valía también para este pedido, y no era así: ese permiso fue para lo de pegar y arrastrar. **Quedó en PRUEBAS CDE (cde 45d38f7) y espera el sí de Hernán para subir a `main`.**

### Qué hace

- **Antes:** la lista abre mirando «Lo que falta», y ahí una actividad cancelada desaparecía. Para verla había que tocar «Cancelada» o «Todos».
- **Ahora, mirando «Lo que falta», las canceladas van al final,** después de un renglón que las separa: «1 CANCELADA · no se hace». En la matriz van apagadas y tachadas, con su motivo; en las tarjetas, con el título tachado.
- **No cuentan.** «Lo que falta 9» sigue diciendo 9, y «Faltan 9 de 11» también.
- **Son las de lo que se mira:** con «Ver lo suyo» de un responsable, o con una categoría elegida, van solo las canceladas de eso.
- **En la matriz, buscando lo que falta completar** —«Sin fecha», «Sin hora», «Sin responsable», «Sin comentario»— **no van, ni se cuentan:** a una cancelada no le falta nada.
- **Mirando «Cancelada» o «Todos» no cambió nada.**

### Decidido por Claude, sin confirmar

- **«El listado» es la lista de la pantalla,** en la matriz y en las tarjetas.
- **Van al final y aparte,** no mezcladas con las demás por su número. Cada una conserva su número.
- **El PDF no cambió.** Con «Solo lo que falta» sigue sin las canceladas; el de la lista entera ya las traía, apagadas.

### Lo que NO hace

- **No cambia lo que ven el Externo ni el cliente** en sus enlaces. El del Externo ya decía «Cancelada: no se hace», con el motivo.
- **No cambia las cuentas** de ninguna parte: ni arriba de la lista, ni por responsable, ni en la lista de proyectos.
- **No se pudo ver en un iPad.** En el simulador, sí.

### Dónde está

`entrega/canceladas.js` (las reglas; solo trae los estados), `ModuloObservaciones.jsx` (qué canceladas van, y las tarjetas) y `entrega/TablaParaCompletar.jsx` (la matriz). Las reglas no se pusieron en `estadosDelPunto.js` porque el servidor usa una copia igual de ese archivo. Pruebas: `pruebas/punchListCanceladasEnElListado.test.mjs`.

### Probado antes de subirlo (23/12/2026)

- **En el simulador, con datos inventados y los módulos de verdad:** mirando «Lo que falta» salen los 9 que faltan y, después del renglón «1 CANCELADA · no se hace», la cancelada, tachada y con su motivo; las cuentas de arriba no cambiaron («Lo que falta 9», «Todos 9», «Sin fecha 6»); con «Sin fecha» la cancelada no aparece; mirando «Todos» va una sola vez, en el lugar de su número; mirando «Cancelada» o «Cerrada», lo de siempre; y en tarjetas va al final, con el título tachado.

## 33. Duplicar un punch list, para proponer dos opciones (23/12/2026)

**Publicado el 23/12/2026**, junto con los §32 y §34, después de que la 525 corrió en producción (cómo se publicó está al final del §34). Donde más abajo dice «en PRUEBAS CDE», «sin publicar» o «no publicado», así estaba al escribirlo.

Hernán, 22/12/2026:

> «Importante poder duplicar un punch list por si quieres proponer dos opciones de gestión... me explico?»

Se le llevó dibujado el 23/12/2026, con la copia como un borrador que solo veía el equipo, y con la pregunta de si prefería que el cliente viera las dos. Contestó:

> «ver el cliente las dos op»

**Con la migración 525**, corrida solo en foreman-cde el 23/12/2026. **Para publicarlo, la 525 tiene que correr antes en producción,** desde ADMIN y con el pedido de Hernán allá: sin ella, el botón avisa «Falta la migración 525 del CDE en esta base».

### Qué hace

- **«Duplicar», en el panel de cada lista,** para quien edita el proyecto. Pide dos nombres —«Esta se llama» y «La copia se llama»— y propone «Opción A» y «Opción B».
- **La copia es otra lista de verdad, del mismo día.** Lleva los mismos puntos, en el mismo orden y con el mismo número, cada uno como está: el estado, las fechas y las horas, los vistos buenos, lo que dijo el cliente, el comentario, la categoría, las fotos, los responsables y las notas.
- **Desde ahí cada una se cambia por su lado.** Lo que se toca en una no pasa a la otra.
- **Las dos las ven el equipo, el cliente y los Externos.** El cliente, en su enlace, una debajo de la otra; el Externo, en el suyo.
- **Cada lista dice su nombre en todos los lugares donde se la nombra:** su botón («Lista del 21 dic · Opción A»), arriba del panel, el PDF (el encabezado, el nombre del archivo y el mensaje que lo acompaña), el enlace del cliente, el del Externo, el correo a los responsables, «De qué recorrida» al anotar desde un plano y el aviso de «se borró la lista».
- **«Opción A» va antes que «Opción B»,** aunque la copia sea la más nueva.
- **El nombre se puede cambiar o sacar** («cambiar el nombre», al lado de la fecha). Y a cualquier lista se le puede poner uno cuando el proyecto tiene más de una.
- **Elegir una es borrar la otra,** con «Borrar la lista», que ya estaba.
- **Una lista cerrada también se duplica:** la copia nace abierta.
- **Una copia se puede volver a duplicar:** la siguiente se propone como «Opción C».

### Decidido por Claude, sin confirmar

- **El nombre va en la nota del recorrido** (`obra_recorridas.nota`). Un punch list nunca la usó, así que no hizo falta una columna nueva, y el enlace del cliente ya la recibía.
- **Los dos nombres hacen falta,** distintos entre sí y de los de las otras listas del proyecto, de 40 letras como mucho. La pantalla lo avisa antes de pedirlo y la base lo vuelve a mirar.
- **Al duplicar, la pantalla pasa a la copia** y dice cuál es.
- **Las fotos no se copian en el depósito:** las dos listas apuntan al mismo archivo. Por eso «quitar una foto» ahora saca el archivo solo si ningún otro punto lo usa (`observaciones.js` → `borrarFotoObs`). «Borrar la lista» ya lo cuidaba desde la 524.
- **La copia NO lleva:** los documentos que leyó NOVA ni su borrador (un archivo del proyecto es de una sola lista), los pines sobre los planos (el PDF de la copia sale sin las hojas de plano), a quién se le mandó la lista, ni lo que anota el permiso de subir de un Externo. La foto que subió el Externo sí va: ya es una foto del punto.
- **La copia nace abierta y la firma quien duplica.** Cada punto conserva quién lo anotó y cuándo.

### Lo que NO hace

- **No hay un botón «usar esta».** Se borra la que no va.
- **No compara las dos listas** ni dice en qué se diferencian.
- **No le avisa a nadie:** ni al cliente ni a los responsables. La copia no se le mandó a nadie.
- **Mientras estén las dos, todo se cuenta dos veces.** Cada responsable ve sus puntos en las dos —en FOREMAN y en su enlace—, y la lista de proyectos de «Punch list» suma las dos. El cliente puede dar su visto bueno en una y no en la otra: cada una lleva los suyos.
- **No se pudo ver en un iPad.** En el simulador, sí, también en el ancho de un teléfono.

### Dónde está

`supabase/migrations/525_punch_list_duplicar.sql` (la función `entrega_lista_duplicar`), `entrega/nombreDeLaLista.js` (las reglas de los nombres; no trae nada de otro archivo), `entrega/datosDeEntrega.js` (`duplicarLaLista`, `nombrarLaLista`), `entrega/PanelDeEntrega.jsx` (el botón, los dos nombres y cambiar el nombre), `ModuloObservaciones.jsx` (el nombre en los botones, el orden y pasar a la copia), `entrega/pdfDeEntrega.js` y `entrega/filasDeEntrega.js` (el PDF), `src/portal/PortalCliente.jsx` (el cliente), `api/_entregaDelExterno.js` y `entrega/ListaDelExterno.jsx` (el Externo), `api/_avisoDeEntrega.js` (el correo), `planos/ObservacionNueva.jsx` y `observaciones.js` (quitar una foto). `api/portal.js` no se tocó. Pruebas: `pruebas/punchListDuplicar.test.mjs`.

### Probado (23/12/2026)

- **La función de la base, contra foreman-cde, adentro de una transacción que se deshizo:** 27 comprobaciones bien. La copia queda igual punto por punto; no se copia nada de avisos, documentos, borrador ni subidas; saltan todos los avisos de los nombres; duplicar la copia arma la «Opción C»; al borrar la original y después la copia, los archivos de las fotos salen del depósito recién con la última; y quien no entró no la puede usar.
- **En el simulador, con datos inventados y los módulos de verdad:** «Duplicar» propone «Opción A» y «Opción B»; con los nombres iguales, o sin uno, avisa y no le pide nada a la base; duplicada, hay dos listas de 12 puntos con sus fotos, la pantalla pasa a la copia y lo dice; cambiar el nombre a uno repetido avisa, y a uno nuevo lo guarda; quitar una foto en la copia no saca el archivo, y quitarla después en la original, sí; una lista cerrada se duplica y la copia nace abierta; sin la 525, el botón dice cuál falta; el cliente ve las dos, «Opción A» primero; el PDF dice «Nombre: Opción B» y su archivo se llama «Lista de entrega - Casa Los Arrayanes - Opcion B - …pdf»; y en el ancho de un teléfono nada se sale.
- **No se probó** con una lista de verdad de Hernán, ni el correo, ni el enlace de un Externo con dos listas en la pantalla (sí sus reglas, en las pruebas).

## 34. El buscador de actividades del punch list, por nombre (23/12/2026)

**Publicado el 23/12/2026** con el «Publicá» de Hernán, junto con los §32 y §33. `main` quedó en 949b012. Cómo se hizo, al final de esta sección. Donde más abajo dice «en PRUEBAS CDE», «sin publicar» o «no publicado», así estaba al escribirlo.

Hernán, 23/12/2026, mientras se terminaba la sección 33:

> «ponme un buscador de las actividades del punch list... por nombre»

**Sin migración.**

### Qué hace

- **Un casillero «Buscar una actividad por su nombre»,** en el punch list, al lado de «Matriz · Tarjetas». En el teléfono ocupa su propio renglón.
- **Se escribe una parte del nombre** —lo solicitado— **y la lista queda con las actividades que lo tienen,** en la matriz y en las tarjetas.
- **No hace falta escribirlo igual:** no mira las mayúsculas ni las tildes («griferia» encuentra «grifería», «bano» encuentra «baño»). Con varias palabras tienen que estar todas, en cualquier orden.
- **Busca en la lista entera.** La lista abre mirando «Lo que falta», y lo que se busca puede estar cerrado o cancelado: al empezar a escribir pasa sola a «Todos», y al borrar lo escrito vuelve a lo que se estaba mirando.
- **Dice cuántas encontró:** «3 actividades con «cocina» en el nombre». Si se ven menos —porque se eligió un estado, un responsable o una categoría—, lo dice: no deja creer que no existen.
- **«Limpiar»,** al lado, saca lo escrito. No dice «Borrar» porque justo arriba está «Borrar la lista», que sí borra.
- **Un punto nuevo no queda escondido por lo buscado:** si se anota un punto mientras se busca y su nombre no tiene lo escrito, el buscador se limpia solo. Lo mismo al llegar a un punto desde otra pantalla.

### Decidido por Claude, sin confirmar

- **«Por nombre» es lo solicitado** (el título de la actividad). No mira el lugar, el comentario, el responsable ni la categoría.
- **Al buscar se pasa a «Todos»** y al borrar se vuelve. Si mientras se busca se elige otro estado, ese se respeta.
- **Lo escrito se conserva al cambiar de lista** del mismo proyecto (sirve para buscar lo mismo en «Opción A» y en «Opción B»), y se borra al entrar a otro proyecto.
- **«Ver lo suyo» y la categoría elegida siguen valiendo** mientras se busca.

### Lo que NO hace

- **No busca en todos los proyectos ni en todas las listas a la vez:** es de la lista que se mira.
- **No está en «Observaciones»** ni en los enlaces del cliente y del Externo.
- **No resalta** la palabra encontrada.
- **No cambia las cuentas** de arriba («Lo que falta 9», «Faltan 9 de 11»): siguen siendo las de la lista entera.
- **El PDF no mira lo buscado:** sale con la lista entera, o con «Solo lo que falta».
- **No se pudo ver en un iPad.** En el simulador, sí, también en el ancho de un teléfono.

### Dónde está

`entrega/buscarActividades.js` (las reglas; no trae nada de otro archivo) y `ModuloObservaciones.jsx` (el casillero y el filtro). Pruebas: `pruebas/punchListBuscador.test.mjs`.

### Probado (23/12/2026)

- **En el simulador, con datos inventados y los módulos de verdad:** «llave» deja 1 actividad y la pantalla pasa a «Todos»; «COCINA griferia», en mayúsculas y sin tilde, encuentra la cancelada; «xyzw» dice que ninguna la tiene; «cocina» encuentra 3 y, eligiendo «Abierta», se ve 1 y dice que hay otras dos; al limpiar vuelve «Lo que falta» con sus 10 filas, y si se había elegido un estado, queda ese; «fisura», que está cerrada, aparece buscando desde «Lo que falta»; en tarjetas se ven las mismas; y en el ancho de un teléfono nada se sale.
- **Un punto nuevo mientras se busca «cocina»:** «Zócalo suelto en el pasillo» limpia el buscador, vuelve «Lo que falta» y el punto está en la lista; «Falta el zócalo de la COCINA» deja el buscador como estaba, y ahora dice 4.

### Publicado el 23/12/2026 (Hernán: «Publicá»)

**Lo que dijo Hernán.** A la pregunta «¿Publico en el FOREMAN de verdad las canceladas en el listado, «duplicar» y el buscador, o primero los mirás en PRUEBAS CDE?» contestó «Publicá». Antes, el empuje de las canceladas a `main` se había frenado: su «no pases or pruebas solo sube al main» nombraba solo pegar y arrastrar (§31).

**La 525 en producción.** La corrió y la comprobó ADMIN, con el pedido de Hernán en ese chat («corre lo del cde»), tomándola de `origin/cde` 1eaffe3 sin cambios. Avisó: era la única del CDE pendiente; existían las columnas y las funciones que usa; quedó anotada; `entrega_lista_duplicar` existe con security definer, y la ejecutan `authenticated` y `service_role`, y `anon` no. Desde esta carpeta no se entra a producción: eso es lo que informó ADMIN, no algo que se haya mirado desde acá.

**Qué se publicó.** Los §32, §33 y §34. `main` quedó en **949b012**, un commit nuevo con el mismo contenido que `cde` 1eaffe3, que ya tenía adentro lo último de ADMIN (`main` f8e9382: la caja chica y las órdenes de compra contra órdenes de cambio por aprobar, con su 238). `main` no se había movido desde f8e9382 (se miró el remoto justo antes de subir) y el empuje fue sin `--force`.

**Cómo se comprobó.** `npm run revisar` había pasado sobre ese mismo contenido (1eaffe3): 3.400 pruebas, ninguna falla, y el armado con `CI=true` bien. Después: Vercel armó 949b012 como Production y, leyendo el programa público, la dirección real sirve 949b012 y los pedazos que carga aparte ya traen el casillero del buscador, el botón de duplicar con `entrega_lista_duplicar` y el bloque de las canceladas. `cde` avanzó a 949b012 con `npm run traer-admin`.

**Sin comprobar.** Nadie usó ninguna de las tres cosas antes de publicarlas, ni en PRUEBAS CDE ni en el FOREMAN de verdad: Claude no entra con el PIN, y Hernán eligió «Publicá» y no «Primero las miro». No se vieron en un iPad. «Duplicar» no se usó nunca contra la base de producción.

**La base foreman-cde y lo de ADMIN.** Al traer f8e9382 se miró (sin correr nada) qué le falta a foreman-cde: las migraciones de ADMIN de la 214 a la 238. Es así a propósito: `cde-en-pruebas` corre solo de la 500 en adelante y las de ADMIN llegan con el refresco. En PRUEBAS CDE, las pantallas de ADMIN cambiadas después del 9/12 (Compras y Caja chica leen `orden_cambio_linea_id`) pueden dar error; las del CDE no leen esas tablas.

## 35. El enlace del cliente en «Punch list», y sus fotos grandes (23/12/2026)

**Publicado el 23/12/2026** con el «Sí, publicá» de Hernán. `main` quedó en ebcb674. Cómo se hizo, al final de esta sección. Donde más abajo dice «sin probar», así estaba al escribirlo.

Hernán, 23/12/2026, al publicarse los §32 a §34:

> «cmo comparto el link de punch list al cliente, para que vean los avances y fotos grandes.. ahora solo puedo cpmpratir el pdf»

**Lo que había.** El cliente ya tenía su enlace: uno por proyecto (`/?cliente=<llave>`), que se copia en Observaciones → el proyecto → pestaña «Para aprobar» → cuadro «ENLACE DEL CLIENTE» (`EnlaceDelCliente.jsx`). Pero «Punch list» es otra entrada del menú y ahí no salen las pestañas: en esa pantalla solo estaba el PDF. Además, a quien abría el enlace le aparecían las fotos de avance —su punch list está en la pestaña «Recorridas»—, y las fotos de cada punto eran miniaturas de 72 puntos, las de antes y las de después juntas y sin decir cuál era cuál, que se abrían en otra pestaña.

Se le contestó eso y se le propuso: un botón «Enlace del cliente» en la pantalla de Punch list, al lado del PDF, y en lo que ve el cliente las fotos grandes, «cómo estaba» al lado de «cómo quedó». Contestó **«Sí, hacelo»**.

### Lo que hace

- **En «Punch list», al lado de «PDF de la lista», el botón «Enlace del cliente».** Abre ahí mismo el cuadro de siempre: el enlace, «Copiar», «Ver como el cliente», «Crear el enlace del cliente» si todavía no tiene, y cerrar o cambiar el acceso. Lo tiene quien edita el proyecto, igual que en Observaciones.
- **El enlace copiado desde ahí abre en el punch list.** Es la misma llave del proyecto, con una marca al final (`&ver=punchlist`): con ella la página del cliente arranca en «Recorridas» y, si arriba de la lista hay visitas, queda parada en la lista. Solo al llegar: después de contestar algo no se lo mueve.
- **Las fotos de cada punto, grandes y lado a lado:** a la izquierda CÓMO ESTABA y a la derecha CÓMO QUEDÓ, con las mismas palabras de la ficha del equipo. La primera foto de cada lado va al ancho de su columna; las demás, chicas debajo.
- **Tocar una foto la abre en grande en la misma página**, y se pasa de una a otra: primero cómo estaba, después cómo quedó, cada una con su nombre y el punto del que es.
- **El lado sin foto lo dice:** «Todavía sin foto» en «Cómo quedó» de un punto que no se terminó; «Sin foto» en los demás casos. Un punto sin ninguna foto no dibuja el cuadro.
- Debajo del cuadro, en «Punch list», se dice qué ve el cliente con ese enlace.

### Decisiones de Claude, dichas a Hernán y sin confirmar

- **Que el enlace abra en el punch list.** No estaba en lo que se le propuso con esas palabras: sin eso, el cliente llegaba a las fotos de avance y tenía que encontrar su lista en «Recorridas».
- **Lado a lado también en el teléfono.** En 375 puntos cada foto queda de unos 155 (antes, 72). Apilarlas las haría más grandes, pero ya no estarían una al lado de la otra.
- **La foto se recorta para llenar su cuadro (4 a 3).** Entera se ve al tocarla. Es como las recorta la ficha del equipo. *(Desde el 25/12/2026 ya no se recorta, ni acá ni en la ficha: entra entera en su cuadro. Ver el §37.)*
- **Solo en los puntos del punch list.** Las observaciones de una visita siguen con sus miniaturas.
- **El botón, solo para quien edita el proyecto.**

### Lo que no hace

- **No es un enlace solo del punch list.** Es el del proyecto: el cliente ve también lo demás que se le muestra, como las fotos de avance y lo que tiene para aprobar.
- **No manda nada.** El enlace se copia y se manda a mano, por correo o WhatsApp.
- **No cambia los nombres que ve el cliente:** la pestaña se sigue llamando «Recorridas» y la lista, «Lista de entrega».
- **El enlace que ya se mandó sigue abriendo donde abría:** en las fotos de avance.
- No cambia el enlace de los Externos, ni el PDF, ni las fotos de las visitas.
- Un punto con «La ve el cliente» apagado sigue sin aparecerle.

### Dónde

Sin migración y sin tocar `api/portal.js`: lo que le llega al cliente es lo mismo de antes.

- `entrega/punchListDelCliente.js`, nuevo: las reglas (el enlace con su marca, si se pidió el punch list, las dos mitades de las fotos, el orden para verlas en grande y qué dice el lado vacío). Solo trae `LADOS`, de `fotosPegadas.js`.
- `portal/FotosDelPunto.jsx`, nuevo: las fotos del punto, como las ve el cliente.
- `portal/PortalCliente.jsx`: usa ese cuadro en los puntos del punch list, abre en «Recorridas» cuando viene la marca y deja al cliente parado en su lista una sola vez.
- `observaciones/EnlaceDelCliente.jsx`: recibe `ver` y arma el enlace con la regla. Sin `ver`, el enlace es el de siempre, letra por letra.
- `entrega/PanelDeEntrega.jsx`: el botón y el cuadro.
- Pruebas: `pruebas/punchListEnlaceDelCliente.test.mjs` (21).

### Probado (23/12/2026)

- **En el simulador, con datos inventados y los módulos de verdad.** En «Punch list» el botón está entre «Solo lo que falta» y «Mandar a los responsables»; abre el cuadro con el enlace terminado en `&ver=punchlist`, y «Ver como el cliente» apunta al mismo. «Cerrar el acceso» y «Volver a abrirle el acceso» andan ahí, y la llave no cambia.
- **La página del cliente con la marca** abre en «Recorridas», con la lista primero; con una visita más nueva arriba, baja hasta la lista. **Sin la marca** abre en «Avance», como antes.
- **Las fotos:** dos columnas iguales, de 323 puntos cada una en pantalla ancha y 155 en un teléfono de 375, donde nada se sale de la pantalla. Tocar «Cómo estaba» abre «1 de 2»; la flecha pasa a «Cómo quedó · 2 de 2»; Esc cierra. Ninguna foto del punch list abre otra pestaña.
- **Dar el visto bueno** en el punto 11, bien abajo, no mueve la página.
- **Sin probar:** adentro de PRUEBAS CDE y del FOREMAN de verdad (Claude no entra con el PIN), en un iPad ni en un teléfono de verdad, y con fotos reales —las del simulador son dibujos—. En foreman-cde la lista de «Diners Aereo GYE» no tiene fotos: para verlas hay que subirle una a alguna actividad.

### Publicado el 23/12/2026 (Hernán: «Sí, publicá»)

**Lo que dijo Hernán.** Se le mandó a PRUEBAS CDE (`cde` 9c855af), con tres imágenes del simulador y la pregunta «¿Lo publico en el FOREMAN de verdad, o primero lo mirás en PRUEBAS CDE?». Contestó «Si», que servía para las dos opciones: no se publicó. Se le volvió a preguntar con el cuadro de opciones, «¿Publico ya en el FOREMAN de verdad el botón «Enlace del cliente» de Punch list y las fotos grandes para el cliente?», y eligió «Sí, publicá» (la otra era «Primero lo miro»).

**Qué se publicó.** Este §35, sin migración. `main` quedó en **ebcb674**, un commit nuevo con el mismo contenido que `cde` 9c855af. `main` no se había movido desde 949b012 (se miró el remoto justo antes de subir) y el empuje fue sin `--force`.

**Cómo se comprobó.** `npm run revisar` había pasado sobre ese mismo contenido (9c855af): 3.421 pruebas, ninguna falla, y el armado con `CI=true` bien. Después: Vercel armó ebcb674 como Production y, leyendo el programa público, la dirección real sirve ebcb674 y los pedazos que carga aparte ya traen el botón «Enlace del cliente» con su cuadro, la marca `punchlist` y el cuadro de las fotos del punto. `cde` quedó igual a `main` con `traer-admin`.

**Sin comprobar.** Nadie lo usó antes de publicarlo, ni en PRUEBAS CDE ni en el FOREMAN de verdad: Claude no entra con el PIN, y Hernán eligió «Sí, publicá» y no «Primero lo miro». No se vio en un iPad ni en un teléfono de verdad, ni con fotos reales.

**Las decisiones de Claude.** En el mensaje de la entrega se le dijeron el enlace que abre en el punch list, el lado a lado en el teléfono, que las visitas siguen con miniaturas y que el botón lo ve quien edita. El recorte de la foto (4 a 3) se le dijo recién al avisarle de la publicación. No comentó ninguna: siguen sin su confirmación expresa.

## 36. Cuánto falta en el punch list, y el número del menú (25/12/2026)

**Publicado el 25/12/2026**, junto con el §37 (cómo se publicó está al final del §37). Donde más abajo dice «en PRUEBAS CDE», «sin publicar» o «sin probar», así estaba al escribirlo.

Hernán, 25/12/2026, a la mañana:

> «Veo un (1) en el dashboard de punch list.
> En el punch list dice 40 de 40, eso quiere decir que no se ha resuelto nada lo que no es asi»

**Lo que había.** Eran dos cuentas, y cada una decía menos de lo que parecía:

- **«Faltan 40 de 40».** Contaba todo lo que no estaba **cerrado**. Una actividad se cierra con tres cosas: que esté terminada, nuestro visto bueno y el del cliente, que lo da solo él, por su enlace (§30). Una actividad ya terminada seguía «faltando» hasta que el cliente contestara.
- **El «(1)» del menú y del tablero** («1 punto de punch list para arreglar») eran solo las actividades que esa persona tenía **a su cargo** y sin terminar. No decía cuánto le faltaba al punch list.

Claude no puede leer sus filas reales: se le explicó con un ejemplo inventado, 40 actividades con 15 terminadas, y se le preguntó «¿Cambio la cuenta del punch list para que diga «Faltan 25 de 40 · 15 esperan visto bueno»?». Contestó esa noche:

> «Si..... y el (1 engaña) deberíamos saber cuantas están por resolver... todos, de ahi cada usuario puede saber cuantas le faltan.»

Son dos cosas: el sí a la cuenta, y un pedido nuevo, con sus palabras, para el número del menú.

### Lo que hace

**La cuenta de la lista.**

- **FALTA lo que nadie marcó terminado:** las abiertas y las que se están ejecutando.
- **Lo terminado no falta: ESPERA EL VISTO BUENO.** Es el estado «Terminada» de siempre: terminada, y todavía sin los dos vistos buenos (o sin el nuestro, si la actividad no se le muestra al cliente).
- Lo cancelado no cuenta, como antes.

| La lista | Antes decía | Ahora dice |
|---|---|---|
| 40 actividades, 15 terminadas | Faltan 40 de 40 | Faltan 25 de 40 · 15 esperan visto bueno |
| 40, todas terminadas | Faltan 40 de 40 | Todo terminado · 40 esperan visto bueno |
| 40, 37 cerradas y 3 abiertas | Faltan 3 de 40 | Faltan 3 de 40 |
| 40, todas cerradas | Las 40 observaciones están cerradas. | igual |

- **Se dice igual en todos lados:** arriba de la lista, en «Por responsable» («falta 1 de 3 · 2 esperan visto bueno»), en la lista de proyectos de «Punch list», en Observaciones, en «Mandar a los responsables», en el pie del correo, en la página del Externo, en el mensaje para copiar y en el PDF, que en la tabla «Por responsable» lleva una columna más: «Esperan visto bueno».
- **«Completo», en verde, recién con todo cerrado.** Con todo terminado y vistos buenos pendientes dice «Todo terminado · N esperan visto bueno», sin verde.
- **La barra de la página del Externo** ahora marca lo terminado, no lo cerrado.
- **El filtro «Lo que falta» se llama «Sin cerrar»**, y la casilla del PDF, «Solo sin cerrar». Muestran lo mismo que antes —lo que falta y lo terminado que espera el visto bueno, que es donde se lo da—; cambió el nombre, porque «lo que falta» ahora es otra cuenta.
- La explicación chiquita de abajo, en la lista y en la página del Externo, dice la regla nueva.

**El número de «Punch list» en el menú, y el aviso del tablero.**

- **El número del menú son todas las actividades que están por resolver**, las de todos, en los punch lists de los proyectos que esa persona ve en «Punch list». Es la suma de los «Faltan» de su lista de proyectos.
- **El aviso del tablero dice las dos cosas:** «**25** actividades de punch list por resolver» y, debajo, «2 a tu cargo, 1 urgente» o «Ninguna a tu cargo».
- En ámbar, o en rojo si hay una urgente, solo cuando alguna es suya. Si ninguna es suya, va sin color.
- **Se vuelve a contar** al entrar, al ir al tablero y cada vez que algo cambia adentro de «Punch list».
- Si no se pudo leer cuántas hay entre todos, dice las suyas, y dice que son las suyas: «1 actividad de punch list a tu cargo, por resolver».

### Decisiones de Claude, dichas a Hernán y sin confirmar

- **Qué proyectos cuenta el número:** los de su lista de proyectos de «Punch list» —con obra, no perdidos y a los que esa persona entra—. Quien entra a un solo proyecto ve las de ese.
- **Nunca menos que las suyas.** Si tiene una a su cargo en un proyecto que no ve, igual cuenta.
- **El aviso le sale a todo el que tiene «Punch list»**, tenga o no algo a su cargo, y suma su número a «AVISOS · N».
- **«Sin cerrar»** como nombre nuevo del filtro y de la casilla del PDF.
- **«Completo» solo con todo cerrado.**
- **Las palabras:** el aviso nuevo dice «actividades» y «por resolver», que son las suyas. Los textos que ya estaban siguen diciendo «puntos».

### Lo que no hace

- **No cambia ningún dato ni los cinco estados** (§30). Es otra manera de contar lo mismo: sin migración.
- **No se actualiza solo con lo que hacen otros.** Si otra persona termina una actividad, el número cambia al volver a entrar, al pasar por el tablero o al tocar algo en «Punch list».
- **No cambia quién da el visto bueno del cliente:** solo él, por su enlace. Si el equipo también lo puede anotar sigue sin decidirse.
- **No cambia lo que ve cada Externo**, ni lo que ve el cliente en su enlace.
- **A quien no tiene la entrada «Punch list» no le cambia nada.**
- **Una página de Externo que ya estaba abierta** sigue con el texto viejo hasta que la recargue.
- En `entrega_avisos`, lo anotado en `faltaban` al mandar la lista sigue siendo lo que estaba sin cerrar. Ninguna pantalla lo lee.

### Dónde

Sin migración, sin función nueva en el servidor y sin tocar `api/portal.js`.

- `entrega/estadosDelPunto.js`, y su copia idéntica `api/_estadosDelPunto.js`: `estaPorResolver`, `esperaElVistoBueno` y `faltanYEsperanDice`, que es quien escribe la cuenta en todos lados.
- `entrega/listaDeEntrega.js`: el avance lleva `faltan`, `esperan` y `sinCerrar`; `aCadaResponsableDice`; y para el menú, `porResolverEnTotal` y `numeroDelPunchList`.
- `entrega/responsablesDeEntrega.js`, `filasDeEntrega.js`, `pdfDeEntrega.js`, `PanelDeEntrega.jsx`, `MandarALosResponsables.jsx`, `ListaDelExterno.jsx`: los textos.
- `api/_entregaDelExterno.js` y `api/_avisoDeEntrega.js`: la página del Externo y el correo cuentan con la misma regla.
- `entrega/datosDelPunchList.js`: `punchListsDeTodos` avisa cuando no pudo leer (`sinLeer`), para no confundirlo con cero.
- `src/App.jsx`: cuenta para el menú y el tablero, solo a quien tiene «Punch list». `src/lib/avisos.js`: el aviso. `ModuloObservaciones.jsx`: avisa cuando algo cambió (`onCambio`), y el filtro «Sin cerrar».
- Pruebas: `pruebas/punchListCuantoFalta.test.mjs` (12), y las que decían la regla vieja, puestas al día.

### Probado (25/12/2026)

- **En el simulador, con datos inventados y los módulos de verdad:** la lista dice «Faltan 6 de 11 · 3 esperan visto bueno», y lo mismo en la lista de proyectos; el menú marca 6 y el aviso dice «6 actividades de punch list por resolver · 1 a tu cargo». Al marcar terminada esa actividad, sin recargar: la lista pasa a «Faltan 5 de 11 · 4 esperan visto bueno», el menú a 5 y el aviso a «Ninguna a tu cargo», sin color.
- **La página del Externo**, con el servidor de verdad sobre una base de mentira: «Faltan 7 de 12 · 3 esperan visto bueno».
- **El PDF:** «Lista de entrega: sin cerrar», el avance con las dos cuentas y la tabla «Por responsable» con sus cuatro columnas.
- **En 375 puntos de ancho** (un teléfono), la lista del equipo, la lista de proyectos y la página del Externo: el titular baja a dos renglones y nada se sale de la pantalla.
- **Sin probar:** adentro de PRUEBAS CDE y del FOREMAN de verdad (Claude no entra con el PIN), con sus datos reales —no se pueden leer desde acá—, en un iPad ni en un teléfono de verdad, y el correo, que no se mandó: su texto se comprobó con las pruebas.

## 37. Las fotos se ven enteras (25/12/2026)

**Publicado el 25/12/2026** con el «Pública» de Hernán, junto con el §36. `main` quedó en eeb4e85. Cómo se hizo, al final de esta sección. Donde más abajo dice «sin probar», así estaba al escribirlo.

Hernán, 25/12/2026, por la noche, después de recibir el §36 en PRUEBAS CDE (no contestó ahí la pregunta de publicar):

> «Las fotos que se ven en lo que se carga no se ven bien, por el tamaño se cortan, seria ideal que se vean competas, no tiene que ser grandes»

**Lo que había.** Cada foto llenaba su cuadro, y lo que sobraba se recortaba. Con una foto parada, sacada con el teléfono, en la ficha de la actividad se veía una franja del medio (un cuadro de 360 por 150 para una foto de 3 por 4), y en la matriz, un cuadradito del centro.

No dijo en qué pantalla. Se hizo en todas las del equipo donde se ve una foto de la obra, sin preguntarle: la regla es la misma en todas.

### Lo que hace

- **La foto entra entera en su cuadro**, más chica si hace falta. Lo que queda libre, a los costados o arriba y abajo, va en gris.
- **El cuadro no cambia de tamaño:** nada se corre de lugar.
- **Tocarla la sigue abriendo grande.**
- Dónde:
  - la ficha de cada actividad, en «Cómo estaba» y «Cómo quedó»;
  - las miniaturas de la matriz y de las tarjetas, en Punch list y en Observaciones;
  - la tarjeta abierta de una observación;
  - lo que se está por subir y lo que se trae de un documento;
  - las fotos de avance;
  - las de una observación vista desde su plano;
  - la página del Externo;
  - el punch list que ve el cliente por su enlace.
- **El PDF no cambió:** ya ponía cada foto entera en su celda.

### Decisiones de Claude, dichas a Hernán y sin confirmar

- **Dónde.** Él no dijo la pantalla. Se leyó «lo que se carga» como las actividades cargadas en el punch list, y se llevó la regla a todas las pantallas de Observaciones.
- **Mismo cuadro, foto más chica.** Dijo «no tiene que ser grandes». En la ficha, una foto parada pasa a verse de unos 112 por 150 puntos.
- **Gris a los costados**, en vez de agrandar la foto o de cambiar la forma del cuadro.
- **En el enlace del cliente** el cuadro sigue siendo de 4 a 3. Cambia lo que se anotó en el §35: ya no se recorta para llenarlo.

### Lo que no hace

- **No cambia el resto del enlace del cliente:** sus fotos de avance y las miniaturas de las visitas siguen recortadas. Lo ven todos los clientes y no se pidió.
- **No cambia la miniatura de un plano** en «Planos»: es la primera hoja de un documento, y se ve su parte de arriba.
- **No agranda ninguna foto ni cambia cómo se suben.**
- Las fotos ya cargadas no se tocan: es solo cómo se muestran.

### Dónde

Sin migración y sin nada del servidor.

- `entrega/fotoEntera.js`, nuevo: la regla (`FOTO_ENTERA`). No trae nada de otro archivo.
- La usan `entrega/FichaDelPunto.jsx`, `entrega/TablaParaCompletar.jsx`, `entrega/DesdeUnDocumento.jsx`, `entrega/ListaDelExterno.jsx`, `ModuloObservaciones.jsx`, `FotosAlVuelo.jsx`, `PanelAvance.jsx`, `planos/EnElPlano.jsx`, `planos/TarjetaDeObservacion.jsx` y `portal/FotosDelPunto.jsx`.
- Pruebas: `pruebas/punchListFotosEnteras.test.mjs` (15).

### Probado (25/12/2026)

- **En el simulador, con datos inventados y los módulos de verdad**, con fotos paradas (3 por 4) y acostadas (4 por 3): la ficha, en pantalla ancha y en 375 puntos; la matriz; las tarjetas; el punch list del cliente y la página del Externo, los dos en 375 puntos. En ninguna quedó una foto recortada, y nada se sale de la pantalla.
- **Sin abrir en el simulador:** las fotos de avance, lo que se trae de un documento, lo que se está por subir y la observación vista desde su plano. Es el mismo cambio de un renglón, y lo miran las pruebas.
- **Sin probar:** adentro de PRUEBAS CDE y del FOREMAN de verdad (Claude no entra con el PIN), en un iPad ni en un teléfono de verdad, y con fotos reales: las del simulador son dibujos.

### Publicado el 25/12/2026 (Hernán: «Pública»)

**Qué se le preguntó.** Al entregarle este §37 en PRUEBAS CDE: «¿Publico ya en el FOREMAN de verdad lo de PRUEBAS CDE: la cuenta nueva y las fotos enteras?». Contestó «Pública».

**Qué se publicó.** Los §36 y §37, sin migración. `main` quedó en **eeb4e85**, un commit nuevo con el mismo contenido que `cde` ac6b977. Al ir a publicar, `main` se había movido: ADMIN había publicado dos cambios de órdenes de compra y de cambio (67ff9e2 y e11a1c9), que no tocan ningún archivo de estos. Se trajeron a `cde` con `npm run traer-admin` (ac6b977), se corrió otra vez la revisión completa y recién entonces se subió: mirando el remoto justo antes, y sin `--force`.

**Cómo se comprobó.** `npm run revisar` sobre ac6b977: 3.472 pruebas, ninguna falla, y el armado con `CI=true` bien. Después: Vercel armó eeb4e85 como Production y, leyendo el programa público, la dirección real sirve eeb4e85 y ya trae las piezas de la cuenta («Todo terminado», «visto bueno», «Solo sin cerrar»), el aviso del tablero («de punch list por resolver», «a tu cargo») y la regla de las fotos (`objectFit:"contain"`, con su gris). `cde` trae ese mismo commit.

**Sin comprobar.** Nadie lo usó antes de publicarlo: Claude no entra con el PIN, ni a PRUEBAS CDE ni al FOREMAN de verdad, y Hernán no dijo si lo había mirado. No se vio en un iPad ni en un teléfono de verdad, ni con sus fotos ni con sus filas reales. El correo a los responsables no se mandó.

**Las decisiones de Claude.** Las del §36 y las de este §37 se le dijeron en el mensaje de cada entrega, y también que las fotos enteras las ve quien usa Observaciones sin el permiso del CDE. No comentó ninguna: siguen sin su confirmación expresa.

## 38. «En espera de confirmación», un estado que se pone a mano (26/12/2026)

**Publicado el 26/12/2026** (cómo se publicó está al final de esta sección). Donde más abajo dice «en PRUEBAS CDE», «sin publicar» o «no publicado», así estaba al escribirlo.

Hernán, 26/12/2026, al contestar que sí a programar el enlace del Externo en Liquidaciones (eso va después de esto):

> «Si.
> Antes en punch list ponme un botón de estado que sea en ESPERA DE OCNFIRMCION .»

**Lo que había.** Cinco estados (§27), y ninguno se elegía: cada uno se leía de lo que la actividad ya tenía (su fecha y su hora, si se marcó terminada, los vistos buenos, si se canceló).

No dijo qué se confirma ni quién lo confirma. El estado no lo supone: lleva el nombre que él le dio y nada más.

### Lo que hace

- **Un botón en la ficha de la actividad, en «Estado»:** «En espera de confirmación», entre «Terminada» y «No se hace: cancelarla». Lo ve quien edita el proyecto o tiene la actividad a su cargo, los mismos que ven «Terminada».
- **Es el sexto estado, y el único que se pone a mano.** Vale mientras la actividad no esté terminada ni cancelada, tenga o no su fecha y su hora.
- **Puesta en espera, el botón dice «Ya se confirmó».** Al tocarlo, la actividad vuelve al estado que le toca: «Abierta» o «Se está ejecutando».
- **Debajo del sello dice desde cuándo y quién la puso:** «En espera desde el 26/12/2026: la puso Ana.»
- **Lo que le falta para pasar al estado que sigue** es «Falta la confirmación».
- **Sale sola de la espera** cuando la actividad se marca terminada o se cancela, la marque quien la marque (el equipo, o el Externo desde su enlace). Si después se dice «No quedó bien» o se vuelve a abrir, no reaparece en espera.
- **Color morado**, y va segunda, entre «Abierta» y «Se está ejecutando»: en los filtros de arriba de la lista, en la barra del panel y en su cuenta («1 en espera de confirmación»).
- **Cuenta como lo que falta:** entra en «Faltan N de M» (§36), no en lo que espera el visto bueno.
- **Se ve en todos lados con el mismo nombre:** la ficha, la matriz, las tarjetas, el PDF (el número y el pin de las hojas de plano en morado, y la leyenda de colores), el enlace del cliente, el enlace del Externo y el correo a los responsables.
- **En el sello va en dos renglones**, «EN ESPERA DE» y «CONFIRMACIÓN»: entero en uno se salía de la columna de la matriz. Los otros cinco sellos quedan como estaban.
- **Duplicar la lista lleva la espera**, y lo que se anota de una lista borrada dice cuáles esperaban.

### Decisiones de Claude, dichas a Hernán y sin confirmar

- **Qué se confirma y quién, sin suponer.** Si hace falta decirlo, se escribe en los comentarios de la actividad.
- **Se pone a mano y se guarda.** Los otros cinco se siguen leyendo de lo que la actividad tiene.
- **Segunda en el orden y morada.**
- **Cuenta como falta.**
- **La ven el cliente y el Externo**, como los otros cinco estados. Lo que ellos ven es el nombre, no quién la puso.
- **Solo el equipo la pone y la saca.** Ni el cliente ni el Externo confirman desde su enlace.
- **Terminarla o cancelarla la saca de la espera**, sin preguntar.
- **La clave en el programa es `confirmar`**, no «espera», para no confundirla con lo terminado que espera el visto bueno.

### Lo que no hace

- **No pide un motivo** ni tiene un casillero para escribir qué se espera.
- **No avisa a nadie** cuando se pone o se saca: no manda correo ni WhatsApp.
- **No cambia el estado de la observación** por dentro (abierta, en proceso…): es un dato aparte, de la actividad del punch list. En Observaciones no existe.
- **En «Planos», en pantalla, el pin sigue con el color de la observación**, como hasta hoy. Morado va en el PDF de la lista.
- **No toca las actividades ya cargadas:** ninguna queda en espera por correr la migración.

### Dónde

- **Migración 526** (`supabase/migrations/526_punch_list_espera_de_confirmacion.sql`):
  - en `entrega_puntos`, `espera_confirmacion` (sí o no), con quién la puso y cuándo;
  - la función `entrega_espera_confirmacion`, que la pone o la saca solo en una actividad sin terminar de un punch list, y firma con la persona de la sesión;
  - un disparador en `obra_observaciones`, **la tabla de ADMIN** (`observacion_deja_de_esperar`): cuando el estado pasa a resuelta, verificada o anulada, saca la espera. Nunca frena ese cambio: si algo le falla, lo deja pasar;
  - `entrega_lista_duplicar` y `entrega_lista_borrar`, las mismas de la 525 y la 524 con ese solo agregado.
- `entrega/estadosDelPunto.js`, copiado igual en `api/_estadosDelPunto.js`: el estado, su orden, su color, `estaEnEspera` y `enElSello`.
- `entrega/datosDeEstados.js` (`ponerEnEspera`), `entrega/Casilleros.jsx` y `entrega/FichaDelPunto.jsx`: el botón y cómo se guarda.
- `entrega/datosDePuntos.js` y `ModuloObservaciones.jsx`: lo de cada actividad se vuelve a leer cuando cambia el estado de alguna, para que la pantalla no siga diciendo que espera.
- `entrega/listaDeEntrega.js`, `entrega/PanelDeEntrega.jsx`, `entrega/filasDeEntrega.js`, `entrega/punchListDelCliente.js`, `entrega/TablaParaCompletar.jsx`, `entrega/ListaDelExterno.jsx`, `planos/marcas.js` y `portal/PortalCliente.jsx`: la cuenta, la barra, el PDF y los sellos.
- Servidor: `api/_acuerdosDeEntrega.js` (`enEsperaDe`, pedido aparte: sin la 526 en esa base la página sale igual, con nadie en espera), `api/_entregaDelExterno.js` y `api/_avisoDeEntrega.js`. No se agregó ninguna función al servidor ni código a `api/portal.js`.
- Pruebas: `pruebas/punchListEsperaDeConfirmacion.test.mjs` (14), y siete archivos de pruebas viejas puestos al día sin cambiarles la regla.

### Probado (26/12/2026)

- **Las pruebas de lo tocado:** 723, ninguna falla.
- **La migración, en la base de pruebas del CDE (foreman-cde):**
  - primero un ensayo dentro de una transacción que se deshizo entera: 32 comprobaciones bien. Entre ellas: se pone y se saca; no se pone en una terminada, en una cancelada ni fuera de un punch list; el disparador la saca al terminar y al cancelar, también cuando lo hace alguien del equipo desde la app, y no la saca por otros cambios; terminar una observación que no es de un punch list sigue andando; duplicar la lleva; ninguna actividad que ya existía queda en espera;
  - después se corrió de verdad con `npm run cde-en-pruebas`, y las mismas comprobaciones dieron bien otra vez (29, sin las dos de «corre entera»), con datos inventados que se deshicieron.
- **En el simulador, con datos inventados y los módulos de verdad:**
  - la ficha: se pone, «Ya se confirmó» la saca, marcarla terminada la saca y «No quedó bien» no la devuelve, cancelarla y volver a abrirla tampoco;
  - la cuenta del panel, la barra, los filtros, la matriz y las tarjetas, en pantalla ancha y en 375 puntos: el sello entra en su columna y nada se sale de la pantalla;
  - el PDF de la lista: el número en morado, «En espera de confirmación» y «Falta la confirmación» en su celda, y la leyenda;
  - el enlace del cliente, en 375 puntos;
  - el enlace del Externo, en 375 puntos, con el servidor de verdad contra una base de mentira;
  - con la base sin la 526, el botón avisa «Falta la migración 526 del CDE en esta base» y no cambia nada.
- **Sin probar:** adentro de PRUEBAS CDE y del FOREMAN de verdad (Claude no entra con el PIN), en un iPad ni en un teléfono de verdad, y con sus filas reales. El correo a los responsables no se mandó: lo miran las pruebas.

### Para publicarlo

La 526 se corre **primero** en producción, desde ADMIN y cuando Hernán lo pida ahí; recién después el código pasa a `main`. Como pone un disparador en una tabla de ADMIN, se le avisa a ese chat.

### Publicado el 26/12/2026 (Hernán: «Pública lo de pruebas» y «Pública a Main»)

**Qué dijo.** Mientras Claude terminaba este §38, con esto como lo único que había en PRUEBAS CDE: «Pública lo de pruebas». Más tarde, cuando Claude ya estaba con el §39 y esto seguía esperando la 526: «Vas una hora en agregar un botón????» y «Pública a Main...... una hora en un boto....». Las dos veces se entendió lo mismo: publicar el botón, que era lo que había en PRUEBAS CDE. El §39 todavía no estaba ahí y no entró.

**Qué se publicó.** Este §38, con la 526. `main` quedó en **7124c88**, un commit nuevo con el mismo contenido que `cde` 2f585e9: lo que estaba en PRUEBAS CDE (63cf9a1) con lo que ADMIN había publicado mientras tanto ya traído (19b565e, «Revisar la TR», que no toca ningún archivo de estos).

**La 526.** La corrió ADMIN en producción el 26/12/2026, cuando Hernán se lo pidió en ese chat («Corre la 526»), tomándola de `origin/cde` 2f585e9 y sola (`--desde 526 --hasta 526`). Antes comparó «duplicar» con la 525 y «borrar» con la 524: solo agregan la columna nueva. Avisó que quedaron las cuatro columnas, las cuatro funciones y el disparador activo, con 44 puntos y ninguno en espera. Recién después se subió el código.

**Cómo se comprobó.** `npm run revisar` sobre 2f585e9: 3.510 pruebas, ninguna falla. El armado con `CI=true` no se pudo hacer en esta Mac: falla por dos archivos de ADMIN que se llaman igual salvo por las mayúsculas (`RevisarTR.jsx` y `revisarTR.js`), y el disco de la Mac no las distingue; se le avisó a ese chat, que lo está arreglando. En Vercel, que sí las distingue, armó bien: 2f585e9 como Preview y 7124c88 como Production. Leyendo el programa público, la dirección real sirve 7124c88 y ya trae las piezas del botón («En espera de confirmación», «Ya se confirmó», la función `entrega_espera_confirmacion`).

**Sin comprobar.** Claude no entra con el PIN: no vio el botón adentro del FOREMAN de verdad ni guardó nada con él ahí. En la base de PRUEBAS CDE, una actividad de la lista de prueba quedó puesta en espera desde la aplicación, después de decirle a Hernán dónde estaba el botón. No se vio en un iPad ni en un teléfono de verdad.

**Las decisiones de Claude.** Las de este §38 se le dijeron al entregarlo. No comentó ninguna: siguen sin su confirmación expresa.

## 39. Terminada no es urgente ni está atrasada, y el listado va por número (26/12/2026)

**Publicado el 26/12/2026** (cómo se publicó está al final de esta sección). Sin migración. Donde más abajo dice «en PRUEBAS CDE», «sin publicar» o «no publicado», así estaba al escribirlo.

Hernán, 26/12/2026, mientras se terminaba el §38:

> «Una actividad si ya está terminada ya no es urgente. Así mismo si ya esta terminada ya no esta atrasada, solo esta atrasada si es que sigue en ejecutando o a la espera de confirmación.
>
> Poner el listado en el mismo orden siempre, debería ser en su orden numérico»

**Lo que había.**

- **«URGENTE» salía mirando solo la marca guardada.** Una actividad terminada, cerrada o cancelada la seguía mostrando en su tarjeta, y en la ficha el botón «Urgente» seguía encendido. Al Externo le salía «Urgente» en lo terminado que esperaba el visto bueno.
- **«VENCIÓ» (así se llamaba) salía también en una actividad terminada que esperaba el visto bueno,** y el aviso de arriba de la lista la contaba entre las que «pasaron la fecha». Miraba el estado de la observación por dentro, no el de la actividad: para Observaciones, lo terminado sin verificar todavía «pesa». Salía también en una «Abierta» sin hora, y miraba solo la fecha de ingreso.
- **Las tarjetas iban por apuro:** lo vencido y lo urgente primero, lo más viejo después, lo terminado al fondo. Al terminar una actividad o marcarla urgente, cambiaba de lugar. La matriz y el PDF ya iban por número. Al Externo, sus puntos le llegaban por estado: primero lo que tenía que hacer.
- **Las canceladas, mirando «Sin cerrar», iban al final y aparte** (§32).

### Lo que hace

- **Urgente, solo mientras está por resolver:** abierta, en espera de confirmación o ejecutándose. Terminada, cerrada o cancelada ya no lleva la etiqueta, y en la ficha el botón «Urgente» no se ve.
- **Atrasada, solo si se está ejecutando o está en espera de confirmación, y ya pasó su día.** Terminada, cerrada o cancelada, nunca.
- **Su día es la terminación que se le escribió; si no tiene, su ingreso.** Un trabajo que entra el 24 y termina el 27 no está atrasado el 26. Se atrasa al día siguiente, no el mismo día.
- **La etiqueta dice «ATRASADA · 24 dic»,** con su palabra; antes decía «VENCIÓ». El aviso de arriba de la lista dice «2 están atrasadas: ya pasó su fecha y siguen sin terminarse.» Al Externo le dice «Atrasado».
- **«para el 27 dic», en la tarjeta, es ese mismo día,** y se lee solo mientras la actividad está por resolver: una terminada ya no dice para cuándo era.
- **El listado va siempre por número:** las tarjetas, la matriz y, en el enlace del Externo, sus puntos y después los demás. Terminar una actividad, marcarla urgente o que se atrase no la mueve.
- **Las canceladas van en el lugar de su número,** tachadas, entre las demás. Ya no hay un renglón que las separe al final. Siguen sin contar entre lo que falta.
- **Las flechas de la ficha** (anterior y siguiente) pasan por todo lo que se ve, también por las canceladas.

### Decisiones de Claude, dichas a Hernán y sin confirmar

- **Una «Abierta» con fecha pasada y sin hora ya no sale atrasada.** Él dijo «solo» ejecutando o en espera de confirmación, y una «Abierta» todavía no está coordinada. Antes salía «VENCIÓ». Su fecha se sigue viendo en la tarjeta («para el 20 dic»).
- **El día que cuenta es la terminación escrita y, si no hay, el ingreso.** Con las dos, la que cae más tarde.
- **La marca de urgente no se borra al terminar.** Si la actividad vuelve a abrirse («No quedó bien»), vuelve a ser urgente.
- **Las canceladas, en el lugar de su número.** «El mismo orden siempre» no deja lugar para un grupo aparte al final.
- **Al Externo, lo suyo sigue arriba** (lo eligió el 16/12, la «A»); cada grupo, por número.
- **El día de hoy es el de Ecuador, también de noche.** Antes, pasadas las siete de la tarde, la pantalla ya contaba el día siguiente.
- **Observaciones, fuera del punch list, queda como estaba:** su orden por apuro, «VENCIÓ» y «URGENTE».

### Lo que no hace

- **No borra ni cambia ninguna marca guardada:** solo cambia lo que se muestra.
- **No agrega «atrasada» a la matriz, a la ficha, al PDF, al correo ni al enlace del cliente:** ahí no estaba, y no se pidió.
- **No avisa a nadie** cuando una actividad se atrasa.
- **No hay cómo ordenar el listado de otra manera.**

### Dónde

- `entrega/estadosDelPunto.js`, copiado igual en `api/_estadosDelPunto.js`: `esUrgente`, `estaAtrasada`, `hastaCuando`, `hoyEnEcuador` y `atrasadasDice`.
- `entrega/listaDeEntrega.js`: `enOrdenDeNumero`.
- `ModuloObservaciones.jsx`: el orden de las tarjetas, las etiquetas y el aviso de arriba.
- `entrega/TablaParaCompletar.jsx`: las canceladas en su lugar. `entrega/canceladas.js`: ya no existe el texto del renglón que las separaba.
- `entrega/FichaDelPunto.jsx`: el botón «Urgente».
- Servidor: `api/_entregaDelExterno.js` (urgente, atrasado y el orden), y la página `entrega/ListaDelExterno.jsx`. Sin migración y sin función nueva en el servidor.
- Pruebas: `pruebas/punchListUrgenteAtrasadaYOrden.test.mjs` (19), y cinco archivos de pruebas viejas puestos al día. Las de las canceladas pasaron de «al final y aparte» a «en el lugar de su número».

### Probado (26/12/2026)

- **Las pruebas de lo tocado:** 742, ninguna falla. **La revisión completa** (`npm run revisar`, sobre f1eba88): 3.529 pruebas, ninguna falla. El armado con `CI=true` no se puede hacer en esta Mac (ver el final del §38): lo arma Vercel.
- **En el simulador, con datos inventados y los módulos de verdad** (una actividad de cada caso):
  - las tarjetas van 3, 4, 5… 12, con la cancelada (la 10) en su lugar y tachada; la matriz, igual, con «Sin cerrar» y con «Todos»;
  - una terminada marcada urgente y con la fecha pasada no muestra «URGENTE» ni «ATRASADA»; una cancelada, tampoco;
  - «ATRASADA» sale en la que se está ejecutando desde ayer y en la que espera confirmación con la fecha pasada; no sale en la «Abierta» con fecha pasada y sin hora, ni en la que entró hace dos días y termina mañana;
  - al marcar terminada una urgente, pierde la etiqueta y no cambia de lugar; con «No quedó bien» vuelve a ser urgente;
  - al terminar las atrasadas, el aviso de arriba pasa de «2 están atrasadas» a «1 está atrasada» y después desaparece;
  - en la ficha, «Urgente» no se ve en una terminada ni en una cancelada, y las flechas pasan por la cancelada;
  - en 375 puntos de ancho nada se sale de la pantalla;
  - el enlace del Externo, en 375 puntos y con el servidor de verdad contra una base de mentira: sus puntos van 3, 8, 13, 15 (antes 8, 13, 3, 15), lo terminado sin «Urgente» ni «Atrasado», y lo que espera confirmación con la fecha pasada con los dos.
- **Sin probar:** adentro de PRUEBAS CDE y del FOREMAN de verdad (Claude no entra con el PIN), en un iPad ni en un teléfono de verdad, y con sus filas reales.

### Publicado el 26/12/2026 (Hernán: «S»)

**Qué se le preguntó.** Al entregarle este §39 en PRUEBAS CDE (cde a1bf36c), con la tabla de antes y ahora, lo que había que tocar para verlo, las decisiones de Claude y lo que no hace: «¿Publico los tres arreglos del punch list en el FOREMAN de verdad?», con las opciones «Sí, publicá» y «Todavía no». Contestó «S». Claude lo tomó como «Sí» y se lo dijo antes de publicar.

**Qué se publicó.** Este §39, sin migración. `main` quedó en **3ff6a36**, un commit nuevo con el mismo contenido que `cde` 15af883. Al ir a publicar, `main` se había movido: ADMIN había publicado 0aa5315 (el archivo `revisarTR.js` pasó a llamarse `cuentaDeRevisarTR.js`, para que la aplicación se arme también en la Mac), que no toca ningún archivo de estos. Se trajo a `cde` (15af883) y sobre eso se corrió todo de nuevo.

**Cómo se comprobó.** `npm run revisar` sobre 15af883: 3.529 pruebas, ninguna falla, y el armado con `CI=true` bien. Después: Vercel armó 3ff6a36 como Production y, leyendo el programa público, la dirección real sirve 3ff6a36 y ya trae las piezas de los tres arreglos («ATRASADA», «sin terminarse», «Atrasado», «tachado y en el lugar de su número»).

**Sin comprobar.** Claude no entra con el PIN, ni a PRUEBAS CDE ni al FOREMAN de verdad, y Hernán no dijo si lo había mirado antes de contestar. En PRUEBAS CDE la lista de prueba no tenía ninguna actividad urgente ni atrasada: había que tocar algo para verlo. No se vio en un iPad ni en un teléfono de verdad, ni con sus filas reales.

**Las decisiones de Claude.** Se le dijeron en la entrega (la «Abierta» con fecha pasada y sin hora no sale atrasada; el día que cuenta; las canceladas en el lugar de su número; la marca de urgente no se borra; el Externo, lo suyo arriba y por número). No comentó ninguna: siguen sin su confirmación expresa.

## 40. El enlace del Externo en Liquidaciones: su contrato y sus planillas (26/12/2026)

**Publicado el 26/12/2026** (cómo se publicó está al final de esta sección). Con la migración **527**, corrida en producción por ADMIN ese mismo día. Donde más abajo dice «en PRUEBAS CDE», «sin publicar» o «no publicado», así estaba al escribirlo.

**Desde el §44 (31/12/2026, migración 531; publicado el 2/1/2027)** el enlace de este panel es aparte, solo de Liquidaciones: ya no es el mismo que abre documentos y el punch list.

Hernán, 26/12/2026:

> «En Dodne está el módulo de liquidaciones ? Está pueden verla residente y también exterinos si compartimos un link.»

Claude le contestó dónde está Liquidaciones y que el residente ya la ve, y le preguntó: «¿Querés que diseñe el enlace para que un Externo vea su planilla de liquidación?». Contestó «Si». Se le mostró el diseño, con tres dibujos, y la pregunta «¿Programo el enlace para que un Externo vea su contrato y sus planillas de liquidación?». Contestó «Si.», y pidió hacer antes el botón «En espera de confirmación» (§38).

**Lo que había.** Liquidaciones (de ADMIN, migración 237) la ve solo el equipo: el residente, la oficina, el Director. Al proveedor se le bajaba el PDF o el Excel de la planilla y se le mandaba a mano. Los Externos del CDE ya tenían su enlace (…/?docs=LLAVE), sin cuenta ni PIN, para ver los documentos que se les comparten (§11) y sus puntos del punch list (§18).

### Lo que hace

**En la planilla, un botón nuevo: «Enlace del Externo»,** al lado de «Bajar en PDF» y «Bajar en Excel». Lo ve quien tiene el CDE y da el visto de la oficina (el Director siempre).

- **El enlace es por contrato.** El panel dice «Contrato CT-01 · …» y lista a los Externos que ya tienen enlace en ese proyecto: de cada uno, hasta cuándo vale su enlace y un botón «Mostrarle este contrato».
- **Se usa el enlace que la persona ya tiene.** Si ya abre documentos o un punch list con su enlace, en esa misma página le aparecen las planillas. No se le manda otro.
- **«Otro Externo…»** crea un enlace nuevo ahí mismo: nombre, correo (opcional) y hasta cuándo vale. Nace con 30 días. Queda también en Documentos → Externos.
- **El que ya ve el contrato queda arriba y en verde,** con «Copiar el enlace», «Dejar de mostrarle este contrato» y cuándo abrió el enlace por última vez.

**El Externo, en su enlace:**

- **«Tu contrato»:** contratado, liquidado y aprobado, por liquidar, el anticipo recibido con lo amortizado y lo que falta amortizar, y el fondo de garantía retenido. Sin IVA.
- **«Planillas»,** la más nueva arriba: su número, su período, su estado con el mismo nombre que en FOREMAN («Enviada», «Aprobada por el residente», «Aprobada», «Lista para pago», «Pagada», «Pagada en parte»), cuánto es a pagar, qué visto falta y, si está pagada, cuándo y cuánto.
- **Una planilla se ve desde que se envía a revisión.** En borrador sale un solo renglón: «Planilla N° 4 · en preparación: se va a ver cuando se envíe a revisión.», sin ningún número. Una anulada no sale.
- **Al tocar una planilla se abre:** los rubros de esa planilla por capítulo (cantidad × precio = valor; contratado, acumulado y saldo), los trabajos adicionales con su IVA, los descuentos del período y «Lo que se paga», renglón por renglón, hasta el total a pagar. Abajo, quién aprobó y cuándo.
- **«Bajar en PDF»:** la misma hoja que baja el equipo, con todos los rubros del contrato y una columna por planilla.
- **Solo mira.** No carga cantidades, no aprueba y no comenta.

**Lo que el Externo no ve:** el presupuesto ni el precio al cliente, a qué rubro del presupuesto va cada renglón, la oferta, los respaldos y los anexos, el historial, con qué se observó una planilla, la referencia del pago, la factura y la TR del control, quién cargó cada cosa, ni ningún otro contrato o proveedor.

### Cómo se decide qué ve

- **Lo decide el servidor en cada pedido,** después de comprobar la llave del enlace. Entrega una lista de lo que SÍ sale: lo que no está nombrado en esa lista no viaja.
- **Qué enlace ve qué contrato se guarda en una tabla aparte** (`liq_contrato_accesos`, migración 527). Las tablas y las funciones de Liquidaciones no cambian.
- **La tabla no se escribe a mano.** La escribe una función de la base que comprueba tres cosas: que quien lo pide sea el Director o dé el visto de la oficina, que el enlace y el contrato sean del mismo proyecto, y que el contrato no esté anulado. Firma con la persona de la sesión.
- **Las cuentas las hace la base,** con las mismas funciones que usa el equipo (`liq_contrato` y `liq_planilla`). El servidor no suma nada, con una excepción, que sigue.
- **Un borrador no se cuela dentro de otra planilla.** Si una planilla anterior volvió a borrador (la observaron) y se abre una posterior ya enviada, sale sin la columna de la que está en borrador, y el acumulado de cada rubro se cuenta sin ella. Es el único caso en que el servidor suma: junta lo que la base ya calculó para cada planilla que sí se muestra.

### Decisiones de Claude

Las aprobó con el diseño, en un solo «Si.». Ninguna la pidió él con sus palabras:

- **El enlace es por contrato, y no por planilla:** el proveedor ve todas las planillas de su contrato.
- **Se usa el mismo enlace de Documentos,** con su vencimiento y su «desactivar». No hay una llave aparte para Liquidaciones.
- **Se ve desde «Enviada».** Un borrador se anuncia sin números. Una observada vuelve a ser borrador: deja de verse hasta que se envíe de nuevo.
- **Lo maneja solo el Director o quien da el visto de la oficina.** El residente no.
- **Un enlace nuevo nace con 30 días.**

Las de después del diseño, sin confirmar:

- **Si el Externo también tiene puntos en un punch list, la lista va primero** y las planillas después; al final, los documentos.
- **Con una planilla abierta, lo demás de la página se guarda** y vuelve como estaba con «Volver a las planillas».
- **El panel dice «No ve nada más de Liquidaciones»,** y no «del proyecto» como en el dibujo: quien ya tenía documentos o un punch list en su enlace los sigue viendo.
- **«Dejar de mostrarle este contrato» pide confirmación** y no toca su enlace: sigue abriendo lo demás.
- **Un contrato anulado no se muestra,** aunque haya quedado atado a un enlace.
- **El PDF lleva las firmas con nombre** del residente y de la oficina, como la hoja del equipo.
- **La pestaña dice «Planillas de liquidación · FOREMAN»** para quien entra solo por sus planillas; con más de una cosa en su enlace, «FOREMAN».

### Lo que no hace

- **El proveedor no carga cantidades ni sube su papel.** Solo mira y baja el PDF.
- **No hay visto del fiscalizador.**
- **No manda el enlace por correo ni por WhatsApp:** se copia y se pega.
- **No avisa al Externo** cuando una planilla se aprueba o se paga.
- **No baja el Excel.**
- **No muestra un contrato entero de una vez a todos:** se elige persona por persona.
- **En la página no hay un atajo a «Planillas»** cuando arriba hay un punch list largo.

### Dónde

- Migración `527_liquidaciones_enlace_del_externo.sql`: la tabla `liq_contrato_accesos` y la función `liq_enlace_del_externo`.
- Servidor: `api/_liquidacionDelExterno.js`, y tres renglones en `api/_externo.js` (el pedido «liq-planilla» y `liquidaciones` en lo que ve). Sin función nueva en `/api`.
- Pantallas, en `src/modules/documentos/liquidacion/`: `PlanillasDelExterno.jsx` (la del Externo), `EnlaceDelExterno.jsx` (el panel del equipo), `reglasDelEnlace.js` (cómo se dice cada cosa) y `datosDelEnlace.js` (lo que lee y guarda el panel).
- `src/modules/documentos/PortalExterno.jsx`: carga las planillas cuando hay alguna.
- **De ADMIN se toca un solo archivo:** `src/modules/liquidaciones/FichaPlanilla.jsx`, para el botón y el panel, que se cargan aparte. ADMIN lo sabía y no tenía nada abierto ahí. `pdf.js`, `hoja.js` y `reglas.js` se usan como están.
- Pruebas: `pruebas/liquidacionDelExterno.test.mjs` (51).
- De paso: `ModuloDocumentos.jsx` carga `./Envios.jsx` con su extensión. En la carpeta también está `envios.js`, y en una Mac «./Envios» a secas abre ese.

### Probado (26/12/2026)

- **La revisión completa** (`npm run revisar`, sobre 67466d4): 3.581 pruebas, ninguna falla. **El armado con `CI=true`,** bien.
- **Las pruebas del enlace:** 51, ninguna falla. Entre ellas: con lo que recibe el Externo, la hoja de liquidación sale igual que la del equipo; de un contrato o de una planilla no viaja ningún campo de la lista de los que no ve; no abre la planilla de otro contrato, ni una en borrador, ni una anulada; un contrato de otro proyecto o anulado no sale aunque haya quedado atado.
- **La migración 527, ensayada en la base de PRUEBAS CDE** dentro de una transacción que se deshace entera: 28 comprobaciones, todas bien. Corre dos veces; sin el permiso no se muestra ni se deja de mostrar; un enlace de otro proyecto no se ata; desde la app la tabla no se escribe a mano; sin sesión no se puede ni llamar a la función; al borrar el enlace o el contrato, la fila se va sola. Primero se ensayó con piezas de reemplazo, porque la base no tenía la 237; con la base refrescada se repitió con el permiso y la firma de verdad, y dio lo mismo. Después se corrió.
- **El servidor de verdad contra las funciones de verdad de la base,** con el rol del servidor y el contrato inventado (24 comprobaciones, todas bien, y deshecho al final): el Externo recibe su contrato con los totales de la base; las tres planillas enviadas y la cuarta solo como «en preparación»; cada planilla abierta da una hoja de liquidación igual a la del equipo; no viaja ningún campo de los que no ve; el borrador no se abre; quien no tiene el contrato no recibe nada.
- **En el simulador, con un contrato inventado, los módulos de verdad y el servidor de verdad contra una base de mentira:**
  - la página del Externo en 390 puntos de ancho: su contrato, tres planillas (enviada, aprobada, pagada en parte) y la cuarta «en preparación»;
  - la planilla abierta, con sus cuentas, que cierran con el total; el PDF se arma con lo que recibe (dos páginas) y no trae nada de lo que no ve;
  - quien también tiene un punch list ve la lista primero y su contrato después; quien no tiene contrato ve su página como antes; un enlace vencido no abre;
  - pidiendo a mano la planilla de otro contrato contesta «no está entre las tuyas», igual que si no existiera;
  - la planilla del equipo (la pantalla de ADMIN, de verdad) con el botón; el panel muestra, deja de mostrar y crea un enlace nuevo, y ese enlace abre la página del Externo con el contrato;
  - sin el CDE o sin el visto de la oficina, el botón no sale; si la base lo rechaza, el panel dice por qué.
- **Sin probar:** adentro de PRUEBAS CDE y del FOREMAN de verdad (Claude no entra con el PIN), en un iPad ni en un teléfono de verdad, con un contrato real, y el PDF mirado en papel.

### En PRUEBAS CDE (26/12/2026)

**Qué se le preguntó.** Con el enlace programado y tres imágenes del simulador: «¿Refresco la base de PRUEBAS CDE? Se pierde lo que cargaste ahí para probar.», con las opciones «Sí, refrescala» y «Todavía no». Contestó «Ok». Claude lo tomó como sí y se lo dijo antes de empezar.

**Qué se hizo.**

- **Se refrescó la base de PRUEBAS CDE** (`npm run refrescar-cde`): quedó con los datos del 26/12/2026 a las 11:51, 166 tablas y 22.714 filas, iguales a producción. Lo que había cargado ahí para probar se perdió, como se le avisó. En producción solo se leyó.
- **Se corrió la 527** en esa base, con `npm run cde-en-pruebas`.
- **Se cargó un contrato inventado,** porque en la copia no había ninguno: «PRUEBA · Paisajismo Paz», CT-01, «Jardines y riego (contrato inventado para probar)», en el proyecto de la copia que tiene el punch list. Tiene cuatro planillas: la N° 1 pagada en parte, la N° 2 lista para pago, la N° 3 enviada (con un trabajo adicional y un descuento) y la N° 4 en borrador. Las cuentas de la base dan lo mismo que las hechas a mano para el simulador.
- **Se cargó con los botones de la app** (las funciones de la 237), con la sesión del Director: las aprobaciones y el pago de esas planillas llevan su nombre. Los rubros del contrato quedaron atados a rubros cualesquiera del presupuesto de ese proyecto, porque la base lo pide para enviar una planilla. El respaldo del trabajo adicional no tiene archivo detrás: en la base de pruebas no hay archivos, y su nombre lo dice.
- **Quedaron seis tareas en la base de pruebas,** las que deja Liquidaciones al enviar y aprobar: cuatro cerradas y dos abiertas, para los residentes de ese proyecto. No salió ningún correo.

**Qué tiene que tocar para verlo.** Liquidaciones → la planilla N° 3 de «PRUEBA · Paisajismo Paz» → «Enlace del Externo» → «Otro Externo…» → «Crear el enlace y mostrarle el contrato» → «Copiar el enlace», y abrir ese enlace en Safari. En la copia no hay ningún Externo con enlace: por eso se crea uno ahí.

### Publicado el 26/12/2026 (Hernán: «Si»)

**Qué se le preguntó.** Al entregarle este §40 en PRUEBAS CDE (cde ce60f2e), con lo que había que tocar para verlo, las decisiones de Claude, lo que no hace y los dos pasos suyos para publicar: «¿Publico el enlace del Externo en el FOREMAN de verdad?», con las opciones «Sí, publicá» y «Todavía no». Contestó «Si». Claude lo tomó como sí y se lo dijo.

**El paso que faltaba.** La 527 tenía que estar antes en producción, y ADMIN la corre solo cuando Hernán se lo pide en su chat. Al recibir el «Si», ADMIN confirmó que todavía no se la había pedido: no se publicó nada, y a Hernán se le dijo ese paso, solo y primero. Mientras tanto pidió «Trae lo de admin»: se trajo `main` 3d12836 (Órdenes de compra, de ADMIN, con su migración 241) a `cde` (f8bc428), sin choques, con la revisión completa sobre la unión (3.599 pruebas, ninguna falla), el armado con `CI=true` bien y PRUEBAS CDE armada con ese commit. Después le escribió a ADMIN «TAMBIEN corre la 527»: ADMIN la corrió sola en producción y avisó que la tabla `liq_contrato_accesos` (con sus reglas y sin filas) y la función `liq_enlace_del_externo` ya estaban.

**Qué se publicó.** Este §40, con la migración 527. `main` quedó en **a355e15**, un commit nuevo con el mismo contenido que `cde` f8bc428. Al ir a publicar, `main` seguía en 3d12836, ya contenido en `cde`: recibió solo los 13 archivos de este cambio.

**Cómo se comprobó.** Vercel armó a355e15 como Production y, leyendo el programa público, la dirección real sirve a355e15 y ya trae las piezas del enlace («Enlace del Externo», «Mostrarle este contrato», «Dejar de mostrarle este contrato», «Volver a las planillas», el pedido «liq-planilla» y la llamada a `liq_enlace_del_externo`).

**Sin comprobar.** Claude no entra con el PIN, ni a PRUEBAS CDE ni al FOREMAN de verdad, y Hernán no dijo si lo había mirado antes de contestar. Que la 527 está en producción lo dijo ADMIN: Claude no lee esa base. En los datos reales no había, al 26/12, ningún contrato de Liquidaciones ni ningún Externo con enlace: el botón recién se va a ver con la primera planilla de un contrato de verdad. No se vio en un iPad ni en un teléfono de verdad, ni el PDF en papel.

**Las decisiones de Claude.** Se le dijeron en la entrega (la lista primero si el Externo también tiene punch list; una observada deja de verse hasta que se envíe de nuevo; el enlace nuevo nace con 30 días, sin documentos y sin poder subir; el PDF con los nombres de quien aprobó). No comentó ninguna: siguen sin su confirmación expresa.

**En PRUEBAS CDE** queda el contrato inventado «PRUEBA · Paisajismo Paz», hasta el próximo refresco. Esa base no tiene la 241 de ADMIN, que es posterior a su refresco del 26/12 a las 11:51.

### El anticipo se muestra por lo entregado, no por el % (28/12/2026; publicado el 30/12/2026, con el §43)

**Por qué.** El 28/12 ADMIN publicó los anticipos entregados de Liquidaciones (`main` b56bde1, con su migración 242 corrida en producción). Desde ahí el anticipo ya no es «un % del contrato»: es la lista de lo que de verdad se le entregó al contratista, y `anticipo_total` es esa suma. Cada contrato elige cómo lo descuenta: un % de cada planilla, o «todo en la planilla que sigue», que no tiene % (`anticipo_pct` vacío).

**Qué fallaba.** El enlace del Externo mostraba el anticipo solo si el contrato tenía un %. En un contrato de «todo en la planilla que sigue», la planilla restaba el anticipo y el renglón no salía: lo que el Externo leía no sumaba el total. Además, a un contrato con % y sin nada entregado le decía «Anticipo del contrato (30 %) · Todavía no figura como pagado», con un monto que ya no existe.

**Qué cambió,** con la misma regla que la hoja de liquidación del equipo (`liquidaciones/hoja.js`):

- **«Tu contrato»:** el renglón «Anticipo recibido», con lo amortizado y lo que falta amortizar, sale cuando hay algo entregado o algo amortizado. Sin nada entregado, no sale.
- **«Lo que se paga»** de cada planilla: el renglón «Amortización del anticipo» sale cuando hay algo entregado, o algo amortizado en esa planilla o en una anterior. Los renglones siguen sumando el total que calculó la base.

**Dónde.** `api/_liquidacionDelExterno.js` (`contratoQueVe`) y `src/modules/documentos/liquidacion/reglasDelEnlace.js` (`cifrasDelContrato`, `loQueSePaga`). Sin migración. Pruebas: `pruebas/liquidacionDelExterno.test.mjs` (55).

**Lo que no cambia.** Al Externo no se le muestra la lista de pagos del anticipo ni los anexos de la planilla: traen nombres de a quién se le pagó y papeles del control.

**Sin comprobar.** En la base de PRUEBAS CDE no se puede ver todavía: no tiene la 242, que es de ADMIN y le llega con el próximo refresco. Al 28/12 en producción no había ningún contrato ni ninguna planilla (lo dijo ADMIN).

## 41. Materiales, parte 2: dónde va cada material y cuánto, sobre el plano (28/12/2026)

**Sin publicar.** Programada el 28/12/2026 y mandada a PRUEBAS CDE (el detalle está al final de esta sección). Con la migración **528**, que todavía no se corrió en producción.

Hernán, 17/12/2026:

> «la aporbacion de materiales deberia tener un pdf plano dodne se pueda senalar en dodne va tal material? […] en esta seleccion de materiales se puede ver en planta y paredes? con metrajes?»

y, el mismo día: «la del presupuesto no es siempre la final, esta es la final y que se ejecuta, el presupuesto siempre es referencial». El diseño son los tres dibujos del 20/12 (§20, «La parte 2, dibujada»). El 28/12 Claude le preguntó: «¿Programo la parte 2 de Materiales como está en los tres dibujos?». Contestó: **«Sí, programala»**.

**Se hizo en dos entregas, y esta es la primera:** marcar y medir (los dibujos 5 y 6), y el aviso de que el plano tiene una versión nueva. La segunda —pasar lo marcado a la versión nueva, comparar y aplicar (el dibujo 7)— está en §42.

### Lo que hace

**En Materiales, dentro de un proyecto, un botón nuevo: «Dónde va».** Abre la lista de los planos de ese proyecto —los que están en Documentos y son un PDF o una imagen, y que el cargo de quien mira ve— y, al elegir uno, el plano con seis herramientas:

| Herramienta | Qué se hace | En qué sale |
|---|---|---|
| **Escala** | Una vez por hoja: se tocan las dos puntas de una cota y se escribe cuánto mide de verdad | — |
| **Zona** | Se tocan las esquinas (pisos, cielos rasos). Se cierra tocando de nuevo la primera, o con «Listo» | m² |
| **Pared** | Una línea sobre la pared, y se escribe el alto | m² |
| **Línea** | Barrederas, cornisas, mesones | m |
| **Punto** | Un toque por cada una: inodoros, luminarias | unidades |
| **Elegir** | Tocar una marca muestra su cuenta; arrastrando una de sus puntas se corrige; «Borrar» | — |

- **La escala.** Al guardarla dice a qué escala quedó la hoja —«Esta hoja quedó a escala 1:50. Comparala con la del rótulo del plano»— y deja probarla contra otra cota. Si quedó a un pelo de una escala común, lo dice («1:49,1. Está cerca de 1:50») y ofrece «Usar 1:50 exacto». De una imagen no se puede decir «1:50», porque no se sabe a qué tamaño se imprime: se mide igual. Si se cambia la escala, lo ya marcado en esa hoja se calcula de nuevo.
- **Sin escala se puede marcar, pero no mide:** la marca queda «sin medir: falta la escala de esta hoja». A una pared sin alto le «falta el alto». No se estima nada.
- **Puertas, ventanas y huecos no se descuentan solos: se marcan.** En la tarjeta de una pared, «Descontar una puerta o una ventana» (dos toques sobre la pared, su alto y su nombre); en la de una zona, «Descontar un hueco».
- **La cuenta se lee entera:** «6,40 m × 2,40 m de alto = 15,36 m²», «menos la puerta, 0,80 × 2,00 = 1,60 m²», 13,76 m². Cada largo se redondea al centímetro antes de multiplicarlo, para que lo que se lee dé lo que dice.
- **Se guarda solo.** Cada forma terminada y cada punto se guardan al instante. Cerrar, cambiar de herramienta, de hoja o de material guarda lo que se estaba dibujando, si ya es una forma. El único botón de guardar es «Guardar la escala».
- **Un toque marca y un arrastre mueve el plano,** con cualquier herramienta; con dos dedos se acerca. Las puntas se pegan a las que ya están y se alinean con la anterior.

**La cantidad, en la ficha del material.** «Medida en el plano» es la suma de todo lo marcado de ese material, en todas las hojas de todos los planos, con un renglón por hoja que abre el plano ahí. Si además hay una escrita a mano, quedan las dos a la vista y **vale la que una persona elija** («Que valga esta»); la primera vez que hay las dos sigue valiendo la que ya estaba. La elección queda en la historia. La lista de materiales y los dos PDF dicen la que vale.

**Una suma con marcas sin medir está a medias:** se muestra con «faltan medir N marcas» al lado y no se compara con el presupuesto.

**Nada cambia solo cuando el plano tiene una versión nueva.** Lo marcado sigue sobre la versión en la que se marcó, y la cantidad sigue saliendo de ahí. Se avisa —«marcado sobre la rev. 1; ya hay rev. 2»— en la lista de materiales, en la ficha, al elegir el plano y adentro del plano.

**El presupuesto no se toca:** sigue siendo la referencia, al lado.

### Decisiones de Claude

Los tres dibujos los aprobó con su «Sí, programala». Lo que sigue no estaba en ellos, o lo decidió Claude al programar, y se le dijo al entregarlo:

- **Dos entregas** (arriba), y el PDF del plano marcado, para más adelante.
- **La escrita a mano y la medida en el plano son dos cantidades aparte.** Ninguna pisa a la otra; se elige cuál vale.
- **Un material se mide en una sola unidad:** no se le suma una línea (m) a una zona (m²). La pantalla lo dice antes y la base lo rechaza.
- **Un plano se marca sobre una sola versión.**
- **Marca quien entra al proyecto,** igual que quien anota la cantidad a mano. Lo marcado lo ve quien ve ese plano por su cargo. Quien no ve las versiones anteriores no ve lo marcado sobre una.
- **Una punta se arrastra solo con «Elegir»:** como se guarda solo y no hay «deshacer», con otra herramienta puesta un arrastre siempre mueve el plano.
- **La tira que dice qué hacer tiene su lugar fijo,** y un aviso de error flota sobre el plano: el plano nunca se corre solo bajo el dedo.
- **Cuánto se le perdona al dedo** al tocar una punta o cerrar una forma, y más al dedo que al mouse.

### Lo que no hace

- **No pasa lo marcado a la versión nueva de un plano** ni compara una versión con otra: es la segunda entrega (§42).
- **No arma un PDF del plano marcado.**
- **No lo ven los Externos ni el cliente.**
- **No lee Revit** ni reconoce paredes o cuartos: se marca a mano.
- **No cambia el presupuesto** ni las órdenes de compra.
- **No hay «deshacer»** de algo ya guardado: se corrige con «Elegir» o se borra. Mientras se dibuja, «Deshacer» quita la última punta.
- **La precisión es la del toque:** con la hoja entera en pantalla, un píxel son unos centímetros. Para medir justo hay que acercar antes de tocar.

### Dónde

- Migración `528_materiales_donde_va.sql`: las tablas `material_escalas` y `material_marcas`, cinco columnas vacías en `materiales` (`medido`, `medido_unidad`, `medido_sin_medir`, `medido_at`, `cantidad_vale`) y las funciones que escriben. **La cuenta que vale es la de la base:** mide cada marca al guardarla y pone al día lo medido del material. Las dos tablas nacen con `organizacion_id` y protegidas: se leen si se ve el documento, y solo se escriben por sus funciones. `material_cantidad` (519) se vuelve a definir igual, con un paso más al final.
- Pantallas, en `src/modules/materiales/plano/` (se cargan recién al abrir «Dónde va»): `DondeVa.jsx` (elegir el plano), `PlanoDeMateriales.jsx` (el plano y las herramientas), `CapaDeMateriales.jsx` (lo dibujado), `TarjetaDeMarca.jsx`, `LoMarcado.jsx`, `ElegirMaterial.jsx`, `MedidoEnElPlano.jsx` (en la ficha), `useHoja.js` (zoom y gestos), `medicion.js` (las cuentas, sin pantalla ni base) y `datosDelPlano.js` (lo que se lee y se escribe).
- En lo que ya había de Materiales: `reglas.js` (cuál es la final y cómo se dice), `CantidadFinal.jsx`, `FichaDeMaterial.jsx` y `ModuloMateriales.jsx`. En `App.jsx`, un dato más que se le pasa al módulo.
- **De Observaciones se usa lo que ya estaba, sin copiarlo:** cómo se abre y se dibuja un plano, los gestos y cuánto se perdona al tocar. Lo único que se le agregó: `dibujoDePlano.js` ahora también devuelve el tamaño del papel, para poder decir «1:50». `VisorDePlano.jsx` no se tocó.
- Pruebas: `pruebas/materialesDondeVa.test.mjs` (47). En `pruebas/materiales.test.mjs`, el renglón de `App.jsx`. En `pruebas/punchListCuantoFalta.test.mjs`, la comprobación de que ninguna migración guarda la cuenta del punch list ahora mira lo que la migración hace y no sus mensajes (la 528 dice «Faltan esquinas…»).

### Probado (28/12/2026)

- **La migración, ensayada en la base de PRUEBAS CDE dentro de una transacción que se deshace:** 80 comprobaciones, todas bien (medidas, descuentos, cuál vale, permisos, un plano sobre una sola versión, la escala que recalcula).
- **Las pruebas de las cuentas:** 47, ninguna falla. Contra una casa de medidas conocidas dibujada a 1:50: largos, superficies, la pared con su alto, los descuentos, la escala, y que la pantalla le mande a cada función de la base los parámetros que la función tiene.
- **En el simulador, con un plano inventado dibujado de verdad a 1:50, los módulos de verdad y una base de mentira:** todo el recorrido con el mouse y con toques de dedo simulados, en tamaño de computadora y de teléfono; un plano de dos hojas; un plano que es una imagen; un cargo que no ve un plano; una base sin la 528.
- **Lo que las pruebas encontraron y se corrigió:** el plano se corría al aparecer la tira de instrucciones; escribir el alto y tocar «puerta» enseguida borraba el alto; el número de una marca quedaba tapado por sus manijas o por el borde de otra.
- **Sin probar:** en un iPad o un teléfono de verdad, con un PDF de Hernán, y adentro de PRUEBAS CDE o del FOREMAN de verdad (Claude no entra con el PIN).

### En PRUEBAS CDE (28/12/2026)

- **Lo que se mandó:** `cde` = aa5a3a6 (el commit 4adb4ce con lo último de ADMIN traído, `main` 568460b). Sobre ese commit, la revisión completa (`npm run revisar`): 3.652 pruebas, ninguna falla; y el armado con `CI=true`, bien. Vercel lo armó como vista previa.
- **La 528 se corrió en la base de PRUEBAS CDE** con `npm run cde-en-pruebas`, y solo ahí. Quedaron las dos tablas, las cinco columnas, las funciones y las dos reglas. **En producción no se corrió:** para publicar, primero la corre ADMIN, cuando Hernán se lo pida en ese chat.
- **Los datos de esa base son del 26/12/2026 a las 11:51.** No tiene ningún documento ni ningún material: son copias sin archivos, y en el FOREMAN de verdad todavía no se cargó ninguno. Claude no pudo cargarle un plano de ejemplo: subir un archivo pide entrar con el PIN.
- **Qué tiene que tocar para verlo:** en Documentos, subir un plano en PDF a un proyecto; en Materiales, en ese proyecto, anotar un material (alcanza con el nombre); y ahí, «Dónde va» → el plano → «Escala». Se le mandó un plano de ejemplo dibujado a 1:50, con sus cotas, por si no tiene uno a mano, y dos imágenes del simulador.
- **Sin probar:** en un iPad o un teléfono de verdad, con un PDF suyo, y adentro de PRUEBAS CDE.

## 42. Materiales, parte 2, segunda entrega: cuando llega una versión nueva del plano (28/12/2026)

**Sin publicar.** Programada el 28/12/2026 y mandada a PRUEBAS CDE el 29/12 (el detalle está al final de esta sección). Con la migración **529**, que todavía no se corrió en producción. Necesita antes la **528** (§41), que tampoco.

Es el dibujo 7 de los tres que Hernán aprobó el 28/12 con su «Sí, programala» (§41): «Cuando llega una revisión nueva del plano. Nada cambia solo: primero se ve cuánto cambia». Al entregarle la primera parte, Claude le preguntó: «¿Arranco ya a programar la segunda entrega de Materiales?». Contestó: **«Sí, arrancá»**.

### Lo que hace

Cuando en Documentos se sube una versión nueva de un plano que ya tiene materiales marcados, lo marcado sigue sobre la versión anterior y la cantidad sigue saliendo de ahí (§41). Lo nuevo es lo que se hace con eso, en tres pasos:

1. **Pasar.** Adentro del plano, el cartel naranja ahora trae un botón: **«Pasar lo marcado a la rev. 2»**. FOREMAN pone las mismas formas en el mismo lugar de la hoja nueva. **Pasar no cambia ninguna cantidad:** lo pasado todavía no cuenta.
2. **Ver cuánto cambia.** Se abren las dos versiones lado a lado —«REV. 1, donde está marcado hoy» y «REV. 2, la que llegó»— y debajo la tabla **«Antes de aplicar»**: de cada material, lo que mide con una versión, lo que mide con la otra y la diferencia («+1,96 m²», «−1,50 m», «igual»). Con **«Corregir en la rev. 2»** se abre el plano nuevo con las herramientas de siempre: se arrastran las puntas de las formas que se movieron, se borran las que ya no van y se marcan las que faltan. Al volver («Ver antes y después»), cada forma corregida lleva un recuadro y la palabra «cambió»; una marcada ahí, «nueva»; y una que se borró, «ya no está» del lado de la versión anterior. La tabla ya trae las cantidades nuevas.
3. **Aplicar, o no.** **«Aplicar la rev. 2»** pregunta antes, ahí mismo. Al aplicar, lo medido de cada material pasa a salir de la versión nueva; lo marcado sobre la anterior queda guardado, pero ya no cuenta ni se cambia. **«Seguir con la rev. 1»** cierra sin tocar nada: lo pasado queda guardado, y al volver a abrir el plano se cae otra vez en el antes y el después. **«Descartar lo pasado»** (también pregunta) borra lo que se pasó y lo que se corrigió, y deja todo como estaba.

Además:

- **La escala pasa sola solo si la hoja mide igual:** el mismo ancho de papel y la misma forma, con una milésima de diferencia como máximo. Si no —otro tamaño de hoja, o una imagen, que no dice cuánto mide—, las formas pasan «sin medir» y se avisa: «Las formas se pusieron en el mismo lugar de la hoja y pueden haber quedado corridas: miralas y corregilas antes de aplicar».
- **No se aplica con una escala faltante.** Si una hoja que tenía escala en la versión anterior no la tiene en la nueva, «Aplicar» queda apagado, dice cuál falta y ofrece «Dar la escala de la hoja N». Sin eso, un material se quedaría sin medida por un olvido.
- **Lo que no pasa, se dice.** Si la versión nueva tiene menos hojas, lo marcado en las que ya no están no se pone en otra: se avisa cuántas marcas son y de qué hoja.
- **Mientras hay algo pasado sin aplicar, la versión anterior no se toca:** se corrige en la nueva, o se descarta lo pasado. Así el «antes» no se mueve mientras se compara.
- **Queda en la historia del material,** una línea por cada material cuya medida cambió al aplicar: «aplicó la rev. 2 del plano RBG-ARQ-101 (estaba marcado sobre la rev. 1): lo medido pasó de 23,00 m² a 24,96 m²». Y en la base, quién pasó, quién aplicó o descartó, y cuándo.
- **Al elegir el plano** se ve cuál está a medio pasar: «pasándose a la rev. 2: falta aplicar».
- **Lo que cambia al aplicar es lo medido en el plano.** Si la cantidad final de un material es la escrita a mano, esa no cambia, y la tabla lo dice en su renglón. Si el material también está marcado en otros planos, la tabla muestra el total del material, y lo dice.
- **El presupuesto no se toca:** sigue de referencia.

### Decisiones de Claude

El dibujo lo aprobó. Lo que sigue no estaba en él, o lo decidió Claude al programar, y se le dijo al entregarlo:

- **Pasar y aplicar son dos pasos, y entre uno y otro puede pasar tiempo:** lo pasado queda guardado aunque se cierre el plano.
- **La versión anterior queda quieta mientras hay algo pasado** (arriba).
- **«Seguir con la rev. 1» no borra nada.** Para borrar lo pasado está «Descartar lo pasado», aparte.
- **«Aplicar» no tiene «deshacer»** en la pantalla. Lo de la versión anterior queda guardado en la base.
- **El antes y el después los calcula la base, con la misma cuenta que después aplica:** lo que se lee es lo que queda.
- **Un material con marcas sin medir no se compara:** dice «no se compara: hay marcas sin medir» y no entra en la cuenta de los que cambian.
- **Pasa, aplica y descarta quien puede marcar:** quien entra al proyecto y ve ese plano por su cargo. Quien no ve las versiones anteriores en Documentos también puede pasar, sin que se le muestre la anterior.
- **Si mientras tanto llegó otra versión más,** lo pasado se puede aplicar y después pasar de nuevo, o descartar y pasar directo. Si la versión a la que se pasó se anuló en Documentos, solo se puede descartar.
- **En el teléfono** las dos versiones van una debajo de la otra, y la tabla es una tarjeta por material.

### Lo que no hace

- **No adivina qué cambió en el dibujo.** Pone las formas donde estaban; las que se movieron las corrige una persona.
- **No compara los dos PDF** ni resalta las diferencias entre un dibujo y otro.
- **No hay «deshacer» de «Aplicar»,** ni una pantalla para ver lo que quedó marcado sobre una versión ya reemplazada.
- **No deja agrandar la versión anterior** mientras se compara: se ve la hoja entera, al lado.
- **La lista de materiales no dice «pasándose»:** sigue avisando «marcado sobre la rev. 1; ya hay rev. 2» hasta que se aplique. Lo dice la lista de planos.
- **No arma un PDF del plano marcado,** no lo ven los Externos ni el cliente, y no toca el presupuesto ni las órdenes de compra (igual que en §41).
- **En una base sin la 529,** «Dónde va» entero muestra solo «Falta la migración 529 del CDE en esta base». Por eso la 529 se corre antes de que llegue el código.

### Dónde

- Migración `529_materiales_version_nueva_del_plano.sql`. A `material_marcas` le agrega `estado` (`vale`, `pasada` o `anterior`; todo lo ya marcado queda en `vale`) y `copia_de`; a `material_escalas`, `copiada_de`. Crea la tabla `material_pasadas` (una abierta por plano, con quién pasó y quién la cerró), que nace con `organizacion_id` y protegida: se lee si se ve el documento, y solo se escribe por sus funciones. Funciones nuevas para la pantalla: `material_pasar`, `material_pasada_comparar`, `material_pasada_aplicar` y `material_pasada_descartar`. Vuelve a definir seis de la 528 con los mismos parámetros, para que cuenten solo lo que vale y respeten lo pasado. A la lista de lo que se anota en la historia (519) le suma `medido`. No borra ni cambia nada de lo que había.
- Pantallas, en `src/modules/materiales/plano/`: `VersionNueva.jsx` (las dos versiones y la tabla; se carga recién cuando hay algo pasado) y `versiones.js` (las reglas, sin pantalla ni base). Cambios en `PlanoDeMateriales.jsx`, `DondeVa.jsx`, `LoMarcado.jsx`, `CapaDeMateriales.jsx` y `datosDelPlano.js`. En `reglas.js`, la frase de la historia.
- **De Observaciones:** `dibujoDePlano.js` ahora también mide el papel de una hoja sin dibujarla, y puede dibujarla más chica. Si no se le pide, dibuja como siempre. `VisorDePlano.jsx` no se tocó.
- Pruebas: `pruebas/materialesVersiones.test.mjs` (23). En `pruebas/materialesDondeVa.test.mjs`, dos comprobaciones puestas al día.

### Probado (28 y 29/12/2026)

- **La migración, ensayada en la base de PRUEBAS CDE dentro de una transacción que se deshace:** 88 comprobaciones, todas bien. Entre ellas: pasar no cambia ninguna cantidad; lo pasado se corrige y sigue sin contar; el antes y el después dan lo que después queda; aplicar y descartar; la escala copiada y la que dio una persona; la hoja que ya no está; que la versión anterior no se mueve; y los permisos (sin sesión, un cargo que no ve el plano, la pantalla escribiendo a mano).
- **Las pruebas:** 23 nuevas, ninguna falla. Se comprobó que muerden: rompiendo a propósito 19 reglas, una por vez, las 19 roturas se detectaron.
- **En el simulador, con planos inventados, los módulos de verdad y una base de mentira:** el recorrido entero con el mouse (pasar, comparar, corregir arrastrando, marcar y borrar, «Seguir con la rev. 1», volver a abrir, aplicar y la línea en la historia; descartar; la escala faltante); con toques de dedo simulados en tamaño de tableta; en tamaño de teléfono; una versión nueva con menos hojas, con otro tamaño de hoja, y un plano que es una imagen; un cargo que no ve las versiones anteriores; la versión anulada; otra versión que llega mientras tanto; y una base sin la 529.
- **Lo que las pruebas encontraron y se corrigió:** en el teléfono la tabla se cortaba (ahora es una tarjeta por material) y la tira de «lo pasado» tapaba el plano; recién pasado decía «todas las formas están donde estaban» aunque en una hoja de otro tamaño se vieran corridas (ahora, «todavía no se corrigió ninguna forma»); y a un cargo que no ve las versiones anteriores se le habría mostrado la versión a la que se pasó cuando dejaba de ser la vigente.
- **Sin probar:** en un iPad o un teléfono de verdad, con un PDF de Hernán, y adentro de PRUEBAS CDE o del FOREMAN de verdad (Claude no entra con el PIN). La pantalla de quien no entra al proyecto no se pudo ver en el simulador: se comprobó leyendo el código.

### En PRUEBAS CDE (29/12/2026)

- **Lo que se mandó:** `cde` = 0c9717e, con lo último de ADMIN (`main` b56bde1). Sobre ese commit, la revisión completa (`npm run revisar`): 3.691 pruebas, ninguna falla; y el armado con `CI=true`, bien. Vercel lo armó como vista previa. En el mismo envío fue el arreglo del enlace del Externo en Liquidaciones (5cdefac, §40).
- **La 529 se corrió en la base de PRUEBAS CDE** con `npm run cde-en-pruebas`, antes de subir el código, y solo ahí. **En producción no se corrió, y la 528 tampoco:** para publicar, primero las corre ADMIN, cuando Hernán se lo pida en ese chat.
- **Los datos de esa base son del 26/12/2026 a las 11:51,** y no tiene ningún documento ni ningún material. Para verlo hay que cargar un plano, marcar algo y subirle una revisión nueva: se le mandaron dos planos de ejemplo a 1:50 —la versión 1 y la versión 2, con la sala medio metro más ancha— y una imagen del simulador.
- **Esa base no tiene la 242 de ADMIN** (sus datos son de antes): ahí las pantallas de Liquidaciones van a pedir lo que les falta hasta el próximo refresco.
- **Sin probar:** en un iPad o un teléfono de verdad, con un PDF suyo, y adentro de PRUEBAS CDE.

## 43. El proveedor llena su planilla de liquidación por su enlace (29/12/2026)

**Publicado el 30/12/2026** (cómo se publicó está al final de esta sección). Programado el 29/12/2026. Con la migración **530**, corrida en producción por ADMIN el 30/12. Donde más abajo dice «en PRUEBAS CDE», «sin publicar» o «solo en foreman-cde», así estaba al escribirlo.

Hernán, 29/12/2026:

> «Aceso de porveedores a la planilla para su llenado, no pueden topar botones unicamente los delllenado de planilla.»

Se le llevó dibujado, con la pregunta «¿Programo que el proveedor llene su planilla desde su enlace, como en el dibujo?». Contestó: **«Si programalo....»**. De «liquidación y planillas» el CDE toca solo esto, y solo por el enlace del Externo (§40): el módulo Liquidaciones sigue siendo de ADMIN.

### Lo que hace

**El equipo lo permite, contrato por contrato.** En Liquidaciones, adentro del contrato, el panel «Enlace del Externo» (§40) le suma un botón a cada Externo que ya ve ese contrato: **«Dejar que llene las planillas»**. Para sacárselo, «Que solo las vea». Queda con el sello «PUEDE LLENAR LAS PLANILLAS» y con quién se lo permitió. Nace apagado: los enlaces que ya había siguen solo para ver. Lo cambia el Director o quien da el visto de la oficina (`liquidaciones.aprobar`).

**El proveedor, en su enlace** (…/?docs=LLAVE, sin cuenta ni PIN), debajo de su contrato:

1. **Empieza o sigue.** «Llenar la planilla N° 2» empieza la que sigue. Si el equipo ya abrió una en borrador, llena esa: «Planilla N° 2 · Para llenar».
2. **Escribe solo lo suyo,** en las casillas naranjas: el período, la cantidad de este período de cada renglón del contrato, los trabajos adicionales (qué se hizo, unidad, cantidad y su precio, que queda «precio por aprobar»), el respaldo de cada renglón, los anexos de la planilla y las actividades ejecutadas. **Se guarda solo,** al dejar de escribir y al salir de la casilla: no hay botón «Guardar».
3. **Ve las cuentas, no las hace.** Lo de las planillas anteriores, el acumulado, el saldo, el valor de cada renglón y «Lo que se paga» —planilla sin IVA, IVA, fondo de garantía, amortización del anticipo, adicionales y el total «antes de la revisión»— los calcula la base, con las mismas cuentas de Liquidaciones. La hoja no suma ni multiplica.
4. **Lo que pasa lo contratado** queda en rojo, «pasa lo contratado: +0,50 ml · necesita respaldo», hasta que el renglón tenga un respaldo. Con él, en ámbar: «con respaldo».
5. **«Enviar a revisión».** Mientras falte algo, el botón está apagado y encima dice qué falta, con las palabras de la base: el período, alguna cantidad, el respaldo de lo que pasa lo contratado y, de cada adicional, su descripción, cantidad, precio y respaldo. Antes de enviar pregunta: «¿La enviás a revisión? Después ya no podés cambiarla.»
6. **Después de enviarla la ve y no la cambia.** Si se la devuelven, vuelve a quedar para corregir, con la nota de quién se la devolvió y qué le pide.

**El equipo, del otro lado:**

- Al enviarla, al residente del proyecto (si no hay ninguno, al Director) le queda una tarea, «Revisar la planilla de liquidación N° 2 que llenó …», y le llega un correo.
- **La planilla sigue en borrador,** en Liquidaciones, con una franja arriba: «… la llenó por su enlace y la envió a revisión el …». El equipo revisa las cantidades, completa lo que pone la obra (el rubro del presupuesto de cada adicional y los descuentos) y la envía a aprobación **con el botón de siempre**. O toca **«Devolver al proveedor…»**, escribe qué tiene que corregir (es obligatorio) y se la devuelve.
- Mientras el proveedor la está llenando, la franja lo dice. Lo que el equipo cambie ahí, él también lo ve.
- En el historial de la planilla, lo que hizo el proveedor queda firmado «Nombre · Empresa (por su enlace)».

### Decisiones de Claude

El dibujo lo aprobó. Lo que sigue lo decidió Claude al programar, y se le dijo al entregarlo:

- **«Enviar a revisión» no es «Enviar a aprobación».** El proveedor entrega; la planilla sigue en borrador hasta que el equipo la revisa y la envía. Así los descuentos y el rubro de cada adicional los sigue poniendo la obra, y el recorrido de aprobación de ADMIN no cambia.
- **El permiso es por contrato y por enlace,** y nace apagado.
- **El proveedor puede empezar él la planilla que sigue,** con un toque. Valen las reglas de «Nueva planilla de liquidación»: contrato vigente y con renglones, ninguna otra en borrador y ninguna final.
- **Sus archivos van a una carpeta propia de su enlace,** y son los únicos que ve y que puede quitar. De los que subió el equipo le llega solo un sí o un no: si el renglón ya tiene respaldo.
- **La franja de la planilla la ve quien ve la planilla, tenga o no `cde.ver`:** sale sola cuando un proveedor la tocó, porque quien revisa es el residente. Detrás de `cde.ver` queda la puerta: el panel «Enlace del Externo».
- **La tarea y el correo van al residente del proyecto;** si no hay, al Director.
- **Topes:** 40 trabajos adicionales y 40 archivos por planilla y por enlace; números hasta 9.999.999; cada archivo, hasta el tope de la organización. Las fotos se achican antes de subir.
- **«+ Trabajo adicional» crea el renglón vacío en el momento.** Uno vacío se quita sin preguntar; uno con algo escrito pregunta antes.
- **Lo de las planillas anteriores va en una sola columna:** «PLANILLA 1», «PLANILLAS 1 A 3».
- **En pantallas de menos de 1.000 puntos de ancho** (un teléfono, un iPad de pie) cada renglón es una tarjeta; en las más anchas, una tabla.
- **Lo que quedó sin guardar se guarda antes** de volver a la lista, de enviar y de subir un archivo, y cuando la página se esconde o se cierra.
- **Al proveedor se le habla de vos.**

### Lo que no hace

- **El proveedor no aprueba, no paga y no pone descuentos.** Tampoco elige el rubro del presupuesto de un adicional ni cambia el contrato.
- **No ve** la oferta, el historial, los archivos del equipo ni los papeles del control.
- **No se le avisa** cuando se la devuelven ni cuando se aprueba: lo ve al abrir su enlace.
- **Dos a la vez:** si el equipo y el proveedor cambian la misma casilla, queda lo último que se guardó. Si el equipo la envía a aprobación mientras él escribe, la hoja se le cierra con el aviso «Esa planilla ya pasó a aprobación».
- **No trabaja sin conexión.** Si se corta, avisa «No hay conexión» y lo escrito queda en su casilla, marcado «No se guardó», hasta que vuelva.
- **Una planilla que empezó el proveedor y después se observa en la aprobación** no le deja a nadie la tarea de corregirla: la regla de ADMIN se la deja a quien la creó, y a esa no la creó nadie del equipo. Se ve en Liquidaciones, en borrador. Se le avisó a ADMIN.
- **En una base sin la 530,** el panel sale como en §40, sin «Dejar que llene las planillas», y la franja no se dibuja. Por eso la 530 se corre antes de que llegue el código.

### Dónde

- Migración `530_liquidaciones_el_proveedor_llena.sql`. A `liq_contrato_accesos` (527) le agrega `llena`, `llena_nombre` y `llena_at`. Crea la tabla `liq_planilla_entregas` (una fila por planilla que tocó un proveedor: llenando, entregada o devuelta), que nace con `organizacion_id` y con sus reglas: la lee quien ve Liquidaciones y nadie la escribe a mano. Funciones: `liq_enlace_llena` y `liq_externo_devolver`, para el equipo; y las `liq_externo_*` que usa el servidor, que solo puede llamar la llave del servidor. **No redefine ninguna función de ADMIN.**
- Servidor: `api/_llenarLaPlanilla.js` (nuevo), llamado desde `api/_externo.js`. No se agregó ninguna función de Vercel. Cada pedido vuelve a comprobar la llave del enlace, y la base vuelve a comprobar que ese enlace pueda llenar ESA planilla. A la página le llega una lista corta de campos. `api/_liquidacionDelExterno.js` ahora dice también qué planillas tiene para llenar.
- Pantallas, en `src/modules/documentos/liquidacion/`: `LlenarLaPlanilla.jsx` (la hoja del proveedor; se carga recién cuando abre una), `reglasDeLlenar.js` (cómo se dice cada cosa, sin pantalla ni base), `EntregaDelProveedor.jsx` y `datosDeLaEntrega.js` (la franja del equipo). Cambios en `PlanillasDelExterno.jsx`, `EnlaceDelExterno.jsx` y `datosDelEnlace.js`.
- **De ADMIN se tocó un solo archivo,** `src/modules/liquidaciones/FichaPlanilla.jsx`, en dos lugares: una línea que carga la franja cuando hace falta y el bloque que la dibuja, solo en una planilla en borrador. Se le avisó a ADMIN antes y después.
- Pruebas: `pruebas/llenarLaPlanilla.test.mjs` (82).

### Probado (29/12/2026)

- **La migración, ensayada en la base de PRUEBAS CDE dentro de una transacción que se deshace:** 97 comprobaciones, todas bien, con las migraciones 241 a 243 de ADMIN puestas solo adentro del ensayo, que es como va a quedar esa base después del refresco. Antes, sobre la base como está hoy (hasta la 240): 96 de 96. Entre ellas: un enlace que ya veía no empieza a llenar solo; el que solo ve no escribe nada; uno no llena el contrato de otro; lo enviado no se cambia; la devolución pide su nota; la migración se puede correr dos veces.
- **Las pruebas:** 82, ninguna falla. Entre ellas, que la hoja no hace ninguna cuenta, que cada pedido de la página lo atiende el servidor y ninguno del servidor queda sin usar, y que las frases son las mismas en la página, el servidor y la base.
- **En el simulador:** la página de verdad del Externo y el código de verdad del servidor, contra la base de PRUEBAS CDE adentro de una sola transacción que siempre se deshace, con un contrato inventado, los archivos en la memoria y el correo solo anotado (no salió ninguno). Tres pasadas, en tamaño de computadora (tabla), de teléfono y de iPad de pie (tarjetas): empezar la planilla 2, cantidades, período, un adicional, subir y quitar respaldos y anexos, «Enviar a revisión», la franja del equipo, «Devolver al proveedor» con su nota, corregir y volver a enviar; el enlace que solo ve; el corte de conexión; el período al revés; y el equipo enviándola a aprobación mientras el proveedor escribía. La última pasada, con las 241 a 243 de ADMIN y un anticipo inventado: la amortización sale bien en «Lo que se paga». Después de cada pasada se comprobó que en la base no quedó nada.
- **Lo que el simulador encontró y se corrigió:** al bajar con «Enter» y escribir enseguida se perdía la primera tecla («4,5» quedaba «,5»); el renglón que pasa lo contratado seguía diciendo «necesita respaldo» después de subirlo; el nombre de un archivo se partía letra por letra en la tabla; al volver a la lista la pantalla quedaba a mitad de página.
- **Sin probar:** en un iPad o un teléfono de verdad; el depósito de verdad (el permiso de subida, el enlace para abrir un archivo y borrarlo) y el correo de verdad, que en el simulador son de mentira; y adentro de PRUEBAS CDE o del FOREMAN de verdad (Claude no entra con el PIN).

### En PRUEBAS CDE (29/12/2026)

- **Lo que se mandó:** `cde` con lo último de ADMIN (`main` a74ff9c), en el commit que lleva esta nota. Sobre ese commit, la revisión completa (`npm run revisar`) y el armado con `CI=true`. En el mismo envío fue todo lo que estaba guardado solo en la computadora desde el 29/12.
- **La base de PRUEBAS CDE se refrescó el 29/12/2026 a las 17:33,** con el «si» de Hernán a «¿Refresco la base de PRUEBAS CDE?». Al final, el refresco corrió la 528, la 529 y **la 530**, antes de subir el código y solo ahí. **En producción no se corrió ninguna de las tres:** para publicar, primero las corre ADMIN, cuando Hernán se lo pida en ese chat.
- **Esa base tiene ahora las migraciones de ADMIN hasta la 244:** las pantallas de Liquidaciones ya no piden lo que les faltaba, y el arreglo del anticipo en el enlace del Externo (§40) ya se puede ver. **No tiene la 245,** que ADMIN corrió en producción mientras se hacía la copia: en esa base el cuadro de las cotizaciones de las órdenes de compra no aparece en el contrato hasta el próximo refresco; lo demás anda igual.
- **Lo que se cargó para tener qué mirar,** inventado, con las funciones de Liquidaciones y la sesión del Director; queda hasta el próximo refresco: el contrato CT-04, «PRUEBA · Carpintería Inventada», con cuatro renglones bajo dos títulos, garantía del 5 %, anticipo del 20 % y $500 entregados; su planilla 1, aprobada, con $621,00 a pagar; y un Externo, «PRUEBA · Carla Proveedora», que ve ese contrato y puede llenar sus planillas. La planilla 2 no está empezada: la empieza el proveedor desde su enlace. Sobre esa base ya migrada se ensayó el camino del proveedor (empezar la planilla 2 y escribir una cantidad) y se deshizo.
- **Con el refresco se perdió** lo que hubiera cargado ahí para probar, también el contrato «PRUEBA · Paisajismo Paz» (§40). La base sigue sin ningún documento y sin ningún material: para probar Materiales (§41 y §42) hay que volver a subir un plano.
- **Sin probar:** lo mismo que dice «Probado», arriba. Claude no entra a PRUEBAS CDE.

### Publicado el 30/12/2026 (Hernán: «PUBLICA»)

**Qué se le preguntó.** Con este §43 en PRUEBAS CDE (cde 53e5f6a) y dicho qué tocar para verlo: «¿Publico «el proveedor llena su planilla» en el FOREMAN de verdad?». Contestó «PUBLICA» el 29/12/2026. No dijo si lo había probado ahí.

**El paso que faltaba.** La 530 tenía que estar antes en producción, y ADMIN la corre solo cuando Hernán se lo pide en su chat. Se le dijo ese paso, solo y primero, y se le repitió en cada nota; el 30/12 también se le pidió a ADMIN que se lo recordara. Lo pidió ese día («Corre 530»). ADMIN corrió **solo la 530** —ni la 528 ni la 529—, con la huella del archivo comprobada antes, y después verificó leyendo: la columna `llena` apagada en todos los enlaces, la tabla de entregas vacía y protegida, y las 18 funciones con sus permisos.

**Mientras tanto ADMIN publicó siete cambios suyos** (`main` pasó de a74ff9c a ed20394). Cada vez se trajeron a `cde` y lo que se iba a publicar se rehízo encima, con la revisión completa y el armado. Uno solo tocaba algo de esto: Liquidaciones contra una orden de cambio por aprobar (`main` 98a8217, con la migración 247 de ADMIN), que cambia `FichaPlanilla.jsx`. Se unió sin choque: la planilla lleva las dos cosas.

**La 530 con la 247 de ADMIN.** La 530 no redefine `liq_que_falta`: tiene la suya, `liq_externo_que_falta`, que no pregunta por el rubro del presupuesto, porque eso lo pone el equipo. Sus `insert` nombran sus columnas, y corregir un trabajo adicional cambia solo qué, cuánto y a qué precio. Se ensayó en la base de PRUEBAS CDE, en una transacción que se deshizo entera, con la 245 y la 247 puestas adentro del ensayo, la 530 corrida otra vez y el recorrido completo del proveedor: **117 de 117**. Lo nuevo que se comprobó:

- Un renglón del contrato que va contra una partida por aprobar: el proveedor lo llena, la base hace las cuentas y no le pide nada más.
- El trabajo adicional del proveedor nace sin rubro y sin partida. El equipo le pone la partida, y se queda cuando el proveedor lo corrige después de una devolución.
- La planilla se envía a aprobación con el botón de siempre, con el renglón y el adicional contra la orden por aprobar.
- Al aprobarse la orden, el renglón y el adicional pasan solos al rubro nuevo, aunque la planilla la haya empezado el proveedor y ya esté enviada; si se deshace la aprobación, vuelven a su partida.
- `liq_planilla` trae ahora la partida (`orden_cambio_linea_id`) en cada renglón. A la página del Externo —la de llenar y la de solo ver— no le llega, ni el rubro del presupuesto, ni las rutas del depósito: los dos servidores mandan una lista cerrada de campos, y se comprobó con lo que devuelve la base.

**Qué se publicó.** Este §43, con la migración 530, y el arreglo del anticipo del §40, que va junto por decisión de Claude, dicha a Hernán: la hoja que llena el proveedor usa esa regla. `main` quedó en **0c7b2ec**: `main` ed20394 más los 16 archivos de este cambio, iguales a los de `cde` 53e5f6a salvo `FichaPlanilla.jsx`, que además lleva lo de ADMIN. **Materiales parte 2 (§41 y §42) no se publicó:** Hernán dijo «dejalo para después»; la 528 y la 529 siguen sin correrse en producción.

**Cómo se comprobó.** Sobre lo que se publicó: `npm run revisar` (3.831 pruebas, ninguna falla) y el armado con `CI=true`. Vercel armó 0c7b2ec como Production y, leyendo el programa público, la dirección real sirve 0c7b2ec y ya trae «Dejar que llene las planillas», «Llenar la planilla», «Enviar a revisión» y «Devolver al proveedor».

**Sin probar:** en un iPad o un teléfono de verdad; el depósito de verdad (subir, abrir y borrar un archivo) y el correo de verdad; y adentro del FOREMAN de verdad, donde Claude no entra.

**Lo que quedaba abierto, y ADMIN cerró el mismo día.** `liq_avisar` le daba la tarea de «Corregir…» a quien creó la planilla, y la que empieza un proveedor no tiene a nadie ahí. ADMIN lo arregló con su migración 248 (`main` 19537f6, corrida en producción el 30/12/2026, a pedido de Hernán en ese chat): esa tarea va a los residentes del proyecto que no sean quien la observó y, si no hay otro, a los Directores. Se ensayó junto con la 530 en la base de PRUEBAS CDE, en una transacción que se deshizo entera, con la 245, la 247 y la 248 puestas adentro del ensayo: **120 de 120**. Observada una planilla que empezó el proveedor, la tarea les quedó a los residentes de ese proyecto y no a quien la observó.

**La base de PRUEBAS CDE** sigue con los datos del 29/12/2026: no tiene la 245, la 246, la 247 ni la 248 de ADMIN, que llegan con el próximo refresco. Mientras tanto, ahí no se puede elegir una partida por aprobar en Liquidaciones: la pantalla dice qué migración falta.

## 44. Un enlace aparte, solo de Liquidaciones, para los proveedores (31/12/2026)

**Publicado el 2/1/2027** (cómo se publicó está al final de esta sección). Programado el 31/12/2026. Con la migración **531**, corrida en producción por ADMIN el 2/1/2027. Donde más abajo dice «en PRUEBAS CDE», «sin publicar» o «solo en foreman-cde», así estaba al escribirlo.

Hernán, 31/12/2026:

> «a ver pero hay porveedores que oslo deberina poder ingresar a liquidaciones y no al resto del cde, me explico? Al CDE pueden entrar clientes. El ingreso a liquidaciones deberia ser unico»

Se le llevó el diseño en cuatro renglones: un enlace aparte, solo para Liquidaciones; muestra las planillas y nada más, y no se le pueden dar documentos ni punch list; los Externos del CDE (clientes, consultores) no ven Liquidaciones por su enlace; y un proveedor que además necesite documentos o el punch list tiene dos enlaces, uno para cada cosa. Con la pregunta «¿Programo un enlace aparte, solo para Liquidaciones, para los proveedores?». Contestó: **«Sí, programalo»**.

Hasta acá (§40 y §43) el contrato se le mostraba a un enlace del CDE: el mismo que abre documentos y el punch list. Desde la 531 hay dos clases de enlace, y ninguno hace de otro.

### Lo que hace

**Dos clases de enlace.**

- **El enlace del CDE,** el de siempre: documentos, consultas, materiales y el punch list. Ya no se le muestra un contrato de Liquidaciones.
- **El enlace solo de Liquidaciones:** abre el contrato que se le mostró, sus planillas y, si se le dejó, llenarlas (§43). Nada más.

**El panel «Enlace del Externo» del contrato** (Liquidaciones, adentro de un contrato):

- **«Otro Externo…» crea un enlace solo de Liquidaciones.** Nace con 30 días, o con la fecha que se elija ahí.
- **Lista solo los enlaces de Liquidaciones del proyecto.** Arriba, los que ya ven este contrato; después los demás, para mostrárselo con un toque: el mismo enlace sirve para varios contratos del mismo proyecto. Los Externos del CDE no salen.
- **Ese enlace se extiende y se desactiva ahí mismo,** porque no aparece en Documentos → Externos: «Extender su enlace 30 días» (sale cuando ya venció o vale menos de 30 días; nunca lo acorta), «Desactivar el enlace» (pregunta antes) y «Activar el enlace».
- Arriba dice: «Es un enlace aparte, solo de Liquidaciones: no abre documentos ni el punch list del CDE.»

**El proveedor, al abrirlo,** ve «PLANILLAS DE LIQUIDACIÓN», su contrato y sus planillas. No ve documentos, ni «Subir un documento nuevo», ni la lista de entrega, aunque algún punto lo nombre.

**En el CDE esos enlaces no salen:** ni en Documentos → Externos, ni en Envíos, ni en Consultas, ni en Materiales, ni en el punch list («¿Quién lo arregla?» y «Mandar a los responsables»).

**Lo decide el servidor y lo cuida la base,** no la pantalla:

- **El servidor** le atiende a ese enlace tres cosas: su página, ver una planilla y llenarla. A cualquier otro pedido —un archivo, comentar, subir, el punch list— le contesta «Este enlace es solo para las planillas de liquidación.» Para armar su página no lee ni la lista de los documentos del proyecto.
- **La base** no deja darle a ese enlace un documento, ni «ve todo», ni «puede subir», ni disciplinas. Y no deja mostrarle un contrato a un enlace del CDE. Cada freno contesta con su frase, que es la que ve el equipo.

**Los enlaces que ya había.** La 531 los acomoda al correr:

- **El que ya veía un contrato y no tenía nada del CDE** pasa a ser solo de Liquidaciones. Es el mismo enlace: el proveedor sigue abriendo sus planillas con la dirección que ya tiene.
- **El que ya veía un contrato y además tiene algo del CDE** se deja como está: no se le corta nada. En el panel sale marcado, «Este enlace es del CDE: además de este contrato abre documentos o el punch list», con cómo separarlo: crearle uno con «Otro Externo…» y dejar de mostrarle el contrato por el viejo. No se puede crear ninguno mezclado nuevo.
- **Los demás** siguen siendo del CDE, sin ningún cambio.

### Decisiones de Claude

El diseño lo aprobó. Lo que sigue lo decidió Claude al programar, y se le dijo al entregarlo:

- **Qué cuenta como «algo del CDE».** Que el enlace vea todo, pueda subir o tenga disciplinas; o que tenga un documento dado, un archivo subido, un comentario, un envío, una consulta, un material, o un aviso o una foto del punch list. **Que un punto del punch list lo nombre no cuenta:** al proveedor con contrato casi siempre lo nombra alguno, y su enlace quedaría mezclado para siempre.
- **Por eso, un proveedor nombrado en el punch list deja de verlo por su enlace de Liquidaciones.** Para eso se le da un enlace del CDE: en «Mandar a los responsables» sale sin enlace y ahí mismo se le crea. Son dos enlaces, uno para cada cosa, como en el diseño.
- **La clase no se elige a mano.** Mostrarle un contrato a un enlace que no tiene nada del CDE lo deja solo de Liquidaciones, y mientras muestre un contrato no vuelve a ser del CDE.
- **Extender es un botón, no una fecha.** En el iPad el casillero de fecha del sistema da problemas (22/12/2026). Es el mismo «30 días» del punch list.
- **En el panel no se borra un enlace ni se le escribe la fecha a mano** (al crearlo sí se elige). Se desactiva: para el proveedor es lo mismo, y se puede deshacer.
- **Un enlace desactivado que no ve este contrato no sale en la lista.** Uno vencido sí sale.
- **No se le cambió el nombre a nada:** el botón sigue siendo «Enlace del Externo» y el de crear, «Otro Externo…».
- **El enlace mezclado de antes no se corta solo.** Lo separa el equipo cuando quiera.
- **Los avisos por correo del punch list y de los envíos no se tocaron.**

### Lo que no hace

- **No hay una pantalla con todos los enlaces de Liquidaciones del proyecto.** Se ven desde el panel de cada contrato.
- **Un enlace desactivado al que además se le dejó de mostrar el contrato ya no sale en ninguna pantalla.** Si esa persona vuelve, se le crea otro.
- **No le avisa al proveedor.** El enlace se copia y se le manda a mano, como antes.
- **Quien necesita las dos cosas tiene dos direcciones distintas.**
- **No cambia nada de lo que el proveedor ve o llena adentro** (§40 y §43), ni ninguna cuenta.
- **En una base sin la 531 todo sale como antes** (§40 y §43): las listas del CDE traen todos los enlaces, y el panel no dice nada de clases. Por eso el código puede llegar antes que la migración sin romper nada. Al revés también: con la 531 puesta y el programa viejo, el enlace que el panel viejo crea y al que le muestra el contrato queda solo de Liquidaciones.

### Dónde

- Migración `531_enlace_solo_de_liquidaciones.sql`. A `documento_accesos` (503) le agrega `solo_liquidaciones`, que nace apagada, con su regla. Crea `cde_enlace_en_uso` (interna: dice si un enlace ya tiene algo del CDE) y dos frenos: uno en `documento_accesos`, para que un enlace sea de una sola clase, y otro en `documento_acceso_items`, para que a uno de Liquidaciones no se le dé un documento. Vuelve a escribir `liq_enlace_del_externo` desde su última definición (527): igual, más el bloque de la clase. Al final acomoda los enlaces que ya había. No cambia nada de la 530, no borra ninguna fila y se puede correr dos veces.
- Servidor: `api/_externo.js`. Lee el enlace con su clase (`elAcceso`), frena lo que no le toca (`loAbreElDeLiquidaciones`) y arma su página (`loQueVeElDeLiquidaciones`). No se agregó ninguna función de Vercel.
- Pantallas: `src/modules/documentos/enlacesDelCde.js` (nuevo: «solo los enlaces del CDE», que también sirve en una base sin la 531), usado por `documentos/datos.js`, `consultas/datos.js`, `materiales/datos.js` y, en `observaciones/entrega/`, `datosDeExternos.js` y `datosDeResponsables.js`. En `documentos/liquidacion/`: `EnlaceDelExterno.jsx`, `datosDelEnlace.js` y `reglasDelEnlace.js` (a quién lista el panel y hasta cuándo se extiende, sin pantalla ni base). Y `documentos/PortalExterno.jsx`.
- **De ADMIN no se tocó ningún archivo.**
- Pruebas: `pruebas/enlaceSoloDeLiquidaciones.test.mjs` (25), y una de `pruebas/liquidacionDelExterno.test.mjs` puesta al día.

### Probado (31/12/2026)

- **La migración, ensayada en la base de PRUEBAS CDE dentro de una transacción que se deshace:** 53 comprobaciones, todas bien. Entre ellas: se corre dos veces sin repetir nada; el enlace que ya veía un contrato pasa a solo de Liquidaciones y sigue abriendo y llenando su planilla (530); a uno de Liquidaciones no se le da un documento ni «puede subir», ni con la sesión del equipo; a uno del CDE no se le muestra un contrato; el mezclado de antes queda como estaba, se le puede dejar de mostrar el contrato y no se le puede mostrar otro; el residente no puede mostrar un contrato; un enlace de otro proyecto no entra. Al terminar, la base quedó como estaba.
- **Las pruebas:** las 1.074 de lo tocado, ninguna falla. Las 25 nuevas miran, entre otras cosas, el orden del freno en el servidor (primero la llave, después la clase, y recién después lo del CDE), que el enlace no se lea nunca «como del CDE» si la base falla por otra cosa, y que la función de la 527 quedó igual salvo el bloque nuevo.
- **En el simulador:** el panel de verdad, la página de verdad del Externo y las funciones de verdad del servidor, contra la base de PRUEBAS CDE adentro de una sola transacción que siempre se deshace, con la 531 puesta adentro y enlaces inventados. Se vio: el que ya veía el contrato quedó solo de Liquidaciones; el mezclado salió marcado; el cliente del CDE no salió en el panel; extender, desactivar, activar, mostrar el contrato y «Otro Externo…» andan; Consultas y «Mandar a los responsables» no traen los de Liquidaciones; y ese enlace recibe «Este enlace es solo para las planillas de liquidación.» al pedir la lista de entrega, un archivo, comentar, subir o resolver un punto.
- **Sin probar:** en un iPad o un teléfono de verdad; adentro de PRUEBAS CDE o del FOREMAN de verdad (Claude no entra con el PIN); y el servidor corriendo en Vercel: el simulador usa sus mismas funciones, pero el despacho lo repite a mano. La lista «¿Quién lo arregla?» no se vio en el simulador, al que le falta una pieza para esa lectura: la cubre su prueba.

### En PRUEBAS CDE (31/12/2026)

- **Lo que se mandó:** `cde` con lo último de ADMIN (`main` fff5f6e), en el commit que lleva esta nota. Sobre ese commit, la revisión completa (`npm run revisar`) y el armado con `CI=true`.
- **La 531 se corrió en foreman-cde** con `npm run cde-en-pruebas`, antes de subir el código y solo ahí. **En producción no se corrió.**
- **Los datos de esa base son del 29/12/2026 a las 17:33.** No se refrescó.
- **Qué hay para mirar:** el contrato CT-04, «PRUEBA · Carpintería Inventada», y su Externo, «PRUEBA · Carla Proveedora» (§43). Su enlace ya veía el contrato y no tenía nada del CDE: con la 531 quedó solo de Liquidaciones. Sale en el panel del contrato, con «Extender su enlace 30 días» y «Desactivar el enlace», y ya no sale en Documentos → Externos.
- **Sin probar:** lo mismo que dice «Probado», arriba.

### Publicado el 2/1/2027 (Hernán: «Sí, publicalo»)

**Qué se le preguntó.** Con este §44 en PRUEBAS CDE (cde 8b3cf37), dicho qué mirar y qué había decidido Claude: «¿Publico el enlace aparte, solo de Liquidaciones, en el FOREMAN de verdad?». Contestó «Sí, publicalo» el 2/1/2027. No dijo si lo había probado ahí.

**El paso que faltaba.** La 531 tenía que estar antes en producción, y ADMIN la corre solo cuando Hernán se lo pide en su chat. Se le dijo ese paso, solo y primero, y lo pidió ese mismo día. ADMIN corrió **solo la 531** (2/1/2027, 12:46 UTC), con la huella del archivo comprobada antes, y después verificó leyendo: la columna y su regla, las cuatro funciones, sus permisos y los dos frenos. La 528 y la 529 siguen sin correr.

**Producción no tenía ningún enlace de Externo** —ni del CDE ni viendo un contrato—, así que la 531 no cambió ninguna fila: no había ninguno que acomodar ni ninguno mezclado. El primer enlace de un proveedor de verdad ya nace solo de Liquidaciones.

**Qué se publicó.** `main` quedó en **75b9a86**: `main` fff5f6e más los 15 archivos de este cambio, iguales a los de `cde` 8b3cf37. ADMIN no había publicado nada entre medio. **Materiales parte 2 (§41 y §42) no se publicó:** sigue en PRUEBAS CDE. De ADMIN no se tocó ningún archivo.

**Cómo se comprobó.** Sobre lo que se publicó: `npm run revisar` (3.862 pruebas, ninguna falla) y el armado con `CI=true`. Vercel armó 75b9a86 como Production y, leyendo el programa público, la dirección real sirve 75b9a86 y ya trae «Extender su enlace 30 días», «Desactivar el enlace», «solo de Liquidaciones» y «Este enlace es del CDE».

**Sin probar:** en un iPad o un teléfono de verdad; adentro del FOREMAN de verdad, donde Claude no entra; y con el primer enlace de un proveedor de verdad.

**La base de PRUEBAS CDE** sigue con los datos del 29/12/2026. Tiene la 531 desde el 31/12.
