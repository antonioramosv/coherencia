import { mcm, repartirImporte } from './dinero.js';
import type { Asignacion, Bien, Causa, Centimos, Entrada, Herencia, Persona, Saldo } from './tipos.js';

/** Lo que se asigna de una vez: un bien, o varios que van juntos. */
export interface Unidad {
  bienes: Bien[];
  valor: Centimos;
  valorPorHerencia: Centimos[];
  /** Por persona, en puntos × escala. */
  puntos: number[];
  /** Por persona: puede recibirla según las condiciones, sin mirar el dinero. */
  permitida: boolean[];
  obligatoria: boolean;
  noVender: boolean;
}

/**
 * Hasta dónde se compensa. Los bloques son herencias con los mismos herederos. Las clases son personas
 * que heredan en los mismos bloques: solo entre ellas se compensa de un bloque a otro.
 */
export interface Alcance {
  bloques: number[][];
  clases: number[][];
}

export interface Problema extends Alcance {
  /** Unidades internas por cada punto: 1, o el denominador común de las copropiedades. */
  escala: number;
  entrada: Entrada;
  personas: Persona[];
  herencias: Herencia[];
  unidades: Unidad[];
  /** Dinero de cada herencia, con las ventas y sin las deudas. */
  dinero: Centimos[];
  /** parte[persona][herencia] */
  parte: Centimos[][];
  parteTotal: Centimos[];
  /** enVida[persona][herencia]: donaciones descontadas de su parte. */
  enVida: Centimos[][];
  /** Valor máximo en bienes que puede recibir cada persona: su parte más lo que aportaría. */
  limite: Centimos[];
  /** Copropiedades ya decididas: valor por persona y herencia, y puntos × escala. */
  fijoValor: Centimos[][];
  fijoPuntos: number[];
  fijas: Asignacion[];
  /** Peso de cada persona en el conjunto, como numerador entero. 0 si no le corresponde nada. */
  peso: bigint[];
  /** alcanzable[persona][unidad]: permitida y dentro de su límite. */
  alcanzable: boolean[][];
  puntosAlcanzables: number[];
  /** Satisfacción relativa exacta = puntos × escala × factorExacto. 0 excluye a la persona del mínimo. */
  factorExacto: bigint[];
  /** El mismo factor como entero pequeño, para el solucionador, y el error de redondeo por persona. */
  factor: number[];
  errorFactor: number;
  causas: Causa[];
}

export const porId = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
export const suma = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);
export const lista = (xs: string[]): string =>
  xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`;

/** Tope de la satisfacción relativa dentro del solucionador, para no perder precisión. */
const MAX_RELATIVA = 2e7;

const agrupar = (claves: string[]): number[][] =>
  [...new Set(claves)].map((c) => claves.flatMap((x, i) => (x === c ? [i] : [])));

/** Bloques de herencias en las que heredan las mismas personas. */
const bloquesComunes = (herencias: Herencia[]): number[][] =>
  agrupar(herencias.map((h) => JSON.stringify(h.cuotas.map((c) => c.personaId).sort(porId))));

/** Sin `conjunto`, cada persona cuadra en cada herencia con su propio dinero. */
export const alcanceDe = (personas: Persona[], herencias: Herencia[], conjunto: boolean): Alcance => {
  if (!conjunto) return { bloques: herencias.map((_, k) => [k]), clases: personas.map((_, i) => [i]) };
  const bloques = bloquesComunes(herencias);
  const esHeredero = (i: number, b: number[]) => herencias[b[0]].cuotas.some((c) => c.personaId === personas[i].id);
  return { bloques, clases: agrupar(personas.map((_, i) => bloques.map((b) => Number(esHeredero(i, b))).join(''))) };
};

export const preparar = (entrada: Entrada, conjunto = false): Problema => {
  const personas = [...entrada.personas].sort((a, b) => porId(a.id, b.id));
  const herencias = [...entrada.herencias].sort((a, b) => porId(a.id, b.id));
  const bienes = [...entrada.bienes].sort((a, b) => porId(a.id, b.id));
  const iPersona = new Map(personas.map((p, i) => [p.id, i]));
  const causas: Causa[] = [];
  // Solo la copropiedad necesita fracciones de punto
  const escala = Number(bienes.flatMap((b) => b.copropiedad ?? []).reduce((d, c) => mcm(d, BigInt(c.den)), 1n));
  const contradiccion = (bs: Bien[], mensaje: string) =>
    causas.push({ tipo: 'condiciones_contradictorias', bienesIds: bs.map((b) => b.id), mensaje });

  const neto = (b: Bien) => b.valorCent - (b.cargaCent ?? 0) - (b.gravamenCent ?? 0);
  const porHerencia = (b: Bien, importe: Centimos): Centimos[] => {
    const fs = [...b.herencias].sort((x, y) => porId(x.herenciaId, y.herenciaId));
    const partes = repartirImporte(importe, fs);
    return herencias.map((h) => partes[fs.findIndex((f) => f.herenciaId === h.id)] ?? 0);
  };
  const netoPorHerencia = (b: Bien) => porHerencia(b, neto(b));
  const cuota = (h: Herencia, p: Persona) => h.cuotas.find((c) => c.personaId === p.id);
  /** Un bien solo puede ir a quien hereda en todas las herencias a las que pertenece. */
  const hereda = (b: Bien, p: Persona) =>
    b.herencias.every((x) => cuota(herencias.find((h) => h.id === x.herenciaId)!, p));

  // Condiciones de origen
  const obligatoriaDe = new Map<string, { personaId: string; aparte: boolean; pagaCarga: boolean }>();
  for (const b of bienes) {
    const os = (entrada.obligatorias ?? []).filter((o) => o.bienId === b.id);
    if (!os.length) continue;
    const o = os[0];
    const quien = personas[iPersona.get(o.personaId)!];
    const aparte = o.aparte !== false;
    if (os.some((x) => x.personaId !== o.personaId || (x.aparte !== false) !== aparte || !!x.pagaCarga !== !!o.pagaCarga))
      contradiccion([b], `Hay condiciones distintas sobre quién recibe «${b.nombre}».`);
    if (b.destino !== 'repartir')
      contradiccion([b], `«${b.nombre}» está asignado por una condición, pero su destino no es repartirlo.`);
    if (entrada.exclusiones?.some((x) => x.bienId === b.id && x.personaId === o.personaId))
      contradiccion([b], `Una condición asigna «${b.nombre}» a ${quien.nombre} y otra lo impide.`);
    if (!aparte && !hereda(b, quien))
      contradiccion([b], `«${b.nombre}» está asignado a ${quien.nombre}, que no hereda en esa herencia.`);
    obligatoriaDe.set(b.id, { personaId: o.personaId, aparte, pagaCarga: !!o.pagaCarga });
  }
  for (const b of bienes) {
    if (b.noVender && b.destino === 'vender')
      contradiccion([b], `Una condición impide vender «${b.nombre}», pero está marcado para vender.`);
    for (const c of [...(b.copropiedad ?? [])].sort((x, y) => porId(x.personaId, y.personaId))) {
      const p = personas[iPersona.get(c.personaId)!];
      if (!hereda(b, p) || entrada.exclusiones?.some((x) => x.bienId === b.id && x.personaId === p.id))
        contradiccion([b], `${p.nombre} no puede tener una parte de «${b.nombre}».`);
    }
  }

  // Unidades
  const grupoDe = new Map<string, Bien[]>();
  for (const g of entrada.grupos ?? []) {
    const bs = bienes.filter((b) => g.includes(b.id));
    if (bs.length < 2) continue;
    if (bs.some((b) => b.destino !== 'repartir') || bs.some((b) => obligatoriaDe.get(b.id)?.aparte))
      contradiccion(bs, `${lista(bs.map((b) => `«${b.nombre}»`))} van juntos, pero no todos se reparten.`);
    if (new Set(bs.flatMap((b) => obligatoriaDe.get(b.id)?.personaId ?? [])).size > 1)
      contradiccion(bs, `${lista(bs.map((b) => `«${b.nombre}»`))} van juntos, pero están asignados a personas distintas.`);
    bs.forEach((b) => grupoDe.set(b.id, bs));
  }
  const unidades: Unidad[] = bienes
    .filter((b) => b.destino === 'repartir' && !obligatoriaDe.get(b.id)?.aparte)
    .filter((b) => !grupoDe.has(b.id) || grupoDe.get(b.id)![0] === b)
    .map((b) => {
      const bs = grupoDe.get(b.id) ?? [b];
      const dueno = bs.map((x) => obligatoriaDe.get(x.id)?.personaId).find(Boolean);
      return {
        bienes: bs,
        valor: suma(bs.map(neto)),
        valorPorHerencia: herencias.map((_, h) => suma(bs.map((x) => netoPorHerencia(x)[h]))),
        puntos: personas.map((p) => escala * suma(bs.map((x) => p.puntos[x.id] ?? 0))),
        permitida: personas.map((p) =>
          dueno
            ? p.id === dueno
            : bs.every(
                (x) =>
                  hereda(x, p) &&
                  !p.noQuiere?.includes(x.id) &&
                  !entrada.exclusiones?.some((o) => o.bienId === x.id && o.personaId === p.id),
              ),
        ),
        obligatoria: !!dueno,
        noVender: bs.some((x) => x.noVender),
      };
    });

  // Dinero y partes
  const vendidos = bienes.filter((b) => b.destino === 'vender');
  const copropiedades = bienes.filter((b) => b.destino === 'copropiedad');
  // La deuda de un legado la paga la herencia, salvo que el testamento diga otra cosa
  const deudasLegados = bienes.filter((b) => {
    const o = obligatoriaDe.get(b.id);
    return o?.aparte && !o.pagaCarga && b.cargaCent;
  });
  const dinero = herencias.map(
    (h, k) =>
      h.dineroCent - h.deudasCent + suma(vendidos.map((b) => netoPorHerencia(b)[k])) - suma(deudasLegados.map((b) => porHerencia(b, b.cargaCent!)[k])),
  );
  // enVida[persona][herencia]: donaciones que se descuentan, con la mitad en cada una si donaron dos personas
  const enVida: Centimos[][] = personas.map(() => herencias.map(() => 0));
  for (const d of entrada.donaciones ?? []) {
    if (d.dispensa) continue;
    const donantes = [...d.donantes].sort((a, b) => porId(a ?? '\uffff', b ?? '\uffff'));
    repartirImporte(d.valorHoyCent, donantes.map(() => ({ num: 1, den: donantes.length }))).forEach((x, n) => {
      const k = herencias.findIndex((h) => h.id === donantes[n]);
      if (k >= 0) enVida[iPersona.get(d.personaId)!][k] += x;
    });
  }
  const parte: Centimos[][] = personas.map(() => herencias.map(() => 0));
  const base = herencias.map((h, k) => {
    const caudal = dinero[k] + suma([...unidades.map((u) => u.valorPorHerencia[k]), ...copropiedades.map((b) => netoPorHerencia(b)[k])]);
    const total = caudal + suma(enVida.map((v) => v[k]));
    const cuotas = [...h.cuotas].sort((a, b) => porId(a.personaId, b.personaId));
    repartirImporte(total, cuotas).forEach((importe, n) => {
      const i = iPersona.get(cuotas[n].personaId)!;
      const recibido = enVida[i][k];
      parte[i][k] = importe - recibido;
      if (recibido > 0 && importe < recibido)
        causas.push({
          tipo: 'donacion_supera_parte',
          personaId: personas[i].id,
          herenciaId: h.id,
          excesoCent: recibido - importe,
          mensaje: `${personas[i].nombre} recibió en vida más de lo que le corresponde en «${h.nombre}». La ley no aclara si conserva el exceso o si debe compensarlo. Tenéis que acordarlo con un profesional.`,
        });
    });
    return total;
  });
  const parteTotal = parte.map(suma);
  const limite = personas.map((p, i) => parteTotal[i] + p.aportacionMaxCent);
  const alcance = alcanceDe(personas, herencias, conjunto);

  // Copropiedades ya decididas
  const fijoValor: Centimos[][] = personas.map(() => herencias.map(() => 0));
  const fijoPuntos = personas.map(() => 0);
  const fijas: Asignacion[] = [];
  for (const b of copropiedades) {
    const cs = [...b.copropiedad!].sort((x, y) => porId(x.personaId, y.personaId));
    netoPorHerencia(b).forEach((v, k) =>
      repartirImporte(v, cs).forEach((x, n) => {
        fijoValor[iPersona.get(cs[n].personaId)!][k] += x;
      }),
    );
    for (const c of cs) {
      const i = iPersona.get(c.personaId)!;
      fijoPuntos[i] += (personas[i].puntos[b.id] ?? 0) * c.num * (escala / c.den);
      fijas.push({ bienId: b.id, personaId: c.personaId, parte: { num: c.num, den: c.den }, obligatoria: false, aparte: false });
    }
  }
  for (const [bienId, o] of obligatoriaDe)
    if (o.aparte) fijas.push({ bienId, personaId: o.personaId, parte: { num: 1, den: 1 }, obligatoria: true, aparte: true });

  // Peso: con una sola herencia es la cuota; con varias, cada cuota pesa según el tamaño de su herencia
  const denominador = herencias.flatMap((h) => h.cuotas).reduce((d, c) => mcm(d, BigInt(c.den)), 1n);
  const peso = personas.map((p) => {
    const w = herencias.reduce((s, h, k) => {
      const c = cuota(h, p);
      return c ? s + ((BigInt(c.num) * denominador) / BigInt(c.den)) * BigInt(base[k]) : s;
    }, 0n);
    return w > 0n ? w : 0n;
  });

  // Con valores negativos, un bien podría compensar a otro y no se puede descartar por separado
  const hayNegativos = unidades.some((u) => u.valorPorHerencia.some((v) => v < 0)) || fijoValor.flat().some((v) => v < 0);
  const alcanzable = personas.map((_, i) =>
    unidades.map((u) => u.permitida[i] && (hayNegativos || cabe({ ...alcance, personas, parte, limite, fijoValor }, i, u.valorPorHerencia))),
  );
  const puntosAlcanzables = personas.map((p, i) => {
    const propios = suma(copropiedades.filter((b) => b.copropiedad!.some((c) => c.personaId === p.id)).map((b) => escala * (p.puntos[b.id] ?? 0)));
    return propios + suma(unidades.map((u, n) => (alcanzable[i][n] ? u.puntos[i] : 0)));
  });

  return {
    ...alcance, enVida, escala, entrada, personas, herencias, unidades, dinero, parte, parteTotal, limite, fijoValor, fijoPuntos, fijas,
    peso, alcanzable, puntosAlcanzables, ...factores(peso, puntosAlcanzables), causas,
  };
};

/** factor ∝ 1 / (peso × puntos alcanzables): exacto para comparar y, si no cabe, redondeado para el solucionador. */
const factores = (peso: bigint[], alcanzables: number[]) => {
  const d = peso.map((w, i) => w * BigInt(alcanzables[i]));
  const positivos = d.filter((x) => x > 0n);
  const m = positivos.reduce(mcm, 1n);
  const factorExacto = d.map((x) => (x > 0n ? m / x : 0n));
  const maximo = factorExacto.reduce((a, b) => (a > b ? a : b), 0n);
  const puntosMax = Math.max(1, ...alcanzables);
  const tope = BigInt(Math.floor(MAX_RELATIVA / puntosMax));
  if (maximo <= tope) return { factorExacto, factor: factorExacto.map(Number), errorFactor: 0 };
  return {
    factorExacto,
    factor: factorExacto.map((f) => (f > 0n ? Math.max(1, Number((2n * f * tope + maximo) / (2n * maximo))) : 0)),
    errorFactor: puntosMax / 2,
  };
};

/**
 * Dinero que una clase debe poner en cada bloque para cuadrar con las demás. No se descuenta
 * lo que le deban en otro bloque, porque esas otras personas no heredan en ambos.
 */
export const debeClase = (p: Pick<Problema, 'bloques' | 'parte'>, clase: number[], valor: Centimos[][]): Centimos =>
  suma(p.bloques.map((b) => Math.max(0, suma(clase.flatMap((i) => b.map((k) => valor[i][k] - p.parte[i][k]))))));

/** Si una persona podría recibir esto, además de lo que ya tiene decidido, dentro de su límite. */
export const cabe = (
  p: Pick<Problema, 'bloques' | 'clases' | 'personas' | 'parte' | 'limite' | 'fijoValor'>,
  i: number,
  extra: Centimos[],
): boolean => {
  const suyo = p.fijoValor[i].map((v, k) => v + extra[k]);
  const sola = p.clases.some((c) => c.length === 1 && c[0] === i);
  return (
    suma(suyo) <= p.limite[i] &&
    (!sola || debeClase(p, [i], p.parte.map((_, j) => (j === i ? suyo : []))) <= p.personas[i].aportacionMaxCent)
  );
};

export interface Evaluacion {
  /** valor[persona][herencia] */
  valor: Centimos[][];
  valorTotal: Centimos[];
  saldo: Centimos[];
  puntos: number[];
  /** Solo quienes cuentan para el mínimo, de menor a mayor. */
  relativas: bigint[];
  /** Lo mismo en la escala del solucionador. */
  aproximadas: number[];
  sumaPuntos: number;
  /** Dinero que pone cada persona. */
  aporta: Centimos[];
  aportaciones: Centimos;
  desequilibrio: Centimos;
  cumple: boolean;
}

/** Valor en bienes que tendría cada persona si todas recibieran la misma proporción de bienes y dinero. */
export const valorEquilibrado = (p: Problema): Centimos[] | null => {
  const total = suma(p.parteTotal);
  if (total <= 0 || p.parteTotal.some((x) => x < 0)) return null;
  const enBienes = total - suma(p.dinero);
  return repartirImporte(enBienes, p.parteTotal.map((num) => ({ num, den: total })));
};

/** Cálculo exacto con enteros de un reparto: destino[unidad] = persona. */
export const evaluar = (p: Problema, destino: number[]): Evaluacion => {
  const valor = p.fijoValor.map((v) => [...v]);
  const puntos = [...p.fijoPuntos];
  destino.forEach((i, n) => {
    p.unidades[n].valorPorHerencia.forEach((v, h) => (valor[i][h] += v));
    puntos[i] += p.unidades[n].puntos[i];
  });
  const valorTotal = valor.map(suma);
  const saldo = valorTotal.map((v, i) => p.parteTotal[i] - v);
  const dinero = suma(p.dinero);
  if (!saldo.every(Number.isSafeInteger) || suma(saldo) !== dinero)
    throw new Error(`Los saldos suman ${suma(saldo)} y el dinero disponible es ${dinero}`);
  const equilibrado = valorEquilibrado(p);
  const aporta = saldo.map((d) => Math.max(0, -d));
  let cumple = valorTotal.every((v, i) => v <= p.limite[i]) && destino.every((i, n) => p.unidades[n].permitida[i]);
  for (const clase of p.clases) {
    // Quien adelanta este dinero lo recupera dentro de su clase: su saldo no cambia
    let falta = debeClase(p, clase, valor) - suma(clase.map((i) => aporta[i]));
    for (const i of clase) {
      const x = Math.max(0, Math.min(falta, p.personas[i].aportacionMaxCent - aporta[i]));
      aporta[i] += x;
      falta -= x;
    }
    if (falta > 0) {
      aporta[clase[0]] += falta;
      cumple = false;
    }
  }
  return {
    valor,
    valorTotal,
    saldo,
    puntos,
    relativas: puntos.map((s, i) => BigInt(s) * p.factorExacto[i]).filter((_, i) => p.factorExacto[i] > 0n).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)),
    aproximadas: puntos.map((s, i) => s * p.factor[i]).filter((_, i) => p.factor[i] > 0).sort((a, b) => a - b),
    sumaPuntos: suma(puntos),
    aporta,
    aportaciones: suma(aporta),
    desequilibrio: equilibrado ? suma(valorTotal.map((v, i) => Math.abs(v - equilibrado[i]))) : 0,
    cumple,
  };
};

/** Negativo si `a` es mejor. Incluye el desempate por identificador. */
export const comparar = (a: { e: Evaluacion; destino: number[] }, b: { e: Evaluacion; destino: number[] }): number => {
  for (let i = 0; i < a.e.relativas.length; i++)
    if (a.e.relativas[i] !== b.e.relativas[i]) return a.e.relativas[i] > b.e.relativas[i] ? -1 : 1;
  const clave = ({ e, destino }: typeof a) => [
    -e.sumaPuntos, e.aportaciones, e.desequilibrio, ...destino,
  ];
  const [x, y] = [clave(a), clave(b)];
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
};

export const montarSaldos = (p: Problema, destino: number[], e: Evaluacion): Omit<Saldo, 'explicacion'>[] =>
  p.personas.map((persona, i) => ({
    personaId: persona.id,
    parteCent: p.parteTotal[i],
    valorBienesCent: e.valorTotal[i],
    importeCent: e.saldo[i],
    aportaCent: e.aporta[i],
    porHerencia: p.herencias
      .map((h, k) => ({
        herenciaId: h.id,
        parteCent: p.parte[i][k],
        valorBienesCent: e.valor[i][k],
        importeCent: p.parte[i][k] - e.valor[i][k],
      }))
      .filter((_, k) => p.herencias[k].cuotas.some((c) => c.personaId === persona.id)),
    satisfaccion: e.puntos[i] / p.escala,
    puntosAlcanzables: p.puntosAlcanzables[i] / p.escala,
    prefiereLoDe: p.personas
      .filter((_, k) => {
        if (k === i || !p.peso[i] || !p.peso[k]) return false;
        const lote = p.unidades.flatMap((u, n) => (destino[n] === k ? [{ u, n }] : []));
        const podria = lote.every(({ u }) => u.permitida[i]) && cabe(p, i, p.herencias.map((_, h) => suma(lote.map(({ u }) => u.valorPorHerencia[h]))));
        const suyo = p.fijoPuntos[i] + suma(lote.map(({ u }) => u.puntos[i]));
        return podria && BigInt(suyo) * p.peso[i] > BigInt(e.puntos[i]) * p.peso[k];
      })
      .map((x) => x.id),
  }));
