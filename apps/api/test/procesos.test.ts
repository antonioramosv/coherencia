import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AccesoService } from '../src/acceso/acceso.service.ts';
import { arrancar, crearProceso, type Entorno, type Persona, secretoDe, ultimo } from './ayuda.ts';

let e: Entorno;
let marta: Persona;
let p: Awaited<ReturnType<typeof crearProceso>>;
beforeAll(async () => (e = await arrancar()));
afterAll(() => e.app.close());
beforeEach(async () => {
  e.app.get(AccesoService)['porIp'].clear();
  marta = await e.entrar('marta');
  p = await crearProceso(marta);
});
const invitar = async (id: string, email: string) => {
  await marta.agente.post(`${p.url}/participantes/${id}/invitacion`).expect(204);
  return secretoDe(ultimo(email));
};
let n = 0;
const correo = (x: string) => `${x}.inv${++n}@ejemplo.es`;
/** Recorre la invitación como lo haría la persona: abre, pide el enlace a su correo y entra. */
const unir = async (rol: 'HEREDERO' | 'OBSERVADOR', nombre: string) => {
  const email = correo(nombre.toLowerCase());
  const id = await p.anadir({ nombre, rol, email });
  await e.http().post('/api/invitaciones/enlace').send({ token: await invitar(id, email) }).expect(202);
  const persona = await e.conEnlace(email);
  expect(persona.procesoId).toBe(p.id);
  return { id, ...persona };
};
const abrir = () => e.prisma.proceso.update({ where: { id: p.id }, data: { fase: 'INVENTARIO' } });

describe('cuotas', () => {
  it('indica lo que falta y desaparece al sumar 1', async () => {
    const codigos = async () => (await p.detalle()).pendientes.map((x: { codigo: string }) => x.codigo).filter((c: string) => c !== 'SIN_BIENES').sort();
    expect(await codigos()).toEqual(['CUOTAS_NO_SUMAN_UNO', 'FALTAN_HEREDEROS']);
    const ids: string[] = [];
    for (const nombre of ['Ana', 'Bruno', 'Carla']) ids.push(await p.anadir({ nombre, rol: 'HEREDERO', email: correo('h') }));
    expect(await codigos()).toEqual(['CUOTAS_NO_SUMAN_UNO', 'FALTAN_HEREDEROS', ...Array(3).fill('HEREDERO_SIN_CUOTA')]);
    const poner = (version: number, den: number) =>
      marta.agente.put(`${p.url}/herencias/${p.herenciaId}/cuotas`).send({ version, cuotas: ids.map((participanteId) => ({ participanteId, num: 1, den })) });
    await poner(0, 4).expect(204);
    expect(await codigos()).toEqual(['CUOTAS_NO_SUMAN_UNO']);
    await poner(1, 3).expect(204);
    expect(await codigos()).toEqual([]);
  });

  it('dos personas no se pisan los cambios sin aviso', async () => {
    const r = await Promise.all(['A', 'B'].map((nombre) => marta.agente.patch(`${p.url}/herencias/${p.herenciaId}`).send({ nombre, version: 0 })));
    expect(r.map((x) => x.status).sort()).toEqual([204, 409]);
    expect(r.find((x) => x.status === 409)!.body.codigo).toBe('CAMBIO_SIMULTANEO');
  });

  it('quien coordina puede heredar, y se muestra; un observador no', async () => {
    const yo = (await p.detalle()).participantes[0];
    const abogado = await p.anadir({ nombre: 'Letrada', rol: 'OBSERVADOR' });
    const poner = (id: string) => marta.agente.put(`${p.url}/herencias/${p.herenciaId}/cuotas`).send({ version: 0, cuotas: [{ participanteId: id, num: 1, den: 2 }] });
    await poner(abogado).expect(400);
    await poner(yo.id).expect(204);
    expect((await p.detalle()).participantes[0]).toMatchObject({ rol: 'COORDINADOR', hereda: true });
  });

  it('no acepta personas ni herencias de otro proceso', async () => {
    const otra = await e.entrar('otra');
    const q = await crearProceso(otra);
    const ajeno = await q.anadir({ nombre: 'Ajeno', rol: 'HEREDERO' });
    await marta.agente.put(`${p.url}/herencias/${p.herenciaId}/cuotas`).send({ version: 0, cuotas: [{ participanteId: ajeno, num: 1, den: 1 }] }).expect(400);
    await marta.agente.put(`${p.url}/herencias/${q.herenciaId}/cuotas`).send({ version: 0, cuotas: [] }).expect(404);
    await marta.agente.patch(`${p.url}/herencias/${q.herenciaId}`).send({ nombre: 'x', version: 0 }).expect(404);
    await marta.agente.delete(`${p.url}/participantes/${ajeno}`).expect(404);
    await marta.agente.post(`${p.url}/participantes/${ajeno}/invitacion`).expect(404);
    await marta.agente.post(`${p.url}/participantes`).send({ nombre: 'R', rol: 'REPRESENTANTE', representaAId: ajeno }).expect(400);
  });

  it('varias herencias en un proceso, y al menos una', async () => {
    const { body } = await marta.agente.post(`${p.url}/herencias`).send({ territorio: 'COMUN', nombre: 'Herencia de Pepe', fallecidoNombre: 'Pepe' }).expect(201);
    expect((await p.detalle()).herencias).toHaveLength(2);
    await marta.agente.delete(`${p.url}/herencias/${body.id}`).expect(204);
    await marta.agente.delete(`${p.url}/herencias/${p.herenciaId}`).expect(409);
  });
});

describe('invitaciones', () => {
  it('no revela nada en el correo y une a la persona', async () => {
    const { email, id } = await unir('HEREDERO', 'Ana');
    const invitacion = (await e.prisma.invitacion.findFirstOrThrow({ where: { participanteId: id } }));
    expect(invitacion.caducaEn.getTime() - invitacion.creadoEn.getTime()).toBeLessThanOrEqual(14 * 86_400_000 + 1000);
    expect((await p.detalle()).participantes.find((x: { id: string }) => x.id === id).estadoInvitacion).toBe('ACEPTADA');
    for (const texto of ['Rosa', 'Vidal']) expect(JSON.stringify(ultimo(email))).not.toContain(texto);
  });

  it('una invitación reenviada a otra persona no le sirve', async () => {
    const email = correo('bruno');
    const token = await invitar(await p.anadir({ nombre: 'Bruno', rol: 'HEREDERO', email }), email);
    const curioso = await e.entrar('curioso');
    await curioso.agente.post('/api/invitaciones/aceptar').send({ token }).expect(410);
    await curioso.agente.get(p.url).expect(404);
  });

  it.each(['revocar', 'cambiar el correo', 'caducar', 'eliminar'])('al %s deja de servir, aunque ya se hubiera pedido el enlace', async (como) => {
    const email = correo('carla');
    const id = await p.anadir({ nombre: 'Carla', rol: 'HEREDERO', email });
    const token = await invitar(id, email);
    await e.http().post('/api/invitaciones/enlace').send({ token }).expect(202);
    if (como === 'revocar') await marta.agente.delete(`${p.url}/participantes/${id}/invitacion`).expect(204);
    if (como === 'cambiar el correo') await marta.agente.patch(`${p.url}/participantes/${id}`).send({ nombre: 'Carla', email: correo('nuevo'), version: 1 }).expect(204);
    if (como === 'caducar') await e.prisma.invitacion.updateMany({ where: { participanteId: id }, data: { caducaEn: new Date(0) } });
    if (como === 'eliminar') await marta.agente.delete(`${p.url}/participantes/${id}`).expect(204);
    await e.http().post('/api/invitaciones/enlace').send({ token }).expect(410);
    const carla = await e.conEnlace(email);
    expect(carla.procesoId).toBeNull();
    await carla.agente.get(p.url).expect(404);
  });
});

describe('qué ve cada persona', () => {
  it('en borrador, quien no coordina solo ve que se está preparando', async () => {
    const ana = await unir('HEREDERO', 'Ana');
    const { body } = await ana.agente.get(p.url).expect(200);
    expect(body).toMatchObject({ nombre: 'Familia Vidal', abierto: false, herencias: [], participantes: [], pendientes: [] });
    await ana.agente.get(`${p.url}/actividad`).expect(403);
  });

  it('con el proceso abierto ve a los demás, pero no sus correos', async () => {
    const ana = await unir('HEREDERO', 'Ana');
    await unir('OBSERVADOR', 'Notaria');
    await abrir();
    const { body } = await ana.agente.get(p.url).expect(200);
    expect(body.participantes.map((x: { nombre: string; email: string | null }) => [x.nombre, x.email])).toEqual([['Marta', null], ['Ana', ana.email], ['Notaria', null]]);
    expect(JSON.stringify(body)).not.toContain(marta.email);
    const actividad = (await ana.agente.get(`${p.url}/actividad`).expect(200)).body;
    expect(actividad.at(-1)).toMatchObject({ accion: 'PROCESO_CREADO', actor: 'Marta' });
  });

  it('fuera de borrador ya no se cambian cuotas ni participantes', async () => {
    await abrir();
    await marta.agente.post(`${p.url}/participantes`).send({ nombre: 'Tarde', rol: 'HEREDERO' }).expect(409);
    await marta.agente.put(`${p.url}/herencias/${p.herenciaId}/cuotas`).send({ version: 0, cuotas: [] }).expect(409);
  });
});

describe('registro', () => {
  it('no se puede cambiar, borrar ni vaciar, ni siquiera desde la base de datos', async () => {
    const donde = { procesoId: p.id };
    await expect(e.prisma.evento.updateMany({ where: donde, data: { accion: 'x' } })).rejects.toThrow(/solo admite inserciones/);
    await expect(e.prisma.evento.deleteMany({ where: donde })).rejects.toThrow(/solo admite inserciones/);
    await expect(e.prisma.$executeRaw`TRUNCATE evento`).rejects.toThrow(/solo admite inserciones/);
  });
  it('no guarda nombres ni correos', async () => {
    await unir('HEREDERO', 'Ana');
    const texto = JSON.stringify(await e.prisma.evento.findMany({ where: { procesoId: p.id } }));
    expect(texto).not.toMatch(/Ana|Marta|Rosa|@/);
  });
});
