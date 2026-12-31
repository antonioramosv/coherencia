import type { Simulador } from '@coherencia/comun';
import { cuentas } from '@coherencia/motor/simular';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { arrancar, crearBien, type Entorno, HERENCIA, type Persona } from './ayuda.ts';
import { type Familia, familia } from './ayuda-familia.ts';

let e: Entorno;
let f: Familia;
beforeAll(async () => (e = await arrancar()));
afterAll(() => e.app.close());
const ver = (a: Persona): Promise<Simulador> => f.ver(a, 'simulador');

it('parte de las mismas cuentas que el inventario y no cambia con las preferencias', async () => {
  f = await familia(e);
  const [ana, bruno] = [await f.unir('Ana'), await f.unir('Bruno')];
  const nora = await f.unir('Nora', 'OBSERVADOR');
  await f.cuotas(f.herenciaId, [ana.id, bruno.id]);
  const piso = await f.bien('Piso', { categoria: 'INMUEBLE', valorCent: 10_000_000 });
  const coche = await f.bien('Coche', { categoria: 'VEHICULO', valorCent: 1_000_000 });
  const reloj = await f.bien('Reloj', { categoria: 'JOYA', valorCent: 500_000 });
  await f.bien('Moto', { categoria: 'VEHICULO', valorCent: 300_000, destino: 'VENDER' });
  await f.bien('Cuenta', { categoria: 'DINERO', valorCent: 2_000_000 });
  await f.post(f.marta, 'condiciones', { herenciaId: f.herenciaId, tipo: 'BIEN_PARA', bienes: [reloj], participanteId: ana.id, aparte: true, clausula: 'Tercera' });
  await f.post(f.marta, 'condiciones', { herenciaId: f.herenciaId, tipo: 'BIEN_NO_PARA', bienes: [coche], participanteId: bruno.id, clausula: 'Cuarta' });
  // En borrador no hay simulador, ni para quien coordina
  await f.marta.agente.get(`${f.url}/simulador`).expect(409);
  await ana.agente.get(`${f.url}/simulador`).expect(403);
  await f.fase('INVENTARIO').expect(204);

  const antes = await ver(ana);
  const c = cuentas(antes.base, { [piso]: bruno.id, [coche]: ana.id });
  expect(c.pendientes).toBe(0);
  expect(c.dineroCent).toBe(2_300_000);
  expect(Object.fromEntries(c.personas.map((p) => [p.id, [p.parteCent, p.saldoCent]]))).toEqual({ [ana.id]: [6_650_000, 5_650_000], [bruno.id]: [6_650_000, -3_350_000] });
  expect((await f.ver(ana, 'inventario')).parteCent).toBe(6_650_000);
  expect(antes.base.unidades.find((u) => u.id === coche)!.candidatos).toEqual([ana.id]);
  expect(antes.fuera.map((x) => x.destino).sort()).toEqual(['APARTE', 'VENDER']);

  await f.fase('PREFERENCIAS', { motivo: 'x' }).expect(204);
  await bruno.agente.put(`${f.url}/preferencias`).send({ version: null, enviar: true, aportacionMaxCent: 123_457, bienes: [{ bienId: piso, nivel: 'NO' }] }).expect(204);
  await ana.agente.put(`${f.url}/preferencias`).send({ version: null, enviar: true, aportacionMaxCent: 0, bienes: [{ bienId: piso, nivel: 'NO' }] }).expect(204);
  await f.fase('PROPUESTA').expect(204);
  // Nadie quiere el piso, y eso no se nota aquí
  for (const quien of [ana, bruno, nora, f.marta]) expect(await ver(quien)).toEqual(antes);
});

it('con varias herencias, cada persona simula solo las que ve', async () => {
  f = await familia(e);
  const [ana, bruno] = [await f.unir('Ana'), await f.unir('Bruno')];
  const madre = await f.post(f.marta, 'herencias', { ...HERENCIA, nombre: 'Madre' });
  await f.cuotas(f.herenciaId, [ana.id, bruno.id]);
  await f.cuotas(madre, [bruno.id]);
  const piso = await f.bien('Piso', { categoria: 'INMUEBLE', valorCent: 1_000_000 });
  const casa = await f.post(f.marta, 'bienes', crearBien(madre, { nombre: 'Casa', valorCent: 777_777 }));
  const comun = await f.post(f.marta, 'bienes', crearBien(madre, { nombre: 'Finca', valorCent: 900_000, herencias: [{ herenciaId: madre, num: 2, den: 3 }, { herenciaId: f.herenciaId, num: 1, den: 3 }] }));
  await f.fase('INVENTARIO').expect(204);
  const suyo = await ver(ana);
  expect(JSON.stringify(suyo)).not.toMatch(/Casa|777777/);
  expect(suyo.base.unidades.map((u) => [u.id, u.valorCent, u.candidatos])).toEqual([[piso, [1_000_000], [ana.id, bruno.id].sort()], [comun, [300_000], [bruno.id]]]);
  expect((await ver(f.marta)).bienes.map((b) => b.id)).toEqual([piso, casa, comun]);
});
