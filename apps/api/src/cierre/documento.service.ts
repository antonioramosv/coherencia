import { Injectable, NotFoundException } from '@nestjs/common';
import type { DatosCatastro } from '@coherencia/comun';
import { type DatosAcuerdo, type DatosSinAcuerdo, documentoAcuerdo, documentoSinAcuerdo } from '@coherencia/documento';
import type { ResultadoReparto } from '@coherencia/motor';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService, type Tx } from '../comun/prisma.service.ts';
import type { Proceso } from '../generado/client.ts';
import { Almacen } from '../patrimonio/almacen.ts';
import { herenciasVisibles } from '../patrimonio/visibilidad.ts';
import { donacionValida, leerFoto } from '../procesos/foto.ts';
import { leerEntrada, leerResultado } from '../propuesta/guardada.ts';
import { type EstadoCierre, leerCierre } from './estado.ts';

/** Día en España, que es el que tiene valor para la familia. */
const dia = (f: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(f);
const DERECHO = { COMUN: 'COMUN', GALICIA: 'GALICIA', OTRO: 'OTRO', NO_LO_SE: 'NO_SE_SABE', EXTRANJERO: 'EXTRANJERO' } as const;
/** Qué evento marca cada fecha del documento, y si vale el primero o el último. */
const HITOS = [
  ['INVITACION', ['INVITACION_ENVIADA'], 'asc'], ['INVENTARIO_ABIERTO', ['INVENTARIO_ABIERTO'], 'asc'], ['INVENTARIO_CONFIRMADO', ['INVENTARIO_CONGELADO', 'INVENTARIO_CONGELADO_SIN_CONFIRMAR'], 'desc'],
  ['PREFERENCIAS_CERRADAS', ['PREFERENCIAS_CERRADAS', 'PREFERENCIAS_CERRADAS_SIN_RESPUESTA'], 'desc'], ['PROPUESTA_PUBLICADA', ['PROPUESTA_PUBLICADA', 'PROPUESTA_AJUSTADA_PUBLICADA'], 'desc'],
  ['ALEGACIONES_RESPONDIDAS', ['ALEGACION_RESPONDIDA'], 'desc'], ['CIERRE', ['PROCESO_CERRADO', 'PROCESO_SIN_ACUERDO'], 'desc'],
] as const;

/**
 * Documento final. Solo lleva lo que ya es de todos: el esquema del paquete rechaza cualquier otro campo,
 * y sus comprobaciones, cualquier cuenta que no cuadre.
 */
@Injectable()
export class DocumentoService {
  constructor(private readonly prisma: PrismaService, private readonly almacen: Almacen) {}

  /** Con el inventario reabierto, el congelado ya no dice lo que hay. */
  hay(p: Pick<Proceso, 'fase' | 'fasePrevia'>, c: EstadoCierre) {
    return (p.fase === 'CERRADO' && !!c.propuesta) || (p.fase === 'SIN_ACUERDO' && p.fasePrevia !== 'INVENTARIO');
  }

  async descargar(a: Acceso): Promise<Uint8Array> {
    return this.generar(this.prisma, a);
  }

  /** Lleva todas las herencias, así que solo es para quien puede verlas todas. */
  async generar(tx: Tx, a: Acceso): Promise<Uint8Array> {
    const proceso = await tx.proceso.findUniqueOrThrow({ where: { id: a.proceso.id } });
    const [c, ve] = await Promise.all([leerCierre(tx, proceso), herenciasVisibles(tx, a)]);
    if (ve.size !== c.herencias.length || !this.hay(proceso, c)) throw new NotFoundException();
    const datos = await this.datos(tx, proceso, c);
    return 'puntos' in datos ? documentoSinAcuerdo(datos) : documentoAcuerdo(datos);
  }

  async datos(tx: Tx, proceso: Proceso, c: EstadoCierre): Promise<DatosAcuerdo | DatosSinAcuerdo> {
    const p = c.propuesta;
    const version = p?.inventarioVersion ?? (await tx.inventarioVersion.findFirstOrThrow({ where: { procesoId: proceso.id }, orderBy: { numero: 'desc' } }));
    const foto = leerFoto(version);
    const entrada = p ? leerEntrada(p) : undefined;
    const [vivos, eventos] = await Promise.all([
      tx.bien.findMany({ where: { procesoId: proceso.id }, include: { datosExternos: { where: { fuente: 'CATASTRO' } }, adjuntos: { where: { tipo: 'FOTO', paraTodos: true }, orderBy: { creadoEn: 'desc' }, take: 1 } } }),
      tx.evento.findMany({ where: { procesoId: proceso.id, accion: { in: HITOS.flatMap((h) => [...h[1]]) } }, orderBy: { creadoEn: 'asc' }, select: { accion: true, creadoEn: true } }),
    ]);
    const donaciones = foto.condiciones.filter((x) => x.tipo === 'DONACION' && !x.dispensa && donacionValida(foto, x)).flatMap((x) => {
      // El mismo reparto que hace el motor: por identificador, y el céntimo suelto para la primera
      const donantes = x.dosDonantes ? [x.herenciaId, x.otraHerenciaId].sort((m, n) => ((m ?? '\uffff') < (n ?? '\uffff') ? -1 : 1)) : [x.herenciaId];
      const mitad = Math.floor(x.importeCent! / donantes.length);
      return donantes.map((herenciaId, i) => ({ herenciaId, personaId: x.participanteId!, importeCent: i === 0 ? x.importeCent! - mitad * (donantes.length - 1) : mitad }));
    });
    const texto = (s: string | null | undefined) => s?.trim() || undefined;
    const coordina = c.personas.find((x) => x.rol === 'COORDINADOR')!;
    const participan = c.personas.filter((x) => c.herencias.some((h) => h.personas.includes(x.id)));
    const base = {
      proceso: proceso.nombre,
      generadoEl: new Date().toISOString(),
      coordina: { nombre: coordina.nombre, hereda: foto.personas.some((x) => x.id === coordina.id) },
      herencias: foto.herencias.map((h) => {
        const viva = c.herencias.find((x) => x.id === h.id)!;
        return {
          id: h.id, nombre: h.nombre, fallecido: viva.fallecidoNombre, ...(viva.fechaFallecimiento ? { fechaFallecimiento: viva.fechaFallecimiento.toISOString().slice(0, 10) } : {}),
          derecho: DERECHO[h.territorio], hayTestamento: viva.hayTestamento,
          cuotas: h.cuotas.map((x) => ({ personaId: x.participanteId, num: x.num, den: x.den })), deudas: h.deudas,
          donaciones: donaciones.filter((x) => x.herenciaId === h.id).map(({ personaId, importeCent }) => ({ personaId, importeCent })),
          regla: { tipo: viva.regla, ...(viva.reglaDecide ? { decide: viva.reglaDecide } : {}) },
        };
      }),
      personas: participan.map((x) => {
        const r = c.personas.find((y) => y.representaAId === x.id && !y.interesPropio);
        return {
          id: x.id, nombre: x.nombre, acuerdoSinCuota: c.herencias.filter((h) => h.personas.includes(x.id) && !h.cuotas.some((q) => q.participanteId === x.id)).map((h) => h.id),
          ...(r ? { representante: { nombre: r.nombre, calidad: 'REPRESENTANTE' as const } } : {}),
        };
      }),
      inventario: { version: version.numero, fecha: dia(version.publicadoEn) },
      bienes: await Promise.all(foto.bienes.map(async (b) => {
        const vivo = vivos.find((x) => x.id === b.id);
        const cat = vivo?.datosExternos[0];
        const k = cat && (JSON.parse(cat.contenido) as DatosCatastro);
        const portada = vivo?.adjuntos[0];
        const destino = entrada?.bienes.find((x) => x.id === b.id)?.destino;
        return {
          id: b.id, categoria: b.categoria, nombre: b.nombre, descripcion: texto(b.descripcion), direccion: texto(vivo?.direccion), refCatastral: vivo?.refCatastral ?? undefined,
          ...(k && cat ? { catastro: { ...(texto(k.uso) ? { uso: k.uso! } : {}), ...(k.superficieM2 ? { superficieM2: k.superficieM2 } : {}), ...(k.anio ? { anio: k.anio } : {}), ...(k.parcelaM2 ? { parcelaM2: k.parcelaM2 } : {}), consultadoEn: dia(cat.consultadoEn) } } : {}),
          valorCent: b.valorCent, cargaCent: b.cargaCent, gravamenCent: b.gravamenCent, origenValor: b.origenValor ?? ('ESTIMACION_COORDINADOR' as const), fechaValor: b.fechaValor ?? dia(version.publicadoEn),
          destino: (destino ? destino.toUpperCase() : b.destino) as 'REPARTIR', herencias: b.herencias,
          ...(portada ? { foto: new Uint8Array(await this.almacen.leer(portada.clave)) } : {}),
        };
      })),
      fechas: HITOS.flatMap(([hito, acciones, orden]) => {
        const suyos = eventos.filter((x) => acciones.some((y) => y === x.accion));
        const e = orden === 'asc' ? suyos[0] : suyos.at(-1);
        return e ? [{ hito, fecha: dia(e.creadoEn) }] : [];
      }),
    };
    if (!p) return { ...base, puntos: [{ tipo: 'INVENTARIO', conformes: [] }] };
    const r = leerResultado(p) as ResultadoReparto;
    const respuestas = participan.flatMap((x) => c.ultima.get(x.id) ?? []);
    if (proceso.fase === 'SIN_ACUERDO') {
      const conformes = (punto: string) => respuestas.filter((x) => x.decision === 'ACEPTA' || x.conformes.includes(punto)).map((x) => ({ personaId: x.participanteId, fecha: dia(x.creadoEn) }));
      return {
        ...base,
        puntos: [
          { tipo: 'INVENTARIO', conformes: conformes('INVENTARIO') },
          ...entrada!.bienes.filter((b) => b.destino === 'repartir' || b.destino === 'copropiedad').map((b) => {
            const de = c.herencias.filter((h) => foto.bienes.find((x) => x.id === b.id)!.herencias.some((x) => x.herenciaId === h.id)).flatMap((h) => h.personas);
            const si = conformes(`DESTINO:${b.id}`).filter((x) => de.includes(x.personaId));
            // Para quién era solo se cuenta si todos estaban de acuerdo
            const acordado = de.every((id) => si.some((x) => x.personaId === id));
            return { tipo: 'DESTINO' as const, bienId: b.id, conformes: si, ...(acordado ? { para: r.asignaciones.filter((x) => x.bienId === b.id).map((x) => ({ personaId: x.personaId, parte: x.parte })) } : {}) };
          }),
          { tipo: 'COMPENSACIONES', conformes: conformes('COMPENSACIONES') },
        ],
      };
    }
    return {
      ...base,
      propuesta: { version: p.numero!, ajustadaManualmente: p.ajustada },
      asignaciones: r.asignaciones.map((x) => {
        const o = entrada!.obligatorias?.find((y) => y.bienId === x.bienId);
        return { bienId: x.bienId, personaId: x.personaId, parte: x.parte, aparte: x.aparte, pagaCarga: x.aparte && !!o?.pagaCarga, ...(o && !o.decidida && texto(o.motivo) ? { clausula: o.motivo } : {}) };
      }),
      saldos: r.saldos.map((s) => ({ personaId: s.personaId, porHerencia: s.porHerencia.map(({ herenciaId, parteCent, valorBienesCent, importeCent }) => ({ herenciaId, parteCent, valorBienesCent, importeCent })) })),
      respuestas: respuestas.map((x) => ({ personaId: x.participanteId, propuestaVersion: p.numero!, decision: x.decision, fecha: dia(x.creadoEn) })),
    };
  }
}
