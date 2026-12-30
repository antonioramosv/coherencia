import { BadRequestException, Controller, Get, Header, Param, ServiceUnavailableException, StreamableFile } from '@nestjs/common';
import { config } from '../config.ts';

/**
 * Mapa base servido desde aquí. Así el navegador no cuenta a otros qué zona mira cada persona,
 * igual que las consultas al Catastro salen del servidor. Exige sesión, como todo lo demás.
 */
@Controller('mapa')
export class MapaController {
  private readonly recientes = new Map<string, Promise<Buffer>>();

  @Get(':z/:x/:y') @Header('Cache-Control', 'private, max-age=604800') @Header('Content-Type', 'image/jpeg')
  async tesela(@Param() p: Record<'z' | 'x' | 'y', string>) {
    const [z, x, y] = [p.z, p.x, p.y].map((n) => (/^\d{1,7}$/.test(n) ? Number(n) : NaN));
    if (!(z >= 0 && z <= 20 && x < 2 ** z && y < 2 ** z)) throw new BadRequestException();
    const clave = `${z}/${x}/${y}`;
    let t = this.recientes.get(clave);
    if (!t) {
      t = this.pedir(z, x, y);
      this.recientes.set(clave, t);
      if (this.recientes.size > 1000) this.recientes.delete(this.recientes.keys().next().value!);
      t.catch(() => this.recientes.delete(clave));
    }
    return new StreamableFile(await t);
  }

  private async pedir(z: number, x: number, y: number): Promise<Buffer> {
    const url = config.mapaUrl.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));
    const r = await fetch(url, { signal: AbortSignal.timeout(10_000) }).catch(() => null);
    if (!r?.ok || !r.headers.get('content-type')?.startsWith('image/')) throw new ServiceUnavailableException('El mapa no responde ahora mismo.');
    return Buffer.from(await r.arrayBuffer());
  }
}
