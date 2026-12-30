# Coherencia

Aplicación web para repartir una herencia por fases. La especificación (`COHERENCIA.md`, pendiente de añadir) es la fuente de verdad, con la ampliación propuesta en `docs/ampliacion.md`. Los huecos resueltos están en `docs/decisiones.md`.

## Estado

Hito 1 (motor de reparto), pendiente del visto bueno al plan de `docs/plan-hito-1.md`. Un hito cada vez: no se empieza el siguiente sin que Antonio lo pida y sin que pasen los tests del actual.

## Comandos

Disponibles cuando se cree el monorepo, en el Hito 1:

- `pnpm install`
- `pnpm test`: todos los tests
- `pnpm --filter @coherencia/motor test`: solo el motor
- `pnpm typecheck`

## Estructura

- `packages/motor`: motor de reparto, puro (Hito 1)
- `packages/comun`: esquemas Zod, tipos y formato de dinero (Hito 2)
- `apps/api`: NestJS y Prisma (Hito 2)
- `apps/web`: React y Vite (Hito 2)
- `docs/`: decisiones, planes, ampliación y prototipos

## Reglas que no se pueden romper

1. **Dinero en céntimos enteros.** Cuotas como fracciones de enteros. Nunca coma flotante para importes. El solucionador trabaja con decimales por dentro, así que todo resultado suyo se recalcula y comprueba con enteros.
2. **Preferencias secretas en fase abierta**, también para el coordinador. Se aplica en el servidor: 403, y sin filtrarlas por otro endpoint, evento, correo, log o mensaje de error.
3. **Eventos solo de inserción**, también en la base de datos. Nunca contienen puntos ni motivos privados.
4. **`fase` cambia en un único servicio.** Cada transición valida sus condiciones y escribe su evento en la misma transacción.
5. **El motor es puro**: sin base de datos ni red. No depende de `apps/` ni del orden de entrada.
6. **`Σ saldos = L` siempre**, con `L` como dinero de todas las herencias del proceso. Si falla, error y ningún resultado.

## Convenciones

- Dominio en español en código y base de datos; términos técnicos en inglés.
- TypeScript estricto.
- Textos de interfaz serenos y con el vocabulario de la sección 7 ("aportas / recibes", "tu parte", "propuesta").
- Explicaciones con plantillas, nunca con IA generativa, y sin revelar puntos ajenos.
- Si algo no está definido: la opción más simple, anotada en `docs/decisiones.md`. Se pregunta solo si afecta al dinero, a la privacidad o a las reglas del reparto.
