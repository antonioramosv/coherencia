import { config } from '../config.ts';

const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ESTILO = 'margin:0 0 20px;font:17px/1.55 Figtree,Helvetica,Arial,sans-serif;color:#2b1a3d';

const esNuestra = (p: string) => /^\S+$/.test(p) && (p === config.appUrl || p.startsWith(`${config.appUrl}/`));
/** Solo se enlaza a la propia app: lo que haya escrito alguien se queda en texto. */
const enlazar = (p: string) => p.split(/(\s+)/).map((x) => (esNuestra(x) ? `<a href="${escapar(x)}" style="color:#2b1a3d">${escapar(x)}</a>` : escapar(x))).join('');

/**
 * El nombre de quien escribe, para un correo que llega a alguien que quizá no lo conoce. Sin puntos que un programa
 * de correo pueda convertir en un enlace, ni sitio para colar un mensaje propio.
 */
export const enCorreo = (nombre: string) =>
  nombre.replace(/\.(?=\S)/g, '. ').replace(/[^\p{L}\p{M}\s.'’ªº-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 60).trim() || 'Una persona';

/** El mismo texto del correo, con el enlace como botón. Sin imágenes ni nada que cargar de fuera: no se sabe quién lo abre. */
export const enHtml = (asunto: string, texto: string, boton = 'Abrir Coherencia') => {
  const parrafos = texto.trim().split(/\n{2,}/).map((p) =>
    esNuestra(p)
      ? `<p style="margin:28px 0"><a href="${escapar(p)}" style="display:inline-block;padding:14px 24px;border-radius:8px;background:#2b1a3d;color:#ffffff;font:600 17px Figtree,Helvetica,Arial,sans-serif;text-decoration:none">${escapar(boton)}</a></p>`
      : `<p style="${ESTILO}">${enlazar(p)}</p>`);
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapar(asunto)}</title></head><body style="margin:0;background:#ffffff"><div style="max-width:560px;margin:0 auto;padding:32px 20px"><p style="margin:0 0 28px;font:700 22px Figtree,Helvetica,Arial,sans-serif;color:#2b1a3d">coherencia</p>${parrafos.join('')}</div></body></html>`;
};
