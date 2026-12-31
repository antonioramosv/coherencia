import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { arrancar, type Entorno, HERENCIA } from './ayuda.ts';
import { type Familia, familia } from './ayuda-familia.ts';

let e: Entorno;
let f: Familia;
let ana: Awaited<ReturnType<Familia['unir']>>;
let bruno: typeof ana;
let piso: string;
let coche: string;
beforeAll(async () => (e = await arrancar()));
afterAll(() => e.app.close());
beforeEach(async () => {
  f = await familia(e);
  [ana, bruno] = [await f.unir('Ana'), await f.unir('Bruno')];
  await f.cuotas(f.herenciaId, [ana.id, bruno.id]);
  piso = await f.bien('Piso');
  coche = await f.bien('Coche', { categoria: 'VEHICULO', valorCent: 1_000_000 });
});
const condicion = (d: object) => ({ herenciaId: f.herenciaId, clausula: 'Cláusula cuarta', ...d });
const para = (bien: string, participanteId: string, d: object = {}) => condicion({ tipo: 'BIEN_PARA', bienes: [bien], participanteId, aparte: true, ...d });
const crear = (d: object) => f.post(f.marta, 'condiciones', d);

describe('condiciones del testamento', () => {
  it('se ven con su cláusula y con quién las introdujo', async () => {
    await crear(para(piso, ana.id));
    expect((await f.marta.agente.get(`${f.url}/condiciones`)).body.condiciones).toHaveLength(1);
    await ana.agente.get(`${f.url}/condiciones`).expect(403);
    await f.fase('INVENTARIO').expect(204);
    const { condiciones: [c] } = await f.ver(bruno, 'condiciones');
    expect(c).toMatchObject({ tipo: 'BIEN_PARA', bienes: [{ id: piso, nombre: 'Piso' }], participanteId: ana.id, aparte: true, pagaCarga: false, clausula: 'Cláusula cuarta', introducidaPor: 'Marta' });
    expect((await f.ver(bruno, 'actividad')).map((x: { accion: string }) => x.accion)).toContain('CONDICION_CREADA');
  });

  it('exige la cláusula, confirmar si va aparte y que todo encaje con el tipo', async () => {
    const mal = [
      { ...para(piso, ana.id), clausula: ' ' }, { ...para(piso, ana.id), aparte: null }, para(piso, ana.id, { aparte: false, pagaCarga: true }), { ...para(piso, ana.id), bienes: [piso, coche] },
      condicion({ tipo: 'JUNTOS', bienes: [piso] }), condicion({ tipo: 'NO_VENDER', bienes: [piso], participanteId: ana.id }), condicion({ tipo: 'USUFRUCTO', bienes: [piso] }),
      condicion({ tipo: 'DONACION', participanteId: ana.id, importeCent: 100 }), condicion({ tipo: 'DONACION', participanteId: ana.id, dispensa: false }),
      condicion({ tipo: 'DONACION', participanteId: ana.id, importeCent: 100, dispensa: false, otroDonante: { herenciaId: f.herenciaId } }),
      para('00000000-0000-4000-8000-000000000000', ana.id), para(piso, '00000000-0000-4000-8000-000000000000'),
    ];
    for (const d of mal) expect([d, (await f.marta.agente.post(`${f.url}/condiciones`).send(d)).status]).toEqual([d, 400]);
  });

  it('avisa de las que se contradicen, solo a quien coordina, y no deja seguir', async () => {
    const id = await crear(para(piso, ana.id));
    await crear(para(piso, bruno.id));
    expect((await f.ver(f.marta, 'condiciones')).contradicciones).toEqual(['Hay condiciones distintas sobre quién recibe «Piso».']);
    expect((await f.detalle()).pendientes).toEqual([{ codigo: 'CONDICIONES_CONTRADICTORIAS', mensaje: 'Hay condiciones distintas sobre quién recibe «Piso».' }]);
    expect((await f.fase('INVENTARIO').expect(409)).body.codigo).toBe('FALTAN_DATOS');
    await f.marta.agente.delete(`${f.url}/condiciones/${id}`).expect(204);
    await f.fase('INVENTARIO').expect(204);
    await crear(para(piso, ana.id));
    expect((await f.ver(ana, 'condiciones')).contradicciones).toEqual([]);
    expect((await f.fase('PREFERENCIAS', { motivo: 'x' }).expect(409)).body.codigo).toBe('FALTAN_DATOS');
  });

  it('detecta prohibiciones que no dejan a nadie, grupos imposibles y ventas prohibidas', async () => {
    const no = (bien: string, participanteId: string) => condicion({ tipo: 'BIEN_NO_PARA', bienes: [bien], participanteId });
    await crear(condicion({ tipo: 'JUNTOS', bienes: [piso, coche] }));
    await crear(no(piso, ana.id));
    expect((await f.ver(f.marta, 'condiciones')).contradicciones).toEqual([]);
    await crear(no(coche, bruno.id));
    expect((await f.ver(f.marta, 'condiciones')).contradicciones).toEqual([expect.stringContaining('no dejan a nadie')]);
    const reloj = await f.bien('Reloj', { destino: 'VENDER' });
    await crear(condicion({ tipo: 'NO_VENDER', bienes: [reloj] }));
    expect((await f.ver(f.marta, 'condiciones')).contradicciones).toContain('Una condición impide vender «Reloj», pero está marcado para vender.');
  });

  it('no deja borrar un bien o una persona de los que habla una condición', async () => {
    await crear(para(piso, ana.id));
    expect((await f.marta.agente.delete(`${f.url}/bienes/${piso}`).expect(409)).body.codigo).toBe('TIENE_CONDICION');
    expect((await f.marta.agente.delete(`${f.url}/participantes/${ana.id}`).expect(409)).body.codigo).toBe('TIENE_CONDICION');
  });

  it('cambiar una condición pide confirmar otra vez, y una versión antigua no pisa la nueva', async () => {
    const id = await crear(para(piso, ana.id));
    await f.fase('INVENTARIO').expect(204);
    await bruno.agente.post(`${f.url}/inventario/confirmacion`).expect(204);
    await f.marta.agente.put(`${f.url}/condiciones/${id}`).send({ ...condicion({ tipo: 'NO_VENDER', bienes: [piso] }), version: 0 }).expect(204);
    expect((await f.ver(bruno, 'inventario')).confirmado).toBe(false);
    expect((await f.ver(bruno, 'condiciones')).condiciones[0]).toMatchObject({ tipo: 'NO_VENDER', participanteId: null, aparte: null });
    await f.marta.agente.put(`${f.url}/condiciones/${id}`).send({ ...para(piso, ana.id), version: 0 }).expect(409);
  });

  it('el legado va aparte, la donación se descuenta y el usufructo resta valor', async () => {
    await crear(para(coche, ana.id));
    // Piso 150.000. Ana recibió 30.000 en vida: (150.000 + 30.000) / 2 = 90.000 para cada persona
    await crear(condicion({ tipo: 'DONACION', participanteId: ana.id, importeCent: 3_000_000, dispensa: false }));
    await f.fase('INVENTARIO').expect(204);
    expect((await f.ver(ana, 'inventario')).parteCent).toBe(6_000_000);
    expect((await f.ver(bruno, 'inventario')).parteCent).toBe(9_000_000);
    await crear(condicion({ tipo: 'USUFRUCTO', bienes: [piso], titular: 'Carmen' }));
    const pendientes = async () => (await f.ver(f.marta, 'inventario')).pendientes.map((x: { codigo: string }) => x.codigo);
    expect(await pendientes()).toContain('USUFRUCTO_SIN_VALOR');
    const b = (await f.ver(f.marta, 'inventario')).bienes.find((x: { id: string }) => x.id === piso);
    await f.marta.agente.put(`${f.url}/bienes/${piso}`).send({ ...b, adjuntos: undefined, catastro: undefined, gravamenCent: 5_000_000 }).expect(204);
    expect(await pendientes()).not.toContain('USUFRUCTO_SIN_VALOR');
    expect((await f.ver(bruno, 'inventario')).parteCent).toBe(6_500_000);
  });

  it('con varias herencias, cada persona ve las condiciones de las suyas y las que hablan de ella', async () => {
    const padre = (await f.marta.agente.post(`${f.url}/herencias`).send({ ...HERENCIA, nombre: 'Herencia de Luis' }).expect(201)).body.id;
    await f.cuotas(padre, [bruno.id]);
    const finca = await f.post(f.marta, 'bienes', { categoria: 'INMUEBLE', nombre: 'Finca', valorCent: 100, origenValor: 'TASACION', fechaValor: '2026-05-01', herencias: [{ herenciaId: padre, num: 1, den: 1 }] });
    const moto = await f.post(f.marta, 'bienes', { categoria: 'VEHICULO', nombre: 'Moto', valorCent: 100, origenValor: 'TASACION', fechaValor: '2026-05-01', herencias: [{ herenciaId: padre, num: 1, den: 1 }] });
    await crear({ ...condicion({ tipo: 'NO_VENDER', bienes: [finca] }), herenciaId: padre });
    await crear({ ...para(moto, ana.id), herenciaId: padre });
    await f.fase('INVENTARIO').expect(204);
    expect((await f.ver(ana, 'condiciones')).condiciones.map((c: { tipo: string }) => c.tipo)).toEqual(['BIEN_PARA']);
    expect((await f.ver(bruno, 'condiciones')).condiciones).toHaveLength(2);
  });
});

describe('condiciones para repartir', () => {
  it('fuera del derecho común y Galicia sirve el inventario, pero no el reparto', async () => {
    const h = (await f.detalle()).herencias[0];
    const territorio = async (t: string, version: number) => f.marta.agente.patch(`${f.url}/herencias/${h.id}`).send({ territorio: t, version }).expect(204);
    await territorio('OTRO', h.version);
    await f.fase('INVENTARIO').expect(204);
    expect((await f.ver(f.marta, 'inventario')).pendientes).toContainEqual({ codigo: 'TERRITORIO_SIN_REPARTO', herenciaId: h.id });
    await f.fase('PREFERENCIAS', { motivo: 'x' }).expect(409);
    await territorio('COMUN', h.version + 1);
    await f.fase('PREFERENCIAS', { motivo: 'x' }).expect(204);
  });

  it('quien representa con intereses propios no decide, y se puede añadir a otra persona', async () => {
    const carla = await f.post(f.marta, 'participantes', { nombre: 'Carla', rol: 'HEREDERO' });
    const viuda = await f.unir('Pilar', 'REPRESENTANTE', { representaAId: carla, interesPropio: true });
    await f.cuotas(f.herenciaId, [ana.id, bruno.id, carla]);
    await f.fase('INVENTARIO').expect(204);
    expect((await f.ver(f.marta, 'inventario')).pendientes).toContainEqual({ codigo: 'REPRESENTANTE_CON_INTERES', participanteId: carla });
    await f.fase('PREFERENCIAS', { motivo: 'x' }).expect(409);
    const defensor = await f.unir('Dario', 'REPRESENTANTE', { representaAId: carla });
    await f.fase('PREFERENCIAS', { motivo: 'x' }).expect(204);
    expect((await viuda.agente.get(`${f.url}/preferencias`).expect(403)).body.codigo).toBe('INTERES_PROPIO');
    expect((await f.ver(defensor, 'preferencias')).enNombreDe).toBe('Carla');
    await f.marta.agente.post(`${f.url}/participantes`).send({ nombre: 'Otra', rol: 'HEREDERO' }).expect(409);
  });
});
