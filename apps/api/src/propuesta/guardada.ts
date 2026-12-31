import type { Entrada, Resultado } from '@coherencia/motor';
import type { Tx } from '../comun/prisma.service.ts';
import type { Prisma, Propuesta } from '../generado/client.ts';
import type { Foto } from '../procesos/foto.ts';
import type { Guardada } from './vista.ts';

export const json = (x: unknown) => JSON.parse(JSON.stringify(x)) as Prisma.InputJsonValue;

export const leerGuardada = async (tx: Tx, p: Propuesta, foto: Foto): Promise<Guardada> => {
  const [fotos, orden] = await Promise.all([
    tx.adjunto.findMany({ where: { bienId: { in: foto.bienes.map((b) => b.id) }, tipo: 'FOTO', paraTodos: true }, orderBy: { creadoEn: 'desc' }, select: { id: true, bienId: true } }),
    tx.participante.findMany({ where: { procesoId: p.procesoId }, orderBy: [{ creadoEn: 'asc' }, { id: 'asc' }], select: { id: true } }),
  ]);
  return {
    orden: orden.map((x) => x.id), entrada: p.entrada as unknown as Entrada, resultado: p.resultado as unknown as Resultado, foto,
    motivosDestino: p.motivosDestino as Record<string, string>, portadas: new Map(fotos.map((f) => [f.bienId!, f.id])),
  };
};

export const siguienteNumero = async (tx: Tx, procesoId: string) => ((await tx.propuesta.aggregate({ where: { procesoId }, _max: { numero: true } }))._max.numero ?? 0) + 1;
