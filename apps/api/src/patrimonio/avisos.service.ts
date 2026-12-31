import { Injectable } from '@nestjs/common';
import { Correo } from '../comun/correo.ts';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService } from '../comun/prisma.service.ts';
import { config } from '../config.ts';
import { ParticipantesService } from '../procesos/participantes.service.ts';

const TEXTOS = {
  INVENTARIO: ['Ya puedes ver el inventario', 'Ya puedes ver lo que hay para repartir. Si falta algo o no estás de acuerdo con un dato o un valor, puedes alegarlo.'],
  REABIERTO: ['El inventario se ha vuelto a abrir', 'El inventario se ha vuelto a abrir para hacer cambios. Conviene que lo revises.'],
  PRESENTADA: ['Hay una alegación nueva', 'Alguien ha presentado una alegación. Puedes leerla y seguirla en la app.'],
  NOVEDAD: ['Hay novedades en una alegación', 'Hay algo nuevo en una alegación que puedes seguir en la app.'],
  ACUERDO: ['Se pide tu acuerdo', 'Se ha propuesto una solución que necesita el acuerdo de todas las personas afectadas. Léela y responde cuando puedas.'],
  RESUELTO: ['Una propuesta de acuerdo ha terminado', 'Ya han respondido todas las personas, o ha vencido el plazo. Puedes ver el resultado en la app.'],
} as const;

/** Correos del proceso. Solo avisan y enlazan: nunca dicen qué bien ni qué importe. */
@Injectable()
export class AvisosService {
  constructor(private readonly prisma: PrismaService, private readonly correo: Correo, private readonly participantes: ParticipantesService) {}

  enviar(procesoId: string, emails: (string | null)[], clave: keyof typeof TEXTOS, ruta = '') {
    const [asunto, texto] = TEXTOS[clave];
    for (const para of emails) if (para) this.correo.enviar({ para, asunto, texto: `Hola:\n\n${texto}\n\n${config.appUrl}/procesos/${procesoId}${ruta}\n` });
  }

  async inventarioAbierto(a: Acceso, reabierto: boolean) {
    const ps = await this.prisma.participante.findMany({ where: { procesoId: a.proceso.id, rol: { not: 'COORDINADOR' }, email: { not: null } } });
    this.enviar(a.proceso.id, ps.filter((p) => p.usuarioId).map((p) => p.email), reabierto ? 'REABIERTO' : 'INVENTARIO');
    // A quien aún no se había invitado, ahora sí hay algo que enseñarle
    for (const p of ps) if (p.estadoInvitacion === 'SIN_INVITAR') await this.participantes.invitar(a, p.id);
  }
}
