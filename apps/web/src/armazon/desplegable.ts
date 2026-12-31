import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';

/** Panel que se abre con un botón. Se cierra con Escape, al pulsar o salir fuera y al cambiar de página. */
export const useDesplegable = () => {
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const { key } = useLocation();
  useEffect(() => setAbierto(false), [key]);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: PointerEvent) => { if (!caja.current?.contains(e.target as Node)) setAbierto(false); };
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') { setAbierto(false); boton.current?.focus(); } };
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('pointerdown', fuera); document.removeEventListener('keydown', tecla); };
  }, [abierto]);
  return {
    abierto,
    cerrar: () => setAbierto(false),
    caja: { ref: caja, onBlur: (e: React.FocusEvent) => { if (e.relatedTarget && !caja.current?.contains(e.relatedTarget)) setAbierto(false); } },
    boton: { ref: boton, type: 'button' as const, 'aria-expanded': abierto, onClick: () => setAbierto(!abierto) },
  };
};
