# Decisiones

Huecos de la especificación resueltos con la opción más simple. Todas se pueden cambiar.

| N.º | Fecha | Decisión | Motivo |
|---|---|---|---|
| 1 | 2026-12-30 | La parte de cada heredero (`q_i · N`) se redondea a céntimos **antes** de calcular, por mayor resto y con desempate por identificador. | Los saldos salen enteros, suman `L` exactamente y el límite de aportación se cumple al céntimo. Redondear al final podría superarlo en 1 céntimo. |
| 2 | 2026-12-30 | "Recibe exactamente su cuota" significa exacta al céntimo tras ese redondeo. | 100,00 € entre tres no se puede dividir de forma exacta. |
| 3 | 2026-12-30 | El desempate final recorre los bienes por identificador y da cada uno al heredero de identificador menor entre las soluciones empatadas. | La especificación pide un orden fijo, pero no dice cuál. Se aplica después del equilibrio (decisión 12). |
| 4 | 2026-12-30 | El cálculo se corta por un número fijo de pasos, y los 30 segundos quedan como tope de seguridad. | Un corte por reloj daría resultados distintos según el ordenador. |
| 5 | 2026-12-30 | En copropiedad, los puntos cuentan en proporción al porcentaje. | La especificación solo define el efecto en el dinero. |
| 6 | 2026-12-30 | Un ajuste manual que supera la aportación máxima de alguien no se puede publicar. | La restricción 4 no prevé excepciones. |
| 7 | 2026-12-30 | El repositorio es público. | Decisión de Antonio. |
| 8 | 2026-12-30 | Los puntos de un legado aparte no cuentan en la satisfacción. | Esa persona lo recibe por voluntad del testador, no por el reparto. |
| 9 | 2026-12-30 | Si una donación en vida supera la parte de quien la recibió, el motor se detiene y lo explica. | Decidir si debe devolver algo es una cuestión legal. |
| 10 | 2026-12-30 | Mínimo en cadena, en lugar de proteger solo al menos satisfecho. | Decisión de Antonio. |
| 11 | 2026-12-30 | La satisfacción se compara con los puntos alcanzables de cada persona, no con 100. | Pedir un bien imposible daba ventaja: en 1.500 repartos simulados beneficiaba a quien lo hacía en 1.094, y ahora en 6. También resuelve los puntos de un bien que se vende o se dona. Antonio dio libertad para mejorar el motor. |
| 12 | 2026-12-30 | Antes del desempate por identificador, se busca que todos reciban una proporción parecida de bienes y dinero. | Evita que todo lo que da igual vaya a la misma persona, y se acerca a la igualdad de lotes del art. 1061 CC. |
| 13 | 2026-12-30 | Un bien compartido entre varias herencias solo puede ir a quien hereda en todas ellas. | Si no, alguien recibiría parte de una herencia que no le corresponde. |
| 14 | 2026-12-30 | Si se agota el cálculo sin encontrar un reparto, el resultado es `no_concluyente`. | No se puede afirmar que no existe solución sin haberlo demostrado. |
| 15 | 2026-12-30 | La cuenta se crea al usar el enlace de acceso, no al pedirlo. | Pedir un enlace no revela si la cuenta existe ni deja cuentas de correos ajenos. |
| 16 | 2026-12-30 | Los enlaces de los correos abren una página con un botón, y el código va tras `#`. | Algunos programas de correo abren los enlaces solos y los gastarían. Lo que va tras `#` no llega a los registros del servidor. |
| 17 | 2026-12-30 | La invitación solo sirve para el correo invitado, que se confirma con un enlace de acceso normal. | Si alguien reenvía la invitación, otra persona no puede entrar en su lugar. |
| 18 | 2026-12-30 | Se puede invitar durante la preparación. Hasta que se abra el inventario, quien acepta solo ve el nombre y la fase. | Permite avanzar sin enseñar datos a medias. |
| 19 | 2026-12-30 | Quien coordina y también hereda es un único participante con cuota. | Evita duplicar personas y permite avisar siempre de que "coordina y también hereda". |
| 20 | 2026-12-30 | Los eventos guardan identificadores, nunca nombres ni correos. | No se pueden borrar, así que no deben contener datos personales. |
| 21 | 2026-12-30 | Solo quien coordina hace cambios, salvo que una operación indique lo contrario. Los permisos se comprueban en todas las rutas de un proceso. | Olvidar un permiso cierra el acceso en lugar de abrirlo. |
| 22 | 2026-12-30 | El correo de cada persona solo lo ven ella y quien coordina. | Los demás no lo necesitan. |
| 23 | 2026-12-30 | Si dos personas cambian lo mismo a la vez, el segundo cambio se rechaza y se muestran los datos nuevos. | Nadie pisa el trabajo de otro sin saberlo. |
| 24 | 2026-12-30 | La sesión dura 30 días. Se envían como máximo 3 enlaces por correo cada 15 minutos, sin avisar del límite, y se aceptan 20 peticiones por IP. | La especificación no lo define. Avisar del límite revelaría si se ha usado ese correo. |
| 25 | 2026-12-30 | El almacén de fotos y documentos se añade en el Hito 3. | Hasta entonces no se usa. |
| 26 | 2026-12-30 | Prisma queda fijado en 7.10.1. | La versión 8 del comando todavía no tiene cliente a juego. |
| 27 | 2026-12-30 | Se explica cada bien no recibido que tenga más de la mitad de los puntos del favorito, agrupados por motivo. | Antes, quien recibía uno de dos bienes igual de importantes no veía nada sobre el otro. |

## Pantallas del heredero

Con prefijo propio para no chocar con la numeración de otros hitos. Son del diseño: falta aplicarlas en el servidor.

| N.º | Fecha | Decisión | Motivo |
|---|---|---|---|
| UI-1 | 2026-12-31 | Las preferencias se rellenan en tres pasos: bienes, dinero y revisar. | Una sola cosa cada vez, pensando en el móvil y en personas mayores. |
| UI-2 | 2026-12-31 | Un bien sin marcar cuenta como «Me da igual», y la revisión lo indica. | No obliga a contestar todo, y evita dar por respondido algo que no se ha visto. |
| UI-3 | 2026-12-31 | El motivo es reservado salvo que la persona marque compartirlo. | Es la opción más privada. |
| UI-4 | 2026-12-31 | El motivo de un rechazo solo lo lee quien coordina. **Pendiente de Antonio.** | La especificación no dice quién lo ve. Es la opción más privada. |
| UI-5 | 2026-12-31 | En la aceptación se ve cuántas personas han respondido, no quiénes ni qué. | Evita la presión sobre quien falta. Con dos personas, se deduce igualmente quién ha respondido. |
| UI-6 | 2026-12-31 | Con dos personas no se muestra el mínimo del grupo. | Revelaría la satisfacción de la otra (punto 5 de `plan-hito-1.md`). |
