import { CATEGORIAS, type CrearBien, leerEuros } from '@coherencia/comun';
import type { Clave } from '../textos/index.ts';
import { hoy } from './formulario.ts';

const sinTildes = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();

/** Filas de un CSV con comas o puntos y comas, y comillas dobles. */
export const leerCsv = (texto: string): string[][] => {
  const t = texto.replace(/^\uFEFF/, '');
  const primera = t.split(/\r?\n/, 1)[0];
  const sep = primera.split(';').length >= primera.split(',').length ? ';' : ',';
  const filas: string[][] = [[]];
  let campo = '';
  let comillas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (comillas) {
      if (c !== '"') campo += c;
      else if (t[i + 1] === '"') campo += t[i++];
      else comillas = false;
    } else if (c === '"' && !campo) comillas = true;
    else if (c === sep || c === '\n') {
      filas.at(-1)!.push(campo.trim());
      campo = '';
      if (c === '\n') filas.push([]);
    } else if (c !== '\r') campo += c;
  }
  filas.at(-1)!.push(campo.trim());
  return filas.filter((f) => f.some(Boolean));
};

const SINONIMOS: Record<string, CrearBien['categoria']> = { casa: 'INMUEBLE', piso: 'INMUEBLE', finca: 'INMUEBLE', coche: 'VEHICULO', cuenta: 'DINERO', fondo: 'INVERSION', acciones: 'INVERSION' };
const categoria = (s: string): CrearBien['categoria'] | null => {
  const c = sinTildes(s);
  if (!c) return 'OTRO';
  return SINONIMOS[c] ?? CATEGORIAS.find((x) => [x.toLowerCase(), `${x.toLowerCase()}s`, `${x.toLowerCase()}es`].includes(c)) ?? null;
};
const leerFecha = (s: string): string | null => {
  const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
  const iso = m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : s;
  const d = new Date(`${iso}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(iso) && iso <= hoy() ? iso : null;
};

export interface Importacion {
  bienes: CrearBien[];
  errores: { fila: number; motivo: Clave }[];
  /** El archivo entero no sirve. */
  fallo?: Clave;
}
export const interpretar = (texto: string, herenciaId: string): Importacion => {
  const [cabecera = [], ...filas] = leerCsv(texto);
  const columna = Object.fromEntries(cabecera.map((c, i) => [sinTildes(c), i]));
  if (columna.nombre === undefined) return { bienes: [], errores: [], fallo: 'imp.sinColumna' };
  if (filas.length > 300) return { bienes: [], errores: [], fallo: 'imp.muchas' };
  const r: Importacion = { bienes: [], errores: [] };
  filas.forEach((f, n) => {
    const de = (c: string) => f[columna[c]] ?? '';
    const falla = (motivo: Clave) => void r.errores.push({ fila: n + 2, motivo });
    const [cat, valor, fecha] = [categoria(de('categoria')), de('valor') ? leerEuros(de('valor')) : undefined, de('fecha') ? leerFecha(de('fecha')) : hoy()];
    if (!de('nombre')) return falla('imp.sinNombre');
    if (!cat) return falla('imp.categoriaMal');
    if (valor === null) return falla('imp.valorMal');
    if (!fecha) return falla('imp.fechaMal');
    r.bienes.push({
      categoria: cat, nombre: de('nombre').slice(0, 120), descripcion: de('descripcion').slice(0, 2000) || null, valorCent: valor ?? null, cargaCent: 0, gravamenCent: 0, destino: 'REPARTIR',
      origenValor: valor === undefined ? null : 'ESTIMACION_COORDINADOR', fechaValor: valor === undefined ? null : fecha, herencias: [{ herenciaId, num: 1, den: 1 }],
    });
  });
  return r;
};
