import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Conversacion, ConversacionAbierta } from '@coherencia/comun';
import { BorradoService } from '../src/cuenta/borrado.service.ts';
import { arrancar, buzon, type Entorno, HERENCIA, type Persona } from './ayuda.ts';
import { type Familia, familia } from './ayuda-familia.ts';

let e: Entorno;
let f: Familia;
type Miembro = Persona & { id: string };
let ana: Miembro, bruno: Miembro, notario: Miembro;
beforeAll(async () => { e = await arrancar(); });
afterAll(() => e.app.close());
beforeEach(async () => {
  f = await familia(e);
  ana = await f.unir('Ana');
  bruno = await f.unir('Bruno');
  notario = await f.unir('Notario', 'OBSERVADOR');
  await f.cuotas(f.herenciaId, [ana.id, bruno.id]);
  await e.prisma.proceso.update({ where: { id: f.id }, data: { fase: 'INVENTARIO' } });
});
const fase = (x: 'BORRADOR' | 'PREFERENCIAS' | 'CERRADO') => e.prisma.proceso.update({ where: { id: f.id }, data: { fase: x } });
const enviar = (de: Persona, a: string, texto = 'Hola') => de.agente.post(`${f.url}/mensajes/${a}`).send({ texto });
const lista = (de: Persona): Promise<Conversacion[]> => f.ver(de, 'mensajes');
const abrir = (de: Persona, a: string): Promise<ConversacionAbierta> => f.ver(de, `mensajes/${a}`);
const total = async (de: Persona) => (await f.ver(de, 'mensajes/sin-leer')).total as number;
const leer = async (de: Persona, a: string) => de.agente.post(`${f.url}/mensajes/${a}/lectura`).send({ hasta: (await abrir(de, a)).mensajes.at(-1)!.id }).expect(204);
const ajustar = (de: Persona, a: string, d: object) => de.agente.put(`${f.url}/mensajes/${a}/ajustes`).send(d);

describe('quién lee', () => {
  it('una individual solo la ven sus dos personas, y no deja rastro para nadie más', async () => {
    const { id } = (await enviar(ana, bruno.id, 'Solo para Bruno').expect(201)).body;
    expect((await abrir(bruno, ana.id)).mensajes.map((m) => [m.autor, m.texto, m.esMio])).toEqual([['Ana', 'Solo para Bruno', false]]);
    expect((await abrir(ana, bruno.id)).laLeen).toEqual(['Bruno']);
    for (const otra of [f.marta, notario]) {
      const todo = JSON.stringify([await lista(otra), await f.ver(otra, 'actividad'), await f.ver(otra, 'mensajes/sin-leer')]);
      expect(todo).not.toContain('Solo para Bruno');
      expect(await total(otra)).toBe(0);
    }
    expect((await abrir(f.marta, ana.id)).mensajes).toEqual([]);
    expect((await abrir(f.marta, bruno.id)).mensajes).toEqual([]);
    // Ni conociendo el identificador del mensaje
    await f.marta.agente.get(`${f.url}/mensajes/${ana.id}?antes=${id}`).expect(404);
    await f.marta.agente.post(`${f.url}/mensajes/${ana.id}/lectura`).send({ hasta: id }).expect(404);
    await notario.agente.get(`${f.url}/mensajes/${ana.id}`).expect(404);
    await ana.agente.get(`${f.url}/mensajes/${ana.id}`).expect(404);
  });

  it('el grupo lo leen todas las personas de esa herencia, y quien observa no escribe', async () => {
    await enviar(ana, f.herenciaId, 'Para todos').expect(201);
    for (const p of [f.marta, bruno, notario]) expect((await abrir(p, f.herenciaId)).mensajes[0].texto).toBe('Para todos');
    expect((await abrir(ana, f.herenciaId)).laLeen).toEqual(['Marta', 'Bruno', 'Notario']);
    await enviar(notario, f.herenciaId).expect(403);
    await enviar(ana, notario.id).expect(404);
    expect((await lista(notario)).map((c) => [c.tipo, c.impedimento])).toEqual([['GRUPO', 'OBSERVA']]);
  });

  it('con varias herencias, cada una tiene su grupo', async () => {
    await fase('BORRADOR');
    const otra = await f.post(f.marta, 'herencias', { ...HERENCIA, nombre: 'Herencia de Luis' });
    await f.cuotas(otra, [bruno.id]);
    await fase('PREFERENCIAS');
    await enviar(bruno, otra, 'De la otra').expect(201);
    await ana.agente.get(`${f.url}/mensajes/${otra}`).expect(404);
    await enviar(ana, otra).expect(404);
    expect(await total(ana)).toBe(0);
    expect((await lista(ana)).filter((c) => c.tipo === 'GRUPO').map((c) => c.id)).toEqual([f.herenciaId]);
    expect((await abrir(f.marta, otra)).laLeen).toEqual(['Bruno', 'Notario']);
  });

  it('no cruza procesos', async () => {
    const g = await familia(e);
    await enviar(ana, g.herenciaId).expect(404);
    await enviar(ana, g.marta.id).expect(404);
  });
});

describe('leer y avisar', () => {
  it('cuenta lo que falta por leer, sin lo propio ni lo silenciado', async () => {
    await enviar(ana, bruno.id);
    await enviar(ana, bruno.id);
    await enviar(ana, f.herenciaId);
    expect([await total(bruno), await total(ana)]).toEqual([3, 0]);
    expect((await lista(bruno)).map((c) => [c.id, c.sinLeer])).toEqual([[f.herenciaId, 1], [ana.id, 2], [f.marta.id, 0]]);
    await leer(bruno, ana.id);
    expect(await total(bruno)).toBe(1);
    await ajustar(bruno, f.herenciaId, { silenciada: true }).expect(204);
    expect(await total(bruno)).toBe(0);
  });

  it('la campana cuenta los que faltan, sin decir de quién', async () => {
    const mensajes = async (p: Persona) => (await p.agente.get('/api/yo/avisos').expect(200)).body;
    await enviar(ana, bruno.id, 'Secreto');
    expect((await mensajes(bruno)).mensajes).toEqual([{ proceso: { id: f.id, nombre: 'Familia Vidal' }, sinLeer: 1 }]);
    expect(JSON.stringify(await mensajes(bruno))).not.toMatch(/Secreto|Ana/);
    expect((await mensajes(f.marta)).mensajes).toEqual([]);
    await ajustar(bruno, ana.id, { silenciada: true }).expect(204);
    expect((await mensajes(bruno)).mensajes).toEqual([]);
  });

  it('manda un solo correo hasta que se lee, sin decir quién ni qué', async () => {
    const recibidos = () => buzon.filter((m) => m.para === bruno.email && m.asunto === 'Tienes mensajes sin leer');
    await enviar(ana, bruno.id, 'Secreto');
    await enviar(ana, bruno.id);
    expect(recibidos()).toHaveLength(1);
    expect(recibidos()[0].texto).not.toMatch(/Secreto|Ana/);
    await leer(bruno, ana.id);
    await enviar(ana, bruno.id);
    // Se ha leído, pero no han pasado los 30 minutos
    expect(recibidos()).toHaveLength(1);
    const hace = (min: number) => new Date(Date.now() - min * 60_000);
    await e.prisma.conversacion.updateMany({ where: { participanteId: bruno.id }, data: { avisadoEn: hace(40), leidoEn: hace(35) } });
    await enviar(ana, bruno.id);
    expect(recibidos()).toHaveLength(2);
    await ajustar(bruno, f.herenciaId, { silenciada: true });
    await enviar(ana, f.herenciaId);
    expect(recibidos()).toHaveLength(2);
  });

  it('pagina hacia atrás', async () => {
    await e.prisma.mensaje.createMany({ data: Array.from({ length: 60 }, (_, i) => ({ procesoId: f.id, autorId: ana.id, destinatarioId: bruno.id, texto: String(i) })) });
    const c = await abrir(bruno, ana.id);
    expect([c.mensajes.length, c.mensajes[0].texto, c.hayAnteriores]).toEqual([50, '10', true]);
    const antes: ConversacionAbierta = await f.ver(bruno, `mensajes/${ana.id}?antes=${c.mensajes[0].id}`);
    expect([antes.mensajes.length, antes.mensajes[0].texto, antes.hayAnteriores]).toEqual([10, '0', false]);
  });
});

describe('límites', () => {
  it('bloquear corta la conversación para las dos, sin tocar el grupo', async () => {
    await enviar(ana, bruno.id).expect(201);
    await ajustar(bruno, ana.id, { bloqueada: true }).expect(204);
    expect((await enviar(ana, bruno.id).expect(409)).body.codigo).toBe('NO_RECIBE');
    expect((await enviar(bruno, ana.id).expect(409)).body.codigo).toBe('LA_BLOQUEE');
    expect((await abrir(ana, bruno.id)).impedimento).toBe('NO_RECIBE');
    expect((await abrir(ana, bruno.id)).mensajes).toHaveLength(1);
    await enviar(ana, f.herenciaId).expect(201);
    await ajustar(bruno, f.herenciaId, { bloqueada: true }).expect(400);
    await ajustar(bruno, ana.id, { bloqueada: false }).expect(204);
    await enviar(ana, bruno.id).expect(201);
  });

  it('frena a quien escribe sin parar', async () => {
    await e.prisma.mensaje.createMany({ data: Array.from({ length: 30 }, () => ({ procesoId: f.id, autorId: ana.id, destinatarioId: bruno.id, texto: 'x' })) });
    await enviar(ana, f.herenciaId).expect(429);
    await enviar(bruno, ana.id).expect(201);
  });

  it('al cerrarse solo se lee, y en borrador no hay mensajes', async () => {
    await enviar(ana, bruno.id).expect(201);
    await fase('CERRADO');
    await enviar(ana, bruno.id).expect(409);
    expect((await abrir(ana, bruno.id)).impedimento).toBe('FASE');
    await fase('BORRADOR');
    await enviar(f.marta, ana.id).expect(409);
    await ana.agente.get(`${f.url}/mensajes`).expect(403);
  });

  it('a quien no ha entrado o ya no tiene cuenta no se le escribe, pero lo escrito se conserva', async () => {
    await enviar(ana, bruno.id).expect(201);
    await e.prisma.participante.update({ where: { id: bruno.id }, data: { usuarioId: null, email: null } });
    expect((await enviar(ana, bruno.id).expect(409)).body.codigo).toBe('SIN_ACCESO');
    expect((await abrir(ana, bruno.id)).mensajes).toHaveLength(1);
  });

  it('nadie puede cambiar ni borrar un mensaje, salvo con su proceso entero', async () => {
    const { id } = (await enviar(ana, bruno.id).expect(201)).body;
    await expect(e.prisma.mensaje.update({ where: { id }, data: { texto: 'otro' } })).rejects.toThrow(/no se puede cambiar/);
    await expect(e.prisma.mensaje.delete({ where: { id } })).rejects.toThrow(/no se puede cambiar/);
    await e.prisma.$transaction((tx) => e.app.get(BorradoService).borrarProceso(tx, f.id));
    expect(await e.prisma.mensaje.count({ where: { id } })).toBe(0);
  });
});

it('la copia de datos lleva lo que escribió, no lo que recibió', async () => {
  await enviar(ana, bruno.id, 'De Ana');
  await enviar(bruno, ana.id, 'De Bruno');
  const { text } = await ana.agente.get('/api/yo/datos').expect(200);
  expect(text).toContain('De Ana');
  expect(text).not.toContain('De Bruno');
});

it('se descarga en PDF, solo por quien la lee', async () => {
  await enviar(ana, bruno.id);
  const r = await bruno.agente.get(`${f.url}/mensajes/${ana.id}/pdf`).expect(200);
  expect(r.headers['content-type']).toBe('application/pdf');
  await notario.agente.get(`${f.url}/mensajes/${ana.id}/pdf`).expect(404);
});
