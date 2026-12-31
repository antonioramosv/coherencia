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
| 24 | 2026-12-30 | La duración de la sesión la fija ahora CU-1. Se envían como máximo 3 enlaces por correo cada 15 minutos, sin avisar del límite, y se aceptan 20 peticiones por IP. | La especificación no lo define. Avisar del límite revelaría si se ha usado ese correo. |
| 25 | 2026-12-30 | El almacén de fotos y documentos se añade en el Hito 3. | Hasta entonces no se usa. |
| 26 | 2026-12-30 | Prisma queda fijado en 7.10.1. | La versión 8 del comando todavía no tiene cliente a juego. |
| 27 | 2026-12-30 | Se explica cada bien no recibido que tenga más de la mitad de los puntos del favorito, agrupados por motivo. | Antes, quien recibía uno de dos bienes igual de importantes no veía nada sobre el otro. |
| 28 | 2026-12-31 | Al final, cada heredero acepta o alega. La regla de cierre se configura en cada proceso. | Decisión de Antonio. Las reglas concretas esperan a la consulta legal, y se construyen en el Hito 6. |
| 29 | 2026-12-31 | Con unanimidad, la propuesta se repite hasta que todos acepten, sin máximo de versiones. | Decisión de Antonio. Sustituye al máximo de 3 de la especificación. |
| 30 | 2026-12-31 | Fotos y documentos se descargan por la API, que comprueba el permiso cada vez, en lugar de con enlaces firmados. | Un enlace firmado se puede reenviar. Así, además, deja de funcionar al perder el acceso. |
| 31 | 2026-12-31 | Los archivos se guardan en una carpeta privada. El almacén compatible con S3 se añade al desplegar. | En local evita otro servicio. Falta decidir el alojamiento, y solo hay que cambiar una clase. |
| 32 | 2026-12-31 | El PDF se dibuja con PDFKit, no a partir de HTML. | No necesita un navegador en el servidor, y es accesible y fácil de instalar en Windows. |
| 33 | 2026-12-31 | El mapa es el del IGN y se sirve a través de la API. | El navegador no revela a terceros qué zona mira cada persona. |
| 34 | 2026-12-31 | La foto y el plano oficiales del Catastro no se guardan ni se muestran: se enlaza a su sede. Los datos y el contorno dibujado sobre el mapa citan la fuente. | Su licencia no permite difundir la información original (consulta legal, punto 21). |
| 35 | 2026-12-31 | Sustituida por AL-1: los avisos son ahora alegaciones. | Un único circuito para todas las fases. |
| 36 | 2026-12-31 | Si cambia el valor, los bienes o las deudas, se borra la confirmación de quien ya había visto esa herencia. | Confirmó otra cosa. No basta con haber entrado alguna vez. |
| 37 | 2026-12-31 | Quien coordina no confirma el inventario, y quien representa confirma por su representado. | Quien coordina lo ha preparado. |
| 38 | 2026-12-31 | El motivo para seguir sin una confirmación se guarda con la versión congelada, no en el registro. | El registro no se puede borrar y el motivo puede contener datos personales. El registro sí indica que faltaban confirmaciones. |
| 39 | 2026-12-31 | Un bien de varias herencias se ve entero desde cualquiera de ellas, pero en el total solo cuenta la parte que corresponde. | No se puede enseñar medio piso, y así no se descubre nada de la otra herencia. |
| 40 | 2026-12-31 | El dinero se guarda como un bien de una sola herencia, sin cargas. | La especificación lo suma al dinero de su herencia. |
| 41 | 2026-12-31 | PAUSADO y SIN_ACUERDO llegan con el Hito 6. | Hecho: CI-9. |
| 42 | 2026-12-31 | El territorio es una lista obligatoria. Impedir el reparto fuera del derecho común y Galicia se añade con el Hito 4. | Consulta legal, punto 16. El inventario sirve en todos los territorios. |
| 43 | 2026-12-31 | De un bien ganancial se pide solo la parte de la persona fallecida. | Consulta legal, punto 6. Es la opción más simple: no hay que modelar el régimen matrimonial. |
| 44 | 2026-12-31 | Se avisa de los valores con más de un año. | Consulta legal, punto 7: conviene valorar todo en fechas cercanas. |
| 45 | 2026-12-31 | Las personas sin cuota cuyo acuerdo es necesario, como el viudo, llegan con el Hito 6. | Hecho: CI-3. |
| 46 | 2026-12-31 | Cada herencia tiene también sus documentos, con la misma visibilidad que los de un bien. Un documento nuevo empieza reservado a quien coordina, y se puede cambiar después. | Petición de Antonio. Compartir un testamento debe ser una decisión, no un descuido. |
| 47 | 2026-12-31 | Cualquier bien, menos el dinero, se puede situar en el mapa. Un objeto puede tomar la posición del inmueble donde está. Las chinchetas cercanas se agrupan. | Petición de Antonio, para herencias con muchos bienes. |

## Voluntad y preferencias

Hito 4. Con prefijo propio para no chocar con otros hilos.

| N.º | Fecha | Decisión | Motivo |
|---|---|---|---|
| VP-1 | 2026-12-31 | Quien coordina y también hereda nunca lee las preferencias ajenas, tampoco con la fase cerrada. Si no hereda, las lee al cerrarse. | Confirmado por Antonio. Tiene un interés propio en el reparto. La regla está en un único sitio, `puedeLeerlas`. |
| VP-2 | 2026-12-31 | Las preferencias siguen siendo secretas en pausa y sin acuerdo, y nunca se escriben en un evento, correo o log. El evento del envío solo dice que llegaron; cambiarlas después no deja otro. | Saber que alguien las ha cambiado también da pistas. |
| VP-3 | 2026-12-31 | Desde la propuesta solo se puede volver al inventario, no reabrir las preferencias sin más. Cada respuesta va unida a una versión del inventario: al volver, se recupera lo marcado, pero hay que enviarlo otra vez. | Nadie responde sobre bienes que han cambiado sin saberlo, y nadie empieza de cero. |
| VP-4 | 2026-12-31 | Los dos recordatorios se separan tres días, y hay que esperar otros tres tras el segundo para seguir sin esa persona. Si quien coordina hereda, su respuesta es imprescindible. | Dos avisos el mismo día no son garantía. |
| VP-5 | 2026-12-31 | «Nadie lo quiere» significa que todas las personas que podrían recibirlo han marcado «No lo quiero». Se decide por cada bien o grupo, con motivo. | «Me da igual» no es un rechazo. |
| VP-6 | 2026-12-31 | Quien coordina ve esa lista aunque herede, y entonces sabe qué marcaron los demás en esos bienes. Los demás no la ven hasta la propuesta. | Alguien tiene que decidir qué se hace con ellos. Es la única información que se deduce, y solo con la fase cerrada. |
| VP-7 | 2026-12-31 | Un representante con intereses propios puede mirar, pero no decidir. No se pasa a preferencias hasta que haya otro sin ellos, que se puede añadir con el inventario abierto. | Consulta legal: hace falta un defensor judicial. |
| VP-8 | 2026-12-31 | No se pasa a preferencias con otras reglas que las del Código Civil o Galicia. El inventario y su PDF sí se pueden usar. | El motor solo aplica esas reglas. |
| VP-9 | 2026-12-31 | Que un bien vaya aparte de la parte, y que una donación tenga dispensa, se pregunta siempre. Nunca se rellena solo. | Cambia el dinero de todas las personas (ML-1 y ML-3). |
| VP-10 | 2026-12-31 | Toda condición exige indicar dónde lo dice, y la ven todas las personas de esa herencia, con quién la introdujo. Se cuestiona con una alegación. | Proceso garantista. |
| VP-11 | 2026-12-31 | Un legado de dinero se anota como deuda de la herencia. No se admiten legados de bienes a personas que no participan. | Es lo más simple. Lo segundo se puede ampliar si hace falta. |
| VP-12 | 2026-12-31 | El derecho de otra persona sobre un bien (`gravamenCent`) va en un campo distinto de la hipoteca, y lo calcula un profesional. | ML-2: uno va con el bien y la otra la paga la herencia. |
| VP-13 | 2026-12-31 | El borrador se guarda solo mientras no se ha enviado. Tras enviar, los cambios no valen hasta enviarlos de nuevo. | Lo enviado no debe cambiar sin que la persona lo decida. |

## Pantallas del heredero

Con prefijo propio para no chocar con la numeración de otros hitos. Son del diseño: falta aplicarlas en el servidor.

| N.º | Fecha | Decisión | Motivo |
|---|---|---|---|
| UI-1 | 2026-12-31 | Las preferencias se rellenan en tres pasos: bienes, dinero y revisar. | Una sola cosa cada vez, pensando en el móvil y en personas mayores. |
| UI-2 | 2026-12-31 | Un bien sin marcar cuenta como «Me da igual», y la revisión lo indica. | No obliga a contestar todo, y evita dar por respondido algo que no se ha visto. |
| UI-3 | 2026-12-31 | El motivo es reservado salvo que la persona marque compartirlo. | Es la opción más privada. |
| UI-4 | 2026-12-31 | Retirada: ya no hay rechazo, sino alegación (decisión 28). | Quién lee cada alegación está en AL-1. El Hito 6 usa el mismo circuito. |
| UI-5 | 2026-12-31 | En la aceptación se ve cuántas personas han respondido, no quiénes ni qué. | Evita la presión sobre quien falta. Con dos personas, se deduce igualmente quién ha respondido. |
| UI-6 | 2026-12-31 | Con dos personas no se muestra el mínimo del grupo. | Revelaría la satisfacción de la otra (punto 5 de `plan-hito-1.md`). |
| UI-7 | 2026-12-31 | Identidad: un anillo que se cierra como símbolo y para explicar el reparto, y fotos grandes de los bienes. Fondo blanco, berenjena y letra Figtree. | Elección de Antonio, que pide además un tono serio: colores apagados, formas contenidas y sin adornos. Sustituye al fondo crudo, el verde y la serifa de la sección 7. |
| UI-8 | 2026-12-31 | En el anillo, la vuelta completa es la parte de cada persona. Lo que aporta va por fuera, en el color del dinero. | Así se ve que todas las partes se completan, y aportar no parece una pérdida. |
| UI-9 | 2026-12-31 | Se alega sobre un bien o sobre todo el reparto. La pantalla dice que la lee quien coordina, y muestra la contestación junto a la alegación. | Es lo mínimo que se puede prometer mientras no se decida quién más la lee (UI-4). Al conectarla, debe explicar AL-1. |
| UI-10 | 2026-12-31 | «Aceptaría compartirlo» solo aparece en lo que se quiere, sin marcar, y se desmarca al dejar de quererlo. Lo que supone está junto a la casilla. | Compartir es voluntario (MC-1). El motor no admite compartir algo que no se quiere. |
| UI-11 | 2026-12-31 | Un bien compartido se muestra con su fracción, el valor del bien entero y las demás personas. | La fracción evita redondeos, y el valor entero no se confunde con lo que descuenta de su parte. |
| UI-12 | 2026-12-31 | Cada texto se dice una vez y donde hace falta. Las pautas están en `docs/textos.md`. | Antonio encontró muchos textos redundantes. |
| UI-13 | 2026-12-31 | El ordenador es el acceso principal: menú lateral con un módulo por apartado, y vistas en pestañas dentro del inventario. En el móvil el menú se despliega. | Lo pidió Antonio. Cambia el «móvil primero» de la especificación. |
| UI-14 | 2026-12-31 | Las fases se llaman igual en toda la app: Inventario, Preferencias y Propuesta. | «Esto es lo que hay», «Qué te gustaría» y «Un primer reparto» daban dos nombres a lo mismo. |
| UI-15 | 2026-12-31 | Los avisos de dinero, privacidad y efecto legal se conservan, más cortos. Que Coherencia no asesora se dice en las condiciones de uso (cambiado por UI-20). | Son los únicos textos que no se pueden deducir de la pantalla. |
| UI-16 | 2026-12-31 | Una campana reúne lo de todas las herencias. El número cuenta solo lo que espera una decisión; las novedades, sin decisión pendiente, muestran un punto. | Que se vea lo que hace falta hacer sin crear urgencia. |
| UI-17 | 2026-12-31 | La campana usa los mismos servicios que las pantallas y no guarda avisos: se calculan al pedirlos. Solo se guarda hasta cuándo se han visto las novedades. | Nadie se entera por ella de una alegación reservada ni de unas preferencias, y un aviso resuelto desaparece solo. |
| UI-18 | 2026-12-31 | Son novedad los últimos 15 cambios de otras personas en 30 días, desde que cada una entró. De cada alegación, solo su último paso. | Las listas largas no se leen; el historial completo está en Actividad. |
| UI-19 | 2026-12-31 | La campana cuenta como pendiente decir si se compartiría un bien. Revisar la aportación es solo novedad. | Es voluntario y no consta quién lo ha mirado: quedaría pendiente aunque se decida no cambiarla. |
| UI-20 | 2026-12-31 | El pie solo enlaza la privacidad y las condiciones de uso. Se quita la frase sobre el asesoramiento, que sigue en las condiciones. | Lo pidió Antonio: es un proyecto personal y se repetía en cada pantalla. |
| UI-21 | 2026-12-31 | Cabecera y menú forman una pieza oscura y la página es una hoja clara sobre ella; el módulo abierto se une a la hoja. El recorrido de fases va en la cabecera, siempre visible, y cada fase alcanzada lleva a su módulo. Donde no cabe, se resume junto al nombre de la herencia. | La cabecera estaba vacía y las fases solo se veían en el resumen, sin relación con el menú. |
| UI-22 | 2026-12-31 | El nombre de la herencia, arriba del menú, permite pasar a otra. Los tres grupos de módulos se quitan en UI-25. | Muchas personas participan en más de una. |
| UI-23 | 2026-12-31 | El resumen enseña el patrimonio en una rueda: cada tramo es un bien y lleva a su ficha. El dibujo es para el ratón; la lista de al lado da lo mismo con teclado y lector de pantalla. | Se entiende de un vistazo qué hay y cuánto pesa cada cosa. |
| UI-24 | 2026-12-31 | Un buscador, también con Ctrl o Cmd y K, lleva a secciones, bienes, personas y alegaciones. Usa las mismas consultas que las pantallas. | No puede enseñar nada que esa persona no vea ya. |
| UI-25 | 2026-12-31 | El menú tiene como mucho seis módulos: Resumen, Inventario, Preferencias, Reparto, Alegaciones y Mensajes. Lo demás son secciones dentro de ellos (Actividad en Resumen; Deudas, Documentos, Testamento y Cierre en Inventario; Acuerdo, Intercambios, Reunión y Simulador en Reparto). Las direcciones no cambian. Mientras no hay propuesta, el módulo Reparto se llama Simulador. | Antonio vio demasiadas pestañas para una función tan concreta. |
| UI-26 | 2026-12-31 | Si la sección abierta ya da nombre a la pantalla, el título no se repite a la vista, pero sigue ahí para los lectores de pantalla. Todas las páginas comparten ancho máximo y márgenes. | Evita decirlo dos veces y deja la página alineada con la cabecera y el menú. |
| UI-27 | 2026-12-31 | La «puesta en común» se llama «reunión» en la app y en los correos, y la «voluntad», «testamento». | Son las palabras habituales, y más formales. |
| UI-28 | 2026-12-31 | Sin sesión, «/» es una página de inicio con qué hace Coherencia, y enlaces al registro (`/registro`) y a la entrada. No menciona la demo: Antonio la facilita a quien se la pide. Con sesión, «/» son sus herencias. | Lo pidió Antonio: lo primero que se vea no debe ser la herramienta, y una demo abierta gastaría recursos sin necesidad. |
| UI-29 | 2026-12-31 | Una sola rueda explica las cinco fases con el caso A de la especificación, y al final se puede usar. Las cuentas son las del simulador, en el navegador. | Se entiende viendo el mismo ejemplo del README y de la demo, sin capturas que haya que rehacer. |
| UI-30 | 2026-12-31 | La página de inicio se enseña sin esperar a la API. El navegador anota si la última vez había sesión, sin decir de quién, para no enseñarla a quien ya ha entrado. | En el alojamiento gratuito, el primer arranque de la API puede tardar. |
| UI-31 | 2026-12-31 | Los textos evitan el lenguaje de contabilidad y de rechazo. Los niveles «Me da igual» y «No lo quiero» de la especificación se muestran como «Sin preferencia» y «Prefiero no recibirlo». Su significado no cambia. | Antonio pidió más tacto: detrás de cada herencia hay una persona fallecida. |

## Alegaciones y acuerdos

Circuito único para todas las fases, desde el inventario hasta la aceptación. Lo pidió Antonio el 2026-12-31: garantista y por escrito, pensando en hermanos enemistados. Antonio eligió AL-1 el mismo día.

| N.º | Fecha | Decisión | Motivo |
|---|---|---|---|
| AL-1 | 2026-12-31 | Una alegación empieza reservada a su autor (con quien le representa o a quien representa) y a quien coordina. Se abre a todas las personas afectadas si se acepta, si se pide un acuerdo o si lo deciden su autor o quien coordina. Antes de escribir se dice quién la leerá. | Nadie se entera de un conflicto que no le afecta, y nadie se queda sin saber algo que cambia lo de todos. |
| AL-2 | 2026-12-31 | Personas afectadas son las que tienen cuota en las herencias de que se trata, sus representantes y quienes observan. | No se revela nada de una herencia a quien no puede verla. |
| AL-3 | 2026-12-31 | Una vez abierta, no se vuelve a reservar. Se abren el texto y los documentos. Los mensajes anteriores siguen reservados, y a los demás se les dice que existieron. | Quien escribió en reserva contaba con ello, pero ocultar que hubo conversación sería peor. |
| AL-4 | 2026-12-31 | Un acuerdo necesita el sí de todas las personas afectadas. No responder nunca cuenta como un sí. Quien lo pide consta como conforme. | Consulta legal, punto 18. |
| AL-5 | 2026-12-31 | Hasta que se cierra, cada persona ve solo su respuesta. Quien coordina ve quién ha respondido, no qué. Al cerrarse, todas ven todo. Las respuestas no se cambian. | Evita presiones y deja claro qué dijo cada una. |
| AL-6 | 2026-12-31 | Si faltan respuestas, solo se puede cerrar sin acuerdo cuando vence el plazo. | Hacerlo antes revelaría que alguien ha dicho que no. |
| AL-7 | 2026-12-31 | Tras la respuesta de quien coordina, el autor dice si está conforme con esa respuesta concreta. Si no lo está, vuelve a abrirse y puede pedir un acuerdo. También puede pedirlo si pasan 7 días sin respuesta. | Quien coordina no puede dejar un asunto en silencio. |
| AL-8 | 2026-12-31 | Si quien coordina hereda en lo que se discute, no puede cerrarlo por su cuenta: hace falta la conformidad del autor, la del árbitro (si está abierta) o un acuerdo. | Sección 2 de la especificación, aplicada a todas las fases. |
| AL-9 | 2026-12-31 | Si un acuerdo no sale, quien coordina puede proponer otro, responder o dejar constancia del desacuerdo y seguir. | Una sola persona no debe bloquear el proceso sin fin, y conserva sus derechos fuera de la app. |
| AL-10 | 2026-12-31 | No se pasa de fase con alegaciones sin responder, acuerdos abiertos o cambios aceptados sin hacer. Una respuesta que espera la conformidad de su autor no bloquea, salvo en el caso de AL-8. | Callar no puede parar a los demás. |
| AL-11 | 2026-12-31 | Aceptar no cambia el dato por sí solo: quien coordina lo cambia en su sitio y cuenta aquí qué ha hecho. En un valor, se guarda la cifra que quedó. | Es lo más simple y permite comprobar el cambio. |
| AL-12 | 2026-12-31 | La base de datos impide borrar o reescribir la historia. Borrar datos personales por obligación legal necesitará un procedimiento propio, todavía por hacer. | Es lo que da valor a la trazabilidad. |
| AL-13 | 2026-12-31 | El registro de actividad y los correos no llevan el contenido, y los de una alegación reservada solo los recibe quien puede verla. | Decisión 20 y sección 6. |
| AL-14 | 2026-12-31 | Cada persona descarga en PDF la historia que puede ver. Indica que estar conforme no supone aceptar la herencia y que las propuestas son confidenciales. | Consulta legal, puntos 9, 12 y 18. |
| AL-15 | 2026-12-31 | Se pide no escribir preferencias en una alegación, pero no se puede impedir. | Es texto libre. |

## Mensajes

Lo pidió Antonio el 2026-12-31, tanto individuales como en grupo. Eligió MS-1 el mismo día.

| N.º | Fecha | Decisión | Motivo |
|---|---|---|---|
| MS-1 | 2026-12-31 | Una conversación individual solo la leen sus dos personas. Quien coordina y quien observa ni la leen ni saben que existe: no deja evento en el registro. | Decisión de Antonio. Quien coordina suele heredar también. |
| MS-2 | 2026-12-31 | Hay un grupo por herencia, con todas las personas que pueden verla, y no se crean otros. Antes de escribir se dice quién lo lee. | Un grupo sin alguien de la familia sería decidir a escondidas. Con varias herencias, no se revela nada a quien no hereda en ellas. |
| MS-3 | 2026-12-31 | Un mensaje no cuenta como aceptación, acuerdo ni alegación. Uno propio se puede llevar al formulario de alegación, que se revisa y se envía aparte. | Lo que tiene efecto sigue un único circuito, con sus garantías. |
| MS-4 | 2026-12-31 | Los mensajes no se cambian ni se borran, tampoco al eliminar la cuenta. La base de datos lo impide, salvo al borrar el proceso entero (CU-4). Cada persona puede descargar en PDF las conversaciones que lee. | Antonio pidió dejar todo por escrito. La otra persona también los recibió. |
| MS-5 | 2026-12-31 | Se puede silenciar cualquier conversación y bloquear una individual. Bloqueada, ninguna de las dos puede escribir, y la otra persona lo ve. Un grupo no se puede bloquear. | La usarán personas enemistadas. Bloquear en una sola dirección permitiría escribir sin dejar contestar. |
| MS-6 | 2026-12-31 | Quien observa lee los grupos, pero no escribe ni recibe individuales. | Su papel es de solo lectura (sección 2). |
| MS-7 | 2026-12-31 | No se muestra si un mensaje se ha leído ni si alguien está conectado. | Evita presiones, como UI-5. |
| MS-8 | 2026-12-31 | Un correo por conversación hasta que se lea, y nunca dos en 30 minutos. No dice quién ha escrito ni qué. Como máximo, 30 mensajes por persona cada 10 minutos. | Avisar sin agobiar, y frenar a quien escriba sin parar. |
| MS-9 | 2026-12-31 | Los mensajes nuevos se piden cada 10 segundos en la conversación abierta y cada minuto en el menú. Se para con la pestaña oculta o tras 5 minutos sin uso. | Funciona en Vercel y Neon gratis. Neon incluye 100 horas de cálculo al mes y solo se suspende tras 5 minutos sin consultas, así que preguntar siempre las gastaría. |
| MS-10 | 2026-12-31 | Se escribe desde que se abre el inventario hasta que termina el proceso, también en pausa. Después solo se lee. | En borrador solo entra quien coordina. |
| MS-11 | 2026-12-31 | En la fase de preferencias se pide no contar lo elegido, pero no se puede impedir. | Es texto libre, como AL-15. |
| MS-12 | 2026-12-31 | La campana dice cuántos mensajes hay sin leer en cada herencia, sin decir de quién, y con un punto, no con el número de decisiones. Las silenciadas no cuentan. | Un mensaje no espera una decisión (UI-16). |

## Documento final en PDF

Con prefijo propio, como las pantallas. Conectado a la API en el Hito 6 (CI-11).

| N.º | Fecha | Decisión | Motivo |
|---|---|---|---|
| PDF-1 | 2026-12-31 | El documento no lleva espacio para firmas. | Firmado, podría valer como reparto privado (punto 12 de las respuestas legales). Es una base para formalizarlo. |
| PDF-2 | 2026-12-31 | Con «acuerdo de todos» no se genera si falta una aceptación. Con las demás reglas indica quién decide y quién ha alegado, sin el motivo. | Alegar no puede ocultar que alguien no está conforme (punto 22). |
| PDF-3 | 2026-12-31 | La regla de cierre se indica por herencia. | Una mayoría en una herencia no decide sobre otra (punto 22). |
| PDF-4 | 2026-12-31 | Sin acuerdo, un punto solo figura como acordado si todos lo han confirmado expresamente. De los pendientes se dice cuántas personas están conformes, no quiénes ni qué se propuso. | El silencio no es aceptación, y las propuestas de una negociación son confidenciales (punto 18). Con dos personas se puede deducir. |
| PDF-5 | 2026-12-31 | El documento sin acuerdo no sirve como prueba de haber negociado antes de un juicio. | Ese documento es distinto: lo firman todos y no lleva propuestas (punto 18). Está por hacer. |
| PDF-6 | 2026-12-31 | La foto y el plano del Catastro se enlazan a la Sede. Las fotos son de la familia. | Su licencia no permite copiarlos (punto 21). |
| PDF-7 | 2026-12-31 | Los avisos finales salen de los datos: valores antiguos, representantes, deudas, excesos por herencia o ventas previstas. | Ayudan a quien lo formaliza sin interpretar el testamento ni calcular impuestos. |
| PDF-8 | 2026-12-31 | Las partes de un bien compartido son fracciones, y la hipoteca de un legado cuenta como deuda de la herencia salvo `pagaCarga`. | Sigue al motor 0.2.0 (ML-2 y MC-6). Con las cuentas antiguas, el documento rechazaría esos repartos. |

## Cuenta de usuario

| N.º | Fecha | Decisión | Motivo |
|---|---|---|---|
| CU-1 | 2026-12-31 | Sin contraseña. La sesión se mantiene en el dispositivo y se cierra tras 90 días sin uso. En uno compartido, al cerrar el navegador o a las 12 horas. | Decisión de Antonio, salvo los plazos. |
| CU-2 | 2026-12-31 | De cada sesión se guarda el navegador y el sistema, no la IP. | Basta para reconocerla. |
| CU-3 | 2026-12-31 | Quien elimina su cuenta conserva en las herencias compartidas su nombre, su cuota, sus alegaciones y sus mensajes (MS-4). Se borran el acceso, el correo, los comentarios, los motivos privados y las preferencias que la propuesta no use. | Decisión de Antonio. Art. 17.3.e del RGPD: los demás pueden necesitar ese registro. |
| CU-4 | 2026-12-31 | Una herencia en la que nadie más ha entrado se borra entera, con su registro y sus archivos. Los disparadores solo lo permiten a `BorradoService`, para ese proceso y dentro de su transacción. | Completa AL-12. Servirá para borrar expedientes cerrados al vencer su plazo (Hito 6). |
| CU-5 | 2026-12-31 | Quien coordina con más personas dentro tiene que pasar antes la coordinación, y la otra persona aceptarla. No puede recibirla quien representa a alguien. | Nadie queda bloqueado, y nadie coordina sin quererlo. |
| CU-6 | 2026-12-31 | Quien recibe la coordinación no lee las alegaciones reservadas ni los mensajes reservados anteriores. No se puede pasar mientras haya alguna reservada sin terminar. | Quien escribió en reserva contaba con otra persona (AL-1). |
| CU-7 | 2026-12-31 | Si quien coordina hereda, desde que hay preferencias solo puede pasar la coordinación a alguien que también herede. | Se prometió que nadie las leería (VP-1). |
| CU-8 | 2026-12-31 | El cambio de correo se confirma desde el nuevo, y el anterior puede deshacerlo durante 7 días. Mientras tanto, la cuenta no se puede eliminar. | El correo es la única llave: sin esto, una sesión olvidada bastaría para quedarse con la cuenta. |
| CU-9 | 2026-12-31 | Eliminar la cuenta se confirma desde el correo. | No se puede deshacer. |
| CU-10 | 2026-12-31 | El nombre se corrige también en las herencias, y queda en el registro. No puede coincidir con el de otra persona de la misma herencia. | Derecho de rectificación, sin confundir quién dijo qué. |
| CU-11 | 2026-12-31 | La descarga es un JSON con lo que la persona aportó, sin datos de los demás. De los documentos lleva solo el nombre. | Arts. 15 y 20 del RGPD. |
| CU-12 | 2026-12-31 | El responsable se indica al compilar la web (`VITE_RESPONSABLE`). Se le escribe desde el formulario de contacto (AD-10): su correo no aparece en la web ni como remitente. | El repositorio es público, y así es más difícil atacar la cuenta administradora. |
| CU-13 | 2026-12-31 | Cada persona puede poner una foto suya, voluntaria. La ven solo quienes comparten una herencia con ella. Se guarda recortada a 480 px, sin los metadatos del archivo, entra en la descarga de datos y se borra con la cuenta. Sin foto, sus iniciales. | En un reparto entre familiares, reconocer una cara es más rápido que leer un nombre. |

## Motor: cambios por la ley

Con prefijo propio para no chocar con otros hilos. Aplican las respuestas legales del 30 de diciembre de 2026, dadas por Claude con fuentes públicas y pendientes de un profesional. Los casos A, B y C no cambian.

| N.º | Fecha | Decisión | Motivo |
|---|---|---|---|
| ML-1 | 2026-12-30 | Un bien asignado por condición va además de la cuota si no se indica nada, y el resultado avisa de que falta confirmarlo. Lo que asigna quien coordina debe indicar `aparte: false`. | Art. 1037 CC. Antes se descontaba de la parte. |
| ML-2 | 2026-12-30 | La hipoteca de un legado aparte la paga la herencia, salvo `pagaCarga`. Un usufructo o una servidumbre (`gravamenCent`) sí van con el bien. | Art. 867 CC. Antes la hipoteca salía con el legado. |
| ML-3 | 2026-12-30 | Una donación indica su valor de hoy, los donantes y si hubo dispensa, siempre de forma expresa. Con dos donantes cuenta la mitad en cada herencia. Con dispensa no se descuenta, y se avisa de que cuenta para las legítimas. | Arts. 1035, 1036, 1045 y 1046 CC. |
| ML-4 | 2026-12-30 | Si la donación supera la parte, el motor se sigue deteniendo (decisión 9) y explica las dos salidas: conservar el exceso o compensarlo. | Hay criterios opuestos. |
| ML-5 | 2026-12-30 | Solo se compensa entre personas que heredan en las mismas herencias. Lo demás se paga aparte y cuenta para la aportación máxima. | Resolución BOE-A-2021-17944. Antes, el dinero de una herencia podía pagar a quien no heredaba en ella. |
| ML-6 | 2026-12-30 | `dineroConjunto` solo une herencias con los mismos herederos. | El mismo motivo. |
| ML-7 | 2026-12-30 | Primero se busca un reparto que cuadre en cada herencia, aunque el conjunto satisfaga más. Si el conjunto mejora a la persona menos satisfecha, se avisa a quien coordina y se puede elegir con `preferirConjunto`. | Compensar puede tener impuestos (consulta V1149-26). Decidir cuánto vale evitarlos es de la familia. |
| ML-8 | 2026-12-30 | Con tres o más herencias, dos personas solo compensan entre sí si heredan exactamente en las mismas. | Es la opción prudente. Puede descartar algún reparto válido, nunca aceptar uno dudoso. |
| ML-9 | 2026-12-30 | Se avisa si existe otro reparto con menos aportaciones. | Un exceso que se podía evitar puede tributar (art. 7.2.B de la Ley del ITP). |

## Motor: compartir un bien

| N.º | Fecha | Decisión | Motivo |
|---|---|---|---|
| MC-1 | 2026-12-30 | Compartir un bien es voluntario, y el motor lo ofrece como opción aparte: nunca cambia el reparto por su cuenta. | Antonio lo pidió con dudas y aprobó que fuera voluntario. Dentro del cálculo saldría demasiado a menudo, porque medio bien para cada persona casi siempre sube el mínimo. |
| MC-2 | 2026-12-30 | Lo comparten todas las personas que aceptaron, a partes iguales. | Dejar fuera a una exigiría explicar por qué. Otras fracciones se pueden acordar a mano. |
| MC-3 | 2026-12-30 | Solo se ofrece si mejora a la persona menos satisfecha, y de un bien en un bien. | Compartir lo menos posible: suele traer conflictos por uso, gastos y venta. |
| MC-4 | 2026-12-30 | Si no se ofrece, no se explica. | Decir que alguien quería compartir y otra persona no revelaría preferencias. |
| MC-5 | 2026-12-30 | Dejar un bien en copropiedad ya no aparece entre las salidas cuando no hay solución. | No debe servir para cuadrar cuentas. |
| MC-6 | 2026-12-30 | Las partes son fracciones, no porcentajes enteros. | Entre tres hermanos, 1/3 no es 33 %. |

## Propuesta (Hito 5)

| N.º | Fecha | Decisión | Motivo |
|---|---|---|---|
| PR-1 | 2026-12-31 | Lo que nadie quiere se propone para la venta sin que nadie lo decida. Quien coordina puede donarlo o asignarlo, con motivo, y deshacerlo. Si una condición impide venderlo, hay que decidir antes de calcular. | Pedido por Antonio. |
| PR-2 | 2026-12-31 | Hay un solo borrador por proceso. Al publicar recibe número y la base de datos impide cambiarlo. Se puede publicar otra versión sin límite, y las anteriores se siguen viendo. | Trazabilidad, y con unanimidad se itera hasta el acuerdo. |
| PR-3 | 2026-12-31 | Sustituida por CI-4: publicar abre el plazo para alegar. | Hasta el Hito 6 no había más fases. |
| PR-4 | 2026-12-31 | Solo se publica un reparto calculado con los datos actuales y que respeta límites y condiciones. Si se ajustó a mano, con un motivo que leen todas las personas. | Evita publicar algo que ya no vale. |
| PR-5 | 2026-12-31 | Quien coordina y hereda no recibe encaje, límites, explicaciones ajenas ni quién podría compartir. Tampoco puede mover bienes. | Al probar cambios descubriría los límites de los demás, y tiene interés en el resultado. |
| PR-6 | 2026-12-31 | Si no hay reparto, quien coordina sin heredar ve cuánto falta. Si hereda, solo sabe que no lo hay y qué se podría vender. | La cantidad que falta sale de los límites ajenos. |
| PR-7 | 2026-12-31 | Se puede pedir a todas las personas que revisen su aportación. Cada una puede subir la suya o dejarla igual; al contestar deja de preguntársele, y nadie más sabe si ha contestado ni quién la cambia. | Preguntar solo a una revelaría su límite. |
| PR-8 | 2026-12-31 | Para que haya reparto se puede vender un bien que alguien quiere, pero no asignarlo. | Asignarlo a dedo se saltaría el cálculo. |
| PR-9 | 2026-12-31 | Compartir un bien exige el sí de cada persona, y vale solo para esa versión del inventario. Con un no se descarta, sin decir de quién es. | Compartir es voluntario (MC-1) y nadie debe sentirse señalado. |
| PR-10 | 2026-12-31 | El mínimo del grupo solo se enseña con tres personas o más. | Con dos, es el dato de la otra. |
| PR-11 | 2026-12-31 | Los motivos compartidos se enseñan con la propuesta a quienes heredan, los representan o coordinan, y no a quien observa. | Tabla de la sección 6. |
| PR-12 | 2026-12-31 | Al reabrir el inventario se borra el borrador. Lo publicado se conserva y deja de ser vigente. | El borrador se calculó con otros datos. |
| PR-13 | 2026-12-31 | El resultado del motor se guarda como JSON, en lugar de las tablas Asignacion y Saldo. | Es inmutable y se lee siempre entero. |
| PR-14 | 2026-12-31 | El cálculo se corta a los 10 segundos y se avisa si no se ha podido demostrar que sea el mejor. | Ocupa el servidor mientras trabaja. |

## Acuerdo y cierre (Hito 6)

| N.º | Fecha | Decisión | Motivo |
|---|---|---|---|
| CI-1 | 2026-12-31 | La regla de cierre se elige por herencia, en Borrador o Inventario, y la ven todas las personas. Solo se ofrecen las que valen para su territorio y su testamento. | Punto 22 de las respuestas legales y decisión 28. Cambiarla con una propuesta delante decidiría el resultado. |
| CI-2 | 2026-12-31 | Con cualquier regla que no sea el acuerdo de todos, para cerrar hace falta que hayan respondido todas las personas o que haya vencido el plazo, y que quien decide confirme el resultado por escrito. Nunca se cierra con alegaciones pendientes. | Nadie puede quedarse sin ser escuchado. El silencio nunca cuenta como un sí. |
| CI-3 | 2026-12-31 | Se puede marcar a quien no tiene cuota pero debe estar de acuerdo, como el viudo. Ve su herencia, confirma el inventario, alega y responde, pero no da preferencias. | Punto 8. No recibe bienes en el cálculo, así que sus preferencias no cambiarían nada. |
| CI-4 | 2026-12-31 | Cada versión publicada abre 10 días para alegar y anula las respuestas anteriores. Quien coordina puede pedir la aceptación antes; mientras se acepta también se puede alegar. | Esperar diez días cuando nadie va a alegar no protege a nadie. |
| CI-5 | 2026-12-31 | Mientras se responde, cada persona ve cuántas han aceptado, no quiénes. Quien coordina sí lo ve. Al cerrar lo ven todas. | Evita la presión. Con dos personas se puede deducir. |
| CI-6 | 2026-12-31 | Se puede cambiar de respuesta hasta el cierre, y todas quedan guardadas. Aceptar pide una confirmación con tres avisos: no es una firma, no es aceptar la herencia y conviene mirar las deudas. | Aceptar no debe hacerse sin saber qué supone. |
| CI-7 | 2026-12-31 | Alegar desde la respuesta crea una alegación del circuito común y permite señalar en qué sí se está de acuerdo. Quien coordina ve esos puntos solo como totales en el documento sin acuerdo. | El documento sin acuerdo necesita conformidades expresas (PDF-4). |
| CI-8 | 2026-12-31 | Un intercambio solo lo conocen las dos personas hasta que ambas aceptan. Un «no» no se registra en la actividad. Quien coordina incorpora todos los acordados a la vez, sin elegir, y caducan con cada versión. | Rechazar un cambio no debe señalar a nadie, y quien coordina puede ser parte interesada. |
| CI-9 | 2026-12-31 | Se puede pausar o terminar sin acuerdo desde Inventario en adelante, con un motivo que leen todas las personas, y retomarlo donde estaba. Cerrado es definitivo. | Terminar sin acuerdo no debe hacer perder lo hecho. |
| CI-10 | 2026-12-31 | En intercambios y en la puesta en común se puede superar lo que alguien dijo que aportaría o dar un bien que no quería, sin avisar a los demás. Solo esa persona lo lee en su explicación. Las condiciones del testamento no se pueden saltar. | Impedirlo o avisar descubriría límites y preferencias. Cada persona decide después si acepta. |
| CI-11 | 2026-12-31 | El PDF final se genera al cerrar, y si algo no cuadra no se cierra. Solo lo descarga quien ve todas las herencias del proceso. | Lleva los bienes de todas ellas. |
| CI-12 | 2026-12-31 | La puesta en común la convoca quien coordina, aunque herede: allí solo hay bienes y dinero. No propone como tema los bienes que se podrían compartir. | Mover bienes ahí no enseña límites, a diferencia del taller (PR-5). Que alguien aceptaría compartir es una preferencia privada. |
| CI-13 | 2026-12-31 | El resumen de la puesta en común no se puede cambiar y lo leen todas las personas, también quien no asistió. | Pedido por Antonio: queda por escrito y no asistir no quita derechos. |
| CI-14 | 2026-12-31 | Un reparto cerrado se guarda 12 meses por defecto. Quien coordina elige otro plazo (6 meses, 2 o 5 años) o guardarlo siempre, al crearlo o en cualquier momento. Todas las personas ven el plazo. | Decisión de Antonio. |
| PU-1 | 2026-12-31 | Solo caduca lo cerrado, contando desde el cierre. En pausa, sin acuerdo o a medias no se borra nada solo. | Antonio habló de expedientes cerrados. Un reparto sin acuerdo puede retomarse o hacer falta en un juicio. |
| PU-2 | 2026-12-31 | Cuatro correos a todas las personas, con la fecha: a falta de 60, 30, 7 y 1 días. Uno más cuando ya se ha borrado. | Antonio pidió varios avisos. Dos meses dan tiempo a descargar o a pedir que se amplíe. |
| PU-3 | 2026-12-31 | Un aviso que no ha salido no cuenta, y no se borra nada sin los cuatro. Si la tarea diaria estuvo parada, la fecha se retrasa. | El borrado no se puede deshacer: ante la duda, se espera. |
| PU-4 | 2026-12-31 | Cambiar el plazo después del cierre reinicia los avisos y deja siempre al menos 60 días. Consta en la actividad y se avisa por correo a los demás. | Acortarlo no puede servir para hacer desaparecer un acuerdo. |
| PU-5 | 2026-12-31 | `GET /api/tareas/diarias` revisa los plazos. La llama el programador del alojamiento con `CRON_SECRET`; sin ese secreto configurado, no la puede lanzar nadie. | En el alojamiento gratuito no hay un proceso siempre encendido. |
| PU-6 | 2026-12-31 | `pnpm seed` crea la familia Vidal a través de la propia API, con correos de `vidal.example`. Repetirlo sustituye solo lo que coordina esa familia, y únicamente funciona con una base de datos local. | Los datos cumplen las mismas reglas que un caso real, y no puede tocar datos de verdad. |
| PU-7 | 2026-12-31 | Los correos llevan el enlace como botón y el mismo texto sin formato. No cargan imágenes ni registran si se abren. | Se entienden mejor sin perder privacidad. |

## Simulador

Lo pidió Antonio el 2026-12-31: ir colocando los bienes en la rueda y ver al momento cuánto le toca a cada persona.

| N.º | Fecha | Decisión | Motivo |
|---|---|---|---|
| SI-1 | 2026-12-31 | Lo usan todas las personas del proceso, desde que se abre el inventario hasta el cierre. Con varias herencias, cada una simula solo las que ve. | Sale de datos que ya tienen delante. |
| SI-2 | 2026-12-31 | La simulación se hace en el navegador: no se envía, no se guarda y se borra al recargar o salir. | Saber qué prueba alguien daría pistas de lo que quiere. |
| SI-3 | 2026-12-31 | No usa preferencias, límites de aportación ni lo que se ha decidido sobre lo que nadie quiere, y no avisa de que falten. No se puede llevar a la propuesta. | No debe servir para saltarse PR-5 ni PR-6. |
| SI-4 | 2026-12-31 | Las cuentas las hace el motor (`simular.ts`), con las condiciones, las deudas y las donaciones, y un test las compara con las del reparto definitivo. | Dos cálculos distintos acabarían dando dos resultados. |
| SI-5 | 2026-12-31 | «Completar por valor» coloca lo que falta para que se aporte el menor dinero posible y, después, para que cada persona reciba una proporción parecida de bienes. Es una aproximación. | Mira solo el valor, no lo que quiere cada persona: el reparto lo calcula la propuesta. |
| SI-6 | 2026-12-31 | Se puede probar a vender un bien, pero no a compartirlo ni a donarlo. Al partir de la propuesta, lo compartido y lo donado queda por repartir. | Compartir es voluntario (MC-1), y donar cambia la parte de todas las personas. |

## Seguridad

| N.º | Fecha | Decisión | Motivo |
|---|---|---|---|
| SE-1 | 2026-12-31 | Nombres, correos, textos, importes, direcciones, coordenadas, preferencias, mensajes, propuestas y acuerdos se guardan cifrados (AES-256-GCM), y también las fotos, incluidas las de perfil, y los documentos. Cifra la API, antes de que el dato llegue a la base de datos. | Pedido por Antonio. El cifrado de disco del alojamiento no protege si alguien consigue una copia o la contraseña de la base de datos. |
| SE-2 | 2026-12-31 | Quedan sin cifrar los identificadores, las fechas, los estados, las cuotas y el tipo de cada evento. Cada campo del esquema está clasificado en `src/cifrado/campos.ts`, y un test falla si aparece uno sin clasificar. | La base de datos los necesita para ordenar y relacionar. Una copia deja ver que hay un reparto y en qué fase está, no de quién ni de qué. |
| SE-3 | 2026-12-31 | Los datos se cifran con una clave guardada en la base de datos, que a su vez solo se abre con `CLAVE_MAESTRA`, guardada fuera. | Hacen falta las dos cosas para leer algo. Cambiar la maestra no obliga a volver a cifrarlo todo. |
| SE-4 | 2026-12-31 | Cada valor cifrado está ligado a su campo, y cada archivo, a su nombre. | Quien altere la base de datos no puede cambiar un dato por otro de otro campo sin que se note. |
| SE-5 | 2026-12-31 | El mismo correo da siempre el mismo cifrado. Los demás datos, uno distinto cada vez y con la longitud redondeada. | Hay que poder buscar a quien entra. A cambio, una copia deja ver qué invitaciones son de la misma persona. |
| SE-6 | 2026-12-31 | Las comprobaciones de importes y puntos que hacía la base de datos las hacen los esquemas de `packages/comun`. | La base de datos ya no puede leerlos. |
| SE-7 | 2026-12-31 | Una base de datos con datos sin cifrar no se convierte: la migración se detiene y pide vaciarla. | Todavía no hay datos reales, y así no queda ninguna copia legible. |
| SE-8 | 2026-12-31 | Hay límites de peticiones, por conexión y por cuenta, y topes por reparto: 20 herencias, 60 personas, 500 bienes, 300 deudas, 300 condiciones y 300 MB. | Dificulta probar claves, enviar correos en masa y agotar un alojamiento gratuito. Ninguna familia debería notarlos. |
| SE-9 | 2026-12-31 | Un cambio de correo se confirma con la sesión de quien lo pidió. Completa CU-8. | El enlace solo no debe bastar. |
| SE-10 | 2026-12-31 | Quien vuelve a entrar en un reparto que dejó no lee lo reservado de antes. | Entretanto, su sitio pudo ocuparlo otra persona. |
| SE-11 | 2026-12-31 | Quien hereda con su propia cuenta no puede recibir un representante, ni al revés. | Cada persona responde por una sola vía. |
| SE-12 | 2026-12-31 | Fuera de local, la API no arranca sin https, sin `CLAVE_MAESTRA`, con un `CRON_SECRET` corto o con una conexión a la base de datos sin verificar. | Un descuido al publicar no debe pasar inadvertido. |
| SE-13 | 2026-12-31 | Solo se admiten fotos en formatos de imagen corrientes, que se vuelven a generar al subirlas. SVG, no. | Un SVG puede llevar código. |
| SE-14 | 2026-12-31 | La web solo ejecuta su propio código y solo se conecta a su propio servidor. Las cabeceras están en `vercel.json`, y el recorrido en el navegador las usa. | Aunque alguien colara un texto malicioso, no podría ejecutarse ni enviar datos fuera. |

## Registro y administración

Lo pidió Antonio el 2026-12-31: registro solo por invitación, por ahora, y un panel de administración.

| N.º | Fecha | Decisión | Motivo |
|---|---|---|---|
| AD-1 | 2026-12-31 | Crean una cuenta los correos autorizados desde el panel, las personas con una invitación pendiente a una herencia y quien administra. `REGISTRO=abierto` lo abre a cualquiera. | Quien coordina tiene que poder invitar sin pedir permiso para cada heredero. |
| AD-2 | 2026-12-31 | Al pedir un enlace, la pantalla es la misma tenga o no acceso ese correo, y siempre ofrece solicitar una invitación. Que no lo tiene se dice solo en un correo a esa dirección, como mucho uno al día. | Decirlo en la pantalla dejaría averiguar quién participa en un reparto. |
| AD-3 | 2026-12-31 | El permiso se comprueba al pedir el enlace y al usarlo, y se borra al crear la cuenta. Quien la elimina necesita otra invitación. | Retirarlo debe tener efecto inmediato, y no se guardan correos que ya no hacen falta. |
| AD-4 | 2026-12-31 | Quién administra se indica en `ADMINISTRADORES`, en la configuración del servidor. No se puede conceder desde la app, y una cuenta de administración no se puede suspender, eliminar ni cambiar de correo desde ella. | Ni un fallo de la app ni quien entre en la base de datos puede crear administradores. |
| AD-5 | 2026-12-31 | Para abrir el panel hay que confirmarlo con un enlace al correo. Vale una hora y solo para esa sesión. A quien no administra se le responde que la página no existe. | Las sesiones duran 90 días: una olvidada en un dispositivo no debe bastar. |
| AD-6 | 2026-12-31 | El panel enseña cuentas, permisos, invitaciones y en cuántas herencias está cada persona, nunca su nombre ni su contenido. | Es privado de cada familia. |
| AD-7 | 2026-12-31 | Se puede suspender y reactivar una cuenta, cerrar sus sesiones, impedir que cree herencias y eliminarla. Eliminarla sigue las reglas de CU: si coordina una herencia compartida, antes tiene que pasarla. A la persona se le avisa por correo si se suspende, se reactiva o se elimina. | Nadie debe perder un reparto por una decisión de la administración. |
| AD-8 | 2026-12-31 | Cada apertura del panel y cada cambio quedan en `registro_admin`, que la base de datos no deja modificar. Solo guarda identificadores: si la cuenta se elimina, deja de saberse de quién era. | Constancia sin conservar datos de quien se ha ido. |
| AD-9 | 2026-12-31 | A la demostración solo se entra con un enlace creado en el panel. Vale 30 días, sirve varias veces y se puede anular. Se guarda cifrado, para poder copiarlo otra vez. | Pedido por Antonio: la da él a quien se lo pide, para evitar un uso innecesario. |
| AD-10 | 2026-12-31 | Para escribir al responsable hay un formulario en `/contacto`. Su correo (`CONTACTO`) solo está en el servidor: no aparece en la web, en las respuestas de la API ni en los correos a otras personas. El mensaje no se guarda. Como máximo, 5 por red y hora, y 50 al día entre todos. | Lo pidió Antonio, para dificultar ataques. El límite reserva los correos del plan gratuito para poder entrar. |
| AD-11 | 2026-12-31 | De momento los correos salen por Brevo sin autenticar el dominio: en los envíos a Gmail pone una dirección suya como remitente y en otros deja la nuestra, que de momento es el correo del responsable. La app fija la respuesta (`no-responder@`) y el identificador, donde Brevo dejaba el correo del responsable. Brevo registra aperturas y clics, y no deja quitarlo en el plan gratuito: se dice en la página de privacidad. | Antonio prefiere no tocar su dominio por ahora y acepta que su dirección se vea en algunos envíos. |

## Demo y publicación

| N.º | Fecha | Decisión | Motivo |
|---|---|---|---|
| DE-1 | 2026-12-31 | `/demo#enlace` crea una copia de la familia Vidal para cada visita, sin registro. Solo con un enlace que da Antonio; no se anuncia en ninguna parte. Se borra a las 24 horas, o a las 48 como muy tarde. | Lo que haga una visita no lo ve ni lo estropea otra, y Antonio quiere evitar un uso innecesario. |
| DE-2 | 2026-12-31 | La copia sale de `apps/api/demo/plantilla.json`, que escribe `pnpm demo:plantilla`. Se rehace cuando cambian el esquema o `familia.ts`. | Crear los repartos a través de la API tarda demasiado para hacer esperar. |
| DE-3 | 2026-12-31 | Dentro de la demo se cambia de personaje sin salir de la herencia. | El reparto se entiende al verlo desde dos lados. |
| DE-4 | 2026-12-31 | Desde la demo no sale ningún correo y no se suben archivos. Tampoco se cambia de correo ni se elimina la cuenta. | Cualquiera podría escribir el correo de otra persona. |
| DE-5 | 2026-12-31 | Como máximo 300 copias a la vez, 10 por red y hora, y restablecer no alarga las 24 horas. También 200 consultas al Catastro al día entre todas. | Caben en el plan gratuito, y el Catastro bloquea a quien le pide demasiado. |
| DE-6 | 2026-12-31 | La web y la API se publican juntas en Vercel, en Fráncfort. La base de datos y los archivos van en Neon, también en Fráncfort. | Alojamiento gratuito elegido por Antonio. |
| DE-7 | 2026-12-31 | Un archivo no puede pasar de 4 MB. Las fotos más grandes se reducen en el navegador. | Vercel no admite peticiones de más de 4,5 MB. |
| DE-8 | 2026-12-31 | Las cuentas normales no llevan ningún aviso sobre datos reales. | Lo decidió Antonio: se lo dice a quien invita. |
