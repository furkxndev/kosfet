import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { ProgressBar } from '@/src/components/ui';
import { colors, spacing, typography } from '@/src/theme';
import { formatNumber } from '@/src/utils/format';

export interface LevelProgressProps {
  level: number;
  totalXp: number;
  /** Server-provided remainder; recomputed locally when missing. */
  xpToNextLevel?: number | null;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Triangular XP curve from the spec: `xpForLevel(n) = 50 * n * (n - 1) / 2`. */
export function xpForLevel(level: number): number {
  const n = Math.max(1, Math.floor(level));
  return (50 * n * (n - 1)) / 2;
}

export function LevelProgress({
  level,
  totalXp,
  xpToNextLevel,
  style,
  testID,
}: LevelProgressProps) {
  const safeLevel = Math.max(1, Math.floor(level));
  const currentThreshold = xpForLevel(safeLevel);
  const nextThreshold = xpForLevel(safeLevel + 1);
  const span = Math.max(1, nextThreshold - currentThreshold);

  const intoLevel = Math.max(0, Math.min(span, Math.round(totalXp - currentThreshold)));
  const remaining =
    typeof xpToNextLevel === 'number' && Number.isFinite(xpToNextLevel)
      ? Math.max(0, Math.round(xpToNextLevel))
      : span - intoLevel;

  return (
    <View testID={testID} style={[styles.container, style]}>
      <View style={styles.topRow}>
        <Text style={styles.level}>{`Seviye ${safeLevel}`}</Text>
        <Text style={styles.xp}>
          {`${formatNumber(intoLevel)} XP / ${formatNumber(span)} XP`}
        </Text>
      </View>

      <ProgressBar
        value={intoLevel / span}
        tone="primary"
        height={10}
        accessibilityLabel={`Seviye ${safeLevel} ilerlemesi`}
      />

      <Text style={styles.remaining}>
        {remaining > 0
          ? `Seviye ${safeLevel + 1} için ${formatNumber(remaining)} XP kaldı`
          : 'Seviye atlamaya hazırsın!'}
      </Text>
    </View>
  );
}

export default LevelProgress;

const styles = StyleSheet.create({
  container: {
    gap: spacing.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  level: {
    ...typography.subtitle,
    color: colors.text,
  },
  xp: {
    ...typography.mono,
    fontSize: 12.5,
    color: colors.textMuted,
  },
  remaining: {
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.textFaint,
  },
});
