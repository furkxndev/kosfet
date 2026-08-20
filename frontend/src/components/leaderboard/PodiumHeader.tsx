import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { formatLeaderboardValue } from '@/src/components/leaderboard/LeaderboardRow';
import { Avatar } from '@/src/components/ui';
import { colors, radius, spacing, typography, withAlpha } from '@/src/theme';
import type { LeaderboardEntry, LeaderboardMetric } from '@/src/types/leaderboard';
import { colorForUser } from '@/src/utils/color';
import { formatUsername } from '@/src/utils/format';

export interface PodiumHeaderProps {
  /** The first three entries of the leaderboard, in rank order. */
  entries: LeaderboardEntry[];
  metric: LeaderboardMetric;
  onPressEntry?: (entry: LeaderboardEntry) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Ring + medal colour per podium place (gold / silver / bronze). */
const PLACE_COLOR: readonly string[] = [colors.gold, colors.textMuted, colors.accentDim];

/** Display order: 2nd, 1st, 3rd — the winner sits in the middle. */
const DISPLAY_ORDER: readonly number[] = [1, 0, 2];

const SPRING = { damping: 14, stiffness: 160, mass: 0.9 } as const;

interface PodiumSlotProps {
  entry: LeaderboardEntry;
  place: number;
  metric: LeaderboardMetric;
  onPress: (entry: LeaderboardEntry) => void;
}

function PodiumSlot({ entry, place, metric, onPress }: PodiumSlotProps) {
  const isWinner = place === 0;
  const progress = useSharedValue(0);
  const lift = useSharedValue(18);
  const placeColor = PLACE_COLOR[place] ?? colors.textMuted;
  const ownerColor = colorForUser(entry.userId, entry.color);

  useEffect(() => {
    const delay = isWinner ? 0 : 90 + place * 70;
    progress.value = withDelay(delay, withTiming(1, { duration: 320 }));
    lift.value = withDelay(delay, withSpring(0, SPRING));
  }, [isWinner, lift, place, progress]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: lift.value }],
  }));

  return (
    <Animated.View style={[styles.slot, isWinner ? styles.slotWinner : null, animatedStyle]}>
      <Pressable
        onPress={() => onPress(entry)}
        accessibilityRole="button"
        accessibilityLabel={`${entry.rank}. ${entry.displayName}`}
        style={({ pressed }) => [styles.slotPress, pressed ? styles.pressed : null]}
      >
        <View style={styles.avatarWrap}>
          <Avatar
            name={entry.displayName}
            username={entry.username}
            avatarUrl={entry.avatarUrl}
            color={ownerColor}
            userId={entry.userId}
            size={isWinner ? 'xl' : 'lg'}
            ring
            ringColor={placeColor}
          />
          <View
            style={[
              styles.medal,
              isWinner ? styles.medalWinner : null,
              { backgroundColor: placeColor, borderColor: colors.background },
            ]}
          >
            <Text style={styles.medalText}>{entry.rank}</Text>
          </View>
          {isWinner ? (
            <View style={styles.crown}>
              <Ionicons name="trophy" size={18} color={colors.gold} />
            </View>
          ) : null}
        </View>

        <Text
          style={[styles.name, isWinner ? styles.nameWinner : null]}
          numberOfLines={1}
        >
          {entry.displayName}
        </Text>
        <Text style={styles.username} numberOfLines={1}>
          {formatUsername(entry.username)}
        </Text>
        <View style={[styles.valuePill, { borderColor: withAlpha(placeColor, 0.4) }]}>
          <Text style={[styles.value, { color: placeColor }]} numberOfLines={1}>
            {formatLeaderboardValue(metric, entry.value)}
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

export function PodiumHeader({
  entries,
  metric,
  onPressEntry,
  style,
  testID,
}: PodiumHeaderProps) {
  const top3 = entries.slice(0, 3);
  if (top3.length === 0) return null;

  const handlePress = (entry: LeaderboardEntry) => {
    if (onPressEntry) {
      onPressEntry(entry);
      return;
    }
    if (entry.isMe) {
      router.push('/(tabs)/profile');
      return;
    }
    router.push({ pathname: '/user/[id]', params: { id: entry.userId } });
  };

  return (
    <View testID={testID} style={[styles.container, style]}>
      {DISPLAY_ORDER.filter((index) => index < top3.length).map((index) => (
        <PodiumSlot
          key={top3[index].userId}
          entry={top3[index]}
          place={index}
          metric={metric}
          onPress={handlePress}
        />
      ))}
    </View>
  );
}

export default PodiumHeader;

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  slot: {
    flex: 1,
    paddingBottom: spacing.md,
  },
  slotWinner: {
    flex: 1.25,
    paddingBottom: 0,
  },
  slotPress: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  pressed: {
    opacity: 0.75,
  },
  avatarWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  medal: {
    position: 'absolute',
    bottom: -6,
    minWidth: 22,
    height: 22,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  medalWinner: {
    minWidth: 26,
    height: 26,
    bottom: -8,
  },
  medalText: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.textInverse,
  },
  crown: {
    position: 'absolute',
    top: -14,
  },
  name: {
    ...typography.bodyStrong,
    color: colors.text,
    textAlign: 'center',
    maxWidth: '100%',
  },
  nameWinner: {
    ...typography.subtitle,
    color: colors.text,
  },
  username: {
    fontSize: 11.5,
    lineHeight: 16,
    color: colors.textFaint,
    textAlign: 'center',
  },
  valuePill: {
    marginTop: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    borderWidth: 1,
    backgroundColor: colors.surface,
  },
  value: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
  },
});
