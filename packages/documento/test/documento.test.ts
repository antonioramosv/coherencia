import type { Alegacion } from '@coherencia/comun';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Entrada } from '@coherencia/motor';
import { casoA, casoC, repartir, sinAcuerdo } from '../demo/datos.ts';
import { DocumentoInvalido, documentoAcuerdo, documentoConversacion, documentoHistorial, documentoSinAcuerdo, type DatosAcuerdo, type DatosSinAcuerdo } from '../src/index.ts';

const leer = async (pdf: Uint8Array) => {
  const doc = await getDocument({ data: pdf.slice(), verbosity: 0 }).promise;
  const paginas: string[] = [];
  const enlaces: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const p = await doc.getPage(i);
    paginas.push((await p.getTextContent()).items.map((x) => ('str' in x ? x.str + (x.hasEOL ? ' ' : '') : '')).join(' ').replace(/\s+/g, ' '));
    enlaces.push(...(await p.getAnnotations()).flatMap((a) => a.url ?? []));
  }
  return { texto: paginas.join(' '), paginas, enlaces };
};
const falla = async (p: Promise<unknown>, mensaje: RegExp) => {
  const e = await p.then(() => null, (x: unknown) => x);
  expect(e).toBeInstanceOf(DocumentoInvalido);
  expect((e as Error).message).toMatch(mensaje);
};
let a: DatosAcuerdo;
let c: DatosAcuerdo;
let s: DatosSinAcuerdo;
beforeAll(async () => {
  a = await casoA();
  c = await casoC();
  s = sinAcuerdo();
});

describe('con acuerdo', () => {
  it('lleva inventario, reparto, compensaciones, aceptaciones y fechas del caso A', async () => {
    const { texto, enlaces } = await leer(await documentoAcuerdo(a));
    for (const t of ['Reparto acordado', 'Bienes: Piso, por 150.000 €', 'aporta 40.000 €', 'recibe 44.000 €', 'recibe 86.000 €', 'Total 330.000 € 240.000 € 90.000 €', 'Acepta 18 de diciembre de 2026', 'Inventario cerrado 9 de octubre de 2026', 'no presta asesoramiento jurídico ni fiscal', 'como base para formalizarla', 'no se acepta la herencia', 'Fuente: Dirección General del Catastro'])
      expect(texto).toContain(t);
    expect(enlaces).toContain('https://www1.sedecatastro.gob.es/CYCBienInmueble/OVCListaBienes.aspx?rc1=0000001&rc2=AA0000A');
  });

  it('con dos herencias detalla cuota, bienes y diferencia en cada una', async () => {
    const { texto } = await leer(await documentoAcuerdo(c));
    expect(texto).toContain('Ana Rey 1/2 100.000 € 200.000 € −100.000 €');
    expect(texto).toContain('Bruno Rey 1/2 100.000 € 180.000 € −80.000 €');
    expect(texto).toContain('Hacienda puede mirar cada herencia por separado');
  });

  it('con los mismos datos produce el mismo archivo', async () => {
    expect(Buffer.from(await documentoAcuerdo(a)).equals(Buffer.from(await documentoAcuerdo(a)))).toBe(true);
  });

  it('no se genera si falta una aceptación, alguien alega o aceptó otra versión', async () => {
    await falla(documentoAcuerdo({ ...a, respuestas: a.respuestas.slice(1) }), /Falta la aceptación de Ana/);
    await falla(documentoAcuerdo({ ...a, respuestas: a.respuestas.map((r, i) => (i ? r : { ...r, decision: 'ALEGA' as const })) }), /Falta la aceptación/);
    await falla(documentoAcuerdo({ ...a, respuestas: a.respuestas.map((r, i) => (i ? r : { ...r, propuestaVersion: 1 })) }), /otra versión/);
  });

  it('exige también el acuerdo de quien no tiene cuota', async () => {
    const personas = [...a.personas, { id: 'luis', nombre: 'Luis Soto', acuerdoSinCuota: ['h'] }];
    await falla(documentoAcuerdo({ ...a, personas }), /Falta la aceptación de Luis/);
    const { texto } = await leer(await documentoAcuerdo({ ...a, personas, respuestas: [...a.respuestas, { personaId: 'luis', propuestaVersion: 2, decision: 'ACEPTA', fecha: '2026-12-12' }] }));
    expect(texto).toContain('Luis Soto Sin cuota Su acuerdo es necesario');
  });

  it('sin unanimidad dice quién decide y quién no está conforme', async () => {
    const herencias = a.herencias.map((h) => ({ ...h, regla: { tipo: 'CONTADOR_PARTIDOR' as const, decide: 'Rosa Vega' } }));
    const { texto } = await leer(await documentoAcuerdo({ ...a, herencias, respuestas: [{ ...a.respuestas[0], decision: 'ALEGA' }, a.respuestas[1]] }));
    for (const t of ['Reparto propuesto', 'No todas están conformes', 'Decide Rosa Vega', 'No está conforme y ha alegado', 'Carla Soto Rey No ha respondido']) expect(texto).toContain(t);
    expect(texto).not.toContain('Reparto acordado');
  });

  it('se detiene si las cuentas no cuadran', async () => {
    const cambiar = (n: number, x: Partial<DatosAcuerdo['saldos'][number]['porHerencia'][number]>) => a.saldos.map((q, i) => (i === n ? { ...q, porHerencia: [{ ...q.porHerencia[0], ...x }] } : q));
    await falla(documentoAcuerdo({ ...a, saldos: cambiar(0, { importeCent: -3_999_999 }) }), /no coincide con su parte/);
    await falla(documentoAcuerdo({ ...a, saldos: cambiar(1, { importeCent: 4_400_001, parteCent: 11_000_001 }) }), /no suman el dinero disponible/);
    await falla(documentoAcuerdo({ ...a, asignaciones: a.asignaciones.slice(1) }), /no está asignado por completo/);
    await falla(documentoAcuerdo({ ...a, asignaciones: a.asignaciones.map((x) => (x.bienId === 'reloj' ? { ...x, personaId: 'ana' } : x)) }), /no coincide con los asignados/);
    // Suma lo correcto, pero no respeta las cuotas
    const [x, y, z] = a.saldos;
    const mover = (q: typeof x, n: number) => ({ ...q, porHerencia: [{ ...q.porHerencia[0], parteCent: q.porHerencia[0].parteCent + n, importeCent: q.porHerencia[0].importeCent + n }] });
    await falla(documentoAcuerdo({ ...a, saldos: [mover(x, 100), mover(y, -100), z] }), /no corresponde a su cuota/);
  });

  it('un legado aparte no cuenta en su parte y cita la cláusula', async () => {
    const bienes = [...a.bienes, { ...a.bienes[2], id: 'cuadro', nombre: 'Cuadro' }];
    const asignaciones = [...a.asignaciones, { bienId: 'cuadro', personaId: 'bruno', aparte: true, clausula: 'cláusula tercera' }];
    const { texto } = await leer(await documentoAcuerdo({ ...a, bienes, asignaciones }));
    expect(texto).toContain('Además de su parte: Cuadro, 12.000 €');
    expect(texto).toContain('Testamento: cláusula tercera');
  });

  describe('con las cuentas del motor', () => {
    /** El caso A con un cambio, calculado por el motor y pasado al documento. */
    const con = async (cambio: Partial<NonNullable<DatosAcuerdo['bienes']>[number]>, motor: (e: Entrada) => void, asignacion: object = {}) => {
      const bienes = a.bienes.map((b) => (b.id === 'finca' ? { ...b, ...cambio } : b));
      const e: Entrada = {
        herencias: [{ id: 'h', nombre: 'h', dineroCent: 9_000_000, deudasCent: 0, cuotas: a.herencias[0].cuotas }],
        personas: a.personas.map((p) => ({ id: p.id, nombre: p.nombre, puntos: {}, aportacionMaxCent: 20_000_000 })),
        bienes: bienes.filter((b) => b.categoria !== 'DINERO').map((b) => ({ id: b.id, nombre: b.nombre, valorCent: b.valorCent, cargaCent: b.cargaCent, gravamenCent: b.gravamenCent, herencias: b.herencias, destino: 'repartir' as const })),
      };
      motor(e);
      const r = await repartir(e);
      return { ...a, bienes, ...r, asignaciones: r.asignaciones.map((x) => (x.bienId === 'finca' ? { ...x, ...asignacion } : x)) };
    };
    const legar = (pagaCarga: boolean) => (e: Entrada) => (e.obligatorias = [{ bienId: 'finca', personaId: 'bruno', motivo: 'x', aparte: true, pagaCarga }]);

    it('la hipoteca de un legado la paga la herencia, o quien lo recibe si lo dice el testamento', async () => {
      const herencia = await con({ cargaCent: 3_000_000 }, legar(false));
      expect((await leer(await documentoAcuerdo(herencia))).texto).toContain('Además de su parte: Finca, 60.000 €. Su deuda, de 30.000 €, la paga la herencia.');
      const bruno = await con({ cargaCent: 3_000_000 }, legar(true), { pagaCarga: true });
      expect((await leer(await documentoAcuerdo(bruno))).texto).toContain('Además de su parte: Finca, 30.000 €. Su deuda, de 30.000 €, la paga quien lo recibe.');
      await falla(documentoAcuerdo({ ...herencia, asignaciones: bruno.asignaciones }), /no suman el dinero disponible/);
    });

    it('un bien compartido a tercios, con un valor que no se divide exacto', async () => {
      const d = await con({ valorCent: 6_000_001, gravamenCent: 1_000_000, destino: 'COPROPIEDAD' }, (e) => {
        const finca = e.bienes.find((b) => b.id === 'finca')!;
        finca.destino = 'copropiedad';
        finca.copropiedad = ['ana', 'bruno', 'carla'].map((personaId) => ({ personaId, num: 1, den: 3 }));
      });
      const { texto } = await leer(await documentoAcuerdo(d));
      expect(texto).toContain('Ana Soto Rey (1/3)');
      expect(texto).toContain('Finca (1/3)');
      await falla(documentoAcuerdo({ ...d, asignaciones: d.asignaciones.map((x) => (x.bienId === 'finca' ? { ...x, parte: { num: 33, den: 100 } } : x)) }), /no está asignado por completo/);
    });
  });

  it('un inventario largo pasa de página sin cortar el pie', async () => {
    const extra = Array.from({ length: 60 }, (_, i) => ({ ...a.bienes[2], id: `x${i}`, nombre: `Libro ${i}`, valorCent: 0, descripcion: 'Texto largo. '.repeat(20) }));
    const { paginas } = await leer(await documentoAcuerdo({ ...a, bienes: [...a.bienes, ...extra], asignaciones: [...a.asignaciones, ...extra.map((b) => ({ bienId: b.id, personaId: 'ana' }))] }));
    expect(paginas.length).toBeGreaterThan(8);
    paginas.forEach((p, i) => expect(p).toContain(`Página ${i + 1} de ${paginas.length}`));
  });
});

describe('sin acuerdo', () => {
  it('separa lo acordado de lo pendiente', async () => {
    const { texto } = await leer(await documentoSinAcuerdo(s));
    const [antes, despues] = texto.split('Puntos pendientes');
    expect(antes).toContain('Coche Es para Carla Soto Rey');
    expect(antes).toContain('Piso Vale 150.000 €');
    expect(despues).toContain('Finca Cuánto vale. En el inventario constan 60.000 € 2 de 3');
    expect(despues).toContain('Valor pendiente de acuerdo');
  });

  it('no revela qué se propuso ni quién no está conforme', async () => {
    const { texto } = await leer(await documentoSinAcuerdo(s));
    expect(texto).toContain('Joyas Para quién es 2 de 3');
    expect(texto).not.toMatch(/Joyas Es para|aporta \d|recibe \d/);
  });

  it('el silencio no cuenta como conformidad', async () => {
    const { texto } = await leer(await documentoSinAcuerdo({ ...s, puntos: [{ tipo: 'INVENTARIO', conformes: [] }] }));
    expect(texto).toContain('No hay ningún punto con la conformidad expresa de todos');
    expect(texto).toContain('0 de 3');
  });
});

describe('privacidad', () => {
  it('rechaza cualquier dato de más, sin repetirlo en el error', async () => {
    const colar = async (datos: unknown, campo: RegExp) => {
      const e: Error = await documentoAcuerdo(datos as DatosAcuerdo).then(() => { throw new Error('no falló'); }, (x) => x);
      expect(e).toBeInstanceOf(DocumentoInvalido);
      expect(e.message).toMatch(campo);
      expect(e.message).not.toContain('secreto');
    };
    await colar({ ...a, preferencias: 'secreto' }, /no válidos/);
    await colar({ ...a, personas: a.personas.map((p) => ({ ...p, aportacionMaxCent: 1, motivo: 'secreto' })) }, /personas\.0/);
    await colar({ ...a, saldos: a.saldos.map((x) => ({ ...x, satisfaccion: 50, explicacion: ['secreto'] })) }, /saldos\.0/);
    await colar({ ...a, respuestas: a.respuestas.map((r) => ({ ...r, motivo: 'secreto' })) }, /respuestas\.0/);
  });
});

describe('historial de alegaciones', () => {
  const base: Alegacion = {
    id: 'a1', asunto: 'VALOR', bienId: 'b1', sobre: 'Piso', fase: 'INVENTARIO', texto: 'Vale más.', valorCent: 19_000_000, valorAntesCent: 15_000_000, autor: 'Ana', esMia: false, abierta: true,
    estado: 'RESUELTA', resultado: 'SIN_ACUERDO', porAplicar: false, coordinaConInteres: false, bloquea: false, creadoEn: '2026-12-01T10:00:00.000Z', laVen: ['Marta', 'Ana', 'Bruno'], hayReservados: true,
    pasos: [{ id: 'p1', tipo: 'ACUERDO_NO_ALCANZADO', resultado: null, texto: null, autor: 'Marta', reservado: false, acuerdoId: 'k1', valorCent: null, creadoEn: '2026-12-16T10:00:00.000Z' }],
    documentos: [], puedo: [],
    acuerdos: [{
      id: 'k1', propuesta: 'Usar la tasación', estado: 'NO_ALCANZADO', lanzadoPor: 'Ana', creadoEn: '2026-12-02T10:00:00.000Z', plazo: '2026-12-15T10:00:00.000Z', cerradoEn: '2026-12-16T10:00:00.000Z', total: 2, respondidas: 1, meToca: false,
      partes: [
        { participanteId: 'x1', nombre: 'Ana', respuesta: 'CONFORME', motivo: null, respondidoPor: null, respondidoEn: '2026-12-02T10:00:00.000Z', vistoEn: null },
        { participanteId: 'x2', nombre: 'Bruno', respuesta: null, motivo: null, respondidoPor: null, respondidoEn: null, vistoEn: '2026-12-03T10:00:00.000Z' },
      ],
    }],
  };
  const datos = (alegaciones: Alegacion[]) => ({ proceso: 'Familia Vidal', para: 'Bruno', generadoEl: '2026-12-31T10:00:00.000Z', alegaciones });

  it('dice para quién es, qué no se ve y quién no respondió', async () => {
    const { texto } = await leer(await documentoHistorial(datos([base])));
    for (const t of ['lo que puede ver Bruno', 'no supone aceptar la herencia', 'Valor que propone: 190.000 €', 'hubo mensajes entre su autor y quien coordina que no aparecen aquí', 'No respondió. La abrió el 3 de diciembre de 2026', 'el desacuerdo queda por escrito'])
      expect(texto).toContain(t);
  });
  it('las ordena por fecha, y los mismos datos dan el mismo archivo', async () => {
    const xs = [{ ...base, id: 'a2', sobre: 'Coche', creadoEn: '2026-12-05T10:00:00.000Z' }, base];
    const pdf = await documentoHistorial(datos(xs));
    const { texto } = await leer(pdf);
    expect(texto.indexOf('1. Valor: Piso')).toBeGreaterThan(-1);
    expect(texto.indexOf('2. Valor: Coche')).toBeGreaterThan(texto.indexOf('1. Valor: Piso'));
    expect(await documentoHistorial(datos(xs))).toEqual(pdf);
  });
  it('sin alegaciones también se genera', async () => expect((await leer(await documentoHistorial(datos([])))).texto).toContain('No hay ninguna alegación.'));
});

describe('conversación', () => {
  it('dice quién la lee, qué valor tiene y todo lo escrito', async () => {
    const { texto } = await leer(await documentoConversacion({
      proceso: 'Familia Vidal', nombre: 'Bruno', tipo: 'INDIVIDUAL', personas: ['Ana', 'Bruno'], generadoEl: '2026-12-31T10:00:00.000Z',
      mensajes: [{ autor: 'Ana', texto: 'El piso vale más.', creadoEn: '2026-12-30T10:00:00.000Z' }],
    }));
    for (const t of ['Mensajes entre Ana y Bruno', 'La pueden leer: Ana y Bruno', 'Ninguno vale como aceptación', 'El piso vale más.']) expect(texto).toContain(t);
  });
});
