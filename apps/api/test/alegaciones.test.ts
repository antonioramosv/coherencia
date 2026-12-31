import type { Alegacion } from '@coherencia/comun';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AccesoService } from '../src/acceso/acceso.service.ts';
import { arrancar, buzon, crearBien, crearProceso, type Entorno, HERENCIA, type Persona, ultimo } from './ayuda.ts';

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

type Miembro = Persona & { id: string };
const unir = async (nombre: string, rol = 'HEREDERO', extra: object = {}): Promise<Miembro> => {
  const persona = await e.entrar(nombre.toLowerCase());
  const id = await p.anadir({ nombre, rol, email: persona.email, ...extra });
  const { id: usuarioId } = await e.prisma.usuario.findUniqueOrThrow({ where: { email: persona.email } });
  await e.prisma.participante.update({ where: { id }, data: { usuarioId, estadoInvitacion: 'ACEPTADA' } });
  return { ...persona, id };
};
const cuotas = async (herenciaId: string, ids: string[]) => {
  const h = (await p.detalle()).herencias.find((x: { id: string }) => x.id === herenciaId);
  await marta.agente.put(`${p.url}/herencias/${herenciaId}/cuotas`).send({ version: h.version, cuotas: ids.map((participanteId) => ({ participanteId, num: 1, den: ids.length })) }).expect(204);
};
const crear = async (a: Persona, ruta: string, d: object) => (await a.agente.post(`${p.url}/${ruta}`).send(d).expect(201)).body.id as string;
const fase = (a: string, d: object = {}) => marta.agente.post(`${p.url}/fase`).send({ a, ...d });
const lista = async (a: Persona): Promise<Alegacion[]> => (await a.agente.get(`${p.url}/alegaciones`).expect(200)).body;
const una = async (a: Persona, id: string) => (await lista(a)).find((x) => x.id === id)!;
const hacer = (a: Persona, id: string, ruta: string, d: object = {}) => a.agente.post(`${p.url}/alegaciones/${id}/${ruta}`).send(d);
const responder = (id: string, resultado = 'RECHAZADA', texto = 'La tasación es de mayo') => hacer(marta, id, 'respuesta', { resultado, texto });
const votar = async (a: Persona, id: string, conforme: boolean, motivo?: string) => hacer(a, id, `acuerdos/${(await una(a, id)).acuerdos.at(-1)!.id}/respuesta`, { conforme, motivo });

/** Ana, Bruno y Carla heredan a partes iguales. `hereda`: Marta coordina y también hereda. */
const abierto = async (hereda = false) => {
  const [ana, bruno, carla] = [await unir('Ana'), await unir('Bruno'), await unir('Carla')];
  const abogada = await unir('Letrada', 'OBSERVADOR', { esArbitro: true });
  const m = (await p.detalle()).participantes.find((x: { rol: string }) => x.rol === 'COORDINADOR').id as string;
  await cuotas(p.herenciaId, [ana.id, bruno.id, carla.id, ...(hereda ? [m] : [])]);
  const piso = await crear(marta, 'bienes', crearBien(p.herenciaId));
  await fase('INVENTARIO').expect(204);
  const alegar = (a: Persona, d: object = {}) => crear(a, 'alegaciones', { asunto: 'VALOR', bienId: piso, texto: 'Vale 120.000 €', valorCent: 12_000_000, ...d });
  return { ana, bruno, carla, abogada, piso, alegar };
};

describe('quién ve una alegación', () => {
  it('reservada: solo su autora y quien coordina, por ningún camino', async () => {
    const { ana, bruno, abogada, alegar } = await abierto();
    const desde = buzon.length;
    const id = await alegar(ana, { texto: 'Bruno se lo quiere quedar barato' });
    await hacer(ana, id, 'mensajes', { texto: 'Tengo otra tasación' }).expect(204);
    expect(await una(ana, id)).toMatchObject({ autor: 'Ana', esMia: true, abierta: false, estado: 'ABIERTA', sobre: 'Piso', valorCent: 12_000_000, valorAntesCent: 15_000_000, laVen: ['Marta', 'Ana'] });
    expect((await una(marta, id)).pasos).toHaveLength(1);
    for (const x of [bruno, abogada]) {
      expect(await lista(x)).toEqual([]);
      const resto = await Promise.all(['inventario', 'actividad', ''].map((r) => x.agente.get(`${p.url}/${r}`).expect(200)));
      expect(JSON.stringify(resto.map((r) => r.body))).not.toMatch(/barato|ALEGACION|tasación/);
    }
    await hacer(bruno, id, 'mensajes', { texto: 'x' }).expect(404);
    await hacer(bruno, id, 'apertura').expect(404);
    expect(buzon.slice(desde).map((x) => x.para)).toEqual([marta.email, marta.email]);
  });

  it('al abrirse la ven las personas afectadas, pero no los mensajes reservados de antes', async () => {
    const { ana, bruno, abogada, alegar } = await abierto();
    const id = await alegar(ana);
    await hacer(ana, id, 'mensajes', { texto: 'Esto es solo para ti' }).expect(204);
    await hacer(marta, id, 'apertura').expect(204);
    for (const x of [bruno, abogada]) {
      const v = await una(x, id);
      expect(v).toMatchObject({ abierta: true, hayReservados: true, texto: 'Vale 120.000 €' });
      expect(v.pasos.map((y) => y.tipo)).toEqual(['APERTURA']);
      expect(JSON.stringify(v)).not.toContain('solo para ti');
    }
    expect((await una(ana, id)).hayReservados).toBe(false);
    await hacer(bruno, id, 'mensajes', { texto: 'Yo lo veo bien así' }).expect(204);
    expect(JSON.stringify(await una(ana, id))).toContain('Yo lo veo bien así');
    // No hay vuelta atrás
    await hacer(ana, id, 'apertura').expect(409);
    await expect(e.prisma.alegacion.update({ where: { id }, data: { abierta: false } })).rejects.toThrow();
  });

  it('aceptarla la abre, porque cambia algo que comparten todos', async () => {
    const { ana, bruno, alegar } = await abierto();
    const id = await alegar(ana);
    await responder(id, 'ACEPTADA_EN_PARTE').expect(204);
    expect(await una(bruno, id)).toMatchObject({ abierta: true, resultado: 'ACEPTADA_EN_PARTE', porAplicar: true });
    const otra = await alegar(ana);
    await responder(otra).expect(204);
    expect(await una(bruno, otra)).toBeUndefined();
    expect((await una(ana, otra)).resultado).toBe('RECHAZADA');
  });

  it('abierta, no la ve quien no hereda en esa herencia, ni se le pide acuerdo', async () => {
    const padre = await crear(marta, 'herencias', { ...HERENCIA, nombre: 'Padre' });
    const [ana, bruno, carla] = [await unir('Ana'), await unir('Bruno'), await unir('Carla')];
    await cuotas(p.herenciaId, [ana.id, bruno.id, carla.id]);
    await cuotas(padre, [bruno.id, carla.id]);
    await crear(marta, 'bienes', crearBien(p.herenciaId));
    await fase('INVENTARIO').expect(204);
    await ana.agente.post(`${p.url}/alegaciones`).send({ asunto: 'BIEN_QUE_FALTA', herenciaId: padre, texto: 'x' }).expect(400);
    const id = await crear(bruno, 'alegaciones', { asunto: 'BIEN_QUE_FALTA', herenciaId: padre, texto: 'Falta el velero' });
    await hacer(marta, id, 'acuerdos', { propuesta: 'Añadir el velero' }).expect(204);
    expect(await una(ana, id)).toBeUndefined();
    expect((await una(bruno, id)).laVen).toEqual(['Marta', 'Bruno', 'Carla']);
    expect((await una(marta, id)).acuerdos[0].partes.map((x) => x.nombre)).toEqual(['Bruno', 'Carla']);
    expect(JSON.stringify((await ana.agente.get(`${p.url}/actividad`)).body)).not.toMatch(/ALEGACION|ACUERDO/);
  });

  it('los correos solo avisan', async () => {
    const { ana, bruno, carla, alegar } = await abierto();
    const desde = buzon.length;
    const id = await alegar(ana, { texto: 'El Piso vale 90.000 €' });
    await hacer(marta, id, 'acuerdos', { propuesta: 'Pedir otra tasación del Piso' }).expect(204);
    for (const x of [ana, bruno, carla]) expect(ultimo(x.email)?.asunto).toBe('Se pide tu acuerdo');
    expect(JSON.stringify(buzon.slice(desde).map((x) => [x.asunto, x.texto]))).not.toMatch(/piso|90\.000|tasación|Ana|Rosa/i);
  });
});

describe('respuesta y conformidad', () => {
  it('la conformidad es sobre la respuesta que se ha leído, y no estar conforme exige un motivo', async () => {
    const { ana, bruno, alegar } = await abierto();
    const id = await alegar(ana, { paraTodos: true });
    await responder(id).expect(204);
    const pasoId = (await una(ana, id)).pasos.at(-1)!.id;
    await hacer(bruno, id, 'conformidad', { pasoId, conforme: true }).expect(409);
    await hacer(ana, id, 'conformidad', { pasoId, conforme: false }).expect(400);
    await hacer(ana, id, 'conformidad', { pasoId, conforme: false, motivo: 'No habéis mirado la humedad' }).expect(204);
    expect(await una(ana, id)).toMatchObject({ estado: 'ABIERTA', resultado: null, bloquea: true });
    await responder(id, 'RECHAZADA', 'Está descontada').expect(204);
    await hacer(ana, id, 'conformidad', { pasoId, conforme: true }).expect(409);
    await hacer(ana, id, 'conformidad', { pasoId: (await una(ana, id)).pasos.at(-1)!.id, conforme: true }).expect(204);
    expect(await una(ana, id)).toMatchObject({ estado: 'RESUELTA', resultado: 'RECHAZADA', puedo: [] });
    await hacer(ana, id, 'mensajes', { texto: 'x' }).expect(409);
  });

  it('quien coordina y no hereda no queda bloqueado si nadie contesta a su respuesta', async () => {
    const { ana, alegar } = await abierto();
    const id = await alegar(ana);
    await responder(id).expect(204);
    await fase('PREFERENCIAS', { motivo: 'x' }).expect(204);
  });

  it('quien coordina y hereda no puede cerrarla en solitario', async () => {
    const { ana, bruno, abogada, alegar } = await abierto(true);
    const id = await alegar(ana);
    await responder(id).expect(204);
    expect(await una(ana, id)).toMatchObject({ coordinaConInteres: true, bloquea: true });
    expect((await fase('PREFERENCIAS', { motivo: 'x' }).expect(409)).body.codigo).toBe('FALTAN_DATOS');
    // La persona imparcial solo interviene si está abierta
    const pasoId = (await una(ana, id)).pasos.at(-1)!.id;
    await hacer(abogada, id, 'conformidad', { pasoId, conforme: true }).expect(404);
    await hacer(ana, id, 'apertura').expect(204);
    await hacer(bruno, id, 'conformidad', { pasoId, conforme: true }).expect(409);
    // Su respuesta era reservada: vuelve a darla para que se pueda valorar
    expect((await una(abogada, id)).pasos.some((x) => x.tipo === 'RESPUESTA')).toBe(false);
    await hacer(ana, id, 'conformidad', { pasoId, conforme: false, motivo: 'No' }).expect(204);
    await responder(id).expect(204);
    await hacer(abogada, id, 'conformidad', { pasoId: (await una(abogada, id)).pasos.at(-1)!.id, conforme: true }).expect(204);
    await fase('PREFERENCIAS', { motivo: 'x' }).expect(204);
  });

  it('quien observa sin más no da vistos buenos', async () => {
    const { ana, alegar } = await abierto();
    const notaria = await e.entrar('notaria');
    const { id: usuarioId } = await e.prisma.usuario.findUniqueOrThrow({ where: { email: notaria.email } });
    await e.prisma.participante.create({ data: { procesoId: p.id, nombre: 'Notaria', rol: 'OBSERVADOR', email: notaria.email, usuarioId } });
    const id = await alegar(ana, { paraTodos: true });
    expect((await una(notaria, id)).puedo).toEqual([]);
    await hacer(notaria, id, 'mensajes', { texto: 'x' }).expect(403);
    await responder(id).expect(204);
    await hacer(notaria, id, 'conformidad', { pasoId: (await una(ana, id)).pasos.at(-1)!.id, conforme: true }).expect(409);
  });

  it('nadie responde a su propia alegación, pero puede pedir el acuerdo de los demás', async () => {
    const { ana, alegar } = await abierto(true);
    const id = await alegar(marta);
    expect(await una(ana, id)).toBeUndefined();
    await responder(id).expect(409);
    await hacer(marta, id, 'acuerdos', { propuesta: 'Dejarlo en 140.000 €' }).expect(204);
    expect((await una(ana, id)).acuerdos[0]).toMatchObject({ total: 4, respondidas: 1, meToca: true });
  });
});

describe('acuerdos', () => {
  it('mientras responden, nadie sabe qué ha dicho otra persona; al cerrarse, queda todo a la vista', async () => {
    const { ana, bruno, carla, abogada, alegar } = await abierto();
    const id = await alegar(ana);
    await hacer(marta, id, 'acuerdos', { propuesta: 'Dejarlo en 135.000 €' }).expect(204);
    await hacer(bruno, id, 'visto').expect(204);
    await votar(bruno, id, false).then((r) => expect(r.status).toBe(400));
    await votar(bruno, id, false, 'Prefiero otra tasación').then((r) => expect(r.status).toBe(204));
    for (const x of [ana, carla, abogada, marta]) {
      const v = await una(x, id);
      expect(v.acuerdos[0]).toMatchObject({ total: 3, respondidas: 1, estado: 'ABIERTO' });
      expect(JSON.stringify(v)).not.toMatch(/Prefiero|NO_CONFORME/);
      // Tampoco se deduce de lo que se puede hacer
      expect(v.puedo).not.toContain('CERRAR_ACUERDO');
      await hacer(x, id, `acuerdos/${v.acuerdos[0].id}/cierre`).expect(x === abogada ? 403 : 409);
    }
    expect((await una(ana, id)).acuerdos[0].partes.map((x) => x.nombre)).toEqual(['Ana']);
    expect((await una(marta, id)).acuerdos[0].partes.filter((x) => x.respondidoEn).map((x) => x.nombre)).toEqual(['Bruno']);
    expect(JSON.stringify((await ana.agente.get(`${p.url}/actividad`)).body)).not.toContain('ACUERDO_RESPONDIDO');
    // Una respuesta no se cambia
    await votar(bruno, id, true).then((r) => expect(r.status).toBe(409));
    await votar(ana, id, true);
    await votar(carla, id, true);
    const v = await una(ana, id);
    expect(v).toMatchObject({ estado: 'ABIERTA', bloquea: true });
    expect(v.acuerdos[0]).toMatchObject({ estado: 'NO_ALCANZADO' });
    expect(v.acuerdos[0].partes[1]).toMatchObject({ nombre: 'Bruno', respuesta: 'NO_CONFORME', motivo: 'Prefiero otra tasación' });
  });

  it('con el sí de todos queda acordado, y no se avanza hasta hacer el cambio', async () => {
    const { ana, bruno, carla, piso, alegar } = await abierto();
    const id = await alegar(ana);
    await hacer(ana, id, 'acuerdos', { propuesta: 'x' }).expect(409);
    await responder(id).expect(204);
    // Con respuesta, su autora puede llevarlo a los demás aunque quien coordina no quiera
    await hacer(ana, id, 'acuerdos', { propuesta: 'Dejarlo en 135.000 €' }).expect(204);
    for (const x of [bruno, carla]) await votar(x, id, true).then((r) => expect(r.status).toBe(204));
    expect(await una(carla, id)).toMatchObject({ estado: 'RESUELTA', resultado: 'ACORDADA', porAplicar: true });
    await fase('PREFERENCIAS', { motivo: 'x' }).expect(409);
    await marta.agente.put(`${p.url}/bienes/${piso}`).send(crearBien(p.herenciaId, { version: 0, valorCent: 13_500_000, origenValor: 'ESTIMACION_ACORDADA' })).expect(204);
    await hacer(marta, id, 'aplicacion', { texto: 'Cambiado' }).expect(204);
    expect((await una(ana, id)).pasos.at(-1)).toMatchObject({ tipo: 'APLICADA', valorCent: 13_500_000 });
    await fase('PREFERENCIAS', { motivo: 'x' }).expect(204);
  });

  it('el silencio no es un sí: vencido el plazo se cierra sin acuerdo, y se puede seguir dejando constancia', async () => {
    const { ana, bruno, alegar } = await abierto(true);
    const id = await alegar(ana);
    await hacer(marta, id, 'constancia', { texto: 'x' }).expect(409);
    await hacer(marta, id, 'acuerdos', { propuesta: 'x', plazoDias: 1 }).expect(204);
    await votar(ana, id, true);
    await votar(bruno, id, true);
    const k = (await una(marta, id)).acuerdos[0];
    await hacer(marta, id, `acuerdos/${k.id}/cierre`).expect(409);
    // Se adelanta el reloj, no el plazo guardado: ese no se puede cambiar
    const ahora = Date.now;
    Date.now = () => ahora() + 2 * 86_400_000;
    const Real = Date;
    globalThis.Date = class extends Real { constructor(...x: []) { super(...((x.length ? x : [Real.now()]) as [])); } } as DateConstructor;
    try {
      await hacer(marta, id, `acuerdos/${k.id}/cierre`).expect(204);
    } finally {
      globalThis.Date = Real;
      Date.now = ahora;
    }
    expect((await una(bruno, id)).acuerdos[0].partes.map((x) => x.respuesta)).toEqual(['CONFORME', 'CONFORME', 'CONFORME', null]);
    await hacer(marta, id, 'constancia', { texto: 'Seguimos con la tasación de mayo' }).expect(204);
    expect(await una(bruno, id)).toMatchObject({ estado: 'RESUELTA', resultado: 'SIN_ACUERDO', bloquea: false });
    await fase('PREFERENCIAS', { motivo: 'x' }).expect(204);
  });

  it('quien representa responde por su representado, y consta', async () => {
    const [ana, bruno] = [await unir('Ana'), await unir('Bruno')];
    const nico = await p.anadir({ nombre: 'Nico', rol: 'HEREDERO' });
    const luis = await unir('Luis', 'REPRESENTANTE', { representaAId: nico });
    await cuotas(p.herenciaId, [ana.id, bruno.id, nico]);
    const bienId = await crear(marta, 'bienes', crearBien(p.herenciaId));
    await fase('INVENTARIO').expect(204);
    const id = await crear(luis, 'alegaciones', { asunto: 'DATOS', bienId, texto: 'Tiene garaje' });
    await hacer(marta, id, 'acuerdos', { propuesta: 'Añadir el garaje' }).expect(204);
    expect(ultimo(luis.email)?.asunto).toBe('Se pide tu acuerdo');
    for (const x of [ana, bruno, luis]) await votar(x, id, true).then((r) => expect(r.status).toBe(204));
    expect((await una(ana, id)).acuerdos[0].partes[2]).toMatchObject({ nombre: 'Nico', respondidoPor: 'Luis', respuesta: 'CONFORME' });
  });

  it('dos respuestas a la vez: cuentan las dos y se cierra una sola vez', async () => {
    const { ana, bruno, carla, alegar } = await abierto();
    const id = await alegar(ana);
    await hacer(marta, id, 'acuerdos', { propuesta: 'x' }).expect(204);
    const k = (await una(ana, id)).acuerdos[0].id;
    const r = await Promise.all([ana, bruno, carla, ana].map((x) => hacer(x, id, `acuerdos/${k}/respuesta`, { conforme: true })));
    expect(r.map((x) => x.status).sort()).toEqual([204, 204, 204, 409]);
    expect((await una(ana, id)).pasos.filter((x) => x.tipo === 'ACUERDO_ALCANZADO')).toHaveLength(1);
  });
});

describe('historia', () => {
  it('no se puede cambiar ni borrar, ni desde la base de datos', async () => {
    const { ana, bruno, carla, alegar } = await abierto();
    const id = await alegar(ana);
    await hacer(marta, id, 'acuerdos', { propuesta: 'x' }).expect(204);
    for (const x of [ana, bruno, carla]) await votar(x, id, true);
    const db = e.prisma;
    const fallan = [
      () => db.$executeRaw`UPDATE alegacion SET texto = 'x' WHERE id = ${id}::uuid`,
      () => db.$executeRaw`UPDATE alegacion SET estado = 'ABIERTA' WHERE id = ${id}::uuid`,
      () => db.$executeRaw`DELETE FROM alegacion WHERE id = ${id}::uuid`,
      () => db.$executeRaw`UPDATE alegacion_paso SET texto = 'x' WHERE alegacion_id = ${id}::uuid`,
      () => db.$executeRaw`DELETE FROM alegacion_paso WHERE alegacion_id = ${id}::uuid`,
      () => db.$executeRaw`UPDATE acuerdo SET propuesta = 'y' WHERE alegacion_id = ${id}::uuid`,
      () => db.$executeRaw`UPDATE acuerdo_parte SET respuesta = 'NO_CONFORME' WHERE participante_id = ${bruno.id}::uuid`,
      () => db.$executeRaw`DELETE FROM acuerdo_parte WHERE participante_id = ${bruno.id}::uuid`,
      () => db.$executeRaw`TRUNCATE alegacion_paso`,
    ];
    for (const f of fallan) await expect(f()).rejects.toThrow(/no se puede cambiar ni borrar/);
  });

  it('retirarla no la borra, y el bien eliminado no se lleva su historia', async () => {
    const { ana, piso, alegar } = await abierto();
    const id = await alegar(ana, { asunto: 'BIEN_QUE_SOBRA', valorCent: null, texto: 'Se vendió en 2024' });
    const otra = await alegar(ana);
    await hacer(marta, otra, 'retirada', { texto: 'x' }).expect(409);
    await hacer(ana, otra, 'retirada', { texto: 'Me he equivocado' }).expect(204);
    expect(await una(marta, otra)).toMatchObject({ estado: 'RETIRADA', texto: 'Vale 120.000 €' });
    await marta.agente.delete(`${p.url}/bienes/${piso}`).expect(409);
    await responder(id, 'ACEPTADA').expect(204);
    await marta.agente.delete(`${p.url}/bienes/${piso}`).expect(204);
    expect(await una(ana, id)).toMatchObject({ bienId: null, sobre: 'Piso', texto: 'Se vendió en 2024' });
  });

  it('se puede alegar con el inventario cerrado, y el cambio espera a que se abra', async () => {
    const { ana, alegar } = await abierto();
    await fase('PREFERENCIAS', { motivo: 'x' }).expect(204);
    await ana.agente.post(`${p.url}/alegaciones`).send({ asunto: 'REPARTO', herenciaId: p.herenciaId, texto: 'x' }).expect(409);
    const id = await alegar(ana);
    await responder(id, 'ACEPTADA').expect(204);
    expect((await hacer(marta, id, 'aplicacion', { texto: 'x' }).expect(409)).body.codigo).toBe('INVENTARIO_CERRADO');
    await fase('INVENTARIO').expect(204);
    await hacer(marta, id, 'aplicacion', { texto: 'x' }).expect(204);
    expect((await una(ana, id)).fase).toBe('PREFERENCIAS');
  });

  it('en borrador no hay alegaciones, y los datos deben cuadrar con el asunto', async () => {
    const ana = await unir('Ana');
    await cuotas(p.herenciaId, [ana.id]);
    const bienId = await crear(marta, 'bienes', crearBien(p.herenciaId));
    await marta.agente.post(`${p.url}/alegaciones`).send({ asunto: 'VALOR', bienId, texto: 'x' }).expect(409);
    for (const d of [{ asunto: 'VALOR' }, { asunto: 'DEUDA', bienId }, { asunto: 'OTRO' }, { asunto: 'DATOS', bienId, valorCent: 1 }, { asunto: 'VALOR', bienId, texto: ' ' }])
      await marta.agente.post(`${p.url}/alegaciones`).send({ texto: 'x', ...d }).expect(400);
  });

  it('el registro no guarda lo que se escribe', async () => {
    const { ana, alegar } = await abierto();
    const id = await alegar(ana, { texto: 'Secreto de familia' });
    await responder(id, 'ACEPTADA', 'De acuerdo contigo').expect(204);
    expect(JSON.stringify(await e.prisma.evento.findMany({ where: { procesoId: p.id } }))).not.toMatch(/Secreto|De acuerdo/);
  });
});

describe('documentos e historial', () => {
  const subir = (a: Persona, id: string, nombre = 'tasacion.pdf') => a.agente.post(`${p.url}/alegaciones/${id}/documentos`).attach('archivo', Buffer.from('%PDF-1.4'), nombre);

  it('siguen la visibilidad de la alegación y no salen por la ruta de los bienes', async () => {
    const { ana, bruno, alegar } = await abierto();
    const id = await alegar(ana);
    const { id: d } = (await subir(ana, id).expect(201)).body;
    const url = `${p.url}/alegaciones/${id}/documentos/${d}`;
    await ana.agente.get(url).expect(200).expect('content-disposition', "attachment; filename*=UTF-8''tasacion.pdf");
    await bruno.agente.get(url).expect(404);
    await subir(bruno, id).expect(404);
    await bruno.agente.get(`${p.url}/adjuntos/${d}`).expect(404);
    await marta.agente.delete(`${p.url}/adjuntos/${d}`).expect(404);
    const otra = await alegar(bruno, { paraTodos: true });
    await bruno.agente.get(`${p.url}/alegaciones/${otra}/documentos/${d}`).expect(404);
    await hacer(ana, id, 'apertura').expect(204);
    await bruno.agente.get(url).expect(200);
    expect((await una(bruno, id)).pasos.map((x) => x.tipo)).toEqual(['DOCUMENTO', 'APERTURA']);
  });

  it('el historial en PDF se descarga', async () => {
    const { ana, bruno, alegar } = await abierto();
    await alegar(ana);
    for (const x of [ana, bruno, marta]) {
      const r = await x.agente.get(`${p.url}/alegaciones/historial`).expect(200).expect('content-type', 'application/pdf');
      expect((r.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    }
  });
});
