# @coherencia/catastro

Identifica un inmueble con los datos públicos del Catastro. No depende de la API, la web ni la base de datos.

```ts
import { Catastro } from '@coherencia/catastro';

const catastro = new Catastro(); // una sola instancia por servidor

await catastro.buscarPorDireccion({ provincia: 'Madrid', municipio: 'Madrid', via: 'Paseo del Prado', numero: 11 });
await catastro.buscarPorReferencia('1341701VK4714A');
await catastro.buscarPorCoordenadas({ lat: 40.4138, lon: -3.6921 });
await catastro.obtenerFicha('1341701VK4714A'); // datos, posición, contorno, plano y foto
```

| Operación | Devuelve |
|---|---|
| `buscarMunicipios`, `buscarVias` | Sugerencias para el formulario |
| `buscarPorDireccion` | El inmueble, los del portal para elegir, las calles posibles o los números cercanos |
| `buscarPorReferencia` | El inmueble (20 caracteres) o los de la parcela (14) |
| `buscarPorCoordenadas` | La parcela de ese punto o las más cercanas |
| `localizar` | Centro y contorno en formato GeoJSON |
| `obtenerPlano` | PNG del Catastro y SVG con la parcela resaltada |
| `obtenerFotoFachada` | JPEG sin metadatos, o `null` |

Los fallos son `ErrorCatastro`, con un `codigo` y un `message` que se puede enseñar a la persona.

## Límites

- **No da** el titular, el valor catastral ni el valor de referencia. Tampoco confirma que el inmueble fuera de la persona fallecida.
- **No cubre País Vasco ni Navarra.** Por dirección se avisa con `fuera_de_cobertura`. Por referencia o coordenadas, el Catastro solo dice que no existe.
- **Bloqueos.** Las [condiciones de la Sede](https://www.catastro.hacienda.gob.es/ayuda/condicionesuso.htm) avisan de que se deniega el servicio a una IP que hace demasiadas peticiones, por lo general 10 días. Por eso las llamadas van de una en una, se recuerdan 24 horas y se paran 10 minutos tras un rechazo. La memoria y la cola son de cada proceso: con varios servidores habría que compartirlas.
- **La foto y el plano no se recuerdan aquí.** Al confirmar el inmueble, la app debe guardarlos como adjuntos.

## Condiciones de uso: pendiente de revisión legal

La [licencia que enlaza el portal de datos abiertos](https://www.catastro.hacienda.gob.es/pdf/ovc/licdescargaES.pdf) admite el uso comercial de la información **transformada**, pero no la difusión pública de la original, y pide citar a la Dirección General del Catastro con la fecha de acceso. Hay que confirmar antes del lanzamiento si enseñar la foto y el plano dentro de la app, o incluirlos en el PDF, encaja en ella. Cada inmueble lleva `origen` y `consultadoEn` para poder citarlo.

## Decisiones

- La planta y la puerta se comparan aquí, no en el Catastro, que exige escribirlas a su manera. Si no coinciden, se enseñan todos los inmuebles del portal.
- Los caracteres de control de la referencia se comprueban antes de llamar. Así una errata no gasta una petición.
- La app se presenta como `cliente-catastro/0.1`. En las pruebas, el servicio rechazó llamadas de clientes sin nombre propio. Se cambia con `identificacion`, sin datos personales.
- El plano usa la proyección EPSG:3857, la habitual de los mapas web.

## Tests

`pnpm --filter @coherencia/catastro test` usa respuestas grabadas y no llama al Catastro.
