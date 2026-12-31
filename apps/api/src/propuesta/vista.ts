import type { Borrador, ParteDePersona, PropuestaPublicada } from '@coherencia/comun';
import { type Aviso, type Entrada, repartibles, type Resultado, type ResultadoReparto, type Saldo } from '@coherencia/motor';
import type { Foto } from '../procesos/foto.ts';

export interface Guardada {
  entrada: Entrada;
  resultado: Resultado;
  foto: Foto;
  motivosDestino: Record<string, string>;
  /** Foto de portada de cada bien, si la hay. */
  portadas: ReadonlyMap<string, string>;
  /** Personas, por antigüedad. */
  orden: string[];
}

const suma = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
const porcentaje = (s: Saldo) => (s.puntosAlcanzables > 0 ? Math.min(100, Math.floor((s.satisfaccion * 100) / s.puntosAlcanzables)) : null);

const breve = (g: Guardada, id: string) => {
  const b = g.foto.bienes.find((x) => x.id === id)!;
  return { id, nombre: b.nombre, categoria: b.categoria, valorCent: b.valorCent - b.cargaCent - b.gravamenCent, fotoId: g.portadas.get(id) ?? null };
};
const seVe = (g: Guardada, ve: ReadonlySet<string>, bienId: string) => g.foto.bienes.find((x) => x.id === bienId)!.herencias.some((h) => ve.has(h.herenciaId));

/** En el orden en que se añadieron, que es el de toda la app. */
const enOrden = <T extends { participanteId: string }>(g: Guardada, xs: T[]) => {
  const orden = g.orden;
  return xs.sort((a, b) => orden.indexOf(a.participanteId) - orden.indexOf(b.participanteId));
};

/** Lo que es de todos: bienes y dinero. Con varias herencias, solo las que puede ver quien pregunta. */
export const personas = (g: Guardada, r: ResultadoReparto, ve: ReadonlySet<string>): ParteDePersona[] => {
  const nombre = new Map(g.foto.personas.map((p) => [p.id, p.nombre]));
  const obligadas = new Set(g.entrada.obligatorias!.map((o) => o.bienId));
  const puesto = (id: string) => g.foto.bienes.findIndex((b) => b.id === id);
  return enOrden(g, r.saldos.flatMap((s) => {
    const suyas = s.porHerencia.filter((h) => ve.has(h.herenciaId));
    if (!suyas.length) return [];
    return [{
      participanteId: s.personaId,
      nombre: nombre.get(s.personaId)!,
      parteCent: suma(suyas.map((h) => h.parteCent)),
      valorBienesCent: suma(suyas.map((h) => h.valorBienesCent)),
      importeCent: suma(suyas.map((h) => h.importeCent)),
      bienes: r.asignaciones.filter((a) => a.personaId === s.personaId && seVe(g, ve, a.bienId)).sort((x, y) => puesto(x.bienId) - puesto(y.bienId)).map((a) => {
        const b = g.foto.bienes.find((x) => x.id === a.bienId)!;
        const paga = !a.aparte || g.entrada.obligatorias!.some((o) => o.bienId === a.bienId && o.pagaCarga);
        return {
          ...breve(g, a.bienId),
          // La deuda de un legado la paga la herencia
          valorCent: b.valorCent - b.gravamenCent - (paga ? b.cargaCent : 0),
          aparte: a.aparte,
          fijo: a.parte.den > a.parte.num || obligadas.has(a.bienId),
          compartido: a.parte.num === a.parte.den ? null : {
            num: a.parte.num, den: a.parte.den, con: r.asignaciones.filter((x) => x.bienId === a.bienId && x.personaId !== a.personaId).map((x) => nombre.get(x.personaId)!),
          },
        };
      }),
    }];
  }));
};

export const fuera = (g: Guardada, ve: ReadonlySet<string>): PropuestaPublicada['fuera'] =>
  g.entrada.bienes.filter((b) => (b.destino === 'vender' || b.destino === 'donar') && seVe(g, ve, b.id)).map((b) => ({
    ...breve(g, b.id), destino: b.destino === 'vender' ? 'VENDER' : 'DONAR', motivo: g.motivosDestino[b.id] ?? null,
  }));

/** Sin los que hablan de satisfacción, que son solo para quien coordina, ni los de herencias que no se ven. */
export const avisos = (g: Guardada, r: ResultadoReparto, ve: ReadonlySet<string>): string[] => {
  const todas = g.foto.herencias.every((h) => ve.has(h.id));
  const vale = (a: Aviso) => a.tipo !== 'mejor_en_conjunto' && (todas || ('bienId' in a && seVe(g, ve, a.bienId)));
  return [
    ...r.avisos.filter(vale).map((a) => a.mensaje),
    ...(!todas && !r.cuadraPorHerencia ? ['Parte del reparto se compensa entre herencias. Puede tener impuestos: consultadlo antes de aceptar.'] : []),
  ];
};

/** Lo propio de una persona. Nadie recibe esto de otra. */
export const mia = (g: Guardada, r: ResultadoReparto, personaId: string): PropuestaPublicada['mia'] => {
  const s = r.saldos.find((x) => x.personaId === personaId);
  if (!s) return null;
  const propia = porcentaje(s);
  const todos = r.saldos.map(porcentaje).filter((x) => x !== null);
  return {
    participanteId: personaId,
    explicacion: s.explicacion,
    // Con dos personas, el mínimo sería el dato de la otra
    satisfaccion: propia === null ? null : { propia, minimo: todos.length > 2 ? Math.min(...todos) : null },
    porHerencia: s.porHerencia.map((h) => ({ nombre: g.foto.herencias.find((x) => x.id === h.herenciaId)!.nombre, parteCent: h.parteCent, valorBienesCent: h.valorBienesCent })),
  };
};

const POR_LIMITES = ['bien_supera_limites', 'combinacion_supera_limites'];
const unidadesLibres = (e: Entrada) => repartibles(e).filter((u) => !u.asignado && !u.noVender);

/** Grupos de bienes que se pueden vender para que exista un reparto. */
export const vendibles = (entrada: Entrada, r: Resultado): string[][] =>
  r.tipo === 'falta_liquidez' ? unidadesLibres(entrada).map((u) => u.bienesIds)
  : r.tipo === 'sin_solucion' ? r.salidas.flatMap((s) => (s.tipo === 'vender' ? [s.bienesIds] : []))
  : [];

/**
 * El borrador para quien coordina. Con `todo` a false, porque también hereda, no lleva nada que salga
 * de las preferencias o los límites de los demás.
 */
export const resultado = (g: Guardada, publicable: boolean, aportacionPedida: boolean, todo: boolean): Borrador['resultado'] => {
  const { resultado: r, entrada: e } = g;
  const ve = new Set(g.foto.herencias.map((h) => h.id));
  if (r.tipo !== 'reparto') {
    const nombre = (id: string) => ({ id, nombre: g.foto.bienes.find((b) => b.id === id)!.nombre });
    const porAportaciones = r.tipo === 'sin_solucion' && r.causas.some((c) => POR_LIMITES.includes(c.tipo));
    // Si basta con lo mismo que falta en total, no hace falta repetirlo persona por persona
    const falta = r.tipo === 'sin_solucion' ? (r.salidas.find((s) => s.tipo === 'aumentar_aportaciones')?.totalCent ?? null) : null;
    return {
      tipo: 'SIN_SOLUCION',
      causas: r.tipo !== 'sin_solucion' ? [r.mensaje] : porAportaciones && !todo ? ['Todavía no hay un reparto posible con lo que cada persona ha dicho que puede aportar.'] : r.causas.map((c) => c.mensaje),
      faltaCent: todo ? falta : null,
      salidas: r.tipo === 'sin_solucion' ? r.salidas.filter((s) => s.tipo === 'revisar_condiciones' || (todo && s.tipo === 'aumentar_aportacion_de' && s.importeCent !== falta)).map((s) => s.mensaje) : [],
      vender: vendibles(e, r).map((ids) => ({ bienes: ids.map(nombre) })),
      porAportaciones, aportacionPedida,
    };
  }
  const nombre = new Map(g.foto.personas.map((p) => [p.id, p.nombre]));
  const limite = new Map(e.personas.map((p) => [p.id, p.aportacionMaxCent]));
  const saldo = (id: string) => r.saldos.find((s) => s.personaId === id)!;
  const supera = (id: string) => saldo(id).aportaCent > limite.get(id)!;
  const problemas = !todo || publicable ? [] : [
    ...r.saldos.filter((s) => supera(s.personaId)).map((s) => `${nombre.get(s.personaId)} aportaría más de lo que indicó.`),
    ...repartibles(e).flatMap((u) => {
      const quien = r.asignaciones.find((a) => a.bienId === u.bienesIds[0])!.personaId;
      if (u.asignado) return [];
      const bien = g.foto.bienes.find((b) => b.id === u.bienesIds[0])!.nombre;
      if (!u.candidatos.includes(quien)) return [`${bien} no puede ser para ${nombre.get(quien)}.`];
      return e.personas.find((p) => p.id === quien)!.noQuiere?.some((x) => u.bienesIds.includes(x)) ? [`${nombre.get(quien)} no quiere ${bien}.`] : [];
    }),
  ];
  const mejor = r.avisos.find((a) => a.tipo === 'mejor_en_conjunto');
  return {
    tipo: 'REPARTO',
    publicable,
    problemas: !todo || publicable || problemas.length ? problemas : ['Este reparto no respeta los límites entre herencias.'],
    optimo: r.optimo, dependeDeVentas: r.dependeDeVentas, dineroCent: r.dineroCent,
    personas: personas(g, r, ve).map((p) => {
      const s = saldo(p.participanteId);
      return {
        ...p,
        privado: todo ? {
          satisfaccion: porcentaje(s), aportacionMaxCent: limite.get(p.participanteId)!, superaLimite: supera(p.participanteId),
          prefiereLoDe: s.prefiereLoDe.map((x) => nombre.get(x)!), explicacion: s.explicacion,
        } : null,
      };
    }),
    fuera: fuera(g, ve),
    avisos: avisos(g, r, ve),
    conjunto: e.preferirConjunto ? { texto: 'Las herencias se reparten como un conjunto. Puede tener impuestos.', elegido: true }
      : mejor ? { texto: todo ? mejor.mensaje : 'También se puede compensar entre herencias. Puede tener impuestos.', elegido: false } : null,
    compartir: todo ? r.opcionesCompartir.map((o) => ({ bienId: o.bienId, bien: g.foto.bienes.find((b) => b.id === o.bienId)!.nombre, texto: o.mensaje })) : [],
  };
};
