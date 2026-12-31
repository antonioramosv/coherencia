import request from 'supertest';
import type { DetalleProceso, EstadoDemo, MiPropuesta, ProcesoEnLista } from '@coherencia/comun';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { huella } from '../src/comun/secretos.ts';
import { DemoService } from '../src/demo/demo.service.ts';
import { copiar } from '../src/demo/plantilla.ts';
import { arrancar, buzon } from './ayuda.ts';

const token = 'x'.repeat(43);
let e: Awaited<ReturnType<typeof arrancar>>;
beforeAll(async () => {
  e = await arrancar();
  await e.prisma.enlaceDemo.create({ data: { nota: 'Pruebas', secreto: token, hash: huella(token), caducaEn: new Date(Date.now() + 3_600_000) } });
});
beforeEach(() => e.prisma.limite.deleteMany());
afterAll(async () => { await e.app.close(); });

const visita = async (personaje = 'Marta') => {
  const agente = request.agent(e.app.getHttpServer());
  await agente.post('/api/demo').send({ token, personaje }).expect(204);
  const procesos = async () => (await agente.get('/api/procesos').expect(200)).body as ProcesoEnLista[];
  const estado = async () => (await agente.get('/api/demo').expect(200)).body as EstadoDemo;
  return { agente, procesos, estado, ser: (p: string, nueva = false) => agente.post('/api/demo').send({ personaje: p, nueva }).expect(204) };
};
const deFase = async (v: Awaited<ReturnType<typeof visita>>, nombre: string) => (await v.procesos()).find((p) => p.nombre.endsWith(nombre))!;

it('entra sin registro con un reparto en cada fase, y cambia de personaje dentro de su copia', async () => {
  expect((await e.http().get('/api/demo').expect(200)).body).toEqual({ personaje: null, caducaEn: null });
  const v = await visita();
  expect(await v.estado()).toMatchObject({ personaje: 'Marta' });
  const suyos = await v.procesos();
  expect(new Set(suyos.map((p) => p.fase))).toEqual(new Set(['BORRADOR', 'INVENTARIO', 'PREFERENCIAS', 'PROPUESTA', 'RECLAMACIONES', 'ACEPTACION', 'CERRADO', 'PAUSADO', 'SIN_ACUERDO']));
  const p = await deFase(v, 'Alegaciones');
  await v.ser('Ana');
  expect(await v.estado()).toMatchObject({ personaje: 'Ana' });
  const { publicada } = (await v.agente.get(`/api/procesos/${p.id}/propuesta`).expect(200)).body as MiPropuesta;
  expect(publicada!.personas.map((x) => [x.nombre, x.bienes.map((b) => b.nombre).sort(), x.importeCent / 100])).toEqual([['Ana', ['Piso'], -40_000], ['Bruno', ['Finca', 'Reloj'], 44_000], ['Carla', ['Coche', 'Joyas', 'Piano'], 86_000]]);
});

it('sin un enlace que valga no se crea ninguna copia', async () => {
  const antes = await e.prisma.demo.count();
  await e.http().post('/api/demo').send({ personaje: 'Marta' }).expect(410);
  await e.http().post('/api/demo').send({ personaje: 'Marta', token: `anulado${'x'.repeat(36)}` }).expect(410);
  // Una cuenta normal tampoco entra sin él
  await (await e.entrar('sin')).agente.post('/api/demo').send({ personaje: 'Marta', nueva: true }).expect(410);
  expect(await e.prisma.demo.count()).toBe(antes);
});

it('cada visita tiene su copia: ninguna ve ni cambia la de otra', async () => {
  const [a, b] = [await visita(), await visita()];
  const [pa, pb] = [await deFase(a, 'Preparación'), await deFase(b, 'Preparación')];
  expect(pa.id).not.toBe(pb.id);
  await b.agente.get(`/api/procesos/${pa.id}`).expect(404);
  const antes = (await b.agente.get(`/api/procesos/${pb.id}`).expect(200)).body as DetalleProceso;
  await a.agente.post(`/api/procesos/${pa.id}/participantes`).send({ nombre: 'Diego', email: 'diego@ejemplo.es', rol: 'HEREDERO' }).expect(201);
  expect((await b.agente.get(`/api/procesos/${pb.id}`).expect(200)).body).toEqual(antes);
});

it('las fases avanzan de verdad: calcular la propuesta y cerrar con el último acuerdo', async () => {
  const v = await visita();
  const taller = await deFase(v, 'Propuesta');
  await v.agente.post(`/api/procesos/${taller.id}/propuesta/calcular`).send({}).expect((r) => expect(r.status).toBeLessThan(300));
  const p = await deFase(v, 'Aceptación');
  await v.ser('Carla');
  await v.agente.put(`/api/procesos/${p.id}/cierre/respuesta`).send({ numero: 1, decision: 'ACEPTA' }).expect((r) => expect(r.status).toBeLessThan(300));
  await v.ser('Marta');
  await v.agente.post(`/api/procesos/${p.id}/cierre`).send({}).expect((r) => expect(r.status).toBeLessThan(300));
  expect((await deFase(v, 'Aceptación')).fase).toBe('CERRADO');
}, 60_000);

it('las fotos salen, y no admite archivos ni nada que necesite un correo', async () => {
  const v = await visita();
  const p = await deFase(v, 'Preparación');
  const { bienes } = (await v.agente.get(`/api/procesos/${p.id}/inventario`).expect(200)).body as { bienes: { id: string; adjuntos: { id: string }[] }[] };
  const con = bienes.find((b) => b.adjuntos.length)!;
  const foto = await v.agente.get(`/api/procesos/${p.id}/adjuntos/${con.adjuntos[0].id}`).expect(200);
  expect((foto.body as Buffer).subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
  const subir = await v.agente.post(`/api/procesos/${p.id}/bienes/${con.id}/adjuntos`).field('tipo', 'FOTO').attach('archivo', Buffer.from('x'), 'x.jpg').expect(403);
  expect(subir.body.codigo).toBe('EN_DEMO');
  await v.agente.post('/api/yo/correo').send({ email: 'alguien@ejemplo.es' }).expect(403);
  await v.agente.post('/api/yo/eliminar').send({}).expect(403);
});

it('una invitación desde la demo no manda correos, y las cuentas normales siguen igual', async () => {
  const v = await visita();
  const p = await deFase(v, 'Preparación');
  const { id } = (await v.agente.post(`/api/procesos/${p.id}/participantes`).send({ nombre: 'Diego', email: 'victima@ejemplo.es', rol: 'HEREDERO' }).expect(201)).body as { id: string };
  const antes = buzon.length;
  await v.agente.post(`/api/procesos/${p.id}/participantes/${id}/invitacion`).send({}).expect((r) => expect(r.status).toBeLessThan(300));
  expect(buzon.length).toBe(antes);
  // El correo de una cuenta normal sale aunque se pida a la vez
  const real = await e.entrar('real');
  await real.agente.post('/api/yo/correo').send({ email: `nuevo.${real.email}` }).expect(202);
  expect(buzon.length).toBeGreaterThan(antes + 1);
  expect((await real.agente.get('/api/demo').expect(200)).body).toMatchObject({ personaje: null });
  expect((await real.agente.get('/api/procesos').expect(200)).body).toEqual([]);
});

it('al caducar se borra entera y las demás siguen', async () => {
  const [a, b] = [await visita(), await visita()];
  // También lo que haya creado la visita
  await a.agente.post('/api/procesos').send({ nombre: 'Mía', miNombre: 'Marta', herencia: { nombre: 'Una', fallecidoNombre: 'Alguien', territorio: 'COMUN' } }).expect(201);
  const [pa, pb] = [await a.procesos(), await b.procesos()];
  const { demoId } = await e.prisma.usuario.findFirstOrThrow({ where: { participantes: { some: { procesoId: pa[0].id } } } });
  await e.prisma.demo.update({ where: { id: demoId! }, data: { caducaEn: new Date(Date.now() - 1000) } });
  expect(await a.estado()).toMatchObject({ personaje: null });
  expect(await e.app.get(DemoService).limpiar()).toBe(1);
  expect(await e.prisma.proceso.count({ where: { id: { in: pa.map((p) => p.id) } } })).toBe(0);
  expect(await e.prisma.usuario.count({ where: { demoId } })).toBe(0);
  await a.agente.get('/api/yo').expect(401);
  expect((await b.procesos()).length).toBe(pb.length);
});

it('empezar de nuevo descarta la copia, y una misma red no puede abrir copias sin fin', async () => {
  const v = await visita();
  const [antes] = await v.procesos();
  const { caducaEn } = await v.estado();
  await v.ser('Marta', true);
  expect(await e.prisma.proceso.count({ where: { id: antes.id } })).toBe(0);
  expect((await v.procesos()).length).toBeGreaterThan(8);
  expect((await v.estado()).caducaEn).toBe(caducaEn);
  for (let i = 0; i < 8; i++) await visita();
  await e.http().post('/api/demo').send({ token, personaje: 'Marta' }).expect(429);
}, 60_000);

it('la copia trae las fechas a hoy y no repite identificadores', () => {
  const [hoy, luego] = [new Date(), new Date(Date.now() + 400 * 86_400_000)];
  const [a, b] = [copiar('11111111-0000-4000-8000-000000000000', hoy), copiar('22222222-0000-4000-8000-000000000000', luego)];
  const plazo = (p: typeof a) => p.tablas.find(([m]) => m === 'Proceso')![1].map((f) => f.plazoFase).filter(Boolean).map((f) => Date.parse(f as string));
  expect(plazo(a).every((f) => f > hoy.getTime())).toBe(true);
  expect(plazo(b).every((f) => f > luego.getTime())).toBe(true);
  const ids = (p: typeof a) => new Set(p.tablas.flatMap(([, filas]) => filas.map((f) => f.id)));
  expect([...ids(a)].filter((x) => ids(b).has(x))).toEqual([]);
  expect(JSON.stringify(a)).not.toContain('@vidal.example');
});
