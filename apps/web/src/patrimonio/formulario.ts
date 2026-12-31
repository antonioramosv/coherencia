import { type Bien, type CrearBien, escribirFraccion, leerEuros, leerFraccion, sumanUno } from '@coherencia/comun';

export type FormBien = Record<'categoria' | 'nombre' | 'descripcion' | 'valor' | 'carga' | 'gravamen' | 'origenValor' | 'fechaValor' | 'destino' | 'direccion' | 'refCatastral', string> & {
  partes: Record<string, string>;
  lat: number | null;
  lon: number | null;
};
export type ErroresBien = Partial<Record<'valor' | 'carga' | 'gravamen' | 'refCatastral' | 'partes', true>>;

export const hoy = () => new Date().toLocaleDateString('sv-SE');
const deCent = (c: number | null) => (c ? `${Math.floor(c / 100)}${c % 100 ? `,${String(c % 100).padStart(2, '0')}` : ''}` : c === 0 ? '0' : '');

export const formVacio = (categoria: string, herencias: { id: string }[]): FormBien => ({
  categoria, nombre: '', descripcion: '', valor: '', carga: '', gravamen: '', origenValor: 'ESTIMACION_COORDINADOR', fechaValor: hoy(), destino: 'REPARTIR', direccion: '', refCatastral: '',
  partes: herencias.length === 1 ? { [herencias[0].id]: '1' } : {}, lat: null, lon: null,
});
export const formDe = (b: Bien): FormBien => ({
  categoria: b.categoria, nombre: b.nombre, descripcion: b.descripcion ?? '', valor: deCent(b.valorCent), carga: b.cargaCent ? deCent(b.cargaCent) : '', gravamen: b.gravamenCent ? deCent(b.gravamenCent) : '',
  origenValor: b.origenValor ?? 'ESTIMACION_COORDINADOR', fechaValor: b.fechaValor ?? hoy(), destino: b.destino, direccion: b.direccion ?? '', refCatastral: b.refCatastral ?? '',
  partes: Object.fromEntries(b.herencias.map((h) => [h.herenciaId, escribirFraccion(h)])), lat: b.lat, lon: b.lon,
});

/** Lo que se envía, o qué campos hay que corregir. */
export const leerForm = (f: FormBien): { bien: CrearBien } | { errores: ErroresBien } => {
  const inmueble = f.categoria === 'INMUEBLE';
  const dinero = f.categoria === 'DINERO';
  const valor = f.valor.trim() ? leerEuros(f.valor) : undefined;
  const carga = !dinero && f.carga.trim() ? leerEuros(f.carga) : 0;
  const gravamen = !dinero && f.gravamen.trim() ? leerEuros(f.gravamen) : 0;
  const ref = inmueble ? f.refCatastral.replace(/\s/g, '').toUpperCase() : '';
  const partes = Object.entries(f.partes).filter(([, v]) => v.trim()).map(([herenciaId, v]) => ({ herenciaId, fraccion: leerFraccion(v) }));
  const herencias = partes.flatMap((p) => (p.fraccion ? [{ herenciaId: p.herenciaId, ...p.fraccion }] : []));
  const errores: ErroresBien = {
    ...(valor === null ? { valor: true } : {}),
    ...(carga === null || (valor != null && carga > valor) ? { carga: true } : {}),
    ...(gravamen === null || (gravamen && valor != null && (carga ?? 0) + gravamen > valor) ? { gravamen: true } : {}),
    ...(ref && !/^[0-9A-ZÑ]{14}([0-9A-ZÑ]{6})?$/.test(ref) ? { refCatastral: true } : {}),
    ...(herencias.length !== partes.length || !sumanUno(herencias) || (dinero && herencias.length !== 1) ? { partes: true } : {}),
  };
  if (Object.keys(errores).length) return { errores };
  return {
    bien: {
      categoria: f.categoria as CrearBien['categoria'], nombre: f.nombre, descripcion: f.descripcion.trim() || null, valorCent: valor ?? null, cargaCent: carga ?? 0, gravamenCent: gravamen ?? 0,
      origenValor: valor == null ? null : (f.origenValor as CrearBien['origenValor']), fechaValor: valor == null ? null : f.fechaValor,
      destino: dinero ? 'REPARTIR' : (f.destino as CrearBien['destino']), direccion: (inmueble && f.direccion.trim()) || null, refCatastral: ref || null,
      lat: dinero ? null : f.lat, lon: dinero ? null : f.lon, herencias,
    },
  };
};
