import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { CENTROIDS } from '../centroids';
import type { Card } from '../client';
import type { Lang } from '../i18n';
import { countryName, type Texts } from '../texts';

// Carte des AAI par pays : un cercle par pays (taille selon le nombre, vert s'il y a des AAI ouverts aux demandes).
// Un clic filtre l'annuaire sur ce pays.
export function MapView({ cards, lang, t, onPick }: { cards: Card[]; lang: Lang; t: Texts; onPick: (country: string) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!el.current || map.current) return;
    map.current = L.map(el.current, { worldCopyJump: true, scrollWheelZoom: false, attributionControl: true }).setView([30, 10], 2);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 7, minZoom: 1,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    return () => { map.current?.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    if (!layer.current) return;
    layer.current.clearLayers();
    const by = new Map<string, { n: number; open: number }>();
    for (const c of cards) {
      const v = by.get(c.country) ?? { n: 0, open: 0 };
      v.n++;
      if (c.availability === 'open') v.open++;
      by.set(c.country, v);
    }
    const pts: L.LatLngExpression[] = [];
    for (const [code, v] of by) {
      const pos = CENTROIDS[code];
      if (!pos) continue;
      pts.push(pos);
      const m = L.circleMarker(pos, {
        radius: 8 + Math.min(20, Math.sqrt(v.n) * 5),
        color: v.open ? '#2f9e5a' : '#f28c28', weight: 2, fillColor: v.open ? '#2f9e5a' : '#f28c28', fillOpacity: 0.35,
      });
      m.bindTooltip(`${countryName(code, lang)} : ${t.mapCount(v.n, v.open)}`, { direction: 'top' });
      m.on('click', () => onPick(code));
      m.addTo(layer.current);
    }
    if (pts.length === 1) map.current?.setView(pts[0], 4);
    else if (pts.length > 1) map.current?.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 5 });
  }, [cards, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={el} className="dir-map" role="region" aria-label={t.mapLabel} />;
}
