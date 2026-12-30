import { createRequire } from 'node:module';
import PDFDocument from 'pdfkit';

const { resolve } = createRequire(import.meta.url);
const FUENTES = {
  texto: resolve('@expo-google-fonts/figtree/400Regular/Figtree_400Regular.ttf'),
  media: resolve('@expo-google-fonts/figtree/600SemiBold/Figtree_600SemiBold.ttf'),
  fuerte: resolve('@expo-google-fonts/figtree/700Bold/Figtree_700Bold.ttf'),
};
export type Fuente = keyof typeof FUENTES;

/** Identidad «Encaje». Cuando esté aplicada en packages/comun/tema.css, estos valores deben coincidir. */
export const COLOR = {
  tinta: '#2b1a3d',
  suave: '#62566f',
  linea: '#d8d0e0',
  fondo: '#f6f3f8',
  dinero: '#f4d67a',
  personas: ['#f6a98a', '#97c1ea', '#b4d3a2', '#cbb4e3', '#e8b7c8', '#a9cfca', '#d9c3a0', '#b9bfd9'],
};
export const MARGEN = 56;
const PIE = 64;

export interface Columna {
  titulo: string;
  /** Proporción del ancho. */
  ancho: number;
  derecha?: boolean;
}
type Estructura = PDFKit.PDFStructureElement;

/** Dibujo del documento, siempre etiquetado para lectores de pantalla. */
export class Lienzo {
  readonly doc: PDFKit.PDFDocument;
  readonly ancho: number;
  private readonly fin: Promise<Uint8Array>;

  constructor(titulo: string, asunto: string, creado: Date) {
    this.doc = new PDFDocument({
      size: 'A4', margins: { top: MARGEN, left: MARGEN, right: MARGEN, bottom: PIE }, bufferPages: true, pdfVersion: '1.7', tagged: true, lang: 'es-ES', displayTitle: true,
      info: { Title: titulo, Subject: asunto, Creator: 'Coherencia', CreationDate: creado, ModDate: creado },
    });
    const trozos: Buffer[] = [];
    this.fin = new Promise((ok, ko) => this.doc.on('data', (t: Buffer) => trozos.push(t)).on('end', () => ok(new Uint8Array(Buffer.concat(trozos)))).on('error', ko));
    for (const [k, v] of Object.entries(FUENTES)) this.doc.registerFont(k, v);
    this.ancho = this.doc.page.width - 2 * MARGEN;
  }

  get y(): number { return this.doc.y; }
  set y(v: number) { this.doc.y = v; }

  letra(f: Fuente, tamano: number, color = COLOR.tinta): this {
    this.doc.font(f).fontSize(tamano).fillColor(color);
    return this;
  }
  alto(texto: string, f: Fuente, tamano: number, ancho = this.ancho): number {
    return this.letra(f, tamano).doc.heightOfString(texto, { width: ancho, lineGap: 2 });
  }
  /** Pasa de página si no cabe lo siguiente. */
  hueco(alto: number): boolean {
    if (this.doc.y + alto <= this.doc.page.height - PIE) return false;
    this.doc.addPage();
    this.doc.x = MARGEN;
    return true;
  }
  separar(alto: number): this {
    this.doc.y += alto;
    return this;
  }

  escribir(etiqueta: string, texto: string, o: { f?: Fuente; t?: number; color?: string; x?: number; ancho?: number; tras?: number; padre?: Estructura } = {}): this {
    const { f = 'texto', t = 10.5, color = COLOR.tinta, x = MARGEN, ancho = this.ancho, tras = 4, padre } = o;
    const s = this.doc.struct(etiqueta, {}, () => void this.letra(f, t, color).doc.text(texto, x, this.doc.y, { width: ancho, lineGap: 2 }));
    if (padre) padre.add(s);
    else this.doc.addStructure(s);
    this.doc.x = MARGEN;
    return this.separar(tras);
  }
  p(texto: string, o: Parameters<Lienzo['escribir']>[2] = {}): this { return this.escribir('P', texto, o); }
  /** Título de apartado. `reserva`: lo que debe caber debajo en la misma página. */
  h2(texto: string, reserva = 110): this {
    this.separar(20);
    this.hueco(30 + reserva);
    return this.escribir('H2', texto, { f: 'fuerte', t: 17, tras: 8 });
  }
  h3(texto: string, reserva = 60): this {
    this.separar(8);
    this.hueco(20 + reserva);
    return this.escribir('H3', texto, { f: 'media', t: 12, tras: 4 });
  }
  enlace(texto: string, url: string, x = MARGEN, ancho = this.ancho): this {
    const p = this.doc.struct('P');
    this.doc.addStructure(p);
    const s = this.doc.struct('Link', {}, () => void this.letra('texto', 9.5).doc.text(texto, x, this.doc.y, { width: ancho, link: url, underline: true }));
    p.add(s);
    p.end();
    this.doc.x = MARGEN;
    return this.separar(3);
  }
  lista(textos: string[]): this {
    const l = this.doc.struct('L');
    this.doc.addStructure(l);
    for (const t of textos) {
      this.hueco(this.alto(t, 'texto', 10.5, this.ancho - 14));
      const y = this.doc.y;
      const li = this.doc.struct('LI');
      l.add(li);
      li.add(this.doc.struct('Lbl', {}, () => void this.letra('fuerte', 10.5).doc.text('•', MARGEN, y, { lineBreak: false })));
      li.add(this.doc.struct('LBody', {}, () => void this.letra('texto', 10.5).doc.text(t, MARGEN + 14, y, { width: this.ancho - 14, lineGap: 2 })));
      li.end();
      this.doc.x = MARGEN;
      this.separar(4);
    }
    l.end();
    return this;
  }
  /** Lo que es solo decoración no se anuncia en un lector de pantalla. */
  adorno(dibujo: () => void): this {
    const { x, y } = this.doc;
    this.doc.markContent('Artifact', { type: 'Layout' });
    this.doc.save();
    dibujo();
    this.doc.restore();
    this.doc.endMarkedContent();
    this.doc.x = x;
    this.doc.y = y;
    return this;
  }
  figura(alt: string, bbox: [number, number, number, number], dibujo: () => void): this {
    const { x, y } = this.doc;
    this.doc.addStructure(this.doc.struct('Figure', { alt, bbox } as PDFKit.Mixins.StructureElementOptions, () => {
      this.doc.save();
      dibujo();
      this.doc.restore();
    }));
    this.doc.x = x;
    this.doc.y = y;
    return this;
  }
  /** Recuadro con texto destacado. */
  aviso(textos: string[]): this {
    const ancho = this.ancho - 28;
    const alto = textos.reduce((s, t) => s + this.alto(t, 'texto', 10.5, ancho) + 6, 0) + 16;
    this.hueco(alto);
    const y = this.doc.y;
    this.adorno(() => this.doc.roundedRect(MARGEN, y, this.ancho, alto, 6).fill(COLOR.fondo));
    this.doc.y = y + 11;
    for (const t of textos) this.p(t, { x: MARGEN + 14, ancho, tras: 6 });
    this.doc.y = y + alto + 6;
    return this;
  }

  /** La última fila puede ser un total. La cabecera se repite al cambiar de página. */
  tabla(columnas: Columna[], filas: string[][], { total = false } = {}): this {
    const suma = columnas.reduce((s, c) => s + c.ancho, 0);
    const hueco = 10;
    let x = MARGEN;
    const cols = columnas.map((c) => {
      const w = (this.ancho * c.ancho) / suma;
      const r = { ...c, x, w: w - hueco };
      x += w;
      return r;
    });
    // La última llega al margen
    cols[cols.length - 1].w += hueco;
    const altoDe = (fila: string[], f: Fuente, t: number) => Math.max(...cols.map((c, i) => this.alto(fila[i], f, t, c.w)));
    const celda = (c: (typeof cols)[number], texto: string, y: number, f: Fuente, t: number, color: string) =>
      void this.letra(f, t, color).doc.text(texto, c.x, y, { width: c.w, lineGap: 2, align: c.derecha ? 'right' : 'left' });
    const linea = (y: number, color: string, grosor: number) =>
      this.adorno(() => this.doc.moveTo(MARGEN, y).lineTo(MARGEN + this.ancho, y).lineWidth(grosor).stroke(color));
    const titulos = columnas.map((c) => c.titulo);
    const altoCabecera = altoDe(titulos, 'media', 9.5) + 6;

    const tabla = this.doc.struct('Table');
    this.doc.addStructure(tabla);
    // Una tabla corta no se parte; una larga empieza con al menos dos filas
    const altos = filas.map((fila) => altoDe(fila, 'media', 10.5) + 10);
    this.hueco(altoCabecera + altos.slice(0, altos.length <= 12 ? 12 : 2).reduce((s, a) => s + a, 0));
    const y0 = this.doc.y;
    const cabecera = this.doc.struct('TR');
    tabla.add(cabecera);
    cols.forEach((c) => cabecera.add(this.doc.struct('TH', { scope: 'Column' } as PDFKit.Mixins.StructureElementOptions, () => celda(c, c.titulo, y0, 'media', 9.5, COLOR.suave))));
    cabecera.end();
    this.doc.y = y0 + altoCabecera;
    linea(this.doc.y - 3, COLOR.tinta, 1);

    filas.forEach((fila, n) => {
      const esTotal = total && n === filas.length - 1;
      const f: Fuente = esTotal ? 'media' : 'texto';
      const alto = altoDe(fila, f, 10.5) + 10;
      if (this.hueco(alto)) {
        const y = this.doc.y;
        this.adorno(() => cols.forEach((c) => celda(c, c.titulo, y, 'media', 9.5, COLOR.suave)));
        this.doc.y = y + altoCabecera;
        linea(this.doc.y - 3, COLOR.tinta, 1);
      }
      const y = this.doc.y;
      if (esTotal) linea(y, COLOR.tinta, 1);
      const tr = this.doc.struct('TR');
      tabla.add(tr);
      cols.forEach((c, i) => {
        const opciones = i ? {} : ({ scope: 'Row' } as PDFKit.Mixins.StructureElementOptions);
        tr.add(this.doc.struct(i ? 'TD' : 'TH', opciones, () => celda(c, fila[i], y + 5, i ? f : 'media', 10.5, COLOR.tinta)));
      });
      tr.end();
      this.doc.y = y + alto;
      if (n < filas.length - 1 && !(total && n === filas.length - 2)) linea(this.doc.y, COLOR.linea, 0.6);
    });
    tabla.end();
    this.doc.x = MARGEN;
    return this.separar(8);
  }

  /** Anillo de «Encaje»: tramos [valor, color] que dan la vuelta completa. */
  anillo(cx: number, cy: number, radio: number, grosor: number, tramos: [number, string][]): void {
    const total = tramos.reduce((s, [v]) => s + v, 0);
    let a = 0;
    for (const [v, color] of tramos) {
      const b = a + v / total;
      const sep = tramos.length > 1 ? 0.012 : 0;
      this.arco(cx, cy, radio - grosor / 2, a + sep, Math.max(b - sep, a + sep + 0.004), grosor, color);
      a = b;
    }
  }
  arco(cx: number, cy: number, r: number, a: number, b: number, grosor: number, color: string): void {
    const punto = (t: number) => `${(cx + r * Math.sin(t * 2 * Math.PI)).toFixed(2)} ${(cy - r * Math.cos(t * 2 * Math.PI)).toFixed(2)}`;
    this.doc.lineWidth(grosor).lineCap('butt').strokeColor(color);
    if (b - a >= 0.999) this.doc.circle(cx, cy, r).stroke();
    else this.doc.path(`M${punto(a)}A${r} ${r} 0 ${b - a > 0.5 ? 1 : 0} 1 ${punto(b)}`).stroke();
  }
  /** La C a la que se le encaja la parte que falta. */
  logotipo(x: number, y: number, lado: number): void {
    const [c, r, g] = [lado / 2, (lado * 46) / 120, (lado * 26) / 120];
    this.arco(x + c, y + c, r, 0.36, 1.12, g, COLOR.tinta);
    this.arco(x + c, y + c, r, 0.145, 0.335, g, COLOR.personas[0]);
  }
  inicial(nombre: string, color: string, x: number, y: number, lado: number): void {
    this.doc.circle(x + lado / 2, y + lado / 2, lado / 2).fill(color);
    this.letra('fuerte', lado * 0.45).doc.text(nombre[0].toUpperCase(), x, y + lado * 0.24, { width: lado, align: 'center', lineBreak: false });
  }

  async terminar(pie: string): Promise<Uint8Array> {
    const { count } = this.doc.bufferedPageRange();
    for (let i = 0; i < count; i++) {
      this.doc.switchToPage(i);
      this.doc.page.margins.bottom = 0;
      const y = this.doc.page.height - 40;
      this.doc.markContent('Artifact', { type: 'Pagination' });
      this.letra('texto', 8.5, COLOR.suave).doc.text(pie, MARGEN, y, { width: this.ancho - 80, lineBreak: false, ellipsis: true, height: 12 });
      this.doc.text(`Página ${i + 1} de ${count}`, MARGEN + this.ancho - 80, y, { width: 80, align: 'right', lineBreak: false });
      this.doc.endMarkedContent();
    }
    this.doc.end();
    return this.fin;
  }
}
