import { calcularReparto, type Entrada } from '@coherencia/motor';
import type { DatosAcuerdo, DatosSinAcuerdo } from '../src/tipos.ts';

/** Datos inventados. Los repartos son los casos A y C de la especificación y los calcula el motor. */
type Fotos = Record<string, Uint8Array>;
type Base = Omit<DatosSinAcuerdo, 'puntos'>;
const e = (n: number) => n * 100;

/** Se copian campo a campo: el documento no admite satisfacción, puntos ni explicaciones. */
export const repartir = async (entrada: Entrada): Promise<Pick<DatosAcuerdo, 'asignaciones' | 'saldos'>> => {
  const r = await calcularReparto(entrada);
  if (r.tipo !== 'reparto') throw new Error(r.tipo);
  return {
    asignaciones: r.asignaciones.map(({ bienId, personaId, parte, aparte }) => ({ bienId, personaId, parte, aparte })),
    saldos: r.saldos.map((s) => ({ personaId: s.personaId, porHerencia: s.porHerencia.map(({ herenciaId, parteCent, valorBienesCent, importeCent }) => ({ herenciaId, parteCent, valorBienesCent, importeCent })) })),
  };
};
const paraMotor = (b: Base, puntos: Record<string, Record<string, number>>, aporta: Record<string, number>): Entrada => ({
  herencias: b.herencias.map((h) => ({
    id: h.id, nombre: h.nombre, cuotas: h.cuotas, deudasCent: h.deudas.reduce((s, x) => s + x.importeCent, 0),
    dineroCent: b.bienes.filter((x) => x.categoria === 'DINERO' && x.herencias[0].herenciaId === h.id).reduce((s, x) => s + x.valorCent, 0),
  })),
  donaciones: b.herencias.flatMap((h) => (h.donaciones ?? []).map((x) => ({ personaId: x.personaId, valorHoyCent: x.importeCent, donantes: [h.id], dispensa: false }))),
  personas: b.personas.filter((p) => puntos[p.id]).map((p) => ({ id: p.id, nombre: p.nombre, puntos: puntos[p.id], aportacionMaxCent: e(aporta[p.id] ?? 0) })),
  bienes: b.bienes.filter((x) => x.categoria !== 'DINERO').map((x) => ({ id: x.id, nombre: x.nombre, valorCent: x.valorCent, cargaCent: x.cargaCent, herencias: x.herencias, destino: x.destino.toLowerCase() as 'repartir' })),
});

const carmen = (fotos: Fotos): Base => {
  const bien = (id: string, nombre: string, categoria: Base['bienes'][number]['categoria'], valor: number, resto: Partial<Base['bienes'][number]> = {}): Base['bienes'][number] => ({
    id, nombre, categoria, valorCent: e(valor), origenValor: 'ESTIMACION_ACORDADA', fechaValor: '2026-09-28', destino: 'REPARTIR', herencias: [{ herenciaId: 'h', num: 1, den: 1 }], ...(fotos[id] ? { foto: fotos[id] } : {}), ...resto,
  });
  return {
    proceso: 'Herencia de Carmen',
    generadoEl: '2026-12-18T17:30:00Z',
    coordina: { nombre: 'Marta Soto', hereda: false },
    herencias: [{ id: 'h', nombre: 'Herencia de Carmen', fallecido: 'Carmen Rey Lago', fechaFallecimiento: '2026-05-12', derecho: 'COMUN', hayTestamento: true, cuotas: ['ana', 'bruno', 'carla'].map((personaId) => ({ personaId, num: 1, den: 3 })), deudas: [], regla: { tipo: 'ACUERDO_DE_TODOS' } }],
    personas: [{ id: 'ana', nombre: 'Ana Soto Rey' }, { id: 'bruno', nombre: 'Bruno Soto Rey' }, { id: 'carla', nombre: 'Carla Soto Rey' }],
    inventario: { version: 2, fecha: '2026-10-09' },
    bienes: [
      bien('piso', 'Piso', 'INMUEBLE', 150_000, { origenValor: 'TASACION', fechaValor: '2026-09-15', descripcion: 'Tercero exterior con tres dormitorios y trastero.', direccion: 'Calle del Ejemplo, 8, 3.º B, León', refCatastral: '0000001AA0000A0003BB', catastro: { uso: 'Residencial', superficieM2: 96, anio: 1974, consultadoEn: '2026-09-20' } }),
      bien('finca', 'Finca', 'INMUEBLE', 60_000, { origenValor: 'VALOR_REFERENCIA', descripcion: 'Prado con entrada desde el camino.', direccion: 'Paraje de Ejemplo, polígono 0, León', refCatastral: '00000A00000000', catastro: { uso: 'Agrario', parcelaM2: 8200, consultadoEn: '2026-09-20' } }),
      bien('coche', 'Coche', 'VEHICULO', 12_000, { descripcion: 'Clásico de 1973, en uso.' }),
      bien('joyas', 'Joyas', 'JOYA', 9_000, { origenValor: 'TASACION', descripcion: 'Collar y pendientes, guardados juntos.' }),
      bien('piano', 'Piano', 'MUEBLE', 3_000, { descripcion: 'Piano vertical.' }),
      bien('reloj', 'Reloj', 'JOYA', 6_000, { descripcion: 'Reloj de bolsillo con su cadena.' }),
      bien('cuenta', 'Cuenta bancaria', 'DINERO', 90_000),
    ],
    fechas: [
      { hito: 'INVITACION', fecha: '2026-09-10' }, { hito: 'INVENTARIO_ABIERTO', fecha: '2026-09-25' }, { hito: 'INVENTARIO_CONFIRMADO', fecha: '2026-10-09' },
      { hito: 'PREFERENCIAS_CERRADAS', fecha: '2026-10-26' }, { hito: 'PROPUESTA_PUBLICADA', fecha: '2026-11-24' }, { hito: 'ALEGACIONES_RESPONDIDAS', fecha: '2026-12-04' }, { hito: 'CIERRE', fecha: '2026-12-18' },
    ],
  };
};

export const casoA = async (fotos: Fotos = {}): Promise<DatosAcuerdo> => {
  const base = carmen(fotos);
  return {
    ...base,
    ...(await repartir(paraMotor(base, {
      ana: { piso: 50, finca: 5, coche: 5, joyas: 25, piano: 10, reloj: 5 }, bruno: { piso: 20, finca: 50, coche: 10, joyas: 5, piano: 5, reloj: 10 }, carla: { piso: 10, finca: 15, coche: 30, joyas: 25, piano: 15, reloj: 5 },
    }, { ana: 40_000 }))),
    propuesta: { version: 2, ajustadaManualmente: false },
    respuestas: [{ personaId: 'ana', propuestaVersion: 2, decision: 'ACEPTA', fecha: '2026-12-12' }, { personaId: 'bruno', propuestaVersion: 2, decision: 'ACEPTA', fecha: '2026-12-10' }, { personaId: 'carla', propuestaVersion: 2, decision: 'ACEPTA', fecha: '2026-12-18' }],
  };
};

export const casoC = async (): Promise<DatosAcuerdo> => {
  const mitades = ['ana', 'bruno'].map((personaId) => ({ personaId, num: 1, den: 2 }));
  const herencia = (id: string, nombre: string, fallecido: string, fechaFallecimiento: string): Base['herencias'][number] => ({ id, nombre, fallecido, fechaFallecimiento, derecho: 'GALICIA', hayTestamento: false, cuotas: mitades, deudas: [], regla: { tipo: 'ACUERDO_DE_TODOS' } });
  const bien = (id: string, nombre: string, categoria: 'INMUEBLE' | 'DINERO', valor: number, herenciaId: string): Base['bienes'][number] => ({ id, nombre, categoria, valorCent: e(valor), origenValor: 'TASACION', fechaValor: '2026-10-01', destino: 'REPARTIR', herencias: [{ herenciaId, num: 1, den: 1 }] });
  const base: Base = {
    proceso: 'Herencias de Luis y Elena', generadoEl: '2026-12-18T17:30:00Z', coordina: { nombre: 'Ana Rey', hereda: true },
    herencias: [herencia('padre', 'Herencia del padre', 'Luis Rey', '2019-03-02'), herencia('madre', 'Herencia de la madre', 'Elena Lago', '2026-04-20')],
    personas: [{ id: 'ana', nombre: 'Ana Rey' }, { id: 'bruno', nombre: 'Bruno Rey' }],
    inventario: { version: 1, fecha: '2026-10-15' },
    bienes: [bien('piso', 'Piso', 'INMUEBLE', 200_000, 'padre'), bien('casa', 'Casa', 'INMUEBLE', 180_000, 'madre'), bien('cuenta', 'Cuenta bancaria', 'DINERO', 20_000, 'madre')],
    fechas: [{ hito: 'INVITACION', fecha: '2026-09-10' }, { hito: 'CIERRE', fecha: '2026-12-18' }],
  };
  return {
    ...base,
    ...(await repartir(paraMotor(base, { ana: { piso: 70, casa: 30 }, bruno: { piso: 40, casa: 60 } }, {}))),
    propuesta: { version: 1, ajustadaManualmente: false },
    respuestas: ['ana', 'bruno'].map((personaId) => ({ personaId, propuestaVersion: 1, decision: 'ACEPTA', fecha: '2026-12-12' })),
  };
};

export const sinAcuerdo = (fotos: Fotos = {}): DatosSinAcuerdo => {
  const si = (...ids: string[]) => ids.map((personaId, i) => ({ personaId, fecha: `2026-12-1${i}` }));
  const todos = si('ana', 'bruno', 'carla');
  return {
    ...carmen(fotos),
    puntos: [
      { tipo: 'INVENTARIO', conformes: todos },
      { tipo: 'VALOR', bienId: 'piso', conformes: todos },
      { tipo: 'DESTINO', bienId: 'coche', para: [{ personaId: 'carla' }], conformes: todos },
      { tipo: 'DESTINO', bienId: 'reloj', para: [{ personaId: 'bruno' }], conformes: todos },
      { tipo: 'VALOR', bienId: 'finca', conformes: si('ana', 'carla') },
      { tipo: 'DESTINO', bienId: 'piso', conformes: [] },
      { tipo: 'DESTINO', bienId: 'joyas', para: [{ personaId: 'carla' }], conformes: si('bruno', 'carla') },
      { tipo: 'COMPENSACIONES', conformes: si('bruno') },
    ],
  };
};
