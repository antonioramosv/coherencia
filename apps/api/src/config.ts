/** En este ordenador y sin publicar. */
export const enLocal = () => process.env.NODE_ENV !== 'production' && ['localhost', '127.0.0.1'].includes(new URL(config.appUrl).hostname);

export const config = {
  get databaseUrl() {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('Falta DATABASE_URL');
    return url;
  },
  /** Con ella se abre la clave que cifra los datos. Se guarda aparte de la base de datos: sin ella no hay forma de leerlos. */
  get claveMaestra() {
    if (process.env.CLAVE_MAESTRA) return process.env.CLAVE_MAESTRA;
    if (!enLocal()) throw new Error('Falta CLAVE_MAESTRA');
    // Conocida por cualquiera: solo sirve para datos inventados
    return Buffer.alloc(32, 'solo para desarrollo').toString('base64');
  },
  /** Solo mientras se cambia la maestra. */
  get claveMaestraAnterior() {
    return process.env.CLAVE_MAESTRA_ANTERIOR;
  },
  get appUrl() {
    return process.env.APP_URL ?? 'http://localhost:5173';
  },
  get smtpUrl() {
    return process.env.SMTP_URL ?? 'smtp://localhost:1025';
  },
  get correoDe() {
    return process.env.CORREO_DE ?? 'Coherencia <hola@coherencia.local>';
  },
  /** Carpeta privada de fotos y documentos. */
  get carpetaArchivos() {
    return process.env.ARCHIVOS_DIR ?? 'archivos';
  },
  /** Mapa base. Por defecto, el del Instituto Geográfico Nacional. */
  get mapaUrl() {
    return (
      process.env.MAPA_URL ??
      'https://www.ign.es/wmts/ign-base?service=WMTS&request=GetTile&version=1.0.0&layer=IGNBaseTodo&style=default&tilematrixset=GoogleMapsCompatible&format=image/jpeg&tilematrix={z}&tilerow={y}&tilecol={x}'
    );
  },
  /** Sin él, nadie puede lanzar las tareas diarias. */
  get secretoTareas() {
    return process.env.CRON_SECRET;
  },
  get proxies() {
    return Number(process.env.PROXIES ?? 0);
  },
  /** Fuera de una URL https, el navegador no guardaría una cookie segura. */
  get cookieSegura() {
    return this.appUrl.startsWith('https:');
  },
};
