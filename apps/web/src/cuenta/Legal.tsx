import { Link } from 'react-router';
import { Titulo } from '../componentes.tsx';
import { type Clave, t } from '../textos/index.ts';

/** Se indica al compilar, para que no quede en un repositorio público. Su correo no se enseña: se le escribe desde /contacto. */
const RESPONSABLE = import.meta.env.VITE_RESPONSABLE || t('legal.sinResponsable');
const CON_CONTACTO: Clave[] = ['legal.quien', 'legal.derechos'];

const Documento = ({ titulo, partes }: { titulo: Clave; partes: [Clave, Clave[]][] }) => (
  <article className="mx-auto grid max-w-prose gap-6">
    <div><Titulo>{t(titulo)}</Titulo><p className="text-base text-suave">{t('legal.fecha')}</p></div>
    {partes.map(([apartado, parrafos]) => (
      <section key={apartado} className="grid gap-2">
        <h2>{t(apartado)}</h2>
        {parrafos.map((p) => <p key={p}>{t(p, { responsable: RESPONSABLE })}</p>)}
        {CON_CONTACTO.includes(apartado) && <p><Link to="/contacto">{t('contacto.formulario')}</Link></p>}
      </section>
    ))}
  </article>
);

export const Privacidad = () => (
  <Documento titulo="legal.privacidad" partes={[
    ['legal.quien', ['legal.quienTexto']],
    ['legal.que', ['legal.que1', 'legal.que2', 'legal.que3', 'legal.que4', 'legal.que6', 'legal.que5']],
    ['legal.para', ['legal.para1', 'legal.para2', 'legal.para3']],
    ['legal.quienVe', ['legal.quienVe1', 'legal.quienVe2', 'legal.quienVe3', 'legal.quienVe4', 'legal.quienVe5']],
    ['legal.como', ['legal.como1', 'legal.como2']],
    ['legal.cuanto', ['legal.cuanto1', 'legal.cuanto2', 'legal.cuanto3', 'legal.cuanto4']],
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
    <Link to="/contacto" className="inline-flex min-h-12 items-center text-suave">{t('contacto.titulo')}</Link>
  </footer>
);
