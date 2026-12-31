import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Correo } from '../comun/correo.ts';
import { enCorreo } from '../comun/plantilla.ts';
import { conflicto } from '../comun/errores.ts';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService, type Tx } from '../comun/prisma.service.ts';
import { config } from '../config.ts';
import { registrar } from '../procesos/eventos.ts';
import { candidatosARelevo } from './reglas.ts';

/** Pasar la coordinación a otra persona, que tiene que aceptarla. */
@Injectable()
export class RelevoService {
  constructor(private readonly prisma: PrismaService, private readonly correo: Correo) {}

  private async bloquear(tx: Tx, a: Acceso) {
    await tx.$queryRaw`SELECT id FROM proceso WHERE id = ${a.proceso.id}::uuid FOR UPDATE`;
    return tx.proceso.findUniqueOrThrow({ where: { id: a.proceso.id } });
  }

  /** Una alegación reservada y viva quedaría sin nadie que la contestase: quien llega no puede leerla. */
  private async comprobar(tx: Tx, a: Acceso, participanteId: string) {
    const nuevo = (await candidatosARelevo(tx, a.proceso)).find((x) => x.id === participanteId);
    if (!nuevo) throw new BadRequestException('Esa persona no puede coordinar');
    if (await tx.alegacion.count({ where: { procesoId: a.proceso.id, abierta: false, OR: [{ estado: { notIn: ['RESUELTA', 'RETIRADA'] } }, { porAplicar: true }] } }))
      throw conflicto('ALEGACIONES_RESERVADAS', 'Antes hay que terminar o abrir a todos las alegaciones reservadas: quien coordine después no podrá leerlas.');
    return nuevo;
  }

  async ofrecer(a: Acceso, participanteId: string) {
    const nuevo = await this.prisma.$transaction(async (tx) => {
      await this.bloquear(tx, a);
      const p = await this.comprobar(tx, a, participanteId);
      await tx.proceso.update({ where: { id: a.proceso.id }, data: { relevoId: p.id } });
      await registrar(tx, a.proceso.id, a.yo.id, 'COORDINACION_OFRECIDA', { participanteId: p.id });
      return p;
    });
    if (nuevo.email)
      this.correo.enviar({ para: nuevo.email, asunto: 'Solicitud para coordinar una herencia', texto: `Hola:\n\n${enCorreo(a.yo.nombre)} te propone coordinar la herencia en su lugar. Puedes aceptar o rechazar desde tu cuenta:\n\n${config.appUrl}/cuenta\n` });
  }

  /** La retira quien la ofreció o la rechaza quien la recibe. */
  async cancelar(a: Acceso) {
    const { count } = await this.prisma.proceso.updateMany({ where: { id: a.proceso.id, relevoId: a.coordina ? { not: null } : a.yo.id }, data: { relevoId: null } });
    if (!count) throw new NotFoundException();
  }

  async aceptar(a: Acceso) {
    const correos = await this.prisma.$transaction(async (tx) => {
      const { relevoId, fase } = await this.bloquear(tx, a);
      if (relevoId !== a.yo.id) throw new NotFoundException();
      await this.comprobar(tx, { ...a, proceso: { ...a.proceso, fase } }, a.yo.id);
      const personas = await tx.participante.findMany({ where: { procesoId: a.proceso.id }, include: { _count: { select: { cuotas: true, necesariaEn: true } } } });
      const antes = personas.find((p) => p.rol === 'COORDINADOR')!;
      await tx.participante.update({ where: { id: antes.id }, data: { rol: antes._count.cuotas + antes._count.necesariaEn ? 'HEREDERO' : 'OBSERVADOR', coordinaDesde: null, version: { increment: 1 } } });
      await tx.participante.update({ where: { id: a.yo.id }, data: { rol: 'COORDINADOR', esArbitro: false, coordinaDesde: new Date(), version: { increment: 1 } } });
      await tx.proceso.update({ where: { id: a.proceso.id }, data: { relevoId: null, version: { increment: 1 } } });
      await registrar(tx, a.proceso.id, a.yo.id, 'COORDINACION_CAMBIADA', { participanteId: a.yo.id });
      return personas.flatMap((p) => (p.id !== a.yo.id && p.usuarioId && p.email ? [p.email] : []));
    });
    for (const para of correos)
      this.correo.enviar({ para, asunto: 'Cambio en la coordinación', texto: `Hola:\n\n${enCorreo(a.yo.nombre)} coordina ahora la herencia. No puede leer lo comunicado de forma reservada a la coordinación anterior.\n\n${config.appUrl}/procesos/${a.proceso.id}\n` });
  }
}
