import { describe, expect, it } from 'vitest';
import { calcularReparto, EntradaInvalida, evaluarReparto, formatearEuros, type Entrada, type ResultadoReparto } from '../src/index.js';
import { casoA, casoB, casoC, familia } from './datos.js';

const reparto = async (e: Entrada): Promise<ResultadoReparto> => {
  const r = await calcularReparto(e);
  if (r.tipo !== 'reparto') throw new Error(JSON.stringify(r));
  return r;
};
const quien = (r: ResultadoReparto, bien: string) => r.asignaciones.filter((a) => a.bienId === bien).map((a) => a.personaId);
const saldo = (r: ResultadoReparto, id: string) => r.saldos.find((s) => s.personaId === id)!;
const conBien = (e: Entrada, id: string, cambio: Partial<Entrada['bienes'][0]>): Entrada => ({
  ...e,
  bienes: e.bienes.map((b) => (b.id === id ? { ...b, ...cambio } : b)),
});

describe('justicia del reparto', () => {
  it('pedir un bien inalcanzable no da ventaja', async () => {
    // Bruno no puede recibir el piso: ponerle la mitad de sus puntos no cambia nada
    const e = casoA();
    const sincero = { finca: 60, coche: 14, joyas: 6, piano: 6, reloj: 14 };
    const inflado = { piso: 50, finca: 30, coche: 7, joyas: 3, piano: 3, reloj: 7 };
    const con = (puntos: Record<string, number>) => reparto({ ...e, personas: e.personas.map((p) => (p.id === 'bruno' ? { ...p, puntos } : p)) });
    expect((await con(inflado)).asignaciones).toEqual((await con(sincero)).asignaciones);
  });

  it('si alguien no responde, los demás siguen protegidos y su parte no cambia', async () => {
    const bienes = [9_000, 6_000, 12_000, 3_000].map((v, i) => ({
      id: `b${i}`, nombre: `b${i}`, valorCent: v * 100, destino: 'repartir' as const, herencias: [{ herenciaId: 'h', num: 1, den: 1 }],
    }));
    const puntos = (p: number[]) => Object.fromEntries(p.map((x, i) => [`b${i}`, x]));
    const base = casoA();
    const r = await reparto({
      herencias: base.herencias,
      bienes,
      personas: base.personas.map((p, i) => ({ ...p, aportacionMaxCent: 0, puntos: puntos([[40, 30, 20, 10], [39, 29, 22, 10], [0, 0, 0, 0]][i]) })),
    });
    expect(r.saldos.map((s) => s.satisfaccion)).toEqual([50, 51, 0]);
    expect(saldo(r, 'carla').parteCent).toBe(4_000_000);
  });

  it('lo que a nadie le importa se reparte con equilibrio, no todo a la misma persona', async () => {
    const e = casoA();
    const r = await reparto({
      herencias: e.herencias,
      personas: e.personas.map((p) => ({ ...p, puntos: {} })),
      bienes: ['a', 'b', 'c'].map((id) => ({ id, nombre: id, valorCent: 100_000, destino: 'repartir', herencias: [{ herenciaId: 'h', num: 1, den: 1 }] })),
    });
    expect(new Set(r.asignaciones.map((a) => a.personaId)).size).toBe(3);
  });

  it('avisa a quien coordina de quién preferiría lo de otra persona', () => {
    const e = familia(40_000, 0, 0);
    const r = evaluarReparto(e, { piso: 'ana', finca: 'carla', coche: 'bruno', joyas: 'carla', piano: 'carla', reloj: 'bruno' });
    if (!('reparto' in r)) throw new Error();
    expect(saldo(r.reparto, 'bruno').prefiereLoDe).toEqual(['carla']);
  });

  it('un cambio acordado no depende de los límites ni de lo que nadie quiere, y la explicación sí los tiene en cuenta', () => {
    const destinos = { piso: 'ana', finca: 'carla', coche: 'bruno', joyas: 'carla', piano: 'carla', reloj: 'bruno' };
    const con = (aporta: number, noQuiere: string[]) => {
      const e = familia(aporta, 0, 0);
      e.personas[0].noQuiere = noQuiere;
      const r = evaluarReparto(e, destinos, { acordado: { enConjunto: false } });
      if (!('reparto' in r)) throw new Error();
      return r;
    };
    const [a, b] = [con(40_000, []), con(0, ['piso'])];
    expect(b.publicable).toBe(true);
    const publico = ({ reparto: r }: typeof a) => r.saldos.map(({ explicacion: _, ...s }) => s);
    expect(publico(b)).toEqual(publico(a));
    expect(saldo(a.reparto, 'ana').explicacion.join(' ')).toContain('dentro del');
    expect(saldo(b.reparto, 'ana').explicacion.join(' ')).toContain('por encima del');
  });
  it('un cambio acordado sigue sin saltarse las condiciones', () => {
    const e = { ...familia(40_000, 0, 0), exclusiones: [{ bienId: 'piso', personaId: 'ana', motivo: 'x' }] };
    const r = evaluarReparto(e, { piso: 'ana', finca: 'carla', coche: 'bruno', joyas: 'carla', piano: 'carla', reloj: 'bruno' }, { acordado: { enConjunto: false } });
    expect(r).toMatchObject({ publicable: false });
  });
});

describe('condiciones de origen', () => {
  it('asignación obligatoria a cuenta de la parte, aunque no lo quiera', async () => {
    const e = casoA();
    const r = await reparto({ ...e, obligatorias: [{ bienId: 'reloj', personaId: 'carla', motivo: 'Cláusula 3', aparte: false }] });
    expect(quien(r, 'reloj')).toEqual(['carla']);
    expect(saldo(r, 'carla').parteCent).toBe(11_000_000);
    expect(saldo(r, 'carla').explicacion).toContain('Reloj te corresponde por una condición: Cláusula 3.');
  });

  it('un legado aparte sale del caudal y no descuenta de la parte', async () => {
    const r = await reparto({ ...familia(60_000, 0, 0), obligatorias: [{ bienId: 'finca', personaId: 'bruno', motivo: 'Legado', aparte: true }] });
    expect(quien(r, 'finca')).toEqual(['bruno']);
    expect(r.saldos.map((s) => s.parteCent)).toEqual([9_000_000, 9_000_000, 9_000_000]);
  });

  it('una donación en vida se suma al caudal y se descuenta de quien la recibió', async () => {
    const e = familia(70_000, 0, 0);
    e.donaciones = [{ personaId: 'carla', valorHoyCent: 3_000_000, donantes: ['h'], dispensa: false }];
    const r = await reparto(e);
    expect(r.saldos.map((s) => s.parteCent)).toEqual([12_000_000, 12_000_000, 9_000_000]);
  });

  it('se detiene si la donación supera la parte', async () => {
    const e = casoA();
    e.donaciones = [{ personaId: 'carla', valorHoyCent: 30_000_000, donantes: ['h'], dispensa: false }];
    const r = await calcularReparto(e);
    expect(r).toMatchObject({ tipo: 'sin_solucion', causas: [{ tipo: 'donacion_supera_parte', excesoCent: 9_000_000 }] });
    expect(JSON.stringify(r)).toContain('conserva el exceso o lo compensa');
  });

  it('exclusiones y grupos', async () => {
    const r = await reparto({ ...casoA(), exclusiones: [{ bienId: 'finca', personaId: 'bruno', motivo: 'x' }], grupos: [['coche', 'reloj']] });
    expect(quien(r, 'finca')).toEqual(['carla']);
    expect(quien(r, 'coche')).toEqual(quien(r, 'reloj'));
  });

  it('detecta condiciones que se contradicen', async () => {
    const o = { bienId: 'piso', personaId: 'ana', motivo: 'x' };
    for (const e of [
      { ...casoA(), obligatorias: [o], exclusiones: [o] },
      { ...casoA(), obligatorias: [o, { ...o, personaId: 'bruno' }] },
      conBien(casoA(), 'piso', { destino: 'vender', noVender: true }),
    ])
      expect(await calcularReparto(e)).toMatchObject({ tipo: 'sin_solucion', causas: [{ tipo: 'condiciones_contradictorias', bienesIds: ['piso'] }] });
  });

  it('no propone vender un bien que no se puede vender', async () => {
    const r = await calcularReparto(conBien(casoB(), 'piso', { noVender: true }));
    if (r.tipo !== 'sin_solucion') throw new Error();
    expect(r.salidas.filter((s) => s.tipo === 'vender')).toEqual([]);
  });

  it('avisa si nadie quiere un bien', async () => {
    const e = casoA();
    e.bienes.push({ ...e.bienes[5], id: 'armario', nombre: 'Armario' });
    e.personas.forEach((p) => (p.noQuiere = ['armario']));
    expect(await calcularReparto(e)).toMatchObject({ tipo: 'sin_solucion', causas: [{ tipo: 'nadie_puede_recibirlo', bienesIds: ['armario'] }] });
  });
});

describe('destinos y dinero', () => {
  it('vender: el valor pasa a dinero y se avisa', async () => {
    const r = await reparto(conBien(casoB(), 'piso', { destino: 'vender' }));
    expect(r).toMatchObject({ dineroCent: 24_000_000, dependeDeVentas: true });
  });
  it('donar: sale del caudal', async () => {
    const r = await reparto(conBien(casoB(), 'piso', { destino: 'donar' }));
    expect(r.saldos.every((s) => s.parteCent === 6_000_000)).toBe(true);
  });
  it('copropiedad: resta la parte de cada persona', async () => {
    const r = await reparto(conBien(casoB(), 'piso', { destino: 'copropiedad', copropiedad: [{ personaId: 'ana', num: 60, den: 100 }, { personaId: 'bruno', num: 40, den: 100 }] }));
    expect(quien(r, 'piso')).toEqual(['ana', 'bruno']);
    expect(saldo(r, 'ana').valorBienesCent).toBeGreaterThanOrEqual(9_000_000);
  });
  it('falta de liquidez', async () => {
    const e = casoC();
    e.herencias[0].deudasCent = 1_500_000;
    expect(await calcularReparto(e)).toMatchObject({ tipo: 'falta_liquidez', faltas: [{ herenciasIds: ['padre'], importeCent: 1_500_000 }] });
    expect((await calcularReparto({ ...e, dineroConjunto: true })).tipo).not.toBe('falta_liquidez');
  });
  it('100 € entre tres cuadran al céntimo', async () => {
    const e = casoA();
    const r = await reparto({ herencias: [{ ...e.herencias[0], dineroCent: 10_000 }], bienes: [], personas: e.personas.map((p) => ({ ...p, puntos: {} })) });
    expect(r.saldos.map((s) => s.importeCent)).toEqual([3_334, 3_333, 3_333]);
  });
  it('formato', () => expect([4_000_000, 5, -123_456_789].map(formatearEuros)).toEqual(['40.000 €', '0,05 €', '-1.234.567,89 €']));
});

describe('entrada y ajustes', () => {
  it('rechaza cuotas que no suman 1, decimales y puntos que no suman 100', async () => {
    const e = casoA();
    e.herencias[0].cuotas[0].den = 4;
    e.bienes[0].valorCent = 10.5;
    e.personas[0].puntos.piso = 49;
    await expect(calcularReparto(e)).rejects.toThrow(EntradaInvalida);
    await expect(calcularReparto(e)).rejects.toThrow(/cuotas: no suma.*suman 99.*céntimos enteros/s);
  });
  it('un ajuste manual que supera un límite no se puede publicar', () => {
    const r = evaluarReparto(casoA(), { piso: 'bruno', finca: 'ana', coche: 'ana', joyas: 'ana', piano: 'ana', reloj: 'ana' });
    expect(r).toMatchObject({ publicable: false, reparto: { optimo: false } });
  });
  it('sin tiempo no inventa un resultado', async () => {
    expect((await calcularReparto(casoA(), { limiteSegundos: 0 })).tipo).toBe('no_concluyente');
  });
});

describe('explicaciones', () => {
  it('caso A', async () => {
    const r = await reparto(casoA());
    expect(r.saldos.map((s) => s.explicacion)).toMatchSnapshot();
  });
  it('caso C', async () => {
    const r = await reparto(casoC());
    expect(r.saldos.map((s) => s.explicacion)).toMatchSnapshot();
  });
  it('explica todos los bienes importantes que no se reciben, aunque se reciba otro con los mismos puntos', async () => {
    const e = casoA();
    e.personas[1].puntos = { piso: 0, finca: 43, coche: 43, joyas: 14, piano: 0, reloj: 0 };
    e.personas[2].puntos = { piso: 0, finca: 0, coche: 100, joyas: 0, piano: 0, reloj: 0 };
    const textos = saldo(await reparto(e), 'bruno').explicacion;
    expect(textos).toContain('Finca es uno de los bienes a los que diste más puntos: 43 de 100.');
    expect(textos).toContain('Coche era importante para más de una persona.');
    expect(textos).toContain('Con este reparto, la persona menos satisfecha queda lo mejor posible.');
    // Joyas solo le gustaban: no hace falta explicarlo
    expect(textos.join(' ')).not.toContain('Joyas era');
  });
  it('agrupa los bienes ausentes por motivo', async () => {
    const e = casoA();
    e.personas[1].puntos = { piso: 25, finca: 25, coche: 25, joyas: 25, piano: 0, reloj: 0 };
    e.personas[1].aportacionMaxCent = 0;
    const textos = saldo(await reparto(e), 'bruno').explicacion;
    expect(textos).toContain('Piso vale más que tu parte y lo que indicaste que podrías aportar.');
    expect(textos.filter((x) => x.startsWith('Con este reparto')).length).toBeLessThanOrEqual(1);
  });
  it('con dos personas no revela lo que quería la otra', async () => {
    const e = casoC();
    e.personas[1].puntos = { piso: 60, casa: 40 };
    e.personas[0].puntos = { piso: 90, casa: 10 };
    const textos = (await reparto(e)).saldos.flatMap((s) => s.explicacion).join(' ');
    expect(textos).not.toContain('más de una persona');
  });
});
