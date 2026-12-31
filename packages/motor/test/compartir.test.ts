import { describe, expect, it } from 'vitest';
import { calcularReparto, EntradaInvalida, type Entrada, type ResultadoReparto } from '../src/index.js';
import { casoA, casoB } from './datos.js';

const reparto = async (e: Entrada): Promise<ResultadoReparto> => {
  const r = await calcularReparto(e);
  if (r.tipo !== 'reparto') throw new Error(JSON.stringify(r));
  return r;
};

/** La casa familiar es lo que más quieren Ana y Bruno. */
const casa = (...comparten: string[]): Entrada => {
  const e = casoA();
  e.personas.forEach((p) => {
    p.aportacionMaxCent = 4_000_000;
    if (comparten.includes(p.id)) p.compartiria = ['piso'];
  });
  e.personas[0].puntos = { piso: 80, finca: 20 };
  e.personas[1].puntos = { piso: 80, reloj: 20 };
  e.personas[2].puntos = { coche: 50, joyas: 50 };
  return e;
};

describe('compartir un bien', () => {
  it('se ofrece como opción si dos personas lo aceptan, sin cambiar el reparto', async () => {
    const r = await reparto(casa('ana', 'bruno'));
    const { opcionesCompartir, ...resto } = r;
    expect(opcionesCompartir).toEqual([
      expect.objectContaining({ bienId: 'piso', copropiedad: [{ personaId: 'ana', num: 1, den: 2 }, { personaId: 'bruno', num: 1, den: 2 }], minimoActual: 20, minimoCompartiendo: 60 }),
    ]);
    const { opcionesCompartir: ninguna, ...sin } = await reparto(casa());
    expect(ninguna).toEqual([]);
    expect(resto).toEqual(sin);
  });

  it('si solo lo acepta una persona, el resultado es idéntico al de no haberlo dicho', async () => {
    expect(await reparto(casa('ana'))).toEqual(await reparto(casa()));
  });

  it('no se ofrece si no mejora a la persona menos satisfecha', async () => {
    const e = casoA();
    e.personas.forEach((p) => (p.compartiria = ['reloj']));
    expect((await reparto(e)).opcionesCompartir).toEqual([]);
  });

  it('nunca sirve para cuadrar cuentas', async () => {
    const e = casoB();
    e.personas.forEach((p) => (p.compartiria = ['piso']));
    const r = await calcularReparto(e);
    expect(r).toEqual(await calcularReparto(casoB()));
    expect(JSON.stringify(r)).not.toMatch(/copropiedad|compart/i);
  });

  it('al aplicarla, cada parte descuenta de la cuota y se avisa de los riesgos', async () => {
    const e = casa('ana', 'bruno');
    const [{ copropiedad }] = (await reparto(e)).opcionesCompartir;
    const r = await reparto({ ...e, bienes: e.bienes.map((b) => (b.id === 'piso' ? { ...b, destino: 'copropiedad', copropiedad } : b)) });
    const ana = r.saldos[0];
    expect(ana.parteCent).toBe(11_000_000);
    expect(ana.valorBienesCent).toBeGreaterThanOrEqual(7_500_000);
    expect(ana.satisfaccion).toBe(60);
    expect(ana.explicacion).toContain('Compartes Piso con Bruno: tienes la mitad, que descuenta de tu parte.');
    expect(r.avisos).toContainEqual(expect.objectContaining({ tipo: 'copropiedad', bienId: 'piso', mensaje: expect.stringContaining('diez años') }));
  });

  it('entre tres, a tercios exactos', async () => {
    const e = casoA();
    const tercios = ['ana', 'bruno', 'carla'].map((personaId) => ({ personaId, num: 1, den: 3 }));
    const r = await reparto({ ...e, bienes: e.bienes.map((b) => (b.id === 'piso' ? { ...b, destino: 'copropiedad', copropiedad: tercios } : b)) });
    expect(r.saldos.reduce((t, s) => t + s.importeCent, 0)).toBe(r.dineroCent);
    expect(r.saldos[0].explicacion).toContain('Compartes Piso con Bruno y Carla: tienes 1/3, que descuenta de tu parte.');
  });

  it('no se puede compartir lo que no se quiere', async () => {
    const e = casa('carla');
    e.personas[2].noQuiere = ['piso'];
    await expect(calcularReparto(e)).rejects.toThrow(EntradaInvalida);
  });
});
