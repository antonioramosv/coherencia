# Qué falta para publicar

Revisado el 31 de diciembre de 2026 con fuentes públicas. No sustituye a un profesional.

## Hecho

- Ver, corregir y descargar los datos, y eliminar la cuenta.
- Política de privacidad y condiciones, enlazadas en todas las páginas y en la invitación.
- Una sola cookie, de sesión, que no necesita aviso.
- Datos y archivos cifrados, límites de peticiones y cabeceras de seguridad (SE-1 a SE-14 en `docs/decisiones.md`).

## Seguridad al publicar

1. **`CLAVE_MAESTRA`.** Crearla con `openssl rand -base64 32` y ponerla solo como variable secreta del servidor. Guardar una copia en un gestor de contraseñas, nunca junto a las copias de la base de datos ni en el repositorio. **Si se pierde, los datos no se recuperan.**
2. **`CRON_SECRET`.** Se crea igual. Es otra clave distinta.
3. **`DATABASE_URL`** con `sslmode=verify-full`, como [recomienda Neon](https://neon.com/docs/connect/connect-securely). La API lo exige. `prisma migrate` no verifica el certificado aunque se le pida (comprobado en local con la versión 7.10.1), así que se lanzan desde el servidor de compilación de Vercel, no desde una red cualquiera.
4. **`PROXIES=1`** detrás de Vercel. Con 0, todas las visitas parecen la misma y comparten límite; con más de los que hay, cualquiera podría saltárselo.
5. **Verificación en dos pasos** en GitHub, Vercel, Neon, Brevo y el correo de quien administra. Quien entre en Vercel puede leer la clave.
6. **Web y API en el mismo dominio**, con `/api` redirigido a la API.
7. **`ADMINISTRADORES`**, con el correo de quien administra (varios, separados por comas), y **`CONTACTO`**, a donde llega el formulario de contacto. Van en el alojamiento, no en el repositorio, y no se enseñan a nadie. `CORREO_DE` lo ve quien recibe un correo si el dominio está autenticado en Brevo: entonces no debe ser ninguno de los dos. Sin `ADMINISTRADORES` nadie puede autorizar correos. Quien entre en ese buzón puede administrar: necesita verificación en dos pasos.
8. **`REGISTRO`** se deja vacío mientras sea solo por invitación. Con `abierto` puede registrarse cualquiera.

Para empezar: entrar con el correo de `ADMINISTRADORES`, abrir «Administración» en el menú personal y autorizar los primeros correos.

Para cambiar la clave maestra: la nueva en `CLAVE_MAESTRA`, la antigua en `CLAVE_MAESTRA_ANTERIOR`, arrancar una vez y quitar la antigua. Si se sospecha que alguien tiene la clave y también una copia de los datos, cambiarla no protege esa copia.

**Qué no cubre el cifrado:** a quien controle el servidor en marcha, que tiene la clave; a quien entre en el correo de una persona, que puede entrar en su cuenta; y las fechas, los estados y las cuotas, que se guardan sin cifrar.

## Cómo se publica

El proyecto `coherencia` de Vercel publica la rama por defecto. `vercel.json` lo define todo: `pnpm build:vercel` compila, aplica las migraciones y crea el almacén de archivos; la web se sirve como archivos y la API, como una función en Fráncfort. La tarea diaria se lanza a las 4:00 UTC.

| Variable | Valor |
|---|---|
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `AWS_*` | Las pone Neon al conectar la base de datos. La API cambia `sslmode=require` por `verify-full` |
| `APP_URL` | La dirección pública, con `https://` |
| `CLAVE_MAESTRA`, `CRON_SECRET` | Secretas y distintas |
| `PROXIES` | `1` |
| `SMTP_URL`, `SMTP_USUARIO`, `SMTP_CLAVE`, `CORREO_DE` | `smtp://smtp-relay.brevo.com:587`, los datos de Brevo y un remitente verificado. Mientras el dominio no esté autenticado, Brevo lo cambia por una dirección suya, y la app no lo pone en ningún otro sitio del correo. Al autenticarlo, tiene que ser otro que no sea el de quien administra |
| `VITE_RESPONSABLE` | Quién responde de los datos (art. 13 del RGPD) |
| `ADMINISTRADORES`, `CONTACTO` | Quién administra y a qué correo llega el formulario de contacto (paso 7) |

## Para que la use una familia de verdad

- **Alojamiento.** El contrato de tratamiento de datos de [Vercel](https://vercel.com/legal/dpa.md) solo menciona los planes Pro y Enterprise. Sin ese contrato (art. 28) no se pueden alojar datos reales en Hobby. En Neon y Brevo hay que confirmar que el suyo cubre el plan gratuito.
- **Transferencias a Estados Unidos.** El marco UE-EE. UU. [seguía en vigor en noviembre de 2026](https://captaincompliance.com/education/eu-us-data-privacy-framework-litigation-status-2026/), con un recurso pendiente. Al elegir proveedor, comprobar que está adherido y completar la política de privacidad.
- **Papeles.** Registro de actividades (art. 30), análisis de riesgos y qué hacer ante una brecha: avisar a la AEPD en 72 horas (art. 33).
- **Copias de seguridad.** Cifradas, y con un plazo tras el que también desaparece lo eliminado.
- **Revisión profesional** de los textos legales.

## No hace falta mientras sea personal y gratuita

- El aviso legal de la LSSI: [no se aplica a una web personal sin actividad económica](https://www.legalitas.com/actualidad/requisitos-legales-para-web-o-blog).
- La ley de accesibilidad (Ley 11/2023): [las microempresas de servicios están exentas](https://www.fieldfisher.com/es-es/locations/espana/actualidad/accesibilidad-obligatoria-claves-de-la-transposicion-accesibility-act). Aun así, las pantallas pasan la revisión automática WCAG 2.2 AA.
