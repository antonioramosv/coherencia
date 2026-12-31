import type { DetalleProceso } from '@coherencia/comun';
import { useState } from 'react';
import { useCambio } from '../api.ts';
import { Boton, Campo, Fallo, Tarjeta } from '../componentes.tsx';
import { t } from '../textos/index.ts';

const Persona = ({ p, x }: { p: DetalleProceso; x: DetalleProceso['participantes'][0] }) => {
  const [email, setEmail] = useState('');
  const cambio = useCambio(p.id);
  const invitar = async () => {
    await cambio.mutateAsync({ metodo: 'PATCH', ruta: `/participantes/${x.id}`, cuerpo: { nombre: x.nombre, email, version: x.version } });
    await cambio.mutateAsync({ metodo: 'POST', ruta: `/participantes/${x.id}/invitacion` });
  };
  return (
    <Tarjeta>
      <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); void invitar().catch(() => undefined); }}>
        <h2>{t('cuenta.sinAcceso', { nombre: x.nombre })}</h2>
        <p>{t('cuenta.sinAccesoAyuda')}</p>
        <Campo etiqueta={t('cuenta.correo')} type="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
        <Fallo error={cambio.error} />
        <p><Boton type="submit" estilo="secundario" disabled={cambio.isPending}>{t('cuenta.invitar')}</Boton></p>
      </form>
    </Tarjeta>
  );
};

/** Para quien coordina: personas que eliminaron su cuenta y a las que nadie representa. */
export const SinAcceso = ({ p }: { p: DetalleProceso }) => {
  if (p.miRol !== 'COORDINADOR' || p.fase === 'BORRADOR') return null;
  const representadas = new Set(p.participantes.map((x) => x.representaAId));
  return p.participantes.filter((x) => !x.email && !representadas.has(x.id)).map((x) => <Persona key={x.id} p={p} x={x} />);
};
