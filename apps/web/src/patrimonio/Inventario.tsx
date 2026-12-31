import type { Bien, DetalleProceso, Inventario as Datos } from '@coherencia/comun';
import { type AvisoEnviado, type Bien as BienUi, type Categoria, FichaBien, type OrigenValor, PantallaInventario } from '@coherencia/ui';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { consultas, urlAdjunto, useCambio } from '../api.ts';
import { Boton, Cargando, Fallo, nombreDe } from '../componentes.tsx';
import { Documentos } from './Documentos.tsx';
import { MapaBienes } from './MapaBienes.tsx';
import { fecha, t } from '../textos/index.ts';

const paraPantalla = (p: DetalleProceso, inv: Datos, b: Bien): BienUi => {
  const fotos = b.adjuntos.filter((x) => x.tipo === 'FOTO').map((x, i) => ({
    url: urlAdjunto(p.id, x.id), alt: t('bien.fotoDe', { n: i + 1, nombre: b.nombre }),
  }));
  const suyos = inv.comentarios.filter((c) => c.bienId === b.id);
  const aviso = (c: Datos['comentarios'][0]): AvisoEnviado => ({ id: c.id, autor: c.autor, texto: c.texto, respuesta: c.respuesta ?? undefined });
  const c = b.catastro;
  const datos = [
    b.direccion && { etiqueta: t('bien.direccion'), valor: b.direccion },
    b.refCatastral && { etiqueta: t('bien.referencia'), valor: b.refCatastral },
    c?.superficieM2 && { etiqueta: t('cata.superficie'), valor: t('cata.m2', { n: c.superficieM2 }) },
    c?.anio && { etiqueta: t('cata.anio'), valor: String(c.anio) },
    b.destino !== 'REPARTIR' && { etiqueta: t('bien.destino'), valor: t(`destino.${b.destino}`) },
  ].filter((x) => !!x);
  return {
    id: b.id, nombre: b.nombre, categoria: b.categoria.toLowerCase() as Categoria, valorCent: b.netoCent ?? 0, sinValor: b.netoCent === null, foto: fotos[0], masFotos: fotos.slice(1),
    descripcion: b.descripcion ?? undefined, origenValor: (b.origenValor ?? 'ESTIMACION_COORDINADOR').toLowerCase() as OrigenValor, fechaValor: b.fechaValor ?? '',
    herencia: p.herencias.length > 1 ? b.herencias.map((h) => nombreDe(p, h.herenciaId)).join(', ') : undefined,
    datos: datos.length ? datos : undefined, fuenteDatos: c ? t('cata.fuente', { fecha: fecha(c.consultadoEn) }) : undefined,
    recuerdos: suyos.filter((x) => x.tipo === 'RECUERDO'), comentarios: suyos.filter((x) => x.tipo === 'COMENTARIO'), avisos: suyos.filter((x) => x.tipo === 'VALOR_CUESTIONADO').map(aviso),
  };
};

/** Lo que ve quien hereda, representa u observa. */
export const Inventario = ({ p }: { p: DetalleProceso }) => {
  const { data: inv, error } = useQuery(consultas.inventario(p.id));
  const cambio = useCambio(p.id);
  const [enMapa, setEnMapa] = useState<string>();
  useEffect(() => { document.title = `${t('pat.titulo')} · ${t('app.nombre')}`; }, []);
  if (!inv) return error ? <Fallo error={error} /> : <Cargando />;
  const coordina = p.participantes.find((x) => x.rol === 'COORDINADOR');
  const enviar = (ruta: string, cuerpo?: unknown) => cambio.mutateAsync({ metodo: 'POST', ruta, cuerpo }).then(() => true, () => false);
  // El dinero en cuentas va aparte: no se elige, completa el reparto
  const dinero = inv.bienes.filter((b) => b.categoria === 'DINERO');
  const elegido = inv.bienes.find((b) => b.id === enMapa);
  const recordar = (id: string, texto: string) => enviar(`/bienes/${id}/comentarios`, { tipo: 'RECUERDO', texto });
  const comentar = (id: string, texto: string) => enviar(`/bienes/${id}/comentarios`, { tipo: 'COMENTARIO', texto });
  const cuestionar = (id: string, texto: string) => enviar(`/bienes/${id}/comentarios`, { tipo: 'VALOR_CUESTIONADO', texto });
  return (
    <>
      <PantallaInventario
        proceso={{ nombre: p.nombre, coordina: coordina?.nombre ?? '', coordinaYHereda: !!coordina?.hereda, hasta: p.fase === 'INVENTARIO' ? (p.plazoFase ?? undefined) : undefined }}
        bienes={inv.bienes.filter((b) => b.categoria !== 'DINERO').map((b) => paraPantalla(p, inv, b))}
        dineroCent={dinero.reduce((s, b) => s + (b.netoCent ?? 0), 0)}
        deudasCent={inv.deudas.reduce((s, d) => s + d.importeCent, 0)}
        parteCent={inv.parteCent ?? undefined}
        soloLectura={!inv.debeConfirmar}
        avisos={inv.comentarios.filter((c) => c.tipo === 'BIEN_QUE_FALTA').map((c) => ({ id: c.id, autor: c.autor, texto: c.texto, respuesta: c.respuesta ?? undefined }))}
        confirmado={inv.confirmado}
        onRecuerdo={recordar}
        onComentario={comentar}
        onAviso={(a) => (a.bienId ? cuestionar(a.bienId, a.texto) : enviar('/avisos', { texto: a.texto }))}
        onConfirmar={() => void enviar('/inventario/confirmacion')}
      />
      <div className="mx-auto grid max-w-5xl gap-5 px-4 pb-8">
        <Fallo error={cambio.error} />
        <MapaBienes procesoId={p.id} bienes={inv.bienes} abrir={(b) => <Boton estilo="discreto" onClick={() => setEnMapa(b.id)}>{t('pat.abrir', { nombre: b.nombre })}</Boton>} />
        <Documentos p={p} inv={inv} />
        <p className="flex flex-wrap gap-x-6">
          <a href={`/api/procesos/${p.id}/inventario/pdf`} className="inline-flex min-h-12 items-center">{t('pat.pdf')}</a>
          <Link to={`/procesos/${p.id}`} className="inline-flex min-h-12 items-center">{p.nombre}</Link>
        </p>
      </div>
      {elegido && (
        <div className="co-app">
          <FichaBien bien={paraPantalla(p, inv, elegido)} soloLectura={!inv.debeConfirmar} onCerrar={() => setEnMapa(undefined)}
            onRecuerdo={(x) => recordar(elegido.id, x)} onComentario={(x) => comentar(elegido.id, x)} onAviso={(_, x) => cuestionar(elegido.id, x)} />
        </div>
      )}
    </>
  );
};
