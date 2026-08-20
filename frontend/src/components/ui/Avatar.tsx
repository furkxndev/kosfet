import { Image } from 'expo-image';
import React, { useMemo } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { colors, radius } from '@/src/theme';
import { colorForUser, contrastText } from '@/src/utils/color';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface AvatarProps {
  /** Display name used to derive initials. */
  name?: string | null;
  /** Fallback source of initials when `name` is empty. */
  username?: string | null;
  avatarUrl?: string | null;
  /** Server-assigned territory colour. */
  color?: string | null;
  /** Stable id used to derive a colour when `color` is missing. */
  userId?: string;
  size?: AvatarSize;
  /** Draw a coloured territory ring around the avatar. */
  ring?: boolean;
  /** Ring colour override (defaults to the avatar colour). */
  ringColor?: string;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  testID?: string;
}

const DIMENSION: Record<AvatarSize, number> = {
  xs: 24,
  sm: 32,
  md: 44,
  lg: 64,
  xl: 96,
};

const FONT_SIZE: Record<AvatarSize, number> = {
  xs: 10,
  sm: 13,
  md: 17,
  lg: 24,
  xl: 34,
};

const RING_WIDTH: Record<AvatarSize, number> = {
  xs: 2,
  sm: 2,
  md: 2,
  lg: 3,
  xl: 3,
};

const HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 } as const;

/** "Ahmet Yılmaz" → "AY", "ahmet" → "AH" (Turkish-aware casing). */
export function initialsFor(name?: string | null, username?: string | null): string {
  const source = (name ?? '').trim() || (username ?? '').trim();
  if (!source) return '?';
  const words = source.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toLocaleUpperCase('tr-TR');
  }
  return source.slice(0, 2).toLocaleUpperCase('tr-TR');
}

export function Avatar({
  name,
  username,
  avatarUrl,
  color,
  userId,
  size = 'md',
  ring = false,
  ringColor,
  onPress,
  style,
  accessibilityLabel,
  testID,
}: AvatarProps) {
  const dimension = DIMENSION[size];
  const ringWidth = ring ? RING_WIDTH[size] : 0;
  const outerSize = dimension + ringWidth * 2 + (ring ? 4 : 0);

  const background = useMemo(
    () => colorForUser(userId ?? username ?? name ?? 'anonymous', color),
    [color, name, userId, username],
  );
  const initials = useMemo(() => initialsFor(name, username), [name, username]);
  const label = accessibilityLabel ?? (name ?? username ?? 'Kullanıcı');

  const inner = (
    <View
      style={[
        styles.avatar,
        {
          width: dimension,
          height: dimension,
          borderRadius: dimension / 2,
          backgroundColor: background,
        },
      ]}
    >
      {avatarUrl ? (
        <Image
          source={{ uri: avatarUrl }}
          style={[styles.image, { borderRadius: dimension / 2 }]}
          contentFit="cover"
          transition={180}
          accessible
          accessibilityLabel={label}
        />
      ) : (
        <Text
          style={[styles.initials, { fontSize: FONT_SIZE[size], color: contrastText(background) }]}
          numberOfLines={1}
          allowFontScaling={false}
        >
          {initials}
        </Text>
      )}
    </View>
  );

  const wrapper = (
    <View
      style={[
        styles.wrapper,
        ring
          ? {
              width: outerSize,
              height: outerSize,
              borderRadius: outerSize / 2,
              borderWidth: ringWidth,
              borderColor: ringColor ?? background,
            }
          : null,
        style,
      ]}
    >
      {inner}
    </View>
  );

  if (!onPress) {
    return (
      <View testID={testID} accessible accessibilityRole="image" accessibilityLabel={label}>
        {wrapper}
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      hitSlop={HIT_SLOP}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => (pressed ? styles.pressed : undefined)}
    >
      {wrapper}
    </Pressable>
  );
}

export default Avatar;

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  image: {
    width: '100%',
    height: '100%',
    backgroundColor: colors.surfaceAlt,
  },
  initials: {
    fontWeight: '700',
    letterSpacing: 0.2,
    includeFontPadding: false,
  },
  pressed: {
    opacity: 0.8,
  },
});
