import type { ResumenProceso } from '@coherencia/comun';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { consultas, llamar } from '../api.ts';
import { Boton, Campo, Cargando, Enlace, Fallo, Tarjeta, Titulo } from '../componentes.tsx';
import { fecha, t } from '../textos/index.ts';
import { CamposHerencia, herenciaVacia, paraEnviar } from './herencia.tsx';

const toca = (p: ResumenProceso) => t(!p.abierto ? 'lista.tocaEsperar' : p.misPreferencias === 'PENDIENTES' ? 'lista.tocaElegir' : p.miRol === 'COORDINADOR' && p.fase === 'PREFERENCIAS' ? 'lista.tocaSeguir' : p.fase === 'INVENTARIO' && p.miRol !== 'OBSERVADOR' ? (p.miRol === 'COORDINADOR' ? 'lista.tocaGestionar' : 'lista.tocaInventario') : p.miRol === 'COORDINADOR' && p.fase === 'BORRADOR' ? 'lista.tocaPreparar' : 'lista.tocaVer');

export const Lista = () => {
  const { data, error } = useQuery(consultas.procesos);
  return (
    <div className="grid gap-6">
      <Titulo>{t('lista.titulo')}</Titulo>
      <Fallo error={error} />
      {!data ? !error && <Cargando /> : data.length === 0 ? <p className="max-w-prose">{t('lista.vacia')}</p> : (
        <ul className="grid gap-4 md:grid-cols-2">
          {data.map((p) => (
            <li key={p.id}>
              <Tarjeta className="grid h-full gap-2">
                <h2><Link to={`/procesos/${p.id}`}>{p.nombre}</Link></h2>
                <p>{t(`fase.${p.fase}`)}{p.plazoFase && ` · ${fecha(p.plazoFase)}`}</p>
                <p><span className="text-suave">{t('lista.toca')}:</span> <strong>{toca(p)}</strong></p>
              </Tarjeta>
            </li>
          ))}
        </ul>
      )}
      <p><Enlace a="/nueva" estilo={data?.length ? 'secundario' : 'principal'}>{t('lista.nueva')}</Enlace></p>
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
  const crear = useMutation({
    mutationFn: () => llamar<ResumenProceso>('POST', '/procesos', { nombre, miNombre, herencia: paraEnviar(herencia) }),
    onSuccess: (p) => {
      void qc.invalidateQueries();
      ir(`/procesos/${p.id}/preparar/personas`);
    },
  });
  return (
    <form className="mx-auto grid max-w-xl gap-6" onSubmit={(e) => { e.preventDefault(); crear.mutate(); }}>
      <div className="grid gap-2">
        <Titulo>{t('nueva.titulo')}</Titulo>
        <p>{t('nueva.intro')}</p>
      </div>
      <Campo etiqueta={t('nueva.miNombre')} ayuda={t('nueva.miNombreAyuda')} autoComplete="given-name" required maxLength={80} value={miNombre} onChange={(e) => setMiNombre(e.target.value)} />
      <Campo etiqueta={t('nueva.nombre')} ayuda={t('nueva.nombreAyuda')} required maxLength={120} value={nombre} onChange={(e) => setNombre(e.target.value)} />
      <CamposHerencia valor={herencia} cambiar={setHerencia} />
      <Fallo error={crear.error} />
      <Boton type="submit" disabled={crear.isPending}>{t('nueva.crear')}</Boton>
    </form>
  );
};
