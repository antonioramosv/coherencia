/** El anillo que se cierra con una pieza ajustada. `claro`, sobre fondo oscuro. */
export const Simbolo = ({ claro = false }: { claro?: boolean }) => (
  <svg className={`co-simbolo ${claro ? 'co-simbolo-claro' : ''}`} viewBox="0 0 120 120" aria-hidden="true">
    <path d="M95.44 89.32A46 46 0 1 1 91.49 26.47" />
    <path d="M96.35 31.81A46 46 0 0 1 99.59 83.42" />
  </svg>
);

export const Logotipo = ({ claro = false }: { claro?: boolean }) => (
  <span className="co-logotipo">
    <Simbolo claro={claro} />
    coherencia
  </span>
);
