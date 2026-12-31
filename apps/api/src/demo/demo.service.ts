import { type CanActivate, type ExecutionContext, ForbiddenException, GoneException, HttpException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { type EntrarEnDemo, type EstadoDemo, PERSONAJES } from '@coherencia/comun';
import { usarEnlaceDemo } from '../acceso/demo.ts';
import { nombreDispositivo } from '../acceso/dispositivo.ts';
import { marcarDemo } from '../comun/contexto.ts';
import { LimiteService, redDe } from '../comun/limite.ts';
import type { Peticion } from '../comun/permisos.ts';
import { PrismaService } from '../comun/prisma.service.ts';
import { dentroDe, huella, nuevoSecreto } from '../comun/secretos.ts';
import { BorradoService } from '../cuenta/borrado.service.ts';
import type { Usuario } from '../generado/client.ts';
import { copiar, correoEnDemo, guardarCopia } from './plantilla.ts';
import { SIN_DEMO } from './sinDemo.ts';

const HORAS = 24;
/** Copias a la vez. Con ellas se ocupa un tercio del plan gratuito de la base de datos. */
const MAX_COPIAS = 300;
const COPIAS_POR_RED = 10;

/** Cada visita tiene su propia copia de la familia de demostración: lo que haga una no lo ve ninguna otra. */
@Injectable()
export class DemoService {
  private readonly log = new Logger('Demo');
  constructor(private readonly prisma: PrismaService, private readonly borrado: BorradoService, private readonly limites: LimiteService) {}

  private async vigente(u?: Usuario) {
    return u?.demoId ? this.prisma.demo.findFirst({ where: { id: u.demoId, caducaEn: { gt: new Date() } } }) : null;
  }

  async estado(u?: Usuario): Promise<EstadoDemo> {
    const demo = await this.vigente(u);
    return { personaje: (demo && PERSONAJES.find((p) => correoEnDemo(p, demo.id) === u!.email)) || null, caducaEn: demo?.caducaEn.toISOString() ?? null };
  }

  /** Quien ya está en una demo cambia de personaje dentro de ella. Devuelve el secreto de la sesión. */
  async entrar(req: Peticion, { token, personaje, nueva }: EntrarEnDemo): Promise<string> {
    const actual = await this.vigente(req.usuario);
    const demo = actual && !nueva ? actual : await this.crear(req.ip ?? '', actual ? { caducaEn: actual.caducaEn } : { token });
    if (actual && nueva) await this.borrar(actual.id);
    const usuario = await this.prisma.usuario.findUniqueOrThrow({ where: { email: correoEnDemo(personaje, demo.id) } });
    const secreto = nuevoSecreto();
    if (req.sesionId) await this.prisma.sesion.deleteMany({ where: { id: req.sesionId } });
    // Dura lo mismo que la copia y no se renueva
    await this.prisma.sesion.create({ data: { hash: huella(secreto), usuarioId: usuario.id, recordar: false, dispositivo: nombreDispositivo(req.headers['user-agent']), caducaEn: demo.caducaEn } });
    return secreto;
  }

  /** Restablecer no alarga la visita: así, anular un enlace la termina en 24 horas. */
  private async crear(ip: string, de: { caducaEn: Date } | { token?: string }) {
    if (!(await this.limites.cabe('demos', redDe(ip), COPIAS_POR_RED, 60))) throw new HttpException('Has abierto muchas demos seguidas. Prueba dentro de un rato.', 429);
    // Unas pocas cada vez, para no hacer esperar. La tarea diaria borra las que queden
    await this.limpiar(2);
    if ((await this.prisma.demo.count()) >= MAX_COPIAS) throw new ServiceUnavailableException({ statusCode: 503, codigo: 'DEMO_LLENA', message: 'Hay muchas visitas a la vez. Prueba dentro de un rato.' });
    return this.prisma.$transaction(async (tx) => {
      if (!('caducaEn' in de) && !(de.token && (await usarEnlaceDemo(tx, de.token)))) throw new GoneException('Este enlace ya no sirve.');
      const demo = await tx.demo.create({ data: { caducaEn: 'caducaEn' in de ? de.caducaEn : dentroDe(HORAS * 60) } });
      await guardarCopia(tx, demo.id, copiar(demo.id));
      return demo;
    }, { timeout: 30_000, maxWait: 10_000 });
  }

  /** Borra las caducadas y dice cuántas. */
  async limpiar(max = 1000) {
    await this.limites.limpiar();
    const viejas = await this.prisma.demo.findMany({ where: { caducaEn: { lt: new Date() } }, orderBy: { caducaEn: 'asc' }, take: max, select: { id: true } });
    let n = 0;
    for (const { id } of viejas) {
      try {
        await this.borrar(id);
        n++;
      } catch (e) {
        this.log.error(`No se pudo borrar una demo (${(e as Error).name})`);
      }
    }
    return n;
  }

  private async borrar(id: string) {
    await this.prisma.$transaction(async (tx) => {
      // Si otra petición la está borrando, se espera aquí y después no queda nada que hacer
      await tx.$queryRaw`SELECT id FROM demo WHERE id = ${id}::uuid FOR UPDATE`;
      const suyo = { usuario: { demoId: id } };
      for (const p of await tx.proceso.findMany({ where: { participantes: { some: suyo } }, select: { id: true } })) await this.borrado.borrarProceso(tx, p.id);
      await tx.usuario.deleteMany({ where: { demoId: id } });
      await tx.demo.deleteMany({ where: { id } });
    }, { timeout: 60_000, maxWait: 10_000 });
  }
}

/** Lo que no puede hacer un personaje de la demo: subir archivos y todo lo que necesita un correo de verdad. */
@Injectable()
export class DemoGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(c: ExecutionContext) {
    if (!c.switchToHttp().getRequest<Peticion>().usuario?.demoId) return true;
    marcarDemo();
    const no = (message: string) => { throw new ForbiddenException({ statusCode: 403, codigo: 'EN_DEMO', message }); };
    if (c.switchToHttp().getRequest<Peticion>().is('multipart/form-data')) no('En la demo no se pueden subir archivos.');
    if (this.reflector.getAllAndOverride<boolean>(SIN_DEMO, [c.getHandler(), c.getClass()])) no('No está disponible en la demo.');
    return true;
  }
}
