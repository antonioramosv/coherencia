import type { Novedad } from '@coherencia/comun';
import { expect, it } from 'vitest';
import { deNovedad, dePendiente } from '../src/campana/destinos.ts';

const proceso = { id: 'p', nombre: 'Familia' };
const n = (d: Partial<Novedad>) => deNovedad({ id: '1', proceso, creadoEn: '', nueva: true, actor: null, accion: null, sobre: null, bienId: null, alegacion: null, paso: null, resultado: null, ...d });

it('cada aviso lleva a su asunto', () => {
  const alegacion = { id: 'a', asunto: 'VALOR' as const, sobre: 'Piso' };
  expect(dePendiente({ tipo: 'RESPONDER', proceso, alegacion, plazo: null })).toBe('/procesos/p/alegaciones/a');
  expect(dePendiente({ tipo: 'CONFIRMAR_INVENTARIO', proceso, alegacion: null, plazo: null })).toBe('/procesos/p/patrimonio');
  expect(dePendiente({ tipo: 'COORDINACION_OFRECIDA', proceso, alegacion: null, plazo: null })).toBe('/cuenta');
  expect(dePendiente({ tipo: 'RESPONDER_COMPARTIR', proceso, alegacion: null, plazo: null })).toBe('/procesos/p/propuesta');
  expect(n({ accion: 'PROPUESTA_PUBLICADA' })).toBe('/procesos/p/propuesta');
  expect(n({ alegacion })).toBe('/procesos/p/alegaciones/a');
  expect(n({ accion: 'VALOR_CAMBIADO', bienId: 'b' })).toBe('/procesos/p/bienes/b');
  expect(n({ accion: 'BIEN_ELIMINADO' })).toBe('/procesos/p/patrimonio');
  expect(n({ accion: 'PREFERENCIAS_ENVIADAS' })).toBe('/procesos/p/preferencias/seguimiento');
  expect(n({ accion: 'INVITACION_ACEPTADA' })).toBe('/procesos/p/actividad');
});
