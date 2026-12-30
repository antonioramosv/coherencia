import { createContext, useContext, type ReactNode } from 'react';
import { es, type Textos } from './es.js';

const Contexto = createContext<Textos>(es);

export const ProveedorTextos = ({ textos, children }: { textos: Textos; children: ReactNode }) => <Contexto value={textos}>{children}</Contexto>;
export const useTextos = (): Textos => useContext(Contexto);
