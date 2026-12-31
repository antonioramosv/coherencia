# @coherencia/ui

Pantallas del heredero: inventario, preferencias, propuesta y estar de acuerdo o alegar. Solo presentación: reciben datos y avisan con funciones (`onEnviar`, `onAviso`...). No llaman a la API.

- `pnpm --filter @coherencia/ui demo`: vista previa con datos de ejemplo
- `pnpm --filter @coherencia/ui demo:build`: la misma, en un único HTML (`dist-demo/index.html`)
- `pnpm --filter @coherencia/ui test`: tests. Necesitan el motor compilado (`pnpm build`)

## Usarlo en la web

```css
@import "@coherencia/comun/tema.css";
@import "@coherencia/ui/estilos.css";
```

```tsx
import { PantallaPropuesta } from '@coherencia/ui';
```

- Con `integrada`, la pantalla no pinta la cabecera del proceso, su elemento `main` ni el aviso legal: los pone la app.
- `src/tipos.ts` define lo que necesita cada pantalla. `Propuesta` no tiene sitio para puntos ni límites ajenos.
- `regla` en `PantallaDecision` dice cómo se cierra el reparto. El acuerdo de todos trae sus textos; las demás reglas llegan con los suyos.
- `Anillo` y `Logotipo` son las piezas de la identidad. Los colores están en `packages/comun/tema.css`. El anillo es un apoyo: sus datos van siempre también en texto.
- `compartiria` es tan privado como los puntos: no debe llegar a nadie más, ni decir que no hubo coincidencia. Un bien compartido llega en `compartido`, y su riesgo, en `avisos`.
- Los textos están en `src/textos/es.ts`. Para otro idioma, `ProveedorTextos` con un objeto del tipo `Textos`.
- El servidor debe recalcular los puntos a partir de los niveles. Al integrar, `calcularPuntos`, `cupoDe` y `euros` deberían pasar a `packages/comun`.
- Faltan los estados de carga y de error, que dependen de la API, y la pantalla de reclamar o proponer un intercambio.
- Las fotos de la vista previa son de Unsplash, con su licencia gratuita.
- Los repartos de la vista previa salen del motor. Si cambian el motor o los datos, `vitest run -u` los actualiza.
