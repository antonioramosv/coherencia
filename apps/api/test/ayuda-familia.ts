import { expect } from 'vitest';
import { AccesoService } from '../src/acceso/acceso.service.ts';
import { documento } from '../src/app.ts';
import { crearBien, crearProceso, type Entorno, type Persona } from './ayuda.ts';

/** Un proceso con quien coordina y las personas que haga falta, para probar fases completas. */
export const familia = async (e: Entorno) => {
  e.app.get(AccesoService)['porIp'].clear();
  const marta = await e.entrar('marta');
  const p = await crearProceso(marta);
  const { id: martaId } = await e.prisma.participante.findFirstOrThrow({ where: { procesoId: p.id } });
  const unir = async (nombre: string, rol = 'HEREDERO', extra: object = {}) => {
    const persona = await e.entrar(nombre.toLowerCase());
    const id = await p.anadir({ nombre, rol, email: persona.email, ...extra });
    const { id: usuarioId } = await e.prisma.usuario.findUniqueOrThrow({ where: { email: persona.email } });
    await e.prisma.participante.update({ where: { id }, data: { usuarioId, estadoInvitacion: 'ACEPTADA' } });
    return { ...persona, id };
  };
  const post = async (a: Persona, ruta: string, d: object = {}) => (await a.agente.post(`${p.url}/${ruta}`).send(d).expect(201)).body.id as string;
  const cuotas = async (herenciaId: string, ids: string[]) => {
    const h = (await p.detalle()).herencias.find((x: { id: string }) => x.id === herenciaId);
    await marta.agente.put(`${p.url}/herencias/${herenciaId}/cuotas`).send({ version: h.version, cuotas: ids.map((participanteId) => ({ participanteId, num: 1, den: ids.length })) }).expect(204);
  };
  return {
    ...p, marta: { ...marta, id: martaId }, unir, post, cuotas,
    bien: (nombre: string, d: object = {}) => post(marta, 'bienes', crearBien(p.herenciaId, { nombre, ...d })),
    ver: async (a: Persona, ruta: string) => (await a.agente.get(`${p.url}/${ruta}`).expect(200)).body,
    fase: (a: string, d: object = {}) => marta.agente.post(`${p.url}/fase`).send({ a, ...d }),
    async abrirPreferencias() {
      await this.fase('INVENTARIO').expect(204);
      const r = await this.fase('PREFERENCIAS', { motivo: 'x' });
      expect(r.status, JSON.stringify(r.body)).toBe(204);
    },
  };
};
export type Familia = Awaited<ReturnType<typeof familia>>;

/** Todo lo que puede leer una persona, de todas las rutas de lectura de la API. */
export const leerTodo = async (e: Entorno, f: Familia, a: Persona, bienId: string) => {
  const alegaciones = (await a.agente.get(`${f.url}/alegaciones`)).body as { id: string }[];
  const rutas = Object.entries(documento(e.app).paths).filter(([r, m]) => 'get' in m && (r.includes('{procesoId}') || r === '/api/procesos' || r === '/api/yo/avisos')).map(([r]) => r);
  expect(rutas.length).toBeGreaterThan(10);
  const textos: string[] = [];
  for (const r of rutas) {
    const x = await a.agente.get(r.replace('{procesoId}', f.id).replace('{alegacionId}', alegaciones[0]?.id ?? bienId).replace(/\{\w+\}/g, bienId));
    textos.push(`${r} ${x.status} ${x.text ?? ''}`);
  }
  return textos;
};
