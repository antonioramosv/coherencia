import type { Entrada } from '../src/index.js';

/**
 * Segundo solucionador, solo para tests. Recorre todas las combinaciones con fracciones
 * exactas y no comparte código con el motor.
 */
type Q = [bigint, bigint];
const b = BigInt;
const menor = (x: Q, y: Q) => x[0] * y[1] - y[0] * x[1];
const cmp = (a: string, c: string) => (a < c ? -1 : a > c ? 1 : 0);

const mayorResto = (importe: number, fs: { num: number; den: number }[]): number[] => {
  const exactas = fs.map((f) => ({ n: b(importe) * b(f.num), d: b(f.den) }));
  const base = exactas.map(({ n, d }) => (n >= 0n ? n / d : -((-n + d - 1n) / d)));
  let falta = importe - Number(base.reduce((x, y) => x + y, 0n));
  const restos = exactas.map(({ n, d }, i) => ({ i, r: [n - base[i] * d, d] as Q }));
  while (falta-- > 0) {
    let m = restos[0];
    for (const r of restos) if (menor(r.r, m.r) > 0n) m = r;
    base[m.i] += 1n;
    m.r = [-1n, 1n];
  }
  return base.map(Number);
};

export interface Bruta {
  destino: Record<string, string>;
  saldos: Record<string, number>;
}

export const fuerzaBruta = (e: Entrada): Bruta | null => {
  const ps = [...e.personas].sort((x, y) => cmp(x.id, y.id));
  const hs = [...e.herencias].sort((x, y) => cmp(x.id, y.id));
  const todos = [...e.bienes].sort((x, y) => cmp(x.id, y.id));
  const neto = (x: (typeof todos)[0]) => x.valorCent - (x.cargaCent ?? 0);
  const trozo = (x: (typeof todos)[0], h: string) => {
    const f = [...x.herencias].sort((m, n) => cmp(m.herenciaId, n.herenciaId));
    const k = f.findIndex((y) => y.herenciaId === h);
    return k < 0 ? 0 : mayorResto(neto(x), f)[k];
  };
  const obl = (id: string) => e.obligatorias?.find((o) => o.bienId === id);
  const cuentan = todos.filter((x) => x.destino !== 'donar' && !obl(x.id)?.aparte);
  const libres = cuentan.filter((x) => x.destino === 'repartir');
  const parte: Record<string, number> = Object.fromEntries(ps.map((p) => [p.id, 0]));
  const peso: Record<string, Q> = Object.fromEntries(ps.map((p) => [p.id, [0n, 1n] as Q]));
  let dinero = 0;
  for (const h of hs) {
    dinero += h.dineroCent - h.deudasCent + cuentan.filter((x) => x.destino === 'vender').reduce((s, x) => s + trozo(x, h.id), 0);
    const ds = h.donacionesEnVida ?? [];
    const total = h.dineroCent - h.deudasCent + cuentan.reduce((s, x) => s + trozo(x, h.id), 0) + ds.reduce((s, d) => s + d.importeCent, 0);
    const cs = [...h.cuotas].sort((x, y) => cmp(x.personaId, y.personaId));
    mayorResto(total, cs).forEach((v, i) => {
      const id = cs[i].personaId;
      parte[id] += v - ds.filter((d) => d.personaId === id).reduce((s, d) => s + d.importeCent, 0);
      const [n, d] = peso[id];
      peso[id] = [n * b(cs[i].den) + b(total) * b(cs[i].num) * d, d * b(cs[i].den)];
    });
  }
  const fijo = ps.map((p) => ({ v: 0, s: 0, id: p.id }));
  for (const x of cuentan.filter((y) => y.destino === 'copropiedad')) {
    const c = [...x.copropiedad!].sort((m, n) => cmp(m.personaId, n.personaId));
    for (const h of hs) mayorResto(trozo(x, h.id), c.map((y) => ({ num: y.porcentaje, den: 100 }))).forEach((v, i) => (fijo.find((f) => f.id === c[i].personaId)!.v += v));
    for (const y of c) fijo.find((f) => f.id === y.personaId)!.s += y.porcentaje * (ps.find((p) => p.id === y.personaId)!.puntos[x.id] ?? 0);
  }
  const vale = (i: number, x: (typeof todos)[0]): boolean => {
    const o = obl(x.id);
    if (o) return o.personaId === ps[i].id;
    return (
      x.herencias.every((h) => hs.find((y) => y.id === h.herenciaId)!.cuotas.some((c) => c.personaId === ps[i].id)) &&
      !ps[i].noQuiere?.includes(x.id) &&
      !e.exclusiones?.some((q) => q.bienId === x.id && q.personaId === ps[i].id)
    );
  };
  const grupo = (x: (typeof todos)[0]) => e.grupos?.find((g) => g.includes(x.id)) ?? [x.id];
  // Si algún bien vale menos que su carga, ninguno se descarta por su valor
  const negativos = [...new Set(libres.map(grupo))].some((g) => libres.filter((x) => g.includes(x.id)).reduce((t, x) => t + neto(x), 0) < 0) || cuentan.some((x) => x.copropiedad && neto(x) < 0);
  const alcanzables = ps.map((p, i) => {
    let s = 0;
    for (const x of libres) {
      const g = libres.filter((y) => grupo(x).includes(y.id));
      const dueno = g.map((y) => obl(y.id)?.personaId).find(Boolean);
      const ok = dueno ? dueno === p.id : g.every((y) => vale(i, y));
      if (ok && (negativos || g.reduce((t, y) => t + neto(y), 0) + fijo[i].v <= parte[p.id] + p.aportacionMaxCent)) s += 100 * (p.puntos[x.id] ?? 0);
    }
    for (const x of cuentan) if (x.copropiedad?.some((c) => c.personaId === p.id)) s += 100 * (p.puntos[x.id] ?? 0);
    return s;
  });
  const enBienes = Object.values(parte).reduce((x, y) => x + y, 0) - dinero;
  const totalPartes = enBienes + dinero;
  const conEquilibrio = totalPartes > 0 && Object.values(parte).every((x) => x >= 0);
  const ideal = conEquilibrio ? mayorResto(enBienes, ps.map((p) => ({ num: parte[p.id], den: totalPartes }))) : ps.map(() => 0);

  let mejor: { rel: Q[]; resto: number[]; d: number[]; saldos: number[] } | null = null;
  const n = ps.length;
  for (let k = 0; k < n ** libres.length; k++) {
    const d = libres.map((_, j) => Math.floor(k / n ** (libres.length - 1 - j)) % n);
    if (!libres.every((x, j) => libres.every((y, l) => !grupo(x).includes(y.id) || d[l] === d[j]))) continue;
    const enGrupoObligado = (x: (typeof todos)[0]) => grupo(x).some((id) => obl(id));
    if (!libres.every((x, j) => (enGrupoObligado(x) ? grupo(x).every((id) => !obl(id) || obl(id)!.personaId === ps[d[j]].id) : vale(d[j], x)))) continue;
    const v = fijo.map((f) => f.v);
    const s = fijo.map((f) => f.s);
    libres.forEach((x, j) => {
      v[d[j]] += neto(x);
      s[d[j]] += 100 * (ps[d[j]].puntos[x.id] ?? 0);
    });
    const saldos = ps.map((p, i) => parte[p.id] - v[i]);
    if (saldos.some((x, i) => -x > ps[i].aportacionMaxCent)) continue;
    const rel = ps
      .flatMap((p, i): Q[] => (alcanzables[i] > 0 && peso[p.id][0] > 0n ? [[b(s[i]) * peso[p.id][1], b(alcanzables[i]) * peso[p.id][0]]] : []))
      .sort((x, y) => Number(menor(x, y) > 0n) - Number(menor(x, y) < 0n));
    const resto = [
      -s.reduce((x, y) => x + y, 0),
      saldos.reduce((x, y) => x + Math.max(0, -y), 0),
      conEquilibrio ? v.reduce((x, y, i) => x + Math.abs(y - ideal[i]), 0) : 0,
    ];
    const gana = (): boolean => {
      if (!mejor) return true;
      for (let i = 0; i < rel.length; i++) {
        const c = menor(rel[i], mejor.rel[i]);
        if (c !== 0n) return c > 0n;
      }
      for (let i = 0; i < resto.length; i++) if (resto[i] !== mejor.resto[i]) return resto[i] < mejor.resto[i];
      return false; // k crece en orden lexicográfico: el primero gana el desempate
    };
    if (gana()) mejor = { rel, resto, d, saldos };
  }
  return mejor && {
    destino: Object.fromEntries(libres.map((x, j) => [x.id, ps[mejor!.d[j]].id])),
    saldos: Object.fromEntries(ps.map((p, i) => [p.id, mejor!.saldos[i]])),
  };
};
