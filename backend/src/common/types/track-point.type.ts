/**
 * Normalised GPS sample used by the run pipeline and the anti-cheat engine.
 * This is the internal representation — DTOs are mapped onto it after validation.
 */
export interface TrackPointInput {
  seq: number;
  lat: number;
  lng: number;
  altitude?: number | null;
  accuracyM?: number | null;
  speedMps?: number | null;
  headingDeg?: number | null;
  recordedAt: Date;
  isMocked?: boolean;
}

/** Plain WGS84 coordinate pair. */
export interface GeoPoint {
  lat: number;
  lng: number;
}
