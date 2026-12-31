import { ConflictException, Injectable } from '@nestjs/common';
import { Correo } from '../comun/correo.ts';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService } from '../comun/prisma.service.ts';
import { config } from '../config.ts';
import { ParticipantesService } from '../procesos/participantes.service.ts';

const TEXTOS = {
  INVENTARIO: ['Ya puedes ver el inventario', 'Ya puedes ver lo que hay para repartir. Si falta algo o no estás de acuerdo con un dato o un valor, puedes alegarlo.'],
  REABIERTO: ['El inventario se ha vuelto a abrir', 'El inventario se ha vuelto a abrir para hacer cambios. Conviene que lo revises.'],
  PREFERENCIAS: ['Ya puedes decir qué te gustaría', 'El inventario está cerrado y ya puedes elegir. Nadie verá tus respuestas mientras la fase esté abierta, tampoco quien coordina.'],
  RECORDATORIO: ['Falta tu respuesta', 'Todavía puedes decir qué te gustaría. Si no respondes, el reparto puede seguir sin tus preferencias. Tu parte en dinero no cambia.'],
  PREFERENCIAS_CERRADAS: ['La fase de preferencias ha terminado', 'Ya no se pueden cambiar las respuestas. El siguiente paso es preparar una propuesta, y te avisaremos cuando la haya.'],
  APORTACION: ['Hace falta revisar una respuesta', 'Con lo que cada persona ha indicado no hay ningún reparto posible. Puedes revisar cuánto podrías aportar.'],
  COMPARTIR: ['Tienes una pregunta sobre el reparto', 'Hay una pregunta para ti antes de preparar la propuesta.'],
  PROPUESTA: ['Ya puedes ver la propuesta', 'Hay una propuesta de reparto nueva. Léela con calma: todavía no hay que aceptar nada.'],
  PRESENTADA: ['Hay una alegación nueva', 'Alguien ha presentado una alegación. Puedes leerla y seguirla en la app.'],
  NOVEDAD: ['Hay novedades en una alegación', 'Hay algo nuevo en una alegación que puedes seguir en la app.'],
  ACUERDO: ['Se pide tu acuerdo', 'Se ha propuesto una solución que necesita el acuerdo de todas las personas afectadas. Léela y responde cuando puedas.'],
  RESUELTO: ['Una propuesta de acuerdo ha terminado', 'Ya han respondido todas las personas, o ha vencido el plazo. Puedes ver el resultado en la app.'],
  MENSAJE: ['Tienes mensajes sin leer', 'Te han escrito en la app. Puedes leerlo y contestar allí, o silenciar la conversación.'],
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

  /** A cada una de esas personas, o a quien decide por ella. */
  async aPersonas(a: Acceso, personas: string[], clave: 'COMPARTIR') {
    const ps = await this.prisma.participante.findMany({ where: { procesoId: a.proceso.id, interesPropio: false, usuarioId: { not: null }, OR: [{ id: { in: personas } }, { representaAId: { in: personas } }] } });
    this.enviar(a.proceso.id, ps.map((p) => p.email), clave, '/propuesta');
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
