import type { Avisos } from '@coherencia/comun';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { familia, type Familia } from './ayuda-familia.ts';
import { arrancar, type Entorno, type Persona } from './ayuda.ts';

let e: Entorno;
let f: Familia;
beforeAll(async () => (e = await arrancar()));
afterAll(() => e.app.close());
beforeEach(async () => (f = await familia(e)));

const avisos = async (a: Persona): Promise<Avisos> => (await a.agente.get('/api/yo/avisos').expect(200)).body;
const tipos = async (a: Persona) => (await avisos(a)).pendientes.filter((x) => x.proceso.id === f.id).map((x) => x.tipo);
const novedades = async (a: Persona) => (await avisos(a)).novedades.filter((x) => x.proceso.id === f.id);
const dos = async () => {
  const [ana, bruno] = [await f.unir('Ana'), await f.unir('Bruno')];
  await f.cuotas(f.herenciaId, [ana.id, bruno.id]);
  const piso = await f.bien('Piso');
  return { ana, bruno, piso };
};

describe('campana', () => {
  it('en borrador, quien no coordina no recibe nada', async () => {
    const { ana } = await dos();
    expect([await tipos(ana), await novedades(ana), await tipos(f.marta)]).toEqual([[], [], []]);
  });

  it('una alegación reservada solo avisa a quien coordina; al abrirse, también a los demás', async () => {
    const { ana, bruno, piso } = await dos();
    await f.fase('INVENTARIO').expect(204);
    expect(await tipos(ana)).toEqual(['CONFIRMAR_INVENTARIO']);
    // Lo preparado en borrador no es una novedad
    expect((await novedades(ana)).map((x) => x.accion)).toEqual(['INVENTARIO_ABIERTO']);
    const id = await f.post(ana, 'alegaciones', { asunto: 'VALOR', bienId: piso, texto: 'Vale más' });
    await ana.agente.post(`${f.url}/alegaciones/${id}/mensajes`).send({ texto: 'Secreto' }).expect(204);
    expect((await avisos(f.marta)).pendientes.find((x) => x.alegacion?.id === id)).toMatchObject({ tipo: 'RESPONDER', alegacion: { asunto: 'VALOR', sobre: 'Piso' } });
    // Ya está entre lo pendiente: no se repite
    expect((await novedades(f.marta)).some((x) => x.alegacion)).toBe(false);
    expect(JSON.stringify(await avisos(bruno))).not.toContain(id);
    expect(JSON.stringify(await avisos(ana))).not.toContain(id);
    await f.marta.agente.post(`${f.url}/alegaciones/${id}/respuesta`).send({ resultado: 'ACEPTADA', texto: 'De acuerdo' }).expect(204);
    expect(await tipos(ana)).toContain('CONFORMIDAD');
    expect((await novedades(bruno)).find((x) => x.alegacion?.id === id)).toMatchObject({ paso: 'RESPUESTA', resultado: 'ACEPTADA', actor: 'Marta', nueva: true });
    expect(JSON.stringify(await avisos(bruno))).not.toContain('Secreto');
  });

  it('las novedades dejan de ser nuevas al verlas, sin adelantarse a lo que llegue después', async () => {
    const { ana } = await dos();
    await f.fase('INVENTARIO').expect(204);
    const { hasta } = await avisos(ana);
    await f.bien('Coche');
    await ana.agente.post('/api/yo/avisos/vistos').send({ hasta }).expect(204);
    expect((await novedades(ana)).map((x) => [x.accion, x.nueva])).toEqual([['BIEN_CREADO', true], ['INVENTARIO_ABIERTO', false]]);
    await ana.agente.post('/api/yo/avisos/vistos').send({ hasta: '2999-01-01T00:00:00.000Z' }).expect(204);
    await f.bien('Moto');
    expect((await novedades(ana)).map((x) => x.nueva)).toEqual([true, false, false]);
    // Lo propio no es una novedad
    expect(await novedades(f.marta)).toEqual([]);
  });

  it('avisa de elegir preferencias y de que ya se puede cerrar, nunca de lo elegido', async () => {
    const { ana, bruno, piso } = await dos();
    await f.fase('INVENTARIO').expect(204);
    for (const x of [ana, bruno]) await x.agente.post(`${f.url}/inventario/confirmacion`).expect(204);
    expect(await tipos(ana)).toEqual([]);
    expect(await tipos(f.marta)).toEqual(['CERRAR_INVENTARIO']);
    // Quién ha contestado ya solo se cuenta a quien coordina
    expect((await novedades(f.marta)).map((x) => x.accion)).toEqual(['INVENTARIO_CONFIRMADO', 'INVENTARIO_CONFIRMADO']);
    expect((await novedades(ana)).map((x) => x.accion)).toEqual(['INVENTARIO_ABIERTO']);
    await f.fase('PREFERENCIAS').expect(204);
    expect([await tipos(ana), await tipos(f.marta)]).toEqual([['ELEGIR_PREFERENCIAS'], []]);
    for (const x of [ana, bruno]) await x.agente.put(`${f.url}/preferencias`).send({ version: null, enviar: true, aportacionMaxCent: 0, bienes: [{ bienId: piso, nivel: 'MUCHO', compartiria: false, motivo: 'Muy privado', motivoCompartido: false }] }).expect((r) => expect(r.status, JSON.stringify(r.body)).toBeLessThan(300));
    expect([await tipos(ana), await tipos(f.marta)]).toEqual([[], ['CERRAR_PREFERENCIAS']]);
    for (const x of [f.marta, ana, bruno]) expect(JSON.stringify(await avisos(x))).not.toMatch(/MUCHO|privado|puntos/);
  });
});
