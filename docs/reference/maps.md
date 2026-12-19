# Maps

> Moved out of `CLAUDE.md` on 2026-12-19 (backend review 2026-12-16, T26), as it stood then.
> `CLAUDE.md` keeps the rules that bite and points here; this page keeps the detail, the reasons
> and the dated history. Keep it true when you change the code it describes.

## Maps — OpenStreetMap only


**Every map is OpenStreetMap: free, keyless, nothing billed** (owner's decision 2026-12-13). Google Maps
is parked: its code is kept, but nothing imports it, so no bundle or build loads Google.

- **Web** (`*.web.tsx` maps): `services/web-map.ts`, Leaflet (bundled from npm) with OSM tiles.
- **Phone** (`*.tsx` maps): `components/shared/OsmMap`, the same Leaflet and tiles in a
  `react-native-webview` page (`services/osm-map-page.ts`). It replaced react-native-maps, whose
  Android engine is Google's Maps SDK: it needs a Google key and, without one, shows a grey map
  (that is why the phone maps were blank). `OsmMap` takes `markers` (`pin`, `dot`, `pill`) and
  `lines` as props, diffed inside the page by id, and camera moves through its ref (`fitTo`,
  `setCenter`); events come back as `onMarkerPress`, `onMapPress`, `onMoveEnd`.
- **Leaflet in the phone page comes from a CDN** (unpkg, then jsDelivr), pinned to the installed
  version with Subresource Integrity. `__tests__/osmMapPage.test.ts` fails when `npm` installs
  another Leaflet until `LEAFLET_VERSION` and both hashes are updated.
- **Tiles:** `services/map-tiles.ts` is the one place they come from, for both. OpenStreetMap's
  public tile server has a usage policy (attribution shown, requests identify the app, no heavy
  traffic) and no SLA; at scale, point `OSM_TILE_URL` at our own tile server or a provider.
- **The phone page borrows our origin** (`EXPO_PUBLIC_WEB_BASE_URL`, else the API's) as its base
  URL, so tile requests carry a Referer, as the tile policy asks. A link in the page (the
  OpenStreetMap credit) opens in the browser.
- **Geocoding and routes are free too:** Nominatim on the web, the phone's own geocoder on a phone,
  OSRM for the drawn route; the backend prices trips on OSRM and geocodes with Nominatim (its
  Google tiers are parked behind `Geo:UseGoogle`). "Open in maps" buttons are plain links into the
  user's maps app (`google.com/maps/...` URLs): free, no key, nothing billed.
- **Parked Google code:** `services/google-maps.ts` + `services/web-map.google.ts` (web), and the
  three `*.google.tsx` phone maps beside their OSM versions (Metro never resolves `.google.tsx`).
  `react-native-maps` stays a dependency so they still typecheck. **To switch Google back on:**
  have `createWebMap` call `createGoogleWebMap` and set `EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY` in the
  build (docker-compose.web.yml, Dockerfile.web) and Google's origins in `docker/web.Caddyfile`;
  swap a `.google.tsx` in for its `.tsx` and give the Android build a key
  (`EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY`, ANDROID_BUILD.md). Both are billed by Google.
- **Location cards** (2026-12-14; owner: "location is pretty important information"):
  `components/shared/LocationCard` is the one way a screen shows where something is, the way booking
  and delivery apps do: a still map (`PlaceMap`, `interactive={false}`: no drag or zoom, so the page
  scrolls over it), the address or area under it, Directions per exact place, and a tap for a
  larger interactive map (`ResponsiveModal`). Places come from `services/place-map.ts`, pure and
  tested (`__tests__/placeMap.test.ts`). `PlaceMap`'s shared types live in `placeMapTypes.ts`:
  `./PlaceMap` resolves to the `.web.tsx` itself in the web bundle, so a value re-exported from it
  recursed forever.
  - **Where a map goes:** the service page (first section) for a service the pet goes to (a pet
    hotel, boarding, a groomer: `serviceLocationRole` = `place`); a walk, a pet taxi or anything
    that comes to the customer gets one line ("They come to you · Based around …") and no map,
    because the partner page carries it; **every partner page**; booking details (the service's
    place and the pickup and drop-off, colour-coded); admin partner details and application review
    (exact, labelled business or account address); and the partner's own business profile and
    service editor ("What customers see").
  - **Not on purpose:** list cards (Search has its map view), adoption listings (city only, by
    design), open group requests (the street stays hidden until accepted), the checkout (Booking
    Details shows it right after).
  - **The privacy rule:** before a booking a customer sees an exact pin only where the partner
    published a place (the service's own address, or a business address) and the service happens
    there. A service that comes to the customer, or that has only the partner's account address
    (their home), shows a shaded area (`AREA_RADIUS_M`, its centre moved by a fixed per-place
    offset so it never sits on the door) and the town, never the street. After booking, and for
    admins, places are exact. **The API applies the same rule** (backend `IBrowsePrivacy`, review
    2026-12-16, T03): for anyone but an admin, the partner, or a customer whose booking the
    partner accepted, an area arrives with an empty `line1`, no building details and its point
    snapped to a 0.005° grid (at most about 340 m from the door, so the shaded circle still
    covers the place), and a published place arrives without entrance, floor or flat. The rule
    here still decides how a place is drawn; it no longer has anything to hide. A review's
    `user.userName` arrives blank for other readers: name people with `customerName`.
- **A native change:** `react-native-webview` is a native module, so the phone maps need a new
  build (app version 1.1.0); an over-the-air update can't bring them to an older APK.
