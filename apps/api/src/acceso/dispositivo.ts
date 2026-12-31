const NAVEGADORES: [RegExp, string][] = [[/Edg/, 'Edge'], [/OPR\//, 'Opera'], [/SamsungBrowser/, 'Samsung Internet'], [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari']];
const SISTEMAS: [RegExp, string][] = [[/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/Mac OS X|Macintosh/, 'Mac'], [/Linux|CrOS/, 'Linux']];

/** «Chrome en Windows». Lo justo para reconocerla: el resto de la cabecera no se guarda. */
export const nombreDispositivo = (agente = ''): string | null => {
  const de = (xs: [RegExp, string][]) => xs.find(([r]) => r.test(agente))?.[1];
  return [de(NAVEGADORES), de(SISTEMAS)].filter(Boolean).join(' en ') || null;
};
