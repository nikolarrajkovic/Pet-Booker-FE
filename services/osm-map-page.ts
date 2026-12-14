import { OSM_ATTRIBUTION, OSM_MAX_ZOOM, OSM_TILE_URL } from './map-tiles';
import { BRAND } from '../hooks/useThemeColors';

/**
 * The HTML page behind the phone maps (`components/shared/OsmMap`): Leaflet with OpenStreetMap
 * tiles inside a WebView, the same library and tiles the web maps use (`services/web-map.ts`).
 * It replaced react-native-maps, whose Android engine is Google's Maps SDK and needs a Google key
 * (owner's decision 2026-12-13: OpenStreetMap only, nothing that Google could bill).
 *
 * The page is driven by messages, never rebuilt: the app sends commands through
 * `window.pbMap.run(cmd)` and the page answers with events through `ReactNativeWebView.postMessage`.
 *
 * Leaflet comes from a CDN (unpkg, then jsDelivr if that fails), pinned to the version in
 * package.json and checked with Subresource Integrity, so a changed or tampered file is refused
 * rather than run. `__tests__/osmMapPage.test.ts` fails when the installed Leaflet no longer
 * matches these three values: an upgrade updates them together.
 */

export const LEAFLET_VERSION = '1.9.4';
export const LEAFLET_JS_SRI = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';
export const LEAFLET_CSS_SRI = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';

const LEAFLET_CDNS = [
  `https://unpkg.com/leaflet@${LEAFLET_VERSION}/dist/`,
  `https://cdn.jsdelivr.net/npm/leaflet@${LEAFLET_VERSION}/dist/`,
];

export type MapPoint = { latitude: number; longitude: number };

/** A marker on the map. `id` is how a press is reported back. */
export type OsmMarker = MapPoint & {
  id: string;
  /** `pin` a teardrop (a place), `dot` a round "you / they are here" dot, `pill` a text label. */
  kind: 'pin' | 'dot' | 'pill';
  /** Pin or dot colour, as `#rrggbb` (or `rgb()`/`rgba()`). */
  color?: string;
  /** A pill's text. */
  label?: string;
  /** A pill drawn filled in brand green and above the others (the picked or opened one). */
  highlighted?: boolean;
  /** Tooltip and accessible name. */
  title?: string;
};

/** An approximate area: a shaded circle, for a place that is only known (or shown) roughly. */
export type OsmCircle = {
  id: string;
  center: MapPoint;
  radiusMeters: number;
  color: string;
};

export type OsmLine = {
  id: string;
  coordinates: MapPoint[];
  color: string;
  width: number;
  opacity?: number;
};

/** App → page. */
export type OsmMapCommand =
  | { type: 'setMarkers'; markers: OsmMarker[] }
  | { type: 'setLines'; lines: OsmLine[] }
  | { type: 'setCircles'; circles: OsmCircle[] }
  | { type: 'fitTo'; points: MapPoint[]; padding: number }
  | { type: 'setCenter'; point: MapPoint; zoom?: number; animate?: boolean }
  | { type: 'setDark'; dark: boolean };

/** Page → app. */
export type OsmMapEvent =
  | { type: 'ready' }
  | { type: 'error'; message: string }
  | { type: 'markerPress'; id: string }
  | { type: 'mapPress' }
  | { type: 'moveEnd'; latitude: number; longitude: number; zoom: number };

export type OsmMapPageOptions = {
  center: MapPoint;
  zoom: number;
  isDarkMode?: boolean;
  /** False for a map that only shows a place: no dragging or zooming. Default true. */
  interactive?: boolean;
};

/** Parse a message from the page; anything that isn't one of its events is ignored. */
export function parseOsmMapEvent(data: string): OsmMapEvent | null {
  try {
    const event = JSON.parse(data);
    return event && typeof event.type === 'string' ? (event as OsmMapEvent) : null;
  } catch {
    return null;
  }
}

/** The script that runs one command in the page, for `WebView.injectJavaScript`. */
export function osmMapCommandScript(command: OsmMapCommand): string {
  return `window.pbMap && window.pbMap.run(${JSON.stringify(command)}); true;`;
}

/** The whole page, for `<WebView source={{ html }}>`. */
export function buildOsmMapPage(options: OsmMapPageOptions): string {
  const config = {
    center: [options.center.latitude, options.center.longitude],
    zoom: options.zoom,
    dark: !!options.isDarkMode,
    interactive: options.interactive !== false,
    tileUrl: OSM_TILE_URL,
    maxZoom: OSM_MAX_ZOOM,
    attribution: OSM_ATTRIBUTION,
    brand: BRAND[500],
    brandDark: BRAND[600],
    cdns: LEAFLET_CDNS,
    jsSri: LEAFLET_JS_SRI,
    cssSri: LEAFLET_CSS_SRI,
  };
  // `<` is escaped so no value can close the script element it is written into.
  const configJson = JSON.stringify(config).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<style>${PAGE_CSS}</style>
</head>
<body class="${config.dark ? 'pb-dark' : ''}">
<div id="map"></div>
<script>var PB_CONFIG = ${configJson};</script>
<script>${PAGE_SCRIPT}</script>
</body>
</html>`;
}

const PAGE_CSS = `
html, body, #map { height: 100%; margin: 0; padding: 0; }
body { background: #e8eef0; -webkit-tap-highlight-color: transparent; }
body.pb-dark { background: #1a2332; }
body.pb-dark .leaflet-tile-pane { filter: brightness(0.7) contrast(1.1) saturate(0.8); }
#map { background: inherit; }
.leaflet-container { font: 12px -apple-system, Roboto, 'Segoe UI', sans-serif; }
.pb-pill {
  position: absolute; transform: translate(-50%, -50%); white-space: nowrap;
  padding: 6px 12px; border-radius: 999px; border: 1px solid #e5e7eb; background: #fff;
  color: #111827; font-size: 12px; font-weight: 700; box-shadow: 0 2px 8px rgba(0,0,0,0.22);
}
.pb-pill.pb-on { background: var(--pb-brand); border-color: var(--pb-brand-dark); color: #fff; }
.pb-dot {
  width: 16px; height: 16px; border-radius: 50%; border: 3px solid #fff;
  box-shadow: 0 1px 4px rgba(0,0,0,0.35);
}
`;

// Plain ES5 so it runs on any WebView a supported phone ships.
const PAGE_SCRIPT = `
(function () {
  var cfg = PB_CONFIG;
  document.documentElement.style.setProperty('--pb-brand', cfg.brand);
  document.documentElement.style.setProperty('--pb-brand-dark', cfg.brandDark);

  function post(message) {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(message));
  }

  var COLOR = /^(#[0-9a-fA-F]{3,8}|rgba?\\([0-9.,\\s%]+\\))$/;
  function safeColor(color, fallback) {
    return typeof color === 'string' && COLOR.test(color) ? color : fallback;
  }

  function pinSvg(color) {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="40" viewBox="0 0 30 40">' +
      '<path d="M15 1C7.3 1 1 7.2 1 14.9 1 25.3 15 39 15 39s14-13.7 14-24.1C29 7.2 22.7 1 15 1z" fill="' +
      color + '" stroke="white" stroke-width="2"/><circle cx="15" cy="15" r="5" fill="white"/></svg>';
  }

  function iconFor(m) {
    if (m.kind === 'pill') {
      var pill = document.createElement('div');
      pill.className = 'pb-pill' + (m.highlighted ? ' pb-on' : '');
      pill.textContent = m.label || '';
      return L.divIcon({ html: pill, className: '', iconSize: null });
    }
    if (m.kind === 'dot') {
      var dot = document.createElement('div');
      dot.className = 'pb-dot';
      dot.style.background = safeColor(m.color, '#2563EB');
      return L.divIcon({ html: dot, className: '', iconSize: [22, 22], iconAnchor: [11, 11] });
    }
    return L.icon({
      iconUrl: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(pinSvg(safeColor(m.color, cfg.brand))),
      iconSize: [30, 40],
      iconAnchor: [15, 40],
    });
  }

  function zIndexFor(m) {
    if (m.highlighted) return 1000;
    return m.kind === 'dot' ? 500 : 0;
  }

  function latLngOf(p) { return [p.latitude, p.longitude]; }

  var map = null;
  var markers = {};
  var lines = {};
  var circles = {};

  function setMarkers(list) {
    var seen = {};
    (list || []).forEach(function (m) {
      seen[m.id] = true;
      var look = JSON.stringify([m.kind, m.color, m.label, !!m.highlighted]);
      var current = markers[m.id];
      if (!current) {
        var marker = L.marker(latLngOf(m), {
          icon: iconFor(m), title: m.title || '', zIndexOffset: zIndexFor(m), keyboard: false,
        }).addTo(map);
        marker.on('click', function () { post({ type: 'markerPress', id: m.id }); });
        markers[m.id] = { marker: marker, look: look };
        return;
      }
      current.marker.setLatLng(latLngOf(m));
      if (current.look !== look) {
        current.marker.setIcon(iconFor(m));
        current.marker.setZIndexOffset(zIndexFor(m));
        current.look = look;
      }
    });
    Object.keys(markers).forEach(function (id) {
      if (!seen[id]) { markers[id].marker.remove(); delete markers[id]; }
    });
  }

  function setLines(list) {
    var seen = {};
    (list || []).forEach(function (l) {
      seen[l.id] = true;
      var style = {
        color: safeColor(l.color, cfg.brand), weight: l.width,
        opacity: typeof l.opacity === 'number' ? l.opacity : 1,
      };
      var path = (l.coordinates || []).map(latLngOf);
      if (lines[l.id]) { lines[l.id].setLatLngs(path); lines[l.id].setStyle(style); }
      else { lines[l.id] = L.polyline(path, style).addTo(map); }
    });
    Object.keys(lines).forEach(function (id) {
      if (!seen[id]) { lines[id].remove(); delete lines[id]; }
    });
  }

  function setCircles(list) {
    Object.keys(circles).forEach(function (id) { circles[id].remove(); delete circles[id]; });
    (list || []).forEach(function (c) {
      var color = safeColor(c.color, cfg.brand);
      circles[c.id] = L.circle(latLngOf(c.center), {
        radius: c.radiusMeters, color: color, weight: 2, opacity: 0.8,
        fillColor: color, fillOpacity: 0.18, interactive: false,
      }).addTo(map);
    });
  }

  function fitTo(points, padding) {
    if (!points || points.length === 0) return;
    if (points.length === 1) {
      map.setView(latLngOf(points[0]), Math.max(map.getZoom(), 15));
      return;
    }
    map.fitBounds(L.latLngBounds(points.map(latLngOf)), {
      padding: [padding, padding], maxZoom: 17,
    });
  }

  function run(command) {
    if (!map || !command) return;
    switch (command.type) {
      case 'setMarkers': setMarkers(command.markers); break;
      case 'setLines': setLines(command.lines); break;
      case 'setCircles': setCircles(command.circles); break;
      case 'fitTo': fitTo(command.points, command.padding || 50); break;
      case 'setCenter':
        map.setView(latLngOf(command.point),
          typeof command.zoom === 'number' ? command.zoom : map.getZoom(),
          { animate: !!command.animate });
        break;
      case 'setDark': document.body.className = command.dark ? 'pb-dark' : ''; break;
    }
  }

  function start() {
    var moves = cfg.interactive;
    map = L.map('map', {
      zoomControl: false, attributionControl: true, dragging: moves, touchZoom: moves,
      scrollWheelZoom: moves, doubleClickZoom: moves, boxZoom: moves, keyboard: moves,
    }).setView(cfg.center, cfg.zoom);
    map.attributionControl.setPrefix(false);
    L.tileLayer(cfg.tileUrl, { maxZoom: cfg.maxZoom, attribution: cfg.attribution }).addTo(map);
    map.on('click', function () { post({ type: 'mapPress' }); });
    map.on('moveend', function () {
      var c = map.getCenter();
      post({ type: 'moveEnd', latitude: c.lat, longitude: c.lng, zoom: map.getZoom() });
    });
    window.pbMap = { run: run };
    post({ type: 'ready' });
  }

  function load(kind, i) {
    if (i >= cfg.cdns.length) {
      if (kind === 'js') post({ type: 'error', message: 'Leaflet could not be loaded.' });
      return;
    }
    var el = document.createElement(kind === 'js' ? 'script' : 'link');
    if (kind === 'js') el.src = cfg.cdns[i] + 'leaflet.js';
    else { el.rel = 'stylesheet'; el.href = cfg.cdns[i] + 'leaflet.css'; }
    el.integrity = kind === 'js' ? cfg.jsSri : cfg.cssSri;
    el.crossOrigin = 'anonymous';
    if (kind === 'js') el.onload = start;
    el.onerror = function () { el.parentNode && el.parentNode.removeChild(el); load(kind, i + 1); };
    document.head.appendChild(el);
  }

  load('css', 0);
  load('js', 0);
})();
`;
