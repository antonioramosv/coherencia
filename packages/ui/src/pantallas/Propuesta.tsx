import type { ReactNode } from 'react';
import { Anillo, tonoDe, type Tono } from '../componentes/anillo.js';
import { AvisoLegal, Cabecera, Imagen, Pantalla } from '../componentes/basicos.js';
import { euros, fecha, lista } from '../formato.js';
import type { Textos } from '../textos/es.js';
import { useTextos } from '../textos/contexto.js';
import type { BienRecibido, ParteDe, Proceso, Propuesta as Datos } from '../tipos.js';

/** «Piso», o «la mitad de Piso» si se comparte. */
const nombreConParte = (t: Textos, { nombre, compartido: c }: BienRecibido) => (c ? t.propuesta.parteDe(t.propuesta.parte(c.num, c.den), nombre) : nombre);

/** «Recibes Piso y Piano y aportas 43.000 €». */
export const fraseResumen = (t: Textos, mia: ParteDe): string => {
  const tp = t.propuesta;
  const importe = euros(Math.abs(mia.importeCent));
  if (!mia.bienes.length) return tp.soloDinero(importe);
  return tp.recibes(lista(mia.bienes.map((b) => nombreConParte(t, b)))) + (mia.importeCent > 0 ? tp.yRecibes(importe) : mia.importeCent < 0 ? tp.yAportas(importe) : '');
};

export interface PropsPropuesta {
  proceso: Proceso;
  propuesta: Datos;
  /** Dentro de la app, con su propio menú. */
  integrada?: boolean;
  /** Lo que haya que decir antes de la propuesta. */
  nota?: ReactNode;
}

export const PantallaPropuesta = ({ proceso, propuesta: p, integrada, nota }: PropsPropuesta) => {
  const t = useTextos();
  const tp = t.propuesta;
  const mia = p.personas.find((x) => x.id === p.yo);
  if (p.yo && !mia) throw new Error('La propuesta no incluye a quien la mira');
  const avisos = [p.ajustadaManualmente && (p.motivoAjuste ? tp.manualPor(p.motivoAjuste) : tp.manual), !p.optimo && !p.ajustadaManualmente && tp.noOptima, p.dependeDeVentas && tp.ventas, ...(p.avisos ?? [])].filter((x) => typeof x === 'string');
  const s = p.satisfaccion;

  return (
    <Pantalla integrada={integrada} cabecera={<Cabecera proceso={proceso} fase="propuesta" titulo={mia ? tp.titulo : tp.tituloSinParte} intro={mia && tp.intro} />}>
        {nota}
        {mia ? <section className="co-parte" aria-labelledby="resumen">
          <AnilloDeParte persona={mia} posicion={p.personas.indexOf(mia)}>
            <span>{t.tuParte}</span>
            <strong>{euros(mia.parteCent)}</strong>
          </AnilloDeParte>
          <div>
            <h2 id="resumen">{fraseResumen(t, mia)}</h2>
            <Cuentas mia={mia} tono={tonoDe(p.personas.indexOf(mia))} />
            <p className="co-suave">{tp.version(p.version, fecha(p.publicadaEn))}</p>
          </div>
        </section> : <p className="co-suave">{tp.version(p.version, fecha(p.publicadaEn))}</p>}

        {avisos.map((a) => (
          <p key={a} className="co-nota">
            {a}
          </p>
        ))}

        {mia && mia.bienes.length > 0 && (
          <section aria-labelledby="recibes">
            <h2 id="recibes">{tp.recibesTitulo}</h2>
            <ul className="co-album">
              {mia.bienes.map((b) => (
                <li key={b.id} className="co-bien">
                  <Imagen bien={b} />
                  <div className="co-bien-texto">
                    <h3>{b.nombre}</h3>
                    <p className="co-bien-valor">{b.compartido ? tp.valorEntero(euros(b.valorCent)) : euros(b.valorCent)}</p>
                    {b.compartido && <p>{tp.compartidoCon(tp.parte(b.compartido.num, b.compartido.den), lista(b.compartido.con))}</p>}
                    {b.aparte && <p className="co-suave co-bien-origen">{tp.aparte}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {mia && p.porHerencia && p.porHerencia.length > 1 && (
          <section aria-labelledby="herencias">
            <h2 id="herencias">{tp.herencias}</h2>
            <Compensacion mia={mia} herencias={p.porHerencia} />
          </section>
        )}

        {mia && <div className="co-dos">
          <section className="co-porque" aria-labelledby="porque">
            <h2 id="porque">{tp.porque}</h2>
            {p.explicacion.map((frase) => (
              <p key={frase}>{frase}</p>
            ))}
          </section>
          {s && (
            <section className="co-porque" aria-labelledby="encaje">
              <h2 id="encaje">{tp.encaje}</h2>
              <div className="co-medidor">
                <p>
                  <span>{tp.tu}</span>
                  <span className="co-carril">
                    <i style={{ width: `${s.propia}%` }} />
                  </span>
                  <b>{s.propia} %</b>
                </p>
                {s.minimoGrupo !== undefined && (
                  <p>
                    <span>{tp.minimoCorto}</span>
                    <span className="co-carril">
                      <i className="co-tono-gris" style={{ width: `${s.minimoGrupo}%` }} />
                    </span>
                    <b>{s.minimoGrupo} %</b>
                  </p>
                )}
              </div>
            </section>
          )}
        </div>}

        <section aria-labelledby="completo">
          <h2 id="completo">{tp.completo}</h2>
          <p className="co-medida">{tp.completoAyuda}</p>
          <RepartoCompleto personas={p.personas} yo={p.yo} />
        </section>
        {!!(p.fuera?.length || p.motivos?.length) && (
          <div className="co-dos">
            {!!p.fuera?.length && (
              <section aria-labelledby="fuera">
                <h2 id="fuera">{tp.fuera}</h2>
                <ul className="co-lista">
                  {p.fuera.map((b) => (
                    <li key={b.id}>
                      <strong>{b.nombre}</strong> · {euros(b.valorCent)}
                      <span className="co-suave">{b.destino === 'vender' ? tp.vender : tp.donar}{b.motivo && `: ${b.motivo}`}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {!!p.motivos?.length && (
              <section aria-labelledby="motivos">
                <h2 id="motivos">{tp.motivos}</h2>
                <ul className="co-lista">
                  {p.motivos.map((m) => (
                    <li key={`${m.persona}-${m.bien}`}>
                      «{m.texto}»
                      <span className="co-suave">{m.persona} · {m.bien}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
        <AvisoLegal />
    </Pantalla>
  );
};

/** La vuelta completa es su parte. Se llena con bienes y dinero; lo que pasa de ella, por fuera, es lo que aporta. */
const AnilloDeParte = ({ persona: x, posicion, children }: { persona: ParteDe; posicion: number; children?: ReactNode }) => (
  <Anillo
    total={x.parteCent}
    tramos={[
      { id: 'bienes', valor: Math.min(x.valorBienesCent, x.parteCent), tono: tonoDe(posicion) },
      { id: 'dinero', valor: Math.max(0, x.importeCent), tono: 'dinero' },
    ]}
    exceso={Math.max(0, -x.importeCent)}
  >
    {children}
  </Anillo>
);

/** Tus bienes, menos lo que aportas o más lo que recibes, es tu parte. */
const Cuentas = ({ mia, tono }: { mia: ParteDe; tono: Tono }) => {
  const t = useTextos();
  const tp = t.propuesta;
  return (
    <dl className="co-lineas">
      <div>
        <dt>
          <i className={`co-punto co-fondo-${tono}`} aria-hidden="true" />
          {tp.tusBienes}
        </dt>
        <dd>{euros(mia.valorBienesCent)}</dd>
      </div>
      {mia.importeCent !== 0 && (
        <div>
          <dt>
            <i className={`co-punto co-fondo-dinero ${mia.importeCent < 0 ? 'co-punto-fuera' : ''}`} aria-hidden="true" />
            {mia.importeCent < 0 ? tp.aportas : tp.recibesDinero}
          </dt>
          <dd>
            {mia.importeCent < 0 ? '−' : '+'} {euros(Math.abs(mia.importeCent))}
          </dd>
        </div>
      )}
      <div className="co-linea-total">
        <dt>{t.tuParte}</dt>
        <dd>{euros(mia.parteCent)}</dd>
      </div>
    </dl>
  );
};

const Compensacion = ({ mia, herencias }: { mia: ParteDe; herencias: NonNullable<Datos['porHerencia']> }) => {
  const tp = useTextos().propuesta;
  const difs = herencias.map((h) => ({ nombre: h.nombre, dif: h.valorBienesCent - h.parteCent }));
  const max = Math.max(1, ...difs.map((x) => Math.abs(x.dif)));
  const importe = euros(Math.abs(mia.importeCent));
  return (
    <div className="co-panel co-compensacion">
      {difs.map(({ nombre, dif }) => (
        <div key={nombre}>
          <h3>{nombre}</h3>
          <div className="co-balanza" aria-hidden="true">
            <i className={dif < 0 ? 'menos' : 'mas'} style={{ width: `${(Math.abs(dif) / max) * 50}%` }} />
          </div>
          <p>{dif > 0 ? tp.deMas(euros(dif)) : dif < 0 ? tp.deMenos(euros(-dif)) : tp.justo}</p>
        </div>
      ))}
      <p className="co-conjunto">
        <strong>{tp.conjunto}</strong>
        <span>{mia.importeCent > 0 ? tp.enDinero.recibes(importe) : mia.importeCent < 0 ? tp.enDinero.aportas(importe) : tp.cuadra}</span>
      </p>
    </div>
  );
};

const RepartoCompleto = ({ personas, yo }: { personas: ParteDe[]; yo?: string }) => {
  const t = useTextos();
  const tp = t.propuesta;
  const dinero = (x: ParteDe) => {
    const i = euros(Math.abs(x.importeCent));
    if (x.id === yo) return x.importeCent > 0 ? tp.recibesMin(i) : x.importeCent < 0 ? tp.aportasMin(i) : tp.sinDineroTu;
    return x.importeCent > 0 ? tp.recibe(i) : x.importeCent < 0 ? tp.aporta(i) : tp.sinDinero;
  };
  return (
    <ul className="co-completo">
      {[...personas]
        .sort((a, b) => Number(b.id === yo) - Number(a.id === yo))
        .map((x) => (
          <li key={x.id} className={x.id === yo ? 'co-mia' : undefined}>
            <AnilloDeParte persona={x} posicion={personas.indexOf(x)} />
            <h3>{x.id === yo ? tp.tu : x.nombre}</h3>
            <p>{x.id === yo ? tp.miParte(euros(x.parteCent)) : tp.suParte(euros(x.parteCent))}</p>
            <dl>
              <div>
                <dt>{tp.enBienes}</dt>
                <dd>
                  {x.bienes.length
                    ? lista(x.bienes.map((b) => nombreConParte(t, b) + (b.aparte ? ` (${tp.aparte})` : '')))
                    : tp.sinBienes}
                  {x.valorBienesCent > 0 && `: ${euros(x.valorBienesCent)}`}
                </dd>
              </div>
              <div>
                <dt>{tp.enDineroCorto}</dt>
                <dd>{dinero(x)}</dd>
              </div>
            </dl>
          </li>
        ))}
    </ul>
  );
};
