import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { huella } from '../src/comun/secretos.ts';
import { arrancar, buzon, type Entorno, secretoDe, ultimo } from './ayuda.ts';

let e: Entorno;
beforeAll(async () => (e = await arrancar()));
afterAll(() => e.app.close());
beforeEach(async () => void (await e.prisma.limite.deleteMany()));
const pedir = (email: string) => e.http().post('/api/acceso/enlace').send({ email });
const entrar = (token: string) => e.http().post('/api/acceso/entrar').send({ token });

describe('acceso por correo', () => {
  it('responde igual exista o no la cuenta', async () => {
    const { email } = await e.entrar('ana');
    const [a, b] = [await pedir(email), await pedir('nadie@ejemplo.es')];
    expect([a.status, a.body]).toEqual([b.status, b.body]);
  });

  it('no crea la cuenta hasta que se usa el enlace, ni guarda el secreto', async () => {
    await pedir('nueva@ejemplo.es');
    expect(await e.prisma.usuario.count({ where: { email: 'nueva@ejemplo.es' } })).toBe(0);
    const secreto = secretoDe(ultimo('nueva@ejemplo.es'));
    const fila = await e.prisma.enlaceAcceso.findFirstOrThrow({ where: { email: 'nueva@ejemplo.es' } });
    expect(JSON.stringify(fila)).not.toContain(secreto);
    expect(fila.caducaEn.getTime() - fila.creadoEn.getTime()).toBeLessThanOrEqual(15 * 60_000 + 1000);
  });

  it('el enlace sirve una sola vez, también con dos usos simultáneos', async () => {
    await pedir('luis@ejemplo.es');
    const token = secretoDe(ultimo('luis@ejemplo.es'));
    const estados = (await Promise.all([entrar(token), entrar(token), entrar(token)])).map((r) => r.status).sort();
    expect(estados).toEqual([200, 410, 410]);
  });

  it('caduca', async () => {
    await pedir('tarde@ejemplo.es');
    const token = secretoDe(ultimo('tarde@ejemplo.es'));
    await e.prisma.enlaceAcceso.update({ where: { hash: huella(token) }, data: { caducaEn: new Date(Date.now() - 1) } });
    await entrar(token).expect(410);
  });

  it('limita los correos a una misma dirección sin que se note', async () => {
    const r = [];
    for (let i = 0; i < 5; i++) r.push((await pedir('Mucho@Ejemplo.es ')).status);
    expect(r).toEqual([202, 202, 202, 202, 202]);
    expect(buzon.filter((m) => m.para === 'mucho@ejemplo.es')).toHaveLength(3);
  });

  it('la sesión va en una cookie que el navegador no expone, y salir la anula', async () => {
    await pedir('eva@ejemplo.es');
    const r = await entrar(secretoDe(ultimo('eva@ejemplo.es')));
    const cookie = r.headers['set-cookie'][0] as string;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    const con = cookie.split(';')[0];
    expect((await e.http().get('/api/yo').set('Cookie', con).expect(200)).body.email).toBe('eva@ejemplo.es');
    await e.http().post('/api/acceso/salir').set('Cookie', con).expect(204);
    await e.http().get('/api/yo').set('Cookie', con).expect(401);
  });

  it('rechaza cambios pedidos desde otra web', async () => {
    await pedir('x@ejemplo.es').set('Origin', 'https://otra.example').expect(403);
  });

  it('limita los intentos desde una misma IP', async () => {
    let r;
    for (let i = 0; i < 25; i++) r = await entrar('a'.repeat(43));
    expect(r!.status).toBe(429);
  });
});
