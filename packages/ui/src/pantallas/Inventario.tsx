import { useState } from 'react';
import { AvisoLegal, Boton, Cabecera, Dialogo, FormularioTexto, Hecho, Imagen } from '../componentes/basicos.js';
import { euros, fecha } from '../formato.js';
import { useTextos } from '../textos/contexto.js';
import type { Aviso, Bien, Categoria, Centimos, Proceso } from '../tipos.js';

type Grupo = 'inmuebles' | 'objetos' | 'dinero';
const grupoDe = (c: Categoria): Grupo => (c === 'inmueble' ? 'inmuebles' : c === 'inversion' || c === 'dinero' ? 'dinero' : 'objetos');
const suma = (bienes: Bien[]) => bienes.reduce((s, b) => s + b.valorCent, 0);

export interface PropsInventario {
  proceso: Proceso;
  bienes: Bien[];
  dineroCent: Centimos;
  deudasCent?: Centimos;
  parteCent: Centimos;
  confirmado: boolean;
  onRecuerdo: (bienId: string, texto: string) => void;
  onAviso: (aviso: Aviso) => void;
  onConfirmar: () => void;
}

export const PantallaInventario = ({ proceso, bienes, dineroCent, deudasCent = 0, parteCent, confirmado, onRecuerdo, onAviso, onConfirmar }: PropsInventario) => {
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
    <div className="co-app">
      <Cabecera proceso={proceso} fase="inventario" titulo={ti.titulo} intro={ti.intro}>
        <dl className="co-cifras">
          <div>
            <dt>{ti.total}</dt>
            <dd>{euros(suma(bienes) + dineroCent - deudasCent)}</dd>
          </div>
          <div>
            <dt>{t.tuParte}</dt>
            <dd>{euros(parteCent)}</dd>
          </div>
        </dl>
        <div className="co-franja" aria-hidden="true">
          {grupos.map(({ g, total }) => total > 0 && <i key={g} className={`co-tono-${g}`} style={{ flexGrow: total }} />)}
        </div>
        <ul className="co-leyenda">
          {grupos.map(({ g, total }) => (
            <li key={g}>
              <i className={`co-tono-${g}`} />
              {ti.grupos[g]} <strong>{euros(total)}</strong>
            </li>
          ))}
        </ul>
      </Cabecera>

      <main className="co-ancho co-cuerpo">
        {grupos.map(({ g, suyos }) => (
          <section key={g} aria-labelledby={`grupo-${g}`}>
            <h2 id={`grupo-${g}`}>{ti.grupos[g]}</h2>
            <div className="co-rejilla">
              {suyos.map((b) => (
                <article key={b.id} className="co-bien">
                  <Imagen bien={b} decorativa />
                  <div className="co-bien-texto">
                    <h3>
                      <button type="button" aria-haspopup="dialog" onClick={() => setAbierto(b.id)}>
                        {b.nombre}
                      </button>
                    </h3>
                    <p className="co-bien-valor">{euros(b.valorCent)}</p>
                    <p className="co-suave">{b.herencia ? `${b.herencia} · ${t.origenes[b.origenValor]}` : t.origenes[b.origenValor]}</p>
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
          {confirmado ? (
            <Hecho titulo={ti.confirmado}>
              <p>{ti.confirmadoAyuda}</p>
            </Hecho>
          ) : (
            <div className="co-panel">
              <p>{ti.confirmarAyuda}</p>
              <Boton onClick={onConfirmar}>{ti.confirmar}</Boton>
            </div>
          )}
          <Boton tono="secundario" onClick={() => setFalta(true)}>
            {ti.falta}
          </Boton>
          <AvisoLegal />
        </section>
      </main>

      {bien && (
        <FichaBien
          key={bien.id}
          bien={bien}
          onCerrar={() => setAbierto(undefined)}
          onRecuerdo={(texto) => onRecuerdo(bien.id, texto)}
          onAviso={(tipo, texto) => onAviso({ tipo, bienId: bien.id, texto })}
        />
      )}
      {falta && (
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
    </div>
  );
};

export interface PropsFichaBien {
  bien: Bien;
  onCerrar: () => void;
  onRecuerdo: (texto: string) => void;
  onAviso: (tipo: 'valor_cuestionado' | 'condicion_cuestionada', texto: string) => void;
}

export const FichaBien = ({ bien, onCerrar, onRecuerdo, onAviso }: PropsFichaBien) => {
  const t = useTextos();
  const ti = t.inventario;
  const aviso = (tipo: 'valor_cuestionado' | 'condicion_cuestionada', titulo: string, etiqueta: string) => (
    <details className="co-desplegable">
      <summary>{titulo}</summary>
      <FormularioTexto etiqueta={etiqueta} ayuda={ti.avisoAyuda} boton={ti.enviarAviso} hecho={ti.avisoEnviado} onEnviar={(texto) => onAviso(tipo, texto)} />
    </details>
  );
  return (
    <Dialogo titulo={bien.nombre} onCerrar={onCerrar} amplio>
      <div className="co-ficha">
        <Imagen bien={bien} />
        <div>
          <p className="co-ficha-valor">{euros(bien.valorCent)}</p>
          <p className="co-suave">{ti.valorDel(t.origenes[bien.origenValor], fecha(bien.fechaValor))}</p>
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
          ) : (
            <p className="co-suave">{ti.sinRecuerdos}</p>
          )}
          <FormularioTexto etiqueta={ti.nuevoRecuerdo} ayuda={ti.nuevoRecuerdoAyuda} boton={ti.guardarRecuerdo} hecho={ti.recuerdoGuardado} onEnviar={onRecuerdo} />
        </section>
      </div>
    </Dialogo>
  );
};
