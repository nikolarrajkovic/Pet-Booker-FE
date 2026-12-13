import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Dynamic half of the Expo config. The static identity (name, slug, package, icons, plugins)
 * lives in `app.json` and is handed to this file as `config`; everything here is a value that
 * either comes from the environment or depends on which build profile is running.
 *
 * ## The Google Maps keys are parked
 *
 * The phone maps are OpenStreetMap in a WebView (`components/shared/OsmMap`) and need no key.
 * Google Maps is parked (owner's decision 2026-12-13): the react-native-maps versions are the
 * `*.google.tsx` files nothing imports. Leave EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY and
 * EXPO_PUBLIC_GOOGLE_MAPS_IOS_KEY unset, and nothing below adds a key to the build.
 *
 * Should Google come back, these keys are read from the environment rather than app.json, because
 * this repo is public: locally from `.env.local`, on EAS from the profile's environment variables.
 * They end up inside the APK, as the Maps SDK needs; what protects them is the key restriction in
 * Google Cloud (package name + signing SHA-1).
 *
 * ## Why cleartext HTTP is profile-dependent
 *
 * Android has blocked plain `http://` since API 28. A debug build is exempt, which is why the
 * dev server works, but a release APK — which is what the `preview` profile produces — is not:
 * against an `http://` backend every request fails with a cleartext-not-permitted error. Test
 * builds therefore opt in, and `production` deliberately does not: a store build must talk
 * HTTPS.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  // Set by EAS Build; absent for local `expo start` / `expo run:android`, which are debug builds
  // and allow cleartext anyway.
  const profile = process.env.EAS_BUILD_PROFILE;
  const isProduction = profile === 'production';

  const androidMapsKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY;
  const iosMapsKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_IOS_KEY;

  return {
    ...config,
    name: config.name ?? 'PetBooker',
    slug: config.slug ?? 'petbooker',
    android: {
      ...config.android,
      ...(androidMapsKey ? { config: { googleMaps: { apiKey: androidMapsKey } } } : {}),
    },
    ios: {
      ...config.ios,
      ...(iosMapsKey ? { config: { googleMapsApiKey: iosMapsKey } } : {}),
    },
    plugins: [
      ...(config.plugins ?? []),
      [
        'expo-build-properties',
        {
          android: { usesCleartextTraffic: !isProduction },
        },
      ],
    ],
  };
};
