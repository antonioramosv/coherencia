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
| 28 | 2026-12-31 | Al final, cada heredero acepta o alega. La regla de cierre se configura en cada proceso. | Decisión de Antonio. Las reglas concretas esperan a la consulta legal, y se construyen en el Hito 6. |
| 29 | 2026-12-31 | Con unanimidad, la propuesta se repite hasta que todos acepten, sin máximo de versiones. | Decisión de Antonio. Sustituye al máximo de 3 de la especificación. |
| 30 | 2026-12-31 | Fotos y documentos se descargan por la API, que comprueba el permiso cada vez, en lugar de con enlaces firmados. | Un enlace firmado se puede reenviar. Así, además, deja de funcionar al perder el acceso. |
| 31 | 2026-12-31 | Los archivos se guardan en una carpeta privada. El almacén compatible con S3 se añade al desplegar. | En local evita otro servicio. Falta decidir el alojamiento, y solo hay que cambiar una clase. |
| 32 | 2026-12-31 | El PDF se dibuja con PDFKit, no a partir de HTML. | No necesita un navegador en el servidor, y es accesible y fácil de instalar en Windows. |
| 33 | 2026-12-31 | El mapa es el del IGN y se sirve a través de la API. | El navegador no revela a terceros qué zona mira cada persona. |
| 34 | 2026-12-31 | La foto y el plano oficiales del Catastro no se guardan ni se muestran: se enlaza a su sede. Los datos y el contorno dibujado sobre el mapa citan la fuente. | Su licencia no permite difundir la información original (consulta legal, punto 21). |
| 35 | 2026-12-31 | Un aviso de «bien que falta» solo lo leen su autor y quien coordina. | Puede hablar de una herencia que otras personas no ven. |
| 36 | 2026-12-31 | Si cambia el valor, los bienes o las deudas, se borra la confirmación de quien ya había visto esa herencia. | Confirmó otra cosa. No basta con haber entrado alguna vez. |
| 37 | 2026-12-31 | Quien coordina no confirma el inventario, y quien representa confirma por su representado. | Quien coordina lo ha preparado. |
| 38 | 2026-12-31 | El motivo para seguir sin una confirmación se guarda con la versión congelada, no en el registro. | El registro no se puede borrar y el motivo puede contener datos personales. El registro sí indica que faltaban confirmaciones. |
| 39 | 2026-12-31 | Un bien de varias herencias se ve entero desde cualquiera de ellas, pero en el total solo cuenta la parte que corresponde. | No se puede enseñar medio piso, y así no se descubre nada de la otra herencia. |
| 40 | 2026-12-31 | El dinero se guarda como un bien de una sola herencia, sin cargas. | La especificación lo suma al dinero de su herencia. |
| 41 | 2026-12-31 | PAUSADO y SIN_ACUERDO llegan con el Hito 6. | Forman parte del cierre. |
| 42 | 2026-12-31 | El territorio es una lista obligatoria. Impedir el reparto fuera del derecho común y Galicia se añade con el Hito 4. | Consulta legal, punto 16. El inventario sirve en todos los territorios. |
| 43 | 2026-12-31 | De un bien ganancial se pide solo la parte de la persona fallecida. | Consulta legal, punto 6. Es la opción más simple: no hay que modelar el régimen matrimonial. |
| 44 | 2026-12-31 | Se avisa de los valores con más de un año. | Consulta legal, punto 7: conviene valorar todo en fechas cercanas. |
| 45 | 2026-12-31 | Las personas sin cuota cuyo acuerdo es necesario, como el viudo, llegan con el Hito 6. | Consulta legal, punto 8. Solo afecta a la aceptación. |
| 46 | 2026-12-31 | Cada herencia tiene también sus documentos, con la misma visibilidad que los de un bien. Un documento nuevo empieza reservado a quien coordina, y se puede cambiar después. | Petición de Antonio. Compartir un testamento debe ser una decisión, no un descuido. |
| 47 | 2026-12-31 | Cualquier bien, menos el dinero, se puede situar en el mapa. Un objeto puede tomar la posición del inmueble donde está. Las chinchetas cercanas se agrupan. | Petición de Antonio, para herencias con muchos bienes. |

## Pantallas del heredero

Con prefijo propio para no chocar con la numeración de otros hitos. Son del diseño: falta aplicarlas en el servidor.

| N.º | Fecha | Decisión | Motivo |
|---|---|---|---|
| UI-1 | 2026-12-31 | Las preferencias se rellenan en tres pasos: bienes, dinero y revisar. | Una sola cosa cada vez, pensando en el móvil y en personas mayores. |
| UI-2 | 2026-12-31 | Un bien sin marcar cuenta como «Me da igual», y la revisión lo indica. | No obliga a contestar todo, y evita dar por respondido algo que no se ha visto. |
| UI-3 | 2026-12-31 | El motivo es reservado salvo que la persona marque compartirlo. | Es la opción más privada. |
| UI-4 | 2026-12-31 | Retirada: ya no hay rechazo, sino alegación (decisión 28). | Falta decidir en el Hito 6 quién lee cada alegación. |
| UI-5 | 2026-12-31 | En la aceptación se ve cuántas personas han respondido, no quiénes ni qué. | Evita la presión sobre quien falta. Con dos personas, se deduce igualmente quién ha respondido. |
| UI-6 | 2026-12-31 | Con dos personas no se muestra el mínimo del grupo. | Revelaría la satisfacción de la otra (punto 5 de `plan-hito-1.md`). |
| UI-7 | 2026-12-31 | Identidad: un anillo que se cierra como símbolo y para explicar el reparto, y fotos grandes de los bienes. Fondo blanco, berenjena y letra Figtree. | Elección de Antonio, que pide además un tono serio: colores apagados, formas contenidas y sin adornos. Sustituye al fondo crudo, el verde y la serifa de la sección 7. |
| UI-8 | 2026-12-31 | En el anillo, la vuelta completa es la parte de cada persona. Lo que aporta va por fuera, en el color del dinero. | Así se ve que todas las partes se completan, y aportar no parece una pérdida. |
| UI-9 | 2026-12-31 | Se alega sobre un bien o sobre todo el reparto. La pantalla dice que la lee quien coordina, y muestra la contestación junto a la alegación. | Es lo mínimo que se puede prometer mientras no se decida quién más la lee (UI-4). |
| UI-10 | 2026-12-31 | «Aceptaría compartirlo» solo aparece en lo que se quiere, sin marcar, y se desmarca al dejar de quererlo. Lo que supone está junto a la casilla. | Compartir es voluntario (MC-1). El motor no admite compartir algo que no se quiere. |
| UI-11 | 2026-12-31 | Un bien compartido se muestra con su fracción, el valor del bien entero y las demás personas. | La fracción evita redondeos, y el valor entero no se confunde con lo que descuenta de su parte. |

## Documento final en PDF

Con prefijo propio, como las pantallas. Falta conectarlo a la API en el Hito 6.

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
