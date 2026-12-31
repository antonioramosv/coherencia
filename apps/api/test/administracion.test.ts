import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { usarEnlaceDemo } from '../src/acceso/demo.ts';
import { documento } from '../src/app.ts';
import { arrancar, buzon, crearProceso, type Entorno, type Persona, secretoDe, ultimo } from './ayuda.ts';

const ADMIN = 'administra@ejemplo.es';
const api = '/api/admin';
let e: Entorno;
let admin: Persona;
const antes = { ...process.env };
beforeAll(async () => {
  Object.assign(process.env, { REGISTRO: '', ADMINISTRADORES: ` ${ADMIN.toUpperCase()}, otra.admin@ejemplo.es`, CONTACTO: 'contacto@ejemplo.es' });
  e = await arrancar();
  admin = await entrar(ADMIN);
  await abrir(admin);
});
afterAll(async () => {
  await e.app.close();
  process.env = antes;
});
beforeEach(async () => void (await Promise.all([e.prisma.limite.deleteMany(), e.prisma.enlaceAcceso.deleteMany()])));

const pedir = (email: string) => e.http().post('/api/acceso/enlace').send({ email }).expect(202);
const entrar = async (email: string) => { await pedir(email); return e.conEnlace(email); };
const abrir = async (p: Persona) => {
  await p.agente.post(`${api}/confirmacion`).expect(202);
  await p.agente.post(`${api}/abrir`).send({ token: secretoDe(ultimo(p.email)) }).expect(204);
};
const autorizar = (emails: string[], avisar = false) => admin.agente.post(`${api}/invitaciones`).send({ emails, avisar });
const nueva = async (email: string) => { await autorizar([email]).expect(201); return entrar(email); };
const cuenta = async (email: string) => (await admin.agente.get(`${api}/cuentas`).expect(200)).body.find((x: { email: string }) => x.email === email);
const invitaciones = async () => (await admin.agente.get(`${api}/invitaciones`).expect(200)).body;
const registro = async () => (await admin.agente.get(`${api}/registro`).expect(200)).body as { accion: string; actor: string; sobre: string | null; haySobre: boolean }[];

describe('registro solo por invitación', () => {
  it('a quien no tiene permiso no le llega un enlace, sino cómo pedirlo, y una sola vez', async () => {
    const [a, b] = [await pedir('nadie.reg@ejemplo.es'), await pedir(ADMIN)];
    expect([a.status, a.body]).toEqual([b.status, b.body]);
    await pedir('nadie.reg@ejemplo.es');
    const suyos = buzon.filter((m) => m.para === 'nadie.reg@ejemplo.es');
    expect(suyos).toHaveLength(1);
    expect(suyos[0]).toMatchObject({ responderA: 'contacto@ejemplo.es' });
    expect(suyos[0].texto).toContain('contacto@ejemplo.es');
    expect(suyos[0].texto).not.toContain('#');
    // Autorizado después, entra sin esperar
    await nueva('nadie.reg@ejemplo.es');
  });

  it('el correo autorizado crea su cuenta y el permiso se gasta', async () => {
    const { body } = await autorizar(['Con.Permiso@ejemplo.es', 'con.permiso@ejemplo.es', ADMIN]).expect(201);
    expect(body).toEqual({ nuevos: 1, repetidos: 1 });
    expect(ultimo('con.permiso@ejemplo.es')).toBeUndefined();
    expect((await invitaciones()).autorizados.map((x: { email: string }) => x.email)).toContain('con.permiso@ejemplo.es');
    await entrar('con.permiso@ejemplo.es');
    expect((await invitaciones()).autorizados.map((x: { email: string }) => x.email)).not.toContain('con.permiso@ejemplo.es');
    // El registro la sigue nombrando
    expect((await registro()).find((x) => x.sobre === 'con.permiso@ejemplo.es')).toMatchObject({ accion: 'CORREO_AUTORIZADO', actor: ADMIN });
  });

  it('retirar el permiso anula también el enlace ya enviado', async () => {
    await autorizar(['retirada@ejemplo.es'], true).expect(201);
    expect(ultimo('retirada@ejemplo.es')!.texto).toContain('/registro');
    await pedir('retirada@ejemplo.es');
    const token = secretoDe(ultimo('retirada@ejemplo.es'));
    const { id } = (await invitaciones()).autorizados.find((x: { email: string }) => x.email === 'retirada@ejemplo.es');
    await admin.agente.post(`${api}/invitaciones/${id}/correo`).expect(409);
    await admin.agente.delete(`${api}/invitaciones/${id}`).expect(204);
    await e.http().post('/api/acceso/entrar').send({ token }).expect(410);
    expect((await registro())[0]).toMatchObject({ accion: 'CORREO_RETIRADO', sobre: null, haySobre: true });
  });

  it('crea una herencia e invita a sus participantes, que se registran por la invitación o entrando directamente', async () => {
    const rosa = await nueva('rosa.reg@ejemplo.es');
    const p = await crearProceso(rosa, 'Rosa');
    const ids: string[] = [];
    for (const n of ['ivan', 'lara', 'saul']) {
      ids.push(await p.anadir({ nombre: n, rol: 'HEREDERO', email: `${n}.reg@ejemplo.es` }));
      // Sin invitación enviada todavía no puede
      await pedir(`${n}.reg@ejemplo.es`);
      expect(secretoDe(ultimo(`${n}.reg@ejemplo.es`))).toBe('no hay enlace');
      await rosa.agente.post(`${p.url}/participantes/${ids.at(-1)}/invitacion`).expect(204);
    }
    const suyas = () => invitaciones().then((x) => x.deHerencias.map((y: { email: string }) => y.email).filter((y: string) => y.endsWith('.reg@ejemplo.es')));
    expect(await suyas()).toEqual(expect.arrayContaining(['ivan.reg@ejemplo.es', 'lara.reg@ejemplo.es']));
    await e.http().post('/api/invitaciones/enlace').send({ token: secretoDe(ultimo('ivan.reg@ejemplo.es')) }).expect(202);
    expect((await e.conEnlace('ivan.reg@ejemplo.es')).procesoId).toBe(p.id);
    const invitacion = secretoDe(ultimo('lara.reg@ejemplo.es'));
    const lara = await entrar('lara.reg@ejemplo.es');
    await lara.agente.post('/api/invitaciones/aceptar').send({ token: invitacion }).expect(200);
    // Anulada la invitación, deja de poder registrarse
    await rosa.agente.delete(`${p.url}/participantes/${ids[2]}/invitacion`).expect(204);
    await pedir('saul.reg@ejemplo.es');
    expect(ultimo('saul.reg@ejemplo.es')!.asunto).toBe('Te han invitado a Coherencia');
    expect(await suyas()).toEqual([]);
    expect(await cuenta('rosa.reg@ejemplo.es')).toMatchObject({ coordina: 1, participa: 0 });
    expect(await cuenta('ivan.reg@ejemplo.es')).toMatchObject({ coordina: 0, participa: 1, creaHerencias: true });
  });
});

describe('quién puede usar el panel', () => {
  it('todas las rutas: 401 sin sesión, 404 a los demás y 403 sin confirmar', async () => {
    const otra = await nueva('curiosa@ejemplo.es');
    const sinConfirmar = await entrar(ADMIN);
    const rutas = Object.entries(documento(e.app).paths).filter(([r]) => r.startsWith(api)).flatMap(([r, ms]) => Object.keys(ms).map((m) => ({ m: m as 'get', r })));
    expect(rutas.length).toBeGreaterThanOrEqual(10);
    for (const { m, r } of rutas) {
      const url = r.replace('{id}', '00000000-0000-4000-8000-000000000000');
      expect([r, (await e.http()[m](url).send({})).status]).toEqual([r, 401]);
      expect([r, (await otra.agente[m](url).send({})).status]).toEqual([r, 404]);
      expect([r, (await otra.agente[m](url.replace('admin', 'ADMIN')).send({})).status]).toEqual([r, 404]);
      if (!/confirmacion|abrir/.test(r)) expect([r, (await sinConfirmar.agente[m](url).send({})).body.codigo]).toEqual([r, 'CONFIRMAR']);
    }
    expect((await otra.agente.get('/api/yo')).body).toMatchObject({ administra: false });
    expect((await sinConfirmar.agente.get('/api/yo')).body).toMatchObject({ administra: true });
  });

  it('el enlace de otra administradora no sirve, y el permiso caduca', async () => {
    const otra = await entrar('otra.admin@ejemplo.es');
    await otra.agente.post(`${api}/confirmacion`).expect(202);
    const token = secretoDe(ultimo('otra.admin@ejemplo.es'));
    const mia = await entrar(ADMIN);
    await mia.agente.post(`${api}/abrir`).send({ token }).expect(403);
    await otra.agente.post(`${api}/abrir`).send({ token }).expect(204);
    await otra.agente.post(`${api}/abrir`).send({ token }).expect(410);
    await otra.agente.get(`${api}/cuentas`).expect(200);
    await e.prisma.sesion.updateMany({ where: { usuario: { email: 'otra.admin@ejemplo.es' } }, data: { adminHasta: new Date(Date.now() - 1) } });
    await otra.agente.get(`${api}/cuentas`).expect(403);
    await otra.agente.post('/api/yo/correo').send({ email: 'x.admin@ejemplo.es' }).expect(409);
  });
});

describe('enlaces a la demo', () => {
  const enlaces = async () => (await admin.agente.get(`${api}/demo`).expect(200)).body as { id: string; nota: string; url: string; usos: number }[];
  it('sirven varias veces hasta que caducan o se anulan', async () => {
    await admin.agente.post(`${api}/demo`).send({ nota: ' ' }).expect(400);
    await admin.agente.post(`${api}/demo`).send({ nota: 'Jurado' }).expect(204);
    const [x] = await enlaces();
    const token = x.url.split('/demo#')[1];
    expect(token).toMatch(/^[\w-]{43}$/);
    expect(await usarEnlaceDemo(e.prisma, token)).toBe(true);
    expect(await usarEnlaceDemo(e.prisma, token)).toBe(true);
    expect(await usarEnlaceDemo(e.prisma, 'a'.repeat(43))).toBe(false);
    expect((await enlaces())[0]).toMatchObject({ nota: 'Jurado', usos: 2 });
    expect((await registro())[0]).toMatchObject({ accion: 'DEMO_CREADA', sobre: 'Jurado' });
    const [fila] = await e.prisma.$queryRaw<{ secreto: string; nota: string }[]>`SELECT secreto, nota FROM enlace_demo`;
    expect(JSON.stringify(fila)).not.toMatch(new RegExp(`${token}|Jurado`));
    await e.prisma.enlaceDemo.update({ where: { id: x.id }, data: { caducaEn: new Date(Date.now() - 1) } });
    expect(await usarEnlaceDemo(e.prisma, token)).toBe(false);
    await e.prisma.enlaceDemo.update({ where: { id: x.id }, data: { caducaEn: new Date(Date.now() + 60_000) } });
    await admin.agente.delete(`${api}/demo/${x.id}`).expect(204);
    expect(await usarEnlaceDemo(e.prisma, token)).toBe(false);
    expect(await enlaces()).toEqual([]);
  });

  it('los personajes de una demo no salen en el panel, y a quien inviten no se puede registrar', async () => {
    await admin.agente.post(`${api}/demo`).send({ nota: 'Visita' }).expect(204);
    const [x] = await enlaces();
    const visita = request.agent(e.app.getHttpServer());
    await visita.post('/api/demo').send({ token: x.url.split('#')[1], personaje: 'Marta' }).expect(204);
    const p = ((await visita.get('/api/procesos').expect(200)).body as { id: string; fase: string }[]).find((q) => q.fase === 'BORRADOR')!;
    const { body } = await visita.post(`/api/procesos/${p.id}/participantes`).send({ nombre: 'Diego', email: 'desde.demo@ejemplo.es', rol: 'HEREDERO' }).expect(201);
    await visita.post(`/api/procesos/${p.id}/participantes/${body.id}/invitacion`).send({}).expect((r) => expect(r.status).toBeLessThan(300));
    expect(await e.prisma.invitacion.count({ where: { email: 'desde.demo@ejemplo.es' } })).toBe(1);
    expect(JSON.stringify([(await admin.agente.get(`${api}/cuentas`).expect(200)).body, await invitaciones()])).not.toMatch(/vidal\.example|desde\.demo/);
    await pedir('desde.demo@ejemplo.es');
    expect(ultimo('desde.demo@ejemplo.es')!.texto).not.toContain('#');
  });
});

describe('cuentas', () => {
  it('suspender cierra las sesiones e impide entrar, también con un enlace anterior', async () => {
    const luz = await nueva('luz@ejemplo.es');
    await pedir(luz.email);
    const token = secretoDe(ultimo(luz.email));
    const { id } = await cuenta(luz.email);
    await admin.agente.patch(`${api}/cuentas/${id}`).send({ suspendida: true }).expect(204);
    expect(ultimo(luz.email)!.asunto).toBe('Tu cuenta está suspendida');
    await luz.agente.get('/api/yo').expect(401);
    await e.http().post('/api/acceso/entrar').send({ token }).expect(410);
    await pedir(luz.email);
    expect(secretoDe(ultimo(luz.email))).toBe('no hay enlace');
    await admin.agente.patch(`${api}/cuentas/${id}`).send({ suspendida: false }).expect(204);
    await e.prisma.enlaceAcceso.deleteMany({ where: { email: luz.email } });
    await entrar(luz.email);
    expect((await registro()).slice(0, 2).map((x) => x.accion)).toEqual(['CUENTA_REACTIVADA', 'CUENTA_SUSPENDIDA']);
  });

  it('retira el permiso de crear herencias y cierra sesiones', async () => {
    const eva = await nueva('eva.adm@ejemplo.es');
    const { id } = await cuenta(eva.email);
    await admin.agente.patch(`${api}/cuentas/${id}`).send({ creaHerencias: false }).expect(204);
    expect((await eva.agente.post('/api/procesos').send({ nombre: 'x', miNombre: 'Eva', herencia: { nombre: 'x', fallecidoNombre: 'x', territorio: 'GALICIA' } }).expect(403)).body.codigo).toBe('NO_CREA');
    await admin.agente.delete(`${api}/cuentas/${id}/sesiones`).expect(204);
    await eva.agente.get('/api/yo').expect(401);
  });

  it('eliminar no deja sin coordinación una herencia compartida, y sin compartir la borra', async () => {
    const compartida = await cuenta('rosa.reg@ejemplo.es');
    expect((await admin.agente.delete(`${api}/cuentas/${compartida.id}`).expect(409)).body.codigo).toBe('COORDINAS');
    const sola = await nueva('sola@ejemplo.es');
    const p = await crearProceso(sola, 'Sola');
    const { id } = await cuenta(sola.email);
    await admin.agente.delete(`${api}/cuentas/${id}`).expect(204);
    expect(await e.prisma.proceso.count({ where: { id: p.id } })).toBe(0);
    expect(ultimo(sola.email)!.asunto).toBe('Tu cuenta se ha eliminado');
    expect((await registro())[0]).toMatchObject({ accion: 'CUENTA_ELIMINADA', sobre: null });
    await pedir(sola.email);
    expect(secretoDe(ultimo(sola.email))).toBe('no hay enlace');
  });

  it('no puede tocar una cuenta de administración', async () => {
    const { id } = await cuenta(ADMIN);
    await admin.agente.patch(`${api}/cuentas/${id}`).send({ suspendida: true }).expect(409);
    await admin.agente.delete(`${api}/cuentas/${id}`).expect(409);
    await admin.agente.delete(`${api}/cuentas/${id}/sesiones`).expect(409);
  });

  it('no enseña nada del contenido de las herencias, y el registro no se puede cambiar', async () => {
    const todo = JSON.stringify([(await admin.agente.get(`${api}/cuentas`)).body, await invitaciones(), await registro()]);
    expect(todo).not.toMatch(/Familia Vidal|Herencia de|Rosa Vidal/);
    await expect(e.prisma.registroAdmin.deleteMany()).rejects.toThrow();
    await expect(e.prisma.registroAdmin.updateMany({ data: { accion: 'PANEL_ABIERTO' } })).rejects.toThrow();
  });
});
