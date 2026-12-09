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

**Módulo 1 · Documentos.** Hecho y en PRUEBAS CDE (foreman-cde.vercel.app), sin publicar. Migraciones 500 a 507.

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
