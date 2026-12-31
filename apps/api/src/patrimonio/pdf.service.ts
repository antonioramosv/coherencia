import { createRequire } from 'node:module';
import { Injectable } from '@nestjs/common';
import { type Bien, escribirFraccion, euros, type Territorio } from '@coherencia/comun';
import PDFDocument from 'pdfkit';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService } from '../comun/prisma.service.ts';
import { Almacen } from './almacen.ts';
import { BienesService } from './bienes.service.ts';

// Con este nombre, al publicar se detecta que las fuentes hacen falta
const require = createRequire(import.meta.url);
const FUENTES = {
  texto: require.resolve('@expo-google-fonts/figtree/400Regular/Figtree_400Regular.ttf'),
  fuerte: require.resolve('@expo-google-fonts/figtree/600SemiBold/Figtree_600SemiBold.ttf'),
  titulo: require.resolve('@expo-google-fonts/figtree/700Bold/Figtree_700Bold.ttf'),
};
const TINTA = '#2b1a3d';
const SUAVE = '#61566c';
const CATEGORIA: Record<Bien['categoria'], string> = {
  INMUEBLE: 'Inmuebles', VEHICULO: 'Vehículos', DINERO: 'Dinero', INVERSION: 'Inversiones', JOYA: 'Joyas', MUEBLE: 'Muebles', ARTE: 'Arte', RECUERDO: 'Recuerdos', OTRO: 'Otros bienes',
};
const ORIGEN = { TASACION: 'tasación', VALOR_REFERENCIA: 'valor de referencia', ESTIMACION_ACORDADA: 'estimación acordada', ESTIMACION_COORDINADOR: 'estimación de quien coordina' };
const TERRITORIO: Partial<Record<Territorio, string>> = { COMUN: 'derecho civil común', GALICIA: 'Galicia', OTRO: 'otro derecho civil propio', EXTRANJERO: 'con elementos en el extranjero' };
const DESTINO = { REPARTIR: '', VENDER: 'Se va a vender', DONAR: 'Se va a donar' };
const fecha = (f: string | Date) => new Intl.DateTimeFormat('es-ES', { dateStyle: 'long', timeZone: 'Europe/Madrid' }).format(new Date(f));
export const AVISO_LEGAL =
  'Coherencia ayuda a preparar un acuerdo y no presta asesoramiento jurídico ni fiscal. Lo que aceptéis puede tener consecuencias. Revisadlo con un profesional antes de aceptar.';

@Injectable()
export class PdfService {
  constructor(private readonly prisma: PrismaService, private readonly bienes: BienesService, private readonly almacen: Almacen) {}

  /** Lo mismo que ve en pantalla quien lo pide, ni más ni menos. */
  async inventario(a: Acceso): Promise<Buffer> {
    const inv = await this.bienes.inventario(a);
    const herencias = await this.prisma.herencia.findMany({ where: { procesoId: a.proceso.id }, orderBy: { creadoEn: 'asc' } });
    const nombre = new Map(herencias.map((h) => [h.id, h.nombre]));
    const claves = new Map((await this.prisma.adjunto.findMany({ where: { bien: { procesoId: a.proceso.id }, tipo: 'FOTO' } })).map((x) => [x.id, x.clave]));

    const doc = new PDFDocument({ size: 'A4', margin: 56, bufferPages: true, tagged: true, lang: 'es-ES', displayTitle: true, info: { Title: `Inventario · ${a.proceso.nombre}` } });
    const trozos: Buffer[] = [];
    const fin = new Promise<Buffer>((ok, ko) => doc.on('data', (d: Buffer) => trozos.push(d)).on('end', () => ok(Buffer.concat(trozos))).on('error', ko));
    for (const [k, v] of Object.entries(FUENTES)) doc.registerFont(k, v);
    const ancho = doc.page.width - 112;
    const escribir = (tipo: string, fuente: keyof typeof FUENTES, tamano: number, color: string, texto: string, opciones: PDFKit.Mixins.TextOptions = {}) =>
      doc.addStructure(doc.struct(tipo, {}, () => void doc.font(fuente).fontSize(tamano).fillColor(color).text(texto, { width: ancho, ...opciones })));
    const p = (texto: string, color = TINTA) => escribir('P', 'texto', 10.5, color, texto);
    const hueco = (alto: number) => doc.y + alto > doc.page.height - 70 && doc.addPage();

    escribir('H1', 'titulo', 25, TINTA, a.proceso.nombre);
    p(`Inventario a ${fecha(new Date())}${inv.versionCongelada && a.proceso.fase !== 'INVENTARIO' ? ` · versión ${inv.versionCongelada}` : ' · en preparación'}`, SUAVE);
    doc.moveDown(0.8);
    const visibles = new Set(inv.bienes.flatMap((b) => b.herencias.map((h) => h.herenciaId)).concat(inv.deudas.map((d) => d.herenciaId)));
    for (const h of herencias.filter((x) => visibles.has(x.id)))
      p(`${h.nombre}: ${[h.fallecidoNombre, h.fechaFallecimiento && fecha(h.fechaFallecimiento), TERRITORIO[h.territorio]].filter(Boolean).join(', ')}`);
    doc.moveDown(0.8);
    escribir('H2', 'titulo', 15, TINTA, 'Resumen');
    const grupos = (Object.keys(CATEGORIA) as Bien['categoria'][]).map((c) => ({ c, suyos: inv.bienes.filter((b) => b.categoria === c) })).filter((g) => g.suyos.length);
    for (const { c, suyos } of grupos) p(`${CATEGORIA[c]} (${suyos.length}): ${euros(suyos.reduce((s, b) => s + (b.netoCent ?? 0), 0))}`);
    if (inv.deudas.length) p(`Deudas (${inv.deudas.length}): ${euros(-inv.deudas.reduce((s, d) => s + d.importeCent, 0))}`);
    escribir('P', 'fuerte', 12, TINTA, `Total: ${euros(inv.totalCent)}`);
    if (inv.sinValor) p(`${inv.sinValor === 1 ? 'Falta el valor de 1 bien' : `Falta el valor de ${inv.sinValor} bienes`}: el total todavía puede cambiar.`, SUAVE);

    for (const { c, suyos } of grupos) {
      doc.moveDown(1.2);
      hueco(160);
      escribir('H2', 'titulo', 15, TINTA, CATEGORIA[c]);
      for (const b of suyos) {
        doc.moveDown(0.6);
        const foto = b.adjuntos.find((x) => x.tipo === 'FOTO');
        hueco(foto ? 230 : 90);
        escribir('H3', 'fuerte', 12.5, TINTA, b.nombre);
        if (foto) {
          const datos = await this.almacen.leer(claves.get(foto.id)!);
          doc.addStructure(doc.struct('Figure', { alt: `Foto de ${b.nombre}` }, () => {
            doc.image(datos, doc.x, doc.y + 4, { fit: [230, 140] });
          }));
          doc.y += 152;
        }
        if (b.valorCent === null) p('Sin valorar todavía');
        else {
          const cargas = b.gravamenCent ? ` (vale ${euros(b.valorCent)}, y se resta lo que vale el derecho de otra persona sobre él${b.cargaCent ? ' y la deuda que tiene ligada' : ''})` : b.cargaCent ? ` (vale ${euros(b.valorCent)} y tiene ligada una deuda de ${euros(b.cargaCent)})` : '';
          p(`${euros(b.netoCent!)}${cargas}. ${ORIGEN[b.origenValor!].replace(/^./, (l) => l.toUpperCase())}, ${fecha(b.fechaValor!)}.`);
        }
        if (herencias.length > 1) p(b.herencias.map((h) => (h.num === h.den ? nombre.get(h.herenciaId) : `${escribirFraccion(h)} de ${nombre.get(h.herenciaId)}`)).join(' · '), SUAVE);
        if (DESTINO[b.destino]) p(DESTINO[b.destino]);
        if (b.descripcion) p(b.descripcion);
        if (b.direccion) p(b.direccion);
        if (b.refCatastral) p(`Referencia catastral: ${b.refCatastral}`);
        if (b.catastro) {
          const k = b.catastro;
          p([k.uso, k.superficieM2 && `${k.superficieM2} m² construidos`, k.anio && `construido en ${k.anio}`, k.parcelaM2 && `parcela de ${k.parcelaM2} m²`].filter(Boolean).join(', '));
          p(`Fuente: Dirección General del Catastro, consultado el ${fecha(k.consultadoEn)}.`, SUAVE);
        }
        const docs = b.adjuntos.filter((x) => x.tipo === 'DOCUMENTO');
        if (docs.length) p(`Documentos guardados: ${docs.map((x) => x.nombre).join(', ')}`, SUAVE);
      }
    }
    if (inv.deudas.length) {
      doc.moveDown(1.2);
      hueco(90);
      escribir('H2', 'titulo', 15, TINTA, 'Deudas');
      for (const d of inv.deudas) p(`${d.concepto}: ${euros(d.importeCent)}${herencias.length > 1 ? ` (${nombre.get(d.herenciaId)})` : ''}`);
    }
    doc.moveDown(1.6);
    hueco(60);
    p(AVISO_LEGAL, SUAVE);

    const { count } = doc.bufferedPageRange();
    for (let i = 0; i < count; i++) {
      doc.switchToPage(i);
      doc.page.margins.bottom = 0;
      doc.markContent('Artifact', { type: 'Pagination' });
      doc.font('texto').fontSize(9).fillColor(SUAVE).text(`${i + 1} / ${count}`, 56, doc.page.height - 40, { width: ancho, align: 'right', lineBreak: false });
      doc.endMarkedContent();
    }
    doc.end();
    return fin;
  }
}
