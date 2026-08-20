import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius, spacing, typography, withAlpha } from '@/src/theme';
import { formatArea, formatDistance, formatDuration, formatPace } from '@/src/utils/format';
import { avgCellAreaM2 } from '@/src/utils/h3';

/**
 * Approximate ground area a single claimed hexagon covers, in m².
 *
 * Read from the configured H3 resolution rather than hard-coded, so the live
 * read-out cannot drift from the grid the server is actually using. Only the
 * HUD uses it — the run summary carries the exact server-side figure.
 */
export const APPROX_CELL_AREA_M2 = avgCellAreaM2();

export interface LiveStatsBarProps {
  /** Metres covered so far. */
  distanceM: number;
  /** Elapsed running seconds (paused time excluded). */
  durationS: number;
  /** Seconds per kilometre, or null while the track is too short to be meaningful. */
  paceSPerKm: number | null;
  /** Number of optimistically claimed H3 cells. */
  cells: number;
  /** Dim the whole strip while the session is paused. */
  paused?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

interface StatProps {
  label: string;
  value: string;
  highlight?: boolean;
}

function Stat({ label, value, highlight = false }: StatProps) {
  return (
    <View style={styles.stat}>
      <Text style={styles.label} numberOfLines={1} allowFontScaling={false}>
        {label}
      </Text>
      <Text
        style={[styles.value, highlight ? styles.valueHighlight : null]}
        numberOfLines={1}
        allowFontScaling={false}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
      >
        {value}
      </Text>
    </View>
  );
}

/** The live HUD strip: MESAFE · SÜRE · TEMPO · FETHEDİLEN. */
export function LiveStatsBar({
  distanceM,
  durationS,
  paceSPerKm,
  cells,
  paused = false,
  style,
  testID,
}: LiveStatsBarProps) {
  const conquered = formatArea(Math.max(0, cells) * APPROX_CELL_AREA_M2);

  return (
    <View
      style={[styles.bar, paused ? styles.barPaused : null, style]}
      testID={testID}
      accessible
      accessibilityLabel={`Mesafe ${formatDistance(distanceM)}, süre ${formatDuration(
        durationS,
      )}, tempo ${formatPace(paceSPerKm)}, fethedilen ${conquered}`}
    >
      <Stat label="MESAFE" value={formatDistance(distanceM)} />
      <View style={styles.separator} />
      <Stat label="SÜRE" value={formatDuration(durationS)} />
      <View style={styles.separator} />
      <Stat label="TEMPO" value={formatPace(paceSPerKm)} />
      <View style={styles.separator} />
      <Stat label="FETHEDİLEN" value={conquered} highlight />
    </View>
  );
}

export default LiveStatsBar;

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: withAlpha(colors.background, 0.88),
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: withAlpha(colors.primary, 0.22),
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
  },
  barPaused: {
    opacity: 0.6,
    borderColor: withAlpha(colors.warning, 0.35),
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 2,
  },
  separator: {
    width: 1,
    marginVertical: spacing.xs,
    backgroundColor: colors.border,
  },
  label: {
    ...typography.caption,
    fontSize: 9.5,
    letterSpacing: 1,
    color: colors.textMuted,
  },
  value: {
    ...typography.mono,
    fontSize: 21,
    lineHeight: 26,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: colors.text,
  },
  valueHighlight: {
    color: colors.primary,
  },
});
