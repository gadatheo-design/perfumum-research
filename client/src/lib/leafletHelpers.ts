/**
 * Outils communs aux cartes Leaflet : ce que les pages faisaient avec
 * Google Maps, avec les mêmes gestes.
 *
 *   Google Maps                          ici
 *   ─────────────────────────────────    ─────────────────────────────────
 *   Marker + SymbolPath.CIRCLE           circleMarker()
 *   AdvancedMarkerElement({ content })   htmlMarker()
 *   InfoWindow                           marker.bindPopup(html, POPUP_OPTIONS)
 *   LatLngBounds + fitBounds             fitToPoints()
 *   MarkerClusterer                      createClusterGroup()
 *   panTo + setZoom                      focusOn()
 *
 * Les textes venus de la base passent par escapeHtml() avant d'entrer dans
 * le HTML d'une fenêtre ou d'un marqueur.
 */

// leafletGlobal d'abord : l'extension de regroupement a besoin de window.L.
import L from "./leafletGlobal";
import "leaflet.markercluster";
import "leaflet.markercluster/dist/MarkerCluster.css";

export type LatLngLike = { lat: number; lng: number };

/** Largeur des fenêtres ouvertes sur un marqueur. */
export const POPUP_OPTIONS: L.PopupOptions = { maxWidth: 320, minWidth: 180 };

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Rend un texte inoffensif dans du HTML (contenu ou attribut). */
export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value).replace(/[&<>"']/g, char => HTML_ESCAPES[char]);
}

/**
 * Lit une coordonnée enregistrée en texte ou en nombre. Renvoie null si la
 * valeur est absente, illisible ou hors du globe : le marqueur n'est alors
 * pas posé, plutôt que posé au mauvais endroit.
 */
export function parseCoordinates(latitude: unknown, longitude: unknown): LatLngLike | null {
  if (latitude === null || latitude === undefined || latitude === "") return null;
  if (longitude === null || longitude === undefined || longitude === "") return null;
  const lat = typeof latitude === "number" ? latitude : parseFloat(String(latitude));
  const lng = typeof longitude === "number" ? longitude : parseFloat(String(longitude));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

export type CircleMarkerStyle = {
  /** Rayon en pixels (le `scale` du symbole Google). */
  radius: number;
  fillColor: string;
  fillOpacity?: number;
  strokeColor?: string;
  strokeWeight?: number;
  /** Texte affiché au survol (le `title` du marqueur Google). */
  title?: string;
};

function circleStyle(style: CircleMarkerStyle): L.CircleMarkerOptions {
  return {
    radius: style.radius,
    fillColor: style.fillColor,
    fillOpacity: style.fillOpacity ?? 0.9,
    color: style.strokeColor ?? "#ffffff",
    weight: style.strokeWeight ?? 2,
    opacity: 1,
  };
}

/** Marqueur rond, dessiné par la carte. */
export function circleMarker(position: LatLngLike, style: CircleMarkerStyle): L.CircleMarker {
  const marker = L.circleMarker([position.lat, position.lng], circleStyle(style));
  if (style.title) {
    marker.bindTooltip(escapeHtml(style.title), { direction: "top", offset: [0, -style.radius] });
  }
  return marker;
}

/** Change l'aspect d'un marqueur rond (survol, sélection). */
export function restyleCircleMarker(marker: L.CircleMarker, style: CircleMarkerStyle): void {
  marker.setStyle(circleStyle(style));
  marker.setRadius(style.radius);
}

export type HtmlMarkerOptions = {
  /** Texte affiché au survol. */
  title?: string;
  /**
   * Point du contenu posé sur la coordonnée : « bottom » (bas, au milieu :
   * le comportement d'AdvancedMarkerElement) ou « center ».
   */
  anchor?: "bottom" | "center";
  zIndexOffset?: number;
};

/**
 * Marqueur dont l'aspect est un élément HTML (pastille, étiquette, épingle
 * dessinée). Le contenu garde sa taille naturelle.
 */
export function htmlMarker(
  position: LatLngLike,
  content: HTMLElement | string,
  options: HtmlMarkerOptions = {}
): L.Marker {
  const wrapper = document.createElement("div");
  wrapper.style.position = "absolute";
  wrapper.style.left = "0";
  wrapper.style.top = "0";
  wrapper.style.width = "max-content";
  wrapper.style.transform =
    options.anchor === "center" ? "translate(-50%, -50%)" : "translate(-50%, -100%)";
  wrapper.style.cursor = "pointer";
  if (typeof content === "string") wrapper.innerHTML = content;
  else wrapper.appendChild(content);

  const marker = L.marker([position.lat, position.lng], {
    icon: L.divIcon({ html: wrapper, className: "perfumum-html-marker", iconSize: [0, 0] }),
    title: options.title,
    alt: options.title,
    keyboard: true,
    riseOnHover: true,
    zIndexOffset: options.zIndexOffset ?? 0,
  });

  // La fenêtre s'ouvre au-dessus du contenu, comme celle de Google Maps, et
  // non sur la coordonnée : sinon elle recouvre le marqueur. La hauteur du
  // contenu n'est connue qu'une fois affiché.
  marker.on("popupopen", event => {
    const height = wrapper.offsetHeight;
    const lift = options.anchor === "center" ? height / 2 : height;
    event.popup.options.offset = L.point(0, 4 - lift);
    event.popup.update();
  });
  return marker;
}

/** L'élément HTML passé à htmlMarker(), pour le restyler après coup. */
export function htmlMarkerContent(marker: L.Marker): HTMLElement | null {
  const wrapper = marker.getElement()?.firstElementChild;
  return (wrapper?.firstElementChild as HTMLElement | null) ?? null;
}

export type FitOptions = {
  /** Marge en pixels autour des points (50 par défaut). */
  padding?: number;
  /** Zoom à ne pas dépasser, pour ne pas coller à un point isolé. */
  maxZoom?: number;
};

/** Cadre la carte sur un ensemble de points. Ne fait rien sans point. */
export function fitToPoints(map: L.Map, points: LatLngLike[], options: FitOptions = {}): void {
  if (points.length === 0) return;
  const bounds = L.latLngBounds(points.map(point => [point.lat, point.lng] as L.LatLngTuple));
  const padding = options.padding ?? 50;
  map.fitBounds(bounds, {
    padding: [padding, padding],
    maxZoom: options.maxZoom ?? 10,
  });
}

/** Centre la carte sur un point, au zoom donné. */
export function focusOn(map: L.Map, position: LatLngLike, zoom: number): void {
  map.setView([position.lat, position.lng], zoom, { animate: true });
}

export type ClusterOptions = {
  /** Rayon de regroupement en pixels. */
  radius?: number;
  /** À partir de ce zoom, les marqueurs ne sont plus regroupés. */
  maxZoom?: number;
  /** Aspect d'un groupe, d'après le nombre de marqueurs qu'il contient. */
  render: (count: number) => HTMLElement | string;
};

/**
 * Groupe de marqueurs regroupés par proximité. Un clic sur un groupe zoome
 * sur ce qu'il contient ; des marqueurs exactement superposés s'écartent en
 * étoile.
 *
 *   const group = createClusterGroup({ radius: 80, maxZoom: 12, render });
 *   group.addLayers(markers);
 *   map.addLayer(group);
 */
export function createClusterGroup(options: ClusterOptions): L.MarkerClusterGroup {
  return L.markerClusterGroup({
    maxClusterRadius: options.radius ?? 80,
    // Google : « maxZoom » est le dernier zoom où l'on regroupe.
    disableClusteringAtZoom: options.maxZoom !== undefined ? options.maxZoom + 1 : undefined,
    showCoverageOnHover: false,
    zoomToBoundsOnClick: true,
    spiderfyOnMaxZoom: true,
    chunkedLoading: true,
    iconCreateFunction: cluster => {
      const wrapper = document.createElement("div");
      wrapper.style.position = "absolute";
      wrapper.style.left = "0";
      wrapper.style.top = "0";
      wrapper.style.width = "max-content";
      wrapper.style.transform = "translate(-50%, -50%)";
      const content = options.render(cluster.getChildCount());
      if (typeof content === "string") wrapper.innerHTML = content;
      else wrapper.appendChild(content);
      return L.divIcon({ html: wrapper, className: "perfumum-html-marker", iconSize: [0, 0] });
    },
  });
}
