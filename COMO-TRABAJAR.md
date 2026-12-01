# Cómo trabajar con FOREMAN

## Dos carpetas, un chat cada una

| | **FOREMAN ADMIN** | **FOREMAN CDE** |
|---|---|---|
| **Carpeta** | `/Users/hernan/code/foreman-app` | `/Users/hernan/code/foreman-cde` |
| **Rama** | `main`, y ramas cortas para cada arreglo | `cde`, y sus hijas `cde-algo` |
| **Base de pruebas** | `foreman-pruebas` | `foreman-cde` |
| **Dónde se prueba** | foreman-pruebas.vercel.app (franja naranja, **ADMIN**) | foreman-cde.vercel.app (franja violeta, **CDE**) |
| **Migraciones** | numeración normal, nunca 500 o más | desde la 500 |
| **Refrescar los datos** | `npm run refrescar-pruebas` | `npm run refrescar-cde` |

- **Los dos trabajan en paralelo, sin turnos** (Hernán, 1/12/2026). Cada chat prueba en su base y no toca la del otro.
- **Los dos publican a `main` por separado**, cada uno con su «publicá». Lo del CDE queda siempre **oculto detrás del permiso `cde.ver`**.
- **Las ramas hijas del CDE se llaman `cde-algo`**: git no deja crear `cde/algo` mientras exista `cde`. Cualquier otro nombre usa la base de ADMIN.
- **Un chat, una carpeta.** El chat de CDE se abre siempre en `foreman-cde`, y los de ADMIN en `foreman-app`. Así nunca se pisan.
- Las dos carpetas son el mismo proyecto. Git las mantiene conectadas: lo que se guarda en una, la otra lo puede traer.
- **En la barra de la izquierda de la app los dos chats aparecen juntos, debajo de «foreman-app».** Es porque son el mismo proyecto; no quiere decir que compartan la carpeta. Para estar seguro, preguntale al chat: «¿en qué carpeta estás?».
- **Abrir el chat de CDE:** en la app de Claude, pestaña **Code**, empezá una sesión nueva. En el selector de carpeta elegí `foreman-cde`: Inicio → `code` → `foreman-cde`.

## El recorrido de un cambio

1. **Rama.** Claude hace el cambio en una rama aparte. En ADMIN, una rama corta que sale de `main`; en CDE, la rama `cde`.
2. **PRUEBAS.** Claude refresca los datos, aplica en su base de pruebas lo que el cambio necesite, lo manda a **su dirección de pruebas** y te dice qué mirar.
3. **Probás.** Abrís PRUEBAS ADMIN o PRUEBAS CDE, en la Mac o en el iPad. Tus datos reales no se tocan. Si algo está mal, Claude lo corrige y lo vuelve a mandar.
4. **Aprobás.** Le decís a Claude **«publicá»**. Recién ahí el cambio pasa a `main` y queda en FOREMAN de verdad (foreman-app-ebon.vercel.app).
5. **CDE se pone al día.** En la carpeta de CDE se corre `npm run traer-admin`: trae a `cde` lo aprobado en ADMIN.

Sin tu «publicá», nada llega a `main`.

### Qué pasa por PRUEBAS
- **Todo lo que cambie pantallas, cuentas o datos pasa siempre por PRUEBAS** antes de que Claude pida el «publicá» (Hernán, 1/12/2026). Lo que no cambia nada de eso, como esta hoja, no hace falta.
- **Si es urgente**, decile «publicá directo».
- **ADMIN y CDE tienen cada uno su PRUEBAS, y no se esperan.** En el de ADMIN se prueba un cambio por vez: el que se manda reemplaza al anterior. El del CDE muestra la rama `cde`.
- **Cada vez que se publica algo, PRUEBAS ADMIN vuelve a quedar igual al FOREMAN de verdad.** Un cambio a medio probar no se pierde, porque está en su rama, pero hay que volver a mandarlo. PRUEBAS CDE no cambia.

### Para abrir una vista previa
- Hay que tener abierta la sesión de **Vercel en Safari**. Las vistas previas están protegidas: piden entrar con la cuenta de Vercel. La app del ícono de inicio no sirve para esto.
- Adentro se entra a FOREMAN con el PIN de siempre.
- **La franja de arriba dice en qué base estás:** naranja, **«BASE DE PRUEBAS · ADMIN»**, o violeta, **«BASE DE PRUEBAS · CDE»**. Ahí se puede tocar todo; nada llega a los datos reales, y no sale ningún correo ni WhatsApp.
- **Si no ves la franja, estás en el FOREMAN de verdad.** Si dice que la copia no usa ninguna de las dos bases, no pruebes nada y avisale a Claude.
- **Cada PRUEBAS tiene su dirección fija, su nombre y su ícono:**
  - **PRUEBAS** (naranja), foreman-pruebas.vercel.app. Muestra la rama `pruebas`: el cambio de ADMIN que se está probando o, si no hay ninguno, lo último publicado. En cada publicación esa rama vuelve a quedar igual a `main`, así que nunca se guarda trabajo solo ahí.
  - **PRUEBAS CDE** (violeta), foreman-cde.vercel.app. Muestra la rama `cde`.

## Las dos bases de pruebas

- Son **copias de los datos reales**, sin los archivos (fotos, PDF y Excel). Se entra con el mismo perfil y el mismo PIN.
- **No son un espejo: cada una es una foto, y se refresca por separado.** Tarda unos 7 minutos y lo que se haya hecho en esa base se pierde. La otra no se toca.
  - **ADMIN:** `npm run refrescar-pruebas`.
  - **CDE:** `npm run refrescar-cde`. Al final vuelve a correr las migraciones del CDE (500 en adelante). Lo que se haya cargado para probar el CDE se pierde.
- **Cada chat refresca solo su base, antes de pasar algo a probar**, o cuando Hernán lo pide.
- **Los correos y teléfonos de clientes, proveedores y externos no son los de verdad, en ninguna de las dos** (Hernán, 1/12/2026). El refresco los cambia por otros que no existen, como `persona-1a2b3c4d5e@pruebas.invalid` o `+999 00 123 4567`, antes de que se vea la copia. Montos, cédulas, RUC, fechas y datos de obra quedan iguales. El equipo y la oficina conservan los suyos. Las reglas están en `scripts/contactos-de-prueba.sql`.
- **Hay dos candados para que nada le llegue a nadie de afuera:** los contactos de prueba y el bloqueo de envíos (`api/_vistaPrevia.js`), que cubre las dos bases. Al equipo lo protege solo el bloqueo.
- **En la base de ADMIN no va nada del CDE.** Si hay migraciones desde la 500 que producción todavía no tiene, `refrescar-pruebas` no hace nada y lo dice. Solo con el sí de Hernán se sacan, con `npm run refrescar-pruebas -- --sacar-cde`.
- **La base la elige el nombre de la rama** (`src/lib/ambiente.js`, copiado igual en `api/_ambiente.js`; los identificadores también están en `scripts/bases.sh`). **Una vista previa a la que le falta su base no se arma**: nunca usa producción ni la base del otro chat.
- **Las variables de Vercel van en Preview, sin elegir una rama.** Production no usa ninguna de estas:
  - ADMIN: `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `REACT_APP_SUPABASE_URL` y `REACT_APP_SUPABASE_KEY`.
  - CDE: `SUPABASE_SECRET_KEY_CDE` y `REACT_APP_SUPABASE_KEY_CDE`.
- Son proyectos de Supabase aparte. En el plan gratis, si pasa una semana sin usarse, Supabase pausa el proyecto; se reactiva con un botón desde su panel.

## Avisos de errores (Sentry)

- Cuando algo falla en el **FOREMAN de verdad**, se le avisa a Sentry, y Sentry le manda un correo a Hernán. **PRUEBAS, las vistas previas y las computadoras no avisan.**
- **Avisa:** una pantalla que se rompe, la base que no deja leer o guardar, un archivo que no sube, una función del servidor que falla o se corta, NOVA que no responde, y un correo o WhatsApp que no sale.
- **No avisa:** la falta de señal, la sesión vencida, los repetidos, las reglas que frenan a propósito y el SRI caído.
- **Sale solo una lista corta:** qué falló, en qué módulo o función, en qué línea del código y en qué versión. No salen las llaves de los enlaces, correos, montos, teléfonos, PIN ni lo que se escribió. En el mensaje de un error puede quedar algún nombre. La lista está en `src/lib/nucleoDeErrores.js`, copiada igual en `api/_nucleoDeErrores.js`: si cambia una, cambia la otra.
- **No instalar el programa de Sentry:** por defecto manda la IP, la dirección completa con las llaves y los pedidos enteros.
- La dirección de Sentry va en Vercel, en `REACT_APP_SENTRY_DSN`, **solo en Production**. Sin ella, no sale ningún aviso.
- **Una función nueva en `/api`** termina con `export default conAviso("nombre", handler);`.

## Para los chats de Claude: cómo mandar un cambio a PRUEBAS

Cada chat usa solo su base. La del otro no se refresca, no se migra y no se usa para probar.

### ADMIN
1. El cambio va en un commit de su rama, ya verificado, y la rama tiene lo último de `main`.
2. **Mirar si PRUEBAS ADMIN está ocupado:** `git fetch origin main pruebas`. Si `origin/pruebas` no es igual a `origin/main`, hay otro cambio en prueba. Preguntarle a Hernán antes de reemplazarlo.
3. **Refrescar los datos:** `npm run refrescar-pruebas`. Siempre antes de las migraciones, porque el refresco las borra. Si se niega porque hay algo del CDE, no forzarlo: decírselo a Hernán.
4. **Si hay una migración nueva**, mirar con `npm run migrar-pruebas` y correrla con `npm run migrar-pruebas -- --dale --hasta N`. **`npm run migrar -- --dale`, sin «pruebas», escribe en producción.**
5. **Mandarlo:** `git push --force origin HEAD:refs/heads/pruebas`. El `--force` es solo para esa rama, nunca para `main` ni para `cde`.
6. **Esperar a que Vercel termine** y decirle a Hernán, en pocas líneas, qué cambió y qué tiene que mirar. El número que sale al lado de FOREMAN («BETA · …») tiene que ser el del commit enviado, y la franja tiene que decir ADMIN.

### CDE
1. El cambio va en un commit de `cde`, ya verificado y con lo último de ADMIN (`npm run traer-admin`).
2. **Refrescar los datos:** `npm run refrescar-cde`. Vuelve a correr solo las migraciones del CDE. Si Hernán cargó algo para probar, preguntarle antes, porque se pierde.
3. **Si la migración nueva se escribió después del refresco**, correrla con `npm run cde-en-pruebas`. Solo acepta la base foreman-cde.
4. **Mandarlo:** `git push origin cde`, sin `--force`.
5. **Esperar a que Vercel termine** y decirle a Hernán qué mirar. El número de «BETA · …» tiene que ser el del commit enviado, y la franja tiene que decir CDE.

### Publicar
Cada chat publica lo suyo a `main` con el «publicá» de Hernán, y antes mira que `main` no se haya movido. Lo del CDE va siempre detrás de `cde.ver`. Las migraciones de los dos se corren en producción solo desde ADMIN, cuando Hernán lo pide. El otro chat se entera al traer lo último de `main`.

## Cada cuánto traer lo de ADMIN a CDE

`npm run traer-admin` se corre en la carpeta de CDE, o se le pide al chat de CDE: «traé lo de admin».

- **Cada vez que se publica algo en ADMIN.**
- **Y como mínimo una vez por semana**, aunque no haya nada pendiente.

Mientras más seguido, menos choques.

## Las claves (`.env.local`)

- Nunca se suben a GitHub: git las ignora.
- En ADMIN, `.env.local` tiene dos conexiones: `DATABASE_URL` es **producción**, y `DATABASE_URL_PRUEBAS` es foreman-pruebas.
- En CDE, `.env.local` tiene solo la de **foreman-cde**, nunca la de producción ni la de ADMIN.
- **Las migraciones se corren primero en la base de pruebas de ese chat**, para probar el cambio. En **producción** se corren solo desde ADMIN, cuando el cambio ya se probó y Hernán lo pide.

## Si algo sale mal

- **No borres nada.** Git guarda todo: casi cualquier cosa se puede deshacer.
- **La vista previa no abre:** fijate que estés en Safari y con la sesión de Vercel abierta. Si sigue sin abrir, pasale el enlace a Claude.
- **Algo publicado se rompió:** pedile a Claude «volvé a la versión anterior de esto». Se deshace el cambio y no se pierde nada.
- **`traer-admin` dice que hay choques:** no pasó nada, no se trajo nada y la carpeta quedó como estaba. Pedile al chat de CDE que los resuelva.
- **`traer-admin` dice que hay cambios sin guardar:** pedile a Claude que los guarde (commit) y volvé a correrlo.
- **No sabés en qué estado está una carpeta:** pedile a Claude un diagnóstico, «¿hay cambios sin guardar o sin subir?». Mirar no cambia nada.
