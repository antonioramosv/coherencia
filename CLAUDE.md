# Coherencia

Aplicación web para repartir una herencia por fases. La especificación (`COHERENCIA.md`) es la fuente de verdad. Los huecos resueltos están en `docs/decisiones.md`.

## Estado

Hitos 1 (motor de reparto), 2 (base), 3 (patrimonio), 4 (voluntad y preferencias), 5 (propuesta), 6 (acuerdo y cierre) y 7 (pulido y datos de demostración) terminados. Es el último de la especificación. Publicada en https://coherencia-one.vercel.app (`docs/publicar.md`): lo que entra en la rama por defecto se publica solo.

## Comandos

- `pnpm install`
- `docker compose up -d`: PostgreSQL y Mailpit (los correos se ven en http://localhost:8025)
- `cp apps/api/.env.example apps/api/.env`, `pnpm --filter @coherencia/api generate` y `pnpm --filter @coherencia/api migrate`: la primera vez
- `pnpm seed`: datos de demostración, la familia Vidal con un reparto en cada fase. Después de `pnpm build`. Repetirlo los deja como al principio
- `pnpm --filter @coherencia/api reset`: vacía la base local. Hace falta si es anterior al cifrado; después, `pnpm seed`
- Para crear cuentas en local fuera de los datos de demostración: `REGISTRO=abierto`, o tu correo en `ADMINISTRADORES`, en `apps/api/.env`
- `pnpm dev`: API en el puerto 3000 y web en http://localhost:5173
- `pnpm build` y después `pnpm typecheck`: los paquetes se usan compilados
- `pnpm test`: todos los tests. Los de la API necesitan PostgreSQL y crean su propia base
- `pnpm --filter @coherencia/web e2e`: recorrido en el navegador, después de `pnpm build`
- `pnpm --filter @coherencia/motor test`: solo el motor
- `MOTOR_RUNS=5000 pnpm --filter @coherencia/motor test`: más pruebas aleatorias (300 por defecto)

## Estructura

- `packages/motor`: motor de reparto, puro (Hito 1)
- `packages/comun`: esquemas Zod, tipos y formato de dinero (Hito 2)
- `packages/catastro`: consultas al Catastro. Pocas y espaciadas: bloquea la IP. Los tests usan respuestas grabadas
- `packages/documento`: PDF final, con acuerdo o sin él, e historial de alegaciones. No conoce la API
- `packages/ui`: pantallas del heredero, sin conexión a la API. La web ya usa las del inventario y las preferencias
- `apps/api`: NestJS y Prisma. El patrimonio está en `src/patrimonio`; las fotos y documentos, en `ARCHIVOS_DIR`
- `apps/api/src/alegaciones`: circuito único de alegaciones y acuerdos para todas las fases (AL-1 a AL-15). Las reglas están en `reglas.ts`
- `apps/api/src/mensajes`: mensajes individuales y del grupo de cada herencia (MS-1 a MS-12). Los individuales nunca salen por un evento, correo o log
- `apps/api/src/voluntad` y `apps/api/src/preferencias`: condiciones de origen y fase 2 (VP-1 a VP-13). Solo `puedeLeerlas` da acceso a respuestas ajenas
- `apps/api/src/cuenta` y `apps/web/src/cuenta`: perfil, sesiones, relevo de la coordinación y eliminación (CU-1 a CU-12). Solo `BorradoService` borra un proceso. Una tabla nueva que cuelgue de un proceso se añade allí, y los datos personales, en `DatosService`
- `apps/api/src/administracion` y `apps/web/src/administracion`: panel de administración (AD-1 a AD-11). `AdminGuard` protege todo `/api/admin`, y cada cambio se anota en `RegistroAdmin`. Quién puede registrarse está en `apps/api/src/acceso/registro.ts`
- `apps/api/src/contacto` y `apps/web/src/contacto`: formulario para escribir al responsable (AD-10). Su correo nunca sale en la web ni en un correo a otra persona
- `apps/api/src/campana` y `apps/web/src/campana`: lo que espera una decisión y las novedades (UI-16 a UI-18). Una fase nueva añade ahí lo suyo
- `apps/api/src/conservacion`: cuánto se guarda un reparto cerrado, avisos y borrado (CI-14, PU-1 a PU-5). La tarea diaria nunca borra sin los cuatro avisos entregados
- `apps/api/src/demo`: la demo, a la que solo se entra con enlace, con una copia de los datos por visita (DE-1 a DE-5), y los datos de `pnpm seed`. Tras cambiar el esquema o `familia.ts`, `pnpm demo:plantilla`. Una ruta que mande correo o invite lleva `@SinDemo()`. `Usuario.demoId` distingue a los personajes de las cuentas normales
- `apps/api/src/vercel.ts` y `api/index.js`: la API como función de Vercel. Lo que siga tras responder va en `waitUntil`
- `apps/api/src/demo/familia.ts`: los datos de `pnpm seed`. Los usa también `e2e/teclado.spec.ts`, que recorre las tareas de quien hereda solo con teclado
- `apps/api/src/cifrado`: cifrado de la base de datos y los archivos (SE-1 a SE-7). Un campo nuevo se clasifica en `campos.ts`; importes, booleanos y JSON se convierten con `valores.ts`. No se puede buscar, sumar ni ordenar en SQL por un campo cifrado
- `apps/api/src/comun/limite.ts` y `topes.ts`: límites de peticiones y de tamaño (SE-8). Una ruta costosa lleva su propio `@Limitar`
- `vercel.json`: cabeceras de seguridad. Un origen nuevo se añade ahí, y el recorrido las usa
- `docs/publicar.md`: qué falta para publicar
- `apps/api/src/propuesta`: cálculo, versiones y taller (PR-1 a PR-14). Todo lo que sale de `entrada` y `resultado`, que llevan puntos y límites, pasa por `vista.ts`
- `apps/api/src/simulador` y `apps/web/src/simulador`: la rueda para probar repartos (SI-1 a SI-6). Las cuentas están en `packages/motor/src/simular.ts` y se hacen en el navegador, que importa `@coherencia/motor/simular` y nunca el motor entero. Ninguna simulación llega al servidor
- `apps/api/src/cierre` y `apps/web/src/acuerdo`: respuestas, intercambios, puesta en común, cierre y PDF final (CI-1 a CI-14). Los cambios acordados pasan por `propuesta/cambios.service.ts`, que nunca dice si se supera un límite
- `apps/api/src/procesos/foto.ts`: contenido congelado del inventario y su traducción a la entrada del motor
- `apps/web`: React y Vite. El menú y los módulos están en `src/marco.tsx`, y las piezas de la cabecera (recorrido, buscador, cambio de herencia, menú personal), en `src/armazon`. Donde salga una persona, `src/personas/Persona.tsx` pone su foto o sus iniciales; un módulo con varias pantallas las lleva en `secciones`, y `Vistas` alterna dos vistas de la misma pantalla. En el recorrido, `e2e/red.mjs` simula el Catastro y el mapa
- `apps/web/src/inicio`: página de inicio, lo que ve quien llega sin sesión (UI-28 a UI-30). Su ejemplo está en `ejemplo.ts` y no usa la API
- `docs/`: decisiones, planes, ampliación y prototipos

## Reglas que no se pueden romper

1. **Dinero en céntimos enteros.** Cuotas como fracciones de enteros. Nunca coma flotante para importes. El solucionador trabaja con decimales por dentro, así que todo resultado suyo se recalcula y comprueba con enteros.
2. **Preferencias secretas en fase abierta**, también para el coordinador. Se aplica en el servidor: 403, y sin filtrarlas por otro endpoint, evento, correo, log o mensaje de error.
3. **Eventos solo de inserción**, también en la base de datos. Nunca contienen puntos ni motivos privados.
4. **`fase` cambia en un único servicio.** Cada transición valida sus condiciones y escribe su evento en la misma transacción.
5. **El motor es puro**: sin base de datos ni red. No depende de `apps/` ni del orden de entrada.
6. **`Σ saldos = L` siempre**, con `L` como dinero de todas las herencias del proceso. Si falla, error y ningún resultado.
7. **Los datos de las personas nunca se guardan sin cifrar**, y ninguna clave va en el repositorio.

## Convenciones

- Toda transición de fase hacia delante comprueba `FasesService.alegacionesPendientes`.
- Toda ruta con `:procesoId` pasa por `ProcesoGuard`: 404 a quien no participa y solo coordinación en los cambios. `@Permitir(...)` lo amplía.
- Los textos de la web van en `apps/web/src/textos/es.json`, según las pautas de `docs/textos.md`.
- El ordenador es el acceso principal, y todo funciona también a 320 px. `revisar` lo comprueba en el recorrido.
- Dominio en español en código y base de datos; términos técnicos en inglés.
- TypeScript estricto.
- Textos de interfaz serenos y con el vocabulario de la sección 7 ("aportas / recibes", "tu parte", "propuesta").
- Explicaciones con plantillas, nunca con IA generativa, y sin revelar puntos ajenos.
- Si algo no está definido: la opción más simple, anotada en `docs/decisiones.md`. Se pregunta solo si afecta al dinero, a la privacidad o a las reglas del reparto.
