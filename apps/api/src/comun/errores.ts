import { type ArgumentsHost, Catch, ConflictException } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Prisma } from '../generado/client.ts';

export const cambioSimultaneo = () =>
  new ConflictException({ statusCode: 409, codigo: 'CAMBIO_SIMULTANEO', message: 'Alguien lo ha cambiado mientras tanto. Revisa los datos nuevos.' });
export const conflicto = (codigo: string, message: string) => new ConflictException({ statusCode: 409, codigo, message });

@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaFilter extends BaseExceptionFilter {
  override catch(e: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    super.catch(e.code === 'P2002' ? conflicto('YA_EXISTE', 'Ya existe') : e, host);
  }
}
