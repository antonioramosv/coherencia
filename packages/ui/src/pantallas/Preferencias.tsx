import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Anillo } from '../componentes/anillo.js';
import { Boton, Cabecera, Hecho, Imagen, Pantalla } from '../componentes/basicos.js';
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
  /** Si quien coordina podrá leerlas al cerrarse la fase. No puede si también hereda. */
  lasVeraQuienCoordina?: boolean;
  /** La fase está cerrada: solo se consultan. */
  soloLectura?: boolean;
  /** Cómo va el guardado, avisos o errores. */
  nota?: ReactNode;
  /** Dentro de la app, con su propio menú. */
  integrada?: boolean;
}

export const PantallaPreferencias = ({ proceso, bienes, parteCent, valor, onCambio, enviadoEn, onEnviar, onModificar, lasVeraQuienCoordina = true, soloLectura = false, nota, integrada }: PropsPreferencias) => {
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
    <Pantalla integrada={integrada} cabecera={<Cabecera proceso={proceso} fase="preferencias" titulo={tp.titulo} intro={soloLectura ? tp.introCerrada : tp.intro} />}>
        {nota}
        {soloLectura && !enviadoEn ? (
          <p>{tp.noEnviadas}</p>
        ) : enviadoEn ? (
          <>
            <Hecho titulo={tp.enviadas}>
              <p>{tp.enviadasEl(fecha(enviadoEn))}</p>
              {!soloLectura && <Boton
                tono="secundario"
                onClick={() => {
                  setPaso(0);
                  onModificar();
                }}
              >
                {tp.modificar}
              </Boton>}
            </Hecho>
            <Resumen bienes={bienes} puntos={puntos} valor={valor} />
          </>
        ) : (
          <>
            <div className="co-paso">
              <h2 ref={titulo} tabIndex={-1}>
                {[tp.bienesTitulo, tp.dineroTitulo, tp.revisarTitulo][paso]}
              </h2>
              <p className="co-suave">{tp.pasoDe(paso + 1, tp.pasos.length)}</p>
            </div>
            {paso === 0 && <Bienes bienes={bienes} puntos={puntos} valor={valor} onCambio={onCambio} laLeen={lasVeraQuienCoordina} />}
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
    </Pantalla>
  );
};

type PropsPaso = { bienes: BienBreve[]; valor: Datos; onCambio: (valor: Datos) => void };

/** Los 100 puntos en el anillo: cada tramo es lo que pesa un bien. Se queda a la vista mientras se elige. */
const Puntos = ({ bienes, puntos, niveles, cupo }: { bienes: BienBreve[]; puntos: Record<string, number>; niveles: Record<string, Nivel>; cupo: string }) => {
  const tp = useTextos().preferencias;
  const elegidos = bienes.filter((b) => puntos[b.id]).sort((a, b) => puntos[b.id] - puntos[a.id]);
  return (
    <div className="co-puntos-anillo">
      <Anillo tramos={elegidos.map((b) => ({ id: b.id, valor: puntos[b.id], tono: niveles[b.id] === 'mucho' ? 'principal' : 'medio' }))} total={100} grosor={26}>
        <strong>100</strong>
        <span>{tp.puntos}</span>
      </Anillo>
      <div>
        <p>
          <strong>{elegidos.length ? elegidos.map((b) => tp.puntosDe(b.nombre, puntos[b.id])).join(' · ') : tp.puntosVacio}</strong>
        </p>
        <p role="status" className="co-suave">
          {cupo}
        </p>
      </div>
    </div>
  );
};

const Bienes = ({ bienes, puntos, valor, onCambio, laLeen }: PropsPaso & { puntos: Record<string, number>; laLeen: boolean }) => {
  const tp = useTextos().preferencias;
  const [bloqueado, setBloqueado] = useState<string>();
  const cupo = cupoDe(bienes.length);
  const muchos = bienes.filter((b) => valor.niveles[b.id] === 'mucho');

  const elegir = (id: string, nivel: Nivel) => {
    if (nivel === 'mucho' && valor.niveles[id] !== 'mucho' && muchos.length >= cupo) return setBloqueado(id);
    setBloqueado(undefined);
    // Solo se puede compartir lo que se quiere: al dejar de quererlo, se desmarca
    const quiere = nivel === 'mucho' || nivel === 'gustaria';
    onCambio({ ...valor, niveles: { ...valor.niveles, [id]: nivel }, compartiria: (valor.compartiria ?? []).filter((x) => x !== id || quiere) });
  };

  return (
    <>
      <p className="co-medida">{tp.puntosAyuda}</p>
      <Puntos bienes={bienes} puntos={puntos} niveles={valor.niveles} cupo={tp.cupo(cupo, Math.max(0, cupo - muchos.length))} />
      <div className="co-elecciones">
        {bienes.map((b) => {
          const nivel = valor.niveles[b.id];
          return (
            <fieldset key={b.id} className={`co-eleccion ${nivel ? `co-eleccion-${nivel}` : ''}`}>
              <legend className="co-oculto">{b.nombre}</legend>
              <Imagen bien={b} decorativa />
              <div className="co-fila">
                <h3 aria-hidden="true">{b.nombre}</h3>
                <p>{euros(b.valorCent)}</p>
              </div>
              <div className="co-opciones">
                {NIVELES.map((n) => (
                  <label key={n} className={n === 'mucho' && nivel !== 'mucho' && muchos.length >= cupo ? 'co-sin-cupo' : ''}>
                    <input type="radio" name={`nivel-${b.id}`} value={n} checked={nivel === n} onChange={() => elegir(b.id, n)} />
                    <span>{tp.niveles[n]}</span>
                  </label>
                ))}
              </div>
              <p className="co-pesa">{puntos[b.id] > 0 && tp.pesa(puntos[b.id])}</p>
              {bloqueado === b.id && (
                <p role="alert" className="co-nota">
                  {tp.cupoLleno(lista(muchos.map((m) => m.nombre)), muchos.length === 1)}
                </p>
              )}
              {(nivel === 'mucho' || nivel === 'gustaria') && (
                <Compartir
                  valor={valor.compartiria?.includes(b.id) ?? false}
                  onCambio={(si) => onCambio({ ...valor, compartiria: [...(valor.compartiria ?? []).filter((x) => x !== b.id), ...(si ? [b.id] : [])] })}
                />
              )}
              {nivel && nivel !== 'igual' && (
                <Motivo laLeen={laLeen} valor={valor.motivos[b.id]} onCambio={(motivo) => onCambio({ ...valor, motivos: { ...valor.motivos, [b.id]: motivo } })} />
              )}
            </fieldset>
          );
        })}
      </div>
    </>
  );
};

const Compartir = ({ valor, onCambio }: { valor: boolean; onCambio: (si: boolean) => void }) => {
  const tp = useTextos().preferencias;
  return (
    <div className="co-compartir">
      <label className="co-casilla">
        <input type="checkbox" checked={valor} onChange={(e) => onCambio(e.target.checked)} />
        {tp.compartir}
      </label>
      <details className="co-desplegable">
        <summary>{tp.compartirAyuda}</summary>
        <ul>
          {tp.compartirPuntos.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <p>{tp.compartirSinCompromiso}</p>
      </details>
    </div>
  );
};

const Motivo = ({ valor = { texto: '', compartido: false }, onCambio, laLeen }: { laLeen: boolean; valor?: Datos['motivos'][string]; onCambio: (m: Datos['motivos'][string]) => void }) => {
  const tp = useTextos().preferencias;
  const id = useId();
  const [abierto] = useState(() => valor.texto !== ''); // solo al entrar: después lo abre y cierra la persona
  return (
    <details className="co-desplegable" open={abierto}>
      <summary>{tp.motivoAnadir}</summary>
      <div className="co-formulario">
        <label htmlFor={id}>{tp.motivo}</label>
        <textarea id={id} rows={3} maxLength={1000} value={valor.texto} aria-describedby={`${id}-quien`} onChange={(e) => onCambio({ ...valor, texto: e.target.value })} />
        <label className="co-casilla">
          <input type="checkbox" checked={valor.compartido} onChange={(e) => onCambio({ ...valor, compartido: e.target.checked })} />
          {tp.motivoCompartir}
        </label>
        <p id={`${id}-quien`} className="co-suave">
          {valor.compartido ? tp.motivoPublico : laLeen ? tp.motivoPrivado : tp.motivoSoloMio}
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
            {aporta > 0 && (
              <p className="co-suave">
                {t.tuParte}: {euros(parteCent)} · {tp.aportarias}: {euros(aporta)}
              </p>
            )}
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
                    {valor.compartiria?.includes(b.id) && <small>{tp.compartirResumen}</small>}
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
