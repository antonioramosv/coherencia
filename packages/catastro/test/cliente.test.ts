import { expect, test } from 'vitest';
import { Catastro } from '../src/index.js';
import { leerRespuesta, simular } from './simulado.js';

const REF = '1341701VK4714A';
const bien = () => new Response(leerRespuesta('referencia-edificio.json'), { headers: { 'content-type': 'application/json' } });
const html = (status: number) => () => new Response('<html>No se puede procesar su petición</html>', { status, headers: { 'content-type': 'text/html' } });

/** Contesta con cada función por orden y repite la última. */
function enOrden(...respuestas: (() => Response | Promise<Response>)[]) {
  let i = 0;
  let reloj = 0;
  const { fetch, llamadas } = simular([['', () => respuestas[Math.min(i++, respuestas.length - 1)]!()]]);
  const catastro = new Catastro({ fetch, intervaloMs: 0, ahora: () => reloj });
  return { catastro, llamadas, avanzar: (ms: number) => (reloj += ms) };
}

test('se identifica y recuerda la respuesta durante un día', async () => {
  const { catastro, llamadas, avanzar } = enOrden(bien);
  await Promise.all([catastro.buscarPorReferencia(REF), catastro.buscarPorReferencia(REF)]);
  expect(llamadas).toHaveLength(1);
  expect(llamadas[0]!.agente).toBe('cliente-catastro/0.1');
  avanzar(25 * 60 * 60_000);
  await catastro.buscarPorReferencia(REF);
  expect(llamadas).toHaveLength(2);
});

test('reintenta una vez los fallos pasajeros', async () => {
  const caida = () => Promise.reject(new TypeError('fetch failed'));
  const uno = enOrden(caida, bien);
  await expect(uno.catastro.buscarPorReferencia(REF)).resolves.toMatchObject({ tipo: 'inmueble' });

  const siempre = enOrden(() => new Response('', { status: 503 }));
  await expect(siempre.catastro.buscarPorReferencia(REF)).rejects.toMatchObject({ codigo: 'no_disponible' });
  expect(siempre.llamadas).toHaveLength(2);
});

test.each([400, 403, 429, 200])('tras un rechazo en HTML con código %i, deja de llamar un rato', async (status) => {
  const { catastro, llamadas, avanzar } = enOrden(html(status), bien);
  await expect(catastro.buscarPorReferencia(REF)).rejects.toMatchObject({ codigo: 'no_disponible' });
  await expect(catastro.buscarPorReferencia(REF)).rejects.toMatchObject({ codigo: 'no_disponible' });
  expect(llamadas).toHaveLength(1);
  avanzar(11 * 60_000);
  await expect(catastro.buscarPorReferencia(REF)).resolves.toMatchObject({ tipo: 'inmueble' });
});

test('distingue el mantenimiento de una respuesta que ha cambiado, y no recuerda ninguna', async () => {
  const xml = () => new Response('<error/>', { headers: { 'content-type': 'text/xml' } });
  const raro = () => new Response('{"consulta_dnprcResult":{"bico":{}}}', { headers: { 'content-type': 'application/json' } });
  const { catastro } = enOrden(xml, raro, bien);
  await expect(catastro.buscarPorReferencia(REF)).rejects.toMatchObject({ codigo: 'no_disponible' });
  await expect(catastro.buscarPorReferencia(REF)).rejects.toMatchObject({ codigo: 'respuesta_inesperada' });
  await expect(catastro.buscarPorReferencia(REF)).resolves.toMatchObject({ tipo: 'inmueble' });
});

test('hace las llamadas de una en una y espaciadas', async () => {
  let activas = 0;
  const inicios: number[] = [];
  const { fetch } = simular([
    ['', async () => {
      inicios.push(performance.now());
      expect(++activas).toBe(1);
      await new Promise((r) => setTimeout(r, 5));
      activas--;
      return bien();
    }],
  ]);
  const catastro = new Catastro({ fetch, intervaloMs: 40 });
  await Promise.all(['1341701VK4714A', '3170603VK4737A', '40184A00800569'].map((r) => catastro.buscarPorReferencia(r)));
  expect(inicios[1]! - inicios[0]!).toBeGreaterThan(35);
  expect(inicios[2]! - inicios[1]!).toBeGreaterThan(35);
});

test('los errores no repiten lo que se ha consultado', async () => {
  const { catastro } = enOrden(() => Promise.reject(new TypeError('fetch failed')));
  const error = await catastro.buscarPorReferencia(REF).catch((e: Error) => e);
  expect((error as Error).message).not.toContain(REF);
});
