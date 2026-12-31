import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, Response } from 'express';

/** Lo que se sabe de quien hace la petición, sin pasarlo de mano en mano. Fuera de una petición, nada. */
const contexto = new AsyncLocalStorage<{ demo: boolean }>();
export const conContexto = (_: Request, __: Response, next: NextFunction) => contexto.run({ demo: false }, next);
export const marcarDemo = () => { const c = contexto.getStore(); if (c) c.demo = true; };
export const enDemo = () => contexto.getStore()?.demo ?? false;
