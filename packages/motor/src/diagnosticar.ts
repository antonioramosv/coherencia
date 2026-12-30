import { formatearEuros } from './dinero.js';
import type { Resolver } from './lineal.js';
import { faltaMinima } from './optimizar.js';
import { cabe, lista, preparar, type Problema, type Unidad } from './preparar.js';
import type { Causa, Salida } from './tipos.js';

const nombre = (u: Unidad) => lista(u.bienes.map((b) => `«${b.nombre}»`));
const ids = (u: Unidad) => u.bienes.map((b) => b.id);

/** Bienes que nadie puede recibir por las condiciones o porque nadie los quiere. */
export const sinDestino = (p: Problema): { causas: Causa[]; salidas: Salida[] } => {
  const us = p.unidades.filter((u) => !u.permitida.some(Boolean));
  return {
    causas: us.map((u) => ({
      tipo: 'nadie_puede_recibirlo',
      bienesIds: ids(u),
      mensaje: `Nadie puede recibir ${nombre(u)}: quienes heredan no lo quieren o una condición lo impide.`,
    })),
    salidas: us.flatMap((u): Salida[] => [
      ...(u.noVender ? [] : [{ tipo: 'vender' as const, bienesIds: ids(u), mensaje: `Vender ${nombre(u)}.` }]),
      { tipo: 'revisar_condiciones', mensaje: `Asignar ${nombre(u)} a una persona, o revisar las condiciones que lo impiden.` },
    ]),
  };
};

/** Por qué no caben los bienes en los límites de aportación, y qué se puede hacer. */
export const diagnosticarLimites = (p: Problema, resolver: Resolver): { causas: Causa[]; salidas: Salida[] } => {
  const cabeSolo = (u: Unidad) => u.permitida.some((ok, i) => ok && cabe(p, i, u.valorPorHerencia));
  const grandes = p.unidades.filter((u) => !cabeSolo(u));
  const causas: Causa[] = grandes.length
    ? grandes.map((u) => ({
        tipo: 'bien_supera_limites',
        bienesIds: ids(u),
        mensaje: `${nombre(u)} vale más que la parte de quien podría recibirlo, y nadie puede aportar toda la diferencia.`,
      }))
    : [{
        tipo: 'combinacion_supera_limites',
        mensaje: 'Ningún reparto de los bienes respeta a la vez las aportaciones máximas de todas las personas.',
      }];

  const salidas: Salida[] = [];
  const total = faltaMinima(p, resolver);
  if (typeof total === 'object')
    salidas.push({
      tipo: 'aumentar_aportaciones',
      totalCent: total.total,
      reparto: total.porPersona.flatMap((importeCent, i) => (importeCent ? [{ personaId: p.personas[i].id, importeCent }] : [])),
      mensaje: `Faltan al menos ${formatearEuros(total.total)} entre todas las aportaciones.`,
    });
  p.personas.forEach((persona, i) => {
    const f = faltaMinima(p, resolver, { quienes: [i] });
    if (typeof f === 'object')
      salidas.push({
        tipo: 'aumentar_aportacion_de',
        personaId: persona.id,
        importeCent: f.total,
        mensaje: `Bastaría con que ${persona.nombre} pudiera aportar ${formatearEuros(f.total)} más.`,
      });
  });
  p.unidades.forEach((u, n) => {
    if (u.noVender || u.obligatoria) return;
    const f = faltaMinima(p, resolver, { quienes: [], sin: n });
    if (typeof f === 'object')
      salidas.push({ tipo: 'vender', bienesIds: ids(u), mensaje: `Vender ${nombre(u)} y repartir el dinero.` });
  });
  for (const u of grandes)
    salidas.push({ tipo: 'copropiedad', bienesIds: ids(u), mensaje: `Dejar ${nombre(u)} en copropiedad, con los porcentajes que acordéis.` });

  if (p.entrada.obligatorias?.some((o) => o.aparte === false)) {
    const libre = preparar({ ...p.entrada, obligatorias: p.entrada.obligatorias.filter((o) => o.aparte !== false) }, true);
    if (typeof faltaMinima(libre, resolver, { quienes: [] }) === 'object')
      salidas.push({ tipo: 'revisar_condiciones', mensaje: 'Sin las asignaciones obligatorias sí habría un reparto posible. Conviene revisarlas.' });
  }
  return { causas, salidas };
};
