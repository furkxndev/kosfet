import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Avatar, Badge } from '@/src/components/ui';
import { colors, radius, spacing, typography, withAlpha } from '@/src/theme';
import type { LeaderboardEntry, LeaderboardMetric } from '@/src/types/leaderboard';
import { colorForUser } from '@/src/utils/color';
import {
  formatArea,
  formatDistance,
  formatNumber,
  formatUsername,
  formatXp,
} from '@/src/utils/format';

export interface LeaderboardRowProps {
  entry: LeaderboardEntry;
  metric: LeaderboardMetric;
  /** Overrides the default `/user/[id]` navigation. */
  onPress?: (entry: LeaderboardEntry) => void;
  /** Raised surface used by the pinned "me" card at the bottom of the screen. */
  elevated?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Turkish, unit-aware rendering of a leaderboard metric value. */
export function formatLeaderboardValue(metric: LeaderboardMetric, value: number): string {
  switch (metric) {
    case 'xp':
      return formatXp(value);
    case 'distance':
      return formatDistance(value);
    case 'cells':
      return `${formatNumber(value)} bölge`;
    case 'area':
    default:
      return formatArea(value);
  }
}

/** Gold for the podium, muted mono otherwise. */
export function rankColor(rank: number): string {
  return rank >= 1 && rank <= 3 ? colors.gold : colors.textFaint;
}

const SPRING = { damping: 18, stiffness: 260, mass: 0.6 } as const;

export function LeaderboardRow({
  entry,
  metric,
  onPress,
  elevated = false,
  style,
  testID,
}: LeaderboardRowProps) {
  const scale = useSharedValue(1);
  const ownerColor = colorForUser(entry.userId, entry.color);

  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const handlePressIn = useCallback(() => {
    scale.value = withSpring(0.975, SPRING);
  }, [scale]);

  const handlePressOut = useCallback(() => {
    scale.value = withSpring(1, SPRING);
  }, [scale]);

  const handlePress = useCallback(() => {
    if (onPress) {
      onPress(entry);
      return;
    }
    if (entry.isMe) {
      router.push('/(tabs)/profile');
      return;
    }
    router.push({ pathname: '/user/[id]', params: { id: entry.userId } });
  }, [entry, onPress]);

  return (
    <Animated.View style={[animatedStyle, style]}>
      <Pressable
        testID={testID}
        onPress={handlePress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        accessibilityRole="button"
        accessibilityLabel={`${entry.rank}. ${entry.displayName}, ${formatLeaderboardValue(
          metric,
          entry.value,
        )}`}
        style={[
          styles.row,
          elevated ? styles.elevated : null,
          entry.isMe
            ? {
                borderColor: withAlpha(colors.primary, 0.55),
                backgroundColor: withAlpha(colors.primary, 0.08),
              }
            : null,
        ]}
      >
        <Text style={[styles.rank, { color: rankColor(entry.rank) }]} numberOfLines={1}>
          {entry.rank}
        </Text>

        <Avatar
          name={entry.displayName}
          username={entry.username}
          avatarUrl={entry.avatarUrl}
          color={ownerColor}
          userId={entry.userId}
          size="md"
          ring
        />

        <View style={styles.names}>
          <View style={styles.nameRow}>
            <Text style={styles.displayName} numberOfLines={1}>
              {entry.displayName}
            </Text>
            {entry.isFriend ? (
              <Ionicons
                name="people"
                size={13}
                color={colors.info}
                accessibilityLabel="Arkadaşın"
              />
            ) : null}
          </View>
          <Text style={styles.username} numberOfLines={1}>
            {formatUsername(entry.username)}
          </Text>
        </View>

        <View style={styles.trailing}>
          <Text style={styles.value} numberOfLines={1}>
            {formatLeaderboardValue(metric, entry.value)}
          </Text>
          <Badge label={`Sv. ${entry.level}`} tone="primary" size="sm" />
        </View>
      </Pressable>
    </Animated.View>
  );
}

export default LeaderboardRow;

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.transparent,
    borderRadius: radius.lg,
  },
  elevated: {
    backgroundColor: colors.surfaceAlt,
    borderColor: colors.border,
  },
  rank: {
    ...typography.mono,
    fontSize: 15,
    width: 28,
    textAlign: 'center',
  },
  names: {
    flex: 1,
    gap: 2,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  displayName: {
    ...typography.bodyStrong,
    color: colors.text,
    flexShrink: 1,
  },
  username: {
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.textFaint,
  },
  trailing: {
    alignItems: 'flex-end',
    gap: spacing.xs,
  },
  value: {
    ...typography.bodyStrong,
    color: colors.text,
  },
});
