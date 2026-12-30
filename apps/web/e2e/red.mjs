// En el recorrido, el Catastro y el mapa responden con datos grabados: así no se les llama
import { readFileSync } from 'node:fs';

const DIR = new URL('../../../packages/catastro/test/respuestas/', import.meta.url);
const dar = (archivo, tipo) => new Response(readFileSync(new URL(archivo, DIR)), { headers: { 'content-type': tipo } });
const GRABADAS = [['Consulta_DNPRC', 'referencia-vivienda.json'], ['ObtenerCallejero', 'vias.json'], ['Consulta_DNPLOC', 'direccion-varios.json'], ['Consulta_CPMRC', 'centro.json'], ['wfsCP', 'contorno.xml']];
// Un GIF gris de un píxel
const TESELA = Buffer.from('R0lGODlhAQABAIAAAN3d1wAAACwAAAAAAQABAAACAkQBADs=', 'base64');
globalThis.fetch = async (u) => {
  const url = String(u);
  const g = GRABADAS.find(([parte]) => url.includes(parte));
  if (g) return dar(g[1], g[1].endsWith('xml') ? 'text/xml' : 'application/json');
  if (url.includes('ign.es')) return new Response(TESELA, { headers: { 'content-type': 'image/gif' } });
  throw new Error(`Llamada no prevista: ${url}`);
};
