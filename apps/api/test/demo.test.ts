import type { MiPropuesta } from '@coherencia/comun';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { AccesoService } from '../src/acceso/acceso.service.ts';
import { sembrar } from '../src/demo/familia.ts';
import { arrancar, crearProceso, type Entorno } from './ayuda.ts';

let e: Entorno;
beforeAll(async () => {
  e = await arrancar();
  await e.app.listen(0, '127.0.0.1');
});
afterAll(() => e.app.close());

it('los datos de demostración: un reparto en cada fase, los casos A y C, y repetirlo no duplica nada', async () => {
  const ajeno = await crearProceso(await e.entrar('ajena'));
  await sembrar(e.app);
  await sembrar(e.app);
  const suyos = await e.prisma.proceso.findMany({ where: { participantes: { some: { email: { in: ['marta', 'ana', 'bruno', 'carla'].map((x) => `${x}@vidal.example`) } } } }, orderBy: { creadoEn: 'asc' }, select: { id: true, nombre: true, fase: true } });
  expect(suyos.map((p) => p.fase)).toEqual(['BORRADOR', 'INVENTARIO', 'PREFERENCIAS', 'PROPUESTA', 'RECLAMACIONES', 'ACEPTACION', 'CERRADO', 'PAUSADO', 'SIN_ACUERDO', 'RECLAMACIONES', 'RECLAMACIONES']);
  expect(await e.prisma.proceso.count({ where: { id: ajeno.id } })).toBe(1);


  e.app.get(AccesoService)['porIp'].clear();
  const ver = async (nombre: string, i: number) => {
    await e.http().post('/api/acceso/enlace').send({ email: `${nombre}@vidal.example` }).expect(202);
    const { agente } = await e.conEnlace(`${nombre}@vidal.example`);
    return ((await agente.get(`/api/procesos/${suyos[i].id}/propuesta`).expect(200)).body as MiPropuesta).publicada!.personas.map((p) => [p.nombre, p.bienes.map((b) => b.nombre).sort(), p.importeCent / 100]);
  };
  // Los resultados de la sección 4.7
  expect(await ver('ana', 4)).toEqual([['Ana', ['Piso'], -40_000], ['Bruno', ['Finca', 'Reloj'], 44_000], ['Carla', ['Coche', 'Joyas', 'Piano'], 86_000]]);
  expect(await ver('bruno', 10)).toEqual([['Ana', ['Piso'], 0], ['Bruno', ['Casa'], 20_000]]);
}, 90_000);
