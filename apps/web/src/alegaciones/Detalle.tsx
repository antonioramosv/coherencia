import { type AccionAlegacion, type Alegacion, ASUNTOS_DE_INVENTARIO, type DetalleProceso, euros } from '@coherencia/comun';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { consultas, llamar, subirDocumentoDeAlegacion, useCambio } from '../api.ts';
import { AreaTexto, Boton, Campo, Cargando, Fallo, Opciones, Tarjeta, Titulo } from '../componentes.tsx';
import { NoExiste } from '../paginas/noExiste.tsx';
import { ConProceso } from '../paginas/proceso.tsx';
import { RetratoDe } from '../personas/Persona.tsx';
import { ElegirArchivo } from '../patrimonio/Nuevo.tsx';
import { fecha, momento, t } from '../textos/index.ts';
import { estadoDe, nombreDeAlegacion, PRINCIPALES } from './comun.tsx';

type P = { p: DetalleProceso; x: Alegacion };
type Acuerdo = Alegacion['acuerdos'][0];

/** Envía un paso y vuelve a pedir la alegación. Si ya no se puede hacer, el servidor lo explica. */
const useEnviar = ({ p, x }: P) => {
  const cambio = useCambio(p.id);
  return { cambio, enviar: (ruta: string, cuerpo: object = {}, onSuccess?: () => void) => cambio.mutate({ metodo: 'POST', ruta: `/alegaciones/${x.id}${ruta}`, cuerpo }, { onSuccess }) };
};
const Formulario = ({ alEnviar, boton, cambio, children }: { alEnviar: () => void; boton: string; cambio: ReturnType<typeof useCambio>; children: ReactNode }) => (
  <form className="grid gap-4" onSubmit={(e: FormEvent) => { e.preventDefault(); alEnviar(); }}>
    {children}
    <Fallo error={cambio.error} />
    <p><Boton type="submit" disabled={cambio.isPending}>{boton}</Boton></p>
  </form>
);
/** Un texto y un botón. */
const ConTexto = ({ ruta, etiqueta, ayuda, boton, ...px }: P & { ruta: string; etiqueta: string; ayuda?: string; boton: string }) => {
  const [texto, setTexto] = useState('');
  const { cambio, enviar } = useEnviar(px);
  return (
    <Formulario boton={boton} cambio={cambio} alEnviar={() => enviar(ruta, { texto }, () => setTexto(''))}>
      <AreaTexto etiqueta={etiqueta} ayuda={ayuda} required maxLength={3000} value={texto} onChange={(e) => setTexto(e.target.value)} />
    </Formulario>
  );
};
const SoloBoton = ({ ruta, boton, ...px }: P & { ruta: string; boton: string }) => {
  const { cambio, enviar } = useEnviar(px);
  return <><Fallo error={cambio.error} /><p><Boton estilo="secundario" disabled={cambio.isPending} onClick={() => enviar(ruta)}>{boton}</Boton></p></>;
};

const Responder = (px: P) => {
  const [resultado, setResultado] = useState<'ACEPTADA' | 'ACEPTADA_EN_PARTE' | 'RECHAZADA' | ''>('');
  const [texto, setTexto] = useState('');
  const { cambio, enviar } = useEnviar(px);
  const abre = px.x.abierta ? undefined : t('ale.decisionAbre');
  return (
    <Formulario boton={t('ale.enviarRespuesta')} cambio={cambio} alEnviar={() => enviar('/respuesta', { resultado, texto })}>
      <Opciones titulo={t('ale.decision')} nombre="resultado" valor={resultado} cambiar={setResultado} opciones={[
        { valor: 'ACEPTADA', texto: t('ale.decision.ACEPTADA'), ayuda: abre },
        { valor: 'ACEPTADA_EN_PARTE', texto: t('ale.decision.ACEPTADA_EN_PARTE'), ayuda: abre },
        { valor: 'RECHAZADA', texto: t('ale.decision.RECHAZADA'), ayuda: t('ale.decisionNo', { autor: px.x.autor }) },
      ]} />
      <AreaTexto etiqueta={t('ale.motivos')} ayuda={t('ale.motivosAyuda')} rows={5} required maxLength={3000} value={texto} onChange={(e) => setTexto(e.target.value)} />
    </Formulario>
  );
};

const SiONo = ({ titulo, ruta, extra = {}, ...px }: P & { titulo: string; ruta: string; extra?: object }) => {
  const [conforme, setConforme] = useState<'si' | 'no' | ''>('');
  const [motivo, setMotivo] = useState('');
  const { cambio, enviar } = useEnviar(px);
  return (
    <Formulario boton={t('ale.confirmar')} cambio={cambio} alEnviar={() => enviar(ruta, { ...extra, conforme: conforme === 'si', motivo: motivo.trim() || null })}>
      <Opciones titulo={titulo} nombre={ruta} valor={conforme} cambiar={setConforme} opciones={[{ valor: 'si', texto: t('ale.si') }, { valor: 'no', texto: t('ale.no') }]} />
      {conforme && <AreaTexto etiqueta={t(conforme === 'no' ? 'ale.porque' : 'ale.comentario')} opcional={conforme === 'si'} required={conforme === 'no'} maxLength={2000} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}
    </Formulario>
  );
};

const PedirAcuerdo = (px: P) => {
  const [propuesta, setPropuesta] = useState('');
  const [dias, setDias] = useState('14');
  const { cambio, enviar } = useEnviar(px);
  return (
    <Formulario boton={t('ale.pedirBoton')} cambio={cambio} alEnviar={() => enviar('/acuerdos', { propuesta, plazoDias: Number(dias) })}>
      {!px.x.abierta && <p>{t('ale.pedirAyuda')}</p>}
      <AreaTexto etiqueta={t('ale.propuesta')} ayuda={t('ale.propuestaAyuda')} rows={5} required maxLength={3000} value={propuesta} onChange={(e) => setPropuesta(e.target.value)} />
      <Campo etiqueta={t('ale.plazo')} type="number" min={1} max={180} required value={dias} onChange={(e) => setDias(e.target.value)} />
    </Formulario>
  );
};

const Adjuntar = ({ p, x }: P) => {
  const [n, setN] = useState(0);
  const qc = useQueryClient();
  const subir = useMutation({
    mutationFn: (archivo: File) => subirDocumentoDeAlegacion(p.id, x.id, archivo),
    onSettled: () => { setN(n + 1); void qc.invalidateQueries({ queryKey: ['procesos'] }); },
  });
  return (
    <div>
      <ElegirArchivo key={n} etiqueta={t('ale.adjuntar')} ayuda={t('ale.adjuntarAyuda')} acepta="image/jpeg,image/png,image/webp,application/pdf" alElegir={(f) => f && subir.mutate(f)} />
      <p role="status">{subir.isPending && t('bien.subiendo')}</p>
      <Fallo error={subir.error} />
    </div>
  );
};

/** Lo que ha dicho cada persona. Mientras está abierta, el servidor solo manda lo que se puede enseñar. */
const Partes = ({ k, veTodas }: { k: Acuerdo; veTodas: boolean }) => {
  const abierto = k.estado === 'ABIERTO';
  if (abierto && !veTodas) {
    const mia = k.partes[0];
    return mia?.respuesta ? <p>{t('ale.tuParte', { respuesta: t(`ale.parte.${mia.respuesta}`) })}{mia.motivo && `. ${mia.motivo}`}</p> : null;
  }
  return (
    <ul className="divide-y divide-linea">
      {k.partes.map((y) => (
        <li key={y.participanteId} className="py-2">
          <strong>{y.nombre}</strong>: {y.respuesta ? t(`ale.parte.${y.respuesta}`) : t(!abierto ? 'ale.parte.noRespondio' : y.respondidoEn ? 'ale.parte.respondio' : 'ale.parte.falta')}
          <span className="text-suave">{[y.respondidoPor && t('ale.parte.por', { nombre: y.respondidoPor }), !y.respondidoEn && y.vistoEn && t('ale.parte.vista', { fecha: fecha(y.vistoEn) })].filter(Boolean).map((s) => ` · ${s}`)}</span>
          {y.motivo && <span className="block whitespace-pre-line wrap-anywhere">{y.motivo}</span>}
        </li>
      ))}
    </ul>
  );
};

const Historia = ({ p, x }: { p: DetalleProceso; x: Alegacion }) => (
  <section className="grid gap-3">
    <h2>{t('ale.historia')}</h2>
    {x.hayReservados && <p className="text-suave">{t('ale.hayReservados', { autor: x.autor })}</p>}
    <ol>
      {x.pasos.map((s) => {
        const cerrado = s.tipo === 'ACUERDO_ALCANZADO' || s.tipo === 'ACUERDO_NO_ALCANZADO' ? x.acuerdos.find((k) => k.id === s.acuerdoId) : undefined;
        return (
          <li key={s.id} className="relative flex gap-4 pb-6 not-last:before:absolute not-last:before:left-5 not-last:before:h-full not-last:before:w-0.5 not-last:before:bg-linea">
            <RetratoDe p={p} nombre={s.autor} className="relative size-10 text-base ring-4 ring-crudo" />
            <div className="grid min-w-0 flex-1 gap-1">
            <p className="font-semibold">{t(`ale.paso.${s.tipo}`, { autor: s.autor, resultado: s.resultado ? t(`ale.resultado.${s.resultado}`).toLowerCase() : t('ale.respondida').toLowerCase() })}</p>
            {s.texto && <p className="whitespace-pre-line wrap-anywhere">{s.texto}</p>}
            {s.valorCent !== null && <p>{t('ale.quedo', { valor: euros(s.valorCent) })}</p>}
            {cerrado && <Partes k={cerrado} veTodas />}
            <p className="text-base text-suave"><time dateTime={s.creadoEn}>{momento(s.creadoEn)}</time>{s.reservado && ` · ${t('ale.soloEntre', { autor: x.autor })}`}</p>
            </div>
          </li>
        );
      })}
    </ol>
  </section>
);

const Accion = ({ que, ...px }: P & { que: AccionAlegacion }) => {
  const { p, x } = px;
  const abierto = x.acuerdos.find((k) => k.estado === 'ABIERTO');
  switch (que) {
    case 'RESPONDER': return <><h3>{t('ale.responder')}</h3><Responder {...px} /></>;
    case 'CONFORMIDAD': {
      const paso = x.pasos.findLast((s) => s.tipo === 'RESPUESTA');
      return paso && <><SiONo key={paso.id} {...px} titulo={t('ale.conformidad')} ruta="/conformidad" extra={{ pasoId: paso.id }} /><p className="text-base text-suave">{t('ale.noSupone')}</p></>;
    }
    case 'RESPONDER_ACUERDO': return abierto && <><p>{t('ale.votarAyuda')}</p><p>{t('ale.noSupone')}</p><SiONo key={abierto.id} {...px} titulo={t('ale.votar')} ruta={`/acuerdos/${abierto.id}/respuesta`} /></>;
    case 'CERRAR_ACUERDO': return abierto && <><h3>{t('ale.cerrar')}</h3><p>{t('ale.cerrarAyuda')}</p><SoloBoton {...px} ruta={`/acuerdos/${abierto.id}/cierre`} boton={t('ale.cerrarBoton')} /></>;
    case 'DEJAR_CONSTANCIA': return <><h3>{t('ale.constancia')}</h3><p>{t('ale.constanciaAyuda')}</p><ConTexto {...px} ruta="/constancia" etiqueta={t('ale.constanciaTexto')} boton={t('ale.constanciaBoton')} /></>;
    case 'APLICAR': return (
      <>
        <h3>{t('ale.aplicar')}</h3>
        <p>{t('ale.aplicarAyuda')}</p>
        {ASUNTOS_DE_INVENTARIO.includes(x.asunto) && <p><Link className="inline-flex min-h-12 items-center" to={`/procesos/${p.id}/${x.bienId ? `bienes/${x.bienId}` : x.asunto === 'TESTAMENTO' ? 'voluntad' : 'patrimonio'}`}>{x.bienId ? t('ale.irBien', { nombre: x.sobre }) : t(x.asunto === 'TESTAMENTO' ? 'ale.irVoluntad' : 'ale.irInventario')}</Link></p>}
        <ConTexto {...px} ruta="/aplicacion" etiqueta={t('ale.aplicarTexto')} boton={t('ale.aplicarBoton')} />
      </>
    );
    case 'ESCRIBIR': return <ConTexto {...px} ruta="/mensajes" etiqueta={t('ale.mensaje')} ayuda={t(x.abierta ? 'ale.mensajeAbierto' : 'ale.mensajeReservado')} boton={t('ale.escribirBoton')} />;
    case 'PEDIR_ACUERDO': return <PedirAcuerdo {...px} />;
    case 'ABRIR': return <><p>{t('ale.abrirAyuda')}</p><SoloBoton {...px} ruta="/apertura" boton={t('ale.abrirBoton')} /></>;
    case 'RETIRAR': return <ConTexto {...px} ruta="/retirada" etiqueta={t('ale.retirarTexto')} ayuda={t('ale.retirarAyuda')} boton={t('ale.retirarBoton')} />;
    case 'ADJUNTAR': return null; // Va con los documentos
  }
};
const VOLUNTARIAS = [['ESCRIBIR', 'ale.escribir'], ['PEDIR_ACUERDO', 'ale.pedir'], ['ABRIR', 'ale.abrir'], ['RETIRAR', 'ale.retirar']] as const;

const Ficha = ({ p, x }: P) => {
  const { state } = useLocation() as { state: { enviada?: boolean } | null };
  const abierto = x.acuerdos.find((k) => k.estado === 'ABIERTO');
  const pendienteDeMi = abierto?.meToca ? abierto.id : null;
  // Deja constancia de cuándo la abrió por primera vez quien tiene que responder
  useEffect(() => { if (pendienteDeMi) void llamar('POST', `/procesos/${p.id}/alegaciones/${x.id}/visto`).catch(() => {}); }, [p.id, x.id, pendienteDeMi]);
  const principales = PRINCIPALES.filter((a) => x.puedo.includes(a));
  const otras = VOLUNTARIAS.filter(([a]) => x.puedo.includes(a));
  return (
    <div className="grid gap-6">
      <p><Link to={`/procesos/${p.id}/alegaciones`}>{t('ale.volver')}</Link></p>
      <Titulo>{nombreDeAlegacion(x)}</Titulo>
      <div role="status">{state?.enviada && x.esMia && x.pasos.length === 0 && <p className="rounded-lg border-l-4 border-verde bg-verde-claro px-4 py-3 font-semibold">{t('ale.enviada')}</p>}</div>
      <div className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-[1.6fr_1fr] lg:grid-rows-[auto_1fr]">
      <Tarjeta className="grid gap-2 lg:col-start-2">
        <p className="text-[1.2rem] font-semibold">{estadoDe(x)}</p>
        <p><strong>{t(x.abierta ? 'ale.esAbierta' : 'ale.esReservada')}.</strong> {t('ale.laVen', { nombres: new Intl.ListFormat('es').format(x.laVen) })}</p>
        {x.coordinaConInteres && x.bloquea && <p>{t('ale.interes')}</p>}
      </Tarjeta>
      <div className="grid gap-8 lg:col-start-1 lg:row-span-2 lg:row-start-1">
      <section className="grid gap-3">
        <p className="text-base text-suave">{t('ale.de', { autor: x.autor, fecha: fecha(x.creadoEn) })}</p>
        <p className="whitespace-pre-line wrap-anywhere">{x.texto}</p>
        {(x.valorAntesCent !== null || x.valorCent !== null) && (
          <dl className="grid gap-1">
            {([['ale.valorAntes', x.valorAntesCent], ['ale.valorPropuesto', x.valorCent]] as const).map(([k, v]) => v !== null && <div key={k} className="flex flex-wrap gap-x-2"><dt className="text-suave">{t(k)}:</dt><dd className="font-semibold">{euros(v)}</dd></div>)}
          </dl>
        )}
      </section>
      {abierto && (
        <Tarjeta className="grid gap-3">
          <h2>{t('ale.acuerdo')}</h2>
          <p className="whitespace-pre-line wrap-anywhere">{abierto.propuesta}</p>
          <p className="text-base text-suave">{t('ale.acuerdoPlazo', { n: abierto.respondidas, total: abierto.total, fecha: fecha(abierto.plazo) })}</p>
          <Partes k={abierto} veTodas={p.miRol === 'COORDINADOR'} />
        </Tarjeta>
      )}
      {principales.length > 0 && (
        <section className="grid gap-4 rounded-2xl border-2 border-verde p-5">
          <h2>{t('ale.teToca')}</h2>
          {principales.map((a) => <div key={a} className="grid gap-3"><Accion que={a} p={p} x={x} /></div>)}
        </section>
      )}
      {x.pasos.length > 0 && <Historia p={p} x={x} />}
      </div>
      <div className="grid gap-6 lg:col-start-2">
      {(x.documentos.length > 0 || x.puedo.includes('ADJUNTAR')) && (
        <section className="grid gap-3">
          <h2>{t('ale.documentos')}</h2>
          {x.documentos.length > 0 && <ul>{x.documentos.map((d) => <li key={d.id}><a className="inline-flex min-h-12 items-center wrap-anywhere" href={`/api/procesos/${p.id}/alegaciones/${x.id}/documentos/${d.id}`}>{d.nombre}</a><span className="text-base text-suave"> · {fecha(d.creadoEn)}</span></li>)}</ul>}
          {x.puedo.includes('ADJUNTAR') && <Adjuntar p={p} x={x} />}
        </section>
      )}
      {otras.length > 0 && (
        <section className="grid gap-2">
          {otras.map(([a, titulo]) => (
            <details key={a} className="rounded-lg border border-linea px-5 py-1">
              <summary className="min-h-12 cursor-pointer py-2.5 font-semibold">{t(titulo)}</summary>
              <div className="grid gap-3 pb-4"><Accion que={a} p={p} x={x} /></div>
            </details>
          ))}
        </section>
      )}
      </div>
      </div>
    </div>
  );
};

const Contenido = ({ p, id }: { p: DetalleProceso; id: string }) => {
  const { data, error } = useQuery(consultas.alegaciones(p.id));
  if (!data) return error ? <Fallo error={error} /> : <Cargando />;
  const x = data.find((y) => y.id === id);
  return x ? <Ficha key={x.id} p={p} x={x} /> : <NoExiste />;
};
export const DetalleAlegacion = () => {
  const { alegacionId = '' } = useParams();
  return <ConProceso>{(p) => <Contenido p={p} id={alegacionId} />}</ConProceso>;
};
