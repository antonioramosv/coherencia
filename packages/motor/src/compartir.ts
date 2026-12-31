import type { Resolver } from './lineal.js';
import { optimizar } from './optimizar.js';
import { lista, porId, preparar, type Evaluacion, type Problema } from './preparar.js';
import type { Bien, OpcionCompartir } from './tipos.js';

/**
 * Bienes que se podrían compartir a partes iguales entre todas las personas que lo aceptaron.
 * Solo parte de un reparto que ya existe, así que nunca sirve para cuadrar cuentas, y solo cuenta
 * si mejora a la persona menos satisfecha. De uno en uno: compartir lo menos posible.
 */
export const opcionesDeCompartir = (p: Problema, actual: Evaluacion, conjunto: boolean, resolver: Resolver): OpcionCompartir[] => {
  const opciones: OpcionCompartir[] = [];
  for (const u of p.unidades) {
    if (u.obligatoria || u.bienes.length > 1) continue;
    const bien = u.bienes[0];
    const quienes = p.personas.filter((x, i) => u.permitida[i] && x.compartiria?.includes(bien.id));
    if (quienes.length < 2) continue;
    const copropiedad = quienes.map((x) => ({ personaId: x.id, num: 1, den: quienes.length }));
    const compartido: Bien = { ...bien, destino: 'copropiedad', copropiedad };
    const q = preparar({ ...p.entrada, bienes: p.entrada.bienes.map((b) => (b.id === bien.id ? compartido : b)) }, conjunto);
    const b = optimizar(q, resolver);
    if (b.tipo !== 'encontrado') continue;

    // La misma referencia para ambos: lo que cada persona podía recibir, con el bien entero o compartido
    const referencia = p.personas.map((_, i) => Math.max(p.puntosAlcanzables[i] / p.escala, q.puntosAlcanzables[i] / q.escala));
    const minimo = (x: Problema, e: Evaluacion) => {
      const xs = e.puntos.flatMap((s, i) => (referencia[i] > 0 && p.peso[i] > 0n ? [Math.floor((s * 100) / (referencia[i] * x.escala))] : []));
      return xs.length ? Math.min(...xs) : 0;
    };
    const [minimoActual, minimoCompartiendo] = [minimo(p, actual), minimo(q, b.reparto.e)];
    if (minimoCompartiendo <= minimoActual) continue;
    opciones.push({
      bienId: bien.id, copropiedad, minimoActual, minimoCompartiendo,
      mensaje: `${lista(quienes.map((x) => x.nombre))} aceptarían compartir «${bien.nombre}». La persona menos satisfecha pasaría del ${minimoActual} % al ${minimoCompartiendo} % de lo que podía recibir. A cambio, seguirían unidos por ese bien, y eso puede traer conflictos por el uso, los gastos o la venta.`,
    });
  }
  return opciones.sort((a, b) => b.minimoCompartiendo - b.minimoActual - (a.minimoCompartiendo - a.minimoActual) || porId(a.bienId, b.bienId));
};
