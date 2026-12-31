import type { Bien, Centimos, Nivel, ParteDe, Preferencias, Proceso, Propuesta, ReglaCierre } from '../src/index.js';
import calculadas from './propuestas.json' with { type: 'json' };
import casa from './fotos/casa.jpg';
import coche from './fotos/coche.jpg';
import finca from './fotos/finca.jpg';
import joyas from './fotos/joyas.jpg';
import piano from './fotos/piano.jpg';
import piso from './fotos/piso.jpg';
import reloj from './fotos/reloj.jpg';

/** Familias inventadas. Los importes son los de los casos A y C de la especificación (sección 4.7). */
export interface Caso {
  proceso: Omit<Proceso, 'hasta'>;
  bienes: Bien[];
  dineroCent: Centimos;
  parteCent: Centimos;
  personas: { id: string; nombre: string; preferencias: Preferencias }[];
}

const preferencias = (aportaEuros: number, niveles: Record<string, Nivel>, motivos: Preferencias['motivos'] = {}, compartiria: string[] = []): Preferencias => ({
  niveles,
  motivos,
  compartiria,
  aportacionMaxCent: aportaEuros * 100,
});

const carmen: Caso = {
  proceso: { nombre: 'Herencia de Carmen', coordina: 'Marta', coordinaYHereda: false },
  dineroCent: 9_000_000,
  parteCent: 11_000_000,
  bienes: [
    {
      id: 'piso',
      nombre: 'Piso',
      categoria: 'inmueble',
      valorCent: 15_000_000,
      origenValor: 'tasacion',
      fechaValor: '2026-11-12',
      foto: { url: piso, alt: 'Rincón del comedor del piso, con una mesa redonda de madera y plantas' },
      descripcion: 'Segundo piso con galería, tres habitaciones y trastero. Está vacío desde septiembre.',
      datos: [
        { etiqueta: 'Superficie', valor: '92 m²' },
        { etiqueta: 'Año', valor: '1964' },
        { etiqueta: 'Uso', valor: 'Residencial' },
      ],
      fuenteDatos: 'Catastro, 3 de diciembre de 2026',
      recuerdos: [
        { id: '1', autor: 'Bruno', texto: 'Los domingos de lluvia jugando a las cartas en la galería.' },
        { id: '2', autor: 'Ana', texto: 'Mamá regaba las plantas cantando.' },
      ],
    },
    {
      id: 'finca',
      nombre: 'Finca',
      categoria: 'inmueble',
      valorCent: 6_000_000,
      origenValor: 'valor_referencia',
      fechaValor: '2026-12-01',
      foto: { url: finca, alt: 'Ladera verde de la finca, con un cortado de roca y un camino al fondo' },
      descripcion: 'Prado en ladera, con acceso por camino.',
      datos: [
        { etiqueta: 'Superficie', valor: '4.300 m²' },
        { etiqueta: 'Uso', valor: 'Agrario' },
      ],
      fuenteDatos: 'Catastro, 3 de diciembre de 2026',
      condiciones: [{ texto: 'La finca no se puede vender: tiene que quedarse en la familia.', clausula: 'Testamento, cláusula cuarta', introducidaPor: 'Marta' }],
      recuerdos: [{ id: '3', autor: 'Carla', texto: 'Subíamos con el abuelo a ver amanecer.' }],
    },
    {
      id: 'coche',
      nombre: 'Coche',
      categoria: 'vehiculo',
      valorCent: 1_200_000,
      origenValor: 'estimacion_acordada',
      fechaValor: '2026-12-10',
      foto: { url: coche, alt: 'Coche clásico naranja, visto de lado, con algo de óxido en la chapa' },
      descripcion: 'Funciona y tiene la inspección en regla. La chapa necesita un repaso.',
      datos: [
        { etiqueta: 'Año', valor: '1968' },
        { etiqueta: 'Kilómetros', valor: '84.000' },
      ],
      recuerdos: [],
    },
    {
      id: 'joyas',
      nombre: 'Joyas',
      categoria: 'joya',
      valorCent: 900_000,
      origenValor: 'tasacion',
      fechaValor: '2026-11-20',
      foto: { url: joyas, alt: 'Collar de perlas en su estuche' },
      descripcion: 'Collar de perlas, anillo de pedida y pendientes. Van juntos.',
      recuerdos: [{ id: '4', autor: 'Ana', texto: 'Se ponía las perlas para ir al teatro.' }],
    },
    {
      id: 'piano',
      nombre: 'Piano',
      categoria: 'mueble',
      valorCent: 300_000,
      origenValor: 'estimacion_coordinador',
      fechaValor: '2026-12-10',
      foto: { url: piano, alt: 'Teclado de un piano antiguo de madera oscura' },
      descripcion: 'Piano vertical. Necesita afinarse, y hay que contar con el transporte.',
      recuerdos: [],
    },
    {
      id: 'reloj',
      nombre: 'Reloj',
      categoria: 'recuerdo',
      valorCent: 600_000,
      origenValor: 'tasacion',
      fechaValor: '2026-11-20',
      foto: { url: reloj, alt: 'Reloj de bolsillo de plata colgado de su cadena' },
      descripcion: 'Reloj de bolsillo del abuelo, de plata. Funciona.',
      recuerdos: [{ id: '5', autor: 'Bruno', texto: 'El abuelo me dejaba darle cuerda.' }],
    },
  ],
  personas: [
    {
      id: 'ana',
      nombre: 'Ana',
      preferencias: preferencias(50_000, { piso: 'mucho', joyas: 'mucho', piano: 'gustaria', reloj: 'igual', coche: 'no' }, { piso: { texto: 'Me gustaría vivir aquí.', compartido: true } }, ['joyas']),
    },
    { id: 'bruno', nombre: 'Bruno', preferencias: preferencias(0, { piso: 'mucho', finca: 'gustaria', reloj: 'gustaria', joyas: 'igual', piano: 'igual', coche: 'igual' }) },
    { id: 'carla', nombre: 'Carla', preferencias: preferencias(0, { coche: 'mucho', joyas: 'mucho', piano: 'gustaria', finca: 'igual', reloj: 'igual', piso: 'igual' }, {}, ['joyas']) },
  ],
};

const manuelYRosa: Caso = {
  proceso: { nombre: 'Herencias de Manuel y Rosa', coordina: 'Ana', coordinaYHereda: true },
  dineroCent: 2_000_000,
  parteCent: 20_000_000,
  bienes: [
    {
      id: 'piso',
      nombre: 'Piso',
      categoria: 'inmueble',
      valorCent: 20_000_000,
      origenValor: 'tasacion',
      fechaValor: '2026-11-12',
      herencia: 'Herencia del padre',
      foto: { url: piso, alt: 'Rincón del comedor del piso, con una mesa redonda de madera y plantas' },
      descripcion: 'Primer piso con galería, en el centro. La herencia de Manuel lleva abierta desde 2017.',
      datos: [
        { etiqueta: 'Superficie', valor: '108 m²' },
        { etiqueta: 'Año', valor: '1971' },
      ],
      fuenteDatos: 'Catastro, 3 de diciembre de 2026',
      recuerdos: [],
    },
    {
      id: 'casa',
      nombre: 'Casa',
      categoria: 'inmueble',
      valorCent: 18_000_000,
      origenValor: 'tasacion',
      fechaValor: '2026-11-14',
      herencia: 'Herencia de la madre',
      foto: { url: casa, alt: 'Casa blanca con tejado oscuro y un arce en otoño delante' },
      descripcion: 'Casa con jardín, donde vivieron los abuelos.',
      datos: [
        { etiqueta: 'Superficie', valor: '140 m²' },
        { etiqueta: 'Año', valor: '1932' },
      ],
      fuenteDatos: 'Catastro, 3 de diciembre de 2026',
      recuerdos: [{ id: '6', autor: 'Bruno', texto: 'Las cenas de verano en el jardín.' }],
    },
  ],
  personas: [
    { id: 'ana', nombre: 'Ana', preferencias: preferencias(0, { piso: 'mucho', casa: 'gustaria' }) },
    { id: 'bruno', nombre: 'Bruno', preferencias: preferencias(0, { casa: 'mucho', piso: 'gustaria' }) },
  ],
};

export const casos = { carmen, manuelYRosa };
export type IdCaso = keyof typeof casos;

export const PLAZOS = { inventario: '2027-01-13', preferencias: '2027-01-27', aceptacion: '2027-02-17' };

/** Dos de las reglas con base legal, para ver cómo cambia la pantalla final. */
export const REGLAS = {
  todos: { tipo: 'unanimidad' },
  contador: {
    tipo: 'otra',
    nombre: 'Contador-partidor del testamento',
    explicacion: 'El testamento nombra a una persona para hacer el reparto, y decide ella. Vuestras respuestas le sirven para ajustarlo, pero no hace falta que estéis todos de acuerdo.',
    trasAlegar: 'El contador-partidor la tendrá en cuenta antes de decidir. Si el resultado te perjudica, podrás impugnarlo después.',
  },
} satisfies Record<string, ReglaCierre>;

/** Ana y Carla aceptarían compartirlo, y el motor lo ofrece como opción. */
export const BIEN_COMPARTIDO = 'joyas';

type Calculada = {
  optimo: boolean;
  avisos: string[];
  personas: (Omit<ParteDe, 'bienes'> & { bienes: { id: string; parte?: { num: number; den: number }; con?: string[] }[] })[];
  vistas: Pick<Propuesta, 'yo' | 'explicacion' | 'satisfaccion' | 'porHerencia'>[];
};

/** Lo que verían esas personas con sus preferencias iniciales, según el motor (`test/demo.test.ts`). */
export const propuestaDe = (caso: IdCaso, yo: string, compartiendo = false): Propuesta => {
  const c = (calculadas as Record<string, Calculada>)[compartiendo && caso === 'carmen' ? 'carmenCompartiendo' : caso];
  return {
    ...c.vistas.find((v) => v.yo === yo)!,
    version: compartiendo ? 2 : 1,
    publicadaEn: compartiendo ? '2027-02-05' : '2027-02-01',
    optimo: c.optimo,
    avisos: c.avisos,
    personas: c.personas.map((p) => ({
      ...p,
      bienes: p.bienes.map(({ id, parte, con = [] }) => ({
        ...casos[caso].bienes.find((b) => b.id === id)!,
        ...(parte && { compartido: { ...parte, con: con.map((x) => casos[caso].personas.find((q) => q.id === x)!.nombre) } }),
      })),
    })),
  };
};
