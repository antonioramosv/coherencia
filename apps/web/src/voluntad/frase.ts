import { type Condicion, type DetalleProceso, euros } from '@coherencia/comun';
import { nombreDe } from '../componentes.tsx';
import { type Clave, t } from '../textos/index.ts';

const lista = new Intl.ListFormat('es', { type: 'conjunction' });
/** La condición en una frase, sin interpretar nada que no se haya indicado. */
export const frase = (p: DetalleProceso, c: Condicion): string => {
  const clave: Clave = c.tipo === 'BIEN_PARA' ? (c.pagaCarga ? 'vol.frase.BIEN_PARA_PAGA' : c.aparte ? 'vol.frase.BIEN_PARA' : 'vol.frase.BIEN_PARA_DENTRO')
    : c.tipo === 'DONACION' && c.dispensa ? 'vol.frase.DONACION_DISPENSA' : `vol.frase.${c.tipo}`;
  const texto = t(clave, {
    bien: c.bienes[0]?.nombre ?? '', bienes: lista.format(c.bienes.map((b) => `«${b.nombre}»`)), persona: nombreDe(p, c.participanteId), titular: c.titular ?? '', importe: euros(c.importeCent ?? 0),
  });
  return c.otroDonante && !c.dispensa ? t('vol.frase.dos', { frase: texto }) : texto;
};
