import { formatearEuros } from './dinero.js';
import type { Resolver } from './lineal.js';
import { faltaMinima } from './optimizar.js';
import { lista, porId, type Evaluacion, type Problema } from './preparar.js';
import type { Aviso } from './tipos.js';

/** Suposiciones legales que alguien debe confirmar. No dependen de cómo se reparta. */
export const avisosDeCondiciones = (p: Problema): Aviso[] => {
  const persona = (id: string) => p.personas.find((x) => x.id === id)!.nombre;
  const obligatorias = [...(p.entrada.obligatorias ?? [])].sort((a, b) => porId(a.bienId, b.bienId));
  const legados = p.fijas.filter((f) => f.aparte).map((f) => p.entrada.bienes.find((b) => b.id === f.bienId)!).sort((a, b) => porId(a.id, b.id));
  return [
    ...legados.flatMap((b): Aviso[] => {
      const os = obligatorias.filter((o) => o.bienId === b.id);
      if (os.some((o) => o.aparte === true)) return [];
      const { personaId } = os[0];
      return [{
        tipo: 'legado_sin_confirmar', bienId: b.id, personaId,
        mensaje: `Se ha supuesto que ${persona(personaId)} recibe «${b.nombre}» además de su parte. Hay que confirmarlo con la cláusula del testamento.`,
      }];
    }),
    ...legados.flatMap((b): Aviso[] =>
      b.cargaCent && !obligatorias.some((o) => o.bienId === b.id && o.pagaCarga)
        ? [{
            tipo: 'deuda_de_legado', bienId: b.id, importeCent: b.cargaCent,
            mensaje: `La deuda de «${b.nombre}», de ${formatearEuros(b.cargaCent)}, la paga la herencia, así que baja la parte de todos. Cambia si el testamento dice que la paga quien recibe el bien.`,
          }]
        : [],
    ),
    ...[...new Set((p.entrada.donaciones ?? []).filter((d) => d.dispensa).map((d) => d.personaId))].sort(porId).map((personaId): Aviso => ({
      tipo: 'donacion_dispensada', personaId,
      mensaje: `La donación en vida a ${persona(personaId)} no se descuenta, porque quien donó lo dispensó. Sí cuenta para comprobar las legítimas, y Coherencia no las calcula.`,
    })),
    ...p.entrada.bienes.filter((b) => b.destino === 'copropiedad').sort((a, b) => porId(a.id, b.id)).map((b): Aviso => ({
      tipo: 'copropiedad', bienId: b.id,
      mensaje: `«${b.nombre}» queda en copropiedad. Cualquiera de sus dueños podrá pedir en cualquier momento que se divida o se venda, salvo que pactéis no hacerlo, como máximo durante diez años que se pueden prorrogar. Conviene dejar por escrito quién lo usa, quién paga los gastos y cómo se sale.`,
    })),
  ];
};

/** Excesos de cada herencia que se compensan con bienes o dinero de otra. */
export const avisoCompensa = (p: Problema, e: Evaluacion): Aviso => {
  const excesos = p.personas.flatMap((x, i) =>
    p.herencias.flatMap((h, k) => {
      const importeCent = e.valor[i][k] - p.parte[i][k];
      return importeCent > 0 ? [{ personaId: x.id, herenciaId: h.id, importeCent }] : [];
    }),
  );
  const nombre = (id: string) => p.personas.find((x) => x.id === id)!.nombre;
  const herencia = (id: string) => p.herencias.find((h) => h.id === id)!.nombre;
  const detalle = lista(excesos.map((x) => `${nombre(x.personaId)} recibe ${formatearEuros(x.importeCent)} más que su parte en «${herencia(x.herenciaId)}»`));
  return {
    tipo: 'compensa_entre_herencias', excesos,
    mensaje: `Este reparto está equilibrado en el conjunto, pero no en cada herencia: ${detalle}. Hacienda puede mirar cada herencia por separado y cobrar impuestos por esas diferencias. Consultadlo con un asesor antes de aceptar.`,
  };
};

/** Compara el reparto por separado con el conjunto, con la misma referencia para ambos. */
export const avisoMejorEnConjunto = (conjunto: Problema, separado: Evaluacion, junto: Evaluacion): Aviso[] => {
  const minimo = (e: Evaluacion) => {
    const xs = e.puntos.flatMap((s, i) => (conjunto.puntosAlcanzables[i] > 0 && conjunto.peso[i] > 0n ? [Math.floor((s * 100) / conjunto.puntosAlcanzables[i])] : []));
    return xs.length ? Math.min(...xs) : 0;
  };
  const [minimoActual, minimoConjunto] = [minimo(separado), minimo(junto)];
  if (minimoConjunto <= minimoActual) return [];
  return [{
    tipo: 'mejor_en_conjunto', minimoActual, minimoConjunto,
    mensaje: `Si se compensa entre herencias, la persona menos satisfecha pasaría del ${minimoActual} % al ${minimoConjunto} % de lo que podía recibir. A cambio, podría haber impuestos por las diferencias en cada herencia.`,
  }];
};

/** Si bastaba con aportar menos dinero, el exceso no era inevitable. */
export const avisoExcesoEvitable = (p: Problema, e: Evaluacion, resolver: Resolver): Aviso[] => {
  if (!e.aportaciones) return [];
  const sinAportar: Problema = { ...p, limite: p.parteTotal, personas: p.personas.map((x) => ({ ...x, aportacionMaxCent: 0 })) };
  const f = faltaMinima(sinAportar, resolver, { tope: p.personas.map((x) => x.aportacionMaxCent) });
  if (typeof f !== 'object' || f.total >= e.aportaciones) return [];
  return [{
    tipo: 'exceso_evitable', aportacionesCent: e.aportaciones, minimoCent: f.total,
    mensaje: `Existe otro reparto con menos dinero de por medio: ${formatearEuros(f.total)} en lugar de ${formatearEuros(e.aportaciones)}. Si el exceso se podía evitar, puede haber impuestos. Consultadlo con un asesor.`,
  }];
};
