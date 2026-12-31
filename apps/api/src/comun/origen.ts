import type { NextFunction, Request, Response } from 'express';
import { config } from '../config.ts';

/** Rechaza cambios pedidos desde otra web. Complementa a SameSite. */
export const soloMismoOrigen = (req: Request, res: Response, next: NextFunction) => {
  const origen = req.headers.origin;
  const ajeno = (origen && origen !== new URL(config.appUrl).origin) || req.headers['sec-fetch-site'] === 'cross-site';
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && ajeno)
    res.status(403).json({ statusCode: 403, message: 'Origen no permitido' });
  else next();
};

/** Nada de lo que sale de aquí se queda en el navegador ni en un servidor intermedio, salvo que la ruta diga otra cosa. */
export const sinGuardar = (_: Request, res: Response, next: NextFunction) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
};
