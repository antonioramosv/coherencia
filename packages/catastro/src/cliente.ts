import { setTimeout as pausa } from 'node:timers/promises';
import { ErrorCatastro } from './errores.js';

export interface OpcionesCliente {
  /** Cliente HTTP. Por defecto, el de Node. */
  fetch?: typeof fetch;
  /** Nombre con el que la app se presenta al Catastro. No debe llevar datos personales. */
  identificacion?: string;
  tiempoMaximoMs?: number;
  /** Espera mínima entre el inicio de dos llamadas. */
  intervaloMs?: number;
  /** Tiempo sin llamar si el Catastro rechaza una petición. */
  pausaTrasRechazoMs?: number;
  /** Cuánto se recuerda una respuesta de texto. */
  cacheMs?: number;
  ahora?: () => number;
}

interface Respuesta {
  tipo: string;
  bytes: Uint8Array;
}

const MAX_CACHE = 500;
const NO_DISPONIBLE = 'El Catastro no responde ahora mismo. Puedes seguir a mano y completarlo más tarde.';

/**
 * Llamadas al Catastro de una en una. Sus condiciones de uso avisan de bloqueos de unos 10 días
 * a la IP que hace demasiadas, así que se espacian, se recuerdan y se paran si hay un rechazo.
 */
export class Cliente {
  readonly #fetch: typeof fetch;
  readonly #identificacion: string;
  readonly #tiempoMaximoMs: number;
  readonly #intervaloMs: number;
  readonly #pausaMs: number;
  readonly #cacheMs: number;
  readonly ahora: () => number;
  readonly #cache = new Map<string, { caduca: number; texto: Promise<string> }>();
  #cola: Promise<unknown> = Promise.resolve();
  #ultima = -Infinity;
  #paradoHasta = -Infinity;

  constructor(o: OpcionesCliente = {}) {
    this.#fetch = o.fetch ?? fetch;
    this.#identificacion = o.identificacion ?? 'cliente-catastro/0.1';
    this.#tiempoMaximoMs = o.tiempoMaximoMs ?? 15_000;
    this.#intervaloMs = o.intervaloMs ?? 300;
    this.#pausaMs = o.pausaTrasRechazoMs ?? 10 * 60_000;
    this.#cacheMs = o.cacheMs ?? 24 * 60 * 60_000;
    this.ahora = o.ahora ?? Date.now;
  }

  /** Texto de una respuesta JSON o XML, con memoria. Los fallos no se recuerdan. */
  texto(url: string, formato: 'json' | 'xml'): Promise<string> {
    const guardada = this.#cache.get(url);
    if (guardada && guardada.caduca > this.ahora()) return guardada.texto;
    const texto = this.pedir(url).then(({ tipo, bytes }) => {
      // En mantenimiento, el Catastro contesta XML donde se esperaba JSON.
      if (!tipo.includes(formato)) throw new ErrorCatastro('no_disponible', NO_DISPONIBLE);
      return new TextDecoder().decode(bytes);
    });
    this.#cache.delete(url);
    this.#cache.set(url, { caduca: this.ahora() + this.#cacheMs, texto });
    if (this.#cache.size > MAX_CACHE) this.#cache.delete(this.#cache.keys().next().value!);
    texto.catch(() => this.olvidar(url));
    return texto;
  }

  olvidar(url: string): void {
    this.#cache.delete(url);
  }

  pedir(url: string): Promise<Respuesta> {
    const turno = this.#cola.then(() => this.#conReintento(url));
    this.#cola = turno.catch(() => undefined);
    return turno;
  }

  async #conReintento(url: string): Promise<Respuesta> {
    try {
      return await this.#llamar(url);
    } catch (error) {
      if (error instanceof ErrorCatastro) throw error;
    }
    try {
      return await this.#llamar(url);
    } catch (error) {
      if (error instanceof ErrorCatastro) throw error;
      throw new ErrorCatastro('no_disponible', NO_DISPONIBLE, { cause: error });
    }
  }

  async #llamar(url: string): Promise<Respuesta> {
    if (this.ahora() < this.#paradoHasta) throw new ErrorCatastro('no_disponible', NO_DISPONIBLE);
    const espera = this.#ultima + this.#intervaloMs - this.ahora();
    if (espera > 0) await pausa(espera);
    this.#ultima = this.ahora();

    const r = await this.#fetch(url, {
      headers: { 'user-agent': this.#identificacion },
      signal: AbortSignal.timeout(this.#tiempoMaximoMs),
    });
    const bytes = new Uint8Array(await r.arrayBuffer());
    const tipo = (r.headers.get('content-type') ?? '').toLowerCase();
    if (r.status >= 500) throw new Error(`HTTP ${r.status}`);
    // Un rechazo llega como página HTML, a veces con código 200.
    if (!r.ok || tipo.includes('html')) {
      this.#paradoHasta = this.ahora() + this.#pausaMs;
      throw new ErrorCatastro('no_disponible', NO_DISPONIBLE);
    }
    return { tipo, bytes };
  }
}
