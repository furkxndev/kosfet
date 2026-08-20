import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius, spacing, typography, withAlpha } from '@/src/theme';
import type { RunListItem } from '@/src/types/run';
import { formatDate, formatDistance, formatDuration, formatNumber, formatPace } from '@/src/utils/format';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

export interface RunHistoryItemProps {
  run: RunListItem;
  /** Overrides the default `/run/summary?runId=…` navigation. */
  onPress?: (run: RunListItem) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const ACTIVITY_ICON: Record<RunListItem['activityType'], IoniconName> = {
  RUN: 'walk',
  WALK: 'footsteps-outline',
};

export function RunHistoryItem({ run, onPress, style, testID }: RunHistoryItemProps) {
  const cells = run.cellsGained + run.cellsStolen;
  const stole = run.cellsStolen > 0;
  const chipColor = stole ? colors.accent : colors.primary;
  const suspicious = run.antiCheatVerdict !== 'CLEAN';
  const rejected = run.antiCheatVerdict === 'REJECTED';

  const handlePress = useCallback(() => {
    if (onPress) {
      onPress(run);
      return;
    }
    router.push({ pathname: '/run/summary', params: { runId: run.id } });
  }, [onPress, run]);

  return (
    <Pressable
      testID={testID}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={`${formatDate(run.startedAt)} koşusu, ${formatDistance(run.distanceM)}`}
      style={({ pressed }) => [styles.row, pressed ? styles.pressed : null, style]}
    >
      <View style={styles.iconWrap}>
        <Ionicons name={ACTIVITY_ICON[run.activityType]} size={18} color={colors.primary} />
      </View>

      <View style={styles.texts}>
        <View style={styles.dateRow}>
          <Text style={styles.date} numberOfLines={1}>
            {formatDate(run.startedAt, 'd MMMM yyyy')}
          </Text>
          {suspicious ? (
            <Ionicons
              name="warning"
              size={13}
              color={rejected ? colors.danger : colors.warning}
              accessibilityLabel={rejected ? 'Reddedilen koşu' : 'Şüpheli koşu'}
            />
          ) : null}
        </View>

        <View style={styles.metrics}>
          <Text style={styles.metric}>{formatDistance(run.distanceM)}</Text>
          <View style={styles.dot} />
          <Text style={styles.metric}>{formatDuration(run.durationS)}</Text>
          <View style={styles.dot} />
          <Text style={styles.metric}>{formatPace(run.avgPaceSPerKm)}</Text>
        </View>
      </View>

      <View
        style={[
          styles.chip,
          {
            borderColor: withAlpha(chipColor, 0.4),
            backgroundColor: withAlpha(chipColor, 0.12),
          },
        ]}
      >
        <Ionicons name={stole ? 'flame' : 'add'} size={12} color={chipColor} />
        <Text style={[styles.chipLabel, { color: chipColor }]} numberOfLines={1}>
          {`${formatNumber(cells)} bölge`}
        </Text>
      </View>
    </Pressable>
  );
}

export default RunHistoryItem;

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.lg,
  },
  pressed: {
    opacity: 0.65,
  },
  iconWrap: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: withAlpha(colors.primary, 0.12),
    borderWidth: 1,
    borderColor: withAlpha(colors.primary, 0.28),
  },
  texts: {
    flex: 1,
    gap: 3,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  date: {
    ...typography.bodyStrong,
    color: colors.text,
    flexShrink: 1,
  },
  metrics: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  metric: {
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.textMuted,
  },
  dot: {
    width: 3,
    height: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.textFaint,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  chipLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
  },
});
