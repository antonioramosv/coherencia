# Revisión de la especificación y plan del Hito 1

> Plan aprobado y ejecutado el 30 de diciembre de 2026. El motor final añade los puntos alcanzables y el equilibrio entre bienes y dinero: decisiones 10 a 14 de `decisiones.md`.

## 1. Decisión necesaria antes de programar

**La regla "maximizar el mínimo" deja de proteger cuando alguien queda a cero sin remedio.** Ocurre si una persona no responde (0 puntos, sección 3) o si hay menos bienes que herederos. El mínimo es 0 en cualquier reparto, el primer objetivo no distingue entre ellos y decide solo la suma de puntos.

Ejemplo calculado por fuerza bruta: cuotas de 1/3, 90.000 € en dinero, aportación máxima 0 € y Carla sin responder.

| Bien | Valor | Ana | Bruno |
|---|---:|---:|---:|
| 1 | 9.000 € | 40 | 39 |
| 2 | 6.000 € | 30 | 29 |
| 3 | 12.000 € | 20 | 22 |
| 4 | 3.000 € | 10 | 10 |

| Regla | Ana | Bruno | Carla |
|---|---:|---:|---:|
| Literal | 80 | 22 | 0 |
| En cadena | 50 | 51 | 0 |

**Propuesta: aplicar el mínimo en cadena.** Primero se mejora todo lo posible a la persona menos satisfecha, después a la siguiente, y así sucesivamente. El caso A da el mismo resultado con ambas reglas.

Contrapartida: la suma total de puntos pesa menos, porque solo decide entre repartos con las mismas satisfacciones relativas. En 400 herencias simuladas, el resultado cambió en 35 cuando todos respondían y en 230 cuando una persona no tenía puntos.

## 2. Otras contradicciones y huecos

### Dinero y reglas del reparto

1. **Legados.** La especificación los trata como asignaciones obligatorias, que descuentan de la parte de quien los recibe. Un legado puede ir aparte de la cuota, y entonces cambia el dinero de todos. El motor admitirá los dos tipos y el coordinador elegirá, con confirmación de un profesional.
2. **Puntos de un bien que se vende o se dona.** Si alguien dio 80 puntos al piso y se vende, le quedan 20. Resuelto en la decisión 11: esos puntos dejan de contar y no perjudican ni benefician.
3. **Muchos "me da igual".** Si varios bienes tienen 0 puntos de todos, el desempate por identificador puede darlos todos a la misma persona. El dinero cuadra, pero puede parecer arbitrario. El coordinador puede ajustarlo a mano.
4. **Cargas mayores que el valor.** Un bien con valor neto negativo es posible y el motor lo admite.

### Privacidad (no bloquean el Hito 1)

5. **Con dos herederos, el "mínimo del grupo" puede revelar la satisfacción del otro.** Propuesta: no mostrarlo si solo hay dos.
6. **"La finca era importante para más de una persona"** revela, con dos herederos, qué quería el otro. Hace falta otra frase para ese caso.
7. **Volver al inventario después de cerrar preferencias.** Si se reabren, un coordinador que hereda ya ha visto las ajenas y puede cambiar las suyas. Hay que decidir antes del Hito 4.
8. **El coordinador que hereda puede ajustar la propuesta a mano** tras ver las preferencias y los límites de todos. La especificación solo controla las reclamaciones que le afectan.
9. **La lista de bienes que nadie quiere** revela a todos que cada uno marcó "No lo quiero".
10. **Borrado de datos personales frente a eventos que no se pueden borrar.** Propuesta: que los eventos guarden identificadores y no nombres.

### Fases (no bloquean el Hito 1)

11. Cambiar el inventario "obliga a volver a esa fase", pero una reclamación de valor aceptada crea una versión nueva sin volver. El diagrama tampoco muestra ese camino.
12. No se dice si se puede pasar a Aceptación con reclamaciones sin responder. Propuesta: no.
13. No se dice qué ocurre si alguien no acepta ni rechaza. Propuesta: el silencio nunca cuenta como aceptación.

### Técnicas

14. "Sin reloj" y "misma salida siempre" chocan con el límite de 30 segundos. Resuelto en la decisión 4.
15. "Exactamente su cuota" choca con los céntimos enteros. Resuelto en las decisiones 1 y 2.
16. La frase "la persona menos satisfecha queda lo mejor posible" es falsa si la propuesta se ajustó a mano o no se demostró óptima. Las plantillas tendrán variantes.

## 3. Comprobaciones hechas

- **Caso A:** correcto y único. De los 32 repartos que cumplen los límites, ninguno empata con el esperado.
- **Caso B:** sin solución, y faltan exactamente 20.000 €.
- **`highs` 1.16.1:** publicado en diciembre de 2026, con tipos incluidos y Node 18 o superior. Resolvió el primer objetivo del caso A en unos 30 ms y detectó que el caso B no tiene solución.

## 4. Plan del Hito 1

**Alcance:** solo `packages/motor` y la configuración mínima del monorepo. Sin API, web ni base de datos. Incluye las restricciones de origen y el cálculo conjunto de `docs/ampliacion.md`.

1. **Monorepo mínimo:** pnpm, TypeScript estricto y Vitest.
2. **Tests de los casos A, B y C**, escritos primero y en rojo.
3. **Dinero y cuotas:** fracciones exactas, mayor resto por herencia y validación de la entrada.
4. **Fuerza bruta**, solo para tests, con los mismos objetivos y restricciones.
5. **Solucionador con HiGHS:** varias herencias, objetivos en orden y desempate. Cada solución se vuelve a comprobar con enteros antes de devolverla.
6. **Restricciones de origen:** obligatorias, legados aparte, exclusiones, grupos, no vender y donaciones en vida.
7. **Vender, donar y copropiedad**, y el aviso de falta de liquidez.
8. **Sin solución:** causa, importe mínimo que falta en total y por persona, condiciones que se contradicen y qué bien se podría vender.
9. **Explicaciones** con plantillas en español, también para lo que se compensa entre herencias.
10. **Pruebas aleatorias con fast-check:** saldos que suman el dinero total, parte exacta al céntimo, límites y restricciones respetados, independencia del orden y coincidencia con la fuerza bruta hasta 4 herederos y 7 bienes, con una o dos herencias.

**Entrada:** herencias (dinero, deudas, cuotas y donaciones en vida), personas (aportación máxima, puntos y bienes no queridos), bienes (herencia o porcentajes, valor, carga y destino) y restricciones.

**Salida, una de tres:**

- `reparto`: asignaciones, saldos totales y por herencia, satisfacciones, explicaciones, `optimo` y versión del motor.
- `sin_solucion`: causas y salidas posibles.
- `falta_liquidez`: importe que falta y en qué herencia.

**Hecho cuando:** pasan los casos A, B y C y las pruebas aleatorias.
