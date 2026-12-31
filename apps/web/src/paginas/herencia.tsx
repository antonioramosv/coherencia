import { type CrearHerencia, type Herencia, pideQuienDecide, type ReglaCierre, reglasPosibles, TERRITORIOS, type Territorio } from '@coherencia/comun';
import { Campo, Nota, Opciones, Selector } from '../componentes.tsx';
import { t } from '../textos/index.ts';

export interface FormHerencia {
  nombre: string;
  fallecidoNombre: string;
  fechaFallecimiento: string;
  territorio: Territorio | '';
  hayTestamento: 'si' | 'no' | 'nose';
  regla: ReglaCierre;
  reglaDecide: string;
}
export const herenciaVacia: FormHerencia = { nombre: '', fallecidoNombre: '', fechaFallecimiento: '', territorio: '', hayTestamento: 'nose', regla: 'ACUERDO_DE_TODOS', reglaDecide: '' };
export const deHerencia = (h: Herencia): FormHerencia => ({
  nombre: h.nombre,
  fallecidoNombre: h.fallecidoNombre,
  fechaFallecimiento: h.fechaFallecimiento ?? '',
  territorio: h.territorio,
  hayTestamento: h.hayTestamento === null ? 'nose' : h.hayTestamento ? 'si' : 'no',
  regla: h.regla,
  reglaDecide: h.reglaDecide ?? '',
});
export const paraEnviar = (f: FormHerencia): CrearHerencia => ({
  nombre: f.nombre.trim() || t('herencia.de', { nombre: f.fallecidoNombre.trim() }).slice(0, 120),
  fallecidoNombre: f.fallecidoNombre,
  fechaFallecimiento: f.fechaFallecimiento || null,
  territorio: f.territorio as Territorio,
  hayTestamento: f.hayTestamento === 'nose' ? null : f.hayTestamento === 'si',
  regla: f.regla,
  reglaDecide: pideQuienDecide(f.regla) ? f.reglaDecide : null,
});

const reglas = (f: FormHerencia) => reglasPosibles({ territorio: f.territorio, hayTestamento: f.hayTestamento === 'si' });

export const CamposHerencia = ({ valor, cambiar }: { valor: FormHerencia; cambiar: (f: FormHerencia) => void }) => {
  const poner = (k: keyof FormHerencia) => (e: { target: { value: string } }) => cambiar({ ...valor, [k]: e.target.value });
  // Si deja de haber testamento o cambia el territorio, puede que la regla ya no valga
  const con = (d: Partial<FormHerencia>) => {
    const f = { ...valor, ...d };
    return cambiar({ ...f, regla: reglas(f).includes(f.regla) ? f.regla : 'ACUERDO_DE_TODOS' });
  };
  return (
    <>
      <Campo etiqueta={t('herencia.persona')} required maxLength={110} autoComplete="off" value={valor.fallecidoNombre} onChange={poner('fallecidoNombre')} />
      <Campo etiqueta={t('herencia.fecha')} opcional type="date" max={new Date().toLocaleDateString('sv-SE')} value={valor.fechaFallecimiento} onChange={poner('fechaFallecimiento')} />
      <Selector etiqueta={t('herencia.territorio')} valor={valor.territorio} vacio={t('herencia.territorioElegir')} cambiar={(territorio) => con({ territorio: territorio as Territorio })} opciones={TERRITORIOS.map((id) => ({ id, nombre: t(`territorio.${id}`) }))} />
      {valor.territorio && valor.territorio !== 'COMUN' && <Nota>{t(`territorioAviso.${valor.territorio}`)}</Nota>}
      <Opciones
        titulo={t('herencia.testamento')} nombre="testamento" valor={valor.hayTestamento} cambiar={(hayTestamento) => con({ hayTestamento })}
        opciones={[{ valor: 'si', texto: t('herencia.si') }, { valor: 'no', texto: t('herencia.no') }, { valor: 'nose', texto: t('herencia.nose') }]}
      />
      <div className="grid gap-2">
        <Selector etiqueta={t('regla.titulo')} vacio={null} valor={valor.regla} cambiar={(regla) => cambiar({ ...valor, regla: regla as ReglaCierre })} opciones={reglas(valor).map((id) => ({ id, nombre: t(`regla.${id}`) }))} />
        <p className="text-base text-suave">{t(`reglaAyuda.${valor.regla}`)}</p>
      </div>
      {pideQuienDecide(valor.regla) && <Campo etiqueta={t('regla.quien')} required maxLength={120} autoComplete="off" value={valor.reglaDecide} onChange={poner('reglaDecide')} />}
    </>
  );
};
