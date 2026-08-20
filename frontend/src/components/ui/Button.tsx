import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useCallback } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { colors, radius, spacing, typography, withAlpha } from '@/src/theme';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

export interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  /** Ionicons glyph rendered before the label. */
  icon?: IoniconName;
  /** Render the icon after the label instead of before it. */
  iconPosition?: 'left' | 'right';
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  labelStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
}

const HIT_SLOP = { top: 6, bottom: 6, left: 6, right: 6 } as const;

const VARIANT_CONTAINER: Record<ButtonVariant, ViewStyle> = {
  primary: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  secondary: {
    backgroundColor: colors.surfaceAlt,
    borderColor: colors.borderStrong,
  },
  ghost: {
    backgroundColor: colors.transparent,
    borderColor: colors.transparent,
  },
  danger: {
    backgroundColor: colors.danger,
    borderColor: colors.danger,
  },
};

const VARIANT_FOREGROUND: Record<ButtonVariant, string> = {
  primary: colors.textInverse,
  secondary: colors.text,
  ghost: colors.primary,
  danger: colors.white,
};

const SIZE_CONTAINER: Record<ButtonSize, ViewStyle> = {
  sm: { minHeight: 36, paddingHorizontal: spacing.md, borderRadius: radius.sm },
  md: { minHeight: 46, paddingHorizontal: spacing.lg, borderRadius: radius.md },
  lg: { minHeight: 54, paddingHorizontal: spacing.xl, borderRadius: radius.md },
};

const SIZE_LABEL: Record<ButtonSize, TextStyle> = {
  sm: { fontSize: 13, lineHeight: 18, fontWeight: '600', letterSpacing: 0.2 },
  md: { ...typography.bodyStrong, letterSpacing: 0.2 },
  lg: { fontSize: 17, lineHeight: 22, fontWeight: '700', letterSpacing: 0.2 },
};

const SIZE_ICON: Record<ButtonSize, number> = { sm: 15, md: 17, lg: 19 };

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon,
  iconPosition = 'left',
  fullWidth = false,
  style,
  labelStyle,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: ButtonProps) {
  const isDisabled = disabled || loading;
  const foreground = VARIANT_FOREGROUND[variant];

  const handlePress = useCallback(() => {
    if (isDisabled) return;
    if (variant === 'primary' || variant === 'danger') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    onPress?.();
  }, [isDisabled, onPress, variant]);

  const iconNode = icon ? (
    <Ionicons name={icon} size={SIZE_ICON[size]} color={foreground} />
  ) : null;

  return (
    <Pressable
      onPress={handlePress}
      disabled={isDisabled}
      hitSlop={size === 'sm' ? HIT_SLOP : undefined}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        SIZE_CONTAINER[size],
        VARIANT_CONTAINER[variant],
        variant === 'ghost' ? styles.ghost : null,
        fullWidth ? styles.fullWidth : null,
        pressed && !isDisabled ? styles.pressed : null,
        disabled ? styles.disabled : null,
        style,
      ]}
    >
      <View style={[styles.content, loading ? styles.contentHidden : null]}>
        {iconPosition === 'left' ? iconNode : null}
        <Text
          numberOfLines={1}
          style={[SIZE_LABEL[size], { color: foreground }, labelStyle]}
        >
          {label}
        </Text>
        {iconPosition === 'right' ? iconNode : null}
      </View>
      {loading ? (
        <View style={styles.loaderLayer} pointerEvents="none">
          <ActivityIndicator size="small" color={foreground} />
        </View>
      ) : null}
    </Pressable>
  );
}

export default Button;

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth * 2,
    alignSelf: 'flex-start',
    overflow: 'hidden',
  },
  ghost: {
    backgroundColor: withAlpha(colors.primary, 0.08),
    borderColor: withAlpha(colors.primary, 0.25),
  },
  fullWidth: {
    alignSelf: 'stretch',
    width: '100%',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  contentHidden: {
    opacity: 0,
  },
  loaderLayer: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.82,
    transform: [{ scale: 0.98 }],
  },
  disabled: {
    opacity: 0.45,
  },
});
