import { readFileSync } from 'node:fs';
import { Catastro } from '@coherencia/catastro';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AccesoService } from '../src/acceso/acceso.service.ts';
import { CatastroService } from '../src/patrimonio/catastro.service.ts';
import { arrancar, buzon, crearBien, crearProceso, type Entorno, HERENCIA, type Persona, ultimo } from './ayuda.ts';

let e: Entorno;
let marta: Persona;
let p: Awaited<ReturnType<typeof crearProceso>>;
beforeAll(async () => (e = await arrancar()));
afterAll(() => e.app.close());
beforeEach(async () => {
  e.app.get(AccesoService)['porIp'].clear();
  marta = await e.entrar('marta');
  p = await crearProceso(marta);
});

const unir = async (nombre: string, rol = 'HEREDERO', extra: object = {}) => {
  const persona = await e.entrar(nombre.toLowerCase());
  const id = await p.anadir({ nombre, rol, email: persona.email, ...extra });
  const { id: usuarioId } = await e.prisma.usuario.findUniqueOrThrow({ where: { email: persona.email } });
  await e.prisma.participante.update({ where: { id }, data: { usuarioId, estadoInvitacion: 'ACEPTADA' } });
  return { ...persona, id };
};
const post = async (a: Persona, ruta: string, d: object = {}) => (await a.agente.post(`${p.url}/${ruta}`).send(d).expect(201)).body.id as string;
const cuotas = async (herenciaId: string, ids: string[]) => {
  const h = (await p.detalle()).herencias.find((x: { id: string }) => x.id === herenciaId);
  await marta.agente.put(`${p.url}/herencias/${herenciaId}/cuotas`).send({ version: h.version, cuotas: ids.map((participanteId) => ({ participanteId, num: 1, den: ids.length })) }).expect(204);
};
const ver = async (a: Persona) => (await a.agente.get(`${p.url}/inventario`).expect(200)).body;
const fase = (a: string, d: object = {}) => marta.agente.post(`${p.url}/fase`).send({ a, ...d });
/** Dos herederos y un piso, con el inventario abierto. */
const abierto = async () => {
  const [ana, bruno] = [await unir('Ana'), await unir('Bruno')];
  await cuotas(p.herenciaId, [ana.id, bruno.id]);
  const piso = await post(marta, 'bienes', crearBien(p.herenciaId));
  await fase('INVENTARIO').expect(204);
  return { ana, bruno, piso };
};

describe('bienes y totales', () => {
  it('suma en céntimos bienes y dinero, y resta cargas y deudas', async () => {
    await post(marta, 'bienes', crearBien(p.herenciaId, { cargaCent: 5_000_001 }));
    await post(marta, 'bienes', crearBien(p.herenciaId, { categoria: 'DINERO', nombre: 'Cuenta', valorCent: 100_050 }));
    await post(marta, 'bienes', crearBien(p.herenciaId, { nombre: 'Finca', valorCent: null, origenValor: null, fechaValor: null }));
    await post(marta, 'deudas', { herenciaId: p.herenciaId, concepto: 'Funeral', importeCent: 50 });
    const inv = await ver(marta);
    expect(inv.totalCent).toBe(15_000_000 - 5_000_001 + 100_050 - 50);
    expect(inv.sinValor).toBe(1);
    expect(inv.bienes[2].faltas).toEqual(['VALOR', 'IDENTIFICAR', 'FOTO', 'DOCUMENTO']);
  });

  it('rechaza datos que no cuadran', async () => {
    const mal = [
      { valorCent: 10.5 }, { cargaCent: 15_000_001 }, { origenValor: null }, { herencias: [] }, { herencias: [{ herenciaId: p.herenciaId, num: 1, den: 2 }] },
      { refCatastral: '123' }, { herencias: [{ herenciaId: '00000000-0000-4000-8000-000000000000', num: 1, den: 1 }] }, { categoria: 'DINERO', destino: 'DONAR' },
    ];
    for (const d of mal) expect([d, (await marta.agente.post(`${p.url}/bienes`).send(crearBien(p.herenciaId, d))).status]).toEqual([d, 400]);
  });

  it('un bien de otro proceso no existe, ni para quien coordina', async () => {
    const otro = await crearProceso(marta);
    const { id } = (await marta.agente.post(`${otro.url}/bienes`).send(crearBien(otro.herenciaId)).expect(201)).body;
    await marta.agente.put(`${p.url}/bienes/${id}`).send({ ...crearBien(p.herenciaId), version: 0 }).expect(404);
    await marta.agente.delete(`${p.url}/bienes/${id}`).expect(404);
    await marta.agente.post(`${p.url}/bienes`).send(crearBien(otro.herenciaId)).expect(400);
  });

  it('dos cambios a la vez: solo entra uno', async () => {
    const id = await post(marta, 'bienes', crearBien(p.herenciaId));
    const r = await Promise.all([1, 2].map((n) => marta.agente.put(`${p.url}/bienes/${id}`).send(crearBien(p.herenciaId, { version: 0, valorCent: n }))));
    expect(r.map((x) => x.status).sort()).toEqual([204, 409]);
  });

  it('una importación con una fila mala no guarda nada', async () => {
    const enviar = (bienes: object[]) => marta.agente.post(`${p.url}/bienes/importacion`).send({ bienes });
    await enviar([crearBien(p.herenciaId), crearBien(p.herenciaId, { nombre: '' })]).expect(400);
    expect((await ver(marta)).bienes).toHaveLength(0);
    await enviar([crearBien(p.herenciaId), crearBien(p.herenciaId)]).expect(204);
    expect((await ver(marta)).bienes).toHaveLength(2);
  });

  it('una herencia con bienes no se puede eliminar', async () => {
    const otra = await post(marta, 'herencias', { ...HERENCIA, nombre: 'Padre' });
    await post(marta, 'bienes', crearBien(otra));
    expect((await marta.agente.delete(`${p.url}/herencias/${otra}`).expect(409)).body.codigo).toBe('TIENE_BIENES');
  });
});

describe('varias herencias', () => {
  it('quien solo hereda en una no ve nada de la otra, por ningún camino', async () => {
    const padre = await post(marta, 'herencias', { ...HERENCIA, nombre: 'Padre' });
    const [ana, bruno] = [await unir('Ana'), await unir('Bruno')];
    const abogada = await unir('Letrada', 'OBSERVADOR');
    await cuotas(p.herenciaId, [ana.id, bruno.id]);
    await cuotas(padre, [bruno.id]);
    const comun = await post(marta, 'bienes', crearBien(p.herenciaId, { nombre: 'Casa', herencias: [{ herenciaId: p.herenciaId, num: 1, den: 2 }, { herenciaId: padre, num: 1, den: 2 }] }));
    const oculto = await post(marta, 'bienes', crearBien(padre, { nombre: 'Velero secreto' }));
    await post(marta, 'deudas', { herenciaId: padre, concepto: 'Deuda secreta', importeCent: 100 });
    const adjunto = (await marta.agente.post(`${p.url}/bienes/${oculto}/adjuntos`).field('tipo', 'DOCUMENTO').attach('archivo', Buffer.from('%PDF-1.4'), 'x.pdf').expect(201)).body.id;
    await fase('INVENTARIO').expect(204);
    await post(bruno, `bienes/${oculto}/comentarios`, { tipo: 'VALOR_CUESTIONADO', texto: 'El velero vale más' });
    await post(bruno, 'avisos', { texto: 'Falta el amarre del velero' });

    const inv = await ver(ana);
    expect(inv.bienes.map((b: { id: string }) => b.id)).toEqual([comun]);
    expect(inv.totalCent).toBe(7_500_000);
    expect(inv.parteCent).toBe(3_750_000);
    expect(inv.bienes[0].herencias).toHaveLength(1);
    const actividad = (await ana.agente.get(`${p.url}/actividad`).expect(200)).body;
    expect(JSON.stringify([inv, actividad])).not.toMatch(/velero|secret/i);
    // Tampoco se nota que hay algo que no puede ver
    expect(actividad.filter((x: { accion: string }) => ['BIEN_CREADO', 'DEUDA_CREADA', 'AVISO_CREADO'].includes(x.accion))).toHaveLength(1);
    await ana.agente.get(`${p.url}/adjuntos/${adjunto}`).expect(404);
    await ana.agente.post(`${p.url}/bienes/${oculto}/comentarios`).send({ tipo: 'COMENTARIO', texto: 'x' }).expect(404);

    expect((await ver(bruno)).bienes).toHaveLength(2);
    expect((await ver(abogada)).bienes).toHaveLength(2);
    // «Bien que falta» solo lo leen su autor y quien coordina
    expect(JSON.stringify(await ver(abogada))).not.toContain('amarre');
    expect(JSON.stringify(await ver(marta))).toContain('amarre');
  });
});

describe('fases', () => {
  it('no se abre el inventario con cuotas que no suman 1 ni sin bienes', async () => {
    const [ana, bruno] = [await unir('Ana'), await unir('Bruno')];
    await cuotas(p.herenciaId, [ana.id, bruno.id]);
    expect((await fase('INVENTARIO').expect(409)).body.codigo).toBe('FALTAN_DATOS');
    await post(marta, 'bienes', crearBien(p.herenciaId));
    const h = (await p.detalle()).herencias[0];
    await marta.agente.put(`${p.url}/herencias/${h.id}/cuotas`).send({ version: h.version, cuotas: [ana.id, bruno.id].map((participanteId) => ({ participanteId, num: 1, den: 3 })) }).expect(204);
    await fase('INVENTARIO').expect(409);
    await cuotas(p.herenciaId, [ana.id, bruno.id]);
    await fase('PREFERENCIAS').expect(409);
    await fase('INVENTARIO').expect(204);
    expect((await p.detalle()).plazoFase).toBeTruthy();
  });

  it('no se avanza con avisos abiertos, ni aunque se dé un motivo', async () => {
    const { ana, bruno, piso } = await abierto();
    for (const x of [ana, bruno]) await x.agente.post(`${p.url}/inventario/confirmacion`).expect(204);
    const aviso = await post(ana, `bienes/${piso}/comentarios`, { tipo: 'VALOR_CUESTIONADO', texto: 'Vale menos' });
    expect((await fase('PREFERENCIAS', { motivo: 'Da igual' }).expect(409)).body.codigo).toBe('FALTAN_DATOS');
    await marta.agente.delete(`${p.url}/bienes/${piso}`).expect(409);
    await marta.agente.post(`${p.url}/comentarios/${aviso}/respuesta`).send({ respuesta: 'Es la tasación de mayo' }).expect(204);
    await marta.agente.post(`${p.url}/comentarios/${aviso}/respuesta`).send({ respuesta: 'Otra' }).expect(409);
    expect((await ver(bruno)).comentarios[0]).toMatchObject({ abierto: false, respuesta: 'Es la tasación de mayo', autor: 'Ana', esMio: false });
    await fase('PREFERENCIAS').expect(204);
  });

  it('no se avanza con un bien sin valor', async () => {
    await abierto();
    await post(marta, 'bienes', crearBien(p.herenciaId, { valorCent: null, origenValor: null, fechaValor: null }));
    expect((await fase('PREFERENCIAS', { motivo: 'x' }).expect(409)).body.codigo).toBe('FALTAN_DATOS');
  });

  it('sin todas las confirmaciones hace falta un motivo, que se guarda fuera del registro', async () => {
    const { ana } = await abierto();
    await ana.agente.post(`${p.url}/inventario/confirmacion`).expect(204);
    expect((await fase('PREFERENCIAS').expect(409)).body.codigo).toBe('SIN_CONFIRMAR');
    await fase('PREFERENCIAS', { motivo: 'Bruno está de viaje' }).expect(204);
    const v = await e.prisma.inventarioVersion.findFirstOrThrow({ where: { procesoId: p.id } });
    expect(v).toMatchObject({ numero: 1, motivoSinConfirmar: 'Bruno está de viaje' });
    const eventos = await e.prisma.evento.findMany({ where: { procesoId: p.id } });
    expect(eventos.some((x) => x.accion === 'INVENTARIO_CONGELADO_SIN_CONFIRMAR')).toBe(true);
    expect(JSON.stringify(eventos)).not.toContain('viaje');
  });

  it('si cambia un valor, quien ya había confirmado debe volver a mirar', async () => {
    const { ana, piso } = await abierto();
    await ana.agente.post(`${p.url}/inventario/confirmacion`).expect(204);
    expect((await ver(ana)).confirmado).toBe(true);
    await marta.agente.put(`${p.url}/bienes/${piso}`).send(crearBien(p.herenciaId, { version: 0, valorCent: 1 })).expect(204);
    expect((await ver(ana)).confirmado).toBe(false);
  });

  it('basta con que confirme quien representa', async () => {
    const [ana, bruno] = [await unir('Ana'), await unir('Bruno')];
    const carla = await p.anadir({ nombre: 'Carla', rol: 'HEREDERO' });
    const luis = await unir('Luis', 'REPRESENTANTE', { representaAId: carla });
    await cuotas(p.herenciaId, [ana.id, bruno.id, carla]);
    await post(marta, 'bienes', crearBien(p.herenciaId));
    await fase('INVENTARIO').expect(204);
    expect((await ver(luis)).parteCent).toBe(5_000_000);
    for (const x of [ana, bruno, luis]) await x.agente.post(`${p.url}/inventario/confirmacion`).expect(204);
    await fase('PREFERENCIAS').expect(204);
  });

  it('congelado no se puede cambiar, y al reabrirlo se crea otra versión', async () => {
    const { ana, bruno, piso } = await abierto();
    for (const x of [ana, bruno]) await x.agente.post(`${p.url}/inventario/confirmacion`).expect(204);
    await fase('PREFERENCIAS').expect(204);
    const cambio = () => marta.agente.put(`${p.url}/bienes/${piso}`).send(crearBien(p.herenciaId, { version: 0, valorCent: 1 }));
    expect((await cambio().expect(409)).body.codigo).toBe('FASE');
    await marta.agente.post(`${p.url}/bienes`).send(crearBien(p.herenciaId)).expect(409);
    await ana.agente.post(`${p.url}/avisos`).send({ texto: 'x' }).expect(409);
    await fase('INVENTARIO').expect(204);
    await cambio().expect(204);
    await fase('PREFERENCIAS', { motivo: 'x' }).expect(204);
    const vs = await e.prisma.inventarioVersion.findMany({ where: { procesoId: p.id }, orderBy: { numero: 'asc' } });
    expect(vs.map((v) => (v.contenido as { bienes: { valorCent: number }[] }).bienes[0].valorCent)).toEqual([15_000_000, 1]);
  });

  it('los correos no dicen qué bien ni qué importe', async () => {
    const desde = buzon.length;
    const { ana, piso } = await abierto();
    await post(ana, `bienes/${piso}/comentarios`, { tipo: 'VALOR_CUESTIONADO', texto: 'El Piso vale 90.000 €' });
    expect(ultimo(marta.email)?.asunto).toBe('Tienes un aviso por responder');
    expect(ultimo(ana.email)?.asunto).toBe('Ya puedes ver el inventario');
    expect(JSON.stringify(buzon.slice(desde))).not.toMatch(/piso|90\.000|Rosa/i);
  });

  it('al abrir se invita a quien aún no lo estaba', async () => {
    const ana = await unir('Ana');
    const b = await p.anadir({ nombre: 'Bruno', rol: 'HEREDERO', email: 'bruno.nuevo@ejemplo.es' });
    await cuotas(p.herenciaId, [ana.id, b]);
    await post(marta, 'bienes', crearBien(p.herenciaId));
    await fase('INVENTARIO').expect(204);
    expect(ultimo('bruno.nuevo@ejemplo.es')?.texto).toContain('/invitacion#');
  });

  it('quien observa no comenta ni confirma', async () => {
    const abogada = await unir('Letrada', 'OBSERVADOR');
    const { piso } = await abierto();
    await abogada.agente.post(`${p.url}/bienes/${piso}/comentarios`).send({ tipo: 'COMENTARIO', texto: 'x' }).expect(403);
    await abogada.agente.post(`${p.url}/inventario/confirmacion`).expect(403);
  });

  it('solo su autor retira un comentario', async () => {
    const { ana, bruno, piso } = await abierto();
    const id = await post(ana, `bienes/${piso}/comentarios`, { tipo: 'RECUERDO', texto: 'Aquí aprendimos a nadar' });
    await bruno.agente.delete(`${p.url}/comentarios/${id}`).expect(404);
    await ana.agente.delete(`${p.url}/comentarios/${id}`).expect(204);
  });
});

describe('fotos y documentos', () => {
  const subir = (bien: string, tipo: string, datos: Buffer, nombre: string, paraTodos = 'true') =>
    marta.agente.post(`${p.url}/bienes/${bien}/adjuntos`).field('tipo', tipo).field('paraTodos', paraTodos).attach('archivo', datos, nombre);

  it('elimina la ubicación y el resto de metadatos de la foto', async () => {
    const bien = await post(marta, 'bienes', crearBien(p.herenciaId));
    const original = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: '#888' } })
      .withExif({ IFD0: { Artist: 'Marta' }, IFD3: { GPSLatitude: '42/1 52/1 0/1', GPSLatitudeRef: 'N' } }).jpeg().toBuffer();
    expect((await sharp(original).metadata()).exif).toBeTruthy();
    const { body } = await subir(bien, 'FOTO', original, 'salón ñ.jpg').expect(201);
    const r = await marta.agente.get(`${p.url}/adjuntos/${body.id}`).expect(200);
    const m = await sharp(r.body as Buffer).metadata();
    expect([m.format, m.width, m.exif, m.xmp, m.iptc]).toEqual(['jpeg', 1600, undefined, undefined, undefined]);
    expect((r.body as Buffer).includes('Marta')).toBe(false);
    expect((await ver(marta)).bienes[0].adjuntos[0]).toMatchObject({ nombre: 'salón ñ.jpg' });
  });

  it('decide el tipo por el contenido y no guarda lo que no reconoce', async () => {
    const bien = await post(marta, 'bienes', crearBien(p.herenciaId));
    await subir(bien, 'DOCUMENTO', Buffer.from('<script>alert(1)</script>'), 'nota.pdf').expect(400);
    await subir(bien, 'FOTO', Buffer.from('%PDF-1.4'), 'foto.jpg').expect(400);
    const { body } = await subir(bien, 'DOCUMENTO', Buffer.from('%PDF-1.4 hola'), '../../nota.pdf').expect(201);
    const r = await marta.agente.get(`${p.url}/adjuntos/${body.id}`).expect(200);
    expect(r.headers['content-type']).toBe('application/pdf');
    expect(r.headers['content-disposition']).toBe("attachment; filename*=UTF-8''nota.pdf");
  });

  it('los documentos de una herencia siguen la misma visibilidad', async () => {
    const { ana } = await abierto();
    const url = `${p.url}/herencias/${p.herenciaId}/documentos`;
    const enviar = (quien: Persona, tipo: string, paraTodos: string, nombre: string) => quien.agente.post(url).field('tipo', tipo).field('paraTodos', paraTodos).attach('archivo', Buffer.from('%PDF-1.4'), nombre);
    const { body: testamento } = await enviar(marta, 'DOCUMENTO', 'false', 'testamento.pdf').expect(201);
    const { body: defuncion } = await enviar(marta, 'DOCUMENTO', 'true', 'defuncion.pdf').expect(201);
    await enviar(marta, 'FOTO', 'true', 'x.jpg').expect(400);
    await enviar(ana, 'DOCUMENTO', 'true', 'x.pdf').expect(403);
    expect((await ver(marta)).documentos).toHaveLength(2);
    expect((await ver(ana)).documentos.map((x: { nombre: string }) => x.nombre)).toEqual(['defuncion.pdf']);
    await ana.agente.get(`${p.url}/adjuntos/${defuncion.id}`).expect(200);
    await ana.agente.get(`${p.url}/adjuntos/${testamento.id}`).expect(404);
    await ana.agente.patch(`${p.url}/adjuntos/${defuncion.id}`).send({ paraTodos: false }).expect(403);
    await marta.agente.patch(`${p.url}/adjuntos/${testamento.id}`).send({ paraTodos: true }).expect(204);
    await ana.agente.get(`${p.url}/adjuntos/${testamento.id}`).expect(200);
    await marta.agente.patch(`${p.url}/adjuntos/${testamento.id}`).send({ paraTodos: false }).expect(204);
    await ana.agente.get(`${p.url}/adjuntos/${testamento.id}`).expect(404);
    expect(JSON.stringify((await ana.agente.get(`${p.url}/actividad`).expect(200)).body)).not.toMatch(/VISIBILIDAD/);
    await marta.agente.delete(`${p.url}/adjuntos/${testamento.id}`).expect(204);
    expect((await ver(marta)).documentos).toHaveLength(1);
  });

  it('un documento reservado no se ve ni se menciona', async () => {
    const { ana, piso } = await abierto();
    const { body } = await subir(piso, 'DOCUMENTO', Buffer.from('%PDF-1.4'), 'escritura.pdf', 'false').expect(201);
    await ana.agente.get(`${p.url}/adjuntos/${body.id}`).expect(404);
    const actividad = (await ana.agente.get(`${p.url}/actividad`).expect(200)).body;
    expect(JSON.stringify([await ver(ana), actividad])).not.toMatch(/escritura|DOCUMENTO/);
    expect((await ver(marta)).bienes[0].adjuntos).toHaveLength(1);
  });
});

describe('Catastro', () => {
  const RESPUESTAS = '../../packages/catastro/test/respuestas/';
  const falso = (async (u: string | URL | Request) => {
    const url = String(u);
    const json = (f: string) => new Response(readFileSync(RESPUESTAS + f), { headers: { 'content-type': 'application/json' } });
    if (url.includes('Consulta_DNPRC')) return json('referencia-vivienda.json');
    if (url.includes('ObtenerCallejero')) return json('vias.json');
    if (url.includes('Consulta_DNPLOC')) return json('direccion-varios.json');
    if (url.includes('Consulta_CPMRC')) return json('centro.json');
    if (url.includes('wfsCP')) return new Response(readFileSync(`${RESPUESTAS}contorno.xml`), { headers: { 'content-type': 'text/xml' } });
    throw new Error('Llamada no prevista');
  }) as typeof fetch;

  it('identifica un inmueble desde su dirección y guarda sus datos, sin foto ni plano oficiales', async () => {
    e.app.get(CatastroService).catastro = new Catastro({ fetch: falso, intervaloMs: 0 });
    const via = JSON.parse(readFileSync(`${RESPUESTAS}vias.json`, 'utf8')).consulta_callejeroResult.callejero.calle[0].dir;
    const r = await marta.agente.post(`${p.url}/catastro/direccion`).send({ provincia: 'Madrid', municipio: 'Madrid', via: { tipo: via.tv, nombre: via.nv }, numero: '1' }).expect(200);
    expect(r.body.resultado.tipo).toBe('INMUEBLES');
    const { referencia, direccion } = r.body.resultado.inmuebles[0];
    const id = await post(marta, 'bienes', crearBien(p.herenciaId, { refCatastral: referencia, direccion }));
    expect((await marta.agente.post(`${p.url}/bienes/${id}/catastro`).expect(200)).body).toEqual({ avisos: [] });
    await marta.agente.post(`${p.url}/bienes/${id}/catastro`).expect(200);
    const [b] = (await ver(marta)).bienes;
    expect(b.catastro.superficieM2).toBeGreaterThan(0);
    expect(b.lat).toBeGreaterThan(27);
    expect(b.adjuntos).toEqual([]);
    const pdf = await marta.agente.get(`${p.url}/inventario/pdf`).expect(200);
    expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('si el Catastro no responde, el bien se queda guardado', async () => {
    e.app.get(CatastroService).catastro = new Catastro({ fetch: async () => new Response('<html>', { status: 403 }), intervaloMs: 0 });
    const id = await post(marta, 'bienes', crearBien(p.herenciaId, { refCatastral: '3170603VK4737A0084LA' }));
    await marta.agente.post(`${p.url}/bienes/${id}/catastro`).expect(503);
    expect((await ver(marta)).bienes).toHaveLength(1);
  });
});
