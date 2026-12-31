export const esLocal = (u: URL) => ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
/** En este ordenador y sin publicar. */
export const enLocal = () => process.env.NODE_ENV !== 'production' && esLocal(new URL(config.appUrl));

/** Quién administra se decide solo en la configuración: nadie puede dárselo desde la app ni desde la base de datos. */
export const administra = (email: string) => config.administradores.includes(email);

/** Lo que sería un agujero en un servidor publicado impide arrancar. */
export const comprobarConfiguracion = () => {
  if (enLocal()) return;
  const falla = (que: string): never => { throw new Error(`Configuración insegura: ${que}`); };
  if (!config.appUrl.startsWith('https://')) falla('APP_URL tiene que empezar por https://');
  void config.claveMaestra;
  if (config.secretoTareas && config.secretoTareas.length < 32) falla('CRON_SECRET necesita al menos 32 caracteres. Se crea con: openssl rand -base64 32');
  const base = new URL(config.databaseUrl);
  if (!esLocal(base) && base.searchParams.get('sslmode') !== 'verify-full') falla('DATABASE_URL necesita sslmode=verify-full, para que nadie pueda hacerse pasar por la base de datos');
};

export const config = {
  get databaseUrl() {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('Falta DATABASE_URL');
    // Neon la entrega con «require», que no comprueba quién responde
    return url.replace(/([?&]sslmode)=require\b/, '$1=verify-full');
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
  /** Aparte de la dirección, para no tener que codificar sus signos. */
  get smtpAcceso() {
    const [user, pass] = [process.env.SMTP_USUARIO, process.env.SMTP_CLAVE];
    return user && pass ? { user, pass } : undefined;
  },
  get correoDe() {
    return process.env.CORREO_DE ?? 'Coherencia <hola@coherencia.local>';
  },
  /** Carpeta privada de fotos y documentos. */
  get carpetaArchivos() {
    return process.env.ARCHIVOS_DIR ?? 'archivos';
  },
  /** Almacén compatible con S3, con los nombres que pone Neon. Si está, los archivos van ahí y no a la carpeta. */
  get s3() {
    const { AWS_ENDPOINT_URL_S3: url, AWS_ACCESS_KEY_ID: accessKeyId, AWS_SECRET_ACCESS_KEY: secretAccessKey, AWS_REGION: region = 'us-east-1' } = process.env;
    return url && accessKeyId && secretAccessKey ? { url: `${url.replace(/\/$/, '')}/${process.env.S3_CUBO ?? 'archivos'}`, accessKeyId, secretAccessKey, region } : undefined;
  },
  /** Mapa base. Por defecto, el del Instituto Geográfico Nacional. */
  get mapaUrl() {
    return (
      process.env.MAPA_URL ??
      'https://www.ign.es/wmts/ign-base?service=WMTS&request=GetTile&version=1.0.0&layer=IGNBaseTodo&style=default&tilematrixset=GoogleMapsCompatible&format=image/jpeg&tilematrix={z}&tilerow={y}&tilecol={x}'
    );
  },
  /** Por ahora solo entra quien recibe una invitación. Con REGISTRO=abierto, cualquiera. */
  get registroAbierto() {
    return process.env.REGISTRO === 'abierto';
  },
  /** Correos que administran, separados por comas. */
  get administradores() {
    return (process.env.ADMINISTRADORES ?? '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  },
  /** A quién llega el formulario de contacto. Nunca se enseña: ni en la web, ni en una respuesta, ni en un correo a otra persona. */
  get contacto() {
    return process.env.CONTACTO || undefined;
  },
  /** Correos de acceso al día para quien todavía no tiene cuenta, entre todos. */
  get altasAlDia() {
    return Number(process.env.ALTAS_AL_DIA ?? 200);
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
