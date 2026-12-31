import { expect, it } from 'vitest';
import { enHtml } from '../src/comun/plantilla.ts';

it('el correo lleva el enlace como botón, escapa lo que escriben las personas y no carga nada de fuera', () => {
  const html = enHtml('Hola', 'Hola:\n\n<img src=x onerror=1> te invita.\n\nhttp://localhost:5173/invitacion#abc-_1\n\nMás: http://localhost:5173/privacidad', 'Abrir la invitación');
  expect(html).toContain('href="http://localhost:5173/invitacion#abc-_1"');
  expect(html).toContain('>Abrir la invitación</a>');
  expect(html).toContain('<a href="http://localhost:5173/privacidad"');
  expect(html).not.toMatch(/<img|<script|src=(?!x)/);
});
