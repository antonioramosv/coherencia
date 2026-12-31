import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Correo, type Mensaje } from '../src/comun/correo.ts';
import { ConservacionService } from '../src/conservacion/conservacion.service.ts';
import { dentro, fechaDeBorrado, queToca } from '../src/conservacion/plazos.ts';
import { arrancar, buzon, type Entorno, HERENCIA } from './ayuda.ts';
import { type Familia, familia } from './ayuda-familia.ts';

let e: Entorno;
let f: Familia;
let ana: Awaited<ReturnType<Familia['unir']>>;
const CIERRE = new Date('2027-01-10T10:00:00Z');
beforeAll(async () => (e = await arrancar()));
afterAll(() => e.app.close());
const proceso = () => e.prisma.proceso.findUnique({ where: { id: f.id } });
const revisar = (ahora: Date) => e.app.get(ConservacionService).revisar(ahora);
const cambiar = async (meses: number | null) => f.marta.agente.put(`${f.url}/conservacion`).send({ version: (await proceso())!.version, meses });
const correosDe = (email: string) => buzon.filter((m) => m.para === email && /eliminar[áa]|eliminado/.test(m.asunto));

describe('plazos', () => {
  it('meses desde el cierre, y nunca menos que el tiempo de todos los avisos', () => {
    expect(fechaDeBorrado(CIERRE, 12)).toEqual(new Date('2028-01-10T10:00:00Z'));
    expect(fechaDeBorrado(CIERRE, null)).toBeNull();
    const tarde = new Date('2028-01-01T10:00:00Z');
    expect(fechaDeBorrado(CIERRE, 6, tarde)).toEqual(dentro(60, tarde));
  });
  it('si las tareas estuvieron paradas, los avisos no se amontonan', () => {
    const borrarEl = dentro(365, CIERRE);
    expect(queToca(borrarEl, 0, dentro(300, CIERRE))).toEqual({ tipo: 'NADA' });
    expect(queToca(borrarEl, 0, dentro(305.5, CIERRE))).toEqual({ tipo: 'AVISAR', borrarEl });
    // Vuelven pasada la fecha: se empieza por el primer aviso, con sus 60 días
    const vuelta = dentro(400, CIERRE);
    expect(queToca(borrarEl, 0, vuelta)).toEqual({ tipo: 'AVISAR', borrarEl: dentro(60, vuelta) });
    expect(queToca(borrarEl, 4, dentro(364.9, CIERRE))).toEqual({ tipo: 'NADA' });
    expect(queToca(borrarEl, 4, borrarEl)).toEqual({ tipo: 'BORRAR' });
  });
});

describe('un reparto cerrado', () => {
  beforeEach(async () => {
    f = await familia(e);
    ana = await f.unir('Ana');
    await e.prisma.proceso.update({ where: { id: f.id }, data: { fase: 'CERRADO', cerradoEn: CIERRE, borrarEl: fechaDeBorrado(CIERRE, 12) } });
  });

  it('avisa cuatro veces a todas las personas y después se borra', async () => {
    const fin = (await proceso())!.borrarEl!;
    const vistos: number[] = [];
    for (let d = 70; d >= -1; d--) {
      const antes = correosDe(ana.email).length;
      await revisar(dentro(-d, fin));
      if (correosDe(ana.email).length > antes) vistos.push(d);
      if (d === 40) await revisar(dentro(-d, fin)); // repetir el mismo día no repite nada
    }
    expect(vistos).toEqual([60, 30, 7, 1, 0]);
    expect(await proceso()).toBeNull();
    expect(correosDe(f.marta.email)).toHaveLength(5);
    const [aviso] = correosDe(ana.email);
    expect(aviso.asunto).toBe('Un reparto se eliminará el 10 de enero de 2028');
    for (const m of correosDe(ana.email)) expect(m.asunto + m.texto).not.toMatch(/Vidal|Rosa|€/);
    await ana.agente.get(f.url).expect(404);
    await ana.agente.get('/api/yo').expect(200);
  });

  it('si el correo no sale, no cuenta como aviso', async () => {
    const correo = e.app.get(Correo) as unknown as { entregar: (m: Mensaje) => Promise<void> };
    const bien = correo.entregar;
    correo.entregar = async () => { throw new Error('caído'); };
    await revisar(dentro(340, CIERRE));
    expect((await proceso())!.avisosBorrado).toBe(0);
    correo.entregar = bien;
    await revisar(dentro(341, CIERRE));
    expect((await proceso())!).toMatchObject({ avisosBorrado: 1, borrarEl: dentro(60, dentro(341, CIERRE)) });
  });

  it('quien coordina lo cambia después del cierre, los demás lo saben y los avisos vuelven a empezar', async () => {
    await revisar(dentro(310, CIERRE));
    expect((await ana.agente.put(`${f.url}/conservacion`).send({ version: 0, meses: null })).status).toBe(403);
    expect((await cambiar(7)).status).toBe(400);
    expect((await f.marta.agente.put(`${f.url}/conservacion`).send({ version: 999, meses: 24 })).status).toBe(409);
    expect((await cambiar(24)).status).toBe(204);
    expect(await proceso()).toMatchObject({ conservarMeses: 24, avisosBorrado: 0, borrarEl: new Date('2029-01-10T10:00:00Z') });
    expect(await f.ver(ana, '')).toMatchObject({ conservarMeses: 24, borrarEl: '2029-01-10T10:00:00.000Z' });
    expect((await f.ver(ana, 'actividad'))[0].accion).toBe('CONSERVACION_CAMBIADA');
    expect(buzon.filter((m) => m.para === ana.email).at(-1)!.asunto).toBe('Cambio en el plazo de conservación');
    expect((await cambiar(null)).status).toBe(204);
    await revisar(dentro(5000, CIERRE));
    expect(await proceso()).toMatchObject({ borrarEl: null });
  });
});

it('por defecto, 12 meses; al crearla se elige otro plazo, y sin cerrar no se borra nunca', async () => {
  const marta = await e.entrar('marta');
  const crear = async (d: object) => {
    const { id } = (await marta.agente.post('/api/procesos').send({ nombre: 'x', miNombre: 'Marta', herencia: HERENCIA, ...d }).expect(201)).body;
    return e.prisma.proceso.findUniqueOrThrow({ where: { id } });
  };
  expect(await crear({})).toMatchObject({ conservarMeses: 12, borrarEl: null });
  expect(await crear({ conservarMeses: null })).toMatchObject({ conservarMeses: null });
  const p = await crear({ conservarMeses: 6 });
  await expect(e.prisma.proceso.update({ where: { id: p.id }, data: { borrarEl: new Date() } })).rejects.toThrow();
  await revisar(dentro(9999));
  expect(await e.prisma.proceso.count({ where: { id: p.id } })).toBe(1);
});

it('las tareas diarias piden su secreto', async () => {
  const pedir = (auth?: string) => { const r = e.http().get('/api/tareas/diarias'); return auth ? r.set('Authorization', auth) : r; };
  await pedir('Bearer undefined').expect(401);
  process.env.CRON_SECRET = 'secreto-de-prueba';
  await pedir().expect(401);
  await pedir('Bearer otro').expect(401);
  await pedir('Bearer secreto-de-prueba').expect(200);
  delete process.env.CRON_SECRET;
});
