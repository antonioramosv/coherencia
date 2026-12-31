import { avisoCompensa, avisoExcesoEvitable, avisoMejorEnConjunto, avisosDeCondiciones } from './avisar.js';
import { formatearEuros } from './dinero.js';
import { diagnosticarLimites, sinDestino } from './diagnosticar.js';
import { explicar } from './explicar.js';
import { opcionesDeCompartir } from './compartir.js';
import { crearResolver } from './lineal.js';
import { optimizar } from './optimizar.js';
import { evaluar, montarSaldos, porId, preparar, suma, type Evaluacion, type Problema } from './preparar.js';
import type { Asignacion, Aviso, Entrada, OpcionCompartir, Opciones, Resultado, ResultadoReparto } from './tipos.js';
import { EntradaInvalida, validar } from './validar.js';

export const VERSION_MOTOR = '0.2.0';
const versionMotor = VERSION_MOTOR;
/** Mil millones de euros: más que cualquier inventario que admita la app. */
const SIN_LIMITE = 100_000_000_000;

/** Comprueba todo lo que no depende de cómo se repartan los bienes. */
const previo = (e: Entrada): { separado: Problema; conjunto: Problema | null } | { r: Resultado } => {
  validar(e);
  const p = preparar(e);
  if (p.causas.length) {
    const donacion = p.causas.some((c) => c.tipo === 'donacion_supera_parte');
    const mensaje = donacion ? 'Acordar si quien recibió la donación conserva el exceso o lo compensa, con ayuda de un profesional.' : 'Revisar las condiciones indicadas.';
    return { r: { tipo: 'sin_solucion', versionMotor, causas: p.causas, salidas: [{ tipo: 'revisar_condiciones', mensaje }] } };
  }
  const conjunto = preparar(e, true);
  // El dinero de una herencia solo paga deudas de otra si heredan las mismas personas
  const faltas = (e.dineroConjunto ? conjunto : p).bloques
    .map((b) => ({ herenciasIds: b.map((k) => p.herencias[k].id), importeCent: -suma(b.map((k) => p.dinero[k])) }))
    .filter((f) => f.importeCent > 0);
  if (faltas.length)
    return {
      r: {
        tipo: 'falta_liquidez',
        versionMotor,
        faltas,
        mensaje: `Faltan ${formatearEuros(suma(faltas.map((f) => f.importeCent)))} para pagar las deudas${avisosDeCondiciones(p).some((a) => a.tipo === 'deuda_de_legado') ? ', incluidas las de los bienes legados' : ''}. Hay que marcar algún bien para vender.`,
      },
    };
  const sin = sinDestino(p);
  if (sin.causas.length) return { r: { tipo: 'sin_solucion', versionMotor, ...sin } };
  const compensable = conjunto.bloques.some((b) => b.length > 1) || (conjunto.bloques.length > 1 && conjunto.clases.some((c) => c.length > 1));
  return { separado: p, conjunto: compensable ? conjunto : null };
};

const montar = (p: Problema, destino: number[], ev: Evaluacion, origen: 'optimo' | 'cortado' | 'manual', cuadraPorHerencia: boolean, avisos: Aviso[], opcionesCompartir: OpcionCompartir[]): ResultadoReparto => {
  const textos = explicar(p, destino, ev, origen);
  const asignaciones: Asignacion[] = [
    ...p.fijas,
    ...p.unidades.flatMap((u, n) =>
      u.bienes.map((b) => ({ bienId: b.id, personaId: p.personas[destino[n]].id, parte: { num: 1, den: 1 }, obligatoria: u.obligatoria, aparte: false })),
    ),
  ].sort((a, b) => porId(a.bienId, b.bienId) || porId(a.personaId, b.personaId));
  return {
    tipo: 'reparto',
    versionMotor,
    optimo: origen === 'optimo',
    dineroCent: suma(p.dinero),
    dependeDeVentas: p.entrada.bienes.some((b) => b.destino === 'vender'),
    cuadraPorHerencia,
    avisos: [...avisosDeCondiciones(p), ...(cuadraPorHerencia ? [] : [avisoCompensa(p, ev)]), ...avisos],
    opcionesCompartir,
    asignaciones,
    saldos: montarSaldos(p, destino, ev).map((s, i) => ({ ...s, explicacion: textos[i] })),
  };
};

/**
 * Calcula el reparto más justo que respeta las condiciones y los límites de cada persona.
 * Con varias herencias busca primero uno que cuadre en cada una, y solo si no existe compensa entre ellas.
 */
export const calcularReparto = async (e: Entrada, opciones: Opciones = {}): Promise<Resultado> => {
  const inicio = previo(e);
  if ('r' in inicio) return inicio.r;
  const { separado, conjunto } = inicio;
  const resolver = await crearResolver(opciones.limiteSegundos ?? 30, opciones.maxNodos ?? 20_000);

  let demostrado = true;
  if (!conjunto || !e.preferirConjunto) {
    const b = optimizar(separado, resolver);
    if (b.tipo === 'encontrado') {
      const { destino, e: ev } = b.reparto;
      const avisos = avisoExcesoEvitable(separado, ev, resolver);
      const junto = conjunto && optimizar(conjunto, resolver);
      if (junto?.tipo === 'encontrado') avisos.push(...avisoMejorEnConjunto(conjunto!, ev, junto.reparto.e));
      return montar(separado, destino, ev, b.optimo ? 'optimo' : 'cortado', true, avisos, opcionesDeCompartir(separado, ev, false, resolver));
    }
    if (!conjunto && b.tipo === 'imposible') return { tipo: 'sin_solucion', versionMotor, ...diagnosticarLimites(separado, resolver) };
    demostrado = b.tipo === 'imposible';
  }
  if (conjunto) {
    const b = optimizar(conjunto, resolver);
    if (b.tipo === 'encontrado') {
      const { destino, e: ev } = b.reparto;
      const origen = b.optimo && demostrado ? 'optimo' : 'cortado';
      const avisos = avisoExcesoEvitable(conjunto, ev, resolver);
      const porSeparado = evaluar(separado, destino);
      const opciones = opcionesDeCompartir(conjunto, ev, true, resolver);
      return porSeparado.cumple ? montar(separado, destino, porSeparado, origen, true, avisos, opciones) : montar(conjunto, destino, ev, origen, false, avisos, opciones);
    }
    if (b.tipo === 'imposible') return { tipo: 'sin_solucion', versionMotor, ...diagnosticarLimites(conjunto, resolver) };
  }
  return { tipo: 'no_concluyente', versionMotor, mensaje: 'No se ha encontrado un reparto en el tiempo disponible, aunque podría existir.' };
};

/**
 * Evalúa un reparto ajustado a mano. `destinos` indica la persona de cada bien que se reparte.
 * `publicable` es false si supera la aportación máxima de alguien o incumple una condición.
 *
 * Con `acordado`, lo hablan las propias personas: solo se miran las condiciones, y ni el resultado ni
 * `publicable` dependen de los límites o los «no lo quiero», que siguen siendo secretos.
 * `enConjunto` dice si se compensa entre herencias, porque sin límites no se puede deducir.
 */
export const evaluarReparto = (
  e: Entrada,
  destinos: Record<string, string>,
  { acordado }: { acordado?: { enConjunto: boolean } } = {},
): { reparto: ResultadoReparto; publicable: boolean } | { resultado: Resultado } => {
  const inicio = previo(acordado ? { ...e, personas: e.personas.map((x) => ({ ...x, aportacionMaxCent: SIN_LIMITE, noQuiere: [] })) } : e);
  if ('r' in inicio) return { resultado: inicio.r };
  const p = inicio.separado;
  const problemas: string[] = [];
  const destino = p.unidades.map((u) => {
    const elegidos = new Set(u.bienes.map((b) => destinos[b.id]));
    const i = p.personas.findIndex((x) => elegidos.has(x.id));
    if (elegidos.size > 1) problemas.push(`${u.bienes.map((b) => b.id).join(', ')}: van juntos`);
    else if (i < 0) problemas.push(`${u.bienes[0].id}: falta una persona válida`);
    return i;
  });
  if (problemas.length) throw new EntradaInvalida(problemas);
  const porSeparado = evaluar(p, destino);
  const separado = acordado ? !acordado.enConjunto : porSeparado.cumple;
  const usado = separado || !inicio.conjunto ? p : inicio.conjunto;
  const ev = usado === p ? porSeparado : evaluar(usado, destino);
  // La explicación de cada persona compara con lo que ella indicó
  const conSusLimites = acordado ? { ...usado, personas: usado.personas.map((x) => e.personas.find((y) => y.id === x.id)!) } : usado;
  return { reparto: montar(conSusLimites, destino, ev, 'manual', usado === p, [], []), publicable: ev.cumple };
};
