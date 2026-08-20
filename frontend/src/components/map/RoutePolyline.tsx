import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Marker, Polyline } from 'react-native-maps';

import { colors, withAlpha } from '@/src/theme';
import type { GeoPoint, LatLng } from '@/src/utils/geo';

/** Either shape is accepted so callers can hand over raw track points directly. */
export type RoutePoint = LatLng | GeoPoint;

export interface RoutePolylineProps {
  /** Ordered track. Fewer than two usable points renders nothing but the markers. */
  points: readonly RoutePoint[];
  /** Stroke colour, defaults to the brand primary. */
  color?: string;
  /** Stroke thickness in px (spec: 5). */
  strokeWidth?: number;
  /** Draw the start (primary) and end (accent) dots. */
  showMarkers?: boolean;
  /** Draw a wider translucent halo under the stroke so the line reads on dark tiles. */
  glow?: boolean;
  zIndex?: number;
}

const isLatLng = (p: RoutePoint): p is LatLng =>
  typeof (p as LatLng).latitude === 'number' && typeof (p as LatLng).longitude === 'number';

function normalise(points: readonly RoutePoint[]): LatLng[] {
  if (!Array.isArray(points) || points.length === 0) return [];
  const out: LatLng[] = [];
  for (const p of points) {
    if (!p) continue;
    const latitude = isLatLng(p) ? p.latitude : p.lat;
    const longitude = isLatLng(p) ? p.longitude : p.lng;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) continue;
    out.push({ latitude, longitude });
  }
  return out;
}

/**
 * The live/recorded track drawn on top of the territory polygons.
 * Memoised: during a run this re-renders once per accepted GPS sample.
 */
function RoutePolylineComponent({
  points,
  color = colors.primary,
  strokeWidth = 5,
  showMarkers = true,
  glow = true,
  zIndex = 40,
}: RoutePolylineProps) {
  const coordinates = useMemo(() => normalise(points), [points]);

  if (coordinates.length === 0) return null;

  const start = coordinates[0];
  const end = coordinates[coordinates.length - 1];
  const hasLine = coordinates.length >= 2;

  return (
    <>
      {hasLine && glow ? (
        <Polyline
          coordinates={coordinates}
          strokeColor={withAlpha(color, 0.22)}
          strokeWidth={strokeWidth + 6}
          lineCap="round"
          lineJoin="round"
          zIndex={zIndex - 1}
        />
      ) : null}

      {hasLine ? (
        <Polyline
          coordinates={coordinates}
          strokeColor={color}
          strokeWidth={strokeWidth}
          lineCap="round"
          lineJoin="round"
          zIndex={zIndex}
        />
      ) : null}

      {showMarkers ? (
        <Marker
          coordinate={start}
          anchor={ANCHOR_CENTER}
          tracksViewChanges={false}
          zIndex={zIndex + 1}
          accessibilityLabel="Başlangıç noktası"
        >
          <View style={[styles.dot, { borderColor: color, backgroundColor: colors.background }]} />
        </Marker>
      ) : null}

      {showMarkers && hasLine ? (
        <Marker
          coordinate={end}
          anchor={ANCHOR_CENTER}
          tracksViewChanges={false}
          zIndex={zIndex + 2}
          accessibilityLabel="Bitiş noktası"
        >
          <View style={[styles.dot, styles.dotEnd, { backgroundColor: color }]} />
        </Marker>
      ) : null}
    </>
  );
}

const ANCHOR_CENTER = { x: 0.5, y: 0.5 } as const;

export const RoutePolyline = React.memo(RoutePolylineComponent);

export default RoutePolyline;

const styles = StyleSheet.create({
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 3,
  },
  dotEnd: {
    borderColor: colors.background,
  },
});
