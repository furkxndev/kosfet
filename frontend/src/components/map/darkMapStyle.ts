import type { MapStyleElement } from 'react-native-maps';

import { palette } from '@/src/theme';
import { darken, lighten } from '@/src/utils/color';

/**
 * Hand-tuned Google Maps dark style matching the Koşfet palette.
 *
 * Goals: the land must read as the app background so territory hexagons are the
 * brightest thing on screen, POI/transit noise is removed entirely, and roads are
 * dimmed to thin structural lines.
 */

const LAND = palette.bg; // #0B0F14
const WATER = palette.surface; // #131A22
const LABEL = palette.textMuted; // #8FA3B5
const LABEL_FAINT = palette.textFaint;
const LABEL_HALO = darken(palette.bg, 0.35);
const ROAD_LOCAL = palette.surfaceAlt; // #1B242E
const ROAD_ARTERIAL = palette.border; // #24303C
const ROAD_HIGHWAY = palette.borderStrong; // #33414F
const PARK = darken(palette.primary, 0.84);
const BUILDING = lighten(palette.bg, 0.05);
const ADMIN_LINE = palette.border;

export const darkMapStyle: MapStyleElement[] = [
  // ── Base geometry ────────────────────────────────────────────────────────
  { elementType: 'geometry', stylers: [{ color: LAND }] },
  { elementType: 'labels.text.fill', stylers: [{ color: LABEL }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: LABEL_HALO }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },

  // ── Administrative ───────────────────────────────────────────────────────
  { featureType: 'administrative', elementType: 'geometry', stylers: [{ color: ADMIN_LINE }] },
  {
    featureType: 'administrative.country',
    elementType: 'geometry.stroke',
    stylers: [{ color: ADMIN_LINE }],
  },
  {
    featureType: 'administrative.land_parcel',
    stylers: [{ visibility: 'off' }],
  },
  {
    featureType: 'administrative.locality',
    elementType: 'labels.text.fill',
    stylers: [{ color: LABEL }],
  },
  {
    featureType: 'administrative.neighborhood',
    elementType: 'labels.text.fill',
    stylers: [{ color: LABEL_FAINT }],
  },

  // ── Points of interest: off (labels + icons) ─────────────────────────────
  { featureType: 'poi', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: BUILDING }] },
  { featureType: 'poi.business', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: PARK }] },
  { featureType: 'poi.park', elementType: 'labels', stylers: [{ visibility: 'off' }] },

  // ── Landscape ────────────────────────────────────────────────────────────
  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: LAND }] },
  { featureType: 'landscape.man_made', elementType: 'geometry', stylers: [{ color: LAND }] },
  {
    featureType: 'landscape.man_made',
    elementType: 'geometry.stroke',
    stylers: [{ color: BUILDING }],
  },

  // ── Roads: dimmed, no icons, minimal labels ──────────────────────────────
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: ROAD_LOCAL }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: LAND }] },
  { featureType: 'road', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: LABEL_FAINT }] },
  { featureType: 'road.local', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'road.arterial', elementType: 'geometry', stylers: [{ color: ROAD_ARTERIAL }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: ROAD_HIGHWAY }] },
  {
    featureType: 'road.highway',
    elementType: 'geometry.stroke',
    stylers: [{ color: ROAD_ARTERIAL }],
  },
  {
    featureType: 'road.highway',
    elementType: 'labels.text.fill',
    stylers: [{ color: LABEL_FAINT }],
  },

  // ── Transit: off ─────────────────────────────────────────────────────────
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', elementType: 'labels', stylers: [{ visibility: 'off' }] },

  // ── Water ────────────────────────────────────────────────────────────────
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: WATER }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: LABEL_FAINT }] },
  { featureType: 'water', elementType: 'labels.text.stroke', stylers: [{ color: WATER }] },
];

export default darkMapStyle;
