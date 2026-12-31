import type { DetalleProceso } from '@coherencia/comun';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { llamar, subirArchivo } from '../api.ts';
import { Boton, Fallo, Titulo } from '../componentes.tsx';
import { ConProceso } from '../paginas/proceso.tsx';
import { t } from '../textos/index.ts';
import { Buscador } from './Buscador.tsx';
import { CamposBien } from './Campos.tsx';
import { type ErroresBien, formVacio, leerForm } from './formulario.ts';

const Alta = ({ p, inmueble }: { p: DetalleProceso; inmueble: boolean }) => {
  const [f, setF] = useState(() => formVacio(inmueble ? 'INMUEBLE' : '', p.herencias));
  const [buscando, setBuscando] = useState(inmueble);
  const [foto, setFoto] = useState<File | null>(null);
  const [errores, setErrores] = useState<ErroresBien>({});
  const ir = useNavigate();
  const qc = useQueryClient();
  const crear = useMutation({
    mutationFn: async (cuerpo: { refCatastral?: string | null }) => {
      const { id } = await llamar<{ id: string }>('POST', `/procesos/${p.id}/bienes`, cuerpo);
      // El bien ya está guardado: si falla la foto o el Catastro, se avisa en su ficha y se puede repetir
      const fallo = (e: Error) => [e.message];
      const avisos = [
        ...(foto ? await subirArchivo(p.id, `bienes/${id}/adjuntos`, 'FOTO', foto).then(() => [], fallo) : []),
        ...(inmueble && cuerpo.refCatastral ? await llamar<{ avisos: string[] }>('POST', `/procesos/${p.id}/bienes/${id}/catastro`).then((r) => r.avisos, fallo) : []),
      ];
      return { id, avisos };
    },
    onSuccess: ({ id, avisos }) => {
      void qc.invalidateQueries({ queryKey: ['procesos'] });
      ir(`/procesos/${p.id}/bienes/${id}`, { replace: true, state: { avisos } });
    },
  });
  const enviar = () => {
    const r = leerForm(f);
    setErrores('errores' in r ? r.errores : {});
    if ('bien' in r) crear.mutate(r.bien);
  };
  return (
    <div className={`grid gap-6 ${buscando ? '' : 'max-w-2xl'}`}>
      <p><Link to={`/procesos/${p.id}/patrimonio`}>{t('bien.volver')}</Link></p>
      <Titulo>{t(inmueble ? 'bien.nuevoInmueble' : 'bien.nuevo')}</Titulo>
      {buscando ? (
        <Buscador procesoId={p.id} aMano={() => setBuscando(false)} alElegir={(i) => { setF({ ...f, direccion: i.direccion, refCatastral: i.referencia, nombre: f.nombre || i.direccion.slice(0, 120) }); setBuscando(false); }} />
      ) : (
        <form className="grid gap-5" noValidate={false} onSubmit={(e) => { e.preventDefault(); enviar(); }}>
          {inmueble && <p><Boton estilo="discreto" onClick={() => setBuscando(true)}>{t('bus.cambiar')}</Boton></p>}
          <ElegirArchivo etiqueta={t('bien.foto')} ayuda={t('bien.fotoAyuda')} acepta="image/jpeg,image/png,image/webp" alElegir={setFoto} />
          <CamposBien procesoId={p.id} f={f} cambiar={setF} errores={errores} herencias={p.herencias} categoriaFija={inmueble} />
          <Fallo error={crear.error ?? (Object.keys(errores).length ? new Error(t('bien.revisa')) : null)} />
          <div role="status">{crear.isPending && inmueble && f.refCatastral && <p>{t('cata.buscando')}</p>}</div>
          <Boton type="submit" disabled={crear.isPending}>{t('bien.guardar')}</Boton>
        </form>
      )}
    </div>
  );
};

export const ElegirArchivo = ({ etiqueta, ayuda, acepta, alElegir }: { etiqueta: string; ayuda?: string; acepta: string; alElegir: (f: File | null) => void }) => (
  <label className="block">
    <span className="font-semibold">{etiqueta} <span className="font-normal text-suave">{t('app.opcional')}</span></span>
    {ayuda && <span className="block text-base text-suave">{ayuda}</span>}
    <input type="file" accept={acepta} onChange={(e) => alElegir(e.target.files?.[0] ?? null)}
      className="mt-1 block w-full rounded-xl border-2 border-suave/60 bg-white p-2 file:mr-3 file:min-h-12 file:cursor-pointer file:rounded-lg file:border-0 file:bg-verde-claro file:px-4 file:font-semibold file:text-verde" />
  </label>
);

export const editable = (p: DetalleProceso) => p.miRol === 'COORDINADOR' && (p.fase === 'BORRADOR' || p.fase === 'INVENTARIO');
export const NuevoBien = () => {
  const { que } = useParams();
  return <ConProceso>{(p) => (editable(p) ? <Alta key={que} p={p} inmueble={que === 'inmueble'} /> : <Navigate to={`/procesos/${p.id}`} replace />)}</ConProceso>;
};
