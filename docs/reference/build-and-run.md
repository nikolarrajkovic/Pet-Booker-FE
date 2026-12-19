# Build and run

> Moved out of `CLAUDE.md` on 2026-12-19 (backend review 2026-12-16, T26), as it stood then.
> `CLAUDE.md` keeps the rules that bite and points here; this page keeps the detail, the reasons
> and the dated history. Keep it true when you change the code it describes.

## Build & Run


```bash
npm start            # Expo dev server (scan QR for device)
npm run web          # Web in browser
npm run android      # Android emulator/device
npm run ios          # iOS simulator/device
npm run lint         # ESLint + Prettier check
npm run format       # ESLint + Prettier auto-fix
npx tsc --noEmit     # Type-check
npm test             # Jest suite (npm run test:watch to iterate)

npm run build:android             # EAS cloud build → installable APK (preview profile)
npm run build:android:production  # EAS cloud build → .aab for Play Store
npm run update:preview            # EAS Update → OTA JS update to installed preview builds
npm run update:production         # EAS Update → OTA JS update to production builds
```

**Web deployment — see [`WEB_DEPLOYMENT.md`](../../WEB_DEPLOYMENT.md)** for serving the browser build
publicly (`npx expo export --platform web` → a static site behind Caddy on the backend's VM). Two
things that surprise people: the app gets its **own hostname**, separate from the API's, because
`navigation/linking.ts` routes collide with API routes (`/admin/partners` vs `GET /admin/users`,
`/bookings/7` vs `POST /bookings/7/confirm`) — which is also why the API must name that origin in
its CORS config; and every `EXPO_PUBLIC_*` value is **inlined into the bundle at export time**, so
changing the API URL is a rebuild, never a restart.

**Distributable builds — see [`ANDROID_BUILD.md`](../../ANDROID_BUILD.md)** for the full runbook (Expo
account, `eas init`, FCM, Play Store checklist; the maps need no key). The config split that supports it:

- `app.json` holds the static identity — name **PetBooker**, slug `petbooker`, package/bundle id
  **`com.petbooker.app`** (permanent once published to Play).
- `app.config.ts` layers on everything environment- or profile-dependent: the parked **native**
  Google Maps keys (`EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY` / `..._IOS_KEY`; unset, since the maps
  are OpenStreetMap and need none), and `usesCleartextTraffic`, which is **on for
  development/preview and off for production**. A release APK otherwise refuses plain `http://`,
  so a test build against an unencrypted host would fail every request.
- **EAS Update (`expo-updates`) ships JS/TS + asset changes over the air** — `npm run update:preview`
  publishes to the `preview` channel, the channel that profile stamps into the APK, and installed
  builds apply it on next launch. **Native changes still need a rebuild**, and because
  `runtimeVersion` uses the `appVersion` policy, a change that adds or upgrades a native module must
  **bump `version` in app.json** in the same commit — otherwise the next OTA update reaches older
  binaries missing that native code and crashes them on launch.
- `eas.json` profiles: `preview` → standalone APK for sideloading, `production` → `.aab`.
  `EXPO_PUBLIC_API_BASE_URL` is baked in per profile from that file's `env` block — **changing the
  backend host means editing eas.json and rebuilding**, it is not runtime-configurable.

Environment: copy `.env.example` → `.env` and set `EXPO_PUBLIC_API_BASE_URL=http://localhost:5161`. The maps need no key (OpenStreetMap; see **Maps**). Port 8081 is still required: the backend's CORS list names it. Restart Expo after changing `.env`.

After non-trivial edits, run `npx tsc --noEmit` (and `npm run format`) before considering the work done.
