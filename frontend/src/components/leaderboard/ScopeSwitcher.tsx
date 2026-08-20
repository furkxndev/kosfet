import React, { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { SegmentedControl, type SegmentedControlOption } from '@/src/components/ui';
import {
  LEADERBOARD_METRICS,
  LEADERBOARD_PERIODS,
  LEADERBOARD_SCOPES,
  METRIC_LABELS,
  SCOPE_LABELS,
} from '@/src/hooks/useLeaderboard';
import { colors, radius, spacing, withAlpha } from '@/src/theme';
import type {
  LeaderboardMetric,
  LeaderboardPeriod,
  LeaderboardScope,
} from '@/src/types/leaderboard';

export interface ScopeSwitcherProps {
  scope: LeaderboardScope;
  metric: LeaderboardMetric;
  period: LeaderboardPeriod;
  onScopeChange: (scope: LeaderboardScope) => void;
  onMetricChange: (metric: LeaderboardMetric) => void;
  onPeriodChange: (period: LeaderboardPeriod) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Short chip labels — the segmented controls use the longer ones. */
const PERIOD_CHIP_LABELS: Record<LeaderboardPeriod, string> = {
  all: 'Tümü',
  week: 'Bu hafta',
  month: 'Bu ay',
};

const SCOPE_ICONS: Record<LeaderboardScope, SegmentedControlOption<LeaderboardScope>['icon']> = {
  global: 'globe-outline',
  city: 'business-outline',
  friends: 'people-outline',
};

const SCOPE_OPTIONS: SegmentedControlOption<LeaderboardScope>[] = LEADERBOARD_SCOPES.map(
  (scope) => ({ value: scope, label: SCOPE_LABELS[scope], icon: SCOPE_ICONS[scope] }),
);

const METRIC_OPTIONS: SegmentedControlOption<LeaderboardMetric>[] = LEADERBOARD_METRICS.map(
  (metric) => ({ value: metric, label: METRIC_LABELS[metric] }),
);

export function ScopeSwitcher({
  scope,
  metric,
  period,
  onScopeChange,
  onMetricChange,
  onPeriodChange,
  style,
  testID,
}: ScopeSwitcherProps) {
  const handlePeriod = useCallback(
    (next: LeaderboardPeriod) => {
      if (next !== period) onPeriodChange(next);
    },
    [onPeriodChange, period],
  );

  return (
    <View testID={testID} style={[styles.container, style]}>
      <SegmentedControl<LeaderboardScope>
        options={SCOPE_OPTIONS}
        value={scope}
        onChange={onScopeChange}
        accessibilityLabel="Sıralama kapsamı"
      />

      <SegmentedControl<LeaderboardMetric>
        options={METRIC_OPTIONS}
        value={metric}
        onChange={onMetricChange}
        size="sm"
        color={colors.accent}
        accessibilityLabel="Sıralama ölçütü"
      />

      <View style={styles.chipRow}>
        {LEADERBOARD_PERIODS.map((option) => {
          const selected = option === period;
          return (
            <Pressable
              key={option}
              onPress={() => handlePeriod(option)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={PERIOD_CHIP_LABELS[option]}
              style={({ pressed }) => [
                styles.chip,
                selected ? styles.chipSelected : null,
                pressed ? styles.chipPressed : null,
              ]}
            >
              <Text style={[styles.chipLabel, selected ? styles.chipLabelSelected : null]}>
                {PERIOD_CHIP_LABELS[option]}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default ScopeSwitcher;

const styles = StyleSheet.create({
  container: {
    gap: spacing.sm,
  },
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipSelected: {
    borderColor: withAlpha(colors.primary, 0.5),
    backgroundColor: withAlpha(colors.primary, 0.14),
  },
  chipPressed: {
    opacity: 0.7,
  },
  chipLabel: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '600',
    color: colors.textMuted,
  },
  chipLabelSelected: {
    color: colors.primary,
  },
});
