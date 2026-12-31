import request from 'supertest';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { LimiteService } from '../src/comun/limite.ts';
import { huella } from '../src/comun/secretos.ts';
import { arrancar, buzon, type Entorno, ultimo } from './ayuda.ts';

const DESTINO = 'contacto@ejemplo.es';
const datos = { motivo: 'CONSULTA', nombre: 'Rosa', email: 'rosa.contacto@ejemplo.es', mensaje: 'Una duda' };
let e: Entorno;
beforeAll(async () => { process.env.CONTACTO = DESTINO; e = await arrancar(); });
beforeEach(() => e.prisma.limite.deleteMany());
afterAll(async () => { await e.app.close(); delete process.env.CONTACTO; });
const escribir = (d: object, http = e.http()) => http.post('/api/contacto').send({ ...datos, ...d });

it('el mensaje llega al responsable, que puede responder, y la respuesta no enseña su correo', async () => {
  const r = await escribir({ nombre: 'Rosa\nCorreo: otra' }).expect(204);
  expect(JSON.stringify([r.headers, r.body, r.text])).not.toContain(DESTINO);
  expect(ultimo(DESTINO)).toMatchObject({ para: DESTINO, responderA: datos.email, asunto: 'Consulta · Coherencia' });
  expect(ultimo(DESTINO)!.texto).toContain('Nombre: Rosa Correo: otra\n');
  expect(ultimo(datos.email)).toBeUndefined();
});

it('solo una consulta necesita mensaje, y no se admiten otros destinos ni textos enormes', async () => {
  await escribir({ motivo: 'INVITACION', mensaje: undefined }).expect(204);
  await escribir({ mensaje: ' ' }).expect(400);
  await escribir({ mensaje: 'x'.repeat(2001) }).expect(400);
  await escribir({ email: 'a@ejemplo.es, b@ejemplo.es' }).expect(400);
  await escribir({ para: 'otro@ejemplo.es' }).expect((r) => expect(r.status).toBeLessThan(500));
  expect(buzon.some((m) => m.para === 'otro@ejemplo.es')).toBe(false);
});

it('como máximo cinco por red y hora, y cincuenta al día entre todos', async () => {
  for (let i = 0; i < 5; i++) await escribir({}).expect(204);
  await escribir({}).expect(429);
  await e.prisma.limite.deleteMany();
  const limites = e.app.get(LimiteService);
  for (let i = 0; i < 50; i++) await limites.cabe('contacto', 'todos', 50, 60);
  const antes = buzon.length;
  await escribir({}).expect(429);
  expect(buzon.length).toBe(antes);
});

it('sin destino configurado dice que no se ha enviado', async () => {
  process.env.CONTACTO = '';
  await escribir({}).expect(503);
  process.env.CONTACTO = DESTINO;
});

it('también se puede escribir desde una demo', async () => {
  const token = 'y'.repeat(43);
  await e.prisma.enlaceDemo.create({ data: { nota: 'Pruebas', secreto: token, hash: huella(token), caducaEn: new Date(Date.now() + 3_600_000) } });
  const visita = request.agent(e.app.getHttpServer());
  await visita.post('/api/demo').send({ token, personaje: 'Marta' }).expect(204);
  const antes = buzon.length;
  await visita.post('/api/contacto').send(datos).expect(204);
  expect(buzon.length).toBe(antes + 1);
});
