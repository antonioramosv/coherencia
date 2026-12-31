import { applyDecorators, HttpCode, type Type } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import { type ZodDto, ZodSerializerDto } from 'nestjs-zod';

const ARGUMENTOS = '__routeArguments__', CON_PASSTHROUGH = '__responsePassthrough__', RES = '1:';

/** Sin `passthrough`, `@Res()` se salta el filtro de la respuesta y podría salir algo reservado. */
const exigirPassthrough: MethodDecorator = (destino, metodo) => {
  const argumentos = Reflect.getMetadata(ARGUMENTOS, destino.constructor, metodo) ?? {};
  if (Object.keys(argumentos).some((a) => a.startsWith(RES)) && Reflect.getMetadata(CON_PASSTHROUGH, destino.constructor, metodo) !== true)
    throw new Error(`${destino.constructor.name}.${String(metodo)}: @Res() necesita { passthrough: true }`);
};

/**
 * Lo mismo que `ZodResponse` de nestjs-zod: la respuesta se limita a su esquema. Aquel carga `@nestjs/swagger` de
 * una forma que Vercel no detecta al empaquetar, y la API no arrancaba.
 */
export const ZodResponse = ({ type, status }: { type: ZodDto | [ZodDto]; status?: number }) => {
  const salida = (d: ZodDto) => (d as unknown as { Output: Type }).Output;
  return applyDecorators(
    ...(status ? [HttpCode(status)] : []),
    ZodSerializerDto(type as ZodDto),
    ApiResponse({ status, type: Array.isArray(type) ? [salida(type[0])] : salida(type) }),
    exigirPassthrough,
  );
};
