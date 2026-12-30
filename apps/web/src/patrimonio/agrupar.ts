/** Junta los puntos que en pantalla quedarían encima unos de otros. */
export const agrupar = <T>(puntos: T[], enPantalla: (p: T) => { x: number; y: number }, distancia = 44): T[][] => {
  const grupos: { x: number; y: number; suyos: T[] }[] = [];
  for (const p of puntos) {
    const { x, y } = enPantalla(p);
    const g = grupos.find((q) => Math.hypot(q.x - x, q.y - y) < distancia);
    if (g) g.suyos.push(p);
    else grupos.push({ x, y, suyos: [p] });
  }
  return grupos.map((g) => g.suyos);
};
