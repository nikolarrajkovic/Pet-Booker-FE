// WEB-ONLY. Import from .web.tsx files only (it pulls in Leaflet and its stylesheet).
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { OSM_ATTRIBUTION, OSM_MAX_ZOOM, OSM_TILE_URL } from './map-tiles';

/**
 * One map API for the web maps (Search, the address picker, the live session), on Leaflet with
 * OpenStreetMap tiles: free, keyless, nothing billed.
 *
 * Google Maps used to be the first choice, with Leaflet as the fallback when its script couldn't
 * load. It is parked now (owner's decision, 2026-12-13): `web-map.google.ts` keeps the Google
 * adapter, but nothing imports it, so no web bundle loads Google. The phone maps draw the same
 * Leaflet map in a WebView (`components/shared/OsmMap`).
 *
 * Callers describe markers, lines and camera moves in this small vocabulary and never touch the
 * library, so a provider can be swapped here without touching a screen.
 */

export type LatLng = { lat: number; lng: number };

/** How a marker looks. */
export type MarkerVisual =
  /** An SVG drawn as the marker image, anchored at its centre (the search price pills). */
  | { kind: 'svg'; svg: string; width: number; height: number }
  /** A DOM element drawn as the marker (the live-session dot). */
  | { kind: 'element'; element: HTMLElement; width: number; height: number }
  /** A standard location pin, anchored at its tip. */
  | { kind: 'pin'; color?: string };

export interface WebMapMarker {
  setPosition(p: LatLng): void;
  setVisual(v: MarkerVisual): void;
  setTitle(title: string): void;
  remove(): void;
}

/** A shaded circle: an approximate area rather than a point. */
export interface WebMapArea {
  remove(): void;
}

export interface WebMapLine {
  setPath(path: LatLng[]): void;
  remove(): void;
}

export interface WebMap {
  /** Always 'leaflet' today; 'google' only if the parked adapter is switched back on. */
  readonly provider: 'google' | 'leaflet';
  addMarker(opts: {
    position: LatLng;
    visual?: MarkerVisual;
    title?: string;
    onClick?: () => void;
  }): WebMapMarker;
  addLine(opts: {
    path: LatLng[];
    color: string;
    weight: number;
    opacity?: number;
    dashed?: boolean;
  }): WebMapLine;
  /** An approximate area: a shaded circle `radiusMeters` across from `center`. */
  addArea(opts: { center: LatLng; radiusMeters: number; color: string }): WebMapArea;
  /** A popup with arbitrary content, anchored on a marker. */
  openPopup(marker: WebMapMarker, content: HTMLElement): void;
  fitBounds(points: LatLng[], padding?: number): void;
  setCenter(p: LatLng, zoom?: number): void;
  panTo(p: LatLng): void;
  setZoom(zoom: number): void;
  getCenter(): LatLng;
  /** Fires after a pan or zoom settles. */
  onIdle(fn: () => void): void;
  /** Leaflet refuses to re-initialise a container, so every map must be destroyed on teardown. */
  destroy(): void;
}

export type CreateWebMapOptions = {
  center: LatLng;
  zoom: number;
  language?: string;
  isDarkMode?: boolean;
  /**
   * False for a map that only shows a place (the location cards): it can't be dragged or zoomed,
   * so it never takes the page's scroll or a click meant for the page. Default true.
   */
  interactive?: boolean;
  /**
   * Read only by the parked Google adapter (`web-map.google.ts`): classic (styleable) markers with
   * these declutter styles instead of a mapId with Advanced Markers. Leaflet ignores it.
   */
  classicStyles?: unknown[];
};

/** The blue "you are here" dot. */
export const USER_DOT_VISUAL: MarkerVisual = {
  kind: 'svg',
  width: 22,
  height: 22,
  svg:
    '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22">' +
    '<circle cx="11" cy="11" r="8" fill="#4285F4" stroke="white" stroke-width="3"/>' +
    '</svg>',
};

export const svgUrl = (svg: string) =>
  'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);

/** A teardrop pin (also what the parked Google adapter draws for a coloured pin). */
export function pinSvg(color: string): string {
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="40" viewBox="0 0 30 40">' +
    `<path d="M15 1C7.3 1 1 7.2 1 14.9 1 25.3 15 39 15 39s14-13.7 14-24.1C29 7.2 22.7 1 15 1z" fill="${color}" stroke="white" stroke-width="2"/>` +
    '<circle cx="15" cy="15" r="5" fill="white"/></svg>'
  );
}

export const DEFAULT_PIN = '#00C870';

function leafletIcon(visual: MarkerVisual | undefined): L.Icon | L.DivIcon {
  const v = visual ?? { kind: 'pin' };
  if (v.kind === 'svg') {
    return L.icon({
      iconUrl: svgUrl(v.svg),
      iconSize: [v.width, v.height],
      iconAnchor: [v.width / 2, v.height / 2],
      popupAnchor: [0, -v.height / 2],
    });
  }
  if (v.kind === 'element') {
    return L.divIcon({
      html: v.element,
      className: '',
      iconSize: [v.width, v.height],
      iconAnchor: [v.width / 2, v.height / 2],
    });
  }
  return L.icon({
    iconUrl: svgUrl(pinSvg(v.color ?? DEFAULT_PIN)),
    iconSize: [30, 40],
    iconAnchor: [15, 40],
    popupAnchor: [0, -38],
  });
}

let popupStyleInjected = false;

/** Popups carry their own card (photo, padding, background); drop Leaflet's chrome around it. */
function injectPopupStyle() {
  if (popupStyleInjected) return;
  popupStyleInjected = true;
  const style = document.createElement('style');
  style.textContent =
    '.pb-map-popup .leaflet-popup-content-wrapper{padding:0;overflow:hidden;border-radius:14px}' +
    '.pb-map-popup .leaflet-popup-content{margin:0;width:auto!important}';
  document.head.appendChild(style);
}

function createLeafletMap(container: HTMLElement, opts: CreateWebMapOptions): WebMap {
  injectPopupStyle();
  // Leaflet's keyboard handler focuses the container on mousedown. When the map is partly below
  // the fold, that focus scrolls the page's scroll view to reveal it, so the pin slides out from
  // under the cursor before mouseup and the first click on any pin did nothing. Keep the keyboard
  // panning, drop the scroll.
  const focus = container.focus.bind(container);
  container.focus = (options?: FocusOptions) => focus({ ...options, preventScroll: true });
  // Leaflet's panes and controls carry z-indexes of 400–1000. Without a stacking context of their
  // own they paint over the screen's overlays drawn on top of the map — the address picker's
  // centre pin and "locate me" button, the live map's status chip.
  container.style.isolation = 'isolate';
  const still = opts.interactive === false;
  const map = L.map(container, {
    zoomControl: !still,
    attributionControl: true,
    dragging: !still,
    touchZoom: !still,
    scrollWheelZoom: !still,
    doubleClickZoom: !still,
    boxZoom: !still,
    keyboard: !still,
  }).setView([opts.center.lat, opts.center.lng], opts.zoom);
  L.tileLayer(OSM_TILE_URL, { maxZoom: OSM_MAX_ZOOM, attribution: OSM_ATTRIBUTION }).addTo(map);
  if (opts.isDarkMode) {
    // OSM has no dark tiles; dim them so the map does not glare out of a dark screen.
    const pane = map.getPane('tilePane');
    if (pane) pane.style.filter = 'brightness(0.7) contrast(1.1) saturate(0.8)';
  }
  // A map built inside a modal or a just-laid-out column sees a zero-sized container; recompute
  // whenever the container actually takes its size, or the tiles render into a sliver.
  const resize = new ResizeObserver(() => map.invalidateSize());
  resize.observe(container);

  const leafletMarkers = new WeakMap<WebMapMarker, L.Marker>();

  return {
    provider: 'leaflet',
    addMarker({ position, visual, title, onClick }) {
      const marker = L.marker([position.lat, position.lng], {
        icon: leafletIcon(visual),
        title: title ?? '',
        keyboard: true,
      }).addTo(map);
      if (onClick) marker.on('click', onClick);
      const handle: WebMapMarker = {
        setPosition: (p) => marker.setLatLng([p.lat, p.lng]),
        setVisual: (v) => marker.setIcon(leafletIcon(v)),
        setTitle: (t) => marker.getElement()?.setAttribute('title', t),
        remove: () => marker.remove(),
      };
      leafletMarkers.set(handle, marker);
      return handle;
    },
    addArea({ center, radiusMeters, color }) {
      const circle = L.circle([center.lat, center.lng], {
        radius: radiusMeters,
        color,
        weight: 2,
        opacity: 0.8,
        fillColor: color,
        fillOpacity: 0.18,
        interactive: false,
      }).addTo(map);
      return { remove: () => circle.remove() };
    },
    addLine({ path, color, weight, opacity, dashed }) {
      const line = L.polyline(
        path.map((p) => [p.lat, p.lng] as [number, number]),
        { color, weight, opacity: opacity ?? 1, dashArray: dashed ? '8 10' : undefined }
      ).addTo(map);
      return {
        setPath: (next) => line.setLatLngs(next.map((p) => [p.lat, p.lng] as [number, number])),
        remove: () => line.remove(),
      };
    },
    openPopup(marker, content) {
      const m = leafletMarkers.get(marker);
      if (!m) return;
      // The marker as the popup's source, so it opens above the icon (its popupAnchor).
      L.popup({ closeButton: false, className: 'pb-map-popup' }, m)
        .setLatLng(m.getLatLng())
        .setContent(content)
        .openOn(map);
    },
    // Not animated: a map torn down mid-animation (the search map is rebuilt as results page in)
    // leaves Leaflet's zoom transition reading panes that are gone — "_leaflet_pos of undefined".
    fitBounds(points, padding = 50) {
      if (points.length === 0) return;
      if (points.length === 1) {
        map.setView([points[0].lat, points[0].lng], Math.max(map.getZoom(), 14), {
          animate: false,
        });
        return;
      }
      map.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number])), {
        padding: [padding, padding],
        animate: false,
      });
    },
    setCenter: (p, zoom) => map.setView([p.lat, p.lng], zoom ?? map.getZoom()),
    panTo: (p) => map.panTo([p.lat, p.lng]),
    setZoom: (zoom) => map.setZoom(zoom),
    getCenter: () => {
      const c = map.getCenter();
      return { lat: c.lat, lng: c.lng };
    },
    onIdle: (fn) => {
      map.on('moveend', fn);
    },
    destroy: () => {
      resize.disconnect();
      map.remove();
    },
  };
}

/**
 * A map in `container`, on OpenStreetMap. Async so a caller is ready for a provider that has to
 * load a script first (the parked Google adapter); Leaflet itself is in the bundle.
 */
export async function createWebMap(
  container: HTMLElement,
  opts: CreateWebMapOptions
): Promise<WebMap> {
  return createLeafletMap(container, opts);
}
