import { AwsClient } from 'aws4fetch';
import { config } from './config.ts';

/** Al publicar: crea el sitio de los archivos si aún no existe. Los que se crean así son siempre privados. */
if (config.s3) {
  const { url, ...claves } = config.s3;
  const cliente = new AwsClient({ ...claves, service: 's3' });
  const hay = (await cliente.fetch(url, { method: 'HEAD' })).ok;
  const r = hay ? undefined : await cliente.fetch(url, { method: 'PUT' });
  if (r && !r.ok) throw new Error(`No se pudo crear el almacén: ${r.status}`);
  console.log(hay ? 'El almacén ya existe' : 'Almacén creado');
}
