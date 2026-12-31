import { readFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import type { Alegacion, Categoria, Conversacion, CrearProceso, DetalleProceso, Taller } from '@coherencia/comun';
import { Correo, type Mensaje } from '../comun/correo.ts';
import { PrismaService } from '../comun/prisma.service.ts';
import { BorradoService } from '../cuenta/borrado.service.ts';

/** Dominio reservado: un correo que se escape no llega a nadie. */
const correoDe = (nombre: string) => `${nombre.toLowerCase()}@vidal.example`;
const NOMBRES = ['Marta', 'Ana', 'Bruno', 'Carla'] as const;
type Nombre = (typeof NOMBRES)[number];
type Llamar = <T = { id: string }>(metodo: 'GET' | 'POST' | 'PUT', ruta: string, cuerpo?: object | FormData) => Promise<T>;
const euros = (n: number) => n * 100;
const dentroDeDias = (n: number) => new Date(Date.now() + n * 86_400_000);
const enDia = (f: Date) => f.toISOString().slice(0, 10);

type Bien = { nombre: string; categoria: Categoria; valor: number; foto?: string; herencia?: number; mas?: object };
type Elige = Record<string, 'MUCHO' | 'GUSTARIA' | 'NO'>;
type Heredero = { nombre: Nombre; aporta: number; elige: Elige };

/** Caso A de la sección 4.7 de la especificación. */
const BIENES: Bien[] = [
  { nombre: 'Piso', categoria: 'INMUEBLE', valor: 150_000, foto: 'piso', mas: { descripcion: 'Tercero con ascensor, junto al parque.', direccion: 'Vigo', lat: 42.2314, lon: -8.7124 } },
  { nombre: 'Finca', categoria: 'INMUEBLE', valor: 60_000, foto: 'finca', mas: { descripcion: 'Con pozo y frutales.', direccion: 'Gondomar', lat: 42.1112, lon: -8.7611 } },
  { nombre: 'Coche', categoria: 'VEHICULO', valor: 12_000, foto: 'coche' },
  { nombre: 'Joyas', categoria: 'JOYA', valor: 9_000, foto: 'joyas' },
  { nombre: 'Piano', categoria: 'MUEBLE', valor: 3_000, foto: 'piano' },
  { nombre: 'Reloj', categoria: 'JOYA', valor: 6_000, foto: 'reloj' },
  { nombre: 'Cuenta del banco', categoria: 'DINERO', valor: 90_000 },
];
const HEREDEROS: Heredero[] = [
  { nombre: 'Ana', aporta: 40_000, elige: { Piso: 'MUCHO', Joyas: 'GUSTARIA' } },
  { nombre: 'Bruno', aporta: 0, elige: { Finca: 'MUCHO', Reloj: 'MUCHO', Piso: 'GUSTARIA' } },
  { nombre: 'Carla', aporta: 0, elige: { Coche: 'MUCHO', Joyas: 'MUCHO', Piano: 'GUSTARIA' } },
];
/** Caso C: por separado no hay reparto; juntas, sí. */
const CASO_C = {
  herencias: ['Herencia de papá', 'Herencia de mamá'],
  bienes: [
    { nombre: 'Piso', categoria: 'INMUEBLE', valor: 200_000, foto: 'piso' },
    { nombre: 'Casa', categoria: 'INMUEBLE', valor: 180_000, foto: 'casa', herencia: 1 },
    { nombre: 'Cuenta del banco', categoria: 'DINERO', valor: 20_000, herencia: 1 },
  ] satisfies Bien[],
  herederos: [
    { nombre: 'Ana', aporta: 0, elige: { Piso: 'MUCHO', Casa: 'GUSTARIA' } },
    { nombre: 'Bruno', aporta: 0, elige: { Casa: 'MUCHO', Piso: 'GUSTARIA' } },
  ] satisfies Heredero[],
};
const PASOS = ['BORRADOR', 'INVENTARIO', 'PREFERENCIAS', 'PROPUESTA', 'RECLAMACIONES', 'ACEPTACION', 'CERRADO'] as const;
type Paso = (typeof PASOS)[number];

/**
 * Crea la familia de demostración usando la propia API, así que todo pasa por las mismas reglas que un caso real.
 * No envía ningún correo. Repetirlo borra la anterior.
 */
export const sembrar = async (app: INestApplication, contar: (texto: string) => void = () => {}) => {
  const prisma = app.get(PrismaService);
  const correos: Mensaje[] = [];
  const correo = app.get(Correo);
  const entregar = correo['entregar'];
  correo['entregar'] = async (m: Mensaje) => void correos.push(m);
  const secreto = (para: string, ruta: string) => {
    const s = correos.filter((m) => m.para === para).map((m) => new RegExp(`${ruta}#([\\w-]{43})`).exec(m.texto)?.[1]).filter(Boolean).at(-1);
    if (!s) throw new Error(`Falta el enlace ${ruta}`);
    return s;
  };

  const emails = NOMBRES.map(correoDe);
  await vaciar(app, emails);
  // Estas cuentas se crean aunque el registro sea solo por invitación
  await app.get(PrismaService).usuario.createMany({ data: emails.map((email) => ({ email })), skipDuplicates: true });
  // Repetirla varias veces el mismo día no debe chocar con los límites
  await app.get(PrismaService).limite.deleteMany();
  const { port } = app.getHttpServer().address() as AddressInfo;
  const con = (sesion?: string): Llamar => async (metodo, ruta, cuerpo) => {
    const formulario = cuerpo instanceof FormData;
    const r = await fetch(`http://127.0.0.1:${port}/api/${ruta}`, {
      method: metodo,
      headers: { ...(sesion ? { Cookie: sesion } : {}), ...(cuerpo && !formulario ? { 'Content-Type': 'application/json' } : {}) },
      ...(cuerpo ? { body: formulario ? cuerpo : JSON.stringify(cuerpo) } : {}),
    });
    const texto = await r.text();
    if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${texto}`);
    if (ruta === 'acceso/entrar') return r.headers.getSetCookie()[0].split(';')[0] as never;
    return (texto ? JSON.parse(texto) : undefined) as never;
  };
  const yo = {} as Record<Nombre, Llamar>;
  for (const nombre of NOMBRES) {
    await con()('POST', 'acceso/enlace', { email: correoDe(nombre) });
    yo[nombre] = con(await con()<string>('POST', 'acceso/entrar', { token: secreto(correoDe(nombre), '/entrar/confirmar') }));
  }
  const fotos = new Map<string, Blob>();
  const foto = async (nombre: string) => {
    if (!fotos.has(nombre)) fotos.set(nombre, new Blob([new Uint8Array(await readFile(new URL(`../../../../packages/ui/demo/fotos/${nombre}.jpg`, import.meta.url)))], { type: 'image/jpeg' }));
    return fotos.get(nombre)!;
  };

  /** Lleva un proceso hasta la fase indicada. En PREFERENCIAS falta la última persona. */
  const proceso = async (nombre: string, hasta: Paso, d: { coordina?: Nombre; herencias?: string[]; bienes?: Bien[]; herederos?: Heredero[] } = {}) => {
    contar(nombre);
    const { coordina = 'Marta', herencias: nombres = ['Herencia de Rosa'], bienes = BIENES, herederos = HEREDEROS } = d;
    const llega = (p: Paso) => PASOS.indexOf(hasta) >= PASOS.indexOf(p);
    const api = yo[coordina];
    const herencia = (n: string): CrearProceso['herencia'] => ({ nombre: n, fallecidoNombre: n.endsWith('papá') ? 'Luis Vidal' : 'Rosa Vidal', fechaFallecimiento: enDia(dentroDeDias(-150)), territorio: 'GALICIA' }) as CrearProceso['herencia'];
    const { id } = await api('POST', 'procesos', { nombre, miNombre: coordina, herencia: herencia(nombres[0]) });
    const u = `procesos/${id}`;
    for (const n of nombres.slice(1)) await api('POST', `${u}/herencias`, herencia(n));
    const persona: Record<string, string> = {};
    const inicial = await api<DetalleProceso>('GET', u);
    for (const { nombre: n } of herederos) persona[n] = n === coordina ? inicial.participantes[0].id : (await api('POST', `${u}/participantes`, { nombre: n, email: correoDe(n), rol: 'HEREDERO' })).id;
    const { herencias } = await api<DetalleProceso>('GET', u);
    const ids = nombres.map((n) => herencias.find((h) => h.nombre === n)!.id);
    for (const h of herencias) await api('PUT', `${u}/herencias/${h.id}/cuotas`, { version: h.version, cuotas: herederos.map((x) => ({ participanteId: persona[x.nombre], num: 1, den: herederos.length })) });
    const bien: Record<string, string> = {};
    for (const b of bienes) {
      bien[b.nombre] = (await api('POST', `${u}/bienes`, { nombre: b.nombre, categoria: b.categoria, valorCent: euros(b.valor), origenValor: 'ESTIMACION_COORDINADOR', fechaValor: enDia(dentroDeDias(-30)), herencias: [{ herenciaId: ids[b.herencia ?? 0], num: 1, den: 1 }], ...b.mas })).id;
      if (!b.foto) continue;
      const f = new FormData();
      f.set('tipo', 'FOTO');
      f.set('archivo', await foto(b.foto), `${b.foto}.jpg`);
      await api('POST', `${u}/bienes/${bien[b.nombre]}/adjuntos`, f);
    }
    const fase = (a: string, mas: object = {}) => api('POST', `${u}/fase`, { a, plazoDias: 10, ...mas });
    const r = { id, u, api, fase, persona, bien, herencias: ids };
    if (!llega('INVENTARIO')) return r;

    await fase('INVENTARIO');
    const otros = herederos.filter((x) => x.nombre !== coordina);
    for (const { nombre: n } of otros) {
      await yo[n]('POST', 'invitaciones/aceptar', { token: secreto(correoDe(n), '/invitacion') });
      if (llega('PREFERENCIAS')) await yo[n]('POST', `${u}/inventario/confirmacion`, {});
    }
    if (!llega('PREFERENCIAS')) return r;

    await fase('PREFERENCIAS');
    for (const x of llega('PROPUESTA') ? herederos : herederos.slice(0, -1))
      await yo[x.nombre]('PUT', `${u}/preferencias`, { version: null, enviar: true, aportacionMaxCent: euros(x.aporta), bienes: Object.entries(x.elige).map(([b, nivel]) => ({ bienId: bien[b], nivel })) });
    if (!llega('PROPUESTA')) return r;

    await fase('PROPUESTA');
    await api('POST', `${u}/propuesta/calcular`, {});
    if (!llega('RECLAMACIONES')) return r;
    const { borrador } = await api<Taller>('GET', `${u}/propuesta/taller`);
    await api('POST', `${u}/propuesta/publicar`, { version: borrador!.version });
    if (!llega('ACEPTACION')) return r;

    await fase('ACEPTACION');
    for (const { nombre: n } of llega('CERRADO') ? herederos : herederos.slice(0, -1)) await yo[n]('PUT', `${u}/cierre/respuesta`, { numero: 1, decision: 'ACEPTA' });
    if (llega('CERRADO')) await api('POST', `${u}/cierre`, {});
    return r;
  };

  await proceso('Familia Vidal · Preparación', 'BORRADOR');

  const inventario = await proceso('Familia Vidal · Inventario', 'INVENTARIO');
  await yo.Ana('POST', `${inventario.u}/inventario/confirmacion`, {});
  await yo.Carla('POST', `${inventario.u}/bienes/${inventario.bien.Piano}/comentarios`, { tipo: 'COMENTARIO', texto: 'Lo afinaron el año pasado.' });
  await yo.Bruno('POST', `${inventario.u}/alegaciones`, { asunto: 'VALOR', bienId: inventario.bien.Coche, valorCent: euros(10_500), texto: 'Tiene 140.000 km. En los anuncios sale por menos.' });

  await proceso('Familia Vidal · Preferencias', 'PREFERENCIAS');
  await proceso('Familia Vidal · Propuesta', 'PROPUESTA');

  const alegaciones = await proceso('Familia Vidal · Alegaciones', 'RECLAMACIONES');
  await yo.Carla('POST', `${alegaciones.u}/alegaciones`, { asunto: 'REPARTO', herenciaId: alegaciones.herencias[0], texto: 'El reloj era del abuelo y me gustaría conservarlo. Puedo recibir menos dinero.', paraTodos: true });
  await yo.Bruno('POST', `${alegaciones.u}/cierre/intercambios`, { conId: alegaciones.persona.Carla, da: [alegaciones.bien.Reloj], recibe: [alegaciones.bien.Piano] });
  await yo.Marta('POST', `${alegaciones.u}/cierre/encuentros`, { fecha: dentroDeDias(7).toISOString(), lugar: 'Casa de Ana' });
  const grupo = (await yo.Ana<Conversacion[]>('GET', `${alegaciones.u}/mensajes`)).find((c) => c.tipo === 'GRUPO');
  if (grupo) await yo.Ana('POST', `${alegaciones.u}/mensajes/${grupo.id}`, { texto: '¿Os viene bien quedar por la tarde?' });

  await proceso('Familia Vidal · Aceptación', 'ACEPTACION');
  await proceso('Familia Vidal · Cerrado', 'CERRADO');

  const pausa = await proceso('Familia Vidal · En pausa', 'PREFERENCIAS');
  await pausa.fase('PAUSADO', { motivo: 'Esperamos la tasación del piso.' });

  const sinAcuerdo = await proceso('Familia Vidal · Sin acuerdo', 'ACEPTACION');
  await yo.Carla('PUT', `${sinAcuerdo.u}/cierre/respuesta`, { numero: 1, decision: 'ALEGA', motivo: 'Prefiero que lo decida un notario.', conformes: ['INVENTARIO', `DESTINO:${sinAcuerdo.bien.Piso}`] });
  const [suya] = await yo.Carla<Alegacion[]>('GET', `${sinAcuerdo.u}/alegaciones`);
  await yo.Marta('POST', `${sinAcuerdo.u}/alegaciones/${suya.id}/respuesta`, { resultado: 'RECHAZADA', texto: 'Los demás prefieren seguir así.' });
  await sinAcuerdo.fase('SIN_ACUERDO', { motivo: 'Seguimos en la notaría.' });

  await proceso('Ana coordina y hereda', 'RECLAMACIONES', { coordina: 'Ana' });
  await proceso('Papá y mamá', 'RECLAMACIONES', CASO_C);

  // Entraron desde aquí, no desde un navegador
  await prisma.sesion.deleteMany({ where: { usuario: { email: { in: emails } } } });
  correo['entregar'] = entregar;
  return emails;
};

/** Quita solo lo que coordina la familia de demostración. */
const vaciar = async (app: INestApplication, emails: string[]) => {
  const prisma = app.get(PrismaService);
  const borrado = app.get(BorradoService);
  const deLaDemo = { usuario: { email: { in: emails } } };
  for (const { id } of await prisma.proceso.findMany({ where: { participantes: { some: { rol: 'COORDINADOR', ...deLaDemo } } }, select: { id: true } }))
    await borrado.quitarArchivos(await prisma.$transaction((tx) => borrado.borrarProceso(tx, id), { timeout: 30_000 }));
  await prisma.enlaceAcceso.deleteMany({ where: { email: { in: emails } } });
};
