import { useId, useState } from 'react';
import { Anillo } from '../componentes/anillo.js';
import { AvisoLegal, Boton, Cabecera, Dialogo, Imagen } from '../componentes/basicos.js';
import { fecha } from '../formato.js';
import { useTextos } from '../textos/contexto.js';
import type { Alegacion, BienBreve, Proceso, Propuesta, ReglaCierre, Respuesta } from '../tipos.js';
import { fraseResumen } from './Propuesta.js';

export interface PropsDecision {
  proceso: Proceso;
  propuesta: Propuesta;
  regla: ReglaCierre;
  respuesta?: Respuesta;
  /** Cuántas personas han respondido, sin decir quién ni qué. */
  respondidas: number;
  onAceptar: () => void;
  onAlegar: (alegacion: Alegacion) => void;
}

export const PantallaDecision = ({ proceso, propuesta, regla, respuesta, respondidas, onAceptar, onAlegar }: PropsDecision) => {
  const t = useTextos();
  const td = t.decision;
  const [dialogo, setDialogo] = useState<Respuesta['decision']>();
  const mia = propuesta.personas.find((x) => x.id === propuesta.yo);
  if (!mia) throw new Error('La propuesta no incluye a quien la mira');
  const resumen = fraseResumen(t, mia);
  const cierre = regla.tipo === 'unanimidad' ? td.unanimidad : regla;
  const bienes = propuesta.personas.flatMap((x) => x.bienes).filter((b, i, todos) => todos.findIndex((x) => x.id === b.id) === i);
  const total = propuesta.personas.length;
  const cerrar = () => setDialogo(undefined);

  return (
    <div className="co-app">
      <Cabecera proceso={proceso} fase="aceptacion" titulo={td.titulo} intro={td.intro} />
      <main className="co-ancho co-cuerpo">
        {respuesta && <TuRespuesta respuesta={respuesta} version={propuesta.version} bienes={bienes} trasAlegar={cierre.trasAlegar} />}

        <section aria-labelledby="resumen">
          <p className="co-suave">{td.resumen(propuesta.version)}</p>
          <h2 id="resumen">{resumen}</h2>
          {mia.bienes.length > 0 && (
            <ul className="co-tira">
              {mia.bienes.map((b) => (
                <li key={b.id}>
                  <Imagen bien={b} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="co-regla" aria-labelledby="regla">
          <Anillo tramos={propuesta.personas.slice(0, respondidas).map((x) => ({ id: x.id, valor: 1, tono: 'principal' }))} total={total}>
            <strong>
              {respondidas}/{total}
            </strong>
          </Anillo>
          <div>
            <p className="co-suave">{td.regla}</p>
            <h2 id="regla">{cierre.nombre}</h2>
            <p>{cierre.explicacion}</p>
            <p>{td.respondidas(respondidas, total)}.</p>
          </div>
        </section>

        {!respuesta && (
          <section className="co-responder">
            <div>
              <h3>{td.siAcuerdo}</h3>
              <p>{td.siAcuerdoTexto}</p>
              <Boton onClick={() => setDialogo('acepta')}>{td.acepto}</Boton>
            </div>
            <div>
              <h3>{td.siAlegas}</h3>
              <p>
                {td.siAlegasTexto} {cierre.trasAlegar}
              </p>
              <Boton tono="secundario" onClick={() => setDialogo('alega')}>
                {td.alegar}
              </Boton>
            </div>
          </section>
        )}
        <p>{td.formalizar}</p>
        <AvisoLegal />
      </main>

      {dialogo === 'acepta' && (
        <Dialogo titulo={td.confirmarAceptar} onCerrar={cerrar}>
          <p>{td.confirmarAceptarTexto(propuesta.version, resumen)}</p>
          <p className="co-suave">{td.formalizar}</p>
          <div className="co-acciones">
            <Boton
              onClick={() => {
                cerrar();
                onAceptar();
              }}
            >
              {td.siAcepto}
            </Boton>
            <Boton tono="secundario" onClick={cerrar}>
              {t.volver}
            </Boton>
          </div>
        </Dialogo>
      )}
      {dialogo === 'alega' && (
        <Dialogo titulo={td.alegarTitulo} onCerrar={cerrar}>
          <FormularioAlegacion
            bienes={bienes}
            onVolver={cerrar}
            onEnviar={(alegacion) => {
              cerrar();
              onAlegar(alegacion);
            }}
          />
        </Dialogo>
      )}
    </div>
  );
};

const FormularioAlegacion = ({ bienes, onEnviar, onVolver }: { bienes: BienBreve[]; onEnviar: (a: Alegacion) => void; onVolver: () => void }) => {
  const t = useTextos();
  const td = t.decision;
  const id = useId();
  const [bienId, setBienId] = useState('');
  const [motivo, setMotivo] = useState('');
  const [falta, setFalta] = useState(false);
  return (
    <form
      className="co-formulario"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!motivo.trim()) return setFalta(true);
        onEnviar({ motivo: motivo.trim(), ...(bienId && { bienId }) });
      }}
    >
      <label htmlFor={`${id}-sobre`}>{td.alegarSobre}</label>
      <select id={`${id}-sobre`} value={bienId} onChange={(e) => setBienId(e.target.value)}>
        <option value="">{td.todo}</option>
        {bienes.map((b) => (
          <option key={b.id} value={b.id}>
            {b.nombre}
          </option>
        ))}
      </select>
      <label htmlFor={id}>{td.motivo}</label>
      <textarea
        id={id}
        rows={5}
        required
        value={motivo}
        aria-invalid={falta}
        aria-describedby={`${id}-error ${id}-ayuda`}
        onChange={(e) => {
          setMotivo(e.target.value);
          setFalta(false);
        }}
      />
      <p id={`${id}-error`} role="alert" className="co-error">
        {falta && td.motivoFalta}
      </p>
      <p id={`${id}-ayuda`} className="co-suave">
        {td.motivoAyuda}
      </p>
      <div className="co-acciones">
        <Boton tipo="submit">{td.enviarAlegacion}</Boton>
        <Boton tono="secundario" onClick={onVolver}>
          {t.volver}
        </Boton>
      </div>
    </form>
  );
};

const TuRespuesta = ({ respuesta: r, version, bienes, trasAlegar }: { respuesta: Respuesta; version: number; bienes: BienBreve[]; trasAlegar: string }) => {
  const td = useTextos().decision;
  if (r.decision === 'acepta')
    return (
      <div className="co-panel co-panel-hecho" role="status">
        <h2>{td.aceptada(version)}</h2>
        <p>
          {td.respondiste(fecha(r.fecha))} {td.trasAceptar}
        </p>
      </div>
    );
  return (
    <div className="co-panel co-panel-hecho" role="status">
      <h2>{td.alegada(version)}</h2>
      <p className="co-suave">
        {td.respondiste(fecha(r.fecha))} {td.sobre(bienes.find((b) => b.id === r.alegacion.bienId)?.nombre ?? td.todo)}
      </p>
      <blockquote>«{r.alegacion.motivo}»</blockquote>
      {r.contestacion ? (
        <div className="co-contestacion">
          <h3>{td.contestacion}</h3>
          <p>
            <strong>{td.resultados[r.contestacion.resultado]}.</strong> {r.contestacion.texto}
          </p>
          <p className="co-suave">{fecha(r.contestacion.fecha)}</p>
        </div>
      ) : (
        <p>
          <strong>{td.pendiente}.</strong> {trasAlegar}
        </p>
      )}
    </div>
  );
};
