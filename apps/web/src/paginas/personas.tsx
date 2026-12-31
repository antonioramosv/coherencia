import type { DetalleProceso, Herencia } from '@coherencia/comun';
import { useState } from 'react';
import { useCambio } from '../api.ts';
import { Boton, Campo, Fallo, Opciones, Selector } from '../componentes.tsx';
import { t } from '../textos/index.ts';
import { CamposHerencia, deHerencia, herenciaVacia, paraEnviar } from './herencia.tsx';

type P = { p: DetalleProceso };

export const FormularioHerencia = ({ p, h, cerrar }: P & { h?: Herencia; cerrar: () => void }) => {
  const [f, setF] = useState(h ? deHerencia(h) : herenciaVacia);
  // La versión que se leyó al abrir: si alguien cambia algo mientras tanto, no se pisa
  const [version] = useState(h?.version);
  const cambio = useCambio(p.id);
  return (
    <form className="grid gap-5" onSubmit={(e) => {
      e.preventDefault();
      cambio.mutate(h ? { metodo: 'PATCH', ruta: `/herencias/${h.id}`, cuerpo: { ...paraEnviar(f), version } } : { metodo: 'POST', ruta: '/herencias', cuerpo: paraEnviar(f) }, { onSuccess: cerrar });
    }}>
      {h && <Campo etiqueta={t('herencia.nombre')} required maxLength={120} value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} />}
      <CamposHerencia valor={f} cambiar={setF} />
      <Fallo error={cambio.error} />
      <div className="flex flex-wrap gap-3">
        <Boton type="submit" disabled={cambio.isPending}>{t('app.guardar')}</Boton>
        <Boton estilo="discreto" onClick={cerrar}>{t('app.cancelar')}</Boton>
      </div>
    </form>
  );
};

type RolNuevo = 'HEREDERO' | 'REPRESENTANTE' | 'OBSERVADOR';
/** Con `representaA`, solo se añade a quien representa a esa persona. */
export const NuevaPersona = ({ p, representaA, cerrar }: P & { representaA?: string; cerrar: () => void }) => {
  const [f, setF] = useState({ nombre: '', email: '', rol: (representaA ? 'REPRESENTANTE' : 'HEREDERO') as RolNuevo, representaAId: representaA ?? '', esArbitro: false, interes: '' as '' | 'si' | 'no' });
  const cambio = useCambio(p.id);
  const herederos = p.participantes.filter((x) => x.rol === 'HEREDERO');
  return (
    <form className="grid gap-5" onSubmit={(e) => {
      e.preventDefault();
      const cuerpo = { nombre: f.nombre, email: f.email || null, rol: f.rol, representaAId: f.rol === 'REPRESENTANTE' ? f.representaAId : null, esArbitro: f.rol === 'OBSERVADOR' && f.esArbitro, interesPropio: f.rol === 'REPRESENTANTE' && f.interes === 'si' };
      cambio.mutate({ metodo: 'POST', ruta: '/participantes', cuerpo }, { onSuccess: cerrar });
    }}>
      <Campo etiqueta={t('personas.nombre')} required maxLength={80} autoComplete="off" autoFocus value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} />
      <Campo etiqueta={t('personas.correo')} opcional ayuda={t('personas.correoAyuda')} type="email" autoComplete="off" maxLength={254} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
      {!representaA && <Opciones titulo={t('personas.papel')} nombre="papel" valor={f.rol} cambiar={(rol) => setF({ ...f, rol })}
        opciones={(['HEREDERO', 'REPRESENTANTE', 'OBSERVADOR'] as const).filter((r) => r !== 'REPRESENTANTE' || herederos.length).map((valor) => ({ valor, texto: t(`personas.${valor}`), ayuda: t(`personas.${valor}Ayuda`) }))} />}
      {f.rol === 'REPRESENTANTE' && (
        <>
          {!representaA && <Selector etiqueta={t('personas.representaA')} valor={f.representaAId} cambiar={(representaAId) => setF({ ...f, representaAId })} opciones={herederos} />}
          <Opciones titulo={t('personas.interes')} nombre="interes" valor={f.interes} cambiar={(interes) => setF({ ...f, interes })} opciones={[
            { valor: 'no', texto: t('personas.interesNo') }, { valor: 'si', texto: t('personas.interesSi'), ayuda: t('personas.interesSiAyuda') },
          ]} />
          <p className="rounded-xl bg-verde-claro p-3">{t(f.interes === 'si' ? 'personas.interesAviso' : 'personas.avisoMenor')}</p>
        </>
      )}
      {f.rol === 'OBSERVADOR' && (
        <label className="flex min-h-12 cursor-pointer items-center gap-3">
          <input type="checkbox" className="size-5 shrink-0 accent-verde" checked={f.esArbitro} onChange={(e) => setF({ ...f, esArbitro: e.target.checked })} />
          {t('personas.arbitro')}
        </label>
      )}
      <Fallo error={cambio.error} />
      <div className="flex flex-wrap gap-3">
        <Boton type="submit" disabled={cambio.isPending}>{t('app.guardar')}</Boton>
        <Boton estilo="discreto" onClick={cerrar}>{t('app.cancelar')}</Boton>
      </div>
    </form>
  );
};
