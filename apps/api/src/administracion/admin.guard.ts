import { type CanActivate, type ExecutionContext, ForbiddenException, Injectable, NotFoundException, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Peticion } from '../comun/permisos.ts';
import { administra } from '../config.ts';

const SIN_CONFIRMAR = 'sinConfirmar';
/** Solo para el propio paso de confirmar desde el correo. */
export const SinConfirmar = () => SetMetadata(SIN_CONFIRMAR, true);

/**
 * Protege toda ruta que empiece por /api/admin, sin que cada una tenga que pedirlo.
 * A quien no administra se le responde como si no existiera. A quien administra se le pide además
 * haber confirmado hace poco desde su correo: una sesión olvidada en un dispositivo no basta.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(c: ExecutionContext) {
    const req = c.switchToHttp().getRequest<Peticion>();
    // Por la ruta declarada, no por lo escrito en la dirección: Express no distingue mayúsculas
    if (!/^\/api\/admin(\/|$)/.test((req.route as { path: string }).path)) return true;
    if (!req.usuario || !administra(req.usuario.email)) throw new NotFoundException();
    if (this.reflector.getAllAndOverride<boolean>(SIN_CONFIRMAR, [c.getHandler(), c.getClass()])) return true;
    if (!req.adminHasta || req.adminHasta <= new Date())
      throw new ForbiddenException({ statusCode: 403, codigo: 'CONFIRMAR', message: 'Confirma desde tu correo que eres tú.' });
    return true;
  }
}
