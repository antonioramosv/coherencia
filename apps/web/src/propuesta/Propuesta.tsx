import type { BienEnPropuesta, DetalleProceso, MiPropuesta, PropuestaPublicada } from '@coherencia/comun';
import { euros, FASES_DE_PROPUESTA, leerEuros } from '@coherencia/comun';
import { type Categoria, PantallaPropuesta } from '@coherencia/ui';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { consultas, urlAdjunto, useCambio } from '../api.ts';
import { Boton, Campo, Cargando, Fallo, Nota, Tarjeta, Titulo } from '../componentes.tsx';
import { Vistas } from '../marco.tsx';
import { ConProceso } from '../paginas/proceso.tsx';
import { t } from '../textos/index.ts';
import { ZonaTaller } from './Taller.tsx';
import { laParte } from './comun.ts';

type P = { p: DetalleProceso };

/** No hay reparto posible: cada persona puede subir lo que aportaría, y nadie sabrá quién lo ha hecho. */
const Aportacion = ({ p, a }: P & { a: NonNullable<MiPropuesta['aportacion']> }) => {
  const [valor, setValor] = useState('');
  const cambio = useCambio(p.id);
  const cent = leerEuros(valor);
  const [error, setError] = useState(false);
  const guardar = (aportacionMaxCent: number) => cambio.mutate({ metodo: 'PUT', ruta: '/propuesta/aportacion', cuerpo: { aportacionMaxCent } }, { onSuccess: () => { setValor(''); setError(false); } });
  return (
    <Tarjeta>
      <form className="grid max-w-xl gap-4" onSubmit={(e) => {
        e.preventDefault();
        setError(cent === null);
        if (cent !== null) guardar(cent);
      }}>
        <h2>{t('prop.aportarTitulo')}</h2>
        <p>{t('prop.aportarAyuda', { actual: euros(a.actualCent) })}</p>
        <Campo etiqueta={t('prop.aportarCuanto')} ayuda={t('prop.aportarSecreto')} inputMode="decimal" required value={valor} onChange={(e) => setValor(e.target.value)} error={error && cent === null ? t('prop.aportarError') : null} />
        <div className="flex flex-wrap gap-3">
          <Boton type="submit" disabled={cambio.isPending}>{t('prop.aportarGuardar')}</Boton>
          {!a.revisada && <Boton type="button" estilo="secundario" disabled={cambio.isPending} onClick={() => guardar(a.actualCent)}>{t('prop.aportarIgual')}</Boton>}
        </div>
        <p role="status">{a.revisada && t('prop.aportarHecho')}</p>
        <Fallo error={cambio.error} />
      </form>
    </Tarjeta>
  );
};

/** Compartir es voluntario: hace falta el sí de cada persona. */
const Compartir = ({ p, o }: P & { o: MiPropuesta['compartir'][number] }) => {
  const cambio = useCambio(p.id);
  const responder = (acepta: boolean) => cambio.mutate({ metodo: 'PUT', ruta: `/propuesta/compartir/${o.id}`, cuerpo: { acepta } });
  return (
    <Tarjeta className="grid gap-4">
      <h2>{t('prop.compartirTitulo', { bien: o.bien, con: new Intl.ListFormat('es').format(o.con) })}</h2>
      <p>{t('prop.compartirAyuda', { parte: laParte(o.num, o.den), importe: euros(Math.floor((o.valorCent * o.num) / o.den)) })}</p>
      {o.respuesta === null ? <div className="flex flex-wrap gap-3">
        <Boton disabled={cambio.isPending} onClick={() => responder(true)}>{t('prop.compartirSi')}</Boton>
        <Boton estilo="secundario" disabled={cambio.isPending} onClick={() => responder(false)}>{t('prop.compartirNo')}</Boton>
      </div> : <><p className="font-semibold">{t('prop.compartirHecho')}</p><p><Boton estilo="discreto" disabled={cambio.isPending} onClick={() => responder(false)}>{t('prop.compartirRetirar')}</Boton></p></>}
      <p className="text-base text-suave">{t('prop.compartirSecreto')}</p>
      <Fallo error={cambio.error} />
    </Tarjeta>
  );
};

const Versiones = ({ d, actual, elegir }: { d: MiPropuesta; actual: number; elegir: (n: number) => void }) => d.versiones.length < 2 ? null : (
  <nav aria-label={t('prop.versiones')} className="flex flex-wrap gap-2">
    {d.versiones.map((v) => (
      <button key={v.numero} type="button" aria-current={v.numero === actual ? 'true' : undefined} onClick={() => elegir(v.numero)}
        className={`min-h-12 cursor-pointer rounded-lg border-2 px-4 ${v.numero === actual ? 'border-verde bg-verde font-semibold text-white' : 'border-linea hover:border-verde'}`}>{t('prop.version', { n: v.numero })}</button>
    ))}
  </nav>
);

const Publicada = ({ p, x, d, elegir }: P & { x: PropuestaPublicada; d: MiPropuesta; elegir: (n: number) => void }) => {
  const coordina = p.participantes.find((y) => y.rol === 'COORDINADOR');
  const bien = (b: BienEnPropuesta) => ({
    categoria: b.categoria.toLowerCase() as Categoria, foto: b.fotoId ? { url: urlAdjunto(p.id, b.fotoId), alt: b.nombre } : undefined,
  });
  return (
    <PantallaPropuesta
      integrada
      proceso={{ nombre: p.nombre, coordina: coordina?.nombre ?? '', coordinaYHereda: !!coordina?.hereda }}
      nota={(d.versiones.length > 1 || !x.vigente || x.hayMasHerencias) && (
        <div className="grid gap-3">
          <Versiones d={d} actual={x.numero} elegir={elegir} />
          {!x.vigente && <Nota>{t('prop.noVigente')}</Nota>}
          {x.hayMasHerencias && <Nota>{t('prop.masHerencias')}</Nota>}
        </div>
      )}
      propuesta={{
        version: x.numero, publicadaEn: x.publicadaEn, yo: x.mia?.participanteId, optimo: x.optimo, dependeDeVentas: x.dependeDeVentas, avisos: x.avisos,
        personas: x.personas.map((y) => ({ ...y, id: y.participanteId, bienes: y.bienes.map((b) => ({ ...b, ...bien(b), compartido: b.compartido ?? undefined })) })),
        // La primera frase repite lo que ya dice el título
        explicacion: (x.mia?.explicacion ?? []).filter((y, i, todas) => i > 0 || todas.length === 1 || !y.startsWith('Recibes ')),
        satisfaccion: x.mia?.satisfaccion ? { propia: x.mia.satisfaccion.propia, minimoGrupo: x.mia.satisfaccion.minimo ?? undefined } : undefined,
        porHerencia: x.mia?.porHerencia, ajustadaManualmente: x.ajustada, motivoAjuste: x.motivoAjuste ?? undefined, motivos: x.motivos,
        fuera: x.fuera.map((b) => ({ ...b, ...bien(b), destino: b.destino === 'VENDER' ? 'vender' as const : 'donar' as const, motivo: b.motivo ?? undefined })),
      }}
    />
  );
};

const Vista = ({ p }: P) => {
  const [q, setQ] = useSearchParams();
  const version = Number(q.get('version')) || undefined;
  const { data: d, error } = useQuery(consultas.propuesta(p.id, version));
  useEffect(() => { document.title = `${t('fase.PROPUESTA')} · ${t('app.nombre')}`; }, []);
  if (!d) return error ? <Fallo error={error} /> : <Cargando />;
  const coordina = p.miRol === 'COORDINADOR' && FASES_DE_PROPUESTA.some((f) => f === p.fase);
  const ver = coordina && q.get('ver') !== 'publicada' ? '' : 'publicada';
  const vistas = coordina && d.publicada && <Vistas etiqueta={t('fase.PROPUESTA')} actual={ver} vistas={[{ id: '', texto: t('prop.preparar') }, { id: 'publicada', texto: t('prop.publicada') }]} />;
  return (
    <div className="grid gap-8">
      {(d.aportacion || d.compartir.length > 0) && (
        <section aria-label={t('prop.preguntas')} className="grid items-start gap-5 xl:grid-cols-2">
          {d.aportacion && <Aportacion p={p} a={d.aportacion} />}
          {d.compartir.map((o) => <Compartir key={o.id} p={p} o={o} />)}
        </section>
      )}
      {ver !== '' && vistas}
      {ver === '' ? <ZonaTaller p={p} sobre={vistas} /> : d.publicada ? (
        <Publicada p={p} x={d.publicada} d={d} elegir={(n) => setQ({ ...(coordina ? { ver } : {}), version: String(n) })} />
      ) : (
        <><Titulo>{t('fase.PROPUESTA')}</Titulo><p>{t('prop.preparandose')}</p>{p.misPreferencias && <p><Link to={`/procesos/${p.id}/preferencias`}>{t('pref.verMias')}</Link></p>}</>
      )}
    </div>
  );
};
export const PaginaPropuesta = () => <ConProceso>{(p) => <Vista p={p} />}</ConProceso>;
