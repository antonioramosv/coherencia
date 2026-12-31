import type { Prisma } from '../generado/client.ts';

/**
 * Qué se guarda cifrado.
 * AZAR: dos valores iguales se guardan distintos. No se puede buscar por él.
 * FIJO: dos valores iguales se guardan igual, para poder buscar por igualdad. Solo para correos.
 */
export type Modo = 'AZAR' | 'FIJO';
export const CIFRADOS: Partial<Record<Prisma.ModelName, Record<string, Modo>>> = {
  Usuario: { email: 'FIJO', nombre: 'AZAR' },
  EnlaceAcceso: { email: 'FIJO' },
  Sesion: { dispositivo: 'AZAR' },
  CorreoAutorizado: { email: 'FIJO' },
  EnlaceDemo: { nota: 'AZAR', secreto: 'AZAR' },
  Confirmacion: { emailNuevo: 'FIJO', emailAnterior: 'FIJO' },
  Invitacion: { email: 'FIJO' },
  Proceso: { nombre: 'AZAR', notaFase: 'AZAR' },
  Herencia: { nombre: 'AZAR', fallecidoNombre: 'AZAR', reglaDecide: 'AZAR' },
  Participante: { nombre: 'AZAR', email: 'FIJO' },
  Bien: { nombre: 'AZAR', descripcion: 'AZAR', valorCent: 'AZAR', cargaCent: 'AZAR', gravamenCent: 'AZAR', refCatastral: 'AZAR', direccion: 'AZAR', lat: 'AZAR', lon: 'AZAR' },
  DatoExterno: { contenido: 'AZAR' },
  Adjunto: { nombre: 'AZAR' },
  Deuda: { concepto: 'AZAR', importeCent: 'AZAR' },
  Comentario: { texto: 'AZAR' },
  InventarioVersion: { contenido: 'AZAR', motivoSinConfirmar: 'AZAR' },
  Alegacion: { sobre: 'AZAR', texto: 'AZAR', valorCent: 'AZAR', valorAntesCent: 'AZAR' },
  AlegacionPaso: { texto: 'AZAR', valorCent: 'AZAR' },
  Acuerdo: { propuesta: 'AZAR' },
  AcuerdoParte: { motivo: 'AZAR' },
  Condicion: { importeCent: 'AZAR', titular: 'AZAR', clausula: 'AZAR' },
  EnvioPreferencias: { aportacionMaxCent: 'AZAR' },
  Preferencia: { nivel: 'AZAR', puntos: 'AZAR', compartiria: 'AZAR', motivo: 'AZAR' },
  DecisionBien: { motivo: 'AZAR' },
  Mensaje: { texto: 'AZAR' },
  Propuesta: { entrada: 'AZAR', resultado: 'AZAR', motivoAjuste: 'AZAR', motivosDestino: 'AZAR' },
  RespuestaCompartir: { acepta: 'AZAR' },
  Encuentro: { lugar: 'AZAR', resumen: 'AZAR' },
};

/** Textos y números que se quedan en claro a propósito, aparte de los identificadores. Un campo nuevo tiene que estar en una de las dos listas. */
export const EN_CLARO: Partial<Record<Prisma.ModelName, string[]>> = {
  ClaveDatos: ['envuelta'],
  Limite: ['clave'],
  Usuario: ['idioma', 'fotoClave'],
  EnlaceAcceso: ['hash'],
  EnlaceDemo: ['hash', 'usos'],
  Sesion: ['hash'],
  Confirmacion: ['hash', 'hashAnular'],
  Invitacion: ['hash'],
  // El registro solo guarda identificadores
  Evento: ['accion', 'datos', 'visibilidad'],
  DatoExterno: ['fuente'],
  Adjunto: ['mime', 'clave'],
  Alegacion: ['herencias'],
  Propuesta: ['versionMotor'],
  Aceptacion: ['conformes'],
  Intercambio: ['da', 'recibe'],
  Encuentro: ['asistentes'],
  Mensaje: ['n'],
  Conversacion: ['leidoHasta'],
};
