import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { buffer } from 'node:stream/consumers';
import { afterAll, expect, it } from 'vitest';
import { Cifrado } from '../src/cifrado/cifrado.ts';
import { AlmacenS3 } from '../src/patrimonio/almacen.ts';
import { arrancar } from './ayuda.ts';

const guardado = new Map<string, Buffer>();
const firmas: (string | undefined)[] = [];
const s3 = createServer((req, res) => void (async () => {
  firmas.push(req.headers.authorization);
  if (req.method === 'PUT') guardado.set(req.url!, await buffer(req));
  if (req.method === 'DELETE') guardado.delete(req.url!);
  const datos = guardado.get(req.url!);
  res.writeHead(req.method === 'GET' ? (datos ? 200 : 404) : 200).end(req.method === 'GET' ? datos : undefined);
})());
afterAll(() => s3.close());

it('en el almacén publicado los archivos van firmados y cifrados, y las fotos de la demo no lo tocan', async () => {
  await new Promise<void>((r) => s3.listen(0, r));
  Object.assign(process.env, { AWS_ENDPOINT_URL_S3: `http://localhost:${(s3.address() as AddressInfo).port}/`, AWS_ACCESS_KEY_ID: 'id', AWS_SECRET_ACCESS_KEY: 'secreto', AWS_REGION: 'eu-central-1' });
  const e = await arrancar();
  const almacen = new AlmacenS3(e.app.get(Cifrado));
  const clave = await almacen.guardar(Buffer.from('escritura de la casa'));
  expect([...guardado.keys()]).toEqual([`/archivos/${clave}`]);
  expect(guardado.get(`/archivos/${clave}`)!.toString('latin1')).not.toContain('escritura');
  expect((await almacen.leer(clave)).toString()).toBe('escritura de la casa');
  await almacen.borrar(clave);
  expect(guardado.size).toBe(0);
  await expect(almacen.leer(clave)).rejects.toThrow('404');
  expect(firmas.every((f) => f?.startsWith('AWS4-HMAC-SHA256') && f.includes('/eu-central-1/s3/'))).toBe(true);
  const n = firmas.length;
  const foto = 'demo5.6f1c0000-0000-4000-8000-000000000000';
  expect((await almacen.leer(foto)).subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
  await almacen.borrar(foto);
  expect(firmas.length).toBe(n);
  await e.app.close();
});
