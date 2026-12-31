import { type CanActivate, type ExecutionContext, HttpException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Cifrado } from '../cifrado/cifrado.ts';
import { config } from '../config.ts';
import type { Peticion } from './permisos.ts';
import { PrismaService } from './prisma.service.ts';

interface Limite {
  /** Las rutas con el mismo nombre comparten la cuenta. */
  que: string;
  max: number;
  minutos: number;
  mensaje?: string;
}
const LIMITE = 'limite';
/** Cuántas veces puede usar una ruta cada persona o, si es pública, cada red. */
export const Limitar = (que: string, max: number, minutos: number, mensaje?: string) => SetMetadata(LIMITE, { que, max, minutos, mensaje } satisfies Limite);

/** Componer un PDF, con sus fotos, cuesta. */
export const LimitarPdf = () => Limitar('pdf', 30, 10);

/** Lo que no tiene un límite propio. Nadie lo alcanza usando la app. */
const CAMBIOS: Limite = { que: 'cambios', max: 600, minutos: 10 };

/** En IPv6, quien ataca suele tener una red /64 entera: cuenta como una sola dirección. */
export const redDe = (ip: string) => {
  if (!ip.includes(':')) return ip;
  const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (v4) return v4[1];
  const [antes, despues = ''] = ip.split('::');
  const [a, d] = [antes.split(':').filter(Boolean), despues.split(':').filter(Boolean)];
  return [...a, ...(ip.includes('::') ? Array<string>(Math.max(0, 8 - a.length - d.length)).fill('0') : []), ...d].slice(0, 4).join(':');
};

/** Las cuentas están en la base de datos: valen aunque haya varios servidores o se reinicien. */
@Injectable()
export class LimiteService {
  constructor(private readonly prisma: PrismaService, private readonly cifrado: Cifrado) {}

  /** Cuenta un uso y dice si todavía cabía. */
  async cabe(que: string, quien: string, max: number, minutos: number): Promise<boolean> {
    // Ni la dirección ni la persona se guardan: solo una huella con clave
    const clave = this.cifrado.huella(`${que}:${quien}`);
    const [{ n }] = await this.prisma.$queryRaw<{ n: number }[]>`
      INSERT INTO limite (clave, n, hasta) VALUES (${clave}, 1, now() + ${minutos}::int * interval '1 minute')
      ON CONFLICT (clave) DO UPDATE SET
        n = CASE WHEN limite.hasta < now() THEN 1 ELSE limite.n + 1 END,
        hasta = CASE WHEN limite.hasta < now() THEN excluded.hasta ELSE limite.hasta END
      RETURNING n`;
    return n <= max;
  }

  async limpiar() {
    await this.prisma.limite.deleteMany({ where: { hasta: { lt: new Date() } } });
  }
}

/** Va después de los de sesión y proceso: quien no puede entrar no gasta la cuenta de nadie. */
@Injectable()
export class LimiteGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly limites: LimiteService) {}

  async canActivate(c: ExecutionContext) {
    const req = c.switchToHttp().getRequest<Peticion>();
    const l = this.reflector.getAllAndOverride<Limite | undefined>(LIMITE, [c.getHandler(), c.getClass()]) ?? (req.method === 'GET' ? null : CAMBIOS);
    if (!l) return true;
    if (!(await this.limites.cabe(l.que, l.que === 'acceso' || !req.usuario ? redDe(req.ip ?? '') : req.usuario.id, l.max, l.minutos)))
      throw new HttpException(l.mensaje ?? 'Demasiados intentos seguidos. Prueba dentro de un rato.', 429);
    // Las visitas de la demo comparten las consultas al Catastro, que bloquea a quien le pide demasiado
    if (config.esDemo && l.que === 'catastro' && !(await this.limites.cabe('catastro', 'demo', 200, 24 * 60)))
      throw new HttpException('La demo ha llegado al máximo de búsquedas de hoy. Puedes rellenar los datos a mano.', 429);
    return true;
  }
}
