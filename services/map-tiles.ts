/**
 * Where every map in the app gets its pictures: OpenStreetMap's standard tiles, free and keyless.
 * Shared by the web maps (`services/web-map.ts`) and the phone maps (`components/shared/OsmMap`),
 * so moving to another tile server (one of our own, or a paid provider with an SLA) is this one
 * file.
 *
 * The public OSM tile server has a usage policy (https://operations.osmfoundation.org/policies/tiles/):
 * the attribution below must stay visible, requests must identify the app (the browser's Referer
 * on the web, the WebView's base URL and user agent on a phone), and heavy traffic belongs on
 * another server. It has no SLA.
 */

export const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

/** The deepest zoom the standard OSM tiles are drawn for. */
export const OSM_MAX_ZOOM = 19;

/** Required by the OSM licence; Leaflet's attribution control shows it in the corner. */
export const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
