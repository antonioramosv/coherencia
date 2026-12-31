import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });
it('la solicitud va al correo de contacto, con el de la persona ya escrito', async () => {
  vi.stubEnv('VITE_CONTACTO', 'contacto@ejemplo.es');
  const u = new URL((await import('../src/contacto.ts')).pedirAcceso('ana+1@ejemplo.es')!);
  expect(u.pathname).toBe('contacto@ejemplo.es');
  expect(u.searchParams.get('subject')).toBe('Solicitud de acceso a Coherencia');
  expect(u.searchParams.get('body')).toContain('ana+1@ejemplo.es');
});
it('sin correo configurado no se ofrece', async () => {
  vi.stubEnv('VITE_CONTACTO', '');
  expect((await import('../src/contacto.ts')).pedirAcceso('ana@ejemplo.es')).toBeUndefined();
});
