import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Logotipo, PantallaDecision, PantallaInventario, PantallaPreferencias, PantallaPropuesta, type Aviso, type Bien, type Preferencias, type Respuesta } from '../src/index.js';
import { casos, PLAZOS, propuestaDe, REGLAS, type IdCaso } from './datos.js';
import './demo.css';

/** El visor de la vista previa conserva el estado al publicar otra versión. */
interface Visor {
  snapshot?: (leer: () => Estado) => void;
  ready?: (empezar: (previo?: Partial<Estado>) => void) => void;
  data?: Partial<Estado>;
}
declare global {
  interface Window {
    claude?: { hot?: Visor };
  }
}

const PANTALLAS = [
  ['inventario', 'Inventario'],
  ['preferencias', 'Preferencias'],
  ['propuesta', 'Propuesta'],
  ['decision', 'Decisión'],
] as const;
type Pantalla = (typeof PANTALLAS)[number][0];

interface DePersona {
  confirmado: boolean;
  preferencias: Preferencias;
  enviadoEn?: string;
  respuesta?: Respuesta;
}
interface Estado {
  /** «caso/persona» */
  quien: string;
  personas: Record<string, DePersona>;
  recuerdos: Record<string, Bien['recuerdos']>;
  avisos: Aviso[];
  regla: keyof typeof REGLAS;
  compartiendo: boolean;
}

const personas = Object.entries(casos).flatMap(([caso, c]) => c.personas.map((p) => ({ clave: `${caso}/${p.id}`, caso: caso as IdCaso, persona: p })));
const inicial = (): Estado => ({
  quien: personas[0].clave,
  personas: Object.fromEntries(personas.map((p) => [p.clave, { confirmado: false, preferencias: p.persona.preferencias }])),
  recuerdos: {},
  avisos: [],
  regla: 'todos',
  compartiendo: false,
});

const CONTESTACION = { resultado: 'en_parte', texto: 'He pedido otra tasación. Cuando llegue, publicaré una nueva versión de la propuesta.', fecha: '2027-02-10' } as const;

let actual: Estado;
const leerHash = (): Pantalla => PANTALLAS.find(([id]) => id === location.hash.slice(1))?.[0] ?? 'inventario';

const Demo = ({ previo }: { previo?: Partial<Estado> }) => {
  const [e, setE] = useState<Estado>(() => (previo?.personas && previo.quien && previo.personas[previo.quien] ? { ...inicial(), ...previo } : inicial()));
  const [pantalla, setPantalla] = useState(leerHash);
  actual = e;
  useEffect(() => {
    const alCambiar = () => {
      setPantalla(leerHash());
      scrollTo(0, 0);
    };
    addEventListener('hashchange', alCambiar);
    return () => removeEventListener('hashchange', alCambiar);
  }, []);

  const { caso, persona } = personas.find((p) => p.clave === e.quien)!;
  const c = casos[caso];
  const mio = e.personas[e.quien];
  const cambiar = (x: Partial<DePersona>) => setE((s) => ({ ...s, personas: { ...s.personas, [s.quien]: { ...s.personas[s.quien], ...x } } }));
  const ahora = () => new Date().toISOString();
  const bienes = c.bienes.map((b) => ({ ...b, recuerdos: [...b.recuerdos, ...(e.recuerdos[`${caso}/${b.id}`] ?? [])] }));
  const propuesta = propuestaDe(caso, persona.id, e.compartiendo);
  const siguiente = PANTALLAS[PANTALLAS.findIndex(([id]) => id === pantalla) + 1];

  return (
    <>
      <div className="demo" role="region" aria-label="Opciones de la vista previa">
        <div>
          <label>
            Ver como
            <select id="quien" value={e.quien} onChange={(ev) => setE({ ...e, quien: ev.target.value })}>
              {Object.entries(casos).map(([id, x]) => (
                <optgroup key={id} label={x.proceso.nombre}>
                  {x.personas.map((p) => (
                    <option key={p.id} value={`${id}/${p.id}`}>
                      {p.nombre}, {id === 'carmen' ? 'una herencia' : 'dos herencias'}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <nav aria-label="Pantallas de la vista previa">
            {PANTALLAS.map(([id, nombre]) => (
              <a key={id} href={`#${id}`} aria-current={id === pantalla ? 'page' : undefined}>
                {nombre}
              </a>
            ))}
          </nav>
        </div>
      </div>

      <div className="demo-marca" role="region" aria-label="Marca">
        <div>
          <Logotipo />
        </div>
      </div>

      <div key={`${e.quien}/${pantalla}`}>
        {pantalla === 'inventario' && (
          <PantallaInventario
            proceso={{ ...c.proceso, hasta: PLAZOS.inventario }}
            bienes={bienes}
            dineroCent={c.dineroCent}
            parteCent={c.parteCent}
            confirmado={mio.confirmado}
            onConfirmar={() => cambiar({ confirmado: true })}
            onAviso={(aviso) => setE((s) => ({ ...s, avisos: [...s.avisos, aviso] }))}
            onRecuerdo={(bienId, texto) =>
              setE((s) => {
                const clave = `${caso}/${bienId}`;
                return { ...s, recuerdos: { ...s.recuerdos, [clave]: [...(s.recuerdos[clave] ?? []), { id: ahora(), autor: persona.nombre, texto }] } };
              })
            }
          />
        )}
        {pantalla === 'preferencias' && (
          <PantallaPreferencias
            proceso={{ ...c.proceso, hasta: PLAZOS.preferencias }}
            bienes={bienes}
            parteCent={c.parteCent}
            valor={mio.preferencias}
            onCambio={(preferencias) => cambiar({ preferencias })}
            enviadoEn={mio.enviadoEn}
            onEnviar={() => cambiar({ enviadoEn: ahora() })}
            onModificar={() => cambiar({ enviadoEn: undefined })}
          />
        )}
        {pantalla === 'propuesta' && <PantallaPropuesta proceso={c.proceso} propuesta={propuesta} />}
        {pantalla === 'decision' && (
          <PantallaDecision
            proceso={{ ...c.proceso, hasta: PLAZOS.aceptacion }}
            propuesta={propuesta}
            respuesta={mio.respuesta}
            respondidas={(c.personas.length > 2 ? 1 : 0) + (mio.respuesta ? 1 : 0)}
            regla={REGLAS[c.proceso.coordinaYHereda ? 'todos' : e.regla]}
            onAceptar={() => cambiar({ respuesta: { decision: 'acepta', fecha: ahora() } })}
            onAlegar={(alegacion) => cambiar({ respuesta: { decision: 'alega', alegacion, fecha: ahora() } })}
          />
        )}
      </div>

      <div className="demo demo-pie" role="region" aria-label="Sobre la vista previa">
        <div>
          <p>
            Vista previa con familias inventadas: nada se guarda ni se envía.
            {pantalla === 'preferencias' && ' La propuesta de ejemplo sale de las respuestas iniciales y no cambia con lo que marques aquí.'}
          </p>
          {pantalla === 'preferencias' && !mio.enviadoEn && (
            <button type="button" onClick={() => cambiar({ preferencias: { niveles: {}, motivos: {}, aportacionMaxCent: 0 } })}>
              Vaciar las respuestas
            </button>
          )}
          {(pantalla === 'propuesta' || pantalla === 'decision') && caso === 'carmen' && (
            <label>
              Joyas
              <select value={e.compartiendo ? 'si' : 'no'} onChange={(ev) => setE({ ...e, compartiendo: ev.target.value === 'si' })}>
                <option value="no">Para una persona</option>
                <option value="si">Compartidas</option>
              </select>
            </label>
          )}
          {pantalla === 'decision' && !c.proceso.coordinaYHereda && (
            <label>
              Regla de cierre
              <select value={e.regla} onChange={(ev) => setE({ ...e, regla: ev.target.value as Estado['regla'] })}>
                <option value="todos">Acuerdo de todos</option>
                <option value="contador">Contador-partidor</option>
              </select>
            </label>
          )}
          {pantalla === 'decision' && mio.respuesta?.decision === 'alega' && !mio.respuesta.contestacion && (
            <button type="button" onClick={() => mio.respuesta?.decision === 'alega' && cambiar({ respuesta: { ...mio.respuesta, contestacion: CONTESTACION } })}>
              Ver una contestación de ejemplo
            </button>
          )}
          {siguiente ? <a href={`#${siguiente[0]}`}>Ver la pantalla siguiente: {siguiente[1].toLowerCase()}</a> : <button type="button" onClick={() => setE({ ...inicial(), quien: e.quien })}>Empezar de nuevo</button>}
        </div>
      </div>
    </>
  );
};

const empezar = (previo?: Partial<Estado>) =>
  createRoot(document.getElementById('raiz')!).render(
    <StrictMode>
      <Demo previo={previo} />
    </StrictMode>,
  );
const visor = window.claude?.hot;
visor?.snapshot?.(() => actual);
if (visor?.ready) visor.ready(empezar);
else empezar(visor?.data);
