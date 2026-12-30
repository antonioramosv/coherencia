import type { Bien, Centimos, Nivel, Preferencias, Proceso, Propuesta } from '../src/index.js';
import calculadas from './propuestas.json' with { type: 'json' };
import casa from './fotos/casa.svg';
import coche from './fotos/coche.svg';
import finca from './fotos/finca.svg';
import joyas from './fotos/joyas.svg';
import piano from './fotos/piano.svg';
import piso from './fotos/piso.svg';
import reloj from './fotos/reloj.svg';

/** Familias inventadas. Los importes son los de los casos A y C de la especificación (sección 4.7). */
export interface Caso {
  proceso: Omit<Proceso, 'hasta'>;
  bienes: Bien[];
  dineroCent: Centimos;
  parteCent: Centimos;
  personas: { id: string; nombre: string; preferencias: Preferencias }[];
}

const preferencias = (aportaEuros: number, niveles: Record<string, Nivel>, motivos: Preferencias['motivos'] = {}): Preferencias => ({
  niveles,
  motivos,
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
      foto: { url: piso, alt: 'Fachada del piso, con galerías blancas y portal verde' },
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
      foto: { url: finca, alt: 'La finca, con robles, un cobertizo y el río al fondo' },
      descripcion: 'Prado con robles junto al río y un cobertizo pequeño.',
      datos: [
        { etiqueta: 'Superficie', valor: '4.300 m²' },
        { etiqueta: 'Uso', valor: 'Agrario' },
      ],
      fuenteDatos: 'Catastro, 3 de diciembre de 2026',
      condiciones: [{ texto: 'La finca no se puede vender: tiene que quedarse en la familia.', clausula: 'Testamento, cláusula cuarta', introducidaPor: 'Marta' }],
      recuerdos: [{ id: '3', autor: 'Carla', texto: 'Aquí aprendimos a nadar.' }],
    },
    {
      id: 'coche',
      nombre: 'Coche',
      categoria: 'vehiculo',
      valorCent: 1_200_000,
      origenValor: 'estimacion_acordada',
      fechaValor: '2026-12-10',
      foto: { url: coche, alt: 'Coche clásico verde aparcado frente al garaje' },
      descripcion: 'Restaurado en 2019. Tiene la inspección en regla.',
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
      foto: { url: joyas, alt: 'Joyero abierto con un collar de perlas, un anillo y unos pendientes' },
      descripcion: 'Collar de perlas, anillo de pedida y pendientes. Van juntos, en el joyero.',
      recuerdos: [{ id: '4', autor: 'Ana', texto: 'Se ponía las perlas para ir al teatro.' }],
    },
    {
      id: 'piano',
      nombre: 'Piano',
      categoria: 'mueble',
      valorCent: 300_000,
      origenValor: 'estimacion_coordinador',
      fechaValor: '2026-12-10',
      foto: { url: piano, alt: 'Piano vertical de madera con una partitura abierta' },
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
      foto: { url: reloj, alt: 'Reloj de bolsillo dorado sobre una carta' },
      descripcion: 'Reloj de bolsillo del abuelo, de oro. Funciona.',
      recuerdos: [{ id: '5', autor: 'Bruno', texto: 'El abuelo me dejaba darle cuerda.' }],
    },
  ],
  personas: [
    {
      id: 'ana',
      nombre: 'Ana',
      preferencias: preferencias(50_000, { piso: 'mucho', joyas: 'gustaria', piano: 'gustaria', reloj: 'igual', coche: 'no' }, { piso: { texto: 'Me gustaría vivir aquí.', compartido: true } }),
    },
    { id: 'bruno', nombre: 'Bruno', preferencias: preferencias(0, { piso: 'mucho', finca: 'gustaria', reloj: 'gustaria', joyas: 'igual', piano: 'igual', coche: 'igual' }) },
    { id: 'carla', nombre: 'Carla', preferencias: preferencias(0, { coche: 'mucho', joyas: 'mucho', piano: 'gustaria', finca: 'igual', reloj: 'igual', piso: 'igual' }) },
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
      foto: { url: piso, alt: 'Fachada del piso, con galerías blancas y portal verde' },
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
      foto: { url: casa, alt: 'Casa de piedra con tejado rojo y flores en las ventanas' },
      descripcion: 'Casa de piedra con jardín, donde vivieron los abuelos.',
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

/** Lo que verían esas personas con sus preferencias iniciales, según el motor (`test/demo.test.ts`). */
export const propuestaDe = (caso: IdCaso, yo: string): Propuesta => {
  const { explicacion, satisfaccion, porHerencia, ...x } = calculadas[caso].vistas.find((v) => v.yo === yo)!;
  return {
    version: 1,
    publicadaEn: '2027-02-01',
    yo: x.yo,
    optimo: calculadas[caso].optimo,
    explicacion,
    satisfaccion,
    porHerencia,
    personas: calculadas[caso].personas.map(({ bienesIds, ...p }) => ({ ...p, bienes: bienesIds.map((id) => casos[caso].bienes.find((b) => b.id === id)!) })),
  };
};
