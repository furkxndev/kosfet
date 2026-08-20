import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import React, { useCallback } from 'react';
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { Avatar, Badge } from '@/src/components/ui';
import { colors, radius, spacing, typography } from '@/src/theme';
import type { Friend } from '@/src/types/friend';
import { colorForUser } from '@/src/utils/color';
import { formatArea, formatUsername } from '@/src/utils/format';

export interface FriendRowProps {
  friend: Friend;
  /** Overrides the default `/user/[id]` navigation. */
  onPress?: (friend: Friend) => void;
  /** Called after the user confirms "Arkadaşlıktan çıkar". */
  onRemove?: (friend: Friend) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const MENU_HIT_SLOP = { top: 10, bottom: 10, left: 10, right: 10 } as const;

export function FriendRow({ friend, onPress, onRemove, style, testID }: FriendRowProps) {
  const ownerColor = colorForUser(friend.userId, friend.color);

  const handlePress = useCallback(() => {
    if (onPress) {
      onPress(friend);
      return;
    }
    router.push({ pathname: '/user/[id]', params: { id: friend.userId } });
  }, [friend, onPress]);

  const handleMenu = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Alert.alert(
      friend.displayName,
      'Bu arkadaşını listenden çıkarmak istiyor musun?',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Arkadaşlıktan çıkar',
          style: 'destructive',
          onPress: () => onRemove?.(friend),
        },
      ],
      { cancelable: true },
    );
  }, [friend, onRemove]);

  return (
    <Pressable
      testID={testID}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={`${friend.displayName}, ${formatUsername(friend.username)}`}
      style={({ pressed }) => [styles.row, pressed ? styles.pressed : null, style]}
    >
      <Avatar
        name={friend.displayName}
        username={friend.username}
        avatarUrl={friend.avatarUrl}
        color={ownerColor}
        userId={friend.userId}
        size="md"
        ring
      />

      <View style={styles.texts}>
        <View style={styles.nameRow}>
          <Text style={styles.displayName} numberOfLines={1}>
            {friend.displayName}
          </Text>
          <Badge label={`Sv. ${friend.level}`} tone="primary" size="sm" />
        </View>
        <View style={styles.metaRow}>
          <Text style={styles.username} numberOfLines={1}>
            {formatUsername(friend.username)}
          </Text>
          <View style={styles.dot} />
          <Ionicons name="grid-outline" size={11} color={colors.textFaint} />
          <Text style={styles.meta} numberOfLines={1}>
            {formatArea(friend.ownedAreaM2)}
          </Text>
        </View>
      </View>

      <Pressable
        onPress={handleMenu}
        hitSlop={MENU_HIT_SLOP}
        accessibilityRole="button"
        accessibilityLabel="Arkadaş seçenekleri"
        style={({ pressed }) => [styles.menuButton, pressed ? styles.pressed : null]}
      >
        <Ionicons name="ellipsis-horizontal" size={18} color={colors.textMuted} />
      </Pressable>

      <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
    </Pressable>
  );
}

export default FriendRow;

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
  texts: {
    flex: 1,
    gap: 3,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  displayName: {
    ...typography.bodyStrong,
    color: colors.text,
    flexShrink: 1,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  username: {
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.textFaint,
    flexShrink: 1,
  },
  meta: {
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
  menuButton: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceAlt,
  },
});
