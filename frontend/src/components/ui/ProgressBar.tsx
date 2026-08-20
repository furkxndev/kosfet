import React, { useEffect } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { colors, radius, spacing, typography, withAlpha } from '@/src/theme';

export type ProgressTone = 'primary' | 'accent' | 'warning' | 'danger' | 'info' | 'gold';

export interface ProgressBarProps {
  /** Progress in the 0..1 range (clamped). */
  value: number;
  tone?: ProgressTone;
  /** Caption above the track, on the left. */
  label?: string;
  /** Caption above the track, on the right (e.g. "1.240 / 2.000 XP"). */
  rightLabel?: string;
  /** Track thickness in px. */
  height?: number;
  /** Ease the fill in with reanimated (default true). */
  animated?: boolean;
  /** Animation duration in ms. */
  duration?: number;
  /** Colour override, wins over `tone`. */
  color?: string;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  testID?: string;
}

const TONE_COLOR: Record<ProgressTone, string> = {
  primary: colors.primary,
  accent: colors.accent,
  warning: colors.warning,
  danger: colors.danger,
  info: colors.info,
  gold: colors.gold,
};

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export function ProgressBar({
  value,
  tone = 'primary',
  label,
  rightLabel,
  height = 8,
  animated = true,
  duration = 650,
  color,
  style,
  accessibilityLabel,
  testID,
}: ProgressBarProps) {
  const target = clamp01(value);
  const fillColor = color ?? TONE_COLOR[tone];
  const progress = useSharedValue(animated ? 0 : target);

  useEffect(() => {
    if (animated) {
      progress.value = withTiming(target, {
        duration,
        easing: Easing.out(Easing.cubic),
      });
    } else {
      progress.value = target;
    }
  }, [animated, duration, progress, target]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${progress.value * 100}%`,
  }));

  return (
    <View
      style={[styles.container, style]}
      testID={testID}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(target * 100) }}
    >
      {label || rightLabel ? (
        <View style={styles.labelRow}>
          <Text style={styles.label} numberOfLines={1}>
            {label ?? ''}
          </Text>
          {rightLabel ? (
            <Text style={styles.rightLabel} numberOfLines={1}>
              {rightLabel}
            </Text>
          ) : null}
        </View>
      ) : null}

      <View
        style={[
          styles.track,
          {
            height,
            borderRadius: height / 2,
            backgroundColor: withAlpha(fillColor, 0.12),
            borderColor: withAlpha(fillColor, 0.2),
          },
        ]}
      >
        <Animated.View
          style={[
            styles.fill,
            { backgroundColor: fillColor, borderRadius: height / 2 },
            fillStyle,
          ]}
        />
      </View>
    </View>
  );
}

export default ProgressBar;

const styles = StyleSheet.create({
  container: {
    width: '100%',
    gap: spacing.sm,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  label: {
    ...typography.caption,
    color: colors.textMuted,
    flexShrink: 1,
  },
  rightLabel: {
    ...typography.caption,
    color: colors.text,
    letterSpacing: 0.4,
  },
  track: {
    width: '100%',
    overflow: 'hidden',
    borderWidth: 1,
    borderRadius: radius.pill,
  },
  fill: {
    height: '100%',
  },
});
