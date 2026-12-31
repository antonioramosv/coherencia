import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { documento } from '../src/app.ts';
import { arrancar, crearBien, crearProceso, type Entorno, type Persona } from './ayuda.ts';

/** Recorre las rutas reales de la API, así que una ruta nueva queda cubierta sin tocar este test. */
let e: Entorno;
let extrana: Persona;
let ana: Persona;
let ids: Record<string, string>;
let rutas: { metodo: 'get' | 'post' | 'put' | 'patch' | 'delete'; url: string; ruta: string }[];

beforeAll(async () => {
  e = await arrancar();
  const marta = await e.entrar('marta');
  const p = await crearProceso(marta);
  extrana = await e.entrar('extrana');
  // Tiene su propio proceso: no basta con tener cuenta ni con coordinar otro
  await crearProceso(extrana);
  ana = await e.entrar('ana');
  const participanteId = await p.anadir({ nombre: 'Ana', rol: 'HEREDERO', email: ana.email });
  await e.prisma.participante.update({ where: { id: participanteId }, data: { usuarioId: (await e.prisma.usuario.findUniqueOrThrow({ where: { email: ana.email } })).id } });
  const cambios = { version: 0, cuotas: [{ participanteId, num: 1, den: 1 }] };
  await marta.agente.put(`${p.url}/herencias/${p.herenciaId}/cuotas`).send(cambios).expect(204);
  await e.prisma.proceso.update({ where: { id: p.id }, data: { fase: 'INVENTARIO' } });
  const crear = async (ruta: string, d: object) => (await marta.agente.post(`${p.url}/${ruta}`).send(d).expect(201)).body.id as string;
  const bienId = await crear('bienes', crearBien(p.herenciaId));
  const deudaId = await crear('deudas', { herenciaId: p.herenciaId, concepto: 'Funeral', importeCent: 100 });
  const comentarioId = await crear(`bienes/${bienId}/comentarios`, { tipo: 'RECUERDO', texto: 'x' });
  const { id: adjuntoId } = await e.prisma.adjunto.create({ data: { bienId, tipo: 'DOCUMENTO', nombre: 'x', mime: 'application/pdf', bytes: 1, clave: 'x', paraTodos: false } });
  const alegacionId = await crear('alegaciones', { asunto: 'VALOR', bienId, texto: 'x' });
  const { id: documentoId } = await e.prisma.adjunto.create({ data: { alegacionId, tipo: 'DOCUMENTO', nombre: 'x', mime: 'application/pdf', bytes: 1, clave: 'y' } });
  const condicionId = await crear('condiciones', { herenciaId: p.herenciaId, tipo: 'NO_VENDER', bienes: [bienId], clausula: 'Cuarta' });
  const { id } = await e.prisma.sesion.findFirstOrThrow({ where: { usuario: { email: ana.email } } });
  ids = { id, ofertaId: alegacionId, intercambioId: alegacionId, encuentroId: alegacionId, conversacionId: p.herenciaId, condicionId, alegacionId, documentoId, acuerdoId: alegacionId, bienId, deudaId, comentarioId, adjuntoId, z: '1', x: '0', y: '0', procesoId: p.id, herenciaId: p.herenciaId, participanteId };
  rutas = Object.entries(documento(e.app).paths).flatMap(([ruta, metodos]) =>
    Object.keys(metodos).map((m) => ({ metodo: m as 'get', ruta, url: ruta.replace(/\{(\w+)\}/g, (_, k: string) => ids[k] ?? `falta-${k}`) })),
  );
});
afterAll(() => e.app.close());
const deProceso = () => rutas.filter((r) => r.ruta.includes('{procesoId}'));

describe('permisos en todas las rutas', () => {
  it('conoce las rutas y sus parámetros', () => {
    expect(deProceso().length).toBeGreaterThanOrEqual(12);
    expect(rutas.filter((r) => r.url.includes('falta-'))).toEqual([]);
  });

  it('sin relación con el proceso, 404 en todas, igual que si no existiera', async () => {
    const inexistente = '00000000-0000-4000-8000-000000000000';
    for (const { metodo, url, ruta } of deProceso()) {
      const r = await extrana.agente[metodo](url).send({});
      const s = await extrana.agente[metodo](url.replace(ids.procesoId, inexistente)).send({});
      expect([ruta, metodo, r.status]).toEqual([ruta, metodo, 404]);
      expect(r.body).toEqual(s.body);
    }
  });

  it('sin sesión, 401 en todo salvo el acceso', async () => {
    const publicas = [];
    for (const { metodo, url, ruta } of rutas) if ((await e.http()[metodo](url).send({})).status !== 401) publicas.push(ruta);
    expect(publicas.sort()).toEqual(['/api/acceso/enlace', '/api/acceso/entrar', '/api/contacto', '/api/cuenta/deshacer', '/api/cuenta/eliminar', '/api/demo', '/api/demo', '/api/invitaciones/enlace']);
  });

  it('un heredero no puede hacer cambios de quien coordina', async () => {
    const suyas = [
      'put /api/procesos/{procesoId}/preferencias', 'put /api/procesos/{procesoId}/propuesta/aportacion', 'put /api/procesos/{procesoId}/propuesta/compartir/{ofertaId}',
      'put /api/procesos/{procesoId}/cierre/respuesta', 'post /api/procesos/{procesoId}/cierre/intercambios', 'post /api/procesos/{procesoId}/cierre/intercambios/prueba',
      'put /api/procesos/{procesoId}/cierre/intercambios/{intercambioId}', 'delete /api/procesos/{procesoId}/cierre/intercambios/{intercambioId}',
      // Rechazar y aceptar la coordinación: 404 si no se le ha ofrecido (cuenta.test.ts)
      'delete /api/procesos/{procesoId}/relevo', 'post /api/procesos/{procesoId}/relevo/aceptar',
      'post /api/procesos/{procesoId}/inventario/confirmacion', 'post /api/procesos/{procesoId}/bienes/{bienId}/comentarios',
      'delete /api/procesos/{procesoId}/comentarios/{comentarioId}',
    ...['', '/lectura'].map((r) => `post /api/procesos/{procesoId}/mensajes/{conversacionId}${r}`), 'put /api/procesos/{procesoId}/mensajes/{conversacionId}/ajustes',
    ...['', '/{alegacionId}/apertura', '/{alegacionId}/mensajes', '/{alegacionId}/documentos', '/{alegacionId}/conformidad', '/{alegacionId}/retirada', '/{alegacionId}/visto',
        '/{alegacionId}/acuerdos', '/{alegacionId}/acuerdos/{acuerdoId}/respuesta', '/{alegacionId}/acuerdos/{acuerdoId}/cierre'].map((r) => `post /api/procesos/{procesoId}/alegaciones${r}`),
    ];
    for (const { metodo, url, ruta } of deProceso().filter((r) => r.metodo !== 'get' && !suyas.includes(`${r.metodo} ${r.ruta}`)))
      expect([ruta, (await ana.agente[metodo](url).send({})).status]).toEqual([ruta, 403]);
  });

  it('un identificador mal formado no existe', async () => {
    await extrana.agente.get('/api/procesos/1').expect(404);
    await extrana.agente.get("/api/procesos/'; drop").expect(404);
  });

  it('la lista solo incluye los procesos propios', async () => {
    const { body } = await extrana.agente.get('/api/procesos').expect(200);
    expect(body).toHaveLength(1);
    expect(body[0].id).not.toBe(ids.procesoId);
  });
});
