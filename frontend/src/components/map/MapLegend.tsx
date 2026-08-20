import React, { useMemo } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, elevation, radius, spacing, typography, withAlpha } from '@/src/theme';
import type { TerritoryCell } from '@/src/types/territory';
import { formatNumber } from '@/src/utils/format';

export interface MapLegendProps {
  /** Cells currently handed to the map — the legend counts them per owner class. */
  cells: readonly TerritoryCell[];
  /** Colour of the viewer's own territory (defaults to the brand primary). */
  myColor?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

interface LegendRowProps {
  label: string;
  color: string;
  count: number;
  dashed?: boolean;
}

function LegendRow({ label, color, count, dashed = false }: LegendRowProps) {
  return (
    <View style={styles.row}>
      <View
        style={[
          styles.swatch,
          {
            backgroundColor: withAlpha(color, 0.35),
            borderColor: withAlpha(color, 0.95),
            borderStyle: dashed ? 'dashed' : 'solid',
          },
        ]}
      />
      <Text style={styles.label} numberOfLines={1}>
        {label}
      </Text>
      <Text style={styles.count}>{formatNumber(count)}</Text>
    </View>
  );
}

/** Compact floating key for the territory colours + how many hexes are on screen. */
export function MapLegend({ cells, myColor = colors.primary, style, testID }: MapLegendProps) {
  const counts = useMemo(() => {
    let mine = 0;
    let friends = 0;
    let rivals = 0;
    for (const cell of cells) {
      if (cell.isMine) mine += 1;
      else if (cell.isFriend) friends += 1;
      else rivals += 1;
    }
    return { mine, friends, rivals, total: cells.length };
  }, [cells]);

  return (
    <View style={[styles.container, style]} testID={testID} accessibilityRole="summary">
      <LegendRow label="Senin bölgen" color={myColor} count={counts.mine} />
      <LegendRow label="Arkadaşların" color={colors.info} count={counts.friends} dashed />
      <LegendRow label="Rakipler" color={colors.accent} count={counts.rivals} />
      <View style={styles.footer}>
        <Text style={styles.footerText}>{`${formatNumber(counts.total)} bölge görünüyor`}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    minWidth: 168,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: withAlpha(colors.surface, 0.9),
    gap: spacing.xs,
    ...elevation.card,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  swatch: {
    width: 14,
    height: 14,
    borderRadius: 4,
    borderWidth: 1.5,
  },
  label: {
    ...typography.body,
    fontSize: 12.5,
    lineHeight: 16,
    color: colors.textMuted,
    flex: 1,
  },
  count: {
    ...typography.mono,
    fontSize: 12,
    lineHeight: 16,
    color: colors.text,
  },
  footer: {
    marginTop: 2,
    paddingTop: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  footerText: {
    ...typography.caption,
    fontSize: 10.5,
    letterSpacing: 0.4,
    color: colors.textFaint,
  },
});

export default MapLegend;
