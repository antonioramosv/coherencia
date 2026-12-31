import { useId } from 'react';
import { t } from '../textos/index.ts';
import { BIENES } from './ejemplo.ts';

/** El símbolo, hecho con las fotos. Cuánto ocupa cada una y a qué lado del centro queda la foto. */
const [C, FUERA, DENTRO, SEPARA] = [300, 292, 158, 4];
const TROZOS = [['Piso', 72], ['Coche', 58], ['Finca', 76], ['Reloj', 48], ['Joyas', 56], ['Piano', 50]] as const;
const en = (r: number, grados: number) => {
  const a = (grados * Math.PI) / 180;
  return [C + r * Math.sin(a), C - r * Math.cos(a)];
};

const PIEZAS = TROZOS.map(([id, grados], i) => {
  const desde = TROZOS.slice(0, i).reduce((s, [, g]) => s + g, -30);
  // La separación es igual de ancha por dentro que por fuera
  const [f, d] = [FUERA, DENTRO].map((r) => ((SEPARA / r) * 180) / Math.PI);
  const [a, b, c, e] = [en(FUERA, desde + f), en(FUERA, desde + grados - f), en(DENTRO, desde + grados - d), en(DENTRO, desde + d)];
  const medios = [en(FUERA, desde + grados / 2), en(DENTRO, desde + grados / 2)];
  // El cardinal que pilla dentro ensancha la caja; con el punto medio basta para estos trozos
  const xs = [a, b, c, e, ...medios].map((p) => p[0]);
  const ys = [a, b, c, e, ...medios].map((p) => p[1]);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  const lado = Math.max(Math.max(...xs) - x, Math.max(...ys) - y) + 16;
  const [sx, sy] = [Math.sin(((desde + grados / 2) * Math.PI) / 180), -Math.cos(((desde + grados / 2) * Math.PI) / 180)];
  return {
    id, sx, sy, lado,
    x: (Math.min(...xs) + Math.max(...xs)) / 2 - lado / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 - lado / 2,
    d: `M${a}A${FUERA} ${FUERA} 0 0 1 ${b}L${c}A${DENTRO} ${DENTRO} 0 0 0 ${e}Z`,
  };
});

export const Anillo = () => {
  const id = useId();
  return (
    <svg viewBox="0 0 600 600" role="img" aria-label={t('inicio.anillo', { bienes: new Intl.ListFormat('es').format(TROZOS.map(([x]) => x.toLowerCase())) })} className="block w-full overflow-visible">
      {PIEZAS.map((p, i) => (
        <g key={p.id} className="pieza" style={{ '--x': `${p.sx * 90}px`, '--y': `${p.sy * 90}px`, animationDelay: `${i * 90}ms` } as object}>
          <clipPath id={`${id}${i}`}><path d={p.d} /></clipPath>
          <image href={BIENES.find((b) => b.id === p.id)!.foto} x={p.x} y={p.y} width={p.lado} height={p.lado} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id}${i})`} />
        </g>
      ))}
    </svg>
  );
};
