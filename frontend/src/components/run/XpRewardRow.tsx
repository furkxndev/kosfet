import { Ionicons } from '@expo/vector-icons';
import React, { useEffect } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { colors, radius, spacing, typography, withAlpha } from '@/src/theme';
import { formatNumber } from '@/src/utils/format';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

export type XpRewardTone = 'primary' | 'accent' | 'warning' | 'gold' | 'info' | 'neutral';

export interface XpRewardRowProps {
  /** Turkish label, e.g. "Fethedilen bölge". */
  label: string;
  /** XP granted by this line. Negative values render in red. */
  xp: number;
  icon?: IoniconName;
  tone?: XpRewardTone;
  /** Secondary text on the right of the label, e.g. "4,2 km". */
  detail?: string;
  /** Stagger index — the row enters after `index * staggerMs`. */
  index?: number;
  staggerMs?: number;
  /** Extra delay before the whole stagger begins. */
  baseDelayMs?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const TONE_COLOR: Record<XpRewardTone, string> = {
  primary: colors.primary,
  accent: colors.accent,
  warning: colors.warning,
  gold: colors.gold,
  info: colors.info,
  neutral: colors.textMuted,
};

/** One line of the XP breakdown, sliding in from the left with a staggered delay. */
export function XpRewardRow({
  label,
  xp,
  icon = 'sparkles',
  tone = 'primary',
  detail,
  index = 0,
  staggerMs = 90,
  baseDelayMs = 0,
  style,
  testID,
}: XpRewardRowProps) {
  const opacity = useSharedValue(0);
  const translateX = useSharedValue(-18);

  const delay = baseDelayMs + Math.max(0, index) * staggerMs;

  useEffect(() => {
    opacity.value = withDelay(delay, withTiming(1, { duration: 320, easing: Easing.out(Easing.quad) }));
    translateX.value = withDelay(
      delay,
      withTiming(0, { duration: 380, easing: Easing.out(Easing.cubic) }),
    );
  }, [delay, opacity, translateX]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateX: translateX.value }],
  }));

  const toneColor = TONE_COLOR[tone];
  const amount = Number.isFinite(xp) ? Math.round(xp) : 0;
  const amountText = `${amount < 0 ? '−' : '+'}${formatNumber(Math.abs(amount))} XP`;
  const amountColor = amount < 0 ? colors.danger : toneColor;

  return (
    <Animated.View
      style={[styles.row, animatedStyle, style]}
      testID={testID}
      accessible
      accessibilityLabel={`${label}: ${amountText}`}
    >
      <View style={[styles.iconWrap, { backgroundColor: withAlpha(toneColor, 0.14) }]}>
        <Ionicons name={icon} size={15} color={toneColor} />
      </View>

      <View style={styles.texts}>
        <Text style={styles.label} numberOfLines={1}>
          {label}
        </Text>
        {detail ? (
          <Text style={styles.detail} numberOfLines={1}>
            {detail}
          </Text>
        ) : null}
      </View>

      <Text style={[styles.amount, { color: amountColor }]} numberOfLines={1} allowFontScaling={false}>
        {amountText}
      </Text>
    </Animated.View>
  );
}

export default XpRewardRow;

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  iconWrap: {
    width: 30,
    height: 30,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: {
    flex: 1,
    gap: 1,
  },
  label: {
    ...typography.body,
    color: colors.text,
  },
  detail: {
    ...typography.caption,
    letterSpacing: 0.2,
    color: colors.textFaint,
  },
  amount: {
    ...typography.mono,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0,
  },
});
