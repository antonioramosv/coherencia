import { SetMetadata } from '@nestjs/common';

export const SIN_DEMO = 'sinDemo';
/** La ruta no responde cuando la app está publicada como demo. */
export const SinDemo = () => SetMetadata(SIN_DEMO, true);
