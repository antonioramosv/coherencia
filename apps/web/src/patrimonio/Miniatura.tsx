import type { Bien } from '@coherencia/comun';
import { type Categoria, Imagen } from '@coherencia/ui';

/** La foto del bien, o el dibujo de su categoría. */
export const Miniatura = ({ foto, categoria }: { foto?: string; categoria: Bien['categoria'] }) => (
  <span className="block overflow-hidden rounded-lg"><Imagen decorativa bien={{ categoria: categoria.toLowerCase() as Categoria, foto: foto ? { url: foto, alt: '' } : undefined }} /></span>
);
