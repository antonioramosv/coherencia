import type { Cierre, DetalleProceso } from '@coherencia/comun';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { consultas, useCambio } from '../api.ts';
import { AreaTexto, Boton, Fallo, Tarjeta } from '../componentes.tsx';
import { useFase } from '../patrimonio/Gestion.tsx';
import { t } from '../textos/index.ts';

export const enlaceDocumento = (id: string) => `/api/procesos/${id}/cierre/documento`;

/** En pausa, sin acuerdo o cerrado: por qué, y qué se puede hacer ahora. */
export const Final = ({ p, c }: { p: DetalleProceso; c?: Cierre }) => {
  const cambio = useCambio(p.id);
  const fase = p.fase as 'PAUSADO' | 'SIN_ACUERDO' | 'CERRADO';
  return (
    <section className="grid content-start gap-5 rounded-2xl bg-verde p-6 text-white lg:p-8">
      <h2 className="text-[1.6rem] text-balance lg:text-[1.9rem]">{t(`fin.${fase}`)}</h2>
      {c?.nota && <p className="border-l-4 border-white/60 pl-4 whitespace-pre-line wrap-anywhere">{c.nota}</p>}
      {fase !== 'PAUSADO' && <p>{t(`fin.${fase}Ayuda`)}</p>}
      <div className="flex flex-wrap gap-3">
        {c?.hayDocumento && <a href={enlaceDocumento(p.id)} className="inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-white px-5 py-2 text-center font-semibold text-verde no-underline sm:w-auto">{t('fin.documento')}</a>}
        {p.miRol === 'COORDINADOR' && fase !== 'CERRADO' && <button type="button" disabled={cambio.isPending} onClick={() => cambio.mutate({ metodo: 'POST', ruta: '/cierre/retomar', cuerpo: {} })} className="min-h-12 w-full cursor-pointer rounded-lg border-2 border-white px-5 py-2 font-semibold disabled:opacity-60 sm:w-auto">{t('fin.retomar')}</button>}
      </div>
      <Fallo error={cambio.error} />
    </section>
  );
};
export const FinalDe = ({ p }: { p: DetalleProceso }) => <Final p={p} c={useQuery(consultas.cierre(p.id)).data} />;

/** Dos salidas que se pueden deshacer. Quien participa lee el motivo. */
export const Parar = ({ p }: { p: DetalleProceso }) => {
  const [a, setA] = useState<'PAUSADO' | 'SIN_ACUERDO' | null>(null);
  const [motivo, setMotivo] = useState('');
  const fase = useFase(p.id);
  return (
    <Tarjeta>
      <h3>{t('parar.titulo')}</h3>
      {!a ? (
        <div className="grid justify-items-start">
          <Boton estilo="discreto" onClick={() => setA('PAUSADO')}>{t('parar.PAUSADO')}</Boton>
          <Boton estilo="discreto" onClick={() => setA('SIN_ACUERDO')}>{t('parar.SIN_ACUERDO')}</Boton>
        </div>
      ) : (
        <form className="mt-2 grid gap-4" onSubmit={(e) => { e.preventDefault(); fase.mutate({ a, motivo }); }}>
          <p>{t(`parar.${a}Ayuda`)}</p>
          <AreaTexto etiqueta={t('parar.motivo')} ayuda={t('prop.motivoVisible')} required maxLength={500} autoFocus value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <Fallo error={fase.error} />
          <div className="flex flex-wrap gap-3">
            <Boton type="submit" disabled={fase.isPending}>{t(`parar.${a}`)}</Boton>
            <Boton estilo="discreto" onClick={() => setA(null)}>{t('app.cancelar')}</Boton>
          </div>
        </form>
      )}
    </Tarjeta>
  );
};
