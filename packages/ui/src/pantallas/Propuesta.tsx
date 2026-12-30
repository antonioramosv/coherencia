import { AvisoLegal, Cabecera, Imagen } from '../componentes/basicos.js';
import { euros, fecha, lista } from '../formato.js';
import type { Textos } from '../textos/es.js';
import { useTextos } from '../textos/contexto.js';
import type { ParteDe, Proceso, Propuesta as Datos } from '../tipos.js';

/** «Recibes Piso y Piano y aportas 43.000 €». */
export const fraseResumen = (t: Textos, mia: ParteDe): string => {
  const tp = t.propuesta;
  const importe = euros(Math.abs(mia.importeCent));
  if (!mia.bienes.length) return tp.soloDinero(importe);
  return tp.recibes(lista(mia.bienes.map((b) => b.nombre))) + (mia.importeCent > 0 ? tp.yRecibes(importe) : mia.importeCent < 0 ? tp.yAportas(importe) : '');
};

export interface PropsPropuesta {
  proceso: Proceso;
  propuesta: Datos;
}

export const PantallaPropuesta = ({ proceso, propuesta: p }: PropsPropuesta) => {
  const t = useTextos();
  const tp = t.propuesta;
  const mia = p.personas.find((x) => x.id === p.yo);
  if (!mia) throw new Error('La propuesta no incluye a quien la mira');
  const avisos = [p.ajustadaManualmente && tp.manual, !p.optimo && !p.ajustadaManualmente && tp.noOptima, p.dependeDeVentas && tp.ventas].filter((x) => typeof x === 'string');
  const s = p.satisfaccion;

  return (
    <div className="co-app">
      <Cabecera proceso={proceso} fase="propuesta" titulo={tp.titulo} intro={tp.intro} />
      <main className="co-ancho co-cuerpo">
        <section className="co-recibo">
          {mia.bienes.length > 0 && (
            <ul>
              {mia.bienes.map((b) => (
                <li key={b.id}>
                  <Imagen bien={b} />
                  <p>
                    <strong>{b.nombre}</strong> {euros(b.valorCent)}
                    {b.porcentaje !== undefined && ` · ${tp.porcentaje(b.porcentaje)}`}
                    {b.aparte && ` · ${tp.aparte}`}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <div>
            <h2>{fraseResumen(t, mia)}</h2>
            <p className="co-suave">{tp.version(p.version, fecha(p.publicadaEn))}</p>
          </div>
        </section>

        {avisos.map((a) => (
          <p key={a} className="co-nota">
            {a}
          </p>
        ))}

        <section aria-labelledby="cuentas">
          <h2 id="cuentas">{tp.cuentas}</h2>
          <Cuentas mia={mia} />
        </section>

        {p.porHerencia && p.porHerencia.length > 1 && (
          <section aria-labelledby="herencias">
            <h2 id="herencias">{tp.herencias}</h2>
            <p className="co-medida">{tp.herenciasAyuda}</p>
            <Compensacion mia={mia} herencias={p.porHerencia} />
          </section>
        )}

        <div className="co-dos">
          <section className="co-panel" aria-labelledby="porque">
            <h2 id="porque">{tp.porque}</h2>
            {p.explicacion.map((frase) => (
              <p key={frase}>{frase}</p>
            ))}
          </section>
          {s && (
            <section className="co-panel" aria-labelledby="encaje">
              <h2 id="encaje">{tp.encaje}</h2>
              <p>
                {tp.propia(s.propia)} {s.minimoGrupo !== undefined && tp.minimo(s.minimoGrupo)}
              </p>
              <div className="co-medidor" aria-hidden="true">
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
        </div>

        <section aria-labelledby="completo">
          <h2 id="completo">{tp.completo}</h2>
          <p className="co-medida">{tp.completoAyuda}</p>
          <RepartoCompleto personas={p.personas} yo={p.yo} />
        </section>
        <AvisoLegal />
      </main>
    </div>
  );
};

/** Tus bienes, menos lo que aportas o más lo que recibes, es tu parte. */
const Cuentas = ({ mia }: { mia: ParteDe }) => {
  const t = useTextos();
  const tp = t.propuesta;
  return (
    <dl className="co-cuentas">
      <div>
        <dt>{tp.tusBienes}</dt>
        <dd>{euros(mia.valorBienesCent)}</dd>
      </div>
      {mia.importeCent !== 0 && (
        <div data-signo={mia.importeCent < 0 ? '−' : '+'} className="co-cuentas-dinero">
          <dt>{mia.importeCent < 0 ? tp.aportas : tp.recibesDinero}</dt>
          <dd>{euros(Math.abs(mia.importeCent))}</dd>
        </div>
      )}
      <div data-signo="=" className="co-cuentas-parte">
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

const RepartoCompleto = ({ personas, yo }: { personas: ParteDe[]; yo: string }) => {
  const t = useTextos();
  const tp = t.propuesta;
  const escala = Math.max(1, ...personas.map((x) => Math.max(x.valorBienesCent, x.parteCent)));
  const pct = (cent: number) => `${(cent / escala) * 100}%`;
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
          <li key={x.id} className={`co-panel ${x.id === yo ? 'co-mia' : ''}`}>
            <div className="co-fila">
              <h3>{x.id === yo ? tp.tu : x.nombre}</h3>
              <span>{x.id === yo ? tp.miParte(euros(x.parteCent)) : tp.suParte(euros(x.parteCent))}</span>
            </div>
            <div className="co-lote" aria-hidden="true">
              {x.valorBienesCent > 0 && <i className="co-tono-parte" style={{ width: pct(Math.min(x.valorBienesCent, x.parteCent)) }} />}
              {x.importeCent < 0 && <i className="co-tono-exceso" style={{ width: pct(-x.importeCent) }} />}
              {x.importeCent > 0 && <i className="co-tono-dinero" style={{ width: pct(x.importeCent) }} />}
              <u style={{ left: pct(x.parteCent) }} />
            </div>
            <dl>
              <div>
                <dt>{tp.enBienes}</dt>
                <dd>
                  {x.bienes.length
                    ? lista(x.bienes.map((b) => b.nombre + (b.porcentaje !== undefined ? ` (${tp.porcentaje(b.porcentaje)})` : b.aparte ? ` (${tp.aparte})` : '')))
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
