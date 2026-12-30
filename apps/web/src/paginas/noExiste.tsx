import { Enlace, Titulo } from '../componentes.tsx';
import { t } from '../textos/index.ts';

export const NoExiste = () => (
  <div className="grid gap-4">
    <Titulo>{t('app.noExiste')}</Titulo>
    <p>{t('app.noExisteAyuda')}</p>
    <p><Enlace a="/">{t('app.inicio')}</Enlace></p>
  </div>
);
