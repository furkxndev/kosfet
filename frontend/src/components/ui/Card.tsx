import React from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { colors, elevation, radius, spacing, withAlpha } from '@/src/theme';

export interface CardProps {
  children?: React.ReactNode;
  onPress?: () => void;
  /** Highlight the card with a coloured border + shadow ("kazandın" states). */
  glow?: boolean;
  /** Glow colour, defaults to the brand primary. */
  glowColor?: string;
  /** Inner padding preset. */
  padding?: 'none' | 'sm' | 'md' | 'lg';
  /** Slightly raised surface tone. */
  elevated?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
}

const PADDING: Record<NonNullable<CardProps['padding']>, number> = {
  none: 0,
  sm: spacing.md,
  md: spacing.lg,
  lg: spacing.xl,
};

export function Card({
  children,
  onPress,
  glow = false,
  glowColor = colors.primary,
  padding = 'md',
  elevated = false,
  disabled = false,
  style,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: CardProps) {
  const glowStyle: ViewStyle | null = glow
    ? {
        borderColor: withAlpha(glowColor, 0.55),
        backgroundColor: withAlpha(glowColor, 0.07),
        shadowColor: glowColor,
        shadowOpacity: 0.45,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 0 },
        elevation: 10,
      }
    : null;

  const composed: StyleProp<ViewStyle> = [
    styles.card,
    { padding: PADDING[padding] },
    elevated ? styles.elevated : null,
    glowStyle,
    style,
  ];

  if (!onPress) {
    return (
      <View style={composed} testID={testID} accessibilityLabel={accessibilityLabel}>
        {children}
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        composed,
        pressed ? styles.pressed : null,
        disabled ? styles.disabled : null,
      ]}
    >
      {children}
    </Pressable>
  );
}

export default Card;

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  elevated: {
    backgroundColor: colors.surfaceAlt,
    ...elevation.card,
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.994 }],
  },
  disabled: {
    opacity: 0.5,
  },
});
