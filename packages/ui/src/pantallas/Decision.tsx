import { useId, useState } from 'react';
import { AvisoLegal, Boton, Cabecera, Dialogo, Hecho, Imagen } from '../componentes/basicos.js';
import { fecha } from '../formato.js';
import { useTextos } from '../textos/contexto.js';
import type { Proceso, Propuesta, Respuesta } from '../tipos.js';
import { fraseResumen } from './Propuesta.js';

export interface PropsDecision {
  proceso: Proceso;
  propuesta: Propuesta;
  respuesta?: Respuesta;
  /** Cuántas personas han respondido, sin decir quién ni qué. */
  respondidas: number;
  onResponder: (decision: Respuesta['decision'], motivo?: string) => void;
}

export const PantallaDecision = ({ proceso, propuesta, respuesta, respondidas, onResponder }: PropsDecision) => {
  const t = useTextos();
  const td = t.decision;
  const id = useId();
  const [dialogo, setDialogo] = useState<Respuesta['decision']>();
  const [motivo, setMotivo] = useState('');
  const [falta, setFalta] = useState(false);
  const mia = propuesta.personas.find((x) => x.id === propuesta.yo);
  if (!mia) throw new Error('La propuesta no incluye a quien la mira');
  const resumen = fraseResumen(t, mia);
  const cerrar = () => setDialogo(undefined);

  return (
    <div className="co-app">
      <Cabecera proceso={proceso} fase="aceptacion" titulo={td.titulo} intro={td.intro} />
      <main className="co-ancho co-cuerpo">
        {respuesta && (
          <Hecho titulo={respuesta.decision === 'acepta' ? td.aceptada(propuesta.version) : td.rechazada(propuesta.version)}>
            <p>
              {td.respondiste(fecha(respuesta.fecha))} {respuesta.decision === 'acepta' ? td.trasAceptar : td.trasRechazar}
            </p>
            {respuesta.motivo && (
              <p>
                <strong>{td.tuMotivo}:</strong> «{respuesta.motivo}»
              </p>
            )}
          </Hecho>
        )}
        <section className="co-recibo co-recibo-breve">
          <ul>
            {mia.bienes.map((b) => (
              <li key={b.id}>
                <Imagen bien={b} />
              </li>
            ))}
          </ul>
          <div>
            <p className="co-suave">{td.resumen(propuesta.version)}</p>
            <h2>{resumen}</h2>
          </div>
        </section>
        <div className="co-dos">
          <section>
            <h2>{td.significa}</h2>
            <ul className="co-puntos">
              {td.puntos.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </section>
          <section className="co-panel co-responder">
            <div className="co-quienes" aria-hidden="true">
              {propuesta.personas.map((x, i) => (
                <i key={x.id} className={i < respondidas ? 'si' : ''} />
              ))}
            </div>
            <p>{td.respondidas(respondidas, propuesta.personas.length)}</p>
            {!respuesta && (
              <>
                <Boton onClick={() => setDialogo('acepta')}>{td.acepto}</Boton>
                <Boton tono="secundario" onClick={() => setDialogo('rechaza')}>
                  {td.noAcepto}
                </Boton>
              </>
            )}
          </section>
        </div>
        <AvisoLegal />
      </main>

      {dialogo === 'acepta' && (
        <Dialogo titulo={td.confirmarAceptar} onCerrar={cerrar}>
          <p>{td.confirmarAceptarTexto(propuesta.version, resumen)}</p>
          <p className="co-suave">{td.puntos[2]}</p>
          <div className="co-acciones">
            <Boton
              onClick={() => {
                cerrar();
                onResponder('acepta');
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
      {dialogo === 'rechaza' && (
        <Dialogo titulo={td.rechazarTitulo} onCerrar={cerrar}>
          <form
            className="co-formulario"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (!motivo.trim()) return setFalta(true);
              cerrar();
              onResponder('rechaza', motivo.trim());
            }}
          >
            <label htmlFor={id}>{td.motivo}</label>
            <textarea
              id={id}
              rows={4}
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
              {td.rechazarAyuda}
            </p>
            <div className="co-acciones">
              <Boton tipo="submit">{td.enviarRechazo}</Boton>
              <Boton tono="secundario" onClick={cerrar}>
                {t.volver}
              </Boton>
            </div>
          </form>
        </Dialogo>
      )}
    </div>
  );
};
