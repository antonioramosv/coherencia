# Coherencia: especificación del producto

> Coherencia = **co** + **herencia**. Una herencia repartida entre todos y con un criterio que cualquiera puede entender.

Este documento es la fuente de verdad para construir la primera versión (MVP). Lo marcado con **[DECIDIR]** es una suposición razonable que el propietario del producto puede cambiar. Si algo no está definido, elige la opción más simple, anótala en `docs/decisiones.md` y continúa. Pregunta solo si afecta al dinero, a la privacidad o a las reglas del reparto.

*Versión 2, del 30 de diciembre de 2026. Integra la ampliación aprobada por Antonio (`docs/ampliacion.md`): patrimonio, preferencias sencillas, condiciones de origen y varias herencias. La sección 4 describe el motor construido.*

---

## 1. Resumen

**Problema.** Al repartir una herencia, los herederos suelen sentir que no se les escuchó, que otro salió favorecido o que nadie explicó el criterio. El conflicto nace tanto del proceso como del resultado. Además, a menudo nadie sabe con exactitud qué hay para repartir, y las herencias de una misma familia se acumulan sin resolver.

**Solución.** Una aplicación web en la que una persona coordina la herencia y los herederos participan por fases: identifican y ven los bienes, expresan sus preferencias en privado, reciben una propuesta razonada, pueden reclamar y aceptan el reparto final.

**Pilares**

- **Patrimonio.** Identificar y mostrar los bienes con facilidad, también sin iniciar un reparto.
- **Motor de reparto.** El reparto más justo y coherente que permiten las condiciones y el dinero disponible.

**Principios, por orden de prioridad**

1. **Nadie decide a escondidas.** Toda acción relevante queda registrada y es visible para quien corresponda.
2. **El valor económico y el sentimental van por separado.** El dinero se cuadra según la cuota de cada uno; las preferencias deciden qué bien va a quién.
3. **Las preferencias son secretas mientras se recogen.** Así nadie se condiciona ni reacciona a lo que pide otro.
4. **Todo resultado se explica** en lenguaje llano.
5. **La app propone y las personas deciden.** Nunca impone un reparto.
6. **Tono sereno.** Quien la usa está de duelo: sin gamificación, confeti, urgencias artificiales ni lenguaje comercial.

**Fuera del MVP:** asesoramiento jurídico, cálculo de impuestos, cálculo de legítimas, redacción de escrituras, firma electrónica cualificada, pagos entre herederos, tasación automática y apps móviles nativas.

---

## 2. Roles

| Rol | Quién es | Qué puede hacer |
|---|---|---|
| **Coordinador** | Crea el proceso. Puede ser albacea, contador-partidor o un familiar | Gestiona inventario, condiciones, participantes y fases; genera propuestas; resuelve reclamaciones |
| **Heredero** | Persona con una cuota en alguna de las herencias | Ve el inventario, expresa preferencias, reclama, acepta o alega |
| **Representante** | Actúa por un heredero menor o que necesita apoyo | Lo mismo que el heredero, en su nombre, y consta en el registro |
| **Observador** | Abogado, notario, mediador o familiar sin cuota | Solo lectura; nunca ve preferencias individuales |

**Coordinador que también hereda.** Es un caso muy común y con conflicto de interés:

- La app lo muestra a todos: "Marta coordina y también hereda".
- Debe enviar sus preferencias como los demás y **nunca ve las ajenas**, tampoco con la fase cerrada.
- No puede resolver en solitario una reclamación que le afecte: hace falta el visto bueno de quien reclama o de un observador designado como árbitro.
- En España, la persona a la que el testador encarga la partición no puede ser uno de los coherederos (art. 1057 CC). Por eso la app nunca llama "contador-partidor" a un coordinador que hereda.

Una persona puede participar en varios procesos con roles distintos. Los permisos se evalúan siempre **por proceso**.

---

## 3. Procesos, herencias y fases

Un **proceso** agrupa una o más **herencias** relacionadas. Cada herencia conserva sus bienes, su dinero, sus deudas, sus condiciones y sus cuotas. Un reparto normal es un proceso con una sola herencia. Las fases, las preferencias y la aceptación son del proceso completo.

```
BORRADOR → INVENTARIO → PREFERENCIAS → PROPUESTA → RECLAMACIONES → ACEPTACIÓN → CERRADO
                                          ↑______________|______________|
                                         (nueva versión de la propuesta)

Desde cualquier fase abierta: → PAUSADO (y vuelta) o → SIN_ACUERDO
```

El coordinador hace avanzar cada fase. Los plazos avisan, pero **no cambian la fase automáticamente**. Los plazos sugeridos son **[DECIDIR]**.

### Fase 0. Borrador
Solo la ve el coordinador.
- Datos de cada herencia: nombre, persona fallecida, fecha de fallecimiento, territorio y si hay testamento.
- Alta de herederos con su cuota en fracción (1/3, 1/6...) en cada herencia. **Las cuotas las introduce el coordinador**; la app no las calcula.
- Alta de bienes y deudas (sección 3.1).
- **Voluntad y condiciones** (sección 3.2).
- **Para avanzar:** al menos 2 herederos, cuotas que suman exactamente 1 en cada herencia, al menos 1 bien y condiciones que no se contradicen.

### 3.1 Patrimonio
El inventario se puede usar sin iniciar un reparto y termina en un PDF con todo lo que hay.

- **Inmuebles:** la persona escribe la dirección, pega la referencia catastral o toca el mapa. La app trae del Catastro la dirección, el uso, la superficie, el año y la posición. La foto y el plano oficiales se enlazan, no se copian, por su licencia. La persona confirma y añade el valor.
- El Catastro público no da el titular, el valor catastral ni el valor de referencia. La app guía para conseguirlos y permite subir el documento. No cubre País Vasco ni Navarra: allí se rellena a mano.
- **Otros bienes:** alta desde una foto y pocos campos. Una lista de "dónde mirar" ayuda con cuentas, vehículos y seguros.
- **Documentos:** cada bien y cada herencia tienen los suyos. Quien coordina elige si los ven todas las personas o solo quien coordina. Una vista los reúne para consultarlos.
- **Vista del patrimonio:** mapa con una chincheta por bien, vista previa y acceso a su ficha, y tarjetas con foto, total por tipo y qué falta por identificar, valorar o documentar.
- Cada dato guarda su origen y su fecha.

### 3.2 Voluntad y condiciones
El coordinador sube el testamento y añade cada condición con su cláusula. Todos ven las condiciones, su origen y quién las introdujo, y pueden cuestionarlas.

- Un bien es para una persona. Por defecto lo recibe además de su parte (legado aparte), y hay que confirmarlo con la cláusula. Va dentro de su parte solo si el testamento lo dice.
- La hipoteca de un legado aparte la paga la herencia, salvo que el testamento la ponga a cargo de quien lo recibe.
- Un bien no puede ir a una persona.
- Varios bienes van juntos.
- Un bien no se puede vender.
- Alguien recibió una donación en vida: quién donó, cuánto vale hoy y si hubo dispensa expresa. Con dispensa no se descuenta. Si donaron ambos padres, cuenta la mitad en cada herencia.
- Otra persona tiene el usufructo: el bien cuenta por su valor sin él.

La app avisa si las condiciones se contradicen. No interpreta el testamento: si un legado va aparte o una donación cuenta lo confirma un profesional.

### 3.3 Alegaciones y acuerdos
Un único circuito, disponible desde el inventario hasta la aceptación. Todo queda por escrito y no se puede cambiar ni borrar.

1. **Presentar.** Empieza reservada a su autor y a quien coordina, salvo que su autor la abra a todos.
2. **Responder.** Quien coordina la acepta, la acepta en parte o no la acepta, con motivo. Si se acepta, se abre a todas las personas afectadas.
3. **Conformidad.** Su autor dice si está conforme con la respuesta. Si no, el asunto sigue vivo.
4. **Acuerdo.** Quien coordina o su autor lo piden a todas las personas afectadas, que ven entonces la alegación. Hace falta el sí de todas, y el silencio no cuenta como un sí.
5. **Hacer el cambio o dejar constancia.** Se anota qué se cambió, o que no hubo acuerdo y se sigue adelante.

El detalle está en `docs/decisiones.md`, AL-1 a AL-15.

### Fase 1. Inventario: "Esto es lo que hay" (14 días)
- Los herederos reciben la invitación y ven los bienes con fotos, descripción, valor y origen de ese valor.
- Pueden comentar y presentar **alegaciones**: un bien que falta o que sobra, un dato, una descripción, un valor, una deuda o una condición. El circuito es el mismo en todas las fases (3.3).
- Pueden añadir recuerdos a un bien ("aquí aprendimos a nadar"), visibles para todos.
- **Para avanzar:** alegaciones resueltas, todos los bienes valorados y cada heredero ha confirmado haber visto el inventario. El coordinador puede avanzar sin una confirmación si indica el motivo, que queda registrado.
- También hacen falta reglas de Código Civil o de Galicia en cada herencia, y un representante sin intereses propios para quien lo necesite.
- Al avanzar, el inventario se **congela** como versión, con sus condiciones. Cambiarlo después obliga a volver a esta fase, y cada persona revisa y vuelve a enviar sus preferencias.

### Fase 2. Preferencias: "Qué te gustaría" (14 días)
Cada heredero, en privado:
1. Marca cada bien: **Me importa mucho**, **Me gustaría**, **Me da igual** o **No lo quiero**.
2. La app calcula **100 puntos** a partir de lo marcado: "mucho" pesa el triple que "me gustaría". Una franja muestra que, cuantas más cosas se eligen, menos pesa cada una.
3. "Me importa mucho" tiene cupo: un tercio de los bienes, redondeado hacia arriba **[DECIDIR]**.
4. Una barra compara el valor de lo más deseado con su parte y lo que podría aportar. Avisa si no cabe, pero no bloquea.
5. Puede escribir un motivo y elegir si lo comparte después o lo reserva para el coordinador. Si el coordinador hereda, lo reservado no lo lee nadie, y la pantalla lo dice.
6. Puede indicar que **aceptaría compartir** un bien concreto con otras personas, con una explicación de lo que supone. Es tan privado como el resto.
7. Indica **cuánto dinero podría aportar como máximo** para compensar a los demás si recibe bienes por encima de su cuota (por defecto, 0 €).

Prototipo: `docs/prototipos/preferencias.html`.

Puede guardar y modificar hasta el cierre. Mientras la fase está abierta, los demás, **incluido el coordinador**, solo ven "enviado" o "pendiente".

- **Para avanzar:** todos han enviado. Si alguien no responde tras dos recordatorios, separados tres días, y otros tres días de espera, el coordinador puede continuar: esa persona cuenta con 0 puntos en todo y mantiene intacta su cuota económica.
- **Bienes que nadie quiere:** se proponen para la venta por defecto. Es provisional: el coordinador puede donarlos o asignarlos igualmente, con un motivo. Los herederos lo ven en la propuesta.

### Fase 3. Propuesta: "Un primer reparto"
- El motor (sección 4) calcula el reparto. El coordinador puede fijar asignaciones obligatorias indicando el motivo, y recalcular.
- Puede ajustar a mano. La app muestra cómo cambian la satisfacción y las compensaciones, y marca la propuesta como **"ajustada manualmente"** a la vista de todos.
- Al publicar, cada heredero ve:
  - Sus bienes, su valor y el dinero que recibe o aporta.
  - Los bienes y el dinero de los demás.
  - Una explicación de su resultado.
  - Con varias herencias, qué se compensa entre ellas.
  - Solo **su propia** satisfacción y el mínimo del grupo, nunca los puntos de los demás.

### Fase 4. Alegaciones a la propuesta (10 días)
- Tipos: valor incorrecto, error de datos, preferencia no tenida en cuenta, propuesta de intercambio, otro.
- Cada reclamación va ligada a un bien o a la propuesta completa y exige una explicación.
- **Intercambio directo:** un heredero propone a otro cambiar bienes. Si ambos aceptan y las cuentas cuadran, se incorpora a la siguiente versión.
- Usan el circuito de alegaciones (3.3).
- El coordinador responde a todas: *aceptada*, *aceptada en parte* o *rechazada*, siempre con motivo.
- Las reclamaciones de valor o de datos aceptadas crean una nueva versión del inventario y recalculan. Las demás crean una nueva versión de la propuesta.
- No hay un máximo de versiones: con unanimidad se repite hasta que todos acepten. Si se alarga, la app sugiere mediar o cerrar sin acuerdo, pero lo decide quien coordina.

### Puesta en común (opcional, entre las alegaciones y la aceptación)

Confirmada por Antonio el 31 de diciembre de 2026.

- La familia se reúne fuera de la app, en persona o por vídeo. Es optativa y se puede repetir.
- La app prepara lo que hay que hablar: alegaciones abiertas y bienes que nadie quiere. Nunca enseña preferencias privadas.
- Durante el encuentro se prueban cambios sobre un borrador, con las cuentas a la vista.
- Al terminar quedan un resumen escrito y una versión nueva de la propuesta.
- Nadie acepta durante la reunión: cada persona acepta o alega después, a solas. No asistir no quita ningún derecho.

### Fase 5. Aceptación (7 días)
- Cada heredero **acepta o alega** sobre **una versión concreta**. No existe un rechazo sin más: alegar exige un motivo y siempre recibe respuesta.
- Cada herencia tiene una **regla de cierre**, que se elige al configurarla y ven todos. Depende de quién reparte y de lo que dispone el testamento. La regla general es la unanimidad. La app solo ofrece reglas con base legal y explica qué puede hacer quien no esté conforme. Son siete, en `packages/comun/src/reglas.ts` (CI-1 y CI-2 de `docs/decisiones.md`).
- Con varias herencias se acepta el conjunto completo, no una herencia suelta.
- Si se publica otra versión, las aceptaciones anteriores dejan de valer.
- **Si se cumple la regla de cierre:** CERRADO.
- **Con unanimidad:** cada alegación puede llevar a una nueva versión, y se repite hasta que todos acepten.
- SIN_ACUERDO se elige a mano, nunca es automático.

### Final
- **CERRADO:** solo lectura. Se genera un PDF con inventario, reparto, compensaciones, aceptaciones y fechas, para llevar al notario o abogado. Con varias herencias, detalla cada una.
- **SIN_ACUERDO:** PDF con los puntos acordados y los pendientes, útil para un mediador o contador-partidor. No incluye preferencias privadas.

---

## 4. Motor de reparto

Módulo puro (`packages/motor`), sin base de datos ni red. Con la misma entrada produce la misma salida. La única excepción es el tope de seguridad de 30 segundos (4.4).

### 4.1 Definiciones

Importes en **céntimos enteros**. Cuotas como fracciones de enteros. Nunca coma flotante para el dinero: el solucionador la usa por dentro, y su resultado se comprueba con enteros.

- `q_ih`: cuota de la persona i en la herencia h. Suman 1 en cada herencia.
- `v_j`: valor neto del bien j (valor menos la deuda vinculada, por ejemplo su hipoteca, y menos lo que siempre va con el bien, por ejemplo un usufructo ajeno).
- `L_h`: dinero de la herencia menos deudas generales y menos las hipotecas de los legados aparte que paga la herencia. `L = Σ_h L_h`.
- `N_h = Σ v_j + L_h`: caudal de la herencia, sin legados aparte ni donados.
- `C_ih`: donación en vida que cuenta para la persona i, por su valor de hoy y sin las dispensadas. `C_h` es la suma.
- `p_ij`: puntos (0–100) de la persona i al bien j.
- `M_i`: aportación máxima que admite la persona i.
- `x_ij ∈ {0,1}`: 1 si el bien j va a la persona i.

Valores derivados:

- Parte: `c_i = Σ_h [q_ih · (N_h + C_h) − C_ih]`, redondeada a céntimos por mayor resto en cada herencia.
- Valor en bienes: `V_i = Σ_j v_j · x_ij`
- Saldo en dinero: `D_i = c_i − V_i` (positivo: recibe; negativo: aporta)
- Satisfacción: `S_i = Σ_j p_ij · x_ij`
- Puntos alcanzables: `A_i`, suma de los puntos que dio a bienes que podía recibir según las condiciones y con `v_j ≤ c_i + M_i`.
- Peso: `w_i`, su cuota. Con varias herencias, cada cuota pesa según el tamaño de su herencia.
- Satisfacción relativa: `R_i = S_i / (A_i · w_i)`

**Por qué puntos alcanzables.** Si se comparan los puntos a secas, pedir un bien imposible da ventaja: la persona parece muy insatisfecha y recibe más de lo demás. En 1.500 repartos simulados, quien ponía la mitad de sus puntos en un bien imposible salía ganando en 1.094. Comparando con lo alcanzable, en 6.

### 4.2 Restricciones

1. Cada bien se asigna exactamente a una persona, que hereda en la herencia a la que pertenece el bien.
2. Un bien marcado "No lo quiero" no se asigna a esa persona, salvo asignación obligatoria.
3. Se respetan las condiciones de origen: obligatorias, exclusiones y bienes que van juntos.
4. Nadie aporta más de su límite: `−D_i ≤ M_i`.
5. Con varias herencias, se respeta lo que se puede compensar entre ellas (4.2.1).
6. `Σ D_i = L` siempre. Es un invariante: si falla, se lanza un error y no se devuelve resultado.

Si alguna `L_h < 0`, el motor no calcula: indica que falta liquidez y que hay que marcar algún bien para vender. El coordinador puede permitir que el dinero de una herencia cubra las deudas de otra, solo si en ambas heredan las mismas personas.

Los bienes marcados para vender salen de los asignables y su valor estimado pasa a `L_h`. La propuesta avisa de que el importe real puede variar. Los donados salen del caudal con valor 0. Los legados aparte salen del caudal y no cuentan en la satisfacción.

Si una donación en vida supera la parte de quien la recibió, el motor se detiene y lo indica.

#### 4.2.1 Compensar entre herencias

1. **Primero, cada herencia por separado.** El motor busca un reparto en el que cada persona paga con su propio dinero lo que recibe de más en cada herencia, sin descontar lo que le deben en otra.
2. **Si no existe, compensa en el conjunto**, y avisa del exceso en cada herencia y de sus posibles impuestos. Solo se compensa entre personas que heredan en las mismas herencias. Lo que se debe a las demás se paga aparte y cuenta para la aportación máxima.
3. **Si juntas sería mejor**, usa el reparto por separado y avisa a quien coordina de cuánto mejoraría la persona menos satisfecha. La familia puede elegir el conjunto.

El resultado también avisa de los legados sin confirmar, las hipotecas que paga la herencia, las donaciones dispensadas y los excesos que se podían evitar.

### 4.3 Objetivo, en este orden

1. **Mínimo en cadena sobre `R_i`**: el menos satisfecho queda lo mejor posible, después el siguiente, y así sucesivamente. Quien no tiene puntos alcanzables no cuenta aquí.
2. **Maximizar `Σ S_i`**.
3. **Minimizar el total de aportaciones** `Σ max(0, −D_i)`.
4. **Equilibrio:** que cada persona reciba una proporción parecida de bienes y de dinero. Evita que todo lo que da igual vaya a la misma persona.
5. Desempate fijo por orden de identificador, para garantizar el mismo resultado.

Cada criterio se aplica sin empeorar los anteriores.

### 4.4 Implementación

- Programación lineal entera con HiGHS (paquete npm `highs`, WebAssembly), resolviendo los objetivos en cadena.
- Límite de pasos fijo y tope de seguridad de 30 segundos. Si no se demuestra que la solución es óptima, el resultado lo indica con `optimo: false` y la interfaz lo dice.
- Un segundo solucionador por fuerza bruta, **solo para tests**, que valida el principal en casos pequeños.
- El motor también evalúa repartos ajustados a mano e indica si se pueden publicar.
- Para el coordinador, señala quién preferiría lo que recibe otra persona. Revela preferencias: solo con la fase cerrada.

### 4.5 Cuando no hay solución

Nunca mostrar solo "no hay solución". Hay que indicar la causa y las salidas:

- Qué bien o condición lo impide.
- Opciones: aumentar una aportación (con el **importe mínimo que falta**), vender el bien o revisar las condiciones.

#### 4.5.1 Compartir un bien

La copropiedad es siempre voluntaria y nunca sirve para cuadrar cuentas.

- El motor calcula primero el reparto normal, con cada bien entero para una persona. Ese es siempre el resultado.
- Aparte, ofrece a quien coordina la opción de compartir un bien si dos o más personas que podían recibirlo aceptaron compartirlo y la persona menos satisfecha mejora. Lo comparten todas las que aceptaron, a partes iguales. Los bienes se estudian de uno en uno.
- Si no hay reparto normal, no se ofrece. Si no mejora o solo lo aceptó una persona, no se dice nada, tampoco el motivo.
- Aplicarla exige que quien coordina la elija y que confirme cada una de esas personas. También se puede acordar a mano, con otras fracciones.
- La parte de cada persona descuenta de su cuota, y sus puntos cuentan en proporción.
- La propuesta avisa del riesgo: cualquiera puede pedir en cualquier momento que el bien se divida o se venda, salvo pacto de hasta diez años prorrogable (art. 400 CC). Conviene pactar uso, gastos y salida.

### 4.6 Explicaciones

Se generan con plantillas a partir de los datos del cálculo, **sin IA generativa**: deben ser exactas y repetibles. Ejemplo:

> "Recibes Piso. Piso es el bien al que diste más puntos: 50 de 100. Tus bienes valen 150.000 €, 40.000 € más que tu parte (110.000 €). Aportas esa cantidad, dentro del máximo que indicaste."

Cuando alguien no recibe un bien que quería, se explica sin revelar puntos ajenos:

> "Finca era importante para más de una persona. Con este reparto, la persona menos satisfecha queda lo mejor posible."

Con dos personas, la primera frase cambia, porque revelaría lo que quería la otra.

### 4.7 Casos de prueba obligatorios

Tres herederos con cuota 1/3. Dinero: 90.000 €. Sin deudas. Nadie marca "No lo quiero".

| Bien | Valor | Ana | Bruno | Carla |
|---|---:|---:|---:|---:|
| Piso | 150.000 € | 50 | 20 | 10 |
| Finca | 60.000 € | 5 | 50 | 15 |
| Coche | 12.000 € | 5 | 10 | 30 |
| Joyas | 9.000 € | 25 | 5 | 25 |
| Piano | 3.000 € | 10 | 5 | 15 |
| Reloj | 6.000 € | 5 | 10 | 5 |

Caudal: 330.000 €. Parte de cada uno: 110.000 €.

**Caso A.** Ana puede aportar 40.000 €; Bruno y Carla, 0 €. Resultado esperado:

| Heredero | Bienes | Valor en bienes | Dinero | Satisfacción |
|---|---|---:|---:|---:|
| Ana | Piso | 150.000 € | aporta 40.000 € | 50 |
| Bruno | Finca, Reloj | 66.000 € | recibe 44.000 € | 60 |
| Carla | Coche, Joyas, Piano | 24.000 € | recibe 86.000 € | 70 |

**Caso B.** Todos con un máximo de 20.000 €: **sin solución**. El piso exige aportar al menos 40.000 €; faltan 20.000 €.

**Caso C.** Ana y Bruno heredan al 50 % de su padre (piso de 200.000 €) y de su madre (casa de 180.000 € y 20.000 € en dinero). Ninguno puede aportar. Ana da 70 puntos al piso y 30 a la casa; Bruno, 40 y 60. Por separado no hay solución. En conjunto, Ana recibe el piso, y Bruno la casa y 20.000 €. Nadie aporta nada.

**Pruebas con datos aleatorios:** la suma de saldos es `L`, cada heredero recibe exactamente su parte en valor, no se supera ningún límite, el resultado no depende del orden de entrada y coincide con la fuerza bruta en casos de hasta 4 herederos y 7 bienes.

---

## 5. Modelo de datos

Todas las tablas llevan `id` (UUID), `creado_en` y `actualizado_en`.

| Entidad | Campos principales |
|---|---|
| **Usuario** | email, nombre, idioma |
| **Proceso** | nombre, fase, fase_previa, plazo_fase, nota_fase, dinero_conjunto |
| **Herencia** | proceso, nombre, fallecido_nombre, fecha_fallecimiento, territorio, hay_testamento, regla, regla_decide |
| **ConformidadNecesaria** | herencia, participante sin cuota |
| **Participante** | proceso, usuario (nulo hasta aceptar), rol, representa_a, es_arbitro, interes_propio, estado_invitacion |
| **Cuota** | herencia, participante, cuota_num, cuota_den |
| **Bien** | proceso, categoría, nombre, descripción, valor_cent, carga_cent, gravamen_cent, origen_valor, fecha_valor, destino, ref_catastral, ubicación |
| **BienHerencia** | bien, herencia, parte_num, parte_den |
| **DatoExterno** | bien, fuente, contenido (JSON), consultado_en |
| **Condicion** | herencia, tipo, bienes, participante, aparte, paga_carga, importe_cent, dispensa, otro_donante, titular, cláusula, introducida_por |
| **Adjunto** | bien o herencia, tipo (foto o documento), clave_almacenamiento, visible_para |
| **Deuda** | herencia, concepto, importe_cent |
| **InventarioVersion** | proceso, número, contenido congelado (JSON), publicado_en |
| **Comentario** | bien, autor, texto, tipo (comentario, recuerdo) |
| **EnvioPreferencias** | participante, inventario_version, aportacion_max_cent, enviado_en, version |
| **Preferencia** | envío, bien, nivel, puntos, aceptaria_compartir, motivo, motivo_compartido |
| **Recordatorio** | participante, inventario_version |
| **DecisionBien** | inventario_version, bien, destino, participante, motivo |
| **Propuesta** | proceso, inventario_version, número (nulo en el borrador), entrada y resultado del motor (JSON), version_motor, optimo, publicable, ajustada_manualmente, motivo_ajuste, publicada_en, publicada_por |
| **OfertaCompartir** | inventario_version, bien, estado |
| **RespuestaCompartir** | oferta, participante, num, den, acepta, respondido_por |
| **Alegacion** | proceso, autor, asunto, bien, herencias, fase, texto, valor propuesto, abierta, estado, resultado, por_aplicar |
| **AlegacionPaso** | alegación, autor, tipo, resultado, texto, reservado. Solo de inserción |
| **Acuerdo** | alegación, propuesta, lanzado_por, plazo, estado |
| **AcuerdoParte** | acuerdo, participante, respuesta, motivo, respondido_por, visto_en |
| **Intercambio** | propuesta, de, a, bienes_ofrecidos, bienes_pedidos, estado |
| **Aceptacion** | propuesta, participante, respondido_por, decisión, conformes, alegación, fecha. Solo de inserción |
| **Encuentro** | proceso, fecha, lugar, resumen, asistentes, propuesta que salió, terminado_en |
| **Evento** | proceso, actor, acción, datos (JSON), visibilidad |

- Categorías de bien: inmueble, vehículo, dinero, inversión, joya, mueble, arte, recuerdo, otro. Los bienes de categoría *dinero* suman a `L_h` y no se asignan.
- Destinos: repartir, vender, donar, copropiedad.
- Origen del valor: tasación, valor de referencia, estimación acordada, estimación del coordinador.
- **Evento** solo admite inserciones, también a nivel de base de datos. Nunca contiene puntos ni motivos privados.

---

## 6. Privacidad y seguridad

| Dato | Coordinador | Su autor | Otros herederos | Observador |
|---|---|---|---|---|
| Inventario | Sí | – | Sí | Sí |
| Preferencias, fase abierta | **No** | Sí | No | No |
| Preferencias, fase cerrada | Sí, **si no hereda** | Sí | No | No |
| Motivo marcado "compartir" | Tras el cierre, si no hereda; si hereda, tras publicar | Sí | Tras publicar | No |
| Aportación máxima | Tras el cierre, si no hereda | Sí | No | No |
| Propuesta en borrador | Sí; sin datos de los demás si hereda | – | No | No |
| Propuesta publicada: bienes y dinero | Sí | – | Sí | Sí |
| Explicación y encaje de cada persona | En el taller, si no hereda | Sí | No | No |
| Quién no quiere compartir un bien, o quién sube su aportación | No | Sí | No | No |
| Alegación reservada | Sí | Sí | No | No |
| Alegación abierta | Sí | Sí | Si les afecta | Sí |
| Respuesta a un acuerdo abierto | Solo si ha respondido | Sí | No | No |
| Respuesta a un acuerdo cerrado | Sí | Sí | Si les afecta | Sí |

- Con varias herencias, quien solo hereda en una no ve los bienes de las demás. Sí ve que existe una compensación entre ellas.
- Los permisos se aplican en el **servidor**. Si el coordinador pide preferencias en fase abierta, la API responde 403 y no incluye los datos en ningún otro endpoint.
- Hay tests automáticos para **cada celda** de esta tabla.
- Acceso por enlace mágico al correo: un solo uso, caducidad de 15 minutos y respuesta idéntica exista o no la cuenta. Las invitaciones caducan a los 14 días y se pueden revocar.
- Adjuntos en almacenamiento privado. Cada descarga comprueba la sesión y el permiso. Eliminar los metadatos de ubicación de las fotos.
- Las consultas al Catastro salen del servidor y solo llevan la referencia, la dirección o las coordenadas.
- Alojamiento en la UE, cifrado en tránsito y en reposo, y sin analítica de terceros en el MVP.
- Exportación y borrado de datos personales desde la cuenta (CU-1 a CU-12 de `docs/decisiones.md`). Conservación de expedientes cerrados: 12 meses por defecto, y quien coordina puede elegir otro plazo o ninguno. Antes de borrar se avisa cuatro veces por correo (CI-14 y PU-1 a PU-5).
- Los correos nunca incluyen importes, bienes ni preferencias: solo avisan y enlazan.

---

## 7. Pantallas

**Comunes**
1. Acceso por correo.
2. Mis herencias: lista con fase, plazo y "qué te toca hacer".
3. Proceso: línea de fases arriba y **una sola acción principal**.
4. Actividad: registro legible ("Marta actualizó el valor del coche").
5. Patrimonio: mapa, tarjetas, totales y lo que falta.

**Coordinador**
6. Alta guiada: herencias, herederos y cuotas, bienes, voluntad y condiciones, revisión.
7. Añadir inmueble: dirección, referencia o mapa, y confirmación con los datos del Catastro.
8. Inventario: tabla editable, fotos e importación desde CSV.
9. Seguimiento: quién ha respondido y envío de recordatorios.
10. Taller de propuesta: columnas por heredero, bienes que se mueven entre ellas y saldos en directo. Debe poder usarse también con teclado.
11. Bandeja de avisos y reclamaciones.

**Heredero**
12. Inventario en tarjetas con foto, valor y recuerdos.
13. Mis preferencias: marcar, ver cómo se reparte la fuerza, aportación máxima, revisar y enviar.
14. Mi propuesta: qué recibo, qué dinero, por qué y el reparto completo.
15. Reclamar o proponer un intercambio.
16. Aceptar o alegar, con resumen y confirmación.

**Diseño**
- El acceso principal es el ordenador, con menú lateral y módulos separados. El móvil tiene que funcionar igual de bien. Habrá usuarios de más de 70 años: texto base de 18 px, botones de al menos 48 px y accesibilidad WCAG 2.2 AA.
- Aspecto serio y cálido: fondo blanco, berenjena como color principal, letra Figtree, un anillo para explicar el reparto y fotos grandes de los bienes. Nada de iconografía fúnebre ni estética bancaria.
- El rojo se reserva para errores, nunca para "aportas dinero".
- Español al inicio, con textos en archivos de traducción para añadir gallego.

**Vocabulario**

| Usar | Evitar |
|---|---|
| La persona fallecida, o su nombre | El causante |
| Lo que hay para repartir | Masa hereditaria |
| Aportas / recibes | Debes / te deben |
| Propuesta | Adjudicación, resolución |
| Tu parte | Tu lote |

---

## 8. Contexto legal que condiciona el diseño

Referencia para construir el producto, **no asesoramiento jurídico**. Un abogado de sucesiones debe validarlo antes del lanzamiento.

- Los herederos mayores de edad y con libre administración de sus bienes pueden hacer la partición entre ellos (art. 1058 CC). La regla general es la **unanimidad**. De ahí la fase de aceptación.
- El testador puede encargar la partición a alguien que no sea coheredero, y existe el contador-partidor dativo cuando no hay acuerdo (art. 1057 CC). Es una de las salidas de SIN_ACUERDO.
- Hay que guardar la posible igualdad entre los lotes (art. 1061 CC), y un bien indivisible puede adjudicarse a uno que compense en dinero a los demás (art. 1062 CC). El motor sigue esa lógica.
- **Varias herencias:** cada una es una comunidad distinta y los excesos se miden en cada una. Solo se pueden repartir como un conjunto entre quienes heredan en todas ([resolución de 4 de octubre de 2021](https://www.boe.es/buscar/doc.php?id=BOE-A-2021-17944)). En un caso con las herencias de un padre y una madre, el Tribunal Superior de Justicia de Galicia descartó que la compensación recíproca fuera una donación (sentencia 111/2026, según el [resumen publicado](https://www.fiscal-impuestos.com/ISD-ITPO-extincion-simultanea-comunidades-hereditarias-excesos)). Puede haber otros impuestos.
- **Territorio:** los derechos civiles propios, como el gallego, pueden tener reglas distintas. El territorio se elige de una lista (común, Galicia, otro, no lo sé, extranjero). El inventario sirve para todos. El reparto, al principio, solo para el derecho común y Galicia.
- **Menores o personas con apoyos:** la app avisa de que puede hacer falta autorización o un representante distinto si hay conflicto de interés.
- **Aceptar en la app no equivale a formalizar la partición.** Se muestra antes de aceptar y en el PDF.
- **Compensaciones y ventas** pueden tener efectos fiscales: avisar y recomendar consulta.

Texto fijo en propuesta, aceptación y PDF:

> "Coherencia ayuda a llegar a un acuerdo, pero no presta asesoramiento jurídico ni fiscal. Para que el reparto tenga efectos legales, formalizadlo con un profesional."

Referencias: [Código Civil, sección de la partición](https://papelea.com/es/leyes/codigo-civil-espanol/libro-tercero_titulo-iii_capitulo-vi_seccion-2-de-la-particion) · [Contador-partidor dativo (Garrigues)](https://www.garrigues.com/es_ES/noticia/contador-partidor-dativo-desbloquear-herencias-sin-unanimidad)

---

## 9. Arquitectura

| Capa | Elección |
|---|---|
| Monorepo | pnpm workspaces, TypeScript estricto |
| Web | React + Vite, React Router, TanStack Query, Tailwind |
| API | NestJS, REST con OpenAPI |
| Datos | PostgreSQL + Prisma |
| Validación | Zod, con esquemas compartidos |
| Archivos | Interfaz propia; carpeta privada en local y compatible con S3 al desplegar |
| Correo | Interfaz propia; Mailpit en local |
| Catastro | Interfaz propia sobre el servicio público; respuestas grabadas en los tests |
| PDF | Se genera en el servidor con PDFKit |
| Tests | Vitest, fast-check (propiedades), Playwright (extremo a extremo) |

```
apps/api         NestJS
apps/web         React
packages/motor   Motor de reparto (puro, sin dependencias de la API)
packages/comun   Esquemas Zod, tipos y formato de dinero
docs/            decisiones.md
docker-compose.yml   PostgreSQL y Mailpit
```

**Reglas técnicas**
- La máquina de estados vive en un único servicio. Ningún otro código cambia `fase`.
- Cada transición valida sus condiciones y escribe su evento en la misma transacción.
- Guardar la entrada exacta y la versión del motor en cada propuesta, para poder reproducirla.
- Control de concurrencia: dos personas no pueden pisarse cambios sin aviso.
- Nombres de dominio en español en código y base de datos; términos técnicos en inglés.

---

## 10. Plan de construcción

Un hito cada vez. No se empieza el siguiente hasta que el actual pasa sus tests.

**Hito 1. Motor.** Paquete `motor` completo con la sección 4.
*Hecho cuando:* pasan los casos A, B y C y las pruebas aleatorias.

**Hito 2. Base.** Base de datos, acceso por correo, procesos, herencias, participantes, invitaciones y permisos.
*Hecho cuando:* un usuario sin relación con un proceso recibe 404 en todos sus endpoints.

**Hito 3. Patrimonio.** Fases 0 y 1, Catastro, mapa, fotos, comentarios, avisos, PDF del patrimonio y congelación de versión.
*Hecho cuando:* se puede identificar un inmueble desde su dirección, y no se puede avanzar con cuotas que no suman 1 ni con alegaciones pendientes.

**Hito 4. Voluntad y preferencias.** Condiciones de origen y fase 2 completa.
*Hecho cuando:* pasan los tests de toda la tabla de privacidad, incluido el coordinador que hereda.

**Hito 5. Propuesta.** Fase 3, taller, explicaciones y casos sin solución.
*Hecho cuando:* los casos A y C se reproducen desde la interfaz y el caso B muestra que faltan 20.000 €.

**Hito 6. Reclamaciones y cierre.** Fases 4 y 5, intercambios, versiones y PDF.
*Hecho cuando:* un test recorre todo el proceso con 3 herederos, una reclamación aceptada y el cierre por unanimidad.

**Hito 7. Pulido.** Accesibilidad, correos, textos y datos de demostración.
*Hecho cuando:* se completan las tareas del heredero en un móvil de 375 px y solo con teclado.

**Datos de demostración** (`pnpm seed`): la familia del caso 4.7, con un proceso en cada fase. Marta coordina sin heredar; en un segundo proceso, Ana coordina y hereda; un tercero reúne las dos herencias del caso C.

---

## 11. Decisiones abiertas

1. **¿Quién paga?** Hipótesis: pago único por expediente a cargo del coordinador, y gratis para los herederos. No construir pagos en el MVP.
2. **¿A quién se vende primero?** ¿A familias directamente o a despachos y notarías que la ofrezcan a sus clientes?
3. **¿Uso en vida?** El titular podría preparar el inventario y conocer las preferencias antes de fallecer. Posible segunda versión.
4. **¿Ve el coordinador las preferencias al cerrar la fase?** Aquí, solo si no hereda (confirmado por Antonio el 31 de diciembre de 2026). La alternativa es que solo las use el motor: más confianza, pero más difícil resolver reclamaciones.
5. **Puntos estratégicos.** Alguien puede exagerar para lograr un bien. El secreto, la fuerza fija y los puntos alcanzables lo reducen, pero no lo eliminan. Hay que probarlo con familias reales.
6. **Privacidad con dos herederos.** Resuelta en PR-5, PR-6 y PR-10 de `docs/decisiones.md`.
