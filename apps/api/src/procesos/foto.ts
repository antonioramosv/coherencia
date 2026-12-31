import type { Entrada } from '@coherencia/motor';
import type { Tx } from '../comun/prisma.service.ts';

/** Todo lo que hace falta para repartir, tal como estaba en un momento. Es lo que se congela con el inventario. */
export const fotografiar = async (tx: Tx, procesoId: string) => {
  const [proceso, personas, herencias, bienes, condiciones] = await Promise.all([
    tx.proceso.findUniqueOrThrow({ where: { id: procesoId }, select: { dineroConjunto: true } }),
    tx.participante.findMany({ where: { procesoId, cuotas: { some: {} } }, select: { id: true, nombre: true }, orderBy: { creadoEn: 'asc' } }),
    tx.herencia.findMany({ where: { procesoId }, include: { cuotas: true, deudas: true }, orderBy: { creadoEn: 'asc' } }),
    tx.bien.findMany({ where: { procesoId }, include: { herencias: true }, orderBy: [{ creadoEn: 'asc' }, { id: 'asc' }] }),
    tx.condicion.findMany({ where: { procesoId }, include: { bienes: true }, orderBy: { creadoEn: 'asc' } }),
  ]);
  return {
    dineroConjunto: proceso.dineroConjunto,
    personas,
    herencias: herencias.map((h) => ({
      id: h.id, nombre: h.nombre, territorio: h.territorio,
      cuotas: h.cuotas.map((c) => ({ participanteId: c.participanteId, num: c.num, den: c.den })),
      deudas: h.deudas.map((d) => ({ concepto: d.concepto, importeCent: Number(d.importeCent) })),
    })),
    bienes: bienes.map((b) => ({
      id: b.id, categoria: b.categoria, nombre: b.nombre, descripcion: b.descripcion,
      valorCent: Number(b.valorCent), cargaCent: Number(b.cargaCent), gravamenCent: Number(b.gravamenCent),
      origenValor: b.origenValor, fechaValor: b.fechaValor?.toISOString().slice(0, 10) ?? null, destino: b.destino,
      herencias: b.herencias.map((h) => ({ herenciaId: h.herenciaId, num: h.num, den: h.den })),
    })),
    condiciones: condiciones.map((c) => ({
      id: c.id, tipo: c.tipo, herenciaId: c.herenciaId, bienes: c.bienes.map((b) => b.bienId), participanteId: c.participanteId,
      aparte: c.aparte, pagaCarga: c.pagaCarga, importeCent: c.importeCent === null ? null : Number(c.importeCent), dispensa: c.dispensa,
      dosDonantes: c.dosDonantes, otraHerenciaId: c.otraHerenciaId, titular: c.titular, clausula: c.clausula,
    })),
  };
};
export type Foto = Awaited<ReturnType<typeof fotografiar>>;
/** El inventario congelado de una versión. */
export const leerFoto = (v: { contenido: string }) => JSON.parse(v.contenido) as Foto;

export interface Respuesta {
  aportacionMaxCent: number;
  puntos: Record<string, number>;
  noQuiere: string[];
  compartiria: string[];
}
const NADA: Respuesta = { aportacionMaxCent: 0, puntos: {}, noQuiere: [], compartiria: [] };

/** El motor pide que cada bien esté en un solo grupo: los que comparten alguno se unen. */
const unir = (grupos: string[][]): string[][] =>
  grupos.reduce<string[][]>((r, g) => {
    const tocan = r.filter((x) => x.some((b) => g.includes(b)));
    return [...r.filter((x) => !tocan.includes(x)), [...new Set([...tocan.flat(), ...g])]];
  }, []);

/** Entrada del motor. Quien no ha respondido cuenta con 0 puntos y no aporta dinero. */
export const aEntrada = (f: Foto, respuestas: ReadonlyMap<string, Respuesta> = new Map()): Entrada => {
  const heredan = new Set(f.personas.map((p) => p.id));
  const de = (tipo: Foto['condiciones'][number]['tipo']) => f.condiciones.filter((c) => c.tipo === tipo);
  // Lo que se refiere a quien ya no hereda lo señala `revisar`
  const deAlguien = (tipo: 'BIEN_PARA' | 'BIEN_NO_PARA') => de(tipo).filter((c) => heredan.has(c.participanteId!));
  const suma = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
  const noVender = new Set(de('NO_VENDER').flatMap((c) => c.bienes));
  return {
    dineroConjunto: f.dineroConjunto,
    personas: f.personas.map((p) => ({ ...p, ...(respuestas.get(p.id) ?? NADA) })),
    herencias: f.herencias.map((h) => ({
      id: h.id, nombre: h.nombre,
      dineroCent: suma(f.bienes.filter((b) => b.categoria === 'DINERO' && b.herencias.some((x) => x.herenciaId === h.id)).map((b) => b.valorCent)),
      deudasCent: suma(h.deudas.map((d) => d.importeCent)),
      cuotas: h.cuotas.map((c) => ({ personaId: c.participanteId, num: c.num, den: c.den })),
    })),
    bienes: f.bienes.filter((b) => b.categoria !== 'DINERO').map((b) => ({
      id: b.id, nombre: b.nombre, valorCent: b.valorCent, cargaCent: b.cargaCent, gravamenCent: b.gravamenCent, herencias: b.herencias,
      destino: b.destino.toLowerCase() as 'repartir' | 'vender' | 'donar', noVender: noVender.has(b.id),
    })),
    obligatorias: deAlguien('BIEN_PARA').map((c) => ({ bienId: c.bienes[0], personaId: c.participanteId!, motivo: c.clausula, aparte: c.aparte!, pagaCarga: c.pagaCarga })),
    exclusiones: deAlguien('BIEN_NO_PARA').map((c) => ({ bienId: c.bienes[0], personaId: c.participanteId!, motivo: c.clausula })),
    donaciones: de('DONACION').filter((c) => donacionValida(f, c)).map((c) => ({
      personaId: c.participanteId!, valorHoyCent: c.importeCent!, donantes: c.dosDonantes ? [c.herenciaId, c.otraHerenciaId] : [c.herenciaId], dispensa: c.dispensa!,
    })),
    grupos: unir(de('JUNTOS').map((c) => c.bienes)),
  };
};

/** Una donación solo se descuenta de la parte de quien hereda de quien donó. */
export const donacionValida = (f: Foto, c: Foto['condiciones'][number]) =>
  [c.herenciaId, c.otraHerenciaId].every((h) => h === null || f.herencias.some((x) => x.id === h && x.cuotas.some((q) => q.participanteId === c.participanteId)));
