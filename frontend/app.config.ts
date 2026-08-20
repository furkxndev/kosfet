import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Dynamic Expo config.
 *
 * Everything static lives in `app.json`; this file exists for one reason: the
 * Google Maps API keys must come from the environment, never from a file that
 * gets committed. `app.json` performs NO variable expansion — a `"$MY_KEY"`
 * string there is written verbatim into AndroidManifest.xml — so the keys have
 * to be injected here, where `process.env` is actually available.
 *
 * Set them in `frontend/.env` locally, or as EAS secrets for cloud builds:
 *   eas secret:create --name GOOGLE_MAPS_ANDROID_API_KEY --value AIza...
 *
 * Only Android genuinely needs a key: `TerritoryMap` uses PROVIDER_GOOGLE on
 * Android and falls back to Apple Maps on iOS, so the iOS key is optional and
 * only takes effect if you switch iOS to Google Maps too.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const androidMapsKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY?.trim();
  const iosMapsKey = process.env.GOOGLE_MAPS_IOS_API_KEY?.trim();

  if (!androidMapsKey && process.env.EAS_BUILD_PLATFORM === 'android') {
    console.warn(
      '[koşfet] GOOGLE_MAPS_ANDROID_API_KEY tanımlı değil — Android haritası gri görünecek.',
    );
  }

  return {
    ...config,
    name: config.name ?? 'Koşfet',
    slug: config.slug ?? 'kosfet',
    ios: {
      ...config.ios,
      ...(iosMapsKey ? { config: { googleMapsApiKey: iosMapsKey } } : {}),
    },
    android: {
      ...config.android,
      ...(androidMapsKey ? { config: { googleMaps: { apiKey: androidMapsKey } } } : {}),
    },
  };
};
