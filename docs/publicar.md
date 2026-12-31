# Qué falta para publicar

Revisado el 31 de diciembre de 2026 con fuentes públicas. No sustituye a un profesional.

## Hecho

- Ver, corregir y descargar los datos, y eliminar la cuenta.
- Política de privacidad y condiciones, enlazadas en todas las páginas y en la invitación.
- Una sola cookie, de sesión, que no necesita aviso.

## Para enseñarla como demo, con datos ficticios

- Indicar el responsable y un correo de contacto: `VITE_RESPONSABLE` y `VITE_CONTACTO` (art. 13 del RGPD).
- Que la demo sin registro no permita subir datos reales, y que se vacíe sola.
- Decidir si se admiten registros. Si se admiten, ya hay datos reales y aplica todo lo siguiente.

## Para que la use una familia de verdad

- **Alojamiento.** El contrato de tratamiento de datos de [Vercel](https://vercel.com/legal/dpa.md) solo menciona los planes Pro y Enterprise. Sin ese contrato (art. 28) no se pueden alojar datos reales en Hobby. En Neon y Brevo hay que confirmar que el suyo cubre el plan gratuito.
- **Transferencias a Estados Unidos.** El marco UE-EE. UU. [seguía en vigor en noviembre de 2026](https://captaincompliance.com/education/eu-us-data-privacy-framework-litigation-status-2026/), con un recurso pendiente. Al elegir proveedor, comprobar que está adherido y completar la política de privacidad.
- **Plazo de conservación.** Ya está hecho, pero hay que programar una llamada diaria a `GET /api/tareas/diarias` con `Authorization: Bearer $CRON_SECRET`. Sin ella no se avisa ni se borra nada.
- **Papeles.** Registro de actividades (art. 30), análisis de riesgos y qué hacer ante una brecha: avisar a la AEPD en 72 horas (art. 33).
- **Copias de seguridad.** Cifradas, y con un plazo tras el que también desaparece lo eliminado.
- **Revisión profesional** de los textos legales.

## No hace falta mientras sea personal y gratuita

- El aviso legal de la LSSI: [no se aplica a una web personal sin actividad económica](https://www.legalitas.com/actualidad/requisitos-legales-para-web-o-blog).
- La ley de accesibilidad (Ley 11/2023): [las microempresas de servicios están exentas](https://www.fieldfisher.com/es-es/locations/espana/actualidad/accesibilidad-obligatoria-claves-de-la-transposicion-accesibility-act). Aun así, las pantallas pasan la revisión automática WCAG 2.2 AA.
