import { CATEGORIAS, DESTINOS, type Herencia, ORIGENES_VALOR } from '@coherencia/comun';
import { AreaTexto, Campo, Opciones, Selector } from '../componentes.tsx';
import { t } from '../textos/index.ts';
import { Ubicacion } from './Ubicacion.tsx';
import { type ErroresBien, type FormBien, hoy } from './formulario.ts';

export const SelectorHerencia = ({ herencias, valor, cambiar }: { herencias: Herencia[]; valor: string; cambiar: (id: string) => void }) =>
  herencias.length > 1 ? <Opciones titulo={t('deudas.herencia')} nombre="herencia" valor={valor} cambiar={cambiar} opciones={herencias.map((h) => ({ valor: h.id, texto: h.nombre }))} /> : null;

export const CamposBien = ({ procesoId, bienId, f, cambiar, errores, herencias, categoriaFija }: {
  procesoId: string; bienId?: string;
  f: FormBien; cambiar: (f: FormBien) => void; errores: ErroresBien; herencias: Herencia[]; categoriaFija?: boolean;
}) => {
  const poner = (k: keyof FormBien) => (e: { target: { value: string } }) => cambiar({ ...f, [k]: e.target.value });
  const inmueble = f.categoria === 'INMUEBLE';
  const dinero = f.categoria === 'DINERO';
  return (
    <>
      {!categoriaFija && <Selector etiqueta={t('bien.categoria')} vacio={t('bien.categoria')} valor={f.categoria} cambiar={(categoria) => cambiar({ ...f, categoria })} opciones={CATEGORIAS.map((id) => ({ id, nombre: t(`cat.${id}`) }))} />}
      <Campo etiqueta={t('bien.nombre')} ayuda={t('bien.nombreAyuda')} required maxLength={120} autoComplete="off" value={f.nombre} onChange={poner('nombre')} />
      <Campo etiqueta={t('bien.valor')} opcional ayuda={t('bien.valorAyuda')} inputMode="decimal" autoComplete="off" maxLength={20} value={f.valor} onChange={poner('valor')} error={errores.valor ? t('bien.valorMal') : null} />
      {f.valor.trim() && (
        <>
          <Selector etiqueta={t('bien.origen')} vacio={t('bien.origen')} valor={f.origenValor} cambiar={(origenValor) => cambiar({ ...f, origenValor })} opciones={ORIGENES_VALOR.filter((o) => inmueble || o !== 'VALOR_REFERENCIA').map((id) => ({ id, nombre: t(`origen.${id}`) }))} />
          <Campo etiqueta={t('bien.fecha')} type="date" required max={hoy()} value={f.fechaValor} onChange={poner('fechaValor')} />
          {!dinero && <Campo etiqueta={t('bien.carga')} opcional ayuda={t('bien.cargaAyuda')} inputMode="decimal" autoComplete="off" maxLength={20} value={f.carga} onChange={poner('carga')} error={errores.carga ? t('bien.cargaMal') : null} />}
          {!dinero && <Campo etiqueta={t('bien.gravamen')} opcional ayuda={t('bien.gravamenAyuda')} inputMode="decimal" autoComplete="off" maxLength={20} value={f.gravamen} onChange={poner('gravamen')} error={errores.gravamen ? t('bien.gravamenMal') : null} />}
        </>
      )}
      {inmueble && (
        <>
          <Campo etiqueta={t('bien.direccion')} opcional maxLength={250} autoComplete="off" value={f.direccion} onChange={poner('direccion')} />
          <Campo etiqueta={t('bien.referencia')} opcional ayuda={t('bien.referenciaAyuda')} maxLength={30} autoComplete="off" autoCapitalize="characters" value={f.refCatastral} onChange={poner('refCatastral')} error={errores.refCatastral ? t('bien.referenciaMal') : null} />
          <details>
            <summary className="flex min-h-12 cursor-pointer items-center text-verde underline underline-offset-4">{t('bien.valorReferencia')}</summary>
            <p>{t('bien.valorReferenciaTexto')} <a href="https://www.sedecatastro.gob.es/" target="_blank" rel="noreferrer">{t('bien.sede')}</a></p>
          </details>
        </>
      )}
      {!dinero && f.categoria && <Ubicacion procesoId={procesoId} bienId={bienId} f={f} cambiar={cambiar} />}
      <AreaTexto etiqueta={t('bien.descripcion')} opcional maxLength={2000} value={f.descripcion} onChange={poner('descripcion')} />
      {!dinero && <Opciones titulo={t('bien.destino')} nombre="destino" valor={f.destino} cambiar={(destino) => cambiar({ ...f, destino })} opciones={DESTINOS.map((d) => ({ valor: d as string, texto: t(`destino.${d}`), ayuda: d === 'DONAR' ? t('destino.DONARAyuda') : undefined }))} />}
      {herencias.length > 1 && (
        <fieldset className="grid gap-3">
          <legend className="font-semibold">{t('bien.herencia')}</legend>
          <p className="text-base text-suave">{t('bien.herenciaAyuda')}</p>
          {herencias.map((h) => (
            <Campo key={h.id} etiqueta={t('bien.parte', { nombre: h.nombre })} maxLength={9} autoComplete="off" value={f.partes[h.id] ?? ''} onChange={(e) => cambiar({ ...f, partes: { ...f.partes, [h.id]: e.target.value } })} />
          ))}
          {errores.partes && <p className="font-semibold text-error">{t('bien.herenciaMal')}</p>}
        </fieldset>
      )}
    </>
  );
};
