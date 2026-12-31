import { type ReactNode, useState } from 'react';
import { Anillo, type Tono } from '../componentes/anillo.js';
import { AvisoLegal, Boton, Cabecera, Dialogo, FormularioTexto, Hecho, Imagen, Pantalla } from '../componentes/basicos.js';
import { euros, fecha } from '../formato.js';
import { useTextos } from '../textos/contexto.js';
import type { Aviso, AvisoEnviado, Bien, Categoria, Centimos, Proceso } from '../tipos.js';

type Grupo = 'inmuebles' | 'objetos' | 'dinero';
const grupoDe = (c: Categoria): Grupo => (c === 'inmueble' ? 'inmuebles' : c === 'inversion' || c === 'dinero' ? 'dinero' : 'objetos');
const TONO: Record<Grupo, Tono> = { inmuebles: 'principal', objetos: 'barro', dinero: 'dinero' };
const suma = (bienes: Bien[]) => bienes.reduce((s, b) => s + b.valorCent, 0);

export interface PropsInventario {
  proceso: Proceso;
  bienes: Bien[];
  dineroCent: Centimos;
  deudasCent?: Centimos;
  /** Sin ella, quien mira no hereda. */
  parteCent?: Centimos;
  /** Quien solo mira, o cuando el inventario ya está cerrado. */
  soloLectura?: boolean;
  /** Avisos propios sobre bienes que faltan. */
  avisos?: AvisoEnviado[];
  confirmado: boolean;
  /** Si devuelven false, el texto se conserva para volver a intentarlo. */
  onRecuerdo: (bienId: string, texto: string) => void | Promise<boolean>;
  onComentario?: (bienId: string, texto: string) => void | Promise<boolean>;
  onAviso?: (aviso: Aviso) => void | Promise<boolean>;
  /** Lo que la app enseña para alegar, sobre un bien o sobre todo el inventario. Sustituye a los avisos, y sale también en solo lectura. */
  alegaciones?: (bienId?: string) => ReactNode;
  onConfirmar: () => void;
  /** Dentro de la app, con su propio menú. */
  integrada?: boolean;
  /** Bajo el título: otras vistas del inventario. */
  vistas?: ReactNode;
}

export const PantallaInventario = ({ proceso, bienes, dineroCent, deudasCent = 0, parteCent, soloLectura = false, avisos = [], confirmado, onRecuerdo, onComentario, onAviso, alegaciones, onConfirmar, integrada, vistas }: PropsInventario) => {
  const t = useTextos();
  const ti = t.inventario;
  const [abierto, setAbierto] = useState<string>();
  const [falta, setFalta] = useState(false);
  const bien = bienes.find((b) => b.id === abierto);
  const grupos = (['inmuebles', 'objetos', 'dinero'] as const)
    .map((g) => {
      const suyos = bienes.filter((b) => grupoDe(b.categoria) === g);
      return { g, suyos, total: suma(suyos) + (g === 'dinero' ? dineroCent - deudasCent : 0) };
    })
    .filter((x) => x.suyos.length || (x.g === 'dinero' && (dineroCent || deudasCent)));

  return (
    <Pantalla integrada={integrada} cabecera={
      <Cabecera proceso={proceso} fase="inventario" titulo={ti.titulo}>
        {vistas}
        <div className="co-balance">
          <Anillo tramos={grupos.map(({ g, total }) => ({ id: g, valor: total, tono: TONO[g] }))}>
            <span>{ti.total}</span>
            <strong>{euros(suma(bienes) + dineroCent - deudasCent)}</strong>
          </Anillo>
          <dl className="co-lineas">
            {grupos.map(({ g, total }) => (
              <div key={g}>
                <dt>
                  <i className={`co-punto co-fondo-${TONO[g]}`} aria-hidden="true" />
                  {ti.grupos[g]}
                </dt>
                <dd>{euros(total)}</dd>
              </div>
            ))}
            {parteCent !== undefined && (
              <div className="co-linea-parte">
                <dt>{t.tuParte}</dt>
                <dd>{euros(parteCent)}</dd>
              </div>
            )}
          </dl>
        </div>
      </Cabecera>
    }>
        {grupos.map(({ g, suyos }) => (
          <section key={g} aria-labelledby={`grupo-${g}`}>
            <h2 id={`grupo-${g}`}>{ti.grupos[g]}</h2>
            <div className={`co-album co-album-${g}`}>
              {suyos.map((b) => (
                <article key={b.id} className="co-bien">
                  <Imagen bien={b} decorativa />
                  <div className="co-bien-texto">
                    <h3>
                      <button type="button" aria-haspopup="dialog" onClick={() => setAbierto(b.id)}>
                        {b.nombre}
                      </button>
                    </h3>
                    <p className="co-bien-valor">{b.sinValor ? ti.sinValor : euros(b.valorCent)}</p>
                    <p className="co-suave co-bien-origen">{[b.herencia, !b.sinValor && t.origenes[b.origenValor]].filter(Boolean).join(' · ')}</p>
                    {b.condiciones?.length ? <p className="co-etiqueta">{ti.conCondicion}</p> : null}
                    {b.recuerdos[0] && (
                      <blockquote>
                        <p>«{b.recuerdos[0].texto}»</p>
                        <footer>
                          {b.recuerdos[0].autor}
                          {b.recuerdos.length > 1 && ` · ${ti.recuerdos(b.recuerdos.length)}`}
                        </footer>
                      </blockquote>
                    )}
                  </div>
                </article>
              ))}
              {g === 'dinero' && (
                <div className="co-dinero">
                  <h3>{ti.dinero}</h3>
                  <p className="co-bien-valor">{euros(dineroCent)}</p>
                  {deudasCent > 0 && (
                    <p>
                      {ti.deudas}: <strong>{euros(deudasCent)}</strong>
                    </p>
                  )}
                  <p>{ti.dineroAyuda}</p>
                </div>
              )}
            </div>
          </section>
        ))}

        <section className="co-cierre">
          {avisos.length > 0 && <Avisos avisos={avisos} />}
          {soloLectura ? null : confirmado ? (
            <Hecho titulo={ti.confirmado} />
          ) : (
            <div className="co-panel">
              <Boton onClick={onConfirmar}>{ti.confirmar}</Boton>
              <p className="co-suave">{ti.confirmarAyuda}</p>
            </div>
          )}
          {alegaciones?.()}
          {!soloLectura && onAviso && (
            <Boton tono="secundario" onClick={() => setFalta(true)}>
              {ti.falta}
            </Boton>
          )}
          <AvisoLegal />
        </section>

      {bien && (
        <FichaBien
          key={bien.id}
          bien={bien}
          onCerrar={() => setAbierto(undefined)}
          soloLectura={soloLectura}
          onRecuerdo={(texto) => onRecuerdo(bien.id, texto)}
          onComentario={onComentario && ((texto) => onComentario(bien.id, texto))}
          onAviso={onAviso && ((tipo, texto) => onAviso({ tipo, bienId: bien.id, texto }))}
          alegaciones={alegaciones?.(bien.id)}
        />
      )}
      {falta && onAviso && (
        <Dialogo titulo={ti.falta} onCerrar={() => setFalta(false)}>
          <FormularioTexto
            etiqueta={ti.faltaEtiqueta}
            ayuda={ti.avisoAyuda}
            boton={ti.enviarAviso}
            hecho={ti.avisoEnviado}
            onEnviar={(texto) => onAviso({ tipo: 'bien_que_falta', texto })}
          />
        </Dialogo>
      )}
    </Pantalla>
  );
};

const Avisos = ({ avisos }: { avisos: AvisoEnviado[] }) => {
  const ti = useTextos().inventario;
  return (
    <section>
      <h3>{ti.avisos}</h3>
      <ul className="co-recuerdos">
        {avisos.map((a) => (
          <li key={a.id}>
            <p>{a.texto}</p>
            <p className="co-suave">{a.autor}</p>
            <p>{a.respuesta ? `${ti.respuesta}: ${a.respuesta}` : ti.sinRespuesta}</p>
          </li>
        ))}
      </ul>
    </section>
  );
};

export interface PropsFichaBien {
  bien: Bien;
  soloLectura?: boolean;
  onComentario?: (texto: string) => void | Promise<boolean>;
  onCerrar: () => void;
  onRecuerdo: (texto: string) => void | Promise<boolean>;
  onAviso?: (tipo: 'valor_cuestionado' | 'condicion_cuestionada', texto: string) => void | Promise<boolean>;
  alegaciones?: ReactNode;
}

export const FichaBien = ({ bien, soloLectura = false, onCerrar, onRecuerdo, onComentario, onAviso, alegaciones }: PropsFichaBien) => {
  const t = useTextos();
  const ti = t.inventario;
  const aviso = (tipo: 'valor_cuestionado' | 'condicion_cuestionada', titulo: string, etiqueta: string) => !soloLectura && onAviso && (
    <details className="co-desplegable">
      <summary>{titulo}</summary>
      <FormularioTexto etiqueta={etiqueta} ayuda={ti.avisoAyuda} boton={ti.enviarAviso} hecho={ti.avisoEnviado} onEnviar={(texto) => onAviso(tipo, texto)} />
    </details>
  );
  return (
    <Dialogo titulo={bien.nombre} onCerrar={onCerrar} amplio>
      <div className="co-ficha">
        <Imagen bien={bien} />
        {bien.masFotos?.map((f) => (
          <img key={f.url} className="co-imagen" src={f.url} alt={f.alt} loading="lazy" />
        ))}
        <div className="co-ficha-cifra">
          <p className="co-ficha-valor">{bien.sinValor ? ti.sinValor : euros(bien.valorCent)}</p>
          {!bien.sinValor && <p className="co-suave">{ti.valorDel(t.origenes[bien.origenValor], fecha(bien.fechaValor))}</p>}
          {aviso('valor_cuestionado', ti.cuestionarValor, ti.cuestionarValorEtiqueta)}
        </div>
        {bien.descripcion && <p>{bien.descripcion}</p>}
        {bien.datos && (
          <div>
            <dl className="co-datos">
              {bien.datos.map((d) => (
                <div key={d.etiqueta}>
                  <dt>{d.etiqueta}</dt>
                  <dd>{d.valor}</dd>
                </div>
              ))}
            </dl>
            {bien.fuenteDatos && <p className="co-suave">{ti.fuente(bien.fuenteDatos)}</p>}
          </div>
        )}
        {bien.condiciones?.length ? (
          <section className="co-condicion">
            <h3>{ti.condiciones}</h3>
            {bien.condiciones.map((c) => (
              <p key={c.clausula + c.texto}>
                {c.texto} <span className="co-suave">{ti.condicionOrigen(c.clausula, c.introducidaPor)}</span>
              </p>
            ))}
            {aviso('condicion_cuestionada', ti.cuestionarCondicion, ti.cuestionarCondicionEtiqueta)}
          </section>
        ) : null}
        <section>
          <h3>{ti.tituloRecuerdos}</h3>
          {bien.recuerdos.length ? (
            <ul className="co-recuerdos">
              {bien.recuerdos.map((r) => (
                <li key={r.id}>
                  <p>«{r.texto}»</p>
                  <p className="co-suave">{r.autor}</p>
                </li>
              ))}
            </ul>
          ) : null}
          {!soloLectura && <FormularioTexto etiqueta={ti.nuevoRecuerdo} ayuda={ti.nuevoRecuerdoAyuda} boton={ti.guardarRecuerdo} hecho={ti.recuerdoGuardado} onEnviar={onRecuerdo} />}
        </section>
        {alegaciones}
        {bien.avisos?.length ? <Avisos avisos={bien.avisos} /> : null}
        {(bien.comentarios?.length || (onComentario && !soloLectura)) && (
          <section>
            <h3>{ti.tituloComentarios}</h3>
            <ul className="co-recuerdos">
              {bien.comentarios?.map((c) => (
                <li key={c.id}>
                  <p>{c.texto}</p>
                  <p className="co-suave">{c.autor}</p>
                </li>
              ))}
            </ul>
            {onComentario && !soloLectura && (
              <FormularioTexto etiqueta={ti.nuevoComentario} ayuda={ti.nuevoRecuerdoAyuda} boton={ti.enviarComentario} hecho={ti.comentarioEnviado} onEnviar={onComentario} />
            )}
          </section>
        )}
      </div>
    </Dialogo>
  );
};
