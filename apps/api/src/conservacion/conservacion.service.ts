import { Injectable, Logger } from '@nestjs/common';
import type { CambiarConservacion } from '@coherencia/comun';
import { Correo } from '../comun/correo.ts';
import { cambioSimultaneo } from '../comun/errores.ts';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService } from '../comun/prisma.service.ts';
import { config } from '../config.ts';
import { BorradoService } from '../cuenta/borrado.service.ts';
import { registrar } from '../procesos/eventos.ts';
import { fechaDeBorrado, queToca } from './plazos.ts';

const fecha = (f: Date) => new Intl.DateTimeFormat('es-ES', { dateStyle: 'long', timeZone: 'Europe/Madrid' }).format(f);

/** Cuánto se guarda un expediente cerrado, los avisos antes de borrarlo y el borrado. */
@Injectable()
export class ConservacionService {
  private readonly log = new Logger('Conservacion');
  constructor(private readonly prisma: PrismaService, private readonly borrado: BorradoService, private readonly correo: Correo) {}

  /** Se puede cambiar en cualquier fase, también después del cierre. Los avisos vuelven a empezar. */
  async cambiar(a: Acceso, { version, meses }: CambiarConservacion) {
    await this.prisma.$transaction(async (tx) => {
      const p = await tx.proceso.findUniqueOrThrow({ where: { id: a.proceso.id } });
      const borrarEl = p.cerradoEn ? fechaDeBorrado(p.cerradoEn, meses, new Date()) : null;
      const { count } = await tx.proceso.updateMany({ where: { id: p.id, version }, data: { conservarMeses: meses, borrarEl, avisosBorrado: 0, version: { increment: 1 } } });
      if (!count) throw cambioSimultaneo();
      await registrar(tx, p.id, a.yo.id, 'CONSERVACION_CAMBIADA');
    });
  }

  private async direcciones(procesoId: string) {
    const ps = await this.prisma.participante.findMany({ where: { procesoId, usuarioId: { not: null }, email: { not: null } }, select: { email: true } });
    return [...new Set(ps.map((p) => p.email!))];
  }
  private async escribir(emails: string[], asunto: string, texto: string) {
    const r = await Promise.all(emails.map((para) => this.correo.entregado({ para, asunto, texto: `Hola:\n\n${texto}\n` })));
    return !emails.length || r.some(Boolean);
  }

  /** Una vez al día. Repetirla el mismo día no repite avisos. */
  async revisar(ahora = new Date()) {
    const candidatos = await this.prisma.proceso.findMany({ where: { fase: 'CERRADO', borrarEl: { not: null } }, select: { id: true } });
    let [avisados, borrados] = [0, 0];
    for (const { id } of candidatos) {
      try {
        const r = await this.revisarUno(id, ahora);
        if (r === 'AVISADO') avisados++;
        if (r === 'BORRADO') borrados++;
      } catch (e) {
        // Un expediente que falla no impide revisar los demás. Sin el mensaje, que puede llevar datos
        this.log.error(`No se pudo revisar un expediente (${(e as Error).name})`);
      }
    }
    return { avisados, borrados };
  }

  private async revisarUno(id: string, ahora: Date) {
    const p = await this.prisma.proceso.findUnique({ where: { id } });
    if (!p?.borrarEl) return null;
    const toca = queToca(p.borrarEl, p.avisosBorrado, ahora);
    if (toca.tipo === 'NADA') return null;
    const emails = await this.direcciones(id);
    if (toca.tipo === 'AVISAR') {
      const ok = await this.escribir(emails, `Un reparto se eliminará el ${fecha(toca.borrarEl)}`,
        `Un reparto en el que participas está cerrado y se eliminará el ${fecha(toca.borrarEl)}, con sus fotos, documentos y mensajes. Después no se podrá recuperar.\n\nDescarga antes lo que quieras guardar. Quien coordina puede ampliar el plazo.\n\n${config.appUrl}/procesos/${id}`);
      // Si no ha salido ningún correo, se vuelve a intentar mañana
      if (!ok) return null;
      await this.prisma.proceso.updateMany({ where: { id, version: p.version, avisosBorrado: p.avisosBorrado }, data: { avisosBorrado: p.avisosBorrado + 1, borrarEl: toca.borrarEl } });
      return 'AVISADO';
    }
    const claves = await this.prisma.$transaction(async (tx) => {
      // Alguien puede haber ampliado el plazo entretanto
      const [sigue] = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM proceso WHERE id = ${id}::uuid AND version = ${p.version} AND fase = 'CERRADO' AND borrar_el <= ${ahora} FOR UPDATE`;
      return sigue ? this.borrado.borrarProceso(tx, id) : null;
    }, { timeout: 30_000 });
    if (!claves) return null;
    await this.borrado.quitarArchivos(claves);
    await this.escribir(emails, 'Un reparto se ha eliminado', 'Se ha eliminado un reparto cerrado en el que participabas, como te avisamos. Tu cuenta sigue abierta.');
    return 'BORRADO';
  }
}
