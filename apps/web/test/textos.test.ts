import { expect, it } from 'vitest';
import es from '../src/textos/es.json';
import { t } from '../src/textos/index.ts';

it('sustituye los valores', () => expect(t('herencia.de', { nombre: 'Rosa' })).toBe('Herencia de Rosa'));
it('respeta el vocabulario de la especificación', () => {
  // «quien coordina» puede ser albacea, pero nunca se le llama contador-partidor
  expect(Object.values(es).join(' ')).not.toMatch(/causante|masa hereditaria|adjudicaci|tu lote|debes|te deben/i);
  // Solo para nombrar una regla de cierre, nunca a quien coordina
  expect(Object.entries(es).filter(([k, v]) => /contador-partidor/i.test(v) && !/^regla(Ayuda)?\./.test(k))).toEqual([]);
});
