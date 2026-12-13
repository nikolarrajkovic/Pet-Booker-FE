/**
 * The maps are OpenStreetMap only (owner's decision 2026-12-13): nothing Google can bill. These
 * pin the two things that keep it so.
 *
 * - The phone map page loads Leaflet from a CDN by version and Subresource Integrity hash. If npm
 *   installs another Leaflet, the page would load a different one than the web bundle (or, with a
 *   stale hash, none at all), so the three constants must move with package.json.
 * - Google Maps is parked, not deleted. Its files stay out of every bundle only as long as no live
 *   file imports them, which nothing but this test would notice.
 */
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import {
  LEAFLET_CSS_SRI,
  LEAFLET_JS_SRI,
  LEAFLET_VERSION,
  buildOsmMapPage,
  osmMapCommandScript,
  parseOsmMapEvent,
} from '../services/osm-map-page';
import { OSM_TILE_URL } from '../services/map-tiles';

const ROOT = path.resolve(__dirname, '..');
const leafletDir = path.join(ROOT, 'node_modules', 'leaflet');
const sri = (file: string) =>
  'sha256-' + crypto.createHash('sha256').update(fs.readFileSync(file)).digest('base64');

describe('the phone map page', () => {
  it('pins the Leaflet that npm installed', () => {
    const installed = JSON.parse(fs.readFileSync(path.join(leafletDir, 'package.json'), 'utf8'));
    expect(LEAFLET_VERSION).toBe(installed.version);
    expect(LEAFLET_JS_SRI).toBe(sri(path.join(leafletDir, 'dist', 'leaflet.js')));
    expect(LEAFLET_CSS_SRI).toBe(sri(path.join(leafletDir, 'dist', 'leaflet.css')));
  });

  const page = buildOsmMapPage({ center: { latitude: 44.8, longitude: 20.46 }, zoom: 12 });

  it('draws OpenStreetMap tiles and loads nothing from Google', () => {
    expect(page).toContain(JSON.stringify(OSM_TILE_URL));
    expect(page).toContain('OpenStreetMap');
    expect(page.toLowerCase()).not.toContain('google');
  });

  it('falls back to a second CDN, with the same integrity check', () => {
    expect(page).toContain(`https://unpkg.com/leaflet@${LEAFLET_VERSION}/dist/`);
    expect(page).toContain(`https://cdn.jsdelivr.net/npm/leaflet@${LEAFLET_VERSION}/dist/`);
    expect(page).toContain(LEAFLET_JS_SRI);
  });

  it('opens dark when asked', () => {
    const dark = buildOsmMapPage({
      center: { latitude: 44.8, longitude: 20.46 },
      zoom: 12,
      isDarkMode: true,
    });
    expect(dark).toContain('<body class="pb-dark">');
    expect(page).toContain('<body class="">');
  });

  it('talks in JSON both ways and ignores anything else', () => {
    expect(osmMapCommandScript({ type: 'setDark', dark: true })).toBe(
      'window.pbMap && window.pbMap.run({"type":"setDark","dark":true}); true;'
    );
    expect(parseOsmMapEvent('{"type":"markerPress","id":"a"}')).toEqual({
      type: 'markerPress',
      id: 'a',
    });
    expect(parseOsmMapEvent('not json')).toBeNull();
    expect(parseOsmMapEvent('{"id":"a"}')).toBeNull();
  });
});

describe('Google Maps stays parked', () => {
  const PARKED = new Set([
    'services/google-maps.ts',
    'services/web-map.google.ts',
    'components/shared/MapAddressPicker.google.tsx',
    'screens/search-screen/components/MapView.google.tsx',
    'screens/live-session-screen/components/LiveDirectionsMap.google.tsx',
  ]);

  function sourceFiles(dir: string, out: string[] = []): string[] {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) sourceFiles(full, out);
      else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
    }
    return out;
  }

  const live = ['App.tsx', 'components', 'context', 'hooks', 'navigation', 'screens', 'services']
    .flatMap((p) => {
      const full = path.join(ROOT, p);
      return fs.statSync(full).isDirectory() ? sourceFiles(full) : [full];
    })
    .map((f) => path.relative(ROOT, f).replace(/\\/g, '/'))
    .filter((f) => !PARKED.has(f));

  it('has every parked file still in place', () => {
    for (const f of PARKED) expect(fs.existsSync(path.join(ROOT, f))).toBe(true);
  });

  it('is imported by no live file', () => {
    const offenders = live.filter((f) =>
      /from ['"][^'"]*(google-maps|\.google|react-native-maps)['"]/.test(
        fs.readFileSync(path.join(ROOT, f), 'utf8')
      )
    );
    expect(offenders).toEqual([]);
  });
});
