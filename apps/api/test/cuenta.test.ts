import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { nombreDispositivo } from '../src/acceso/dispositivo.ts';
import { huella } from '../src/comun/secretos.ts';
import { Almacen } from '../src/patrimonio/almacen.ts';
import { familia } from './ayuda-familia.ts';
import { arrancar, buzon, crearProceso, type Entorno, type Persona, secretoDe, ultimo } from './ayuda.ts';

let e: Entorno;
beforeAll(async () => (e = await arrancar()));
afterAll(() => e.app.close());
beforeEach(async () => void (await e.prisma.limite.deleteMany()));

const api = '/api';
const publica = (ruta: string, token: string) => e.http().post(`${api}/cuenta/${ruta}`).send({ token });
const confirmar = (p: Persona, token: string) => p.agente.post(`${api}/cuenta/correo`).send({ token });
const enlace = (para: string, ruta: string) => secretoDe(buzon.filter((m) => m.para === para && m.texto.includes(`/cuenta/${ruta}#`)).at(-1));
const usuario = (email: string) => e.prisma.usuario.findUnique({ where: { email } });
const eliminar = async (p: Persona) => {
  await p.agente.post(`${api}/yo/eliminar`).expect(202);
  await publica('eliminar', enlace(p.email, 'eliminar')).expect(204);
};
let n = 0;
const nuevoCorreo = () => `nuevo${++n}.${Date.now()}@ejemplo.es`;

describe('sesiones', () => {
  it('se mantiene con el uso, y en un dispositivo compartido no', async () => {
    const { email } = await e.entrar('ana');
    const abrir = async (recordar?: boolean) => {
      await e.http().post(`${api}/acceso/enlace`).send({ email }).expect(202);
      const r = await e.http().post(`${api}/acceso/entrar`).send({ token: secretoDe(ultimo(email)), recordar }).expect(200);
      return r.headers['set-cookie'][0] as string;
    };
    const envejecer = async (cookie: string) => {
      const hash = huella(cookie.split(';')[0].split('=')[1]);
      const caducaEn = new Date(Date.now() + 60_000);
      await e.prisma.sesion.update({ where: { hash }, data: { usadaEn: new Date(Date.now() - 2 * 3_600_000), caducaEn } });
      const r = await e.http().get(`${api}/yo`).set('Cookie', cookie.split(';')[0]).expect(200);
      return { renovada: (await e.prisma.sesion.findUniqueOrThrow({ where: { hash } })).caducaEn > caducaEn, cookie: r.headers['set-cookie']?.[0] as string | undefined };
    };
    const propia = await abrir();
    expect(propia).toMatch(/Max-Age=7776000/);
    const a = await envejecer(propia);
    expect(a.renovada).toBe(true);
    expect(a.cookie).toMatch(/Max-Age=7776000/);
    const compartida = await abrir(false);
    expect(compartida).not.toMatch(/Max-Age|Expires/);
    expect(await envejecer(compartida)).toEqual({ renovada: false, cookie: undefined });
  });

  it('se ven y se cierran, solo las propias', async () => {
    const [ana, eva] = [await e.entrar('ana'), await e.entrar('eva')];
    await e.http().post(`${api}/acceso/enlace`).send({ email: ana.email });
    const otra = await e.conEnlace(ana.email);
    const lista = (await ana.agente.get(`${api}/yo/sesiones`).expect(200)).body as { id: string; estaMisma: boolean }[];
    expect(lista.map((s) => s.estaMisma).sort()).toEqual([false, true]);
    expect(JSON.stringify(lista)).not.toMatch(/hash/);
    await eva.agente.delete(`${api}/yo/sesiones/${lista[0].id}`).expect(204);
    await otra.agente.get(`${api}/yo`).expect(200);
    await ana.agente.delete(`${api}/yo/sesiones`).expect(204);
    await otra.agente.get(`${api}/yo`).expect(401);
    await ana.agente.get(`${api}/yo`).expect(200);
  });

  it('nombra el dispositivo', () => {
    expect(nombreDispositivo('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 Edg/140.0')).toBe('Edge en Windows');
    expect(nombreDispositivo('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Version/19.0 Mobile/15E148 Safari/604.1')).toBe('Safari en iPhone');
    expect(nombreDispositivo(undefined)).toBeNull();
  });
});

describe('nombre', () => {
  it('se corrige también en las herencias, sin repetir el de otra persona', async () => {
    const f = await familia(e);
    const ana = await f.unir('Ana');
    await ana.agente.patch(`${api}/yo`).send({ nombre: 'marta' }).expect(409);
    await ana.agente.patch(`${api}/yo`).send({ nombre: 'Ana Vidal' }).expect(200);
    expect((await e.prisma.participante.findUniqueOrThrow({ where: { id: ana.id } })).nombre).toBe('Ana Vidal');
  });
});

describe('cambio de correo', () => {
  it('se confirma desde el nuevo, que pasa a servir para entrar', async () => {
    const f = await familia(e);
    const ana = await f.unir('Ana');
    const email = nuevoCorreo();
    await ana.agente.post(`${api}/yo/correo`).send({ email }).expect(202);
    expect((await ana.agente.get(`${api}/yo`)).body.email).toBe(ana.email);
    const token = enlace(email, 'correo');
    // Hace falta la sesión de quien lo pidió: pulsar un correo que no se espera no entrega nada
    await publica('correo', token).expect(401);
    const eva = await e.entrar('eva');
    expect((await confirmar(eva, token).expect(403)).body.codigo).toBe('OTRA_CUENTA');
    expect((await Promise.all([confirmar(ana, token), confirmar(ana, token)])).map((r) => r.status).sort()).toEqual([204, 410]);
    expect((await ana.agente.get(`${api}/yo`)).body.email).toBe(email);
    expect((await e.prisma.participante.findUniqueOrThrow({ where: { id: ana.id } })).email).toBe(email);
  });

  it('no revela que un correo ya tiene cuenta, ni deja quedarse con ella', async () => {
    const [ana, eva] = [await e.entrar('ana'), await e.entrar('eva')];
    const libre = await ana.agente.post(`${api}/yo/correo`).send({ email: nuevoCorreo() });
    const ocupado = await ana.agente.post(`${api}/yo/correo`).send({ email: eva.email });
    expect([ocupado.status, ocupado.body]).toEqual([libre.status, libre.body]);
    expect(ultimo(eva.email)!.texto).not.toMatch(/#/);
  });

  it('el dueño lo deshace aunque el intruso encadene cambios, y nadie sigue dentro', async () => {
    const f = await familia(e);
    const ana = await f.unir('Ana');
    const [b, c] = [nuevoCorreo(), nuevoCorreo()];
    await ana.agente.post(`${api}/yo/correo`).send({ email: b }).expect(202);
    const deAna = enlace(ana.email, 'deshacer');
    await confirmar(ana, enlace(b, 'correo')).expect(204);
    await ana.agente.post(`${api}/yo/correo`).send({ email: c }).expect(202);
    await confirmar(ana, enlace(c, 'correo')).expect(204);
    // Ni eliminarla ni usar su propio «deshacer» le quita a Ana el suyo
    await ana.agente.post(`${api}/yo/eliminar`).expect(409);
    await publica('deshacer', enlace(b, 'deshacer')).expect(204);
    // Ana entra con su correo de siempre y se encuentra una cuenta vacía
    await e.http().post(`${api}/acceso/enlace`).send({ email: ana.email });
    await e.conEnlace(ana.email);
    await publica('deshacer', deAna).expect(204);
    await publica('deshacer', deAna).expect(410);
    expect((await usuario(ana.email))!.id).toBe((await e.prisma.participante.findUniqueOrThrow({ where: { id: ana.id } })).usuarioId);
    await ana.agente.get(`${api}/yo`).expect(401);
  });

  it('no acepta el correo de otra persona de la misma herencia, y limita los envíos', async () => {
    const f = await familia(e);
    const ana = await f.unir('Ana');
    const email = nuevoCorreo();
    await f.anadir({ nombre: 'Bruno', rol: 'HEREDERO', email });
    await ana.agente.post(`${api}/yo/correo`).send({ email }).expect(202);
    await confirmar(ana, enlace(email, 'correo')).expect(409);
    for (const estado of [202, 202, 429]) await ana.agente.post(`${api}/yo/correo`).send({ email: nuevoCorreo() }).expect(estado);
  });
});

describe('eliminar la cuenta', () => {
  it('sola: borra la herencia entera, con su historia y sus archivos', async () => {
    const f = await familia(e);
    await f.anadir({ nombre: 'Bruno', rol: 'HEREDERO', email: nuevoCorreo() });
    await f.bien('Piso');
    const { id: autorId } = f.marta;
    // Una historia completa, puesta a mano: así se prueban todas las tablas protegidas
    const x = await e.prisma.alegacion.create({
      data: {
        procesoId: f.id, autorId, asunto: 'OTRO', sobre: 'x', herencias: [f.herenciaId], fase: 'INVENTARIO', texto: 'x', pasos: { create: { autorId, tipo: 'APERTURA', reservado: false } },
        acuerdos: { create: { lanzadoPorId: autorId, propuesta: 'x', plazo: new Date(), partes: { create: { participanteId: autorId } } } },
        documentos: { create: { tipo: 'DOCUMENTO', nombre: 'x', mime: 'application/pdf', bytes: 1, clave: `no-existe-${f.id}` } },
      },
    });
    await expect(e.prisma.alegacion.delete({ where: { id: x.id } })).rejects.toThrow();
    await eliminar(f.marta);
    expect(await e.prisma.proceso.count({ where: { id: f.id } })).toBe(0);
    expect(await e.prisma.evento.count({ where: { procesoId: f.id } })).toBe(0);
    expect(await usuario(f.marta.email)).toBeNull();
    await f.marta.agente.get(`${api}/yo`).expect(401);
  });

  it('borrar un proceso no permite tocar la historia de otro', async () => {
    const [a, b] = [await crearProceso(await e.entrar('ana')), await crearProceso(await e.entrar('eva'))];
    await expect(e.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('coherencia.borrar_proceso', ${a.id}, true)`;
      await tx.evento.deleteMany({ where: { procesoId: b.id } });
    })).rejects.toThrow(/solo admite inserciones/);
    await expect(e.prisma.evento.deleteMany({ where: { procesoId: a.id } })).rejects.toThrow(/solo admite inserciones/);
  });

  it('en una herencia compartida conserva nombre, cuota y alegaciones, y borra lo demás', async () => {
    const f = await familia(e);
    const ana = await f.unir('Ana');
    await f.cuotas(f.herenciaId, [f.marta.id, ana.id]);
    const piso = await f.bien('Piso');
    await f.fase('INVENTARIO').expect(204);
    await f.post(ana, `bienes/${piso}/comentarios`, { tipo: 'RECUERDO', texto: 'Los veranos' });
    await e.prisma.alegacion.create({ data: { procesoId: f.id, autorId: ana.id, asunto: 'OTRO', sobre: 'Piso', herencias: [f.herenciaId], fase: 'INVENTARIO', texto: 'Falta algo', estado: 'RETIRADA' } });
    const v = await f.fase('PREFERENCIAS', { motivo: 'x' });
    expect(v.status, JSON.stringify(v.body)).toBe(204);
    await ana.agente.put(`${f.url}/preferencias`).send({ enviar: true, version: null, aportacionMaxCent: 0, bienes: [{ bienId: piso, nivel: 'MUCHO', compartiria: false, motivo: 'secreto', motivoCompartido: false }] }).expect(204);

    await f.marta.agente.post(`${api}/yo/eliminar`).expect(409);
    await eliminar(ana);

    const p = await e.prisma.participante.findUniqueOrThrow({ where: { id: ana.id }, include: { cuotas: true, envios: true, comentarios: true, alegaciones: true, invitaciones: true } });
    expect(p).toMatchObject({ nombre: 'Ana', usuarioId: null, email: null, estadoInvitacion: 'SIN_INVITAR', envios: [], comentarios: [], invitaciones: [] });
    expect([p.cuotas.length, p.alegaciones[0].texto]).toEqual([1, 'Falta algo']);
    expect(await usuario(ana.email)).toBeNull();
    expect(await e.prisma.enlaceAcceso.count({ where: { email: ana.email } })).toBe(0);
    expect(ultimo(f.marta.email)!.asunto).toBe('Una persona ha eliminado su cuenta');

    // Se la puede volver a invitar, aunque ya no sea un borrador, y solo se puede cambiar el correo
    const email = nuevoCorreo();
    const url = `${f.url}/participantes/${ana.id}`;
    await f.marta.agente.patch(url).send({ nombre: 'Otra', email, version: p.version }).expect(409);
    await f.marta.agente.patch(url).send({ nombre: 'Ana', email, version: p.version }).expect(204);
    await f.marta.agente.post(`${url}/invitacion`).expect(204);
  });

  it('con las preferencias cerradas quedan las respuestas que usa la propuesta, sin los motivos privados', async () => {
    const f = await familia(e);
    const ana = await f.unir('Ana');
    await f.cuotas(f.herenciaId, [f.marta.id, ana.id]);
    const piso = await f.bien('Piso');
    await f.abrirPreferencias();
    for (const p of [ana, f.marta])
      await p.agente.put(`${f.url}/preferencias`).send({ enviar: true, version: null, aportacionMaxCent: 0, bienes: [{ bienId: piso, nivel: 'MUCHO', compartiria: false, motivo: 'secreto', motivoCompartido: false }] }).expect(204);
    await f.fase('PROPUESTA').expect(204);
    await eliminar(ana);
    const envios = await e.prisma.envioPreferencias.findMany({ where: { participanteId: ana.id }, include: { preferencias: true } });
    expect(envios.flatMap((x) => x.preferencias).map((x) => [x.nivel, x.motivo])).toEqual([['MUCHO', null]]);
  });
});

describe('relevo de la coordinación', () => {
  const montar = async () => {
    const f = await familia(e);
    const [ana, olga] = [await f.unir('Ana'), await f.unir('Olga', 'OBSERVADOR')];
    const luis = await f.unir('Luis', 'REPRESENTANTE', { representaAId: await f.anadir({ nombre: 'Carla', rol: 'HEREDERO' }), interesPropio: false });
    const carla = (await e.prisma.participante.findUniqueOrThrow({ where: { id: luis.id } })).representaAId!;
    await f.cuotas(f.herenciaId, [f.marta.id, ana.id, carla]);
    await f.bien('Piso');
    const ofrecer = (participanteId: string) => f.marta.agente.put(`${f.url}/relevo`).send({ participanteId });
    return { ...f, ana, olga, luis, ofrecer };
  };

  it('la acepta quien la recibe, y entonces la cuenta se puede eliminar', async () => {
    const f = await montar();
    await f.ofrecer(f.luis.id).expect(400);
    await f.ana.agente.put(`${f.url}/relevo`).send({ participanteId: f.ana.id }).expect(403);
    await f.ofrecer(f.ana.id).expect(204);
    await f.olga.agente.post(`${f.url}/relevo/aceptar`).expect(404);
    const mia = (await f.ana.agente.get(`${api}/yo/herencias`).expect(200)).body[0];
    expect(mia).toMatchObject({ meLaOfrecen: true, alEliminar: 'SIGUE', candidatos: [] });
    await f.ana.agente.post(`${f.url}/relevo/aceptar`).expect(204);
    const roles = (await e.prisma.participante.findMany({ where: { id: { in: [f.marta.id, f.ana.id] } } })).map((p) => [p.nombre, p.rol]);
    expect(Object.fromEntries(roles)).toEqual({ Marta: 'HEREDERO', Ana: 'COORDINADOR' });
    await eliminar(f.marta);
    expect((await f.ana.agente.get(f.url).expect(200)).body.participantes).toHaveLength(5);
  });

  it('quien llega no lee lo que se contó en reserva, ni en las alegaciones ni en la actividad', async () => {
    const f = await montar();
    await f.fase('INVENTARIO').expect(204);
    const id = await f.post(f.luis, 'alegaciones', { asunto: 'OTRO', herenciaId: f.herenciaId, texto: 'Secreto de Luis' });
    await f.ofrecer(f.ana.id).expect(409);
    await f.luis.agente.post(`${f.url}/alegaciones/${id}/retirada`).send({ texto: 'Lo dejo' }).expect((r) => expect(r.status, JSON.stringify(r.body)).toBe(204));
    expect(JSON.stringify(await f.ver(f.marta, 'alegaciones'))).toContain('Secreto de Luis');
    await f.ofrecer(f.ana.id).expect(204);
    await f.ana.agente.post(`${f.url}/relevo/aceptar`).expect(204);
    expect(await f.ver(f.ana, 'alegaciones')).toEqual([]);
    expect((await f.ver(f.ana, 'actividad')).map((x: { accion: string }) => x.accion)).not.toContain('ALEGACION_PRESENTADA');
    // Lo nuevo sí lo lee
    await f.post(f.luis, 'alegaciones', { asunto: 'OTRO', herenciaId: f.herenciaId, texto: 'Para Ana' });
    expect(await f.ver(f.ana, 'alegaciones')).toHaveLength(1);
  });

  it('si quien coordina hereda, desde las preferencias solo pasa a quien también hereda', async () => {
    const f = await montar();
    await f.ofrecer(f.olga.id).expect(204);
    await f.abrirPreferencias();
    await f.olga.agente.post(`${f.url}/relevo/aceptar`).expect(400);
    await f.ofrecer(f.olga.id).expect(400);
    await f.ofrecer(f.ana.id).expect(204);
  });
});

describe('descargar mis datos', () => {
  it('lleva lo mío y nada de los demás', async () => {
    const f = await familia(e);
    const ana = await f.unir('Ana');
    const bruno = await f.unir('Bruno');
    await f.cuotas(f.herenciaId, [f.marta.id, ana.id, bruno.id]);
    const borrador = (await ana.agente.get(`${api}/yo/datos`).expect(200)).body;
    expect(borrador.herencias[0]).not.toHaveProperty('cuotas');
    const piso = await f.bien('Piso');
    await f.abrirPreferencias();
    for (const [p, motivo] of [[ana, 'motivo de Ana'], [bruno, 'motivo de Bruno']] as const)
      await p.agente.put(`${f.url}/preferencias`).send({ enviar: true, version: null, aportacionMaxCent: 500, bienes: [{ bienId: piso, nivel: 'MUCHO', compartiria: false, motivo, motivoCompartido: false }] }).expect(204);
    const r = await ana.agente.get(`${api}/yo/datos`).expect(200);
    expect(r.headers['content-disposition']).toMatch(/attachment/);
    const texto = JSON.stringify(r.body);
    expect(texto).toContain('motivo de Ana');
    expect(texto).toContain('1/3');
    expect(texto).not.toMatch(/Bruno|Marta|hash/);
  });
});

describe('foto', () => {
  const imagen = (color: string) => sharp({ create: { width: 900, height: 600, channels: 3, background: color } }).withExif({ IFD0: { Artist: 'secreto' } }).jpeg().toBuffer();
  const poner = async (p: Persona, color = '#884422') => p.agente.post(`${api}/yo/foto`).attach('archivo', await imagen(color), 'yo.jpg').expect(204);

  it('la ven quienes comparten una herencia, y nadie más', async () => {
    const f = await familia(e);
    const [ana, extrana] = [await f.unir('Ana'), await e.entrar('extrana')];
    const url = `${f.url}/participantes/${ana.id}/foto`;
    await f.marta.agente.get(url).expect(404);
    await poner(ana);
    const { body } = await f.marta.agente.get(url).expect(200).expect('Content-Type', 'image/jpeg');
    expect(await sharp(body).metadata()).toMatchObject({ width: 480, height: 480 });
    expect(Buffer.from(body).includes('secreto')).toBe(false);
    await extrana.agente.get(url).expect(404);
    // En borrador, quien no coordina no sabe quién más participa
    await ana.agente.get(`${f.url}/participantes/${f.marta.id}/foto`).expect(403);
    expect((await f.detalle()).participantes.map((x: { foto: string | null }) => !!x.foto)).toEqual([false, true]);
  });

  it('al cambiarla o eliminar la cuenta se borra el archivo anterior, y va en la descarga', async () => {
    const ana = await e.entrar('ana');
    const almacen = e.app.get(Almacen);
    const clave = async () => (await usuario(ana.email))!.fotoClave!;
    await poner(ana);
    const [primera, v1] = [await clave(), (await ana.agente.get(`${api}/yo`)).body.foto];
    // En el almacén está cifrada
    expect((await readFile(join(process.env.ARCHIVOS_DIR!, primera))).subarray(0, 4).toString()).toBe('CHA1');
    await poner(ana, '#224488');
    const segunda = await clave();
    expect((await ana.agente.get(`${api}/yo`)).body.foto).not.toBe(v1);
    await expect(almacen.leer(primera)).rejects.toThrow();
    expect((await ana.agente.get(`${api}/yo/datos`)).body.cuenta.foto).toMatch(/^data:image\/jpeg;base64,/);
    await ana.agente.post(`${api}/yo/foto`).attach('archivo', Buffer.from('no es una foto'), 'x.jpg').expect(400);
    expect(await clave()).toBe(segunda);
    await eliminar(ana);
    await expect(almacen.leer(segunda)).rejects.toThrow();
  });
});
