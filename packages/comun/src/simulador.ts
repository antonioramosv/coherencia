import { z } from 'zod';
import { CATEGORIAS } from './patrimonio.js';

const id = z.uuid();
const importes = z.array(z.number().int());
const puestos = z.array(z.array(z.number().int()));

/**
 * Lo necesario para simular un reparto en el navegador. Sale solo del inventario, las cuotas y las condiciones,
 * que ya puede ver quien pregunta. La simulación no se envía ni se guarda.
 */
export const Simulador = z.object({
  /** `BaseSimulacion` del motor. Los importes van por herencia, solo de las que ve quien pregunta. */
  base: z.object({
    personas: z.array(z.object({ id, parteCent: importes })),
    dineroCent: importes,
    bloques: puestos,
    clases: puestos,
    unidades: z.array(z.object({ id, bienesIds: z.array(id), valorCent: importes, candidatos: z.array(id), asignada: z.boolean(), noVender: z.boolean() })),
  }),
  bienes: z.array(z.object({
    id,
    nombre: z.string(),
    categoria: z.enum(CATEGORIAS),
    fotoId: id.nullable(),
    /** Todavía no se conoce su valor: cuenta como cero. */
    sinValor: z.boolean(),
  })),
  /** No se reparten: van además de la parte de alguien, se venden o se donan. */
  fuera: z.array(z.object({ bienId: id, destino: z.enum(['APARTE', 'VENDER', 'DONAR']), participanteId: id.nullable() })),
});
export type Simulador = z.infer<typeof Simulador>;
