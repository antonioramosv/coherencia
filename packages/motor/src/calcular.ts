import { formatearEuros } from './dinero.js';
import { diagnosticarLimites, sinDestino } from './diagnosticar.js';
import { explicar } from './explicar.js';
import { crearResolver } from './lineal.js';
import { optimizar } from './optimizar.js';
import { evaluar, montarSaldos, porId, preparar, suma, type Evaluacion, type Problema } from './preparar.js';
import type { Asignacion, Entrada, Opciones, Resultado, ResultadoReparto } from './tipos.js';
import { EntradaInvalida, validar } from './validar.js';

export const VERSION_MOTOR = '0.1.0';
const versionMotor = VERSION_MOTOR;

/** Comprueba todo lo que no depende de cómo se repartan los bienes. */
const previo = (e: Entrada): { p: Problema } | { r: Resultado } => {
  validar(e);
  const p = preparar(e);
  if (p.causas.length)
    return { r: { tipo: 'sin_solucion', versionMotor, causas: p.causas, salidas: [{ tipo: 'revisar_condiciones', mensaje: 'Revisar las condiciones indicadas.' }] } };
  const total = suma(p.dinero);
  const faltas = e.dineroConjunto
    ? total < 0 ? [{ importeCent: -total }] : []
    : p.dinero.flatMap((d, k) => (d < 0 ? [{ herenciaId: p.herencias[k].id, importeCent: -d }] : []));
  if (faltas.length)
    return {
      r: {
        tipo: 'falta_liquidez',
        versionMotor,
        faltas,
        mensaje: `Faltan ${formatearEuros(suma(faltas.map((f) => f.importeCent)))} para pagar las deudas. Hay que marcar algún bien para vender.`,
      },
    };
  const sin = sinDestino(p);
  return sin.causas.length ? { r: { tipo: 'sin_solucion', versionMotor, ...sin } } : { p };
};

const montar = (p: Problema, destino: number[], ev: Evaluacion, origen: 'optimo' | 'cortado' | 'manual'): ResultadoReparto => {
  const textos = explicar(p, destino, ev, origen);
  const asignaciones: Asignacion[] = [
    ...p.fijas,
    ...p.unidades.flatMap((u, n) =>
      u.bienes.map((b) => ({ bienId: b.id, personaId: p.personas[destino[n]].id, porcentaje: 100, obligatoria: u.obligatoria, aparte: false })),
    ),
  ].sort((a, b) => porId(a.bienId, b.bienId) || porId(a.personaId, b.personaId));
  return {
    tipo: 'reparto',
    versionMotor,
    optimo: origen === 'optimo',
    dineroCent: suma(p.dinero),
    dependeDeVentas: p.entrada.bienes.some((b) => b.destino === 'vender'),
    asignaciones,
    saldos: montarSaldos(p, destino, ev).map((s, i) => ({ ...s, explicacion: textos[i] })),
  };
};

/** Calcula el reparto más justo que respeta las condiciones y los límites de cada persona. */
export const calcularReparto = async (e: Entrada, opciones: Opciones = {}): Promise<Resultado> => {
  const inicio = previo(e);
  if ('r' in inicio) return inicio.r;
  const { p } = inicio;
  const resolver = await crearResolver(opciones.limiteSegundos ?? 30, opciones.maxNodos ?? 20_000);
  const b = optimizar(p, resolver);
  if (b.tipo === 'encontrado') return montar(p, b.reparto.destino, b.reparto.e, b.optimo ? 'optimo' : 'cortado');
  if (b.tipo === 'imposible') return { tipo: 'sin_solucion', versionMotor, ...diagnosticarLimites(p, resolver) };
  return { tipo: 'no_concluyente', versionMotor, mensaje: 'No se ha encontrado un reparto en el tiempo disponible, aunque podría existir.' };
};

/**
 * Evalúa un reparto ajustado a mano. `destinos` indica la persona de cada bien que se reparte.
 * `publicable` es false si supera la aportación máxima de alguien o incumple una condición.
 */
export const evaluarReparto = (
  e: Entrada,
  destinos: Record<string, string>,
): { reparto: ResultadoReparto; publicable: boolean } | { resultado: Resultado } => {
  const inicio = previo(e);
  if ('r' in inicio) return { resultado: inicio.r };
  const { p } = inicio;
  const problemas: string[] = [];
  const destino = p.unidades.map((u) => {
    const elegidos = new Set(u.bienes.map((b) => destinos[b.id]));
    const i = p.personas.findIndex((x) => elegidos.has(x.id));
    if (elegidos.size > 1) problemas.push(`${u.bienes.map((b) => b.id).join(', ')}: van juntos`);
    else if (i < 0) problemas.push(`${u.bienes[0].id}: falta una persona válida`);
    return i;
  });
  if (problemas.length) throw new EntradaInvalida(problemas);
  const ev = evaluar(p, destino);
  return { reparto: montar(p, destino, ev, 'manual'), publicable: ev.cumple };
};
