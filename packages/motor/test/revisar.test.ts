import { expect, it } from 'vitest';
import { calcularPartes, repartibles, revisarCondiciones, type Entrada } from '../src/index.js';
import { casoA } from './datos.js';

const prohibir = (bienId: string, ...personas: string[]): Entrada['exclusiones'] => personas.map((personaId) => ({ bienId, personaId, motivo: 'Lo dice el testamento' }));

it('avisa si las prohibiciones no dejan a nadie, aunque falten valores y cuotas', () => {
  const e = casoA();
  const sinDatos: Entrada = { ...e, bienes: e.bienes.map((b) => ({ ...b, valorCent: 0 })), exclusiones: prohibir('piano', 'ana', 'bruno', 'carla') };
  expect(revisarCondiciones(sinDatos).map((c) => [c.tipo, 'bienesIds' in c && c.bienesIds])).toEqual([['condiciones_contradictorias', ['piano']]]);
  expect(revisarCondiciones({ ...e, exclusiones: prohibir('piano', 'ana', 'bruno') })).toEqual([]);
});

it('no depende de las preferencias', () => {
  const e = casoA();
  const nadieLoQuiere = { ...e, personas: e.personas.map((p) => ({ ...p, puntos: { ...p.puntos, piano: 0 }, noQuiere: ['piano'] })) };
  expect(revisarCondiciones(nadieLoQuiere)).toEqual([]);
  expect(calcularPartes(nadieLoQuiere)).toEqual(calcularPartes(e));
});

it('distingue quién podría recibir un bien de si alguien lo quiere', () => {
  const e = casoA();
  const r = repartibles({ ...e, exclusiones: prohibir('piano', 'carla'), personas: e.personas.map((p) => (p.id === 'carla' ? p : { ...p, puntos: { ...p.puntos, piano: 0 }, noQuiere: ['piano'] })) });
  expect(r.find((x) => x.bienesIds.includes('piano'))).toMatchObject({ candidatos: ['ana', 'bruno'], sinDestino: true, asignado: false });
  expect(r.filter((x) => x.sinDestino)).toHaveLength(1);
});
