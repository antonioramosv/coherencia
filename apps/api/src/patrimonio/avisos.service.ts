import { ConflictException, Injectable } from '@nestjs/common';
import { Correo } from '../comun/correo.ts';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService } from '../comun/prisma.service.ts';
import { config } from '../config.ts';
import { ParticipantesService } from '../procesos/participantes.service.ts';

const TEXTOS = {
  INVENTARIO: ['El inventario está disponible', 'Revisa los bienes y sus valores. Si falta alguno o hay un dato incorrecto, puedes presentar una alegación.'],
  REABIERTO: ['El inventario se ha reabierto', 'Puede contener cambios. Conviene revisarlo.'],
  PREFERENCIAS: ['Ya puedes indicar tus preferencias', 'El inventario está cerrado. Nadie verá tus respuestas mientras la fase esté abierta, tampoco quien coordina.'],
  RECORDATORIO: ['Preferencias pendientes', 'Todavía puedes indicar tus preferencias. Si no respondes, el reparto puede seguir sin tus preferencias. Tu parte en dinero no cambia.'],
  PREFERENCIAS_CERRADAS: ['La fase de preferencias ha terminado', 'Ya no se pueden cambiar las respuestas. Te avisaremos cuando haya una propuesta.'],
  APORTACION: ['Hace falta revisar una respuesta', 'Con lo que cada persona ha indicado todavía no hay un reparto posible. Puedes revisar cuánto podrías aportar.'],
  COMPARTIR: ['Una pregunta sobre el reparto', 'Se necesita tu respuesta para preparar la propuesta.'],
  PROPUESTA: ['La propuesta está disponible', 'Si no estás conforme, puedes presentar una alegación.'],
  ACEPTACION: ['Falta tu respuesta a la propuesta', 'El plazo para alegar ha terminado. Indica si la aceptas o si presentas una alegación. No responder no equivale a aceptar.'],
  ALEGACIONES_REABIERTAS: ['Se reabre el plazo de alegaciones', 'Puedes presentar alegaciones sobre la propuesta.'],
  PAUSADO: ['El reparto está en pausa', 'Puedes ver el motivo en la app.'],
  RETOMADO: ['El reparto continúa', 'Se retoma en la misma fase.'],
  SIN_ACUERDO: ['El reparto termina sin acuerdo', 'Puedes ver el motivo y descargar un documento con lo acordado.'],
  CERRADO: ['El reparto está cerrado', 'Ya puedes descargar el documento con el reparto. El siguiente paso es formalizarlo.'],
  INTERCAMBIO: ['Te proponen un intercambio', 'Otra persona te propone cambiar bienes de la propuesta. Solo lo sabéis los dos.'],
  INTERCAMBIO_RESPONDIDO: ['Tu propuesta de intercambio tiene respuesta', 'Puedes verla en la app.'],
  INTERCAMBIO_ACORDADO: ['Hay un intercambio acordado', 'Dos personas han acordado un intercambio. Puedes incorporarlo a la propuesta.'],
  ENCUENTRO: ['Convocatoria de reunión', 'Se ha convocado una reunión sobre la propuesta. Consulta la fecha y el lugar. La asistencia es voluntaria.'],
  ENCUENTRO_ANULADO: ['Reunión anulada', 'La reunión sobre la propuesta no se celebrará.'],
  ENCUENTRO_TERMINADO: ['Acta de la reunión', 'El acta ya está disponible, con los cambios acordados.'],
  CONSERVACION: ['Cambio en el plazo de conservación', 'Afecta a un reparto cerrado en el que participas. La nueva fecha figura en la app.'],
  PRESENTADA: ['Nueva alegación', 'Puedes consultarla en la app.'],
  NOVEDAD: ['Hay novedades en una alegación', 'Puedes verlas en la app.'],
  ACUERDO: ['Se solicita tu acuerdo', 'Se ha propuesto una solución que necesita el acuerdo de todas las personas afectadas. Consúltala antes de responder.'],
  RESUELTO: ['Resultado de una propuesta de acuerdo', 'Ya han respondido todas las personas, o ha vencido el plazo. Puedes ver el resultado en la app.'],
  MENSAJE: ['Tienes mensajes sin leer', 'Puedes responder en la app o silenciar la conversación.'],
} as const;

/** Correos del proceso. Solo avisan y enlazan: nunca dicen qué bien ni qué importe. */
@Injectable()
export class AvisosService {
  constructor(private readonly prisma: PrismaService, private readonly correo: Correo, private readonly participantes: ParticipantesService) {}

  enviar(procesoId: string, emails: (string | null)[], clave: keyof typeof TEXTOS, ruta = '') {
    const [asunto, texto] = TEXTOS[clave];
    for (const para of emails) if (para) this.correo.enviar({ para, asunto, texto: `Hola:\n\n${texto}\n\n${config.appUrl}/procesos/${procesoId}${ruta}\n` });
  }

  async aTodos(a: Acceso, clave: 'PREFERENCIAS' | 'PREFERENCIAS_CERRADAS' | 'APORTACION' | 'PROPUESTA') {
    const ps = await this.prisma.participante.findMany({ where: { procesoId: a.proceso.id, rol: { notIn: clave === 'PROPUESTA' ? ['COORDINADOR'] : ['COORDINADOR', 'OBSERVADOR'] }, usuarioId: { not: null } } });
    this.enviar(a.proceso.id, ps.map((p) => p.email), clave, clave === 'PREFERENCIAS' ? '/preferencias' : clave === 'PREFERENCIAS_CERRADAS' ? '' : '/propuesta');
  }

  /** A todas las personas del proceso, salvo quien lo ha hecho. */
  async aLasDemas(a: Acceso, clave: 'ACEPTACION' | 'ALEGACIONES_REABIERTAS' | 'PAUSADO' | 'RETOMADO' | 'SIN_ACUERDO' | 'CERRADO' | 'ENCUENTRO' | 'ENCUENTRO_ANULADO' | 'ENCUENTRO_TERMINADO' | 'CONSERVACION', ruta = '/acuerdo') {
    const ps = await this.prisma.participante.findMany({ where: { procesoId: a.proceso.id, id: { not: a.yo.id }, usuarioId: { not: null } } });
    this.enviar(a.proceso.id, ps.map((p) => p.email), clave, ruta);
  }
  async aQuienCoordina(a: Acceso, clave: 'INTERCAMBIO_ACORDADO') {
    const p = await this.prisma.participante.findFirst({ where: { procesoId: a.proceso.id, rol: 'COORDINADOR', id: { not: a.yo.id } } });
    this.enviar(a.proceso.id, [p?.email ?? null], clave, '/acuerdo');
  }

  /** A cada una de esas personas, o a quien decide por ella. */
  async aPersonas(a: Acceso, personas: string[], clave: 'COMPARTIR' | 'INTERCAMBIO' | 'INTERCAMBIO_RESPONDIDO') {
    const ps = await this.prisma.participante.findMany({ where: { procesoId: a.proceso.id, interesPropio: false, usuarioId: { not: null }, OR: [{ id: { in: personas } }, { representaAId: { in: personas } }] } });
    this.enviar(a.proceso.id, ps.map((p) => p.email), clave, clave === 'COMPARTIR' ? '/propuesta' : '/acuerdo');
  }

  /** A cada persona y a quien la representa. Quien no llegó a entrar recibe otra invitación. */
  async recordarPreferencias(a: Acceso, personas: string[]) {
    const ps = await this.prisma.participante.findMany({ where: { procesoId: a.proceso.id, interesPropio: false, email: { not: null }, OR: [{ id: { in: personas } }, { representaAId: { in: personas } }] } });
    this.enviar(a.proceso.id, ps.filter((p) => p.usuarioId).map((p) => p.email), 'RECORDATORIO', '/preferencias');
    // Si se la acaban de enviar, no hace falta otra
    for (const p of ps) if (!p.usuarioId) await this.participantes.invitar(a, p.id).catch((e: unknown) => { if (!(e instanceof ConflictException)) throw e; });
  }

  async inventarioAbierto(a: Acceso, reabierto: boolean) {
    const ps = await this.prisma.participante.findMany({ where: { procesoId: a.proceso.id, rol: { not: 'COORDINADOR' }, email: { not: null } } });
    this.enviar(a.proceso.id, ps.filter((p) => p.usuarioId).map((p) => p.email), reabierto ? 'REABIERTO' : 'INVENTARIO');
    // A quien aún no se había invitado, ahora sí hay algo que enseñarle
    for (const p of ps) if (p.estadoInvitacion === 'SIN_INVITAR') await this.participantes.invitar(a, p.id);
  }
}
