import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  type AccionAlegacion, type Alegacion as Salida, asuntosEn, type CrearAlegacion, type DarConformidad, FASES_CON_ALEGACIONES, type PedirAcuerdo, type ResponderAcuerdo, type ResponderAlegacion,
} from '@coherencia/comun';
import { cent, texto } from '../cifrado/valores.ts';
import { conflicto } from '../comun/errores.ts';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService, type Tx } from '../comun/prisma.service.ts';
import type { Prisma } from '../generado/client.ts';
import { Almacen } from '../patrimonio/almacen.ts';
import { comprobarEspacio, limpiarNombre, prepararDocumento } from '../patrimonio/archivos.ts';
import { BienesService } from '../patrimonio/bienes.service.ts';
import { herenciasVisibles } from '../patrimonio/visibilidad.ts';
import { registrar } from '../procesos/eventos.ts';
import { FasesService } from '../procesos/fases.service.ts';
import { acciones, bloquea, COMPLETA, CON_HERENCIAS, type Completa, conInteres, esSuya, leAfecta, leeLoSuyo, leeReservado, type Persona, personaDe, puedeVer } from './reglas.ts';

const MAX_DOCUMENTOS = 20;
type Accion = Parameters<typeof registrar>[3];
interface Contexto {
  tx: Tx;
  x: Completa;
  yo: Persona;
  personas: Persona[];
}
const iso = (d: Date | null) => d?.toISOString() ?? null;

/**
 * Circuito común de alegaciones para todas las fases. Cada cambio añade un paso a la historia
 * y un evento al registro en la misma transacción. La base de datos impide borrar o reescribir ambos.
 */
@Injectable()
export class AlegacionesService {
  constructor(private readonly prisma: PrismaService, private readonly fases: FasesService, private readonly bienes: BienesService, private readonly almacen: Almacen) {}

  private personas(tx: Tx, procesoId: string): Promise<Persona[]> {
    return tx.participante.findMany({ where: { procesoId }, include: CON_HERENCIAS, orderBy: { creadoEn: 'asc' } });
  }

  async lista(a: Acceso): Promise<Salida[]> {
    const [personas, xs] = await Promise.all([
      this.personas(this.prisma, a.proceso.id),
      this.prisma.alegacion.findMany({ where: { procesoId: a.proceso.id }, include: COMPLETA, orderBy: { creadoEn: 'desc' } }),
    ]);
    const yo = personas.find((p) => p.id === a.yo.id)!;
    return xs.filter((x) => puedeVer(x, yo, personas)).map((x) => this.salida(x, yo, personas, a.proceso.fase));
  }

  private salida(x: Completa, yo: Persona, personas: Persona[], fase: Completa['fase']): Salida {
    const coordina = yo.rol === 'COORDINADOR';
    const mia = esSuya(x, yo, personas);
    const pasos = x.pasos.filter((p) => !p.reservado || leeLoSuyo(x, yo, personas, p.creadoEn) || leeReservado(yo, p.creadoEn));
    const interes = conInteres(personas, x.herencias);
    return {
      id: x.id, asunto: x.asunto, bienId: x.bienId, sobre: x.sobre, fase: x.fase, texto: x.texto, valorCent: cent(x.valorCent), valorAntesCent: cent(x.valorAntesCent),
      autor: x.autor.nombre, esMia: mia, abierta: x.abierta, estado: x.estado, resultado: x.resultado, porAplicar: x.porAplicar,
      coordinaConInteres: interes, bloquea: bloquea(x, interes), creadoEn: x.creadoEn.toISOString(),
      laVen: personas.filter((p) => puedeVer(x, p, personas)).map((p) => p.nombre),
      hayReservados: pasos.length < x.pasos.length,
      pasos: pasos.map((p) => ({ id: p.id, tipo: p.tipo, resultado: p.resultado, texto: p.texto, autor: p.autor.nombre, reservado: p.reservado, acuerdoId: p.acuerdoId, valorCent: cent(p.valorCent), creadoEn: p.creadoEn.toISOString() })),
      documentos: x.documentos.map((d) => ({ id: d.id, nombre: d.nombre, bytes: d.bytes, creadoEn: d.creadoEn.toISOString() })),
      acuerdos: x.acuerdos.map((k) => {
        const abierto = k.estado === 'ABIERTO';
        const esMiParte = (p: { participanteId: string }) => p.participanteId === personaDe(yo);
        return {
          id: k.id, propuesta: k.propuesta, estado: k.estado, lanzadoPor: k.lanzadoPor.nombre, creadoEn: k.creadoEn.toISOString(), plazo: k.plazo.toISOString(), cerradoEn: iso(k.cerradoEn),
          total: k.partes.length, respondidas: k.partes.filter((p) => p.respuesta).length,
          meToca: abierto && yo.rol !== 'OBSERVADOR' && k.partes.some((p) => esMiParte(p) && !p.respuesta),
          // Mientras responden, nadie sabe qué ha dicho otra persona: así nadie se condiciona
          partes: k.partes.filter((p) => !abierto || coordina || esMiParte(p)).map((p) => {
            const entera = !abierto || esMiParte(p);
            return {
              participanteId: p.participanteId, nombre: p.participante.nombre, respuesta: entera ? p.respuesta : null, motivo: entera ? p.motivo : null,
              respondidoPor: p.respondidoPorId && p.respondidoPorId !== p.participanteId ? (p.respondidoPor?.nombre ?? null) : null, respondidoEn: iso(p.respondidoEn), vistoEn: iso(p.vistoEn),
            };
          }),
        };
      }),
      puedo: acciones(x, yo, personas, fase),
    };
  }

  async crear(a: Acceso, d: CrearAlegacion) {
    return this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, ...FASES_CON_ALEGACIONES);
      const { fase } = await tx.proceso.findUniqueOrThrow({ where: { id: a.proceso.id }, select: { fase: true } });
      if (!asuntosEn(fase).includes(d.asunto)) throw conflicto('FASE', 'Todavía no hay una propuesta de reparto sobre la que alegar.');
      let sobre: string, herencias: string[], valorAntesCent: string | null = null;
      if (d.bienId) {
        const b = await this.bienes.buscar(tx, a, d.bienId);
        [sobre, herencias] = [b.nombre, b.herencias.map((h) => h.herenciaId)];
        if (d.asunto === 'VALOR') valorAntesCent = b.valorCent;
      } else {
        if (!(await herenciasVisibles(tx, a)).has(d.herenciaId!)) throw new BadRequestException('Esa herencia no es de este proceso');
        const h = await tx.herencia.findUniqueOrThrow({ where: { id: d.herenciaId! } });
        [sobre, herencias] = [h.nombre, [h.id]];
      }
      const { id } = await tx.alegacion.create({
        data: { procesoId: a.proceso.id, autorId: a.yo.id, asunto: d.asunto, bienId: d.bienId ?? null, sobre, herencias, fase, texto: d.texto, valorCent: texto(d.valorCent), valorAntesCent, abierta: d.paraTodos },
      });
      await this.anotar(tx, a, { id, bienId: d.bienId ?? null, herencias, abierta: d.paraTodos }, 'ALEGACION_PRESENTADA');
      return { id };
    });
  }

  /** Quien no acepta la propuesta, alega: sigue el mismo circuito que el resto. */
  async crearSobreReparto(tx: Tx, a: Acceso, herencias: { id: string; nombre: string }[], texto: string, abierta: boolean) {
    const { fase } = await tx.proceso.findUniqueOrThrow({ where: { id: a.proceso.id }, select: { fase: true } });
    const ids = herencias.map((h) => h.id);
    const { id } = await tx.alegacion.create({
      data: { procesoId: a.proceso.id, autorId: a.yo.id, asunto: 'REPARTO', sobre: herencias.map((h) => h.nombre).join(' y '), herencias: ids, fase, texto, abierta },
    });
    await this.anotar(tx, a, { id, bienId: null, herencias: ids, abierta }, 'ALEGACION_PRESENTADA');
    return id;
  }

  private anotar(tx: Tx, a: Acceso, x: Pick<Completa, 'id' | 'bienId' | 'herencias' | 'abierta'>, accion: Accion, soloCoordinacion = !x.abierta) {
    return registrar(tx, a.proceso.id, a.yo.id, accion, { alegacionId: x.id, ...(x.bienId ? { bienId: x.bienId } : { herenciaId: x.herencias[0] }), herencias: x.herencias }, soloCoordinacion);
  }
  private paso(tx: Tx, a: Acceso, x: Pick<Completa, 'id' | 'abierta'>, d: Omit<Prisma.AlegacionPasoUncheckedCreateInput, 'alegacionId' | 'autorId' | 'reservado'>) {
    return tx.alegacionPaso.create({ data: { ...d, alegacionId: x.id, autorId: a.yo.id, reservado: !x.abierta } });
  }

  /** Bloquea el proceso, comprueba que se puede hacer esa acción y la hace. Lo que no se ve no existe. */
  private hacer<T>(a: Acceso, id: string, accion: AccionAlegacion | null, f: (c: Contexto) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      const personas = await this.personas(tx, a.proceso.id);
      const yo = personas.find((p) => p.id === a.yo.id)!;
      const buscar = () => tx.alegacion.findFirst({ where: { id, procesoId: a.proceso.id }, include: COMPLETA });
      let x = await buscar();
      if (!x || !puedeVer(x, yo, personas)) throw new NotFoundException();
      await this.fases.exigir(tx, a.proceso.id, ...FASES_CON_ALEGACIONES);
      // Con el proceso ya bloqueado, para decidir sobre lo último
      x = (await buscar())!;
      const { fase } = await tx.proceso.findUniqueOrThrow({ where: { id: a.proceso.id }, select: { fase: true } });
      if (accion && !acciones(x, yo, personas, fase).includes(accion)) {
        if (accion === 'APLICAR' && x.porAplicar && fase !== 'INVENTARIO') throw conflicto('INVENTARIO_CERRADO', 'Para hacer este cambio, vuelve a abrir el inventario.');
        throw conflicto('NO_AHORA', 'Esto ya no se puede hacer: el asunto ha cambiado. Revisa cómo está ahora.');
      }
      return f({ tx, x, yo, personas });
    });
  }

  /** Desde aquí la ven todas las personas afectadas, y ya no se puede volver a reservar. */
  private async abrirla(a: Acceso, { tx, x }: Contexto) {
    if (x.abierta) return;
    await tx.alegacion.update({ where: { id: x.id }, data: { abierta: true } });
    x.abierta = true;
    await this.paso(tx, a, x, { tipo: 'APERTURA' });
    await this.anotar(tx, a, x, 'ALEGACION_ABIERTA');
  }

  async abrir(a: Acceso, id: string) {
    await this.hacer(a, id, 'ABRIR', (c) => this.abrirla(a, c));
  }

  async escribir(a: Acceso, id: string, texto: string) {
    await this.hacer(a, id, 'ESCRIBIR', ({ tx, x }) => this.paso(tx, a, x, { tipo: 'MENSAJE', texto }));
  }

  async responder(a: Acceso, id: string, { resultado, texto }: ResponderAlegacion) {
    await this.hacer(a, id, 'RESPONDER', async (c) => {
      const aceptada = resultado !== 'RECHAZADA';
      // Cambia algo que comparten todos: deben poder saber por qué
      if (aceptada) await this.abrirla(a, c);
      await c.tx.alegacion.update({ where: { id }, data: { estado: 'RESPONDIDA', resultado, porAplicar: aceptada } });
      await this.paso(c.tx, a, c.x, { tipo: 'RESPUESTA', resultado, texto });
      await this.anotar(c.tx, a, c.x, 'ALEGACION_RESPONDIDA');
    });
  }

  async conformidad(a: Acceso, id: string, { pasoId, conforme, motivo }: DarConformidad) {
    await this.hacer(a, id, 'CONFORMIDAD', async ({ tx, x }) => {
      if (x.pasos.findLast((p) => p.tipo === 'RESPUESTA')?.id !== pasoId) throw conflicto('NO_AHORA', 'Hay una respuesta nueva. Léela antes de contestar.');
      await tx.alegacion.update({ where: { id }, data: conforme ? { estado: 'RESUELTA' } : { estado: 'ABIERTA', resultado: null } });
      await this.paso(tx, a, x, { tipo: conforme ? 'CONFORME' : 'NO_CONFORME', texto: motivo ?? null });
      await this.anotar(tx, a, x, conforme ? 'ALEGACION_CONFORME' : 'ALEGACION_NO_CONFORME');
    });
  }

  async retirar(a: Acceso, id: string, texto: string) {
    await this.hacer(a, id, 'RETIRAR', async ({ tx, x }) => {
      await tx.alegacion.update({ where: { id }, data: { estado: 'RETIRADA', porAplicar: false } });
      await this.paso(tx, a, x, { tipo: 'RETIRADA', texto });
      await this.anotar(tx, a, x, 'ALEGACION_RETIRADA');
    });
  }

  /** Hace falta el sí de cada persona a la que afecta lo que se discute. El silencio nunca cuenta como un sí. */
  async pedirAcuerdo(a: Acceso, id: string, { propuesta, plazoDias }: PedirAcuerdo) {
    await this.hacer(a, id, 'PEDIR_ACUERDO', async (c) => {
      const { tx, x, yo, personas } = c;
      const afectadas = personas.filter((p) => leAfecta(p, x.herencias));
      if (!afectadas.some((p) => p.id !== personaDe(yo))) throw conflicto('SIN_AFECTADOS', 'No hay nadie más a quien pedir acuerdo.');
      await this.abrirla(a, c);
      const ahora = new Date();
      const k = await tx.acuerdo.create({
        data: {
          alegacionId: id, lanzadoPorId: yo.id, propuesta, plazo: new Date(ahora.getTime() + plazoDias * 86_400_000),
          partes: {
            // Quien lo propone ya está conforme
            create: afectadas.map((p) => ({ participanteId: p.id, ...(p.id === personaDe(yo) ? { respuesta: 'CONFORME' as const, respondidoPorId: yo.id, respondidoEn: ahora, vistoEn: ahora } : {}) })),
          },
        },
      });
      await tx.alegacion.update({ where: { id }, data: { estado: 'EN_ACUERDO', resultado: null } });
      await this.paso(tx, a, x, { tipo: 'ACUERDO_LANZADO', texto: propuesta, acuerdoId: k.id });
      await this.anotar(tx, a, x, 'ACUERDO_LANZADO');
    });
  }

  /** Devuelve si con esta respuesta se ha cerrado. */
  async responderAcuerdo(a: Acceso, id: string, acuerdoId: string, { conforme, motivo }: ResponderAcuerdo): Promise<boolean> {
    return this.hacer(a, id, 'RESPONDER_ACUERDO', async ({ tx, x, yo }) => {
      const k = this.vigente(x, acuerdoId);
      const ahora = new Date();
      const mia = k.partes.find((p) => p.participanteId === personaDe(yo))!;
      await tx.acuerdoParte.update({
        where: { id: mia.id }, data: { respuesta: conforme ? 'CONFORME' : 'NO_CONFORME', motivo: motivo ?? null, respondidoPorId: yo.id, respondidoEn: ahora, vistoEn: mia.vistoEn ?? ahora },
      });
      // Quién ha respondido solo lo sabe quien coordina, hasta que se cierre
      await this.anotar(tx, a, x, 'ACUERDO_RESPONDIDO', true);
      const otras = k.partes.filter((p) => p.id !== mia.id);
      if (otras.some((p) => !p.respuesta)) return false;
      await this.cerrarlo(tx, a, x, acuerdoId, conforme && otras.every((p) => p.respuesta === 'CONFORME'));
      return true;
    });
  }

  private vigente(x: Completa, acuerdoId: string) {
    const k = x.acuerdos.find((y) => y.id === acuerdoId);
    if (!k) throw new NotFoundException();
    if (k.estado !== 'ABIERTO') throw conflicto('NO_AHORA', 'Esta propuesta ya está cerrada.');
    return k;
  }
  private async cerrarlo(tx: Tx, a: Acceso, x: Completa, acuerdoId: string, alcanzado: boolean, texto: string | null = null) {
    await tx.acuerdo.update({ where: { id: acuerdoId }, data: { estado: alcanzado ? 'ALCANZADO' : 'NO_ALCANZADO', cerradoEn: new Date() } });
    await tx.alegacion.update({ where: { id: x.id }, data: alcanzado ? { estado: 'RESUELTA', resultado: 'ACORDADA', porAplicar: true } : { estado: 'ABIERTA' } });
    await this.paso(tx, a, x, { tipo: alcanzado ? 'ACUERDO_ALCANZADO' : 'ACUERDO_NO_ALCANZADO', acuerdoId, texto });
    await this.anotar(tx, a, x, alcanzado ? 'ACUERDO_ALCANZADO' : 'ACUERDO_NO_ALCANZADO');
  }

  async cerrarAcuerdo(a: Acceso, id: string, acuerdoId: string) {
    await this.hacer(a, id, 'CERRAR_ACUERDO', async ({ tx, x }) => {
      this.vigente(x, acuerdoId);
      await this.cerrarlo(tx, a, x, acuerdoId, false);
    });
  }

  /** Se sigue adelante sin que nadie ceda: el desacuerdo queda escrito, y cada persona conserva sus derechos. */
  async dejarConstancia(a: Acceso, id: string, texto: string) {
    await this.hacer(a, id, 'DEJAR_CONSTANCIA', async ({ tx, x }) => {
      await tx.alegacion.update({ where: { id }, data: { estado: 'RESUELTA', resultado: 'SIN_ACUERDO', porAplicar: false } });
      await this.paso(tx, a, x, { tipo: 'CONSTANCIA', texto });
      await this.anotar(tx, a, x, 'ALEGACION_CONSTANCIA');
    });
  }

  /** El cambio se hace en su sitio. Aquí se cuenta qué se ha hecho, para poder comprobarlo. */
  async aplicar(a: Acceso, id: string, texto: string) {
    await this.hacer(a, id, 'APLICAR', async ({ tx, x }) => {
      const bien = x.asunto === 'VALOR' && x.bienId ? await tx.bien.findUnique({ where: { id: x.bienId } }) : null;
      await tx.alegacion.update({ where: { id }, data: { porAplicar: false } });
      await this.paso(tx, a, x, { tipo: 'APLICADA', texto, valorCent: bien?.valorCent ?? null });
      await this.anotar(tx, a, x, 'ALEGACION_APLICADA');
    });
  }

  /** Primera vez que alguien abre una propuesta que le toca responder. */
  async visto(a: Acceso, id: string) {
    await this.hacer(a, id, null, async ({ tx, yo }) => {
      await tx.acuerdoParte.updateMany({ where: { acuerdo: { alegacionId: id, estado: 'ABIERTO' }, participanteId: personaDe(yo), vistoEn: null, respuesta: null }, data: { vistoEn: new Date() } });
    });
  }

  async subir(a: Acceso, id: string, archivo: { nombre: string; datos: Uint8Array }) {
    // Primero se comprueba: preparar una imagen cuesta
    await this.hacer(a, id, 'ADJUNTAR', async ({ x }) => {
      if (x.documentos.length >= MAX_DOCUMENTOS) throw conflicto('DEMASIADOS_ARCHIVOS', `Aquí caben hasta ${MAX_DOCUMENTOS} archivos.`);
    });
    const { datos, mime } = await prepararDocumento(archivo.datos);
    const nombre = limpiarNombre(archivo.nombre);
    const clave = await this.almacen.guardar(datos);
    try {
      return await this.hacer(a, id, 'ADJUNTAR', async ({ tx, x }) => {
        if (x.documentos.length >= MAX_DOCUMENTOS) throw conflicto('DEMASIADOS_ARCHIVOS', `Aquí caben hasta ${MAX_DOCUMENTOS} archivos.`);
        await comprobarEspacio(tx, a.proceso.id, datos.length);
        const d = await tx.adjunto.create({ data: { alegacionId: id, tipo: 'DOCUMENTO', nombre, mime, bytes: datos.length, clave } });
        // Los documentos forman parte de la alegación: se abren con ella, y su paso también
        await tx.alegacionPaso.create({ data: { alegacionId: x.id, autorId: a.yo.id, tipo: 'DOCUMENTO', texto: nombre, reservado: false } });
        return { id: d.id };
      });
    } catch (e) {
      await this.bienes.borrarArchivos([clave]);
      throw e;
    }
  }

  async leerDocumento(a: Acceso, id: string, documentoId: string) {
    const x = (await this.lista(a)).find((y) => y.id === id);
    if (!x?.documentos.some((d) => d.id === documentoId)) throw new NotFoundException();
    const d = await this.prisma.adjunto.findUniqueOrThrow({ where: { id: documentoId } });
    return { nombre: d.nombre, mime: d.mime, datos: await this.almacen.leer(d.clave) };
  }

  /** Correos de quienes deben enterarse: siempre personas que pueden ver la alegación, y nunca quien lo ha hecho. */
  async destinatarios(a: Acceso, id: string, quienes: 'coordina' | 'interlocutores' | 'todos' | 'acuerdo') {
    const [x, personas] = await Promise.all([this.prisma.alegacion.findUniqueOrThrow({ where: { id }, include: COMPLETA }), this.personas(this.prisma, a.proceso.id)]);
    const partes = new Set(x.acuerdos.find((k) => k.estado === 'ABIERTO')?.partes.filter((p) => !p.respuesta).map((p) => p.participanteId));
    const elegida = (p: Persona) =>
      quienes === 'todos' ? true
      : quienes === 'acuerdo' ? p.rol !== 'OBSERVADOR' && partes.has(personaDe(p))
      : p.rol === 'COORDINADOR' || (quienes === 'interlocutores' && esSuya(x, p, personas));
    return personas.filter((p) => p.id !== a.yo.id && p.usuarioId && puedeVer(x, p, personas) && elegida(p)).map((p) => p.email);
  }
}
