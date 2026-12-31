import type { Alegacion, Avisos, Cierre, MiPropuesta, Prueba, Taller } from '@coherencia/comun';
import type { DatosAcuerdo, DatosSinAcuerdo } from '@coherencia/documento';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DocumentoService } from '../src/cierre/documento.service.ts';
import { leerCierre } from '../src/cierre/estado.ts';
import { estadoDeRegla } from '../src/cierre/reglas.ts';
import { BorradoService } from '../src/cuenta/borrado.service.ts';
import { DatosService } from '../src/cuenta/datos.service.ts';
import { arrancar, buzon, crearBien, type Entorno, HERENCIA, type Persona } from './ayuda.ts';
import { type Familia, familia, leerTodo } from './ayuda-familia.ts';

let e: Entorno;
let f: Familia;
type Miembro = Awaited<ReturnType<Familia['unir']>>;
let [ana, bruno, carla, nora]: Miembro[] = [];
let b: Record<string, string>;
beforeAll(async () => (e = await arrancar()));
afterAll(() => e.app.close());

const euros = (x: number) => x * 100;
const SECRETO = 'Allí murió papá, no se lo digas';
const ruta = (r = '') => `${f.url}/cierre${r}`;
const ver = (a: Persona): Promise<Cierre> => f.ver(a, 'cierre');
const aceptar = async (a: Persona) => a.agente.put(ruta('/respuesta')).send({ numero: (await ver(a)).numero, decision: 'ACEPTA' });
const alegar = async (a: Persona, d: object = {}) => a.agente.put(ruta('/respuesta')).send({ numero: (await ver(a)).numero, decision: 'ALEGA', motivo: 'No me parece justo', ...d });
const cerrar = (confirmacion?: string) => f.marta.agente.post(ruta()).send({ confirmacion });
const publicar = async () => {
  await f.marta.agente.post(`${f.url}/propuesta/calcular`).send({}).expect(204);
  const { borrador }: Taller = await f.ver(f.marta, 'propuesta/taller');
  const r = await f.marta.agente.post(`${f.url}/propuesta/publicar`).send({ version: borrador!.version });
  expect(r.status, JSON.stringify([r.body, borrador])).toBe(204);
};
const responder = (a: Persona, aportaEuros: number, elige: Record<string, string>) =>
  a.agente.put(`${f.url}/preferencias`).send({
    version: null, enviar: true, aportacionMaxCent: euros(aportaEuros), bienes: Object.entries(elige).map(([n, nivel]) => ({ bienId: b[n], nivel, ...(nivel === 'MUCHO' ? { motivo: SECRETO } : {}) })),
  }).expect(204);
const deQuien = async (a: Persona) => Object.fromEntries(((await f.ver(a, 'propuesta')) as MiPropuesta).publicada!.personas.flatMap((p) => p.bienes.map((x) => [x.nombre, p.nombre])));
const pendientes = async (a: Persona) => ((await a.agente.get('/api/yo/avisos').expect(200)).body as Avisos).pendientes.filter((x) => x.proceso.id === f.id).map((x) => x.tipo);
const codigo = async (r: PromiseLike<{ status: number; body: { codigo?: string } }>) => {
  const { status, body } = await r;
  return `${status} ${body.codigo ?? ''}`.trim();
};

/** Tres personas a partes iguales. Con `previo` se prepara algo más antes de abrir el inventario. */
const vidal = async ({ coordinaHereda = false, previo = async () => {} }: { coordinaHereda?: boolean; previo?: () => Promise<void> } = {}) => {
  f = await familia(e);
  [ana, bruno] = [await f.unir('Ana'), await f.unir('Bruno')];
  carla = coordinaHereda ? { ...f.marta } : await f.unir('Carla');
  nora = await f.unir('Nora', 'OBSERVADOR');
  await f.cuotas(f.herenciaId, [ana.id, bruno.id, carla.id]);
  b = {};
  for (const [n, v, categoria] of [['Piso', 150_000, 'INMUEBLE'], ['Finca', 60_000, 'INMUEBLE'], ['Coche', 12_000, 'VEHICULO'], ['Joyas', 9_000, 'JOYA'], ['Reloj', 6_000, 'JOYA']] as const) b[n] = await f.bien(n, { categoria, valorCent: euros(v) });
  await f.bien('Cuenta', { categoria: 'DINERO', valorCent: euros(93_000) });
  await previo();
  await f.abrirPreferencias();
  await responder(ana, 40_000, { Piso: 'MUCHO', Joyas: 'GUSTARIA', Finca: 'NO' });
  await responder(bruno, 0, { Finca: 'MUCHO', Reloj: 'MUCHO', Joyas: 'NO' });
  await responder(carla, 0, { Coche: 'MUCHO', Joyas: 'MUCHO' });
  await f.fase('PROPUESTA').expect(204);
  await publicar();
};
const patchRegla = async (d: object) => {
  const { version } = (await f.detalle()).herencias[0];
  return f.marta.agente.patch(`${f.url}/herencias/${f.herenciaId}`).send({ version, ...d });
};
const vencer = () => e.prisma.proceso.update({ where: { id: f.id }, data: { plazoFase: new Date(Date.now() - 1000) } });
const datosDelDocumento = async () => {
  const p = await e.prisma.proceso.findUniqueOrThrow({ where: { id: f.id } });
  return e.app.get(DocumentoService).datos(e.prisma, p, await leerCierre(e.prisma, p));
};
const pdf = async (a: Persona) => (await a.agente.get(ruta('/documento')).expect(200)).body as Buffer;

describe('reglas de cierre', () => {
  const cuotas = [['a', 1, 2], ['b', 1, 4], ['c', 1, 4]].map(([participanteId, num, den]) => ({ participanteId, num, den })) as { participanteId: string; num: number; den: number }[];
  const con = (regla: Parameters<typeof estadoDeRegla>[0]['regla'], r: Record<string, 'ACEPTA' | 'ALEGA'>, vencido = false, necesarias: string[] = []) => estadoDeRegla({ regla, cuotas, necesarias }, (id) => r[id] ?? null, vencido).cumplida;
  const [SI, NO] = ['ACEPTA', 'ALEGA'] as const;

  it('acuerdo de todos: falta uno, no se cierra, y el silencio no cuenta', () => {
    expect(con('ACUERDO_DE_TODOS', { a: SI, b: SI, c: SI })).toBe(true);
    expect(con('ACUERDO_DE_TODOS', { a: SI, b: SI }, true)).toBe(false);
    expect(con('ACUERDO_DE_TODOS', { a: SI, b: SI, c: NO })).toBe(false);
    expect(con('ACUERDO_DE_TODOS', { a: SI, b: SI, c: SI }, false, ['viuda'])).toBe(false);
    expect(con('ACUERDO_DE_TODOS', { a: SI, b: SI, c: SI, viuda: SI }, false, ['viuda'])).toBe(true);
  });
  it('mayoría de Galicia: tres cuartas partes y al menos dos personas', () => {
    expect(con('MAYORIA_GALICIA', { a: SI, b: SI, c: NO })).toBe(true);
    expect(con('MAYORIA_GALICIA', { a: SI, b: NO, c: NO })).toBe(false);
    expect(con('MAYORIA_GALICIA', { b: SI, c: SI, a: NO })).toBe(false);
    // Quien falta tiene derecho a su plazo
    expect([con('MAYORIA_GALICIA', { a: SI, b: SI }), con('MAYORIA_GALICIA', { a: SI, b: SI }, true)]).toEqual([false, true]);
    expect(estadoDeRegla({ regla: 'MAYORIA_GALICIA', cuotas: [{ participanteId: 'a', num: 9, den: 10 }, { participanteId: 'b', num: 1, den: 10 }], necesarias: [] }, (id) => (id === 'a' ? SI : NO), true).cumplida).toBe(false);
  });
  it('mayoría pactada: más de la mitad, no la mitad justa', () => {
    expect([con('MAYORIA_PACTADA', { a: SI, b: NO, c: NO }), con('MAYORIA_PACTADA', { a: SI, b: SI, c: NO })]).toEqual([false, true]);
  });
  it('si decide otra persona, basta con que todas hayan podido responder', () => {
    for (const r of ['TESTADOR', 'CONTADOR_PARTIDOR', 'CONTADOR_PARTIDOR_DATIVO', 'TERCERO'] as const)
      expect([con(r, { a: NO }), con(r, { a: NO, b: NO, c: NO }), con(r, {}, true)]).toEqual([false, true, true]);
  });
});

describe('configurar la regla', () => {
  it('solo las que valen para esa herencia, y diciendo quién decide', async () => {
    f = await familia(e);
    expect((await f.detalle()).herencias[0]).toMatchObject({ regla: 'ACUERDO_DE_TODOS', reglaDecide: null, necesarias: [] });
    expect((await patchRegla({ regla: 'MAYORIA_GALICIA', territorio: 'COMUN' })).status).toBe(400);
    expect((await patchRegla({ regla: 'MAYORIA_GALICIA', territorio: 'GALICIA' })).status).toBe(204);
    // Al cambiar lo que la sostenía, deja de valer
    expect((await patchRegla({ territorio: 'COMUN' })).status).toBe(400);
    expect((await patchRegla({ regla: 'CONTADOR_PARTIDOR', hayTestamento: true })).status).toBe(400);
    expect((await patchRegla({ regla: 'CONTADOR_PARTIDOR', hayTestamento: true, reglaDecide: 'Luisa Pérez' })).status).toBe(204);
    expect((await patchRegla({ regla: 'ACUERDO_DE_TODOS' })).status).toBe(204);
    expect((await f.detalle()).herencias[0]).toMatchObject({ regla: 'ACUERDO_DE_TODOS', reglaDecide: null });
  });

  it('la viuda sin cuota: ve la herencia, puede alegar y sin su acuerdo no se cierra', async () => {
    let rosa!: Miembro;
    await vidal({
      previo: async () => {
        rosa = await f.unir('Rosa');
        const h = (await f.detalle()).herencias[0];
        expect((await f.detalle()).pendientes).toMatchObject([{ codigo: 'HEREDERO_SIN_CUOTA' }]);
        const poner = (version: number, participantes: string[]) => f.marta.agente.put(`${f.url}/herencias/${f.herenciaId}/necesarias`).send({ version, participantes });
        await poner(h.version, [ana.id]).expect(400); // ya tiene cuota
        await poner(h.version, [nora.id]).expect(400); // solo observa
        await poner(h.version, [rosa.id]).expect(204);
        await poner(h.version, []).expect(409);
        expect((await f.detalle()).pendientes).toEqual([]);
      },
    });
    expect(Object.keys(await deQuien(rosa))).toContain('Piso');
    await rosa.agente.get(`${f.url}/preferencias`).expect(403);
    await f.fase('ACEPTACION').expect(204);
    for (const x of [ana, bruno, carla]) expect((await aceptar(x)).status).toBe(204);
    expect(await codigo(cerrar())).toBe('409 FALTA_ACUERDO');
    expect((await ver(f.marta)).personas.find((x) => x.nombre === 'Rosa')).toMatchObject({ sinCuota: true, decision: null });
    expect(await pendientes(rosa)).toEqual(['RESPONDER_PROPUESTA']);
    expect((await aceptar(rosa)).status).toBe(204);
    await cerrar().expect(204);
    expect((await datosDelDocumento()).personas.find((x) => x.nombre === 'Rosa')).toMatchObject({ acuerdoSinCuota: [f.herenciaId] });
  });
});

describe('de la propuesta al cierre', () => {
  it('tres personas, una alegación aceptada, otra versión y acuerdo de todas', async () => {
    await vidal();
    expect(await f.detalle()).toMatchObject({ fase: 'RECLAMACIONES' });
    expect((await deQuien(ana)).Reloj).toBe('Bruno');
    // Carla alega sobre el reparto. Mientras no se resuelva, no se avanza
    const id = await f.post(carla, 'alegaciones', { asunto: 'REPARTO', herenciaId: f.herenciaId, texto: 'Prefiero el reloj' });
    expect(await codigo(f.fase('ACEPTACION'))).toBe('409 FALTAN_DATOS');
    await f.marta.agente.post(`${f.url}/alegaciones/${id}/respuesta`).send({ resultado: 'ACEPTADA', texto: 'Lo cambio' }).expect(204);
    expect(await codigo(f.fase('ACEPTACION'))).toBe('409 FALTAN_DATOS');
    await f.marta.agente.post(`${f.url}/propuesta/calcular`).send({}).expect(204);
    const t: Taller = await f.ver(f.marta, 'propuesta/taller');
    await f.marta.agente.put(`${f.url}/propuesta/mover`).send({ version: t.borrador!.version, bienId: b.Reloj, participanteId: carla.id }).expect(204);
    await f.marta.agente.post(`${f.url}/propuesta/publicar`).send({ version: t.borrador!.version + 1, motivo: 'Lo pidió en una alegación' }).expect(204);
    expect((await deQuien(ana)).Reloj).toBe('Carla');
    await f.marta.agente.post(`${f.url}/alegaciones/${id}/aplicacion`).send({ texto: 'Versión 2' }).expect(204);
    expect((await pendientes(f.marta))).toEqual([]);
    await vencer();
    expect((await pendientes(f.marta))).toEqual(['PEDIR_ACEPTACION']);
    // Todavía no se puede responder
    expect(await codigo(aceptar(ana))).toBe('409 FASE');
    const antes = buzon.length;
    await f.fase('ACEPTACION').expect(204);

    expect(await ver(ana)).toMatchObject({ numero: 2, personas: [], mia: { puedeResponder: true, decision: null }, herencias: [{ necesarias: 3, aceptan: 0, cumplida: false }] });
    expect((await ver(nora)).mia).toBeNull();
    expect((await aceptar(nora)).status).toBe(403);
    expect((await aceptar(f.marta)).status).toBe(403);
    expect(await codigo(ana.agente.put(ruta('/respuesta')).send({ numero: 1, decision: 'ACEPTA' }))).toBe('409 CAMBIO_SIMULTANEO');
    expect((await alegar(ana, { motivo: undefined })).status).toBe(400);
    expect((await aceptar(ana)).status).toBe(204);
    expect((await aceptar(bruno)).status).toBe(204);
    // Los demás saben cuántas, no quiénes. Quien coordina, sí
    expect(await ver(carla)).toMatchObject({ personas: [], herencias: [{ aceptan: 2 }] });
    expect((await f.ver(carla, 'actividad')).map((x: { accion: string }) => x.accion)).not.toContain('PROPUESTA_ACEPTADA');
    expect((await ver(f.marta)).personas.map((x) => [x.nombre, x.decision])).toEqual([['Ana', 'ACEPTA'], ['Bruno', 'ACEPTA'], ['Carla', null]]);
    expect(await codigo(cerrar())).toBe('409 FALTA_ACUERDO');
    // Un cambio de opinión cuenta, y no borra lo anterior
    expect((await alegar(bruno)).status).toBe(204);
    expect((await ver(f.marta)).puedeCerrar).toBe(false);
    const [suya]: Alegacion[] = await f.ver(bruno, 'alegaciones');
    expect(suya).toMatchObject({ asunto: 'REPARTO', estado: 'ABIERTA', abierta: false, texto: 'No me parece justo' });
    expect((await f.ver(ana, 'alegaciones')).some((x: Alegacion) => x.id === suya.id)).toBe(false);
    expect((await aceptar(bruno)).status).toBe(204);
    expect((await aceptar(carla)).status).toBe(204);
    // Aceptan todas, pero hay una alegación sin resolver
    expect(await codigo(cerrar())).toBe('409 FALTAN_DATOS');
    await bruno.agente.post(`${f.url}/alegaciones/${suya.id}/retirada`).send({ texto: 'Ya está hablado' }).expect(204);
    expect(await pendientes(f.marta)).toEqual(['CERRAR_REPARTO']);
    await ana.agente.get(ruta('/documento')).expect(404);
    await cerrar().expect(204);

    expect(await f.detalle()).toMatchObject({ fase: 'CERRADO', plazoFase: null });
    for (const x of [ana, bruno, carla, nora, f.marta]) expect((await pdf(x)).subarray(0, 5).toString()).toBe('%PDF-');
    const d = (await datosDelDocumento()) as DatosAcuerdo;
    expect(d.respuestas.map((r) => r.decision)).toEqual(['ACEPTA', 'ACEPTA', 'ACEPTA']);
    expect(d.saldos.flatMap((s) => s.porHerencia).reduce((s, x) => s + x.importeCent, 0)).toBe(euros(93_000));
    expect(d.fechas.map((x) => x.hito)).toEqual(['INVENTARIO_ABIERTO', 'INVENTARIO_CONFIRMADO', 'PREFERENCIAS_CERRADAS', 'PROPUESTA_PUBLICADA', 'ALEGACIONES_RESPONDIDAS', 'CIERRE']);
    expect(JSON.stringify(d)).not.toContain(SECRETO);
    // Se acabó: ya no se cambia nada
    for (const x of [aceptar(ana), f.fase('INVENTARIO', { motivo: 'x' }), f.fase('PAUSADO', { motivo: 'x' }), cerrar(), f.marta.agente.post(`${f.url}/propuesta/calcular`).send({})]) expect(await codigo(x)).toBe('409 FASE');
    expect((await ver(ana)).personas).toHaveLength(3);
    await new Promise((s) => setTimeout(s, 50));
    for (const m of buzon.slice(antes)) expect(JSON.stringify(m)).not.toMatch(/Piso|Reloj|€|justo/);
    expect(JSON.stringify(await e.prisma.evento.findMany({ where: { procesoId: f.id } }))).not.toMatch(/justo|hablado|Prefiero/);
    // Nadie lee preferencias ajenas por ningún sitio, tampoco al final
    for (const t2 of await leerTodo(e, f, ana, b.Piso)) if (!t2.includes('/preferencias ')) expect(t2.includes(SECRETO)).toBe(false);
    for (const t2 of await leerTodo(e, f, bruno, b.Piso)) expect(t2).not.toMatch(new RegExp(`"aportacionMaxCent":(?!0)|${SECRETO.slice(0, 5)}.*${ana.id}`));
  });

  it('otra versión reabre el plazo y las respuestas anteriores dejan de contar', async () => {
    await vidal();
    await f.fase('ACEPTACION').expect(204);
    expect((await aceptar(ana)).status).toBe(204);
    await publicar();
    expect(await f.detalle()).toMatchObject({ fase: 'RECLAMACIONES' });
    await f.fase('ACEPTACION').expect(204);
    expect(await ver(ana)).toMatchObject({ numero: 2, mia: { decision: null }, herencias: [{ aceptan: 0 }] });
  });

  it('las respuestas no se pueden reescribir en la base de datos', async () => {
    await vidal();
    await f.fase('ACEPTACION').expect(204);
    await aceptar(ana);
    await expect(e.prisma.aceptacion.updateMany({ where: { procesoId: f.id }, data: { conformes: ['x'] } })).rejects.toThrow();
    await expect(e.prisma.aceptacion.deleteMany({ where: { procesoId: f.id } })).rejects.toThrow();
  });

  it('con contador-partidor: sin su confirmación no se cierra, y las alegaciones se resuelven antes', async () => {
    await vidal({ previo: async () => void expect((await patchRegla({ regla: 'CONTADOR_PARTIDOR', hayTestamento: true, reglaDecide: 'Luisa Pérez' })).status).toBe(204) });
    await f.fase('ACEPTACION').expect(204);
    await aceptar(ana);
    expect(await codigo(cerrar('Lo confirma'))).toBe('409 FALTA_ACUERDO');
    await vencer();
    expect(await codigo(cerrar())).toBe('409 FALTA_CONFIRMACION');
    await cerrar('Lo confirma por escrito el 3 de enero').expect(204);
    expect(await ver(bruno)).toMatchObject({ nota: 'Lo confirma por escrito el 3 de enero', herencias: [{ regla: 'CONTADOR_PARTIDOR', decide: 'Luisa Pérez', aceptan: 1 }] });
    expect(((await datosDelDocumento()) as DatosAcuerdo).respuestas).toHaveLength(1);
  });

  it('quien representa responde por esa persona, salvo que tenga intereses propios', async () => {
    let [tutora, parte]: Miembro[] = [];
    await vidal({
      previo: async () => {
        // Se le quita el acceso mientras tanto: a quien entra por su cuenta no se le puede poner representante
        const { usuarioId } = await e.prisma.participante.findUniqueOrThrow({ where: { id: carla.id } });
        await e.prisma.participante.update({ where: { id: carla.id }, data: { usuarioId: null, email: null } });
        tutora = await f.unir('Tutora', 'REPRESENTANTE', { representaAId: carla.id });
        parte = await f.unir('Parte', 'REPRESENTANTE', { representaAId: carla.id, interesPropio: true });
        await e.prisma.participante.update({ where: { id: carla.id }, data: { usuarioId } });
      },
    });
    await f.fase('ACEPTACION').expect(204);
    expect((await ver(parte)).mia).toBeNull();
    expect((await aceptar(parte)).status).toBe(403);
    expect((await ver(tutora)).mia).toMatchObject({ participanteId: carla.id, enNombreDe: 'Carla' });
    expect((await aceptar(tutora)).status).toBe(204);
    expect((await ver(f.marta)).personas.find((x) => x.nombre === 'Carla')!.decision).toBe('ACEPTA');
  });
});

describe('pausa y final sin acuerdo', () => {
  it('se pausa con motivo, nada cambia mientras tanto y se retoma donde estaba', async () => {
    await vidal();
    expect(await codigo(f.fase('PAUSADO'))).toBe('409 FALTA_MOTIVO');
    await f.fase('PAUSADO', { motivo: 'Navidad' }).expect(204);
    expect(await ver(ana)).toMatchObject({ nota: 'Navidad', hayDocumento: false });
    expect(await codigo(f.fase('ACEPTACION'))).toBe('409 FASE');
    await f.marta.agente.get(`${f.url}/preferencias/recibidas`).expect(403);
    await ana.agente.post(ruta('/retomar')).send({}).expect(403);
    await f.marta.agente.post(ruta('/retomar')).send({ plazoDias: 5 }).expect(204);
    expect(await f.detalle()).toMatchObject({ fase: 'RECLAMACIONES' });
    expect((await ver(ana)).nota).toBeNull();
    expect(await codigo(f.marta.agente.post(ruta('/retomar')).send({}))).toBe('409 FASE');
  });

  it('sin acuerdo: el documento lleva lo acordado y no dice quién no lo está', async () => {
    await vidal();
    await f.fase('ACEPTACION').expect(204);
    await aceptar(ana);
    await aceptar(bruno);
    expect((await alegar(carla, { conformes: [`DESTINO:${nora.id}`] })).status).toBe(400);
    expect((await alegar(carla, { conformes: ['INVENTARIO', `DESTINO:${b.Piso}`] })).status).toBe(204);
    await f.fase('SIN_ACUERDO', { motivo: 'No hay forma' }).expect(204);
    const d = (await datosDelDocumento()) as DatosSinAcuerdo;
    const punto = (tipo: string, bienId?: string) => d.puntos.find((p) => p.tipo === tipo && (!bienId || ('bienId' in p && p.bienId === bienId)))!;
    expect(punto('INVENTARIO').conformes).toHaveLength(3);
    expect(punto('DESTINO', b.Piso)).toMatchObject({ para: [{ personaId: ana.id }] });
    expect(punto('DESTINO', b.Coche)).not.toHaveProperty('para');
    expect(punto('COMPENSACIONES').conformes).toHaveLength(2);
    expect(await ver(bruno)).toMatchObject({ hayDocumento: true, personas: [], nota: 'No hay forma' });
    expect((await pdf(bruno)).subarray(0, 5).toString()).toBe('%PDF-');
    await f.marta.agente.post(ruta('/retomar')).send({}).expect(204);
    expect(await f.detalle()).toMatchObject({ fase: 'ACEPTACION' });
  });

  it('pausadas o sin acuerdo antes de cerrar las preferencias, siguen secretas', async () => {
    f = await familia(e);
    [ana, bruno] = [await f.unir('Ana'), await f.unir('Bruno')];
    await f.cuotas(f.herenciaId, [ana.id, bruno.id]);
    b = { Piso: await f.bien('Piso', { valorCent: 100 }) };
    await f.abrirPreferencias();
    await responder(ana, 10, { Piso: 'MUCHO' });
    for (const a of ['PAUSADO', 'SIN_ACUERDO']) {
      await f.fase(a, { motivo: 'x' }).expect(204);
      await f.marta.agente.get(`${f.url}/preferencias/recibidas`).expect(403);
      for (const x of [f.marta, bruno]) for (const t of await leerTodo(e, f, x, b.Piso)) expect(t).not.toMatch(/MUCHO|murió/);
      await f.marta.agente.post(ruta('/retomar')).send({}).expect(204);
    }
    await f.fase('SIN_ACUERDO', { motivo: 'x' }).expect(204);
    expect((await pdf(ana)).subarray(0, 5).toString()).toBe('%PDF-');
  });
});

describe('intercambios', () => {
  const proponer = (a: Persona, con: { id: string }, da: string[], recibe: string[], prueba = false) =>
    a.agente.post(ruta(`/intercambios${prueba ? '/prueba' : ''}`)).send({ conId: con.id, da: da.map((x) => b[x]), recibe: recibe.map((x) => b[x]) });
  const contestar = (a: Persona, id: string, acepta: boolean) => a.agente.put(ruta(`/intercambios/${id}`)).send({ acepta });

  it('solo lo saben las dos personas hasta que se acuerda, y después se incorpora a otra versión', async () => {
    await vidal();
    expect(await deQuien(ana)).toEqual({ Piso: 'Ana', Finca: 'Bruno', Reloj: 'Bruno', Coche: 'Carla', Joyas: 'Carla' });
    const p: Prueba = (await proponer(bruno, carla, ['Reloj'], ['Joyas'], true).expect(200)).body;
    expect(p.posible).toBe(true);
    expect(p.despues.map((x) => [x.nombre, x.bienes.map((y) => y.nombre), x.importeCent / 100])).toEqual([['Bruno', ['Finca', 'Joyas'], 41_000], ['Carla', ['Coche', 'Reloj'], 92_000]]);
    // No se da lo que no es suyo, ni se pide lo que no tiene
    expect((await proponer(bruno, carla, ['Piso'], ['Joyas'])).status).toBe(404);
    expect((await proponer(bruno, carla, ['Reloj'], ['Piso'])).status).toBe(404);
    expect((await proponer(bruno, bruno, ['Reloj'], [])).status).toBe(404);
    expect((await proponer(nora, carla, [], ['Joyas'])).status).toBe(403);
    expect((await proponer(f.marta, carla, [], ['Joyas'])).status).toBe(404);
    const { id } = (await proponer(bruno, carla, ['Reloj'], ['Joyas']).expect(201)).body;
    expect(await codigo(proponer(carla, bruno, ['Coche'], ['Finca']))).toBe('409 YA_HAY_UNO');
    expect([(await ver(carla)).intercambios[0].meToca, (await ver(bruno)).intercambios[0].meToca]).toEqual([true, false]);
    expect([await pendientes(carla), await pendientes(ana), await pendientes(f.marta)]).toEqual([['RESPONDER_INTERCAMBIO'], [], []]);
    for (const x of [ana, nora, f.marta]) {
      expect((await ver(x)).intercambios).toEqual([]);
      for (const t of await leerTodo(e, f, x, b.Piso)) expect(t).not.toContain(id);
    }
    expect((await contestar(ana, id, true)).status).toBe(404);
    expect((await contestar(bruno, id, true)).status).toBe(404);
    await contestar(carla, id, true).expect(204);
    expect((await ver(f.marta)).intercambios).toMatchObject([{ de: { nombre: 'Bruno' }, estado: 'ACEPTADO', prueba: null }]);
    expect((await ver(ana)).intercambios).toEqual([]);
    expect(await codigo(proponer(ana, carla, [], ['Joyas']))).toBe('409 YA_ACORDADO');
    expect(await pendientes(f.marta)).toEqual(['INCORPORAR_INTERCAMBIOS']);
    await ana.agente.post(ruta('/intercambios/incorporar')).expect(403);
    await f.marta.agente.post(ruta('/intercambios/incorporar')).expect(204);
    expect(await deQuien(ana)).toMatchObject({ Joyas: 'Bruno', Reloj: 'Carla' });
    const { publicada }: MiPropuesta = await f.ver(ana, 'propuesta');
    expect(publicada).toMatchObject({ numero: 2, vigente: true, motivoAjuste: 'Recoge lo que han acordado intercambiar Bruno y Carla.' });
    expect(publicada!.personas.reduce((s, x) => s + x.importeCent, 0)).toBe(euros(93_000));
    expect((await ver(bruno)).intercambios).toEqual([]);
  });

  it('un «no» queda entre las dos personas', async () => {
    await vidal();
    const { id } = (await proponer(bruno, carla, ['Reloj'], []).expect(201)).body;
    const eventos = () => e.prisma.evento.count({ where: { procesoId: f.id } });
    const antes = await eventos();
    await contestar(carla, id, false).expect(204);
    expect(await eventos()).toBe(antes);
    expect((await ver(bruno)).intercambios).toMatchObject([{ estado: 'DESCARTADO' }]);
    for (const x of [ana, f.marta]) expect((await ver(x)).intercambios).toEqual([]);
    expect(await codigo(contestar(carla, id, true))).toBe('409 NO_AHORA');
    expect(await codigo(f.marta.agente.post(ruta('/intercambios/incorporar')))).toBe('409 NADA_QUE_INCORPORAR');
    const otro = (await proponer(bruno, carla, [], ['Coche']).expect(201)).body.id;
    await carla.agente.delete(ruta(`/intercambios/${otro}`)).expect(404);
    await bruno.agente.delete(ruta(`/intercambios/${otro}`)).expect(204);
    expect((await ver(carla)).intercambios.filter((x) => x.id === otro)).toEqual([]);
  });

  it('probar no descubre cuánto puede aportar otra persona ni lo que no quiere', async () => {
    await vidal();
    // Bruno no puede aportar nada y no quiere las joyas; Ana dijo que no quería la finca
    const p: Prueba = (await proponer(ana, bruno, ['Piso'], ['Finca'], true).expect(200)).body;
    expect(p.posible).toBe(true);
    expect(JSON.stringify(p)).not.toMatch(/limite|aportacionMax|quiere|puntos/i);
    // La propia persona sí lee, al publicarse, que supera lo que indicó
    const { id } = (await proponer(ana, bruno, ['Piso'], []).expect(201)).body;
    await contestar(bruno, id, true).expect(204);
    await f.marta.agente.post(ruta('/intercambios/incorporar')).expect(204);
    const texto = async (a: Persona) => ((await f.ver(a, 'propuesta')) as MiPropuesta).publicada!.mia?.explicacion.join(' ') ?? '';
    expect(await texto(bruno)).toContain('por encima del máximo que indicaste');
    for (const t of await leerTodo(e, f, ana, b.Piso)) expect(t).not.toContain('por encima del máximo');
  });

  it('no salta una condición del testamento', async () => {
    await vidal({ previo: async () => void (await f.post(f.marta, 'condiciones', { herenciaId: f.herenciaId, tipo: 'BIEN_NO_PARA', bienes: [b.Reloj], participanteId: carla.id, clausula: 'Quinta' })) });
    expect((await proponer(bruno, carla, ['Reloj'], [], true).expect(200)).body.posible).toBe(false);
    expect(await codigo(proponer(bruno, carla, ['Reloj'], []))).toBe('409 NO_POSIBLE');
  });
});

describe('puesta en común', () => {
  const FECHA = '2027-01-15T17:00:00.000Z';
  const convocar = (a: Persona) => a.agente.post(ruta('/encuentros')).send({ fecha: FECHA, lugar: 'Casa de Ana' });
  const mover = (bien: string, a: { id: string }) => ({ bienId: b[bien], participanteId: a.id });

  it('se convoca, se prueba sobre la propuesta y termina con un resumen y otra versión', async () => {
    // Coordina Carla, que hereda: aquí solo hay bienes y dinero, así que también puede
    await vidal({ coordinaHereda: true });
    expect((await convocar(ana)).status).toBe(403);
    const { id } = (await convocar(f.marta).expect(201)).body;
    expect(await codigo(convocar(f.marta))).toBe('409 YA_HAY_UNA');
    expect((await ver(bruno)).encuentros).toMatchObject([{ id, fecha: FECHA, lugar: 'Casa de Ana', terminado: false, resumen: null }]);
    await f.post(ana, 'alegaciones', { asunto: 'REPARTO', herenciaId: f.herenciaId, texto: 'x' });
    expect((await ver(bruno)).temas).toEqual([]); // reservada
    await f.post(ana, 'alegaciones', { asunto: 'REPARTO', herenciaId: f.herenciaId, texto: 'y', paraTodos: true });
    expect((await ver(bruno)).temas).toMatchObject([{ tipo: 'ALEGACION' }]);

    const probar = (cambios: object[]) => f.marta.agente.post(ruta('/encuentros/prueba')).send({ cambios });
    const p: Prueba = (await probar([mover('Joyas', ana)]).expect(200)).body;
    expect(p.despues.find((x) => x.nombre === 'Ana')!.bienes.map((x) => x.nombre)).toEqual(['Piso', 'Joyas']);
    expect(p).not.toHaveProperty('despues.0.privado');
    expect((await probar([mover('Joyas', nora)])).status).toBe(404);
    expect((await ana.agente.post(ruta('/encuentros/prueba')).send({ cambios: [] })).status).toBe(403);

    const terminar = (d: object) => f.marta.agente.post(ruta(`/encuentros/${id}/resumen`)).send({ resumen: 'Ana se queda las joyas', asistentes: [ana.id, bruno.id], ...d });
    expect((await terminar({ asistentes: ['00000000-0000-4000-8000-000000000000'] })).status).toBe(400);
    await terminar({ cambios: [mover('Joyas', ana)] }).expect(204);
    expect((await deQuien(bruno)).Joyas).toBe('Ana');
    expect(await ver(bruno)).toMatchObject({ numero: 2, encuentros: [{ terminado: true, resumen: 'Ana se queda las joyas', asistentes: ['Ana', 'Bruno'], propuesta: 2 }] });
    expect((await f.ver(bruno, 'propuesta')).publicada.motivoAjuste).toBe('Se acordó en la puesta en común del 15 de enero de 2027.');
    expect(await codigo(terminar({}))).toBe('409 NO_AHORA');
    await expect(e.prisma.encuentro.update({ where: { id }, data: { resumen: 'otra cosa' } })).rejects.toThrow();
  });

  it('se puede anular, y sin cambios no publica nada', async () => {
    await vidal();
    const uno = (await convocar(f.marta).expect(201)).body.id;
    await f.marta.agente.delete(ruta(`/encuentros/${uno}`)).expect(204);
    const dos = (await convocar(f.marta).expect(201)).body.id;
    await f.marta.agente.post(ruta(`/encuentros/${dos}/resumen`)).send({ resumen: 'Seguimos igual', asistentes: [] }).expect(204);
    expect(await ver(ana)).toMatchObject({ numero: 1, encuentros: [{ terminado: true, propuesta: null }] });
  });
});

describe('documento con varias herencias', () => {
  it('compensa entre herencias, con legado y donación de los dos, y solo lo descarga quien las ve todas', async () => {
    f = await familia(e);
    [ana, bruno, carla] = [await f.unir('Ana'), await f.unir('Bruno'), await f.unir('Carla')];
    const madre = (await f.marta.agente.post(`${f.url}/herencias`).send({ ...HERENCIA, nombre: 'Madre' }).expect(201)).body.id as string;
    await f.cuotas(f.herenciaId, [ana.id, bruno.id]);
    await f.cuotas(madre, [ana.id, bruno.id, carla.id]);
    const de = (herenciaId: string, nombre: string, v: number, d: object = {}) => f.post(f.marta, 'bienes', crearBien(herenciaId, { nombre, valorCent: euros(v), ...d }));
    b = { Piso: await de(f.herenciaId, 'Piso', 200_000), Casa: await de(madre, 'Casa', 60_000), Anillo: await de(madre, 'Anillo', 3_000, { categoria: 'JOYA', cargaCent: 0 }) };
    await de(f.herenciaId, 'Cuenta', 200_000, { categoria: 'DINERO' });
    await de(madre, 'Ahorros', 240_000, { categoria: 'DINERO' });
    const condicion = (d: object) => f.post(f.marta, 'condiciones', { clausula: 'Tercera', bienes: [], ...d });
    await condicion({ herenciaId: madre, tipo: 'BIEN_PARA', bienes: [b.Anillo], participanteId: carla.id, aparte: true });
    await condicion({ herenciaId: f.herenciaId, tipo: 'DONACION', participanteId: ana.id, importeCent: 1_000_001, dispensa: false, otroDonante: { herenciaId: madre } });
    await condicion({ herenciaId: madre, tipo: 'DONACION', participanteId: bruno.id, importeCent: 500_000, dispensa: true });
    await f.abrirPreferencias();
    await responder(ana, 20_000, { Piso: 'MUCHO' });
    await responder(bruno, 20_000, { Casa: 'MUCHO' });
    await responder(carla, 0, { Casa: 'IGUAL' });
    await f.fase('PROPUESTA').expect(204);
    await publicar();
    await f.fase('ACEPTACION').expect(204);
    expect((await ver(carla)).herencias.map((h) => h.nombre)).toEqual(['Madre']);
    for (const x of [ana, bruno, carla]) expect((await aceptar(x)).status).toBe(204);
    await cerrar().expect(204);
    const d = (await datosDelDocumento()) as DatosAcuerdo;
    expect(d.herencias.map((h) => h.donaciones)).toEqual([[{ personaId: ana.id, importeCent: expect.any(Number) }], [{ personaId: ana.id, importeCent: expect.any(Number) }]]);
    expect(d.herencias.flatMap((h) => h.donaciones!).reduce((s, x) => s + x.importeCent, 0)).toBe(1_000_001);
    expect(d.asignaciones.find((x) => x.bienId === b.Anillo)).toMatchObject({ personaId: carla.id, aparte: true, clausula: 'Tercera' });
    await pdf(ana);
    await carla.agente.get(ruta('/documento')).expect(404);
    expect((await ver(carla)).hayDocumento).toBe(false);
  });
});

it('se lleva sus respuestas, y al eliminar el proceso no queda nada', async () => {
  await vidal();
  await ana.agente.post(ruta('/intercambios')).send({ conId: bruno.id, da: [], recibe: [b.Reloj] }).expect(201);
  await f.marta.agente.post(ruta('/encuentros')).send({ fecha: '2027-01-15T17:00:00Z', lugar: 'x' }).expect(201);
  const { encuentros } = await ver(f.marta);
  await f.marta.agente.post(ruta(`/encuentros/${encuentros[0].id}/resumen`)).send({ resumen: 'x', asistentes: [] }).expect(204);
  await f.fase('ACEPTACION').expect(204);
  await aceptar(ana);
  await alegar(bruno);
  const datos = await e.app.get(DatosService).de(await e.prisma.usuario.findUniqueOrThrow({ where: { email: ana.email } }));
  const suyo = datos.herencias.find((h) => 'respuestasAPropuestas' in h && h.respuestasAPropuestas.length)!;
  expect(suyo).toMatchObject({ respuestasAPropuestas: [{ version: 1, decision: 'ACEPTA' }], intercambios: [{ loPropuse: true }] });
  await e.prisma.$transaction((tx) => e.app.get(BorradoService).borrarProceso(tx, f.id));
  expect(await e.prisma.aceptacion.count({ where: { procesoId: f.id } })).toBe(0);
});
