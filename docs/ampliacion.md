# Ampliación de la especificación (propuesta)

Responde a los cuatro puntos de Antonio del 30 de diciembre de 2026. Cuando la apruebe, se integrará en `COHERENCIA.md`.

## 1. Patrimonio: identificar los bienes, no solo repartirlos

El inventario pasa a ser un producto en sí mismo. Se puede usar sin iniciar un reparto, y termina en un PDF con todo lo que hay.

**Añadir un inmueble**

1. La persona escribe la dirección, pega la referencia catastral o toca el mapa.
2. La app rellena los datos y muestra la parcela y la foto de la fachada.
3. La persona confirma que es ese inmueble y completa el valor.

| Dato | Origen | Estado |
|---|---|---|
| Dirección, uso, superficie y año | Catastro, servicio público | Probado, sin certificado |
| Referencia a partir de un punto del mapa | Catastro | Probado |
| Foto de la fachada | Catastro | Probado |
| Plano de la parcela | Catastro | Probado |
| Titular y valor catastral | Protegidos | Los piden los titulares o sus herederos. La app guía y permite subir el documento |
| Valor de referencia | Sede del Catastro, con certificado o Cl@ve | La persona lo consulta y lo escribe |

Límites:

- El Catastro estatal no cubre País Vasco ni Navarra. Allí se rellena a mano.
- La app no puede confirmar que un inmueble era de la persona fallecida, porque la titularidad está protegida.
- El valor de referencia no es una tasación. Se guarda como un origen del valor más.
- Falta revisar las condiciones de uso comercial de los datos del Catastro antes del lanzamiento.

**Otros bienes:** alta desde una foto y pocos campos. Para cuentas, vehículos y seguros, una lista de "dónde mirar" indica qué documento pedir y a quién.

**Vista del patrimonio:** mapa y tarjetas con foto, total por tipo de bien y qué falta por identificar, valorar o documentar.

Cada dato guarda su origen y su fecha.

## 2. Preferencias más sencillas y coherentes

Prototipo: `docs/prototipos/preferencias.html`.

- La persona solo elige entre cuatro opciones por bien. **La app calcula los 100 puntos**: "Me importa mucho" pesa el triple que "Me gustaría".
- **Quererlo todo no da ventaja.** La fuerza total es fija y se ve en una franja: cuantas más cosas se eligen, menos pesa cada una.
- **"Me importa mucho" tiene cupo:** un tercio de los bienes, redondeado hacia arriba **[DECIDIR]**.
- Una barra compara el valor de lo más deseado con la parte de esa persona y lo que podría aportar. Avisa si no cabe, pero no bloquea.

El motor sigue recibiendo puntos, así que la pantalla puede cambiar sin tocarlo. Los casos A y B conservan sus puntos originales.

## 3. Restricciones de origen y papel del albacea

Un paso nuevo en Borrador, **"Voluntad y condiciones"**. El coordinador sube el testamento y añade cada condición con su cláusula. Todos ven las condiciones, su origen y quién las introdujo.

| Condición | Efecto en el motor |
|---|---|
| Un bien es para una persona, dentro de su parte | Asignación obligatoria |
| Un bien es para una persona, además de su parte (legado aparte) | Sale del caudal antes de calcular las cuotas |
| Un bien no puede ir a una persona | Exclusión |
| Varios bienes van juntos (piso y garaje) | Grupo indivisible |
| Un bien no se puede vender | Bloquea el destino "vender" |
| Alguien recibió una donación en vida que cuenta | Se suma al caudal y se descuenta de su parte |
| Otra persona tiene el usufructo | El bien cuenta por su valor sin el usufructo, que introduce el coordinador |

Ayudas para el albacea:

- **Comprobación previa:** antes de invitar a nadie, el motor avisa si las condiciones se contradicen.
- **Lista de tareas** con lo que falta para avanzar de fase.
- Los herederos pueden cuestionar una condición, igual que un valor.

La app aplica las condiciones, pero no interpreta el testamento. Si un legado va aparte o si una donación cuenta lo confirma un profesional.

## 4. Varias herencias en un mismo proceso

Un **proceso** agrupa una o más **herencias**. Cada una conserva sus bienes, su dinero, sus deudas, sus condiciones y sus cuotas. Un reparto normal es un proceso con una sola herencia.

**Cálculo**

- La parte de cada persona es la suma de sus partes en cada herencia: `c_i = Σ_h q_ih · N_h`.
- El dinero se cuadra en el conjunto. Dentro de una herencia el reparto puede ser desigual.
- Las preferencias, los 100 puntos y la aportación máxima son únicos para todo el proceso.
- La satisfacción se compara según el peso de cada persona en el conjunto.
- El resultado muestra también el desequilibrio de cada herencia, para que se vea qué se compensa con qué.

**Caso C, nuevo test obligatorio.** Ana y Bruno heredan al 50 % de su padre y de su madre. Ninguno puede aportar dinero.

| Herencia | Contenido | Puntos de Ana | Puntos de Bruno |
|---|---|---:|---:|
| Padre | Piso, 200.000 € | 70 | 40 |
| Madre | Casa, 180.000 €, y 20.000 € en dinero | 30 | 60 |

Por separado no hay solución: al padre le faltan 100.000 € y a la madre, 80.000 €. En conjunto:

| Persona | Recibe | Herencia del padre | Herencia de la madre | Total |
|---|---|---:|---:|---:|
| Ana | Piso | 100.000 € de más | 100.000 € de menos | 200.000 € |
| Bruno | Casa y 20.000 € | 100.000 € de menos | 100.000 € de más | 200.000 € |

**Reglas propuestas**

- Un bien solo puede ir a quien hereda en esa herencia.
- Un bien puede pertenecer a varias herencias por porcentajes, como un piso ganancial.
- El dinero de una herencia no cubre las deudas de otra, salvo que el coordinador lo permita con un motivo visible.
- Se acepta el conjunto completo, por unanimidad de todos los que participan. No se puede aceptar una herencia y rechazar otra.
- Quien solo hereda en una herencia no ve los bienes de las demás. Sí ve que existe una compensación entre ellas.

**Aviso fiscal.** El Tribunal Superior de Justicia de Galicia (sentencia 111/2026, de 12 de febrero) trató un caso así, con las herencias de un padre y una madre. Según el [resumen publicado](https://www.fiscal-impuestos.com/ISD-ITPO-extincion-simultanea-comunidades-hereditarias-excesos), cada herencia es una comunidad distinta y los excesos se miden en cada una, pero la compensación recíproca descartó que hubiera donación. Puede haber otros impuestos, por ejemplo si los repartos no se cierran a la vez. Por eso el PDF muestra el detalle por herencia y recomienda consultarlo.

## 5. Hitos revisados

1. **Motor**, con restricciones de origen y cálculo conjunto.
2. **Base:** acceso, procesos, herencias, participantes y permisos.
3. **Patrimonio:** Catastro, mapa, fotos, vista y PDF. Primera versión útil por sí sola.
4. **Voluntad y preferencias.**
5. **Propuesta.**
6. **Reclamaciones y cierre.**
7. **Pulido.**

El motor va primero porque es una pieza pequeña y aislada, y porque las herencias múltiples y las condiciones definen cómo se guardan los datos del patrimonio.

## Fuentes

- [Servicios de datos catastrales no protegidos](https://datos.gob.es/es/catalogo/e05250001-servicios-de-datos-catastrales-no-protegidos)
- [Preguntas frecuentes del Catastro](https://www.catastro.hacienda.gob.es/es-ES/faqs.html)
- [Compensación entre dos herencias](https://www.fiscal-impuestos.com/ISD-ITPO-extincion-simultanea-comunidades-hereditarias-excesos)
