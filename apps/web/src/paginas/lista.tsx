import { CONSERVAR_POR_DEFECTO, type ProcesoEnLista, type ResumenProceso } from '@coherencia/comun';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { consultas, llamar, urlAdjunto } from '../api.ts';
import { Avance, Boton, Campo, Cargando, Encabezado, Enlace, Fallo, Titulo } from '../componentes.tsx';
import { fecha, t } from '../textos/index.ts';
import { SelectorConservacion } from './conservacion.tsx';
import { CamposHerencia, herenciaVacia, paraEnviar } from './herencia.tsx';

const toca = (p: ResumenProceso) => t(!p.abierto ? 'lista.tocaEsperar' : p.tePreguntan ? 'lista.tocaResponder' : p.faltaTuRespuesta ? 'lista.tocaAceptar' : p.fase === 'RECLAMACIONES' || p.fase === 'ACEPTACION' ? 'lista.tocaAcuerdo' : p.fase === 'CERRADO' || p.fase === 'SIN_ACUERDO' ? 'lista.tocaFinal' : p.fase === 'PROPUESTA' && p.hayPropuesta ? 'lista.tocaPropuesta' : p.fase === 'PROPUESTA' && p.miRol === 'COORDINADOR' ? 'lista.tocaProponer' : p.misPreferencias === 'PENDIENTES' ? 'lista.tocaElegir' : p.miRol === 'COORDINADOR' && p.fase === 'PREFERENCIAS' ? 'lista.tocaSeguir' : p.fase === 'INVENTARIO' && p.miRol !== 'OBSERVADOR' ? (p.miRol === 'COORDINADOR' ? 'lista.tocaGestionar' : 'lista.tocaInventario') : p.miRol === 'COORDINADOR' && p.fase === 'BORRADOR' ? 'lista.tocaPreparar' : 'lista.tocaVer');

/** Las fotos de sus bienes, para reconocer cada herencia sin leer. */
const Mosaico = ({ p }: { p: ProcesoEnLista }) => (
  <div aria-hidden="true" className={`grid h-40 gap-0.5 bg-verde-claro ${p.fotos.length > 2 ? 'grid-cols-[2fr_1fr]' : p.fotos.length === 2 ? 'grid-cols-2' : ''}`}>
    {p.fotos.length === 0 && <img src="/simbolo.svg" alt="" className="size-14 place-self-center opacity-30" />}
    {p.fotos.slice(0, 3).map((id, i) => <img key={id} src={urlAdjunto(p.id, id)} alt="" loading="lazy" className={`size-full min-h-0 object-cover ${i === 0 && p.fotos.length > 2 ? 'row-span-2' : ''}`} />)}
  </div>
);

export const Lista = () => {
  const { data, error } = useQuery(consultas.procesos);
  const crea = useQuery(consultas.yo).data?.creaHerencias;
  return (
    <div className="grid gap-8">
      <Encabezado titulo={t('lista.titulo')}>{crea && !!data?.length && <Enlace a="/nueva" estilo="secundario">{t('lista.nueva')}</Enlace>}</Encabezado>
      {error && <Fallo error={error} />}
      {!data ? !error && <Cargando /> : data.length === 0 ? <p className="max-w-prose">{t('lista.vacia')}</p> : (
        <ul className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {data.map((p) => (
            <li key={p.id}>
              <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-linea bg-white transition-shadow hover:shadow-lg has-[a:focus-visible]:shadow-lg">
                <Mosaico p={p} />
                <div className="grid flex-1 content-between gap-5 p-5">
                  <div className="grid gap-2">
                    <h2><Link className="no-underline after:absolute after:inset-0" to={`/procesos/${p.id}`}>{p.nombre}</Link></h2>
                    <Avance fase={p.fase} />
                    <p className="text-suave">{t(`fase.${p.fase}`)}{p.plazoFase && ` · ${t('fase.hasta', { fecha: fecha(p.plazoFase).replace(/ de \d{4}$/, '') })}`}</p>
                  </div>
                  <p className="font-semibold group-hover:underline group-hover:underline-offset-4">{toca(p)}</p>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
      {crea && data?.length === 0 && <p><Enlace a="/nueva">{t('lista.nueva')}</Enlace></p>}
    </div>
  );
};

export const Nueva = () => {
  const yo = useQuery(consultas.yo).data;
  const ir = useNavigate();
  const qc = useQueryClient();
  const [miNombre, setMiNombre] = useState(yo?.nombre ?? '');
  const [nombre, setNombre] = useState('');
  const [herencia, setHerencia] = useState(herenciaVacia);
  const [conservarMeses, setConservar] = useState<number | null>(CONSERVAR_POR_DEFECTO);
  const crear = useMutation({
    mutationFn: () => llamar<ResumenProceso>('POST', '/procesos', { nombre, miNombre, herencia: paraEnviar(herencia), conservarMeses }),
    onSuccess: (p) => {
      void qc.invalidateQueries();
      ir(`/procesos/${p.id}/preparar/personas`);
    },
  });
  return (
    <form className="mx-auto grid max-w-xl gap-6" onSubmit={(e) => { e.preventDefault(); crear.mutate(); }}>
      <Titulo>{t('nueva.titulo')}</Titulo>
      <Campo etiqueta={t('nueva.miNombre')} autoComplete="given-name" required maxLength={80} value={miNombre} onChange={(e) => setMiNombre(e.target.value)} />
      <Campo etiqueta={t('nueva.nombre')} ayuda={t('nueva.nombreAyuda')} required maxLength={120} value={nombre} onChange={(e) => setNombre(e.target.value)} />
      <CamposHerencia valor={herencia} cambiar={setHerencia} />
      <SelectorConservacion valor={conservarMeses} cambiar={setConservar} />
      <Fallo error={crear.error} />
      <Boton type="submit" disabled={crear.isPending}>{t('nueva.crear')}</Boton>
    </form>
  );
};
