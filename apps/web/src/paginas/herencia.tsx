import type { CrearHerencia, Herencia } from '@coherencia/comun';
import { Campo, Opciones } from '../componentes.tsx';
import { t } from '../textos/index.ts';

export interface FormHerencia {
  nombre: string;
  fallecidoNombre: string;
  fechaFallecimiento: string;
  territorio: string;
  hayTestamento: 'si' | 'no' | 'nose';
}
export const herenciaVacia: FormHerencia = { nombre: '', fallecidoNombre: '', fechaFallecimiento: '', territorio: '', hayTestamento: 'nose' };
export const deHerencia = (h: Herencia): FormHerencia => ({
  nombre: h.nombre,
  fallecidoNombre: h.fallecidoNombre,
  fechaFallecimiento: h.fechaFallecimiento ?? '',
  territorio: h.territorio ?? '',
  hayTestamento: h.hayTestamento === null ? 'nose' : h.hayTestamento ? 'si' : 'no',
});
export const paraEnviar = (f: FormHerencia): CrearHerencia => ({
  nombre: f.nombre.trim() || t('herencia.de', { nombre: f.fallecidoNombre.trim() }).slice(0, 120),
  fallecidoNombre: f.fallecidoNombre,
  fechaFallecimiento: f.fechaFallecimiento || null,
  territorio: f.territorio.trim() || null,
  hayTestamento: f.hayTestamento === 'nose' ? null : f.hayTestamento === 'si',
});

export const CamposHerencia = ({ valor, cambiar }: { valor: FormHerencia; cambiar: (f: FormHerencia) => void }) => {
  const poner = (k: keyof FormHerencia) => (e: { target: { value: string } }) => cambiar({ ...valor, [k]: e.target.value });
  return (
    <>
      <Campo etiqueta={t('herencia.persona')} required maxLength={110} autoComplete="off" value={valor.fallecidoNombre} onChange={poner('fallecidoNombre')} />
      <Campo etiqueta={t('herencia.fecha')} opcional type="date" max={new Date().toLocaleDateString('sv-SE')} value={valor.fechaFallecimiento} onChange={poner('fechaFallecimiento')} />
      <Campo etiqueta={t('herencia.territorio')} opcional ayuda={t('herencia.territorioAyuda')} maxLength={80} value={valor.territorio} onChange={poner('territorio')} />
      <Opciones
        titulo={t('herencia.testamento')} nombre="testamento" valor={valor.hayTestamento} cambiar={(hayTestamento) => cambiar({ ...valor, hayTestamento })}
        opciones={[{ valor: 'si', texto: t('herencia.si') }, { valor: 'no', texto: t('herencia.no') }, { valor: 'nose', texto: t('herencia.nose') }]}
      />
    </>
  );
};
