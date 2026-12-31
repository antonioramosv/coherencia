import { formatearEuros } from './dinero.js';
import { lista, porId, suma, type Evaluacion, type Problema } from './preparar.js';

/**
 * Explicación para cada persona. Solo usa sus datos y lo que ya es público en la propuesta:
 * nunca puntos, límites ni preferencias ajenas.
 */
export const explicar = (p: Problema, destino: number[], e: Evaluacion, origen: 'optimo' | 'cortado' | 'manual'): string[][] =>
  p.personas.map((persona, i) => {
    const frases: string[] = [];
    const porSeparado = p.clases.every((c) => c.length === 1) && p.bloques.every((b) => b.length === 1);
    const nombreDe = new Map(p.entrada.bienes.map((b) => [b.id, b.nombre]));
    const pts = (id: string) => persona.puntos[id] ?? 0;
    const mios = p.unidades.flatMap((u, n) => (destino[n] === i ? u.bienes : []));
    const favorito = Math.max(0, ...Object.values(persona.puntos));

    // Qué recibe
    if (mios.length) frases.push(`Recibes ${lista(mios.map((b) => b.nombre))}.`);
    const mejores = mios.filter((b) => favorito > 0 && pts(b.id) === favorito);
    const empatados = Object.values(persona.puntos).filter((x) => x === favorito).length;
    if (mejores.length === 1)
      frases.push(`${mejores[0].nombre} es ${empatados === 1 ? 'el bien al que' : 'uno de los bienes a los que'} diste más puntos: ${favorito} de 100.`);
    for (const f of p.fijas.filter((x) => x.personaId === persona.id))
      if (!f.aparte) {
        const { num, den } = f.parte;
        const otras = p.fijas.filter((x) => x.bienId === f.bienId && x.personaId !== persona.id).map((x) => p.personas.find((q) => q.id === x.personaId)!.nombre);
        const cuanto = num * 2 === den ? 'la mitad' : den === 100 ? `el ${num} %` : `${num}/${den}`;
        frases.push(`Compartes ${nombreDe.get(f.bienId)} con ${lista(otras)}: tienes ${cuanto}, que descuenta de tu parte.`);
      }
      else {
        frases.push(`Además de tu parte, recibes ${nombreDe.get(f.bienId)} por una condición de la herencia.`);
        const carga = p.entrada.bienes.find((b) => b.id === f.bienId)!.cargaCent ?? 0;
        const paga = p.entrada.obligatorias!.some((o) => o.bienId === f.bienId && o.pagaCarga);
        if (carga)
          frases.push(paga ? `Su deuda, de ${formatearEuros(carga)}, la pagas tú, como dice el testamento.` : `Su deuda, de ${formatearEuros(carga)}, la paga la herencia.`);
      }
    for (const o of p.entrada.obligatorias ?? [])
      if (o.personaId === persona.id && o.aparte === false) frases.push(`${o.decidida ? `Quien coordina propone que recibas ${nombreDe.get(o.bienId)}` : `${nombreDe.get(o.bienId)} te corresponde por una condición`}: ${o.motivo}`.replace(/([^.!?])$/, '$1.'));

    // Dinero
    const enVida = suma(p.enVida[i]);
    if (enVida) frases.push(`Tu parte ya descuenta ${formatearEuros(enVida)} que recibiste en vida.`);
    const [parte, valor, saldo] = [p.parteTotal[i], e.valorTotal[i], e.saldo[i]].map(formatearEuros);
    const dentro = e.aporta[i] <= persona.aportacionMaxCent;
    const dif = p.herencias.map((h, k) => ({ h, d: e.valor[i][k] - p.parte[i][k] })).filter(({ h }) => h.cuotas.some((c) => c.personaId === persona.id));
    const mixto = dif.some((x) => x.d > 0) && dif.some((x) => x.d < 0);
    if (mixto && porSeparado) {
      const cada = dif.filter((x) => x.d).map(({ h, d }) => `${d > 0 ? 'aportas' : 'recibes'} ${formatearEuros(Math.abs(d))} en «${h.nombre}»`);
      frases.push(`Tus bienes valen ${valor} y tu parte es de ${parte}. Cada herencia se compensa por separado: ${lista(cada)}.`);
    } else if (e.saldo[i] < 0) {
      frases.push(
        `Tus bienes valen ${valor}, ${formatearEuros(-e.saldo[i])} más que tu parte (${parte}). Aportas esa cantidad, ${dentro ? 'dentro del' : 'por encima del'} máximo que indicaste.`,
      );
    } else if (e.saldo[i] > 0)
      frases.push(
        e.valorTotal[i] ? `Tus bienes valen ${valor} y tu parte es de ${parte}, así que recibes ${saldo} en dinero.` : `Recibes tu parte en dinero: ${saldo}.`,
      );
    else frases.push(`Tus bienes valen ${valor}, lo mismo que tu parte. No aportas ni recibes dinero.`);

    // Compensación entre herencias
    const adelanta = e.aporta[i] - Math.max(0, -e.saldo[i]);
    if (mixto && !porSeparado)
      frases.push(
        `Si miras cada herencia por separado, tus bienes valen ${lista(dif.filter((x) => x.d).map(({ h, d }) => `${formatearEuros(Math.abs(d))} ${d > 0 ? 'más' : 'menos'} que tu parte en «${h.nombre}»`))}. Las diferencias se compensan en el conjunto.`,
      );
    if (adelanta > 0 && !(mixto && porSeparado))
      frases.push(
        `Además, adelantas ${formatearEuros(adelanta)} para pagar a quienes no heredan en todas las herencias. Los recuperas con lo que te corresponde en las demás.`,
      );

    // Los bienes que de verdad quería y no recibe: más de la mitad de los puntos del favorito.
    // «Me importa mucho» pesa el triple que «Me gustaría», así que ninguno de los primeros se queda sin explicar.
    const ausentes = p.entrada.bienes
      .filter((b) => pts(b.id) * 2 > favorito && !mios.includes(b) && !p.fijas.some((f) => f.bienId === b.id && f.personaId === persona.id))
      .sort((x, y) => pts(y.id) - pts(x.id) || porId(x.id, y.id));
    const grupos = { vender: [], donar: [], condicion: [], limite: [], varias: [], otra: [] } as Record<string, string[]>;
    for (const b of ausentes) {
      const n = p.unidades.findIndex((u) => u.bienes.includes(b));
      const u = p.unidades[n];
      // Con dos personas, decir que otra lo quería revelaría su preferencia
      const varias = p.personas.length > 2 && p.personas.filter((q) => (q.puntos[b.id] ?? 0) > 0).length > 1;
      const grupo =
        b.destino === 'vender' ? 'vender'
        : b.destino === 'donar' ? 'donar'
        : !u || u.obligatoria || !u.permitida[i] ? 'condicion'
        : !p.alcanzable[i][n] ? 'limite'
        : varias ? 'varias'
        : 'otra';
      grupos[grupo].push(b.nombre);
    }
    const decir = (grupo: string, uno: string, varios: string) => {
      const nombres = grupos[grupo];
      if (nombres.length) frases.push(`${lista(nombres)} ${nombres.length === 1 ? uno : varios}`);
    };
    decir('vender', 'se vende, y su valor se reparte en dinero.', 'se venden, y su valor se reparte en dinero.');
    decir('donar', 'se dona, así que no entra en el reparto.', 'se donan, así que no entran en el reparto.');
    decir('condicion', 'no podía ser para ti por una condición de la herencia o una decisión previa.', 'no podían ser para ti por una condición de la herencia o una decisión previa.');
    decir('limite', 'vale más que tu parte y lo que indicaste que podrías aportar.', 'valen, cada uno, más que tu parte y lo que indicaste que podrías aportar.');
    decir('varias', 'era importante para más de una persona.', 'eran importantes para más de una persona.');
    decir('otra', 'no te corresponde en este reparto.', 'no te corresponden en este reparto.');
    if (grupos.varias.length || grupos.otra.length)
      frases.push(
        origen === 'optimo'
          ? 'Con este reparto, la persona menos satisfecha queda lo mejor posible.'
          : origen === 'manual'
            ? 'Quien coordina ha ajustado este reparto a mano.'
            : 'Este es el mejor reparto encontrado, aunque no se ha podido demostrar que no haya otro mejor.',
      );
    return frases;
  });
