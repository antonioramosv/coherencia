import { ErrorCatastro } from './errores.js';
import type { Via } from './tipos.js';

/** Mayúsculas y sin tildes, pero con Ñ, como en el callejero del Catastro. */
export function normalizarTexto(texto: string): string {
  return texto
    .normalize('NFC')
    .toUpperCase()
    .replace(/[^Ñ]/g, (c) => c.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))
    .replace(/\s+/g, ' ')
    .trim();
}

/** Nombre que espera el Catastro, seguido de otros nombres habituales. */
const PROVINCIAS: string[][] = [
  ['A CORUÑA', 'LA CORUÑA', 'CORUÑA'],
  ['ALACANT', 'ALICANTE'],
  ['ALBACETE'],
  ['ALMERIA'],
  ['ASTURIAS', 'OVIEDO'],
  ['AVILA'],
  ['BADAJOZ'],
  ['BARCELONA'],
  ['BURGOS'],
  ['CACERES'],
  ['CADIZ'],
  ['CANTABRIA', 'SANTANDER'],
  ['CASTELLO', 'CASTELLON', 'CASTELLON DE LA PLANA'],
  ['CEUTA'],
  ['CIUDAD REAL'],
  ['CORDOBA'],
  ['CUENCA'],
  ['GIRONA', 'GERONA'],
  ['GRANADA'],
  ['GUADALAJARA'],
  ['HUELVA'],
  ['HUESCA'],
  ['ILLES BALEARS', 'ISLAS BALEARES', 'BALEARES', 'BALEARS'],
  ['JAEN'],
  ['LA RIOJA', 'RIOJA', 'LOGROÑO'],
  ['LAS PALMAS', 'LAS PALMAS DE GRAN CANARIA'],
  ['LEON'],
  ['LLEIDA', 'LERIDA'],
  ['LUGO'],
  ['MADRID'],
  ['MALAGA'],
  ['MELILLA'],
  ['MURCIA'],
  ['OURENSE', 'ORENSE'],
  ['PALENCIA'],
  ['PONTEVEDRA'],
  ['S.C. TENERIFE', 'SANTA CRUZ DE TENERIFE', 'TENERIFE'],
  ['SALAMANCA'],
  ['SEGOVIA'],
  ['SEVILLA'],
  ['SORIA'],
  ['TARRAGONA'],
  ['TERUEL'],
  ['TOLEDO'],
  ['VALENCIA'],
  ['VALLADOLID'],
  ['ZAMORA'],
  ['ZARAGOZA'],
];

const FORALES = new Set([
  'ALAVA', 'ARABA', 'ARABA/ALAVA', 'VITORIA',
  'BIZKAIA', 'VIZCAYA', 'BILBAO',
  'GIPUZKOA', 'GUIPUZCOA', 'SAN SEBASTIAN',
  'NAVARRA', 'NAFARROA', 'PAMPLONA',
  'PAIS VASCO', 'EUSKADI',
]);

export function resolverProvincia(texto: string): string {
  const nombre = normalizarTexto(texto);
  if (FORALES.has(nombre)) {
    throw new ErrorCatastro(
      'fuera_de_cobertura',
      'El País Vasco y Navarra tienen su propio catastro. Este inmueble hay que añadirlo a mano.',
    );
  }
  const provincia = PROVINCIAS.find((p) => p.includes(nombre));
  if (!provincia) throw new ErrorCatastro('direccion_incompleta', 'No reconocemos esa provincia. Revisa cómo está escrita.');
  return provincia[0]!;
}

/** Sin sigla, el tipo no se usa para elegir la vía. */
const TIPOS_VIA: [RegExp, string | null][] = [
  [/^((CALLE|CL)\s+|C\/\s*|C\.\s*)/, 'CL'],
  [/^(AVENIDA|AVINGUDA|AVDA\.?|AV\.?)\s+/, 'AV'],
  [/^(PLAZA|PRAZA|PLACA|PZA\.?|PZ\.?|PL\.)\s+/, 'PZ'],
  [/^(PASEO|PASSEIG|PS\.?|Pº)\s+/, 'PS'],
  [/^(CARRETERA|CTRA\.?|CR)\s+/, 'CR'],
  [/^(CAMINO|CM)\s+/, 'CM'],
  [/^(TRAVESIA|TR)\s+/, 'TR'],
  [/^(RONDA|RD)\s+/, 'RD'],
  [/^RUA\s+/, 'RU'],
  [/^CARRER\s+/, null],
];

/** Separa el tipo de vía y quita el artículo: "Avenida de América" pasa a AV y AMERICA. */
export function interpretarVia(texto: string): { tipo: string | null; nombre: string } {
  let nombre = normalizarTexto(texto);
  let tipo: string | null = null;
  for (const [patron, sigla] of TIPOS_VIA) {
    const resto = nombre.replace(patron, '');
    if (resto !== nombre && resto !== '') {
      nombre = resto;
      tipo = sigla;
      break;
    }
  }
  return { tipo, nombre: quitarArticulo(nombre) };
}

const quitarArticulo = (nombre: string): string => nombre.replace(/^(DE LAS|DE LOS|DE LA|DEL|DE|DOS|DAS|DO|DA)\s+/, '');

/** Solo se elige sola si hay una única coincidencia exacta. */
export function viaExacta(vias: Via[], buscada: { tipo: string | null; nombre: string }): Via | null {
  const exactas = vias.filter(
    (v) => quitarArticulo(normalizarTexto(v.nombre)) === buscada.nombre && (buscada.tipo === null || v.tipo === buscada.tipo),
  );
  return exactas.length === 1 ? exactas[0]! : null;
}

/** "02", "2" y "2º" son la misma planta. Un detalle vacío no filtra. */
export function mismoDetalle(pedido: string | undefined, real: string | null): boolean {
  const limpio = (t: string) => normalizarTexto(t).replace(/[ºª°.\s]/g, '').replace(/^0+(?=.)/, '');
  return !pedido?.trim() || (real !== null && limpio(pedido) === limpio(real));
}
