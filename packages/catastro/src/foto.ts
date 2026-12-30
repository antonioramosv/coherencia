/**
 * Quita los metadatos de un JPEG, incluida la posición GPS, sin recomprimir la imagen.
 * Conserva los segmentos APP0 (JFIF) y APP14 (color). Devuelve null si no es un JPEG completo.
 */
export function limpiarJpeg(bytes: Uint8Array): Uint8Array | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const partes: Uint8Array[] = [bytes.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= bytes.length && bytes[i] === 0xff) {
    const marca = bytes[i + 1]!;
    if (marca === 0xff) {
      i += 1;
      continue;
    }
    if (marca === 0xda) {
      // Tras el fin de imagen puede haber otra incrustada con sus propios metadatos.
      const fin = finDeImagen(bytes, i);
      if (fin === null) return null;
      partes.push(bytes.subarray(i, fin));
      return new Uint8Array(Buffer.concat(partes));
    }
    const siguiente = i + 2 + ((bytes[i + 2]! << 8) | bytes[i + 3]!);
    const metadatos = (marca >= 0xe1 && marca <= 0xef && marca !== 0xee) || marca === 0xfe;
    if (!metadatos) partes.push(bytes.subarray(i, siguiente));
    i = siguiente;
  }
  return null;
}

function finDeImagen(bytes: Uint8Array, desde: number): number | null {
  for (let i = desde; i + 1 < bytes.length; i++) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xd9) return i + 2;
  }
  return null;
}
