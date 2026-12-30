import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { DatosCatastro } from '@coherencia/comun';
import { useEffect, useRef } from 'react';
import { t } from '../textos/index.ts';
import { agrupar } from './agrupar.ts';

export interface Marca {
  id: string;
  nombre: string;
  lat: number;
  lon: number;
  contorno?: DatosCatastro['contorno'];
}
interface Props {
  etiqueta: string;
  marcas?: Marca[];
  /** Los bienes de la chincheta pulsada: varios si están juntos. */
  alElegir?: (ids: string[]) => void;
  elegidos?: string[];
  alTocar?: (p: { lat: number; lon: number }) => void;
}

/** Mapa del IGN, servido por nuestra API. Las chinchetas cercanas se agrupan. Todo lo que hace se puede hacer también sin él. */
const Mapa = ({ etiqueta, marcas = [], alElegir, elegidos = [], alTocar }: Props) => {
  const caja = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map>(null);
  const capas = useRef<{ contornos: L.LayerGroup; chinchetas: L.LayerGroup }>(null);
  const actual = useRef({ marcas, alElegir, elegidos, alTocar });
  actual.current = { marcas, alElegir, elegidos, alTocar };
  const pintar = useRef(() => {
    const m = mapa.current!;
    const { chinchetas } = capas.current!;
    const { marcas, elegidos } = actual.current;
    const z = m.getZoom();
    const conFoco = (document.activeElement as HTMLElement | null)?.title;
    chinchetas.clearLayers();
    for (const g of agrupar(marcas, (x) => m.project([x.lat, x.lon], z))) {
      const ids = g.map((x) => x.id);
      const nombre = g.length > 1 ? t('mapa.juntos', { n: g.length, nombres: g.slice(0, 5).map((x) => x.nombre).join(', ') }) : g[0].nombre;
      const icono = L.divIcon({
        className: `chincheta ${ids.some((id) => elegidos.includes(id)) ? 'chincheta-elegida' : ''}`,
        html: `<span>${g.length > 1 ? g.length : ''}</span>`, iconSize: [44, 48], iconAnchor: [22, 46],
      });
      const chincheta = L.marker([g[0].lat, g[0].lon], { icon: icono, title: nombre, alt: nombre, interactive: !!actual.current.alElegir, keyboard: !!actual.current.alElegir }).addTo(chinchetas);
      chincheta.getElement()?.setAttribute('aria-label', nombre);
      const elegir = () => {
        actual.current.alElegir?.(ids);
        const caja = L.latLngBounds(g.map((x) => [x.lat, x.lon]));
        if (!caja.getNorthEast().equals(caja.getSouthWest())) m.fitBounds(caja, { maxZoom: 18, padding: [50, 50] });
      };
      chincheta.on('click', elegir);
      // Leaflet no convierte las teclas en pulsaciones
      chincheta.getElement()?.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        elegir();
      });
      if (conFoco && conFoco === nombre) chincheta.getElement()?.focus();
    }
  });

  useEffect(() => {
    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const m = L.map(caja.current!, { scrollWheelZoom: false, zoomAnimation: !quieto, fadeAnimation: !quieto, zoomControl: false }).setView([40.2, -3.7], 5);
    L.control.zoom({ zoomInTitle: t('mapa.acercar'), zoomOutTitle: t('mapa.alejar') }).addTo(m);
    L.tileLayer('/api/mapa/{z}/{x}/{y}', { maxZoom: 19, attribution: '© Instituto Geográfico Nacional' }).addTo(m);
    m.attributionControl.setPrefix(false);
    m.on('click', (e) => { const p = e.latlng.wrap(); actual.current.alTocar?.({ lat: p.lat, lon: p.lng }); });
    m.on('zoomend', () => pintar.current());
    mapa.current = m;
    capas.current = { contornos: L.layerGroup().addTo(m), chinchetas: L.layerGroup().addTo(m) };
    return () => void m.remove();
  }, []);

  useEffect(() => {
    const { contornos } = capas.current!;
    contornos.clearLayers();
    for (const x of marcas) if (x.contorno) L.geoJSON(x.contorno, { style: { className: 'contorno-parcela' }, interactive: false }).addTo(contornos);
    if (marcas.length) mapa.current!.fitBounds(L.latLngBounds(marcas.map((x) => [x.lat, x.lon])), { maxZoom: 17, padding: [50, 50] });
    pintar.current();
  }, [JSON.stringify(marcas)]);
  useEffect(() => pintar.current(), [elegidos.join()]);

  return <div ref={caja} role="region" aria-label={etiqueta} className="isolate h-80 w-full rounded-2xl border border-linea sm:h-[28rem]" />;
};
export default Mapa;
