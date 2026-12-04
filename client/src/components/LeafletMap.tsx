/**
 * Carte Leaflet : le seul composant de carte du site.
 *
 * Remplace l'ancien `Map.tsx` (Google Maps chargé par le relais Manus).
 * Le fond de carte vient de `@/lib/mapTiles` : tuiles OpenStreetMap par
 * défaut, adresse et attribution réglables à la construction.
 *
 *   const mapRef = useRef<L.Map | null>(null);
 *   <LeafletMap
 *     initialCenter={{ lat: 20, lng: 10 }}
 *     initialZoom={2}
 *     onMapReady={map => { mapRef.current = map; }}
 *   />
 *
 * La carte est créée une seule fois : changer `initialCenter`, `initialZoom`
 * ou `onMapReady` après le premier rendu ne la recrée pas. Marqueurs,
 * fenêtres et regroupements se posent depuis le parent, avec les fonctions
 * de `@/lib/leafletHelpers`.
 */

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { cn } from "@/lib/utils";
import { MAP_TILES } from "@/lib/mapTiles";

// Icônes par défaut de Leaflet : Vite renomme les images, il faut les lui
// désigner (sans cela, L.marker() affiche une image cassée).
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

export type MapCenter = [number, number] | { lat: number; lng: number };

function toLatLng(center: MapCenter): L.LatLngTuple {
  return Array.isArray(center) ? [center[0], center[1]] : [center.lat, center.lng];
}

/** Pose le fond de carte configuré, avec son attribution. */
export function addBaseTiles(map: L.Map): L.TileLayer {
  return L.tileLayer(MAP_TILES.url, {
    attribution: MAP_TILES.attribution,
    maxZoom: MAP_TILES.maxZoom,
  }).addTo(map);
}

/**
 * Bouton « plein écran », comme sur l'ancienne carte. Utilise l'API du
 * navigateur ; absent si le navigateur ne la propose pas.
 */
export function addFullscreenControl(map: L.Map): void {
  const container = map.getContainer();
  if (typeof container.requestFullscreen !== "function") return;

  const Control = L.Control.extend({
    onAdd() {
      const bar = L.DomUtil.create("div", "leaflet-bar leaflet-control");
      const button = L.DomUtil.create("a", "", bar) as HTMLAnchorElement;
      button.href = "#";
      button.role = "button";
      button.title = "Plein écran";
      button.setAttribute("aria-label", "Afficher la carte en plein écran");
      button.style.fontSize = "18px";
      button.style.lineHeight = "30px";
      button.textContent = "⛶";
      L.DomEvent.disableClickPropagation(bar);
      L.DomEvent.on(button, "click", event => {
        L.DomEvent.preventDefault(event);
        if (document.fullscreenElement === container) {
          void document.exitFullscreen();
        } else {
          void container.requestFullscreen().catch(() => undefined);
        }
      });
      return bar;
    },
  });
  new Control({ position: "topright" }).addTo(map);
}

interface LeafletMapProps {
  className?: string;
  initialCenter?: MapCenter;
  initialZoom?: number;
  /** Appelé une fois, quand la carte est créée. */
  onMapReady?: (map: L.Map) => void;
  /** Nom lu par les lecteurs d'écran. */
  ariaLabel?: string;
}

export function LeafletMap({
  className,
  initialCenter = [20, 10],
  initialZoom = 2,
  onMapReady,
  ariaLabel = "Carte",
}: LeafletMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  // Les valeurs du premier rendu servent à créer la carte ; la fonction de
  // rappel est lue au dernier moment pour ne pas dépendre de son identité.
  const initial = useRef({ center: toLatLng(initialCenter), zoom: initialZoom });
  const readyRef = useRef(onMapReady);
  readyRef.current = onMapReady;

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    const map = L.map(container, {
      center: initial.current.center,
      zoom: initial.current.zoom,
      zoomControl: true,
      attributionControl: true,
      // Le monde n'est pas répété à l'infini quand on dézoome.
      worldCopyJump: true,
      minZoom: 1,
    });
    addBaseTiles(map);
    L.control.scale({ imperial: false }).addTo(map);
    addFullscreenControl(map);
    mapRef.current = map;

    // Une carte créée dans un onglet caché, ou dont le cadre change de
    // taille, doit recalculer ses dimensions : sinon les tuiles ne couvrent
    // qu'un coin.
    const observer =
      typeof ResizeObserver === "function"
        ? new ResizeObserver(() => {
            if (mapRef.current) mapRef.current.invalidateSize();
          })
        : null;
    observer?.observe(container);

    readyRef.current?.(map);

    return () => {
      observer?.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  return (
    <div
      ref={containerRef}
      role="application"
      aria-label={ariaLabel}
      // z-0 : la carte forme son propre plan d'empilement. Sans cela, les
      // couches de Leaflet (z-index jusqu'à 1000) passent par-dessus les
      // menus, les en-têtes fixes et les fenêtres du site.
      className={cn("relative z-0 w-full h-[500px]", className)}
    />
  );
}

export default LeafletMap;
