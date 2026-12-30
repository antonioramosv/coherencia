import type { Bien, Entrada, Persona } from '../src/index.js';

const euros = (n: number) => n * 100;
const tercio = (personaId: string) => ({ personaId, num: 1, den: 3 });
const bien = (id: string, valor: number, herenciaId: string): Bien => ({
  id,
  nombre: id[0].toUpperCase() + id.slice(1),
  valorCent: euros(valor),
  herencias: [{ herenciaId, num: 1, den: 1 }],
  destino: 'repartir',
});
const persona = (id: string, aporta: number, puntos: Record<string, number>): Persona => ({
  id,
  nombre: id[0].toUpperCase() + id.slice(1),
  aportacionMaxCent: euros(aporta),
  puntos,
});

/** Sección 4.7 de la especificación. */
export const familia = (ana: number, bruno: number, carla: number): Entrada => ({
  herencias: [
    { id: 'h', nombre: 'Herencia', dineroCent: euros(90_000), deudasCent: 0, cuotas: ['ana', 'bruno', 'carla'].map(tercio) },
  ],
  personas: [
    persona('ana', ana, { piso: 50, finca: 5, coche: 5, joyas: 25, piano: 10, reloj: 5 }),
    persona('bruno', bruno, { piso: 20, finca: 50, coche: 10, joyas: 5, piano: 5, reloj: 10 }),
    persona('carla', carla, { piso: 10, finca: 15, coche: 30, joyas: 25, piano: 15, reloj: 5 }),
  ],
  bienes: [
    bien('piso', 150_000, 'h'),
    bien('finca', 60_000, 'h'),
    bien('coche', 12_000, 'h'),
    bien('joyas', 9_000, 'h'),
    bien('piano', 3_000, 'h'),
    bien('reloj', 6_000, 'h'),
  ],
});
export const casoA = () => familia(40_000, 0, 0);
export const casoB = () => familia(20_000, 20_000, 20_000);

const mitades = ['ana', 'bruno'].map((personaId) => ({ personaId, num: 1, den: 2 }));
/** Dos herencias que solo cuadran juntas. */
export const casoC = (): Entrada => ({
  herencias: [
    { id: 'padre', nombre: 'Herencia del padre', dineroCent: 0, deudasCent: 0, cuotas: mitades },
    { id: 'madre', nombre: 'Herencia de la madre', dineroCent: euros(20_000), deudasCent: 0, cuotas: mitades },
  ],
  personas: [persona('ana', 0, { piso: 70, casa: 30 }), persona('bruno', 0, { piso: 40, casa: 60 })],
  bienes: [bien('piso', 200_000, 'padre'), bien('casa', 180_000, 'madre')],
});
