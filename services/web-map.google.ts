// WEB-ONLY, AND PARKED: nothing imports this file, so it is not in any bundle and Google Maps is
// never loaded or billed. Every map runs on OpenStreetMap (`services/web-map.ts`).
//
// Kept so Google can come back as a choice: to use it again, have `createWebMap` in web-map.ts
// call `createGoogleWebMap` (falling back to Leaflet when it rejects), set
// EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY, and allow Google's origins in docker/web.Caddyfile's policy.
// Note that Google loads the script even for a rejected key (wrong referrer, billing off) and
// shows its own error in the map, so a re-enabled adapter should also watch `gm_authFailure`.
import { loadGoogleMaps, DEV_MAP_ID } from './google-maps';
import {
  DEFAULT_PIN,
  pinSvg,
  svgUrl,
  type CreateWebMapOptions,
  type MarkerVisual,
  type WebMap,
  type WebMapMarker,
} from './web-map';

/** A Google map in `container`. Rejects when the Maps JavaScript API can't be loaded. */
export async function createGoogleWebMap(
  container: HTMLElement,
  opts: CreateWebMapOptions
): Promise<WebMap> {
  const maps = await loadGoogleMaps(opts.language);
  return createGoogleMap(maps, container, opts);
}

function createGoogleMap(maps: any, container: HTMLElement, opts: CreateWebMapOptions): WebMap {
  const classic = opts.classicStyles != null;
  const map = new maps.Map(container, {
    center: opts.center,
    zoom: opts.zoom,
    disableDefaultUI: true,
    zoomControl: opts.interactive !== false,
    gestureHandling: opts.interactive === false ? 'none' : 'auto',
    keyboardShortcuts: opts.interactive !== false,
    // Google's default zoom position is bottom-right; keep the top-left placement.
    zoomControlOptions: { position: maps.ControlPosition.LEFT_TOP },
    clickableIcons: false,
    ...(classic
      ? { styles: opts.classicStyles }
      : {
          mapId: DEV_MAP_ID,
          colorScheme: opts.isDarkMode ? maps.ColorScheme?.DARK : maps.ColorScheme?.LIGHT,
        }),
  });

  const classicIcon = (v: MarkerVisual | undefined) => {
    if (v?.kind === 'svg') {
      return {
        url: svgUrl(v.svg),
        scaledSize: new maps.Size(v.width, v.height),
        anchor: new maps.Point(v.width / 2, v.height / 2),
      };
    }
    if (v?.kind === 'pin' && v.color) {
      return {
        url: svgUrl(pinSvg(v.color)),
        scaledSize: new maps.Size(30, 40),
        anchor: new maps.Point(15, 40),
      };
    }
    return undefined; // Google's default red pin
  };

  const advancedContent = (v: MarkerVisual | undefined): HTMLElement | undefined => {
    if (!v) return undefined;
    if (v.kind === 'element') return v.element;
    if (v.kind === 'svg') {
      const img = document.createElement('img');
      img.src = svgUrl(v.svg);
      img.width = v.width;
      img.height = v.height;
      img.style.transform = 'translateY(50%)'; // centre-anchored like the classic icon
      return img;
    }
    return new maps.marker.PinElement({
      background: v.color ?? DEFAULT_PIN,
      borderColor: '#00A85A',
      glyphColor: '#ffffff',
    }).element;
  };

  const native = new WeakMap<WebMapMarker, any>();
  let info: any = null;

  return {
    provider: 'google',
    addMarker({ position, visual, title, onClick }) {
      const marker = classic
        ? new maps.Marker({ map, position, title, icon: classicIcon(visual) })
        : new maps.marker.AdvancedMarkerElement({
            map,
            position,
            title,
            content: advancedContent(visual),
          });
      if (onClick) marker.addListener(classic ? 'click' : 'gmp-click', onClick);
      const handle: WebMapMarker = {
        setPosition: (p) => (classic ? marker.setPosition(p) : (marker.position = p)),
        setVisual: (v) =>
          classic ? marker.setIcon(classicIcon(v)) : (marker.content = advancedContent(v)),
        setTitle: (t) => (classic ? marker.setTitle(t) : (marker.title = t)),
        remove: () => (classic ? marker.setMap(null) : (marker.map = null)),
      };
      native.set(handle, marker);
      return handle;
    },
    addArea({ center, radiusMeters, color }) {
      const circle = new maps.Circle({
        map,
        center,
        radius: radiusMeters,
        strokeColor: color,
        strokeOpacity: 0.8,
        strokeWeight: 2,
        fillColor: color,
        fillOpacity: 0.18,
        clickable: false,
      });
      return { remove: () => circle.setMap(null) };
    },
    addLine({ path, color, weight, opacity, dashed }) {
      const line = new maps.Polyline(
        dashed
          ? {
              map,
              path,
              strokeOpacity: 0,
              icons: [
                {
                  icon: {
                    path: 'M 0,-1 0,1',
                    strokeOpacity: opacity ?? 1,
                    strokeColor: color,
                    strokeWeight: weight,
                    scale: 2,
                  },
                  offset: '0',
                  repeat: '12px',
                },
              ],
            }
          : { map, path, strokeColor: color, strokeWeight: weight, strokeOpacity: opacity ?? 1 }
      );
      return { setPath: (next) => line.setPath(next), remove: () => line.setMap(null) };
    },
    openPopup(marker, content) {
      const m = native.get(marker);
      if (!m) return;
      info = info ?? new maps.InfoWindow();
      info.setContent(content);
      info.open({ map, anchor: m });
    },
    fitBounds(points, padding = 50) {
      if (points.length === 0) return;
      const bounds = new maps.LatLngBounds();
      points.forEach((p) => bounds.extend(p));
      map.fitBounds(bounds, padding);
    },
    setCenter: (p, zoom) => {
      map.setCenter(p);
      if (zoom != null) map.setZoom(zoom);
    },
    panTo: (p) => map.panTo(p),
    setZoom: (zoom) => map.setZoom(zoom),
    getCenter: () => {
      const c = map.getCenter();
      return c ? { lat: c.lat(), lng: c.lng() } : opts.center;
    },
    onIdle: (fn) => {
      map.addListener('idle', fn);
    },
    destroy: () => {
      info?.close();
    },
  };
}
