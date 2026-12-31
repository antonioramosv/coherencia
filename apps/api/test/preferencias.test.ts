import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { documento } from '../src/app.ts';
import { arrancar, buzon, type Entorno, HERENCIA, type Persona } from './ayuda.ts';
import { type Familia, familia } from './ayuda-familia.ts';

let e: Entorno;
let f: Familia;
type Miembro = Awaited<ReturnType<Familia['unir']>>;
let [ana, bruno, notaria]: Miembro[] = [];
let bienes: string[];
beforeAll(async () => (e = await arrancar()));
afterAll(() => e.app.close());

/** Tres personas con cuota si quien coordina hereda; dos si no. Tres bienes y la fase abierta. */
const preparar = async (coordinaHereda: boolean, abrir = true) => {
  f = await familia(e);
  [ana, bruno, notaria] = [await f.unir('Ana'), await f.unir('Bruno'), await f.unir('Nora', 'OBSERVADOR')];
  await f.cuotas(f.herenciaId, [ana.id, bruno.id, ...(coordinaHereda ? [f.marta.id] : [])]);
  bienes = [await f.bien('Piso'), await f.bien('Coche', { categoria: 'VEHICULO', valorCent: 1_200_000 }), await f.bien('Reloj', { categoria: 'JOYA', valorCent: 90_000 })];
  if (abrir) await f.abrirPreferencias();
};
beforeEach(() => preparar(false));

const eleccion = (bienId: string, nivel: string, d: object = {}) => ({ bienId, nivel, ...d });
const guardar = (a: Persona, d: object = {}) => a.agente.put(`${f.url}/preferencias`).send({ version: null, enviar: true, aportacionMaxCent: 0, bienes: [], ...d });
const cerrar = () => f.fase('PROPUESTA');
const mias = (a: Persona) => f.ver(a, 'preferencias');
/** Datos que no pueden aparecer en ninguna parte. */
const SECRETOS = { privado: 'Allí murió papá, no se lo digas', compartido: 'Aprendí a conducir en él', aportacion: 7_654_321 };
const secretas = () => ({
  aportacionMaxCent: SECRETOS.aportacion,
  bienes: [eleccion(bienes[0], 'MUCHO', { motivo: SECRETOS.privado, compartiria: true }), eleccion(bienes[1], 'GUSTARIA', { motivo: SECRETOS.compartido, motivoCompartido: true }), eleccion(bienes[2], 'NO')],
});

describe('elegir y enviar', () => {
  it('ofrece lo que se puede pedir, con su parte y su cupo', async () => {
    const m = await mias(ana);
    expect(m.bienes.map((b: { nombre: string }) => b.nombre)).toEqual(['Piso', 'Coche', 'Reloj']);
    expect(m).toMatchObject({ abierta: true, parteCent: (15_000_000 + 1_200_000 + 90_000) / 2, cupo: 1, elecciones: [], version: null, enviadoEn: null, lasVeraQuienCoordina: true });
  });

  it('no ofrece el dinero, lo ya asignado, lo prohibido, lo que se vende ni lo de otra herencia', async () => {
    await preparar(false, false);
    const dinero = await f.bien('Cuenta', { categoria: 'DINERO' });
    await f.bien('Solar', { destino: 'VENDER' });
    const otra = (await f.marta.agente.post(`${f.url}/herencias`).send({ ...HERENCIA, nombre: 'Luis' }).expect(201)).body.id;
    await f.cuotas(otra, [bruno.id]);
    await f.bien('Finca', { herencias: [{ herenciaId: otra, num: 1, den: 1 }] });
    const c = { herenciaId: f.herenciaId, clausula: 'x' };
    await f.post(f.marta, 'condiciones', { ...c, tipo: 'BIEN_PARA', bienes: [bienes[0]], participanteId: bruno.id, aparte: true });
    await f.post(f.marta, 'condiciones', { ...c, tipo: 'BIEN_NO_PARA', bienes: [bienes[1]], participanteId: ana.id });
    await f.abrirPreferencias();
    const nombres = async (a: Persona) => (await mias(a)).bienes.map((b: { nombre: string }) => b.nombre);
    expect(await nombres(ana)).toEqual(['Reloj']);
    expect(await nombres(bruno)).toEqual(['Coche', 'Reloj', 'Finca']);
    for (const id of [dinero, bienes[0], bienes[1]]) await guardar(ana, { bienes: [eleccion(id, 'GUSTARIA')] }).expect(400);
  });

  it('el servidor calcula los puntos y no acepta los de la persona', async () => {
    await guardar(ana, { bienes: [{ ...eleccion(bienes[0], 'MUCHO'), puntos: 100 }, eleccion(bienes[1], 'GUSTARIA'), eleccion(bienes[2], 'NO')] }).expect(204);
    expect((await mias(ana)).elecciones.map((x: { puntos: number }) => x.puntos)).toEqual([75, 25, 0]);
  });

  it('respeta el cupo al enviar, y solo se comparte lo que se quiere', async () => {
    const dos = { bienes: [eleccion(bienes[0], 'MUCHO'), eleccion(bienes[1], 'MUCHO')] };
    expect((await guardar(ana, dos).expect(409)).body.codigo).toBe('CUPO');
    await guardar(ana, { ...dos, enviar: false }).expect(204);
    await guardar(bruno, { bienes: [eleccion(bienes[0], 'NO', { compartiria: true })] }).expect(400);
    await guardar(bruno, { aportacionMaxCent: 10.5 }).expect(400);
  });

  it('guarda el borrador, y lo enviado vale hasta que se envía otra cosa', async () => {
    await guardar(ana, { enviar: false, bienes: [eleccion(bienes[0], 'GUSTARIA')] }).expect(204);
    expect(await mias(ana)).toMatchObject({ version: 0, enviadoEn: null });
    await guardar(ana).expect(409); // versión antigua
    await guardar(ana, { version: 0, bienes: [eleccion(bienes[1], 'GUSTARIA')] }).expect(204);
    expect((await guardar(ana, { version: 1, enviar: false }).expect(409)).body.codigo).toBe('YA_ENVIADAS');
    await guardar(ana, { version: 1, bienes: [eleccion(bienes[2], 'GUSTARIA')] }).expect(204);
    expect((await mias(ana)).elecciones).toMatchObject([{ bienId: bienes[2], puntos: 100 }]);
  });

  it('tras cerrar la fase no se cambian, pero su autor las sigue viendo', async () => {
    await guardar(ana, secretas()).expect(204);
    await guardar(bruno).expect(204);
    await cerrar().expect(204);
    await guardar(ana, { version: 0 }).expect(409);
    expect(await mias(ana)).toMatchObject({ abierta: false, aportacionMaxCent: SECRETOS.aportacion });
  });

  it('quien no hereda no tiene preferencias', async () => {
    await f.marta.agente.get(`${f.url}/preferencias`).expect(403);
    await guardar(f.marta).expect(403);
    await notaria.agente.get(`${f.url}/preferencias`).expect(403);
    await guardar(notaria).expect(403);
  });
});

describe('cerrar la fase', () => {
  const atrasar = (dias: number) => e.prisma.$executeRaw`UPDATE recordatorio SET creado_en = creado_en - ${dias} * interval '1 day' WHERE participante_id = ${bruno.id}::uuid`;
  const recordar = (d: object = {}) => f.marta.agente.post(`${f.url}/preferencias/recordatorios`).send(d);

  it('hacen falta todas las respuestas, o dos recordatorios con tiempo para contestar', async () => {
    await guardar(ana).expect(204);
    expect((await cerrar().expect(409)).body.codigo).toBe('FALTAN_RESPUESTAS');
    const antes = buzon.length;
    await recordar().expect(204);
    expect(buzon.slice(antes).map((m) => m.para)).toEqual([bruno.email]);
    await recordar().expect(409);
    await atrasar(3);
    await recordar({ participanteId: bruno.id }).expect(204);
    await cerrar().expect(409);
    expect((await f.ver(f.marta, 'preferencias/seguimiento')).puedeCerrar).toBe(false);
    await atrasar(3);
    expect((await f.ver(f.marta, 'preferencias/seguimiento')).puedeCerrar).toBe(true);
    await cerrar().expect(204);
    expect((await f.ver(ana, 'actividad'))[0].accion).toBe('PREFERENCIAS_CERRADAS_SIN_RESPUESTA');
    expect((await f.ver(f.marta, 'preferencias/recibidas')).personas[1]).toEqual({ participanteId: bruno.id, enviado: false, aportacionMaxCent: 0, elecciones: [] });
  });

  it('un borrador sin enviar no cuenta', async () => {
    await guardar(ana).expect(204);
    await guardar(bruno, { ...secretas(), enviar: false }).expect(204);
    await recordar().expect(204);
    await atrasar(3);
    await recordar().expect(204);
    await atrasar(3);
    await cerrar().expect(204);
    expect((await f.ver(f.marta, 'preferencias/recibidas')).personas[1].elecciones).toEqual([]);
  });

  it('quien coordina y hereda no puede cerrar sin responder', async () => {
    await preparar(true);
    await guardar(ana).expect(204);
    await guardar(bruno).expect(204);
    expect((await cerrar().expect(409)).body.codigo).toBe('FALTAS_TU');
    await recordar({ participanteId: f.marta.id }).expect(409);
    await guardar(f.marta).expect(204);
    await cerrar().expect(204);
  });

  it('no se cierra con alegaciones pendientes', async () => {
    await guardar(ana).expect(204);
    await guardar(bruno).expect(204);
    await f.post(ana, 'alegaciones', { asunto: 'TESTAMENTO', herenciaId: f.herenciaId, texto: 'Falta una cláusula' });
    expect((await cerrar().expect(409)).body.codigo).toBe('FALTAN_DATOS');
    expect((await f.ver(f.marta, 'preferencias/seguimiento')).alegacionesPendientes).toBe(true);
  });

  it('a quien no aceptó la invitación, el recordatorio le lleva otra', async () => {
    await preparar(false, false);
    const email = `dario.${f.id}@ejemplo.es`;
    const dario = await f.post(f.marta, 'participantes', { nombre: 'Darío', rol: 'HEREDERO', email });
    await f.cuotas(f.herenciaId, [ana.id, dario]);
    await f.marta.agente.delete(`${f.url}/participantes/${bruno.id}`).expect(204);
    await f.abrirPreferencias();
    await e.prisma.$executeRaw`UPDATE invitacion SET creado_en = creado_en - interval '1 day' WHERE participante_id = ${dario}::uuid`;
    await f.marta.agente.post(`${f.url}/preferencias/recordatorios`).send({ participanteId: dario }).expect(204);
    expect(buzon.filter((m) => m.para === email).at(-1)!.texto).toContain('/invitacion#');
  });

  it('si se reabre el inventario, las respuestas se recuperan pero hay que revisarlas y enviarlas', async () => {
    await guardar(ana, secretas()).expect(204);
    await guardar(bruno).expect(204);
    await cerrar().expect(204);
    await f.fase('INVENTARIO').expect(204);
    await f.marta.agente.get(`${f.url}/preferencias/recibidas`).expect(403);
    await f.marta.agente.delete(`${f.url}/bienes/${bienes[1]}`).expect(204);
    await f.fase('PREFERENCIAS', { motivo: 'x' }).expect(204);
    const m = await mias(ana);
    expect(m).toMatchObject({ recuperadas: true, version: null, enviadoEn: null, aportacionMaxCent: SECRETOS.aportacion });
    expect(m.elecciones.map((x: { bienId: string }) => x.bienId)).toEqual([bienes[0], bienes[2]]);
    expect((await f.ver(f.marta, 'preferencias/seguimiento')).personas.map((x: { enviado: boolean }) => x.enviado)).toEqual([false, false]);
    await f.marta.agente.get(`${f.url}/preferencias/recibidas`).expect(403);
  });
});

describe('bienes que nadie quiere', () => {
  const decidir = (id: string, d: object) => f.marta.agente.put(`${f.url}/preferencias/sin-interes/${id}`).send({ motivo: 'Nadie lo quiere', ...d });
  const no = (...xs: string[]) => ({ bienes: xs.map((x) => eleccion(x, 'NO')) });

  it('se listan al cerrar y quien coordina decide qué se hace con cada uno', async () => {
    await guardar(ana, no(bienes[1], bienes[2])).expect(204);
    await guardar(bruno, no(bienes[2])).expect(204);
    await f.marta.agente.get(`${f.url}/preferencias/sin-interes`).expect(403);
    await decidir(bienes[2], { destino: 'VENDER' }).expect(403);
    await cerrar().expect(204);
    expect((await f.ver(f.marta, 'preferencias/sin-interes')).bienes).toEqual([
      { bienes: [{ id: bienes[2], nombre: 'Reloj' }], sePuedeVender: true, candidatos: [ana.id, bruno.id].sort(), decision: null },
    ]);
    await decidir(bienes[1], { destino: 'VENDER' }).expect(404);
    await decidir(bienes[2], { destino: 'ASIGNAR' }).expect(400);
    await decidir(bienes[2], { destino: 'ASIGNAR', participanteId: notaria.id }).expect(400);
    await decidir(bienes[2], { destino: 'DONAR' }).expect(204);
    await decidir(bienes[2], { destino: 'ASIGNAR', participanteId: ana.id }).expect(204);
    expect((await f.ver(f.marta, 'preferencias/sin-interes')).bienes[0].decision).toEqual({ destino: 'ASIGNAR', participanteId: ana.id, motivo: 'Nadie lo quiere' });
    await ana.agente.get(`${f.url}/preferencias/sin-interes`).expect(403);
    expect((await f.ver(ana, 'actividad')).map((x: { accion: string }) => x.accion)).not.toContain('DESTINO_DECIDIDO');
  });

  it('respeta la prohibición de vender y decide a la vez los que van juntos', async () => {
    await preparar(false, false);
    const c = { herenciaId: f.herenciaId, clausula: 'x' };
    await f.post(f.marta, 'condiciones', { ...c, tipo: 'JUNTOS', bienes: [bienes[1], bienes[2]] });
    await f.post(f.marta, 'condiciones', { ...c, tipo: 'NO_VENDER', bienes: [bienes[2]] });
    await f.abrirPreferencias();
    await guardar(ana, no(bienes[1])).expect(204);
    await guardar(bruno, no(bienes[2])).expect(204);
    await cerrar().expect(204);
    expect((await decidir(bienes[1], { destino: 'VENDER' }).expect(409)).body.codigo).toBe('NO_SE_PUEDE_VENDER');
    await decidir(bienes[1], { destino: 'DONAR' }).expect(204);
    expect(await e.prisma.decisionBien.count({ where: { bienId: { in: bienes } } })).toBe(2);
  });
});

/** Tabla de la sección 6 de la especificación, celda a celda. */
describe('tabla de privacidad', () => {
  /** Todo lo que puede leer una persona, de todas las rutas de lectura de la API. */
  const todoLoQueLee = async (a: Persona) => {
    const alegaciones = (await a.agente.get(`${f.url}/alegaciones`)).body as { id: string }[];
    const rutas = Object.entries(documento(e.app).paths).filter(([r, m]) => 'get' in m && (r.includes('{procesoId}') || r === '/api/procesos')).map(([r]) => r);
    expect(rutas.length).toBeGreaterThan(10);
    const textos: string[] = [];
    for (const r of rutas) {
      const url = r.replace('{procesoId}', f.id).replace('{alegacionId}', alegaciones[0]?.id ?? bienes[0]).replace(/\{\w+\}/g, bienes[0]);
      const x = await a.agente.get(url);
      textos.push(`${r} ${x.status} ${x.text ?? ''}`);
    }
    return textos;
  };
  const RASTROS = [SECRETOS.privado, SECRETOS.compartido, String(SECRETOS.aportacion), 'MUCHO', 'GUSTARIA', '"puntos"'];
  const sinRastro = async (a: Persona, rastros = RASTROS) => {
    for (const t of await todoLoQueLee(a)) for (const s of rastros) expect(t).not.toContain(s);
  };
  const responder = async (coordinaHereda: boolean) => {
    await preparar(coordinaHereda);
    await guardar(ana, secretas()).expect(204);
  };
  const cerrarTodo = async (coordinaHereda: boolean) => {
    await guardar(bruno).expect(204);
    if (coordinaHereda) await guardar(f.marta).expect(204);
    await cerrar().expect(204);
  };

  it.each([false, true])('inventario: lo ven todas las personas que participan (coordina y hereda: %s)', async (hereda) => {
    await preparar(hereda);
    for (const a of [f.marta, ana, bruno, notaria]) expect((await f.ver(a, 'inventario')).bienes).toHaveLength(3);
  });

  describe.each([['no hereda', false], ['hereda', true]] as const)('quien coordina %s', (_, hereda) => {
    it('fase abierta: nadie salvo su autor las ve, ni siquiera quien coordina', async () => {
      await responder(hereda);
      expect(await mias(ana)).toMatchObject({ aportacionMaxCent: SECRETOS.aportacion, elecciones: [{ motivo: SECRETOS.privado }, { motivo: SECRETOS.compartido }, {}] });
      for (const a of [f.marta, bruno, notaria]) {
        await a.agente.get(`${f.url}/preferencias/recibidas`).expect(403);
        await a.agente.get(`${f.url}/preferencias/sin-interes`).expect(403);
        await sinRastro(a);
        // Lo único que se sabe: quién ha enviado
        expect((await f.ver(a, 'preferencias/seguimiento')).personas.find((x: { participanteId: string }) => x.participanteId === ana.id).enviado).toBe(true);
      }
    });

    it('fase cerrada: preferencias, motivos y aportación, solo quien coordina sin heredar', async () => {
      await responder(hereda);
      await cerrarTodo(hereda);
      expect((await mias(ana)).elecciones[0].motivo).toBe(SECRETOS.privado);
      if (hereda) {
        await f.marta.agente.get(`${f.url}/preferencias/recibidas`).expect(403);
        // Las suyas sí las ve, así que solo se buscan los datos de Ana
        await sinRastro(f.marta, RASTROS.slice(0, 5));
      } else {
        const { personas } = await f.ver(f.marta, 'preferencias/recibidas');
        expect(personas[0]).toMatchObject({ participanteId: ana.id, enviado: true, aportacionMaxCent: SECRETOS.aportacion, elecciones: [{ motivo: SECRETOS.privado, puntos: 75 }, { motivo: SECRETOS.compartido, motivoCompartido: true, puntos: 25 }, { nivel: 'NO' }] });
      }
      // El motivo compartido llega a los demás al publicar la propuesta, que todavía no existe
      for (const a of [bruno, notaria]) {
        await a.agente.get(`${f.url}/preferencias/recibidas`).expect(403);
        await sinRastro(a, RASTROS.slice(0, 5));
      }
    });

    it('un borrador sin enviar solo consta como pendiente', async () => {
      await preparar(hereda);
      await guardar(ana, { ...secretas(), enviar: false }).expect(204);
      for (const a of [f.marta, bruno, notaria]) {
        await sinRastro(a);
        expect((await f.ver(a, 'preferencias/seguimiento')).personas.some((x: { enviado: boolean }) => x.enviado)).toBe(false);
      }
    });

    it('alegaciones: la reservada, su autor y quien coordina; la abierta, a quien le afecta y quien observa', async () => {
      await preparar(hereda);
      const alega = (paraTodos: boolean) => f.post(ana, 'alegaciones', { asunto: 'VALOR', bienId: bienes[0], texto: 'Vale menos', paraTodos });
      const [reservada, abierta] = [await alega(false), await alega(true)];
      const ve = async (a: Persona) => (await f.ver(a, 'alegaciones')).map((x: { id: string }) => x.id).sort();
      for (const a of [f.marta, ana]) expect(await ve(a)).toEqual([reservada, abierta].sort());
      for (const a of [bruno, notaria]) {
        expect(await ve(a)).toEqual([abierta]);
        await a.agente.get(`${f.url}/alegaciones/${reservada}/historial`).expect(404);
      }
    });

    it('acuerdos: abiertos, quien coordina solo sabe quién ha respondido; cerrados, se ven todas las respuestas', async () => {
      await preparar(hereda);
      const id = await f.post(ana, 'alegaciones', { asunto: 'VALOR', bienId: bienes[0], texto: 'Vale menos' });
      await f.marta.agente.post(`${f.url}/alegaciones/${id}/acuerdos`).send({ propuesta: '140.000 €' }).expect((r) => expect(r.status).toBeLessThan(300));
      const acuerdo = async (a: Persona) => (await f.ver(a, 'alegaciones'))[0].acuerdos[0];
      const { id: acuerdoId } = await acuerdo(ana);
      const responde = (a: Persona, d: object) => a.agente.post(`${f.url}/alegaciones/${id}/acuerdos/${acuerdoId}/respuesta`).send(d).expect((r) => expect(r.status).toBeLessThan(300));
      await responde(bruno, { conforme: false, motivo: 'Es bajo' });
      const deBruno = async (a: Persona) => (await acuerdo(a)).partes.find((x: { participanteId: string }) => x.participanteId === bruno.id);
      expect(await deBruno(bruno)).toMatchObject({ respuesta: 'NO_CONFORME', motivo: 'Es bajo' });
      expect(await deBruno(f.marta)).toMatchObject({ respuesta: null, motivo: null, respondidoEn: expect.any(String) });
      for (const a of [ana, notaria]) expect(JSON.stringify(await acuerdo(a))).not.toMatch(/NO_CONFORME|Es bajo/);
      await responde(ana, { conforme: true });
      for (const a of [f.marta, ana, notaria]) expect(await deBruno(a)).toMatchObject({ respuesta: 'NO_CONFORME', motivo: 'Es bajo' });
    });
  });

  it('en pausa o sin acuerdo siguen secretas', async () => {
    await responder(false);
    for (const fase of ['PAUSADO', 'SIN_ACUERDO', 'INVENTARIO'] as const) {
      await e.prisma.proceso.update({ where: { id: f.id }, data: { fase } });
      await f.marta.agente.get(`${f.url}/preferencias/recibidas`).expect(403);
      await f.marta.agente.get(`${f.url}/preferencias/sin-interes`).expect(403);
    }
  });

  it('no dejan rastro en eventos, correos ni registros del servidor', async () => {
    await preparar(true);
    const antes = buzon.length;
    const salida: string[] = [];
    const original = [process.stdout.write, process.stderr.write] as const;
    const espia = ((x: string | Uint8Array) => { salida.push(String(x)); return true; }) as typeof process.stdout.write;
    [process.stdout.write, process.stderr.write] = [espia, espia];
    try {
      await guardar(ana, { ...secretas(), aportacionMaxCent: -SECRETOS.aportacion }).expect(400);
      await guardar(ana, { ...secretas(), version: 9 }).expect(409);
      await guardar(ana, secretas()).expect(204);
      await guardar(ana, { ...secretas(), version: 0 }).expect(204);
      await guardar(bruno).expect(204);
      await guardar(f.marta).expect(204);
      await cerrar().expect(204);
    } finally {
      [process.stdout.write, process.stderr.write] = original;
    }
    const eventos = await e.prisma.evento.findMany({ where: { procesoId: f.id } });
    expect(eventos.filter((x) => x.accion === 'PREFERENCIAS_ENVIADAS' && x.actorId === ana.id)).toHaveLength(1); // cambiarlas no se anuncia
    const donde = [JSON.stringify(eventos), JSON.stringify(buzon.slice(antes)), salida.join('')];
    for (const t of donde) for (const s of [...RASTROS, 'Piso', 'Reloj']) expect(t).not.toContain(s);
  });
});
