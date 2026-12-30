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
  get proxies() {
    return Number(process.env.PROXIES ?? 0);
  },
  /** Fuera de una URL https, el navegador no guardaría una cookie segura. */
  get cookieSegura() {
    return this.appUrl.startsWith('https:');
  },
};
