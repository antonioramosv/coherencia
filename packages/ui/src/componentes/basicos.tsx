import { createContext, useContext, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { BienBreve, Categoria, Fase, Proceso } from '../tipos.js';
import { diaMes } from '../formato.js';
import { useTextos } from '../textos/contexto.js';

const TRAZOS: Record<Categoria, ReactNode> = {
  inmueble: <path d="M9 43V7h30v36zM20 43V33h8v10M16 14h4M28 14h4M16 23h4M28 23h4" />,
  vehiculo: (
    <>
      <path d="M5 34V25l6-2 5-9h16l6 9 5 2v9h-5M30 34H18M8 34H5M16 23h20" />
      <circle cx="13" cy="35" r="4" />
      <circle cx="34" cy="35" r="4" />
    </>
  ),
  dinero: <path d="M5 12h38v24H5zM24 18a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM11 24h1M36 24h1" />,
  inversion: <path d="M6 6v36h36M12 34l9-11 7 6 12-16" />,
  joya: (
    <>
      <circle cx="24" cy="31" r="12" />
      <path d="M17 8h14l4 5-11 9-11-9zM13 13h22" />
    </>
  ),
  mueble: <path d="M12 26V8h24v18M8 26h32v8H8zM11 34v8M37 34v8" />,
  arte: <path d="M6 8h36v32H6zM12 34l9-13 7 9 4-5 6 9zM33 14h1" />,
  recuerdo: <path d="M24 41S6 31 6 18a9 9 0 0 1 18-3 9 9 0 0 1 18 3c0 13-18 23-18 23z" />,
  otro: <path d="M6 15l18-9 18 9v19l-18 9-18-9zM6 15l18 9 18-9M24 24v19" />,
};

/** Foto del bien o, si no la hay, un dibujo de su categoría. */
export const Imagen = ({ bien, decorativa = false }: { bien: Pick<BienBreve, 'categoria' | 'foto'>; decorativa?: boolean }) =>
  bien.foto ? (
    <img className="co-imagen" src={bien.foto.url} alt={decorativa ? '' : bien.foto.alt} />
  ) : (
    <span className="co-imagen co-imagen-vacia">
      <svg viewBox="0 0 48 48" aria-hidden="true">
        {TRAZOS[bien.categoria]}
      </svg>
    </span>
  );

export const Boton = ({ children, onClick, tono = 'principal', tipo = 'button' }: { children: ReactNode; onClick?: () => void; tono?: 'principal' | 'secundario' | 'texto'; tipo?: 'button' | 'submit' }) => (
  <button type={tipo} className={`co-boton co-boton-${tono}`} onClick={onClick}>
    {children}
  </button>
);

/** Dentro de la app: el menú ya dice dónde estamos, y la app pone el elemento principal, los márgenes y el aviso legal. */
const Integrada = createContext(false);
export const Pantalla = ({ integrada = false, cabecera, children }: { integrada?: boolean; cabecera: ReactNode; children: ReactNode }) => {
  const Cuerpo = integrada ? 'div' : 'main';
  return (
    <Integrada value={integrada}>
      <div className={`co-app ${integrada ? 'co-integrada' : ''}`}>
        {cabecera}
        <Cuerpo className="co-ancho co-cuerpo">{children}</Cuerpo>
      </div>
    </Integrada>
  );
};

const FASES: Fase[] = ['inventario', 'preferencias', 'propuesta', 'reclamaciones', 'aceptacion'];

/** Banda superior de cada pantalla: dónde estamos, de quién es la herencia y qué toca. */
export const Cabecera = ({ proceso, fase, titulo, intro, children }: { proceso: Proceso; fase: Fase; titulo: string; intro?: string; children?: ReactNode }) => {
  const t = useTextos();
  const n = FASES.indexOf(fase);
  const integrada = useContext(Integrada);
  return (
    <header className="co-cabecera">
      <div className="co-ancho">
        {!integrada && <>
        <p className="co-cabecera-proceso">
          <strong>{proceso.nombre}</strong>
          <span>{t.coordina(proceso.coordina, proceso.coordinaYHereda)}</span>
        </p>
        <div className="co-fases">
          <div aria-hidden="true">
            {FASES.map((f, i) => (
              <i key={f} className={i < n ? 'hecha' : i === n ? 'actual' : ''} />
            ))}
          </div>
          <p>
            {t.faseDe(n + 1, FASES.length, t.fases[fase])}
            {proceso.hasta && <span> · {t.hasta(diaMes(proceso.hasta))}</span>}
          </p>
        </div>
        </>}
        <h1>{titulo}</h1>
        {intro && <p className="co-cabecera-intro">{intro}</p>}
        {children}
      </div>
    </header>
  );
};

/** Ventana modal nativa: el navegador gestiona el foco y la tecla Escape. */
export const Dialogo = ({ titulo, onCerrar, children, amplio = false }: { titulo: string; onCerrar: () => void; children: ReactNode; amplio?: boolean }) => {
  const t = useTextos();
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);
  // Antes de quitarla del documento, para que el foco vuelva al botón que la abrió
  useLayoutEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`co-dialogo ${amplio ? 'co-dialogo-amplio' : ''}`}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onCerrar();
      }}
      onClick={(e) => e.target === ref.current && onCerrar()}
    >
      <div className="co-dialogo-cuerpo">
        <div className="co-dialogo-barra">
          <h2 id={id}>{titulo}</h2>
          <Boton tono="texto" onClick={onCerrar}>
            {t.cerrar}
          </Boton>
        </div>
        {children}
      </div>
    </dialog>
  );
};

/** Campo de texto con su envío. Tras enviar, lo confirma en el mismo sitio. Si `onEnviar` devuelve false, conserva el texto. */
export const FormularioTexto = ({ etiqueta, ayuda, boton, hecho, onEnviar }: { etiqueta: string; ayuda: string; boton: string; hecho: string; onEnviar: (texto: string) => void | Promise<boolean> }) => {
  const id = useId();
  const [texto, setTexto] = useState('');
  const [enviado, setEnviado] = useState(false);
  const enCurso = useRef(false);
  return (
    <form
      className="co-formulario"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!texto.trim() || enCurso.current) return;
        enCurso.current = true;
        const guardado = await onEnviar(texto.trim());
        enCurso.current = false;
        if (guardado === false) return;
        setTexto('');
        setEnviado(true);
      }}
    >
      <label htmlFor={id}>{etiqueta}</label>
      <textarea
        id={id}
        rows={3}
        required
        value={texto}
        aria-describedby={`${id}-ayuda`}
        onChange={(e) => {
          setTexto(e.target.value);
          setEnviado(false);
        }}
      />
      <p id={`${id}-ayuda`} className="co-suave">
        {ayuda}
      </p>
      <Boton tipo="submit" tono="secundario">
        {boton}
      </Boton>
      <p role="status" className="co-hecho">
        {enviado && hecho}
      </p>
    </form>
  );
};

export const Hecho = ({ titulo, children }: { titulo: string; children?: ReactNode }) => (
  <div className="co-panel co-panel-hecho" role="status">
    <h2>{titulo}</h2>
    {children}
  </div>
);

export const AvisoLegal = () => {
  const t = useTextos();
  return useContext(Integrada) ? null : <p className="co-legal">{t.legal}</p>;
};
