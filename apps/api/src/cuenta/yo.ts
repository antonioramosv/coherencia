import type { Yo } from '@coherencia/comun';
import { administra } from '../config.ts';
import type { Usuario } from '../generado/client.ts';
import { versionDeFoto } from './retrato.service.ts';

export const paraYo = (u: Usuario): Yo => ({ id: u.id, email: u.email, nombre: u.nombre, idioma: u.idioma, foto: versionDeFoto(u.fotoClave), administra: administra(u.email), creaHerencias: u.creaHerencias });
