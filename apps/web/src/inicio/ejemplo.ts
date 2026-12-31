import type { BaseSimulacion, Destinos } from '@coherencia/motor/simular';
import type { Clave } from '../textos/index.ts';
import coche from './fotos/coche.webp';
import finca from './fotos/finca.webp';
import joyas from './fotos/joyas.webp';
import piano from './fotos/piano.webp';
import piso from './fotos/piso.webp';
import reloj from './fotos/reloj.webp';

/** Caso A de la especificación (4.7), el mismo que el README y los datos de demostración. */
export const PERSONAS = ['Ana', 'Bruno', 'Carla'];
export const BIENES = [
  { id: 'Piso', cent: 150_000_00, foto: piso },
  { id: 'Finca', cent: 60_000_00, foto: finca },
  { id: 'Coche', cent: 12_000_00, foto: coche },
  { id: 'Joyas', cent: 9_000_00, foto: joyas },
  { id: 'Piano', cent: 3_000_00, foto: piano },
  { id: 'Reloj', cent: 6_000_00, foto: reloj },
];
export const DINERO = 90_000_00;
export const TOTAL = 330_000_00;
export const BASE: BaseSimulacion = {
  personas: PERSONAS.map((id) => ({ id, parteCent: [TOTAL / 3] })),
  dineroCent: [DINERO],
  bloques: [[0]],
  clases: [[0, 1, 2]],
  unidades: BIENES.map((b) => ({ id: b.id, bienesIds: [b.id], valorCent: [b.cent], candidatos: PERSONAS, asignada: false, noVender: false })),
};
export const PROPUESTA: Destinos = { Piso: 'Ana', Finca: 'Bruno', Reloj: 'Bruno', Coche: 'Carla', Joyas: 'Carla', Piano: 'Carla' };
export const ACORDADO: Destinos = { ...PROPUESTA, Piano: 'Bruno', Reloj: 'Carla' };
/** Lo que elige Ana. */
export const ELIGE: Record<string, Clave> = { Piso: 'inicio.mucho', Joyas: 'inicio.gustaria' };
export const APORTA_ANA = 40_000_00;
