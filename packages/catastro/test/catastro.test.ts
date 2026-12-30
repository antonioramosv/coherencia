import { describe, expect, test } from 'vitest';
import { Catastro } from '../src/index.js';
import { JPEG_CON_GPS, simular, type Regla } from './simulado.js';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
const imagen = (bytes: Uint8Array<ArrayBuffer>, tipo: string) => () => new Response(bytes, { headers: { 'content-type': tipo } });

function crear(reglas: Regla[]) {
  const { fetch, llamadas } = simular(reglas);
  return { catastro: new Catastro({ fetch, intervaloMs: 0, ahora: () => Date.UTC(2026, 11, 30) }), llamadas };
}

describe('por referencia', () => {
  test('edificio con un solo inmueble', async () => {
    const { catastro } = crear([['Consulta_DNPRC?RefCat=1341701VK4714A', 'referencia-edificio.json']]);
    const r = await catastro.buscarPorReferencia('1341701VK4714A');
    expect(r).toMatchObject({
      tipo: 'inmueble',
      inmueble: {
        referencia: '1341701VK4714A0001AI',
        clase: 'urbano',
        direccion: 'PS PRADO 11 28014 MADRID (MADRID)',
        codigoPostal: '28014',
        uso: 'Cultural',
        superficieConstruidaM2: 30456,
        anioConstruccion: 1999,
        participacion: '100.000000',
        parcela: { superficieM2: 15351 },
        consultadoEn: '2026-12-30T00:00:00.000Z',
      },
    });
    expect(r.tipo === 'inmueble' && r.inmueble.construcciones).toHaveLength(6);
  });

  test('vivienda dentro de un edificio', async () => {
    const { catastro } = crear([['Consulta_DNPRC', 'referencia-vivienda.json']]);
    expect(await catastro.buscarPorReferencia('3170603VK4737A0084LA')).toMatchObject({
      inmueble: {
        planta: '02',
        puerta: '10',
        uso: 'Residencial',
        construcciones: [
          { uso: 'VIVIENDA', superficieM2: 202 },
          { uso: 'ELEMENTOS COMUNES', superficieM2: 34 },
        ],
      },
    });
  });

  test('finca rústica, sin año ni superficie construida', async () => {
    const { catastro } = crear([['Consulta_DNPRC', 'referencia-rustica.json']]);
    expect(await catastro.buscarPorReferencia('40184A00800569')).toMatchObject({
      inmueble: {
        clase: 'rustico',
        superficieConstruidaM2: null,
        anioConstruccion: null,
        parcela: { superficieM2: 6499 },
        cultivos: [{ descripcion: 'MONTE BAJO', superficieM2: 6499 }],
      },
    });
  });

  test('referencia que no existe', async () => {
    const { catastro } = crear([['Consulta_DNPRC', 'referencia-no-existe.json']]);
    await expect(catastro.buscarPorReferencia('0000000AA0000A')).rejects.toMatchObject({ codigo: 'no_encontrado' });
  });
});

describe('por dirección', () => {
  const america = { provincia: 'Madrid', municipio: 'Madrid', via: 'Avenida de América', numero: 37 };
  const reglas: Regla[] = [
    ['ObtenerCallejero', 'vias.json'],
    ['Consulta_DNPLOC', 'direccion-varios.json'],
    ['Consulta_DNPRC', 'referencia-vivienda.json'],
  ];

  test('sin planta, devuelve los inmuebles del portal para elegir', async () => {
    const { catastro, llamadas } = crear(reglas);
    const r = await catastro.buscarPorDireccion(america);
    expect(r).toMatchObject({ tipo: 'varios', coincideDetalle: true });
    expect(r.tipo === 'varios' && r.inmuebles).toHaveLength(8);
    expect(r.tipo === 'varios' && r.inmuebles[0]!.direccion).toBe('AV AMERICA 37 Pl:-1 Pt:01 28002 MADRID (MADRID)');
    expect(llamadas[1]!.url).toContain('Sigla=AV&Calle=AMERICA&Numero=37&');
  });

  test('con planta y puerta, llega a la vivienda', async () => {
    const { catastro } = crear(reglas);
    expect(await catastro.buscarPorDireccion({ ...america, planta: '2º', puerta: '10' })).toMatchObject({
      tipo: 'inmueble',
      inmueble: { referencia: '3170603VK4737A0084LA' },
    });
  });

  test('si la puerta no coincide, enseña todas en vez de fallar', async () => {
    const { catastro } = crear(reglas);
    const r = await catastro.buscarPorDireccion({ ...america, planta: '2', puerta: 'Z' });
    expect(r).toMatchObject({ tipo: 'varios', coincideDetalle: false });
    expect(r.tipo === 'varios' && r.inmuebles).toHaveLength(8);
  });

  test('si hay varias calles posibles, pide elegir', async () => {
    const { catastro } = crear([['ObtenerCallejero', 'vias-mayo.json']]);
    const r = await catastro.buscarPorDireccion({ ...america, via: 'Dos de Mayo' });
    expect(r.tipo === 'elegir_via' && r.vias).toContainEqual({ tipo: 'PZ', nombre: 'DOS DE MAYO' });
  });

  test('si el número no existe, propone los cercanos sin repetir', async () => {
    const { catastro } = crear([['ObtenerCallejero', 'vias.json'], ['Consulta_DNPLOC', 'direccion-numero-no-existe.json']]);
    const r = await catastro.buscarPorDireccion({ ...america, numero: 39 });
    expect(r.tipo === 'numero_inexistente' && r.cercanos.map((c) => c.numero)).toEqual(['34', '35', '37', '38', '40', '41', '42', '44']);
  });

  test('errores que la persona puede corregir', async () => {
    const { catastro, llamadas } = crear([['ObtenerCallejero', 'vias-municipio-no-existe.json']]);
    await expect(catastro.buscarPorDireccion({ ...america, numero: 's/n' })).rejects.toMatchObject({ codigo: 'direccion_incompleta' });
    await expect(catastro.buscarPorDireccion({ ...america, provincia: 'Navarra' })).rejects.toMatchObject({ codigo: 'fuera_de_cobertura' });
    expect(llamadas).toHaveLength(0);
    await expect(catastro.buscarPorDireccion(america)).rejects.toMatchObject({ codigo: 'no_encontrado' });
  });
});

test('municipios que contienen un texto', async () => {
  const { catastro } = crear([['Municipio=ALCALA', 'municipios.json'], ['Municipio=XXXXXX', 'municipios-ninguno.json']]);
  expect(await catastro.buscarMunicipios('Madrid', 'Alcalá')).toEqual([{ nombre: 'ALCALA DE HENARES' }, { nombre: 'VALVERDE DE ALCALA' }]);
  expect(await catastro.buscarMunicipios('Madrid', 'xxxxxx')).toEqual([]);
});

test('las vías del tipo escrito van primero', async () => {
  const { catastro } = crear([['ObtenerCallejero', 'vias-santiago.json']]);
  expect(await catastro.buscarVias('A Coruña', 'Santiago de Compostela', 'Rúa do Franco')).toEqual([
    { tipo: 'RU', nombre: 'FRANCO' },
    { tipo: 'TR', nombre: 'FRANCO' },
  ]);
});

describe('por coordenadas', () => {
  test('dentro de una parcela', async () => {
    const { catastro, llamadas } = crear([['Consulta_RCCOOR?', 'coordenadas.json']]);
    expect(await catastro.buscarPorCoordenadas({ lat: 41.12, lon: -3.83 })).toMatchObject([{ referenciaParcela: '40184A00800569', distanciaM: 0 }]);
    expect(llamadas[0]!.url).toContain('CoorX=-3.830000&CoorY=41.120000');
  });

  test('en la calle, busca las cercanas', async () => {
    const { catastro } = crear([['Consulta_RCCOOR?', 'coordenadas-ninguna.json'], ['Consulta_RCCOOR_Distancia', 'coordenadas-cercanas.json']]);
    expect(await catastro.buscarPorCoordenadas({ lat: 40.4138, lon: -3.6921 })).toMatchObject([{ referenciaParcela: '1341701VK4714A' }]);
  });

  test('sin nada cerca, devuelve una lista vacía', async () => {
    const { catastro } = crear([['Consulta_RCCOOR?', 'coordenadas-ninguna.json'], ['Consulta_RCCOOR_Distancia', 'coordenadas-cercanas-ninguna.json']]);
    expect(await catastro.buscarPorCoordenadas({ lat: 40.4168, lon: -3.7038 })).toEqual([]);
  });

  test('no llama con un punto fuera de España', async () => {
    const { catastro, llamadas } = crear([]);
    await expect(catastro.buscarPorCoordenadas({ lat: 48.85, lon: 2.35 })).rejects.toMatchObject({ codigo: 'fuera_de_cobertura' });
    await expect(catastro.buscarPorCoordenadas({ lat: NaN, lon: 0 })).rejects.toMatchObject({ codigo: 'fuera_de_cobertura' });
    expect(llamadas).toHaveLength(0);
  });
});

describe('ficha completa', () => {
  const datos: Regla[] = [
    ['Consulta_DNPRC', 'referencia-edificio.json'],
    ['Consulta_CPMRC', 'centro.json'],
  ];

  test('datos, contorno, plano resaltado y foto sin GPS', async () => {
    const { catastro, llamadas } = crear([
      ...datos,
      ['wfsCP', 'contorno.xml'],
      ['ServidorWMS', imagen(PNG, 'image/png')],
      ['RecuperarFotoFachadaGet', imagen(JPEG_CON_GPS, 'image/jpeg')],
    ]);
    const f = await catastro.obtenerFicha('1341701VK4714A0001AI');
    expect(f.avisos).toEqual([]);
    expect(f.localizacion!.centro.lat).toBeCloseTo(40.41346, 4);
    const [lon, lat] = f.localizacion!.contorno!.coordinates[0]![0]![0]!;
    expect([lon, lat]).toEqual([-3.692659, 40.414245]);

    // Todo el contorno cabe en el plano, y el encuadre conserva la proporción.
    const puntos = [...f.plano!.svg.match(/ d="([^"]+)"/)![1]!.matchAll(/([\d.-]+) ([\d.-]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
    expect(puntos.length).toBeGreaterThan(60);
    expect(puntos.every(([x, y]) => x! > 0 && x! < 800 && y! > 0 && y! < 600)).toBe(true);
    const caja = llamadas.find((l) => l.url.includes('WMS'))!.url.match(/BBOX=([^&]+)/)![1]!.split(',').map(Number);
    expect((caja[2]! - caja[0]!) / (caja[3]! - caja[1]!)).toBeCloseTo(800 / 600, 3);

    const foto = Buffer.from(f.fotoFachada!);
    expect(foto.includes('GPS')).toBe(false);
    expect(foto.includes('comentario')).toBe(false);
    expect(foto.includes('JFIF')).toBe(true);
    expect([...foto.subarray(-2)]).toEqual([0xff, 0xd9]);
  });

  test('si faltan el contorno, el plano y la foto, conserva los datos y avisa', async () => {
    const { catastro } = crear([
      ...datos,
      ['wfsCP', () => new Response('<ExceptionReport/>', { headers: { 'content-type': 'text/xml' } })],
      ['ServidorWMS', () => new Response('<ServiceException/>', { headers: { 'content-type': 'text/xml' } })],
      ['RecuperarFotoFachadaGet', () => new Response(null)],
    ]);
    const f = await catastro.obtenerFicha('1341701VK4714A');
    expect(f.resultado.tipo).toBe('inmueble');
    expect(f.localizacion).toMatchObject({ contorno: null });
    expect([f.plano, f.fotoFachada]).toEqual([null, null]);
    expect(f.avisos).toHaveLength(2);
  });
});
