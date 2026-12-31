import { isDeepStrictEqual } from 'node:util';
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { DecidirSinInteres, MiPropuesta, MoverBien, PropuestaPublicada, Publicar, Taller } from '@coherencia/comun';
import { calcularPartes, calcularReparto, type Entrada, evaluarReparto, repartibles, type Resultado } from '@coherencia/motor';
import { cambioSimultaneo, conflicto } from '../comun/errores.ts';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService, type Tx } from '../comun/prisma.service.ts';
import type { Prisma, Propuesta } from '../generado/client.ts';
import { AvisosService } from '../patrimonio/avisos.service.ts';
import { herenciasVisibles } from '../patrimonio/visibilidad.ts';
import { type EntradaCompleta, PreferenciasService } from '../preferencias/preferencias.service.ts';
import { puedeLeerlas } from '../preferencias/reglas.ts';
import { registrar } from '../procesos/eventos.ts';
import { FasesService } from '../procesos/fases.service.ts';
import { aEntrada, type Foto } from '../procesos/foto.ts';
import { decidePor, preguntasPara } from './pendiente.ts';
import * as vista from './vista.ts';

/** Tope de cálculo: el motor ocupa el servidor mientras trabaja. */
const SEGUNDOS = 10;
const json = (x: unknown) => JSON.parse(JSON.stringify(x)) as Prisma.InputJsonValue;
const version = (p: { numero: number | null; publicadaEn: Date | null }) => ({ numero: p.numero!, publicadaEn: p.publicadaEn!.toISOString() });

/**
 * Único lugar que lee `entrada` y `resultado`, que llevan puntos y límites.
 * Todo lo que sale pasa por `vista`.
 */
@Injectable()
export class PropuestaService {
  constructor(private readonly prisma: PrismaService, private readonly fases: FasesService, private readonly preferencias: PreferenciasService, private readonly avisos: AvisosService) {}

  private async hereda(tx: Tx, a: Acceso) {
    return (await tx.cuota.count({ where: { participanteId: a.yo.representaAId ?? a.yo.id } })) > 0;
  }
  /** Quien coordina sin heredar ve por qué sale el reparto y puede ajustarlo. */
  private async veTodo(tx: Tx, a: Acceso) {
    return puedeLeerlas({ fase: a.proceso.fase, coordina: a.coordina, hereda: await this.hereda(tx, a) });
  }

  private borrador(tx: Tx, procesoId: string) {
    return tx.propuesta.findFirst({ where: { procesoId, publicadaEn: null } });
  }
  private publicadas(tx: Tx, procesoId: string) {
    return tx.propuesta.findMany({ where: { procesoId, publicadaEn: { not: null } }, select: { numero: true, publicadaEn: true }, orderBy: { numero: 'desc' } });
  }

  private async guardada(tx: Tx, p: Propuesta, foto: Foto): Promise<vista.Guardada> {
    const [fotos, orden] = await Promise.all([tx.adjunto.findMany({ where: { bienId: { in: foto.bienes.map((b) => b.id) }, tipo: 'FOTO', paraTodos: true }, orderBy: { creadoEn: 'desc' }, select: { id: true, bienId: true } }),
      tx.participante.findMany({ where: { procesoId: p.procesoId }, orderBy: [{ creadoEn: 'asc' }, { id: 'asc' }], select: { id: true } })]);
    return {
      orden: orden.map((x) => x.id), entrada: p.entrada as unknown as Entrada, resultado: p.resultado as unknown as Resultado, foto,
      motivosDestino: p.motivosDestino as Record<string, string>, portadas: new Map(fotos.map((f) => [f.bienId!, f.id])),
    };
  }

  private alDia(p: Propuesta, c: EntradaCompleta) {
    return p.inventarioVersionId === c.version.id && isDeepStrictEqual(json(c.entrada), p.entrada) && isDeepStrictEqual(json(c.motivosDestino), p.motivosDestino);
  }
  private conjunto = (p: Propuesta | null) => (p?.entrada as unknown as Entrada | undefined)?.preferirConjunto ?? false;

  async taller(a: Acceso): Promise<Taller> {
    if (a.proceso.fase !== 'PROPUESTA') throw conflicto('FASE', 'La propuesta se prepara cuando se cierran las preferencias.');
    const tx = this.prisma;
    const [todo, p, publicadas] = await Promise.all([this.veTodo(tx, a), this.borrador(tx, a.proceso.id), this.publicadas(tx, a.proceso.id)]);
    const c = await this.preferencias.entrada(tx, a.proceso.id, this.conjunto(p));
    const ofertas = todo ? await tx.ofertaCompartir.findMany({ where: { inventarioVersionId: c.version.id }, include: { bien: { select: { nombre: true } } }, orderBy: { creadoEn: 'asc' } }) : [];
    return {
      puedeAjustar: todo,
      faltanDecisiones: c.faltanDecisiones,
      borrador: p && p.inventarioVersionId === c.version.id ? {
        version: p.version, alDia: this.alDia(p, c), ajustada: p.ajustada,
        resultado: vista.resultado(await this.guardada(tx, p, c.version.foto), p.publicable, !!p.aportacionPedidaEn, todo),
      } : null,
      preguntas: ofertas.map((o) => ({ bienId: o.bienId, bien: o.bien.nombre, estado: o.estado })),
      versiones: publicadas.map(version),
    };
  }

  async calcular(a: Acceso, preferirConjunto: boolean) {
    const tx = this.prisma;
    if (a.proceso.fase !== 'PROPUESTA') throw conflicto('FASE', 'La propuesta se prepara cuando se cierran las preferencias.');
    const c = await this.preferencias.entrada(tx, a.proceso.id, preferirConjunto);
    if (c.faltanDecisiones) throw conflicto('FALTAN_DECISIONES', 'Antes hay que decidir qué se hace con lo que nadie quiere y no se puede vender.');
    // Fuera de la transacción: puede tardar. Si algo cambia mientras, el borrador consta como desfasado
    const resultado = await calcularReparto(c.entrada, { limiteSegundos: SEGUNDOS });
    await this.guardar(a, c, resultado, resultado.tipo === 'reparto', false, null);
  }

  /** Sustituye el borrador. Con `esperada`, solo si nadie lo ha cambiado. */
  private async guardar(a: Acceso, c: EntradaCompleta, resultado: Resultado, publicable: boolean, ajustada: boolean, esperada: number | null) {
    await this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'PROPUESTA');
      const antes = await this.borrador(tx, a.proceso.id);
      if (esperada !== null && antes?.version !== esperada) throw cambioSimultaneo();
      const datos = {
        inventarioVersionId: c.version.id, entrada: json(c.entrada), resultado: json(resultado), motivosDestino: json(c.motivosDestino),
        versionMotor: resultado.versionMotor, optimo: resultado.tipo === 'reparto' && resultado.optimo, publicable, ajustada, aportacionPedidaEn: null,
      };
      if (antes) await tx.propuesta.update({ where: { id: antes.id }, data: { ...datos, version: { increment: 1 } } });
      else await tx.propuesta.create({ data: { ...datos, procesoId: a.proceso.id } });
    });
  }

  /** Pasa un bien, y los que van con él, a otra persona. */
  async mover(a: Acceso, d: MoverBien) {
    // Quien hereda tiene interés en el resultado, y al probar descubriría los límites de los demás
    if (!(await this.veTodo(this.prisma, a))) throw new ForbiddenException({ statusCode: 403, codigo: 'TAMBIEN_HEREDAS', message: 'Como también heredas, no puedes cambiar el reparto a mano.' });
    const p = await this.borrador(this.prisma, a.proceso.id);
    if (!p || p.version !== d.version) throw cambioSimultaneo();
    const c = await this.preferencias.entrada(this.prisma, a.proceso.id, this.conjunto(p));
    if (!this.alDia(p, c)) throw conflicto('DESFASADA', 'Algo ha cambiado desde el último cálculo. Vuelve a calcular.');
    const r = p.resultado as unknown as Resultado;
    if (r.tipo !== 'reparto') throw conflicto('SIN_REPARTO', 'Todavía no hay un reparto que ajustar.');
    const u = repartibles(c.entrada).find((x) => x.bienesIds.includes(d.bienId));
    if (!u || u.asignado || !c.entrada.personas.some((x) => x.id === d.participanteId)) throw new NotFoundException();
    const destinos = Object.fromEntries(r.asignaciones.filter((x) => !x.aparte && x.parte.num === x.parte.den).map((x) => [x.bienId, x.personaId]));
    for (const id of u.bienesIds) destinos[id] = d.participanteId;
    const e = evaluarReparto(c.entrada, destinos);
    if (!('reparto' in e)) throw conflicto('SIN_REPARTO', 'No se puede evaluar ese cambio.');
    await this.guardar(a, c, e.reparto, e.publicable, true, d.version);
  }

  async decidir(a: Acceso, bienId: string, d: DecidirSinInteres | null) {
    const p = await this.borrador(this.prisma, a.proceso.id);
    const vendibles = p ? vista.vendibles(p.entrada as unknown as Entrada, p.resultado as unknown as Resultado) : [];
    await this.preferencias.decidir(a, bienId, d, new Set(vendibles.flat()));
  }

  async pedirAportacion(a: Acceso) {
    await this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'PROPUESTA');
      const p = await this.borrador(tx, a.proceso.id);
      const r = p?.resultado as unknown as Resultado | undefined;
      if (!p || r?.tipo !== 'sin_solucion' || p.aportacionPedidaEn) throw conflicto('NO_HACE_FALTA', 'Ahora no hace falta revisar las aportaciones.');
      await tx.propuesta.update({ where: { id: p.id }, data: { aportacionPedidaEn: new Date() } });
      await registrar(tx, a.proceso.id, a.yo.id, 'APORTACION_PEDIDA');
    });
    await this.avisos.aTodos(a, 'APORTACION');
  }

  async revisarAportacion(a: Acceso, aportacionMaxCent: number) {
    await this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'PROPUESTA');
      const persona = await this.preferencias.persona(tx, a);
      if (!(await preguntasPara(tx, a.proceso, persona.id)).aportacion) throw conflicto('NO_HACE_FALTA', 'Ahora no hace falta revisar las aportaciones.');
      const v = (await this.preferencias.congelado(tx, a.proceso.id))!;
      // Dejarla igual no cambia nada que otros puedan notar
      if (aportacionMaxCent !== (await this.preferencias.aportacion(tx, persona.id, v.id))) await this.preferencias.subirAportacion(tx, persona.id, v.id, aportacionMaxCent);
      await tx.participante.update({ where: { id: persona.id }, data: { aportacionRevisadaEn: new Date() } });
    });
  }

  /** Pregunta a quienes dijeron que lo compartirían. Quien coordina no sabe quién falta ni quién dice que no. */
  async preguntarCompartir(a: Acceso, bienId: string) {
    if (!(await this.veTodo(this.prisma, a))) throw new ForbiddenException('No puedes hacer este cambio');
    const personas = await this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'PROPUESTA');
      const p = await this.borrador(tx, a.proceso.id);
      const r = p?.resultado as unknown as Resultado | undefined;
      const o = r?.tipo === 'reparto' ? r.opcionesCompartir.find((x) => x.bienId === bienId) : undefined;
      if (!p || !o) throw new NotFoundException();
      if (await tx.ofertaCompartir.count({ where: { inventarioVersionId: p.inventarioVersionId, bienId } })) throw conflicto('YA_PREGUNTADO', 'Ya se ha preguntado por ese bien.');
      await tx.ofertaCompartir.create({
        data: { inventarioVersionId: p.inventarioVersionId, bienId, respuestas: { createMany: { data: o.copropiedad.map((x) => ({ participanteId: x.personaId, num: x.num, den: x.den })) } } },
      });
      await registrar(tx, a.proceso.id, a.yo.id, 'COMPARTIR_PREGUNTADO', { bienId }, true);
      return o.copropiedad.map((x) => x.personaId);
    });
    await this.avisos.aPersonas(a, personas, 'COMPARTIR');
  }

  async responderCompartir(a: Acceso, ofertaId: string, acepta: boolean) {
    await this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'PROPUESTA');
      const persona = await this.preferencias.persona(tx, a);
      const o = (await preguntasPara(tx, a.proceso, persona.id)).ofertas.find((x) => x.id === ofertaId);
      if (!o) throw new NotFoundException();
      await tx.respuestaCompartir.update({ where: { ofertaId_participanteId: { ofertaId, participanteId: persona.id } }, data: { acepta, respondidoPorId: a.yo.id } });
      const todas = acepta && o.respuestas.every((r) => r.participanteId === persona.id || r.acepta);
      if (acepta && !todas) return;
      await tx.ofertaCompartir.update({ where: { id: ofertaId }, data: { estado: acepta ? 'CONFIRMADA' : 'DESCARTADA' } });
      // Sin actor: no debe constar quién dijo que no
      await registrar(tx, a.proceso.id, null, acepta ? 'COMPARTIR_CONFIRMADO' : 'COMPARTIR_DESCARTADO', { bienId: o.bienId }, true);
    });
  }

  async publicar(a: Acceso, d: Publicar) {
    await this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'PROPUESTA');
      const p = await this.borrador(tx, a.proceso.id);
      if (!p || p.version !== d.version) throw cambioSimultaneo();
      if (!this.alDia(p, await this.preferencias.entrada(tx, a.proceso.id, this.conjunto(p)))) throw conflicto('DESFASADA', 'Algo ha cambiado desde el último cálculo. Vuelve a calcular.');
      if (!p.publicable) throw conflicto('NO_PUBLICABLE', 'Este reparto todavía no se puede publicar.');
      if (p.ajustada && !d.motivo) throw conflicto('FALTA_MOTIVO', 'Explica por qué has ajustado el reparto.');
      const ultima = await tx.propuesta.aggregate({ where: { procesoId: a.proceso.id }, _max: { numero: true } });
      await tx.propuesta.update({
        where: { id: p.id },
        data: { numero: (ultima._max.numero ?? 0) + 1, publicadaEn: new Date(), publicadaPorId: a.yo.id, motivoAjuste: p.ajustada ? d.motivo! : null, version: { increment: 1 } },
      });
      await registrar(tx, a.proceso.id, a.yo.id, p.ajustada ? 'PROPUESTA_AJUSTADA_PUBLICADA' : 'PROPUESTA_PUBLICADA');
    });
    await this.avisos.aTodos(a, 'PROPUESTA');
  }

  async mia(a: Acceso, numero?: number): Promise<MiPropuesta> {
    const tx = this.prisma;
    const persona = a.yo.rol === 'OBSERVADOR' ? null : decidePor(a.yo);
    const [versiones, preguntas] = await Promise.all([this.publicadas(tx, a.proceso.id), preguntasPara(tx, a.proceso, persona)]);
    const elegida = numero ?? versiones[0]?.numero;
    const p = elegida ? await tx.propuesta.findUnique({ where: { procesoId_numero: { procesoId: a.proceso.id, numero: elegida } }, include: { inventarioVersion: true } }) : null;
    if (numero && !p) throw new NotFoundException();
    let aportacion: MiPropuesta['aportacion'] = null;
    if (persona && preguntas.aportacion) {
      const v = (await this.preferencias.congelado(tx, a.proceso.id))!;
      aportacion = { revisada: !preguntas.faltaAportacion, actualCent: await this.preferencias.aportacion(tx, persona, v.id), parteCent: Math.max(0, calcularPartes(aEntrada(v.foto))[persona] ?? 0) };
    }
    return {
      versiones: versiones.map(version),
      publicada: p && (await this.publicada(a, p, p.inventarioVersion.contenido as unknown as Foto, persona, p.numero === versiones[0].numero)),
      aportacion,
      compartir: preguntas.ofertas.map((o) => {
        const suya = o.respuestas.find((r) => r.participanteId === persona)!;
        return {
          id: o.id, bien: o.bien.nombre, valorCent: Number((o.bien.valorCent ?? 0n) - o.bien.cargaCent - o.bien.gravamenCent), num: suya.num, den: suya.den,
          con: o.respuestas.filter((r) => r !== suya).map((r) => r.participante.nombre), respuesta: suya.acepta,
        };
      }),
    };
  }

  private async publicada(a: Acceso, p: Propuesta, foto: Foto, persona: string | null, ultima: boolean): Promise<PropuestaPublicada> {
    const tx = this.prisma;
    const [g, ve, motivos, actual] = await Promise.all([
      this.guardada(tx, p, foto), herenciasVisibles(tx, a),
      a.yo.rol === 'OBSERVADOR' ? [] : this.preferencias.motivosCompartidos(tx, p.inventarioVersionId), this.preferencias.congelado(tx, a.proceso.id),
    ]);
    const r = g.resultado as Extract<Resultado, { tipo: 'reparto' }>;
    const bien = (id: string) => foto.bienes.find((b) => b.id === id);
    return {
      ...version(p),
      vigente: ultima && actual?.id === p.inventarioVersionId && a.proceso.fase !== 'INVENTARIO',
      ajustada: p.ajustada, motivoAjuste: p.motivoAjuste, optimo: p.optimo, dependeDeVentas: r.dependeDeVentas,
      personas: vista.personas(g, r, ve), fuera: vista.fuera(g, ve), avisos: vista.avisos(g, r, ve),
      mia: persona ? vista.mia(g, r, persona) : null,
      motivos: motivos
        .filter((m) => bien(m.bienId)?.herencias.some((h) => ve.has(h.herenciaId)))
        .map((m) => ({ bienId: m.bienId, bien: bien(m.bienId)!.nombre, persona: foto.personas.find((x) => x.id === m.participanteId)!.nombre, texto: m.texto })),
      hayMasHerencias: foto.herencias.some((h) => !ve.has(h.id)),
    };
  }
}
