import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { consultas } from '../api.ts';
import { Cargando, Titulo } from '../componentes.tsx';
import { type Clave, t } from '../textos/index.ts';

/** Se indican al compilar, para que no queden en un repositorio público. */
const RESPONSABLE = import.meta.env.VITE_RESPONSABLE || t('legal.sinResponsable');
const CONTACTO = import.meta.env.VITE_CONTACTO || t('legal.sinResponsable');

const Documento = ({ titulo, partes }: { titulo: Clave; partes: [Clave, Clave[]][] }) => (
  <article className="mx-auto grid max-w-prose gap-6">
    <div><Titulo>{t(titulo)}</Titulo><p className="text-base text-suave">{t('legal.fecha')}</p></div>
    {partes.map(([apartado, parrafos]) => (
      <section key={apartado} className="grid gap-2">
        <h2>{t(apartado)}</h2>
        {parrafos.map((p) => <p key={p}>{t(p, { responsable: RESPONSABLE, contacto: CONTACTO })}</p>)}
      </section>
    ))}
  </article>
);

/** La demo no pide datos: su política es otra. */
const PrivacidadDemo = () => (
  <Documento titulo="legal.privacidad" partes={[
    ['legal.quien', ['legal.quienTexto']],
    ['legal.que', ['legal.demoQue1', 'legal.demoQue2', 'legal.demoQue3']],
    ['legal.para', ['legal.demoPara1']],
    ['legal.quienVe', ['legal.demoQuienVe1', 'legal.demoQuienVe2', 'legal.quienVe4']],
    ['legal.derechos', ['legal.demoDerechos1', 'legal.derechos2']],
    ['legal.cookies', ['legal.demoCookies1']],
  ]} />
);
export const Privacidad = () => {
  const demo = useQuery(consultas.demo);
  return demo.isPending ? <Cargando /> : demo.data?.activa ? <PrivacidadDemo /> : <PrivacidadCompleta />;
};
const PrivacidadCompleta = () => (
  <Documento titulo="legal.privacidad" partes={[
    ['legal.quien', ['legal.quienTexto']],
    ['legal.que', ['legal.que1', 'legal.que2', 'legal.que3', 'legal.que4']],
    ['legal.para', ['legal.para1', 'legal.para2', 'legal.para3']],
    ['legal.quienVe', ['legal.quienVe1', 'legal.quienVe2', 'legal.quienVe3', 'legal.quienVe4']],
    ['legal.como', ['legal.como1', 'legal.como2']],
    ['legal.cuanto', ['legal.cuanto1', 'legal.cuanto2', 'legal.cuanto3']],
    ['legal.derechos', ['legal.derechos1', 'legal.derechos2']],
    ['legal.cookies', ['legal.cookies1']],
  ]} />
);
export const Condiciones = () => (
  <Documento titulo="legal.condiciones" partes={[
    ['legal.esto', ['legal.esto1', 'legal.esto2']],
    ['legal.tuParte', ['legal.tuParte1', 'legal.tuParte2', 'legal.tuParte3']],
    ['legal.nuestra', ['legal.nuestra1', 'legal.nuestra2', 'legal.nuestra3']],
    ['legal.ley', ['legal.ley1']],
  ]} />
);

export const PieLegal = ({ className = 'max-w-6xl' }: { className?: string }) => (
  <footer className={`mx-auto flex w-full flex-wrap gap-x-6 px-5 pb-4 text-base ${className}`}>
    <Link to="/privacidad" className="inline-flex min-h-12 items-center text-suave">{t('legal.privacidad')}</Link>
    <Link to="/condiciones" className="inline-flex min-h-12 items-center text-suave">{t('legal.condiciones')}</Link>
  </footer>
);
