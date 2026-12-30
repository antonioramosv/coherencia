import * as c from '@coherencia/comun';
import { createZodDto } from 'nestjs-zod';

export class PedirEnlaceDto extends createZodDto(c.PedirEnlace) {}
export class ConTokenDto extends createZodDto(c.ConToken) {}
export class CambiarPerfilDto extends createZodDto(c.CambiarPerfil) {}
export class CrearProcesoDto extends createZodDto(c.CrearProceso) {}
export class CambiarProcesoDto extends createZodDto(c.CambiarProceso) {}
export class CrearHerenciaDto extends createZodDto(c.CrearHerencia) {}
export class CambiarHerenciaDto extends createZodDto(c.CambiarHerencia) {}
export class CambiarCuotasDto extends createZodDto(c.CambiarCuotas) {}
export class CrearParticipanteDto extends createZodDto(c.CrearParticipante) {}
export class CambiarParticipanteDto extends createZodDto(c.CambiarParticipante) {}
export class YoDto extends createZodDto(c.Yo) {}
export class ResumenProcesoDto extends createZodDto(c.ResumenProceso) {}
export class DetalleProcesoDto extends createZodDto(c.DetalleProceso) {}
export class EventoDto extends createZodDto(c.Evento) {}
