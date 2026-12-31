import { describe, expect, it } from 'vitest';
import { calcularReparto, EntradaInvalida, evaluarReparto, type Entrada, type ResultadoReparto } from '../src/index.js';
import { casoA, casoC, familia } from './datos.js';

const reparto = async (e: Entrada): Promise<ResultadoReparto> => {
  const r = await calcularReparto(e);
  if (r.tipo !== 'reparto') throw new Error(JSON.stringify(r));
  return r;
};
const saldo = (r: ResultadoReparto, id: string) => r.saldos.find((s) => s.personaId === id)!;
const avisos = (r: ResultadoReparto) => r.avisos.map((a) => a.tipo);
const partes = (r: ResultadoReparto) => r.saldos.map((s) => s.parteCent);

describe('legados', () => {
  const legado = (cambio: object = {}): Entrada => ({ ...familia(60_000, 0, 0), obligatorias: [{ bienId: 'finca', personaId: 'bruno', motivo: 'Legado', ...cambio }] });

  it('sin tipo indicado va aparte de la cuota, y se pide confirmarlo', async () => {
    const r = await reparto(legado());
    expect(partes(r)).toEqual([9_000_000, 9_000_000, 9_000_000]);
    expect(avisos(r)).toContain('legado_sin_confirmar');
    expect(avisos(await reparto(legado({ aparte: true })))).not.toContain('legado_sin_confirmar');
  });

  it('la hipoteca de un legado la paga la herencia', async () => {
    const e = legado({ aparte: true });
    e.personas[0].aportacionMaxCent = 7_000_000;
    e.bienes.find((b) => b.id === 'finca')!.cargaCent = 3_000_000;
    const r = await reparto(e);
    expect(partes(r)).toEqual([8_000_000, 8_000_000, 8_000_000]);
    expect(r.dineroCent).toBe(6_000_000);
    expect(r.avisos).toContainEqual(expect.objectContaining({ tipo: 'deuda_de_legado', bienId: 'finca', importeCent: 3_000_000 }));
    expect(saldo(r, 'bruno').explicacion).toContain('Su deuda, de 30.000 €, la paga la herencia.');
  });

  it('salvo que el testamento la ponga a cargo de quien lo recibe', async () => {
    const e = legado({ aparte: true, pagaCarga: true });
    e.bienes.find((b) => b.id === 'finca')!.cargaCent = 3_000_000;
    const r = await reparto(e);
    expect(partes(r)).toEqual([9_000_000, 9_000_000, 9_000_000]);
    expect(avisos(r)).not.toContain('deuda_de_legado');
  });

  it('un usufructo ajeno sí pasa con el legado', async () => {
    const e = legado({ aparte: true });
    e.bienes.find((b) => b.id === 'finca')!.gravamenCent = 3_000_000;
    expect(partes(await reparto(e))).toEqual([9_000_000, 9_000_000, 9_000_000]);
  });

  it('si la hipoteca deja a la herencia sin dinero, lo explica', async () => {
    const e = legado({ aparte: true });
    e.herencias[0].dineroCent = 0;
    e.bienes.find((b) => b.id === 'finca')!.cargaCent = 3_000_000;
    expect(await calcularReparto(e)).toMatchObject({ tipo: 'falta_liquidez', faltas: [{ herenciasIds: ['h'], importeCent: 3_000_000 }], mensaje: expect.stringContaining('bienes legados') });
  });
});

describe('donaciones en vida', () => {
  const con = (e: Entrada, d: Partial<NonNullable<Entrada['donaciones']>[0]>): Entrada => ({
    ...e, donaciones: [{ personaId: 'ana', valorHoyCent: 2_000_000, donantes: ['h'], dispensa: false, ...d }],
  });

  it('con dispensa no se descuenta, pero se avisa de las legítimas', async () => {
    const r = await reparto(con(casoA(), { dispensa: true }));
    expect(partes(r)).toEqual(partes(await reparto(casoA())));
    expect(avisos(r)).toContain('donacion_dispensada');
  });

  it('si donaron ambos, la mitad en cada herencia', async () => {
    const e = casoC();
    e.personas.forEach((p) => (p.aportacionMaxCent = 5_000_000));
    const r = await reparto(con(e, { donantes: ['padre', 'madre'], valorHoyCent: 2_000_001 }));
    // El céntimo impar va a la primera herencia por identificador, y no cambia la parte de nadie más de un céntimo
    const en = (id: string) => saldo(r, id).porHerencia.map((h) => h.parteCent);
    expect(en('ana')).toEqual([9_500_000, 9_500_000]);
    expect(en('bruno')).toEqual([10_500_000, 10_500_000]);
  });

  it('si solo una de las dos herencias está en el proceso, cuenta la mitad', async () => {
    const e = familia(60_000, 0, 0);
    const r = await reparto(con(e, { donantes: ['h', null], valorHoyCent: 6_000_000 }));
    expect(partes(r)).toEqual([9_000_000, 12_000_000, 12_000_000]);
  });

  it('exige indicar la dispensa', async () => {
    await expect(calcularReparto(con(casoA(), { dispensa: undefined }))).rejects.toThrow(EntradaInvalida);
  });
});

describe('compensar entre herencias', () => {
  const cuotas = (...ids: string[]) => ids.map((personaId) => ({ personaId, num: 1, den: ids.length }));
  /** Carla solo hereda en la primera. El dinero está en la segunda. */
  const conCarla = (aporta: number): Entrada => ({
    herencias: [
      { id: 'h1', nombre: 'Primera', dineroCent: 0, deudasCent: 0, cuotas: cuotas('ana', 'bruno', 'carla') },
      { id: 'h2', nombre: 'Segunda', dineroCent: 12_000, deudasCent: 0, cuotas: cuotas('ana', 'bruno') },
    ],
    personas: ['ana', 'bruno', 'carla'].map((id) => ({
      id, nombre: id, aportacionMaxCent: id === 'carla' ? 0 : aporta, puntos: { piso: id === 'ana' ? 100 : 0 }, noQuiere: id === 'carla' ? ['piso'] : [],
    })),
    bienes: [{ id: 'piso', nombre: 'Piso', valorCent: 9_000, destino: 'repartir', herencias: [{ herenciaId: 'h1', num: 1, den: 1 }] }],
  });

  it('el dinero de una herencia no paga a quien no hereda en ella', async () => {
    // Antes salía: Carla cobraba 30 € del dinero de la segunda herencia
    expect((await calcularReparto(conCarla(0))).tipo).toBe('sin_solucion');
    const r = await reparto(conCarla(3_000));
    expect(r.cuadraPorHerencia).toBe(false);
    expect(r.saldos.map((s) => s.importeCent)).toEqual([0, 9_000, 3_000]);
    expect(r.saldos.reduce((t, s) => t + s.aportaCent, 0)).toBe(3_000);
    expect(r.saldos.flatMap((s) => s.explicacion).join(' ')).toContain('adelantas 30 €');
  });

  it('dineroConjunto no usa el dinero de una herencia para deudas de otra con herederos distintos', async () => {
    const e = { ...conCarla(3_000), dineroConjunto: true };
    e.herencias[0].deudasCent = 1_000;
    expect(await calcularReparto(e)).toMatchObject({ tipo: 'falta_liquidez', faltas: [{ herenciasIds: ['h1'], importeCent: 1_000 }] });
  });

  it('caso C: avisa del exceso en cada herencia', async () => {
    const r = await reparto(casoC());
    expect(r.cuadraPorHerencia).toBe(false);
    expect(r.avisos).toContainEqual(expect.objectContaining({
      tipo: 'compensa_entre_herencias',
      excesos: [{ personaId: 'ana', herenciaId: 'padre', importeCent: 10_000_000 }, { personaId: 'bruno', herenciaId: 'madre', importeCent: 8_000_000 }],
    }));
  });

  /** Se puede cuadrar por separado, pero cada persona prefiere justo lo contrario. */
  const cruzado = (): Entrada => {
    const e = casoC();
    e.herencias[1].dineroCent = 0;
    const b = (id: string, h: string) => ({ ...e.bienes[0], id, nombre: id, valorCent: 1_000, herencias: [{ herenciaId: h, num: 1, den: 1 }] });
    e.bienes = [b('p1', 'padre'), b('p2', 'padre'), b('m1', 'madre'), b('m2', 'madre')];
    e.personas[0].puntos = { p1: 50, p2: 50 };
    e.personas[1].puntos = { m1: 50, m2: 50 };
    return e;
  };

  it('busca primero un reparto que cuadre en cada una y avisa si juntas sería mejor', async () => {
    const r = await reparto(cruzado());
    expect(r.cuadraPorHerencia).toBe(true);
    expect(r.saldos.every((s) => s.porHerencia.every((h) => h.importeCent === 0))).toBe(true);
    expect(r.avisos).toEqual([expect.objectContaining({ tipo: 'mejor_en_conjunto', minimoActual: 50, minimoConjunto: 100 })]);
  });

  it('si lo eligen, compensa desde el principio', async () => {
    const r = await reparto({ ...cruzado(), preferirConjunto: true });
    expect(r.saldos.map((s) => s.satisfaccion)).toEqual([100, 100]);
    expect(avisos(r)).toEqual(['compensa_entre_herencias']);
  });

  it('un ajuste manual también avisa', () => {
    const r = evaluarReparto(cruzado(), { p1: 'ana', p2: 'ana', m1: 'bruno', m2: 'bruno' });
    if (!('reparto' in r)) throw new Error();
    expect(r.publicable).toBe(true);
    expect(avisos(r.reparto)).toEqual(['compensa_entre_herencias']);
  });
});

describe('exceso evitable', () => {
  it('avisa si hay otro reparto con menos dinero de por medio', async () => {
    const e = familia(200_000, 0, 0);
    e.herencias[0].dineroCent = 0;
    e.bienes = e.bienes.slice(0, 3).map((b) => ({ ...b, valorCent: 1_000 }));
    e.personas.forEach((p) => (p.puntos = p.id === 'ana' ? { piso: 50, finca: 50 } : {}));
    const r = await reparto(e);
    expect(r.avisos).toContainEqual(expect.objectContaining({ tipo: 'exceso_evitable', aportacionesCent: 1_000, minimoCent: 0 }));
  });
  it('en el caso A el exceso es inevitable', async () => expect((await reparto(casoA())).avisos).toEqual([]));
});
