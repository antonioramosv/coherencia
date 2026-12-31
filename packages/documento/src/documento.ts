import { CATEGORIAS, escribirFraccion, euros } from '@coherencia/comun';
import type { z } from 'zod';
import { comprobarAcuerdo, comprobarSinAcuerdo, DocumentoInvalido, dineroTotal, entero, faltanEn, legadosConDeuda, necesarias, necesariasEn, neto, suma } from './comprobar.js';
import { COLOR, Lienzo, MARGEN } from './lienzo.js';
import { ALCANCE, AVISO, CATEGORIA, CONFIDENCIAL, DERECHO, fecha, HITO, LEGITIMAS, lista, ORIGEN, PUNTO, REGLA, sede } from './textos.js';
import { Acuerdo, SinAcuerdo, type Base, type BienDoc, type DatosAcuerdo, type DatosSinAcuerdo, type Punto } from './tipos.js';

const leer = <T>(esquema: z.ZodType<T>, datos: unknown): T => {
  const r = esquema.safeParse(datos);
  // Solo la ruta: el mensaje no debe repetir ningún dato
  if (!r.success) throw new DocumentoInvalido(`Datos no válidos: ${r.error.issues.map((i) => i.path.join('.') || i.code).join(', ')}`);
  return r.data;
};
const deCon = (n: number, uno: string, varios: string): string => (n === 1 ? `1 ${uno}` : `${n} ${varios}`);
const recibeOAporta = (cent: number): string => (cent > 0 ? `recibe ${euros(cent)}` : cent < 0 ? `aporta ${euros(-cent)}` : 'nada');
const m2 = (n: number): string => `${n.toLocaleString('es-ES', { useGrouping: 'always' })} m²`;
const nombres = (d: Base) => new Map(d.personas.map((p) => [p.id, p.nombre]));
const color = (d: Base, personaId: string): string => COLOR.personas[d.personas.findIndex((p) => p.id === personaId) % COLOR.personas.length];

const portada = (l: Lienzo, d: Base, titulo: string, entrada: string, datos: [string, string][]): void => {
  l.figura('Coherencia', [MARGEN, MARGEN, MARGEN + 140, MARGEN + 30], () => {
    l.logotipo(MARGEN - 2, MARGEN - 2, 32);
    l.letra('fuerte', 18).doc.text('coherencia', MARGEN + 36, MARGEN + 4, { lineBreak: false, characterSpacing: -0.5 });
  });
  l.y = MARGEN + 62;
  l.escribir('H1', titulo, { f: 'fuerte', t: 30, tras: 2 });
  l.p(d.proceso, { t: 15, color: COLOR.suave, tras: 14 });
  l.p(entrada, { t: 11.5, tras: 14 });
  const [ancho1, x2] = [130, MARGEN + 142];
  for (const [k, v] of datos) {
    const y = l.y;
    const parrafo = l.doc.struct('P');
    l.doc.addStructure(parrafo);
    l.escribir('Span', `${k}`, { f: 'media', color: COLOR.suave, ancho: ancho1, tras: 0, padre: parrafo });
    const y1 = l.y;
    l.y = y;
    l.escribir('Span', v, { x: x2, ancho: l.ancho - 142, tras: 0, padre: parrafo });
    parrafo.end();
    l.y = Math.max(l.y, y1) + 5;
  }
  l.separar(10).aviso([AVISO]);
};

const datosComunes = (d: Base): [string, string][] => [
  ...d.herencias.map((h): [string, string] => [
    d.herencias.length > 1 ? h.nombre : 'Persona fallecida',
    [h.fallecido, h.fechaFallecimiento && `falleció el ${fecha(h.fechaFallecimiento)}`, h.hayTestamento === null ? 'no se sabe si hay testamento' : h.hayTestamento ? 'con testamento' : 'sin testamento', DERECHO[h.derecho].replace(/^D/, 'd').replace(/^[SC]/, (x) => x.toLowerCase())].filter(Boolean).join(', '),
  ]),
  ['Coordina', d.coordina.hereda ? `${d.coordina.nombre}, que también hereda` : `${d.coordina.nombre}, que no hereda`],
  ['Inventario', `Versión ${d.inventario.version}, del ${fecha(d.inventario.fecha)}`],
];

const participantes = (l: Lienzo, d: Base): void => {
  l.h2('Quiénes participan');
  for (const h of d.herencias) {
    if (d.herencias.length > 1) l.h3(h.nombre);
    const cuota = new Map(h.cuotas.map((c) => [c.personaId, c]));
    const filas = necesarias(d, h).map((p) => {
      const notas = [
        p.representante && (p.representante.calidad === 'DEFENSOR_JUDICIAL' ? `La defiende ${p.representante.nombre}, por nombramiento judicial` : `Actúa en su nombre ${p.representante.nombre}`),
        p.aprobacionJudicial && (p.aprobacionJudicial === 'PENDIENTE' ? 'Pendiente de aprobación judicial' : 'Con aprobación judicial'),
      ].filter((x): x is string => !!x);
      const c = cuota.get(p.id);
      return [p.nombre, c ? escribirFraccion(c) : 'Sin cuota', [c ? 'Hereda' : 'Su acuerdo es necesario', ...notas].join('. ')];
    });
    l.tabla([{ titulo: 'Persona', ancho: 3 }, { titulo: 'Cuota', ancho: 1.3 }, { titulo: 'Participación', ancho: 4 }], filas);
  }
  if (d.personas.some((p) => !d.herencias.some((h) => necesarias(d, h).includes(p))))
    l.p(`También figura en el reparto, porque recibe un legado: ${lista(d.personas.filter((p) => !d.herencias.some((h) => necesarias(d, h).includes(p))).map((p) => p.nombre))}.`);
  l.p('Las cuotas las indicó quien coordina. Coherencia no las calcula ni las comprueba.', { color: COLOR.suave });
};

/** `para`: a quién corresponde cada bien. `notas`: lo que falta por acordar. */
const inventario = (l: Lienzo, d: Base, para: (b: BienDoc) => string | null): void => {
  l.h2('Inventario');
  const orden = [...d.bienes].sort((a, b) => CATEGORIAS.indexOf(a.categoria) - CATEGORIAS.indexOf(b.categoria));
  const deudas = d.herencias.flatMap((h) => h.deudas.map((x) => ({ ...x, herencia: h.nombre })));
  const filas = CATEGORIAS.flatMap((c) => {
    const suyos = orden.filter((b) => b.categoria === c);
    return suyos.length ? [[CATEGORIA[c], String(suyos.length), euros(suma(suyos.map(neto)))]] : [];
  });
  if (deudas.length) filas.push(['Deudas', String(deudas.length), euros(-suma(deudas.map((x) => x.importeCent)))]);
  filas.push(['Total', '', euros(suma(orden.map(neto)) - suma(deudas.map((x) => x.importeCent)))]);
  l.tabla([{ titulo: 'Tipo', ancho: 3 }, { titulo: 'Cuántos', ancho: 1, derecha: true }, { titulo: 'Valor', ancho: 2, derecha: true }], filas, { total: true });

  const varias = d.herencias.length > 1;
  const grupos = varias
    ? [...d.herencias.map((h) => ({ titulo: h.nombre, suyos: orden.filter((b) => b.herencias.length === 1 && b.herencias[0].herenciaId === h.id) })), { titulo: 'De varias herencias', suyos: orden.filter((b) => b.herencias.length > 1) }]
    : CATEGORIAS.map((c) => ({ titulo: CATEGORIA[c], suyos: orden.filter((b) => b.categoria === c) }));
  for (const g of grupos.filter((x) => x.suyos.length)) {
    l.h3(g.titulo, g.suyos[0].foto ? 130 : 60);
    for (const b of g.suyos) ficha(l, d, b, para(b));
  }
  if (deudas.length) {
    l.h3('Deudas');
    l.tabla([{ titulo: 'Concepto', ancho: 4 }, ...(varias ? [{ titulo: 'Herencia', ancho: 3 }] : []), { titulo: 'Importe', ancho: 2, derecha: true }], deudas.map((x) => [x.concepto, ...(varias ? [x.herencia] : []), euros(x.importeCent)]));
  }
};

const FOTO = { ancho: 150, alto: 112 };
const ficha = (l: Lienzo, d: Base, b: BienDoc, destino: string | null): void => {
  const [x, ancho] = b.foto ? [MARGEN + FOTO.ancho + 16, l.ancho - FOTO.ancho - 16] : [MARGEN, l.ancho];
  const k = b.catastro;
  const claro: string[] = [
    ...(b.categoria === 'DINERO' ? [] : [`${ORIGEN[b.origenValor]}, ${fecha(b.fechaValor)}`]),
    ...(b.cargaCent ? [`Vale ${euros(b.valorCent)} y tiene ligada una deuda de ${euros(b.cargaCent)}`] : []),
    ...(b.gravamenCent ? [`Se descuentan ${euros(b.gravamenCent)} por un derecho que va con el bien, como un usufructo`] : []),
  ];
  const lineas: string[] = [
    ...(b.descripcion ? [b.descripcion] : []),
    ...(b.direccion ? [b.direccion] : []),
    ...(b.herencias.length > 1 ? [b.herencias.map((h) => `${escribirFraccion(h)} de ${d.herencias.find((q) => q.id === h.herenciaId)!.nombre}`).join(' · ')] : []),
    ...(b.refCatastral ? [`Referencia catastral: ${b.refCatastral}`] : []),
    ...(k ? [[k.uso, k.superficieM2 && `${m2(k.superficieM2)} construidos`, k.anio && `construido en ${k.anio}`, k.parcelaM2 && `parcela de ${m2(k.parcelaM2)}`].filter(Boolean).join(', ')] : []),
  ].filter(Boolean);
  const fuente = k && `Fuente: Dirección General del Catastro, ${fecha(k.consultadoEn)}`;
  const titulo = `${b.nombre} · ${euros(neto(b))}`;
  const alto =
    l.alto(titulo, 'media', 11.5, ancho) + 3 +
    (destino ? l.alto(destino, 'media', 10.5, ancho) + 3 : 0) +
    [...claro, ...(fuente ? [fuente] : [])].reduce((s, t) => s + l.alto(t, 'texto', 9.5, ancho) + 2, 0) +
    lineas.reduce((s, t) => s + l.alto(t, 'texto', 10.5, ancho) + 2, 0) + (b.refCatastral ? 18 : 0);
  l.hueco(Math.max(alto, b.foto ? FOTO.alto : 0) + 8);
  const y = l.y;
  const pagina = l.doc.bufferedPageRange().count;
  if (b.foto) {
    const foto = Buffer.from(b.foto);
    l.figura(`Foto de ${b.nombre}`, [MARGEN, y, MARGEN + FOTO.ancho, y + FOTO.alto], () => {
      l.doc.roundedRect(MARGEN, y, FOTO.ancho, FOTO.alto, 4).clip();
      l.doc.image(foto, MARGEN, y, { cover: [FOTO.ancho, FOTO.alto], align: 'center', valign: 'center' });
    });
  }
  l.y = y;
  l.escribir('H4', titulo, { f: 'media', t: 11.5, x, ancho, tras: 3 });
  if (destino) l.p(destino, { f: 'media', x, ancho, tras: 3 });
  for (const t of lineas) l.p(t, { x, ancho, tras: 2 });
  for (const t of claro) l.p(t, { t: 9.5, color: COLOR.suave, x, ancho, tras: 2 });
  if (fuente) l.p(fuente, { t: 9.5, color: COLOR.suave, x, ancho, tras: 2 });
  if (b.refCatastral) l.enlace('Ver la ficha, la foto y el plano en la Sede del Catastro', sede(b.refCatastral), x, ancho);
  // Una descripción muy larga puede haber pasado de página
  if (b.foto && l.doc.bufferedPageRange().count === pagina) l.y = Math.max(l.y, y + FOTO.alto);
  l.separar(12);
};

const fechas = (l: Lienzo, d: Base): void => {
  if (!d.fechas.length) return;
  l.h2('Fechas', Math.min(d.fechas.length, 12) * 25 + 20);
  l.tabla([{ titulo: 'Paso', ancho: 3 }, { titulo: 'Fecha', ancho: 2 }], [...d.fechas].sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0)).map((f) => [HITO[f.hito], fecha(f.fecha)]));
};

/** Lo que un profesional debería mirar. Sale solo de los datos; no interpreta el testamento ni calcula impuestos. */
const porRevisar = (d: Base): string[] => {
  const r: string[] = [LEGITIMAS];
  const dudoso = d.herencias.filter((h) => ['OTRO', 'NO_SE_SABE', 'EXTRANJERO'].includes(h.derecho));
  if (dudoso.length) r.push(`Falta confirmar qué derecho se aplica a ${lista(dudoso.map((h) => `«${h.nombre}»`))}. Puede cambiar las cuotas y quién debe participar.`);
  for (const p of d.personas) {
    if (p.representante?.calidad === 'REPRESENTANTE') r.push(`${p.representante.nombre} actúa en nombre de ${p.nombre}. Si también tiene interés en la herencia, puede hacer falta un defensor judicial.`);
    if (p.aprobacionJudicial === 'PENDIENTE') r.push(`Falta la aprobación judicial de lo que se acuerde en nombre de ${p.nombre}.`);
  }
  if (d.herencias.some((h) => h.deudas.length) || d.bienes.some((b) => b.cargaCent)) r.push('Hay deudas. Antes de aceptar la herencia, consultad cómo se responde de ellas y si conviene hacerlo a beneficio de inventario, que tiene plazos.');
  const sinRef = d.bienes.filter((b) => b.categoria === 'INMUEBLE' && !b.refCatastral);
  if (sinRef.length) r.push(`Falta la referencia catastral de ${lista(sinRef.map((b) => b.nombre))}.`);
  const limite = new Date(d.generadoEl);
  limite.setUTCFullYear(limite.getUTCFullYear() - 1);
  const viejos = d.bienes.filter((b) => b.categoria !== 'DINERO' && b.fechaValor < limite.toISOString().slice(0, 10));
  if (viejos.length) r.push(`Tiene más de un año el valor de ${lista(viejos.map((b) => b.nombre))}. Los bienes se valoran en el momento del reparto.`);
  const ventas = d.bienes.filter((b) => b.destino === 'VENDER');
  if (ventas.length) r.push(`Se ha previsto vender ${lista(ventas.map((b) => b.nombre))}. El importe real puede variar, y con él el dinero de cada persona.`);
  return r;
};

const cuentas = (l: Lienzo, d: Acuerdo): void => {
  const nombre = nombres(d);
  const totales = d.saldos.map((s) => ({ id: s.personaId, parte: suma(s.porHerencia.map((x) => x.parteCent)), bienes: suma(s.porHerencia.map((x) => x.valorBienesCent)), dinero: suma(s.porHerencia.map((x) => x.importeCent)) }));
  const bienesDe = (id: string) => d.asignaciones.filter((a) => a.personaId === id).map((a) => ({ ...a, bien: d.bienes.find((b) => b.id === a.bienId)! }));

  l.h2('Qué recibe cada persona', 150);
  const LADO = 62;
  for (const p of d.personas) {
    const t = totales.find((x) => x.id === p.id);
    const suyos = bienesDe(p.id);
    if (!t && !suyos.length) continue;
    const x = MARGEN + LADO + 18;
    const ancho = l.ancho - LADO - 18;
    const cuenta = suyos.filter((s) => !s.aparte).map((s) => s.bien.nombre + (entero(s) ? '' : ` (${escribirFraccion(s.parte)})`));
    const aparte = suyos.filter((s) => s.aparte);
    const lineas = [
      ...(cuenta.length ? [`Bienes: ${lista(cuenta)}${t ? `, por ${euros(t.bienes)}` : ''}.`] : t ? ['No recibe bienes a cuenta de su parte.'] : []),
      ...(t && t.dinero > 0 ? [`Recibe ${euros(t.dinero)} en dinero.`] : t && t.dinero < 0 ? [`Aporta ${euros(-t.dinero)} en dinero.`] : []),
      ...aparte.map((s) => `Además de su parte: ${s.bien.nombre}, ${euros(neto(s.bien) + (s.pagaCarga ? 0 : s.bien.cargaCent))}.${s.bien.cargaCent ? ` Su deuda, de ${euros(s.bien.cargaCent)}, la paga ${s.pagaCarga ? 'quien lo recibe' : 'la herencia'}.` : ''}`),
    ];
    const titulo = t ? `${p.nombre} · su parte es de ${euros(t.parte)}` : p.nombre;
    l.hueco(Math.max(LADO, l.alto(titulo, 'media', 12.5, ancho) + lineas.reduce((s, q) => s + l.alto(q, 'texto', 10.5, ancho) + 3, 4)) + 14);
    const y = l.y;
    // Con aportación o con importes negativos, el anillo se cierra solo con bienes
    const tramos: [number, string][] = t && t.dinero > 0 && t.bienes >= 0 ? [[t.bienes, color(d, p.id)] as [number, string], [t.dinero, COLOR.dinero] as [number, string]].filter(([v]) => v > 0) : [[1, color(d, p.id)]];
    l.adorno(() => {
      l.anillo(MARGEN + LADO / 2, y + LADO / 2, LADO / 2 - 5, 9, tramos);
      // Lo que aporta va por fuera, como en las pantallas
      if (t && t.dinero < 0 && t.parte > 0) l.arco(MARGEN + LADO / 2, y + LADO / 2, LADO / 2 - 1, 0, Math.min(1, -t.dinero / t.parte), 2.5, COLOR.dinero);
      l.letra('fuerte', 17).doc.text(p.nombre[0].toUpperCase(), MARGEN, y + LADO / 2 - 10, { width: LADO, align: 'center', lineBreak: false });
    });
    l.y = y + 2;
    l.escribir('H3', titulo, { f: 'media', t: 12.5, x, ancho, tras: 4 });
    for (const q of lineas) l.p(q, { x, ancho, tras: 3 });
    l.y = Math.max(l.y, y + LADO) + 14;
  }
  if (totales.some((t) => t.dinero)) {
    l.adorno(() => l.doc.circle(MARGEN + 5, l.y + 7, 5).fill(COLOR.dinero));
    l.p('En ocre, el dinero: dentro del anillo, lo que recibe; por fuera, lo que aporta. El resto son bienes.', { t: 9.5, color: COLOR.suave, x: MARGEN + 18, ancho: l.ancho - 18 });
  }

  l.h2('Compensaciones en dinero', 140);
  l.tabla(
    [{ titulo: 'Persona', ancho: 2.6 }, { titulo: 'Su parte', ancho: 2, derecha: true }, { titulo: 'En bienes', ancho: 2, derecha: true }, { titulo: 'En dinero', ancho: 2.4, derecha: true }],
    [...totales.map((t) => [nombre.get(t.id)!, euros(t.parte), euros(t.bienes), recibeOAporta(t.dinero)]), ['Total', euros(suma(totales.map((t) => t.parte))), euros(suma(totales.map((t) => t.bienes))), euros(suma(totales.map((t) => t.dinero)))]],
    { total: true },
  );
  const [aportan, reciben] = [totales.filter((t) => t.dinero < 0), totales.filter((t) => t.dinero > 0)];
  const hay = dineroTotal(d);
  if (aportan.length)
    l.p(`${hay ? `Para repartir hay ${euros(hay)} en dinero${d.herencias.some((h) => h.deudas.length) || legadosConDeuda(d).length ? ', una vez descontadas las deudas' : ''}. ` : 'No queda dinero de la herencia para repartir. '}${lista(aportan.map((t) => `${nombre.get(t.id)} aporta ${euros(-t.dinero)}`))}. Así se completa lo que ${reciben.length === 1 ? 'recibe' : 'reciben'} ${lista(reciben.map((t) => `${nombre.get(t.id)} (${euros(t.dinero)})`))}.`);
  else l.p('Nadie tiene que aportar dinero propio.');

  if (d.herencias.length > 1) {
    l.h3('Detalle de cada herencia', 120);
    l.p('Cada herencia se liquida por separado. La diferencia es lo que falta o sobra en ella para completar la parte de cada persona.');
    for (const h of d.herencias) {
      l.h3(h.nombre, 90);
      const suyos = d.saldos.flatMap((s) => s.porHerencia.filter((x) => x.herenciaId === h.id).map((x) => ({ ...x, id: s.personaId })));
      l.tabla(
        [{ titulo: 'Persona', ancho: 2.4 }, { titulo: 'Cuota', ancho: 1 }, { titulo: 'Su parte', ancho: 2, derecha: true }, { titulo: 'En bienes', ancho: 2, derecha: true }, { titulo: 'Diferencia', ancho: 2, derecha: true }],
        [...suyos.map((x) => [nombre.get(x.id)!, escribirFraccion(h.cuotas.find((c) => c.personaId === x.id)!), euros(x.parteCent), euros(x.valorBienesCent), euros(x.importeCent)]), ['Total', '', euros(suma(suyos.map((x) => x.parteCent))), euros(suma(suyos.map((x) => x.valorBienesCent))), euros(suma(suyos.map((x) => x.importeCent)))]],
        { total: true },
      );
    }
  }
  const donaciones = d.herencias.flatMap((h) => h.donaciones.map((x) => `${nombre.get(x.personaId)} recibió en vida ${euros(x.importeCent)}, que cuentan en ${d.herencias.length > 1 ? `«${h.nombre}»` : 'su parte'}`));
  if (donaciones.length) l.p(`${lista(donaciones)}. Ya están descontados en las cifras anteriores.`);
};

const aceptaciones = (l: Lienzo, d: Acuerdo): void => {
  l.h2('Aceptaciones', 150);
  const iguales = new Set(d.herencias.map((h) => `${h.regla.tipo}|${h.regla.decide ?? ''}`)).size === 1;
  for (const h of iguales ? d.herencias.slice(0, 1) : d.herencias)
    l.p(`${iguales ? 'Regla de cierre' : h.nombre}: ${REGLA[h.regla.tipo]}${h.regla.decide ? ` Decide ${h.regla.decide}.` : ''}`);
  l.separar(4);
  const quienes = d.personas.filter((p) => d.herencias.some((h) => necesarias(d, h).includes(p)) || d.respuestas.some((r) => r.personaId === p.id));
  l.tabla(
    [{ titulo: 'Persona', ancho: 3 }, { titulo: `Respuesta a la propuesta ${d.propuesta.version}`, ancho: 3.4 }, { titulo: 'Fecha', ancho: 2.4 }],
    quienes.map((p) => {
      const r = d.respuestas.find((x) => x.personaId === p.id);
      return [p.nombre + (p.representante ? `, mediante ${p.representante.nombre}` : ''), !r ? 'No ha respondido' : r.decision === 'ACEPTA' ? 'Acepta' : 'No está conforme y ha alegado', r ? fecha(r.fecha) : '–'];
    }),
  );
  for (const t of ALCANCE) l.p(t);
};

/** Documento de un proceso cerrado, con el reparto aceptado o decidido según su regla. */
export const documentoAcuerdo = async (datos: DatosAcuerdo): Promise<Uint8Array> => {
  const d = leer(Acuerdo, datos);
  comprobarAcuerdo(d);
  const nombre = nombres(d);
  const todos = d.personas.every((p) => !d.herencias.some((h) => necesarias(d, h).includes(p)) || d.respuestas.some((r) => r.personaId === p.id && r.decision === 'ACEPTA'));
  const l = new Lienzo(`${todos ? 'Reparto acordado' : 'Reparto propuesto'} · ${d.proceso}`, 'Inventario, reparto, compensaciones y aceptaciones', new Date(d.generadoEl));
  portada(
    l, d, todos ? 'Reparto acordado' : 'Reparto propuesto',
    todos
      ? 'Este documento reúne lo que hay, cómo se ha acordado repartirlo y quién lo ha aceptado. Sirve de base para que un notario o un abogado lo formalice.'
      : 'Este documento reúne lo que hay, cómo se propone repartirlo y la respuesta de cada persona. No todas están conformes. Sirve de base para quien deba decidir y formalizarlo.',
    [...datosComunes(d), ['Propuesta', `Versión ${d.propuesta.version}${d.propuesta.ajustadaManualmente ? ', con cambios sobre el cálculo' : ''}`], ['Documento', `Generado el ${fecha(d.generadoEl)}`]],
  );
  participantes(l, d);
  cuentas(l, d);
  aceptaciones(l, d);
  inventario(l, d, (b) => {
    if (b.categoria === 'DINERO') return null;
    if (b.destino === 'VENDER') return 'Se va a vender';
    if (b.destino === 'DONAR') return 'Se va a donar';
    const suyas = d.asignaciones.filter((a) => a.bienId === b.id);
    const clausula = [...new Set(suyas.flatMap((a) => a.clausula ?? []))];
    return `Para ${lista(suyas.map((a) => nombre.get(a.personaId)! + (entero(a) ? '' : ` (${escribirFraccion(a.parte)})`)))}${suyas[0].aparte ? ', además de su parte' : ''}${clausula.length ? `. Testamento: ${lista(clausula)}` : ''}`;
  });
  fechas(l, d);

  const revisar = porRevisar(d);
  const excesos = d.herencias.flatMap((h) => d.saldos.flatMap((s) => s.porHerencia.filter((x) => x.herenciaId === h.id && x.importeCent < 0).map((x) => `${nombre.get(s.personaId)}, ${euros(-x.importeCent)}${d.herencias.length > 1 ? ` en «${h.nombre}»` : ''}`)));
  if (excesos.length) revisar.push(`Hay bienes por encima de la parte de quien los recibe: ${lista(excesos)}. ${d.herencias.length > 1 ? 'Hacienda puede mirar cada herencia por separado, aunque el conjunto esté equilibrado. ' : ''}Compensarlo puede tener impuestos.`);
  if (d.herencias.length > 1 && new Set(d.herencias.map((h) => h.cuotas.map((c) => c.personaId).sort().join('|'))).size > 1)
    revisar.push('No todas las personas heredan en todas las herencias. Si alguien recibe a cambio bienes o dinero de una herencia que no es suya, puede hacer falta documentarlo de otra forma.');
  l.h2('Antes de formalizarlo', 36);
  l.lista(revisar);
  return l.terminar(`${d.proceso} · propuesta ${d.propuesta.version} · ${fecha(d.generadoEl)}`);
};

/** Documento de un proceso que termina sin acuerdo. No incluye propuestas ni quién no está conforme. */
export const documentoSinAcuerdo = async (datos: DatosSinAcuerdo): Promise<Uint8Array> => {
  const d = leer(SinAcuerdo, datos);
  comprobarSinAcuerdo(d);
  const nombre = nombres(d);
  const bien = (p: Punto) => ('bienId' in p ? d.bienes.find((b) => b.id === p.bienId)! : undefined);
  const asunto = (p: Punto) => bien(p)?.nombre ?? (p.tipo === 'INVENTARIO' ? 'Inventario' : 'Dinero');
  const acordados = d.puntos.filter((p) => faltanEn(d, p) === 0);
  const pendientes = d.puntos.filter((p) => faltanEn(d, p) > 0);
  const l = new Lienzo(`Cierre sin acuerdo · ${d.proceso}`, 'Puntos acordados y pendientes', new Date(d.generadoEl));
  portada(
    l, d, 'Cierre sin acuerdo',
    `El proceso termina sin un reparto aceptado. Este documento recoge ${deCon(acordados.length, 'punto acordado', 'puntos acordados')} y ${deCon(pendientes.length, 'pendiente', 'pendientes')}, para que un mediador, un abogado o un contador-partidor pueda continuar desde aquí.`,
    [...datosComunes(d), ['Documento', `Generado el ${fecha(d.generadoEl)}`]],
  );
  participantes(l, d);

  l.h2('Puntos acordados', 60 + Math.min(acordados.length, 12) * 25);
  if (acordados.length) {
    l.p('Todas las personas cuyo acuerdo hace falta han dicho expresamente que están conformes. Estar de acuerdo en un punto suelto no obliga a aceptar el reparto completo.', { tras: 10 });
    l.tabla([{ titulo: 'Asunto', ancho: 2 }, { titulo: 'Qué se ha acordado', ancho: 4 }, { titulo: 'Desde', ancho: 2.2 }], acordados.map((p) => {
      const que = p.tipo === 'DESTINO' ? `Es para ${lista(p.para!.map((x) => nombre.get(x.personaId)! + (entero(x) ? '' : ` (${escribirFraccion(x.parte)})`)))}` : p.tipo === 'VALOR' ? `Vale ${euros(bien(p)!.valorCent)}` : p.tipo === 'INVENTARIO' ? `Los bienes y deudas de la versión ${d.inventario.version}` : PUNTO[p.tipo].si;
      return [asunto(p), que, fecha(p.conformes.map((c) => c.fecha).sort().at(-1)!)];
    }));
  } else l.p('No hay ningún punto con la conformidad expresa de todos.');

  l.h2('Puntos pendientes', 30 + Math.min(pendientes.length, 12) * 25);
  if (pendientes.length)
    l.tabla([{ titulo: 'Asunto', ancho: 2 }, { titulo: 'Qué falta por acordar', ancho: 4 }, { titulo: 'Conformes', ancho: 2.2 }], pendientes.map((p) => {
      const n = necesariasEn(d, p).length;
      return [asunto(p), PUNTO[p.tipo].no + (p.tipo === 'VALOR' ? `. En el inventario constan ${euros(bien(p)!.valorCent)}` : ''), `${n - faltanEn(d, p)} de ${n}`];
    }));
  else l.p('Todos los puntos tratados están acordados, pero falta aceptar el reparto en conjunto.');
  l.separar(4).aviso([CONFIDENCIAL]);

  const valorPendiente = new Set(pendientes.flatMap((p) => (p.tipo === 'VALOR' ? [p.bienId] : [])));
  inventario(l, d, (b) => (valorPendiente.has(b.id) ? 'Valor pendiente de acuerdo' : null));
  fechas(l, d);

  l.h2('Cómo se puede continuar');
  l.lista([
    'Seguir negociando, con la ayuda de un mediador o un abogado.',
    'Pedir un contador-partidor dativo al notario o al juzgado. Lo pueden pedir quienes sumen al menos el 50 % de la herencia, si no hay otro nombrado o el cargo está vacante.',
    ...(d.herencias.some((h) => h.derecho === 'GALICIA') ? ['Con derecho gallego, promover la partición ante notario. Hacen falta al menos dos partícipes que sumen más de la mitad.'] : []),
    'Acudir a la división judicial. Antes hay que haber intentado negociar y poder demostrarlo. Este documento no está pensado como esa prueba.',
  ]);
  l.h2('Qué conviene revisar', 36);
  l.lista(porRevisar(d));
  return l.terminar(`${d.proceso} · cierre sin acuerdo · ${fecha(d.generadoEl)}`);
};
