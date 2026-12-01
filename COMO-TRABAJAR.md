# Cómo trabajar con FOREMAN

## Dos carpetas, un chat cada una

| Carpeta | Chat de Claude | Rama |
|---|---|---|
| `/Users/hernan/code/foreman-app` | **FOREMAN ADMIN** | `main`, y ramas cortas para cada arreglo |
| `/Users/hernan/code/foreman-cde` | **FOREMAN CDE** | `cde` |

- **Un chat, una carpeta.** El chat de CDE se abre siempre en `foreman-cde`, y los de ADMIN en `foreman-app`. Así nunca se pisan.
- Las dos carpetas son el mismo proyecto. Git las mantiene conectadas: lo que se guarda en una, la otra lo puede traer.
- **Abrir el chat de CDE:** en la app de Claude, pestaña **Code**, empezá una sesión nueva. En el selector de carpeta elegí `foreman-cde`: Inicio → `code` → `foreman-cde`.

## El recorrido de un cambio

1. **Rama.** Claude hace el cambio en una rama aparte. En ADMIN, una rama corta que sale de `main`; en CDE, la rama `cde`.
2. **Vista previa.** Claude sube la rama a GitHub y Vercel arma una vista previa con su enlace. Claude te pasa el enlace.
3. **Revisás.** Abrís el enlace en el iPad.
4. **Aprobás.** Le decís a Claude **«publicá»**. Recién ahí el cambio pasa a `main` y queda en FOREMAN de verdad (foreman-app-ebon.vercel.app).
5. **CDE se pone al día.** En la carpeta de CDE se corre `npm run traer-admin`: trae a `cde` lo aprobado en ADMIN.

Sin tu «publicá», nada llega a `main`.

### Para abrir una vista previa
- Hay que tener abierta la sesión de **Vercel en Safari**. Las vistas previas están protegidas: piden entrar con la cuenta de Vercel. La app del ícono de inicio no sirve para esto.
- Adentro se entra a FOREMAN con el PIN de siempre.
- **La vista previa trabaja sobre la base de pruebas**, foreman-pruebas: arriba de todo aparece la franja naranja **«BASE DE PRUEBAS»** y la pestaña dice «PRUEBAS · FOREMAN». Ahí se puede tocar todo; nada llega a los datos reales, y no sale ningún correo ni WhatsApp.
- **Si no ves la franja, estás en el FOREMAN de verdad.**
- **La versión de pruebas tiene una dirección fija**, para el acceso directo del iPad (que se llama «PRUEBAS»). Muestra siempre lo último que se publicó, sobre la base de pruebas: la rama `pruebas` se copia sola de `main` en cada publicación. En esa rama no se trabaja.

## La base de pruebas

- Es una **copia de los datos reales**, sin los archivos (fotos, PDF y Excel). Se entra con el mismo perfil y el mismo PIN.
- **No es un espejo: es una foto.** Se refresca con `npm run refrescar-pruebas`, en la carpeta de ADMIN, o pidiéndole a Claude «refrescá la base de pruebas». Tarda unos 7 minutos, y lo que se haya hecho en pruebas se pierde: la copia vuelve a ser igual a lo real.
- **Claude la refresca antes de pasar cada vista previa**, para probar con los datos de ese momento.
- El proyecto de Supabase es gratis. Si pasa una semana sin usarse, Supabase lo pausa; se reactiva con un botón desde su panel.

## Cada cuánto traer lo de ADMIN a CDE

`npm run traer-admin` se corre en la carpeta de CDE, o se le pide al chat de CDE: «traé lo de admin».

- **Cada vez que se publica algo en ADMIN.**
- **Y como mínimo una vez por semana**, aunque no haya nada pendiente.

Mientras más seguido, menos choques.

## Las claves (`.env.local`)

- Nunca se suben a GitHub: git las ignora.
- En ADMIN, `.env.local` tiene la conexión a la base de **producción**. La usa el comando de migraciones.
- En CDE, `.env.local` tiene la conexión a la base de **pruebas**, nunca la de producción.
- Las migraciones de la base se corren solo desde ADMIN.

## Si algo sale mal

- **No borres nada.** Git guarda todo: casi cualquier cosa se puede deshacer.
- **La vista previa no abre:** fijate que estés en Safari y con la sesión de Vercel abierta. Si sigue sin abrir, pasale el enlace a Claude.
- **Algo publicado se rompió:** pedile a Claude «volvé a la versión anterior de esto». Se deshace el cambio y no se pierde nada.
- **`traer-admin` dice que hay choques:** no pasó nada, no se trajo nada y la carpeta quedó como estaba. Pedile al chat de CDE que los resuelva.
- **`traer-admin` dice que hay cambios sin guardar:** pedile a Claude que los guarde (commit) y volvé a correrlo.
- **No sabés en qué estado está una carpeta:** pedile a Claude un diagnóstico, «¿hay cambios sin guardar o sin subir?». Mirar no cambia nada.
