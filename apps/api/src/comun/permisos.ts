import {
  type CanActivate, createParamDecorator, type ExecutionContext, ForbiddenException, Injectable, NotFoundException, SetMetadata, UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Rol } from '@coherencia/comun';
import type { CookieOptions, Request, Response } from 'express';
import type { Participante, Proceso, Usuario } from '../generado/client.ts';
import { PrismaService } from './prisma.service.ts';
import { config } from '../config.ts';
import { dentroDe, huella } from './secretos.ts';

/** Con ese prefijo, el navegador rechaza la cookie si no es segura o la pone otro subdominio. */
export const nombreCookie = () => (config.cookieSegura ? '__Host-sesion' : 'sesion');
/** Días sin usarla tras los que se cierra una sesión recordada. Cada uso vuelve a contar. */
const DIAS_SIN_USO = 90;
const HORAS_COMPARTIDO = 12;
export const caducidad = (recordar: boolean) => dentroDe(60 * (recordar ? DIAS_SIN_USO * 24 : HORAS_COMPARTIDO));
export const cookieSesion = (): CookieOptions => ({ httpOnly: true, sameSite: 'lax', secure: config.cookieSegura, path: '/' });
/** Sin caducidad, el navegador la olvida al cerrarse. */
export const ponerCookie = (res: Response, secreto: string, recordar: boolean) =>
  res.cookie(nombreCookie(), secreto, { ...cookieSesion(), ...(recordar ? { maxAge: DIAS_SIN_USO * 86_400_000 } : {}) });

export interface Acceso {
  proceso: Proceso;
  yo: Participante;
  coordina: boolean;
  /** false si el proceso está en borrador y quien pregunta no lo coordina. */
  abierto: boolean;
}
export interface Peticion extends Request {
  usuario?: Usuario;
  sesionId?: string;
  adminHasta?: Date | null;
  acceso?: Acceso;
}

const PUBLICO = 'publico';
const PERMITIDOS = 'permitidos';
const EN_BORRADOR = 'enBorrador';
/** No exige sesión. */
export const Publico = () => SetMetadata(PUBLICO, true);
/** Quién puede usar una ruta de un proceso. Sin esto: leer, cualquiera que participe; cambiar, solo quien coordina. */
export const Permitir = (...roles: Rol[]) => SetMetadata(PERMITIDOS, roles);
/** Quien participa con voz: todos menos quien observa. */
export const ConVoz = () => Permitir('COORDINADOR', 'HEREDERO', 'REPRESENTANTE');
/** La ruta responde también a quien participa en un borrador ajeno, y filtra ella misma el contenido. */
export const VisibleEnBorrador = () => SetMetadata(EN_BORRADOR, true);

export const UsuarioActual = createParamDecorator((_: unknown, c: ExecutionContext) => c.switchToHttp().getRequest<Peticion>().usuario!);
export const AccesoActual = createParamDecorator((_: unknown, c: ExecutionContext) => c.switchToHttp().getRequest<Peticion>().acceso!);

@Injectable()
export class SesionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly prisma: PrismaService) {}

  async canActivate(c: ExecutionContext) {
    const req = c.switchToHttp().getRequest<Peticion>();
    const cookie: unknown = req.cookies?.[nombreCookie()];
    if (typeof cookie === 'string') {
      const s = await this.prisma.sesion.findUnique({ where: { hash: huella(cookie) }, include: { usuario: true } });
      if (s && s.caducaEn > new Date() && !s.usuario.suspendidaEn) {
        req.usuario = s.usuario;
        req.sesionId = s.id;
        req.adminHasta = s.adminHasta;
        // Como mucho una escritura por hora y sesión
        if (s.usadaEn < dentroDe(-60)) {
          await this.prisma.sesion.updateMany({ where: { id: s.id }, data: { usadaEn: new Date(), ...(s.recordar ? { caducaEn: caducidad(true) } : {}) } });
          if (s.recordar) ponerCookie(c.switchToHttp().getResponse<Response>(), cookie, true);
        }
      }
    }
    if (req.usuario || this.reflector.getAllAndOverride<boolean>(PUBLICO, [c.getHandler(), c.getClass()])) return true;
    throw new UnauthorizedException('Hace falta iniciar sesión');
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Protege toda ruta con `:procesoId`, sin que cada controlador tenga que pedirlo.
 * Quien no participa recibe 404, igual que si el proceso no existiera.
 */
@Injectable()
export class ProcesoGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly prisma: PrismaService) {}

  async canActivate(c: ExecutionContext) {
    const req = c.switchToHttp().getRequest<Peticion>();
    if (!('procesoId' in req.params)) return true;
    // Un identificador mal formado, de este o de lo que cuelga de él, no existe
    if (!Object.values(req.params).every((v) => typeof v === 'string' && UUID.test(v))) throw new NotFoundException();
    const encontrado =
      req.usuario &&
      (await this.prisma.participante.findUnique({
        where: { procesoId_usuarioId: { procesoId: req.params.procesoId as string, usuarioId: req.usuario.id } },
        include: { proceso: true },
      }));
    if (!encontrado) throw new NotFoundException();
    const { proceso, ...yo } = encontrado;
    const coordina = yo.rol === 'COORDINADOR';
    const abierto = coordina || proceso.fase !== 'BORRADOR';
    req.acceso = { proceso, yo, coordina, abierto };

    const donde = [c.getHandler(), c.getClass()];
    if (!abierto && !this.reflector.getAllAndOverride<boolean>(EN_BORRADOR, donde))
      throw new ForbiddenException('Todavía se está preparando');
    const permitidos = this.reflector.getAllAndOverride<Rol[]>(PERMITIDOS, donde) ?? (req.method === 'GET' ? null : ['COORDINADOR']);
    if (permitidos && !permitidos.includes(yo.rol)) throw new ForbiddenException('No puedes hacer este cambio');
    return true;
  }
}
