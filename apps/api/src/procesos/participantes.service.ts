import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { type CambiarParticipante, type CrearParticipante, FASES_ABIERTAS } from '@coherencia/comun';
import { Correo } from '../comun/correo.ts';
import { enCorreo } from '../comun/plantilla.ts';
import { cambioSimultaneo, conflicto } from '../comun/errores.ts';
import { comprobarTope } from '../comun/topes.ts';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService, type Tx } from '../comun/prisma.service.ts';
import { dentroDe, huella, nuevoSecreto } from '../comun/secretos.ts';
import { config } from '../config.ts';
import { registrar } from './eventos.ts';
import { FasesService } from './fases.service.ts';

const DIAS_INVITACION = 14;
const CON_INVITACION = [...FASES_ABIERTAS, 'PAUSADO'] as const;

@Injectable()
export class ParticipantesService {
  constructor(private readonly prisma: PrismaService, private readonly fases: FasesService, private readonly correo: Correo) {}

  private async buscar(tx: Tx, a: Acceso, id: string) {
    const p = await tx.participante.findFirst({ where: { id, procesoId: a.proceso.id } });
    if (!p) throw new NotFoundException();
    return p;
  }

  private revocar(tx: Tx, participanteId: string) {
    return tx.invitacion.updateMany({ where: { participanteId, aceptadaEn: null, revocadaEn: null }, data: { revocadaEn: new Date() } });
  }

  async crear(a: Acceso, d: CrearParticipante) {
    return this.prisma.$transaction(async (tx) => {
      // Un representante puede hacer falta después, si el primero tiene intereses propios
      await this.fases.exigir(tx, a.proceso.id, 'BORRADOR', ...(d.rol === 'REPRESENTANTE' ? ['INVENTARIO' as const] : []));
      if (d.representaAId && !(await tx.participante.count({ where: { id: d.representaAId, procesoId: a.proceso.id, rol: 'HEREDERO' } })))
        throw new BadRequestException('Solo se puede representar a un heredero de este proceso');
      // Quien representa lee y decide sus preferencias: nadie puede ponerle un representante a quien entra por su cuenta
      if (d.representaAId && (await tx.participante.count({ where: { id: d.representaAId, OR: [{ usuarioId: { not: null } }, { email: { not: null } }] } })))
        throw conflicto('ENTRA_POR_SU_CUENTA', 'Esa persona tiene su propio acceso y decide por sí misma. Si necesita un representante, quita antes su correo.');
      await comprobarTope('participantes', tx.participante.count({ where: { procesoId: a.proceso.id } }));
      const { id } = await tx.participante.create({ data: { ...d, procesoId: a.proceso.id } });
      await registrar(tx, a.proceso.id, a.yo.id, 'PARTICIPANTE_CREADO', { participanteId: id });
      return { id };
    });
  }

  async cambiar(a: Acceso, id: string, { version, email, ...d }: CambiarParticipante) {
    await this.prisma.$transaction(async (tx) => {
      const p = await this.buscar(tx, a, id);
      // Quien no tiene acceso puede necesitar otro correo en cualquier momento, por ejemplo tras eliminar su cuenta
      const soloCorreo = (Object.keys(d) as (keyof typeof d)[]).every((k) => d[k] === undefined || d[k] === p[k]);
      await this.fases.exigir(tx, a.proceso.id, 'BORRADOR', ...(soloCorreo ? CON_INVITACION : []));
      const cambiaCorreo = email !== undefined && (email ?? null) !== p.email;
      if (cambiaCorreo && p.usuarioId) throw conflicto('YA_ACEPTADA', 'Ya ha entrado con su correo, así que no se puede cambiar.');
      if (cambiaCorreo && email && (await tx.participante.count({ where: { representaAId: id } }))) throw conflicto('TIENE_REPRESENTANTE', 'La representa otra persona, que es quien entra en su nombre.');
      if (d.esArbitro && p.rol !== 'OBSERVADOR') throw new BadRequestException('Solo un observador puede ser árbitro');
      if (d.interesPropio && p.rol !== 'REPRESENTANTE') throw new BadRequestException('Solo se indica de quien representa a alguien');
      const { count } = await tx.participante.updateMany({
        where: { id, version },
        data: { ...d, ...(cambiaCorreo ? { email, estadoInvitacion: 'SIN_INVITAR' } : {}), version: { increment: 1 } },
      });
      if (!count) throw cambioSimultaneo();
      if (cambiaCorreo) await this.revocar(tx, id);
      await registrar(tx, a.proceso.id, a.yo.id, 'PARTICIPANTE_CAMBIADO', { participanteId: id });
    });
  }

  async eliminar(a: Acceso, id: string) {
    await this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'BORRADOR');
      const p = await this.buscar(tx, a, id);
      if (p.rol === 'COORDINADOR') throw conflicto('COORDINA', 'Quien coordina no se puede eliminar.');
      if (await tx.participante.count({ where: { representaAId: id } })) throw conflicto('TIENE_REPRESENTANTE', 'Elimina antes a quien lo representa.');
      if (await tx.condicion.count({ where: { participanteId: id } })) throw conflicto('TIENE_CONDICION', 'Una condición del testamento o una donación habla de esta persona. Elimínala antes.');
      // Cambian las cuotas: quien las estuviera editando debe enterarse
      await tx.herencia.updateMany({ where: { OR: [{ cuotas: { some: { participanteId: id } } }, { necesarias: { some: { participanteId: id } } }] }, data: { version: { increment: 1 } } });
      await tx.cuota.deleteMany({ where: { participanteId: id } });
      await tx.participante.delete({ where: { id } });
      await registrar(tx, a.proceso.id, a.yo.id, 'PARTICIPANTE_ELIMINADO', { participanteId: id });
    });
  }

  async invitar(a: Acceso, id: string) {
    const secreto = nuevoSecreto();
    const email = await this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'BORRADOR', ...CON_INVITACION);
      const p = await this.buscar(tx, a, id);
      if (p.usuarioId) throw conflicto('YA_ACEPTADA', 'Ya ha aceptado la invitación.');
      if (!p.email) throw conflicto('SIN_CORREO', 'Añade antes su correo.');
      const hace1min = await tx.invitacion.count({ where: { participanteId: id, creadoEn: { gt: dentroDe(-1) } } });
      if (hace1min) throw conflicto('RECIEN_ENVIADA', 'La invitación se acaba de enviar. Espera un minuto.');
      await this.revocar(tx, id);
      await tx.invitacion.create({ data: { participanteId: id, email: p.email, hash: huella(secreto), caducaEn: dentroDe(DIAS_INVITACION * 24 * 60) } });
      await tx.participante.update({ where: { id }, data: { estadoInvitacion: 'ENVIADA', version: { increment: 1 } } });
      await registrar(tx, a.proceso.id, a.yo.id, 'INVITACION_ENVIADA', { participanteId: id });
      return p.email;
    });
    this.correo.enviar({
      para: email,
      asunto: 'Te han invitado a Coherencia', boton: 'Abrir la invitación',
      texto: `Hola:\n\n${enCorreo(a.yo.nombre)} te invita a participar en un reparto familiar con Coherencia.\n\n${config.appUrl}/invitacion#${secreto}\n\nCaduca en ${DIAS_INVITACION} días. Si no conoces a esta persona, puedes ignorar este mensaje.\n\n${enCorreo(a.yo.nombre)} nos ha dado tu nombre y tu correo. Cómo los usamos: ${config.appUrl}/privacidad`,
    });
  }

  async revocarInvitacion(a: Acceso, id: string) {
    await this.prisma.$transaction(async (tx) => {
      const p = await this.buscar(tx, a, id);
      if (p.usuarioId) throw conflicto('YA_ACEPTADA', 'Ya ha aceptado la invitación.');
      if (!(await this.revocar(tx, id)).count) return;
      await tx.participante.update({ where: { id }, data: { estadoInvitacion: 'SIN_INVITAR', version: { increment: 1 } } });
      await registrar(tx, a.proceso.id, a.yo.id, 'INVITACION_REVOCADA', { participanteId: id });
    });
  }
}
