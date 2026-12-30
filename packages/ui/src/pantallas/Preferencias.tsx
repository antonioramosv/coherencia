import { useEffect, useId, useRef, useState } from 'react';
import { Boton, Cabecera, Hecho, Imagen } from '../componentes/basicos.js';
import { euros, fecha, lista } from '../formato.js';
import { calcularEncaje, calcularPuntos, cupoDe } from '../preferencias.js';
import { useTextos } from '../textos/contexto.js';
import type { BienBreve, Centimos, Nivel, Preferencias as Datos, Proceso } from '../tipos.js';

const NIVELES: Nivel[] = ['mucho', 'gustaria', 'igual', 'no'];
const PASO_CENT = 100_000;

export interface PropsPreferencias {
  proceso: Proceso;
  /** Solo los bienes que se pueden pedir. */
  bienes: BienBreve[];
  parteCent: Centimos;
  valor: Datos;
  onCambio: (valor: Datos) => void;
  /** Fecha del último envío. Con ella se muestra el resumen en lugar del formulario. */
  enviadoEn?: string;
  onEnviar: () => void;
  onModificar: () => void;
}

export const PantallaPreferencias = ({ proceso, bienes, parteCent, valor, onCambio, enviadoEn, onEnviar, onModificar }: PropsPreferencias) => {
  const t = useTextos();
  const tp = t.preferencias;
  const [paso, setPaso] = useState(0);
  const titulo = useRef<HTMLHeadingElement>(null);
  const primera = useRef(true);
  // Al cambiar de paso, el foco y la vista van al principio
  useEffect(() => {
    if (primera.current) {
      primera.current = false;
      return;
    }
    titulo.current?.focus({ preventScroll: true });
    titulo.current?.scrollIntoView?.({ block: 'start' });
  }, [paso, enviadoEn]);
  const puntos = calcularPuntos(
    bienes.map((b) => b.id),
    valor.niveles,
  );

  return (
    <div className="co-app">
      <Cabecera proceso={proceso} fase="preferencias" titulo={tp.titulo} intro={tp.intro} />
      <main className="co-ancho co-cuerpo">
        {enviadoEn ? (
          <>
            <Hecho titulo={tp.enviadas}>
              <p>{tp.enviadasEl(fecha(enviadoEn))}</p>
              <Boton
                tono="secundario"
                onClick={() => {
                  setPaso(0);
                  onModificar();
                }}
              >
                {tp.modificar}
              </Boton>
            </Hecho>
            <Resumen bienes={bienes} puntos={puntos} valor={valor} />
          </>
        ) : (
          <>
            <div className="co-paso">
              <h2 ref={titulo} tabIndex={-1}>
                {[tp.bienesTitulo, tp.dineroTitulo, tp.revisarTitulo][paso]}
              </h2>
              <p className="co-suave">{tp.pasoDe(paso + 1, tp.pasos.length, tp.pasos[paso])}</p>
            </div>
            {paso === 0 && <Bienes bienes={bienes} puntos={puntos} valor={valor} onCambio={onCambio} />}
            {paso === 1 && <Dinero bienes={bienes} parteCent={parteCent} valor={valor} onCambio={onCambio} />}
            {paso === 2 && <Resumen bienes={bienes} puntos={puntos} valor={valor} onCambiar={setPaso} />}
            <div className="co-acciones">
              {paso < 2 ? <Boton onClick={() => setPaso(paso + 1)}>{tp.siguiente}</Boton> : <Boton onClick={onEnviar}>{tp.enviar}</Boton>}
              {paso > 0 && (
                <Boton tono="secundario" onClick={() => setPaso(paso - 1)}>
                  {t.volver}
                </Boton>
              )}
              {paso === 2 && <p className="co-suave">{tp.enviarAyuda}</p>}
            </div>
          </>
        )}
      </main>
    </div>
  );
};

type PropsPaso = { bienes: BienBreve[]; valor: Datos; onCambio: (valor: Datos) => void };

/** Franja de 100 puntos: el ancho de cada bien es lo que pesa. */
export const Fuerza = ({ bienes, puntos, niveles }: { bienes: BienBreve[]; puntos: Record<string, number>; niveles: Record<string, Nivel> }) => {
  const tp = useTextos().preferencias;
  const elegidos = bienes.filter((b) => puntos[b.id]);
  return (
    <div className="co-fuerza">
      <p>
        <strong>{tp.fuerza}</strong>
      </p>
      <div role="img" aria-label={elegidos.length ? elegidos.map((b) => tp.fuerzaDe(b.nombre, puntos[b.id])).join('; ') : tp.fuerzaVacia}>
        {elegidos.length ? (
          elegidos.map((b) => (
            <span key={b.id} className={`co-nivel-${niveles[b.id]}`} style={{ flexGrow: puntos[b.id] }}>
              <b className={puntos[b.id] < 15 ? 'co-solo-ancho' : ''}>{b.nombre}</b>
              {puntos[b.id]}
            </span>
          ))
        ) : (
          <span className="co-fuerza-vacia">{tp.fuerzaVacia}</span>
        )}
      </div>
    </div>
  );
};

const Bienes = ({ bienes, puntos, valor, onCambio }: PropsPaso & { puntos: Record<string, number> }) => {
  const tp = useTextos().preferencias;
  const [bloqueado, setBloqueado] = useState<string>();
  const cupo = cupoDe(bienes.length);
  const muchos = bienes.filter((b) => valor.niveles[b.id] === 'mucho');

  const elegir = (id: string, nivel: Nivel) => {
    if (nivel === 'mucho' && valor.niveles[id] !== 'mucho' && muchos.length >= cupo) return setBloqueado(id);
    setBloqueado(undefined);
    onCambio({ ...valor, niveles: { ...valor.niveles, [id]: nivel } });
  };

  return (
    <>
      <p>{tp.fuerzaAyuda}</p>
      <Fuerza bienes={bienes} puntos={puntos} niveles={valor.niveles} />
      <p role="status">{tp.cupo(cupo, Math.max(0, cupo - muchos.length))}</p>
      <div className="co-rejilla">
        {bienes.map((b) => {
          const nivel = valor.niveles[b.id];
          return (
            <fieldset key={b.id} className={`co-eleccion ${nivel ? `co-eleccion-${nivel}` : ''}`}>
              <legend className="co-oculto">{b.nombre}</legend>
              <div className="co-eleccion-bien">
                <Imagen bien={b} decorativa />
                <div>
                  <h3 aria-hidden="true">{b.nombre}</h3>
                  <p>{euros(b.valorCent)}</p>
                  {puntos[b.id] > 0 && <p className="co-pesa">{tp.pesa(puntos[b.id])}</p>}
                </div>
              </div>
              <div className="co-opciones">
                {NIVELES.map((n) => (
                  <label key={n} className={n === 'mucho' && nivel !== 'mucho' && muchos.length >= cupo ? 'co-sin-cupo' : ''}>
                    <input type="radio" name={`nivel-${b.id}`} value={n} checked={nivel === n} onChange={() => elegir(b.id, n)} />
                    <i className={`co-marca co-marca-${n}`} aria-hidden="true" />
                    <span>{tp.niveles[n]}</span>
                  </label>
                ))}
              </div>
              {bloqueado === b.id && (
                <p role="alert" className="co-nota">
                  {tp.cupoLleno(lista(muchos.map((m) => m.nombre)), muchos.length === 1)}
                </p>
              )}
              {nivel && nivel !== 'igual' && (
                <Motivo valor={valor.motivos[b.id]} onCambio={(motivo) => onCambio({ ...valor, motivos: { ...valor.motivos, [b.id]: motivo } })} />
              )}
            </fieldset>
          );
        })}
      </div>
    </>
  );
};

const Motivo = ({ valor = { texto: '', compartido: false }, onCambio }: { valor?: Datos['motivos'][string]; onCambio: (m: Datos['motivos'][string]) => void }) => {
  const tp = useTextos().preferencias;
  const id = useId();
  const [abierto] = useState(() => valor.texto !== ''); // solo al entrar: después lo abre y cierra la persona
  return (
    <details className="co-desplegable" open={abierto}>
      <summary>{tp.motivoAnadir}</summary>
      <div className="co-formulario">
        <label htmlFor={id}>{tp.motivo}</label>
        <textarea id={id} rows={3} value={valor.texto} aria-describedby={`${id}-quien`} onChange={(e) => onCambio({ ...valor, texto: e.target.value })} />
        <label className="co-casilla">
          <input type="checkbox" checked={valor.compartido} onChange={(e) => onCambio({ ...valor, compartido: e.target.checked })} />
          {tp.motivoCompartir}
        </label>
        <p id={`${id}-quien`} className="co-suave">
          {valor.compartido ? tp.motivoPublico : tp.motivoPrivado}
        </p>
      </div>
    </details>
  );
};

const Dinero = ({ bienes, parteCent, valor, onCambio }: PropsPaso & { parteCent: Centimos }) => {
  const t = useTextos();
  const tp = t.preferencias;
  const id = useId();
  const aporta = valor.aportacionMaxCent;
  const muchos = bienes.filter((b) => valor.niveles[b.id] === 'mucho');
  const elegidos = bienes.filter((b) => valor.niveles[b.id] === 'mucho' || valor.niveles[b.id] === 'gustaria');
  const encaje = calcularEncaje(bienes, valor, parteCent);
  // La escala llega un poco más allá de lo que haría falta para recibir todo lo elegido
  const necesario = elegidos.reduce((s, b) => s + b.valorCent, 0) - parteCent;
  const maximo = Math.ceil(Math.max(necesario * 1.2, aporta, 2_000_000) / 1_000_000) * 1_000_000;
  const escala = Math.max(encaje.deseadoCent, parteCent + maximo);
  const ancho = (cent: Centimos) => ({ width: `${(cent / escala) * 100}%` });
  const poner = (cent: Centimos) => onCambio({ ...valor, aportacionMaxCent: Math.min(maximo, Math.max(0, cent)) });
  const deMas = encaje.deseadoCent - parteCent;

  return (
    <>
      <p className="co-medida">{tp.dineroIntro}</p>
      <div className="co-dos">
        <div className="co-panel">
          <label htmlFor={id}>{tp.dineroEtiqueta}</label>
          <output htmlFor={id} className="co-importe">
            {euros(aporta)}
          </output>
          <div className="co-deslizador">
            <button type="button" aria-label={tp.menos} onClick={() => poner(aporta - PASO_CENT)}>
              −
            </button>
            <input id={id} type="range" min={0} max={maximo} step={PASO_CENT} value={aporta} aria-valuetext={euros(aporta)} onChange={(e) => poner(Number(e.target.value))} />
            <button type="button" aria-label={tp.mas} onClick={() => poner(aporta + PASO_CENT)}>
              +
            </button>
          </div>
        </div>
        <div className="co-panel co-encaje">
          <div>
            <p>
              {tp.deseado} <strong>{euros(encaje.deseadoCent)}</strong>
            </p>
            <div className="co-barra" aria-hidden="true">
              {muchos.map((b) => (
                <i key={b.id} className="co-nivel-mucho" style={ancho(b.valorCent)}>
                  {b.valorCent / escala > 0.2 && b.nombre}
                </i>
              ))}
            </div>
          </div>
          <div>
            <p>
              {tp.alcance} <strong>{euros(encaje.topeCent)}</strong>
            </p>
            <div className="co-barra" aria-hidden="true">
              <i className="co-tono-parte" style={ancho(parteCent)}>
                {t.tuParte}
              </i>
              {aporta > 0 && <i className="co-tono-aporta" style={ancho(aporta)} />}
            </div>
            <p className="co-suave">
              {t.tuParte}: {euros(parteCent)}
              {aporta > 0 && ` · ${tp.aportarias}: ${euros(aporta)}`}
            </p>
          </div>
          <div role="status">
            <p>
              <strong>{!muchos.length ? tp.nadaMucho : encaje.faltaCent ? tp.noCabe(euros(encaje.faltaCent)) : deMas > 0 ? tp.cabeAportando(euros(deMas)) : tp.cabe}</strong>
            </p>
            {encaje.fueraDeAlcance.map((b) => (
              <p key={b.id}>{tp.fuera(b.nombre, euros(b.aportacionNecesariaCent))}</p>
            ))}
          </div>
        </div>
      </div>
    </>
  );
};

const Resumen = ({ bienes, puntos, valor, onCambiar }: { bienes: BienBreve[]; puntos: Record<string, number>; valor: Datos; onCambiar?: (paso: number) => void }) => {
  const tp = useTextos().preferencias;
  const cambiar = (paso: number, que: string) =>
    onCambiar && (
      <button type="button" className="co-enlace" onClick={() => onCambiar(paso)}>
        {tp.cambiar}
        <span className="co-oculto"> {que}</span>
      </button>
    );
  const grupos = [...NIVELES.map((n) => ({ titulo: tp.niveles[n], suyos: bienes.filter((b) => valor.niveles[b.id] === n) })), { titulo: tp.sinMarcar, suyos: bienes.filter((b) => !valor.niveles[b.id]) }];
  return (
    <div className="co-resumen">
      {bienes.every((b) => !puntos[b.id]) && <p className="co-nota">{tp.vacias}</p>}
      <div className="co-panel">
        <div className="co-fila">
          <h3>{tp.pasos[0]}</h3>
          {cambiar(0, tp.pasos[0])}
        </div>
        <dl>
          {grupos
            .filter((g) => g.suyos.length)
            .map((g) => (
              <div key={g.titulo}>
                <dt>{g.titulo}</dt>
                {g.suyos.map((b) => (
                  <dd key={b.id}>
                    <Imagen bien={b} decorativa />
                    <span>{b.nombre}</span>
                    {puntos[b.id] > 0 && <span className="co-pesa">{tp.pesa(puntos[b.id])}</span>}
                    {valor.niveles[b.id] !== 'igual' && valor.motivos[b.id]?.texto.trim() && (
                      <small>
                        {valor.motivos[b.id].compartido ? tp.conMotivo.compartido : tp.conMotivo.privado}: «{valor.motivos[b.id].texto.trim()}»
                      </small>
                    )}
                  </dd>
                ))}
              </div>
            ))}
        </dl>
      </div>
      <div className="co-panel">
        <div className="co-fila">
          <h3>{tp.aportacion}</h3>
          {cambiar(1, tp.aportacion)}
        </div>
        <p className="co-importe">{euros(valor.aportacionMaxCent)}</p>
      </div>
    </div>
  );
};
