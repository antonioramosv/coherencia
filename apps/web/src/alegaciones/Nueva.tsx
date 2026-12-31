import { type Alegacion, ASUNTOS_DE_BIEN, asuntosEn, type CrearAlegacion, type DetalleProceso, leerEuros } from '@coherencia/comun';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { consultas, useCambio } from '../api.ts';
import { AreaTexto, Boton, Campo, Fallo, Opciones, Selector, Tarjeta, Titulo } from '../componentes.tsx';
import { ConProceso } from '../paginas/proceso.tsx';
import { t } from '../textos/index.ts';
import { puedeAlegar } from './comun.tsx';

/** Quién la leerá mientras esté reservada, antes de escribir nada. */
const reservadaA = (p: DetalleProceso) => {
  const yo = p.participantes.find((x) => x.soyYo);
  const conRepresentante = !!yo?.representaAId || p.participantes.some((x) => x.representaAId === yo?.id);
  if (yo?.rol === 'COORDINADOR') return t('ale.reservadaCoordina');
  return t(conRepresentante ? 'ale.reservadaRep' : 'ale.reservada', { nombre: p.participantes.find((x) => x.rol === 'COORDINADOR')?.nombre ?? '' });
};

const Formulario = ({ p }: { p: DetalleProceso }) => {
  const [consulta] = useSearchParams();
  const fijo = consulta.get('bien');
  const bienes = useQuery(consultas.inventario(p.id)).data?.bienes ?? [];
  const asuntos = asuntosEn(p.fase).filter((a) => !fijo || ASUNTOS_DE_BIEN.includes(a));
  const [asunto, setAsunto] = useState<Alegacion['asunto'] | ''>(asuntos.find((a) => a === consulta.get('asunto')) ?? '');
  const [bienId, setBien] = useState(fijo ?? '');
  const [herenciaId, setHerencia] = useState(p.herencias.length === 1 ? p.herencias[0].id : (p.herencias.find((h) => h.id === consulta.get('herencia'))?.id ?? ''));
  const [texto, setTexto] = useState('');
  const [valor, setValor] = useState('');
  const [mal, setMal] = useState(false);
  const [quien, setQuien] = useState<'reservada' | 'todos'>('reservada');
  const cambio = useCambio(p.id);
  const ir = useNavigate();
  const deBien = !!asunto && ASUNTOS_DE_BIEN.includes(asunto);
  const bien = bienes.find((b) => b.id === fijo);
  const enviar = () => {
    if (!asunto) return;
    const valorCent = asunto === 'VALOR' && valor.trim() ? leerEuros(valor) : null;
    const falla = asunto === 'VALOR' && !!valor.trim() && valorCent === null;
    setMal(falla);
    if (falla) return;
    const cuerpo: CrearAlegacion = { asunto, texto, valorCent, paraTodos: quien === 'todos', ...(deBien ? { bienId } : { herenciaId }) };
    cambio.mutate({ metodo: 'POST', ruta: '/alegaciones', cuerpo }, { onSuccess: (r) => void ir(`/procesos/${p.id}/alegaciones/${r!.id}`, { replace: true, state: { enviada: true } }) });
  };
  return (
    <div className="mx-auto grid max-w-xl gap-6">
      <p><Link to={fijo ? `/procesos/${p.id}/patrimonio` : `/procesos/${p.id}/alegaciones`}>{t(fijo ? 'bien.volver' : 'ale.volver')}</Link></p>
      <Titulo>{t('ale.presentar')}</Titulo>
      {bien && <p className="text-[1.2rem] font-semibold">{bien.nombre}</p>}
      <form className="grid gap-6" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
        <Selector etiqueta={t('ale.que')} valor={asunto} cambiar={(v) => setAsunto(v as Alegacion['asunto'])} opciones={asuntos.map((a) => ({ id: a, nombre: t(`ale.asunto.${a}`) }))} />
        {deBien && !fijo && <Selector etiqueta={t('ale.bien')} valor={bienId} cambiar={setBien} opciones={bienes} />}
        {asunto && !deBien && p.herencias.length > 1 && <Selector etiqueta={t('ale.herencia')} valor={herenciaId} cambiar={setHerencia} opciones={p.herencias} />}
        <AreaTexto etiqueta={t('ale.texto')} ayuda={asunto ? t(`ale.ayuda.${asunto}`) : undefined} rows={6} required maxLength={3000} value={texto} onChange={(e) => setTexto(e.target.value)} />
        {asunto === 'VALOR' && <Campo etiqueta={t('ale.valor')} opcional ayuda={t('ale.valorAyuda')} inputMode="decimal" maxLength={20} autoComplete="off" value={valor} onChange={(e) => setValor(e.target.value)} error={mal ? t('bien.valorMal') : null} />}
        <Opciones titulo={t('ale.quien')} nombre="quien" valor={quien} cambiar={setQuien} opciones={[
          { valor: 'reservada', texto: reservadaA(p), ayuda: t('ale.reservadaAyuda') },
          { valor: 'todos', texto: t('ale.paraTodos'), ayuda: t('ale.paraTodosAyuda') },
        ]} />
        <Tarjeta className="grid gap-2">
          <h2 className="text-[1.2rem]">{t('ale.antes')}</h2>
          <p>{t('ale.antesFijo')}</p>
          <p>{t('ale.antesPreferencias')}</p>
        </Tarjeta>
        <Fallo error={cambio.error} />
        <p><Boton type="submit" disabled={cambio.isPending}>{t('ale.enviar')}</Boton></p>
      </form>
    </div>
  );
};
export const NuevaAlegacion = () => <ConProceso>{(p) => (puedeAlegar(p) ? <Formulario p={p} /> : <Navigate to={`/procesos/${p.id}/alegaciones`} replace />)}</ConProceso>;
