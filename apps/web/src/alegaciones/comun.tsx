import { type AccionAlegacion, type Alegacion, asuntosEn, type DetalleProceso } from '@coherencia/comun';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { consultas } from '../api.ts';
import { Enlace, Fallo, Tarjeta } from '../componentes.tsx';
import { fecha, t } from '../textos/index.ts';

/** Lo que alguien tiene que hacer para que el asunto avance. El resto de acciones son voluntarias. */
export const PRINCIPALES: readonly AccionAlegacion[] = ['RESPONDER_ACUERDO', 'CONFORMIDAD', 'RESPONDER', 'APLICAR', 'CERRAR_ACUERDO', 'DEJAR_CONSTANCIA'];
export const meToca = (x: Alegacion) => x.puedo.some((a) => PRINCIPALES.includes(a));
export const enCurso = (x: Alegacion) => x.bloquea || !['RESUELTA', 'RETIRADA'].includes(x.estado);

export const nombreDeAlegacion = (x: Alegacion) => t('ale.nombre', { asunto: t(`ale.asunto.${x.asunto}`), sobre: x.sobre });
export const estadoDe = (x: Alegacion) => {
  const k = x.acuerdos.find((y) => y.estado === 'ABIERTO');
  const texto = t(`ale.estado.${x.estado}`, { autor: x.autor, n: k?.respondidas ?? 0, total: k?.total ?? 0, resultado: x.resultado ? t(`ale.resultado.${x.resultado}`) : t('ale.respondida') });
  return x.porAplicar && ['RESPONDIDA', 'RESUELTA'].includes(x.estado) ? `${texto}; ${t('ale.porAplicar')}` : texto;
};

export const Filas = ({ p, xs }: { p: DetalleProceso; xs: Alegacion[] }) => (
  <ul className="divide-y divide-linea">
    {xs.map((x) => (
      <li key={x.id} className="grid gap-1 py-3">
        <Link to={`/procesos/${p.id}/alegaciones/${x.id}`} className="inline-flex min-h-12 items-center font-semibold wrap-anywhere">{nombreDeAlegacion(x)}</Link>
        <p>{estadoDe(x)}</p>
        <p className="text-base text-suave">{t('ale.de', { autor: x.autor, fecha: fecha(x.creadoEn) })} · {t(x.abierta ? 'ale.esAbierta' : 'ale.esReservada')}</p>
      </li>
    ))}
  </ul>
);

const nueva = (p: DetalleProceso, bienId?: string) => `/procesos/${p.id}/alegaciones/nueva${bienId ? `?bien=${bienId}` : ''}`;
export const puedeAlegar = (p: DetalleProceso) => p.miRol !== 'OBSERVADOR' && asuntosEn(p.fase).length > 0;

/** En la pantalla de un bien o del inventario: lo que ya se ha alegado y el acceso para hacerlo. */
export const SobreEsto = ({ p, bienId }: { p: DetalleProceso; bienId?: string }) => {
  const { data } = useQuery(consultas.alegaciones(p.id));
  const xs = data?.filter((x) => (bienId ? x.bienId === bienId : !x.bienId)) ?? [];
  if (!xs.length && !puedeAlegar(p)) return bienId ? <p className="text-suave">{t('ale.cerradaFase')}</p> : null;
  return (
    <section className="grid gap-3">
      <h3>{t(bienId ? 'ale.sobreBien' : 'ale.sobreInventario')}</h3>
      {!bienId && <p>{t('ale.sobreInventarioAyuda')}</p>}
      {xs.length > 0 && <Filas p={p} xs={xs} />}
      {puedeAlegar(p) && <p><Enlace a={nueva(p, bienId)} estilo="secundario">{t(bienId ? 'ale.alegarBien' : 'ale.presentar')}</Enlace></p>}
    </section>
  );
};

/** Para quien coordina: lo que impide cerrar la fase. */
export const Pendientes = ({ p }: { p: DetalleProceso }) => {
  const { data, error } = useQuery(consultas.alegaciones(p.id));
  const xs = data?.filter((x) => x.bloquea) ?? [];
  return (
    <div className="grid gap-2">
      <h2>{t('ale.pendientes')}</h2>
      <Fallo error={error} />
      {data && (xs.length ? <Filas p={p} xs={xs} /> : <p>{t('ale.sinPendientes')}</p>)}
      <p><Link to={`/procesos/${p.id}/alegaciones`} className="inline-flex min-h-12 items-center">{t('ale.verTodas')}</Link></p>
    </div>
  );
};

/** En la portada del proceso. */
export const Resumen = ({ p }: { p: DetalleProceso }) => {
  const { data } = useQuery({ ...consultas.alegaciones(p.id), enabled: p.fase !== 'BORRADOR' });
  if (p.fase === 'BORRADOR' || !data) return null;
  const n = data.filter(meToca).length;
  return (
    <Tarjeta className="grid gap-2">
      <h2>{t('ale.titulo')}</h2>
      {n > 0 ? <p className="rounded-xl bg-verde-claro p-3 font-semibold">{n === 1 ? t('ale.meTocaUna') : t('ale.meTocaVarias', { n })}</p> : <p>{t(data.length ? 'ale.nadaMio' : 'ale.resumen')}</p>}
      <p><Enlace a={`/procesos/${p.id}/alegaciones`} estilo="secundario">{t('ale.verTodas')}</Enlace></p>
    </Tarjeta>
  );
};
