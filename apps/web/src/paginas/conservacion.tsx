import { type DetalleProceso, PLAZOS_CONSERVACION } from '@coherencia/comun';
import { useState } from 'react';
import { useCambio } from '../api.ts';
import { Boton, Fallo, Selector, Tarjeta } from '../componentes.tsx';
import { dia, t } from '../textos/index.ts';

const SIEMPRE = 'siempre';
const textoDe = (meses: number | null) => (meses === null ? t('conserva.siempre') : meses % 12 ? t('conserva.meses', { n: meses }) : meses === 12 ? t('conserva.ano') : t('conserva.anos', { n: meses / 12 }));

export const SelectorConservacion = ({ valor, cambiar }: { valor: number | null; cambiar: (meses: number | null) => void }) => (
  <div>
    <Selector etiqueta={t('conserva.cuanto')} vacio={null} valor={String(valor ?? SIEMPRE)} cambiar={(v) => cambiar(v === SIEMPRE ? null : Number(v))} opciones={[...PLAZOS_CONSERVACION, null].map((m) => ({ id: String(m ?? SIEMPRE), nombre: textoDe(m) }))} />
    {valor !== null && <p className="mt-1 text-base text-suave">{t('conserva.ayuda')}</p>}
  </div>
);

/** Lo ven todos; lo cambia quien coordina, también después del cierre. */
export const Conservacion = ({ p }: { p: DetalleProceso }) => {
  const [meses, setMeses] = useState<number | null>();
  const cambio = useCambio(p.id);
  return (
    <Tarjeta>
      <h3>{p.borrarEl ? t('conserva.seBorra', { fecha: dia(p.borrarEl) }) : t('conserva.titulo', { plazo: textoDe(p.conservarMeses) })}</h3>
      {meses === undefined ? (
        <>
          {p.borrarEl && <p className="text-suave">{t('conserva.descarga')}</p>}
          {p.miRol === 'COORDINADOR' && <Boton estilo="discreto" onClick={() => setMeses(p.conservarMeses)}>{t('conserva.cambiar')}</Boton>}
        </>
      ) : (
        <form className="mt-3 grid gap-4" onSubmit={(e) => { e.preventDefault(); cambio.mutate({ metodo: 'PUT', ruta: '/conservacion', cuerpo: { version: p.version, meses } }, { onSuccess: () => setMeses(undefined) }); }}>
          <SelectorConservacion valor={meses} cambiar={setMeses} />
          <Fallo error={cambio.error} />
          <div className="flex flex-wrap gap-3">
            <Boton type="submit" disabled={cambio.isPending}>{t('app.guardar')}</Boton>
            <Boton estilo="discreto" onClick={() => setMeses(undefined)}>{t('app.cancelar')}</Boton>
          </div>
        </form>
      )}
    </Tarjeta>
  );
};
