import { sumanUno } from '@coherencia/comun';
import type { Acuerdo, Base, BienDoc, HerenciaDoc, PersonaDoc, Punto, SinAcuerdo } from './tipos.js';

/** Los datos no cuadran o faltan aceptaciones. No se genera ningún documento. */
export class DocumentoInvalido extends Error {
  override name = 'DocumentoInvalido';
}
const exigir = (ok: boolean, mensaje: string): void => {
  if (!ok) throw new DocumentoInvalido(mensaje);
};
export const suma = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);
export const neto = (b: BienDoc): number => b.valorCent - b.cargaCent - b.gravamenCent;
/** Un bien entero para una sola persona. */
export const entero = (a: { parte: { num: number; den: number } }): boolean => a.parte.num === a.parte.den;
/** Legados cuya deuda paga la herencia (art. 867 CC). */
export const legadosConDeuda = (d: Acuerdo): BienDoc[] => d.bienes.filter((b) => b.cargaCent && d.asignaciones.some((a) => a.bienId === b.id && a.aparte && !a.pagaCarga));
const unicos = (xs: string[]): boolean => new Set(xs).size === xs.length;

/** Personas cuyo acuerdo hace falta en una herencia. */
export const necesarias = (d: Base, h: HerenciaDoc): PersonaDoc[] =>
  d.personas.filter((p) => h.cuotas.some((c) => c.personaId === p.id) || p.acuerdoSinCuota.includes(h.id));

const comprobarBase = (d: Base): void => {
  const herencias = new Set(d.herencias.map((h) => h.id));
  const personas = new Set(d.personas.map((p) => p.id));
  exigir(unicos(d.herencias.map((h) => h.id)) && unicos(d.personas.map((p) => p.id)) && unicos(d.bienes.map((b) => b.id)), 'Hay identificadores repetidos');
  for (const h of d.herencias) {
    exigir(sumanUno(h.cuotas) && unicos(h.cuotas.map((c) => c.personaId)), `Las cuotas de «${h.nombre}» no suman 1`);
    exigir([...h.cuotas, ...h.donaciones].every((c) => personas.has(c.personaId)), `«${h.nombre}» menciona a alguien que no participa`);
  }
  for (const p of d.personas) {
    exigir(p.acuerdoSinCuota.every((x) => herencias.has(x)), `${p.nombre} figura en una herencia que no existe`);
  }
  for (const b of d.bienes) {
    exigir(b.herencias.every((x) => herencias.has(x.herenciaId)) && unicos(b.herencias.map((x) => x.herenciaId)) && sumanUno(b.herencias), `Las partes de «${b.nombre}» no son correctas`);
    exigir(b.categoria !== 'DINERO' || (b.herencias.length === 1 && b.cargaCent === 0 && b.gravamenCent === 0 && b.destino === 'REPARTIR'), `«${b.nombre}» es dinero y debe pertenecer a una sola herencia, sin cargas`);
  }
};

/** Dinero de la herencia, con las ventas previstas y sin las deudas. Solo exacto si no hay ventas compartidas. */
const dineroExacto = (d: Acuerdo, h: HerenciaDoc): number | null => {
  const suyos = d.bienes.filter((b) => (b.categoria === 'DINERO' || b.destino === 'VENDER') && b.herencias.some((x) => x.herenciaId === h.id));
  const legados = legadosConDeuda(d).filter((b) => b.herencias.some((x) => x.herenciaId === h.id));
  return [...suyos, ...legados].some((b) => b.herencias.length > 1) ? null : suma(suyos.map(neto)) - suma(legados.map((b) => b.cargaCent)) - suma(h.deudas.map((x) => x.importeCent));
};
/** `L`: dinero de todas las herencias. */
export const dineroTotal = (d: Acuerdo): number =>
  suma(d.bienes.filter((b) => b.categoria === 'DINERO' || b.destino === 'VENDER').map(neto)) - suma(legadosConDeuda(d).map((b) => b.cargaCent)) - suma(d.herencias.flatMap((h) => h.deudas.map((x) => x.importeCent)));

export const comprobarAcuerdo = (d: Acuerdo): void => {
  comprobarBase(d);
  const persona = new Map(d.personas.map((p) => [p.id, p]));
  const asignables = d.bienes.filter((b) => b.categoria !== 'DINERO' && (b.destino === 'REPARTIR' || b.destino === 'COPROPIEDAD'));
  exigir(d.asignaciones.every((a) => persona.has(a.personaId) && asignables.some((b) => b.id === a.bienId)), 'Hay una asignación de un bien o una persona que no corresponde');
  for (const b of asignables) {
    const suyas = d.asignaciones.filter((a) => a.bienId === b.id);
    exigir(sumanUno(suyas.map((a) => a.parte)) && unicos(suyas.map((a) => a.personaId)), `«${b.nombre}» no está asignado por completo`);
    exigir(b.destino === 'COPROPIEDAD' || suyas.length === 1, `«${b.nombre}» figura a nombre de varias personas sin ser copropiedad`);
    exigir(suyas.every((a) => !a.aparte || entero(a)), `«${b.nombre}» no puede ir aparte solo en parte`);
    exigir(suyas.every((a) => a.aparte || !a.pagaCarga), `Quien recibe «${b.nombre}» solo puede tener a su cargo la deuda si va aparte`);
  }

  // Cada persona con cuota tiene un saldo en cada una de sus herencias, y ninguno más
  const conCuota = d.herencias.flatMap((h) => h.cuotas.map((c) => `${h.id} ${c.personaId}`)).sort();
  const conSaldo = d.saldos.flatMap((s) => s.porHerencia.map((x) => `${x.herenciaId} ${s.personaId}`)).sort();
  exigir(JSON.stringify(conCuota) === JSON.stringify(conSaldo), 'Los saldos no corresponden a las cuotas');

  const aparte = new Set(d.asignaciones.filter((a) => a.aparte).map((a) => a.bienId));
  const aCuenta = asignables.filter((b) => !aparte.has(b.id));
  const todos = d.saldos.flatMap((s) => s.porHerencia);
  exigir(todos.every((x) => x.parteCent === x.valorBienesCent + x.importeCent), 'Lo que recibe alguien no coincide con su parte');
  // Regla 6: Σ saldos = L
  exigir(suma(todos.map((x) => x.importeCent)) === dineroTotal(d), 'Los saldos no suman el dinero disponible');
  exigir(suma(todos.map((x) => x.valorBienesCent)) === suma(aCuenta.map(neto)), 'El valor de los bienes repartidos no coincide con el inventario');
  for (const s of d.saldos) {
    const suyas = d.asignaciones.filter((a) => a.personaId === s.personaId && !a.aparte);
    const bienDe = (a: (typeof suyas)[number]) => d.bienes.find((x) => x.id === a.bienId)!;
    const den = suyas.reduce((t, a) => t * BigInt(a.parte.den), 1n);
    const num = suyas.reduce((t, a) => t + (BigInt(neto(bienDe(a))) * BigInt(a.parte.num) * den) / BigInt(a.parte.den), 0n);
    const holgura = suma(suyas.map((a) => (entero(a) ? 0 : bienDe(a).herencias.length)));
    const diferencia = BigInt(suma(s.porHerencia.map((x) => x.valorBienesCent))) * den - num;
    // Una copropiedad se redondea al céntimo en cada herencia
    exigir((diferencia < 0n ? -diferencia : diferencia) <= BigInt(holgura) * den, `El valor de los bienes de ${persona.get(s.personaId)!.nombre} no coincide con los asignados`);
  }
  for (const h of d.herencias) {
    const saldos = d.saldos.flatMap((s) => s.porHerencia.filter((x) => x.herenciaId === h.id).map((x) => ({ ...x, personaId: s.personaId })));
    const dinero = dineroExacto(d, h);
    exigir(dinero === null || suma(saldos.map((x) => x.importeCent)) === dinero, `El dinero de «${h.nombre}» no cuadra`);
    const donado = (p?: string) => suma(h.donaciones.filter((x) => p === undefined || x.personaId === p).map((x) => x.importeCent));
    const total = suma(saldos.map((x) => x.parteCent)) + donado();
    for (const x of saldos) {
      const c = h.cuotas.find((q) => q.personaId === x.personaId)!;
      const diferencia = BigInt(x.parteCent + donado(x.personaId)) * BigInt(c.den) - BigInt(total) * BigInt(c.num);
      exigir((diferencia < 0n ? -diferencia : diferencia) < BigInt(c.den), `La parte de ${persona.get(x.personaId)!.nombre} en «${h.nombre}» no corresponde a su cuota`);
    }
  }

  exigir(unicos(d.respuestas.map((r) => r.personaId)) && d.respuestas.every((r) => persona.has(r.personaId)), 'Hay respuestas repetidas o de quien no participa');
  exigir(d.respuestas.every((r) => r.propuestaVersion === d.propuesta.version), 'Hay respuestas a otra versión de la propuesta');
  for (const h of d.herencias) {
    if (h.regla.tipo !== 'ACUERDO_DE_TODOS') continue;
    // El silencio nunca cuenta como aceptación
    const falta = necesarias(d, h).find((p) => d.respuestas.find((r) => r.personaId === p.id)?.decision !== 'ACEPTA');
    exigir(!falta, `Falta la aceptación de ${falta?.nombre} en «${h.nombre}»`);
  }
};

/** Personas que deben estar conformes con un punto. */
export const necesariasEn = (d: Base, p: Punto): PersonaDoc[] => {
  const bien = 'bienId' in p ? d.bienes.find((b) => b.id === p.bienId) : undefined;
  const hs = bien ? d.herencias.filter((h) => bien.herencias.some((x) => x.herenciaId === h.id)) : d.herencias;
  return d.personas.filter((x) => hs.some((h) => necesarias(d, h).includes(x)));
};
export const faltanEn = (d: Base, p: Punto): number => necesariasEn(d, p).filter((x) => !p.conformes.some((c) => c.personaId === x.id)).length;

export const comprobarSinAcuerdo = (d: SinAcuerdo): void => {
  comprobarBase(d);
  const personas = new Set(d.personas.map((p) => p.id));
  exigir(unicos(d.puntos.map((p) => `${p.tipo} ${'bienId' in p ? p.bienId : ''}`)), 'Hay puntos repetidos');
  for (const p of d.puntos) {
    exigir(!('bienId' in p) || d.bienes.some((b) => b.id === p.bienId), 'Un punto menciona un bien que no está en el inventario');
    exigir(p.conformes.every((c) => personas.has(c.personaId)), 'Un punto menciona a quien no participa');
    if (p.tipo !== 'DESTINO') continue;
    exigir(!p.para || (p.para.every((x) => personas.has(x.personaId)) && unicos(p.para.map((x) => x.personaId)) && sumanUno(p.para.map((x) => x.parte))), 'Un destino acordado no reparte el bien por completo');
    exigir(!!p.para || faltanEn(d, p) > 0, 'Un destino acordado no dice para quién es');
  }
};
