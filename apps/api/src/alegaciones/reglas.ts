import { type AccionAlegacion, ASUNTOS_DE_INVENTARIO, DIAS_SIN_RESPUESTA, FASES_CON_ALEGACIONES } from '@coherencia/comun';
import type { Prisma } from '../generado/client.ts';

/** Las reglas del circuito, sin base de datos. */

export const COMPLETA = {
  autor: true,
  pasos: { include: { autor: { select: { nombre: true } } }, orderBy: { orden: 'asc' } },
  acuerdos: {
    include: { lanzadoPor: { select: { nombre: true } }, partes: { include: { participante: { select: { nombre: true } }, respondidoPor: { select: { nombre: true } } }, orderBy: { participante: { creadoEn: 'asc' } } } },
    orderBy: { creadoEn: 'asc' },
  },
  documentos: { orderBy: { creadoEn: 'asc' } },
} satisfies Prisma.AlegacionInclude;
export type Completa = Prisma.AlegacionGetPayload<{ include: typeof COMPLETA }>;

/** Herencias que le afectan: en las que tiene cuota y en las que hace falta su acuerdo sin tenerla. */
export const CON_HERENCIAS = { cuotas: { select: { herenciaId: true } }, necesariaEn: { select: { herenciaId: true } } } satisfies Prisma.ParticipanteInclude;
/** Lo que hace falta saber de cada participante para decidir. */
export type Persona = Prisma.ParticipanteGetPayload<{ include: typeof CON_HERENCIAS }>;
export const leAfecta = (p: Persona, herencias: string[]) => [...p.cuotas, ...p.necesariaEn].some((c) => herencias.includes(c.herenciaId));
/** En nombre de quién actúa. */
export const personaDe = (p: { id: string; representaAId: string | null }) => p.representaAId ?? p.id;

const afecta = (personas: Persona[], persona: string, herencias: string[]) => personas.some((p) => p.id === persona && leAfecta(p, herencias));
/** A quien coordina también le afecta lo que se discute: es parte, y no puede cerrarlo en solitario. */
export const conInteres = (personas: Persona[], herencias: string[]) => personas.some((p) => p.rol === 'COORDINADOR' && leAfecta(p, herencias));

type Minima = { autorId: string; abierta: boolean; herencias: string[]; creadoEn: Date };
/** Quien recibe la coordinación no lee lo que se contó en reserva a quien coordinaba antes. */
export const leeReservado = (yo: Persona, creadoEn: Date) => yo.rol === 'COORDINADOR' && (!yo.coordinaDesde || creadoEn >= yo.coordinaDesde);
export const esSuya = (x: Pick<Minima, 'autorId'>, yo: Persona, personas: Persona[]) => {
  const autor = personas.find((p) => p.id === x.autorId);
  return !!autor && personaDe(autor) === personaDe(yo);
};
/** Lo suyo, salvo lo que contó en reserva quien usaba antes ese acceso y eliminó su cuenta. */
export const leeLoSuyo = (x: Pick<Minima, 'autorId'>, yo: Persona, personas: Persona[], creadoEn: Date) => {
  const desde = personas.find((p) => p.id === personaDe(yo))?.accesoDesde;
  return esSuya(x, yo, personas) && (!desde || creadoEn >= desde);
};
/** Reservada: su autor y quien coordina. Abierta: además, quien puede ver alguna de las herencias afectadas. */
export const puedeVer = (x: Minima, yo: Persona, personas: Persona[]) =>
  leeReservado(yo, x.creadoEn) || leeLoSuyo(x, yo, personas, x.creadoEn) || (x.abierta && (yo.rol === 'COORDINADOR' || yo.rol === 'OBSERVADOR' || afecta(personas, personaDe(yo), x.herencias)));

/** Impide pasar de fase: espera respuesta, un acuerdo, el visto bueno de alguien imparcial o que se haga el cambio. */
export const bloquea = (x: { estado: Completa['estado']; porAplicar: boolean }, interes: boolean) =>
  x.estado === 'ABIERTA' || x.estado === 'EN_ACUERDO' || (x.estado === 'RESPONDIDA' && interes) || (x.estado !== 'RETIRADA' && x.porAplicar);

export const acciones = (x: Completa, yo: Persona, personas: Persona[], fase: Completa['fase'], ahora = new Date()): AccionAlegacion[] => {
  if (!FASES_CON_ALEGACIONES.includes(fase) || !puedeVer(x, yo, personas)) return [];
  const coordina = yo.rol === 'COORDINADOR';
  const mia = esSuya(x, yo, personas);
  const interes = conInteres(personas, x.herencias);
  const viva = x.estado === 'ABIERTA' || x.estado === 'RESPONDIDA' || x.estado === 'EN_ACUERDO';
  const conVoz = yo.rol !== 'OBSERVADOR';
  const acuerdo = x.acuerdos.find((k) => k.estado === 'ABIERTO');
  const respondida = x.pasos.some((p) => p.tipo === 'RESPUESTA');
  const esperaLarga = ahora.getTime() - x.creadoEn.getTime() > DIAS_SIN_RESPUESTA * 86_400_000;
  // El visto bueno lo da su autor o, si está abierta y quien coordina es parte, la persona imparcial designada
  const imparcial = yo.esArbitro && x.abierta && interes;
  const puede: Record<AccionAlegacion, boolean> = {
    ESCRIBIR: viva && conVoz,
    ADJUNTAR: viva && conVoz,
    ABRIR: viva && !x.abierta && (mia || coordina),
    RESPONDER: coordina && !mia && x.estado === 'ABIERTA',
    CONFORMIDAD: x.estado === 'RESPONDIDA' && (mia || imparcial),
    PEDIR_ACUERDO: (x.estado === 'ABIERTA' || x.estado === 'RESPONDIDA') && (coordina || (mia && (respondida || esperaLarga))),
    RESPONDER_ACUERDO: conVoz && !!acuerdo?.partes.some((p) => p.participanteId === personaDe(yo) && !p.respuesta),
    // Solo al vencer el plazo: hacerlo antes revelaría que alguien ha dicho que no
    CERRAR_ACUERDO: !!acuerdo && acuerdo.plazo <= ahora && (coordina || acuerdo.lanzadoPorId === yo.id),
    DEJAR_CONSTANCIA: coordina && x.estado === 'ABIERTA' && x.acuerdos.some((k) => k.estado === 'NO_ALCANZADO'),
    APLICAR: coordina && x.porAplicar && (x.estado === 'RESUELTA' || (x.estado === 'RESPONDIDA' && !interes)) && (fase === 'INVENTARIO' || !ASUNTOS_DE_INVENTARIO.includes(x.asunto)),
    RETIRAR: mia && x.estado === 'ABIERTA',
  };
  return (Object.keys(puede) as AccionAlegacion[]).filter((k) => puede[k]);
};
