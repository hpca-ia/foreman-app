# Cómo trabajar con FOREMAN

## Dos carpetas, un chat cada una

| Carpeta | Chat de Claude | Rama |
|---|---|---|
| `/Users/hernan/code/foreman-app` | **FOREMAN ADMIN** | `main`, y ramas cortas para cada arreglo |
| `/Users/hernan/code/foreman-cde` | **FOREMAN CDE** | `cde` |

- **Un chat, una carpeta.** El chat de CDE se abre siempre en `foreman-cde`, y los de ADMIN en `foreman-app`. Así nunca se pisan.
- Las dos carpetas son el mismo proyecto. Git las mantiene conectadas: lo que se guarda en una, la otra lo puede traer.
- **En la barra de la izquierda de la app los dos chats aparecen juntos, debajo de «foreman-app».** Es porque son el mismo proyecto; no quiere decir que compartan la carpeta. Para estar seguro, preguntale al chat: «¿en qué carpeta estás?».
- **Abrir el chat de CDE:** en la app de Claude, pestaña **Code**, empezá una sesión nueva. En el selector de carpeta elegí `foreman-cde`: Inicio → `code` → `foreman-cde`.

## El recorrido de un cambio

1. **Rama.** Claude hace el cambio en una rama aparte. En ADMIN, una rama corta que sale de `main`; en CDE, la rama `cde`.
2. **PRUEBAS.** Claude aplica en la base de pruebas lo que el cambio necesite, lo manda a **PRUEBAS** (foreman-pruebas.vercel.app) y te dice qué mirar. Los datos ya no se refrescan cada vez: ver «La base de pruebas».
3. **Probás.** Abrís PRUEBAS, en la Mac o en el iPad. Tus datos reales no se tocan. Si algo está mal, Claude lo corrige y lo vuelve a mandar.
4. **Aprobás.** Le decís a Claude **«publicá»**. Recién ahí el cambio pasa a `main` y queda en FOREMAN de verdad (foreman-app-ebon.vercel.app).
5. **CDE se pone al día.** En la carpeta de CDE se corre `npm run traer-admin`: trae a `cde` lo aprobado en ADMIN.

Sin tu «publicá», nada llega a `main`.

### Qué pasa por PRUEBAS
- **Todo lo que cambie pantallas, cuentas o datos pasa siempre por PRUEBAS** antes de que Claude pida el «publicá» (Hernán, 1/12/2026). Lo que no cambia nada de eso, como esta hoja, no hace falta.
- **Si es urgente**, decile «publicá directo».
- **Hay un solo PRUEBAS para ADMIN y CDE: se prueba un cambio por vez.** El que se manda reemplaza al anterior.
- **Cada vez que se publica algo, PRUEBAS vuelve a quedar igual al FOREMAN de verdad.** Un cambio a medio probar no se pierde, porque está en su rama, pero hay que volver a mandarlo.

### Para abrir una vista previa
- Hay que tener abierta la sesión de **Vercel en Safari**. Las vistas previas están protegidas: piden entrar con la cuenta de Vercel. La app del ícono de inicio no sirve para esto.
- Adentro se entra a FOREMAN con el PIN de siempre.
- **La vista previa trabaja sobre la base de pruebas**, foreman-pruebas: arriba de todo aparece la franja naranja **«BASE DE PRUEBAS»** y la pestaña dice «PRUEBAS · FOREMAN». Ahí se puede tocar todo; nada llega a los datos reales, y no sale ningún correo ni WhatsApp.
- **Si no ves la franja, estás en el FOREMAN de verdad.**
- **La versión de pruebas tiene una dirección fija**, para el acceso directo del iPad (que se llama «PRUEBAS»). Muestra la rama `pruebas`, sobre la base de pruebas: el cambio que se está probando o, si no hay ninguno, lo último publicado. En cada publicación esa rama vuelve a quedar igual a `main`, así que nunca se guarda trabajo solo ahí.

## La base de pruebas

- Es una **copia de los datos reales**, sin los archivos (fotos, PDF y Excel). Se entra con el mismo perfil y el mismo PIN.
- **No es un espejo: es una foto.** Se refresca con `npm run refrescar-pruebas`, en la carpeta de ADMIN, o pidiéndole a Claude «refrescá la base de pruebas». Tarda unos 7 minutos, y lo que se haya hecho en pruebas se pierde: la copia vuelve a ser igual a lo real, salvo los contactos.
- **Los correos y teléfonos de clientes, proveedores y externos no son los de verdad** (Hernán, 1/12/2026). El refresco los cambia por otros que no existen, como `persona-1a2b3c4d5e@pruebas.invalid` o `+999 00 123 4567`, antes de que se vea la copia. Montos, cédulas, RUC, fechas y datos de obra quedan iguales. El equipo y la oficina conservan los suyos. Las reglas están en `scripts/contactos-de-prueba.sql`.
- **Si el CDE tiene migraciones sin publicar en la base de pruebas (desde la 500), el refresco no hace nada y lo dice**, porque las borraría con sus datos. Ningún chat las toca por su cuenta: lo decide Hernán.
- **Hay dos candados para que nada le llegue a nadie de afuera:** los contactos de prueba y el bloqueo de envíos (`api/_vistaPrevia.js`). Al equipo lo protege solo el bloqueo.
- **Se refresca solo cuando Hernán lo pide, o como máximo una vez al día** (Hernán, 3/12/2026). Claude ya no la refresca antes de cada vista previa: eran unos 7 minutos de espera cada vez. Al pasarte una vista previa te dice de cuándo son los datos; si necesitás los de hoy, pedile «refrescá la base de pruebas».
- El proyecto de Supabase es gratis. Si pasa una semana sin usarse, Supabase lo pausa; se reactiva con un botón desde su panel.

## Avisos de errores (Sentry)

- Cuando algo falla en el **FOREMAN de verdad**, se le avisa a Sentry, y Sentry le manda un correo a Hernán. **PRUEBAS, las vistas previas y las computadoras no avisan.**
- **Avisa:** una pantalla que se rompe, la base que no deja leer o guardar, un archivo que no sube, una función del servidor que falla o se corta, NOVA que no responde, y un correo o WhatsApp que no sale.
- **No avisa:** la falta de señal, la sesión vencida, los repetidos, las reglas que frenan a propósito y el SRI caído.
- **Sale solo una lista corta:** qué falló, en qué módulo o función, en qué línea del código y en qué versión. No salen las llaves de los enlaces, correos, montos, teléfonos, PIN ni lo que se escribió. En el mensaje de un error puede quedar algún nombre. La lista está en `src/lib/nucleoDeErrores.js`, copiada igual en `api/_nucleoDeErrores.js`: si cambia una, cambia la otra.
- **No instalar el programa de Sentry:** por defecto manda la IP, la dirección completa con las llaves y los pedidos enteros.
- La dirección de Sentry va en Vercel, en `REACT_APP_SENTRY_DSN`, **solo en Production**. Sin ella, no sale ningún aviso.
- **Una función nueva en `/api`** termina con `export default conAviso("nombre", handler);`.

## Para los chats de Claude: cómo mandar un cambio a PRUEBAS

1. El cambio va en un commit de su rama, la rama tiene lo último de `main` y sobre ese commit pasó la revisión completa (`npm run revisar`).
2. **Mirar si PRUEBAS está ocupado:** `git fetch origin main pruebas`. Si `origin/pruebas` no es igual a `origin/main`, hay otro cambio en prueba. Preguntarle a Hernán antes de reemplazarlo.
3. **No refrescar los datos antes de cada vista previa** (Hernán, 3/12/2026). `npm run refrescar-pruebas` se corre solo cuando Hernán lo pide o, como máximo, una vez al día. Decirle siempre de cuándo son los datos. Si se refresca, va antes de las migraciones, porque el refresco las borra: después hay que volver a correr en la base de pruebas las que todavía no están publicadas. Si se niega porque hay trabajo del CDE, no forzarlo.
4. **Si hay una migración nueva**, correrla en la base de pruebas. Antes de escribir, comprobar que la dirección sea la de foreman-pruebas (`kmjvowggbuvukzskyopz`). **En la carpeta de ADMIN, `npm run migrar -- --dale` escribe en producción.**
5. **Mandarlo:** `git push --force origin HEAD:refs/heads/pruebas`. El `--force` es solo para esa rama, nunca para `main`.
6. **Esperar a que Vercel termine** y decirle a Hernán, en pocas líneas, qué cambió y qué tiene que mirar. El número que sale al lado de FOREMAN («BETA · …») tiene que ser el del commit enviado.

## Para los chats de Claude: qué pruebas correr

- **Mientras se trabaja, solo las pruebas de lo que se tocó** (Hernán, 3/12/2026): `npm run pruebas-de`. Sin nada más, corre las de lo cambiado respecto de `main`; con una palabra, las que la nombran: `npm run pruebas-de -- compras`.
- **La revisión completa, `npm run revisar`, va una sola vez por cambio:** sobre el commit que se manda a PRUEBAS para pedir el «publicá». Si después hay que corregir algo, otra vez las de lo tocado, y la completa de nuevo antes de volver a pedirlo.
- Lo mismo vale para lo demás que se hace para comprobar un cambio (armar la aplicación, simular una pantalla): una vez, al final, y no en cada paso.

## Cada cuánto traer lo de ADMIN a CDE

`npm run traer-admin` se corre en la carpeta de CDE, o se le pide al chat de CDE: «traé lo de admin».

- **Cada vez que se publica algo en ADMIN.**
- **Y como mínimo una vez por semana**, aunque no haya nada pendiente.

Mientras más seguido, menos choques.

## Las claves (`.env.local`)

- Nunca se suben a GitHub: git las ignora.
- En ADMIN, `.env.local` tiene la conexión a la base de **producción**. La usa el comando de migraciones.
- En CDE, `.env.local` tiene la conexión a la base de **pruebas**, nunca la de producción.
- **Las migraciones se corren primero en la base de pruebas**, para probar el cambio. En **producción** se corren solo desde ADMIN, cuando el cambio ya se probó y Hernán lo pide.

## Si algo sale mal

- **No borres nada.** Git guarda todo: casi cualquier cosa se puede deshacer.
- **La vista previa no abre:** fijate que estés en Safari y con la sesión de Vercel abierta. Si sigue sin abrir, pasale el enlace a Claude.
- **Algo publicado se rompió:** pedile a Claude «volvé a la versión anterior de esto». Se deshace el cambio y no se pierde nada.
- **`traer-admin` dice que hay choques:** no pasó nada, no se trajo nada y la carpeta quedó como estaba. Pedile al chat de CDE que los resuelva.
- **`traer-admin` dice que hay cambios sin guardar:** pedile a Claude que los guarde (commit) y volvé a correrlo.
- **No sabés en qué estado está una carpeta:** pedile a Claude un diagnóstico, «¿hay cambios sin guardar o sin subir?». Mirar no cambia nada.
