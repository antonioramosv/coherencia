import type { NextFunction, Request, Response } from 'express';
import { config } from '../config.ts';

/** Rechaza cambios pedidos desde otra web. Complementa a SameSite. */
export const soloMismoOrigen = (req: Request, res: Response, next: NextFunction) => {
  const origen = req.headers.origin;
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && origen && origen !== new URL(config.appUrl).origin)
    res.status(403).json({ statusCode: 403, message: 'Origen no permitido' });
  else next();
};
