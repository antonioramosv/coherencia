import type { Avisos, Borrador, MiPropuesta, ParteDePersona, Taller } from '@coherencia/comun';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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
type Elige = Record<string, string | object>;
const responder = (a: Persona, aportaEuros: number, elige: Elige) =>
  a.agente.put(`${f.url}/preferencias`).send({
    version: null, enviar: true, aportacionMaxCent: euros(aportaEuros),
    bienes: Object.entries(elige).map(([n, x]) => ({ bienId: b[n], ...(typeof x === 'string' ? { nivel: x } : x) })),
  }).expect(204);
const taller = (): Promise<Taller> => f.ver(f.marta, 'propuesta/taller');
const calcular = (d: object = {}) => f.marta.agente.post(`${f.url}/propuesta/calcular`).send(d);
const borrador = async () => {
  await calcular().expect(204);
  return (await taller()).borrador!;
};
type Reparto = Extract<Borrador['resultado'], { tipo: 'REPARTO' }>;
type Sin = Extract<Borrador['resultado'], { tipo: 'SIN_SOLUCION' }>;
const publicar = (version: number, motivo?: string) => f.marta.agente.post(`${f.url}/propuesta/publicar`).send({ version, motivo });
const calcularYPublicar = async () => publicar((await borrador()).version).expect(204);
const mover = (version: number, bien: string, a: { id: string }) => f.marta.agente.put(`${f.url}/propuesta/mover`).send({ version, bienId: b[bien], participanteId: a.id });
const destino = (bien: string, d: object) => f.marta.agente.put(`${f.url}/propuesta/destinos/${b[bien]}`).send({ motivo: 'Lo hablamos', ...d });
const suya = async (a: Persona, q = ''): Promise<MiPropuesta> => f.ver(a, `propuesta${q}`);
const resumen = (ps: ParteDePersona[]) => Object.fromEntries(ps.map((p) => [p.nombre, [p.bienes.map((x) => x.nombre).sort(), p.valorBienesCent / 100, p.importeCent / 100]]));

/** Lo de este proceso en la campana. */
const campana = async (a: Persona) => {
  const x: Avisos = (await a.agente.get('/api/yo/avisos').expect(200)).body;
  const deEste = (y: { proceso: { id: string } }) => y.proceso.id === f.id;
  return { pendientes: x.pendientes.filter(deEste).map((y) => y.tipo), novedades: x.novedades.filter(deEste).map((y) => y.accion) };
};

const SECRETO = { privado: 'Allí murió papá, no se lo digas', compartido: 'Aprendí a conducir en él' };
/** Los del caso 4.7, con niveles en vez de puntos. */
const QUIERE: Record<string, Elige> = {
  ana: { Piso: { nivel: 'MUCHO', motivo: SECRETO.privado }, Joyas: 'GUSTARIA', Finca: 'NO' },
  bruno: { Finca: 'MUCHO', Reloj: 'MUCHO', Piso: 'GUSTARIA' },
  carla: { Coche: { nivel: 'MUCHO', motivo: SECRETO.compartido, motivoCompartido: true }, Joyas: 'MUCHO', Piano: 'GUSTARIA' },
};
/** Caso 4.7: tres personas a partes iguales, 330.000 €. */
const familiaVidal = async (aportan: [number, number, number], coordinaHereda = false, quiere = QUIERE) => {
  f = await familia(e);
  [ana, bruno] = [await f.unir('Ana'), await f.unir('Bruno')];
  carla = coordinaHereda ? { ...f.marta } : await f.unir('Carla');
  nora = await f.unir('Nora', 'OBSERVADOR');
  await f.cuotas(f.herenciaId, [ana.id, bruno.id, carla.id]);
  b = {};
  for (const [n, v, categoria] of [['Piso', 150_000, 'INMUEBLE'], ['Finca', 60_000, 'INMUEBLE'], ['Coche', 12_000, 'VEHICULO'], ['Joyas', 9_000, 'JOYA'], ['Piano', 3_000, 'OTRO'], ['Reloj', 6_000, 'JOYA']] as const)
    b[n] = await f.bien(n, { categoria, valorCent: euros(v) });
  await f.bien('Cuenta', { categoria: 'DINERO', valorCent: euros(90_000) });
  await f.abrirPreferencias();
  await responder(ana, aportan[0], quiere.ana);
  await responder(bruno, aportan[1], quiere.bruno);
  await responder(carla, aportan[2], quiere.carla);
  await f.fase('PROPUESTA').expect(204);
};
/** Dos herencias, padre y madre, y dos personas. */
const casoC = async (coordinaHereda = false) => {
  f = await familia(e);
  ana = await f.unir('Ana');
  bruno = coordinaHereda ? { ...f.marta } : await f.unir('Bruno');
  const madre = (await f.marta.agente.post(`${f.url}/herencias`).send({ ...HERENCIA, nombre: 'Madre' }).expect(201)).body.id as string;
  await f.cuotas(f.herenciaId, [ana.id, bruno.id]);
  await f.cuotas(madre, [ana.id, bruno.id]);
  const de = (herenciaId: string, n: string, v: number, categoria = 'INMUEBLE') => f.post(f.marta, 'bienes', crearBien(herenciaId, { nombre: n, valorCent: euros(v), categoria }));
  b = { Piso: await de(f.herenciaId, 'Piso', 200_000), Casa: await de(madre, 'Casa', 180_000) };
  await de(madre, 'Cuenta', 20_000, 'DINERO');
  await f.abrirPreferencias();
  await responder(ana, 0, { Piso: 'MUCHO', Casa: 'GUSTARIA' });
  await responder(bruno, 0, { Casa: 'MUCHO', Piso: 'GUSTARIA' });
  await f.fase('PROPUESTA').expect(204);
};

describe('casos de la especificación', () => {
  const CASO_A = { Ana: [['Piso'], 150_000, -40_000], Bruno: [['Finca', 'Reloj'], 66_000, 44_000], Carla: [['Coche', 'Joyas', 'Piano'], 24_000, 86_000] };

  it('caso A: se calcula, se publica y cada persona lo ve', async () => {
    await familiaVidal([40_000, 0, 0]);
    expect(await suya(ana)).toMatchObject({ versiones: [], publicada: null, aportacion: null, compartir: [] });
    const x = await borrador();
    const r = x.resultado as Reparto;
    expect(x).toMatchObject({ alDia: true, ajustada: false, resultado: { publicable: true, optimo: true, problemas: [], dineroCent: euros(90_000) } });
    expect(resumen(r.personas)).toEqual(CASO_A);
    expect(r.personas.find((p) => p.nombre === 'Ana')!.privado).toMatchObject({ aportacionMaxCent: euros(40_000), superaLimite: false });
    // Hasta que se publica nadie más sabe nada
    expect(await suya(ana)).toMatchObject({ publicada: null });
    expect((await f.detalle()).hayPropuesta).toBe(false);
    expect((await campana(f.marta)).pendientes).toEqual(['PREPARAR_PROPUESTA']);
    expect((await campana(ana)).pendientes).toEqual([]);
    const antes = buzon.length;
    await publicar(x.version).expect(204);
    const p = (await suya(ana)).publicada!;
    expect(p).toMatchObject({ numero: 1, vigente: true, ajustada: false, fuera: [], hayMasHerencias: false });
    expect(resumen(p.personas)).toEqual(CASO_A);
    expect(p.personas.reduce((s, y) => s + y.importeCent, 0)).toBe(euros(90_000));
    expect(p.mia!.explicacion.length).toBeGreaterThan(0);
    expect((await f.ver(ana, '')).hayPropuesta).toBe(true);
    expect((await campana(ana)).novedades[0]).toBe('PROPUESTA_PUBLICADA');
    expect((await campana(f.marta)).pendientes).toEqual([]);
    expect((await taller()).borrador).toBeNull();
    expect((await f.ver(ana, 'actividad'))[0].accion).toBe('PROPUESTA_PUBLICADA');
    await new Promise((s) => setTimeout(s, 50));
    const correos = buzon.slice(antes);
    expect(correos.map((m) => m.para).sort()).toEqual([ana, bruno, carla, nora].map((y) => y.email).sort());
    for (const m of correos) expect(JSON.stringify(m)).not.toMatch(/Piso|€|\d{2}\.\d{3}/);
  });

  it('caso B: faltan 20.000 €, y se arregla cuando alguien puede aportar más', async () => {
    await familiaVidal([20_000, 20_000, 20_000]);
    let x = await borrador();
    const r = x.resultado as Sin;
    expect(r).toMatchObject({ tipo: 'SIN_SOLUCION', faltaCent: euros(20_000), porAportaciones: true, aportacionPedida: false });
    expect(r.vender.map((v) => v.bienes.map((y) => y.nombre))).toContainEqual(['Piso']);
    expect((await publicar(x.version).expect(409)).body.codigo).toBe('NO_PUBLICABLE');

    const subir = (a: Persona, n: number) => a.agente.put(`${f.url}/propuesta/aportacion`).send({ aportacionMaxCent: euros(n) });
    await subir(ana, 40_000).expect(409); // nadie lo ha pedido
    await f.marta.agente.post(`${f.url}/propuesta/aportaciones`).expect(204);
    await f.marta.agente.post(`${f.url}/propuesta/aportaciones`).expect(409);
    expect((await suya(ana)).aportacion).toEqual({ actualCent: euros(20_000), parteCent: euros(110_000), revisada: false });
    expect((await f.ver(ana, '')).tePreguntan).toBe(true);
    // Revisarla es voluntario: se cuenta, pero no queda como pendiente
    expect(await campana(ana)).toMatchObject({ pendientes: [], novedades: ['APORTACION_PEDIDA', ...(await campana(bruno)).novedades.slice(1)] });
    expect(await suya(nora)).toMatchObject({ aportacion: null });
    expect((await subir(ana, 10_000).expect(409)).body.codigo).toBe('APORTACION_MENOR');
    await subir(nora, 40_000).expect(403);
    // Dejarla igual también es contestar, y no se nota desde fuera
    const taller1 = await taller();
    await subir(bruno, 20_000).expect(204);
    expect((await suya(bruno)).aportacion).toMatchObject({ revisada: true });
    expect((await f.ver(bruno, '')).tePreguntan).toBe(false);
    expect((await f.ver(ana, '')).tePreguntan).toBe(true);
    expect(await taller()).toEqual(taller1);
    expect(JSON.stringify(await f.detalle())).not.toMatch(/revisada/i);
    await subir(ana, 40_000).expect(204);
    expect((await f.ver(ana, '')).tePreguntan).toBe(false);
    // Nadie sabe quién la ha cambiado
    for (const a of [f.marta, bruno, nora]) expect(JSON.stringify((await f.ver(a, 'actividad'))[0])).not.toContain(ana.id);
    expect((await taller()).borrador!.alDia).toBe(false);
    x = await borrador();
    expect(resumen((x.resultado as Reparto).personas)).toEqual(CASO_A);
  });

  it('caso B: también se arregla vendiendo el piso, y se puede deshacer', async () => {
    await familiaVidal([20_000, 20_000, 20_000]);
    await destino('Piso', { destino: 'VENDER' }).expect(404); // aún no consta que haga falta
    await borrador();
    await destino('Coche', { destino: 'DONAR' }).expect(404);
    await destino('Piso', { destino: 'VENDER' }).expect(204);
    const r = (await borrador()).resultado as Reparto;
    expect(r).toMatchObject({ tipo: 'REPARTO', publicable: true, dependeDeVentas: true, fuera: [{ nombre: 'Piso', destino: 'VENDER', motivo: 'Lo hablamos' }] });
    // Alguien lo quiere: asignarlo a dedo sería saltarse el reparto
    expect((await destino('Piso', { destino: 'ASIGNAR', participanteId: bruno.id }).expect(409)).body.codigo).toBe('SOLO_VENDER');
    await f.marta.agente.delete(`${f.url}/propuesta/destinos/${b.Piso}`).expect(204);
    expect((await borrador()).resultado.tipo).toBe('SIN_SOLUCION');
  });

  it('caso C: dos herencias que solo cuadran juntas', async () => {
    await casoC();
    const x = await borrador();
    const r = x.resultado as Reparto;
    expect(resumen(r.personas)).toEqual({ Ana: [['Piso'], 200_000, 0], Bruno: [['Casa'], 180_000, 20_000] });
    expect(r.avisos.join(' ')).toMatch(/impuestos/i);
    await publicar(x.version).expect(204);
    const p = (await suya(ana)).publicada!;
    expect(p.mia!.porHerencia).toHaveLength(2);
    expect(p.mia!.satisfaccion!.minimo).toBeNull();
  });
});

describe('lo que nadie quiere', () => {
  const sinPiano = { ...QUIERE, ana: { ...QUIERE.ana, Piano: 'NO' }, bruno: { ...QUIERE.bruno, Piano: 'NO' }, carla: { Coche: 'MUCHO', Joyas: 'MUCHO', Piano: 'NO' } };
  it('se propone para la venta sin que nadie lo decida, y se puede cambiar', async () => {
    await familiaVidal([40_000, 0, 0], false, sinPiano);
    let x = await borrador();
    expect(x.resultado).toMatchObject({ publicable: true, dependeDeVentas: true, fuera: [{ nombre: 'Piano', destino: 'VENDER', motivo: null }] });
    await destino('Piano', { destino: 'ASIGNAR', participanteId: carla.id }).expect(204);
    expect((await taller()).borrador!.alDia).toBe(false);
    expect((await publicar(x.version).expect(409)).body.codigo).toBe('DESFASADA');
    x = await borrador();
    const c = (x.resultado as Reparto).personas.find((p) => p.nombre === 'Carla')!;
    expect(c.bienes.find((y) => y.nombre === 'Piano')).toMatchObject({ fijo: true });
    expect(c.privado!.explicacion.join(' ')).toContain('Lo hablamos');
    await mover(x.version, 'Piano', ana).expect(404);
    await f.marta.agente.delete(`${f.url}/propuesta/destinos/${b.Piano}`).expect(204);
    expect((await borrador()).resultado).toMatchObject({ fuera: [{ nombre: 'Piano' }] });
  });
});

describe('ajustar a mano', () => {
  it('muestra las cuentas al momento, no deja publicar fuera de los límites y pide el motivo', async () => {
    await familiaVidal([40_000, 0, 0]);
    let x = await borrador();
    await mover(x.version, 'Piso', bruno).expect(204);
    x = (await taller()).borrador!;
    expect(x).toMatchObject({ ajustada: true, resultado: { publicable: false } });
    expect((x.resultado as Reparto).problemas).toContain('Bruno aportaría más de lo que indicó.');
    await publicar(x.version, 'x').expect(409);
    await mover(x.version, 'Piso', ana).expect(204);
    await mover(x.version, 'Reloj', carla).expect(409); // versión antigua
    x = (await taller()).borrador!;
    await mover(x.version, 'Finca', ana).expect(204);
    x = (await taller()).borrador!;
    expect((x.resultado as Reparto).problemas).toContain('Ana no quiere Finca.');
    await mover(x.version, 'Finca', bruno).expect(204);
    x = (await taller()).borrador!;
    await mover(x.version, 'Reloj', carla).expect(204);
    x = (await taller()).borrador!;
    const r = x.resultado as Reparto;
    expect(resumen(r.personas).Carla).toEqual([['Coche', 'Joyas', 'Piano', 'Reloj'], 30_000, 80_000]);
    expect(r.personas.reduce((s, p) => s + p.importeCent, 0)).toBe(r.dineroCent);
    expect((await publicar(x.version).expect(409)).body.codigo).toBe('FALTA_MOTIVO');
    await publicar(x.version, 'Bruno prefiere que lo tenga Carla').expect(204);
    expect((await suya(ana)).publicada).toMatchObject({ ajustada: true, motivoAjuste: 'Bruno prefiere que lo tenga Carla' });
  });

  it('quien coordina y hereda no puede', async () => {
    await familiaVidal([40_000, 0, 0], true);
    const x = await borrador();
    expect((await taller()).puedeAjustar).toBe(false);
    for (const [n, a] of [['Piso', ana], ['Reloj', carla]] as const) expect((await mover(x.version, n, a).expect(403)).body.codigo).toBe('TAMBIEN_HEREDAS');
  });
});

describe('versiones', () => {
  it('se conservan, no se pueden cambiar y solo vale la última con el inventario actual', async () => {
    await familiaVidal([40_000, 0, 0]);
    await calcularYPublicar();
    await calcularYPublicar();
    const m = await suya(ana);
    expect(m.versiones.map((v) => v.numero)).toEqual([2, 1]);
    expect(m.publicada).toMatchObject({ numero: 2, vigente: true });
    expect((await suya(ana, '?version=1')).publicada).toMatchObject({ numero: 1, vigente: false });
    await ana.agente.get(`${f.url}/propuesta?version=3`).expect(404);
    await expect(e.prisma.propuesta.updateMany({ where: { procesoId: f.id, numero: 1 }, data: { publicable: false } })).rejects.toThrow();
    await expect(e.prisma.propuesta.deleteMany({ where: { procesoId: f.id } })).rejects.toThrow();
    await borrador();
    await f.fase('INVENTARIO').expect(204);
    expect(await e.prisma.propuesta.count({ where: { procesoId: f.id, publicadaEn: null } })).toBe(0);
    expect((await suya(ana)).publicada).toMatchObject({ numero: 2, vigente: false });
    await calcular().expect(409);
    await f.marta.agente.get(`${f.url}/propuesta/taller`).expect(409);
  });

  it('dos publicaciones a la vez dan una sola versión', async () => {
    await familiaVidal([40_000, 0, 0]);
    const { version } = await borrador();
    const rs = await Promise.all([publicar(version), publicar(version)]);
    expect(rs.map((r) => r.status).sort()).toEqual([204, 409]);
    await Promise.all([calcular(), calcular()]);
    expect(await e.prisma.propuesta.count({ where: { procesoId: f.id } })).toBe(2);
  });
});

it('borrar el proceso se lleva las propuestas, y la copia de datos solo lleva la parte propia', async () => {
  await familiaVidal([40_000, 0, 0]);
  await calcularYPublicar();
  await borrador();
  const u = await e.prisma.usuario.findUniqueOrThrow({ where: { email: bruno.email } });
  const copia = JSON.stringify(await e.app.get(DatosService).de(u));
  expect(copia).toContain('"propuestas":[{"version":1');
  for (const x of ['Ana', 'Carla', SECRETO.privado]) expect(copia).not.toContain(x);
  await e.prisma.$transaction((tx) => e.app.get(BorradoService).borrarProceso(tx, f.id));
  expect(await e.prisma.propuesta.count({ where: { procesoId: f.id } })).toBe(0);
});

describe('compartir un bien', () => {
  const COMPARTE = { nivel: 'MUCHO', compartiria: true };
  const preparar = async () => {
    await familiaVidal([0, 0, 40_000], false, { ana: { Finca: COMPARTE }, bruno: { Finca: COMPARTE }, carla: { Piso: 'MUCHO' } });
    const r = (await borrador()).resultado as Reparto;
    expect(r.compartir.map((o) => o.bien)).toEqual(['Finca']);
    await f.marta.agente.post(`${f.url}/propuesta/compartir`).send({ bienId: b.Finca }).expect(204);
    await f.marta.agente.post(`${f.url}/propuesta/compartir`).send({ bienId: b.Finca }).expect(409);
  };
  const contestar = async (a: Persona, acepta: boolean, id?: string) => a.agente.put(`${f.url}/propuesta/compartir/${id ?? (await suya(a)).compartir[0].id}`).send({ acepta });

  it('hace falta el sí de cada una', async () => {
    await preparar();
    const { compartir } = await suya(ana);
    expect(compartir).toMatchObject([{ bien: 'Finca', num: 1, den: 2, con: ['Bruno'], respuesta: null }]);
    expect((await suya(carla)).compartir).toEqual([]);
    expect([(await campana(ana)).pendientes, (await campana(carla)).pendientes]).toEqual([['RESPONDER_COMPARTIR'], []]);
    expect((await contestar(carla, true, compartir[0].id)).status).toBe(404);
    expect((await contestar(ana, true)).status).toBe(204);
    expect([(await campana(ana)).pendientes, (await campana(bruno)).pendientes]).toEqual([[], ['RESPONDER_COMPARTIR']]);
    expect((await taller()).preguntas).toEqual([{ bienId: b.Finca, bien: 'Finca', estado: 'PENDIENTE' }]);
    expect((await contestar(bruno, true)).status).toBe(204);
    const t = await taller();
    expect(t.preguntas[0].estado).toBe('CONFIRMADA');
    expect(t.borrador!.alDia).toBe(false);
    const r = (await borrador()).resultado as Reparto;
    expect(r.personas.find((p) => p.nombre === 'Ana')!.bienes.find((x) => x.nombre === 'Finca')).toMatchObject({ fijo: true, compartido: { num: 1, den: 2, con: ['Bruno'] } });
  });

  it('con un no se descarta, sin decir de quién es', async () => {
    await preparar();
    expect((await contestar(ana, false)).status).toBe(204);
    expect((await taller()).preguntas[0].estado).toBe('DESCARTADA');
    expect((await suya(bruno)).compartir).toEqual([]);
    const evento = (await f.ver(f.marta, 'actividad'))[0];
    expect(evento.accion).toBe('COMPARTIR_DESCARTADO');
    expect(JSON.stringify(evento)).not.toMatch(new RegExp(`${ana.id}|"Ana"`));
    expect((await f.ver(bruno, 'actividad')).map((x: { accion: string }) => x.accion).join()).not.toContain('COMPARTIR');
    expect((await campana(f.marta)).novedades[0]).toBe('COMPARTIR_DESCARTADO');
    expect((await campana(bruno)).novedades.join()).not.toContain('COMPARTIR');
  });
});

describe('privacidad', () => {
  const nada = async (a: Persona, rastros: string[]) => {
    for (const t of await leerTodo(e, f, a, b.Piso)) for (const s of rastros) expect(t).not.toContain(s);
  };

  it('cada persona ve solo su explicación; el motivo compartido llega al publicar, y no a quien observa', async () => {
    await familiaVidal([40_000, 0, 0]);
    await borrador();
    for (const a of [ana, bruno, nora]) {
      await a.agente.get(`${f.url}/propuesta/taller`).expect(403);
      await nada(a, [SECRETO.compartido]);
    }
    await calcularYPublicar();
    const [deAna, deBruno, deNora] = [await suya(ana), await suya(bruno), await suya(nora)];
    expect(deAna.publicada!.motivos).toEqual([{ bienId: b.Coche, bien: 'Coche', persona: 'Carla', texto: SECRETO.compartido }]);
    expect(deNora.publicada).toMatchObject({ mia: null, motivos: [] });
    expect(deBruno.publicada!.mia!.participanteId).toBe(bruno.id);
    expect(deBruno.publicada!.mia!.explicacion).not.toEqual(deAna.publicada!.mia!.explicacion);
    for (const a of [bruno, nora]) await nada(a, [SECRETO.privado, String(euros(40_000)) + ',"elecciones', 'prefiereLoDe', 'noQuiere', '"entrada"', ...deAna.publicada!.mia!.explicacion.filter((x) => !deBruno.publicada!.mia!.explicacion.includes(x))]);
  });

  it('quien coordina y hereda no recibe nada que salga de las preferencias ajenas', async () => {
    await familiaVidal([40_000, 0, 0], true);
    const r = (await borrador()).resultado as Reparto;
    expect(r.personas.every((p) => p.privado === null)).toBe(true);
    expect(r).toMatchObject({ problemas: [], compartir: [] });
    await nada(f.marta, [SECRETO.privado, String(euros(40_000)) + ',"supera', 'prefiereLoDe']);
    await familiaVidal([20_000, 0, 0], true);
    const sin = (await borrador()).resultado as Sin;
    expect(sin).toMatchObject({ faltaCent: null, salidas: [], causas: ['Todavía no hay un reparto posible con lo que cada persona ha dicho que puede aportar.'] });
    expect(JSON.stringify(sin)).not.toMatch(/20\.000|40\.000|Ana|Bruno/);
  });

  it('con dos personas nadie puede deducir el dato de la otra', async () => {
    await casoC(true);
    const x = await borrador();
    expect(JSON.stringify(x)).not.toMatch(/satisf|puntos/i);
    await publicar(x.version).expect(204);
    for (const a of [ana, f.marta]) expect((await suya(a)).publicada!.mia!.satisfaccion).toMatchObject({ minimo: null });
  });

  it('quien representa con intereses propios no ve los datos de esa persona ni responde por ella', async () => {
    f = await familia(e);
    ana = await f.unir('Ana');
    const menorId = await f.anadir({ nombre: 'Leo', rol: 'HEREDERO' });
    const tutora = await f.unir('Tere', 'REPRESENTANTE', { representaAId: menorId, interesPropio: false });
    await f.cuotas(f.herenciaId, [ana.id, menorId]);
    b = { Piso: await f.bien('Piso'), Coche: await f.bien('Coche', { categoria: 'VEHICULO' }) };
    await f.abrirPreferencias();
    await responder(ana, 0, { Piso: 'MUCHO' });
    await responder(tutora, 0, { Coche: 'MUCHO' });
    await f.fase('PROPUESTA').expect(204);
    await calcularYPublicar();
    expect((await suya(tutora)).publicada!.mia!.participanteId).toBe(menorId);
    await e.prisma.participante.update({ where: { id: tutora.id }, data: { interesPropio: true } });
    expect(await suya(tutora)).toMatchObject({ aportacion: null, compartir: [], publicada: { mia: null } });
  });

  it('quien solo hereda en una herencia no ve los bienes ni el dinero de la otra', async () => {
    f = await familia(e);
    [ana, bruno] = [await f.unir('Ana'), await f.unir('Bruno')];
    const otra = (await f.marta.agente.post(`${f.url}/herencias`).send({ ...HERENCIA, nombre: 'Tío Luis' }).expect(201)).body.id as string;
    await f.cuotas(f.herenciaId, [ana.id, bruno.id]);
    await f.cuotas(otra, [bruno.id]);
    b = { Piso: await f.bien('Piso', { valorCent: euros(100_000) }), Local: await f.bien('Local', { valorCent: euros(100_000) }) };
    const finca = await f.post(f.marta, 'bienes', crearBien(otra, { nombre: 'Finca oculta', valorCent: 7_777_700 }));
    b.Finca = finca;
    await f.abrirPreferencias();
    await responder(ana, 0, { Piso: 'MUCHO' });
    await responder(bruno, 0, { Local: 'MUCHO', Finca: 'GUSTARIA' });
    await f.fase('PROPUESTA').expect(204);
    await calcularYPublicar();
    const p = (await suya(ana)).publicada!;
    expect(p.hayMasHerencias).toBe(true);
    expect(resumen(p.personas)).toEqual({ Ana: [['Piso'], 100_000, 0], Bruno: [['Local'], 100_000, 0] });
    await nada(ana, ['Finca oculta', '7777700', finca]);
    expect((await suya(bruno)).publicada!.personas.find((x) => x.nombre === 'Bruno')!.bienes).toHaveLength(2);
  });

  it('ni eventos ni registros llevan preferencias o importes', async () => {
    const salida: string[] = [];
    const original = [process.stdout.write, process.stderr.write] as const;
    const espia = ((x: string | Uint8Array) => { salida.push(String(x)); return true; }) as typeof process.stdout.write;
    const antes = buzon.length;
    [process.stdout.write, process.stderr.write] = [espia, espia];
    try {
      await familiaVidal([20_000, 0, 0]);
      const x = await borrador();
      await publicar(x.version).expect(409);
      await f.marta.agente.post(`${f.url}/propuesta/aportaciones`).expect(204);
      await ana.agente.put(`${f.url}/propuesta/aportacion`).send({ aportacionMaxCent: 1 }).expect(409);
      await ana.agente.put(`${f.url}/propuesta/aportacion`).send({ aportacionMaxCent: euros(40_000) }).expect(204);
      await calcularYPublicar();
    } finally {
      [process.stdout.write, process.stderr.write] = original;
    }
    await new Promise((s) => setTimeout(s, 50));
    const eventos = JSON.stringify(await e.prisma.evento.findMany({ where: { procesoId: f.id } }));
    for (const t of [salida.join(''), eventos, JSON.stringify(buzon.slice(antes))])
      for (const s of [SECRETO.privado, SECRETO.compartido, 'MUCHO', String(euros(20_000)), String(euros(40_000)), 'aportacionMaxCent']) expect(t).not.toContain(s);
  });
});
