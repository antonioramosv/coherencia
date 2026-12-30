import type { Contorno, Localizacion, Punto } from './tipos.js';

type Anillo = [number, number][];
export type Caja = [oeste: number, sur: number, este: number, norte: number];

const RADIO = 6_378_137;
const MARGEN = 0.35;
const LADO_MINIMO = 60;

/** Lee el contorno de la respuesta GML. Los puntos llegan como latitud y longitud. */
export function leerContorno(gml: string): Contorno | null {
  const poligonos: Anillo[][] = [];
  for (const [, parche] of gml.matchAll(/<gml:PolygonPatch>([\s\S]*?)<\/gml:PolygonPatch>/g)) {
    const anillos: Anillo[] = [];
    // El exterior va primero y después los huecos, como pide GeoJSON.
    for (const [, lista] of parche!.matchAll(/<gml:posList[^>]*>([^<]*)<\/gml:posList>/g)) {
      const n = lista!.trim().split(/\s+/).map(Number);
      const anillo: Anillo = [];
      for (let i = 0; i + 1 < n.length; i += 2) anillo.push([n[i + 1]!, n[i]!]);
      if (anillo.length >= 4 && anillo.flat().every(Number.isFinite)) anillos.push(anillo);
    }
    if (anillos.length > 0) poligonos.push(anillos);
  }
  return poligonos.length > 0 ? { type: 'MultiPolygon', coordinates: poligonos } : null;
}

/** Proyección web (EPSG:3857), la misma que usan los mapas de la app. */
function proyectar({ lat, lon }: Punto): [number, number] {
  const rad = Math.PI / 180;
  return [RADIO * lon * rad, RADIO * Math.log(Math.tan(Math.PI / 4 + (lat * rad) / 2))];
}

/** Encuadre con la parcela centrada, margen alrededor y la proporción de la imagen. */
export function encuadrar({ centro, contorno }: Localizacion, ancho: number, alto: number): Caja {
  const puntos = contorno
    ? contorno.coordinates.flat(2).map(([lon, lat]) => proyectar({ lat, lon }))
    : [proyectar(centro)];
  const xs = puntos.map((p) => p[0]);
  const ys = puntos.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const minimo = contorno ? LADO_MINIMO : LADO_MINIMO * 2;
  const alturaPorAncho = alto / ancho;
  const w = Math.max((x1 - x0) * (1 + 2 * MARGEN), ((y1 - y0) * (1 + 2 * MARGEN)) / alturaPorAncho, minimo);
  const h = w * alturaPorAncho;
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
  return [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
}

/** Plano con la parcela resaltada. El rótulo del Catastro ya viene dentro de la imagen. */
export function dibujarPlano(png: Uint8Array, contorno: Contorno | null, caja: Caja, ancho: number, alto: number): string {
  const [oeste, sur, este, norte] = caja;
  const camino = (contorno?.coordinates.flat() ?? [])
    .map((anillo) => {
      const puntos = anillo.map(([lon, lat]) => {
        const [x, y] = proyectar({ lat, lon });
        return `${(((x - oeste) / (este - oeste)) * ancho).toFixed(1)} ${(((norte - y) / (norte - sur)) * alto).toFixed(1)}`;
      });
      return `M${puntos.join('L')}Z`;
    })
    .join('');
  const imagen = Buffer.from(png).toString('base64');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="Plano de la parcela">` +
    `<image width="${ancho}" height="${alto}" href="data:image/png;base64,${imagen}"/>` +
    (camino && `<path d="${camino}" fill="#2f6f5e" fill-opacity=".25" fill-rule="evenodd" stroke="#2f6f5e" stroke-width="3"/>`) +
    `</svg>`
  );
}
