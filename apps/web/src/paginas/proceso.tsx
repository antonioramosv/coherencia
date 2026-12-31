import { type DetalleProceso, escribirFraccion, euros, type Fase, FASES_ABIERTAS, type Inventario } from '@coherencia/comun';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useParams } from 'react-router';
import { FinalDe, Parar } from '../acuerdo/Final.tsx';
import { Resumen } from '../alegaciones/comun.tsx';
import { consultas, type ErrorApi } from '../api.ts';
import { Cargando, Enlace, Fallo, LineaDeFases, nombreDe, papelDe, Tarjeta, Titulo } from '../componentes.tsx';
import { PASO_DE } from '../marco.tsx';
import { type Clave, fecha, momento, t } from '../textos/index.ts';
import { SinAcceso } from '../cuenta/SinAcceso.tsx';
import { Conservacion } from './conservacion.tsx';
import { NoExiste } from './noExiste.tsx';

/** Carga el proceso de la URL y se ocupa de la espera y de los errores. */
export const ConProceso = ({ children }: { children: (p: DetalleProceso) => ReactNode }) => {
  const { procesoId = '' } = useParams();
  const { data, error } = useQuery(consultas.proceso(procesoId));
  if ((error as ErrorApi | null)?.estado === 404) return <NoExiste />;
  if (!data) return error ? <Fallo error={error} /> : <Cargando />;
  return children(data);
};

/** Una sola acción principal: lo que le toca a quien mira en esta fase. */
const QueToca = ({ p, inv }: { p: DetalleProceso; inv?: Inventario }) => {
  const coordina = p.miRol === 'COORDINADOR';
  const paso = p.pendientes[0] ? PASO_DE[p.pendientes[0].codigo] : 'revision';
  const [texto, enlace, a]: [Clave, Clave?, string?] =
    p.fase === 'BORRADOR' ? ['proceso.prepara', 'lista.tocaPreparar', `preparar/${paso}`]
    : p.fase === 'INVENTARIO' ? (coordina ? ['proceso.tocaCerrar', 'proceso.gestionar', 'patrimonio'] : inv?.debeConfirmar && !inv.confirmado ? ['proceso.tocaRevisar', 'proceso.verInventario', 'patrimonio'] : [inv?.confirmado ? 'proceso.revisado' : 'proceso.mirar', 'proceso.verInventario', 'patrimonio'])
    : p.tePreguntan ? ['proceso.tePreguntan', 'proceso.responder', 'propuesta']
    : p.fase === 'RECLAMACIONES' ? coordina ? ['proceso.seAlega', 'proceso.verAcuerdo', 'acuerdo'] : ['proceso.mirarPropuesta', 'proceso.verPropuesta', 'propuesta?ver=publicada']
    : p.fase === 'ACEPTACION' ? [p.faltaTuRespuesta ? 'proceso.teTocaResponder' : 'proceso.esperandoRespuestas', p.faltaTuRespuesta ? 'proceso.responder' : 'proceso.verAcuerdo', 'acuerdo']
    : p.fase !== 'PREFERENCIAS' ? (p.hayPropuesta ? ['proceso.propuestaLista', 'proceso.verPropuesta', coordina ? 'propuesta?ver=publicada' : 'propuesta'] : coordina ? ['proceso.tocaProponer', 'proceso.proponer', 'propuesta'] : ['prop.preparandose'])
    : p.misPreferencias === 'PENDIENTES' ? ['pref.teToca', 'pref.elegir', 'preferencias']
    : p.misPreferencias === 'ENVIADAS' && !coordina ? ['pref.yaEnviaste', 'pref.verMias', 'preferencias']
    : ['pref.enCurso', 'pref.verQuien', 'preferencias/seguimiento'];
  return (
    <section className="grid content-between gap-6 rounded-2xl bg-verde p-6 text-white lg:p-8">
      <h2 className="text-[1.6rem] text-balance lg:text-[1.9rem]">{t(texto)}</h2>
      {enlace && <p><Enlace a={a!} estilo="claro">{t(enlace)}</Enlace></p>}
    </section>
  );
};

const Cifra = ({ nombre, valor, nota }: { nombre: string; valor: string; nota?: string }) => (
  <Tarjeta className="grid content-center gap-1">
    <p className="text-suave">{nombre}</p>
    <p className="text-[1.9rem] leading-tight font-bold tracking-tight">{valor}</p>
    {nota && <p className="text-base text-suave">{nota}</p>}
  </Tarjeta>
);

const Personas = ({ p }: { p: DetalleProceso }) => (
  <Tarjeta>
    <h2>{t('proceso.personas')}</h2>
    <ul className="mt-2 divide-y divide-linea">
      {p.participantes.map((x) => (
        <li key={x.id} className="grid gap-x-6 py-3 sm:grid-cols-[1fr_auto] sm:items-center">
          <span>
            <strong>{x.nombre}</strong>{x.soyYo && ` (${t('rol.tu')})`}
            <span className="block text-base text-suave">{[papelDe(p, x), x.estadoInvitacion !== 'ACEPTADA' && t(`invitado.${x.estadoInvitacion}`)].filter(Boolean).join(' · ')}</span>
          </span>
          <span className="sm:text-right">
            {p.herencias.map((h) => ({ h, c: h.cuotas.find((y) => y.participanteId === x.id) })).filter((y) => y.c).map(({ h, c }) => (
              <span key={h.id} className="block font-semibold">{escribirFraccion(c!)}{p.herencias.length > 1 && <span className="font-normal text-suave"> · {h.nombre}</span>}</span>
            ))}
          </span>
        </li>
      ))}
    </ul>
  </Tarjeta>
);

const PARADO: readonly Fase[] = ['PAUSADO', 'SIN_ACUERDO', 'CERRADO'];
export const Proceso = () => <ConProceso>{(p) => <Portada p={p} />}</ConProceso>;
const Portada = ({ p }: { p: DetalleProceso }) => {
  const inv = useQuery({ ...consultas.inventario(p.id), enabled: p.abierto }).data;
  if (!p.abierto) return <div className="grid max-w-2xl gap-6"><Titulo>{p.nombre}</Titulo><Tarjeta><h2>{t('proceso.preparando')}</h2><p className="mt-2">{t('proceso.preparandoAyuda')}</p></Tarjeta></div>;
  return (
    <div className="grid gap-8">
      <Titulo>{t('menu.resumen')}</Titulo>
      {p.fase !== 'PAUSADO' && p.fase !== 'SIN_ACUERDO' && <LineaDeFases fase={p.fase} />}
      <SinAcceso p={p} />
      <div className="grid gap-5 lg:grid-cols-[1.7fr_1fr]">
        {PARADO.includes(p.fase) ? <FinalDe p={p} /> : <QueToca p={p} inv={inv} />}
        {inv && (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-1">
            <Cifra nombre={t('proceso.paraRepartir')} valor={euros(inv.totalCent)} nota={[inv.bienes.length === 1 ? t('proceso.bienes1') : t('proceso.bienesN', { n: inv.bienes.length }), inv.sinValor > 0 && t('pat.sinValor', { n: inv.sinValor })].filter(Boolean).join(' · ')} />
            {inv.parteCent != null && <Cifra nombre={t('proceso.tuParte')} valor={euros(inv.parteCent)} />}
          </div>
        )}
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[1.7fr_1fr]">
        <Personas p={p} />
        <div className="grid gap-5">
          <Resumen p={p} />
          {p.herencias.map((h) => (
            <Tarjeta key={h.id}>
              <h3>{h.nombre}</h3>
              <p className="text-suave">{[h.fallecidoNombre, h.fechaFallecimiento && fecha(h.fechaFallecimiento)].filter(Boolean).join(' · ')}</p>
              <p className="text-suave">{t(`territorio.${h.territorio}`)}</p>
              <p className="mt-2"><span className="text-suave">{t('regla.seCierra')}</span> <strong>{t(`regla.${h.regla}`)}</strong>{h.reglaDecide && `, ${h.reglaDecide}`}</p>
              {h.necesarias.length > 0 && <p>{t('regla.necesarias', { nombres: new Intl.ListFormat('es').format(h.necesarias.map((x) => nombreDe(p, x))) })}</p>}
            </Tarjeta>
          ))}
          <Conservacion p={p} />
          {p.miRol === 'COORDINADOR' && FASES_ABIERTAS.some((f) => f === p.fase) && <Parar p={p} />}
        </div>
      </div>
    </div>
  );
};

const Registro = ({ id }: { id: string }) => {
  const { data, error } = useQuery(consultas.actividad(id));
  if (!data) return error ? <Fallo error={error} /> : <Cargando />;
  return (
    <ol className="divide-y divide-linea">
      {data.map((e) => (
        <li key={e.id} className="py-3">
          {t(`accion.${e.accion}`, { actor: e.actor ?? t('actividad.alguien'), sobre: e.sobre ?? t('actividad.eliminado') })}
          <time dateTime={e.creadoEn} className="block text-base text-suave">{momento(e.creadoEn)}</time>
        </li>
      ))}
    </ol>
  );
};
export const Actividad = () => (
  <ConProceso>
    {(p) => (
      <div className="grid max-w-3xl gap-5">
        <Titulo>{t('actividad.titulo')}</Titulo>
        <Registro id={p.id} />
      </div>
    )}
  </ConProceso>
);
