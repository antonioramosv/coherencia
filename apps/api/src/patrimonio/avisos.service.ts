import { Injectable } from '@nestjs/common';
import { Correo } from '../comun/correo.ts';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService } from '../comun/prisma.service.ts';
import { config } from '../config.ts';
import { ParticipantesService } from '../procesos/participantes.service.ts';

const TEXTOS = {
  INVENTARIO: ['Ya puedes ver el inventario', 'Ya puedes ver lo que hay para repartir. Si falta algo o un dato no te cuadra, puedes avisar.'],
  REABIERTO: ['El inventario se ha vuelto a abrir', 'El inventario se ha vuelto a abrir para hacer cambios. Conviene que lo revises.'],
  AVISO: ['Tienes un aviso por responder', 'Alguien ha avisado de algo en el inventario y espera tu respuesta.'],
  RESPUESTA: ['Han respondido a tu aviso', 'Ya tienes respuesta al aviso que enviaste sobre el inventario.'],
} as const;

/** Correos del inventario. Solo avisan y enlazan: nunca dicen qué bien ni qué importe. */
@Injectable()
export class AvisosService {
  constructor(private readonly prisma: PrismaService, private readonly correo: Correo, private readonly participantes: ParticipantesService) {}

  private enviar(procesoId: string, emails: (string | null)[], clave: keyof typeof TEXTOS) {
    const [asunto, texto] = TEXTOS[clave];
    for (const para of emails) if (para) this.correo.enviar({ para, asunto, texto: `Hola:\n\n${texto}\n\n${config.appUrl}/procesos/${procesoId}\n` });
  }

  async inventarioAbierto(a: Acceso, reabierto: boolean) {
    const ps = await this.prisma.participante.findMany({ where: { procesoId: a.proceso.id, rol: { not: 'COORDINADOR' }, email: { not: null } } });
    this.enviar(a.proceso.id, ps.filter((p) => p.usuarioId).map((p) => p.email), reabierto ? 'REABIERTO' : 'INVENTARIO');
    // A quien aún no se había invitado, ahora sí hay algo que enseñarle
    for (const p of ps) if (p.estadoInvitacion === 'SIN_INVITAR') await this.participantes.invitar(a, p.id);
  }

  async avisoCreado(a: Acceso) {
    const ps = await this.prisma.participante.findMany({ where: { procesoId: a.proceso.id, rol: 'COORDINADOR', id: { not: a.yo.id } } });
    this.enviar(a.proceso.id, ps.map((p) => p.email), 'AVISO');
  }

  async avisoResuelto(a: Acceso, comentarioId: string) {
    const c = await this.prisma.comentario.findUnique({ where: { id: comentarioId }, include: { autor: true } });
    if (c && c.autorId !== a.yo.id) this.enviar(a.proceso.id, [c.autor.email], 'RESPUESTA');
  }
}
