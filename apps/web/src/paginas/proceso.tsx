import { type DetalleProceso, escribirFraccion, type Fase, FASES_ABIERTAS, type Inventario } from '@coherencia/comun';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useParams } from 'react-router';
import { FinalDe, Parar } from '../acuerdo/Final.tsx';
import { Resumen } from '../alegaciones/comun.tsx';
import { consultas, type ErrorApi } from '../api.ts';
import { Cargando, Enlace, Fallo, nombreDe, papelDe, Tarjeta, Titulo } from '../componentes.tsx';
import { PASO_DE } from '../marco.tsx';
import { type Clave, dia, fecha, hora, t } from '../textos/index.ts';
import { Persona, RetratoDe } from '../personas/Persona.tsx';
import { SinAcceso } from '../cuenta/SinAcceso.tsx';
import { Conservacion } from './conservacion.tsx';
import { NoExiste } from './noExiste.tsx';
import { Rueda } from './Rueda.tsx';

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
    <section className="flex flex-wrap items-center justify-between gap-x-10 gap-y-5 rounded-2xl bg-[#f8ede6] px-6 py-6 lg:px-7">
      <h2 className="text-[1.45rem] text-balance lg:text-[1.65rem]">{t(texto)}</h2>
      {enlace && <p className="shrink-0"><Enlace a={a!}>{t(enlace)}</Enlace></p>}
    </section>
  );
};

const Personas = ({ p }: { p: DetalleProceso }) => (
  <Tarjeta>
    <h2>{t('proceso.personas')}</h2>
    <ul className="mt-2 divide-y divide-linea">
      {p.participantes.map((x) => (
        <li key={x.id} className="grid gap-x-6 py-3 sm:grid-cols-[1fr_auto] sm:items-center">
          <Persona p={p} id={x.id} nombre={x.nombre}>
            {x.soyYo && ` (${t('rol.tu')})`}
            <span className="block text-base text-suave">{[papelDe(p, x), x.estadoInvitacion !== 'ACEPTADA' && t(`invitado.${x.estadoInvitacion}`)].filter(Boolean).join(' · ')}</span>
          </Persona>
          <span className="max-sm:pl-14 sm:text-right">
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
    <div className="grid gap-6">
      <Titulo>{t('menu.resumen')}</Titulo>
      <SinAcceso p={p} />
      {PARADO.includes(p.fase) ? <FinalDe p={p} /> : <QueToca p={p} inv={inv} />}
      {inv && inv.bienes.length > 0 && <Rueda p={p} inv={inv} />}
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

const Registro = ({ p }: { p: DetalleProceso }) => {
  const { data, error } = useQuery(consultas.actividad(p.id));
  if (!data) return error ? <Fallo error={error} /> : <Cargando />;
  const dias = [...new Set(data.map((e) => dia(e.creadoEn)))];
  return (
    <div className="grid gap-8">
      {dias.map((nombre) => (
        <section key={nombre}>
          <h2 className="text-[1.15rem]">{nombre}</h2>
          <ol className="mt-3">
            {data.filter((e) => dia(e.creadoEn) === nombre).map((e) => (
              <li key={e.id} className="relative flex gap-4 pb-5 not-last:before:absolute not-last:before:top-0 not-last:before:left-5 not-last:before:h-full not-last:before:w-0.5 not-last:before:bg-linea">
                <span className="relative">{e.actor ? <RetratoDe p={p} nombre={e.actor} className="size-10 text-base ring-4 ring-crudo" /> : <span aria-hidden="true" className="mx-3 mt-3.5 block size-4 rounded-full bg-linea ring-4 ring-crudo" />}</span>
                <p className="min-w-0 flex-1 pt-1.5 wrap-anywhere">{t(`accion.${e.accion}`, { actor: e.actor ?? t('actividad.alguien'), sobre: e.sobre ?? t('actividad.eliminado') })}</p>
                <time dateTime={e.creadoEn} className="pt-1.5 text-base text-suave">{hora(e.creadoEn)}</time>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
};
export const Actividad = () => (
  <ConProceso>
    {(p) => (
      <div className="grid max-w-3xl gap-5">
        <Titulo>{t('actividad.titulo')}</Titulo>
        <Registro p={p} />
      </div>
    )}
  </ConProceso>
);
