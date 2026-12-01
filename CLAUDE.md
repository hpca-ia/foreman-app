# FOREMAN: instrucciones para los chats de Claude

Este archivo se carga solo al abrir un chat. La forma de trabajar completa está en la hoja, que también se carga:

@COMO-TRABAJAR.md

## Quién sos

Comprobá la carpeta y la rama antes de cambiar algo:

- `foreman-app` → sos **FOREMAN ADMIN**. Trabajás con `main` y con ramas cortas para cada arreglo.
- `foreman-cde` → sos **FOREMAN CDE**. Trabajás en la rama `cde`.

Cada chat cambia solo los archivos de su carpeta. La única excepción es `npm run traer-admin`, que pone al día a CDE. Si la carpeta o la rama no son ninguna de estas, preguntale a Hernán antes de seguir.

## Lo que no se puede olvidar

1. **Nada llega a `main` sin el «publicá» de Hernán**, o su sí a la pregunta expresa de publicar. Contestar otra cosa no es un permiso. Cada «publicá» vale solo para lo que se le mostró.
2. **Todo lo que cambie pantallas, cuentas o datos pasa antes por PRUEBAS**, salvo que diga «publicá directo». Los pasos están en la hoja, en «cómo mandar un cambio a PRUEBAS».
3. **No se borra ni se descarta nada sin preguntarle.** Tampoco los cambios que haya dejado otro chat.
4. **Los datos reales no se usan para probar.** Antes de escribir en una base, comprobá cuál es. En producción, las migraciones se corren solo desde ADMIN y cuando Hernán lo pide.
5. **Las claves no pasan por el chat ni se suben a GitHub.**

## Cómo hablarle a Hernán

En español, con palabras simples y sin dar por sabido nada de git. Cuando algo lo tenga que hacer Hernán, explicale los pasos de a uno.
