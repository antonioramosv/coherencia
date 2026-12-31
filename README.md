<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="apps/web/public/simbolo-claro.svg">
    <img src="apps/web/public/simbolo.svg" alt="" width="88">
  </picture>
</p>

<h1 align="center">Coherencia</h1>

<p align="center">Repartir una herencia entre todos, con un criterio que cualquiera puede entender.</p>

<p align="center"><a href="https://coherencia-one.vercel.app">coherencia-one.vercel.app</a></p>

Muchas herencias se atascan porque alguien siente que no le escucharon o que nadie explicó el reparto. En Coherencia, la familia reúne los bienes, cada persona dice en privado qué le importa y un algoritmo propone el reparto más equilibrado posible. La decisión siempre es de la familia.

![Propuesta de Ana: recibe el piso y aporta 40.000 € para completar una parte de 110.000 €](docs/capturas/propuesta.png)

## Cómo funciona

1. **Inventario.** Los bienes, con fotos, documentos, valor y mapa. Los inmuebles se identifican con los datos públicos del Catastro.
2. **Preferencias.** Cada heredero marca lo que le importa y cuánto dinero podría aportar. Mientras se recogen, nadie más las ve, tampoco quien coordina.
3. **Propuesta.** Quién recibe cada bien, qué dinero lo compensa y por qué.
4. **Alegaciones.** Quien no está conforme lo dice por escrito y recibe respuesta. También se pueden proponer intercambios o convocar una reunión.
5. **Acuerdo.** Cada persona acepta o alega. Al cerrar, se genera un PDF para llevar al notario.

![Inventario de una herencia de 330.000 €, dividida en inmuebles, objetos y dinero](docs/capturas/inventario.png)

## Simulador

Cada persona puede probar repartos por su cuenta: coloca los bienes en la rueda y ve al momento cuánto recibiría o aportaría cada uno. La simulación no se guarda ni sale de su navegador.

![Simulador con los seis bienes repartidos entre Ana, Bruno y Carla](docs/capturas/simulador.png)

## Un ejemplo

Ana, Bruno y Carla heredan a partes iguales 90.000 € y seis bienes. En total, 330.000 €: 110.000 € para cada uno. Ana puede aportar hasta 40.000 €.

| | Recibe | Valor de los bienes | Dinero |
|---|---|---:|---:|
| **Ana** | Piso | 150.000 € | aporta 40.000 € |
| **Bruno** | Finca y reloj | 66.000 € | recibe 44.000 € |
| **Carla** | Coche, joyas y piano | 24.000 € | recibe 86.000 € |

Cada uno termina con 110.000 € y con el bien que más quería. Es uno de los [casos de prueba](packages/motor/test/casos.test.ts) del motor.

## El motor de reparto

- **Primero, quien sale peor parado.** Busca que la persona menos satisfecha quede lo mejor posible, después la siguiente, y así con todas.
- **Las cuentas cuadran al céntimo.** El dinero se guarda en céntimos enteros. Si algo no suma, no hay propuesta.
- **Pedir lo imposible no da ventaja.** En 1.500 repartos simulados, poner la mitad de los puntos en un bien inalcanzable beneficiaba a quien lo hacía en 1.094. Con la fórmula actual, en 6.
- **Respeta el testamento.** Admite legados, donaciones en vida, usufructos y bienes que no se pueden vender.
- **Varias herencias a la vez.** Las de ambos padres, por ejemplo, pueden compensarse entre sí.
- **Si no hay reparto posible, dice qué lo impide** y qué opciones quedan.

Usa programación lineal entera con [HiGHS](https://highs.dev). Los tests comparan sus resultados con los de fuerza bruta en casos aleatorios. Las explicaciones salen de plantillas, sin IA generativa.

## Pensada para familias que no se llevan bien

- El servidor protege las preferencias. Si quien coordina también hereda, nunca ve las ajenas.
- Las decisiones quedan en un registro que la propia base de datos impide modificar.
- Nombres, importes, preferencias, mensajes, fotos y documentos se guardan cifrados (AES-256-GCM), con la clave maestra fuera de la base de datos.
- El silencio no cuenta como un sí.
- Cada persona puede descargar sus datos y eliminar su cuenta.

## Probarla en local

Necesitas Node 22, [pnpm](https://pnpm.io/es/installation) y Docker.

```bash
git clone https://github.com/antonioramosv/coherencia.git
cd coherencia
pnpm install
docker compose up -d
cp apps/api/.env.example apps/api/.env
pnpm --filter @coherencia/api generate
pnpm --filter @coherencia/api migrate
pnpm build
pnpm seed
pnpm dev
```

`pnpm seed` crea una familia ficticia con un reparto en cada fase. Para entrar:

1. Abre http://localhost:5173 y escribe `marta@vidal.example`, que coordina, o `ana@vidal.example`, que hereda.
2. Abre el enlace que llega a http://localhost:8025. No hay contraseñas, y ningún correo sale de tu ordenador.

## Código

TypeScript en todo el proyecto: React y Vite en la web, NestJS y Prisma en la API, y PostgreSQL.

| Carpeta | Contenido |
|---|---|
| [`apps/web`](apps/web) | Aplicación web |
| [`apps/api`](apps/api) | API, permisos y base de datos |
| [`packages/motor`](packages/motor) | Motor de reparto, sin base de datos ni red |
| [`packages/catastro`](packages/catastro) | Consultas al Catastro |
| [`packages/documento`](packages/documento) | PDF final |
| [`packages/ui`](packages/ui) | Pantallas del heredero |
| [`packages/comun`](packages/comun) | Esquemas y tipos compartidos |

```bash
pnpm test                                                          # todos los tests
pnpm --filter @coherencia/web exec playwright install chromium     # solo la primera vez
pnpm --filter @coherencia/web e2e                                  # recorrido en el navegador
```

La [especificación](COHERENCIA.md) describe el producto, y las [decisiones](docs/decisiones.md) explican el porqué de cada regla.

## Estado y límites

Proyecto personal, sin fines comerciales.

- Aplica las reglas del Código Civil y de Galicia. En otros territorios con derecho propio solo sirve el inventario.
- El Catastro no cubre el País Vasco ni Navarra. Allí los inmuebles se añaden a mano.
- No calcula impuestos ni legítimas, y no sustituye a un abogado o notario.
