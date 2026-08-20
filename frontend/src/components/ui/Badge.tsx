import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { colors, radius, spacing, withAlpha } from '@/src/theme';
import { contrastText } from '@/src/utils/color';

export type BadgeTone = 'neutral' | 'primary' | 'accent' | 'warning' | 'danger' | 'info';
export type BadgeSize = 'sm' | 'md';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

export interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  size?: BadgeSize;
  /** Ionicons glyph rendered before the label. */
  icon?: IoniconName;
  /** Filled pill instead of the default tinted-transparent one. */
  solid?: boolean;
  /** Colour override; wins over `tone`. */
  color?: string;
  /** Small leading dot instead of an icon. */
  dot?: boolean;
  style?: StyleProp<ViewStyle>;
  labelStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
  testID?: string;
}

const TONE_COLOR: Record<BadgeTone, string> = {
  neutral: colors.textMuted,
  primary: colors.primary,
  accent: colors.accent,
  warning: colors.warning,
  danger: colors.danger,
  info: colors.info,
};

const SIZE_CONTAINER: Record<BadgeSize, ViewStyle> = {
  sm: { paddingHorizontal: spacing.sm, paddingVertical: 2, gap: 4 },
  md: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, gap: spacing.xs },
};

const SIZE_LABEL: Record<BadgeSize, TextStyle> = {
  sm: { fontSize: 11, lineHeight: 15, fontWeight: '700', letterSpacing: 0.3 },
  md: { fontSize: 12.5, lineHeight: 17, fontWeight: '700', letterSpacing: 0.3 },
};

const SIZE_ICON: Record<BadgeSize, number> = { sm: 11, md: 13 };

export function Badge({
  label,
  tone = 'neutral',
  size = 'sm',
  icon,
  solid = false,
  color,
  dot = false,
  style,
  labelStyle,
  accessibilityLabel,
  testID,
}: BadgeProps) {
  const base = color ?? TONE_COLOR[tone];
  const foreground = solid ? contrastText(base) : base;
  const dotSize = size === 'sm' ? 5 : 6;

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel ?? label}
      style={[
        styles.badge,
        SIZE_CONTAINER[size],
        {
          backgroundColor: solid ? base : withAlpha(base, 0.14),
          borderColor: solid ? base : withAlpha(base, 0.34),
        },
        style,
      ]}
    >
      {dot ? (
        <View
          style={{
            width: dotSize,
            height: dotSize,
            borderRadius: dotSize / 2,
            backgroundColor: foreground,
          }}
        />
      ) : null}
      {icon ? <Ionicons name={icon} size={SIZE_ICON[size]} color={foreground} /> : null}
      <Text numberOfLines={1} style={[SIZE_LABEL[size], { color: foreground }, labelStyle]}>
        {label}
      </Text>
    </View>
  );
}

export default Badge;

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    borderWidth: 1,
  },
});
