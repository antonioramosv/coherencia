import { formatearEuros } from './dinero.js';
import { lista, porId, suma, type Evaluacion, type Problema } from './preparar.js';

/**
 * Explicación para cada persona. Solo usa sus datos y lo que ya es público en la propuesta:
 * nunca puntos, límites ni preferencias ajenas.
 */
export const explicar = (p: Problema, destino: number[], e: Evaluacion, origen: 'optimo' | 'cortado' | 'manual'): string[][] =>
  p.personas.map((persona, i) => {
    const frases: string[] = [];
    const nombreDe = new Map(p.entrada.bienes.map((b) => [b.id, b.nombre]));
    const pts = (id: string) => persona.puntos[id] ?? 0;
    const mios = p.unidades.flatMap((u, n) => (destino[n] === i ? u.bienes : []));
    const favorito = Math.max(0, ...Object.values(persona.puntos));

    // Qué recibe
    if (mios.length) frases.push(`Recibes ${lista(mios.map((b) => b.nombre))}.`);
    const mejores = mios.filter((b) => favorito > 0 && pts(b.id) === favorito);
    if (mejores.length === 1) frases.push(`${mejores[0].nombre} es el bien al que diste más puntos: ${favorito} de 100.`);
    for (const f of p.fijas.filter((x) => x.personaId === persona.id))
      frases.push(
        f.aparte
          ? `Además de tu parte, recibes ${nombreDe.get(f.bienId)} por una condición de la herencia.`
          : `Tienes el ${f.porcentaje} % de ${nombreDe.get(f.bienId)}, en copropiedad.`,
      );
    for (const o of p.entrada.obligatorias ?? [])
      if (o.personaId === persona.id && !o.aparte) frases.push(`${nombreDe.get(o.bienId)} te corresponde por una condición: ${o.motivo}`.replace(/([^.!?])$/, '$1.'));

    // Dinero
    const enVida = suma(p.herencias.flatMap((h) => (h.donacionesEnVida ?? []).filter((d) => d.personaId === persona.id).map((d) => d.importeCent)));
    if (enVida) frases.push(`Tu parte ya descuenta ${formatearEuros(enVida)} que recibiste en vida.`);
    const [parte, valor, saldo] = [p.parteTotal[i], e.valorTotal[i], e.saldo[i]].map(formatearEuros);
    if (e.saldo[i] < 0) {
      const dentro = -e.saldo[i] <= persona.aportacionMaxCent;
      frases.push(
        `Tus bienes valen ${valor}, ${formatearEuros(-e.saldo[i])} más que tu parte (${parte}). Aportas esa cantidad, ${dentro ? 'dentro del' : 'por encima del'} máximo que indicaste.`,
      );
    } else if (e.saldo[i] > 0)
      frases.push(
        e.valorTotal[i] ? `Tus bienes valen ${valor} y tu parte es de ${parte}, así que recibes ${saldo} en dinero.` : `Recibes tu parte en dinero: ${saldo}.`,
      );
    else frases.push(`Tus bienes valen ${valor}, justo tu parte. No aportas ni recibes dinero.`);

    // Compensación entre herencias
    const dif = p.herencias.map((h, k) => ({ h, d: e.valor[i][k] - p.parte[i][k] })).filter(({ h }) => h.cuotas.some((c) => c.personaId === persona.id));
    if (dif.some((x) => x.d > 0) && dif.some((x) => x.d < 0))
      frases.push(
        `Si miras cada herencia por separado, tus bienes valen ${lista(dif.filter((x) => x.d).map(({ h, d }) => `${formatearEuros(Math.abs(d))} ${d > 0 ? 'más' : 'menos'} que tu parte en «${h.nombre}»`))}. Las diferencias se compensan en el conjunto.`,
      );

    // El bien más deseado que no recibe
    const ausente = p.entrada.bienes
      .filter((b) => pts(b.id) > 0 && !mios.includes(b) && !p.fijas.some((f) => f.bienId === b.id && f.personaId === persona.id))
      .sort((a, b) => pts(b.id) - pts(a.id) || porId(a.id, b.id))[0];
    const recibidos = mios.map((b) => pts(b.id));
    if (ausente && pts(ausente.id) > Math.max(0, ...recibidos)) {
      const n = p.unidades.findIndex((u) => u.bienes.includes(ausente));
      const u = p.unidades[n];
      if (ausente.destino === 'vender') frases.push(`${ausente.nombre} se vende, y su valor se reparte en dinero.`);
      else if (ausente.destino === 'donar') frases.push(`${ausente.nombre} se dona, así que no entra en el reparto.`);
      else if (!u || u.obligatoria || !u.permitida[i]) frases.push(`${ausente.nombre} no podía ser para ti por una condición de la herencia o una decisión previa.`);
      else if (!p.alcanzable[i][n]) frases.push(`${ausente.nombre} vale más que tu parte y lo que indicaste que podrías aportar.`);
      else {
        const motivo =
          origen === 'optimo'
            ? 'Con este reparto, la persona menos satisfecha queda lo mejor posible.'
            : origen === 'manual'
              ? 'Quien coordina ha ajustado este reparto a mano.'
              : 'Este es el mejor reparto encontrado, aunque no se ha podido demostrar que no haya otro mejor.';
        // Con dos personas, decir que otra lo quería revelaría su preferencia
        const varias = p.personas.length > 2 && p.personas.filter((q) => (q.puntos[ausente.id] ?? 0) > 0).length > 1;
        frases.push(`${varias ? `${ausente.nombre} era importante para más de una persona.` : `${ausente.nombre} no te corresponde en este reparto.`} ${motivo}`);
      }
    }
    return frases;
  });
