# @coherencia/documento

El PDF con el que termina un proceso. Recibe datos y devuelve bytes: no usa la base de datos, la red ni la API.

```ts
import { documentoAcuerdo, documentoSinAcuerdo } from '@coherencia/documento';

const pdf = await documentoAcuerdo(datos);        // proceso CERRADO
const otro = await documentoSinAcuerdo(datos);    // proceso SIN_ACUERDO
```

| Versión | Contenido |
|---|---|
| Con acuerdo | Participantes y cuotas, qué recibe cada persona, compensaciones (y el detalle de cada herencia si hay varias), aceptaciones, inventario, fechas y qué revisar antes de formalizarlo |
| Sin acuerdo | Participantes y cuotas, puntos acordados, puntos pendientes, inventario, fechas y cómo se puede continuar |

## Garantías

- **Privacidad.** Los esquemas son estrictos: un campo de más (puntos, satisfacción, motivo, aportación máxima) es un error. Los datos del motor se copian campo a campo, como en `demo/datos.ts`. El error dice qué campo sobra, nunca su contenido.
- **Dinero.** Antes de dibujar se comprueba con enteros que los saldos suman el dinero disponible, que cada persona completa su parte según su cuota y que los bienes coinciden con el inventario.
- **Aceptaciones.** Con la regla «acuerdo de todos», no se genera si falta alguien, si alguien ha alegado o si se aceptó otra versión. El silencio no cuenta. Con otras reglas, dice quién decide y quién no está conforme.
- **Mismos datos, mismo archivo.** La fecha llega en `generadoEl`.
- Si algo falla se lanza `DocumentoInvalido` y no hay documento.

## Al conectarlo a la API

- El documento es del proceso completo. **Quien no participa en todas las herencias no debe descargarlo**: vería bienes que no le corresponden.
- Las cuotas, los bienes y las deudas deben salir de la versión congelada del inventario, no de los datos actuales.
- `nombre`, `descripcion` y `clausula` se imprimen tal cual. Solo deben llevar textos que ya ven todos los participantes.
- Los puntos del cierre sin acuerdo necesitan la conformidad expresa de cada persona. Hoy la app no la recoge: sin ella, todos figuran como pendientes.
- Las fotos deben ser JPEG o PNG hechos por la familia, ya reducidos. Del Catastro solo se pone un enlace a la Sede.

## Ejemplos

`pnpm --filter @coherencia/documento ejemplos` los guarda en `dist-demo/`, con los casos A y C de la especificación. Antes hay que compilar `comun` y `motor`.
