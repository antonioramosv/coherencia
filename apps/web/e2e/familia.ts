import { readFileSync } from 'node:fs';
import { type Browser, expect, type Page } from '@playwright/test';
import { aceptar, apiDe, entrar, otraPersona } from './ayuda.ts';

type Bien = [nombre: string, categoria: string, euros: number, herencia?: number, foto?: string];
type Elige = Record<string, 'MUCHO' | 'GUSTARIA' | 'NO'>;

/** Una familia con las preferencias enviadas y la fase cerrada, como en los casos de la especificación. */
export const preparar = async (page: Page, browser: Browser, d: { familia: string; regla?: object; herencias?: string[]; bienes: Bien[]; personas: { nombre: string; aporta: number; elige: Elige }[] }) => {
  // Distinto en cada archivo y en cada reintento
  const n = Date.now().toString(36);
  await entrar(page, `coordina.p${n}@ejemplo.es`);
  const api = apiDe(page);
  const [primera, ...otras] = d.herencias ?? ['Herencia'];
  const { id } = await api('POST', 'procesos', { nombre: d.familia, miNombre: 'Marta', herencia: { nombre: primera, fallecidoNombre: 'Rosa', territorio: 'GALICIA', ...d.regla } });
  for (const nombre of otras) await api('POST', `procesos/${id}/herencias`, { nombre, fallecidoNombre: 'Luis', territorio: 'GALICIA' });
  const correo = (nombre: string) => `${nombre.toLowerCase()}.p${n}@ejemplo.es`;
  const ids: string[] = [];
  for (const x of d.personas) ids.push((await api('POST', `procesos/${id}/participantes`, { nombre: x.nombre, email: correo(x.nombre), rol: 'HEREDERO' })).id);
  const { herencias } = await api('GET', `procesos/${id}`);
  for (const h of herencias) await api('PUT', `procesos/${id}/herencias/${h.id}/cuotas`, { version: h.version, cuotas: ids.map((participanteId) => ({ participanteId, num: 1, den: ids.length })) });
  const bienes: Record<string, string> = {};
  for (const [nombre, categoria, euros, h = 0, foto] of d.bienes) {
    const herenciaId = herencias.find((x: { nombre: string }) => x.nombre === [primera, ...otras][h]).id;
    bienes[nombre] = (await api('POST', `procesos/${id}/bienes`, { nombre, categoria, valorCent: euros * 100, origenValor: 'ESTIMACION_COORDINADOR', fechaValor: '2026-12-01', herencias: [{ herenciaId, num: 1, den: 1 }] })).id;
    if (foto) {
      const r = await page.request.post(`/api/procesos/${id}/bienes/${bienes[nombre]}/adjuntos`, { multipart: { tipo: 'FOTO', paraTodos: 'true', archivo: { name: foto, mimeType: 'image/jpeg', buffer: readFileSync(new URL(`../../../packages/ui/demo/fotos/${foto}`, import.meta.url)) } } });
      expect(r.ok()).toBe(true);
    }
  }
  await api('POST', `procesos/${id}/fase`, { a: 'INVENTARIO' });
  const paginas: Page[] = [];
  for (const x of d.personas) {
    const p = await otraPersona(browser);
    await aceptar(p, correo(x.nombre));
    paginas.push(p);
  }
  await api('POST', `procesos/${id}/fase`, { a: 'PREFERENCIAS', motivo: 'Lo han visto en casa.' });
  for (const [i, x] of d.personas.entries())
    await apiDe(paginas[i])('PUT', `procesos/${id}/preferencias`, { version: null, enviar: true, aportacionMaxCent: x.aporta * 100, bienes: Object.entries(x.elige).map(([b, nivel]) => ({ bienId: bienes[b], nivel })) });
  await api('POST', `procesos/${id}/fase`, { a: 'PROPUESTA' });
  await page.goto(`/procesos/${id}`);
  return { id, paginas, ids, bienes };
};
export const CASO_4_7 = (aportan: [number, number, number]) => ({
  bienes: [['Piso', 'INMUEBLE', 150_000, 0, 'piso.jpg'], ['Finca', 'INMUEBLE', 60_000, 0, 'finca.jpg'], ['Coche', 'VEHICULO', 12_000, 0, 'coche.jpg'], ['Joyas', 'JOYA', 9_000, 0, 'joyas.jpg'], ['Piano', 'MUEBLE', 3_000, 0, 'piano.jpg'], ['Reloj', 'JOYA', 6_000, 0, 'reloj.jpg'], ['Cuenta', 'DINERO', 90_000]] as Bien[],
  personas: [
    { nombre: 'Ana', aporta: aportan[0], elige: { Piso: 'MUCHO', Joyas: 'GUSTARIA' } as Elige },
    { nombre: 'Bruno', aporta: aportan[1], elige: { Finca: 'MUCHO', Reloj: 'MUCHO', Piso: 'GUSTARIA' } as Elige },
    { nombre: 'Carla', aporta: aportan[2], elige: { Coche: 'MUCHO', Joyas: 'MUCHO', Piano: 'GUSTARIA' } as Elige },
  ],
});
