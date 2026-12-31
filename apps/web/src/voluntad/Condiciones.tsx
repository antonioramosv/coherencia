import { type Condicion, type CrearCondicion, type DetalleProceso, euros, leerEuros, TIPOS_CONDICION, type TipoCondicion } from '@coherencia/comun';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { puedeAlegar } from '../alegaciones/comun.tsx';
import { consultas, useCambio } from '../api.ts';
import { AreaTexto, Boton, Campo, Cargando, Fallo, Opciones, Selector, Tarjeta, Titulo } from '../componentes.tsx';
import { editable } from '../patrimonio/Nuevo.tsx';
import { ConProceso } from '../paginas/proceso.tsx';
import { fecha, t } from '../textos/index.ts';
import { frase } from './frase.ts';

type P = { p: DetalleProceso };
const FUERA = 'fuera';
type SiNo = '' | 'si' | 'no';
const siNo = (b?: boolean | null): SiNo => (b == null ? '' : b ? 'si' : 'no');

const formDe = (p: DetalleProceso, c?: Condicion) => ({
  herenciaId: c?.herenciaId ?? (p.herencias.length === 1 ? p.herencias[0].id : ''),
  tipo: (c?.tipo ?? '') as TipoCondicion | '',
  bienes: c?.bienes.map((b) => b.id) ?? [],
  participanteId: c?.participanteId ?? '',
  aparte: siNo(c?.aparte), pagaCarga: c?.pagaCarga ?? false,
  importe: c?.importeCent ? euros(c.importeCent) : '', dispensa: siNo(c?.dispensa),
  donantes: (c ? (c.otroDonante ? 'dos' : 'uno') : '') as '' | 'uno' | 'dos', otro: c?.otroDonante ? (c.otroDonante.herenciaId ?? FUERA) : '',
  titular: c?.titular ?? '', clausula: c?.clausula ?? '',
});

const Formulario = ({ p, c, cerrar }: P & { c?: Condicion; cerrar: () => void }) => {
  const [f, setF] = useState(() => formDe(p, c));
  const [mal, setMal] = useState(false);
  const cambio = useCambio(p.id);
  const inv = useQuery(consultas.inventario(p.id)).data;
  const poner = (d: Partial<typeof f>) => { setF({ ...f, ...d }); cambio.reset(); };
  const h = p.herencias.find((x) => x.id === f.herenciaId);
  const bienes = inv?.bienes.filter((b) => b.categoria !== 'DINERO' && b.herencias.some((x) => x.herenciaId === f.herenciaId)) ?? [];
  const { tipo } = f;
  const unBien = tipo && tipo !== 'JUNTOS' && tipo !== 'DONACION';
  const personas = p.participantes.filter((x) => x.hereda || (x.id === f.participanteId));
  const aQuien = { BIEN_PARA: 'vol.para', BIEN_NO_PARA: 'vol.noPara', DONACION: 'vol.recibio' } as const;
  const enviar = () => {
    if (!tipo) return;
    const donacion = tipo === 'DONACION';
    const importeCent = donacion ? leerEuros(f.importe) : null;
    setMal(donacion && !importeCent);
    if (donacion && !importeCent) return;
    const aparte = tipo === 'BIEN_PARA' ? f.aparte === 'si' : null;
    const cuerpo: CrearCondicion = {
      herenciaId: f.herenciaId, tipo, bienes: donacion ? [] : f.bienes, participanteId: tipo in aQuien ? f.participanteId : null, aparte, pagaCarga: !!aparte && f.pagaCarga,
      importeCent, dispensa: donacion ? f.dispensa === 'si' : null, otroDonante: donacion && f.donantes === 'dos' ? { herenciaId: f.otro === FUERA ? null : f.otro } : null,
      titular: tipo === 'USUFRUCTO' ? f.titular : null, clausula: f.clausula,
    };
    cambio.mutate(c ? { metodo: 'PUT', ruta: `/condiciones/${c.id}`, cuerpo: { ...cuerpo, version: c.version } } : { metodo: 'POST', ruta: '/condiciones', cuerpo }, { onSuccess: cerrar });
  };
  return (
    <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
      {p.herencias.length > 1 && <Selector etiqueta={t('vol.herencia')} vacio={t('vol.elige')} valor={f.herenciaId} cambiar={(herenciaId) => poner({ herenciaId, bienes: [] })} opciones={p.herencias} />}
      <Selector etiqueta={t('vol.que')} vacio={t('vol.elige')} valor={tipo} cambiar={(x) => poner({ tipo: x as TipoCondicion, bienes: [] })} opciones={TIPOS_CONDICION.map((id) => ({ id, nombre: t(`vol.tipo.${id}`) }))} />
      {tipo && tipo !== 'DONACION' && h && inv && !bienes.length && <p className="font-semibold">{t('vol.sinBienes')}</p>}
      {unBien && <Selector etiqueta={t('vol.bien')} vacio={t('vol.elige')} valor={f.bienes[0] ?? ''} cambiar={(id) => poner({ bienes: id ? [id] : [] })} opciones={bienes} />}
      {tipo === 'JUNTOS' && (
        <fieldset>
          <legend className="font-semibold">{t('vol.bienes')}</legend>
          {bienes.map((b) => (
            <label key={b.id} className="flex min-h-12 cursor-pointer items-center gap-3">
              <input type="checkbox" className="size-5 shrink-0 accent-verde" checked={f.bienes.includes(b.id)} onChange={(e) => poner({ bienes: e.target.checked ? [...f.bienes, b.id] : f.bienes.filter((x) => x !== b.id) })} />
              {b.nombre}
            </label>
          ))}
        </fieldset>
      )}
      {(tipo === 'BIEN_PARA' || tipo === 'BIEN_NO_PARA' || tipo === 'DONACION') && <Selector etiqueta={t(aQuien[tipo])} valor={f.participanteId} cambiar={(participanteId) => poner({ participanteId })} opciones={personas} />}
      {tipo === 'BIEN_PARA' && (
        <Opciones titulo={t('vol.aparte')} nombre="aparte" valor={f.aparte} cambiar={(aparte) => poner({ aparte })} opciones={[
          { valor: 'si', texto: t('vol.aparteSi'), ayuda: t('vol.aparteSiAyuda') }, { valor: 'no', texto: t('vol.aparteNo'), ayuda: t('vol.aparteNoAyuda') },
        ]} />
      )}
      {tipo === 'BIEN_PARA' && f.aparte === 'si' && (
        <label className="flex min-h-12 cursor-pointer items-center gap-3">
          <input type="checkbox" className="size-5 shrink-0 accent-verde" checked={f.pagaCarga} onChange={(e) => poner({ pagaCarga: e.target.checked })} />
          <span>{t('vol.pagaCarga')}<span className="block text-base text-suave">{t('vol.pagaCargaAyuda')}</span></span>
        </label>
      )}
      {tipo === 'USUFRUCTO' && <Campo etiqueta={t('vol.titular')} ayuda={t('vol.titularAyuda')} required maxLength={120} autoComplete="off" value={f.titular} onChange={(e) => poner({ titular: e.target.value })} />}
      {tipo === 'DONACION' && (
        <>
          <Campo etiqueta={t('vol.importe')} ayuda={t('vol.importeAyuda')} required inputMode="decimal" maxLength={20} autoComplete="off" value={f.importe} onChange={(e) => poner({ importe: e.target.value })} error={mal ? t('bien.valorMal') : null} />
          {h && (
            <Opciones titulo={t('vol.donantes')} nombre="donantes" valor={f.donantes} cambiar={(donantes) => poner({ donantes })} opciones={[
              { valor: 'uno', texto: t('vol.donanteUno', { nombre: h.fallecidoNombre }) }, { valor: 'dos', texto: t('vol.donanteDos', { nombre: h.fallecidoNombre }), ayuda: t('vol.donanteDosAyuda') },
            ]} />
          )}
          {f.donantes === 'dos' && <Selector etiqueta={t('vol.otroDonante')} vacio={t('vol.elige')} valor={f.otro} cambiar={(otro) => poner({ otro })} opciones={[...p.herencias.filter((x) => x.id !== f.herenciaId), { id: FUERA, nombre: t('vol.otroFuera') }]} />}
          <Opciones titulo={t('vol.dispensa')} nombre="dispensa" valor={f.dispensa} cambiar={(dispensa) => poner({ dispensa })} opciones={[
            { valor: 'no', texto: t('vol.dispensaNo'), ayuda: t('vol.dispensaNoAyuda') }, { valor: 'si', texto: t('vol.dispensaSi'), ayuda: t('vol.dispensaSiAyuda') },
          ]} />
        </>
      )}
      {tipo && <AreaTexto etiqueta={t('vol.clausula')} ayuda={t('vol.clausulaAyuda')} required maxLength={1000} value={f.clausula} onChange={(e) => poner({ clausula: e.target.value })} />}
      <Fallo error={cambio.error} />
      <div className="flex flex-wrap gap-3">
        <Boton type="submit" disabled={cambio.isPending || !tipo || (tipo === 'JUNTOS' && f.bienes.length < 2)}>{t('app.guardar')}</Boton>
        <Boton estilo="discreto" onClick={cerrar}>{t('app.cancelar')}</Boton>
      </div>
    </form>
  );
};

/** Las condiciones de todas las herencias que puede ver quien mira. Solo las cambia quien coordina. */
export const Condiciones = ({ p }: P) => {
  const { data, error } = useQuery(consultas.voluntad(p.id));
  const [abierta, setAbierta] = useState<string | null>(null);
  const cambio = useCambio(p.id);
  const puede = editable(p);
  const cerrar = () => setAbierta(null);
  return (
    <div className="grid gap-6">
      <Titulo>{t('vol.titulo')}</Titulo>
      <p>{t(puede ? 'vol.intro' : 'vol.introVer')}</p>
      <p className="rounded-xl bg-verde-claro p-3">{t('vol.noInterpreta')}</p>
      {!data ? error ? <Fallo error={error} /> : <Cargando /> : (
        <>
          {data.contradicciones.length > 0 && (
            <div role="alert" className="rounded-xl border-2 border-error bg-papel p-3">
              <p className="font-semibold">{t('vol.contradicen')}</p>
              <ul className="mt-1 list-disc pl-6">{data.contradicciones.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
          )}
          {!data.condiciones.length && <p>{t(puede ? 'vol.vaciaCoordina' : 'vol.vacia')}</p>}
          <ul className="grid gap-4">
            {data.condiciones.map((c) => {
              const f = frase(p, c);
              const herencia = p.herencias.find((h) => h.id === c.herenciaId);
              return (
                <li key={c.id}>
                  <Tarjeta className="grid gap-3">
                    <h2 className="text-[1.2rem] wrap-anywhere">{f}</h2>
                    {p.herencias.length > 1 && <p className="text-suave">{herencia?.nombre}</p>}
                    {abierta === c.id ? <Formulario p={p} c={c} cerrar={cerrar} /> : (
                      <>
                        <p className="wrap-anywhere whitespace-pre-line"><strong>{t('vol.dondeDice')}:</strong> {c.clausula}</p>
                        <p className="text-base text-suave">{t('vol.introdujo', { nombre: c.introducidaPor, fecha: fecha(c.creadoEn) })}</p>
                        <div className="flex flex-wrap gap-x-5">
                          {puede && <Boton estilo="discreto" aria-label={t('vol.editar', { frase: f })} onClick={() => setAbierta(c.id)}>{t('vol.cambiar')}</Boton>}
                          {puede && <Boton estilo="discreto" aria-label={t('vol.quitar', { frase: f })} disabled={cambio.isPending} onClick={() => cambio.mutate({ metodo: 'DELETE', ruta: `/condiciones/${c.id}` })}>{t('vol.eliminar')}</Boton>}
                          {p.miRol !== 'COORDINADOR' && puedeAlegar(p) && <Link className="inline-flex min-h-12 items-center" aria-label={t('vol.cuestionar', { frase: f })} to={`/procesos/${p.id}/alegaciones/nueva?asunto=TESTAMENTO&herencia=${c.herenciaId}`}>{t('vol.cuestionarCorto')}</Link>}
                        </div>
                      </>
                    )}
                  </Tarjeta>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <Fallo error={cambio.error} />
      {puede && (abierta === 'nueva' ? <Tarjeta><Formulario p={p} cerrar={cerrar} /></Tarjeta> : <p><Boton estilo="secundario" onClick={() => setAbierta('nueva')}>{t('vol.anadir')}</Boton></p>)}
      <p className="text-base text-suave">{t('vol.testamento')} <Link to={`/procesos/${p.id}/patrimonio`}>{t('vol.irDocumentos')}</Link></p>
    </div>
  );
};

export const PaginaVoluntad = () => (
  <ConProceso>
    {(p) => (
      <div className="mx-auto grid max-w-2xl gap-5">
        <p><Link to={`/procesos/${p.id}`}>{p.nombre}</Link></p>
        <Condiciones p={p} />
      </div>
    )}
  </ConProceso>
);
