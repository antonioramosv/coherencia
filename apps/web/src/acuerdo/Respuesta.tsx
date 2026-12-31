import type { PropuestaPublicada } from '@coherencia/comun';
import { es, fraseResumen } from '@coherencia/ui';
import { useState } from 'react';
import { reservadaA } from '../alegaciones/Nueva.tsx';
import { useCambio } from '../api.ts';
import { AreaTexto, Boton, Enlace, Fallo, Nota, Opciones, Tarjeta } from '../componentes.tsx';
import { momento, t } from '../textos/index.ts';
import { Casillas, type PC } from './comun.tsx';

type Con = PC & { x: PropuestaPublicada };

const Alegar = ({ p, c, x, cerrar }: Con & { cerrar: () => void }) => {
  const cambio = useCambio(p.id);
  const [motivo, setMotivo] = useState('');
  const [conformes, setConformes] = useState<string[]>([]);
  const [quien, setQuien] = useState<'reservada' | 'todos'>('reservada');
  const bienes = new Map<string, { nombre: string; para: string[] }>();
  for (const y of x.personas) for (const b of y.bienes) bienes.set(b.id, { nombre: b.nombre, para: [...(bienes.get(b.id)?.para ?? []), y.nombre] });
  return (
    <form className="grid gap-6" onSubmit={(e) => { e.preventDefault(); cambio.mutate({ metodo: 'PUT', ruta: '/cierre/respuesta', cuerpo: { numero: c.numero, decision: 'ALEGA', motivo, conformes, paraTodos: quien === 'todos' } }, { onSuccess: cerrar }); }}>
      <h2>{t('acu.alegar')}</h2>
      <AreaTexto etiqueta={t('acu.motivo')} ayuda={t('acu.motivoAyuda')} rows={5} required maxLength={3000} autoFocus value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      <Opciones titulo={t('ale.quien')} nombre="quien" valor={quien} cambiar={setQuien} opciones={[
        { valor: 'reservada', texto: reservadaA(p), ayuda: t('ale.reservadaAyuda') },
        { valor: 'todos', texto: t('ale.paraTodos'), ayuda: t('ale.paraTodosAyuda') },
      ]} />
      <Casillas titulo={t('acu.conformes')} ayuda={t('acu.conformesAyuda')} marcadas={conformes} cambiar={setConformes} opciones={[
        { id: 'INVENTARIO', nombre: t('acu.elInventario') },
        ...[...bienes].map(([id, b]) => ({ id: `DESTINO:${id}`, nombre: t('acu.bienPara', { bien: b.nombre, nombres: new Intl.ListFormat('es').format(b.para) }) })),
        ...x.fuera.map((b) => ({ id: `DESTINO:${b.id}`, nombre: `${b.nombre}: ${t(`prop.${b.destino}`).toLowerCase()}` })),
        { id: 'COMPENSACIONES', nombre: t('acu.elDinero') },
      ]} />
      <Fallo error={cambio.error} />
      <div className="flex flex-wrap gap-3">
        <Boton type="submit" disabled={cambio.isPending}>{t('ale.enviar')}</Boton>
        <Boton estilo="discreto" onClick={cerrar}>{t('app.cancelar')}</Boton>
      </div>
    </form>
  );
};

/** Un «sí» se confirma en dos pasos, con lo que supone a la vista. */
const Aceptar = ({ p, c, resumen, cerrar }: PC & { resumen: string; cerrar: () => void }) => {
  const cambio = useCambio(p.id);
  const [leido, setLeido] = useState(false);
  return (
    <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); cambio.mutate({ metodo: 'PUT', ruta: '/cierre/respuesta', cuerpo: { numero: c.numero, decision: 'ACEPTA' } }, { onSuccess: cerrar }); }}>
      <h2>{t('acu.confirma', { n: c.numero! })}</h2>
      <p className="text-[1.2rem] font-semibold">{resumen}</p>
      <ul className="grid list-disc gap-2 pl-5">
        <li>{t('acu.avisoNotario')}</li>
        <li>{t('acu.avisoDeudas')}</li>
        <li>{t('acu.avisoCambio')}</li>
      </ul>
      <label className="flex min-h-12 cursor-pointer items-center gap-3 font-semibold">
        <input type="checkbox" required checked={leido} onChange={(e) => setLeido(e.target.checked)} className="size-5 shrink-0 accent-verde" />
        {t('acu.acepto')}
      </label>
      <Fallo error={cambio.error} />
      <div className="flex flex-wrap gap-3">
        <Boton type="submit" disabled={cambio.isPending}>{t('acu.siAcepto')}</Boton>
        <Boton estilo="discreto" onClick={cerrar}>{t('app.cancelar')}</Boton>
      </div>
    </form>
  );
};

/** Lo que le toca a quien mira: alegar, o decir si acepta. */
export const MiRespuesta = ({ p, c, x }: Con) => {
  const [modo, setModo] = useState<'ver' | 'aceptar' | 'alegar'>('ver');
  const m = c.mia!;
  const mia = x.personas.find((y) => y.participanteId === m.participanteId);
  // Sin cuota no hay parte: solo se pide su acuerdo
  const resumen = mia ? fraseResumen(es, { ...mia, id: mia.participanteId, bienes: mia.bienes.map((b) => ({ ...b, categoria: 'otro' as const, compartido: b.compartido ?? undefined })) }) : t('acu.sinParte');
  const cerrar = () => setModo('ver');
  if (modo === 'aceptar') return <Tarjeta className="lg:p-7"><Aceptar p={p} c={c} resumen={resumen} cerrar={cerrar} /></Tarjeta>;
  if (modo === 'alegar') return <Tarjeta className="lg:p-7"><Alegar p={p} c={c} x={x} cerrar={cerrar} /></Tarjeta>;
  return (
    <Tarjeta className="grid gap-5 lg:p-7">
      {m.enNombreDe && <Nota>{t('acu.enNombre', { nombre: m.enNombreDe })}</Nota>}
      <div>
        <p className="text-suave">{t('prop.version', { n: c.numero! })}</p>
        <h2 className="text-[1.6rem] text-balance">{resumen}</h2>
      </div>
      {!m.puedeResponder ? (
        <>
          <p>{t('acu.antesAlegar')}</p>
          <div className="flex flex-wrap gap-3">
            <Enlace a={`/procesos/${p.id}/alegaciones/nueva?asunto=REPARTO`}>{t('acu.alegar')}</Enlace>
            <Enlace a={`/procesos/${p.id}/propuesta?ver=publicada`} estilo="secundario">{t('proceso.verPropuesta')}</Enlace>
          </div>
        </>
      ) : m.decision ? (
        <>
          <p role="status" className="font-semibold">{t(`acu.${m.decision}`)} <span className="font-normal text-suave">{momento(m.fecha!)}</span></p>
          <div className="flex flex-wrap gap-3">
            {m.decision === 'ALEGA' && m.alegacionId && <Enlace a={`/procesos/${p.id}/alegaciones/${m.alegacionId}`} estilo="secundario">{t('acu.verAlegacion')}</Enlace>}
            <Boton estilo="discreto" onClick={() => setModo(m.decision === 'ACEPTA' ? 'alegar' : 'aceptar')}>{t(m.decision === 'ACEPTA' ? 'acu.ahoraAlego' : 'acu.ahoraAcepto')}</Boton>
          </div>
        </>
      ) : (
        <>
          <p>{t('acu.silencio')}</p>
          <div className="flex flex-wrap gap-3">
            <Boton onClick={() => setModo('aceptar')}>{t('acu.aceptar')}</Boton>
            <Boton estilo="secundario" onClick={() => setModo('alegar')}>{t('acu.alegar')}</Boton>
            <Enlace a={`/procesos/${p.id}/propuesta?ver=publicada`} estilo="discreto">{t('proceso.verPropuesta')}</Enlace>
          </div>
        </>
      )}
    </Tarjeta>
  );
};
