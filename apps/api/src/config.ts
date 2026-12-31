export const config = {
  get databaseUrl() {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('Falta DATABASE_URL');
    return url;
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
