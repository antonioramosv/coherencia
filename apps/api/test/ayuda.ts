import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { AppModule } from '../src/app.module.ts';
import { configurar } from '../src/app.ts';
import { Correo, type Mensaje } from '../src/comun/correo.ts';
import { PrismaService } from '../src/comun/prisma.service.ts';

export const buzon: Mensaje[] = [];
export const ultimo = (para: string) => buzon.filter((m) => m.para === para).at(-1);
export const secretoDe = (m?: Mensaje) => /#([A-Za-z0-9_-]{43})/.exec(m?.texto ?? '')?.[1] ?? 'no hay enlace';

export const arrancar = async () => {
  const app: INestApplication = configurar(await NestFactory.create(AppModule, { logger: ['error'] }));
  // Mismo servicio de correo, con la entrega sustituida por un buzón en memoria
  app.get(Correo)['entregar'] = async (m: Mensaje) => void buzon.push(m);
  await app.init();
  const prisma = app.get(PrismaService);
  const http = () => request(app.getHttpServer());
  let n = 0;
  // Los archivos de tests comparten base: sin esto, repetirían correos y agotarían el límite de enlaces
  const serie = randomUUID().slice(0, 8);
  /** Cada persona llega desde una IP simulada distinta, para no agotar el límite. */
  const entrar = async (nombre: string) => {
    const email = `${nombre}${++n}.${serie}@ejemplo.es`;
    await http().post('/api/acceso/enlace').send({ email }).expect(202);
    return conEnlace(email);
  };
  const conEnlace = async (email: string) => {
    const agente = request.agent(app.getHttpServer());
    const r = await agente.post('/api/acceso/entrar').send({ token: secretoDe(ultimo(email)) }).expect(200);
    return { email, agente, procesoId: (r.body as { procesoId: string | null }).procesoId };
  };
  return { app, prisma, http, entrar, conEnlace };
};
export type Entorno = Awaited<ReturnType<typeof arrancar>>;
export type Persona = Awaited<ReturnType<Entorno['entrar']>>;

export const HERENCIA = { nombre: 'Herencia de Rosa', fallecidoNombre: 'Rosa Vidal', fechaFallecimiento: '2026-03-02', territorio: 'GALICIA', hayTestamento: true };

export const crearProceso = async (p: Persona, miNombre = 'Marta') => {
  const { body } = await p.agente.post('/api/procesos').send({ nombre: 'Familia Vidal', miNombre, herencia: HERENCIA }).expect(201);
  const url = `/api/procesos/${body.id}`;
  const detalle = async () => (await p.agente.get(url).expect(200)).body;
  const anadir = async (d: object): Promise<string> => (await p.agente.post(`${url}/participantes`).send(d).expect(201)).body.id;
  return { id: body.id as string, url, detalle, anadir, herenciaId: (await detalle()).herencias[0].id as string };
};

export const crearBien = (herenciaId: string, d: object = {}) => ({
  categoria: 'INMUEBLE', nombre: 'Piso', valorCent: 15_000_000, origenValor: 'TASACION', fechaValor: '2026-05-01', herencias: [{ herenciaId, num: 1, den: 1 }], ...d,
});
