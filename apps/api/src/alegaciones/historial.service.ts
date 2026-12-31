import { Injectable } from '@nestjs/common';
import { documentoHistorial } from '@coherencia/documento';
import type { Acceso } from '../comun/permisos.ts';
import { AlegacionesService } from './alegaciones.service.ts';

@Injectable()
export class HistorialService {
  constructor(private readonly alegaciones: AlegacionesService) {}

  /** Lo mismo que ve en pantalla quien lo pide, ni más ni menos. */
  async pdf(a: Acceso): Promise<Uint8Array> {
    return documentoHistorial({ proceso: a.proceso.nombre, para: a.yo.nombre, generadoEl: new Date().toISOString(), alegaciones: await this.alegaciones.lista(a) });
  }
}
