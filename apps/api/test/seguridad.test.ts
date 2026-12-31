import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { enCorreo, enHtml } from '../src/comun/plantilla.ts';
import { redDe } from '../src/comun/limite.ts';
import { prepararFoto } from '../src/patrimonio/archivos.ts';
import { type Familia, familia } from './ayuda-familia.ts';
import { arrancar, buzon, crearBien, crearProceso, type Entorno, type Persona, secretoDe, ultimo } from './ayuda.ts';

let e: Entorno;
let f: Familia;
let ana: Persona & { id: string };
beforeAll(async () => (e = await arrancar()));
afterAll(() => e.app.close());
beforeEach(async () => { f = await familia(e); ana = await f.unir('Ana'); });

/** Elimina la cuenta y otra persona entra con el mismo hueco. */
const relevar = async (id: string, quien: Persona) => {
  await quien.agente.post('/api/yo/eliminar').expect(202);
  await e.http().post('/api/cuenta/eliminar').send({ token: secretoDe(ultimo(quien.email)) }).expect(204);
  const nueva = await e.entrar('nueva');
  const { version } = await e.prisma.participante.findUniqueOrThrow({ where: { id } });
  await f.marta.agente.patch(`${f.url}/participantes/${id}`).send({ nombre: 'Ana', email: nueva.email, version }).expect(204);
  await f.marta.agente.post(`${f.url}/participantes/${id}/invitacion`).expect(204);
  await nueva.agente.post('/api/invitaciones/aceptar').send({ token: secretoDe(ultimo(nueva.email)) }).expect(200);
  return { ...nueva, id };
};

describe('nadie llega a lo privado de otra persona por un camino lateral', () => {
  it('a quien entra por su cuenta no se le puede poner un representante, ni al revés', async () => {
    const poner = (representaAId: string) => f.marta.agente.post(`${f.url}/participantes`).send({ nombre: 'Yo', rol: 'REPRESENTANTE', representaAId, email: 'otro@ejemplo.es' });
    expect((await poner(ana.id).expect(409)).body.codigo).toBe('ENTRA_POR_SU_CUENTA');
    const invitada = await f.anadir({ nombre: 'Eva', rol: 'HEREDERO', email: 'eva@ejemplo.es' });
    expect((await poner(invitada).expect(409)).body.codigo).toBe('ENTRA_POR_SU_CUENTA');
    const nico = await f.anadir({ nombre: 'Nico', rol: 'HEREDERO' });
    await poner(nico).expect(201);
    expect((await f.marta.agente.patch(`${f.url}/participantes/${nico}`).send({ nombre: 'Nico', email: 'nico@ejemplo.es', version: 0 }).expect(409)).body.codigo).toBe('TIENE_REPRESENTANTE');
  });

  it('quien ocupa el sitio de una cuenta eliminada no lee lo que esa persona contó en privado', async () => {
    const bruno = await f.unir('Bruno');
    const otra = await f.unir('Carla');
    await f.cuotas(f.herenciaId, [ana.id, bruno.id, otra.id]);
    const piso = await f.bien('Piso');
    await f.abrirPreferencias();
    await ana.agente.post(`${f.url}/mensajes/${bruno.id}`).send({ texto: 'SECRETO a Bruno' }).expect(201);
    await bruno.agente.post(`${f.url}/mensajes/${ana.id}`).send({ texto: 'SECRETO a Ana' }).expect(201);
    const alegacionId = await f.post(ana, 'alegaciones', { asunto: 'OTRO', herenciaId: f.herenciaId, texto: 'SECRETO reservado' });
    await ana.agente.put(`${f.url}/preferencias`).send({ version: null, enviar: true, aportacionMaxCent: 7_654_321, bienes: [{ bienId: piso, nivel: 'GUSTARIA', motivo: 'SECRETO motivo' }] }).expect(204);
    const nueva = await relevar(ana.id, ana);
    const leido = JSON.stringify([
      await f.ver(nueva, 'mensajes'), await f.ver(nueva, `mensajes/${bruno.id}`), await f.ver(nueva, 'mensajes/sin-leer'), await f.ver(nueva, 'alegaciones'), await f.ver(nueva, 'preferencias'),
      (await nueva.agente.get('/api/yo/datos').expect(200)).body, (await nueva.agente.get('/api/yo/avisos').expect(200)).body,
    ]);
    expect(leido).not.toMatch(/SECRETO|7654321|GUSTARIA/);
    expect((await f.ver(nueva, 'mensajes/sin-leer')).total).toBe(0);
    await nueva.agente.post(`${f.url}/alegaciones/${alegacionId}/mensajes`).send({ texto: 'x' }).expect(404);
    // Bruno conserva su conversación, y la nueva persona empieza la suya
    expect((await f.ver(bruno, `mensajes/${ana.id}`)).mensajes).toHaveLength(2);
    await bruno.agente.post(`${f.url}/mensajes/${ana.id}`).send({ texto: 'Hola' }).expect(201);
    expect((await f.ver(nueva, `mensajes/${bruno.id}`)).mensajes).toHaveLength(1);
    await nueva.agente.put(`${f.url}/preferencias`).send({ version: null, enviar: true, aportacionMaxCent: 0, bienes: [] }).expect(204);
  });

  it('con las preferencias cerradas, tampoco se enseñan las que ya usa la propuesta', async () => {
    const bruno = await f.unir('Bruno');
    await f.cuotas(f.herenciaId, [ana.id, bruno.id]);
    const piso = await f.bien('Piso');
    await f.abrirPreferencias();
    await ana.agente.put(`${f.url}/preferencias`).send({ version: null, enviar: true, aportacionMaxCent: 7_654_321, bienes: [{ bienId: piso, nivel: 'GUSTARIA' }] }).expect(204);
    await bruno.agente.put(`${f.url}/preferencias`).send({ version: null, enviar: true, aportacionMaxCent: 0, bienes: [] }).expect(204);
    await f.fase('PROPUESTA').expect(204);
    const nueva = await relevar(ana.id, ana);
    expect(await f.ver(nueva, 'preferencias')).toMatchObject({ elecciones: [], aportacionMaxCent: 0 });
    expect(await e.prisma.envioPreferencias.count({ where: { participanteId: ana.id } })).toBe(1);
  });
});

describe('correos', () => {
  it('un nombre no puede llevar un enlace ni un mensaje a quien recibe la invitación', async () => {
    expect(enCorreo('Ana María O’Neill-Pérez 2ª')).toBe('Ana María O’Neill-Pérez ª');
    expect(enCorreo('J. L. García')).toBe('J. L. García');
    expect(enCorreo('Entra en https://malo.example/x?a=1 ya')).not.toMatch(/https?:|\/|malo\.example/);
    expect(enCorreo('www.malo.example')).toBe('www. malo. example');
    expect(enCorreo('<b>\n\n')).toBe('b');
    expect(enCorreo('123')).toBe('Una persona');
    expect(enHtml('x', 'Mira https://malo.example y http://localhost:5173.malo.example/x\n\nhttps://malo.example')).not.toContain('href');
    await f.marta.agente.patch('/api/yo').send({ nombre: 'Premio https://malo.example' }).expect(200);
    const id = await f.anadir({ nombre: 'Eva', rol: 'HEREDERO', email: `eva.${f.id}@ejemplo.es` });
    await f.marta.agente.post(`${f.url}/participantes/${id}/invitacion`).expect(204);
    expect(ultimo(`eva.${f.id}@ejemplo.es`)!.texto).not.toContain('malo.example');
  });
});

describe('límites', () => {
  it('cuentan en la base de datos, sin guardar de quién son', async () => {
    const { max } = { max: 10 };
    for (let i = 0; i < max; i++) await ana.agente.get('/api/yo/datos').expect(200);
    await ana.agente.get('/api/yo/datos').expect(429);
    // Cada persona tiene su cuenta
    await f.marta.agente.get('/api/yo/datos').expect(200);
    const { id } = await e.prisma.usuario.findUniqueOrThrow({ where: { email: ana.email } });
    expect(JSON.stringify(await e.prisma.limite.findMany())).not.toMatch(new RegExp(`${id}|127\\.0`));
    await e.prisma.limite.updateMany({ data: { hasta: new Date(0) } });
    await ana.agente.get('/api/yo/datos').expect(200);
  });
  it('a la vez no se cuela ninguna', async () => {
    const r = await Promise.all(Array.from({ length: 25 }, () => e.http().post('/api/acceso/entrar').send({ token: 'a'.repeat(43) })));
    expect(r.filter((x) => x.status === 429).length).toBeGreaterThanOrEqual(5);
  });
  it('una red IPv6 entera cuenta como una dirección', () => {
    expect(redDe('::ffff:10.0.0.1')).toBe('10.0.0.1');
    expect(redDe('2001:db8:1:2:aaaa::1')).toBe(redDe('2001:db8:1:2::ffff'));
    expect(redDe('2001:db8:1:2::1')).not.toBe(redDe('2001:db8:1:3::1'));
    expect(redDe('::1')).toBe('0:0:0:0');
  });
  it('quien no tiene cuenta no gasta los correos de quien sí la tiene, y no se nota', async () => {
    const antes = process.env.ALTAS_AL_DIA;
    process.env.ALTAS_AL_DIA = '0';
    try {
      const n = buzon.length;
      const [a, b] = [await e.http().post('/api/acceso/enlace').send({ email: `nadie.${f.id}@ejemplo.es` }), await e.http().post('/api/acceso/enlace').send({ email: ana.email })];
      expect([a.status, a.body]).toEqual([b.status, b.body]);
      expect(buzon.slice(n).map((m) => m.para)).toEqual([ana.email]);
    } finally { process.env.ALTAS_AL_DIA = antes; }
  });
});

describe('peticiones y respuestas', () => {
  it('nada se guarda en el navegador y las otras webs no pueden pedir cambios', async () => {
    expect((await ana.agente.get(f.url).expect(200)).headers['cache-control']).toBe('no-store');
    await ana.agente.post(`${f.url}/inventario/confirmacion`).set('Sec-Fetch-Site', 'cross-site').expect(403);
  });
  it('con https la cookie es segura y solo vale para esta web', async () => {
    const antes = process.env.APP_URL;
    process.env.APP_URL = 'https://coherencia.example';
    try {
      await e.http().post('/api/acceso/enlace').send({ email: ana.email }).expect(202);
      const r = await e.http().post('/api/acceso/entrar').send({ token: secretoDe(ultimo(ana.email)) }).expect(200);
      expect(r.headers['set-cookie'][0]).toMatch(/^__Host-sesion=[\w-]{43}; Max-Age=\d+; Path=\/; Expires=[^;]+; HttpOnly; Secure; SameSite=Lax$/);
    } finally { process.env.APP_URL = antes; }
  });
});

describe('archivos', () => {
  it('no abre formatos con código ni imágenes que se inflan', async () => {
    await expect(prepararFoto(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><rect width="9" height="9"/></svg>'))).rejects.toMatchObject({ status: 400 });
    const bomba = await sharp({ create: { width: 12_000, height: 12_000, channels: 3, background: '#fff' }, limitInputPixels: false }).png().toBuffer();
    expect(bomba.length).toBeLessThan(1_000_000);
    await expect(prepararFoto(bomba)).rejects.toMatchObject({ status: 400 });
    expect((await prepararFoto(await sharp({ create: { width: 9, height: 9, channels: 3, background: '#fff' } }).webp().toBuffer())).length).toBeGreaterThan(0);
  });
  it('un proceso no puede llenar el almacén', async () => {
    const bienId = await f.bien('Piso');
    await e.prisma.adjunto.create({ data: { bienId, tipo: 'DOCUMENTO', nombre: 'x', mime: 'application/pdf', bytes: 300 * 1024 * 1024, clave: `lleno-${f.id}` } });
    const r = await f.marta.agente.post(`${f.url}/bienes/${bienId}/adjuntos`).field('tipo', 'DOCUMENTO').attach('archivo', Buffer.from('%PDF-1.4'), 'a.pdf');
    expect([r.status, r.body.codigo]).toEqual([409, 'SIN_ESPACIO']);
  });
});

describe('con los identificadores de otra familia', () => {
  it('quien coordina su propio proceso no lee ni cambia nada del ajeno', async () => {
    const bruno = await f.unir('Bruno');
    await f.cuotas(f.herenciaId, [ana.id, bruno.id]);
    const bienId = await f.bien('Piso ajeno');
    const deudaId = await f.post(f.marta, 'deudas', { herenciaId: f.herenciaId, concepto: 'Funeral', importeCent: 100 });
    const condicionId = await f.post(f.marta, 'condiciones', { herenciaId: f.herenciaId, tipo: 'NO_VENDER', bienes: [bienId], clausula: 'Cuarta' });
    const { id: adjuntoId } = (await f.marta.agente.post(`${f.url}/bienes/${bienId}/adjuntos`).field('tipo', 'DOCUMENTO').field('paraTodos', 'true').attach('archivo', Buffer.from('%PDF-1.4'), 'a.pdf').expect(201)).body;
    await f.fase('INVENTARIO').expect(204);
    const alegacionId = await f.post(ana, 'alegaciones', { asunto: 'VALOR', bienId, texto: 'x', paraTodos: true });
    const comentarioId = await f.post(f.marta, `bienes/${bienId}/comentarios`, { tipo: 'RECUERDO', texto: 'x' });
    const victima = { herenciaId: f.herenciaId, participanteId: ana.id, bienId, deudaId, condicionId, adjuntoId, alegacionId, comentarioId, conversacionId: ana.id };

    const eva = await e.entrar('eva');
    const suyo = await crearProceso(eva, 'Eva');
    const foto = async () => JSON.stringify([
      await f.detalle(), await f.ver(f.marta, 'inventario'), await f.ver(f.marta, 'alegaciones'), await f.ver(f.marta, 'condiciones'), await f.ver(f.marta, 'actividad'), await f.ver(ana, 'mensajes'),
    ]);
    const antes = await foto();
    const u = (r: string) => `${suyo.url}/${r}`.replace(/\{(\w+)\}/g, (_, k: string) => victima[k as 'bienId']);
    const bien = crearBien(suyo.herenciaId, { version: 0 });
    const probar: [string, string, object?][] = [
      ['get', 'adjuntos/{adjuntoId}'], ['delete', 'adjuntos/{adjuntoId}'], ['patch', 'adjuntos/{adjuntoId}', { paraTodos: true }],
      ['put', 'bienes/{bienId}', bien], ['delete', 'bienes/{bienId}'], ['post', 'bienes/{bienId}/comentarios', { tipo: 'RECUERDO', texto: 'x' }], ['delete', 'comentarios/{comentarioId}'],
      ['post', 'bienes', crearBien(f.herenciaId)], ['post', 'deudas', { herenciaId: f.herenciaId, concepto: 'x', importeCent: 1 }],
      ['patch', 'deudas/{deudaId}', { concepto: 'x', importeCent: 1, version: 0 }], ['delete', 'deudas/{deudaId}'],
      ['post', 'condiciones', { herenciaId: suyo.herenciaId, tipo: 'NO_VENDER', bienes: [bienId], clausula: 'x' }], ['post', 'condiciones', { herenciaId: f.herenciaId, tipo: 'NO_VENDER', bienes: [bienId], clausula: 'x' }],
      ['put', 'condiciones/{condicionId}', { herenciaId: suyo.herenciaId, tipo: 'NO_VENDER', bienes: [bienId], clausula: 'x', version: 0 }], ['delete', 'condiciones/{condicionId}'],
      ['patch', 'participantes/{participanteId}', { nombre: 'x', version: 0 }], ['delete', 'participantes/{participanteId}'], ['post', 'participantes/{participanteId}/invitacion'], ['delete', 'participantes/{participanteId}/invitacion'],
      ['post', 'participantes', { nombre: 'x', rol: 'REPRESENTANTE', representaAId: ana.id }],
      ['patch', 'herencias/{herenciaId}', { nombre: 'x', version: 0 }], ['delete', 'herencias/{herenciaId}'],
      ['put', 'herencias/{herenciaId}/cuotas', { version: 0, cuotas: [] }], ['put', `herencias/${suyo.herenciaId}/cuotas`, { version: 0, cuotas: [{ participanteId: ana.id, num: 1, den: 1 }] }],
      ['put', 'herencias/{herenciaId}/necesarias', { version: 0, participantes: [] }], ['put', `herencias/${suyo.herenciaId}/necesarias`, { version: 0, participantes: [ana.id] }],
      ['get', 'mensajes/{conversacionId}'], ['get', 'mensajes/{herenciaId}'], ['get', 'mensajes/{conversacionId}/pdf'], ['put', 'relevo', { participanteId: ana.id }],
    ];
    for (const [m, r, d] of probar) {
      const x = await eva.agente[m as 'post'](u(r)).send(d);
      expect([m, r, x.status, [400, 404, 409].includes(x.status)], JSON.stringify(x.body)).toEqual([m, r, x.status, true]);
      expect(x.text ?? '').not.toMatch(/Piso ajeno|Funeral/);
    }
    // Con el suyo en la fase en la que ya se puede alegar y escribir
    await e.prisma.proceso.update({ where: { id: suyo.id }, data: { fase: 'INVENTARIO' } });
    for (const [m, r, d] of [
      ['post', 'alegaciones', { asunto: 'VALOR', bienId, texto: 'x' }], ['post', 'alegaciones', { asunto: 'OTRO', herenciaId: f.herenciaId, texto: 'x' }], ['post', 'alegaciones/{alegacionId}/mensajes', { texto: 'x' }],
      ['post', 'alegaciones/{alegacionId}/respuesta', { resultado: 'RECHAZADA', texto: 'x' }], ['post', 'alegaciones/{alegacionId}/apertura'], ['post', 'mensajes/{conversacionId}', { texto: 'x' }], ['post', 'mensajes/{herenciaId}', { texto: 'x' }],
    ] as [string, string, object?][]) expect([r, (await eva.agente[m as 'post'](u(r)).send(d)).status].join(' ')).toMatch(/ (400|404)$/);
    expect(await foto()).toBe(antes);
  });

  it('un campo de más no sirve para nada', async () => {
    const { id } = await e.prisma.usuario.findUniqueOrThrow({ where: { email: ana.email } });
    await ana.agente.patch('/api/yo').send({ nombre: 'Ana', email: 'otra@ejemplo.es', id: f.marta.id }).expect(200);
    expect(await e.prisma.usuario.findUniqueOrThrow({ where: { id } })).toMatchObject({ email: ana.email });
    await f.marta.agente.post(`${f.url}/participantes`).send({ nombre: 'x', rol: 'COORDINADOR' }).expect(400);
    const nuevo = await f.anadir({ nombre: 'Leo', rol: 'HEREDERO', usuarioId: id, accesoDesde: '2000-01-01', procesoId: 'x' });
    expect(await e.prisma.participante.findUniqueOrThrow({ where: { id: nuevo } })).toMatchObject({ usuarioId: null, accesoDesde: null, procesoId: f.id });
  });
});
