# Decisiones

Huecos de la especificación resueltos con la opción más simple. Todas se pueden cambiar.

| N.º | Fecha | Decisión | Motivo |
|---|---|---|---|
| 1 | 2026-12-30 | La parte de cada heredero (`q_i · N`) se redondea a céntimos **antes** de calcular, por mayor resto y con desempate por identificador. | Los saldos salen enteros, suman `L` exactamente y el límite de aportación se cumple al céntimo. Redondear al final podría superarlo en 1 céntimo. |
| 2 | 2026-12-30 | "Recibe exactamente su cuota" significa exacta al céntimo tras ese redondeo. | 100,00 € entre tres no se puede dividir de forma exacta. |
| 3 | 2026-12-30 | El desempate final recorre los bienes por identificador y da cada uno al heredero de identificador menor entre las soluciones empatadas. | La especificación pide un orden fijo, pero no dice cuál. |
| 4 | 2026-12-30 | El cálculo se corta por un número fijo de pasos, y los 30 segundos quedan como tope de seguridad. | Un corte por reloj daría resultados distintos según el ordenador. |
| 5 | 2026-12-30 | En copropiedad, los puntos cuentan en proporción al porcentaje. | La especificación solo define el efecto en el dinero. |
| 6 | 2026-12-30 | Un ajuste manual que supera la aportación máxima de alguien no se puede publicar. | La restricción 4 no prevé excepciones. |
| 7 | 2026-12-30 | El repositorio es público. | Decisión de Antonio. |
| 8 | 2026-12-30 | Los puntos de un legado aparte no cuentan en la satisfacción. | Esa persona lo recibe por voluntad del testador, no por el reparto. |
| 9 | 2026-12-30 | Si una donación en vida supera la parte de quien la recibió, el motor se detiene y lo explica. | Decidir si debe devolver algo es una cuestión legal. |
